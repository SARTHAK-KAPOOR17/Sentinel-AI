#!/usr/bin/env bash
# Tries updates, broken versions, going back, and backups on a server that was set up
# with "sudo ./deploy/setup.sh localhost --build". GitHub does this for every change.
# Usage: sudo ./deploy/test.sh
set -euo pipefail
cd "$(dirname "$0")/.."
. deploy/common.sh
need_root
[[ $(setting DOMAIN) == localhost ]] || stop 'Run this only on a trial server, because it changes the data.'

registry=localhost:5000/sentinel-ai
first=$(setting VERSION)
running_version() { curl -fsS http://127.0.0.1:8080/health | grep -oE '[0-9a-f]{40}'; }
expect() {
  [[ $2 == "$3" ]] || stop "$1: expected \"$3\", but got \"$2\"."
  echo "ok: $1"
}
expect_failure() {
  local title=$1
  shift
  if "$@"; then stop "$title: this should have failed."; fi
  echo "ok: $title"
}

# Offers the changed files as the newest version, as GitHub does after all tests.
publish() {
  as_owner git add backend
  as_owner git -c user.name=Test -c user.email=test@example.test commit --quiet --allow-empty --message "$1"
  as_owner git push --quiet --force origin HEAD:refs/heads/main
  published=$(as_owner git rev-parse HEAD)
  VERSION=$published compose build --quiet backend web
  VERSION=$published compose push --quiet backend web
  docker tag "$registry-web:$published" "$registry-web:latest"
  docker push --quiet "$registry-web:latest" > /dev/null
  as_owner git checkout --quiet --detach "$(setting VERSION)"
}

say 'Preparing a registry and a repository for the test'
rm -f backups/*.dump
docker rm --force test-registry > /dev/null 2>&1
docker run --quiet --detach --name test-registry --publish 127.0.0.1:5000:5000 registry:3 > /dev/null
origin=$(as_owner mktemp -d)
as_owner git clone --quiet --bare . "$origin"
as_owner git remote set-url origin "$origin"
for part in backend web; do docker tag "$(setting IMAGES)-$part:$first" "$registry-$part:$first"; done
set_setting IMAGES $registry
./deploy/start.sh

say 'A new version'
publish 'Works'
good=$published
# As the timer does it.
systemctl start sentinel-update
expect 'the new version runs' "$(running_version)" "$good"
expect 'the data was saved before' "$(find backups -name '*.dump' | wc -l)" 1
expect 'nothing happens without a newer version' "$(./deploy/update.sh)" 'Nothing to do.'

say 'A version that does not start'
as_owner sed -i '1i process.exit(1);' backend/server.js
publish 'Does not start'
expect_failure 'the update reports it' ./deploy/update.sh
expect 'the version before runs again' "$(running_version)" "$good"
expect 'it is not tried again' "$(./deploy/update.sh)" 'Nothing to do.'

say 'A version that cannot use the data'
as_owner tee backend/migrations/999_broken.sql <<< 'SELECT no_such_column FROM users;' > /dev/null
publish 'Cannot use the data'
container=$(docker compose ps --quiet backend)
expect_failure 'the update reports it' ./deploy/update.sh
expect 'the present version never stopped' "$(docker compose ps --quiet backend)" "$container"

say 'Going back by hand'
./deploy/update.sh previous
expect 'the first version runs' "$(running_version)" "$first"
expect 'it stays' "$(./deploy/update.sh)" 'Nothing to do.'

say 'Restoring a backup'
servers=$(sql sentinel_ai 'SELECT count(*) FROM servers')
systemctl start sentinel-backup
saved=$(find backups -name '*.dump' | sort | tail -n 1)
expect 'the site knows when its data was saved' "$(curl -fsS http://127.0.0.1:8080/health/ready | grep -c "\"lastBackup\":\"$(date -u +%Y-%m-%dT%H)")" 1
sql sentinel_ai 'DELETE FROM servers'
./deploy/restore.sh "$saved"
expect 'the deleted servers are back' "$(sql sentinel_ai 'SELECT count(*) FROM servers')" "$servers"

docker rm --force test-registry > /dev/null
say 'All of it works.'
