/**
 * ¿CAMBIA SU SISTEMA SEGÚN EL RIVAL? ESQUEMA DE INICIO FRENTE AL ADVERSARIO
 * (Scout colectivo, 30/11/2026, idea de X).
 *
 * Con los «Team Stats» de Wyscout de esta temporada (una fila por equipo y
 * partido, las dos filas de cada encuentro), en cada partido del rival: su
 * sistema, el del adversario (la otra fila del mismo encuentro), si el
 * adversario jugó con una o con dos puntas y el resultado. El sistema es el
 * de más tiempo de «Seleccionar esquema» (`sistemaPrincipal`), como en
 * «Línea de 5 o línea de 4».
 *
 * Puntas: el último número del dibujo. 2 → dos puntas (4-4-2, 3-5-2,
 * 4-3-1-2); 1 → una (4-2-3-1, 4-1-4-1); 3 → tridente con un solo delantero
 * centro (4-3-3, 3-4-3), una punta.
 *
 * «Parecido al nuestro»: misma línea de atrás (3 o 4 defensas) y mismas
 * puntas que el dibujo de nuestro once en la pizarra táctica.
 *
 * Funciones puras: ni una cifra de Wyscout aquí (el repositorio es público).
 */

import type { FilaPartido } from "@/lib/data-analisis/leer";
import { lineaDe, sistemaPrincipal, type Linea } from "@/lib/rivals/linea-defensa";

export type Puntas = 1 | 2;

/** Cuántos delanteros centro tiene un dibujo («4-4-2» → 2, «4-3-3» → 1). */
export function puntasDe(sistema: string): Puntas | null {
  const ult = Number(sistema.split("-").pop());
  if (ult === 1 || ult === 3) return 1;
  if (ult === 2) return 2;
  return null;
}

/** Mismo dibujo «de familia»: misma línea de atrás y mismas puntas. */
export function esParecido(a: string, b: string): boolean {
  const la = lineaDe(a);
  const pa = puntasDe(a);
  return la != null && pa != null && la === lineaDe(b) && pa === puntasDe(b);
}

export type PartidoEsquema = {
  fecha: string;
  rival: string;
  /** Su n.º de partido de liga en la temporada (1 = el primero). */
  orden: number;
  sistema: string;
  linea: Linea;
  sistemaRival: string;
  puntasRival: Puntas | null;
  marcador: string;
  resultado: "G" | "E" | "P";
};

/** Los partidos de `equipo` (nombre de Wyscout) en `competicion`, del más antiguo al más reciente. */
export function partidosConAdversario(filas: FilaPartido[], equipo: string, competicion: string): PartidoEsquema[] {
  const porEncuentro = new Map<string, FilaPartido[]>();
  for (const f of filas) {
    const k = `${f.fecha}|${f.partido}`;
    const l = porEncuentro.get(k);
    if (l) l.push(f);
    else porEncuentro.set(k, [f]);
  }
  const suyos = filas
    .filter((f) => f.equipo === equipo && (!competicion || f.competicion === competicion))
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
  const fuera: PartidoEsquema[] = [];
  suyos.forEach((f, i) => {
    const sistema = sistemaPrincipal(f.esquema);
    const linea = lineaDe(sistema);
    if (!linea) return;
    const otro = (porEncuentro.get(`${f.fecha}|${f.partido}`) ?? []).find((o) => o.equipo !== f.equipo);
    const sistemaRival = otro ? sistemaPrincipal(otro.esquema) : "";
    fuera.push({
      fecha: f.fecha,
      rival: f.rival,
      orden: i + 1,
      sistema,
      linea,
      sistemaRival,
      puntasRival: sistemaRival ? puntasDe(sistemaRival) : null,
      marcador: `${f.golesFavor}-${f.golesContra}`,
      resultado: f.golesFavor > f.golesContra ? "G" : f.golesFavor === f.golesContra ? "E" : "P",
    });
  });
  return fuera;
}

export type PorPuntas = { puntas: Puntas; partidos: number; con5: number; con4: number };

export function resumenPorPuntas(partidos: PartidoEsquema[]): PorPuntas[] {
  return ([2, 1] as Puntas[]).map((puntas) => {
    const suyos = partidos.filter((p) => p.puntasRival === puntas);
    const con5 = suyos.filter((p) => p.linea === "3").length;
    return { puntas, partidos: suyos.length, con5, con4: suyos.length - con5 };
  });
}

/** El sistema más repetido (empate: el del partido más reciente). */
export function masRepetido(partidos: PartidoEsquema[]): { sistema: string; veces: number } | null {
  const cuenta = new Map<string, { n: number; ultimo: number }>();
  partidos.forEach((p, i) => {
    const c = cuenta.get(p.sistema);
    cuenta.set(p.sistema, { n: (c?.n ?? 0) + 1, ultimo: i });
  });
  const mejor = [...cuenta.entries()].sort((a, b) => b[1].n - a[1].n || b[1].ultimo - a[1].ultimo)[0];
  return mejor ? { sistema: mejor[0], veces: mejor[1].n } : null;
}

/**
 * El dibujo de nuestras fichas en la pizarra («4-2-3-1»): sin el portero (la
 * más retrasada), se cortan las líneas donde el salto en el largo del campo
 * es grande. null si no salen diez de campo en dos a cinco líneas.
 */
export function dibujoDeFichas(fichas: { x: number }[]): string | null {
  if (fichas.length < 11) return null;
  const xs = fichas.map((f) => f.x).sort((a, b) => a - b).slice(1, 11);
  const tramo = xs[xs.length - 1] - xs[0];
  if (!(tramo > 0)) return null;
  const corte = tramo * 0.12;
  const lineas: number[] = [1];
  for (let i = 1; i < xs.length; i++) {
    if (xs[i] - xs[i - 1] > corte) lineas.push(1);
    else lineas[lineas.length - 1]++;
  }
  return lineas.length >= 2 && lineas.length <= 5 ? lineas.join("-") : null;
}
