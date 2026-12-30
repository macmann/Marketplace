# Access matrix

Membership must be active in the resolved store. Owners grant the cashier preset to STAFF and reporting to VIEWER. Neither base role gains those capabilities automatically.

| Capability | Owner | Manager | Cashier | Fulfilment | Reporting |
|---|---|---|---|---|---|
| Quick Sale and immediate payment | Yes | Yes | Yes | — | — |
| New Order, contacts and drafts | Yes | Yes | Yes | — | — |
| Receipt lookup | Store | Store | Own | — | — |
| Order inbox and fulfilment | Yes | Yes | — | Assigned role | — |
| Product management and inventory adjustment | Yes | Yes | — | — | — |
| Overrides, discounts and prepaid orders | Yes | Yes | — | — | — |
| Payment review, cancellation, refunds and returns | Yes | Yes | — | — | — |
| Costs, profit, private sale history | Yes | Yes | — | — | — |
| Expenses and closing | Yes | Yes | — | — | — |
| Reports and CSV | Full | Full | — | — | Limited |
| Grant business presets | Yes | — | — | — | — |

Fulfilment sees the delivery information needed in the existing inbox. Limited reports omit cost, profit and detailed expense rows. Cashiers see payment labels, no merchant payment configuration. They can maintain the store directory and see linked order summaries. Customer apps cannot call the business API.

The server checks permission before executing or replaying operations. Membership changes clear presets and drafts. Access changes require a reason and current revision. History records store, actor, operation, target, time and changes. Order snapshots and movement events retain transaction details. Keep exports and audit access restricted.
