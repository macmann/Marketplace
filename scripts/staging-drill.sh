#!/usr/bin/env bash
# Run only on a fresh isolated runner. Never read a deployment env file.
set -euo pipefail
umask 077
[[ "${GITHUB_ACTIONS:-}" == true && "${GITHUB_REPOSITORY:-}" == macmann/Marketplace ]]
work=$(mktemp -d)
export STAGING_DB_PASSWORD=$(openssl rand -hex 32)
echo "::add-mask::$STAGING_DB_PASSWORD"
export DATABASE_URL="postgres://staging:$STAGING_DB_PASSWORD@db:5432/zaysine_staging" REDIS_URL=redis://cache:6379 APP_URL=https://staging.zaysine.online
export MARKETPLACE_WEB_IMAGE=wl-drill-web MARKETPLACE_TOOLS_IMAGE=wl-drill-tools
compose(){ docker compose -p prod01drill --env-file /dev/null -f compose.staging.yaml "$@"; }
trap 'docker rm -f p01proxy 2>/dev/null || true; compose down --volumes; docker rm -f p01restore 2>/dev/null || true' EXIT
docker build --target tools -t "$MARKETPLACE_TOOLS_IMAGE" .
docker build --target runner -t "$MARKETPLACE_WEB_IMAGE" .
time compose up -d --wait --wait-timeout 240
compose run --rm --no-deps migrate
operator(){ compose run --rm --no-deps operator "$@"; }
operator npm run db:seed
operator node --import tsx scripts/staging.ts init --authorize-fictional-data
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
docker compose -p prod01drill --env-file /dev/null -f compose.staging.yaml -f "$work/hosts.yaml" run --rm --no-deps -v "$work/cert:/tmp/ca.crt:ro" -e NODE_EXTRA_CA_CERTS=/tmp/ca.crt operator node --import tsx scripts/staging.ts smoke --authorize-fictional-data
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
