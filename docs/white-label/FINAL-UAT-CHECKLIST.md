# Acceptance workbook

The [spreadsheet](wl-14/uat.csv) separates completed automation from owner, device, language, live provider, infrastructure and Play work. Only automated rows have results. Keep a separate copy for each environment and build. No human acceptance is assumed.

## Prepare a safe workspace

An operator supplies separate browser profiles, the central test URL, two store links and temporary credentials via a secure channel. Use Golden Rose and Nova Tech, never Crown Myanmar. Prepare an operator, each owner, a manager, cashier, fulfilment worker, limited viewer, buyer and a fresh guest window. Confirm the account name and store before each task. Use synthetic receipts, a harmless image, short product video, optional size variants, one final tracked unit, one sold-out item and one untracked product. Record starting prices and stock. Use a test inbox and provider simulation. The owner needs no command line.

For a new developer sandbox use the exact services, environment and ordered setup steps in .github/workflows/market.yml against loopback wl_test. Run migrations, seed, store and mobile fixtures, studio fixtures, android-demo and order setup as in the workflows. Use the merchant workflow for native device data. Snapshot the seeded database before destructive tests. Never run fixture scripts against staging or production data. For an authorized remote staging environment create new fictional owners through Launch a merchant, invite them via a test mailbox and configure payment, delivery and consent through the owner tools. Supply matching previews only after testing their origin and identity.

## Run and record

1. Start with [the first 30 minutes](30-MINUTE-SMOKE-TEST.md). The web experience is the starting point. The supplied non-debug APKs are offline installation specimens. Read [device instructions](wl-14/release-candidate.md) before installing.
2. Filter the register by track. Read preconditions, perform steps and enter what appeared in Actual result. Enter PASS, FAIL or BLOCKED with a date, account role, browser or device model and build in Notes. Store a redacted screenshot or short recording under the test ID. Keep identifiers for reconciliation without exposing addresses, credentials or payment details.
3. P0 means stop immediately for privacy, irreversible data, money, identity or inventory risk. P1 blocks the affected journey. P2 requires a documented usability decision. Preserve evidence and notify the operator. Use [the rollback procedure](DEPLOYMENT-ROLLBACK.md) for P0. Rerun failures and adjacent cases after a fix.
4. Sign each track separately with reviewer, version, date, outstanding exceptions and evidence location. Defer provider or production checks until formally authorized. Reset fictional data only after reviewing reports and documenting evidence. Revoke test sessions and remove disposable files.
