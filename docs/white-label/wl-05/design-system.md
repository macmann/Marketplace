# Design and accessibility

The Material 3 scheme provides base surface, elevated surface, text, outline, error, disabled and selection roles. Design supplies safe colors for samples and layout defaults. The live path uses validated six-digit brand colors or the bundled app palette. Primary controls and prices use a corrected accent. A light primary on light backgrounds is blended toward black and a dark primary in dark mode toward white. The hero retains the raw brand with black or white foreground based on relative luminance. Secondary panels are toned down in dark mode. Original amounts have a strike-through. Option chips show selection semantics. The theme follows the device, with explicit appearance controls for samples.

| Design | Margin / gap / radius in dp | Image width / height | Typical columns | Heading |
| --- | --- | --- | --- | --- |
| Boutique | 18 / 14 / 4 | 0.78 | 2 | 26 sp serif |
| Catalog | 16 / 12 / 12 | 1 | 2 or list | 21 sp bold |
| Luxe | 24 / 20 / 0 | 0.86 | 2 | 29 sp serif |
| Market | 12 / 8 / 16 | 1 | 3 | 20 sp bold |

The editorial display is 32 sp with a 48 sp line box. Product names use 18 or 15 sp with 25 sp line height. Prices use 14 sp with 24 sp line height. Material styles handle supporting text, previous amounts, navigation and buttons. The screen width and font scale determine column count. Narrow views can collapse to one. The shell handles system bars, the IME and Android back. Text wraps, and option rows scroll. Search has no network dependency. Galleries use user-controlled paging with no autoplay. Native controls use platform animations. No independent success or warning palette, custom motion scale or large token library for unused future controls was added.

Photos are bundled, at most 720 by 840 pixels. A half-resolution sample is requested for thumbnails. Background decoding uses a 16 MiB bitmap LRU shared across views, with APK resources as the persistent source. The cache bound excludes in-flight bitmaps, visible compositions and framework overhead. Missing media gets a neutral information icon. Sections and result rows are lazy. Local filtering and grouping intentionally run on small bounded fixtures. Larger commercial sources need paging and measurement on affordable devices.

## Review and refinement

The first Boutique cover cropped the model's face. Top alignment keeps the silhouette and face visible. The first Catalog and Market banners inherited the image height and crowded out merchandise. Text-driven banners with a separate photo layer now leave space for the first offers. Balanced Market departments use three columns on a regular phone. Category covers use a different shot where available. Font-scaled Boutique tiles have more room for their labels. The gallery now warms fixture thumbnails before composition and waits for pending images before capture. The live empty variants intentionally share the same unavailable-commerce copy. The strongest visual differentiation is in the populated views.
