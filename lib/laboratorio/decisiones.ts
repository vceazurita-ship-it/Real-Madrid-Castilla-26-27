/**
 * DECISIONES CON BALÓN (30/12/2026, idea de X: el hilo de @carzo4 «¿Un pase
 * acertado es siempre una buena decisión?»; sección sólo para el administrador).
 *
 * César Arzo separa tres cosas: la CALIDAD DE LA DECISIÓN, la de la EJECUCIÓN y
 * el RESULTADO; y mira el tiempo disponible y las ventanas de pase. Él trabaja
 * con tracking (distancia y velocidad del rival, orientación). Nosotros no lo
 * tenemos: esto es la versión honesta con el evento a evento de Opta.
 *
 * Cada pase en juego del Castilla (sin saques) se lee así:
 * - ZONA: el campo en 6 × 3 (largo × ancho), hacia la portería de quien pasa.
 * - DECISIÓN: lo que suele valer ELEGIR ese pase. Valor esperado de ir de su
 *   zona de origen a su zona de destino = media del xPV de Opta de TODOS los
 *   pases de esa pareja de zonas (los buenos y los fallados, de los dos equipos
 *   en los partidos leídos), contra la media de todos los pases que salen de esa
 *   zona. Positivo = eligió una opción que desde ahí vale más que la habitual.
 *   Parejas con poca muestra se encogen hacia la media de su zona (n / (n + 12)).
 * - EJECUCIÓN: salió (1) o no (0) contra lo que suele salir ese pase (el % de
 *   acierto de la pareja de zonas). Completar uno difícil suma; fallar uno fácil resta.
 * - RESULTADO: el xPV real de la acción, lo que pasó de verdad.
 * - TIEMPO CON BALÓN: segundos desde que lo recibió (el pase que le llega, o
 *   su propia recuperación) hasta que pasa; sin ese dato, no cuenta en tiempos.
 * - PRESIONADO: una acción defensiva del rival (entrada, duelo, falta,
 *   intercepción, pase bloqueado) a menos de 15 m del sitio del pase en los 4 s
 *   anteriores.
 * - «ACERTADO PERO CONSERVADOR»: pase completado, sin presión y con 2 s o más,
 *   cuya decisión vale claramente menos que lo habitual desde esa zona (por
 *   debajo de −UMBRAL_CONSERVADOR). Es la cifra del hilo: el 95 % de acierto
 *   que esconde progresiones desaprovechadas.
 *
 * - «TRASLADA EL PROBLEMA» (30/12/2026, cola de ideas de X): pase acertado
 *   cuyo receptor la pierde, la despeja o falla su siguiente pase en 5 s o
 *   menos (o el rival recupera antes de que la toque). Se compara con lo
 *   habitual en la misma pareja de zonas: es un indicio, no una culpa.
 *
 * LO QUE NO SABE (dicho en la pantalla): no ve dónde estaban los compañeros ni
 * los rivales, así que «la habitual» es lo que suele dar esa zona, no la mejor
 * opción que había de verdad en esa jugada.
 */
import type { Lado, Partido } from "@/lib/sala/modelo";

export const COLS = 6;
export const FILAS = 3;
const ENCOGE = 12;
export const UMBRAL_CONSERVADOR = 0.004;
export const MIN_PASES_JUGADOR = 80;
const PRESION_S = 4;
const PRESION_M = 15;
const TRASLADA_S = 5;
/** Lo que hace el receptor que cuenta como perderla. */
const PIERDE = new Set(["Dispossessed", "Clearance", "Error", "BallTouch"]);
const RECUPERA = new Set(["BallRecovery", "Interception"]);
const DEFENSIVAS = new Set(["Tackle", "Challenge", "Foul", "Interception", "BlockedPass", "BallRecovery"]);

export const zonaDe = (x: number, y: number) => Math.min(COLS - 1, Math.max(0, Math.floor(x / (100 / COLS)))) * FILAS + Math.min(FILAS - 1, Math.max(0, Math.floor(y / (100 / FILAS))));

