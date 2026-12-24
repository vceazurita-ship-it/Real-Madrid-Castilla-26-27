/**
 * ¿EQUIPO RELACIONISTA? TRES FILTROS, SEIS MÉTRICAS (24/12/2026, idea de X).
 *
 * La lámina de @AlexDeLlano («Tres filtros estadísticos para cazar a un equipo
 * relacionista», a raíz del vídeo de @migquintana sobre la corriente
 * relacionista) mide al Racing contra las 5 grandes ligas con Opta:
 *
 *   01 Asociación corta y muy rápida (descarta a los directos)
 *        pase medio en jugada < 16 m (media europea 17,4)
 *        combinaciones < 15 m y < 3 s > 25 % (media 21,8)
 *   02 Estrechez extrema por sobrecarga de costado (descarta el posicionalismo clásico)
 *        anchura en posesiones largas < 13 m (posicionalistas 14,7-15,7)
 *        pases seguidos en el mismo lado > 80 % (posicionalistas 76,5-78,8)
 *   03 Rechazo al cambio de orientación y al balón largo
 *        cambios de orientación (> 35 m a lo ancho) < 1 % (media 1,49)
 *        pases largos < 7,5 % (media 10,4)
 *
 * Aquí, los 40 equipos de Primera RFEF con el documento `opta:relacionista`
 * (scripts/opta-relacionista.mjs, desde el evento a evento de cada partido;
 * las definiciones exactas están en la cabecera del script y en la ayuda).
 *
 * Los umbrales de la lámina son de las 5 grandes: en nuestra liga se pasa más
 * largo y se combina menos, así que con su vara casi nadie pasa los filtros.
 * Por eso hay dos varas: «Nuestra liga» (por defecto: el tercio más
 * relacionista de los equipos comparados en cada métrica, percentil 33 o 67) y
 * «Lámina (5 grandes)», con sus cifras tal cual.
 *
 * Cuentas puras, sin React.
 */

export const DOC_RELACIONISTA = "opta:relacionista";

/** [fecha, partido, ...contadores en el orden de `contadores`]. */
export type PartidoContado = (string | number)[];
export type EquipoRelacionista = { teamId: string; nombre: string; grupo: number; castilla: boolean; partidos: PartidoContado[] };
export type DocRelacionista = {
  actualizado: string;
  version: number;
  contadores: string[];
  umbrales?: Record<string, number>;
  partidos: number;
  hasta: string;
  equipos: EquipoRelacionista[];
};

export type ClaveMetrica = "pase" | "rapidas" | "anchura" | "mismoLado" | "cambios" | "largos";
export type Vara = "liga" | "lamina";
export type Periodo = "temporada" | "ultimos5";
export type Estilo = "relacionista" | "posicional" | "directo" | "mixto";

export type MetricaRelacionista = {
  clave: ClaveMetrica;
  filtro: 0 | 1 | 2;
  nombre: string;
  unidad: "m" | "%";
  /** true: lo relacionista es tener MENOS (pase corto, poca anchura, pocos cambios y pocos largos). */
  menos: boolean;
  /** El umbral de la lámina. */
  umbral: number;
  /** La referencia europea de la lámina: una media o el rango de los posicionalistas. */
  europa: { media?: number; rango?: [number, number]; texto: string };
  /** Cómo se cuenta aquí (para el ⓘ). */
  define: string;
};

