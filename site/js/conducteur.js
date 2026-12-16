// Espace conducteur : « où faire le plein au meilleur prix maintenant ? »
import { FUELS, distanceKm, recommendable, median, isFresh } from "./calc.js";
import { h, perL, n1, dateTime, store, save, logo, avatar } from "./ui.js";
import * as data from "./stations.js";
import { current } from "./compte.js";

const state = {
  fuel: "Gazole", radius: 5, sun: false,
  place: null, // { lat, lng, label }
  status: "loading", geo: "", view: "liste", selected: null,
};
let root, map, mapBox, markers;
// Préférences propres à chaque compte.
const pref = (name) => `conducteur.${name}:${current().id}`;

const gps = (s) => `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`;

function locate() {
  state.geo = "Localisation en cours…"; render();
  if (!navigator.geolocation) { state.geo = "Localisation indisponible : saisissez une ville ou une adresse."; return render(); }
  navigator.geolocation.getCurrentPosition(
    (p) => { state.place = { lat: p.coords.latitude, lng: p.coords.longitude, label: "Ma position" }; state.geo = ""; state.selected = null; render(); center(); },
    () => { state.geo = "Position non disponible : saisissez une ville ou une adresse."; render(); },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
}

async function search(q) {
  if (!q.trim()) return;
  state.geo = "Recherche de l’adresse…"; render();
  try {
    const res = await fetch(`https://data.geopf.fr/geocodage/search?limit=1&q=${encodeURIComponent(q)}`);
    if (!res.ok) throw new Error(res.status);
    const f = (await res.json()).features[0];
    if (!f) { state.geo = `Aucune adresse trouvée pour « ${q} ».`; return render(); }
    state.place = { lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], label: f.properties.label };
    state.geo = ""; state.selected = null; render(); center();
  } catch { state.geo = "Recherche d’adresse indisponible. Réessayez."; render(); }
}

function refresh(force) {
  state.status = data.stations.length ? "ready" : "loading"; render();
  data.load(force).then(() => { state.status = "ready"; drawMarkers(); render(); },
    () => { state.status = "error"; render(); });
}

function center() { if (map && state.place) map.setView([state.place.lat, state.place.lng], 12); }

function drawMarkers() {
  if (!map) return;
  markers.clearLayers();
  for (const s of data.stations) {
    const p = s.prices[state.fuel], out = s.ruptures.includes(state.fuel);
    L.circleMarker([s.lat, s.lng], { radius: 7, weight: 1.5, color: "#fff", fillOpacity: 0.9,
      fillColor: out ? "#111827" : !p ? "#9CA3AF" : recommendable(s, state.fuel, Date.now()) ? "#067647" : "#B54708" })
      .on("click", () => { state.selected = s.id; state.view = "liste"; render(); window.scrollTo(0, 0); })
      .addTo(markers);
  }
}

function showMap() {
  state.view = "carte"; render();
  if (!window.L) { mapBox.textContent = "La carte n’a pas pu se charger. La liste reste disponible."; return; }
  if (!map) {
    map = L.map(mapBox, { preferCanvas: true }).setView([46.6, 2.5], 6);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(map);
    markers = L.layerGroup().addTo(map);
    drawMarkers(); center();
  }
  requestAnimationFrame(() => map.invalidateSize());
}

function availability(s) {
  if (s.ruptures.includes(state.fuel)) return ["bad", `Rupture de ${state.fuel}`];
  const p = s.prices[state.fuel];
  if (!p) return ["unknown", `${state.fuel} : disponibilité inconnue`];
  if (!isFresh(p.maj, Date.now())) return ["warn", "Prix de plus de 24 h, à vérifier"];
  return ["ok", `${state.fuel} disponible`];
}
const openClass = { open: "ok", closed: "bad", unknown: "unknown" };

function card(s, title, zoneMedian) {
  const p = s.prices[state.fuel], [cls, txt] = availability(s);
  const gain = p && zoneMedian != null ? (zoneMedian - p.price) * 50 : null;
  return h("article", { class: "best" },
    h("div", { class: "best-title" }, title),
    p ? h("div", { class: "best-price" }, perL(p.price)) : h("div", { class: "best-price none" }, "Prix non renseigné"),
    h("div", { class: "best-km" }, `à ${n1(s.km)} km à vol d’oiseau`),
    h("div", { class: "best-addr" }, `${s.address}, ${s.cp} ${s.city}`),
    h("ul", { class: "best-facts" },
      h("li", { class: cls }, txt),
      h("li", { class: openClass[s.open.state] }, s.open.label),
      p && h("li", {}, `Mis à jour le ${dateTime(p.maj)}`),
      gain > 0.5 && h("li", { class: "ok" }, `≈ ${n1(gain)} € d’économie sur 50 L (par rapport au prix médian de la zone)`)),
    h("a", { class: "gps", href: gps(s), target: "_blank", rel: "noreferrer" }, "Lancer le GPS"));
}

