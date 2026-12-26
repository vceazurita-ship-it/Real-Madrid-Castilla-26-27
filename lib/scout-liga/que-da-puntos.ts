/*
|--------------------------------------------------------------------------
| ¿QUÉ ESTILO DA PUNTOS EN LA CATEGORÍA? (26/12/2026, idea de X)
|--------------------------------------------------------------------------
|
| Los 40 equipos con cinco rasgos de estilo y lo que sacan: puntos, xG a favor
| y pases al área por partido. Todo de Opta (`opta:equipos`), para que los dos
| grupos se midan con la misma vara (los Team Stats de Wyscout sólo están
| bajados para el nuestro).
|
| - Puntos: `P` ÷ `GM`; si no viene, del marcador de `opta:partidos`.
| - «Entradas al área»: Opta no da un recuento por equipo; lo más cercano que
|   hay de los 40 es `PsIntoPen`, pases al área (centros incluidos). En
|   pantalla se llama por su nombre.
| - Recta: mínimos cuadrados con los equipos del plano.
| - Directo al que sí le renta: % de largos por encima de la mediana, a una
|   desviación típica o más por encima de la recta y no por debajo de la media.
|
| Pura: sin React; la usa components/scout-liga/QueDaPuntos.tsx.
*/

import { num } from "@/lib/opta";

import type { EquipoLiga, FilaOpta, Grupo } from "./fuentes";
import { valorOptaEquipo } from "./equipos";
import { pearson } from "./familias";

/** Con menos partidos, los puntos por partido dicen poco: el equipo no entra. */
export const MIN_PARTIDOS = 5;
/** Con menos equipos no hay recta ni correlación. */
export const MIN_EQUIPOS = 8;

export type ClaveRasgo = "largos" | "presion" | "posesion" | "centros" | "progresivos";
export type ClaveFruto = "puntos" | "xg" | "area";

export type RasgoEstilo = { clave: ClaveRasgo; nombre: string; columna: string; /** Menos cifra es más rasgo (PPDA). */ inv?: boolean };

export const RASGOS_ESTILO: RasgoEstilo[] = [
  { clave: "largos", nombre: "% de pases largos", columna: "LongBall%" },
  { clave: "presion", nombre: "Presión alta (PPDA bajo)", columna: "PPDA", inv: true },
  { clave: "posesion", nombre: "Posesión", columna: "Poss%" },
  { clave: "centros", nombre: "Centros por partido", columna: "Crosses" },
  { clave: "progresivos", nombre: "Pases progresivos por partido", columna: "ProgPass" },
];

export type EquipoFruto = {
  equipo: EquipoLiga;
  partidos: number;
  /** % de pases largos, en tanto por cien. */
  largos: number | null;
  rasgos: Record<ClaveRasgo, number | null>;
  frutos: Record<ClaveFruto, number | null>;
};

/** Puntos por partido desde los marcadores, por si `opta:equipos` viniera sin la columna. */
function puntosDeMarcadores(partidos: FilaOpta[]): Map<string, number> {
  const porPartido = new Map<string, FilaOpta[]>();
  for (const f of partidos) {
    const p = String(f.partido ?? "");
    if (p) porPartido.set(p, [...(porPartido.get(p) ?? []), f]);
  }
  const suma = new Map<string, { pts: number; n: number }>();
  for (const filas of porPartido.values()) {
    if (filas.length !== 2) continue;
    filas.forEach((f, i) => {
      const otra = filas[1 - i];
      const gf = num(f.GF) ?? num(f.Goal);
      const gc = num(f.GA) ?? num(otra.GF) ?? num(otra.Goal);
      if (gf == null || gc == null) return;
      const id = String(f.teamId ?? "");
      const ya = suma.get(id) ?? { pts: 0, n: 0 };
      suma.set(id, { pts: ya.pts + (gf > gc ? 3 : gf === gc ? 1 : 0), n: ya.n + 1 });
    });
  }
  return new Map([...suma].map(([id, s]) => [id, s.pts / s.n]));
}

