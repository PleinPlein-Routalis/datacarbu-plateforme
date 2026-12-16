"use client";
import L from "leaflet";
import { useCercle } from "@/lib/cercle";
import { TILES } from "@/lib/tiles";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Borne, Itineraire, Point } from "@/lib/api";
import { n1 } from "@/lib/format";

export type Poi = Point & { id: string; kind: "borne" | "carburant" };

export default function RechargeMap({ rayon, onRayon, cercle, bornes, carburants, depart, cible, trajet, popup, onSelect, onClose }: {
  rayon: number; onRayon: (km: number) => void; cercle: boolean;
  bornes: Borne[]; carburants: Point[] & { id: string }[]; depart: Point | null; cible: (Point & { id: string }) | null;
  trajet: Itineraire | null; popup: React.ReactNode; onSelect: (kind: Poi["kind"], id: string) => void; onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const cb = useRef({ onSelect, onClose });
  const [host] = useState(() => document.createElement("div"));
  const bubble = useRef<L.Popup | null>(null);
  useEffect(() => { cb.current = { onSelect, onClose }; });

  useEffect(() => {
    const m = L.map(box.current!, { preferCanvas: true, zoomControl: false }).setView([46.6, 2.5], 6);
    L.control.zoom({ position: "bottomright" }).addTo(m);
    L.tileLayer(TILES.url, { maxZoom: 19, attribution: TILES.attribution }).addTo(m);
    map.current = m;
    const resize = new ResizeObserver(() => m.invalidateSize());
    resize.observe(box.current!);
    return () => { resize.disconnect(); m.remove(); map.current = null; };
  }, []);

  useCercle(map, cercle ? depart : null, rayon, onRayon);

  useEffect(() => {
    const layer = L.layerGroup().addTo(map.current!);
    const dot = (p: Point & { id: string }, kind: Poi["kind"], color: string) =>
      L.circleMarker([p.lat, p.lng], { radius: kind === "borne" ? 8 : 6, weight: 2, color: "#fff", fillOpacity: 0.95, fillColor: color, bubblingMouseEvents: false })
        .on("click", () => cb.current.onSelect(kind, p.id)).addTo(layer);
    for (const s of carburants) dot(s, "carburant", "#B54708");
    for (const s of bornes) dot(s, "borne", "#067647");
    return () => { layer.remove(); };
  }, [bornes, carburants]);

  useEffect(() => {
    if (!depart || cercle) return;
    const m = L.circleMarker([depart.lat, depart.lng], { radius: 9, weight: 3, color: "#fff", fillOpacity: 1, fillColor: "#1D4ED8", interactive: false }).addTo(map.current!);
    map.current!.setView([depart.lat, depart.lng], 12);
    return () => { m.remove(); };
  }, [depart, cercle]);

  // Sans itinéraire : trait droit et distance à vol d'oiseau. Avec : tracé routier.
  useEffect(() => {
    if (!depart || !cible) return;
    const layer = L.layerGroup().addTo(map.current!);
    if (trajet) {
      const line = L.polyline(trajet.trace, { color: "#D92D20", weight: 5, opacity: 0.85, interactive: false }).addTo(layer);
      map.current!.closePopup();
      map.current!.fitBounds(line.getBounds(), { padding: [50, 50] });
    } else {
      const ends: [number, number][] = [[depart.lat, depart.lng], [cible.lat, cible.lng]];
      const km = map.current!.distance(ends[0], ends[1]) / 1000;
      L.polyline(ends, { color: "#151C28", weight: 2, dashArray: "6 6", interactive: false })
        .bindTooltip(`${n1(km)} km`, { permanent: true, direction: "center", className: "!font-bold" }).addTo(layer);
    }
    return () => { layer.remove(); };
  }, [depart, cible, trajet]);

  const open = !!popup && !!cible;
  useEffect(() => {
    if (!open || !cible) return;
    const p = L.popup({ minWidth: 250, maxWidth: 300, maxHeight: Math.max(180, map.current!.getSize().y - 90), autoPanPadding: [20, 20], closeOnClick: false }).setLatLng([cible.lat, cible.lng]).setContent(host);
    bubble.current = p;
    let ours = false;
    const closed = () => { if (!ours) cb.current.onClose(); };
    p.on("remove", closed);
    p.openOn(map.current!);
    return () => { ours = true; p.remove(); bubble.current = null; };
  }, [open, cible, host]);
  useEffect(() => { bubble.current?.update(); });

  return (
    <>
      <div ref={box} className="isolate size-full" />
      {open && createPortal(popup, host)}
    </>
  );
}
