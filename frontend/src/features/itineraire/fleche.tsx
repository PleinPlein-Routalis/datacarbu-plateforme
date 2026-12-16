const ANGLES: Record<string, number> = { "tout-droit": 0, depart: 0, droite: 90, gauche: -90, "legerement-droite": 45, "legerement-gauche": -45, "fortement-droite": 135, "fortement-gauche": -135, "demi-tour": 180 };

/** Pictogramme d'une manœuvre. */
export function Fleche({ manoeuvre, className = "size-6" }: { manoeuvre: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {manoeuvre === "rond-point" ? <><circle cx="12" cy="13" r="6" /><path d="M12 7V2M9 5l3-3 3 3" /></>
      : manoeuvre === "arrivee" || manoeuvre === "etape" ? <><path d="M6 22V3h12l-3 5 3 5H6" /></>
      : <path transform={`rotate(${ANGLES[manoeuvre] ?? 0} 12 12)`} d="M12 21V4M5.5 10.5 12 4l6.5 6.5" />}
    </svg>
  );
}