/** Un pase listo para el modelo (pocos bytes: se guarda por partido en el aparato). */
export type PaseD = {
  /** Del Castilla (true) o del rival. */
  n: boolean;
  j: string;
  /** Minuto del reloj y parte. */
  m: number;
  p: number;
  /** `gameClock` de Opta en segundos (la clave del corte de vídeo `partido|parte|segundo`). */
  s?: number;
  x: number;
  y: number;
  fx: number;
  fy: number;
  ok: boolean;
  v: number;
  /** Segundos con balón (null si no se sabe). */
  t: number | null;
  pr: boolean;
  /** Receptor (pase acertado) y si el receptor la pierde en ≤ 5 s («traslada el problema»). */
  r?: string;
  tr?: boolean;
  /**
   * Minutos que llevaba jugados ÉL al dar el pase (tiempo de juego continuo,
   * 02/01/2027, idea «¿decide peor o ejecuta peor al cansarse?»): desde su
   * entrada si es suplente (la marca de cambio de Opta) o desde el 0 si es
   * titular. `me` = 1 si no hay ni titularidad ni cambio y se usa el minuto del partido.
   */
  mj?: number;
  me?: 1;
};

export type PartidoD = { id: string; fecha: string; rival: string; jugadores: Record<string, { nombre: string; dorsal: string }>; pases: PaseD[] };

const metros = (ax: number, ay: number, bx: number, by: number) => Math.hypot((ax - bx) * 1.05, (ay - by) * 0.68);

/** Los pases en juego de un partido (de los dos equipos: los del rival sólo alimentan los valores de cada zona). */
export function pasesDe(p: Partido, nuestro: Lado): PaseD[] {
  const ev = p.eventos;
  const out: PaseD[] = [];
  /* Cuándo empezó a jugar cada uno: titular = 0; suplente = su marca de cambio. */
  const entra = new Map<string, number>();
  for (const [id, j] of p.jugadores) if (j.titular) entra.set(id, 0);
  for (const mc of p.marcas) if (mc.tipo === "cambio" && mc.entra && !entra.has(mc.entra)) entra.set(mc.entra, mc.min);
  /* Cuándo recibió cada jugador por última vez (tiempo de juego, min). */
  const recibe = new Map<string, number>();
  for (let i = 0; i < ev.length; i++) {
    const e = ev[i];
    if (e.tipo === "Pass" && !e.saque && e.fx != null && e.fy != null && e.jugador) {
      const ini = recibe.get(`${e.parte}|${e.jugador}`);
      let t: number | null = ini != null ? (e.min - ini) * 60 : null;
      if (t != null && (t < 0 || t > 20)) t = null;
      let pr = false;
      for (let k = i - 1; k >= 0; k--) {
        const d = ev[k];
        if ((e.min - d.min) * 60 > PRESION_S || d.parte !== e.parte) break;
        if (d.lado !== e.lado && DEFENSIVAS.has(d.tipo) && metros(100 - d.x, 100 - d.y, e.x, e.y) <= PRESION_M) {
          pr = true;
          break;
        }
      }
      /* ¿Traslada el problema? Lo primero que pasa con el receptor en los 5 s siguientes. */
      let tr: boolean | undefined;
      if (e.ok && e.receptor) {
        tr = false;
        for (let k = i + 1; k < ev.length; k++) {
          const d = ev[k];
          if (d.parte !== e.parte || (d.min - e.min) * 60 > TRASLADA_S) break;
          if (d.lado !== e.lado && RECUPERA.has(d.tipo)) {
            tr = true;
            break;
          }
          if (d.jugador !== e.receptor) continue;
          tr = (d.tipo === "Pass" && !d.ok) || (PIERDE.has(d.tipo) && (d.tipo !== "BallTouch" || !d.ok)) || (d.tipo === "TakeOn" && !d.ok);
          break;
        }
      }
      out.push({ n: e.lado === nuestro, j: e.jugador, m: Math.round(e.reloj * 10) / 10, p: e.parte, s: Math.round(e.reloj * 60), x: e.x, y: e.y, fx: e.fx, fy: e.fy, ok: e.ok, v: e.xPV ?? 0, t: t == null ? null : Math.round(t * 10) / 10, pr, ...(e.ok && e.receptor ? { r: e.receptor, tr } : {}), ...minutoJugado(entra.get(e.jugador), e.min) });
    }
    /* Quién tiene el balón ahora: el receptor de un pase bueno, o quien recupera. */
    if (e.tipo === "Pass" && e.ok && e.receptor) recibe.set(`${e.parte}|${e.receptor}`, e.min);
    else if ((e.tipo === "BallRecovery" || e.tipo === "Interception") && e.jugador) recibe.set(`${e.parte}|${e.jugador}`, e.min);
  }
  return out;
}

