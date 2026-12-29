/**
 * POST PARTIDO DEL CONDICIONAL (05/12/2026): las cuentas de las diapositivas.
 *
 * Petición del analista: «una sección dentro de condicional que sea post
 * partido: el equipo completo en una slide y luego una slide por jugador, con
 * lo colectivo (Opta) y lo condicional (GPS) en esa sinergia; en la plataforma
 * y en PDF con un clic».
 *
 * Junta dos documentos que ya existen y comparten el id del partido y el de
 * cada jugador (los de Opta):
 *   · `condicional:partido:<id>` → GPS por momentos, minuto a minuto, huella,
 *     carreras y presión tras pérdida.
 *   · `opta:directo:<id>` → el evento a evento del partido (lib/sala/modelo.ts).
 *
 * Cuentas puras, sin React. Nada se guarda: todo sale de esos dos documentos.
 */

import {
  HX,
  HY,
  MIN_MUESTRA,
  MIN_RANKING,
  deCampo,
  ejeMinutos,
  fmt,
  mediaEquipo,
  mediana,
  type ClaveMomento,
  type FilaIndice,
  type JugadorCondicional,
  type PartidoCondicional,
} from "@/lib/condicional";
import { calibracion, cifrasEntre, dominio, posesion, ppda, aPuertaDe, type Ev, type Lado, type Partido } from "@/lib/sala/modelo";
import { esProgresivo, esRecuperacion, esPerdida } from "@/lib/opta-eventos";
import { CAIDA_PCT, MIN_ENTERO, MIN_REF_JUGADOR, ULTIMOS_REF, decisionLunes, quienSeCae, refEquipo, type Decision, type Estado, type Referencia } from "@/lib/condicional-referencia";
import { resumenComparativa, type JugadorResumen, type ResumenComparativa } from "@/lib/condicional-partidos";

export const TIROS = new Set(["Goal", "AttemptSaved", "Miss", "Post"]);
const NO_TOQUE = new Set(["Foul", "Card", "SubstitutionOff", "SubstitutionOn", "OffsidePass", "OffsideProvoked", "Corner", "Error", "Challenge", "AttemptedTackle", "Save", "Claim", "KeeperPickUp", "Punch", "Smother", "End", "Start", "FormationChange", "PlayerOff", "PlayerOn", "DeletedEvent"]);

/* ------------------------------------------------------------------ */
/*  OPTA POR JUGADOR                                                   */
/* ------------------------------------------------------------------ */

export type OptaJugador = {
  toques: number;
  pases: number;
  pasesOk: number;
  progresivos: number;
  remates: number;
  aPuerta: number;
  xg: number;
  goles: number;
  /** xPV positivo de lo que no es remate + xG de sus remates. */
  amenaza: number;
  recuperaciones: number;
  perdidas: number;
  eventos: Ev[];
};

const vacio = (): OptaJugador => ({ toques: 0, pases: 0, pasesOk: 0, progresivos: 0, remates: 0, aPuerta: 0, xg: 0, goles: 0, amenaza: 0, recuperaciones: 0, perdidas: 0, eventos: [] });

/** Lo de cada jugador nuestro en el evento a evento. */
export function optaPorJugador(op: Partido, lado: Lado) {
  const por = new Map<string, OptaJugador>();
  for (const e of op.eventos) {
    if (e.lado !== lado || !e.jugador) continue;
    let d = por.get(e.jugador);
    if (!d) por.set(e.jugador, (d = vacio()));
    d.eventos.push(e);
    const a = { tipo: e.tipo, x: e.x, y: e.y, finX: e.fx, finY: e.fy, ok: e.ok };
    if (!NO_TOQUE.has(e.tipo) && !(e.x === 0 && e.y === 0)) d.toques++;
    if (e.tipo === "Pass" && !e.saque) {
      d.pases++;
      if (e.ok) d.pasesOk++;
      if (esProgresivo(a)) d.progresivos++;
    }
    if (TIROS.has(e.tipo)) {
      d.remates++;
      if ((e.tipo === "Goal" || e.tipo === "AttemptSaved") && e.bloqueado !== true) d.aPuerta++;
      d.xg += e.xgSuma;
      d.amenaza += e.xgSuma;
      if (e.tipo === "Goal") d.goles++;
    } else if (e.xPV > 0) d.amenaza += e.xPV;
    if (esRecuperacion(a)) d.recuperaciones++;
    if (esPerdida(a) && !e.saque) d.perdidas++;
  }
  return por;
}

/* ------------------------------------------------------------------ */
/*  LA FORMA DEL EQUIPO CON EL GPS                                     */
/* ------------------------------------------------------------------ */

/** El centro (x, y en 0-100, atacando a la derecha; y = 0 banda derecha) de una huella de casillas. */
export function centroHuella(celdas: number[] | undefined) {
  if (!celdas?.length) return null;
  let s = 0;
  let sx = 0;
  let sy = 0;
  celdas.forEach((v, i) => {
    s += v;
    sx += v * (((i % HX) + 0.5) / HX) * 100;
    sy += v * ((Math.floor(i / HX) + 0.5) / HY) * 100;
  });
  return s > 0 ? { x: sx / s, y: sy / s, segundos: s } : null;
}

export type PuntoForma = { id: string; nombre: string; puesto?: string; con: { x: number; y: number }; sin: { x: number; y: number }; min: number };
export type Forma = { puntos: PuntoForma[]; con: Caja; sin: Caja };
type Caja = { x0: number; x1: number; y0: number; y1: number; largo: number; ancho: number };

/**
 * Los diez de campo con más minutos (45′ o más, GPS fiable): su sitio medio con
 * balón y sin balón, y la caja que forman (largo y ancho en metros).
 */
export function formaEquipo(p: PartidoCondicional): Forma | null {
  const L = 105;
  const A = 68;
  const puntos: PuntoForma[] = [];
  for (const j of p.jugadores.filter(deCampo).filter((j) => j.momentos!.total.min >= MIN_RANKING).sort((a, b) => b.momentos!.total.min - a.momentos!.total.min).slice(0, 10)) {
    const con = centroHuella(j.huella?.conBalon);
    const sin = centroHuella(j.huella?.sinBalon);
    if (con && sin) puntos.push({ id: j.playerId, nombre: j.nombre, puesto: j.puesto, con, sin, min: j.momentos!.total.min });
  }
  if (puntos.length < 6) return null;
  const caja = (k: "con" | "sin"): Caja => {
    const xs = puntos.map((q) => q[k].x);
    const ys = puntos.map((q) => q[k].y);
    const x0 = Math.min(...xs);
    const x1 = Math.max(...xs);
    const y0 = Math.min(...ys);
    const y1 = Math.max(...ys);
    return { x0, x1, y0, y1, largo: ((x1 - x0) / 100) * L, ancho: ((y1 - y0) / 100) * A };
  };
  return { puntos, con: caja("con"), sin: caja("sin") };
}

/* ------------------------------------------------------------------ */
/*  EL LATIDO: INTENSIDAD (GPS) Y AMENAZA (OPTA) MINUTO A MINUTO       */
/* ------------------------------------------------------------------ */

export type MinutoLatido = { parte: number; minuto: number; pos: number; mMin: number | null; aiMin: number | null; nuestra: number; suya: number; con: number | null };

const clave = (parte: number, minuto: number) => `${parte}-${minuto}`;

export function latido(p: PartidoCondicional, op: Partido | null, lado: Lado | null) {
  const eje = ejeMinutos(p.equipo.linea);
  const acum = new Map<string, { m: number; ai: number; n: number }>();
  for (const j of p.jugadores.filter(deCampo)) {
    for (const [parte, minuto, m, ai, , , seg] of j.porMinuto ?? []) {
      /* Un minuto a medias (el del cambio) baja la media: sólo los de 40 m o más. */
      if (m < 40) continue;
      /* Ni el último de una parte si no llega a 50 s (13/12/2026: el 48′ de la J16 tenía 14 s y hundía el «45+′»). */
      if (seg != null && seg < 50) continue;
      const k = clave(parte, minuto);
      const a = acum.get(k) ?? { m: 0, ai: 0, n: 0 };
      a.m += m;
      a.ai += ai;
      a.n++;
      acum.set(k, a);
    }
  }
  const amenaza = new Map<string, { L: number; V: number }>();
  if (op) {
    for (const e of op.eventos) {
      const v = TIROS.has(e.tipo) ? e.xgSuma : e.xPV > 0 ? e.xPV : 0;
      if (!v) continue;
      const k = clave(e.parte, Math.floor(e.reloj));
      const a = amenaza.get(k) ?? { L: 0, V: 0 };
      a[e.lado] += v;
      amenaza.set(k, a);
    }
  }
  const otro: Lado | null = lado === "L" ? "V" : lado === "V" ? "L" : null;
  const minutos: MinutoLatido[] = p.equipo.linea.map(([parte, minuto, con, sin]) => {
    const a = acum.get(clave(parte, minuto));
    const z = amenaza.get(clave(parte, minuto));
    return {
      parte,
      minuto,
      pos: eje.pos(parte, minuto),
      mMin: a && a.n >= 5 ? a.m / a.n : null,
      aiMin: a && a.n >= 5 ? a.ai / a.n : null,
      nuestra: z && lado ? z[lado] : 0,
      suya: z && otro ? z[otro] : 0,
      con: con + sin > 20 ? con / (con + sin) : null,
    };
  });
  return { eje, minutos };
}

/** Media móvil centrada de `k` minutos (los extremos, con lo que haya). */
export function suaviza(v: number[], k = 5) {
  const r = Math.floor(k / 2);
  return v.map((_, i) => {
    let s = 0;
    let n = 0;
    for (let d = -r; d <= r; d++) {
      const x = v[i + d];
      if (x != null && Number.isFinite(x)) {
        s += x;
        n++;
      }
    }
    return n ? s / n : 0;
  });
}

/** Tramos de 15′ (1-15, 16-30, 31-45+ y lo mismo en la 2.ª): intensidad media y amenaza de cada uno. */
export function tramos15(minutos: MinutoLatido[]) {
  const defs = [
    { parte: 1, desde: 0, hasta: 15, t: "1-15′" },
    { parte: 1, desde: 15, hasta: 30, t: "16-30′" },
    { parte: 1, desde: 30, hasta: 999, t: "31-45′" },
    { parte: 2, desde: 45, hasta: 60, t: "46-60′" },
    { parte: 2, desde: 60, hasta: 75, t: "61-75′" },
    { parte: 2, desde: 75, hasta: 999, t: "76-90′" },
  ];
  return defs.map((d) => {
    const ms = minutos.filter((m) => m.parte === d.parte && m.minuto >= d.desde && m.minuto < d.hasta);
    const ints = ms.map((m) => m.mMin).filter((x): x is number => x != null);
    return { ...d, mMin: ints.length ? ints.reduce((a, b) => a + b, 0) / ints.length : null, nuestra: ms.reduce((a, m) => a + m.nuestra, 0), suya: ms.reduce((a, m) => a + m.suya, 0) };
  });
}

/* ------------------------------------------------------------------ */
/*  EL EQUIPO                                                          */
/* ------------------------------------------------------------------ */

export const FASES_POST: ClaveMomento[] = ["ataqueOrg", "transOf", "abpOf", "defensaOrg", "transDef", "abpDef"];

export function resumenEquipo(p: PartidoCondicional, op: Partido | null, otros: FilaIndice[]) {
  const lado = op?.nuestro ?? null;
  const total = mediaEquipo(p.jugadores, "total");
  const fases = FASES_POST.map((k) => ({ k, ...mediaEquipo(p.jugadores, k), minutos: p.equipo.fases?.[k] ?? null })).filter((f) => f.min >= MIN_MUESTRA * 3);
  const conTemporada = otros.map((o) => o.resumen?.mMin).filter((x): x is number => x != null);
  const temporada = conTemporada.length ? conTemporada.reduce((a, b) => a + b, 0) / conTemporada.length : null;
  const tp = p.acciones?.presionTrasPerdida;
  const perdidas = tp?.perdidas ?? [];
  const presion = perdidas.length
    ? { n: perdidas.length, dosEncima: perdidas.filter((q) => q[5].length >= 2).length, recupera8: perdidas.filter((q) => q[4] != null && q[4] <= 8).length }
    : null;
  let opta: null | {
    nuestro: { nombre: string; goles: number; xg: number; tiros: number; aPuerta: number; posesion: number; dominio: number | null; ppda: number | null; entradasArea: number; perdidas: number };
    suyo: { nombre: string; goles: number; xg: number; tiros: number; aPuerta: number; posesion: number; dominio: number | null; ppda: number | null; entradasArea: number; perdidas: number };
  } = null;
  if (op && lado) {
    const c = cifrasEntre(op, 0, op.ultimo + 1);
    const k = calibracion(op);
    const pos = posesion(c);
    const dom = dominio(c);
    const otro: Lado = lado === "L" ? "V" : "L";
    const de = (l: Lado) => ({
      nombre: l === "L" ? op.local.nombre : op.visitante.nombre,
      goles: c[l].goles,
      xg: c[l].xg,
      tiros: c[l].tiros,
      aPuerta: aPuertaDe(c[l], k.aPuerta?.[l]),
      posesion: pos[l],
      dominio: dom ? dom[l] : null,
      ppda: ppda(c[l], k.ppda[l]),
      entradasArea: c[l].entradasArea,
      perdidas: c[l].perdidas,
    });
    opta = { nuestro: de(lado), suyo: de(otro) };
  }
  return { lado, total, fases, temporada, presion, opta };
}

/* ------------------------------------------------------------------ */
/*  EL JUGADOR                                                         */
/* ------------------------------------------------------------------ */

export type BarraMotor = { k: string; t: string; unidad: string; dec: number; valor: number; linea: number | null; equipo: number | null; temporada: number | null };

const deLinea = (p: PartidoCondicional, j: JugadorCondicional) => p.jugadores.filter((x) => deCampo(x) && x.momentos!.total.min >= MIN_RANKING && x.puesto === j.puesto);
const delEquipo = (p: PartidoCondicional) => p.jugadores.filter((x) => deCampo(x) && x.momentos!.total.min >= MIN_RANKING);

/**
 * Su referencia: metros, HSR, HMLD y sprints por minuto, y la punta media. Desde el
 * 29/12/2026, sus 3 ÚLTIMOS partidos de 45′ o más antes de este (como refJugador y el
 * panel de los preparadores); antes, todos sus otros partidos de 20′ o más.
 */
