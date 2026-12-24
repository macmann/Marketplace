import test from "node:test";
import assert from "node:assert/strict";
import { plan } from "./plan.mjs";

const xyz = { shopId: "shop_42", applicationId: "online.zaysine.shops.xyz", host: "xyz.zaysine.online" };
const input = { shopId: xyz.shopId, host: xyz.host, name: "XYZ", icon: "a".repeat(64),
  logo: "b".repeat(64), primary: "#245544", template: "boutique.v1" };
const first = plan(xyz, input);
const edit = patch => plan(xyz, { ...input, ...patch }, first);

test("initial build and identical replay", () => {
  assert.equal(first.action, "build");
  assert.equal(edit({}).action, "unchanged");
});
test("supported layouts and in-app art can change independently", () => {
  for (const patch of [{template:"catalog.v1"}, {primary:"#113355"}, {logo:"c".repeat(64)}])
    assert.equal(edit(patch).action, "publish-config");
});
test("launcher changes need binaries", () => {
  for (const patch of [{name:"XYZ Plus"}, {icon:"d".repeat(64)}])
    assert.equal(edit(patch).action, "build");
});
test("reject other stores, unknown templates and invalid assets", () => {
  for (const patch of [{shopId:"shop_99"}, {host:"abc.zaysine.online"}, {template:"unknown"},
    {icon:"https://example.org"}, {primary:"#fff"}]) assert.throws(() => edit(patch));
});
test("registered domain changes rebuild without changing the package", () => {
  const host = "newxyz.zaysine.online";
  assert.equal(plan({...xyz,host},{...input,host},first).action,"build");
  assert.throws(() => plan({...xyz,applicationId:"online.zaysine.shops.abc"},input,first));
});
