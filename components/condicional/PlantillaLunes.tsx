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
  cargaReciente,
  decisionLunes,
  faltaCompensaRef,
  refJugador,
  MIN_COMPENSA_AVISO,
  MIN_COMPENSA_LINEA,
  MIN_COMPENSA_N,
  MIN_ENTERO,
  MIN_REF_JUGADOR,
  SEMAFORO,
  TEXTO_ESTADO,
  type CargaReciente,
  type Decision,
  type Estado,
  type FaltaRef,
  type Referencia,
} from "@/lib/condicional-referencia";

const AZUL = "#4F8FE8";
const GRIS = "rgb(var(--rmcf-ink-rgb) / .45)";
/** El color de cada estado: por encima, naranja; en su nivel, verde; por debajo, azul; le falta partido, oro. */
export const COLOR_ESTADO: Record<Estado, string> = { sobre: PEOR, nivel: MEJOR, falta: AZUL, compensa: "#C8A96B", sinRef: GRIS };
/** El color de un % frente a su referencia (mismos cortes que el semáforo). */
export const colorPct = (v: number | null) => (v == null ? undefined : v > SEMAFORO.alto ? PEOR : v < SEMAFORO.bajo ? AZUL : MEJOR);

export const LINEA_PLURAL: Record<string, string> = { Defender: "defensas", Midfielder: "centrocampistas", Attacker: "delanteros" };
export const LINEA_SINGULAR: Record<string, string> = { Defender: "defensa", Midfielder: "centrocampista", Attacker: "delantero" };

type Col = { k: string; t: string; v: (j: JugadorResumen) => number | null; d: number; u: string; titulo: string };
const COLS: Col[] = [
  { k: "m", t: "Metros", v: (j) => j.m, d: 0, u: "m", titulo: "metros del partido" },
  { k: "hsr", t: "HSR", v: (j) => j.hsr, d: 0, u: "m", titulo: "metros a más de 19,8 km/h" },
  { k: "spr", t: "Sprints", v: (j) => j.sprints, d: 0, u: "", titulo: "esfuerzos a más de 25,2 km/h, 1 s o más" },
  { k: "acc", t: "Acel.+fren.", v: (j) => j.accDec, d: 0, u: "", titulo: "aceleraciones y frenadas fuertes" },
  { k: "p1", t: "Pico 1′", v: (j) => j.pico.m1, d: 0, u: "m/min", titulo: "su mejor minuto (m/min)" },
  { k: "p5", t: "Pico 5′", v: (j) => j.pico.m5, d: 0, u: "m/min", titulo: "sus mejores 5 minutos seguidos (m/min)" },
];

export type FilaLunes = { j: JugadorResumen; d: Decision; falta: FaltaRef | null; pcts: (number | null)[]; ref: Referencia | null; reciente: CargaReciente | null; orden: number };

const RANGO: Record<Estado, number> = { sobre: 0, compensa: 1, falta: 2, sinRef: 3, nivel: 4 };

/*
| El orden (16/12/2026, 2.ª vuelta, análisis: «7 de 7 por encima de lo suyo con la
| misma orden: el semáforo no prioriza»). Primero el estado; dentro de cada uno, la
| CARGA RECIENTE (HSR de sus 3 últimos partidos frente a 3 veces su media,
| cargaReciente): en «por encima» y «en su nivel», el que más trae acumulado primero
| (más riesgo); en «por debajo» y en el compensatorio, el que menos (más le falta).
| Las entradas cortas (menos de 15′), al final de los compensatorios. Sin las 3
| jornadas, al final de su grupo.
*/
export function filasLunes(todos: FilaIndice[], partido: string, rs: JugadorResumen[]): FilaLunes[] {
  return rs
    .map((j) => {
      const d = decisionLunes(todos, partido, j);
      const falta = faltaCompensaRef(todos, partido, rs, j);
      const pcts = COLS.map((c) => {
        const v = c.v(j);
        const r = refJugador(todos, partido, j.id, c.v);
        return v == null || !r?.media ? null : (v / r.media) * 100;
      });
      const reciente = cargaReciente(todos, partido, j);
      const mucho = d.estado === "sobre" || d.estado === "nivel" || d.estado === "sinRef";
      const rec = reciente ? Math.min(999, reciente.pctHsr) : null;
      const dentro = rec == null ? 5e6 : mucho ? 1e3 - rec : rec;
      const cortas = d.estado === "compensa" && j.min < MIN_COMPENSA_AVISO ? 6e6 : 0;
      return { j, d, falta, pcts, ref: d.ref, reciente, orden: RANGO[d.estado] * 1e7 + cortas + dentro };
    })
    .sort((a, b) => a.orden - b.orden);
}

