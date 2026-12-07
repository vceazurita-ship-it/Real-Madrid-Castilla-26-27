/**
 * INFORME DE ABP OFENSIVO · LOS TITULARES Y LAS ÓRDENES (07/12/2026).
 *
 * Cada bloque abre con una conclusión con dato (no una etiqueta). Las órdenes
 * («Qué hacer») van todas juntas debajo del veredicto, cada una con verbo,
 * zona y criterio de éxito («Éxito: rematar 1 de cada 5 córners; hoy 6 de
 * 65»), y sólo salen si la diferencia es clara y hay muestra. Lo que no tiene
 * dato no se nombra: sin nada que decir, cadena o lista vacía.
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
 *
 * Puro: sin React.
 */

import type { Informe, Posicion, Tasa } from "@/lib/abp-informe/calcula";
import { NOMBRE_CAIDA, NOMBRE_ZONA_REMATE, UMBRALES, coma, diferenciaClara, fechaCorta, ordinal, pct, unoDeCada, type ZonaCaida, type ZonaRemate } from "@/lib/abp-informe/definiciones";

/** Una orden de campo: qué hacer (verbo, zona) y cómo se sabe que sale. */
export type Orden = { bloque: string; texto: string; exito: string };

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

/* ------------------------------------------------------------------ */
/*  Las órdenes (todas, para debajo del veredicto)                     */
/* ------------------------------------------------------------------ */

