import { test, after } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { pool, query } from "../../lib/db";
import { developmentOnly } from "../../lib/commerce/development";
developmentOnly();
after(() => pool.end());
const origin =
  "http://localhost:" + Number(process.env.STORE_TEST_PORT || 3030);
test("fallback drops withdrawn contacts and invalidates historical logo URLs", async () => {
  const url =
    origin +
    "/api/v1/apps/00000003-0000-4000-8000-000000000008/configuration?build=10&templates=boutique.v1";
  const [s] = await query(
    "select id,logo,public_info,brand_revision from stores where slug='xyz'",
  );
  const logo = await sharp({
    create: { width: 8, height: 8, channels: 3, background: "#136652" },
  })
    .webp()
    .toBuffer();
  try {
    await query(
      "UPDATE stores SET logo=$1,public_info=$2,brand_revision=brand_revision+1 WHERE id=$3",
      [logo, { email: "public@wl.invalid" }, s.id],
    );
    const initial = await fetch(url);
    const { data } = await initial.json();
    assert.equal(data.selection, "PREVIOUS");
    assert.equal(data.store.email, "public@wl.invalid");
    const asset = data.branding.logoUrl;
    assert.equal(new URL(asset).origin, origin);
    const res = await fetch(asset, { redirect: "error" });
    assert.equal(res.headers.get("content-type"), "image/webp");
    assert.deepEqual(Buffer.from(await res.arrayBuffer()), logo);
    await query(
      "UPDATE stores SET logo=NULL,public_info='{}',brand_revision=brand_revision+1 WHERE id=$1",
      [s.id],
    );
    const updated = await fetch(url, {
      headers: { "If-None-Match": initial.headers.get("etag")! },
    });
    assert.equal(updated.status, 200);
    const next = (await updated.json()).data;
    assert.equal(next.store.email, "");
    assert.equal(next.branding.logoUrl, null);
    assert.equal((await fetch(asset)).status, 404);
  } finally {
    await query(
      "UPDATE stores SET logo=$1,public_info=$2,brand_revision=$3 WHERE id=$4",
      [s.logo, s.public_info, s.brand_revision, s.id],
    );
  }
});
test("cookie alone cannot authenticate, host routing ignores forwarded authority", async () => {
  const res = await fetch(origin + "/api/v1/auth/me", {
    redirect: "error",
    headers: {
      "X-Application-Id": "00000003-0000-4000-8000-000000000001",
      "X-Native-Build": "10",
      Cookie: "market_session=invalid",
    },
  });
  assert.equal(res.status, 401);
  const wrong = await fetch(
    origin.replace("localhost", "127.0.0.1") + "/api/v1/health",
    {
      headers: { "X-Forwarded-Host": new URL(origin).host },
      redirect: "error",
    },
  );
  assert.equal(wrong.status, 404);
  assert.equal((await wrong.json()).error.code, "NOT_FOUND");
});
