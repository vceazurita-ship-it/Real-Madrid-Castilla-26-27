/**
 * COMPARAR PARTIDOS (16/12/2026).
 *
 * El analista: «crea una subsección de comparación de partidos super completa y
 * clara dentro del área de condicional».
 *
 * Cada partido deja en el índice (`condicional:indice`, fila.comparativa) un resumen
 * compacto (≈2 KB) de lo que hace falta para compararlo con los demás sin bajarse el
 * documento entero (≈130 KB): ritmo e intensidad del equipo, cada momento del juego,
 * las dos partes, el pico de 5′, la presión tras pérdida, las acciones, las cifras
 * oficiales de Catapult (si vienen del Excel de los preparadores) y el contexto de Opta
 * (xG, posesión, PPDA).
 *
 * Lo calcula ESTA función y nadie más: la llama el motor (scripts/condicional/gps-partido.mjs)
 * al guardar cada jornada y scripts/condicional/comparativa-indice.mjs para rellenar las
 * jornadas ya hechas. Misma población que el resto del área: jugadores de campo con GPS
 * fiable; por minuto = metros totales entre minutos totales (no la media de medias).
 */
import { deCampo, mediaEquipo, type ClaveMomento, type PartidoCondicional } from "@/lib/condicional";

/* 2 (16/12/2026, jueces): FC media sólo con pulsómetro válido, y cuántos lo tienen (catapult.nFc / nFcValida).
   3 (16/12/2026, jueces: «Plantilla del lunes», «Su temporada», fatiga por tramos): una fila por jugador de campo. */
/* 4 (29/12/2026): umbrales de los preparadores (HSR > 21, SPR > 24, > 28) y vhsr, m28, acc, dec, hmld por jugador. */
export const VERSION_COMPARATIVA = 4;

/**
 * Un jugador de campo en un partido (v3), para su temporada y su referencia sin bajarse los partidos.
 * min: minutos con GPS; minOpta: los que jugó según Opta. Por minuto = sus metros entre sus minutos.
 * Picos: la mejor ventana de 1, 3 y 5 minutos (m/min y m/min a alta intensidad).
 * tramos: m/min y HSR/min de cada cuarto de hora (0-15, 15-30, 30-45+, 45-60, 60-75, 75-90+); null si estuvo menos de 5′.
 */
export type JugadorResumen = {
  id: string;
  nombre: string;
  puesto: string | null;
  min: number;
  minOpta: number | null;
  m: number;
  mMin: number;
  hsr: number;
  hsrMin: number;
  /** Metros a más de 24 km/h (VHSR) y a más de 28 (sprint), como el panel de los preparadores. Desde la v4. */
  vhsr?: number;
  m28?: number;
  hmld?: number;
  hmldMin: number;
  sprints: number;
  acc?: number;
  dec?: number;
  accDec: number;
  vmax: number | null;
  pico: { m1: number | null; m3: number | null; m5: number | null; ai1: number | null; ai3: number | null; ai5: number | null; minuto: number | null; parte: number | null };
  tramos: ({ mMin: number; hsrMin: number; min: number } | null)[];
};
/** Los seis cuartos de hora del partido: [parte, desde, hasta) en minutos del partido (la 2.ª parte cuenta desde el 45). */
export const TRAMOS_15: [number, number, number, string][] = [
  [1, 0, 15, "0-15′"],
  [1, 15, 30, "15-30′"],
  [1, 30, 999, "30-45′+"],
  [2, 0, 60, "45-60′"],
  [2, 60, 75, "60-75′"],
  [2, 75, 999, "75-90′+"],
];

/*
| FC MEDIA CREÍBLE (16/12/2026, jueces: «95 lpm de media en un partido no es creíble»).
| Revisado el Excel por partes de los preparadores (15 partidos): la «FC Media» de
| Catapult de un jugador que juega entero sale de 58 a 100 lpm en la mayoría (y su
| FC máxima, de 102 a 130): la banda pierde el contacto y Catapult promedia con esos
| huecos. No es nuestro cálculo: es el dato de origen. Por eso sólo cuenta un
| pulsómetro válido: FC media del partido de FC_VALIDA lpm o más (un jugador de campo
| corriendo 100 m/min no baja de ahí). Con menos de FC_MIN_JUGADORES válidos, la FC
| del partido no se pinta.
*/
export const FC_VALIDA = 120;
export const FC_MIN_JUGADORES = 8;

