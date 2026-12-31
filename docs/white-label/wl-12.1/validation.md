# Risk-based validation

| Area | Local result | Evidence and limits |
| --- | --- | --- |
| Database and shared backend | PASSED | Fresh PostgreSQL 17 migration and replay through 033, 56 unit tests, 40 integration tests, 26 Chromium tests. Existing web suites reused the unchanged WL-12 server. Standalone build also completed. |
| Contracts and tooling | PASSED | 23 mobile operations, TypeScript, Prettier, Docker Compose config and shell syntax |
| Native merchant | PASSED | 18 JUnit, Robolectric, Compose, mock HTTP and live transport tests. Kotlin compile, lint with five warnings and zero errors. |
| Customer regression | PASSED | 66 XYZ and ABC tests including live registration and suspension, both lint variants. Golden Rose and Nova Tech built separately and their fixture bootstrap returned READY. |
| Native authorization | PASSED | Customer credential rejection, forged account, origin, rotation reuse, concurrent expiry, interrupted refresh and stale-account rejection. Same user as XYZ owner and ABC cashier, fulfilment and report-only membership checks, revocation. |
| Financial operations | PASSED | Original UUID recovery, duplicate and changed payload tests, replayed COD operations, expense, return and closing. Four channels compete for one unit. 70,000 MMK cash sale from 100,000 yields 30,000 change. |
| Catalogue | PASSED | HTTP collection create/edit, stale revisions, membership save, bulk availability, reviewed publication, inventory receipt and deduction. Other bulk actions share existing service rules. |
| Orders and evidence | PASSED at service layer | order-check, order-boundaries, order-alert-check, market-check and market-completion cover proof rejection, replacement, confirmation, tenant denial, manual refund, cancellation, pickup and outbox simulation. Installed proof flow remains open. |
| Assisted imports | PASSED at service layer | import-check uses simulated providers, image groups, silent and synthetic-audio video processing, quotas, fallback and worker recovery. No claims about real OCR, transcription or inference quality. |
| Links and media | PASSED at JVM layer | URI parser, invalid domains, albums, private copies, cancellation, upload interruption and import link tests. Real sender APK compiled. |
| Packaging | PASSED | APK manifest and signature inspection, same certificate on merchant 10/11, signed AAB and bundletool validation, SHA-256 verification. |
| Hosted installation | PASSED for install, login and draft upgrade · see [installed evidence](installed-validation.md) | No /dev/kvm. The first hosted run passed three installs and both customer logins before timing out on store selection. Check [branch workflow](https://github.com/macmann/Marketplace/actions?query=branch%3Awl-12.1) separately. |
| Real devices and native-language approval | DEFERRED TO UAT | Vendor shares, constrained hardware and final WL-14 editorial review |
| Signing, association and external services | DEFERRED TO PRODUCTION SETUP | No release signing, live bot, live inference or production credentials |

## Golden Rose walkthrough

The Kotlin screens show the sample caption and review states. The separate sender passes the original WebP and caption via Android grants when the hosted emulator runs. The following automated journey begins at the HTTP boundary in scripts/merchant-check.ts.

1. Authenticate a registered merchant and address Golden Rose by its authorized store ID. Create a collection, edit its revision and reject a stale edit.
2. Upload shop3.webp. Request simulated ingestion of “Korea Design အသစ်လေးရောက်ပါပြီ / ၃၅၀၀၀ ကျပ် / Black White Pink / S M L XL”. Repeated submission yields the same job. Repeated conversion yields the same draft.
3. Review the price at 35,000 MMK and available variants, assign the collection and explicitly publish. Update availability, reject stale bulk revision, receive ten units and read app and market channels without rebuilding.
4. Quote and place COD through the customer mobile API. Use the merchant API to accept, prepare, dispatch, deliver, collect cash and complete. Reissue each change with its original key.
5. Verify the customer sees completed, nine units remain, the order has app source and the product appears in the report. Place Messenger, TikTok and marketplace orders and check source routing and marketplace reporting.
6. Repeat on XYZ. Separately exercise web, customer app, marketplace and POS contention. WL-11 business commands test the unified ledger, estimates and cash reconciliation. No gateway or real funds were used.

The continuous installed flow, real Android process termination while pending, notification count for this exact journey and actual external provider delivery are not proven by this composition of tests.
