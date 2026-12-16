// Prépare le projet : .env, base de données (migrations), comptes initiaux ou reprise de l'ancienne base.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL("..", import.meta.url)));
if (!existsSync(".env")) copyFileSync(".env.example", ".env");
process.loadEnvFile(".env");
mkdirSync("data", { recursive: true });
const run = (cmd) => execSync(cmd, { stdio: "inherit", cwd: "backend" });
run("npx prisma generate");
run("npx prisma migrate deploy");
run("npx tsx src/init.ts");