function body() {
  if (state.status === "error") return h("div", { class: "drv-msg" }, h("p", {}, "Impossible de charger les prix."),
    h("button", { class: "big", type: "button", onclick: () => refresh(true) }, "Réessayer"));
  if (state.status === "loading") return h("p", { class: "drv-msg", role: "status" }, "Chargement des prix…");
  if (!state.place) return h("p", { class: "drv-msg" }, "Activez votre position ou saisissez une ville pour voir la station la moins chère.");
  const now = Date.now();
  const near = data.stations.map((s) => ({ ...s, km: distanceKm(state.place, s) }))
    .filter((s) => s.km <= state.radius || s.id === state.selected);
  const good = near.filter((s) => recommendable(s, state.fuel, now))
    .sort((a, b) => a.prices[state.fuel].price - b.prices[state.fuel].price || a.km - b.km);
  const med = median(good.map((s) => s.prices[state.fuel].price));
  const chosen = near.find((s) => s.id === state.selected) || good[0];
  const rank = (s) => (recommendable(s, state.fuel, now) ? 0 : s.prices[state.fuel] ? 1 : 2);
  const rest = near.filter((s) => s !== chosen)
    .sort((a, b) => rank(a) - rank(b) || (a.prices[state.fuel]?.price ?? 9) - (b.prices[state.fuel]?.price ?? 9));
  return [
    chosen ? card(chosen, chosen === good[0] ? "La moins chère autour de vous" : "Station sélectionnée", med)
      : h("p", { class: "drv-msg" }, `Aucune station ouverte avec un prix ${state.fuel} de moins de 24 h dans ${state.radius} km. Élargissez la distance.`),
    rest.length > 0 && h("h2", { class: "drv-h" }, `Autres stations (${rest.length})`),
    h("ul", { class: "drv-list" }, rest.slice(0, 60).map((s) => {
      const p = s.prices[state.fuel], [cls, txt] = availability(s);
      return h("li", {}, h("button", { type: "button", onclick: () => { state.selected = s.id; render(); window.scrollTo(0, 0); } },
        h("span", { class: "li-price" }, p ? perL(p.price) : "—"),
        h("span", { class: "li-info" }, h("strong", {}, `${n1(s.km)} km · ${s.city}`),
          h("span", {}, s.address), h("span", { class: cls }, txt), h("span", { class: openClass[s.open.state] }, s.open.label))));
    })),
  ];
}

function render() {
  if (!root?.isConnected) return;
  const q = root.querySelector("#drv-q")?.value ?? "";
  root.className = state.sun ? "drv sun" : "drv";
  root.replaceChildren(
    h("header", { class: "drv-head" }, logo(),
      h("button", { type: "button", "aria-pressed": String(state.sun), onclick: () => { state.sun = !state.sun; save(pref("soleil"), state.sun); render(); } }, "Plein soleil"),
      h("a", { href: "#/deconnexion" }, "Quitter"),
      h("a", { class: "drv-me", href: "#/compte", "aria-label": "Mon compte" }, avatar(current()))),
    h("div", { class: "drv-controls" },
      h("button", { class: "big", type: "button", onclick: locate }, "Autour de moi"),
      h("form", { role: "search", onsubmit: (e) => { e.preventDefault(); search(e.target.q.value); } },
        h("input", { id: "drv-q", name: "q", type: "search", value: q, placeholder: "Ville ou adresse", "aria-label": "Ville ou adresse" }),
        h("button", { type: "submit" }, "OK")),
      h("p", { class: "drv-where", role: "status" }, state.geo || (state.place ? `Position : ${state.place.label}` : "Position non définie")),
      h("div", { class: "chips", role: "group", "aria-label": "Carburant" }, FUELS.map((f) =>
        h("button", { type: "button", "aria-pressed": String(f === state.fuel), onclick: () => { state.fuel = f; state.selected = null; save(pref("fuel"), f); drawMarkers(); render(); } }, f))),
      h("div", { class: "chips", role: "group", "aria-label": "Distance maximale" }, [3, 5, 10, 25].map((r) =>
        h("button", { type: "button", "aria-pressed": String(r === state.radius), onclick: () => { state.radius = r; save(pref("radius"), r); render(); } }, `${r} km`))),
      h("div", { class: "seg" },
        h("button", { type: "button", "aria-pressed": String(state.view === "liste"), onclick: () => { state.view = "liste"; render(); } }, "Stations"),
        h("button", { type: "button", "aria-pressed": String(state.view === "carte"), onclick: showMap }, "Carte"))),
    h("div", { class: "drv-body", hidden: state.view !== "liste" }, body(),
      data.loadedAt && h("p", { class: "drv-src" }, `Source : data.economie.gouv.fr, chargé le ${dateTime(data.loadedAt)}. `,
        h("button", { type: "button", onclick: () => refresh(true) }, "Actualiser"))),
    h("div", { class: "drv-map", hidden: state.view !== "carte" },
      h("p", { class: "drv-legend" }, `${data.stations.length.toLocaleString("fr-FR")} stations · vert : prix de moins de 24 h · orange : prix ancien ou station fermée · noir : rupture · gris : inconnu`),
      mapBox));
}

export function conducteur() {
  root = h("div", {});
  mapBox ??= h("div", { class: "map" });
  state.view = "liste";
  state.fuel = store(pref("fuel"), "Gazole"); state.radius = store(pref("radius"), 5); state.sun = store(pref("soleil"), false);
  queueMicrotask(() => { refresh(false); if (!state.place) locate(); });
  return root;
}
