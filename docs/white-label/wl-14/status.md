# Separate acceptance decisions

| Gate | Decision | Outstanding blockers |
|---|---|---|
| Engineering completion | PARTIAL | Core fixture suites and non-debug engineering builds passed. Contended analytics, release-connected workflows, production signing integration, SDK migration and device recovery evidence remain open. |
| Product-owner UAT | READY for guided sandbox web review once provisioned | Supply test links, seeded accounts and matching previews. Human, editorial and hardware cases are blank. Offline RC files will not support connected UAT. |
| Staging deployment | CONDITIONAL | Rehearsal only. Provision isolated host, secrets, TLS, durable objects, monitored workers, rollback images and test identities. Validate load and resource budgets. |
| Controlled pilot | BLOCKED | Staging gates, written merchant authority, accepted terms, product rights, role training, reconciliation, support, consent, real delivery of notifications and physical tests. |
| Public production | BLOCKED | Pilot results, incident and privacy review, signer recovery, hardened provider exchange, measured capacity and recovery objectives, live configuration and explicit launch approval. |
| Google Play | BLOCKED | API 36 or newer as required, production bundle, Play enrollment, verified installed signing, privacy and deletion paths, testing, reviewer access and distinct app value. |

The branch is for review only. No merge, deployment, registration or external publication is part of this acceptance.
