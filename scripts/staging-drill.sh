#!/usr/bin/env bash
# Run only on a fresh isolated runner. Never read a deployment env file.
set -euo pipefail
umask 077
[[ "${GITHUB_ACTIONS:-}" == true && "${GITHUB_REPOSITORY:-}" == macmann/Marketplace ]]
work=$(mktemp -d)
export STAGING_DB_PASSWORD=$(openssl rand -hex 32)
echo "::add-mask::$STAGING_DB_PASSWORD"
unset DATABASE_URL REDIS_URL APP_URL COMPOSE_PROFILES
export MARKETPLACE_WEB_IMAGE=ghcr.io/macmann/marketplace-web@sha256:c04e8f70e7839cc4c0938a69e814213a1596bb6b1bcb6743465e7e5beaf41aec
export MARKETPLACE_TOOLS_IMAGE=ghcr.io/macmann/marketplace-tools@sha256:0687c67c8a5c124a8b9bed1bc2e834520cbc336a50db3bd85a3b31fc8931eabe
export STAGING_APP_NETWORK=prod01drill_default STAGING_SHARED_NETWORK=prod01drill_shared
export STAGING_UPLOADS_VOLUME=prod01drill_uploads STAGING_PRIVATE_VOLUME=prod01drill_credentials
unset MARKETPLACE_ANDROID_IMAGE ANDROID_TOOLS_DIR
primary(){ docker compose -p prod01drill --env-file /dev/null -f compose.staging.yaml "$@"; }
operations(){ docker compose -p prod01ops --env-file /dev/null -f compose.staging.operator.yaml "$@"; }
operator(){ operations run --rm --no-deps operator "$@"; }
# Include profiled services in the enumeration, as Coolify explicitly names them.
mapfile -t all_services < <(primary --profile '*' config --services)
test "$(printf '%s\n' "${all_services[@]}" | sort | xargs)" = "cache db web worker"
primary pull --ignore-buildable db cache web worker
test "$(operations --profile '*' config --services)" = operator
if docker compose --env-file /dev/null -f compose.staging.android.yaml --profile android config -q 2>/dev/null; then exit 1; fi
# Both isolated services must carry the same App Studio and storage settings.
for file in compose.staging.yaml compose.staging.operator.yaml compose.staging.android.yaml; do
  sed -n '/^x-staging:/,/^  BUILD_SECRET_KEY:/p' "$file" >"$work/$file"
  cmp "$work/compose.staging.yaml" "$work/$file"
done
# The optional factory overlay inherits the verifier environment. It must not
# publish ports, create another service, or put its key into the primary project.
(
  export ANDROID_TOOLS_DIR=/opt/android-staging MARKETPLACE_ANDROID_IMAGE=staging-verifier:test FACTORY_ROOT_FILE="$work/private.key"
  docker compose --env-file /dev/null -f compose.staging.android.yaml -f compose.staging.factory.yaml --profile android config --format json |
    jq -e '(.services|keys)==["android"] and (.services.android.ports//[]|length)==0 and any(.services.android.volumes[]; .target=="/run/factory/root" and .read_only)' >/dev/null
  primary config --format json | jq -e 'all(.services[]; (.environment.FACTORY_KEY_FILE==null and all(.volumes[]?; .target!="/run/factory/root")))' >/dev/null
)
# Model the observed managed Compose rewrite on the four primary services.
echo 'services:' >"$work/managed.yaml"
for svc in web worker cache db; do
  echo "  $svc: {restart: unless-stopped}" >>"$work/managed.yaml"
done
compose(){ docker compose -p prod01drill --env-file /dev/null -f compose.staging.yaml -f "$work/managed.yaml" "$@"; }
for name in STAGING_DB_PASSWORD MARKETPLACE_TOOLS_IMAGE MARKETPLACE_WEB_IMAGE; do
  if (unset "$name"; compose config --quiet 2>/dev/null); then exit 1; fi
