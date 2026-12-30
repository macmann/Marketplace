# Store foundation and operator tools

See the [WL-10 central marketplace guide](wl-10/README.md) for shop participation, independent payments, customer recovery and validation.

For the current onboarding, publication, email and branding workflows see the [WL-02 guide](wl-02/README.md) and [latest validation](wl-02/status.md).
The [WL-04 native Android guide](wl-04/README.md) covers the customer APKs, cloud builds and [final UAT](final-uat.md).

See the [WL-03 mobile backend](wl-03/README.md) for versioned endpoints, application management and native handoff.


## Try two stores locally

Use Node 24, PostgreSQL 17 with pg_trgm, Redis 7 and Chromium. Run in a clean checkout without production environment files. Use disposable containers with no persistent volumes. The shell below uses Bash.

```bash
npm ci
export POSTGRES_PASSWORD="$(openssl rand -hex 24)"
docker run --rm -d --name wlpg -p 127.0.0.1:55432:5432 -e POSTGRES_PASSWORD -e POSTGRES_DB=wl_test postgres:17
docker run --rm -d --name wlredis -p 127.0.0.1:56379:6379 redis:7
export DATABASE_URL="postgres://postgres:$POSTGRES_PASSWORD@127.0.0.1:55432/wl_test"
export REDIS_URL=redis://127.0.0.1:56379 APP_URL=http://localhost:3000 COOKIE_SECURE=false
export PLATFORM_ROOT_DOMAIN=localhost WHITE_LABEL_ENABLED=true
read -rsp 'Choose a temporary fixture password (14+ characters) ' FIXTURE_PASSWORD
export FIXTURE_PASSWORD
until docker exec wlpg pg_isready -U postgres; do sleep 1; done
npm run db:migrate && npm run db:seed
node --import tsx scripts/store-fixtures.ts
npm run build
npm run worker &
npm start &
```

