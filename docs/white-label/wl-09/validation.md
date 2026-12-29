# Automated validation

Development only. All data was generated in disposable environments. GitHub [Validate](https://github.com/macmann/Marketplace/actions/runs/52619093063) passed 56 unit tests, 40 integration tests, 26 legacy Playwright cases, repeat migration, production build, TypeScript, formatting and the configured audit threshold. The audit still reported three moderate findings.

| Scenario | Evidence | Outcome |
|---|---|---|
| A | Golden Rose two-unit guest COD, simulated alert, accept, prepare, dispatch, deliver, collect cash and complete | PASSED |
| B–C | Nova Tech transfer, private image access, evidence rejection, replacement, approval and fulfilment. Both submissions preserved | PASSED |
| D | Pickup without address, ready, collected, cash and completion | PASSED |
| E–G | Guest cancellation, merchant rejection, paid cancellation, refund pending and manual completion, replayed commands | PASSED |
| H | Changed 32,000 to 45,000 MMK. Stale submit rejected and refreshed confirmation accepted | PASSED |
| I | Two concurrent channel requests for one unit on each store. Exactly one succeeded in each race | PASSED |
| J–K | Controlled expiry of a WL-08 hold and a consumed hold. Only the open hold returned availability | PASSED |
| L–M | Concurrent identical submissions, changed payload rejection, ignored first response and receipt lookup | PASSED |
| N–O | Cross-store detail and evidence denial, signed-in phone-independent isolation, different guest rejection and revocation | PASSED |
| P | Simulated outage, uncertain attempt, retry and recovery. Four consumers, 40 events, interrupted lease, revocation and membership recheck | PASSED with fake transport |
| Q | Simulated assisted ingestion, explicit draft review, publication, purchase, expiry and further product edit. Snapshot remained unchanged | PASSED |
| R | Installed Golden Rose preview, live Linen M checkout, merchant inbox acceptance and status refresh without rebuilding | PASSED |
| S | One customer, two independent store contexts, separate charges, payments, stock and reversals. No central route | PASSED |
| T | Existing marketplace, storefront and merchant regressions | PASSED |
| U | Disabled checkout rejected cart requests while catalogue browsing remained available | PASSED |

Local suites also passed 10 mobile API tests, 16 commerce tests, catalogue lifecycle and race checks, simulated ingestion regression including 60 jobs, 21 versioned operations, Compose configuration, browser flows and live native rendering. The first ingestion run followed a catalogue test that archived its only product. Rerunning with the required live catalogue fixture passed. The cached two-flavour run passed 66 tests including live account tests, lint and debug assemblies. Separate liveCatalogue and liveCheckout runs exercised rendering with live fixture IDs.

## Android verification

The [Android customer workflow](https://github.com/macmann/Marketplace/actions/runs/52619093058) passed after the test runtime download hit HTTP 429 on an earlier run. The workflow now preloads a checksum-verified runtime. [ABC and XYZ debug APKs](https://github.com/macmann/Marketplace/actions/runs/52619093058/artifacts/18186328085) expire January 12, 2027.

Early branded emulator runs exposed a lost checkout response and a confirmation crash under localized resources. A bounded retry reuses the order receipt. The activity now registers the picker before presenting localized screens. Regression tests cover the interrupted request and opening confirmation with a localized context.

The [development builder](https://github.com/macmann/Marketplace/actions/runs/52619093090) verified the installed Golden Rose upgrade, account restoration and live catalogue at 32,000 MMK. The customer selected Linen M, reviewed the total and placed a pickup order. After the merchant service verified and accepted the pending order, the same installed app refreshed to confirmed. It also loaded the changed catalogue at 45,000 MMK. [Download branded development APKs](https://github.com/macmann/Marketplace/actions/runs/52619093090/artifacts/18184714869) through January 5, 2027. Both APK archives require GitHub access and target development infrastructure.

## Reproduction

Use a fresh loopback PostgreSQL 17 database named wl_test, localhost platform, development fixture password, Redis, local upload directory and test-only import key. Enable the WL-09 development flags, catalogue, white label, mobile API, imports and IMPORT_SIMULATION. Use port 3030 and COOKIE_SECURE=false locally only. Do not start a live transport. Use an isolated build directory and the checked-out build commit for the Android demo fixtures.

1. Run npm run db:migrate twice and npm run db:seed. Use node --import tsx for each following TypeScript script in scripts/.
2. Run store-fixtures.ts, android-demo.ts and order-fixtures.ts to create disposable merchants, account fixtures, variants and a simulated chat link. No production authorization is granted.
3. Run order-check.ts, order-group-check.ts, order-alert-check.ts and order-boundaries.ts. These tests intentionally mutate disposable product inventory, memberships, merchant configuration and deadlines.
4. Start the server on localhost port 3030. Run order-http.ts and order-browser.ts. Chromium must be installed. The latter refreshes the [gallery](visual-gallery.md). Run mobile:fixtures and mobile:test against separate fresh account fixtures.
5. For scale tests use a separate database as described in [performance](performance.md). Never run fixture, benchmark or fault-injection scripts on live stores.

Live AI, real Telegram sends and financial transfers were NOT RUN. No production deployment or owner testing was performed.
