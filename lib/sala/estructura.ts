/**
 * LA ESTRUCTURA DEL EQUIPO, POR DÓNDE JUEGA CADA UNO (04/12/2026)
 *
 * El analista: «distancias entre líneas con balón: diferenciar entre la altura
 * de la base y los "cuadrados" (los que aparecen en la mediapunta), que no
 * dependa de la etiqueta del puesto sino de sus ubicaciones en el juego.
 * Distancias entre líneas sin balón diferenciando si el equipo defiende en
 * bloque bajo, medio o alto. Para la sala y para «Cómo juega» el rival».
 *
 * Sin tracking, con el evento a evento de Opta (como lib/sala/lineas.ts):
 *
 * - LÍNEAS POR UBICACIÓN: cada jugador de campo con acciones bastantes, a su
 *   mediana de x de TODAS sus acciones; ordenados de atrás adelante, se cortan
 *   en tres por los dos saltos más grandes (cada línea, uno al menos). Nada de
 *   puestos: un lateral que vive arriba va con el medio.
 * - CON BALÓN
 *   · Base de la salida: los de la línea de atrás cuya mediana con balón está
 *     a ≤ 8 m del más retrasado (en su campo) y quien baja a ≤ 5 m de él. Su altura
 *     (media pesada por acciones), su anchura y cuántos son: salida de 2, de 3…
 *   · Entre líneas («los cuadrados»): los pases buenos que reciben por el
 *     pasillo central (y de 14 a 54 m) entre la línea de medios y la de defensa
 *     del RIVAL de ese partido. Esas dos alturas salen de dónde defiende el
 *     rival (percentiles 50 y 20 de sus acciones defensivas, llevadas a nuestro
 *     campo); sin bastantes, la franja de 60 a 82 m. Quién recibe ahí y cuánto.
 *   · Punta: la línea más adelantada.
 *   · Distancias: base → entre líneas (mediana de esas recepciones) → punta.
 * - SIN BALÓN: cada acción defensiva, según dónde tenía el balón el rival en
 *   ese momento (su última acción con balón en los 10 s de antes):
 *   en su primer tercio = PRESIÓN ALTA; en el central = BLOQUE MEDIO; en
 *   nuestro tercio = BLOQUE BAJO. En cada uno, la altura de cada línea (la
 *   mediana de las acciones de sus jugadores), las distancias y el largo. El
 *   reparto (cuánto juega el rival en cada tercio) sale de sus acciones con balón.
 *
 * Todo en metros desde la propia portería (campo 105 × 68). Se puede sumar
 * partido a partido (`sumaEstructuras`): lo guarda el aparato por partido y el
 * Scout colectivo junta los últimos del rival. Cuentas puras, sin React.
 */

import { cuenta } from "@/lib/sala/lineas";
import { alturasPorUbicacion, lineasPorUbicacion, type Altura, type LineaUb } from "@/lib/sala/ubicacion";

export { lineasPorUbicacion, type LineaUb };
import type { Ev, Lado, Partido } from "@/lib/sala/modelo";

export const LARGO = 105;
export const ANCHO = 68;
const PASILLO: [number, number] = [14, 54];
const ZONA_FIJA: [number, number] = [60, 82];
const BASE_MARGEN = 8;
const MIN_ACC = 5;
const VENTANA_S = 10;

export type Bloque = "bajo" | "medio" | "alto";
export const BLOQUES: Bloque[] = ["alto", "medio", "bajo"];
export const NOMBRE_BLOQUE: Record<Bloque, string> = { alto: "Presión alta", medio: "Bloque medio", bajo: "Bloque bajo" };

/** `poca`: pocas acciones (un cambio de pocos minutos): se pinta, pero no decide la base, las líneas ni la punta. */
export type JugadorUb = { id: string; linea: LineaUb; x: number; y: number; n: number; base: boolean; entre: number; poca?: boolean; /** Con balón: 1 primera línea, 2 segunda (la base), 3 tercera altura, 4 última altura. */ altura?: Altura };
export type { Altura };

