# Déployer PleinPlein avec Coolify

Deux conteneurs, décrits dans `docker-compose.yaml` : `app` (Next.js + API) et `db` (PostgreSQL 18). Seul `app` reçoit du trafic, sur le port 3000.

## 1. DNS

Faire pointer le domaine (ou un sous-domaine) vers l'IP du VPS avec un enregistrement `A`.

## 2. Créer la ressource

1. Coolify → Projects → **+ New** → **Public Repository**.
2. Dépôt : `https://github.com/PleinPlein-Routalis/datacarbu-plateforme`, branche `main`.
3. Build Pack : **Docker Compose**. Fichier : `/docker-compose.yaml`.
4. Sur le service **app**, champ *Domains* : `https://pleinplein.exemple.fr:3000` (le `:3000` indique à Coolify le port interne ; le site reste servi en 443). Ne rien mettre sur `db`.

## 3. Variables d'environnement

| Variable | Valeur |
|---|---|
| `PUBLIC_HOST` | **Obligatoire.** Le domaine seul : `pleinplein.exemple.fr`, sans `https://` ni port |
| `ADMIN_CODE` | Facultatif. Code du back-office, 16 caractères minimum. Vide : back-office fermé |
| `TOMTOM_API_KEY` | Facultatif. Trafic en temps réel |
| `NEXT_PUBLIC_TILES_URL`, `NEXT_PUBLIC_TILES_ATTRIBUTION` | Facultatif. Fond de carte d'un fournisseur ; à cocher « Build Variable ». Vide : OpenStreetMap |

`SERVICE_PASSWORD_POSTGRES` et `SERVICE_PASSWORD_64_APIKEY` sont générées par Coolify : ne pas y toucher.

## 4. Déployer

Cliquer sur **Deploy**. Les tables et les trois profils sont créés au premier démarrage, les migrations suivantes s'appliquent à chaque déploiement.

## 5. Définir les mots de passe

En ligne, un compte sans mot de passe ne peut pas se connecter. Dans Coolify → **Terminal** → conteneur `app` :

```sh
npm run mot-de-passe -w backend
```

Choisir le compte, taper le mot de passe deux fois. À refaire pour chaque compte. La connexion se fait ensuite avec le prénom et le nom du compte et ce mot de passe.

## En cas de problème

- **« Accès local uniquement. »** : `PUBLIC_HOST` ne correspond pas exactement au domaine ouvert dans le navigateur. Corriger puis redéployer.
- **502 / Bad Gateway** : vérifier le `:3000` dans le champ *Domains*, puis les logs du conteneur `app`.
- **Ne jamais supprimer le volume `pleinplein-db`** : il contient toutes les données. Configurer une sauvegarde de la base avant d'y mettre des données réelles.
