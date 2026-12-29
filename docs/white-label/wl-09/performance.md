# Disposable performance run

PostgreSQL 17 in local Docker, Node 24, pool of ten and one hot store. The existing catalogue benchmark populated 1,000 benchmark stores, 100,000 products and 200,000 variants. scripts/order-benchmark.ts adds 50,000 synthetic historical orders to the busiest store. No external API or network latency is included. This is a service benchmark, not a production SLA.

Ten concurrent clients each ran ten cycles. The measured mixed phase completed 100 checkouts and 600 related commands in 7.37 seconds with zero failed clients. A separate 20-query search targeted a historical reference. Times are milliseconds.

| Operation | p50 | p95 |
|---|---:|---:|
| Add | 73.3 | 200.9 |
| Cart read | 81.6 | 191.4 |
| Quote | 36.0 | 61.2 |
| Submit | 160.3 | 320.7 |
| Merchant detail | 156.9 | 300.8 |
| Accept | 80.1 | 180.8 |
| Inbox | 105.7 | 198.0 |
| Search | 12.0 | 24.9 |

Before migration 024 and read-path changes the mixed run took 12.77 seconds and search p95 was 244.1 ms. The revised path avoids unused basket queries, uses a shared lock on anonymous reads and indexes literal substring search. Cache warmth and host load also vary between runs. Both runs reconciled stock and allowed exactly one of eight conflicting updates. Submission remains serialized by store and latency includes pool and lock waits. Lock waits were not separately profiled. A hot merchant may require narrower locks after production measurement.

Use a disposable loopback wl_test, migrations, store fixtures and scripts/catalogue-benchmark.ts before running node --import tsx scripts/order-benchmark.ts. The script creates orders and movements. Never point it at customer data.


A separate queue run used four concurrent consumers and 40 test events, including one expired in-flight lease. All 40 reached the simulated transport. Claim, authorization, immediate simulated send and acknowledgement took 21.4 ms p50 and 62.1 ms p95. This excludes the scheduled worker polling interval and Telegram network latency.
