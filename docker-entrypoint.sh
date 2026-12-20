#!/bin/sh
set -e

# Resolve persistent data directory: prefer Railway Volume, then GOSIP_DATA_DIR, then /app/data
DATA_DIR="${RAILWAY_VOLUME_MOUNT_PATH:-${GOSIP_DATA_DIR:-/app/data}}"
export GOSIP_DATA_DIR="$DATA_DIR"
mkdir -p "$DATA_DIR"

TARGET_DB_URL="file:$DATA_DIR/gosip.db"

if [ -n "$RAILWAY_VOLUME_MOUNT_PATH" ]; then
  # Always pin SQLite inside the mounted Railway Volume so a stale/relative DATABASE_URL env var
  # (e.g. file:../../data/gosip.db copied from local .env) can never write to ephemeral disk.
  if [ -n "$DATABASE_URL" ] && [ "$DATABASE_URL" != "$TARGET_DB_URL" ]; then
    echo "[gosip] Overriding DATABASE_URL ($DATABASE_URL) -> $TARGET_DB_URL to keep DB inside Railway Volume ($RAILWAY_VOLUME_MOUNT_PATH)."
  fi
  export DATABASE_URL="$TARGET_DB_URL"
elif [ -z "$DATABASE_URL" ]; then
  export DATABASE_URL="$TARGET_DB_URL"
else
  case "$DATABASE_URL" in
    file:/*)
      # Absolute SQLite path explicitly provided
      ;;
    file:*)
      # Relative file: path inside container — normalize into DATA_DIR
      echo "[gosip] Normalizing relative DATABASE_URL ($DATABASE_URL) -> $TARGET_DB_URL"
      export DATABASE_URL="$TARGET_DB_URL"
      ;;
  esac
fi

if [ -n "$RAILWAY_ENVIRONMENT" ] && [ -z "$RAILWAY_VOLUME_MOUNT_PATH" ]; then
  echo "[gosip] CRITICAL WARNING: No Railway Volume is mounted!"
  echo "[gosip] Your database at $DATA_DIR/gosip.db is on ephemeral storage and WILL BE WIPED on every redeploy."
  echo "[gosip] Fix: Railway Dashboard -> Service -> Volumes -> Add Volume -> Mount Path: /app/data"
fi

if [ -f "$DATA_DIR/gosip.db" ]; then
  DB_SIZE=$(wc -c < "$DATA_DIR/gosip.db" | tr -d ' ')
  echo "[gosip] Found existing database at $DATA_DIR/gosip.db (${DB_SIZE} bytes)"
else
  echo "[gosip] Creating new database at $DATA_DIR/gosip.db"
fi

node scripts/restore.mjs
echo "[gosip] Syncing Prisma schema (no data loss)..."
npx prisma db push --skip-generate

echo "[gosip] Starting Next.js server..."
exec ./node_modules/.bin/next start
