"use client";

/*
|--------------------------------------------------------------------------
| LA PLANTILLA DEL LUNES (16/12/2026, los tres jueces)
|--------------------------------------------------------------------------
|
| «El lunes no hay un tablero jugador a jugador con su carga frente a su propia
| referencia: quién llega justo o sobrado y qué hace en MD+1 y MD+2.» Una fila por
| jugador de campo con GPS fiable del partido abierto: minutos, metros, HSR,
| sprints, aceleraciones + frenadas y picos de 1′ y 5′, cada cifra en % de SU
| media (sus otros partidos de 45′ o más, refJugador) y el semáforo de
| decisionLunes con su regla a la vista. Los de menos de 45′, lo que les falta
| frente a la mediana de su línea con el partido entero (faltaCompensa): es el
| compensatorio que antes vivía aparte en «Carga del partido».
| Todo sale del resumen por jugador (lib/condicional-partidos.ts, v3) y de la
| referencia única (lib/condicional-referencia.ts).
*/

import Link from "next/link";
import { ClipboardList } from "lucide-react";

import { fmt, nombresCortos, PUESTO_ES, type FilaIndice } from "@/lib/condicional";
import type { JugadorResumen } from "@/lib/condicional-partidos";
import { MEJOR, PEOR } from "@/components/data/graficas";
import {
  decisionLunes,
  faltaCompensa,
  refJugador,
  MIN_COMPENSA_AVISO,
  MIN_ENTERO,
  MIN_REF_JUGADOR,
  SEMAFORO,
  TEXTO_ESTADO,
  type Decision,
  type Estado,
  type Falta,
  type Referencia,
} from "@/lib/condicional-referencia";

const AZUL = "#4F8FE8";
const GRIS = "rgb(var(--rmcf-ink-rgb) / .45)";
/** El color de cada estado: por encima, naranja; en su nivel, verde; por debajo, azul; le falta partido, oro. */
export const COLOR_ESTADO: Record<Estado, string> = { sobre: PEOR, nivel: MEJOR, falta: AZUL, compensa: "#C8A96B", sinRef: GRIS };
/** El color de un % frente a su referencia (mismos cortes que el semáforo). */
export const colorPct = (v: number | null) => (v == null ? undefined : v > SEMAFORO.alto ? PEOR : v < SEMAFORO.bajo ? AZUL : MEJOR);

export const LINEA_PLURAL: Record<string, string> = { Defender: "defensas", Midfielder: "centrocampistas", Attacker: "delanteros" };

type Col = { k: string; t: string; v: (j: JugadorResumen) => number | null; d: number; u: string; titulo: string };
const COLS: Col[] = [
  { k: "m", t: "Metros", v: (j) => j.m, d: 0, u: "m", titulo: "metros del partido" },
  { k: "hsr", t: "HSR", v: (j) => j.hsr, d: 0, u: "m", titulo: "metros a más de 19,8 km/h" },
  { k: "spr", t: "Sprints", v: (j) => j.sprints, d: 0, u: "", titulo: "esfuerzos a más de 25,2 km/h, 1 s o más" },
  { k: "acc", t: "Acel.+fren.", v: (j) => j.accDec, d: 0, u: "", titulo: "aceleraciones y frenadas fuertes" },
  { k: "p1", t: "Pico 1′", v: (j) => j.pico.m1, d: 0, u: "m/min", titulo: "su mejor minuto (m/min)" },
  { k: "p5", t: "Pico 5′", v: (j) => j.pico.m5, d: 0, u: "m/min", titulo: "sus mejores 5 minutos seguidos (m/min)" },
];

export type FilaLunes = { j: JugadorResumen; d: Decision; falta: Falta | null; pcts: (number | null)[]; ref: Referencia | null; orden: number };

const RANGO: Record<Estado, number> = { sobre: 0, compensa: 1, falta: 2, sinRef: 3, nivel: 4 };

/** Las filas de la plantilla, ordenadas por quién necesita más atención. Una sola cuenta para Equipo, Jugador y Método. */
export function filasLunes(todos: FilaIndice[], partido: string, rs: JugadorResumen[]): FilaLunes[] {
  return rs
    .map((j) => {
      const d = decisionLunes(todos, partido, j);
      const falta = faltaCompensa(rs, j);
      const pcts = COLS.map((c) => {
        const v = c.v(j);
        const r = refJugador(todos, partido, j.id, c.v);
        return v == null || !r?.media ? null : (v / r.media) * 100;
      });
      /* Dentro de cada estado: el más lejos de lo suyo primero (los de menos de 15′, al final de los compensatorios: su cifra es orientativa). */
      const lejos = d.estado === "compensa" ? (falta ? falta.hsr - (falta.orientativa ? 1e6 : 0) : -2e6) : d.estado === "sobre" ? Math.max(d.pctM ?? 0, d.pctHsr ?? 0) : d.estado === "falta" ? 200 - Math.min(d.pctM ?? 100, d.pctHsr ?? 100) : Math.max(Math.abs((d.pctM ?? 100) - 100), Math.abs((d.pctHsr ?? 100) - 100));
      return { j, d, falta, pcts, ref: d.ref, orden: RANGO[d.estado] * 1e7 - lejos };
    })
    .sort((a, b) => a.orden - b.orden);
}

