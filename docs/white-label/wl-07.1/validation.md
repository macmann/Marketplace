# Technical validation

The branch starts at main `69a14cc`. Hosted checks are linked by the code revision they tested. The browser and private runner checks below used disposable services. No production service was configured.

| Area | Status | Evidence and scope |
| --- | --- | --- |
| Master logo processing | PASSED | New generated PNG through the real Studio uploader, malformed file rejected, private originals and project-scoped regeneration tested |
| Image transformations | PASSED | Pointer drag, keyboard offset, zoom 1.1, padding 7%, fit, fill, rotate, reset, alpha and solid background. Saved crop reopened |
| Branding inheritance | PASSED | Custom launcher and splash held through master replacement. Inherit changed the launcher alone. Draft recovery and code 4 restored both earlier native digests |
| Native resource generation | PASSED | Five density sets, adaptive and legacy artwork, monochrome and startup image. See native test renders |
| Website favicon isolation | PASSED | ABC, XYZ and Shwe Thazin returned distinct bytes. Invalid revision returned 404. Root retained icon-192.png |
| Runtime publication | PASSED | Header bytes matched the published 256 px asset and differed from the 512 px website image. A stale mobile revision failed. Configuration 3 published with no intervening build |
| Binary rebuild decisions | PASSED | Different launcher forced codes 2, 3 and 4. Identity, profile, template and revision cases covered by unit checks |
| Private artwork exchange | PASSED | Separate processes on loopback, substituted issuer and Actions API, real runner, compile, verify and authorized downloads. GET 409 during linking, GET 200 and PUT 204. Positive controls and 15 denials |
| Live hosted private exchange | BLOCKED | No approved reachable HTTPS Studio service with configured workload integration |
| Signing persistence | PASSED | Four local runner processes with one protected test profile. Same APK and AAB certificate |
| Cross-build upgrade | PASSED | Golden Rose 1 → 2 across separate builds in one hosted job, with Nova Tech 1 alongside |
| Independent hosted runs with a retained key | BLOCKED | No persistent hosted key provision |
| Authenticated session continuity | PASSED | Hosted emulator retained app marker and restored login. Database checked one active rotated customer session |
| Uploaded Shwe Thazin APK installation | NOT RUN | Exact APKs inspected and generated native UI rendered, hosted installation used different stores |
| Android compilation | PASSED | [Android customer](https://github.com/macmann/Marketplace/actions/runs/52374051561) ran 29 tests each for ABC and XYZ with no failures or skips. Each lint report had 0 errors and 4 warnings |
| APK inspection | PASSED | aapt, apksigner, DEX identity and archive/resource checks. All four downloaded versions verified again |
| AAB validation | PASSED | bundletool validation, package and code, JAR signature and certificate checks. Both downloaded bundles revalidated |
| Browser regression | PASSED | [Validate](https://github.com/macmann/Marketplace/actions/runs/52376952843) ran 26 Playwright cases. Separate Studio journey and manual-script scenarios below |
| Backend and compatibility | PASSED | Same CI ran 47 unit and 40 integration tests plus 16 contract operations. Local 10 mobile API, 16 commerce and 5 flag/onboarding tests passed. Separate Studio access, stale revision, binding, sharing and recovery suite passed |
| Dependency audit execution | PASSED | Six moderate package findings reduced to three. Remaining issues below |
| Production R2 and release signing | DEFERRED TO PRODUCTION SETUP | Private local artifact storage only |
| Physical devices and native-language editorial review | DEFERRED TO UAT | No hardware or human review claim |

The production-mode Next build completed. Two Turbopack tracing warnings in existing filesystem storage and Node Buffer deprecation messages remain. TypeScript and Prettier passed. Automated runs are separate suites, with overlapping scenarios. The historical [development builder](https://github.com/macmann/Marketplace/actions/runs/52374051548) and [repeat run](https://github.com/macmann/Marketplace/actions/runs/52376554751) independently exercised the hosted fixture path.

## Scenarios and downloads

**A** · Shwe Thazin, ရွှေသဇင် Fashion, Boutique, Burmese, shwethazin.localhost. A flower PNG was created at test time and never supplied as a committed fixture. The editor reopened with zoom 1.1, 7% margin and an offset. Build 1 returned both files.

**B** · Version 2 used separate custom launcher and splash. Master replacement changed web, tab and app header with only a configuration publication. Inheriting the launcher produced code 3 at revision 4 with the same splash. Restoring draft history entry 17 left live assets unchanged until explicitly released as code 4 at revision 5. Codes 2 and 4 shared the same native artwork. The source also advanced for code 4.

**C** · Wide 1024 × 180, small 86 × 86, portrait 200 × 850, light artwork and white-on-transparent diamond tested in Chromium. A corrupt PNG failed. Fit preserved proportions. Tiny wordmarks remain a legibility concern.

**D** · Cherry Glow Beauty, Luxe, sales presentation, read-only guest page with one phone and no editor, link 200 then 404 after revocation and separately after forced expiry. Assisted onboarding remained a draft. The final automated Studio journey included mixed Burmese and English, 390 px overflow check, all four templates and protected launcher/reset. One final local sample took 931 ms to overview, 285 ms for directory, 63–123 ms for template changes, 58 ms for colour and 932 ms for autosave including debounce. These are single samples.

**E** · See [signing evidence](signing.md) for the separate hosted upgrade and session test.

Base identifier `online.zaysine.shops.shwethazin`, installed package `online.zaysine.shops.shwethazin.preview`, label Shwe Thazin, version name 1.0.0, minimum SDK 26, target 35. Codes 1–3 used native source `5281bff`, code 4 used `d9fab7e`. All are debuggable development artifacts. Protected test certificate SHA-256 `5d258fecd5345acdbfb9fc0ebd577398084768c0a3734bfb1c52e2180e93bd7b`. The table records the authorized browser downloads. No installer or signing material is committed.

| Filename | Bytes | SHA-256 |
| --- | ---: | --- |
| shwethazin-preview-1.aab | 11320347 | `cfad915d3cd0207cb8041852838267deab45519bf81acf2dfb54d226fcb4faa7` |
| shwethazin-preview-1.apk | 12681811 | `116a37bb785fbaba1350af3f9520d5561c94bce7ed81d08cc75c9b5d3d23479a` |
| shwethazin-preview-2.apk | 12678575 | `9c7e4a7b8c79e17170a6831d07415033a4e5e6e024d0fddd5e727ffd4946f332` |
| shwethazin-preview-3.apk | 12683983 | `c9d1f4e7b6b196412d96298d7d223113792dbd4140d757bd4c233cad9ad43c59` |
| shwethazin-preview-4.aab | 11316587 | `d9b0ee2aa2252865da35beff1d1deb73cf073e088b0f895041dbccf9d15799df` |
| shwethazin-preview-4.apk | 12678579 | `2b0dc6611f61ec306f461cf3d64f0c5a253b5c5b866d8b7fc8205f3e9e414355` |

## Dependency maintenance

The WL-07 report listed five moderates. The fresh npm audit before updating found six moderate production package entries. After compatible lockfile updates the count was three moderate, with zero high or critical. Package counts include dependent packages and differ from the number of advisories. Next 16.4.2 → 16.5.3, Nodemailer 10.1.2 → 10.6.11, Sharp 0.35.5 → 0.35.6 and BullMQ 5.81.5 → 5.81.6. Sharp now resolves patched semver. No forced major upgrade or advisory suppression.

| Production package | Relationship | Outcome | GitHub advisories or dependency |
| --- | --- | --- | --- |
| bullmq | Direct | Remaining | cron-parser, semver |
| cron-parser | Transitive | Remaining | [GHSA-r9w7-75q6-r884](https://github.com/advisories/GHSA-r9w7-75q6-r884) |
| next | Direct | Cleared | [GHSA-mfr8-8qww-v76h](https://github.com/advisories/GHSA-mfr8-8qww-v76h), [GHSA-vc7v-qv4w-wrv8](https://github.com/advisories/GHSA-vc7v-qv4w-wrv8), [GHSA-7qx7-33qx-rqx2](https://github.com/advisories/GHSA-7qx7-33qx-rqx2), [GHSA-f3mh-rxg3-f5g2](https://github.com/advisories/GHSA-f3mh-rxg3-f5g2), [GHSA-pc58-hwjq-p385](https://github.com/advisories/GHSA-pc58-hwjq-p385), [GHSA-rhh4-g77r-r9qj](https://github.com/advisories/GHSA-rhh4-g77r-r9qj), [GHSA-vvgp-ww4w-46vf](https://github.com/advisories/GHSA-vvgp-ww4w-46vf), sharp |
| nodemailer | Direct | Cleared | [GHSA-8c8m-p3m8-cjg8](https://github.com/advisories/GHSA-8c8m-p3m8-cjg8), [GHSA-m943-m63m-w62w](https://github.com/advisories/GHSA-m943-m63m-w62w), [GHSA-85x2-q946-cp5h](https://github.com/advisories/GHSA-85x2-q946-cp5h) |
| semver | Transitive | Remaining | [GHSA-rfgr-cjwv-66j6](https://github.com/advisories/GHSA-rfgr-cjwv-66j6) |
| sharp | Direct | Cleared | semver |

BullMQ carries cron-parser 4.9.0 and semver 7.8.5. The remaining upstream issues concern unbounded cron expansion and range parsing. Keep schedule and range inputs controlled. Track a compatible 5.x release or evaluate the proposed BullMQ 6.9.3 migration separately with delayed jobs, retries, worker shutdown, Redis compatibility, queue recovery and rollback checks. Re-run both npm audit and npm audit --omit=dev after changes.

[Latest runner eligibility revision and hosted build log](https://github.com/macmann/Marketplace/actions/runs/52376952894) · [Branch validation runs](https://github.com/macmann/Marketplace/actions?query=branch%3Awl-07.1)
