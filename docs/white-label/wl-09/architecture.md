# Architecture and migration

The tenant host or the configured mobile API origin selects a store. The route checks the exact browser origin or a registered Android customer application, minimum build and optional bearer session. Public headers describe an application and do not attest a physical device. A merchant command additionally needs a tenant session, active membership and an allowed role.

The order service obtains the existing store lock before checking current eligibility, authorizing operations and reading balances. All order writes, including receipts and notification enqueueing, share a PostgreSQL transaction. Reads use a shared store lock except where a signed-in cart may merge a guest basket.

- 022_shop_orders.sql adds shop_baskets, order_settings, shop_orders, order_activity, order_images, order_receipts, order_alerts, order_outbox and order_deliveries. It links stock movements to orders and permits a null user only on order movements. Basket items and immutable purchased lines, delivery details and merchant terms use JSONB. Activity rows retain status triples, actor, operation, reason and evidence ID. Database triggers protect snapshot updates and history edits.
- 023_guest_revocation.sql records revoked guest principals per store.
- 024_order_search.sql adds a trigram search index and deterministic recent ordering. The original marketplace migration installs pg_trgm.

Apply migrations before web and worker changes. Take a database backup first. A rollback should close checkout, keep reconciliation available and preserve new tables and nullable guest movement actors. Avoid reverting a database containing orders. Restore from backup only under a reconciled recovery plan. Do not retry stock adjustments independently of their order.

