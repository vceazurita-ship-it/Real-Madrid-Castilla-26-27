/*
|--------------------------------------------------------------------------
| DÓNDE ROBA CADA EQUIPO POR TRAMOS (12/12/2026, idea de X)
|--------------------------------------------------------------------------
|
| En /directo, bloque «Dónde roba cada uno, por tramos»: por cada tramo de
| 15′, la altura media de las recuperaciones de cada equipo y el % que roba en
| campo contrario, al lado de su media (sus últimos partidos de Opta, los
| mismos de Tendencia). Si el rival del Castilla recupera en nuestro campo muy
| por encima de lo que suele en un tramo, el tramo se marca en rojo.
|
| - Recuperación = BallRecovery, Interception o Tackle ganado (ok) del evento
|   a evento de Opta, sin saques.
| - Altura = x de Opta (0-100 hacia la portería rival) × 1,05: metros desde su
|   propia línea de fondo.
| - Campo contrario = x ≥ 50.
| - Aviso en rojo: el rival lleva en el tramo 3 o más robos en nuestro campo
|   y al menos el doble de los que suele por tramo (su media de robos en
|   campo contrario por partido / 6), llevado a los minutos jugados del tramo.
|
| Cuentas puras, sin React.
*/

import { type Ev, type Lado, type Partido, relojDeT } from "./modelo";
import { BLOQUES, bloqueDe } from "./pases";

const RECUPERA = new Set(["BallRecovery", "Interception", "Tackle"]);
const INICIO = [0, 15, 30, 45, 60, 75];
/** Metros por unidad de x de Opta (campo de 105 m). */
export const METROS_X = 1.05;
/** Robos en campo contrario en un tramo a partir de los que puede saltar el rojo. */
export const ROBO_ALTO_MIN = 3;
/** Cuántas veces su media por tramo hacen falta para el rojo. */
export const ROBO_ALTO_VECES = 2;

/** Lo que se guarda por partido (en la huella): por tramo, robos, robos en campo contrario y suma de x. */
export type RobosTramo = { n: number[]; alto: number[]; x: number[] };

export const esRobo = (e: Ev) => RECUPERA.has(e.tipo) && !e.saque && (e.tipo !== "Tackle" || e.ok);

/** Las recuperaciones de los dos equipos hasta t (tiempo de juego). */
export function robosHasta(p: Partido, t = Infinity): Ev[] {
  const out: Ev[] = [];
  for (const e of p.eventos) {
    if (e.min > t) break;
    if (esRobo(e)) out.push(e);
  }
  return out;
}

/** Robos de `lado` por tramo de 15′ hasta t. */
export function robosPorTramo(p: Partido, lado: Lado, t = Infinity): RobosTramo {
  const r: RobosTramo = { n: BLOQUES.map(() => 0), alto: BLOQUES.map(() => 0), x: BLOQUES.map(() => 0) };
  for (const e of robosHasta(p, t)) {
    if (e.lado !== lado) continue;
    const b = bloqueDe(e.parte, e.reloj);
    r.n[b]++;
    r.x[b] += e.x;
    if (e.x >= 50) r.alto[b]++;
  }
  return r;
}

/** Su media de un partido, en lo que enseña la tira. null si los resúmenes no la traen o no roba nada. */
export type MediaRobos = { porTramo: number; altoPorTramo: number; altura: number; pct: number };
export function mediaRobos(r: RobosTramo | undefined): MediaRobos | null {
  if (!r?.n?.length) return null;
  const n = r.n.reduce((a, b) => a + b, 0);
  if (n <= 0) return null;
  const alto = r.alto.reduce((a, b) => a + b, 0);
  const x = r.x.reduce((a, b) => a + b, 0);
  return { porTramo: n / BLOQUES.length, altoPorTramo: alto / BLOQUES.length, altura: (x / n) * METROS_X, pct: alto / n };
}

export type CeldaRobos = { n: number; alto: number; /** Metros desde su portería; null sin robos. */ altura: number | null; pct: number | null };
export type FilaRobos = {
  b: number;
  enCurso: boolean;
  /** Minutos jugados del tramo (15 si ya acabó). */
  jugados: number;
  L: CeldaRobos;
  V: CeldaRobos;
  /** El listón del rojo para el rival (robos en campo contrario), si hay media. */
  liston: number | null;
  /** El rival roba en nuestro campo muy por encima de lo que suele. */
  rojo: boolean;
};

/** La tira de tramos hasta t; `rival` = el lado del rival del Castilla (o null) y su media. */
export function tiraRobos(p: Partido, t: number, rival: Lado | null, mediaRival: MediaRobos | null): FilaRobos[] {
  const hasta = Math.min(t, p.ultimo);
  const ahora = relojDeT(p, hasta);
  const bAhora = bloqueDe(ahora.parte, ahora.reloj);
  const acabado = p.acabado && hasta >= p.ultimo - 0.5;
  const r = { L: robosPorTramo(p, "L", hasta), V: robosPorTramo(p, "V", hasta) };
  const celda = (l: Lado, b: number): CeldaRobos => {
    const n = r[l].n[b];
    return { n, alto: r[l].alto[b], altura: n ? (r[l].x[b] / n) * METROS_X : null, pct: n ? r[l].alto[b] / n : null };
  };
  const out: FilaRobos[] = [];
  BLOQUES.forEach((_, b) => {
    if (b > bAhora) return;
    const enCurso = b === bAhora && !acabado;
    const jugados = enCurso ? Math.max(0, Math.min(15, ahora.reloj - INICIO[b])) : 15;
    const fila: FilaRobos = { b, enCurso, jugados, L: celda("L", b), V: celda("V", b), liston: null, rojo: false };
    if (rival && mediaRival) {
      fila.liston = mediaRival.altoPorTramo * ROBO_ALTO_VECES * (Math.max(jugados, 1) / 15);
      const suyo = fila[rival].alto;
      /* Con menos de 10 minutos del tramo no se pinta rojo (revisión 12/12/2026): el listón proporcional es casi cero. */
      fila.rojo = jugados >= 10 && suyo >= ROBO_ALTO_MIN && suyo >= fila.liston;
    }
    out.push(fila);
  });
  return out;
}
