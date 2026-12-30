# WL-10 validation

[Hosted marketplace checkout](https://github.com/macmann/Marketplace/actions/runs/52707787018) and [repository regression run](https://github.com/macmann/Marketplace/actions/runs/52707786982) for application commit d867444.

## Reproduction

The [marketplace workflow](../../../.github/workflows/market.yml) runs a separate loopback PostgreSQL 17 database named wl_test, Redis, Node 24 and Chromium. Use an isolated database, localhost hostnames, generated development credentials and simulated imports. Never run these fixtures on a live shop. The market scenario changes shop participation and inventory and injects a temporary failure trigger scoped to a disposable buyer.

1. Run npm ci, migrate twice, seed, then run store-fixtures.ts, android-demo.ts, order-fixtures.ts and order-check.ts --setup from scripts/ using node --import tsx. The workflow lists flags, port and paths.
2. Run scripts/market-check.ts with ORDER_TELEGRAM_ENABLED=true only for the isolated outbox assertion. No real Telegram transport or payment provider is needed.
3. Build, start web and worker without live notification credentials, then run scripts/market-browser.ts. Set CHROMIUM_PATH when Chromium is outside /usr/bin. This refreshes the [gallery](gallery.md).
4. The standard Validate job runs the existing regression suite independently with marketplace features off.

## Verified paths

| Check | Observation |
|---|---|
| Search | Burmese, English, punctuation, Myanmar numerals, mixed terms, options, merchant and sort combinations returned eligible products |
| Price and inventory | Holding every 490,000 MMK phone variant unit raised the visible minimum to 570,000 MMK. Release restored the original minimum. A range between prices matched neither variant |
| Isolation | Both guest and signed-in market baskets remained separate from direct carts. Another guest and another principal could not recover the checkout |
| Host and origin | The central shop path returned 404 on a storefront host. A cross-origin cart request returned 403. The administration route redirected an unsigned visitor |
| Withdrawal | Search, saved-ID lookup, media, cart display, additions and stale submission denied the withdrawn listing. The dedicated website retained its listing |
| Validation | Duplicate group selections, stale settings and changed idempotency payloads failed. Customer-facing previews excluded payment account details |
| Partial failure | An injected second-shop insert failure left one successful order and one remaining basket. Concurrent resume and replay recovered exactly two children. No automatic reversal occurred |
| Merchant workflow | Existing inbox found the market order. Accepting one child left the other pending. Only the subscribed merchant received an outbox entry |
| Customer workflow | Pickup snapshot omitted the shared address. Buy Now preserved a different basket. Separate COD and manual transfer receipts were recovered in Chromium |
| Payment evidence | A synthetic transfer image entered submitted status. No funds moved and no provider delivery was performed |
| Visual checks | 390 CSS pixel mobile pages and a 1366 pixel desktop homepage passed document-width assertions. Screenshots use static positioning for sticky bars during full-page capture |

## Disposable search measurements

The separate benchmark reused scripts/catalogue-benchmark.ts on a disposable WL-08 database, with 1,000 synthetic stores, 100,000 products and 200,000 variants. After migrations, run node --import tsx scripts/market-benchmark.ts --setup there. Synthetic media records are enough for database measurement. The test reads the first results page directly through the service. It excludes browser, asset transfer, concurrent traffic and production network latency.

| Query | Two measured samples in ms |
|---|---:|
| Product page | 1,143 / 1,183 |
| Shop directory | 614 / 609 |
| Linen 44 | 1,516 / 1,567 |
| Lowest price across all shops | 3,381 / 4,264 |
| Single merchant | 47 / 27 |

The initial single sample of Linen 44 was 4,905 ms. The revised path separates searchable fields, applies eligibility and pages ordinary results before stock aggregation. The initial unfiltered page was faster at 460 ms. The revised broad price sort avoids a per-option hold lookup when no unexpired reservation exists. Wide price sorts remain costly. The small sample does not establish percentiles or production capacity. Profile representative live stock distributions, concurrent filters and long pagination before broad rollout.

## Limitations

This phase uses PostgreSQL substring retrieval, suggestion lists and ordinary pagination. It does not provide spell correction, persistent recent queries or an external retrieval engine. There is no claim of live AI, Telegram or financial integration validation. Phone-only recovery, automated guest-data purging, production retention policy, vendor browser accessibility testing and real-world language review remain outside this development run.
