/**
 * GOLES A BALÓN PARADO (19/12/2026) — el dato de /abp-goles.
 *
 * Petición del analista: «integrar la información de setpiecegoals.com en una
 * sección de ABP y que se actualice todas las semanas». Esa web sólo da las
 * cinco grandes ligas y su lista completa sale de una API que su robots.txt
 * cierra, así que el analista eligió montarlo con NUESTRAS fuentes: los
 * eventos de Wyscout que ya baja cada día `scripts/wyscout-abp-acciones.mjs`
 * (1.ª RFEF, LaLiga, Segunda, Premier, Champions y, desde hoy, Serie A,
 * Bundesliga y Ligue 1). `scripts/abp-acciones.cjs` deja cada gol a balón
 * parado en `public/data/abp-goles.json`, con el resumen oficial de YouTube
 * del partido cuando lo hay.
 *
 * Un gol a balón parado = remate a gol que nace de un córner, una falta
 * (lateral o directa), un saque de banda largo o un penalti, con la misma
 * regla que el resto del ABP de la app (`tipoDe` en el script). Los goles en
 * propia puerta no son remates del que marca y no entran.
 */

import type { TipoAccion } from "@/lib/abp-lab/acciones";

export type GolAbp = {
  /** Id del partido en Wyscout. */
  id: string;
  j: number | null;
  /** AAAA-MM-DD */
  f: string;
  min: number;
  parte: number;
  t: TipoAccion;
  eq: string;
  rival: string;
  /** Goleador y lanzador del saque. */
  rm?: string;
  lz?: string;
  xg?: number;
  cabeza?: boolean;
  saque?: [number, number];
  remate?: [number, number];
};

export type EquipoAbp = {
  pj: number;
  /** Goles del marcador a favor y en contra. */
  gt: number;
  gct: number;
  /** Remates y xG a balón parado, a favor y en contra. */
  r: number;
  xg: number;
  rc: number;
  xgc: number;
  /** Goles a balón parado por tipo, a favor y en contra. */
  g: Partial<Record<TipoAccion, number>>;
  gc: Partial<Record<TipoAccion, number>>;
};

export type CompeticionGoles = {
  slug: string;
  corto: string;
  nombre: string;
  partidos: number;
  golesTotales: number;
  /** Partido → título con marcador y, si lo hay, el resumen de YouTube (v) y su canal (c). */
  tabla: Record<string, { p: string; v?: string; c?: string }>;
  equipos: Record<string, EquipoAbp>;
  goles: GolAbp[];
};

export type AbpGoles = { generado: string; temporada: string; competiciones: CompeticionGoles[] };

export const TIPOS_GOL: { t: TipoAccion; texto: string }[] = [
  { t: "corner", texto: "Córner" },
  { t: "falta", texto: "Falta lateral" },
  { t: "directa", texto: "Falta directa" },
  { t: "banda", texto: "Saque de banda" },
  { t: "penalti", texto: "Penalti" },
];

export const textoTipo = (t: TipoAccion) => TIPOS_GOL.find((x) => x.t === t)?.texto ?? t;

/** Las cinco grandes ligas (lo que cubría setpiecegoals.com). */
export const CINCO_GRANDES = new Set(["laliga", "premier-league", "serie-a", "bundesliga", "ligue-1"]);

/** Nuestra categoría: el equipo enlaza a su ficha de rival. */
export const ES_CATEGORIA = (slug: string) => slug.startsWith("primera-rfef");

export const suma = (o: Partial<Record<TipoAccion, number>>, sinPenaltis = false) =>
  Object.entries(o).reduce((s, [t, n]) => (sinPenaltis && t === "penalti" ? s : s + (n ?? 0)), 0);

/** Cuántos de cada tipo en una lista de goles. */
export function porTipo(goles: GolAbp[]): Record<TipoAccion, number> {
  const r = { corner: 0, falta: 0, directa: 0, banda: 0, penalti: 0 } as Record<TipoAccion, number>;

  for (const g of goles) r[g.t] = (r[g.t] ?? 0) + 1;

  return r;
}

/** El resumen del partido en YouTube, o una búsqueda del gol si no hay resumen. */
export function videoDelGol(c: CompeticionGoles, g: GolAbp): { href: string; texto: string; titulo: string } {
  const v = c.tabla[g.id]?.v;

  if (v) return { href: `https://www.youtube.com/watch?v=${encodeURIComponent(v)}`, texto: "Resumen", titulo: `Resumen del partido en YouTube${c.tabla[g.id]?.c ? ` (${c.tabla[g.id]?.c})` : ""}: el gol, en el minuto ${g.min}` };

  const q = `${g.eq} ${g.rival} ${g.rm ?? ""} gol ${g.min}'`.replace(/\s+/g, " ").trim();

  return { href: `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`, texto: "Buscar", titulo: "Sin resumen oficial: busca el gol en YouTube" };
}

const dec = (v: number, n = 1) => v.toFixed(n).replace(".", ",");

export const formato = { dec };
