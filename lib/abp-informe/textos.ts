/**
 * INFORME DE ABP OFENSIVO · LOS TITULARES Y LAS ÓRDENES (07/12/2026).
 *
 * Cada bloque abre con una conclusión con dato (no una etiqueta). Las órdenes
 * («Qué hacer») van todas juntas debajo del veredicto, cada una con verbo,
 * zona y criterio de éxito en la misma unidad que el dato de hoy y con su
 * referencia («rematar 1 de cada 4 córners, la mediana de la categoría: hoy
 * 11 % (8 de 73) → objetivo 25 %»), y sólo salen si la diferencia es clara y
 * hay muestra. Lo que no tiene dato no se nombra: sin nada que decir, cadena
 * o lista vacía.
 *
 * Reglas:
 * - Tasas con su denominador («14 de 61 córners»).
 * - Por debajo de 25 saques (40 para el xG) se dice el recuento con «muestra
 *   corta» y sin puesto. Un porcentaje de xG de una zona sólo con 5 saques
 *   rematados o más; con menos, el recuento.
 * - Frente a las filiales, puesto («3.º de 5»); frente a la categoría,
 *   «percentil 41» (nunca «P41»). Corto frente a directo en los demás es
 *   estilo: sin «mejor» ni «peor».
 * - «Diferencia clara» = `diferenciaClara` (intervalos de Wilson que no se
 *   tocan o 12 puntos con muestra en los dos lados). Percentil «claro»: 25 o
 *   menos, o 75 o más.
 * - xG en titulares: «xG cada 100 saques» (1,2), no «por saque» (0,012).
 * - Córner y falta por separado (jueces, 07/12/2026): el tiro directo de
 *   falta es remate siempre e inflaba el porcentaje conjunto.
 * - Una orden sólo sale si su criterio de éxito HOY NO se cumple (jueces,
 *   07/12/2026: «más de la mitad dentro del área» ya se cumplía).
 * - EL CORTO, POR CÓMO ACABA (10/12/2026, el analista: «MUY IMPORTANTE en
 *   todo el análisis»): con opta:abp-centros, córner y falta en corto se
 *   leen siempre en dos, «en corto y centro al área» y «en corto sin centro»,
 *   en titulares y órdenes (propias y para defender al rival).
 *
 * Puro: sin React.
 */

import type { Informe, Posicion, Tasa } from "@/lib/abp-informe/calcula";
import { NOMBRE_CAIDA, NOMBRE_ZONA_REMATE, UMBRALES, coma, diferenciaClara, fechaCorta, ordinal, pct, unoDeCada, type ZonaCaida, type ZonaRemate } from "@/lib/abp-informe/definiciones";

/** Una orden de campo: qué hacer (verbo, zona) y cómo se sabe que sale. */
export type Orden = {
  bloque: string;
  texto: string;
  exito: string;
  /** La acción en una frase con su base, para el titular del veredicto (sólo la primera orden del córner). */
  titular?: string;
};

export type Lectura = {
  titular: string;
  /** Línea gris pequeña bajo el titular: puestos y percentiles, o la nota de método. */
  posicion?: string;
  nota?: string;
  /** El recuadro-dato de una línea sobre el campo (bloques 3, 4 y 5). */
  dato?: string;
  /** El titular-asunto de la portada del PDF («ABP ofensivo · hasta la J14: 0 goles en 168 saques»). */
  asunto?: string;
  queHacer: Orden[];
};

const VACIA: Lectura = { titular: "", queHacer: [] };

const xg = (v: number) => coma(v, 2);
/** xG cada 100 saques: «1,2». */
const x100 = (porSaque: number) => coma(porSaque * 100, 1);
const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

/*
| EL EQUIPO DEL INFORME (07/12/2026): con el Castilla, en primera persona
| («rematamos»); con otro equipo, en tercera y con su nombre («Villarreal B
| remata…»), y las órdenes pasan a «Cómo defenderle» (es un rival).
*/
const yo = (inf: Informe, nos: string, el: string) => (inf.equipo.esCastilla ? nos : el);

/** «5.º de 5 filiales · percentil 9 de la categoría» (sólo lo que hay). */
/*
| 07/12/2026 (jueces de datos): primero el percentil, con su relación con la
| mediana, y después el puesto entre filiales; el color (semáforo) sigue al
| percentil. Con menos de 10 aciertos detrás de un porcentaje, «tendencia, no
| dato».
*/
export function textoPosicion(p: Posicion): string {
  if (p.muestraCorta) return "pocos casos para compararla";
  const partes: string[] = [];
  if (p.categoria?.p != null && p.valor != null) {
    const med = p.categoria.mediana;
    const rel = Math.abs(p.valor - med) < 1e-9 ? "en la mediana" : p.valor > med ? "por encima de la mediana" : "por debajo de la mediana";
    partes.push(`percentil ${p.categoria.p} de la categoría (${rel})`);
  }
  if (p.filiales) partes.push(`${ordinal(p.filiales.puesto)} de ${p.filiales.de} filiales`);
  if (p.tendencia && p.aciertos != null) partes.push(`tendencia: pocos casos (${plural(p.aciertos, "caso", "casos")})`);
  return partes.join(" · ");
}

/** «hasta la J15» (Castilla, del calendario) o «hasta su partido 15 (Real Jaén, 06/12)» (otro equipo, por orden). */
export function textoHasta(inf: Informe): string {
  if (inf.partido) return inf.equipo.esCastilla ? `J${inf.partido.jornada}` : `su partido ${inf.partido.jornada} (${inf.partido.rival}, ${fechaCorta(inf.partido.fecha)})`;
  const ult = inf.jornadas.at(-1);
  if (inf.equipo.esCastilla || !ult) return `hasta la J${inf.hastaJornada}`;
  return `hasta su partido ${ult.jornada} (${ult.rival}, ${fechaCorta(ult.fecha)})`;
}

/** El periodo en palabras: «Temporada · hasta la J14» o «J9 · Algeciras (12/10)». */
export function textoPeriodo(inf: Informe): string {
  if (inf.partido) return inf.equipo.esCastilla ? `J${inf.partido.jornada} · ${inf.partido.rival} (${fechaCorta(inf.partido.fecha)})` : `Su partido ${inf.partido.jornada} · ${inf.partido.rival} (${fechaCorta(inf.partido.fecha)})`;
  return `Temporada · ${textoHasta(inf)}`;
}

const ARTICULO: Record<string, string> = { primerPalo: "el primer palo", areaChica: "el área chica", segundoPalo: "el segundo palo", penalti: "el punto de penalti", frontal: "el frontal" };
const conArticulo = (k: string) => ARTICULO[k] ?? (NOMBRE_CAIDA[k as ZonaCaida] ?? NOMBRE_ZONA_REMATE[k as ZonaRemate] ?? k).toLowerCase();

/*
| EL OBJETIVO, EN LA MISMA UNIDAD QUE LA CIFRA DE HOY (jueces, 07/12/2026,
| tarde): «hoy 67 % (8 de 12) → objetivo 80 %», no «centrar 8 de cada 10»
| frente a «hoy 8 de 12». Y el objetivo sale siempre de una referencia dicha
| (la mediana de la categoría o la media de las filiales), nunca a ojo.
| Segunda ronda (07/12/2026, noche): cada objetivo dice de dónde sale y con
| cuántos equipos («→ objetivo 82 %: mediana de la categoría, 40 equipos»);
| los que son un umbral fijo lo dicen («umbral fijo»).
*/
const hoyObjetivo = (k: number, n: number, objetivo: number, fuente: string, dec = 0) => `hoy ${pct(n ? k / n : 0, dec)} (${k} de ${n}) → objetivo ${pct(objetivo, dec)}: ${fuente}`;
const deCategoria = (equipos: number) => `mediana de la categoría, ${equipos} equipos`;
const UMBRAL_FIJO = "umbral fijo de este informe";

