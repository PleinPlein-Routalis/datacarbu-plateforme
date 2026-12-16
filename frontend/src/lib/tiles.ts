// Fond de carte. OpenStreetMap convient en local ; en ligne, renseigner un fournisseur dans .env puis refaire le build.
export const TILES = {
  url: process.env.NEXT_PUBLIC_TILES_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  attribution: process.env.NEXT_PUBLIC_TILES_ATTRIBUTION || "© OpenStreetMap",
};
