"use client";

/**
 * ABP DEFENSIVO DE LA CATEGORÍA (10/12/2026, el analista: «en ¿Cómo se marcan
 * los goles a balón parado en la categoría? una visualización muy clara sólo
 * en referencia al ABP defensivo»).
 *
 * Una barra por equipo del grupo: los goles a balón parado que ENCAJA, partida
 * por el tipo de saque (córner, falta lateral, falta directa, saque de banda y
 * penalti), de menos a más, con la mediana del grupo. El dato es el mismo de
 * la pestaña (eventos de Wyscout): un gol encajado es la acción en la que el
 * equipo es el `rival` del que remata. Pinchar un equipo lo deja elegido «en
 * contra» en el resto de la pestaña (dónde cae, cómo llega, la lista).
 *
 * Colores: la paleta categórica validada (skill dataviz, validate_palette.js,
 * pasa en día y noche); en día, contraste < 3:1 en cuatro tonos → cada barra
 * lleva su total escrito, la leyenda siempre y el detalle al pasar el ratón.
 */

import { useMemo } from "react";

import { EtiquetaEquipo } from "@/components/data/visual/EtiquetaEquipo";
import type { TipoAccion } from "@/lib/abp-lab/acciones";

type AccionDef = { eq?: string; rival?: string; t: TipoAccion; r?: string; xg?: number | null };

const TIPOS: { t: TipoAccion; texto: string; corto: string }[] = [
  { t: "corner", texto: "Córner", corto: "córner" },
  { t: "falta", texto: "Falta lateral", corto: "falta lateral" },
  { t: "directa", texto: "Falta directa", corto: "falta directa" },
  { t: "banda", texto: "Saque de banda", corto: "banda" },
  { t: "penalti", texto: "Penalti", corto: "penalti" },
];

export const CSS_TIPOS_ABP = `
.abp-def { --def-corner: #338ced; --def-falta: #e76624; --def-directa: #00a888; --def-banda: #d28e05; --def-penalti: #e24d8b; }
:root[data-theme="light"] .abp-def { --def-corner: #257de0; --def-falta: #f47230; --def-directa: #00b894; --def-banda: #f2a600; --def-penalti: #ee7fac; }
`;

export const COLOR_TIPO_ABP: Record<TipoAccion, string> = {
  corner: "var(--def-corner)",
  falta: "var(--def-falta)",
  directa: "var(--def-directa)",
  banda: "var(--def-banda)",
  penalti: "var(--def-penalti)",
};

const dec = (v: number, n = 2) => v.toFixed(n).replace(".", ",");

function mediana(v: number[]) {
  if (!v.length) return 0;
  const s = [...v].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);

  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export type FilaDefensa = {
  equipo: string;
  partidos: number;
  goles: number;
  porTipo: Record<TipoAccion, number>;
  remates: number;
  xg: number;
};

/** Goles, remates y xG que encaja cada equipo a balón parado (sólo los tipos pedidos). */
export function filasDefensa(acciones: AccionDef[], equipos: string[], titulos: string[], tipos: TipoAccion[]): FilaDefensa[] {
  const m = new Map<string, FilaDefensa>();

  for (const e of equipos) {
    const partidos = titulos.filter((t) => t.startsWith(`${e} - `) || t.includes(` - ${e} `)).length;

    m.set(e, { equipo: e, partidos, goles: 0, porTipo: { corner: 0, falta: 0, directa: 0, banda: 0, penalti: 0 }, remates: 0, xg: 0 });
  }

  for (const a of acciones) {
    const f = a.rival ? m.get(a.rival) : undefined;

    if (!f || !tipos.includes(a.t)) continue;

    f.remates++;
    f.xg += a.xg ?? 0;

    if (a.r === "gol") {
      f.goles++;
      f.porTipo[a.t]++;
    }
  }

  return [...m.values()].sort((a, b) => a.goles - b.goles || a.xg - b.xg || a.equipo.localeCompare(b.equipo, "es"));
}

