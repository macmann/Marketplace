// Run only after seeding the isolated store fixtures.
import { initialTransform } from "../lib/studio/design";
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
  const others = await query(
    "select id from users where email in ('ordinary@wl.invalid','xyz@wl.invalid','manager@wl.invalid','moderator@wl.invalid')",
  );
  assert.equal(others.length, 4);
  for (const other of others)
    await assert.rejects(studio(other.id, { action: "overview" }));
  const [transient] = await query(
    "insert into users(name,email,password_hash,role,email_verified) select 'Revocation probe',$1,password_hash,'ADMIN',true from users where email='ordinary@wl.invalid' returning id",
    [randomUUID() + "@wl.invalid"],
  );
  try {
    await studio(transient.id, { action: "overview" });
    await query("update users set suspended=true where id=$1", [transient.id]);
    await assert.rejects(studio(transient.id, { action: "overview" }));
    await query("update users set suspended=false,role='SUPPORT' where id=$1", [
      transient.id,
    ]);
    await assert.rejects(studio(transient.id, { action: "overview" }));
  } finally {
    await query("delete from users where id=$1", [transient.id]);
  }

  const request = (input: object, file?: File) =>
    studio(admin.id, input, file) as Promise<any>;

  const { stores, builds } = await request({ action: "overview" });
  if (builds.length > 1) {
    const page = await request({ action: "older", before: builds[0].id });
    assert.equal(page[0].id, builds[1].id);
    const selected = await request({ action: "overview", build: builds[1].id });
    assert.equal(selected.builds[0].id, builds[1].id);
  }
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
  await assert.rejects(
    request(command("save", { step: 3, design: { ...design, logo: asset } })),
    /asset/,
  );
  const generate = command("derive", { source: asset, edit: initialTransform });
  const assets = await request(generate);
  assert.deepEqual(await request(generate), assets);
  const save = command("save", {
    step: 5,
    design: { ...design, ...assets, master: asset, edit: initialTransform },
  });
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
  const convert = command("convert", restored);
  const result = await request(convert);
  assert.equal((await request(convert)).onboarding, result.onboarding);
  const [draft] = await query(
    "select method,status from merchant_applications where id=$1",
    [result.onboarding],
  );
  assert.equal(draft.method, "ASSISTED");
  assert.equal(draft.status, "DRAFT");
  await request(command("archive", restored));
  await assert.rejects(request({ action: "open", id }));
  console.log(
    "Studio access, validation, binding, revision, share and restore checks passed",
  );
} finally {
  await pool.end();
}
