/**
 * LÍNEAS Y BLOQUE DESDE EL EVENTO A EVENTO (30/11/2026).
 *
 * El analista: «¿tenemos en la app las distancias de líneas? Si no, ¿podemos
 * añadir ese análisis?». No hay tracking (ni Wyscout ni Opta nos lo dan), así
 * que es una APROXIMACIÓN: dónde tocan el balón o defienden los jugadores de
 * cada línea, no dónde están cuando no hacen nada.
 *
 * - Línea de cada jugador por su puesto de Opta (Defender / Midfielder /
 *   Attacker); el portero, fuera; sin puesto, por su x mediana.
 * - Posición de cada jugador = la MEDIANA de x e y de sus acciones del tramo
 *   (con balón, sin balón o todas). Con menos de `minimo` acciones no cuenta.
 *   Los cambios se cuentan solos: un jugador sólo tiene acciones mientras está
 *   en el campo.
 * - Altura de una línea = la media de las medianas de sus jugadores, en metros
 *   desde su portería (campo 105 × 68). Distancias defensa–medio y
 *   medio–delantera, longitud del bloque (defensa a delantera) y anchura (de
 *   la y más a la derecha a la más a la izquierda de la línea).
 * - Fuera: los saques (banda, puerta), los córners y los 12 s que siguen a
 *   cada uno (con todos en el área, nadie está en su sitio) y lo que no es de
 *   un jugador de campo concreto (los «Corner» y «FreeKick» que Opta da a los
 *   dos equipos, los duelos aéreos, que son de los dos).
 * - Comprobado con 17 partidos (scripts/sala-lineas-prueba.cjs): CON balón las
 *   tres líneas salen en orden en 33 de 34 equipos (defensa ~47 m, 12 m hasta
 *   el medio, 13 m hasta la delantera, bloque ~23 m: más corto que con
 *   tracking, porque los defensas tocan el balón cuando suben y los delanteros
 *   cuando bajan). SIN balón hay pocas acciones y salen desordenadas en casi
 *   la mitad: es orientativo y las distancias que no salen en orden (el medio
 *   por detrás de la defensa) no se enseñan.
 *
 * Coordenadas de Opta: x, y de 0 a 100 hacia la portería del que hace la
 * acción; y < 33,3 es su derecha. Las del que defiende también van hacia SU
 * ataque, así que las dos fases se miden desde su propia portería.
 *
 * Cuentas puras, sin React.
 */

import type { ResumenPartido } from "@/lib/sala/historial";
import { BLOQUES, bloqueDe } from "@/lib/sala/pases";
import { type Ev, type Lado, type Partido } from "@/lib/sala/modelo";

export const LARGO = 105;
export const ANCHO = 68;

export type Modo = "sin" | "con" | "todas";
export type Linea = "def" | "med" | "del";
export const LINEAS: Linea[] = ["def", "med", "del"];
export const NOMBRE_LINEA: Record<Linea, string> = { def: "defensa", med: "medio", del: "delantera" };

/** Con balón: lo que hace el que lo lleva. */
const CON = new Set(["Pass", "OffsidePass", "BlockedPass", "BallTouch", "TakeOn", "GoodSkill", "Dispossessed", "Goal", "AttemptSaved", "Miss", "Post"]);
/** Sin balón: lo que hace el que defiende. */
const SIN = new Set(["Tackle", "AttemptedTackle", "Interception", "BallRecovery", "Clearance", "Challenge", "Shield"]);

/**
 * Mínimo de acciones de un jugador para que cuente (partido entero o una parte).
 * Sin balón hay pocas (un delantero hace 2-8 por partido): basta con 4.
 */
export const MINIMO = 5;
export const MINIMO_SIN = 4;
export const minimoDe = (modo: Modo) => (modo === "sin" ? MINIMO_SIN : MINIMO);
/** Tras un córner (de cualquiera de los dos), 12 s fuera: todos en el área no es su sitio. */
const TRAS_CORNER = 12 / 60;
/** En un tramo de 15′ hay pocas acciones por jugador: basta con 3. */
export const MINIMO_TRAMO = 3;

