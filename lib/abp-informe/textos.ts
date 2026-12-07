/**
 * INFORME DE ABP OFENSIVO · LOS TITULARES Y EL «QUÉ HACER» (07/12/2026).
 *
 * Cada bloque abre con una conclusión con dato (no una etiqueta) y cierra,
 * sólo si la diferencia es clara y hay muestra, con una orden de campo atada
 * a ese dato. Lo que no tiene dato no se nombra: una función que no tiene qué
 * decir devuelve cadena vacía o lista vacía y el bloque no pinta esa línea.
 *
 * Reglas:
 * - Tasas con su denominador («14 de 61 córners»).
 * - Por debajo de 25 saques (40 para el xG por saque) se dice el recuento con
 *   «muestra corta» y sin puesto.
 * - Frente a las filiales, puesto («3.º de 5»); frente a la categoría,
 *   percentil. Corto frente a directo como estilo de los demás equipos: sin
 *   «mejor» ni «peor»; en lo nuestro, qué rinde más, con los dos datos.
 * - «Diferencia clara» = `diferenciaClara` (intervalos de Wilson que no se
 *   tocan o 12 puntos con muestra en los dos lados). Un percentil «claro» es
 *   P25 o menos, o P75 o más.
 *
 * Puro: sin React.
 */

import type { ClaveMetrica, Informe, Posicion, Tasa } from "@/lib/abp-informe/calcula";
import { metrica, formatoMetrica } from "@/lib/abp-informe/calcula";
import {
  NOMBRE_CAIDA,
  NOMBRE_ZONA_REMATE,
  UMBRALES,
  coma,
  diferenciaClara,
  fechaCorta,
  ordinal,
  pct,
  unoDeCada,
  type ZonaCaida,
} from "@/lib/abp-informe/definiciones";

export type Lectura = { titular: string; queHacer: string[] };

const xg = (v: number) => coma(v, 2);
const xgs = (v: number) => coma(v, 3);
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/** «2.º de 5 filiales y P78 de la categoría» (sólo lo que hay). */
export function textoPosicion(p: Posicion): string {
  if (p.muestraCorta) return "muestra corta";
  const partes: string[] = [];
  if (p.filiales) partes.push(`${ordinal(p.filiales.puesto)} de ${p.filiales.de} filiales`);
  if (p.categoria?.p != null) partes.push(`P${p.categoria.p} de la categoría`);
  return partes.join(" y ");
}

const tasaTexto = (t: Tasa, que: string) => `${t.rematados} de ${plural(t.n, que, `${que}s`)}`;

/** El periodo en palabras: «la temporada (hasta la J14)» o «la J9 contra el Algeciras». */
export function textoPeriodo(inf: Informe): string {
  if (inf.partido) return `J${inf.partido.jornada} · ${inf.partido.rival} (${fechaCorta(inf.partido.fecha)})`;
  return `Temporada · hasta la J${inf.hastaJornada}`;
}

/* ------------------------------------------------------------------ */
/*  1. Veredicto                                                       */
/* ------------------------------------------------------------------ */

export function lecturaVeredicto(inf: Informe): Lectura {
  const t = inf.nuestro.todos;
  if (!t.n) return { titular: "", queHacer: [] };
  const rem = inf.posiciones.pctRematado;
  const xgpp = inf.posiciones.xGPP;
  const goles = t.goles ? `, ${plural(t.goles, "gol", "goles")}` : ", sin gol";
  let titular: string;
  if (inf.partido) {
    titular = `Contra ${inf.partido.rival}: ${plural(t.n, "córner o falta", "córners y faltas")}, ${t.rematados} rematados y ${xg(t.xG)} xG${goles}`;
  } else {
    const pos = textoPosicion(xgpp);
    titular = `${xg(t.xG / Math.max(1, inf.nuestro.partidos))} xG de córner y falta por partido${pos && pos !== "muestra corta" ? ` (${pos})` : ""} y ${t.rematados} de ${t.n} saques rematados${goles}`;
  }
  const queHacer: string[] = [];
  const p = rem.categoria?.p;
  if (!rem.muestraCorta && p != null && rem.categoria) {
    if (p <= 25)
      queHacer.push(
        `Ganar el primer remate: rematamos ${pct(t.pctRematado)} de los saques (${t.rematados} de ${t.n}) y la mediana de la categoría está en ${pct(rem.categoria.mediana)}. Más gente atacando el balón en la zona de caída y bloqueos para liberar al rematador.`,
      );
    else if (p >= 75) queHacer.push(`Sostener lo que funciona: ${pct(t.pctRematado)} de saques rematados, P${p} de la categoría.`);
  }
  return { titular, queHacer };
}

