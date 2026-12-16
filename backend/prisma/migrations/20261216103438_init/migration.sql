-- CreateTable
CREATE TABLE "Account" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "prenom" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "space" TEXT NOT NULL,
    "roleLabel" TEXT NOT NULL,
    "company" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "photo" BLOB,
    "photoVersion" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Session" (
    "tokenHash" TEXT NOT NULL PRIMARY KEY,
    "accountId" TEXT NOT NULL,
    "expiresAt" DATETIME NOT NULL,
    CONSTRAINT "Session_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Refuel" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "scope" TEXT NOT NULL,
    "client" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "vehicule" TEXT NOT NULL,
    "carburant" TEXT NOT NULL,
    "litres" REAL NOT NULL,
    "montant" REAL NOT NULL,
    "cp" TEXT,
    "km" REAL,
    "ref" REAL
);

-- CreateTable
CREATE TABLE "Budget" (
    "scope" TEXT NOT NULL PRIMARY KEY,
    "amount" REAL NOT NULL
);

-- CreateTable
CREATE TABLE "Recommendation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "client" TEXT NOT NULL,
    "texte" TEXT NOT NULL,
    "preuve" TEXT NOT NULL,
    "impact" REAL,
    "statut" TEXT NOT NULL DEFAULT 'a_valider',
    "historique" JSONB NOT NULL,
    "suivi" JSONB NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Recommendation_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Account" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "Refuel_scope_idx" ON "Refuel"("scope");

-- CreateIndex
CREATE UNIQUE INDEX "Recommendation_ownerId_source_key" ON "Recommendation"("ownerId", "source");
