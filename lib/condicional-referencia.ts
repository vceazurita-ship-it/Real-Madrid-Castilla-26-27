/**
 * LA REFERENCIA ÚNICA DEL CONDICIONAL (16/12/2026).
 *
 * Los jueces: «el mismo ritmo sale +6 % en Equipo (media de 14), +5 % en Partidos
 * (media de 15 con este dentro) y +3 % en el Post (10 jornadas): un preparador que
 * enseñe dos pestañas pierde la credibilidad del dato».
 *
 * Desde hoy TODAS las pestañas comparan con lo mismo, y lo escriben igual:
 *   · Equipo: la media de los 3 ÚLTIMOS partidos con GPS ANTERIORES al abierto
 *     (como el panel de los preparadores, 29/12/2026: «es la media de los 3
 *     últimos»; antes era la media de todos los demás), cada partido pesa lo
 *     mismo. Con su n, su rango (mín-máx) y su banda normal (percentiles 25-75).
 *     Si antes del abierto hay menos de 3, los que haya (y es «tendencia»).
 *   · Jugador: la media de SUS 3 últimos partidos de 45′ o más con GPS fiable
 *     anteriores al abierto (las entradas de 15′ inflan el m/min y no son la
 *     referencia de un titular).
 *
 * Sale sólo del índice (fila.comparativa, lib/condicional-partidos.ts): nada de
 * bajarse los partidos enteros.
 */
import type { AccTemporada, FilaIndice } from "@/lib/condicional";
import type { JugadorResumen, ResumenComparativa } from "@/lib/condicional-partidos";

/** Un jugador entra en su propia referencia con 45′ o más en el partido. */
export const MIN_REF_JUGADOR = 45;
/** Con menos partidos que esto, la referencia es «tendencia». */
export const MIN_REF_PARTIDOS = 3;
/** Cuántos partidos anteriores entran en la referencia: los 3 últimos, como los preparadores. */
export const ULTIMOS_REF = 3;

type FilaC = FilaIndice & { comparativa?: ResumenComparativa };

export type Referencia = {
  /** Media de los otros partidos (cada uno pesa lo mismo). */
  media: number;
  n: number;
  min: number;
  max: number;
  p25: number;
  p75: number;
  /** Jornadas que entran (J5, J7…), para escribirlo si hace falta. */
  jornadas: (number | null)[];
  tendencia: boolean;
};

const cuantil = (xs: number[], q: number) => {
  const v = [...xs].sort((a, b) => a - b);
  if (!v.length) return NaN;
  const i = (v.length - 1) * q;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return v[lo] + (v[hi] - v[lo]) * (i - lo);
};

function referenciaDe(valores: { v: number | null | undefined; j: number | null }[]): Referencia | null {
  const ok = valores.filter((x): x is { v: number; j: number | null } => x.v != null && Number.isFinite(x.v));
  if (!ok.length) return null;
  const vs = ok.map((x) => x.v);
  return {
    media: vs.reduce((a, b) => a + b, 0) / vs.length,
    n: vs.length,
    min: Math.min(...vs),
    max: Math.max(...vs),
    p25: cuantil(vs, 0.25),
    p75: cuantil(vs, 0.75),
    jornadas: ok.map((x) => x.j),
    tendencia: vs.length < MIN_REF_PARTIDOS,
  };
}

/** Las filas del índice con resumen, sin el partido abierto. */
export const otrosConResumen = (todos: FilaIndice[], partido: string) => (todos as FilaC[]).filter((f) => f.partido !== partido && f.comparativa);

/** La fecha del partido abierto (para quedarse con los anteriores). */
const fechaDe = (todos: FilaIndice[], partido: string) => String(todos.find((f) => f.partido === partido)?.fecha ?? "9999");

/** Los ULTIMOS_REF partidos con resumen anteriores al abierto, del más reciente hacia atrás. */
export function ultimosAntes(todos: FilaIndice[], partido: string, n = ULTIMOS_REF): FilaC[] {
  const hasta = fechaDe(todos, partido);
  return otrosConResumen(todos, partido)
    .filter((f) => String(f.fecha) < hasta)
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))
    .slice(0, n);
}

