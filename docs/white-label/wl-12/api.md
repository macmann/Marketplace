# Mobile API v1

The contract is [OpenAPI](../../../contracts/commerce/openapi.json). Run npm run mobile:generate then npm run mobile:contracts. scripts/merchant-models.ts generates merchant Contracts.kt. Sealed command shapes are validated on the server. Native DTOs use JSON elements for some nested and evolving payloads.

Use /api/v1/auth/login, refresh, me, logout and logout-all under the same auth prefix. GET /api/v1/merchant/stores returns authorized store choices. POST /api/v1/merchant/command needs Authorization Bearer, X-Application-Id, X-Native-Build, X-Merchant-Account, X-Merchant-Store, X-Merchant-Service, Idempotency-Key (UUID) and bounded Content-Length. Do not send cookies, Origin or guest credentials. The account must match the token. Never infer authorization from package or headers alone.

| Service | Request |
| --- | --- |
| business | JSON action such as context, sale, report or recover |
| estimate | Same sale or order payload validated without committing |
| products, movements, preview | list, history or card |
| catalogue | WL-08 commands including save and adjust |
| orders | inbox, inspect, proof, change, settings, configure or alerts |
| imports | WL-08.1 job commands and history |
| store | read, settings or member |
| attachment, upload | Raw supported media with MIME type. Optional X-Square for catalogue photos |

Example request body for recovery is `{"action":"recover","operation":"<original UUID>"}`. Read data on success or error.code on failure. Re-read state on contention. A 403 must never trigger an automatic switch to another store. Retain the original key on uncertain writes. No change to browser Origin validation.
