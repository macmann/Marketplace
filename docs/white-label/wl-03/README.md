# WL-03 mobile backend

Start with the [Android guide](android-handoff.md), [iOS guide](ios-handoff.md), [OpenAPI 3.1 contract](../../../contracts/commerce/openapi.json), [captured JSON](../../../contracts/commerce/examples/) and [validation report](status.md).

## Local demonstration

Use Node 24, npm ci and the [WL-02 setup](../wl-02/README.md) with a fresh disposable PostgreSQL 17 database and Redis 7. Adjust loopback ports to match the local services. Fixture scripts require localhost, the literal loopback database host and wl_test. Never point them at shared data. Keep the same environment in both shells.

```bash
export DATABASE_URL=postgres://postgres@127.0.0.1:55432/wl_test REDIS_URL=redis://127.0.0.1:56379
export PLATFORM_ROOT_DOMAIN=localhost COOKIE_SECURE=false WHITE_LABEL_ENABLED=true
export MOBILE_API_ENABLED=true PORT=3030 STORE_TEST_PORT=3030
export APP_URL=http://localhost:3030 MOBILE_API_ORIGIN=http://localhost:3030
export FIXTURE_PASSWORD="$(openssl rand -hex 16)"
npm run db:migrate && npm run db:seed
node --import tsx scripts/store-fixtures.ts
npm run mobile:fixtures
npm run build && npm start
```

In another shell run the following against that server.

```bash
id=00000003-0000-4000-8000-000000000001
curl -i "$APP_URL/api/v1/apps/$id/bootstrap?build=10&platform=ANDROID&locale=my"
curl -i "$APP_URL/api/v1/apps/$id/configuration?build=1"
npm run mobile:contracts
npx --no-install openapi-typescript contracts/commerce/openapi.json -o /tmp/mobile-models.ts
npm run mobile:test
```

Run tests serially on disposable data. They mutate memberships, branding, statuses and sessions. Use separate fresh fixtures for web tests and repeated mobile runs. Shared login limits are ten per email and fifty per IP per 15 minutes. CAPTURE_MOBILE=1 regenerates public captures during mobile tests. Run scripts/store-benchmark.ts with node --import tsx before npm run mobile:benchmark in a dedicated database. It leaves 1,000 synthetic stores and apps. No products are seeded.

## API inventory

All paths below start with /api/v1. Success uses data and meta containing apiVersion v1 and requestId. Errors use error and the same meta. X-Request-Id also identifies conditional and binary responses. Use the generated Error model and x-status-by-code mapping. Lists return all accessible rows. No cursor in v1.

| Access | Method | Path |
| --- | --- | --- |
| Public | GET | /health |
| Public | GET | /apps/{applicationId}/bootstrap |
| Public | GET | /apps/{applicationId}/configuration |
| Public | GET | /stores/{storeId} |
| Public WebP | GET | /stores/{storeId}/logo/{revision} |
| App headers | POST | /auth/register |
| App headers | POST | /auth/login |
| App headers | POST | /auth/refresh |
| Bearer | GET | /auth/me |
| Bearer | GET | /auth/sessions |
| Bearer | DELETE | /auth/sessions/{sessionId} |
| Bearer | POST | /auth/logout |
| Bearer | POST | /auth/logout-all |
| Merchant bearer | GET | /merchant/stores |
| Merchant membership | GET | /merchant/stores/{storeId} |
| Merchant membership | GET | /merchant/stores/{storeId}/permissions |

App and bearer calls require X-Application-Id and X-Native-Build. Send JSON bodies up to 8192 bytes. The UUID and compatibility headers are public. They confer no authority. Login uses the web account and bcrypt verifier with email or phone verification required. Registration creates an unverified account. Complete verification and recovery on the central website. Mobile has no code delivery, SMS login or password reset endpoint.

Mobile sessions hold digests of independent random 256-bit bearer and refresh values. A session is one rotation family per login. Access lasts up to ten minutes, refresh up to 30 days from login. A locked rotation replaces both. A spent refresh presented again revokes that family, including a concurrent winner. Deletion and logout-all affect only the authenticated account within this application. Web cookies remain independent. Password changes, account suspension or deletion, application suspension or retirement and customer store deactivation revoke affected families. The maintenance job removes expired sessions and sessions revoked over seven days ago along with spent digests. Maintenance mode blocks requests temporarily.

Customer scope derives from the permanent store binding. Merchant sessions have no selected store authority. Each request resolves active memberships, store eligibility and WL permissions. Accounts without memberships see an empty list. A customer token cannot access merchant endpoints even for an owner. Public store lookups intentionally show current public fields across eligible stores. Keep private responses out of shared caches.

