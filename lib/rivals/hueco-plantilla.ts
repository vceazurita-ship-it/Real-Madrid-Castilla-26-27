/**
 * EL HUECO DE SU PLANTILLA Y SU FONDO DE ARMARIO (/rivals, 30/12/2026, ideas
 * de X aprobadas por el analista).
 *
 * Dos preguntas de la semana con la misma base:
 *
 * - **¿Dónde es más flojo el rival como plantilla?** Cada puesto (lateral,
 *   central, pivote, interior, extremo, delantero) con el percentil medio de
 *   sus jugadores en las 3-4 métricas clave de ese puesto, ponderado por los
 *   minutos de cada uno. El más bajo es «el hueco», con la métrica que lo hunde.
 * - **¿Qué pasa si se le cae un titular?** Junto a cada titular del once
 *   probable, su recambio natural (mismo puesto y, en banda, mismo lado si lo
 *   hay; el de más minutos), la diferencia de percentil y los minutos de cada
 *   uno. «Sin relevo» si cae 20 puntos o más o si no hay recambio con 270′.
 *
 * Wyscout de la categoría (los «Search results» de los dos grupos, esta
 * temporada). El percentil es el de toda la app (`percentilEnPlantilla`) contra
 * los del mismo puesto con 450′ o más, y un porcentaje de pocas acciones no
 * cuenta (`volumenDelPorcentaje`). Funciones puras: aquí no se pide nada.
 *
 * El puesto es más fino que el `Puesto` de DATA (que junta pivote con
 * interior y extremo con mediapunta): se lee de la primera sigla de Wyscout,
 * la de donde más ha jugado.
 */
import type { FilaJugador } from "@/lib/data-analisis/leer";
import { METRICA_JUGADOR_POR_COLUMNA, percentilEnPlantilla, valorDe, volumenDelPorcentaje } from "@/lib/data-analisis/individual";
import { mismoEquipo } from "@/lib/data-analisis/nombres";

export type PuestoFino = "LAT" | "CEN" | "PIV" | "INT" | "EXT" | "DEL";
export type LadoFino = "I" | "D" | "C";

export const PUESTOS_FINOS: { key: PuestoFino; label: string; plural: string }[] = [
  { key: "LAT", label: "Lateral", plural: "Laterales" },
  { key: "CEN", label: "Central", plural: "Centrales" },
  { key: "PIV", label: "Pivote", plural: "Pivotes" },
  { key: "INT", label: "Interior", plural: "Interiores y mediapuntas" },
  { key: "EXT", label: "Extremo", plural: "Extremos" },
  { key: "DEL", label: "Delantero", plural: "Delanteros" },
];

export const LABEL_PUESTO_FINO = Object.fromEntries(PUESTOS_FINOS.map((p) => [p.key, p.label])) as Record<PuestoFino, string>;

/** Las 3-4 métricas que deciden cada puesto (columnas del Excel de Wyscout). */
export const METRICAS_CLAVE: Record<PuestoFino, string[]> = {
  LAT: ["Centros/90", "Acciones de ataque exitosas/90", "Duelos defensivos ganados, %", "Carreras en progresión/90"],
  CEN: ["Duelos aéreos ganados, %", "Duelos defensivos ganados, %", "Interceptaciones/90", "Pases progresivos/90"],
  PIV: ["Interceptaciones/90", "Duelos defensivos ganados, %", "Pases progresivos/90", "Precisión pases, %"],
  INT: ["Pases progresivos/90", "Pases en el último tercio/90", "Jugadas claves/90", "Carreras en progresión/90"],
  EXT: ["Regates/90", "Jugadas claves/90", "xA/90", "xG/90"],
  DEL: ["xG/90", "Toques en el área de penalti/90", "Tiros a la portería, %", "Duelos aéreos ganados, %"],
};

/** Con cuántos minutos entra alguien en la vara de su puesto (cinco partidos enteros). */
export const MINUTOS_REFERENCIA = 450;
/** Con cuántos minutos cuenta un jugador del rival en la media de su puesto. */
export const MINUTOS_CONTAR = 90;
/** Un recambio con menos minutos que esto no es un relevo probado. */
export const MINUTOS_RELEVO = 270;
/** Lo que tiene que caer el percentil del titular al recambio para decir «sin relevo». */
export const CAIDA_SIN_RELEVO = 20;

const SIGLA = (posicion: string) => posicion.split(",")[0].trim().toUpperCase();

/** El puesto fino de la primera sigla de Wyscout; null para el portero. */
export function puestoFinoDe(posicion: string): PuestoFino | null {
  const s = SIGLA(posicion);
  if (!s || s === "GK") return null;
  if (/^(LWB|RWB|LB|RB|WB)$/.test(s)) return "LAT";
  if (/CB$/.test(s)) return "CEN";
  if (/DMF$/.test(s)) return "PIV";
  if (/^(LAMF|RAMF)$/.test(s) || /(W|WF)$/.test(s)) return "EXT";
  if (/(CMF|AMF)$/.test(s)) return "INT";
  if (/(CF|SS|FW)$/.test(s)) return "DEL";
  return "INT";
}

