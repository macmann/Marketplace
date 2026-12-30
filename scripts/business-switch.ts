import assert from "node:assert/strict";
import { randomUUID as uid } from "node:crypto";
import { pool, query } from "../lib/db";
import { resolve } from "../lib/commerce/stores";
import { developmentOnly } from "../lib/commerce/development";
import { business } from "../lib/business/service";
developmentOnly();
try {
  const xyz = (await resolve("xyz.localhost"))!,
    abc = (await resolve("abc.localhost"))!;
  const [{ id: user }] = await query(
    "select id from users where email='xyz@wl.invalid'",
  );
  assert.equal(
    (
      await query(
        "select 1 from business_drafts where store_id=$1 and actor=$2 and mode='order'",
        [xyz.id, user],
      )
    ).length,
    0,
    "Requires a fresh XYZ fixture",
  );
  const [member] = await query(
    "insert into store_memberships(store_id,user_id,role,created_by) values ($1,$2,'MANAGER',$2) returning id",
    [abc.id, user],
  );
  const draft = async (store: typeof xyz, body?: string): Promise<any> =>
    business(store, user, uid(), { action: "draft", mode: "order", body });
  try {
    const a = await business(xyz, user, uid(), { action: "context" });
    const b = await business(abc, user, uid(), { action: "context" });
    assert("scope" in a && "scope" in b && a.scope !== b.scope);
    await draft(xyz, "xyz draft");
    assert.equal((await draft(abc)).body, "");
    await draft(abc, "abc draft");
    assert.equal((await draft(xyz)).body, "xyz draft");
    assert.equal((await draft(abc)).body, "abc draft");
    await query(
      "update business_drafts set updated=now()-interval '25 hours' where store_id=$1 and actor=$2",
      [abc.id, user],
    );
    assert.equal((await draft(abc)).body, "");
    await query("update store_memberships set status='REVOKED' where id=$1", [
      member.id,
    ]);
    await assert.rejects(draft(abc), /denied/i);
    assert.equal((await draft(xyz)).body, "xyz draft");
    console.log(
      "Same operator draft isolation, expiry and store-specific revocation passed",
    );
  } finally {
    await draft(xyz, "");
    await query("delete from store_memberships where id=$1", [member.id]);
  }
} finally {
  await pool.end();
}
