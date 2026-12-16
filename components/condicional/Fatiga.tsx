"use client";

/*
|--------------------------------------------------------------------------
| ¿QUIÉN SE CAE? (16/12/2026, los tres jueces)
|--------------------------------------------------------------------------
|
| «La fatiga sólo se ve en el equipo y sin nombres: no se ve quién se cae ni si
| se repite.» Mapa de calor jugador × cuarto de hora (TRAMOS_15) con el m/min o
| el HSR/min de cada tramo en % de su primer tramo jugado, o de lo suyo en ese
| mismo tramo en la temporada (sus otros partidos de 45′ o más). Huecos en gris
| (menos de 5′ en el tramo), ◆ en el tramo en que entró o salió (jugó menos de
| 12′ de él). Sale del minuto a minuto del GPS de 10 Hz (porMinuto), el mismo que
| pinta «El pulso del partido», resumido por jugador en lib/condicional-partidos.ts.
| También la fila de un jugador (SusTramos) para su vista.
*/

import { useState } from "react";

import { deCampo, fmt, nombresCortos, type FilaIndice, type PartidoCondicional } from "@/lib/condicional";
import { TRAMOS_15, type JugadorResumen } from "@/lib/condicional-partidos";
import { quienSeCae, refJugador, serieJugador, CAIDA_PCT, MIN_REF_JUGADOR, MIN_TRAMO_CAIDA } from "@/lib/condicional-referencia";
import { Segmented } from "@/components/abp/ui";
import { MEJOR, PEOR } from "@/components/data/graficas";

const AZUL = "#4F8FE8";
/** Una caída de este tamaño o más se marca (criterio de partida del área, el de los jueces: «bajan un 10 % o más»). */
export const CAIDA = CAIDA_PCT;
/** Menos de esto jugado en un tramo: entró o salió en él. */
const PARCIAL = 12;

