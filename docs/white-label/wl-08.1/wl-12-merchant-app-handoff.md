# WL-12 · Merchant Android sharing

The future merchant share receiver should accept bounded text, image and video content URIs. Obtain only the required Android grants, show the selected store and processing disclosure, then upload through the [import API](api.md). Handle unavailable social links by asking for direct media. Avoid placing private text in URLs, analytics or notification previews.

Web authentication remains cookie and exact-origin based. Introduce a verified native merchant credential adapter with its own audience, scopes, session rotation and store selection. Resolve the current server-side actor and Store and invoke asset, history and command. Do not repurpose the customer bearer or accept raw tenant overrides.

Persist pending identifiers per account and store. Resume through history after process death. Reuse submit fingerprints and draft slots, check revision conflicts and route the merchant through explicit review. Never auto-publish from an Android share intent. Native receiver, secure local storage, deep-link testing and device UAT are deferred to WL-12.
