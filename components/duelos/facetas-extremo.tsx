"use client";

/**
 * LAS CINCO FACETAS DEL EXTREMO (/duelos, 30/12/2026, idea de X aprobada por
 * el analista). Tira de desborde, centro, remate, creación y trabajo sin
 * balón, encendida desde el P60 frente a los extremos de la categoría con
 * 900′; «completo», «mixto» o «especialista» con la faceta más fuerte y la más
 * floja; tocar una faceta abre sus métricas; un botón ordena a los extremos de
 * la categoría por facetas. Cuentas en `lib/duelos-facetas-extremo.ts`.
 */

import { useMemo, useState } from "react";

import { tinta } from "@/components/data/graficas";
import { ESTADO, InfoTip, ORO_CP, Pastilla } from "@/components/ui/kit";
import type { FilaJugador } from "@/lib/data-analisis/leer";
import type { JugadorDuelo } from "@/lib/duelos";
import {
  FACETAS,
  facetasDe,
  lineaDelExtremo,
  MINUTOS_VARA_EXTREMOS,
  PERCENTIL_ENCENDIDA,
  rankingDeExtremos,
  varaDeExtremos,
  type ClaveFaceta,
  type EtiquetaExtremo,
  type FacetasExtremo,
} from "@/lib/duelos-facetas-extremo";
import { nombreMetrica } from "@/lib/rivals/hueco-plantilla";

const COLOR_ETIQUETA: Record<EtiquetaExtremo, string> = { completo: ESTADO.bien, mixto: ESTADO.medio, especialista: ESTADO.bajo };
const RANKING_VISIBLE = 12;

const cifra = (columna: string, v: number) => (/%\s*$/.test(columna) ? `${v.toFixed(1).replace(".", ",")} %` : `${v.toFixed(2).replace(".", ",")} por 90′`);

export function FacetasDelExtremo({ jugadores, todos }: { jugadores: JugadorDuelo[]; todos: FilaJugador[] }) {
  const vara = useMemo(() => varaDeExtremos(todos), [todos]);
  const lista = useMemo(
    () => jugadores.map((j) => ({ j, f: j.wyscout && j.wyscout.minutos >= 90 ? facetasDe(j.wyscout, vara) : null })).filter((x): x is { j: JugadorDuelo; f: FacetasExtremo } => x.f !== null),
    [jugadores, vara],
  );
  if (vara.length < 10 || !lista.length) return null;
  return (
    <div id="x-idea-2137228151545635078-1" className="mt-3 grid min-w-0 gap-2" onClick={(e) => e.stopPropagation()}>
      {lista.map(({ j, f }) => (
        <Ficha key={j.clave} nombre={j.corto ?? j.nombre} f={f} vara={vara} />
      ))}
    </div>
  );
}

function Tira({ f, abierta, onToca, pequeña = false }: { f: FacetasExtremo; abierta?: ClaveFaceta | null; onToca?: (k: ClaveFaceta) => void; pequeña?: boolean }) {
  return (
    <div className={`grid min-w-0 grid-cols-5 ${pequeña ? "gap-0.5" : "gap-1"}`}>
      {f.facetas.map((x) => {
        const on = x.encendida;
        const estilo = { background: on ? `${ORO_CP}33` : tinta(0.05), borderColor: abierta === x.clave ? ORO_CP : on ? `${ORO_CP}88` : tinta(0.12) };
        const dentro = pequeña ? (
          <span className="font-mono text-[10px] tabular-nums text-white/80">{x.percentil ?? "—"}</span>
        ) : (
          <>
            <span className="block truncate text-[10px] text-white/70">{x.nombre}</span>
            <span className={`block font-mono text-[12px] font-semibold tabular-nums ${on ? "text-white" : "text-white/55"}`}>{x.percentil === null ? "—" : `P${x.percentil}`}</span>
          </>
        );
        return onToca ? (
          <button key={x.clave} type="button" onClick={() => onToca(x.clave)} aria-pressed={abierta === x.clave} title={`${x.nombre}: P${x.percentil ?? "—"}`} className="min-w-0 rounded-md border px-1 py-1 text-center" style={estilo}>
            {dentro}
          </button>
        ) : (
          <span key={x.clave} title={`${x.nombre}: P${x.percentil ?? "—"}`} className="min-w-0 rounded border px-0.5 text-center" style={estilo}>
            {dentro}
          </span>
        );
      })}
    </div>
  );
}

