/**
 * EL PARTIDO HASTA UN MINUTO (07/12/2026).
 *
 * El analista: «scroll de minutaje en el campograma de nuestro partido y que se
 * vean los datos hasta ese minuto; por defecto, los del partido completo».
 *
 * Sale del evento a evento de `opta:directo:<partido>` leído con la Sala
 * (`lib/sala/modelo.ts`: `partidoDe`, `cifrasEntre`, `relojDeT`, `inicioParte`),
 * no de una cuenta nueva. Cada cifra se ajusta a la oficial de Opta del
 * partido, de modo que al final da exactamente la de la temporada:
 *
 *  - Lo que Opta da cada 5 minutos (`tramos`: xG, remates, toques en el área,
 *    pases, recuperaciones y recuperaciones altas) suma los tramos cerrados,
 *    que son cifra oficial, y del tramo abierto la parte que ya ha pasado según
 *    los eventos. En cada múltiplo de 5′ es la cifra oficial de ese momento.
 *  - Lo demás que se puede contar en los eventos (goles, a puerta, ocasiones,
 *    centros, córners, pérdidas en campo propio) es lo contado hasta el minuto
 *    por la razón oficial/contado del partido entero (si cuadran, tal cual).
 *  - Las tasas (acierto de pase y en el último tercio, duelos y aéreos
 *    ganados, PPDA, posesión) igual: la tasa de los eventos hasta el minuto,
 *    llevada a la oficial con la misma razón del partido entero.
 *  - Lo que no se puede contar evento a evento (secuencias, balones al hueco,
 *    balones largos…) no se da por minuto: sólo con el partido completo.
 *
 * Con el deslizador al final no se usa nada de esto: se enseñan las cifras
 * oficiales tal cual (`cifrasDelTramo` devuelve null).
 *
 * TRAMOS (07/12/2026, el analista: «que se tenga en cuenta también desde dónde
 * inicio, no sólo se mueva el final»): las cifras de un tramo DESDE → HASTA.
 * Las cuentas son lo acumulado al hasta menos lo acumulado al desde (con el
 * mismo ajuste de arriba, así 1.ª + 2.ª = el partido); las tasas se rehacen con
 * el numerador y el denominador del tramo, y sin muestra no se dan.
 *
 * Cuentas puras, sin React.
 */

import { cifrasEntre, inicioParte, partidoDe, relojDeT, type Cifras, type DocPartido, type Lado, type Partido } from "@/lib/sala/modelo";

type Celda = string | number | boolean | null;
type Fila = Record<string, Celda>;

/** Lo contado en los eventos de cada equipo: lo de la Sala (`Cifras`) y unas pocas cuentas más. */
type Crudas = Cifras & {
  a3: number;
  a3ok: number;
  ocasiones: number;
  recuperaciones: number;
  aereos: number;
  aereosOk: number;
  duelos: number;
  duelosOk: number;
  perdidasD3: number;
};

const REMATES = new Set(["Goal", "AttemptSaved", "Miss", "Post"]);
/** Duelos de Opta en el evento a evento: el aéreo, la entrada (la gana quien entra), el regate y el «Challenge» (el regateado lo pierde). */
const DUELO = new Set(["Aerial", "Tackle", "TakeOn", "Challenge"]);
/** Acciones con las que un equipo se hace con el balón: cortan la jugada del otro (para la ocasión creada). */
const CORTA = new Set(["Pass", "BallRecovery", "Interception", "Clearance", "Tackle", "Pickup", "Claim", "Save", "KeeperPickup"]);

