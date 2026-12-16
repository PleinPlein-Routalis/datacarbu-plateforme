import Link from "next/link";
import { Logo } from "@/components/avatar";
import { buttonClass } from "@/components/ui";

export const metadata = { title: "Confidentialité" };

const sections: [string, string[]][] = [
  ["Ce que l’application enregistre", [
    "Votre compte : prénom, nom, métier, entreprise, et votre photo si vous en ajoutez une.",
    "Ce que vous saisissez : pleins importés, budget, recommandations, bornes mises en favoris.",
  ]],
  ["Votre position", [
    "Elle sert à trier les stations par distance et à calculer les trajets. Elle n’est enregistrée ni en base de données ni dans l’historique de l’application.",
    "Sur la page Recharge, elle n’est demandée que lorsque vous touchez « Autour de moi », ou « Électrique » depuis l’espace conducteur. L’espace conducteur la demande à son ouverture. Dans les deux cas votre navigateur vous laisse refuser, et une ville ou une adresse suffit.",
  ]],
  ["Itinéraire et guidage GPS", [
    "Les adresses tapées sont envoyées à l’IGN pour proposer des suggestions. Le départ, les étapes et la destination sont envoyés par le serveur à TomTom (ou à l’IGN) pour calculer le trajet.",
    "Pendant le guidage, votre position est suivie dans le navigateur tant que l’écran de navigation est ouvert. Elle n’est envoyée au serveur que pour recalculer le trajet si vous quittez l’itinéraire, et n’est pas enregistrée.",
  ]],
  ["Services extérieurs appelés", [
    "IGN Géoplateforme : reçoit les adresses recherchées et, pour un trajet, les coordonnées de départ et d’arrivée.",
    "OpenStreetMap : fournit les fonds de carte et reçoit votre adresse IP ainsi que la zone affichée.",
    "TomTom, uniquement si cette installation a activé le trafic en temps réel : le serveur lui envoie les coordonnées de départ et d’arrivée des itinéraires calculés, et l’emplacement des bornes dont la disponibilité est consultée.",
    "Apple Plans, Google Maps ou Waze, uniquement si vous en choisissez un pour vous rendre quelque part : l’app choisie reçoit la destination et, si vous avez autorisé la localisation, votre position de départ.",
    "data.economie.gouv.fr : fournit les prix des carburants et reçoit votre adresse IP.",
    "data.gouv.fr et opendata.edf.fr : fournissent les bornes IZIVIA. Ils sont appelés par le serveur, sans aucune donnée vous concernant.",
  ]],
  ["Cookies et stockage du navigateur", [
    "Un cookie de session, indispensable à la connexion, et un cookie d’administration pour le back-office. Aucun traceur publicitaire ni outil de mesure d’audience.",
    "Le stockage local du navigateur garde vos préférences d’affichage (carburant, rayon, dernier profil utilisé) et, le cas échéant, les données d’une ancienne version déjà reprises en base.",
  ]],
  ["Durée de conservation", [
    "Session : 30 jours au plus. Session administrateur : 8 heures. Les sessions expirées sont effacées automatiquement.",
    "Compte et données saisies : jusqu’à ce que vous les effaciez ou supprimiez votre compte. Les sauvegardes et les fichiers d’une ancienne version présents sur la machine ne sont pas effacés par ces actions.",
  ]],
  ["Vos droits", [
    "Depuis « Mon compte », vous pouvez corriger votre profil, télécharger vos données, les effacer ou supprimer votre compte.",
    "Les pleins et le budget d’une entreprise partagés entre plusieurs comptes ne sont pas effacés par la suppression d’un seul d’entre eux.",
    "Vous pouvez aussi saisir la CNIL : www.cnil.fr.",
  ]],
];

export default function Page() {
  return (
    <div>
      <header className="flex items-center gap-3 border-b border-line bg-surface px-6 py-3">
        <Logo className="mr-auto" />
        <Link className={buttonClass()} href="/">Retour</Link>
      </header>
      <main className="mx-auto max-w-[720px] px-5 py-8">
        <h1 className="text-2xl font-extrabold tracking-tight">Confidentialité et données personnelles</h1>
        {sections.map(([title, items]) => (
          <section key={title} className="mt-7">
            <h2 className="mb-2 font-bold">{title}</h2>
            <ul className="flex list-disc flex-col gap-2 pl-5 text-sm leading-relaxed">{items.map((t) => <li key={t}>{t}</li>)}</ul>
          </section>
        ))}
      </main>
    </div>
  );
}
