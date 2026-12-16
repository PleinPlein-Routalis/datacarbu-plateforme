import Link from "next/link";
import { Bars, Cols, Kpi, Kpis, Notice, Panel, linkClass } from "@/components/ui";
import * as c from "@/lib/calc";
import { eur, n0, perL, signed, today } from "@/lib/format";
import { market } from "@/lib/stations";
import { AlertList, FORECAST_MISSING } from "./alerts";

type Totals = ReturnType<typeof c.totals>;

export function Dashboard({ scoped, rows, month, budget, companyMonth, alerts }: {
  scoped: c.Refuel[]; rows: c.Refuel[]; month: string; budget: number | null; companyMonth: Totals; alerts: c.Anomaly[];
}) {
  const now = today();
  const day = month === now.slice(0, 7) ? Number(now.slice(8)) : 31;
  const t = c.totals(rows), prev = c.totals(c.inMonth(scoped, c.previousMonth(month), day));
  const vs = (a: number | null, b: number | null) => (prev.n && a != null ? `${signed(c.pct(a, b))} vs mois précédent${day < 31 ? " à date" : ""}` : "Pas de mois précédent comparable");
  const real = c.realizedSavings(rows), pot = c.potentialSavings(rows, market);
  const perMonth = [...c.groupBy(scoped, c.monthOf)].sort().slice(-12);
  return (
    <>
      <Kpis>
        <Kpi label="Dépenses carburant" value={eur(t.montant)} note={vs(t.montant, prev.montant)} />
        <Kpi label="Budget disponible" value={budget ? eur(budget - companyMonth.montant) : "Non défini"} note={budget ? `Mois en cours, flotte entière, sur ${eur(budget)}` : <Link className={linkClass} href="/flotte/budget">Définir un budget</Link>} />
        <Kpi label="Consommation totale" value={`${n0(t.litres)} L`} note={vs(t.litres, prev.litres)} />
        <Kpi label="Prix moyen payé" value={perL(t.prix)} note={vs(t.prix, prev.prix)} />
        <Kpi label="Économies réalisées" value={real ? eur(real.eur) : "Non calculable"} note={real ? `Sur ${real.n} plein(s) avec prix de référence` : "Colonne prix_reference absente"} />
        <Kpi label="Économies potentielles" value={pot ? eur(pot.eur) : "Non calculable"} note={pot ? `${pot.n} plein(s) comparés à la médiane actuelle du département` : "Code postal ou prix actuels manquants"} />
      </Kpis>
      <Cols>
        <Panel title="Évolution des dépenses"><Bars items={perMonth.map(([m, rs]) => ({ label: m, value: c.totals(rs).montant, text: eur(c.totals(rs).montant) }))} /></Panel>
        <Panel title={`Alertes (${alerts.length})`}><AlertList alerts={alerts.slice(0, 5)} /></Panel>
      </Cols>
      <Panel title="Prévision à 7 jours"><Notice>{FORECAST_MISSING}</Notice></Panel>
    </>
  );
}
