import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { SignJWT, generateKeyPair } from "jose";
import { runnerIdentity } from "../lib/builds/runner";
import { capabilities } from "../lib/studio/service";
import { templates, design, defaults } from "../lib/studio/design";

test("Studio grants no partial access to non-administrators", () => {
  for (const role of ["SUPPORT", "MODERATOR", "USER", "OWNER", ""])
    assert.deepEqual(capabilities(role), []);
  assert.ok(capabilities("ADMIN").includes("publish"));
});
for (const template of templates)
  test("Bounded Studio composition " + template, () => {
    const d = {
      template,
      sections: defaults(template),
      name: "ရွှေ",
      primary: "#9D315F",
      secondary: "#fff5f5",
      background: "#9d315f",
      catalogue: "Fashion",
      locale: "my",
      logo: null,
      splash: null,
      launcher: null,
      versionName: "1.0.0",
    };
    assert.equal(design.parse(d).primary, "#9d315f");
    for (const patch of [
      { name: "<script>" },
      { sections: d.sections.slice(1) },
      { sections: d.sections.toReversed() },
      { sections: [...d.sections, ...d.sections] },
      { sections: d.sections.map((s) => ({ ...s, visible: false })) },
      { launcher: "../asset" },
      { package: "other" },
      { primary: "red" },
      { versionName: "1" },
    ])
      assert.equal(design.safeParse({ ...d, ...patch }).success, false);
  });
test("Runner accepts only the pinned workflow dispatch and build audience", async () => {
  const { privateKey, publicKey } = await generateKeyPair("RS256"),
    build = randomUUID(),
    source = "a".repeat(40),
    ref = "refs/heads/wl-07",
    repository = "macmann/Marketplace";
  const claims = {
    repository,
    ref,
    sha: source,
    workflow_sha: source,
    event_name: "workflow_dispatch",
    run_attempt: "1",
    run_id: "125",
    workflow_ref:
      repository + "/.github/workflows/android-white-label-build.yml@" + ref,
  };
  const check = async (
    patch: Record<string, string>,
    audience = build,
    expiry = "60s",
  ) => {
    const token = await new SignJWT({ ...claims, ...patch })
      .setProtectedHeader({ alg: "RS256" })
      .setIssuedAt()
      .setExpirationTime(expiry)
      .setIssuer("https://token.actions.githubusercontent.com")
      .setAudience("zaysine-build-" + audience)
      .sign(privateKey);
    return runnerIdentity(token, build, source, "wl-07", async () => publicKey);
  };
  assert.equal(await check({}), "125");
  for (const field of Object.keys(claims))
    await assert.rejects(check({ [field]: "other" }));
  await assert.rejects(check({}, randomUUID()));
  await assert.rejects(check({}, build, "-1s"));
});
import { contrast } from "../lib/studio/design";
test("Colour warning distinguishes equal and high contrast palettes", () => {
  assert.equal(contrast("#ffffff", "#000000"), 21);
  assert.equal(contrast("#aaaaaa", "#aaaaaa"), 1);
  assert.ok(contrast("#9D315F", "#fff5f5") > 4.5);
});
