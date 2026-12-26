# WL-04 validation and acceptance

**Source for the staged APKs** · 093d3ccc183fcd646ea9df753bdc14808a587946 on wl-04, based on main at cf4a061b0d20ac5df137d45487ba33a7ce60586f. The documentation and captures follow the build commit.

## Reproducible evidence

The local cloud runner used Linux x86_64, Temurin 17.0.21.1, Gradle 8.11.1, Android build-tools 35.0.0, Android platform 35 revision 2 and platform-tools 37.0.3. See [build instructions](build.md) for all commands. A clean invocation of assembly, unit tests and debug lint for both flavors completed 110 tasks in 103 seconds with dependencies already cached. This is debug build time, not device startup time.

| Test group | XYZ | ABC | What ran |
| --- | ---: | ---: | --- |
| ContractTest | 4 | 4 | Real WL-03 capture decoding, cross-tenant denial, capability, theme, compatibility and error validation |
| RepositoryTest | 7 | 7 | Local MockWebServer and Robolectric, session coordination, revocation, key failure simulation, bad logos, cache corruption, ETags, 304, expiry and suspension |
| ScreenTest | 5 | 5 | API 35 Robolectric native graphics and Compose semantics, guest navigation, login and join forms, settings, sign-out confirmation, unavailable states, small screen and launcher |
| LiveTest | 2 | 2 | Kotlin on JVM against disposable Next.js, PostgreSQL and Redis, public store, registration, unverified login denial, login, refresh, account, sessions, revocation, logout, build recommendation change, conditional response and suspension |
| **Passed** | **18** | **18** | **36 executions, zero failures or skips** |

The test vault simulates encryption failure. Android Keystore hardware and browser verification require device checks. Rendering tests inject customer and availability states. They do not prove that the UI completed a live authenticated journey. The live tests use a real Kotlin transport outside Android. The verifier checks limited credential markers, not every possible sensitive value.

Both lint tasks passed with zero errors and two warnings per flavor. The language warning concerns future Play delivery. Both languages ship in each APK and bundle language splitting is disabled. The v26 icon qualifier is kept explicitly after an incremental resource move dropped the base icon during development. A clean build and the verifier confirmed both v26 and v33 icon entries. Earlier lint findings about debug network exceptions and configuration reads were corrected. A verifier variable collision caused a false identity failure and was fixed before accepting the packages.

| Package | APK bytes | SHA-256 |
| --- | ---: | --- |
| online.zaysine.shops.xyz.debug | 10,251,498 | 632a1626f79b453689a1e41fb21766f6eb492c9ecbf88da1f03d3dade1a95891 |
| online.zaysine.shops.abc.debug | 10,251,498 | 97ba042927134058cdb5efb26cfd4132ac5c2c086e52d6295148ce565bff32f7 |

Both have version 1.0.0 (10), min SDK 26, target 35, separate names, adaptive resources, public application UUIDs, verified debug certificates and the shared online.zaysine.customer.MainActivity launcher. Files staged under mobile/android/build/artifacts include ZaySine-XYZ-Fashion-debug-093d3ccc183f.apk and ZaySine-ABC-Electronics-debug-093d3ccc183f.apk with JSON metadata. Build outputs are ignored by Git.

## Render review

Native graphics snapshots taken from the Compose view in Robolectric, with synthetic account identity and no credentials. These are JVM images. The default screenshots use English to compare the two shops. Separate Burmese snapshots demonstrate localization. On the 320 dp, 1.3× font render, the initial long store navigation label wrapped badly. The shorter label now fits and the page scrolls.

