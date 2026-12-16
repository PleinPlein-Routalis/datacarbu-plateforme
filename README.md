# PleinPlein

Plateforme de pilotage du prix du carburant pour les flottes professionnelles (Routalis).
Ce dépôt : **web + API REST**.

> **État actuel :** maquette de démonstration. Carte, listes de stations, filtres et prix des stations viennent en direct de data.economie.gouv.fr. Prévisions, alertes, journal et réponses de l’assistant sont écrits en dur, sans base de données.

## Ce que montre la démo

- Trois profils : gestionnaire de flotte, conducteur, chargé de clientèle
- Stations triées par prix, avec carte et mode plein soleil
- Historique et prévision à 7 jours
- Simulateur d'économies pour une flotte
- Assistant et validation humaine des alertes
- Journal de collecte

## Lancer la démo

```bash
cd site
python3 -m http.server 8000
```

Puis ouvrir http://localhost:8000

## Structure

| Dossier | Contenu |
| --- | --- |
| `site/` | Version compilée de la démo (le code source n'est pas dans ce dépôt) |
| `docs/` | [Feuille de route](docs/feuille-de-route.md) |

## Calendrier

Sept sprints, du 21/12/2026 au 05/02/2027, jusqu'à la démo aux clients pilotes. Détail dans la [feuille de route](docs/feuille-de-route.md).
