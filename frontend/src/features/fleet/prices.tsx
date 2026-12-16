import { useState } from "react";
import { Bars, Cols, Empty, Muted, Notice, Panel, Select, Table } from "@/components/ui";
import * as c from "@/lib/calc";
import { dateTime, n0, perL, signed } from "@/lib/format";
import { useStations } from "@/lib/stations";
import { FORECAST_MISSING } from "./alerts";

const DAYS = ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];

export function Prices({ scoped }: { scoped: c.Refuel[] }) {
  const [fuel, setFuel] = useState<c.Fuel>("Gazole");
  const { stations, loadedAt } = useStations();
  const mine = scoped.filter((r) => r.carburant === fuel);
  const paid = [...c.groupBy(mine, c.monthOf)].sort();
  const byDay = [...c.groupBy(mine, (r) => new Date(r.date).getUTCDay())]
    .filter(([, rs]) => rs.length >= 5).map(([d, rs]) => [DAYS[d], c.totals(rs)] as const).sort((a, b) => a[1].prix! - b[1].prix!);
  const fresh = stations.filter((s) => c.isFresh(s.prices[fuel]?.maj, Date.now(), 168) && s.region);
  const regional = [...c.groupBy(fresh, (s) => s.region!)].map(([r, ss]) => [r, c.median(ss.map((s) => s.prices[fuel]!.price))!, ss.length] as const).sort((a, b) => a[1] - b[1]);
  const trend = paid.length >= 2 ? c.pct(c.totals(paid.at(-1)![1]).prix, c.totals(paid.at(-2)![1]).prix) : null;
  return (
    <>
      <div className="flex"><Select label="Carburant" value={fuel} options={c.FUELS} onChange={(v) => setFuel(v as c.Fuel)} /></div>
      <Cols>
        <Panel title={`Historique du prix payé · ${fuel}`}>
          {paid.length ? <>
            <Bars items={paid.slice(-12).map(([m, rs]) => ({ label: m, value: c.totals(rs).prix!, text: perL(c.totals(rs).prix) }))} />
            {trend != null && <p className="mt-3">Tendance : {signed(trend)} entre {paid.at(-2)![0]} et {paid.at(-1)![0]}.</p>}
          </> : <Empty>Aucun plein {fuel} importé. Cet historique est calculé sur vos ravitaillements.</Empty>}
        </Panel>
        <Panel title="Jours où votre flotte a payé le moins cher">
          {byDay.length >= 2 ? <>
            <Table headers={["Jour", "Prix moyen payé", "Pleins"]} rows={byDay.map(([d, x]) => [d, perL(x.prix), n0(x.n)])} />
            <Muted>Constat sur vos pleins passés, sans valeur de prévision.</Muted>
          </> : <Empty>Il faut au moins 5 pleins sur deux jours de la semaine différents pour comparer.</Empty>}
        </Panel>
      </Cols>
      <Panel title={`Comparaison régionale aujourd’hui · ${fuel}`}>
        {regional.length ? <>
          <Table headers={["Région", "Prix médian", "Stations"]} rows={regional.map(([r, m, n]) => [r, perL(m), n0(n)])} />
          <Muted>Source : data.economie.gouv.fr, prix de moins de 7 jours, chargés le {dateTime(loadedAt)}.</Muted>
        </> : <Empty>Prix actuels indisponibles.</Empty>}
      </Panel>
      <Panel title="Prévision à 7 jours, confiance et alertes de variation"><Notice>{FORECAST_MISSING}</Notice></Panel>
    </>
  );
}