done
test "$(compose config --services | sort | xargs)" = "cache db web worker"
docker volume create "$STAGING_PRIVATE_VOLUME"
trap 'docker rm -f p01proxy 2>/dev/null || true; compose down --volumes; docker volume rm "$STAGING_PRIVATE_VOLUME"; docker rm -f p01restore 2>/dev/null || true' EXIT

# A successful old-style job is repeatedly restarted despite exit 0.
docker run -d --name legacy-job --restart unless-stopped "$MARKETPLACE_TOOLS_IMAGE" node -e 'console.log("done")'
timeout 30 bash -c 'until [ "$(docker inspect -f "{{.RestartCount}}" legacy-job)" -ge 2 ];do sleep 1;done'
test "$(docker inspect -f '{{.State.ExitCode}}' legacy-job)" = 0
docker rm -f legacy-job
time compose up -d --wait --wait-timeout 240
sql(){ compose exec -T db psql -v ON_ERROR_STOP=1 -Atq -U staging zaysine_staging -c "$1"; }
migration_history(){ sql "select md5(string_agg(name||checksum||applied_at::text,',' order by name)) from schema_migrations ${1:-}"; }
before=$(migration_history)
test -n "$before"
for svc in web worker;do
  test "$(docker inspect -f '{{.RestartCount}}' "$(compose ps -q "$svc")")" = 0
  compose logs "$svc" | grep 'Database schema ready.'