function suTemporada(otros: FilaIndice[], id: string, fecha: string) {
  let min = 0;
  let m = 0;
  let hsr = 0;
  let hmld = 0;
  let hmldMin = 0;
  let sprints = 0;
  const vmax: number[] = [];
  const ultimos = otros
    .filter((o) => String(o.fecha) < fecha && (o.resumen?.jugadores?.[id]?.min ?? 0) >= MIN_REF_JUGADOR)
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))
    .slice(0, ULTIMOS_REF);
  for (const o of ultimos) {
    const x = o.resumen?.jugadores?.[id];
    if (!x) continue;
    min += x.min;
    m += x.m;
    hsr += x.hsr;
    if (x.hmld != null) {
      hmld += x.hmld;
      hmldMin += x.min;
    }
    sprints += x.sprints;
    vmax.push(x.vmax);
  }
  if (min < 45) return null;
  return { mMin: m / min, hsrMin: hsr / min, hmldMin: hmldMin ? hmld / hmldMin : null, sprints90: (sprints / min) * 90, vmax: vmax.length ? vmax.reduce((a, b) => a + b, 0) / vmax.length : null, partidos: vmax.length };
}

export function motorJugador(p: PartidoCondicional, j: JugadorCondicional, otros: FilaIndice[]): BarraMotor[] {
  const t = j.momentos?.total;
  if (!t || !j.fiable) return [];
  const linea = deLinea(p, j);
  const eq = delEquipo(p);
  const temp = suTemporada(otros, j.playerId, String(p.fecha));
  const med = (xs: JugadorCondicional[], f: (x: JugadorCondicional) => number) => (j.puesto === "Goalkeeper" || xs.length < 2 ? null : mediana(xs.map(f)));
  const filas: { k: string; t: string; unidad: string; dec: number; f: (x: JugadorCondicional) => number; temp: number | null | undefined }[] = [
    { k: "mMin", t: "Metros por minuto", unidad: "m/min", dec: 0, f: (x) => x.momentos!.total.mMin, temp: temp?.mMin },
    { k: "hsrMin", t: "HSR (> 21 km/h)", unidad: "m/min", dec: 1, f: (x) => x.momentos!.total.hsrMin, temp: temp?.hsrMin },
    { k: "hmldMin", t: "HMLD (potencia alta)", unidad: "m/min", dec: 1, f: (x) => x.momentos!.total.hmldMin ?? 0, temp: temp?.hmldMin },
    { k: "sprints90", t: "Sprints (SPR > 24 km/h)", unidad: "por 90′", dec: 1, f: (x) => (x.momentos!.total.sprints / Math.max(1, x.momentos!.total.min)) * 90, temp: temp?.sprints90 },
    { k: "accDec", t: "Aceleraciones + frenadas", unidad: "por 10′", dec: 1, f: (x) => ((x.momentos!.total.acc + x.momentos!.total.dec) / Math.max(1, x.momentos!.total.min)) * 10, temp: null },
    { k: "vmax", t: "Velocidad punta", unidad: "km/h", dec: 1, f: (x) => x.momentos!.total.vmax, temp: temp?.vmax },
  ];
  return filas
    .filter((f) => !(f.k === "hmldMin" && t.hmldMin == null))
    .map((f) => ({ k: f.k, t: f.t, unidad: f.unidad, dec: f.dec, valor: f.f(j), linea: med(linea, f.f), equipo: med(eq, f.f), temporada: f.temp ?? null }));
}

/*
| EL JUGADOR FRENTE A TODOS (analista, 08/12/2026: «que hable de él y se
| compare con el promedio del equipo, con sus compañeros de posición y con él
| mismo en otros partidos; visualizaciones, menos texto»). Cada métrica, una
| pista: los compañeros de hoy (puntos; los de su puesto, aparte), la mediana
| del resto del equipo, la de su línea, su media (sus 3 últimas jornadas de 45′ o más
| antes de esta, 29/12/2026) y él.
*/
export type Pista = {
  k: string;
  t: string;
  unidad: string;
  dec: number;
  /** Lo que se compara (por minuto o por 90′). */
  valor: number;
  /** Lo que se lee (el número del partido, si no es el comparado). */
  txt?: string;
  sub?: string;
  equipo: number | null;
  linea: number | null;
  media: number | null;
  puntos: { v: number; linea: boolean }[];
  /** Su puesto en el equipo hoy (1 = el que más) y de cuántos. */
  puesto: number | null;
  de: number;
};

const puestoEn = (v: number, otros: number[]) => (otros.length >= 2 ? { puesto: otros.filter((x) => x > v).length + 1, de: otros.length + 1 } : { puesto: null, de: otros.length + 1 });
const medianaSi = (xs: number[], n = 2) => (xs.length >= n ? mediana(xs) : null);

/** Su físico del partido entero frente al resto del equipo, a su línea y a su media (sus 3 últimas jornadas de 45′ o más antes de esta, suTemporada). */
export function perfilFisico(p: PartidoCondicional, j: JugadorCondicional, indice: FilaIndice[]): Pista[] {
  const t = j.momentos?.total;
  if (!t || !j.fiable) return [];
  const gk = j.puesto === "Goalkeeper";
  const otros = gk ? [] : delEquipo(p).filter((x) => x !== j);
  /* Menos de 30′: su media de otras jornadas no se compara (jueces, 08/12/2026, tarde: un −100 % en 28′ no es un hecho). */
  const temp = t.min < 30 ? null : suTemporada(indice.filter((f) => f.partido !== p.partido), j.playerId, String(p.fecha));
  /*
  | El que jugó menos de 60′ (un cambio): metros y carrera rápida frente a los
  | compañeros EN SUS MISMOS MINUTOS de reloj (jueces, 08/12/2026, tarde: sus
  | piernas frescas contra 90′ de los demás no se comparan). Cuenta quien
  | estuvo en el campo el 60 % o más de esos minutos con GPS fiable.
  */
  const pmJ = j.porMinuto ?? [];
  const mios = new Set(pmJ.map((q) => `${q[0]}-${q[1]}`));
  const tramo = !gk && t.min < 60 && pmJ.length >= 10;
  const enTramo = (x: JugadorCondicional, col: 2 | 3) => {
    const v = (x.porMinuto ?? []).filter((q) => mios.has(`${q[0]}-${q[1]}`));
    return v.length >= mios.size * 0.6 ? v.reduce((a, q) => a + q[col], 0) / v.length : null;
  };
  const otrosTramo = tramo ? p.jugadores.filter((x) => x !== j && deCampo(x) && enTramo(x, 2) != null) : [];
  const deTramo = tramo && pmJ.length ? `${pmJ[0][1] + 1}′-${pmJ[pmJ.length - 1][1] + 1}′` : "";
  const defs: { k: string; t: string; unidad: string; dec: number; f: (x: JugadorCondicional) => number | null; media: number | null | undefined; tramo?: 2 | 3 }[] = [
    { k: "mMin", t: "Metros", unidad: "m/min", dec: 0, f: (x) => x.momentos!.total.mMin, media: temp?.mMin, tramo: 2 },
    { k: "hsrMin", t: "Carrera rápida", unidad: "m/min > 21", dec: 1, f: (x) => x.momentos!.total.hsrMin, media: temp?.hsrMin, tramo: 3 },
    { k: "hmldMin", t: "Potencia alta", unidad: "m/min HMLD", dec: 1, f: (x) => x.momentos!.total.hmldMin ?? null, media: temp?.hmldMin },
    { k: "sprints90", t: "Sprints", unidad: "por 90′ > 24", dec: 1, f: (x) => (x.momentos!.total.sprints / Math.max(1, x.momentos!.total.min)) * 90, media: temp?.sprints90 },
    { k: "accDec", t: "Acel. + frenadas", unidad: "por 10′", dec: 1, f: (x) => ((x.momentos!.total.acc + x.momentos!.total.dec) / Math.max(1, x.momentos!.total.min)) * 10, media: null },
    { k: "vmax", t: "Punta", unidad: "km/h", dec: 1, f: (x) => x.momentos!.total.vmax, media: temp?.vmax },
  ];
  const filas: Pista[] = [];
  for (const d of defs) {
    const valor = d.f(j);
    if (valor == null || !Number.isFinite(valor)) continue;
    const pts = (tramo && d.tramo ? otrosTramo.map((x) => ({ v: enTramo(x, d.tramo!), linea: x.puesto === j.puesto })) : otros.map((x) => ({ v: d.f(x), linea: x.puesto === j.puesto }))).filter(
      (x): x is { v: number; linea: boolean } => x.v != null && Number.isFinite(x.v),
    );
    filas.push({
      k: d.k,
      t: d.t,
      unidad: d.unidad,
      dec: d.dec,
      valor,
      equipo: medianaSi(pts.map((x) => x.v), 3),
      linea: medianaSi(pts.filter((x) => x.linea).map((x) => x.v)),
      media: d.media ?? null,
      /* En el cambio, de qué minutos sale la comparación («67′-95′»). */
      sub: tramo && d.tramo ? deTramo : undefined,
      puntos: pts,
      ...puestoEn(valor, pts.map((x) => x.v)),
    });
  }
  return filas;
}

/**
 * Lo que hizo con y sin balón frente al resto del equipo hoy: el número del
 * partido y, para comparar (minutos distintos), por 90′ entre los de campo con
 * 30′ o más. Con balón, Opta; sin balón, Opta (recupera) y el GPS cruzado con
 * Opta (rupturas, desmarques, repliegues, presión tras pérdida).
 */
export function accionesFrente(p: PartidoCondicional, j: JugadorCondicional, opta: Map<string, OptaJugador>): { con: Pista[]; sin: Pista[] } {
  const gk = j.puesto === "Goalkeeper";
  const o = opta.get(j.playerId);
  const minO = (x: JugadorCondicional) => x.minOpta ?? null;
  const pares = gk ? [] : p.jugadores.filter((x) => x !== j && x.jugo && x.puesto !== "Goalkeeper" && (minO(x) ?? 0) >= 30 && opta.has(x.playerId)).map((x) => ({ x, o: opta.get(x.playerId)! }));
  const por90 = (n: number, min: number | null) => (min && min > 0 ? (n / min) * 90 : null);
  const pista = (k: string, t: string, txt: string, valor: number | null, otros: { v: number | null; linea: boolean }[], dec = 1, sub?: string): Pista | null => {
    if (valor == null || !Number.isFinite(valor)) return null;
    const pts = otros.filter((x): x is { v: number; linea: boolean } => x.v != null && Number.isFinite(x.v));
    return { k, t, unidad: "", dec, valor, txt, sub, equipo: medianaSi(pts.map((x) => x.v), 3), linea: null, media: null, puntos: pts, ...puestoEn(valor, pts.map((x) => x.v)) };
  };
  const con: (Pista | null)[] = [];
  const sin: (Pista | null)[] = [];
  if (o) {
    const m = minO(j);
    const opt = (f: (y: OptaJugador) => number) => pares.map(({ x, o: y }) => ({ v: por90(f(y), minO(x)), linea: x.puesto === j.puesto }));
    con.push(pista("toques", "Toques", String(o.toques), por90(o.toques, m), opt((y) => y.toques), 0));
    con.push(
      o.pases >= 5
        ? pista("pases", "Pases buenos", `${Math.round((o.pasesOk / o.pases) * 100)} %`, (o.pasesOk / o.pases) * 100, pares.filter(({ o: y }) => y.pases >= 10).map(({ x, o: y }) => ({ v: (y.pasesOk / y.pases) * 100, linea: x.puesto === j.puesto })), 0, `${o.pasesOk}/${o.pases}`)
        : null,
    );
    con.push(pista("prog", "Progresivos", String(o.progresivos), por90(o.progresivos, m), opt((y) => y.progresivos)));
    con.push(pista("amenaza", "Amenaza", fmt(o.amenaza, 2), por90(o.amenaza, m), opt((y) => y.amenaza), 2));
    con.push(pista("remates", "Remates", String(o.remates), por90(o.remates, m), opt((y) => y.remates), 1, o.remates ? `xG ${fmt(o.xg, 2)}` : undefined));
    sin.push(pista("recupera", "Recupera", String(o.recuperaciones), por90(o.recuperaciones, m), opt((y) => y.recuperaciones)));
  }
  const acc = j.fiable && !gk ? accionesJugador(p, j) : null;
  if (acc) {
    const mg = j.momentos?.total.min ?? null;
    const comp = p.jugadores.filter((x) => x !== j && deCampo(x) && x.momentos!.total.min >= 30).map((x) => ({ x, a: accionesJugador(p, x)! }));
    const gps = (f: (a: NonNullable<ReturnType<typeof accionesJugador>>) => number) => comp.map(({ x, a }) => ({ v: por90(f(a), x.momentos!.total.min), linea: x.puesto === j.puesto }));
    sin.push(pista("rupturas", "Rupturas", String(acc.rupturas), por90(acc.rupturas, mg), gps((a) => a.rupturas), 1, acc.rupturas ? `${acc.rupturasBuscadas} buscadas` : undefined));
    sin.push(pista("desmarques", "Desmarques", String(acc.desmarques), por90(acc.desmarques, mg), gps((a) => a.desmarques)));
    sin.push(pista("repliegues", "Repliegues", String(acc.repliegues), por90(acc.repliegues, mg), gps((a) => a.repliegues)));
    if (acc.tp && acc.tp.cerca >= 5)
      sin.push(
        pista(
          "tp",
          "Tras perder",
          `${Math.round((acc.tp.presiona / acc.tp.cerca) * 100)} %`,
          (acc.tp.presiona / acc.tp.cerca) * 100,
          comp.filter(({ a }) => (a.tp?.cerca ?? 0) >= 5).map(({ x, a }) => ({ v: (a.tp!.presiona / a.tp!.cerca) * 100, linea: x.puesto === j.puesto })),
          0,
          `${acc.tp.presiona}/${acc.tp.cerca}${acc.tp.cerca < 15 ? " · base corta" : ""}`,
        ),
      );
  }
  /* Con menos de 30′ no entra en la comparación de los de 30′ o más: su número, sin puesto (jueces, 08/12/2026, tarde). */
  const pocos = (minO(j) ?? j.momentos?.total.min ?? 0) < 30;
  const limpia = (xs: (Pista | null)[]) => xs.filter((x): x is Pista => x != null).map((x) => (pocos ? { ...x, puesto: null } : x));
  return { con: limpia(con), sin: limpia(sin) };
}

/** Sus metros por minuto en cada fase frente a los del equipo (sólo con muestra). */
export function fasesJugador(p: PartidoCondicional, j: JugadorCondicional) {
  if (!j.fiable || !j.momentos) return [];
  return (["ataqueOrg", "transOf", "defensaOrg", "transDef"] as ClaveMomento[])
    .map((k) => ({ k, suyo: j.momentos![k].min >= MIN_MUESTRA ? j.momentos![k].mMin : null, hsr: j.momentos![k].min >= MIN_MUESTRA ? j.momentos![k].hsrMin : null, min: j.momentos![k].min, equipo: mediaEquipo(p.jugadores, k).mMin }))
    .filter((f) => f.suyo != null);
}

