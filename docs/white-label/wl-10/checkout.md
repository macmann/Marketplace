# Checkout contract and recovery

## Ownership and transport

The Next.js proxy limits /shop, /shops and /api/market to marketplace hosts. POST /api/market additionally checks the classified Host and exact Origin. Use JSON with a fresh UUID in key and an action. Responses contain data or a sanitized error. Responses and media are private and marked no-store. Only applications using the WL-09 endpoint can exercise its separate app identity checks. Client-supplied merchant permissions, prices and payment destinations cannot authorize orders.

The principal is market:u followed by the authenticated user ID, or market:g followed by a digest of a random host-only 32-byte browser secret. The cookie uses HttpOnly, SameSite=Lax and Secure outside local testing. Its rolling lifetime is 90 days. The browser stores only an outstanding parent operation UUID for recovery. The server requires the matching principal. Market guest baskets merge only into the authenticated market namespace on cart reads, using the existing 40-line and 99-unit limits per store. A deferred merge remains separate.

| Action | Input and effect |
|---|---|
| mark | kind product, store or recent and UUID target. Set remove to true for deletion. |
| clearRecent | Delete this identity's recently viewed IDs. |
| cart | Return live groups or pass buy with product, variant and quantity. |
| add, set | Product and variant UUIDs and integer quantity. Zero removes a line using the existing group store ID. |
| clear | Remove the caller's store group, including an unavailable shop. |
| quote | Shared customer and one to twenty groups with store, delivery and payment. Include buy for direct purchase. |
| submit | Repeat the quote input with each returned quote digest in its group, consent true and a stable parent operation key. |
| recover, resume | Supply the original operation key. Recover is read-only. Resume attempts only missing children. |
| history | Page of parent receipts for this principal, 20 plus a lookahead row. |
| detail, qr | Marketplace order ID. QR is read from the authorized snapshot. |
| change | Order ID, current revision and customer operation from the detail response. For submitEvidence include a base64 image. |

Example request for a quote, with placeholder IDs to replace from a cart response.

```json
{
  "action": "quote",
  "key": "4b66cb17-555d-4c54-89d1-080ea5e061dc",
  "customer": {
    "name": "Demo Customer",
    "phone": "09123456789",
    "region": "Yangon",
    "town": "Hlaing",
    "address": "Test street",
    "notes": ""
  },
  "groups": [
    {"store": "76338e5e-0485-4416-a434-e60552b31b4e", "delivery": "d0", "payment": "p0"}
  ]
}
```

## Consistency

The service joins stored lines to eligible products and calls groupBaskets on trusted rows. Direct purchases derive the store from the product and variant. WL-09 validates the live basket, inventory, customer, compatible methods, delivery zones, fees and configuration revision. The reviewed quote binds the channel, purchase mode, principal and snapshot. Public method labels and cart options omit payment account details.

All groups must pass a fresh quote before a new market_checkouts row is inserted. An invalid preflight creates no orders. The unique principal/operation pair binds a normalized payload digest, an ordered plan and separate server-generated child operation UUIDs. The plan holds customer information needed to retry. An existing key with a different payload is rejected.

Each child uses the WL-09 service under a store lock, writes source market and group_id on insertion, and commits the snapshot, inventory, order activity, receipt, subscribed alert events and cart change together. A partial unique index prevents two marketplace children for one shop in a parent. The immutable group ID on shop_orders is the durable success mapping. market_attempts holds sanitized error codes. A committed child takes precedence over a stale error. The parent status describes order creation. Child payment, order and fulfilment states remain independent.

There is no distributed rollback. A crash before any child leaves a pending parent. A crash after a commit leaves that receipt visible. Resume reuses the saved commands and checks fresh quotes. If the operation never reached the durable preflight boundary, recovery returns missing. Recheck the cart before starting another operation. No unattended background retry places purchases on the buyer's behalf.
