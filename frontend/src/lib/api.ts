import type { Refuel } from "./calc";

export type Space = "conducteur" | "flotte" | "portefeuille";
export type PublicAccount = { id: string; prenom: string; nom: string; roleLabel: string; space: Space; photo: string | null };
export type Me = PublicAccount & { company: string; companyId: string };
export type Recommendation = {
  id: string; source: string; client: string; texte: string; preuve: string; impact: number | null;
  statut: "a_valider" | "validee" | "refusee";
  historique: { quand: number; qui: string; quoi: string }[];
  suivi: { envoyee?: boolean; realisee?: boolean; resultat?: number | null; prochaine?: string; echeance?: string };
};

export type Overview = {
  apiKey: boolean; node: string;
  counts: { accounts: number; sessions: number; refuels: number; budgets: number; recommendations: number };
};

export type Point = { lat: number; lng: number };
export type Direct = { libres: number; occupes: number; horsService: number; releve: number; prise?: string };
export type Borne = Point & {
  id: string; nom: string; adresse: string; km: number;
  reseau: string; operateur: string; points: number; puissanceMax: number | null; connecteurs: string[];
  gratuit: boolean | null; cb: boolean | null; horaires: string; acces: string; pmr: string;
  implantation: string; tarif: string; maj: string;
  direct: Direct | null;
};
export type Trajet = {
  km: number; secondes: number; trace: [number, number][]; jalons: number[];
  instructions: { index: number; manoeuvre: string; message: string }[];
  trafic: { retardSecondes: number; ralentissements: { debut: number; fin: number; type: "bouchon" | "travaux" | "fermeture" | "incident"; retardSecondes: number }[] } | null;
};
export type Itineraire = { km: number; minutes: number; trace: [number, number][]; minutesTrafic: number | null };
export type Classement = {
  trafic: { niveau: string; source: "estimation" | "tomtom" }; sansItineraire: number;
  classement: { station: Borne; km: number; minutes: number; minutesAvecTrafic: number; attente: string; explication: string }[];
};

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: method === "GET" ? undefined : { "Content-Type": "application/json" },
      body: method === "GET" ? undefined : JSON.stringify(body ?? {}),
    });
  } catch { throw new ApiError(0, "Serveur injoignable. Vérifiez que l’application est lancée (npm run dev)."); }
  const data = await res.json().catch(() => null);
  if (!res.ok || data === null) throw new ApiError(res.status, data?.erreur || "Serveur indisponible. Vérifiez que l’application est lancée (npm run dev).");
  return data as T;
}

export const api = {
  bornes: (centre: Point | null, rayon: number, ids: string[]) => request<{ chargeLe: number; total: number; stations: Borne[] }>("POST", "/bornes", { centre: centre ?? undefined, rayon, ids }),
  direct: (id: string) => request<{ direct: Direct | null }>("POST", "/bornes/direct", { id }),
  itineraire: (de: Point, vers: Point) => request<Itineraire>("POST", "/itineraire", { de: { lat: de.lat, lng: de.lng }, vers: { lat: vers.lat, lng: vers.lng } }),
  classement: (de: Point, ids: string[]) => request<Classement>("POST", "/bornes/classement", { de: { lat: de.lat, lng: de.lng }, ids }),
  itineraires: (points: Point[], mode: "rapide" | "court") => request<{ source: "tomtom" | "ign"; itineraires: Trajet[] }>("POST", "/itineraires", { points: points.map(({ lat, lng }) => ({ lat, lng })), mode }),
  favoris: () => request<string[]>("GET", "/favoris"),
  favori: (id: string, favori: boolean) => request<string[]>("PUT", "/favoris", { id, favori }),
  mesDonnees: () => request<object>("GET", "/me/donnees"),
  effacerMesDonnees: () => request<object>("DELETE", "/me/donnees"),
  supprimerMonCompte: () => request<object>("DELETE", "/me"),
  adminLogin: (code: string) => request<object>("POST", "/admin/session", { code }),
  adminLogout: () => request<object>("POST", "/admin/logout"),
  overview: () => request<Overview>("GET", "/overview"),
  config: () => request<{ motDePasse: boolean }>("GET", "/config"),
  connexion: (nom: string, motDePasse: string) => request<Me>("POST", "/session", { nom, motDePasse }),
  changerMotDePasse: (actuel: string, nouveau: string) => request<object>("PUT", "/me/mot-de-passe", { actuel, nouveau }),
  accounts: () => request<PublicAccount[]>("GET", "/accounts"),
  me: () => request<Me>("GET", "/me"),
  login: (id: string) => request<Me>("POST", "/session", { id }),
  logout: () => request<object>("POST", "/logout"),
  updateMe: (body: { prenom: string; nom: string; photo?: string | null }) => request<Me>("PUT", "/me", body),
  addAccount: (body: { prenom: string; nom: string; motDePasse?: string }) => request<Me>("POST", "/accounts", body),
  refuels: () => request<Refuel[]>("GET", "/refuels"),
  saveRefuels: (rows: Refuel[]) => request<Refuel[]>("PUT", "/refuels", rows),
  budget: () => request<{ amount: number | null }>("GET", "/budget"),
  saveBudget: (amount: number) => request<{ amount: number }>("PUT", "/budget", { amount }),
  recommendations: () => request<Recommendation[]>("GET", "/recommendations"),
  propose: (body: { source: string; client: string; texte: string; preuve: string; impact: number | null }) => request<Recommendation[]>("POST", "/recommendations", body),
  importRecommendations: (items: unknown[]) => request<Recommendation[]>("POST", "/recommendations/import", items),
  actOn: (id: string, body: object) => request<Recommendation[]>("PATCH", `/recommendations/${encodeURIComponent(id)}`, body),
};
