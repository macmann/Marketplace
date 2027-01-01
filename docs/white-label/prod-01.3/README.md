# PROD-01.3 · Golden Rose private preview investigation

[Operator upgrade and retry](retry.md) · [Diagnostic codes](diagnostics.md) · [Validation evidence](validation.md)

## Confirmed incident

[Run 53204948858, job 164760373833](https://github.com/macmann/Marketplace/actions/runs/53204948858/job/164760373833) was a first-attempt workflow dispatch for build 97cefaf8-e370-468f-ac74-270d48db3581 at d703afa10ab24d46107ce147e71219b5c6d01186. GitHub reported one job, zero downloadable artifacts and failure in step 10. Checkout, Temurin 17 setup, Node setup, SDK setup, wrapper validation and the initial tests completed. The logged Java installation was 17.0.21-2.

On the runner clock the script step opened at 21:51:57.622 UTC and the exception appeared at 21:51:59.728. The roughly 2.1 seconds include script startup and exchange. No application Gradle task is visible. The later noop task at 21:52:16 belongs to post-job cleanup. The process exited 1. No underlying keytool, Gradle or signer exception survived. The short interval supports checking early failures first but does not prove which command failed.

At the incident revision, scripts/android-ci.ts lines 100–108 caught any compile rejection and discarded the cause. The invocation follows the private GET, approved manifest and build ID checks, artwork length and digest checks and, for hosted previews, application, branch, origin and credential presence checks and local file writes. The presence of masked secret fields does not establish their correctness. Buffer.from accepted malformed Base64 permissively. Image decoding, key validation, Git checks, generation, Gradle and bundle signing all remained inside the masked path. Artifact verification and PUT occur later and cannot have thrown that line.

**The confirmed defect is loss of diagnostic information. The original build failure remains unattributed.** No live secrets, merchant artwork, database or credentials were accessed. No evidence supports changing a key, disabling certificate checks, downgrading Java or changing the merchant identity.

## Fingerprint reconciliation

The first supplied string contains 65 hex characters, with an extra e in the segment ending 6cee2. It is not a SHA-256 digest. Only the explicitly authoritative 64-character value is used as the operator comparison target.

```text
08504428f77998cd51b38e82b42ed0f75070f2493ee65e6ce2f98aa81231500d
```

This checks the supplied metadata for format and disagreement. It does not authenticate the live certificate. The existing registration and manifest schema require 64 lowercase hex characters, so the malformed string could not pass them as written. A different valid digest could still fail the pin check. No production pin has been embedded in the code. The runner compares the DER certificate's SHA-256 with the authenticated build's pin.

## Implementation and trust boundaries

- The private runner validates input before using credentials. Canonical standard Base64 permits CRLF wrapping and surrounding ASCII whitespace. Password files use UTF-8. Only terminal line endings are stripped. Significant spaces remain. Embedded line breaks and NUL are rejected.
- A per-attempt temporary directory and exclusive mode 600 files replace the shared filename. The runner removes the temporary credential directory in finally including after partial writes. Preview secret and OIDC request variables are removed before launching children. Private builds skip Gradle cache setup and use no daemon or configuration cache. Private results remain excluded from Actions artifact uploads.
- The extension .jks never determined the actual PKCS12 encoding. New preview files use .p12. File checks reject symlinks, incorrect ownership and group or other access. JDK 17 loads the detected format, checks password integrity, alias, private key access and certificate pin. Explicit store type is propagated to Gradle and jarsigner. The normal debug fallback remains for unsigned development fixtures only.
- The compiler checks the exact Git revision and tracked Android tree, validates generated inputs, runs Gradle and signs an unsigned AAB when needed. The runner verifies signatures, package and version, tenant markers, resources and archive integrity before authenticating the private PUT. The separate verifier independently rechecks authorization, binary and signer continuity before private storage.
- The controller still requires GitHub workload identity bound to repository, workflow, audience, SHA, branch, first attempt, authorized run and build. No mock path exists in production. Protected environment approval, store ownership, expiry, version uniqueness and terminal state guards stay in force.
- The App Studio retry button uses the failed build UUID as a stable per-actor request key. Under the existing application row lock, a matching replay returns the prior operation. A new retry of a superseded failure is rejected. A successful build cannot be retried. A new job uses the normal monotonic allocator, current authorized configuration and approved source. No database changes are needed.
