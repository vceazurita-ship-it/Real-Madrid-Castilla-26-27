/**
 * LO HABITUAL DE CADA EQUIPO Y LOS DUELOS EN VIVO (28/11/2026).
 *
 * El analista: «en los partidos del Castilla debe estar cruzado con la
 * información de plan de partido y duelos y tendencia y comportamientos de
 * partidos previos para facilitar sacar conclusiones».
 *
 * - huella(): lo que hace un equipo en un partido, contado desde el evento a
 *   evento de Opta igual que el bloque de pases (lib/sala/pases.ts): pases,
 *   progresivos, llegadas al último cuarto, secuencias, por dónde entra al
 *   último tercio y las cinco zonas de los duelos.
 * - habitual(): la media por partido de sus últimos partidos ya jugados (lo
 *   que hace) y la de sus rivales en esos partidos (lo que concede).
 * - duelosEnVivo(): cada duelo de /duelos (lib/duelos.ts, DUELOS) leído en su
 *   zona del campo: lo de hoy contra lo esperado, que es la media entre lo
 *   que suele hacer quien ataca esa zona y lo que suele conceder quien la
 *   defiende, llevada al minuto.
 *
 * Coordenadas de Opta: x, y de 0 a 100 hacia la portería del que hace la
 * acción; y < 33,3 es su banda derecha.
 *
 * Cuentas puras, sin React.
 */

import { mismoJugador } from "@/lib/informe-partido/modelo";
import type { ResumenLineas } from "@/lib/sala/lineas";
import type { PerfilLado } from "@/lib/sala/fuera-de-lo-normal";
import { enArea, minutosJugados, reloj, rotuloJugador, type Lado, type Partido } from "@/lib/sala/modelo";
import { entradasPorTramo } from "@/lib/sala/esteril";
import { robosPorTramo, type RobosTramo } from "@/lib/sala/robos";
import { BLOQUES, ULTIMO_CUARTO, bloqueDe, pasesHasta, secuenciasUltimoCuarto } from "@/lib/sala/pases";

export type Zonas = {
  /** Pases completados que acaban en el último tercio por su banda derecha, más regates ganados ahí. */
  bandaDer: number;
  bandaIzq: number;
  /** Pases completados recibidos entre líneas (x 60-83, por dentro). */
  entreLineas: number;
  /** Pases completados al área y remates desde el área. */
  area: number;
  /** En el tercio medio: pases completados, intentados y recuperaciones. */
  medioOk: number;
  medioInt: number;
  medioRec: number;
};

export type Huella = {
  /** Minutos de reloj que abarca (para llevar la media al minuto). */
  min: number;
  intentos: number;
  ok: number;
  progresivos: number;
  alCuarto: number;
  sec3: number;
  sec3Remate: number;
  /** Entradas al último tercio por carril: [su derecha, centro, su izquierda]. */
  carril: [number, number, number];
  zonas: Zonas;
  /** Llegadas al último cuarto (pases completados) por bloque de 15′. */
  bloques: number[];
  /** Entradas al área (pases y conducciones) por bloque de 15′ (lib/sala/esteril.ts; desde el 12/12/2026, los resúmenes de antes no las traen). */
  entradas?: number[];
  /** Robos por bloque de 15′: cuántos, cuántos en campo contrario y la suma de su x (lib/sala/robos.ts; desde el 12/12/2026, los resúmenes de antes no los traen). */
  rob?: RobosTramo;
};

const RECUPERA = new Set(["BallRecovery", "Interception", "Tackle"]);
const TIROS = new Set(["Goal", "AttemptSaved", "Miss", "Post"]);

