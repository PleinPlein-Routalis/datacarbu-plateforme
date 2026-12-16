"use client";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui";
import { api } from "@/lib/api";

/** Droits RGPD de la personne connectée. */
export function PersonalData() {
  const [message, setMessage] = useState("");
  const run = (action: () => Promise<unknown>) => async () => {
    setMessage("");
    try { await action(); } catch (e) { setMessage((e as Error).message); }
  };
  const download = run(async () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(await api.mesDonnees(), null, 2)], { type: "application/json" }));
    Object.assign(document.createElement("a"), { href: url, download: "mes-donnees.json" }).click();
    setTimeout(() => URL.revokeObjectURL(url));
  });
  const erase = run(async () => {
    if (!confirm("Effacer définitivement votre photo, vos favoris, vos recommandations et vos pleins (sauf ceux partagés avec des collègues) ? Votre compte est conservé.")) return;
    await api.effacerMesDonnees();
    location.reload();
  });
  const remove = run(async () => {
    if (!confirm("Supprimer définitivement votre compte et vos données personnelles ? Cette action est irréversible.")) return;
    await api.supprimerMonCompte();
    location.assign("/");
  });
  return (
    <section aria-labelledby="donnees" className="mx-auto mt-5 flex max-w-[480px] flex-col gap-2 rounded-[20px] border border-line bg-surface p-6">
      <h2 id="donnees" className="text-lg font-bold">Mes données personnelles</h2>
      <p className="mb-2 text-sm text-muted">Voir la <Link className="underline" href="/confidentialite">politique de confidentialité</Link>.</p>
      <Button className="min-h-11" onClick={download}>Télécharger mes données</Button>
      <Button className="min-h-11" variant="danger" onClick={erase}>Effacer mes données</Button>
      <Button className="min-h-11" variant="danger" onClick={remove}>Supprimer mon compte</Button>
      {message && <p role="alert" className="text-sm font-semibold text-bad">{message}</p>}
    </section>
  );
}