function Ficha({ nombre, f, vara }: { nombre: string; f: FacetasExtremo; vara: FilaJugador[] }) {
  const [abierta, setAbierta] = useState<ClaveFaceta | null>(null);
  const [ranking, setRanking] = useState(false);
  const faceta = f.facetas.find((x) => x.clave === abierta) ?? null;
  const orden = useMemo(() => (ranking ? rankingDeExtremos(vara) : []), [ranking, vara]);
  const suPuesto = orden.findIndex((r) => r.jugador === f.jugador && r.equipo === f.equipo);

  return (
    <div className="min-w-0 rounded-xl border border-white/[0.08] bg-white/[0.02] p-2.5">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#C8A96B]">Facetas · {nombre}</p>
        <Pastilla color={COLOR_ETIQUETA[f.etiqueta]}>
          {f.etiqueta} · {f.encendidas} de 5
        </Pastilla>
        {f.muestraCorta && <Pastilla color={ESTADO.neutro}>tendencia</Pastilla>}
        <InfoTip etiqueta="Cómo se lee: facetas del extremo">
          <p>
            Cada faceta es la media de los percentiles de sus métricas de Wyscout contra los extremos de la categoría con {MINUTOS_VARA_EXTREMOS}′ o más ({vara.length}); se enciende desde el P{PERCENTIL_ENCENDIDA}. 4-5 encendidas: completo; 2-3:
            mixto; 0-1: especialista.
          </p>
          <p className="mt-2">{FACETAS.map((x) => `${x.nombre}: ${x.columnas.map(nombreMetrica).join(", ").toLowerCase()}`).join(". ")}.</p>
          {f.muestraCorta && <p className="mt-2">Lleva menos de {MINUTOS_VARA_EXTREMOS}′: tómalo como tendencia.</p>}
        </InfoTip>
      </div>
      <p className="mt-1 text-[12px] text-white/65">{lineaDelExtremo(f)}</p>
      <div className="mt-2">
        <Tira f={f} abierta={abierta} onToca={(k) => setAbierta((a) => (a === k ? null : k))} />
      </div>
      {faceta && (
        <ul className="mt-2 grid min-w-0 gap-0.5 text-[12px]">
          {faceta.metricas.map((m) => (
            <li key={m.columna} className="flex min-w-0 items-baseline justify-between gap-2">
              <span className="min-w-0 truncate text-white/70">{m.nombre}</span>
              <span className="shrink-0 font-mono tabular-nums text-white/85">
                {cifra(m.columna, m.valor)} · P{m.percentil}
              </span>
            </li>
          ))}
          {!faceta.metricas.length && <li className="text-white/50">Sin métricas con volumen suficiente.</li>}
        </ul>
      )}
      <button type="button" onClick={() => setRanking((v) => !v)} className="mt-2 text-[11px] font-semibold text-[#C8A96B] underline-offset-2 hover:underline" aria-expanded={ranking}>
        {ranking ? "Cerrar la lista" : "Ordenar a los extremos de la categoría por facetas"}
      </button>
      {ranking && (
        <ol className="mt-2 grid min-w-0 gap-1">
          {orden.slice(0, RANKING_VISIBLE).map((r, i) => (
            <li key={r.jugador + r.equipo} className={`grid min-w-0 grid-cols-[1.5rem_minmax(0,1fr)_minmax(0,7.5rem)] items-center gap-2 text-[11px] ${i === suPuesto ? "font-semibold text-white" : "text-white/70"}`}>
              <span className="font-mono tabular-nums text-white/45">{i + 1}</span>
              <span className="min-w-0 truncate">
                {r.jugador} <span className="text-white/45">· {r.equipo}</span>
              </span>
              <Tira f={r} pequeña />
            </li>
          ))}
          {suPuesto >= RANKING_VISIBLE && (
            <li className="text-[11px] text-white/60">
              {f.jugador}: {suPuesto + 1}.º de {orden.length}
            </li>
          )}
        </ol>
      )}
    </div>
  );
}
