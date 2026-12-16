// Disponibilité en direct : consolidation nationale « IRVE dynamique » de transport.data.gouv.fr (Licence Ouverte, sans clé).
// Seule une partie des points de charge y figure : sans relevé récent, rien n'est affiché.
import { parse } from "csv-parse/sync";

const URL_DIRECT = "https://proxy.transport.data.gouv.fr/resource/consolidation-nationale-irve-dynamique";
const TTL_MS = 5 * 60_000, FRAIS_MS = 24 * 3_600_000;

type Releve = { etat: string; occupation: string; at: number };
export type Direct = { libres: number; occupes: number; horsService: number; releve: number };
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
