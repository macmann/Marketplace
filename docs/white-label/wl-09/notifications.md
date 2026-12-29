# Telegram alerts

Pair a private chat using the existing Telegram pairing flow. Each owner or manager explicitly selects their own store, events and language in order settings. Save the checkboxes, then send a test. Clearing all events revokes access. Repeat for each recipient. Import consent alone subscribes nobody. Pairing still depends on the existing bot setup.

New purchases, payment submissions and cancellations enqueue events transactionally. The worker claims due rows using SKIP LOCKED, records an uncertain attempt and leases it for two minutes. Before sending it checks the current link, store, membership, account, chat, subscription and claim. Messages contain the store, event, reference, total and authenticated merchant URL. They omit phone, address, notes and evidence.

Transport failures retry after 30, 60, 120 and 240 seconds. After five attempts inspect failed jobs and order_deliveries. A lost provider response or worker interruption can cause duplicate external messages. A stopped worker can resume leased work. The order remains committed regardless of delivery. Use the inbox as the operational record. Event status and attempt counts appear in settings.

The development fixture simulated a transport failure followed by delivery. Live Telegram was NOT RUN. Production requires a real authorized bot secret, eligible recipients and the order alert switch. Simulation never initiates live bot calls.

