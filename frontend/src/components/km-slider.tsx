import { useRef, useState } from "react";

// 1 à 200 km : au km près en ville, puis de 5 en 5, puis de 10 en 10.
const STOPS = Array.from({ length: 200 }, (_, n) => n + 1).filter((km) => km <= 20 || (km <= 100 ? km % 5 === 0 : km % 10 === 0));
const LAST = STOPS.length - 1;

/** Curseur de rayon. L'affichage suit le doigt ; `onChange` part une fois le geste posé, pour ne pas lancer une recherche par cran. */
export function KmSlider({ value, onChange }: { value: number; onChange: (km: number) => void }) {
  const [draft, setDraft] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const km = draft ?? value;
  const i = STOPS.reduce((best, s, j) => (Math.abs(s - km) < Math.abs(STOPS[best] - km) ? j : best), 0);
  function move(next: number) {
    setDraft(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { onChange(next); setDraft(null); }, 250);
  }
  return (
    <div className="km-slider py-1">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-base font-medium text-[#1B2233]">Dans un rayon de</span>
        <output className="text-[15px] font-bold tabular-nums text-[#1D3F6E]">{km} km</output>
      </div>
      <input type="range" min={0} max={LAST} step={1} value={i}
        aria-label="Dans un rayon de" aria-valuetext={`${km} km`}
        style={{ "--p": i / LAST } as React.CSSProperties}
        onChange={(e) => move(STOPS[Number(e.target.value)])} />
      <div aria-hidden="true" className="-mt-1.5 flex justify-between text-xs font-normal text-[#5B6270]">
        <span>{STOPS[0]} km</span><span>{STOPS[LAST]} km</span>
      </div>
    </div>
  );
}
