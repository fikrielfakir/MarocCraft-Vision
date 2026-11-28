#!/usr/bin/env bash
# docker compose with the right files for this server. Usage (from anywhere):
#   deploy/hostinger/dc.sh ps | logs -f api | exec api python manage.py createsuperuser | restart api
# SMALL_VPS=true in .env.prod (set by setup.sh on < 6 GB RAM) adds the KVM 1 override.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT"
FILES=(-f docker-compose.prod.yml)
if grep -qs '^SMALL_VPS=true' .env.prod; then
  FILES+=(-f deploy/hostinger/docker-compose.small.yml)
fi
exec docker compose "${FILES[@]}" --env-file .env.prod "$@"
