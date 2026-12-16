import { useState } from "react";
import { Empty, Field, FormGrid, Kpi, Kpis, Muted, Panel, inputClass } from "@/components/ui";
import * as c from "@/lib/calc";
import { eur, n0, n1 } from "@/lib/format";

export function Simulator({ all }: { all: c.Refuel[] }) {
  const t = c.totals(all);
  const fields = [["vehicules", "Nombre de véhicules"], ["km", "Kilométrage moyen (km / véhicule / mois)"], ["conso", "Consommation moyenne (L / 100 km)"], ["volume", "Volume mensuel de la flotte (L), si connu : remplace km × consommation"], ["prixActuel", "Prix moyen actuel (€/L)"], ["prixCible", "Prix cible (€/L)"], ["pleinsParMois", "Pleins par véhicule et par mois"]] as const;
  const [values, setValues] = useState<Record<string, string>>(() => ({
    vehicules: String(new Set(all.map((r) => r.vehicule)).size || ""), prixActuel: t.prix ? t.prix.toFixed(3) : "",
  }));
  const r = c.simulate(Object.fromEntries(fields.map(([k]) => [k, Number(values[k] ?? "")])));
  return (
    <Panel title="Simulateur d’économies">
      <FormGrid>
        {fields.map(([k, label]) => (
          <Field key={k} label={label}><input className={inputClass} type="number" min={0} step="any" value={values[k] ?? ""} onChange={(e) => setValues({ ...values, [k]: e.target.value })} /></Field>
        ))}
      </FormGrid>
      <div aria-live="polite" className="mt-5">
        {r ? <Kpis>
          <Kpi label="Dépenses actuelles" value={`${eur(r.actuel)} / mois`} note={`${n0(r.litres)} L`} />
          <Kpi label="Dépenses optimisées" value={`${eur(r.optimise)} / mois`} />
          <Kpi label="Économie mensuelle" value={eur(r.mensuel)} note={r.mensuel < 0 ? "Le prix cible est supérieur au prix actuel" : r.parPlein != null && `${n1(r.parPlein)} € par plein`} />
          <Kpi label="Économie annuelle" value={eur(r.annuel)} note="À prix et volumes constants" />
          <Kpi label="Pourcentage d’économie" value={`${n1(r.pourcent)} %`} />
        </Kpis> : <Empty>Renseignez le nombre de véhicules, les deux prix, et soit le volume, soit le kilométrage et la consommation.</Empty>}
      </div>
      <Muted>Formules : volume = véhicules × km × consommation ÷ 100 (sauf volume saisi) · dépense = volume × prix · économie = volume × (prix actuel − prix cible). Estimation théorique.</Muted>
    </Panel>
  );
}
