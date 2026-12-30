/**
 * LO QUE SE SALE DE LO NORMAL (30/12/2026) — las alertas del banquillo.
 *
 * El analista: «en sala de video el modo banquillo no me gusta; creo que debe
 * estar más bien para alertar de lo que se sale de lo normal en sala de video
 * convencional o en el promedio nuestro o del rival, ya sea colectivo o
 * individual, de lo que sabemos antes del partido».
 *
 * Cada alerta compara una cifra de hoy (hasta el minuto que se ve) con lo que
 * se sabía antes del partido:
 * - EQUIPO: la media por partido de sus últimos partidos (los mismos 5 que
 *   usan Duelos, Tendencia y Líneas, `usePrevios`) y lo que suele CONCEDER el
 *   otro en los suyos. Las cuentas son las de la sala (remates, xG, toques y
 *   pases al área, pases, pérdidas, robos y su altura, duelos, PPDA, líneas).
 * - JUGADOR: su ritmo por 90′ en esos mismos partidos (con 20′ o más en cada
 *   uno), frente a lo que lleva hoy en sus minutos.
 * - SALA: los avisos de la propia sala (`alertas` de lib/sala/modelo) que no
 *   son comparación con la media (quién manda, merece más, portero…).
 *
 * La fuerza es una z: (hoy − esperado) / desviación esperada. Para las
 * cuentas, la desviación junta el azar de contar (Poisson, `disp`) y lo que
 * varía de un partido a otro (lo que sobra de la desviación de sus partidos
 * sobre Poisson), las dos llevadas al minuto. Para los porcentajes, binomial
 * más lo que varía de un partido a otro. Para las medidas (metros, PPDA), la
 * desviación de sus partidos con un suelo. Además de la z, cada métrica pide
 * una diferencia mínima en su unidad y unas veces la media: así no salta por
 * ruido con poca muestra (umbrales en `UMBRAL`).
 *
 * Desde cuándo: la alerta se recalcula cada 5′ hacia atrás; «desde» es el
 * primer corte desde el que se ha mantenido (mismo sentido, z ≥ 1,5).
 *
 * Coordenadas de Opta: x, y de 0 a 100 hacia la portería del que hace la
 * acción. Cuentas puras, sin React.
 */

import type { ResumenPartido } from "@/lib/sala/historial";
import { cifras as cifrasLineas, lineasHasta, sueleLineas, type CifrasLineas, type Modo } from "@/lib/sala/lineas";
import { enArea, minutosJugados, nombreEquipoCorto, relojEn, rotuloJugador, type Alerta, type Ev, type Lado, type Partido } from "@/lib/sala/modelo";
import { esRobo } from "@/lib/sala/robos";

/* ------------------------------------------------------------------ */
/*  LO QUE SE CUENTA                                                   */
/* ------------------------------------------------------------------ */

/** Lo de un equipo en un tramo (desde el inicio hasta un minuto). */
export type CuentaEquipo = {
  /** Minutos de juego que abarca (tiempo continuo de la sala). */
  min: number;
  tiros: number;
  xg: number;
  toquesArea: number;
  entradasArea: number;
  pases: number;
  pasesOk: number;
  perdidas: number;
  perdidasPropio: number;
  robos: number;
  robosAltos: number;
  /** Suma de la x de sus robos (para la altura media). */
  robosX: number;
  duelos: number;
  duelosGan: number;
  centros: number;
  corners: number;
  /** Para el PPDA: pases del rival en su campo y acciones defensivas en x ≥ 40. */
  pasesRivalSuCampo: number;
  defensivas: number;
};

/** Lo de un jugador (por su id de Opta, que se mantiene entre partidos). */
export type CuentaJugador = {
  id: string;
  nombre: string;
  min: number;
  pases: number;
  pasesOk: number;
  duelos: number;
  duelosGan: number;
  perdidas: number;
  robos: number;
  xg: number;
  tiros: number;
  toquesArea: number;
  regatesOk: number;
  entradasArea: number;
};

/** Lo que se guarda de cada lado de un partido previo (en el resumen del aparato, ~2 KB). */
export type PerfilLado = { e: CuentaEquipo; j: CuentaJugador[] };

const TIROS = new Set(["Goal", "AttemptSaved", "Miss", "Post"]);
const DEFENSIVAS = new Set(["Tackle", "Interception", "Challenge", "AttemptedTackle"]);
const esPerdida = (e: Ev) => (e.tipo === "Pass" && !e.saque && !e.ok) || e.tipo === "Dispossessed";
/** Duelo ganado / perdido, como los cuenta Opta: aéreo (sale bien o no), regate, entrada (siempre ganada) y «Challenge» (le regatean: perdido). */
const dueloDe = (e: Ev): "gana" | "pierde" | null => {
  if (e.tipo === "Aerial" || e.tipo === "TakeOn") return e.ok ? "gana" : "pierde";
  if (e.tipo === "Tackle") return "gana";
  if (e.tipo === "Challenge") return "pierde";
  return null;
};

const ceroEquipo = (): CuentaEquipo => ({ min: 0, tiros: 0, xg: 0, toquesArea: 0, entradasArea: 0, pases: 0, pasesOk: 0, perdidas: 0, perdidasPropio: 0, robos: 0, robosAltos: 0, robosX: 0, duelos: 0, duelosGan: 0, centros: 0, corners: 0, pasesRivalSuCampo: 0, defensivas: 0 });
const ceroJugador = (id: string, nombre: string): CuentaJugador => ({ id, nombre, min: 0, pases: 0, pasesOk: 0, duelos: 0, duelosGan: 0, perdidas: 0, robos: 0, xg: 0, tiros: 0, toquesArea: 0, regatesOk: 0, entradasArea: 0 });

