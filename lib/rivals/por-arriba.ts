/**
 * POR ARRIBA: LO QUE ENCAJA DE CABEZA (Scout colectivo, 03/12/2026, idea de X).
 *
 * Dos fuentes de Opta, las dos ya en Supabase:
 *
 * - `opta:remates` (toda la temporada, por `rematesDe`): los remates que LE
 *   HACEN al equipo (`rivalId` = él), sin penaltis, separados por la parte del
 *   cuerpo (`ShotBodyPart`: Head = cabeza; pie derecho o izquierdo = pie; el
 *   resto, otra). Cuántos, su xG y los goles; qué parte del total son, y lo
 *   mismo de cada equipo de su liga para la media.
 * - `opta:directo:<partido>` (sus últimos partidos con evento a evento): cada
 *   cabezazo que le hacen se busca en el evento a evento (mismo partido y
 *   parte, ±3 s y ±4 de x) y de ahí sale de dónde nace el balón (el último
 *   pase del que remata en los 10 s de antes) y qué defensor suyo disputó el
 *   duelo aéreo en esa jugada (el `Aerial` suyo más cercano al remate entre el
 *   pase y el remate, +1 s). Si remataron de cabeza, ese duelo lo perdió.
 *
 * Coordenadas de Opta, desde quien remata: x 0-100 hacia la portería (105 m),
 * y 0-100 (0 = su banda derecha; 68 m). Funciones puras: ni una cifra de Opta
 * aquí (el repositorio es público).
 */

import type { Remate } from "@/lib/opta-eventos";
import { esCorner, type EventoDirecto, type JugadorDirecto } from "@/lib/opta-directo-mapas";

export type Cuerpo = "cabeza" | "pie" | "otra";
export const CUERPOS: Cuerpo[] = ["cabeza", "pie", "otra"];

export const cuerpoDe = (r: Pick<Remate, "cuerpo">): Cuerpo =>
  r.cuerpo === "Head" ? "cabeza" : r.cuerpo === "Right Foot" || r.cuerpo === "Left Foot" ? "pie" : "otra";

const esPenalti = (r: Remate) => r.situacion === "Penalty" || r.tipo === "PenaltyGoal";

/** Partidos más recientes con evento a evento que se leen para el mapa. */
export const MAX_PARTIDOS_MAPA = 8;
/** Con menos partidos no se compara al equipo. */
export const MIN_PARTIDOS = 5;
/** Ventana para buscar el pase que nace el balón. */
export const VENTANA_PASE_S = 10;

export type ParteCuerpo = { remates: number; xg: number; goles: number };

export type ResumenArriba = {
  partidos: number;
  total: ParteCuerpo;
  porCuerpo: Record<Cuerpo, ParteCuerpo>;
  /** Tanto por uno de sus remates en contra que son de cabeza. */
  pctCabeza: number;
  /** Tanto por uno del xG en contra que es de cabeza. */
  pctXgCabeza: number;
  cabezaPorPartido: number;
  xgCabezaPorPartido: number;
  golesCabezaPorPartido: number;
  xgPorPartido: number;
  /** xG medio de cada cabezazo que le hacen. */
  xgPorCabezazo: number;
};

const vacio = (): ParteCuerpo => ({ remates: 0, xg: 0, goles: 0 });

/** Partidos de cada equipo en los remates (como rematador o como rematado). */
export function partidosPorEquipo(remates: Remate[]): Map<string, Set<string>> {
  const m = new Map<string, Set<string>>();
  for (const r of remates) {
    for (const t of [r.teamId, r.rivalId]) {
      if (!t) continue;
      if (!m.has(t)) m.set(t, new Set());
      m.get(t)!.add(r.partido);
    }
  }
  return m;
}

/** Su liga: los equipos que se han cruzado con él o con sus rivales (tres vueltas, como «Balón a la espalda»). */
export function ligaDe(remates: Remate[], teamId: string): Set<string> {
  const liga = new Set([teamId]);
  for (let vuelta = 0; vuelta < 3; vuelta++) {
    for (const r of remates) {
      if (!r.teamId || !r.rivalId) continue;
      if (liga.has(r.teamId) || liga.has(r.rivalId)) {
        liga.add(r.teamId);
        liga.add(r.rivalId);
      }
    }
  }
  return liga;
}

