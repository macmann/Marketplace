# Discovery and reporting measurements

These are development service timings in milliseconds. Use them to compare queries on this fixture. Network, rendering, hydration and media transfer add other costs.

## Matched discovery runs

PostgreSQL 17 in Docker, Node 24, loopback pool, 4 CPU quota and 32 GiB cgroup memory. The shared runner was not isolated from other jobs. Same synthetic cohort of 1,000 bench stores, 100,000 products, 200,000 variants and 50,202 orders. Stock is predominantly zero. Product names and prices repeat heavily. Order history is concentrated in one store. Media references exist without modelling a real CDN.

Each operation had one discarded warm-up and 20 sequential samples per version with warm PostgreSQL and OS caches. Nearest-rank P50/P95 use sorted samples 10 and 19. Each returned 20 rows plus a pagination sentinel. Baseline is aab40aa. After is the new discovery read path. No external index or shared result cache was used.

| Operation | Before P50 | Before P95 | After P50 | After P95 |
|---|---:|---:|---:|---:|
| Product discovery | 537 | 596 | 88 | 112 |
| Shop directory | 297 | 312 | 102 | 120 |
| Linen 44 | 871 | 913 | 73 | 82 |
| အင်္ကျီ | 311 | 333 | 63 | 75 |
| Linen အင်္ကျီ with fashion filter | 523 | 570 | 71 | 90 |
| Lowest price across all shops | 1660 | 1846 | 77 | 86 |
| Shop product shelf | 12 | 16 | 5 | 6 |

The [old price plan](plans/beforeprice.txt) repeatedly computed variant balances and active holds before ranking. It recorded 3,104,411 shared hits and 6,887 temporary blocks read. The [new price plan](plans/afterprice.txt) recorded 107,651 shared hits. Compare [old browse](plans/beforebrowse.txt) and [new browse](plans/afterbrowse.txt). Planner cardinality estimates can still be poor on uniformly repeated names. The largest saving came from ranking one summary per product and joining public details and media for a bounded page. Exact global shop counts still scan candidate rows. Offset pagination can cost more on deep pages. The timings cover the first page.

## Additional measurements

Two concurrent clients, one discarded warm-up for each read workload and ten measured operations per client. Cart clients each warmed up with one full purchase. These have no matched baseline.

| Workload | P50 | P95 | Scope |
|---|---:|---:|---|
| Homepage | 134 | 176 | Default initial products, shops, categories and settings on the large fixture |
| Product detail | 95 | 135 | Discovery, catalogue, same-shop and category recommendations |
| Admin dashboard | 2554 | 3044 | Thirty days, complete report data |
| Filtered dashboard | 2074 | 2603 | Seven days, complete report data |
| Three-store cart | 25.7 | 55.9 | Stocked three-shop development fixture |
| Three-store checkout | 138.7 | 191.7 | Quote through durable submission, with COD, transfer and pickup |
| Customer history | 1.0 | 2.4 | One to ten parents per guest in the stocked fixture |

The homepage excludes personal history, legacy feeds and optional editorial shelves. The shop shelf excludes extra profile layout queries. The commerce sample exercises real writes on the smaller fixture and cannot predict large-scale checkout latency. Report filters still recompute current supply and historical activation. A trial extra summary join worsened report P95 to 5,020 ms and was removed. Before expanding admin concurrency, measure daily rollups with live corrections and comparable isolation tests.

## Reproduction and maintenance

Use only a disposable loopback wl_test with localhost white-label settings. Start from the baseline schema with seed and store fixtures. Run catalogue-benchmark, order-benchmark and market-benchmark --setup in scripts with node --import tsx. Copy the discovery-profile harness into the baseline checkout. Run it with STAGE=before and --seed to add Burmese tags once. Migrate the same database, analyze it and repeat without --seed using STAGE=after. Plans are written under /tmp. Run market-profile for the concurrent reads. On the separate populated three-store fixture run market-cart-profile before expanding with market-pilot.

Projection writes run inside product, variant and ledger transactions. Media deletion removes affected rows. Shop status, active ownership, domain, consent and category checks remain live. Expired reservation summaries are excluded until refreshed, up to 200 per search. A backlog can temporarily omit items. Observe the count of due rows and refresh in batches. For full repair run `SELECT market_rebuild()` then `ANALYZE market_index` during a maintenance window. Rebuild holds share locks and can delay writes. Monitor trigger cost on large imports. Recheck public eligibility at retrieval and stock and configuration at checkout. Never use projection prices to settle an order.