/** Lo de los dos equipos y de cada jugador hasta `hasta` (minutos de cada jugador con `final`, los de Opta). */
export function cuentas(p: Partido, hasta: number, final = false): Record<Lado, PerfilLado> {
  const t = Math.min(hasta, p.ultimo);
  const eq: Record<Lado, CuentaEquipo> = { L: ceroEquipo(), V: ceroEquipo() };
  const jug = new Map<string, CuentaJugador>();
  const de = (id: string) => {
    const j = p.jugadores.get(id);
    if (!j) return null;
    let c = jug.get(id);
    if (!c) jug.set(id, (c = ceroJugador(id, j.nombre)));
    return c;
  };
  for (const e of p.eventos) {
    if (e.min > t) break;
    const yo = eq[e.lado];
    const el = eq[e.lado === "L" ? "V" : "L"];
    const j = e.jugador ? de(e.jugador) : null;
    if (TIROS.has(e.tipo)) {
      yo.tiros++;
      yo.xg += e.xgSuma;
      if (j) {
        j.tiros++;
        j.xg += e.xG ?? 0;
      }
    }
    if (e.tipo === "Pass" && !e.saque) {
      yo.pases++;
      if (e.ok) yo.pasesOk++;
      if (e.x < 60) el.pasesRivalSuCampo++;
      const alArea = e.ok && !enArea(e.x, e.y) && e.fx != null && e.fy != null && enArea(e.fx, e.fy);
      if (alArea) yo.entradasArea++;
      if (e.x >= 66 && (e.y < 21 || e.y > 79) && e.fx != null && e.fy != null && enArea(e.fx, e.fy)) yo.centros++;
      if (j) {
        j.pases++;
        if (e.ok) j.pasesOk++;
        if (alArea) j.entradasArea++;
      }
    }
    if (esPerdida(e)) {
      yo.perdidas++;
      if (e.x < 33.3) yo.perdidasPropio++;
      if (j) j.perdidas++;
    }
    if (e.tipo === "Corner" && e.x >= 50) yo.corners++;
    if (enArea(e.x, e.y) && e.tipo !== "Corner") {
      yo.toquesArea++;
      if (j) j.toquesArea++;
    }
    if (esRobo(e)) {
      yo.robos++;
      yo.robosX += e.x;
      if (e.x >= 50) yo.robosAltos++;
      if (j) j.robos++;
    }
    if (DEFENSIVAS.has(e.tipo) && e.x >= 40) yo.defensivas++;
    const d = dueloDe(e);
    if (d) {
      yo.duelos++;
      if (d === "gana") yo.duelosGan++;
      if (j) {
        j.duelos++;
        if (d === "gana") j.duelosGan++;
      }
    }
    if (e.tipo === "TakeOn" && e.ok && j) j.regatesOk++;
  }
  eq.L.min = eq.V.min = Math.max(1, t);
  const out: Record<Lado, PerfilLado> = { L: { e: eq.L, j: [] }, V: { e: eq.V, j: [] } };
  for (const j of p.jugadores.values()) {
    const min = minutosJugados(p, j, t, final);
    if (min <= 0) continue;
    const c = jug.get(j.id) ?? ceroJugador(j.id, j.nombre);
    c.min = min;
    c.xg = Math.round(c.xg * 100) / 100;
    out[j.lado].j.push(c);
  }
  out.L.e.xg = Math.round(out.L.e.xg * 100) / 100;
  out.V.e.xg = Math.round(out.V.e.xg * 100) / 100;
  return out;
}

/** El perfil de un partido acabado, para guardarlo en su resumen. */
export const perfilPartido = (p: Partido) => cuentas(p, p.ultimo, true);

/* ------------------------------------------------------------------ */
/*  LAS MÉTRICAS Y SUS UMBRALES                                        */
/* ------------------------------------------------------------------ */

type Num = (c: CuentaEquipo) => number;
type NumJ = (c: CuentaJugador) => number;
/** `bueno`: +1 si más es bueno para quien lo hace, −1 si es malo, 0 neutro. `bloque`: dónde se ve en la sala. */
type Cuenta = { k: string; nombre: string; v: Num; bueno: 1 | -1 | 0; minAbs: number; disp: number; dec: number; bloque: string };
type Prop = { k: string; nombre: string; ok: Num; n: Num; bueno: 1 | -1 | 0; minN: number; minDif: number; bloque: string };

/** Lo que tiene que separarse para alertar (además de la z). */
export const UMBRAL = {
  /** z a partir de la que se alerta (equipo / jugador) y la que mantiene el «desde». */
  z: 2,
  zJugador: 2.2,
  zDesde: 1.5,
  /** Veces la media (o 1/veces por debajo) para las cuentas. */
  veces: 1.35,
  vecesJugador: 1.5,
  /** Minutos: de partido para el equipo, jugados para el jugador. */
  minEquipo: 15,
  minJugador: 20,
  /** Previos: partidos del equipo; del jugador, partidos con 20′ y minutos en total. */
  previosEquipo: 3,
  previosJugador: 2,
  minutosPrevios: 150,
  /** Metros que tiene que separarse una línea (lib/sala/lineas UMBRAL_M). */
  metros: 5,
};

