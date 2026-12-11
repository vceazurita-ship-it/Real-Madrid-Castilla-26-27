/**
 * LÍNEAS Y BLOQUE DESDE EL EVENTO A EVENTO (30/11/2026).
 *
 * El analista: «¿tenemos en la app las distancias de líneas? Si no, ¿podemos
 * añadir ese análisis?». No hay tracking (ni Wyscout ni Opta nos lo dan), así
 * que es una APROXIMACIÓN: dónde tocan el balón o defienden los jugadores de
 * cada línea, no dónde están cuando no hacen nada.
 *
 * - Línea de cada jugador por su puesto de Opta (Defender / Midfielder /
 *   Attacker); el portero, fuera; sin puesto, la línea más cercana a su altura.
 * - CENTRALES (revisión 30/11, tarde: «me parece que hay errores»): la altura
 *   de la defensa es la de los defensas del carril central (16-52 m de ancho,
 *   a menos de 15 m del más retrasado). Con los laterales dentro, con balón la
 *   «defensa» salía por delante del medio (laterales a 65-70 m).
 * - Posición de cada jugador = la MEDIANA de x e y de sus acciones del tramo
 *   (con balón, sin balón o todas). Con menos de `minimo` acciones no cuenta.
 *   Su papel (central, lateral…) sale de TODAS sus acciones. Los cambios se
 *   cuentan solos: un jugador sólo tiene acciones mientras está en el campo.
 * - Altura de una línea = la media de sus jugadores pesada por sus acciones,
 *   en metros desde su portería (campo 105 × 68). Distancias centrales–medio y
 *   medio–delantera, largo (su suma, sólo con las tres en orden) y anchura (de
 *   la y más a la derecha a la más a la izquierda de la línea).
 * - SIN BALÓN se mide el equipo entero (`equipo`: percentiles 20/50/80 de sus
 *   acciones defensivas): por jugador hay 3-8 y un delantero que repliega
 *   salía por detrás del medio (desordenadas en 15 de 34 equipos).
 * - Fuera: los saques (banda, puerta), los córners y los 12 s que siguen a
 *   cada uno (con todos en el área, nadie está en su sitio) y lo que no es de
 *   un jugador de campo concreto (los «Corner» y «FreeKick» que Opta da a los
 *   dos equipos, los duelos aéreos, que son de los dos).
 * - Comprobado con 17 partidos (scripts/sala-lineas-prueba.cjs): CON balón las
 *   tres líneas salen en orden en los 34 equipos y el largo del equipo tiene
 *   mediana 34 m (de 26 a 45). Por tramos de 15′ era ruido: va por partes.
 *
 * Coordenadas de Opta: x, y de 0 a 100 hacia la portería del que hace la
 * acción; y < 33,3 es su derecha. Las del que defiende también van hacia SU
 * ataque, así que las dos fases se miden desde su propia portería.
 *
 * Cuentas puras, sin React.
 */

import type { ResumenPartido } from "@/lib/sala/historial";
import { bloqueDe } from "@/lib/sala/pases";
import { type Ev, type Lado, type Partido } from "@/lib/sala/modelo";
import { lineasPorUbicacion } from "@/lib/sala/ubicacion";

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
/** En una parte hay la mitad de acciones: basta con 3. */
const MINIMO_PARTE = 3;
/**
 * 07/12/2026 (jueces: «ANCHO DEL MEDIO 5 m · suele 42 m» del Jaén, un doble
 * pivote contra una media con más medios): el ancho de una línea sólo con 3
 * jugadores o más; con 2, la distancia entre dos jugadores no es un ancho.
 */
export const MINIMO_ANCHO = 3;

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
const percentil = (s: number[], p: number) => {
  const i = (s.length - 1) * p;
  const lo = Math.floor(i);
  return s[lo] + (s[Math.ceil(i)] - s[lo]) * (i - lo);
};

export type Papel = "central" | "lateral" | "medio" | "delantero";
export type JugadorLinea = { id: string; linea: Linea; papel: Papel; /** metros desde su portería */ x: number; /** metros desde su banda derecha */ y: number; n: number };
export type DatoLinea = { x: number; /** De su banda derecha a la izquierda; null con menos de MINIMO_ANCHO jugadores. */ ancho: number | null; desde: number; hasta: number; jugadores: number };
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
  /**
   * El equipo entero (todas sus acciones del modo, sin el portero), en metros
   * desde su portería: percentiles 20, 50 y 80. Sin balón es la medida buena:
   * p50 = altura del bloque, p80 = hasta dónde presiona, p80 − p20 = su largo.
   * Null con menos de 20 acciones.
   */
  equipo: { p20: number; p50: number; p80: number; n: number } | null;
};

