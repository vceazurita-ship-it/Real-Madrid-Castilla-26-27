"use client";

/*
| ICONOS DE LA CASILLA DEL CALENDARIO (17/12/2026, estilo visual común; jueces
| de fútbol y marketing: «“Ver la sesión → / Jugadores sesión → / Análisis del
| entreno →” se repite en cada día: tres iconos»). Los usan /micro_calendar y
| /calendar_general. No hay menú «⋯» porque la rejilla del mes va dentro de un
| contenedor con desplazamiento horizontal que recortaría el panel flotante.
| Cada icono lleva su nombre en `title` y `aria-label`; pulsarlo no abre el día.
*/

import Link from "next/link";
import type { ReactNode } from "react";

/** Clase común de un icono de la casilla (también para BotonGolesEnVideo). */
export const CLASE_ICONO_CASILLA =
  "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-white/10 bg-white/[0.04] text-white/70 transition hover:border-[#C8A96B]/60 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C8A96B]";

export function IconoCasilla({ href, titulo, children }: { href: string; titulo: string; children: ReactNode }) {
  return (
    <Link href={href} title={titulo} aria-label={titulo} onClick={(e) => e.stopPropagation()} className={CLASE_ICONO_CASILLA}>
      {children}
    </Link>
  );
}

/** La fila de iconos de una casilla. */
export function FilaIconosCasilla({ children, etiqueta }: { children: ReactNode; etiqueta: string }) {
  return (
    <span role="group" aria-label={etiqueta} className="flex flex-wrap items-center gap-1 pt-0.5">
      {children}
    </span>
  );
}