const esCorner = (e: Ev) => e.tipo === "Pass" && e.x >= 98.5 && (e.y <= 1.5 || e.y >= 98.5);

/** Los minutos (tiempo de juego) de cada córner sacado, una vez por partido. */
const corners = new WeakMap<Partido, number[]>();
const cornersDe = (p: Partido) => {
  let c = corners.get(p);
  if (!c) corners.set(p, (c = p.eventos.filter(esCorner).map((e) => e.min)));
  return c;
};
const trasCorner = (p: Partido, e: Ev) => cornersDe(p).some((m) => e.min >= m && e.min - m <= TRAS_CORNER);

/** ¿Cuenta esta acción para el modo? */
export function cuenta(e: Ev, modo: Modo) {
  if (e.saque || !e.jugador) return false;
  const con = CON.has(e.tipo) && !esCorner(e);
  const sin = SIN.has(e.tipo);
  return modo === "con" ? con : modo === "sin" ? sin : con || sin;
}

const mediana = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const media = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

export type JugadorLinea = { id: string; linea: Linea; /** metros desde su portería */ x: number; /** metros desde su banda derecha */ y: number; n: number };
export type DatoLinea = { x: number; /** De su banda derecha a la izquierda; null con un solo jugador. */ ancho: number | null; desde: number; hasta: number; jugadores: number };
export type Lineas = {
  lado: Lado;
  modo: Modo;
  jugadores: JugadorLinea[];
  lineas: Record<Linea, DatoLinea | null>;
  /** Metros de la defensa al medio. */
  defMed: number | null;
  medDel: number | null;
  /** Longitud del bloque: de la defensa a la delantera. */
  bloque: number | null;
  /** Acciones que entran en la cuenta (de los jugadores que cuentan). */
  acciones: number;
};

/** La línea de un puesto de Opta (null: portero o desconocido). */
export function lineaDePuesto(puesto: string): Linea | "portero" | null {
  if (/goalkeeper|portero/i.test(puesto)) return "portero";
  if (/defender|defensa/i.test(puesto)) return "def";
  if (/midfielder|medio/i.test(puesto)) return "med";
  if (/attacker|forward|striker|delantero/i.test(puesto)) return "del";
  return null;
}

/** Sin puesto, por su x mediana (0-100) con todas sus acciones. */
const lineaPorX = (x: number): Linea => (x < 38 ? "def" : x < 58 ? "med" : "del");

export type Filtro = { desde: number; hasta: number; parte?: number; bloque?: number };

const dentro = (e: Ev, f: Filtro) => e.min >= f.desde && e.min <= f.hasta && (!f.parte || e.parte === f.parte) && (f.bloque == null || bloqueDe(e.parte, e.reloj) === f.bloque);

