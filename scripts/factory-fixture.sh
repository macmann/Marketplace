#!/usr/bin/env bash
set -euo pipefail
export FACTORY_ENABLED=true
mkdir -p "$RUNNER_TEMP/evidence"
node --import tsx scripts/factory-fixture.ts
