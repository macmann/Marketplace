import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { seal, open } from "../lib/factory/vault";
import { sha } from "../lib/builds/manifest";
test("isolated signer restore preserves identity and rejects tenant, origin, password material and ciphertext substitutions", () => {
  const binding = {
    app: randomUUID(),
    store: randomUUID(),
    package: "online.zaysine.shops.sample",
    origin: "https://staging.zaysine.online",
    certificate: sha(randomBytes(128)),
  };
  const root = randomBytes(32),
    bytes = randomBytes(2048),
    backup = seal(root, binding, bytes);
  const restored = Buffer.from(backup.toString("base64"), "base64");
  assert.deepEqual(open(root, binding, restored), bytes);
  assert.throws(() => open(randomBytes(32), binding, restored));
  for (const field of Object.keys(binding))
    assert.throws(() =>
      open(root, { ...binding, [field]: randomUUID() }, restored),
    );
  restored[64] ^= 1;
  assert.throws(() => open(root, binding, restored));
});
