/**
 * Dos capas de ayuda sobre la lámina de balón parado (30/12/2026, radar
 * semanal aprobado por el analista):
 *
 * - **Segunda jugada** (sólo córners): las tres zonas donde cae el rechace
 *   —frontal del área, segundo palo y lado del saque— con el jugador del
 *   tablero que va a cada una. La lámina lo pinta, el PDF por jugador le dice
 *   «Segunda jugada: frontal» al asignado y la pantalla avisa de la zona que
 *   se queda sin nadie.
 * - **Zona del portero**: un rectángulo o una elipse sobre el campo, ajustable,
 *   para ver si el destino de la flecha del balón cae donde el portero sale.
 *   Ayuda visual, no un modelo.
 *
 * Las dos viven en la diapositiva (`SlidePizarra.segunda` y
 * `SlidePizarra.zonaPortero`), es decir, dentro del tablero de ese rival y esa
 * jornada. Son optativas: un tablero guardado antes no las tiene y se ve igual
 * que siempre. Todo es puro: lo usan la pantalla, la lámina y el PDF.
 */

import type { SlidePizarra, VistaCampo } from "@/lib/abp/pizarra";
import type { TrazoPizarra } from "@/lib/abp/trazos";
import { aLienzo, aMetros } from "@/lib/abp-lab/puente-pizarra";

type Punto = { x: number; y: number };

/* ------------------------------------------------------------------ */
/*  SEGUNDA JUGADA                                                     */
/* ------------------------------------------------------------------ */

export type ZonaSegunda = "frontal" | "segundo" | "saque";

export const ZONAS_SEGUNDA: { key: ZonaSegunda; label: string; corto: string }[] = [
  { key: "frontal", label: "Frontal del área", corto: "frontal" },
  { key: "segundo", label: "Segundo palo", corto: "segundo palo" },
  { key: "saque", label: "Lado del saque", corto: "lado del saque" },
];

/** Quién va a una zona y, si se ha arrastrado, dónde está (px del lienzo). */
export type AsignacionSegunda = { playerId?: string; x?: number; y?: number };

export type SegundaJugada = {
  /** Encendida: se pinta en la lámina y sale en el PDF por jugador. */
  activa: boolean;
  zonas?: Partial<Record<ZonaSegunda, AsignacionSegunda>>;
};

/** Sólo los córners (ofensivo y defensivo) llevan la capa. */
export function admiteSegunda(plantilla: string) {
  return plantilla === "corner-of" || plantilla === "corner-def";
}

const vistaDe = (slide: Pick<SlidePizarra, "vista">): VistaCampo => (slide.vista === "porteria" ? "porteria" : "ancho");

/**
 * De qué banda sale el córner: −1 izquierda, 1 derecha. Lo dice la primera
 * flecha del balón; sin ella, desde la izquierda (el sacador de la plantilla
 * está en la esquina izquierda).
 */
export function bandaDelSaque(slide: Pick<SlidePizarra, "vista" | "trazos">): -1 | 1 {
  const balon = (slide.trazos ?? []).filter((t) => t.tipo === "balon").sort((a, b) => a.fase - b.fase)[0];

  if (!balon) return -1;

  const m = aMetros(vistaDe(slide), { x: balon.x1, y: balon.y1 });

  return m.x > 34 ? 1 : -1;
}

/** Dónde va cada zona por defecto, en metros (x de banda a banda, y desde la línea de gol). */
function metrosDeZona(zona: ZonaSegunda, banda: -1 | 1): Punto {
  if (zona === "frontal") return { x: 34, y: 21 };
  if (zona === "segundo") return { x: 34 - banda * 13, y: 8 };

  return { x: 34 + banda * 22, y: 13 };
}

/** El sitio de una zona en la lámina: el arrastrado o el de por defecto. */
export function sitioDeZona(slide: Pick<SlidePizarra, "vista" | "trazos" | "segunda">, zona: ZonaSegunda): Punto {
  const guardada = slide.segunda?.zonas?.[zona];

  if (guardada?.x != null && guardada?.y != null) return { x: guardada.x, y: guardada.y };

  return aLienzo(vistaDe(slide), metrosDeZona(zona, bandaDelSaque(slide)));
}

/** Los jugadores que se pueden elegir: los que tienen cara en el campo de esta lámina, sin repetir. */
export function candidatosSegunda(slide: Pick<SlidePizarra, "fichas">) {
  return [...new Set(slide.fichas.filter((f) => f.x >= 0 && f.y >= 0).map((f) => f.playerId))];
}

/**
 * Quién va a cada zona, ya limpio: el asignado que ya no está en la lámina
 * (cambiado o quitado) cuenta como nadie.
 */
export function asignadosSegunda(slide: Pick<SlidePizarra, "fichas" | "segunda">) {
  const presentes = new Set(candidatosSegunda(slide));

  return ZONAS_SEGUNDA.map((zona) => {
    const id = slide.segunda?.zonas?.[zona.key]?.playerId;

    return { ...zona, playerId: id && presentes.has(id) ? id : undefined };
  });
}

