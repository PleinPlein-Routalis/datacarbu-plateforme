// Calculs métier purs : aucun DOM, aucun réseau. Testés par tests/calc.test.ts.

export const FUELS = ["Gazole", "SP95", "SP95-E10", "SP98", "E85", "GPLc"] as const;
export type Fuel = (typeof FUELS)[number];

export type Refuel = {
  client: string; date: string; vehicule: string; carburant: Fuel; litres: number; montant: number;
  cp: string | null; km: number | null; ref: number | null;
};
export type OpenState = { state: "open" | "closed" | "unknown"; label: string };
export type Station = {
  id: number | string; address: string; cp: string; city: string; dept: string | null; region: string | null;
  lat: number; lng: number; prices: Partial<Record<Fuel, { price: number; maj: number | null }>>;
  ruptures: Fuel[]; open: OpenState;
};
export type Market = (dept: string | null, fuel: Fuel) => { median: number; low: number; region: string | null } | null;
export type Anomaly = {
  id: string; type: string; key: string; client: string; region: string | null; probleme: string;
  gravite: "haute" | "moyenne" | "faible"; impact: number | null; explication: string; action: string;
};
type Thresholds = typeof THRESHOLDS;
type Point = { date: string; l100: number; row: Refuel };
export const THRESHOLDS = {
  priceRisePct: 5,        // hausse du prix moyen payé, 30 j contre 30 j précédents
  spendRisePct: 30,       // dépense des 7 derniers jours contre la moyenne des 4 semaines précédentes
  regionalGapPct: 5,      // prix payé au-dessus de la médiane actuelle du département
  opportunityMinEur: 50,  // gain minimal (30 j) pour signaler un ravitaillement moins cher
  consumptionGapPct: 20,  // L/100 km d'un plein contre la médiane du véhicule
  minPleinsConso: 4,
};

const DAY = 86400000;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

export function median(xs: number[]) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
export function quantile(xs: number[], q: number) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor((s.length - 1) * q)];
}
export const pct = (now: number | null, before: number | null) => (now != null && before != null && before > 0 ? ((now - before) / before) * 100 : null);

export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = (d: number) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 +
    Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

export function deptOf(cp: string | null | undefined) {
  if (!cp || !/^\d{5}$/.test(cp)) return null;
  if (cp.startsWith("97")) return cp.slice(0, 3);
  if (cp.startsWith("20")) return cp < "20200" ? "2A" : "2B";
  return cp.slice(0, 2);
}

// --- Horaires -------------------------------------------------------------
const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

/** { state: "open" | "closed" | "unknown", label } pour un jour (0 = dimanche) et une heure "HH.MM". */
export function openState(rawHours: string | null, automate24h: boolean, day: number, hhmm: string): OpenState {
  if (automate24h) return { state: "open", label: "Automate 24h/24" };
  let days: any[];
  try { days = [].concat(JSON.parse(rawHours ?? "").jour); } catch { return { state: "unknown", label: "Horaires non renseignés" }; }
  const d = days.find((x: any) => x && String(x["@nom"]).toLowerCase() === JOURS[day]);
  if (!d) return { state: "unknown", label: "Horaires non renseignés" };
  if (d["@ferme"] === "1") return { state: "closed", label: "Fermée aujourd’hui" };
  const slots: any[] = ([] as any[]).concat(d.horaire || []).filter((s: any) => s["@ouverture"] && s["@fermeture"]);
  if (!slots.length) return { state: "unknown", label: "Horaires non renseignés" };
  const open = slots.some((s) => {
    const a = s["@ouverture"], b = s["@fermeture"];
    if (a === b) return true;
    return a < b ? hhmm >= a && hhmm < b : hhmm >= a || hhmm < b;
  });
  const txt = slots.map((s) => `${s["@ouverture"]}–${s["@fermeture"]}`.replaceAll(".", "h")).join(", ");
  return { state: open ? "open" : "closed", label: `${open ? "Ouverte" : "Fermée"} · ${txt}` };
}

export const isFresh = (maj: number | null | undefined, now: number, maxHours = 24) => maj != null && now - maj <= maxHours * 3600000;

/** Recommandable : prix connu de moins de 24 h, pas de rupture, pas fermée. */
export function recommendable(s: Pick<Station, "prices" | "ruptures"> & { open: Pick<OpenState, "state"> }, fuel: Fuel, now: number) {
  const p = s.prices[fuel];
  return !!p && isFresh(p.maj, now) && !s.ruptures.includes(fuel) && s.open.state !== "closed";
}