/** Lo de un partido (o la suma de varios): datos crudos que se pueden juntar. */
export type Estructura = {
  partidos: number;
  /** Con balón. */
  con: {
    /** Alturas de la base en cada partido (media pesada) y cuántos la formaban; se juntan con su peso. */
    base: { x: number; ancho: number | null; n: number; peso: number }[];
    /** Recepciones entre líneas: [x, y] en metros (nuestro campo) y de quién (id). */
    entre: [number, number, string][];
    /** Recepciones buenas en campo rival (para el %). */
    enCampoRival: number;
    /** La franja usada cada partido [desde, hasta] (m). */
    zonas: [number, number][];
    /** Altura de la línea más adelantada en cada partido. */
    punta: { x: number; peso: number }[];
    /** 07/12/2026: las cuatro alturas con balón de cada partido (primera, segunda/base, tercera, última), cuántos en cada una y el ancho de la primera. */
    alturas?: { x: [number, number, number, number]; n: [number, number, number, number]; ancho: number | null; peso: number }[];
  };
  /** Sin balón: por bloque, las x de las acciones defensivas de cada línea (redondeadas) y el reparto. */
  /** `segundos`: tiempo defendiendo en ese bloque; `tramos`: las veces que entra en él (cada tramo seguido del rival en ese tercio). */
  sin: Record<Bloque, { atras: number[]; medio: number[]; arriba: number[]; todas: number[]; rival: number; segundos?: number; tramos?: number[] }>;
  /** Los jugadores del último partido (para pintar): su línea por ubicación, su sitio con balón, si está en la base y cuántas recibe entre líneas. */
  jugadores: JugadorUb[];
  /** id → nombre de todos los que salen (también los que reciben entre líneas en otros partidos). */
  nombres: Record<string, string>;
};

const mediana = (xs: number[]) => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const percentil = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);
  if (!s.length) return NaN;
  const i = (s.length - 1) * p;
  const lo = Math.floor(i);
  return s[lo] + (s[Math.ceil(i)] - s[lo]) * (i - lo);
};
const otro = (l: Lado): Lado => (l === "L" ? "V" : "L");

const vacioSin = () => ({ atras: [] as number[], medio: [] as number[], arriba: [] as number[], todas: [] as number[], rival: 0, segundos: 0, tramos: [] as number[] });

