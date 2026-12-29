# Checkout and recovery

The customer selects a delivery method and compatible payment method. Region, township and address are required for delivery. Pickup requires name and phone. Local numbers, Myanmar digits, common punctuation and the +95 prefix are supported.

The quote contains the server-calculated snapshot and a digest bound to the customer, configuration revision, channel and purchase mode. Confirmation requires consent and a fresh matching calculation. Any changed price or terms require review. No client-supplied amount enters the calculation. MMK uses checked safe integers with no fractional unit or implicit surcharge.

The browser persists an outstanding UUID and Android keeps it in the encrypted vault. A retry under that key returns the stored result only for the same normalized command and attachment. The recover command reads the receipt for the active store and principal. A missing result requires another online review. Check history before starting a new purchase after changing device or account. A fresh key represents a separate purchase.

