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
| 16/12/2026 (rediseño visual): mapa de dos ejes + matriz de calor + pastillas; los
| textos, al ⓘ.
*/

import Link from "next/link";
import { ClipboardList } from "lucide-react";

import { fmt, nombresCortos, PUESTO_ES, type FilaIndice } from "@/lib/condicional";
import type { JugadorResumen } from "@/lib/condicional-partidos";
import { MEJOR, PEOR, tinta } from "@/components/data/graficas";
import { Bloque, Pastilla, fondoCalor } from "@/components/condicional/kit";
import { useEstrecho } from "@/components/condicional/utiles";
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

/** La decisión en pocas palabras, para la pastilla («MD+2 sin AI», «Comp. −596 m HSR»). AI = alta intensidad. */
export function decisionCorta(f: FilaLunes) {
  const { d, falta } = f;
  if (d.estado === "compensa") return f.j.min < MIN_COMPENSA_AVISO ? "Entrada corta · comp." : falta ? `Comp. −${fmt(falta.hsr)} m HSR` : "MD+1 compensatorio";
  if (d.estado === "sobre") return "MD+2 sin AI";
  if (d.estado === "falta") return "MD+2 con AI";
  return "MD+2 normal";
}
/** La decisión entera, para el tooltip de la pastilla. */
function decisionLarga(f: FilaLunes) {
  const { d, falta } = f;
  if (d.estado === "compensa")
    return `${f.j.min < MIN_COMPENSA_AVISO ? "Entrada corta" : TEXTO_ESTADO.compensa} · MD+1 compensatorio${falta ? `: ${leFaltan(falta)} (${baseFalta(falta, f.j.puesto)})` : ""}${falta?.orientativa ? `. Jugó menos de ${MIN_COMPENSA_AVISO}′: cifra orientativa, le falta casi el partido entero` : ""}.`;
  return `${TEXTO_ESTADO[d.estado]} · MD+1 ${d.md1.toLowerCase()} · MD+2 ${d.md2.charAt(0).toLowerCase() + d.md2.slice(1)}${d.pctM != null && d.pctHsr != null ? ` · metros ${Math.round(d.pctM)} %, HSR ${Math.round(d.pctHsr)} % de su media` : ""}.`;
}

