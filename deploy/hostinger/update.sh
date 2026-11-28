#!/usr/bin/env bash
# Deploy the latest code: git pull, rebuild, restart, check health.  bash deploy/hostinger/update.sh
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
dc() { bash "$ROOT/deploy/hostinger/dc.sh" "$@"; }
cd "$ROOT"

git pull --ff-only
dc up -d --build --remove-orphans
docker image prune -f >/dev/null

for i in $(seq 1 60); do
  if dc exec -T api curl -fsS http://localhost:8000/api/v1/health/; then echo; exit 0; fi
  sleep 10
done
dc logs --tail 80 api
echo "L'API ne répond pas après la mise à jour." >&2
exit 1