/** La estructura de `lado` en un partido (hasta el minuto `hasta`, opcionalmente una parte). */
export function estructuraDe(p: Partido, lado: Lado, filtro: { hasta?: number; parte?: number } = {}): Estructura {
  const hasta = filtro.hasta ?? Infinity;
  const vale = (e: Ev) => e.min <= hasta && (!filtro.parte || e.parte === filtro.parte) && !!e.jugador;
  const suyos = (e: Ev) => {
    const j = p.jugadores.get(e.jugador);
    return !j || j.lado === lado;
  };
  const esPortero = (id: string) => /goalkeeper|portero/i.test(p.jugadores.get(id)?.puesto ?? "");
  const xm = (e: Ev) => (e.x * LARGO) / 100;
  const ym = (e: Ev) => (e.y * ANCHO) / 100;

  /* 1. Sitio de cada uno (todas sus acciones) y líneas por ubicación. */
  const todas = new Map<string, { x: number[]; y: number[] }>();
  const conBalon = new Map<string, { x: number[]; y: number[] }>();
  for (const e of p.eventos) {
    if (e.lado !== lado || !vale(e) || !suyos(e) || esPortero(e.jugador)) continue;
    if (cuenta(e, "todas")) {
      const a = todas.get(e.jugador) ?? { x: [], y: [] };
      a.x.push(xm(e));
      a.y.push(ym(e));
      todas.set(e.jugador, a);
    }
    if (cuenta(e, "con")) {
      const a = conBalon.get(e.jugador) ?? { x: [], y: [] };
      a.x.push(xm(e));
      a.y.push(ym(e));
      conBalon.set(e.jugador, a);
    }
  }
  /*
  | 07/12/2026 (el analista, Castilla-Jaén: «no le veo lógica dónde pintamos a
  | Fortuny»). Entró con 23′ y 8 acciones con balón: su mediana caía a 35 m,
  | por detrás de los centrales (44 m), y él solo era «la base» («salida de 1»).
  | Ahora las líneas, la base y la punta se deciden con los que tienen muestra:
  | al menos un cuarto de la mediana de acciones del equipo (y 12 como poco).
  | Los demás se pintan donde jugaron, en tenue, en la línea más cercana.
  */
  const todosSitios = [...todas.entries()].filter(([, a]) => a.x.length >= MIN_ACC).map(([id, a]) => ({ id, x: mediana(a.x), n: a.x.length }));
  const umbral = Math.max(12, Math.round(0.25 * mediana(todosSitios.map((q) => q.n))));
  const nCon = (id: string) => conBalon.get(id)?.x.length ?? 0;
  const umbralCon = Math.max(10, Math.round(0.25 * mediana(todosSitios.map((q) => nCon(q.id)).filter((n) => n > 0))));
  const minutosDe = (id: string) => {
    const v = Number((p.jugadores.get(id) as { minutos?: number } | undefined)?.minutos);
    return Number.isFinite(v) && v > 0 ? v : null;
  };
  const firmes = todosSitios.filter((q) => q.n >= umbral && nCon(q.id) >= umbralCon && (minutosDe(q.id) ?? 90) >= 30);
  const sitios = firmes.length >= 6 ? firmes : todosSitios;
  const lineaDe = lineasPorUbicacion(sitios.map(({ id, x }) => ({ id, x })));
  const firme = new Set(sitios.map((q) => q.id));
  {
    const centro = (l: LineaUb) => mediana(sitios.filter((q) => lineaDe.get(q.id) === l).map((q) => q.x));
    const centros = (["atras", "medio", "arriba"] as LineaUb[]).map((l) => [l, centro(l)] as const).filter(([, x]) => Number.isFinite(x));
    for (const q of todosSitios) {
      if (lineaDe.has(q.id) || !centros.length) continue;
      lineaDe.set(q.id, centros.reduce((a, b) => (Math.abs(b[1] - q.x) < Math.abs(a[1] - q.x) ? b : a))[0]);
    }
  }

  /* 2. Con balón: la base. */
  const conSitio = [...conBalon.entries()].filter(([id, a]) => a.x.length >= MIN_ACC && lineaDe.has(id)).map(([id, a]) => ({ id, x: mediana(a.x), y: mediana(a.y), n: a.x.length }));
  const conFirme = conSitio.filter((q) => firme.has(q.id));
  const fondo = conFirme.length ? Math.min(...conFirme.map((q) => q.x)) : NaN;
  /* La base: los de la línea de atrás cerca del más retrasado y, de los demás, sólo quien baja a su altura (el pivote que se mete). */
  const base = conFirme.filter((q) => q.x < LARGO / 2 && (lineaDe.get(q.id) === "atras" ? q.x <= fondo + BASE_MARGEN : q.x <= fondo + 5));
  const peso = base.reduce((a, q) => a + q.n, 0);
  const baseX = peso ? base.reduce((a, q) => a + q.x * q.n, 0) / peso : NaN;
  const ysBase = base.map((q) => q.y);

  /* 3. La franja entre líneas del rival en este partido (dónde defiende él, en nuestro campo). */
  const defRival: number[] = [];
  for (const e of p.eventos) if (e.lado === otro(lado) && vale(e) && cuenta(e, "sin")) defRival.push(xm(e));
  /*
  | Revisión 04/12 (juez de fútbol: «la zona queda por delante de la punta, eso no
  | es entre líneas»): la zona va de SU línea de medios a SU defensa, con sus
  | jugadores puestos en línea por ubicación (como los nuestros) y la mediana de
  | sus acciones defensivas por línea. Si no da, la franja de antes (p50-p20).
  */
  const rivalTodas = new Map<string, number[]>();
  const rivalDef = new Map<string, number[]>();
  for (const e of p.eventos) {
    if (e.lado !== otro(lado) || !vale(e) || esPortero(e.jugador)) continue;
    const j = p.jugadores.get(e.jugador);
    if (j && j.lado !== otro(lado)) continue;
    if (cuenta(e, "todas")) rivalTodas.set(e.jugador, [...(rivalTodas.get(e.jugador) ?? []), xm(e)]);
    if (cuenta(e, "sin")) rivalDef.set(e.jugador, [...(rivalDef.get(e.jugador) ?? []), xm(e)]);
  }
  const lineaRival = lineasPorUbicacion([...rivalTodas.entries()].filter(([, xs]) => xs.length >= MIN_ACC).map(([id, xs]) => ({ id, x: mediana(xs) })));
  const defDe = (l: LineaUb) => [...rivalDef.entries()].filter(([id]) => lineaRival.get(id) === l).flatMap(([, xs]) => xs);
  const suDefensa = defDe("atras");
  const susMedios = defDe("medio");
  const porLineas: [number, number] | null =
    suDefensa.length >= 8 && susMedios.length >= 8 ? [LARGO - mediana(susMedios), LARGO - mediana(suDefensa)] : null;
  const zona: [number, number] =
    porLineas && porLineas[1] > porLineas[0] ? porLineas : defRival.length >= 20 ? [LARGO - percentil(defRival, 0.5), LARGO - percentil(defRival, 0.2)] : ZONA_FIJA;
  if (zona[1] - zona[0] < 8) zona[1] = zona[0] + 8;

  const entre: [number, number, string][] = [];
  let enCampoRival = 0;
  for (const e of p.eventos) {
    if (e.lado !== lado || !vale(e) || e.tipo !== "Pass" || !e.ok || !e.receptor || e.fx == null || e.fy == null || e.saque) continue;
    const x = (e.fx * LARGO) / 100;
    const y = (e.fy * ANCHO) / 100;
    if (x > LARGO / 2) enCampoRival += 1;
    if (x >= zona[0] && x <= zona[1] && y >= PASILLO[0] && y <= PASILLO[1]) entre.push([Math.round(x * 10) / 10, Math.round(y * 10) / 10, e.receptor]);
  }
  const arriba = conFirme.filter((q) => lineaDe.get(q.id) === "arriba");

  /* Las cuatro alturas con balón (07/12/2026): con los que tienen muestra, por dónde juegan con balón. */
  const alturaDe = alturasPorUbicacion(conFirme.map(({ id, x }) => ({ id, x })));
  const deAltura = (h: Altura) => conFirme.filter((q) => alturaDe.get(q.id) === h);
  const alturaX = (h: Altura) => {
    const qs = deAltura(h);
    const w = qs.reduce((a, q) => a + q.n, 0);
    return w ? qs.reduce((a, q) => a + q.x * q.n, 0) / w : NaN;
  };
  const xsAlt = ([1, 2, 3, 4] as Altura[]).map(alturaX) as [number, number, number, number];
  const ysPrimera = deAltura(1).map((q) => q.y);
  const pesoArriba = arriba.reduce((a, q) => a + q.n, 0);

  /* 4. Sin balón, por bloque. */
  const sin = { alto: vacioSin(), medio: vacioSin(), bajo: vacioSin() };
  const bloqueDeX = (xRival: number): Bloque => (xRival < LARGO / 3 ? "alto" : xRival < (2 * LARGO) / 3 ? "medio" : "bajo");
  let ultimoRival: { seg: number; parte: number; x: number } | null = null;
  /*
  | 04/12/2026 (el analista: «tiempo de duración en cada bloque defensivo»).
  | Posesión del rival = sus acciones con balón seguidas (sin cortes de más de
  | 10 s, sin que lo toquemos con balón, en la misma parte). Cada intervalo
  | entre dos acciones suyas suma al bloque del tercio donde estaba el balón.
  | «Cada vez»: los tramos seguidos en un mismo bloque dentro de una posesión;
  | un paso de menos de 3 s por otro tercio no corta el tramo.
  */
  let posesion: [Bloque, number][] = [];
  let previo: { seg: number; parte: number; b: Bloque } | null = null;
  const cierraPosesion = () => {
    /* Del último toque del rival a que pierde el balón o se para: 2 s, en el bloque de ese toque. */
    if (previo) {
      sin[previo.b].segundos = (sin[previo.b].segundos ?? 0) + 2;
      posesion.push([previo.b, 2]);
    }
    if (posesion.length) {
      const juntos: [Bloque, number][] = [];
      for (const [b, d] of posesion) {
        if (juntos.length && juntos[juntos.length - 1][0] === b) juntos[juntos.length - 1][1] += d;
        else juntos.push([b, d]);
      }
      /* Lo de menos de 3 s, al tramo de antes (o al de después, si es el primero). */
      const limpios: [Bloque, number][] = [];
      juntos.forEach(([b, d], k) => {
        if (d < 3 && juntos.length > 1) {
          if (limpios.length) limpios[limpios.length - 1][1] += d;
          else if (juntos[k + 1]) juntos[k + 1][1] += d;
          return;
        }
        if (limpios.length && limpios[limpios.length - 1][0] === b) limpios[limpios.length - 1][1] += d;
        else limpios.push([b, d]);
      });
      for (const [b, d] of limpios) if (d >= 1) sin[b].tramos!.push(Math.round(d));
    }
    posesion = [];
    previo = null;
  };
  for (const e of p.eventos) {
    if (!vale(e)) continue;
    const seg = e.min * 60;
    if (e.lado === otro(lado) && cuenta(e, "con")) {
      ultimoRival = { seg, parte: e.parte, x: xm(e) };
      const b = bloqueDeX(xm(e));
      sin[b].rival += 1;
      if (previo && (previo.parte !== e.parte || seg - previo.seg > VENTANA_S)) cierraPosesion();
      if (previo) {
        const d = seg - previo.seg;
        sin[previo.b].segundos = (sin[previo.b].segundos ?? 0) + d;
        posesion.push([previo.b, d]);
      }
      previo = { seg, parte: e.parte, b };
      continue;
    }
    if (e.lado === lado && cuenta(e, "con")) cierraPosesion();
    if (e.lado !== lado || !cuenta(e, "sin") || !suyos(e) || esPortero(e.jugador)) continue;
    if (!ultimoRival || ultimoRival.parte !== e.parte || seg - ultimoRival.seg > VENTANA_S) continue;
    const b = bloqueDeX(ultimoRival.x);
    sin[b].todas.push(Math.round(xm(e)));
    const l = lineaDe.get(e.jugador);
    if (l) sin[b][l].push(Math.round(xm(e)));
  }
  cierraPosesion();

  const jugadores: JugadorUb[] = conSitio.map((q) => ({
    id: q.id,
    linea: lineaDe.get(q.id)!,
    x: Math.round(q.x * 10) / 10,
    y: Math.round(q.y * 10) / 10,
    n: q.n,
    base: base.some((b) => b.id === q.id),
    entre: entre.filter((r) => r[2] === q.id).length,
    ...(firme.has(q.id) ? {} : { poca: true }),
    ...(alturaDe.has(q.id) ? { altura: alturaDe.get(q.id) } : {}),
  }));

  return {
    partidos: 1,
    con: {
      base: Number.isFinite(baseX) ? [{ x: baseX, ancho: ysBase.length >= 2 ? Math.max(...ysBase) - Math.min(...ysBase) : null, n: base.length, peso }] : [],
      entre,
      enCampoRival,
      zonas: [zona],
      punta: pesoArriba ? [{ x: arriba.reduce((a, q) => a + q.x * q.n, 0) / pesoArriba, peso: pesoArriba }] : [],
      alturas: xsAlt.every(Number.isFinite)
        ? [{ x: xsAlt, n: ([1, 2, 3, 4] as Altura[]).map((h) => deAltura(h).length) as [number, number, number, number], ancho: ysPrimera.length >= 2 ? Math.max(...ysPrimera) - Math.min(...ysPrimera) : null, peso: conFirme.reduce((a, q) => a + q.n, 0) }]
        : [],
    },
    sin,
    jugadores,
    nombres: Object.fromEntries([...new Set([...conSitio.map((q) => q.id), ...entre.map((r) => r[2])])].map((id) => [id, p.jugadores.get(id)?.nombre ?? ""])),
  };
}

