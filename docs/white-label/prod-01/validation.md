# Automated evidence

Runs are linked to the changes they exercised. Path-filtered Android and workload runs predate the final documentation commit.

|Scope|Result and evidence|
|---|---|
|WL-14 post-merge|Successful [Validate](https://github.com/macmann/Marketplace/actions/runs/53118671918), [Customer](https://github.com/macmann/Marketplace/actions/runs/53118671963), [Merchant](https://github.com/macmann/Marketplace/actions/runs/53118671854), [marketplace](https://github.com/macmann/Marketplace/actions/runs/53118671852) and [images](https://github.com/macmann/Marketplace/actions/runs/53118671896)|
|Application|[Passed](https://github.com/macmann/Marketplace/actions/runs/53146860872) formatting, unit tests, mobile contracts, migration replay, database integration, production build, type checks, browser tests and production audit|
|Commerce|[Passed](https://github.com/macmann/Marketplace/actions/runs/53120415625) marketplace, authorization, checkout, inventory, POS, financial and reporting regressions|
|Android|[Customer](https://github.com/macmann/Marketplace/actions/runs/53119208702) and [Merchant](https://github.com/macmann/Marketplace/actions/runs/53120415596) passed workflow checks including installed emulator runs. [Builder](https://github.com/macmann/Marketplace/actions/runs/53120106883) passed disposable APK and AAB staging checks including Merchant codes 16 and 17 and Golden Rose 16|
|Profile authorization|Local python3 scripts/check-profiles.py passed with JDK 17, ANDROID_HOME and BUNDLETOOL. Accepted valid profile and rejected floor reuse, expired authorization, package mismatch, wrong alias, unsupported purpose, bad pin, history mismatch and missing key|
|Reporting|[All scales passed](https://github.com/macmann/Marketplace/actions/runs/53120415698). See [latencies](analytics.md)|
|Containers|[Passed](https://github.com/macmann/Marketplace/actions/runs/53146860859) migration replay, initialization, local TLS proxy, HTTP and service smoke, resource limit checks, encrypted backup, isolated restore and warm startup|
|External|Private exchange tests use fixtures. No public controller, production credentials, live provider messages, paid calls, physical phone results or merchant acceptance|

For a clean rerun use Validate and Marketplace checkout on a CI test database. Run Report isolation and Isolated staging rehearsal on fresh hosted runners only. The latter creates disposable volumes and removes them at exit. Never point either workload at an operational database. Inspect the [branch runs](https://github.com/macmann/Marketplace/actions?query=branch%3Aprod-01) for subsequent checks.
