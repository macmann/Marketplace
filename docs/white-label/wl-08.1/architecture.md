# Architecture and database

The baseline is WL-08 at 289b363. Existing OpenAI moderation handles safety checks. Its credential and model remain independent. Existing merchant sessions, tenant resolution, membership checks, media processing and product validation are reused. The import service can prepare suggestions but cannot issue a publication command.

## Migration 021_product_imports.sql

| Relation | Role |
|---|---|
| import_config | One row for validated settings, sealed credentials, last change and worker heartbeat |
| import_assets | Actor, tenant, private digest and composite foreign key to shop_media |
| product_imports | Restricted source, fingerprint, tenant host, actor, attempts, lease, state, response, corrections, match and expiry |
| import_drafts | Unique job and item slot, stable command UUID, reference to the ordinary shop_products row |
| import_usage | Provider, model, quote, units, estimate and status keyed to actor, store and job |
| telegram_links | Hashed one-time pairing, pending and confirmed chat, consent and one active store per chat |
| telegram_events | Unique update ID, bounded album inbox, delivery state and deferred processing time |
| telegram_replies | Chat and bot message ID associated with a specific private job |

The existing worker polls PostgreSQL every 1.5 seconds while enabled. Row leases and SKIP LOCKED support multiple workers. The source and queue transition share a durable database write. Existing BullMQ tasks continue independently. No new queue service is required.

The draft operation takes the WL-08 authorization lock and an import row lock. It invokes executeIn, the transaction body shared with the ordinary catalogue execute function. That single transaction records a save with publish false, a receipt, product ID, audit event and merchant corrections. Imported options start sold with tracking off. The merchant must inspect sales channels and activate availability. Public reads use existing projections and omit the job, source and usage. Imported drafts cannot use bulk publish to skip review.

Rollback by disabling ingestion and stopping new jobs, then pausing the worker before restoring an earlier build. Keep migration 021, product history, object storage and the encryption key together for recovery. Never drop product data to reverse an import.
