import { Empty, Tag } from "@/components/ui";
import type { Anomaly } from "@/lib/calc";

export const FORECAST_MISSING = "Aucune prévision n’est affichée : l’API publique ne fournit que le dernier prix de chaque station, sans historique, et aucun modèle évalué n’est branché. Une prévision sera affichée ici, avec sa marge d’erreur, quand l’historique sera collecté et qu’un modèle battra la référence « prix inchangé ».";

export function AlertList({ alerts }: { alerts: Anomaly[] }) {
  if (!alerts.length) return <Empty>Aucune alerte avec les données importées.</Empty>;
  return (
    <ul className="flex flex-col gap-3">
      {alerts.map((a, i) => (
        <li key={`${a.id}-${i}`} className={`flex flex-col items-start gap-2 rounded-lg p-3 text-[13px] ${a.gravite === "haute" ? "bg-bad-bg" : "bg-[#F9FAFB]"}`}>
          <Tag kind={a.gravite}>{a.gravite}</Tag>
          <div className="flex flex-col gap-1"><strong>{a.probleme}</strong><p>{a.explication}</p><p className="text-muted">{a.action}</p></div>
        </li>
      ))}
    </ul>
  );
}