/** Las líneas de `lado` con las acciones del filtro. */
export function lineasDe(p: Partido, lado: Lado, f: Filtro, modo: Modo, minimo = minimoDe(modo)): Lineas {
  const porJugador = new Map<string, { x: number[]; y: number[] }>();
  const todasX = new Map<string, number[]>();
  for (const e of p.eventos) {
    if (e.lado !== lado || !dentro(e, f) || trasCorner(p, e)) continue;
    if (cuenta(e, "todas")) (todasX.get(e.jugador) ?? todasX.set(e.jugador, []).get(e.jugador)!).push(e.x);
    if (!cuenta(e, modo)) continue;
    const a = porJugador.get(e.jugador) ?? { x: [], y: [] };
    a.x.push(e.x);
    a.y.push(e.y);
    porJugador.set(e.jugador, a);
  }
  const jugadores: JugadorLinea[] = [];
  let acciones = 0;
  for (const [id, a] of porJugador) {
    if (a.x.length < minimo) continue;
    const j = p.jugadores.get(id);
    if (j && j.lado !== lado) continue;
    const porPuesto = lineaDePuesto(j?.puesto ?? "");
    if (porPuesto === "portero") continue;
    const linea = porPuesto ?? lineaPorX(mediana(todasX.get(id) ?? a.x));
    jugadores.push({ id, linea, x: (mediana(a.x) * LARGO) / 100, y: (mediana(a.y) * ANCHO) / 100, n: a.x.length });
    acciones += a.x.length;
  }
  const lineas = {} as Record<Linea, DatoLinea | null>;
  for (const l of LINEAS) {
    const suyos = jugadores.filter((j) => j.linea === l);
    if (!suyos.length) {
      lineas[l] = null;
      continue;
    }
    const ys = suyos.map((j) => j.y);
    lineas[l] = { x: media(suyos.map((j) => j.x)), ancho: suyos.length >= 2 ? Math.max(...ys) - Math.min(...ys) : null, desde: Math.min(...ys), hasta: Math.max(...ys), jugadores: suyos.length };
  }
  /* Una distancia sólo si las dos líneas salen en orden (con el medio por detrás de la defensa no hay «distancia entre líneas» que dar). */
  const d = (a: Linea, b: Linea) => {
    const v = lineas[a] && lineas[b] ? lineas[b]!.x - lineas[a]!.x : null;
    return v != null && v > 0 ? v : null;
  };
  return { lado, modo, jugadores, lineas, defMed: d("def", "med"), medDel: d("med", "del"), bloque: d("def", "del"), acciones };
}

/** Hasta el minuto t (el directo o la repetición). */
export const lineasHasta = (p: Partido, lado: Lado, t: number, modo: Modo) => lineasDe(p, lado, { desde: 0, hasta: t }, modo);

export type TramoLineas = { etiqueta: string; L: Lineas | null; V: Lineas | null };

/** Por bloques de 15′ del reloj (como el resto de la sala), hasta el minuto t: el bloque en curso, con lo ya jugado. Sin jugadores que cuenten, null. */
export function lineasPorTramo(p: Partido, t: number, modo: Modo): TramoLineas[] {
  return BLOQUES.map((b, i) => {
    const de = (l: Lado) => {
      const r = lineasDe(p, l, { desde: 0, hasta: t, bloque: i }, modo, MINIMO_TRAMO);
      return r.jugadores.length ? r : null;
    };
    return { etiqueta: b.t, L: de("L"), V: de("V") };
  });
}

/* ------------------------------------------------------------------ */
/*  LO HABITUAL: el resumen de un partido y la media de sus previos     */
/* ------------------------------------------------------------------ */

/** Las cifras de un equipo en un partido entero, en metros (lo que se guarda en el aparato). */
export type CifrasLineas = { def: number | null; med: number | null; del: number | null; defMed: number | null; medDel: number | null; bloque: number | null; anchoDef: number | null; anchoMed: number | null; acciones: number };
export type ResumenLineas = Record<Modo, CifrasLineas>;

const r1 = (v: number | null | undefined) => (v == null ? null : Math.round(v * 10) / 10);

export function cifras(l: Lineas): CifrasLineas {
  return {
    def: r1(l.lineas.def?.x),
    med: r1(l.lineas.med?.x),
    del: r1(l.lineas.del?.x),
    defMed: r1(l.defMed),
    medDel: r1(l.medDel),
    bloque: r1(l.bloque),
    anchoDef: r1(l.lineas.def?.ancho),
    anchoMed: r1(l.lineas.med?.ancho),
    acciones: l.acciones,
  };
}

/** El partido entero de un equipo, en los tres modos. */
export function resumenLineas(p: Partido, lado: Lado): ResumenLineas {
  const todo: Filtro = { desde: 0, hasta: Infinity };
  return { sin: cifras(lineasDe(p, lado, todo, "sin")), con: cifras(lineasDe(p, lado, todo, "con")), todas: cifras(lineasDe(p, lado, todo, "todas")) };
}