function crudasEntre(p: Partido, desde: number, hasta: number, parte?: number): Record<Lado, Crudas> {
  const c = cifrasEntre(p, desde, hasta, parte);
  const extra = () => ({ a3: 0, a3ok: 0, ocasiones: 0, recuperaciones: 0, aereos: 0, aereosOk: 0, duelos: 0, duelosOk: 0, perdidasD3: 0 });
  const L: Crudas = { ...c.L, ...extra() };
  const V: Crudas = { ...c.V, ...extra() };
  /* El último pase de cada equipo (para la ocasión creada: pase al que remata, en la misma jugada). */
  const ultimoPase: Partial<Record<Lado, { receptor: string; min: number }>> = {};
  for (const e of p.eventos) {
    if (e.min > hasta) break;
    if (parte && e.parte !== parte) continue;
    const dentro = e.min >= desde;
    const yo = e.lado === "L" ? L : V;
    if (e.tipo === "Pass" && !e.saque) {
      if (dentro && e.x >= 66.7) {
        yo.a3++;
        if (e.ok) yo.a3ok++;
      }
      if (dentro && !e.ok && e.x < 33.3) yo.perdidasD3++;
    }
    if (REMATES.has(e.tipo)) {
      const previo = ultimoPase[e.lado];
      if (dentro && previo && previo.receptor && previo.receptor === e.jugador && e.min - previo.min <= 20 / 60) yo.ocasiones++;
      ultimoPase[e.lado] = undefined;
    }
    if (e.tipo === "Pass" && e.ok && e.receptor) ultimoPase[e.lado] = { receptor: e.receptor, min: e.min };
    /* Si el otro equipo se hace con el balón, la jugada se corta. */
    if (CORTA.has(e.tipo)) ultimoPase[e.lado === "L" ? "V" : "L"] = undefined;
    if (!dentro) continue;
    if (e.tipo === "BallRecovery") yo.recuperaciones++;
    if (e.tipo === "Aerial") {
      yo.aereos++;
      if (e.ok) yo.aereosOk++;
    }
    if (DUELO.has(e.tipo)) {
      yo.duelos++;
      if (e.ok && e.tipo !== "Challenge") yo.duelosOk++;
    }
  }
  return { L, V };
}

/** Las marcas del deslizador: goles, cambios y tarjetas. */
export type HitoMinuto = { t: number; lado: Lado; tipo: "gol" | "cambio" | "amarilla" | "roja"; texto: string; reloj: string };

export type Minutaje = {
  p: Partido;
  /** El final, en minutos de tiempo de juego (redondeado arriba): el tope del deslizador. */
  fin: number;
  /** Dónde arranca la 2.ª parte en tiempo de juego (45 + el añadido de la 1.ª); null si no hay 2.ª. */
  segunda: number | null;
  hitos: HitoMinuto[];
  /** Lo contado en todo el partido (la base del ajuste a la cifra oficial). */
  total: Record<Lado, Crudas>;
  /** Los tramos de 5′ de Opta con su ventana en tiempo de juego. */
  tramos: { lado: Lado; parte: number; desde: number; hasta: number; finReal: number; m: Record<string, number | null> }[];
};

/** «67′», «45+2′», «90+4′» de un minuto del deslizador (tiempo de juego). */
export function etiquetaMinuto(m: Minutaje, t: number): string {
  if (t <= 0) return "0′";
  const r = relojDeT(m.p, t);
  if (r.parte === 1 && r.reloj > 45.01) return `45+${Math.ceil(r.reloj - 45 - 0.01)}′`;
  if (r.parte >= 2 && r.reloj > 90.01) return `90+${Math.ceil(r.reloj - 90 - 0.01)}′`;
  return `${Math.round(r.reloj)}′`;
}

