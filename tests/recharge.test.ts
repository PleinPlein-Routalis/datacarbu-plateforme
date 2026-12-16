import { test } from "node:test";
import assert from "node:assert/strict";
import { toStations } from "../backend/src/lib/izivia.ts";
import { directTomTom, lire, resumer, resumerTomTom } from "../backend/src/lib/disponibilite.ts";
import { classer, route, trafic } from "../backend/src/lib/trajets.ts";

const head = "nom_station,adresse_station,id_station_itinerance,id_pdc_itinerance,coordonneesXY,puissance_nominale,prise_type_2,prise_type_combo_ccs,gratuit,date_maj";

test("IRVE : points regroupés par station, doublons écartés, coordonnées et puissances normalisées", () => {
  const a = `${head}
"Stade, entrée nord",1 rue A,S1,P1,"[43.12,5.93]",22.0,True,False,False,2026-01-01
"Stade, entrée nord",1 rue A,S1,P2,"[5.93,43.12]",50000,False,True,False,2026-02-01
Hors zone,x,S2,P3,"[0,0]",22,True,False,False,2026-01-01`;
  const b = `${head}
"Stade, entrée nord",1 rue A,S1,P1,"[43.12,5.93]",22.0,True,False,False,2025-01-01`;
  const [s, ...rest] = toStations([a, b]);
  assert.equal(rest.length, 0);
  assert.deepEqual([s.nom, s.points, s.puissanceMax, s.lat, s.lng, s.maj], ["Stade, entrée nord", 2, 50, 43.12, 5.93, "2026-02-01"]);
  assert.deepEqual(s.connecteurs.sort(), ["Combo CCS", "Type 2"]);
});

test("trafic : estimation selon l'heure de Paris", () => {
  assert.equal(trafic(new Date("2026-12-16T07:30:00Z")).niveau, "dense");
  assert.equal(trafic(new Date("2026-12-16T12:00:00Z")).niveau, "modéré");
  assert.equal(trafic(new Date("2026-12-16T02:00:00Z")).niveau, "fluide");
  assert.equal(trafic(new Date("2026-12-19T07:30:00Z")).niveau, "modéré");
});

test("classement : une station à point unique cède devant une station bien équipée un peu plus loin", () => {
  const c = (id: string, minutes: number, points: number) => ({ km: minutes, minutes, station: { id, points, puissanceMax: 50 } as never });
  const out = classer([c("seule", 5, 1), c("grande", 9, 6), c("loin", 40, 8)], { niveau: "fluide", facteur: 1, source: "estimation" });
  assert.deepEqual(out.map((x) => (x.station as { id: string }).id), ["grande", "seule", "loin"]);
});

test("disponibilité : relevés récents comptés, anciens et inconnus ignorés", () => {
  const now = Date.parse("2026-12-16T12:00:00Z");
  const r = lire(`id_pdc_itinerance,etat_pdc,occupation_pdc,horodatage
A,en_service,libre,2026-12-16 11:50:00.000000+00:00
B,en_service,occupe,2026-12-16 10:00:00.000000+00:00
C,hors_service,inconnu,2026-12-16 11:00:00.000000+00:00
D,en_service,libre,2026-12-10 11:00:00.000000+00:00
E,inconnu,inconnu,2026-12-16 11:00:00.000000+00:00`);
  assert.deepEqual(resumer(["A", "B", "C", "D", "E", "absent"], r, now), { libres: 1, occupes: 1, horsService: 1, releve: Date.parse("2026-12-16T10:00:00Z") });
  assert.equal(resumer(["D", "E"], r, now), null);
});

test("classement : une station relevée complète passe derrière une station avec des points libres", () => {
  const c = (id: string, libres: number) => ({ km: 3, minutes: 6, station: { id, points: 4, puissanceMax: 50, direct: { libres, occupes: 4 - libres, horsService: 0, releve: 0 } } as never });
  const out = classer([c("pleine", 0), c("libre", 3)], { niveau: "fluide", facteur: 1, source: "estimation" });
  assert.deepEqual(out.map((x) => [(x.station as { id: string }).id, x.attente]), [["libre", "faible"], ["pleine", "élevé"]]);
});

test("trafic réel : TomTom utilisé avec une clé, itinéraire conservé s'il tombe, aucun appel sans clé", async (t) => {
  const real = globalThis.fetch, key = process.env.TOMTOM_API_KEY;
  t.after(() => { globalThis.fetch = real; if (key === undefined) delete process.env.TOMTOM_API_KEY; else process.env.TOMTOM_API_KEY = key; });
  let status = 200, calls = 0;
  globalThis.fetch = async (input) => {
    if (String(input).startsWith("https://api.tomtom.com/")) {
      calls++;
      return Response.json({ routes: [{ summary: { travelTimeInSeconds: 900 } }] }, { status });
    }
    return Response.json({ distance: 5, duration: 10, geometry: { coordinates: [[5.9, 43.1]] } });
  };
  const a = { lat: 43.1, lng: 5.9 };
  delete process.env.TOMTOM_API_KEY;
  assert.equal((await route(a, a)).minutesTrafic, null);
  assert.equal(calls, 0);
  process.env.TOMTOM_API_KEY = "cle-de-test";
  assert.equal((await route(a, a)).minutesTrafic, 15);
  status = 403;
  t.mock.method(console, "warn", () => {});
  assert.deepEqual(await route(a, a), { km: 5, minutes: 10, trace: [[43.1, 5.9]], minutesTrafic: null });
});

test("disponibilité TomTom : type de prise principal, cache, panne et absence de clé", async (t) => {
  const current = (available: number, occupied: number) => ({ current: { available, occupied, reserved: 0, outOfService: 0 } });
  const connectors = [
    { type: "StandardHouseholdCountrySpecific", availability: current(5, 0) },
    { type: "IEC62196Type2Outlet", availability: current(3, 1) },
    { type: "Chademo", availability: current(1, 0) },
  ];
  assert.deepEqual(resumerTomTom(connectors, 42), { libres: 3, occupes: 1, horsService: 0, releve: 42, prise: "Type 2" });
  assert.equal(resumerTomTom([{ type: "Chademo", availability: current(0, 0) }]), null);
  const real = globalThis.fetch, key = process.env.TOMTOM_API_KEY;
  t.after(() => { globalThis.fetch = real; if (key === undefined) delete process.env.TOMTOM_API_KEY; else process.env.TOMTOM_API_KEY = key; });
  let calls = 0, down = false;
  globalThis.fetch = async (input) => {
    calls++;
    if (down) return new Response("", { status: 429 });
    return Response.json(String(input).includes("nearbySearch") ? { results: [{ dataSources: { chargingAvailability: { id: "x" } } }] } : { connectors });
  };
  const at = { lat: 45, lng: 4 };
  delete process.env.TOMTOM_API_KEY;
  assert.equal(await directTomTom({ id: "a", ...at }), null);
  assert.equal(calls, 0);
  process.env.TOMTOM_API_KEY = "cle-de-test";
  assert.equal((await directTomTom({ id: "a", ...at }))?.libres, 3);
  assert.equal((await directTomTom({ id: "a", ...at }))?.libres, 3);
  assert.equal(calls, 2);
  down = true;
  t.mock.method(console, "warn", () => {});
  assert.equal(await directTomTom({ id: "b", ...at }), null);
});
