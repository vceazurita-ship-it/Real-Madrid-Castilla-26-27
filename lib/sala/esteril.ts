/*
|--------------------------------------------------------------------------
| DOMINIO ESTÉRIL POR TRAMOS (12/12/2026, idea de X)
|--------------------------------------------------------------------------
|
| En /directo, dentro de «Tendencia: hoy contra sus partidos previos»: por
| tramos de 15′, aviso cuando un equipo tiene mucho balón y no lo convierte
| en profundidad. Salta si su posesión del tramo pasa del 60 % y sus entradas
| al área se quedan por debajo de la mitad de su media por tramo (sus últimos
| partidos de Opta). Para el Castilla y para el rival.
|
| - Entrada al área = pase completado (sin saques) que empieza fuera del área
|   y acaba con x > 83 e y entre 21 y 79 (`enArea`), o conducción que acaba
|   ahí. Opta no da conducciones en el evento a evento: se deducen cuando el
|   mismo jugador tiene una acción con balón dentro del área y su acción
|   anterior (la del equipo justo antes, a 15 s o menos, sin pase de por medio)
|   fue fuera.
| - Posesión del tramo = su parte de los pases en juego del tramo (sin
|   saques), la misma cuenta que `posesion()` de la sala.
| - Media por tramo = sus entradas por partido (media de sus últimos partidos
|   de Opta) / 6 tramos. En el tramo en juego, el listón se lleva a los minutos
|   jugados y sólo se mira desde el 10′ del tramo.
|
| Cuentas puras, sin React.
*/

import { enArea, relojDeT, type Lado, type Partido } from "./modelo";
import { BLOQUES, bloqueDe } from "./pases";

export const ESTERIL_POSESION = 0.6;
export const ESTERIL_FRACCION = 0.5;
/** Pases en juego del tramo (los dos equipos) por debajo de los cuales no se lee la posesión. */
const MIN_PASES = 20;
/** Minutos del tramo en juego a partir de los cuales se mira. */
const MIN_MINUTOS = 10;

const PASES = new Set(["Pass", "BlockedPass", "OffsidePass"]);
const CON_BALON = new Set(["Pass", "BlockedPass", "OffsidePass", "TakeOn", "Goal", "AttemptSaved", "Miss", "Post", "BallTouch", "Dispossessed"]);
const INICIO = [0, 15, 30, 45, 60, 75];

/** Entradas al área de `lado` por tramo de 15′ (pases y conducciones), hasta t (tiempo de juego). */
export function entradasPorTramo(p: Partido, lado: Lado, t = Infinity): number[] {
  const n = BLOQUES.map(() => 0);
  let previo: Partido["eventos"][number] | null = null;
  for (const e of p.eventos) {
    if (e.min > t) break;
    if (e.lado === lado) {
      if (e.tipo === "Pass" && e.ok && !e.saque && e.fx != null && e.fy != null && !enArea(e.x, e.y) && enArea(e.fx, e.fy)) n[bloqueDe(e.parte, e.reloj)]++;
      else if (
        CON_BALON.has(e.tipo) &&
        !e.saque &&
        enArea(e.x, e.y) &&
        previo &&
        previo.lado === lado &&
        previo.parte === e.parte &&
        previo.jugador &&
        previo.jugador === e.jugador &&
        !PASES.has(previo.tipo) &&
        !enArea(previo.x, previo.y) &&
        e.min - previo.min <= 0.25
      )
        n[bloqueDe(e.parte, e.reloj)]++;
    }
    previo = e;
  }
  return n;
}

export type AvisoEsteril = {
  lado: Lado;
  /** Índice del tramo en BLOQUES. */
  b: number;
  posesion: number;
  entradas: number;
  /** Su media por tramo (partidos previos). */
  media: number;
  /** El listón: la mitad de la media, llevada a los minutos jugados si el tramo sigue en juego. */
  liston: number;
  enCurso: boolean;
};

/**
 * Los tramos con dominio estéril hasta t. `medias` = entradas al área por tramo
 * de cada equipo en sus partidos previos (null si no hay).
 */
export function dominioEsteril(p: Partido, t: number, medias: Record<Lado, number | null>): AvisoEsteril[] {
  const hasta = Math.min(t, p.ultimo);
  const ahora = relojDeT(p, hasta);
  const bAhora = bloqueDe(ahora.parte, ahora.reloj);
  const acabado = p.acabado && hasta >= p.ultimo - 0.5;
  const pases = BLOQUES.map(() => ({ L: 0, V: 0 }));
  for (const e of p.eventos) {
    if (e.min > hasta) break;
    if (e.tipo === "Pass" && !e.saque) pases[bloqueDe(e.parte, e.reloj)][e.lado]++;
  }
  const entradas = { L: entradasPorTramo(p, "L", hasta), V: entradasPorTramo(p, "V", hasta) };
  const salida: AvisoEsteril[] = [];
  BLOQUES.forEach((_, b) => {
    if (b > bAhora) return;
    const enCurso = b === bAhora && !acabado;
    const jugados = enCurso ? Math.min(15, ahora.reloj - INICIO[b]) : 15;
    if (jugados < MIN_MINUTOS) return;
    const total = pases[b].L + pases[b].V;
    if (total < MIN_PASES) return;
    for (const lado of ["L", "V"] as Lado[]) {
      const media = medias[lado];
      /* Si lo normal para él es casi no entrar (listón por debajo de una entrada), no es «estéril» (revisión 12/12/2026). */
      if (media == null || media * ESTERIL_FRACCION < 1) continue;
      const posesion = pases[b][lado] / total;
      const liston = media * ESTERIL_FRACCION * (jugados / 15);
      if (posesion > ESTERIL_POSESION && entradas[lado][b] < liston) salida.push({ lado, b, posesion, entradas: entradas[lado][b], media, liston, enCurso });
    }
  });
  return salida;
}

/** La media por tramo desde las entradas por tramo de un partido medio (null si los resúmenes no las traen). */
export const mediaPorTramo = (entradas: number[] | undefined) => (entradas?.length ? entradas.reduce((a, b) => a + b, 0) / BLOQUES.length : null);

/* El enlace al reproductor de pases (components/sala/Pases.tsx lo escucha). */
export const EVENTO_PASES_TRAMO = "sala:pases-tramo";
export type PasesTramo = { lado: Lado; b: number };
