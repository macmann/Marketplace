# Merchant fulfilment

Choose Orders, filter by source, status or date and inspect an order before changing it. The merchant sees its own child order for a marketplace purchase. Review submitted payment evidence in memory. Confirm or decline as permitted. Accept, prepare, dispatch and deliver according to configuration. Record cash and complete the order when appropriate. Server-side transition and payment checks remain authoritative.

scripts/merchant-check.ts places a guest order through the customer mobile API for the reviewed product. It reads the merchant inbox and advances the same order through the native adapter. A subsequent customer read and product report verify the outcome. A separate central checkout verifies marketplace inbox routing. See [order detail](images/detail.webp) and [payment actions](images/payment.webp) for synthesized UI examples.