export function minutajeDe(doc: DocPartido | null | undefined): Minutaje | null {
  if (!doc?.eventos?.filas?.length) return null;
  const p = partidoDe(doc);
  if (!p || p.eventos.length < 50) return null;
  const ultimo = p.eventos[p.eventos.length - 1].min;
  const fin = Math.ceil(ultimo);
  const haySegunda = p.eventos.some((e) => e.parte === 2);
  const segunda = haySegunda ? inicioParte(p, 2) : null;

  const corto = (id: string) => p.jugadores.get(id)?.corto ?? "";
  const hitos: HitoMinuto[] = [];
  for (const e of p.eventos) {
    if (e.tipo === "Goal" || e.tipo === "GolPropia") hitos.push({ t: e.min, lado: e.lado, tipo: "gol", texto: `Gol · ${corto(e.jugador)}${e.tipo === "GolPropia" ? " (p. p.)" : ""}`, reloj: "" });
  }
  for (const k of p.marcas) {
    const entra = k.entra ? corto(k.entra) : "";
    const texto = k.tipo === "cambio" ? `Cambio · ${entra ? `entra ${entra}, ` : ""}sale ${corto(k.jugador)}` : `${k.tipo === "roja" ? "Roja" : "Amarilla"} · ${corto(k.jugador)}`;
    hitos.push({ t: k.min, lado: k.lado, tipo: k.tipo, texto, reloj: "" });
  }
  hitos.sort((a, b) => a.t - b.t);

  /* El último instante con eventos de cada parte: el final del último tramo de esa parte. */
  const finParte = new Map<number, number>();
  for (const e of p.eventos) finParte.set(e.parte, Math.max(finParte.get(e.parte) ?? 0, e.min));
  const tramos: Minutaje["tramos"] = [];
  const ordenados = [...p.tramos].sort((a, b) => a.parte - b.parte || a.desde - b.desde);
  for (const r of ordenados) {
    const siguiente = ordenados.find((o) => o.lado === r.lado && o.parte === r.parte && o.desde > r.desde);
    const hasta = siguiente ? siguiente.desde : Infinity;
    const finReal = siguiente ? siguiente.desde : (finParte.get(r.parte) ?? r.desde + 5);
    tramos.push({ lado: r.lado, parte: r.parte, desde: r.desde, hasta, finReal, m: r.m });
  }

  const m: Minutaje = { p, fin, segunda, hitos, total: crudasEntre(p, 0, Infinity), tramos };
  for (const h of hitos) h.reloj = etiquetaMinuto(m, h.t);
  return m;
}

/* ------------------------------------------------------------------ */
/*  LAS CIFRAS DE UN TRAMO (DESDE → HASTA)                              */
/* ------------------------------------------------------------------ */

const numero = (v: Celda | undefined): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** De los tramos de 5′ de Opta: los cerrados enteros y, del abierto, la parte que ya pasó según los eventos. */
function porTramos(m: Minutaje, lado: Lado, t: number, clave: string, cruda: (c: Crudas) => number): number | null {
  const suyos = m.tramos.filter((r) => r.lado === lado && r.m[clave] != null);
  if (!suyos.length) return null;
  let v = 0;
  for (const r of suyos) {
    const oficial = r.m[clave] as number;
    if (t >= r.finReal - 1e-9) {
      v += oficial;
      continue;
    }
    if (t <= r.desde) continue;
    /* El tramo abierto: lo contado hasta t entre lo contado en todo el tramo. */
    const entero = cruda(crudasEntre(m.p, r.desde, r.hasta - 1e-9, r.parte)[lado]);
    const hecho = cruda(crudasEntre(m.p, r.desde, t, r.parte)[lado]);
    v += entero > 0 ? (oficial * hecho) / entero : (oficial * (t - r.desde)) / Math.max(1e-6, r.finReal - r.desde);
  }
  return v;
}

/** Lo contado hasta t por la razón oficial / contado del partido entero (si cuadran, lo contado tal cual). */
function ajustado(oficial: number | null, hasta: number, total: number, t: number, fin: number): number | null {
  if (oficial == null) return null;
  if (total > 0) return (oficial * hasta) / total;
  return oficial === 0 ? 0 : (oficial * t) / fin;
}

/**
 * Una tasa (de 0 a 1 o un cociente) con el numerador y el denominador del
 * tramo, llevada a la oficial con la razón del partido entero. Sin muestra
 * (denominador por debajo de `minimo`), null: no se enseña.
 */
function tasa(oficial: number | null, num: number, den: number, numTotal: number, denTotal: number, minimo: number, tope?: number): number | null {
  if (oficial == null || den < Math.max(1, minimo)) return null;
  const ahora = num / den;
  const entera = denTotal > 0 ? numTotal / denTotal : 0;
  const v = entera > 0 ? (ahora * oficial) / entera : ahora;
  return tope != null ? Math.min(tope, v) : v;
}

