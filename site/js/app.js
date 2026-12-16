// Routeur : la session serveur dit qui est connecté, et son rôle décide de l'espace affiché.
import * as data from "./stations.js";
import { current, loadSession, logout, home, account } from "./compte.js";
import { conducteur } from "./conducteur.js";
import { flotte } from "./flotte.js";
import { portefeuille } from "./portefeuille.js";

const root = document.getElementById("root");

function render() {
  const [route, tab, param] = location.hash.replace(/^#\/?/, "").split("/");
  if (route === "deconnexion") {
    return void logout().then(() => location.replace("#/"), (e) => { alert(e.message); history.back(); });
  }
  const user = current();
  if (!route || !user) {
    if (route) return location.replace("#/");
    document.title = "Routalis";
    return root.replaceChildren(home());
  }
  if (route === "compte") { document.title = "Routalis · Mon compte"; return root.replaceChildren(account()); }
  if (route !== user.route) return location.replace(`#/${user.route}`); // garde de rôle
  document.title = `Routalis · ${user.roleLabel}`;
  let decoded = "";
  try { decoded = decodeURIComponent(param ?? ""); } catch { /* URL mal formée */ }
  root.replaceChildren(user.route === "conducteur" ? conducteur()
    : user.route === "flotte" ? flotte(user, tab, render)
    : portefeuille(user, tab, decoded, render));
  // Les espaces de bureau comparent aux prix du marché : on réaffiche quand ils arrivent.
  if (user.route !== "conducteur" && !data.loadedAt) data.load().then(render, () => {});
}

await loadSession();
addEventListener("hashchange", render);
render();
