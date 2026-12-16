import { test } from "node:test";
import assert from "node:assert/strict";
import { lireIgn, lireTomTom } from "../backend/src/lib/itineraires.ts";
import { cumuls, horsItineraire, prochaine, projeter, distanceLisible, dureeLisible } from "../frontend/src/features/itineraire/guidage.ts";

// Tracé en L : ~1,1 km vers le nord puis ~0,73 km vers l'est.
const trace: [number, number][] = [[48.85, 2.35], [48.86, 2.35], [48.86, 2.36]];
const cum = cumuls(trace);

test("la projection donne la distance parcourue et l'écart au tracé", () => {
  const sur = projeter(trace, cum, [48.855, 2.35]);
  assert.ok(Math.abs(sur.parcouru - 556) < 5 && sur.ecart < 1);
  const loin = projeter(trace, cum, [48.855, 2.352]);
  assert.ok(loin.ecart > 130 && loin.ecart < 160);
});

test("sur un aller-retour, la projection reste du côté de la progression en cours", () => {
  const boucle: [number, number][] = [[48.85, 2.35], [48.86, 2.35], [48.85, 2.35]], c = cumuls(boucle);
  assert.ok(projeter(boucle, c, [48.852, 2.35], 100).parcouru < 400);
  assert.ok(projeter(boucle, c, [48.852, 2.35], 1900).parcouru > 1800);
});

test("la prochaine manœuvre est la première encore devant", () => {
  const i = [{ index: 0, manoeuvre: "depart" }, { index: 1, manoeuvre: "droite" }, { index: 2, manoeuvre: "arrivee" }];
  assert.equal(prochaine(i, cum, 500)!.instruction.manoeuvre, "droite");
  assert.equal(prochaine(i, cum, cum[1] + 50)!.instruction.manoeuvre, "arrivee");
});

test("sortie d'itinéraire : seulement si le GPS est assez précis pour l'affirmer", () => {
  assert.equal(horsItineraire(120, 15), true);
  assert.equal(horsItineraire(40, 15), false);
  assert.equal(horsItineraire(120, 90), false);
  assert.equal(horsItineraire(500, 800), false);
});

test("distances et durées lisibles", () => {
  assert.equal(distanceLisible(342), "340 m");
  assert.equal(distanceLisible(4260), "4,3 km");
  assert.equal(dureeLisible(5551), "1 h 33");
});

test("réponse TomTom : tracé, étapes intermédiaires, manœuvres et bouchons", () => {
  const p = (latitude: number) => ({ latitude, longitude: 2 });
  const r = lireTomTom({
    summary: { lengthInMeters: 3000, travelTimeInSeconds: 600, trafficDelayInSeconds: 90 },
    legs: [{ points: [p(1), p(2)] }, { points: [p(2), p(3)] }],
    guidance: { instructions: [{ pointIndex: 1, maneuver: "KEEP_LEFT", message: "Serrez à gauche" }] },
    sections: [{ sectionType: "TRAFFIC", startPointIndex: 2, endPointIndex: 3, simpleCategory: "JAM", delayInSeconds: 90 }],
  });
  assert.deepEqual(r.jalons, [1]);
  assert.equal(r.trace.length, 4);
  assert.equal(r.instructions[0].manoeuvre, "legerement-gauche");
  assert.deepEqual(r.trafic!.ralentissements, [{ debut: 2, fin: 3, type: "bouchon", retardSecondes: 90 }]);
});

test("réponse IGN : instructions en français, pas de trafic inventé", () => {
  const s = (type: string, modifier: string, name: string) => ({ geometry: { coordinates: [[2, 48], [2, 49]] as [number, number][] }, attributes: { name }, instruction: { type, modifier } });
  const r = lireIgn({ distance: 2000, duration: 300, portions: [{ steps: [s("depart", "left", "R DE RIVOLI"), s("turn", "right", "AV VICTORIA"), s("arrive", "", "")] }] });
  assert.deepEqual(r.instructions.map((x) => x.message), ["Partez sur R DE RIVOLI", "Tournez à droite sur AV VICTORIA", "Vous êtes arrivé"]);
  assert.equal(r.trafic, null);
});
