# Order actions

| Actor | Allowed work |
|---|---|
| Customer | Own orders only. Pending cancellation when allowed, cancellation request before fulfilment, transfer evidence and reorder |
| Owner | All store operations including payment destinations, delivery options and policy |
| Manager | Inbox, acceptance, rejection, payment review, refund recording and fulfilment |
| Fulfilment | Inbox, notes and shipment or pickup progress. No verification or evidence access |
| Staff and viewer | No order management |

Pending moves to confirmed, rejected, cancelled or expired. Confirmed can complete only after payment and delivery or collection. A previously completed order can return. Only managers and owners can record returns. A paid cancellation, rejection or return requires refund reconciliation. Unpaid delivered orders remain confirmed until collection is recorded.

Submitted evidence and verified payments suspend expiry. Rejection of evidence starts another payment window. Unpaid pending orders and confirmed unpaid transfers are eligible for worker expiry. Confirming a cash order clears its pending deadline. Every mutation checks the displayed revision. A stale command must reload. Repeating a receipt cannot append another event. Only the internal note action is private. Treat all other reasons and tracking information as customer-visible.

