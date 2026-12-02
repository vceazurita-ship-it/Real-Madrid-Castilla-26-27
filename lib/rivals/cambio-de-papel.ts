/**
 * ¿HA CAMBIADO DE PAPEL? (02/12/2026, idea de X).
 *
 * Para cualquier jugador de campo de la ficha de /rivals: sus últimos 5
 * partidos (los que ha jugado) frente al RESTO de su temporada (sin esos 5),
 * en tres cifras por 90: toques en el área rival, remates y asistencias
 * esperadas (xA). Si llega al área bastante más que antes sale «Llega más al
 * área»; si bastante menos, «Juega más atrás». Pensado para el interior que
 * empieza a pisar el área y al que nuestro pivote tiene que seguir.
 *
 * La idea pedía también la parte de sus toques que da en el último tercio:
 * la descarga partido a partido de Opta de toda la categoría
 * (`opta:jugadores-partidos`) no trae los toques totales ni por tercios, así
 * que no se inventa: el mapa de cada tramo es el de sus remates
 * (`opta:remates`, con sitio), sin penaltis.
 *
 * Fuentes (Opta, mismas claves de partido):
 * - `opta:jugadores-partidos`: Min, TouchOpBox, ShtIncBl, xA de cada partido.
 * - `opta:partidos`: la fecha de cada partido, para saber cuáles son los últimos.
 * - `opta:remates`: dónde remata (x, y) en cada partido, para los mapas.
 */

import { num, type Celda } from "@/lib/opta";
import type { Remate } from "@/lib/opta-eventos";

type Fila = Record<string, Celda>;

export const PARTIDOS_PAPEL = 5;
/** Con menos minutos en los últimos 5 (dos partidos enteros), no se etiqueta. */
export const MINUTOS_ULTIMOS_PAPEL = 180;
/** Con menos minutos en el resto de la temporada, no hay con qué comparar. */
export const MINUTOS_RESTO_PAPEL = 270;
/** Sube o baja si cambia al menos este tanto por uno… */
export const CAMBIO_RELATIVO = 0.25;
/** …y además, por 90, al menos esto (para que dos toques sueltos no cuenten). */
export const CAMBIO_MINIMO = { area: 0.8, remates: 0.3 } as const;

export type TramoPapel = {
  partidos: number;
  minutos: number;
  area: number;
  remates: number;
  xa: number;
  area90: number;
  remates90: number;
  xa90: number;
  /** Sus remates del tramo, sin penaltis, con sitio (x 0-100 hacia la portería rival). */
  tiros: { x: number; y: number; xG: number }[];
};

export type EtiquetaPapel = "llega" | "atras" | "igual";

export const ETIQUETAS_PAPEL: Record<EtiquetaPapel, { texto: string; orden: string; color: string }> = {
  llega: {
    texto: "Llega más al área",
    orden: "En sus últimos partidos pisa el área bastante más que antes: que nuestro pivote le siga en la llegada y no quede libre en la frontal.",
    color: "#F87171",
  },
  atras: {
    texto: "Juega más atrás",
    orden: "En sus últimos partidos llega menos al área que en el resto del año: su peligro ahora está en la elaboración, no en la llegada.",
    color: "#60A5FA",
  },
  igual: {
    texto: "Mismo papel",
    orden: "Sus últimos partidos dicen lo mismo que el resto de su temporada.",
    color: "#94A3B8",
  },
};

export type CambioDePapel = {
  ultimos: TramoPapel;
  resto: TramoPapel;
  etiqueta: EtiquetaPapel | null;
  porque: string;
  desde: string;
  hasta: string;
};

const coma = (v: number, d = 2) => v.toFixed(d).replace(".", ",");
const esPenalti = (r: Remate) => r.tipo === "PenaltyGoal" || r.situacion === "Penalty";

type Partido = { min: number; area: number; remates: number; xa: number };

function tramo(ids: string[], porPartido: Map<string, Partido>, tiros: Remate[]): TramoPapel {
  const set = new Set(ids);
  let min = 0;
  let area = 0;
  let remates = 0;
  let xa = 0;
  for (const id of ids) {
    const p = porPartido.get(id);
    if (!p) continue;
    min += p.min;
    area += p.area;
    remates += p.remates;
    xa += p.xa;
  }
  const por90 = (v: number) => (min > 0 ? (v / min) * 90 : 0);
  return {
    partidos: ids.length,
    minutos: Math.round(min),
    area,
    remates,
    xa,
    area90: por90(area),
    remates90: por90(remates),
    xa90: por90(xa),
    tiros: tiros.filter((r) => set.has(r.partido)).map((r) => ({ x: r.x, y: r.y, xG: r.xG })),
  };
}

