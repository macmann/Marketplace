# Share demonstration

1. A compatible source sends ACTION_SEND or ACTION_SEND_MULTIPLE to ZaySine Merchant with read permission, EXTRA_STREAM or ClipData and optional EXTRA_TEXT. Accept only content URIs. Preserve first-seen order and drop duplicate URIs.
2. Copy to private no-backup storage. Check decoded image bounds or video metadata and reject missing grants, oversized files and unsupported types. The receiver limits a selection to 12 items, 24 MiB each, 40 megapixels or 90 seconds of MP4. Server limits apply independently.
3. Sign in if necessary. Select a store, review the [caption and cover](images/share.webp), remove or reorder media and approve analysis. A social reference stays in the caption. Attach the original media when prompted. The app never downloads a private social URL.
4. Choose manual entry or prepare a draft. [Review suggestions](images/ai.webp) or [clarify](images/clarify.webp) before publication. Cancel and clear to remove staged files.

A digest suppresses immediate redelivery in the running desk. Saved activity state skips launch replay. The backend deduplicates job submission and draft slots. Startup expires old copies after a day. Before store assignment the incoming reference is memory-only. After process loss or expired access, reshare the original if necessary. File copies are sandboxed, separate from encrypted editor JSON.

MerchantTest sends Android Intent objects through the receiver helpers and a shadow content provider. GalleryTest renders a local sample. The hosted smoke uses a text intent. Real Sharesheet chooser behavior, vendor URI providers and installed video capture remain unverified.
