#!/usr/bin/env bash
# Unsigned Android test candidates only. Signing is a separate, offline step.
set -euo pipefail
: "${RC_DIRECTORY:?Private, absolute test directory required}"
[[ "$RC_DIRECTORY" == /* ]]
cd "$(dirname "$0")/../mobile/android"
origin=https://uat.zaysine.invalid
case "${1:-}" in
 merchant)
    ./gradlew --no-configuration-cache :merchant:assembleRelease :merchant:bundleRelease \
     -PrcOrigin="$origin" -PmerchantOrigin="$origin" -PmerchantUuid="$(cat "$RC_DIRECTORY/merchant-id")" -PmerchantCode="${2:-14}";;
 goldenrose|novatech)
    ./gradlew --no-configuration-cache :app:assembleCustomRelease :app:bundleCustomRelease \
      -PrcOrigin="$origin" -PgeneratedShop="$RC_DIRECTORY/$1" -PrcCode="${2:-14}";;
 *) exit 2;;
esac