## Operator workflow

Run scripts/mobile.ts on a trusted host with database access and an active platform ADMIN account. Password input comes from stdin. Use a secret manager outside the disposable example. Every command uses a transaction and the store_events audit trail. The CLI works with white label enabled even before public API activation.

```bash
mobile_operator() {
  printf '%s' "$FIXTURE_PASSWORD" | node --import tsx scripts/mobile.ts operator@wl.invalid "$1"
}
mobile_operator '{"action":"history","id":"00000003-0000-4000-8000-000000000001"}'
```

Pass each JSON object below separately. Replace STORE with the permanent eligible store UUID, APP with the ID returned on registration and revision numbers with actual outputs.

```jsonl
{"action":"register","platform":"ANDROID","channel":"PRODUCTION","audience":"CUSTOMER","identifier":"online.zaysine.shops.sample","name":"Sample","storeId":"STORE"}
{"action":"builds","id":"APP","minimum":2,"latest":10}
{"action":"draft","id":"APP","template":"boutique.v1"}
{"action":"publish","id":"APP","revision":1}
{"action":"status","id":"APP","status":"ACTIVE"}
{"action":"draft","id":"APP","template":"catalog.v1"}
{"action":"publish","id":"APP","revision":2}
{"action":"recover","id":"APP","revision":1}
{"action":"maintenance","id":"APP","value":true}
{"action":"maintenance","id":"APP","value":false}
{"action":"status","id":"APP","status":"SUSPENDED"}
```

The unique (platform, identifier) pair permits a separate IOS identity. MERCHANT uses online.zaysine.merchant and omits storeId. PREVIEW identifiers end in .preview and are operator-only. Public requests fail closed. Store rename and domain changes do not move an identity. Registration creates DRAFT. Activation requires publication. Resume SUSPENDED via ACTIVE. RETIRED is terminal and reserves the identifier permanently.

The registry validates exact native layout and order. A draft records the current published base and branding revision. Publication locks the app, rejects stale bases and stale branding, supersedes the old snapshot and publishes atomically. Create a fresh draft after conflict. Recover copies a supported superseded layout into a new revision. History retains drafts and immutable snapshots. WL-02 published fields and asset revision are read live. A branding change invalidates validators without requiring a new layout. No fallback restores old contacts or business availability.

## Release and support

Before rollout back up and rehearse restore, run npm run db:migrate through 013_mobile.sql before starting matching web and worker versions, and verify database permissions, maintenance, trusted HTTPS, secure cookies, account verification delivery and proxy routing. MOBILE_API_ENABLED defaults false and requires WHITE_LABEL_ENABLED=true. All other combinations return API_DISABLED. MERCHANT_SELF_REGISTRATION_ENABLED controls onboarding independently. MOBILE_API_ORIGIN defaults to APP_URL. Use one canonical origin with no path, preserve Host including nondefault port, overwrite X-Forwarded-For, forward Authorization and conditional headers and bypass shared caches. Health checks verify routing only. Smoke test bootstrap and authentication independently. Disable the mobile flag for rollback. Leave additive tables and triggers in place. Disabling does not erase outstanding credentials. Revoke affected sessions before reactivation if necessary. There is no automatic down migration.

Correlate mobile.request logs by requestId, operation, status, code, durationMs and selection. Check store_events for publication and status changes and mobile_sessions.reason for revocation. Never log request bodies, tokens, cookies or credentials. For wrong branding check application UUID, store UUID, latest WL-02 publication and primary domain. A missing asset requires refreshing the branding revision. For unavailable apps inspect channel, history, activation and retirement. For unavailable stores inspect active owner, primary verified domain and publication. For configuration errors compare engine, schema and exact template registry. For update errors check numeric builds. For sign-in failures check verification, account eligibility and throttling. Expired access permits one rotation. A revoked family requires login.

The native planner's shopId maps to store UUID, applicationId to package identifier and template to templateId.vN. API applicationId is a separate UUID. Package, bundled name, icon, trusted hosts, engine and compiled sections ship with the binary. Runtime changes cover approved layout, public information, branding, locales and availability. Store domain changes never rewrite trusted API origins or native deep links. Future release records should link application UUID, channel, source commit, initial configuration revision, engine, numeric build, human version, external signing profile reference and artifact digests for APK, AAB or iOS archive. Keep signing keys outside PostgreSQL. No signing, store URLs or native builds exist here.

Edit lib/mobile/contracts.ts and routes.ts then run npm run mobile:generate. CI checks the generated document for drift and validates OpenAPI. Live tests separately compare JSON against those schemas with Ajv.
