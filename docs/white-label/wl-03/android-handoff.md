# WL-04 Android starting point

Start with a Kotlin client and contract tests that decode the [actual JSON captures](../../../contracts/commerce/examples/). Then render an empty storefront in Compose. No product, ordering, payment, chat or push service is enabled. Verify the [OpenAPI document](../../../contracts/commerce/openapi.json) against the chosen Kotlin generator before relying on generated models.

## Connecting

Use the [disposable environment](README.md) on port 3030. With adb reverse tcp:3030 tcp:3030, use http://localhost:3030/api/v1/ in a debug build. Alternatively use http://10.0.2.2:3030/api/v1/ from the Android emulator, expose the local listener and set MOBILE_API_ORIGIN=http://10.0.2.2:3030 for that server. Keep PLATFORM_ROOT_DOMAIN=localhost for development. The server matches Host including port. Use debug-only cleartext exceptions and a fixed HTTPS origin in release. Never derive the API host from the merchant domain.

Fixture IDs start with 00000003-0000-4000-8000-00000000000 and end in the digit below. The package and UUID belong in build configuration. Neither is secret.

| Digit | Android package or state | Capture |
| --- | --- | --- |
| 1 | online.zaysine.shops.xyz | [XYZ Fashion](../../../contracts/commerce/examples/xyz-bootstrap.json) |
| 2 | online.zaysine.shops.abc | [ABC Electronics](../../../contracts/commerce/examples/abc-bootstrap.json) |
| 3 | online.zaysine.merchant | [Universal merchant](../../../contracts/commerce/examples/merchant-bootstrap.json) |
| 5 | Preview, denied | APPLICATION_UNAVAILABLE |
| 6 | Suspended | [Unavailable](../../../contracts/commerce/examples/application-unavailable.json) |
| 7 | Retired | APPLICATION_RETIRED |
| 8 | Current catalog, request only boutique.v1 | [Previous presentation](../../../contracts/commerce/examples/configuration-fallback.json) |

```http
GET /api/v1/apps/00000003-0000-4000-8000-000000000001/bootstrap?platform=ANDROID&build=10&engine=1.0.0&schemas=1&templates=boutique.v1,catalog.v1&locale=my HTTP/1.1
Host: localhost:3030
```

Only build is mandatory. Send actual support explicitly. Defaults assume engine 1.0.0, both templates, schema 1 and store locale. Human versionName is separate from integer versionCode. Build 10 is current, 2–9 recommend updating, 1 returns [409 UPDATE_REQUIRED](../../../contracts/commerce/examples/update-required.json). Show a blocking message with minimumBuild. No release destination is available.

## Model and rendering

Check meta.apiVersion, schemaVersion, application UUID, package, platform, audience, channel and expected store binding. Store UUIDs vary by fixture database. Never bind by domain. A customer needs a store. Merchant bootstrap has store=null and reveals no private affiliations. Stable store properties include MMK and Asia/Yangon. Empty public strings mean absent. Show curated native text in en or my. Treat all merchant fields as plain text. Use selectedLocale for UI resources. Header colors are six-digit hex with #. Bundled defaults are #136652 and #edf5ef with a local mark for null or unavailable logoUrl. Allow only the configured origin for logo downloads.

For engine major 1 or later and schema 1, use compiled StoreHeader, StoreInformation and EmptyState in that order for boutique.v1. For catalog.v1 swap the last two. Match templateId plus templateVersion. Reject unexpected section names, duplicates, order, unsupported schema and disabled capabilities. No HTML, scripting or remote code. configurationRevision tracks the active publication. presentationRevision can be older for PREVIOUS or null for DEFAULT. CURRENT uses the active layout. Branding has an independent revision. Apply only complete validated responses.

## Sessions

All auth and merchant calls send X-Application-Id and X-Native-Build. Example for the disposable owner follows. Replace the password placeholder locally. The response below is illustrative and redacted. Do not log either body.

```http
POST /api/v1/auth/login HTTP/1.1
Host: localhost:3030
Content-Type: application/json
X-Application-Id: 00000003-0000-4000-8000-000000000001
X-Native-Build: 10

{"email":"xyz@wl.invalid","password":"<FIXTURE_PASSWORD>"}
```

```json
{"data":{"tokenType":"Bearer","sessionId":"<uuid>","accessToken":"<redacted>","refreshToken":"<redacted>","accessExpiresAt":"2026-01-01T00:10:00.000Z","refreshExpiresAt":"2026-01-31T00:00:00.000Z"},"meta":{"apiVersion":"v1","requestId":"<uuid>"}}
```

POST auth/register adds name to that body. Expect VERIFICATION_REQUIRED, complete verification via the central website and then log in. GET auth/me uses Authorization with Bearer followed by a space and accessToken. Login separately in app 3 as manager@wl.invalid for GET merchant/stores and select a returned UUID before fetching its permissions. Always honor server denials.

Keep access in memory. Encrypt refresh material with an Android Keystore protected key, exclude from backups, separate by account and application and redact crash reports. Serialize refresh per session. POST auth/refresh with {"refreshToken":"<current>"} and atomically replace both values. Lost rotation responses require another login. Blind retries can invalidate the winner. POST auth/logout with bearer and no body. Clear local secrets even if offline and explain that server revocation remains unconfirmed. POST auth/logout-all is app scoped.

## Offline and errors

1. Load bundled defaults. Show a previously validated layout only for the same origin, UUID, store, channel, platform, build, engine, schema list, template list and locale. Keep configuration, presentation and branding revisions with the validator. Use a 24-hour maximum for decorative offline presentation, zero freshness for business state.
2. On foreground, GET apps/{applicationId}/configuration with the same query. Supply its own previous ETag unchanged in If-None-Match. A 304 has no body. Without a local copy retry without the validator. Atomically replace the entry after validating a 200. Network failure or a retryable 503 allows the compatible decorative shell only. Honor Retry-After on 429 and 503. Hide contacts and business actions offline.
3. Clear stale state and block on [STORE_UNAVAILABLE](../../../contracts/commerce/examples/store-unavailable.json), APPLICATION_UNAVAILABLE, APPLICATION_RETIRED, API_DISABLED or UPDATE_REQUIRED. Hide incompatible layouts on CONFIGURATION_UNAVAILABLE. Never infer authorization, merchant access or availability from cached content. Never cache authenticated bodies.
4. Map error.code to native translations. Treat message as an English fallback. Use fields for 422 validation. Rotate once on SESSION_EXPIRED. Clear credentials on revoked sessions. Handle verification and membership denials separately. Retain requestId for support.
