import test from "node:test";
import assert from "node:assert/strict";
import { classify, domain, normalize } from "../lib/commerce/host";
process.env.PLATFORM_ROOT_DOMAIN = "zaysine.online";
process.env.WHITE_LABEL_ENABLED = "true";
test("canonical hosts and local ports", () => {
  for (const root of ["www.zaysine.online", "zaysine.online", "localhost:3000"])
    assert.equal(classify(root).kind, "MARKETPLACE");
  assert.deepEqual(classify("XYZ.ZaySine.Online.:443"), {
    kind: "STOREFRONT",
    hostname: "xyz.zaysine.online",
  });
});
test("reject malformed or unrelated hosts", () => {
  for (const raw of [
    "",
    "a..b",
    "u@abc.com",
    "abc:65536",
    "abc:0",
    "a/b",
    "abc:443:8",
    "-bad.com",
    "bad-.com",
    "a".repeat(64) + ".com",
    "abc.com ",
    "a.".repeat(130) + "a",
  ])
    assert.equal(normalize(raw), null);
  for (const raw of [
    "a.xyz.zaysine.online",
    "zaysine.online.example",
    "evilzaysine.online",
  ])
    assert.equal(classify(raw).kind, "UNKNOWN");
});
test("infrastructure labels cannot be assigned", () => {
  for (const slug of [
    "vpn",
    "admin",
    "accounts",
    "www",
    "assets",
    "root",
    "api",
    "builder",
    "a.b",
    "-xyz",
    "a/",
  ]) {
    assert.throws(() => domain(slug));
  }
});
test("flag is closed by default and rejects typos", () => {
  delete process.env.WHITE_LABEL_ENABLED;
  assert.equal(classify("xyz.zaysine.online").kind, "UNKNOWN");
  process.env.WHITE_LABEL_ENABLED = "yes";
  assert.throws(() => classify("abc.zaysine.online"));
});
