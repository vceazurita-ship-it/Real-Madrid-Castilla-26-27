"use client";

/*
| NOMBRES Y ESCUDOS EN LOS GRÁFICOS DE PUNTOS (26/11/2026)
|
| El analista: «que salgan los nombres de todos si se quiere y si no los que
| salen ahora, que sea una pestaña que pueda activarse o desactivarse» y,
| después, «que se puedan quitar o poner los escudos de todos los equipos según
| me apetezca visualmente». Va en los mapas de puntos: MapaDosEjes, la nube de
| equipos de DATA (Dispersion), Ocasiones que concede y el cuadrante del
| Laboratorio de ABP.
|
| - Nombres: cada gráfico abre en «Destacados» (no se guarda).
| - Escudos: «Todos» o «Sólo implicados» (el nuestro y el comparado/rival con
|   escudo; el resto, un punto). Se recuerda en este aparato y vale para todos
|   los gráficos a la vez.
|
| RÓTULOS EN TRES (04/12/2026, el analista: «que en todos salgan las opciones»):
| los gráficos que se suman ahora usan `rotulos`/`onRotulos` con «Destacados ·
| Todos · Ninguno». Destacados = lo que el gráfico rotulaba antes (lo nuestro,
| los de los avisos, el elegido); Ninguno = sólo puntos (el nombre, al pasar el
| ratón o al tocar). Los que ya tenían el par Destacados/Todos siguen igual.
*/

import { useSyncExternalStore } from "react";
import { Shield, Tags } from "lucide-react";

import { SelectorModoEquipo } from "@/components/data/visual/EtiquetaEquipo";

export type ModoRotulos = "destacados" | "todos" | "ninguno";

/** ¿Va rotulado este punto? `destacado` = lo que se rotula en «Destacados». */
export const vaRotulado = (modo: ModoRotulos, destacado: boolean) => modo === "todos" || (modo === "destacados" && destacado);

/** Cajas de texto que no se pisan: devuelve true y la apunta si cabe. */
export type CajaTexto = { x0: number; x1: number; y0: number; y1: number };
export function cabeCaja(caja: CajaTexto, cajas: CajaTexto[]): boolean {
  if (cajas.some((b) => caja.x0 < b.x1 && caja.x1 > b.x0 && caja.y0 < b.y1 && caja.y1 > b.y0)) return false;
  cajas.push(caja);
  return true;
}

export type PuntoRotulo = { id: string; x: number; y: number; r: number; texto: string; destacado: boolean; letra?: number };
export type SitioRotulo = { x: number; y: number; ancla: "start" | "middle" | "end" };

/**
 * Dónde va el nombre de cada punto de un plano sin que se pisen (04/12/2026).
 * Primero los destacados (en el orden dado) y luego el resto; los puntos son
 * obstáculos. Prueba a la derecha, a la izquierda, arriba y abajo (y en
 * diagonal con «Todos»). Un destacado que no cabe se pone igual; uno del resto
 * que no cabe se queda sin rótulo (su nombre sigue al pasar el ratón).
 */
export function colocaRotulos(
  puntos: PuntoRotulo[],
  modo: ModoRotulos,
  { ancho, alto, letra = 11, ocupado = [] }: { ancho: number; alto: number; letra?: number; ocupado?: CajaTexto[] },
): Map<string, SitioRotulo> {
  const fuera = new Map<string, SitioRotulo>();
  if (modo === "ninguno") return fuera;
  const cajas: CajaTexto[] = [...ocupado, ...puntos.map((p) => ({ x0: p.x - p.r, x1: p.x + p.r, y0: p.y - p.r, y1: p.y + p.r }))];
  const orden = [...puntos.filter((p) => p.destacado), ...(modo === "todos" ? puntos.filter((p) => !p.destacado) : [])];
  for (const p of orden) {
    const t = p.letra ?? letra;
    const w = p.texto.length * t * 0.58 + 2;
    const h = t + 1;
    const g = p.r + 3;
    const sitios: (SitioRotulo & { c: CajaTexto })[] = [
      { x: p.x + g, y: p.y + t * 0.35, ancla: "start", c: { x0: p.x + g, x1: p.x + g + w, y0: p.y - h / 2, y1: p.y + h / 2 } },
      { x: p.x - g, y: p.y + t * 0.35, ancla: "end", c: { x0: p.x - g - w, x1: p.x - g, y0: p.y - h / 2, y1: p.y + h / 2 } },
      { x: p.x, y: p.y - g - 1, ancla: "middle", c: { x0: p.x - w / 2, x1: p.x + w / 2, y0: p.y - g - h, y1: p.y - g } },
      { x: p.x, y: p.y + g + t - 1, ancla: "middle", c: { x0: p.x - w / 2, x1: p.x + w / 2, y0: p.y + g, y1: p.y + g + h } },
    ];
    if (modo === "todos") {
      sitios.push(
        { x: p.x + g - 2, y: p.y - g, ancla: "start", c: { x0: p.x + g - 2, x1: p.x + g - 2 + w, y0: p.y - g - h + 2, y1: p.y - g + 2 } },
        { x: p.x - g + 2, y: p.y - g, ancla: "end", c: { x0: p.x - g + 2 - w, x1: p.x - g + 2, y0: p.y - g - h + 2, y1: p.y - g + 2 } },
        { x: p.x + g - 2, y: p.y + g + t - 2, ancla: "start", c: { x0: p.x + g - 2, x1: p.x + g - 2 + w, y0: p.y + g - 2, y1: p.y + g + h - 2 } },
        { x: p.x - g + 2, y: p.y + g + t - 2, ancla: "end", c: { x0: p.x - g + 2 - w, x1: p.x - g + 2, y0: p.y + g - 2, y1: p.y + g + h - 2 } },
      );
    }
    const dentro = sitios.filter((s) => s.c.x0 >= 0 && s.c.x1 <= ancho && s.c.y0 >= 0 && s.c.y1 <= alto);
    const libres = cajas.filter((c) => !(c.x0 === p.x - p.r && c.y0 === p.y - p.r && c.x1 === p.x + p.r));
    const bueno = dentro.find((s) => !libres.some((b) => s.c.x0 < b.x1 && s.c.x1 > b.x0 && s.c.y0 < b.y1 && s.c.y1 > b.y0));
    const elegido = bueno ?? (p.destacado ? dentro[0] ?? sitios[0] : undefined);
    if (!elegido) continue;
    cajas.push(elegido.c);
    fuera.set(p.id, { x: elegido.x, y: elegido.y, ancla: elegido.ancla });
  }
  return fuera;
}

