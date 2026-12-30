# Telegram

Use More and Telegram to check connection state, pair or disconnect and configure alert types and language. Delivery stays in the existing notification outbox. Pairing credentials and bot secrets never belong in the APK. Ingestion and order alerts have separate server flags.

A link must match https://<shop>.zaysine.online/manage/orders/<UUID>. Reject credentials, ports, query strings, fragments and unrelated domains. Resolve the host against freshly authorized memberships after login. Open only with fulfilment access. The order service verifies ownership. Access to a link grants no authority.

The automated checks used local simulated delivery and URI parsing. Actual Telegram launches and verified Android association require operator setup. Never register the debug certificate on production.
