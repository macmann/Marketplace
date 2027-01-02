# Measurements on hosted Linux runners

These wall-clock samples are from disposable infrastructure. They include real RSA key generation and native compilation in the respective jobs. They exclude live queue time, human approval and Cloudflare latency.

|[Factory run 53328431683](https://github.com/macmann/Marketplace/actions/runs/53328431683)|Through APK retrieval|APK bytes|AAB bytes|
|---|---:|---:|---:|
|River Fashion, first browser build|132.205 s|12,771,385|11,376,674|
|Lake Beauty, successful retry|56.779 s|12,771,385|11,376,685|
|Sun Mobile, after simulated compile failure|58.624 s|12,771,385|11,376,665|
|River Fashion, signed update|57.887 s|12,771,385|11,376,683|

The first row includes browser setup and a cold build. Lake Beauty excludes the prior failed attempt. Shared Merchant compilation and approval were separate. These are individual samples, unsuitable for a percentile or service guarantee.

[Scale job](https://github.com/macmann/Marketplace/actions/runs/53329143472/job/165155353789) recorded 608 ms through invitation claims and 108,020 ms cumulative through 100 distinct stores, app UUIDs, certificate pins and queued manifests. Four concurrent provisioning loops ran against PostgreSQL. The fixture reuses a verified owner across stores and tests duplicate submissions. This measures orchestration through queue insertion, not 100 compiled APKs.

Start staging with one build at a time. Monitor CPU, memory, queue age, failure categories, signing heartbeat and object storage before raising limits. Android builds buffer artifacts and share host resources. Compare ready time separately from successful build time. An older installation can exhaust daily build limits during bulk onboarding. Schedule batches within the platform quota.

In the [subsequent scale job](https://github.com/macmann/Marketplace/actions/runs/53329985872/job/165158024272), invitation processing reached 618 ms and the queue checkpoint reached 104,388 ms. The database clone and verification of 100 restored signers then took about 33 seconds. This is separate from build timing.

[Corrected browser fixture revision](https://github.com/macmann/Marketplace/actions/runs/53331286019/job/165162191942) measured 1,428 ms through claims, 83,916 ms cumulative through queue insertion and approximately 26.5 seconds more through restored signer verification. Runner variance makes the range more useful than a single best time.