/** Varias estructuras (partidos) en una. Los jugadores, los del primero (el más reciente). */
export function sumaEstructuras(lista: Estructura[]): Estructura | null {
  if (!lista.length) return null;
  const sin = { alto: vacioSin(), medio: vacioSin(), bajo: vacioSin() };
  for (const e of lista)
    for (const b of BLOQUES) {
      sin[b].atras.push(...e.sin[b].atras);
      sin[b].medio.push(...e.sin[b].medio);
      sin[b].arriba.push(...e.sin[b].arriba);
      sin[b].todas.push(...(e.sin[b].todas ?? []));
      sin[b].rival += e.sin[b].rival;
      sin[b].segundos = (sin[b].segundos ?? 0) + (e.sin[b].segundos ?? 0);
      sin[b].tramos!.push(...(e.sin[b].tramos ?? []));
    }
  return {
    partidos: lista.reduce((a, e) => a + e.partidos, 0),
    con: {
      base: lista.flatMap((e) => e.con.base),
      entre: lista.flatMap((e) => e.con.entre),
      enCampoRival: lista.reduce((a, e) => a + e.con.enCampoRival, 0),
      zonas: lista.flatMap((e) => e.con.zonas),
      punta: lista.flatMap((e) => e.con.punta),
      alturas: lista.flatMap((e) => e.con.alturas ?? []),
    },
    sin,
    jugadores: lista[0].jugadores,
    nombres: Object.assign({}, ...lista.map((e) => e.nombres ?? {})),
  };
}

