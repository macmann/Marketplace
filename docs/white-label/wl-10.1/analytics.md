# Reading the business overview

The platform endpoint verifies a current, unsuspended ADMIN. The merchant endpoint resolves the storefront host and checks active OWNER or MANAGER membership. Tenant scope comes from that lookup. CSV and HTML use the same report. Responses are private and uncached. CSV includes only aggregate channel rows and escapes spreadsheet formulas, quotes and line breaks.

## Time and coverage

MARKET_REPORT_ZONE defaults to Asia/Yangon. Today and yesterday use local calendar days. Seven, thirty and ninety days include today. Custom dates include both endpoints and reject future dates, reverse order and differences over 366 days. Orders use placement timestamps and current status. Later cancellations or refunds change earlier reports. Multiple read queries can observe concurrent writes at slightly different instants. Reconcile after writes settle.

Historical order and catalogue fields come from retained records. Aggregate demand starts at the first stored event in scope. Observation tables begin at migration 029. With tracking enabled the worker samples at startup and hourly, replacing the latest sample for each local date. Gaps are unknown. Disabling tracking stops new demand and supply observations. Operational records, withdrawal triggers and financial reporting continue. A measurement write failure is logged and can undercount events. The UI distinguishes disabled tracking, missing observations, partial history and empty order ranges. A failed query returns an unavailable response.

## Orders and value

- Each placed shop order counts once, including cancellations. Source is the trusted order channel. Web, Android and marketplace are live. iOS, manual social and POS are future labels. Marketplace share divides market orders by all orders. Attribution alone cannot establish extra sales caused by the marketplace.
- Gross is the sum of immutable child totals in MMK including delivery. Confirmed includes paid, refund pending and refunded orders. Fulfilled includes delivered or collected. Cancelled and refunded values use their respective current states. Completed means the order state is completed. These measures overlap. Do not add them together or treat them as platform revenue. Cancellation rate divides cancelled orders by orders in the channel.
- Mean order value divides gross by child count. Parent count groups marketplace children placed in range by group ID. The parent mean uses only those child totals. Full success requires all planned stores represented in range. A retry across midnight may span two reporting windows. A merchant sees only its own portion. Unique recipient shops count distinct store IDs with marketplace orders. Orders per participant uses the current participating count.
- An authenticated first purchase is the earliest retained order per shop and account across direct and market principals, breaking ties by ID. Cancelled placements count. Guest and authenticated columns count orders. Guest credentials cannot measure unique people.

## Supply, activation and follow-up

Total shops includes all store records. Acquisition uses creation date. Active storefront eligibility requires an active domain, store and owner. Participation additionally requires visibility and consent. Enabled websites require the web flag. First order and first marketplace order count stores whose earliest placement falls in range. Cohorts group by local creation month and show current publication, marketplace uptake and 30-day engagement.

All products includes drafts and archived records. Published means currently published and approved. Available requires at least one active, enabled, unsold option with stock or untracked availability. Sold out is published less available. Eligible applies the central audience predicate independently of stock. Categories rank by eligible product count. Products per active shop includes products at enabled stores only. Additions and publications use the retained creation and publication timestamps. Withdrawals count distinct products observed leaving the channel through holds, publication, approval, product flags or participation changes. Domain and owner restrictions are enforced live and need not produce withdrawal events. Variants moved counts distinct variants with ledger activity.

Activation includes retained publication timestamps, five simultaneously published products now or observed, availability and participation snapshots, first web/app placement, first marketplace placement and a completion event or retained completed order. Sampling can miss short milestones. Engagement uses catalogue commands including inventory and merchant-authored order actions over rolling 7 and 30 days. Worker maintenance and customer orders alone do not count. Follow-up flags include zero publications, stale catalogue, no recent activity, pending orders, submitted evidence and refunds awaiting action.

## Demand

Product and profile views count rendered detail routes. Searches count initial result pages with a query. Zero exact results include spelling fallback and are grouped into Burmese/mixed, numeric and other searches. Raw terms, identities and IP addresses are absent from these counters. Adds count successful positive add requests. Checkout starts count successful quote reviews, once per parent and once per included shop in its own report. Refreshes, retries and bots can repeat events. The funnel compares volumes and cannot identify individual journeys.
