"use client";
import L from "leaflet";
import { useCercle } from "@/lib/cercle";
import { TILES } from "@/lib/tiles";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import { recommendable, type Fuel, type Station } from "@/lib/calc";

export default function StationMap({ stations, fuel, place, radius, onRadius, onSelect }: {
  stations: Station[]; fuel: Fuel; place: { lat: number; lng: number } | null; radius: number; onRadius: (km: number) => void; onSelect: (id: Station["id"]) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const select = useRef(onSelect);
  useEffect(() => { select.current = onSelect; });

  useEffect(() => {
    const m = L.map(box.current!, { preferCanvas: true }).setView([46.6, 2.5], 6);
    L.tileLayer(TILES.url, { maxZoom: 19, attribution: TILES.attribution }).addTo(m);
    map.current = m;
    return () => { m.remove(); map.current = null; };
  }, []);

  useCercle(map, place, radius, onRadius);

  useEffect(() => {
    const markers = L.layerGroup().addTo(map.current!);
    for (const s of stations) {
      const p = s.prices[fuel];
      L.circleMarker([s.lat, s.lng], { radius: 7, weight: 1.5, color: "#fff", fillOpacity: 0.9,
        fillColor: s.ruptures.includes(fuel) ? "#111827" : !p ? "#9CA3AF" : recommendable(s, fuel, Date.now()) ? "#067647" : "#B54708" })
        .on("click", () => select.current(s.id))
        .addTo(markers);
    }
    return () => { markers.remove(); };
  }, [stations, fuel]);

  return <div ref={box} className={`isolate ${place ? "h-[42dvh] min-h-[300px]" : "h-[65vh] min-h-[360px]"} rounded-[14px] border border-line`} />;
}
