import { mkdir } from "node:fs/promises";
import { developmentOnly } from "../lib/commerce/development";
import { pool, query } from "../lib/db";
import { hash } from "../lib/orders/service";
import { randomUUID } from "node:crypto";
import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import sharp from "sharp";
developmentOnly();
await mkdir("docs/white-label/wl-10.1/images", { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const token = randomUUID();
const root = "http://localhost:3030";
try {
  const p = await browser.newPage({
    baseURL: root,
    viewport: { width: 390, height: 844 },
  });
  assert.equal(
    (await p.request.get("/admin/insights?format=csv")).status(),
    403,
  );
  await query(
    "insert into sessions(token_hash,user_id,expires_at,authenticated_at) select $1,id,now()+interval '5 minutes',now() from users where email='operator@wl.invalid'",
    [hash(token)],
  );
  await p
    .context()
    .addCookies([{ url: root, name: "market_session", value: token }]);
  const csv = await p.request.get("/admin/insights?range=7&format=csv");
  assert.equal(csv.status(), 200);
  assert(!(await csv.text()).includes("@wl.invalid"));
  assert.equal(
    (await p.request.get("/admin/insights?range=custom&from=invalid")).status(),
    400,
  );
  for (const range of [
    "today",
    "yesterday",
    "7",
    "30",
    "90",
    "custom&from=2025-01-01&to=2025-01-15",
  ]) {
    assert.equal(
      (await p.goto("/admin/insights?lang=my&range=" + range))?.status(),
      200,
    );
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      range,
    );
    if (range === "30")
      await sharp(await p.screenshot({ fullPage: true }))
        .webp()
        .toFile("docs/white-label/wl-10.1/images/pilot-report.webp");
  }
  console.log("Mobile Burmese analytics, ranges and CSV access passed");
} finally {
  await query("delete from sessions where token_hash=$1", [hash(token)]);
  await browser.close();
  await pool.end();
}
