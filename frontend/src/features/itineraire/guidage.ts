// Calculs de guidage GPS, sans React ni carte : testés dans tests/itineraire.test.ts.
type LatLng = readonly [number, number];

const R = 6_371_000, rad = Math.PI / 180;
export function metres(a: LatLng, b: LatLng) {
  const h = Math.sin(((b[0] - a[0]) * rad) / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin(((b[1] - a[1]) * rad) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Distance parcourue depuis le départ, en mètres, à chaque point du tracé. */
export function cumuls(trace: readonly LatLng[]) {
  const out = [0];
  for (let i = 1; i < trace.length; i++) out.push(out[i - 1] + metres(trace[i - 1], trace[i]));
  return out;
}

/**
 * Projette une position sur le tracé. `depuis` est la progression déjà atteinte (m) : à écart comparable,
 * le point le plus proche de cette progression l'emporte, pour ne pas sauter sur le retour d'une boucle.
 */
export function projeter(trace: readonly LatLng[], cum: readonly number[], pos: LatLng, depuis = 0) {
  let best = { parcouru: 0, ecart: Infinity }, score = Infinity;
  const kx = Math.cos(pos[0] * rad);
  for (let i = 0; i < trace.length - 1; i++) {
    const a = trace[i], b = trace[i + 1];
    const dx = (b[1] - a[1]) * kx, dy = b[0] - a[0], len = dx * dx + dy * dy;
    const t = len ? Math.min(1, Math.max(0, ((pos[1] - a[1]) * kx * dx + (pos[0] - a[0]) * dy) / len)) : 0;
    const q: LatLng = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
    const ecart = metres(pos, q), parcouru = cum[i] + t * (cum[i + 1] - cum[i]);
    const s = ecart + Math.min(30, Math.abs(parcouru - depuis) / 100);
    if (s < score) { score = s; best = { parcouru, ecart }; }
  }
  return best;
}

/** Première manœuvre encore devant le conducteur, avec la distance qui l'en sépare. */
export function prochaine<T extends { index: number; manoeuvre: string }>(instructions: readonly T[], cum: readonly number[], parcouru: number) {
  for (const x of instructions) {
    const d = cum[Math.min(x.index, cum.length - 1)] - parcouru;
    if (x.manoeuvre !== "depart" && d > -10) return { instruction: x, dans: Math.max(0, d) };
  }
  return null;
}

/** Sorti de l'itinéraire : l'écart dépasse 50 m et l'imprécision du GPS ne l'explique pas. */
export const horsItineraire = (ecart: number, precision: number) => precision < 100 && ecart > Math.max(50, precision * 1.5);

export const distanceLisible = (m: number) =>
  m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toLocaleString("fr-FR", { maximumFractionDigits: m < 10_000 ? 1 : 0 })} km`;
export function dureeLisible(s: number) {
  const min = Math.max(1, Math.round(s / 60));
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")}`;
}
export const heureArrivee = (secondes: number, maintenant = Date.now()) =>
  new Date(maintenant + secondes * 1000).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
