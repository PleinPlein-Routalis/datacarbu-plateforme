# PleinPlein - feuille de route (aperçu)

Début S1 : 21/12/2026. Capacité supposée ~20 points par sprint (à corriger après S2).
Le board vivant est le GitHub Projects de l'organisation ; ce fichier est l'aperçu du backlog initial.

## Sprints et jalons

| Sprint | Dates | Jalon | Points |
|---|---|---|---|
| S1 | 21/12 au 25/12 | M0 · Fondations prêtes | 17 |
| S2 | 28/12 au 01/01 | M1 · Collecte fiable | 20 |
| S3 | 04/01 au 08/01 | M2 · Conducteur : station en 10 s | 21 |
| S4 | 11/01 au 15/01 | M3 · Gestionnaire : pleins et vue client | 20 |
| S5 | 18/01 au 22/01 | M4 · Alerte de dérive et agents Mastra | 21 |
| S6 | 25/01 au 29/01 | M5 · Recette et sécurité | 15 |
| S7 | 01/02 au 05/02 | M6 · Démo aux clients pilotes | 7 |
| Après la démo | - | conditionnel | 21 |

## S1 · M0 · Fondations prêtes

### F-01 · Mettre en place le VPS (Coolify, Traefik) avec HTTPS [Must, 3 pts]
- app.pleinplein.fr et api.pleinplein.fr répondent en HTTPS
- Seul le port 443 est exposé (scan de ports fait et consigné)
- Un push sur main déploie automatiquement sur staging

### F-02 · Brancher la CI GitHub Actions et protéger la branche main [Must, 3 pts]
- Lint, tests et build tournent sur chaque PR dans les 3 dépôts
- Merge bloqué si la CI est rouge
- Une relecture d'un autre membre est obligatoire avant merge

### F-03 · Gérer les secrets : aucun mot de passe ni token dans Git [Must, 2 pts]
- gitleaks tourne en CI et bloque la PR en cas de fuite
- Un .env.example existe, les vrais secrets sont dans Coolify
- Historique Git scanné : 0 secret

### F-04 · Déployer PostgreSQL 16 avec le schéma de l'étape 1 et le compte ro_analyst [Must, 5 pts] (après F-01)
- Scripts SQL rejouables depuis une base vide
- ro_analyst est en lecture seule : un test d'écriture est refusé (INV-3)
- Port 5432 fermé, accès admin par tunnel SSH uniquement
- Sauvegarde quotidienne S3 en place et restaurée une fois avec succès

### D-01 · Décision OQ-1 : transactions des cartes et composition des flottes disponibles ? [Must, 1 pt]
Décision de : Inès Garnier. Repli : sans réponse à la fin de S1, données de flotte simulées, étiquetées « SIMULÉ » à l'écran ; OKR-1 mesuré par simulation.
- Réponse écrite d'Inès OU bascule actée sur des données simulées
- Décision reportée dans le PRD (OQ-1 fermée)

