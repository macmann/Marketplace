# PROD-02 · Merchant provisioning and Android factory

**Scope** — staging preview automation on branch prod-02. No live provisioning, deployment, release approval or production signing. This feature defaults off. The factory uses the existing store, mobile configuration, Android build and App Studio services. Android compilation stays on GitHub Actions. A verifier with an independently protected root signs new previews after validation. An approved Merchant APK serves all participating shops in one environment.

## Choose a procedure

|Audience|Start here|
|---|---|
|Platform operator, once|[Upgrade and rollback](migration-and-rollback.md), [GitHub](github-integration.md), [signing custody](signing-and-key-management.md)|
|Release custodian, per Merchant version|[Shared app approval and retirement](merchant-application-distribution.md)|
|Administrator, per business|[Onboarding](administrator-guide.md), [handover](merchant-handover.md), [retry and recovery](provisioning-lifecycle.md)|
|Engineering and audit|[Architecture](architecture.md), [security](security-and-permissions.md), [measurements](performance.md), [test runs](validation.md), [acceptance](acceptance-checklist.md), [next phase](prod-03-handoff.md)|

Routine work requires accurate business information, consent, branding, private invitation delivery and distribution to the intended recipients. The owner must establish their own verified account, accept and choose staff permissions. No per-shop signing secret, DNS entry, GitHub environment or deployment operation is needed for new managed previews. Existing pilot workflows retain their own safeguards.

## Implementation inventory

See the [complete branch comparison](https://github.com/macmann/Marketplace/compare/0390b5763047b5393e8b93fc0c128e769a7b3c26...prod-02). To reproduce the file list locally run the following from the repository root.

```bash
git diff --name-status 0390b5763047b5393e8b93fc0c128e769a7b3c26...origin/prod-02
```

- app/admin/factory, app/api/factory, app/factory-download and admin navigation implement the wizard, status, QR creation and protected delivery. The package lock includes local QR generation.
- lib/factory contains lifecycle commands, leases, key registration and signing. lib/commerce/applications.ts shares store publication. lib/studio, lib/builds, readiness and platform checks integrate existing paths.
- scripts/migrations/035_factory.sql is additive. scripts/android-*, mobile/android/app/build.gradle and android-white-label-build.yml support unsigned compilation and independent verification.
- compose.staging*.yaml and scripts/factory-{check,rotate}.ts isolate operational access. scripts/merchant-release.ts manages shared distribution.
- tests/factory.test.ts, scripts/factory-*, scripts/transfer-fixture.*, scripts/staging-* and the CI workflows exercise isolated scenarios. No generated keys, screenshots or application binaries belong in source control.
