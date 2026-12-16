// Itinéraires (IGN Géoplateforme, sans clé), estimation de circulation et classement des bornes.
import { HttpError } from "./errors.ts";
import type { Direct } from "./disponibilite.ts";
import type { Station } from "./izivia.ts";

export type Point = { lat: number; lng: number };
export type Route = { km: number; minutes: number; trace: [number, number][]; minutesTrafic: number | null };

export function distanceKm(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lng - a.lng) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

export async function route(de: Point, vers: Point): Promise<Route> {
  const q = new URLSearchParams({ resource: "bdtopo-osrm", profile: "car", optimization: "fastest", getSteps: "false", distanceUnit: "kilometer", timeUnit: "minute",
    start: `${de.lng},${de.lat}`, end: `${vers.lng},${vers.lat}` });
  const trafic = minutesTomTom(de, vers);
  try {
    const res = await fetch(`https://data.geopf.fr/navigation/itineraire?${q}`, { signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw new Error();
    const d = (await res.json()) as { distance: number; duration: number; geometry: { coordinates: [number, number][] } };
    if (!Number.isFinite(d.distance) || !Number.isFinite(d.duration)) throw new Error();
    return { km: d.distance, minutes: d.duration, trace: d.geometry.coordinates.map(([lng, lat]) => [lat, lng]), minutesTrafic: await trafic };
  } catch { throw new HttpError(502, "Itinéraire indisponible pour le moment."); }
}

/** Durée avec la circulation du moment (TomTom), ou null sans clé ou en cas de panne. */
async function minutesTomTom(de: Point, vers: Point): Promise<number | null> {
  const key = process.env.TOMTOM_API_KEY;
  if (!key) return null;
  try {
    const url = `https://api.tomtom.com/routing/1/calculateRoute/${de.lat},${de.lng}:${vers.lat},${vers.lng}/json?` +
      new URLSearchParams({ key, traffic: "true", travelMode: "car", routeRepresentation: "summaryOnly" });
    const res = await fetch(url, { signal: AbortSignal.timeout(6_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const s = ((await res.json()) as { routes?: { summary?: { travelTimeInSeconds?: number } }[] }).routes?.[0]?.summary?.travelTimeInSeconds;
    if (typeof s !== "number" || !Number.isFinite(s)) throw new Error("réponse inattendue");
    return s / 60;
  } catch (e) {
    // Ne jamais journaliser l'URL : elle contient la clé.
    console.warn("Trafic TomTom indisponible :", (e as Error).message);
    return null;
  }
}

export type Trafic = { niveau: "fluide" | "modéré" | "dense"; facteur: number; source: "estimation" | "tomtom" };

/**
 * Circulation probable d'après le jour et l'heure de Paris. Ce n'est PAS une mesure.
 * Sert quand aucune clé TomTom n'est configurée ou que TomTom ne répond pas.
 */
export function trafic(date = new Date()): Trafic {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", weekday: "short", hour: "2-digit", hourCycle: "h23" }).formatToParts(date).map((x) => [x.type, x.value]));
  const h = Number(p.hour), weekend = p.weekday === "Sat" || p.weekday === "Sun";
  if (!weekend && ((h >= 7 && h < 10) || (h >= 16 && h < 19))) return { niveau: "dense", facteur: 1.35, source: "estimation" };
  if (h >= 8 && h < 20) return { niveau: "modéré", facteur: 1.15, source: "estimation" };
  return { niveau: "fluide", facteur: 1, source: "estimation" };
}

/** Risque de devoir attendre, déduit du seul nombre de points de charge. */
export const attente = (points: number) => (points >= 4 ? "faible" : points >= 2 ? "moyen" : "élevé");

type Classable = { station: Omit<Station, "pdc"> & { direct?: Direct | null }; km: number; minutes: number; minutesTrafic?: number | null };

export function classer<T extends Classable>(candidats: T[], t: Trafic) {
  const fastest = Math.min(...candidats.map((c) => c.minutes));
  return candidats.map((c) => {
    const minutes = c.minutesTrafic ?? c.minutes * t.facteur, d = c.station.direct;
    // Un relevé en direct prime sur le risque déduit du nombre de points de charge.
    const risque = d ? (d.libres >= 2 ? "faible" : d.libres === 1 ? "moyen" : "élevé") : attente(c.station.points);
    const score = minutes + { faible: 0, moyen: 4, "élevé": 10 }[risque] - Math.min(c.station.puissanceMax ?? 0, 150) / 50;
    const raisons = [
      c.minutes === fastest ? "la plus rapide à atteindre" : `${Math.round(c.minutes - fastest)} min de plus que la plus proche`,
      d ? `${d.libres} point${d.libres > 1 ? "s" : ""} libre${d.libres > 1 ? "s" : ""} au dernier relevé`
        : `${c.station.points} point${c.station.points > 1 ? "s" : ""} de charge (risque d’attente ${risque}, estimé)`,
      c.station.puissanceMax ? `jusqu’à ${Math.round(c.station.puissanceMax)} kW` : "puissance non renseignée",
    ];
    return { ...c, minutesAvecTrafic: minutes, attente: risque, score, explication: raisons.join(" · ") };
  }).sort((a, b) => a.score - b.score);
}