/** Lo que le rematan a `teamId`, por parte del cuerpo, sin penaltis. */
export function resumeEnContra(remates: Remate[], teamId: string, partidos: number): ResumenArriba | null {
  if (!partidos) return null;
  const porCuerpo = Object.fromEntries(CUERPOS.map((c) => [c, vacio()])) as Record<Cuerpo, ParteCuerpo>;
  const total = vacio();
  for (const r of remates) {
    if (r.rivalId !== teamId || esPenalti(r)) continue;
    const c = porCuerpo[cuerpoDe(r)];
    for (const p of [c, total]) {
      p.remates += 1;
      p.xg += r.xG;
      if (r.gol) p.goles += 1;
    }
  }
  if (!total.remates) return null;
  const cab = porCuerpo.cabeza;
  return {
    partidos,
    total,
    porCuerpo,
    pctCabeza: cab.remates / total.remates,
    pctXgCabeza: total.xg ? cab.xg / total.xg : 0,
    cabezaPorPartido: cab.remates / partidos,
    xgCabezaPorPartido: cab.xg / partidos,
    golesCabezaPorPartido: cab.goles / partidos,
    xgPorPartido: total.xg / partidos,
    xgPorCabezazo: cab.remates ? cab.xg / cab.remates : 0,
  };
}

export const media = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);

export type MediaLiga = {
  equipos: number;
  pctCabeza: number;
  pctXgCabeza: number;
  cabezaPorPartido: number;
  xgCabezaPorPartido: number;
  golesCabezaPorPartido: number;
  xgPorPartido: number;
  xgPorCabezazo: number;
};

export function mediaLiga(otros: ResumenArriba[]): MediaLiga {
  const m = (k: keyof Omit<MediaLiga, "equipos">) => media(otros.map((r) => r[k]));
  return {
    equipos: otros.length,
    pctCabeza: m("pctCabeza"),
    pctXgCabeza: m("pctXgCabeza"),
    cabezaPorPartido: m("cabezaPorPartido"),
    xgCabezaPorPartido: m("xgCabezaPorPartido"),
    golesCabezaPorPartido: m("golesCabezaPorPartido"),
    xgPorPartido: m("xgPorPartido"),
    xgPorCabezazo: m("xgPorCabezazo"),
  };
}

export type Veredicto = "sufre por arriba" | "encaja, pero no por arriba" | "seguro por arriba" | "como la liga";

/**
 * Sufre por arriba: el xG de cabeza que encaja por partido o la parte de su xG
 * en contra que es de cabeza, un 20 % o más por encima de la liga. Si encaja
 * mucho (xG en contra +15 %) sin que la cabeza pese más que en la liga, el que
 * «sólo encaja mucho». Seguro: las dos, un 20 % o más por debajo.
 */
export function veredicto(r: ResumenArriba, liga: MediaLiga): Veredicto {
  const pXg = liga.xgCabezaPorPartido ? r.xgCabezaPorPartido / liga.xgCabezaPorPartido : 1;
  const pPct = liga.pctXgCabeza ? r.pctXgCabeza / liga.pctXgCabeza : 1;
  const pTot = liga.xgPorPartido ? r.xgPorPartido / liga.xgPorPartido : 1;
  if ((pXg >= 1.2 && pPct >= 1) || (pPct >= 1.2 && pXg >= 1)) return "sufre por arriba";
  if (pTot >= 1.15 && pPct <= 1) return "encaja, pero no por arriba";
  if (pXg <= 0.8 && pPct <= 0.8) return "seguro por arriba";
  return "como la liga";
}

/* ------------------------- el mapa de los centros ------------------------- */

export type Zona = "corner" | "banda" | "frontal" | "largo" | "area";
export const ZONAS: Zona[] = ["corner", "banda", "frontal", "largo", "area"];
export type Fase = "jugada" | "parado";

/** Ancho del área en y de Opta (40,32 m de 68). */
const AREA_Y = { y0: 20.4, y1: 79.6 };
/** Frontal del área: x de Opta a 16,5 m de la línea de gol. */
const AREA_X = 100 - (16.5 / 105) * 100;
/** Balón largo: sale de antes de los últimos 40 m. */
const LARGO_X = 100 - (40 / 105) * 100;

export function zonaDe(pase: EventoDirecto): Zona {
  if (esCorner(pase)) return "corner";
  if (pase.x < LARGO_X) return "largo";
  if (pase.y < AREA_Y.y0 || pase.y > AREA_Y.y1) return "banda";
  return pase.x < AREA_X ? "frontal" : "area";
}

