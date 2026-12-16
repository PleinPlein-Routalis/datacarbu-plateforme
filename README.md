# PleinPlein

Application carburant de Routalis, en trois espaces selon le profil :

- **Conducteur** (mobile) : la station la moins chère autour de lui, maintenant, et le GPS pour y aller
- **Gestionnaire de flotte** (ordinateur) : dépenses, budget, alertes, véhicules, simulateur d'économies
- **Chargé de clientèle** (ordinateur) : clients à accompagner, anomalies, rapports hebdomadaires, recommandations soumises à validation

Les prix des stations viennent en direct de data.economie.gouv.fr. Les dépenses et les clients sont calculés à partir d'un CSV de pleins importé dans l'application. Aucune donnée fictive n'est affichée.

> **Local et sans mot de passe par défaut** : quiconque ouvre l'application peut entrer dans n'importe quel profil. Pour la mettre en ligne, activer d'abord la connexion par mot de passe : voir [docs/mise-en-ligne.md](docs/mise-en-ligne.md).

## Technologies

| Couche | Choix |
| --- | --- |
| Frontend | Next.js 16, React 19, TypeScript, Tailwind CSS 4 |
| Backend | Node.js, Express 5, API REST, validation Zod |
| Base de données | PostgreSQL 18 via Prisma 6 |
| Sessions | Cookie `HttpOnly` + `SameSite=Strict`, jeton haché en base |

## Installer et lancer

Il faut Node 22.13 ou plus récent. Rien d'autre à installer : PostgreSQL est fourni par npm (paquet `embedded-postgres`) et démarre avec `npm run dev` et `npm start`.

```bash
npm run setup   # dépendances, .env, base de données, comptes
npm run dev     # frontend + API
```

Puis ouvrir http://localhost:8000.

## Commandes

| Commande | Effet |
| --- | --- |
| `npm run setup` | Installe et prépare la base. Rejouable sans risque |
| `npm run dev` | Développement, avec rechargement automatique |
| `npm run build` puis `npm start` | Version de production, en local |
| `npm test` | Tests des calculs et de l'API |
| `npm run typecheck` | Vérification TypeScript des deux applications |
| `npm run mot-de-passe` | Définit le mot de passe d'un compte (utile avec `AUTH_REQUIRED=true`) |

`make setup`, `make dev`, `make test`… font la même chose.

## Structure

```text
├── frontend/                 Next.js
│   └── src/
│       ├── app/              Pages et URL (App Router)
│       ├── features/         Une fonctionnalité par dossier : accounts, driver, fleet, portfolio
│       ├── components/       Composants partagés
│       └── lib/              Client API, calculs métier, prix des stations, formatage
├── backend/                  Express
│   ├── prisma/               Schéma et migrations
│   └── src/
│       ├── routes/           Endpoints REST
│       ├── middleware/       Session, rôles
│       └── lib/              Base de données, validation, erreurs
├── tests/                    Tests des calculs et de l'API
├── scripts/                  Installation
└── docs/                     Feuille de route, intégrations
```

Le navigateur ne parle qu'à Next.js, qui relaie `/api/*` vers Express.

## API

| Méthode et route | Accès | Rôle |
| --- | --- | --- |
| `POST /api/admin/session` · `POST /api/admin/logout` | public (code requis pour ouvrir) | Ouvrir, fermer la session administrateur |
| `POST /api/bornes` · `POST /api/bornes/classement` | connecté | Bornes autour d'un point, classement de stations |
| `POST /api/itineraire` | connecté | Distance, durée et tracé entre deux points |
| `GET/PUT /api/favoris` | connecté | Bornes favorites du compte |
| `GET/DELETE /api/me/donnees` · `DELETE /api/me` | connecté | Export, effacement des données, suppression du compte |
| `GET /api/overview` | administrateur | État et compteurs, pour les pages `/backend` |
| `GET /api/config` | public | Indique si la connexion par mot de passe est activée |
| `PUT /api/me/mot-de-passe` | connecté, si mots de passe activés | Changer son mot de passe |
| `GET /api/accounts` | public (administrateur si mots de passe activés) | Profils disponibles |
| `POST /api/session` · `POST /api/logout` | public | Ouvrir, fermer une session |
| `GET` `PUT /api/me` | connecté | Lire, modifier son profil et sa photo |
| `GET /api/photos/:id` | public | Photo d'un profil |
| `POST /api/accounts` | connecté | Ajouter une personne sur son métier |
| `GET` `PUT /api/refuels` | flotte, portefeuille | Pleins importés |
| `GET` `PUT /api/budget` | flotte | Budget mensuel |
| `GET` `POST /api/recommendations` | portefeuille | Lister, créer |
| `PATCH /api/recommendations/:id` | portefeuille | Valider, refuser, rouvrir, commenter, suivre |
| `POST /api/recommendations/import` | portefeuille | Reprise depuis l'ancienne version |

