// Stations réelles (data.economie.gouv.fr), au format attendu par l'application compilée.
(() => {
  const FUELS = { Gazole: "gazole", "SP95-E10": "e10", SP98: "sp98", E85: "e85", GPLc: "gplc" };
  const select = ["id", "adresse", "cp", "ville", "pop", "geom", "horaires", "horaires_automate_24_24",
    ...Object.values(FUELS).flatMap(k => [k + "_prix", k + "_maj", k + "_rupture_type"])].join(",");
  const paris = { timeZone: "Europe/Paris" };
  const fmt = new Intl.DateTimeFormat("fr-FR", { ...paris, dateStyle: "short", timeStyle: "short" });

  // Ouverte maintenant ? Sans horaires exploitables, on ne masque pas la station.
  function isOpen(raw) {
    let days;
    try { days = [].concat(JSON.parse(raw).jour); } catch { return true; }
    const now = new Date();
    const name = now.toLocaleDateString("fr-FR", { ...paris, weekday: "long" });
    const day = days.find(d => d && (d["@nom"] || "").toLowerCase() === name);
    if (!day) return true;
    if (day["@ferme"] === "1") return false;
    const slots = [].concat(day.horaire || []);
    if (!slots.length) return true;
    const t = now.toLocaleTimeString("fr-FR", { ...paris, hour: "2-digit", minute: "2-digit" }).replace(":", ".");
    return slots.some(s => {
      const a = s["@ouverture"], b = s["@fermeture"];
      return a >= b || (t >= a && t < b);
    });
  }

  function station(r) {
    const prices = {}, ruptures = [];
    for (const [label, k] of Object.entries(FUELS)) {
      if (r[k + "_prix"] != null) prices[label] = { price: r[k + "_prix"], updatedAt: r[k + "_maj"] ? fmt.format(new Date(r[k + "_maj"])) : "—" };
      if (r[k + "_rupture_type"] === "temporaire") ruptures.push(label);
    }
    const automate24h = r.horaires_automate_24_24 === "Oui";
    return {
      id: r.id, name: "Station " + (r.adresse || r.ville || r.id),
      address: r.adresse || "", city: r.ville || "", postalCode: r.cp || "",
      typeVoie: r.pop === "A" ? "Autoroute" : "Route",
      lat: r.geom.lat, lng: r.geom.lon, distanceKm: 0, automate24h,
      isOpenNow: automate24h || isOpen(r.horaires), prices, ruptures
    };
  }

  const rad = d => d * Math.PI / 180;
  function distanceKm(a, b) {
    const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
      Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(h));
  }

  window.__stations = [];
  // Une recherche porte sur toute la France ; sinon, rayon autour du dépôt.
  window.__inZone = (s, query, depot, radiusKm) => {
    s.distanceKm = distanceKm(depot, s);
    return query
      ? [s.city, s.postalCode, s.name, s.address].some(v => v.toLowerCase().includes(query))
      : s.distanceKm <= radiusKm;
  };
  window.__stationsReady = fetch("https://data.economie.gouv.fr/api/explore/v2.1/catalog/datasets/prix-des-carburants-en-france-flux-instantane-v2/exports/json?select=" + select)
    .then(res => { if (!res.ok) throw new Error(res.status); return res.json(); })
    .then(rows => { for (const r of rows) if (r.geom) window.__stations.push(station(r)); });
})();