/** Sus carreras (GPS + Opta) y su presión tras pérdida. */
export function accionesJugador(p: PartidoCondicional, j: JugadorCondicional) {
  const idx = p.jugadores.indexOf(j);
  const lista = (p.acciones?.lista ?? []).filter((a) => a[1] === idx);
  if (!p.acciones) return null;
  const de = (t: string) => lista.filter((a) => a[0] === t);
  const tp = p.acciones.presionTrasPerdida.jugadores[String(idx)] ?? null;
  return {
    lista,
    rupturas: de("R").length,
    rupturasBuscadas: de("R").filter((a) => a[12] & 3).length,
    desmarques: lista.filter((a) => ["R", "A", "L", "S"].includes(a[0])).length,
    desmarquesBuscados: lista.filter((a) => ["R", "A", "L", "S"].includes(a[0]) && a[12] & 3).length,
    conducciones: de("C").length,
    area: lista.filter((a) => a[12] & 8).length,
    repliegues: de("P").length,
    presiones: de("Q").length,
    tp,
  };
}

/** Su partido minuto a minuto (metros y metros a alta intensidad) y su mejor tramo de 5′. */
export function minutosJugador(j: JugadorCondicional) {
  const pm = j.porMinuto ?? [];
  let mejor: { i: number; v: number } | null = null;
  for (let i = 0; i + 5 <= pm.length; i++) {
    const tramo = pm.slice(i, i + 5);
    if (tramo.some((x) => x[0] !== tramo[0][0])) continue;
    const v = tramo.reduce((a, x) => a + x[2], 0) / 5;
    if (!mejor || v > mejor.v) mejor = { i, v };
  }
  return { pm, mejor: mejor ? { parte: pm[mejor.i][0], desde: pm[mejor.i][1], hasta: pm[mejor.i + 4][1], mMin: mejor.v } : null };
}

/**
 * El ritmo de sus primeros 15 minutos frente a sus últimos 15 minutos reales
 * en el campo (05/12/2026, revisión: antes se quitaban los minutos de menos de
 * 40 m y «los últimos 15′» podían ser bastantes más). Sólo se quita el minuto
 * a medias de la entrada y el de la salida. Hace falta haber jugado 30′.
 */
export function caidaJugador(j: JugadorCondicional) {
  /* Si su GPS se cortó antes de salir, sus «últimos 15′» grabados no son los de verdad (13/12/2026). */
  if (j.gpsCorte) return null;
  let pm = j.porMinuto ?? [];
  if (pm.length && pm[0][2] < 40) pm = pm.slice(1);
  if (pm.length && pm[pm.length - 1][2] < 40) pm = pm.slice(0, -1);
  if (pm.length < 30) return null;
  const a = pm.slice(0, 15);
  const b = pm.slice(-15);
  const m = (xs: typeof pm) => xs.reduce((s, x) => s + x[2], 0) / xs.length;
  /* Sin ritmo de partida no hay comparación (un tramo a 0 m es un hueco de señal, no un jugador parado). */
  if (m(a) < 40 || m(b) <= 0) return null;
  const ai = (xs: typeof pm) => xs.reduce((s, x) => s + x[3], 0) / xs.length;
  return { inicio: m(a), final: m(b), aiInicio: ai(a), aiFinal: ai(b) };
}

export const pctDif = (a: number, b: number | null) => (b ? Math.round(((a - b) / b) * 100) : null);

/* ================================================================== */
/*  EL INFORME «TOP» (07/12/2026)                                      */
/* ================================================================== */
/*
| El analista: «aprovecha la evolución de condicional para que el informe sea
| top top top con todo, tanto el individual como el del equipo». Lo que suma:
|   · el partido frente a NUESTRA media y a la jornada anterior, por momentos
|     (la misma cuenta que Comparar: metros totales entre minutos totales);
|   · el ritmo por tramos de 5′ (GPS) con la posesión de Opta de cada tramo;
|   · quién sostuvo el esfuerzo y quién cayó en sus últimos 15′;
|   · las acciones del equipo (rupturas, repliegues, presión tras pérdida)
|     frente a la media;
|   · tres conclusiones con su «qué entrenamos» medible y su día (MD-n);
|   · en el jugador: su media, su línea, su temporada jornada a jornada, una
|     frase en su idioma y una tarea medible.
| Rigor: media de menos de 3 jornadas o momento de menos de 10′ = tendencia;
| cada cifra con su base; GPS no fiable fuera de las medias; porteros aparte.
*/

/** Por debajo, tendencia: minutos de un momento (de reloj en el equipo, suyos en el jugador). */
export const MIN_FIRME = 10;
/** Una media de menos de estas jornadas es tendencia. */
export const MIN_JORNADAS = 3;
/** Jornadas que se bajan, como mucho, para las medias (las más recientes). */
export const MAX_BASE = 10;

export const MOMENTOS_POST: { k: ClaveMomento; t: string; jug: string }[] = [
  { k: "total", t: "Partido", jug: "en todo el partido" },
  { k: "conBalon", t: "Con balón", jug: "con el balón nuestro" },
  { k: "sinBalon", t: "Sin balón", jug: "con el balón suyo" },
  /* 16/12/2026 (jueces: «"atacando con calma" no se entiende»): el nombre de la fase, sin jerga. */
  { k: "ataqueOrg", t: "Ataque organizado", jug: "en ataque organizado" },
  { k: "defensaOrg", t: "Defensa organizada", jug: "en defensa organizada" },
  { k: "transOf", t: "Tras robar", jug: "tras robar" },
  { k: "transDef", t: "Tras perder", jug: "tras perder" },
];
export const nombreMomento = (k: ClaveMomento) => MOMENTOS_POST.find((m) => m.k === k)?.t ?? k;

/**
 * Las jornadas con las que se compara: las otras del índice (como mucho las
 * MAX_BASE más recientes) y la anterior a esta por fecha (si la hay).
 */
export function baseDelInforme(p: PartidoCondicional, todos: FilaIndice[]) {
  const otras = todos.filter((f) => f.partido !== p.partido).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
  /* 29/12/2026: sólo las ANTERIORES a este (la media de cada jugador son sus 3 últimos de 45′ o más antes del partido, ultimosDelJugador). */
  const media = otras.filter((f) => String(f.fecha) < String(p.fecha)).slice(0, MAX_BASE);
  const anterior = otras.find((f) => String(f.fecha) < String(p.fecha)) ?? null;
  const ids = [...new Set([...media.map((f) => f.partido), ...(anterior ? [anterior.partido] : [])])];
  return { media, anterior, ids };
}

/** «J14» / «J13 y J14» / «5 jornadas (J9-J14)». */
export function etiquetaJornadas(filas: { jornada: number | null }[]) {
  const js = filas.map((f) => f.jornada).filter((x): x is number => x != null).sort((a, b) => a - b);
  if (!filas.length) return "";
  if (js.length !== filas.length || js.length > 3) return `${filas.length} jornadas${js.length ? ` (J${js[0]}-J${js[js.length - 1]})` : ""}`;
  const t = js.map((j) => `J${j}`);
  return t.length === 1 ? t[0] : `${t.slice(0, -1).join(", ")} y ${t[t.length - 1]}`;
}

/* ---------------------------- sumas por momento ---------------------------- */

type Suma = { min: number; m: number; hsr: number; sprints: number };
const suma0 = (): Suma => ({ min: 0, m: 0, hsr: 0, sprints: 0 });
function suma(s: Suma, x: { min: number; m: number; hsr: number; sprints: number } | undefined) {
  if (!x) return;
  s.min += x.min;
  s.m += x.m;
  s.hsr += x.hsr;
  s.sprints += x.sprints;
}

/** Los minutos de reloj de un momento en el partido (los del equipo). */
export function relojMomento(p: PartidoCondicional, k: ClaveMomento): number | null {
  const l = p.equipo.linea;
  if (k === "total") return l.reduce((a, x) => a + x[2] + x[3] + x[4], 0) / 60;
  if (k === "conBalon") return l.reduce((a, x) => a + x[2], 0) / 60;
  if (k === "sinBalon") return l.reduce((a, x) => a + x[3], 0) / 60;
  return p.equipo.fases?.[k] ?? null;
}

/** Una cifra por minuto con su base: minutos (de jugador), minutos de reloj por partido y jornadas. */
export type Cifra = { mMin: number; hsrMin: number; min: number; reloj: number | null; jornadas: number };
const dif = (a: number | null | undefined, b: number | null | undefined) => (a == null || b == null || !Number.isFinite(a) || !Number.isFinite(b) || b === 0 ? null : ((a - b) / b) * 100);

function cifraEquipo(docs: PartidoCondicional[], k: ClaveMomento): Cifra | null {
  const s = suma0();
  let reloj = 0;
  let nReloj = 0;
  for (const d of docs) {
    for (const j of d.jugadores.filter(deCampo)) suma(s, j.momentos![k]);
    const r = relojMomento(d, k);
    if (r != null) {
      reloj += r;
      nReloj++;
    }
  }
  if (s.min < MIN_MUESTRA) return null;
  return { mMin: s.m / s.min, hsrMin: s.hsr / s.min, min: s.min, reloj: nReloj ? reloj / nReloj : null, jornadas: docs.length };
}

export type FilaEquipo = { k: ClaveMomento; t: string; este: Cifra; media: Cifra | null; anterior: Cifra | null; dM: number | null; dH: number | null; dMa: number | null; dHa: number | null; corto: boolean; refM?: Referencia | null; refH?: Referencia | null };

/*
| LA REFERENCIA ÚNICA EN EL POST (16/12/2026, jueces: «el Post dice +3 % frente a
| 10 jornadas (J5-J15) y Equipo +6 % frente a 14 partidos»). La media de cada
| momento ya no sale de bajarse las 10 últimas jornadas: es refEquipo
| (lib/condicional-referencia.ts), la media de los 3 ÚLTIMOS partidos con GPS del
| índice antes de este (29/12/2026, como los preparadores; antes, todos los demás), la misma que Equipo, Partidos y Acciones. La jornada anterior sigue
| saliendo de su documento.
*/
export function conReferencia(filas: FilaEquipo[], todos: FilaIndice[], partido: string): FilaEquipo[] {
  return filas.map((f) => {
    const refM = refEquipo(todos, partido, (c) => c.momentos?.[f.k]?.mMin);
    const refH = refEquipo(todos, partido, (c) => c.momentos?.[f.k]?.hsrMin);
    if (!refM) return { ...f, media: null, dM: null, dH: null, refM: null, refH: null, corto: (f.este.reloj ?? 99) < MIN_FIRME };
    const reloj = f.k === "total" || f.k === "conBalon" || f.k === "sinBalon" ? null : (refEquipo(todos, partido, (c) => c.fases?.[f.k] ?? null)?.media ?? null);
    const media: Cifra = { mMin: refM.media, hsrMin: refH?.media ?? 0, min: 0, reloj, jornadas: refM.n };
    return { ...f, media, refM, refH, dM: dif(f.este.mMin, refM.media), dH: refH ? dif(f.este.hsrMin, refH.media) : null, corto: (f.este.reloj ?? 99) < MIN_FIRME || (reloj ?? 99) < MIN_FIRME };
  });
}

/** «sus 3 últimos partidos con GPS» o, con uno solo, su jornada («J14»). */
export function etiquetaReferencia(todos: FilaIndice[], partido: string) {
  const r = refEquipo(todos, partido, (c) => c.mMin);
  if (!r) return { n: 0, et: "" };
  if (r.n === 1) return { n: 1, et: r.jornadas[0] != null ? `J${r.jornadas[0]}` : "la otra jornada" };
  return { n: r.n, et: `sus ${r.n} últimos partidos con GPS` };
}

/** La media de las acciones del equipo con la misma referencia (índice: fila.comparativa.acciones y .tp, sin el partido abierto). */
export type RefAcciones = { media: AccEquipo; n: number; pctDos: Referencia | null; pctRobo8: Referencia | null };
export function referenciaAcciones(todos: FilaIndice[], partido: string): RefAcciones | null {
  const rR = refEquipo(todos, partido, (c) => c.acciones?.R);
  if (!rR) return null;
  const m = ACC0();
  const media = (f: Parameters<typeof refEquipo>[2]) => refEquipo(todos, partido, f)?.media ?? 0;
  m.R = rR.media;
  m.Rok = media((c) => c.acciones?.Rok);
  m.D = media((c) => (c.acciones ? c.acciones.R + c.acciones.A + c.acciones.L + c.acciones.S : null));
  m.P = media((c) => c.acciones?.P);
  m.Q = media((c) => c.acciones?.Q);
  m.C = media((c) => c.acciones?.C);
  m.area = media((c) => c.acciones?.area);
  m.min = media((c) => (c.acciones ? c.min : null));
  m.perd = media((c) => c.tp?.perdidas);
  m.dos = media((c) => c.tp?.dosEncima);
  m.robo8 = media((c) => c.tp?.robo8);
  const pctDos = refEquipo(todos, partido, (c) => (c.tp && c.tp.perdidas ? (c.tp.dosEncima / c.tp.perdidas) * 100 : null));
  const pctRobo8 = refEquipo(todos, partido, (c) => (c.tp && c.tp.perdidas ? (c.tp.robo8 / c.tp.perdidas) * 100 : null));
  return { media: m, n: rR.n, pctDos, pctRobo8 };
}

/** El equipo (de campo, GPS fiable) por momentos: hoy, la media y la jornada anterior. */
export function momentosEquipo(p: PartidoCondicional, media: PartidoCondicional[], anterior: PartidoCondicional | null): FilaEquipo[] {
  const out: FilaEquipo[] = [];
  for (const { k, t } of MOMENTOS_POST) {
    const este = cifraEquipo([p], k);
    if (!este) continue;
    const me = media.length ? cifraEquipo(media, k) : null;
    const an = anterior ? cifraEquipo([anterior], k) : null;
    const corto = (este.reloj ?? 99) < MIN_FIRME || (me?.reloj ?? 99) < MIN_FIRME;
    out.push({ k, t, este, media: me, anterior: an, dM: dif(este.mMin, me?.mMin), dH: dif(este.hsrMin, me?.hsrMin), dMa: dif(este.mMin, an?.mMin), dHa: dif(este.hsrMin, an?.hsrMin), corto });
  }
  return out;
}

function cifraJugador(docs: PartidoCondicional[], id: string, k: ClaveMomento): Cifra | null {
  const s = suma0();
  let n = 0;
  for (const d of docs) {
    const j = d.jugadores.find((x) => x.playerId === id);
    if (!j || !j.jugo || !j.fiable || !j.momentos) continue;
    suma(s, j.momentos[k]);
    n++;
  }
  if (!n || s.min < MIN_MUESTRA) return null;
  return { mMin: s.m / s.min, hsrMin: s.hsr / s.min, min: s.min, reloj: s.min / n, jornadas: n };
}

