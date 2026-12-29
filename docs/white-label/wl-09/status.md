# Release status

**Conditionally ready for development acceptance.** Checkout is opt-in. The branch does not enable a central marketplace, POS Lite, a merchant app, automatic payment, platform custody or third-party logistics. No changes were deployed or merged to main.

## Definition of done

- [x] Additive migrations, host and application isolation, immutable snapshot and activity records.
- [x] Guest and account carts, direct purchase, current MMK quote, checkout recovery and revocation.
- [x] Separate order, payment and fulfilment states, cash collection, evidence review, rejection, replacement and manual refunds.
- [x] Tracked stock races and reversals through the existing ledger, simple availability and expiry checks.
- [x] Merchant web inbox, owner settings, private notes, tracking, packing slip and order history.
- [x] Explicit Telegram subscriptions, transactional outbox, lease recovery and simulated delivery.
- [x] Shared native ordering engine, four rendered templates, API contract checks and development builds. Installed Golden Rose checkout and merchant status refresh passed on the hosted emulator.
- [x] [Validation](validation.md), [gallery](visual-gallery.md), [benchmarks](performance.md) and future-phase handoffs.

## Limitations and deferred work

- **NOT RUN** Live AI and Telegram delivery require approved credentials and development recipients. Funds, refunds and delivery are manual. A screenshot never proves a transfer.
- **DEFERRED TO UAT** Physical-device testing, background image picker behavior across vendor operating systems, accessibility and Burmese editorial review. Technical status names and some merchant controls still use English. Guest access is device-bound. There is no phone-based order recovery or guest claim.
- **DEFERRED TO PRODUCTION SETUP** Production signing, persistent signing between hosted workflows, private artwork exchange, object storage, database backup encryption, retention decisions and real notification monitoring. Existing dependency and infrastructure warnings remain. See [production setup](../production-setup.md).
- Delivery charges must be fixed by configuration at quote time. There is no pending shipping quotation or post-purchase price increase. Payment proof retention is manual. One active private Telegram link per recipient and store is required. Only owners and managers can subscribe themselves.
- Operations within a merchant remain serialized. Current benchmark evidence does not establish a production throughput or availability guarantee. The order number is a searchable display value, never a secret.
