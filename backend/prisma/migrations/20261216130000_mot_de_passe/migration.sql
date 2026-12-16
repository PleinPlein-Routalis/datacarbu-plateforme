-- Colonne facultative : les comptes existants ne sont pas modifiés.
ALTER TABLE "Account" ADD COLUMN "passwordHash" TEXT;
