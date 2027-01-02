# Reading a failed private build

Open the linked Actions run in App Studio and inspect the android-ci.ts step. The controller retains its coarse COMPILE, VERIFY or UPLOAD status. A runner code appears in Actions only. Share just the run ID, source, stage and code. Do not enable tracing or print variables, private inputs, signed URLs, stack traces or child process output.

|Stage and code|Operator response|
|---|---|
|exchange · MANIFEST_FETCH|Check protected origin, OIDC permissions, run association, approval and controller availability. The manifest and artwork arrive in one authenticated GET.|
|manifest · MANIFEST_INVALID|Check request ID, published revision, approved structure and tenant binding.|
|artwork · ARTWORK_INVALID|Check icon and optional splash encoding, sizes and digests.|
|authorization · PREVIEW_BINDING|Check protected main, application UUID, environment selection and exact controller origin.|
|credentials · CREDENTIAL_MISSING|Verify all three protected preview secrets are present.|
|credentials · BASE64_INVALID|Re-encode the original binary using standard padded Base64. Do not include PEM headers or shell quotes.|
|credentials · FILE_ACCESS|Check runner temp permissions, ownership, private files and free space.|
|credentials · PASSWORD_FORMAT|Use one nonempty line. Keep meaningful spaces and remove embedded newlines.|
|keystore · STORE_INVALID|Check binary format, truncation and provider compatibility. Restore the original approved file.|
|keystore · STORE_PASSWORD|Check the keystore password against the original file. Integrity corruption can also cause this result.|
|keystore · ALIAS_INVALID|Check the approved alias exists and uses supported characters.|
|keystore · PRIVATE_KEY|Check for a private key entry accessible with the same password. A certificate-only trust entry cannot sign.|
|keystore · PREFLIGHT_TOOL|Check JDK 17 source launcher and scripts/PreviewKey.java in the checkout.|
|certificate · PIN_MISMATCH|Stop. Reconcile the approved registry and certificate with the custodian. Never automatically replace the pin.|
|source · SOURCE_MISMATCH|Compare main, BUILD_COMMIT, manifest source, checkout HEAD and tracked mobile/android modifications.|
|resources · RESOURCES_FAILED|Check supported image decoding, size, pixel limits, generated paths, disk and permissions.|
|gradle · GRADLE_CONFIG|Check wrapper, plugin resolution, SDK, Java and configuration.|
|gradle · GRADLE_COMPILE|Reproduce with disposable inputs at the exact revision. Inspect compile and resource tasks there.|
|gradle · GRADLE_TIMEOUT|Check runner capacity, downloads and the compiler deadline.|
|signing · APK_SIGN|Check Android signing configuration, packaging task and approved key.|
|signing · AAB_SIGN|Check bundle signing task and JDK jarsigner access.|
|verification · ARTIFACT_INVALID|Quarantine the result. Inspect artifact layout, signatures, metadata and embedded tenant binding on disposable fixtures.|
|transfer · PRIVATE_TRANSFER|Check packaging, authenticated PUT, active run binding, controller limits and ingress. Inspect existing job state before retrying.|
|runner · RUNNER_FAILED|Investigate unexpected runtime failures on an isolated runner.|

The runner maps a fixed list of stage codes and discards untrusted error details. Gradle combines compilation, packaging and signing in one process. Its codes classify known task and error markers. Unknown Gradle failures use GRADLE_COMPILE. A category is an investigation starting point, not proof of a specific cause. Workflow setup errors before the script remain visible in their own steps.
