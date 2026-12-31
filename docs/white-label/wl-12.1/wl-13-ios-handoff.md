# WL-13 · iOS architecture handoff

The WL-03 fixture registry contains an IOS CUSTOMER record for online.zaysine.shops.xyz with UUID 00000003-0000-4000-8000-000000000004. This establishes a server fixture only. Audit the live registry and Apple team before reserving any new bundle ID. No production iOS merchant registration or signing entitlement was established here.

Use a Swift package containing the SwiftUI renderer, typed URLSession transport, configuration validator, asset loader, accessibility defaults and cart state. Per-merchant targets supply approved bundle ID, display name, icons, app UUID, canonical domain, store UUID, templates, languages, API origin and version metadata through build settings and asset catalogs. Keep application UUID and bundle ID distinct. Preserve platform and channel pinning.

Generate Codable models against contracts/commerce/openapi.json. Validate v1 metadata and error codes, ETag and compatibility handling. Support schema 1 and 2, the approved boutique, catalog, luxe and market v1 sections and conservative fallback. Render native components only. Reject incompatible required sections, executable values, hostile asset origins and cross-tenant configuration. Scope caches to installation, environment, store, build and schema.

Prioritize discovery, product details, variants, stock, guest cart, merchant payment instructions, evidence, checkout recovery and customer orders. Use Keychain with device-only protection and independent access groups. Serialize refresh in an actor. Preserve operation identity across launch and rotation. Verify that logout cannot revoke a different application.

A future iOS merchant client needs a separate MERCHANT audience, explicit IOS acceptance in the Android-restricted command adapter and contract tests before writes. Design share-extension staging with expiring app-group files, fresh account authorization, consent and strict universal links. Do not send customer credentials to merchant commands.

On a supported macOS runner pin Xcode, use xcodebuild for simulator unit and UI tests, test Burmese Dynamic Type, VoiceOver, offline restoration and app coexistence. Test Keychain, real shares, associated domains and same-team upgrades on devices. Distribution requires Apple team membership, managed signing or protected certificates, profiles, entitlements, App Store Connect access, privacy disclosures, archive validation and TestFlight review. No iOS code or signing work was performed.
