"use client";

/**
 * El panel del PDF «al gusto» (07/12/2026): casillas por bloque, tres
 * plantillas (Cuerpo técnico, Jugadores, Completo), recuerda la última
 * elección en este aparato y enseña antes de bajar qué hojas saldrán y
 * cuántas. La descarga va en segundo plano (`encargaDescarga`, como el resto
 * de la casa) y fotografía la pantalla visible (`pantalla: true`).
 */

import { useEffect, useRef, useState } from "react";
import { FileDown, X } from "lucide-react";

import { estimaHojas, exportaInformePdf } from "@/components/abp-informe/exporta-pdf";
import { aviso } from "@/lib/avisos";
import { encargaDescarga } from "@/lib/trabajos/descargas";

export type BloqueInforme = { id: string; titulo: string };

type Plantilla = "tecnico" | "jugadores" | "completo";

const PLANTILLAS: { key: Plantilla; nombre: string; detalle: string; ids: string[] | "todos" | "todosMenosAcciones" }[] = [
  { key: "tecnico", nombre: "Cuerpo técnico", detalle: "Todos los bloques", ids: "todosMenosAcciones" },
  { key: "jugadores", nombre: "Jugadores", detalle: "Veredicto con qué hacer, dónde cae, remate, rematadores y coste", ids: ["veredicto", "caida", "remate", "rematadores", "coste"] },
  { key: "completo", nombre: "Completo", detalle: "Todo, con el saque a saque", ids: "todos" },
];

const CLAVE = "abp-informe:pdf";

type Guardado = { plantilla: Plantilla | null; ids: string[] };

function lee(): Guardado | null {
  try {
    const v = JSON.parse(window.localStorage.getItem(CLAVE) ?? "null");
    return v && Array.isArray(v.ids) ? (v as Guardado) : null;
  } catch {
    return null;
  }
}

function guarda(g: Guardado) {
  try {
    window.localStorage.setItem(CLAVE, JSON.stringify(g));
  } catch {
    /* sin almacenamiento: no se recuerda */
  }
}

const idsDe = (p: (typeof PLANTILLAS)[number], todos: BloqueInforme[]) =>
  p.ids === "todos" ? todos.map((b) => b.id) : p.ids === "todosMenosAcciones" ? todos.filter((b) => b.id !== "acciones").map((b) => b.id) : p.ids.filter((id) => todos.some((b) => b.id === id));

