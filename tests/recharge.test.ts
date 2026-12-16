import { test } from "node:test";
import assert from "node:assert/strict";
import { toStations } from "../backend/src/lib/izivia.ts";
import { classer, trafic } from "../backend/src/lib/trajets.ts";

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
