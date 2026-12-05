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
  mediaEquipo,
  mediana,
  type ClaveMomento,
  type FilaIndice,
  type JugadorCondicional,
  type PartidoCondicional,
} from "@/lib/condicional";
import { calibracion, cifrasEntre, dominio, posesion, ppda, aPuertaDe, type Ev, type Lado, type Partido } from "@/lib/sala/modelo";
import { esProgresivo, esRecuperacion, esPerdida } from "@/lib/opta-eventos";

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
    for (const [parte, minuto, m, ai] of j.porMinuto ?? []) {
      /* Un minuto a medias (el del cambio) baja la media: sólo los de 40 m o más. */
      if (m < 40) continue;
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

/** Su temporada (los otros partidos del índice): metros, HSR, HMLD y sprints por minuto, y la punta media. */
function suTemporada(otros: FilaIndice[], id: string) {
  let min = 0;
  let m = 0;
  let hsr = 0;
  let hmld = 0;
  let hmldMin = 0;
  let sprints = 0;
  const vmax: number[] = [];
  for (const o of otros) {
    const x = o.resumen?.jugadores?.[id];
    if (!x || x.min < 20) continue;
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
  const temp = suTemporada(otros, j.playerId);
  const med = (xs: JugadorCondicional[], f: (x: JugadorCondicional) => number) => (j.puesto === "Goalkeeper" || xs.length < 2 ? null : mediana(xs.map(f)));
  const filas: { k: string; t: string; unidad: string; dec: number; f: (x: JugadorCondicional) => number; temp: number | null | undefined }[] = [
    { k: "mMin", t: "Metros por minuto", unidad: "m/min", dec: 0, f: (x) => x.momentos!.total.mMin, temp: temp?.mMin },
    { k: "hsrMin", t: "HSR (> 19,8 km/h)", unidad: "m/min", dec: 1, f: (x) => x.momentos!.total.hsrMin, temp: temp?.hsrMin },
    { k: "hmldMin", t: "HMLD (potencia alta)", unidad: "m/min", dec: 1, f: (x) => x.momentos!.total.hmldMin ?? 0, temp: temp?.hmldMin },
    { k: "sprints90", t: "Sprints (> 25,2 km/h)", unidad: "por 90′", dec: 1, f: (x) => (x.momentos!.total.sprints / Math.max(1, x.momentos!.total.min)) * 90, temp: temp?.sprints90 },
    { k: "accDec", t: "Aceleraciones + frenadas", unidad: "por 10′", dec: 1, f: (x) => ((x.momentos!.total.acc + x.momentos!.total.dec) / Math.max(1, x.momentos!.total.min)) * 10, temp: null },
    { k: "vmax", t: "Velocidad punta", unidad: "km/h", dec: 1, f: (x) => x.momentos!.total.vmax, temp: temp?.vmax },
  ];
  return filas
    .filter((f) => !(f.k === "hmldMin" && t.hmldMin == null))
    .map((f) => ({ k: f.k, t: f.t, unidad: f.unidad, dec: f.dec, valor: f.f(j), linea: med(linea, f.f), equipo: med(eq, f.f), temporada: f.temp ?? null }));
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