/** Lo que hace `lado` en el partido hasta t (por defecto, entero). */
export function huella(p: Partido, lado: Lado, t = Infinity): Huella {
  const hasta = Math.min(t, p.ultimo);
  const pases = pasesHasta(p, hasta).filter((x) => x.lado === lado && !x.saque);
  const ok = pases.filter((x) => x.ok);
  const z: Zonas = { bandaDer: 0, bandaIzq: 0, entreLineas: 0, area: 0, medioOk: 0, medioInt: 0, medioRec: 0 };
  const carril: [number, number, number] = [0, 0, 0];
  const bloques = BLOQUES.map(() => 0);
  for (const x of pases) {
    const medio = x.x >= 33.3 && x.x < 66.7;
    if (medio) z.medioInt++;
    if (!x.ok) continue;
    if (medio) z.medioOk++;
    if (x.fx >= 66.7 && x.fy < 33.3) z.bandaDer++;
    if (x.fx >= 66.7 && x.fy > 66.7) z.bandaIzq++;
    if (x.fx >= 60 && x.fx < 83 && x.fy >= 30 && x.fy <= 70) z.entreLineas++;
    if (enArea(x.fx, x.fy) && !enArea(x.x, x.y)) z.area++;
    if (x.x < 66.7 && x.fx >= 66.7) carril[x.fy < 33.3 ? 0 : x.fy < 66.7 ? 1 : 2]++;
    if (x.fx >= ULTIMO_CUARTO) bloques[bloqueDe(x.parte, x.reloj)]++;
  }
  for (const e of p.eventos) {
    if (e.min > hasta) break;
    if (e.lado !== lado) continue;
    if (e.tipo === "TakeOn" && e.ok && e.x >= 66.7) {
      if (e.y < 33.3) z.bandaDer++;
      else if (e.y > 66.7) z.bandaIzq++;
    }
    if (TIROS.has(e.tipo) && enArea(e.x, e.y)) z.area++;
    if (RECUPERA.has(e.tipo) && e.x >= 33.3 && e.x < 66.7) z.medioRec++;
  }
  const sec = secuenciasUltimoCuarto(p, hasta).filter((s) => s.lado === lado && s.completados >= 3);
  return {
    min: Math.max(1, Math.min(hasta, 95)),
    intentos: pases.length,
    ok: ok.length,
    progresivos: ok.filter((x) => x.progresivo).length,
    alCuarto: ok.filter((x) => x.fx >= ULTIMO_CUARTO).length,
    sec3: sec.length,
    sec3Remate: sec.filter((s) => s.final === "remate" || s.final === "gol").length,
    carril,
    zonas: z,
    bloques,
    entradas: entradasPorTramo(p, lado, hasta),
    rob: robosPorTramo(p, lado, hasta),
  };
}

/** Un partido ya jugado, resumido (lo que se guarda en el aparato: unos cientos de bytes). */
export type ResumenPartido = {
  id: string;
  fecha: string;
  L: string;
  V: string;
  goles: [number, number];
  hL: Huella;
  hV: Huella;
  /** Las líneas de cada equipo (lib/sala/lineas.ts, desde el 30/11/2026; los resúmenes guardados antes no las traen). */
  lin?: { L: ResumenLineas; V: ResumenLineas };
  /** Lo de cada equipo y cada jugador en el partido (lib/sala/fuera-de-lo-normal, desde el 30/12/2026: las alertas del banquillo; los resúmenes de antes no lo traen). */
  per?: { L: PerfilLado; V: PerfilLado };
};

/** Lo habitual de un equipo: lo que hace y lo que concede, por partido, en sus últimos partidos. */
export type Habitual = { equipo: string; n: number; partidos: { rival: string; fecha: string; marcador: string; casa: boolean }[]; hace: Huella; concede: Huella };