/*
| 16/12/2026 (rediseño visual, los tres jueces: «se lee como un informe»): arriba, el
| mapa de dos ejes (metros y HSR en % de su media, la caja 80-120 × 80-120 sombreada,
| un punto por jugador con su nombre y el color de su decisión); debajo, la matriz de
| calor (nombre fijo, cada celda sólo con el %, el absoluto y la base al pasar) y la
| decisión en una pastilla. La regla, la base y las notas, al ⓘ.
*/
export function PlantillaLunes({ filas, abre, hsrEquipo }: { filas: FilaLunes[]; abre: (id: string) => void; hsrEquipo?: { pct: number; n: number } | null }) {
  if (!filas.length) return null;
  const nc = nombresCortos(filas.map((f) => f.j.nombre));
  const de = (e: Estado) => filas.filter((f) => f.d.estado === e);
  const sobre = de("sobre");
  const bajo = de("falta");
  const nivel = de("nivel");
  const sinRef = de("sinRef");
  const { largos, cortas, primero } = compensatorios(filas);
  const frase = [
    sobre.length ? `${sobre.length} por encima` : null,
    largos.length ? `${largos.length} compensatorio` : null,
    nivel.length ? `${nivel.length} en su nivel` : null,
    bajo.length ? `${bajo.length} por debajo` : null,
    sinRef.length ? `${sinRef.length} sin referencia` : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const conHsr = filas.filter((f) => f.d.estado !== "compensa" && f.pcts[1] != null);
  const arribaHsr = conHsr.filter((f) => f.pcts[1]! > SEMAFORO.alto).length;
  const general = conHsr.length >= 2 && arribaHsr >= Math.ceil(conHsr.length / 2);
  return (
    <Bloque
      id="lunes"
      titulo="Plantilla del lunes"
      frase={frase}
      accion={
        <Link href="/microcycles" className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-white/10 px-2 text-xs text-white/80 hover:border-[#C8A96B]/60 hover:text-white">
          <ClipboardList size={13} className="text-[#C8A96B]" aria-hidden /> Microciclo
        </Link>
      }
      info={
        <>
          <span className="block">
            {filas.length} de campo con GPS fiable, cada uno frente a su propia referencia, con el semáforo y lo que toca en MD+1 y MD+2. Ordenada por quién necesita más atención.
            {primero?.falta ? ` Compensatorio, primero ${nc.get(primero.j.nombre)}: ${leFaltan(primero.falta)}.` : ""}
            {cortas.length ? ` Aparte, ${cortas.length} ${cortas.length === 1 ? "entrada corta" : "entradas cortas"} de menos de ${MIN_COMPENSA_AVISO}′ (${cortas.map((f) => `${nc.get(f.j.nombre)} ${fmt(f.j.min)}′`).join(", ")}): cifra orientativa.` : ""}
          </span>
          {general && hsrEquipo ? (
            <span className="mt-1.5 block">
              El equipo hizo {hsrEquipo.pct > 0 ? "+" : ""}
              {Math.round(hsrEquipo.pct)} % de HSR por minuto frente a la media de los otros {hsrEquipo.n} partidos con GPS: fue un partido de mucha carrera rápida para casi todos.
            </span>
          ) : null}
          <span className="mt-1.5 block">
            Mapa: cada punto, un jugador con {MIN_REF_JUGADOR}′ o más; metros (→) y HSR (↑) en % de su media (sus otros partidos de {MIN_REF_JUGADOR}′ o más con GPS). La caja, su nivel ({SEMAFORO.bajo}-{SEMAFORO.alto} % en los dos). Más no es mejor ni peor: dice cuánta carga lleva a la semana.
          </span>
          <span className="mt-1.5 block">Matriz: cada celda, en % de su media (al pasar, la cifra y la base); «Últimos 3», el HSR de sus 3 últimos partidos frente a 3 veces su media. Con menos de {MIN_REF_JUGADOR}′, sólo la cifra.</span>
          <span className="mt-1.5 block">
            <b className="text-white">La regla:</b> {REGLA_LUNES} Compensatorio: lo que le falta de HSR, sprints y aceleraciones + frenadas frente a la mediana de los de su línea con el partido entero ({MIN_ENTERO}′ o más): la de este partido si jugaron entero {MIN_COMPENSA_LINEA} o más de su línea; si no, la de su línea en la temporada. Con menos de {MIN_COMPENSA_N} en la base, tendencia. Sólo partidos: el entrenamiento de la semana no está aquí.
          </span>
        </>
      }
    >
      <p className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-white/60" aria-label="Leyenda">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: COLOR_ESTADO.sobre }} aria-hidden /> más del {SEMAFORO.alto} %
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: COLOR_ESTADO.nivel }} aria-hidden /> {SEMAFORO.bajo}-{SEMAFORO.alto} %
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: COLOR_ESTADO.falta }} aria-hidden /> menos del {SEMAFORO.bajo} %
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: COLOR_ESTADO.compensa }} aria-hidden /> compensatorio
        </span>
      </p>
      <div className="grid gap-4 2xl:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
        <MapaNivel filas={filas} nc={nc} abre={abre} />
        <MatrizLunes filas={filas} nc={nc} abre={abre} />
      </div>
    </Bloque>
  );
}

