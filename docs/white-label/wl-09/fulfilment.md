# Delivery and pickup

Owners can name methods for local delivery, nationwide service, pickup or a custom service. Blank location lists are unrestricted. Enter exact region and township names separated by commas. Rates use a JSON object such as `{"Hlaing":2000}`. Other towns use the flat fee. A positive free threshold waives the fee when the merchandise subtotal reaches it. Enter pickup location, timing and instructions in the customer instructions field. The payment method list can target delivery IDs. COD excludes pickup and cash on pickup excludes delivery.

The current implementation requires a calculated price. Do not offer a delivery method with an unconfirmed charge. An accepted total cannot be increased. A changed destination or fee requires cancellation and new customer approval on a replacement order.

Delivery proceeds from preparing to dispatched to delivered or failed. Enter tracking in the dispatch note. A failed delivery may be prepared for retry, returned or cancelled. Pickup proceeds from preparing to ready to collected. Print the packing slip from merchant details. It omits the private timeline and is not a tax invoice.

