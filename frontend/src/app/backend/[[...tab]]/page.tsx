import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { BackendPages } from "@/features/backend/backend-pages";

export const metadata = { title: "Backend" };

export default async function Page({ params }: { params: Promise<{ tab?: string[] }> }) {
  // Vérifié côté serveur, avant tout rendu : sans session administrateur valide, retour à l'accueil.
  const res = await fetch(`http://127.0.0.1:${process.env.BACKEND_PORT || 4000}/api/admin/session`, {
    headers: { cookie: (await cookies()).toString(), "x-api-key": process.env.API_KEY ?? "" },
    cache: "no-store",
  }).catch(() => null);
  if (!res?.ok) redirect("/");
  return <BackendPages tab={(await params).tab?.[0]} />;
}
