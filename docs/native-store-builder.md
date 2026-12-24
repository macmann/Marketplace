# Native storefront builder | Architecture decision 01

Proposed design. Only the reference planner and its tests exist on this branch. No app, database, DNS or deployment changes.

## Acceptance story

A platform operator selects verified shop XYZ, enters xyz.zaysine.online, supplies a logo, chooses a colour and previews Boutique in English and Burmese. XYZ approves the preview. The operator requests Android preview APK and Play AAB. Adding shop ABC repeats the process without editing source, creating a fork or adding a Gradle flavour. Installing both previews side by side shows independent home screens, sessions, carts and notification routes. Changing XYZ's offers never requires another download.

## Boundaries

Keep the existing Next.js app at the repository root. Preserve the root marketplace, free listings, account routes, cookies, existing install experience and C2C moderation. No new PWA or WebView storefront. Add the following incrementally.

| Proposed path | Responsibility |
| --- | --- |
| lib/commerce | Shops, memberships, branded catalogues, variants, stock, orders and fulfilment |
| app/api/v1 | Versioned JSON adapters for mobile and future integrations |
| contracts/commerce | OpenAPI, template schemas and shared example responses |
| mobile/android | Kotlin and Jetpack Compose shopper and merchant application modules, shared API client and UI primitives |
| mobile/ios | SwiftUI shopper target with the same contracts and template fixtures |
| tools/native-builder | Validate approved snapshots, plan releases and generate platform inputs |
| docs | Store release checklist and tenant isolation tests |

Separate native renderers cost more to maintain. Share the API, design tokens, content structure and acceptance fixtures. Keep native navigation, accessibility and platform SDK integrations. Exclude mobile workspaces and generated files from the root Docker context before adding native builds. Never place signing material in the checkout.

## Shop and app identity

- shops.id is permanent. shop_domains maps each unique verified host to one shop. Reserve existing infrastructure hosts including vpn before enabling wildcard DNS and TLS. Accept host information only from the trusted ingress, reject unknown hosts and prevent removed domains silently pointing old clients at a different shop.
- shop_memberships binds users to shop roles. The same membership service protects /manage and the universal Android merchant app. Store owners can edit drafts. Only authorized release operators can trigger signing. Shopper builds include no management screens.
- app_identities binds shop, platform, channel, publisher account, immutable package or bundle ID and signing profile reference. Allocate once, enforce global uniqueness and never derive updates from a mutable slug. Example production package online.zaysine.shops.xyz. Preview adds .preview. Keep separate version counters and credentials per identity.
- brand_revisions stores immutable, approved input snapshots and asset digests. app_releases records identity, revision, source commit, engine version, build number, toolchain, status, actor, hashes and private artifact references. Store secrets separately. A verified domain change updates deep links while the permanent shop ID stays the same.

## Builder and template contract

The platform console offers Stores → XYZ → Mobile app → Brand → Layout → Preview → Approve → Build → Downloads. Show a change summary, previous release and rebuild reason. Start with one logo upload. Produce separate in-app and launcher renditions, validate cropping on masked icons and let the owner keep the existing launcher icon. Decode and re-encode bounded raster images in isolation. Resolve tenant-owned assets by digest. Never accept arbitrary URLs, source files, Gradle snippets or scripts.

| Change | Delivery |
| --- | --- |
| Display name on launcher, icon, launch artwork, associated domain, native permissions, new renderer or SDK | Rebuild |
| In-app logo, palette, home layout supported by installed engine, banners and collections | Publish approved revision |
| Stock, price, orders and availability | Live API |
| New package or incompatible signing identity | Stop and review as a separate app |

Ship a bundled default theme. Fetch configuration from a fixed platform API using the permanent shop ID. Validate schema, shop, revision and compatibility before caching. Keep last known good configuration. Older clients receive their latest supported layout even after a new layout launches. Roll back by promoting a previous compatible revision. Never cache checkout totals as authoritative.

Build 10–20 layouts from native blocks. Boutique v1 uses hero, category rail, collection carousel and product grid. Catalog v1 uses search, category tiles and dense product rows. Each registry entry defines allowed slots, maximum items, schema version, required capabilities and fallback. Allow typed product or collection destinations only. Keep checkout, authentication, payment and order history outside template control. Require preview tests for Burmese wrapping, large fonts, contrast, empty data and slow networks on both platforms.

