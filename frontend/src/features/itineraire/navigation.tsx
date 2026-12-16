"use client";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui";
import { api, type Trajet } from "@/lib/api";
import type { Place } from "@/lib/geocode";
import type { Gps } from "./carte";
import { Fleche } from "./fleche";
import { cumuls, distanceLisible, dureeLisible, heureArrivee, horsItineraire, prochaine, projeter } from "./guidage";

const Carte = dynamic(() => import("./carte"), { ssr: false });

/** Guidage en temps réel, à partir de la position fournie par l'appareil. */
export function Navigation({ depart, initial, mode, onQuitter }: {
  depart: Place[]; initial: Trajet; mode: "rapide" | "court"; onQuitter: () => void;
}) {
  // `restants` : étapes intermédiaires puis destination, alignées sur `trajet`.
  const [{ trajet, restants }, setPlan] = useState({ trajet: initial, restants: depart.slice(1) });
  const [gps, setGps] = useState<Gps | null>(null);
  const [erreur, setErreur] = useState("");
  const [message, setMessage] = useState("");
  const [suivre, setSuivre] = useState(true);
  const [parcouru, setParcouru] = useState(0);
  const [arrive, setArrive] = useState(false);
  const cum = useMemo(() => cumuls(trajet.trace), [trajet]);
  const suivi = useRef({ parcouru: 0, ecarts: 0, occupe: false, dernier: 0 });

  useEffect(() => {
    if (!navigator.geolocation) { setErreur("Cet appareil ne donne pas sa position."); return; }
    const id = navigator.geolocation.watchPosition(
      (p) => { setErreur(""); setGps({ lat: p.coords.latitude, lng: p.coords.longitude, precision: p.coords.accuracy }); },
      (e) => setErreur(e.code === e.PERMISSION_DENIED ? "La localisation est refusée. Autorisez-la dans votre navigateur pour être guidé." : "Signal GPS perdu. Recherche en cours…"),
      { enableHighAccuracy: true, maximumAge: 2000, timeout: 20_000 });
    return () => navigator.geolocation.clearWatch(id);
  }, []);

  // Garde l'écran allumé pendant le trajet, quand le navigateur le permet.
  useEffect(() => {
    let verrou: WakeLockSentinel | null = null, fini = false;
    const prendre = () => { if (document.visibilityState === "visible") navigator.wakeLock?.request("screen").then((v) => { if (fini) v.release(); else verrou = v; }, () => {}); };
    prendre();
    document.addEventListener("visibilitychange", prendre);
    return () => { fini = true; document.removeEventListener("visibilitychange", prendre); verrou?.release(); };
  }, []);

  useEffect(() => {
    if (!gps || arrive) return;
    const s = suivi.current, p = projeter(trajet.trace, cum, [gps.lat, gps.lng], s.parcouru);
    if (!horsItineraire(p.ecart, gps.precision)) {
      if (p.ecart > Math.max(50, gps.precision * 1.5)) return; // position trop imprécise pour conclure
      s.ecarts = 0; s.parcouru = p.parcouru; setParcouru(p.parcouru);
      if (cum.at(-1)! - p.parcouru < 30) setArrive(true);
      return;
    }
    if (++s.ecarts < 3 || s.occupe || Date.now() - s.dernier < 15_000) return;
    s.occupe = true; s.dernier = Date.now();
    setMessage("Recalcul de l’itinéraire…");
    const passees = trajet.jalons.filter((i) => cum[Math.min(i, cum.length - 1)] <= s.parcouru + 30).length;
    const suite = restants.slice(passees);
    api.itineraires([gps, ...suite], mode).then((r) => {
      Object.assign(s, { parcouru: 0, ecarts: 0, occupe: false });
      setParcouru(0); setMessage(""); setPlan({ trajet: r.itineraires[0], restants: suite });
    }, (e: Error) => { s.occupe = false; setMessage(`Recalcul impossible : ${e.message}`); });
  }, [gps, trajet, cum, restants, mode, arrive]);

  const total = cum.at(-1) || 1, reste = Math.max(0, total - parcouru), secondes = trajet.secondes * (reste / total);
  const suivante = prochaine(trajet.instructions, cum, parcouru);
  const info = erreur || message || (!gps ? "Recherche de votre position…" : "");

  return (
    <div className="relative h-dvh overflow-hidden">
      <Carte lieux={[null, ...restants]} trajets={useMemo(() => [trajet], [trajet])} choisi={0} onChoisir={() => {}} gps={gps} suivre={suivre} onDeplacement={() => setSuivre(false)} />
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-col gap-2 p-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div aria-live="polite" className="pointer-events-auto mx-auto flex w-full max-w-[520px] items-center gap-4 rounded-2xl bg-dark p-4 text-white shadow-lg">
          {arrive ? <><Fleche manoeuvre="arrivee" className="size-12 shrink-0" /><strong className="text-xl">Vous êtes arrivé</strong></>
          : suivante ? <>
            <Fleche manoeuvre={suivante.instruction.manoeuvre} className="size-12 shrink-0" />
            <span className="min-w-0"><strong className="block text-3xl font-extrabold tabular-nums leading-none">{distanceLisible(suivante.dans)}</strong><span className="mt-1 block text-sm font-semibold">{suivante.instruction.message}</span></span>
          </> : <strong>Suivez l’itinéraire</strong>}
        </div>
        {info && <p role={erreur ? "alert" : "status"} className={`pointer-events-auto mx-auto w-full max-w-[520px] rounded-xl px-3 py-2 text-sm font-semibold shadow ${erreur ? "bg-warn-bg text-[#7A2E0E]" : "bg-surface"}`}>{info}</p>}
      </div>
      <div className="absolute inset-x-0 bottom-0 z-10 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {!suivre && <Button className="mx-auto mb-2 !flex min-h-11 shadow" onClick={() => setSuivre(true)}>Recentrer</Button>}
        <div className="mx-auto flex max-w-[520px] items-center gap-3 rounded-2xl bg-surface p-3 shadow-lg">
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline gap-2"><strong className="text-2xl font-extrabold tabular-nums">{arrive ? "0 min" : dureeLisible(secondes)}</strong><span className="text-sm font-semibold text-muted">{distanceLisible(arrive ? 0 : reste)}</span></div>
            <p className="text-xs text-muted">{arrive ? "Trajet terminé" : <>Arrivée vers <strong className="text-ink">{heureArrivee(secondes)}</strong></>}</p>
            <progress className="mt-1.5 block h-1.5 w-full appearance-none overflow-hidden rounded-full bg-line [&::-moz-progress-bar]:bg-accent [&::-webkit-progress-bar]:bg-line [&::-webkit-progress-value]:bg-accent" aria-label="Progression du trajet" max={1} value={arrive ? 1 : parcouru / total} />
          </div>
          <Button variant="primary" className="min-h-12 !rounded-xl" onClick={onQuitter}>{arrive ? "Terminer" : "Arrêter"}</Button>
        </div>
      </div>
    </div>
  );
}
