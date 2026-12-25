#!/usr/bin/env bash
# Moves this server to the newest version that has passed all tests, or to a given one.
# If the new version does not work, the present one comes back. A timer runs this every
# five minutes.
# Usage: sudo ./deploy/update.sh [previous | <version>]
set -euo pipefail
cd "$(dirname "$0")/.."
. deploy/common.sh

# Every tested version is a pair of images, named after its commit. "latest" is the
# newest one, and carries its commit as a label.
newest_version() {
  local image
  image=$(setting IMAGES)-web:latest
  docker pull --quiet "$image" > /dev/null &&
    docker image inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' "$image"
}

# From here on, docker compose uses this version. It only becomes the one in .env when
# it starts.
prepare() {
  as_owner git checkout --quiet --detach "$1"
  export VERSION=$1
}
start() {
  set_setting VERSION "$VERSION"
  ./deploy/start.sh
}

has_data() { [[ -n $(docker volume ls --quiet --filter name=^sentinel-ai_db-data$) ]]; }

remove_old_images() {
  docker image ls --filter "reference=$(setting IMAGES)-*" --format '{{.Repository}}:{{.Tag}}' |
    { grep -vE ":(latest|$(setting VERSION)|$(setting PREVIOUS_VERSION))$" || true; } | xargs -r docker image rm
  docker image prune --force
}

main() {
  need_root
  exec 9> /run/sentinel-update.lock
  flock --nonblock 9 || stop 'Another update is running.'

  local wanted=${1:-} current newest rejected commit
  current=$(setting VERSION)
  rejected=$(setting REJECTED_VERSION)
  newest=$(newest_version) || newest=''
  if [[ -z $wanted ]]; then
    [[ -n $newest ]] || stop 'The newest version could not be looked up. Trying again later may help.'
    [[ $newest != "$current" && $newest != "$rejected" ]] || { echo 'Nothing to do.'; return; }
    wanted=$newest
  else
    [[ $wanted != previous ]] || wanted=$(setting PREVIOUS_VERSION)
    [[ -n $wanted ]] || stop 'There is no previous version.'
    # A version that was chosen by hand stays until there is a newer one than today.
    rejected=${newest:-$current}
  fi
  as_owner git fetch --quiet origin
  commit=$(as_owner git rev-parse --verify --quiet "$wanted^{commit}") || stop "There is no version $wanted."
  wanted=$commit

  # Until the new version starts, the present one keeps running and nothing changes.
  give_up() {
    [[ -z $current ]] || prepare "$current"
    stop "$* Nothing has changed."
  }
  say "Fetching version ${wanted:0:7}"
  prepare "$wanted"
  compose pull --ignore-buildable || echo 'Keeping the database, cache and proxy that are here.'
  compose pull --policy missing backend web || give_up 'It could not be downloaded.'

  if has_data; then
    say 'Backing up the data, and trying the new version on a copy of it'
    compose up --no-recreate --detach --wait db
    ./deploy/backup.sh --keep-copy || give_up 'The data could not be backed up.'
    local works=yes
    compose run --rm --no-deps -T --env DB_NAME=copy backend node scripts/migrate.js < /dev/null || works=no
    in_database dropdb --username sentinel --force copy < /dev/null
    if [[ $works == no ]]; then
      set_setting REJECTED_VERSION "$wanted"
      give_up "Version ${wanted:0:7} cannot use the data, and will not be tried again."
    fi
  fi

  say "Starting version ${wanted:0:7}"
  if ! start; then
    docker compose logs --no-color --tail 40 backend web
    set_setting REJECTED_VERSION "$wanted"
    [[ -n $current ]] || stop "Version ${wanted:0:7} does not work."
    say "Version ${wanted:0:7} does not work. Going back to ${current:0:7}"
    prepare "$current"
    start
    stop "Version ${wanted:0:7} did not work, so ${current:0:7} is running again."
  fi

  [[ $rejected != "$wanted" ]] || rejected=''
  set_setting REJECTED_VERSION "$rejected"
  [[ $current == "$wanted" ]] || set_setting PREVIOUS_VERSION "$current"
  remove_old_images > /dev/null || echo 'Some old images could not be removed.'
  say "Version ${wanted:0:7} is running."
}
# Everything above has been read by now, so the update may replace this file.
main "$@"
exit
