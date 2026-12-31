/**
 * RECORTE DE PARTIDOS DEL RIVAL (30/12/2026, el analista: «que en cómo juega el
 * equipo podamos filtrar la temporada entera o desde el cambio del último
 * entrenador, todos los datos»).
 *
 * Cómo juega tiene unos treinta bloques y cada uno carga lo suyo por el nombre
 * del equipo. En vez de tocarlos uno a uno, la pantalla pone un contexto
 * `{ equipo, desde }` y los cargadores comunes lo aplican al dar los datos:
 *
 * - `useDocsOpta`: el archivo de partidos (`opta:directo:archivo`) y la tabla
 *   partido a partido (`opta:partidos`). De ellos salen los ids de evento a
 *   evento, así que los bloques de eventos quedan recortados solos.
 * - `useOpta` (app/opta/_piezas): la misma tabla partido a partido.
 * - Los que leen Wyscout (`/api/data-analisis`): sus filas por partido.
 *
 * Sólo se quitan los partidos DE ESE EQUIPO anteriores a `desde`, enteros (las
 * dos filas, la suya y la del contrario, para que «lo que le hacen» cuadre). La
 * liga de referencia no cambia: los demás conservan sus partidos salvo el que
 * jugaron contra él antes del cambio, que es ruido para un percentil.
 *
 * Fuera de Cómo juega no hay contexto y nada cambia.
 */
import { createContext, useContext } from "react";
import { mismoClub } from "@/lib/rivals/mismoClub";

export type Recorte = {
  equipo: string;
  /** AAAA-MM-DD, primer día que cuenta ("" = desde el principio). */
  desde: string;
  /** AAAA-MM-DD, primer día que YA NO cuenta (31/12/2026: el tramo de los anteriores, sin el último). */
  hasta?: string;
  /** Ids de Opta de sus partidos anteriores (para las tablas que no traen fecha: jugadores, remates…). */
  fuera: ReadonlySet<string>;
  /** El entrenador y sus partidos, para que cada bloque diga de qué tramo habla (31/12/2026). */
  nombre?: string;
  /** «con Luis Blanco» o «antes de Luis Blanco»: lo que dicen los bloques y los capítulos. */
  etiqueta?: string;
  partidos?: number;
} | null;

export const RecorteContexto = createContext<Recorte>(null);

export const useRecorte = () => useContext(RecorteContexto);

/**
 * De qué tramo habla un bloque (31/12/2026, el analista leyó «13 remates en la
 * temporada» con el filtro puesto): «en la temporada» sin recorte y «con Luis
 * Blanco» con él. `deLa` para «de la temporada».
 */
export function useTramo() {
  const r = useRecorte();
  const con = r ? r.etiqueta || `con ${r.nombre || "su entrenador"}` : "";
  return { recorte: r, en: r ? con : "en la temporada", deLa: r ? con : "de la temporada", esta: r ? con : "esta temporada", toda: r ? con : "en toda la temporada" };
}

/** «2026-11-03 19:30:00» o «2026-11-03» → «2026-11-03». */
const dia = (f: unknown) => String(f ?? "").slice(0, 10);

/** ¿Este día cae fuera del tramo? */
export function fueraDelTramo(r: Recorte, fecha: unknown): boolean {
  if (!r) return false;
  const d = dia(fecha);
  if (!d) return false;
  return (!!r.desde && d < r.desde) || (!!r.hasta && d >= r.hasta);
}

/** ¿Este partido se queda fuera? (es del equipo y cae fuera del tramo). */
export function fueraDelRecorte(r: Recorte, fecha: unknown, equipos: unknown[]): boolean {
  if (!r || !fueraDelTramo(r, fecha)) return false;
  return equipos.some((e) => typeof e === "string" && e && mismoClub(e, r.equipo));
}

type Tabla = { cols: string[]; filas: unknown[][] };

/** Una tabla de Opta con columna `partido`, sin los partidos recortados (por id y, si trae fecha y equipo, también por fecha). */
export function recortaTabla<T extends Tabla | null | undefined>(r: Recorte, t: T): T {
  if (!r || !t || !Array.isArray(t.cols) || !Array.isArray(t.filas)) return t;
  const iP = t.cols.indexOf("partido");
  const iF = t.cols.indexOf("fecha");
  const iE = t.cols.indexOf("equipo");
  if (iP < 0) return t;
  const fuera = new Set<string>(r.fuera);
  if (iF >= 0 && iE >= 0) for (const f of t.filas) if (fueraDelRecorte(r, f[iF], [f[iE]])) fuera.add(String(f[iP]));
  if (!fuera.size) return t;
  return { ...t, filas: t.filas.filter((f) => !fuera.has(String(f[iP]))) } as T;
}

type Archivo = { partidos?: { partido?: string; fecha?: string; equipos?: string[] }[] };

/** El archivo de partidos del directo, sin los recortados. */
export function recortaArchivo<T extends Archivo | null | undefined>(r: Recorte, a: T): T {
  if (!r || !a || !Array.isArray(a.partidos)) return a;
  const partidos = a.partidos.filter((p) => !(p?.partido && r.fuera.has(p.partido)) && !fueraDelRecorte(r, p?.fecha, p?.equipos ?? []));
  return partidos.length === a.partidos.length ? a : ({ ...a, partidos } as T);
}

/** Filas de Wyscout (una por equipo y partido: equipo, rival, fecha). */
export function recortaFilas<T extends { fecha: string; equipo: string; rival?: string }>(r: Recorte, filas: T[]): T[] {
  if (!r) return filas;
  return filas.filter((f) => !fueraDelRecorte(r, f.fecha, [f.equipo, f.rival ?? ""]));
}

/** Los ids de sus partidos fuera del tramo, desde el archivo del directo. */
export function idsFuera(archivo: Archivo | null | undefined, equipo: string, desde: string, hasta?: string): Set<string> {
  const r: Recorte = { equipo, desde, hasta, fuera: new Set<string>() };
  return new Set((archivo?.partidos ?? []).filter((p) => p?.partido && fueraDelRecorte(r, p.fecha, p.equipos ?? [])).map((p) => p.partido!));
}

/** Cualquier documento de Opta: tabla con `partido` o archivo con `partidos`. Lo demás, tal cual. */
export function recortaDocOpta(r: Recorte, doc: unknown): unknown {
  if (!r || !doc || typeof doc !== "object") return doc;
  const d = doc as Partial<Tabla> & Archivo;
  if (Array.isArray(d.cols) && Array.isArray(d.filas)) return recortaTabla(r, d as Tabla);
  if (Array.isArray(d.partidos) && d.partidos.some((p) => p && typeof p === "object" && "fecha" in p)) return recortaArchivo(r, d);
  return doc;
}
