# WL-08.1 · Assisted creation handoff

Route all reviewed imports through the same catalogue command service. Keep the existing product as the only saleable record.

1. Authenticate the merchant and resolve the current store before accepting a share, social caption or gallery item. Verify content rights, enforce fetch allowlists and reject private network destinations before future remote downloads.
2. Extend the existing source object (type import, caption and reference) with a tenant-scoped import job reference. Add a unique store and source fingerprint, a stable command UUID, processing state, failure reason, private original media IDs and retention policy. The existing command key handles retries. Semantic duplicate detection is future work.
3. Process uploads through the existing media checks. Keep extracted values, per-field confidence and merchant corrections in restricted job metadata. Map approved suggestions to product attributes, translations and option values. Keep extraction provenance out of the public projection.
4. Recheck membership in the worker and call save with publish false. Open the ordinary editor. The merchant must review name, price, media and channel choices and explicitly publish against the current revision. Never infer stock or consent.
5. Exercise cancellation, repeated shares, stale edits, cross-tenant sources, changed permissions, low confidence and provider outage before release.

Future search consumers can checkpoint shop_events by ID and re-read the current eligible projection. Recheck suspension, category and consent changes independently and invalidate withdrawn products. Treat event snapshots as private. Preserve structured attributes for colour, size, material, brand and style. No provider, embeddings, vector database, bot or AI ingestion is enabled here.
