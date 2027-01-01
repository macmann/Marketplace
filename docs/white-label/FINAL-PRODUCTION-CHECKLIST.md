# Production gate register

For PROD-01 use the [isolated staging installation](START-HERE-STAGING.md). Keep databases, storage, credentials, signing profiles and DNS separate. Require [staging evidence](prod-01/status.md) before considering any production change.

Use this page together with [the numbered setup table](MASTER-PRODUCTION-SETUP.md) and [credential inventory](EXTERNAL-CREDENTIALS.md). The step numbers identify exact settings, examples, where to obtain credentials, positive verification and recovery actions. Record the approved SHA, operator, date and evidence location for each row. All gates are open. Optional channels become required before enabling them.

| Gate | Steps | Frequency | Acceptance evidence |
|---|---|---|---|
| ☐ Required · Contabo or similar, Coolify and Docker | 1–2 | Provision and each release | SSH restricted, space alert, matching image digests, Compose validation |
| ☐ Required · PostgreSQL and Redis | 3–5 | Environment and upgrade | Backup verified, migrate twice, 034 present, no drift, ready succeeds |
| ☐ Required · DNS and Traefik | 7–9 | Setup and certificate renewal | Apex and wildcard HTTPS, unknown hosts rejected, no public worker |
| ☐ Required for remote assets · R2 | 10–11 | Setup and rotation | Private GET denied, authorized checksum valid, copied inventory reconciled |
| ☐ Required · workers and operator | 12, 24–25 | Bootstrap then monitor continuously | Fresh heartbeat, first admin verified, seed credentials removed, test invite delivered |
| ☐ Optional · GitHub exchange | 13–17 | Per environment and every build | Protected SHA, OIDC binding, artwork digest, private callback, original preview signer |
| ☐ Optional · imports and Telegram | 6, 18–19 | Setup, budget review weekly | Test approval, duplicate suppression and recipient revocation |
| ☐ Required for Android · apps and links | 20–21 | Per identity and rotation | API bootstrap, actual installed certificate and device link state |
| ☐ Required · channel switches | 22 | Every rollout | Each disabled route fails closed, turn on one at a time and repeat smoke test |
| ☐ Required · recovery | 23–24 | Daily backup and quarterly drill | Fresh restore, ledger, media, accounts and order comparison |
| ☐ Required · first store | 26–28 | Every merchant | Written consent, owner invitation, logo, template, products, test checkout, download and update |
| ☐ Required for Play | 29 | Each submission | [Policy dossier](GOOGLE-PLAY-READINESS.md), signed production bundle, current SDK, review approval |

Stop on any isolation failure, wrong signer, missing object, duplicate financial event or unresolved stock difference. Use [rollback](DEPLOYMENT-ROLLBACK.md). Do not ship with public object access, missing restore evidence or the reserved test endpoint.