/* ------------------------------------------------------------------ */
/*  LO QUE SE ENSEÑA                                                    */
/* ------------------------------------------------------------------ */

export type LecturaCon = {
  /** 07/12/2026: primera línea, segunda (la base), tercera altura y última altura (m desde su portería). */
  alturas: [number | null, number | null, number | null, number | null];
  /** Cuántos en cada altura (redondeo de la media de partidos). */
  nAlturas: [number | null, number | null, number | null, number | null];
  /** Ancho de la primera línea. */
  anchoPrimera: number | null;
  /** De cada altura a la siguiente (1ª→2ª, 2ª→3ª, 3ª→última) y de la primera a la última. */
  saltos: [number | null, number | null, number | null];
  largoAlturas: number | null;
  base: number | null;
  anchoBase: number | null;
  /** Jugadores en la base (redondeado de la media de partidos): salida de 2, de 3… */
  nBase: number | null;
  zona: [number, number];
  entreX: number | null;
  recepciones: number;
  /** Recepciones entre líneas por partido. */
  porPartido: number;
  /** Parte de las recepciones en campo rival que son entre líneas (0-1). */
  parte: number | null;
  punta: number | null;
  baseEntre: number | null;
  entrePunta: number | null;
  largo: number | null;
  /** Quién recibe entre líneas: id y recepciones. */
  quien: { id: string; n: number }[];
};
export type LecturaBloque = { bloque: Bloque; parte: number; /** Minutos por partido defendiendo en ese bloque, su parte del tiempo (0-1), veces por partido y duración mediana de cada vez (s). Null si el partido se guardó antes del 04/12. */ minutos: number | null; parteTiempo: number | null; veces: number | null; duracion: number | null; /** El equipo entero: mediana y largo (p80 − p20) de sus acciones en ese bloque. */ altura: number | null; largoEquipo: number | null; atras: number | null; medio: number | null; arriba: number | null; atrasMedio: number | null; medioArriba: number | null; largo: number | null; acciones: number; /** Medio y delantera a la misma altura: una sola línea. */ fundidas?: boolean };
export type LecturaSin = { bloques: LecturaBloque[]; total: number };

