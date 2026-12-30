# Architecture and upgrade

The store host selects an active store with an active owner. The business service resolves membership and checks capabilities inside the commerce transaction. Writes take the store lock. A UUID operation plus canonical command digest binds a committed result to store and actor. The same transaction records the order, collection, stock movements, operation result and audit. Failed commands roll back. Draft saves replace the user's draft independently.

WL-08 remains authoritative for prices, variants and balances. The server verifies each expected price and active variant and rejects duplicate variant IDs. It reserves then confirms tracked quantities in sorted variant order through WL-09. Simple availability and typed items have no inventory movements. A manual item can later prefill a new catalogue form. Publishing it does not rewrite sales.

Every order is a WL-09 shop_orders row. Staff-created orders use a unique staff principal. POS uses source pos and social uses source social with the declared detail in the snapshot. Browser input cannot assign trusted web, app or market attribution. The ordinary order inbox, activity, permission checks, alerts and reporting continue to apply. Social submissions can enqueue the ordinary new-order alert. Completed counter sales do not enqueue a new fulfilment request.

## PostgreSQL changes

Run the repository migrator in sequence with the application stopped for the upgrade. It checks hashes and wraps outstanding migrations in a transaction.

| Migration | Effect |
|---|---|
| 031_business.sql | Adds permissions, commands, drafts, contacts, private sale details and cost snapshots, payment events, returns, expenses, history, cash movements and close revisions. Backfills collections from order activity. Extends movement uniqueness with a nullable return operation key and a store-scoped foreign key. |
| 032_business_product_cost.sql | Uses the existing catalogue product cost when a variant has no override. Applies at order insertion. No guessed historical cost backfill. |
| 033_business_access.sql | Distinguishes digital methods named cash, reclassifies affected payment labels under a transactional table lock and restores the immutability trigger. Revokes presets and clears drafts on membership role or status change. |

Use the final branch migrations on a snapshot of main. The intermediate development version of 033 at 6936056 was revised before release. Recreate any disposable database that ran that intermediate revision. Never override checksum checks on shared data. Allow time for the movement index rebuild and payment backfill. Keep a restorable backup. Disable the feature to stop entry while retaining records.
