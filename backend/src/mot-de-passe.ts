// Définit le mot de passe d'un compte, depuis le serveur :  npm run mot-de-passe
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { db } from "./lib/db.ts";
import { hashPassword, password } from "./lib/passwords.ts";

let muted = false;
const output = new Writable({ write(chunk, _enc, done) { if (!muted) process.stdout.write(chunk); done(); } });
const rl = createInterface({ input: process.stdin, output, terminal: !!process.stdin.isTTY });
const lines = rl[Symbol.asyncIterator]();
async function ask(question: string, secret = false) {
  process.stdout.write(question);
  muted = secret;
  const { value, done } = await lines.next();
  muted = false;
  if (secret) process.stdout.write("\n");
  if (done) throw new Error("Saisie interrompue.");
  return value as string;
}

try {
  const accounts = await db.account.findMany({ select: { id: true, prenom: true, nom: true, roleLabel: true, passwordHash: true }, orderBy: { createdAt: "asc" } });
  accounts.forEach((a, i) => console.log(`${i + 1}. ${a.prenom} ${a.nom} (${a.roleLabel})${a.passwordHash ? "" : " : sans mot de passe"}`));
  const account = accounts[Number(await ask("Numéro du compte : ")) - 1];
  if (!account) throw new Error("Numéro invalide.");
  const value = await ask("Nouveau mot de passe (10 caractères minimum) : ", true);
  const check = password.safeParse(value);
  if (!check.success) throw new Error(check.error.issues[0].message);
  if (value !== await ask("Confirmation : ", true)) throw new Error("Les deux saisies sont différentes.");
  const passwordHash = await hashPassword(value);
  await db.$transaction([
    db.account.update({ where: { id: account.id }, data: { passwordHash } }),
    db.session.deleteMany({ where: { accountId: account.id } }),
  ]);
  console.log(`Mot de passe défini pour ${account.prenom} ${account.nom}.`);
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
} finally {
  rl.close();
  await db.$disconnect();
}