export function ExportarInforme({
  equipo = "",
  conclusiones = [],
  bloques,
  titular,
  periodo,
  hasta,
  jornada,
  antes,
}: {
  /** El equipo del informe si no es el Castilla (para la portada, el pie y el fichero). */
  equipo?: string;
  /** Las 3 conclusiones u órdenes principales, para la portada. */
  conclusiones?: string[];
  bloques: BloqueInforme[];
  titular: string;
  periodo: string;
  hasta: string;
  jornada: number | null;
  /** Lo que la pantalla tiene que desplegar antes de las fotos (el saque a saque entero). */
  antes?: (ids: string[]) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [eleccion, setEleccion] = useState<Guardado>({ plantilla: "tecnico", ids: [] });
  const [hojas, setHojas] = useState<Record<string, number>>({});
  const [ocupado, setOcupado] = useState(false);
  const caja = useRef<HTMLDivElement>(null);

  /* Al abrir: la última elección de este aparato y la medida de cada bloque. */
  const abre = () => {
    const g = lee();
    const p = PLANTILLAS.find((x) => x.key === (g?.plantilla ?? "tecnico"));
    setEleccion(g ? { plantilla: g.plantilla, ids: g.plantilla && p ? idsDe(p, bloques) : g.ids } : { plantilla: "tecnico", ids: idsDe(PLANTILLAS[0], bloques) });
    const medidas: Record<string, number> = {};
    for (const b of bloques) medidas[b.id] = estimaHojas(document.querySelector<HTMLElement>(`[data-bloque-abp="${b.id}"]`));
    setHojas(medidas);
    setAbierto(true);
  };

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => {
      if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false);
    };
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && setAbierto(false);
    document.addEventListener("mousedown", fuera);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("mousedown", fuera);
      document.removeEventListener("keydown", tecla);
    };
  }, [abierto]);

  const elegidos = bloques.filter((b) => eleccion.ids.includes(b.id));
  /* Los bloques de menos de media hoja comparten hoja con el siguiente. */
  const total = 1 + Math.max(1, Math.ceil(elegidos.reduce((s, b) => s + (hojas[b.id] ?? 1), 0) * 1.08));
  const enHojas = (f: number) => (f < 0.55 ? "media hoja" : `${Math.ceil(f)} ${Math.ceil(f) === 1 ? "hoja" : "hojas"}`);

  const usaPlantilla = (p: (typeof PLANTILLAS)[number]) => setEleccion({ plantilla: p.key, ids: idsDe(p, bloques) });
  const alterna = (id: string) =>
    setEleccion((e) => ({ plantilla: null, ids: e.ids.includes(id) ? e.ids.filter((x) => x !== id) : bloques.filter((b) => b.id === id || e.ids.includes(b.id)).map((b) => b.id) }));

  const descarga = () => {
    if (!elegidos.length) {
      aviso.aviso("Elige al menos un bloque para el PDF.");
      return;
    }
    guarda(eleccion);
    setAbierto(false);
    setOcupado(true);
    antes?.(elegidos.map((b) => b.id));
    const nombre = `informe-abp-ofensivo-${equipo ? `${equipo}-` : ""}${jornada ? `j${jornada}` : "temporada"}`;
    encargaDescarga({
      titulo: `PDF · Informe de ABP ofensivo${equipo ? ` de ${equipo}` : ""} · ${periodo}`,
      vuelta: "/abp-informe",
      pantalla: true,
      tarea: async ({ avanza, sueltaPantalla }) => {
        try {
          await new Promise((r) => setTimeout(r, 400));
          const nodos = elegidos
            .map((b) => ({ ...b, nodo: document.querySelector<HTMLElement>(`[data-bloque-abp="${b.id}"]`) }))
            .filter((b): b is BloqueInforme & { nodo: HTMLElement } => Boolean(b.nodo));
          const hecho = await exportaInformePdf({ bloques: nodos, titular, periodo, hasta, nombre, equipo, conclusiones, alPaso: avanza, alSoltar: sueltaPantalla });
          return { blob: hecho.blob, nombre: hecho.nombre };
        } finally {
          setOcupado(false);
        }
      },
    });
  };

  return (
    <div ref={caja} className="relative" data-export-hide>
      <button
        type="button"
        onClick={() => (abierto ? setAbierto(false) : abre())}
        disabled={ocupado || !bloques.length}
        aria-expanded={abierto}
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#C8A96B] bg-[#C8A96B] px-3.5 py-1.5 text-[13px] font-semibold text-black transition hover:bg-[#d8bc82] disabled:opacity-50 max-sm:min-h-[44px]"
      >
        <FileDown size={15} aria-hidden /> {ocupado ? "Preparando el PDF…" : "PDF a elegir"}
      </button>
      {abierto && (
        <div className="absolute right-0 z-40 mt-2 w-[min(92vw,420px)] rounded-2xl border border-white/12 bg-[#11161C] p-4 shadow-2xl sm:left-0 sm:right-auto" role="dialog" aria-label="Qué bloques van en el PDF">
          <div className="flex items-start justify-between gap-2">
            <p className="text-[14px] font-semibold text-white">Qué va en el PDF</p>
            <button type="button" onClick={() => setAbierto(false)} aria-label="Cerrar" className="rounded-lg p-1 text-white/60 hover:text-white">
              <X size={16} />
            </button>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {PLANTILLAS.map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => usaPlantilla(p)}
                aria-pressed={eleccion.plantilla === p.key}
                title={p.detalle}
                className={`rounded-xl border px-2 py-2 text-[12.5px] font-medium leading-tight transition ${eleccion.plantilla === p.key ? "border-[#C8A96B] bg-[#C8A96B] text-black" : "border-white/12 text-white/75 hover:text-white"}`}
              >
                {p.nombre}
              </button>
            ))}
          </div>
          <ul className="mt-3 max-h-[46vh] space-y-1 overflow-y-auto pr-1">
            <li className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-[13px] text-white/60">
              <span>Portada (escudo, titular, periodo y fecha)</span>
              <span className="tabular-nums">1 hoja</span>
            </li>
            {bloques.map((b) => (
              <li key={b.id}>
                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-[13px] text-white/85 hover:bg-white/[0.04]">
                  <span className="flex min-w-0 items-center gap-2">
                    <input type="checkbox" checked={eleccion.ids.includes(b.id)} onChange={() => alterna(b.id)} className="h-4 w-4 accent-[#C8A96B]" />
                    <span className="min-w-0">{b.titulo}</span>
                  </span>
                  <span className="shrink-0 tabular-nums text-white/55">
                    {enHojas(hojas[b.id] ?? 1)}
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-center justify-between gap-3 border-t border-white/10 pt-3">
            <p className="text-[13px] text-white/70">
              A4 apaisado · unas <b className="text-white">{total}</b> hojas
            </p>
            <button type="button" onClick={descarga} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#C8A96B] bg-[#C8A96B] px-3 py-1.5 text-[13px] font-semibold text-black hover:bg-[#d8bc82]">
              <FileDown size={14} aria-hidden /> Descargar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