const suma = (a: Huella, b: Huella): Huella => ({
  min: a.min + b.min,
  intentos: a.intentos + b.intentos,
  ok: a.ok + b.ok,
  progresivos: a.progresivos + b.progresivos,
  alCuarto: a.alCuarto + b.alCuarto,
  sec3: a.sec3 + b.sec3,
  sec3Remate: a.sec3Remate + b.sec3Remate,
  carril: [a.carril[0] + b.carril[0], a.carril[1] + b.carril[1], a.carril[2] + b.carril[2]],
  zonas: Object.fromEntries(Object.keys(a.zonas).map((k) => [k, a.zonas[k as keyof Zonas] + b.zonas[k as keyof Zonas]])) as Zonas,
  bloques: a.bloques.map((v, i) => v + (b.bloques[i] ?? 0)),
  entradas: a.entradas && b.entradas ? a.entradas.map((v, i) => v + (b.entradas?.[i] ?? 0)) : undefined,
  rob: a.rob && b.rob ? { n: a.rob.n.map((v, i) => v + (b.rob?.n[i] ?? 0)), alto: a.rob.alto.map((v, i) => v + (b.rob?.alto[i] ?? 0)), x: a.rob.x.map((v, i) => v + (b.rob?.x[i] ?? 0)) } : undefined,
});
const escala = (a: Huella, f: number): Huella => ({
  min: a.min * f,
  intentos: a.intentos * f,
  ok: a.ok * f,
  progresivos: a.progresivos * f,
  alCuarto: a.alCuarto * f,
  sec3: a.sec3 * f,
  sec3Remate: a.sec3Remate * f,
  carril: [a.carril[0] * f, a.carril[1] * f, a.carril[2] * f],
  zonas: Object.fromEntries(Object.entries(a.zonas).map(([k, v]) => [k, v * f])) as Zonas,
  bloques: a.bloques.map((v) => v * f),
  entradas: a.entradas?.map((v) => v * f),
  rob: a.rob ? { n: a.rob.n.map((v) => v * f), alto: a.rob.alto.map((v) => v * f), x: a.rob.x.map((v) => v * f) } : undefined,
});
const CERO: Huella = { min: 0, intentos: 0, ok: 0, progresivos: 0, alCuarto: 0, sec3: 0, sec3Remate: 0, carril: [0, 0, 0], zonas: { bandaDer: 0, bandaIzq: 0, entreLineas: 0, area: 0, medioOk: 0, medioInt: 0, medioRec: 0 }, bloques: BLOQUES.map(() => 0), entradas: BLOQUES.map(() => 0), rob: { n: BLOQUES.map(() => 0), alto: BLOQUES.map(() => 0), x: BLOQUES.map(() => 0) } };

/** La media por partido de `equipo` (nombre de Opta) en los resúmenes dados. */
export function habitual(equipo: string, lista: ResumenPartido[]): Habitual | null {
  const suyos = lista.filter((r) => r.L === equipo || r.V === equipo);
  if (!suyos.length) return null;
  let hace = CERO, concede = CERO;
  const partidos: Habitual["partidos"] = [];
  for (const r of suyos) {
    const casa = r.L === equipo;
    hace = suma(hace, casa ? r.hL : r.hV);
    concede = suma(concede, casa ? r.hV : r.hL);
    partidos.push({ rival: casa ? r.V : r.L, fecha: r.fecha, marcador: casa ? `${r.goles[0]}-${r.goles[1]}` : `${r.goles[1]}-${r.goles[0]}`, casa });
  }
  const f = 1 / suyos.length;
  const out = { equipo, n: suyos.length, partidos, hace: escala(hace, f), concede: escala(concede, f) };
  /*
  | Entradas y robos llegaron después (12/12/2026): un resumen viejo sin ellos
  | no anula la media; se hace con los partidos que sí los traen.
  */
  for (const lado of ["hace", "concede"] as const) {
    const huellas = suyos.map((r) => ((r.L === equipo) === (lado === "hace") ? r.hL : r.hV));
    const conEntradas = huellas.filter((h) => h.entradas);
    out[lado].entradas = conEntradas.length ? escala(conEntradas.reduce(suma, CERO), 1 / conEntradas.length).entradas : undefined;
    const conRob = huellas.filter((h) => h.rob);
    out[lado].rob = conRob.length ? escala(conRob.reduce(suma, CERO), 1 / conRob.length).rob : undefined;
  }
  return out;
}

