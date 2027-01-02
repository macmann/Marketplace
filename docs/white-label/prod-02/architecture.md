# Current and target operations

|Step|PROD-01.4|Factory preview|
|---|---|---|
|Owner and recovery|Separate account and membership operations|Time-limited invitation, authenticated verified account acceptance, existing password recovery|
|Store and hostname|Admin store setup and wildcard domain assignment|Atomic store commands on acceptance, or verified existing owner|
|Application and branding|Register UUID and package then publish manually|Mobile commands and initial template, preserve existing publications|
|Signer and registration|Operator keytool, certificate, ANDROID_SIGNERS|Verifier generates PKCS12 and registers public pin|
|GitHub authorization|Protected environment and secrets per app|One protected main-only environment for unsigned compilation|
|Artwork and results|Private OIDC exchange|Same run, digest and source checks plus environment claim|
|Verification and storage|Verify signed result then private object write|Inspect unsigned result, sign locally, verify again, same storage|
|Customer distribution|Admin downloads|Expiring revocable APK grant, admin-only AAB|
|Merchant distribution|Separate build link|Approved shared release for each environment|
|Upgrade and incident response|Manual retry and operator recovery|Same build history, pinned keys, checkpoint retry and grant revocation|

## Signing alternatives

|Choice|Key exposure|Operations and cost|Scaling|
|---|---|---|---|
|Automated GitHub environments|Persistent key reaches runner, powerful settings token needed|Secret synchronization and approvals|Per-shop environment limits|
|Managed keys exported to runners|Root stays isolated but runner receives reusable key|Broker and secure delivery|Central registry|
|Unsigned compilation and isolated signing|Only isolated verifier opens preview keys|One secret mount and existing SDK, no paid service|One registration per app, bounded queue|

Use the third option for new previews. Keep the existing protected path for pilot applications. Trust protected main, GitHub OIDC, GitHub run metadata, the controller database and isolated verifier. This does not defend against a compromised protected source or privileged host administrator.
