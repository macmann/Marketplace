# Cloud build and validation

The project in mobile/android is independent of the web build. The Gradle wrapper is pinned by distribution SHA-256. Use Temurin JDK 17, Android command-line tools, platform 35, build-tools 35.0.0 and platform-tools. Minimum API 26 keeps adaptive icons and java.time available while retaining Android 8 support. Compile and target API 35 match the validated baseline. Reassess target requirements before a future store release. Gradle 8.11.1, AGP 8.9.2, Kotlin and Compose plugin 2.1.20, Compose BOM 2025.04.01, Activity 1.10.1, Lifecycle 2.8.7, Coroutines 1.10.2, serialization JSON 1.8.1 and OkHttp 4.12.0 are pinned in the two Gradle build files.

For a new cloud runner use [.github/workflows/android-customer.yml](../../../.github/workflows/android-customer.yml). It installs Java, SDK and Node 24, validates the wrapper, caches Gradle dependencies, creates disposable database services and fixtures, starts Next standalone, assembles both variants, verifies packages, runs tests and lint and uploads APKs and reports. Push and PR paths cover Android, contracts, mobile services and this workflow. Documentation changes alone outside these paths do not trigger it. Permissions are read-only and credentials are disabled on checkout. Manual dispatch additionally boots an API 35 x86_64 emulator with KVM and runs scripts/emulator.sh. The workflow must exist on the default branch for manual dispatch. The emulator script assumes a clean runner, installs both packages, checks accessible labels, switches languages and removes and restores adb reverse to test recovery.

In another Codex cloud workspace, set writable HOME, ANDROID_USER_HOME, ANDROID_AVD_HOME and GRADLE_USER_HOME, plus JAVA_HOME and ANDROID_HOME outside the checkout. Use Android command-line tools under ANDROID_HOME/cmdline-tools/latest, add their bin and platform-tools to PATH, accept applicable SDK licenses and install the listed SDK packages via sdkmanager. On a restricted proxy configure Java proxy and trust settings in the runner environment only. Robolectric 4.14.1 requires its API 35 Android framework jar from Maven Central. If automatic downloads are restricted, prefetch android-all-instrumented-15-robolectric-12650502-i7.jar from Maven Central and set the robolectric.dependency.dir test JVM property to its directory through a local Gradle init script. Never commit proxy settings or private paths.

## Commands

From mobile/android with SDK and JDK available, no IDE required.

```bash
./gradlew clean
./gradlew assembleXyzDebug
./gradlew assembleAbcDebug
./gradlew testXyzDebugUnitTest testAbcDebugUnitTest
./gradlew lintXyzDebug lintAbcDebug
python3 scripts/verify.py
```

Local test reports and native renders are in app/build/reports and app/build/screens. Without WL_LIVE=true the two live cases per flavor are skipped. To exercise them start a fresh disposable WL-03 fixture environment from [the backend guide](../wl-03/README.md) using localhost port 3030, an explicit loopback postgres://postgres@127.0.0.1:5432/wl_test URL or equivalent loopback port, and the same temporary FIXTURE_PASSWORD in both processes. Check both stores are active and builds are 2 through 10. Run the tests serially against that database. Live tests register disposable users, log in, change recommended builds, suspend and reactivate each fixture and restore build settings. Suspension revokes mobile sessions. Shared rate limits apply. Use independent databases for other suites.

```bash
WL_LIVE=true ./gradlew testXyzDebugUnitTest testAbcDebugUnitTest
adb reverse tcp:3030 tcp:3030
```

The default debug origin is http://localhost:3030. The optional -PdebugHost=10.0.2.2 flag requires a matching server MOBILE_API_ORIGIN. The live JVM tests expect localhost. Debug cleartext is limited to those hosts without subdomains. Do not route these builds to production. Release tasks deliberately fail until a separate reviewed production configuration is implemented. Both builds use versionCode 10 and versionName 1.0.0. For a known disposable database pass -PxyzStore and -PabcStore with the respective UUIDs. Browser verification and recovery use the same local platform origin.

## Artifacts

A clean build writes app/build/outputs/apk/{xyz,abc}/debug/app-{xyz,abc}-debug.apk. The verifier uses aapt, apksigner, ZIP and DEX inspection to compare identities, launch activity, icon resources, debug signer and a limited set of secret markers. It stages APKs and JSON metadata under build/artifacts. Only publish outputs from clean committed sources. Download the ZaySine-debug and Android-checks artifacts from the relevant Actions run when executed. Retention is 14 days. For WL-14 check out the required source commit and run the same workflow or cloud commands again. Record new hashes. Generated debug keys and timestamps can differ and a changed signing key requires a clean device install. These are development artifacts, unsuitable for distribution to customers.
