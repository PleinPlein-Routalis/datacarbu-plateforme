"use client";
import { useState } from "react";
import { Logo } from "@/components/avatar";
import { Button, Field, inputClass } from "@/components/ui";
import { api } from "@/lib/api";

const input = `${inputClass} min-h-11 text-base`;

export function LoginForm() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <main className="grid min-h-dvh place-items-center p-5">
      <form className="flex w-full max-w-[400px] flex-col gap-3 rounded-[20px] border border-line bg-surface p-7" onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        setError(""); setBusy(true);
        try {
          const me = await api.connexion(String(f.get("nom")), String(f.get("motDePasse")));
          location.assign(`/${me.space}`);
        } catch (err) { setError((err as Error).message); setBusy(false); }
      }}>
        <Logo className="self-center" />
        <h1 className="mb-2 text-center text-xl font-bold">Connexion</h1>
        <Field label="Prénom et nom"><input className={input} name="nom" required maxLength={130} autoComplete="username" /></Field>
        <Field label="Mot de passe"><input className={input} name="motDePasse" type="password" required maxLength={200} autoComplete="current-password" /></Field>
        {error && <p role="alert" className="text-[13px] font-semibold text-bad">{error}</p>}
        <Button type="submit" variant="primary" className="mt-2 min-h-11 justify-center" disabled={busy}>Se connecter</Button>
      </form>
    </main>
  );
}

export function ChangePassword() {
  const [message, setMessage] = useState({ ok: false, text: "" });
  return (
    <form aria-labelledby="mdp" className="mx-auto mt-5 flex max-w-[480px] flex-col gap-3 rounded-[20px] border border-line bg-surface p-6" onSubmit={async (e) => {
      e.preventDefault();
      const form = e.currentTarget, f = new FormData(form);
      setMessage({ ok: false, text: "" });
      try {
        await api.changerMotDePasse(String(f.get("actuel")), String(f.get("nouveau")));
        form.reset();
        setMessage({ ok: true, text: "Mot de passe modifié. Vos autres appareils sont déconnectés." });
      } catch (err) { setMessage({ ok: false, text: (err as Error).message }); }
    }}>
      <h2 id="mdp" className="text-lg font-bold">Mot de passe</h2>
      <Field label="Mot de passe actuel"><input className={input} name="actuel" type="password" required autoComplete="current-password" /></Field>
      <Field label="Nouveau mot de passe (10 caractères minimum)"><input className={input} name="nouveau" type="password" required minLength={10} maxLength={200} autoComplete="new-password" /></Field>
      {message.text && <p role="alert" className={`text-[13px] font-semibold ${message.ok ? "" : "text-bad"}`}>{message.text}</p>}
      <Button type="submit" className="min-h-11 justify-center">Changer le mot de passe</Button>
    </form>
  );
}
