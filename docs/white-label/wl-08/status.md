# Acceptance record

**CONDITIONALLY READY** for development acceptance. The implementation and fixtures live on wl-08. Production and main are unchanged by this phase.

| Scenario | Evidence |
|---|---|
| A · Golden Rose | PASSED browser creation, public detail and four native layouts showing the live dress |
| B · Nova Tech | PASSED mixed gallery, storage prices, exact opening balances, scoped reads and cross-store denial |
| C · Mya Beauty | PASSED one photo, name and price, default availability and one-tap sold state |
| D · Fresh Mart | PASSED sale to zero, history and receipt of ten |
| E · Video only | PASSED generated poster, browser playback and byte-range checks |
| F · Installed app | PASSED 32,000 MMK then 45,000 MMK and sold out after one retry, same APK |
| G · Tenant isolation | PASSED wrong member, foreign media, draft, variant, stock, collection, bulk and app ID tests |
| H · Contention | PASSED replay, oversell, expiry, holds and serialized receipt checks |
| I · Channels | PASSED consent, product visibility, app disablement, withdrawal and reuse of the same ID |
| J · Marketplace | PASSED existing account, giveaway, listing and browsing regression suites |

## Hosted installation

The [initial refresh test](https://github.com/macmann/Marketplace/actions/runs/52487037132) verified login, upgrade, restored authentication and the new 32,000 MMK item. Its second refresh reported offline with the old price. The [follow-up](https://github.com/macmann/Marketplace/actions/runs/52488169151) passed both assertions after one network interruption and a successful tap on Retry. Download the [Golden Rose and Nova Tech previews](https://github.com/macmann/Marketplace/actions/runs/52488169151/artifacts/18131391716) during the seven-day retention window. The hosted mutation calls the merchant domain service. The UI path is covered separately in Chromium.

## Remaining boundaries

- [Development APKs](https://github.com/macmann/Marketplace/actions/runs/52488169196/artifacts/18129004666) require GitHub access, unexpired artifacts and matching development API identities.
- Deferred to UAT are physical devices, human timing, Burmese editorial review, real camera/video behavior and external share previews. No owner testing is required in this phase.
- Deferred to production setup are private HTTPS artwork exchange, persistent signing between hosted runs, release signing, private R2 configuration and runtime media tools. Address the three moderate audit findings, existing lint and infrastructure warnings before release review.
- Store-level write serialization, synchronous media work, in-memory stale display, browser-tab recovery and the absence of a native merchant credential adapter are current limitations. Upload recovery can require selecting a local file again.
- [WL-08.1](wl-08-1-handoff.md) can build on the draft command and private source fields. Import processing, duplicate detection beyond command replay, provider integration, checkout and central customer discovery remain future work.
