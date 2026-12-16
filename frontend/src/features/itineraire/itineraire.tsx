"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Avatar, Logo } from "@/components/avatar";
import { Button, buttonClass } from "@/components/ui";
import { api, type Me, type Trajet } from "@/lib/api";
import { geocode, type Place } from "@/lib/geocode";
import { SessionGate } from "@/lib/session";
import { Champ, type Saisie } from "./champ";
import { Fleche } from "./fleche";
import { distanceLisible, dureeLisible, heureArrivee } from "./guidage";
import { Navigation } from "./navigation";

const Carte = dynamic(() => import("./carte"), { ssr: false, loading: () => <p className="p-4 text-sm text-muted">Chargement de la carte…</p> });

export function Itineraire() {
  return <SessionGate>{(user) => <View user={user} />}</SessionGate>;
}

type Mode = "rapide" | "court";
type Etat = { etape: "vide" } | { etape: "calcul" } | { etape: "echec"; message: string } | { etape: "pret"; trajets: Trajet[]; source: "tomtom" | "ign"; lieux: Place[] };
const NONE: never[] = [];
let suivant = 2;
const icone = "grid size-11 shrink-0 place-items-center rounded-xl border border-line bg-surface text-lg font-bold disabled:opacity-40";
const TYPES = { bouchon: "Bouchon", travaux: "Travaux", fermeture: "Route fermée", incident: "Incident" };