/** «−752 m de HSR, −6 sprints y −40 acel.+fren.» */
export const textoFalta = (f: Falta) => `${fmt(f.hsr)} m de HSR, ${f.sprints} ${f.sprints === 1 ? "sprint" : "sprints"} y ${f.accDec} acel.+fren.`;
export const baseFalta = (f: Falta, puesto: string | null) => `mediana de ${f.n} ${f.deSuLinea ? (LINEA_PLURAL[puesto ?? ""] ?? "de su línea") : "jugadores de campo"} con ${MIN_ENTERO}′ o más${f.deSuLinea ? "" : ", ninguno de su línea jugó entero"}`;

/** La regla del semáforo, escrita una vez. */
export const REGLA_LUNES = `Metros u HSR por encima del ${SEMAFORO.alto} % de su media → MD+1 recuperación, MD+2 sin alta intensidad · entre ${SEMAFORO.bajo} y ${SEMAFORO.alto} % → MD+1 recuperación, MD+2 normal · por debajo del ${SEMAFORO.bajo} % → MD+2 con alta intensidad · menos de ${MIN_REF_JUGADOR}′ → MD+1 compensatorio con lo que le falta frente a su línea. Su media: sus otros partidos de ${MIN_REF_JUGADOR}′ o más con GPS. Criterio de partida del área, ajustable.`;

export function PlantillaLunes({ filas, abre }: { filas: FilaLunes[]; abre: (id: string) => void }) {
  if (!filas.length) return null;
  const nc = nombresCortos(filas.map((f) => f.j.nombre));
  const de = (e: Estado) => filas.filter((f) => f.d.estado === e);
  const nombres = (fs: FilaLunes[]) => fs.slice(0, 3).map((f) => nc.get(f.j.nombre)).join(", ") + (fs.length > 3 ? "…" : "");
  const sobre = de("sobre");
  const comp = de("compensa");
  const bajo = de("falta");
  const nivel = de("nivel");
  const sinRef = de("sinRef");
  const primero = comp.find((f) => f.falta && !f.falta.orientativa) ?? comp[0];
  return (
    <div className="space-y-3">
      {/* La conclusión primero: cuántos en cada estado y quiénes. */}
      <p className="text-[15px] font-semibold leading-snug text-white">
        {filas.length} de campo:{" "}
        {[
          sobre.length ? `${sobre.length} por encima de lo suyo (${nombres(sobre)})` : null,
          comp.length ? `${comp.length} con compensatorio${primero?.falta ? ` (primero ${nc.get(primero.j.nombre)}: le faltan ${fmt(primero.falta.hsr)} m de HSR)` : ""}` : null,
          bajo.length ? `${bajo.length} por debajo de lo suyo (${nombres(bajo)})` : null,
          nivel.length ? `${nivel.length} en su nivel` : null,
          sinRef.length ? `${sinRef.length} sin referencia propia` : null,
        ]
          .filter(Boolean)
          .join(" · ")}
        .
      </p>
      <p className="text-xs leading-snug text-white/55">
        Cada cifra, en % de su media (sus otros partidos de {MIN_REF_JUGADOR}′ o más con GPS; el n, bajo su nombre). Color: <span style={{ color: PEOR }}>más del {SEMAFORO.alto} %</span> · <span style={{ color: MEJOR }}>de {SEMAFORO.bajo} a {SEMAFORO.alto} %</span> · <span style={{ color: AZUL }}>menos del {SEMAFORO.bajo} %</span>. Toca un nombre para abrir su vista.
      </p>
      {/* Escritorio y tableta: tabla con la columna del jugador fija al desplazar. */}
      <div className="-mx-1 hidden overflow-x-auto px-1 md:block">
        <table className="w-full min-w-[920px] text-sm">
          <thead>
            <tr className="text-[11px] uppercase tracking-[0.1em] text-white/45">
              <th className="sticky left-0 z-[1] bg-[#121820] py-1.5 pr-2 text-left font-medium">Jugador</th>
              <th className="px-1.5 py-1.5 text-right font-medium">Min</th>
              {COLS.map((c) => (
                <th key={c.k} className="px-1.5 py-1.5 text-right font-medium" title={c.titulo}>
                  {c.t}
                </th>
              ))}
              <th className="py-1.5 pl-3 text-left font-medium">Semáforo y decisión</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.j.id} className="border-t border-white/[0.06] align-top">
                <td className="sticky left-0 z-[1] bg-[#121820] py-2 pr-2">
                  <NombreFila f={f} nc={nc} abre={abre} />
                </td>
                <td className="px-1.5 py-2 text-right tabular-nums text-white/80">{fmt(f.j.min)}′</td>
                {COLS.map((c, i) => (
                  <td key={c.k} className="px-1.5 py-2 text-right tabular-nums">
                    <CeldaPct f={f} c={c} pct={f.pcts[i]} />
                  </td>
                ))}
                <td className="py-2 pl-3">
                  <Decide f={f} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* Móvil: una tarjeta por jugador. */}
      <ul className="space-y-2 md:hidden">
        {filas.map((f) => (
          <li key={f.j.id} className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
            <div className="flex items-start justify-between gap-2">
              <NombreFila f={f} nc={nc} abre={abre} />
              <span className="shrink-0 tabular-nums text-sm text-white/75">{fmt(f.j.min)}′</span>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-x-2 gap-y-1.5 text-xs">
              {COLS.map((c, i) => (
                <div key={c.k} className="min-w-0">
                  <span className="block text-[11px] uppercase tracking-[0.08em] text-white/45">{c.t}</span>
                  <CeldaPct f={f} c={c} pct={f.pcts[i]} />
                </div>
              ))}
            </div>
            <div className="mt-2 border-t border-white/10 pt-2">
              <Decide f={f} />
            </div>
          </li>
        ))}
      </ul>
      <p className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2 text-xs leading-relaxed text-white/60">
        <b className="text-white/85">La regla:</b> {REGLA_LUNES} Compensatorio: lo que le falta de HSR, sprints y aceleraciones + frenadas frente a la mediana de los de su línea con el partido entero ({MIN_ENTERO}′ o más) en este partido; con menos de {MIN_COMPENSA_AVISO}′ jugados, la cifra es orientativa. Sólo partidos: el entrenamiento de la semana no está aquí.{" "}
        <Link href="/microcycles" className="inline-flex items-center gap-1 font-semibold text-[#C8A96B] underline-offset-2 hover:underline">
          <ClipboardList size={12} aria-hidden /> Abrir el microciclo →
        </Link>
      </p>
    </div>
  );
}

