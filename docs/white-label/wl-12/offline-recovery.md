# Connectivity and recovery

While already signed in, continue editing a sale, social order, product, import, expense, customer, return or close when disconnected. Each saved editor is keyed by the server account/store scope and role. Reopen the same editor within 24 hours to restore. A fresh launch requires online authentication and scope resolution. Expired forms are ignored. Private media has a separate cleanup cycle.

Before submitting a coordinated write the app saves its immutable body, destination and operation UUID in the Keystore-backed vault. If persistence fails it does not send. On interruption reopen the store. Check the original operation before retrying. Reuse its key and payload. Successful recovery clears the record. Correct a rejected request only after authoritative validation. Never create a second sale just because a response was lost.

Switching clears visible data. Denials reset access on the next response. Logout removes known roles' editable drafts and media. Pending recovery records survive for the same authorized scope. Do not uninstall or clear storage to resolve a pending transaction. Reconcile with server receipts if the key becomes unavailable. Offline revocation cannot recall information already displayed.
