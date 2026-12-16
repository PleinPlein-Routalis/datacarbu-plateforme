import { BackendPages } from "@/features/backend/backend-pages";

export const metadata = { title: "Backend" };
export default async function Page({ params }: { params: Promise<{ tab?: string[] }> }) {
  return <BackendPages tab={(await params).tab?.[0]} />;
}