export const METRICAS: MetricaRelacionista[] = [
  {
    clave: "pase",
    filtro: 0,
    nombre: "Longitud media del pase en jugada",
    unidad: "m",
    menos: true,
    umbral: 16,
    europa: { media: 17.4, texto: "media europea 17,4 m" },
    define: "Media de los metros de cada pase en jugada (de dónde sale a dónde acaba, campo de 105 × 68).",
  },
  {
    clave: "rapidas",
    filtro: 0,
    nombre: "Combinaciones cortas y rápidas",
    unidad: "%",
    menos: false,
    umbral: 25,
    europa: { media: 21.8, texto: "media europea 21,8 %" },
    define: "% del total de pases en jugada que son cortos (< 15 m) y los da quien recibió ese balón de un compañero menos de 3 s antes (Opta da el segundo entero).",
  },
  {
    clave: "anchura",
    filtro: 1,
    nombre: "Anchura en posesiones largas",
    unidad: "m",
    menos: true,
    umbral: 13,
    europa: { rango: [14.7, 15.7], texto: "posicionalistas 14,7-15,7 m" },
    define: "En cada posesión de 8 pases o más, cuánto se abre el balón a lo ancho (desviación típica, en metros, de sus toques y destinos de pase); media de esas posesiones. La lámina no publica su fórmula: la escala se parece, pero compárala con la liga.",
  },
  {
    clave: "mismoLado",
    filtro: 1,
    nombre: "Pases seguidos en el mismo lado",
    unidad: "%",
    menos: false,
    umbral: 80,
    europa: { rango: [76.5, 78.8], texto: "posicionalistas 76,5-78,8 %" },
    define: "De cada dos pases en jugada seguidos de la misma posesión, % en que los dos salen de la misma mitad del campo a lo ancho.",
  },
  {
    clave: "cambios",
    filtro: 2,
    nombre: "Cambios de orientación largos",
    unidad: "%",
    menos: true,
    umbral: 1,
    europa: { media: 1.49, texto: "media europea 1,49 %" },
    define: "% de pases en jugada que cruzan más de 35 m a lo ancho, sin los que acaban en el área rival (centros). Más que el «cambio de juego» de Opta, que pide más recorrido.",
  },
  {
    clave: "largos",
    filtro: 2,
    nombre: "Pases largos",
    unidad: "%",
    menos: true,
    umbral: 7.5,
    europa: { media: 10.4, texto: "media europea 10,4 %" },
    define: "% de pases en jugada de 32 m o más (el balón largo de Opta: 35 yardas). Se acerca al «% de balón largo» de Opta (Castilla: 10,5 % aquí, 10,0 % en Opta).",
  },
];

export const FILTROS: { n: string; titulo: string; descarta: string; claves: [ClaveMetrica, ClaveMetrica] }[] = [
  { n: "01", titulo: "Asociación corta y muy rápida", descarta: "descarta a los directos", claves: ["pase", "rapidas"] },
  { n: "02", titulo: "Estrechez por sobrecarga de costado", descarta: "descarta el posicionalismo clásico", claves: ["anchura", "mismoLado"] },
  { n: "03", titulo: "Sin cambios de orientación ni balón largo", descarta: "descarta a quien abre o rifa", claves: ["cambios", "largos"] },
];

export const NOMBRE_ESTILO: Record<Estilo, string> = { relacionista: "Relacionista", posicional: "Posicional", directo: "Directo", mixto: "Mixto" };

/** Con menos partidos, la fila sale como tendencia y no cuenta para los umbrales ni para la media. */
export const MINIMO_PARTIDOS = 3;

export type ValoresEquipo = { pj: number; v: Record<ClaveMetrica, number | null> };

/** Las seis cifras de un equipo: suma de sus partidos (la temporada o los 5 últimos) y luego el cociente. */
export function valoresDe(e: EquipoRelacionista, contadores: string[], periodo: Periodo): ValoresEquipo {
  const lista = periodo === "ultimos5" ? [...e.partidos].sort((a, b) => String(a[0]).localeCompare(String(b[0]))).slice(-5) : e.partidos;
  const s: Record<string, number> = {};
  for (const k of contadores) s[k] = 0;
  for (const p of lista) contadores.forEach((k, i) => (s[k] += Number(p[i + 2]) || 0));
  const div = (a: number, b: number, x = 1) => (b > 0 ? (a / b) * x : null);
  return {
    pj: lista.length,
    v: {
      pase: div(s.metros, s.pases),
      rapidas: div(s.rapidas, s.pases, 100),
      anchura: div(s.anchura, s.posLargas),
      mismoLado: div(s.mismoLado, s.pares, 100),
      cambios: div(s.cambios, s.pases, 100),
      largos: div(s.largos, s.pases, 100),
    },
  };
}

/** Cuantil con interpolación lineal (q de 0 a 1). */
export function cuantil(xs: number[], q: number): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const pos = (s.length - 1) * q;
  const i = Math.floor(pos);
  const f = pos - i;
  return s[i + 1] != null ? s[i] + (s[i + 1] - s[i]) * f : s[i];
}

/** Percentil (0-100) orientado: 100 = el más relacionista de la muestra. */
function percentilRelacional(valor: number | null, muestra: number[], menos: boolean): number | null {
  if (valor == null || !muestra.length) return null;
  const mejores = muestra.filter((x) => (menos ? x > valor : x < valor)).length;
  const iguales = muestra.filter((x) => x === valor).length;
  return Math.round(((mejores + iguales / 2) / muestra.length) * 100);
}

