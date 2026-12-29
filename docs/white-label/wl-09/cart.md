# Basket ownership

One basket per store and customer or anonymous credential. Browser guest credentials contain 32 random bytes, are host-only, HttpOnly and SameSite=Lax, and renew for 90 days. Secure deployments use the __Host- prefix. Native credentials live in the app vault. The server stores a digest. Loss of a guest credential means loss of access. The web revoke action invalidates the whole guest principal including prior orders.

The first authenticated cart read combines equivalent variants and deletes the merged guest basket. An over-limit merge leaves the guest basket separate. Limits are 40 lines and 99 per variant. No guest order follows the cart. Names and phone numbers never confer ownership. A saved address requires an explicit signed-in choice and can be removed.

Cart changes do not reserve stock. Live reads mark unavailable lines and reprice from the current product or option. The stored addition price is informational. Buy Now uses one selected variant and preserves the basket. Reorder copies identities and quantities for another review.

