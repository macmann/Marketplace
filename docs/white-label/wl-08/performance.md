# Development measurements

Use a separate disposable PostgreSQL 17 database with migrations, seed and store fixtures. Run `node --import tsx scripts/catalogue-benchmark.ts` with both white-label and catalogue flags on. The first run populates the dataset. Reusing the database retains the data and adds another 100 units to the measured variant.

The Cloud workspace ran the TypeScript service against local PostgreSQL in Docker. The measured dataset contained 1,000 generated stores, 100,000 products, 200,000 variants, 2,000 overlapping and independent collections and 1,000 media metadata rows. It reused logical assets without copying media bytes.

| After migration 020 | Samples | Concurrency | Median | P95 | Errors |
|---|---:|---:|---:|---:|---:|
| Catalogue page | 1,000 | 10 | 31.69 ms | 74.13 ms | 0 |
| Receipt on one variant | 100 | 10 | 328.06 ms | 756.04 ms | 0 |

Reads finished in 3.620 seconds. Average serialized page size was 6,339 bytes. Five page offsets returned 20 products each with the expected more flag and matching store. The product query takes 21 ordered rows and uses correlated aggregates for options and media, with separate metadata queries. There is no per-card client request for variant JSON. Deep offsets and very large single-store catalogues need separate tests.

The final stock delta was +100. Peak Node RSS was 101,692 KiB and database size 157 MB. A previous run measured 48.17 ms read P95 and 185.86 ms write P95. Shared machine load and lock contention make the timings variable. Measurements exclude HTTP, TLS, physical asset downloads, media processing and device rendering. They provide no production SLA.

The automated minimum creation path took 1,088 ms from file input to success, including 869 ms through thumbnail display. Four primary actions selected a file, entered the name and price, and published with default availability. The remaining 219 ms measures automation. A human 30-second target has yet to be evaluated.