/** Lo habitual llevado al minuto t (la media es de un partido de ~95′ de reloj). */
export const alMinuto = (v: number, h: Huella, t: number) => (v * Math.min(t, h.min)) / Math.max(1, h.min);

/* ------------------------------------------------------------------ */
/*  LOS DUELOS EN VIVO                                                 */
/* ------------------------------------------------------------------ */

/**
 * Cómo se mide cada duelo de /duelos en el campo: qué zona y de quién es el balón.
 * 30/11/2026 (jueces: «17 de 34 entradas» frente a «36 llegadas» por la misma banda):
 * aquí la banda cuenta TODO lo que se juega en ella dentro del último tercio (pases
 * buenos que acaban ahí, vengan de donde vengan, y regates ganados); las «entradas
 * al último tercio» de los avisos son sólo los pases que cruzan la raya desde fuera.
 * Cada frase dice cuál de las dos cuenta.
 */
export const ZONA_DUELO: Record<string, { quien: "nuestro" | "suyo" | "los dos"; zona: keyof Zonas | "medio"; que: string }> = {
  "band-lati": { quien: "nuestro", zona: "bandaDer", que: "pases buenos y regates en el último tercio por nuestra derecha" },
  "bani-latd": { quien: "nuestro", zona: "bandaIzq", que: "pases buenos y regates en el último tercio por nuestra izquierda" },
  "del-cen": { quien: "nuestro", zona: "area", que: "balones al área y remates desde ella" },
  "media-piv": { quien: "nuestro", zona: "entreLineas", que: "pases recibidos entre líneas" },
  medio: { quien: "los dos", zona: "medio", que: "pases y recuperaciones en el centro del campo" },
  "piv-media": { quien: "suyo", zona: "entreLineas", que: "lo que reciben entre nuestras líneas" },
  /* Su izquierda es nuestra derecha. */
  "latd-bani": { quien: "suyo", zona: "bandaIzq", que: "pases buenos y regates suyos en el último tercio por nuestra derecha" },
  "lati-band": { quien: "suyo", zona: "bandaDer", que: "pases buenos y regates suyos en el último tercio por nuestra izquierda" },
  "cen-del": { quien: "suyo", zona: "area", que: "sus balones al área y remates desde ella" },
};

export type DueloVivo = {
  clave: string;
  /** Lo de hoy en la zona (nuestro o suyo; en el medio, nuestro % de las acciones). */
  hoy: number;
  /** Lo esperado a este minuto (media de lo que hace quien ataca y lo que concede quien defiende). */
  esperado: number | null;
  /** «gana» = nos va mejor de lo esperado (atacando, más; defendiendo, menos); «pierde», peor. */
  lectura: "gana" | "pierde" | "como" | "pronto" | "sin";
  texto: string;
  /** 07/12/2026 (jueces): la cifra corta, «33 frente a 24,7 esperados» (vacía sin referencia). */
  cifra: string;
};

const pct = (x: number) => `${Math.round(x * 100)} %`;
const uno = (x: number) => x.toLocaleString("es-ES", { maximumFractionDigits: 1 });

