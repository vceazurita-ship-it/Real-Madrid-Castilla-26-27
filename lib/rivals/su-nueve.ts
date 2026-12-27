/**
 * SU 9: REMATADOR DE ÁREA O REFERENCIA AÉREA (Área del rival, 03/12/2026, idea de X).
 *
 * Dos fuentes, las dos ya en la app:
 *
 * - Wyscout (`/api/data-analisis`, esta temporada): todos los delanteros de la
 *   categoría con 450′ o más en un plano. Eje X, duelos aéreos ganados por 90
 *   («Duelos aéreos en los 90» × «Duelos aéreos ganados, %»); eje Y, xG sin
 *   penaltis por 90 ((xG − 0,76 × «Penaltis a favor») / minutos × 90) o goles
 *   sin penaltis por 90 («Goles, excepto los penaltis/90»). Su 9 = el
 *   delantero del rival con más minutos (se puede cambiar a otro suyo).
 * - Opta: sus remates de la temporada (`opta:remates`, sin penaltis), qué
 *   parte son de cabeza; y en sus últimos partidos con evento a evento
 *   (`opta:directo:<partido>`), los pases completados de su equipo que acaban
 *   en el área y los recibe él (`receptorId`): de dónde salen (córner, banda
 *   derecha o izquierda, frontal, balón largo o dentro del área).
 *
 * Y nuestro central que mejor gana por arriba (Wyscout, el Castilla): para
 * emparejarle. Funciones puras: ni una cifra de Opta ni de Wyscout aquí (el
 * repositorio es público).
 */

import type { FilaJugador } from "@/lib/data-analisis/leer";
import { casaNombre } from "@/lib/data-analisis/once";
import { puestoDe, valorDe, volumenDelPorcentaje } from "@/lib/data-analisis/individual";
import type { EventoDirecto, JugadorDirecto } from "@/lib/opta-directo-mapas";
import type { Remate } from "@/lib/opta-eventos";
import { mismoClub } from "@/lib/rivals/mismoClub";
import { zonaDe, type Zona } from "@/lib/rivals/por-arriba";

export const CASTILLA_WY = "Real Madrid Castilla";
/** Minutos para entrar en la referencia de la categoría. */
export const MINUTOS_NUEVE = 450;
/** xG que se resta por cada penalti lanzado. */
export const XG_PENALTI = 0.76;

const COL_AER_90 = "Duelos aéreos en los 90";
const COL_AER_PCT = "Duelos aéreos ganados, %";
const COL_GOLES_SP_90 = "Goles, excepto los penaltis/90";

export type PuntoNueve = {
  jugador: string;
  equipo: string;
  minutos: number;
  altura: number;
  /** Duelos aéreos ganados por 90. */
  aereos: number;
  /** % de duelos aéreos ganados. */
  aereosPct: number;
  npxg: number;
  npg: number;
  golesCabeza: number;
  poca: boolean;
};