const CUENTAS: Cuenta[] = [
  { k: "tiros", nombre: "remates", v: (c) => c.tiros, bueno: 1, minAbs: 3, disp: 1, dec: 0, bloque: "sala-campo" },
  { k: "xg", nombre: "xG", v: (c) => c.xg, bueno: 1, minAbs: 0.6, disp: 0.3, dec: 2, bloque: "sala-campo" },
  { k: "toquesArea", nombre: "toques en el área rival", v: (c) => c.toquesArea, bueno: 1, minAbs: 6, disp: 1.3, dec: 0, bloque: "sala-campo" },
  { k: "entradasArea", nombre: "pases al área", v: (c) => c.entradasArea, bueno: 1, minAbs: 4, disp: 1, dec: 0, bloque: "sala-pases" },
  { k: "pases", nombre: "pases", v: (c) => c.pases, bueno: 0, minAbs: 50, disp: 1, dec: 0, bloque: "sala-pases" },
  { k: "perdidas", nombre: "pérdidas", v: (c) => c.perdidas, bueno: -1, minAbs: 10, disp: 1, dec: 0, bloque: "sala-pases" },
  { k: "perdidasPropio", nombre: "pérdidas en campo propio", v: (c) => c.perdidasPropio, bueno: -1, minAbs: 4, disp: 1, dec: 0, bloque: "sala-pases" },
  { k: "robos", nombre: "recuperaciones", v: (c) => c.robos, bueno: 1, minAbs: 7, disp: 1, dec: 0, bloque: "sala-robos" },
  { k: "robosAltos", nombre: "robos en campo rival", v: (c) => c.robosAltos, bueno: 1, minAbs: 4, disp: 1, dec: 0, bloque: "sala-robos" },
  { k: "centros", nombre: "centros al área", v: (c) => c.centros, bueno: 0, minAbs: 5, disp: 1, dec: 0, bloque: "sala-campo" },
  { k: "corners", nombre: "córners", v: (c) => c.corners, bueno: 1, minAbs: 3, disp: 1, dec: 0, bloque: "sala-abp" },
];
const PROPS: Prop[] = [
  { k: "pasePct", nombre: "acierto en el pase", ok: (c) => c.pasesOk, n: (c) => c.pases, bueno: 1, minN: 60, minDif: 0.06, bloque: "sala-pases" },
  { k: "dueloPct", nombre: "duelos ganados", ok: (c) => c.duelosGan, n: (c) => c.duelos, bueno: 1, minN: 20, minDif: 0.08, bloque: "sala-duelo" },
];

type CuentaJ = { k: string; nombre: string; v: NumJ; bueno: 1 | -1 | 0; minAbs: number; disp: number; dec: number };
const CUENTAS_J: CuentaJ[] = [
  { k: "pases", nombre: "pases", v: (c) => c.pases, bueno: 0, minAbs: 15, disp: 1.3, dec: 0 },
  { k: "duelosGan", nombre: "duelos ganados", v: (c) => c.duelosGan, bueno: 1, minAbs: 4, disp: 1.3, dec: 0 },
  { k: "perdidas", nombre: "pérdidas", v: (c) => c.perdidas, bueno: -1, minAbs: 5, disp: 1.3, dec: 0 },
  { k: "robos", nombre: "recuperaciones", v: (c) => c.robos, bueno: 1, minAbs: 4, disp: 1.3, dec: 0 },
  { k: "xg", nombre: "xG", v: (c) => c.xg, bueno: 1, minAbs: 0.5, disp: 0.35, dec: 2 },
  { k: "tiros", nombre: "remates", v: (c) => c.tiros, bueno: 1, minAbs: 3, disp: 1.3, dec: 0 },
  { k: "toquesArea", nombre: "toques en el área rival", v: (c) => c.toquesArea, bueno: 1, minAbs: 4, disp: 1.3, dec: 0 },
  { k: "regatesOk", nombre: "regates buenos", v: (c) => c.regatesOk, bueno: 1, minAbs: 3, disp: 1.3, dec: 0 },
  { k: "entradasArea", nombre: "pases al área", v: (c) => c.entradasArea, bueno: 1, minAbs: 3, disp: 1.3, dec: 0 },
];
const PROPS_J: { k: string; nombre: string; ok: NumJ; n: NumJ; bueno: 1 | -1 | 0; minN: number; minDif: number }[] = [
  { k: "pasePct", nombre: "acierto en el pase", ok: (c) => c.pasesOk, n: (c) => c.pases, bueno: 1, minN: 20, minDif: 0.12 },
];

/* ------------------------------------------------------------------ */
/*  LA ALERTA                                                          */
/* ------------------------------------------------------------------ */

export type Referencia = {
  /** «hace» = su media; «concede» = lo que suele conceder el otro; «sala» = aviso de la sala. */
  tipo: "hace" | "concede";
  /** El valor esperado a este minuto (o el % / los metros de su media). */
  valor: number;
  z: number;
  /** Partidos (y, en el jugador, minutos) de la referencia. */
  n: number;
  minutos?: number;
  /** De quién es la referencia («Huesca» en «Huesca suele conceder»). */
  de: string;
};

export type AlertaRara = {
  clave: string;
  lado: Lado;
  /** Nosotros o el rival (sin el Castilla en el partido, null: local / visitante). */
  nuestro: boolean | null;
  ambito: "equipo" | "jugador" | "sala";
  /** Equipo corto o rótulo del jugador. */
  quien: string;
  /** El nombre de Opta del jugador (para su ficha). */
  jugador?: string;
  /** La métrica («remates», «altura del bloque sin balón»…). */
  que: string;
  /** «mas» o «menos» que lo normal. */
  sentido: "mas" | "menos";
  tono: "favor" | "aviso" | "info";
  /** El titular corto («Muchos más robos en campo rival»). */
  titulo: string;
  /** Las cifras: «hoy 9 · lo suyo a esta altura 3,8 · Huesca suele conceder 4,1». */
  cifra: string;
  /** Hoy, en su unidad, y la referencia principal. */
  hoy: number;
  refs: Referencia[];
  /** La fuerza (z de la referencia principal, ajustada); manda el orden. */
  fuerza: number;
  /** Veces la media (cuentas) o diferencia (porcentajes, metros), ya en texto: «2,4×», «−9 pts», «+7 m». */
  desvio: string;
  /** Desde qué minuto se mantiene («35′»; «inicio» si desde el primer corte, el 15′), o vacío. */
  desde: string;
  /** El bloque de la sala donde se ve. */
  bloque: string;
  /** Muestra corta (el texto lo dice). */
  poca: boolean;
};

/**
 * Lo que cuenta la misma historia (remates, xG y toques en el área; pérdidas y pérdidas en campo propio; robos y
 * robos arriba; altura del bloque y de la presión): de cada familia, sólo la más fuerte por equipo o jugador.
 */
