# Visual quality matrix

Qualitative engineering review of the [native renders](visual-gallery.md). No user research or native-speaker approval is implied.

| Criterion | Boutique | Catalog | Luxe | Market |
| --- | --- | --- | --- | --- |
| First impression | Fashion cover leads | Headphones and search lead | Quiet photographic feature | Offers visible early |
| Identity | Berry, serif and linen | Blue controls and yellow audio campaign | Warm neutrals and salon typography | Green banner and fresh produce |
| Hierarchy | Cover then collections | Search then comparison | Brand then campaign | Search then departments |
| Photography | Portrait framing improved | Split cover has a warm color transition | Clear hero, pale category thumbnail | Dense crops suit produce |
| Typography | Strong display, restrained prices | Specs readable but compact | Spacious serif, wraps at 320 dp | Short labels help density |
| Consistency | Portrait grids and circles | Square cards and comparison rows | Wide tiles and flat edges | Balanced department rows |
| Navigation | Rail continues offscreen | Direct category grid | Search uses a smaller icon affordance | Large labelled tiles |
| Discovery | New arrivals follow rail | Sort and list switch | More scrolling to first products | Direct price-led scanning |
| Detail | Strong portrait, options lower | Technical summary and colors | Calm hierarchy and volume options | Package choices visible early |
| Burmese | Header readable in render | Mixed model names and MMK | Mixed script wraps naturally in sample | Campaign grows to multiple lines |
| Small screens | First shelf needs scroll | Fewer columns at larger scale | Header wraps on narrow phones | Fewer price cards per row |
| Accessibility | Text on gradient needs varied-photo review | Strong contrast on bold banner | Icon has spoken label | Long names cost vertical space |
| Differentiation | Editorial circle rail | Technical list | Image-led curation | Dense price-first grid |
| Loading and empty | Common shell, editorial mark | Compact stripe motif | More margin, shared empty copy | Compact brand block |
| Demo readiness | Suitable for internal walkthrough | Suitable for internal comparison | Suitable for internal brand review | Suitable for internal discovery demo |

## Acceptance checklist

| Criteria from the brief | Evidence | Assessment |
| --- | --- | --- |
| 1 | Supported SDK packages and passing corrected provisioning run | PASSED |
| 2–6 | Four registered designs, one Android module, negotiated revisions and registry guide | PASSED |
| 7–9 | Common renderer, merchant branding, typography and density differences | PASSED |
| 10–13 | Typed layout rules, template publication, restored sessions and schema 1 fallback | PASSED |
| 14–15 | English and Burmese renders, width and font-scale matrix | PASSED |
| 16–20 | Light and dark, debug isolation, live empty state, local search and detail | PASSED |
| 21–25 | Two verified APKs, Android suite, backend regressions and API contracts | PASSED |
| 26–30 | 54 images, review and refinement, builder guide and extended cumulative UAT | PASSED |
| 31–32 | No checkout, payment implementation or production changes | PASSED |

## Limits

These assessments cover development scope. Commercial product availability is deliberately absent. A gallery page uses an additional crop of a single source photo. A few products share generic group descriptions. Search is local, with category filtering by navigation and ascending price as the optional sort. The two additional sample stores use the chooser instead of dedicated APKs. Live empty screens naturally look more alike. The palette uses existing Material roles for many components. Text contrast over arbitrary future campaign photography requires review. The evidence is a reviewable baseline without an automatic per-pixel comparison gate. Physical performance, TalkBack, Burmese editorial review, release binary isolation and external distribution remain unverified. See [validation](validation.md).
