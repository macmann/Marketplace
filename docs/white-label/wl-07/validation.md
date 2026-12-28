# WL-07 development acceptance record

The Android engine under test was dbdf42b774a489c7c15a14f0c408734fb5474cb3. All names, accounts, images and bindings below are disposable. No signing material, session tokens, share URLs or application binaries are stored in this report.

## Website to build worker

**Shwe Cherry Fashion.** Playwright logged into localhost as a disposable platform administrator, selected the merchant and set Shwe Cherry, Burmese, Boutique and #9d315f. It uploaded a newly drawn six-petal flower PNG through the file input, used the logo for the launcher, moved Categories, switched preview language, saved and reopened the draft. Review and confirmation queued APK and AAB. We deliberately started a worker with a mismatched source to test the validation failure. Retry in Studio created version code 2. A local isolated Gradle worker verified and stored both files in 79.8 seconds from request to completion. The release buttons returned bytes matching the stored digests independently via sha256sum. The APK label is Shwe Cherry, version 1.0.0, package online.zaysine.shops.shwecherry.preview, launcher res/mipmap-anydpi-v33/launcher.xml. The verifier checks signer, archives, icon densities and embedded store, app, package, host and template. No standalone merchant artwork was added to the engine. We did not install this exact APK on a hosted device.

**Golden Rose.** The browser changed the primary colour to #195690 and published. It then selected Catalog and published again. The database still contained exactly one build. The mobile configuration service for eligible build 1 returned CURRENT and catalog. This verifies server delivery to an eligible client, without a direct observation of this particular client repainting. A new launcher made the planner require a binary. A browser request produced a local APK in 65.6 seconds with the same preview package and signing certificate as v1. The certificate digest begins 41dab66573d2. A separate [hosted emulator run](https://github.com/macmann/Marketplace/actions/runs/52270061718) verified disposable customer login, in-place upgrade and authenticated restore on a synthetic Golden Rose pair. This does not establish preservation of pre-WL-07 vaults.

