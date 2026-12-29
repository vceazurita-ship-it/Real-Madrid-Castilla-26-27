"use client";

/*
|--------------------------------------------------------------------------
| SU TEMPORADA Y SU PEOR ESCENARIO (vista Jugador, 16/12/2026, los tres jueces)
|--------------------------------------------------------------------------
|
| «La evolución del jugador partido a partido no se ve, y su media mezcla
| entradas de 15′ con partidos completos.» Minibarras de cada partido suyo con
| GPS (serieJugador): minutos, m/min, HSR/min, HMLD/min, sprints cada 90′ y pico
| de 3′; la jornada abierta en oro, las de menos de 45′ en gris claro y la raya en
| su referencia (sus 3 últimos partidos de 45′ o más antes de este, refJugador,
| desde el 29/12/2026). Y la carga
| reciente: sus 3 últimos partidos frente a 3 veces su media (sólo partidos).
|
| «Su exigencia máxima» (antes «Su peor escenario»; 2.ª vuelta: «se lee como mal
| rendimiento y es su pico»): el pico de 1, 3 y 5′ de hoy (m/min y HSR) frente a su
| máximo de la temporada (maxJugador, con su jornada) y a la mediana de su
| puesto en la temporada (refPuesto), con el minuto, la fase y el enlace a la
| réplica en 2D (con vídeo) de ese minuto.
| 16/12/2026 (rediseño visual): la carga reciente como cifra en el titular, una cifra
| grande sobre cada minigráfico y la exigencia máxima en barras con marcas (hoy, su
| pico, la mediana de su puesto, ★ récord); los párrafos, al ⓘ.
*/

import Link from "next/link";
import { Film, Radar } from "lucide-react";

import { fmt, type FilaIndice, type JugadorCondicional } from "@/lib/condicional";
import type { JugadorResumen } from "@/lib/condicional-partidos";
import { cargaReciente, percentilDe, refJugador, refPuesto, serieJugador, textoRefJugador, MIN_REF_JUGADOR, type Referencia } from "@/lib/condicional-referencia";
import { ORO, tinta } from "@/components/data/graficas";
import { Bloque, Delta, ESTADO, ORO_CP, Pastilla } from "@/components/condicional/kit";
import { EnlaceVista } from "@/components/condicional/utiles";
import { LINEA_PLURAL } from "@/components/condicional/PlantillaLunes";

type Met = { k: string; t: string; u: string; d: number; v: (j: JugadorResumen) => number | null; ref: boolean };
const METS: Met[] = [
  { k: "min", t: "Minutos", u: "′", d: 0, v: (j) => j.min, ref: false },
  { k: "mMin", t: "Metros por minuto", u: "m/min", d: 0, v: (j) => j.mMin, ref: true },
  { k: "hsrMin", t: "HSR por minuto", u: "m/min", d: 1, v: (j) => j.hsrMin, ref: true },
  { k: "hmldMin", t: "HMLD por minuto", u: "m/min", d: 1, v: (j) => j.hmldMin, ref: true },
  { k: "spr90", t: "Sprints cada 90′", u: "", d: 1, v: (j) => (j.min ? (j.sprints / j.min) * 90 : null), ref: true },
  { k: "p3", t: "Pico de 3′", u: "m/min", d: 0, v: (j) => j.pico?.m3 ?? null, ref: true },
];

const pctDe = (v: number | null, r: Referencia | null) => (v == null || !r?.media ? null : Math.round(((v - r.media) / r.media) * 100));
const nombreJ = (f: FilaIndice) => (f.jornada ? `J${f.jornada}` : f.rival);

