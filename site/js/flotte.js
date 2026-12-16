// Espace gestionnaire : « comment réduire durablement les dépenses carburant de ma flotte ? »
import * as c from "./calc.js";
import { h, eur, perL, n0, n1, signed, dateTime, date, today, store, save, panel, empty, kpi, table, bars, select, shell, dataPanel } from "./ui.js";
import * as data from "./stations.js";

const TABS = [["tableau", "Tableau de bord"], ["budget", "Budget & dépenses"], ["prix", "Prix & prévisions"], ["vehicules", "Véhicules"], ["simulateur", "Simulateur"], ["donnees", "Données"]];
const f = { month: null, vehicule: "", region: "", fuel: "Gazole" };
let errors = [];

export const FORECAST_MISSING = "Aucune prévision n’est affichée : l’API publique ne fournit que le dernier prix de chaque station, sans historique, et aucun modèle évalué n’est branché. Une prévision sera affichée ici, avec sa marge d’erreur, quand l’historique sera collecté et qu’un modèle battra la référence « prix inchangé ».";

export function flotte(user, tab, rerender) {
  if (!TABS.some(([id]) => id === tab)) tab = "tableau";
  const key = `pleins:${user.companyId}`;
  const all = store(key, []).filter((r) => r.client === user.company);
  const now = today(), thisMonth = now.slice(0, 7);
  const months = [...new Set([thisMonth, ...all.map(c.monthOf)])].sort().reverse();
  if (!months.includes(f.month)) f.month = thisMonth;
  const region = (r) => data.market(c.deptOf(r.cp), r.carburant)?.region || "Non renseignée";
  const regions = [...new Set(all.map(region))].sort();
  const vehicules = [...new Set(all.map((r) => r.vehicule))].sort();
  if (!vehicules.includes(f.vehicule)) f.vehicule = "";
  if (!regions.includes(f.region)) f.region = "";
  const scoped = all.filter((r) => (!f.vehicule || r.vehicule === f.vehicule) && (!f.region || region(r) === f.region));
  const rows = c.inMonth(scoped, f.month);
  const set = (k) => (v) => { f[k] = v; rerender(); };
  const filters = h("div", { class: "filters" },
    select("Période", f.month, months, set("month")),
    select("Véhicule", f.vehicule, [["", "Tous"], ...vehicules], set("vehicule")),
    select("Région", f.region, [["", "Toutes"], ...regions], set("region")));
  const needData = () => panel("Aucune donnée de flotte", empty(`Aucun plein importé pour ${user.company}. Les indicateurs apparaîtront après l’import de vos ravitaillements (la colonne client doit valoir « ${user.company} »). `,
    h("a", { href: "#/flotte/donnees" }, "Importer un fichier")));
  const budget = store(`budget:${user.companyId}`, null);
  const alerts = c.detectAnomalies(all, now, data.market);
  const companyMonth = c.totals(c.inMonth(all, thisMonth));
  if (budget && companyMonth.montant > budget) alerts.unshift({ gravite: "haute", probleme: "Budget mensuel dépassé", explication: `${eur(companyMonth.montant)} dépensés ce mois-ci pour un budget de ${eur(budget)}.`, action: "Arbitrer les pleins restants du mois ou réviser le budget." });
  const alertList = (list) => list.length ? h("ul", { class: "alerts" }, list.map((a) => h("li", { class: a.gravite },
    h("span", { class: `tag ${a.gravite}` }, a.gravite), h("div", {}, h("strong", {}, a.probleme), h("p", {}, a.explication), h("p", { class: "muted" }, a.action)))))
    : empty("Aucune alerte avec les données importées.");

  let content;
  if (tab === "donnees") {
    content = dataPanel({ refuels: all, errors, columns: c.COLUMNS,
      scope: `Seules les lignes du client « ${user.company} » sont conservées. Les données restent dans ce navigateur.`,
      onFile: (text) => {
        const res = c.readRefuels(text, now);
        const mine = res.refuels.filter((r) => r.client === user.company);
        errors = [...res.errors];
        if (res.refuels.length > mine.length) errors.push(`${res.refuels.length - mine.length} ligne(s) d’un autre client, non importées`);
        if (mine.length) save(key, mine);
        rerender();
      },
      onClear: () => { errors = []; save(key, []); rerender(); } });
  } else if (tab === "simulateur") {
    content = simulator(all);
  } else if (tab === "prix") {
    content = prices(scoped, rerender);
  } else if (!all.length) {
    content = needData();
  } else if (tab === "tableau") {
    const day = f.month === thisMonth ? Number(now.slice(8)) : 31;
    const t = c.totals(rows), prev = c.totals(c.inMonth(scoped, c.previousMonth(f.month), day));
    const vs = (a, b) => (prev.n && a != null ? `${signed(c.pct(a, b))} vs mois précédent${day < 31 ? " à date" : ""}` : "Pas de mois précédent comparable");
    const real = c.realizedSavings(rows), pot = c.potentialSavings(rows, data.market);
    const perMonth = [...c.groupBy(scoped, c.monthOf)].sort().slice(-12);
    content = [filters, h("div", { class: "kpis" },
      kpi("Dépenses carburant", eur(t.montant), vs(t.montant, prev.montant)),
      kpi("Budget disponible", budget ? eur(budget - companyMonth.montant) : "Non défini", budget ? `Mois en cours, flotte entière, sur ${eur(budget)}` : h("a", { href: "#/flotte/budget" }, "Définir un budget")),
      kpi("Consommation totale", `${n0(t.litres)} L`, vs(t.litres, prev.litres)),
      kpi("Prix moyen payé", perL(t.prix), vs(t.prix, prev.prix)),
      kpi("Économies réalisées", real ? eur(real.eur) : "Non calculable", real ? `Sur ${real.n} plein(s) avec prix de référence` : "Colonne prix_reference absente"),
      kpi("Économies potentielles", pot ? eur(pot.eur) : "Non calculable", pot ? `${pot.n} plein(s) comparés à la médiane actuelle du département` : "Code postal ou prix actuels manquants")),
    h("div", { class: "cols" },
      panel("Évolution des dépenses", bars(perMonth.map(([m, rs]) => ({ label: m, value: c.totals(rs).montant, text: eur(c.totals(rs).montant) })))),
      panel(`Alertes (${alerts.length})`, alertList(alerts.slice(0, 5)))),
    panel("Prévision à 7 jours", h("p", { class: "notice" }, FORECAST_MISSING))];
  } else if (tab === "budget") {
    const t = c.totals(c.inMonth(all, f.month));
    const breakdown = (keyFn) => table(["", "Pleins", "Litres", "Dépense", "Prix moyen"], [...c.groupBy(rows, keyFn)].map(([k, rs]) => [k, c.totals(rs)]).sort((a, b) => b[1].montant - a[1].montant).map(([k, x]) => [k, n0(x.n), n0(x.litres), eur(x.montant), perL(x.prix)]));
    content = [filters,
      panel("Budget mensuel",
        h("form", { class: "row", onsubmit: (e) => { e.preventDefault(); const v = Number(e.target.b.value); if (v > 0 && save(`budget:${user.companyId}`, v)) rerender(); } },
          h("label", { class: "field" }, h("span", {}, "Budget carburant par mois (€ TTC)"), h("input", { name: "b", type: "number", min: 1, step: "any", required: true, value: budget ?? "" })),
          h("button", { class: "btn primary" }, "Enregistrer")),
        budget ? [h("p", {}, `${f.month} : ${eur(t.montant)} dépensés sur ${eur(budget)} (${n0((t.montant / budget) * 100)} %).`),
          h("div", { class: `meter${t.montant > budget ? " over" : ""}` }, h("span", { style: `width:${Math.min(100, (t.montant / budget) * 100)}%` })),
          h("p", { class: t.montant > budget ? "bad" : "ok" }, t.montant > budget ? `Dépassement de ${eur(t.montant - budget)}` : `Reste ${eur(budget - t.montant)}`)]
          : empty("Aucun budget défini.")),
      h("div", { class: "cols" }, panel("Par véhicule", breakdown((r) => r.vehicule)), panel("Par carburant", breakdown((r) => r.carburant))),
      panel("Par période", table(["Mois", "Pleins", "Litres", "Dépense", "Prix moyen"], [...c.groupBy(scoped, c.monthOf)].sort().reverse().map(([m, rs]) => { const x = c.totals(rs); return [m, n0(x.n), n0(x.litres), eur(x.montant), perL(x.prix)]; })))];
  } else {
    const cons = new Map(c.consumptions(scoped).map((v) => [v.vehicule, v]));
    const q = h("input", { type: "search", placeholder: "Filtrer l’historique (véhicule, date, carburant…)", "aria-label": "Filtrer l’historique" });
    const histo = h("div", {});
    const draw = () => histo.replaceChildren(table(["Date", "Véhicule", "Carburant", "Litres", "Montant", "Prix/L", "Code postal"],
      [...rows].sort((a, b) => b.date.localeCompare(a.date))
        .filter((r) => `${date(r.date)} ${r.vehicule} ${r.carburant} ${r.cp ?? ""}`.toLowerCase().includes(q.value.toLowerCase()))
        .slice(0, 300).map((r) => [date(r.date), r.vehicule, r.carburant, n1(r.litres), eur(r.montant), perL(r.montant / r.litres), r.cp ?? "—"])));
    q.addEventListener("input", draw); draw();
    const byDept = [...c.groupBy(rows, (r) => c.deptOf(r.cp) ?? "Non renseigné")].map(([d, rs]) => ({ label: d, value: c.totals(rs).montant, text: eur(c.totals(rs).montant) })).sort((a, b) => b.value - a.value);
    content = [filters,
      panel("Comparaison des véhicules, du plus coûteux au moins coûteux", table(["Véhicule", "Dépense", "Litres", "Prix moyen", "L/100 km (médiane)", "Consommations anormales"],
        [...c.groupBy(rows, (r) => r.vehicule)].map(([v, rs]) => [v, c.totals(rs)]).sort((a, b) => b[1].montant - a[1].montant)
          .map(([v, x]) => [v, eur(x.montant), n0(x.litres), perL(x.prix), cons.get(v)?.n ? n1(cons.get(v).l100) : "km manquants",
            !(cons.get(v)?.n >= c.THRESHOLDS.minPleinsConso) ? "Historique insuffisant" : cons.get(v).abnormal.length ? h("span", { class: "tag haute" }, `${cons.get(v).abnormal.length} plein(s)`) : "Aucune"]))),
      h("div", { class: "cols" }, panel("Dépenses par département", bars(byDept)),
        panel("Alertes de consommation", alertList(alerts.filter((a) => a.type === "conso")))),
      panel("Historique des ravitaillements", q, histo)];
  }
  return shell(user, TABS, tab, content);
}

