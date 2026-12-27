# Build, artifacts and WL-06 handoff

The [failed Actions run](https://github.com/macmann/Marketplace/actions/runs/51932579372) stopped inside android-actions/setup-android@v3. Its implicit packages included obsolete tools. The runner invoked cmdline-tools/16.0/bin/sdkmanager tools before Kotlin compilation. Commit e7b6e4f explicitly selects platform-tools. The workflow installs platforms;android-35 and build-tools;35.0.0 using the runner SDK root, checks javac 17, sdkmanager, adb, apksigner, android.jar and the wrapper. Separate APK checks, tests, artifacts, read-only permissions and optional accelerated emulator remain. The [provisioning rerun](https://github.com/macmann/Marketplace/actions/runs/51934445951) succeeded in 4m49s.

## Reproduce

Use the [WL-04 environment](../wl-04/build.md) and a fresh disposable WL-03 fixture service as in [Android customer](../../../.github/workflows/android-customer.yml). JDK 17, SDK 35, Gradle 8.11.1 and Node 24. From mobile/android run the following. Omit WL_LIVE for offline development, which skips two tests per flavor. Live testing alters fixture revisions, status and sessions. Use a fresh loopback wl_test database and disposable password.

```bash
WL_LIVE=true ./gradlew clean assembleXyzDebug assembleAbcDebug testXyzDebugUnitTest testAbcDebugUnitTest lintXyzDebug lintAbcDebug --continue
python3 scripts/verify.py
bash ../../docs/white-label/wl-05/gallery.sh
```

The gallery script uses ImageMagick to compress app/build/screens copies. Run the optional scale probe separately after archiving the ordinary test XML. Its Gradle init script adds the probe folder only to the debug unit tests.

```bash
WL_LIVE=true ./gradlew -I ../../docs/white-label/wl-05/probe.gradle testXyzDebugUnitTest --tests '*ScaleProbe' --tests '*LocaleProbe'
grep WL05 app/build/test-results/testXyzDebugUnitTest/*ScaleProbe.xml
```

## Verified cloud output

Source 5e8afcf9e7038fc313592dfe4855913fe394cba7. Both debug packages are version 1.0.0, code 10 and engine 2.0.0 with opt-in sample mode. The normal debug API points to http://localhost:3030 and needs the disposable host or adb reverse. The local sample gallery is available offline. These are development builds. A website request does not generate an APK.

| File | Android identifier | Bytes | SHA-256 |
| --- | --- | ---: | --- |
| ZaySine-XYZ-Fashion-debug-5e8afcf9e703.apk | online.zaysine.shops.xyz.debug | 12602131 | 2c846c9bf9794350077116b681a110a81613704883e574374e033b566599229f |
| ZaySine-ABC-Electronics-debug-5e8afcf9e703.apk | online.zaysine.shops.abc.debug | 12602131 | e642f1b0470a66c0fbcc12d41296da435b0466d7d1c6722c39720ac04443f647 |

The verifier stages APKs and matching JSON in mobile/android/build/artifacts. Select only the source SHA of interest. The Actions artifacts are named ZaySine-debug and Android-checks with the SHA, with 14-day retention. Runner-specific debug certificates and timestamps can produce different digests. Keep signing keys outside the repository. No production signing, release AAB, store submission or deployment.

## Builder boundary

Start WL-06 with a validated, immutable build manifest and route it through tools/native-builder/plan.mjs. Generate build fields and resources for one request in a clean workspace, run the existing tasks, inspect the package and persist a digest and provenance record. Do not fork Shopping.kt.

| Owner | Inputs and constraints |
| --- | --- |
| Platform registry | Separate application UUID and store UUID, canonical Android identifier, audience, channel and verified merchant domain. Match the backend binding and require a pinned store outside disposable development |
| Build resources | Display name, adaptive, round and themed launcher assets, splash art, default theme colors, locale and template key. Generate resource overlays and BuildConfig values |
| Runtime merchant | Published logo, contrast-safe colors, current public information and supported locale selection |
| Presentation | Versioned template and ordered composition. Only compiled blocks and approved destinations |
| Engine | Server-approved API environment, trusted HTTPS hosts, engine version, schemas, template keys and compiled feature set. Never take origins from layout data |
| Release pipeline | Monotonic numeric version code, human version name, distribution channel, source SHA, external signing profile and package verification. Exclude source-set demos, inspect the final package and keep release blocked until provisioned |
