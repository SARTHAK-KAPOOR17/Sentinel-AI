#!/usr/bin/env bash
# Replaces all data with a backup. What was there before stays in the database "replaced"
# until the next time.
# Usage: sudo ./deploy/restore.sh backups/<file>.dump
set -euo pipefail
cd "$(dirname "$0")/.."
. deploy/common.sh
need_root
[[ -f ${1:-} ]] || stop "Give the file to restore. These are there:
$(ls backups 2> /dev/null)"

say "Reading $1"
copy_backup_into restored "$1"

say 'Replacing the data'
compose stop backend
sql postgres 'DROP DATABASE IF EXISTS replaced WITH (FORCE)'
sql postgres 'ALTER DATABASE sentinel_ai RENAME TO replaced'
sql postgres 'ALTER DATABASE restored RENAME TO sentinel_ai'
# The cache still knows the old data. It keeps nothing when it starts again.
compose restart cache
compose up --no-build --detach --wait --wait-timeout 180 backend

say "The data of $1 is back."
