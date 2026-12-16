import { NextResponse, type NextRequest } from "next/server";

// Sans mot de passe, l'application ne répond qu'aux pages ouvertes en local (protège aussi du DNS rebinding).
export function proxy(req: NextRequest) {
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.get("host") ?? "")) {
    return new NextResponse("Accès local uniquement.", { status: 403 });
  }
  const headers = new Headers(req.headers);
  headers.delete("x-api-key");
  // Ajoutée ici, côté serveur : la clé n'est jamais envoyée au navigateur.
  if (req.nextUrl.pathname.startsWith("/api/") && process.env.API_KEY) headers.set("x-api-key", process.env.API_KEY);
  return NextResponse.next({ request: { headers } });
}
