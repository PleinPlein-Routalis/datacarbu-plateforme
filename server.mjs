// Serveur Routalis : fichiers de site/ + comptes utilisateurs (SQLite). Node ≥ 22.13, aucune dépendance.
import http from "node:http";
import { DatabaseSync } from "node:sqlite";
import { randomBytes, createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const SITE = join(here, "site");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png" };
const SESSION_DAYS = 30, MAX_PHOTO = 1024 * 1024, COOKIE = "routalis_session";

// Comptes initiaux. Le rôle et l'entreprise ne sont modifiables par aucune route de l'API.
const SEED = [
  ["u-mehdi", "Mehdi", "Benali", "conducteur", "Conducteur messagerie", "Messagerie Sud PME", "comp-messagerie"],
  ["u-claire", "Claire", "Martin", "flotte", "Gestionnaire de flotte", "Transports Martin BTP", "comp-martin"],
  ["u-thomas", "Thomas", "Girard", "portefeuille", "Chargé de clientèle", "Routalis · Portefeuille Sud-Est", "routalis"],
];

function openDb(path) {
  if (path !== ":memory:") mkdirSync(dirname(resolve(path)), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    CREATE TABLE IF NOT EXISTS comptes (
      id TEXT PRIMARY KEY, prenom TEXT NOT NULL, nom TEXT NOT NULL,
      route TEXT NOT NULL, role_label TEXT NOT NULL, company TEXT NOT NULL, company_id TEXT NOT NULL,
      photo BLOB, photo_version INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS sessions (
      jeton TEXT PRIMARY KEY, compte TEXT NOT NULL REFERENCES comptes(id), expire INTEGER NOT NULL);
  `);
  const add = db.prepare("INSERT OR IGNORE INTO comptes (id, prenom, nom, route, role_label, company, company_id) VALUES (?,?,?,?,?,?,?)");
  for (const row of SEED) add.run(...row);
  return db;
}

const sha = (t) => createHash("sha256").update(t).digest("hex");
class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function readJson(req) {
  // Exiger application/json empêche un formulaire d'un autre site d'appeler l'API.
  if (!req.headers["content-type"]?.startsWith("application/json")) throw new HttpError(415, "Format non accepté.");
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    if ((size += chunk.length) > MAX_PHOTO * 2) throw new HttpError(413, "Fichier trop volumineux.");
    chunks.push(chunk);
  }
  try {
    const v = JSON.parse(Buffer.concat(chunks));
    if (v && typeof v === "object") return v;
  } catch { /* traité ci-dessous */ }
  throw new HttpError(400, "Requête invalide.");
}

function cleanName(v, label) {
  const s = typeof v === "string" ? v.trim().replace(/\s+/g, " ") : "";
  if (!s || s.length > 60) throw new HttpError(400, `${label} : 1 à 60 caractères.`);
  return s;
}
function decodePhoto(v) {
  const m = typeof v === "string" && /^data:image\/jpeg;base64,([A-Za-z0-9+/]+=*)$/.exec(v);
  const buf = m && Buffer.from(m[1], "base64");
  if (!buf || buf.length > MAX_PHOTO || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) throw new HttpError(400, "Photo invalide.");
  return buf;
}

const publicAccount = (a) => ({ id: a.id, prenom: a.prenom, nom: a.nom, roleLabel: a.role_label,
  photo: a.photo_version && a.has_photo ? `/api/photos/${a.id}?v=${a.photo_version}` : null });
const ownAccount = (a) => ({ ...publicAccount(a), route: a.route, company: a.company, companyId: a.company_id });
const COLS = "id, prenom, nom, route, role_label, company, company_id, photo_version, photo IS NOT NULL AS has_photo";

export function createApp(dbPath) {
  const db = openDb(dbPath);
  const byId = (id) => db.prepare(`SELECT ${COLS} FROM comptes WHERE id = ?`).get(String(id));
  const token = (req) => new RegExp(`(?:^|;\\s*)${COOKIE}=([a-f0-9]{64})`).exec(req.headers.cookie ?? "")?.[1];
  function sessionAccount(req) {
    const t = token(req);
    const row = t && db.prepare("SELECT compte FROM sessions WHERE jeton = ? AND expire > ?").get(sha(t), Date.now());
    if (!row) throw new HttpError(401, "Connexion requise.");
    return byId(row.compte);
  }
  function json(res, status, body, headers = {}) {
    res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers });
    res.end(JSON.stringify(body));
  }
  const cookie = (value, maxAge) => `${COOKIE}=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}`;

  function openSession(req, res, a) {
    const old = token(req), t = randomBytes(32).toString("hex");
    db.prepare("DELETE FROM sessions WHERE expire <= ? OR jeton = ?").run(Date.now(), old ? sha(old) : "");
    db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(sha(t), a.id, Date.now() + SESSION_DAYS * 86400000);
    return json(res, 200, ownAccount(a), { "Set-Cookie": cookie(t, SESSION_DAYS * 86400) });
  }

  async function api(req, res, path) {
    // Sans mot de passe, l'API ne répond qu'aux pages ouvertes en local (protège du DNS rebinding).
    if (!process.env.HOST && !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host ?? "")) throw new HttpError(403, "Accès local uniquement.");
    const route = `${req.method} ${path}`;
    if (route === "GET /api/comptes") {
      return json(res, 200, db.prepare(`SELECT ${COLS} FROM comptes ORDER BY rowid`).all()
        .map((a) => ({ ...publicAccount(a), route: a.route })));
    }
    const photo = /^\/api\/photos\/([\w-]+)$/.exec(path);
    if (req.method === "GET" && photo) {
      const row = db.prepare("SELECT photo FROM comptes WHERE id = ?").get(photo[1]);
      if (!row?.photo) throw new HttpError(404, "Pas de photo.");
      res.writeHead(200, { "Content-Type": "image/jpeg", "X-Content-Type-Options": "nosniff", "Cache-Control": "no-cache" });
      return res.end(row.photo);
    }
    if (route === "POST /api/connexion") {
      const body = await readJson(req);
      // Sans mot de passe : choisir un compte ouvre une session limitée à ce compte.
      const a = byId(body.id);
      if (!a) throw new HttpError(404, "Compte introuvable.");
      return openSession(req, res, a);
    }
    if (route === "POST /api/comptes") {
      // Nouveau compte personnel : le métier vient de la session, et ses données ont leur propre espace.
      const me = sessionAccount(req);
      const body = await readJson(req);
      const id = `u-${randomBytes(8).toString("hex")}`;
      db.prepare("INSERT INTO comptes (id, prenom, nom, route, role_label, company, company_id) VALUES (?,?,?,?,?,?,?)")
        .run(id, cleanName(body.prenom, "Prénom"), cleanName(body.nom, "Nom"), me.route, me.role_label, me.company, id);
      return openSession(req, res, byId(id));
    }
    if (route === "POST /api/deconnexion") {
      await readJson(req);
      const t = token(req);
      if (t) db.prepare("DELETE FROM sessions WHERE jeton = ?").run(sha(t));
      return json(res, 200, {}, { "Set-Cookie": cookie("", 0) });
    }
    if (route === "GET /api/moi") return json(res, 200, ownAccount(sessionAccount(req)));
    if (route === "PUT /api/moi") {
      // Le compte modifié est toujours celui de la session. Seuls prénom, nom et photo sont lus.
      const me = sessionAccount(req);
      const body = await readJson(req);
      const prenom = cleanName(body.prenom, "Prénom"), nom = cleanName(body.nom, "Nom");
      if (body.photo === undefined) {
        db.prepare("UPDATE comptes SET prenom = ?, nom = ? WHERE id = ?").run(prenom, nom, me.id);
      } else {
        const blob = body.photo === null ? null : decodePhoto(body.photo);
        db.prepare("UPDATE comptes SET prenom = ?, nom = ?, photo = ?, photo_version = photo_version + 1 WHERE id = ?").run(prenom, nom, blob, me.id);
      }
      return json(res, 200, ownAccount(byId(me.id)));
    }
    throw new HttpError(404, "Route inconnue.");
  }

  async function file(req, res, path) {
    if (req.method !== "GET" && req.method !== "HEAD") throw new HttpError(405, "Méthode non autorisée.");
    const full = resolve(SITE, "." + (path === "/" ? "/index.html" : path));
    const type = TYPES[extname(full)];
    if (!full.startsWith(SITE + sep) || !type) throw new HttpError(404, "Introuvable.");
    const body = await readFile(full).catch(() => { throw new HttpError(404, "Introuvable."); });
    res.writeHead(200, { "Content-Type": type, "X-Content-Type-Options": "nosniff", "Cache-Control": "no-cache" });
    res.end(body);
  }

  const server = http.createServer(async (req, res) => {
    try {
      let path;
      try { path = decodeURIComponent(new URL(req.url, "http://x").pathname); } catch { throw new HttpError(400, "URL invalide."); }
      await (path.startsWith("/api/") ? api(req, res, path) : file(req, res, path));
    } catch (e) {
      if (!(e instanceof HttpError)) console.error(e);
      json(res, e.status ?? 500, { erreur: e instanceof HttpError ? e.message : "Erreur du serveur." });
    }
  });
  server.on("close", () => db.close());
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = process.env.PORT || 8000;
  createApp(process.env.ROUTALIS_DB || join(here, "data", "routalis.db"))
    .listen(port, process.env.HOST || "127.0.0.1", () => console.log(`Routalis : http://localhost:${port}`));
}