const minutoJugado = (desde: number | undefined, min: number): { mj: number; me?: 1 } =>
  desde == null ? { mj: Math.round(min * 10) / 10, me: 1 } : { mj: Math.round(Math.max(0, min - desde) * 10) / 10 };

export function partidoD(p: Partido, nuestro: Lado, rival: string): PartidoD {
  const jugadores: PartidoD["jugadores"] = {};
  for (const [id, j] of p.jugadores) if (j.lado === nuestro) jugadores[id] = { nombre: j.corto || j.nombre, dorsal: j.dorsal };
  return { id: p.id, fecha: p.fecha, rival, jugadores, pases: pasesDe(p, nuestro) };
}

/* ------------------------------------------------------------------ */
/*  EL MODELO                                                          */
/* ------------------------------------------------------------------ */

type Acum = { n: number; v: number; ok: number; /** acertados con receptor y cuántos trasladan el problema */ nr: number; tr: number; /** xPV sumado de los acertados */ vok: number };
type Suma = { n: number; v: number };
/** `entra`: pases acertados que llegan a cada zona (xPV); `pierde`: pases fallados que salen de cada zona (xPV). */
export type Modelo = { zona: Acum[]; pareja: Map<number, Acum>; entra: Suma[]; pierde: Suma[] };

export function modeloDe(partidos: PartidoD[]): Modelo {
  const zona: Acum[] = Array.from({ length: COLS * FILAS }, () => ({ n: 0, v: 0, ok: 0, nr: 0, tr: 0, vok: 0 }));
  const pareja = new Map<number, Acum>();
  const entra: Suma[] = Array.from({ length: COLS * FILAS }, () => ({ n: 0, v: 0 }));
  const pierde: Suma[] = Array.from({ length: COLS * FILAS }, () => ({ n: 0, v: 0 }));
  for (const pd of partidos)
    for (const s of pd.pases) {
      const o = zonaDe(s.x, s.y), d = zonaDe(s.fx, s.fy);
      const z = zona[o];
      z.n++;
      z.v += s.v;
      z.ok += s.ok ? 1 : 0;
      const k = o * 100 + d;
      const a = pareja.get(k) ?? { n: 0, v: 0, ok: 0, nr: 0, tr: 0, vok: 0 };
      a.n++;
      a.v += s.v;
      a.ok += s.ok ? 1 : 0;
      if (s.ok) {
        a.vok += s.v;
        z.vok += s.v;
        entra[d].n++;
        entra[d].v += s.v;
      } else {
        pierde[o].n++;
        pierde[o].v += s.v;
      }
      if (s.tr != null) {
        z.nr++;
        a.nr++;
        if (s.tr) {
          z.tr++;
          a.tr++;
        }
      }
      pareja.set(k, a);
    }
  return { zona, pareja, entra, pierde };
}

export type Lectura = {
  decision: number;
  ejecucion: number;
  resultado: number;
  dificultad: number;
  conservador: boolean;
  progresivo: boolean;
  /** Acertado y el receptor la pierde en ≤ 5 s; y lo habitual en esa pareja de zonas (0-1). */
  traslada: boolean;
  trHabitual: number;
};

/** Lo que suele salir (pOk) y valer (ev, xPV) un pase de (x, y) a (fx, fy) en Opta 0-100: las líneas del vídeo. */
export function opcion(m: Modelo, x: number, y: number, fx: number, fy: number): { pOk: number; ev: number } {
  const o = zonaDe(x, y), d = zonaDe(fx, fy);
  const z = m.zona[o];
  const a = m.pareja.get(o * 100 + d) ?? { n: 0, v: 0, ok: 0, nr: 0, tr: 0, vok: 0 };
  const w = a.n / (a.n + ENCOGE);
  const mediaZona = z.n ? z.v / z.n : 0;
  return { pOk: w * (a.n ? a.ok / a.n : 0) + (1 - w) * (z.n ? z.ok / z.n : 0.8), ev: w * (a.n ? a.v / a.n : 0) + (1 - w) * mediaZona };
}

/** Lo que se ve en la imagen para una opción de pase (metros). */
export type Vista = { /** rival más cerca de la línea de pase (perpendicular, entre los dos) */ linea: number | null; /** rival más cerca del compañero */ marca: number | null; /** largo del pase */ largo: number };

