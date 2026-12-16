# Mettre PleinPlein en ligne

Par défaut l'application est locale et sans mot de passe. Ces étapes la préparent pour un serveur Linux (VPS) avec un nom de domaine. Elles n'ont pas encore été déroulées sur un vrai serveur : la connexion par mot de passe est testée en local, le reste est à valider lors de la première installation.

## Il faut

- un serveur avec Node 22.13 ou plus récent, lancé avec un utilisateur non root ;
- un nom de domaine qui pointe vers ce serveur ;
- [Caddy](https://caddyserver.com) (ou un autre proxy) pour le HTTPS ;
- un fournisseur de fond de carte : les tuiles d'OpenStreetMap [ne sont pas un service de production](https://operations.osmfoundation.org/policies/tiles/).

## Étapes

1. Cloner le dépôt sur le serveur, puis `npm run setup`.
2. Renseigner `.env` :

   ```ini
   AUTH_REQUIRED=true
   PUBLIC_HOST=pleinplein.example.fr
   API_KEY=            # une valeur aléatoire : openssl rand -hex 32
   ADMIN_CODE=         # 16 caractères minimum, sinon le back-office reste fermé. Vide : désactivé
   NEXT_PUBLIC_TILES_URL=https://…/{z}/{x}/{y}.png
   NEXT_PUBLIC_TILES_ATTRIBUTION=© …
   ```

   Changer aussi le mot de passe PostgreSQL de `DATABASE_URL` (avant le premier démarrage de la base), ou utiliser un PostgreSQL géré avec `DATABASE_EMBEDDED=false`.
3. Définir un mot de passe pour chaque compte : `npm run mot-de-passe`. Un compte sans mot de passe ne peut pas se connecter.
4. `npm run build`, puis `npm start` (à confier à systemd pour qu'il redémarre avec le serveur).
5. Mettre Caddy devant :

   ```caddy
   pleinplein.example.fr {
       reverse_proxy 127.0.0.1:8000
   }
   ```

Next.js et Express continuent de n'écouter que sur `127.0.0.1`. Seul Caddy est exposé.

## Ce que ces réglages changent

- La page d'accueil demande un nom et un mot de passe. La liste des profils et les photos ne sont plus publiques.
- 5 mots de passe faux pour un même nom bloquent ce nom pendant 15 minutes.
- Les cookies de session passent en `Secure` dès que `PUBLIC_HOST` est renseigné.
- Sans `AUTH_REQUIRED=true`, l'application refuse le nom de domaine public : un oubli ne l'ouvre pas à tous.

## Avant d'ouvrir au public

- Sauvegardes de la base, et un essai de restauration.
- Vérifier le droit de réutiliser les données IZIVIA : la plupart des jeux sur data.gouv.fr n'indiquent pas de licence.
- Compléter `/confidentialite` avec l'identité du responsable de traitement et un contact.
- Il n'y a pas de « mot de passe oublié » par e-mail : la réinitialisation se fait avec `npm run mot-de-passe`.
