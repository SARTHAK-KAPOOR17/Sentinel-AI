# shellcheck shell=bash
# Shared by the scripts in this folder, which all work in the project's main folder.

say() { printf '\n==> %s\n' "$*"; }
stop() { printf 'Error: %s\n' "$*" >&2; exit 1; }
need_root() { [[ $EUID -eq 0 ]] || stop 'Run this with sudo.'; }

# The settings in .env. They hold secrets, so only the administrator may read them.
setting() { sed -n "s/^$1=//p" .env | tail -n 1; }
set_setting() {
  (umask 077; { grep -v "^$1=" .env || true; printf '%s=%s\n' "$1" "$2"; } > .env.new)
  mv .env.new .env
}

# The project's files belong to the person who downloaded them, and stay theirs.
as_owner() { (umask 022; sudo -H -u "$(stat -c %U .)" "$@"); }

compose() { docker compose --progress quiet "$@"; }

in_database() { docker compose exec -T db "$@"; }
sql() { in_database psql --username sentinel --dbname "$1" --quiet --tuples-only --no-align --set ON_ERROR_STOP=1 --command "$2" < /dev/null; }
# Fills the database $1 with the backup $2, and replaces what was in it.
copy_backup_into() {
  in_database dropdb --username sentinel --if-exists --force "$1" < /dev/null 2> /dev/null
  in_database createdb --username sentinel "$1" < /dev/null
  in_database pg_restore --username sentinel --dbname "$1" --no-owner --exit-on-error < "$2"
}
