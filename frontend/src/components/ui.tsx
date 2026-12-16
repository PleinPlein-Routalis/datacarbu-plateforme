const variants = {
  default: "border-line bg-surface text-ink hover:border-[#9CA3AF] hover:bg-[#F9FAFB]",
  primary: "border-accent bg-accent text-white hover:bg-accent-hover",
  danger: "border-line bg-surface text-bad hover:border-[#9CA3AF] hover:bg-[#F9FAFB]",
};
export const buttonClass = (variant: keyof typeof variants = "default") =>
  `inline-flex min-h-[38px] items-center justify-center rounded-lg border px-4 py-1.5 text-[13px] font-semibold no-underline disabled:opacity-50 ${variants[variant]}`;

export function Button({ variant, className = "", ...props }: React.ComponentProps<"button"> & { variant?: keyof typeof variants }) {
  return <button type="button" className={`${buttonClass(variant)} ${className}`} {...props} />;
}

export const inputClass = "rounded-lg border border-[#9CA3AF] bg-surface px-3 py-2 font-normal read-only:bg-[#F9FAFB]";

export function Field({ label, className = "", children }: { label: React.ReactNode; className?: string; children: React.ReactNode }) {
  return <label className={`flex flex-col gap-1.5 text-[13px] font-semibold ${className}`}><span>{label}</span>{children}</label>;
}

export function Select({ label, value, options, onChange }: { label: string; value: string; options: readonly (string | readonly [string, string])[]; onChange: (v: string) => void }) {
  return (
    <Field label={label} className="min-w-[170px]">
      <select className={inputClass} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => { const [v, t] = typeof o === "string" ? [o, o] : o; return <option key={v} value={v}>{t}</option>; })}
      </select>
    </Field>
  );
}

export function Panel({ title, children }: { title?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="min-w-0 rounded-[10px] border border-line bg-surface px-5 py-4">
      {title && <h2 className="mb-3.5 font-bold">{title}</h2>}
      {children}
    </section>
  );
}

export const Empty = ({ children }: { children: React.ReactNode }) => <p className="text-sm text-muted">{children}</p>;
export const Notice = ({ children }: { children: React.ReactNode }) => <p className="rounded-lg bg-warn-bg px-4 py-3 text-sm text-[#7A2E0E]">{children}</p>;
export const Muted = ({ children }: { children: React.ReactNode }) => <p className="mt-2 text-[13px] text-muted">{children}</p>;
export const Cols = ({ children }: { children: React.ReactNode }) => <div className="grid grid-cols-[repeat(auto-fit,minmax(min(420px,100%),1fr))] items-start gap-5">{children}</div>;
export const Kpis = ({ children }: { children: React.ReactNode }) => <div className="grid grid-cols-[repeat(auto-fit,minmax(min(210px,100%),1fr))] gap-3">{children}</div>;
export const FormGrid = ({ children }: { children: React.ReactNode }) => <div className="mb-3 grid grid-cols-[repeat(auto-fit,minmax(min(240px,100%),1fr))] items-end gap-3">{children}</div>;
export const linkClass = "text-accent-hover underline";

export function Kpi({ label, value, note }: { label: string; value: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className="rounded-[10px] border border-line bg-surface px-4 py-3.5">
      <div className="text-xs font-semibold text-muted">{label}</div>
      <div className="my-1 text-[1.35rem] font-extrabold tabular-nums">{value}</div>
      {note && <div className="text-xs text-muted">{note}</div>}
    </div>
  );
}

const tags = {
  default: "bg-bg text-muted", haute: "bg-bad text-white", refusee: "bg-bad text-white",
  moyenne: "bg-warn-bg text-warn", a_valider: "bg-warn-bg text-warn", ok: "bg-ok-bg text-ok", validee: "bg-ok-bg text-ok", faible: "bg-bg text-muted",
};
export const Tag = ({ kind, children }: { kind: keyof typeof tags; children: React.ReactNode }) =>
  <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ${tags[kind]}`}>{children}</span>;

export function Table({ headers, rows }: { headers: string[]; rows: React.ReactNode[][] }) {
  if (!rows.length) return <Empty>Aucune ligne pour cette sélection.</Empty>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-[13px] tabular-nums">
        <thead><tr>{headers.map((t, i) => <th key={i} scope="col" className="border-b border-line p-2 text-left font-semibold text-muted">{t}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className="border-b border-line p-2 text-left">{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

/** Barres horizontales. */
export function Bars({ items }: { items: { label: string; value: number; text: string }[] }) {
  if (!items.length) return <Empty>Pas encore de données.</Empty>;
  const max = Math.max(...items.map((i) => i.value)) || 1;
  return (
    <div className="flex flex-col gap-2">
      {items.map((i) => (
        <div key={i.label} className="grid grid-cols-[5.5rem_1fr_6.5rem] items-center gap-2.5 text-xs tabular-nums">
          <span>{i.label}</span>
          <span className="h-[18px] overflow-hidden rounded bg-bg"><span className="block h-full rounded bg-dark" style={{ width: `${(i.value / max) * 100}%` }} /></span>
          <span className="text-right font-semibold">{i.text}</span>
        </div>
      ))}
    </div>
  );
}
