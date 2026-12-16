#!/bin/sh
set -eu

# Render's current service has only POSTGRES_PRISMA_URL. Prisma requires a
# directUrl at schema load time, so use the configured Prisma URL as a safe
# fallback for the startup migration when the optional direct URL is absent.
if [ -z "${POSTGRES_URL_NON_POOLING:-}" ] && [ -n "${POSTGRES_PRISMA_URL:-}" ]; then
  export POSTGRES_URL_NON_POOLING="$POSTGRES_PRISMA_URL"
fi

npx prisma migrate deploy
exec node server.js