/**
 * Lo que hace falta de muestra en un tramo para dar una tasa: acierto con 10
 * pases o más, duelos con 6, aéreos con 4 y PPDA con 4 acciones defensivas; la
 * posesión, con 10 pases entre los dos.
 */
export const MUESTRA = { pases: 10, duelos: 6, aereos: 4, defensivas: 4 } as const;

/** Las cifras que se dan por tramo (en el cara a cara y en el campo de Opta). El resto, sólo con el partido completo. */
export const POR_MINUTO = [
  "Goal",
  "GA",
  "ExpG",
  "ExpGAg",
  "ShtIncBl",
  "ShotsAg",
  "SOG",
  "SOGAg",
  "TouchOpBox",
  "PsAtt",
  "Pass%",
  "Ps%InA3rd",
  "Chance",
  "KeyPass",
  "Crosses",
  "Corners",
  "CrnrWon",
  "Recovery",
  "PosWonA3rd",
  "PsLostD3",
  "Poss%",
  "PPDA",
  "Duel%",
  "Aerial%",
] as const;

/** Las que son cuentas (crecen con los minutos): con un tramo, la media se lleva a su duración. */
export const CONTADORES = new Set(["Goal", "GA", "ExpG", "ExpGAg", "ShtIncBl", "ShotsAg", "SOG", "SOGAg", "TouchOpBox", "PsAtt", "Chance", "KeyPass", "Crosses", "Corners", "CrnrWon", "Recovery", "PosWonA3rd", "PsLostD3"]);

/** Las de la pantalla que NO se pueden dar por tramo (se ocultan con el deslizador movido). */
export const SOLO_PARTIDO_COMPLETO = "secuencias que acaban en el último tercio, pases por secuencia, balones al hueco y balones largos";

/**
 * MUESTRA DEL TRAMO (07/12/2026, jueces): con menos de 15 acciones de base en
 * el tramo, la diferencia con la media no se lee como hecho: se atenúa y
 * lleva «tendencia». La base de cada cifra va en la fila del partido como
 * `base:<clave>` (sólo con un tramo elegido): el propio recuento en las
 * cuentas (3 remates, 36 pases), los remates en el xG y los goles, y el
 * denominador en las tasas (pases para el acierto, pases de los dos para la
 * posesión, duelos, aéreos, acciones defensivas para el PPDA).
 */
export const BASE_TRAMO = 15;
export const claveBase = (k: string) => `base:${k}`;

/** ¿Esa cifra de la fila tiene poca base en el tramo? (Sin tramo, la fila no lleva base y nunca es tendencia.) */
export function esTendenciaTramo(fila: Record<string, unknown> | undefined, k: string): boolean {
  const b = fila?.[claveBase(k)];
  return typeof b === "number" && b < BASE_TRAMO;
}

function basesDelTramo(x: Record<Lado, Crudas>, cifras: Record<Lado, Record<string, number | null>>, lado: Lado): Record<string, number> {
  const el: Lado = lado === "L" ? "V" : "L";
  const c = x[lado];
  const r = cifras[lado];
  const o = cifras[el];
  const n = (v: number | null | undefined) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  const out: Record<string, number> = {};
  for (const k of ["TouchOpBox", "PsAtt", "Chance", "KeyPass", "Crosses", "Corners", "CrnrWon", "Recovery", "PosWonA3rd", "PsLostD3"]) out[k] = n(r[k]);
  for (const k of ["Goal", "ExpG", "ShtIncBl", "SOG"]) out[k] = n(r.ShtIncBl);
  for (const k of ["GA", "ExpGAg", "ShotsAg", "SOGAg"]) out[k] = n(o.ShtIncBl);
  out["Pass%"] = c.pases;
  out["Ps%InA3rd"] = c.a3;
  out["Aerial%"] = c.aereos;
  out["Duel%"] = c.duelos;
  out.PPDA = c.defensivas;
  out["Poss%"] = n(r.PsAtt) + n(o.PsAtt);
  return out;
}

/** Las cuentas propias (sin las de en contra, que son las del otro). */
const CUENTAS = ["Goal", "ExpG", "ShtIncBl", "TouchOpBox", "PsAtt", "Recovery", "PosWonA3rd", "SOG", "Chance", "KeyPass", "Crosses", "Corners", "CrnrWon", "PsLostD3"] as const;

