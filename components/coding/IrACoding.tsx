"use client";

/*
| «Ir a ▾» del Coding (17/12/2026, estilo visual común, jueces de partido): la
| fila «A UN TOQUE» (7 chips y «Más») pasa a un Desplegable del kit, con los
| mismos enlaces en el mismo orden. Los que abren el pop-up de goles en vídeo
| quedan fuera del menú, como botón con icono a su lado (el pop-up se cerraría
| con el menú). Sólo lo usa /coding.
*/

import Link from "next/link";
import { ArrowUpRight, ChevronDown } from "lucide-react";

import { Desplegable } from "@/components/ui/kit";
import { BotonGolesEnVideo } from "@/components/rivals/BotonGolesEnVideo";
import type { EnlaceRapido } from "@/components/ui/EnlacesRapidos";

const CHIP_ICONO =
  "inline-flex min-h-[36px] min-w-0 max-w-full items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2 text-xs font-semibold text-white/80 transition hover:bg-white/[0.07] hover:text-white";

/** «Sus goles en vídeo» → «Sus goles»; «Cómo le marcan» → «Le marcan» (móvil). */
const textoCorto = (texto: string) => texto.replace(/ en vídeo$/i, "").replace(/^Cómo le marcan$/i, "Le marcan");

/** La vuelta a Clips del rival (25/12/2026): a la vista, no dentro de «Ir a». */
export function enlaceVisible(e: EnlaceRapido) {
  return Boolean(e.href) && e.href!.startsWith("/laboratorio/jugadores-rival");
}

export function IrACoding({ enlaces, className = "" }: { enlaces: EnlaceRapido[]; className?: string }) {
  const visibles = enlaces.filter((e) => Boolean(e.href) || Boolean(e.golesEnVideo?.equipo));
  const menu = visibles.filter((e) => !e.golesEnVideo);
  const fuera = visibles.filter(enlaceVisible);
  const goles = visibles.filter((e) => e.golesEnVideo);
  if (visibles.length === 0) return null;
  return (
    <div className={`flex min-w-0 flex-wrap items-center gap-1.5 ${className}`}>
      {goles.map((e) => {
        const Icono = e.icono ?? ArrowUpRight;
        return (
          <BotonGolesEnVideo key={`goles|${e.texto}`} {...e.golesEnVideo!} title={e.title ?? e.texto} className={CHIP_ICONO}>
            <Icono size={14} aria-hidden className="shrink-0 text-[#C8A96B]" />
            {/* 25/12/2026 (los jueces): en el móvil eran dos cámaras iguales sin texto; ahora, su nombre corto. */}
            <span className="min-w-0 truncate max-sm:hidden">{e.texto}</span>
            <span className="min-w-0 truncate sm:hidden">{textoCorto(e.texto)}</span>
          </BotonGolesEnVideo>
        );
      })}
      {fuera.map((e) => {
        const Icono = e.icono ?? ArrowUpRight;
        return (
          <Link key={`fuera|${e.href}`} href={e.href ?? ""} title={e.title ?? e.texto} className={`${CHIP_ICONO} border-[#C8A96B]/45`}>
            <Icono size={14} aria-hidden className="shrink-0 text-[#C8A96B]" />
            <span className="min-w-0 truncate">{e.texto}</span>
          </Link>
        );
      })}
      {menu.length > 0 && (
        <Desplegable
          etiqueta="Ir a: lo que completa este coding"
          ancho={320}
          boton={
            <>
              Ir a <ChevronDown size={13} aria-hidden />
            </>
          }
        >
          {(cierra) => (
            <ul className="grid gap-0.5">
              {menu.map((e) => {
                const Icono = e.icono ?? ArrowUpRight;
                return (
                  <li key={`${e.href}|${e.texto}`}>
                    <Link
                      href={e.href ?? ""}
                      title={e.title}
                      role="menuitem"
                      onClick={cierra}
                      className="flex min-h-10 items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] text-white/85 transition hover:bg-white/[0.06] hover:text-white"
                    >
                      <Icono size={14} aria-hidden className="shrink-0 text-[#C8A96B]" />
                      <span className="min-w-0">{e.texto}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Desplegable>
      )}
    </div>
  );
}
