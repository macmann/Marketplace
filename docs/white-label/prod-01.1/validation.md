# Validation evidence

Base main 507fba6d69ba6c60b8dd6b7b238621b06023f194. [Isolated staging rehearsal](https://github.com/macmann/Marketplace/actions/runs/53171045603) passed on implementation 0c159a8. [Marketplace checkout regression](https://github.com/macmann/Marketplace/actions/runs/53171045605) also passed. [Application validation](https://github.com/macmann/Marketplace/actions/runs/53171045616) passed including formatting, contracts, database replay, application tests and build.

The GitHub runner built tools and runner images, generated a masked password and used isolated PostgreSQL 17, Redis 7, local TLS proxy and disposable volumes. A synthetic exit-zero container restarted at least twice with unless-stopped. An override file assigned that same policy to every staging service. This simulates the observed output of managed Compose. It does not execute Coolify's parser, reproduce the live proxy or test the Contabo server.

|Case|Passed assertion|
|---|---|
|A, C fresh deployment|Only four active services. Web and worker logged schema ready with zero startup restarts. Initial Compose wait 21.454 seconds|
|B, E existing database and repeat|Force-recreated services over populated volumes. History digest including applied timestamps unchanged|
|D failed migration|Mounted an extra failing SQL file. Web and worker startup exited 1 with the intended SQL error. Probe table and history entry rolled back|
|F concurrent starts|Held advisory lock while launching both migration implementations. Both completed and original history matched|
|G, H, I recovery|Restarted db, web and worker individually, waiting for health after each|
|J, K persistence|Web upload marker visible to worker, user count and migration history preserved, Redis marker retained|
|L credentials|Bad staging password stopped web startup with connection error|
|M missing settings|Omitted password, tools image and web image in turn. Each render failed|
|N managed policy|Simulated blanket restart override throughout initial deployment, failures, recovery and redeploy|
|O, P optional services|Default service list excluded operator and android. Explicit profiles exposed both. Operator ran via disposable one-offs|
|Q readiness|Checked HTTP success and exact ready status, then exercised isolated HTTPS health and tenant routing|

The same rehearsal completed fictional checkout, fulfilment, payment, stock reconciliation, POS and reporting, verified encrypted restore in a separate database and restarted the stack in 6.420 seconds. Local Compose checks also verified reserved-character password encoding and independence from stale URL settings. Times are runner measurements only.

For a repeat run dispatch Isolated staging rehearsal on the trusted revision using a fresh GitHub-hosted runner. Its cleanup destroys its own test volumes. Never run this script against a deployment. Check the [operator checklist](upgrade.md) for the remaining live verification steps.
