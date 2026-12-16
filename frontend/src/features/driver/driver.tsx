"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Avatar, Logo } from "@/components/avatar";
import { FUELS, distanceKm, median, recommendable, type Fuel, type Station } from "@/lib/calc";
import { dateTime, n1, perL } from "@/lib/format";
import { read, write } from "@/lib/local";
import { SessionGate, logout } from "@/lib/session";
import { load, useStations } from "@/lib/stations";
import type { Me } from "@/lib/api";
import { StationCard, availability, stateColor } from "./station-card";

const StationMap = dynamic(() => import("./station-map"), {
  ssr: false,
  loading: () => <p className="text-sm text-muted">Chargement de la carte…</p>,
});

export function Driver() {
  return <SessionGate space="conducteur">{(user) => <DriverSpace user={user} />}</SessionGate>;
}

type Place = { lat: number; lng: number; label: string };

function DriverSpace({ user }: { user: Me }) {
  // Préférences propres à chaque compte.
  const pref = (name: string) => `conducteur.${name}:${user.id}`;
  const [fuel, setFuel] = useState<Fuel>(() => read(pref("fuel"), "Gazole"));
  const [radius, setRadius] = useState<number>(() => read(pref("radius"), 5));
  const [sun, setSun] = useState<boolean>(() => read(pref("soleil"), false));
  const [place, setPlace] = useState<Place | null>(null);
  const [geo, setGeo] = useState("");
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"liste" | "carte">("liste");
  const [selected, setSelected] = useState<Station["id"] | null>(null);
  const { status, stations, loadedAt } = useStations();

  const locate = useCallback(() => {
    if (!navigator.geolocation) return setGeo("Localisation indisponible : saisissez une ville ou une adresse.");
    setGeo("Localisation en cours…");
    navigator.geolocation.getCurrentPosition(
      (p) => { setPlace({ lat: p.coords.latitude, lng: p.coords.longitude, label: "Ma position" }); setGeo(""); setSelected(null); },
      () => setGeo("Position non disponible : saisissez une ville ou une adresse."),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
  }, []);
  useEffect(locate, [locate]);

  async function search(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    setGeo("Recherche de l’adresse…");
    try {
      const res = await fetch(`https://data.geopf.fr/geocodage/search?limit=1&q=${encodeURIComponent(query)}`);
      if (!res.ok) throw new Error();
      const f = (await res.json()).features[0];
      if (!f) return setGeo(`Aucune adresse trouvée pour « ${query} ».`);
      setPlace({ lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], label: f.properties.label });
      setGeo(""); setSelected(null);
    } catch { setGeo("Recherche d’adresse indisponible. Réessayez."); }
  }

  const select = (id: Station["id"]) => { setSelected(id); setView("liste"); window.scrollTo(0, 0); };
  const chip = "min-h-11 whitespace-nowrap rounded-full border-2 border-line bg-surface px-3.5 font-bold aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white";
  const headBtn = "inline-flex min-h-11 items-center rounded-[10px] border border-line bg-surface px-3 text-[13px] font-bold aria-pressed:bg-black aria-pressed:text-white";

  return (
    <div className={`mx-auto min-h-dvh max-w-[560px] bg-surface pb-8 text-ink ${sun ? "sun font-semibold" : ""}`}>
      <header className="flex items-center gap-2 border-b border-line px-4 py-2.5">
        <Logo className="mr-auto !text-[1.15rem]" />
        <button type="button" className={headBtn} aria-pressed={sun} onClick={() => { setSun(!sun); write(pref("soleil"), !sun); }}>Plein soleil</button>
        <button type="button" className={headBtn} onClick={logout}>Quitter</button>
        <Link href="/compte" aria-label="Mon compte" className="grid min-h-11 min-w-11 place-items-center rounded-full"><Avatar photo={user.photo} /></Link>
      </header>
      <div className="flex flex-col gap-2.5 px-4 py-3">
        <button type="button" onClick={locate} className="min-h-[52px] rounded-xl bg-dark px-5 font-bold text-white">Autour de moi</button>
        <form role="search" onSubmit={search} className="flex gap-2">
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Ville ou adresse" aria-label="Ville ou adresse" className="min-h-12 min-w-0 flex-1 rounded-xl border-2 border-line px-3.5 text-base" />
          <button type="submit" className="min-w-14 rounded-xl bg-dark font-bold text-white">OK</button>
        </form>
        <p role="status" className="text-sm text-muted">{geo || (place ? `Position : ${place.label}` : "Position non définie")}</p>
        <div role="group" aria-label="Carburant" className="flex gap-1.5 overflow-x-auto p-0.5">
          {FUELS.map((f) => <button key={f} type="button" className={chip} aria-pressed={f === fuel} onClick={() => { setFuel(f); setSelected(null); write(pref("fuel"), f); }}>{f}</button>)}
        </div>
        <div role="group" aria-label="Distance maximale" className="flex gap-1.5 overflow-x-auto p-0.5">
          {[3, 5, 10, 25].map((r) => <button key={r} type="button" className={chip} aria-pressed={r === radius} onClick={() => { setRadius(r); write(pref("radius"), r); }}>{r} km</button>)}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button type="button" className={chip} aria-pressed={view === "liste"} onClick={() => setView("liste")}>Stations</button>
          <button type="button" className={chip} aria-pressed={view === "carte"} onClick={() => setView("carte")}>Carte</button>
        </div>
      </div>
      {view === "liste" ? (
        <div className="px-4">
          <StationList {...{ status, stations, place, fuel, radius, selected, select }} />
          {loadedAt && (
            <p className="mt-5 text-xs text-muted">Source : data.economie.gouv.fr, chargé le {dateTime(loadedAt)}.{" "}
              <button type="button" className="min-h-11 font-bold underline" onClick={() => load(true)}>Actualiser</button>
            </p>
          )}
        </div>
      ) : (
        <div className="px-4">
          <p className="mb-2 text-xs text-muted">{stations.length.toLocaleString("fr-FR")} stations · vert : prix de moins de 24 h · orange : prix ancien ou station fermée · noir : rupture · gris : inconnu</p>
          <StationMap stations={stations} fuel={fuel} place={place} onSelect={select} />
        </div>
      )}
    </div>
  );
}

