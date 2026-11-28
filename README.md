# MarocCraft Vision

Application mobile de découverte de l'artisanat marocain par **recherche d'images par le contenu (CBIR)** :
l'utilisateur photographie une création, le serveur Python extrait sa signature visuelle avec un CNN pré-entraîné
(MobileNetV2) et renvoie les produits du catalogue les plus proches par similarité cosinus.

```
apps/
  backend/     Django REST Framework + moteur CBIR (TensorFlow/Keras, NumPy)
  mobile/      React Native + Expo (SDK 58) + TypeScript + Expo Router
ai-research/
  reports/     Résultats d'évaluation générés (evaluation_v1.md / .json, cas d'échec)
  notebooks/   evaluation.ipynb — comparaison des modèles, robustesse, cas d'échec
data/          catalog.csv (modèle), SOURCES.md, test_queries/ (jeu réel 60 + 10)
docs/          DEPLOYMENT.md (serveur + EAS), AI_MODELS_AND_DATA.md (modèles, sources de données)
deploy/        Caddyfile (HTTPS)
scripts/       fetch_commons.py (photos libres Wikimedia avec licence)
design/        Kit UI fourni (écrans de référence, vecteurs, illustrations)
docker-compose.yml        PostgreSQL + pgvector et Redis (développement)
docker-compose.prod.yml   Production : Caddy + gunicorn + Celery + PostgreSQL + Redis
```

**Déployer** : voir [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) (Docker + HTTPS pour l'API, EAS pour l'APK).
**Modèles et données** : voir [`docs/AI_MODELS_AND_DATA.md`](docs/AI_MODELS_AND_DATA.md).

## Démarrage rapide (Windows, sans Docker)

Prérequis : Python 3.11+ (testé 3.13), Node.js 22+.

```bash
cd apps/backend
python -m venv .venv
.venv/Scripts/pip install -r requirements/dev.txt
cp .env.example .env
.venv/Scripts/python manage.py migrate
.venv/Scripts/python manage.py seed_demo          # catalogue de démo + indexation (télécharge les poids ImageNet au 1er lancement)
.venv/Scripts/python manage.py run_evaluation     # jeu d'évaluation v1 + métriques des 3 modèles
.venv/Scripts/python manage.py runserver 0.0.0.0:8000
```

```bash
cd apps/mobile
npm install
npx expo start            # Expo Go / émulateur ; "w" pour la version web
```

Sur un téléphone physique, définissez `EXPO_PUBLIC_API_URL=http://<IP-de-votre-PC>:8000/api/v1` dans `apps/mobile/.env`
(voir `.env.example`). Les comptes de démonstration (admin et utilisateur) sont définis dans `apps/backend/.env`
(`SEED_*`) — uniquement pour le développement local.

Sans `DATABASE_URL` le backend utilise SQLite, et sans `REDIS_URL` les tâches Celery s'exécutent en mode synchrone.
Pour l'architecture complète : `docker compose up -d db redis`, renseigner `DATABASE_URL`, `REDIS_URL`,
`CBIR_SEARCH_BACKEND=pgvector`, puis lancer `celery -A config worker -l info`.

## Architecture

* **Monolithe modulaire Django** : `accounts`, `artisans`, `catalog`, `favorites`, `embeddings`, `search`,
  `evaluation`, `administration` (+ `core` : erreurs standardisées, permissions par rôle, santé).
  Les vues restent fines ; la logique est dans `services.py`.
* **Moteur IA indépendant de Django** (`apps/backend/ai_engine/`) : prétraitement sûr des images, extracteurs
  versionnés (`MobileNetV2` 1280-d, `ResNet50` 2048-d, `CLIP` optionnel, baseline `Histogramme couleur` NumPy),
  registre de modèles, index cosinus NumPy/FAISS, métriques IR, perturbations d'évaluation.
* **Pipeline A — indexation** : upload d'image → validation (contenu réel, taille, format) → checksum/dédoublonnage →
  `IndexingJob` créé → tâche Celery lancée *après commit* → embedding L2-normalisé stocké par (image, version de modèle).
* **Pipeline B — recherche** : seule l'image requête est inférée ; les vecteurs du catalogue sont pré-calculés.
  Filtres (catégorie, prix, région, texte) → plus proches voisins parmi les images autorisées → regroupement par
  produit (meilleur score) → seuil → classement. La photo envoyée n'est pas conservée.
* **Espaces d'embedding séparés** : un vecteur n'est jamais comparé à un vecteur d'un autre modèle. Avec pgvector,
  chaque modèle a sa table (`vector(1280)` pour MobileNetV2, `halfvec(2048)` pour ResNet50, limite HNSW oblige).
* **Rôles** : invité (recherche + favoris locaux), utilisateur, artisan (ses produits, soumis à validation),
  administrateur, chercheur (laboratoire IA). Toutes les permissions sont vérifiées côté serveur.

### API `/api/v1/`