**Nova Tech.** We cancelled its original queued request through the authenticated Android endpoint and submitted the synthetic fixture through the authenticated Studio HTTP API from a browser. The worker dispatched [run 52306384731](https://github.com/macmann/Marketplace/actions/runs/52306384731) on wl-07 and persisted the association. Terminating it after dispatch and starting a replacement after lease expiry produced two claims against one run. The job succeeded in 150.4 seconds including queue and recovery. Both downloads passed independent comparisons. This was the public fixture path. The private exchange has signed-token tests but requires a reachable trusted HTTPS runner origin for a live test. The browser-triggered Shwe Cherry upload stayed in the local private worker path. Hosted jobs generate ephemeral debug keys, so independent hosted runs cannot guarantee signing continuity.

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| shwecherry-preview-2.apk | 12632853 | cb61ab66b25abca282f9945e7acc1899165bb2d121cdfde5f52227c884917548 |
| shwecherry-preview-2.aab | 11275434 | 6da03303ddbe05f01195d219a1b85b43a46fc98b7d5f6a40d0a4909506dc9686 |
| goldenrose-preview-1.apk | 12615405 | abd2b51f5799f4fcb620b245be30d2db69d0671f0806d15e0ad95bbdeebf79a9 |
| goldenrose-preview-1.aab | 11259727 | 3c71461b7de5d36a5ec7561084690a1b9f30d0a27c43b1ceb26047c343c2bf16 |
| goldenrose-preview-2.apk | 12633437 | ae60477e4a1d8087b877cdc044105db9ca64f68c7e8eb63c714c7f79865961ed |
| novatech-preview-2.apk | 12612717 | 494d291dc99d40d0dd95ef313c9196210c939600275e07c1f98332685609e6d7 |
| novatech-preview-2.aab | 11256413 | 2bbce211a069894474a87aa10ddc6d2e5c807b16d5d6459ebea3570ffb495b68 |

**Mya Beauty Studio.** The sales journey uploaded original artwork, used Luxe and Beauty with #725136, presented in both languages and resumed after saving. An anonymous browser could view the sample phone without editor forms. The share endpoint returned 200, then 404 after revocation. A second link returned 404 when its disposable expiry was moved into the past. Conversion created an ASSISTED draft. The project still had no store. Service checks confirmed repeat conversion returns the same application. There is no checkout or inventory import. A demo cannot publish or request a binary.

## Regression and timings

- [Validate 52308267282](https://github.com/macmann/Marketplace/actions/runs/52308267282) passed 41 unit tests, 40 database integration tests and 26 marketplace browser tests, plus migration replay, TypeScript, production build, formatting and Compose checks. Earlier run 52308034951 passed 25 of 26 browser cases and saw ECONNRESET on a marketplace media GET.
- The initial mobile run exposed delayed invalid-command validation. We restored validation before transaction creation. A subsequent repeat hit login throttling. On a fresh database all 10 mobile API cases passed, with 16 OpenAPI operations validated. The selected merchant, tenant and merchant browser suites passed 16 of 16. Five additional cases passed in the multi-server feature flag and mail-capture onboarding suites using a local Mailpit instance. These covered disabled routes, moderator denial, assisted ownership claim, Burmese self-service and draft error recovery.
- [Android customer 52270061673](https://github.com/macmann/Marketplace/actions/runs/52270061673) reported 29 tests per flavour with zero failures or skips. Each lint report listed four warnings and no errors. A later Actions attempt hit HTTP 429 downloading Robolectric. The [hosted retry](https://github.com/macmann/Marketplace/actions/runs/52308267232) succeeded. The offline local run passed 54 tests with four live tests skipped and both lint tasks successful.
- Both Studio scripts passed. Service probes cover owner, manager, ordinary, support, moderator, suspended and downgraded administrator access, cross-project artwork, malformed upload, stale save, identity, restore, conversion and archive. The Android HTTP probe returned 403 for an ordinary user and foreign origin, 200 for authorized download with digest validation.
- In one warm Chromium development run, overview took 1125 ms, directory navigation 233 ms, template switching 59–75 ms, colour update 54 ms and saving 723 ms including debounce. Nova Tech request creation took 49 ms in the server log. The Shwe Cherry APK request took about 429 ms before browser saving. These are individual samples. A 390 px viewport had 390 px document width. Heap usage, large-history load and human three/five-minute targets remain unmeasured.

## Automation readiness

| Surface | Result | Scope |
| --- | --- | --- |
| Administration UI, merchant upload, planning and durable submission | PASSED | Browser, local worker |
| GitHub backend dispatch, external execution and recovery | PASSED | Synthetic fixture, two claims and one run |
| Hosted private artwork exchange | BLOCKED | No trusted reachable exchange origin configured |
| Artifact verification, storage upload and website download | PASSED | Private local storage, APK and AAB |
| APK installation and authenticated upgrade | PASSED | Hosted synthetic pair |
| Exact Shwe Cherry device launch | NOT RUN | Local APK only |
| Production signing and production object storage | DEFERRED TO PRODUCTION SETUP | Stable preview identity and private bucket pending |
| Physical device verification | DEFERRED TO UAT | After WL-14 |

## Visual quality

| Surface | Result | Evidence |
| --- | --- | --- |
| Application dashboard, guided creation and branding editor | PASSED | Gallery 1–7 |
| Template gallery, design workspace and interactive preview | PASSED | Gallery 8–20 |
| Build monitoring and release management | PASSED | Gallery 21–29 and 36 |
| Sales Demo Mode | PASSED | Gallery 30–32 |
| Burmese usability | DEFERRED TO UAT | 18 and 35 rendered. Some secondary actions, errors and technical text remain English. Native speaker review is pending. |
| Mobile administration | PASSED | 390 px overview and application directory. Filters were rearranged to avoid clipping. Full physical-device workflow remains pending. |

Review led to a shorter embedded phone, compact colour controls, sticky mobile steps, configuration differences, clearer provider diagnostics, checksum downloads and a fix for a build-detail crash when PostgreSQL returned output formats as text. Captures contain development indicators in some frames. Browser storefront images approximate native rendering. Large-history filters only cover fetched pages. The editor offers fixed mask previews and default fitting, without freeform image cropping. Production purge of expired demos and history remains a setup task.

**CONDITIONALLY READY** for development acceptance. Keep hosted private transfer, final localization, persistent signing, delivery storage and device checks open.
