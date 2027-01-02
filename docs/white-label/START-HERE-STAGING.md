# Install ZaySine staging

> For the staging-only merchant factory use the [PROD-02 upgrade](prod-02/migration-and-rollback.md) and [administrator guide](prod-02/administrator-guide.md). Keep production signing disabled. Existing pilots retain their protected environments.

**Already running staging?** Use the [in-place Coolify upgrade checklist](prod-01.2/README.md). The following procedure is for a new installation.

1. **Coolify** — Create a new project called `zaysine-staging` and an isolated Staging environment. Disable automatic deployments. Leave production resources untouched. Use a dedicated test host if shared capacity is unknown.
2. **GitHub** — Select macmann/Marketplace and the approved full PROD-01.2 or later SHA. Build the two Dockerfile targets on a separate builder with private registry access. From a clean checkout run the following with REGISTRY set to your private namespace.

```bash
SHA=$(git rev-parse HEAD)
for target in runner tools; do
  image="${REGISTRY:?}/staging-$target:$SHA"
  docker build --target "$target" -t "$image" .
  docker push "$image"
done
```

3. **Coolify** — Add a Git Docker Compose resource with base directory `/` and file `/compose.staging.yaml`. This file stands alone. In Environment Variables use staging.env.example. Set MARKETPLACE_WEB_IMAGE to the runner image and MARKETPLACE_TOOLS_IMAGE to tools by immutable digest from the same commit, available during Compose interpolation. Generate 32 random bytes as hex in a password manager for STAGING_DB_PASSWORD. Mark it secret and available at runtime, never as an image build argument. Do not set DATABASE_URL, APP_URL or REDIS_URL. See [setting details](prod-01.2/README.md). Leave optional providers off.
4. **Cloudflare and Coolify** — After infrastructure authorization, route staging.zaysine.online and *.staging.zaysine.online only to web port 3000. Use a certificate covering both names. Restrict access to testers and the operator. Follow [ingress and recovery](prod-01/coolify-staging.md).
5. **Operator** — Use only compose.staging.yaml in Coolify. From the same checkout export STAGING_PROJECT as the existing Coolify Compose project name. Keep a protected mode 600 environment file outside the repository. Define these helpers.

```bash
stage() { docker compose -p "${STAGING_PROJECT:?}" --env-file /secure/staging.env -f compose.staging.yaml "$@"; }
stage_ops() { docker compose -p "${STAGING_PROJECT:?}-ops" --env-file /secure/staging.env -f compose.staging.operator.yaml "$@"; }
op() { stage_ops run --rm --no-deps operator "$@"; }
stage config --quiet
stage --profile '*' config --services
stage pull --ignore-buildable db cache web worker
```

6. **Coolify** — Deploy the four-service resource. Web and worker should log `Database schema ready.` before serving. Verify with `stage ps -a`. Use [resource discovery](prod-01.2/README.md) to set STAGING_APP_NETWORK, STAGING_SHARED_NETWORK, STAGING_UPLOADS_VOLUME and STAGING_PRIVATE_VOLUME to the physical names in /secure/staging.env. Only on a brand new install without an existing private volume, create one with `docker volume create "${STAGING_PROJECT:?}_private"` and use the returned name. Run `op node --import tsx scripts/staging-check.ts --config-only` and require exit 0.
7. **Platform administration** — On a fresh empty database only, run the first two commands below once. They create reference data, random credentials, two fictional shops, staff, buyer, published products, inventory and payment settings. Then run the last two checks on every release.

```bash
op npm run db:seed
op node --import tsx scripts/staging.ts init --authorize-fictional-data
op node --import tsx scripts/staging-check.ts --json
op node --import tsx scripts/staging.ts smoke --authorize-fictional-data
```

8. Require exit 0 and the checkout PASS line. Review warnings and pending checks. Transfer the operator volume file `/var/staging-private/accounts.json` privately into the staging password manager. Never print it in job logs. Use the operator entry for operator@staging.invalid at /login. Other keys correspond to buyer, goldenrose, novatech and staff at the same email domain. Preserve the file for repeat checks.
9. **Operations** — Complete [backup and recovery](prod-01/coolify-staging.md) before admitting testers. For optional object storage read [smoke instructions](prod-01/smoke-test.md) before initialization.
10. **GitHub and Android signing** — Follow [connected builds](prod-01/staging-builds.md) and [key registration](prod-01/signing.md) before phone installation. **AI and Telegram** need separate consent and test accounts only for [optional probes](prod-01/smoke-test.md). Review [release gates](prod-01/status.md). No production activation is part of this procedure.
