# WL-03 acceptance evidence

Branch wl-03 starts at b7d5cae325f5940b370309d09bc9e703343fb305. See the [operator guide and endpoint inventory](README.md), [Android handoff](android-handoff.md), [iOS handoff](ios-handoff.md) and [sanitized HTTP payloads](../../../contracts/commerce/examples/). No production data, deployment or infrastructure changes.

## Local validation

Node 24.22.3, Next.js 16.4.2 standalone production build, PostgreSQL 17, Redis 7, Chromium and loopback Mailpit. The initial baseline passed 28 unit and five store tests, type checking and build. Final runs follow.

| Run | Passed | Failed |
| --- | ---: | ---: |
| npm test | 28 | 0 |
| npm run test:integration including original migrations and populated 012 upgrade | 40 | 0 |
| Marketplace Playwright, white label and mobile enabled | 26 | 0 |
| Marketplace Playwright, both disabled | 26 | 0 |
| WL-01 and WL-02 including store foundation, invitations, membership, branding, flags, onboarding and browser | 21 | 0 |
| Additional assisted browser run with mobile disabled | 4 | 0 |
| npm run mobile:test on a separate fresh fixture database | 10 | 0 |
| Native planner reference | 5 | 0 |

All 160 executions passed on final runs. Counts include repeated browser cases. Production build, type checking, formatting, Compose configuration, git whitespace checks, OpenAPI validation and TypeScript model generation passed. Fresh migration and repeat migration passed. Verified CLI history and repeat fixture creation. Checked api.localhost routing, wrong host denial and all three disabled flag combinations locally.

Earlier runs exposed a refresh SQL parameter ordering bug, corrected before final validation. Repeated authentication against reused fixtures hit shared throttling. Use independent databases for web and mobile tests. The assisted browser test previously raced admin navigation. It now waits for the status controls and checks the public page separately, retaining 404 and 200 assertions.

## Definition of done

- [x] 1–5. All 16 routes described. Customer app records for XYZ, ABC and iOS plus a platform merchant record resolve independently.
- [x] 6–8. Renaming and changing domains preserve identity. Current merchant branding resolves. Tested racing publication and recovery as a new revision.
- [x] 9–11. Tested compatibility, minimum build, fallback and native planner. Documented binary and runtime boundaries.
- [x] 12–15. Verified shared accounts, expiry, rotation, concurrent replay, session ownership, audience isolation and live merchant permissions.
- [x] 16–19. Tested suspension, retirement, validators and revoked public data. Generated OpenAPI and captured Android and iOS responses.
- [x] 20–25. Marketplace, earlier white-label workflows, planner, disabled mode, upgrade and automated checks passed.
- [x] 26–27. Native handoff written. No deployment.

No unmet WL-03 criteria identified. No blocked automated checks. Native compilation, device testing, signing, production routing and capacity testing were not run. Verification and recovery require web flows. Preview is operator-only. Published app-store destinations do not exist. Start WL-04 with fixture decoding, version gates and empty native layouts before adding login and secure rotation.

## Measurements

Loopback HTTP, Node fetch, 1,000 distinct synthetic customer applications on 1,000 independent stores, batches of ten. Each row represents 1,000 operations. Lookup calls the configuration service directly. Conditional requests reuse the preceding validators. The authenticated run reuses a single session. Sizes exclude headers and measure decoded body bytes, or serialized data for direct lookup. Versions, accounts and branding are synthetic. These measurements omit WAN, TLS and device rendering.

| Operation | Median ms | P95 ms | Mean bytes | Errors |
| --- | ---: | ---: | ---: | ---: |
| Lookup | 7.90 | 13.54 | 1135.56 | 0 |
| Bootstrap | 42.93 | 134.60 | 1222.56 | 0 |
| Conditional 304 | 36.85 | 94.77 | 0 | 0 |
| Authenticated me | 34.81 | 65.75 | 278 | 0 |

An earlier run concurrent with multiple browser suites also completed with zero errors but bootstrap median and P95 increased to 180.42 and 768.77 ms. A 304 saves payload while still requiring live availability checks. Do not extrapolate production capacity from these runs.