const pesada = (xs: { x: number; peso: number }[]) => {
  const p = xs.reduce((a, q) => a + q.peso, 0);
  return p ? xs.reduce((a, q) => a + q.x * q.peso, 0) / p : null;
};
const r1 = (v: number | null) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10) / 10);
const positivo = (a: number | null, b: number | null) => (a != null && b != null && b - a > 0 ? r1(b - a) : null);

export function leeCon(e: Estructura): LecturaCon {
  const base = pesada(e.con.base);
  const anchos = e.con.base.map((b) => b.ancho).filter((v): v is number => v != null);
  const zona: [number, number] = [mediana(e.con.zonas.map((z) => z[0])), mediana(e.con.zonas.map((z) => z[1]))];
  const entreX = e.con.entre.length >= 3 ? mediana(e.con.entre.map((r) => r[0])) : null;
  const punta = pesada(e.con.punta);
  const quien = new Map<string, number>();
  for (const r of e.con.entre) quien.set(r[2], (quien.get(r[2]) ?? 0) + 1);
  const alts = e.con.alturas ?? [];
  const pesoAlts = alts.reduce((a, h) => a + h.peso, 0);
  const alturas = [0, 1, 2, 3].map((i) => (pesoAlts ? r1(alts.reduce((a, h) => a + h.x[i] * h.peso, 0) / pesoAlts) : null)) as LecturaCon["alturas"];
  const nAlturas = [0, 1, 2, 3].map((i) => (alts.length ? Math.round(alts.reduce((a, h) => a + h.n[i], 0) / alts.length) : null)) as LecturaCon["nAlturas"];
  const anchosP = alts.map((h) => h.ancho).filter((v): v is number => v != null);
  return {
    alturas,
    nAlturas,
    anchoPrimera: anchosP.length ? r1(mediana(anchosP)) : null,
    saltos: [positivo(alturas[0], alturas[1]), positivo(alturas[1], alturas[2]), positivo(alturas[2], alturas[3])],
    largoAlturas: positivo(alturas[0], alturas[3]),
    base: r1(base),
    anchoBase: anchos.length ? r1(mediana(anchos)) : null,
    nBase: e.con.base.length ? Math.round(e.con.base.reduce((a, b) => a + b.n, 0) / e.con.base.length) : null,
    zona: [r1(zona[0]) ?? ZONA_FIJA[0], r1(zona[1]) ?? ZONA_FIJA[1]],
    entreX: r1(entreX),
    recepciones: e.con.entre.length,
    porPartido: Math.round((e.con.entre.length / Math.max(1, e.partidos)) * 10) / 10,
    parte: e.con.enCampoRival ? e.con.entre.length / e.con.enCampoRival : null,
    punta: r1(punta),
    baseEntre: positivo(base, entreX),
    entrePunta: positivo(entreX, punta),
    largo: positivo(base, punta),
    quien: [...quien.entries()].map(([id, n]) => ({ id, n })).sort((a, b) => b.n - a.n),
  };
}

