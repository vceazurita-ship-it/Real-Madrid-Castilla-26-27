"use client";

/*
| «Ir a ▾» (17/12/2026, estilo visual común, jueces de partido): la fila «A UN
| TOQUE» de robos, pérdidas y faltas (9 chips, apilados en el móvil) pasa a un
| Desplegable del kit. Los mismos enlaces, en el mismo orden; los que abren el
| pop-up de goles en vídeo se quedan fuera del menú, como icono a su lado (el
| pop-up se cerraría con el menú). Sólo lo usan las pantallas del laboratorio
| de robos, pérdidas y faltas.
*/

import Link from "next/link";
import { ArrowUpRight, ChevronDown } from "lucide-react";

import { Desplegable } from "@/components/ui/kit";
import { BotonGolesEnVideo } from "@/components/rivals/BotonGolesEnVideo";
import type { EnlaceRapido } from "@/components/ui/EnlacesRapidos";

const CHIP_ICONO =
  "inline-flex min-h-[36px] min-w-0 max-w-full items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2 text-xs font-semibold text-white/80 transition hover:bg-white/[0.07] hover:text-white";

export function IrA({ enlaces, etiqueta = "Ir a", className = "" }: { enlaces: EnlaceRapido[]; etiqueta?: string; className?: string }) {
  const visibles = enlaces.filter((e) => Boolean(e.href) || Boolean(e.golesEnVideo?.equipo));
  const menu = visibles.filter((e) => !e.golesEnVideo);
  const goles = visibles.filter((e) => e.golesEnVideo);
  if (visibles.length === 0) return null;
  return (
    <div className={`flex min-w-0 flex-wrap items-center gap-1.5 ${className}`}>
      {menu.length > 0 && (
        <Desplegable
          etiqueta={etiqueta}
          ancho={320}
          boton={
            <>
              {etiqueta} <ChevronDown size={13} aria-hidden />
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
      {goles.map((e) => {
        const Icono = e.icono ?? ArrowUpRight;
        return (
          <BotonGolesEnVideo key={`goles|${e.texto}`} {...e.golesEnVideo!} title={e.title ?? e.texto} className={CHIP_ICONO}>
            <Icono size={14} aria-hidden className="shrink-0 text-[#C8A96B]" />
            <span className="min-w-0 truncate max-sm:sr-only">{e.texto}</span>
          </BotonGolesEnVideo>
        );
      })}
    </div>
  );
}
