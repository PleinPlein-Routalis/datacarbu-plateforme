import { Router } from "express";
import { db } from "../lib/db.ts";
import { requireAdmin } from "./admin.ts";

export const overview = Router();

// Compteurs uniquement : le contenu des données reste cloisonné par session.
overview.get("/overview", requireAdmin, async (_req, res) => {
  const [accounts, sessions, refuels, budgets, recommendations] = await Promise.all([
    db.account.count(),
    db.session.count({ where: { expiresAt: { gt: new Date() } } }),
    db.refuel.count(),
    db.budget.count(),
    db.recommendation.count(),
  ]);
  res.json({ apiKey: !!process.env.API_KEY, node: process.version, counts: { accounts, sessions, refuels, budgets, recommendations } });
});
