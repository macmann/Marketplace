# Authenticated import API

The [OpenAPI document](../../../contracts/commerce/openapi.json) describes /api/v1/imports. Zod schemas and typed models live in lib/imports/schema.ts. Existing catalogue, customer and bootstrap operations retain their original routes. Merchant calls require a host-scoped market_session and current OWNER or MANAGER authority. POST also requires exact Origin and bounded Content-Length. Limits are 60 writes and 180 reads per minute per user. Responses are private and non-cacheable.

| Request | Purpose |
|---|---|
| GET | Last 40 imports, action availability and restricted chat status |
| GET with id | Source, suggestions, warnings, corrections, match and saved draft links for the initiating actor |
| POST multipart file | Upload one validated image or MP4. Returns media ID and video flag |
| POST submit | Record caption, media array, HTTPS reference and consent. Queue automatically when usable |
| POST clarify | Supply additional caption or numeric clarification on an existing ID |
| POST retry, regenerate | Retry eligible failures, or regenerate descriptions while retaining other suggestions |
| POST manual, separate | Blank suggestions with existing media, or separate review copy |
| POST draft | Specify slot, selected media and optional corrected name, price and description. Optional merge groups items as variants |
| POST cancel, delete | Stop work or remove the private job |
| POST pair, confirm, revoke, disconnect | Manage personal bot links |

A caption request can be sent with this sanitized body.

```json
{"action":"submit","caption":"Korea Design\n၃၅၀၀၀ ကျပ်","reference":"","media":[],"consent":true}
```

An example response follows.

```json
{"data":{"id":"a8e7c861-e93a-4914-82a5-75a1cc0ac474","state":"queued"},"meta":{"apiVersion":"v1","requestId":"36ccf47a-744d-4caa-8527-b69b50d87644"}}
```

A retry uses the same content fingerprint. Draft creation returns the same product for a repeated slot. Use the regular catalogue API with revision, Idempotency-Key and reviewed true for the final approved publication. Handle 400 invalid input, 403 forbidden, 404 hidden or disabled, 409 conflict, 422 media and 429 limits. Bot callbacks use the separately guarded /api/v1/telegram endpoint. No customer bearer token is accepted for merchant writes.
