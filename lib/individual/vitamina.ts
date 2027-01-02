/*
|--------------------------------------------------------------------------
| VITAMINA DE LA SEMANA (02/01/2027, idea de X 2120497146818384039-1)
|--------------------------------------------------------------------------
|
| Para cada jugador del Castilla se propone UNA necesidad: la métrica de Opta
| de su puesto en la que sus últimos 5 partidos quedan más lejos, a peor, de
| la media de su puesto en Primera RFEF.
|
| - Sus partidos: `opta:castilla-partidos` (una fila por jugador y partido,
|   ≈ 33 cifras). Sus últimos 5 con minutos, sumados: por 90′ = suma ÷
|   minutos × 90; un porcentaje, ponderado por sus intentos (o por minutos si
|   Opta no dice cuántos hubo).
| - La media: los de su puesto Opta en `opta:jugadores` con 270′ o más (la
|   misma vara del bloque de Opta de la ficha), su temporada por 90′.
| - «Más lejos» = más desviaciones típicas por debajo de la media (por
|   encima en lo que es mejor bajo, como las pérdidas): así se comparan
|   porcentajes con recuentos.
| - Sólo métricas que se entrenan y que dependen de él: fuera goles,
|   asistencias, tarjetas, faltas, despejes, volumen de toques o de pases y
|   lo de portería. Por puesto, los grupos de su mapa de Opta (OptaPuesto).
|   Y sólo las que vienen de verdad en el partido a partido de Opta.
| - Tampoco lo que su puesto casi no hace: recuentos con media por debajo
|   de 0,25 por 90′.
| - Hace falta 180′ en esos 5 partidos; un porcentaje, 15 intentos (o 3
|   partidos si no se sabe de cuántos).
|
| Puro: sin reloj ni red.
*/

import { num } from "@/lib/opta";
import { METRICAS_FICHA, valorFicha, type FilaOpta, type MetricaFicha, type PuestoOpta } from "@/lib/opta-ficha";

export const CLAVE_DOC_VITAMINAS = "individual:vitaminas";
export const PARTIDOS_VITAMINA = 5;
export const MIN_ULTIMOS = 180;
export const MIN_VARA = 270;
/** Un recuento por 90′ que su puesto hace menos que esto no entra. */
export const MEDIA_MINIMA = 0.25;

export type DiaVitamina = "MD-4" | "MD-3" | "MD-2";
export const DIAS_VITAMINA: { k: DiaVitamina; via: "campo" | "vídeo" }[] = [
  { k: "MD-4", via: "campo" },
  { k: "MD-3", via: "campo" },
  { k: "MD-2", via: "vídeo" },
];
export const viaDe = (d: DiaVitamina) => DIAS_VITAMINA.find((x) => x.k === d)?.via ?? "campo";
export const DOSIS = [5, 10, 15] as const;

export type Decision = { en: string; que: "mantener" | "cambiar" | "cerrar"; tras: number };

export type Vitamina = {
  /** Como sale en la plantilla: «Pol Durán». */
  jugador: string;
  /** Columna de Opta de la métrica (`a` de METRICAS_FICHA). */
  metrica: string;
  /** Lo que propuso la app al darla de alta (si el técnico la cambió, es distinta). */
  propuesta: string;
  dosis: number;
  dia: DiaVitamina;
  /** «AAAA-MM-DD»: desde aquí se cuentan los partidos. */
  inicio: string;
  /** Tras «mantener», la cuenta de 5 vuelve a empezar aquí. */
  ciclo: string;
  estado: "activa" | "cerrada";
  decisiones?: Decision[];
  actualizada: string;
};

/** Por `claveJugador` (nombre sin tildes): los ID de la hoja se renumeran. */
export type DocVitaminas = { jugadores: Record<string, Vitamina> };
export const DOC_VITAMINAS_VACIO: DocVitaminas = { jugadores: {} };

export const claveJugador = (nombre: string) =>
  nombre
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9ñ]+/g, " ")
    .trim();

/* ------------------------------------------------------------------ */
/*  QUÉ MÉTRICAS ENTRAN                                                */
/* ------------------------------------------------------------------ */

const FUERA = new Set(["Goal", "GoalExPn", "Ast", "Yellow", "FoulCom", "FoulSuf", "Clrnce", "Touches", "PsAtt", "TchsA3", "PsLostD3", "PosWonD3rd", "Disposs", "Saves", "SvInBox", "CrossClaim", "CrossPunch", "GAg", "GABA"]);

const GRUPOS_PUESTO: Record<PuestoOpta, string[]> = {
  POR: ["Circulación"],
  CEN: ["Defensa", "Duelos", "Circulación", "Pérdidas y faltas"],
  LAT: ["Defensa", "Duelos", "Centros y regate", "Creación", "Pérdidas y faltas"],
  MED: ["Defensa", "Duelos", "Circulación", "Creación", "Pérdidas y faltas"],
  BAN: ["Creación", "Centros y regate", "Gol", "Pérdidas y faltas"],
  DEL: ["Gol", "Creación", "Duelos", "Pérdidas y faltas"],
};

export function metricasVitamina(p: PuestoOpta): MetricaFicha[] {
  const grupos = new Set(GRUPOS_PUESTO[p]);
  return METRICAS_FICHA.filter((m) => !FUERA.has(m.a) && grupos.has(m.grupo) && (m.puestos ? m.puestos.includes(p) : p !== "POR" || m.tambienPortero));
}