### D-02 · Décision OQ-6 / OQ-7 : stations acceptant la carte Routalis et calcul du détour [Must, 1 pt]
Décision de : Inès Garnier, Karim Haddad. Repli : sans réponse à la fin de S1, distance à vol d'oiseau × 1,3 et toutes les stations ouvertes, marqué « provisoire ».
- Source de la liste des stations choisie, ou liste simulée assumée
- Méthode de détour écrite (trajet réel ou distance à vol d'oiseau × coefficient)

### D-03 · Décision OQ-8 : une alerte à texte fixe est-elle soumise à la validation humaine (INV-4) ? [Must, 1 pt]
Décision de : Léa Fontaine, Karim Haddad. Repli : sans réponse, l'alerte à texte fixe part seule, tout texte rédigé par un agent est validé par un humain.
- Réponse écrite de Léa et Karim
- INV-4 reformulé dans le PRD si besoin

### D-04 · Décision OQ-2 : clients pilotes et date de la démo [Must, 1 pt]
Décision de : Direction, Léa Fontaine. Repli : sans réponse, démo planifiée fin de S7 avec des testeurs du réseau de l'équipe.
- Date de démo fixée et jalon M6 recalé
- Au moins 3 pilotes ou testeurs nommés (5 visés pour OKR-4)

## S2 · M1 · Collecte fiable

### F-05 · Authentification JWT et cloisonnement par entreprise [Must, 5 pts] (après F-04)
- Login JWT pour les 3 rôles : conducteur, gestionnaire, chargé de clientèle
- Un client ne lit jamais les données d'un autre (test automatisé)
- Mots de passe hachés, aucun mot de passe en clair en base ni dans les logs

### E01-1 · Collecter les prix automatiquement toutes les 30 minutes [Must, 5 pts] (après F-04)
En tant que membre de l'équipe, je veux que les prix soient collectés seuls, afin que la plateforme affiche des prix à jour.
- Cron toutes les 30 min sur le VPS, appel à l'API data.economie.gouv.fr
- Insertion idempotente : rejouer ne crée aucun doublon
- Prix ≤ 0 ou > 5 €/L conservés avec est_anomalie, jamais rejetés par un CHECK
- Chaque prix porte sa date de collecte (INV-1)

### E01-2 · Tenir un journal de collecte [Must, 2 pts] (après E01-1)
En tant que membre de l'équipe, je veux un journal de chaque collecte, afin de repérer vite une panne.
- Chaque exécution écrit une ligne : date, source, statut (réussie, partielle, échouée), nombre de lignes
- Un échec est visible dans le journal en moins d'une minute

### E01-3 · Charger l'historique complet de façon rejouable [Must, 3 pts] (après F-04)
En tant qu'analyste, je veux tout l'historique des prix, afin d'évaluer les calculs et la prévision.
- Rejouer le chargement deux fois donne exactement le même état (comptes identiques)
- Couverture de l'historique documentée (aujourd'hui : S1 2026)
- Durée de chargement consignée

### E01-4 · Exclure les stations fermées et les carburants en rupture [Must, 3 pts] (après E01-1)
En tant que conducteur, je veux qu'une station fermée ou en rupture ne me soit jamais proposée, afin de ne pas perdre de temps.
- Les ruptures sont stockées à part des prix
- Une vue « prix disponibles » exclut stations fermées et carburants en rupture (INV-2)
- Test sur des cas réels du jeu de données

### E01-5 · Prévenir l'équipe quand la collecte échoue [Should, 2 pts] (après E01-2)
En tant que membre de l'équipe, je veux être prévenu d'un échec de collecte, afin de réparer avant que les prix soient périmés.
- Un échec crée une notification (mail ou issue GitHub automatique) en moins d'une heure
- La note d'incident ne modifie jamais la base (lecture seule)

## S3 · M2 · Conducteur : station en 10 s

### E02-1 · Recommander les 3 meilleures stations avec gain net, détour et heure du prix [Must, 5 pts] (après E01-4)
En tant que conducteur, je veux voir les 3 meilleures stations pour mon carburant, afin de choisir sans réfléchir à l'arrêt.
- 3 stations triées par gain net ; chaque ligne montre prix, gain net en €, détour en km, heure du prix (INV-1)
- Prix de plus de 24 h jamais recommandé (INV-8)
- Stations fermées ou en rupture exclues (INV-2)
- Calcul exact et reproductible, sans modèle de langage
- Cas limites testés (moins de 3 stations, aucune station)

### E02-2 · Appliquer le détour maximum et la liste des stations acceptant la carte [Must, 3 pts] (après E02-1, D-02)
En tant que conducteur, je veux que seules des stations raisonnables et utilisables avec ma carte me soient proposées.
- Détour maximum de 3 km par défaut, paramétrable
- Seules les stations acceptant la carte Routalis sont proposées (source : décision D-02)
- Tests sur les deux filtres