/* La mediana de una lista (ya ordenada o no). */
const medianaDe = (xs: number[]) => {
  const o = [...xs].sort((a, b) => a - b);
  if (!o.length) return null;
  const k = Math.floor(o.length / 2);
  return o.length % 2 ? o[k] : (o[k - 1] + o[k]) / 2;
};

/* ------------------------------------------------------------------ */
/*  Las órdenes (todas, para debajo del veredicto)                     */
/* ------------------------------------------------------------------ */

function ordenes(inf: Informe): Orden[] {
  const salida: Orden[] = [];
  const r = inf.nuestro;
  const clave = (c: string) => inf.claves.find((k) => k.clave === c);

  /*
  | 1. EL PRIMER CONTACTO DEL CÓRNER Y EL REMATE DE CABEZA, EN UNA SOLA ORDEN
  | (jueces, 07/12/2026, tarde). Antes eran dos órdenes que pedían lo mismo
  | («primer palo y punto de penalti») y el «primer palo» no lo sostenía el
  | dato (2 córners directos ahí, 0 rematados). Ahora las zonas salen de dónde
  | cae y remata de verdad el córner directo (bloque 3), y cada objetivo, de la
  | mediana de la categoría.
  */
  const cc = clave("pctRematadoCorner");
  let corner: { objetivo: number; filiales: number | null; fuente: string } | null = null;
  if (cc && !cc.pos.muestraCorta) {
    const p = cc.pos.categoria?.p;
    const med = cc.pos.categoria?.mediana ?? null;
    const ref = cc.mediaFiliales ?? med;
    const objetivo = med ?? cc.mediaFiliales;
    if (objetivo != null && objetivo > r.corners.pctRematado && ((p != null && p <= 25) || (ref != null && ref - r.corners.pctRematado >= 0.08)))
      corner = { objetivo, filiales: cc.mediaFiliales, fuente: med != null ? deCategoria(cc.pos.categoria?.n ?? 0) : "media de las otras filiales" };
  }
  const cabezaCat = inf.equipos.filter((e) => e.rematesSinTiro >= 15).map((e) => e.cabezaDentro / e.rematesSinTiro);
  const medCabeza = cabezaCat.length >= 10 ? medianaDe(cabezaCat) : null;
  const cabeza = r.rematesSinTiro >= 12 && medCabeza != null && medCabeza - r.cabezaDentro / r.rematesSinTiro >= 0.08 ? medCabeza : null;
  /* Las zonas del córner directo que rematan (de más rematados a menos, 2 como mucho); sin ninguna, la que más se usa. */
  const filasCaida = inf.caidas.filter((f) => f.n > 0);
  const totalDirecto = filasCaida.reduce((s, f) => s + f.n, 0);
  /* El frontal no es primer contacto: sólo zonas del área. */
  const delArea = filasCaida.filter((f) => f.clave !== "frontal");
  const zonasRemate = [...delArea].filter((f) => f.rematados > 0).sort((a, b) => b.rematados - a.rematados || b.n - a.n).slice(0, 2);
  const zonas = zonasRemate.length ? zonasRemate : [...delArea].sort((a, b) => b.n - a.n).slice(0, 1);
  const zonasTexto = zonas.map((f, i) => `${conArticulo(f.clave)} (${i === 0 ? `${f.n} de ${totalDirecto}` : f.n}, ${plural(f.rematados, "rematado", "rematados")})`).join(" y ");
  /*
  | EL REMATADOR, CON NOMBRE (segunda ronda): el que más córners directos ha
  | rematado desde esas zonas en el bloque 3 («Quién ataca cada zona»), con su
  | base y «tendencia» si son menos de 3. Sin nadie, el que más remata de cabeza.
  */
  const claves = new Set(zonas.map((f) => f.clave));
  const atacante = [...inf.atacantes]
    .map((x) => {
      const enZonas = Object.entries(x.porZona).filter(([z]) => claves.has(z as ZonaCaida));
      const n = enZonas.reduce((t, [, v]) => t + (v ?? 0), 0);
      const zona = enZonas.sort((p1, p2) => (p2[1] ?? 0) - (p1[1] ?? 0))[0]?.[0];
      return { x, n, zona };
    })
    .filter((y) => y.n > 0)
    .sort((p1, p2) => p2.n - p1.n || p2.x.corners - p1.x.corners)[0];
  const cabeceador = [...inf.rematadores].filter((x) => x.cabeza > 0).sort((p1, p2) => p2.cabeza - p1.cabeza || p2.xG - p1.xG)[0];
  const liberar = atacante
    ? `liberar a ${atacante.x.tirador} (${plural(atacante.n, "córner directo rematado", "córners directos rematados")}${atacante.zona ? ` desde ${conArticulo(atacante.zona)}` : ""}${atacante.n < MIN_REMATES_TITULAR ? " · tendencia" : ""})`
    : cabeceador
      ? `liberar a ${cabeceador.tirador} (${plural(cabeceador.cabeza, "remate de cabeza", "remates de cabeza")}${cabeceador.cabeza < MIN_REMATES_TITULAR ? " · tendencia" : ""})`
      : "liberar al rematador";
  const exitoCorner = corner
    ? `rematar ${unoDeCada(Math.round(corner.objetivo * 100), 100)} córners: ${hoyObjetivo(r.corners.rematados, r.corners.n, corner.objetivo, corner.fuente)}${corner.filiales != null ? ` (las otras filiales, ${pct(corner.filiales)})` : ""}`
    : "";
  const exitoCabeza = cabeza != null ? `de cabeza dentro del área (sin tiros directos de falta), ${hoyObjetivo(r.cabezaDentro, r.rematesSinTiro, cabeza, deCategoria(cabezaCat.length))}` : "";
  if (corner && zonas.length)
    salida.push({
      bloque: "Veredicto",
      texto: `MD-3 · Atacar el primer contacto donde cae y se remata el córner directo: ${zonasTexto}. Dos rematadores en carrera a ${zonas.length > 1 ? "esas zonas" : "esa zona"} y un bloqueo para ${liberar}${cabeza != null ? "; rematar de cabeza, sin esperar el rechace en el frontal" : ""}`,
      exito: [exitoCorner, exitoCabeza].filter(Boolean).join("; "),
      titular: `Qué atacar en el MD-3: el primer contacto del córner directo en ${zonas.map((f) => conArticulo(f.clave)).join(" y ")}. Hoy rematamos ${r.corners.rematados} de ${r.corners.n} córners (${pct(r.corners.pctRematado)}); ${corner.fuente.startsWith("mediana") ? "la mediana de la categoría" : "las otras filiales"}, el ${pct(corner.objetivo)}`,
    });
  else if (cabeza != null)
    salida.push({
      bloque: "Remate",
      texto: `MD-3 · Atacar el balón de cabeza dentro del área${zonas.length ? `: carrera a ${zonas.map((f) => conArticulo(f.clave)).join(" y ")}` : ""}, sin esperar el rechace en el frontal`,
      exito: `que suba el remate de cabeza dentro del área (sin tiros directos de falta): ${hoyObjetivo(r.cabezaDentro, r.rematesSinTiro, cabeza, deCategoria(cabezaCat.length))}`,
    });

  /* 2. Corto frente a directo, si uno rinde claramente más. */
  const { corto, directo, cortoCentro, cortoSinCentro } = r;
  const partido = inf.hayCentros && corto.n > 0;
  const mejorCorto = corto.pctRematado > directo.pctRematado;
  const [a, b] = mejorCorto ? [corto, directo] : [directo, corto];
  if (diferenciaClara(corto.rematados, corto.n, directo.rematados, directo.n) && a.n / Math.max(1, r.corners.n) < 0.6) {
    /* Con el corto partido, la orden dice QUÉ corto: el que acaba en centro o el que no (el que más remata de los dos). */
    const cortoBueno = partido ? (cortoCentro.pctRematado >= cortoSinCentro.pctRematado ? "centro" : "sinCentro") : null;
    salida.push({
      bloque: "Corto o directo",
      texto: mejorCorto
        ? cortoBueno === "sinCentro"
          ? "MD-3 · Dar más peso al córner en corto jugado sin centro: combinación al pie hasta el remate desde la frontal"
          : "MD-3 · Dar más peso al córner en corto: salida en corto y segundo pase al área desde la frontal del área chica"
        : partido && cortoSinCentro.n > cortoCentro.n
          ? "MD-3 · Más córner directo al área y menos salida en corto que se queda sin centro al área"
          : "MD-3 · Más córner directo al área y menos salida en corto que no acaba en remate",
      exito: `más córners ${mejorCorto ? "en corto" : "directos"}: ${hoyObjetivo(a.n, r.corners.n, 0.6, UMBRAL_FIJO)} (rematan ${pct(a.pctRematado)} frente a ${pct(b.pctRematado)})${
        partido ? `; del corto, con centro al área ${cortoCentro.rematados} de ${cortoCentro.n} rematados y sin centro ${cortoSinCentro.rematados} de ${cortoSinCentro.n}` : ""
      }`,
    });
  }

  /*
  | 2b. EL CORTO: ACABAR EN CENTRO O NO (10/12/2026). Si uno de los dos rinde
  | claramente más y no es ya lo que más se hace, la orden.
  */
  if (partido && diferenciaClara(cortoCentro.rematados, cortoCentro.n, cortoSinCentro.rematados, cortoSinCentro.n, UMBRALES.minLado)) {
    const conCentro = cortoCentro.pctRematado > cortoSinCentro.pctRematado;
    const [bueno, malo] = conCentro ? [cortoCentro, cortoSinCentro] : [cortoSinCentro, cortoCentro];
    const muestra = cortoCentro.n + cortoSinCentro.n < UMBRALES.minTasa ? " · tendencia" : "";
    if (bueno.n / Math.max(1, corto.n) < 0.6)
      salida.push({
        bloque: "Corto o directo",
        texto: conCentro
          ? `MD-3 · El córner en corto, para acabar centrando al área: segundo pase al área y no combinar fuera${muestra}`
          : `MD-3 · El córner en corto, jugado sin centro: buscar el pase atrás o el remate desde la frontal en vez del centro${muestra}`,
        exito: `que más cortos acaben ${conCentro ? "en centro al área" : "sin centro, con remate"}: ${hoyObjetivo(bueno.n, corto.n, 0.6, UMBRAL_FIJO)} (rematan ${pct(bueno.pctRematado)} frente a ${pct(malo.pctRematado)})`,
      });
  }

  /* 3. Una zona de caída que remata claramente mejor. */
  const filas = inf.caidas.filter((f) => f.n > 0);
  for (const f of filas) {
    const resto = filas.filter((g) => g !== f);
    const kR = resto.reduce((s, g) => s + g.rematados, 0);
    const nR = resto.reduce((s, g) => s + g.n, 0);
    if (f.n >= UMBRALES.minLado && diferenciaClara(f.rematados, f.n, kR, nR, UMBRALES.minLado) && f.rematados / f.n > kR / Math.max(1, nR) && f.n / (f.n + nR) < 0.4) {
      salida.push({
        bloque: "Dónde cae",
        texto: `MD-3 · Cargar más córners directos a ${conArticulo(f.clave)}: ahí rematamos ${f.rematados} de ${f.n}`,
        exito: `más córners directos ahí: ${hoyObjetivo(f.n, filas.reduce((s, g) => s + g.n, 0), 0.4, UMBRAL_FIJO)}`,
      });
    }
  }

  /* 4. La falta centrada frente a la categoría. */
  const fc = r.faltaCentro;
  const otros = inf.equipos.filter((e) => e.faltaCentro.n >= UMBRALES.minTasa).map((e) => e.faltaCentro.pctRematado).sort((a, b) => a - b);
  if (fc.n >= UMBRALES.minTasa && otros.length >= 10) {
    const med = otros[Math.floor(otros.length / 2)];
    if (med - fc.pctRematado >= 0.12)
      salida.push({
        bloque: "Faltas",
        texto: "MD-3 · Falta lateral: carrera de los rematadores desde fuera del área y bloqueo al primer defensor de la línea",
        exito: `rematar más faltas centradas: ${hoyObjetivo(fc.rematados, fc.n, med, deCategoria(otros.length))}`,
      });
  }

  /* 5. La cabeza dentro del área va con el primer contacto del córner (orden 1). */
  const rs = inf.remates.filter((x) => x.tipoSaque !== "faltaTiro");

  /* 5b. Falta en el último tercio: centrar en vez de jugar en corto. */
  const fa = r.faltasAlto;
  const nAlto = fa.centro.n + fa.corta.n;
  const centroCat = inf.equipos
    .filter((e) => e.faltasAlto.centro.n + e.faltasAlto.corta.n >= 10)
    .map((e) => e.faltasAlto.centro.n / (e.faltasAlto.centro.n + e.faltasAlto.corta.n))
    .sort((x, y) => x - y);
  if (nAlto >= 10 && centroCat.length >= 10) {
    const med = centroCat[Math.floor(centroCat.length / 2)];
    const hoy = fa.centro.n / nAlto;
    if (med - hoy >= 0.15 && fa.centro.xGPorSaque > fa.corta.xGPorSaque) {
      /* Con menos de 10 por lado, «muestra corta»; con menos de 25 en total, «tendencia» (jueces, 07/12/2026, tarde). */
      const corta = fa.centro.n < UMBRALES.minLado || fa.corta.n < UMBRALES.minLado;
      salida.push({
        bloque: "Faltas",
        texto: `MD-3 · Falta a ${UMBRALES.faltaCercaM} m o menos de la portería: centrar al área en vez de jugarla en corto${nAlto < UMBRALES.minTasa ? ` · tendencia${corta ? `, muestra corta (${fa.centro.n} centradas y ${fa.corta.n} en corto)` : ""}` : ""}`,
        exito: `centrar más: ${hoyObjetivo(fa.centro.n, nAlto, med, deCategoria(centroCat.length))}; centrada da ${x100(fa.centro.xGPorSaque)} xG cada 100 y en corto ${x100(fa.corta.xGPorSaque)}${
          inf.hayCentros && fa.corta.n ? ` (en corto y centro ${x100(fa.cortaCentro.xGPorSaque)}, en corto sin centro ${x100(fa.cortaSinCentro.xGPorSaque)})` : ""
        }`,
      });
    }
  }

  /* 5c. La falta en corto: acabar en centro al área o no (10/12/2026). */
  const { faltaCorta, faltaCortaCentro: fcc, faltaCortaSinCentro: fcs } = r;
  if (inf.hayCentros && faltaCorta.n && diferenciaClara(fcc.rematados, fcc.n, fcs.rematados, fcs.n, UMBRALES.minLado)) {
    const conCentro = fcc.pctRematado > fcs.pctRematado;
    const [bueno, malo] = conCentro ? [fcc, fcs] : [fcs, fcc];
    if (bueno.n / faltaCorta.n < 0.6)
      salida.push({
        bloque: "Faltas",
        texto: conCentro
          ? `MD-3 · La falta jugada en corto, para acabar con un centro al área${fcc.n + fcs.n < UMBRALES.minTasa ? " · tendencia" : ""}`
          : `MD-3 · La falta jugada en corto, sin centro: pared o pase atrás hasta el remate${fcc.n + fcs.n < UMBRALES.minTasa ? " · tendencia" : ""}`,
        exito: `que más faltas en corto acaben ${conCentro ? "en centro al área" : "sin centro, con remate"}: ${hoyObjetivo(bueno.n, faltaCorta.n, 0.6, UMBRAL_FIJO)} (rematan ${pct(bueno.pctRematado)} frente a ${pct(malo.pctRematado)})`,
      });
  }

  /* 6. Presión al rematar. */
  const presion = rs.filter((x) => x.presion === "High").length;
  if (rs.length >= 12 && presion / rs.length >= 0.5)
    salida.push({
      bloque: "Remate",
      texto: "MD-3 · Liberar al rematador: bloqueos y cortinas en la salida de la carrera",
      exito: `menos remates con presión alta: ${hoyObjetivo(presion, rs.length, 0.5, UMBRAL_FIJO)} o menos`,
    });

  /*
  | 7. EL RECHACE (segunda ronda, 07/12/2026, noche: el analista la quiere).
  | La métrica comparable con los 40 equipos es el remate de segunda jugada
  | (Opta): la orden sale siempre que estemos por debajo de su mediana. La
  | tarea es concreta: quién va al rechace en la frontal (los nuestros que ya
  | rematan la segunda jugada o desde el frontal, sin el que saca los
  | córners) y la presión tras el despeje. El «2 de 47» (despejes recuperados
  | en su campo) es dato propio, sin comparación: va como el porqué.
  */
  const s = inf.segunda;
  const ps = inf.posiciones.pctSegunda;
  const medS = ps.categoria?.mediana ?? null;
  if (!ps.muestraCorta && medS != null && ps.valor != null && ps.valor < medS) {
    const sacador = inf.lanzadoresCorner[0]?.lanzador;
    const veces = new Map<string, number>();
    for (const x of inf.remates) if (x.tirador && x.tirador !== sacador && x.tipoSaque !== "faltaTiro" && (x.segundaJugada || x.zona === "frontal")) veces.set(x.tirador, (veces.get(x.tirador) ?? 0) + 1);
    const delRechace = [...veces].sort((p1, p2) => p2[1] - p1[1]).slice(0, 2);
    const quien = delRechace.length
      ? `${delRechace.map(([n2]) => n2).join(" y ")} fijos en la frontal (${delRechace.map(([n2, k]) => `${n2.split(" ").slice(-1)[0]} ${plural(k, "remate", "remates")}`).join(", ")} de rechace o desde el frontal)`
      : "dos jugadores fijos en la frontal";
    salida.push({
      bloque: "Segunda jugada",
      texto: `MD-2 · Rechace: ${quien} y presión tras el despeje: el más cercano sale al balón en los 3 s siguientes y el lateral contrario cierra por dentro${s && s.despejes ? ` (dato propio, sin comparación: recuperamos en su campo ${s.recuperados} de ${s.despejes} despejes del rival)` : ""}`,
      /*
      | 11/12/2026 (jueces, semana3): «de 10,7 % a 11,7 %» con 112 saques no
      | se puede medir en una tarea. Con menos de 2 puntos hasta la mediana,
      | el éxito va con la cifra de la propia tarea (despejes del rival que
      | recuperamos en su campo) y el remate de segunda jugada, como «en la
      | mediana: mantener».
      */
      exito:
        medS - ps.valor < 0.02 && s && s.despejes
          ? `recuperar en su campo más despejes del rival: hoy ${s.recuperados} de ${s.despejes} (dato propio); el remate de segunda jugada ya está en la mediana (${pct(r.todos.n ? r.todos.segunda / r.todos.n : 0, 1)}, ${r.todos.segunda} de ${r.todos.n}, frente a ${pct(medS, 1)} de ${deCategoria(ps.categoria?.n ?? 0).replace(/^mediana de /, "")}): mantenerlo`
          : `más saques con remate de segunda jugada: ${hoyObjetivo(r.todos.segunda, r.todos.n, medS, deCategoria(ps.categoria?.n ?? 0), 1)}`,
    });
  }

  /* 8. La vigilancia (10/12/2026: con la transición medida, la que recibimos haya remate o no, y por dónde nace). */
  const pt = inf.posiciones.transic100;
  const pc = inf.posiciones.contras100;
  const kc = inf.coste.contras;
  if (kc && !pc.muestraCorta && pc.categoria?.p != null && pc.categoria.p <= 25) {
    const roba = kc.porOrigen.robo >= kc.porOrigen.despeje && kc.porOrigen.robo >= kc.porOrigen.portero;
    salida.push({
      bloque: "Coste",
      texto: roba
        ? "MD-3 · Vigilancia: dos jugadores por detrás del balón en cada saque y, en el corto, el pase de seguridad siempre hacia atrás: la mayoría de las transiciones nace de un balón que nos roban"
        : "MD-3 · Vigilancia: dos jugadores por detrás del balón y uno pegado al más rápido del rival en cada saque: la mayoría de las transiciones nace de su despeje o de su portero",
      exito: `menos de ${coma(pc.categoria.mediana, 1)} transiciones del rival cada 100 saques, la mediana (hoy ${coma(pc.valor ?? 0, 1)})`,
    });
  } else if (!kc && !pt.muestraCorta && pt.categoria?.p != null && pt.categoria.p <= 25)
    salida.push({
      bloque: "Coste",
      texto: "MD-3 · Vigilancia: dos jugadores por detrás del balón y uno pegado al más rápido del rival en cada saque",
      exito: `menos de ${coma(pt.categoria.mediana, 1)} transiciones con remate cada 100 saques, la mediana (hoy ${coma(pt.valor ?? 0, 1)})`,
    });

  /* 9. Calidad frente a volumen. */
  const q = inf.posiciones.xGPorSaque;
  const v = inf.posiciones.saquesPP;
  if (!q.muestraCorta && q.categoria?.p != null && q.categoria.p <= 25 && v.categoria && (v.valor ?? 0) >= v.categoria.mediana)
    salida.push({
      bloque: "Comparativa",
      texto: "MD-3 · Calidad antes que número: cada saque con su rutina ensayada y un rematador designado",
      exito: `llegar a ${coma(q.categoria.mediana, 1)} xG cada 100 saques, la mediana (hoy ${coma(q.valor ?? 0, 1)})`,
    });
  return salida;
}

