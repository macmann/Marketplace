# Privacy and retention

Order references are display identifiers. Every order query, image request and inbox filter checks the store and principal. A guest credential grants that guest's store history. It is not a shareable tracking link. Guest orders never attach to an account by phone number. Only server-verified roles may change destinations or record money. A fulfilment user cannot view payment evidence. Keep private operational text in Internal note.

Image bytes live in PostgreSQL order_images rather than public media. Evidence reads require a separate authorized POST. Never log request bodies, authorization, cookies, base64, payment references or screenshots. Require TLS, encrypted database volumes, protected backups and restricted operators. The edge must replace forwarded addresses used by rate limits.

The development implementation retains snapshots, activity, replay receipts, revocations and evidence until an authorized retention operation. There is no automatic production deletion policy. Before activation approve a local accounting and dispute schedule. Preserve unresolved payment, litigation and refund records. Purge expired private blobs separately from immutable activity, including backup rotation. Review unreferenced QR uploads and stale baskets on a regular schedule. A 90-day browser cookie expiry does not erase stored rows. Do not remove revocations while a credential could still authorize retained history. Object storage migration and legal retention review remain production work.

