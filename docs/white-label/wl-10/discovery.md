# Discovery, privacy and analytics

## Read boundary

| URL | Purpose |
|---|---|
| / | Configurable commercial sections alongside the existing local listing and giveaway experience |
| /shop | Product discovery with query-string state |
| /shop/{product UUID} | Live options, current prices, gallery, seller and recommendations |
| /shops and /shops/{slug} | Merchant directory and shop-scoped discovery |
| /shop/saved | Saved products and shops, recent views and link to individual favourites |
| /shop/cart and /shop/orders | Scoped basket, confirmation, history and child actions |
| /admin/market | Administrator participation controls, homepage order and 30-day order counts |

The common catalogue audience predicate requires published, approved records, an enabled product channel, enabled category, tenant-owned primary media, active verified primary domain, active store, active eligible owner, marketplace approval and opt-in. Media checks repeat that policy. Publication requires processed assets. There is no marketplace collection-cover bypass. Saved, recent and recommended items are fetched again through the same filter. An unavailable saved ID can be removed without returning its former private content. Dynamic responses have no persistent discovery cache. Existing pages are refreshed on the next request. Previously viewed pixels cannot be recalled.

Products with no sellable option can appear sold out. Available price ranges use only live enabled variants. Explicit ranges test an actual sellable variant. A discounted range is shown only when the original exceeds its upper end. Relevance prioritizes full names and prefixes before publication order. Filters include q, category, shop, region, method, stock, min, max, offers, collection and sort. Sort values include new, recent, low, high and popular. Shops also accept type and alpha ordering. Results use 20 rows plus a lookahead. Region filtering appears only when a public location resolves.

PostgreSQL normalizes Unicode and Burmese numerals. Up to ten terms match names, translations, tags, structured attributes, option labels, seller and category text. Brands can be supplied as product attributes. Numeric tokens can match an available price. Punctuation separates words. Suggestions use eligible shop and category names. No raw search history is persisted by the marketplace service. There is no fuzzy spelling correction.

Ordinary searches page IDs before reading balances. Global price and availability filters aggregate variants. For any potentially open hold they read shop_balance in the same statement. Checkout always revalidates in WL-09. Trigram expression indexes are maintained with product and option edits. There is no secondary inventory or asynchronous visibility watermark. Future semantic retrieval must return candidate IDs only, pass them through the current eligibility and filter boundary and compute current prices before rendering. Purge any future external index on moderation, withdrawal, channel, owner, category and domain changes.

## Personal data and operations

Saved records use the principal, target ID, kind and timestamp. The signed-in browser can recover guest saves and migrate them on a marketplace request. Recent views are bounded to 12 per principal and can be cleared. The saved screen displays the latest 100 per kind. Other customer orders remain unreachable by ID alone. Only public profile fields are used on seller pages. Do not copy private build artifacts, payment instructions or evidence into search, page metadata, metrics or logs.

Search and view counts feed the existing daily event totals. market_daily aggregates marketplace orders and face values by day, seller, state and payment status. These amounts include unpaid or cancelled orders when those groups are included. They are not settlement or revenue. The administrator screen displays order counts for the last 30 days. Merchant activity remains in the existing store inbox. Restrict SQL reporting access to authorized operators.

Before launch define retention and deletion for guest principal records, abandoned checkout plans, private evidence, audit history and backups. Losing the guest cookie loses browser access. The database does not automatically purge abandoned parents or saved IDs when the cookie expires.
