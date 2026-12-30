# Reading the dashboard

The dashboard and Reports share one query service and use MARKET_REPORT_ZONE, default Asia/Yangon. Local dates include the first midnight and exclude midnight after the last day. Presets cover today, yesterday, seven and thirty days and month to date. Custom ranges allow at most 366 days between endpoints.

- Orders and channel or operator values use creation date and gross placed value, including subsequently cancelled orders. Online orders have no counter operator. Social detail is merchant-declared.
- Completed value uses the current completed subset of that creation cohort, including delivery. Net merchandise excludes delivery and deducts line refunds. Later status changes can change a past cohort.
- Collections and refunds use payment event time. Expenses use the selected expense day. Inventory movements use movement time. Open COD, pending work and low or sold-out stock reflect the current position.
- Best sellers show up to 100 product and variant groups by retained units. Category totals and cost coverage use all groups. The dashboard lists 12 recent transactions. Search by receipt reference for older sales.
- CSV exports group the same measures by section with spreadsheet escaping. Treat source totals as order values. ZaySine does not collect the merchant's funds.

See [profit](profit.md) and [cash closing](cash-closing.md) for worked reconciliations.
