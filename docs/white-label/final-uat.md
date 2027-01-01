# Cumulative owner acceptance after WL-14

WL-13 engineering checks are [recorded separately](wl-13/validation.md). No owner execution is required. Future live acceptance requires explicit authorization and protected credentials.

All manual checks are deferred. Automated evidence comes from the [foundation](status.md), [onboarding](wl-02/status.md), [API](wl-03/status.md) and [Android](wl-04/validation.md) reports. Extend this table for each subsequent phase. Record the source commit, device, operating system, network, date, reviewer and defect links during acceptance. Use isolated acceptance accounts and approved staging services.

| Test ID | Phase | Preconditions | Steps | Expected result | Automation evidence | Manual | Defect |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TEN-01 | WL-01 | Staging DNS and TLS | Open two assigned domains and an unknown one | Correct identities and safe rejection | Host tests | Pending | — |
| TEN-02 | WL-01 | Two independent owners | Try managing the other store | Access denied without private data | Authorization tests | Pending | — |
| TEN-03 | WL-01 | Root account and store sessions | Browse, sign in and out on each host | Root marketplace and cookie isolation preserved | Browser tests | Pending | — |
| ON-01 | WL-02 | Eligible merchant | Complete self registration, corrections and review | Only approved shop becomes visible | Burmese onboarding test | Pending | — |
| ON-02 | WL-02 | Operator and merchant | Create assisted draft and publish after claim | Owner can independently manage store | Assisted browser test | Pending | — |
| ON-03 | WL-02 | Approved store | Replace logo and change colors | Published storefront updates without affecting neighbors | Branding tests | Pending | — |
| ON-04 | WL-02 | Separate real mailboxes | Resend, claim and replay ownership invitation | Only intended recipient succeeds once | Invitation tests | Pending | — |
| ON-05 | WL-02 | Burmese-speaking reviewer | Read forms, messages and emails | Accurate, natural terminology | Localized flow only | Pending | — |
| API-01 | WL-03 | Staging HTTPS endpoint | Fetch both app configurations from a device | Correct store, TLS and assets | Local HTTP contracts | Pending | — |
| API-02 | WL-03 | Two signed-in devices | Rotate, revoke one, sign out all | Correct app and device scope | Live session tests | Pending | — |
| API-03 | WL-03 | Published revision | Change branding, layout and availability | Revalidation, safe fallback and blocking | Publication and cache tests | Pending | — |
| AND-01 | WL-04 | Physical Android phone | Install both regenerated acceptance APKs | Both install concurrently | Package and signature checks | Pending | — |
| AND-02 | WL-04 | Both apps installed | Inspect normal and themed launcher and splash | Distinct readable names and marks | Rendered adaptive icons | Pending | — |
| AND-03 | WL-04 | Clean and returning installs | Cold start each, switch between apps | Correct theme, store and independent sessions | Compose and isolation tests | Pending | — |
| AND-04 | WL-04 | Small screen and enlarged font | Switch languages, restart and inspect mixed text | Preference persists, Burmese is legible and natural | Native render tests | Pending | — |
| AND-05 | WL-04 | Disposable verified and new accounts | Register, follow browser handoff, sign in and restart | Correct verification, recovery and secure restoration | API flows and test vault | Pending | — |
| AND-06 | WL-04 | Signed-in customer | Rotate, background, kill and restore app on several pages | Back stack behaves predictably, secrets never restored into fields | Back button test | Pending | — |
| AND-07 | WL-04 | Cached presentation | Enable airplane mode, restart, sign out where possible | Offline warning, no stale contacts or authorization | Cache and offline renders | Pending | — |
| AND-08 | WL-04 | Operator controls | Raise latest then minimum build, suspend and restore | Advisory then blocking states, no false destinations | Live changes and renders | Pending | — |
| AND-09 | WL-04 | Unstable network | Interrupt refresh and reconnect | Retry works or fresh login required, no replay loop | Rotation and failure tests | Pending | — |
| AND-10 | WL-04 | Affordable physical device | Record startup, scrolling, keyboard, memory and large logo behavior | No hangs, clipping or sustained memory growth | No device benchmark yet | Pending | — |
| UI-01 | WL-05 | Two physical devices and sample stores | Compare four designs, covers, names and marks against the [gallery](wl-05/visual-gallery.md) | Distinct readable identities and layouts | Native graphics | Pending | — |
| UI-02 | WL-05 | Debug showcase | Search, sort, open collections, page and zoom a product, select an option and go back | Selection works and list positions return without purchase actions | GalleryTest | Pending | — |
| UI-03 | WL-05 | Small phone and tablet | Use large text, landscape, TalkBack and keyboard in English and Burmese | Navigation, chips, prices and long titles remain reachable and natural to a fluent reviewer | Width and locale renders | Pending | — |
| UI-04 | WL-05 | Staging operator and signed-in customer | Publish brand changes and switch layouts during navigation, then recover | Correct customer and store retained, older client renders supported revision | LiveTest and ScreenTest | Pending | — |
| UI-05 | WL-05 | Affordable phone | Measure startup, scrolling, photo memory and battery in weak connectivity | Responsive gallery, safe live retry and no withdrawn details | Offline and cache tests | Pending | — |
| UI-06 | WL-05 | Future acceptance build | Inspect packaged resources, routes, switches and deep links | No development inventory or chooser in distribution channel | Source-set tests, release still blocked | Pending | — |

