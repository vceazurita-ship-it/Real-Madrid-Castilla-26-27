/**
 * PROYECCIÓN DEL JUEGO · NUESTRA FASE CONTRA LA SUYA (24/12/2026, idea de X).
 *
 * Cada cruce enfrenta una fase nuestra con la OPUESTA del rival (nuestro
 * ataque con su defensa, y al revés), no la misma métrica en los dos equipos.
 * El valor es nuestro percentil en la fase menos el suyo en la opuesta, los
 * dos entre los equipos del grupo: + es ventaja nuestra, − ventaja suya.
 *
 * El percentil siempre es «bueno» (100 = el mejor): en lo que menos es mejor
 * (lo que se concede, las pérdidas, el PPDA) ya va invertido. Funciones puras
 * sobre la tabla equipo × partido de `base.ts` (Opta, sólo nuestro grupo).
 */

import { percentil } from "@/lib/opta";

import type { FilaPartido, Lado, Tabla } from "./base";

/** Por debajo de esta diferencia, el cruce está igualado. */
export const MIN_VENTAJA = 10;
/** Partidos con dato que necesita un equipo para entrar en la cuenta. */
export const MIN_PARTIDOS_FASE = 3;
/** Equipos con dato que necesita el grupo para que un percentil diga algo. */
const MIN_EQUIPOS = 8;

type Medida = {
  nombre: string;
  /** De qué fila sale: lo que hace el equipo o lo que le hacen. */
  lado: Lado;
  /** Se suman; con `den`, cociente de las sumas en %; sin él, por partido. */
  num: string[];
  den?: string;
  menosEsMejor: boolean;
  unidad: string;
  dec: number;
};

const M = {
  progresion: { nombre: "Progresión", lado: "propio", num: ["SeqEndInA3"], den: "Sequences", menosEsMejor: false, unidad: "% de sus secuencias llega al último tercio", dec: 0 },
  freno: { nombre: "Freno al avance", lado: "concede", num: ["SeqEndInA3"], den: "Sequences", menosEsMejor: true, unidad: "% de las secuencias en contra llega a su último tercio", dec: 0 },
  area: { nombre: "Presencia en el área", lado: "propio", num: ["TouchOpBox"], menosEsMejor: false, unidad: "toques en el área rival por partido", dec: 1 },
  proteccion: { nombre: "Protección del área", lado: "concede", num: ["TouchOpBox"], menosEsMejor: true, unidad: "toques en su área que concede por partido", dec: 1 },
  remate: { nombre: "Remate", lado: "propio", num: ["ExpG"], menosEsMejor: false, unidad: "xG por partido", dec: 2 },
  contencion: { nombre: "Contención de ocasiones", lado: "concede", num: ["ExpG"], menosEsMejor: true, unidad: "xG que concede por partido", dec: 2 },
  seguridad: { nombre: "Seguridad con balón", lado: "propio", num: ["PsLostD3"], menosEsMejor: true, unidad: "pérdidas en su propio tercio por partido", dec: 1 },
  presion: { nombre: "Presión", lado: "propio", num: ["PPDA"], menosEsMejor: true, unidad: "pases que deja dar antes de presionar (PPDA)", dec: 1 },
  cornerFavor: { nombre: "Córner a favor", lado: "propio", num: ["CrnrOnTgt", "CrnrOffTgt"], menosEsMejor: false, unidad: "remates tras córner por partido", dec: 1 },
  cornerContra: { nombre: "Córner en contra", lado: "concede", num: ["CrnrOnTgt", "CrnrOffTgt"], menosEsMejor: true, unidad: "remates tras córner que concede por partido", dec: 1 },
} satisfies Record<string, Medida>;

type ClaveMedida = keyof typeof M;

/** [la fase con balón, la opuesta sin balón]. */
const CRUCES: [ClaveMedida, ClaveMedida][] = [
  ["progresion", "freno"],
  ["area", "proteccion"],
  ["remate", "contencion"],
  ["seguridad", "presion"],
  ["cornerFavor", "cornerContra"],
];

export type LadoCruce = {
  nombre: string;
  percentil: number;
  valor: number;
  unidad: string;
  dec: number;
  /** Partidos con dato. */
  n: number;
};

