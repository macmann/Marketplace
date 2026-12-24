import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import { pool, query } from "../../lib/db";
import { developmentOnly } from "../../lib/commerce/development";
import { administer, resolve, manage } from "../../lib/commerce/stores";
import {
  start,
  save,
  publish,
  decide,
  available,
} from "../../lib/commerce/applications";
import { invite, accept } from "../../lib/commerce/invitations";
import {
  logo,
  editMember,
  updateProfile,
  profile,
} from "../../lib/commerce/profile";
developmentOnly();
delete process.env.SMTP_HOST;
after(() => pool.end());
const users = Object.fromEntries(
  (
    await query("SELECT id,name FROM users WHERE email LIKE '%@wl.invalid'")
  ).map((u) => [u.name, u.id]),
);
const op = users.operator;
const label = "shop-" + randomUUID();
const input = {
  name: "ရွှေဆိုင်",
  category: "Gifts",
  locale: "my",
  phone: "1234567",
  mall: true,
};
const edit = {
  label,
  input,
  email: "abc@wl.invalid",
  submit: false,
  revision: 1,
  step: 1,
};
const create = () => start(op, true, randomUUID());
const admin = administer.bind(null, op);
async function storeForTest() {
  const slug = "store-" + randomUUID();
  await admin({ action: "create", slug, name: slug, owner: users.xyz });
  await admin({ action: "ACTIVE", slug });
  return (await resolve(slug + ".localhost"))!;
}
const staff = {
  action: "invite",
  email: "staff@wl.invalid",
  role: "STAFF",
  transfer: false,
} as const;
const transfer = { ...staff, transfer: true };
// Only test accounts in wl_test. Substitute a fresh digest to exercise acceptance without SMTP.
async function tokenFor(id: string) {
  const key = randomBytes(32).toString("base64url");
  await query("UPDATE merchant_invites SET digest=$1 WHERE id=$2", [
    createHash("sha256").update(key).digest("hex"),
    id,
  ]);
  return key;
}
async function pending(store: string) {
  const [row] = await query(
    "SELECT id,delivery,role,digest FROM merchant_invites WHERE store_id=$1 AND status='PENDING'",
    [store],
  );
  return row;
}
test("self enrollment flag is independent of existing management and operator authority", async () => {
  process.env.MERCHANT_SELF_REGISTRATION_ENABLED = "false";
  try {
    await assert.rejects(start(users.viewer, false, randomUUID()));
    await assert.rejects(start(users.moderator, true, randomUUID()));
    await manage((await resolve("xyz.localhost"))!, users.xyz);
    const id = await create();
    await decide(op, id, 1, "WITHDRAWN");
    await assert.rejects(save(op, id, edit));
  } finally {
    process.env.MERCHANT_SELF_REGISTRATION_ENABLED = "true";
  }
});
test("concurrent address holds, expiry, legacy assignments and historical protection", async () => {
  const ids = await Promise.all([create(), create()]);
  const results = await Promise.allSettled(ids.map((id) => save(op, id, edit)));
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  const ix = results[0].status === "fulfilled" ? 0 : 1;
  await assert.rejects(
    admin({
      action: "create",
      slug: label,
      name: "Reserved",
      owner: users.abc,
    }),
  );
  assert.equal(await available(label, ids[1 - ix]), false);
  await query(
    "UPDATE merchant_applications SET reserved_until=now()-interval '1 second' WHERE id=$1",
    [ids[ix]],
  );
  await save(op, ids[1 - ix], edit);
  await assert.rejects(save(op, ids[ix], { ...edit, revision: 2 }));
  await decide(op, ids[1 - ix], 2, "WITHDRAWN");
  await admin({
    action: "create",
    slug: label,
    name: "After release",
    owner: users.abc,
  });
  await admin({ action: "retire", slug: label, label });
  for (const bad of [label, "abc", "vpn", "bad.host", "bad-"])
    await assert.rejects(
      save(op, ids[ix], { ...edit, revision: 2, label: bad }),
    );
});
test("draft access, stale revisions, review conflicts, rejection and publication gate", async () => {
  const id = await create();
  await assert.rejects(save(users.manager, id, edit));
  await save(op, id, { ...edit, input: {}, label: "" });
  await assert.rejects(
    save(op, id, { ...edit, revision: 2, input: {}, submit: true }),
  );
  const data = { ...edit, label: randomUUID(), revision: 2, submit: true };
  await save(op, id, data);
  await assert.rejects(save(op, id, data));
  await assert.rejects(decide(users.viewer, id, 3, "UNDER_REVIEW"));
  await assert.rejects(decide(op, id, 3, "APPROVED"));
  await decide(op, id, 3, "UNDER_REVIEW");
  await assert.rejects(decide(op, id, 4, "APPROVED"));
  await assert.rejects(decide(op, id, 4, "REJECTED"));
  const race = await Promise.allSettled(
    [1, 2].map(() => decide(op, id, 4, "REJECTED", "Incomplete")),
  );
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
  await assert.rejects(publish(op, id, 5));
});
test("assisted approval requires verified recipient, creates one independent store", async () => {
  const id = await create();
  const address = randomUUID();
  await save(op, id, { ...edit, label: address, submit: true });
  assert.equal(await invite(op, { application: id }, staff), false);
  const [row] = await query(
    "SELECT * FROM merchant_invites WHERE application=$1",
    [id],
  );
  assert.equal(row.delivery, "FAILED");
  const token = await tokenFor(row.id);
  await assert.rejects(accept(users.staff, token, true));
  await assert.rejects(accept(users.abc, token, false));
  await accept(users.abc, token, true);
  await assert.rejects(accept(users.abc, token, true));
  await decide(op, id, 3, "UNDER_REVIEW");
  await decide(op, id, 4, "APPROVED");
  await assert.rejects(save(op, id, { ...edit, revision: 5 }));
  assert.equal(await resolve(address + ".localhost"), null);
  const race = await Promise.allSettled([1, 2].map(() => publish(op, id, 5)));
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
  const s = (await resolve(address + ".localhost"))!;
  assert.equal(s.display_name, input.name);
  await assert.rejects(manage(s, op));
  await manage(s, users.abc);
  const [r] = await query(
    "SELECT public_info,marketplace_visible FROM stores WHERE id=$1",
    [s.id],
  );
  assert.equal(r.public_info.mall, true);
  assert.equal(r.marketplace_visible, false);
  assert.ok(!JSON.stringify(r.public_info).includes("abc@wl.invalid"));
});
test("staff scope, supersession, expiry, revocation, replay and denied escalation", async () => {
  const store = await storeForTest();
  const target = { store };
  await assert.rejects(invite(users.xyz, target, { ...staff, role: "OWNER" }));
  await invite(users.xyz, target, staff);
  const first = await pending(store.id),
    a = await tokenFor(first.id);
  await invite(users.xyz, target, { action: "resend", id: first.id });
  await assert.rejects(accept(users.staff, a, true), /revoked/);
  const second = await pending(store.id),
    b = await tokenFor(second.id);
  await query("UPDATE merchant_invites SET expires_at=now() WHERE id=$1", [
    second.id,
  ]);
  await assert.rejects(accept(users.staff, b, true), /expired/);
  await invite(users.xyz, target, { action: "revoke", id: second.id });
  await invite(users.xyz, target, staff);
  const third = await pending(store.id),
    c = await tokenFor(third.id);
  await assert.rejects(accept(users.abc, c, true), /recipient/);
  const race = await Promise.allSettled(
    [1, 2].map(() => accept(users.staff, c, true)),
  );
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
  const { auth } = await manage(store, users.staff);
  assert.equal(auth.role, "STAFF");
  await assert.rejects(invite(users.staff, target, transfer));
  await assert.rejects(
    editMember(users.xyz, store, auth.id, "OWNER", "ACTIVE"),
  );
  await editMember(users.xyz, store, auth.id, "MANAGER", "ACTIVE");
  await assert.rejects(
    editMember(users.staff, store, auth.id, "OWNER", "ACTIVE"),
  );
  await editMember(users.xyz, store, auth.id, "MANAGER", "SUSPENDED");
  await assert.rejects(manage(store, users.staff));
});
test("ownership transfer changes only the issuer, revalidates authority and preserves an owner", async () => {
  const store = await storeForTest();
  const target = { store };
  await invite(users.xyz, target, transfer);
  const first = await pending(store.id);
  const key = await tokenFor(first.id);
  await admin({
    action: "member",
    slug: store.slug,
    member: { user: users.xyz, role: "OWNER", status: "ACTIVE" },
  });
  await assert.rejects(accept(users.staff, key, true), /stale/);
  await invite(users.xyz, target, { action: "resend", id: first.id });
  const secret = await tokenFor((await pending(store.id)).id);
  const race = await Promise.allSettled(
    [1, 2].map(() => accept(users.staff, secret, true)),
  );
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal((await manage(store, users.staff)).auth.role, "OWNER");
  assert.equal((await manage(store, users.xyz)).auth.role, "MANAGER");
  await assert.rejects(invite(users.xyz, target, transfer));
});
test("profile isolation and invalid raster replacement protection", async () => {
  const s = await storeForTest();
  const other = await storeForTest();
  const [before] = await query("SELECT * FROM stores WHERE id=$1", [other.id]);
  await assert.rejects(updateProfile(users.abc, s, 1, input));
  await assert.rejects(
    updateProfile(users.xyz, { ...s, id: other.id }, 1, input),
  );
  await assert.rejects(
    logo(new File(["<script>alert(1)</script>"], "image.jpg")),
  );
  await assert.rejects(logo(new File([new Uint8Array(5242881)], "large.png")));
  await assert.rejects(
    updateProfile(users.xyz, s, 1, { ...input, primary: "url(x)" }),
  );
  await updateProfile(users.xyz, s, 1, { ...input, logo: "other-store-id" });
  await assert.rejects(updateProfile(users.xyz, s, 1, input));
  assert.deepEqual(
    (await query("SELECT * FROM stores WHERE id=$1", [other.id]))[0],
    before,
  );
  assert.equal(profile.parse({ ...input, logo: "other-store-id" }).version, 1);
  assert.equal(
    (await query("SELECT logo FROM stores WHERE id=$1", [s.id]))[0].logo,
    null,
  );
});
