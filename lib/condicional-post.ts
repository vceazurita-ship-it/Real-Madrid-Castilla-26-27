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
  { k: "ataqueOrg", t: "Ataque organizado", jug: "atacando con calma" },
  { k: "defensaOrg", t: "Defensa organizada", jug: "defendiendo colocados" },
  { k: "transOf", t: "Tras robar", jug: "nada más robar" },
  { k: "transDef", t: "Tras perder", jug: "nada más perder" },
];
export const nombreMomento = (k: ClaveMomento) => MOMENTOS_POST.find((m) => m.k === k)?.t ?? k;

/**
 * Las jornadas con las que se compara: las otras del índice (como mucho las
 * MAX_BASE más recientes) y la anterior a esta por fecha (si la hay).
 */
export function baseDelInforme(p: PartidoCondicional, todos: FilaIndice[]) {
  const otras = todos.filter((f) => f.partido !== p.partido).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
  const media = otras.slice(0, MAX_BASE);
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

export type FilaEquipo = { k: ClaveMomento; t: string; este: Cifra; media: Cifra | null; anterior: Cifra | null; dM: number | null; dH: number | null; dMa: number | null; dHa: number | null; corto: boolean };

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
 * El jugador por momentos: él hoy, su media (sólo jornadas con su GPS fiable)
 * y su línea (la mediana de los OTROS de su puesto hoy con 45′ o más y 5′ o
 * más en ese momento; hacen falta dos). Los porteros, sin línea.
 */
export function momentosJugador(p: PartidoCondicional, j: JugadorCondicional, media: PartidoCondicional[]) {
  const filas: FilaJugador[] = [];
  if (!j.fiable || !j.momentos) return { filas, jornadas: 0 };
  let jornadas = 0;
  for (const { k, t } of MOMENTOS_POST) {
    const suyo = cifraJugador([p], j.playerId, k);
    if (!suyo) continue;
    const me = media.length ? cifraJugador(media, j.playerId, k) : null;
    if (me) jornadas = Math.max(jornadas, me.jornadas);
    /* Los otros de su puesto con 45′ o más (un cambio de 20′ corre más por minuto porque entra fresco). */
    const otros = j.puesto === "Goalkeeper" ? [] : p.jugadores.filter((x) => x !== j && deCampo(x) && x.puesto === j.puesto && x.momentos!.total.min >= MIN_RANKING && x.momentos![k].min >= MIN_MUESTRA);
    const linea = otros.length >= 2 ? { mMin: mediana(otros.map((x) => x.momentos![k].mMin))!, hsrMin: mediana(otros.map((x) => x.momentos![k].hsrMin))!, n: otros.length } : null;
    const corto = suyo.min < MIN_FIRME || (me?.reloj ?? 99) < MIN_FIRME;
    const conBase = (r: number | undefined) => r != null && r >= HSR_MIN_REF;
    const hsrTenue = suyo.min < 20 && (suyo.hsrMin < 8 || (me?.hsrMin ?? 99) < 8 || (linea?.hsrMin ?? 99) < 8);
    filas.push({
      k,
      t,
      suyo,
      media: me,
      linea,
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
| duración (espacio grande, carrera rápida, bloques largos), MD-2 velocidad
| (sprints con pausa completa). Lo que se mide en la tarea es lo mismo que el
| GPS del partido: así se ve en la sesión si se ha cumplido.
*/
const TAREA_MOMENTO: Partial<Record<ClaveMomento, { md: string; tarea: string }>> = {
  total: { md: "MD-3", tarea: "juego de posición en espacio grande (bloques de 4′)" },
  conBalon: { md: "MD-3", tarea: "ataque con rupturas y apoyos en campo grande (bloques de 4′)" },
  sinBalon: { md: "MD-3", tarea: "repliegue y basculación en campo grande (bloques de 4′)" },
  ataqueOrg: { md: "MD-3", tarea: "ataque organizado con desmarques de ruptura (bloques de 4′)" },
  defensaOrg: { md: "MD-3", tarea: "defensa organizada: repliegue y basculación (bloques de 4′)" },
  transOf: { md: "MD-4", tarea: "transición tras robo en espacio reducido: apoyo o ruptura en los 5 s siguientes" },
  transDef: { md: "MD-4", tarea: "transición tras pérdida en espacio reducido: presión o repliegue en los 5 s siguientes" },
};

export type Conclusion = { clave: string; t: string; dato: string; base: string; md: string; tarea: string; objetivo: string; tendencia: boolean; bueno: boolean };

const f0 = (n: number) => Math.round(n).toLocaleString("es-ES");
const f1 = (n: number) => n.toLocaleString("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const sg = (d: number) => `${d > 0 ? "+" : d < 0 ? "−" : "±"}${f0(Math.abs(d))} %`;

/**
 * Las tres conclusiones del equipo, de la más seria a la menos, cada una con
 * su cifra, su base y su tarea medible. Sólo las que tienen dato.
 */
export function conclusionesEquipo(args: {
  filas: FilaEquipo[];
  etiquetaMedia: string;
  nMedia: number;
  acc: AccEquipo | null;
  accMedia: { media: AccEquipo; n: number } | null;
  sost: ReturnType<typeof sostuvieron>;
  tramos: Tramo5[];
}): Conclusion[] {
  const { filas, etiquetaMedia, nMedia, acc, accMedia, sost, tramos } = args;
  const tendBase = nMedia > 0 && nMedia < MIN_JORNADAS;
  const cand: (Conclusion & { peso: number })[] = [];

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
    /* Sin balón, los repliegues cuentan lo mismo con otra cifra: van juntos. */
    const rep = (peor.f.k === "sinBalon" || peor.f.k === "defensaOrg") && acc && accMedia && accMedia.media.P > 0 ? ((acc.P / acc.min) / (accMedia.media.P / accMedia.media.min) - 1) * 100 : null;
    cand.push({
      clave: `mom-${peor.f.k}`,
      t: peor.f.t,
      dato: `${peor.que === "m" ? "Metros" : "Carrera rápida (HSR)"} ${sg(peor.d)}: ${peor.que === "m" ? f0(hoy) : f1(hoy)} m/min frente a ${peor.que === "m" ? f0(ref) : f1(ref)} de la media${rep != null && rep <= -8 ? `; repliegues, ${acc!.P} frente a ${f0(accMedia!.media.P)} (${sg(rep)} por minuto jugado)` : ""}`,
      base: `${f0(peor.f.este.reloj ?? 0)}′ de ${peor.f.t.toLowerCase()} hoy · media de ${etiquetaMedia}`,
      md: tm.md,
      tarea: tm.tarea,
      objetivo: peor.que === "m" ? `≥ ${f0(ref)} m/min por jugador en cada bloque` : `≥ ${f0(ref * 4)} m a más de 19,8 km/h por jugador en cada bloque de 4′`,
      tendencia: tendBase,
      bueno: false,
      peso: -peor.d,
    });
  }

  /* 2. La presión tras pérdida: % de pérdidas con 2 o más encima en 5 s y robos en 8 s. */
  if (acc && acc.perd >= 10) {
    const pct = (acc.dos / acc.perd) * 100;
    const pm = accMedia && accMedia.media.perd ? (accMedia.media.dos / accMedia.media.perd) * 100 : null;
    const d = pm != null ? pct - pm : null;
    const objetivo = Math.max(Math.ceil(((pm ?? pct) + 5) / 5) * 5, 35);
    cand.push({
      clave: "presion",
      t: "Tras perder: quién se echa encima",
      dato: `${acc.dos} de ${acc.perd} pérdidas con 2 o más encima en 5 s (${f0(pct)} %)${pm != null ? `, ${d! >= 0 ? "+" : "−"}${f0(Math.abs(d!))} puntos frente a la media (${f0(pm)} %)` : ""}; en ${acc.robo8} robamos en 8 s`,
      base: `${acc.perd} pérdidas en juego${pm != null ? ` · media de ${etiquetaMedia}` : ""}`,
      md: "MD-4",
      tarea: "juego reducido con transición tras pérdida: el más cercano presiona y el segundo cierra",
      objetivo: d != null && d >= 5 ? `mantener ≥ ${Math.floor(pct / 5) * 5} % de pérdidas con 2 encima en 5 s y robar en 8 s 1 de cada 4` : `≥ ${objetivo} % de pérdidas con 2 encima en 5 s y robar en 8 s 1 de cada 4`,
      tendencia: tendBase || pm == null,
      bueno: d != null && d >= 5,
      peso: d != null ? Math.max(0, -d) + 6 : 8,
    });
  }

  /* 3. El tramo final: cuántos bajan un 10 % o más en sus últimos 15′. */
  const caen = sost.filter((s) => s.d <= -10);
  if (sost.length >= 4) {
    const peorS = sost[sost.length - 1];
    cand.push({
      clave: "final",
      t: "El tramo final",
      dato: caen.length
        ? `${caen.length} de ${sost.length} bajaron un 10 % o más en sus últimos 15′; el que más, ${peorS.nombre.split(" ").slice(-1)[0]} (${sg(peorS.d)}: ${f0(peorS.inicio)} → ${f0(peorS.final)} m/min)`
        : `Nadie bajó un 10 % en sus últimos 15′ (${sost.length} con 30′ o más)`,
      base: "sus primeros 15′ en el campo frente a sus últimos 15′",
      md: "MD-3",
      tarea: "bloques largos al final de la sesión (3 × 6′) con la misma exigencia que el primero",
      objetivo: "último bloque ≥ 90 % de los metros por minuto del primero",
      tendencia: false,
      bueno: !caen.length,
      peso: caen.length ? 4 + caen.length * 2 : 1,
    });
  }

  /* 4. Rupturas: cuántas y cuántas buscadas con pase, frente a la media. */
  if (acc && accMedia && accMedia.media.R > 0) {
    const r90 = acc.R / acc.min;
    const rm = accMedia.media.R / accMedia.media.min;
    const d = ((r90 - rm) / rm) * 100;
    cand.push({
      clave: "rupturas",
      t: "Rupturas",
      dato: `${acc.R} rupturas (${acc.Rok} buscadas con pase) frente a ${f1(accMedia.media.R)} de media: ${sg(d)} por minuto jugado`,
      base: `${f0(acc.min)}′ de jugador hoy · media de ${etiquetaMedia}`,
      md: "MD-3",
      tarea: "ataque en campo grande con 2 rupturas obligadas por posesión (una a la espalda del lateral)",
      objetivo: `≥ ${Math.max(acc.R, Math.round(accMedia.media.R)) + 2} rupturas por partido con la mitad buscadas con pase`,
      tendencia: tendBase || accMedia.n < MIN_JORNADAS,
      bueno: d >= 5,
      peso: d < 0 ? -d / 2 : 0.5,
    });
  }

  /* 5. El tramo más flojo del ritmo (de los de 5′, con la posesión de Opta). */
  const conInt = tramos.filter((t) => t.mMin != null && t.minutos >= 4);
  if (conInt.length >= 8) {
    const media = conInt.reduce((a, t) => a + t.mMin!, 0) / conInt.length;
    const flojo = [...conInt].sort((a, b) => a.mMin! - b.mMin!)[0];
    const d = ((flojo.mMin! - media) / media) * 100;
    cand.push({
      clave: "tramo",
      t: `El tramo ${flojo.t}`,
      dato: `${f0(flojo.mMin!)} m/min (${sg(d)} sobre la media del partido)${flojo.pos != null ? ` con el ${f0(flojo.pos * 100)} % de posesión (Opta)` : ""}`,
      base: "metros por minuto de los que estaban en el campo, tramos de 5′",
      md: "MD-3",
      tarea: "posesión con transición a campo grande cuando se pierde el balón (bloques de 5′)",
      objetivo: `ningún bloque de 5′ por debajo de ${f0(media * 0.92)} m/min`,
      tendencia: false,
      bueno: false,
      peso: -d / 3,
    });
  }

  return cand.sort((a, b) => b.peso - a.peso).slice(0, 3).map((c) => {
    const { peso, ...r } = c;
    void peso;
    return r;
  });
}

/* ----------------------- el jugador: frase y tarea ----------------------- */

const dicho = (d: number) => (Math.abs(d) < 3 ? "lo mismo que" : `un ${f0(Math.abs(d))} % ${d > 0 ? "más" : "menos"} que`);

/**
 * La frase en su idioma (la de las diapositivas para jugadores): lo que corrió
 * frente a su media (o a los de su línea si no hay media) y lo que más se
 * separa, con su base. Sólo con momentos de 10′ o más.
 */
export function fraseJugador(j: JugadorCondicional, filas: FilaJugador[], jornadasMedia: number, etiquetaMedia: string, lineaEs: string) {
  const total = filas.find((f) => f.k === "total");
  if (!total) return null;
  const conMedia = total.media != null;
  const ref = conMedia ? total.media!.mMin : total.linea?.mMin;
  const refTxt = conMedia ? "tu media" : `la de ${lineaEs}`;
  const d0 = conMedia ? total.dM : total.dMl;
  if (ref == null || d0 == null) return { texto: `Corriste ${f0(total.suyo.mMin)} metros por minuto (${f1(j.momentos!.total.m / 1000)} km en ${f0(total.suyo.min)}′).`, tendencia: false, base: "" };
  const partes = [`Corriste ${dicho(d0)} ${refTxt} (${f0(total.suyo.mMin)} m/min frente a ${f0(ref)})`];
  /* Lo segundo: lo que más se separa entre la carrera rápida y los momentos con 10′ o más. */
  const opciones: { d: number; txt: (d: number) => string }[] = [];
  const dh = conMedia ? total.dH : total.dHl;
  if (dh != null && (conMedia ? total.media!.hsrMin : total.linea!.hsrMin) >= 2) opciones.push({ d: dh, txt: (d) => `${dicho(d).replace(/ que$/, "")} de carrera rápida (más de 20 km/h)` });
  for (const f of filas) {
    if (f.k === "total" || f.corto) continue;
    const d = conMedia ? f.dM : f.dMl;
    if (d == null) continue;
    const jug = MOMENTOS_POST.find((m) => m.k === f.k)!.jug;
    opciones.push({ d, txt: (dd) => `${jug}, ${dicho(dd).replace(/ que$/, "")}` });
  }
  const otro = opciones.filter((o) => Math.abs(o.d) >= 8).sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0];
  if (otro) {
    const mismo = Math.abs(d0) >= 3 && Math.sign(d0) === Math.sign(otro.d);
    partes.push(`${mismo ? " y" : ", pero"} ${otro.txt(otro.d)}`);
  }
  const tendencia = conMedia && jornadasMedia < MIN_JORNADAS;
  return { texto: `${partes.join("")}.`, tendencia, base: conMedia ? `tu media: ${etiquetaMedia}` : `la mediana de ${lineaEs} hoy` };
}

/**
 * Su tarea medible: la mayor caída firme (10′ o más) frente a su media (o a su
 * línea), de −10 % o más; si no la hay, la presión tras pérdida si quedó por
 * debajo del equipo; si tampoco, el tramo final; si no, mantener lo mejor.
 */
export function tareaJugador(
  p: PartidoCondicional,
  j: JugadorCondicional,
  filas: FilaJugador[],
  acc: ReturnType<typeof accionesJugador>,
  caida: ReturnType<typeof caidaJugador>,
  jornadasMedia: number,
): { md: string; tarea: string; objetivo: string; porque: string; tendencia: boolean } | null {
  if (j.puesto === "Goalkeeper" || !j.fiable) return null;
  let peor: { f: FilaJugador; que: "m" | "hsr"; d: number; ref: number; contra: string } | null = null;
  for (const f of filas) {
    if (f.corto || !TAREA_MOMENTO[f.k]) continue;
    for (const [que, d, ref, contra] of [
      ["m", f.dM, f.media?.mMin, "tu media"],
      ["hsr", f.dH, f.media?.hsrMin, "tu media"],
      ["m", f.media ? null : f.dMl, f.linea?.mMin, "tu línea"],
      ["hsr", f.media ? null : f.dHl, f.linea?.hsrMin, "tu línea"],
    ] as const) {
      if (d == null || ref == null || d > -10) continue;
      /* Un % sobre muy poca carrera rápida no es un hecho (como en Comparar). */
      if (que === "hsr" && (ref < HSR_MIN_REF || f.hsrTenue)) continue;
      const pref = (x: FilaJugador) => (x.k === "total" ? 1 : 0);
      if (!peor || pref(f) < pref(peor.f) || (pref(f) === pref(peor.f) && d < peor.d)) peor = { f, que, d, ref, contra };
    }
  }
  const tendencia = jornadasMedia > 0 && jornadasMedia < MIN_JORNADAS;
  if (peor) {
    const tm = TAREA_MOMENTO[peor.f.k]!;
    const hoy = peor.que === "m" ? peor.f.suyo.mMin : peor.f.suyo.hsrMin;
    return {
      md: tm.md,
      tarea: tm.tarea,
      objetivo: peor.que === "m" ? `≥ ${f0(peor.ref)} m/min en cada bloque` : `≥ ${f0(peor.ref * 4)} m a más de 20 km/h en cada bloque de 4′`,
      porque: `${peor.f.t}: ${peor.que === "m" ? "metros" : "carrera rápida"} ${sg(peor.d)} (${peor.que === "m" ? f0(hoy) : f1(hoy)} frente a ${peor.que === "m" ? f0(peor.ref) : f1(peor.ref)} m/min de ${peor.contra}, en ${f0(peor.f.suyo.min)}′)`,
      tendencia: peor.contra === "tu media" && tendencia,
    };
  }
  const idx = p.jugadores.indexOf(j);
  const tp = acc?.tp;
  if (tp && tp.cerca >= 8) {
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
        md: "MD-4",
        tarea: "juego reducido con transición tras pérdida: el más cercano presiona en 5 s",
        objetivo: `presionar ≥ ${Math.ceil(eq * 10)} de cada 10 pérdidas que te pillen a 25 m o menos`,
        porque: `Tras perder presionaste ${tp.presiona} de ${tp.cerca} pérdidas cerca (${f0(suya * 100)} %); el resto del equipo, el ${f0(eq * 100)} %`,
        tendencia: false,
      };
    }
  }
  if (caida) {
    const d = ((caida.final - caida.inicio) / caida.inicio) * 100;
    if (d <= -10)
      return {
        md: "MD-3",
        tarea: "bloques largos al final de la sesión (3 × 6′) con la misma exigencia que el primero",
        objetivo: "último bloque ≥ 90 % de los metros por minuto del primero",
        porque: `Tus últimos 15′, ${f0(caida.final)} m/min frente a ${f0(caida.inicio)} de los primeros (${sg(d)})`,
        tendencia: false,
      };
  }
  const total = filas.find((f) => f.k === "total");
  if (!total) return null;
  return {
    md: "MD-3",
    tarea: "mantener el volumen: la misma tarea de campo grande del equipo",
    objetivo: `≥ ${f0(total.suyo.mMin)} m/min y ≥ ${f0(total.suyo.hsrMin * 4)} m a más de 20 km/h por bloque de 4′`,
    porque: "Ninguna caída de un 10 % o más frente a tu media o a tu línea en momentos de 10′ o más",
    tendencia,
  };
}

/* ----------------------------- el titular ----------------------------- */

/**
 * El titular del equipo: el ritmo frente a la media (o a la única jornada que
 * hay), dónde se separa más (un momento de 10′ o más) y, con Opta, el tramo
 * largo en que el balón fue del rival (3 tramos de 5′ o más con un 40 % o
 * menos de posesión nuestra).
 */
export function titularEquipo(args: { p: PartidoCondicional; filas: FilaEquipo[]; tramos: Tramo5[]; etiquetaMedia: string; nMedia: number }) {
  const { p, filas, tramos, etiquetaMedia, nMedia } = args;
  const total = filas.find((f) => f.k === "total");
  const partes: string[] = [];
  const marcador = p.goles.nuestros != null && p.goles.suyos != null ? `${p.goles.nuestros}-${p.goles.suyos}` : "";
  const contra = nMedia === 1 ? `que en la ${etiquetaMedia}` : `que nuestra media (${etiquetaMedia})`;
  if (total?.dM != null) {
    const d = total.dM;
    partes.push(Math.abs(d) < 3 ? `${marcador ? `${marcador} con` : "Con"} el ritmo de siempre (${f0(total.este.mMin)} m/min, como ${nMedia === 1 ? `la ${etiquetaMedia}` : "la media"})` : `${marcador ? `${marcador} con` : "Con"} un ${f0(Math.abs(d))} % ${d > 0 ? "más" : "menos"} de metros por minuto ${contra}`);
    /* Dónde se separa más, en el sentido del total. */
    const signo = Math.abs(d) < 3 ? 0 : Math.sign(d);
    let mejor: { t: string; d: number; que: string } | null = null;
    for (const f of filas) {
      if (f.k === "total" || f.corto || f.k === "transOf" || f.k === "transDef") continue;
      for (const [que, x, umbral] of [
        ["de carrera rápida", f.dH, 15],
        ["de metros", f.dM, 8],
      ] as const) {
        if (x == null || Math.abs(x) < umbral || (signo && Math.sign(x) !== signo)) continue;
        if (!mejor || Math.abs(x) > Math.abs(mejor.d)) mejor = { t: MOMENTOS_POST.find((m) => m.k === f.k)!.jug, d: x, que };
      }
    }
    if (mejor) partes[0] += `, sobre todo ${mejor.t} (${sg(mejor.d)} ${mejor.que})`;
  }
  /* El tramo largo con el balón del rival. */
  const conPos = tramos.filter((t) => t.pos != null);
  let tramo: { i: number; n: number; media: number } | null = null;
  for (let i = 0; i < conPos.length; i++) {
    for (let n = 3; i + n <= conPos.length; n++) {
      const v = conPos.slice(i, i + n);
      if (v.some((t) => t.parte !== v[0].parte)) break;
      const m = v.reduce((a, t) => a + t.pos!, 0) / n;
      /* Que empiece y acabe con el balón suyo: un 50-60′ nuestro no cuenta como «desde el 50′». */
      if (m <= 0.4 && v[0].pos! <= 0.45 && v[n - 1].pos! <= 0.45 && (!tramo || n > tramo.n)) tramo = { i, n, media: m };
    }
  }
  if (tramo) {
    const a = conPos[tramo.i];
    const b = conPos[tramo.i + tramo.n - 1];
    const alFinal = b === conPos.filter((t) => t.parte === b.parte).slice(-1)[0];
    partes.push(`${alFinal ? `desde el ${a.k * 5}′` : `del ${a.k * 5}′ al ${b.k * 5 + 5}′`} el ${p.rival} tuvo el ${f0((1 - tramo.media) * 100)} % del balón`);
  }
  if (!partes.length) return null;
  const texto = partes.length > 1 ? `${partes[0]}; ${partes[1]}.` : `${partes[0]}.`;
  return { texto: texto.charAt(0).toUpperCase() + texto.slice(1), tendencia: nMedia > 0 && nMedia < MIN_JORNADAS };
}
