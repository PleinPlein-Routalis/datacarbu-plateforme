// Disponibilité en direct : consolidation nationale « IRVE dynamique » de transport.data.gouv.fr (Licence Ouverte, sans clé).
// Seule une partie des points de charge y figure : sans relevé récent, rien n'est affiché.
import { parse } from "csv-parse/sync";

const URL_DIRECT = "https://proxy.transport.data.gouv.fr/resource/consolidation-nationale-irve-dynamique";
const TTL_MS = 5 * 60_000, FRAIS_MS = 24 * 3_600_000;

type Releve = { etat: string; occupation: string; at: number };
/** `prise` est renseignée quand le relevé vient de TomTom, qui compte par type de prise. */
export type Direct = { libres: number; occupes: number; horsService: number; releve: number; prise?: string };
export type Releves = Map<string, Releve>;

export function lire(csv: string): Releves {
  const out: Releves = new Map();
  for (const r of parse(csv, { columns: true, bom: true, skip_empty_lines: true, relax_column_count: true, relax_quotes: true }) as Record<string, string>[]) {
    const at = Date.parse((r.horodatage ?? "").replace(" ", "T"));
    if (!r.id_pdc_itinerance || !Number.isFinite(at) || (out.get(r.id_pdc_itinerance)?.at ?? 0) > at) continue;
    out.set(r.id_pdc_itinerance, { etat: r.etat_pdc, occupation: r.occupation_pdc, at });
  }
  return out;
}

/** État d'une station d'après ses points ayant un relevé de moins de 24 h. `releve` est le plus ancien des relevés comptés. */
export function resumer(pdc: string[], releves: Releves, now = Date.now()): Direct | null {
  const d: Direct = { libres: 0, occupes: 0, horsService: 0, releve: Infinity };
  for (const id of pdc) {
    const r = releves.get(id);
    if (!r || now - r.at > FRAIS_MS || r.at - now > TTL_MS) continue;
    if (r.etat === "hors_service") d.horsService++;
    else if (r.occupation === "libre") d.libres++;
    else if (r.occupation === "occupe" || r.occupation === "reserve") d.occupes++;
    else continue;
    d.releve = Math.min(d.releve, r.at);
  }
  return d.releve === Infinity ? null : d;
}

let cache: Releves = new Map(), chargeLe = 0, running: Promise<void> | null = null;

/** Relevés connus, rafraîchis au plus toutes les 5 minutes. Une panne de la source ne bloque jamais la carte. */
export async function releves(): Promise<Releves> {
  if (Date.now() - chargeLe > TTL_MS) {
    running ??= fetch(URL_DIRECT, { signal: AbortSignal.timeout(15_000) })
      .then(async (res) => { if (!res.ok) throw new Error(`HTTP ${res.status}`); cache = lire(await res.text()); })
      .catch((e) => console.warn("Disponibilité en direct indisponible :", e.message))
      .finally(() => { chargeLe = Date.now(); running = null; });
    await running;
  }
  return cache;
}

// Complément TomTom, pour les stations absentes de la base nationale. Interrogé à la demande : le quota gratuit est limité.
const PRISES: Record<string, string> = { IEC62196Type2Outlet: "Type 2", IEC62196Type2CableAttached: "Type 2", IEC62196Type2CCS: "Combo CCS", Chademo: "CHAdeMO", StandardHouseholdCountrySpecific: "Prise E/F" };
const RAYON_M = 50, ID_TTL_MS = 24 * 3_600_000, DIRECT_TTL_MS = 3 * 60_000;

function memo<T>(ttl: number) {
  const entries = new Map<string, { at: number; value: Promise<T> }>();
  return (key: string, load: () => Promise<T>) => {
    const hit = entries.get(key);
    if (hit && Date.now() - hit.at < ttl) return hit.value;
    if (entries.size > 5_000) entries.clear();
    const value = load();
    entries.set(key, { at: Date.now(), value });
    value.catch(() => entries.delete(key));
    return value;
  };
}
const ids = memo<string | null>(ID_TTL_MS), directs = memo<Direct | null>(DIRECT_TTL_MS);

async function tomtom(path: string, params: Record<string, string>) {
  const res = await fetch(`https://api.tomtom.com/search/2/${path}?` + new URLSearchParams({ ...params, key: process.env.TOMTOM_API_KEY! }), { signal: AbortSignal.timeout(6_000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

type Compte = { available: number; occupied: number; reserved: number; outOfService: number };

/** Retient un seul type de prise, le plus représenté hors prise domestique : un même point de charge apparaît sous chacune de ses prises. */
export function resumerTomTom(connecteurs: { type: string; availability?: { current?: Compte } }[], now = Date.now()): Direct | null {
  const connus = connecteurs.flatMap(({ type, availability }) => {
    const c = availability?.current, prise = PRISES[type] ?? "Autre";
    if (!c) return [];
    const d: Direct = { libres: c.available, occupes: c.occupied + c.reserved, horsService: c.outOfService, releve: now, prise };
    return d.libres + d.occupes + d.horsService > 0 ? [d] : [];
  });
  const poids = (d: Direct) => (d.prise === "Prise E/F" ? 0 : 1000) + d.libres + d.occupes + d.horsService;
  return connus.sort((a, b) => poids(b) - poids(a))[0] ?? null;
}

/** Disponibilité TomTom de la borne située à moins de 50 m de la station, ou null (pas de clé, pas de borne, panne). */
export async function directTomTom(s: { id: string; lat: number; lng: number }): Promise<Direct | null> {
  if (!process.env.TOMTOM_API_KEY) return null;
  try {
    return await directs(s.id, async () => {
      const id = await ids(s.id, async () => {
        const d = (await tomtom("nearbySearch/.json", { lat: String(s.lat), lon: String(s.lng), radius: String(RAYON_M), categorySet: "7309", limit: "5" })) as
          { results?: { dataSources?: { chargingAvailability?: { id?: string } } }[] };
        return d.results?.map((r) => r.dataSources?.chargingAvailability?.id).find(Boolean) ?? null;
      });
      if (!id) return null;
      const d = (await tomtom("chargingAvailability.json", { chargingAvailability: id })) as { connectors?: Parameters<typeof resumerTomTom>[0] };
      return resumerTomTom(d.connectors ?? []);
    });
  } catch (e) {
    console.warn("Disponibilité TomTom indisponible :", (e as Error).message);
    return null;
  }
}
