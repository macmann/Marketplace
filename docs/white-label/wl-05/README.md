# WL-05 · Android shopping templates

[Visual gallery](visual-gallery.md) · [Engine](template-engine.md) · [Design](design-system.md) · [Configuration](configuration.md) · [Build and WL-06 handoff](build.md) · [Validation](validation.md) · [Status](status.md) · [Photo sources](assets.md)

One Android project renders four designs. XYZ Fashion and ABC Electronics remain separate installable debug apps. Both include the same development gallery. Open **Sample stores** from settings or the offline error screen. Choose English or Burmese, light or dark, then a store. Back exits detail, listing and gallery in sequence. These demos run locally. They have no account, purchase or order operations. The two live storefronts still require the local WL-03 fixture service for authentication and configuration. No change was made to the web download flow.

| Design | Sample | Items | Discovery |
| --- | --- | ---: | --- |
| Boutique | XYZ Fashion | 16 | Editorial cover, circular collection rail, two-column portrait cards |
| Catalog | ABC Electronics | 16 | Search, split offer, department grid, comparison list and specifications |
| Luxe | Avela Maison | 12 | Immersive still life, serif typography, wide collection tiles and shade or volume choices |
| Market | Mango Basket | 20 | Compact produce banner, six departments, price-first cards and pack counts |

The captures are Android Compose rendered by Robolectric. Physical review remains [pending for WL-14](../final-uat.md). No merchant data was published to production. Release provisioning, signing, distribution and real merchandise remain outside this phase.
