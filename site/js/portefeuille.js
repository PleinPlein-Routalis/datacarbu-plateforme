// Espace chargé de clientèle : « quels clients accompagner aujourd'hui, avec quelles recommandations ? »
import * as c from "./calc.js";
import { h, eur, perL, n0, signed, dateTime, date, today, store, save, panel, empty, kpi, table, bars, shell, dataPanel, fullName } from "./ui.js";
import * as data from "./stations.js";
import { FORECAST_MISSING } from "./flotte.js";

const TABS = [["jour", "Aujourd’hui"], ["clients", "Clients"], ["recommandations", "Recommandations"], ["suivi", "Suivi"], ["donnees", "Données"]];
const STATUS = { a_valider: "À valider", validee: "Validée", refusee: "Refusée" };
let errors = [];

function clientStats(refuels, anomalies, now) {
  const month = now.slice(0, 7), day = Number(now.slice(8));
  return [...c.groupBy(refuels, (r) => r.client)].map(([name, rs]) => {
    const cur = c.totals(c.inMonth(rs, month)), prev = c.totals(c.inMonth(rs, c.previousMonth(month), day));
    const mine = anomalies.filter((a) => a.client === name);
    return { name, rs, cur, prev, evolution: prev.n ? c.pct(cur.montant, prev.montant) : null, anomalies: mine,
      potentiel: c.potentialSavings(c.inMonth(rs, month), data.market), urgent: mine.some((a) => a.gravite === "haute") };
  }).sort((a, b) => b.urgent - a.urgent || (b.potentiel?.eur ?? 0) - (a.potentiel?.eur ?? 0));
}
const link = (name) => h("a", { href: `#/portefeuille/clients/${encodeURIComponent(name)}` }, name);

export function portefeuille(user, tab, param, rerender) {
  if (!TABS.some(([id]) => id === tab)) tab = "jour";
  const ns = user.id, now = today();
  const refuels = store(`pleins:${ns}`, []);
  let recos = store(`recos:${ns}`, []);
  const persist = () => { save(`recos:${ns}`, recos); rerender(); };
  const log = (r, what) => r.historique.push({ quand: Date.now(), qui: fullName(user), quoi: what });
  const propose = (client, texte, preuve, impact, source) => {
    if (recos.some((r) => r.source === source)) return;
    const r = { id: crypto.randomUUID(), source, client, texte, preuve, impact, statut: "a_valider", historique: [], suivi: {} };
    log(r, "Générée"); recos.unshift(r);
  };
  const anomalies = c.detectAnomalies(refuels, now, data.market);
  const clients = clientStats(refuels, anomalies, now);
  const anomalyList = (list) => list.length ? h("ul", { class: "alerts" }, list.map((a) => {
    const done = recos.some((r) => r.source === a.id);
    return h("li", { class: a.gravite }, h("span", { class: `tag ${a.gravite}` }, a.gravite), h("div", {},
      h("strong", {}, `${a.probleme} · `, link(a.client)),
      h("p", { class: "muted" }, `Région : ${a.region} · Impact estimé : ${a.impact == null ? "non chiffrable" : eur(a.impact)}`),
      h("p", {}, a.explication), h("p", {}, h("b", {}, "Action conseillée : "), a.action),
      done ? h("span", { class: "muted" }, "Recommandation déjà créée")
        : h("button", { class: "btn", type: "button", onclick: () => { propose(a.client, a.action, a.explication, a.impact, a.id); persist(); } }, "Préparer une recommandation")));
  })) : empty("Aucune anomalie détectée avec les données importées.");

  let content;
  if (tab === "donnees") {
    content = dataPanel({ refuels, errors, columns: c.COLUMNS, scope: "Une colonne client distingue les entreprises de votre portefeuille. Les données restent dans ce navigateur.",
      onFile: (text) => { const res = c.readRefuels(text, now); errors = res.errors; if (res.refuels.length) save(`pleins:${ns}`, res.refuels); rerender(); },
      onClear: () => { errors = []; save(`pleins:${ns}`, []); rerender(); } });
  } else if (tab === "recommandations") {
    content = recommendations(recos, log, persist);
  } else if (tab === "suivi") {
    content = followUp(recos, log, persist);
  } else if (!refuels.length) {
    content = panel("Portefeuille vide", empty("Aucune donnée client n’a été importée. Les clients, anomalies et rapports seront calculés à partir de leurs pleins. ", h("a", { href: "#/portefeuille/donnees" }, "Importer un fichier")));
  } else if (tab === "clients") {
    const cl = clients.find((x) => x.name === param);
    content = cl ? clientSheet(cl, anomalyList, (text) => { propose(cl.name, text, "Rapport hebdomadaire calculé sur les pleins importés", null, `rapport|${cl.name}|${now}`); persist(); location.hash = "#/portefeuille/recommandations"; })
      : [panel("Clients, classés par urgence puis potentiel d’économie", clientTable(clients)),
        panel("Répartition géographique des dépenses", bars([...c.groupBy(refuels, (r) => c.deptOf(r.cp) ?? "Non renseigné")].map(([d, rs]) => ({ label: d, value: c.totals(rs).montant, text: eur(c.totals(rs).montant) })).sort((a, b) => b.value - a.value)))];
  } else {
    const sumK = (k) => clients.reduce((s, x) => s + x[k].montant, 0);
    const cur = sumK("cur"), prev = sumK("prev");
    const pots = clients.filter((x) => x.potentiel);
    const attention = clients.filter((x) => x.urgent);
    content = [h("div", { class: "kpis" },
      kpi("Clients suivis", n0(clients.length)),
      kpi("Dépenses du mois", eur(cur), prev ? `${signed(c.pct(cur, prev))} vs mois précédent à date` : "Pas de mois précédent comparable"),
      kpi("Économies potentielles", pots.length ? eur(pots.reduce((s, x) => s + x.potentiel.eur, 0)) : "Non calculable", "Mois en cours, aux prix médians actuels"),
      kpi("Clients avec anomalies", n0(new Set(anomalies.filter((a) => a.type !== "opportunite").map((a) => a.client)).size)),
      kpi("Opportunités", n0(anomalies.filter((a) => a.type === "opportunite").length)),
      kpi("À valider", n0(recos.filter((r) => r.statut === "a_valider").length), h("a", { href: "#/portefeuille/recommandations" }, "Ouvrir la file"))),
    panel(`À accompagner aujourd’hui (${attention.length})`, attention.length ? clientTable(attention) : empty("Aucun client avec une alerte de gravité haute.")),
    panel(`Alertes et opportunités (${anomalies.length})`, anomalyList(anomalies)),
    panel("Performance du portefeuille", clientTable(clients))];
  }
  return shell(user, TABS, tab, content);
}

