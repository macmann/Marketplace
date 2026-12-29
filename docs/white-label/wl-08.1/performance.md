# Simulated performance and recovery

Run scripts/import-check.ts on isolated PostgreSQL 17 with the local simulation and no competing workers. The check submits 60 distinct captions concurrently and drains them using five consumers running the actual processOne function. It bypasses the production polling interval. The test measures database and application paths, without network model calls.

| Local development run | Measurement |
|---|---:|
| Completed jobs and attempts | 60 / 60 |
| End-to-end batch | 1.017 seconds |
| Effective throughput | 58.99 jobs/s |
| Creation to reservation median / P95 | 556.70 / 640.20 ms |
| Per worker call median / P95 | 47.52 / 61.20 ms |
| Retries in measured batch | 0 |
| Peak process RSS for the entire suite | 318,112 KiB |
| Example quote total | USD 0.060 estimated |
| Actual external calls | 0 |

Creation to reservation includes claim, authorization and pre-processing. Throughput fluctuated with machine load. An earlier run completed at 30.80 jobs/s. Production runs one job per polling cycle per worker and must also account for external latency, media, storage and billing.

Twelve identical submissions generated one job, avoiding eleven potential extractions. Four repeated draft saves returned one product. The suite exercised an expired processing lease, cancellation, queue saturation, expired job cleanup, malformed media, a large PNG, simulated timeout, HTTP 429, malformed structured output, manual recovery, revocation and concurrent quotas. An expired unreferenced media fixture was separately swept in development. No production capacity guarantee is implied.
