# Ledger guarantees

Checkout obtains no inventory while the customer is filling a form. During submission all lines are checked together. Tracked variants in UUID order use the WL-08 reserve and confirm movements inside one transaction. Each confirm consumes the full hold. The 15-minute view expiry cannot release committed units. A transaction failure rolls back both movements, stock, order, receipt and outbox.

The store lock serializes submissions against catalogue corrections and competing channels. A unique order, variant and movement kind prevents duplicate reserve, confirm and return. Cancellation, rejection, expiry and authorized return reverse tracked lines once, including inactive variants. Payment and fulfilment do not deduct again. A simple-availability line has no count guarantee and creates no quantity or automatic sold-out transition.

Abandoned independent WL-08 holds still expire through shop_balance. If an expiry operation fails, the order deadline remains available to the worker. Investigate blocked stock limits before changing balances.