function clientTable(list) {
  return table(["Client", "Priorité", "Dépense du mois", "Évolution à date", "Prix moyen", "Potentiel", "Anomalies"],
    list.map((x) => [link(x.name), h("span", { class: `tag ${x.urgent ? "haute" : x.anomalies.length ? "moyenne" : "ok"}` }, x.urgent ? "intervenir" : x.anomalies.length ? "à surveiller" : "stable"),
      eur(x.cur.montant), x.evolution == null ? "—" : signed(x.evolution), perL(x.cur.prix), x.potentiel ? eur(x.potentiel.eur) : "—", n0(x.anomalies.length)]));
}

function weeklyReport(cl) {
  const t = Date.parse(today()), age = (r) => (t - Date.parse(r.date)) / 86400000;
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

function clientSheet(cl, anomalyList, submit) {
  const months = [...c.groupBy(cl.rs, c.monthOf)].sort();
  const out = h("div", {});
  const generate = () => {
    const area = h("textarea", { rows: 26, "aria-label": "Brouillon du rapport" }); area.value = weeklyReport(cl);
    out.replaceChildren(area, h("div", { class: "row" }, h("button", { class: "btn primary", type: "button", onclick: () => submit(area.value) }, "Envoyer en validation")));
  };
  return [h("p", {}, h("a", { href: "#/portefeuille/clients" }, "← Tous les clients")), h("h1", {}, cl.name),
    h("div", { class: "kpis" },
      kpi("Dépense du mois", eur(cl.cur.montant), cl.evolution == null ? "Pas de mois précédent comparable" : `${signed(cl.evolution)} vs mois précédent à date`),
      kpi("Prix moyen du mois", perL(cl.cur.prix)),
      kpi("Économie potentielle", cl.potentiel ? eur(cl.potentiel.eur) : "Non calculable")),
    h("div", { class: "cols" },
      panel("Évolution des coûts", bars(months.slice(-12).map(([m, rs]) => ({ label: m, value: c.totals(rs).montant, text: eur(c.totals(rs).montant) })))),
      panel("Anomalies", anomalyList(cl.anomalies))),
    panel("Rapport hebdomadaire", h("p", { class: "notice" }, "Le commentaire est généré par des règles de calcul sur les données importées. Aucun modèle d’IA n’est connecté : il faut un serveur qui garde la clé d’API."),
      h("button", { class: "btn", type: "button", onclick: generate }, "Générer le brouillon"), out),
    panel("Historique des pleins", table(["Date", "Véhicule", "Carburant", "Litres", "Montant", "Code postal"],
      [...cl.rs].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 200).map((r) => [date(r.date), r.vehicule, r.carburant, n0(r.litres), eur(r.montant), r.cp ?? "—"])))];
}

