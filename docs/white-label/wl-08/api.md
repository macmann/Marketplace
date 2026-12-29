# Versioned contract

See [OpenAPI 3.1](../../../contracts/commerce/openapi.json), lib/catalogue/model.ts for strict commands and lib/catalogue/contracts.ts for response validators. Run `npm run mobile:generate` after contract changes and `npm run mobile:contracts` to detect drift. Bootstrap and account endpoints remain compatible.

| /api/v1/catalogue | Parameters or action |
|---|---|
| GET on a dedicated host or mobile origin | q, page (zero-based), filter, sort, category, collection. Returns up to 20 summaries, more, collections and enabled categories |
| GET detail | id or slug. Includes gallery, structured attributes and public options |
| GET media | media UUID and size card, detail, full or video. MP4 accepts a single byte range |
| GET with manage=1 on tenant host | Session required. Adds status, revisions, options, counts, settings and private fields. Use history with a variant UUID for the ledger |
| POST multipart | file and optional JSON edit string. Returns asset id and video flag |
| POST JSON save | Create or replace a draft or publication. Include id and revision for an edit |
| POST JSON bulk | Up to 40 id and revision pairs for publish, unpublish, archive, restore, available, sold or duplicate |
| POST JSON adjust | Variant, movement kind, positive quantity and reason inside move. Closing a hold requires reservation |
| POST JSON collection or channels | Create or edit a group, or change owner switches and consent |

On the mobile origin send X-Application-Id and X-Native-Build. Media players may pass app and build as query parameters. Merchant POST requires a session cookie, matching Origin and Content-Length. Send a fresh UUID Idempotency-Key per JSON command and reuse it only for the same retry. A future native merchant client needs a merchant credential adapter. Customer credentials cannot edit.

A minimal sanitized publish request after image upload looks like this.

```json
{"action":"save","publish":true,"product":{"name":"Dew • Face serum","price":18500,"media":["2a749d9e-ee4a-4151-9354-fc42dccd2a17"]}}
```

An example response for an empty shop with no visible groups or enabled categories follows.

```json
{"data":{"store":"9bf6cbb3-b654-490d-a1ad-778b82b7da12","products":[],"collections":[],"categories":[],"more":false},"meta":{"requestId":"85310a33-be95-4f11-bc28-312ada059e80","apiVersion":"v1"}}
```

Handle 400 for malformed input, 403 for denied access or missing terms, 404 for hidden content or disabled service, 409 for conflicting revisions or stock, 422 for rejected media or incomplete publication and 429 for throttling. Reload the authoritative item before resolving a conflict.