export type FilaJugador = {
  k: ClaveMomento;
  t: string;
  suyo: Cifra;
  media: Cifra | null;
  linea: { mMin: number; hsrMin: number; n: number } | null;
  /** El resto del equipo hoy (de campo, 45′ o más, 5′ o más en ese momento; hacen falta tres): la referencia si no hay línea. */
  equipo: { mMin: number; hsrMin: number; n: number } | null;
  dM: number | null;
  dH: number | null;
  dMl: number | null;
  dHl: number | null;
  corto: boolean;
  /** HSR de muy poca base en un momento corto (menos de 20′ y menos de 8 m/min en un lado): el % se atenúa (como en Comparar). */
  hsrTenue: boolean;
};

/** Por debajo de esta carrera rápida (m/min) de referencia, un % no es un hecho (+321 % sobre 3 m/min): no se da. */
export const HSR_MIN_REF = 4;

/**
 * El jugador por momentos: él hoy, su media (sus 3 últimas jornadas antes de esta con su
 * GPS fiable y 45′ o más, ultimosDelJugador)
 * y su línea (la mediana de los OTROS de su puesto hoy con 45′ o más y 5′ o
 * más en ese momento; hacen falta dos). Los porteros, sin línea.
 */
/**
 * Su referencia (29/12/2026, como refJugador y el panel de los preparadores): de las
 * jornadas bajadas, sus 3 ÚLTIMAS antes de este partido con su GPS fiable y 45′ o más.
 */
export function ultimosDelJugador(p: PartidoCondicional, media: PartidoCondicional[], id: string): PartidoCondicional[] {
  return media
    .filter((d) => String(d.fecha) < String(p.fecha) && d.jugadores.some((y) => y.playerId === id && y.jugo && y.fiable && (y.momentos?.total.min ?? 0) >= MIN_REF_JUGADOR))
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))
    .slice(0, ULTIMOS_REF);
}

export function momentosJugador(p: PartidoCondicional, j: JugadorCondicional, todasMedia: PartidoCondicional[]) {
  const filas: FilaJugador[] = [];
  if (!j.fiable || !j.momentos) return { filas, jornadas: 0 };
  const media = ultimosDelJugador(p, todasMedia, j.playerId);
  let jornadas = 0;
  for (const { k, t } of MOMENTOS_POST) {
    const suyo = cifraJugador([p], j.playerId, k);
    if (!suyo) continue;
    const me = media.length ? cifraJugador(media, j.playerId, k) : null;
    if (me) jornadas = Math.max(jornadas, me.jornadas);
    /* Los otros de su puesto con 45′ o más (un cambio de 20′ corre más por minuto porque entra fresco). */
    const otros = j.puesto === "Goalkeeper" ? [] : p.jugadores.filter((x) => x !== j && deCampo(x) && x.puesto === j.puesto && x.momentos!.total.min >= MIN_RANKING && x.momentos![k].min >= MIN_MUESTRA);
    const linea = otros.length >= 2 ? { mMin: mediana(otros.map((x) => x.momentos![k].mMin))!, hsrMin: mediana(otros.map((x) => x.momentos![k].hsrMin))!, n: otros.length } : null;
    const resto = j.puesto === "Goalkeeper" ? [] : p.jugadores.filter((x) => x !== j && deCampo(x) && x.momentos!.total.min >= MIN_RANKING && x.momentos![k].min >= MIN_MUESTRA);
    const equipo = resto.length >= 3 ? { mMin: mediana(resto.map((x) => x.momentos![k].mMin))!, hsrMin: mediana(resto.map((x) => x.momentos![k].hsrMin))!, n: resto.length } : null;
    /* Un cambio de menos de 30′ (entra fresco): todo su partido es tendencia. */
    const corto = suyo.min < MIN_FIRME || (me?.reloj ?? 99) < MIN_FIRME || j.momentos.total.min < 30;
    const conBase = (r: number | undefined) => r != null && r >= HSR_MIN_REF;
    const hsrTenue = suyo.min < 20 && (suyo.hsrMin < 8 || (me?.hsrMin ?? 99) < 8 || (linea?.hsrMin ?? 99) < 8);
    filas.push({
      k,
      t,
      suyo,
      media: me,
      linea,
      equipo,
      dM: dif(suyo.mMin, me?.mMin),
      dH: conBase(me?.hsrMin) ? dif(suyo.hsrMin, me?.hsrMin) : null,
      dMl: dif(suyo.mMin, linea?.mMin),
      dHl: conBase(linea?.hsrMin) ? dif(suyo.hsrMin, linea?.hsrMin) : null,
      corto,
      hsrTenue,
    });
  }
  return { filas, jornadas };
}

/* ----------------------------- el ritmo en 5′ ----------------------------- */

export type Tramo5 = { parte: number; k: number; t: string; mMin: number | null; aiMin: number | null; pos: number | null; amN: number; amS: number; xgN: number; xgS: number; minutos: number };

/**
 * Tramos de 5′ del reloj (los de Opta: 0-5′, 5-10′…; el descuento de la 1.ª
 * parte es su propio tramo, «45+′»). Intensidad = metros por minuto de los de
 * campo en el campo (minutos de 40 m o más, 5 jugadores o más; la media de los
 * minutos del tramo, con 3 o más). Posesión = la oficial de Opta del tramo.
 */
export function ritmo5(p: PartidoCondicional, op: Partido | null): Tramo5[] {
  const lado = op?.nuestro ?? null;
  const { minutos } = latido(p, op, lado);
  const por = new Map<string, MinutoLatido[]>();
  for (const m of minutos) {
    const k = Math.floor(m.minuto / 5);
    const c = `${m.parte}-${k}`;
    por.set(c, [...(por.get(c) ?? []), m]);
  }
  const xg = new Map<string, { N: number; S: number }>();
  if (op && lado) {
    for (const e of op.eventos) {
      if (!TIROS.has(e.tipo)) continue;
      const c = `${e.parte}-${Math.floor(e.reloj / 5)}`;
      const a = xg.get(c) ?? { N: 0, S: 0 };
      if (e.lado === lado) a.N += e.xgSuma;
      else a.S += e.xgSuma;
      xg.set(c, a);
    }
  }
  const out: Tramo5[] = [];
  for (const [c, ms] of por) {
    const [parte, k] = c.split("-").map(Number);
    const ints = ms.map((m) => m.mMin).filter((x): x is number => x != null);
    const ais = ms.map((m) => m.aiMin).filter((x): x is number => x != null);
    const tr = op && lado ? op.tramos.find((t) => t.lado === lado && t.parte === parte && t.reloj === k * 5) : null;
    const pos = tr?.m["Poss%"];
    const descuento = (parte === 1 && k >= 9) || (parte === 2 && k >= 18);
    out.push({
      parte,
      k,
      t: descuento ? `${parte === 1 ? 45 : 90}+′` : `${k * 5}-${k * 5 + 5}′`,
      mMin: ints.length >= 3 ? ints.reduce((a, b) => a + b, 0) / ints.length : null,
      aiMin: ais.length >= 3 ? ais.reduce((a, b) => a + b, 0) / ais.length : null,
      pos: pos != null && Number.isFinite(pos) ? pos : null,
      amN: ms.reduce((a, m) => a + m.nuestra, 0),
      amS: ms.reduce((a, m) => a + m.suya, 0),
      xgN: xg.get(c)?.N ?? 0,
      xgS: xg.get(c)?.S ?? 0,
      minutos: ms.length,
    });
  }
  out.sort((a, b) => a.parte - b.parte || a.k - b.k);
  /* Un tramo de menos de 3 minutos (el pico del descuento) se suma al anterior de su parte. */
  const juntos: Tramo5[] = [];
  for (const t of out) {
    const prev = juntos[juntos.length - 1];
    if (t.minutos < 3 && prev && prev.parte === t.parte) {
      prev.amN += t.amN;
      prev.amS += t.amS;
      prev.xgN += t.xgN;
      prev.xgS += t.xgS;
      prev.minutos += t.minutos;
      if (!prev.t.endsWith("+′")) prev.t = prev.t.replace(/′$/, "+′");
      continue;
    }
    juntos.push(t);
  }
  return juntos;
}

/** Goles (el que se beneficia; la propia puerta ya viene girada) y rojas del evento a evento. */
export function marcasRitmo(op: Partido | null) {
  if (!op) return { goles: [], rojas: [] as { parte: number; minuto: number; nuestro: boolean; quien: string }[] };
  const goles = op.eventos
    .filter((e) => e.tipo === "Goal" || e.tipo === "GolPropia")
    .map((e) => ({ parte: e.parte, minuto: Math.floor(e.reloj), nuestro: e.lado === op.nuestro, quien: `${op.jugadores.get(e.jugador)?.corto ?? ""}${e.tipo === "GolPropia" ? " (p.p.)" : ""}` }));
  const rojas = op.marcas.filter((m) => m.tipo === "roja").map((m) => ({ parte: m.parte, minuto: Math.floor(m.reloj), nuestro: m.lado === op.nuestro, quien: op.jugadores.get(m.jugador)?.corto ?? "" }));
  return { goles, rojas };
}

/* --------------------- quién sostuvo y quién cayó --------------------- */

/** Los de campo con GPS fiable y 30′ o más: sus primeros 15′ frente a sus últimos 15′ en el campo (de más a menos sostenido). */
export function sostuvieron(p: PartidoCondicional) {
  return p.jugadores
    .filter(deCampo)
    .map((j) => ({ j, c: caidaJugador(j) }))
    .filter((x): x is { j: JugadorCondicional; c: NonNullable<ReturnType<typeof caidaJugador>> } => x.c != null)
    .map(({ j, c }) => ({ id: j.playerId, nombre: j.nombre, puesto: j.puesto, min: j.momentos!.total.min, inicio: c.inicio, final: c.final, d: ((c.final - c.inicio) / c.inicio) * 100, aiInicio: c.aiInicio, aiFinal: c.aiFinal }))
    .sort((a, b) => b.d - a.d);
}

/*
| QUIÉN SE CAE, LA MISMA LISTA QUE EQUIPO (16/12/2026, jueces: «Equipo dice 8 de 8
| y el Post 6 de 9: el mismo cálculo y la misma base»). Sale de quienSeCae
| (lib/condicional-referencia.ts) sobre los jugadores del índice de ESTE partido
| (si aún no está en el índice, los del documento con la misma cuenta): primer
| cuarto de hora del partido (0-15′) frente al último (75-90′+), 10′ o más en los
| dos. Con la forma de `sostuvieron` (de más a menos sostenido) para que la
| lámina, el titular, la conclusión y la plantilla del lunes lean lo mismo.
| `ref`: el % del equipo que se cae en cada uno de los OTROS partidos con GPS
| (refEquipo, con 4 o más medidos), para el objetivo de «A corregir».
*/
export type Sostenido = { id: string; nombre: string; puesto: string | null | undefined; min: number; inicio: number; final: number; d: number; aiInicio: number; aiFinal: number; /** La base de quienSeCae (q.base), la misma que Equipo. */ base?: string };
export type CaidaPartido = { sost: Sostenido[]; caen: number; medidos: number; ref: Referencia | null };
const pctCaen = (js: JugadorResumen[] | undefined) => {
  const q = quienSeCae(js ?? []);
  return q.medidos.length >= 4 ? (q.caen.length / q.medidos.length) * 100 : null;
};
export function caidaDelPartido(p: PartidoCondicional, todos: FilaIndice[]): CaidaPartido {
  const fila = (todos as (FilaIndice & { comparativa?: ResumenComparativa })[]).find((f) => f.partido === p.partido);
  let js = fila?.comparativa?.jugadores;
  if (!js?.length) {
    try {
      js = resumenComparativa(p).jugadores ?? [];
    } catch {
      js = [];
    }
  }
  const porId = new Map(js.map((j) => [j.id, j]));
  const q = quienSeCae(js);
  const sost = q.medidos
    .map((c) => {
      const j = porId.get(c.id)!;
      return { id: c.id, nombre: c.nombre, puesto: j.puesto, min: j.min, inicio: c.primero, final: c.ultimo, d: c.pct, aiInicio: j.tramos[0]?.hsrMin ?? 0, aiFinal: j.tramos[5]?.hsrMin ?? 0, base: q.base };
    })
    .sort((a, b) => b.d - a.d);
  return { sost, caen: q.caen.length, medidos: q.medidos.length, ref: refEquipo(todos, p.partido, (c) => pctCaen(c.jugadores)) };
}


/*
| LA PLANTILLA DEL LUNES (16/12/2026, jueces: «el PDF que se manda al cuerpo
| técnico tiene que servir para decidir: quién llega justo o sobrado y qué hace en
| MD+1 y MD+2»). Uno por jugador de campo con GPS fiable, con el semáforo de
| decisionLunes (lib/condicional-referencia.ts: el mismo que Equipo) y su caída
| de su primer a su último cuarto de hora. Orden: quien más necesita algo distinto
| primero (le falta partido, por encima de lo suyo, por debajo, en su nivel).
*/
export type FilaLunes = { id: string; nombre: string; puesto: string | null; min: number; dec: Decision; caida: number | null };
const ORDEN_ESTADO: Record<Estado, number> = { compensa: 0, sobre: 1, falta: 2, nivel: 3, sinRef: 4 };
export function plantillaLunes(p: PartidoCondicional, todos: FilaIndice[], sost: Sostenido[]): FilaLunes[] {
  const fila = (todos as (FilaIndice & { comparativa?: ResumenComparativa })[]).find((f) => f.partido === p.partido);
  const delIndice = new Map((fila?.comparativa?.jugadores ?? []).map((j) => [j.id, j]));
  const caida = new Map(sost.map((s) => [s.id, s.d]));
  const mas = (d: Decision) => Math.max(d.pctM ?? 0, d.pctHsr ?? 0);
  return p.jugadores
    .filter(deCampo)
    .map((j) => {
      const t = j.momentos!.total;
      /* La fila del índice (la misma que lee Equipo); si el partido aún no está en él, la del documento. */
      const jr = delIndice.get(j.playerId) ?? ({ id: j.playerId, nombre: j.nombre, puesto: j.puesto ?? null, min: t.min, m: Math.round(t.m), hsr: Math.round(t.hsr) } as JugadorResumen);
      return { id: j.playerId, nombre: j.nombre, puesto: j.puesto ?? null, min: jr.min, dec: decisionLunes(todos, p.partido, jr), caida: caida.get(j.playerId) ?? null };
    })
    .sort((a, b) => ORDEN_ESTADO[a.dec.estado] - ORDEN_ESTADO[b.dec.estado] || (a.dec.estado === "falta" ? mas(a.dec) - mas(b.dec) : mas(b.dec) - mas(a.dec)) || a.min - b.min);
}

/* ------------------------- las acciones del equipo ------------------------- */

export type AccEquipo = { R: number; Rok: number; D: number; Dok: number; P: number; Pdet: number; Q: number; C: number; area: number; perd: number; dos: number; robo8: number; min: number };
const ACC0 = (): AccEquipo => ({ R: 0, Rok: 0, D: 0, Dok: 0, P: 0, Pdet: 0, Q: 0, C: 0, area: 0, perd: 0, dos: 0, robo8: 0, min: 0 });

