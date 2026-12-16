// Comptes : écran de sélection des profils, connexion, et « Mon compte » (prénom, nom, photo).
import { h, avatar, fullName, logo } from "./ui.js";
import { groupBy } from "./calc.js";

async function api(method, path, body) {
  let res;
  try {
    res = await fetch(path, { method, headers: body && { "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
  } catch { throw new Error("Serveur injoignable. Vérifiez qu’il est lancé (node server.mjs)."); }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) {
    const e = new Error(data?.erreur || "Serveur indisponible. L’application doit être lancée avec « node server.mjs ».");
    e.status = res.status;
    throw e;
  }
  return data;
}

let user = null;
export const current = () => user;
export async function loadSession() {
  try {
    user = await api("GET", "/api/moi");
    localStorage.setItem(lastKey(user.route), user.id);
  } catch { /* non connecté, ou stockage bloqué */ }
}
export async function logout() {
  await api("POST", "/api/deconnexion", {});
  user = null;
}

// Changement de compte : on recharge la page pour qu'aucun état en mémoire ne passe d'une personne à l'autre.
function enter(account) {
  location.hash = `#/${account.route}`;
  location.reload();
}
async function connect(account) {
  if (user?.id === account.id) return void (location.hash = `#/${user.route}`);
  try {
    enter(await api("POST", "/api/connexion", { id: account.id }));
  } catch (err) { alert(err.message); }
}

function chooseAccount(accounts) {
  const dialog = h("dialog", { class: "account-dialog", "aria-labelledby": "choose-title" },
    h("h2", { id: "choose-title" }, accounts[0].roleLabel),
    h("p", { class: "muted" }, "Qui êtes-vous ?"),
    h("div", { class: "account-list" }, accounts.map((a) => h("button", { type: "button", onclick: () => connect(a) }, avatar(a), h("span", {}, fullName(a))))),
    h("div", { class: "dialog-actions" }, h("button", { class: "btn", type: "button", onclick: () => dialog.close() }, "Annuler")));
  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

// Dernier compte utilisé sur cet appareil, par métier : sert seulement à choisir le nom affiché sur la carte.
const lastKey = (route) => `routalis:dernier:${route}`;
function profileCard(accounts) {
  let last = null;
  try { last = localStorage.getItem(lastKey(accounts[0].route)); } catch { /* stockage bloqué */ }
  const shown = accounts.find((a) => a.id === last) ?? accounts[0], others = accounts.length - 1;
  return h("button", { type: "button", class: "profile-card", onclick: () => (others ? chooseAccount(accounts) : connect(shown)) },
    avatar(shown, "xl"), h("span", { class: "profile-role" }, shown.roleLabel),
    h("span", { class: "profile-name" }, fullName(shown), others > 0 && ` · +${others} compte${others > 1 ? "s" : ""}`));
}

export function home() {
  const grid = h("div", { class: "profiles" });
  api("GET", "/api/comptes").then(
    (accounts) => {
      const byRoute = groupBy(accounts, (a) => a.route);
      grid.replaceChildren(...[...byRoute.values()].map(profileCard));
    },
    (err) => grid.replaceChildren(h("div", { class: "notice", role: "alert" }, err.message)));
  return h("main", { class: "home" }, h("h1", { class: "sr-only" }, "Choisir un profil"), grid);
}

function newAccountForm(done) {
  const prenom = h("input", { required: true, maxlength: 60 }), nom = h("input", { required: true, maxlength: 60 });
  const error = h("p", { class: "form-error", role: "alert" });
  return h("form", { class: "account-form", onsubmit: async (e) => {
    e.preventDefault();
    error.textContent = "";
    try { enter(await api("POST", "/api/comptes", { prenom: prenom.value, nom: nom.value })); }
    catch (err) { error.textContent = err.message; }
  } },
    h("h2", {}, `Nouveau compte · ${user.roleLabel}`),
    h("label", { class: "field" }, h("span", {}, "Prénom"), prenom),
    h("label", { class: "field" }, h("span", {}, "Nom"), nom),
    error,
    h("div", { class: "dialog-actions" }, h("button", { class: "btn", type: "button", onclick: done }, "Annuler"), h("button", { class: "btn primary" }, "Créer le compte")));
}

const SIZE = 512;
function loadImage(file) {
  return new Promise((ok, ko) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); ok(img); };
    img.onerror = () => { URL.revokeObjectURL(url); ko(new Error("Ce fichier n’est pas une image lisible. Essayez un JPEG ou un PNG.")); };
    img.src = url;
  });
}