/** La línea de un puesto de Opta (null: portero o desconocido). */
export function lineaDePuesto(puesto: string): Linea | "portero" | null {
  if (/goalkeeper|portero/i.test(puesto)) return "portero";
  if (/defender|defensa/i.test(puesto)) return "def";
  if (/midfielder|medio/i.test(puesto)) return "med";
  if (/attacker|forward|striker|delantero/i.test(puesto)) return "del";
  return null;
}

/** Sin puesto: la línea cuya altura (con todas sus acciones) le queda más cerca. */
const PUESTO_POR_X: Record<Linea, number> = { def: 38, med: 52, del: 66 };

/** El carril central (de 16 a 52 m de ancho): ahí juegan los centrales; por fuera, los laterales. */
const CARRIL = [16, 52] as const;
/** Un «defensa» más de 15 m por delante del central más retrasado no está en la última línea (un defensa que juega de medio). */
const POR_DELANTE = 15;

export type Filtro = { desde: number; hasta: number; parte?: number; bloque?: number };

const dentro = (e: Ev, f: Filtro) => e.min >= f.desde && e.min <= f.hasta && (!f.parte || e.parte === f.parte) && (f.bloque == null || bloqueDe(e.parte, e.reloj) === f.bloque);

/** Media de las posiciones pesada por las acciones de cada uno (el que jugó 10′ pesa menos). */
const mediaPesada = (js: JugadorLinea[], k: "x" | "y") => js.reduce((a, j) => a + j[k] * j.n, 0) / js.reduce((a, j) => a + j.n, 0);

/**
 * Las líneas de `lado` con las acciones del filtro.
 * - El papel de cada jugador (central, lateral, medio, delantero) sale de TODAS
 *   sus acciones del tramo, para que no cambie al pasar de con a sin balón.
 * - Su sitio (el punto) sale de las acciones del modo.
 */
