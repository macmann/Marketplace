# Acceptance and evidence boundaries

Use [validation](validation.md) for run links. The following checklist separates fixture results from operational approval.

|Cases|Coverage|
|---|---|
|A, C, D|New River Fashion shop through Chrome with uploaded logo, invitation and verified owner acceptance. Sessions were pre-authenticated. First-time email delivery and registration remain outside this browser test.|
|B|Nova Tech existing owner and existing customer application reused through application checkpoint. No replacement signing identity generated.|
|E–H|100 fictional shops, parallel duplicate requests, bound package, UUID, store and independent RSA certificate counts checked against queued manifests.|
|I, J|Injected stale worker lease, missing root and suspended signing. Recovery and queue cancellation asserted. No host power loss simulated.|
|K–M|Provider status 503, injected failed compilation state, actual storage failure against a missing test bucket, safe retry and duplicate retry rejection.|
|N, O|Signature verification for three fictional customers. River Fashion upgrade after root rewrap preserves signing and local data. Golden Rose development upgrade separately retains authenticated refresh state.|
|P, Q|Universal staging-format binary approved in fixture registry, downloaded through browser and launched offline. Merchant regression switches authorized store contexts through API and tests scope, stale sessions and isolated drafts.|
|R–U|Anonymous and unrelated users denied Merchant access. Owner replay, replacement, expiry, QR redemption, revocation, suspension and restoration tested. Customer capability is intentionally shareable.|
|V|Marketplace suite covers withdrawal independently of store operation.|
|W, X|App Studio plan and publication tests in the factory preview job cover colour-only changes without build allocation and a launcher replacement with rebuild.|
|Y|Dump of the scale database restored into a separate database. All 100 encrypted records reopened using the fixture root. Wrong root and context tampering rejected separately.|
|Z|Pilot package, transfer, account, marketplace and staging-upgrade regressions use isolated data.|

## Release decision

- [x] Browser path demonstrated from fictional shop entry through customer and Merchant download with a configured controller.
- [x] Three independent signed customer APK and AAB pairs and one same-key customer upgrade, plus a shared disposable Merchant APK.
- [x] Primary deployment remains four services. No pilot secret replacement or production release automation.
- [ ] Connected staging authorization, real owner registration, approved platform Merchant release, actual R2 and physical device validation require separately authorized operations. No delivery to real businesses.