function View({ user }: { user: Me }) {
  const [champs, setChamps] = useState<Saisie[]>([{ id: 0, texte: "", lieu: null }, { id: 1, texte: "", lieu: null }]);
  const [mode, setMode] = useState<Mode>("rapide");
  const [etat, setEtat] = useState<Etat>({ etape: "vide" });
  const [choisi, setChoisi] = useState(0);
  const [message, setMessage] = useState("");
  const [navigation, setNavigation] = useState(false);
  const demande = useRef(0);
  const dejaCalcule = useRef(false);

  const lieux = useMemo(() => champs.map((c) => c.lieu), [champs]);
  const cle = JSON.stringify([lieux, mode]);
  const complet = lieux.every(Boolean);

  const calculer = useCallback(async (points: Place[], m: Mode) => {
    const n = ++demande.current;
    dejaCalcule.current = true;
    setEtat({ etape: "calcul" }); setMessage("");
    try {
      const r = await api.itineraires(points, m);
      if (n !== demande.current) return;
      setChoisi(0);
      setEtat(r.itineraires.length ? { etape: "pret", trajets: r.itineraires, source: r.source, lieux: points } : { etape: "echec", message: "Aucun itinéraire en voiture entre ces points." });
    } catch (e) {
      if (n === demande.current) setEtat({ etape: "echec", message: (e as Error).message });
    }
  }, []);

  // Après un premier calcul, toute modification (lieu, étape, inversion, type de trajet) recalcule seule.
  useEffect(() => {
    demande.current++;
    if (dejaCalcule.current && complet) void calculer(lieux as Place[], mode);
    else setEtat({ etape: "vide" });
  }, [cle]); // eslint-disable-line

  async function valider(e: React.FormEvent) {
    e.preventDefault();
    setMessage("");
    // Un texte tapé sans choisir de suggestion est recherché tel quel.
    const resolus: Saisie[] = [];
    for (const [i, c] of champs.entries()) {
      if (c.lieu) { resolus.push(c); continue; }
      const nom = i === 0 ? "l’adresse de départ" : i === champs.length - 1 ? "la destination" : `l’étape ${i}`;
      if (!c.texte.trim()) return setMessage(`Indiquez ${nom}.`);
      try {
        setMessage("Recherche des adresses…");
        const lieu = await geocode(c.texte);
        if (!lieu) return setMessage(`Aucun lieu trouvé pour « ${c.texte} ».`);
        resolus.push({ ...c, texte: lieu.label, lieu });
      } catch (err) { return setMessage((err as Error).message); }
    }
    dejaCalcule.current = true;
    if (resolus.every((c, i) => c === champs[i])) void calculer(resolus.map((c) => c.lieu!), mode);
    else setChamps(resolus);
  }

  const changer = (s: Saisie) => setChamps((old) => old.map((c) => (c.id === s.id ? s : c)));
  function maPosition() {
    if (!navigator.geolocation) return setMessage("Localisation indisponible : saisissez une adresse de départ.");
    setMessage("Localisation en cours…");
    navigator.geolocation.getCurrentPosition(
      (p) => { setMessage(""); setChamps((old) => [{ ...old[0], texte: "Ma position", lieu: { lat: p.coords.latitude, lng: p.coords.longitude, label: "Ma position" } }, ...old.slice(1)]); },
      (e) => setMessage(e.code === e.PERMISSION_DENIED ? "La localisation est refusée. Autorisez-la dans votre navigateur, ou saisissez une adresse de départ." : "Position introuvable pour le moment. Saisissez une adresse de départ."),
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 });
  }

  const pret = etat.etape === "pret" ? etat : null;
  const trajet = pret?.trajets[choisi];
  if (navigation && pret && trajet) return <Navigation depart={pret.lieux} initial={trajet} mode={mode} onQuitter={() => setNavigation(false)} />;

  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh">
      <header className="flex items-center gap-3 border-b border-line bg-surface px-4 py-2.5">
        <Logo className="mr-auto" />
        <Link className={`${buttonClass()} min-h-11`} href={`/${user.space}`}>Retour</Link>
        <Link href="/compte" aria-label="Mon compte" className="grid min-h-11 min-w-11 place-items-center rounded-full"><Avatar photo={user.photo} /></Link>
      </header>
      <div className="flex flex-1 flex-col lg:grid lg:min-h-0 lg:grid-cols-[400px_1fr]">
        <aside className="relative z-10 order-2 -mt-4 flex min-w-0 flex-col gap-4 rounded-t-3xl bg-surface p-4 shadow-[0_-4px_16px_rgb(0_0_0/0.08)] lg:order-1 lg:mt-0 lg:overflow-y-auto lg:rounded-none lg:border-r lg:border-line lg:shadow-none">
          <h1 className="text-xl font-extrabold tracking-tight">Itinéraire</h1>
          <form onSubmit={valider} className="flex flex-col gap-2">
            {champs.map((c, i) => {
              const premier = i === 0, dernier = i === champs.length - 1;
              return (
                <div key={c.id} className="flex items-center gap-2">
                  <span aria-hidden="true" className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-extrabold text-white ${premier ? "bg-[#067647]" : dernier ? "bg-accent" : "bg-dark"}`}>{premier ? "A" : dernier ? "B" : i}</span>
                  <Champ valeur={c} onChange={changer} label={premier ? "Adresse de départ" : dernier ? "Destination" : `Étape ${i}`} placeholder={premier ? "Adresse de départ" : dernier ? "Destination" : `Étape ${i}`} />
                  {premier ? <button type="button" className={icone} onClick={maPosition} aria-label="Utiliser ma position actuelle" title="Utiliser ma position actuelle">
                    <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="6" /><circle cx="12" cy="12" r="1.5" fill="currentColor" /><path d="M12 2v4M12 18v4M2 12h4M18 12h4" /></svg>
                  </button>
                  : dernier ? <button type="button" className={icone} onClick={() => setChamps([...champs].reverse())} aria-label="Inverser départ et destination" title="Inverser départ et destination">⇅</button>
                  : <button type="button" className={icone} onClick={() => setChamps(champs.filter((x) => x.id !== c.id))} aria-label={`Supprimer l’étape ${i}`} title="Supprimer l’étape">×</button>}
                </div>
              );
            })}
            <button type="button" className="min-h-11 self-start px-1 text-sm font-bold text-accent disabled:opacity-40" disabled={champs.length >= 10}
              onClick={() => setChamps([...champs.slice(0, -1), { id: suivant++, texte: "", lieu: null }, champs.at(-1)!])}>+ Ajouter une étape</button>
            <div role="group" aria-label="Type de trajet" className="grid grid-cols-2 gap-1 rounded-xl bg-bg p-1">
              {([["rapide", "Le plus rapide"], ["court", "Le plus court"]] as const).map(([v, l]) => (
                <button key={v} type="button" aria-pressed={mode === v} onClick={() => setMode(v)} className="min-h-11 rounded-lg text-sm font-bold text-muted aria-pressed:bg-surface aria-pressed:text-ink aria-pressed:shadow-sm">{l}</button>
              ))}
            </div>
            <Button type="submit" variant="primary" className="min-h-12 !rounded-xl !text-sm" disabled={etat.etape === "calcul"}>{etat.etape === "calcul" ? "Calcul en cours…" : "Calculer mon itinéraire"}</Button>
            {message && <p role="status" className="text-sm text-muted">{message}</p>}
          </form>

          {etat.etape === "calcul" && <div aria-hidden="true" className="flex animate-pulse flex-col gap-2"><div className="h-20 rounded-2xl bg-bg" /><div className="h-20 rounded-2xl bg-bg" /></div>}
          {etat.etape === "echec" && <div role="alert" className="rounded-xl bg-warn-bg px-3 py-2.5 text-sm text-[#7A2E0E]">{etat.message}{" "}
            {complet && <button type="button" className="font-bold underline" onClick={() => calculer(lieux as Place[], mode)}>Réessayer</button>}</div>}

          {pret && trajet && <>
            <section aria-label="Propositions d’itinéraires" className="flex flex-col gap-2">
              {pret.trajets.map((t, i) => {
                const retard = Math.round((t.trafic?.retardSecondes ?? 0) / 60);
                return (
                  <button key={i} type="button" aria-pressed={i === choisi} onClick={() => setChoisi(i)} className="rounded-2xl border-2 border-line p-3 text-left aria-pressed:border-accent aria-pressed:bg-accent-soft">
                    <span className="flex items-baseline gap-2"><strong className="text-2xl font-extrabold tabular-nums">{dureeLisible(t.secondes)}</strong><span className="font-bold">{distanceLisible(t.km * 1000)}</span>
                      <span className="ml-auto text-xs font-bold text-muted">{i === 0 ? (mode === "rapide" ? "Le plus rapide" : "Le plus court") : `Alternative ${i}`}</span></span>
                    <span className="mt-1 block text-xs text-muted">Arrivée vers {heureArrivee(t.secondes)}
                      {t.trafic && <> · <span className={`font-bold ${retard >= 5 ? "text-warn" : "text-ok"}`}>{retard >= 1 ? `+${retard} min de circulation` : "Circulation fluide"}</span></>}</span>
                  </button>
                );
              })}
            </section>
            <Button variant="primary" className="min-h-12 !rounded-xl !text-sm" onClick={() => setNavigation(true)}>Démarrer le guidage GPS</Button>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              {([["Distance totale", distanceLisible(trajet.km * 1000)], ["Temps estimé", dureeLisible(trajet.secondes)], ["Arrivée estimée", heureArrivee(trajet.secondes)],
                ["Type de parcours", mode === "rapide" ? "Le plus rapide" : "Le plus court"], ["Étapes intermédiaires", String(pret.lieux.length - 2)], ["Instructions", String(trajet.instructions.length)]] as const)
                .map(([k, v]) => <div key={k} className="rounded-xl bg-bg px-3 py-2"><dt className="text-xs text-muted">{k}</dt><dd className="font-bold">{v}</dd></div>)}
            </dl>
            <section aria-label="Circulation" className="text-sm">
              <h2 className="mb-1.5 font-extrabold">Circulation</h2>
              {!trajet.trafic ? <p className="text-muted">Les informations de circulation ne sont pas disponibles pour le moment.</p>
              : !trajet.trafic.ralentissements.length ? <p className="text-muted">Aucun ralentissement signalé sur ce trajet.</p>
              : <ul className="flex flex-col gap-1">{(Object.keys(TYPES) as (keyof typeof TYPES)[]).map((type) => {
                const liste = trajet.trafic!.ralentissements.filter((r) => r.type === type);
                if (!liste.length) return null;
                const min = Math.round(liste.reduce((n, r) => n + r.retardSecondes, 0) / 60);
                return <li key={type} className="flex justify-between gap-2 rounded-xl bg-warn-bg px-3 py-2 text-[#7A2E0E]"><strong>{TYPES[type]}{liste.length > 1 ? ` (${liste.length})` : ""}</strong>{min >= 1 && <span>+{min} min</span>}</li>;
              })}</ul>}
            </section>
            <details className="rounded-2xl border border-line p-3" open>
              <summary className="min-h-8 cursor-pointer text-sm font-extrabold">Instructions de navigation</summary>
              <ol className="mt-2 flex flex-col">
                {trajet.instructions.map((x, i) => (
                  <li key={i} className="flex items-center gap-3 border-t border-line py-2.5 text-sm first:border-t-0"><Fleche manoeuvre={x.manoeuvre} className="size-5 shrink-0" />{x.message}</li>
                ))}
              </ol>
            </details>
            <p className="text-xs text-muted">{pret.source === "tomtom" ? "Itinéraires et circulation : TomTom." : "Itinéraire : IGN Géoplateforme, sans circulation en temps réel."} Respectez toujours le code de la route et la signalisation.</p>
          </>}
        </aside>
        <div className="order-1 h-[46dvh] min-h-[260px] lg:order-2 lg:h-auto lg:min-h-0">
          <Carte lieux={lieux} trajets={pret?.trajets ?? NONE} choisi={choisi} onChoisir={setChoisi} gps={null} suivre={false} onDeplacement={() => {}} />
        </div>
      </div>
    </div>
  );
}