/** Los compensatorios: los de 15′ o más, y aparte las entradas cortas (menos de 15′, cifra orientativa). Una sola cuenta para Equipo, Jugador y Método. */
export function compensatorios(filas: FilaLunes[]) {
  const comp = filas.filter((f) => f.d.estado === "compensa");
  const largos = comp.filter((f) => f.j.min >= MIN_COMPENSA_AVISO);
  const cortas = comp.filter((f) => f.j.min < MIN_COMPENSA_AVISO);
  return { largos, cortas, primero: largos.find((f) => f.falta) ?? null };
}

/** «752 m de HSR, 6 sprints y 40 acel.+fren.» */
export const textoFalta = (f: FaltaRef) => `${fmt(f.hsr)} m de HSR, ${f.sprints} ${f.sprints === 1 ? "sprint" : "sprints"} y ${f.accDec} acel.+fren.`;
/** «le faltan …» o, con base corta, «tendencia: le faltarían unos …» (jueces: «con n < 4, sin orden firme»). */
export const leFaltan = (f: FaltaRef) => (f.tendencia ? `tendencia: le faltarían unos ${textoFalta(f)}` : `le faltan ${textoFalta(f)}`);
/** La base del compensatorio, con su n y en singular o plural. */
export function baseFalta(f: FaltaRef, puesto: string | null) {
  const pl = LINEA_PLURAL[puesto ?? ""] ?? "de su línea";
  const sg = LINEA_SINGULAR[puesto ?? ""] ?? "de su línea";
  const cola = f.tendencia ? ` · base corta (menos de ${MIN_COMPENSA_N}): tendencia` : "";
  if (f.origen === "temporada") return `mediana de los ${pl} con ${MIN_ENTERO}′ o más en la temporada (${f.n} ${f.n === 1 ? "aparición" : "apariciones"} en los otros partidos con GPS; hoy, menos de ${MIN_COMPENSA_LINEA} de su línea jugaron entero)${cola}`;
  if (f.origen === "equipo") return `mediana de ${f.n} ${f.n === 1 ? "jugador" : "jugadores"} de campo con ${MIN_ENTERO}′ o más hoy (ninguno de su línea jugó entero ni hay apariciones suyas en la temporada)${cola}`;
  return `mediana de ${f.n} ${f.n === 1 ? sg : pl} con ${MIN_ENTERO}′ o más hoy${cola}`;
}

/** «HSR de J14, J15 y J16: 128 % de 3 veces su media». */
export const textoReciente = (r: CargaReciente) => `${r.partidos.map((x) => (x.jornada ? `J${x.jornada}` : x.rival)).join(", ")}: ${fmt(r.hsr)} m de HSR en ${fmt(r.min)}′, el ${Math.round(r.pctHsr)} % de 3 veces su media`;

/** La regla del semáforo, escrita una vez. */
export const REGLA_LUNES = `Metros u HSR por encima del ${SEMAFORO.alto} % de su media → MD+1 recuperación, MD+2 sin alta intensidad · entre ${SEMAFORO.bajo} y ${SEMAFORO.alto} % → MD+1 recuperación, MD+2 normal · por debajo del ${SEMAFORO.bajo} % → MD+2 con alta intensidad · menos de ${MIN_REF_JUGADOR}′ → MD+1 compensatorio con lo que le falta frente a su línea. Su media: sus otros partidos de ${MIN_REF_JUGADOR}′ o más con GPS. Dentro de cada grupo, primero quien más carga trae de sus 3 últimos partidos (en «por debajo» y en el compensatorio, quien menos). Criterio de partida del área, ajustable.`;

