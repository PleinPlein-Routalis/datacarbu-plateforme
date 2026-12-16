import { ouvrirNavigation } from "@/components/choix-navigation";
import { isFresh, type Fuel, type Station } from "@/lib/calc";
import { dateTime, n1, perL } from "@/lib/format";

export const stateColor = { ok: "text-ok", open: "text-ok", warn: "text-warn", bad: "text-bad", closed: "text-bad", unknown: "text-muted" };

export function availability(s: Station, fuel: Fuel) {
  if (s.ruptures.includes(fuel)) return ["bad", `Rupture de ${fuel}`] as const;
  const p = s.prices[fuel];
  if (!p) return ["unknown", `${fuel} : disponibilité inconnue`] as const;
  if (!isFresh(p.maj, Date.now())) return ["warn", "Prix de plus de 24 h, à vérifier"] as const;
  return ["ok", `${fuel} disponible`] as const;
}

export function StationCard({ station: s, fuel, median, title }: { station: Station & { km: number }; fuel: Fuel; median: number | null; title: string }) {
  const p = s.prices[fuel], [kind, txt] = availability(s, fuel);
  const gain = p && median != null ? (median - p.price) * 50 : 0;
  return (
    <article className="rounded-[18px] border-[3px] border-ink p-4">
      <div className="text-sm font-bold text-accent">{title}</div>
      {p ? <div className="text-[clamp(2.5rem,13vw,3.6rem)] font-extrabold leading-tight tracking-tight tabular-nums">{perL(p.price)}</div>
        : <div className="my-2 text-[1.6rem] font-extrabold">Prix non renseigné</div>}
      <div className="text-xl font-extrabold">à {n1(s.km)} km à vol d’oiseau</div>
      <div className="mt-1 text-muted">{s.address}, {s.cp} {s.city}</div>
      <ul className="my-3 flex flex-col gap-1 text-[0.9rem] font-semibold">
        <li className={stateColor[kind]}>{txt}</li>
        <li className={stateColor[s.open.state]}>{s.open.label}</li>
        {p && <li>Mis à jour le {dateTime(p.maj)}</li>}
        {gain > 0.5 && <li className="text-ok">≈ {n1(gain)} € d’économie sur 50 L (par rapport au prix médian de la zone)</li>}
      </ul>
      <button type="button" className="flex min-h-[60px] w-full items-center justify-center rounded-[14px] bg-accent text-xl font-extrabold text-white hover:bg-accent-hover"
        onClick={() => ouvrirNavigation({ lat: s.lat, lng: s.lng, label: `${s.address}, ${s.cp} ${s.city}` })}>Itinéraire</button>
    </article>
  );
}
