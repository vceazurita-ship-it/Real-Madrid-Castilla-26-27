/**
 * FRENTE A UN EQUIPO MEDIO (14/12/2026, jueces de la segunda vuelta).
 *
 * Vídeos de partidos decía «0,7 puntos por debajo de un equipo medio» y la
 * Clasificación «0,8 menos»: los dos restaban lo mismo (21 − 21,75), pero uno
 * redondeaba con `Math.round` sobre el negativo (−7,5 → −7) y el otro con
 * `toLocaleString` (0,75 → 0,8). Una sola cuenta para las dos pantallas: los
 * puntos de un equipo medio se redondean a un decimal, como se escriben
 * («21,8»), y la diferencia sale de lo escrito (21,8 − 21 = 0,8), con el
 * redondeo sobre el valor absoluto.
 */

const r1 = (v: number) => Math.sign(v) * Math.round(Math.abs(v) * 10) / 10;

export type FrenteAMedio = {
  /** Los puntos de un equipo medio en esos partidos, ya a un decimal. */
  medio: number;
  /** Nuestros puntos menos los suyos, a un decimal (negativo: por debajo). */
  dif: number;
};

/** `mediaPorPartido`: los puntos por partido de un equipo medio de la liga. */
export function frenteAEquipoMedio(puntos: number, mediaPorPartido: number, jugados: number): FrenteAMedio {
  const medio = r1(mediaPorPartido * jugados);
  return { medio, dif: r1(puntos - medio) };
}