/* ------------------------------------------------------------------ */
/*  Cómo defenderle (otro equipo)                                      */
/* ------------------------------------------------------------------ */

/**
 * Con otro equipo el informe es de un rival: las órdenes son para
 * defenderle. Cada una sale de su dato y con un criterio de éxito que es
 * dejarle por debajo de lo que hace hoy. Sólo lo que de verdad destaca: si no
 * destaca en nada, no hay órdenes.
 */
function defenderle(inf: Informe): Orden[] {
  const salida: Orden[] = [];
  const r = inf.nuestro;
  const B = "Cómo defenderle";
  const cc = inf.claves.find((k) => k.clave === "pctRematadoCorner");
  const med = cc?.pos.categoria?.mediana ?? null;

  /* 1. El córner: la zona por PELIGRO (xG y rematados, con muestra), no por volumen. */
  const caidas = inf.caidas.filter((f) => f.n > 0);
  const totalDir = caidas.reduce((s, f) => s + f.n, 0);
  const xGDir = caidas.reduce((s, f) => s + f.xG, 0);
  const peligro = [...caidas].filter((f) => f.n >= 5 && f.rematados >= 3).sort((a, b) => b.xG - a.xG || b.rematados - a.rematados)[0];
  if (peligro && xGDir > 0 && peligro.xG / xGDir >= 0.4)
    salida.push({
      bloque: B,
      texto: `Cerrar ${conArticulo(peligro.clave)} en su córner directo: ahí caen ${peligro.n} de ${totalDir}, salen ${peligro.rematados} rematados y el ${pct(peligro.xG / xGDir)} de su xG`,
      exito: `que ninguno remate allí (hoy ${peligro.rematados} de ${peligro.n})`,
    });
  else if (cc && !cc.pos.muestraCorta && med != null && r.corners.pctRematado - med >= 0.05)
    salida.push({
      bloque: B,
      texto: "Ganar el primer contacto en su córner: nuestro mejor cabeceador en zona y marca al hombre a sus rematadores",
      exito: `que remate menos de ${pct(med)} de sus córners, la mediana de la categoría (hoy ${r.corners.rematados} de ${r.corners.n}, ${pct(r.corners.pctRematado)})`,
    });

  /* 2. Marcaje al hombre: su rematador de cabeza dentro del área (remates, de cabeza, a puerta, goles). */
  const cabeceador = [...inf.rematadores].filter((x) => x.cabeza >= 2 && x.remates >= 3 && x.zona !== "frontal").sort((a, b) => b.cabeza - a.cabeza || b.aPuerta - a.aPuerta || b.goles - a.goles || b.remates - a.remates)[0];
  if (cabeceador)
    salida.push({
      bloque: B,
      texto: `Marcaje al hombre a ${cabeceador.tirador}, su rematador de cabeza${cabeceador.zona ? ` (ataca ${conArticulo(cabeceador.zona)})` : ""}: ${plural(cabeceador.remates, "remate", "remates")}, ${cabeceador.cabeza} de cabeza, ${cabeceador.aPuerta} a puerta${cabeceador.goles ? `, ${plural(cabeceador.goles, "gol", "goles")}` : ""}`,
      exito: `que no remate (hoy ${plural(cabeceador.remates, "remate", "remates")}, ${xg(cabeceador.xG)} xG)`,
    });

  /* 2b. Quien remata desde el frontal: un hombre para el rechace, no un marcaje. */
  const frontal = [...inf.rematadores].filter((x) => x.zona === "frontal" && x.remates >= 3 && x !== cabeceador).sort((a, b) => b.xG - a.xG)[0];
  if (frontal && frontal.xG >= 0.2)
    salida.push({
      bloque: B,
      texto: `Un hombre en el frontal para el rechace: ${frontal.tirador} remata desde ahí (${plural(frontal.remates, "remate", "remates")}, ${frontal.aPuerta} a puerta, ${xg(frontal.xG)} xG)`,
      exito: `que no remate desde el frontal (hoy ${plural(frontal.remates, "remate", "remates")})`,
    });

  /* 3. Su falta directa, si es su ABP más peligrosa (o le da goles). */
  const ft = r.faltaTiro;
  const tiroCat = inf.equipos.filter((e) => e.faltaTiro.n >= 5).map((e) => e.faltaTiro.xGPorSaque).sort((a, b) => a - b);
  const medTiro = tiroCat.length ? tiroCat[Math.floor(tiroCat.length / 2)] : null;
  const masPeligrosa = ft.xGPorSaque >= Math.max(r.corners.xGPorSaque, r.faltaCentro.xGPorSaque, r.faltaCorta.xGPorSaque);
  if (ft.n >= 5 && (ft.goles > 0 || (medTiro != null && ft.xGPorSaque >= medTiro * 1.2)) && masPeligrosa) {
    const tiradores = [...new Map(inf.acciones.filter((a) => a.tipo === "faltaTiro").map((a) => [a.lanzador, inf.acciones.filter((b) => b.tipo === "faltaTiro" && b.lanzador === a.lanzador).length])).entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([n, k]) => `${n} ${k}`);
    /* El goleador de falta directa, por su nombre (no tiene por qué ser el que más tira). */
    const golesDe = inf.acciones.filter((a) => a.tipo === "faltaTiro").flatMap((a) => a.remates.filter((r2) => r2.gol).map((r2) => r2.tirador));
    const goleadores = [...new Set(golesDe)].map((n) => n.split(" ").slice(-1)[0]).join(" y ");
    salida.push({
      bloque: B,
      texto: `No hacer faltas en el frontal: tira directo (${tiradores.join(", ")}), ${ft.aPuerta} de ${ft.n} a puerta${ft.goles ? ` y ${plural(ft.goles, "gol", "goles")}${goleadores ? ` de ${goleadores}` : ""}` : ""}; ${x100(ft.xGPorSaque)} xG cada 100, su balón parado más peligroso`,
      exito: `ninguna falta en el frontal (hoy ${coma(ft.n / Math.max(1, r.partidos), 1)} tiros directos por partido)`,
    });
  }

  /* 4. Su córner en corto, por lado si un lado concentra el peligro. */
  if (r.corners.n >= UMBRALES.minTasa && r.pctCorto >= 0.35 && r.corto.n >= UMBRALES.minLado) {
    const ladoDe = (l: "derecha" | "izquierda") => {
      const as = inf.acciones.filter((a) => a.tipo === "corto" && a.lado === l);
      return { l, n: as.length, k: as.filter((a) => a.rematado).length };
    };
    const [d, i] = [ladoDe("derecha"), ladoDe("izquierda")];
    const fuerte = [d, i].sort((a, b) => b.k / Math.max(1, b.n) - a.k / Math.max(1, a.n))[0];
    const debil = fuerte === d ? i : d;
    const porLado = fuerte.n >= UMBRALES.minLado && debil.n >= 5 && fuerte.k / fuerte.n - debil.k / Math.max(1, debil.n) >= 0.15;
    /*
    | 10/12/2026: cómo acaba SU corto. Si casi siempre busca el centro, se
    | defiende el área (el segundo pase); si casi nunca, la combinación y el
    | remate desde fuera.
    */
    const pc = r.pctCortoCentro;
    const busca = inf.hayCentros && pc != null ? (pc >= 0.6 ? "centro" : pc <= 0.4 ? "sinCentro" : null) : null;
    const como =
      busca === "centro"
        ? `; su corto acaba en centro al área ${r.cortoCentro.n} de ${r.corto.n} veces: el peligro es el segundo pase, cerrar el área`
        : busca === "sinCentro"
          ? `; su corto casi nunca acaba en centro (${r.cortoCentro.n} de ${r.corto.n}): combina hasta el remate, vigilar la frontal y el pase atrás`
          : "";
    salida.push({
      bloque: B,
      texto: porLado
        ? `Desde la ${fuerte.l}, dos al corto: su córner en corto remata ${fuerte.k} de ${fuerte.n} desde ese lado (${debil.k} de ${debil.n} desde la ${debil.l})${como}`
        : busca === "sinCentro"
          ? `Salir a la salida en corto: dos jugadores a la zona del corto y uno a la frontal${como}`
          : `Salir a la salida en corto: dos jugadores a la zona del corto para que no llegue el segundo pase al área${como}`,
      exito: `que su córner en corto no acabe en remate (hoy saca en corto ${r.corto.n} de ${r.corners.n} y remata ${r.corto.rematados}${
        inf.hayCentros ? `: con centro al área ${r.cortoCentro.rematados} de ${r.cortoCentro.n}, sin centro ${r.cortoSinCentro.rematados} de ${r.cortoSinCentro.n}` : ""
      })`,
    });
  }

  /* 5. Su falta centrada. */
  const fc = r.faltaCentro;
  if (fc.n >= UMBRALES.minLado && fc.pctRematado >= 0.25)
    salida.push({
      bloque: B,
      texto: "No conceder faltas laterales cerca del área: su falta centrada remata mucho",
      exito: `que su falta centrada no acabe en remate (hoy ${fc.rematados} de ${fc.n})`,
    });

  /* 6. Su transición: dónde le hacemos daño nosotros. */
  const pt = inf.posiciones.transic100;
  const pc = inf.posiciones.contras100;
  if (inf.coste.contras && !pc.muestraCorta && pc.categoria?.p != null && pc.categoria.p <= 25)
    salida.push({
      bloque: B,
      texto: "Salir rápido tras ganar el balón en su balón parado: es de los que más transiciones reciben",
      exito: `llegar a su campo tras su saque más de ${coma(pc.valor ?? 0, 1)} veces cada 100 saques, lo que le hacen hoy (mediana ${coma(pc.categoria.mediana, 1)})`,
    });
  else if (!pt.muestraCorta && pt.categoria?.p != null && pt.categoria.p <= 25)
    salida.push({
      bloque: B,
      texto: "Salir rápido tras despejar su balón parado: concede transiciones con remate",
      exito: `rematar en la contra tras su saque más de ${coma(pt.valor ?? 0, 1)} veces cada 100 saques, lo que le hacen hoy (mediana ${coma(pt.categoria.mediana, 1)})`,
    });
  return salida;
}

