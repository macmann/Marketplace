# WL-10.1 · Marketplace completion

A participating seller publishes once. The dedicated website, branded customer app and central shop read the same catalogue. Central discovery uses a rebuildable PostgreSQL index. Product eligibility, stock, price and order creation remain with WL-08 and WL-09.

A central checkout has a durable plan and one independent order per successful shop. Receipts show which stores succeeded, who collects each payment and how many deliveries have finished. Retry reuses the saved operation. Reorder checks current availability. An inactive storefront leaves a read-only historical receipt accessible to the original principal. Direct and market carts remain separate.

Administrators can open `/admin/market` for participation, editorial placement and homepage controls, `/admin/market/review` for audited market-only holds, and `/admin/market/retention` for cleanup previews. Business reports live at `/admin/insights` and at each storefront's `/manage/insights`.

## Evidence

- [Baseline gaps](gap-assessment.md) and [delivery status](status.md)
- [Visual walkthrough](visual-gallery.md) and [acceptance tests](validation.md)
- [Analytics definitions](analytics.md), [performance](performance.md) and [retention](retention.md)
- [Production setup](../production-setup.md) and [automated acceptance](../final-uat.md)
- [WL-11](wl-11-handoff.md), [WL-12](wl-12-handoff.md) and [future discovery](phase-2-ai-search-handoff.md)

## Schema and compatibility

028 creates the market-only hold and feature fields, summary view, search table, refresh triggers and indexes. 029 adds aggregate events, supply observations, catalogue changes, cleanup audits and a principal-bound parent check for new marketplace orders. 030 synchronizes cover availability with the search index. Apply in order with the repository migrator. None replaces order, stock, payment or listing records. Existing individual sales and giveaways retain their original routes and flows.

Central canonical links use APP_URL and the product ID, shop slug or category. Dedicated links remain on the merchant host. Product JSON-LD reports the displayed range and availability. The dynamic sitemap budgets 35,000 products, 3,000 stores and 1,000 categories alongside legacy listings. Larger catalogues need segmented sitemaps for exhaustive coverage. Saved items, carts and order pages request no indexing. Authorization must still protect every private resource.
