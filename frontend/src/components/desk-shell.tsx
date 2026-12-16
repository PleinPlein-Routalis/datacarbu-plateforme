import Link from "next/link";
import type { Me } from "@/lib/api";
import { fullName } from "@/lib/format";
import { logout } from "@/lib/session";
import { Avatar, Logo } from "./avatar";
import { Button, buttonClass } from "./ui";

/** Bandeau + navigation par onglets des espaces de bureau. */
export function DeskShell({ user, tabs, active, error, children }: { user: Me; tabs: readonly (readonly [string, string])[]; active: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <header className="flex flex-wrap items-center justify-end gap-6 border-b border-line bg-surface px-6 py-3">
        <Logo className="mr-auto" />
        <Link href="/compte" title="Mon compte" className="ml-auto flex min-w-0 items-center gap-2.5">
          <span className="flex min-w-0 flex-col text-right text-[13px]">
            <strong>{fullName(user)}</strong><span className="text-muted">{user.roleLabel} · {user.company}</span>
          </span>
          <Avatar photo={user.photo} />
        </Link>
        <div className="flex flex-wrap justify-end gap-6">
          <Link className={buttonClass()} href="/itineraire">Itinéraire</Link>
          <Link className={buttonClass()} href="/recharge">Recharge électrique</Link>
          <Button onClick={logout}>Changer de profil</Button>
        </div>
      </header>
      <nav aria-label="Navigation principale" className="flex gap-1 overflow-x-auto border-b border-line bg-surface px-6">
        {tabs.map(([id, label]) => (
          <Link key={id} href={`/${user.space}/${id}`} aria-current={id === active ? "page" : undefined}
            className="whitespace-nowrap border-b-[3px] border-transparent px-3.5 py-3 text-sm font-semibold text-muted hover:text-ink aria-[current=page]:border-accent aria-[current=page]:text-accent">
            {label}
          </Link>
        ))}
      </nav>
      <main className="mx-auto flex max-w-[1280px] flex-col gap-5 p-6">
        {error && <p role="alert" className="rounded-lg bg-bad-bg px-4 py-3 text-sm font-semibold text-bad">{error}</p>}
        {children}
      </main>
    </div>
  );
}