function editor(done) {
  let photo; // undefined : inchangée · null : à supprimer · Image : nouvelle, à recadrer
  const prenom = h("input", { value: user.prenom, required: true, maxlength: 60, autocomplete: "given-name" });
  const nom = h("input", { value: user.nom, required: true, maxlength: 60, autocomplete: "family-name" });
  const error = h("p", { class: "form-error", role: "alert" });
  const canvas = h("canvas", { width: SIZE, height: SIZE, class: "avatar xl", "aria-label": "Aperçu de la nouvelle photo" });
  const range = (min, max, value) => h("input", { type: "range", min, max, step: 0.01, value, oninput: draw });
  const zoom = range(1, 3, 1), x = range(0, 1, 0.5), y = range(0, 1, 0.5);
  const slider = (label, el) => h("label", { class: "field" }, h("span", {}, label), el);
  function draw() {
    const side = Math.min(photo.naturalWidth, photo.naturalHeight) / zoom.value;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.drawImage(photo, (photo.naturalWidth - side) * x.value, (photo.naturalHeight - side) * y.value, side, side, 0, 0, SIZE, SIZE);
  }
  const preview = h("div", { class: "photo-edit" });
  const file = h("input", { type: "file", accept: "image/*", hidden: true, onchange: async () => {
    const f = file.files[0];
    file.value = "";
    if (!f) return;
    error.textContent = "";
    try {
      photo = await loadImage(f);
      zoom.value = 1; x.value = 0.5; y.value = 0.5;
      draw(); show();
    } catch (err) { error.textContent = err.message; }
  } });
  function show() {
    const has = photo ? true : photo === undefined && !!user.photo;
    preview.replaceChildren(
      photo ? canvas : avatar({ ...user, photo: photo === null ? null : user.photo }, "xl"),
      photo ? h("div", { class: "crop" }, slider("Zoom", zoom), slider("Position horizontale", x), slider("Position verticale", y)) : "",
      h("div", { class: "photo-actions" },
        h("button", { class: "btn", type: "button", onclick: () => file.click() }, has ? "Remplacer la photo" : "Ajouter une photo"),
        has ? h("button", { class: "btn danger", type: "button", onclick: () => { photo = null; show(); } }, "Supprimer la photo") : ""));
  }
  show();
  const submit = h("button", { class: "btn primary" }, "Enregistrer");
  return h("form", { class: "account-form", onsubmit: async (e) => {
    e.preventDefault();
    error.textContent = ""; submit.disabled = true;
    try {
      user = await api("PUT", "/api/moi", { prenom: prenom.value, nom: nom.value,
        photo: photo === undefined || photo === null ? photo : canvas.toDataURL("image/jpeg", 0.85) });
      done();
    } catch (err) {
      if (err.status === 401) { user = null; location.hash = "#/"; return; }
      error.textContent = err.message; submit.disabled = false;
    }
  } }, preview, file,
    h("label", { class: "field" }, h("span", {}, "Prénom"), prenom),
    h("label", { class: "field" }, h("span", {}, "Nom"), nom),
    error,
    h("div", { class: "dialog-actions" }, h("button", { class: "btn", type: "button", onclick: done }, "Annuler"), submit));
}

export function account() {
  const card = h("div", { class: "account-card" });
  const view = () => card.replaceChildren(avatar(user, "xl"), h("h1", {}, fullName(user)), h("p", { class: "muted" }, user.roleLabel),
    h("div", { class: "dialog-actions" },
      h("button", { class: "btn primary", type: "button", onclick: () => card.replaceChildren(editor(view)) }, "Modifier mon profil"),
      h("button", { class: "btn", type: "button", onclick: () => card.replaceChildren(newAccountForm(view)) }, "Ajouter une personne sur ce métier")));
  view();
  return h("div", { class: "account" },
    h("header", { class: "desk-head" }, logo(),
      h("a", { class: "btn push", href: `#/${user.route}` }, "Retour à mon espace"),
      h("a", { class: "btn", href: "#/deconnexion" }, "Se déconnecter")),
    h("main", {}, card));
}