const FAMILIA: Record<string, string> = { tiros: "remate", xg: "remate", toquesArea: "remate", perdidas: "perdida", perdidasPropio: "perdida", robos: "robo", robosAltos: "robo", alturaRobo: "robo", "sin-altura": "bloque", "sin-presion": "bloque" };
const familiaDe = (a: AlertaRara) => {
  const k = a.clave.split("-").slice(a.ambito === "jugador" ? 3 : 2).join("-");
  return `${a.lado}|${a.ambito === "jugador" ? a.jugador : a.ambito}|${FAMILIA[k] ?? k}`;
};

const fmt = (v: number, d = 1) => v.toLocaleString("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d });
const num = (v: number, d: number) => (d === 0 ? (Math.abs(v) < 10 && Math.round(v) !== v ? fmt(v, 1) : String(Math.round(v))) : fmt(v, d));
const pct = (v: number) => `${Math.round(v * 100)} %`;
const media = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const varianza = (xs: number[]) => {
  if (xs.length < 2) return 0;
  const m = media(xs);
  return xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1);
};

/** Los partidos previos de `equipo` con perfil: su lado y el del rival. */
function previosDe(equipo: string, lista: ResumenPartido[]): { yo: PerfilLado; el: PerfilLado }[] {
  return lista.filter((r) => r.per && (r.L === equipo || r.V === equipo)).map((r) => (r.L === equipo ? { yo: r.per!.L, el: r.per!.V } : { yo: r.per!.V, el: r.per!.L }));
}

/**
 * La z de una cuenta: hoy frente a la media por minuto de sus partidos llevada a `t`.
 * Varianza = azar de contar (E × disp) + lo que varía entre partidos más allá de él, llevado al minuto (τ² f²).
 */
function zCuenta(hoy: number, t: number, previos: { v: number; min: number }[], disp: number) {
  const tasa = previos.reduce((a, b) => a + b.v, 0) / Math.max(1, previos.reduce((a, b) => a + b.min, 0));
  const total = previos.map((x) => (x.v / Math.max(1, x.min)) * 95);
  const lambda = tasa * 95;
  const tau2 = Math.max(0, varianza(total) - lambda * disp);
  const f = Math.min(1, t / 95);
  const esperado = tasa * t;
  const v = Math.max(esperado * disp, disp) + tau2 * f * f;
  return { esperado, z: (hoy - esperado) / Math.sqrt(v) };
}

/** La z de un porcentaje: binomial con lo de hoy más lo que varía entre sus partidos. */
function zProp(ok: number, n: number, previos: { ok: number; n: number }[]) {
  const N = previos.reduce((a, b) => a + b.n, 0);
  const ref = N ? previos.reduce((a, b) => a + b.ok, 0) / N : 0.5;
  const ps = previos.filter((x) => x.n > 0).map((x) => x.ok / x.n);
  const binom = media(previos.filter((x) => x.n > 0).map((x) => (ref * (1 - ref)) / x.n));
  const tau2 = Math.max(0, varianza(ps) - binom);
  const hoy = n ? ok / n : 0;
  const v = (ref * (1 - ref)) / Math.max(1, n) + tau2;
  return { hoy, ref, z: (hoy - ref) / Math.sqrt(Math.max(v, 1e-4)) };
}

/** Una medida (metros, PPDA): hoy frente a la media de sus partidos, con un suelo de desviación. */
function zMedida(hoy: number, previos: number[], suelo: number) {
  const ref = media(previos);
  const sd = Math.max(Math.sqrt(varianza(previos)), suelo);
  return { ref, z: (hoy - ref) / sd };
}

/** El tono desde nuestro lado: lo bueno para nosotros, verde; lo malo, naranja; sin Castilla o neutro, info. */
const tonoDe = (bueno: 1 | -1 | 0, sentido: "mas" | "menos", nuestro: boolean | null): AlertaRara["tono"] => {
  if (!bueno || nuestro == null) return "info";
  const buenoParaEl = (sentido === "mas") === (bueno > 0);
  return buenoParaEl === nuestro ? "favor" : "aviso";
};

/** Junta las dos referencias: manda la más fuerte; si la otra dice lo contrario (o nada), pierde fuerza. */
function fuerzaDe(refs: Referencia[]): number {
  if (!refs.length) return 0;
  const [a, b] = [...refs].sort((x, y) => Math.abs(y.z) - Math.abs(x.z));
  let f = Math.abs(a.z);
  if (b) {
    if (Math.sign(b.z) === Math.sign(a.z) && Math.abs(b.z) >= 1) f += 0.25 * Math.min(Math.abs(b.z), 3);
    else if (Math.sign(b.z) !== Math.sign(a.z) || Math.abs(b.z) < 0.5) f *= 0.7;
  }
  return f;
}

export type Contexto = {
  /** Los nombres de Opta de cada lado (los de los resúmenes). */
  equipos: Record<Lado, string>;
  /** Los resúmenes de los partidos previos de los dos (usePrevios). */
  previos: ResumenPartido[];
  /** Los avisos de la sala en este minuto (lib/sala/modelo `alertas`). */
  sala?: Alerta[];
  final?: boolean;
};

/** Cortes de 5′ desde el 15′ hasta t (para el «desde»). */
const cortes = (t: number) => {
  const xs: number[] = [];
  for (let c = 15; c < t - 2; c += 5) xs.push(c);
  xs.push(t);
  return xs;
};

/**
 * Las alertas del minuto t, de más a menos fuerte. Sin previos con perfil, sólo
 * las de la sala. Con el partido acabado (`final`), sobre el partido entero.
 */
