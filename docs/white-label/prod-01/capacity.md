# Initial resource budget

[Isolated rehearsal](https://github.com/macmann/Marketplace/actions/runs/53146860859) checked cpu.max and memory.max inside each container. Docker stats after initialization and cgroup peaks through one smoke cycle follow. CPU seconds are cumulative per service before shutdown.

|Service|CPU cap|MiB cap|Idle MiB|Peak MiB|CPU s|
|---|---:|---:|---:|---:|---:|
|Web|1.25|1536|63.86|102.2|1.53|
|Worker|0.75|1280|108.5|190.9|2.43|
|PostgreSQL|1.5|2048|49.75|118.0|1.39|
|Redis|0.25|384|4.60|9.1|0.30|

Cold Compose startup 26.06 s including pulls after builds. Warm restart 7.43 s. Nine pg_stat_activity rows including internal processes, Redis used 2.10 MiB, zero Android jobs queued. Host filesystem 64 of 145 GiB used including runner tooling and builds. Image processing ran during product publication. No video saturation or sustained queue measurement. Worker saw 27 throttled periods. See [separate analytics and checkout load](analytics.md) with different DB limits. No combined 8 GB host or proxy contention simulation.

**Dedicated 4 vCPU, 8 GB** — Start with these caps, one web and one worker. Core limits total 3.75 cores and 5.125 GiB. Keep transient jobs serial and watch host pressure. Limit ordinary pools to ten per process and report pool to two. PostgreSQL max_connections 60, shared_buffers 384 MB, work_mem 8 MB. Run one media worker, one video at a time. Set BUILD_CONCURRENCY=1 and compile externally. Optional verifier adds 1 GiB and 0.5 CPU. Schedule away from media peaks. Web and worker health probes allow 12 s with 60 s startup grace. Keep 240 s for stack startup.

**Shared host** — Inventory existing peaks including Coolify, Traefik, OS and backup jobs. If remaining budget cannot sustain the above caps plus transient headroom, isolate the stack. Leave verifier off, avoid overlapping reports and imports. Never rely on idle figures alone.

Repeat the isolated workflow on a fresh runner. On staging sample `docker stats --no-stream`, `docker system df`, `df -h`, `stage exec cache redis-cli info memory` and `stage exec db psql -U staging zaysine_staging -c 'select state,count(*) from pg_stat_activity group by state'`. Record cpu.stat and memory.peak under /sys/fs/cgroup per container before restarting. Time representative image and video processing and watch worker heartbeat, backlog growth, disk, swap and checkout errors. Stop admission on sustained queue growth, OOM, missed heartbeat or failed reconciliation.
