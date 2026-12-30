# Automated acceptance

Tests run on disposable loopback PostgreSQL, Redis and local assets. Android uses the GitHub-hosted runner. Simulations use test recipients and demo evidence. No customer data, real messaging provider, payment transfer or production credentials are required.

## Scenarios

| ID | Outcome | Evidence |
|---|---|---|
| A | PASSED | market-completion verifies one reviewed listing across web, app and market readers. market-android checks the same ID, name and price on all three paths for Orbit Phone. |
| B | PASSED | market-check withdraws consent. market-visibility checks a featured product on hold, missing social image, sitemap removal, continued direct sale visibility and restoration. |
| C | PASSED | market-completion places three orders with COD, KBZPay and pickup, verifies fees of 2,000, 0 and 0 MMK and three store events. |
| D | PASSED | Proof is accessible by the receiving manager. Another store is denied. Decline, replacement and approval succeed. |
| E | PASSED | Database interruption leaves the successful child intact and one failed basket. Concurrent retry recovers once. See [partial result](images/partial.webp). |
| F | PASSED | Recovery with the same operation returns persisted orders. Changed payload and different principals are rejected. |
| G | PASSED | Refunded cancellation restores the affected tracked unit. The other tracked balance stays unchanged and its order completes. |
| H | PASSED | Web, Android channel and central submissions compete for one unit. One succeeds and zero stock remains. |
| I | PASSED | Suspension removes the shop from discovery. Original guest retains history and a read-only receipt. A different guest is denied. |
| J | PASSED | Dedicated and central guest baskets, receipt access, foreign principal and guest revocation checks. |
| K | PASSED | The same merchant inbox returns web, app and market orders using the corresponding source filters. |
| L | PASSED | Three scoped notification events plus 40 simulated sends with four consumers, interruption, consent and membership revocation. |
| M | PASSED | Independently summed child values, refunds, paid and fulfilled amounts, cancellations and distinct parents match reports. One of three deliveries is displayed separately. |
| N | PASSED | Validate exercises legacy sales, giveaway publication, accounts, messaging, moderation and offline shell. |
| O | PASSED | Unicode, translated digits, names, attributes, price gaps, filters, sorting, back navigation and [scale runs](performance.md). |
| P | PASSED | Simulated caption extraction to reviewed draft, publication, eligible discovery and pickup order. |
| Q | PASSED | Central discovery turns off while direct catalogue remains. Existing checkout disable tests and legacy CI run independently. |
| R | PASSED | market-pilot verifies 0, 3 and 10 storefronts and mobile layout width. |
| S | PASSED | The ABC app and web catalogue readers contain only the store's product. Recommendations remain in central UI. |
| T | PASSED | Dry run, apply and repeat on aged marks, basket and plan. An equally old linked parent survives. Orders, timeline evidence and manager proof access persist. |
| U | PASSED | Store owner denied platform and other-store reports. Own report contains only ABC. Browser rejects unauthenticated CSV and invalid dates. |

## Regression matrix

| Check | Outcome | Evidence |
|---|---|---|
| Unit, integration and legacy browser | PASSED | 56 unit, 40 integration, 26 Chromium tests in [Validate](https://github.com/macmann/Marketplace/actions/runs/52751778107) |
| Schema replay and commerce | PASSED | [Marketplace checkout](https://github.com/macmann/Marketplace/actions/runs/52752134564) migrates twice and runs recovery, stock, consent, three-store assertions and browser flow |
| WL-09 and assisted ingestion | PASSED | Local order-check, order-boundaries, order-alert-check and import-check. Simulated 60 jobs, cross-store rejection, draft creation, video fixtures, quotas, lease recovery and cancellation |
| Analytics, retention and visibility | PASSED | market-completion, market-visibility and market-insights-browser. All six date presets including custom, Burmese mobile layout and authenticated aggregate CSV |
| Android build, tests, lint and device | PASSED | [Both branded debug APKs and API 35 smoke test](https://github.com/macmann/Marketplace/actions/runs/52713564274) |
| OpenAPI, formatting, TypeScript, build and Compose | PASSED | Validate runs mobile:contracts, format:check, typecheck, production build and Compose configuration |
| Dependency audit | PASSED | High severity gate passed. Three moderate findings in the existing dependency tree include cron-parser and semver. Track compatible upgrades. |
| Production endpoints, actual funds, Telegram and external inference | DEFERRED TO PRODUCTION SETUP | Simulations only. No deployment. |

An earlier CI run failed type checking on implicit benchmark array types. Explicit line and group types fixed the failure. An initial extended run lacked the screenshot output directory. Both capture scripts now create it. The [extended browser workflow](https://github.com/macmann/Marketplace/actions/runs/52753326009) adds held product, selective checkout, reorder and reporting checks. The small emulator did not expose the product label even after a swipe. The [extended Android run](https://github.com/macmann/Marketplace/actions/runs/52754788835) keeps the existing compact empty-store regression, verifies the application-specific catalogue request and uses a 720 × 1600 phone viewport for the live product assertion. The dispatch supersedes the simultaneous push job.

## Reproduction

Use the exact flags and fixture order in .github/workflows/market.yml. Set a random local fixture password and simulation secret. Run the tests on an empty disposable wl_test only. Stop competing import consumers until the deterministic jobs complete. For local screenshots start the built server on 3030 with the same database, origin and upload directory. Run each script using node --import tsx under scripts. Run completion-browser after market-completion and before adding shops. Use market-cart-profile for repeated writes, then market-pilot and market-insights-browser for low supply and report screenshots. Use a separate database for order-check without --setup, then order-alert-check, order-boundaries and import-check. Use FFmpeg for the video fixtures. Never point any fixture or benchmark at a shared sales database.
