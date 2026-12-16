// Source unique des prix : API publique data.economie.gouv.fr (dernier prix connu par station).
import { useEffect, useSyncExternalStore } from "react";
import { FUELS, openState, median, quantile, isFresh, type Fuel, type Market, type Station } from "./calc";

const URL_ = "https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/prix-des-carburants-en-france-flux-instantane-v2/exports/json";
const KEYS: Record<Fuel, string> = { Gazole: "gazole", SP95: "sp95", "SP95-E10": "e10", SP98: "sp98", E85: "e85", GPLc: "gplc" };

function parisNow() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
    .formatToParts(new Date()).map((p) => [p.type, p.value]));
  return { day: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday), hhmm: `${parts.hour}.${parts.minute}` };
}

function toStation(r: any, t: { day: number; hhmm: string }): Station {
  const prices: Station["prices"] = {}, ruptures: Fuel[] = [];
  for (const fuel of FUELS) {
    const k = KEYS[fuel];
    if (r[k + "_prix"] != null) prices[fuel] = { price: r[k + "_prix"], maj: r[k + "_maj"] ? Date.parse(r[k + "_maj"]) : null };
    if (r[k + "_rupture_type"] === "temporaire") ruptures.push(fuel);
  }
  return { id: r.id, address: r.adresse || "Adresse non renseignée", cp: r.cp || "", city: r.ville || "",
    dept: r.code_departement, region: r.region, lat: r.geom.lat, lng: r.geom.lon, prices, ruptures,
    open: openState(r.horaires, r.horaires_automate_24_24 === "Oui", t.day, t.hhmm) };
}

type State = { status: "idle" | "loading" | "ready" | "error"; stations: Station[]; loadedAt: number | null };
let state: State = { status: "idle", stations: [], loadedAt: null };
const listeners = new Set<() => void>();
function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

export function load(force = false) {
  if (state.status === "loading" || (state.status === "ready" && !force)) return;
  set({ status: "loading" });
  const select = ["id", "adresse", "cp", "ville", "code_departement", "region", "geom", "horaires", "horaires_automate_24_24",
    ...Object.values(KEYS).flatMap((k) => [k + "_prix", k + "_maj", k + "_rupture_type"])].join(",");
  fetch(`${URL_}?select=${select}`, force ? { cache: "reload" } : {})
    .then((res) => { if (!res.ok) throw new Error(`HTTP ${res.status}`); return res.json(); })
    .then((rows: any[]) => {
      const t = parisNow();
      cache.clear();
      set({ status: "ready", stations: rows.filter((r) => r.geom).map((r) => toStation(r, t)), loadedAt: Date.now() });
    })
    .catch(() => set({ status: "error" }));
}

const subscribe = (l: () => void) => { listeners.add(l); return () => void listeners.delete(l); };
export function useStations() {
  const snapshot = useSyncExternalStore(subscribe, () => state, () => state);
  useEffect(() => { if (state.status === "idle") load(); }, []);
  return snapshot;
}

const cache = new Map<string, ReturnType<Market>>();
/** Prix actuels (moins de 7 jours) d'un carburant dans un département : médiane et 1er quartile. */
export const market: Market = (dept, fuel) => {
  const key = `${dept}|${fuel}`;
  if (!cache.has(key)) {
    const list = state.stations.filter((s) => s.dept === dept && isFresh(s.prices[fuel]?.maj, Date.now(), 168));
    const xs = list.map((s) => s.prices[fuel]!.price);
    cache.set(key, xs.length ? { median: median(xs)!, low: quantile(xs, 0.25)!, region: list[0].region, n: xs.length } as ReturnType<Market> : null);
  }
  return cache.get(key)!;
};