## WL-06 · Application builds after WL-14

| ID | Setup and action | Expected evidence |
| --- | --- | --- |
| BUILD-01 | As a platform operator publish two eligible shops and preview build decisions. Change theme and template, then launcher | Runtime changes publish without a binary. Launcher requires a new version. Package mutation is blocked |
| BUILD-02 | Request both formats twice, cancel and retry, interrupt a worker | One active request per app, ordered events, consumed versions, bounded recovery and audit evidence |
| BUILD-03 | Retrieve APK and AAB with administrator, ordinary customer, merchant and revoked sessions. Try expired, missing and corrupt files | Only eligible administrator receives private verified bytes. Expiry preserves build history |
| BUILD-04 | Install both apps on real devices, inspect icon, splash, Burmese and English layout, theme and accessibility | Correct store, account separation, no sample or test access in release |
| BUILD-05 | Sign in with a disposable user and update Golden Rose in place | Higher version, expected signer, retained eligible session and preferences, changed launcher. Reject an unexpected signer |
| BUILD-06 | Use the protected workflow and private storage, exercise provider failures and recovery, restore keys and backups | End-to-end evidence, cost limits, redaction, audited download, retention and verified restoration |
| BUILD-07 | Test Play internal distribution and direct updates separately | Correct signing lineage, language splits and policy review before release |

Physical device work is deferred to UAT. Follow the [production inventory](production-setup.md) before release testing.

## WL-07 Studio acceptance after WL-14

All manual cases remain pending. Use an isolated approved tenant, separate admin and merchant accounts, a controlled prospect and a clean device. Record the branch, version, actor role, locale, screenshots and a defect ID for any difference. No production testing or deployment occurred in WL-07. See [automated evidence](wl-07/validation.md).

| Case and precondition | Manual steps and expected result | Automation | Manual status and dependency | Defect |
| --- | --- | --- | --- | --- |
| Admin and eligible merchant | Create in browser, set identity, upload a fresh logo, inspect launcher masks and splash, save and reopen. Resume the same app. | Shwe Cherry | Pending · final tenant and browser | — |
| Theme and layout | Select each template, edit colours and sections, switch EN and Burmese, test phone-width keyboard and large text. Confirm readable labels and correct order. | Studio browser and gallery | Pending · language and accessibility review | — |
| Installed customer app | Change colour and supported template, publish, refresh. Confirm no binary or reinstall and no tenant crossover. | Golden Rose configuration service | Pending · production API and device | — |
| Approved signing and storage | Create real APK and AAB from website, leave page, return, monitor build, verify checksums, download and install APK. Validate bundle separately. | Local and fixture Actions preview outputs | Pending · production signing, worker and private storage | — |
| Authenticated customer | Install two independent shops. Sign into one, upgrade with same key and inspect launcher, session and local state. Other app stays isolated. | Hosted disposable emulator | Pending · physical devices and stable credentials | — |
| Retention and interruption | Interrupt worker, confirm single run, complete recovery, expire files and confirm direct access denied. | GitHub worker recovery and authorized download | Pending · storage lifecycle and monitoring | — |
| Sales prospect | Create demo, share privately, revoke and expire, convert twice. Confirm one assisted draft, no real store, checkout or inventory. | Mya Beauty Studio and Studio service check | Pending · approved demo retention policy | — |
| Roles and origin | Repeat writes and downloads as owner, ordinary user and revoked staff. Try foreign origin and another project's artwork. Verify denial. | Studio checks and Android HTTP probe | Pending · final identity policy | — |

