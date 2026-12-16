import { NextResponse, type NextRequest } from "next/server";

// Sans mot de passe, l'application ne répond qu'aux pages ouvertes en local (protège aussi du DNS rebinding).
export function proxy(req: NextRequest) {
  const host = req.headers.get("host") ?? "";
  // Un nom de domaine public n'est accepté que si les mots de passe sont activés.
  const open = process.env.AUTH_REQUIRED === "true" && !!process.env.PUBLIC_HOST && host === process.env.PUBLIC_HOST;
  if (!open && !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) {
    return new NextResponse("Accès local uniquement.", { status: 403 });
  }
  const headers = new Headers(req.headers);
  headers.delete("x-api-key");
  // Ajoutée ici, côté serveur : la clé n'est jamais envoyée au navigateur.
  if (req.nextUrl.pathname.startsWith("/api/") && process.env.API_KEY) headers.set("x-api-key", process.env.API_KEY);
  return NextResponse.next({ request: { headers } });
}
