"use client";

/*
|--------------------------------------------------------------------------
| PIEZAS PEQUEÑAS DE /condicional (04/12/2026, revisión de los expertos)
|--------------------------------------------------------------------------
|
| - `useEstrecho`: si la pantalla es más estrecha que `px` (móvil), sin leerla
|   en el render del servidor (useSyncExternalStore con `false` de partida).
| - `IndiceFijo`: el índice de una vista, pegado debajo de las pestañas al
|   bajar, con la sección que se está viendo marcada.
| - `Plegable`: un panel plegado en el móvil y abierto en el ordenador.
| - `irAVista` / `EnlaceVista`: cambiar de vista con filtros en la dirección
|   (?vista=secuencias&fase=TD…) sin recargar; la vista nueva los lee al montar.
*/

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import type { FilaIndice, PartidoCondicional } from "@/lib/condicional";
import { FilaConFundido } from "@/components/ui/kit";

/* El mismo aviso que escucha `usePestanaUrl` (components/analisis/Pestanas.tsx). */
const EVENTO_PESTANA = "rmcf-pestana-url";

export function useEstrecho(px = 640) {
  return useSyncExternalStore(
    (aviso) => {
      const mq = window.matchMedia(`(max-width: ${px - 1}px)`);
      mq.addEventListener("change", aviso);
      return () => mq.removeEventListener("change", aviso);
    },
    () => window.matchMedia(`(max-width: ${px - 1}px)`).matches,
    () => false,
  );
}

/** Lee un parámetro de la dirección (tras hidratar) y lo sigue si cambia. */
export function useParametro(nombre: string) {
  return useSyncExternalStore(
    (aviso) => {
      window.addEventListener("popstate", aviso);
      window.addEventListener(EVENTO_PESTANA, aviso);
      return () => {
        window.removeEventListener("popstate", aviso);
        window.removeEventListener(EVENTO_PESTANA, aviso);
      };
    },
    () => new URLSearchParams(window.location.search).get(nombre) ?? "",
    () => "",
  );
}

/** La dirección de /condicional con la vista y sus filtros (se conserva el partido). */
export function hrefVista(partido: string, params: Record<string, string | number | null | undefined>, ancla?: string) {
  const q = new URLSearchParams({ partido });
  for (const [k, v] of Object.entries(params)) if (v != null && v !== "") q.set(k, String(v));
  return `/condicional?${q.toString()}${ancla ? `#${ancla}` : ""}`;
}

/** Cambia de vista con sus filtros sin recargar; los filtros que no se pasan se quitan. */
export function irAVista(params: Record<string, string | number | null | undefined>, ancla?: string) {
  try {
    const url = new URL(window.location.href);
    for (const k of ["vista", "fase", "orden", "tipo", "familia", "final", "jugador", "secuencia", "quien"]) if (!(k in params)) url.searchParams.delete(k);
    for (const [k, v] of Object.entries(params)) {
      if (v == null || v === "") url.searchParams.delete(k);
      else url.searchParams.set(k, String(v));
    }
    url.hash = ancla ? `#${ancla}` : "";
    window.history.pushState(window.history.state, "", url);
  } catch {
    return;
  }
  window.dispatchEvent(new Event(EVENTO_PESTANA));
  window.setTimeout(() => {
    const el = ancla ? document.getElementById(ancla) : null;
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    else window.scrollTo({ top: 0, behavior: "smooth" });
  }, 60);
}

export function EnlaceVista({ partido, params, ancla, className, title, children }: { partido: string; params: Record<string, string | number | null | undefined>; ancla?: string; className?: string; title?: string; children: ReactNode }) {
  return (
    <a
      href={hrefVista(partido, params, ancla)}
      title={title}
      className={className ?? "text-[#C8A96B] underline-offset-2 hover:underline"}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        irAVista(params, ancla);
      }}
    >
      {children}
    </a>
  );
}

/*
| EL ÍNDICE PEGADO (04/12/2026): se queda debajo de la tira de vistas al bajar y
| marca la sección que está en pantalla (la última cuyo título ya pasó el borde).
*/
export function IndiceFijo({ secciones }: { secciones: [string, string][] }) {
  const [activa, setActiva] = useState(secciones[0]?.[0] ?? "");
  const ids = secciones.map((s) => s[0]).join("|");
  useEffect(() => {
    const lista = ids.split("|");
    const mira = () => {
      let actual = lista[0] ?? "";
      for (const id of lista) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top < 170) actual = id;
      }
      setActiva((a) => (a === actual ? a : actual));
    };
    window.addEventListener("scroll", mira, { passive: true });
    return () => window.removeEventListener("scroll", mira);
  }, [ids]);
  /*
  | 17/12/2026 (el analista: «este menú se ve mal, no está bien integrado»): ya no es una
  | franja oscura de lado a lado con chips sueltos, sino la misma cápsula que los selectores
  | del kit (`Segmentos`): compacta, con borde, la sección en pantalla en oro y fija al bajar.
  | En el móvil se desliza con fundido en el borde (FilaConFundido).
  */
  return (
    <div style={{ top: "calc(var(--alto-cabecera, 0px) + 3.1rem)" }} className="pointer-events-none sticky z-10 flex py-1">
      <nav aria-label="En esta vista" className="pointer-events-auto max-w-full rounded-xl border border-white/10 bg-[#121820] p-0.5 shadow-[0_6px_18px_-8px_rgba(0,0,0,0.35)]">
        <FilaConFundido etiqueta="Secciones de esta vista" className="gap-0.5">
          {secciones.map(([id, t]) => {
            const on = activa === id;
            return (
              <a
                key={id}
                href={`#${id}`}
                aria-current={on ? "location" : undefined}
                className={`inline-flex min-h-[32px] shrink-0 items-center whitespace-nowrap rounded-[10px] px-3 text-xs font-medium transition-colors ${on ? "bg-[#C8A96B]/20 text-white shadow-[inset_0_0_0_1px_rgba(200,169,107,0.55)]" : "text-white/60 hover:text-white"}`}
              >
                {t}
              </a>
            );
          })}
        </FilaConFundido>
      </nav>
    </div>
  );
}

