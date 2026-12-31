#!/usr/bin/env bash
#
# POE backup: dumps the Postgres database AND the uploaded PDFs, timestamped,
# with retention. Run it on the server (prod and/or staging).
#
# What it backs up:
#   1. The database  -> pg_dump custom-format file  (portable, restores anywhere)
#   2. The uploads   -> tar.gz of UPLOAD_DIR          (the PDFs, which are NOT in RDS)
#
# Usage (from the frontend dir, so it can read .env):
#   ./scripts/backup.sh
#
# Config via env (or just rely on the app's .env):
#   BACKUP_DIR   where to write backups      (default: $HOME/poe-backups)
#   RETAIN_DAYS  delete backups older than N (default: 14)
#   DATABASE_URL / UPLOAD_DIR come from .env if present.
#
# IMPORTANT: copy these backups OFF the server (S3 / another host) — a backup
# that only lives on the same server dies with the server. See the commented
# "off-server copy" line near the bottom, and RECOVERY.md.

set -euo pipefail

# Load the app's .env (DATABASE_URL, UPLOAD_DIR) if we're run from the frontend dir.
if [ -f ".env" ]; then set -a; . ./.env; set +a; fi

BACKUP_DIR="${BACKUP_DIR:-$HOME/poe-backups}"
RETAIN_DAYS="${RETAIN_DAYS:-14}"
UPLOAD_DIR="${UPLOAD_DIR:-static/uploads}"
STAMP="$(date +%Y%m%d-%H%M%S)"

if [ -z "${DATABASE_URL:-}" ]; then echo "ERROR: DATABASE_URL not set (run from the frontend dir, or export it)."; exit 1; fi
mkdir -p "$BACKUP_DIR"

echo "[$(date)] POE backup starting -> $BACKUP_DIR"

# 1) Database — custom format (-Fc) so pg_restore can do selective/parallel restore.
DB_FILE="$BACKUP_DIR/poe-db-$STAMP.dump"
echo "  - dumping database..."
pg_dump "$DATABASE_URL" -Fc -f "$DB_FILE"
echo "    wrote $DB_FILE ($(du -h "$DB_FILE" | cut -f1))"

# 2) Uploaded PDFs.
if [ -d "$UPLOAD_DIR" ]; then
  UP_FILE="$BACKUP_DIR/poe-uploads-$STAMP.tar.gz"
  echo "  - archiving uploads ($UPLOAD_DIR)..."
  tar -czf "$UP_FILE" -C "$(dirname "$UPLOAD_DIR")" "$(basename "$UPLOAD_DIR")"
  echo "    wrote $UP_FILE ($(du -h "$UP_FILE" | cut -f1))"
else
  echo "  - WARNING: UPLOAD_DIR '$UPLOAD_DIR' not found; skipping uploads archive."
fi

# 3) Retention: delete backups older than RETAIN_DAYS.
echo "  - pruning backups older than ${RETAIN_DAYS} days..."
find "$BACKUP_DIR" -name 'poe-db-*.dump'      -mtime +"$RETAIN_DAYS" -delete
find "$BACKUP_DIR" -name 'poe-uploads-*.tar.gz' -mtime +"$RETAIN_DAYS" -delete

# 4) OFF-SERVER COPY (recommended). Uncomment and set a destination:
#   aws s3 cp "$DB_FILE" "s3://YOUR-BACKUP-BUCKET/poe/" && \
#   aws s3 cp "$UP_FILE" "s3://YOUR-BACKUP-BUCKET/poe/"
# or: rsync the $BACKUP_DIR to another host.

echo "[$(date)] POE backup done."
