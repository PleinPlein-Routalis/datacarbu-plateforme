// Cercle de rayon de recherche sur une carte Leaflet, avec une poignée sur le bord pour le redimensionner.
import L from "leaflet";
import { useEffect, useRef, type RefObject } from "react";
import { snapKm } from "@/components/km-slider";

type Centre = { lat: number; lng: number };
const COULEUR = "#D92D20";

/** À appeler après l'effet qui crée la carte. `rayon` est en km, le même état que le curseur. */
export function useCercle(map: RefObject<L.Map | null>, centre: Centre | null, rayon: number, onRayon: (km: number) => void) {
  const trace = useRef<{ placer: (km: number) => void } | null>(null);
  const dernier = useRef({ rayon, onRayon });
  useEffect(() => { dernier.current = { rayon, onRayon }; });
  const lat = centre?.lat, lng = centre?.lng;

  useEffect(() => {
    const m = map.current;
    if (!m || lat === undefined || lng === undefined) return;
    if (!m.getPane("rayon")) {
      const pane = m.createPane("rayon");
      pane.style.zIndex = "350"; // sous les marqueurs de résultats
      pane.style.pointerEvents = "none";
    }
    const c = L.latLng(lat, lng);
    const cercle = L.circle(c, { radius: 1, pane: "rayon", renderer: L.svg({ pane: "rayon" }), interactive: false, className: "cercle-rayon",
      color: COULEUR, weight: 2, opacity: 0.85, fillColor: COULEUR, fillOpacity: 0.1 }).addTo(m);
    const point = L.circleMarker(c, { radius: 8, pane: "rayon", renderer: L.svg({ pane: "rayon" }), interactive: false,
      color: "#fff", weight: 3, fillColor: "#1D4ED8", fillOpacity: 1 }).addTo(m);
    const poignee = L.marker(c, { draggable: true, keyboard: false, title: "Glisser pour changer le rayon",
      icon: L.divIcon({ className: "poignee-rayon", iconSize: [44, 44], iconAnchor: [22, 22],
        html: `<span style="display:block;width:22px;height:22px;margin:11px;border-radius:50%;background:#fff;border:4px solid ${COULEUR};box-shadow:0 1px 4px rgb(0 0 0/.3)"></span>` }) }).addTo(m);

    let glisse = false, attente: ReturnType<typeof setTimeout>;
    const bord = (km: number) => L.latLng(lat, lng + km / (111.195 * Math.cos((lat * Math.PI) / 180)));
    const cadrer = (km: number) => m.fitBounds(c.toBounds(km * 2000), { padding: [28, 28], animate: false });
    function placer(km: number) {
      cercle.setRadius(km * 1000);
      if (glisse) return;
      poignee.setLatLng(bord(km));
      clearTimeout(attente);
      // Recadrage différé : pendant le geste, on doit voir le cercle grandir, pas la carte dézoomer.
      attente = setTimeout(() => cadrer(km), 600);
    }
    poignee.on("dragstart", () => { glisse = true; clearTimeout(attente); });
    poignee.on("drag", () => {
      const km = snapKm(m.distance(c, poignee.getLatLng()) / 1000);
      if (km !== dernier.current.rayon) dernier.current.onRayon(km);
    });
    poignee.on("dragend", () => { glisse = false; placer(dernier.current.rayon); });

    cadrer(dernier.current.rayon);
    cercle.setRadius(dernier.current.rayon * 1000);
    poignee.setLatLng(bord(dernier.current.rayon));
    trace.current = { placer };
    return () => { clearTimeout(attente); trace.current = null; cercle.remove(); point.remove(); poignee.remove(); };
  }, [map, lat, lng]);

  const precedent = useRef(rayon);
  useEffect(() => {
    if (precedent.current === rayon) return;
    precedent.current = rayon;
    trace.current?.placer(rayon);
  }, [rayon]);
}
