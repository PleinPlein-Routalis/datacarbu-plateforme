// Mots de passe, utilisés seulement quand AUTH_REQUIRED=true. scrypt de Node, sel aléatoire par compte.
import { randomBytes, scrypt as callback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { z } from "zod";

const scrypt = promisify(callback) as (password: string, salt: Buffer, length: number) => Promise<Buffer>;

export const authRequired = () => process.env.AUTH_REQUIRED === "true";

export const password = z.string({ error: "Mot de passe : 10 caractères minimum." })
  .min(10, "Mot de passe : 10 caractères minimum.").max(200, "Mot de passe : 200 caractères maximum.");

export async function hashPassword(value: string) {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${(await scrypt(value, salt, 64)).toString("hex")}`;
}

export async function verifyPassword(value: string, stored: string) {
  const [salt, hash] = stored.split(":");
  return timingSafeEqual(await scrypt(value, Buffer.from(salt, "hex"), 64), Buffer.from(hash, "hex"));
}
