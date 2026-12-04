"use client";

/*
| LAS HERRAMIENTAS DE LA LISTA (04/12/2026): «Ordenar por» (con asc/desc) y
| «CSV» de lo que se ve. Van en la cabecera del panel de la lista.
*/

import { ArrowDownWideNarrow, ArrowUpNarrowWide, Download } from "lucide-react";

import type { OpcionOrden, Orden } from "@/lib/buscador/orden";

export function Herramientas({ orden, setOrden, opciones, exporta }: { orden: Orden; setOrden: (o: Orden) => void; opciones: OpcionOrden[]; exporta: () => void }) {
  const grupos = [...new Set(opciones.map((o) => o.grupo))];
  const valido = opciones.some((o) => o.k === orden.k) ? orden.k : opciones[0]?.k ?? "indice";
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
      <label className="flex min-w-0 items-center gap-1.5 text-xs text-white/55">
        <span className="shrink-0">Ordenar por</span>
        <select value={valido} onChange={(e) => setOrden({ k: e.target.value, asc: orden.asc })} className="h-8 min-w-0 max-w-[180px] rounded-lg border border-white/10 bg-[#0B0F14] px-1.5 text-xs text-white" aria-label="Ordenar por">
          {grupos.map((g) => (
            <optgroup key={g} label={g}>
              {opciones
                .filter((o) => o.grupo === g)
                .map((o) => (
                  <option key={o.k} value={o.k}>
                    {o.nombre}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
      </label>
      <button
        type="button"
        onClick={() => setOrden({ k: valido, asc: !orden.asc })}
        title={orden.asc ? "De menor a mayor (toca para darle la vuelta)" : "De mayor a menor (toca para darle la vuelta)"}
        aria-label={orden.asc ? "Orden ascendente" : "Orden descendente"}
        className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 text-white/70 hover:bg-white/[0.06] hover:text-white"
      >
        {orden.asc ? <ArrowUpNarrowWide size={14} aria-hidden /> : <ArrowDownWideNarrow size={14} aria-hidden />}
      </button>
      <button type="button" onClick={exporta} title="Descargar lo que se ve en un CSV para Excel" className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/10 px-2 text-xs font-semibold text-white/70 hover:bg-white/[0.06] hover:text-white">
        <Download size={13} aria-hidden /> CSV
      </button>
    </div>
  );
}
