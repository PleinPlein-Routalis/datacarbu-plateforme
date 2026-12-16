// Aides d'interface partagées. Tout texte passe par des nœuds texte : aucune donnée n'est injectée en HTML.

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "value" || k === "checked" || k === "selected") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...children.flat(Infinity).filter((c) => c != null && c !== false));
  if (tag === "select" && "value" in attrs) el.value = attrs.value;
  return el;
}

const nf = (d) => new Intl.NumberFormat("fr-FR", { minimumFractionDigits: d, maximumFractionDigits: d });
export const eur = (x) => (x == null ? "—" : `${nf(0).format(x)} €`);
export const perL = (x) => (x == null ? "—" : `${nf(3).format(x)} €/L`);
export const n0 = (x) => nf(0).format(x);
export const n1 = (x) => nf(1).format(x);
export const signed = (x) => (x == null ? null : `${x > 0 ? "+" : ""}${nf(1).format(x)} %`);
export const dateTime = (ms) => (ms == null ? "date inconnue" : new Date(ms).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }));
export const date = (iso) => new Date(iso).toLocaleDateString("fr-FR");
export const today = () => new Date().toLocaleDateString("sv-SE");

export function store(key, fallback) {
  try { return JSON.parse(localStorage.getItem(`routalis:${key}`)) ?? fallback; } catch { return fallback; }
}
export function save(key, value) {
  try { localStorage.setItem(`routalis:${key}`, JSON.stringify(value)); return true; }
  catch { alert("Impossible d’enregistrer dans ce navigateur (stockage plein ou bloqué)."); return false; }
}

export const fullName = (u) => `${u.prenom} ${u.nom}`;
export function avatar(u, size = "") {
  const cls = `avatar ${size}`.trim();
  return u.photo
    ? h("img", { class: cls, src: u.photo, alt: "" })
    : h("span", { class: cls, "aria-hidden": "true" }, (u.prenom[0] + u.nom[0]).toUpperCase());
}

export const logo = () => h("span", { class: "logo" }, h("span", { class: "logo-mark" }, "P"), "Plein", h("b", {}, "Plein."));
export const panel = (title, ...body) => h("section", { class: "panel" }, title && h("h2", {}, title), body);
export const empty = (...body) => h("p", { class: "empty" }, body);
export const kpi = (label, value, note) =>
  h("div", { class: "kpi" }, h("div", { class: "kpi-label" }, label), h("div", { class: "kpi-value" }, value), note && h("div", { class: "kpi-note" }, note));

export function table(headers, rows) {
  if (!rows.length) return empty("Aucune ligne pour cette sélection.");
  return h("div", { class: "table-wrap" }, h("table", {},
    h("thead", {}, h("tr", {}, headers.map((t) => h("th", { scope: "col" }, t)))),
    h("tbody", {}, rows.map((r) => h("tr", {}, r.map((c) => h("td", {}, c)))))));
}

/** Barres horizontales : [{ label, value, text }]. */
export function bars(items) {
  if (!items.length) return empty("Pas encore de données.");
  const max = Math.max(...items.map((i) => i.value)) || 1;
  return h("div", { class: "bars" }, items.map((i) => h("div", { class: "bar-row" },
    h("span", { class: "bar-label" }, i.label),
    h("span", { class: "bar-track" }, h("span", { class: "bar-fill", style: `width:${(i.value / max) * 100}%` })),
    h("span", { class: "bar-value" }, i.text))));
}

export function select(label, value, options, onchange) {
  return h("label", { class: "field" }, h("span", {}, label),
    h("select", { value, onchange: (e) => onchange(e.target.value) },
      options.map((o) => { const [v, t] = Array.isArray(o) ? o : [o, o]; return h("option", { value: v, selected: v === value }, t); })));
}

/** Bandeau + navigation par onglets des espaces de bureau. */
export function shell(user, tabs, active, content) {
  return h("div", { class: "desk" },
    h("header", { class: "desk-head" }, logo(),
      h("a", { class: "who", href: "#/compte", title: "Mon compte" },
        h("span", { class: "who-text" }, h("strong", {}, fullName(user)), h("span", {}, `${user.roleLabel} · ${user.company}`)), avatar(user)),
      h("a", { class: "btn", href: "#/deconnexion" }, "Changer de profil")),
    h("nav", { class: "tabs", "aria-label": "Navigation principale" },
      tabs.map(([id, label]) => h("a", { href: `#/${user.route}/${id}`, "aria-current": id === active ? "page" : null }, label))),
    h("main", { class: "desk-main" }, content));
}

/** Import / export / suppression du fichier de pleins (gestionnaire et chargé de clientèle). */
export function dataPanel({ refuels, errors, columns, onFile, onClear, scope }) {
  const template = `${columns.join(";")}\n`;
  return panel("Données de ravitaillement",
    h("p", {}, `${n0(refuels.length)} plein(s) importé(s). ${scope}`),
    h("label", { class: "field" }, h("span", {}, "Importer un fichier CSV (remplace l’import précédent)"),
      h("input", { type: "file", accept: ".csv,text/csv", onchange: async (e) => { const f = e.target.files[0]; if (f) onFile(await f.text()); } })),
    errors.length > 0 && h("div", { class: "notice warn", role: "alert" },
      h("strong", {}, `${errors.length} ligne(s) non importée(s) :`),
      h("ul", {}, errors.slice(0, 15).map((e) => h("li", {}, e)))),
    h("h3", {}, "Format attendu"),
    h("p", { class: "muted" }, "Une ligne par plein, séparateur « ; » ou « , ». Obligatoires : client, date (JJ/MM/AAAA), vehicule, carburant (Gazole, SP95, SP95-E10, SP98, E85, GPLc), litres, montant (€ TTC). Facultatives : code_postal (comparaison au département), km (compteur, pour la consommation), prix_reference (€/L, pour les économies réalisées)."),
    h("div", { class: "row" },
      h("a", { class: "btn", download: "modele-pleins.csv", href: `data:text/csv;charset=utf-8,${encodeURIComponent(template)}` }, "Télécharger le modèle"),
      refuels.length > 0 && h("button", { class: "btn danger", type: "button", onclick: () => { if (confirm("Supprimer tous les pleins importés dans ce navigateur ?")) onClear(); } }, "Supprimer les données importées")));
}
