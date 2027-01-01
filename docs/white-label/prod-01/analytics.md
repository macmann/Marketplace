# Reporting under contention

[Repeatable paired run](https://github.com/macmann/Marketplace/actions/runs/53120415698). GitHub Linux runners, Node 24, PostgreSQL 17 capped at two CPUs and 3 GiB, separate job per scale. The matrix restores the same seeded dump between WL-14 and candidate runs. Each starts with 50,101 orders. Times are service milliseconds, p50/p95 before → after.

|Work and sample count per version|10 shops, 500 products|100 shops, 10k products|1,000 shops, 100k products|
|---|---|---|---|
|Platform single 10|151/178 → 199/248|1822/1872 → 224/261|2438/4325 → 839/942|
|Merchant single 10|146/150 → 189/206|144/155 → 190/193|197/236 → 256/266|
|Platform pairs 20|250/298 → 198/205|2338/2721 → 222/228|4054/4872 → 834/859|
|Platform mixed 20|260/333 → 200/214|614/2726 → 225/240|4450/4946 → 849/873|
|Checkout 10|107/139 → 23/58|167/222 → 23/66|431/511 → 36/81|
|POS 10|38/139 → 10/36|69/124 → 9/38|41/136 → 15/49|
|Stock adjustment 10|21/71 → 5/24|16/83 → 5/26|36/89 → 8/38|

Each of ten mixed rounds overlaps two equivalent reports, checkout, POS and adjustment. Zero errors in 270 samples per version including 30 checkouts. Small samples and baseline-first cache order limit inference. The earlier timeout did not recur in this controlled baseline. Serial reads add latency to merchant reports at every scale and small single platform reports. Large fixture peak database memory across setup and both trials was 2,378,280,960 bytes. Peak harness KiB fell from 134856 to 134316 there.

Inventory eligibility joins, per-store totals and daily ranges repeat across simultaneous dashboards. Parallel fan-out left little checkout pool headroom. There is no demonstrated single blocking lock or missing index explaining all slowdowns. Use EXPLAIN (ANALYZE, BUFFERS) for the read queries on a disposable clone and sample pg_stat_activity wait_event and pg_blocking_pids during retests. Compare plans after ANALYZE. Avoid indexing or materializing financial data solely from timing evidence.

Use two reporting connections per process, four distinct in-flight requests maximum, a single read-only repeatable snapshot per computation, serial statements, no JIT or parallel query workers, 1s lock and 9s per-statement limits. Equivalent authorized scope and dates share work only while in flight. Authorization is rechecked. Existing daily data and live accounting definitions remain intact. CSV is limited to 5,000 rows. Respect Retry-After on 503, narrow ranges and avoid tight refresh loops. Rerun Report isolation on a trusted ref after query or scale changes. These figures do not establish production throughput.
