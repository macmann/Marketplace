#!/usr/bin/env bash
# Run only after disposable store-fixtures and android-demo. Refuse an existing workspace.
set -euo pipefail
umask 077
: "${RC_DIRECTORY:?}" "${BUNDLETOOL:?}"
[[ "$RC_DIRECTORY" == /* && "$RC_DIRECTORY" != "$PWD"/* ]]
mkdir -m 700 "$RC_DIRECTORY"
node --import tsx scripts/rc-input.ts
node -e 'console.log(crypto.randomUUID())' >"$RC_DIRECTORY/merchant-id"
for shop in goldenrose novatech merchant; do
  python3 scripts/rc-test.py init "$shop" 14
  for code in 14 15; do
    scripts/rc-build.sh "$shop" "$code"
    python3 scripts/rc-test.py sign "$shop" "$code"
  done
  if python3 scripts/rc-test.py sign "$shop" 15; then exit 1; fi
done
