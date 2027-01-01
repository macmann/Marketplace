# Validation and limits

## Isolated signing reproduction

[Disposable preview workflow](https://github.com/macmann/Marketplace/actions/runs/53206116859) used Temurin 25.0.5.1 to generate an RSA-3072 PKCS12 with alias goldenrose-preview, then Temurin 17.0.21.1 on Linux for extraction, preflight, Gradle and signature checks. Reading the same PKCS12 as fixture.jks with explicit type preserved its DER fingerprint. The disposable private runner wrote preview.p12. Two clean runs built and verified both APK and AAB for versions 2 and 3 with one disposable certificate.

The fixture uses the supplied application UUID, canonical Golden Rose package, .preview installation ID, staging origin and tenant domain. Store UUID, request, artwork, certificate, credentials and revision data are disposable. Private GET, token issuance and PUT are intercepted in a separate test process. The test checks the requested audience, header, controller URL, transfer checksum, archive members and certificate file. No real merchant request, protected preview secrets, live identity issuer, R2 or merchant data is used. It exercises the real generation, compilation, package verification and ZIP creation code. The receipt is simulated and the archive stays on the disposable runner.

The first version uses 76-column Base64 with CRLF, trailing whitespace and a CRLF-terminated password. The second uses unwrapped Base64 and no password newline. This reproduces the Windows text conventions on Linux. It does not execute Android Studio on Windows or authenticate the original keystore. The first fixture run exposed an assertion parser that truncated BASE64_INVALID at the digits. The test parser was corrected before the successful run.

The negative cases rejected incorrect source, manifest, icon, preview application binding, absent credentials, malformed Base64, invalid store content, multiline password, incorrect password, missing alias and incorrect pin. Each attempt checked credential directory removal. The tests fail if captured runner output contains disposable credential or token markers.

## Additional checks

- Local Node suites for Android, branding, readiness and preview diagnostics passed 19 tests. Coverage includes untrusted error suppression, signing task classification, unsafe file permissions and symlinks, runner binding, storage authorization and manifest controls. Actionlint checked both workflow files.
- A separate local JDK 17 check verified the jarsigner fallback on a disposable unsigned JAR fixture, rejection of a certificate-only trust entry, and certificate continuity after importing the same private key into JKS. The CI reproduction above covers real Android binaries.
- [Android Customer](https://github.com/macmann/Marketplace/actions/runs/53205945748) and [initial application validation](https://github.com/macmann/Marketplace/actions/runs/53206116814) passed. See the [branch workflows](https://github.com/macmann/Marketplace/actions?query=branch%3Aprod-01.3) for subsequent checks.

For a repeatable non-live run use the push-triggered Disposable private preview workflow. Never substitute real preview credentials or manually dispatch the merchant workflow to run fixture tests.

## Release evidence

[Updated archive checks and two-version preview](https://github.com/macmann/Marketplace/actions/runs/53206608019), [application regression](https://github.com/macmann/Marketplace/actions/runs/53206608000) and [Android Merchant](https://github.com/macmann/Marketplace/actions/runs/53205945761) passed. The [development builder](https://github.com/macmann/Marketplace/actions/runs/53206116858) exercises the real disposable PostgreSQL queue, signer continuity, posting an update, repeated and concurrent requests, stale retry rejection, version allocation, cancellation and emulator installation. The detailed runner diagnostics are available only on a new source revision. The original live job cannot be retroactively classified.
