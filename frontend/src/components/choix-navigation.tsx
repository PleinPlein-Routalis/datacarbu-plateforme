"use client";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { liensNavigation } from "@/lib/nav-apps";

type Destination = { lat: number; lng: number; label: string };
let destination: Destination | null = null;
const abonnes = new Set<() => void>();
function definir(d: Destination | null) {
  destination = d;
  abonnes.forEach((f) => f());
}
const abonner = (f: () => void) => { abonnes.add(f); return () => void abonnes.delete(f); };

/** Ouvre le choix de l'app de navigation vers ce lieu. */
export const ouvrirNavigation = (d: Destination) => definir(d);

/** Monté une fois, dans le layout racine. */
export function ChoixNavigation() {
  const d = useSyncExternalStore(abonner, () => destination, () => null);
  return d ? <Fenetre destination={d} /> : null;
}

function Fenetre({ destination: d }: { destination: Destination }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [depart, setDepart] = useState<{ lat: number; lng: number } | null>(null);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  useEffect(() => {
    // Seulement si la position est déjà autorisée : ce pop-up ne déclenche pas de demande de permission.
    // Sans départ, chaque app part de la position de l'appareil.
    let fini = false;
    navigator.permissions?.query({ name: "geolocation" }).then((s) => {
      if (fini || s.state !== "granted") return;
      navigator.geolocation.getCurrentPosition(
        (p) => { if (!fini) setDepart({ lat: p.coords.latitude, lng: p.coords.longitude }); },
        () => {}, { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 });
    }, () => {});
    return () => { fini = true; };
  }, []);

  const mobile = /Android|iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const liens = liensNavigation(d, depart, mobile);
  const fermer = () => ref.current?.close();
  const apps = [["Apple Plans", liens.apple, <Plans key="a" />], ["Google Maps", liens.google, <Google key="g" />], ["Waze", liens.waze, <Waze key="w" />]] as const;
  return (
    <dialog ref={ref} onClose={() => definir(null)} onClick={(e) => { if (e.target === ref.current) fermer(); }} aria-labelledby="nav-titre"
      className="m-auto mb-0 w-full max-w-[420px] animate-pop rounded-t-3xl bg-surface p-0 text-ink shadow-xl backdrop:bg-black/40 motion-reduce:animate-none sm:mb-auto sm:rounded-3xl">
      <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="flex items-start gap-3">
          <h2 id="nav-titre" className="flex-1 pt-1.5 text-xl font-extrabold leading-snug tracking-tight">Comment souhaitez-vous vous y rendre ?</h2>
          <button type="button" onClick={fermer} aria-label="Fermer" className="grid size-11 shrink-0 place-items-center rounded-full bg-bg text-2xl leading-none text-muted">×</button>
        </div>
        <p className="mt-1 line-clamp-2 text-sm text-muted">{d.label}</p>
        <ul className="mt-4 flex flex-col gap-2.5">
          {apps.map(([nom, href, logo]) => (
            <li key={nom}>
              <a href={href} target="_blank" rel="noopener noreferrer" onClick={() => setTimeout(fermer)}
                className="flex min-h-16 items-center gap-4 rounded-2xl border border-line px-4 font-bold !text-ink no-underline transition hover:bg-bg active:scale-[0.98]">
                {logo}<span className="flex-1">{nom}</span><span aria-hidden="true" className="text-xl text-muted">›</span>
              </a>
            </li>
          ))}
        </ul>
        <button type="button" onClick={fermer} className="mt-3 min-h-12 w-full rounded-2xl bg-bg font-bold">Annuler</button>
      </div>
    </dialog>
  );
}

const logo = { viewBox: "0 0 40 40", className: "size-10 shrink-0", "aria-hidden": true } as const;
function Plans() {
  return (
    <svg {...logo}>
      <clipPath id="logo-plans"><rect width="40" height="40" rx="10" /></clipPath>
      <g clipPath="url(#logo-plans)">
        <rect width="40" height="40" fill="#F3EFE6" />
        <path d="M0 0h23L0 23z" fill="#7ED36B" /><path d="M40 16v24H16z" fill="#69C8F5" />
        <path d="M-2 33 33 -2" stroke="#FFC93C" strokeWidth="7" /><path d="M9 -2 42 31" stroke="#fff" strokeWidth="5" />
        <circle cx="21" cy="19" r="10" fill="#1A73F0" stroke="#fff" strokeWidth="2" /><path d="m21 12 5 13-5-3-5 3z" fill="#fff" />
      </g>
      <rect x=".5" y=".5" width="39" height="39" rx="9.5" fill="none" stroke="#000" strokeOpacity=".08" />
    </svg>
  );
}
function Google() {
  return (
    <svg {...logo}>
      <rect x=".5" y=".5" width="39" height="39" rx="9.5" fill="#fff" stroke="#000" strokeOpacity=".08" />
      <clipPath id="logo-google"><path d="M20 35c-2-8-11-12-11-20a11 11 0 0 1 22 0c0 8-9 12-11 20z" /></clipPath>
      <g clipPath="url(#logo-google)">
        <path d="M0 0h20v15H0z" fill="#1A73E8" /><path d="M20 0h20v15H20z" fill="#EA4335" />
        <path d="M0 15h20v25H0z" fill="#FBBC04" /><path d="M20 15h20v25H20z" fill="#34A853" />
      </g>
      <circle cx="20" cy="15" r="4.2" fill="#fff" />
    </svg>
  );
}
function Waze() {
  return (
    <svg {...logo}>
      <rect width="40" height="40" rx="10" fill="#33CCFF" />
      <path d="M22 7c-7 0-12.500 5-12.500 12 0 3-1 4.500-3 5 1 3 4 4.500 7 5h15c4-2 6-6 6-10C34.500 12 29 7 22 7z" fill="#fff" stroke="#111" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="15" cy="30.500" r="3.200" fill="#111" /><circle cx="27" cy="30.500" r="3.200" fill="#111" />
      <circle cx="18.500" cy="16" r="1.600" fill="#111" /><circle cx="26.500" cy="16" r="1.600" fill="#111" />
      <path d="M17.500 21c2.500 3.500 7.500 3.500 10 0" fill="none" stroke="#111" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
