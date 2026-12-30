# Acceptance and evidence

All local observations use synthetic accounts, media fixtures and isolated databases. PASSED describes the stated layer. Separate native rendering, transport and domain tests do not establish a continuous installed-device journey.

| ID | Status | Evidence and scope |
| --- | --- | --- |
| A | PASSED | Live Kotlin login, fresh Transport with preserved test vault, rotate and logout. Installed Keystore persistence awaits emulator. |
| B | PASSED | Customer credential rejected at merchant command boundary. |
| C | PASSED | Same actor selects XYZ and ABC with different roles. Tenant mismatch rejected. |
| D | PASSED | Removing cashier grant and revoking membership block subsequent commands. |
| E | PASSED | Native API saves reviewed draft and verifies published app and market catalogue reads. |
| F | BLOCKED | Single image Intent, private copy and rendered review passed separately. Installed Sharesheet to import not run. |
| G | BLOCKED | Ordered album and deduplication pass JVM Intent tests. Installed gallery not run. |
| H | BLOCKED | MP4 intent parsing and worker processing passed separately with silent and generated-tone video. Installed video recovery unverified. |
| I | PASSED | Social reference recognition, rejected misleading host and attachment fallback in native implementation. Vendor application not exercised. |
| J | BLOCKED | Duplicate job submission and slot recovery passed. Process recreation with sender grants unverified. |
| K | PASSED | Customer guest mobile checkout, merchant API fulfilment and updated customer state. |
| L | PASSED | Central order reaches merchant inbox. Marketplace regression verifies tenant isolation. |
| M | BLOCKED | URI allowlist and simulated alerts passed. Installed post-login navigation unverified. |
| N | PASSED | Live Kotlin estimate, sale and receipt. 70,000 from 100,000 yields 30,000 change. |
| O | PASSED | New transport recovers committed result by UUID. Duplicate execution and changed tender tested through HTTP. No Android process kill. |
| P | PASSED | Messenger and TikTok orders, filtered inbox and WL-11 source reporting tests. |
| Q | PASSED | HTTP POS competes with web, Android and market domain calls. One winner and zero units left. |
| R | PASSED | Cashier product management and report denials, report-only estimate exclusion and business role checks. |
| S | PASSED | WL-11 closing fixture yields 300,000 MMK. |
| T | PASSED | WL-11 partial return, damaged stock and exchange regression. |
| U | BLOCKED | Offline desk isolation, restoration and discard with memory vault passed. Continuous disconnect through submission unverified. |
| V | BLOCKED | Three separate packages built. No local KVM. Hosted workflow checks installed packages. Session and cache independence still needs device proof. |
| W | BLOCKED | Version 11 APK verified with version 10 certificate. Hosted install and draft restoration pending. |
| X | BLOCKED | Component demonstration below passed. No continuous installed three-app demonstration. |

## Demonstration

[Incoming photo](images/share.webp) → [assisted review](images/ai.webp) → [product editor](images/new-product.webp) → [orders](images/orders.webp) → [fulfilment](images/detail.webp) → [report](images/report.webp). These are separate Compose states. scripts/merchant-check.ts runs the corresponding live API path with a WebP upload, simulated worker, explicit publication, two catalogue reads, guest checkout, merchant transitions, customer read and report assertion. No external AI or Telegram messages were sent.

## Local validation matrix

| Check | Result |
| --- | --- |
| Migrations through 033 and replay, seed | PASSED |
| Backend unit, integration and Chromium regression | PASSED · 56, 40 and 26 respectively |
| mobile:contracts, typecheck, format:check, standalone production build, Compose config | PASSED · 23 mobile operations |
| market-check, market-completion, business-check, business-switch, merchant-check | PASSED |
| order-check, order-alert-check, order-boundaries, import-check | PASSED · simulated notifications and AI. Catalogue publication and stock exercised through these suites |
| Android merchant Kotlin, Compose, Robolectric intents and live transport | PASSED · seven tests and 33 renders |
| Merchant lint, APK and bundle | PASSED · zero lint errors, five warnings about storage space and KTX idioms |
| ABC and XYZ live tests, unit tests, rendering, lint and APKs | PASSED · 66 tests across two variants |
| Hosted installation | BLOCKED locally · see [Actions](https://github.com/macmann/Marketplace/actions?query=branch%3Awl-12) for runner state |
| Physical phone and vendor applications | DEFERRED TO UAT |
| Production signing, verified association, external AI and Telegram | DEFERRED TO PRODUCTION SETUP |

## Local timing

Node HTTP client through JSON decode against the production-mode standalone server on loopback with PostgreSQL 17 and Redis, while Android builds ran. Samples include fixtures on a populated database. These are service observations, not mobile network guarantees.

| Request | Successful samples | p50 ms | p95 ms |
| --- | ---: | ---: | ---: |
| Store context | 23 | 14.6 | 69.0 |
| Dashboard report | 22 | 17.8 | 66.3 |
| Product list and search | 22 | 15.1 | 32.8 |
| Order inbox | 24 | 14.5 | 34.6 |
| Quick Sale including replay | 22 | 23.4 | 83.9 |

Single observations in milliseconds were 24.6 for store choices, 76.0 for a repeated fixture upload, 76.0 for an estimate and 51.6 for operation lookup after commitment. Context measures one part of switching. Cold startup, full UI switching and airplane-mode recovery latency were NOT RUN on a device.
