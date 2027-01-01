/**
 * ¿LE REGALAMOS EL BALÓN? (Cómo juega, 01/01/2027, idea de X). Un punto por
 * partido del rival: en X su posesión (o el PPDA de su adversario: cuánto
 * espacio le dejaron) y en Y el xG que generó (o su xG por remate).
 *
 * Sobre `opta:partidos` (equipo × partido): `Poss%`, `ExpG` y `ShtIncBl`, de la
 * fila del rival; el PPDA, de la fila de su adversario. La fuerza de la
 * relación es la r de Pearson en valor absoluto; si su intervalo del 95 %
 * (Fisher) incluye el cero, puede ser casualidad.
 *
 * Distorsionan la lectura, y se marcan sin quitarlos: los partidos con una roja
 * antes del 60′ (de cualquiera de los dos) y los que acaban con 3 goles o más
 * de diferencia.
 *
 * Funciones puras: ni una cifra aquí (el repositorio es público).
 */

import type { PartidoEquipo } from "@/lib/opta-analisis";
import { valorDe } from "@/lib/opta-evolucion";

/** Partidos mínimos para leer una relación. */
export const MIN_LECTURA = 6;
/** Una roja antes de este minuto cambia el partido. */
export const MINUTO_ROJA = 60;
/** Diferencia final de goles de un marcador muy abierto. */
export const GOLES_ABIERTO = 3;

export type EjeX = "posesion" | "ppda";
export type EjeY = "xg" | "remate";
export type Fuerza = "sin señal" | "débil" | "moderada" | "fuerte";

export type PuntoBalon = {
  partido: string;
  fecha: string;
  oponente: string;
  gf: number | null;
  gc: number | null;
  x: number;
  y: number;
  /** Minuto de la primera roja temprana, si la hubo. */
  roja: number | null;
  abierto: boolean;
};

export type Relacion = { n: number; r: number; fuerza: Fuerza; /** El intervalo del 95 % no incluye el cero. */ firme: boolean; a: number; b: number };

export type BalonYXg = {
  puntos: PuntoBalon[];
  medianaX: number;
  medianaY: number;
  /** Media de Y en los partidos por encima y por debajo de la mediana de X (los que caen justo en ella no cuentan). */
  mas: { n: number; y: number | null };
  menos: { n: number; y: number | null };
  relacion: Relacion | null;
  /** La misma, sin los partidos marcados (null si no hay marcados o quedan pocos). */
  limpia: Relacion | null;
  marcados: number;
};

const finito = (v: number | null | undefined): v is number => v != null && Number.isFinite(v);
const media = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);

function mediana(xs: number[]): number {
  const o = [...xs].sort((a, b) => a - b);
  const m = Math.floor(o.length / 2);
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
}

export function fuerzaDe(r: number): Fuerza {
  const f = Math.abs(r);
  return f < 0.3 ? "sin señal" : f < 0.5 ? "débil" : f < 0.7 ? "moderada" : "fuerte";
}

function relacionDe(ps: PuntoBalon[]): Relacion | null {
  const n = ps.length;
  if (n < MIN_LECTURA) return null;
  const mx = media(ps.map((p) => p.x))!;
  const my = media(ps.map((p) => p.y))!;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (const p of ps) {
    sxy += (p.x - mx) * (p.y - my);
    sxx += (p.x - mx) ** 2;
    syy += (p.y - my) ** 2;
  }
  if (!(sxx > 0) || !(syy > 0)) return null;
  const r = Math.max(-0.9999, Math.min(0.9999, sxy / Math.sqrt(sxx * syy)));
  const b = sxy / sxx;
  return { n, r, fuerza: fuerzaDe(r), firme: Math.abs(Math.atanh(r)) > 1.96 / Math.sqrt(n - 3), a: my - b * mx, b };
}

/** `rojas`: partido → minuto de su primera roja temprana. */
export function balonYXg(suyos: PartidoEquipo[], ejeX: EjeX, ejeY: EjeY, rojas: ReadonlyMap<string, number>): BalonYXg | null {
  const puntos = suyos.flatMap((p): PuntoBalon[] => {
    const x = ejeX === "posesion" ? valorDe(p.fila, "Poss%") : p.otra ? valorDe(p.otra, "PPDA") : null;
    const y = valorDe(p.fila, ejeY === "xg" ? "ExpG" : "·xGRemate");
    if (!finito(x) || !finito(y)) return [];
    const partido = String(p.fila.partido ?? "");
    return [
      {
        partido,
        fecha: p.fecha,
        oponente: p.rival,
        gf: p.gf,
        gc: p.gc,
        x,
        y,
        roja: rojas.get(partido) ?? null,
        abierto: p.gf != null && p.gc != null && Math.abs(p.gf - p.gc) >= GOLES_ABIERTO,
      },
    ];
  });
  if (!puntos.length) return null;
  const medianaX = mediana(puntos.map((p) => p.x));
  const arriba = puntos.filter((p) => p.x > medianaX).map((p) => p.y);
  const abajo = puntos.filter((p) => p.x < medianaX).map((p) => p.y);
  const limpios = puntos.filter((p) => p.roja == null && !p.abierto);
  return {
    puntos,
    medianaX,
    medianaY: mediana(puntos.map((p) => p.y)),
    mas: { n: arriba.length, y: media(arriba) },
    menos: { n: abajo.length, y: media(abajo) },
    relacion: relacionDe(puntos),
    limpia: limpios.length < puntos.length ? relacionDe(limpios) : null,
    marcados: puntos.length - limpios.length,
  };
}
