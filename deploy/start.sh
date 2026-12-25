#!/usr/bin/env bash
# Starts the version in this folder, and fails if it does not work. Safe to run again.
# Usage: sudo ./deploy/start.sh
set -euo pipefail
cd "$(dirname "$0")/.."
. deploy/common.sh
need_root

compose up --no-build --detach --remove-orphans --wait --wait-timeout 180
version=$(setting VERSION)
answer=$(curl -fsS --max-time 10 http://127.0.0.1:8080/health)
[[ $answer == *"\"version\":\"$version\""* ]] || stop "Version $version was started, but this one answers: $answer"

# The jobs that run regularly. setup.sh switches them on.
for file in deploy/systemd/*; do
  sed "s|@PROJECT@|$PWD|g" "$file" > "/etc/systemd/system/${file##*/}"
  chmod 644 "/etc/systemd/system/${file##*/}"
done
systemctl daemon-reload

# The agent on this server. Its readings wait in memory, so it is only started anew if
# something has changed.
agent=/opt/sentinel-agent
if ! cmp -s agent/sentinel_agent.py $agent/sentinel_agent.py || ! cmp -s agent/requirements.txt $agent/requirements.txt; then
  umask 022
  install -d $agent
  [[ -x $agent/venv/bin/pip ]] || python3 -m venv $agent/venv
  $agent/venv/bin/pip install --quiet --disable-pip-version-check -r agent/requirements.txt
  install -m 644 agent/sentinel_agent.py agent/requirements.txt $agent/
  systemctl try-restart sentinel-agent
fi
