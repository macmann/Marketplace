# Performance and failure model

Loopback HTTP on the Linux development host with standalone Next, PostgreSQL 17 and Redis, disposable data. Node fetch through JSON decode, successful samples, nearest-rank percentiles. Order changes and sales include repeated submissions. These figures are service measurements only.

| Operation | n | p50 ms | p95 ms |
| --- | ---: | ---: | ---: |
| Store context | 25 | 11.3 | 18.8 |
| Dashboard report | 25 | 14.5 | 26.0 |
| Product listing and search | 30 | 12.0 | 31.3 |
| Inbox | 27 | 11.4 | 17.5 |
| Quick Sale | 22 | 19.8 | 26.7 |
| Order changes | 24 | 13.0 | 17.2 |

One refresh took 30.4 ms. One operation lookup took 38.5 ms. The slower of two media requests took 243.9 ms. Simulated receipt recovery with a 300 ms delayed response took 302 ms in one JVM run. The financial suite repeated a four-way stock race in 73 ms. Forty simulated Telegram sends across four consumers measured 11.8/28.9 ms p50/p95. No external service latency is implied.

Local images are sampled to a maximum target edge of 384 pixels before rendering. Hashing during private copy avoids a second full-file read. The staging cap bounds disk growth. Product searches remain paginated. Upload requests still allocate a file byte array and draft updates may block on local encrypted writes. Hardware profiling should measure those paths before rollout.

NOT RUN on device · cold and warm starts, full store switching, gallery decoding, frame pacing, memory, sharing and draft restoration latency. Record am start -W, dumpsys meminfo and gfxinfo with model, RAM, API, connection and sample count. Use disposable fixtures, airplane mode and a delayed test transport. Verify receipt recovery before resubmitting. Physical hardware and Android emulator timings must be reported separately.

Hosted API 35 emulator observations from run 52929040413, one am start -W cold observation each, were 3,489 ms for Golden Rose, 1,910 ms for Nova Tech and 1,872 ms for the sender-to-Merchant cold launch. TotalTime ends at activity display and does not measure a usable authenticated dashboard. These timings supersede the local startup gap for those three individual launches only.

The installed upgrade run 52932830798 reported 2,017 ms for sender cold launch and 1,822 ms for version 11 cold start. UI Automator confirmed draft content at 08:45:39 UTC after upgrade launch at 08:45:30, including test polling and two user actions. This is not a standalone decryption benchmark.
