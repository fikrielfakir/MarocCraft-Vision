# Déploiement — MarocCraft Vision

Deux parties indépendantes :

1. **L’API Django + moteur CBIR** dans des conteneurs Docker (n’importe quel VPS ou PaaS).
2. **L’application mobile Expo**, construite avec EAS (APK de test, puis AAB / iOS pour les stores).

L’app mobile parle à l’API en HTTPS. L’adresse est intégrée à la construction (`EXPO_PUBLIC_API_URL` dans
`apps/mobile/eas.json`) **et** modifiable dans l’app : *Profil › Serveur* (bouton « Tester la connexion »).

---

## 1. Backend (Docker)

> **Hostinger VPS** : guide dédié et installation en une commande → [DEPLOY_HOSTINGER.md](DEPLOY_HOSTINGER.md).
> **PC portable comme serveur** (Docker Desktop + tunnel Cloudflare) → [DEPLOY_LAPTOP.md](DEPLOY_LAPTOP.md).

### Pré-requis

- Un serveur Linux avec **≥ 2 vCPU et 4 Go de RAM** (les modèles TensorFlow restent en mémoire), Docker et Docker Compose.
- Un nom de domaine pointant vers ce serveur (enregistrement DNS `A`), par ex. `api.maroccraft.ma`.
- Les ports 80 et 443 ouverts (Caddy obtient le certificat HTTPS Let’s Encrypt automatiquement).

### Étapes

```bash
git clone https://github.com/fikrielfakir/MarocCraft-Vision.git && cd MarocCraft-Vision
cp .env.prod.example .env.prod
python3 -c "import secrets; print(secrets.token_urlsafe(64))"   # -> DJANGO_SECRET_KEY
nano .env.prod      # API_DOMAIN, DJANGO_ALLOWED_HOSTS, DJANGO_SECRET_KEY, POSTGRES_PASSWORD, SEED_ADMIN_*
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
```

Premier démarrage avec le catalogue de démonstration : mettez `SEED_DEMO=true` dans `.env.prod`, démarrez, puis
remettez `false`. Avec votre propre catalogue :

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod exec api \
  python manage.py load_catalog /data/import/catalog.csv --images /data/import/images --index
```

(copiez d’abord `catalog.csv` et les photos dans le volume, ex. `docker cp data/ <conteneur>:/data/import`).

### Ce que fait la pile

| Service | Rôle |
|---|---|
| `caddy` | HTTPS automatique, sert `/media/` (photos, vignettes 300 px) depuis le volume, proxy vers l’API |
| `api` | gunicorn (1 worker × 4 threads), **pré-chargement du modèle et de l’index FAISS** au démarrage |
| `worker` | Celery : indexation des nouvelles images, évaluations |
| `db` | PostgreSQL 17 + pgvector |
| `redis` | file de tâches Celery |

Le point d’entrée applique les migrations ; `collectstatic` est fait à la construction (WhiteNoise).
Les poids des modèles (Keras / Hugging Face) sont mis en cache dans le volume `data` : pas de re-téléchargement à
chaque déploiement.

**Modèles Transformer (SigLIP / CLIP / DINOv2)** : `WITH_TRANSFORMERS=1` dans `.env.prod` ajoute PyTorch à l’image
(~1,5 Go de plus), puis ajoutez par ex. `siglip_vit_b16_v1` à `CBIR_INDEXED_MODELS` et lancez `index_catalog`.

### Vérifications de mise en production

```bash
curl https://api.maroccraft.ma/api/v1/health/                       # status ok, indexed_products > 0
curl -I https://api.maroccraft.ma/media/products/<fichier>.jpg        # 200 (images servies)
curl -F image=@photo.jpg https://api.maroccraft.ma/api/v1/search/visual/   # < 3 s après le démarrage
curl -F image=@faux.jpg  https://api.maroccraft.ma/api/v1/search/visual/   # PDF renommé .jpg -> 415
curl -i https://api.maroccraft.ma/api/v1/admin/products/              # 401 sans jeton
```

`python manage.py check --deploy` est propre (CI) ; HSTS sous-domaines / preload restent volontairement optionnels.

### Hébergeurs sans reverse proxy (Render, Railway, Fly.io…)

Construisez `apps/backend/Dockerfile`, ajoutez PostgreSQL et Redis du fournisseur, puis définissez :
`DATABASE_URL`, `REDIS_URL`, `DJANGO_SECRET_KEY`, `DJANGO_ALLOWED_HOSTS`, `SERVE_MEDIA=true` (Django sert alors
`/media/`) et montez un **disque persistant sur `/data`** (sinon les photos et l’index disparaissent à chaque
redéploiement). Choisissez une instance avec ≥ 2 Go de RAM.

### Développement local

```bash
docker compose up -d db redis       # optionnel : sinon SQLite + Celery synchrone
cd apps/backend && python -m venv .venv && .venv/Scripts/pip install -r requirements/dev.txt
.venv/Scripts/python manage.py migrate && .venv/Scripts/python manage.py seed_demo
.venv/Scripts/python manage.py runserver 0.0.0.0:8000
```

(macOS / Linux : `.venv/bin/…` au lieu de `.venv/Scripts/…`.)

---

## 2. Application mobile (Expo / EAS)

### Une seule fois

```bash
cd apps/mobile
npm install
npx eas-cli@latest login          # compte Expo (gratuit)
npx eas-cli@latest init           # crée le projet EAS et ajoute extra.eas.projectId à app.json
```

Puis remplacez `https://api.example.ma/api/v1` par l’adresse de votre API dans les profils `preview` et
`production` de `eas.json`.

### Profils de construction (`eas.json`)

| Profil | Sortie | API | HTTP autorisé |
|---|---|---|---|
| `development` | build de développement (client Expo Dev) | IP de votre PC (auto) | oui (tests LAN) |
| `preview` | **APK** à installer directement | `EXPO_PUBLIC_API_URL` | oui (`ALLOW_HTTP=1`) |
| `production` | AAB (Play Store) / IPA | `EXPO_PUBLIC_API_URL` (HTTPS) | non |

```bash
npx eas-cli@latest build -p android --profile preview      # APK de démonstration / jury
npx eas-cli@latest build -p android --profile production   # Play Store
npx eas-cli@latest build -p ios --profile production       # nécessite un compte Apple Developer
```

> L’app utilise des modules natifs (caméra, clavier, stockage sécurisé). Testez avec un **build de développement**
> (`--profile development`) ou l’APK `preview` plutôt qu’Expo Go.

### Tester en local sur un téléphone

1. Lancez l’API avec `runserver 0.0.0.0:8000` et notez l’IP du PC (`ipconfig`).
2. `npx expo start` puis ouvrez le build de développement ; ou installez l’APK `preview`.
3. Dans l’app : *Profil › Serveur* → `192.168.x.x:8000` → **Tester et enregistrer**.

### Avant de publier

- Tester l’APK sur ≥ 2 téléphones Android + une tablette/émulateur (ENF-02), grande taille de police, petit écran.
- Changer les comptes de démonstration (`SEED_*`) et ne jamais mettre de secret dans `EXPO_PUBLIC_*`
  (ces variables sont lisibles dans l’APK).
