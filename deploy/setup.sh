#!/usr/bin/env bash
# Sets up Sentinel AI on an Ubuntu server. Safe to run again, for example with another
# domain or after changing .env.
# Usage: sudo ./deploy/setup.sh your-domain.example.com [--build]
#   --build  Builds the app from this folder and leaves updates to you. Without it, the
#            server runs the newest tested version, and fetches later ones by itself.
set -euo pipefail
cd "$(dirname "$0")/.."
. deploy/common.sh

domain=${1:-} mode=${2:-}
[[ $domain =~ ^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$ ]] || stop 'Give your domain, for example: sudo ./deploy/setup.sh sentinel.example.com'
[[ -z $mode || $mode == --build ]] || stop "Unknown option: $mode"
need_root
[[ $(uname -m) == x86_64 || $mode == --build ]] || stop 'The tested versions are made for x86-64 processors. Add --build to build one for yours.'
command -v apt-get > /dev/null || stop 'This script needs Ubuntu 22.04 or newer.'
getent ahosts "$domain" > /dev/null || stop "$domain has no DNS record yet. Point it at this server first, then try again."
memory_mb=$(free -m | awk '/^(Mem|Swap):/ { total += $2 } END { print total }')
((memory_mb >= 1700)) || stop "This needs about 2 GB of memory and the server has $memory_mb MB. Add swap first: see docs/deploy.md."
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
[[ -f .env ]] || install -m 600 .env.example .env
chmod 600 .env
for name in POSTGRES_PASSWORD JWT_SECRET; do
  [[ -n $(setting "$name") ]] || set_setting "$name" "$(openssl rand -hex 32)"
done
set_setting DOMAIN "$domain"
set_setting APP_URL "https://$domain"
# Only this server can reach the app without HTTPS.
set_setting APP_PORT 127.0.0.1:8080
set_setting HTTP_PORT "${bind}80"
set_setting HTTPS_PORT "${bind}443"
set_setting COMPOSE_FILE docker-compose.yml:docker-compose.server.yml
[[ -n $(setting DEMO_LOGIN) ]] || set_setting DEMO_LOGIN true
[[ -n $(setting IMAGES) ]] || set_setting IMAGES ghcr.io/sarthak-kapoor17/sentinel-ai

if [[ $mode == --build ]]; then
  say 'Building and starting the app (a few minutes the first time)'
  set_setting VERSION "$(as_owner git rev-parse HEAD)"
  docker compose build
  ./deploy/start.sh
  systemctl disable --quiet --now sentinel-update.timer
else
  ./deploy/update.sh
  # Also when there was no newer version: the settings may have changed.
  ./deploy/start.sh
  systemctl enable --quiet --now sentinel-update.timer
fi
systemctl enable --quiet --now sentinel-backup.timer

if [[ $(setting DEMO_LOGIN) == true ]]; then
  say 'Monitoring this server in the public demo'
  key=$(docker compose exec -T backend node scripts/add-demo-server.js 'Cloud server' < /dev/null)
  install -m 600 /dev/null /etc/sentinel-agent.env
  printf 'SENTINEL_URL=http://127.0.0.1:8080\nSENTINEL_API_KEY=%s\n' "$key" > /etc/sentinel-agent.env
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