/* ------------------------------------------------------------------ */
/*  1. Veredicto                                                       */
/* ------------------------------------------------------------------ */

export function lecturaVeredicto(inf: Informe): Lectura {
  const r = inf.nuestro;
  const t = r.todos;
  if (!t.n) return VACIA;
  const cc = inf.claves.find((k) => k.clave === "pctRematadoCorner");
  /* Con gol de segunda jugada, el titular da los dos (que no choque con el bloque de remate). */
  const totalGoles = t.goles + t.golesSegunda;
  const goles = t.golesSegunda
    ? `${plural(totalGoles, "gol", "goles")} en ${t.n} saques (${t.goles} en el saque y ${t.golesSegunda} en segunda jugada)`
    : `${t.goles === 0 ? "0 goles" : plural(t.goles, "gol", "goles")} en ${t.n} saques`;
  const ref = cc?.mediaFiliales != null ? `las filiales, el ${pct(cc.mediaFiliales)}` : cc?.pos.categoria ? `la mediana de la categoría, el ${pct(cc.pos.categoria.mediana)}` : "";
  const queHacer = inf.equipo.esCastilla ? ordenes(inf) : defenderle(inf);
  /* Con orden del córner, el titular es la acción con su base (segunda ronda, comunicación); los goles pasan a la línea gris. */
  const accion = !inf.partido ? queHacer.find((o) => o.titular)?.titular : undefined;
  const titular = accion
    ? accion
    : inf.partido
    ? `${yo(inf, "", `${inf.equipo.nombre} · `)}Contra ${inf.partido.rival}: ${goles}; ${yo(inf, "rematamos", "remata")} ${r.corners.rematados} de ${r.corners.n} córners`
    : `${yo(inf, "", `${inf.equipo.nombre}, `)}${goles}: ${yo(inf, "rematamos", "remata")} el ${pct(r.corners.pctRematado)} de ${yo(inf, "los", "sus")} córners${ref ? `; ${ref}` : ""}`;
  /* Una sola línea gris (comunicación, 07/12/2026): los percentiles ya están en las tarjetas. */
  const xGTotal = t.xG + t.xGSegunda;
  const posicion = [
    accion ? `${goles}` : "",
    t.xGSegunda > 0 ? `${xg(xGTotal)} xG contando rechaces y segundas jugadas (${xg(t.xG)} en la jugada del saque)` : "",
    !inf.partido && inf.partidosMediana && r.partidos !== inf.partidosMediana ? `lleva ${plural(r.partidos, "partido", "partidos")}; la mediana de la categoría, ${inf.partidosMediana}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const asunto = `ABP ofensivo${inf.equipo.esCastilla ? "" : ` de ${inf.equipo.nombre}`} · ${textoHasta(inf)}: ${goles}`;
  return { titular, posicion, asunto, queHacer };
}

/* ------------------------------------------------------------------ */
/*  2. Corto frente a directo                                          */
/* ------------------------------------------------------------------ */

const tasaTexto = (t: Tasa) => `${t.rematados} de ${plural(t.n, "córner", "córners")}`;

export function lecturaCortoDirecto(inf: Informe): Lectura {
  const { corto, directo, corners, cortoCentro, cortoSinCentro } = inf.nuestro;
  if (!corners.n) return VACIA;
  /* 10/12/2026: el corto, por cómo acaba. */
  const cortoTexto =
    inf.hayCentros && corto.n
      ? `en corto y centro al área, ${cortoCentro.rematados} de ${cortoCentro.n}${cortoCentro.n ? ` (${pct(cortoCentro.pctRematado)})` : ""}; en corto sin centro, ${cortoSinCentro.rematados} de ${cortoSinCentro.n}${cortoSinCentro.n ? ` (${pct(cortoSinCentro.pctRematado)})` : ""}`
      : corto.n
        ? `en corto, ${tasaTexto(corto)} (${pct(corto.pctRematado)})`
        : "";
  const partes = [directo.n ? `en directo, ${tasaTexto(directo)} (${pct(directo.pctRematado)})` : "", cortoTexto].filter(Boolean);
  const dato = inf.hayCentros && corto.n ? `De ${plural(corto.n, "córner en corto", "córners en corto")}, ${cortoCentro.n} ${cortoCentro.n === 1 ? "acaba" : "acaban"} en centro al área y ${cortoSinCentro.n} sin centro` : undefined;
  return { titular: `${yo(inf, "Rematamos", `${inf.equipo.nombre} remata`)} ${partes.join("; ")}${corners.n < UMBRALES.minTasa ? " · muestra corta" : ""}`, dato, queHacer: [] };
}

/* ------------------------------------------------------------------ */
/*  3. Córner directo: dónde cae                                       */
/* ------------------------------------------------------------------ */

export function lecturaCaida(inf: Informe): Lectura {
  const filas = inf.caidas.filter((f) => f.n > 0);
  const total = filas.reduce((s, f) => s + f.n, 0);
  if (!total) return VACIA;
  const masUsada = [...filas].sort((a, b) => b.n - a.n)[0];
  const rematados = filas.reduce((s, f) => s + f.rematados, 0);
  const xGTotal = filas.reduce((s, f) => s + f.xG, 0);
  const masXG = [...filas].sort((a, b) => b.xG - a.xG)[0];
  const rival = !inf.equipo.esCastilla;
  let titular: string;
  if (rematados === 0) titular = `El córner directo cae sobre todo en ${conArticulo(masUsada.clave)} (${masUsada.n} de ${total}) y ninguno acabó en remate`;
  else if (masXG.rematados >= 5 && xGTotal > 0) {
    /* Abre con la zona de PELIGRO (más xG), no con la de más volumen (07/12/2026, fútbol). */
    titular = `${yo(inf, "Nuestro", "Su")} peligro, ${conArticulo(masXG.clave)}: ${masXG.n} de ${total} y el ${pct(masXG.xG / xGTotal)} del xG`;
    if (masUsada.clave !== masXG.clave) {
      titular += `; donde más cae, ${conArticulo(masUsada.clave)} (${masUsada.n})${masUsada.rematados / masUsada.n < masXG.rematados / masXG.n ? `, pero ahí remata poco (${masUsada.rematados})` : ""}`;
      if (rival && masUsada.clave === "areaChica" && masUsada.rematados / masUsada.n < 0.2) titular += ": balones al área chica, para el portero";
    }
  } else {
    /* Con menos de 5 rematados en una zona, el recuento y no el porcentaje. */
    const donde = filas.filter((f) => f.rematados > 0).map((f) => `${f.rematados} ${f.rematados === 1 ? "cayó" : "cayeron"} en ${conArticulo(f.clave)}`);
    titular = `El córner directo cae sobre todo en ${conArticulo(masUsada.clave)}: ${masUsada.n} de ${total}; ${plural(rematados, "rematado", "rematados")}: ${donde.join(", ")}`;
  }
  /* El recuadro da los de ESA zona (antes mezclaba el total del directo). */
  return { titular, dato: `${masUsada.n} de ${total} caen en ${conArticulo(masUsada.clave)} · ahí ${plural(masUsada.rematados, "rematado", "rematados")}${masUsada.xG > 0 ? ` · ${xg(masUsada.xG)} xG` : ""}`, queHacer: [] };
}

/* ------------------------------------------------------------------ */
/*  4. Faltas                                                          */
/* ------------------------------------------------------------------ */

export function lecturaFaltas(inf: Informe): Lectura {
  const { faltas, faltaTiro, faltaCentro, faltaCorta } = inf.nuestro;
  if (!faltas.n) return VACIA;
  const partes = [
    faltaTiro.n ? plural(faltaTiro.n, "tiro directo", "tiros directos") : "",
    faltaCentro.n ? plural(faltaCentro.n, "centro al área", "centros al área") : "",
    faltaCorta.n
      ? inf.hayCentros
        ? `${faltaCorta.n} en corto (${inf.nuestro.faltaCortaCentro.n} y centro al área, ${inf.nuestro.faltaCortaSinCentro.n} sin centro)`
        : `${faltaCorta.n} en corto`
      : "",
  ].filter(Boolean);
  let titular = `De ${plural(faltas.n, "falta con opción de gol", "faltas con opción de gol")}: ${partes.join(", ")}`;
  /* Con menos de 25 casos, «tendencia» en el propio titular (jueces, 07/12/2026, tarde): no se da como pauta. */
  const tend = (n: number) => (n < UMBRALES.minTasa ? ` (tendencia: ${plural(n, "caso", "casos")})` : "");
  if (faltaCentro.n && faltaCentro.rematados) titular += `; el centro remata ${unoDeCada(faltaCentro.rematados, faltaCentro.n)}${tend(faltaCentro.n)}`;
  const fa = inf.nuestro.faltasAlto;
  const nAlto = fa.centro.n + fa.corta.n;
  if (nAlto >= 5) titular += `; a ${UMBRALES.faltaCercaM} m o menos ${yo(inf, "centramos", "centra")} ${fa.centro.n} de ${nAlto}${tend(nAlto)}`;
  const { faltaCortaCentro: fcc, faltaCortaSinCentro: fcs } = inf.nuestro;
  const datos = [
    faltaCentro.n ? `Centro: ${faltaCentro.rematados} de ${faltaCentro.n} rematadas` : "",
    inf.hayCentros && fcc.n ? `en corto y centro: ${fcc.rematados} de ${fcc.n}` : "",
    inf.hayCentros && fcs.n ? `en corto sin centro: ${fcs.rematados} de ${fcs.n}` : "",
    faltaTiro.n ? `tiro directo: ${faltaTiro.aPuerta} de ${faltaTiro.n} a puerta${faltaTiro.goles ? `, ${plural(faltaTiro.goles, "gol", "goles")}` : ""}` : "",
  ].filter(Boolean);
  /* Las tres distancias, en una línea y con su porqué (jueces, 07/12/2026, tarde: «45 / 40 / 35 m, ¿por qué tres?»). */
  const nota = `Faltas con opción de gol: los tiros directos; los centros al área desde ${UMBRALES.faltaCentroMaxM} m o menos de la portería y las jugadas en corto desde ${UMBRALES.faltaCortaMaxM} m o menos (más lejos, medido en los 40 equipos, ya casi no acaban en remate). Para decidir entre centrar y jugar en corto se miran las de ${UMBRALES.faltaCercaM} m o menos, donde se dan las dos.${inf.faltasFuera ? ` ${plural(inf.faltasFuera, "falta de más lejos no cuenta", "faltas de más lejos no cuentan")}: reanudan el juego.` : ""}`;
  return { titular, nota, dato: datos.join(" · "), queHacer: [] };
}

/* ------------------------------------------------------------------ */
/*  5. Remate                                                          */
/* ------------------------------------------------------------------ */

export function lecturaRemate(inf: Informe): Lectura {
  const rs = inf.remates;
  if (!rs.length) return VACIA;
  const t = inf.nuestro.todos;
  const xGTotal = rs.reduce((s, r) => s + r.xG, 0);
  const cabeza = rs.filter((r) => r.cuerpo === "Head").length;
  const golesJugada = rs.filter((r) => r.gol && !r.segundaJugada).length;
  const golesSegunda = rs.filter((r) => r.gol && r.segundaJugada).length;
  const goles = golesJugada + golesSegunda ? `; ${[golesJugada ? `${plural(golesJugada, "gol", "goles")} en la jugada del saque` : "", golesSegunda ? `${plural(golesSegunda, "gol", "goles")} en segunda jugada` : ""].filter(Boolean).join(" y ")}` : "";
  const titular = `${plural(rs.length, "remate", "remates")} de córner y falta${cabeza ? ` (${cabeza} de cabeza)` : ""}: ${xg(xGTotal)} xG contando la segunda jugada, ${xg(t.xG)} en la jugada del saque${goles}`;
  /*
  | EL CUADRE (jueces, 07/12/2026, tarde: «40 − 13 = 27, no 26»). Se quitan los
  | remates de las FALTAS de tiro directo, no sólo los tiros: el tiro y su
  | rechace (o su segunda jugada) van con esa falta. Se dice cuántos son.
  */
  const sinTiro = rs.filter((r) => r.tipoSaque !== "faltaTiro");
  const deTiro = rs.length - sinTiro.length;
  const tiros = inf.nuestro.faltaTiro.n;
  const rechaces = Math.max(0, deTiro - tiros);
  const fuera = deTiro
    ? ` (fuera, los ${deTiro} de las faltas de tiro directo: ${plural(tiros, "tiro", "tiros")}${rechaces ? ` y ${plural(rechaces, "remate", "remates")} de su rechace` : ""})`
    : "";
  const dentro = sinTiro.filter((r) => r.zona && r.zona !== "frontal").length;
  return { titular, dato: sinTiro.length ? `${dentro} de ${sinTiro.length} remates dentro del área${fuera}${cabeza ? ` · ${cabeza} de cabeza` : ""}` : "", queHacer: [] };
}

/** Remates para poder citar a un rematador en un titular (con menos, «tendencia»). */
export const MIN_REMATES_TITULAR = 3;

export function lecturaRematadores(inf: Informe): Lectura {
  const rr = inf.rematadores;
  if (!rr.length) return VACIA;
  /*
  | Nunca un jugador con 1 remate en el titular (jueces, 07/12/2026, tarde): el
  | de más xG con 3 remates o más; si nadie llega, el de más remates. El de 1 o
  | 2 remates con más xG va detrás, como tendencia.
  */
  const conMuestra = rr.filter((x) => x.remates >= MIN_REMATES_TITULAR);
  const top = conMuestra.length ? [...conMuestra].sort((a, b) => b.xG - a.xG || b.remates - a.remates)[0] : [...rr].sort((a, b) => b.remates - a.remates || b.xG - a.xG)[0];
  const corto = [...rr].filter((x) => x.remates < MIN_REMATES_TITULAR && x.xG > top.xG).sort((a, b) => b.xG - a.xG)[0];
  const cifra = (x: typeof top) => `${xg(x.xG)} xG en ${plural(x.remates, "remate", "remates")}${x.goles ? ` y ${plural(x.goles, "gol", "goles")}` : ""}`;
  const quien = conMuestra.length ? `${top.tirador} es quien más peligro saca: ${cifra(top)}` : `${top.tirador} es quien más remata: ${cifra(top)}`;
  return {
    titular: `${plural(rr.length, "jugador se reparte", "jugadores se reparten")} los ${plural(rr.reduce((s, x) => s + x.remates, 0), "remate", "remates")} de ${yo(inf, "nuestro", "su")} balón parado; ${quien}${corto ? ` (${corto.tirador}, ${cifra(corto)}: tendencia)` : ""}`,
    queHacer: [],
  };
}

/* ------------------------------------------------------------------ */
/*  6. Segunda jugada                                                  */
/* ------------------------------------------------------------------ */

export function lecturaSegunda(inf: Informe): Lectura {
  const s = inf.segunda;
  const t = inf.nuestro.todos;
  const partes: string[] = [];
  /* La cifra delante, «2 de 47 · 4 %» (jueces, 07/12/2026, tarde). */
  if (s && s.despejes) partes.push(`${s.recuperados} de ${s.despejes} · ${pct(s.recuperados / s.despejes)}: los despejes del rival tras nuestro saque que recuperamos en su campo en 10 s${s.conRemate ? ` (${s.conRemate} ${s.conRemate === 1 ? "acabó" : "acabaron"} en remate)` : ""}`);
  if (t.n) partes.push(`${t.segunda} de ${t.n} saques con remate de segunda jugada`);
  /* El puesto va en el cuerpo del bloque, con la media y la mediana. */
  return { titular: partes.join(". "), queHacer: [] };
}

/* ------------------------------------------------------------------ */
/*  7. Coste                                                           */
/* ------------------------------------------------------------------ */

export function lecturaCoste(inf: Informe): Lectura {
  const c = inf.coste;
  const t = c.total;
  if (!t.n) return VACIA;
  let titular =
    t.transicionesConRemate === 0
      ? `Ninguno de ${yo(inf, "nuestros", "sus")} ${t.n} córners y faltas acabó en remate del rival en los 25 s siguientes`
      : `${t.transicionesConRemate} de ${t.n} saques ${t.transicionesConRemate === 1 ? "acabó" : "acabaron"} en remate del rival en 25 s (${xg(t.xGConcedido)} xG en contra${t.golesConcedidos ? `, ${plural(t.golesConcedidos, "gol", "goles")}` : ""})`;
  if (c.rivalCruza && c.conEventos) titular += `; en ${c.rivalCruza} el rival llegó a nuestro campo con el balón`;
  /* 10/12/2026: medida, la transición se cuenta haya remate o no, y por cómo gana el balón el rival. */
  const k = c.contras;
  if (k && k.medidos) {
    const pc = inf.posiciones.contras100;
    const ref = !pc.muestraCorta && pc.categoria ? `; mediana de la categoría, ${coma(pc.categoria.mediana, 1)}` : "";
    const ORIGEN = { portero: "lo atrapa o lo para su portero", despeje: "lo despeja y gana el rechace", robo: "nos lo roba después" } as const;
    const top = (Object.entries(k.porOrigen) as [keyof typeof ORIGEN, number][]).sort((a, b) => b[1] - a[1])[0];
    titular =
      k.contras === 0
        ? `En ninguno de ${yo(inf, "nuestros", "sus")} ${k.medidos} córners y faltas el rival ganó el balón en juego y llegó a ${yo(inf, "nuestro", "su")} campo`
        : `${yo(inf, "Recibimos", "Recibe")} ${plural(k.contras, "transición", "transiciones")} en ${k.medidos} saques (${coma(k.por100 ?? 0, 1)} cada 100${ref})${top && top[1] > 0 ? `; la más repetida, ${top[1] === k.contras ? "siempre" : `${top[1]} de ${k.contras}`}: ${ORIGEN[top[0]]}` : ""}; ${k.remate === 0 ? "ninguna acabó en remate" : `${k.remate} ${k.remate === 1 ? "acabó" : "acabaron"} en remate${k.gol ? ` (${plural(k.gol, "gol", "goles")})` : ""}`}`;
  }
  return { titular, queHacer: [] };
}

/* ------------------------------------------------------------------ */
/*  8. Comparativa                                                     */
/* ------------------------------------------------------------------ */

export function lecturaComparativa(inf: Informe): Lectura {
  const v = inf.posiciones.saquesPP;
  const q = inf.posiciones.xGPorSaque;
  if (v.valor == null || !v.categoria) return VACIA;
  const masVol = v.valor >= v.categoria.mediana;
  const vol = `${yo(inf, "sacamos", "saca")} ${masVol ? "más" : "menos"} que la mediana (${coma(v.valor, 1)} córners y faltas por partido; mediana ${coma(v.categoria.mediana, 1)})`;
  if (q.valor == null) return { titular: `Volumen: ${vol}`, queHacer: [] };
  const cal = q.muestraCorta
    ? `; ${coma(q.valor, 1)} xG cada 100 saques, con muestra corta (${q.casos} saques)`
    : q.categoria
      ? `y ${q.valor >= q.categoria.mediana ? yo(inf, "sacamos más", "saca más") : yo(inf, "sacamos menos", "saca menos")} de cada saque (${coma(q.valor, 1)} xG cada 100; mediana ${coma(q.categoria.mediana, 1)})`
      : `y ${coma(q.valor, 1)} xG cada 100 saques`;
  return { titular: `${yo(inf, "Frente a la categoría", `${inf.equipo.nombre}, frente a la categoría`)}, ${vol} ${cal}`, queHacer: [] };
}

/* ------------------------------------------------------------------ */
/*  9. Evolución                                                       */
/* ------------------------------------------------------------------ */

/** «· a la baja · tendencia: sólo 5 partidos de muestra» (con menos de 40 saques). */
function tendenciaTexto(ultimo: number, temporada: number, saques: number) {
  const dir = temporada > 0 && Math.abs(ultimo - temporada) / temporada >= 0.15 ? (ultimo > temporada ? " · al alza" : " · a la baja") : " · estable";
  return `${dir}${saques < UMBRALES.minXG ? " · tendencia: sólo 5 partidos de muestra" : ""}`;
}

export function lecturaEvolucion(inf: Informe): Lectura {
  const ev = inf.evolucion;
  if (ev.length < 5) return VACIA;
  const ult = ev.slice(-5);
  const n = ult.reduce((s, p) => s + p.n, 0);
  const x = ult.reduce((s, p) => s + p.xG, 0);
  const t = inf.nuestroTemporada.todos;
  return {
    titular: `Últimos 5 partidos: ${x100(n ? x / n : 0)} xG cada 100 saques (${n} saques), frente a ${x100(t.xGPorSaque)} de toda la temporada${tendenciaTexto(n ? x / n : 0, t.xGPorSaque, n)}`,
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
    rematadores: lecturaRematadores(inf),
    segunda: lecturaSegunda(inf),
    coste: lecturaCoste(inf),
    comparativa: lecturaComparativa(inf),
    evolucion: lecturaEvolucion(inf),
  };
}
