# WL-08 · Commercial catalogue and inventory

This branch builds on WL-07.1 at b0745fc, including migration 018_studio_artwork.sql. The existing tenant resolver, store memberships, mobile identity, media storage and Compose engine provide the boundaries for the new catalogue. A commercial SKU has a lifecycle and a stock ledger that the individual listing and giveaway flows do not need. Those flows retain their own tables and routes.

Start with the [merchant guide](merchant-guide.md) and [visual gallery](visual-gallery.md). The [status](status.md) records acceptance coverage and remaining work.

| Implementation | Verification and next steps |
|---|---|
| [Architecture](architecture.md) · [Products](catalogue.md) · [Stock](inventory.md) | [Checks](validation.md) · [Measurements](performance.md) |
| [Media](media.md) · [API](api.md) · [Android](android.md) | [Production setup](../production-setup.md) · [UAT](../final-uat.md) · [WL-08.1](wl-08-1-handoff.md) |

The catalogue defaults off. No migration publishes a product, starts central discovery or changes an existing listing. Checkout and orders remain WL-09.