export function AbpDefensivoEquipos({
  filas,
  tipos,
  nosotros,
  proximo,
  elegido,
  onEquipo,
}: {
  filas: FilaDefensa[];
  tipos: TipoAccion[];
  nosotros: string;
  proximo: string;
  elegido: string;
  onEquipo: (equipo: string) => void;
}) {
  const visibles = TIPOS.filter((x) => tipos.includes(x.t) && filas.some((f) => f.porTipo[x.t] > 0));
  const max = Math.max(1, ...filas.map((f) => f.goles));
  const med = useMemo(() => mediana(filas.map((f) => f.goles)), [filas]);

  if (filas.length < 2) return null;

  return (
    <div className="abp-def min-w-0">
      <style>{CSS_TIPOS_ABP}</style>

      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-white/65" aria-label="Leyenda: tipo de saque del gol encajado">
        {visibles.map((x) => (
          <span key={x.t} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: COLOR_TIPO_ABP[x.t] }} /> {x.texto}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-0 border-l-2 border-dashed" style={{ borderColor: "rgb(var(--rmcf-ink-rgb) / 0.6)" }} /> Mediana del grupo, {dec(med, 1)}
        </span>
      </div>

      <p className="mb-1 grid grid-cols-[minmax(0,7.5rem)_1fr_3.25rem] gap-2 text-[10px] uppercase tracking-wider text-white/35 sm:grid-cols-[minmax(0,11rem)_1fr_5.5rem]">
        <span>De menos a más</span>
        <span>Goles encajados a balón parado</span>
        <span className="text-right">Total</span>
      </p>

      <ol className="space-y-[3px]">
        {filas.map((f, i) => {
          const marca = f.equipo === nosotros ? "nosotros" : f.equipo === proximo ? "proximo" : "";
          const titulo = `${f.equipo}: ${f.goles} gol${f.goles === 1 ? "" : "es"} encajado${f.goles === 1 ? "" : "s"} a balón parado en ${f.partidos} partidos (${dec(f.partidos ? f.goles / f.partidos : 0)} por partido)${
            f.goles ? ` · ${visibles.filter((x) => f.porTipo[x.t]).map((x) => `${f.porTipo[x.t]} de ${x.corto}`).join(", ")}` : ""
          } · ${f.remates} remates en contra · ${dec(f.xg, 1)} xG en contra`;

          return (
            <li key={f.equipo}>
              <button
                type="button"
                onClick={() => onEquipo(f.equipo)}
                title={`${titulo}. Pincha para ver dónde y cómo los encaja`}
                aria-label={`${i + 1}. ${titulo}`}
                aria-pressed={elegido === f.equipo}
                className={`grid w-full grid-cols-[minmax(0,7.5rem)_1fr_3.25rem] items-center gap-2 rounded-md px-1 py-[3px] text-left text-[12px] hover:bg-white/[0.05] sm:grid-cols-[minmax(0,11rem)_1fr_5.5rem] ${
                  elegido === f.equipo ? "bg-white/[0.07]" : marca === "nosotros" ? "bg-[#C8A96B]/10" : ""
                }`}
              >
                <span className="flex min-w-0 items-center gap-1">
                  <EtiquetaEquipo
                    nombre={f.equipo}
                    corto
                    lado={14}
                    textoClassName={marca === "nosotros" ? "font-semibold text-[#C8A96B]" : marca === "proximo" ? "font-semibold text-[#4F8FE8]" : "text-white/80"}
                  />
                </span>

                <span className="relative block h-4">
                  <span className="absolute inset-y-0 left-0 flex gap-[2px]" style={{ width: `${(f.goles / max) * 100}%` }}>
                    {visibles.map((x) =>
                      f.porTipo[x.t] ? (
                        <span key={x.t} className="h-full first:rounded-l-[3px] last:rounded-r-[3px]" style={{ flexGrow: f.porTipo[x.t], flexBasis: 0, background: COLOR_TIPO_ABP[x.t] }} />
                      ) : null,
                    )}
                  </span>
                  {marca === "nosotros" && <span className="absolute inset-y-[-2px] left-[-2px] rounded-[4px] border-2 border-[#C8A96B]" style={{ width: `calc(${(f.goles / max) * 100}% + 4px)` }} />}
                  <span className="absolute inset-y-[-3px] border-l-2 border-dashed" style={{ left: `${(med / max) * 100}%`, borderColor: "rgb(var(--rmcf-ink-rgb) / 0.55)" }} />
                </span>

                <span className="text-right tabular-nums">
                  <span className="font-semibold text-white">{f.goles}</span>
                  <span className="hidden text-white/45 sm:inline"> · {dec(f.partidos ? f.goles / f.partidos : 0)}/p</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
