// Calcul d'itinéraires automobiles. TomTom si une clé est configurée (propositions, trafic),
// IGN Géoplateforme sinon ou en cas de panne (un seul trajet, sans trafic). Les deux renvoient le même format.
import { HttpError } from "./errors.ts";
import type { Point } from "./trajets.ts";

export type Mode = "rapide" | "court";
export type Manoeuvre = "depart" | "tout-droit" | "gauche" | "droite" | "legerement-gauche" | "legerement-droite" | "fortement-gauche" | "fortement-droite" | "demi-tour" | "rond-point" | "etape" | "arrivee";
/** `index` est la position de la manœuvre dans `trace`. */
export type Instruction = { index: number; manoeuvre: Manoeuvre; message: string };
export type Ralentissement = { debut: number; fin: number; type: "bouchon" | "travaux" | "fermeture" | "incident"; retardSecondes: number };
export type Itineraire = {
  km: number; secondes: number; trace: [number, number][]; instructions: Instruction[];
  /** Index dans `trace` de chaque étape intermédiaire. */
  jalons: number[];
  /** null : la source ne connaît pas la circulation. */
  trafic: { retardSecondes: number; ralentissements: Ralentissement[] } | null;
};
export type Resultat = { source: "tomtom" | "ign"; itineraires: Itineraire[] };

type TomTomRoute = {
  summary: { lengthInMeters: number; travelTimeInSeconds: number; trafficDelayInSeconds?: number };
  legs: { points: { latitude: number; longitude: number }[] }[];
  guidance?: { instructions: { pointIndex: number; maneuver: string; message: string }[] };
  sections?: { sectionType: string; startPointIndex: number; endPointIndex: number; simpleCategory?: string; delayInSeconds?: number }[];
};

function manoeuvreTomTom(m: string): Manoeuvre {
  if (m.startsWith("ARRIVE")) return "arrivee";
  if (m.startsWith("WAYPOINT")) return "etape";
  if (m === "DEPART") return "depart";
  if (m.startsWith("ROUNDABOUT")) return "rond-point";
  if (/U_?TURN/.test(m)) return "demi-tour";
  const cote = m.includes("LEFT") ? "gauche" : m.includes("RIGHT") ? "droite" : null;
  if (!cote) return "tout-droit";
  if (m.startsWith("SHARP")) return `fortement-${cote}`;
  if (/^(BEAR|KEEP)|EXIT/.test(m)) return `legerement-${cote}`;
  return cote;
}
const TYPES = { JAM: "bouchon", ROAD_WORK: "travaux", ROAD_CLOSURE: "fermeture" } as const;

export function lireTomTom(r: TomTomRoute): Itineraire {
  const trace: [number, number][] = [], jalons: number[] = [];
  for (const [i, leg] of r.legs.entries()) {
    for (const p of leg.points) trace.push([p.latitude, p.longitude]);
    if (i < r.legs.length - 1) jalons.push(trace.length - 1);
  }
  return {
    km: r.summary.lengthInMeters / 1000, secondes: r.summary.travelTimeInSeconds, trace, jalons,
    instructions: (r.guidance?.instructions ?? []).map((x) => ({ index: x.pointIndex, manoeuvre: manoeuvreTomTom(x.maneuver), message: x.message })),
    trafic: {
      retardSecondes: r.summary.trafficDelayInSeconds ?? 0,
      ralentissements: (r.sections ?? []).filter((s) => s.sectionType === "TRAFFIC").map((s) => ({
        debut: s.startPointIndex, fin: s.endPointIndex, retardSecondes: s.delayInSeconds ?? 0,
        type: TYPES[s.simpleCategory as keyof typeof TYPES] ?? "incident",
      })),
    },
  };
}

async function tomtom(points: Point[], mode: Mode, key: string): Promise<Itineraire[]> {
  const url = `https://api.tomtom.com/routing/1/calculateRoute/${points.map((p) => `${p.lat},${p.lng}`).join(":")}/json?` +
    new URLSearchParams({ key, traffic: "true", travelMode: "car", routeType: mode === "court" ? "shortest" : "fastest",
      maxAlternatives: "2", instructionsType: "text", language: "fr-FR", sectionType: "traffic" });
  const res = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) {
    const code = ((await res.json().catch(() => null)) as { detailedError?: { code?: string } } | null)?.detailedError?.code;
    if (code === "NO_ROUTE_FOUND" || code === "MAP_MATCHING_FAILURE") throw aucun();
    throw new Error(`HTTP ${res.status}`);
  }
  return ((await res.json()) as { routes: TomTomRoute[] }).routes.map(lireTomTom);
}