// --- Import des pleins ----------------------------------------------------
export function parseCSV(text: string) {
  text = text.replace(/^﻿/, "");
  const first = text.split(/\r?\n/, 1)[0];
  const sep = (first.match(/;/g) || []).length >= (first.match(/,/g) || []).length ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

export const COLUMNS = ["client", "date", "vehicule", "carburant", "litres", "montant", "code_postal", "km", "prix_reference"];
const REQUIRED = ["client", "date", "vehicule", "carburant", "litres", "montant"];

const num = (v: unknown) => {
  const t = String(v ?? "").replace(/[\s€]/g, "").replace(",", ".");
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null;
};
function isoDate(v: string) {
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v), s: string;
  if (m) s = v;
  else if ((m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(v))) s = `${m[3]}-${m[2]}-${m[1]}`;
  else return null;
  const t = Date.parse(s);
  return Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== s ? null : s;
}

/** Lit un CSV de pleins. Les lignes invalides sont refusées avec leur motif, jamais corrigées en silence. */
export function readRefuels(text: string, today: string): { refuels: Refuel[]; errors: string[] } {
  const rows = parseCSV(text);
  if (!rows.length) return { refuels: [], errors: ["Le fichier est vide."] };
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const missing = REQUIRED.filter((c) => !head.includes(c));
  if (missing.length) return { refuels: [], errors: [`Colonnes manquantes : ${missing.join(", ")}`] };
  const refuels: Refuel[] = [], errors: string[] = [], seen = new Set<string>();
  rows.slice(1).forEach((r, i) => {
    const g = (c: string) => (head.includes(c) ? (r[head.indexOf(c)] ?? "").trim() : "");
    const bad: string[] = [];
    const date = isoDate(g("date")), litres = num(g("litres")), montant = num(g("montant"));
    const fuel = FUELS.find((f) => f.toLowerCase() === g("carburant").toLowerCase());
    if (!g("client")) bad.push("client vide");
    if (!g("vehicule")) bad.push("véhicule vide");
    if (!date) bad.push("date invalide");
    else if (date > today) bad.push("date dans le futur");
    if (!fuel) bad.push("carburant inconnu");
    if (!(litres! > 0)) bad.push("litres invalides");
    if (!(montant! > 0)) bad.push("montant invalide");
    else if (litres! > 0 && montant! / litres! > 5) bad.push("prix au litre > 5 €");
    for (const c of ["km", "prix_reference"]) if (g(c) && !(num(g(c))! > 0)) bad.push(`${c} invalide`);
    if (g("code_postal") && !deptOf(g("code_postal"))) bad.push("code postal invalide");
    if (bad.length) { errors.push(`Ligne ${i + 2} : ${bad.join(", ")}`); return; }
    const x: Refuel = { client: g("client"), date: date!, vehicule: g("vehicule"), carburant: fuel!, litres: litres!, montant: montant!,
      cp: g("code_postal") || null, km: num(g("km")), ref: num(g("prix_reference")) };
    const key = JSON.stringify(x);
    if (seen.has(key)) { errors.push(`Ligne ${i + 2} : doublon ignoré`); return; }
    seen.add(key); refuels.push(x);
  });
  return { refuels, errors };
}

// --- Indicateurs ----------------------------------------------------------
export function totals(rs: Refuel[]) {
  const litres = sum(rs.map((r) => r.litres)), montant = sum(rs.map((r) => r.montant));
  return { n: rs.length, litres, montant, prix: litres ? montant / litres : null };
}
export function groupBy<T, K>(rs: readonly T[], key: (r: T) => K) {
  const m = new Map<K, T[]>();
  for (const r of rs) { const k = key(r); if (!m.has(k)) m.set(k, []); m.get(k)!.push(r); }
  return m;
}
export const monthOf = (r: Refuel) => r.date.slice(0, 7);
export function previousMonth(ym: string) {
  const [y, m] = ym.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}
/** Lignes du mois `ym`; si `untilDay` est donné, seulement jusqu'à ce jour (comparaison à date égale). */
export const inMonth = (rs: Refuel[], ym: string, untilDay = 31) =>
  rs.filter((r) => monthOf(r) === ym && Number(r.date.slice(8)) <= untilDay);