/**
 * Lo del equipo en un partido, con la misma definición que Acciones (sólo los
 * de campo con GPS fiable: una carrera de un GPS malo no es una carrera). La
 * presión tras pérdida es de todo el equipo: pérdidas en juego, con 2 o más
 * encima en 5 s y con robo en 8 s.
 */
export function accionesEquipo(p: PartidoCondicional): AccEquipo | null {
  if (!p.acciones) return null;
  const a = ACC0();
  const vale = new Set<number>();
  p.jugadores.forEach((j, i) => {
    if (deCampo(j)) {
      vale.add(i);
      a.min += j.momentos!.total.min;
    }
  });
  for (const x of p.acciones.lista) {
    if (!vale.has(x[1])) continue;
    const t = x[0];
    const pase = (x[12] & 3) !== 0;
    if (t === "R") {
      a.R++;
      if (pase) a.Rok++;
    }
    if (t === "R" || t === "A" || t === "L" || t === "S") {
      a.D++;
      if (pase) a.Dok++;
    }
    if (t === "P") {
      a.P++;
      if (x[12] & 16) a.Pdet++;
    }
    if (t === "Q") a.Q++;
    if (t === "C") a.C++;
    if (x[12] & 8 && "RALSC".includes(t)) a.area++;
  }
  const perd = p.acciones.presionTrasPerdida.perdidas;
  a.perd = perd.length;
  a.dos = perd.filter((q) => q[5].length >= 2).length;
  a.robo8 = perd.filter((q) => q[4] != null && q[4] <= 8).length;
  return a;
}

/** La media por partido de varias jornadas (las que traen acciones). */
export function mediaAcciones(docs: PartidoCondicional[]) {
  const ls = docs.map(accionesEquipo).filter((x): x is AccEquipo => x != null);
  if (!ls.length) return null;
  const m = ACC0();
  for (const l of ls) for (const k of Object.keys(m) as (keyof AccEquipo)[]) m[k] += l[k] / ls.length;
  return { media: m, n: ls.length, docs: docs.filter((d) => d.acciones) };
}

/* -------------------- su temporada, jornada a jornada -------------------- */

export function temporadaJugador(todos: FilaIndice[], id: string, actual: string) {
  return todos
    .filter((f) => f.resumen?.jugadores?.[id])
    .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)))
    .map((f) => {
      const x = f.resumen!.jugadores![id];
      return { partido: f.partido, jornada: f.jornada, rival: f.rival, min: x.min, mMin: x.mMin, hsrMin: x.min ? x.hsr / x.min : 0, sprints: x.sprints, vmax: x.vmax, R: x.acc?.R ?? null, P: x.acc?.P ?? null, este: f.partido === actual };
    });
}

/* --------------------------- qué entrenamos (MD) --------------------------- */

/*
| El día de la semana de cada tarea (periodización táctica del cuerpo técnico):
| MD-4 tensión (espacio reducido, transiciones, frenar y arrancar), MD-3
| duración (espacio grande, carrera rápida, bloques largos). Lo que se cuenta
| en la tarea es lo mismo que mide el GPS del partido (un solo umbral: 21
| km/h, el de los preparadores desde el 29/12/2026), así se ve en la sesión si se ha cumplido.
|
| Jueces, 08/12/2026: cada objetivo en la unidad del dato y con la cifra de
| partida («hoy 7,5 m/min → objetivo ≥ 17,4 m/min (≈ 70 m en cada bloque de
| 4′)»), con «qué contar» y sin umbrales fijos sin fuente.
*/
const TAREA_MOMENTO: Partial<Record<ClaveMomento, { md: string; tarea: string }>> = {
  total: { md: "MD-3", tarea: "juego de posición en espacio grande (bloques de 4′)" },
  conBalon: { md: "MD-3", tarea: "ataque con rupturas y apoyos en campo grande (bloques de 4′)" },
  sinBalon: { md: "MD-3", tarea: "repliegue y basculación en campo grande (bloques de 4′)" },
  ataqueOrg: { md: "MD-3", tarea: "ataque organizado con desmarques de ruptura (bloques de 4′)" },
  defensaOrg: { md: "MD-3", tarea: "defensa organizada: repliegue y basculación (bloques de 4′)" },
  transOf: { md: "MD-4", tarea: "transición tras robo en espacio reducido: apoyo o ruptura en los 5 s siguientes (bloques de 4′)" },
  transDef: { md: "MD-4", tarea: "transición tras pérdida en espacio reducido: presión o repliegue en los 5 s siguientes (bloques de 4′)" },
};
export const UMBRAL_HSR = "21 km/h";
const CONTAR_HSR = "los metros a más de 21 km/h de cada jugador en cada bloque (GPS)";
const CONTAR_M = "los metros de cada jugador en cada bloque (GPS)";

/** «corregir» (naranja), «vigilar» (concedimos poco o media de pocas jornadas) o «bien» (verde). */
export type EstadoConclusion = "corregir" | "vigilar" | "bien";
/** corto/extra/meta (jueces, 08/12/2026, tarde): la tarjeta de la lámina en tres líneas (la cifra con su base, la tarea y la barra hoy → objetivo); el texto entero va debajo de la lámina. */
export type Conclusion = {
  clave: string;
  t: string;
  dato: string;
  base: string;
  md: string;
  tarea: string;
  objetivo: string;
  contar: string;
  estado: EstadoConclusion;
  tendencia: boolean;
  corto: string;
  extra?: string;
  meta: { hoy: number; obj: number; unidad: string; dec: number; nota?: string };
  /** Rediseño visual (16/12/2026): una línea con la cifra para la portada («Último cuarto de hora: 6 de 9 caen ≥ 10 %»); `corto` y `extra`, al tooltip. */
  linea: string;
  /** Metros por minuto del equipo por cuarto de hora (6 barras) cuando la lectura es de tiempo; `resalta`, el cuarto del que habla. */
  cuartos?: CuartoRitmo[];
  resalta?: number;
};

