import { chromium, type Page } from "@playwright/test";
import { request } from "node:http";
import { randomBytes } from "node:crypto";
import { query } from "../lib/db";
import { sha } from "../lib/builds/manifest";
import assert from "node:assert/strict";
export async function browserFixture(
  actor: string,
  buyer: string,
  directory: string,
) {
  const origin = process.env.APP_URL!;
  assert(
    process.env.GITHUB_ACTIONS === "true" &&
      process.env.BUILD_GITHUB_TOKEN === "fixture" &&
      origin === "https://staging.zaysine.online",
  );
  const browser = await chromium.launch({
    executablePath: "/usr/bin/google-chrome",
    args: [
      "--disable-background-networking",
      "--no-proxy-server",
      "--host-resolver-rules=MAP * ~NOTFOUND",
    ],
  });
  async function session(id: string) {
    const ctx = await browser.newContext({
      serviceWorkers: "block",
      viewport: { width: 1250, height: 940 },
    });
    const value = randomBytes(32).toString("hex");
    await query(
      "INSERT INTO sessions(token_hash,user_id,expires_at,authenticated_at) VALUES($1,$2,now()+interval '1 hour',now())",
      [sha(value), id],
    );
    await ctx.addCookies([
      {
        name: "market_session",
        value,
        url: origin,
        secure: true,
        httpOnly: true,
      },
    ]);
    // CDP request interception can omit disk-backed file parts. Serialize the
    // browser's own multipart body before relaying it to the loopback server.
    await ctx.addInitScript(() => {
      const send = window.fetch.bind(window);
      window.fetch = async (target, init) => {
        if (init?.body instanceof FormData) {
          const wire = new Response(init.body);
          const headers = new Headers(init.headers);
          headers.set("Content-Type", wire.headers.get("Content-Type")!);
          return send(target, {
            ...init,
            headers,
            body: await wire.arrayBuffer(),
          });
        }
        return send(target, init);
      };
    });
    await ctx.route("**/*", async (route) => {
      const r = route.request(),
        u = new URL(r.url());
      if (u.origin !== origin) return route.abort();
      const headers = await r.allHeaders();
      await new Promise<void>((resolve) => {
        const remote = request(
          {
            hostname: "127.0.0.1",
            port: 3215,
            path: u.pathname + u.search,
            method: r.method(),
            headers: {
              ...headers,
              host: u.host,
              "accept-encoding": "identity",
            },
          },
          (res) => {
            const chunks: Buffer[] = [];
            res.on("data", (chunk) => chunks.push(chunk));
            res.on("end", async () => {
              const h: Record<string, string> = {};
              for (const [k, v] of Object.entries(res.headers))
                if (
                  typeof v === "string" &&
                  ![
                    "content-length",
                    "transfer-encoding",
                    "connection",
                  ].includes(k)
                )
                  h[k] = v;
              await route
                .fulfill({
                  status: res.statusCode,
                  headers: h,
                  body: Buffer.concat(chunks),
                })
                .catch(() => {});
              resolve();
            });
          },
        );
        remote.on("error", () => {
          void route.abort();
          resolve();
        });
        remote.end(r.postDataBuffer());
      });
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(15000);
    page.on("dialog", (d) => d.accept());
    return page;
  }
  const admin = await session(actor),
    owner = await session(buyer);
  async function shot(page: Page, name: string) {
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await page.screenshot({
      path: directory + "/" + name + ".png",
      fullPage: true,
      mask: [
        page.getByLabel("Private link"),
        page.locator('img[alt="Download QR"]'),
      ],
    });
  }
  const button = (name: string) =>
    admin.getByRole("button", { name, exact: true });
  return {
    close: () => browser.close(),
    async start() {
      await admin.goto(origin + "/admin/factory");
      await admin.waitForTimeout(1000);
      for (const [k, v] of Object.entries({
        name: "River Fashion",
        slug: "riverfashion",
        email: "buyer@staging.invalid",
        category: "Fashion",
      }))
        await admin.locator('[name="' + k + '"]').fill(v);
      await button("Continue").click();
      await admin.locator('[name="display"]').fill("River Fashion");
      await admin
        .locator('[name="logo"]')
        .setInputFiles("public/studio/shop3.webp");
      await shot(admin, "branding");
      await button("Continue").click();
      await button("Continue").click();
      await shot(admin, "review");
      await button("Provision").click();
      const invite = await admin.getByLabel("Private link").inputValue();
      assert(invite.startsWith(origin + "/open-store?join="));
      await owner.goto(invite);
      await owner.locator("[name=confirm]").check();
      await owner.locator('[value="accept"]').click();
      await owner.waitForURL(/joined=1/);
      console.log("Browser owner accepted");
    },
    async finish() {
      await admin.reload();
      await admin
        .getByText(/riverfashion/)
        .first()
        .waitFor();
      await button("Download APK").first().waitFor();
      await shot(admin, "handover");
      for (const name of ["Download APK", "Download AAB"]) {
        const [dl] = await Promise.all([
          admin.waitForEvent("download"),
          button(name).first().click(),
        ]);
        assert(await dl.path());
      }
      for (const name of ["Customer QR", "Merchant QR"]) {
        await button(name).first().click();
        await admin.getByAltText("Download QR").waitFor();
        const link = await admin.getByLabel("Private link").inputValue();
        assert(link.startsWith(origin + "/factory-download#"));
        await owner.goto(link);
        const [dl] = await Promise.all([
          owner.waitForEvent("download"),
          owner.getByRole("button", { name: /Download APK/ }).click(),
        ]);
        assert(await dl.path());
      }
      await admin.setViewportSize({ width: 390, height: 844 });
      await shot(admin, "mobile");
      console.log("Browser downloads and local QR passed");
    },
  };
}