function prices(scoped, rerender) {
  const paid = [...c.groupBy(scoped.filter((r) => r.carburant === f.fuel), c.monthOf)].sort();
  const days = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
  const byDay = [...c.groupBy(scoped.filter((r) => r.carburant === f.fuel), (r) => new Date(r.date).getUTCDay())]
    .filter(([, rs]) => rs.length >= 5).map(([d, rs]) => [days[d], c.totals(rs)]).sort((a, b) => a[1].prix - b[1].prix);
  const fresh = data.stations.filter((s) => c.isFresh(s.prices[f.fuel]?.maj, Date.now(), 168) && s.region);
  const regional = [...c.groupBy(fresh, (s) => s.region)].map(([r, ss]) => [r, c.median(ss.map((s) => s.prices[f.fuel].price)), ss.length]).sort((a, b) => a[1] - b[1]);
  const trend = paid.length >= 2 ? c.pct(c.totals(paid.at(-1)[1]).prix, c.totals(paid.at(-2)[1]).prix) : null;
  return [
    h("div", { class: "filters" }, select("Carburant", f.fuel, c.FUELS, (v) => { f.fuel = v; rerender(); })),
    h("div", { class: "cols" },
      panel(`Historique du prix payé · ${f.fuel}`,
        paid.length ? [bars(paid.slice(-12).map(([m, rs]) => ({ label: m, value: c.totals(rs).prix, text: perL(c.totals(rs).prix) }))),
          trend != null && h("p", {}, `Tendance : ${signed(trend)} entre ${paid.at(-2)[0]} et ${paid.at(-1)[0]}.`)]
          : empty(`Aucun plein ${f.fuel} importé. Cet historique est calculé sur vos ravitaillements.`)),
      panel("Jours où votre flotte a payé le moins cher",
        byDay.length >= 2 ? [table(["Jour", "Prix moyen payé", "Pleins"], byDay.map(([d, x]) => [d, perL(x.prix), n0(x.n)])), h("p", { class: "muted" }, "Constat sur vos pleins passés, sans valeur de prévision.")]
          : empty("Il faut au moins 5 pleins sur deux jours de la semaine différents pour comparer."))),
    panel(`Comparaison régionale aujourd’hui · ${f.fuel}`,
      regional.length ? [table(["Région", "Prix médian", "Stations"], regional.map(([r, m, n]) => [r, perL(m), n0(n)])),
        h("p", { class: "muted" }, `Source : data.economie.gouv.fr, prix de moins de 7 jours, chargés le ${dateTime(data.loadedAt)}.`)]
        : empty("Prix actuels indisponibles.")),
    panel("Prévision à 7 jours, confiance et alertes de variation", h("p", { class: "notice" }, FORECAST_MISSING)),
  ];
}

