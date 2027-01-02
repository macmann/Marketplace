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
if [[ "${FACTORY_TEST:-}" == load ]]; then
  FACTORY_ENABLED=true BUILD_DAILY_LIMIT=150 node --import tsx scripts/factory-load.ts
  exit
fi
certs="$RUNNER_TEMP/certs"
mkdir -m 700 "$certs"
export NODE_EXTRA_CA_CERTS="$certs/public.crt"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -keyout "$certs/private.key" -out "$NODE_EXTRA_CA_CERTS" -subj '/CN=localhost' -addext 'subjectAltName=IP:127.0.0.1' 2>/dev/null
python3 -m venv "$RUNNER_TEMP/s3env"
"$RUNNER_TEMP/s3env/bin/pip" install -q "moto[server]==5.1.12"
"$RUNNER_TEMP/s3env/bin/moto_server" -H 127.0.0.1 -p 9000 -c "$NODE_EXTRA_CA_CERTS" -k "$certs/private.key" >/dev/null 2>&1 &
s3pid=$!
trap 'kill "$s3pid"' EXIT
curl -sS --retry 10 --retry-connrefused --cacert "$NODE_EXTRA_CA_CERTS" "$BUILD_ENDPOINT/" -o /dev/null
if [[ "${FACTORY_TEST:-}" == yes ]]; then source scripts/factory-fixture.sh; else node --import tsx scripts/transfer-fixture.ts; fi