/* ------------------------------------------------------------------ */
/*  2. Corto frente a directo                                          */
/* ------------------------------------------------------------------ */

export function lecturaCortoDirecto(inf: Informe): Lectura {
  const { corto, directo, corners } = inf.nuestro;
  if (!corners.n) return { titular: "", queHacer: [] };
  const cortoT = corto.n ? `en corto, ${tasaTexto(corto, "córner")} (${pct(corto.pctRematado)})` : "";
  const directoT = directo.n ? `en directo, ${tasaTexto(directo, "córner")} (${pct(directo.pctRematado)})` : "";
  const titular = `Rematamos ${[directoT, cortoT].filter(Boolean).join("; ")}${corners.n < UMBRALES.minTasa ? " · muestra corta" : ""}`;
  const queHacer: string[] = [];
  if (diferenciaClara(corto.rematados, corto.n, directo.rematados, directo.n)) {
    const mejor = corto.pctRematado > directo.pctRematado ? "corto" : "directo";
    const [a, b] = mejor === "corto" ? [corto, directo] : [directo, corto];
    queHacer.push(
      `El córner ${mejor === "corto" ? "en corto" : "directo"} nos da más remate (${pct(a.pctRematado)} frente a ${pct(b.pctRematado)}, ${a.rematados} de ${a.n} y ${b.rematados} de ${b.n}): ${mejor === "corto" ? "darle más peso a la salida en corto y trabajar el segundo pase al área" : "más envíos directos al área y menos salida en corto sin remate"}.`,
    );
  }
  const t100 = (t: Tasa) => (t.n ? (t.transicionesConRemate / t.n) * 100 : 0);
  if (corto.n >= UMBRALES.minTasa && directo.n >= UMBRALES.minTasa && Math.abs(t100(corto) - t100(directo)) >= 8) {
    const peor = t100(corto) > t100(directo) ? "corto" : "directo";
    queHacer.push(`Ojo a la vigilancia tras el córner ${peor === "corto" ? "en corto" : "directo"}: ${coma(Math.max(t100(corto), t100(directo)), 1)} transiciones del rival con remate cada 100 saques.`);
  }
  return { titular, queHacer };
}

/* ------------------------------------------------------------------ */
/*  3. Córner directo: dónde cae                                       */
/* ------------------------------------------------------------------ */

