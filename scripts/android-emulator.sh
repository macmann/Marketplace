#!/usr/bin/env bash
# The app protects its window. Assert public content through accessibility.
set -euo pipefail
adb reverse tcp:3030 tcp:3030
if [[ "${CHECKOUT_ENABLED:-}" == true ]]; then node --import tsx scripts/order-check.ts --setup; fi
launch() {
  local package="online.zaysine.shops.$1.preview"
  adb install -r "$(find "$BUILD_DIRECTORY" -name "$1-preview-$2.apk")"
  adb shell am start -S -W -n "$package/online.zaysine.customer.MainActivity"
  for _ in {1..20}; do
    if adb shell uiautomator dump /sdcard/screen.xml >/dev/null &&
      adb exec-out cat /sdcard/screen.xml >"$RUNNER_TEMP/screen.xml" &&
      grep -Fq "$3" "$RUNNER_TEMP/screen.xml" && ! grep -Fq "$4" "$RUNNER_TEMP/screen.xml"; then
      echo "Verified $package version $2"
      return 0
    fi
    sleep 1
  done
  return 1
}
launch goldenrose 1 "Golden Rose Fashion" "Nova Tech"
python3 scripts/android-account.py login
adb shell run-as online.zaysine.shops.goldenrose.preview touch upgrade-check
launch novatech 1 "Nova Tech" "Golden Rose Fashion"
launch goldenrose 2 "Golden Rose Fashion" "Nova Tech"
adb shell run-as online.zaysine.shops.goldenrose.preview test -f upgrade-check
python3 scripts/android-account.py restore
node --input-type=module <<'JS'
import pg from 'pg'
const db = new pg.Client({connectionString:process.env.DATABASE_URL})
await db.connect()
const {rowCount}=await db.query(`SELECT s.id FROM mobile_sessions s JOIN users u ON u.id=s.user_id JOIN mobile_applications a ON a.id=s.application_id WHERE u.email='ordinary@wl.invalid' AND a.identifier='online.zaysine.shops.goldenrose' AND s.revoked_at IS NULL AND s.expires_at>now() AND EXISTS(SELECT FROM mobile_spent_refresh r WHERE r.session_id=s.id)`)
await db.end()
if(rowCount!==1)throw Error('Missing active rotated session')
JS
if [[ "${CATALOGUE_ENABLED:-}" == true ]]; then
  adb shell am start -S -W -n online.zaysine.shops.goldenrose.preview/online.zaysine.customer.MainActivity
  sleep 3
  node --import tsx scripts/catalogue-check.ts --live
  python3 scripts/android-catalogue.py 32000
  if [[ "${CHECKOUT_ENABLED:-}" == true ]]; then
    python3 scripts/android-order.py || { adb logcat -d -s Checkout:W AndroidRuntime:E | grep -E "Checkout|online.zaysine.customer|FATAL EXCEPTION"; exit 1; }
    adb shell am start -S -W -n online.zaysine.shops.goldenrose.preview/online.zaysine.customer.MainActivity
    sleep 3
  fi
  node --import tsx scripts/catalogue-check.ts --change
  curl -fsS http://localhost:3030/api/v1/health >/dev/null
  python3 scripts/android-catalogue.py 45000
fi
if [[ -n "${RC_DIRECTORY:-}" ]]; then bash scripts/rc-emulator.sh; fi