export type Suele = { n: number; c: Record<Modo, CifrasLineas> };

/** La media de varios resúmenes (cada cifra, con los partidos que la tienen). */
export function mediaResumenes(lista: ResumenLineas[]): Suele | null {
  if (!lista.length) return null;
  const claves: (keyof CifrasLineas)[] = ["def", "med", "del", "defMed", "medDel", "bloque", "anchoDef", "anchoMed", "acciones"];
  const c = {} as Record<Modo, CifrasLineas>;
  for (const modo of ["sin", "con", "todas"] as Modo[]) {
    const o = {} as Record<keyof CifrasLineas, number | null>;
    for (const k of claves) {
      const xs = lista.map((r) => r[modo]?.[k]).filter((v): v is number => typeof v === "number" && Number.isFinite(v));
      o[k] = xs.length ? media(xs) : null;
    }
    c[modo] = { ...o, acciones: o.acciones ?? 0 } as CifrasLineas;
  }
  return { n: lista.length, c };
}

/** Lo que suele `equipo` (nombre de Opta) en los resúmenes de sus partidos previos que traen líneas. */
export function sueleLineas(equipo: string, lista: ResumenPartido[]): Suele | null {
  const suyos = lista.filter((r) => (r.L === equipo || r.V === equipo) && r.lin).map((r) => (r.L === equipo ? r.lin!.L : r.lin!.V));
  return mediaResumenes(suyos);
}

/* ------------------------------------------------------------------ */
/*  LA FRASE                                                            */
/* ------------------------------------------------------------------ */

const m0 = (v: number) => `${Math.round(Math.abs(v))} m`;

/**
 * Una línea de conclusión: hoy contra lo habitual (si lo hay) o, sin él, cómo
 * es el bloque. `quien` es el sujeto («defendemos» / «el Murcia defiende»).
 * Sólo se nombra lo que se separa al menos 2 m.
 */
export function conclusion(hoy: CifrasLineas, suele: CifrasLineas | null, nosotros: boolean, nombre: string, modo: Modo): string | null {
  const verbo = modo === "sin" ? (nosotros ? "defendemos" : "defiende") : nosotros ? "jugamos" : "juega";
  const fase = modo === "con" ? ", con balón," : "";
  const sujeto = nosotros ? `Hoy${fase} ${verbo}` : `Hoy${fase} ${nombre} ${verbo}`;
  if (hoy.def == null) return null;
  if (suele && suele.def != null) {
    const partes: string[] = [];
    const dAltura = hoy.def - suele.def;
    partes.push(Math.abs(dAltura) >= 2 ? `${m0(dAltura)} más ${dAltura > 0 ? "arriba" : "abajo"} que de costumbre` : "a la altura de costumbre");
    if (hoy.defMed != null && suele.defMed != null && Math.abs(hoy.defMed - suele.defMed) >= 2) partes.push(`con ${m0(hoy.defMed - suele.defMed)} ${hoy.defMed > suele.defMed ? "más" : "menos"} entre defensa y medio`);
    if (hoy.bloque != null && suele.bloque != null && Math.abs(hoy.bloque - suele.bloque) >= 3) partes.push(`el bloque ${hoy.bloque > suele.bloque ? "más largo" : "más corto"} (${Math.round(hoy.bloque)} m; suele ${Math.round(suele.bloque)})`);
    return `${sujeto} ${partes.length > 2 ? `${partes[0]}, ${partes[1]} y ${partes[2]}` : partes.join(" y ")}.`;
  }
  const trozos = [`con la defensa a ${Math.round(hoy.def)} m de su portería`];
  if (hoy.defMed != null) trozos.push(`${Math.round(hoy.defMed)} m hasta el medio`);
  if (hoy.bloque != null) trozos.push(`un bloque de ${Math.round(hoy.bloque)} m`);
  return `${sujeto} ${trozos.join(", ")}.`;
}