/** El lado de la primera sigla: «L…» izquierda, «R…» derecha. */
export function ladoFinoDe(posicion: string): LadoFino {
  const s = SIGLA(posicion);
  if (/^L/.test(s)) return "I";
  if (/^R/.test(s)) return "D";
  return "C";
}

/** El nombre corto de una columna, el de DATA («Acierto de centro %»), sin el «%». */
export const nombreMetrica = (columna: string) => (METRICA_JUGADOR_POR_COLUMNA.get(columna)?.nombre ?? columna).replace(/\s*%\s*$/, "").trim();

export type Referencias = Map<PuestoFino, FilaJugador[]>;

/** La vara de cada puesto: los de la categoría de esta temporada con 450′ o más. */
export function referenciasFinas(jugadores: FilaJugador[]): Referencias {
  const m: Referencias = new Map();
  for (const j of jugadores) {
    if (j.temporada !== "actual" || j.minutos < MINUTOS_REFERENCIA) continue;
    const p = puestoFinoDe(j.posicion);
    if (!p) continue;
    const l = m.get(p) ?? [];
    l.push(j);
    m.set(p, l);
  }
  return m;
}

export type MetricaPercentil = { columna: string; nombre: string; valor: number; percentil: number };

/** Percentil de un valor en una columna contra la vara del puesto; null si no se puede decir. */
export function percentilEn(fila: FilaJugador, columna: string, contra: FilaJugador[]): MetricaPercentil | null {
  if (!volumenDelPorcentaje(fila, columna).fiable) return null;
  const valor = valorDe(fila, columna);
  if (valor === null) return null;
  const valores = contra
    .filter((c) => volumenDelPorcentaje(c, columna).fiable)
    .map((c) => valorDe(c, columna))
    .filter((v): v is number => v !== null);
  if (valores.length < 5) return null;
  const percentil = percentilEnPlantilla(valor, valores, METRICA_JUGADOR_POR_COLUMNA.get(columna)?.mejorAlto ?? true);
  return percentil === null ? null : { columna, nombre: nombreMetrica(columna), valor, percentil };
}

export type PerfilFino = {
  jugador: string;
  equipo: string;
  posicion: string;
  puesto: PuestoFino;
  lado: LadoFino;
  minutos: number;
  metricas: MetricaPercentil[];
  /** Media de sus percentiles en las métricas clave; null si no hay ninguna. */
  media: number | null;
  fila: FilaJugador;
};

const mediaDe = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null);

/** Su perfil en las métricas clave de su puesto, o en las de otro puesto si se pide. */
export function perfilFino(fila: FilaJugador, refs: Referencias, puesto?: PuestoFino): PerfilFino | null {
  const p = puesto ?? puestoFinoDe(fila.posicion);
  if (!p) return null;
  const contra = refs.get(p) ?? [];
  const metricas = METRICAS_CLAVE[p].map((c) => percentilEn(fila, c, contra)).filter((m): m is MetricaPercentil => m !== null);
  return {
    jugador: fila.jugador,
    equipo: fila.equipo,
    posicion: fila.posicion,
    puesto: p,
    lado: ladoFinoDe(fila.posicion),
    minutos: fila.minutos,
    metricas,
    media: mediaDe(metricas.map((m) => m.percentil)),
    fila,
  };
}

/** Los de su equipo en Wyscout esta temporada (sin porteros). */
export function jugadoresDelEquipo(jugadores: FilaJugador[], equipo: string): FilaJugador[] {
  return jugadores.filter((j) => j.temporada === "actual" && mismoEquipo(j.equipo, equipo) && puestoFinoDe(j.posicion) !== null);
}

/* ------------------------------------------------------------------ */
/*  EL HUECO DE SU PLANTILLA                                           */
/* ------------------------------------------------------------------ */

export type PuestoDelHueco = {
  puesto: PuestoFino;
  label: string;
  /** Media de percentil ponderada por minutos; null si nadie del puesto llega a 90′ con métricas. */
  media: number | null;
  minutos: number;
  jugadores: PerfilFino[];
  /** Cada métrica clave con su percentil medio ponderado. */
  metricas: { columna: string; nombre: string; media: number }[];
  /** La que más hunde la media del puesto. */
  peorMetrica: { columna: string; nombre: string; media: number } | null;
};

export type HuecoDePlantilla = { puestos: PuestoDelHueco[]; hueco: PuestoDelHueco | null; jugadores: number };

