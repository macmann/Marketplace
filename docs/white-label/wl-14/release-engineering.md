# Build and continuity runbook

Use the Android development builder workflow on wl-14 with a new loopback wl_test, migrated schema, store-fixtures and android-demo. JDK 17, SDK and build-tools 35, Gradle wrapper and bundletool 1.18.1 are pinned by the test setup. Set BUNDLETOOL to the verified jar and RC_DIRECTORY to an absent absolute directory outside the checkout. Run bash scripts/rc-pair.sh. It refuses to initialize an existing directory. Never rerun initialization to resolve a lost key.

rc-input.ts validates the build digest against the recorded source and current published store, brand, package and application. rc-build.sh compiles customRelease for customer and release for staff. Only the reserved HTTPS test origin is supported. Both builds retain normal resources and serialization. R8 and shrinking are off. Keep them off until reflection, serialization, templates, media, Burmese fonts, links, login, checkout and sharing have passed in the optimized binary. No optimized runtime claim.

For a new test build with the same identity and a strictly higher integer use scripts/rc-build.sh goldenrose 16 then python3 scripts/rc-test.py sign goldenrose 16. Verify independently with python3 scripts/rc-test.py verify goldenrose 16. Inspect the signed manifest, DEX binding, bundletool validation, SHA-256, signer and installed package. The private registry and passwords must stay outside artifacts. A missing, retired or mismatched profile, altered file, wrong origin, identity, debug flag or duplicate version blocks promotion. Never override a failing check.

| Role | Custody and scope |
|---|---|
| Debug and durable development | Local disposable key or fixed protected development keystore for upgrade tests. Debug identity only. |
| Merchant preview | Per-app protected environment and ANDROID_SIGNERS public pin. See master steps 13–17. |
| Direct distribution | Future dedicated installed signer per permanent package. Require dual custody and independent pin approval. The test APK key cannot be promoted. |
| Play upload | Future separate key signs the AAB sent for review. Request an upload reset through Play if lost. |
| Play app signing | Google-held installed certificate reference. Use its SHA-256 for links and upgrade comparisons. Plan cross-channel signing before the first install. |

Before any real release record the owner, immutable app/store UUIDs, package, channel, alias, certificate dates, SHA-256, last accepted code, artifact digest and approval in an access-controlled register. Keep two encrypted offline copies in separate locations and escrow passwords separately. Quarterly restore one copy on a clean offline host, compare keytool export to the independent pin, sign a disposable higher-version fixture, verify on a test device, record witnesses and remove the working copy. On loss freeze dispatch, preserve audit history and revoke runner access. Recover only the original approved key. Escalate a compromised direct signer for supported lineage rotation or a separately approved migration. Do not silently mint a replacement. For Play use Console recovery for the affected role.