type IgnReponse = { distance: number; duration: number; portions: { steps: {
  geometry: { coordinates: [number, number][] }; attributes?: { name?: string }; instruction: { type: string; modifier?: string };
}[] }[] };

const COTES: Record<string, [Manoeuvre, string]> = {
  left: ["gauche", "Tournez à gauche"], right: ["droite", "Tournez à droite"],
  "slight left": ["legerement-gauche", "Serrez à gauche"], "slight right": ["legerement-droite", "Serrez à droite"],
  "sharp left": ["fortement-gauche", "Tournez franchement à gauche"], "sharp right": ["fortement-droite", "Tournez franchement à droite"],
  uturn: ["demi-tour", "Faites demi-tour"], straight: ["tout-droit", "Continuez tout droit"],
};

export function lireIgn(d: IgnReponse): Itineraire {
  const trace: [number, number][] = [], jalons: number[] = [], instructions: Instruction[] = [];
  for (const [i, portion] of d.portions.entries()) {
    const derniere = i === d.portions.length - 1;
    for (const s of portion.steps) {
      const index = trace.length, { type, modifier } = s.instruction, rue = s.attributes?.name;
      const sur = rue ? ` sur ${rue}` : "";
      if (type === "depart") { if (i === 0) instructions.push({ index, manoeuvre: "depart", message: `Partez${sur}` }); }
      else if (type === "arrive") instructions.push({ index, manoeuvre: derniere ? "arrivee" : "etape", message: derniere ? "Vous êtes arrivé" : "Vous avez atteint l’étape" });
      else if (/roundabout|rotary/.test(type)) { if (!type.startsWith("exit")) instructions.push({ index, manoeuvre: "rond-point", message: `Au rond-point, continuez${sur}` }); }
      else if (type !== "new name" && type !== "notification") {
        const [manoeuvre, texte] = COTES[modifier ?? "straight"] ?? COTES.straight;
        instructions.push({ index, manoeuvre, message: texte + sur });
      }
      for (const [lng, lat] of s.geometry.coordinates) trace.push([lat, lng]);
    }
    if (!derniere) jalons.push(Math.max(0, trace.length - 1));
  }
  return { km: d.distance / 1000, secondes: d.duration, trace, jalons, instructions, trafic: null };
}

async function ign(points: Point[], mode: Mode): Promise<Itineraire[]> {
  const xy = (p: Point) => `${p.lng},${p.lat}`;
  const q = new URLSearchParams({ resource: "bdtopo-osrm", profile: "car", optimization: mode === "court" ? "shortest" : "fastest",
    getSteps: "true", distanceUnit: "meter", timeUnit: "second", start: xy(points[0]), end: xy(points.at(-1)!) });
  if (points.length > 2) q.set("intermediates", points.slice(1, -1).map(xy).join("|"));
  const res = await fetch(`https://data.geopf.fr/navigation/itineraire?${q}`, { signal: AbortSignal.timeout(15_000) });
  if (res.status === 400 || res.status === 404) throw aucun();
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return [lireIgn((await res.json()) as IgnReponse)];
}

const aucun = () => new HttpError(422, "Aucun itinéraire en voiture entre ces points.");

export async function calculer(points: Point[], mode: Mode): Promise<Resultat> {
  const key = process.env.TOMTOM_API_KEY;
  if (key) {
    try { return { source: "tomtom", itineraires: await tomtom(points, mode, key) }; }
    catch (e) {
      if (e instanceof HttpError) throw e;
      // Ne jamais journaliser l'URL : elle contient la clé.
      console.warn("Itinéraire TomTom indisponible, repli sur l’IGN :", (e as Error).name);
    }
  }
  try { return { source: "ign", itineraires: await ign(points, mode) }; }
  catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(502, "Le calcul d’itinéraire est indisponible pour le moment. Réessayez.");
  }
}
