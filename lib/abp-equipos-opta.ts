/*
| EL BALÓN PARADO DE CADA EQUIPO, CON OPTA (10/12/2026)
|
| El analista: «en ABP a favor y en contra y el análisis de ABP de Opta, más
| visualizaciones del ABP en contra: goles, remates, uno que combine ambos,
| xG en contra o uno que combine todo; con botón con/sin penaltis; muchas y
| que se puedan plegar».
|
| De `opta:remates` (cada remate de la categoría con su `ShotPlayStyle`) y
| `opta:partidos` (los partidos de cada equipo y su grupo). Un remate es de
| balón parado si su jugada es Corner, Free Kick Set Piece, Direct Free Kick,
| Throw-in o Penalty. «A favor» = los remates del equipo; «en contra» = los
| remates de sus rivales contra él (`rivalId`). Los autogoles no son remates
| en Opta y no entran.
|
| Sólo cálculo (lo pinta components/abp/AbpEquipoAEquipo.tsx).
*/

import type { TablaOpta } from "@/lib/opta";
import { gruposDePartidos } from "@/lib/opta-abp";
import type { Remate } from "@/lib/opta-eventos";

export type TipoAbpEq = "corner" | "falta" | "directa" | "banda" | "penalti";
export type LadoEq = "favor" | "contra";

export const TIPOS_ABP_EQ: { t: TipoAbpEq; texto: string; corto: string }[] = [
  { t: "corner", texto: "Córner", corto: "córner" },
  { t: "falta", texto: "Falta lateral", corto: "falta lateral" },
  { t: "directa", texto: "Falta directa", corto: "falta directa" },
  { t: "banda", texto: "Saque de banda", corto: "banda" },
  { t: "penalti", texto: "Penalti", corto: "penalti" },
];

export const TIPO_DE_SITUACION: Record<string, TipoAbpEq> = {
  Corner: "corner",
  "Free Kick Set Piece": "falta",
  "Direct Free Kick": "directa",
  "Throw-in": "banda",
  Penalty: "penalti",
};

export type Cuenta = { remates: number; aPuerta: number; goles: number; xG: number; cabeza: number };

const cero = (): Cuenta => ({ remates: 0, aPuerta: 0, goles: 0, xG: 0, cabeza: 0 });

const suma = (c: Cuenta, r: Remate) => {
  c.remates++;
  if (r.aPuerta) c.aPuerta++;
  if (r.gol) c.goles++;
  c.xG += r.xG;
  if (r.cuerpo === "Head") c.cabeza++;
};

export type PartidoEq = { partido: string; fecha: string; rival: string; rivalId: string; cuenta: Cuenta };

export type FilaEq = {
  teamId: string;
  equipo: string;
  grupo: number | null;
  partidos: number;
  total: Cuenta;
  porTipo: Record<TipoAbpEq, Cuenta>;
  /** Cada partido del equipo, del más antiguo al último (también los de 0 remates). */
  serie: PartidoEq[];
  /** Los remates que cuentan para el equipo (con los filtros), para mapas, minutos y rematadores (11/12/2026). */
  lista: Remate[];
};

/**
 * Los filtros comunes de la pestaña (11/12/2026, el analista: «varios filtros
 * o selectores que afecten a todas las visualizaciones a la vez»): `ventana`
 * = los últimos N partidos de cada equipo (0, la temporada) y `admite` = qué
 * remate entra (parte, marcador, cuerpo…).
 */
export type OpcionesEq = { ventana?: number; admite?: (r: Remate) => boolean };

type PartidoBase = { partido: string; fecha: string; teamId: string; equipo: string };

/** Los partidos de cada equipo (de `opta:partidos`, dos filas por partido) con su rival. */
function partidosPorEquipo(t: TablaOpta | null) {
  const out = new Map<string, { partido: string; fecha: string; rival: string; rivalId: string }[]>();
  const nombres = new Map<string, string>();
  if (!t) return { out, nombres };
  const [iP, iF, iT, iE] = ["partido", "fecha", "teamId", "equipo"].map((c) => t.cols.indexOf(c));
  const porPartido = new Map<string, PartidoBase[]>();
  for (const f of t.filas) {
    const fila = { partido: String(f[iP] ?? ""), fecha: String(f[iF] ?? ""), teamId: String(f[iT] ?? ""), equipo: String(f[iE] ?? "") };
    if (!fila.partido || !fila.teamId) continue;
    nombres.set(fila.teamId, fila.equipo);
    const l = porPartido.get(fila.partido) ?? [];
    if (!l.some((x) => x.teamId === fila.teamId)) l.push(fila);
    porPartido.set(fila.partido, l);
  }
  for (const [partido, l] of porPartido) {
    if (l.length !== 2) continue;
    for (const [a, b] of [
      [l[0], l[1]],
      [l[1], l[0]],
    ]) {
      const lista = out.get(a.teamId) ?? [];
      lista.push({ partido, fecha: a.fecha.slice(0, 10), rival: b.equipo, rivalId: b.teamId });
      out.set(a.teamId, lista);
    }
  }
  for (const l of out.values()) l.sort((a, b) => a.fecha.localeCompare(b.fecha));
  return { out, nombres };
}

/**
 * Una fila por equipo con lo que hace (favor) o le hacen (contra) a balón
 * parado, sólo con los tipos pedidos.
 */
