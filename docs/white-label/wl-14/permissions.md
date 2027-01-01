# Access acceptance

| Actor | Allowed boundary | Denial and evidence |
|---|---|---|
| Anonymous guest | Own guest checkout and recovery | No other guest or merchant history. market-check isolation and order-check. |
| Signed-in customer | Own basket, purchases and evidence | No private drafts, membership, profit or staff API. Tenant tests and mobile tests. |
| Owner or manager | Authorized store operations | Membership and store status rechecked before work. Owner alone assigns business presets. business-check and business-switch. |
| Cashier | Explicit STAFF preset in that store | No expense receipts, cost, profit or access administration. Check both direct requests and prior command replay. |
| Fulfilment and report reader | Necessary delivery details or granted limited reports respectively | Never infer financial rights from delivery access. Restricted CSV must match visible columns. See [business roles](../wl-11/permissions.md). |
| Platform administrator | Operations and private artifact downloads with current authorization | A platform session alone failed tenant business access with 403. The fixture owner passed. No public object URL. |
| Runner and notification worker | Bound run or active recipient only | Exchange denials and interruption, revocation and membership tests. |

Check host-only session issuance on the actual TLS host. A cookie for the apex must not grant an unrelated tenant access. Preserve Host at the trusted proxy and reject forwarded host spoofing, unknown stores and suspended tenants. Repeat after role revocation with an old tab, queued operation and cached download link. Clear private local data on logout. Staging cookie flags, reverse proxy caching and every permission permutation have not been independently certified.
