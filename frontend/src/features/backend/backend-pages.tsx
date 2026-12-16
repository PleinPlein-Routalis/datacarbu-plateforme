"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Avatar, Logo } from "@/components/avatar";
import { Button, Empty, Kpi, Kpis, Panel, Table, Tag, buttonClass } from "@/components/ui";
import { api, type Overview, type PublicAccount } from "@/lib/api";
import { fullName, n0 } from "@/lib/format";

const TABS = [["", "Vue d’ensemble"], ["comptes", "Comptes"], ["api", "Routes de l’API"]] as const;

const ROUTES = [
  ["POST", "/api/admin/session", "Public (code requis)", "Ouvrir une session administrateur"],
  ["GET", "/api/admin/session", "Administrateur", "Vérifier la session administrateur"],
  ["POST", "/api/admin/logout", "Public", "Fermer la session administrateur"],
  ["GET", "/api/overview", "Administrateur", "État du backend et compteurs"],
  ["GET", "/api/config", "Public", "Mode de connexion"],
  ["PUT", "/api/me/mot-de-passe", "Connecté", "Changer son mot de passe (si activé)"],
  ["GET", "/api/accounts", "Public (admin si mots de passe)", "Liste des profils"],
  ["GET", "/api/photos/:id", "Public", "Photo d’un profil"],
  ["POST", "/api/session", "Public", "Ouvrir une session"],
  ["POST", "/api/logout", "Public", "Fermer la session"],
  ["GET, PUT", "/api/me", "Connecté", "Lire, modifier son profil"],
  ["POST", "/api/accounts", "Connecté", "Ajouter une personne sur son métier"],
  ["GET, PUT", "/api/refuels", "Flotte, portefeuille", "Pleins importés"],
  ["GET, PUT", "/api/budget", "Flotte", "Budget mensuel"],
  ["GET, POST", "/api/recommendations", "Portefeuille", "Lister, créer des recommandations"],
  ["PATCH", "/api/recommendations/:id", "Portefeuille", "Valider, refuser, rouvrir, suivre"],
  ["POST", "/api/recommendations/import", "Portefeuille", "Reprise depuis l’ancienne version"],
];

export function BackendPages({ tab = "" }: { tab?: string }) {
  const active = TABS.find(([id]) => id === tab)?.[0] ?? "";
  const [data, setData] = useState<{ overview: Overview; accounts: PublicAccount[] } | null>(null);
  const [error, setError] = useState("");
  const refresh = useCallback(() => {
    Promise.all([api.overview(), api.accounts()]).then(
      ([overview, accounts]) => { setData({ overview, accounts }); setError(""); },
      (e) => { setData(null); setError(e.message); });
  }, []);
  useEffect(refresh, [refresh]);

  return (
    <div>
      <header className="flex flex-wrap items-center gap-3 border-b border-line bg-surface px-6 py-3">
        <Logo />
        <span className="text-sm font-semibold text-muted">Backend</span>
        <Link className={`${buttonClass()} ml-auto`} href="/">Ouvrir l’application</Link>
        <Button variant="primary" onClick={refresh}>Actualiser</Button>
        <Button onClick={() => api.adminLogout().then(() => location.assign("/"), (e) => setError(e.message))}>Quitter l’admin</Button>
      </header>
      <nav aria-label="Pages du backend" className="flex gap-1 overflow-x-auto border-b border-line bg-surface px-6">
        {TABS.map(([id, label]) => (
          <Link key={id} href={id ? `/backend/${id}` : "/backend"} aria-current={id === active ? "page" : undefined}
            className="whitespace-nowrap border-b-[3px] border-transparent px-3.5 py-3 text-sm font-semibold text-muted hover:text-ink aria-[current=page]:border-accent aria-[current=page]:text-accent">
            {label}
          </Link>
        ))}
      </nav>
      <main className="mx-auto flex max-w-[1280px] flex-col gap-5 p-6">
        {error && <p role="alert" className="rounded-lg bg-bad-bg px-4 py-3 text-sm font-semibold text-bad">{error}</p>}
        {active === "api" ? (
          <Panel title="Routes de l’API"><Table headers={["Méthode", "Route", "Accès", "Description"]} rows={ROUTES} /></Panel>
        ) : !data ? (!error && <Empty>Chargement…</Empty>)
        : active === "comptes" ? (
          <Panel title={`Comptes (${data.accounts.length})`}>
            <Table headers={["", "Nom", "Métier", "Identifiant"]} rows={data.accounts.map((a) => [<Avatar key="a" photo={a.photo} />, fullName(a), a.roleLabel, <code key="id">{a.id}</code>])} />
          </Panel>
        ) : <>
          <Kpis>
            <Kpi label="Comptes" value={n0(data.overview.counts.accounts)} />
            <Kpi label="Sessions ouvertes" value={n0(data.overview.counts.sessions)} />
            <Kpi label="Pleins en base" value={n0(data.overview.counts.refuels)} />
            <Kpi label="Budgets définis" value={n0(data.overview.counts.budgets)} />
            <Kpi label="Recommandations" value={n0(data.overview.counts.recommendations)} />
          </Kpis>
          <Panel title="État">
            <Table headers={["Élément", "État"]} rows={[
              ["API Express", <Tag key="a" kind="ok">en ligne</Tag>],
              ["Liaison par clé API", data.overview.apiKey ? <Tag key="k" kind="ok">activée</Tag> : <Tag key="k" kind="moyenne">aucune clé dans .env</Tag>],
              ["Base de données", "PostgreSQL (Prisma)"],
              ["Node.js", data.overview.node],
            ]} />
          </Panel>
        </>}
      </main>
    </div>
  );
}