export function PlantillaLunes({ filas, abre, hsrEquipo }: { filas: FilaLunes[]; abre: (id: string) => void; hsrEquipo?: { pct: number; n: number } | null }) {
  if (!filas.length) return null;
  const nc = nombresCortos(filas.map((f) => f.j.nombre));
  const de = (e: Estado) => filas.filter((f) => f.d.estado === e);
  const nombres = (fs: FilaLunes[]) => fs.slice(0, 3).map((f) => nc.get(f.j.nombre)).join(", ") + (fs.length > 3 ? "…" : "");
  const sobre = de("sobre");
  const bajo = de("falta");
  const nivel = de("nivel");
  const sinRef = de("sinRef");
  const { largos, cortas, primero } = compensatorios(filas);
  return (
    <div className="space-y-3">
      {/* La conclusión primero: cuántos en cada estado y quiénes (el primero de cada grupo, el que más carga trae). */}
      <p className="text-[15px] font-semibold leading-snug text-white">
        {filas.length} de campo:{" "}
        {[
          sobre.length ? `${sobre.length} por encima de lo suyo (${nombres(sobre)}; en orden de carga de sus 3 últimos partidos)` : null,
          largos.length ? `${largos.length} con compensatorio${primero?.falta ? ` (primero ${nc.get(primero.j.nombre)}: ${leFaltan(primero.falta)})` : ""}` : null,
          bajo.length ? `${bajo.length} por debajo de lo suyo (${nombres(bajo)})` : null,
          nivel.length ? `${nivel.length} en su nivel` : null,
          sinRef.length ? `${sinRef.length} sin referencia propia` : null,
        ]
          .filter(Boolean)
          .join(" · ")}
        .
        {cortas.length ? (
          <span className="block text-[13px] font-normal text-white/60">
            Aparte, {cortas.length} {cortas.length === 1 ? "entrada corta" : "entradas cortas"} de menos de {MIN_COMPENSA_AVISO}′ ({cortas.map((f) => `${nc.get(f.j.nombre)} ${fmt(f.j.min)}′`).join(", ")}): compensatorio con cifra orientativa, les falta casi el partido entero.
          </span>
        ) : null}
      </p>
      <GraficoHsr filas={filas} nc={nc} hsrEquipo={hsrEquipo ?? null} />
      <p className="text-xs leading-snug text-white/55">
        Cada cifra, en % de su media (sus otros partidos de {MIN_REF_JUGADOR}′ o más con GPS; el n, bajo su nombre). «Últimos 3»: el HSR de sus 3 últimos partidos frente a 3 veces su media; ordena cada grupo. Color: <span style={{ color: PEOR }}>más del {SEMAFORO.alto} %</span> · <span style={{ color: MEJOR }}>de {SEMAFORO.bajo} a {SEMAFORO.alto} %</span> · <span style={{ color: AZUL }}>menos del {SEMAFORO.bajo} %</span>. Con menos de {MIN_REF_JUGADOR}′, sólo la cifra. Toca un nombre para abrir su vista.
      </p>
      {/* Escritorio y tableta: tabla con la columna del jugador fija al desplazar. */}
      <div className="-mx-1 hidden overflow-x-auto px-1 md:block">
        <table className="w-full min-w-[980px] text-sm">
          <thead>
            <tr className="text-[11px] uppercase tracking-[0.1em] text-white/45">
              <th className="sticky left-0 z-[1] bg-[#121820] py-1.5 pr-2 text-left font-medium">Jugador</th>
              <th className="px-1.5 py-1.5 text-right font-medium">Min</th>
              <th className="px-1.5 py-1.5 text-right font-medium" title="HSR de sus 3 últimos partidos con GPS (hasta este) frente a 3 veces su media">
                Últimos 3
              </th>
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
                <td className="px-1.5 py-2 text-right tabular-nums">
                  <CeldaReciente r={f.reciente} />
                </td>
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
              <span className="shrink-0 text-right tabular-nums text-sm text-white/75">
                {fmt(f.j.min)}′
                {f.reciente ? (
                  <span className="block text-[11px] text-white/45">
                    últimos 3: <b style={{ color: colorPct(f.reciente.pctHsr) }}>{Math.round(f.reciente.pctHsr)} %</b>
                  </span>
                ) : null}
              </span>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-x-2 gap-y-1.5 text-xs">
              {COLS.map((c, i) =>
                c.v(f.j) == null ? null : (
                  <div key={c.k} className="min-w-0">
                    <span className="block text-[11px] uppercase tracking-[0.08em] text-white/45">{c.t}</span>
                    <CeldaPct f={f} c={c} pct={f.pcts[i]} />
                  </div>
                ),
              )}
            </div>
            <div className="mt-2 border-t border-white/10 pt-2">
              <Decide f={f} />
            </div>
          </li>
        ))}
      </ul>
      <p className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2 text-xs leading-relaxed text-white/60">
        <b className="text-white/85">La regla:</b> {REGLA_LUNES} Compensatorio: lo que le falta de HSR, sprints y aceleraciones + frenadas frente a la mediana de los de su línea con el partido entero ({MIN_ENTERO}′ o más): la de este partido si jugaron entero {MIN_COMPENSA_LINEA} o más de su línea; si no, la de su línea en la temporada (sus apariciones de {MIN_ENTERO}′ o más en los otros partidos con GPS, n dicho). Con menos de {MIN_COMPENSA_N} en la base, tendencia; con menos de {MIN_COMPENSA_AVISO}′ jugados, entrada corta y cifra orientativa. Sólo partidos: el entrenamiento de la semana no está aquí.{" "}
        <Link href="/microcycles" className="inline-flex items-center gap-1 font-semibold text-[#C8A96B] underline-offset-2 hover:underline">
          <ClipboardList size={12} aria-hidden /> Abrir el microciclo →
        </Link>
      </p>
    </div>
  );
}

