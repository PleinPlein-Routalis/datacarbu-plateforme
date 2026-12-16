// Lance une commande avec PostgreSQL disponible.
// Si DATABASE_EMBEDDED=true, démarre le PostgreSQL fourni par npm (données dans data/postgres) et l'arrête à la fin.
import { existsSync } from "node:fs";
import { connect } from "node:net";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import EmbeddedPostgres from "embedded-postgres";

const root = fileURLToPath(new URL("..", import.meta.url));
if (existsSync(root + ".env")) process.loadEnvFile(root + ".env");

let pg;
if (process.env.DATABASE_EMBEDDED === "true") {
  const url = new URL(process.env.DATABASE_URL);
  const port = Number(url.port);
  const running = await new Promise((done) => {
    const s = connect(port, "127.0.0.1", () => { s.end(); done(true); }).on("error", () => done(false));
  });
  if (!running) {
    const dir = root + "data/postgres";
    pg = new EmbeddedPostgres({
      databaseDir: dir, port, persistent: true,
      user: decodeURIComponent(url.username), password: decodeURIComponent(url.password),
      initdbFlags: ["--encoding=UTF8", "--locale=C"],
      postgresFlags: ["-c", "listen_addresses=127.0.0.1"],
      onLog: () => {}, onError: (e) => console.error(e),
    });
    if (!existsSync(dir + "/PG_VERSION")) await pg.initialise();
    await pg.start();
  }
}

const [cmd, ...args] = process.argv.slice(2);
const child = spawn(cmd, args, { stdio: "inherit", cwd: root });
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));
const code = await new Promise((done) => child.on("exit", (c) => done(c ?? 0)));
await pg?.stop();
process.exit(code);