const JUGADA = new Set(["Open play", "Fastbreak/Counter", ""]);
export const faseDe = (r: Pick<Remate, "situacion">): Fase => (JUGADA.has(r.situacion) ? "jugada" : "parado");

export type Cabezazo = {
  partido: string;
  minuto: number;
  parte: number;
  x: number;
  y: number;
  xg: number;
  gol: boolean;
  fase: Fase;
  situacion: string;
  tirador: string;
  /** El pase del que nace (null si no se encuentra en el evento a evento). */
  origen: { x: number; y: number } | null;
  zona: Zona | null;
  /** Su defensor en el duelo aéreo de esa jugada ("" si Opta no lo registra). */
  defensor: string;
};

const TIROS = new Set(["Goal", "Miss", "AttemptSaved", "Post"]);

export type PartidoArriba = { partido: string; eventos: EventoDirecto[]; jugadores: JugadorDirecto[] };

/**
 * Los cabezazos que le hacen a `teamId` en esos partidos, cada uno con su
 * origen y su defensor. `remates` = los de cabeza en su contra (de
 * `opta:remates`); los que no se encuentran en el evento a evento no salen.
 */
export function cabezazosConOrigen(remates: Remate[], partidos: PartidoArriba[], teamId: string): Cabezazo[] {
  const porPartido = new Map(partidos.map((p) => [p.partido, p]));
  const salida: Cabezazo[] = [];
  for (const r of remates) {
    const p = porPartido.get(r.partido);
    if (!p) continue;
    const ev = p.eventos;
    let iTiro = -1;
    let mejor = Infinity;
    ev.forEach((e, i) => {
      if (!TIROS.has(e.tipo) || e.teamId === teamId || e.parte !== r.parte) return;
      const dt = Math.abs(e.segundo - r.segundo);
      if (dt > 3 || Math.abs(e.x - r.x) > 4) return;
      const d = dt + Math.abs(e.x - r.x) / 10;
      if (d < mejor) {
        mejor = d;
        iTiro = i;
      }
    });
    if (iTiro < 0) continue;
    const tiro = ev[iTiro];
    let pase: EventoDirecto | null = null;
    let iPase = iTiro;
    for (let k = iTiro - 1; k >= 0 && k >= iTiro - 40; k--) {
      const o = ev[k];
      if (o.parte !== tiro.parte || tiro.segundo - o.segundo > VENTANA_PASE_S) break;
      if (o.teamId === tiro.teamId && o.tipo === "Pass") {
        pase = o;
        iPase = k;
        break;
      }
    }
    /* El duelo aéreo suyo más cercano al remate, entre el pase y el remate (+1 s). */
    let defensorId = "";
    let cerca = Infinity;
    for (let k = iPase; k < ev.length; k++) {
      const o = ev[k];
      if (o.parte !== tiro.parte || o.segundo - tiro.segundo > 1) break;
      if (o.tipo !== "Aerial" || o.teamId !== teamId) continue;
      const d = Math.abs(tiro.segundo - o.segundo);
      if (d <= cerca) {
        cerca = d;
        defensorId = o.jugadorId;
      }
    }
    const defensor = defensorId ? p.jugadores.find((j) => j.id === defensorId)?.nombre ?? "" : "";
    salida.push({
      partido: r.partido,
      minuto: r.minuto,
      parte: r.parte,
      x: r.x,
      y: r.y,
      xg: r.xG,
      gol: r.gol,
      fase: faseDe(r),
      situacion: r.situacion,
      tirador: r.tirador,
      origen: pase ? { x: pase.x, y: pase.y } : null,
      zona: pase ? zonaDe(pase) : null,
      defensor,
    });
  }
  return salida;
}

/** Quién de los suyos sale más veces perdiendo el duelo aéreo, de más a menos. */
export function defensoresQuePierden(cs: Cabezazo[]): { nombre: string; veces: number; goles: number; xg: number }[] {
  const m = new Map<string, { nombre: string; veces: number; goles: number; xg: number }>();
  for (const c of cs) {
    if (!c.defensor) continue;
    const a = m.get(c.defensor) ?? { nombre: c.defensor, veces: 0, goles: 0, xg: 0 };
    a.veces += 1;
    a.xg += c.xg;
    if (c.gol) a.goles += 1;
    m.set(c.defensor, a);
  }
  return [...m.values()].sort((a, b) => b.veces - a.veces || b.xg - a.xg);
}