export function huecoDePlantilla(delEquipo: FilaJugador[], refs: Referencias): HuecoDePlantilla {
  const perfiles = delEquipo
    .filter((j) => j.minutos >= MINUTOS_CONTAR)
    .map((j) => perfilFino(j, refs))
    .filter((p): p is PerfilFino => p !== null && p.media !== null);
  const puestos = PUESTOS_FINOS.map(({ key, label }): PuestoDelHueco => {
    const jugadores = perfiles.filter((p) => p.puesto === key).sort((a, b) => b.minutos - a.minutos);
    const minutos = jugadores.reduce((s, p) => s + p.minutos, 0);
    const media = minutos > 0 ? jugadores.reduce((s, p) => s + (p.media ?? 0) * p.minutos, 0) / minutos : null;
    const metricas = METRICAS_CLAVE[key]
      .map((columna) => {
        const con = jugadores.map((p) => ({ p, m: p.metricas.find((x) => x.columna === columna) })).filter((x) => x.m);
        const peso = con.reduce((s, x) => s + x.p.minutos, 0);
        return peso > 0 ? { columna, nombre: nombreMetrica(columna), media: con.reduce((s, x) => s + (x.m?.percentil ?? 0) * x.p.minutos, 0) / peso } : null;
      })
      .filter((m): m is { columna: string; nombre: string; media: number } => m !== null);
    const peorMetrica = metricas.length ? [...metricas].sort((a, b) => a.media - b.media)[0] : null;
    return { puesto: key, label, media, minutos, jugadores, metricas, peorMetrica };
  });
  const conDato = puestos.filter((p) => p.media !== null);
  const hueco = conDato.length >= 3 ? [...conDato].sort((a, b) => (a.media ?? 0) - (b.media ?? 0))[0] : null;
  return { puestos, hueco, jugadores: perfiles.length };
}

/**
 * El duelo de /duelos donde se ve ese puesto suyo frente al nuestro (claves de
 * `DUELOS` en lib/duelos.ts). Su banda izquierda la tiene enfrente nuestra
 * derecha.
 */
export function dueloDelPuesto(puesto: PuestoFino, lado: LadoFino): string {
  switch (puesto) {
    case "LAT":
      return lado === "D" ? "bani-latd" : "band-lati";
    case "EXT":
      return lado === "D" ? "lati-band" : "latd-bani";
    case "CEN":
      return "del-cen";
    case "DEL":
      return "cen-del";
    case "PIV":
      return "media-piv";
    case "INT":
      return "medio";
  }
}

/* ------------------------------------------------------------------ */
/*  FONDO DE ARMARIO                                                   */
/* ------------------------------------------------------------------ */

export type Relevo = {
  titular: PerfilFino;
  recambio: PerfilFino | null;
  /** Percentil medio del recambio menos el del titular, en las métricas del puesto del titular. */
  diferencia: number | null;
  sinRelevo: boolean;
  /** Por qué «sin relevo»: cae mucho o nadie con minutos. */
  motivo: "cae" | "nadie" | null;
  baja: boolean;
};

/**
 * Su recambio natural: del mismo puesto fino, no titular y no de baja, con
 * 90′ o más; primero los del mismo lado (en banda), y entre ellos el de más
 * minutos. El perfil del recambio se mide en las métricas del puesto del
 * titular, que es el sitio que ocupa.
 */
export function fondoDeArmario(delEquipo: FilaJugador[], titulares: string[], bajas: string[], refs: Referencias): Relevo[] {
  const esTitular = new Set(titulares);
  const deBaja = new Set(bajas);
  const usados = new Set<string>();
  const perfiles = titulares
    .map((t) => delEquipo.find((j) => j.jugador === t))
    .filter((j): j is FilaJugador => Boolean(j))
    .map((j) => perfilFino(j, refs))
    .filter((p): p is PerfilFino => p !== null);
  const orden = new Map(PUESTOS_FINOS.map((p, i) => [p.key, i]));
  return perfiles
    .sort((a, b) => (orden.get(a.puesto) ?? 0) - (orden.get(b.puesto) ?? 0) || a.lado.localeCompare(b.lado))
    .map((titular): Relevo => {
      const candidatos = delEquipo
        .filter((j) => !esTitular.has(j.jugador) && !deBaja.has(j.jugador) && !usados.has(j.jugador) && j.minutos >= MINUTOS_CONTAR && puestoFinoDe(j.posicion) === titular.puesto)
        .sort((a, b) => {
          const ladoA = titular.lado !== "C" && ladoFinoDe(a.posicion) === titular.lado ? 1 : 0;
          const ladoB = titular.lado !== "C" && ladoFinoDe(b.posicion) === titular.lado ? 1 : 0;
          return ladoB - ladoA || b.minutos - a.minutos;
        });
      const elegido = candidatos.find((j) => j.minutos >= MINUTOS_RELEVO) ?? candidatos[0] ?? null;
      if (elegido) usados.add(elegido.jugador);
      const recambio = elegido ? perfilFino(elegido, refs, titular.puesto) : null;
      const diferencia = recambio?.media != null && titular.media != null ? Math.round(recambio.media - titular.media) : null;
      const nadie = !recambio || recambio.minutos < MINUTOS_RELEVO;
      const cae = diferencia !== null && diferencia <= -CAIDA_SIN_RELEVO;
      return { titular, recambio, diferencia, sinRelevo: nadie || cae, motivo: nadie ? "nadie" : cae ? "cae" : null, baja: deBaja.has(titular.jugador) };
    });
}