Le périmètre des données (entreprise ou compte) est toujours déduit de la session, jamais de la requête.

## Configuration

`npm run setup` crée `.env` à partir de [.env.example](.env.example) : adresse de la base et port de l'API. Pour utiliser un autre serveur PostgreSQL, changer `DATABASE_URL` et mettre `DATABASE_EMBEDDED=false`. `.env` n'est pas versionné. Le port de l'API est pris en compte au build du frontend : relancer `npm run build` après l'avoir changé.

Si `API_KEY` est renseignée dans `.env`, Next.js l'ajoute côté serveur à chaque appel et Express refuse les appels qui ne la portent pas. Elle n'est jamais envoyée au navigateur.

## Recharge électrique

La page `/recharge` (lien depuis les trois espaces) affiche les bornes IZIVIA sur une carte : recherche par ville, adresse ou position, filtres, itinéraires, comparaison de stations, favoris, exports CSV et PDF.

| Besoin | Source | Clé |
| --- | --- | --- |
| Bornes | [Catalogue IZIVIA (EDF Open Data)](https://opendata.edf.fr/datasets/catalogue-des-donnees-izivia-des-bornes-electriques-de-recharge), qui renvoie vers des CSV IRVE sur data.gouv.fr | aucune |
| Bornes libres ou occupées | [Base nationale IRVE, données dynamiques](https://transport.data.gouv.fr) (Licence Ouverte) | aucune |
| Itinéraires, recherche de lieux | [IGN Géoplateforme](https://geoservices.ign.fr) | aucune |
| Trafic en temps réel, disponibilité des autres bornes (facultatif) | [TomTom Routing et EV Charging Availability](https://developer.tomtom.com) | `TOMTOM_API_KEY` |
| Fond de carte | OpenStreetMap (voir sa [politique d'usage](https://operations.osmfoundation.org/policies/tiles/) avant une mise en ligne) | aucune |

- Le serveur télécharge les bornes au premier usage, les met en cache dans `data/izivia.json` et les actualise après 24 h. Si la source est en panne, le dernier relevé reste servi.
- La disponibilité vient d'abord de la base nationale (rafraîchie toutes les 5 minutes, rapprochée par identifiant de point de charge, environ 28 % des points IZIVIA en décembre 2026). Sinon, avec `TOMTOM_API_KEY`, elle est demandée à TomTom à l'ouverture de la fiche ou lors d'une comparaison (borne à moins de 50 m, comptée sur le type de prise principal, gardée 3 minutes). Sans aucune des deux, l'application affiche « Non fournie en temps réel ».
- Sans `TOMTOM_API_KEY`, le trafic est une **estimation d'après le jour et l'heure**. Le risque d'attente est une **estimation** d'après les points libres au dernier relevé ou, à défaut, le nombre de points de charge.

## Données personnelles

« Mon compte » permet de télécharger ses données, de les effacer ou de supprimer son compte. La politique de confidentialité est sur `/confidentialite`.

## Back-office

Les pages d'administration (état, comptes, routes de l'API) sont sur `/backend`.

1. Définir `ADMIN_CODE` dans `.env`, puis relancer l'application.
2. Sur n'importe quelle page, faire **Maj + Tab + Espace** (hors d'un champ de saisie).
3. Saisir le code.

Le code est vérifié par Express et n'est jamais envoyé au navigateur. La session administrateur dure 8 h (cookie `HttpOnly`, jeton haché en base). `/backend` et `/api/overview` sont refusés sans elle, et les essais sont bloqués une minute après 5 erreurs. Après une mise à jour, relancer `npm run setup` pour appliquer les migrations.

## Données

Avec le PostgreSQL fourni, tout est dans `data/postgres/` (ignoré par Git) : sauvegarder ce dossier, application arrêtée, c'est sauvegarder l'application.

**Depuis l'ancienne version :**

- comptes, noms et photos : repris de `data/routalis.db` au premier `npm run setup`, si ce fichier est présent dans le dossier du projet ;
- pleins, budget, recommandations (auparavant dans le navigateur) : envoyés en base automatiquement à la première ouverture de chaque profil, **dans le même navigateur et à la même adresse** (`http://localhost:8000`).

Rien n'est effacé : ni l'ancienne base, ni les données du navigateur.
