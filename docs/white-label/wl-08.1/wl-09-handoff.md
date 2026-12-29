# WL-09 · Orders and checkout

Use the published WL-08 product and variant UUIDs as the only saleable identities. Recheck store eligibility, channels, current price, selected option, reserved units and free stock on the server. An import ID, generated description, bot message or cached suggestion grants no purchase authority.

Reserve through the existing ledger, then confirm or release using the reservation ID and stable operation keys. Capture immutable price, option and seller snapshots at order creation. Job deletion and expiry must leave order history untouched. Exercise conflicting corrections, expired holds, sold-out transitions, duplicate payment events and high-contention store writes before enabling checkout. Order notifications require their own bot consent and delivery policy.