export const metricaPorClave = (a: string) => METRICAS_FICHA.find((m) => m.a === a) ?? null;

/* ------------------------------------------------------------------ */
/*  LA CUENTA                                                          */
/* ------------------------------------------------------------------ */

export type PartidoVit = { partido: string; fecha: string; rival: string; min: number; fila: FilaOpta };

const intentosDe = (m: MetricaFicha, f: FilaOpta) => (m.base ? num(f[m.base]) : m.intentos ? m.intentos(f) : null);

/** La cifra de un tramo de partidos (por 90′ o porcentaje), o null si no llega a la muestra. */
export function valorTramo(m: MetricaFicha, partidos: PartidoVit[], minMinutos = MIN_ULTIMOS): number | null {
  const min = partidos.reduce((s, p) => s + p.min, 0);
  if (min < minMinutos) return null;
  if (m.modo === "pct") {
    let suma = 0;
    let peso = 0;
    let sinBase = 0;
    let conBase = true;
    for (const p of partidos) {
      const v = valorFicha(m, p.fila);
      if (v == null || !Number.isFinite(v)) continue;
      const n = intentosDe(m, p.fila);
      if (n != null) {
        if (n <= 0) continue;
        suma += v * n;
        peso += n;
      } else {
        if (v === 0) continue;
        conBase = false;
        suma += v * p.min;
        peso += p.min;
        sinBase += 1;
      }
    }
    if (peso <= 0) return null;
    if (conBase && peso < 15) return null;
    if (!conBase && sinBase < 3) return null;
    return suma / peso;
  }
  let total = 0;
  let minCon = 0;
  for (const p of partidos) {
    const crudo = m.calcula ? m.calcula(p.fila) : num(p.fila[m.a]);
    if (crudo == null) continue;
    total += crudo;
    minCon += p.min;
  }
  return minCon >= minMinutos ? (total / minCon) * 90 : null;
}

export type Referencia = { media: number; sd: number; n: number };

export function referencia(m: MetricaFicha, vara: FilaOpta[]): Referencia | null {
  const vs = vara.map((f) => valorFicha(m, f)).filter((v): v is number => v != null && Number.isFinite(v));
  if (vs.length < 10) return null;
  const media = vs.reduce((s, v) => s + v, 0) / vs.length;
  const sd = Math.sqrt(vs.reduce((s, v) => s + (v - media) ** 2, 0) / vs.length);
  return sd > 0 ? { media, sd, n: vs.length } : null;
}

export type Candidata = { m: MetricaFicha; suyo: number; ref: Referencia; z: number; difPct: number };

/** Todas las métricas con dato, de la más lejos a peor a la que menos (z > 0 = por debajo de lo normal). */
export function candidatas(puesto: PuestoOpta, ultimos: PartidoVit[], vara: FilaOpta[]): Candidata[] {
  const lista: Candidata[] = [];
  for (const m of metricasVitamina(puesto)) {
    /* Que la columna exista en el partido a partido. */
    if (!ultimos.some((p) => m.a in p.fila || (m.base && m.base in p.fila && m.calcula))) continue;
    const suyo = valorTramo(m, ultimos);
    const ref = referencia(m, vara);
    if (suyo == null || !ref) continue;
    /* Lo que su puesto casi no hace (recuperaciones en el último tercio de un central: 0,04) no es una necesidad. */
    if (m.modo === "p90" && ref.media < MEDIA_MINIMA) continue;
    const z = ((m.mejorAlto ? ref.media - suyo : suyo - ref.media) / ref.sd);
    const difPct = ref.media !== 0 ? ((suyo - ref.media) / Math.abs(ref.media)) * 100 : 0;
    lista.push({ m, suyo, ref, z, difPct });
  }
  return lista.sort((a, b) => b.z - a.z);
}

/** Los partidos jugados (con minutos) desde una fecha, incluida. */
export const desde = (partidos: PartidoVit[], fecha: string) => partidos.filter((p) => p.fecha >= fecha);

export type Marcha = { tras: number; antes: number | null; ahora: number | null; tendencia: "mejora" | "igual" | "peor" | "pronto"; toca: boolean };

/** Cómo va: los partidos desde el ciclo frente a los 5 de antes del inicio. */
export function marcha(v: Vitamina, m: MetricaFicha, partidos: PartidoVit[]): Marcha {
  const despues = desde(partidos, v.ciclo);
  const previos = partidos.filter((p) => p.fecha < v.inicio).slice(-PARTIDOS_VITAMINA);
  const antes = valorTramo(m, previos, 90);
  const ahora = valorTramo(m, despues, 90);
  const tras = despues.length;
  let tendencia: Marcha["tendencia"] = "pronto";
  if (antes != null && ahora != null && tras >= 2) {
    const dif = m.mejorAlto ? ahora - antes : antes - ahora;
    const umbral = m.modo === "pct" ? 0.03 : Math.max(Math.abs(antes) * 0.1, 0.05);
    tendencia = dif > umbral ? "mejora" : dif < -umbral ? "peor" : "igual";
  }
  return { tras, antes, ahora, tendencia, toca: v.estado === "activa" && tras >= PARTIDOS_VITAMINA };
}
