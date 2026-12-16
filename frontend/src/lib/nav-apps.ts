// Liens d'itinéraire officiels. Sur mobile ce sont des liens universels : ils ouvrent l'app si elle est installée, le site sinon.
type Point = { lat: number; lng: number };

export function liensNavigation(vers: Point, de: Point | null, mobile: boolean) {
  const p = (x: Point) => `${x.lat},${x.lng}`;
  return {
    apple: `https://maps.apple.com/?${de ? `saddr=${p(de)}&` : ""}daddr=${p(vers)}&dirflg=d`,
    google: `https://www.google.com/maps/dir/?api=1${de ? `&origin=${p(de)}` : ""}&destination=${p(vers)}&travelmode=driving`,
    // L'app Waze part toujours de la position de l'appareil ; seul son site accepte un départ.
    waze: mobile ? `https://waze.com/ul?ll=${p(vers)}&navigate=yes`
      : `https://www.waze.com/live-map/directions?to=ll.${p(vers)}${de ? `&from=ll.${p(de)}` : ""}`,
  };
}