function recommendations(recos, log, persist) {
  if (!recos.length) return panel("Recommandations", empty("Aucune recommandation. Préparez-en une depuis une anomalie ou un rapport hebdomadaire."));
  return h("div", { class: "stack" }, recos.map((r) => {
    const text = h("textarea", { rows: Math.min(14, r.texte.split("\n").length + 2), "aria-label": `Recommandation pour ${r.client}`, readonly: r.statut !== "a_valider" });
    text.value = r.texte;
    const note = h("input", { type: "text", placeholder: "Ajouter un commentaire", "aria-label": "Commentaire" });
    const flush = () => { if (r.statut === "a_valider" && text.value !== r.texte) { r.texte = text.value; log(r, "Modifiée"); } if (note.value.trim()) log(r, `Commentaire : ${note.value.trim()}`); };
    const act = (label, fn, cls = "") => h("button", { class: `btn ${cls}`, type: "button", onclick: () => { flush(); if (fn() !== false) persist(); } }, label);
    return h("article", { class: "panel reco" },
      h("div", { class: "reco-head" }, h("h2", {}, r.client), h("span", { class: `tag ${r.statut}` }, STATUS[r.statut])),
      h("p", { class: "muted" }, h("b", {}, "Données utilisées : "), r.preuve, r.impact != null && ` Impact estimé : ${eur(r.impact)}.`),
      text, note,
      h("div", { class: "row" }, r.statut === "a_valider"
        ? [act("Valider", () => { if (!text.value.trim()) { alert("La recommandation est vide."); return false; } r.statut = "validee"; log(r, "Validée"); }, "primary"),
          act("Refuser", () => { r.statut = "refusee"; log(r, "Refusée"); }, "danger"), act("Enregistrer", () => {})]
        : [act("Remettre à valider", () => { r.statut = "a_valider"; r.suivi = {}; log(r, "Remise à valider"); }), act("Ajouter le commentaire", () => {})]),
      h("details", {}, h("summary", {}, `Historique (${r.historique.length})`),
        h("ul", {}, r.historique.map((e) => h("li", {}, `${dateTime(e.quand)} · ${e.qui} · ${e.quoi}`)))));
  }));
}

function followUp(recos, log, persist) {
  const ok = recos.filter((r) => r.statut === "validee");
  if (!ok.length) return panel("Suivi client", empty("Seules les recommandations validées apparaissent ici. Aucune pour l’instant."));
  const sum = (fn) => ok.reduce((s, r) => s + (fn(r) || 0), 0);
  return [h("div", { class: "kpis" },
    kpi("Recommandations validées", n0(ok.length)), kpi("Alertes envoyées", n0(sum((r) => +!!r.suivi.envoyee))), kpi("Actions réalisées", n0(sum((r) => +!!r.suivi.realisee))),
    kpi("Économies estimées", eur(sum((r) => r.impact))), kpi("Résultats obtenus", eur(sum((r) => r.suivi.resultat)), "Montants saisis")),
  h("p", { class: "notice" }, "Routalis n’envoie rien au client. Cochez « envoyée » après l’avoir transmise par votre canal habituel."),
  h("div", { class: "stack" }, ok.map((r) => {
    const s = r.suivi;
    const sent = h("input", { type: "checkbox", checked: !!s.envoyee }), done = h("input", { type: "checkbox", checked: !!s.realisee });
    const result = h("input", { type: "number", min: 0, step: "any", value: s.resultat ?? "" });
    const next = h("input", { type: "text", value: s.prochaine ?? "" }), due = h("input", { type: "date", value: s.echeance ?? "" });
    const field = (label, el) => h("label", { class: "field" }, h("span", {}, label), el);
    return h("form", { class: "panel", onsubmit: (e) => { e.preventDefault();
      r.suivi = { envoyee: sent.checked, realisee: done.checked, resultat: result.value === "" ? null : Number(result.value), prochaine: next.value, echeance: due.value };
      log(r, "Suivi mis à jour"); persist(); } },
      h("h2", {}, r.client), h("p", { class: "pre" }, r.texte),
      h("div", { class: "form-grid" }, field("Envoyée au client", sent), field("Action réalisée", done), field("Résultat obtenu (€)", result), field("Prochaine action", next), field("Échéance", due)),
      h("button", { class: "btn primary" }, "Enregistrer le suivi"));
  }))];
}
