#!/usr/bin/env bash
# Sets up Sentinel AI on an Ubuntu server, or updates it. Safe to run again.
# Usage: sudo ./deploy/setup.sh your-domain.example.com
set -euo pipefail
cd "$(dirname "$0")/.."

say() { printf '\n==> %s\n' "$*"; }
stop() { printf 'Error: %s\n' "$*" >&2; exit 1; }

domain=${1:-}
[[ $domain =~ ^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$ ]] || stop 'Give your domain, for example: sudo ./deploy/setup.sh sentinel.example.com'
[[ $EUID -eq 0 ]] || stop 'Run this with sudo.'
command -v apt-get > /dev/null || stop 'This script needs Ubuntu 22.04 or newer.'
getent ahosts "$domain" > /dev/null || stop "$domain has no DNS record yet. Point it at this server first, then try again."
memory_mb=$(free -m | awk '/^(Mem|Swap):/ { total += $2 } END { print total }')
((memory_mb >= 1700)) || stop "Building the app needs about 2 GB of memory and this server has $memory_mb MB. Add swap first: see docs/deploy.md."
# A trial on localhost stays reachable from this machine only.
bind='' clashes='.'
if [[ $domain == localhost ]]; then
  bind=127.0.0.1: clashes='^(127[.]0[.]0[.]1|0[.]0[.]0[.]0|[*]|[[]::[]]):'
fi
# Docker itself holds these ports when this is an update.
port_users=$(ss -Hltnp 'sport = :80 or sport = :443' | awk -v clashes="$clashes" '$4 ~ clashes && !/docker-proxy/')
[[ -z $port_users ]] || stop "Another program already uses port 80 or 443. Stop it first, then try again:
$port_users"

say 'Installing Docker and Python (downloads about 110 MB)'
# A new server often updates itself after its first start, which locks apt.
apt_get() { DEBIAN_FRONTEND=noninteractive apt-get -q -o DPkg::Lock::Timeout=600 -o Acquire::Retries=3 "$@"; }
refresh_packages() {
  for _ in {1..60}; do
    apt_get update && return
    echo 'Ubuntu may still be updating itself. Trying again in 10 seconds.'
    sleep 10
  done
  return 1
}
packages=(python3-venv curl openssl)
docker compose version > /dev/null 2>&1 || packages+=(docker.io docker-compose-v2 docker-buildx)
refresh_packages || stop 'Ubuntu could not refresh its package list. The messages above say why.'
apt_get install -y "${packages[@]}"

say 'Writing settings to .env'
umask 077
[[ -f .env ]] || cp .env.example .env
chmod 600 .env
setting() { sed -n "s/^$1=//p" .env | tail -n 1; }
set_setting() {
  sed -i "/^$1=/d" .env
  printf '%s=%s\n' "$1" "$2" >> .env
}
for name in POSTGRES_PASSWORD JWT_SECRET SESSION_SECRET; do
  [[ -n $(setting "$name") ]] || set_setting "$name" "$(openssl rand -hex 32)"
done
set_setting DOMAIN "$domain"
set_setting APP_URL "https://$domain"
# Only this server can reach the app without HTTPS.
set_setting APP_PORT 127.0.0.1:8080
set_setting HTTP_PORT "${bind}80"
set_setting HTTPS_PORT "${bind}443"
set_setting COMPOSE_FILE docker-compose.yml:docker-compose.https.yml
[[ -n $(setting DEMO_LOGIN) ]] || set_setting DEMO_LOGIN true

say 'Building and starting the app (a few minutes the first time)'
docker compose up --build --detach --wait --wait-timeout 300

if [[ $(setting DEMO_LOGIN) == true ]]; then
  say 'Monitoring this server in the public demo'
  key=$(docker compose exec -T backend node scripts/add-demo-server.js 'Cloud server')
  umask 022
  install -d /opt/sentinel-agent
  install -m 644 agent/sentinel_agent.py agent/requirements.txt /opt/sentinel-agent/
  [[ -x /opt/sentinel-agent/venv/bin/pip ]] || python3 -m venv /opt/sentinel-agent/venv
  /opt/sentinel-agent/venv/bin/pip install --quiet --disable-pip-version-check -r /opt/sentinel-agent/requirements.txt
  install -m 600 /dev/null /etc/sentinel-agent.env
  printf 'SENTINEL_URL=http://127.0.0.1:8080\nSENTINEL_API_KEY=%s\n' "$key" > /etc/sentinel-agent.env
  install -m 644 deploy/sentinel-agent.service /etc/systemd/system/
  systemctl daemon-reload
  systemctl enable --quiet sentinel-agent
  systemctl restart sentinel-agent
fi

say 'Waiting for the HTTPS certificate'
insecure=()
[[ $domain == localhost ]] && insecure=(--insecure)
for _ in {1..30}; do
  if curl -fsS "${insecure[@]}" --max-time 5 "https://$domain/health" > /dev/null 2>&1; then
    say "Ready: https://$domain"
    exit 0
  fi
  sleep 3
done
stop "The app is running, but https://$domain does not answer. Check that the domain points at this server and that ports 80 and 443 are open, then look at: sudo docker compose logs https"
