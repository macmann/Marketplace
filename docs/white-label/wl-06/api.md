# WL-07 integration contract

Use POST /api/admin/android on the marketplace origin. Send application/json, exact configured Origin and the marketplace session cookie. The database checks the current ADMIN role on every call. Ordinary store membership, native customer bearer tokens and moderator permissions grant no access. There is no public mobile API change. All responses are private and no-store. Wrong origin or missing authority yields 403. Invalid or unavailable operations yield 400 with a generic error. Validate the session again after any role change.

| action | Additional inputs | Success shape (illustrative) |
| --- | --- | --- |
| applications | none | Array of id, identifier, display_name and status |
| plan | app UUID, versionName, secondary hex colour, outputs | action, current and proposed native hashes, changedFields, requiredInputs and manifest. Unsupported parameters return fields |
| request | same plus a fresh UUID key | {"id":"…","status":"QUEUED"} |
| history | optional app and offset | Up to 50 entries, newest first, with status, version, timestamps and failure |
| inspect | build id | Array with manifest, status, digest, fingerprint, failure, run_id and provider progress |
| events | build id | Ordered array of status and occurred |
| retry | failed build id and fresh key | New id and QUEUED status |
| cancel | build id | {"status":"CANCELLED"} or {"status":"CANCEL_REQUESTED"} |
| artifacts | build id | Unexpired id, kind, filename, bytes, digest, certificate, expires |
| download | artifact id | Attachment, APK or octet-stream. No reusable access URL |

Use the same key on a transport retry. A concurrent new key for an active identity is rejected. An explicit failed-build retry takes the latest eligible publication. Choose versionName deliberately. The server allocates versionCode. The planner is advisory and a request revalidates the live state.

## Operator commands

Set APP_URL and provide MARKET_SESSION privately through the process environment from an authenticated platform administrator session. Avoid command-line secrets and shell history. Use the actual IDs returned by the first call.

```bash
node --import tsx scripts/android-cli.ts '{"action":"applications"}'
node --import tsx scripts/android-cli.ts '{"action":"history","offset":0}'
node --import tsx scripts/android-cli.ts '{"action":"plan","app":"bd72f12f-d265-4c15-a7f7-0e0ff5315dcf","versionName":"1.0.0","secondary":"#FFF5F5","outputs":["APK","AAB"]}'
node --import tsx scripts/android-cli.ts '{"action":"request","key":"12bb254e-5db9-4ad6-b28f-77f14456661f","app":"bd72f12f-d265-4c15-a7f7-0e0ff5315dcf","versionName":"1.0.0","secondary":"#FFF5F5","outputs":["APK","AAB"]}'
node --import tsx scripts/android-cli.ts '{"action":"events","id":"467539a3-da98-48c1-8775-7eed70be1d06"}'
node --import tsx scripts/android-cli.ts '{"action":"artifacts","id":"467539a3-da98-48c1-8775-7eed70be1d06"}'
node --import tsx scripts/android-cli.ts '{"action":"download","id":"ARTIFACT_UUID"}' ./preview.apk
sha256sum ./preview.apk
```

For WL-07, begin with read-only application selection, published template and store details, the plan and a version history. Keep template/theme editing in the existing publication service. Ask for explicit confirmation of a new binary only after displaying changed native fields. Show the development origin, output types, approval state, certificate, checksum and expiration. Poll events until terminal status. Do not equate an external progress value of 3 with local success. Merchant download delegation, unpublished previews and production generation need separate eligibility policies.