export function SuTemporada({ j, todos, partido }: { j: JugadorResumen; todos: FilaIndice[]; partido: string }) {
  const serie = serieJugador(todos, j.id);
  if (!serie.some((x) => x.fila.partido === partido)) {
    const fila = todos.find((f) => f.partido === partido);
    if (fila) serie.push({ fila, j });
    serie.sort((a, b) => String(a.fila.fecha).localeCompare(String(b.fila.fecha)));
  }
  if (serie.length < 2) return null;
  const abierto = serie.find((x) => x.fila.partido === partido);
  const fechaAbierto = String(abierto?.fila.fecha ?? "");
  /* Carga reciente: sus 3 últimos partidos hasta el abierto, frente a 3 veces su media (cargaReciente: la misma cuenta que ordena la Plantilla del lunes). */
  const cr = cargaReciente(todos, partido, j);
  /* Días desde el partido anterior del equipo con GPS (de las fechas del índice). */
  const previo = [...todos].filter((f) => String(f.fecha) < fechaAbierto).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))[0];
  const dias = previo && fechaAbierto ? Math.round((Date.parse(fechaAbierto.slice(0, 10)) - Date.parse(String(previo.fecha).slice(0, 10))) / 864e5) : null;
  const jugoPrevio = previo ? serie.find((x) => x.fila.partido === previo.partido) : null;
  return (
    <Bloque
      titulo="Su temporada, jornada a jornada"
      frase={cr ? `Últimos 3: HSR ${Math.round(cr.pctHsr)} %${cr.pctSprints != null ? ` · sprints ${Math.round(cr.pctSprints)} %` : ""} de su media` : `${serie.length} partidos con GPS fiable`}
      info={
        <>
          {cr ? (
            <span className="block">
              Carga reciente ({cr.partidos.map((x) => (x.jornada ? `J${x.jornada}` : x.rival)).join(", ")}, {fmt(cr.min)}′): {fmt(cr.hsr)} m de HSR{cr.pctSprints != null ? ` y ${cr.sprints} sprints` : ""} frente a 3 veces su media. Su media: {textoRefJugador(cr.refHsr)} ({fmt(cr.refHsr.media)} m de HSR{cr.refSprints ? ` y ${fmt(cr.refSprints.media, 1)} sprints` : ""}{cr.refMin ? ` en ${fmt(cr.refMin.media)}′` : ""} por partido). Es la cifra «Últ. 3» de la Plantilla del lunes. Sólo partidos; el entrenamiento no está aquí.
              {dias != null && previo ? ` ${dias} días desde el partido anterior (${nombreJ(previo)}${jugoPrevio ? `, ${fmt(jugoPrevio.j.min)}′` : ", no jugó o sin GPS fiable"}).` : ""}
            </span>
          ) : null}
          <span className="mt-1.5 block">
            Cada barra, un partido suyo con GPS fiable (el número, la jornada): en oro, el que estás viendo; en gris claro, los de menos de {MIN_REF_JUGADOR}′ (no entran en su media: las entradas cortas inflan el «por minuto»). La raya discontinua, la media de sus 3 últimos partidos de {MIN_REF_JUGADOR}′ o más antes de este (como el panel de los preparadores); el cambio, frente a ella. Al pasar el ratón, la jornada, la cifra y sus minutos.
          </span>
        </>
      }
    >
      {/* 16/12/2026 (3.ª vuelta, análisis: «en el móvil, a 2 columnas y no una columna larga»). */}
      <div className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-3">
        {METS.map((m) => {
          const vals = serie.map((x) => m.v(x.j));
          const max = Math.max(1e-9, ...vals.map((v) => v ?? 0));
          const r = m.ref ? refJugador(todos, partido, j.id, m.v) : null;
          const hoy = m.v(j);
          const d = pctDe(hoy, r);
          return (
            <div key={m.k} className="min-w-0 rounded-xl border border-white/10 bg-white/[0.02] p-2 sm:p-3" title={r ? `raya: su media, ${fmt(r.media, m.d)} (${textoRefJugador(r)})` : m.k === "min" ? `${serie.filter((x) => x.j.min >= MIN_REF_JUGADOR).length} de ${serie.length} partidos con ${MIN_REF_JUGADOR}′ o más` : "sin partidos suyos de 45′ o más para comparar"}>
              <p className="truncate font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-white/50 sm:tracking-[0.2em]" title={m.t}>{m.t}</p>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-mono text-2xl font-bold leading-none tracking-tight text-white tabular-nums sm:text-3xl">
                  {fmt(hoy, m.d)}
                  {/* 16/12/2026 (2.ª vuelta, fútbol: «el punto suelto tras 99»): el ′ de los minutos, pegado y del mismo tamaño. */}
                  {m.u === "′" ? "′" : m.u ? <span className="ml-1 text-xs font-normal text-white/50">{m.u}</span> : null}
                </span>
                {d != null ? <Delta pct={d} /> : null}
              </p>
              <div className="relative mt-2 flex h-16 items-end gap-px sm:gap-[3px]">
                {r ? <span aria-hidden className="absolute inset-x-0 border-t border-dashed border-white/40" style={{ bottom: `${(r.media / max) * 100}%` }} /> : null}
                {serie.map((x, i) => {
                  const v = vals[i];
                  const esta = x.fila.partido === partido;
                  const corto = x.j.min < MIN_REF_JUGADOR;
                  return (
                    <span key={x.fila.partido} className="relative flex h-full min-w-[4px] flex-1 items-end sm:min-w-[8px]" title={`${nombreJ(x.fila)} · ${x.fila.rival}: ${fmt(v, m.d)}${m.u ? ` ${m.u}` : ""} en ${fmt(x.j.min)}′${corto ? " (menos de 45′: no entra en su media)" : ""}`}>
                      <span className="w-full rounded-t-sm" style={{ height: `${v == null ? 0 : (v / max) * 100}%`, background: esta ? ORO : corto ? "rgb(var(--rmcf-ink-rgb) / 0.1)" : "rgb(var(--rmcf-ink-rgb) / 0.3)" }} />
                    </span>
                  );
                })}
              </div>
              {/* En el móvil, sólo la primera, la abierta y la última jornada (las demás no caben). */}
              <div className="mt-0.5 flex gap-px sm:gap-[3px]" aria-hidden>
                {serie.map((x, i) => (
                  <span key={x.fila.partido} className={`min-w-[4px] flex-1 overflow-visible whitespace-nowrap text-center text-[9px] tabular-nums sm:min-w-[8px] sm:truncate ${x.fila.partido === partido ? "font-semibold text-[#C8A96B]" : `text-white/40 ${i && i < serie.length - 1 ? "max-sm:invisible" : ""}`}`}>
                    {x.fila.jornada ?? "·"}
                  </span>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </Bloque>
  );
}

const VENT: { t: string; m: "m1" | "m3" | "m5"; ai: "ai1" | "ai3" | "ai5" }[] = [
  { t: "1′", m: "m1", ai: "ai1" },
  { t: "3′", m: "m3", ai: "ai3" },
  { t: "5′", m: "m5", ai: "ai5" },
];

/*
| Sus dos mejores de la temporada (16/12/2026, 2.ª vuelta, análisis: «el máximo incluye
| el partido abierto, así que hoy sale 100 %: mostrar también el segundo mejor»). Todos
| sus partidos con GPS (también el abierto), el mejor y el segundo, cada uno con su jornada.
*/
type Marca = { v: number; jornada: number | null; partido: string };
function dosMejores(todos: FilaIndice[], id: string, val: (x: JugadorResumen) => number | null): [Marca | null, Marca | null] {
  const xs = serieJugador(todos, id)
    .map((x) => ({ v: val(x.j), jornada: x.fila.jornada ?? null, partido: x.fila.partido }))
    .filter((x): x is Marca => x.v != null && Number.isFinite(x.v))
    .sort((a, b) => b.v - a.v);
  return [xs[0] ?? null, xs[1] ?? null];
}
const enJ = (m: Marca | null) => (m?.jornada ? `J${m.jornada}` : "otro partido");

export function SuPeorEscenario({ j, jc, todos, partido }: { j: JugadorResumen; jc: JugadorCondicional; todos: FilaIndice[]; partido: string }) {
  const linea = LINEA_PLURAL[j.puesto ?? ""] ?? "de su puesto";
  const filas = VENT.map((w) => {
    const hoyM = j.pico?.[w.m] ?? null;
    const hoyA = j.pico?.[w.ai] ?? null;
    const [maxM, segM] = dosMejores(todos, j.id, (x) => x.pico?.[w.m] ?? null);
    const [maxA, segA] = dosMejores(todos, j.id, (x) => x.pico?.[w.ai] ?? null);
    const puM = refPuesto(todos, partido, j.puesto, (x) => x.pico?.[w.m] ?? null);
    const puA = refPuesto(todos, partido, j.puesto, (x) => x.pico?.[w.ai] ?? null);
    return { w, hoyM, hoyA, maxM, maxA, segM, segA, puM, puA };
  });
  if (!filas.some((f) => f.hoyM != null)) return null;
  const f3 = filas[1];
  const donde = jc.picos?.donde;
  const fase = donde ? (donde.sin >= 50 ? "con el balón del rival" : donde.con >= 50 ? "con el balón nuestro" : "con el juego detenido buena parte") : null;
  const parte = j.pico?.parte ?? donde?.parte ?? null;
  const minuto = j.pico?.minuto ?? donde?.minuto ?? null;
  const replica = parte && minuto != null ? `/laboratorio/replica?partido=${encodeURIComponent(partido)}&parte=${parte}&s=${Math.max(0, minuto * 60)}` : null;
  const esMax = (hoy: number | null, mx: Marca | null) => hoy != null && mx != null && (mx.partido === partido || hoy >= mx.v);
  /* Su referencia de la temporada SIN hoy: si hoy es su récord, el segundo mejor; si no, su máximo. */
  const sinHoy = (mx: Marca | null, seg: Marca | null) => (mx && mx.partido === partido ? seg : mx);
  const icono = "inline-flex min-h-[32px] min-w-[32px] items-center justify-center gap-1 rounded-lg border border-white/10 px-2 text-xs text-white/80 hover:border-[#C8A96B]/60 hover:text-white";
  const hoy3 = f3.hoyM;
  const frase =
    hoy3 != null && f3.maxM
      ? esMax(hoy3, f3.maxM)
        ? `Récord personal en 3′: ${fmt(hoy3)} m/min${f3.segM ? ` (+${Math.round(((hoy3 - f3.segM.v) / f3.segM.v) * 100)} % sobre su 2.º)` : ""}`
        : `Hoy, el ${Math.round((hoy3 / f3.maxM.v) * 100)} % de su pico de 3′ (${fmt(f3.maxM.v)} m/min, ${enJ(f3.maxM)})`
      : undefined;
  const barras = filas.flatMap((f) =>
    (
      [
        ["m/min", f.hoyM, f.maxM, f.segM, f.puM, 0],
        ["HSR/min", f.hoyA, f.maxA, f.segA, f.puA, 1],
      ] as const
    ).map(([u, hoy, mx, seg, pu, dec]) => ({ k: f.w.t + u, w: f.w.t, u, hoy, mx, seg, pu, dec, ref: sinHoy(mx, seg), record: esMax(hoy, mx) })),
  );
  return (
    <Bloque
      titulo="Su exigencia máxima"
      frase={frase}
      accion={
        <>
          {replica ? (
            <Link href={replica} className={icono} title="Ver ese minuto en la réplica 2D (con vídeo)">
              <Radar size={14} className="text-[#C8A96B]" aria-hidden />
              <span className="sr-only">Ver ese minuto en la réplica 2D</span>
            </Link>
          ) : null}
          <EnlaceVista partido={partido} params={{ vista: "secuencias", orden: "exigente", quien: j.id }} className={icono} title={`Las jugadas más exigentes en las que está ${j.nombre}, con su vídeo`}>
            <Film size={14} className="text-[#C8A96B]" aria-hidden />
            <span className="sr-only">Sus jugadas más exigentes en vídeo</span>
          </EnlaceVista>
        </>
      }
      info={
        <>
          <span className="block">
            Sus mejores 1, 3 y 5 minutos seguidos de hoy (su pico) frente a su máximo de la temporada y a los de su puesto.
            {minuto != null ? ` Su minuto más exigente, desde el ${minuto + 1}′${fase ? `, ${fase}` : ""}.` : ""}
            {f3.maxM ? ` Qué pide la tarea: un bloque de 3′ a su exigencia máxima se mide contra ${fmt(f3.maxM.v)} m/min${f3.maxA ? ` y ${fmt(f3.maxA.v, 1)} m/min de HSR` : ""} (su pico de la temporada${esMax(f3.hoyM, f3.maxM) ? ", el de hoy" : ""}).` : ""}
          </span>
          <span className="mt-1.5 block">
            Barra dorada: hoy. Marca gruesa de tinta: su pico de la temporada (si hoy es su récord, ★ y la marca es su segundo mejor). Marca gris discontinua: la mediana de los {linea}. A la derecha, su percentil (P) frente a las apariciones de {MIN_REF_JUGADOR}′ o más de los {linea} en los otros partidos con GPS, en un chip: naranja, P75 o más (de lo más alto de su puesto); verde, de P25 a P74; azul, por debajo de P25 (n al pasar; con menos de 10, tendencia). Pico: la mejor ventana dentro de una parte. La fase del minuto más exigente: de quién era el balón la mayor parte de ese minuto.
          </span>
        </>
      }
    >
      {/* 16/12/2026 (rediseño, 2.ª vuelta, análisis: «percentiles en chips de color, marcas más visibles, leyenda al ⓘ»). */}
      <div className="space-y-2" role="list">
        {barras.map((b) => {
          if (b.hoy == null) return null;
          const tope = Math.max(b.hoy, b.ref?.v ?? 0, b.pu?.mediana ?? 0) * 1.08 || 1;
          const x = (v: number) => `${(v / tope) * 100}%`;
          const pc = b.pu ? percentilDe(b.pu.valores, b.hoy) : null;
          return (
            <div key={b.k} role="listitem" className="grid grid-cols-[4.6rem_1fr_6.4rem] items-center gap-2 sm:grid-cols-[5.5rem_1fr_7rem]">
              <span className="font-mono text-[11px] text-white/60">
                {b.u === "m/min" ? <b className="mr-1 text-[13px] text-white">{b.w}</b> : <span className="mr-1 inline-block w-[1.1rem]" />}
                {b.u === "m/min" ? "m/min" : "HSR"}
              </span>
              <span
                className="relative h-5 rounded-md bg-white/[0.05]"
                title={`Hoy ${fmt(b.hoy, b.dec)} ${b.u}${b.ref ? ` · ${b.record ? "su 2.º mejor" : "su pico"}: ${fmt(b.ref.v, b.dec)} (${enJ(b.ref)}, ${Math.round((b.hoy / b.ref.v) * 100)} %)` : ""}${b.pu ? ` · mediana de los ${linea}: ${fmt(b.pu.mediana, b.dec)} (${b.pu.n} ${b.pu.n === 1 ? "aparición" : "apariciones"}${b.pu.tendencia ? ", tendencia" : ""})` : ""}`}
              >
                <span className="absolute inset-y-0 left-0 rounded-md" style={{ width: x(b.hoy), background: b.u === "m/min" ? ORO_CP : `color-mix(in srgb, ${ORO_CP} 65%, transparent)` }} />
                {b.pu ? <span aria-hidden className="absolute -inset-y-1 w-0 border-l-2 border-dashed" style={{ left: x(b.pu.mediana), borderColor: tinta(0.55) }} /> : null}
                {b.ref ? <span aria-hidden className="absolute -inset-y-1.5 w-1 -translate-x-1/2 rounded-full" style={{ left: x(b.ref.v), background: tinta(0.95), boxShadow: `0 0 0 1.5px ${tinta(0.08)}` }} /> : null}
              </span>
              <span className="flex items-center justify-end gap-1.5 font-mono tabular-nums">
                <b className="text-sm text-white">{fmt(b.hoy, b.dec)}</b>
                {b.record ? (
                  <span className="text-[#C8A96B]" title="Récord de la temporada" aria-label="récord">
                    ★
                  </span>
                ) : null}
                {pc != null ? (
                  <span title={b.pu ? `Percentil ${pc} de los ${linea} (${b.pu.n} ${b.pu.n === 1 ? "aparición" : "apariciones"}${b.pu.tendencia ? ", tendencia" : ""})` : undefined}>
                    <Pastilla color={pc >= 75 ? ESTADO.alto : pc < 25 ? ESTADO.bajo : ESTADO.bien}>P{pc}</Pastilla>
                  </span>
                ) : null}
              </span>
            </div>
          );
        })}
      </div>
      {/* 27/12/2026 (análisis y marketing: «las marcas y la P no se entienden sin el ⓘ»): leyenda de una línea. */}
      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-white/60">
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="h-2.5 w-4 rounded-sm" style={{ background: ORO_CP }} /> hoy
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="h-3 w-0 border-l-2 border-dashed" style={{ borderColor: tinta(0.55) }} /> mediana de los {linea}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="h-3 w-1 rounded-full" style={{ background: tinta(0.95) }} /> su pico
        </span>
        <span>P = percentil frente a {barras.find((x) => x.pu)?.pu?.n ?? "las"} apariciones de los {linea}</span>
      </p>
    </Bloque>
  );
}
