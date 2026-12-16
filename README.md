# PleinPlein

Application carburant de Routalis, en trois espaces selon le profil :

- **Conducteur** (mobile) : la station la moins chère autour de lui, maintenant, et le GPS pour y aller
- **Gestionnaire de flotte** (ordinateur) : dépenses, budget, alertes, véhicules, simulateur d'économies
- **Chargé de clientèle** (ordinateur) : clients à accompagner, anomalies, rapports hebdomadaires, recommandations soumises à validation

Les prix des stations viennent en direct de data.economie.gouv.fr. Les dépenses et les clients sont calculés à partir d'un CSV de pleins importé dans l'application. Aucune donnée fictive n'est affichée.

> **État actuel :** démonstration. Les comptes (prénom, nom, photo), sans mot de passe, sont gérés par un petit serveur Node avec une base SQLite. Les données métier (pleins, budgets, recommandations) sont encore dans le navigateur. Voir [ce qui manque pour la production](docs/integrations.md).

## Lancer

Il faut Node 22.13 ou plus récent. Aucune installation de dépendance.

```bash
node server.mjs
```

Puis ouvrir http://localhost:8000. On clique sur un profil pour entrer, sans mot de passe. Une deuxième personne sur le même métier s’ajoute depuis « Mon compte ».

La base est créée dans `data/routalis.db` (ignorée par Git) : la sauvegarder, c'est sauvegarder les comptes et les photos. Pour réinitialiser tous les comptes, arrêter le serveur et supprimer ce fichier.

## Tester

```bash
node --test tests/*.test.mjs
```

## Structure

| Chemin | Contenu |
| --- | --- |
| `site/` | Application, HTML/CSS/JS sans étape de build |
| `site/js/calc.js` | Calculs métier (testés) |
| `site/js/stations.js` | Accès à l'API des prix |
| `site/js/conducteur.js`, `flotte.js`, `portefeuille.js` | Les trois espaces |
| `server.mjs` | Serveur : fichiers statiques, comptes, sessions, photos |
| `tests/` | Tests des calculs et du serveur |
| `docs/` | [Feuille de route](docs/feuille-de-route.md), [intégrations](docs/integrations.md) |
