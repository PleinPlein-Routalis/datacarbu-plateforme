// Bornes IZIVIA : le catalogue EDF liste des jeux data.gouv.fr, chacun publiant un CSV au schéma IRVE statique.
// Données publiques, sans clé. La disponibilité en direct vient d'une autre source (disponibilite.ts), rapprochée par id de point de charge.
import { parse } from "csv-parse/sync";
import { readFile, rename, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { HttpError } from "./errors.ts";

const CATALOG = "https://opendata.edf.fr/data-fair/api/v1/datasets/catalogue-des-donnees-izivia-des-bornes-electriques-de-recharge/lines?size=1000";
const TTL_MS = 24 * 3_600_000, RETRY_MS = 10 * 60_000;

export const CONNECTORS = { prise_type_2: "Type 2", prise_type_combo_ccs: "Combo CCS", prise_type_chademo: "CHAdeMO", prise_type_ef: "Prise E/F", prise_type_autre: "Autre" } as const;

export type Station = {
  id: string; nom: string; adresse: string; lat: number; lng: number;
  reseau: string; operateur: string; points: number; puissanceMax: number | null; connecteurs: string[];
  gratuit: boolean | null; cb: boolean | null; horaires: string; acces: string; pmr: string;
  implantation: string; tarif: string; maj: string; pdc: string[];
};
type Snapshot = { chargeLe: number; sourcesEnEchec: number; stations: Station[] };

const bool = (v?: string) => (/^(true|1)$/i.test(v ?? "") ? true : /^(false|0)$/i.test(v ?? "") ? false : null);
const inFrance = (lat: number, lng: number) => lat > 41 && lat < 51.5 && lng > -5.5 && lng < 10;

function coordinates(value?: string) {
  const [a, b] = (value?.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
  // Le schéma prévoit [longitude, latitude] mais certains exports inversent. En métropole, l'ordre est sans ambiguïté.
  if (inFrance(b, a)) return { lat: b, lng: a };
  if (inFrance(a, b)) return { lat: a, lng: b };
  return null;
}

/** Regroupe les lignes IRVE (une par point de charge) en stations. */
export function toStations(csvs: string[]): Station[] {
  const points = new Map<string, Record<string, string>>();
  for (const csv of csvs) {
    const rows = parse(csv, { columns: true, bom: true, skip_empty_lines: true, relax_column_count: true, relax_quotes: true, delimiter: [",", ";"].find((d) => csv.slice(0, csv.indexOf("\n")).includes(d)) ?? "," }) as Record<string, string>[];
    for (const r of rows) {
      const key = r.id_pdc_itinerance || `${r.coordonneesXY}|${r.id_pdc_local}`;
      const known = points.get(key);
      if (!known || (known.date_maj ?? "") < (r.date_maj ?? "")) points.set(key, r);
    }
  }
  const stations = new Map<string, Station>();
  for (const r of points.values()) {
    const at = coordinates(r.coordonneesXY);
    if (!at) continue;
    const id = r.id_station_itinerance && r.id_station_itinerance !== "Non concerné" ? r.id_station_itinerance : `${at.lat.toFixed(5)},${at.lng.toFixed(5)}`;
    let s = stations.get(id);
    if (!s) stations.set(id, s = {
      id, ...at, nom: r.nom_station || r.nom_enseigne || "Station de recharge", adresse: r.adresse_station || "",
      reseau: r.nom_enseigne || "", operateur: r.nom_operateur || "", points: 0, puissanceMax: null, connecteurs: [],
      pdc: [], gratuit: bool(r.gratuit), cb: bool(r.paiement_cb), horaires: r.horaires || "", acces: r.condition_acces || "",
      pmr: r.accessibilite_pmr || "", implantation: r.implantation_station || "", tarif: r.tarification || "", maj: r.date_maj || "",
    });
    s.points++;
    if (r.id_pdc_itinerance) s.pdc.push(r.id_pdc_itinerance);
    let kw = Number(r.puissance_nominale);
    if (kw > 1000) kw /= 1000; // certains exports sont en watts
    if (kw > 0) s.puissanceMax = Math.max(s.puissanceMax ?? 0, kw);
    for (const [col, label] of Object.entries(CONNECTORS)) if (bool(r[col]) && !s.connecteurs.includes(label)) s.connecteurs.push(label);
    if ((r.date_maj ?? "") > s.maj) s.maj = r.date_maj;
  }
  return [...stations.values()];
}

async function get(url: string) {
  const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status} : ${url}`);
  return res;
}

async function download(): Promise<Snapshot> {
  const catalog = (await (await get(CATALOG)).json()) as { results: { url: string }[] };
  const slugs = catalog.results.flatMap((r) => /^https:\/\/www\.data\.gouv\.fr\/(?:fr\/)?datasets\/([\w-]+)\/?$/.exec(r.url)?.[1] ?? []);
  const csvs: string[] = [];
  let failed = 0;
  const queue = [...slugs];
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let slug; (slug = queue.pop()); ) {
      try {
        const set = (await (await get(`https://www.data.gouv.fr/api/1/datasets/${slug}/`)).json()) as
          { resources: { format: string; url: string; last_modified: string; schema?: { name?: string } }[] };
        const file = set.resources
          .filter((f) => f.format === "csv" && f.schema?.name === "etalab/schema-irve-statique" && f.url.startsWith("https://static.data.gouv.fr/"))
          .sort((a, b) => b.last_modified.localeCompare(a.last_modified))[0];
        if (file) csvs.push(await (await get(file.url)).text());
      } catch (e) { failed++; console.warn(`IZIVIA, source ${slug} :`, (e as Error).message); }
    }
  }));
  const stations = toStations(csvs);
  if (!stations.length) throw new Error("aucune station exploitable");
  return { chargeLe: Date.now(), sourcesEnEchec: failed, stations };
}

const file = () => process.env.IZIVIA_CACHE || fileURLToPath(new URL("../../../data/izivia.json", import.meta.url));
let snapshot: Snapshot | null = null, running: Promise<void> | null = null, lastTry = 0;

function refresh() {
  lastTry = Date.now();
  return running ??= download().then(async (next) => {
    // Une actualisation partielle ne remplace pas un jeu nettement plus complet.
    if (snapshot && next.sourcesEnEchec && next.stations.length < snapshot.stations.length * 0.9) return;
    snapshot = next;
    await writeFile(file() + ".tmp", JSON.stringify(next)).then(() => rename(file() + ".tmp", file())).catch((e) => console.warn("Cache IZIVIA non écrit :", e.message));
  }).catch((e) => console.warn("IZIVIA indisponible :", e.message)).finally(() => { running = null; });
}

/** Stations connues. Sert le cache tout de suite, l'actualise en arrière-plan, et garde l'ancien si la source tombe. */
export async function stations(): Promise<Snapshot> {
  snapshot ??= await readFile(file(), "utf8").then((t) => JSON.parse(t) as Snapshot, () => null);
  if (!snapshot) await (running ?? refresh());
  // Un cache écrit par une version antérieure n'a pas les points de charge : il est renouvelé aussi.
  else if ((Date.now() - snapshot.chargeLe > TTL_MS || !snapshot.stations[0]?.pdc) && Date.now() - lastTry > RETRY_MS) void refresh();
  if (!snapshot) throw new HttpError(503, "Les données des bornes IZIVIA sont indisponibles pour le moment. Réessayez dans quelques minutes.");
  return snapshot;
}
