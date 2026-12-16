import { app } from "./app.ts";
import { db } from "./lib/db.ts";

// Conservation : les sessions expirées sont effacées au démarrage puis chaque heure.
const purge = () => {
  const where = { expiresAt: { lte: new Date() } };
  Promise.all([db.session.deleteMany({ where }), db.adminSession.deleteMany({ where })]).catch((e) => console.warn("Purge des sessions :", e.message));
};
purge();
setInterval(purge, 3_600_000).unref();

const port = Number(process.env.BACKEND_PORT || 4000);
app.listen(port, "127.0.0.1", (error?: Error) => {
  if (error) throw error;
  console.log(`API PleinPlein : http://127.0.0.1:${port}`);
});
