# Engineering changes since WL-14

Base 65f3f21128e2f6263843c86d927f497618e25ade. Existing catalogues, tenant authorization, settlement definitions, ledger and order lifecycle remain authoritative. No new business features or schema migration.

- The API 35 release ceiling moved to 36. A staging release now has its own identity, fixed TLS destination and protected signing path.
- The private builder accepts the isolated staging controller. Keep protected main, source pin, workflow, audience, build, role, time and artwork digest validation. An environment variable alone cannot authorize arbitrary hosts.
- A report previously competed for nine parallel queries on the shared pool. Bounded snapshot reads reduce competition. See [measurements and tradeoffs](analytics.md).
- A separate Compose project gates startup and keeps test accounts outside the application tree. The first rehearsal rejected the original in-tree location. The operator now owns a dedicated private volume.
- Revert with the prior immutable image pair and matching configuration after checking migration compatibility. Never downgrade an installed package or reuse a signing version.