### E02-3 · Écran conducteur lisible à l'arrêt, en plein soleil [Must, 5 pts] (après E02-1, F-05)
En tant que conducteur, je veux ouvrir l'application à l'arrêt et voir la bonne station tout de suite.
- Carburant mémorisé, 3 stations visibles sans défiler
- Fort contraste et gros chiffres
- Localisation refusée : saisie d'une ville ou choix d'un dépôt
- Composants conformes RGAA (INV-6)
- Mesure en test utilisateur : station trouvée en moins de 10 s (OKR-2, voir Q-4)

### E03-1 · Enregistrer les règles du client avec historique [Must, 3 pts] (après F-05)
En tant que gestionnaire, je veux fixer mes règles de plein et en garder l'historique, afin de les justifier.
- Détour maximum et liste de stations autorisées enregistrés par client
- Chaque modification crée une version (qui, quand, avant, après)
- Une station hors liste n'est jamais proposée (INV-9, test)

### E03-3 · Importer les pleins (ou un jeu simulé) [Must, 3 pts] (après D-01, F-04)
En tant que gestionnaire, je veux que mes pleins soient dans la plateforme, afin de les analyser.
- Table des pleins : véhicule, station, date, prix payé
- Si OQ-1 est négative : jeu simulé, étiqueté « SIMULÉ » à l'écran
- Import rejouable sans doublon

### Q-5 · Évaluer la prévision J+7 face à la référence naïve (OKR-3) [Should, 2 pts] (après E01-3)
- MAE et RMSE par département contre « prix de demain = prix d'aujourd'hui »
- Résultat publié même défavorable
- Décision écrite : E07 entre ou non dans le produit (INV-5)

## S4 · M3 · Gestionnaire : pleins et vue client

### E03-4 · Comparer chaque plein à la médiane des stations à 5 km le même jour [Must, 5 pts] (après E03-3, E01-4)
En tant que gestionnaire, je veux comparer chaque plein au prix local du jour, afin de repérer les surcoûts.
- Médiane calculée sur les stations à 5 km, même jour, même carburant
- Écart affiché en € et en %
- Calcul reproductible : test sur un jeu de données figé
- Cas sans station dans 5 km géré

### E03-2 · Écran des règles avec aperçu d'impact avant enregistrement [Must, 5 pts] (après E03-1, E03-3)
En tant que gestionnaire, je veux voir l'effet d'une règle avant de l'appliquer, afin de ne pas me tromper.
- Toute modification affiche un aperçu chiffré (€ par mois, nombre de stations) avant validation
- Annulation possible, historique consultable

### E05-1 · Vue client d'une page pour la chargée de clientèle [Must, 5 pts] (après E03-4, F-05)
En tant que chargée de clientèle, je veux une vue d'une page sur un client, afin de lui répondre pendant l'appel.
- Dépense, surcoût évitable et stations les plus utilisées sur une page
- Affichée en moins de 5 secondes (mesuré)
- Chiffres datés (INV-1) ; accès limité au portefeuille de la chargée de clientèle

### E10-1 · Créer 5 outils Mastra typés en lecture seule [Must, 5 pts] (après F-04, E01-4)
- Au moins 5 outils, chacun avec schéma d'entrée et de sortie typé (Zod)
- Connexion via ro_analyst uniquement (INV-3) ; test : aucune écriture possible
- Tests unitaires par outil

## S5 · M4 · Alerte de dérive et agents Mastra

### E04-1 · Calculer la dérive de coût hebdomadaire (marché contre choix de station) [Must, 5 pts] (après E03-4)
En tant que gestionnaire, je veux savoir si ma hausse vient du marché ou de mes choix, afin d'agir au bon endroit.
- Décompose la hausse en part marché (prix local) et part choix de stations
- Test sur un jeu de données figé
- Seuil paramétrable par client

### E04-2 · Workflow Mastra hebdomadaire d'alerte (étapes fixes, texte fixe) [Must, 5 pts] (après E04-1, D-03)
En tant que gestionnaire, je veux être alerté plutôt que d'ouvrir un tableau de bord chaque jour.
- Étapes fixes : calcul, seuil, alerte ; aucun modèle de langage
- Une alerte par client et par semaine au plus (test)
- Journal d'exécution ; reprise possible après échec

