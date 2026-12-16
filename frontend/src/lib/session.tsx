"use client";
import { useEffect, useState } from "react";
import { api, type Me, type Space } from "./api";
import { write } from "./local";

/** La session serveur dit qui est connecté ; le rôle décide de l'espace accessible. */
export function SessionGate({ space, children }: { space?: Space; children: (user: Me, setUser: (u: Me) => void) => React.ReactNode }) {
  const [user, setUser] = useState<Me | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api.me().then((me) => {
      if (space && me.space !== space) return location.replace(`/${me.space}`);
      write(`dernier:${me.space}`, me.id);
      setUser(me);
    }, (e) => (e.status === 401 ? location.replace("/") : setError(e.message)));
  }, [space]);
  if (error) return <p role="alert" className="m-6 rounded-lg bg-warn-bg p-4 text-sm text-[#7A2E0E]">{error}</p>;
  if (!user) return null;
  return children(user, setUser);
}

export async function logout() {
  try {
    await api.logout();
    location.assign("/");
  } catch (e) { alert((e as Error).message); }
}