/** Cada duelo en su zona, de `nuestro` contra el rival, hasta t. */
/** 28/12/2026 (4.ª ronda, fútbol): con `final`, «se esperaban 32,8» sin «a esta altura» (eso sólo en juego). */
export function duelosEnVivo(p: Partido, nuestro: Lado, t: number, yo: Habitual | null, el: Habitual | null, final = false): DueloVivo[] {
  const rival: Lado = nuestro === "L" ? "V" : "L";
  const hy = huella(p, nuestro, t), he = huella(p, rival, t);
  const pronto = t < 15;
  return Object.entries(ZONA_DUELO).map(([clave, d]) => {
    if (d.zona === "medio") {
      /* El medio: nuestro peso en los pases completados y las recuperaciones del tercio medio, contra nuestro habitual frente a lo que concede el rival. */
      const nos = hy.zonas.medioOk + hy.zonas.medioRec, ellos = he.zonas.medioOk + he.zonas.medioRec;
      const hoy = nos + ellos ? nos / (nos + ellos) : 0.5;
      const ref = yo && el ? (() => {
        const a = yo.hace.zonas.medioOk + yo.hace.zonas.medioRec, b = yo.concede.zonas.medioOk + yo.concede.zonas.medioRec;
        const c = el.concede.zonas.medioOk + el.concede.zonas.medioRec, e = el.hace.zonas.medioOk + el.hace.zonas.medioRec;
        const nuestraParte = a + b ? a / (a + b) : 0.5, suyaConcede = c + e ? c / (c + e) : 0.5;
        return (nuestraParte + suyaConcede) / 2;
      })() : null;
      const dif = ref == null ? 0 : hoy - ref;
      const lectura: DueloVivo["lectura"] = pronto ? "pronto" : ref == null ? "sin" : dif >= 0.05 ? "gana" : dif <= -0.05 ? "pierde" : "como";
      return { clave, hoy, esperado: ref, lectura, texto: `${pct(hoy)} de las acciones del medio son nuestras${ref != null ? ` (se esperaba ${pct(ref)})` : ""}`, cifra: ref != null ? `${pct(hoy)} del medio frente a ${pct(ref)} esperado` : "" };
    }
    const zona = d.zona;
    const atacante = d.quien === "nuestro" ? hy : he;
    const hoy = atacante.zonas[zona];
    const hAt = d.quien === "nuestro" ? yo?.hace : el?.hace;
    const hDef = d.quien === "nuestro" ? el?.concede : yo?.concede;
    const refs = [hAt, hDef].filter((x): x is Huella => !!x).map((h) => alMinuto(h.zonas[zona], h, t));
    const esperado = refs.length ? refs.reduce((a, b) => a + b, 0) / refs.length : null;
    let lectura: DueloVivo["lectura"] = "sin";
    if (pronto) lectura = "pronto";
    else if (esperado != null) {
      const r = esperado > 0.5 ? hoy / esperado : hoy - esperado + 1;
      const mas = r >= 1.25 && hoy - esperado >= 2, menos = r <= 0.75 && esperado - hoy >= 2;
      /* Atacando, más es bueno; defendiendo (lo suyo), más es malo. */
      lectura = mas ? (d.quien === "nuestro" ? "gana" : "pierde") : menos ? (d.quien === "nuestro" ? "pierde" : "gana") : "como";
    }
    return { clave, hoy, esperado, lectura, texto: `${hoy} ${d.que}${esperado != null ? ` (${final ? "" : "a esta altura "}se esperaban ${uno(esperado)})` : ""}`, cifra: esperado != null ? `${hoy} frente a ${uno(esperado)} esperados` : "" };
  });
}

/* ------------------------------------------------------------------ */
/*  QUIÉN ESTÁ EN EL CAMPO                                             */
/* ------------------------------------------------------------------ */

const plano = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/**
 * QUIÉN JUEGA DE VERDAD ESE DUELO (30/11/2026, jueces: salía «Yáñez» de extremo
 * cuando entró en el 67′ por Leiva). El nombre de /duelos (once previsto) se
 * cruza con las fichas de Opta y los cambios hasta el minuto que se ve: el
 * titular que sigue, el que entró por él («Yáñez», nota «entró por Leiva, 67′») o
 * nada si aún no ha salido al campo. Con el rótulo sin ambigüedad de la sala.
 * 27/12/2026 (jueces de la sala): devuelve el nombre y la nota por separado.
 * Antes la frase entera («Meso, por Yáñez desde el 75′») iba como nombre a
 * /individual?nombre=… y a /rivals, y la ficha no casaba. `nombre` es el de
 * Opta (para el enlace), `rotulo` el que se pinta y `nota` va en gris.
 */
