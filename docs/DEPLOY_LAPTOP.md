# Utiliser son PC portable comme serveur (Docker Desktop + Cloudflare Tunnel)

L’API tourne dans Docker sur le portable ; un **tunnel Cloudflare** la publie en HTTPS sur
`https://maroccraft.fikrielfakir.dev` **sans ouvrir de port sur la box** et sans IP publique fixe
(fonctionne aussi derrière le CGNAT des opérateurs).

```
Téléphone ──HTTPS──> Cloudflare ──tunnel sortant──> cloudflared ─> Caddy :80 ─> API Django (gunicorn)
                                                    (conteneurs Docker sur le portable)
```

Limites honnêtes : le serveur n’est joignable **que lorsque le portable est allumé, connecté et Docker démarré**.
Parfait pour une démo / soutenance ; pour un service permanent, un VPS reste préférable
([DEPLOY_HOSTINGER.md](DEPLOY_HOSTINGER.md)).

## 1. Démarrer (adresse temporaire, sans compte)

```powershell
cd "D:\Users\fikri\Desktop\MarocCraft Vision"
powershell -ExecutionPolicy Bypass -File deploy\laptop\start.ps1 -Quick -Demo
```

Le script démarre Docker Desktop, génère `.env.prod` (secrets aléatoires), construit l’image, charge le catalogue
de démonstration et affiche :

- `http://localhost:8080` — sur le portable ;
- `http://<IP-Wi-Fi>:8080` — téléphones sur le même Wi-Fi ;
- `https://xxxx.trycloudflare.com` — Internet (**change à chaque démarrage** : à saisir dans *Profil › Serveur*).

Ajoutez `-Email vous@exemple.ma` au **premier** démarrage pour créer un compte administrateur (mot de passe
affiché une fois). Arrêt : `start.ps1 -Stop`.

## 2. Adresse fixe `maroccraft.fikrielfakir.dev` (Cloudflare, gratuit)

Un tunnel nommé exige que la **zone DNS du domaine soit gérée par Cloudflare**.

1. **Cloudflare** (compte gratuit) › *Add a site* › `fikrielfakir.dev` › offre Free. Cloudflare importe les
   enregistrements DNS existants : **vérifiez** que ceux du site principal (Laravel) et des e-mails sont bien là.
2. **hPanel Hostinger** › Domaines › `fikrielfakir.dev` › **Serveurs de noms** › remplacez par les deux serveurs
   indiqués par Cloudflare. Attendez l’e-mail « domain active » (quelques minutes à quelques heures).
3. **hPanel** › supprimez le sous-domaine `maroccraft` de l’hébergement web (sinon il pointe vers
   `public_html/maroccraft`), et dans Cloudflare › DNS supprimez l’enregistrement `maroccraft` s’il a été importé.
4. **Cloudflare Zero Trust** › Networks › **Tunnels** › *Create a tunnel* › type **Cloudflared** › nom
   `maroccraft-laptop` › environnement **Docker** : copiez le **jeton** (la longue chaîne après `--token`).
5. Dans le même assistant, **Public hostname** : sous-domaine `maroccraft`, domaine `fikrielfakir.dev`,
   Service URL **`http://caddy:80`**.
6. Collez le jeton dans `.env.prod` : `CLOUDFLARE_TUNNEL_TOKEN=eyJ...` (ce fichier n’est jamais commité),
   puis relancez sans `-Quick` :

```powershell
powershell -ExecutionPolicy Bypass -File deploy\laptop\start.ps1
```

> Variante utilisée ici : si vous avez lancé la commande `docker run … --token` proposée par Cloudflare, gardez ce conteneur ; `start.ps1` le relie automatiquement au réseau `maroccraftvision_default` (pour que `http://caddy:80` fonctionne) et le redémarre avec Docker. Dans Cloudflare, l’URL du service s’écrit **`http://caddy:80`** (le protocole est obligatoire).

Test : `https://maroccraft.fikrielfakir.dev/api/v1/health/` → `"status": "ok"`.
Le site principal `fikrielfakir.dev` continue d’être servi par Hostinger (seuls les serveurs DNS changent).

## 3. Application mobile (Expo / EAS)

Le projet est lié à EAS (`extra.eas.projectId = 091ad38f-…`, propriétaire `maroccraft-vision`, slug
`maroccraftvision`) et `eas.json` pointe vers `https://maroccraft.fikrielfakir.dev/api/v1`.

```powershell
cd apps\mobile
npx eas-cli@latest build -p android --profile preview      # APK à installer
```

Avec l’adresse temporaire trycloudflare : installez l’APK puis *Profil › Serveur* → collez l’adresse →
**Tester et enregistrer**.

## 4. Garder le serveur disponible

- Docker Desktop › Settings › General › **Start Docker Desktop when you sign in** ; les conteneurs ont
  `restart: unless-stopped` et repartent avec Docker.
- Windows › Alimentation : **mise en veille « Jamais »** sur secteur, et « ne rien faire » à la fermeture du capot
  (`powercfg /change standby-timeout-ac 0` en administrateur).
- Docker Desktop › Settings › Resources : au moins **6 Go de mémoire** (l’API et le worker chargent TensorFlow).

## 5. Commandes utiles

```powershell
$dc = "docker compose -f docker-compose.prod.yml -f deploy/laptop/docker-compose.laptop.yml --env-file .env.prod"
iex "$dc ps"
iex "$dc logs -f api"
iex "$dc --profile quick logs quicktunnel"        # adresse trycloudflare
iex "$dc exec api python manage.py createsuperuser"
```

Mise à jour du code : `git pull` puis relancer `start.ps1`.

## 6. Sécurité

- Cloudflare › SSL/TLS › Edge Certificates : activez **Always Use HTTPS**.
- Le tunnel ne publie **que** Caddy (API, `/django-admin`, `/media`) ; aucun port n’est ouvert sur la box.
- `.env.prod` contient les secrets (clé Django, mot de passe PostgreSQL, jeton du tunnel) : ne le partagez pas.
- Changez les mots de passe de démonstration (`SEED_*`) avant de donner l’adresse publique.
