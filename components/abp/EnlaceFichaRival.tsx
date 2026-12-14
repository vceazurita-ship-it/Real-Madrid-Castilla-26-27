/*
| LA FICHA DEL RIVAL DEL PARTIDO, CON EL RIVAL YA ELEGIDO (14/12/2026, jueces,
| tercera vuelta, marketing). En «Acción a acción» de ABP el partido nombraba
| al rival sin llevar a él. /rivals se abre con el equipo por nombre
| (`?equipo=NOMBRE`, como desde el calendario).
*/

import Link from "next/link";

export function EnlaceFichaRival({ rival, rotulo, className = "" }: { rival: string; rotulo: string; className?: string }) {
  if (!rival) return null;
  return (
    <Link
      href={`/rivals?equipo=${encodeURIComponent(rival)}`}
      className={`mr-2 mt-3 inline-flex min-h-9 items-center rounded-full border border-white/10 px-3 py-1.5 text-[12px] font-semibold hover:bg-white/[0.05] ${className}`}
      style={{ color: "var(--rmcf-gold-ink)" }}
    >
      {rotulo}
    </Link>
  );
}
