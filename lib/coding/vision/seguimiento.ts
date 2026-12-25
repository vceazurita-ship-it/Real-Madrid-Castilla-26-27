/**
 * Seguimiento sencillo entre fotogramas (Laboratorio del Coding).
 *
 * Emparejamiento voraz por solape (IoU) y, si no solapan, por cercanía del
 * centro relativa al tamaño de la caja. Sin modelo de apariencia: sirve para
 * que el número de cada jugador no baile entre análisis seguidos y para votar
 * su equipo, no para seguir a alguien un partido entero. Puro, sin DOM.
 */

import { iou, type Deteccion } from "./deteccion";
import type { Equipo } from "./equipos";

export type Pista = {
  id: number;
  caja: Deteccion;
  /** Equipo votado con los últimos análisis (estable aunque un fotograma falle). */
  equipo: Equipo | null;
  votos: Record<Equipo, number>;
  /** Análisis seguidos en que se ha visto (las de 1 todavía no se pintan). */
  vistas: number;
  /** Análisis seguidos en que NO se ha visto. */
  perdidas: number;
  /** Posiciones en el campo (metros) con el segundo del vídeo, si hay calibración. */
  rastro: { t: number; x: number; y: number }[];
};

export type EstadoSeguimiento = { pistas: Pista[]; siguiente: number; ultimoT: number | null };

export const SEGUIMIENTO_VACIO: EstadoSeguimiento = { pistas: [], siguiente: 1, ultimoT: null };

/** Tras cuántos análisis sin verla se olvida una pista. */
const MAX_PERDIDAS = 3;

/** Un salto del vídeo de más de esto (s) o hacia atrás reinicia las pistas. */
const SALTO_MAXIMO_S = 2;

function parecido(a: Deteccion, b: Deteccion): number {
  const solape = iou(a, b);
  if (solape > 0) return 1 + solape;
  const dx = a.x + a.w / 2 - (b.x + b.w / 2);
  const dy = a.y + a.h / 2 - (b.y + b.h / 2);
  const d = Math.hypot(dx, dy) / Math.max(a.h, b.h, 1);
  // Más de alto y medio de distancia ya no es el mismo.
  return d < 1.5 ? 1 - d / 1.5 : 0;
}

/**
 * Avanza el seguimiento con las detecciones (sólo personas) y su equipo de
 * este análisis. `t` es el segundo del vídeo, no el reloj de la pared: así
 * funciona igual en pausa, a cámara lenta o a saltos.
 */
export function avanzaSeguimiento(
  estado: EstadoSeguimiento,
  dets: Deteccion[],
  equipos: (Equipo | null)[],
  t: number,
): EstadoSeguimiento {
  const saltado = estado.ultimoT !== null && (t < estado.ultimoT - 0.05 || t - estado.ultimoT > SALTO_MAXIMO_S);
  const previas = saltado ? [] : estado.pistas;
  let siguiente = estado.siguiente;

  const pares: { p: number; d: number; s: number }[] = [];
  previas.forEach((p, i) =>
    dets.forEach((d, j) => {
      const s = parecido(p.caja, d);
      if (s > 0) pares.push({ p: i, d: j, s });
    }),
  );
  pares.sort((a, b) => b.s - a.s);
  const pistaUsada = new Set<number>();
  const detUsada = new Set<number>();
  const nuevas: Pista[] = [];

  const vota = (votos: Record<Equipo, number>, e: Equipo | null) => {
    const v = { A: votos.A * 0.8, B: votos.B * 0.8, otro: votos.otro * 0.8 };
    if (e) v[e] += 1;
    return v;
  };
  const ganador = (v: Record<Equipo, number>): Equipo | null => {
    const orden = (Object.entries(v) as [Equipo, number][]).sort((a, b) => b[1] - a[1]);
    return orden[0][1] > 0 ? orden[0][0] : null;
  };

  for (const { p, d } of pares) {
    if (pistaUsada.has(p) || detUsada.has(d)) continue;
    pistaUsada.add(p);
    detUsada.add(d);
    const vieja = previas[p];
    const votos = vota(vieja.votos, equipos[d]);
    nuevas.push({ ...vieja, caja: dets[d], votos, equipo: ganador(votos), vistas: vieja.vistas + 1, perdidas: 0 });
  }
  previas.forEach((p, i) => {
    if (pistaUsada.has(i) || p.perdidas + 1 > MAX_PERDIDAS) return;
    nuevas.push({ ...p, perdidas: p.perdidas + 1 });
  });
  dets.forEach((d, j) => {
    if (detUsada.has(j)) return;
    const votos = vota({ A: 0, B: 0, otro: 0 }, equipos[j]);
    nuevas.push({ id: siguiente++, caja: d, votos, equipo: ganador(votos), vistas: 1, perdidas: 0, rastro: [] });
  });

  return { pistas: nuevas, siguiente, ultimoT: t };
}

/** Las pistas que se enseñan: vistas en este análisis. */
export function pistasVisibles(estado: EstadoSeguimiento): Pista[] {
  return estado.pistas.filter((p) => p.perdidas === 0);
}

/** Ventana (s) sobre la que se mide la velocidad. */
const VENTANA_VELOCIDAD_S = 1.2;
/** Por encima de esto (m/s, 40 km/h) la medida es un error de detección. */
const VELOCIDAD_MAXIMA = 11;

/**
 * Añade la posición en el campo de cada pista vista y devuelve el estado.
 * `aCampo` es la homografía imagen→metros (o null sin calibración).
 */
export function anotaRastro(
  estado: EstadoSeguimiento,
  aCampo: ((x: number, y: number) => { x: number; y: number } | null) | null,
  t: number,
): EstadoSeguimiento {
  if (!aCampo) return estado;
  return {
    ...estado,
    pistas: estado.pistas.map((p) => {
      if (p.perdidas > 0) return p;
      const pie = aCampo(p.caja.x + p.caja.w / 2, p.caja.y + p.caja.h);
      if (!pie) return p;
      const rastro = [...p.rastro.filter((r) => t - r.t <= 3 && r.t < t), { t, ...pie }];
      return { ...p, rastro };
    }),
  };
}

/**
 * Velocidad aproximada (km/h) de una pista: recorrido entre el punto más
 * antiguo de la ventana y el último. `null` si no hay al menos tres puntos en
 * 0,5 s o más, o si sale imposible: mejor no enseñar nada que un 52 km/h.
 */
export function velocidadKmh(p: Pista): number | null {
  if (p.rastro.length < 3) return null;
  const ultimo = p.rastro[p.rastro.length - 1];
  const ventana = p.rastro.filter((r) => ultimo.t - r.t <= VENTANA_VELOCIDAD_S);
  if (ventana.length < 3) return null;
  const primero = ventana[0];
  const dt = ultimo.t - primero.t;
  if (dt < 0.5) return null;
  const v = Math.hypot(ultimo.x - primero.x, ultimo.y - primero.y) / dt;
  if (v > VELOCIDAD_MAXIMA) return null;
  return v * 3.6;
}