/** La referencia del EQUIPO para una cifra del resumen: la media de sus 3 últimos partidos con GPS antes del abierto. */
export function refEquipo(todos: FilaIndice[], partido: string, val: (c: ResumenComparativa) => number | null | undefined): Referencia | null {
  return referenciaDe(ultimosAntes(todos, partido).map((f) => ({ v: val(f.comparativa!), j: f.jornada ?? null })));
}

const jornadasTexto = (r: Referencia) => {
  const js = r.jornadas.filter((j): j is number => j != null).sort((a, b) => a - b);
  return js.length ? ` (J${js.join(", J")})` : "";
};

/** Cómo se escribe la referencia del equipo, siempre igual. */
export const textoRefEquipo = (r: Referencia | null) =>
  r ? `frente a la media de ${r.n === 1 ? "su último partido" : `sus ${r.n} últimos partidos`} con GPS${jornadasTexto(r)}${r.tendencia ? " (tendencia)" : ""}` : "";

/** % de diferencia frente a la referencia (null si no hay). */
export const difPct = (v: number | null | undefined, r: Referencia | null) => (v == null || !r || !r.media ? null : ((v - r.media) / Math.abs(r.media)) * 100);

/** Un jugador en cada partido del índice (incluido el abierto), en orden de fecha. */
export function serieJugador(todos: FilaIndice[], id: string): { fila: FilaIndice; j: JugadorResumen }[] {
  return (todos as FilaC[])
    .filter((f) => f.comparativa?.jugadores?.some((x) => x.id === id))
    .map((f) => ({ fila: f as FilaIndice, j: f.comparativa!.jugadores!.find((x) => x.id === id)! }))
    .sort((a, b) => String(a.fila.fecha).localeCompare(String(b.fila.fecha)));
}

/** La referencia de un JUGADOR para una cifra: sus 3 últimos partidos de 45′ o más antes del abierto. */
export function refJugador(todos: FilaIndice[], partido: string, id: string, val: (j: JugadorResumen) => number | null | undefined, minimo = MIN_REF_JUGADOR): Referencia | null {
  const hasta = fechaDe(todos, partido);
  return referenciaDe(
    serieJugador(todos, id)
      .filter((x) => x.fila.partido !== partido && String(x.fila.fecha) < hasta && x.j.min >= minimo)
      .slice(-ULTIMOS_REF)
      .map((x) => ({ v: val(x.j), j: x.fila.jornada ?? null })),
  );
}

/** Su máximo de la temporada (todos sus partidos, también el abierto) y en qué jornada. */
export function maxJugador(todos: FilaIndice[], id: string, val: (j: JugadorResumen) => number | null | undefined): { v: number; jornada: number | null; partido: string } | null {
  let mejor: { v: number; jornada: number | null; partido: string } | null = null;
  for (const x of serieJugador(todos, id)) {
    const v = val(x.j);
    if (v != null && (!mejor || v > mejor.v)) mejor = { v, jornada: x.fila.jornada ?? null, partido: x.fila.partido };
  }
  return mejor;
}

export const textoRefJugador = (r: Referencia | null) =>
  r ? `frente a ${r.n === 1 ? "su último partido" : `sus ${r.n} últimos partidos`} de ${MIN_REF_JUGADOR}′ o más${jornadasTexto(r)}${r.tendencia ? " (tendencia)" : ""}` : "";

/*
| EL SEMÁFORO DEL LUNES (16/12/2026, jueces: «quién llega justo o sobrado y qué
| hace en MD+1 y MD+2»). Criterio de partida del área, a la vista en la pantalla y
| ajustable aquí: la carga del partido (metros y HSR totales) frente a SU media de
| partidos de 45′ o más.
|   · Jugó menos de 45′            → compensatorio en MD+1 (le falta carga).
|   · Metros u HSR > 120 % de lo suyo → sobrecargado: MD+1 recuperación, MD+2 sin alta intensidad.
|   · Metros y HSR entre 80 y 120 %   → en su nivel: MD+1 recuperación, MD+2 normal.
|   · Metros u HSR < 80 % (jugó 45′+) → le faltó: MD+1 recuperación, MD+2 con alta intensidad.
| Sin referencia propia (menos de 1 partido de 45′), sólo por minutos.
*/
export const SEMAFORO = { alto: 120, bajo: 80 } as const;
export type Estado = "compensa" | "sobre" | "nivel" | "falta" | "sinRef";
export type Decision = { estado: Estado; pctM: number | null; pctHsr: number | null; md1: string; md2: string; ref: Referencia | null };

