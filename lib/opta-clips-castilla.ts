/**
 * LOS CLIPS DE NUESTROS JUGADORES, PARTIDO A PARTIDO (26/11/2026).
 *
 * La forma del documento `opta:clips-castilla`, que escribe
 * scripts/opta-clips-castilla.mjs tras cada partido: todos los clips de
 * Cestero, Sergio Martínez, Roberto Martín y el que juegue de 10, la carátula
 * del club con sus números del partido y el vídeo completo. Sólo el
 * administrador: vetado en /api/docs, se lee por /api/opta/clips-castilla y
 * los vídeos viven en `privado/` de B2.
 *
 * Sin datos aquí (el repo es público): sólo tipos y una limpieza.
 */

import type { CandidatoClip, CorteEditado, MontajeHecho } from "@/lib/clips-edicion";

export const CLAVE_CLIPS_CASTILLA = "opta:clips-castilla";

/** Con balón · sin balón · con balón y sin balón · pérdida (para filtrar). */
export type CategoriaClip = "balon" | "sinBalon" | "mixta" | "perdida";

export type ClipPropio = {
  n: number;
  url: string;
  ruta: string;
  parte: number;
  /** Segundo del reloj de Opta de la primera acción (la segunda parte empieza en el 2700). */
  segundo: number;
  /** Lo que hace, lo más importante primero («Pase que avanza · Recuperación»). */
  que: string;
  acciones: number;
  cat: CategoriaClip;
  dura: number;
  /* Desde el 29/11/2026 (c5): el tipo de Opta y los segundos de verdad alrededor de la acción. */
  tipo?: string;
  antes?: number;
  despues?: number;
  /** Quitado del vídeo completo en el editor (sigue para descargar). */
  fuera?: boolean;
  /** Quién marcó al jugador en el clip. */
  marcado?: "analista" | "auto" | boolean;
};

export type MetricaPartido = { label: string; valor: string };

export type JugadorClipsPropios = {
  playerId: string;
  nombre: string;
  /** Su puesto en ese partido («Mediapunta (10)» si hizo de 10). */
  rol: string;
  diez?: boolean;
  minutos: number;
  metricas: MetricaPartido[];
  caratula: { url: string; ruta: string } | null;
  completo: { url: string; ruta: string; bytes: number; segundos: number } | null;
  clips: ClipPropio[];
  bytes?: number;
  en?: string;
  /** El fotograma de cada clip en B2, por su clave `partido|parte|segundo` (29/11/2026). */
  fotos?: Record<string, string>;
  /** Balones que le llegan en el último tercio y no salen en ningún clip: «Pedir más clips». */
  candidatos?: CandidatoClip[];
  /** Cómo fue el último «Volver a montar». */
  montaje?: MontajeHecho;
};

/** sinReloj (02/12/2026): el vídeo de Opta no lleva marcador y no casa con sus tiempos: sin clips, por certeza. */
export type PartidoClipsPropios = { partido: string; fecha: string; rival: string; marcador: string; jugadores: JugadorClipsPropios[]; sinReloj?: boolean };

export type DocClipsCastilla = { actualizado?: string; partidos: PartidoClipsPropios[] };

/** Los partidos del más reciente al más antiguo, con lo que falte rellenado. */
export function normalizaClipsCastilla(crudo: unknown): DocClipsCastilla {
  const d = (crudo && typeof crudo === "object" ? crudo : {}) as { actualizado?: unknown; partidos?: Record<string, PartidoClipsPropios> };
  const partidos = Object.values(d.partidos && typeof d.partidos === "object" ? d.partidos : {})
    .filter((p): p is PartidoClipsPropios => Boolean(p && typeof p === "object" && p.partido))
    .map((p) => ({
      ...p,
      jugadores: (Array.isArray(p.jugadores) ? p.jugadores : [])
        .filter((j) => j && Array.isArray(j.clips))
        .map((j) => ({ ...j, metricas: Array.isArray(j.metricas) ? j.metricas : [], caratula: j.caratula ?? null, completo: j.completo ?? null })),
    }))
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
  return { actualizado: typeof d.actualizado === "string" ? d.actualizado : undefined, partidos };
}

/**
 * Los clips de un jugador en la forma del editor (lib/clips-edicion.ts). Los
 * cortados antes del 29/11/2026 no guardaban sus segundos: 4 s antes de la
 * primera acción (lo de siempre) y el resto después; sin tipo, como pase.
 */
export function cortesBaseCastilla(p: Pick<PartidoClipsPropios, "partido" | "fecha" | "rival">, j: JugadorClipsPropios): CorteEditado[] {
  return j.clips.map((c) => {
    const antes = c.antes ?? 4;
    return {
      clave: `${p.partido}|${c.parte}|${c.segundo}`,
      partido: p.partido,
      parte: c.parte,
      segundo: c.segundo,
      tipo: c.tipo ?? "Pass",
      fortaleza: c.cat,
      que: c.que,
      antes,
      despues: c.despues ?? Math.max(1, Math.round((c.dura - antes) * 2) / 2),
      fecha: p.fecha,
      rival: p.rival,
      ...(c.fuera ? { fuera: true } : {}),
    };
  });
}

/** El minuto que se ve en el marcador. */
export const minutoClip = (segundo: number) => `${Math.floor(segundo / 60) + 1}'`;

/** La dirección de la app para un fichero de B2 (por /api/video, con el candado de `privado/`). */
export const enApp = (ruta: string, descarga?: string) =>
  `/api/video/${ruta.split("/").map(encodeURIComponent).join("/")}${descarga ? `?descarga=${encodeURIComponent(descarga)}` : ""}`;
