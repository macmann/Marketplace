# Architecture and authority

The tenant homepage mounts the public catalogue. Separate product and management routes use the same host resolution. The browser and Android call the versioned route in app/api/v1/catalogue. Its handler delegates to lib/catalogue. The read service selects a channel, the command service validates mutations and the inventory service runs inside the same transaction. The public projection omits cost, SKU, source captions, ledger, draft data and exact balances.

## PostgreSQL changes

Migration 019_catalogue.sql adds the following relationships.

- A store owns shop_products, shop_collections and shop_media. Each product has a per-store unique slug, status, approval, optional existing category, JSONB details and ordered media and collection UUID arrays. The service validates every array member in the tenant. A collection cover has a composite store and media foreign key.
- Each shop_variant row in shop_variants belongs to a product through a composite store and product key. Active rows provide ordered options. shop_movements retains actor and quantity history. shop_balance derives active holds and available units.
- shop_commands stores replay receipts. shop_events captures command history for future consumers. Store and time indexes support browsing, GIN indexes cover name trigrams and array references, and partial indexes cover active options and expiring holds.

Migration 020_catalogue_channels.sql adds catalogue_web, catalogue_app, catalogue_opt_in and catalogue_revision to stores and an owner media index. Both dedicated switches default on behind the global gate. Consent starts null.

## Request boundaries

A merchant needs a host session and an active OWNER or MANAGER membership verified by authorizeStore. Only an owner can set store channel consent. Writes require the tenant Origin and recheck store authority in the transaction. Platform administration alone grants no catalogue editing right. Mobile reads resolve the registered application and build on the configured mobile origin. The application UUID is a public routing identifier. It cannot grant merchant authority. A dedicated client checks the returned store before rendering.

Private and public responses use private, no-store. Preserve the trusted proxy boundary for host, protocol, request size and address headers. The JSON command limit is 256,000 bytes. Read and write rate limits are 1,200 and 90 requests per minute respectively, keyed by actor or address and operation class.
