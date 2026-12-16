import Link from "next/link";
import { useState } from "react";
import { Bars, Button, Cols, Kpi, Kpis, Notice, Panel, Table, Tag, inputClass, linkClass } from "@/components/ui";
import * as c from "@/lib/calc";
import { date, eur, n0, perL, signed } from "@/lib/format";
import { market } from "@/lib/stations";
import { weeklyReport } from "./report";

export function clientStats(refuels: c.Refuel[], anomalies: c.Anomaly[], now: string) {
  const month = now.slice(0, 7), day = Number(now.slice(8));
  return [...c.groupBy(refuels, (r) => r.client)].map(([name, rs]) => {
    const cur = c.totals(c.inMonth(rs, month)), prev = c.totals(c.inMonth(rs, c.previousMonth(month), day));
    const mine = anomalies.filter((a) => a.client === name);
    return { name, rs, cur, prev, evolution: prev.n ? c.pct(cur.montant, prev.montant) : null, anomalies: mine,
      potentiel: c.potentialSavings(c.inMonth(rs, month), market), urgent: mine.some((a) => a.gravite === "haute") };
  }).sort((a, b) => Number(b.urgent) - Number(a.urgent) || (b.potentiel?.eur ?? 0) - (a.potentiel?.eur ?? 0));
}
export type ClientStats = ReturnType<typeof clientStats>[number];

export const clientHref = (name: string) => `/portefeuille/clients/${encodeURIComponent(name)}`;

export function ClientTable({ list }: { list: ClientStats[] }) {
  return (
    <Table headers={["Client", "Priorité", "Dépense du mois", "Évolution à date", "Prix moyen", "Potentiel", "Anomalies"]}
      rows={list.map((x) => [<Link key="l" className={linkClass} href={clientHref(x.name)}>{x.name}</Link>,
        <Tag key="t" kind={x.urgent ? "haute" : x.anomalies.length ? "moyenne" : "ok"}>{x.urgent ? "intervenir" : x.anomalies.length ? "à surveiller" : "stable"}</Tag>,
        eur(x.cur.montant), x.evolution == null ? "—" : signed(x.evolution), perL(x.cur.prix), x.potentiel ? eur(x.potentiel.eur) : "—", n0(x.anomalies.length)])} />
  );
}

export function ClientSheet({ client: cl, anomalies, onSubmit }: { client: ClientStats; anomalies: React.ReactNode; onSubmit: (text: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const months = [...c.groupBy(cl.rs, c.monthOf)].sort();
  return (
    <>
      <p><Link className={linkClass} href="/portefeuille/clients">← Tous les clients</Link></p>
      <h1 className="text-2xl font-bold">{cl.name}</h1>
      <Kpis>
        <Kpi label="Dépense du mois" value={eur(cl.cur.montant)} note={cl.evolution == null ? "Pas de mois précédent comparable" : `${signed(cl.evolution)} vs mois précédent à date`} />
        <Kpi label="Prix moyen du mois" value={perL(cl.cur.prix)} />
        <Kpi label="Économie potentielle" value={cl.potentiel ? eur(cl.potentiel.eur) : "Non calculable"} />
      </Kpis>
      <Cols>
        <Panel title="Évolution des coûts"><Bars items={months.slice(-12).map(([m, rs]) => ({ label: m, value: c.totals(rs).montant, text: eur(c.totals(rs).montant) }))} /></Panel>
        <Panel title="Anomalies">{anomalies}</Panel>
      </Cols>
      <Panel title="Rapport hebdomadaire">
        <div className="flex flex-col items-start gap-3">
          <Notice>Le commentaire est généré par des règles de calcul sur les données importées. Aucun modèle d’IA n’est connecté : il faut un serveur qui garde la clé d’API.</Notice>
          <Button onClick={() => setDraft(weeklyReport(cl))}>Générer le brouillon</Button>
          {draft !== null && <>
            <textarea className={`${inputClass} w-full resize-y text-sm`} rows={26} aria-label="Brouillon du rapport" value={draft} onChange={(e) => setDraft(e.target.value)} />
            <Button variant="primary" disabled={!draft.trim()} onClick={() => onSubmit(draft)}>Envoyer en validation</Button>
          </>}
        </div>
      </Panel>
      <Panel title="Historique des pleins">
        <Table headers={["Date", "Véhicule", "Carburant", "Litres", "Montant", "Code postal"]}
          rows={[...cl.rs].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 200).map((r) => [date(r.date), r.vehicule, r.carburant, n0(r.litres), eur(r.montant), r.cp ?? "—"])} />
      </Panel>
    </>
  );
}
