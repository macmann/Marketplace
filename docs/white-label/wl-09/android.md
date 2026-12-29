# Android customer engine

LiveShop and Orders share the existing Kotlin customer engine, store identity, Compose theme and session vault across Boutique, Catalog, Luxe and Market. Cards load current variants. Product details support option selection, cart and direct purchase. Cart quantities, totals, checkout, pickup, transfer instructions, QR, picker upload, cancellation and order history use the same server as the website.

The app holds guest credentials and pending checkout keys separately from refresh tokens in Android Keystore-backed files under noBackupFilesDir. The credential scope includes app, store and origin. Compatible upgrades keep the same scope. The order form lives in memory. An outstanding submission is recovered by key. Unsubmitted fields may need re-entry. No order is placed offline. Images are read from content URIs with a byte limit. The picker returns to the order screen. Merchant branding remains server-configured.

The gallery uses Robolectric API 35 native rendering with a live disposable cart. The test inputs CATALOGUE_RENDER_APP, CATALOGUE_RENDER_STORE, ORDER_RENDER_PRODUCT and ORDER_RENDER_VARIANT identify development fixtures at localhost port 3030. The installed emulator check is recorded separately in validation. Debug APKs expect their configured development API and matching identities. They are unsuitable for production distribution.


Catalogue reads and order requests can retry one failed socket after 200 ms. The latter reuse the serialized body, credential and receipt UUID. TLS failures and interrupted operations propagate. The retry helper does not wrap sign-in or token rotation. The local development client closes loopback connections to avoid stale sockets across adb reverse. RepositoryTest.lostOrderResponseReusesReceipt disconnects after receiving a complete order request and checks the second request body and headers.