| Méthode | Endpoint | Rôle |
|---|---|---|
| GET | `health/`, `home/`, `categories/`, `products/` (`category`, `price_min/max`, `region`, `search`, `ordering`, `ids`), `products/{id}/`, `products/{id}/similar/`, `products/facets/`, `artisans/`, `artisans/{id}/`, `search/text/`, `search/models/` | public |
| POST | `search/visual/`, `search/hybrid/` (multipart : `image`, `model`, `top_k`, filtres, `q`) | public, limité en débit |
| POST | `auth/register/`, `auth/login/`, `auth/refresh/`, `auth/logout/` | public / connecté |
| GET/PATCH | `users/me/` · GET/POST `favorites/` · DELETE `favorites/{product_id}/` | connecté |
| GET | `admin/dashboard/`, `admin/analytics/`, `admin/indexing-jobs/` | admin |
| CRUD | `admin/products/` (+ `POST {id}/images/`, `POST {id}/reindex/`), `admin/form-options/` | admin, artisan (ses produits) |
| GET/POST | `admin/evaluation-runs/`, `admin/evaluation-runs/summary/` | admin, chercheur |

Erreurs : `{"error": {"code": "IMAGE_TOO_LARGE", "message": "...", "details": {...}}}` avec les codes
`INVALID_IMAGE`, `UNSUPPORTED_FORMAT`, `IMAGE_TOO_LARGE`, `MODEL_UNAVAILABLE`, `UNAUTHORIZED`, `FORBIDDEN`,
`RATE_LIMITED`, `VALIDATION_ERROR`…

## Évaluation (laboratoire IA)

`python manage.py run_evaluation` génère un jeu de requêtes reproductible (graine fixe) : chaque image du catalogue
est recadrée, tournée, assombrie, placée sur un fond coloré, ou floutée + compressée JPEG (5 conditions → 100 requêtes).
Pertinence : 2 = même produit, 1 = même catégorie. P@5 et R@10 utilisent la catégorie, le MRR le produit exact.

Résultats mesurés sur la machine de développement (CPU) — `ai-research/reports/evaluation_v1.md` :

| Modèle | P@5 | R@10 | MRR | nDCG@10 | Latence moy. | P95 |
|---|---|---|---|---|---|---|
| MobileNetV2 (défaut) | 0,488 | 0,897 | 1,000 | 0,942 | 159 ms | 214 ms |
| CLIP ViT-B/32 | 0,482 | 0,910 | 0,995 | 0,944 | 145 ms | 170 ms |
| DINOv2 ViT-B/14 | 0,480 | 0,938 | 1,000 | 0,953 | 538 ms | 598 ms |
| SigLIP ViT-B/16 | 0,472 | 0,920 | 1,000 | 0,948 | 390 ms | 455 ms |
| ResNet50 (baseline du cahier) | 0,456 | 0,890 | 0,995 | 0,930 | 311 ms | 390 ms |
| Histogramme couleur | 0,336 | 0,773 | 0,812 | 0,766 | 8 ms | 11 ms |

**Limites à mentionner dans le rapport** : le catalogue de démonstration est petit (15 produits, 20 images) et
composé d'**illustrations** du kit UI, pas de photographies. Les requêtes sont des variantes des images du catalogue :
le MRR ≈ 1 mesure donc la robustesse de la reconnaissance d'un même objet, pas la généralisation à de nouvelles photos.
Le P@5 est plafonné par la taille des catégories (ex. 2 bijoux seulement → P@5 ≤ 0,4). Pour une évaluation
représentative, ajoutez de vraies photos produits (avec droits d'usage) via l'écran *Nouveau produit*, puis relancez
`run_evaluation --rebuild`.

## Tests

```bash
cd apps/backend && .venv/Scripts/python -m pytest            # tous les tests (les tests « cnn » chargent TensorFlow)
.venv/Scripts/python -m pytest -m "not cnn"                   # rapide, sans TensorFlow
cd apps/mobile && npm run check                                # TypeScript strict + ESLint (eslint-config-expo)
```

Application mobile : vraie navigation par onglets (`src/app/(tabs)`), routes admin protégées une seule fois
(`Stack.Protected` dans `src/app/_layout.tsx`), écran partagé `Screen` compatible clavier
(react-native-keyboard-controller), listes FlashList, favoris optimistes, images redimensionnées à 1024 px avant
envoi, polices Playfair Display + Inter embarquées, splash natif jusqu'à la restauration de session. Builds :
`eas.json` (profils development / preview / production), identifiants `ma.maroccraft.vision`.

## Écrans mobiles

Splash, onboarding, Accueil (recherche texte + caméra + galerie, découvertes aléatoires), **Scanner façon Google
Lens** (caméra plein écran, cadre de visée, lampe, galerie, mode texte), **résultats Lens** (cadre de sélection
ajustable qui relance la recherche sur la zone, feuille de résultats glissante, affinage par mot = recherche
combinée, filtres catégorie / prix / type / marque / stock / région, états chargement / erreur / vide),
Fiche produit (+ produits visuellement similaires), Explorer (recherche texte, tri, pagination), Artisans, Profil
artisan, Favoris (locaux pour les invités, serveur une fois connecté), Connexion/inscription, Profil, Administration,
Gestion des produits (statut d'indexation, réindexation), Nouveau produit (images indexées automatiquement),
Laboratoire IA (métriques réelles, robustesse, lancement d'évaluations), **Serveur** (adresse de l'API modifiable
sans recompiler, test de connexion).

Correspondance avec le cahier des charges et écarts assumés (domaine artisanat au lieu d'un catalogue généraliste,
NumPy/FAISS/pgvector) : voir `docs/AI_MODELS_AND_DATA.md` et le rapport.