/** Économie réalisée : uniquement sur les pleins qui portent un prix de référence. */
export function realizedSavings(rs: Refuel[]) {
  const withRef = rs.filter((r) => r.ref);
  return withRef.length ? { eur: sum(withRef.map((r) => r.ref! * r.litres - r.montant)), n: withRef.length } : null;
}

/** Économie potentielle aux prix actuels : payé au-dessus de la médiane du département. */
export function potentialSavings(rs: Refuel[], market: Market) {
  let eur = 0, n = 0;
  for (const r of rs) {
    const ref = market(deptOf(r.cp), r.carburant);
    if (!ref) continue;
    n++; eur += Math.max(0, r.montant - ref.median * r.litres);
  }
  return n ? { eur, n } : null;
}

export function consumptions(rs: Refuel[], t: Thresholds = THRESHOLDS) {
  const out: { vehicule: string; l100: number | null; n: number; abnormal: (Point & { gap: number })[] }[] = [];
  for (const [vehicule, list] of groupBy(rs.filter((r) => r.km), (r) => r.vehicule)) {
    const s = [...list].sort((a, b) => a.date.localeCompare(b.date) || a.km! - b.km!);
    const pts: Point[] = [];
    for (let i = 1; i < s.length; i++) {
      const d = s[i].km! - s[i - 1].km!;
      if (d > 0 && s[i].carburant === s[i - 1].carburant) pts.push({ date: s[i].date, l100: (s[i].litres / d) * 100, row: s[i] });
    }
    const med = median(pts.map((p) => p.l100));
    const abnormal = pts.length >= t.minPleinsConso
      ? pts.map((p) => ({ ...p, gap: pct(p.l100, med)! })).filter((p) => Math.abs(p.gap) >= t.consumptionGapPct) : [];
    out.push({ vehicule, l100: med, n: pts.length, abnormal });
  }
  return out;
}

// --- Anomalies ------------------------------------------------------------
const window_ = (rs: Refuel[], today: string, fromDaysAgo: number, toDaysAgo: number) => {
  const t = Date.parse(today);
  return rs.filter((r) => { const age = (t - Date.parse(r.date)) / DAY; return age >= toDaysAgo && age < fromDaysAgo; });
};
const eur = (x: number) => `${Math.round(x).toLocaleString("fr-FR")} €`;
const l = (x: number | null) => `${x!.toFixed(3).replace(".", ",")} €/L`;
const p1 = (x: number) => `${x.toFixed(1).replace(".", ",")} %`;

/**
 * Anomalies d'un jeu de pleins, client par client.
 * market(dept, fuel) -> { median, low, region } | null (prix actuels).
 */
