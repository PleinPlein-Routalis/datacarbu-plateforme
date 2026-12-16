"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ouvrirNavigation } from "@/components/choix-navigation";
import { KmSlider } from "@/components/km-slider";
import { Avatar, Logo } from "@/components/avatar";
import { FUELS, distanceKm, median, recommendable, type Fuel, type Station } from "@/lib/calc";
import { dateTime, n1, perL } from "@/lib/format";
import { geocode, type Place } from "@/lib/geocode";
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

function DriverSpace({ user }: { user: Me }) {
  // Préférences propres à chaque compte.
  const pref = (name: string) => `conducteur.${name}:${user.id}`;
  const [fuel, setFuel] = useState<Fuel>(() => read(pref("fuel"), "Gazole"));
  const [radius, setRadius] = useState<number>(() => read(pref("radius"), 5));
  const [place, setPlace] = useState<Place | null>(null);
  const [geo, setGeo] = useState("");
  const [query, setQuery] = useState("");
  const [view, setView] = useState<"liste" | "carte">("liste");
  const [selected, setSelected] = useState<Station["id"] | null>(null);
  const { status, stations, loadedAt } = useStations();

  // Seule la dernière demande de lieu compte : une localisation qui répond en retard ne doit pas écraser la ville choisie.
  const demande = useRef(0);
  const locate = useCallback(() => {
    const n = ++demande.current;
    if (!navigator.geolocation) return setGeo("Localisation indisponible : saisissez une ville ou une adresse.");
    setGeo("Localisation en cours…");
    navigator.geolocation.getCurrentPosition(
      (p) => { if (n !== demande.current) return; setPlace({ lat: p.coords.latitude, lng: p.coords.longitude, label: "Ma position" }); setGeo(""); setSelected(null); },
      () => { if (n === demande.current) setGeo("Position non disponible : saisissez une ville ou une adresse."); },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
  }, []);
  useEffect(locate, [locate]);

  async function search(e: React.FormEvent) {
    e.preventDefault();
    if (!query.trim()) return;
    const n = ++demande.current;
    setGeo("Recherche de l’adresse…");
    try {
      const found = await geocode(query);
      if (n !== demande.current) return;
      if (!found) return setGeo(`Aucune adresse trouvée pour « ${query} ».`);
      setPlace(found);
      setGeo(""); setSelected(null);
    } catch (err) { if (n === demande.current) setGeo((err as Error).message); }
  }

  const visibles = useMemo(() => (place ? stations.filter((s) => distanceKm(place, s) <= radius) : stations), [stations, place, radius]);
  const changeRadius = useCallback((r: number) => { setRadius(r); setSelected(null); write(`conducteur.radius:${user.id}`, r); }, [user.id]);
  const itineraire = <Link className="flex min-h-[52px] items-center justify-center rounded-xl bg-accent px-5 font-bold text-white" href="/itineraire">Itinéraire</Link>;
  // Sur la carte avec un lieu choisi, elle remonte sous le curseur pour qu'on voie le cercle bouger.
  const carteEnTete = view === "carte" && !!place;
  const select = (id: Station["id"]) => {
    setSelected(id); setView("liste"); window.scrollTo(0, 0);
    const s = stations.find((x) => x.id === id);
    if (s) ouvrirNavigation({ lat: s.lat, lng: s.lng, label: `${s.address}, ${s.cp} ${s.city}` });
  };
  const chip = "min-h-11 whitespace-nowrap rounded-full border-2 border-line bg-surface px-3.5 font-bold aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white";
  const headBtn = "inline-flex min-h-11 items-center rounded-[10px] border border-line bg-surface px-3 text-[13px] font-bold aria-pressed:bg-black aria-pressed:text-white";

  return (
    <div className={`mx-auto min-h-dvh max-w-[560px] bg-surface pb-8 text-ink`}>
      <header className="flex items-center gap-2 border-b border-line px-4 py-2.5">
        <Logo className="mr-auto !text-[1.15rem]" />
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
          <Link className={`${chip} inline-flex shrink-0 items-center`} href="/recharge?autour">Électrique</Link>
          {FUELS.map((f) => <button key={f} type="button" className={chip} aria-pressed={f === fuel} onClick={() => { setFuel(f); setSelected(null); write(pref("fuel"), f); }}>{f}</button>)}
        </div>
        {place && <KmSlider value={radius} onChange={(r) => { changeRadius(r); setView("carte"); }} />}
        {!carteEnTete && itineraire}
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
        <div className="flex flex-col px-4">
          <p className={`text-xs text-muted ${carteEnTete ? "order-2 mt-2" : "mb-2"}`}>{visibles.length.toLocaleString("fr-FR")} stations{place ? ` dans ${radius} km` : ""} · vert : prix de moins de 24 h · orange : prix ancien ou station fermée · noir : rupture · gris : inconnu</p>
          <StationMap stations={visibles} fuel={fuel} place={place} radius={radius} onRadius={changeRadius} onSelect={select} />
          {carteEnTete && <div className="order-3 mt-3 flex flex-col">{itineraire}</div>}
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