export function lecturaCaida(inf: Informe): Lectura {
  const filas = inf.caidas.filter((f) => f.n > 0);
  const total = filas.reduce((s, f) => s + f.n, 0);
  if (!total) return { titular: "", queHacer: [] };
  const masUsada = [...filas].sort((a, b) => b.n - a.n)[0];
  const xGTotal = filas.reduce((s, f) => s + f.xG, 0);
  const masXG = [...filas].sort((a, b) => b.xG - a.xG)[0];
  const ARTICULO: Record<string, string> = { primerPalo: "el primer palo", areaChica: "el centro del área chica", segundoPalo: "el segundo palo", penalti: "el punto de penalti", frontal: "el frontal" };
  const zona = (k: string) => ARTICULO[k] ?? NOMBRE_CAIDA[k as ZonaCaida].toLowerCase();
  let titular = `El córner directo cae sobre todo en ${zona(masUsada.clave)}: ${masUsada.n} de ${total}`;
  if (xGTotal > 0 && masXG.xG > 0) titular += masXG.clave === masUsada.clave ? `, y de ahí sale el ${pct(masXG.xG / xGTotal)} de su xG` : `; el xG sale más ${`de ${zona(masXG.clave)}`.replace(/^de el /, "del ")} (${pct(masXG.xG / xGTotal)})`;
  const queHacer: string[] = [];
  /* Una zona que remata clara mejor que el resto, con muestra. */
  for (const f of filas) {
    const resto = filas.filter((g) => g !== f);
    const kR = resto.reduce((s, g) => s + g.rematados, 0);
    const nR = resto.reduce((s, g) => s + g.n, 0);
    if (f.n >= UMBRALES.minLado && diferenciaClara(f.rematados, f.n, kR, nR, UMBRALES.minLado) && f.rematados / f.n > kR / Math.max(1, nR)) {
      queHacer.push(`Cargar más balones a ${zona(f.clave)}: rematamos ${f.rematados} de ${f.n} (${pct(f.rematados / f.n)}), por ${pct(kR / Math.max(1, nR))} en el resto.`);
    }
  }
  return { titular, queHacer };
}

/* ------------------------------------------------------------------ */
/*  4. Faltas                                                          */
/* ------------------------------------------------------------------ */

export function lecturaFaltas(inf: Informe): Lectura {
  const { faltas, faltaTiro, faltaCentro, faltaCorta } = inf.nuestro;
  if (!faltas.n) return { titular: "", queHacer: [] };
  const partes = [
    faltaTiro.n ? plural(faltaTiro.n, "tiro directo", "tiros directos") : "",
    faltaCentro.n ? plural(faltaCentro.n, "centro al área", "centros al área") : "",
    faltaCorta.n ? `${faltaCorta.n} en corto` : "",
  ].filter(Boolean);
  let titular = `De ${plural(faltas.n, "falta en campo rival", "faltas en campo rival")}: ${partes.join(", ")}`;
  if (faltaCentro.n && faltaCentro.rematados) titular += `; el centro remata ${unoDeCada(faltaCentro.rematados, faltaCentro.n)}`;
  const queHacer: string[] = [];
  /* El centro de falta frente a la mediana de la categoría, con muestra en los dos lados. */
  const otros = inf.equipos.filter((e) => e.faltaCentro.n >= UMBRALES.minTasa).map((e) => e.faltaCentro.pctRematado).sort((a, b) => a - b);
  if (faltaCentro.n >= UMBRALES.minTasa && otros.length >= 10) {
    const med = otros[Math.floor(otros.length / 2)];
    if (Math.abs(faltaCentro.pctRematado - med) >= 0.12)
      queHacer.push(
        faltaCentro.pctRematado < med
          ? `La falta centrada remata poco (${pct(faltaCentro.pctRematado)}, ${faltaCentro.rematados} de ${faltaCentro.n}; mediana de la categoría ${pct(med)}): trabajar la carrera y el bloqueo de los rematadores.`
          : `La falta centrada es un arma (${pct(faltaCentro.pctRematado)}, ${faltaCentro.rematados} de ${faltaCentro.n}; mediana de la categoría ${pct(med)}): buscar provocar faltas laterales.`,
      );
  }
  return { titular, queHacer };
}

/* ------------------------------------------------------------------ */
/*  5. Remate                                                          */
/* ------------------------------------------------------------------ */