/**
 * Lo acumulado de cada cuenta en el minuto t: 0 en el 0′ y la cifra oficial
 * al final. Los enteros, redondeados aquí, para que dos tramos seguidos sumen
 * lo mismo que el tramo entero (1.ª + 2.ª = el partido).
 */
function acumulado(m: Minutaje, t: number, oficial: Record<Lado, Fila>): Record<Lado, Record<string, number | null>> {
  const out: Record<Lado, Record<string, number | null>> = { L: {}, V: {} };
  const c = t > 0 && t < m.fin ? crudasEntre(m.p, 0, t) : null;
  const ent = (v: number | null) => (v == null ? null : Math.round(v));
  for (const lado of ["L", "V"] as Lado[]) {
    const o = oficial[lado];
    const ofi = (k: string) => numero(o[k]);
    const r = out[lado];
    if (t <= 0) {
      for (const k of CUENTAS) r[k] = ofi(k) == null ? null : 0;
      continue;
    }
    if (!c) {
      /* El final: la oficial tal cual (los goles, los del evento a evento si Opta no los da). */
      for (const k of CUENTAS) r[k] = ofi(k);
      if (r.Goal == null) r.Goal = m.total[lado].goles;
      continue;
    }
    const x = c[lado];
    const X = m.total[lado];
    /* Lo que está en los tramos de 5′; sin tramos, lo contado ajustado. */
    const deTramos = (k: string, f: (cc: Crudas) => number, entero: boolean) => {
      const v = porTramos(m, lado, t, k, f) ?? ajustado(ofi(k), f(x), f(X), t, m.fin);
      return entero ? ent(v) : v;
    };
    r.Goal = ofi("Goal") == null ? null : x.goles;
    r.ExpG = deTramos("ExpG", (q) => q.xg, false);
    r.ShtIncBl = deTramos("ShtIncBl", (q) => q.tiros, true);
    r.TouchOpBox = deTramos("TouchOpBox", (q) => q.toquesArea, true);
    r.PsAtt = deTramos("PsAtt", (q) => q.pases, true);
    r.Recovery = deTramos("Recovery", (q) => q.recuperaciones, true);
    r.PosWonA3rd = deTramos("PosWonA3rd", (q) => q.recAltas, true);
    r.SOG = ent(ajustado(ofi("SOG"), x.aPuerta, X.aPuerta, t, m.fin));
    r.Chance = ent(ajustado(ofi("Chance"), x.ocasiones, X.ocasiones, t, m.fin));
    r.KeyPass = ent(ajustado(ofi("KeyPass"), x.ocasiones, X.ocasiones, t, m.fin));
    r.Crosses = ent(ajustado(ofi("Crosses"), x.centros, X.centros, t, m.fin));
    r.Corners = ent(ajustado(ofi("Corners"), x.corners, X.corners, t, m.fin));
    r.CrnrWon = ent(ajustado(ofi("CrnrWon"), x.corners, X.corners, t, m.fin));
    r.PsLostD3 = ent(ajustado(ofi("PsLostD3"), x.perdidasD3, X.perdidasD3, t, m.fin));
  }
  return out;
}

/** El tramo en el partido: desde ≥ 0, hasta ≤ final y al menos un minuto entre los dos. ¿Es el partido completo? */
export function normalizaTramo(m: Minutaje, desde: number | null | undefined, hasta: number | null | undefined) {
  const h = Math.round(Math.min(m.fin, Math.max(1, hasta == null || !Number.isFinite(hasta) ? m.fin : hasta)));
  const d = Math.round(Math.max(0, Math.min(h - 1, desde == null || !Number.isFinite(desde) ? 0 : desde)));
  return { desde: d, hasta: h, completo: d <= 0 && h >= m.fin };
}

