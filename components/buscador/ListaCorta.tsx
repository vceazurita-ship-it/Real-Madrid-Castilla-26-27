"use client";

/*
| «MI LISTA» (04/12/2026): los guardados con la estrella, con su nota, su
| índice con los pesos de ahora, abrir la ficha, quitar y exportar a CSV.
*/

import { Download, Star, Trash2, UserRound } from "lucide-react";

import { aCsv, descarga, nombreArchivo } from "@/lib/buscador/csv";
import { notaGuardado, quitaGuardado, type Guardado } from "@/lib/buscador/lista";
import { puestoEs, type Resultado } from "@/lib/buscador/modelo";

export function ListaCorta({ lista, resuelve, abre }: { lista: Guardado[]; resuelve: (id: string) => Resultado | null; abre: (id: string) => void }) {
  const exporta = () => {
    const filas = lista.map((g) => {
      const r = resuelve(g.id);
      return [g.nombre, g.equipo, g.ligaCorto, puestoEs(g.posicion.split(",")[0]), r?.j.edad ?? g.edad, r?.j.min ?? g.min, r ? r.ajustado : null, g.anadido, g.nota];
    });
    descarga(nombreArchivo("mi-lista-buscador"), aCsv(["Jugador", "Equipo", "Liga", "Puesto", "Edad", "Minutos", "Índice (con los pesos de ahora)", "Guardado el", "Nota"], filas));
  };
  if (!lista.length)
    return (
      <p className="flex items-start gap-2 text-sm text-white/65">
        <Star size={16} aria-hidden className="mt-0.5 shrink-0" />
        Aún no hay nadie. Toca la estrella de una fila o de la ficha para guardarlo aquí; se queda en este aparato.
      </p>
    );
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-white/55">{lista.length} guardados en este aparato. El índice, con los pesos y el ajuste de ahora.</p>
        <button type="button" onClick={exporta} className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-xs font-semibold text-white/75 hover:bg-white/[0.06] hover:text-white">
          <Download size={13} aria-hidden /> Exportar a CSV
        </button>
      </div>
      <ul className="space-y-2">
        {lista.map((g) => {
          const r = resuelve(g.id);
          return (
            <li key={g.id} className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-white">{g.nombre}</p>
                  <p className="truncate text-[11px] text-white/55">
                    {g.equipo} · {g.ligaCorto} · {puestoEs(g.posicion.split(",")[0])} · {r?.j.edad ?? g.edad ?? "?"} años · {r?.j.min ?? g.min}′
                  </p>
                </div>
                {r && (
                  <span className="shrink-0 text-right">
                    <span className="block font-['Barlow_Condensed_Club',sans-serif] text-xl font-semibold leading-none text-white tabular-nums">{Math.round(r.ajustado)}</span>
                    <span className="text-[10px] text-white/40">índice</span>
                  </span>
                )}
                {r && (
                  <button type="button" onClick={() => abre(g.id)} title={`Abrir la ficha de ${g.nombre}`} aria-label={`Abrir la ficha de ${g.nombre}`} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-white/55 hover:bg-white/[0.06] hover:text-white">
                    <UserRound size={14} aria-hidden />
                  </button>
                )}
                <button type="button" onClick={() => quitaGuardado(g.id)} title="Quitar de mi lista" aria-label={`Quitar a ${g.nombre} de mi lista`} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-white/55 hover:bg-white/[0.06] hover:text-white">
                  <Trash2 size={14} aria-hidden />
                </button>
              </div>
              <label className="mt-2 block">
                <span className="sr-only">Nota sobre {g.nombre}</span>
                <textarea
                  value={g.nota}
                  onChange={(e) => notaGuardado(g.id, e.target.value)}
                  rows={2}
                  placeholder="Nota libre: por qué lo guardas, qué mirar…"
                  className="w-full resize-y rounded-lg border border-white/10 bg-[#0B0F14] px-2 py-1.5 text-sm text-white placeholder:text-white/35"
                />
              </label>
              {!r && <p className="mt-1 text-[11px] text-white/45">Ya no está en los datos de ahora (puede haber cambiado de equipo).</p>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
