# Preview signing and update evidence

`lib/builds/signing.ts` permits ephemeral development, persistent development and merchant preview. The last two require a lower-case SHA-256 pin. A manifest records the profile and certificate fingerprint. Secrets and paths stay outside the manifest. No credential can be entered through Studio. Direct distribution release, Play upload and Play app signing references are reserved and fail closed.

The compiler checks profile, pin, absolute protected file paths, file permissions, alias and exported certificate before compiling. Pinned builds disable daemon reuse and configuration cache. Gradle signs the preview APK and the AAB task or JAR signing fallback uses the same protected material. The verifier checks APK, AAB, package, version, merchant identifiers and certificate. The worker compares previous artifact certificates and rejects signer changes. A previously pinned build cannot silently fall back to ephemeral signing.

| Boundary | Evidence | Limitation |
| --- | --- | --- |
| Local isolated processes | Four fresh Shwe Thazin builds using one temporary development identity across separate runner processes. All four APKs and both bundles match. | No installation of this exact pair on a physical device or emulator |
| Hosted workflow | The disposable push job creates a protected debug key under runner temp. Separate clean builds share this job-local identity. Golden Rose code 1 login, Nova Tech code 1 alongside it, Golden Rose code 2 in-place upgrade, retained marker and restored customer session with rotated refresh credential. | Synthetic stores, one hosted job per sequence |
| Separate hosted workflow runs | BLOCKED | No protected persistent signing provision across jobs. A fresh runner debug key cannot support that claim |
| Production | DEFERRED TO PRODUCTION SETUP | No release key, Play account, direct-distribution provisioning or release build |

Keep the direct-distribution identity independent from Play upload and the Play-managed app signing identity. Rehearse backup recovery and verify the restored certificate before authorizing a higher code. Never publish disposable keys or accept a new certificate as an automatic repair.