/* El mapa de dos ejes: metros (→) y HSR (↑) en % de su media; la caja, su nivel. */
function MapaNivel({ filas, nc, abre }: { filas: FilaLunes[]; nc: Map<string, string>; abre: (id: string) => void }) {
  const estrecho = useEstrecho(640);
  const xs = filas.filter((f) => f.d.estado !== "compensa" && f.pcts[0] != null && f.pcts[1] != null).map((f) => ({ f, x: f.pcts[0]!, y: f.pcts[1]! }));
  if (xs.length < 2) return null;
  const W = estrecho ? 360 : 620;
  const H = estrecho ? 300 : 340;
  const izq = 34;
  const abajo = 26;
  const xLo = Math.floor(Math.min(SEMAFORO.bajo - 15, ...xs.map((p) => p.x - 5)) / 10) * 10;
  const xHi = Math.ceil(Math.max(SEMAFORO.alto + 15, ...xs.map((p) => p.x + 5)) / 10) * 10;
  const yLo = Math.floor(Math.min(SEMAFORO.bajo - 15, ...xs.map((p) => p.y - 5)) / 10) * 10;
  const yHi = Math.ceil(Math.max(SEMAFORO.alto + 15, ...xs.map((p) => p.y + 5)) / 10) * 10;
  const sx = (v: number) => izq + ((v - xLo) / (xHi - xLo)) * (W - izq - 10);
  const sy = (v: number) => H - abajo - ((v - yLo) / (yHi - yLo)) * (H - abajo - 10);
  /* Etiquetas sin pisarse: de arriba abajo, cada una sube hasta que no choca con otra ya puesta. */
  const puestas: { x: number; y: number; w: number }[] = [];
  const pts = xs
    .map((p) => ({ ...p, cx: sx(p.x), cy: sy(p.y) }))
    .sort((a, b) => a.cy - b.cy)
    .map((p) => {
      const nombre = nc.get(p.f.j.nombre) ?? p.f.j.nombre;
      const w = nombre.length * 6 + 6;
      let ly = p.cy - 8;
      for (let i = 0; i < 10 && puestas.some((q) => Math.abs(q.x - p.cx) < (q.w + w) / 2 && Math.abs(q.y - ly) < 11); i++) ly -= 11;
      puestas.push({ x: p.cx, y: ly, w });
      return { ...p, nombre, ly };
    });
  const marcas = (lo: number, hi: number) => Array.from({ length: Math.floor((hi - lo) / 20) + 1 }, (_, i) => lo + i * 20).filter((v) => v % 20 === 0);
  const declarado = JSON.stringify({ titulo: "Metros y HSR del partido en % de su media", columnas: ["Metros %", "HSR %"], filas: xs.map((p) => ({ nombre: nc.get(p.f.j.nombre) ?? p.f.j.nombre, valores: [Math.round(p.x), Math.round(p.y)] })) });
  return (
    <figure className="min-w-0" data-grafico-datos={declarado}>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Metros y HSR de ${xs.length} jugadores en % de su media; la caja, su nivel (${SEMAFORO.bajo}-${SEMAFORO.alto} %)`}>
        <rect x={sx(SEMAFORO.bajo)} y={sy(SEMAFORO.alto)} width={sx(SEMAFORO.alto) - sx(SEMAFORO.bajo)} height={sy(SEMAFORO.bajo) - sy(SEMAFORO.alto)} rx={6} fill={MEJOR} opacity={0.1} stroke={MEJOR} strokeOpacity={0.35} strokeDasharray="4 3" />
        <text x={sx(SEMAFORO.alto) - 6} y={sy(SEMAFORO.bajo) - 6} fontSize={10} textAnchor="end" fill={tinta(0.5)}>
          en su nivel
        </text>
        {marcas(xLo, xHi).map((v) => (
          <g key={`x${v}`}>
            <line x1={sx(v)} x2={sx(v)} y1={10} y2={H - abajo} stroke={tinta(v === 100 ? 0.3 : 0.07)} />
            <text x={sx(v)} y={H - abajo + 14} fontSize={10} textAnchor="middle" fill={tinta(0.45)}>{`${v}`}</text>
          </g>
        ))}
        {marcas(yLo, yHi).map((v) => (
          <g key={`y${v}`}>
            <line x1={izq} x2={W - 10} y1={sy(v)} y2={sy(v)} stroke={tinta(v === 100 ? 0.3 : 0.07)} />
            <text x={izq - 4} y={sy(v) + 3} fontSize={10} textAnchor="end" fill={tinta(0.45)}>{`${v}`}</text>
          </g>
        ))}
        <text x={W - 10} y={H - 2} fontSize={10} textAnchor="end" fill={tinta(0.55)}>
          metros, % de su media →
        </text>
        <text x={izq + 4} y={18} fontSize={10} fill={tinta(0.55)}>
          ↑ HSR, % de su media
        </text>
        {pts.map((p) => (
          <g key={p.f.j.id} onClick={() => abre(p.f.j.id)} style={{ cursor: "pointer" }}>
            <title>{`${p.f.j.nombre}: metros ${Math.round(p.x)} %, HSR ${Math.round(p.y)} % de su media · ${decisionLarga(p.f)} Toca para verle.`}</title>
            {Math.abs(p.ly - (p.cy - 8)) > 2 && <line x1={p.cx} y1={p.cy - 5} x2={p.cx} y2={p.ly + 2} stroke={tinta(0.25)} />}
            <circle cx={p.cx} cy={p.cy} r={6} fill={COLOR_ESTADO[p.f.d.estado]} stroke={tinta(0.85)} strokeWidth={1} />
            <text x={p.cx} y={p.ly} fontSize={11} textAnchor="middle" fill={tinta(0.85)}>
              {p.nombre}
            </text>
          </g>
        ))}
      </svg>
    </figure>
  );
}

/* La matriz de calor: nombre fijo, cada celda sólo con el % (fondoCalor), la decisión en pastilla. En el móvil, la misma con desplazamiento lateral. */
function MatrizLunes({ filas, nc, abre }: { filas: FilaLunes[]; nc: Map<string, string>; abre: (id: string) => void }) {
  return (
    <div className="relative min-w-0">
      <div className="-mx-1 overflow-x-auto px-1">
        <table className="w-full min-w-[720px] border-separate border-spacing-[2px] text-sm">
          <thead>
            <tr className="font-mono text-[10px] uppercase tracking-[0.12em] text-white/45">
              <th className="sticky left-0 z-[1] bg-[#0B0F14] py-1 pr-2 text-left font-bold">Jugador</th>
              <th className="px-1 py-1 text-right font-bold">Min</th>
              <th className="px-1 py-1 text-center font-bold" title="HSR de sus 3 últimos partidos con GPS (hasta este) frente a 3 veces su media">
                Últ. 3
              </th>
              {COLS.map((c) => (
                <th key={c.k} className="px-1 py-1 text-center font-bold" title={c.titulo}>
                  {c.t}
                </th>
              ))}
              <th className="py-1 pl-2 text-left font-bold">Decisión</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => {
              const corto = f.d.estado === "compensa";
              const r = f.ref;
              return (
                <tr key={f.j.id}>
                  <td className="sticky left-0 z-[1] bg-[#0B0F14] py-1 pr-2">
                    <button type="button" onClick={() => abre(f.j.id)} className="flex items-center gap-1.5 whitespace-nowrap text-left text-[13px] font-semibold text-white underline decoration-white/20 underline-offset-2 hover:decoration-[#C8A96B]" title={`Ver a ${f.j.nombre} · ${PUESTO_ES[f.j.puesto ?? ""] ?? ""}${r ? ` · ref. ${r.n} ${r.n === 1 ? "partido" : "partidos"}${r.tendencia ? " (tendencia)" : ""}` : ` · sin partidos de ${MIN_REF_JUGADOR}′+`}`}>
                      <span aria-hidden className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: COLOR_ESTADO[f.d.estado] }} />
                      {nc.get(f.j.nombre) ?? f.j.nombre}
                    </button>
                  </td>
                  <td className="px-1 py-1 text-right font-mono text-[12px] tabular-nums text-white/75">{fmt(f.j.min)}′</td>
                  <td className="rounded-md px-1 py-1 text-center font-mono text-[12px] font-semibold tabular-nums text-white" style={{ background: fondoCalor(f.reciente?.pctHsr ?? null) }} title={f.reciente ? textoReciente(f.reciente) : "Sin sus 3 últimos partidos con GPS"}>
                    {f.reciente ? `${Math.round(f.reciente.pctHsr)} %` : ""}
                  </td>
                  {COLS.map((c, i) => {
                    const v = c.v(f.j);
                    const pc = corto ? null : f.pcts[i];
                    return (
                      <td key={c.k} className="rounded-md px-1 py-1 text-center font-mono text-[12px] tabular-nums" style={{ background: fondoCalor(pc) }} title={v == null ? undefined : `${c.titulo}: ${fmt(v)}${c.u ? ` ${c.u}` : ""}${pc != null ? ` · ${Math.round(pc)} % de su media${r ? ` (${r.n} ${r.n === 1 ? "partido" : "partidos"} de ${MIN_REF_JUGADOR}′ o más)` : ""}` : corto ? " · menos de 45′: sólo la cifra" : ""}`}>
                        {v == null ? null : pc != null ? <b className="font-semibold text-white">{Math.round(pc)} %</b> : <span className="text-white/60">{fmt(v)}</span>}
                      </td>
                    );
                  })}
                  <td className="py-1 pl-2">
                    <Pastilla color={COLOR_ESTADO[f.d.estado]} titulo={decisionLarga(f)}>
                      {decisionCorta(f)}
                    </Pastilla>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
