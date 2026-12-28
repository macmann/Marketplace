// Run only after seeding the isolated store fixtures.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { developmentOnly } from "../lib/commerce/development";
import { query, pool } from "../lib/db";
import { studio, shared } from "../lib/studio/service";
developmentOnly();
try {
  const [admin] = await query(
    "select id from users where email='operator@wl.invalid' and role='ADMIN'",
  );
  const [other] = await query(
    "select id from users where role<>'ADMIN' and not suspended limit 1",
  );
  const request = (input: object, file?: File) =>
    studio(admin.id, input, file) as Promise<any>;
  await assert.rejects(studio(other.id, { action: "overview" }));
  const { stores } = await request({ action: "overview" });
  const store = stores.find(
    (s: { slug: string }) => s.slug === "shwecherry",
  ).id;
  const start = { action: "start", store },
    p = await request(start);
  assert.equal((await request(start)).id, p.id);
  await assert.rejects(request({ action: "start", store: randomUUID() }));
  if (p.app)
    await assert.rejects(
      request({
        action: "save",
        step: 2,
        id: p.id,
        revision: p.revision,
        design: { ...p.design, name: "Renamed" },
      }),
    );
  const demo = { action: "demo", key: randomUUID(), name: "Access check" };
  const { id, design, revision } = await request(demo);
  assert.equal((await request(demo)).id, id);
  const command = (action: string, extra = {}) => ({
    id,
    revision,
    action,
    ...extra,
  });
  await assert.rejects(
    request(
      command("upload"),
      new File(["bad"], "bad.png", { type: "image/png" }),
    ),
  );
  const png = await sharp({
    create: { width: 160, height: 160, channels: 3, background: "#196342" },
  })
    .png()
    .toBuffer();
  const { asset } = await request(
    command("upload"),
    new File([new Uint8Array(png)], "check.png", { type: "image/png" }),
  );
  await assert.rejects(request({ action: "asset", id: p.id, asset }));
  await assert.rejects(request(command("publish")));
  await assert.rejects(
    request(
      command("build", {
        outputs: ["APK"],
        key: randomUUID(),
        confirmed: true,
      }),
    ),
  );
  const save = command("save", { step: 5, design: { ...design, logo: asset } });
  const next = await request(save);
  await assert.rejects(request(save), /conflict/);
  const { token } = await request(command("share", next));
  assert.match((await shared(token)).logo!, /^data:image\/webp/);
  await request(command("revoke", next));
  await assert.rejects(shared(token));
  const restored = await request(
    command("restore", { ...next, target: revision }),
  );
  assert.equal((await request({ action: "open", id })).design.logo, null);
  await request(command("archive", restored));
  await assert.rejects(request({ action: "open", id }));
  console.log(
    "Studio access, validation, binding, revision, share and restore checks passed",
  );
} finally {
  await pool.end();
}