export type FilaRelacionista = {
  teamId: string;
  nombre: string;
  grupo: number;
  castilla: boolean;
  pj: number;
  /** Menos de MINIMO_PARTIDOS: tendencia. */
  corta: boolean;
  v: Record<ClaveMetrica, number | null>;
  cumple: Record<ClaveMetrica, boolean>;
  /** Pasa cada filtro (las dos métricas). */
  pasa: [boolean, boolean, boolean];
  n: number;
  estilo: Estilo;
  /** Media de los seis percentiles orientados (100 = lo más relacionista de los comparados). */
  indice: number | null;
};

export type LecturaRelacionista = {
  filas: FilaRelacionista[];
  umbral: Record<ClaveMetrica, number | null>;
  media: Record<ClaveMetrica, number | null>;
  /** Para «directo»: pase medio y % de largos por encima de esto. */
  directo: { pase: number | null; largos: number | null };
  /** Equipos con partidos suficientes en la comparación. */
  comparados: number;
};

/**
 * La lectura de los equipos de `grupos` (1 = el del Castilla, 2 = el otro).
 * Los umbrales relativos y la media salen de esos mismos equipos.
 */
export function lecturaRelacionista(doc: DocRelacionista, opciones: { grupos: number[]; vara: Vara; periodo: Periodo }): LecturaRelacionista {
  const { grupos, vara, periodo } = opciones;
  const base = doc.equipos
    .filter((e) => grupos.includes(e.grupo))
    .map((e) => ({ e, ...valoresDe(e, doc.contadores, periodo) }))
    .filter((x) => x.pj > 0);
  const llenos = base.filter((x) => x.pj >= MINIMO_PARTIDOS);
  const muestra = (k: ClaveMetrica) => llenos.map((x) => x.v[k]).filter((v): v is number => v != null && Number.isFinite(v));
  const umbral = {} as Record<ClaveMetrica, number | null>;
  const media = {} as Record<ClaveMetrica, number | null>;
  for (const m of METRICAS) {
    const xs = muestra(m.clave);
    media[m.clave] = xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
    umbral[m.clave] = vara === "lamina" ? m.umbral : cuantil(xs, m.menos ? 1 / 3 : 2 / 3);
  }
  const directo =
    vara === "lamina"
      ? { pase: METRICAS[0].europa.media ?? null, largos: METRICAS[5].europa.media ?? null }
      : { pase: cuantil(muestra("pase"), 2 / 3), largos: cuantil(muestra("largos"), 2 / 3) };
  const filas: FilaRelacionista[] = base.map(({ e, pj, v }) => {
    const cumple = {} as Record<ClaveMetrica, boolean>;
    for (const m of METRICAS) {
      const x = v[m.clave];
      const u = umbral[m.clave];
      cumple[m.clave] = x != null && u != null && (m.menos ? x < u : x > u);
    }
    const pasa = FILTROS.map((f) => cumple[f.claves[0]] && cumple[f.claves[1]]) as [boolean, boolean, boolean];
    const n = pasa.filter(Boolean).length;
    const esDirecto = v.pase != null && v.largos != null && directo.pase != null && directo.largos != null && v.pase > directo.pase && v.largos > directo.largos;
    const estilo: Estilo = n === 3 ? "relacionista" : pasa[0] && pasa[2] && !pasa[1] ? "posicional" : !pasa[0] && !pasa[2] && esDirecto ? "directo" : "mixto";
    const ps = METRICAS.map((m) => percentilRelacional(v[m.clave], muestra(m.clave), m.menos)).filter((p): p is number => p != null);
    return {
      teamId: e.teamId,
      nombre: e.nombre,
      grupo: e.grupo,
      castilla: e.castilla,
      pj,
      corta: pj < MINIMO_PARTIDOS,
      v,
      cumple,
      pasa,
      n,
      estilo,
      indice: ps.length ? Math.round(ps.reduce((a, b) => a + b, 0) / ps.length) : null,
    };
  });
  filas.sort((a, b) => Number(a.corta) - Number(b.corta) || b.n - a.n || (b.indice ?? -1) - (a.indice ?? -1) || a.nombre.localeCompare(b.nombre, "es"));
  return { filas, umbral, media, directo, comparados: llenos.length };
}