done
test "$(compose ps --services | sort | xargs)" = "cache db web worker"
# Force contention, then verify both independent startup paths finish.
sql "begin; select pg_advisory_xact_lock(742901); select pg_sleep(5); commit" &
locker=$!
sleep 1
compose run --rm --no-deps web node scripts/staging-migrate.mjs &
first=$!
compose run --rm --no-deps worker node --import tsx scripts/staging-migrate.ts &
second=$!
wait "$locker"; wait "$first"; wait "$second"
test "$(migration_history)" = "$before"
expect_failure(){
  local status=0
  timeout 45 "$@" >"$work/failure" 2>&1 || status=$?
  test "$status" = 1
}
# Compose is a shell function, so apply timeout to the actual CLI.
bad_start(){ expect_failure docker compose -p prod01drill --env-file /dev/null -f compose.staging.yaml -f "$work/managed.yaml" run --rm --no-deps "$@"; }
bad_start -e STAGING_DB_PASSWORD=deliberately-wrong web
grep -q 'Cannot connect to migration database' "$work/failure"
mkdir "$work/migrations"
cp scripts/migrations/*.sql "$work/migrations/"
echo 'CREATE TABLE rollback_probe(id int); SELECT intentional_failure();' >"$work/migrations/999_failure.sql"
chmod 755 "$work/migrations"
chmod 644 "$work/migrations/"*
for svc in web worker;do
  bad_start -v "$work/migrations:/app/scripts/migrations:ro" "$svc"
  grep -q 'intentional_failure' "$work/failure"
done
test -z "$(sql "select to_regclass('rollback_probe')")"
test "$(migration_history)" = "$before"
echo "PASS managed restart, concurrent migration, credentials and rollback"
containers_before=$(compose ps -q | sort)
operator npm run db:seed
operator node --import tsx scripts/staging.ts init --authorize-fictional-data
test "$(compose ps -q | sort)" = "$containers_before"
users=$(sql 'select count(*) from users')
test "$users" -gt 0
compose exec -T web sh -ec 'echo persisted >/app/uploads/drill-marker'
compose exec -T cache redis-cli set drill-marker persisted
# Upgrade a populated database from the published PROD-01.1 pair to the checkout.
export MARKETPLACE_WEB_IMAGE=wl-drill-web MARKETPLACE_TOOLS_IMAGE=wl-drill-tools
docker build --target tools -t "$MARKETPLACE_TOOLS_IMAGE" .
docker build --target runner -t "$MARKETPLACE_WEB_IMAGE" .
compose up -d --force-recreate --wait --wait-timeout 240
# Preserve every legacy checksum and timestamp while allowing the additive factory migration.
test "$(migration_history "WHERE name <> '035_factory.sql'")" = "$before"
test "$(sql "select count(*) from schema_migrations where name='035_factory.sql'")" = 1
test "$(sql "select to_regclass('factory_jobs')")" = factory_jobs
before=$(migration_history)
for svc in db web worker; do
  compose restart --no-deps "$svc"
  compose up -d --wait --wait-timeout 240
done
test "$(migration_history)" = "$before"
test "$(sql 'select count(*) from users')" = "$users"
test "$(compose exec -T worker cat /app/uploads/drill-marker)" = persisted
test "$(compose exec -T cache redis-cli get drill-marker)" = persisted
compose exec -T web node -e 'fetch("http://127.0.0.1:3000/api/ready").then(async r=>{if(!r.ok||(await r.json()).status!=="ready")process.exit(1)})'
echo "PASS redeployment, restarts, persisted data and readiness"
operator node --import tsx scripts/staging-check.ts --json
for service in web db cache worker;do
 compose exec -T "$service" sh -ec 'cat /sys/fs/cgroup/cpu.max /sys/fs/cgroup/memory.max; test "$(cat /sys/fs/cgroup/memory.max)" != max;test "$(cut -d" " -f1 /sys/fs/cgroup/cpu.max)" != max'
done
docker stats --no-stream
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj /CN=staging.zaysine.online -addext 'subjectAltName=DNS:staging.zaysine.online,DNS:*.staging.zaysine.online' -keyout "$work/key" -out "$work/cert" 2>/dev/null
chmod 644 "$work/cert"
cat > "$work/default.conf" <<'NGINX'
server {
 listen 443 ssl;
 ssl_certificate /tls/cert;
 ssl_certificate_key /tls/key;
 location / {
  proxy_set_header Host $host;
  proxy_set_header X-Forwarded-Proto https;
  proxy_pass http://web:3000;
 }
}
NGINX
docker run -d --rm --name p01proxy --network prod01drill_default -v "$work:/tls:ro" -v "$work/default.conf:/etc/nginx/conf.d/default.conf:ro" nginx:alpine
ip=$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' p01proxy)
cat > "$work/hosts.yaml" <<YAML
services:
  operator:
    extra_hosts:
      staging.zaysine.online: "$ip"
      goldenrose.staging.zaysine.online: "$ip"
      novatech.staging.zaysine.online: "$ip"
YAML
docker compose -p prod01ops --env-file /dev/null -f compose.staging.operator.yaml -f "$work/hosts.yaml" run --rm --no-deps -v "$work/cert:/tmp/ca.crt:ro" -e NODE_EXTRA_CA_CERTS=/tmp/ca.crt operator node --import tsx scripts/staging.ts smoke --authorize-fictional-data
docker stop p01proxy
compose exec -T db psql -U staging zaysine_staging -Atc "select count(*) from pg_stat_activity;select count(*) from android_builds where status='QUEUED'"
compose exec -T cache redis-cli info memory |grep used_memory_human
for service in web worker db cache;do compose exec -T "$service" sh -c 'cat /sys/fs/cgroup/memory.peak /sys/fs/cgroup/cpu.stat';done
df -h .
compose stop web worker
export BACKUP_DIR=$work/backups BACKUP_KEY_FILE=$work/pass PG_CONTAINER=$(compose ps -q db) PGUSER=staging PGDATABASE=zaysine_staging UPLOAD_DIR=$work/uploads
mkdir "$UPLOAD_DIR"
docker cp "$(compose ps -aq web):/app/uploads/." "$UPLOAD_DIR/"
openssl rand -hex 32 >"$BACKUP_KEY_FILE"
docker run -d --name p01restore --network none --label zaysine.restore=isolated -e POSTGRES_USER=staging -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17-bookworm
archive=$(bash scripts/snapshot.sh backup)
until docker exec p01restore pg_isready -U staging;do sleep 1;done
PG_CONTAINER=p01restore bash scripts/snapshot.sh restore "$archive"
time compose up -d --wait --wait-timeout 240
operator node --import tsx scripts/staging-check.ts --json