export function lineasDe(p: Partido, lado: Lado, f: Filtro, modo: Modo, minimo = minimoDe(modo)): Lineas {
  const delModo = new Map<string, { x: number[]; y: number[] }>();
  const todas = new Map<string, { x: number[]; y: number[] }>();
  const mete = (m: Map<string, { x: number[]; y: number[] }>, e: Ev) => {
    const a = m.get(e.jugador) ?? { x: [], y: [] };
    a.x.push(e.x);
    a.y.push(e.y);
    m.set(e.jugador, a);
  };
  const delEquipo: number[] = [];
  for (const e of p.eventos) {
    if (e.lado !== lado || !dentro(e, f) || trasCorner(p, e)) continue;
    if (cuenta(e, "todas")) mete(todas, e);
    if (!cuenta(e, modo)) continue;
    mete(delModo, e);
    const j = p.jugadores.get(e.jugador);
    if (lineaDePuesto(j?.puesto ?? "") !== "portero" && (!j || j.lado === lado)) delEquipo.push((e.x * LARGO) / 100);
  }
  delEquipo.sort((a, b) => a - b);
  const equipo = delEquipo.length >= 20 ? { p20: percentil(delEquipo, 0.2), p50: percentil(delEquipo, 0.5), p80: percentil(delEquipo, 0.8), n: delEquipo.length } : null;
  type Pre = { id: string; puesto: Linea | null; x: number; y: number; n: number; xr: number; yr: number };
  const pre: Pre[] = [];
  for (const [id, a] of delModo) {
    if (a.x.length < minimo) continue;
    const j = p.jugadores.get(id);
    if (j && j.lado !== lado) continue;
    const porPuesto = lineaDePuesto(j?.puesto ?? "");
    if (porPuesto === "portero") continue;
    const r = todas.get(id) ?? a;
    pre.push({ id, puesto: porPuesto, x: (mediana(a.x) * LARGO) / 100, y: (mediana(a.y) * ANCHO) / 100, n: a.x.length, xr: (mediana(r.x) * LARGO) / 100, yr: (mediana(r.y) * ANCHO) / 100 });
  }
  /*
  | 04/12/2026 (el analista: «que no esté relacionado con la etiqueta de la
  | posición sino con sus ubicaciones en el juego»): la línea de cada uno sale
  | de dónde juega (lib/sala/estructura.ts → lineasPorUbicacion, con todas sus
  | acciones), no de su puesto de Opta. Con menos de 6 jugadores, por puesto.
  */
  const porUbicacion = pre.length >= 6 ? lineasPorUbicacion(pre.map((q) => ({ id: q.id, x: q.xr }))) : null;
  const DE_UB = { atras: "def", medio: "med", arriba: "del" } as const;
  const linea = (q: Pre): Linea =>
    porUbicacion?.has(q.id) ? DE_UB[porUbicacion.get(q.id)!] : q.puesto ?? LINEAS.reduce((b, l) => (Math.abs(q.xr - PUESTO_POR_X[l]) < Math.abs(q.xr - PUESTO_POR_X[b]) ? l : b), "med" as Linea);
  /* Los centrales: defensas por el carril central y no muy por delante del más retrasado. */
  const defensas = pre.filter((q) => linea(q) === "def");
  const porDentro = defensas.filter((q) => q.yr >= CARRIL[0] && q.yr <= CARRIL[1]);
  const fondo = porDentro.length ? Math.min(...porDentro.map((q) => q.xr)) : 0;
  let centrales = new Set(porDentro.filter((q) => q.xr - fondo <= POR_DELANTE).map((q) => q.id));
  /* Sin ninguno por dentro (pocos datos): los dos defensas más retrasados. */
  if (!centrales.size) centrales = new Set([...defensas].sort((a, b) => a.xr - b.xr).slice(0, 2).map((q) => q.id));
  const jugadores: JugadorLinea[] = pre.map((q) => {
    const l = linea(q);
    return { id: q.id, linea: l, papel: l === "def" ? (centrales.has(q.id) ? "central" : "lateral") : l === "med" ? "medio" : "delantero", x: q.x, y: q.y, n: q.n };
  });
  const acciones = jugadores.reduce((a, j) => a + j.n, 0);
  const lineas = {} as Record<Linea, DatoLinea | null>;
  for (const l of LINEAS) {
    const suyos = jugadores.filter((j) => j.linea === l);
    /* La altura de la defensa, sólo con los centrales; su anchura, de lateral a lateral. */
    const altura = l === "def" ? suyos.filter((j) => j.papel === "central") : suyos;
    if (!altura.length) {
      lineas[l] = null;
      continue;
    }
    const ys = suyos.map((j) => j.y);
    lineas[l] = { x: mediaPesada(altura, "x"), ancho: suyos.length >= MINIMO_ANCHO ? Math.max(...ys) - Math.min(...ys) : null, desde: Math.min(...ys), hasta: Math.max(...ys), jugadores: suyos.length };
  }
  /* Una distancia sólo si las dos líneas salen en orden (con el medio por detrás de los centrales no hay «distancia entre líneas» que dar). */
  const d = (a: Linea, b: Linea) => {
    const v = lineas[a] && lineas[b] ? lineas[b]!.x - lineas[a]!.x : null;
    return v != null && v > 0 ? v : null;
  };
  const defMed = d("def", "med");
  const medDel = d("med", "del");
  /* El largo, de los centrales a la delantera, sólo con las tres en orden: si no, dos cifras que no suman. */
  const bloque = defMed != null && medDel != null ? defMed + medDel : null;
  return { lado, modo, jugadores, lineas, defMed, medDel, bloque, acciones, equipo };
}

/** Hasta el minuto t (el directo o la repetición). */
export const lineasHasta = (p: Partido, lado: Lado, t: number, modo: Modo) => lineasDe(p, lado, { desde: 0, hasta: t }, modo);

export type TramoLineas = { etiqueta: string; L: Lineas | null; V: Lineas | null };

/**
 * Por partes, hasta el minuto t. Antes iba por tramos de 15′, pero con 3-8
 * acciones por jugador el bloque saltaba de 1 m a 58 m entre tramos: ruido.
 * Una parte da acciones de sobra para comparar.
 */