/**
 * Las cifras de cada equipo entre dos minutos (tiempo de juego), con las
 * mismas claves que `opta:partidos`. Las cuentas, lo acumulado al HASTA menos
 * lo acumulado al DESDE; las tasas, con el numerador y el denominador del
 * tramo (no restando porcentajes) y sólo con muestra. null si el tramo es el
 * partido completo: entonces mandan las oficiales tal cual.
 */
export function cifrasDelTramo(m: Minutaje, desde: number, hasta: number, oficial: Record<Lado, Fila>): Record<Lado, Record<string, number | null>> | null {
  const t = normalizaTramo(m, desde, hasta);
  if (t.completo) return null;
  const A = acumulado(m, t.hasta, oficial);
  const B = acumulado(m, t.desde, oficial);
  const x = crudasEntre(m.p, t.desde, t.hasta >= m.fin ? Infinity : t.hasta);
  const out: Record<Lado, Record<string, number | null>> = { L: {}, V: {} };
  for (const lado of ["L", "V"] as Lado[]) {
    const r = out[lado];
    for (const k of CUENTAS) {
      const a = A[lado][k];
      const b = B[lado][k];
      r[k] = a == null || b == null ? null : Math.max(0, a - b);
    }
    const o = oficial[lado];
    const ofi = (k: string) => numero(o[k]);
    const c = x[lado];
    const X = m.total[lado];
    r["Pass%"] = tasa(ofi("Pass%"), c.pasesOk, c.pases, X.pasesOk, X.pases, MUESTRA.pases, 1);
    r["Ps%InA3rd"] = tasa(ofi("Ps%InA3rd"), c.a3ok, c.a3, X.a3ok, X.a3, MUESTRA.pases, 1);
    r["Aerial%"] = tasa(ofi("Aerial%"), c.aereosOk, c.aereos, X.aereosOk, X.aereos, MUESTRA.aereos, 1);
    r["Duel%"] = tasa(ofi("Duel%"), c.duelosOk, c.duelos, X.duelosOk, X.duelos, MUESTRA.duelos, 1);
    /* PPDA: pases del rival en su campo por acción defensiva nuestra (lo de la Sala). */
    r.PPDA = tasa(ofi("PPDA"), c.pasesRivalSuCampo, c.defensivas, X.pasesRivalSuCampo, X.defensivas, MUESTRA.defensivas);
  }
  /*
  | Duelos y aéreos: cada uno lo gana uno de los dos, así que, si las oficiales
  | suman el 100 %, el tramo se reparte igual: la parte de los ganados de cada
  | uno en el tramo, con la diferencia del partido entero con la oficial (los
  | dos suman el 100 % también en el tramo).
  */
  const reparte = (k: "Duel%" | "Aerial%", gana: (c: Crudas) => number, minimo: number) => {
    const oL = numero(oficial.L[k]);
    const oV = numero(oficial.V[k]);
    if (oL == null || oV == null || Math.abs(oL + oV - 1) > 0.02) return;
    const gL = gana(x.L), gV = gana(x.V);
    const GL = gana(m.total.L), GV = gana(m.total.V);
    if (gL + gV < minimo || GL + GV <= 0) {
      out.L[k] = null;
      out.V[k] = null;
      return;
    }
    const L = Math.min(1, Math.max(0, gL / (gL + gV) + (oL - GL / (GL + GV))));
    out.L[k] = L;
    out.V[k] = 1 - L;
  };
  reparte("Duel%", (c) => c.duelosOk, MUESTRA.duelos);
  reparte("Aerial%", (c) => c.aereosOk, MUESTRA.aereos);
  /* La posesión: el reparto de los pases del tramo, con la diferencia del partido entero entre ese reparto y la posesión oficial. */
  const pL = numero(oficial.L["Poss%"]);
  const pases = (l: Lado) => out[l].PsAtt ?? 0;
  if (pL != null && pases("L") + pases("V") >= MUESTRA.pases) {
    const reparto = pases("L") / (pases("L") + pases("V"));
    const oL = numero(oficial.L.PsAtt) ?? m.total.L.pases;
    const oV = numero(oficial.V.PsAtt) ?? m.total.V.pases;
    const repartoTotal = oL + oV > 0 ? oL / (oL + oV) : 0.5;
    const L = Math.min(1, Math.max(0, reparto + (pL - repartoTotal)));
    out.L["Poss%"] = L;
    out.V["Poss%"] = 1 - L;
  } else {
    out.L["Poss%"] = null;
    out.V["Poss%"] = null;
  }
  /* Lo de en contra, del otro. */
  for (const [yo, el] of [["L", "V"], ["V", "L"]] as [Lado, Lado][]) {
    out[yo].GA = out[el].Goal;
    out[yo].ExpGAg = out[el].ExpG;
    out[yo].ShotsAg = out[el].ShtIncBl;
    out[yo].SOGAg = out[el].SOG;
  }
  return out;
}

