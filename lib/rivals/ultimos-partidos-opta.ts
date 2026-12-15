/**
 * LA MISMA BASE PARA «CARAS NUEVAS» Y «QUIÉN CREA LA AMENAZA» (/rivals,
 * 15/12/2026, jueces de fútbol).
 *
 * Las dos daban minutos distintos para el mismo jugador («967′ en 11 de 12»
 * frente a «877′ en 10 de 12»): Caras nuevas contaba sus 12 últimos partidos
 * de `opta:partidos` con los minutos de `opta:jugadores-partidos`, y la
 * amenaza, los 12 últimos que tenían evento a evento, con los minutos del
 * directo. Ahora las dos leen de aquí: los mismos 12 partidos (los últimos del
 * equipo en `opta:partidos`, por fecha) y los mismos minutos
 * (`opta:jugadores-partidos`).
 */

import { num, type Celda } from "@/lib/opta";

type Fila = Record<string, Celda>;

/** Cuántos de sus últimos partidos de Opta forman la base. */
export const ULTIMOS_PARTIDOS_OPTA = 12;

/** Por debajo de estos minutos en la base, su «por 90′» es tendencia, no fortaleza (15/12/2026, jueces). */
export const MINUTOS_TENDENCIA = 540;

export type MinutosBase = { playerId: string; jugador: string; minutos: number; jugados: number; titular: number };

export type BaseOpta = {
  /** Los partidos de la base, del más reciente al más antiguo. */
  ids: string[];
  /** Cuántos son (puede ser menos de 12 si el equipo lleva menos). */
  de: number;
  /** La fecha (AAAA-MM-DD) del último partido de la base. */
  ultimo: string;
  porJugador: Map<string, MinutosBase>;
};

/** Todos sus partidos de `opta:partidos`, del más reciente al más antiguo (con la fecha). */
export function partidosDelEquipo(teamId: string, partidos: Fila[]): { partido: string; fecha: string }[] {
  const fechaDe = new Map<string, string>();
  for (const f of partidos) {
    if (String(f.teamId ?? "") !== teamId) continue;
    const id = String(f.partido ?? "");
    const fecha = String(f.fecha ?? "").slice(0, 10);
    if (id && fecha) fechaDe.set(id, fecha);
  }
  return [...fechaDe.entries()]
    .sort((a, b) => b[1].localeCompare(a[1]) || b[0].localeCompare(a[0]))
    .map(([partido, fecha]) => ({ partido, fecha }));
}

/** Minutos, partidos jugados y titularidades de cada jugador del equipo en esos partidos (`opta:jugadores-partidos`). */
export function minutosEnPartidos(teamId: string, ids: string[], jugPartidos: Fila[]): Map<string, MinutosBase> {
  const dentro = new Set(ids);
  const porJugador = new Map<string, MinutosBase>();
  for (const f of jugPartidos) {
    if (String(f.teamId ?? "") !== teamId || !dentro.has(String(f.partido ?? ""))) continue;
    const id = String(f.playerId ?? "");
    const min = num(f.Min) ?? 0;
    if (!id || !(min > 0)) continue;
    const a = porJugador.get(id) ?? { playerId: id, jugador: "", minutos: 0, jugados: 0, titular: 0 };
    if (f.jugador) a.jugador = String(f.jugador);
    a.minutos += min;
    a.jugados += 1;
    if (num(f.GS) === 1) a.titular += 1;
    porJugador.set(id, a);
  }
  for (const a of porJugador.values()) {
    a.minutos = Math.round(a.minutos);
    if (!a.jugador) a.jugador = a.playerId;
  }
  return porJugador;
}

/** La base común: sus últimos `n` partidos de Opta y lo que jugó cada uno en ellos. */
export function ultimosPartidosOpta(teamId: string, partidos: Fila[], jugPartidos: Fila[], n = ULTIMOS_PARTIDOS_OPTA): BaseOpta {
  const ultimos = partidosDelEquipo(teamId, partidos).slice(0, n);
  const ids = ultimos.map((p) => p.partido);
  return { ids, de: ids.length, ultimo: ultimos[0]?.fecha ?? "", porJugador: minutosEnPartidos(teamId, ids, jugPartidos) };
}
