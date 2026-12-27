# Technical validation

The tested application source is 5e8afcf9e7038fc313592dfe4855913fe394cba7 on wl-05. The subsequent evidence commit adds documentation, compressed renders and a separate probe. The base is 83251439c9a166bf7aaf9c66253fc43c41fd98b9. No main merge or deployment.

| Area | Status | Evidence |
| --- | --- | --- |
| CI provisioning | PASSED | [Corrected run](https://github.com/macmann/Marketplace/actions/runs/51934445951) and [implementation dispatch](https://github.com/macmann/Marketplace/actions/runs/52097837264) reached Gradle. Concurrency cancelled the duplicate push run |
| Dependency resolution | PASSED | Wrapper and SDK checks, local Gradle cache and hosted runner |
| Kotlin compilation | PASSED | Both debug variants, JDK 17 |
| Android lint | PASSED | Zero errors, four warnings per app covering dynamic locale, screen width API, modifier naming and icon qualifier |
| APK assembly | PASSED | Clean Gradle invocation completed 110 tasks in 2m37s including tests and lint |
| APK inspection | PASSED | aapt, apksigner, icons, DEX identity and debug resources. See [SHA-256 table](build.md) |
| API contracts | PASSED | 16 OpenAPI operations, 10 mobile API tests, current and legacy payloads |
| Native rendering | PASSED | API 35 Robolectric native graphics. 54 distinct named captures in [gallery](visual-gallery.md) |
| Runtime switching | PASSED | Kotlin against disposable HTTP backend, session check, recovery, ETag and template replacement during navigation |
| Emulator installation and smoke | PASSED | [API 35 accelerated run](https://github.com/macmann/Marketplace/actions/runs/52097837264) on the final application source |
| Physical device | DEFERRED TO UAT | WL-14, including assistive tech, real connectivity, handling and memory |
| Production package | NOT RUN | Release intentionally blocked, no signing or distribution |

## Test accounting

58 passed, 0 failed, 0 skipped across two flavors. Each ran 4 contract, 8 repository, 3 template, 1 sample isolation, 2 live backend, 6 screen and 5 gallery cases. That includes 22 Compose tests and 4 live tests across both flavors. Three additional XYZ probe cases passed. They exercise 1,200 rows, render the captured schema 2 configuration with visibility and heading changes, and use the live view model to switch languages before and after the sample dialog. Initial development found a first-frame thumbnail race, a platform color parser in a plain JVM test, invalid-layout cache deletion and a lint indentation issue. The final clean run includes the fixes. No failing tests were disabled.

The live test uses the same package and authenticated bearer to publish Market via the fixture operator, revalidate an old ETag, check the unchanged application and brand and read the same store account. It then restores the previous layout, changes the recommended build and verifies suspension. The backend race test independently publishes Luxe with custom sections, verifies schema 1 fallback, switches to Market, recovers Luxe and checks revocation. An unsupported client without a compatible presentation is blocked. A malformed native layout does not overwrite the valid cached theme.

| Existing checks | Result |
| --- | --- |
| Marketplace unit and integration | PASSED · 28 and 40 |
| WL-01 and WL-02 combined | PASSED · 21 |
| WL-03 HTTP | PASSED · 10 |
| Native builder planner | PASSED · 5 |
| Playwright browser | PASSED · 26 |
| TypeScript, Prettier, Next production build and Docker Compose configuration | PASSED |
| Hosted general validation | [PASSED](https://github.com/macmann/Marketplace/actions/runs/52097837268) |
| Standalone npm lint | NOT RUN · repository defines no such script |

## Measurements

The 65 WebP assets occupy 2,219,346 bytes before packaging. The four-design gallery interaction case including file writes took 13.610 s for XYZ and 14.442 s for ABC. The complete live switch, recovery, update and suspension case took 6.892 s and 8.074 s respectively. These include subprocess startup and database work.

One optional API 35 JVM probe on a warmed test process used 1,200 Market records with unique IDs and reused photos. The last row was initially absent from composition. It was reachable by lazy-list index and remained visible after opening detail and returning. Switching to Luxe from detail discarded the old gallery. Elapsed host times and approximate JVM heap in successive intervals were as follows.

| Interval | ms | Used JVM MiB |
| --- | ---: | ---: |
| Set content to idle home | 251 | 202 |
| Open product list and assert first row | 203 | 208 |
| Jump to last row, detail and back | 353 | 216 |
| Reopen detail and replace design | 133 | 217 |

Heap snapshots include Robolectric, exclude native allocations and vary with garbage collection. These samples include test machinery and do not estimate frame rate, peak device memory or production startup. Reproduction commands are in [build](build.md).

## Emulator evidence

The local workspace has no /dev/kvm. The [first hosted API 35 run](https://github.com/macmann/Marketplace/actions/runs/52095487665) passed provisioning, APK verification, unit tests, live API integration, lint and artifact upload. The emulator installed both packages successfully. Android reported cold launch TotalTime of 1,735 ms for ABC and 1,539 ms for XYZ. It reached both sample designs, then failed to observe the Burmese Settings title after closing the dialog.

The follow-up smoke script separates live language assertions from dialog navigation and traces matched labels. It keeps both language assertions and the offline recovery check. That diagnostic run kept the application code unchanged. An independent live JVM probe also switched English to Burmese and back, opened Market and confirmed another Burmese switch after closing it.

The [diagnostic dispatch](https://github.com/macmann/Marketplace/actions/runs/52096352279) showed a localized Burmese offline screen in place of Settings. The locale had changed but revalidation had failed. A dropped-connection regression test then reproduced an IPv6 connection failure against the IPv4 mock server. Configuration GET now retries transport loss once after 200 ms, preserving locale and ETag. Timeout and TLS errors propagate. Other operations retain their original no-replay behavior. Only debug localhost resolves explicitly to 127.0.0.1. Host, origin validation and TLS rules are unchanged. The earlier hosted job was superseded by the IPv4 correction. The Android instrumentation records the exception class alone on debug refresh I/O failure.

**PASSED** on the [final hosted run](https://github.com/macmann/Marketplace/actions/runs/52097837264). API 35 x86_64 installed both packages, launched ABC and XYZ, found Burmese account navigation, English empty state and sign-in, switched Settings to Burmese and back, opened Market and Luxe, closed the chooser and recovered from removal and restoration of adb reverse. The first cold launches in that run reported 2,624 ms for ABC and 1,972 ms for XYZ. These are emulator observations only. Runtime operator publication with a live session was checked by Kotlin and the backend suite separately. The emulator used accessibility assertions because secure windows block screenshots. The runner reported action runtime and setup-java v4 deprecation notices. Plan a reviewed tooling update.

[Hosted debug builds](https://github.com/macmann/Marketplace/actions/runs/52097837264/artifacts/17972070818) · [Hosted reports and renders](https://github.com/macmann/Marketplace/actions/runs/52097837264/artifacts/17972255927). The downloadable cloud bundle uses the local debug certificate with the digests in [build.md](build.md).