export function lineasPorParte(p: Partido, t: number, modo: Modo): TramoLineas[] {
  return [1, 2].map((parte) => {
    const de = (l: Lado) => {
      const r = lineasDe(p, l, { desde: 0, hasta: t, parte }, modo, MINIMO_PARTE);
      return r.jugadores.length ? r : null;
    };
    return { etiqueta: parte === 1 ? "1.ª parte" : "2.ª parte", L: de("L"), V: de("V") };
  });
}

/* ------------------------------------------------------------------ */
/*  LO HABITUAL: el resumen de un partido y la media de sus previos     */
/* ------------------------------------------------------------------ */

/** Las cifras de un equipo en un partido entero, en metros (lo que se guarda en el aparato). */
export type CifrasLineas = {
  def: number | null;
  med: number | null;
  del: number | null;
  defMed: number | null;
  medDel: number | null;
  bloque: number | null;
  anchoDef: number | null;
  anchoMed: number | null;
  /** 07/12/2026: jugadores de la defensa y del medio (en una media, su media): el ancho sólo se compara con el mismo número. */
  nDef?: number | null;
  nMed?: number | null;
  acciones: number;
  /** El equipo entero: altura (mediana), presión (p80) y largo (p80 − p20) de sus acciones. */
  altura: number | null;
  presion: number | null;
  largo: number | null;
};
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
    nDef: l.lineas.def?.jugadores ?? null,
    nMed: l.lineas.med?.jugadores ?? null,
    acciones: l.acciones,
    altura: r1(l.equipo?.p50),
    presion: r1(l.equipo?.p80),
    largo: r1(l.equipo ? l.equipo.p80 - l.equipo.p20 : null),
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
  const claves: (keyof CifrasLineas)[] = ["def", "med", "del", "defMed", "medDel", "bloque", "anchoDef", "anchoMed", "nDef", "nMed", "acciones", "altura", "presion", "largo"];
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

/**
 * ¿Se puede comparar el ancho de hoy con el que suele? Sólo si la línea tiene
 * hoy los mismos jugadores que de media (redondeada) en sus partidos: un doble
 * pivote contra un medio de cuatro no es «más estrecho», es otro dibujo.
 */
