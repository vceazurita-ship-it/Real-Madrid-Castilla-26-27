/**
 * INFORME DE ABP OFENSIVO PROPIO · DEFINICIONES Y UMBRALES (07/12/2026).
 *
 * Sólo córner y falta (la banda va aparte). Lo acordado con los expertos de
 * fútbol, datos y comunicación, con los umbrales MEDIDOS sobre los 40 equipos
 * de Primera RFEF antes de fijarlos (`scripts/abp-informe-medir.mjs`, lectura
 * del 07/12/2026: 2.630 córners y 8.466 faltas deduplicados, 7.285 remates).
 *
 * Coordenadas de Opta: x 0-100 hacia la portería rival, y 0-100 (0 = banda
 * derecha del que ataca). Para metros, x × 1,05 e y × 0,68.
 *
 * Puro: sin React ni red.
 */

import { enArea } from "@/lib/opta-eventos";

/* ------------------------------------------------------------------ */
/*  UMBRALES (medidos)                                                 */
/* ------------------------------------------------------------------ */

export const UMBRALES = {
  /**
   * Córner corto: Opta lo marca «Short» o el primer pase acaba fuera del área
   * a menos de 20 m. Medido: los «Short» de Opta (703) tienen mediana 15 m,
   * p75 19,8 m y p90 25 m; los que no son «Short» y caen en el área (1.853),
   * p5 25,9 m y mediana 33 m. De los 74 que no son «Short» y caen fuera del
   * área sólo 4 bajan de 20 m: el resto (p25 53 m) son centros pasados al
   * segundo palo o al frontal, es decir, directos. Por eso «fuera del área»
   * a secas no basta y la distancia decide.
   */
  cornerCortoMetros: 20,
  /** Primer filtro de falta ofensiva: sacada desde campo rival (x ≥ 50). Medido: 2.820 faltas; 1.239 van al área. */
  faltaOfensivaX: 50,
  /**
   * FALTA CON OPCIÓN DE GOL (07/12/2026, el analista: «las que pueden ir a
   * hacer gol, no las que hacen por cualquier lado del campo»). Medido con
   * los 40 equipos (2.982 faltas con pase desde x ≥ 50), por distancia del
   * punto de la falta al centro de la portería:
   * - En corto: hasta 40 m rematan el 18-29 % (como un córner, 22-25 %); de
   *   40 a 45 m, el 10 %; de 45 a 50 m, el 7 %; más lejos, el 4-5 %: ahí ya
   *   sólo reanudan.
   * - Centradas al área: hasta 40 m, 11-38 % rematadas; de 40 a 45 m, 16 %
   *   (1,26 xG cada 100: la falta lateral larga sí busca gol); de 45 a 50 m,
   *   10 %; más lejos, 0-5 %.
   * - Tiros directos: todos (p5 22 m, p95 34 m).
   * Corte: en corto hasta 40 m; centrada al área hasta 45 m; tiro directo
   * siempre. Lo de más lejos no es ABP y no se cuenta en nada (ni sus remates).
   */
  faltaCortaMaxM: 40,
  faltaCentroMaxM: 45,
  /** «Cerca del área» para comparar centrar o jugar en corto: a 35 m o menos (antes x ≥ 67; una sola medida, en metros). */
  faltaCercaM: 35,
  /**
   * Remate «de la jugada»: del mismo equipo, misma secuencia de Opta y como
   * mucho 30 s después del saque. Medido: mediana 4 s, p90 18 s, p95 28 s;
   * lo que pasa de 30 s (51 remates, un 4 %) es una posesión reciclada, ya no
   * el balón parado.
   */
  rematePropioSeg: 30,
  /** Sin secuencia (no ha pasado en la medición: 0 saques sin ella), ventana de 15 s. */
  sinSecuenciaSeg: 15,
  /** Primer contacto: el remate llega en 3 s o menos (medido: la moda está entre 1 y 3 s). */
  primerContactoSeg: 3,
  /** Segunda jugada: remate propio entre 3 y 15 s fuera de la jugada directa del saque. */
  segundaJugadaSeg: 15,
  /** Recuperación propia (x ≥ 50) como mucho 10 s después del despeje rival (sólo Castilla). */
  recuperacionSeg: 10,
  /** Transición del rival: su remate como mucho 25 s después de nuestro saque. */
  transicionSeg: 25,
  /** Tiro directo de falta: el remate del lanzador a 2 s o menos del saque (medido: Opta no trae el pase, el tiro va sólo en remates). */
  tiroDirectoSeg: 2,
  /** Muestra mínima para dar una tasa con puesto. */
  minTasa: 25,
  /** Muestra mínima para el xG por saque con puesto. */
  minXG: 40,
  /** Corto / directo por lado, sólo con esto por lado. */
  minLado: 10,
  /** Jornada del calendario: el partido de Opta a ±2 días (como lib/opta-respaldo/calcula.ts). */
  diasCalendario: 2,
  /** Los demás en «esa jornada»: su partido a ±3 días del nuestro. */
  diasJornadaOtros: 3,
} as const;