## WL-07.1 · Final hands-on checks after WL-14

Use consented test assets and disposable customer accounts. Record environment, app ID, version, certificate fingerprint, outcome and redacted screenshots for each check.

- [ ] From a phone choose an existing Facebook profile image, a transparent PNG, a wide wordmark, a portrait and a Burmese business logo. Check camera capture, touch drag, zoom, fit, rotate, padding, background, keyboard alternatives and safe cancellation.
- [ ] Reopen the saved crop. Inspect all five placements in light and dark modes. Check launcher masks, monochrome icon, cold-start splash, small app header and tab icon on physical hardware.
- [ ] Switch merchants and revisit an older favicon URL. Confirm no cross-host branding. Publish a website or header change and refresh an installed app without a new binary.
- [ ] Replace launcher and splash independently. Change the master and verify both exceptions. Restore inheritance, compare history, recover an older revision as draft and publish a higher-code rebuild. Confirm installed art changes only after installation.
- [ ] Generate a bilingual Quick Demo, try each category and present full screen. Open a shared link as a guest. Revoke and expire links, then verify assisted conversion without unintended enrollment.
- [ ] Transfer new private artwork through the real approved HTTPS workload exchange. Verify unauthorized, expired, wrong-run and cancelled requests fail. Check the production object store for private access, artifact integrity, expiry, outage recovery and cleanup.
- [ ] With the backed-up stable preview profile, install an APK and sign in. Build again on a different clean hosted runner, verify the same certificate and higher code, then upgrade without uninstalling. Check session rotation, retained data and new launcher. Install a second merchant and confirm isolation.
- [ ] Review long Burmese text with a native speaker and check TalkBack, large text, narrow screens and real launcher/splash behavior across Android versions.

Automated evidence is separate in [WL-07.1 validation](wl-07.1/validation.md). These items remain for the later acceptance cycle.

## WL-08 deferred checks

- Exercise camera, gallery, interruption, orientation, video seek and poster quality on physical low-memory Android phones. Check both locales, font scaling, screen readers, dark mode and constrained networks across all templates.
- Time a familiar merchant adding a single product separately from upload time. Review Burmese names, availability wording, stock corrections, consent and conflict messages with an editor.
- Test stable signed upgrades and private artwork over trusted HTTPS. Verify R2 denial of source objects and replay disablement, suspension and reactivation against staging ingress.
- Check external previews on Facebook, TikTok, Messenger, Telegram and Viber. Third-party caches can retain previously shared previews.
- Reconcile receipts, sales, damage and expiry against the ledger under representative store load. Review [automated evidence](wl-08/validation.md) before rollout. These checks are deferred beyond WL-08 development.

## WL-08.1 · Deferred acceptance

- Review Burmese prices, mixed captions, native language quality, ambiguous discounts and sales-copy claims with qualified editors. Use unseen authorized examples, including multiple products, spoken Burmese and package labels.
- On staging, check bounded live extraction, redaction, refusal, provider timeouts, disabled capabilities, cost reconciliation and deletion. Confirm credentials are absent from browser responses and operational logs.
- Test a real private Telegram bot, multi-store switching, expired pairing, grouped photos, late messages, unavailable downloads, oversized files and reply correlation with test accounts. Revoke access while a job is pending.
- Verify a proposed update after another editor changes the product. Confirm no automatic overwrite, stock activation, central consent or publication. Check small phones, continuity across network interruptions, physical video playback and a signed app upgrade.
- Confirm retention sweeps preserve product and order assets. Review [the automation record](wl-08.1/validation.md) and [the cumulative configuration list](production-setup.md). These are later release checks, outside development acceptance.

## WL-09 · Future staging and production checks

Development evidence is in [validation](wl-09/validation.md) and the [gallery](wl-09/visual-gallery.md). The following release work does not require owner testing for this development branch.

