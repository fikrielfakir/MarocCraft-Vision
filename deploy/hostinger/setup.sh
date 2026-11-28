#!/usr/bin/env bash
# First deployment of the MarocCraft Vision API on a Hostinger VPS (Ubuntu 22.04 / 24.04).
#
#   ssh root@<VPS-IP>
#   git clone https://github.com/fikrielfakir/MarocCraft-Vision.git /opt/maroccraft && cd /opt/maroccraft
#   bash deploy/hostinger/setup.sh --domain api.example.ma --email admin@example.ma --demo
#
# Options:
#   --domain D        API domain whose DNS A record points to this VPS (required)
#   --email E         admin e-mail (with --demo: account created by seed_demo)
#   --demo            load the demo catalog + embeddings after the first start
#   --transformers    also install PyTorch + SigLIP/CLIP/DINOv2 (needs KVM 2 or bigger)
#   --skip-dns-check  do not stop when the domain does not resolve to this server yet
#
# Safe to re-run: an existing .env.prod is kept, Docker/swap are only installed when missing.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
dc() { bash "$ROOT/deploy/hostinger/dc.sh" "$@"; }
DOMAIN="" EMAIL="" DEMO=0 TRANSFORMERS=0 SKIP_DNS=0

while [ $# -gt 0 ]; do
  case "$1" in
    --domain) DOMAIN="$2"; shift 2 ;;
    --email) EMAIL="$2"; shift 2 ;;
    --demo) DEMO=1; shift ;;
    --transformers) TRANSFORMERS=1; shift ;;
    --skip-dns-check) SKIP_DNS=1; shift ;;
    -h|--help) sed -n '2,18p' "$0"; exit 0 ;;
    *) echo "Option inconnue : $1" >&2; exit 2 ;;
  esac
done

say() { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m[!] %s\033[0m\n' "$*"; }
die() { printf '\033[1;31m[x] %s\033[0m\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "Lancez ce script en root (ou avec sudo)."
[ -n "$DOMAIN" ] || die "--domain est obligatoire (ex. --domain api.maroccraft.ma)."
cd "$ROOT"

# --- 1. Docker ----------------------------------------------------------------------------------
if ! docker compose version >/dev/null 2>&1; then
  say "Installation de Docker (script officiel get.docker.com)"
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker >/dev/null 2>&1 || true
docker compose version

# --- 2. Memory: swap so TensorFlow never gets OOM-killed during builds / model loading ----------
MEM_MB=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)
if [ -z "$(swapon --show --noheadings)" ]; then
  say "Création d'un fichier d'échange de 4 Go (/swapfile)"
  fallocate -l 4G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=4096
  chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
SMALL=false
if [ "$MEM_MB" -lt 6000 ]; then
  SMALL=true
  warn "RAM ${MEM_MB} Mo : mode petit VPS (pas de worker Celery séparé, MobileNetV2 seul)."
  [ "$TRANSFORMERS" -eq 1 ] && die "--transformers demande au moins 8 Go de RAM (KVM 2)."
fi

# --- 3. Firewall: only add rules when ufw is already active (never lock you out of SSH) ---------
if command -v ufw >/dev/null 2>&1 && ufw status | grep -q "Status: active"; then
  say "Ouverture des ports 80/443 dans ufw"
  ufw allow 80/tcp >/dev/null; ufw allow 443/tcp >/dev/null; ufw allow 443/udp >/dev/null
fi

# --- 4. Ports 80/443 must be free for Caddy (HTTPS) ---------------------------------------------
BUSY=$(ss -ltnpH '( sport = :80 or sport = :443 )' || true)
if grep -qv docker-proxy <<<"$BUSY" && [ -n "$BUSY" ]; then
  echo "$BUSY"
  die "Les ports 80/443 sont pris par un autre programme (Apache, Nginx, panneau...). Libérez-les d'abord."
fi
if grep -q docker-proxy <<<"$BUSY" && ! dc ps --services --status running 2>/dev/null | grep -qx caddy; then
  docker ps --format '{{.Names}}  {{.Ports}}'
  die "Les ports 80/443 sont pris par un autre conteneur Docker (Traefik ? autre projet ?). Arrêtez-le d'abord."
fi

# --- 5. DNS -------------------------------------------------------------------------------------
say "Vérification DNS de $DOMAIN"
SERVER_IPS=$(hostname -I)
DOMAIN_IP=$(getent ahostsv4 "$DOMAIN" | awk 'NR==1 {print $1}' || true)
if [ -z "$DOMAIN_IP" ] || ! grep -qw "$DOMAIN_IP" <<<"$SERVER_IPS"; then
  msg="$DOMAIN pointe vers '${DOMAIN_IP:-rien}', ce serveur a : $SERVER_IPS. Ajoutez un enregistrement A dans hPanel > Domaines > Zone DNS."
  [ "$SKIP_DNS" -eq 1 ] && warn "$msg" || die "$msg (ou relancez avec --skip-dns-check)"
fi

# --- 6. .env.prod -------------------------------------------------------------------------------
ADMIN_PASSWORD=""
if [ ! -f .env.prod ]; then
  say "Création de .env.prod (secrets générés)"
  SECRET=$(openssl rand -hex 40)
  DB_PASSWORD=$(openssl rand -hex 24)
  MODELS="mobilenet_v2_v1,resnet50_v1"
  [ "$SMALL" = true ] && MODELS="mobilenet_v2_v1"
  [ "$TRANSFORMERS" -eq 1 ] && MODELS="$MODELS,siglip_vit_b16_v1"
  cp .env.prod.example .env.prod
  sed -i \
    -e "s|^API_DOMAIN=.*|API_DOMAIN=$DOMAIN|" \
    -e "s|^DJANGO_SECRET_KEY=.*|DJANGO_SECRET_KEY=$SECRET|" \
    -e "s|^DJANGO_ALLOWED_HOSTS=.*|DJANGO_ALLOWED_HOSTS=$DOMAIN|" \
    -e "s|^DJANGO_CSRF_TRUSTED_ORIGINS=.*|DJANGO_CSRF_TRUSTED_ORIGINS=https://$DOMAIN|" \
    -e "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$DB_PASSWORD|" \
    -e "s|^CBIR_INDEXED_MODELS=.*|CBIR_INDEXED_MODELS=$MODELS|" \
    -e "s|^WITH_TRANSFORMERS=.*|WITH_TRANSFORMERS=$TRANSFORMERS|" \
    .env.prod
  if [ -n "$EMAIL" ]; then
    ADMIN_PASSWORD=$(openssl rand -base64 18 | tr -d '/+=')
    sed -i -e "s|^SEED_ADMIN_EMAIL=.*|SEED_ADMIN_EMAIL=$EMAIL|" \
           -e "s|^SEED_ADMIN_PASSWORD=.*|SEED_ADMIN_PASSWORD=$ADMIN_PASSWORD|" .env.prod
  fi
  echo "SMALL_VPS=$SMALL" >> .env.prod
  chmod 600 .env.prod
else
  warn ".env.prod existe déjà : conservé tel quel."
fi

# --- 7. Build + start ---------------------------------------------------------------------------
say "Construction et démarrage (premier build : 5 à 15 min, TensorFlow est volumineux)"
dc up -d --build

say "Attente de l'API (chargement des modèles)"
for i in $(seq 1 60); do
  if dc exec -T api curl -fsS http://localhost:8000/api/v1/health/ >/dev/null 2>&1; then break; fi
  [ "$i" -eq 60 ] && { dc logs --tail 80 api; die "L'API ne répond pas après 10 min."; }
  sleep 10
done

if [ "$DEMO" -eq 1 ]; then
  say "Chargement du catalogue de démonstration + vecteurs"
  dc exec -T api python manage.py seed_demo
  dc exec -T api python manage.py generate_thumbnails
  dc restart api
  sleep 15
fi

# --- 8. Public check through Caddy (certificate can take ~1 min the first time) ----------------
say "Test HTTPS public"
for i in $(seq 1 12); do
  if curl -fsS "https://$DOMAIN/api/v1/health/"; then echo; OK=1; break; fi
  sleep 10
done
[ "${OK:-0}" -eq 1 ] || warn "https://$DOMAIN ne répond pas encore : vérifiez le DNS, le pare-feu hPanel (80/443) et 'deploy/hostinger/dc.sh logs caddy'."

cat <<EOF

Terminé.
  API             : https://$DOMAIN/api/v1/
  Administration  : https://$DOMAIN/django-admin/
  Application     : mettez https://$DOMAIN/api/v1 dans apps/mobile/eas.json (EXPO_PUBLIC_API_URL)
                    ou dans l'app : Profil > Serveur.
EOF
if [ -n "$ADMIN_PASSWORD" ]; then
  echo "  Admin           : $EMAIL / $ADMIN_PASSWORD   (notez-le, il n'est affiché qu'une fois ; aussi dans .env.prod)"
  [ "$DEMO" -eq 1 ] || echo "                    créez le compte : deploy/hostinger/dc.sh exec api python manage.py createsuperuser"
fi
echo "  Commandes       : deploy/hostinger/dc.sh ps | logs -f api | restart api ; mises à jour : deploy/hostinger/update.sh"
