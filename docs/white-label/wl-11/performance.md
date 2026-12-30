# Performance measurements

The [profile script](../../../scripts/business-profile.ts) runs only against a disposable loopback wl_test. Clone a populated business-check fixture to a fresh database for each run. Run `node --import tsx scripts/business-profile.ts` with the local workflow flags. It adds 1,000 products, 2,000 variants, 5,000 contacts and 10,000 synthetic completed orders with corresponding collection events spanning about seven days. It writes real test orders, so do not reuse the clone.

Node 24 and PostgreSQL 17 in a shared Linux workspace with 4 CPU quota and 32 GiB memory limit. Two concurrent users, owner and manager, exercised the same counter commands. Each performed one warmup then 20 sequential operations per workload, 40 measured samples. Nearest ranks 20 and 38 are in milliseconds. The second run included competing validation work, a different day boundary and the updated expense export.

| Service operation | First p50 | First p95 | Final p50 | Final p95 |
|---|---:|---:|---:|---:|
| Product search | 9.3 | 13.7 | 13.9 | 22.0 |
| Contact lookup | 7.2 | 10.0 | 16.2 | 34.6 |
| Manual item Quick Sale | 14.5 | 26.0 | 35.8 | 70.1 |
| Two operators selling the same tracked variant | 33.3 | 42.6 | 65.4 | 83.3 |
| Facebook pickup order | 12.7 | 17.3 | 21.4 | 38.2 |
| Dashboard report for today | 21.2 | 27.5 | 15.8 | 18.4 |
| Daily report with export authorization | 23.4 | 30.5 | 16.0 | 18.6 |

These include local database and authorization time. They exclude WAN, browser rendering, CSV serialization and printing. The dashboard and daily report share the same query service. The synthetic rows reuse a small set of order shapes. Results are insufficient for production capacity planning.

The separate four-channel final-unit check completed in 41.2 ms in one local run with exactly one winner. A loaded desktop counter required three automated interactions to reach a receipt in 286.3 ms in one Chromium run and 198.6 ms in the full local suite. These individual observations have no percentile interpretation. Human task speed and physical devices were not measured.
