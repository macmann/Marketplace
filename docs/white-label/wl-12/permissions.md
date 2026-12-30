# Store permissions

The active domain, name and role are visible in the chooser or header. Select the destination again after a share to a multi-store account. Server checks resolve the live store, membership and action on every call. Role-specific UI is advisory.

| Role | Scope |
| --- | --- |
| Owner | Management including staff and preset changes |
| Manager | Commercial management excluding owner-only access changes |
| Fulfilment | Fulfilment inbox and permitted transitions |
| Staff with cashier | Product lookup, customers, manual orders, sales, receipts and transactions |
| Viewer with report | Reports and export with cost estimates removed |
| No matching preset | No corresponding business grants |

The executable example in scripts/merchant-check.ts uses the same account as XYZ owner and ABC cashier. It denies ABC reporting, product management and a cross-store sale, removes the cashier preset, checks fulfilment and report-only access and revokes membership. WL-11 business-check covers cost filtering. No human merchant records are required.
