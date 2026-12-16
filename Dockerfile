FROM node:22-bookworm-slim
# Prisma a besoin d'OpenSSL, absent de l'image slim.
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app

COPY package.json package-lock.json ./
COPY frontend/package.json frontend/
COPY backend/package.json backend/
# --include=dev : Coolify peut passer NODE_ENV=production au build, or le build a besoin de TypeScript et Tailwind.
RUN npm ci --include=dev

COPY . .
# Fond de carte : ces deux valeurs sont intégrées au JavaScript au moment du build.
ARG NEXT_PUBLIC_TILES_URL=""
ARG NEXT_PUBLIC_TILES_ATTRIBUTION=""
ENV NEXT_TELEMETRY_DISABLED=1
# Le .env vide est pour « npm run mot-de-passe -w backend », qui lit ../.env ; la configuration vient de l'environnement.
RUN npx prisma generate --schema backend/prisma/schema.prisma \
 && NEXT_PUBLIC_TILES_URL="$NEXT_PUBLIC_TILES_URL" NEXT_PUBLIC_TILES_ATTRIBUTION="$NEXT_PUBLIC_TILES_ATTRIBUTION" npm run build \
 && touch .env \
 && mkdir cache && chown -R node:node cache frontend/.next

ENV NODE_ENV=production IZIVIA_CACHE=/app/cache/izivia.json
USER node
EXPOSE 3000
CMD ["sh", "scripts/start-prod.sh"]