### E04-3 · Écran d'alerte avec les 5 véhicules les plus en surcoût [Must, 3 pts] (après E04-2, E03-2)
En tant que gestionnaire, je veux comprendre une alerte en un écran et ajuster mes règles.
- L'alerte indique la part marché et la part stations
- Liste des 5 véhicules les plus en surcoût
- Lien direct vers l'écran des règles (aperçu d'impact)

### E10-2 · Créer 3 agents Mastra dont un superviseur [Must, 5 pts] (après E10-1)
- Un superviseur qui route vers 2 agents spécialisés
- Chaque agent n'a accès qu'à ses outils ; Studio Mastra désactivé en production
- Chaque agent rattaché à un cas d'usage du PRD, sinon retiré
- À VALIDER (Léa, Karim) : le PRD v3 ne prévoit qu'un agent conditionnel (E08), le sujet en demande 3

### E10-3 · Livrer 2 workflows dont un avec pause et validation humaine [Must, 3 pts] (après E04-2, E10-2)
- W1 : alerte hebdomadaire (E04-2)
- W2 : message client rédigé par un agent, mis en attente jusqu'au clic d'un humain (INV-4)
- Rien ne part sans validation ; la validation est tracée

## S6 · M5 · Recette et sécurité

### E10-4 · Évaluer les agents : 20 questions, agent unique contre multi-agents [Must, 3 pts] (après E10-2)
- 20 questions avec réponse attendue
- Score des deux architectures consigné, hallucinations relevées
- Conclusion écrite

### Q-1 · Tests de bout en bout des 3 parcours (UJ-1, UJ-2, UJ-3) [Must, 3 pts] (après E02-3, E04-3, E05-1)
- Un test automatisé par parcours, joué en CI
- Les invariants INV-1, 2, 8, 9 sont vérifiés par des tests

### Q-2 · Auditer l'accessibilité RGAA des écrans Must [Must, 3 pts] (après E02-3, E04-3, E05-1)
- Grille RGAA remplie pour chaque écran
- 0 non-conformité bloquante restante

### Q-3 · Revue de sécurité [Must, 3 pts] (après E10-3)
- Scan des dépendances et des secrets : 0 alerte critique
- Ports vérifiés, JWT revu, Studio Mastra désactivé
- INV-3, INV-7 et INV-9 vérifiés par des tests
- Rapport court rédigé

### Q-4 · Tests utilisateurs avec au moins 5 personnes [Must, 3 pts] (après E02-3, E05-1)
- 5 personnes minimum, temps chronométré pour trouver une station (cible < 10 s, OKR-2)
- Nombre de testeurs réels consigné (OKR-4)
- Compte rendu avec les corrections décidées

## S7 · M6 · Démo aux clients pilotes

### Q-6 · Runbook d'exploitation et restauration de sauvegarde [Must, 2 pts] (après F-04, E01-5)
- Runbook : déploiement, incident de collecte, restauration
- Une restauration rejouée devant l'équipe

### Q-7 · Préparer et répéter la démo aux clients pilotes [Must, 3 pts] (après Q-4)
- Scénario chronométré sur UJ-1, UJ-2, UJ-3 ; jeu de données figé
- Plan B hors ligne (vidéo ou captures)
- Une répétition générale complète

### Q-8 · Recette finale et version v1.0 [Must, 2 pts] (après Q-1, Q-2, Q-3)
- Cahier de recette rempli pour tous les Must
- Anomalies connues listées
- Tag v1.0 posé

## Après la démo (conditionnel)

### E06-1 · Rapport mensuel PDF validé avant envoi [Should, 5 pts] (après E03-4)
En tant que gestionnaire, je veux un rapport mensuel prêt à transmettre à ma direction.
- Rapport généré pour une flotte
- Envoi bloqué tant qu'un humain n'a pas validé (INV-4)

