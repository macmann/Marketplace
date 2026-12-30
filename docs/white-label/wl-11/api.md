# Merchant API v1

Use POST /api/v1/business at the active store hostname with a host session, matching Origin, application/json, Content-Length 1–600000 and a UUID Idempotency-Key. The server rejects customer application, Authorization and cart-token headers. GET on the same path with asset set to an approved published product image UUID returns a card-sized WebP to authorized search users. Keep merchant responses out of shared caches.

The [OpenAPI document](../../../contracts/commerce/openapi.json) defines the discriminated requests. See [Command and Sale](../../../lib/business/model.ts) for TypeScript models. Examples use synthetic identifiers. Fetch context first.

```json
{"action":"context"}
{"action":"search","q":"KM","page":0,"sort":"name"}
{"action":"sale","confirmed":true,"method":"cash","tender":100000,"lines":[{"variant":"7b921350-e05d-4c7b-8a58-a1ed0c7ca759","expected":35000,"quantity":2}]}
{"action":"order","detail":"Messenger","method":"cash","confirmed":false,"pickup":true,"fee":0,"lines":[{"name":"Handmade scarf","quantity":1,"price":18000}]}
{"action":"recover","operation":"b1ca510d-a0cc-46b3-9800-22bbd1f6cf46"}
{"action":"report","from":"2026-03-01","to":"2026-03-31","export":true}
```

Each line represents a separate request. A successful sale returns data with id, ref, total, change, source and revision. The envelope also includes meta.apiVersion and meta.requestId. Errors use error.code and meta. Monetary inputs are nonnegative whole MMK, maximum 999999999999 per amount. Numeric database aggregates can be decimal strings. Parse without floating point currency conversion. Up to 80 lines and 9999 units per line. Expected catalogue unit prices must match. Manual lines require positive price and name.

| Actions | Behavior |
|---|---|
| context | Store, available stores, reporting day, role, capabilities, permitted methods and categories |
| search, contacts, transactions, expenses, customer | Zero-based pages. Display 20 and use row 21 as the next-page signal. Customer history is nested under orders. Expenses use a date range. |
| contact, expense, access, cost | Create with revision 0 where applicable. Edit with current revision and required reason. Product cost uses catalogue revision. |
| sale, order, return | Commit atomically. Return uses order revision, zero-based line index, restock, quantity, refund, method, reason and optional replacement. |
| receipt, history | Sanitized sale view versus privileged audit detail |
| cash, move, close | Day summary, reasoned cash change, close with expected amount and prior revision |
| report, staff | Date-range metrics or authorized CSV, membership and grant listing |
| draft, recover | Read draft by mode, replace with serialized body, clear with empty string, or retrieve a committed result by operation |

After uncertain submission use recover with the original operation as payload. If missing, retry the same normalized command and key. Never send a changed command under a committed key. Refresh permissions on 403, check availability on 404, refresh revision, price or stock on 409. Correct 400 inputs. For 503 or lost connectivity check recovery before retrying. Use small images, incremental pages, debounced search and explicit online confirmation.

A draft is server-side per store, actor, effective role and mode. It is valid for 24 hours with hourly cleanup. Successful entry clears it. Session storage keeps the pending operation ID under an actor and store scope. A draft grants no stock or payment rights.
