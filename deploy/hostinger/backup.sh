#!/usr/bin/env bash
# Daily backup: PostgreSQL dump + product photos, kept 14 days in /opt/maroccraft/backups (or $BACKUP_DIR).
#   bash deploy/hostinger/backup.sh
# Cron (03:00 every night):
#   echo '0 3 * * * root bash /opt/maroccraft/deploy/hostinger/backup.sh >> /var/log/maroccraft-backup.log 2>&1' > /etc/cron.d/maroccraft-backup
# Copy the backups off the VPS too (Hostinger also offers weekly VPS snapshots in hPanel).
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
dc() { bash "$ROOT/deploy/hostinger/dc.sh" "$@"; }
DEST="${BACKUP_DIR:-$ROOT/backups}"
STAMP=$(date +%Y%m%d-%H%M)
mkdir -p "$DEST"
cd "$ROOT"
set -a; . ./.env.prod; set +a

dc exec -T db pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --clean --if-exists | gzip > "$DEST/db-$STAMP.sql.gz"
dc exec -T api tar -C /data -czf - media > "$DEST/media-$STAMP.tgz"
find "$DEST" -name 'db-*.sql.gz' -mtime +14 -delete
find "$DEST" -name 'media-*.tgz' -mtime +14 -delete
echo "$(date -Is) backup ok: $(du -sh "$DEST/db-$STAMP.sql.gz" "$DEST/media-$STAMP.tgz" | tr '\n' ' ')"