export function decisionLunes(todos: FilaIndice[], partido: string, j: JugadorResumen): Decision {
  const refM = refJugador(todos, partido, j.id, (x) => x.m);
  const refH = refJugador(todos, partido, j.id, (x) => x.hsr);
  const pctM = refM?.media ? (j.m / refM.media) * 100 : null;
  const pctHsr = refH?.media ? (j.hsr / refH.media) * 100 : null;
  if (j.min < MIN_REF_JUGADOR) return { estado: "compensa", pctM, pctHsr, md1: "Compensatorio", md2: "Normal", ref: refM };
  if (pctM == null || pctHsr == null) return { estado: "sinRef", pctM, pctHsr, md1: "Recuperación", md2: "Normal (sin referencia propia)", ref: refM };
  if (pctM > SEMAFORO.alto || pctHsr > SEMAFORO.alto) return { estado: "sobre", pctM, pctHsr, md1: "Recuperación", md2: "Sin alta intensidad", ref: refM };
  if (pctM < SEMAFORO.bajo || pctHsr < SEMAFORO.bajo) return { estado: "falta", pctM, pctHsr, md1: "Recuperación", md2: "Con alta intensidad", ref: refM };
  return { estado: "nivel", pctM, pctHsr, md1: "Recuperación", md2: "Normal", ref: refM };
}

export const TEXTO_ESTADO: Record<Estado, string> = {
  compensa: "Le falta partido",
  sobre: "Por encima de lo suyo",
  nivel: "En su nivel",
  falta: "Por debajo de lo suyo",
  sinRef: "Sin referencia propia",
};

/*
| LO QUE LE FALTA A QUIEN JUGÓ MENOS DE 45′ (16/12/2026, jueces: «dar también los
| sprints y las aceleraciones + frenadas que les faltan»; «quitar o avisar a quien
| juega menos de 15′»). Frente a la mediana de los de SU línea que jugaron el
| partido entero (MIN_ENTERO′ o más) en ESTE partido; si no hay ninguno de su
| línea, la de todos los de partido entero (y se dice). Con menos de
| MIN_COMPENSA_AVISO minutos, la cifra es orientativa: le falta casi todo el partido.
| Criterio de partida del área, ajustable aquí. Lo usan la Plantilla del lunes,
| la vista Jugador y «Qué miro el lunes» (una sola cuenta).
*/
export const MIN_ENTERO = 85;
export const MIN_COMPENSA_AVISO = 15;
export type Falta = { hsr: number; sprints: number; accDec: number; ref: { hsr: number; sprints: number; accDec: number }; n: number; deSuLinea: boolean; orientativa: boolean };
export function faltaCompensa(js: JugadorResumen[], j: JugadorResumen): Falta | null {
  if (j.min >= MIN_REF_JUGADOR) return null;
  const enteros = js.filter((x) => x.min >= MIN_ENTERO);
  const suyos = enteros.filter((x) => x.puesto && x.puesto === j.puesto);
  const base = suyos.length ? suyos : enteros;
  if (!base.length) return null;
  const med = (f: (x: JugadorResumen) => number) => cuantil(base.map(f), 0.5);
  const ref = { hsr: med((x) => x.hsr), sprints: med((x) => x.sprints), accDec: med((x) => x.accDec) };
  return {
    hsr: Math.max(0, ref.hsr - j.hsr),
    sprints: Math.max(0, Math.round(ref.sprints - j.sprints)),
    accDec: Math.max(0, Math.round(ref.accDec - j.accDec)),
    ref,
    n: base.length,
    deSuLinea: suyos.length > 0,
    orientativa: j.min < MIN_COMPENSA_AVISO,
  };
}

