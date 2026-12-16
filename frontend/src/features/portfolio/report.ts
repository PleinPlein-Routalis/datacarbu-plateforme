import * as c from "@/lib/calc";
import { date, eur, n0, perL, signed, today } from "@/lib/format";
import type { ClientStats } from "./clients";

export function weeklyReport(cl: ClientStats) {
  const t = Date.parse(today()), age = (r: c.Refuel) => (t - Date.parse(r.date)) / 86400000;
  const week = cl.rs.filter((r) => age(r) >= 0 && age(r) < 7), before = cl.rs.filter((r) => age(r) >= 7 && age(r) < 14);
  const a = c.totals(week), b = c.totals(before);
  const lines = [`Rapport hebdomadaire · ${cl.name}`, `Période : 7 jours au ${date(today())}. Établi à partir des pleins importés.`, "",
    "1. Résumé de la semaine", a.n ? `${a.n} plein(s), ${n0(a.litres)} L, ${eur(a.montant)}.` : "Aucun plein enregistré sur les 7 derniers jours.", "",
    "2. Évolution des prix", a.n && b.n ? `Prix moyen payé : ${perL(a.prix)} contre ${perL(b.prix)} la semaine précédente (${signed(c.pct(a.prix, b.prix))}).` : "Données insuffisantes pour comparer deux semaines.", "",
    "3. Évolution des dépenses", a.n && b.n ? `${eur(a.montant)} contre ${eur(b.montant)} la semaine précédente (${signed(c.pct(a.montant, b.montant))}).` : "Données insuffisantes pour comparer deux semaines.", "",
    "4. Anomalies détectées", ...(cl.anomalies.length ? cl.anomalies.map((x) => `- [${x.gravite}] ${x.probleme}. ${x.explication}`) : ["Aucune."]), "",
    "5. Économies possibles", cl.potentiel ? `${eur(cl.potentiel.eur)} sur les pleins du mois en cours, en comparant aux prix médians actuels de leur département (${cl.potentiel.n} plein(s) comparés).` : "Non calculables : code postal ou prix actuels manquants.", "",
    "6. Prévisions à 7 jours", "Indisponibles : aucun historique de prix ni modèle évalué n’est branché.", "",
    "7. Recommandations", ...(cl.anomalies.length ? [...new Set(cl.anomalies.map((x) => `- ${x.action}`))] : ["- Aucune recommandation particulière cette semaine."]), "",
    "8. Actions prioritaires", ...(cl.anomalies.filter((x) => x.gravite === "haute").map((x) => `- ${x.probleme} : ${x.action}`))];
  if (!cl.anomalies.some((x) => x.gravite === "haute")) lines.push("Aucune action urgente.");
  return lines.join("\n");
}
