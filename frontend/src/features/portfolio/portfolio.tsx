"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DataPanel } from "@/components/data-panel";
import { DeskShell } from "@/components/desk-shell";
import { Bars, Button, Empty, Kpi, Kpis, Panel, Tag, linkClass } from "@/components/ui";
import * as c from "@/lib/calc";
import { api, type Me, type Recommendation } from "@/lib/api";
import { eur, n0, signed, today } from "@/lib/format";
import { migrateOnce } from "@/lib/local";
import { SessionGate } from "@/lib/session";
import { market, useStations } from "@/lib/stations";
import { ClientSheet, ClientTable, clientStats, clientHref } from "./clients";
import { FollowUp, Recommendations } from "./recommendations";

const TABS = [["jour", "Aujourd’hui"], ["clients", "Clients"], ["recommandations", "Recommandations"], ["suivi", "Suivi"], ["donnees", "Données"]] as const;

export function Portfolio({ tab, client }: { tab?: string; client?: string }) {
  const active = TABS.find(([id]) => id === tab)?.[0] ?? "jour";
  return <SessionGate space="portefeuille">{(user) => <PortfolioSpace user={user} tab={active} client={client} />}</SessionGate>;
}

function PortfolioSpace({ user, tab, client }: { user: Me; tab: (typeof TABS)[number][0]; client?: string }) {
  const router = useRouter();
  const [refuels, setRefuels] = useState<c.Refuel[] | null>(null);
  const [recos, setRecos] = useState<Recommendation[]>([]);
  const [error, setError] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  useStations();

  useEffect(() => {
    (async () => {
      let [rows, list] = await Promise.all([api.refuels(), api.recommendations()]);
      await migrateOnce<c.Refuel[]>(`pleins:${user.id}`, async (old) => {
        if (!rows.length && old.length) rows = await api.saveRefuels(old);
      });
      await migrateOnce<unknown[]>(`recos:${user.id}`, async (old) => {
        if (old.length) list = await api.importRecommendations(old);
      });
      setRefuels(rows); setRecos(list);
    })().catch((e) => setError(e.message));
  }, [user.id]);

  const shell = (children: React.ReactNode) => <DeskShell user={user} tabs={TABS} active={tab} error={error}>{children}</DeskShell>;
  if (!refuels) return shell(!error && <Empty>Chargement…</Empty>);

  const mutate = async (call: () => Promise<Recommendation[]>) => {
    setError("");
    try { setRecos(await call()); return true; } catch (e) { setError((e as Error).message); return false; }
  };
  const save = async (rows: c.Refuel[]) => {
    setError("");
    try { setRefuels(await api.saveRefuels(rows)); } catch (e) { setError((e as Error).message); }
  };
  const now = today();
  const anomalies = c.detectAnomalies(refuels, now, market);
  const clients = clientStats(refuels, anomalies, now);
  const anomalyList = (list: c.Anomaly[]) => !list.length ? <Empty>Aucune anomalie détectée avec les données importées.</Empty> : (
    <ul className="flex flex-col gap-3">
      {list.map((a) => (
        <li key={a.id} className={`flex flex-col items-start gap-2 rounded-lg p-3 text-[13px] ${a.gravite === "haute" ? "bg-bad-bg" : "bg-[#F9FAFB]"}`}>
          <Tag kind={a.gravite}>{a.gravite}</Tag>
          <div className="flex flex-col items-start gap-1">
            <strong>{a.probleme} · <Link className={linkClass} href={clientHref(a.client)}>{a.client}</Link></strong>
            <p className="text-muted">Région : {a.region} · Impact estimé : {a.impact == null ? "non chiffrable" : eur(a.impact)}</p>
            <p>{a.explication}</p>
            <p><b>Action conseillée : </b>{a.action}</p>
            {recos.some((r) => r.source === a.id) ? <span className="text-muted">Recommandation déjà créée</span>
              : <Button onClick={() => mutate(() => api.propose({ source: a.id, client: a.client, texte: a.action, preuve: a.explication, impact: a.impact }))}>Préparer une recommandation</Button>}
          </div>
        </li>
      ))}
    </ul>
  );

  switch (tab) {
    case "donnees":
      return shell(<DataPanel count={refuels.length} errors={errors}
        scope="Une colonne client distingue les entreprises de votre portefeuille. Les données sont enregistrées dans la base de l’application."
        onFile={(text) => { const res = c.readRefuels(text, now); setErrors(res.errors); if (res.refuels.length) save(res.refuels); }}
        onClear={() => { setErrors([]); save([]); }} />);
    case "recommandations": return shell(<Recommendations recos={recos} act={(id, body) => mutate(() => api.actOn(id, body))} />);
    case "suivi": return shell(<FollowUp recos={recos} act={(id, body) => mutate(() => api.actOn(id, body))} />);
  }
  if (!refuels.length) return shell(
    <Panel title="Portefeuille vide">
      <Empty>Aucune donnée client n’a été importée. Les clients, anomalies et rapports seront calculés à partir de leurs pleins. <Link className={linkClass} href="/portefeuille/donnees">Importer un fichier</Link></Empty>
    </Panel>,
  );
  if (tab === "clients") {
    const cl = clients.find((x) => x.name === client);
    return shell(cl ? <ClientSheet key={cl.name} client={cl} anomalies={anomalyList(cl.anomalies)} onSubmit={async (texte) => {
      const source = `rapport|${cl.name}|${now}`;
      if (await mutate(() => api.propose({ source, client: cl.name, texte, preuve: "Rapport hebdomadaire calculé sur les pleins importés", impact: null }))) router.push("/portefeuille/recommandations");
    }} /> : <>
      <Panel title="Clients, classés par urgence puis potentiel d’économie"><ClientTable list={clients} /></Panel>
      <Panel title="Répartition géographique des dépenses"><Bars items={[...c.groupBy(refuels, (r) => c.deptOf(r.cp) ?? "Non renseigné")].map(([d, rs]) => ({ label: d, value: c.totals(rs).montant, text: eur(c.totals(rs).montant) })).sort((a, b) => b.value - a.value)} /></Panel>
    </>);
  }
  const sum = (k: "cur" | "prev") => clients.reduce((s, x) => s + x[k].montant, 0);
  const cur = sum("cur"), prev = sum("prev");
  const pots = clients.filter((x) => x.potentiel);
  const attention = clients.filter((x) => x.urgent);
  return shell(<>
    <Kpis>
      <Kpi label="Clients suivis" value={n0(clients.length)} />
      <Kpi label="Dépenses du mois" value={eur(cur)} note={prev ? `${signed(c.pct(cur, prev))} vs mois précédent à date` : "Pas de mois précédent comparable"} />
      <Kpi label="Économies potentielles" value={pots.length ? eur(pots.reduce((s, x) => s + x.potentiel!.eur, 0)) : "Non calculable"} note="Mois en cours, aux prix médians actuels" />
      <Kpi label="Clients avec anomalies" value={n0(new Set(anomalies.filter((a) => a.type !== "opportunite").map((a) => a.client)).size)} />
      <Kpi label="Opportunités" value={n0(anomalies.filter((a) => a.type === "opportunite").length)} />
      <Kpi label="À valider" value={n0(recos.filter((r) => r.statut === "a_valider").length)} note={<Link className={linkClass} href="/portefeuille/recommandations">Ouvrir la file</Link>} />
    </Kpis>
    <Panel title={`À accompagner aujourd’hui (${attention.length})`}>{attention.length ? <ClientTable list={attention} /> : <Empty>Aucun client avec une alerte de gravité haute.</Empty>}</Panel>
    <Panel title={`Alertes et opportunités (${anomalies.length})`}>{anomalyList(anomalies)}</Panel>
    <Panel title="Performance du portefeuille"><ClientTable list={clients} /></Panel>
  </>);
}