- Confirm merchant destinations, customer-facing Burmese terminology, policies, township pricing and delivery expectations with authorized staging data. Review receipts and tax language separately.
- Exercise installed signed builds on small physical devices, large text, light and dark themes, backgrounding, image selection and upgrades. Verify private guest credentials survive compatible upgrades and remain isolated across applications.
- Test the actual approved Telegram bot only with opted-in test recipients. Verify link authentication, worker restart, membership revocation and duplicate delivery handling.
- Rehearse expiry, late transfers, manual refunds, retention, private backups, disaster recovery and feature shutdown while orders are active. Never infer payment from a screenshot.

## WL-10 · Central marketplace release gates

The automated [WL-10 suite](wl-10/validation.md) covers disposable merchant checkouts, recovery and browser receipts. These additional staging gates belong to release operations.

- [ ] Verify approved production profile contacts, domain boundaries and private media handling. Check a withdrawn product across shared links, saved items, prior cart, media and checkout. Confirm dedicated channels retain their independent settings.
- [ ] Exercise a real approved staging merchant with site-specific delivery and payment instructions. Check pending and partial orders, cancellation, merchant settlement records and approved test chat routing. Do not transfer funds to a demo account.
- [ ] Verify backup restoration, abandoned-plan retention and switch rollback with active orders. Validate pricing query latency at the intended concurrency and measure on low-bandwidth devices.
- [ ] Review Burmese copy, keyboard operation and screen-reader labels on the supported browser matrix.

## WL-10.1 automated coverage

[Scenario matrix](wl-10.1/validation.md) · [Screenshots](wl-10.1/visual-gallery.md) · [Report reconciliation](wl-10.1/analytics.md)

The automated pilot covers independent shop fulfilment, partial replay, isolated evidence, the final-unit race, mobile browsing and reporting. No product-owner test run is required. Production operators retain responsibility for actual domains, secret injection, legal retention windows, backup recovery and load sizing.

## WL-11 · Automated acceptance and optional field checks

See [A–U evidence](wl-11/validation.md), [operator guide](wl-11/merchant-guide.md) and [screenshots](wl-11/visual-gallery.md). The automated path uses disposable stores with test identities and simulated transports. No product-owner testing is required.

- [ ] For staging rollout, verify grants, host isolation and language selection on representative devices. Check the lost-response scenario before retrying and keep transaction references for reconciliation.
- [ ] Compare the two-unit receipt against a 70,000 MMK collection and 30,000 change. Check mixed baskets, prepaid and COD orders, expenses, partial returns, a damaged exchange and the 300,000 drawer example against independent fixtures.
- [ ] Optional field evaluation covers Burmese terminology, local network conditions and the actual printer's margins. Keep production credentials and live payments outside the automated suite.

## WL-12 · Android engineering acceptance

Use the [automated A–X matrix](wl-12/validation.md) and [coverage comparison](wl-12/status.md). Engineering QA owns outstanding installed checks. On an authorized disposable phone verify three separate app sessions, Burmese text and font scaling, photo and video grants, login recovery, role changes, verified order links, offline edits, interrupted payments, receipt reconciliation and a same-signer upgrade. Record package, build, OS and redacted results. No real merchant account or product-owner testing is required. Keep [Crown Myanmar](wl-12/wl-13-handoff.md) as a future checklist.

## WL-12.1 · Android pilot completion

Engineering QA owns these remaining checks. Use [validation](wl-12.1/validation.md), [installation](wl-12.1/installed-validation.md) and [recovery](wl-12.1/recovery.md).

- [ ] Verify hosted package installation, real content grants, cold/warm delivery, album order, MP4, documents, cancellation and logout.
- [ ] Verify independent merchant and customer sessions, customer sign-out, role withdrawal mid-edit and private proof isolation.
- [ ] Upgrade with a draft and uncertain operation. Verify one receipt and one inventory change after recovery. Repeat the separate customer upgrade.
- [ ] Run the complete Golden Rose share-to-sale walkthrough on installed apps. Record customer and merchant status, COD, pickup, replacement evidence, refund, reports and simulated alert counts.
- [ ] Measure constrained-device timing and memory. Complete native-speaker review in WL-14.
- [ ] Confirm signing continuity, approved domains, provider readiness and the [future pilot checklist](wl-12.1/crown-pilot.md).

## WL-14 handoff

Begin with the [30-minute walkthrough](30-MINUTE-SMOKE-TEST.md), then use the [full checklist](FINAL-UAT-CHECKLIST.md) and [spreadsheet](wl-14/uat.csv). Keep device, editorial, live provider, infrastructure and Play evidence separate. No owner sign-off is recorded.
