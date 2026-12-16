"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Avatar, Logo } from "@/components/avatar";
import { KmSlider } from "@/components/km-slider";
import { Button, buttonClass, inputClass } from "@/components/ui";
import { api, type Borne, type Classement, type Direct, type Itineraire, type Me } from "@/lib/api";
import { distanceKm, type Station } from "@/lib/calc";
import { dateTime, n1 } from "@/lib/format";
import { geocode, type Place } from "@/lib/geocode";
import { SessionGate } from "@/lib/session";
import { useStations } from "@/lib/stations";
import { disponibilite } from "./disponibilite";
import { exportCsv, exportPdf, tableItineraire, tableStations } from "./exports";

const RechargeMap = dynamic(() => import("./map"), { ssr: false, loading: () => <p className="p-4 text-sm text-muted">Chargement de la carte…</p> });

export function Recharge() {
  return <SessionGate>{(user) => <View user={user} />}</SessionGate>;
}

type Cible = Place & { id: string; kind: "borne" | "carburant" | "adresse" };
const NONE: never[] = [];
const duree = (min: number) => (min < 60 ? `${Math.max(1, Math.round(min))} min` : `${Math.floor(min / 60)} h ${String(Math.round(min % 60)).padStart(2, "0")}`);

function View({ user }: { user: Me }) {
  // Arrivée par la pastille « Électrique » : la carte seule, avec toutes les bornes, position ou pas.
  const [carteSeule, setCarteSeule] = useState(() => typeof window !== "undefined" && new URLSearchParams(location.search).has("autour"));
  const [depart, setDepart] = useState<Place | null>(null);
  const [departTexte, setDepartTexte] = useState("");
  const [destTexte, setDestTexte] = useState("");
  const [message, setMessage] = useState("");
  const [rayon, setRayon] = useState(10);
  const [data, setData] = useState<{ chargeLe: number; total: number; stations: Borne[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const [erreur, setErreur] = useState("");
  const [essai, setEssai] = useState(0);
  const [recherche, setRecherche] = useState("");
  const [connecteur, setConnecteur] = useState("");
  const [puissance, setPuissance] = useState(0);
  const [gratuit, setGratuit] = useState(false);
  const [cb, setCb] = useState(false);
  const [favSeuls, setFavSeuls] = useState(false);
  const [favoris, setFavoris] = useState<string[]>([]);
  const [montrerBornes, setMontrerBornes] = useState(true);
  const [montrerCarburants, setMontrerCarburants] = useState(false);
  const [carburants, setCarburants] = useState<Station[]>(NONE);
  const [cible, setCible] = useState<Cible | null>(null);
  const [popupOuverte, setPopupOuverte] = useState(false);
  // undefined : calcul en cours ; string : échec.
  const [calcul, setCalcul] = useState<Itineraire | string | undefined>(undefined);
  const [trace, setTrace] = useState(false);
  const [choix, setChoix] = useState<string[]>([]);
  const [classement, setClassement] = useState<Classement | "attente" | null>(null);
  const carte = useRef<HTMLDivElement>(null);
  // Disponibilités obtenues à la demande, pour les stations absentes de la base nationale.
  const [directs, setDirects] = useState<Record<string, Direct | null | "attente">>({});
  const stations = useMemo(() => (data?.stations ?? NONE).map((s: Borne) => {
    const d = directs[s.id];
    return !s.direct && d && d !== "attente" ? { ...s, direct: d } : s;
  }), [data, directs]);

  useEffect(() => { api.favoris().then(setFavoris, (e) => setErreur(e.message)); }, []);
  // Arrivée par la pastille « Électrique » : les bornes autour de soi, sans second geste.
  useEffect(() => { if (new URLSearchParams(location.search).has("autour")) localiser(); }, []); // eslint-disable-line

  // Autour d'un lieu, on charge une fois au rayon maximal : le curseur filtre ensuite sur place, en temps réel.
  const centre = carteSeule ? null : depart;
  useEffect(() => {
    if (!centre && !carteSeule) return;
    let stale = false;
    setLoading(true); setErreur("");
    api.bornes(centre, 200, favSeuls ? favoris : [])
      .then((d) => { if (!stale) setData(d); }, (e) => { if (!stale) { setData(null); setErreur(e.message); } })
      .finally(() => { if (!stale) setLoading(false); });
    return () => { stale = true; };
  }, [centre, carteSeule, favSeuls, favoris, essai]);

  const bornes = useMemo(() => {
    const q = recherche.trim().toLocaleLowerCase("fr");
    return stations.filter((s) =>
      (!depart || favSeuls || s.km <= rayon) &&
      (!q || `${s.nom} ${s.adresse} ${s.reseau}`.toLocaleLowerCase("fr").includes(q)) &&
      (!connecteur || s.connecteurs.includes(connecteur)) && (s.puissanceMax ?? 0) >= puissance &&
      (!gratuit || s.gratuit === true) && (!cb || s.cb === true) && (!favSeuls || favoris.includes(s.id)));
  }, [stations, depart, rayon, recherche, connecteur, puissance, gratuit, cb, favSeuls, favoris]);

  const poiBornes = montrerBornes ? bornes : NONE;
  const poiCarburants = useMemo(() => (montrerCarburants && depart
    ? carburants.filter((s) => distanceKm(depart, s) <= rayon).map((s) => ({ ...s, id: String(s.id) })) : NONE), [montrerCarburants, carburants, depart, rayon]);

  useEffect(() => {
    if (!depart || !cible) return;
    let stale = false;
    setCalcul(undefined);
    api.itineraire(depart, cible).then((r) => { if (!stale) setCalcul(r); }, (e) => { if (!stale) setCalcul(e.message as string); });
    return () => { stale = true; };
  }, [depart, cible]);

  const choisir = useCallback((c: Cible, itineraire = false) => {
    setCible((old) => (old?.id === c.id ? old : c));
    setTrace(itineraire); setPopupOuverte(!itineraire);
    carte.current?.scrollIntoView({ block: "nearest" });
  }, []);
  const cibleBorne = useCallback((s: Borne): Cible => ({ id: s.id, kind: "borne", lat: s.lat, lng: s.lng, label: `${s.nom}, ${s.adresse}` }), []);
  const onSelect = useCallback((kind: "borne" | "carburant", id: string) => {
    if (kind === "borne") { const s = bornes.find((x) => x.id === id); if (s) choisir(cibleBorne(s)); }
    else { const s = poiCarburants.find((x) => x.id === id); if (s) choisir({ id, kind, lat: s.lat, lng: s.lng, label: `${s.address}, ${s.cp} ${s.city}` }); }
  }, [bornes, poiCarburants, choisir, cibleBorne]);
  const onClose = useCallback(() => setPopupOuverte(false), []);

  // Seule la dernière demande de lieu compte : une localisation qui répond en retard ne doit pas écraser la ville choisie.
  const demande = useRef(0);
  function changerDepart(p: Place) {
    setData(null);
    setDepart(p); setCible(null); setTrace(false); setClassement(null); setChoix([]); setMessage("");
  }
  function localiser() {
    const n = ++demande.current;
    if (!navigator.geolocation) return setMessage("Localisation indisponible : saisissez une ville ou une adresse.");
    setMessage("Localisation en cours…");
    navigator.geolocation.getCurrentPosition(
      (p) => { if (n !== demande.current) return; changerDepart({ lat: p.coords.latitude, lng: p.coords.longitude, label: "Ma position" }); setDepartTexte(""); },
      () => { if (n === demande.current) setMessage("Position non disponible : saisissez une ville ou une adresse."); },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
  }
  async function valider(e: React.FormEvent) {
    e.preventDefault();
    const n = ++demande.current;
    setMessage("Recherche…");
    try {
      let from = depart;
      if (departTexte.trim()) {
        from = await geocode(departTexte);
        if (n !== demande.current) return;
        if (!from) return setMessage(`Aucun lieu trouvé pour « ${departTexte} ».`);
        if (from.label !== depart?.label) changerDepart(from);
      }
      if (!from) return setMessage("Indiquez un point de départ.");
      if (destTexte.trim()) {
        const to = await geocode(destTexte);
        if (!to) return setMessage(`Aucun lieu trouvé pour « ${destTexte} ».`);
        choisir({ ...to, kind: "adresse", id: `adresse:${to.lat},${to.lng}` }, true);
      }
      setMessage("");
    } catch (err) { setMessage((err as Error).message); }
  }

  async function basculerFavori(id: string) {
    try { setFavoris(await api.favori(id, !favoris.includes(id))); } catch (e) { setErreur((e as Error).message); }
  }
  async function comparer() {
    if (!depart) return;
    setClassement("attente"); setErreur("");
    try { setClassement(await api.classement(depart, choix.length ? choix : bornes.slice(0, 6).map((s) => s.id))); }
    catch (e) { setClassement(null); setErreur((e as Error).message); }
  }
  async function pdf(t: Parameters<typeof exportPdf>[0]) {
    try { await exportPdf(t); } catch { setErreur("Le PDF n’a pas pu être généré."); }
  }

  const route = typeof calcul === "object" ? calcul : null;
  const borneCible = cible?.kind === "borne" ? stations.find((s) => s.id === cible.id) : undefined;
  const aVerifier = popupOuverte && borneCible && !borneCible.direct ? borneCible.id : null;
  useEffect(() => {
    if (!aVerifier) return;
    setDirects((old) => ({ ...old, [aVerifier]: "attente" }));
    api.direct(aVerifier).then(({ direct }) => direct, () => null)
      .then((direct) => setDirects((old) => ({ ...old, [aVerifier]: direct })));
  }, [aVerifier]);
  const popup = popupOuverte && cible ? (
    <div className="flex flex-col gap-2 text-ink">
      <strong className="pr-4 text-[15px] leading-snug">{borneCible?.nom ?? (cible.kind === "carburant" ? "Station-service" : cible.label)}</strong>
      <span className="text-muted">{borneCible?.adresse ?? cible.label}</span>
      {depart && <div className="flex gap-2">
        <span className="rounded-lg bg-bg px-2 py-1 font-bold">{n1(distanceKm(depart, cible))} km</span>
        <span className="rounded-lg bg-bg px-2 py-1 font-bold">{route ? `${duree(route.minutes)} en voiture` : calcul === undefined ? "Calcul du trajet…" : "Trajet indisponible"}</span>
      </div>}
      {borneCible && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
          {([["Points de charge", String(borneCible.points)], ["Puissance max", borneCible.puissanceMax ? `${n1(borneCible.puissanceMax)} kW` : ""],
            ["Connecteurs", borneCible.connecteurs.join(", ")], ["Réseau", borneCible.reseau], ["Horaires", borneCible.horaires], ["Accès", borneCible.acces],
            ["Gratuit", borneCible.gratuit === null ? "" : borneCible.gratuit ? "Oui" : "Non"], ["Carte bancaire", borneCible.cb === null ? "" : borneCible.cb ? "Oui" : "Non"],
            ["PMR", borneCible.pmr], ["Implantation", borneCible.implantation], ["Mise à jour", borneCible.maj]] as const)
            .map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="font-semibold">{v || "Non renseigné"}</dd></div>)}
          <dt className="text-muted">Disponibilité</dt><dd className={`font-semibold ${borneCible.direct ? "" : "text-warn"}`}>{directs[borneCible.id] === "attente" && !borneCible.direct ? "Vérification en cours…" : disponibilite(borneCible)}</dd>
        </dl>
      )}
      {depart && <Button variant="primary" className="min-h-11" disabled={!route} onClick={() => { setTrace(true); setPopupOuverte(false); }}>Voir l’itinéraire</Button>}
      <Externe p={cible} />
      {borneCible && <Button className="min-h-11" onClick={() => basculerFavori(borneCible.id)}>{favoris.includes(borneCible.id) ? "★ Retirer des favoris" : "☆ Ajouter aux favoris"}</Button>}
    </div>
  ) : null;

  const panneau = !carteSeule || trace;
  const champ = `${inputClass} min-h-11 w-full text-base`;
  const coche = "flex min-h-11 items-center gap-2 text-sm font-semibold";
  return (
    <div className={`flex flex-col ${panneau ? "min-h-dvh lg:h-dvh" : "h-dvh"}`}>
      <header className="flex flex-wrap items-center gap-3 border-b border-line bg-surface px-4 py-2.5">
        <Logo className="mr-auto" />
        <Link className={`${buttonClass()} min-h-11`} href={`/${user.space}`}>Retour à mon espace</Link>
        <Link href="/compte" aria-label="Mon compte" className="grid min-h-11 min-w-11 place-items-center rounded-full"><Avatar photo={user.photo} /></Link>
      </header>
      <div className={`flex flex-1 flex-col ${panneau ? "lg:grid lg:min-h-0 lg:grid-cols-[400px_1fr]" : "min-h-0"}`}>
        {panneau && <aside className="order-2 flex min-w-0 flex-col gap-4 bg-surface p-4 lg:order-1 lg:overflow-y-auto lg:border-r lg:border-line">
          <h1 className="text-xl font-extrabold tracking-tight">Recharge électrique</h1>
          {depart && <KmSlider value={rayon} onChange={setRayon} />}
          <form onSubmit={valider} className="flex flex-col gap-2">
            <label className="text-xs font-bold">Départ
              <input className={champ} value={departTexte} onChange={(e) => setDepartTexte(e.target.value)} placeholder={depart?.label ?? "Ville ou adresse"} />
            </label>
            <label className="text-xs font-bold">Destination (facultative)
              <input className={champ} value={destTexte} onChange={(e) => setDestTexte(e.target.value)} placeholder="Ville, adresse ou lieu" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <Button type="submit" variant="primary" className="min-h-11">Rechercher</Button>
              <Button className="min-h-11" onClick={localiser}>Autour de moi</Button>
            </div>
            <p role="status" className="text-xs text-muted">{message || (depart ? `Départ : ${depart.label}` : "Votre position n’est demandée que si vous touchez « Autour de moi » ou « Électrique ».")}{" "}
              <Link className="underline" href="/confidentialite">Confidentialité</Link></p>
          </form>

          {trace && route && depart && cible && (
            <section aria-label="Itinéraire" className="flex flex-col gap-2 rounded-2xl border-2 border-accent p-3">
              <div className="flex items-baseline gap-3"><strong className="text-2xl font-extrabold">{duree(route.minutes)}</strong><span className="font-bold">{n1(route.km)} km par la route</span></div>
              <p className="text-sm text-muted">{depart.label} → {cible.label}</p>
              {route.minutesTrafic === null
                ? <p className="text-xs text-muted">Durée calculée par l’IGN, sans trafic en temps réel.</p>
                : <p className="text-xs"><strong>{duree(route.minutesTrafic)} avec le trafic en ce moment</strong> <span className="text-muted">(TomTom). Tracé et durée de base : IGN.</span></p>}
              <Externe p={cible} />
              <div className="grid grid-cols-3 gap-2">
                <Button className="min-h-11" onClick={() => exportCsv(tableItineraire(depart, cible, route))}>CSV</Button>
                <Button className="min-h-11" onClick={() => pdf(tableItineraire(depart, cible, route))}>PDF</Button>
                <Button className="min-h-11" onClick={() => { setTrace(false); setCible(null); setDestTexte(""); }}>Fermer</Button>
              </div>
            </section>
          )}
          {trace && !route && <p role="status" className="text-sm text-muted">{typeof calcul === "string" ? calcul : "Calcul de l’itinéraire…"}</p>}
          {erreur && <div role="alert" className="rounded-lg bg-warn-bg px-3 py-2 text-sm text-[#7A2E0E]">{erreur}{" "}
            {depart && !data && <button type="button" className="font-bold underline" onClick={() => setEssai(essai + 1)}>Réessayer</button>}</div>}

          <details className="rounded-2xl border border-line p-3">
            <summary className="min-h-8 cursor-pointer text-sm font-bold">Filtres et calques</summary>
            <div className="mt-2 flex flex-col gap-2">
              <label className="text-xs font-bold">Connecteur
                <select className={champ} value={connecteur} onChange={(e) => setConnecteur(e.target.value)}>
                  <option value="">Tous</option>
                  {["Type 2", "Combo CCS", "CHAdeMO", "Prise E/F", "Autre"].map((c) => <option key={c}>{c}</option>)}
                </select></label>
              <label className="text-xs font-bold">Puissance minimale
                <select className={champ} value={puissance} onChange={(e) => setPuissance(Number(e.target.value))}>
                  {[0, 22, 50, 150].map((p) => <option key={p} value={p}>{p ? `${p} kW et plus` : "Toutes"}</option>)}
                </select></label>
              <label className={coche}><input type="checkbox" checked={gratuit} onChange={(e) => setGratuit(e.target.checked)} />Recharge gratuite</label>
              <label className={coche}><input type="checkbox" checked={cb} onChange={(e) => setCb(e.target.checked)} />Paiement par carte bancaire</label>
              <label className={coche}><input type="checkbox" checked={favSeuls} onChange={(e) => setFavSeuls(e.target.checked)} />Mes favoris uniquement</label>
              <hr className="border-line" />
              <label className={coche}><input type="checkbox" checked={montrerBornes} onChange={(e) => setMontrerBornes(e.target.checked)} />Bornes de recharge <span className="size-3 rounded-full bg-[#067647]" aria-hidden="true" /></label>
              <label className={coche}><input type="checkbox" checked={montrerCarburants} onChange={(e) => setMontrerCarburants(e.target.checked)} />Stations-service <span className="size-3 rounded-full bg-[#B54708]" aria-hidden="true" /></label>
              {montrerCarburants && <Carburants onLoad={setCarburants} />}
            </div>
          </details>

          {!depart ? <p className="text-sm text-muted">Indiquez une ville, une adresse ou utilisez votre position pour voir les bornes à proximité.</p>
          : loading && !data ? <p role="status" className="text-sm text-muted">Chargement des bornes…</p>
          : data && <>
            <label className="text-xs font-bold">Chercher une station
              <input type="search" className={champ} value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Nom, rue, réseau…" /></label>
            <div className="flex flex-wrap items-center gap-2">
              <strong className="mr-auto text-sm">{bornes.length} station{bornes.length > 1 ? "s" : ""}</strong>
              <Button className="min-h-11" disabled={!bornes.length} onClick={() => exportCsv(tableStations(bornes, depart.label))}>Exporter en CSV</Button>
              <Button className="min-h-11" disabled={!bornes.length} onClick={() => pdf(tableStations(bornes, depart.label))}>Exporter en PDF</Button>
            </div>
            <Button className="min-h-11" disabled={classement === "attente" || (!choix.length && !bornes.length)} onClick={comparer}>
              {classement === "attente" ? "Calcul des trajets…" : choix.length ? `Comparer les ${choix.length} stations cochées` : "Recommander parmi les plus proches"}
            </Button>
            {classement && classement !== "attente" && (
              <section aria-label="Stations recommandées" className="flex flex-col gap-2 rounded-2xl bg-bg p-3">
                <div className="flex items-center gap-2"><h2 className="mr-auto text-sm font-extrabold">Stations recommandées</h2>
                  <button type="button" className="min-h-11 text-xs font-bold underline" onClick={() => setClassement(null)}>Fermer</button></div>
                <p className="text-xs text-muted">{classement.trafic.source === "tomtom" ? "Durées calculées avec le trafic en temps réel (TomTom)." : <>Trafic probable : <strong>{classement.trafic.niveau}</strong>. C’est une estimation d’après le jour et l’heure, pas une mesure.</>} Le risque d’attente est estimé d’après le dernier relevé de disponibilité ou, à défaut, le nombre de points de charge.</p>
                {classement.sansItineraire > 0 && <p className="text-xs text-warn">{classement.sansItineraire} station(s) non classée(s) : itinéraire indisponible.</p>}
                {!classement.classement.length && <p className="text-sm text-muted">Aucun itinéraire n’a pu être calculé. Réessayez.</p>}
                <ol className="flex flex-col gap-2">
                  {classement.classement.map((c, i) => (
                    <li key={c.station.id} className="rounded-xl border border-line bg-surface p-3 text-sm">
                      <strong>{i + 1}. {c.station.nom}</strong>
                      <dl className="my-1.5 grid grid-cols-2 gap-x-2 gap-y-1 text-xs">
                        <dt className="text-muted">Distance</dt><dd className="font-bold">{n1(c.km)} km</dd>
                        <dt className="text-muted">Trajet sans trafic</dt><dd className="font-bold">{duree(c.minutes)}</dd>
                        <dt className="text-muted">{classement.trafic.source === "tomtom" ? "Trajet avec trafic" : "Trajet estimé maintenant"}</dt><dd className="font-bold">≈ {duree(c.minutesAvecTrafic)}</dd>
                        <dt className="text-muted">Disponibilité</dt><dd className="font-bold">{disponibilite(c.station)}</dd>
                        <dt className="text-muted">Risque d’attente (estimé)</dt><dd className="font-bold">{c.attente}</dd>
                      </dl>
                      <p className="text-xs text-muted">{c.explication}</p>
                      <Button className="mt-2 min-h-11 w-full" onClick={() => choisir(cibleBorne(c.station), true)}>Voir l’itinéraire</Button>
                    </li>
                  ))}
                </ol>
              </section>
            )}
            {!bornes.length && <p className="text-sm text-muted">Aucune station IZIVIA ne correspond. Élargissez le rayon ou retirez un filtre.</p>}
            <ul className="flex flex-col gap-2">
              {bornes.slice(0, 80).map((s) => (
                <li key={s.id} className="flex items-stretch rounded-[14px] border-2 border-line">
                  <label className="grid w-11 shrink-0 place-items-center">
                    <span className="sr-only">Comparer {s.nom}</span>
                    <input type="checkbox" className="size-5" checked={choix.includes(s.id)} disabled={choix.length >= 6 && !choix.includes(s.id)}
                      onChange={(e) => setChoix(e.target.checked ? [...choix, s.id] : choix.filter((x) => x !== s.id))} />
                  </label>
                  <button type="button" onClick={() => choisir(cibleBorne(s))} className="flex min-h-16 min-w-0 flex-1 items-center gap-3 py-2 text-left">
                    <span className="flex min-w-0 flex-1 flex-col text-xs">
                      <strong className="text-sm">{s.nom}</strong>
                      <span className="text-muted">{s.adresse}</span>
                      <span>{s.points} point{s.points > 1 ? "s" : ""}{s.puissanceMax ? ` · ${n1(s.puissanceMax)} kW` : ""}{s.connecteurs.length ? ` · ${s.connecteurs.join(", ")}` : ""}</span>
                      {s.direct && <span className={`font-bold ${s.direct.libres ? "text-[#067647]" : "text-warn"}`}>{s.direct.libres ? `${s.direct.libres} libre${s.direct.libres > 1 ? "s" : ""}` : "Aucun point libre"} au dernier relevé</span>}
                    </span>
                    <span className="shrink-0 rounded-full bg-bg px-2.5 py-1 text-xs font-extrabold tabular-nums">à {n1(s.km)} km</span>
                  </button>
                  <button type="button" className="min-w-11 text-xl" aria-pressed={favoris.includes(s.id)} aria-label={`Favori : ${s.nom}`} onClick={() => basculerFavori(s.id)}>{favoris.includes(s.id) ? "★" : "☆"}</button>
                </li>
              ))}
            </ul>
            {bornes.length > 80 && <p className="text-xs text-muted">Les 80 plus proches sont listées, toutes sont sur la carte et dans les exports.</p>}
            <p className="text-xs text-muted">Source : IZIVIA via data.gouv.fr (données IRVE), relevé du {dateTime(data.chargeLe)}. Distances à vol d’oiseau.</p>
          </>}
        </aside>}
        <div ref={carte} className={`relative order-1 ${panneau ? "h-[55dvh] min-h-[320px] border-b border-line lg:order-2 lg:h-auto lg:min-h-0 lg:border-b-0" : "min-h-0 flex-1"}`}>
          {!panneau && <div className="absolute inset-x-3 top-3 z-10 flex flex-col items-center gap-2">
            <Button className="min-h-11 shadow" onClick={() => setCarteSeule(false)}>Recherche et filtres</Button>
            {erreur ? <p role="alert" className="rounded-lg bg-warn-bg px-3 py-2 text-sm text-[#7A2E0E]">{erreur}</p>
            : loading && !data && <p role="status" className="rounded-lg bg-surface px-3 py-2 text-sm text-muted shadow">Chargement des bornes…</p>}
          </div>}
          <RechargeMap rayon={rayon} onRayon={setRayon} cercle={!carteSeule} bornes={poiBornes} carburants={poiCarburants} depart={depart} cible={cible} trajet={trace ? route : null} popup={popup} onSelect={onSelect} onClose={onClose} />
        </div>
      </div>
    </div>
  );
}

/** Ne monte le chargement des prix (un gros fichier) que si le calque est activé. */
function Carburants({ onLoad }: { onLoad: (s: Station[]) => void }) {
  const { status, stations } = useStations();
  useEffect(() => { onLoad(stations); }, [stations, onLoad]);
  if (status === "error") return <p role="alert" className="text-xs text-warn">Impossible de charger les stations-service.</p>;
  return status === "ready" ? null : <p role="status" className="text-xs text-muted">Chargement des stations-service…</p>;
}

function Externe({ p }: { p: { lat: number; lng: number } }) {
  const cls = `${buttonClass()} min-h-11 justify-center !text-ink`;
  return (
    <div className="grid grid-cols-2 gap-2">
      <a className={cls} target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`}>Google Maps</a>
      <a className={cls} target="_blank" rel="noreferrer" href={`https://maps.apple.com/?daddr=${p.lat},${p.lng}`}>Apple Plans</a>
    </div>
  );
}
