const sizes = {
  sm: "size-10",
  xl: "size-40",
  card: "size-20 min-[421px]:size-[104px] min-[961px]:size-40",
};

export function Avatar({ photo, size = "sm" }: { photo: string | null; size?: keyof typeof sizes }) {
  const cls = `inline-block shrink-0 rounded-full ${sizes[size]}`;
  return photo
    // eslint-disable-next-line @next/next/no-img-element -- photo servie par l'API, déjà en 512 px
    ? <img className={`${cls} object-cover`} src={photo} alt="" />
    // Image de référence, non retouchée : cadrée sur son disque.
    : <span aria-hidden="true" className={`${cls} bg-white bg-[url(/avatar-defaut.png)] bg-[length:142.5%] bg-[position:52.3%_59.3%] bg-no-repeat`} />;
}

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center text-[1.3rem] font-extrabold tracking-tight ${className}`}>
      <span className="mr-2.5 grid size-[34px] place-items-center rounded-lg bg-accent text-white">P</span>
      Plein<b className="text-accent">Plein.</b>
    </span>
  );
}
