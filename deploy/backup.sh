#!/usr/bin/env bash
# Saves all data to a file in backups/, and proves that it can be restored. Files older
# than two weeks are deleted. A timer runs this every night.
# Usage: sudo ./deploy/backup.sh [--keep-copy]
set -euo pipefail
cd "$(dirname "$0")/.."
. deploy/common.sh
need_root

file=backups/$(date -u +%Y-%m-%d-%H%M%S).dump
mkdir -p backups
chmod 700 backups
trap 'rm -f "$file.part"' EXIT
(umask 077; in_database pg_dump --username sentinel --format custom sentinel_ai < /dev/null > "$file.part")

copy_backup_into copy "$file.part"
content='an empty database'
if [[ $(sql copy "SELECT to_regclass('users') IS NOT NULL") == t ]]; then
  content=$(sql copy "SELECT format('accounts: %s, servers: %s, readings: %s',
    (SELECT count(*) FROM users), (SELECT count(*) FROM servers), (SELECT count(*) FROM telemetry))")
fi
# An update tries the new version on this copy first.
[[ ${1:-} == --keep-copy ]] || in_database dropdb --username sentinel copy < /dev/null

mv "$file.part" "$file"
# The owner of the project can then download it without being the administrator.
chown --reference=. backups "$file"
find backups -name '*.dump' -mtime +13 -delete
# The site shows this at /health/ready. Before its first update, it has no such table yet.
sql sentinel_ai "INSERT INTO maintenance VALUES ('backup', NOW()) ON CONFLICT (task) DO UPDATE SET finished_at = NOW()" 2> /dev/null || true
echo "Saved $file ($(du -h "$file" | cut -f1)) with $content"