function StationList({ status, stations, place, fuel, radius, selected, select }: {
  status: string; stations: Station[]; place: Place | null; fuel: Fuel; radius: number; selected: Station["id"] | null; select: (id: Station["id"]) => void;
}) {
  const msg = "mx-4 my-6 text-center text-muted";
  if (status === "error" && !stations.length) return (
    <div className={msg}><p className="mb-3">Impossible de charger les prix.</p>
      <button type="button" onClick={() => load(true)} className="min-h-[52px] rounded-xl bg-dark px-5 font-bold text-white">Réessayer</button></div>
  );
  if (!stations.length) return <p role="status" className={msg}>Chargement des prix…</p>;
  if (!place) return <p className={msg}>Activez votre position ou saisissez une ville pour voir la station la moins chère.</p>;
  const now = Date.now();
  const near = stations.map((s) => ({ ...s, km: distanceKm(place, s) })).filter((s) => s.km <= radius || s.id === selected);
  const good = near.filter((s) => recommendable(s, fuel, now)).sort((a, b) => a.prices[fuel]!.price - b.prices[fuel]!.price || a.km - b.km);
  const med = median(good.map((s) => s.prices[fuel]!.price));
  const chosen = near.find((s) => s.id === selected) || good[0];
  const rank = (s: Station) => (recommendable(s, fuel, now) ? 0 : s.prices[fuel] ? 1 : 2);
  const rest = near.filter((s) => s !== chosen).sort((a, b) => rank(a) - rank(b) || (a.prices[fuel]?.price ?? 9) - (b.prices[fuel]?.price ?? 9));
  return (
    <>
      {chosen ? <StationCard station={chosen} fuel={fuel} median={med} title={chosen === good[0] ? "La moins chère autour de vous" : "Station sélectionnée"} />
        : <p className={msg}>Aucune station ouverte avec un prix {fuel} de moins de 24 h dans {radius} km. Élargissez la distance.</p>}
      {rest.length > 0 && <h2 className="mb-2 mt-6 font-bold">Autres stations ({rest.length})</h2>}
      <ul className="flex flex-col gap-2">
        {rest.slice(0, 60).map((s) => {
          const p = s.prices[fuel], [kind, txt] = availability(s, fuel);
          return (
            <li key={s.id}>
              <button type="button" onClick={() => select(s.id)} className="flex min-h-16 w-full items-center gap-3 rounded-[14px] border-2 border-line bg-surface px-3 py-2.5 text-left">
                <span className="basis-[6.6rem] text-[1.05rem] font-extrabold tabular-nums">{p ? perL(p.price) : "—"}</span>
                <span className="flex min-w-0 flex-1 flex-col text-[0.78rem]">
                  <strong className="text-[0.9rem]">{n1(s.km)} km · {s.city}</strong>
                  <span>{s.address}</span><span className={stateColor[kind]}>{txt}</span><span className={stateColor[s.open.state]}>{s.open.label}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}