export type EnCampo = { nombre: string; rotulo: string; nota: string };
export function enElCampo(p: Partido, lado: Lado, nombre: string, t: number): EnCampo | null {
  const candidatos = [...p.jugadores.values()].filter((j) => j.lado === lado && mismoJugador(j.nombre, nombre));
  if (!candidatos.length) return null;
  const j = candidatos.find((x) => plano(x.nombre) === plano(nombre)) ?? candidatos.find((x) => x.titular || x.minutos > 0) ?? candidatos[0];
  const hayTitulares = [...p.jugadores.values()].some((x) => x.lado === lado && x.titular);
  const sale = p.marcas.find((m) => m.tipo === "cambio" && m.jugador === j.id && m.min <= t);
  const entra = p.marcas.find((m) => m.tipo === "cambio" && m.entra === j.id);
  if (!hayTitulares || j.titular) {
    if (!sale) return { nombre: j.nombre, rotulo: rotuloJugador(p, j.id), nota: "" };
    const otro = sale.entra ? p.jugadores.get(sale.entra) : undefined;
    return otro ? { nombre: otro.nombre, rotulo: rotuloJugador(p, otro.id), nota: `entró por ${rotuloJugador(p, j.id)}, ${reloj(sale.reloj, sale.parte)}` } : null;
  }
  if (entra && entra.min <= t) return { nombre: j.nombre, rotulo: rotuloJugador(p, j.id), nota: `entró en el ${reloj(entra.reloj, entra.parte)}` };
  return null;
}

/**
 * QUIÉN JUGÓ EL DUELO, CON EL PARTIDO ACABADO (28/12/2026, juez de fútbol: la cifra
 * es de todo el partido y la tarjeta enlazaba a quien entró al final, «Meso, 21′»).
 * En directo, lo de siempre (`enElCampo`, con la nota «entró por Yáñez, 75′»).
 * Acabado: si hubo relevo en ese puesto, los dos, el de más minutos primero y
 * cada uno con sus minutos (los de Opta; si no los trae, los del reloj del cambio).
 */
export function enElDuelo(p: Partido, lado: Lado, nombre: string, t: number, final: boolean): (EnCampo & { minutos?: number })[] {
  if (!final) {
    const x = enElCampo(p, lado, nombre, t);
    return x ? [x] : [];
  }
  const candidatos = [...p.jugadores.values()].filter((j) => j.lado === lado && mismoJugador(j.nombre, nombre));
  if (!candidatos.length) return [];
  const j = candidatos.find((x) => plano(x.nombre) === plano(nombre)) ?? candidatos.find((x) => x.titular || x.minutos > 0) ?? candidatos[0];
  const hayTitulares = [...p.jugadores.values()].some((x) => x.lado === lado && x.titular);
  const sale = p.marcas.find((m) => m.tipo === "cambio" && m.jugador === j.id);
  const entra = p.marcas.find((m) => m.tipo === "cambio" && m.entra === j.id);
  /* El relevo: el titular que salió y el que entró por él. */
  const cambio = !hayTitulares || j.titular ? sale : entra;
  const titular = cambio ? p.jugadores.get(cambio.jugador) : !hayTitulares || j.titular ? j : undefined;
  const suplente = cambio?.entra ? p.jugadores.get(cambio.entra) : undefined;
  if (!titular) return [];
  const solo = { nombre: titular.nombre, rotulo: rotuloJugador(p, titular.id), nota: "" };
  if (!cambio || !suplente) return [solo];
  /* 4.ª ronda: la misma cuenta que «Cómo acabaron» (minutosJugados, lib/sala/modelo). */
  const minT = minutosJugados(p, titular, t, true);
  const minS = minutosJugados(p, suplente, t, true);
  return [
    { nombre: titular.nombre, rotulo: rotuloJugador(p, titular.id), nota: `${minT}′`, minutos: minT },
    { nombre: suplente.nombre, rotulo: rotuloJugador(p, suplente.id), nota: `${minS}′`, minutos: minS },
  ].sort((a, b) => b.minutos - a.minutos);
}