### E07-1 · Tendance des prix à 2 à 4 semaines (si OKR-3 est au moins Passable) [Should, 5 pts] (après Q-5)
En tant que gestionnaire, je veux voir la tendance des prix, avec sa marge d'erreur.
- Livrée seulement si Q-5 montre une prévision meilleure que la référence
- Marge d'erreur toujours affichée (INV-5)

### E08-1 · Agent « Analyste d'écarts » en lecture seule (si US11 validée) [Should, 8 pts] (après E10-2, E04-2)
En tant que gestionnaire, je veux poser une question libre sur un surcoût.
- Entre dans le produit seulement si US11 est validée (OQ-9)
- Lecture seule, outils à paramètres fixes, aucun envoi (INV-3, INV-4)

### E09-1 · Signaler un prix erroné en deux appuis [Could, 3 pts] (après E02-3)
En tant que conducteur, je veux signaler un prix faux, afin d'éviter que d'autres se déplacent pour rien.
- Le signalement crée une demande de vérification
- Deux appuis au plus depuis la fiche station

## Risques

| ID | Type | Risque | Réponse prévue | Déclencheur | Responsable |
|---|---|---|---|---|---|
| R1 | Technique | La prévision ne bat pas la référence naïve | INV-5 : pas de prévision affichée ; E07 conditionnel ; la démo tient sans prévision | Q-5 (S3) : MAE ≥ référence | Data |
| R2 | Technique | Format de l'API publique modifié | Journal de collecte, alerte d'échec (E01-5), tests de contrat, dernier prix valide conservé | Collecte partielle ou échouée | Collecte |
| R3 | Technique | Données erronées (prix aberrants, stations fermées) | est_anomalie, INV-2, INV-8, tests sur cas réels | Prix hors 0–5 €/L | Data |
| R4 | Technique | Transactions des cartes indisponibles (OQ-1) | Données simulées étiquetées ; OKR-1 mesuré par simulation | Pas de réponse d'Inès fin S1 | Produit |
| R5 | Technique | Liste des stations carte et détour non fournis (OQ-6/7) | Repli : distance à vol d'oiseau × 1,3, marqué provisoire | Pas de réponse fin S1 | Produit |
| R6 | Technique | Agents Mastra peu fiables ou sans cas d'usage (PRD v3 : 1 agent, sujet : 3) | Outils en lecture seule, 20 questions d'évaluation, E04 sans IA, arbitrage Léa/Karim | E10-2 non validé en S4 | Agents |
| R7 | Technique | Exposition du VPS ou fuite de secret | Traefik seul exposé, gitleaks en CI, Studio désactivé, revue Q-3 | Alerte gitleaks ou scan de ports | Infra |
| R8 | Délai | Trop de périmètre pour 7 semaines (capacité supposée ~20 points par sprint) | Must seulement, Should/Could hors sprints ; vélocité mesurée en S1-S2 ; on coupe E05 avant E04 | Vélocité S2 < 15 points | Chef de projet |
| R9 | Délai | Décisions des validateurs trop lentes | Décisions D-01 à D-04 limitées à S1 avec repli écrit par défaut | Décision non reçue à la date | Chef de projet |
| R10 | Délai | Période des fêtes (S2-S3) : disponibilité réduite | Charge S2 calée sur les présents ; S7 gardée comme tampon | Moins de 3 personnes dispo | Équipe |
| R11 | Équipe | Charge inégale ou personne clé absente | Binômes sur F-04, E03-4, E10 ; PR relues par un pair ; CLAUDE.md à jour | Une personne > 40 % des points | Chef de projet |
| R12 | Équipe | Trois dépôts désynchronisés ou conflits de merge | PR petites, main protégée, CI obligatoire | PR ouverte > 2 jours | Équipe |
| R13 | Équipe | Code généré par IA non relu ou non compris | Relecture humaine obligatoire, tests dans chaque story, DoD | PR sans relecteur | Équipe |
| R14 | Équipe | Personas non confirmés par de vrais utilisateurs | Q-4 : 5 personnes minimum, corrections avant la démo | Moins de 5 testeurs en S6 | Produit |
