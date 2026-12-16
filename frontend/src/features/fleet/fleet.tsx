"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { DataPanel } from "@/components/data-panel";
import { DeskShell } from "@/components/desk-shell";
import { Empty, Panel, Select, linkClass } from "@/components/ui";
import * as c from "@/lib/calc";
import { api, type Me } from "@/lib/api";
import { eur, today } from "@/lib/format";
import { migrateOnce } from "@/lib/local";
import { SessionGate } from "@/lib/session";
import { market, useStations } from "@/lib/stations";
import { BudgetTab } from "./budget";
import { Dashboard } from "./dashboard";
import { Prices } from "./prices";
import { Simulator } from "./simulator";
import { Vehicles } from "./vehicles";

const TABS = [["tableau", "Tableau de bord"], ["budget", "Budget & dépenses"], ["prix", "Prix & prévisions"], ["vehicules", "Véhicules"], ["simulateur", "Simulateur"], ["donnees", "Données"]] as const;

export function Fleet({ tab }: { tab?: string }) {
  const active = TABS.find(([id]) => id === tab)?.[0] ?? "tableau";
  return <SessionGate space="flotte">{(user) => <FleetSpace user={user} tab={active} />}</SessionGate>;
}

function FleetSpace({ user, tab }: { user: Me; tab: (typeof TABS)[number][0] }) {
  const [all, setAll] = useState<c.Refuel[] | null>(null);
  const [budget, setBudget] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [filter, setFilter] = useState({ month: "", vehicule: "", region: "" });
  useStations();

  useEffect(() => {
    (async () => {
      let [rows, { amount }] = await Promise.all([api.refuels(), api.budget()]);
      await migrateOnce<c.Refuel[]>(`pleins:${user.companyId}`, async (old) => {
        if (!rows.length && old.length) rows = await api.saveRefuels(old);
      });
      await migrateOnce<number>(`budget:${user.companyId}`, async (old) => {
        if (amount === null) amount = (await api.saveBudget(old)).amount;
      });
      setAll(rows); setBudget(amount);
    })().catch((e) => setError(e.message));
  }, [user.companyId]);

  const shell = (children: React.ReactNode) => <DeskShell user={user} tabs={TABS} active={tab} error={error}>{children}</DeskShell>;
  if (!all) return shell(!error && <Empty>Chargement…</Empty>);

  const now = today(), thisMonth = now.slice(0, 7);
  const region = (r: c.Refuel) => market(c.deptOf(r.cp), r.carburant)?.region || "Non renseignée";
  const months = [...new Set([thisMonth, ...all.map(c.monthOf)])].sort().reverse();
  const regions = [...new Set(all.map(region))].sort();
  const vehicules = [...new Set(all.map((r) => r.vehicule))].sort();
  const month = months.includes(filter.month) ? filter.month : thisMonth;
  const vehicule = vehicules.includes(filter.vehicule) ? filter.vehicule : "";
  const selectedRegion = regions.includes(filter.region) ? filter.region : "";
  const scoped = all.filter((r) => (!vehicule || r.vehicule === vehicule) && (!selectedRegion || region(r) === selectedRegion));
  const rows = c.inMonth(scoped, month);
  const filters = (
    <div className="flex flex-wrap items-end gap-3">
      <Select label="Période" value={month} options={months} onChange={(v) => setFilter({ ...filter, month: v })} />
      <Select label="Véhicule" value={vehicule} options={[["", "Tous"], ...vehicules]} onChange={(v) => setFilter({ ...filter, vehicule: v })} />
      <Select label="Région" value={selectedRegion} options={[["", "Toutes"], ...regions]} onChange={(v) => setFilter({ ...filter, region: v })} />
    </div>
  );
  const alerts: c.Anomaly[] = c.detectAnomalies(all, now, market);
  const companyMonth = c.totals(c.inMonth(all, thisMonth));
  if (budget && companyMonth.montant > budget) alerts.unshift({ id: "budget", type: "budget", key: "", client: user.company, region: null, impact: null, gravite: "haute", probleme: "Budget mensuel dépassé", explication: `${eur(companyMonth.montant)} dépensés ce mois-ci pour un budget de ${eur(budget)}.`, action: "Arbitrer les pleins restants du mois ou réviser le budget." });

  const save = async (rows: c.Refuel[]) => {
    setError("");
    try { setAll(await api.saveRefuels(rows)); } catch (e) { setError((e as Error).message); }
  };
  switch (tab) {
    case "donnees":
      return shell(<DataPanel count={all.length} errors={errors}
        scope={`Seules les lignes du client « ${user.company} » sont conservées. Les données sont enregistrées dans la base de l’application.`}
        onFile={(text) => {
          const res = c.readRefuels(text, now);
          const mine = res.refuels.filter((r) => r.client === user.company);
          setErrors(res.refuels.length > mine.length ? [...res.errors, `${res.refuels.length - mine.length} ligne(s) d’un autre client, non importées`] : res.errors);
          if (mine.length) save(mine);
        }}
        onClear={() => { setErrors([]); save([]); }} />);
    case "simulateur": return shell(<Simulator all={all} />);
    case "prix": return shell(<Prices scoped={scoped} />);
  }
  if (!all.length) return shell(
    <Panel title="Aucune donnée de flotte">
      <Empty>Aucun plein importé pour {user.company}. Les indicateurs apparaîtront après l’import de vos ravitaillements (la colonne client doit valoir « {user.company} »). <Link className={linkClass} href="/flotte/donnees">Importer un fichier</Link></Empty>
    </Panel>,
  );
  switch (tab) {
    case "tableau": return shell(<>{filters}<Dashboard {...{ scoped, rows, month, budget, companyMonth, alerts }} /></>);
    case "budget": return shell(<>{filters}<BudgetTab {...{ all, scoped, rows, month, budget }} onSave={async (v) => {
      setError("");
      try { setBudget((await api.saveBudget(v)).amount); } catch (e) { setError((e as Error).message); }
    }} /></>);
    default: return shell(<>{filters}<Vehicles {...{ scoped, rows, alerts }} /></>);
  }
}
