# Architecture

Base WL-11 at 2ffed6e4762b65d9fc9f7b621cb1b0dc09247459 already has commercial stock, merchant orders, financial operations and mobile identity. The browser business endpoint requires a browser session. A separate mobile adapter authenticates each native request and invokes the same domain services. Schema migrations through 033 suffice. No schema change or second merchant ledger is needed.

In mobile/android the merchant module owns its manifest, branding and development ID. The app module retains XYZ, ABC and generated customer builds. Both use shared/secure/Vault.kt. Each package has its own UID and Keystore namespace. Customer storefront themes cannot override the merchant workspace.

MainActivity hosts Material 3 Compose. Desk owns navigation, active account, capabilities, generation and editor state. Transport serializes credential changes and uses OkHttp with redirects and automatic network retries disabled. Business data loads on demand. Switching clears previous views and ignores a late response from an earlier generation. Incoming.kt handles untrusted content. Catalogue, Operations, Setup and Sales render the domain screens. The server remains the final authority on prices, roles, stock and state.
