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
  x: number;
  y: number;
  fx: number;
  fy: number;
  ok: boolean;
  v: number;
  /** Segundos con balón (null si no se sabe). */
  t: number | null;
  pr: boolean;
};

export type PartidoD = { id: string; fecha: string; rival: string; jugadores: Record<string, { nombre: string; dorsal: string }>; pases: PaseD[] };

const metros = (ax: number, ay: number, bx: number, by: number) => Math.hypot((ax - bx) * 1.05, (ay - by) * 0.68);

/** Los pases en juego de un partido (de los dos equipos: los del rival sólo alimentan los valores de cada zona). */
export function pasesDe(p: Partido, nuestro: Lado): PaseD[] {
  const ev = p.eventos;
  const out: PaseD[] = [];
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
      out.push({ n: e.lado === nuestro, j: e.jugador, m: Math.round(e.reloj * 10) / 10, p: e.parte, x: e.x, y: e.y, fx: e.fx, fy: e.fy, ok: e.ok, v: e.xPV ?? 0, t: t == null ? null : Math.round(t * 10) / 10, pr });
    }
    /* Quién tiene el balón ahora: el receptor de un pase bueno, o quien recupera. */
    if (e.tipo === "Pass" && e.ok && e.receptor) recibe.set(`${e.parte}|${e.receptor}`, e.min);
    else if ((e.tipo === "BallRecovery" || e.tipo === "Interception") && e.jugador) recibe.set(`${e.parte}|${e.jugador}`, e.min);
  }
  return out;
}

export function partidoD(p: Partido, nuestro: Lado, rival: string): PartidoD {
  const jugadores: PartidoD["jugadores"] = {};
  for (const [id, j] of p.jugadores) if (j.lado === nuestro) jugadores[id] = { nombre: j.corto || j.nombre, dorsal: j.dorsal };
  return { id: p.id, fecha: p.fecha, rival, jugadores, pases: pasesDe(p, nuestro) };
}

/* ------------------------------------------------------------------ */
/*  EL MODELO                                                          */
/* ------------------------------------------------------------------ */

type Acum = { n: number; v: number; ok: number };
export type Modelo = { zona: Acum[]; pareja: Map<number, Acum> };

export function modeloDe(partidos: PartidoD[]): Modelo {
  const zona: Acum[] = Array.from({ length: COLS * FILAS }, () => ({ n: 0, v: 0, ok: 0 }));
  const pareja = new Map<number, Acum>();
  for (const pd of partidos)
    for (const s of pd.pases) {
      const o = zonaDe(s.x, s.y), d = zonaDe(s.fx, s.fy);
      const z = zona[o];
      z.n++;
      z.v += s.v;
      z.ok += s.ok ? 1 : 0;
      const k = o * 100 + d;
      const a = pareja.get(k) ?? { n: 0, v: 0, ok: 0 };
      a.n++;
      a.v += s.v;
      a.ok += s.ok ? 1 : 0;
      pareja.set(k, a);
    }
  return { zona, pareja };
}

export type Lectura = { decision: number; ejecucion: number; resultado: number; dificultad: number; conservador: boolean; progresivo: boolean };

export function lee(m: Modelo, s: PaseD): Lectura {
  const o = zonaDe(s.x, s.y), d = zonaDe(s.fx, s.fy);
  const z = m.zona[o];
  const mediaZona = z.n ? z.v / z.n : 0;
  const okZona = z.n ? z.ok / z.n : 0.8;
  const a = m.pareja.get(o * 100 + d) ?? { n: 0, v: 0, ok: 0 };
  const w = a.n / (a.n + ENCOGE);
  const ev = w * (a.n ? a.v / a.n : 0) + (1 - w) * mediaZona;
  const pOk = w * (a.n ? a.ok / a.n : 0) + (1 - w) * okZona;
  const decision = ev - mediaZona;
  const conservador = s.ok && !s.pr && (s.t ?? 0) >= 2 && decision < -UMBRAL_CONSERVADOR;
  return { decision, ejecucion: (s.ok ? 1 : 0) - pOk, resultado: s.v, dificultad: 1 - pOk, conservador, progresivo: s.fx - s.x >= 10 };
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
