import { Fleet } from "@/features/fleet/fleet";

export const metadata = { title: "Gestionnaire de flotte" };
export default async function Page({ params }: { params: Promise<{ tab?: string[] }> }) {
  return <Fleet tab={(await params).tab?.[0]} />;
}
