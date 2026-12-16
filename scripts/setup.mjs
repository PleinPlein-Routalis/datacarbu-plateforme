// Prépare le projet : .env, migrations, comptes initiaux ou reprise de l'ancienne base.
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
if (!existsSync(".env")) copyFileSync(".env.example", ".env");
else {
  // .env d'une version antérieure (SQLite) : on remplace l'adresse de la base, le reste est conservé.
  const env = readFileSync(".env", "utf8");
  if (/^DATABASE_URL="?file:/m.test(env)) {
    const lines = readFileSync(".env.example", "utf8").split("\n").filter((l) => /^DATABASE_(URL|EMBEDDED)=/.test(l));
    writeFileSync(".env", env.replace(/^DATABASE_URL=.*$/m, lines.join("\n")));
  }
}
mkdirSync("data", { recursive: true });
execSync("node scripts/with-db.mjs npm run prepare-db -w backend", { stdio: "inherit" });
