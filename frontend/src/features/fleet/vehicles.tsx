import { useState } from "react";
import { Bars, Cols, Panel, Table, Tag, inputClass } from "@/components/ui";
import * as c from "@/lib/calc";
import { date, eur, n0, n1, perL } from "@/lib/format";
import { AlertList } from "./alerts";

export function Vehicles({ scoped, rows, alerts }: { scoped: c.Refuel[]; rows: c.Refuel[]; alerts: c.Anomaly[] }) {
  const [q, setQ] = useState("");
  const cons = new Map(c.consumptions(scoped).map((v) => [v.vehicule, v]));
  const history = [...rows].sort((a, b) => b.date.localeCompare(a.date))
    .filter((r) => `${date(r.date)} ${r.vehicule} ${r.carburant} ${r.cp ?? ""}`.toLowerCase().includes(q.toLowerCase())).slice(0, 300);
  const byDept = [...c.groupBy(rows, (r) => c.deptOf(r.cp) ?? "Non renseigné")].map(([d, rs]) => ({ label: d, value: c.totals(rs).montant, text: eur(c.totals(rs).montant) })).sort((a, b) => b.value - a.value);
  return (
    <>
      <Panel title="Comparaison des véhicules, du plus coûteux au moins coûteux">
        <Table headers={["Véhicule", "Dépense", "Litres", "Prix moyen", "L/100 km (médiane)", "Consommations anormales"]}
          rows={[...c.groupBy(rows, (r) => r.vehicule)].map(([v, rs]) => [v, c.totals(rs)] as const).sort((a, b) => b[1].montant - a[1].montant).map(([v, x]) => {
            const k = cons.get(v);
            return [v, eur(x.montant), n0(x.litres), perL(x.prix), k?.n ? n1(k.l100!) : "km manquants",
              !k || k.n < c.THRESHOLDS.minPleinsConso ? "Historique insuffisant" : k.abnormal.length ? <Tag kind="haute">{k.abnormal.length} plein(s)</Tag> : "Aucune"];
          })} />
      </Panel>
      <Cols>
        <Panel title="Dépenses par département"><Bars items={byDept} /></Panel>
        <Panel title="Alertes de consommation"><AlertList alerts={alerts.filter((a) => a.type === "conso")} /></Panel>
      </Cols>
      <Panel title="Historique des ravitaillements">
        <input type="search" className={`${inputClass} mb-3 w-full`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filtrer l’historique (véhicule, date, carburant…)" aria-label="Filtrer l’historique" />
        <Table headers={["Date", "Véhicule", "Carburant", "Litres", "Montant", "Prix/L", "Code postal"]}
          rows={history.map((r) => [date(r.date), r.vehicule, r.carburant, n1(r.litres), eur(r.montant), perL(r.montant / r.litres), r.cp ?? "—"])} />
      </Panel>
    </>
  );
}
