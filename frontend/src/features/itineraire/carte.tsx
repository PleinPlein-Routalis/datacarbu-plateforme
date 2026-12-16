"use client";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useRef } from "react";
import type { Point, Trajet } from "@/lib/api";
import { TILES } from "@/lib/tiles";

const COULEURS = { bouchon: "#E8710A", travaux: "#B54708", incident: "#B54708", fermeture: "#151C28" };
const pastille = (texte: string, fond: string) => L.divIcon({ className: "", iconSize: [30, 30], iconAnchor: [15, 15],
  html: `<span style="display:grid;place-items:center;width:30px;height:30px;border-radius:999px;background:${fond};color:#fff;font:800 13px system-ui;border:3px solid #fff;box-shadow:0 1px 4px rgb(0 0 0/.35)">${texte}</span>` });

export type Gps = Point & { precision: number };

export default function Carte({ lieux, trajets, choisi, onChoisir, gps, suivre, onDeplacement }: {
  /** Départ, étapes puis destination ; null tant que le champ n'est pas résolu. */
  lieux: (Point | null)[]; trajets: Trajet[]; choisi: number; onChoisir: (i: number) => void;
  gps: Gps | null; suivre: boolean; onDeplacement: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const cb = useRef({ onChoisir, onDeplacement });
  useEffect(() => { cb.current = { onChoisir, onDeplacement }; });

  useEffect(() => {
    const m = L.map(box.current!, { zoomControl: false }).setView([46.6, 2.5], 6);
    L.control.zoom({ position: "bottomright" }).addTo(m);
    L.tileLayer(TILES.url, { maxZoom: 19, attribution: TILES.attribution }).addTo(m);
    m.on("dragstart", () => cb.current.onDeplacement());
    map.current = m;
    const resize = new ResizeObserver(() => m.invalidateSize());
    resize.observe(box.current!);
    return () => { resize.disconnect(); m.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    const layer = L.layerGroup().addTo(map.current!);
    const ordre = trajets.map((_, i) => i).sort((a, b) => Number(a === choisi) - Number(b === choisi));
    for (const i of ordre) {
      const t = trajets[i];
      if (i !== choisi) {
        L.polyline(t.trace, { color: "#6B7280", weight: 6, opacity: 0.55 }).on("click", () => cb.current.onChoisir(i)).addTo(layer);
        continue;
      }
      L.polyline(t.trace, { color: "#fff", weight: 10, opacity: 0.9, interactive: false }).addTo(layer);
      L.polyline(t.trace, { color: "#D92D20", weight: 6, interactive: false }).addTo(layer);
      for (const r of t.trafic?.ralentissements ?? []) {
        L.polyline(t.trace.slice(r.debut, r.fin + 1), { color: COULEURS[r.type], weight: 6, dashArray: r.type === "bouchon" ? undefined : "8 8", interactive: false }).addTo(layer);
      }
    }
    return () => { layer.remove(); };
  }, [trajets, choisi]);

  useEffect(() => {
    const layer = L.layerGroup().addTo(map.current!);
    lieux.forEach((p, i) => {
      if (!p) return;
      const [texte, fond] = i === 0 ? ["A", "#067647"] : i === lieux.length - 1 ? ["B", "#D92D20"] : [String(i), "#151C28"];
      L.marker([p.lat, p.lng], { icon: pastille(texte, fond), keyboard: false }).addTo(layer);
    });
    return () => { layer.remove(); };
  }, [lieux]);

  // Cadrage : tout le parcours dès qu'il change, sinon les lieux déjà saisis.
  const cle = lieux.map((p) => (p ? `${p.lat},${p.lng}` : "")).join("|");
  const enSuivi = useRef(suivre);
  useEffect(() => { enSuivi.current = suivre; }, [suivre]);
  useEffect(() => {
    if (enSuivi.current) return;
    const points: [number, number][] = trajets.length ? trajets.flatMap((t) => t.trace) : lieux.flatMap((p) => (p ? [[p.lat, p.lng] as [number, number]] : []));
    if (points.length) map.current!.fitBounds(L.latLngBounds(points), { padding: [45, 45], maxZoom: 14 });
  }, [trajets, cle]); // eslint-disable-line

  useEffect(() => {
    if (!gps) return;
    const layer = L.layerGroup().addTo(map.current!);
    L.circle([gps.lat, gps.lng], { radius: gps.precision, color: "#1D4ED8", weight: 1, fillOpacity: 0.1, interactive: false }).addTo(layer);
    L.circleMarker([gps.lat, gps.lng], { radius: 9, weight: 3, color: "#fff", fillOpacity: 1, fillColor: "#1D4ED8", interactive: false }).addTo(layer);
    return () => { layer.remove(); };
  }, [gps]);
  useEffect(() => {
    if (suivre && gps) map.current!.setView([gps.lat, gps.lng], Math.max(map.current!.getZoom(), 16));
  }, [gps, suivre]);

  return <div ref={box} className="isolate size-full" />;
}
