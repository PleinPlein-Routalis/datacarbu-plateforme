import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { ChoixNavigation } from "@/components/choix-navigation";
import { AdminAccess } from "@/features/admin/admin-access";
import "./globals.css";

const font = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta" });

export const metadata: Metadata = {
  title: { default: "Routalis · Pilotage carburant", template: "Routalis · %s" },
  description: "Routalis : meilleur prix carburant pour les conducteurs, cockpit de dépenses pour les gestionnaires de flotte, suivi de portefeuille pour les chargés de clientèle.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={font.variable}>
      <body>{children}<AdminAccess /><ChoixNavigation /></body>
    </html>
  );
}
