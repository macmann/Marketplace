# Merchant web and native scope

| Web capability | Native support | Boundary |
| --- | --- | --- |
| Verified email sign-in, membership | Login, refresh, scoped access, chooser and logout | Recovery opens the account recovery page |
| Catalogue | Basic and advanced editing, variants, stock adjustments, publication and channel controls | Existing WL-08 revision checks and restrictions apply |
| Bulk actions | Confirm selection, publish, withdraw, mark available or sold, archive, restore, duplicate | Current results page, at most 40. An assisted draft still requires individual review |
| Collections | Create, edit description, visibility and position, preserve cover, assign in product editor | Advanced cover administration remains in browser |
| Imports | Media, caption, correction, clarification, history and manual fallback | Provider and quota governance remain server-side |
| Orders | Status, date and source filters, evidence, approval, decline, pickup, dispatch, delivery, cancellation and refund actions | Server supplies transitions. Device proof still required |
| POS and social | Estimates, manual lines, discounts, tender, change, receipt, returns and exchanges | No unrestricted offline commitments or payment processing |
| Customers, costs and reporting | Directory, history, expense evidence, cash movements, closing, reports and CSV | Detailed analytics exploration remains in web administration |
| Staff | Membership by ID, preset change and reason | Account onboarding remains in the verified web workflow |
| Telegram, payments and delivery | Pairing, alert preferences, store settings and editing existing methods and fees | Advanced rule provisioning and QR administration remain web tasks |
| Platform administration | Browser handoff for advanced catalogue on approved tenant domains | App Studio, signing and provider secrets stay in privileged administration |

For an authorized account use More → Advanced catalogue in browser on a trusted tenant host. Sign in separately, then use store management for advanced configuration. Native credentials are never appended to URLs. Local fixture domains deliberately do not route to a production tenant.