/** Plegado en el móvil, abierto en el ordenador; se puede abrir y cerrar a mano. */
export function Plegable({ titulo, children }: { titulo: string; children: ReactNode }) {
  const estrecho = useEstrecho(640);
  return (
    <details key={estrecho ? "m" : "o"} open={!estrecho} className="group [&_summary::-webkit-details-marker]:hidden">
      <summary className="m-3 flex min-h-[40px] cursor-pointer list-none items-center rounded-xl border border-white/10 px-3 text-sm text-white/70 group-open:hidden sm:hidden">
        {titulo} ▾
      </summary>
      {children}
    </details>
  );
}

/*
| LA PISTA DE «HAY MÁS» EN EL MÓVIL (11/12/2026, jueces: «Vídeo d», «Acc» y «Lo
| técni» se cortaban sin señal). Degradado y flecha al borde derecho; sólo en el
| móvil. El color del degradado es el del fondo (globals.css lo cambia en modo día).
*/
export function PistaMas() {
  return (
    <span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 z-10 flex w-10 items-center justify-end bg-gradient-to-l from-[#0B0F14] from-40% to-transparent pr-1 text-sm font-semibold text-[#C8A96B] sm:hidden">
      ›
    </span>
  );
}

/*
| UNA SOLA BASE DE PÉRDIDAS PARA TODA EL ÁREA (11/12/2026, jueces: «53 en
| Equipo, 51 en Presión, 52 en Jugadas: el cuerpo técnico deja de fiarse»).
| Todas son las mismas pérdidas en juego (cambio de dueño sostenido 3 s, fuera
| del balón parado); la presión sólo se mide en las que tienen la posición del
| balón de Opta en el momento de perder. La frase es la misma en todas las vistas.
*/
export function basePerdidas(p: PartidoCondicional) {
  const total = p.equipo.perdidasEnJuego;
  const medidas = p.acciones ? p.acciones.presionTrasPerdida.perdidas.length : null;
  const sinMedir = medidas == null ? 0 : Math.max(0, total - medidas);
  const nota =
    medidas == null
      ? null
      : sinMedir
        ? /* 14/12/2026 (fútbol): una frase limpia. */
          `${medidas} de las ${total} pérdidas en juego tienen dato de presión; en ${sinMedir === 1 ? "la otra" : `las otras ${sinMedir}`}, Opta no da dónde estaba el balón`
        : `las ${total} pérdidas en juego, todas con dato de presión`;
  return { total, medidas, sinMedir, nota };
}

/*
| LA REFERENCIA DE LOS OTROS PARTIDOS, DICHA COMO ES (11/12/2026, jueces:
| «nuestros otros 1 partido», «mediana de 2 jornadas»). Con uno, se nombra
| («frente a J14») y sin flecha; de 2 a 4, «media de n partidos · tendencia»;
| desde 5, la media sin marca.
*/
export const MIN_SERIE = 5;
export function refDeOtros(otros: FilaIndice[], n: number) {
  if (n <= 0) return null;
  if (n === 1) {
    const o = otros.find((x) => x.resumen) ?? otros[0];
    const nombre = o?.jornada ? `J${o.jornada}` : o ? `el partido contra ${o.rival}` : "el otro partido";
    return { uno: true, texto: `frente a ${nombre}, el único otro partido con GPS`, corto: `frente a ${nombre}`, tendencia: true };
  }
  return { uno: false, texto: `frente a la media de nuestros otros ${n} partidos con GPS`, corto: `media de ${n} partidos`, tendencia: n < MIN_SERIE };
}

/*
| PLAN DE PARTIDO Y FICHA DEL RIVAL CON EL RIVAL YA ELEGIDO (14/12/2026, análisis:
| «junto a la conclusión de presión, no sólo en la fila Este partido»). Los dos
| leen ?equipo=NOMBRE (match-preparation y rivals).
*/
export function hrefPlanRival(rival: string) {
  return `/match-preparation?equipo=${encodeURIComponent(rival)}`;
}
export function hrefFichaRival(rival: string) {
  return `/rivals?equipo=${encodeURIComponent(rival)}`;
}
export function EnlacesRival({ rival, className }: { rival: string; className?: string }) {
  if (!rival) return null;
  const chip = "inline-flex min-h-[32px] items-center rounded-lg border border-white/15 px-2.5 text-xs text-white/80 hover:border-white/30 hover:text-white";
  return (
    <span className={className ?? "flex flex-wrap gap-1.5"}>
      <Link href={hrefPlanRival(rival)} className={chip}>
        Plan de partido · {rival} ›
      </Link>
      <Link href={hrefFichaRival(rival)} className={chip}>
        Ficha del {rival} ›
      </Link>
    </span>
  );
}
