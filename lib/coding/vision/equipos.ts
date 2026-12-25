/**
 * Equipos por el color de la camiseta (Laboratorio del Coding).
 *
 * Del torso de cada jugador sale un color (sin césped ni sombras fuertes), se
 * agrupan en dos con k-medias en Lab —donde la distancia se parece a la que ve
 * el ojo— y lo que queda lejos de los dos (árbitro, porteros) va a «otro».
 * Puro: sin DOM, sirve igual en el navegador y en la prueba de Node.
 */

import type { Deteccion } from "./deteccion";
import { distanciaLab, esCesped, rgbALab, type Cesped, type Lab, type Rgb } from "./color";

export type Equipo = "A" | "B" | "otro";
export type { Rgb } from "./color";

export type RasgoCamiseta = { rgb: Rgb; lab: Lab; pixeles: number };

/**
 * Color medio del torso: la franja del 18 % al 48 % del alto (debajo de la
 * cabeza, encima del pantalón) y el 50 % central del ancho. Fuera el césped y
 * los píxeles casi negros (sombras, dorsal oscuro). El césped es el medido
 * en el propio fotograma (`estimaCesped`), no una regla de tono. `null` si no queda
 * bastante camiseta para fiarse (jugador tapado o diminuto).
 */
export function rasgoDeCamiseta(
  d: Deteccion,
  pix: ArrayLike<number>,
  ancho: number,
  alto: number,
  cesped: Cesped,
  canales: 3 | 4 = 4,
  escala = 1,
): RasgoCamiseta | null {
  const x0 = Math.max(0, Math.floor((d.x + d.w * 0.25) * escala));
  const x1 = Math.min(ancho - 1, Math.ceil((d.x + d.w * 0.75) * escala));
  const y0 = Math.max(0, Math.floor((d.y + d.h * 0.18) * escala));
  const y1 = Math.min(alto - 1, Math.ceil((d.y + d.h * 0.48) * escala));
  let r = 0;
  let g = 0;
  let b = 0;
  let n = 0;
  let total = 0;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const o = (y * ancho + x) * canales;
      const pr = pix[o];
      const pg = pix[o + 1];
      const pb = pix[o + 2];
      total++;
      if (cesped.fiable && esCesped(pr, pg, pb, cesped)) continue;
      if (pr + pg + pb < 45) continue;
      r += pr;
      g += pg;
      b += pb;
      n++;
    }
  }
  if (n < 6 || n < total * 0.15) return null;
  const rgb: Rgb = [r / n, g / n, b / n];
  return { rgb, lab: rgbALab(rgb[0], rgb[1], rgb[2]), pixeles: n };
}

// ---------- agrupar ----------

export type ResultadoEquipos = {
  /** Centro de A y de B en RGB (para pintar y para el selector de color). */
  centros: [Rgb, Rgb];
  /** Un equipo por rasgo; `null` si el rasgo era `null`. */
  asignacion: (Equipo | null)[];
  /** Distancia a partir de la cual se tomó por «otro» (árbitro, portero). */
  umbral?: number;
};

/**
 * Umbral de «otro»: tres veces la dispersión típica dentro de los equipos,
 * entre 15 y 28. Medido en un nocturno (Villarreal B-Teruel): los jugadores
 * quedan a 1-17 de su centro y el árbitro a 25; con un 28 fijo el árbitro se
 * colaba en un equipo.
 */
export const DISTANCIA_OTRO_MIN = 15;
export const DISTANCIA_OTRO_MAX = 28;

function kmedias2(puntos: Lab[]): [Lab, Lab] {
  // Siembra: el más alejado de la media y, después, el más alejado de ese.
  const media: Lab = [0, 0, 0];
  for (const p of puntos) for (let k = 0; k < 3; k++) media[k] += p[k] / puntos.length;
  let a = puntos[0];
  for (const p of puntos) if (distanciaLab(p, media) > distanciaLab(a, media)) a = p;
  let b = puntos[0];
  for (const p of puntos) if (distanciaLab(p, a) > distanciaLab(b, a)) b = p;
  let c: [Lab, Lab] = [[...a] as Lab, [...b] as Lab];
  for (let it = 0; it < 12; it++) {
    const suma: [Lab, Lab] = [[0, 0, 0], [0, 0, 0]];
    const n = [0, 0];
    for (const p of puntos) {
      const j = distanciaLab(p, c[0]) <= distanciaLab(p, c[1]) ? 0 : 1;
      n[j]++;
      for (let k = 0; k < 3; k++) suma[j][k] += p[k];
    }
    const nuevo: [Lab, Lab] = [
      n[0] ? (suma[0].map((v) => v / n[0]) as Lab) : c[0],
      n[1] ? (suma[1].map((v) => v / n[1]) as Lab) : c[1],
    ];
    const quieto = distanciaLab(nuevo[0], c[0]) < 0.1 && distanciaLab(nuevo[1], c[1]) < 0.1;
    c = nuevo;
    if (quieto) break;
  }
  return c;
}

