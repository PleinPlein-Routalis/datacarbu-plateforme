import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../server.mjs";

const jpeg = "data:image/jpeg;base64," + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString("base64");

async function start(db) {
  const server = createApp(db);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = (method, path, body, cookie) => fetch(base + path, { method,
    headers: { "Content-Type": "application/json", ...(cookie && { Cookie: cookie }) },
    body: body === undefined ? undefined : JSON.stringify(body) });
  const login = async (id) => {
    const res = await call("POST", "/api/connexion", { id });
    return { status: res.status, cookie: res.headers.get("set-cookie")?.split(";")[0] };
  };
  return { call, login, base, stop: () => new Promise((r) => { server.close(r); server.closeAllConnections(); }) };
}

test("comptes : authentification, isolation, persistance", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "routalis-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const db = join(dir, "t.db");
  let s = await start(db);
  const accounts = async () => (await s.call("GET", "/api/comptes")).json();

  assert.equal((await s.call("GET", "/api/moi")).status, 401);
  assert.equal((await s.call("PUT", "/api/moi", { prenom: "X", nom: "Y" })).status, 401);
  assert.equal((await s.login("u-inconnu")).status, 404);
  let { cookie } = await s.login("u-mehdi");
  assert.ok(cookie);

  // Rôle, entreprise et identifiant envoyés par le client sont ignorés.
  let res = await s.call("PUT", "/api/moi", { prenom: "Medhi", nom: "B.", photo: jpeg, id: "u-claire", route: "flotte", roleLabel: "Admin", companyId: "comp-martin" }, cookie);
  assert.equal(res.status, 200);
  const me = await res.json();
  assert.equal(me.id, "u-mehdi");
  assert.equal(me.route, "conducteur");
  assert.equal(me.roleLabel, "Conducteur messagerie");
  assert.equal(me.companyId, "comp-messagerie");
  let claire = (await accounts()).find((a) => a.id === "u-claire");
  assert.deepEqual([claire.prenom, claire.nom, claire.photo], ["Claire", "Martin", null]);

  const img = await fetch(s.base + me.photo);
  assert.equal(img.status, 200);
  assert.equal(img.headers.get("content-type"), "image/jpeg");

  const html = "data:image/jpeg;base64," + Buffer.from("<script>").toString("base64");
  assert.equal((await s.call("PUT", "/api/moi", { prenom: "A", nom: "B", photo: html }, cookie)).status, 400);
  assert.equal((await s.call("PUT", "/api/moi", { prenom: "  ", nom: "B" }, cookie)).status, 400);

  // Déconnexion : l'ancienne session ne vaut plus rien.
  assert.equal((await s.call("POST", "/api/deconnexion", {}, cookie)).status, 200);
  assert.equal((await s.call("GET", "/api/moi", undefined, cookie)).status, 401);

  // Redémarrage complet du serveur puis reconnexion : nom et photo sont toujours là.
  await s.stop();
  s = await start(db);
  ({ cookie } = await s.login("u-mehdi"));
  let again = await (await s.call("GET", "/api/moi", undefined, cookie)).json();
  assert.deepEqual([again.prenom, again.nom], ["Medhi", "B."]);
  assert.ok(again.photo);

  // Un nom seul ne touche pas la photo ; photo: null la supprime.
  again = await (await s.call("PUT", "/api/moi", { prenom: "Mehdi", nom: "Benali" }, cookie)).json();
  assert.ok(again.photo);
  again = await (await s.call("PUT", "/api/moi", { prenom: "Mehdi", nom: "Benali", photo: null }, cookie)).json();
  assert.equal(again.photo, null);

  // Deux comptes indépendants.
  const other = await s.login("u-claire");
  assert.equal((await (await s.call("GET", "/api/moi", undefined, other.cookie)).json()).route, "flotte");

  // Changer de compte révoque la session précédente.
  const switched = await s.call("POST", "/api/connexion", { id: "u-thomas" }, other.cookie);
  assert.equal(switched.status, 200);
  assert.equal((await s.call("GET", "/api/moi", undefined, other.cookie)).status, 401);

  // Deuxième personne sur un même métier : compte distinct, espace de données distinct, métier hérité de la session.
  assert.equal((await s.call("POST", "/api/comptes", { prenom: "Sans", nom: "Session" })).status, 401);
  const c2 = await s.login("u-claire");
  res = await s.call("POST", "/api/comptes", { prenom: "Inès", nom: "Garnier", route: "portefeuille", companyId: "comp-martin" }, c2.cookie);
  assert.equal(res.status, 200);
  const ines = await res.json();
  assert.equal(ines.route, "flotte");
  assert.equal(ines.companyId, ines.id);
  const inesCookie = res.headers.get("set-cookie").split(";")[0];
  assert.equal((await s.call("PUT", "/api/moi", { prenom: "Inès", nom: "G.", photo: jpeg }, inesCookie)).status, 200);
  const list = await accounts();
  assert.equal(list.filter((a) => a.route === "flotte").length, 2);
  assert.deepEqual(list.find((a) => a.id === "u-claire"), { id: "u-claire", prenom: "Claire", nom: "Martin", roleLabel: "Gestionnaire de flotte", photo: null, route: "flotte" });

  // Aucun fichier hors de site/ n'est servi.
  for (const p of ["/server.mjs", "/..%2fserver.mjs", "/data/routalis.db"]) assert.equal((await fetch(s.base + p)).status, 404);
  await s.stop();
});
