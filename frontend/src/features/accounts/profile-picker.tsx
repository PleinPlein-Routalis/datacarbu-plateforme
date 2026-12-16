"use client";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import { Button } from "@/components/ui";
import { api, type PublicAccount } from "@/lib/api";
import { groupBy } from "@/lib/calc";
import { fullName } from "@/lib/format";
import { read } from "@/lib/local";
import { LoginForm } from "./password-forms";

async function connect(account: PublicAccount) {
  try {
    const me = await api.login(account.id);
    // Navigation complète : aucun état en mémoire ne passe d'une personne à l'autre.
    location.assign(`/${me.space}`);
  } catch (e) { alert((e as Error).message); }
}

export function ProfilePicker() {
  const [mode, setMode] = useState<"attente" | "profils" | "connexion">("attente");
  const [erreur, setErreur] = useState("");
  useEffect(() => { api.config().then((c) => setMode(c.motDePasse ? "connexion" : "profils"), (e) => setErreur(e.message)); }, []);
  if (erreur) return <main className="grid min-h-dvh place-items-center p-5"><p role="alert" className="rounded-lg bg-warn-bg px-4 py-3 text-sm text-[#7A2E0E]">{erreur}</p></main>;
  if (mode === "attente") return null;
  return mode === "connexion" ? <LoginForm /> : <Profiles />;
}

function Profiles() {
  const [accounts, setAccounts] = useState<PublicAccount[]>([]);
  const [error, setError] = useState("");
  const [choice, setChoice] = useState<PublicAccount[] | null>(null);
  useEffect(() => { api.accounts().then(setAccounts, (e) => setError(e.message)); }, []);

  return (
    <main className="grid min-h-dvh place-items-center p-5">
      <h1 className="sr-only">Choisir un profil</h1>
      {error && <p role="alert" className="rounded-lg bg-warn-bg px-4 py-3 text-sm text-[#7A2E0E]">{error}</p>}
      <div className="grid w-full max-w-[600px] gap-4 min-[961px]:max-w-[1200px] min-[961px]:grid-cols-3 min-[961px]:gap-6">
        {[...groupBy(accounts, (a) => a.space).values()].map((group) => {
          // Le dernier compte utilisé sur cet appareil donne le nom affiché sur la carte.
          const last = read<string | null>(`dernier:${group[0].space}`, null);
          const shown = group.find((a) => a.id === last) ?? group[0], others = group.length - 1;
          return (
            <button key={shown.space} type="button" onClick={() => (others ? setChoice(group) : connect(shown))}
              className="grid min-h-[180px] grid-cols-[auto_1fr] content-center items-center gap-x-5 gap-y-1 rounded-[20px] border border-line bg-surface p-5 text-left transition hover:border-accent hover:bg-accent-soft motion-safe:hover:-translate-y-[3px] motion-reduce:transition-none min-[961px]:flex min-[961px]:min-h-[min(440px,70vh)] min-[961px]:flex-col min-[961px]:justify-center min-[961px]:gap-4 min-[961px]:px-5 min-[961px]:py-8 min-[961px]:text-center">
              <span className="row-span-2 flex"><Avatar photo={shown.photo} size="card" /></span>
              <span className="self-end text-balance text-xl font-extrabold leading-tight tracking-tight min-[421px]:text-[clamp(1.35rem,2.3vw,1.85rem)] min-[961px]:self-center">{shown.roleLabel}</span>
              <span className="self-start text-[1.05rem] font-medium text-muted [overflow-wrap:anywhere] min-[961px]:self-center">
                {fullName(shown)}{others > 0 && ` · +${others} compte${others > 1 ? "s" : ""}`}
              </span>
            </button>
          );
        })}
      </div>
      {choice && <ChooseAccount accounts={choice} onClose={() => setChoice(null)} />}
    </main>
  );
}

function ChooseAccount({ accounts, onClose }: { accounts: PublicAccount[]; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} onClose={onClose} aria-labelledby="choose-title"
      className="m-auto w-[min(400px,calc(100vw-2rem))] rounded-[20px] p-7 text-ink backdrop:bg-ink/50">
      <h2 id="choose-title" className="text-center text-xl font-bold">{accounts[0].roleLabel}</h2>
      <p className="mb-5 mt-1 text-center text-muted">Qui êtes-vous ?</p>
      <div className="mb-4 flex flex-col gap-2">
        {accounts.map((a) => (
          <button key={a.id} type="button" onClick={() => connect(a)}
            className="flex min-h-14 items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2 text-left font-semibold hover:border-accent hover:bg-accent-soft">
            <Avatar photo={a.photo} /><span>{fullName(a)}</span>
          </button>
        ))}
      </div>
      <div className="flex justify-center"><Button className="min-h-11" onClick={onClose}>Annuler</Button></div>
    </dialog>
  );
}
