/** Curseur de rayon : ne s'arrête que sur les valeurs de `options` (croissantes). */
export function KmSlider({ value, options, onChange }: { value: number; options: readonly number[]; onChange: (km: number) => void }) {
  const last = options.length - 1;
  const i = options.reduce((best, o, j) => (Math.abs(o - value) < Math.abs(options[best] - value) ? j : best), 0);
  return (
    <div className="km-slider py-1">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-base font-medium text-[#1B2233]">Dans un rayon de</span>
        <output className="text-[15px] font-bold tabular-nums text-[#1D3F6E]">{value} km</output>
      </div>
      <input type="range" min={0} max={last} step={1} value={i}
        aria-label="Dans un rayon de" aria-valuetext={`${value} km`}
        style={{ "--p": i / last } as React.CSSProperties}
        onChange={(e) => onChange(options[Number(e.target.value)])} />
      <div aria-hidden="true" className="-mt-1.5 flex justify-between text-xs font-normal text-[#5B6270]">
        <span>{options[0]} km</span><span>{options[last]} km</span>
      </div>
    </div>
  );
}
