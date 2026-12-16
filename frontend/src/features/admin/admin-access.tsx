"use client";
import { useEffect, useRef, useState } from "react";
import { Button, Field, inputClass } from "@/components/ui";
import { api } from "@/lib/api";

const isTyping = (el: EventTarget | null) =>
  el instanceof HTMLElement && (el.isContentEditable || el.matches("input, textarea, select"));

/** Maj + Tab + Espace ouvre le popup. Ce n'est qu'une porte d'entrée : le code est vérifié par le serveur. */
export function AdminAccess() {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let armed = false, swallowSpace = false;
    const down = (e: KeyboardEvent) => {
      // Le champ de départ est lu au moment du Tab : Maj+Tab déplace le focus avant que Espace arrive.
      if (e.code === "Tab" && !e.repeat) armed = e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && (!!dialog.current?.open || !isTyping(e.target));
      if (e.code !== "Space" || !armed || !e.shiftKey || !dialog.current) return;
      e.preventDefault();
      e.stopPropagation();
      armed = false;
      swallowSpace = true;
      // Déjà ouvert : on reste sur le champ, sans rouvrir ni activer le bouton atteint par Maj+Tab.
      if (!dialog.current.open) dialog.current.showModal();
      input.current?.focus();
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Tab") armed = false;
      // Empêche le relâchement d'Espace d'activer un bouton.
      if (e.code === "Space" && swallowSpace) { swallowSpace = false; e.preventDefault(); e.stopPropagation(); }
    };
    const reset = () => { armed = false; swallowSpace = false; };
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    window.addEventListener("blur", reset);
    return () => {
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up, true);
      window.removeEventListener("blur", reset);
    };
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try {
      await api.adminLogin(code);
      location.assign("/backend");
    } catch (err) {
      setError((err as Error).message);
      setCode(""); setBusy(false);
      input.current?.focus();
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="admin-title" aria-describedby="admin-text"
      onClose={() => { setCode(""); setError(""); }}
      className="m-auto w-[min(400px,calc(100vw-2rem))] rounded-[20px] border border-line bg-surface p-0 text-ink shadow-xl backdrop:bg-ink/55 motion-safe:open:animate-pop">
      <form onSubmit={submit} className="relative flex flex-col gap-4 p-7">
        <button type="button" aria-label="Fermer" onClick={() => dialog.current?.close()}
          className="absolute right-3 top-3 grid size-11 place-items-center rounded-full text-2xl leading-none text-muted hover:bg-bg hover:text-ink">×</button>
        <span aria-hidden="true" className="mx-auto grid size-12 place-items-center rounded-xl bg-accent-soft text-accent">
          <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></svg>
        </span>
        <div className="text-center">
          <h2 id="admin-title" className="text-xl font-extrabold tracking-tight">Accès administrateur</h2>
          <p id="admin-text" className="mt-1.5 text-sm text-muted">Veuillez saisir le code d’accès pour continuer.</p>
        </div>
        <Field label="Code d’accès">
          <input ref={input} type="password" autoComplete="off" required value={code} onChange={(e) => setCode(e.target.value)}
            aria-invalid={!!error} className={`${inputClass} min-h-11 text-base`} />
        </Field>
        <p role="alert" className="text-center text-[13px] font-semibold text-bad empty:hidden">{error}</p>
        <Button type="submit" variant="primary" className="min-h-11" disabled={busy}>Se connecter</Button>
      </form>
    </dialog>
  );
}
