#!/bin/sh
# Démarrage en production (image Docker) : migrations, comptes initiaux, puis l'API et le site.
# Seul Next.js écoute vers l'extérieur ; Express reste sur 127.0.0.1 dans le conteneur.
set -e
cd "$(dirname "$0")/.."
bin="$PWD/node_modules/.bin"
(cd backend && "$bin/prisma" migrate deploy && "$bin/tsx" src/init.ts)
exec "$bin/concurrently" -k -n api,web \
  "cd backend && exec $bin/tsx src/server.ts" \
  "cd frontend && exec $bin/next start -H 0.0.0.0 -p ${PORT:-3000}"
