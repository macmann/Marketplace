# WL-11 · POS Lite

Ready to start design and implementation against the shared ledger. Add the trusted POS source at the authenticated merchant boundary. Require an active tenant membership and an explicit cashier permission. Validate product ownership, sellable quantity, price overrides and cash collection on the server. Keep counter sales separate from customer guest carts and marketplace plans.

Reuse WL-09 receipts, stock movements, immutable source, outbox consent and return semantics. Give each terminal operation a durable store-scoped key and payload digest. Test concurrent last-unit competition with web, Android and market, duplicate submissions, interrupted receipts, refunds and tenant switching. Decide whether disconnected operation is permitted before supporting offline sales. Extend the existing source filter, report and CSV together. POS Lite remains a future label today.
