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
| su referencia (sus otros partidos de 45′ o más, refJugador). Y la carga
| reciente: sus 3 últimos partidos frente a 3 veces su media (sólo partidos).
|
| «Su peor escenario»: el pico de 1, 3 y 5′ de hoy (m/min y HSR) frente a su
| máximo de la temporada (maxJugador, con su jornada) y a la mediana de su
| puesto en la temporada (refPuesto), con el minuto, la fase y el enlace a la
| réplica en 2D (con vídeo) de ese minuto.
*/

import Link from "next/link";
import { Film, Radar } from "lucide-react";

import { fmt, type FilaIndice, type JugadorCondicional } from "@/lib/condicional";
import type { JugadorResumen } from "@/lib/condicional-partidos";
import { maxJugador, percentilDe, refJugador, refPuesto, serieJugador, textoRefJugador, MIN_REF_JUGADOR, type Referencia } from "@/lib/condicional-referencia";
import { ORO } from "@/components/data/graficas";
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

const signo = (n: number) => `${n > 0 ? "+" : ""}${n}`;
const pctDe = (v: number | null, r: Referencia | null) => (v == null || !r?.media ? null : Math.round(((v - r.media) / r.media) * 100));
const nombreJ = (f: FilaIndice) => (f.jornada ? `J${f.jornada}` : f.rival);