/** Momentos que se comparan, en el orden de la pantalla. */
export const MOMENTOS_COMPARA: ClaveMomento[] = ["total", "enJuego", "parado", "conBalon", "sinBalon", "ataqueOrg", "defensaOrg", "transOf", "transDef", "abpOf", "abpDef"];

export type MomentoResumen = { min: number; mMin: number; hsrMin: number; hmldMin: number };

export type ContextoOpta = { xg: number | null; xga: number | null; posesion: number | null; ppda: number | null; remates: number | null; rematesContra: number | null };

export type ResumenComparativa = {
  v: number;
  /** Jugadores de campo con GPS fiable y sus minutos. */
  n: number;
  min: number;
  /** Equipo entero (de campo): por minuto, y esfuerzos por jugador cada 90′ / cada 10′. */
  mMin: number;
  hsrMin: number;
  hmldMin: number;
  explMin: number;
  sprints90: number;
  acc10: number;
  dec10: number;
  vmax: number | null;
  /** El juego: minutos de balón en juego, posesión (con balón / con + sin, según los momentos), robos y pérdidas en juego. */
  enJuegoMin: number | null;
  posesion: number | null;
  robos: number | null;
  perdidas: number | null;
  /** Minutos de cada fase en el reloj del partido. */
  fases: Partial<Record<ClaveMomento, number>>;
  /** Cada momento: minutos-jugador y su ritmo. */
  momentos: Partial<Record<ClaveMomento, MomentoResumen>>;
  /** Las dos partes (m/min y HSR/min por jugador) y los últimos 15′ frente a los primeros 15′. */
  partes: { 1: { mMin: number; hsrMin: number } | null; 2: { mMin: number; hsrMin: number } | null; caida15: number | null };
  /** La mejor ventana de 5′ del equipo (m/min por jugador) y dónde empieza. */
  pico5: { mMin: number; parte: number; minuto: number } | null;
  /** Presión tras pérdida: pérdidas medidas, con 2 o más encima en 5 s, y recuperadas en 8 s. */
  tp: { perdidas: number; dosEncima: number; robo8: number } | null;
  /** Acciones del equipo (cuentas): rupturas (con pase), apoyos, laterales, se suma, conducciones, repliegues, presiones, llegadas al área. */
  acciones: { R: number; Rok: number; A: number; L: number; S: number; C: number; P: number; Q: number; area: number } | null;
  /** Cifras oficiales de Catapult (Excel de los preparadores), jugadores de campo. */
  catapult: { n: number; min: number; mMin: number; plMin: number; hsr21Min: number; sprint24Min: number; acc10: number; dec10: number; fcMedia: number | null; fcMaxPct: number | null; /** Con pulsómetro (FC > 0) y, de ellos, con FC creíble (≥ FC_VALIDA); v2. */ nFc?: number; nFcValida?: number } | null;
  opta: ContextoOpta | null;
  /** v3: los jugadores de campo con GPS fiable. */
  jugadores?: JugadorResumen[];
};

const r1 = (x: number) => Math.round(x * 10) / 10;
const r2 = (x: number) => Math.round(x * 100) / 100;

type Oficial = { min?: number; dist?: number | null; pl?: number | null; d21?: number | null; d24?: number | null; d28?: number | null; acc3?: number | null; acc4?: number | null; dec3?: number | null; dec4?: number | null; fcMedia?: number | null; fcMaxPct?: number | null; posicion?: string | null };

