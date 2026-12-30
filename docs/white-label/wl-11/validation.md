# Acceptance and regression evidence

The [business integration suite](../../../scripts/business-check.ts) runs after the existing commerce fixtures. [Chromium](../../../scripts/business-browser.ts) uses an authenticated synthetic merchant, checks horizontal overflow and browser errors, and captures the [gallery](visual-gallery.md). The local end-to-end entry run used a production build on loopback. All money below is MMK.

| Case | Outcome | Evidence |
|---|---|---|
| A | PASSED | Two Black / M units at 35,000, tender 100,000, change 30,000, one 70,000 collection and stock 30 → 28 |
| B | PASSED | Manual 180,000 scarf without registration or SKU. Private line note stayed out of receipt and inbox |
| C | PASSED | Tracked, simple and manual basket. One reserve and confirm pair. 10% discount left 135,000 |
| D | PASSED | Messenger delivery with 10,000 fee appeared in the shared inbox, 80,000 COD |
| E | PASSED | Authorized TikTok KBZPay transfer, 150,000 paid. Prepaid inspection and source check |
| F | PASSED | POS, web, app and marketplace competed for one unit at the service boundary. Exactly one succeeded, zero remaining |
| G | PASSED | Chromium dropped the committed response, reloaded and matched the original ID. Service replay kept one collection and one stock pair. Changed tender rejected |
| H | PASSED | Cashier override, discount and external prepaid confirmation denied |
| I | PASSED | Cashier search, web, Android, marketplace catalogue and receipt checked for cost leaks. Report and private history denied |
| J | PASSED | Cost change to 19,000 preserved the 12,789 snapshot |
| K | PASSED | 44,422 known gross profit, 2/3 coverage and no operating estimate |
| L | PASSED | Two successive partial returns, safe retry, excess units and excess refund rejected |
| M | PASSED | Damaged third unit left saleable balance unchanged |
| N | PASSED | Linked size exchange reduced replacement stock to 19 and returned 7,500 difference |
| O | PASSED | [Drawer reconciliation](cash-closing.md) reached 300,000. Stale close blocked and recount retained |
| P | PASSED | Another store could not retrieve the contact. Unauthorized membership rejected |
| Q | PASSED | Revoked cashier replay denied. Suspension and reactivation removed preset and draft |
| R | PASSED | Web, app, market, POS, Messenger and TikTok present. Sum of channel gross matched all authoritative orders |
| S | PASSED | Saved manual order survived reload. Offline state rendered. [Same operator](../../../scripts/business-switch.ts) kept separate drafts in two stores. Expiry and revoking one membership left the other draft intact |
| T | PASSED | Existing direct and central orders, product management, import simulation, Telegram emulator and legacy marketplace checks |
| U | PASSED | POS flag disabled rejected the sale. Ordinary legacy suite runs without POS |

## Automated testing matrix

| Scope | Result | Reference |
|---|---|---|
| Unit, formatting, types, OpenAPI and Compose | PASSED | 56 unit tests, 22 operations, Prettier, TypeScript, shared-service Compose |
| Migration, service integration, reports and concurrent inventory | PASSED | PostgreSQL 17 migration and replay, business-check, business-profile. Upgrade also exercised on 10,101 collection records |
| Browser | PASSED | Quick Sale, recovery, social order, contacts, reports, staff, English and Burmese. 22 screenshots |
| Direct store, ingestion and Telegram | PASSED | order-check, order-boundaries, order-alert-check and import-check. Simulated transport, 40 sends and four consumers |
| Existing CI baseline | PASSED | [Validate](https://github.com/macmann/Marketplace/actions/runs/52760806959), [Marketplace](https://github.com/macmann/Marketplace/actions/runs/52760807106), [Android emulator](https://github.com/macmann/Marketplace/actions/runs/52761479207) on 6936056 |
| Production deployment and live external credentials | NOT RUN | Outside this branch |
| Field usability and physical printer | DEFERRED TO UAT | Optional field assessment only |
| Production flags, backup and merchant grants | DEFERRED TO PRODUCTION SETUP | [Cumulative setup](../production-setup.md) |

Latest implementation runs for b6e0ad2 are [Validate](https://github.com/macmann/Marketplace/actions/runs/52817404025), [Marketplace and business](https://github.com/macmann/Marketplace/actions/runs/52817404050) and [Android including emulator](https://github.com/macmann/Marketplace/actions/runs/52817434318). The emulator dispatch superseded the overlapping Android push job. See the run links for live status.
