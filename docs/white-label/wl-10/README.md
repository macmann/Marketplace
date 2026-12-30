# WL-10 · ZaySine marketplace

This is an additional sales channel for WL-08 products and WL-09 orders. A shop owns its prices, stock, receipts, fulfilment and payment instructions. Customers pay shops individually. There is no gateway, commission, platform settlement, pooled refund, paid placement or logistics integration.

- [Customer and shop screenshots](gallery.md)
- [Service contract and recovery](checkout.md)
- [Discovery and privacy](discovery.md)
- [Validation and measurements](validation.md)
- [Deployment prerequisites](../production-setup.md)

## Shopping

Use **Shop** for commercial products and **Shops** for participating sellers. Use **Buy & sell** for individual listings and **Giveaways** for free items. The latter two retain their existing contact and save flows. Saved items link back to individual listing favourites. The central basket never imports the basket on a dedicated domain or in a branded app.

Choose an option and quantity. **Buy now** checks out just that line. In the central cart, select one or several shops. Choose delivery or pickup and an eligible payment method for each. Fill in the shared contact fields and a delivery address when needed. Pickup shops receive no delivery address. Review charges and terms before confirming.

Read each order reference separately. Transfer only to the destination on that order. Upload payment evidence from **Order details**. The shop must verify receipt of funds. Use **My orders** to reopen a checkout or request a cancellation. A guest needs the original browser and host cookie. Guest orders stay with that identity after login. Sign out on the original device to reopen them. A phone number cannot recover a receipt.

If a confirmation is interrupted, check **Recover receipt** or **My orders** before placing more orders. Retry an incomplete checkout to continue the same choices. Use the cart to correct a stale quote or unavailable item. A completed shop order remains valid even when another shop cannot accept its items.

## Selling and administration

1. An active owner opts in under **Store channels** on the dedicated merchant site. An administrator reviews participation at /admin/market. Consent and approval are independent.
2. Select a current enabled category, publish a complete product with processed media and explicitly select its marketplace channel. Assisted imports still require review and publication. Configure actual delivery methods and payments in order settings before selling.
3. Filter the existing merchant orders inbox by **Marketplace**. Use normal evidence review, fulfilment, cancellation, refund and stock workflows. Notification subscriptions remain per shop and actor. A shop sees only its child order.
4. To withdraw, remove product channel selection or shop consent. An administrator can remove approval. Other channels keep their own settings. Honour outstanding orders.
5. Administrators may hide or order homepage sections. Popular products are sorted by saves from signed-in accounts. Recent views are private. The directory uses participation dates or alphabetical order. No verification badges, reviews or sales totals are inferred.

## Boundaries

The consumer experience ships on the central web host. Branded apps retain direct ordering. No central Android app, central merchant payment, public APK download, AI search or cross-shop recommendation inside branded channels is introduced. Shop profiles link to dedicated sites. The app build registry is not a public app directory. Private development builds are never linked.
