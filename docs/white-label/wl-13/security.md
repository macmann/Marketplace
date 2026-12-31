# Security boundaries

Administrator pages and downloads require authenticated server-side authorization. State-changing Studio routes check origin and role. Policy server actions recheck the account and version, require confirmation and write history. The queue checks the original administrator, active merchant, current configuration and ownership before success. Domain decisions use Host and the active domain registry.

Keep database, Redis, SMTP, S3, DNS and Actions credentials in protected environment settings. The encrypted integration store uses a separate 32-byte root and field-bound authentication. Back up that key outside snapshots. Do not grant the runner the database password, platform token or R2 keys. Use isolated hosted environments with main protection. Any code allowed to run with signing secrets is part of the trusted computing base. Review all source and dependencies before approving an engine SHA.

Avoid marketing an operational probe as certification. Object size checks cannot demonstrate bucket privacy and a matching certificate does not guarantee app safety. Development previews can be debugged. Restrict recipients, use synthetic accounts and revoke access on incidents. Never send real payments or customer data through a test application.
