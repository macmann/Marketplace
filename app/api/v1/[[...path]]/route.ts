import { pool } from "@/lib/db";
import { randomUUID } from "node:crypto";
import type { NextRequest } from "next/server";
import { authRateLimit, digest, rateLimit } from "@/lib/auth";
import { enabled, matchesHost } from "@/lib/mobile/origin";
import {
  ApiError,
  check,
  parse,
  id,
  hints,
  schemas,
  errorSchema,
  login,
  registration,
  refresh,
  codes,
} from "@/lib/mobile/contracts";
import {
  configuration,
  identity,
  storeData,
  logoBytes,
  listStores,
  merchantStore,
} from "@/lib/mobile/configuration";
import * as sessions from "@/lib/mobile/sessions";
import { match, routes, type Operation } from "@/lib/mobile/routes";

async function body(req: NextRequest) {
  check(
    req.headers.get("content-type")?.split(";")[0].trim() ===
      "application/json" && req.body,
    "INVALID_REQUEST",
  );
  const reader = req.body.getReader(),
    decoder = new TextDecoder();
  let bytes = 0,
    text = "";
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    bytes += chunk.value.byteLength;
    if (bytes > 8192) {
      await reader.cancel();
      throw new ApiError("INVALID_REQUEST");
    }
    text += decoder.decode(chunk.value, { stream: true });
  }
  try {
    return JSON.parse(text + decoder.decode()) as unknown;
  } catch {
    throw new ApiError("INVALID_REQUEST");
  }
}
async function execute(req: NextRequest, op: Operation, path: string[]) {
  const params = req.nextUrl.searchParams;
  if (op === "health") return { available: true };
  if (op === "configuration" || op === "bootstrap") {
    return configuration(
      parse(id, path[1]),
      parse(hints, Object.fromEntries(params)),
    );
  }
  if (op === "store") return storeData(parse(id, path[1]));
  if (op === "logo")
    return logoBytes(
      parse(id, path[1]),
      parse(hints, { build: path[3] }).build,
    );
  const appId = parse(id, req.headers.get("x-application-id"));
  const build = parse(hints, {
    build: req.headers.get("x-native-build"),
  }).build;
  const app = await identity(pool, appId, build);
  if (op === "login" || op === "register") {
    const raw = await body(req);
    const credentials =
      op === "login" ? parse(login, raw) : parse(registration, raw);
    await authRateLimit(credentials.email);
    if (op === "register") return sessions.register(parse(registration, raw));
    return sessions.login(app, build, credentials.email, credentials.password);
  }
  if (op === "refresh") {
    const { refreshToken } = parse(refresh, await body(req));
    await rateLimit(
      "mobile-refresh:" +
        digest(req.headers.get("x-forwarded-for")?.split(",")[0] || "local"),
      120,
      60,
    );
    return sessions.rotate(app, build, refreshToken);
  }
  const ctx = await sessions.authenticate(
    app,
    req.headers.get("authorization"),
  );
  if (op === "me")
    return {
      id: ctx.user,
      name: ctx.name,
      applicationId: app.id,
      audience: app.audience,
      storeId: app.store_id,
    };
  if (op === "sessions") return sessions.sessions(ctx);
  if (op === "logout" || op === "logoutAll" || op === "deleteSession")
    return sessions.revoke(
      ctx,
      op === "logoutAll"
        ? null
        : op === "logout"
          ? ctx.session
          : parse(id, path[2]),
    );
  check(app.audience === "MERCHANT", "PERMISSION_DENIED");
  if (op === "stores") return listStores(ctx.user);
  return merchantStore(ctx.user, parse(id, path[2]), op === "permissions");
}
async function handle(
  req: NextRequest,
  context: { params: Promise<{ path?: string[] }> },
) {
  const start = performance.now(),
    requestId = randomUUID(),
    meta = { requestId, apiVersion: "v1" };
  const headers = new Headers({
    "X-Request-Id": requestId,
    "Cache-Control": "private, no-store",
  });
  const path = (await context.params).path ?? [],
    op = match(req.method, path);
  let status = 200,
    code: string | undefined,
    selection: string | undefined;
  try {
    check(enabled(), "API_DISABLED");
    check(matchesHost(req.headers.get("host")) && op, "NOT_FOUND");
    const value = await execute(req, op, path);
    if (Buffer.isBuffer(value)) {
      headers.set("Content-Type", "image/webp");
      headers.set("Cache-Control", "private, no-cache, must-revalidate");
      return new Response(new Uint8Array(value), { headers });
    }
    const key = routes[op].response;
    check(key !== "WebP", "INTERNAL_ERROR");
    const data = schemas[key].parse(value);
    if (op === "bootstrap" || op === "configuration") {
      selection = "selection" in data ? data.selection : undefined;
      // The representation validator excludes only the per-request correlation envelope.
      const tag =
        'W/"' + digest(JSON.stringify([req.nextUrl.search, data])) + '"';
      headers.set("ETag", tag);
      headers.set("Cache-Control", "private, no-cache, must-revalidate");
      const validators = req.headers
        .get("if-none-match")
        ?.split(",")
        .map((x) => x.trim());
      if (validators?.includes(tag) || validators?.includes("*")) {
        status = 304;
        return new Response(null, { status, headers });
      }
    }
    return Response.json({ data, meta }, { headers });
  } catch (e) {
    const problem =
      e instanceof ApiError
        ? e
        : new ApiError(
            e instanceof Error &&
              e.message === "Too many attempts. Please try again later."
              ? "RATE_LIMITED"
              : /^(08|57P|ECONN|ETIMEDOUT)/.test(
                    String((e as { code?: unknown })?.code),
                  )
                ? "SERVICE_UNAVAILABLE"
                : "INTERNAL_ERROR",
          );
    code = problem.code;
    status = codes[problem.code];
    const retryable = status === 429 || status === 503;
    if (retryable) headers.set("Retry-After", status === 429 ? "900" : "60");
    const message = problem.code.toLowerCase().replaceAll("_", " ");
    return Response.json(
      errorSchema.parse({
        error: {
          code,
          message: message[0].toUpperCase() + message.slice(1) + ".",
          retryable,
          ...problem.details,
        },
        meta,
      }),
      { status, headers },
    );
  } finally {
    console.log(
      JSON.stringify({
        event: "mobile.request",
        requestId,
        operation: op ?? "unknown",
        status,
        code,
        selection,
        durationMs: Math.round((performance.now() - start) * 10) / 10,
      }),
    );
  }
}
export {
  handle as GET,
  handle as POST,
  handle as DELETE,
  handle as PUT,
  handle as PATCH,
  handle as OPTIONS,
};
