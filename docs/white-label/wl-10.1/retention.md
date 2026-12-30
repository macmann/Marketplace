# Cleanup and recovery

Deletion defaults off. The administrator screen shows effective settings, a dry run and the last ten audit entries. With the tools environment loaded run the following against the intended database.

```sh
node --import tsx scripts/market-cleanup.ts
# Only after approval of the retention window and backup policy
node --import tsx scripts/market-cleanup.ts --apply
```

MARKET_RETENTION_ENABLED must be true for apply. MARKET_RETENTION_DAYS defaults to 120 and clamps to 90–3650. MARKET_RETENTION_BATCH defaults to 100 and clamps to 1–500 per relation. No recurring deletion job is enabled. Both modes use a transaction, advisory lock, bounded selection and skip locked rows. Counts describe one batch. A failed transaction rolls back. Retry until eligible counts are zero, allowing for locks and newly expired records. Each committed run records actor, time, window, mode and counts.

Eligible rows are stale recent marks, stale guest saves, stale marketplace guest baskets without any parent for that principal, and stale checkout plans with neither orders nor attempts. A newly unlinked basket can become eligible next run. The order insert guard locks and verifies its parent and principal. A cleanup race can reject an expired checkout safely. Requote the remaining basket.

Preserve account saves, dedicated baskets, attempted or linked plans, orders, stock, evidence, outbox records, disputes and audit history. There is no new tracking identifier to expire. Guest token expiry does not establish that a payment dispute is resolved. Existing media and import maintenance remain independent. This command never deletes files. Operators must decide legal holds, notification and aggregate retention, backup expiry and recovery windows separately. Restore from backups for erroneous deletion. Disabling the flag stops future applies.
