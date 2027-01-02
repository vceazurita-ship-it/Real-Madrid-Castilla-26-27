/*
|--------------------------------------------------------------------------
| MD+1 Y MD+2: QUIÉN RECUPERA Y QUIÉN COMPENSA (02/01/2027, idea de X
| 2126262767661289537-1)
|--------------------------------------------------------------------------
|
| En la sesión de después del partido (MD+1, y MD+2 si el siguiente no está a
| dos días o menos) la plantilla se parte en tres: los que jugaron mucho
| RECUPERAN, los que jugaron poco COMPENSAN y el resto hace la SESIÓN COMPLETA.
|
| La regla (se enseña en el ⓘ de /training):
| - 60′ o más en el último partido → recupera.
| - Menos de 30′ en el último → compensa.
| - Entre 30′ y 59′: si suma 180′ o más en los tres últimos partidos (dos
|   completos de tres) → recupera; si no, sesión completa.
|
| Los minutos salen de Valoraciones (`/api/ratings/load`), que rellena Opta
| cada noche (BeSoccer de reserva): un partido cuenta si algún jugador tiene
| minutos apuntados. El estado del día en la sesión manda: sólo ÓPTIMO y
| SANCIONADO entran solos en los grupos; lesionados, tocados, en
| reincorporación o con control de carga se quedan fuera del reparto
| automático (se les puede meter con un toque). Los porteros llevan su
| registro aparte y tampoco entran solos.
|
| Puro: sin reloj ni red.
*/

import { mdDelCalendario } from "@/lib/microciclo/semana-de-hoy";
import type { RatingsSeason } from "@/lib/ratings/types";

export type Grupo = "recupera" | "completa" | "compensa";
export type Sitio = Grupo | "fuera";

export const GRUPOS: { k: Grupo; nombre: string; color: string }[] = [
  { k: "recupera", nombre: "Recupera", color: "#4F8FE8" },
  { k: "completa", nombre: "Sesión completa", color: "#1B9E77" },
  { k: "compensa", nombre: "Compensa", color: "#E8772E" },
];

export const UMBRAL_RECUPERA = 60;
export const UMBRAL_COMPENSA = 30;
export const UMBRAL_ACUMULADO = 180;
export const PARTIDOS_ACUMULADO = 3;

/** Estados de la sesión con los que el jugador entra solo en el reparto. */
export const ENTRAN_SOLOS = new Set(["ÓPTIMO", "SANCIONADO"]);
/** Estados con los que entrena pero con su propio plan: fuera del reparto automático. */
export const CON_SU_PLAN = new Set(["TOCADO", "LESIONADO", "REINCORPORACIÓN", "CONTROL DE CARGA"]);

export const CLAVE_DOC_RECUPERACION = "training:recuperacion";

/** Lo que se manda a /jugadores-sesion: nombres (y apodos) por grupo. */
export type EnvioReparto = {
  en: string;
  md: string;
  grupos: Record<Grupo, { nombre: string; apodo?: string; motivo: string }[]>;
};

export type DiaRecuperacion = {
  /** Lo movido a mano: id de jugador → sitio. Lo que no está, lo decide la regla. */
  cambios: Record<string, Sitio>;
  envio?: EnvioReparto;
};

export type DocRecuperacion = { dias: Record<string, DiaRecuperacion> };

export const DOC_RECUPERACION_VACIO: DocRecuperacion = { dias: {} };

export type PartidoMinutos = { id: string; fecha: string; rival: string; minutos: Record<string, number> };

/** Los partidos con minutos apuntados, anteriores a `fecha`, del más reciente al más viejo. */
export function partidosAntesDe(season: RatingsSeason | null, fecha: string): PartidoMinutos[] {
  if (!season) return [];
  const ocultos = new Set(season.ocultos ?? []);
  return Object.entries(season.matches)
    .filter(([id, r]) => !ocultos.has(id) && r?.match?.date && r.match.date < fecha)
    .map(([id, r]) => ({
      id,
      fecha: r.match.date,
      rival: r.match.opponent,
      minutos: Object.fromEntries(Object.entries(r.players ?? {}).map(([pid, p]) => [pid, Number(p?.minutes) || 0])),
    }))
    .filter((p) => Object.values(p.minutos).some((m) => m > 0))
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
}

