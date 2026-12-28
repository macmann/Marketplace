import { randomBytes } from "node:crypto";
import { pool, query } from "../lib/db";
import { developmentOnly } from "../lib/commerce/development";
import assert from "node:assert/strict";
import { sha } from "../lib/builds/manifest";
developmentOnly();
const origin = process.env.APP_URL!;
assert.match(origin, /^http:\/\/localhost:\d+$/);
try {
  const [artifact] = await query(
    "SELECT id,digest,build FROM android_artifacts WHERE deleted IS NULL AND expires>now() ORDER BY filename LIMIT 1",
  );
  for (const name of ["ordinary", "operator"]) {
    const token = randomBytes(32).toString("hex");
    await query(
      "INSERT INTO sessions(token_hash,user_id,expires_at,authenticated_at) SELECT $1,id,now()+interval '1 minute',now() FROM users WHERE email=$2",
      [sha(token), name + "@wl.invalid"],
    );
    try {
      const post = (body: object, from = origin) =>
        fetch(origin + "/api/admin/android", {
          method: "POST",
          headers: {
            cookie: "market_session=" + token,
            origin: from,
            "content-type": "application/json",
          },
          body: JSON.stringify(body),
        });
      assert.equal(
        (await post({ action: "applications" }, "https://other.invalid"))
          .status,
        403,
      );
      const res = await post({ action: "download", id: artifact.id });
      assert.equal(res.status, name === "operator" ? 200 : 403);
      if (name === "operator") {
        assert.equal(
          sha(Buffer.from(await res.arrayBuffer())),
          artifact.digest,
        );
        assert.match(res.headers.get("cache-control")!, /no-store/);
        assert.equal(
          (await post({ action: "inspect", id: artifact.build })).status,
          200,
        );
        assert.equal((await post({ action: "history" })).status, 200);
      }
      console.log(name, res.status);
    } finally {
      await query("DELETE FROM sessions WHERE token_hash=$1", [sha(token)]);
    }
  }
} finally {
  await pool.end();
}