/** Las filiales de los dos grupos, como las escribe Opta. */
export const FILIALES = ["Real Madrid II", "Atlético Madrileño", "Villarreal II", "Athletic Club II", "Deportivo de A Coruña II"] as const;

export const esFilial = (equipo: string) => (FILIALES as readonly string[]).includes(equipo);

/** Cómo se lee cada filial en pantalla. */
export const NOMBRE_EQUIPO: Record<string, string> = {
  "Real Madrid II": "Real Madrid Castilla",
  "Athletic Club II": "Bilbao Athletic",
  "Deportivo de A Coruña II": "Fabril",
  "Villarreal II": "Villarreal B",
};

export const nombreEquipo = (equipo: string) => NOMBRE_EQUIPO[equipo] ?? equipo;

/* ------------------------------------------------------------------ */
/*  TIPOS DE SAQUE                                                     */
/* ------------------------------------------------------------------ */

export type TipoAbp = "corto" | "directo" | "faltaTiro" | "faltaCentro" | "faltaCorta";

export const TIPOS: TipoAbp[] = ["corto", "directo", "faltaTiro", "faltaCentro", "faltaCorta"];

export const NOMBRE_TIPO: Record<TipoAbp, string> = {
  corto: "Córner en corto",
  directo: "Córner directo",
  faltaTiro: "Falta: tiro directo",
  faltaCentro: "Falta: centro al área",
  faltaCorta: "Falta: en corto",
};

export const NOMBRE_TIPO_CORTO: Record<TipoAbp, string> = {
  corto: "Corto",
  directo: "Directo",
  faltaTiro: "Tiro directo",
  faltaCentro: "Centro",
  faltaCorta: "Corta",
};

/*
| EL CORTO, SEGÚN CÓMO ACABA (10/12/2026, el analista: «que el informe de ABP
| diferencie entre jugar en corto las faltas o los córners para terminar
| centrando o jugar en corto y finalizar (o lo que suceda) sin centro al
| área; es MUY IMPORTANTE tenerlo en cuenta en todo el análisis»).
| - centro: en su misma jugada (misma secuencia de Opta, como mucho 30 s
|   después del saque) el equipo pone un centro: un pase que Opta marca como
|   centro (opta:abp-centros) o un segundo saque de la misma jugada que cae
|   en el área.
| - sinCentro: todo lo demás (remata sin centro, combina, conduce, la pierde…).
| Sin opta:abp-centros no se sabe: null, y el informe no parte el corto.
*/
export type SalidaCorta = "centro" | "sinCentro";

export const SALIDAS: SalidaCorta[] = ["centro", "sinCentro"];