export function equiposConFruto(equipos: EquipoLiga[], filas: FilaOpta[], partidos: FilaOpta[]): EquipoFruto[] {
  const porId = new Map(filas.map((f) => [String(f.teamId ?? ""), f]));
  const marcadores = puntosDeMarcadores(partidos);
  const out: EquipoFruto[] = [];
  for (const e of equipos) {
    const f = e.teamId ? porId.get(e.teamId) : undefined;
    const gm = f ? num(f.GM) : null;
    if (!f || !e.teamId || gm == null || gm < MIN_PARTIDOS) continue;
    const p = num(f.P);
    const rasgos = Object.fromEntries(RASGOS_ESTILO.map((r) => [r.clave, valorOptaEquipo(f, r.columna)])) as Record<ClaveRasgo, number | null>;
    out.push({
      equipo: e,
      partidos: gm,
      largos: rasgos.largos == null ? null : rasgos.largos * 100,
      rasgos,
      frutos: {
        puntos: p != null ? p / gm : (marcadores.get(e.teamId) ?? null),
        xg: valorOptaEquipo(f, "ExpG"),
        area: valorOptaEquipo(f, "PsIntoPen"),
      },
    });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/*  RECTA Y QUIÉN SE SALE                                              */
/* ------------------------------------------------------------------ */

export type PuntoFruto = { e: EquipoFruto; x: number; y: number; /** Lo que saca de más (+) o de menos (−) que la recta. */ resto: number; renta: boolean };

export type LecturaFruto = {
  puntos: PuntoFruto[];
  /** null con menos de MIN_EQUIPOS o sin variación. */
  recta: { pendiente: number; corte: number; r: number } | null;
  mediaY: number;
  medianaX: number;
};

const media = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
const mediana = (xs: number[]) => {
  const o = [...xs].sort((a, b) => a - b);
  const m = Math.floor(o.length / 2);
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
};

export function lecturaFruto(equipos: EquipoFruto[], fruto: ClaveFruto): LecturaFruto {
  const base = equipos
    .map((e) => ({ e, x: e.largos, y: e.frutos[fruto] }))
    .filter((p): p is { e: EquipoFruto; x: number; y: number } => p.x != null && p.y != null);
  if (!base.length) return { puntos: [], recta: null, mediaY: 0, medianaX: 0 };
  const mx = media(base.map((p) => p.x));
  const mediaY = media(base.map((p) => p.y));
  const medianaX = mediana(base.map((p) => p.x));
  const r = base.length >= MIN_EQUIPOS ? pearson(base) : null;
  if (r == null) return { puntos: base.map((p) => ({ ...p, resto: 0, renta: false })), recta: null, mediaY, medianaX };
  const sxx = base.reduce((s, p) => s + (p.x - mx) ** 2, 0);
  const pendiente = base.reduce((s, p) => s + (p.x - mx) * (p.y - mediaY), 0) / sxx;
  const corte = mediaY - pendiente * mx;
  const restos = base.map((p) => p.y - (corte + pendiente * p.x));
  const tipica = Math.sqrt(restos.reduce((s, d) => s + d * d, 0) / restos.length);
  return {
    puntos: base.map((p, i) => ({ ...p, resto: restos[i], renta: tipica > 0 && p.x > medianaX && restos[i] >= tipica && p.y >= mediaY })),
    recta: { pendiente, corte, r },
    mediaY,
    medianaX,
  };
}

/* ------------------------------------------------------------------ */
/*  CORRELACIÓN DE CADA RASGO CON LOS PUNTOS                           */
/* ------------------------------------------------------------------ */

export type Correlacion = { r: number; n: number; /** Se distingue del azar (95 %, aprox.). */ clara: boolean } | null;

/** |r| a partir del cual no es azar al 95 % con n equipos (aproximación 1,96 ÷ √n). */
export const umbralAzar = (n: number) => 1.96 / Math.sqrt(n);

function correlacion(equipos: EquipoFruto[], rasgo: RasgoEstilo): Correlacion {
  const ps = equipos
    .map((e) => ({ x: e.rasgos[rasgo.clave], y: e.frutos.puntos }))
    .filter((p): p is { x: number; y: number } => p.x != null && p.y != null);
  if (ps.length < MIN_EQUIPOS) return null;
  const r = pearson(ps);
  if (r == null) return null;
  return { r: rasgo.inv ? -r : r, n: ps.length, clara: Math.abs(r) >= umbralAzar(ps.length) };
}

export type FilaCorrelacion = { rasgo: RasgoEstilo; ambos: Correlacion; grupos: Record<Grupo, Correlacion> };

/** Los cinco rasgos, del que más acompaña a los puntos al que más va en contra (con los dos grupos juntos). */
export function correlacionesConPuntos(equipos: EquipoFruto[]): FilaCorrelacion[] {
  const de = (g: Grupo) => equipos.filter((e) => e.equipo.grupo === g);
  return RASGOS_ESTILO.map((rasgo) => ({ rasgo, ambos: correlacion(equipos, rasgo), grupos: { 0: correlacion(de(0), rasgo), 1: correlacion(de(1), rasgo) } }))
    .filter((f) => f.ambos || f.grupos[0] || f.grupos[1])
    .sort((a, b) => (b.ambos?.r ?? -2) - (a.ambos?.r ?? -2));
}
