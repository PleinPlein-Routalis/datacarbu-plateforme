import type { Borne } from "@/lib/api";
import { dateTime } from "@/lib/format";

const s = (n: number) => (n > 1 ? "s" : "");

export function disponibilite({ direct: d }: Pick<Borne, "direct">) {
  if (!d) return "Non fournie en temps réel";
  const parts = [`${d.libres} libre${s(d.libres)}`, `${d.occupes} occupé${s(d.occupes)}`];
  if (d.horsService) parts.push(`${d.horsService} hors service`);
  return `${parts.join(", ")} (${d.prise ? `${d.prise}, TomTom, consulté le` : "relevé du"} ${dateTime(d.releve)})`;
}
