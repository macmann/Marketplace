# Build lifecycle and manifest v1

The [validated example](goldenrose.json) is a real Golden Rose snapshot. lib/builds/service.ts locks the existing active Android customer identity, authorizes a live store with its primary localhost domain and eligible owner, requires a published schema 1 or 2 revision matching the brand revision and obtains logo bytes from that store. An administrator supplies a version name, fallback secondary colour and APK, AAB or both. The canonical package must match the store slug. The target merchant domain is derived from that slug. The development transport uses only localhost. Preview installs must stay separate from production data.

lib/builds/manifest.ts validates the strict snapshot and calls the existing native planner for binding and template checks. SHA-256 covers the ordered parsed schema JSON. The native fingerprint covers app and store UUIDs, package, installation ID, domain, name, engine and source commit, profile, channel, launcher digest and version name. Never include a key, URL token, arbitrary file path or script. Engine 2.0.0 embeds schema support for 1 and 2, four templates and English/Burmese resources. A source change conservatively requires a rebuild even for a documentation-only commit.

| Decision | Interpretation |
| --- | --- |
| NO_CHANGE | No tracked configuration change |
| PUBLISH_CONFIGURATION | Only colour, locale, supported template or publication/branding revision changed |
| REBUILD_REQUIRED | First binary or a native fingerprint change, including the launcher |
| IDENTITY_CHANGE_REQUIRES_REVIEW | Store, application or package changed. WL-03 also blocks identity mutation |
| UNSUPPORTED_CONFIGURATION | Invalid plan parameters. Ineligible identities or withdrawn revisions fail closed |

Planning compares the latest successful snapshot and does not reserve a code. Output selection is independent of native identity. Explicit requests can still generate an additional format. The current launcher uses the store logo, so changing those bytes is a native change. No independent launcher editor exists. Missing artwork uses a Latin initial or geometric fallback for unsupported fonts. The generator verifies size, content, pixels and digest, normalizes PNG/JPEG/WebP through Sharp, fits without cropping, pads the mark at five densities, and writes quoted XML strings. Existing adaptive, monochrome and splash resources reference the generated mark. The single custom Gradle variant uses a private output directory per request. No Kotlin changes or merchant-specific Gradle branches are needed.

## Persistence and recovery

Migration 014 adds android_builds, android_events and android_artifacts. PostgreSQL is the dedicated queue. A committed request is directly claimable, so submission has no second write to Redis. Existing BullMQ workers are unchanged. The application lock serializes version reservation, a unique index protects each version, and a partial index limits active builds to one per identity. The first new identity can use 1. Established codes advance above recorded build history. Cancelled and failed reservations remain consumed. Actor and request key make replays idempotent.

A transaction-scoped advisory lock bounds global concurrency (1–8), with oldest eligible row locking and SKIP LOCKED. A trigger protects inputs and appends ordered transitions. QUEUED → RUNNING → VERIFYING → UPLOADING → SUCCEEDED requires all requested artifact records. QUEUED can become CANCELLED. RUNNING can enter CANCEL_REQUESTED, then CANCELLED. Local cancellation discards completion after compilation. The three working stages can fail. The next claimant closes runs stale for 30 minutes as FAILED/TIMEOUT or CANCELLED. Retry is explicit, gets a new version and revalidates the current publication. There is no automatic spend on retry. Inspect sanitized failure stages, correct the cause and retry with a new key. Check for orphan storage objects after a process crash. No automatic external run reattachment is implemented.

Migration 015 records unique external runs. Migration 016 records ordered callback hints and cleanup attempts. Expiration changes availability only. The worker checks the exact object path and development profile before deletion, backs off failures up to one hour and preserves metadata. The dry run reports up to 50 eligible objects and aggregate stored bytes. Keep artifact storage private and separate from public media, confidential user uploads and secret storage.
