/**
 * LAS CINCO FACETAS DEL EXTREMO (/duelos, 30/12/2026, idea de X aprobada por
 * el analista).
 *
 * Un extremo se lee en cinco cosas: desborde, centro, remate, creación y
 * trabajo sin balón. Cada faceta es la media de los percentiles de sus
 * métricas de Wyscout contra los extremos de la categoría con 900′ o más
 * (primera sigla de Wyscout de extremo o de mediapunta abierto, `puestoFinoDe`
 * = «EXT»). Se «enciende» desde el P60.
 *
 * - 4-5 encendidas: «completo»; 2-3: «mixto»; 0-1: «especialista».
 * - Con su faceta más fuerte y la más floja.
 *
 * Funciones puras: el percentil es el de toda la app (`percentilEn`, que usa
 * `percentilEnPlantilla` y tumba los porcentajes de pocas acciones).
 */
import type { FilaJugador } from "@/lib/data-analisis/leer";
import { percentilEn, puestoFinoDe, type MetricaPercentil } from "@/lib/rivals/hueco-plantilla";

export type ClaveFaceta = "desborde" | "centro" | "remate" | "creacion" | "sinBalon";

export const FACETAS: { clave: ClaveFaceta; nombre: string; columnas: string[] }[] = [
  { clave: "desborde", nombre: "Desborde", columnas: ["Regates/90", "Regates realizados, %", "Aceleraciones/90", "Carreras en progresión/90"] },
  { clave: "centro", nombre: "Centro", columnas: ["Centros/90", "Precisión centros, %", "Centros desde el último tercio/90"] },
  { clave: "remate", nombre: "Remate", columnas: ["xG/90", "Remates/90", "Toques en el área de penalti/90"] },
  { clave: "creacion", nombre: "Creación", columnas: ["Jugadas claves/90", "xA/90", "Pases en el último tercio/90"] },
  { clave: "sinBalon", nombre: "Sin balón", columnas: ["Acciones defensivas realizadas/90", "Duelos defensivos ganados, %", "Interceptaciones/90"] },
];

/** Minutos para entrar en la vara de los extremos. */
export const MINUTOS_VARA_EXTREMOS = 900;
/** Desde aquí, la faceta se enciende. */
export const PERCENTIL_ENCENDIDA = 60;

export type Faceta = { clave: ClaveFaceta; nombre: string; percentil: number | null; encendida: boolean; metricas: MetricaPercentil[] };
export type EtiquetaExtremo = "completo" | "mixto" | "especialista";

export type FacetasExtremo = {
  jugador: string;
  equipo: string;
  minutos: number;
  facetas: Faceta[];
  encendidas: number;
  etiqueta: EtiquetaExtremo;
  fuerte: Faceta | null;
  floja: Faceta | null;
  /** Por debajo de 900′: tendencia. */
  muestraCorta: boolean;
};

/** Los extremos de la categoría con 900′ o más, esta temporada. */
export function varaDeExtremos(jugadores: FilaJugador[]): FilaJugador[] {
  return jugadores.filter((j) => j.temporada === "actual" && j.minutos >= MINUTOS_VARA_EXTREMOS && puestoFinoDe(j.posicion) === "EXT");
}

export const etiquetaDe = (encendidas: number): EtiquetaExtremo => (encendidas >= 4 ? "completo" : encendidas >= 2 ? "mixto" : "especialista");

export function facetasDe(fila: FilaJugador, vara: FilaJugador[]): FacetasExtremo | null {
  const contra = vara.filter((v) => v !== fila);
  const facetas = FACETAS.map((f): Faceta => {
    const metricas = f.columnas.map((c) => percentilEn(fila, c, contra)).filter((m): m is MetricaPercentil => m !== null);
    const percentil = metricas.length ? Math.round(metricas.reduce((s, m) => s + m.percentil, 0) / metricas.length) : null;
    return { clave: f.clave, nombre: f.nombre, percentil, encendida: percentil !== null && percentil >= PERCENTIL_ENCENDIDA, metricas };
  });
  const conDato = facetas.filter((f) => f.percentil !== null);
  if (conDato.length < 3) return null;
  const encendidas = facetas.filter((f) => f.encendida).length;
  const orden = [...conDato].sort((a, b) => (b.percentil ?? 0) - (a.percentil ?? 0));
  return {
    jugador: fila.jugador,
    equipo: fila.equipo,
    minutos: fila.minutos,
    facetas,
    encendidas,
    etiqueta: etiquetaDe(encendidas),
    fuerte: orden[0] ?? null,
    floja: orden.length > 1 ? orden[orden.length - 1] : null,
    muestraCorta: fila.minutos < MINUTOS_VARA_EXTREMOS,
  };
}

/** Los extremos de la categoría ordenados por facetas encendidas y, a igualdad, por la media de las cinco. */
export function rankingDeExtremos(vara: FilaJugador[]): FacetasExtremo[] {
  const media = (f: FacetasExtremo) => {
    const v = f.facetas.map((x) => x.percentil).filter((p): p is number => p !== null);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
  };
  return vara
    .map((j) => facetasDe(j, vara))
    .filter((f): f is FacetasExtremo => f !== null)
    .sort((a, b) => b.encendidas - a.encendidas || media(b) - media(a));
}

/** «Completo: fuerte en desborde, flojo sin balón» en una línea. */
export function lineaDelExtremo(f: FacetasExtremo): string {
  const fuerte = f.fuerte ? `lo más fuerte, ${f.fuerte.nombre.toLowerCase()} (P${f.fuerte.percentil})` : "";
  const floja = f.floja && f.floja !== f.fuerte ? `lo más flojo, ${f.floja.nombre.toLowerCase()} (P${f.floja.percentil})` : "";
  return [fuerte, floja].filter(Boolean).join("; ");
}