export function lecturaRemate(inf: Informe): Lectura {
  const rs = inf.remates;
  if (!rs.length) return { titular: "", queHacer: [] };
  const xGTotal = rs.reduce((s, r) => s + r.xG, 0);
  const cabeza = rs.filter((r) => r.cuerpo === "Head").length;
  const porZona = new Map<string, { n: number; xG: number }>();
  for (const r of rs) {
    if (!r.zona) continue;
    const z = porZona.get(r.zona) ?? { n: 0, xG: 0 };
    z.n++;
    z.xG += r.xG;
    porZona.set(r.zona, z);
  }
  const top = [...porZona.entries()].sort((a, b) => b[1].xG - a[1].xG)[0];
  const goles = rs.filter((r) => r.gol).length;
  let titular = `${plural(rs.length, "remate", "remates")} de córner y falta, con la segunda jugada${cabeza ? ` (${cabeza} de cabeza)` : ""}: ${xg(xGTotal)} xG${goles ? ` y ${plural(goles, "gol", "goles")}` : ""}`;
  if (top && xGTotal > 0) titular += `; el ${pct(top[1].xG / xGTotal)} del xG, desde ${top[0] === "frontal" ? "el" : "la zona de"} ${top[0] === "penalti" ? "penalti" : NOMBRE_ZONA_REMATE[top[0] as keyof typeof NOMBRE_ZONA_REMATE].toLowerCase()}`;
  const queHacer: string[] = [];
  const lejos = rs.filter((r) => !r.zona || r.zona === "frontal").length;
  if (rs.length >= 12 && lejos / rs.length >= 0.4)
    queHacer.push(`Rematar más cerca: ${lejos} de ${rs.length} remates salen del frontal o de más lejos. Atacar el área pequeña y el punto de penalti con la segunda oleada.`);
  const presion = rs.filter((r) => r.presion === "High").length;
  if (rs.length >= 12 && presion / rs.length >= 0.5) queHacer.push(`Liberar al rematador: ${presion} de ${rs.length} remates con presión alta. Bloqueos y cortinas en la salida de la carrera.`);
  return { titular, queHacer };
}

/* ------------------------------------------------------------------ */
/*  6. Segunda jugada                                                  */
/* ------------------------------------------------------------------ */

export function lecturaSegunda(inf: Informe): Lectura {
  const s = inf.segunda;
  const t = inf.nuestro.todos;
  const pos = inf.posiciones.pctSegunda;
  const partes: string[] = [];
  if (s && s.despejes) partes.push(`Tras ${plural(s.despejes, "despeje", "despejes")} del rival recuperamos ${s.recuperados} en su campo en 10 s${s.conRemate ? ` (${s.conRemate} con remate)` : ""}`);
  if (t.n) partes.push(`${t.segunda} de ${t.n} saques con remate de segunda jugada${pos.muestraCorta ? "" : textoPosicion(pos) ? ` (${textoPosicion(pos)})` : ""}`);
  const queHacer: string[] = [];
  if (s && s.despejes >= UMBRALES.minTasa && s.recuperados / s.despejes < 0.15)
    queHacer.push(`Poblar el rechace: sólo ${s.recuperados} de ${s.despejes} despejes vuelven a ser nuestros en campo rival. Dos jugadores fijos en la frontal y el lateral contrario cerrando por dentro.`);
  else if (!pos.muestraCorta && pos.categoria?.p != null && pos.categoria.p <= 25)
    queHacer.push(`Poco remate de segunda jugada (${pct(t.segunda / Math.max(1, t.n))}, P${pos.categoria.p}): ocupar la frontal para el rechace.`);
  return { titular: partes.join(". "), queHacer };
}

/* ------------------------------------------------------------------ */
/*  7. Coste                                                           */
/* ------------------------------------------------------------------ */

