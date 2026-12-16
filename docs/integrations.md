# Ce qui manque pour aller en production

L'application n'affiche que ce qu'elle peut calculer. Voici ce qui n'est pas réalisable avec les sources actuelles, et le point de branchement prévu.

| Fonction | Ce qui manque | État actuel | Où brancher |
| --- | --- | --- | --- |
| Authentification | Une vraie authentification | **Aucun mot de passe** : quiconque ouvre l'application peut entrer dans n'importe quel compte. Frontend et API limités à `127.0.0.1`. Sessions, rôles et cloisonnement des données gérés côté serveur. Avant mise en ligne : authentification, HTTPS, cookie `Secure` | `backend/src/routes/accounts.ts` (`POST /session`) et `backend/src/middleware/auth.ts` |
| Données partagées entre postes | Hébergement | Pleins, budgets, recommandations et suivi sont en base PostgreSQL (`data/postgres/` par défaut), sur la machine qui lance l'application | `backend/prisma/schema.prisma` et `DATABASE_URL` dans `.env` |
| Historique des prix du marché | Collecte planifiée (E01-1, E01-3) : l'API publique ne donne que le dernier prix par station | Historique limité aux prix payés dans les pleins importés | Nouveau chargeur à côté de `frontend/src/lib/stations.ts` |
| Prévisions à 7 jours, indice de confiance, alertes de variation | Historique + modèle qui bat la référence « prix inchangé » (Q-5, INV-5) | Non affichées, avec explication à l'écran | `FORECAST_MISSING` dans `frontend/src/features/fleet/alerts.tsx` et section 6 du rapport dans `frontend/src/features/portfolio/report.ts` |
| Commentaire de rapport par IA | Endpoint serveur gardant la clé du modèle (jamais dans le navigateur) | Rapport rédigé par des règles, signalé comme tel | `weeklyReport` dans `frontend/src/features/portfolio/report.ts` |
| Envoi des alertes et recommandations aux clients | Service d'envoi (mail, SMS) | Validation humaine puis envoi manuel, coché dans le suivi | `FollowUp` dans `frontend/src/features/portfolio/recommendations.tsx` |
| Distance routière et détour | Service d'itinéraire (décision D-02) | Distance à vol d'oiseau, indiquée comme telle ; itinéraire réel dans Google Maps | `distanceKm` dans `frontend/src/lib/calc.ts` |
| Stations acceptant la carte Routalis, enseignes | Liste à fournir (D-02) ; l'API publique n'a pas l'enseigne | Toutes les stations, identifiées par leur adresse | `toStation` dans `frontend/src/lib/stations.ts` |

## Règles de calcul

Les seuils d'anomalie sont regroupés dans `THRESHOLDS` (`frontend/src/lib/calc.ts`). Ce sont des valeurs de départ, à valider avec le métier.

- Station recommandée au conducteur : prix de moins de 24 h, pas de rupture déclarée, pas fermée d'après ses horaires.
- Économie potentielle : part payée au-dessus de la **médiane actuelle** du département (prix de moins de 7 jours). Ce n'est pas la médiane du jour du plein (E03-4), qui demandera l'historique.
- Économie réalisée : `(prix_reference × litres) − montant`, seulement sur les pleins qui portent un prix de référence.
- Consommation : litres ÷ km parcourus depuis le plein précédent du même véhicule ; suppose des pleins complets.
