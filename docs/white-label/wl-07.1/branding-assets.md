# Artwork architecture

Migration `018_studio_artwork.sql` adds project-scoped original bytes and rendition records with composite foreign keys to Studio assets. New raw bytes are deduplicated by project and digest. Only sanitized imagery is served. Legacy assets stay readable without manufacturing missing originals. Original metadata may be sensitive, so restrict backup and database access.

The commerce decoder checks file content, orientation, a single frame, 5 MiB, 5,000 pixels per side and 16 MP. It strips metadata into an aspect-preserving WebP up to 1,024 pixels. Studio requires at least 24 pixels on the shorter and 64 on the longer normalized side and at most 2,000,000 normalized bytes. The working copy is the edit source. Rendering never overwrites it.

`lib/studio/artwork.ts` rotates first, fits to an inner square, applies 0.5–5× zoom and offsets in inner widths, clips before reserving 0–38% padding and composites on a transparent or solid 768-pixel square. It rejects blank crops. Up to five common colours come from a 48-pixel sample with alpha below 64 ignored and channels quantized to 17-step bins. The colour rule tests white at 4.5:1 and otherwise chooses black. It does not certify contrast over photography.

| Role | WebP side | Consumer and publication |
| --- | ---: | --- |
| logo | 512 | Published store logo, host-scoped web route |
| header | 256 | Mobile logo for the matching current store revision |
| favicon | 64 | Host-scoped PNG tab icon with published logo or monogram fallback |
| launcher | 432 | Native foreground, legacy density images and monochrome resource |
| splash | 512 | Separate native startup artwork |

The design keeps master, transform, role references and exceptions. Generation updates inherited slots together and preserves custom references. A complete source and transform set can be reused. History retains prior identifiers. The public route resolves the active host and current revision and varies by Host with private revalidation. Unknown, stale and root-host tenant paths fail closed. Private demos use scoped share delivery. The build queue freezes launcher and splash bytes and digests. Runtime assets stay outside the native fingerprint. Historical builds never follow mutable draft pointers.

## WL-08 handoff

Reuse the decoder bounds, ownership checks, private source and approved derivative split, digest checks and immutable references. Create merchant-owned media records with explicit draft access, order and cover selection for multiple photos or videos. Use private S3-compatible objects and separate approved publication paths. Queue idempotent image processing and isolated video validation and thumbnail generation. Keep natural aspect ratios and separate product transforms from the square logo renderer. Keep an audit trail for future AI suggestions with operator confirmation.

For quick English and Burmese entry require a name, selling price and at least one actual photo or video before publication. Allow optional purchase cost and automatic internal SKU where appropriate. No barcode requirement, scanning or printing. Share availability, quantity or variant stock across channels. Require explicit central marketplace opt-in. Future inputs can include Facebook or TikTok captions, photos, video, Telegram multimedia and Android Share. No catalogue, extraction, video processing or inventory workflow ships here.
