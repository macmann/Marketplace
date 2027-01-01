# Capacity evidence

Times are P50 / P95 in milliseconds from Node 24 to local PostgreSQL 17. Separate databases, 50,000 synthetic historical orders per order run, two variants per product. Host quota 4 CPUs and 32 GiB. The shared workspace also ran builds and browsers. Warm database and filesystem caches were uncontrolled. No WAN. Figures are service timings and cannot size an 8 GB VPS.

| Operation | 10 stores / 500 | 100 / 10,000 | 1,000 / 100,000 |
|---|---:|---:|---:|
| Home | 18 / 40 | 63 / 82 | 143 / 250 |
| Discovery | 15 / 52 | 42 / 61 | 87 / 135 |
| Directory | 8 / 35 | 42 / 64 | 84 / 90 |
| Linen | 20 / 41 | 35 / 66 | 145 / 189 |
| အင်္ကျီ | 16 / 43 | 39 / 80 | 176 / 233 |
| Lowest price | 12 / 33 | 20 / 36 | 84 / 156 |
| Merchant filter | 15 / 37 | 8 / 15 | 4 / 6 |
| Detail with recommendations | 45 / 69 | 76 / 153 | 112 / 149 |
| Cart | 88.6 / 165.5 | 164.8 / 386.5 | 38.1 / 137.9 |
| Quote | 23.2 / 88.8 | 31.6 / 83 | 13.2 / 34.7 |
| Submit | 132.7 / 421.3 | 310.8 / 989.2 | 100 / 264.4 |
| Inbox | 91 / 221.9 | 180.7 / 597.5 | 44.5 / 104.8 |
| Platform report before change | 444 / 694 | 772 / 915 | 2288 / 2964 |

Run against new development-only wl_test instances with the workflow fixtures. Set BENCH_STORES to 10, 100 or 1000 and SAMPLES=20. Run node --import tsx with scripts/catalogue-benchmark.ts --seed-only, scripts/market-benchmark.ts --setup, scripts/order-benchmark.ts then scripts/market-profile.ts. Discovery uses one client × 20, profile two × 10 after warmup and order workload ten × 10 with zero failed clients per scale. One of eight revision contenders won each race. Bulk setup originally timed out refreshing the index row by row. Set-based rebuild fixed fixture setup. Faster large order times reflect different competing load and store scoping.

Two clients × 10 measured three-store operations after warmup produced cart 67 / 191, quote plus submit 371 / 697 and history 1.95 / 23, no failures. Single-worker UI builds took 52 and 57 seconds. Import simulation recorded 60 attempts, 531 / 699 ms, peak 325,540 KiB. Four consumers processed 40 simulated sends at 12.5 / 25.5 ms. Media transfer verified 58 objects twice. No dedicated per-upload or adjustment percentile was obtained. [Prior POS measurements](../wl-11/performance.md) cover 40 samples at two users, tracked POS 65 / 83 and dashboard 16 / 18. These are historical.

## Slow report investigation

EXPLAIN ANALYZE showed 200,000 candidate variants and over two million buffer hits for the availability subplan. Grouping active reservations once reduced a diagnostic query from 7,648 to 522 ms with all 1,000 store counts identical under variable contention. A simple IN rewrite had taken 8,119 ms. Tenant reads still use shop_balance. The entire report did not show a reliable improvement. The initial seven-day scan timed out, then completed at 2,377 / 2,751 after the change. The full report measured 2,500 / 3,120. On a cold workspace restart under concurrent work both prior and new full reports hit the statement timeout. Do not raise request timeouts or certify large-scale capacity on this evidence. Profile channel and cohort scans separately on staging, limit concurrent reporting and evaluate daily aggregates with late refund correction before expansion. Docker's copying storage driver exhausted local disk on the initial Compose attempt. Reserve build scratch space independently from database volumes.

## Production-mode container sample

The nested Docker runtime used the VFS storage driver. Initial creation exhausted scratch space. After releasing disposable benchmark databases, build caches and stopped rehearsal containers, Compose completed. Two initial five-second health probes timed out during cold startup. Both services subsequently became healthy. Post-load process RSS was 136,824 KiB for web, 137,888 KiB for worker Node plus 78,044 KiB for its npm parent. Docker stats attributed the same shared cgroup to all containers, so independent CPU percentages, peak memory and an 8 GiB limit cannot be inferred. There were 18 pg_stat_activity rows including internal processes and zero queued Android requests.

Twenty requests with four concurrent clients to the Golden Rose storefront returned 200 with 316 / 453 ms before restart and 270 / 605 ms afterwards. The first cold apex response took 3.85 and 4.26 seconds respectively. All requests were container-local. Keep the candidate off a live VPS until independent monitoring covers warm and cold startup, free disk, sustained CPU, worker latency, connections, media conversion and reporting load.
