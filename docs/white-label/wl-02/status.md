# WL-02 acceptance record

Branch wl-02 from merged main 3e61aad. [Operator, merchant and deployment guide](README.md). Local validation completed with Node 24, Next 16.4.2 standalone, PostgreSQL 17, Redis 7, Chromium and Mailpit.

## Results

The merged WL-01 baseline built and passed 28 unit tests. Both full Playwright runs passed before WL-02 work was relied upon, 26 enabled and 26 disabled. Final WL-02 results follow. Repeated configurations exercise some of the same scenarios.

| Suite | Passed | Failed |
| --- | ---: | ---: |
| npm test | 28 | 0 |
| npm run test:integration | 39 | 0 |
| Native planner | 5 | 0 |
| WL-01 tenant database suite | 5 | 0 |
| Merchant lifecycle, reservation, identity, team and media tests | 7 | 0 |
| HTTP flag and authorization tests | 2 | 0 |
| Tenant browser with both paths | 4 | 0 |
| Tenant browser assisted-only | 4 | 0 |
| Onboarding and network recovery browser tests | 3 | 0 |
| Complete marketplace Playwright, both flags enabled | 26 | 0 |
| Complete marketplace Playwright, white-label disabled | 26 | 0 |

No blocked or skipped cases in those runs. Build, TypeScript, repository formatting, public client formatting and Compose config passed. Fresh and repeat migrations, the existing upgrade test, and migration 012 on a populated WL-01 database succeeded. Fixtures ran twice. Production builds emitted existing tracing and Buffer warnings. No production service was targeted.

Automated form entry from starting a draft through submission took 3.136 seconds assisted and 2.712 seconds self-service in the final capture. The script included reload and screenshots. It used signed-in fixtures and prepared input. This measures automation only. Human completion under five minutes was not assessed. The onboarding test used locally captured email, recipient confirmation and real tenant password login. The marketplace suite separately tested registration and account authentication.

## Evidence

| Workflow | Captures |
| --- | --- |
| Platform | [Queue and counts](queue.png), [assisted wizard](assisted.png), [application review](application-review.png) |
| Registration | [Burmese mobile](self.png), [appearance](branding.png), [desktop preview](review.png), [mobile preview](mobile-preview.png) |
| Access | [Owner invitation](invitation.png), [team](team.png), [management](manage-viewer.png), [Burmese management](manage-ordinary.png) |
| Public | [XYZ Fashion](published-viewer.png), [ABC Electronics](published-ordinary.png) |

These are disposable identities. The viewer fixture accepted ownership of a new assisted store while retaining its pre-existing viewer assignment elsewhere. Test subdomains have unique suffixes. Visual review covered 375 and 390 pixel phones and 1200 pixel desktop. Captures check for horizontal overflow. The switcher includes addresses to distinguish identically named stores.

## Definition of done

- [x] 1–3. Operator-assisted and self registration share the same application, preview and conversion services.
- [x] 4–6. Draft retry and reload, competing address reservations, expiry and edited branding verified.
- [x] 7–9. Private review notes excluded, corrections resubmitted and ownership accepted.
- [x] 10–12. Verified staff join, transfer races and stale authority, approval and publication gates covered.
- [x] 13–16. Independent store identity, profile controls, bilingual desktop and mobile journeys demonstrated.
- [x] 17–20. Existing marketplace and tenant tests pass, disabled and assisted-only modes checked.
- [x] 21–23. Final build and browser suites pass, evidence and guides recorded.
- [x] 24–25. Versioned brand inputs retained for future clients. No production deployment, DNS or infrastructure edits.

## Remaining work outside local acceptance

No native-speaker editorial sign-off, human usability study, production email delivery, staging proxy, wildcard TLS, replica or retention load test was performed. Email/password is still required on the tenant host. The wizard needs JavaScript. No offline queue or shareable preview grants. Logo history is stored inline and recovery requires an operator. Approval history is separate from ongoing merchant edits. SMTP handoff is synchronous after commit and retry is manual. See the [rollout checklist](README.md#deployment-and-rollback).

Before WL-03, establish catalog permissions and composite tenant keys, define public product visibility separately from merchant interest, budget for asset retention, and carry versioned branding into storefront APIs. Keep catalog work separate from existing C2C listings.

**READY FOR ACCEPTANCE** for the implemented local scope.
