"use client";
import { useEffect, useId, useState } from "react";
import { inputClass } from "@/components/ui";
import { suggerer, type Place } from "@/lib/geocode";

export type Saisie = { id: number; texte: string; lieu: Place | null };

/** Champ d'adresse avec suggestions réelles (IGN). */
export function Champ({ label, placeholder, valeur, onChange }: { label: string; placeholder: string; valeur: Saisie; onChange: (s: Saisie) => void }) {
  const id = useId();
  const [ouvert, setOuvert] = useState(false);
  const [actif, setActif] = useState(-1);
  const [etat, setEtat] = useState<{ pour: string; lieux: Place[]; erreur: string } | null>(null);
  const q = valeur.texte.trim(), chercher = ouvert && !valeur.lieu && q.length >= 3;

  useEffect(() => {
    if (!chercher) return;
    const stop = new AbortController();
    const t = setTimeout(() => {
      suggerer(q, stop.signal).then((lieux) => { setEtat({ pour: q, lieux, erreur: "" }); setActif(-1); },
        (e: Error) => { if (e.name !== "AbortError") setEtat({ pour: q, lieux: [], erreur: e.message }); });
    }, 250);
    return () => { clearTimeout(t); stop.abort(); };
  }, [chercher, q]);

  const lieux = chercher && etat?.pour === q ? etat.lieux : [];
  const choisir = (p: Place) => { onChange({ ...valeur, texte: p.label, lieu: p }); setOuvert(false); };
  function clavier(e: React.KeyboardEvent) {
    if (!lieux.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setActif((actif + (e.key === "ArrowDown" ? 1 : -1) + lieux.length) % lieux.length); }
    else if (e.key === "Enter" && actif >= 0) { e.preventDefault(); choisir(lieux[actif]); }
    else if (e.key === "Escape") setOuvert(false);
  }
  return (
    <div className="relative min-w-0 flex-1" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOuvert(false); }}>
      <input className={`${inputClass} min-h-12 w-full !rounded-xl text-base`} role="combobox" aria-label={label} aria-expanded={lieux.length > 0} aria-controls={id} aria-autocomplete="list"
        aria-activedescendant={actif >= 0 ? `${id}-${actif}` : undefined}
        placeholder={placeholder} autoComplete="off" value={valeur.texte} onKeyDown={clavier} onFocus={() => setOuvert(true)}
        onChange={(e) => { setOuvert(true); onChange({ ...valeur, texte: e.target.value, lieu: null }); }} />
      {chercher && etat && (lieux.length > 0 || etat.pour === q) && (
        <ul id={id} role="listbox" className="absolute inset-x-0 top-full z-30 mt-1 max-h-64 overflow-y-auto rounded-xl border border-line bg-surface shadow-lg">
          {lieux.map((p, i) => (
            <li key={`${p.label}${i}`} id={`${id}-${i}`} role="option" aria-selected={i === actif}>
              <button type="button" tabIndex={-1} onClick={() => choisir(p)} className={`min-h-11 w-full px-3 py-2 text-left text-sm font-semibold hover:bg-bg ${i === actif ? "bg-bg" : ""}`}>{p.label}</button>
            </li>
          ))}
          {!lieux.length && <li className="px-3 py-3 text-sm text-muted">{etat.erreur || "Aucun lieu trouvé."}</li>}
        </ul>
      )}
    </div>
  );
}
