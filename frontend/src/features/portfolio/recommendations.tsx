import { useState } from "react";
import { Button, Empty, Field, FormGrid, Kpi, Kpis, Notice, Panel, Tag, inputClass } from "@/components/ui";
import type { Recommendation } from "@/lib/api";
import { dateTime, eur, n0 } from "@/lib/format";

const STATUS = { a_valider: "À valider", validee: "Validée", refusee: "Refusée" };
type Act = (id: string, body: object) => Promise<boolean>;

export function Recommendations({ recos, act }: { recos: Recommendation[]; act: Act }) {
  if (!recos.length) return <Panel title="Recommandations"><Empty>Aucune recommandation. Préparez-en une depuis une anomalie ou un rapport hebdomadaire.</Empty></Panel>;
  return <>{recos.map((r) => <Card key={r.id} reco={r} act={act} />)}</>;
}

function Card({ reco: r, act }: { reco: Recommendation; act: Act }) {
  const [texte, setTexte] = useState(r.texte);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (action: string) => {
    setBusy(true);
    if (await act(r.id, { action, comment, ...(action !== "rouvrir" && { texte }) })) setComment("");
    setBusy(false);
  };
  const pending = r.statut === "a_valider";
  return (
    <article className="rounded-[10px] border border-line bg-surface px-5 py-4">
      <div className="mb-3 flex items-baseline justify-between gap-4"><h2 className="font-bold">{r.client}</h2><Tag kind={r.statut}>{STATUS[r.statut]}</Tag></div>
      <p className="mb-3 text-[13px] text-muted"><b>Données utilisées : </b>{r.preuve}{r.impact != null && ` Impact estimé : ${eur(r.impact)}.`}</p>
      <textarea className={`${inputClass} mb-3 w-full resize-y text-sm`} rows={Math.min(14, r.texte.split("\n").length + 2)} aria-label={`Recommandation pour ${r.client}`} readOnly={!pending} value={texte} onChange={(e) => setTexte(e.target.value)} />
      <input type="text" className={`${inputClass} mb-3 w-full`} placeholder="Ajouter un commentaire" aria-label="Commentaire" value={comment} onChange={(e) => setComment(e.target.value)} />
      <div className="mb-3 flex flex-wrap gap-3">
        {pending ? <>
          <Button variant="primary" disabled={busy} onClick={() => run("valider")}>Valider</Button>
          <Button variant="danger" disabled={busy} onClick={() => run("refuser")}>Refuser</Button>
          <Button disabled={busy} onClick={() => run("enregistrer")}>Enregistrer</Button>
        </> : <>
          <Button disabled={busy} onClick={() => run("rouvrir")}>Remettre à valider</Button>
          <Button disabled={busy} onClick={() => run("enregistrer")}>Ajouter le commentaire</Button>
        </>}
      </div>
      <details className="text-[13px]">
        <summary>Historique ({r.historique.length})</summary>
        <ul className="list-disc pl-5">{r.historique.map((e, i) => <li key={i}>{dateTime(e.quand)} · {e.qui} · {e.quoi}</li>)}</ul>
      </details>
    </article>
  );
}

export function FollowUp({ recos, act }: { recos: Recommendation[]; act: Act }) {
  const ok = recos.filter((r) => r.statut === "validee");
  if (!ok.length) return <Panel title="Suivi client"><Empty>Seules les recommandations validées apparaissent ici. Aucune pour l’instant.</Empty></Panel>;
  const sum = (fn: (r: Recommendation) => number | null | undefined) => ok.reduce((s, r) => s + (fn(r) || 0), 0);
  return (
    <>
      <Kpis>
        <Kpi label="Recommandations validées" value={n0(ok.length)} />
        <Kpi label="Alertes envoyées" value={n0(sum((r) => +!!r.suivi.envoyee))} />
        <Kpi label="Actions réalisées" value={n0(sum((r) => +!!r.suivi.realisee))} />
        <Kpi label="Économies estimées" value={eur(sum((r) => r.impact))} />
        <Kpi label="Résultats obtenus" value={eur(sum((r) => r.suivi.resultat))} note="Montants saisis" />
      </Kpis>
      <Notice>Routalis n’envoie rien au client. Cochez « envoyée » après l’avoir transmise par votre canal habituel.</Notice>
      {ok.map((r) => <FollowUpForm key={r.id} reco={r} act={act} />)}
    </>
  );
}

function FollowUpForm({ reco: r, act }: { reco: Recommendation; act: Act }) {
  const [s, setS] = useState({ envoyee: !!r.suivi.envoyee, realisee: !!r.suivi.realisee, resultat: r.suivi.resultat?.toString() ?? "", prochaine: r.suivi.prochaine ?? "", echeance: r.suivi.echeance ?? "" });
  const check = (key: "envoyee" | "realisee") => <input type="checkbox" className="size-[22px] accent-accent" checked={s[key]} onChange={(e) => setS({ ...s, [key]: e.target.checked })} />;
  const input = (key: "resultat" | "prochaine" | "echeance", type: string) => <input className={inputClass} type={type} min={type === "number" ? 0 : undefined} step={type === "number" ? "any" : undefined} value={s[key]} onChange={(e) => setS({ ...s, [key]: e.target.value })} />;
  return (
    <form className="rounded-[10px] border border-line bg-surface px-5 py-4" onSubmit={(e) => {
      e.preventDefault();
      act(r.id, { action: "suivi", suivi: { ...s, resultat: s.resultat === "" ? null : Number(s.resultat) } });
    }}>
      <h2 className="mb-3 font-bold">{r.client}</h2>
      <p className="mb-3 max-h-36 overflow-y-auto whitespace-pre-wrap text-[13px]">{r.texte}</p>
      <FormGrid>
        <Field label="Envoyée au client">{check("envoyee")}</Field>
        <Field label="Action réalisée">{check("realisee")}</Field>
        <Field label="Résultat obtenu (€)">{input("resultat", "number")}</Field>
        <Field label="Prochaine action">{input("prochaine", "text")}</Field>
        <Field label="Échéance">{input("echeance", "date")}</Field>
      </FormGrid>
      <Button type="submit" variant="primary">Enregistrer le suivi</Button>
    </form>
  );
}