/** Cambia de verdad: un 25 % y un mínimo por 90, en el sentido dado. */
function cambia(ult: number, resto: number, minimo: number, sube: boolean): boolean {
  if (sube) return ult - resto >= minimo && ult >= resto * (1 + CAMBIO_RELATIVO);
  return resto - ult >= minimo && ult <= resto * (1 - CAMBIO_RELATIVO);
}

/**
 * Sus últimos 5 partidos jugados frente al resto de su temporada. `fechas`:
 * partido → AAAA-MM-DD (de `opta:partidos`, con respaldo en los remates).
 * `remates` es toda la categoría; los suyos se filtran por `tiradorId`.
 * `null` si no tiene partidos.
 */
export function cambioDePapel(
  playerId: string,
  jugadoresPartidos: Fila[],
  fechas: Map<string, string>,
  remates: Remate[],
): CambioDePapel | null {
  if (!playerId) return null;

  const porPartido = new Map<string, Partido>();
  for (const f of jugadoresPartidos) {
    if (String(f.playerId ?? "") !== playerId) continue;
    const m = num(f.Min) ?? 0;
    const id = String(f.partido ?? "");
    if (!id || m <= 0) continue;
    const p = porPartido.get(id) ?? { min: 0, area: 0, remates: 0, xa: 0 };
    p.min += m;
    p.area += num(f.TouchOpBox) ?? 0;
    p.remates += num(f.ShtIncBl) ?? 0;
    p.xa += num(f.xA) ?? 0;
    porPartido.set(id, p);
  }
  if (!porPartido.size) return null;

  const fecha = (id: string) => fechas.get(id) ?? "";
  const jugados = [...porPartido.keys()].sort((a, b) => fecha(a).localeCompare(fecha(b)) || a.localeCompare(b));
  const ultimosIds = jugados.slice(-PARTIDOS_PAPEL);
  const restoIds = jugados.slice(0, Math.max(0, jugados.length - PARTIDOS_PAPEL));
  const suyos = remates.filter((r) => r.tiradorId === playerId && !esPenalti(r));

  const ultimos = tramo(ultimosIds, porPartido, suyos);
  const resto = tramo(restoIds, porPartido, suyos);
  const desde = fecha(ultimosIds[0]);
  const hasta = fecha(ultimosIds[ultimosIds.length - 1]);

  let etiqueta: EtiquetaPapel | null = null;
  let porque: string;

  if (!restoIds.length) {
    porque = `Ha jugado ${jugados.length} ${jugados.length === 1 ? "partido" : "partidos"}: no hay resto de temporada con el que comparar sus últimos ${PARTIDOS_PAPEL}.`;
  } else if (resto.minutos < MINUTOS_RESTO_PAPEL) {
    porque = `${resto.minutos}′ en el resto de la temporada: con menos de ${MINUTOS_RESTO_PAPEL} no se compara.`;
  } else if (ultimos.minutos < MINUTOS_ULTIMOS_PAPEL) {
    porque = `${ultimos.minutos}′ en sus últimos ${ultimos.partidos} partidos: con menos de ${MINUTOS_ULTIMOS_PAPEL} no se etiqueta.`;
  } else {
    const subeArea = cambia(ultimos.area90, resto.area90, CAMBIO_MINIMO.area, true);
    const bajaArea = cambia(ultimos.area90, resto.area90, CAMBIO_MINIMO.area, false);
    const subeRem = cambia(ultimos.remates90, resto.remates90, CAMBIO_MINIMO.remates, true);
    const bajaRem = cambia(ultimos.remates90, resto.remates90, CAMBIO_MINIMO.remates, false);
    const cifras = `toques en el área/90 ${coma(ultimos.area90, 1)} en los últimos ${ultimos.partidos} y ${coma(resto.area90, 1)} en el resto; remates/90 ${coma(ultimos.remates90)} y ${coma(resto.remates90)}`;
    if ((subeArea && !bajaRem) || (subeRem && !bajaArea)) {
      etiqueta = "llega";
      porque = `${cifras}: pisa el área más que en el resto del año.`;
    } else if ((bajaArea && !subeRem) || (bajaRem && !subeArea)) {
      etiqueta = "atras";
      porque = `${cifras}: llega menos que en el resto del año.`;
    } else {
      etiqueta = "igual";
      porque = `${cifras}.`;
    }
  }

  return { ultimos, resto, etiqueta, porque, desde, hasta };
}