export function SuTemporada({ j, todos, partido }: { j: JugadorResumen; todos: FilaIndice[]; partido: string }) {
  const serie = serieJugador(todos, j.id);
  if (!serie.some((x) => x.fila.partido === partido)) {
    const fila = todos.find((f) => f.partido === partido);
    if (fila) serie.push({ fila, j });
    serie.sort((a, b) => String(a.fila.fecha).localeCompare(String(b.fila.fecha)));
  }
  if (serie.length < 2) return <p className="text-sm text-white/55">Es su único partido con GPS fiable: su temporada sale desde el segundo.</p>;
  const abierto = serie.find((x) => x.fila.partido === partido);
  const fechaAbierto = String(abierto?.fila.fecha ?? "");
  /* Carga reciente: sus 3 últimos partidos hasta el abierto, frente a 3 veces su media (sus otros partidos de 45′ o más). */
  const hasta = serie.filter((x) => String(x.fila.fecha) <= fechaAbierto);
  const ult3 = hasta.slice(-3);
  const refH = refJugador(todos, partido, j.id, (x) => x.hsr);
  const refS = refJugador(todos, partido, j.id, (x) => x.sprints);
  const refMin = refJugador(todos, partido, j.id, (x) => x.min);
  const sumH = ult3.reduce((a, x) => a + x.j.hsr, 0);
  const sumS = ult3.reduce((a, x) => a + x.j.sprints, 0);
  const sumMin = ult3.reduce((a, x) => a + x.j.min, 0);
  /* Días desde el partido anterior del equipo con GPS (de las fechas del índice). */
  const previo = [...todos].filter((f) => String(f.fecha) < fechaAbierto).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))[0];
  const dias = previo && fechaAbierto ? Math.round((Date.parse(fechaAbierto.slice(0, 10)) - Date.parse(String(previo.fecha).slice(0, 10))) / 864e5) : null;
  const jugoPrevio = previo ? serie.find((x) => x.fila.partido === previo.partido) : null;
  return (
    <div className="space-y-3">
      {ult3.length === 3 && refH?.media ? (
        <p className="text-[15px] font-semibold leading-snug text-white">
          Carga reciente ({ult3.map((x) => nombreJ(x.fila)).join(", ")}, {fmt(sumMin)}′): {fmt(sumH)} m de HSR y {sumS} sprints, el {Math.round((sumH / (3 * refH.media)) * 100)} % y el {refS?.media ? Math.round((sumS / (3 * refS.media)) * 100) : "—"} % de 3 veces su media
          <span className="block text-xs font-normal text-white/55">
            Su media: {textoRefJugador(refH)} ({fmt(refH.media)} m de HSR y {fmt(refS?.media, 1)} sprints{refMin ? ` en ${fmt(refMin.media)}′` : ""} por partido). Sólo partidos; el entrenamiento no está aquí.
            {dias != null && previo ? ` ${dias} días desde el partido anterior (${nombreJ(previo)}${jugoPrevio ? `, ${fmt(jugoPrevio.j.min)}′` : ", no jugó o sin GPS fiable"}).` : ""}
          </span>
        </p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {METS.map((m) => {
          const vals = serie.map((x) => m.v(x.j));
          const max = Math.max(1e-9, ...vals.map((v) => v ?? 0));
          const r = m.ref ? refJugador(todos, partido, j.id, m.v) : null;
          const hoy = m.v(j);
          const d = pctDe(hoy, r);
          return (
            <div key={m.k} className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
              <p className="flex items-baseline justify-between gap-2 text-[11px] uppercase tracking-[0.12em] text-white/50">
                <span>{m.t}</span>
                <span className="text-base font-semibold normal-case tracking-normal text-white tabular-nums">
                  {fmt(hoy, m.d)}
                  {m.u ? <span className="ml-0.5 text-[11px] font-normal text-white/45">{m.u}</span> : null}
                </span>
              </p>
              <div className="relative mt-2 flex h-16 items-end gap-[3px]">
                {r ? <span aria-hidden className="absolute inset-x-0 border-t border-dashed border-white/40" style={{ bottom: `${(r.media / max) * 100}%` }} /> : null}
                {serie.map((x, i) => {
                  const v = vals[i];
                  const esta = x.fila.partido === partido;
                  const corto = x.j.min < MIN_REF_JUGADOR;
                  return (
                    <span key={x.fila.partido} className="relative flex h-full min-w-[8px] flex-1 items-end" title={`${nombreJ(x.fila)} · ${x.fila.rival}: ${fmt(v, m.d)}${m.u ? ` ${m.u}` : ""} en ${fmt(x.j.min)}′${corto ? " (menos de 45′: no entra en su media)" : ""}`}>
                      <span className="w-full rounded-t-sm" style={{ height: `${v == null ? 0 : (v / max) * 100}%`, background: esta ? ORO : corto ? "rgb(var(--rmcf-ink-rgb) / 0.1)" : "rgb(var(--rmcf-ink-rgb) / 0.3)" }} />
                    </span>
                  );
                })}
              </div>
              <div className="mt-0.5 flex gap-[3px]" aria-hidden>
                {serie.map((x) => (
                  <span key={x.fila.partido} className={`min-w-[8px] flex-1 truncate text-center text-[9px] tabular-nums ${x.fila.partido === partido ? "font-semibold text-[#C8A96B]" : "text-white/40"}`}>
                    {x.fila.jornada ?? "·"}
                  </span>
                ))}
              </div>
              <p className="mt-1 text-xs text-white/55">
                {r ? (
                  <>
                    raya: su media, {fmt(r.media, m.d)}
                    {d != null ? <b className="ml-1 text-white">{signo(d)} %</b> : null}
                    <span className="block text-[11px] text-white/45">{textoRefJugador(r)}</span>
                  </>
                ) : m.k === "min" ? (
                  `${serie.filter((x) => x.j.min >= MIN_REF_JUGADOR).length} de ${serie.length} partidos con ${MIN_REF_JUGADOR}′ o más`
                ) : (
                  "sin partidos suyos de 45′ o más para comparar"
                )}
              </p>
            </div>
          );
        })}
      </div>
      <p className="text-[11px] text-white/45">
        Cada barra, un partido suyo con GPS fiable (el número, la jornada): en oro, el que estás viendo; en gris claro, los de menos de {MIN_REF_JUGADOR}′ (no entran en su media: las entradas cortas inflan el «por minuto»). La raya discontinua, su media de los otros partidos de {MIN_REF_JUGADOR}′ o más. Al pasar el ratón, la jornada, la cifra y sus minutos.
      </p>
    </div>
  );
}

const VENT: { t: string; m: "m1" | "m3" | "m5"; ai: "ai1" | "ai3" | "ai5" }[] = [
  { t: "1′", m: "m1", ai: "ai1" },
  { t: "3′", m: "m3", ai: "ai3" },
  { t: "5′", m: "m5", ai: "ai5" },
];

export function SuPeorEscenario({ j, jc, todos, partido }: { j: JugadorResumen; jc: JugadorCondicional; todos: FilaIndice[]; partido: string }) {
  const linea = LINEA_PLURAL[j.puesto ?? ""] ?? "de su puesto";
  const filas = VENT.map((w) => {
    const hoyM = j.pico?.[w.m] ?? null;
    const hoyA = j.pico?.[w.ai] ?? null;
    const maxM = maxJugador(todos, j.id, (x) => x.pico?.[w.m] ?? null);
    const maxA = maxJugador(todos, j.id, (x) => x.pico?.[w.ai] ?? null);
    const puM = refPuesto(todos, partido, j.puesto, (x) => x.pico?.[w.m] ?? null);
    const puA = refPuesto(todos, partido, j.puesto, (x) => x.pico?.[w.ai] ?? null);
    return { w, hoyM, hoyA, maxM, maxA, puM, puA };
  });
  if (!filas.some((f) => f.hoyM != null)) return <p className="text-sm text-white/55">Falta volver a procesar el partido para tener sus ventanas de 1, 3 y 5′.</p>;
  const f3 = filas[1];
  const donde = jc.picos?.donde;
  const fase = donde ? (donde.sin >= 50 ? "con el balón del rival" : donde.con >= 50 ? "con el balón nuestro" : "con el juego detenido buena parte") : null;
  const parte = j.pico?.parte ?? donde?.parte ?? null;
  const minuto = j.pico?.minuto ?? donde?.minuto ?? null;
  const replica = parte && minuto != null ? `/laboratorio/replica?partido=${encodeURIComponent(partido)}&parte=${parte}&s=${Math.max(0, minuto * 60)}` : null;
  const esMax = (hoy: number | null, mx: { v: number; jornada: number | null; partido: string } | null) => hoy != null && mx != null && (mx.partido === partido || hoy >= mx.v);
  const chip = "inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[#C8A96B]/45 bg-black/20 px-2.5 text-xs font-semibold text-white hover:border-[#C8A96B]";
  return (
    <div className="space-y-3">
      {f3.hoyM != null && f3.maxM ? (
        <p className="text-[15px] font-semibold leading-snug text-white">
          {esMax(f3.hoyM, f3.maxM) ? `Hoy, sus peores 3′ de la temporada: ${fmt(f3.hoyM)} m/min` : `Hoy llegó al ${Math.round((f3.hoyM / f3.maxM.v) * 100)} % de sus peores 3′ de la temporada (${fmt(f3.maxM.v)} m/min, ${f3.maxM.jornada ? `J${f3.maxM.jornada}` : "otro partido"})`}
          {minuto != null ? ` · su minuto más exigente, desde el ${minuto + 1}′${fase ? `, ${fase}` : ""}` : ""}.
          {f3.maxM ? <span className="block text-xs font-normal text-white/60">Una tarea de 3′ que le pida su peor escenario se mide contra {fmt(f3.maxM.v)} m/min{f3.maxA ? ` y ${fmt(f3.maxA.v, 1)} m/min de HSR` : ""} (su máximo de la temporada).</span> : null}
        </p>
      ) : null}
      <div className="-mx-1 overflow-x-auto px-1">
        <table className="w-full min-w-[560px] text-sm">
          <thead>
            <tr className="text-[11px] uppercase tracking-[0.1em] text-white/45">
              <th className="py-1 text-left font-medium">Ventana</th>
              <th className="py-1 text-right font-medium">Hoy</th>
              <th className="py-1 text-right font-medium">Su máximo</th>
              <th className="py-1 text-right font-medium">% de su máximo</th>
              <th className="py-1 text-right font-medium">Mediana de los {linea}</th>
              <th className="py-1 text-right font-medium">Percentil</th>
            </tr>
          </thead>
          <tbody>
            {filas.flatMap((f) =>
              (
                [
                  ["m/min", f.hoyM, f.maxM, f.puM, 0],
                  ["HSR/min", f.hoyA, f.maxA, f.puA, 1],
                ] as const
              ).map(([u, hoy, mx, pu, dec]) => (
                <tr key={f.w.t + u} className={u === "m/min" ? "border-t border-white/[0.08]" : ""}>
                  <td className="py-1.5 text-white/75">
                    {u === "m/min" ? <b className="mr-1.5 text-white">{f.w.t}</b> : <span className="mr-1.5 inline-block w-5" />}
                    <span className="text-xs text-white/50">{u}</span>
                  </td>
                  <td className="py-1.5 text-right font-semibold tabular-nums text-white">{fmt(hoy, dec)}</td>
                  <td className="py-1.5 text-right tabular-nums text-white/75">
                    {mx ? (
                      <>
                        {fmt(mx.v, dec)} <span className="text-[11px] text-white/45">{mx.jornada ? `J${mx.jornada}` : ""}</span>
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="py-1.5 text-right tabular-nums text-white/80">{hoy != null && mx?.v ? `${Math.round((hoy / mx.v) * 100)} %` : "—"}</td>
                  <td className="py-1.5 text-right tabular-nums text-white/70">{pu ? fmt(pu.mediana, dec) : "—"}</td>
                  <td className="py-1.5 text-right tabular-nums text-white/70" title={pu ? `${pu.n} apariciones de ${MIN_REF_JUGADOR}′ o más de los ${linea} en los otros partidos` : undefined}>
                    {pu && hoy != null ? (
                      <>
                        {percentilDe(pu.valores, hoy)} <span className="text-[11px] text-white/40">de {pu.n}</span>
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {replica ? (
          <Link href={replica} className={chip} title="La réplica en 2D del partido en ese minuto, junto al vídeo">
            <Radar size={13} className="text-[#C8A96B]" aria-hidden /> Ver ese minuto en la réplica 2D (con vídeo)
          </Link>
        ) : null}
        <EnlaceVista partido={partido} params={{ vista: "secuencias", orden: "exigente", quien: j.id }} className={chip} title={`Las jugadas más exigentes en las que está ${j.nombre}, con su vídeo`}>
          <Film size={13} className="text-[#C8A96B]" aria-hidden /> Sus jugadas más exigentes en vídeo
        </EnlaceVista>
      </div>
      <p className="text-[11px] leading-snug text-white/45">
        Pico: la mejor ventana de 1, 3 y 5 minutos seguidos dentro de una parte. Su máximo: el más alto de todos sus partidos con GPS (también el de hoy). La mediana y el percentil de los {linea}: sus apariciones de {MIN_REF_JUGADOR}′ o más en los otros partidos con GPS (n dicho; con menos de 10, tendencia). La fase del minuto más exigente: de quién era el balón la mayor parte de ese minuto.
      </p>
    </div>
  );
}