/** Trazo de fondo para que un rótulo se lea encima de las rayas (modo día y noche). */
export const FONDO_ROTULO = { paintOrder: "stroke", stroke: "var(--background)", strokeWidth: 2.5, strokeLinejoin: "round" } as const;

const CLAVE = "graficos:escudos";
const EVENTO = "graficos-escudos";

function lee(): boolean {
  try {
    return window.localStorage.getItem(CLAVE) !== "no";
  } catch {
    return true;
  }
}

function suscribe(aviso: () => void) {
  window.addEventListener(EVENTO, aviso);
  window.addEventListener("storage", aviso);
  return () => {
    window.removeEventListener(EVENTO, aviso);
    window.removeEventListener("storage", aviso);
  };
}

/** ¿Se pintan los escudos? (true por defecto; el servidor y la primera pintada, con escudos). */
export function useEscudosVisibles(): [boolean, (v: boolean) => void] {
  const visibles = useSyncExternalStore(suscribe, lee, () => true);
  const pon = (v: boolean) => {
    try {
      window.localStorage.setItem(CLAVE, v ? "si" : "no");
    } catch {
      /* sin almacenamiento: dura lo que la página */
    }
    window.dispatchEvent(new Event(EVENTO));
  };
  return [visibles, pon];
}

function Grupo<T extends string | boolean>({ etiqueta, icono, valor, opciones, onCambia }: { etiqueta: string; icono: "nombres" | "escudos"; valor: T; opciones: { v: T; t: string }[]; onCambia: (v: T) => void }) {
  const Icono = icono === "nombres" ? Tags : Shield;
  return (
    <div role="group" aria-label={etiqueta} className="inline-flex items-center gap-0.5 rounded-full border border-white/10 bg-white/[0.03] p-0.5 text-[12px]">
      <Icono className="ml-1.5 mr-0.5 h-3.5 w-3.5 text-white/45" aria-hidden />
      {opciones.map((o) => (
        <button
          key={String(o.v)}
          type="button"
          aria-pressed={valor === o.v}
          onClick={() => onCambia(o.v)}
          className={`min-h-[32px] rounded-full px-3 transition-colors ${valor === o.v ? "bg-white/15 font-semibold text-white" : "text-white/60 hover:text-white"}`}
        >
          {o.t}
        </button>
      ))}
    </div>
  );
}

export function InterruptorNombres({
  todos,
  onCambia,
  cuantos,
  escudos,
  onEscudos,
  equipos,
  rotulos,
  onRotulos,
}: {
  todos?: boolean;
  onCambia?: (v: boolean) => void;
  cuantos?: number;
  /** Si se pasan, sale también «Escudos: Sí · No». */
  escudos?: boolean;
  onEscudos?: (v: boolean) => void;
  /** Mapa de equipos: sale también «Escudo · Nombre · Ambos» (30/11/2026). */
  equipos?: boolean;
  /** «Destacados · Todos · Ninguno» (04/12/2026). Si se pasa, sustituye al par todos/onCambia. */
  rotulos?: ModoRotulos;
  onRotulos?: (v: ModoRotulos) => void;
}) {
  return (
    <div className="flex flex-wrap justify-end gap-2" data-export-hide>
      {equipos && <SelectorModoEquipo />}
      {onEscudos && escudos != null && (
        <Grupo
          etiqueta="Qué escudos se ven"
          icono="escudos"
          valor={escudos}
          opciones={[
            { v: true, t: "Todos los escudos" },
            { v: false, t: "Sólo implicados" },
          ]}
          onCambia={onEscudos}
        />
      )}
      {onRotulos && rotulos != null && (
        <Grupo<ModoRotulos>
          etiqueta="Nombres en el gráfico"
          icono="nombres"
          valor={rotulos}
          opciones={[
            { v: "destacados", t: "Destacados" },
            { v: "todos", t: cuantos ? `Todos (${cuantos})` : "Todos" },
            { v: "ninguno", t: "Ninguno" },
          ]}
          onCambia={onRotulos}
        />
      )}
      {!onRotulos && onCambia && todos != null && (
        <Grupo
          etiqueta="Nombres en el gráfico"
          icono="nombres"
          valor={todos}
          opciones={[
            { v: false, t: "Destacados" },
            { v: true, t: cuantos ? `Todos (${cuantos})` : "Todos" },
          ]}
          onCambia={onCambia}
        />
      )}
    </div>
  );
}