/*
| LA REFERENCIA DE SU PUESTO EN LA TEMPORADA (16/12/2026, jueces: «“su línea” es la
| mediana de 3 defensas de este partido: calcularla con todas las apariciones de
| 45′ o más de ese puesto en los 15 partidos y dar su percentil»). Las apariciones
| de 45′ o más de los de ese puesto en los OTROS partidos con GPS (el abierto no
| entra, como en refEquipo).
*/
export type RefPuesto = Referencia & { mediana: number; valores: number[] };
export function refPuesto(todos: FilaIndice[], partido: string, puesto: string | null | undefined, val: (j: JugadorResumen) => number | null | undefined, minimo = MIN_REF_JUGADOR): RefPuesto | null {
  if (!puesto) return null;
  const xs: { v: number | null | undefined; j: number | null }[] = [];
  for (const f of otrosConResumen(todos, partido)) for (const j of f.comparativa!.jugadores ?? []) if (j.puesto === puesto && j.min >= minimo) xs.push({ v: val(j), j: f.jornada ?? null });
  const r = referenciaDe(xs);
  if (!r) return null;
  const valores = xs.map((x) => x.v).filter((v): v is number => v != null && Number.isFinite(v));
  return { ...r, tendencia: valores.length < 10, mediana: cuantil(valores, 0.5), valores };
}
/** Su percentil (0-100) entre unos valores: los que quedan por debajo, y la mitad de los empates. */
export function percentilDe(valores: number[], v: number) {
  if (!valores.length) return null;
  const debajo = valores.filter((x) => x < v).length;
  const iguales = valores.filter((x) => x === v).length;
  return Math.round(((debajo + iguales / 2) / valores.length) * 100);
}
export const textoRefPuesto = (r: RefPuesto | null, linea: string) => (r ? `frente a ${r.n} ${r.n === 1 ? "aparición" : "apariciones"} de ${MIN_REF_JUGADOR}′ o más de los ${linea} en los otros partidos con GPS${r.tendencia ? " (tendencia)" : ""}` : "");

/*
| QUIÉN SE CAE (16/12/2026, jueces: «Equipo dice 8 de 8 y el Post 6 de 9»).
| UNA sola lista para todas las pestañas: los jugadores de campo con al menos
| MIN_TRAMO_CAIDA minutos en el primer cuarto de hora (0-15′) Y en el último
| (75-90′+), y cuánto cambia su ritmo (m/min) del primero al último. Se cae quien
| baja CAIDA_PCT % o más. Quien sale o entra con menos de esos minutos en uno de los
| dos cuartos no cuenta (no se le puede medir la caída).
*/
export const MIN_TRAMO_CAIDA = 10;
export const CAIDA_PCT = 10;
/*
| LA BASE, DICHA COMO ES (16/12/2026, 3.ª vuelta, fútbol: «Ciria (86′, 84 %) y Martín
| (86′, 82 %) caen más de un 10 % y no cuentan»). El GPS les da 7,8′ del 75-90′+ (no
| 11′: el descuento cuenta minutos con señal), por debajo de MIN_TRAMO_CAIDA. Bajar el
| umbral a su medida sería hacerlo a la carta: se queda en 10′ y se dice la base real.
|   · `base`: «que jugaron el partido entero» si todos los medidos tienen MIN_ENTERO′
|     o más; si no, «con 10′+ en el primer y el último cuarto».
|   · `fuera`: los que estuvieron en los dos cuartos pero con menos de 10′ en uno
|     (salieron o entraron en él), con su % para la tabla (◆, «no cuenta»).
| `texto` y `medidos` siguen con el mismo nombre (los usan Post y Partidos).
*/
export type Caida = { id: string; nombre: string; min: number; primero: number; ultimo: number; pct: number; seCae: boolean };
export function quienSeCae(jugadores: JugadorResumen[]): { medidos: Caida[]; caen: Caida[]; fuera: Caida[]; base: string; texto: string } {
  const medidos: Caida[] = [];
  const fuera: Caida[] = [];
  for (const j of jugadores) {
    const a = j.tramos?.[0];
    const b = j.tramos?.[5];
    if (!a || !b || !a.mMin) continue;
    const pct = ((b.mMin - a.mMin) / a.mMin) * 100;
    const c = { id: j.id, nombre: j.nombre, min: j.min, primero: a.mMin, ultimo: b.mMin, pct, seCae: pct <= -CAIDA_PCT };
    if (a.min < MIN_TRAMO_CAIDA || b.min < MIN_TRAMO_CAIDA) fuera.push({ ...c, seCae: false });
    else medidos.push(c);
  }
  medidos.sort((x, y) => x.pct - y.pct);
  fuera.sort((x, y) => x.pct - y.pct);
  const caen = medidos.filter((x) => x.seCae);
  const base = medidos.length && medidos.every((x) => x.min >= MIN_ENTERO) ? "que jugaron el partido entero" : `con ${MIN_TRAMO_CAIDA}′ o más en el primer y el último cuarto`;
  const texto = medidos.length ? `${caen.length} de los ${medidos.length} ${base} bajan un ${CAIDA_PCT} % o más de metros por minuto del primer cuarto de hora (0-15′) al último (75-90′+)` : "";
  return { medidos, caen, fuera, base, texto };
}

