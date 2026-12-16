import express, { type ErrorRequestHandler } from "express";
import cookieParser from "cookie-parser";
import { HttpError } from "./lib/errors.ts";
import { accounts } from "./routes/accounts.ts";
import { fleetData } from "./routes/fleet-data.ts";
import { recommendations } from "./routes/recommendations.ts";
import { overview } from "./routes/overview.ts";
import { admin } from "./routes/admin.ts";
import { recharge } from "./routes/recharge.ts";
import { privacy } from "./routes/privacy.ts";
import { itineraires } from "./routes/itineraires.ts";
import { requireApiKey } from "./middleware/api-key.ts";

const LOCAL = /^(localhost|127\.0\.0\.1)(:\d+)?$/;

export const app = express();
app.disable("x-powered-by");

app.use((req, res, next) => {
  res.set({ "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store" });
  // Sans mot de passe, l'API ne répond qu'en local (protège aussi du DNS rebinding).
  if (!LOCAL.test(req.headers.host ?? "")) throw new HttpError(403, "Accès local uniquement.");
  // Exiger application/json empêche un formulaire d'un autre site de modifier des données.
  if (!["GET", "HEAD"].includes(req.method) && !req.is("application/json")) throw new HttpError(415, "Format non accepté.");
  next();
});
app.use(requireApiKey);
app.use(express.json({ limit: "10mb" }), cookieParser());
app.use("/api", accounts, admin, overview, fleetData, recommendations, recharge, itineraires, privacy);
app.use(() => { throw new HttpError(404, "Route inconnue."); });

const onError: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) return void res.status(err.status).json({ erreur: err.message });
  if (err?.type === "entity.too.large") return void res.status(413).json({ erreur: "Fichier trop volumineux." });
  if (err?.type === "entity.parse.failed") return void res.status(400).json({ erreur: "Requête invalide." });
  console.error(err);
  res.status(500).json({ erreur: "Erreur du serveur." });
};
app.use(onError);
