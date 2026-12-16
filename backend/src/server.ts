import { app } from "./app.ts";

const port = Number(process.env.BACKEND_PORT || 4000);
app.listen(port, "127.0.0.1", (error?: Error) => {
  if (error) throw error;
  console.log(`API PleinPlein : http://127.0.0.1:${port}`);
});
