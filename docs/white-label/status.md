# WL-01 implementation status

**Conditionally ready for review** on wl-01. Base main 57d2875. Imported the architecture and reference planner from b0fd484 without replacing marketplace code. [Operating guide](README.md) · [XYZ desktop](xyz.png) · [ABC mobile](abc.png) · [Owner mobile](manage.png).

## Validation

Local Node 24, Next 16.4.2, PostgreSQL 17, Redis 7 and Chromium. Original baseline passed 24 unit and 39 integration tests. No production data was used.

| Check | Result |
| --- | --- |
| Unit suite including host parsing | 28 passed |
| Native planner | 5 passed |
| Marketplace integration with flag enabled | 39 passed |
| Disposable tenant database suite | 5 passed |
| Existing Playwright suite | 26 passed enabled, 26 passed disabled |
| Final standalone build, tenant Chromium | 4 passed on Docker-style binding. The first 3 also passed on loopback |
| Final standalone marketplace login tabs | 3 passed enabled, 3 passed disabled |
| Build, typecheck, Prettier, Compose configuration | Passed |

Counts include repeated scenarios across configurations. Full marketplace browser runs used the initial implementation. During testing the public logo failed in the optimizer and the management view marker was lost. Standalone loopback also treated an absolute rewrite as external. The final implementation handles the optimizer's hostless logo request, routes internally using a relative destination and shares password verification. Targeted reruns verified login, root host isolation, branded stores, rewritten management, denial, suspension, recovery, sign-out and disabled 404s. The full marketplace suite was not repeated after those refinements. Build diagnostics included dynamic filesystem tracing and Node Buffer deprecation warnings.

Fresh migration, previous-schema upgrade, repeat runs, original user and listing preservation and checksum checks passed. Fixture reruns and authenticated CLI listing worked. Tenant tests included failed-creation rollback, stale context, conflicting IDs, parallel lookups, permission denials, settings isolation, unique keys, last-owner races, revoked access, archived stores and inactive or unverified domains. C2C coverage included account lifecycle, discovery, publication, photos, messaging, moderation, localization and administration.

The local benchmark used 1,000 synthetic stores, ten concurrent requests per batch and the application pool, with other tests sharing the machine. Resolution p50/p95 was 7.17/23.38 ms and resolution plus membership authorization was 53.70/175.30 ms. EXPLAIN showed index scans for hostname and user/store lookups. These are service timings under contention, not HTTP capacity estimates.

## Definition of done

- [x] 1–3. Existing records preserved, C2C regression exercised, additive migration applied.
- [x] 4–7. Independent fixtures, registered hosts, safe unknowns and reserved labels.
- [x] 8–12. Five roles, server permissions, cross-store denials, lifecycle and revocation tests.
- [x] 13–16. Localized public pages, protected management, disabled mode and audit events.
- [x] 17–19. Build and automated checks passed with the rerun scope above. Rollout and rollback documented.
- [x] 20–21. Native identity boundaries preserved. No production deployment.

## Before rollout

Repeat the full browser matrix against the release image. Validate TLS, forwarded header sanitization, edge cache exclusions, infrastructure route priority and multi-replica behavior in staging. No live proxy, wildcard certificate, DNS, production migration or production load test was attempted. Merchant login currently requires a password. Management mutations remain service-only. Tenant isolation relies on scoped application queries and trusted database access. WL-02 priorities are onboarding, transfer and recovery, editable profiles and localized management.

## WL-06

[Development builder and evidence](wl-06/validation.md) · [WL-07 integration](wl-06/api.md). Development compilation, private delivery and hosted emulator upgrade have been exercised. Production distribution remains disabled.
