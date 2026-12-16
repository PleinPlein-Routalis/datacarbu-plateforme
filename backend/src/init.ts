// Base vide : reprend les comptes de l'ancienne version (data/routalis.db) si elle existe, sinon crée les trois profils.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import type { Space } from "@prisma/client";
import { db } from "./lib/db.ts";

const INITIAL = [
  { id: "u-mehdi", prenom: "Mehdi", nom: "Benali", space: "conducteur", roleLabel: "Conducteur messagerie", company: "Messagerie Sud PME", companyId: "comp-messagerie" },
  { id: "u-claire", prenom: "Claire", nom: "Martin", space: "flotte", roleLabel: "Gestionnaire de flotte", company: "Transports Martin BTP", companyId: "comp-martin" },
  { id: "u-thomas", prenom: "Thomas", nom: "Girard", space: "portefeuille", roleLabel: "Chargé de clientèle", company: "Routalis · Portefeuille Sud-Est", companyId: "routalis" },
] as const;

function legacyAccounts() {
  const path = process.env.LEGACY_DB || fileURLToPath(new URL("../../data/routalis.db", import.meta.url));
  if (!existsSync(path)) return [];
  const old = new DatabaseSync(path, { readOnly: true });
  const rows = old.prepare("SELECT id, prenom, nom, route, role_label, company, company_id, photo, photo_version FROM comptes ORDER BY rowid").all();
  old.close();
  return rows.map((r) => ({
    id: String(r.id), prenom: String(r.prenom), nom: String(r.nom), space: String(r.route) as Space,
    roleLabel: String(r.role_label), company: String(r.company), companyId: String(r.company_id),
    photo: (r.photo as Uint8Array<ArrayBuffer> | null) ?? null, photoVersion: Number(r.photo_version),
  }));
}

if ((await db.account.count()) === 0) {
  const legacy = legacyAccounts();
  const rows = legacy.length ? legacy : INITIAL;
  const now = Date.now();
  await db.$transaction(rows.map((a, i) => db.account.create({ data: { ...a, createdAt: new Date(now + i) } })));
  console.log(legacy.length ? `${legacy.length} compte(s) repris depuis l’ancienne base.` : "3 profils initiaux créés.");
} else {
  console.log("Comptes déjà présents : rien à faire.");
}
await db.$disconnect();
