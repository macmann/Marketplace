#!/bin/sh
set -eu
# Coolify may inject legacy variables. Only the local staging database is allowed.
: "${STAGING_DB_PASSWORD:?Missing staging database password}"
encoded=$(node -p 'encodeURIComponent(process.env.STAGING_DB_PASSWORD)')
export DATABASE_URL="postgres://staging:$encoded@db:5432/zaysine_staging"
unset encoded STAGING_DB_PASSWORD
exec "$@"