/** Mínimo de acciones de una línea en un bloque para dar su altura. */
export const MIN_LINEA_BLOQUE = 4;

export function leeSin(e: Estructura): LecturaSin {
  const total = BLOQUES.reduce((a, b) => a + e.sin[b].rival, 0);
  const totalSeg = BLOQUES.reduce((a, b) => a + (e.sin[b].segundos ?? 0), 0);
  const bloques = BLOQUES.map((b) => {
    const s = e.sin[b];
    const h = (xs: number[]) => (xs.length >= MIN_LINEA_BLOQUE ? r1(mediana(xs)) : null);
    const atras = h(s.atras);
    /* Revisión 04/12: si la delantera queda a la altura del medio o por detrás (bloque bajo), es una sola línea. */
    const m0 = h(s.medio);
    const a0 = h(s.arriba);
    const fundidas = m0 != null && a0 != null && a0 <= m0 + 2;
    const medio = fundidas ? h([...s.medio, ...s.arriba]) : m0;
    const arriba = fundidas ? null : a0;
    const atrasMedio = positivo(atras, medio);
    const medioArriba = positivo(medio, arriba);
    const todas = s.todas ?? [];
    const tramos = s.tramos ?? [];
    const conTiempo = totalSeg > 0;
    return {
      bloque: b,
      minutos: conTiempo ? Math.round(((s.segundos ?? 0) / 60 / Math.max(1, e.partidos)) * 10) / 10 : null,
      parteTiempo: conTiempo ? (s.segundos ?? 0) / totalSeg : null,
      veces: conTiempo ? Math.round((tramos.length / Math.max(1, e.partidos)) * 10) / 10 : null,
      duracion: tramos.length ? Math.round(mediana(tramos)) : null,
      parte: total ? s.rival / total : 0,
      altura: todas.length >= 8 ? r1(mediana(todas)) : null,
      largoEquipo: todas.length >= 8 ? r1(percentil(todas, 0.8) - percentil(todas, 0.2)) : null,
      atras,
      medio,
      arriba,
      atrasMedio,
      medioArriba,
      largo: atrasMedio != null && medioArriba != null ? r1(atrasMedio + medioArriba) : null,
      fundidas,
      acciones: s.atras.length + s.medio.length + s.arriba.length,
    };
  });
  return { bloques, total };
}
