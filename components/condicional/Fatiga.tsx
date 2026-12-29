"use client";

/*
|--------------------------------------------------------------------------
| ¿QUIÉN SE CAE? (16/12/2026, los tres jueces)
|--------------------------------------------------------------------------
|
| «La fatiga sólo se ve en el equipo y sin nombres: no se ve quién se cae ni si
| se repite.» Mapa de calor jugador × cuarto de hora (TRAMOS_15) con el m/min o
| el HSR/min de cada tramo en % de su primer tramo jugado, o de lo suyo en ese
| mismo tramo en sus 3 últimos partidos de 45′ o más antes de este (refJugador,
| desde el 29/12/2026; antes, todos sus otros). Huecos en gris
| (menos de 5′ en el tramo), ◆ en el tramo en que entró o salió (jugó menos de
| 12′ de él). Sale del minuto a minuto del GPS de 10 Hz (porMinuto), el mismo que
| pinta «El pulso del partido», resumido por jugador en lib/condicional-partidos.ts.
| También la fila de un jugador (SusTramos) para su vista.
| 16/12/2026 (rediseño visual): titular de una línea, casillas sólo con el % (la cifra,
| al pasar), filtros con Segmentos y las notas al ⓘ.
*/

import { useState } from "react";

import { deCampo, fmt, nombresCortos, type FilaIndice, type PartidoCondicional } from "@/lib/condicional";
import { TRAMOS_15, type JugadorResumen } from "@/lib/condicional-partidos";
import { quienSeCae, refJugador, serieJugador, CAIDA_PCT, MIN_REF_JUGADOR, MIN_TRAMO_CAIDA } from "@/lib/condicional-referencia";
import { MEJOR, PEOR } from "@/components/data/graficas";
import { Bloque, ESTADO, Pastilla, Segmentos } from "@/components/condicional/kit";

const AZUL = "#4F8FE8";
/** Una caída de este tamaño o más se marca (criterio de partida del área, el de los jueces: «bajan un 10 % o más»). */
export const CAIDA = CAIDA_PCT;
/** Menos de esto jugado en un tramo: entró o salió en él. 16/12/2026 (3.ª vuelta, fútbol: «un solo umbral»): el mismo que cuenta en «¿Quién se cae?» (MIN_TRAMO_CAIDA). */
const PARCIAL = MIN_TRAMO_CAIDA;

type Metrica = "mMin" | "hsrMin";
type Base = "primero" | "temporada";
const NOMBRE: Record<Metrica, string> = { mMin: "metros por minuto", hsrMin: "HSR por minuto (a más de 21 km/h)" };

/** El % de un tramo frente a la base elegida (null si no hay con qué). */
function pctTramo(todos: FilaIndice[], partido: string, j: JugadorResumen, i: number, met: Metrica, base: Base) {
  const t = j.tramos[i];
  if (!t) return null;
  if (base === "primero") {
    const b = j.tramos.find((x) => x);
    return b && b[met] ? (t[met] / b[met]) * 100 : null;
  }
  const r = refJugador(todos, partido, j.id, (x) => x.tramos[i]?.[met] ?? null);
  return r?.media ? (t[met] / r.media) * 100 : null;
}

/** Los que estuvieron en el primer y en el último cuarto de hora, y cuánto cayeron (m/min y HSR) en el último frente al primero. */
export function caidaUltimo(rs: JugadorResumen[]) {
  return rs
    .filter((j) => j.tramos[0] && j.tramos[5])
    .map((j) => ({ j, m: ((j.tramos[5]!.mMin - j.tramos[0]!.mMin) / Math.max(1e-9, j.tramos[0]!.mMin)) * 100, h: j.tramos[0]!.hsrMin ? ((j.tramos[5]!.hsrMin - j.tramos[0]!.hsrMin) / j.tramos[0]!.hsrMin) * 100 : null }));
}