export function lecturaCoste(inf: Informe): Lectura {
  const c = inf.coste;
  const t = c.total;
  if (!t.n) return { titular: "", queHacer: [] };
  const pos = inf.posiciones.transic100;
  let titular =
    t.transicionesConRemate === 0
      ? `Ninguno de nuestros ${t.n} córners y faltas acabó en remate del rival en los 25 s siguientes`
      : `${t.transicionesConRemate} de ${t.n} saques ${t.transicionesConRemate === 1 ? "acabó" : "acabaron"} en remate del rival en 25 s (${xg(t.xGConcedido)} xG en contra${t.golesConcedidos ? `, ${plural(t.golesConcedidos, "gol", "goles")}` : ""})`;
  if (c.rivalCruza && c.conEventos) titular += `; en ${c.rivalCruza} el rival llegó a nuestro campo con el balón`;
  const queHacer: string[] = [];
  if (!pos.muestraCorta && pos.categoria?.p != null && pos.categoria.p <= 25)
    queHacer.push(`Vigilancia: ${coma(pos.valor ?? 0, 1)} transiciones con remate cada 100 saques (P${pos.categoria.p}). Dos jugadores por detrás del balón y uno vigilando al más rápido del rival.`);
  const peor = [...c.porTipo].filter((x) => x.n >= UMBRALES.minTasa).sort((a, b) => b.transiciones / b.n - a.transiciones / a.n)[0];
  if (peor && peor.transiciones >= 3) queHacer.push(`Las transiciones nacen sobre todo de ${peor.tipo === "falta" ? "las faltas" : peor.tipo === "corto" ? "el córner en corto" : "el córner directo"}: ${peor.transiciones} de ${peor.n}.`);
  return { titular, queHacer };
}

/* ------------------------------------------------------------------ */
/*  8. Comparativa                                                     */
/* ------------------------------------------------------------------ */

export function lecturaComparativa(inf: Informe): Lectura {
  const v = inf.posiciones.saquesPP;
  const q = inf.posiciones.xGPorSaque;
  if (v.valor == null) return { titular: "", queHacer: [] };
  const vol = `${formatoMetrica(metrica("saquesPP"), v.valor)} córners y faltas por partido${v.categoria?.mediana != null ? ` (mediana ${coma(v.categoria.mediana, 1)})` : ""}`;
  const cal = q.muestraCorta
    ? `${xgs(q.valor ?? 0)} xG por saque con muestra corta (${q.casos} saques)`
    : `${xgs(q.valor ?? 0)} xG por saque${textoPosicion(q) ? ` (${textoPosicion(q)})` : ""}`;
  const queHacer: string[] = [];
  if (!q.muestraCorta && q.categoria?.p != null && q.categoria.p <= 25 && v.categoria && (v.valor ?? 0) >= v.categoria.mediana)
    queHacer.push(`Sacamos tanto como la media y sacamos poco de cada saque: priorizar la calidad del primer envío y la rutina del rematador sobre el número de saques.`);
  return { titular: `Volumen y calidad: ${vol}; ${cal}`, queHacer };
}

/* ------------------------------------------------------------------ */
/*  9. Evolución                                                       */
/* ------------------------------------------------------------------ */

export function lecturaEvolucion(inf: Informe): Lectura {
  const ev = inf.evolucion;
  if (ev.length < 5) return { titular: "", queHacer: [] };
  const ult = ev.slice(-5);
  const n = ult.reduce((s, p) => s + p.n, 0);
  const x = ult.reduce((s, p) => s + p.xG, 0);
  const t = inf.nuestroTemporada.todos;
  return {
    titular: `Últimos 5 partidos: ${xgs(n ? x / n : 0)} xG por saque (${n} saques), frente a ${xgs(t.xGPorSaque)} de toda la temporada`,
    queHacer: [],
  };
}

/** Todas, en el orden de los bloques. */
export function lecturas(inf: Informe): Record<string, Lectura> {
  return {
    veredicto: lecturaVeredicto(inf),
    cortoDirecto: lecturaCortoDirecto(inf),
    caida: lecturaCaida(inf),
    faltas: lecturaFaltas(inf),
    remate: lecturaRemate(inf),
    segunda: lecturaSegunda(inf),
    coste: lecturaCoste(inf),
    comparativa: lecturaComparativa(inf),
    evolucion: lecturaEvolucion(inf),
  };
}

export type { ClaveMetrica };