/** El resumen de un partido para la comparación. `opta`: su contexto (equipos del directo o de opta:partidos). */
export function resumenComparativa(p: PartidoCondicional & { catapultOficial?: Record<string, Oficial> }, opta: ContextoOpta | null = null): ResumenComparativa {
  const campo = p.jugadores.filter(deCampo);
  const tot = mediaEquipo(p.jugadores, "total");
  let sprints = 0;
  let vmax = 0;
  for (const j of campo) {
    sprints += j.momentos!.total.sprints;
    vmax = Math.max(vmax, j.momentos!.total.vmax ?? 0);
  }
  const momentos: ResumenComparativa["momentos"] = {};
  for (const k of MOMENTOS_COMPARA) {
    if (!campo.some((j) => j.momentos?.[k])) continue;
    const x = mediaEquipo(p.jugadores, k);
    if (x.min > 0) momentos[k] = { min: r1(x.min), mMin: r1(x.mMin), hsrMin: r1(x.hsrMin), hmldMin: r1(x.hmldMin) };
  }
  const con = momentos.conBalon?.min ?? 0;
  const sin = momentos.sinBalon?.min ?? 0;

  /* Minuto a minuto del equipo: metros, alta intensidad y segundos de todos los de campo. */
  const porMin = new Map<string, { parte: number; minuto: number; m: number; ai: number; s: number }>();
  for (const j of campo)
    for (const f of j.porMinuto ?? []) {
      const [parte, minuto, m, ai, , , seg] = f;
      const k = `${parte}-${minuto}`;
      const x = porMin.get(k) ?? { parte, minuto, m: 0, ai: 0, s: 0 };
      x.m += m;
      x.ai += ai;
      x.s += seg ?? 60;
      porMin.set(k, x);
    }
  const minutos = [...porMin.values()].sort((a, b) => a.parte - b.parte || a.minuto - b.minuto);
  const ritmo = (xs: typeof minutos) => {
    const s = xs.reduce((a, x) => a + x.s, 0);
    return s ? { mMin: r1((xs.reduce((a, x) => a + x.m, 0) / s) * 60), hsrMin: r1((xs.reduce((a, x) => a + x.ai, 0) / s) * 60) } : null;
  };
  const p1 = minutos.filter((x) => x.parte === 1);
  const p2 = minutos.filter((x) => x.parte === 2);
  const prim15 = ritmo(p1.filter((x) => x.minuto < 15));
  const ult15 = ritmo(p2.filter((x) => x.minuto >= 75));
  let pico5: ResumenComparativa["pico5"] = null;
  for (const parte of [p1, p2])
    for (let i = 0; i + 5 <= parte.length; i++) {
      const v = ritmo(parte.slice(i, i + 5));
      if (v && (!pico5 || v.mMin > pico5.mMin)) pico5 = { mMin: v.mMin, parte: parte[i].parte, minuto: parte[i].minuto };
    }

  /* Presión tras pérdida y acciones, del documento de acciones del partido. */
  const acc = p.acciones;
  let tp: ResumenComparativa["tp"] = null;
  let acciones: ResumenComparativa["acciones"] = null;
  if (acc) {
    const per = acc.presionTrasPerdida?.perdidas ?? [];
    tp = { perdidas: per.length, dosEncima: per.filter((x) => (x[5]?.length ?? 0) >= 2).length, robo8: per.filter((x) => x[4] != null && x[4] <= 8).length };
    const cuenta = (t: string) => acc.lista.filter((x) => x[0] === t).length;
    acciones = {
      R: cuenta("R"),
      Rok: acc.lista.filter((x) => x[0] === "R" && x[12] & 3).length,
      A: cuenta("A"),
      L: cuenta("L"),
      S: cuenta("S"),
      C: cuenta("C"),
      P: cuenta("P"),
      Q: cuenta("Q"),
      area: acc.lista.filter((x) => x[12] & 8).length,
    };
  }

  /* Catapult oficial: sólo los de campo (sin el portero) con minutos. */
  let catapult: ResumenComparativa["catapult"] = null;
  const of = Object.values(p.catapultOficial ?? {}).filter((x) => (x.min ?? 0) > 0 && !/goal ?keeper|portero/i.test(x.posicion ?? ""));
  if (of.length) {
    const m = of.reduce((a, x) => a + (x.min ?? 0), 0);
    const suma = (f: (x: Oficial) => number | null | undefined) => of.reduce((a, x) => a + (f(x) ?? 0), 0);
    /* Sin banda (nula o 0) no cuenta; con banda que no llega a FC_VALIDA, tampoco (perdió el contacto). */
    const conBanda = of.filter((x) => (x.fcMedia ?? 0) > 0);
    const conFc = conBanda.filter((x) => (x.fcMedia ?? 0) >= FC_VALIDA);
    const mFc = conFc.reduce((a, x) => a + (x.min ?? 0), 0);
    const conMax = conFc.filter((x) => x.fcMaxPct != null);
    catapult = {
      n: of.length,
      min: r1(m),
      mMin: r1(suma((x) => x.dist) / m),
      plMin: r2(suma((x) => x.pl) / m),
      hsr21Min: r1(suma((x) => (x.d21 ?? 0) + (x.d24 ?? 0) + (x.d28 ?? 0)) / m),
      sprint24Min: r2(suma((x) => (x.d24 ?? 0) + (x.d28 ?? 0)) / m),
      acc10: r2((suma((x) => (x.acc3 ?? 0) + (x.acc4 ?? 0)) / m) * 10),
      dec10: r2((suma((x) => (x.dec3 ?? 0) + (x.dec4 ?? 0)) / m) * 10),
      fcMedia: mFc ? Math.round(conFc.reduce((a, x) => a + (x.fcMedia ?? 0) * (x.min ?? 0), 0) / mFc) : null,
      fcMaxPct: conMax.length ? r1(Math.max(...conMax.map((x) => x.fcMaxPct ?? 0))) : null,
      nFc: conBanda.length,
      nFcValida: conFc.length,
    };
  }

  /* v3: cada jugador de campo, con sus picos y sus cuartos de hora. */
  const jugadores: JugadorResumen[] = campo.map((j) => {
    const t = j.momentos!.total;
    const tramos = TRAMOS_15.map(([parte, desde, hasta]) => {
      const xs = (j.porMinuto ?? []).filter((f) => f[0] === parte && f[1] >= desde && f[1] < hasta);
      const s = xs.reduce((a, f) => a + (f[6] ?? 60), 0);
      if (s < 300) return null;
      return { mMin: r1((xs.reduce((a, f) => a + f[2], 0) / s) * 60), hsrMin: r1((xs.reduce((a, f) => a + f[3], 0) / s) * 60), min: r1(s / 60) };
    });
    const pk = j.picos;
    return {
      id: j.playerId,
      nombre: j.nombre,
      puesto: j.puesto ?? null,
      min: r1(t.min),
      minOpta: j.minOpta ?? null,
      m: Math.round(t.m),
      mMin: r1(t.mMin),
      hsr: Math.round(t.hsr),
      hsrMin: r1(t.hsrMin),
      vhsr: Math.round(t.vhsr ?? 0),
      m28: Math.round(t.m28 ?? 0),
      hmld: Math.round(t.hmld ?? 0),
      hmldMin: r1(t.hmldMin ?? 0),
      sprints: t.sprints,
      acc: t.acc,
      dec: t.dec,
      accDec: t.acc + t.dec,
      vmax: t.vmax ? r1(t.vmax) : null,
      pico: { m1: pk?.m1 ?? null, m3: pk?.m3 ?? null, m5: pk?.m5 ?? null, ai1: pk?.ai1 ?? null, ai3: pk?.ai3 ?? null, ai5: pk?.ai5 ?? null, minuto: pk?.donde?.minuto ?? null, parte: pk?.donde?.parte ?? null },
      tramos,
    };
  });

  return {
    v: VERSION_COMPARATIVA,
    n: campo.length,
    min: r1(tot.min),
    mMin: r1(tot.mMin),
    hsrMin: r1(tot.hsrMin),
    hmldMin: r1(tot.hmldMin),
    explMin: r1(tot.explMin),
    sprints90: tot.min ? r2((sprints / tot.min) * 90) : 0,
    acc10: r2(tot.acc10),
    dec10: r2(tot.dec10),
    vmax: vmax ? r1(vmax) : null,
    enJuegoMin: p.equipo?.enJuegoMin ?? null,
    posesion: con + sin ? Math.round((con / (con + sin)) * 100) : null,
    robos: p.equipo?.robosEnJuego ?? null,
    perdidas: p.equipo?.perdidasEnJuego ?? null,
    fases: p.equipo?.fases ?? {},
    momentos,
    partes: { 1: ritmo(p1), 2: ritmo(p2), caida15: prim15 && ult15 && prim15.mMin ? Math.round(((ult15.mMin - prim15.mMin) / prim15.mMin) * 100) : null },
    pico5,
    tp,
    acciones,
    catapult,
    opta,
    jugadores,
  };
}

/** El contexto de Opta de la tabla de equipos de un partido (opta:directo:<id>.equipos o filas de opta:partidos). */
export function contextoOpta(nuestro: Record<string, unknown> | undefined, suyo: Record<string, unknown> | undefined): ContextoOpta | null {
  if (!nuestro) return null;
  const n = (x: unknown) => (typeof x === "number" && Number.isFinite(x) ? x : x != null && x !== "" && Number.isFinite(Number(x)) ? Number(x) : null);
  const pos = n(nuestro["Poss%"]);
  const xg = n(nuestro.ExpG);
  const xga = n(nuestro.ExpGAg) ?? (suyo ? n(suyo.ExpG) : null);
  const ppda = n(nuestro.PPDA);
  return {
    xg: xg == null ? null : r2(xg),
    xga: xga == null ? null : r2(xga),
    posesion: pos == null ? null : Math.round(pos <= 1 ? pos * 100 : pos),
    ppda: ppda == null ? null : r1(ppda),
    remates: n(nuestro.ShtIncBl),
    rematesContra: n(nuestro.ShotsAg) ?? (suyo ? n(suyo.ShtIncBl) : null),
  };
}
