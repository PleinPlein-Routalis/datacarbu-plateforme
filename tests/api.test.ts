// Tests de l'API sur un PostgreSQL temporaire, migré comme en vrai.
import EmbeddedPostgres from "embedded-postgres";
import { createServer } from "node:net";
import { test } from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { AddressInfo } from "node:net";

const jpeg = "data:image/jpeg;base64," + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString("base64");

test("API : comptes, sessions, rôles, cloisonnement, reprise de l'ancienne base", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "pleinplein-test-"));
  const port = await new Promise<number>((done) => {
    const s = createServer().listen(0, "127.0.0.1", () => { const { port } = s.address() as AddressInfo; s.close(() => done(port)); });
  });
  const pg = new EmbeddedPostgres({ databaseDir: join(dir, "pg"), port, user: "test", password: "test", persistent: false,
    initdbFlags: ["--encoding=UTF8", "--locale=C"], onLog: () => {}, onError: () => {} });
  t.after(async () => { await pg.stop(); rmSync(dir, { recursive: true, force: true }); });
  await pg.initialise();
  await pg.start();

  // Ancienne base, avec un prénom modifié : la reprise doit le conserver.
  const old = new DatabaseSync(join(dir, "old.db"));
  old.exec(`CREATE TABLE comptes (id TEXT, prenom TEXT, nom TEXT, route TEXT, role_label TEXT, company TEXT, company_id TEXT, photo BLOB, photo_version INTEGER);
    INSERT INTO comptes VALUES ('u-mehdi','Medhi','Benali','conducteur','Conducteur messagerie','Messagerie Sud PME','comp-messagerie', X'ffd8ff01', 2);
    INSERT INTO comptes VALUES ('u-claire','Claire','Martin','flotte','Gestionnaire de flotte','Transports Martin BTP','comp-martin', NULL, 0);
    INSERT INTO comptes VALUES ('u-thomas','Thomas','Girard','portefeuille','Chargé de clientèle','Routalis · Portefeuille Sud-Est','routalis', NULL, 0);`);
  old.close();

  const env = { ...process.env, DATABASE_URL: `postgresql://test:test@127.0.0.1:${port}/test`, LEGACY_DB: join(dir, "old.db") };
  const run = (cmd: string) => execSync(cmd, { cwd: new URL("../backend", import.meta.url), env, stdio: "pipe" });
  run("npx prisma migrate deploy");
  run("npx tsx src/init.ts");
  run("npx tsx src/init.ts"); // rejouable sans doublon

  process.env.DATABASE_URL = env.DATABASE_URL;
  process.env.IZIVIA_CACHE = join(dir, "izivia.json");
  writeFileSync(process.env.IZIVIA_CACHE, JSON.stringify({ chargeLe: Date.now(), sourcesEnEchec: 0, stations: [
    { id: "FRTEST1", nom: "Test Toulon", adresse: "", lat: 43.121, lng: 5.931, points: 4, puissanceMax: 50, connecteurs: [], pdc: ["FRTESTP1", "FRTESTP2"] },
    { id: "FRTEST2", nom: "Test Lille", adresse: "", lat: 50.63, lng: 3.06, points: 1, puissanceMax: 22, connecteurs: [], pdc: [] },
  ] }));
  // Disponibilité en direct : servie localement, aucun appel réseau dans les tests.
  const network = globalThis.fetch;
  globalThis.fetch = async (input, init) => String(input).startsWith("https://proxy.transport.data.gouv.fr/")
    ? new Response(`id_pdc_itinerance,etat_pdc,occupation_pdc,horodatage\nFRTESTP1,en_service,libre,${new Date().toISOString()}\nFRTESTP2,en_service,occupe,${new Date().toISOString()}`)
    : network(input, init);
  t.after(() => { globalThis.fetch = network; });
  const { app } = await import("../backend/src/app.ts");
  const { db } = await import("../backend/src/lib/db.ts");
  const server = app.listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const stopApp = async () => { server.close(); server.closeAllConnections(); await db.$disconnect(); };
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;

  const call = async (method: string, path: string, body?: unknown, cookie?: string) => {
    const res = await fetch(base + path, {
      method,
      headers: { "Content-Type": "application/json", ...(cookie && { Cookie: cookie }) },
      body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
    });
    const text = await res.text();
    let data: any = text;
    try { data = JSON.parse(text); } catch { /* binaire */ }
    return { status: res.status, data, cookie: res.headers.get("set-cookie")?.split(";")[0] };
  };
  const login = async (id: string) => (await call("POST", "/session", { id })).cookie!;

  await t.test("reprise : noms et photos", async () => {
    const list = (await call("GET", "/accounts")).data;
    assert.deepEqual(list.map((a: any) => a.id), ["u-mehdi", "u-claire", "u-thomas"]);
    assert.equal(list[0].prenom, "Medhi");
    assert.equal(list[0].photo, "/api/photos/u-mehdi?v=2");
    assert.equal(list[1].photo, null);
  });

  await t.test("session : requise, révoquée à la déconnexion et au changement de compte", async () => {
    assert.equal((await call("GET", "/me")).status, 401);
    assert.equal((await call("POST", "/session", { id: "u-inconnu" })).status, 404);
    const c = await login("u-mehdi");
    assert.equal((await call("GET", "/me", undefined, c)).status, 200);
    const switched = await call("POST", "/session", { id: "u-claire" }, c);
    assert.equal((await call("GET", "/me", undefined, c)).status, 401);
    assert.equal((await call("POST", "/logout", {}, switched.cookie)).status, 200);
    assert.equal((await call("GET", "/me", undefined, switched.cookie)).status, 401);
  });

  await t.test("profil : seuls prénom, nom et photo sont modifiables", async () => {
    const c = await login("u-mehdi");
    const res = await call("PUT", "/me", { prenom: "Mehdi", nom: "B.", photo: jpeg, space: "flotte", companyId: "comp-martin" }, c);
    assert.equal(res.status, 200);
    assert.deepEqual([res.data.space, res.data.companyId, res.data.nom], ["conducteur", "comp-messagerie", "B."]);
    const fake = "data:image/jpeg;base64," + Buffer.from("<script>").toString("base64");
    assert.equal((await call("PUT", "/me", { prenom: "A", nom: "B", photo: fake }, c)).status, 400);
    assert.equal((await call("PUT", "/me", { prenom: "  ", nom: "B" }, c)).status, 400);
    assert.ok((await call("PUT", "/me", { prenom: "Mehdi", nom: "B." }, c)).data.photo);
    assert.equal((await call("PUT", "/me", { prenom: "Mehdi", nom: "B.", photo: null }, c)).data.photo, null);
  });

  const row = { client: "Transports Martin BTP", date: "2026-12-10", vehicule: "V1", carburant: "Gazole", litres: 100, montant: 200, cp: "13015", km: null, ref: null };

  await t.test("rôles : chaque donnée est réservée à son espace", async () => {
    const driver = await login("u-mehdi"), fleet = await login("u-claire"), adviser = await login("u-thomas");
    for (const p of ["/refuels", "/budget", "/recommendations"]) {
      assert.equal((await call("GET", p)).status, 401);
      assert.equal((await call("GET", p, undefined, driver)).status, 403);
    }
    assert.equal((await call("GET", "/recommendations", undefined, fleet)).status, 403);
    assert.equal((await call("GET", "/budget", undefined, adviser)).status, 403);
  });

  await t.test("pleins et budget : validés, filtrés et cloisonnés côté serveur", async () => {
    const fleet = await login("u-claire"), adviser = await login("u-thomas");
    const put = await call("PUT", "/refuels", [row, { ...row, client: "Autre client" }], fleet);
    assert.equal(put.data.length, 1);
    assert.equal((await call("PUT", "/refuels", [{ ...row, litres: -5 }], fleet)).status, 400);
    assert.deepEqual((await call("GET", "/refuels", undefined, fleet)).data, [row]);
    assert.deepEqual((await call("GET", "/refuels", undefined, adviser)).data, []);
    assert.equal((await call("PUT", "/budget", { amount: -1 }, fleet)).status, 400);
    await call("PUT", "/budget", { amount: 5000 }, fleet);
    assert.equal((await call("GET", "/budget", undefined, fleet)).data.amount, 5000);
    // Une nouvelle personne sur le métier a son propre espace de données.
    const other = await call("POST", "/accounts", { prenom: "Inès", nom: "Garnier", companyId: "comp-martin" }, fleet);
    assert.equal(other.status, 201);
    assert.equal(other.data.companyId, other.data.id);
    assert.deepEqual((await call("GET", "/refuels", undefined, other.cookie)).data, []);
    assert.equal((await call("GET", "/budget", undefined, other.cookie)).data.amount, null);
  });

  await t.test("recommandations : cycle de validation, historique, propriétaire", async () => {
    const c = await login("u-thomas");
    const reco = { source: "a1", client: "A", texte: "Revoir les stations", preuve: "3 pleins", impact: 42 };
    assert.equal((await call("POST", "/recommendations", reco, c)).data.length, 1);
    let list = (await call("POST", "/recommendations", reco, c)).data;
    assert.equal(list.length, 1);
    const id = list[0].id, patch = (b: object, cookie = c) => call("PATCH", `/recommendations/${id}`, b, cookie);
    assert.equal((await patch({ action: "suivi", suivi: {} })).status, 409);
    assert.equal((await patch({ action: "valider", texte: "   " })).status, 400);
    list = (await patch({ action: "valider", texte: "Texte revu", comment: "ok" })).data;
    assert.equal(list[0].statut, "validee");
    assert.deepEqual(list[0].historique.map((e: any) => e.quoi), ["Générée", "Modifiée", "Commentaire : ok", "Validée"]);
    assert.equal((await patch({ action: "refuser" })).status, 409);
    list = (await patch({ action: "suivi", suivi: { envoyee: true, resultat: 30 } })).data;
    assert.equal(list[0].suivi.resultat, 30);
    list = (await patch({ action: "rouvrir" })).data;
    assert.deepEqual([list[0].statut, list[0].suivi], ["a_valider", {}]);
    const second = await call("POST", "/accounts", { prenom: "Léa", nom: "Roux" }, c);
    assert.equal((await patch({ action: "valider" }, second.cookie)).status, 404);
  });

  await t.test("recommandations de l'ancienne version : import avec historique, sans doublon", async () => {
    const c = await login("u-thomas");
    const legacy = [{ id: "x", source: "old1", client: "B", texte: "Ancienne", preuve: "p", impact: null, statut: "validee", historique: [{ quand: 1, qui: "Thomas", quoi: "Validée" }], suivi: { envoyee: true } }];
    assert.equal((await call("POST", "/recommendations/import", legacy, c)).data.length, 2);
    const again = (await call("POST", "/recommendations/import", legacy, c)).data;
    assert.equal(again.length, 2);
    assert.equal(again.find((r: any) => r.source === "old1").historique[0].quoi, "Validée");
  });

  await t.test("mots de passe : connexion protégée, liste privée, essais limités, hash jamais exposé", async () => {
    const { hashPassword } = await import("../backend/src/lib/passwords.ts");
    await db.account.update({ where: { id: "u-claire" }, data: { passwordHash: await hashPassword("un-bon-secret") } });
    process.env.AUTH_REQUIRED = "true";
    try {
      assert.deepEqual((await call("GET", "/config")).data, { motDePasse: true });
      assert.equal((await call("GET", "/accounts")).status, 401);
      assert.equal((await call("GET", "/photos/u-mehdi")).status, 404);
      // Choisir un profil par son id ne suffit plus, et un compte sans mot de passe reste fermé.
      assert.equal((await call("POST", "/session", { id: "u-claire" })).status, 400);
      assert.equal((await call("POST", "/session", { nom: "Thomas Girard", motDePasse: "" })).status, 401);
      const ok = await call("POST", "/session", { nom: "  claire   MARTIN ", motDePasse: "un-bon-secret" });
      assert.equal(ok.status, 200);
      assert.ok(!("passwordHash" in ok.data));
      const c = ok.cookie!;
      assert.ok(!("passwordHash" in (await call("GET", "/me/donnees", undefined, c)).data.compte));
      assert.equal((await call("POST", "/accounts", { prenom: "Sans", nom: "Secret" }, c)).status, 400);
      assert.equal((await call("PUT", "/me/mot-de-passe", { actuel: "faux", nouveau: "nouveau-secret" }, c)).status, 403);
      const changed = await call("PUT", "/me/mot-de-passe", { actuel: "un-bon-secret", nouveau: "nouveau-secret" }, c);
      assert.equal(changed.status, 200);
      assert.equal((await call("GET", "/me", undefined, c)).status, 401);
      assert.equal((await call("GET", "/me", undefined, changed.cookie)).status, 200);
      for (let i = 0; i < 5; i++) assert.equal((await call("POST", "/session", { nom: "Claire Martin", motDePasse: "essai" })).status, 401);
      assert.equal((await call("POST", "/session", { nom: "Claire Martin", motDePasse: "nouveau-secret" })).status, 429);
    } finally { delete process.env.AUTH_REQUIRED; }
    assert.equal((await call("GET", "/accounts")).status, 200);
  });

  await t.test("clé API : exigée dès qu'elle est configurée", async () => {
    process.env.API_KEY = "cle-de-test";
    try {
      const status = async (key?: string) => (await fetch(base + "/overview", { headers: key ? { "x-api-key": key } : {} })).status;
      assert.equal(await status(), 401);
      assert.equal(await status("mauvaise"), 401);
      assert.equal(await status("cle-de-test"), 401); // bonne clé, mais pas de session administrateur
    } finally { delete process.env.API_KEY; }
  });

  await t.test("administrateur : code vérifié côté serveur, routes protégées, essais limités", async () => {
    assert.equal((await call("POST", "/admin/session", { code: "x" })).status, 503);
    process.env.ADMIN_CODE = "code-de-test";
    assert.equal((await call("GET", "/overview")).status, 401);
    assert.equal((await call("GET", "/overview", undefined, "routalis_admin=invente")).status, 401);
    const user = await login("u-claire");
    assert.equal((await call("GET", "/overview", undefined, user)).status, 401);
    const bad = await call("POST", "/admin/session", { code: "faux" });
    assert.deepEqual([bad.status, bad.data.erreur, bad.cookie], [401, "Code d’accès incorrect.", undefined]);
    const good = await call("POST", "/admin/session", { code: "code-de-test" });
    assert.equal(good.status, 200);
    assert.equal((await call("GET", "/overview", undefined, good.cookie)).status, 200);
    await call("POST", "/admin/logout", {}, good.cookie);
    assert.equal((await call("GET", "/overview", undefined, good.cookie)).status, 401);
    for (let i = 0; i < 5; i++) assert.equal((await call("POST", "/admin/session", { code: "faux" })).status, 401);
    assert.equal((await call("POST", "/admin/session", { code: "code-de-test" })).status, 429);
  });

  await t.test("bornes et itinéraires : session requise, entrées validées, panne de l'IGN gérée", async () => {
    const centre = { lat: 43.12, lng: 5.93 };
    assert.equal((await call("POST", "/bornes", { centre, rayon: 10 })).status, 401);
    assert.equal((await call("POST", "/itineraire", { de: centre, vers: centre })).status, 401);
    const me = await login("u-claire");
    const res = await call("POST", "/bornes", { centre, rayon: 10 }, me);
    assert.deepEqual([res.status, res.data.total, res.data.stations[0].id], [200, 1, "FRTEST1"]);
    assert.deepEqual([res.data.stations[0].direct.libres, res.data.stations[0].direct.occupes, "pdc" in res.data.stations[0]], [1, 1, false]);
    assert.equal((await call("POST", "/bornes", { centre: { lat: 999, lng: 0 }, rayon: 10 }, me)).status, 400);
    const real = globalThis.fetch;
    let down = false;
    globalThis.fetch = async (input, init) => {
      if (!String(input).startsWith("https://data.geopf.fr/")) return real(input, init);
      if (down) throw new Error("panne");
      return Response.json({ distance: 3.2, duration: 7, geometry: { coordinates: [[5.93, 43.12], [5.94, 43.13]] } });
    };
    try {
      const ok = await call("POST", "/itineraire", { de: centre, vers: { lat: 43.13, lng: 5.94 } }, me);
      assert.deepEqual(ok.data, { km: 3.2, minutes: 7, trace: [[43.12, 5.93], [43.13, 5.94]], minutesTrafic: null });
      const rank = await call("POST", "/bornes/classement", { de: centre, ids: ["FRTEST1", "inconnue"] }, me);
      assert.deepEqual([rank.status, rank.data.classement.length, rank.data.trafic.source], [200, 1, "estimation"]);
      down = true;
      assert.equal((await call("POST", "/itineraire", { de: centre, vers: centre }, me)).status, 502);
    } finally { globalThis.fetch = real; }
  });

  await t.test("favoris : propres à chaque compte", async () => {
    const claire = await login("u-claire"), thomas = await login("u-thomas");
    assert.deepEqual((await call("PUT", "/favoris", { id: "FRTEST1", favori: true }, claire)).data, ["FRTEST1"]);
    assert.deepEqual((await call("GET", "/favoris", undefined, thomas)).data, []);
    assert.deepEqual((await call("PUT", "/favoris", { id: "FRTEST1", favori: false }, claire)).data, []);
  });

  await t.test("RGPD : export, effacement, suppression de compte sans toucher aux autres", async () => {
    const { db } = await import("../backend/src/lib/db.ts");
    const del = (path: string, cookie: string) => call("DELETE", path, {}, cookie);
    await db.account.deleteMany({ where: { space: "flotte", id: { not: "u-claire" } } }); // base de test : on isole le cas
    const claire = await login("u-claire");
    assert.equal((await del("/me", claire)).status, 409); // dernier compte de son métier
    const created = await call("POST", "/accounts", { prenom: "Test", nom: "Effacement" }, claire);
    const id = created.data.id, me = created.cookie!;
    await db.account.update({ where: { id }, data: { companyId: "comp-martin" } }); // collègue de la même entreprise
    await db.budget.upsert({ where: { scope: "comp-martin" }, update: {}, create: { scope: "comp-martin", amount: 999 } });
    await call("PUT", "/favoris", { id: "FRTEST1", favori: true }, me);
    const dump = await call("GET", "/me/donnees", undefined, me);
    assert.deepEqual([dump.data.compte.id, dump.data.favoris], [id, [{ stationId: "FRTEST1" }]]);
    assert.equal((await del("/me/donnees", me)).status, 200);
    assert.equal(await db.favorite.count({ where: { accountId: id } }), 0);
    assert.ok(await db.budget.findUnique({ where: { scope: "comp-martin" } }), "le budget partagé est conservé");
    assert.equal((await del("/me", me)).status, 200);
    assert.equal(await db.account.findUnique({ where: { id } }), null);
    assert.equal((await call("GET", "/me", undefined, me)).status, 401);
    assert.ok(await db.account.findUnique({ where: { id: "u-claire" } }));
  });

  await t.test("requêtes non JSON refusées", async () => {
    const res = await fetch(base + "/session", { method: "POST", body: "id=u-claire" });
    assert.equal(res.status, 415);
  });

  await stopApp();
});
