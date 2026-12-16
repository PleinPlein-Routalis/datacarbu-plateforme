# Ce qui manque pour aller en production

L'application n'affiche que ce qu'elle peut calculer. Voici ce qui n'est pas réalisable avec les sources actuelles, et le point de branchement prévu.

| Fonction | Ce qui manque | État actuel | Où brancher |
| --- | --- | --- | --- |
| Authentification et permissions | Cloisonnement des données métier par entreprise (F-05) | Comptes, sessions et rôle gérés côté serveur (`server.mjs`, SQLite), serveur limité à `127.0.0.1`. Avant mise en ligne : HTTPS + cookie `Secure`, mots de passe attribués par un administrateur (aujourd'hui la première personne à ouvrir un profil choisit son mot de passe), limitation des tentatives | `server.mjs`. Chaque futur endpoint de données devra vérifier rôle et `company_id` de la session |
| Pleins, budgets, recommandations, suivi | Base de données et API (F-04, E03-3) | Import CSV, stockés en `localStorage` : propres à un navigateur, non partagés, effacés avec les données du site | `store` / `save` dans `site/js/ui.js` (à remplacer par des appels API, asynchrones) |
| Historique des prix du marché | Collecte planifiée (E01-1, E01-3) : l'API publique ne donne que le dernier prix par station | Historique limité aux prix payés dans les pleins importés | Nouveau chargeur à côté de `site/js/stations.js` |
| Prévisions à 7 jours, indice de confiance, alertes de variation | Historique + modèle qui bat la référence « prix inchangé » (Q-5, INV-5) | Non affichées, avec explication à l'écran | `FORECAST_MISSING` dans `site/js/flotte.js` et section 6 du rapport dans `portefeuille.js` |
| Commentaire de rapport par IA | Endpoint serveur gardant la clé du modèle (jamais dans le navigateur) | Rapport rédigé par des règles, signalé comme tel | `weeklyReport` dans `site/js/portefeuille.js` |
| Envoi des alertes et recommandations aux clients | Service d'envoi (mail, SMS) | Validation humaine puis envoi manuel, coché dans le suivi | `followUp` dans `site/js/portefeuille.js` |
| Distance routière et détour | Service d'itinéraire (décision D-02) | Distance à vol d'oiseau, indiquée comme telle ; itinéraire réel dans Google Maps | `distanceKm` dans `site/js/calc.js` |
| Stations acceptant la carte Routalis, enseignes | Liste à fournir (D-02) ; l'API publique n'a pas l'enseigne | Toutes les stations, identifiées par leur adresse | `toStation` dans `site/js/stations.js` |

## Règles de calcul

Les seuils d'anomalie sont regroupés dans `THRESHOLDS` (`site/js/calc.js`). Ce sont des valeurs de départ, à valider avec le métier.

- Station recommandée au conducteur : prix de moins de 24 h, pas de rupture déclarée, pas fermée d'après ses horaires.
- Économie potentielle : part payée au-dessus de la **médiane actuelle** du département (prix de moins de 7 jours). Ce n'est pas la médiane du jour du plein (E03-4), qui demandera l'historique.
- Économie réalisée : `(prix_reference × litres) − montant`, seulement sur les pleins qui portent un prix de référence.
- Consommation : litres ÷ km parcourus depuis le plein précédent du même véhicule ; suppose des pleins complets.
