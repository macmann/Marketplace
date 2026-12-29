# Versioned order contract

POST /api/v1/orders uses a JSON object with command and optional image (base64). Send a UUID Idempotency-Key. The server returns data or a sanitized error code with requestId and apiVersion in meta. Responses are private and non-cacheable. See [OpenAPI](../../../contracts/commerce/openapi.json), [example](../../../contracts/commerce/examples/order-submit.json) and [validators](../../../lib/orders/model.ts).

| Scope | Command actions |
|---|---|
| Customer | cart, add, set, clear, quote, submit, recover, history, detail, change, image, reorder, forget, forgetAddress |
| Tenant web | login with email and password |
| Merchant | inbox, inspect, change, proof, settings, configure, qr, alerts, test |

Browser requests require the exact Origin and registered tenant hostname. The user session or HttpOnly guest cookie establishes ownership. Merchant commands also set X-Order-Management to 1. Android sends X-Application-Id, X-Native-Build and a 43-character base64url X-Cart-Token at the configured origin. Signed-in calls include the application-scoped bearer. Public ordering accepts only catalogue product and variant UUIDs. The API determines source from the route context.

Quote and submit use the same normalized fields. Include quote and consent on submit. Recovery takes the original UUID in id. Change requires id, revision and an operation offered by the detail response. Upload evidence as change with operation submitEvidence. Use inspect or detail again after a successful mutation. Search accepts page (zero-based), search, filter, from, to, payment, delivery and sort (new or old). Pages contain 20 rows with more. Handle 403, 404, 409 and 429. Reuse an outstanding key after an uncertain result.

Regenerate with npm run mobile:generate. Check drift with npm run mobile:contracts. The public marketplace has no ordering endpoint.