/** «Córner en corto y centro al área», «Falta en corto sin centro al área». */
export const NOMBRE_SALIDA: Record<SalidaCorta, string> = { centro: "y centro al área", sinCentro: "sin centro al área" };

/** Para rótulos estrechos: «Corto + centro», «Corto sin centro». */
export const NOMBRE_SALIDA_CORTO: Record<SalidaCorta, string> = { centro: "Corto + centro", sinCentro: "Corto sin centro" };

/** Metros entre dos puntos de Opta. */
export const metros = (x1: number, y1: number, x2: number, y2: number) => Math.hypot((x2 - x1) * 1.05, (y2 - y1) * 0.68);

/** Córner corto o directo (ver UMBRALES.cornerCortoMetros). */
export function tipoCorner(s: { rosca: string; x: number; y: number; finX: number; finY: number }): "corto" | "directo" {
  if (s.rosca === "Short") return "corto";
  if (!enArea(s.finX, s.finY) && metros(s.x, s.y, s.finX, s.finY) < UMBRALES.cornerCortoMetros) return "corto";
  return "directo";
}

/**
 * Falta que no es tiro: centro si el primer pase cae en el área; si no,
 * en corto. Medido: de las 1.581 que no van al área, mediana 18 m y p75 27 m
 * (un pase para jugar, no un envío).
 */
export const tipoFaltaPase = (s: { finX: number; finY: number }): "faltaCentro" | "faltaCorta" => (enArea(s.finX, s.finY) ? "faltaCentro" : "faltaCorta");

/** Distancia (m) del punto de la falta al centro de la portería rival. */
export const distanciaPorteria = (x: number, y: number) => metros(x, y, 100, 50);

/** ¿Falta con opción de gol? (ver UMBRALES.faltaCortaMaxM y faltaCentroMaxM). */
export function esFaltaConOpcion(tipo: TipoAbp, x: number, y: number): boolean {
  if (tipo === "faltaTiro") return true;
  const d = distanciaPorteria(x, y);
  return tipo === "faltaCentro" ? d <= UMBRALES.faltaCentroMaxM : d <= UMBRALES.faltaCortaMaxM;
}

/* ------------------------------------------------------------------ */
/*  ZONAS                                                              */
/* ------------------------------------------------------------------ */

/** Distancia «desde la banda del saque» (0 = el lado del que sale el balón). */
const delLado = (y: number, saqueY: number) => (saqueY < 50 ? y : 100 - y);

export type ZonaCaida = "primerPalo" | "areaChica" | "segundoPalo" | "penalti" | "frontal" | "corto";

export const ZONAS_CAIDA: ZonaCaida[] = ["primerPalo", "areaChica", "segundoPalo", "penalti", "frontal", "corto"];

export const NOMBRE_CAIDA: Record<ZonaCaida, string> = {
  primerPalo: "Primer palo",
  areaChica: "Área chica",
  segundoPalo: "Segundo palo",
  penalti: "Punto de penalti",
  frontal: "Frontal",
  corto: "En corto",
};

/**
 * Dónde cae el primer pase del córner, con LAS MISMAS ZONAS que el remate
 * (07/12/2026, jueces: el «segundo palo» de la caída y el del remate no
 * casaban): área chica (x ≥ 94, y 36-64), punto de penalti (x 83-94, y
 * 36-64), primer o segundo palo (en el área, por fuera de esa franja, según el
 * lado del saque) y frontal (antes del área). Lo pasado de largo por fuera del
 * área va al palo de su lado (casi siempre el segundo).
 */
export function zonaCaida(finX: number, finY: number, saqueY: number, corto: boolean): ZonaCaida {
  if (corto) return "corto";
  if (finX < 83) return "frontal";
  const yn = delLado(finY, saqueY);
  if (!enArea(finX, finY)) return yn > 50 ? "segundoPalo" : "primerPalo";
  if (finY >= 36 && finY <= 64) return finX >= 94 ? "areaChica" : "penalti";
  return yn < 50 ? "primerPalo" : "segundoPalo";
}

