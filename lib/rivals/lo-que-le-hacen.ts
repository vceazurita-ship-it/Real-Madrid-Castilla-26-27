/**
 * «LO QUE HACE / LO QUE LE HACEN» (Cómo juega, 27/12/2026, radar semanal h5,
 * aprobado por el analista). Los mismos mapas y cifras de un bloque, pero con
 * las acciones de los contrarios del rival en esos mismos partidos.
 *
 * El truco, sin datos nuevos: en el evento a evento de Opta cada acción lleva
 * su `teamId` y sus coordenadas van en el sentido de ataque de quien la hace
 * (x = 100, la portería contraria). Si en cada partido se cambian los dos
 * `teamId` entre sí (eventos y jugadores), la cuenta de siempre «para el
 * equipo T» pasa a ser la de lo que le hicieron a T, y con el sentido bien:
 * el contrario sigue atacando hacia x = 100, que es la portería de T. Se hace
 * en todos los partidos a la vez, así que la media de la liga también pasa a
 * ser «lo que le hacen a cada equipo» y la comparación sigue siendo justa.
 *
 * Para pintar, `gira` da la vuelta al campo (180°): el mapa de «lo que le
 * hacen» se ve desde la defensa del rival, con su portería en el mismo sitio
 * que en el mapa de «lo que hace» y su banda izquierda en el mismo lado.
 */

export type Vista = "hace" | "recibe";

export const VISTAS: { k: Vista; t: string }[] = [
  { k: "hace", t: "Lo que hace" },
  { k: "recibe", t: "Lo que le hacen" },
];

type ConEquipo = { teamId: string };

/** Los dos equipos de un partido: los dos `teamId` con más acciones (lo vacío no cuenta). */
function dosEquipos(eventos: readonly ConEquipo[]): [string, string] | null {
  const cuenta = new Map<string, number>();
  for (const e of eventos) if (e.teamId) cuenta.set(e.teamId, (cuenta.get(e.teamId) ?? 0) + 1);
  const ids = [...cuenta.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  return ids.length >= 2 ? [ids[0], ids[1]] : null;
}

/**
 * El partido con los dos equipos cambiados de nombre: lo que hizo A lleva el
 * `teamId` de B y al revés (también la lista de jugadores, para que «su
 * portero» sea el del contrario). Con un solo equipo en el partido, igual.
 */
export function cambiaBandos<P extends { eventos: ConEquipo[]; jugadores?: ConEquipo[] }>(p: P): P {
  const par = dosEquipos(p.eventos);
  if (!par) return p;
  const [a, b] = par;
  const otro = (t: string) => (t === a ? b : t === b ? a : t);
  return {
    ...p,
    eventos: p.eventos.map((e) => ({ ...e, teamId: otro(e.teamId) })),
    ...(p.jugadores ? { jugadores: p.jugadores.map((j) => ({ ...j, teamId: otro(j.teamId) })) } : {}),
  };
}

/** Según la vista, el partido tal cual o con los bandos cambiados. */
export const segunVista = <P extends { eventos: ConEquipo[]; jugadores?: ConEquipo[] }>(p: P, vista: Vista): P => (vista === "recibe" ? cambiaBandos(p) : p);

/** Un punto de Opta (0-100) visto desde la defensa del rival: 180° si es lo que le hacen. */
export const gira = (v: number, vista: Vista) => (vista === "recibe" ? 100 - v : v);