const mediana = (v: number[]) => {
  if (!v.length) return 0;
  const s = [...v].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

function puntoDe(f: FilaJugador): PuntoNueve | null {
  if (f.minutos <= 0) return null;
  const aer90 = valorDe(f, COL_AER_90);
  const aerPct = valorDe(f, COL_AER_PCT);
  const xg = valorDe(f, "xG");
  if (aer90 === null || aerPct === null || xg === null) return null;
  const pens = valorDe(f, "Penaltis a favor") ?? 0;
  const npg = valorDe(f, COL_GOLES_SP_90);
  return {
    jugador: f.jugador,
    equipo: f.equipo,
    minutos: f.minutos,
    altura: f.altura,
    aereos: (aer90 * aerPct) / 100,
    aereosPct: aerPct,
    npxg: (Math.max(0, xg - XG_PENALTI * pens) / f.minutos) * 90,
    npg: npg ?? 0,
    golesCabeza: valorDe(f, "Goles de cabeza") ?? 0,
    poca: f.minutos < MINUTOS_NUEVE,
  };
}

const esDelantero = (f: FilaJugador) => f.temporada === "actual" && puestoDe(f.posicion) === "DEL";

export type PlanoNueve = {
  categoria: PuntoNueve[];
  suyos: PuntoNueve[];
  medianaAereos: number;
  medianaNpxg: number;
  medianaNpg: number;
};

/** Los delanteros de la categoría (450′+) y los del rival (cualquier minuto); null si no hay referencia. */
export function planoNueve(jugadores: FilaJugador[], equipo: string): PlanoNueve | null {
  const delRival = (f: FilaJugador) => mismoClub(f.equipo, equipo);
  const categoria = jugadores
    .filter((f) => esDelantero(f) && f.minutos >= MINUTOS_NUEVE && !delRival(f))
    .map(puntoDe)
    .filter((p): p is PuntoNueve => p !== null);
  if (categoria.length < 10) return null;
  const suyos = jugadores
    .filter((f) => esDelantero(f) && delRival(f) && f.minutos >= 90)
    .map(puntoDe)
    .filter((p): p is PuntoNueve => p !== null)
    .sort((a, b) => b.minutos - a.minutos);
  if (!suyos.length) return null;
  return {
    categoria,
    suyos,
    medianaAereos: mediana(categoria.map((p) => p.aereos)),
    medianaNpxg: mediana(categoria.map((p) => p.npxg)),
    medianaNpg: mediana(categoria.map((p) => p.npg)),
  };
}

/**
 * Todos los del rival con minutos esta temporada, de cualquier puesto (27/12/2026):
 * para casar al 9 de su once probable aunque Wyscout le ponga otro puesto o
 * tenga menos de 90′. Del que más minutos tiene al que menos.
 */
export function puntosDelRival(jugadores: FilaJugador[], equipo: string): PuntoNueve[] {
  return jugadores
    .filter((f) => f.temporada === "actual" && mismoClub(f.equipo, equipo))
    .map(puntoDe)
    .filter((p): p is PuntoNueve => p !== null)
    .sort((a, b) => b.minutos - a.minutos);
}

/** Los bloques del campograma que son de delantero centro; «dc» primero. */
export const BLOQUES_NUEVE = ["dc", "dci", "dcd"];

export type PerfilNueve = "rematador y referencia aérea" | "rematador de área" | "referencia aérea" | "ni lo uno ni lo otro";

/** Por encima o por debajo de la mediana de los delanteros en cada eje (el de remate, por xG sin penaltis). */
export function perfilNueve(p: PuntoNueve, plano: PlanoNueve): PerfilNueve {
  const remata = p.npxg >= plano.medianaNpxg;
  const arriba = p.aereos >= plano.medianaAereos;
  return remata && arriba ? "rematador y referencia aérea" : remata ? "rematador de área" : arriba ? "referencia aérea" : "ni lo uno ni lo otro";
}

/** Puesto (1 = el que más) de `p` entre la categoría y él. */
export function puestoEn(p: PuntoNueve, plano: PlanoNueve, k: "aereos" | "npxg" | "npg") {
  const todos = [...plano.categoria, p];
  return { puesto: todos.filter((o) => o[k] > p[k]).length + 1, de: todos.length };
}

/* --------------------------- nuestro central --------------------------- */

export type CentralNuestro = { jugador: string; minutos: number; altura: number; aereos: number; aereosPct: number };

/** Nuestros centrales por % de duelos aéreos ganados (con volumen), los de 450′ primero. */
export function centralesPorArriba(jugadores: FilaJugador[]): CentralNuestro[] {
  const nuestros = jugadores
    .filter((f) => f.temporada === "actual" && puestoDe(f.posicion) === "CEN" && f.equipo === CASTILLA_WY && f.minutos >= 90)
    .filter((f) => volumenDelPorcentaje(f, COL_AER_PCT).fiable)
    .map((f) => {
      const aer90 = valorDe(f, COL_AER_90);
      const pct = valorDe(f, COL_AER_PCT);
      if (aer90 === null || pct === null) return null;
      return { jugador: f.jugador, minutos: f.minutos, altura: f.altura, aereos: (aer90 * pct) / 100, aereosPct: pct };
    })
    .filter((c): c is CentralNuestro => c !== null);
  const fiables = nuestros.filter((c) => c.minutos >= MINUTOS_NUEVE);
  return (fiables.length ? fiables : nuestros).sort((a, b) => b.aereosPct - a.aereosPct || b.aereos - a.aereos);
}

/* ------------------------------ Opta ------------------------------ */

const esPenalti = (r: Remate) => r.situacion === "Penalty" || r.tipo === "PenaltyGoal";

export type RematesNueve = { optaId: string; nombre: string; remates: number; cabeza: number; golesCabeza: number; xgCabeza: number; goles: number };

/** Sus remates de la temporada sin penaltis (Opta), cruzando el nombre de Wyscout con los rematadores de su equipo. */
export function rematesDelNueve(remates: Remate[], teamId: string, nombreWy: string): RematesNueve | null {
  const suyos = remates.filter((r) => r.teamId === teamId && !esPenalti(r));
  const candidatos = [...new Map(suyos.map((r) => [r.tiradorId || r.tirador, { id: r.tiradorId, nombre: r.tirador }])).values()];
  const casado = casaNombre(nombreWy, candidatos, (c) => c.nombre);
  if (!casado) return null;
  const mios = suyos.filter((r) => (casado.id ? r.tiradorId === casado.id : r.tirador === casado.nombre));
  if (!mios.length) return null;
  const cab = mios.filter((r) => r.cuerpo === "Head");
  return {
    optaId: casado.id,
    nombre: casado.nombre,
    remates: mios.length,
    cabeza: cab.length,
    golesCabeza: cab.filter((r) => r.gol).length,
    xgCabeza: cab.reduce((a, r) => a + r.xG, 0),
    goles: mios.filter((r) => r.gol).length,
  };
}

/** De dónde sale el balón, con la banda partida en sus dos lados (y de Opta: 0 = banda derecha del que ataca). */
export type Origen = Exclude<Zona, "banda"> | "banda-d" | "banda-i";
export const ORIGENES: Origen[] = ["corner", "banda-d", "banda-i", "frontal", "largo", "area"];

export type BalonAlNueve = {
  partido: string;
  minuto: number;
  x: number;
  y: number;
  finX: number;
  finY: number;
  origen: Origen;
  /** Remató en los 3 s siguientes. */
  remato: boolean;
};

const AREA_X = 100 - (16.5 / 105) * 100;
const TIROS = new Set(["Goal", "Miss", "AttemptSaved", "Post"]);

/**
 * Los pases completados de su equipo que acaban en el área y recibe él, en
 * esos partidos. Su id en cada partido se busca por nombre en la alineación
 * (o por el de Opta si ya se tiene).
 */
export function balonesAlNueve(
  partidos: { partido: string; eventos: EventoDirecto[]; jugadores: JugadorDirecto[] }[],
  teamId: string,
  nombre: string,
  optaId: string,
): { balones: BalonAlNueve[]; partidos: number } {
  const balones: BalonAlNueve[] = [];
  let jugados = 0;
  for (const p of partidos) {
    const suyos = p.jugadores.filter((j) => j.teamId === teamId);
    const el = (optaId && suyos.find((j) => j.id === optaId)) || casaNombre(nombre, suyos, (j) => j.nombre);
    if (!el) continue;
    jugados += 1;
    p.eventos.forEach((e, i) => {
      if (e.tipo !== "Pass" || !e.ok || e.teamId !== teamId || e.receptorId !== el.id || e.finX == null || e.finY == null) return;
      if (e.finX < AREA_X || e.finY < 20.4 || e.finY > 79.6) return;
      const z = zonaDe(e);
      const origen: Origen = z === "banda" ? (e.y < 50 ? "banda-d" : "banda-i") : z;
      const remato = p.eventos.slice(i + 1, i + 8).some((o) => TIROS.has(o.tipo) && o.jugadorId === el.id && o.parte === e.parte && o.segundo - e.segundo <= 3);
      balones.push({ partido: p.partido, minuto: e.minuto, x: e.x, y: e.y, finX: e.finX, finY: e.finY, origen, remato });
    });
  }
  return { balones, partidos: jugados };
}
