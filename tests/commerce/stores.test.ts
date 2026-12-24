import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { pool, query } from "../../lib/db";
import { developmentOnly } from "../../lib/commerce/development";
import { administer, manage, resolve } from "../../lib/commerce/stores";
developmentOnly();
after(() => pool.end());
const users = Object.fromEntries(
  (
    await query("SELECT id,name FROM users WHERE email LIKE '%@wl.invalid'")
  ).map((u) => [u.name, u.id]),
);
const x = (await resolve("xyz.localhost"))!,
  a = (await resolve("abc.localhost"))!;
const slug = "run-" + randomUUID(),
  host = slug + ".localhost";
const admin = administer.bind(null, users.operator);
const create = {
  action: "create",
  slug,
  name: "Disposable",
  owner: users.xyz,
} as const;
const settings = {
  action: "settings",
  description: "Updated",
  accent: "#123456",
  locale: "my",
} as const;
test("parallel resolution is isolated and registered only", async () => {
  assert.equal(await resolve("unknown.localhost"), null);
  await Promise.all(
    Array.from({ length: 50 }, async (_, i) => {
      const store = i % 2 ? x : a;
      assert.equal(
        (await resolve(store.hostname))?.slug,
        i % 2 ? "xyz" : "abc",
      );
      assert.equal((await manage(store, users.manager)).auth.role, "MANAGER");
    }),
  );
});
test("membership, platform and store checks are independent", async () => {
  await manage(x, users.xyz);
  await manage(a, users.abc);
  await manage(x, users.fulfilment);
  for (const who of ["abc", "ordinary", "moderator", "operator", "paused"])
    await assert.rejects(manage(x, users[who]));
  await assert.rejects(manage(a, users.xyz));
  await assert.rejects(manage({ ...a, id: x.id }, users.manager));
  await assert.rejects(manage(x, users.viewer, settings));
  await assert.rejects(
    manage(x, users.staff, {
      action: "member",
      member: { user: users.staff, role: "OWNER", status: "ACTIVE" },
    }),
  );
  await assert.rejects(administer(users.xyz, create));
});
test("failed assignment rolls back store and owner", async () => {
  await assert.rejects(admin({ ...create, owner: randomUUID() }));
  assert.equal(
    (await query("SELECT id FROM stores WHERE slug=$1", [slug])).length,
    0,
  );
});
test("lifecycle, write isolation, owner races and retired domains", async () => {
  const id = await admin(create);
  assert.equal(await resolve(host), null);
  await admin({ action: "ACTIVE", slug });
  const s = (await resolve(host))!;
  await assert.rejects(
    query(
      "INSERT INTO store_memberships(store_id,user_id,role,created_by) VALUES($1,$2,'OWNER',$2)",
      [id, users.xyz],
    ),
  );
  await assert.rejects(
    query("INSERT INTO store_domains(store_id,hostname) VALUES($1,$2)", [
      a.id,
      host,
    ]),
  );
  await assert.rejects(admin({ action: "ARCHIVED", slug }));
  await assert.rejects(
    manage(s, users.xyz, {
      action: "member",
      member: { user: users.xyz, role: "OWNER", status: "SUSPENDED" },
    }),
  );
  await manage(s, users.xyz, {
    action: "member",
    member: { user: users.manager, role: "MANAGER", status: "ACTIVE" },
  });
  await manage(s, users.manager, { action: "rename", name: "New name" });
  assert.equal((await resolve(host))?.display_name, "New name");
  await assert.rejects(manage(s, users.manager, { action: "audit" }));
  await assert.rejects(
    manage(s, users.manager, {
      action: "member",
      member: { user: users.manager, role: "OWNER", status: "ACTIVE" },
    }),
  );
  await manage(s, users.manager, settings);
  assert.equal((await resolve(host))?.description, settings.description);
  assert.deepEqual(await resolve(x.hostname), x);
  await manage(s, users.xyz, {
    action: "member",
    member: { user: users.abc, status: "ACTIVE", role: "OWNER" },
  });
  const race = await Promise.allSettled(
    [users.xyz, users.abc].map((user) =>
      admin({
        action: "member",
        slug,
        member: { user, status: "REVOKED", role: "OWNER" },
      }),
    ),
  );
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
  const revoked = race[0].status === "fulfilled" ? users.xyz : users.abc;
  await assert.rejects(manage(s, revoked));
  await admin({ action: "SUSPENDED", slug });
  assert.equal(await resolve(host), null);
  await assert.rejects(
    manage(s, revoked === users.xyz ? users.abc : users.xyz),
  );
  await admin({ action: "ACTIVE", slug });
  await query("UPDATE store_domains SET verified_at=NULL WHERE store_id=$1", [
    id,
  ]);
  assert.equal(await resolve(host), null);
  await query("UPDATE store_domains SET verified_at=now() WHERE store_id=$1", [
    id,
  ]);
  await admin({ action: "retire", slug, label: slug });
  assert.equal(await resolve(host), null);
  await assert.rejects(
    query("INSERT INTO store_domains(store_id,hostname) VALUES($1,$2)", [
      a.id,
      host,
    ]),
  );
  await admin({ action: "assign", slug, label: slug + "-new" });
  await admin({ action: "SUSPENDED", slug });
  await admin({ action: "ARCHIVED", slug });
  assert.equal(await resolve(slug + "-new.localhost"), null);
  await assert.rejects(admin({ action: "ACTIVE", slug }));
  assert.ok(
    (await query("SELECT * FROM store_events WHERE store_id=$1", [id]))
      .length >= 10,
  );
});
test("disabling blocks even previously resolved contexts and administrators", async () => {
  process.env.WHITE_LABEL_ENABLED = "false";
  try {
    assert.equal(await resolve(x.hostname), null);
    await assert.rejects(manage(x, users.xyz, settings));
    await assert.rejects(admin({ action: "list" }));
  } finally {
    process.env.WHITE_LABEL_ENABLED = "true";
  }
});
