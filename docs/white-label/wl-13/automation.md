# Build lifecycle

The web process records app, request key, source, ordered snapshot digest, native fingerprint, asset digests, version and actor. The transaction locks the application, checks prior signing history and rejects a second active build. Policy pause prevents fresh submissions and claims. Recovered external jobs continue to reconcile.

Queued → running → verifying → uploading → succeeded. A local compile uses the disposable guard. Hosted builds require GitHub, main HEAD matching BUILD_COMMIT, private transfer, verified tenant, approved origin, S3 and merchant-specific preview pin. The worker verifies app ownership, published configuration and active actor before work and before final publication. Losing the lease prevents success. SDK tools, bundletool, signature verification and a storage read-back precede the artifact transaction.

GitHub dispatch is single-attempt. An ambiguous response is resolved by run title, repository, workflow, event and SHA. Safe GETs retry selected transient responses twice, respecting bounded numeric Retry-After. Lease recovery resumes a known run. Missing results fail closed. Expired work is timed out. Check the original run before retrying. Failed versions remain reserved.

The worker updates its heartbeat during long compiles and drains after SIGTERM. Stop accepting requests before updating the service. Long jobs interrupted by the container grace period require reconciliation. Never edit statuses directly. Build trials are separate from submission or release.