/*
| EL HSR DE CADA UNO FRENTE A SU MEDIA, DE UN VISTAZO (16/12/2026, 2.ª vuelta,
| marketing: «lo primero es una tabla de 14 filas × 7 columnas»). Una barra por
| jugador con 45′ o más: su HSR del partido en % de su media, con la banda normal
| (80-120 %) sombreada y la raya en el 100 %. Mismo orden que la tabla.
*/
function GraficoHsr({ filas, nc, hsrEquipo }: { filas: FilaLunes[]; nc: Map<string, string>; hsrEquipo: { pct: number; n: number } | null }) {
  const xs = filas.filter((f) => f.d.estado !== "compensa" && f.pcts[1] != null).map((f) => ({ f, v: f.pcts[1]! }));
  if (xs.length < 2) return null;
  const tope = Math.max(200, ...xs.map((x) => x.v)) * 1.05;
  const pos = (v: number) => `${(Math.min(v, tope) / tope) * 100}%`;
  const arriba = xs.filter((x) => x.v > SEMAFORO.alto);
  const abajo = xs.filter((x) => x.v < SEMAFORO.bajo);
  const banda = xs.length - arriba.length - abajo.length;
  const max = [...xs].sort((a, b) => b.v - a.v)[0];
  const general = arriba.length >= Math.ceil(xs.length / 2);
  const declarado = JSON.stringify({ titulo: "HSR del partido en % de su media", columnas: ["% de su media"], filas: xs.map((x) => ({ nombre: nc.get(x.f.j.nombre) ?? x.f.j.nombre, valores: [Math.round(x.v)] })) });
  return (
    <figure className="rounded-xl border border-white/10 bg-white/[0.02] p-3" data-grafico-datos={declarado}>
      <figcaption className="text-sm font-semibold leading-snug text-white">
        HSR: {arriba.length ? `${arriba.length} de ${xs.length} por encima del ${SEMAFORO.alto} % de su media (más alto, ${nc.get(max.f.j.nombre)} ${Math.round(max.v)} %)` : `nadie por encima del ${SEMAFORO.alto} % de su media`}, {banda} en su banda ({SEMAFORO.bajo}-{SEMAFORO.alto} %){abajo.length ? ` y ${abajo.length} por debajo` : ""}.
        {general && hsrEquipo ? (
          <span className="block text-xs font-normal text-white/60">
            El equipo hizo {hsrEquipo.pct > 0 ? "+" : ""}
            {Math.round(hsrEquipo.pct)} % de HSR por minuto frente a la media de los otros {hsrEquipo.n} partidos con GPS: fue un partido de mucha carrera rápida para casi todos. Por eso, dentro de cada grupo, primero quien más carga trae de sus 3 últimos partidos.
          </span>
        ) : null}
      </figcaption>
      <div className="mt-2 space-y-1" role="img" aria-label={`HSR de ${xs.length} jugadores en % de su media; banda normal de ${SEMAFORO.bajo} a ${SEMAFORO.alto} %`}>
        {xs.map((x) => (
          <div key={x.f.j.id} className="grid grid-cols-[minmax(0,6.5rem)_1fr_3rem] items-center gap-2 text-xs" title={`${x.f.j.nombre}: HSR ${fmt(x.f.j.hsr)} m, ${Math.round(x.v)} % de su media (${x.f.ref?.n ?? 0} partidos de ${MIN_REF_JUGADOR}′ o más)`}>
            <span className="truncate text-white/75">{nc.get(x.f.j.nombre)}</span>
            <span className="relative h-3 rounded-sm bg-white/[0.05]">
              <span aria-hidden className="absolute inset-y-0 bg-white/10" style={{ left: pos(SEMAFORO.bajo), width: `calc(${pos(SEMAFORO.alto)} - ${pos(SEMAFORO.bajo)})` }} />
              <span aria-hidden className="absolute inset-y-0 left-0 rounded-sm" style={{ width: pos(x.v), background: colorPct(x.v), opacity: 0.85 }} />
              <span aria-hidden className="absolute -inset-y-0.5 w-px bg-white/50" style={{ left: pos(100) }} />
            </span>
            <span className="text-right font-semibold tabular-nums" style={{ color: colorPct(x.v) }}>
              {Math.round(x.v)} %
            </span>
          </div>
        ))}
      </div>
      <p className="mt-1.5 text-[11px] text-white/45">
        Barra: su HSR del partido en % de su media (sus otros partidos de {MIN_REF_JUGADOR}′ o más). Franja clara, su banda normal ({SEMAFORO.bajo}-{SEMAFORO.alto} %); raya, el 100 %. Los de menos de {MIN_REF_JUGADOR}′ no salen: van al compensatorio. Más HSR no es mejor ni peor: dice cuánta carga lleva a la semana.
      </p>
    </figure>
  );
}