export function fueraDeLoNormal(p: Partido, t: number, ctx: Contexto): AlertaRara[] {
  const out: AlertaRara[] = [];
  const final = !!ctx.final;
  const tt = Math.min(t, p.ultimo);
  const nombre = (l: Lado) => nombreEquipoCorto(l === "L" ? p.local.nombre : p.visitante.nombre);
  const esNuestro = (l: Lado): boolean | null => (p.nuestro ? l === p.nuestro : null);
  const otro = (l: Lado): Lado => (l === "L" ? "V" : "L");

  /* 1. Lo que ya avisa la sala (sin las comparaciones con su media de temporada, que aquí van con más cuidado). */
  for (const a of ctx.sala ?? []) {
    if (!a.lado || /^previa-/.test(a.clave) || (/^manda-/.test(a.clave) && /^0 remates/.test(a.texto))) continue;
    if (a.tono === "info" && p.nuestro) continue;
    out.push({
      clave: `sala-${a.clave}`,
      lado: a.lado,
      nuestro: esNuestro(a.lado),
      ambito: "sala",
      quien: nombre(a.lado),
      que: a.titulo,
      sentido: "mas",
      tono: a.tono,
      titulo: a.titulo,
      cifra: a.texto,
      hoy: 0,
      refs: [],
      /* Su fuerza (1-5) en la escala de la z: un aviso de la sala está por encima del umbral, sin pasar a lo más raro. */
      fuerza: Math.min(3.6, 2 + a.fuerza * 0.4) * (a.tendencia ? 0.8 : 1),
      desvio: "",
      desde: a.ventana && a.ventana !== "todo el partido" ? (a.ventana.split("-")[0] ?? "") : "",
      bloque: /^carril|^manda/.test(a.clave) ? "sala-campo" : /^ppda/.test(a.clave) ? "sala-duelo" : "sala-avisos",
      poca: !!a.tendencia,
    });
  }

  if (tt < UMBRAL.minEquipo || !ctx.previos.length) return out.sort((a, b) => b.fuerza - a.fuerza);

  const ahora = cuentas(p, tt, final);
  const puntos = final ? [tt] : cortes(tt);
  const enCortes = new Map<number, Record<Lado, PerfilLado>>(puntos.map((c) => [c, c === tt ? ahora : cuentas(p, c)]));
  const desdeDe = (zEn: (c: Record<Lado, PerfilLado>, corte: number) => number | null, signo: number) => {
    if (final) return "";
    let desde = tt;
    for (let i = puntos.length - 1; i >= 0; i--) {
      const z = zEn(enCortes.get(puntos[i])!, puntos[i]);
      if (z == null || Math.sign(z) !== signo || Math.abs(z) < UMBRAL.zDesde) break;
      desde = puntos[i];
    }
    /* Desde el primer corte (el 15′, cuando empieza a mirarse) es «desde el inicio». */
    return desde === puntos[0] && desde < tt - 2 ? "inicio" : desde < tt - 2 ? relojEn(p, desde) : "";
  };
  const alturaTexto = final ? "por partido" : "a esta altura";

  for (const l of ["L", "V"] as Lado[]) {
    const yoNom = ctx.equipos[l], elNom = ctx.equipos[otro(l)];
    const mios = previosDe(yoNom, ctx.previos);
    const suyos = previosDe(elNom, ctx.previos);
    const nuestro = esNuestro(l);
    const sujeto = nombre(l);
    const elCorto = nombre(otro(l));
    const hoyE = ahora[l].e;
    const minT = hoyE.min;

    /* 2. Cuentas del equipo. */
    if (mios.length >= UMBRAL.previosEquipo || suyos.length >= UMBRAL.previosEquipo) {
      for (const m of CUENTAS) {
        const hoy = m.v(hoyE);
        const refs: Referencia[] = [];
        const hace = mios.length >= UMBRAL.previosEquipo ? zCuenta(hoy, minT, mios.map((x) => ({ v: m.v(x.yo.e), min: x.yo.e.min })), m.disp) : null;
        const concede = suyos.length >= UMBRAL.previosEquipo ? zCuenta(hoy, minT, suyos.map((x) => ({ v: m.v(x.el.e), min: x.el.e.min })), m.disp) : null;
        if (hace) refs.push({ tipo: "hace", valor: hace.esperado, z: hace.z, n: mios.length, de: sujeto });
        if (concede) refs.push({ tipo: "concede", valor: concede.esperado, z: concede.z, n: suyos.length, de: elCorto });
        const princ = [...refs].sort((a, b) => Math.abs(b.z) - Math.abs(a.z))[0];
        if (!princ) continue;
        const sentido = princ.z > 0 ? "mas" : "menos";
        const dif = Math.abs(hoy - princ.valor);
        const veces = princ.valor > 0 ? hoy / princ.valor : hoy > 0 ? 9 : 1;
        const lejos = sentido === "mas" ? veces >= UMBRAL.veces : veces <= 1 / UMBRAL.veces;
        /* «Menos» sólo cuando lo esperado ya da para notarlo. */
        if (Math.abs(princ.z) < UMBRAL.z || dif < m.minAbs || !lejos || (sentido === "menos" && princ.valor < m.minAbs * 1.5)) continue;
        const desde = desdeDe((c, corte) => {
          const h = m.v(c[l].e);
          const r = princ.tipo === "hace" ? zCuenta(h, corte, mios.map((x) => ({ v: m.v(x.yo.e), min: x.yo.e.min })), m.disp) : zCuenta(h, corte, suyos.map((x) => ({ v: m.v(x.el.e), min: x.el.e.min })), m.disp);
          return r.z;
        }, Math.sign(princ.z));
        const cifra = [`hoy ${num(hoy, m.dec)}`, ...[princ, ...refs.filter((r) => r !== princ)].map((r) => (r.tipo === "hace" ? `lo suyo ${alturaTexto} ${num(r.valor, m.dec)}` : `${r.de} suele conceder ${num(r.valor, m.dec)}`))].join(" · ");
        out.push({
          clave: `eq-${l}-${m.k}`,
          lado: l,
          nuestro,
          ambito: "equipo",
          quien: sujeto,
          que: m.nombre,
          sentido,
          tono: tonoDe(m.bueno, sentido, nuestro),
          titulo: `${sentido === "mas" ? "Muchos más" : "Muchos menos"} ${m.nombre}`.replace(/Muchos (más|menos) (pérdidas|recuperaciones)/, "Muchas $1 $2").replace("Muchos más xG", "Mucho más xG").replace("Muchos menos xG", "Mucho menos xG"),
          cifra,
          hoy,
          refs,
          fuerza: fuerzaDe(refs),
          desvio: veces >= 9 ? "nunca tanto" : `${fmt(veces, 1)}×`,
          desde,
          bloque: m.bloque,
          poca: false,
        });
      }
      /* 3. Porcentajes del equipo (acierto en el pase, duelos) y la posesión. */
      for (const m of PROPS) {
        const n = m.n(hoyE);
        if (n < m.minN) continue;
        const refs: Referencia[] = [];
        let hoyP = 0;
        if (mios.length >= UMBRAL.previosEquipo) {
          const r = zProp(m.ok(hoyE), n, mios.map((x) => ({ ok: m.ok(x.yo.e), n: m.n(x.yo.e) })));
          hoyP = r.hoy;
          refs.push({ tipo: "hace", valor: r.ref, z: r.z, n: mios.length, de: sujeto });
        }
        if (suyos.length >= UMBRAL.previosEquipo) {
          const r = zProp(m.ok(hoyE), n, suyos.map((x) => ({ ok: m.ok(x.el.e), n: m.n(x.el.e) })));
          hoyP = r.hoy;
          refs.push({ tipo: "concede", valor: r.ref, z: r.z, n: suyos.length, de: elCorto });
        }
        const princ = [...refs].sort((a, b) => Math.abs(b.z) - Math.abs(a.z))[0];
        if (!princ || Math.abs(princ.z) < UMBRAL.z || Math.abs(hoyP - princ.valor) < m.minDif) continue;
        const sentido = princ.z > 0 ? "mas" : "menos";
        const d = Math.round((hoyP - princ.valor) * 100);
        out.push({
          clave: `eq-${l}-${m.k}`,
          lado: l,
          nuestro,
          ambito: "equipo",
          quien: sujeto,
          que: m.nombre,
          sentido,
          tono: tonoDe(m.bueno, sentido, nuestro),
          titulo: `${sentido === "mas" ? "Más" : "Menos"} ${m.nombre} de lo normal`,
          cifra: [`hoy ${pct(hoyP)} (${m.ok(hoyE)} de ${n})`, ...[princ, ...refs.filter((r) => r !== princ)].map((r) => (r.tipo === "hace" ? `lo suyo ${pct(r.valor)}` : `a ${r.de} le hacen ${pct(r.valor)}`))].join(" · "),
          hoy: hoyP,
          refs,
          fuerza: fuerzaDe(refs),
          desvio: `${d > 0 ? "+" : "−"}${Math.abs(d)} pts`,
          desde: desdeDe((c) => {
            const e = c[l].e;
            if (m.n(e) < m.minN * 0.6) return null;
            const lista = princ.tipo === "hace" ? mios.map((x) => ({ ok: m.ok(x.yo.e), n: m.n(x.yo.e) })) : suyos.map((x) => ({ ok: m.ok(x.el.e), n: m.n(x.el.e) }));
            return zProp(m.ok(e), m.n(e), lista).z;
          }, Math.sign(princ.z)),
          bloque: m.bloque,
          poca: n < m.minN * 1.5,
        });
      }
      /* La posesión (su parte de los pases en juego): contra la suya y contra la que suele dejar el otro. */
      {
        const pos = (a: CuentaEquipo, b: CuentaEquipo) => (a.pases + b.pases ? a.pases / (a.pases + b.pases) : 0.5);
        const hoyEl = ahora[otro(l)].e;
        const nPases = hoyE.pases + hoyEl.pases;
        const hoyP = pos(hoyE, hoyEl);
        const refs: Referencia[] = [];
        if (mios.length >= UMBRAL.previosEquipo) {
          const r = zMedida(hoyP, mios.map((x) => pos(x.yo.e, x.el.e)), 0.05);
          refs.push({ tipo: "hace", valor: r.ref, z: r.z, n: mios.length, de: sujeto });
        }
        if (suyos.length >= UMBRAL.previosEquipo) {
          const r = zMedida(hoyP, suyos.map((x) => pos(x.el.e, x.yo.e)), 0.05);
          refs.push({ tipo: "concede", valor: r.ref, z: r.z, n: suyos.length, de: elCorto });
        }
        const princ = [...refs].sort((a, b) => Math.abs(b.z) - Math.abs(a.z))[0];
        /* Sólo una vez por partido: la del que tiene más balón de lo normal (la del otro es la misma al revés). */
        if (princ && nPases >= 80 && princ.z > 0 && Math.abs(princ.z) >= UMBRAL.z && hoyP - princ.valor >= 0.08) {
          const d = Math.round((hoyP - princ.valor) * 100);
          out.push({
            clave: `eq-${l}-posesion`,
            lado: l,
            nuestro,
            ambito: "equipo",
            quien: sujeto,
            que: "posesión",
            sentido: "mas",
            tono: "info",
            titulo: "Mucha más posesión",
            cifra: [`hoy ${pct(hoyP)} de los pases`, ...[princ, ...refs.filter((r) => r !== princ)].map((r) => (r.tipo === "hace" ? `lo suyo ${pct(r.valor)}` : `${r.de} suele dejar ${pct(r.valor)}`))].join(" · "),
            hoy: hoyP,
            refs,
            fuerza: fuerzaDe(refs),
            desvio: `+${d} pts`,
            desde: "",
            bloque: "sala-pases",
            poca: false,
          });
        }
      }
    }

    /* 4. Medidas del equipo: altura de sus robos y presión (PPDA). */
    if (mios.length >= UMBRAL.previosEquipo) {
      if (hoyE.robos >= 8) {
        const prev = mios.filter((x) => x.yo.e.robos >= 8).map((x) => (x.yo.e.robosX / x.yo.e.robos) * 1.05);
        if (prev.length >= UMBRAL.previosEquipo) {
          const hoy = (hoyE.robosX / hoyE.robos) * 1.05;
          const r = zMedida(hoy, prev, 3);
          const d = Math.round(hoy) - Math.round(r.ref);
          if (Math.abs(r.z) >= UMBRAL.z && Math.abs(d) >= 6) {
            const sentido = d > 0 ? "mas" : "menos";
            out.push({ clave: `eq-${l}-alturaRobo`, lado: l, nuestro, ambito: "equipo", quien: sujeto, que: "altura de sus robos", sentido, tono: tonoDe(1, sentido, nuestro), titulo: `Roba ${sentido === "mas" ? "más arriba" : "más abajo"} de lo normal`, cifra: `hoy a ${Math.round(hoy)} m de su portería (${hoyE.robos} robos) · lo suyo ${Math.round(r.ref)} m`, hoy, refs: [{ tipo: "hace", valor: r.ref, z: r.z, n: prev.length, de: sujeto }], fuerza: Math.abs(r.z), desvio: `${d > 0 ? "+" : "−"}${Math.abs(d)} m`, desde: "", bloque: "sala-robos", poca: hoyE.robos < 14 });
          }
        }
      }
      if (hoyE.defensivas >= 8) {
        const prev = mios.filter((x) => x.yo.e.defensivas >= 8).map((x) => x.yo.e.pasesRivalSuCampo / x.yo.e.defensivas);
        if (prev.length >= UMBRAL.previosEquipo) {
          const hoy = hoyE.pasesRivalSuCampo / hoyE.defensivas;
          const r = zMedida(hoy, prev, Math.max(1.5, media(prev) * 0.2));
          const veces = hoy / Math.max(0.1, r.ref);
          if (Math.abs(r.z) >= UMBRAL.z && (veces >= 1.45 || veces <= 0.7)) {
            /* PPDA alto = presiona menos. */
            const sentido = veces < 1 ? "mas" : "menos";
            out.push({ clave: `eq-${l}-ppda`, lado: l, nuestro, ambito: "equipo", quien: sujeto, que: "presión (PPDA)", sentido, tono: tonoDe(1, sentido, nuestro), titulo: sentido === "mas" ? "Presiona mucho más arriba" : "Presiona mucho menos", cifra: `PPDA hoy ${fmt(hoy)} · lo suyo ${fmt(r.ref)} (pases que deja dar en su campo por acción defensiva; menos = más presión)`, hoy, refs: [{ tipo: "hace", valor: r.ref, z: r.z, n: prev.length, de: sujeto }], fuerza: Math.abs(r.z), desvio: `${fmt(veces, 1)}×`, desde: "", bloque: "sala-duelo", poca: hoyE.defensivas < 14 });
          }
        }
      }
      /* 5. Líneas y bloque (lib/sala/lineas): las medidas de la sala, contra lo que suele, desde 5 m. */
      if (tt >= 30) {
        const suele = sueleLineas(yoNom, ctx.previos);
        if (suele && suele.n >= UMBRAL.previosEquipo) {
          const prevLin = ctx.previos.filter((r) => r.lin && (r.L === yoNom || r.V === yoNom)).map((r) => (r.L === yoNom ? r.lin!.L : r.lin!.V));
          const medidas: { modo: Modo; k: keyof CifrasLineas; que: string; mas: string; menos: string }[] = [
            { modo: "sin", k: "altura", que: "altura del bloque sin balón", mas: "Defiende más arriba", menos: "Defiende más abajo" },
            { modo: "sin", k: "presion", que: "hasta dónde presiona", mas: "Presiona más arriba", menos: "Presiona más abajo" },
            { modo: "con", k: "def", que: "altura de los centrales con balón", mas: "Centrales más arriba", menos: "Centrales más abajo" },
            { modo: "con", k: "bloque", que: "largo del equipo con balón", mas: "Equipo más largo", menos: "Equipo más corto" },
          ];
          const hoyLin: Partial<Record<Modo, CifrasLineas>> = {};
          for (const md of medidas) {
            const h = (hoyLin[md.modo] ??= cifrasLineas(lineasHasta(p, l, tt, md.modo)));
            const hoy = h[md.k] as number | null;
            const ref = suele.c[md.modo][md.k] as number | null;
            if (hoy == null || ref == null || h.acciones < 40) continue;
            const prev = prevLin.map((r) => r[md.modo]?.[md.k]).filter((v): v is number => typeof v === "number");
            const r = zMedida(hoy, prev, 2.5);
            const d = Math.round(hoy) - Math.round(ref);
            if (Math.abs(d) < UMBRAL.metros || Math.abs(r.z) < UMBRAL.z * 0.75) continue;
            const sentido = d > 0 ? "mas" : "menos";
            out.push({ clave: `lin-${l}-${md.modo}-${String(md.k)}`, lado: l, nuestro, ambito: "equipo", quien: sujeto, que: md.que, sentido, tono: "info", titulo: sentido === "mas" ? md.mas : md.menos, cifra: `hoy ${Math.round(hoy)} m · lo suyo ${Math.round(ref)} m`, hoy, refs: [{ tipo: "hace", valor: ref, z: r.z, n: suele.n, de: sujeto }], fuerza: Math.abs(r.z), desvio: `${d > 0 ? "+" : "−"}${Math.abs(d)} m`, desde: "", bloque: "sala-lineas", poca: h.acciones < 60 });
          }
        }
      }
    }

    /* 6. Jugadores: su ritmo por 90′ en los previos frente a lo de hoy en sus minutos. */
    if (tt < UMBRAL.minJugador) continue;
    for (const j of ahora[l].j) {
      if (j.min < UMBRAL.minJugador) continue;
      const jug = p.jugadores.get(j.id);
      if (jug && /goal/i.test(jug.puesto)) continue;
      const suyosJ = mios.map((x) => x.yo.j.find((y) => y.id === j.id)).filter((y): y is CuentaJugador => !!y && y.min >= 20);
      const minutos = suyosJ.reduce((a, b) => a + b.min, 0);
      if (suyosJ.length < UMBRAL.previosJugador || minutos < UMBRAL.minutosPrevios) continue;
      const rotulo = rotuloJugador(p, j.id);
      const base: Pick<AlertaRara, "lado" | "nuestro" | "ambito" | "quien" | "jugador" | "bloque"> = { lado: l, nuestro, ambito: "jugador", quien: rotulo, jugador: j.nombre, bloque: "sala-jugadores" };
      const candidatas: AlertaRara[] = [];
      for (const m of CUENTAS_J) {
        const hoy = m.v(j);
        const r = zCuenta(hoy, j.min, suyosJ.map((y) => ({ v: m.v(y), min: y.min })), m.disp);
        const sentido = r.z > 0 ? "mas" : "menos";
        const veces = r.esperado > 0 ? hoy / r.esperado : hoy > 0 ? 9 : 1;
        const lejos = sentido === "mas" ? veces >= UMBRAL.vecesJugador : veces <= 1 / UMBRAL.vecesJugador;
        if (Math.abs(r.z) < UMBRAL.zJugador || Math.abs(hoy - r.esperado) < m.minAbs || !lejos || (sentido === "menos" && r.esperado < m.minAbs * 1.5)) continue;
        const desde = desdeDe((c) => {
          const cj = c[l].j.find((y) => y.id === j.id);
          if (!cj || cj.min < UMBRAL.minJugador * 0.75) return null;
          return zCuenta(m.v(cj), cj.min, suyosJ.map((y) => ({ v: m.v(y), min: y.min })), m.disp).z;
        }, Math.sign(r.z));
        const por90 = (m.v({ ...ceroJugador(j.id, j.nombre), ...sumaJ(suyosJ) }) / minutos) * 90;
        candidatas.push({
          ...base,
          clave: `jug-${l}-${j.id}-${m.k}`,
          que: m.nombre,
          sentido,
          tono: tonoDe(m.bueno, sentido, nuestro),
          titulo: `${sentido === "mas" ? "Muchos más" : "Muchos menos"} ${m.nombre}`.replace(/Muchos (más|menos) (pérdidas|recuperaciones)/, "Muchas $1 $2").replace(/Muchos (más|menos) xG/, "Mucho $1 xG"),
          cifra: `hoy ${num(hoy, m.dec)} en ${j.min}′ · lo suyo ${num(r.esperado, m.dec)} en esos minutos (${num(por90, m.dec === 0 ? 1 : 2)} por 90′, ${suyosJ.length} partidos)`,
          hoy,
          refs: [{ tipo: "hace", valor: r.esperado, z: r.z, n: suyosJ.length, minutos, de: rotulo }],
          fuerza: Math.abs(r.z),
          desvio: veces >= 9 ? "nunca tanto" : `${fmt(veces, 1)}×`,
          desde,
          poca: j.min < 35,
        });
      }
      for (const m of PROPS_J) {
        const n = m.n(j);
        if (n < m.minN) continue;
        const r = zProp(m.ok(j), n, suyosJ.map((y) => ({ ok: m.ok(y), n: m.n(y) })));
        if (Math.abs(r.z) < UMBRAL.zJugador || Math.abs(r.hoy - r.ref) < m.minDif) continue;
        const sentido = r.z > 0 ? "mas" : "menos";
        const d = Math.round((r.hoy - r.ref) * 100);
        candidatas.push({ ...base, clave: `jug-${l}-${j.id}-${m.k}`, que: m.nombre, sentido, tono: tonoDe(m.bueno, sentido, nuestro), titulo: `${sentido === "mas" ? "Más" : "Menos"} ${m.nombre}`, cifra: `hoy ${pct(r.hoy)} (${m.ok(j)} de ${n}) · lo suyo ${pct(r.ref)} (${suyosJ.length} partidos)`, hoy: r.hoy, refs: [{ tipo: "hace", valor: r.ref, z: r.z, n: suyosJ.length, minutos, de: rotulo }], fuerza: Math.abs(r.z), desvio: `${d > 0 ? "+" : "−"}${Math.abs(d)} pts`, desde: "", poca: n < m.minN * 1.5 });
      }
      /* Dos como mucho por jugador (las más fuertes): un jugador no llena la lista. */
      out.push(...candidatas.sort((a, b) => b.fuerza - a.fuerza).slice(0, 2));
    }
  }
  const vistas = new Set<string>();
  return out
    .sort((a, b) => b.fuerza - a.fuerza)
    .filter((a) => {
      if (a.ambito === "sala") return true;
      const f = familiaDe(a);
      if (vistas.has(f)) return false;
      vistas.add(f);
      return true;
    });
}

function sumaJ(xs: CuentaJugador[]): Omit<CuentaJugador, "id" | "nombre"> {
  const s = { min: 0, pases: 0, pasesOk: 0, duelos: 0, duelosGan: 0, perdidas: 0, robos: 0, xg: 0, tiros: 0, toquesArea: 0, regatesOk: 0, entradasArea: 0 };
  for (const x of xs) for (const k of Object.keys(s) as (keyof typeof s)[]) s[k] += x[k];
  return s;
}

/** De cuántos partidos sale la referencia de cada lado (para el ⓘ y la cabecera). */
export function baseDe(ctx: Pick<Contexto, "equipos" | "previos">): Record<Lado, number> {
  return { L: previosDe(ctx.equipos.L, ctx.previos).length, V: previosDe(ctx.equipos.V, ctx.previos).length };
}

/** «Mucho más xG» → el titular con el sujeto delante, para leerlo suelto («Huesca: mucho más xG»). */
export const conSujeto = (a: AlertaRara) => `${a.quien}: ${a.titulo.replace(/^./, (c) => c.toLowerCase())}`;