export function filasAbpEquipos(
  remates: Remate[],
  partidosT: TablaOpta | null,
  lado: LadoEq,
  tipos: TipoAbpEq[],
  nombreDe: (teamId: string, nombre: string) => string,
  opciones: OpcionesEq = {},
): FilaEq[] {
  const { out: todos, nombres } = partidosPorEquipo(partidosT);
  const ventana = opciones.ventana ?? 0;
  /* Los últimos N partidos de cada equipo (la lista ya va del más antiguo al último). */
  const partidos = new Map([...todos].map(([id, l]) => [id, ventana > 0 ? l.slice(-ventana) : l]));
  const grupos = gruposDePartidos(partidosT);
  const filas = new Map<string, FilaEq>();
  const porPartido = new Map<string, Map<string, Cuenta>>();

  for (const [teamId, lista] of partidos) {
    filas.set(teamId, {
      teamId,
      equipo: nombreDe(teamId, nombres.get(teamId) ?? teamId),
      grupo: grupos.get(teamId) ?? null,
      partidos: lista.length,
      total: cero(),
      porTipo: { corner: cero(), falta: cero(), directa: cero(), banda: cero(), penalti: cero() },
      serie: [],
      lista: [],
    });
    porPartido.set(teamId, new Map(lista.map((p) => [p.partido, cero()])));
  }

  for (const r of remates) {
    const tipo = TIPO_DE_SITUACION[r.situacion];
    if (!tipo || !tipos.includes(tipo)) continue;
    if (opciones.admite && !opciones.admite(r)) continue;
    const id = lado === "favor" ? r.teamId : r.rivalId;
    const f = filas.get(id);
    if (!f) continue;
    const c = porPartido.get(id)?.get(r.partido);
    /* Fuera de la ventana de partidos del equipo, no cuenta. */
    if (!c) continue;
    suma(f.total, r);
    suma(f.porTipo[tipo], r);
    suma(c, r);
    f.lista.push(r);
  }

  for (const f of filas.values()) {
    const cuentas = porPartido.get(f.teamId);
    f.serie = (partidos.get(f.teamId) ?? []).map((p) => ({ ...p, cuenta: cuentas?.get(p.partido) ?? cero() }));
  }

  return [...filas.values()].filter((f) => f.partidos > 0);
}

/* ---------------- métricas de cada fila ---------------- */

export type ClaveEq = "goles" | "remates" | "aPuerta" | "xG" | "xGRemate" | "golesXG" | "conversion" | "cabeza";

export type MetricaEq = {
  clave: ClaveEq;
  nombre: string;
  corto: string;
  /** Por partido tiene sentido (si no, es un cociente). */
  porPartido: boolean;
  /** A favor, más es mejor; en contra, al revés (salvo lo que no se juzga). */
  juzga: boolean;
  decimales: number;
  pct?: boolean;
};

export const METRICAS_EQ: MetricaEq[] = [
  { clave: "goles", nombre: "Goles", corto: "Goles", porPartido: true, juzga: true, decimales: 2 },
  { clave: "remates", nombre: "Remates", corto: "Remates", porPartido: true, juzga: true, decimales: 2 },
  { clave: "aPuerta", nombre: "Remates a puerta", corto: "A puerta", porPartido: true, juzga: true, decimales: 2 },
  { clave: "xG", nombre: "Goles esperados (xG)", corto: "xG", porPartido: true, juzga: true, decimales: 2 },
  { clave: "xGRemate", nombre: "xG por remate", corto: "xG/remate", porPartido: false, juzga: true, decimales: 3 },
  { clave: "conversion", nombre: "De remate a gol", corto: "Conversión", porPartido: false, juzga: true, decimales: 1, pct: true },
  { clave: "golesXG", nombre: "Goles − xG", corto: "Gol − xG", porPartido: false, juzga: true, decimales: 1 },
  { clave: "cabeza", nombre: "Remates de cabeza", corto: "De cabeza", porPartido: true, juzga: false, decimales: 2 },
];

export const metricaEq = (c: ClaveEq) => METRICAS_EQ.find((m) => m.clave === c) as MetricaEq;

/** El valor de una métrica para una cuenta (por partido si `pp` y la métrica lo admite). */
export function valorEq(c: Cuenta, partidos: number, clave: ClaveEq, pp: boolean): number | null {
  const div = pp && metricaEq(clave).porPartido ? Math.max(1, partidos) : 1;
  switch (clave) {
    case "goles":
      return c.goles / div;
    case "remates":
      return c.remates / div;
    case "aPuerta":
      return c.aPuerta / div;
    case "xG":
      return c.xG / div;
    case "cabeza":
      return c.cabeza / div;
    case "xGRemate":
      return c.remates ? c.xG / c.remates : null;
    case "conversion":
      return c.remates ? (c.goles / c.remates) * 100 : null;
    case "golesXG":
      return c.goles - c.xG;
  }
}

/** ¿Es bueno que el valor sea alto? A favor sí; en contra no. «Goles − xG» en contra: menos es mejor (encajar menos de lo esperado). */
export const mejorAltoEq = (lado: LadoEq) => lado === "favor";

export function medianaEq(v: number[]) {
  if (!v.length) return 0;
  const s = [...v].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Percentil 0-100 de `v` en la muestra, ya en el sentido bueno (100 = el mejor). */
export function percentilEq(v: number, muestra: number[], mejorAlto: boolean) {
  if (muestra.length < 2) return 50;
  const peores = muestra.filter((x) => (mejorAlto ? x < v : x > v)).length;
  const iguales = muestra.filter((x) => x === v).length - 1;
  return Math.round(((peores + iguales / 2) / (muestra.length - 1)) * 100);
}
