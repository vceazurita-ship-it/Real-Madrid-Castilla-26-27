/**
 * UNA SOLA VENTANA DE «ÚLTIMOS» EN LA FICHA (05/12/2026)
 *
 * Los expertos vieron «Últimos 5: 6,4» en Valoraciones, «los 3 últimos: 6,00»
 * en Tendencia y Área de mejora, y una «Progresión ▼0,2» (tres contra los tres
 * anteriores) al lado de una lectura «Mejora: de 5,0 a 6,1» (mitad contra
 * mitad). Cuatro ventanas para la misma pregunta. Desde aquí: los TRES últimos
 * partidos con nota frente a TODOS los anteriores, en todas partes.
 *
 * Funciones puras: ni estado ni fetch.
 */

/** Cuántos partidos son «los últimos» en toda la ficha individual. */
export const VENTANA_ULTIMOS = 3;

export type VentanaUltimos = {
  /** Partidos en la ventana (3, o menos si no hay tantos). */
  n: number;
  /** Media de los últimos. */
  ultimos: number;
  /** Partidos anteriores a la ventana. */
  nAnteriores: number;
  /** Media de los anteriores, o null si no hay ninguno. */
  anteriores: number | null;
  /** últimos − anteriores, o null si no hay con qué comparar. */
  delta: number | null;
};

const mediaDe = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);

/**
 * Los últimos `VENTANA_ULTIMOS` valores de una serie (en orden cronológico)
 * frente a todos los de antes. Null si la serie está vacía.
 */
export function ventanaUltimos(valores: number[], ventana = VENTANA_ULTIMOS): VentanaUltimos | null {
  const limpios = valores.filter((v) => Number.isFinite(v));
  if (!limpios.length) return null;
  const ult = limpios.slice(-ventana);
  const ant = limpios.slice(0, -ventana);
  const ultimos = mediaDe(ult);
  const anteriores = ant.length ? mediaDe(ant) : null;
  return {
    n: ult.length,
    ultimos,
    nAnteriores: ant.length,
    anteriores,
    delta: anteriores === null ? null : ultimos - anteriores,
  };
}

/** «Primera Federación. Jornada 14» → 14 (o null). */
export function jornadaDe(competicion: string): number | null {
  const m = /jornada\s*(\d+)/i.exec(competicion || "");
  return m ? Number(m[1]) : null;
}
