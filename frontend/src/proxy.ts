import { NextResponse, type NextRequest } from "next/server";

// Sans mot de passe, l'application ne répond qu'aux pages ouvertes en local (protège aussi du DNS rebinding).
export function proxy(req: NextRequest) {
  if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.get("host") ?? "")) {
    return new NextResponse("Accès local uniquement.", { status: 403 });
  }
  return NextResponse.next();
}
