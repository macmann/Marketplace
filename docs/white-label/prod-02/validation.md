# Validation record

All checks ran on isolated fixtures. The existing physical-device Golden Rose success supplied by the operator is baseline evidence only. No live account, protected merchant credential or staging object was accessed.

|Run|Evidence|
|---|---|
|[Factory](https://github.com/macmann/Marketplace/actions/runs/53328431683)|Chrome wizard, verified owner claim, admin APK and AAB, both QR download paths, signed native outputs, recovery, offline Android installation and update|
|[Staging rehearsal](https://github.com/macmann/Marketplace/actions/runs/53329607584)|Four explicit pulls, verifier isolation, migrations and rollback probe, populated upgrade, persistent uploads and Redis, operator smoke, checkout, fulfilment, POS, stock, report, backup restore|
|[Private transfer](https://github.com/macmann/Marketplace/actions/runs/53328431691)|Golden Rose pilot route with disposable PKCS12, private artwork, OIDC claim tests, real archive 24,145,094 bytes, APK 13,046,106 bytes and AAB 11,674,592 bytes. Accepted 120,000,000 bytes and rejected 120,000,001|
|[Disposable preview](https://github.com/macmann/Marketplace/actions/runs/53328432019)|Preview credentials and JDK compatibility|
|[Development builder](https://github.com/macmann/Marketplace/actions/runs/53328431685)|Golden Rose and Nova Tech isolation, signed upgrade, authenticated session restore and refresh rotation against a local API|
|[Marketplace](https://github.com/macmann/Marketplace/actions/runs/53328432023)|Discovery, consent withdrawal, isolation, partial checkout and recovery|

## Test boundaries

The service, database, Next.js browser session, Android SDK, key generation, signing, verification and HTTP transfer are exercised. GitHub control-plane responses and OIDC issuer are fixtures. The harness injects verified sessions and advances jobs programmatically. Moto provides TLS S3 semantics in place of live R2. The browser never edits a secret. The Merchant APK uses the staging origin with a fictional application UUID and disposable signer. Keep it offline. No actual staging approval or protection-rule evaluation is implied.

The factory workflow runs on relevant prod-02 pushes. For a reviewed revision with factory.yml on the default branch, run `gh workflow run factory.yml --ref prod-02`. Download only fictional-preview-evidence from the chosen run within three days. Check the CI hashes before inspecting in a disconnected emulator. Each run generates independent disposable identities, so never mix APKs across runs.

## Problems encountered

Earlier staging checks treated the overlay as a complete project and expected an unchanged ledger after adding a migration. The revised checks test overlay isolation, prior checksums and timestamps, new schema and repeatability separately. A type check exposed an untyped vault restore row. Explicit binding types and formatting corrected it. Intentional failures in the factory harness include a missing signing root, unavailable bucket, simulated compiler failure and provider status outage. Look at the final assertions when interpreting those logs.

## Additional runs

- [Merchant Android](https://github.com/macmann/Marketplace/actions/runs/53329153100) exercised multi-store permissions, business recovery, native tests, lint, shared intents, upgrade and session isolation.
- [Factory acceptance](https://github.com/macmann/Marketplace/actions/runs/53331286019) includes runtime publication, launcher change and vault restoration. Its scale job verified 100 distinct pins after restoring a PostgreSQL archive to a separate database.
- [Customer Android](https://github.com/macmann/Marketplace/actions/runs/53330021795) covers the separate customer workflow and emulator.
- [Branch checks](https://github.com/macmann/Marketplace/actions?query=branch%3Aprod-02) include formatting, unit tests, integration, mobile contracts, migration replay, build, type checks, browser tests and production dependency audit.
- [Validation on the implementation revision](https://github.com/macmann/Marketplace/actions/runs/53331285962) passed.


## Browser fixture correction

The initial Chrome relay dropped file bytes from a multipart form. A direct comparison with the same disk-backed image showed 184 bytes without image data and 46,768 bytes with the full file after browser serialization. This explains why clearing the first fixture launcher could leave an unchanged monogram. Runs 53329838213 and 53329985872 caught the mismatch. The revised test serializes the browser multipart request before interception, checks the persisted upload against the first build and requires a distinct Studio-generated launcher for the upgrade. Earlier build timings reflect the original fallback artwork.

The application test run recorded 65 unit, 40 integration and 26 browser passes. The production dependency audit passed the high severity gate with three moderate findings in the existing BullMQ, cron-parser and semver chain. Review the proposed breaking queue-library upgrade separately.
