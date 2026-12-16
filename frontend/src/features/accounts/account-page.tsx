"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar, Logo } from "@/components/avatar";
import { Button, buttonClass } from "@/components/ui";
import { api, type Me } from "@/lib/api";
import { ChangePassword } from "./password-forms";
import { fullName } from "@/lib/format";
import { SessionGate, logout } from "@/lib/session";
import { NewAccountForm, ProfileEditor } from "./forms";
import { PersonalData } from "./personal-data";

export function AccountPage() {
  return <SessionGate>{(user, setUser) => <View user={user} setUser={setUser} />}</SessionGate>;
}

function View({ user, setUser }: { user: Me; setUser: (u: Me) => void }) {
  const [mode, setMode] = useState<"view" | "edit" | "add">("view");
  const [motDePasse, setMotDePasse] = useState(false);
  useEffect(() => { api.config().then((c) => setMotDePasse(c.motDePasse), () => {}); }, []);
  const done = () => setMode("view");
  return (
    <div>
      <header className="flex flex-wrap items-center gap-3 border-b border-line bg-surface px-6 py-3">
        <Logo />
        <Link className={`${buttonClass()} ml-auto`} href={`/${user.space}`}>Retour à mon espace</Link>
        <Button onClick={logout}>Se déconnecter</Button>
      </header>
      <main className="px-4 py-6">
        <div className="mx-auto flex max-w-[480px] flex-col items-center rounded-[20px] border border-line bg-surface px-6 py-8 text-center">
          {mode === "edit" ? <ProfileEditor user={user} onSaved={(u) => { setUser(u); done(); }} onCancel={done} />
            : mode === "add" ? <NewAccountForm roleLabel={user.roleLabel} motDePasse={motDePasse} onCancel={done} />
            : <>
              <Avatar photo={user.photo} size="xl" />
              <h1 className="mt-5 max-w-full text-2xl font-bold [overflow-wrap:anywhere]">{fullName(user)}</h1>
              <p className="mb-4 mt-1 text-muted">{user.roleLabel}</p>
              <div className="flex flex-wrap justify-center gap-2">
                <Button variant="primary" className="min-h-11" onClick={() => setMode("edit")}>Modifier mon profil</Button>
                <Button className="min-h-11" onClick={() => setMode("add")}>Ajouter une personne sur ce métier</Button>
              </div>
            </>}
        </div>
        {mode === "view" && motDePasse && <ChangePassword />}
        {mode === "view" && <PersonalData />}
      </main>
    </div>
  );
}
