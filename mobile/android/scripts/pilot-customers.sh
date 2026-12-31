#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
args=(-PpilotShops=true)
for shop in goldenrose novatech; do
  row=$(node --input-type=module - "$shop" <<'JS'
import pg from 'pg'
const db = new pg.Client({connectionString: process.env.DATABASE_URL})
await db.connect()
try {
 const name=process.argv[2]
 const {rows}=await db.query("SELECT a.id,a.store_id FROM mobile_applications a JOIN stores s ON a.store_id=s.id WHERE s.slug=$1 AND a.identifier=$2 AND a.platform='ANDROID' AND a.audience='CUSTOMER' AND a.status='ACTIVE' AND a.channel='PRODUCTION'",[name,'online.zaysine.shops.'+name])
 if(rows.length!==1) throw Error('Expected one registered fixture')
 console.log(rows[0].id,rows[0].store_id)
} finally { await db.end() }
JS
)
  read -r app store <<<"$row"
  args+=("-P${shop}App=$app" "-P${shop}Store=$store")
done
./gradlew "${args[@]}" :app:assembleGoldenroseDebug :app:assembleNovatechDebug "$@"
