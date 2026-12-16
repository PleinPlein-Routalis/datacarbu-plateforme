"use client";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/avatar";
import { Button, Field, inputClass } from "@/components/ui";
import { api, type Me } from "@/lib/api";

const input = `${inputClass} min-h-11 text-base`;
const FormError = ({ children }: { children: string }) =>
  children ? <p role="alert" className="text-[13px] font-semibold text-bad">{children}</p> : null;

function NameFields({ prenom, nom, set }: { prenom: string; nom: string; set: (k: "prenom" | "nom", v: string) => void }) {
  return (
    <>
      <Field label="Prénom" className="text-left"><input className={input} value={prenom} onChange={(e) => set("prenom", e.target.value)} required maxLength={60} autoComplete="given-name" /></Field>
      <Field label="Nom" className="text-left"><input className={input} value={nom} onChange={(e) => set("nom", e.target.value)} required maxLength={60} autoComplete="family-name" /></Field>
    </>
  );
}

export function NewAccountForm({ roleLabel, motDePasse, onCancel }: { roleLabel: string; motDePasse: boolean; onCancel: () => void }) {
  const [name, setName] = useState({ prenom: "", nom: "" });
  const [secret, setSecret] = useState("");
  const [error, setError] = useState("");
  return (
    <form className="flex flex-col gap-3 self-stretch" onSubmit={async (e) => {
      e.preventDefault();
      setError("");
      try {
        const me = await api.addAccount(motDePasse ? { ...name, motDePasse: secret } : name);
        location.assign(`/${me.space}`);
      } catch (err) { setError((err as Error).message); }
    }}>
      <h2 className="mb-2 text-lg font-bold">Nouveau compte · {roleLabel}</h2>
      <NameFields {...name} set={(k, v) => setName({ ...name, [k]: v })} />
      {motDePasse && <Field label="Mot de passe (10 caractères minimum)" className="text-left"><input className={input} type="password" value={secret} onChange={(e) => setSecret(e.target.value)} required minLength={10} maxLength={200} autoComplete="new-password" /></Field>}
      <FormError>{error}</FormError>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <Button className="min-h-11" onClick={onCancel}>Annuler</Button>
        <Button type="submit" variant="primary" className="min-h-11">Créer le compte</Button>
      </div>
    </form>
  );
}

const SIZE = 512;
function loadImage(file: File) {
  return new Promise<HTMLImageElement>((ok, ko) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); ok(img); };
    img.onerror = () => { URL.revokeObjectURL(url); ko(new Error("Ce fichier n’est pas une image lisible. Essayez un JPEG ou un PNG.")); };
    img.src = url;
  });
}

export function ProfileEditor({ user, onSaved, onCancel }: { user: Me; onSaved: (u: Me) => void; onCancel: () => void }) {
  const [name, setName] = useState({ prenom: user.prenom, nom: user.nom });
  // undefined : inchangée · null : à supprimer · Image : nouvelle, à recadrer
  const [photo, setPhoto] = useState<HTMLImageElement | null | undefined>(undefined);
  const [crop, setCrop] = useState({ zoom: 1, x: 0.5, y: 0.5 });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const file = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !photo) return;
    const side = Math.min(photo.naturalWidth, photo.naturalHeight) / crop.zoom;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.drawImage(photo, (photo.naturalWidth - side) * crop.x, (photo.naturalHeight - side) * crop.y, side, side, 0, 0, SIZE, SIZE);
  }, [photo, crop]);

  const has = photo ? true : photo === undefined && !!user.photo;
  const slider = (label: string, key: keyof typeof crop, min: number, max: number) => (
    <Field label={label} className="text-left">
      <input type="range" className="min-h-8 accent-accent" min={min} max={max} step={0.01} value={crop[key]} onChange={(e) => setCrop({ ...crop, [key]: Number(e.target.value) })} />
    </Field>
  );
  return (
    <form className="flex flex-col gap-3 self-stretch" onSubmit={async (e) => {
      e.preventDefault();
      setError(""); setBusy(true);
      try {
        onSaved(await api.updateMe({ ...name, photo: photo ? canvas.current!.toDataURL("image/jpeg", 0.85) : photo }));
      } catch (err) {
        if ((err as { status?: number }).status === 401) return location.assign("/");
        setError((err as Error).message); setBusy(false);
      }
    }}>
      <div className="mb-3 flex flex-col items-center gap-4">
        {photo ? <>
          <canvas ref={canvas} width={SIZE} height={SIZE} className="size-40 rounded-full" aria-label="Aperçu de la nouvelle photo" />
          <div className="flex flex-col gap-3 self-stretch">{slider("Zoom", "zoom", 1, 3)}{slider("Position horizontale", "x", 0, 1)}{slider("Position verticale", "y", 0, 1)}</div>
        </> : <Avatar photo={photo === null ? null : user.photo} size="xl" />}
        <div className="flex flex-wrap justify-center gap-2">
          <Button className="min-h-11" onClick={() => file.current?.click()}>{has ? "Remplacer la photo" : "Ajouter une photo"}</Button>
          {has && <Button variant="danger" className="min-h-11" onClick={() => setPhoto(null)}>Supprimer la photo</Button>}
        </div>
      </div>
      <input ref={file} type="file" accept="image/*" hidden onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (!f) return;
        setError("");
        try {
          setPhoto(await loadImage(f));
          setCrop({ zoom: 1, x: 0.5, y: 0.5 });
        } catch (err) { setError((err as Error).message); }
      }} />
      <NameFields {...name} set={(k, v) => setName({ ...name, [k]: v })} />
      <FormError>{error}</FormError>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <Button className="min-h-11" onClick={onCancel}>Annuler</Button>
        <Button type="submit" variant="primary" className="min-h-11" disabled={busy}>Enregistrer</Button>
      </div>
    </form>
  );
}
