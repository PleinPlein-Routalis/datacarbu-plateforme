-- CreateEnum
CREATE TYPE "Space" AS ENUM ('conducteur', 'flotte', 'portefeuille');

-- CreateEnum
CREATE TYPE "RecommendationStatus" AS ENUM ('a_valider', 'validee', 'refusee');

-- CreateTable
CREATE TABLE "Account" (
    "id" TEXT NOT NULL,
    "prenom" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "space" "Space" NOT NULL,
    "roleLabel" TEXT NOT NULL,
    "company" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "photo" BYTEA,
    "photoVersion" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "tokenHash" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("tokenHash")
);

-- CreateTable
CREATE TABLE "Refuel" (
    "id" SERIAL NOT NULL,
    "scope" TEXT NOT NULL,
    "client" TEXT NOT NULL,
    "date" TEXT NOT NULL,
    "vehicule" TEXT NOT NULL,
    "carburant" TEXT NOT NULL,
    "litres" DOUBLE PRECISION NOT NULL,
    "montant" DOUBLE PRECISION NOT NULL,
    "cp" TEXT,
    "km" DOUBLE PRECISION,
    "ref" DOUBLE PRECISION,

    CONSTRAINT "Refuel_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Budget" (
    "scope" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "Budget_pkey" PRIMARY KEY ("scope")
);

-- CreateTable
CREATE TABLE "Recommendation" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "client" TEXT NOT NULL,
    "texte" TEXT NOT NULL,
    "preuve" TEXT NOT NULL,
    "impact" DOUBLE PRECISION,
    "statut" "RecommendationStatus" NOT NULL DEFAULT 'a_valider',
    "historique" JSONB NOT NULL,
    "suivi" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Recommendation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Refuel_scope_idx" ON "Refuel"("scope");

-- CreateIndex
CREATE UNIQUE INDEX "Recommendation_ownerId_source_key" ON "Recommendation"("ownerId", "source");

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Recommendation" ADD CONSTRAINT "Recommendation_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Account"("id") ON DELETE CASCADE ON UPDATE CASCADE;
