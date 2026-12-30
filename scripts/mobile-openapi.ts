import {
  nativeRequests,
  nativeResults,
  nativeDomain,
} from "../lib/mobile/merchant";
import { generate } from "./merchant-models";
import { command as business } from "../lib/business/model";
import { request, response } from "../lib/orders/model";
import { action, reply } from "../lib/imports/schema";
import { cataloguePaths } from "../lib/catalogue/contracts";
import { readFileSync, writeFileSync } from "node:fs";
import SwaggerParser from "@apidevtools/swagger-parser";
import { z } from "zod";
import { routes } from "../lib/mobile/routes";
import {
  schemas,
  bodies,
  envelope,
  errorSchema,
  hints,
  id,
  codes,
} from "../lib/mobile/contracts";
function json(schema: z.ZodType, io: "input" | "output" = "output") {
  const result = z.toJSONSchema(schema, { io, target: "draft-2020-12" });
  delete result.$schema;
  return result;
}
const models: Record<string, unknown> = { Error: json(errorSchema) };
for (const [key, value] of Object.entries(schemas))
  models[key] = json(envelope(value));
for (const [key, value] of Object.entries(bodies))
  models[key] = json(value, "input");
const content = (name: string) => ({
  "application/json": { schema: { $ref: "#/components/schemas/" + name } },
});
const paths: Record<string, unknown> = {};
const query = json(hints, "input");
for (const [operationId, r] of Object.entries(routes)) {
  const conditional = r.response === "Bootstrap";
  const parameters: object[] = [];
  for (const [, name] of r.path.matchAll(/{(\w+)}/g))
    parameters.push({
      name,
      in: "path",
      required: true,
      schema: name === "revision" ? query.properties!.build : json(id),
    });
  if (conditional) {
    for (const [name, schema] of Object.entries(query.properties!))
      parameters.push({
        name,
        in: "query",
        schema,
        required: name === "build",
      });
    parameters.push({
      name: "If-None-Match",
      in: "header",
      schema: { type: "string" },
    });
  }
  if (r.context !== "public")
    parameters.push(
      {
        name: "X-Application-Id",
        in: "header",
        required: true,
        schema: json(id),
      },
      {
        name: "X-Native-Build",
        in: "header",
        required: true,
        schema: query.properties!.build,
      },
    );
  const success =
    r.response === "WebP"
      ? { "image/webp": { schema: { type: "string", format: "binary" } } }
      : content(r.response);
  if (conditional && "application/json" in success)
    Object.assign(success["application/json"]!, {
      examples: Object.fromEntries(
        [
          "xyz-bootstrap",
          "abc-bootstrap",
          "merchant-bootstrap",
          "ios-bootstrap",
          "configuration-fallback",
        ].map((name) => [
          name,
          { externalValue: "./examples/" + name + ".json" },
        ]),
      ),
    });
  paths["/" + r.path] = {
    [r.method.toLowerCase()]: {
      operationId,
      description: r.description,
      parameters,
      security: ["merchant", "session"].includes(r.context)
        ? [{ bearerAuth: [] }]
        : [],
      ...("body" in r
        ? { requestBody: { required: true, content: content(r.body) } }
        : {}),
      responses: {
        200: {
          description: "Success",
          content: success,
          ...(conditional
            ? { headers: { ETag: { schema: { type: "string" } } } }
            : {}),
        },
        ...(conditional
          ? { 304: { description: "Still available and unchanged" } }
          : {}),
        default: { $ref: "#/components/responses/Failure" },
      },
    },
  };
}
generate(models);
const resultMap = Object.fromEntries(
  Object.entries(nativeResults).map(([k, v]) => {
    const name = "Merchant." + k;
    models[name] = json(v);
    return [k, { $ref: "#/components/schemas/" + name }];
  }),
);
paths["/merchant/command"] = {
  post: {
    operationId: "nativeMerchantCommand",
    security: [{ bearerAuth: [] }],
    description:
      "Merchant Android bearer session only. The service header selects a command family. File uploads use raw media. Integer MMK. Response map by service.action.",
    parameters: Object.entries({
      "X-Application-Id": json(id),
      "X-Native-Build": { type: "integer", minimum: 1 },
      "X-Merchant-Store": json(id),
      "X-Merchant-Account": json(id),
      "Idempotency-Key": json(id),
      "X-Merchant-Service": json(nativeDomain),
    }).map(([name, schema]) => ({
      name,
      in: "header",
      required: true,
      schema,
    })),
    requestBody: {
      required: true,
      content: {
        "application/json": {
          schema: {
            anyOf: Object.entries(nativeRequests).map(([title, v]) => ({
              title,
              ...json(v, "input"),
            })),
          },
        },
        "image/*": { schema: { type: "string", format: "binary" } },
        "video/*": { schema: { type: "string", format: "binary" } },
      },
    },
    responses: {
      200: {
        description: "Action-specific result",
        "x-actions": resultMap,
        content: {
          "application/json": {
            schema: {
              type: "object",
              required: ["data", "meta"],
              properties: {
                data: {
                  anyOf: [...Object.values(resultMap), { type: "object" }],
                },
                meta: { type: "object" },
              },
            },
          },
        },
      },
      default: { description: "Merchant error.code, requestId and apiVersion" },
    },
  },
};
paths["/catalogue"] = cataloguePaths();
paths["/business"] = {
  post: {
    operationId: "merchantBusiness",
    security: [{ merchantCookie: [] }],
    description:
      "Storefront host plus same-origin authenticated merchant session. Online confirmation required. Integer MMK. UUID operation binds principal, tenant and payload.",
    parameters: [
      {
        name: "Idempotency-Key",
        in: "header",
        required: true,
        schema: json(z.uuid()),
      },
    ],
    requestBody: {
      required: true,
      content: { "application/json": { schema: json(business, "input") } },
    },
    responses: {
      200: {
        description: "Merchant result or authorized aggregate CSV",
        content: {
          "application/json": {
            schema: json(
              z.object({
                data: z.union([
                  z.record(z.string(), z.unknown()),
                  z.array(z.record(z.string(), z.unknown())),
                ]),
                meta: z.object({
                  apiVersion: z.literal("v1"),
                  requestId: z.uuid(),
                }),
              }),
            ),
          },
          "text/csv": { schema: { type: "string" } },
        },
      },
      ...Object.fromEntries(
        [400, 403, 404, 409, 503].map((n) => [
          n,
          {
            description: "Merchant error with error.code and request metadata",
          },
        ]),
      ),
    },
  },
};
paths["/orders"] = {
  post: {
    operationId: "orderCommand",
    description:
      "Tenant Origin and host-only session or mobile identity and guest token. Merchant operations require X-Order-Management 1 and a tenant user session.",
    parameters: [
      {
        name: "Idempotency-Key",
        in: "header",
        required: true,
        schema: { type: "string", format: "uuid" },
      },
      ...[
        "X-Cart-Token",
        "X-Order-Management",
        "X-Application-Id",
        "X-Native-Build",
      ].map((name) => ({ name, in: "header", schema: { type: "string" } })),
    ],
    requestBody: {
      required: true,
      content: {
        "application/json": {
          schema: json(request, "input"),
        },
      },
    },
    responses: {
      200: {
        description: "Order response",
        content: {
          "application/json": {
            schema: json(
              z.object({
                data: response,
                meta: z.object({
                  apiVersion: z.literal("v1"),
                  requestId: z.uuid(),
                }),
              }),
            ),
          },
        },
      },
      default: { description: "Order command rejected" },
    },
  },
};
const shared = {
  security: [{ merchantCookie: [] }],
  responses: {
    200: {
      description: "Restricted import response",
      content: { "application/json": { schema: json(reply) } },
    },
    default: { $ref: "#/components/responses/Failure" },
  },
};
paths["/imports"] = {
  get: {
    ...shared,
    operationId: "importHistory",
    parameters: [
      { name: "id", in: "query", schema: { type: "string", format: "uuid" } },
    ],
  },
  post: {
    ...shared,
    operationId: "manageImport",
    description:
      "Tenant session and exact Origin. Submit starts processing. Draft saves privately.",
    requestBody: {
      required: true,
      content: {
        "application/json": { schema: json(action, "input") },
        "multipart/form-data": {
          schema: {
            type: "object",
            required: ["file"],
            properties: { file: { type: "string", format: "binary" } },
          },
        },
      },
    },
  },
};
const spec = {
  openapi: "3.1.0",
  info: {
    title: "ZaySine mobile",
    version: "1.0.0",
    description:
      "Build is a positive decimal integer up to 2100000000. Catalogue pages contain up to 20 items. See examples/ for captured responses.",
  },
  servers: [{ url: "/api/v1" }],
  paths,
  components: {
    schemas: models,
    securitySchemes: {
      merchantCookie: { type: "apiKey", in: "cookie", name: "market_session" },
      bearerAuth: { type: "http", scheme: "bearer" },
    },
    responses: {
      Failure: {
        description: "Error status by code",
        content: content("Error"),
        "x-status-by-code": codes,
      },
    },
  },
};
const file = "contracts/commerce/openapi.json",
  serialized = JSON.stringify(spec, null, 2) + "\n";
if (process.argv.includes("--write")) writeFileSync(file, serialized);
if (readFileSync(file, "utf8") !== serialized)
  throw Error("Run npm run mobile:generate");
await SwaggerParser.validate(file);
console.log("Validated", Object.keys(routes).length + 7, "mobile operations");
