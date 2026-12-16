import type { Borne, Itineraire } from "@/lib/api";
import type { Place } from "@/lib/geocode";
import { dateTime, n1 } from "@/lib/format";
import { disponibilite } from "./disponibilite";

type Table = { titre: string; fichier: string; sousTitre: string; colonnes: string[]; lignes: string[][] };

const oui = (v: boolean | null) => (v === null ? "Non renseigné" : v ? "Oui" : "Non");

export function tableStations(stations: Borne[], depuis: string): Table {
  return {
    titre: "Stations de recharge IZIVIA", fichier: "stations-recharge",
    sousTitre: `${stations.length} station(s), distances à vol d’oiseau depuis : ${depuis}. Données IRVE (data.gouv.fr). Disponibilité : dernier relevé publié sur transport.data.gouv.fr, quand il existe.`,
    colonnes: ["Station", "Adresse", "Distance (km)", "Points", "Puissance max (kW)", "Connecteurs", "Réseau", "Gratuit", "CB", "Horaires", "Disponibilité", "Accès", "Latitude", "Longitude", "Mise à jour"],
    lignes: stations.map((s) => [s.nom, s.adresse, n1(s.km), String(s.points), s.puissanceMax ? n1(s.puissanceMax) : "Non renseignée", s.connecteurs.join(", "), s.reseau, oui(s.gratuit), oui(s.cb), s.horaires, disponibilite(s), s.acces, String(s.lat), String(s.lng), s.maj]),
  };
}

export function tableItineraire(de: Place, vers: Place, r: Itineraire): Table {
  return {
    titre: "Itinéraire", fichier: "itineraire", sousTitre: r.minutesTrafic === null ? "Calcul IGN Géoplateforme, en voiture, sans trafic en temps réel." : `Calcul IGN Géoplateforme, en voiture. Avec le trafic en temps réel (TomTom) : ${Math.round(r.minutesTrafic)} min.`,
    colonnes: ["Départ", "Destination", "Distance (km)", "Durée estimée (min)", "Latitude départ", "Longitude départ", "Latitude arrivée", "Longitude arrivée"],
    lignes: [[de.label, vers.label, n1(r.km), String(Math.round(r.minutes)), String(de.lat), String(de.lng), String(vers.lat), String(vers.lng)]],
  };
}

/** Une cellule qui commence par = + - @ serait exécutée comme formule par un tableur, sauf si c'est un nombre. */
export function csvCell(value: string) {
  const safe = /^[=+\-@\t\r]/.test(value) && !/^-?\d+([.,]\d+)?$/.test(value) ? `'${value}` : value;
  return /[";\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function exportCsv(t: Table) {
  const text = [t.colonnes, ...t.lignes].map((l) => l.map(csvCell).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["﻿" + text], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: `${t.fichier}.csv` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url));
}

export async function exportPdf(t: Table) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ orientation: "landscape" });
  const txt = (s: string) => s.replace(/[  ]/g, " "); // espaces fines absentes des polices PDF standard
  doc.setFontSize(16).text(t.titre, 14, 16);
  const sub = doc.setFontSize(9).splitTextToSize(txt(`${t.sousTitre} Exporté le ${dateTime(Date.now())}.`), 268);
  doc.text(sub, 14, 23);
  // Les coordonnées restent dans le CSV : sur papier, elles rendent le tableau illisible.
  const keep = t.fichier === "itineraire" ? [0, 1, 2, 3] : [0, 1, 2, 3, 4, 5, 6, 7, 9, 10];
  autoTable(doc, {
    startY: 24 + sub.length * 4,
    head: [keep.map((i) => t.colonnes[i])],
    body: t.lignes.map((l) => keep.map((i) => txt(l[i]))),
    styles: { fontSize: 8, cellPadding: 1.8, overflow: "linebreak" },
    headStyles: { fillColor: [21, 28, 40] },
    alternateRowStyles: { fillColor: [244, 245, 247] },
  });
  doc.save(`${t.fichier}.pdf`);
}