const f0 = (n: number) => Math.round(n).toLocaleString("es-ES");
const f1 = (n: number) => n.toLocaleString("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/*
| LA BASE DE «QUIÉN SE CAE», DICHA (16/12/2026, rediseño visual 2.ª vuelta, jueces:
| «“6 de 6 se cayeron” tiene que decir quiénes son los 6»). Los medidos de
| quienSeCae: los de campo con MIN_TRAMO_CAIDA′ o más en el 0-15′ Y en el 75-90′+.
*/
/*
| 3.ª vuelta (16/12/2026): la base NO se escribe a mano (la regla de quienSeCae
| puede cambiar: 10′+ en los dos cuartos, 10′+ del último o el partido entero). Se
| lee de quienSeCae (q.base, guardada en cada Sostenido por caidaDelPartido): «que
| jugaron el partido entero» o «con 10′ o más en el primer y el último cuarto».
*/
export function baseCaida(medidos: readonly { min: number; base?: string }[]) {
  /* La de quienSeCae (q.base, la misma frase que Equipo); sin ella, de los minutos de los medidos. */
  const q = medidos.find((s) => s.base)?.base;
  if (q) return q;
  return medidos.length > 0 && medidos.every((s) => s.min >= MIN_ENTERO) ? "que jugaron el partido entero" : "medidos";
}
export function cuantosCaen(caen: number, medidos: readonly { min: number; base?: string }[]) {
  const n = medidos.length;
  return caen === n ? `los ${n} ${baseCaida(medidos)}` : `${caen} de los ${n} ${baseCaida(medidos)}`;
}
const sg = (d: number) => `${d > 0 ? "+" : d < 0 ? "−" : "±"}${f0(Math.abs(d))} %`;

/** El objetivo en la unidad del dato, con la cifra de partida y lo que es en un bloque de 4′. */
function objetivoPorMinuto(que: "m" | "hsr", hoy: number, ref: number, fuente: string) {
  return que === "hsr"
    ? `hoy ${f1(hoy)} m/min → ≥ ${f1(ref)} m/min de carrera rápida (${f1(ref)} × 4′ = ${f0(ref * 4)} m a más de 21 km/h por bloque de 4′); ${fuente}`
    : `hoy ${f0(hoy)} m/min → ≥ ${f0(ref)} m/min (${f0(ref)} × 4′ = ${f0(ref * 4)} m por bloque de 4′); ${fuente}`;
}

/** El texto del motivo de un GPS no fiable, en español de la pantalla («señal GPS buena sólo el 63,2 % del tiempo»). */
export function motivoGps(m: string | null | undefined) {
  if (!m) return "";
  const x = m.match(/señal GPS mala \((\d+(?:[.,]\d+)?) ?% buena\)/i);
  if (x) return `señal GPS buena sólo el ${x[1].replace(".", ",")} % del tiempo`;
  return m.replace(/(\d)\.(\d)/g, "$1,$2");
}

/*
| LO QUE CONCEDIMOS POR FASE (Opta, 08/12/2026, juez de fútbol: «antes de
| llamarlo carencia, cruzar la caída de carrera rápida con lo que pasó en esos
| minutos»). Con el evento a evento: el dueño del balón cambia con la primera
| acción con balón del otro equipo (pase, regate, toque, remate, recuperación,
| atrapada); remates y pases al área del rival se reparten en «tras perder»
| (10 s o menos desde que el balón es suyo, la misma ventana que el motor),
| «balón parado» (remates de córner, falta o penalti y pases de saque) y
| «defensa organizada» (el resto). Es una aproximación con Opta: los minutos de
| cada fase siguen siendo los del motor (Hudl).
*/
const CON_BALON_OPTA = new Set(["Pass", "TakeOn", "BallTouch", "Goal", "Miss", "AttemptSaved", "Post", "BallRecovery", "KeeperPickUp", "Claim"]);
export type Concedido = { remates: number; xg: number; area: number };
export function concedidoPorFase(op: Partido | null) {
  if (!op?.nuestro) return null;
  const nos = op.nuestro;
  const vacio = (): Concedido => ({ remates: 0, xg: 0, area: 0 });
  const r = { defensaOrg: vacio(), transDef: vacio(), abp: vacio(), total: vacio() };
  let dueno: Lado | null = null;
  let desde = 0;
  for (const e of op.eventos) {
    if (CON_BALON_OPTA.has(e.tipo) && !(e.x === 0 && e.y === 0) && e.lado !== dueno) {
      dueno = e.lado;
      desde = e.min;
    }
    if (e.lado === nos) continue;
    const tiro = TIROS.has(e.tipo);
    const alArea = e.tipo === "Pass" && e.ok && e.fx != null && e.fy != null && e.fx >= 83 && e.fy >= 21.1 && e.fy <= 78.9 && !(e.x >= 83 && e.y >= 21.1 && e.y <= 78.9);
    if (!tiro && !alArea) continue;
    const fase = (tiro && e.jugada) || (!tiro && e.saque) ? r.abp : (e.min - desde) * 60 <= 10 ? r.transDef : r.defensaOrg;
    for (const x of [fase, r.total]) {
      if (tiro) {
        x.remates++;
        x.xg += e.xgSuma;
      } else x.area++;
    }
  }
  return r;
}

/**
 * Las tres conclusiones del equipo, de la más seria a la menos, cada una con
 * su cifra, su base y su tarea medible. Sólo las que tienen dato. Con la media
 * de menos de 3 jornadas, lo que sale de la media va en «vigilar» (neutro).
 */
export function conclusionesEquipo(args: {
  p: PartidoCondicional;
  filas: FilaEquipo[];
  etiquetaMedia: string;
  nMedia: number;
  acc: AccEquipo | null;
  accMedia: { media: AccEquipo; n: number; pctDos?: Referencia | null; pctRobo8?: Referencia | null } | null;
  sost: Sostenido[];
  /** La referencia de la caída en sus 3 últimos partidos (caidaDelPartido): % del equipo que se cae. */
  refCaida?: Referencia | null;
  tramos: Tramo5[];
  cortos: Map<string, string>;
  concedido: ReturnType<typeof concedidoPorFase>;
  /** El evento a evento de Opta, para decir qué pasó en el tramo más flojo (goles). */
  op?: Partido | null;
}): Conclusion[] {
  const { p, filas, etiquetaMedia, nMedia, acc, accMedia, sost, refCaida = null, tramos, cortos, concedido, op = null } = args;
  const tendBase = nMedia > 0 && nMedia < MIN_JORNADAS;
  /* «S. Martínez» sin partir entre líneas. */
  const corto = (n: string) => (cortos.get(n) ?? n).replace(". ", ".\u00a0");
  const cand: (Conclusion & { peso: number; cerca?: boolean })[] = [];

  /* 1. La mayor caída firme por momento (no el partido entero), frente a la media. */
  let peor: { f: FilaEquipo; que: "m" | "hsr"; d: number } | null = null;
  for (const f of filas) {
    if (f.k === "total" || f.corto || !f.media) continue;
    for (const [que, d] of [
      ["m", f.dM],
      ["hsr", f.dH],
    ] as const) {
      if (d != null && d <= -8 && (!peor || d < peor.d)) peor = { f, que, d };
    }
  }
  if (peor) {
    const tm = TAREA_MOMENTO[peor.f.k]!;
    const hoy = peor.que === "m" ? peor.f.este.mMin : peor.f.este.hsrMin;
    const ref = peor.que === "m" ? peor.f.media!.mMin : peor.f.media!.hsrMin;
    const reloj = peor.f.este.reloj ?? 0;
    /* Sin balón, los repliegues cuentan lo mismo con otra cifra: van juntos. */
    const rep = (peor.f.k === "sinBalon" || peor.f.k === "defensaOrg") && acc && accMedia && accMedia.media.P > 0 ? ((acc.P / acc.min) / (accMedia.media.P / accMedia.media.min) - 1) * 100 : null;
    /* Cruce con Opta: si en defensa organizada concedimos menos de lo que pesa ese tiempo en su posesión, es un bloque más bajo, no una carencia. */
    let estado: EstadoConclusion = tendBase ? "vigilar" : "corregir";
    let opta = "";
    let optaCorto = "";
    if (peor.f.k === "defensaOrg" && concedido) {
      const c = concedido.defensaOrg;
      const sin = relojMomento(p, "sinBalon");
      const peso = sin ? reloj / sin : null;
      const parte = concedido.total.xg > 0 ? c.xg / concedido.total.xg : 0;
      const f2 = (n: number) => n.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      opta = `; en esos ${f0(reloj)}′ el rival remató ${c.remates} ${c.remates === 1 ? "vez" : "veces"} (xG ${f2(c.xg)} de ${f2(concedido.total.xg)} en todo el partido) y metió ${c.area} ${c.area === 1 ? "pase" : "pases"} al área`;
      optaCorto = `Concedimos ${c.remates} ${c.remates === 1 ? "remate" : "remates"} (xG ${f2(c.xg)} de ${f2(concedido.total.xg)}) y ${c.area} ${c.area === 1 ? "pase" : "pases"} al área en esos ${f0(reloj)}′`;
      if (peso != null && parte <= peso) estado = "vigilar";
    }
    const titulo = estado === "vigilar" && opta ? `${peor.f.t}: bloque más bajo` : peor.f.t;
    cand.push({
      clave: `mom-${peor.f.k}`,
      t: titulo,
      dato: `${peor.que === "m" ? "Metros" : "Carrera rápida (más de 21 km/h)"} ${sg(peor.d)}: ${peor.que === "m" ? f0(hoy) : f1(hoy)} m/min frente a ${peor.que === "m" ? f0(ref) : f1(ref)} de la ${nMedia === 1 ? etiquetaMedia : "media"}${rep != null && rep <= -8 ? `; repliegues, ${acc!.P} frente a ${f0(accMedia!.media.P)} (${sg(rep)} por minuto jugado)` : ""}${opta}`,
      base: `${f0(reloj)}′ de ${peor.f.t.toLowerCase()} hoy · ${nMedia === 1 ? etiquetaMedia : `media de ${etiquetaMedia}`}${opta ? " · concedido: Opta (más de 10 s con el balón suyo, sin balón parado)" : ""}`,
      md: tm.md,
      tarea: tm.tarea,
      objetivo: objetivoPorMinuto(peor.que, hoy, ref, `la ${nMedia === 1 ? etiquetaMedia : "media"}: ${peor.que === "m" ? f0(ref) : f1(ref)}`),
      contar: peor.que === "hsr" ? CONTAR_HSR : CONTAR_M,
      estado,
      tendencia: tendBase,
      corto: `${peor.que === "m" ? "Metros" : "Carrera rápida"} ${sg(peor.d)}: ${peor.que === "m" ? f0(hoy) : f1(hoy)} m/min (${nMedia === 1 ? etiquetaMedia : "media"}: ${peor.que === "m" ? f0(ref) : f1(ref)}) en ${f0(reloj)}′`,
      extra: optaCorto || undefined,
      linea: `${peor.f.t}: ${peor.que === "m" ? "metros" : "carrera rápida"} ${sg(peor.d)} (${peor.que === "m" ? f0(hoy) : f1(hoy)} m/min)`,
      meta: { hoy, obj: ref, unidad: "m/min", dec: peor.que === "m" ? 0 : 1, nota: `${peor.que === "m" ? f0(ref) : f1(ref)} × 4′ = ${f0(ref * 4)} m${peor.que === "hsr" ? " a más de 21 km/h" : ""} por bloque` },
      peso: -peor.d,
    });
  }

  /* 2. La presión tras pérdida: % de pérdidas con 2 o más encima en 5 s y robos en 8 s. */
  if (acc && acc.perd >= 15) {
    const pct = (acc.dos / acc.perd) * 100;
    /* 16/12/2026: la media de los % de cada partido (refEquipo), la misma cifra que Acciones y Método. */
    const pm = accMedia?.pctDos !== undefined ? (accMedia.pctDos?.media ?? null) : accMedia && accMedia.media.perd ? (accMedia.media.dos / accMedia.media.perd) * 100 : null;
    const d = pm != null ? pct - pm : null;
    const bien = d != null && d >= 5;
    const refEt = nMedia === 1 ? etiquetaMedia : "la media";
    cand.push({
      clave: "presion",
      t: "Tras perder: quién se echa encima",
      dato: `${acc.dos} de ${acc.perd} pérdidas con 2 o más encima en 5 s (${f0(pct)} %)${pm != null ? `, ${d! >= 0 ? "+" : "−"}${f0(Math.abs(d!))} puntos frente a ${nMedia === 1 ? `la ${etiquetaMedia}` : "la media"} (${f0(pm)} %)` : ""}; en ${acc.robo8} robamos en 8 s`,
      base: `${acc.perd} pérdidas en juego${pm != null ? ` · ${nMedia === 1 ? etiquetaMedia : `media de ${etiquetaMedia}`}` : ""}`,
      md: "MD-4",
      tarea: "juego reducido con transición tras pérdida: el más cercano presiona y el segundo cierra",
      objetivo: bien || pm == null ? `hoy ${f0(pct)} % → mantener ≥ ${f0(pct)} % de pérdidas con 2 encima en 5 s; lo de hoy` : `hoy ${f0(pct)} % → ≥ ${f0(pm)} % de pérdidas con 2 encima en 5 s; ${refEt}: ${f0(pm)} %`,
      contar: "en cada pérdida, cuántos están a 8 m del balón a los 5 s (vídeo de la tarea)",
      corto: `${acc.dos} de ${acc.perd} pérdidas con 2 o más encima en 5 s (${f0(pct)} %; más, mejor)${pm != null ? `; ${nMedia === 1 ? etiquetaMedia : "media"}: ${f0(pm)} %` : ""}`,
      extra: `Robamos en 8 s en ${acc.robo8} de ${acc.perd}`,
      linea: `Tras perder: 2 o más encima en el ${f0(pct)} %${pm != null ? ` (media ${f0(pm)} %)` : ""}`,
      meta: { hoy: pct, obj: bien || pm == null ? pct : pm, unidad: "%", dec: 0, nota: "de pérdidas con 2 encima en 5 s" },
      estado: tendBase || pm == null ? (bien ? "bien" : "vigilar") : bien ? "bien" : d! <= -5 ? "corregir" : "vigilar",
      tendencia: tendBase || pm == null,
      peso: d != null ? Math.max(0, -d) + 6 : 8,
      /* 16/12/2026 (jueces: «“A vigilar: 63 %; media 63 %” no pide nada»): a menos de 5 puntos de la media no sale; va la siguiente lectura con dato. */
      cerca: d != null && !tendBase && Math.abs(d) < 5,
    });
  }

  /*
  | 3. El tramo final (16/12/2026, jueces: «la misma lista que Equipo» y «el objetivo
  | con dato: cuántos bajaron más de un 10 % en los otros partidos»). `sost` es la
  | lista de quienSeCae (caidaDelPartido): primer cuarto de hora (0-15′) frente al
  | último (75-90′+). El objetivo, el % del equipo que se cae de media en sus 3
  | últimos partidos con GPS (refCaida, 29/12/2026); sin ella, lo de los dos que más sostuvieron hoy.
  */
  const caen = sost.filter((s) => s.d <= -CAIDA_PCT);
  if (sost.length >= 4) {
    const peorS = sost[sost.length - 1];
    /* Con referencia y a menos de 5 puntos de ella, no es una lectura: deja sitio a la siguiente (jueces, 16/12/2026). */
    const med = mediana(sost.map((s) => s.d))!;
    const mejores = sost.slice(0, 2);
    const pctHoy = (caen.length / sost.length) * 100;
    const rc = refCaida && !refCaida.tendencia ? refCaida : null;
    const refTxt = rc ? `en sus ${rc.n} últimos partidos con GPS se cayó el ${f0(rc.media)} % de media (de ${f0(rc.min)} % a ${f0(rc.max)} %)` : "";
    const dRc = rc ? pctHoy - rc.media : null;
    const listaCaen = caen.map((s) => corto(s.nombre)).join(", ");
    cand.push({
      clave: "final",
      t: "El tramo final",
      dato: caen.length
        ? `${cuantosCaen(caen.length, sost)} bajaron un ${CAIDA_PCT} % o más de metros por minuto del primer cuarto de hora (0-15′) al último (75-90′+): ${listaCaen}; el que más, ${corto(peorS.nombre)} (${sg(peorS.d)}: ${f0(peorS.inicio)} → ${f0(peorS.final)} m/min)${refTxt ? `; ${refTxt}` : ""}`
        : `Nadie bajó un ${CAIDA_PCT} % del primer cuarto de hora al último (${sost.length} medidos)${refTxt ? `; ${refTxt}` : ""}`,
      base: `${sost.length} jugadores de campo medidos en el primer y en el último cuarto de hora, con la misma lista y la misma base que «¿Quién se cae?» en Equipo`,
      md: "MD-3",
      tarea: "bloques largos al final de la sesión (3 × 6′) con la misma exigencia que el primero",
      objetivo: rc
        ? `hoy se cayeron ${caen.length} de ${sost.length} (${f0(pctHoy)} %) → que no pase del ${f0(rc.media)} % (la media de sus ${rc.n} últimos partidos); en la tarea, el último bloque ≥ ${f0(100 - CAIDA_PCT)} % de los metros por minuto del primero`
        : `el último bloque ≥ ${f0(100 + Math.max(med, mejores[mejores.length - 1].d))} % de los metros por minuto del primero; lo de ${mejores.map((s) => corto(s.nombre)).join(" y ")} hoy (${mejores.map((s) => sg(s.d)).join(" y ")})`,
      contar: "los metros por minuto de cada jugador en el primer y en el último bloque (GPS)",
      corto: caen.length
        ? `${cuantosCaen(caen.length, sost)} bajaron un ${CAIDA_PCT} % o más del primer al último cuarto de hora: ${listaCaen}${rc ? ` (${f0(pctHoy)} %; media de sus ${rc.n} últimos partidos: ${f0(rc.media)} %)` : ""}`
        : `Nadie bajó un ${CAIDA_PCT} % del primer al último cuarto de hora${rc ? ` (media de sus ${rc.n} últimos partidos: ${f0(rc.media)} %)` : ""}`,
      extra: caen.length ? `El que más, ${corto(peorS.nombre)}: ${f0(peorS.inicio)} → ${f0(peorS.final)} m/min (${sg(peorS.d)})` : undefined,
      linea: caen.length ? `Último cuarto de hora: caen ≥ ${CAIDA_PCT} % ${cuantosCaen(caen.length, sost)}` : `Último cuarto de hora: nadie cae ≥ ${CAIDA_PCT} % (de los ${sost.length} ${baseCaida(sost)})`,
      cuartos: ritmoPor15(tramos),
      resalta: 5,
      meta: rc
        ? { hoy: 100 - pctHoy, obj: 100 - rc.media, unidad: "%", dec: 0, nota: `del equipo sin caerse un ${CAIDA_PCT} % (hoy → media de sus ${rc.n} últimos partidos)` }
        : { hoy: 100 + med, obj: 100 + Math.max(med, mejores[mejores.length - 1].d), unidad: "%", dec: 0, nota: "del ritmo del primer cuarto de hora (mediana hoy → los que más sostuvieron)" },
      estado: !caen.length || (dRc != null && dRc <= -5) ? "bien" : "corregir",
      tendencia: false,
      peso: caen.length ? 4 + caen.length * 2 : 1,
      cerca: dRc != null && Math.abs(dRc) < 5,
    });
  }

  /* 4. Rupturas: cuántas y cuántas buscadas con pase, frente a la media. */
  if (acc && accMedia && accMedia.media.R > 0) {
    /* Misma cuenta que la tarjeta de Acciones: rupturas del partido frente a la media por partido (16/12/2026: el Post decía +68 % por minuto y Acciones +58 %). */
    const d = ((acc.R - accMedia.media.R) / accMedia.media.R) * 100;
    const refEt = nMedia === 1 ? etiquetaMedia : "la media";
    cand.push({
      clave: "rupturas",
      t: "Rupturas",
      dato: `${acc.R} rupturas (${acc.Rok} buscadas con pase) frente a ${f0(accMedia.media.R)} de ${nMedia === 1 ? `la ${etiquetaMedia}` : "media"}: ${sg(d)}`,
      base: `${f0(acc.min)}′ de jugador hoy · ${nMedia === 1 ? etiquetaMedia : `media de ${etiquetaMedia}`}`,
      md: "MD-3",
      tarea: "ataque en campo grande con rupturas a la espalda de la defensa",
      objetivo: `hoy ${acc.R} (${acc.Rok} buscadas) → ≥ ${f0(accMedia.media.R)} rupturas por partido con ${f0(accMedia.media.Rok)} buscadas; ${refEt}`,
      contar: "las carreras de 1 s o más a más de 21 km/h hacia delante y a la espalda, y cuántas reciben pase",
      corto: `${acc.R} rupturas (${acc.Rok} buscadas) · ${nMedia === 1 ? etiquetaMedia : "media"}: ${f1(accMedia.media.R)} por partido (${sg(d)})`,
      meta: { hoy: acc.R, obj: accMedia.media.R, unidad: "rupturas", dec: 0 },
      linea: `Rupturas: ${acc.R} (${acc.Rok} buscadas), ${sg(d)}`,
      estado: d >= 5 ? "bien" : tendBase ? "vigilar" : "corregir",
      tendencia: tendBase || accMedia.n < MIN_JORNADAS,
      peso: d < 0 ? -d / 2 : 0.5,
    });
  }

  /* 5. El tramo más flojo del ritmo (de los de 5′, con la posesión de Opta). */
  const conInt = tramos.filter((t) => t.mMin != null && t.minutos >= 4);
  if (conInt.length >= 8) {
    const media = conInt.reduce((a, t) => a + t.mMin!, 0) / conInt.length;
    const flojo = [...conInt].sort((a, b) => a.mMin! - b.mMin!)[0];
    const d = ((flojo.mMin! - media) / media) * 100;
    /*
    | 16/12/2026 (jueces: «“Del 55′ al 60′: 93 m/min, −24 %…” en una frase que diga
    | qué pasó y qué hacemos»). Lo que pasó, con Opta: de quién fue el balón, los
    | goles y el xG de cada uno en esos 5′; y qué mirar en el vídeo.
    */
    const enTramo = (parte: number, minuto: number) => parte === flojo.parte && Math.floor(minuto / 5) === flojo.k;
    const goles = marcasRitmo(op).goles.filter((g) => enTramo(g.parte, g.minuto));
    const f2 = (n: number) => n.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const paso = [
      flojo.pos != null ? `con el ${f0((1 - flojo.pos) * 100)} % del balón para el ${p.rival}` : "",
      goles.length ? goles.map((g) => `gol ${g.nuestro ? "nuestro" : `del ${p.rival}`}${g.quien ? ` (${g.quien}, ${g.minuto}′)` : ""}`).join(" y ") : "",
      flojo.xgS >= 0.05 ? `xG suyo ${f2(flojo.xgS)}` : "",
    ].filter(Boolean);
    const frase = `${tramoEnPalabras(flojo).replace(/^./, (c) => c.toUpperCase())} el ritmo cayó un ${f0(Math.abs(d))} % (${f0(flojo.mMin!)} m/min; ${f0(media)} de media en los tramos de 5′ de hoy)${paso.length ? `, ${paso.join(", ")}` : ""}`;
    const mirar = flojo.pos != null && flojo.pos < 0.45 ? "mirar en vídeo cómo defendimos esos 5′ y quién se quedó sin llegar" : "mirar en vídeo esos 5′: quién estaba en el campo y si bajamos el ritmo con el balón";
    cand.push({
      clave: "tramo",
      t: `El tramo ${flojo.t}`,
      dato: `${frase}: ${mirar}`,
      base: "metros por minuto de los que estaban en el campo, tramos de 5′",
      md: "MD-3",
      tarea: "posesión con transición a campo grande cuando se pierde el balón (bloques de 5′)",
      objetivo: `hoy ${f0(flojo.mMin!)} m/min → cada bloque de 5′ ≥ ${f0(media)} m/min; la media de los tramos hoy`,
      contar: CONTAR_M,
      /* 16/12/2026 (jueces: «"93 m/min (−24 %)" no dice el tramo ni frente a qué»). */
      corto: `${frase}: ${mirar}`,
      extra: paso.length ? "Balón, goles y xG del tramo: Opta" : undefined,
      linea: `Del ${flojo.t.replace("-", "′ al ")}: ritmo ${sg(d)} (${f0(flojo.mMin!)} m/min)`,
      cuartos: ritmoPor15(tramos),
      resalta: flojo.parte === 1 ? Math.min(2, Math.floor(flojo.k / 3)) : 3 + Math.min(2, Math.max(0, Math.floor((flojo.k - 9) / 3))),
      meta: { hoy: flojo.mMin!, obj: media, unidad: "m/min", dec: 0, nota: "en cada bloque de 5′" },
      estado: "corregir",
      tendencia: false,
      peso: -d / 3,
    });
  }

  return cand
    .filter((c) => !c.cerca)
    .sort((a, b) => b.peso - a.peso)
    .slice(0, 3)
    .map((c) => {
      const { peso, cerca, ...r } = c;
      void peso;
      void cerca;
      return r;
    });
}

/* ----------------------- el jugador: tarea y frase ----------------------- */

/** Con qué se compara al jugador para su tarea y su frase: su media si es firme (2 o más jornadas y 15′ o más por partido); si no, su línea; si no, el equipo. */
export type RefJugador = { quien: "media" | "linea" | "equipo"; txt: string; corto: string; mMin: number; hsrMin: number };
export const MIN_REF_MEDIA = 15;
export function refFirme(f: FilaJugador, etMedia: string, lineaEs: string): RefJugador | null {
  if (f.media && f.media.jornadas >= 2 && (f.media.reloj ?? 0) >= MIN_REF_MEDIA) return { quien: "media", txt: `tu media (${etMedia})`, corto: `su media (${etMedia})`, mMin: f.media.mMin, hsrMin: f.media.hsrMin };
  if (f.linea) return { quien: "linea", txt: `${lineaEs} hoy`, corto: `la de ${lineaEs.replace(/^los otros /, "los ")} hoy`, mMin: f.linea.mMin, hsrMin: f.linea.hsrMin };
  if (f.equipo) return { quien: "equipo", txt: "el resto del equipo hoy", corto: "la del resto del equipo hoy", mMin: f.equipo.mMin, hsrMin: f.equipo.hsrMin };
  return null;
}

const ES_MOMENTO: Partial<Record<ClaveMomento, string>> = {
  total: "En el partido",
  conBalon: "Con balón",
  sinBalon: "Sin balón",
  ataqueOrg: "En ataque organizado",
  defensaOrg: "En defensa organizada",
  transOf: "Tras robar",
  transDef: "Tras perder",
};

/**
 * corto/dato: el titular de su lámina en dos líneas de dato, sin frase
 * (analista, 08/12/2026: «menos texto explicativo, que se nota modo IA»);
 * meta: la barra «hoy → objetivo» de su tarea.
 */
export type MetaTarea = { hoy: number; obj: number; unidad: string; dec: number; nota?: string };
export type TareaJugador = { k: ClaveMomento | null; md: string; tarea: string; objetivo: string; contar: string; porque: string; idea: string; baseCorta: boolean; corto: string; dato: string; meta: MetaTarea | null };

/** «Sin balón hiciste un 48 % menos de carrera rápida (más de 21 km/h) que los otros defensas hoy: 7,5 frente a 14,3 m/min.» */
function ideaMomento(k: ClaveMomento, que: "m" | "hsr", d: number, hoy: number, ref: number, refTxt: string) {
  const cuanto = Math.abs(d) < 3 ? "lo mismo" : `un ${f0(Math.abs(d))} % ${d > 0 ? "más" : "menos"}`;
  const verbo = que === "hsr" ? `hiciste ${cuanto} de carrera rápida (más de 21 km/h)` : `corriste ${cuanto}`;
  const cifras = que === "hsr" ? `${f1(hoy)} frente a ${f1(ref)} m/min` : `${f0(hoy)} frente a ${f0(ref)} m/min`;
  return `${ES_MOMENTO[k] ?? ""} ${verbo} que ${refTxt}: ${cifras}.`;
}

/**
 * Su tarea medible: la mayor caída firme (10′ o más, −10 % o más) frente a su
 * referencia firme (refFirme); si no, la presión tras pérdida (15 pérdidas
 * cerca o más) si quedó 8 puntos o más por debajo del resto del equipo; si no,
 * el tramo final frente a la mediana del equipo; si no, mantener lo suyo.
 */
export function tareaJugador(
  p: PartidoCondicional,
  j: JugadorCondicional,
  filas: FilaJugador[],
  acc: ReturnType<typeof accionesJugador>,
  caida: ReturnType<typeof caidaJugador>,
  etMedia: string,
  lineaEs: string,
): TareaJugador | null {
  if (j.puesto === "Goalkeeper" || !j.fiable) return null;
  let peor: { f: FilaJugador; que: "m" | "hsr"; d: number; ref: RefJugador } | null = null;
  for (const f of filas) {
    if (f.corto || !TAREA_MOMENTO[f.k]) continue;
    const ref = refFirme(f, etMedia, lineaEs);
    if (!ref) continue;
    for (const que of ["m", "hsr"] as const) {
      const r = que === "m" ? ref.mMin : ref.hsrMin;
      const v = que === "m" ? f.suyo.mMin : f.suyo.hsrMin;
      /* Un % sobre muy poca carrera rápida no es un hecho (como en Comparar). */
      if (que === "hsr" && (r < HSR_MIN_REF || f.hsrTenue)) continue;
      const d = ((v - r) / r) * 100;
      if (d > -10) continue;
      const pref = (x: FilaJugador) => (x.k === "total" ? 1 : 0);
      if (!peor || pref(f) < pref(peor.f) || (pref(f) === pref(peor.f) && d < peor.d)) peor = { f, que, d, ref };
    }
  }
  const total = filas.find((f) => f.k === "total");
  const baseCorta = (total?.suyo.min ?? 0) < 30;
  /* Menos de 30′ (un cambio que entra fresco): base corta, sin orden. */
  if (baseCorta) return null;
  if (peor) {
    const tm = TAREA_MOMENTO[peor.f.k]!;
    const hoy = peor.que === "m" ? peor.f.suyo.mMin : peor.f.suyo.hsrMin;
    const ref = peor.que === "m" ? peor.ref.mMin : peor.ref.hsrMin;
    return {
      k: peor.f.k,
      md: tm.md,
      tarea: tm.tarea,
      objetivo: objetivoPorMinuto(peor.que, hoy, ref, `${peor.ref.corto}: ${peor.que === "m" ? f0(ref) : f1(ref)}`),
      contar: peor.que === "hsr" ? "tus metros a más de 21 km/h en cada bloque (GPS)" : "tus metros en cada bloque (GPS)",
      porque: `${peor.f.t}: ${peor.que === "m" ? "metros" : "carrera rápida"} ${sg(peor.d)} frente a ${peor.ref.txt.replace(/^tu /, "su ")} (en ${f0(peor.f.suyo.min)}′)`,
      idea: ideaMomento(peor.f.k, peor.que, peor.d, hoy, ref, peor.ref.txt),
      baseCorta,
      corto: `${peor.f.t}: ${peor.que === "hsr" ? "carrera rápida" : "metros por minuto"} ${sg(peor.d)}`,
      dato: `${peor.que === "m" ? f0(hoy) : f1(hoy)} m/min frente a ${peor.que === "m" ? f0(ref) : f1(ref)} ${peor.ref.quien === "media" ? `de ${peor.ref.corto}` : peor.ref.quien === "linea" ? `de ${peor.ref.corto.replace(/^la de /, "")}` : "del resto del equipo hoy"}`,
      meta: { hoy, obj: ref, unidad: "m/min", dec: peor.que === "m" ? 0 : 1, nota: `${peor.que === "m" ? f0(ref) : f1(ref)} × 4′ = ${f0(ref * 4)} m${peor.que === "hsr" ? " a más de 21 km/h" : ""} por bloque` },
    };
  }
  const idx = p.jugadores.indexOf(j);
  const tp = acc?.tp;
  /* Con menos de 15 pérdidas cerca, base corta: no hay orden. */
  if (tp && tp.cerca >= 15) {
    let cerca = 0;
    let pres = 0;
    for (const [k, x] of Object.entries(p.acciones?.presionTrasPerdida.jugadores ?? {})) {
      const o = p.jugadores[Number(k)];
      if (!o || !deCampo(o) || Number(k) === idx) continue;
      cerca += x.cerca;
      pres += x.presiona;
    }
    const suya = tp.presiona / tp.cerca;
    const eq = cerca ? pres / cerca : null;
    if (eq != null && suya < eq - 0.08) {
      return {
        k: null,
        md: "MD-4",
        tarea: "juego reducido con transición tras pérdida: el más cercano presiona en 5 s",
        objetivo: `hoy ${f0(suya * 100)} % → presionar ≥ ${f0(eq * 100)} % de las pérdidas que te pillen a 25 m o menos; el resto del equipo hoy: ${f0(eq * 100)} %`,
        contar: "en cada pérdida cerca de ti, si llegas a 8 m del balón en 5 s (vídeo de la tarea)",
        porque: `tras perder presionó ${tp.presiona} de ${tp.cerca} pérdidas cerca (${f0(suya * 100)} %); el resto del equipo, el ${f0(eq * 100)} %`,
        idea: `Tras perder presionaste ${tp.presiona} de las ${tp.cerca} pérdidas que te pillaron cerca (${f0(suya * 100)} %); el resto del equipo, el ${f0(eq * 100)} %.`,
        baseCorta,
        corto: `Tras perder: presionó el ${f0(suya * 100)} %`,
        dato: `${tp.presiona} de ${tp.cerca} pérdidas cerca · el resto del equipo, ${f0(eq * 100)} %`,
        meta: { hoy: suya * 100, obj: eq * 100, unidad: "%", dec: 0, nota: "de las pérdidas a 25 m o menos" },
      };
    }
  }
  if (caida) {
    const d = ((caida.final - caida.inicio) / caida.inicio) * 100;
    const meds = sostuvieron(p).map((s) => s.d);
    const med = meds.length >= 4 ? mediana(meds)! : null;
    if (d <= -10 && med != null)
      return {
        k: null,
        md: "MD-3",
        tarea: "bloques largos al final de la sesión (3 × 6′) con la misma exigencia que el primero",
        objetivo: `hoy ${f0((caida.final / caida.inicio) * 100)} % → el último bloque ≥ ${f0(100 + med)} % de los metros por minuto del primero; la mediana del equipo hoy`,
        contar: "tus metros por minuto en el primer y en el último bloque (GPS)",
        porque: `sus últimos 15′, ${f0(caida.final)} m/min frente a ${f0(caida.inicio)} de los primeros (${sg(d)}); la mediana del equipo, ${sg(med)}`,
        idea: `En tus últimos 15′ bajaste un ${f0(Math.abs(d))} %: ${f0(caida.inicio)} → ${f0(caida.final)} m/min (el equipo, ${sg(med)}).`,
        baseCorta,
        corto: `Últimos 15′: metros por minuto ${sg(d)}`,
        dato: `${f0(caida.inicio)} → ${f0(caida.final)} m/min · la mediana del equipo, ${sg(med)}`,
        meta: { hoy: (caida.final / caida.inicio) * 100, obj: 100 + med, unidad: "%", dec: 0, nota: "del ritmo de sus primeros 15′" },
      };
  }
  if (!total) return null;
  const ref = refFirme(total, etMedia, lineaEs);
  return {
    k: null,
    md: "MD-3",
    tarea: "mantener el volumen: la misma tarea de campo grande del equipo",
    objetivo: `hoy ${f0(total.suyo.mMin)} m/min y ${f1(total.suyo.hsrMin)} m/min a más de 21 km/h → repetirlo (≈ ${f0(total.suyo.hsrMin * 4)} m a más de 21 km/h en cada bloque de 4′); lo tuyo hoy`,
    contar: "tus metros y tus metros a más de 21 km/h en cada bloque (GPS)",
    porque: `ninguna caída de un 10 % o más${ref ? ` frente a ${ref.txt.replace(/^tu /, "su ")}` : ""} en momentos de 10′ o más`,
    idea: ref && total.suyo.mMin
      ? ideaMomento("total", "m", ((total.suyo.mMin - ref.mMin) / ref.mMin) * 100, total.suyo.mMin, ref.mMin, ref.txt)
      : `Corriste ${f0(total.suyo.mMin)} metros por minuto.`,
    baseCorta,
    corto: ref && total.suyo.mMin ? `Partido: metros por minuto ${sg(((total.suyo.mMin - ref.mMin) / ref.mMin) * 100)}` : `${f0(total.suyo.mMin)} metros por minuto`,
    dato: `${f0(total.suyo.mMin)} m/min · ${f1(total.suyo.hsrMin)} m/min de carrera rápida${ref ? ` · ${ref.corto}: ${f0(ref.mMin)}` : ""}`,
    meta: null,
  };
}

/**
 * La frase en su idioma (jueces, 08/12/2026): UNA idea, la que alimenta su
 * tarea; lo positivo (la mayor subida firme frente a la misma referencia, 8 %
 * o más) en una segunda línea. El portero y quien no tiene tarea: lo que
 * corrió, frente a su media si es firme.
 */
export function fraseJugador(j: JugadorCondicional, filas: FilaJugador[], tarea: TareaJugador | null, etMedia: string, lineaEs: string) {
  const total = filas.find((f) => f.k === "total");
  if (!total) return null;
  const refT = refFirme(total, etMedia, lineaEs);
  const corto = total.suyo.min < 30;
  const texto =
    tarea?.idea ??
    (refT && j.puesto !== "Goalkeeper"
      ? `${ideaMomento("total", "m", ((total.suyo.mMin - refT.mMin) / refT.mMin) * 100, total.suyo.mMin, refT.mMin, refT.txt)}${corto ? ` Base corta: ${f0(total.suyo.min)}′.` : ""}`
      : `Corriste ${f0(total.suyo.mMin)} metros por minuto (${f1(j.momentos!.total.m / 1000)} km en ${f0(total.suyo.min)}′).`);
  let positivo = "";
  let mejorCorto = "";
  if (tarea) {
    let mejor: { f: FilaJugador; que: "m" | "hsr"; d: number; ref: RefJugador } | null = null;
    for (const f of filas) {
      if (f.corto) continue;
      const ref = refFirme(f, etMedia, lineaEs);
      if (!ref) continue;
      for (const que of ["m", "hsr"] as const) {
        const r = que === "m" ? ref.mMin : ref.hsrMin;
        /* Lo bueno con base: un +270 % sobre 5 m/min de carrera rápida no se celebra (8 m/min o más de referencia). */
        if (que === "hsr" && (r < 8 || f.hsrTenue)) continue;
        const d = (((que === "m" ? f.suyo.mMin : f.suyo.hsrMin) - r) / r) * 100;
        if (d >= 8 && (!mejor || d > mejor.d)) mejor = { f, que, d, ref };
      }
    }
    if (mejor) {
      const hoy = mejor.que === "m" ? mejor.f.suyo.mMin : mejor.f.suyo.hsrMin;
      const r = mejor.que === "m" ? mejor.ref.mMin : mejor.ref.hsrMin;
      positivo = `Lo mejor: ${ideaMomento(mejor.f.k, mejor.que, mejor.d, hoy, r, mejor.ref.txt).replace(/^./, (c) => c.toLowerCase())}`;
      /* Jueces, 08/12/2026 (tarde): toda comparación dice frente a quién. */
      const vs = mejor.ref.quien === "media" ? etMedia || "su media" : mejor.ref.quien === "linea" ? lineaEs.replace(/^los otros /, "los ") : "el equipo";
      mejorCorto = `${mejor.f.t}: ${mejor.que === "hsr" ? "carrera rápida" : "metros"} ${sg(mejor.d)} frente a ${vs}`;
    }
  }
  return { texto, positivo, mejorCorto };
}

/* ----------------------------- el titular ----------------------------- */

/**
 * El titular del equipo: el ritmo frente a la media (o a la única jornada que
 * hay), dónde se separa más (un momento de 10′ o más) y, con Opta, el tramo
 * largo en que el balón fue del rival (3 tramos de 5′ o más con un 40 % o
 * menos de posesión nuestra).
 */
export type LunesTitular = { nombre: string; estado: string; md1: string; md2: string };
export function titularEquipo(args: { p: PartidoCondicional; filas: FilaEquipo[]; tramos: Tramo5[]; etiquetaMedia: string; nMedia: number; sost?: Sostenido[]; cortos?: Map<string, string>; lunes?: LunesTitular[] }) {
  const { p, filas, tramos, etiquetaMedia, nMedia, sost = [], cortos = new Map<string, string>(), lunes = [] } = args;
  const total = filas.find((f) => f.k === "total");
  const corto = (n: string) => (cortos.get(n) ?? n).replace(". ", ".\u00a0");
  const mayus = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
  /*
  | 16/12/2026 (jueces: «"0-2 con un 3 % más de metros por minuto" celebra un dato
  | que no explica la derrota»). El patrón: resultado + qué cambió + qué hacemos
  | («Perdimos 0-2 corriendo más: 6 de 9 se cayeron en sus últimos 15′; Yáñez,
  | a compensatorio»). Las cifras con su base, en la línea de debajo.
  */
  const n = p.goles.nuestros;
  const s = p.goles.suyos;
  const resultado = n != null && s != null ? `${n > s ? "Ganamos" : n < s ? "Perdimos" : "Empatamos"} ${n}-${s}` : "";
  const d = total?.dM ?? null;
  const ritmo = d == null ? "" : Math.abs(d) < 3 ? "con nuestro ritmo de siempre" : d > 0 ? "corriendo más" : "corriendo menos";
  const cabeza = [resultado, ritmo].filter(Boolean).join(" ") || (d == null ? "" : Math.abs(d) < 3 ? "Con nuestro ritmo de siempre" : d > 0 ? "Corrimos más" : "Corrimos menos");

  /* Dónde se separa más, en el sentido del total (un momento de 10′ o más). */
  const signo = d == null || Math.abs(d) < 3 ? 0 : Math.sign(d);
  let mejor: { t: string; d: number; que: "m" | "hsr"; hoy: number; ref: number; reloj: number | null } | null = null;
  for (const f of filas) {
    if (f.k === "total" || f.corto || f.k === "transOf" || f.k === "transDef" || !f.media) continue;
    for (const [que, x, umbral] of [
      ["hsr", f.dH, 15],
      ["m", f.dM, 8],
    ] as const) {
      if (x == null || Math.abs(x) < umbral || (signo && Math.sign(x) !== signo)) continue;
      /* Un % sobre una carrera rápida de referencia de menos de HSR_MIN_REF m/min no es un hecho. */
      if (que === "hsr" && f.media.hsrMin < HSR_MIN_REF) continue;
      if (!mejor || Math.abs(x) > Math.abs(mejor.d)) mejor = { t: MOMENTOS_POST.find((m) => m.k === f.k)!.jug, d: x, que, hoy: que === "m" ? f.este.mMin : f.este.hsrMin, ref: que === "m" ? f.media.mMin : f.media.hsrMin, reloj: f.este.reloj };
    }
  }
  /* 16/12/2026: la lista de quienSeCae (la misma que Equipo): primer cuarto de hora frente al último. */
  const caen = sost.filter((x) => x.d <= -CAIDA_PCT);
  /*
  | 3.ª vuelta (16/12/2026, jueces: «el titular, una idea: “Perdimos 0-2 corriendo
  | más (+6 %), pero los 6 que jugaron entero se cayeron al final”»). El 10 % ya
  | está en «A corregir»; la base, la de los medidos de quienSeCae (baseCaida).
  */
  const seCaen = caen.length >= 2 && sost.length >= 4;
  const cambio = seCaen ? `${cuantosCaen(caen.length, sost)} se cayeron al final` : mejor ? `sobre todo ${mejor.t} (${mejor.que === "hsr" ? "carrera rápida" : "metros"} ${sg(mejor.d)})` : "";
  const compensa = lunes.filter((x) => x.estado === "compensa");
  const sobre = lunes.filter((x) => x.estado === "sobre");
  const lista = (xs: LunesTitular[]) => {
    const ns = xs.slice(0, 3).map((x) => corto(x.nombre));
    const resto = xs.length - ns.length;
    return ns.length > 1 ? `${ns.slice(0, -1).join(", ")} y ${ns[ns.length - 1]}${resto > 0 ? ` (y ${resto} más)` : ""}` : ns[0];
  };
  /* 16/12/2026 (jueces: «acortar el titular y la decisión de MD+2 en una línea aparte»). */
  const hacemos = sobre.length ? `${lista(sobre)}, por encima de lo suyo: MD+2 sin alta intensidad` : compensa.length ? `${lista(compensa)}, a compensatorio el MD+1` : "";
  const conDif = cabeza && d != null && Math.abs(d) >= 3 ? `${cabeza} (${sg(d)})` : cabeza;
  const une = seCaen ? (d == null || d <= -3 ? " y " : ", pero ") : ": ";
  const principal = conDif ? `${mayus(conDif)}${cambio ? `${une}${cambio}` : ""}` : "";

  /* La línea de debajo: las cifras con su base. */
  const causa: string[] = [];
  if (total?.media && d != null) {
    causa.push(`Metros por minuto ${f0(total.este.mMin)} frente a ${f0(total.media.mMin)} de media de ${etiquetaMedia} (${sg(d)})${total.dH != null ? `; carrera rápida ${f1(total.este.hsrMin)} frente a ${f1(total.media.hsrMin)} (${sg(total.dH)})` : ""}`);
  }
  if (mejor && caen.length >= 2 && sost.length >= 4) causa.push(`sobre todo ${mejor.t}: ${mejor.que === "hsr" ? "carrera rápida" : "metros"} ${mejor.que === "hsr" ? f1(mejor.hoy) : f0(mejor.hoy)} frente a ${mejor.que === "hsr" ? f1(mejor.ref) : f0(mejor.ref)} m/min${mejor.reloj != null ? ` en ${f1(mejor.reloj)}′` : ""} (${sg(mejor.d)})`);
  else if (mejor) causa.push(`${mejor.t}, ${mejor.que === "hsr" ? "carrera rápida" : "metros"} ${mejor.que === "hsr" ? f1(mejor.hoy) : f0(mejor.hoy)} frente a ${mejor.que === "hsr" ? f1(mejor.ref) : f0(mejor.ref)} m/min${mejor.reloj != null ? ` en ${f1(mejor.reloj)}′` : ""}`);
  /* El tramo largo con el balón del rival. */
  const conPos = tramos.filter((t) => t.pos != null);
  let tramo: { i: number; n: number; media: number } | null = null;
  for (let i = 0; i < conPos.length; i++) {
    for (let k = 3; i + k <= conPos.length; k++) {
      const v = conPos.slice(i, i + k);
      if (v.some((t) => t.parte !== v[0].parte)) break;
      const m = v.reduce((a, t) => a + t.pos!, 0) / k;
      /* Que empiece y acabe con el balón suyo: un 50-60′ nuestro no cuenta como «desde el 50′». */
      if (m <= 0.4 && v[0].pos! <= 0.45 && v[k - 1].pos! <= 0.45 && (!tramo || k > tramo.n)) tramo = { i, n: k, media: m };
    }
  }
  if (tramo) {
    const a = conPos[tramo.i];
    const b = conPos[tramo.i + tramo.n - 1];
    const alFinal = b === conPos.filter((t) => t.parte === b.parte).slice(-1)[0];
    causa.push(`${alFinal ? `desde el ${a.k * 5}′` : `del ${a.k * 5}′ al ${b.k * 5 + 5}′`} el ${p.rival} tuvo el ${f0((1 - tramo.media) * 100)} % del balón`);
  }
  if (!principal && !causa.length) return null;
  const textoCausa = causa.length ? mayus(causa.join("; ")) : "";
  return {
    texto: principal ? `${principal}.${hacemos ? ` ${mayus(hacemos)}.` : ""}` : `${textoCausa}.`,
    principal: principal || textoCausa,
    causa: principal ? textoCausa : "",
    /** La decisión del lunes, en su línea (MD+1 / MD+2 del semáforo). */
    decision: hacemos ? mayus(hacemos) : "",
    tendencia: nMedia > 0 && nMedia < MIN_JORNADAS,
  };
}

/** «del 75′ al 80′», «del 85′ al final de la 2.ª parte», «en el descuento de la 1.ª parte». */
export function tramoEnPalabras(t: Tramo5) {
  const a = t.k * 5;
  if ((t.parte === 1 && t.k >= 9) || (t.parte === 2 && t.k >= 18)) return `en el descuento de la ${t.parte}.ª parte`;
  return t.t.endsWith("+′") ? `del ${a}′ al final de la ${t.parte}.ª parte` : `del ${a}′ al ${a + 5}′`;
}

/** La posesión oficial de Opta por cuartos de hora (la media de sus tramos de 5′, pesada por minutos), para el contexto del titular. */
export function posesionPor15(tramos: Tramo5[]) {
  const grupos = [
    { t: "0-15′", f: (x: Tramo5) => x.parte === 1 && x.k < 3 },
    { t: "15-30′", f: (x: Tramo5) => x.parte === 1 && x.k >= 3 && x.k < 6 },
    { t: "30-45+′", f: (x: Tramo5) => x.parte === 1 && x.k >= 6 },
    { t: "45-60′", f: (x: Tramo5) => x.parte === 2 && x.k < 12 },
    { t: "60-75′", f: (x: Tramo5) => x.parte === 2 && x.k >= 12 && x.k < 15 },
    { t: "75-90+′", f: (x: Tramo5) => x.parte === 2 && x.k >= 15 },
  ];
  return grupos
    .map((g) => {
      const v = tramos.filter((x) => g.f(x) && x.pos != null);
      const min = v.reduce((a, x) => a + x.minutos, 0);
      return { t: g.t, pos: min ? v.reduce((a, x) => a + x.pos! * x.minutos, 0) / min : null };
    })
    .filter((g): g is { t: string; pos: number } => g.pos != null);
}

/**
 * El ritmo del equipo por cuartos de hora (rediseño visual, 16/12/2026): los
 * metros por minuto de los tramos de 5′, pesados por minutos, en los seis
 * cuartos (0-15′ … 75-90+′; el descuento de cada parte, en su último cuarto).
 * Para el micrográfico de 6 barras de «A corregir / Va bien».
 */
export type CuartoRitmo = { t: string; mMin: number | null };
export function ritmoPor15(tramos: Tramo5[]): CuartoRitmo[] {
  const grupos = [
    { t: "0-15′", f: (x: Tramo5) => x.parte === 1 && x.k < 3 },
    { t: "15-30′", f: (x: Tramo5) => x.parte === 1 && x.k >= 3 && x.k < 6 },
    { t: "30-45+′", f: (x: Tramo5) => x.parte === 1 && x.k >= 6 },
    { t: "45-60′", f: (x: Tramo5) => x.parte === 2 && x.k < 12 },
    { t: "60-75′", f: (x: Tramo5) => x.parte === 2 && x.k >= 12 && x.k < 15 },
    { t: "75-90+′", f: (x: Tramo5) => x.parte === 2 && x.k >= 15 },
  ];
  return grupos.map((g) => {
    const v = tramos.filter((x) => g.f(x) && x.mMin != null && x.minutos > 0);
    const min = v.reduce((a, x) => a + x.minutos, 0);
    return { t: g.t, mMin: min ? v.reduce((a, x) => a + x.mMin! * x.minutos, 0) / min : null };
  });
}

/**
 * La temporada del equipo en una cifra del resumen del índice (rediseño visual,
 * 16/12/2026): un punto por partido con GPS, en orden de fecha, con el abierto
 * marcado. Si el abierto aún no está en el índice, entra con `hoy`.
 */
export type PuntoTemporada = { v: number | null; actual: boolean; titulo: string };
export function serieTemporadaEquipo(todos: FilaIndice[], partido: string, val: (c: ResumenComparativa) => number | null | undefined, hoy: number | null, fmtV: (v: number) => string = (v) => fmt(v, 1)): PuntoTemporada[] {
  type FilaC = FilaIndice & { comparativa?: ResumenComparativa };
  const et = (f: { jornada?: number | null; rival?: string | null }) => `${f.jornada != null ? `J${f.jornada}` : ""}${f.rival ? ` · ${f.rival}` : ""}`.trim();
  const filas = (todos as FilaC[])
    .filter((f) => f.comparativa || f.partido === partido)
    .map((f) => {
      const v = f.partido === partido ? (hoy ?? (f.comparativa ? (val(f.comparativa) ?? null) : null)) : (val(f.comparativa!) ?? null);
      return { fecha: String(f.fecha ?? ""), v: v != null && Number.isFinite(v) ? v : null, actual: f.partido === partido, titulo: et(f) };
    });
  if (!filas.some((f) => f.actual) && hoy != null) filas.push({ fecha: "9999", v: hoy, actual: true, titulo: "este partido" });
  return filas
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
    .map((f) => ({ v: f.v, actual: f.actual, titulo: f.v == null ? f.titulo : `${f.titulo}: ${fmtV(f.v)}${f.actual ? " (este)" : ""}` }));
}