export function detectAnomalies(refuels: Refuel[], today: string, market: Market, t: Thresholds = THRESHOLDS) {
  const out: Anomaly[] = [];
  const add = (a: Omit<Anomaly, "id">) => out.push({ ...a, id: [a.type, a.client, a.key, today].join("|") });
  for (const [client, rs] of groupBy(refuels, (r) => r.client)) {
    const last30 = window_(rs, today, 30, 0), prev30 = window_(rs, today, 60, 30);
    for (const [fuel, cur] of groupBy(last30, (r) => r.carburant)) {
      const a = totals(cur), b = totals(prev30.filter((r) => r.carburant === fuel));
      const rise = b.n ? pct(a.prix, b.prix) : null;
      if (rise != null && rise >= t.priceRisePct) add({ type: "prix", key: fuel, client, region: "Toutes", probleme: `Hausse du prix payé (${fuel})`,
        gravite: rise >= 2 * t.priceRisePct ? "haute" : "moyenne", impact: (a.prix! - b.prix!) * a.litres,
        explication: `${l(a.prix)} sur 30 jours (${a.n} pleins) contre ${l(b.prix)} les 30 jours précédents (${b.n} pleins), soit +${p1(rise)}.`,
        action: "Vérifier si la hausse suit le marché ou vient d’un changement de stations de ravitaillement." });
    }
    const week = totals(window_(rs, today, 7, 0)), base = window_(rs, today, 35, 7);
    const weeks = new Set(base.map((r) => Math.floor((Date.parse(today) - Date.parse(r.date)) / DAY / 7)));
    if (weeks.size === 4) {
      const avg = totals(base).montant / 4, rise = pct(week.montant, avg);
      if (rise != null && rise >= t.spendRisePct) add({ type: "depense", key: "7j", client, region: "Toutes", probleme: "Hausse anormale des dépenses",
        gravite: rise >= 2 * t.spendRisePct ? "haute" : "moyenne", impact: week.montant - avg,
        explication: `${eur(week.montant)} sur 7 jours contre ${eur(avg)} par semaine en moyenne les 4 semaines précédentes, soit +${p1(rise)}.`,
        action: "Contrôler les pleins de la semaine avec le client : activité exceptionnelle, nouveaux véhicules ou usage anormal de carte." });
    }
    for (const [k, list] of groupBy(last30.filter((r) => r.cp), (r) => `${deptOf(r.cp)}|${r.carburant}`)) {
      const [dept, fuel] = k.split("|") as [string, Fuel], ref = market(dept, fuel);
      if (!ref) continue;
      const a = totals(list), gap = pct(a.prix, ref.median), region = `${ref.region} (${dept})`;
      if (gap != null && gap >= t.regionalGapPct) add({ type: "ecart", key: k, client, region, probleme: `Prix payé au-dessus du département (${fuel})`,
        gravite: gap >= 2 * t.regionalGapPct ? "haute" : "moyenne", impact: (a.prix! - ref.median) * a.litres,
        explication: `${l(a.prix)} payés en moyenne (${a.n} pleins, 30 j) contre une médiane actuelle de ${l(ref.median)} dans le département, soit +${p1(gap)}. Comparaison aux prix d’aujourd’hui, pas à ceux du jour du plein.`,
        action: "Revoir les stations utilisées dans ce département et définir une liste de stations de référence." });
      else {
        const gain = (a.prix! - ref.low) * a.litres;
        if (gain >= t.opportunityMinEur) add({ type: "opportunite", key: k, client, region, probleme: `Ravitaillement moins cher possible (${fuel})`,
          gravite: "faible", impact: gain,
          explication: `Un quart des stations du département affiche ${l(ref.low)} ou moins aujourd’hui, contre ${l(a.prix)} payés en moyenne sur ${Math.round(a.litres)} L.`,
          action: "Proposer au client les stations les moins chères proches de ses trajets, en vérifiant le détour." });
      }
    }
    for (const v of consumptions(rs, t)) {
      for (const b of v.abnormal.filter((x) => (Date.parse(today) - Date.parse(x.date)) / DAY < 30)) {
        add({ type: "conso", key: `${v.vehicule}|${b.date}`, client, region: b.row.cp ? deptOf(b.row.cp) : "Non renseignée",
          probleme: `Consommation inhabituelle · ${v.vehicule}`, gravite: Math.abs(b.gap) >= 2 * t.consumptionGapPct ? "haute" : "moyenne",
          impact: b.gap > 0 ? b.row.montant * (1 - v.l100! / b.l100) : null,
          explication: `${b.l100.toFixed(1)} L/100 km le ${b.date} contre une médiane de ${v.l100!.toFixed(1)} L/100 km pour ce véhicule (${b.gap > 0 ? "+" : ""}${p1(b.gap)}).`,
          action: "Vérifier le relevé kilométrique, le plein et l’état du véhicule." });
      }
    }
  }
  const rank = { haute: 0, moyenne: 1, faible: 2 };
  return out.sort((a, b) => rank[a.gravite] - rank[b.gravite] || (b.impact ?? 0) - (a.impact ?? 0));
}

// --- Simulateur -----------------------------------------------------------
export function simulate({ vehicules = 0, km = 0, conso = 0, volume = 0, prixActuel = 0, prixCible = 0, pleinsParMois = 0 }: Partial<Record<"vehicules" | "km" | "conso" | "volume" | "prixActuel" | "prixCible" | "pleinsParMois", number>>) {
  const litres = volume > 0 ? volume : (vehicules * km * conso) / 100;
  if (!(litres > 0 && prixActuel > 0 && prixCible > 0 && vehicules > 0)) return null;
  const actuel = litres * prixActuel, optimise = litres * prixCible, mensuel = actuel - optimise;
  return { litres, actuel, optimise, mensuel, annuel: mensuel * 12, pourcent: (mensuel / actuel) * 100,
    parPlein: pleinsParMois > 0 ? mensuel / (vehicules * pleinsParMois) : null };
}
