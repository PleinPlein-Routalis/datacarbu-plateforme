import { COLUMNS } from "@/lib/calc";
import { n0 } from "@/lib/format";
import { Button, Field, Muted, Panel, buttonClass, inputClass } from "./ui";

/** Import / suppression du fichier de pleins (gestionnaire et chargé de clientèle). */
export function DataPanel({ count, errors, scope, onFile, onClear }: { count: number; errors: string[]; scope: string; onFile: (text: string) => void; onClear: () => void }) {
  const template = `${COLUMNS.join(";")}\n`;
  return (
    <Panel title="Données de ravitaillement">
      <p className="mb-4">{n0(count)} plein(s) importé(s). {scope}</p>
      <Field label="Importer un fichier CSV (remplace l’import précédent)">
        <input type="file" accept=".csv,text/csv" className={inputClass} onChange={async (e) => {
          const input = e.currentTarget, f = input.files?.[0];
          if (!f) return;
          onFile(await f.text());
          input.value = "";
        }} />
      </Field>
      {errors.length > 0 && (
        <div role="alert" className="mt-3 rounded-lg bg-warn-bg px-4 py-3 text-sm text-[#7A2E0E]">
          <strong>{errors.length} ligne(s) non importée(s) :</strong>
          <ul className="list-disc pl-5">{errors.slice(0, 15).map((e, i) => <li key={i}>{e}</li>)}</ul>
        </div>
      )}
      <h3 className="mt-5 text-sm font-bold">Format attendu</h3>
      <div className="mb-3"><Muted>Une ligne par plein, séparateur « ; » ou « , ». Obligatoires : client, date (JJ/MM/AAAA), vehicule, carburant (Gazole, SP95, SP95-E10, SP98, E85, GPLc), litres, montant (€ TTC). Facultatives : code_postal (comparaison au département), km (compteur, pour la consommation), prix_reference (€/L, pour les économies réalisées).</Muted></div>
      <div className="flex flex-wrap gap-3">
        <a className={buttonClass()} download="modele-pleins.csv" href={`data:text/csv;charset=utf-8,${encodeURIComponent(template)}`}>Télécharger le modèle</a>
        {count > 0 && <Button variant="danger" onClick={() => { if (confirm("Supprimer tous les pleins importés ?")) onClear(); }}>Supprimer les données importées</Button>}
      </div>
    </Panel>
  );
}
