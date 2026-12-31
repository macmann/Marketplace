# Development package and installation

All supplied APKs use http://localhost:3030 and debug signing. They require a connected device, adb reverse and a matching test server. These builds cannot operate independently on an ordinary phone. Never distribute them publicly. Verify the SHA256SUMS and identity.txt included in the private package. Install the APKs on a disposable Android 8+ device. The AAB is for inspection.

| File | Installed application | Version |
| --- | --- | --- |
| ZaySine-Merchant-1.0.0-dev.apk | online.zaysine.merchant.debug | 10 |
| ZaySine-Merchant-1.0.1-dev.apk | online.zaysine.merchant.debug | 11 |
| Golden-Rose.apk | online.zaysine.shops.goldenrose.debug | 10 |
| Nova-Tech.apk | online.zaysine.shops.novatech.debug | 10 |

Local API fixture application IDs are 00000003-0000-4000-8000-000000000003 for Merchant, f025dbcd-8ff2-46bf-abf1-87814629b0ee for Golden Rose and 83ec8f71-4ed2-4560-ab6f-7623d3351cdb for Nova Tech. The customer builds pin their respective store UUIDs. Both bootstrap endpoints returned READY. A newly seeded database creates new IDs. Rebuild the customer apps against that database. Never change live tenant IDs to match test APKs.

Use the environment, database migrations, isolated seed and server commands in .github/workflows/merchant.yml. Supply ephemeral fixture passwords and import secrets. Use PostgreSQL 17 on loopback with database wl_test, Redis, enabled mobile and merchant services, synthetic imports and the existing commercial flags. Start the standalone server on port 3030. The automated test drives the worker directly. Interactive import testing needs the existing worker with the same environment.

From mobile/android with JDK 17, Android platform 35 and build-tools 35.0.0 run the following in a fresh development workspace. Use the same MERCHANT_DEBUG_KEYSTORE for the entire sequence, provisioned as in CI.

```sh
./gradlew :merchant:assembleDebug :merchant:bundleDebug
bash scripts/verify-merchant.sh
bash scripts/prepare-sender.sh
./gradlew :sender:assembleDebug :merchant:assembleDebug -PmerchantCode=11
bash scripts/pilot-customers.sh
bash scripts/pilot-package.sh
cd merchant/build/artifacts
sha256sum -c SHA256SUMS
adb reverse tcp:3030 tcp:3030
adb install -r Golden-Rose.apk
adb install -r Nova-Tech.apk
adb install -r ZaySine-Merchant-1.0.0-dev.apk
# After creating the disposable draft
adb install -r ZaySine-Merchant-1.0.1-dev.apk
```

For approved staging use -PmerchantOrigin=https://api.example.org with -PmerchantUuid and an approved Android MERCHANT registration. The customer module takes -PcustomerOrigin=https://api.example.org and -PpilotShops=true plus -PgoldenroseApp, -PgoldenroseStore, -PnovatechApp and -PnovatechStore from that environment. Staging customer domains must match the configured slug.zaysine.online trust boundary. Do not mix local registrations with staging.

The hosted script installs three independent apps plus a test sender, checks package UIDs, customer branding, authenticated accounts, private markers, sign-out isolation, sharing and an upgrade. It uses UI Automator assertions because merchant window capture is protected. No local KVM device was available. Installed coexistence and both customer sign-ins passed on the first hosted attempt. Native Keystore continuity, pending-operation upgrade and customer upgrade remain unproven locally. For the separate customer upgrade harness see scripts/android-emulator.sh. Persistent upgrades across independent jobs need a protected authorized test signer. Ephemeral hosted signers only guarantee continuity within one job.

## Installed evidence update

[API 35 run 52932830798](https://github.com/macmann/Marketplace/actions/runs/52932830798) supersedes the earlier local-only observations. Both customer apps signed in separately and the sender cold-launched Merchant. The merchant authorized Golden Rose, reviewed an image and caption, cancelled, edited a product and upgraded using adb install -r. The script verified versionCode 11, restored authentication, selected the same store and recovered PilotDraft. Album controls, document input, MP4 review, malformed and oversized inputs passed. A previously shared URI retained access in the missing-grant test. The sender now isolates that negative case on a dedicated URI and revokes any prior grant. This evidence does not establish a pending financial operation through an upgrade.
