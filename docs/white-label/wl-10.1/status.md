# WL-10.1 status

Branch wl-10.1 starts at aab40aa06876e95469d7178e7964abb453bc6a43. Main and production are unchanged by this delivery.

[Acceptance matrix](validation.md) · [Query distributions](performance.md) · [Visual evidence](visual-gallery.md)

The implementation retains the existing commerce boundaries and adds centralized receipt recovery and timelines, current-price reorder, market-only product controls, search projection, public metadata, founder and merchant reports and bounded temporary cleanup. The pilot demonstrates the path from an assisted product to independent fulfilment. WL-11 can begin against the same order and stock services.

## Operating limits

- The conversion view is aggregate event volume. Historical participation and supply cannot be reconstructed before observation. Search demand uses broad buckets to avoid storing personal queries.
- Dashboard P95 reaches about three seconds on the larger fixture. Bulk projection refresh and imports need operational capacity checks. Deep pagination and counts can cost more than the first page.
- Discovery targets were achieved on the synthetic fixture. Checkout latency was measured on stocked pilot merchants. Production-shaped contention, real provider delivery, CDN behaviour and external crawler refresh are outside these tests.
- The sitemap is bounded. An expired reservation backlog can temporarily omit products. Feature placement never grants eligibility.
- Retention apply remains disabled by default. Financial, audit, referenced checkout and evidence retention requires an operator policy. No automated commission, gateway, paid placement or new external search service was introduced.

See [production setup](../production-setup.md) for deployment prerequisites. No product-owner testing is required.
