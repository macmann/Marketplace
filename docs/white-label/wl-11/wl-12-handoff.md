# WL-12 native merchant handoff

The business command boundary is reusable. The current transport accepts authenticated store browser sessions. WL-12 needs dedicated merchant credential issuance, scope and audience checks, expiry, rotation, store selection and revocation tests before connecting a native client. Do not pass customer bearer credentials, transfer storefront cookies or relax Origin checks.

1. Resolve an active merchant and store and use the same service-side membership and capability checks. Refresh context when switching stores. Drop old screen state and isolate any encrypted local storage by principal and tenant.
2. Map dashboard, search, cart entry, contacts, receipts, returns, expenses, closing and reports to [business commands](api.md). Use the existing orders merchant operations for inbox, evidence, later payment and fulfilment, and the catalogue management service for products and inventory. Keep expected revisions and operation IDs.
3. Generate Kotlin request models from the v1 command schemas. The business result envelope currently permits heterogeneous objects and arrays. Add action-specific response DTOs and compatibility fixtures before native rollout. Preserve integer MMK and aggregate strings.
4. Save an operation ID before submitting. Resolve uncertain outcomes before presenting a new sale. A disconnected draft may become stale. Future offline commitment needs explicit stock allocation, conflict resolution and reconciliation design.

Native merchant screens and merchant token issuance are outside WL-11. The Android workflow tests the existing customer application.