/**
 * Una opción de pase leída del vídeo (30/12/2026, «mejora más decisiones»).
 * El acierto parte del habitual de esa pareja de zonas y se corrige con lo que
 * se ve: rival en la línea de pase, compañero marcado y largo del pase
 * (estimación; los pesos son de criterio, no ajustados con datos de posición).
 * El valor es lo que suele ganarse al completar ese pase menos lo que cuesta
 * perderlo desde esa zona: pOk · xPV(acertado o→d) + (1 − pOk) · xPV(fallado desde o).
 */
export function opcionVista(m: Modelo, x: number, y: number, fx: number, fy: number, v: Vista): { pOk: number; ev: number; pZona: number } {
  const o = zonaDe(x, y), d = zonaDe(fx, fy);
  const base = opcion(m, x, y, fx, fy).pOk;
  const lim = (p: number) => Math.min(0.985, Math.max(0.02, p));
  const logit = (p: number) => Math.log(lim(p) / (1 - lim(p)));
  const linea = Math.min(v.linea ?? 6, 6), marca = Math.min(v.marca ?? 6, 6);
  const ajuste = 0.5 * (linea - 2.5) + 0.35 * (marca - 2.5) - 0.035 * (v.largo - 15);
  const pOk = 1 / (1 + Math.exp(-(logit(base) + ajuste)));
  const a = m.pareja.get(o * 100 + d);
  const e = m.entra[d];
  const vEntra = e.n ? e.v / e.n : 0;
  const wOk = a?.ok ? a.ok / (a.ok + ENCOGE) : 0;
  const vOk = wOk * (a && a.ok ? a.vok / a.ok : 0) + (1 - wOk) * vEntra;
  const p = m.pierde[o];
  const vMal = p.n ? p.v / p.n : -0.01;
  return { pOk, ev: pOk * vOk + (1 - pOk) * vMal, pZona: base };
}

export function lee(m: Modelo, s: PaseD): Lectura {
  const o = zonaDe(s.x, s.y), d = zonaDe(s.fx, s.fy);
  const z = m.zona[o];
  const mediaZona = z.n ? z.v / z.n : 0;
  const okZona = z.n ? z.ok / z.n : 0.8;
  const a = m.pareja.get(o * 100 + d) ?? { n: 0, v: 0, ok: 0, nr: 0, tr: 0, vok: 0 };
  const w = a.n / (a.n + ENCOGE);
  const ev = w * (a.n ? a.v / a.n : 0) + (1 - w) * mediaZona;
  const pOk = w * (a.n ? a.ok / a.n : 0) + (1 - w) * okZona;
  const decision = ev - mediaZona;
  const conservador = s.ok && !s.pr && (s.t ?? 0) >= 2 && decision < -UMBRAL_CONSERVADOR;
  const wr = a.nr / (a.nr + ENCOGE);
  const trHabitual = wr * (a.nr ? a.tr / a.nr : 0) + (1 - wr) * (z.nr ? z.tr / z.nr : 0);
  return { decision, ejecucion: (s.ok ? 1 : 0) - pOk, resultado: s.v, dificultad: 1 - pOk, conservador, progresivo: s.fx - s.x >= 10, traslada: Boolean(s.ok && s.tr), trHabitual };
}

/* ------------------------------------------------------------------ */
/*  POR JUGADOR Y POR TIEMPO                                           */
/* ------------------------------------------------------------------ */

export type FilaJugador = {
  id: string;
  nombre: string;
  dorsal: string;
  pases: number;
  acierto: number;
  /** Medias por pase (xPV). */
  decision: number;
  ejecucion: number;
  resultado: number;
  /** Pases acertados pero conservadores / pases acertados sin presión con 2 s o más. */
  conservadores: number;
  base: number;
  presionados: number;
  tiempoMedio: number | null;
  /** Pases acertados con receptor, cuántos trasladan el problema y cuántos «tocarían» con lo habitual de sus parejas de zonas. */
  conReceptor: number;
  trasladan: number;
  trasladanHabitual: number;
};

export type PaseLeido = PaseD & Lectura & { partido: string; fecha: string; rival: string };

export function leePartidos(partidos: PartidoD[], m: Modelo): PaseLeido[] {
  const out: PaseLeido[] = [];
  for (const pd of partidos) for (const s of pd.pases) if (s.n) out.push({ ...s, ...lee(m, s), partido: pd.id, fecha: pd.fecha, rival: pd.rival });
  return out;
}

