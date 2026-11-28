# Déployer l’API sur Hostinger (VPS)

Guide pas à pas pour mettre l’API Django + moteur CBIR en ligne sur un **VPS Hostinger**, avec HTTPS automatique.
Les scripts sont dans [`deploy/hostinger/`](../deploy/hostinger/). Le guide général reste [DEPLOYMENT.md](DEPLOYMENT.md).

> **Hébergement web / Cloud Hostinger : non.** Ces offres ne font pas tourner de conteneurs Docker ni TensorFlow.
> Il faut un **VPS** (KVM).

## 1. Choisir le VPS

| Offre | Ressources | Pour MarocCraft Vision |
|---|---|---|
| KVM 1 | 1 vCPU, 4 Go RAM, 50 Go NVMe | possible en **mode réduit** (détecté automatiquement) : MobileNetV2 seul, pas de worker Celery séparé, recherche plus lente sous charge |
| **KVM 2** (recommandé) | 2 vCPU, 8 Go RAM, 100 Go NVMe | configuration complète : MobileNetV2 + ResNet50, worker Celery ; SigLIP possible (`--transformers`) |
| KVM 4+ | 4 vCPU, 16 Go | plusieurs modèles Transformer, plus de trafic |

Système : **Ubuntu 24.04** (ou « Ubuntu 24.04 with Docker »). Le script installe Docker s’il manque.

## 2. Préparer dans hPanel

1. **VPS › Gérer** : notez l’**adresse IP** et définissez le mot de passe root (ou ajoutez votre clé SSH).
2. **Nom de domaine** : créez un enregistrement **A** `api` → IP du VPS
   (hPanel › Domaines › *votre domaine* › **Zone DNS**, ou chez votre registraire).
   Résultat : `api.votredomaine.ma` pointe vers le VPS. Attendez quelques minutes (`nslookup api.votredomaine.ma`).
3. **Pare-feu** (VPS › Sécurité › Pare-feu) : s’il est activé, autorisez **22/TCP, 80/TCP, 443/TCP et 443/UDP**.
   Les ports 80/443 sont indispensables : Caddy obtient le certificat Let’s Encrypt par le port 80.

## 3. Installer (une seule commande)

```bash
ssh root@IP_DU_VPS
git clone https://github.com/fikrielfakir/MarocCraft-Vision.git /opt/maroccraft
cd /opt/maroccraft
bash deploy/hostinger/setup.sh --domain api.votredomaine.ma --email vous@exemple.ma --demo
```

Le dépôt doit être **public** pour ce `git clone` ; s’il est privé, utilisez un *Personal Access Token* GitHub
(`https://<token>@github.com/...`) ou une clé de déploiement.

Ce que fait `setup.sh` :

1. installe Docker + Compose si nécessaire ;
2. crée un **swap de 4 Go** (évite que TensorFlow soit tué par manque de mémoire) ;
3. passe en **mode réduit** si la RAM < 6 Go (`deploy/hostinger/docker-compose.small.yml`) ;
4. vérifie que les ports 80/443 sont libres et que le **DNS** pointe vers ce serveur ;
5. génère `.env.prod` avec des **secrets aléatoires** (clé Django, mot de passe PostgreSQL, mot de passe admin) ;
6. construit l’image et démarre la pile (Caddy, API, worker, PostgreSQL + pgvector, Redis) — **5 à 15 min** la
   première fois ;
7. avec `--demo` : charge le catalogue de démonstration, calcule les vecteurs et les vignettes ;
8. teste `https://api.votredomaine.ma/api/v1/health/` et affiche l’identifiant admin (**une seule fois**, notez-le).

Sans `--demo`, importez votre catalogue puis créez l’administrateur :

```bash
docker cp data/ $(deploy/hostinger/dc.sh ps -q api):/data/import
deploy/hostinger/dc.sh exec api python manage.py load_catalog /data/import/catalog.csv --images /data/import/images --index
deploy/hostinger/dc.sh exec api python manage.py createsuperuser
```

Options : `--transformers` ajoute PyTorch + SigLIP (KVM 2 minimum, image ~1,5 Go plus lourde) ;
`--skip-dns-check` si le DNS n’est pas encore propagé.

## 4. Brancher l’application mobile

Dans `apps/mobile/eas.json`, profils `preview` et `production` :

```json
"EXPO_PUBLIC_API_URL": "https://api.votredomaine.ma/api/v1"
```

puis `npx eas-cli@latest build -p android --profile preview`. Pour un APK déjà installé : *Profil › Serveur* →
`https://api.votredomaine.ma` → **Tester et enregistrer**.

## 5. Exploitation au quotidien

`deploy/hostinger/dc.sh` = `docker compose` avec les bons fichiers et `.env.prod` :

```bash
cd /opt/maroccraft
deploy/hostinger/dc.sh ps                 # état des services
deploy/hostinger/dc.sh logs -f api        # journaux de l'API
deploy/hostinger/dc.sh restart api
bash deploy/hostinger/update.sh           # git pull + reconstruction + test de santé
bash deploy/hostinger/backup.sh           # sauvegarde base + photos dans /opt/maroccraft/backups
```

**Sauvegardes automatiques** (chaque nuit à 3 h, conservées 14 jours) :

```bash
echo '0 3 * * * root bash /opt/maroccraft/deploy/hostinger/backup.sh >> /var/log/maroccraft-backup.log 2>&1' > /etc/cron.d/maroccraft-backup
```

Copiez aussi les sauvegardes hors du VPS (ex. `scp` vers votre PC) et activez les instantanés (*snapshots*) du VPS
dans hPanel.

**Restaurer** :

```bash
gunzip -c backups/db-AAAAMMJJ-HHMM.sql.gz | deploy/hostinger/dc.sh exec -T db psql -U maroccraft -d maroccraft
deploy/hostinger/dc.sh exec -T api tar -C /data -xzf - < backups/media-AAAAMMJJ-HHMM.tgz
deploy/hostinger/dc.sh exec api python manage.py index_catalog
```

## 6. Dépannage

| Symptôme | Cause probable / solution |
|---|---|
| `setup.sh` : « ports 80/443 pris » | un Apache/Nginx/Traefik tourne déjà (certains modèles de VPS en installent un) : arrêtez-le ou utilisez un VPS vierge |
| Pas de certificat HTTPS | DNS pas encore propagé, ou ports 80/443 fermés dans le pare-feu hPanel ; `dc.sh logs caddy` |
| 502 juste après le démarrage | l’API charge les modèles (~30-60 s) ; attendre, puis `dc.sh logs api` |
| Conteneur redémarre en boucle, `Killed` | manque de mémoire : vérifier le swap (`swapon --show`), passer en KVM 2 ou retirer `resnet50_v1` de `CBIR_INDEXED_MODELS` |
| Recherche vide après import | lancer `dc.sh exec api python manage.py index_catalog` |
| Modifier un réglage | éditer `.env.prod` puis `dc.sh up -d` |

**Pourquoi SSH et pas le « Docker Manager » de hPanel ?** L’image de l’API est construite depuis le code source
et Caddy lit `deploy/Caddyfile` du dépôt : il faut donc le dépôt sur le serveur (le « Compose from URL » de hPanel convient plutôt à des images déjà publiées).
