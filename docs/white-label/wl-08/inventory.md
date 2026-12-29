# Inventory consistency

Simple products use available, sold or preorder. A tracked option must also have positive available units. Changing a label to available cannot refill an empty option.

The command transaction locks the tenant and the affected variant, checks membership and current balances, and commits the balance, movement, revision, event and replay receipt together. A failed operation rolls back. The same merchant, store and UUID command key replay the prior response. Changing the payload under that key is rejected. New keys represent new operations. Uploads have separate object identities.

| Movement | On hand | Reserved |
|---|---|---|
| Initial, receive, return, upward correction | Increases | Unchanged |
| Sale, damage, downward correction | Decreases within free quantity | Unchanged |
| Reserve | Unchanged | Increases for 15 minutes |
| Release | Unchanged | Removes full hold |
| Confirm | Decreases once | Removes full hold |

Available equals on hand minus unexpired open holds. Expiry is evaluated by the database view without a scheduled job. Closing requires the same variant, full quantity, an unexpired hold and no previous close. A hold is an integration point for future checkout. No payment or order is created. History exposes the last 50 movements per variant to authorized staff.

In the disposable race test, 12 copies of one receipt applied once and 20 of 25 concurrent sales against 20 units committed. The other five could not oversell. The benchmark separately verified an exact increase of 100 units. Serializing writes within a store increases latency for busy stores. Reassess lock scope before order traffic.
