# Configuration inventory for the operator

For PROD-01 use the [isolated staging installation](START-HERE-STAGING.md). Keep databases, storage, credentials, signing profiles and DNS separate. Require [staging evidence](prod-01/status.md) before considering any production change.

Do not send secrets in chat, screenshots, support tickets or the UAT register. Create separate test and live values. Use the private fields of Coolify or a secret manager with audited access, never a public build variable. [Master setup](MASTER-PRODUCTION-SETUP.md) gives exact names, service scope and verification.

| Obtain from | Private material | Public or internal configuration | When |
|---|---|---|---|
| VPS and Coolify administrator | SSH key, recovery codes, registry read token | IP, network, immutable image references | Required before staging, rotate on departure |
| Managed services | DATABASE_URL, REDIS_URL with encoded credentials | database name, unique REDIS_KEY_PREFIX | Required per environment |
| DNS operator | Zone-scoped DNS-01 API token | approved apex, wildcard, ingress IP, certificate resolver | Required before HTTPS, monitor renewals |
| R2 administrator | S3_ACCESS_KEY_ID / S3_SECRET_ACCESS_KEY and separate BUILD_ACCESS_KEY / BUILD_SECRET_KEY | S3_BUCKET, S3_ENDPOINT, BUILD_BUCKET, BUILD_ENDPOINT, region | Required for remote storage, retest rotation |
| Email / identity provider | SMTP credentials and optional Twilio Verify credentials | sender domain, SPF and DKIM, service identifier | Required for real invitations, optional phone channel |
| GitHub maintainer | BUILD_GITHUB_TOKEN and environment PREVIEW_STORE, PREVIEW_PASSWORD, PREVIEW_ALIAS | protected ref, SHA, STUDIO_RUNNER_ORIGIN, ANDROID_SIGNERS | Only for authorized preview automation, renew before expiry |
| Signing custodians | Separate encrypted direct and upload keys, recovery factors | package ownership, installed signing certificate and upload pin | Before distribution, verify every upgrade |
| Import administrator | IMPORT_SECRET_KEY, provider key, bot token and webhook secret | approved model, limits, bot name, recipient authorization | Optional, disabled until tested |
| Backup operator | BACKUP_KEY_FILE, recovery copy and offsite write credential | schedule, retention, recovery contacts | Required before writes, rehearse regularly |
| Play account owner | Console role access and recovery factors | organization verification, legal and support URLs, content authorization | Before any submission |

Rotation must preserve decryption of existing records. Back up the prior encryption key and verify staged reads before replacing any value. Revoke exposed provider tokens and inspect logs for misuse.