const mediana = (v: number[]) => {
  const o = [...v].sort((x, y) => x - y);
  return o.length ? o[Math.floor(o.length / 2)] : 0;
};

export type OpcionesEquipos = {
  /** Colores elegidos por el analista: no se agrupa, se asigna al más cercano. */
  fijos?: [Rgb, Rgb];
  /** Centros del fotograma anterior: sólo para que A siga siendo A. */
  previos?: [Rgb, Rgb];
};

/**
 * Reparte los rasgos en A, B u «otro».
 *
 * Con `fijos` no se agrupa: cada uno va al color más cercano si está cerca.
 * Sin ellos, k-medias en dos pasadas (la segunda sin los atípicos de la
 * primera, para que el árbitro no arrastre el centro de un equipo) y, si hay
 * `previos`, se ordenan los dos centros para que A no salte a B de un
 * fotograma a otro.
 */
export function clasificaEquipos(rasgos: (RasgoCamiseta | null)[], opciones: OpcionesEquipos = {}): ResultadoEquipos {
  const { fijos, previos } = opciones;
  const validos = rasgos.filter((r): r is RasgoCamiseta => !!r);
  let centrosLab: [Lab, Lab];
  if (fijos) {
    centrosLab = [rgbALab(...fijos[0]), rgbALab(...fijos[1])];
  } else if (validos.length >= 2) {
    centrosLab = kmedias2(validos.map((r) => r.lab));
    const dist = (l: Lab) => Math.min(distanciaLab(l, centrosLab[0]), distanciaLab(l, centrosLab[1]));
    const sinAtipicos = validos.filter((r) => dist(r.lab) < DISTANCIA_OTRO_MAX).map((r) => r.lab);
    if (sinAtipicos.length >= 4) centrosLab = kmedias2(sinAtipicos);
    if (previos) {
      const p0 = rgbALab(...previos[0]);
      const p1 = rgbALab(...previos[1]);
      const directo = distanciaLab(centrosLab[0], p0) + distanciaLab(centrosLab[1], p1);
      const cruzado = distanciaLab(centrosLab[0], p1) + distanciaLab(centrosLab[1], p0);
      if (cruzado < directo) centrosLab = [centrosLab[1], centrosLab[0]];
    }
  } else {
    return { centros: previos ?? [[255, 255, 255], [200, 30, 30]], asignacion: rasgos.map(() => null) };
  }

  const cercania = validos.map((r) => Math.min(distanciaLab(r.lab, centrosLab[0]), distanciaLab(r.lab, centrosLab[1])));
  const umbral = Math.min(DISTANCIA_OTRO_MAX, Math.max(DISTANCIA_OTRO_MIN, 3 * mediana(cercania)));

  const asignacion = rasgos.map((r): Equipo | null => {
    if (!r) return null;
    const da = distanciaLab(r.lab, centrosLab[0]);
    const db = distanciaLab(r.lab, centrosLab[1]);
    if (Math.min(da, db) > umbral) return "otro";
    return da <= db ? "A" : "B";
  });

  // El centro en RGB es la media de los que cayeron en él (más fiel que
  // deshacer el Lab); con colores fijos se devuelven tal cual.
  const centros: [Rgb, Rgb] = fijos
    ? fijos
    : ((["A", "B"] as const).map((e, j): Rgb => {
        const de = rasgos.filter((r, i): r is RasgoCamiseta => !!r && asignacion[i] === e);
        if (!de.length) return previos?.[j] ?? (j === 0 ? [255, 255, 255] : [200, 30, 30]);
        const suma: Rgb = [0, 0, 0];
        for (const r of de) for (let k = 0; k < 3; k++) suma[k] += r.rgb[k] / de.length;
        return suma;
      }) as [Rgb, Rgb]);

  return { centros, asignacion, umbral };
}
