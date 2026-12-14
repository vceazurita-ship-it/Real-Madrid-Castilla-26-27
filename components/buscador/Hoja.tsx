"use client";

/*
| LA HOJA DEL BUSCADOR (04/12/2026): la ficha en el móvil, los filtros en un
| cajón, el comparador y «Mi lista». Velo con `.modal-veil` (nunca bg-black/NN:
| en modo día pintaría de blanco el texto del panel), «✕ Cerrar» y Esc.
| `lado`: "abajo" (pantalla completa en el móvil, centrada en escritorio) o
| "izquierda" (cajón de filtros).
| 14/12/2026 (tercera vuelta, análisis): "inferior", la ficha en el móvil como
| hoja que sube desde abajo (hasta el 92 % del alto) y, al cambiar de jugador
| con la hoja abierta, vuelve arriba para que se vea su cabecera.
*/

import { useEffect, useRef, useSyncExternalStore, type ReactNode } from "react";
import { X } from "lucide-react";

export function Hoja({ titulo, abierta, cierra, children, lado = "abajo", ancho = "max-w-3xl" }: { titulo: string; abierta: boolean; cierra: () => void; children: ReactNode; lado?: "abajo" | "izquierda" | "inferior"; ancho?: string }) {
  useEffect(() => {
    if (!abierta) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") cierra();
    };
    window.addEventListener("keydown", tecla);
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", tecla);
      document.body.style.overflow = antes;
    };
  }, [abierta, cierra]);
  const cuerpo = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (abierta) cuerpo.current?.scrollTo({ top: 0 });
  }, [abierta, titulo]);
  if (!abierta) return null;
  const panel =
    lado === "izquierda"
      ? "absolute inset-y-0 left-0 w-full max-w-sm"
      : lado === "inferior"
        ? `absolute inset-x-0 bottom-0 max-h-[92dvh] rounded-t-2xl sm:inset-x-4 sm:bottom-6 sm:mx-auto sm:rounded-2xl ${ancho}`
        : `absolute inset-0 sm:inset-x-4 sm:inset-y-6 sm:mx-auto sm:rounded-2xl ${ancho}`;
  return (
    <div className="modal-veil fixed inset-0 z-50" onClick={cierra}>
      <div role="dialog" aria-modal="true" aria-label={titulo} onClick={(e) => e.stopPropagation()} className={`${panel} flex flex-col overflow-hidden border border-white/10 bg-[#0B0F14] shadow-2xl`}>
        {lado === "inferior" && <span aria-hidden className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-white/20" />}
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-4 py-2.5">
          <h2 className="truncate text-sm font-semibold text-white">{titulo}</h2>
          <button type="button" onClick={cierra} className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 text-sm text-white/70 hover:bg-white/[0.06] hover:text-white">
            <X size={15} aria-hidden /> Cerrar
          </button>
        </header>
        <div ref={cuerpo} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-4">{children}</div>
      </div>
    </div>
  );
}

/* El ancho de la pantalla, sin leer `window` en el render (useSyncExternalStore; en el servidor, «ancho»). */
function useMedia(consulta: string) {
  return useSyncExternalStore(
    (aviso) => {
      const m = window.matchMedia(consulta);
      m.addEventListener("change", aviso);
      return () => m.removeEventListener("change", aviso);
    },
    () => window.matchMedia(consulta).matches,
    () => true,
  );
}
/** lg o más (1024 px): la ficha va al lado de la lista. */
export const useEsAncha = () => useMedia("(min-width: 1024px)");
/** xl o más (1280 px): los filtros, en columna fija a la izquierda. */
export const useEsMuyAncha = () => useMedia("(min-width: 1280px)");
