import type { Point } from "./api";

export type Place = Point & { label: string };

/** Ville ou adresse vers coordonnées (IGN Géoplateforme, sans clé). null si rien ne correspond. */
export async function geocode(query: string): Promise<Place | null> {
  let res: Response;
  try { res = await fetch(`https://data.geopf.fr/geocodage/search?limit=5&index=address,poi&q=${encodeURIComponent(query)}`); }
  catch { throw new Error("Recherche d’adresse indisponible. Réessayez."); }
  if (!res.ok) throw new Error("Recherche d’adresse indisponible. Réessayez.");
  type Feature = { geometry: { coordinates: [number, number] }; properties: { _type: string; score: number; label?: string; name?: string | string[]; city?: string[] } };
  const all: Feature[] = (await res.json()).features;
  // Un lieu (gare, aéroport) l'emporte, sauf si une adresse ou une ville correspond presque parfaitement :
  // le « lieu » d'une commune est son centre géométrique, parfois loin de la ville.
  const f = all.find((x) => x.properties._type === "address" && x.properties.score >= 0.9) ?? all[0];
  if (!f) return null;
  const p = f.properties, label = p.label ?? [[p.name].flat()[0], p.city?.[0]].filter(Boolean).join(", ");
  return { lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], label };
}