type Metrica = "mMin" | "hsrMin";
type Base = "primero" | "temporada";
const NOMBRE: Record<Metrica, string> = { mMin: "metros por minuto", hsrMin: "HSR por minuto (a más de 19,8 km/h)" };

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
  const js = rs.filter((j) => j.tramos.some(Boolean));
  if (js.length < 3) return <p className="text-sm text-white/55">Hacen falta 3 jugadores de campo con GPS fiable y minuto a minuto.</p>;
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
  return (
    <div className="space-y-3">
      <p className="text-[15px] font-semibold leading-snug text-white">
        {q.medidos.length ? (
          <>
            {q.texto[0].toUpperCase() + q.texto.slice(1)}
            {q.caen.length ? `: ${q.caen.map((x) => `${nc.get(x.nombre) ?? x.nombre} (${Math.round(x.pct)} %)`).join(", ")}` : ""}.
          </>
        ) : (
          <>Nadie jugó {MIN_TRAMO_CAIDA}′ o más del primer y del último cuarto de hora con GPS fiable.</>
        )}
        {q.medidos.length ? (
          <span className="block text-xs font-normal text-white/55">
            Base: los {q.medidos.length} de campo con {MIN_TRAMO_CAIDA}′ o más en los dos cuartos de hora (quien sale o entra con menos no se puede medir). La misma lista que el Post partido.
            {met === "hsrMin" ? ` En HSR por minuto, con la misma base: ${caenHsr.length ? `${caenHsr.length} de ${enteros.length} bajan un ${CAIDA} % o más (${caenHsr.map((x) => nc.get(x.j.nombre)).join(", ")})` : `nadie baja un ${CAIDA} % o más`}.` : ""}
          </span>
        ) : null}
      </p>
      {jIni != null && jFin != null ? (
        <p className="-mt-1 text-xs text-white/55">
          Balón en juego: {jIni} % del primer cuarto y {jFin} % del último{jFin < jIni - 10 ? " · hubo menos juego al final: parte de la bajada no es cansancio" : ""}.
          {caidaTras != null ? ` Tras su minuto más exigente, los 5 siguientes van un ${Math.abs(caidaTras)} % ${caidaTras < 0 ? "por debajo" : "por encima"} de su media del partido (${tras.length} con el partido entero).` : ""}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <Segmented ariaLabel="Qué cifra" value={met} onChange={setMet} options={[{ key: "mMin", label: "Metros/min" }, { key: "hsrMin", label: "HSR/min" }]} />
        <Segmented ariaLabel="Frente a qué" value={base} onChange={setBase} options={[{ key: "primero", label: "Frente a su primer tramo" }, { key: "temporada", label: "Frente a su temporada" }]} />
      </div>
      <div className="-mx-1 overflow-x-auto px-1">
        <table className="w-full min-w-[560px] border-separate border-spacing-[3px] text-sm">
          <thead>
            <tr className="text-[11px] text-white/45">
              <th className="sticky left-0 z-[1] bg-[#121820] pr-2 text-left font-medium uppercase tracking-[0.1em]">Jugador</th>
              {TRAMOS_15.map((t) => (
                <th key={t[3]} className="text-center font-medium tabular-nums">
                  {t[3]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="sticky left-0 z-[1] bg-[#121820] pr-2 text-xs font-semibold uppercase tracking-[0.08em] text-[#C8A96B]">Equipo</td>
              {equipo.map((v, i) => {
                const pc = v != null && eq0 ? (v / eq0) * 100 : null;
                return (
                  <td key={i} className="rounded-md px-1 py-1.5 text-center tabular-nums" style={{ background: pc != null && !conTemporada ? fondo(pc) : "rgb(var(--rmcf-ink-rgb) / .06)" }} title={`Equipo, ${TRAMOS_15[i][3]}: ${fmt(v, 1)} m/min${pc != null ? ` · ${Math.round(pc)} % del primer tramo` : ""}`}>
                    <b className="text-[13px] text-white">{conTemporada || pc == null ? fmt(v, met === "mMin" ? 0 : 1) : `${Math.round(pc)} %`}</b>
                    <span className="block text-[11px] text-white/50">{fmt(v, met === "mMin" ? 0 : 1)}</span>
                  </td>
                );
              })}
            </tr>
            {orden.map((j) => (
              <tr key={j.id}>
                <td className="sticky left-0 z-[1] bg-[#121820] pr-2">
                  <button type="button" onClick={() => abre(j.id)} className="text-left text-[13px] text-white/85 underline decoration-white/20 underline-offset-2 hover:decoration-[#C8A96B]" title={`Ver a ${j.nombre}`}>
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
                    <td key={i} className="rounded-md px-1 py-1.5 text-center tabular-nums" style={{ background: pc != null ? fondo(pc) : "rgb(var(--rmcf-ink-rgb) / .06)" }} title={`${j.nombre}, ${t[3]}: ${fmt(x[met], 1)} m/min en ${fmt(x.min, 1)}′${pc != null ? ` · ${Math.round(pc)} % ${conTemporada ? "de su media en ese tramo" : "de su primer tramo"}` : ""}${cambio ? " · entró o salió en este tramo" : ""}`}>
                      <b className="text-[13px] text-white">
                        {cambio ? <span className="mr-0.5 text-[#C8A96B]">◆</span> : null}
                        {pc != null ? `${Math.round(pc)} %` : "—"}
                      </b>
                      <span className="block text-[11px] text-white/50">{fmt(x[met], met === "mMin" ? 0 : 1)}</span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs leading-snug text-white/50">
        Cada casilla: {NOMBRE[met]} en ese cuarto de hora (abajo) y su % {conTemporada ? `de su media en ese mismo tramo en sus otros partidos de ${MIN_REF_JUGADOR}′ o más con GPS (sin dato, «—»)` : "de su primer tramo jugado (el equipo, de su primer cuarto)"}. <span style={{ color: PEOR }}>Naranja</span>, {CAIDA} % o más por debajo; <span style={{ color: MEJOR }}>verde</span>, {CAIDA} % o más por encima. Gris «·», menos de 5′ en el tramo. ◆, entró o salió en él (menos de {PARCIAL}′ jugados). El 30-45′+ y el 75-90′+ llevan el descuento. Más metros no es mejor: un tramo con menos balón en juego baja sin que haya cansancio. Cuartos de hora del minuto a minuto del GPS de 10 Hz.
      </p>
    </div>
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
  return (
    <div className="space-y-2">
      {dm != null ? (
        <p className="text-sm font-semibold text-white">
          Del {TRAMOS_15[iUlt][3]} frente a su primer tramo ({TRAMOS_15[iB][3]}): {signo(dm)} % de metros{dh != null ? ` y ${signo(dh)} % de HSR` : ""}
          {dm <= -CAIDA ? " · se cae" : ""}.
        </p>
      ) : null}
      {serie.length >= 2 ? (
        <p className="text-xs text-white/60">
          Baja un {CAIDA} % o más de metros por minuto en el último cuarto en {seCae.length} de sus {serie.length} partidos con {MIN_TRAMO_CAIDA}′ o más en el primer y en el último cuarto de hora
          {seCae.length ? ` (${seCae.map((x) => (x.fila.jornada ? `J${x.fila.jornada}` : x.fila.rival)).join(", ")})` : ""}
          {serie.length < 3 ? " · tendencia" : ""}.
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
                  <p className="text-[11px] font-semibold tabular-nums" style={{ color: pm == null ? undefined : pm <= -CAIDA ? PEOR : undefined }}>
                    {pm == null ? <span className="font-normal text-white/40">su base</span> : `${signo(pm)} %`}
                  </p>
                </>
              ) : (
                <p className="mt-1 text-xs text-white/30">—</p>
              )}
            </div>
          );
        })}
      </div>
      <p className="text-[11px] text-white/45">
        Barra dorada, metros por minuto; azul, HSR por minuto. El % es de metros frente a su primer tramo jugado; naranja, {CAIDA} % o más por debajo. Gris, menos de 5′ en el tramo. Sale del minuto a minuto del GPS de 10 Hz.
      </p>
    </div>
  );
}