export function anchoComparable(hoy: CifrasLineas, suele: CifrasLineas | null, k: "anchoDef" | "anchoMed"): boolean {
  const n = k === "anchoDef" ? "nDef" : "nMed";
  const h = hoy[n];
  const s = suele?.[n];
  return hoy[k] != null && suele?.[k] != null && h != null && s != null && Math.round(s) === h;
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
const junta = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}` : xs[0] ?? "");

type Candidata = { d: number; umbral: number; texto: string };
/**
 * Lo que más se aparta de lo habitual, con las cifras redondeadas que se
 * pintan (07/12/2026, jueces: «43 − 38 = +4 m» no cuadraba a la vista, y
 * las dos frases salían iguales para los dos equipos). Hasta dos medidas, de
 * más a menos metros de diferencia, cada una por encima de su umbral.
 */
function masSeparadas(xs: (Candidata | null)[]): Candidata[] {
  return xs
    .filter((c): c is Candidata => !!c && Math.abs(c.d) >= c.umbral)
    .sort((a, b) => Math.abs(b.d) - Math.abs(a.d) || Math.abs(b.d) / b.umbral - Math.abs(a.d) / a.umbral)
    .slice(0, 2);
}
/** La diferencia entre dos cifras ya redondeadas a metros (la que se ve). */
export const difRedondeada = (hoy: number, suele: number) => Math.round(hoy) - Math.round(suele);
const cand = (hoy: number | null | undefined, suele: number | null | undefined, umbral: number, texto: (d: number) => string): Candidata | null => {
  if (hoy == null || suele == null) return null;
  const d = difRedondeada(hoy, suele);
  return { d, umbral, texto: `${texto(d)} (${Math.round(hoy)} m; suele ${Math.round(suele)})` };
};

/**
 * Una línea de conclusión: hoy contra lo habitual (si lo hay) o, sin él, cómo
 * es el bloque. Con lo habitual, sólo lo que MÁS se aparta de lo suyo (hasta
 * dos medidas, de 2-3 m arriba): así cada equipo habla de lo suyo.
 * - Con balón: los centrales, los metros entre líneas, el largo y los anchos
 *   (éstos sólo con el mismo número de jugadores en la línea).
 * - Sin balón: dónde defiende el equipo (la mediana de sus acciones
 *   defensivas), hasta dónde presiona, el largo y los centrales.
 */
/** 11/12/2026 (análisis: «diferencias de 2 a 5 m sobre una medida aproximada no son una desviación»): sólo se destaca lo que se aparta 5 m o más. */
export const UMBRAL_M = 5;

export function conclusion(hoy: CifrasLineas, suele: CifrasLineas | null, nosotros: boolean, nombre: string, modo: Modo): string | null {
  const su = nosotros ? "nuestra" : "su";
  const costumbre = nosotros ? "nuestra costumbre" : `la costumbre de ${nombre}`;
  if (modo === "sin") {
    if (hoy.altura == null) return null;
    const sujeto = nosotros ? "Hoy defendemos" : `Hoy ${nombre} defiende`;
    if (suele?.altura != null) {
      const fuertes = masSeparadas([
        cand(hoy.altura, suele.altura, UMBRAL_M, (d) => `el bloque ${m0(d)} más ${d > 0 ? "arriba" : "abajo"}`),
        cand(hoy.presion, suele.presion, UMBRAL_M, (d) => `la presión ${m0(d)} más ${d > 0 ? "arriba" : "abajo"}`),
        cand(hoy.largo, suele.largo, UMBRAL_M, (d) => `el bloque ${m0(d)} más ${d > 0 ? "largo" : "corto"}`),
        cand(hoy.def, suele.def, UMBRAL_M, (d) => `los centrales ${m0(d)} más ${d > 0 ? "arriba" : "abajo"}`),
      ]);
      if (!fuertes.length) return `${sujeto} como de costumbre: ninguna medida se aparta 5 m o más de su media.`;
      return `Hoy, sin balón, lo que más se aparta de ${costumbre}: ${junta(fuertes.map((c) => c.texto))}.`;
    }
    const t = [`a ${Math.round(hoy.altura)} m de ${su} portería`];
    if (hoy.presion != null) t.push(`${nosotros ? "presionamos" : "presiona"} hasta los ${Math.round(hoy.presion)} m`);
    if (hoy.def != null) t.push(`${nosotros ? "tenemos" : "tiene"} los centrales a ${Math.round(hoy.def)} m`);
    return `${sujeto} ${junta(t)}.`;
  }
  if (hoy.def == null) return null;
  const sujeto = nosotros ? "Hoy, con balón, jugamos" : `Hoy, con balón, ${nombre} juega`;
  if (suele?.def != null) {
    const fuertes = masSeparadas([
      cand(hoy.def, suele.def, UMBRAL_M, (d) => `los centrales ${m0(d)} más ${d > 0 ? "arriba" : "abajo"}`),
      cand(hoy.defMed, suele.defMed, UMBRAL_M, (d) => `${m0(d)} ${d > 0 ? "más" : "menos"} entre centrales y medio`),
      cand(hoy.medDel, suele.medDel, UMBRAL_M, (d) => `${m0(d)} ${d > 0 ? "más" : "menos"} entre medio y delantera`),
      cand(hoy.bloque, suele.bloque, UMBRAL_M, (d) => `el equipo ${m0(d)} más ${d > 0 ? "largo" : "corto"}`),
      anchoComparable(hoy, suele, "anchoDef") ? cand(hoy.anchoDef, suele.anchoDef, UMBRAL_M, (d) => `la defensa ${m0(d)} más ${d > 0 ? "abierta" : "cerrada"}`) : null,
      anchoComparable(hoy, suele, "anchoMed") ? cand(hoy.anchoMed, suele.anchoMed, UMBRAL_M, (d) => `el medio ${m0(d)} más ${d > 0 ? "abierto" : "junto"}`) : null,
    ]);
    if (!fuertes.length) return `${sujeto} como de costumbre: ninguna medida se aparta 5 m o más de su media.`;
    return `Hoy, con balón, lo que más se aparta de ${costumbre}: ${junta(fuertes.map((c) => c.texto))}.`;
  }
  const t = [`con los centrales a ${Math.round(hoy.def)} m de ${su} portería`];
  if (hoy.defMed != null) t.push(`${Math.round(hoy.defMed)} m hasta el medio`);
  if (hoy.bloque != null) t.push(`${Math.round(hoy.bloque)} m de los centrales a la delantera`);
  return `${sujeto} ${junta(t)}.`;
}