/** Color del % de un tramo: 100 = igual. Por debajo de −CAIDA, naranja; por encima, verde suave; en medio, neutro. */
const fondo = (v: number) => {
  const d = v - 100;
  if (d <= -CAIDA) return `color-mix(in srgb, ${PEOR} ${Math.min(70, 20 + (-d - CAIDA) * 2)}%, transparent)`;
  if (d >= CAIDA) return `color-mix(in srgb, ${MEJOR} ${Math.min(55, 15 + (d - CAIDA) * 1.5)}%, transparent)`;
  return "rgb(var(--rmcf-ink-rgb) / .06)";
};

export function QuienSeCae({ p, rs, todos, abre }: { p: PartidoCondicional; rs: JugadorResumen[]; todos: FilaIndice[]; abre: (id: string) => void }) {
  const [met, setMet] = useState<Metrica>("mMin");
  const [base, setBase] = useState<Base>("primero");
  /* 16/12/2026 (3.ª vuelta, análisis: «plegar la tabla de 17 filas tras “Ver tabla”»): a la vista, el equipo y los que caen. */
  const [verTodo, setVerTodo] = useState(false);
  const js = rs.filter((j) => j.tramos.some(Boolean));
  if (js.length < 3) return null;
  const nc = nombresCortos(js.map((j) => j.nombre));
  /* El orden: primero los que empezaron (por minutos), luego los que entraron. */
  const orden = [...js].sort((a, b) => Number(Boolean(b.tramos[0])) - Number(Boolean(a.tramos[0])) || b.min - a.min);
  /*
  | 16/12/2026 (2.ª vuelta, los tres jueces: «Equipo dice 8 de 8 y el Post 6 de 9»): la
  | lista, de quienSeCae (lib/condicional-referencia.ts), la misma que usa el Post: los
  | que tienen 10′ o más en el primer y en el último cuarto de hora. En HSR, la
  | misma base (los mismos medidos), con su propia caída.
  */
  const q = quienSeCae(rs);
  const medidosIds = new Set(q.medidos.map((x) => x.id));
  const enteros = caidaUltimo(rs).filter((x) => medidosIds.has(x.j.id));
  const caenHsr = enteros.filter((x) => x.h != null && x.h <= -CAIDA).sort((a, b) => (a.h ?? 0) - (b.h ?? 0));
  /* El equipo en cada tramo: metros entre minutos de todos (no la media de medias). */
  const equipo = TRAMOS_15.map((_, i) => {
    let s = 0;
    let v = 0;
    for (const j of js) {
      const t = j.tramos[i];
      if (!t) continue;
      s += t.min;
      v += t[met] * t.min;
    }
    return s ? v / s : null;
  });
  const eq0 = equipo[0];
  /* El balón en juego del primer y del último cuarto: si se juega menos, se corre menos sin estar cansado. */
  const juego = (parte: number, desde: number, hasta: number) => {
    const fil = p.equipo.linea.filter(([pa, mi]) => pa === parte && mi >= desde && mi < hasta);
    const en = fil.reduce((a, x) => a + x[2] + x[3], 0);
    const tot = fil.reduce((a, x) => a + x[2] + x[3] + x[4], 0);
    return tot ? Math.round((en / tot) * 100) : null;
  };
  const jIni = juego(1, 0, 15);
  const jFin = juego(2, 75, 999);
  const conTemporada = base === "temporada";
  /* Fatiga momentánea (03/12/2026, fútbol; antes en «¿Se cae el equipo?»): los 5′ siguientes a su minuto más exigente frente a su media del partido, de los que jugaron entero. */
  const tras = p.jugadores
    .filter((x) => deCampo(x) && x.momentos!.total.min >= 85 && x.porMinuto?.length && x.picos?.donde)
    .map((x) => {
      const d = x.picos!.donde!;
      const fil = x.porMinuto!.filter(([pa, mi]) => pa === d.parte && mi >= d.minuto + 1 && mi < d.minuto + 6);
      return fil.length && x.momentos!.total.mMin ? (fil.reduce((a, f) => a + f[2], 0) / fil.length - x.momentos!.total.mMin) / x.momentos!.total.mMin : null;
    })
    .filter((x): x is number => x != null);
  const caidaTras = tras.length ? Math.round((tras.reduce((a, b) => a + b, 0) / tras.length) * 100) : null;
  /*
  | 16/12/2026 (rediseño, 2.ª vuelta, fútbol: «6 de 6 sin base»; 3.ª vuelta: «Ciria y Martín
  | caen y no cuentan»): la base real en el titular (q.base: «que jugaron el partido entero»
  | cuando lo es) y los ◆ que no cuentan, nombrados bajo la tabla.
  */
  const frase = q.medidos.length ? `${q.caen.length} de los ${q.medidos.length} ${q.base} caen un ${CAIDA} % o más` : `Nadie jugó ${MIN_TRAMO_CAIDA}′ o más del primer y del último cuarto`;
  const caenIds = new Set(q.caen.map((x) => x.id));
  const fueraIds = new Set(q.fuera.map((x) => x.id));
  const visibles = verTodo ? orden : orden.filter((j) => caenIds.has(j.id));
  const ocultos = orden.length - visibles.length;
  /* En qué cuarto les faltan los 10′ (el último, si salieron; el primero, si entraron). */
  const cuartosFuera = new Set(q.fuera.map((x) => ((rs.find((y) => y.id === x.id)?.tramos[5]?.min ?? 0) < MIN_TRAMO_CAIDA ? "último" : "primer")));
  const cuartoFuera = cuartosFuera.size === 1 ? `el ${[...cuartosFuera][0]} cuarto` : "el primer o el último cuarto";
  return (
    <Bloque
      id="se-cae"
      titulo="¿Quién se cae?"
      frase={frase}
      info={
        <>
          <span className="block">Cada jugador de campo, cuarto de hora a cuarto de hora: su ritmo frente a su primer tramo o frente a lo suyo en ese tramo en sus 3 últimos partidos de 45′ o más.</span>
          {q.medidos.length ? (
            <span className="mt-1.5 block">
              {q.texto[0].toUpperCase() + q.texto.slice(1)}
              {q.caen.length ? `: ${q.caen.map((x) => `${nc.get(x.nombre) ?? x.nombre} (${Math.round(x.pct)} %)`).join(", ")}` : ""}. Base: los {q.medidos.length} de campo con {MIN_TRAMO_CAIDA}′ o más en los dos cuartos de hora{q.base.startsWith("que") ? ", y los " + q.medidos.length + " jugaron el partido entero" : ""} (quien sale o entra con menos no se puede medir; en la tabla, atenuado y con ◆).{q.fuera.length ? ` No cuentan: ${q.fuera.map((x) => `${nc.get(x.nombre) ?? x.nombre} (${fmt(x.min)}′, ${Math.round(100 + x.pct)} % en el último cuarto)`).join(", ")}, con menos de ${MIN_TRAMO_CAIDA}′ en él según el GPS.` : ""} ▼, los que caen. La misma lista que el Post partido.
              {met === "hsrMin" ? ` En HSR por minuto, con la misma base: ${caenHsr.length ? `${caenHsr.length} de ${enteros.length} bajan un ${CAIDA} % o más (${caenHsr.map((x) => nc.get(x.j.nombre)).join(", ")})` : `nadie baja un ${CAIDA} % o más`}.` : ""}
            </span>
          ) : null}
          {jIni != null && jFin != null ? (
            <span className="mt-1.5 block">
              Balón en juego: {jIni} % del primer cuarto y {jFin} % del último{jFin < jIni - 10 ? " · hubo menos juego al final: parte de la bajada no es cansancio" : ""}.
              {caidaTras != null ? ` Tras su minuto más exigente, los 5 siguientes van un ${Math.abs(caidaTras)} % ${caidaTras < 0 ? "por debajo" : "por encima"} de su media del partido (${tras.length} con el partido entero).` : ""}
            </span>
          ) : null}
          <span className="mt-1.5 block">
            Cada casilla: su % {conTemporada ? `de su media en ese mismo tramo en sus 3 últimos partidos de ${MIN_REF_JUGADOR}′ o más con GPS antes de este` : "de su primer tramo jugado (el equipo, de su primer cuarto)"}; al pasar el ratón, {NOMBRE[met]} y sus minutos. Naranja, {CAIDA} % o más por debajo; verde, {CAIDA} % o más por encima. «·», menos de 5′ en el tramo. ◆, entró o salió en él (menos de {PARCIAL}′ jugados; en el primer o el último cuarto, no cuenta). El 30-45′+ y el 75-90′+ llevan el descuento. Más metros no es mejor: un tramo con menos balón en juego baja sin que haya cansancio. Cuartos de hora del minuto a minuto del GPS de 10 Hz.
          </span>
        </>
      }
    >
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Segmentos etiqueta="Qué cifra" valor={met} onCambia={setMet} pequeño opciones={[{ k: "mMin", t: "Metros/min" }, { k: "hsrMin", t: "HSR/min" }]} />
        <Segmentos etiqueta="Frente a qué" valor={base} onCambia={setBase} pequeño opciones={[{ k: "primero", t: "Su primer tramo" }, { k: "temporada", t: "Sus 3 últimos" }]} />
      </div>
      <div className="-mx-1 overflow-x-auto px-1">
        <table className="w-full min-w-[560px] border-separate border-spacing-[3px] text-sm">
          <thead>
            <tr className="text-[11px] text-white/45">
              <th className="sticky left-0 z-[1] bg-[#0B0F14] pr-2 text-left font-mono font-bold uppercase tracking-[0.12em]">Jugador</th>
              {TRAMOS_15.map((t) => (
                <th key={t[3]} className="text-center font-medium tabular-nums">
                  {t[3]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="sticky left-0 z-[1] bg-[#0B0F14] pr-2 text-xs font-semibold uppercase tracking-[0.08em] text-[#C8A96B]">Equipo</td>
              {equipo.map((v, i) => {
                const pc = v != null && eq0 ? (v / eq0) * 100 : null;
                return (
                  <td key={i} className="rounded-md px-1 py-1.5 text-center font-mono tabular-nums" style={{ background: pc != null && !conTemporada ? fondo(pc) : "rgb(var(--rmcf-ink-rgb) / .06)" }} title={`Equipo, ${TRAMOS_15[i][3]}: ${fmt(v, 1)} ${met === "mMin" ? "m/min" : "m/min de HSR"}${pc != null ? ` · ${Math.round(pc)} % del primer tramo` : ""}`}>
                    <b className="text-[12px] text-white">{conTemporada || pc == null ? fmt(v, met === "mMin" ? 0 : 1) : `${Math.round(pc)} %`}</b>
                  </td>
                );
              })}
            </tr>
            {visibles.map((j) => (
              <tr key={j.id}>
                <td className="sticky left-0 z-[1] whitespace-nowrap bg-[#0B0F14] pr-2">
                  {/* La marca de la cuenta del titular: ▼ se cae; los que no entran en la base (menos de 10′ en el primer o el último cuarto), atenuados. */}
                  <span className="mr-1 inline-block w-2.5 text-[10px]" style={{ color: PEOR }} aria-hidden>
                    {caenIds.has(j.id) ? "▼" : ""}
                  </span>
                  <button type="button" onClick={() => abre(j.id)} className={`text-left text-[13px] underline decoration-white/20 underline-offset-2 hover:decoration-[#C8A96B] ${medidosIds.has(j.id) ? "text-white" : "text-white/50"}`} title={`Ver a ${j.nombre}${caenIds.has(j.id) ? ` · se cae (entra en la cuenta del titular)` : medidosIds.has(j.id) ? " · entra en la cuenta del titular y no se cae" : fueraIds.has(j.id) ? ` · ◆ no cuenta: salió o entró en el primer o el último cuarto (menos de ${MIN_TRAMO_CAIDA}′ en él)` : ` · no entra en la cuenta: no estuvo en el primer o en el último cuarto de hora`}`}>
                    {nc.get(j.nombre)}
                  </button>
                  <span className="ml-1 text-[11px] tabular-nums text-white/40">{fmt(j.min)}′</span>
                </td>
                {TRAMOS_15.map((t, i) => {
                  const x = j.tramos[i];
                  if (!x)
                    return (
                      <td key={i} className="rounded-md bg-white/[0.03] text-center text-[11px] text-white/25" title={`${t[3]}: menos de 5′ en el campo`}>
                        ·
                      </td>
                    );
                  const pc = pctTramo(todos, p.partido, j, i, met, base);
                  const cambio = x.min < PARCIAL;
                  return (
                    <td key={i} className="rounded-md px-1 py-1.5 text-center font-mono tabular-nums" style={{ background: pc != null ? fondo(pc) : "rgb(var(--rmcf-ink-rgb) / .06)" }} title={`${j.nombre}, ${t[3]}: ${fmt(x[met], 1)} ${met === "mMin" ? "m/min" : "m/min de HSR"} en ${fmt(x.min, 1)}′${pc != null ? ` · ${Math.round(pc)} % ${conTemporada ? "de su media en ese tramo" : "de su primer tramo"}` : conTemporada ? " · sin su media en ese tramo" : ""}${cambio ? " · entró o salió en este tramo" : ""}`}>
                      <b className="text-[12px] text-white">
                        {cambio ? <span className="mr-0.5 text-[#C8A96B]">◆</span> : null}
                        {pc != null ? `${Math.round(pc)} %` : fmt(x[met], met === "mMin" ? 0 : 1)}
                      </b>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {/* La leyenda de lo que no cuenta, a la vista (3.ª vuelta, fútbol). */}
      {q.fuera.length ? (
        <p className="mt-2 text-[12px] text-white/70">
          <span className="mr-1 text-[#C8A96B]" aria-hidden>
            ◆
          </span>
          {q.fuera.map((x) => nc.get(x.nombre) ?? x.nombre).join(" y ")}: {cuartoFuera === "el último cuarto" ? (q.fuera.length === 1 ? "salió" : "salieron") : q.fuera.length === 1 ? "entró o salió" : "entraron o salieron"} en {cuartoFuera} (menos de {MIN_TRAMO_CAIDA}′ en él), no {q.fuera.length === 1 ? "cuenta" : "cuentan"}.
        </p>
      ) : null}
      {ocultos > 0 || verTodo ? (
        <button type="button" onClick={() => setVerTodo((v) => !v)} aria-expanded={verTodo} className="mt-2 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/10 px-3 text-xs font-semibold text-white/80 hover:border-[#C8A96B]/60 hover:text-white">
          {verTodo ? "Ocultar tabla ▴" : `Ver tabla (${ocultos} más) ▾`}
        </button>
      ) : null}
    </Bloque>
  );
}

/*
| SUS TRAMOS (vista Jugador, 16/12/2026, jueces: «sus tramos de 15′ con el % de
| caída frente a su primer tramo y una frase arriba»), y si la caída se repite:
| en cuántos de sus partidos con los dos tramos bajó un 10 % o más.
*/
export function SusTramos({ j, todos }: { j: JugadorResumen; todos: FilaIndice[] }) {
  const b = j.tramos.find((x) => x);
  if (!b) return null;
  const ultimo = [...j.tramos].reverse().find((x) => x);
  const iUlt = j.tramos.lastIndexOf(ultimo ?? null);
  const dm = ultimo && ultimo !== b ? Math.round(((ultimo.mMin - b.mMin) / b.mMin) * 100) : null;
  const dh = ultimo && ultimo !== b && b.hsrMin ? Math.round(((ultimo.hsrMin - b.hsrMin) / b.hsrMin) * 100) : null;
  const iB = j.tramos.indexOf(b);
  /* La misma regla que «¿Quién se cae?» y el Post (quienSeCae): 10′ o más en los dos cuartos de hora. */
  const serie = serieJugador(todos, j.id).filter((x) => quienSeCae([x.j]).medidos.length);
  const seCae = serie.filter((x) => quienSeCae([x.j]).caen.length);
  const maxM = Math.max(1, ...j.tramos.map((x) => x?.mMin ?? 0));
  const maxH = Math.max(0.1, ...j.tramos.map((x) => x?.hsrMin ?? 0));
  const signo = (n: number) => `${n > 0 ? "+" : ""}${n}`;
  /* 16/12/2026 (rediseño, 2.ª vuelta, marketing: «una frase con la cifra grande, −13 % metros»): la caída, como cifra protagonista; HSR y «se repite», al lado. */
  return (
    <div className="space-y-2">
      {dm != null ? (
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="whitespace-nowrap font-mono text-4xl font-bold leading-none tracking-tight tabular-nums text-white">
            {dm > 0 ? "+" : dm < 0 ? "−" : ""}
            {Math.abs(dm)} %
          </span>
          <span className="text-sm font-semibold text-white">
            metros del {TRAMOS_15[iUlt][3]} frente al {TRAMOS_15[iB][3]}
          </span>
          {dh != null ? <span className="whitespace-nowrap font-mono text-xs tabular-nums text-white/70">HSR {signo(dh)} %</span> : null}
          {dm <= -CAIDA ? <Pastilla color={PEOR}>se cae</Pastilla> : null}
          {serie.length >= 2 ? (
            <span title={`Baja un ${CAIDA} % o más de metros por minuto en el último cuarto en ${seCae.length} de sus ${serie.length} partidos con ${MIN_TRAMO_CAIDA}′ o más en el primer y en el último cuarto de hora${seCae.length ? `: ${seCae.map((x) => (x.fila.jornada ? `J${x.fila.jornada}` : x.fila.rival)).join(", ")}` : ""}`}>
              <Pastilla color={seCae.length * 2 > serie.length ? PEOR : ESTADO.neutro}>
                se cae en {seCae.length} de {serie.length} partidos{serie.length < 3 ? " · tendencia" : ""}
              </Pastilla>
            </span>
          ) : null}
        </div>
      ) : serie.length >= 2 ? (
        <p className="text-xs text-white/60">
          Se cae en {seCae.length} de {serie.length} partidos{serie.length < 3 ? " · tendencia" : ""}
        </p>
      ) : null}
      <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
        {TRAMOS_15.map((t, i) => {
          const x = j.tramos[i];
          const pm = x && i !== iB ? Math.round(((x.mMin - b.mMin) / b.mMin) * 100) : null;
          return (
            <div key={t[3]} className={`rounded-lg border px-2 py-1.5 ${x ? "border-white/10 bg-white/[0.02]" : "border-white/[0.05] bg-white/[0.01]"}`} title={x ? `${t[3]}: ${fmt(x.mMin, 1)} m/min y ${fmt(x.hsrMin, 1)} de HSR en ${fmt(x.min, 1)}′` : `${t[3]}: menos de 5′ en el campo`}>
              <p className="text-[11px] tabular-nums text-white/50">{t[3]}</p>
              {x ? (
                <>
                  <span className="mt-1 block h-1.5 rounded-full bg-white/10">
                    <span className="block h-full rounded-full bg-[#C8A96B]" style={{ width: `${(x.mMin / maxM) * 100}%` }} />
                  </span>
                  <span className="mt-0.5 block h-1.5 rounded-full bg-white/10">
                    <span className="block h-full rounded-full" style={{ width: `${(x.hsrMin / maxH) * 100}%`, background: AZUL }} />
                  </span>
                  <p className="mt-1 text-xs tabular-nums text-white">
                    {fmt(x.mMin)} <span className="text-white/45">· HSR {fmt(x.hsrMin, 1)}</span>
                  </p>
                  <p className="font-mono text-[12px] font-semibold tabular-nums text-white">
                    {pm == null ? <span className="font-normal text-white/40">su base</span> : pm <= -CAIDA ? <span className="rounded px-1" style={{ background: `color-mix(in srgb, ${PEOR} 30%, transparent)` }}>{signo(pm)} %</span> : `${signo(pm)} %`}
                  </p>
                </>
              ) : (
                <p className="mt-1 text-xs text-white/30">—</p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
