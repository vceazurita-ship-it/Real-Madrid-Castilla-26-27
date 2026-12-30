/**
 * SE PARECE A… (/duelos, 30/12/2026, idea de X aprobada por el analista).
 *
 * Para cada jugador suyo, los dos más parecidos del mismo puesto entre los
 * rivales a los que el Castilla ya se ha enfrentado esta temporada: «este
 * extremo es como aquel del Antequera», y lo que aquel nos hizo.
 *
 * - Perfil: los percentiles por 90 de las métricas con lectura de su puesto
 *   (`METRICAS_DEL_PUESTO`, las mismas de la radiografía y de «El once de un
 *   vistazo»), contra los de su puesto en la categoría con 450′ o más.
 * - Distancia: la raíz de la media de las diferencias al cuadrado, en puntos
 *   de percentil, sobre las métricas que tienen los dos (4 como mínimo).
 * - Cuentan los que tienen 450′ o más y no son de su mismo equipo.
 * - Las 4 métricas en que más coinciden y la que más los separa.
 * - Lo que hizo aquel contra nosotros (Opta, `opta:jugadores-partidos`):
 *   remates, xG y ocasiones creadas de ese partido llevadas a 90′, frente a su
 *   media por 90 en el resto de sus partidos.
 *
 * Funciones puras: ni una cifra de Wyscout u Opta aquí.
 */
import type { FilaJugador } from "@/lib/data-analisis/leer";
import { puestoDe, type Puesto } from "@/lib/data-analisis/individual";
import { mismoEquipo } from "@/lib/data-analisis/nombres";
import { METRICAS_DEL_PUESTO } from "@/lib/rivals/metricas-del-puesto";
import { percentilEn, type MetricaPercentil } from "@/lib/rivals/hueco-plantilla";

export const MINUTOS_PARECIDO = 450;
/** Métricas en común como mínimo para comparar dos perfiles. */
const COMUNES_MIN = 4;
export const COINCIDEN = 4;

export type Vara = Map<Puesto, FilaJugador[]>;

export function varaPorPuesto(jugadores: FilaJugador[]): Vara {
  const m: Vara = new Map();
  for (const j of jugadores) {
    if (j.temporada !== "actual" || j.minutos < MINUTOS_PARECIDO) continue;
    const p = puestoDe(j.posicion);
    const l = m.get(p) ?? [];
    l.push(j);
    m.set(p, l);
  }
  return m;
}

/** Sus percentiles en las métricas de un puesto, por columna. */
export function perfilDePuesto(fila: FilaJugador, puesto: Puesto, vara: Vara): Map<string, MetricaPercentil> {
  const contra = vara.get(puesto) ?? [];
  const m = new Map<string, MetricaPercentil>();
  for (const c of METRICAS_DEL_PUESTO[puesto] ?? []) {
    const r = percentilEn(fila, c, contra);
    if (r) m.set(c, r);
  }
  return m;
}

export type Coincidencia = { columna: string; nombre: string; suyo: number; otro: number; diferencia: number };

export type Parecido = {
  fila: FilaJugador;
  /** En puntos de percentil (0 = idénticos). */
  distancia: number;
  coinciden: Coincidencia[];
  separa: Coincidencia | null;
};

export function parecidos(fila: FilaJugador, jugadores: FilaJugador[], enfrentados: string[], vara: Vara, cuantos = 2): Parecido[] {
  if (fila.minutos < 90 || !enfrentados.length) return [];
  const puesto = puestoDe(fila.posicion);
  if (puesto === "POR") return [];
  const mio = perfilDePuesto(fila, puesto, vara);
  if (mio.size < COMUNES_MIN) return [];
  const candidatos = jugadores.filter(
    (j) =>
      j !== fila &&
      j.temporada === "actual" &&
      j.minutos >= MINUTOS_PARECIDO &&
      puestoDe(j.posicion) === puesto &&
      !mismoEquipo(j.equipo, fila.equipo) &&
      enfrentados.some((e) => mismoEquipo(j.equipo, e)),
  );
  const salida: Parecido[] = [];
  for (const j of candidatos) {
    const suyo = perfilDePuesto(j, puesto, vara);
    const comunes: Coincidencia[] = [];
    for (const [c, a] of mio) {
      const b = suyo.get(c);
      if (b) comunes.push({ columna: c, nombre: a.nombre, suyo: a.percentil, otro: b.percentil, diferencia: Math.abs(a.percentil - b.percentil) });
    }
    if (comunes.length < COMUNES_MIN) continue;
    const distancia = Math.sqrt(comunes.reduce((s, x) => s + x.diferencia ** 2, 0) / comunes.length);
    const orden = [...comunes].sort((a, b) => a.diferencia - b.diferencia);
    salida.push({ fila: j, distancia, coinciden: orden.slice(0, Math.min(COINCIDEN, orden.length - 1)), separa: orden[orden.length - 1] ?? null });
  }
  return salida.sort((a, b) => a.distancia - b.distancia).slice(0, cuantos);
}

