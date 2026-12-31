# WL-13 implementation report

**CONDITIONALLY READY** for engineering acceptance. The shared deployment and preview workflow have local evidence. Direct distribution, Play release and a real merchant pilot remain blocked. The work is on wl-13, based on 8b00456. Implementation commits are 5cd8f7e and 7a56c24. The branch tip also contains this report. No merge or deployment was performed.

## Automation matrix

|Classification|Scope|
|---|---|
|Fully automated and verified|Migrations, unit checks, hosted fixture builds, merchant lint and emulator regression, customer build and upgrade exercise.|
|Implemented and locally verified|Two-store administrator launch through APK/AAB, signed higher versions, S3-compatible reads, provider simulation, stale lease recovery, alert simulation, encrypted restore and private Compose health.|
|Implemented awaiting external configuration|Protected main dispatch, GitHub environment keys, private OIDC endpoint, wildcard routing, stored certificate association and R2.|
|Requires one-time operator setup|VPS, private network, PostgreSQL, Redis, TLS, trusted proxy, SMTP, vault, buckets, provider approvals, worker mount, scheduled backups and alert destination.|
|Requires per-merchant operator action|Verify ownership, approve storefront, capture commercial consent, choose artwork and identity, provision independent signer, authorize build and review distribution.|
|Deferred|Release compiler, Play submission, real pilot, live provider tests and future authorized device acceptance. iOS-compatible APIs preserved.|

## Build evidence

The actual administrator journey used Mailpit and Chromium to create rose79e077f and nova3e36925. The owners were separate verified accounts. Each supplied a distinct logo, accepted the invitation and reached an active store. Both projects requested APK and AAB through App Studio. Two local worker runs completed, with read-back and authorization checks. These are development artifacts only.

|Output|Bytes|SHA-256|
|---|---:|---|
|Golden Rose APK|12771146|8500de59ef46c18562b7ddabf807a2afe6d11865ef5f34ca4275a24a04a3e614|
|Golden Rose AAB|11399753|ec6120255f0b92cb4569e79ce7c8889b2397f84a1060f5b2dcdd5a41d44f3f0e|
|Nova Tech APK|12773846|9dccff7fe72aa1cc3bdd641d7f0682ba6353699d894d50c4fdcdec6948efa18c|
|Nova Tech AAB|11402480|fc2e0a5fec1130361bc480a4a7ba6399db9c769e9e4bb5380014e496058475d6|

Separate stable fixtures exercised runtime configuration without rebuild, higher versions, assisted product creation, publication, central visibility, merchant access, order processing, reports, isolation and stock integrity. The browser-created registrations were not used for a single uninterrupted physical-device commerce journey. The shared test key demonstrates continuity only. Merchant-specific hosted preview keys require provisioning and independent hosted runs.

## Review packet

- [Readiness assessment](readiness-assessment.md), [onboarding](onboarding.md), [22 administrator captures](visual-gallery.md) and [build orchestration](automation.md)
- [Signing](signing.md), [storage](cloudflare-r2.md), [private exchange](artwork-exchange.md), [backup drill](backup-and-restore.md) and [deployment](coolify.md)
- [Regression results, Actions links and A–Z](validation.md), [operator guide](../MASTER-PRODUCTION-SETUP.md), [Crown Myanmar checklist](../CROWN-MYANMAR-PILOT.md) and [WL-14 handoff](wl-14-handoff.md)