| XYZ Fashion | ABC Electronics |
| --- | --- |
| ![XYZ adaptive icon](screens/xyz/launcher.png) | ![ABC adaptive icon](screens/abc/launcher.png) |
| ![XYZ home](screens/xyz/home.png) | ![ABC home](screens/abc/home.png) |
| [English sign-in](screens/xyz/login.png) | [Burmese sign-in](screens/abc/login-my.png) |
| [Registration](screens/xyz/registration.png) | [Customer account](screens/abc/account.png) |
| [Store details](screens/xyz/details.png) | [Offline](screens/abc/OFFLINE.png) |
| [App unavailable](screens/xyz/APPLICATION_UNAVAILABLE.png) | [Update required](screens/abc/UPDATE_REQUIRED.png) |
| [Small Burmese layout](screens/xyz/small-my.png) | [Small Burmese layout](screens/abc/small-my.png) |

## Backend and CI

PASSED · 28 marketplace unit, 40 integration, 21 commerce including tenant, browser and onboarding, 10 WL-03 HTTP and 5 native planner tests. OpenAPI validation, TypeScript, repository formatting, Next production build and Compose configuration with the disposable environment passed. No backend source changes. All 26 standalone marketplace Playwright tests also passed with mobile and white label enabled. Total non-Android executions were 130. Workflow syntax checked with actionlint 1.7.9 and shell syntax with bash -n. Remote Actions execution was not run. The new workflow is local to this branch and is not dispatchable on main.

## Acceptance checklist

- [x] 1–7 · Shared Kotlin and Compose project, actual API, distinct identities, launcher art and runtime branding.
- [x] 8–12 · Login, registration, protected storage implementation, tested refresh coordination, session controls and bilingual UI.
- [x] 13–17 · Navigation and recovery, availability and cache behavior, tenant checks and disabled commerce surfaces.
- [x] 18–23 · Isolated backend regression, clean Kotlin compilation, two inspected APKs and automated tests.
- [x] 24–28 · Repeatable CI definition, explicit execution evidence, build and architecture guides, cumulative UAT and WL-05/06 boundaries.
- [x] 29–30 · No deployment, production signing material or Play submission.

Physical installation and usability remain [deferred to WL-14](../final-uat.md). Native-speaker review is pending. Start WL-05 with typed section requirements and rendering tests for both locales across the two shops. Preserve the existing identity gate and do not claim new capabilities until their components and services exist.

## Validation matrix

| Stage | Status | Scope |
| --- | --- | --- |
| Source implementation | PASSED | Shared Kotlin application and two debug flavors |
| Dependency resolution | PASSED | Official Android tooling, Gradle and Maven repositories |
| Kotlin compilation | PASSED | Both debug variants and test sources |
| APK assembly | PASSED | Both packages built from clean module outputs |
| APK inspection | PASSED | Manifest, launcher, signature, resources, DEX and checksum |
| Automated unit testing | PASSED | 22 contract and repository cases |
| Compose UI testing | PASSED | 10 Robolectric native graphics cases |
| Android lint | PASSED | Zero errors and two warnings per variant |
| Backend connectivity | PASSED | Four Kotlin JVM tests using disposable WL-03 services |
| Emulator installation | BLOCKED | No stable Android package service |
| Emulator launch and API | BLOCKED | No successful installation |
| Remote Actions | NOT RUN | Local workflow definition validated |
| Physical device verification | DEFERRED TO UAT | WL-14 |

The cloud CPU exposed neither VMX nor SVM and /dev/kvm was absent. Android Emulator 37.3.10 with an API 35 x86_64 image rejected ordinary unaccelerated startup. A second attempt with software CPU translation reached ADB but never reached sys.boot_completed. Early install attempts hit uninitialized Android storage services. During retries the Android watchdog terminated system_server while starting system services, leaving the package service unavailable. The software run was stopped after roughly 13 minutes. No app crash was observed because neither APK reached launch. Use the KVM-enabled manual workflow for side-by-side installation, language, startup and offline recovery checks. Device startup time, memory, Keystore persistence, low-end performance and emulator-to-backend connectivity remain unverified.

**Assessment · CONDITIONALLY READY** pending accelerated emulator validation. No owner action is requested before WL-14.