function CeldaReciente({ r }: { r: CargaReciente | null }) {
  if (!r) return null;
  return (
    <span className="block leading-tight" title={textoReciente(r)}>
      <b className="text-[13px] font-semibold" style={{ color: colorPct(r.pctHsr) }}>
        {Math.round(r.pctHsr)} %
      </b>
      <span className="block text-[11px] text-white/45">{fmt(r.min)}′ en 3</span>
    </span>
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

/* Lo que no tiene dato no se pinta (jueces, 2.ª vuelta: fuera los «—»). Con menos de 45′, sólo la cifra: su total no se compara con un partido suyo de 45′ o más. */
function CeldaPct({ f, c, pct }: { f: FilaLunes; c: Col; pct: number | null }) {
  const v = c.v(f.j);
  if (v == null) return null;
  const corto = f.d.estado === "compensa";
  const conPct = pct != null && !corto;
  return (
    <span className="block leading-tight" title={`${c.titulo}: ${fmt(v)}${c.u ? ` ${c.u}` : ""}${conPct ? ` · ${Math.round(pct)} % de su media` : ""}`}>
      {conPct ? (
        <b className="text-[13px] font-semibold" style={{ color: colorPct(pct) }}>
          {Math.round(pct)} %
        </b>
      ) : null}
      <span className={conPct ? "block text-[11px] text-white/45" : "block text-[13px] text-white/70"}>
        {fmt(v)}
        {c.u ? ` ${c.u}` : ""}
      </span>
    </span>
  );
}

function Decide({ f }: { f: FilaLunes }) {
  const { d, falta } = f;
  const firme = falta && !falta.tendencia && !falta.orientativa;
  return (
    <span className="block text-[13px] leading-snug">
      <b style={{ color: COLOR_ESTADO[d.estado] }}>{d.estado === "compensa" && f.j.min < MIN_COMPENSA_AVISO ? "Entrada corta" : TEXTO_ESTADO[d.estado]}</b>
      {d.estado === "compensa" ? (
        <span className={`block ${firme ? "text-white/80" : "text-white/55"}`}>
          MD+1 compensatorio{falta ? <>: {leFaltan(falta)}</> : null}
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