function simulator(all) {
  const t = c.totals(all);
  const fields = [["vehicules", "Nombre de véhicules", new Set(all.map((r) => r.vehicule)).size || ""], ["km", "Kilométrage moyen (km / véhicule / mois)", ""], ["conso", "Consommation moyenne (L / 100 km)", ""], ["volume", "Volume mensuel de la flotte (L), si connu : remplace km × consommation", ""], ["prixActuel", "Prix moyen actuel (€/L)", t.prix ? t.prix.toFixed(3) : ""], ["prixCible", "Prix cible (€/L)", ""], ["pleinsParMois", "Pleins par véhicule et par mois", ""]];
  const out = h("div", { "aria-live": "polite" });
  const form = h("form", { class: "form-grid" }, fields.map(([name, label, value]) =>
    h("label", { class: "field" }, h("span", {}, label), h("input", { name, type: "number", min: 0, step: "any", value }))));
  const calc = () => {
    const r = c.simulate(Object.fromEntries(fields.map(([n]) => [n, Number(form.elements[n].value)])));
    out.replaceChildren(r ? h("div", { class: "kpis" },
      kpi("Dépenses actuelles", `${eur(r.actuel)} / mois`, `${n0(r.litres)} L`), kpi("Dépenses optimisées", `${eur(r.optimise)} / mois`),
      kpi("Économie mensuelle", eur(r.mensuel), r.mensuel < 0 ? "Le prix cible est supérieur au prix actuel" : r.parPlein != null && `${n1(r.parPlein)} € par plein`),
      kpi("Économie annuelle", eur(r.annuel), "À prix et volumes constants"), kpi("Pourcentage d’économie", `${n1(r.pourcent)} %`))
      : empty("Renseignez le nombre de véhicules, les deux prix, et soit le volume, soit le kilométrage et la consommation."));
  };
  form.addEventListener("input", calc); calc();
  return panel("Simulateur d’économies", form, out,
    h("p", { class: "muted" }, "Formules : volume = véhicules × km × consommation ÷ 100 (sauf volume saisi) · dépense = volume × prix · économie = volume × (prix actuel − prix cible). Estimation théorique."));
}
