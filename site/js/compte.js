// Comptes : écran de sélection des profils, connexion, et « Mon compte » (prénom, nom, photo).
import { h, avatar, fullName, logo } from "./ui.js";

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
  try { user = await api("GET", "/api/moi"); } catch { user = null; }
}
export async function logout() {
  await api("POST", "/api/deconnexion", {});
  user = null;
}

function askPassword(account) {
  const creating = account.aCreerMotDePasse;
  const error = h("p", { class: "form-error", role: "alert" });
  const input = h("input", { type: "password", required: true, minlength: creating ? 8 : null, autocomplete: creating ? "new-password" : "current-password" });
  const dialog = h("dialog", { class: "login-dialog", "aria-labelledby": "login-title" },
    h("form", { onsubmit: async (e) => {
      e.preventDefault();
      error.textContent = "";
      try {
        user = await api("POST", "/api/connexion", { id: account.id, motDePasse: input.value });
        dialog.close();
        location.hash = `#/${user.route}`;
      } catch (err) { error.textContent = err.message; }
    } },
      avatar(account, "lg"),
      h("h2", { id: "login-title" }, fullName(account)),
      h("p", { class: "muted" }, account.roleLabel),
      h("label", { class: "field" }, h("span", {}, creating ? "Première connexion : choisissez un mot de passe (8 caractères minimum)" : "Mot de passe"), input),
      error,
      h("div", { class: "dialog-actions" },
        h("button", { class: "btn", type: "button", onclick: () => dialog.close() }, "Annuler"),
        h("button", { class: "btn primary" }, creating ? "Créer et entrer" : "Se connecter"))));
  dialog.addEventListener("close", () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

export function home() {
  const grid = h("div", { class: "profiles" });
  const fill = () => api("GET", "/api/comptes").then(
    (accounts) => grid.replaceChildren(...accounts.map((a) => h("button", { type: "button", class: "profile-card",
      onclick: () => (user?.id === a.id ? (location.hash = `#/${user.route}`) : askPassword(a)) },
      avatar(a, "xl"), h("span", { class: "profile-role" }, a.roleLabel), h("span", { class: "profile-name" }, fullName(a))))),
    (err) => grid.replaceChildren(h("div", { class: "notice", role: "alert" }, err.message)));
  fill();
  return h("main", { class: "home" }, h("h1", { class: "sr-only" }, "Choisir un profil"), grid);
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
    h("button", { class: "btn primary", type: "button", onclick: () => card.replaceChildren(editor(view)) }, "Modifier mon profil"));
  view();
  return h("div", { class: "account" },
    h("header", { class: "desk-head" }, logo(),
      h("a", { class: "btn push", href: `#/${user.route}` }, "Retour à mon espace"),
      h("a", { class: "btn", href: "#/deconnexion" }, "Se déconnecter")),
    h("main", {}, card));
}