function ordenes(inf: Informe): Orden[] {
  const salida: Orden[] = [];
  const r = inf.nuestro;
  const clave = (c: string) => inf.claves.find((k) => k.clave === c);

  /* 1. El primer remate del córner. */
  const cc = clave("pctRematadoCorner");
  if (cc && !cc.pos.muestraCorta) {
    const p = cc.pos.categoria?.p;
    const ref = cc.mediaFiliales ?? cc.pos.categoria?.mediana ?? null;
    if ((p != null && p <= 25) || (ref != null && ref - r.corners.pctRematado >= 0.08)) {
      salida.push({
        bloque: "Veredicto",
        texto: "MD-3 · Atacar el primer contacto: dos rematadores al primer palo y al punto de penalti en cada córner directo, con un bloqueo para liberar al mejor cabeceador",
        exito: `rematar al menos 1 de cada 5 córners (hoy ${r.corners.rematados} de ${r.corners.n}, ${pct(r.corners.pctRematado)}${ref != null ? `; ${cc.mediaFiliales != null ? "filiales" : "mediana de la categoría"} ${pct(ref)}` : ""})`,
      });
    }
  }

  /* 2. Corto frente a directo, si uno rinde claramente más. */
  const { corto, directo } = r;
  const mejorCorto = corto.pctRematado > directo.pctRematado;
  const [a, b] = mejorCorto ? [corto, directo] : [directo, corto];
  if (diferenciaClara(corto.rematados, corto.n, directo.rematados, directo.n) && a.n / Math.max(1, r.corners.n) < 0.6) {
    salida.push({
      bloque: "Corto o directo",
      texto: mejorCorto
        ? "MD-3 · Dar más peso al córner en corto: salida en corto y segundo pase al área desde la frontal del área chica"
        : "MD-3 · Más córner directo al área y menos salida en corto que no acaba en remate",
      exito: `que 6 de cada 10 córners sean ${mejorCorto ? "en corto" : "directos"} (hoy ${a.n} de ${r.corners.n}; rematan ${pct(a.pctRematado)} frente a ${pct(b.pctRematado)})`,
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
        exito: `que al menos 4 de cada 10 córners directos caigan ahí (hoy ${f.n} de ${filas.reduce((s, g) => s + g.n, 0)})`,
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
        exito: `rematar ${pct(med)} de las faltas centradas, la mediana de la categoría (hoy ${fc.rematados} de ${fc.n})`,
      });
  }

  /* 5. Cabeza dentro del área (sin los tiros directos: no salen de un envío). */
  const rs = inf.remates.filter((x) => x.tipoSaque !== "faltaTiro");
  const cabezaCat = inf.equipos.filter((e) => e.rematesSinTiro >= 15).map((e) => e.cabezaDentro / e.rematesSinTiro).sort((x, y) => x - y);
  if (r.rematesSinTiro >= 12 && cabezaCat.length >= 10) {
    const med = cabezaCat[Math.floor(cabezaCat.length / 2)];
    const hoy = r.cabezaDentro / r.rematesSinTiro;
    if (med - hoy >= 0.08)
      salida.push({
        bloque: "Remate",
        texto: "MD-3 · Atacar el balón de cabeza dentro del área: carrera al primer palo y al punto de penalti, no esperar el rechace en la frontal",
        exito: `que ${Math.round(med * 10)} de cada 10 remates sean de cabeza dentro del área, la mediana de la categoría (hoy ${r.cabezaDentro} de ${r.rematesSinTiro}, sin tiros directos de falta)`,
      });
  }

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
    if (med - hoy >= 0.15 && fa.centro.xGPorSaque > fa.corta.xGPorSaque)
      salida.push({
        bloque: "Faltas",
        texto: `MD-3 · Falta a ${UMBRALES.faltaCercaM} m o menos de la portería: centrar al área en vez de jugarla en corto`,
        exito: `centrar ${Math.round(med * 10)} de cada 10, la mediana de la categoría (hoy ${fa.centro.n} de ${nAlto}; centrada da ${x100(fa.centro.xGPorSaque)} xG cada 100 y en corto ${x100(fa.corta.xGPorSaque)})`,
      });
  }

  /* 6. Presión al rematar. */
  const presion = rs.filter((x) => x.presion === "High").length;
  if (rs.length >= 12 && presion / rs.length >= 0.5)
    salida.push({
      bloque: "Remate",
      texto: "MD-3 · Liberar al rematador: bloqueos y cortinas en la salida de la carrera",
      exito: `menos de la mitad de los remates con presión alta (hoy ${presion} de ${rs.length})`,
    });

  /* 7. El rechace. */
  const s = inf.segunda;
  const ps = inf.posiciones.pctSegunda;
  if (s && s.despejes >= UMBRALES.minTasa && s.recuperados / s.despejes < 0.15)
    salida.push({
      bloque: "Segunda jugada",
      texto: "MD-2 · Ocupar el rechace: dos jugadores fijos en la frontal y el lateral contrario cerrando por dentro en cada córner y falta lateral",
      exito: `recuperar en campo rival 1 de cada 5 despejes (hoy ${s.recuperados} de ${s.despejes})`,
    });
  else if (!ps.muestraCorta && ps.categoria?.p != null && ps.categoria.p <= 25)
    salida.push({
      bloque: "Segunda jugada",
      texto: "MD-2 · Ocupar la frontal para el rechace en cada córner y falta lateral",
      exito: `remate de segunda jugada en la mediana de la categoría, ${pct(ps.categoria.mediana)} de los saques (hoy ${pct(ps.valor ?? 0)})`,
    });

  /* 8. La vigilancia. */
  const pt = inf.posiciones.transic100;
  if (!pt.muestraCorta && pt.categoria?.p != null && pt.categoria.p <= 25)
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
    salida.push({
      bloque: B,
      texto: porLado
        ? `Desde la ${fuerte.l}, dos al corto: su córner en corto remata ${fuerte.k} de ${fuerte.n} desde ese lado (${debil.k} de ${debil.n} desde la ${debil.l})`
        : "Salir a la salida en corto: dos jugadores a la zona del corto para que no llegue el segundo pase al área",
      exito: `que su córner en corto no acabe en remate (hoy saca en corto ${r.corto.n} de ${r.corners.n} y remata ${r.corto.rematados})`,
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
  if (!pt.muestraCorta && pt.categoria?.p != null && pt.categoria.p <= 25)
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
  const titular = inf.partido
    ? `${yo(inf, "", `${inf.equipo.nombre} · `)}Contra ${inf.partido.rival}: ${goles}; ${yo(inf, "rematamos", "remata")} ${r.corners.rematados} de ${r.corners.n} córners`
    : `${yo(inf, "", `${inf.equipo.nombre}, `)}${goles}: ${yo(inf, "rematamos", "remata")} el ${pct(r.corners.pctRematado)} de ${yo(inf, "los", "sus")} córners${ref ? `; ${ref}` : ""}`;
  /* Una sola línea gris (comunicación, 07/12/2026): los percentiles ya están en las tarjetas. */
  const xGTotal = t.xG + t.xGSegunda;
  const posicion = [
    t.xGSegunda > 0 ? `${xg(xGTotal)} xG contando rechaces y segundas jugadas (${xg(t.xG)} en la jugada del saque)` : "",
    !inf.partido && inf.partidosMediana && r.partidos !== inf.partidosMediana ? `lleva ${plural(r.partidos, "partido", "partidos")}; la mediana de la categoría, ${inf.partidosMediana}` : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const asunto = `ABP ofensivo${inf.equipo.esCastilla ? "" : ` de ${inf.equipo.nombre}`} · ${textoHasta(inf)}: ${goles}`;
  return { titular, posicion, asunto, queHacer: inf.equipo.esCastilla ? ordenes(inf) : defenderle(inf) };
}

/* ------------------------------------------------------------------ */
/*  2. Corto frente a directo                                          */
/* ------------------------------------------------------------------ */

const tasaTexto = (t: Tasa) => `${t.rematados} de ${plural(t.n, "córner", "córners")}`;

export function lecturaCortoDirecto(inf: Informe): Lectura {
  const { corto, directo, corners } = inf.nuestro;
  if (!corners.n) return VACIA;
  const partes = [directo.n ? `en directo, ${tasaTexto(directo)} (${pct(directo.pctRematado)})` : "", corto.n ? `en corto, ${tasaTexto(corto)} (${pct(corto.pctRematado)})` : ""].filter(Boolean);
  return { titular: `${yo(inf, "Rematamos", `${inf.equipo.nombre} remata`)} ${partes.join("; ")}${corners.n < UMBRALES.minTasa ? " · muestra corta" : ""}`, queHacer: [] };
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
    faltaCorta.n ? `${faltaCorta.n} en corto` : "",
  ].filter(Boolean);
  let titular = `De ${plural(faltas.n, "falta con opción de gol", "faltas con opción de gol")}: ${partes.join(", ")}`;
  if (faltaCentro.n && faltaCentro.rematados) titular += `; el centro remata ${unoDeCada(faltaCentro.rematados, faltaCentro.n)}`;
  const fa = inf.nuestro.faltasAlto;
  if (fa.centro.n + fa.corta.n >= 5) titular += `; a ${UMBRALES.faltaCercaM} m o menos ${yo(inf, "centramos", "centra")} ${fa.centro.n} de ${fa.centro.n + fa.corta.n}`;
  const datos = [
    faltaCentro.n ? `Centro: ${faltaCentro.rematados} de ${faltaCentro.n} rematadas` : "",
    faltaTiro.n ? `tiro directo: ${faltaTiro.aPuerta} de ${faltaTiro.n} a puerta${faltaTiro.goles ? `, ${plural(faltaTiro.goles, "gol", "goles")}` : ""}` : "",
  ].filter(Boolean);
  const nota = `Faltas con opción de gol: tiros directos, centros al área desde ${UMBRALES.faltaCentroMaxM} m o menos de la portería y jugadas en corto desde ${UMBRALES.faltaCortaMaxM} m o menos.${inf.faltasFuera ? ` ${plural(inf.faltasFuera, "falta de más lejos no cuenta", "faltas de más lejos no cuentan")}: reanudan el juego.` : ""}`;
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
  const sinTiro = rs.filter((r) => r.tipoSaque !== "faltaTiro");
  const dentro = sinTiro.filter((r) => r.zona && r.zona !== "frontal").length;
  return { titular, dato: sinTiro.length ? `${dentro} de ${sinTiro.length} remates dentro del área (sin tiros directos de falta)${cabeza ? ` · ${cabeza} de cabeza` : ""}` : "", queHacer: [] };
}

export function lecturaRematadores(inf: Informe): Lectura {
  const rr = inf.rematadores;
  if (!rr.length) return VACIA;
  const top = rr[0];
  return {
    titular: `${plural(rr.length, "jugador se reparte", "jugadores se reparten")} los ${plural(rr.reduce((s, x) => s + x.remates, 0), "remate", "remates")} de ${yo(inf, "nuestro", "su")} balón parado; ${top.tirador} es quien más peligro saca: ${xg(top.xG)} xG en ${plural(top.remates, "remate", "remates")}${top.goles ? ` y ${plural(top.goles, "gol", "goles")}` : ""}`,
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
  if (s && s.despejes) partes.push(`Tras ${plural(s.despejes, "despeje", "despejes")} del rival recuperamos ${s.recuperados} en su campo en 10 s${s.conRemate ? ` (${s.conRemate} con remate)` : ""}`);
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