function NombreFila({ f, nc, abre }: { f: FilaLunes; nc: Map<string, string>; abre: (id: string) => void }) {
  const r = f.ref;
  return (
    <span className="block min-w-0">
      <button type="button" onClick={() => abre(f.j.id)} className="flex items-center gap-1.5 text-left font-semibold text-white underline decoration-white/20 underline-offset-2 hover:decoration-[#C8A96B]" title={`Ver a ${f.j.nombre}`}>
        <span aria-hidden className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: COLOR_ESTADO[f.d.estado] }} />
        {nc.get(f.j.nombre) ?? f.j.nombre}
      </button>
      <span className="block pl-4 text-[11px] text-white/45">
        {PUESTO_ES[f.j.puesto ?? ""] ?? ""}
        {r ? ` · ref. ${r.n} ${r.n === 1 ? "partido" : "partidos"}${r.tendencia ? " (tendencia)" : ""}` : " · sin partidos de 45′+"}
      </span>
    </span>
  );
}

function CeldaPct({ f, c, pct }: { f: FilaLunes; c: Col; pct: number | null }) {
  const v = c.v(f.j);
  /* Con menos de 45′ el total no se compara con un partido suyo de 45′ o más: el valor, en gris. */
  const corto = f.d.estado === "compensa";
  return (
    <span className="block leading-tight" title={`${c.titulo}: ${fmt(v)}${c.u ? ` ${c.u}` : ""}${pct != null && !corto ? ` · ${Math.round(pct)} % de su media` : ""}`}>
      {pct != null && !corto ? (
        <b className="text-[13px] font-semibold" style={{ color: colorPct(pct) }}>
          {Math.round(pct)} %
        </b>
      ) : (
        <span className="text-[13px] text-white/40">—</span>
      )}
      <span className="block text-[11px] text-white/45">
        {fmt(v)}
        {c.u ? ` ${c.u}` : ""}
      </span>
    </span>
  );
}

function Decide({ f }: { f: FilaLunes }) {
  const { d, falta } = f;
  return (
    <span className="block text-[13px] leading-snug">
      <b style={{ color: COLOR_ESTADO[d.estado] }}>{TEXTO_ESTADO[d.estado]}</b>
      {d.estado === "compensa" ? (
        <span className="block text-white/80">
          MD+1 compensatorio{falta ? <>: le faltan {textoFalta(falta)}</> : null}
          {falta ? <span className="block text-[11px] text-white/45">{baseFalta(falta, f.j.puesto)}</span> : null}
          {falta?.orientativa ? <span className="block text-[11px] text-[#D95F02]">Jugó menos de {MIN_COMPENSA_AVISO}′: cifra orientativa, le falta casi el partido entero.</span> : null}
        </span>
      ) : (
        <span className="block text-white/80">
          MD+1 {d.md1.toLowerCase()} · MD+2 {d.md2.charAt(0).toLowerCase() + d.md2.slice(1)}
          {d.pctM != null && d.pctHsr != null ? (
            <span className="block text-[11px] text-white/45">
              metros {Math.round(d.pctM)} %, HSR {Math.round(d.pctHsr)} % de su media
            </span>
          ) : null}
        </span>
      )}
    </span>
  );
}