/** Las cifras hasta el minuto t (el tramo 0′ → t). */
export const cifrasAlMinuto = (m: Minutaje, t: number, oficial: Record<Lado, Fila>) => cifrasDelTramo(m, 0, t, oficial);

/** Los goles de cada lado en el tramo (desde, hasta]; con desde en el 0′, también los del 0′. */
export function marcadorEntre(m: Minutaje, desde: number, hasta: number): Record<Lado, number> {
  const g = { L: 0, V: 0 };
  for (const h of m.hitos) if (h.tipo === "gol" && (desde <= 0 ? h.t >= 0 : h.t > desde) && h.t <= hasta) g[h.lado]++;
  return g;
}

/** El marcador hasta t (goles de cada lado). */
export const marcadorAl = (m: Minutaje, t: number) => marcadorEntre(m, 0, t);

/**
 * Las filas de `opta:partidos` con el partido cortado en un tramo: las dos del
 * partido llevan las cifras del tramo (sin las que no se pueden dar por tramo)
 * y las de los otros partidos, sus cuentas en la proporción de la duración del
 * tramo (minutos del tramo / final), para que la media de la raya y del color
 * compare lo mismo. Con el partido completo, las filas tal cual.
 */
export function filasDelTramo<F extends Fila>(filas: F[], partido: string, m: Minutaje, desde: number, hasta: number): F[] {
  const t = normalizaTramo(m, desde, hasta);
  if (t.completo) return filas;
  const del = filas.filter((f) => String(f.partido ?? "") === partido);
  const ladoDe = (f: Fila): Lado | null => (String(f.teamId) === m.p.local.teamId ? "L" : String(f.teamId) === m.p.visitante.teamId ? "V" : null);
  const oficial: Partial<Record<Lado, Fila>> = {};
  for (const f of del) {
    const l = ladoDe(f);
    if (l) oficial[l] = f;
  }
  if (!oficial.L || !oficial.V) return filas;
  const cifras = cifrasDelTramo(m, t.desde, t.hasta, { L: oficial.L, V: oficial.V });
  if (!cifras) return filas;
  const parte = Math.max(0, Math.min(1, (t.hasta - t.desde) / m.fin));
  /* La base de cada cifra en el tramo (para la «tendencia»). */
  const crudas = crudasEntre(m.p, t.desde, t.hasta >= m.fin ? Infinity : t.hasta);
  return filas.map((f) => {
    if (String(f.partido ?? "") === partido) {
      const l = ladoDe(f);
      if (!l) return f;
      const nueva: Fila = { partido: f.partido, fecha: f.fecha ?? null, teamId: f.teamId, equipo: f.equipo ?? null };
      for (const k of POR_MINUTO) if (k in f && cifras[l][k] != null) nueva[k] = cifras[l][k];
      const bases = basesDelTramo(crudas, cifras, l);
      for (const k of Object.keys(bases)) if (k in nueva) nueva[claveBase(k)] = bases[k];
      return nueva as F;
    }
    const escalada: Fila = { ...f };
    for (const k of CONTADORES) {
      const v = numero(f[k]);
      if (v != null) escalada[k] = v * parte;
    }
    return escalada as F;
  });
}

/** Las filas hasta el minuto t (el tramo 0′ → t). */
export const filasAlMinuto = <F extends Fila>(filas: F[], partido: string, m: Minutaje, t: number) => filasDelTramo(filas, partido, m, 0, t);
