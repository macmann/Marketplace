#!/usr/bin/env bash
set -euo pipefail
test "${GITHUB_ACTIONS:-}" = true
export DATABASE_URL=postgres://postgres@127.0.0.1:5494/zaysine_staging REDIS_URL=redis://127.0.0.1:6379
export DEPLOYMENT_ENV=staging APP_URL=https://staging.zaysine.online MOBILE_API_ORIGIN=https://staging.zaysine.online PLATFORM_ROOT_DOMAIN=staging.zaysine.online COOKIE_SECURE=true REDIS_KEY_PREFIX=zaysine-staging
export WHITE_LABEL_ENABLED=true MOBILE_API_ENABLED=true CATALOGUE_ENABLED=true ORDER_MANAGEMENT_ENABLED=true CHECKOUT_ENABLED=true MARKETPLACE_ENABLED=true MARKETPLACE_CHECKOUT_ENABLED=true MARKET_ANALYTICS_ENABLED=true MERCHANT_APP_ENABLED=true POS_LITE_ENABLED=true GUEST_CHECKOUT_ENABLED=true PAYMENT_EVIDENCE_ENABLED=true
export STAGING_ACCOUNTS="$RUNNER_TEMP/accounts.json" UPLOAD_DIR="$RUNNER_TEMP/uploads"
npm run db:migrate
npm run db:seed
node --import tsx scripts/staging.ts init --authorize-fictional-data
export STUDIO_HOSTED=true BUILD_PROVIDER=github BUILD_REF=main BUILD_COMMIT="$GITHUB_SHA" BUILD_GITHUB_TOKEN=fixture BUILD_STORAGE=s3 BUILD_BUCKET=fixture BUILD_REGION=us-east-1 BUILD_PATH_STYLE=true BUILD_ENDPOINT=https://127.0.0.1:9000 BUILD_ACCESS_KEY=fixture BUILD_SECRET_KEY=fixture-disposable BUILD_CONCURRENCY=1
certs="$RUNNER_TEMP/certs"
mkdir -m 700 "$certs"
export NODE_EXTRA_CA_CERTS="$certs/public.crt"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -keyout "$certs/private.key" -out "$NODE_EXTRA_CA_CERTS" -subj '/CN=localhost' -addext 'subjectAltName=IP:127.0.0.1' 2>/dev/null
docker run --rm -d --name fixture-minio -p 127.0.0.1:9000:9000 -v "$certs:/certs" -e MINIO_ROOT_USER="$BUILD_ACCESS_KEY" -e MINIO_ROOT_PASSWORD="$BUILD_SECRET_KEY" minio/minio:RELEASE.2025-09-07T16-13-09Z server /data --certs-dir /certs
trap 'docker stop fixture-minio' EXIT
curl -fsS --retry 10 --retry-connrefused --cacert "$NODE_EXTRA_CA_CERTS" "$BUILD_ENDPOINT/minio/health/live"
node --import tsx scripts/transfer-fixture.ts