/*
| EL COMPENSATORIO CON UNA BASE DE VERDAD (16/12/2026, 2.ª vuelta, jueces: «“mediana
| de 1 delanteros con 85′ o más” no es una base»). Lo que le falta a quien jugó
| menos de 45′ frente a la mediana de su línea con el partido entero:
|   · con 3 o más de su línea con MIN_ENTERO′ o más en ESTE partido, la de hoy;
|   · si no, la de su línea en la temporada: sus apariciones de MIN_ENTERO′ o más
|     en los OTROS partidos con GPS (refPuesto, n dicho);
|   · sin eso, la de todos los de campo con el partido entero hoy (y se dice).
| Con n < MIN_COMPENSA_N, «tendencia»: el texto va atenuado y sin orden firme.
*/
export const MIN_COMPENSA_LINEA = 3;
export const MIN_COMPENSA_N = 4;
export type FaltaRef = Falta & { origen: "partido" | "temporada" | "equipo"; tendencia: boolean };
export function faltaCompensaRef(todos: FilaIndice[], partido: string, js: JugadorResumen[], j: JugadorResumen): FaltaRef | null {
  if (j.min >= MIN_REF_JUGADOR) return null;
  const enteros = js.filter((x) => x.min >= MIN_ENTERO);
  const suyos = enteros.filter((x) => x.puesto && x.puesto === j.puesto);
  const hecho = (ref: Falta["ref"], n: number, origen: FaltaRef["origen"]): FaltaRef => ({
    hsr: Math.max(0, ref.hsr - j.hsr),
    sprints: Math.max(0, Math.round(ref.sprints - j.sprints)),
    accDec: Math.max(0, Math.round(ref.accDec - j.accDec)),
    ref,
    n,
    deSuLinea: origen !== "equipo",
    orientativa: j.min < MIN_COMPENSA_AVISO,
    origen,
    tendencia: n < MIN_COMPENSA_N,
  });
  const med = (base: JugadorResumen[], f: (x: JugadorResumen) => number) => cuantil(base.map(f), 0.5);
  if (suyos.length >= MIN_COMPENSA_LINEA) return hecho({ hsr: med(suyos, (x) => x.hsr), sprints: med(suyos, (x) => x.sprints), accDec: med(suyos, (x) => x.accDec) }, suyos.length, "partido");
  const tH = refPuesto(todos, partido, j.puesto, (x) => x.hsr, MIN_ENTERO);
  const tS = refPuesto(todos, partido, j.puesto, (x) => x.sprints, MIN_ENTERO);
  const tA = refPuesto(todos, partido, j.puesto, (x) => x.accDec, MIN_ENTERO);
  if (tH && tS && tA) return hecho({ hsr: tH.mediana, sprints: tS.mediana, accDec: tA.mediana }, tH.n, "temporada");
  if (suyos.length) return hecho({ hsr: med(suyos, (x) => x.hsr), sprints: med(suyos, (x) => x.sprints), accDec: med(suyos, (x) => x.accDec) }, suyos.length, "partido");
  if (enteros.length) return hecho({ hsr: med(enteros, (x) => x.hsr), sprints: med(enteros, (x) => x.sprints), accDec: med(enteros, (x) => x.accDec) }, enteros.length, "equipo");
  return null;
}

