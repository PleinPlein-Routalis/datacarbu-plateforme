# PleinPlein

Application carburant de Routalis, en trois espaces selon le profil :

- **Conducteur** (mobile) : la station la moins chère autour de lui, maintenant, et le GPS pour y aller
- **Gestionnaire de flotte** (ordinateur) : dépenses, budget, alertes, véhicules, simulateur d'économies
- **Chargé de clientèle** (ordinateur) : clients à accompagner, anomalies, rapports hebdomadaires, recommandations soumises à validation

Les prix des stations viennent en direct de data.economie.gouv.fr. Les dépenses et les clients sont calculés à partir d'un CSV de pleins importé dans l'application. Aucune donnée fictive n'est affichée.

> **État actuel :** démonstration sans serveur. L'authentification et la séparation des rôles sont côté navigateur uniquement. Voir [ce qui manque pour la production](docs/integrations.md).

## Lancer

```bash
cd site
python3 -m http.server 8000
```

Puis ouvrir http://localhost:8000

## Tester les calculs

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
| `tests/` | Tests des calculs |
| `docs/` | [Feuille de route](docs/feuille-de-route.md), [intégrations](docs/integrations.md) |