export function porJugador(leidos: PaseLeido[], partidos: PartidoD[]): FilaJugador[] {
  const nombres = new Map<string, { nombre: string; dorsal: string }>();
  for (const pd of partidos) for (const [id, j] of Object.entries(pd.jugadores)) nombres.set(id, j);
  const g = new Map<string, PaseLeido[]>();
  for (const s of leidos) g.set(s.j, [...(g.get(s.j) ?? []), s]);
  const filas: FilaJugador[] = [];
  for (const [id, ss] of g) {
    const n = ss.length;
    const ts = ss.map((s) => s.t).filter((t): t is number => t != null);
    const base = ss.filter((s) => s.ok && !s.pr && (s.t ?? 0) >= 2).length;
    filas.push({
      id,
      nombre: nombres.get(id)?.nombre ?? "?",
      dorsal: nombres.get(id)?.dorsal ?? "",
      pases: n,
      acierto: ss.filter((s) => s.ok).length / n,
      decision: ss.reduce((a, s) => a + s.decision, 0) / n,
      ejecucion: ss.reduce((a, s) => a + s.ejecucion, 0) / n,
      resultado: ss.reduce((a, s) => a + s.resultado, 0) / n,
      conservadores: ss.filter((s) => s.conservador).length,
      base,
      presionados: ss.filter((s) => s.pr).length,
      tiempoMedio: ts.length ? ts.reduce((a, b) => a + b, 0) / ts.length : null,
      conReceptor: ss.filter((s) => s.ok && s.tr != null).length,
      trasladan: ss.filter((s) => s.traslada).length,
      trasladanHabitual: ss.filter((s) => s.ok && s.tr != null).reduce((a, s) => a + s.trHabitual, 0),
    });
  }
  return filas.sort((a, b) => b.pases - a.pases);
}

export const TRAMOS_TIEMPO = [
  { k: "rapido", t: "Menos de 1,5 s", desde: 0, hasta: 1.5 },
  { k: "medio", t: "1,5 a 3 s", desde: 1.5, hasta: 3 },
  { k: "lento", t: "3 a 6 s", desde: 3, hasta: 6 },
  { k: "mucho", t: "Más de 6 s", desde: 6, hasta: 99 },
] as const;

export type FilaTiempo = { t: string; pases: number; acierto: number; decision: number; progresivos: number; presionados: number };

/** ¿Qué gana o pierde con más tiempo? (la «ventana» del hilo, sin tracking: el tiempo con balón). */
export function porTiempo(leidos: PaseLeido[]): FilaTiempo[] {
  return TRAMOS_TIEMPO.map((r) => {
    const ss = leidos.filter((s) => s.t != null && s.t >= r.desde && s.t < r.hasta);
    const n = ss.length;
    return {
      t: r.t,
      pases: n,
      acierto: n ? ss.filter((s) => s.ok).length / n : 0,
      decision: n ? ss.reduce((a, s) => a + s.decision, 0) / n : 0,
      progresivos: n ? ss.filter((s) => s.progresivo).length / n : 0,
      presionados: n ? ss.filter((s) => s.pr).length / n : 0,
    };
  });
}

/* ------------------------------------------------------------------ */
/*  ¿QUÉ GANA O PIERDE CUANDO RETIENE? (cola de ideas de X, 30/12/2026) */
/* ------------------------------------------------------------------ */

export const TRAMOS_RETIENE = [
  { k: "corto", t: "< 2 s", desde: 0, hasta: 2 },
  { k: "medio", t: "2-4 s", desde: 2, hasta: 4 },
  { k: "largo", t: "> 4 s", desde: 4, hasta: 99 },
] as const;
export const TERCIOS = ["Campo propio", "Medio", "Último tercio"] as const;
export const tercioDe = (x: number) => (x < 100 / 3 ? 0 : x < 200 / 3 ? 1 : 2);

export type CeldaRetiene = { pases: number; acierto: number; decision: number; perdidas: number };
const celda = (ss: PaseLeido[]): CeldaRetiene => {
  const n = ss.length;
  return { pases: n, acierto: n ? ss.filter((s) => s.ok).length / n : 0, decision: n ? ss.reduce((a, s) => a + s.decision, 0) / n : 0, perdidas: n ? ss.filter((s) => !s.ok).length / n : 0 };
};