/*
| LA CARGA RECIENTE (16/12/2026, 2.ª vuelta, análisis: «7 de 7 “por encima de lo suyo”:
| el semáforo no prioriza»). Sus 3 últimos partidos con GPS fiable hasta el abierto
| (incluido) frente a 3 veces su media (sus otros partidos de 45′ o más). Una sola
| cuenta: la usan la Plantilla del lunes (orden dentro de cada grupo y la cifra de
| la fila) y «Su temporada» en la vista Jugador. Sólo partidos.
*/
export type CargaReciente = { partidos: { jornada: number | null; rival: string; min: number }[]; min: number; hsr: number; sprints: number; pctHsr: number; pctSprints: number | null; refHsr: Referencia; refSprints: Referencia | null; refMin: Referencia | null };
export function cargaReciente(todos: FilaIndice[], partido: string, j: JugadorResumen): CargaReciente | null {
  const serie = serieJugador(todos, j.id);
  const fila = todos.find((f) => f.partido === partido);
  if (!serie.some((x) => x.fila.partido === partido) && fila) {
    serie.push({ fila, j });
    serie.sort((a, b) => String(a.fila.fecha).localeCompare(String(b.fila.fecha)));
  }
  const fecha = String(fila?.fecha ?? "");
  const ult3 = serie.filter((x) => String(x.fila.fecha) <= fecha).slice(-3);
  const refHsr = refJugador(todos, partido, j.id, (x) => x.hsr);
  if (ult3.length < 3 || !refHsr?.media) return null;
  const refSprints = refJugador(todos, partido, j.id, (x) => x.sprints);
  const refMin = refJugador(todos, partido, j.id, (x) => x.min);
  const hsr = ult3.reduce((a, x) => a + x.j.hsr, 0);
  const sprints = ult3.reduce((a, x) => a + x.j.sprints, 0);
  return {
    partidos: ult3.map((x) => ({ jornada: x.fila.jornada ?? null, rival: x.fila.rival, min: x.j.min })),
    min: ult3.reduce((a, x) => a + x.j.min, 0),
    hsr,
    sprints,
    pctHsr: (hsr / (3 * refHsr.media)) * 100,
    pctSprints: refSprints?.media ? (sprints / (3 * refSprints.media)) * 100 : null,
    refHsr,
    refSprints,
    refMin,
  };
}

/*
| SUS ACCIONES FRENTE A SU LÍNEA EN LA TEMPORADA (16/12/2026, 2.ª vuelta, fútbol:
| «“Qué entrenamos” cuando quede por debajo de la mediana de su línea en presión
| tras pérdida, repliegues, rupturas o llegadas, por 90′ y con n»). Las acciones
| por jugador del índice (resumen.jugadores[id].acc) de los de su puesto con 45′ o
| más en los OTROS partidos con GPS; el puesto, del resumen comparativo. Lo suyo de
| hoy, de la fila del índice del partido abierto (la misma cuenta).
*/
export function refPuestoAcc(todos: FilaIndice[], partido: string, puesto: string | null | undefined, val: (a: AccTemporada, min: number) => number | null, minimo = MIN_REF_JUGADOR): RefPuesto | null {
  if (!puesto) return null;
  const xs: { v: number | null; j: number | null }[] = [];
  for (const f of otrosConResumen(todos, partido))
    for (const j of f.comparativa!.jugadores ?? []) {
      const r = f.resumen?.jugadores?.[j.id];
      if (j.puesto === puesto && j.min >= minimo && r?.acc && r.min) xs.push({ v: val(r.acc, r.min), j: f.jornada ?? null });
    }
  const r = referenciaDe(xs);
  if (!r) return null;
  const valores = xs.map((x) => x.v).filter((v): v is number => v != null && Number.isFinite(v));
  return { ...r, tendencia: valores.length < 10, mediana: cuantil(valores, 0.5), valores };
}
/** Sus acciones de hoy, de la fila del índice del partido abierto. */
export const accHoy = (todos: FilaIndice[], partido: string, id: string) => {
  const r = todos.find((f) => f.partido === partido)?.resumen?.jugadores?.[id];
  return r?.acc && r.min ? { acc: r.acc, min: r.min } : null;
};
