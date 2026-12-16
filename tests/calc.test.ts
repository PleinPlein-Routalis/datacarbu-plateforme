import { test } from "node:test";
import assert from "node:assert/strict";
import * as c from "../frontend/src/lib/calc.ts";

const near = (a: number | null, b: number) => assert.ok(a != null && Math.abs(a - b) < 1e-6, `${a} ≠ ${b}`);
const row = (o: Partial<c.Refuel>): c.Refuel => ({ client: "A", date: "2026-12-10", vehicule: "V1", carburant: "Gazole", litres: 100, montant: 200, cp: "13015", km: null, ref: null, ...o });
const market = () => ({ median: 1.9, low: 1.8, region: "PACA" });
const today = "2026-12-16";

test("médiane et départements", () => {
  assert.equal(c.median([3, 1, 2]), 2);
  assert.equal(c.median([1, 2, 3, 4]), 2.5);
  assert.equal(c.median([]), null);
  assert.equal(c.deptOf("20090"), "2A");
  assert.equal(c.deptOf("20200"), "2B");
  assert.equal(c.deptOf("97400"), "974");
  assert.equal(c.deptOf("abc"), null);
});

test("horaires : ouvert, fermé, nuit, inconnu", () => {
  const h = (a, b) => JSON.stringify({ jour: [{ "@nom": "Mercredi", horaire: { "@ouverture": a, "@fermeture": b } }] });
  assert.equal(c.openState(h("07.00", "19.00"), false, 3, "12.00").state, "open");
  assert.equal(c.openState(h("07.00", "19.00"), false, 3, "20.00").state, "closed");
  assert.equal(c.openState(h("22.00", "06.00"), false, 3, "23.30").state, "open");
  assert.equal(c.openState(null, false, 3, "12.00").state, "unknown");
  assert.equal(c.openState(null, true, 3, "03.00").state, "open");
  assert.equal(c.openState(JSON.stringify({ jour: [{ "@nom": "Mercredi", "@ferme": "1" }] }), false, 3, "12.00").state, "closed");
});

test("recommandation : prix récent, sans rupture, non fermée", () => {
  const now = Date.parse("2026-12-16T12:00:00Z");
  const s = (maj, ruptures = [], state = "open") => ({ prices: { Gazole: { price: 1.8, maj } }, ruptures, open: { state } });
  assert.ok(c.recommendable(s(now - 3600000), "Gazole", now));
  assert.ok(!c.recommendable(s(now - 25 * 3600000), "Gazole", now));
  assert.ok(!c.recommendable(s(now, ["Gazole"]), "Gazole", now));
  assert.ok(!c.recommendable(s(now, [], "closed"), "Gazole", now));
  assert.ok(!c.recommendable(s(null), "Gazole", now));
});

test("import CSV : formats français, lignes invalides refusées", () => {
  const csv = 'client;date;vehicule;carburant;litres;montant;code_postal\nA;10/12/2026;V1;gazole;50,5;98,48;13015\nA;2026-02-31;V1;Gazole;50;90;13015\nA;2026-12-10;V1;Gazole;-5;90;\nA;10/12/2026;V1;gazole;50,5;98,48;13015\n';
  const { refuels, errors } = c.readRefuels(csv, today);
  assert.equal(refuels.length, 1);
  assert.equal(refuels[0].litres, 50.5);
  assert.equal(refuels[0].carburant, "Gazole");
  assert.equal(errors.length, 3);
  assert.match(c.readRefuels("a;b\n1;2", today).errors[0], /Colonnes manquantes/);
  assert.equal(c.parseCSV('a,b\n"x,y","il dit ""ok"""')[1][1], 'il dit "ok"');
});

test("totaux, mois, économies", () => {
  const rs = [row({}), row({ litres: 50, montant: 90, ref: 2 })];
  near(c.totals(rs).prix, 290 / 150);
  assert.equal(c.previousMonth("2026-01"), "2025-12");
  assert.equal(c.inMonth(rs, "2026-12", 9).length, 0);
  near(c.realizedSavings(rs).eur, 10);
  assert.equal(c.realizedSavings([row({})]), null);
  near(c.potentialSavings(rs, market).eur, 10);
  assert.equal(c.potentialSavings(rs, () => null), null);
});

test("anomalie : hausse du prix payé", () => {
  const a = c.detectAnomalies([row({ montant: 220, cp: null }), row({ date: "2026-10-30", montant: 200, cp: null })], today, market);
  assert.deepEqual(a.map((x) => x.type), ["prix"]);
  near(a[0].impact, 20);
});

test("anomalie : dépense, seulement avec 4 semaines d'historique", () => {
  const base = ["2026-12-05", "2026-11-28", "2026-11-21", "2026-11-14"].map((date) => row({ date, cp: null }));
  assert.ok(c.detectAnomalies([...base, row({ montant: 400, litres: 200, cp: null })], today, market).some((x) => x.type === "depense"));
  assert.ok(!c.detectAnomalies([base[0], row({ montant: 400, litres: 200, cp: null })], today, market).some((x) => x.type === "depense"));
});

test("anomalie : écart départemental et opportunité", () => {
  assert.equal(c.detectAnomalies([row({ montant: 210 })], today, market)[0].type, "ecart");
  const o = c.detectAnomalies([row({ montant: 192 })], today, market);
  assert.equal(o.length, 0); // gain 12 € : sous le seuil
  assert.equal(c.detectAnomalies([row({ litres: 1000, montant: 1920 })], today, market)[0].type, "opportunite");
  assert.equal(c.detectAnomalies([row({ montant: 210 })], today, () => null).length, 0);
});

test("anomalie : consommation inhabituelle", () => {
  const kms = [1000, 2000, 3000, 4000, 5000, 5500];
  const rs = kms.map((km, i) => row({ date: `2026-12-0${i + 1}`, km, litres: 80, montant: 150, cp: null }));
  const a = c.detectAnomalies(rs, today, market).filter((x) => x.type === "conso");
  assert.equal(a.length, 1);
  assert.match(a[0].explication, /16\.0 L\/100 km/);
});

test("simulateur", () => {
  const r = c.simulate({ vehicules: 50, km: 2000, conso: 8, volume: 0, prixActuel: 2, prixCible: 1.9, pleinsParMois: 4 });
  near(r.litres, 8000); near(r.actuel, 16000); near(r.mensuel, 800); near(r.annuel, 9600); near(r.pourcent, 5); near(r.parPlein, 4);
  near(c.simulate({ vehicules: 1, volume: 100, prixActuel: 2, prixCible: 2.2 }).mensuel, -20);
  assert.equal(c.simulate({ vehicules: 0, volume: 0, prixActuel: 2, prixCible: 2 }), null);
});
