# Cost accounting

The quote is an operator-configured estimate in millionths of a US dollar. A transaction locks import_config, checks the current settings and compares outstanding and previous estimates with daily and monthly platform caps and the monthly initiating-account call quota. Time boundaries use PostgreSQL date_trunc in the database time zone. Multiple stores operated by one account share that account quota. Usage rows also carry the store.

The estimate is the flat extraction amount plus the image rate times the number of submitted images and sampled frames, plus the audio rate times the rounded permitted seconds. Image count includes frames once. A separate per-clip cap can skip speech. The saved quote version, model, image and frame counts, seconds and returned token count support review. Uncertain requests count toward limits to prevent automatic overspending. There is no automatic invoice feed or exact token-priced reconciliation.

| Example-v1 defaults | Estimated per request |
|---|---:|
| Text only | USD 0.0010 |
| Text and two images | USD 0.0020 |
| Three frames and three seconds | USD 0.0028 |
| Three separately reviewed products from one text request | USD 0.00033 each, rounded |

These are arithmetic examples using placeholder rates. Replace them with conservative account-specific quotes and a provider-side spending cap. Simulation incurs no external charge. A retry or regeneration is a separate request. A duplicate submission reuses the earlier job.

With 2,000 estimate units left, two of ten simultaneous 1,000-unit requests ran. With one account call left, one of six ran. The rest retained their source for recovery. See [measurements](performance.md).
