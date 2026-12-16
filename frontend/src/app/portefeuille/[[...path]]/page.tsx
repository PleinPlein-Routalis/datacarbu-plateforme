import { Portfolio } from "@/features/portfolio/portfolio";

export const metadata = { title: "Chargé de clientèle" };
export default async function Page({ params }: { params: Promise<{ path?: string[] }> }) {
  const [tab, client] = (await params).path ?? [];
  let name = client;
  try { name = client && decodeURIComponent(client); } catch { /* URL mal formée */ }
  return <Portfolio tab={tab} client={name} />;
}
