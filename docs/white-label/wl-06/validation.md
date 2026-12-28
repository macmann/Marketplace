# WL-06 technical validation and assessment

**CONDITIONALLY READY** for development review. Baseline 8c8599920b19b3e76cee74e4316bcb65b123da3b on main. Work stays on wl-06. No production deployment, production key generation, merge, DNS or commerce changes.

## Hosted evidence

All three checks on f85879383bd1b33beb8bee69584ee9bb9b942386 succeeded.

- [Development builder, 4m42s](https://github.com/macmann/Marketplace/actions/runs/52260595328) compiled a fixture, ran three durable local-provider jobs, inspected and downloaded their outputs, then installed Golden Rose and Nova Tech at code 1 on API 35. The emulator checked store-specific accessibility content, upgraded Golden Rose to code 2 and verified a private file survived. This was push-triggered CI. It did not use the backend GitHub dispatch API.
- [Android customer, 4m54s](https://github.com/macmann/Marketplace/actions/runs/52260595352) verified the existing XYZ and ABC APKs, lint and 58 passing tests including live registration and suspension. Local Gradle reported 54 passing, four live tests skipped and both lint tasks successful.
- [Validate, 3m05s](https://github.com/macmann/Marketplace/actions/runs/52260595360) passed 34 unit, 40 database integration and 26 browser cases, format, Compose configuration, build, typecheck, migration replay and dependency checks.
- [Earlier failed hosted build](https://github.com/macmann/Marketplace/actions/runs/52260166580) could not find a debug key for bundle signing. The corrected workflow creates a disposable runner key in an explicit location before compilation. A previous customer run was superseded by the corrected push.

Local checks also passed 12 merchant/tenant, 10 mobile API, 16 OpenAPI operations and five reference planner cases. Baseline unit count was 28. PostgreSQL 17 applied additive migrations over populated WL-05 records. Fresh migration and replay passed. The Next build retained existing dynamic filesystem tracing warnings. Local Android runs used Corretto 17, SDK 35, build-tools 35.0.0, Gradle 8.11.1 and bundletool 1.18.1. No local KVM device was available.

## Independently inspected local outputs

The following came from the same 0c09b03eb97a19b627bf00f4416f8ac958a2a930 checkout and a single generated variant. No merchant Kotlin, permanent flavour or manifest edits were made between builds. Version name 1.0.0. Code 1 requests were cancelled to pin the generator source. Code 2 workers correctly failed unsigned AAB verification. Retrying after adding JAR signing allocated code 3. The icon update allocated code 4. Hosted clean-database codes differ.

| Store | Canonical package and installation suffix | Application UUID | Store UUID | Template and default |
| --- | --- | --- | --- | --- |
| Golden Rose Fashion | online.zaysine.shops.goldenrose + .preview | bd72f12f-d265-4c15-a7f7-0e0ff5315dcf | 16229cb1-0ae4-42a6-ac90-dc66cb7d92d1 | boutique.v1, my |
| Nova Tech | online.zaysine.shops.novatech + .preview | bfb5f6f1-d401-45e2-87f0-e4c5467b9524 | c1fb3e38-798f-4243-9511-06b1e2a7b747 | catalog.v1, en |

| Filename | Bytes | SHA-256 |
| --- | ---: | --- |
| goldenrose-preview-3.apk | 12615401 | 58cdfd55a3a83696548dbf21d4fa2937e6db74babbebf553bbede76d5e813dfc |
| goldenrose-preview-3.aab | 11259639 | 55f0112ecf86e2138ebbe4237cfb507f14a3346e064a9111c2aaa15227c2360e |
| goldenrose-preview-4.apk | 12608801 | 2f795cc9372a4c6faab5dc6379cbf6e2c7975d19e86c8f82dac3b8fe8996c73e |
| novatech-preview-3.apk | 12612717 | 0d6dca7680cb005a11eba5d53320f9edc526462e571b099ef687473a1bc6137e |
| novatech-preview-3.aab | 11256232 | e1a86bca191ac9a752825435d34098f47a3eea597a5dacf0586da46dbce15591 |

The local disposable certificate SHA-256 was 41dab66573d254032f0e0a00d708a1d5198a1dff62a421422a3fb2d28773ec17 for all five files. An incorrect expected certificate was rejected. Three distinct launcher resource hashes were observed. Archive inspection found no other demo merchant slug in DEX, binary resources or bundle protobufs. Elapsed request-to-success times were 91.44 s for Golden Rose, 103.14 s for Nova Tech and 122.82 s for the Golden Rose update while other Gradle jobs ran. These are individual observations, not capacity estimates. A dry run reported 36,483,841 local bytes and 23,868,949 S3-compatible bytes. The local runs predate configurable retention and use the initial seven-day default.

## Visual evidence

Robolectric rendered Compose storefronts using generated per-merchant resources and WL-03 configuration. These are test renders, not photographs or emulator screenshots. The secure activity window remains protected. The screenshots use the initial launcher resource and current published theme. Reproduce with scripts/android-screens.ts after the disposable demo.

| Merchant | Launcher | English | Burmese at larger font scale |
| --- | --- | --- | --- |
| Golden Rose | [Icon](screens/goldenrose/launcher.png) | [Home](screens/goldenrose/home.png) | [Home](screens/goldenrose/small-my.png) |
| Nova Tech | [Icon](screens/novatech/launcher.png) | [Home](screens/novatech/home.png) | [Home](screens/novatech/small-my.png) |

## Technical validation matrix

| Area | Status | Evidence or boundary |
| --- | --- | --- |
| Build manifest | PASSED | [Snapshot](goldenrose.json), strict schema, approved commit, digest and live binding checks |
| Resource generator | PASSED | Two compiled configurations, third generated in tests, mixed-language escaping and deterministic padding |
| Version allocation | PASSED | Concurrent same-key replays returned a single ID. Competing active request rejected. Failed codes preserved |
| Queue | PASSED | Three successful local workers, cancellation, failure, retry and ordered events. Crash reattachment remains open |
| GitHub workflow | PASSED | Hosted push workflow and emulator run linked above |
| GitHub provider dispatch, poll, cancel and zip retrieval | NOT RUN | Local correlation tests passed. New workflow absent from default branch. Full API path awaits registration |
| Provider callbacks, fixture authentication | PASSED | Signed body, tampering and missing signature cases. Progress only |
| Live webhook delivery and restart recovery | NOT RUN | No public webhook or external crash test |
| APK | PASSED | aapt, apksigner, archive, IDs and launcher checks |
| AAB | PASSED | Bundle validation, manifest and JAR verification. A separate local Golden Rose bundle produced a universal APK set |
| Development signing | PASSED | Same signer across update and negative signer test |
| Artifact verification | PASSED | Unsigned bundle rejected, all accepted bytes read back and hashed |
| Local storage | PASSED | Golden Rose readback. Missing, corrupt and expired files rejected on disposable database copy. Dry run preserved bytes, cleanup removed expired copy and retained SUCCEEDED |
| S3-compatible storage | PASSED | S3rver on localhost, private test bucket, AWS SDK PUT/HEAD/GET of both Nova files and DELETE of scratch object. No cloud provider claims |
| Authorized downloads | PASSED | Rehashed all five files. HTTP administrator 200, ordinary session and wrong Origin 403, private no-store |
| Application installation | PASSED | Both packages launched with distinct store content on hosted API 35 |
| Application upgrade | PASSED | adb install -r, store content and app-private marker retained |
| Signed-in session after upgrade | NOT RUN | Account lifecycle tested separately |
| Physical device verification | DEFERRED TO UAT | Real launcher, splash, locale, accessibility, offline behavior and upgrade |
| Stable preview, direct release, Play signing and real R2 | DEFERRED TO PRODUCTION SETUP | [Production inventory](../production-setup.md) |

## Definition of done and limits

- [x] 1–13. Validated snapshots, decisions, generated resources, permanent identities, safe code reservation, durable queue and events.
- [ ] 14 and 16. Provider and run tracking code exist. Complete real dispatch, callback, interruption and artifact retrieval validation after default-branch registration. Remote asset transport accepts only checked-in development fixtures.
- [x] 15 and 17–28. Local worker, native outputs, integrity, signing boundary, both storage adapters, administrator retrieval, history, cleanup, two merchant builds and existing variants.
- [x] 29–34. Colour-only planning and a live Boutique → Catalog → Boutique switch with the earlier build code required no new binary. Icon update required a rebuild. API, tenant and marketplace regressions and Android CI passed.
- [x] 35–38. Production inventory, WL-07 contract and cumulative UAT updated. No production deployment.

Cancellation does not interrupt an already-running local Gradle invocation. Failed builds require explicit retries. Cost controls rely on concurrency, timeouts and idempotency, without daily budgets or a cooldown. The development launcher follows store logo bytes. Stable preview signing, restricted unpublished-store access, release generation, direct merchant grants and Play submission are unavailable. Download bodies are buffered. Hosted and local checks are independent. Start WL-07 with the operator plan, history and artifact views in [api.md](api.md).