/** Las zonas sin nadie, con la capa encendida. Apagada, ninguna. */
export function zonasSinNadie(slide: Pick<SlidePizarra, "plantilla" | "fichas" | "segunda">) {
  if (!admiteSegunda(slide.plantilla) || !slide.segunda?.activa) return [];

  return asignadosSegunda(slide).filter((z) => !z.playerId);
}

/** Su zona de segunda jugada en esta lámina, o `null` (capa apagada, no es córner o no le toca). */
export function segundaDeJugador(
  slide: Pick<SlidePizarra, "plantilla" | "fichas" | "segunda" | "vista" | "trazos">,
  playerId: string,
): { key: ZonaSegunda; corto: string; label: string; punto: Punto } | null {
  if (!admiteSegunda(slide.plantilla) || !slide.segunda?.activa) return null;

  const suya = asignadosSegunda(slide).find((z) => z.playerId === playerId);

  return suya ? { key: suya.key, corto: suya.corto, label: suya.label, punto: sitioDeZona(slide, suya.key) } : null;
}

/** Asigna (o quita, con `undefined`) a alguien en una zona; nadie va a dos zonas a la vez. */
export function conAsignado(segunda: SegundaJugada | undefined, zona: ZonaSegunda, playerId: string | undefined): SegundaJugada {
  const zonas: Partial<Record<ZonaSegunda, AsignacionSegunda>> = { ...(segunda?.zonas ?? {}) };

  if (playerId) {
    for (const otra of ZONAS_SEGUNDA) {
      if (otra.key !== zona && zonas[otra.key]?.playerId === playerId) zonas[otra.key] = { ...zonas[otra.key], playerId: undefined };
    }
  }

  zonas[zona] = { ...zonas[zona], playerId };

  return { activa: segunda?.activa ?? true, zonas };
}

/* ------------------------------------------------------------------ */
/*  ZONA DEL PORTERO                                                   */
/* ------------------------------------------------------------------ */

export type FormaZonaPortero = "elipse" | "rect";

export type ZonaPortero = {
  activa: boolean;
  /** Centro y tamaño en px del lienzo de 1920×1080. */
  x: number;
  y: number;
  w: number;
  h: number;
  forma?: FormaZonaPortero;
};

export const ZONA_PORTERO_MIN = { w: 80, h: 40 };
export const ZONA_PORTERO_MAX = { w: 900, h: 420 };

/** Por defecto: el área pequeña y un poco más (de palo a palo ampliado), en elipse. */
export function zonaPorteroPorDefecto(vista: VistaCampo): ZonaPortero {
  const izq = aLienzo(vista, { x: 34 - 11, y: 0 });
  const der = aLienzo(vista, { x: 34 + 11, y: 0 });
  const fondo = aLienzo(vista, { x: 34, y: 7.5 });
  const linea = aLienzo(vista, { x: 34, y: -0.5 });

  return {
    activa: true,
    x: Math.round((izq.x + der.x) / 2),
    y: Math.round((linea.y + fondo.y) / 2),
    w: Math.round(der.x - izq.x),
    h: Math.round(fondo.y - linea.y),
    forma: "elipse",
  };
}

export function dentroDeZona(zona: Pick<ZonaPortero, "x" | "y" | "w" | "h" | "forma">, p: Punto) {
  const dx = (p.x - zona.x) / (zona.w / 2);
  const dy = (p.y - zona.y) / (zona.h / 2);

  return zona.forma === "rect" ? Math.abs(dx) <= 1 && Math.abs(dy) <= 1 : dx * dx + dy * dy <= 1;
}

/** Las flechas del balón cuyo destino cae dentro de la zona del portero (con la zona encendida). */
export function balonesEnZonaPortero(slide: Pick<SlidePizarra, "zonaPortero" | "trazos">): TrazoPizarra[] {
  const zona = slide.zonaPortero;

  if (!zona?.activa) return [];

  return (slide.trazos ?? []).filter((t) => t.tipo === "balon" && dentroDeZona(zona, { x: t.x2, y: t.y2 }));
}

export function limitaZonaPortero(zona: ZonaPortero): ZonaPortero {
  const w = Math.round(Math.min(ZONA_PORTERO_MAX.w, Math.max(ZONA_PORTERO_MIN.w, zona.w)));
  const h = Math.round(Math.min(ZONA_PORTERO_MAX.h, Math.max(ZONA_PORTERO_MIN.h, zona.h)));

  return {
    ...zona,
    w,
    h,
    x: Math.round(Math.min(1920 - w / 2, Math.max(w / 2, zona.x))),
    y: Math.round(Math.min(1080 - h / 2, Math.max(h / 2, zona.y))),
  };
}