export type CruceFases = {
  clave: string;
  nos: LadoCruce;
  riv: LadoCruce;
  /** Percentil nuestro − percentil suyo en la fase opuesta. */
  dif: number;
  ventaja: "nos" | "riv" | "igualado";
};

export type FasesEnfrentadas = {
  /** De mayor a menor ventaja nuestra. */
  conBalon: CruceFases[];
  sinBalon: CruceFases[];
  /** Equipos del grupo con los que se mide (el cruce que menos tenga). */
  equipos: number;
  /** El menor número de partidos con dato de cada uno. */
  partidos: { nos: number; riv: number };
};

function valorDe(t: Tabla, filas: FilaPartido[], m: Medida): { valor: number; n: number } | null {
  let suma = 0;
  let base = 0;
  let n = 0;
  for (const f of filas) {
    const v = (m.lado === "propio" ? f : t.contra.get(f))?.v;
    if (!v) continue;
    const xs = m.num.map((c) => v[c]);
    const den = m.den ? v[m.den] : 1;
    /* Sólo los partidos con todas las columnas: un hueco no cuenta como cero. */
    if (den == null || den <= 0 || xs.some((x) => x == null || !Number.isFinite(x))) continue;
    suma += xs.reduce<number>((s, x) => s + (x ?? 0), 0);
    base += den;
    n++;
  }
  if (n < MIN_PARTIDOS_FASE) return null;
  return { valor: (suma / base) * (m.den ? 100 : 1), n };
}

/** Los cruces con dato; null si no sale ninguno. */
export function fasesEnfrentadas(t: Tabla, nos: string, riv: string): FasesEnfrentadas | null {
  const porEquipo = new Map<string, FilaPartido[]>();
  for (const f of t.filas) {
    const suyas = porEquipo.get(f.equipo);
    if (suyas) suyas.push(f);
    else porEquipo.set(f.equipo, [f]);
  }

  let equipos = Infinity;
  const partidos = { nos: Infinity, riv: Infinity };
  const grupo = new Map<ClaveMedida, Map<string, { valor: number; n: number }>>();
  for (const k of Object.keys(M) as ClaveMedida[]) {
    const valores = new Map<string, { valor: number; n: number }>();
    for (const [e, filas] of porEquipo) {
      const v = valorDe(t, filas, M[k]);
      if (v) valores.set(e, v);
    }
    grupo.set(k, valores);
  }

  const lado = (k: ClaveMedida, equipo: string): LadoCruce | null => {
    const m = M[k];
    const valores = grupo.get(k);
    const yo = valores?.get(equipo);
    if (!valores || !yo || valores.size < MIN_EQUIPOS) return null;
    const p = percentil(yo.valor, [...valores.values()].map((x) => x.valor), m.menosEsMejor);
    return p == null ? null : { nombre: m.nombre, percentil: p, valor: yo.valor, unidad: m.unidad, dec: m.dec, n: yo.n };
  };

  const cruza = (nuestra: ClaveMedida, suya: ClaveMedida): CruceFases[] => {
    const a = lado(nuestra, nos);
    const b = lado(suya, riv);
    if (!a || !b) return [];
    equipos = Math.min(equipos, grupo.get(nuestra)?.size ?? Infinity, grupo.get(suya)?.size ?? Infinity);
    partidos.nos = Math.min(partidos.nos, a.n);
    partidos.riv = Math.min(partidos.riv, b.n);
    const dif = a.percentil - b.percentil;
    return [{ clave: `${nuestra}-${suya}`, nos: a, riv: b, dif, ventaja: Math.abs(dif) < MIN_VENTAJA ? "igualado" : dif > 0 ? "nos" : "riv" }];
  };
  const orden = (a: CruceFases, b: CruceFases) => b.dif - a.dif;
  const conBalon = CRUCES.flatMap(([con, sin]) => cruza(con, sin)).sort(orden);
  const sinBalon = CRUCES.flatMap(([con, sin]) => cruza(sin, con)).sort(orden);
  return conBalon.length || sinBalon.length ? { conBalon, sinBalon, equipos, partidos } : null;
}
