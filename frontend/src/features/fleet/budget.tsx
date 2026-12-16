import { useState } from "react";
import { Button, Cols, Empty, Field, Panel, Table, inputClass } from "@/components/ui";
import * as c from "@/lib/calc";
import { eur, n0, perL } from "@/lib/format";

export function BudgetTab({ all, scoped, rows, month, budget, onSave }: {
  all: c.Refuel[]; scoped: c.Refuel[]; rows: c.Refuel[]; month: string; budget: number | null; onSave: (v: number) => void;
}) {
  const [value, setValue] = useState(budget?.toString() ?? "");
  const t = c.totals(c.inMonth(all, month));
  const line = (k: string, rs: c.Refuel[]) => { const x = c.totals(rs); return [k, n0(x.n), n0(x.litres), eur(x.montant), perL(x.prix)]; };
  const breakdown = (key: (r: c.Refuel) => string) => (
    <Table headers={["", "Pleins", "Litres", "Dépense", "Prix moyen"]}
      rows={[...c.groupBy(rows, key)].sort((a, b) => c.totals(b[1]).montant - c.totals(a[1]).montant).map(([k, rs]) => line(k, rs))} />
  );
  const over = !!budget && t.montant > budget;
  return (
    <>
      <Panel title="Budget mensuel">
        <form className="mb-3 flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); const v = Number(value); if (v > 0) onSave(v); }}>
          <Field label="Budget carburant par mois (€ TTC)"><input className={inputClass} type="number" min={1} step="any" required value={value} onChange={(e) => setValue(e.target.value)} /></Field>
          <Button type="submit" variant="primary" className="min-h-[42px]">Enregistrer</Button>
        </form>
        {budget ? <div className="flex flex-col gap-2">
          <p>{month} : {eur(t.montant)} dépensés sur {eur(budget)} ({n0((t.montant / budget) * 100)} %).</p>
          <div className="h-3 overflow-hidden rounded-full bg-bg"><span className={`block h-full ${over ? "bg-bad" : "bg-ok"}`} style={{ width: `${Math.min(100, (t.montant / budget) * 100)}%` }} /></div>
          <p className={over ? "text-bad" : "text-ok"}>{over ? `Dépassement de ${eur(t.montant - budget)}` : `Reste ${eur(budget - t.montant)}`}</p>
        </div> : <Empty>Aucun budget défini.</Empty>}
      </Panel>
      <Cols>
        <Panel title="Par véhicule">{breakdown((r) => r.vehicule)}</Panel>
        <Panel title="Par carburant">{breakdown((r) => r.carburant)}</Panel>
      </Cols>
      <Panel title="Par période">
        <Table headers={["Mois", "Pleins", "Litres", "Dépense", "Prix moyen"]} rows={[...c.groupBy(scoped, c.monthOf)].sort().reverse().map(([m, rs]) => line(m, rs))} />
      </Panel>
    </>
  );
}