## Commerce and isolation

Use a stable API origin independent of the shop FQDN. Bind each native client to one public shop ID. A client ID or hostname is public information and grants no privileges. Scope issued sessions to the authorized shop and audience, validate each resource server-side and use tenant keys on database relationships, caches, uploaded assets, push registrations and jobs. Keep web cookies host-only. Use short-lived mobile access tokens and rotating revocable refresh tokens in platform secure storage. Do not forward root web cookies into native clients.

1. GET /api/v1/shops/{id}/bootstrap returns a compatible config and capabilities. GET /api/v1/shops/{id}/products returns only that shop's published products. Resolve external links only for the bound shop. Serve Android App Links and iOS association files per verified domain.
2. Keep commercial products separate from existing individual listings. Extend lib/marketplace.ts through a unified discovery projection with explicit item type and source ID. Only approved mall-visible products participate. Preserve C2C actions. Link mall cards to the original product and inventory.
3. POST /api/v1/checkout accepts product variant IDs, quantities and an idempotency key. Resolve sellers from stored variants. Reprice and reserve stock transactionally. A mall checkout groups lines into seller orders with separate delivery, payment status and merchant visibility. Start with one seller per payment. Show separate confirmations for mixed carts. Release expired reservations and deduplicate callbacks.
4. Save order origin separately from shop ownership. Support web, native, mall and manual orders first. Later Messenger and TikTok adapters use the same commands with deduplicated external event IDs. No separate social inventory.
5. The merchant app lists only authorized shops. Switching shops clears active views and scopes local caches. Fulfilment commands require membership, permission, order ownership and valid state changes.

## Release pipeline

Use a dedicated build queue and isolated ephemeral runners. Keep compilation and signing off the Coolify web and BullMQ media workers. Persist queued → validated → compiled → tested → signed → ready or failed. Store submission is a separate approval. Deduplicate requests by identity, source, toolchain and revision. Reserve increasing build numbers under a database lock. Failed reservations may leave gaps. Never overwrite an artifact.

Android runner generates typed resources, escaped strings, adaptive icons, manifest placeholders and validated Gradle inputs in a clean workspace. Use fixed preview and production variants. Run assemblePreviewRelease and bundleProductionRelease with corresponding configured variants. Test generated APK and bundle-derived APKs, inspect package, version, host, icon, certificate and shop binding. Sign preview APK with a stable preview key. Sign production AAB with the upload key. Google Play signs delivered APKs. Use Play internal testing for production update checks. A direct production APK needs a deliberate compatible signing strategy. Do not assume upload-key APKs can update Play installs.

iOS runner uses macOS, generated asset catalogues, build settings and entitlements. Archive with the merchant's team and provisioning profile. Merchant submits under its own account. Require meaningful merchant-specific experiences before promising distribution. Review [Apple 4.2.6](https://developer.apple.com/app-store/review/guidelines/), [Google Play repetitive content](https://support.google.com/googleplay/android-developer/answer/9899034) and [Android signing](https://developer.android.com/studio/publish/app-signing) at release.

Use short-lived runner access, protected signing environments and expiring authorized downloads. Record provenance and retain audit history. Roll back binary defects with a corrected higher version. Test engine upgrades on two pilot shops before fleet rollout.

## First implementation gates

1. Add tenant registry and two test shops behind a disabled flag. Verify root marketplace regression tests, unknown hosts, cross-shop denial and unchanged existing services.
2. Deliver an Android vertical slice with fixture bootstrap and products, two layouts, two APKs, two validated AABs and an update over the previous preview. Verify package and certificate continuity, offline fallback, deep links and tenant isolation.
3. Connect real catalogue, mall visibility, stock and order management. Race two channels for the last unit and confirm exactly one sale. Verify duplicate checkout returns the original order.
4. Add operator console, protected signing and merchant APK. Pilot XYZ before enabling iOS and expanding templates.

Run `node --test tools/native-builder/plan.test.mjs` for the decision example. Its registry is trusted test input. The planner models one Android identity and a fixed engine. It does not verify domain ownership, validate image bytes, allocate versions, sign or compile.
