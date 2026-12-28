# Cumulative owner acceptance after WL-14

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