/** «MD+1», «MD+2» o lo que toque (el MD de los calendarios), con las fechas de partido conocidas. */
export function mdDeLaSesion(fecha: string, fechasPartido: Iterable<string>) {
  return mdDelCalendario(fecha, fechasPartido);
}

export const esDiaDeRecuperar = (md: string) => md === "MD+1" || md === "MD+2";

export type Propuesta = { sitio: Sitio; motivo: string; ultimo: number; acumulado: number };

const ordinal = (n: number) => `${n}.º`;

/** El grupo que propone la regla para un jugador, con el motivo en palabras. */
export function propone(idJugador: string, estado: string, esPortero: boolean, partidos: PartidoMinutos[]): Propuesta {
  const tres = partidos.slice(0, PARTIDOS_ACUMULADO);
  const mins = tres.map((p) => p.minutos[idJugador] ?? 0);
  const ultimo = mins[0] ?? 0;
  const acumulado = mins.reduce((s, m) => s + m, 0);
  const base = { ultimo, acumulado };

  if (esPortero) return { ...base, sitio: "fuera", motivo: "Portero: va con su entrenador" };
  if (CON_SU_PLAN.has(estado)) return { ...base, sitio: "fuera", motivo: `${estado.charAt(0)}${estado.slice(1).toLowerCase()}: con su plan` };
  if (!ENTRAN_SOLOS.has(estado)) return { ...base, sitio: "fuera", motivo: estado.toLowerCase() };
  if (!tres.length) return { ...base, sitio: "completa", motivo: "Sin minutos apuntados" };

  /* Seguidos de 85′ o más, desde el último hacia atrás (en todos los partidos con minutos). */
  let seguidos = 0;
  for (const p of partidos) {
    if ((p.minutos[idJugador] ?? 0) >= 85) seguidos += 1;
    else break;
  }
  const enTres = `${acumulado}′ en los ${tres.length} últimos`;

  if (ultimo >= UMBRAL_RECUPERA) {
    return { ...base, sitio: "recupera", motivo: seguidos >= 2 ? `${ultimo}′, ${ordinal(seguidos)} seguido completo` : `${ultimo}′ en el último · ${enTres}` };
  }
  if (ultimo < UMBRAL_COMPENSA) {
    return { ...base, sitio: "compensa", motivo: ultimo === 0 ? `No jugó el último · ${enTres}` : `${ultimo}′ en el último · ${enTres}` };
  }
  if (acumulado >= UMBRAL_ACUMULADO) return { ...base, sitio: "recupera", motivo: `${ultimo}′, pero ${enTres}` };
  return { ...base, sitio: "completa", motivo: `${ultimo}′ en el último · ${enTres}` };
}

/** El siguiente sitio con un toque: los tres grupos en rueda; quien empezó fuera, pasa también por «fuera». */
export function siguienteSitio(actual: Sitio, auto: Sitio): Sitio {
  const rueda: Sitio[] = auto === "fuera" ? ["fuera", "recupera", "completa", "compensa"] : ["recupera", "completa", "compensa"];
  const i = rueda.indexOf(actual);
  return rueda[(i + 1) % rueda.length] ?? rueda[0];
}

/** Sólo se guardan los días de los últimos 60 (el documento no crece sin fin). */
export function podaDias(dias: Record<string, DiaRecuperacion>, fecha: string): Record<string, DiaRecuperacion> {
  const tope = new Date(Date.parse(`${fecha}T12:00:00Z`) - 60 * 86_400_000).toISOString().slice(0, 10);
  return Object.fromEntries(Object.entries(dias).filter(([f]) => f >= tope));
}