Open [the marketplace](http://localhost:3000), [XYZ Fashion](http://xyz.localhost:3000) and [ABC Electronics](http://abc.localhost:3000). Chromium resolves *.localhost locally. If needed, map just xyz.localhost and abc.localhost to 127.0.0.1 in the local hosts file. Append /manage on either merchant. Sign in separately using the chosen password. Append @wl.invalid to these usernames.

| Username | Assignment |
| --- | --- |
| xyz, abc | Owner of the matching store only |
| manager | Manager of both |
| staff, viewer, fulfilment | Respective role at XYZ |
| paused | Suspended XYZ staff |
| ordinary, moderator, operator | No memberships. Operator is a platform ADMIN |

Rerunning fixtures rotates the fixture passwords and restores sample descriptions and colors. Existing membership changes are preserved. The script refuses production mode, non-loopback hosts, URL options, other database names and non-local platform roots. Never point loopback at a forwarded remote service. Use these commands only on this disposable database.

```bash
npm test
node --test tools/native-builder/plan.test.mjs
node --import tsx --test tests/commerce/stores.test.ts
node --import tsx --test tests/commerce/browser.test.ts
node --import tsx scripts/store-benchmark.ts
```

Run serially. The browser test briefly suspends XYZ and restores it. Set CAPTURE=1 to regenerate evidence, STORE_TEST_PORT to change port and CHROMIUM_PATH for a different Chromium executable. The benchmark leaves 1,000 synthetic stores. Stop the local web and worker processes after testing. Discard these disposable databases with `docker stop wlpg wlredis`. Unset temporary passwords.

## Operator commands

The CLI requires shell access to the tools environment, the enabled flag, a password on stdin and an active platform ADMIN. Keep database credentials restricted. The service rechecks the actor in the transaction. Listing and changes generate store_events. For the sample operator use the following command.

```bash
printf '%s' "$FIXTURE_PASSWORD" | node --import tsx scripts/stores.ts operator@wl.invalid '{"action":"list"}'
```

Replace the JSON argument with one command below. Supply existing user UUIDs from trusted administration records. In other environments pipe the administrator password from a secret manager.

```json
{"action":"create","slug":"example","name":"Example","owner":"USER_UUID"}
{"action":"ACTIVE","slug":"example"}
{"action":"SUSPENDED","slug":"example"}
{"action":"member","slug":"example","member":{"user":"USER_UUID","role":"OWNER","status":"ACTIVE"}}
{"action":"retire","slug":"example","label":"example"}
{"action":"assign","slug":"example","label":"replacement"}
{"action":"ARCHIVED","slug":"example"}
```

Creation atomically assigns a primary platform domain and an active owner to a draft. An administrator approves an address in the platform-controlled namespace by assigning it. The service stamps verification. No external domains or DNS automation. DRAFT can activate or archive. ACTIVE must suspend before archival. SUSPENDED can reactivate via ACTIVE after owner and domain checks or archive permanently. Retire before replacing a domain. Retired addresses stay claimed, including after archival. Domain replacement has a gap between commands. Use the member action to recover access if the only owner loses their platform account. Storefronts require at least one usable owner.

## Boundaries and permissions

The shared database retains existing users and individual listings. Migration 011 adds stores with stable UUIDs and typed settings, unique store_domains, one store_memberships record per store/user pair and separate store_events with actor, target, time, change details and transaction correlation. The event table accommodates the global list operation with a null store ID. Settings live on stores. English, MMK, Asia/Yangon and hidden mall visibility are defaults. Burmese is also supported. No catalogue or mall publication yet.

| Role | Store and settings read | Rename and settings update | Members read | Members manage and audit read |
| --- | --- | --- | --- | --- |
| OWNER | Yes | Yes | Yes | Yes |
| MANAGER | Yes | Yes | Yes | No |
| STAFF, FULFILMENT, VIEWER | Yes | No | No | No |
| Nonmember, including platform roles | No | No | No | No |

The management portal supports profile edits and owner-led team management. Use verified invitations for new members and deliberate transfers. Existing platform recovery tools remain privileged. Management locks the store before rechecking the host, user and ACTIVE membership. All service membership writes serialize on that row and roll back if no active owner remains. REVOKED and SUSPENDED lose access immediately on the next request. Global account suspension or deletion also removes access. Direct database writes bypass application rules. Restrict SQL access to trusted processes. No RLS is claimed. A later RLS rollout needs separate non-owner runtime roles, transaction-local context, explicit worker and operator policies and pool reuse tests.

Proxy normalizes Host, handles one trailing dot and numeric ports, and ignores forwarded host and client tenant claims. Root and www bypass tenant SQL. Localhost and IPv4 loopback support local health checks. With routing off, unrelated legacy hosts continue to reach the marketplace. With routing on, only the configured marketplace origin is additionally allowed outside the platform namespace. Only one nonreserved DNS label under the root is eligible for lookup. Only / and /manage are routed on merchant hosts. The server supplies the view marker and resolves the original hostname against a verified active domain and ACTIVE store. Unknown or inactive stores return 404. No shared tenant cache. Public HTML is escaped and private/no-store. Merchant email login uses the marketplace password verifier, rate limits and host-only HTTP-only session cookie. Form submissions require a matching Origin. No shared parent-domain cookie or cross-domain SSO. A valid session alone never grants merchant access.

## Rollout and rollback

1. Back up PostgreSQL and rehearse restore. Validate the existing marketplace, media worker and Redis configuration in staging. Run migrations through 012 through the existing checksum runner with the feature disabled. Use matching web and tools image revisions.
2. Keep APP_URL at the canonical HTTPS marketplace origin. Set PLATFORM_ROOT_DOMAIN to the lowercase base name without scheme, wildcard, trailing dot or port (default zaysine.online). Use COOKIE_SECURE=true. Keep WHITE_LABEL_ENABLED=false until staging checks pass. Only literal true and false are accepted.
3. For public access provision explicit host records or wildcard DNS and wildcard TLS plus apex coverage. Keep the existing apex and www router. In Coolify/Traefik preserve Host, reject conflicting forwarded headers, overwrite forwarded IP and protocol, block direct backend access and validate the expected public hosts. Give explicit infrastructure routes priority and exclude reserved hosts from merchant routing, especially vpn.zaysine.online. Preserve its DNS, certificates and routing. With Cloudflare use strict end-to-end TLS and bypass edge caching for merchant HTML and management.
4. Enable all participating replicas and operator tools together behind restricted ingress. Create, activate and check a pilot store. Verify root login and discovery, health and readiness, unknown domains, sign-out, session isolation and suspension before expanding traffic. Monitor database latency, pool saturation, denied requests and audit rows. No production changes are performed by this guide.
5. For recovery close merchant ingress first, turn the flag off on every replica and tool, restart and verify the marketplace and workers. Roll back application images if needed. Keep the additive schema, migration history, ownership and events. Disabling does not erase data or invalidate existing sessions. Revoke compromised sessions separately. Restoring an old backup can lose subsequent marketplace writes.

## Future interfaces

Keep HTTP parsing and serializers outside commerce services. Proposed /api/v1/storefront returns a public allowlist of name, description, locale, currency and accent after the same domain checks. Proposed /api/v1/stores/{id}/... requires verified platform authentication and server-side authorization for that exact active store and operation. Derive the actor from the session or future validated token. Return 404 for undiscoverable resources and 403 for denied actions on known resources. Version incompatible changes separately. Android, iOS, merchant apps, mall, standalone stores and delegated AI clients must use the same checks. Package names and embedded UUIDs grant no privileges.

Products, variants, stock, orders, payments, fulfilment, promotions, store/customer relationships and apps should carry store_id and unique (store_id,id) keys. Child rows reference both columns together. Keep mall publication an explicit projection. Scope job payloads, object paths, media authorization, idempotency keys and any caches by store. Recheck availability in workers.

See [the native design](../native-store-builder.md). Bind permanent Android package and iOS bundle identities to the store UUID independently of historical domains. Store mutable branding as versioned revisions. Record immutable releases with revision, build metadata and artifact digests. Signing profiles should reference external secret storage. No native build, mobile auth, custom domain proof, checkout or inventory ships here.

WL-02 implements onboarding and merchant management. Keep account recovery and operator access under review before expanding permissions.

## WL-06 and WL-07

The [Android development builder](wl-06/README.md) follows the WL-05 renderer. Review [validation and limits](wl-06/validation.md), [future production setup](production-setup.md) and [the WL-07 operator contract](wl-06/api.md) before adding visual build controls.
