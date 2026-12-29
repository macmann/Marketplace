import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { developmentOnly } from "../lib/commerce/development";
import { pool, query } from "../lib/db";
import { resolve } from "../lib/commerce/stores";
import { run } from "../lib/orders/service";
import { notify } from "../lib/orders/worker";
developmentOnly();
try {
  const store = (await resolve("goldenrose.localhost"))!;
  const [actor] = await query(
    "select id from users where email='operator@wl.invalid'",
  );
  const ctx = {
    store,
    user: actor.id,
    guest: randomUUID(),
    channel: "web" as const,
    merchant: true,
  };
  const send = (c: object) => run(ctx, randomUUID(), c);
  const consent = (events: string[], lang: string) =>
    send({ action: "alerts", events, lang });
  const normal = ["new", "payment", "cancel"];
  await consent(normal, "my");
  const samples: number[] = [];
  const jobs = await query(
    "INSERT INTO order_outbox(store_id,actor,chat,event,operation) SELECT store_id,actor,chat,'test',gen_random_uuid() FROM order_alerts CROSS JOIN generate_series(1,40) WHERE store_id=$1 AND actor=$2 RETURNING id",
    [store.id, actor.id],
  );
  assert.equal(jobs.length, 40);
  const id = jobs[0].id;
  await query(
    "UPDATE order_outbox SET tries=1,due=now()-interval '1 second',status='sending' WHERE id=$1",
    [id],
  );
  await query("INSERT INTO order_deliveries(job,attempt) VALUES ($1,1)", [id]);
  let calls = 0;
  const transport = {
    send: async (_: string, text: string) => {
      assert(
        text.includes("စမ်းသပ်ချက်") &&
          text.includes("goldenrose.localhost/manage/orders"),
      );
      calls++;
      return calls;
    },
  };
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (true) {
        const start = performance.now();
        if (!(await notify(transport, store.id))) return;
        samples.push(performance.now() - start);
      }
    }),
  );
  assert.equal(calls, 40);
  const [recovered] = await query(
    "SELECT status,tries FROM order_outbox WHERE id=$1",
    [id],
  );
  assert.equal(recovered.status, "sent");
  assert.equal(recovered.tries, 2);
  samples.sort((a, b) => a - b);
  console.log(
    "40 simulated sends, 4 consumers, p50/p95 milliseconds",
    samples[19].toFixed(1),
    samples[37].toFixed(1),
  );
  await send({ action: "test" });
  await consent([], "en");
  assert.equal(await notify(transport, store.id), false);
  assert.equal(calls, 40);
  await consent(normal, "en");
  await send({ action: "test" });
  const [member] = await query(
    "SELECT id,role FROM store_memberships WHERE store_id=$1 AND user_id=$2",
    [store.id, actor.id],
  );
  try {
    await query("UPDATE store_memberships SET role='VIEWER' WHERE id=$1", [
      member.id,
    ]);
    assert(await notify(transport, store.id));
    assert.equal(calls, 40);
  } finally {
    await query("UPDATE store_memberships SET role=$2 WHERE id=$1", [
      member.id,
      member.role,
    ]);
  }
  console.log(
    "Passed interruption, concurrent claims, revocation and membership revalidation",
  );
} finally {
  await pool.end();
}
