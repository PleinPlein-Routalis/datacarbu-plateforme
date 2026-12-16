// Session de démonstration et routeur : le rôle décide de l'espace affiché.
// Contrôle côté navigateur uniquement. L'autorisation réelle doit être faite par l'API (voir docs/integrations.md).
import { h, logo } from "./ui.js";
import * as data from "./stations.js";
import { conducteur } from "./conducteur.js";
import { flotte } from "./flotte.js";
import { portefeuille } from "./portefeuille.js";

const USERS = [
  { id: "u-mehdi", name: "Mehdi Benali", route: "conducteur", roleLabel: "Conducteur messagerie", company: "Messagerie Sud PME", companyId: "comp-messagerie" },
  { id: "u-claire", name: "Claire Martin", route: "flotte", roleLabel: "Gestionnaire de flotte", company: "Transports Martin BTP", companyId: "comp-martin" },
  { id: "u-thomas", name: "Thomas Girard", route: "portefeuille", roleLabel: "Chargé de clientèle", company: "Routalis · Portefeuille Sud-Est", companyId: "routalis" },
];

const root = document.getElementById("root");
const KEY = "routalis:session";
const current = () => USERS.find((u) => u.id === sessionStorage.getItem(KEY));

function login() {
  return h("main", { class: "login" }, h("div", { class: "login-card" }, logo(),
    h("h1", {}, "Connexion à Routalis"),
    h("p", { class: "muted" }, "Démonstration : choisissez un profil. Chaque profil ouvre son propre espace."),
    h("div", { class: "profiles" }, USERS.map((u) => h("button", { type: "button", onclick: () => { sessionStorage.setItem(KEY, u.id); location.hash = `#/${u.route}`; } },
      h("span", { class: "muted" }, u.roleLabel), h("strong", {}, u.name), h("span", {}, u.company))))));
}

function render() {
  const [route, tab, param] = location.hash.replace(/^#\/?/, "").split("/");
  if (route === "deconnexion") { sessionStorage.removeItem(KEY); return location.replace("#/"); }
  const user = current();
  if (!user) { if (route) return location.replace("#/"); return root.replaceChildren(login()); }
  if (route !== user.route) return location.replace(`#/${user.route}`); // garde de rôle
  document.title = `Routalis · ${user.roleLabel}`;
  let decoded = "";
  try { decoded = decodeURIComponent(param ?? ""); } catch { /* URL mal formée */ }
  root.replaceChildren(user.route === "conducteur" ? conducteur()
    : user.route === "flotte" ? flotte(user, tab, render)
    : portefeuille(user, tab, decoded, render));
}

addEventListener("hashchange", render);
render();
// Les espaces de bureau comparent aux prix du marché : on rafraîchit quand ils arrivent.
addEventListener("hashchange", preload);
function preload() {
  const u = current();
  if (u && u.route !== "conducteur" && !data.loadedAt) data.load().then(render, () => {});
}
preload();
