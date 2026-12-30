# Development distribution

Application label **ZaySine Merchant**, registered identity online.zaysine.merchant, installed package online.zaysine.merchant.debug, version 1.0.0-dev (10). The API registration UUID identifies the application. Android separately enforces installed package and signing certificate.

The attached local artifacts use the following SHA-256 digests.

```text
246be9850db535f952b6b58083fc3b848ccc4b370562123033c1ff829a7a38db  ZaySine-Merchant-1.0.0-dev.apk
bfa44460ff6b62ecf4c0910c112700f6e20693c6016453cc8a0a03441b69850c  ZaySine-Merchant-1.0.0-dev.aab
41dab66573d254032f0e0a00d708a1d5198a1dff62a421422a3fb2d28773ec17  development certificate
```

The staging script inspects the APK manifest, verifies the APK with apksigner, signs an unsigned development bundle with the same debug key and verifies with jarsigner and keytool. Self-signed certificate trust warnings are expected. Local bundletool validation and manifest inspection passed. Always take the AAB from build/artifacts. CI issues its own development key and checksum report per runner. Different signing keys cannot update one another.

In an authorized test environment download the workflow artifact from [Android merchant](https://github.com/macmann/Marketplace/actions/workflows/merchant.yml) after a successful upload. Retention is 14 days. Only distribute through an access-controlled channel. Verify SHA256SUMS and identity.txt independently. Use a disposable device connected to the fixture server.

```sh
adb reverse tcp:3030 tcp:3030
adb install -r ZaySine-Merchant-1.0.0-dev.apk
```

The AAB is for inspection and bundle testing. It cannot be installed directly. For manual pilot distribution build against an approved HTTPS test origin and maintain one dedicated test signing identity across upgrades. Grant install permission only to the intended installer and withdraw it afterwards. Do not upload debug builds to Play. No private keys are distributed.