export type ZonaRemate = "areaChica" | "penalti" | "primerPalo" | "segundoPalo" | "frontal";

export const ZONAS_REMATE: ZonaRemate[] = ["areaChica", "penalti", "primerPalo", "segundoPalo", "frontal"];

export const NOMBRE_ZONA_REMATE: Record<ZonaRemate, string> = {
  areaChica: "Área chica",
  penalti: "Punto de penalti",
  primerPalo: "Primer palo",
  segundoPalo: "Segundo palo",
  frontal: "Frontal",
};

/**
 * Zona del remate: área pequeña (x ≥ 94, y 36-64), penalti (x 83-94, y
 * 36-64), primer o segundo palo (en el área, fuera de 36-64, según el lado
 * del saque) y frontal (x 72-83). Lo demás (lejos o muy abierto) no tiene
 * zona y no se nombra.
 */
export function zonaRemate(x: number, y: number, saqueY: number): ZonaRemate | null {
  if (enArea(x, y)) {
    if (y >= 36 && y <= 64) return x >= 94 ? "areaChica" : "penalti";
    return delLado(y, saqueY) < 50 ? "primerPalo" : "segundoPalo";
  }
  if (x >= 72 && x < 83 && y >= 21.1 && y <= 78.9) return "frontal";
  return null;
}

/* ------------------------------------------------------------------ */
/*  RIGOR                                                              */
/* ------------------------------------------------------------------ */

/** Intervalo de Wilson al 95 % de k éxitos en n (en tanto por uno). */
export function wilson(k: number, n: number, z = 1.96): [number, number] | null {
  if (n <= 0) return null;
  const p = k / n;
  const z2 = z * z;
  const centro = (p + z2 / (2 * n)) / (1 + z2 / n);
  const margen = (z * Math.sqrt((p * (1 - p)) / n + z2 / (4 * n * n))) / (1 + z2 / n);
  return [Math.max(0, centro - margen), Math.min(1, centro + margen)];
}

/**
 * ¿Diferencia clara entre dos porcentajes? Los dos con muestra suficiente y,
 * o bien sus intervalos de Wilson no se tocan, o bien se separan 12 puntos o
 * más. Es lo que permite escribir un «Qué hacer».
 */
export function diferenciaClara(k1: number, n1: number, k2: number, n2: number, minimo: number = UMBRALES.minTasa): boolean {
  if (n1 < minimo || n2 < minimo) return false;
  const a = wilson(k1, n1);
  const b = wilson(k2, n2);
  if (!a || !b) return false;
  if (a[0] > b[1] || b[0] > a[1]) return true;
  return Math.abs(k1 / n1 - k2 / n2) >= 0.12;
}

/* ------------------------------------------------------------------ */
/*  FORMATO                                                            */
/* ------------------------------------------------------------------ */

export const coma = (v: number, d = 1) => (Number.isFinite(v) ? v.toFixed(d).replace(".", ",") : "");
export const pct = (v: number | null | undefined, d = 0) => (v == null || !Number.isFinite(v) ? "" : `${coma(v * 100, d)} %`);
export const ordinal = (n: number) => `${n}.º`;

/** «14 de 61 córners». */
export const deCuantos = (k: number, n: number, que: string) => `${k} de ${n} ${que}`;

/** «hace 1 de cada 4». Redondea a «1 de cada N» cuando la tasa es pequeña. */
export function unoDeCada(k: number, n: number): string {
  if (!n || !k) return "";
  const cada = n / k;
  if (cada >= 1.5) return `1 de cada ${Math.round(cada)}`;
  return `${Math.round((k / n) * 10)} de cada 10`;
}

/** «12/10» de una fecha AAAA-MM-DD. */
export const fechaCorta = (f: string) => (f.length >= 10 ? `${f.slice(8, 10)}/${f.slice(5, 7)}` : f);
