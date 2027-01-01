# 1.0.0 release candidate · test code 15

The handoff contains separate development and release-test folders. Check SHA256SUMS at the package root before use. Each release-test folder contains report.json with version, UUIDs, certificate pins and byte counts.

| Test identity | Permanent package |
|---|---|
| Golden Rose | online.zaysine.shops.goldenrose |
| Nova Tech | online.zaysine.shops.novatech |
| ZaySine Merchant | online.zaysine.merchant |

Use a clean disposable Android emulator without existing installations of these packages. Verify with apksigner verify --print-certs FILE.apk and compare the SHA-256 to the APK entry. Use adb install FILE.apk then open the named app. An AAB is for bundletool validate --bundle FILE.aab and inspection. Do not install an AAB directly. Test signing certificates are short lived. Do not distribute or submit these files. The domain uat.zaysine.invalid deliberately has no public backend. Network errors are expected. Hosted tests installed 14, rejected an alternate signer and upgraded to 15. The handoff includes 15 only.

Development builds use the preview or debug namespace and local services. Recreate matching fixture identities and origins before connected testing. A new database normally requires regenerated previews. Follow the workflow emulator setup and adb reverse tcp:3030 tcp:3030 for localhost when applicable. An external phone cannot reach the workspace by localhost. Use an approved isolated staging deployment and newly bound previews for field testing. Never replace a customer's installed application or clear real user data during a test. No production-signed file is supplied.

The customer previews are 1.0.0 code 2, the Merchant debug app is 1.0.4-dev code 14. They share disposable development certificate SHA-256 41dab66573d254032f0e0a00d708a1d5198a1dff62a421422a3fb2d28773ec17. The raw local Merchant debug AAB was unsigned. The handoff copy was signed separately with the matching debug keystore and checked by jarsigner, keytool and bundletool. The non-debug customers display version 1.0.0 and Merchant displays 1.0.0-rc.1. Hosted emulator runs use independent disposable CI keys. Their signatures will not update the handoff files.
