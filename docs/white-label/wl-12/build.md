# Reproducible development build

Install JDK 17, Android SDK platform 35, build-tools 35.0.0, platform-tools, unzip and Node 24. Set JAVA_HOME and ANDROID_HOME. From the repository root run the following.

```sh
npm ci
npm run mobile:contracts
cd mobile/android
./gradlew :merchant:testDebugUnitTest :merchant:lintDebug :merchant:assembleDebug :merchant:bundleDebug --continue
bash scripts/verify-merchant.sh
cd merchant/build/artifacts
sha256sum -c SHA256SUMS
```

For full network tests use the disposable service and fixture sequence in [merchant.yml](../../../.github/workflows/merchant.yml) with MERCHANT_LIVE=true. It runs migrations twice, WL-11 business checks and scripts/merchant-check.ts against a standalone Next server. Only use fixture scripts on an isolated local database. With no fixture server the live test skips. Use the Gradle wrapper and the workflow's checksum-pinned API 35 Robolectric runtime.

The default development configuration targets http://localhost:3030 and the local merchant fixture. For an isolated HTTPS pilot add -PmerchantOrigin=https://api.example.org and -PmerchantUuid=<registered-uuid> to Gradle. The build has minSdk 26 and targetSdk 35. Release variants are disabled. Keep the version 10 artifacts before running ./gradlew :merchant:assembleDebug -PmerchantCode=11 for upgrade testing.