/** Por tramo de tiempo con balón (< 2, 2-4, > 4 s): el total y por tercio del campo. */
export function retiene(leidos: PaseLeido[]): { tramo: string; total: CeldaRetiene; tercios: CeldaRetiene[] }[] {
  return TRAMOS_RETIENE.map((r) => {
    const ss = leidos.filter((s) => s.t != null && s.t >= r.desde && s.t < r.hasta);
    return { tramo: r.t, total: celda(ss), tercios: TERCIOS.map((_, k) => celda(ss.filter((s) => tercioDe(s.x) === k))) };
  });
}

/* ------------------------------------------------------------------ */
/*  ¿DECIDE PEOR O EJECUTA PEOR AL CANSARSE? (cola de ideas de X, 02/01/2027) */
/* ------------------------------------------------------------------ */

/** Tramos de minutos jugados POR ÉL (no del reloj). */
export const TRAMOS_MINUTOS = [
  { k: "m0", t: "0-30′", desde: 0, hasta: 30 },
  { k: "m30", t: "31-60′", desde: 30, hasta: 60 },
  { k: "m60", t: "61′ o más", desde: 60, hasta: 999 },
] as const;
export type ClaveTramoMin = (typeof TRAMOS_MINUTOS)[number]["k"];
/** Pases mínimos en un tramo para leer su caída. */
export const MIN_PASES_TRAMO = 20;
/** Puntos de caída por encima de la del equipo para ponerle etiqueta. */
export const UMBRAL_CAIDA = 5;

export const enTramoMin = (s: PaseD, k: ClaveTramoMin) => {
  const r = TRAMOS_MINUTOS.find((x) => x.k === k)!;
  return s.mj != null && s.mj >= r.desde && s.mj < r.hasta;
};

/** Buena decisión = elige un pase que vale al menos lo habitual desde su zona; buena ejecución = el pase sale. */
export type FilaMinutos = { k: ClaveTramoMin; t: string; pases: number; decide: number; ejecuta: number; esperado: number; estimados: number };

export function porMinutos(leidos: PaseLeido[]): FilaMinutos[] {
  return TRAMOS_MINUTOS.map((r) => {
    const ss = leidos.filter((s) => enTramoMin(s, r.k));
    const n = ss.length;
    return {
      k: r.k,
      t: r.t,
      pases: n,
      decide: n ? ss.filter((s) => s.decision >= 0).length / n : 0,
      ejecuta: n ? ss.filter((s) => s.ok).length / n : 0,
      esperado: n ? ss.reduce((a, s) => a + (1 - s.dificultad), 0) / n : 0,
      estimados: ss.filter((s) => s.me).length,
    };
  });
}

export type Caida = { etiqueta: "decide peor" | "ejecuta peor" | "las dos" | "se mantiene" | "poca muestra"; contra: FilaMinutos | null; decide: number; ejecuta: number; decideEq: number; ejecutaEq: number };

/**
 * Su caída frente a su primer tramo (puntos), contra la del equipo en los mismos
 * tramos. Se compara con el último tramo con muestra (61′+ o, si no, 31-60′).
 */
export function caidaMinutos(suyo: FilaMinutos[], equipo: FilaMinutos[]): Caida {
  const vacia: Caida = { etiqueta: "poca muestra", contra: null, decide: 0, ejecuta: 0, decideEq: 0, ejecutaEq: 0 };
  const ini = suyo[0];
  if (!ini || ini.pases < MIN_PASES_TRAMO) return vacia;
  const contra = [...suyo.slice(1)].reverse().find((f) => f.pases >= MIN_PASES_TRAMO) ?? null;
  if (!contra) return vacia;
  const eqIni = equipo[0], eqFin = equipo.find((f) => f.k === contra.k)!;
  const decide = (ini.decide - contra.decide) * 100, ejecuta = (ini.ejecuta - contra.ejecuta) * 100;
  const decideEq = (eqIni.decide - eqFin.decide) * 100, ejecutaEq = (eqIni.ejecuta - eqFin.ejecuta) * 100;
  const d = decide - decideEq >= UMBRAL_CAIDA, e = ejecuta - ejecutaEq >= UMBRAL_CAIDA;
  return { etiqueta: d && e ? "las dos" : d ? "decide peor" : e ? "ejecuta peor" : "se mantiene", contra, decide, ejecuta, decideEq, ejecutaEq };
}