/* ------------------------------------------------------------------ */
/*  LO QUE HIZO CONTRA NOSOTROS (Opta)                                 */
/* ------------------------------------------------------------------ */

type Fila = Record<string, unknown>;
const n = (v: unknown) => {
  const x = typeof v === "number" ? v : Number(v);
  return Number.isFinite(x) ? x : 0;
};

export const CIFRAS_CONTRA: { col: string; nombre: string; decimales: number }[] = [
  { col: "ShtIncBl", nombre: "Remates", decimales: 1 },
  { col: "ExpG", nombre: "xG", decimales: 2 },
  { col: "Chance", nombre: "Ocasiones creadas", decimales: 1 },
];

/** Jugó al menos esto contra nosotros para que se diga. */
export const MINUTOS_CONTRA_MIN = 20;
/** Su media sale de al menos esto en el resto de partidos. */
export const MINUTOS_MEDIA_MIN = 270;

export type ContraNosotros = {
  partido: string;
  fecha: string;
  minutos: number;
  cifras: { nombre: string; decimales: number; ese: number; por90: number; media90: number }[];
};

/**
 * Su partido contra el Castilla (el más reciente si hay dos) frente a su media
 * por 90 en el resto. `partidosContra` son los ids de partido de Opta en que
 * jugaron los dos equipos.
 */
export function contraNosotros(playerId: string, filas: Fila[], partidosContra: Map<string, string>): ContraNosotros | null {
  const suyas = filas.filter((f) => String(f.playerId ?? "") === playerId && n(f.Min) > 0);
  const contra = suyas
    .filter((f) => partidosContra.has(String(f.partido ?? "")))
    .sort((a, b) => (partidosContra.get(String(b.partido)) ?? "").localeCompare(partidosContra.get(String(a.partido)) ?? ""))[0];
  if (!contra || n(contra.Min) < MINUTOS_CONTRA_MIN) return null;
  const resto = suyas.filter((f) => !partidosContra.has(String(f.partido ?? "")));
  const minResto = resto.reduce((s, f) => s + n(f.Min), 0);
  if (minResto < MINUTOS_MEDIA_MIN) return null;
  const min = n(contra.Min);
  return {
    partido: String(contra.partido),
    fecha: partidosContra.get(String(contra.partido)) ?? "",
    minutos: Math.round(min),
    cifras: CIFRAS_CONTRA.map((c) => ({
      nombre: c.nombre,
      decimales: c.decimales,
      ese: n(contra[c.col]),
      por90: (n(contra[c.col]) / min) * 90,
      media90: (resto.reduce((s, f) => s + n(f[c.col]), 0) / minResto) * 90,
    })),
  };
}

/** Los partidos (id → fecha) que el Castilla jugó contra cada equipo de Opta, de `opta:partidos`. */
export function partidosContraCastilla(partidos: Fila[], castillaId: string): Map<string, Map<string, string>> {
  const equiposDe = new Map<string, Set<string>>();
  const fechaDe = new Map<string, string>();
  for (const f of partidos) {
    const id = String(f.partido ?? "");
    const t = String(f.teamId ?? "");
    if (!id || !t) continue;
    const s = equiposDe.get(id) ?? new Set<string>();
    s.add(t);
    equiposDe.set(id, s);
    const fe = String(f.fecha ?? "").slice(0, 10);
    if (fe) fechaDe.set(id, fe);
  }
  const salida = new Map<string, Map<string, string>>();
  for (const [id, s] of equiposDe) {
    if (!s.has(castillaId)) continue;
    for (const t of s) {
      if (t === castillaId) continue;
      const m = salida.get(t) ?? new Map<string, string>();
      m.set(id, fechaDe.get(id) ?? "");
      salida.set(t, m);
    }
  }
  return salida;
}
