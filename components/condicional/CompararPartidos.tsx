"use client";

/*
|--------------------------------------------------------------------------
| PARTIDOS: COMPARAR LOS PARTIDOS DE LA TEMPORADA (16/12/2026)
|--------------------------------------------------------------------------
|
| El analista: «crea una subsección de comparación de partidos super completa y
| clara dentro del área de condicional».
|
| Cinco bloques, de lo general a lo concreto:
|   1. La temporada, jornada a jornada: una métrica (a elegir) en cada partido,
|      con el resultado en el color del punto, la media y el partido abierto.
|   2. La tabla: todos los partidos con sus cifras, ordenable por cualquier
|      columna, cada cifra marcada si se separa de la media (▲/▼) y con casilla
|      para llevarlo al cara a cara.
|   3. Cara a cara: de 2 a 4 partidos, métrica a métrica con barras, sus fases del
|      juego y lo que más los separa, dicho en una frase.
|   4. Según el resultado y el campo: la media de ganados, empatados y perdidos, y
|      de casa y fuera, frente a la de todos.
|   5. De dónde sale cada cifra.
|
| Datos: SÓLO el índice (condicional:indice, fila.comparativa, ≈1,5 KB por
| partido, lib/condicional-partidos.ts): nada de bajar los partidos enteros.
| Población: jugadores de campo con GPS fiable; por minuto = metros totales entre
| minutos totales. La media de la temporada es la media de los partidos (cada
| partido pesa lo mismo). Con menos de 3 partidos en un grupo, «tendencia».
|
| Tercera ronda (16/12/2026, jueces: «una sola referencia»):
| - Titular y ▲/▼: cada partido frente a la media de los OTROS (refEquipo de
|   lib/condicional-referencia.ts, escrita con textoRefEquipo): el abierto nunca
|   entra en su propia media. El gráfico lleva esa raya y la banda normal (mitad
|   central, p25-p75), rotuladas; en el móvil, su propio lienzo (≥ 220 px, rótulos
|   de 12 px).
| - «Quién se cae» por partido: de los que estuvieron en el primer y en el último
|   cuarto de hora (comparativa.jugadores[].tramos), cuántos bajan un 10 % o más
|   de m/min («6 de 9»), con los nombres al pasar.
| - «Carga acumulada»: días desde el partido anterior del índice (sólo si es la
|   jornada anterior: sin GPS no sabemos si hubo otro), minutos y HMLD del
|   anterior; en el gráfico, las jornadas con menos de 5 días de descanso.
| - «Qué cambia según el resultado»: con 5-5-5 partidos, cada grupo con su media
|   y su rango (mín-máx), sin % sueltos; el titular dice qué separa y qué no, con
|   su base (criterio: las mitades centrales no se cruzan).
|
| Cuarta ronda (16/12/2026, jueces: «dice que el ritmo separa con 110,0 frente a
| 110,4: error de lectura»):
| - «Separa» exige las dos cosas: las mitades centrales (p25-p75) no se cruzan Y
|   las medias se apartan un 3 % o más (3 puntos en las cifras que ya son un %);
|   criterio de partida, ajustable (SEPARA_MIN). Con menos de 10 partidos por
|   grupo, «tendencia» en el chip y en la frase. El titular abre con lo que sí
|   separa; si nada separa, lo dice con su base.
| - Rangos con negativos legibles: «de −12 % a −2 %».
| - «Quién se cae»: la lista única del área (quienSeCae de
|   lib/condicional-referencia.ts), la misma que Equipo y el Post.
| - Móvil: margen derecho para el rótulo del abierto; por debajo de 480 px, la
|   media y «lo normal» van a la leyenda (no se pintan sobre los puntos).
| - Nuevo «Cómo llegamos a cada partido»: días de descanso o carga alta del
|   anterior frente a la caída de los últimos 15′, un punto por partido.
*/

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp } from "lucide-react";

import { MEJOR, PEOR, tinta } from "@/components/data/graficas";
import { hrefVista, useEstrecho } from "@/components/condicional/utiles";
import { fmt as fmtLib, type FilaIndice, type PartidoCondicional } from "@/lib/condicional";
import { FC_MIN_JUGADORES, FC_VALIDA, type ResumenComparativa } from "@/lib/condicional-partidos";
import { CAIDA_PCT, MIN_TRAMO_CAIDA, quienSeCae as quienSeCaeLista, refEquipo, textoRefEquipo, type Referencia } from "@/lib/condicional-referencia";

const fmt = (n: number | null | undefined, dec = 0) => (n == null || !Number.isFinite(n) ? "—" : fmtLib(n, dec));
/* Con el signo menos de verdad (−12, no -12): un rango «-12--2» no se lee (jueces, 16/12/2026). */
const num = (n: number | null | undefined, dec = 0) => fmt(n, dec).replace(/^-/, "−");
/* Descanso corto: menos de 5 días desde el partido anterior (jueces de análisis, 16/12/2026; criterio de partida, ajustable). */
const DESCANSO_CORTO = 5;
const ORO = "#C8A96B";
/* Los partidos del cara a cara, en orden fijo (el primero, oro: el partido abierto). */
const SERIE = [ORO, "#4F8FE8", "#9B7FE6", "#3FB8AF"];
const MIN_GRUPO = 3;
/* Se marca ▲/▼ en la tabla si la cifra se separa de la media más de esto (en %). */
const UMBRAL_MARCA = 6;

type Fila = FilaIndice & { comparativa?: ResumenComparativa };
/** descanso: días desde el partido anterior del índice (null si no es la jornada anterior); anterior: ese partido. */
type Partido = { f: Fila; c: ResumenComparativa; res: "G" | "E" | "P" | null; casa: boolean | null; descanso: number | null; anterior: Partido | null };

/* Quién se cae en un partido: la lista única del área (quienSeCae de lib/condicional-referencia.ts, la de Equipo y el Post). */
function quienSeCae(c: ResumenComparativa) {
  const q = quienSeCaeLista(c.jugadores ?? []);
  return q.medidos.length ? q : null;
}
/* Lo que duró el partido para quien lo jugó entero: los minutos con GPS del que más tiene. */
const duracion = (c: ResumenComparativa) => (c.jugadores?.length ? Math.max(...c.jugadores.map((j) => j.min)) : null);

/* ------------------------------------------------------------------ */
/*  LAS MÉTRICAS                                                       */
/* ------------------------------------------------------------------ */

type Grupo = "Ritmo" | "Partes" | "Fatiga" | "Carga acumulada" | "El juego" | "Momentos" | "Presión" | "Acciones" | "Catapult" | "Opta";
type Metrica = {
  k: string;
  t: string;
  largo: string;
  u: string;
  dec: number;
  grupo: Grupo;
  /** "mas": más es mejor · "menos": menos es mejor · null: depende del partido (no se colorea como bueno o malo). */
  sentido: "mas" | "menos" | null;
  val: (x: Partido) => number | null;
  /** Va en la pestaña «Las de siempre» de la tabla (las demás, en su pestaña de grupo). */
  tabla?: boolean;
  /** La base que acompaña a la cifra (16/12/2026, jueces): «52 en 53′», «9 de 14 con banda». */
  base?: (x: Partido) => string | null;
  /** Al pasar por encima (16/12/2026): quiénes («Rivas −14 %, Cestero −11 %…»). */
  nombres?: (x: Partido) => string | null;
};
const pctDe = (a: number | null | undefined, b: number | null | undefined) => (a != null && b ? Math.round((a / b) * 100) : null);
const sinCon = (c: ResumenComparativa) => {
  const s = c.momentos.sinBalon?.mMin;
  const k = c.momentos.conBalon?.mMin;
  return s != null && k ? Math.round(((s - k) / k) * 100) : null;
};
/*
| ACCIONES POR 10′ DE BALÓN EN JUEGO (16/12/2026, jueces: «comparar totales de
| partidos con distinto tiempo de juego engaña»). La cifra es por 10′ de balón en
| juego (equipo.enJuegoMin); el total va de apoyo («52 en 53′»).
*/
const por10 = (n: number | null | undefined, x: Partido) => (n == null || !x.c.enJuegoMin ? null : (n / x.c.enJuegoMin) * 10);
const baseAcc = (n: number | null | undefined, x: Partido) => (n == null || !x.c.enJuegoMin ? null : `${fmt(n)} en ${fmt(x.c.enJuegoMin)}′`);
/* FC media: sólo con FC_MIN_JUGADORES o más pulsómetros válidos (lib/condicional-partidos.ts, v2). */
const fcValida = (x: Partido) => (x.c.catapult?.fcMedia != null && (x.c.catapult.nFcValida ?? 0) >= FC_MIN_JUGADORES ? x.c.catapult.fcMedia : null);
const caida2 = (c: ResumenComparativa) => (c.partes[1] && c.partes[2] && c.partes[1].mMin ? Math.round(((c.partes[2].mMin - c.partes[1].mMin) / c.partes[1].mMin) * 100) : null);

const METRICAS: Metrica[] = [
  { k: "mMin", t: "Metros/min", largo: "Metros por minuto y jugador de campo", u: "m/min", dec: 1, grupo: "Ritmo", sentido: null, val: (x) => x.c.mMin, tabla: true },
  /* Siglas con su nombre en castellano (16/12/2026, jueces). */
  { k: "hsrMin", t: "Carrera rápida (HSR)", largo: "Carrera rápida (HSR): metros por minuto a más de 19,8 km/h", u: "m/min", dec: 1, grupo: "Ritmo", sentido: null, val: (x) => x.c.hsrMin, tabla: true },
  { k: "hmldMin", t: "Carga alta (HMLD)", largo: "Carga alta (HMLD): metros por minuto con potencia metabólica de más de 25,5 W/kg (correr rápido, acelerar o frenar fuerte)", u: "m/min", dec: 1, grupo: "Ritmo", sentido: null, val: (x) => x.c.hmldMin, tabla: true },
  { k: "explMin", t: "Explosiva/min", largo: "Distancia explosiva: carga alta (HMLD) por debajo de 19,8 km/h (arrancar, cambiar de ritmo)", u: "m/min", dec: 1, grupo: "Ritmo", sentido: null, val: (x) => x.c.explMin },
  { k: "sprints90", t: "Sprints/90′", largo: "Sprints (más de 25,2 km/h 1 s o más) por jugador cada 90′", u: "", dec: 1, grupo: "Ritmo", sentido: null, val: (x) => x.c.sprints90, tabla: true },
  { k: "accdec", t: "Acel.+fren./10′", largo: "Aceleraciones y frenadas de más de 3 m/s² por jugador cada 10′", u: "", dec: 1, grupo: "Ritmo", sentido: null, val: (x) => x.c.acc10 + x.c.dec10, tabla: true },
  { k: "pico5", t: "Pico 5′", largo: "Los 5 minutos de más ritmo del equipo (m/min por jugador)", u: "m/min", dec: 0, grupo: "Ritmo", sentido: null, val: (x) => x.c.pico5?.mMin ?? null, tabla: true },
  { k: "vmax", t: "Punta", largo: "La velocidad más alta del partido (el más rápido)", u: "km/h", dec: 1, grupo: "Ritmo", sentido: null, val: (x) => x.c.vmax },
  { k: "p1", t: "1.ª parte", largo: "Metros por minuto y jugador en la 1.ª parte", u: "m/min", dec: 0, grupo: "Partes", sentido: null, val: (x) => x.c.partes[1]?.mMin ?? null },
  { k: "p2", t: "2.ª parte", largo: "Metros por minuto y jugador en la 2.ª parte", u: "m/min", dec: 0, grupo: "Partes", sentido: null, val: (x) => x.c.partes[2]?.mMin ?? null },
  { k: "caida2", t: "2.ª frente a 1.ª", largo: "Cuánto cambia el ritmo de la 2.ª parte frente a la 1.ª (negativo = se cae)", u: "%", dec: 0, grupo: "Partes", sentido: "mas", val: (x) => caida2(x.c), tabla: true },
  { k: "caida15", t: "Últimos 15′", largo: "Ritmo de los últimos 15′ frente a los primeros 15′ (negativo = se cae)", u: "%", dec: 0, grupo: "Partes", sentido: "mas", val: (x) => x.c.partes.caida15 },
  {
    k: "caen",
    t: "Quién se cae",
    largo: `De los que estuvieron ${MIN_TRAMO_CAIDA}′ o más en el primer y en el último cuarto de hora, cuántos bajan un ${CAIDA_PCT} % o más de metros por minuto en el último (75-90′+ frente a 0-15′); la misma lista que Equipo y el Post`,
    u: "%",
    dec: 0,
    grupo: "Fatiga",
    sentido: "menos",
    val: (x) => {
      const q = quienSeCae(x.c);
      return q ? Math.round((q.caen.length / q.medidos.length) * 100) : null;
    },
    tabla: true,
    base: (x) => {
      const q = quienSeCae(x.c);
      return q ? `${q.caen.length} de ${q.medidos.length}` : null;
    },
    nombres: (x) => {
      const q = quienSeCae(x.c);
      return q ? (q.caen.length ? `Bajan un ${CAIDA_PCT} % o más: ${q.caen.map((j) => `${j.nombre} ${num(Math.round(j.pct))} %`).join(", ")}` : `Nadie baja un ${CAIDA_PCT} % o más`) : null;
    },
  },
  { k: "descanso", t: "Días de descanso", largo: `Días desde el partido anterior (sólo si es la jornada anterior y está en el índice; menos de ${DESCANSO_CORTO}, descanso corto)`, u: "días", dec: 0, grupo: "Carga acumulada", sentido: null, val: (x) => x.descanso, tabla: true },
  { k: "minAnt", t: "Minutos del anterior", largo: "Lo que duró el partido anterior para quien lo jugó entero (minutos con GPS)", u: "′", dec: 0, grupo: "Carga acumulada", sentido: null, val: (x) => (x.anterior ? duracion(x.anterior.c) : null), base: (x) => (x.anterior ? `J${x.anterior.f.jornada ?? "?"}` : null) },
  { k: "hmldAnt", t: "Carga alta (HMLD) del anterior", largo: "Carga alta (HMLD/min por jugador de campo) del partido anterior", u: "m/min", dec: 1, grupo: "Carga acumulada", sentido: null, val: (x) => x.anterior?.c.hmldMin ?? null },
  { k: "enJuego", t: "Balón en juego", largo: "Minutos con el balón en juego", u: "′", dec: 0, grupo: "El juego", sentido: null, val: (x) => x.c.enJuegoMin, tabla: true },
  { k: "posesion", t: "Posesión", largo: "Parte del tiempo en juego con el balón nuestro", u: "%", dec: 0, grupo: "El juego", sentido: null, val: (x) => x.c.posesion, tabla: true },
  { k: "robos", t: "Robos", largo: "Recuperaciones en juego (posesión nueva de 3 s o más)", u: "", dec: 0, grupo: "El juego", sentido: "mas", val: (x) => x.c.robos },
  { k: "perdidas", t: "Pérdidas", largo: "Pérdidas en juego (posesión nueva del rival de 3 s o más)", u: "", dec: 0, grupo: "El juego", sentido: "menos", val: (x) => x.c.perdidas },
  { k: "conBalon", t: "Con balón", largo: "Metros por minuto con el balón nuestro", u: "m/min", dec: 0, grupo: "Momentos", sentido: null, val: (x) => x.c.momentos.conBalon?.mMin ?? null },
  { k: "sinBalon", t: "Sin balón", largo: "Metros por minuto con el balón del rival", u: "m/min", dec: 0, grupo: "Momentos", sentido: null, val: (x) => x.c.momentos.sinBalon?.mMin ?? null },
  { k: "sinCon", t: "Sin frente a con", largo: "Cuánto más corremos sin balón que con él (lo ideal, cerca de 0 o por debajo)", u: "%", dec: 0, grupo: "Momentos", sentido: "menos", val: (x) => sinCon(x.c), tabla: true },
  { k: "transDef", t: "Tras perder (HMLD)", largo: "Carga alta (HMLD/min) en los 10 s tras perder", u: "m/min", dec: 0, grupo: "Momentos", sentido: null, val: (x) => x.c.momentos.transDef?.hmldMin ?? null },
  { k: "transOf", t: "Tras robar", largo: "Metros por minuto en los 10 s tras robar", u: "m/min", dec: 0, grupo: "Momentos", sentido: null, val: (x) => x.c.momentos.transOf?.mMin ?? null },
  { k: "ataqueOrg", t: "Ataque organizado", largo: "Metros por minuto en ataque organizado", u: "m/min", dec: 0, grupo: "Momentos", sentido: null, val: (x) => x.c.momentos.ataqueOrg?.mMin ?? null },
  { k: "defensaOrg", t: "Defensa organizada", largo: "Metros por minuto en defensa organizada", u: "m/min", dec: 0, grupo: "Momentos", sentido: null, val: (x) => x.c.momentos.defensaOrg?.mMin ?? null },
  { k: "dosEncima", t: "2+ encima", largo: "Pérdidas con 2 o más de los nuestros encima en 5 s", u: "%", dec: 0, grupo: "Presión", sentido: "mas", val: (x) => pctDe(x.c.tp?.dosEncima, x.c.tp?.perdidas), tabla: true, base: (x) => (x.c.tp ? `${x.c.tp.dosEncima} de ${x.c.tp.perdidas}` : null) },
  { k: "robo8", t: "Robo en 8 s", largo: "Pérdidas que recuperamos en 8 s o menos", u: "%", dec: 0, grupo: "Presión", sentido: "mas", val: (x) => pctDe(x.c.tp?.robo8, x.c.tp?.perdidas), tabla: true, base: (x) => (x.c.tp ? `${x.c.tp.robo8} de ${x.c.tp.perdidas}` : null) },
  { k: "R", t: "Rupturas por 10′", largo: "Rupturas por cada 10′ de balón en juego: carreras a más de 19,8 km/h hacia delante, a la espalda", u: "", dec: 1, grupo: "Acciones", sentido: null, val: (x) => por10(x.c.acciones?.R, x), tabla: true, base: (x) => baseAcc(x.c.acciones?.R, x) },
  { k: "Rok", t: "Rupturas con pase por 10′", largo: "Rupturas en las que le buscan o recibe, por cada 10′ de balón en juego", u: "", dec: 1, grupo: "Acciones", sentido: "mas", val: (x) => por10(x.c.acciones?.Rok, x), base: (x) => baseAcc(x.c.acciones?.Rok, x) },
  { k: "P", t: "Repliegues por 10′", largo: "Repliegues por cada 10′ de balón en juego: carreras a más de 19,8 km/h hacia nuestra portería sin balón", u: "", dec: 1, grupo: "Acciones", sentido: null, val: (x) => por10(x.c.acciones?.P, x), tabla: true, base: (x) => baseAcc(x.c.acciones?.P, x) },
  { k: "Q", t: "Presiones por 10′", largo: "Presiones por cada 10′ de balón en juego: carreras a más de 19,8 km/h hacia el que tiene el balón", u: "", dec: 1, grupo: "Acciones", sentido: null, val: (x) => por10(x.c.acciones?.Q, x), base: (x) => baseAcc(x.c.acciones?.Q, x) },
  { k: "C", t: "Conducciones por 10′", largo: "Conducciones por cada 10′ de balón en juego: carreras a más de 19,8 km/h con el balón", u: "", dec: 1, grupo: "Acciones", sentido: null, val: (x) => por10(x.c.acciones?.C, x), base: (x) => baseAcc(x.c.acciones?.C, x) },
  { k: "area", t: "Llegadas al área por 10′", largo: "Llegadas al área por cada 10′ de balón en juego: carreras a alta intensidad que acaban en el área rival", u: "", dec: 1, grupo: "Acciones", sentido: "mas", val: (x) => por10(x.c.acciones?.area, x), base: (x) => baseAcc(x.c.acciones?.area, x) },
  { k: "catM", t: "Metros/min (Catapult)", largo: "Distancia oficial de Catapult por minuto y jugador de campo (Excel de los preparadores)", u: "m/min", dec: 1, grupo: "Catapult", sentido: null, val: (x) => x.c.catapult?.mMin ?? null },
  { k: "catPl", t: "Player Load/min", largo: "Player Load oficial de Catapult por minuto y jugador", u: "", dec: 2, grupo: "Catapult", sentido: null, val: (x) => x.c.catapult?.plMin ?? null, tabla: true },
  { k: "cat21", t: "Más de 21 km/h", largo: "Metros por minuto a más de 21 km/h (zonas de Catapult)", u: "m/min", dec: 1, grupo: "Catapult", sentido: null, val: (x) => x.c.catapult?.hsr21Min ?? null },
  { k: "catAcc", t: "Acel.+fren. >3 (Catapult)", largo: "Aceleraciones y frenadas de más de 3 m/s² cada 10′ por jugador (Catapult)", u: "", dec: 1, grupo: "Catapult", sentido: null, val: (x) => (x.c.catapult ? x.c.catapult.acc10 + x.c.catapult.dec10 : null) },
  {
    k: "catFc",
    t: "Frecuencia cardiaca media (FC)",
    largo: `Frecuencia cardiaca media (Catapult), ponderada por minutos, de los jugadores de campo con pulsómetro válido (${FC_VALIDA} lpm o más); sólo con ${FC_MIN_JUGADORES} o más`,
    u: "lpm",
    dec: 0,
    grupo: "Catapult",
    sentido: null,
    val: fcValida,
    base: (x) => (fcValida(x) != null && x.c.catapult ? `${x.c.catapult.nFcValida} de ${x.c.catapult.n} con banda` : null),
  },
  { k: "xg", t: "Goles esperados (xG)", largo: "Goles esperados a favor (xG, de Opta)", u: "", dec: 2, grupo: "Opta", sentido: "mas", val: (x) => x.c.opta?.xg ?? null, tabla: true },
  { k: "xga", t: "Goles esperados en contra (xG)", largo: "Goles esperados en contra (xG del rival, de Opta)", u: "", dec: 2, grupo: "Opta", sentido: "menos", val: (x) => x.c.opta?.xga ?? null, tabla: true },
  { k: "ppda", t: "Pases por acción defensiva (PPDA)", largo: "PPDA: pases que deja dar el rival por cada acción defensiva nuestra (Opta; menos = presión más alta)", u: "", dec: 1, grupo: "Opta", sentido: "menos", val: (x) => x.c.opta?.ppda ?? null },
];
const GRUPOS: Grupo[] = ["Ritmo", "Partes", "Fatiga", "Carga acumulada", "El juego", "Momentos", "Presión", "Acciones", "Catapult", "Opta"];
const met = (k: string) => METRICAS.find((m) => m.k === k)!;
/* «Goles esperados (xG)» → «goles esperados (xG)»: sólo la primera letra, nunca las siglas (16/12/2026, jueces: «xg»). */
const enFrase = (t: string) => (/^[A-ZÁÉÍÓÚÑ][a-záéíóúñ]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t);
/* Una métrica con dato en al menos dos partidos (la que no lo tiene no se ofrece). */
const conDato = (m: Metrica, xs: Partido[]) => xs.filter((x) => m.val(x) != null).length >= 2;
const conU = (m: Metrica, v: number | null) => (v == null ? "—" : `${m.k === "caida2" || m.k === "caida15" || m.k === "sinCon" ? (v > 0 ? "+" : "") : ""}${num(v, m.dec)}${m.u === "%" ? " %" : m.u === "′" ? "′" : m.u ? ` ${m.u}` : ""}`);

/* ------------------------------------------------------------------ */
/*  LOS PARTIDOS                                                       */
/* ------------------------------------------------------------------ */

const resultado = (f: FilaIndice): Partido["res"] => {
  const a = f.goles?.nuestros;
  const b = f.goles?.suyos;
  return a == null || b == null ? null : a > b ? "G" : a < b ? "P" : "E";
};
const COLOR_RES: Record<"G" | "E" | "P", string> = { G: MEJOR, E: "#8A94A3", P: PEOR };
const TEXTO_RES: Record<"G" | "E" | "P", string> = { G: "Ganado", E: "Empatado", P: "Perdido" };
const etiqueta = (f: { jornada: number | null; rival: string }) => `${f.jornada ? `J${f.jornada} · ` : ""}${f.rival}`;
const marcador = (f: FilaIndice) => `${f.goles?.nuestros ?? "?"}-${f.goles?.suyos ?? "?"}`;
/*
| LO QUE COMPLETA CADA PARTIDO (16/12/2026, jueces: «enlace en cada fila y cada
| tarjeta, con la jornada ya elegida»). Sólo rutas que leen el partido de la
| dirección: el Condicional (?partido=, ?vista=) y la Réplica (?partido=, la lee
| components/laboratorio/ReplicaPartido.tsx). El «Gol explicado» no lee ningún
| parámetro (se elige dentro), así que no se enlaza desde aquí.
*/
const enlacesDe = (f: FilaIndice) => [
  { href: hrefVista(f.partido, { vista: "equipo" }), t: "Abrir", largo: "Abrir el partido en el Condicional" },
  { href: hrefVista(f.partido, { vista: "post" }), t: "Post", largo: "Post partido (diapositivas de equipo y jugador)" },
  { href: `/laboratorio/replica?partido=${encodeURIComponent(f.partido)}`, t: "Réplica 2D", largo: "Réplica en 2D con el vídeo al lado" },
];
/* unaLinea (16/12/2026, jueces: «Réplica 2D se parte en dos» en la columna Ver): sin saltar de línea, ni entre enlaces ni dentro. */
function EnlacesPartido({ f, className = "", unaLinea = false }: { f: FilaIndice; className?: string; unaLinea?: boolean }) {
  return (
    <span className={`flex gap-1 ${unaLinea ? "flex-nowrap whitespace-nowrap" : "flex-wrap"} ${className}`}>
      {enlacesDe(f).map((e) => (
        <Link key={e.t} href={e.href} title={`${e.largo} · ${etiqueta(f)}`} className="inline-flex min-h-[28px] shrink-0 items-center whitespace-nowrap rounded-md border border-white/10 px-1.5 text-[11px] text-[#C8A96B] hover:border-[#C8A96B]/50 hover:bg-white/[0.05]">
          {`${e.t}\u00a0›`}
        </Link>
      ))}
    </span>
  );
}

type Filtro = "todos" | "casa" | "fuera" | "G" | "E" | "P" | "ult5";
const FILTROS: { k: Filtro; t: string }[] = [
  { k: "todos", t: "Todos" },
  { k: "ult5", t: "Últimos 5" },
  { k: "casa", t: "En casa" },
  { k: "fuera", t: "Fuera" },
  { k: "G", t: "Ganados" },
  { k: "E", t: "Empatados" },
  { k: "P", t: "Perdidos" },
];

export function VistaPartidos({ p, todos }: { p: PartidoCondicional; todos: FilaIndice[] }) {
  const partidos = useMemo<Partido[]>(
    () =>
      (todos as Fila[])
        .filter((f) => f.comparativa)
        .map((f): Partido => ({ f, c: f.comparativa!, res: resultado(f), casa: f.campo ? /home|casa|local/i.test(f.campo) : null, descanso: null, anterior: null }))
        .sort((a, b) => String(a.f.fecha).localeCompare(String(b.f.fecha)))
        .map((x, i, xs) => {
          /* Carga acumulada: sólo si el anterior del índice es la jornada anterior (sin GPS no sabemos si hubo otro partido entre medias). */
          const prev = xs[i - 1];
          const seguido = prev && x.f.jornada != null && prev.f.jornada != null && x.f.jornada - prev.f.jornada === 1;
          const dias = seguido ? Math.round((Date.parse(`${x.f.fecha.slice(0, 10)}T12:00:00Z`) - Date.parse(`${prev.f.fecha.slice(0, 10)}T12:00:00Z`)) / 86_400_000) : null;
          x.descanso = dias != null && Number.isFinite(dias) ? dias : null;
          x.anterior = seguido ? prev : null;
          return x;
        }),
    [todos],
  );
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const vistos = useMemo(() => {
    if (filtro === "todos") return partidos;
    if (filtro === "ult5") return partidos.slice(-5);
    if (filtro === "casa") return partidos.filter((x) => x.casa === true);
    if (filtro === "fuera") return partidos.filter((x) => x.casa === false);
    return partidos.filter((x) => x.res === filtro);
  }, [partidos, filtro]);
  /* El cara a cara: el partido abierto y el anterior con GPS, para empezar. */
  const iAbierto = partidos.findIndex((x) => x.f.partido === p.partido);
  const [elegidos, setElegidos] = useState<string[] | null>(null);
  const cara = elegidos ?? [p.partido, partidos[iAbierto - 1]?.f.partido ?? partidos[iAbierto + 1]?.f.partido].filter((x): x is string => Boolean(x));
  const alterna = (id: string) => {
    const ya = cara.includes(id);
    if (ya) setElegidos(cara.filter((x) => x !== id));
    else setElegidos(cara.length >= 4 ? [...cara.slice(1), id] : [...cara, id]);
  };
  const faltan = todos.length - partidos.length;
  /* «Qué se mira», compartido por el gráfico y la tabla del móvil (sus tarjetas lo enseñan primero). */
  const [k, setK] = useState("mMin");
  /* La referencia única (refEquipo): cada partido frente a la media de los OTROS del índice. */
  const porC = useMemo(() => new Map(partidos.map((x) => [x.c, x] as const)), [partidos]);
  const refDe: RefDe = (m, id) => refEquipo(todos, id, valDe(m, porC));

  if (partidos.length < 2)
    return (
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-sm text-white/70">
        Para comparar partidos hacen falta al menos dos jornadas con GPS y su resumen. {partidos.length === 1 ? "Ahora sólo hay una." : "Todavía no hay ninguna."}
      </div>
    );

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#C8A96B]">Comparar partidos</p>
          <p className="mt-1 text-sm text-white/70">
            {partidos.length} partidos con GPS · {partidos.filter((x) => x.res === "G").length} ganados, {partidos.filter((x) => x.res === "E").length} empatados y {partidos.filter((x) => x.res === "P").length} perdidos
            {faltan > 0 ? ` · ${faltan} sin resumen todavía` : ""}. El abierto, <b className="text-white">{etiqueta(p)}</b>, va en oro.
          </p>
        </div>
        <div role="radiogroup" aria-label="Qué partidos" className="flex flex-wrap gap-1.5">
          {FILTROS.map((o) => {
            const n = o.k === "todos" ? partidos.length : o.k === "ult5" ? Math.min(5, partidos.length) : o.k === "casa" ? partidos.filter((x) => x.casa === true).length : o.k === "fuera" ? partidos.filter((x) => x.casa === false).length : partidos.filter((x) => x.res === o.k).length;
            return (
              <button
                key={o.k}
                type="button"
                role="radio"
                aria-checked={filtro === o.k}
                disabled={!n}
                onClick={() => setFiltro(o.k)}
                className={`min-h-[34px] rounded-full border px-3 text-xs font-medium disabled:opacity-40 ${filtro === o.k ? "border-[#C8A96B]/60 bg-[#C8A96B]/15 text-white" : "border-white/10 text-white/60 hover:border-white/25"}`}
              >
                {/* 16/12/2026 (jueces: «Últimos 5 5»): el número, aparte en su pastilla. */}
                {o.t}
                <span className="ml-1.5 inline-block rounded-full bg-white/10 px-1.5 text-[10px] tabular-nums text-white/60" aria-label={`${n} partidos`}>
                  {n}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <Evolucion partidos={vistos} todos={partidos} indice={todos} abierto={p.partido} k={k} setK={setK} refDe={refDe} />
      <Tabla partidos={vistos} abierto={p.partido} cara={cara} alterna={alterna} k={k} refDe={refDe} />
      <Llegada partidos={partidos} abierto={p.partido} />
      <CaraACara partidos={partidos} cara={cara} alterna={alterna} />
      <PorGrupos partidos={partidos} />
      <details className="rounded-2xl border border-white/10 bg-white/[0.02] px-4 py-3 text-sm text-white/65">
        <summary className="cursor-pointer text-white/80">De dónde sale cada cifra ▾</summary>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[13px] leading-relaxed">
          <li>GPS: el 10 Hz de Catapult de cada partido, repartido por momentos del juego con Opta y Hudl (los relojes se comprueban en cada partido; los que no pasan no están). Sólo jugadores de campo con GPS fiable; el portero, aparte.</li>
          <li>Por minuto = metros totales entre minutos totales de todos ellos. Sprints y aceleraciones, por jugador cada 90′ o cada 10′, para que un partido con más cambios no cuente más.</li>
          <li>Una sola referencia en toda el área: la media de los OTROS partidos con GPS (cada partido pesa lo mismo; el abierto nunca entra en la suya), con su rango y su mitad central (percentiles 25-75), la misma que Equipo y el Post. ▲/▼ en la tabla: la cifra de ese partido se separa más de un {UMBRAL_MARCA} % de la media de los demás (en las cifras que ya son un %, más de 3 puntos). Verde o naranja sólo donde más es claramente mejor o peor (pérdidas, presión tras pérdida, xG…); en ritmo, más no es mejor: depende del partido.</li>
          <li>Pico 5′: la ventana de 5 minutos seguidos de más metros por minuto del equipo. «2.ª frente a 1.ª» y «Últimos 15′»: cuánto cambia el ritmo (negativo = se cae).</li>
          <li>Catapult: las cifras oficiales del Excel por partes de los preparadores (su tiempo en el campo); más de 21 km/h es su zona, no nuestro HSR (19,8). Opta: xG, xG en contra y PPDA de su directo.</li>
          <li>Rupturas, repliegues, presiones, conducciones y llegadas al área, por cada 10′ de balón en juego (un partido con más balón parado no cuenta menos); el total del partido, al lado («52 en 53′»).</li>
          <li>Frecuencia cardiaca media (FC): sólo los jugadores de campo con pulsómetro válido, media del partido de {FC_VALIDA} lpm o más (por debajo, la banda perdió el contacto y Catapult promedia con esos huecos), y sólo si son {FC_MIN_JUGADORES} o más; al lado, cuántos («9 de 14 con banda»).</li>
          <li>Con menos de {MIN_GRUPO} partidos en un grupo (por ejemplo, empatados), su media es tendencia y se atenúa. Con 5 por grupo no se dan diferencias en %: la media y el rango (mín-máx) de cada grupo. «Separa»: las mitades centrales (p25-p75) de los dos grupos no se cruzan y sus medias se apartan un {SEPARA_MIN} % o más ({SEPARA_MIN} puntos en las cifras que ya son un %); criterio de partida, ajustable. Con menos de {GRUPO_FIRME} partidos por grupo, tendencia.</li>
          <li>Quién se cae: de los de campo que estuvieron en el primer (0-15′) y en el último cuarto de hora (75-90′+, al menos {MIN_TRAMO_CAIDA}′ en cada uno), los que bajan un {CAIDA_PCT} % o más de metros por minuto; los nombres, al pasar por encima. Es la misma lista que Equipo y el Post.</li>
          <li>Cómo llegamos a cada partido: los días de descanso o la carga alta (HMLD/min) del partido anterior frente a la caída de los últimos 15′ del equipo, un punto por partido; la línea es la recta que mejor se ajusta a los puntos y la «correlación» (de −1 a 1) dice cuánto se alinean. Con menos de 30 partidos, tendencia; nunca una causa.</li>
          <li>Carga acumulada: días desde el partido anterior del índice, sólo si es la jornada anterior (si falta, no sabemos si hubo otro partido entre medias y no se calcula); minutos (los del que más jugó) y carga alta de ese partido. Descanso corto: menos de {DESCANSO_CORTO} días (criterio de partida, ajustable).</li>
        </ul>
      </details>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  1. LA TEMPORADA, JORNADA A JORNADA                                 */
/* ------------------------------------------------------------------ */

function ElegirMetrica({ valor, onCambia, partidos }: { valor: string; onCambia: (k: string) => void; partidos: Partido[] }) {
  return (
    <label className="flex min-w-0 flex-col gap-1 text-xs text-white/55">
      Qué se mira
      <select value={valor} onChange={(e) => onCambia(e.target.value)} className="min-h-[40px] w-full min-w-0 rounded-lg border border-white/10 bg-[#0B0F14] px-2 text-sm text-white sm:w-72">
        {GRUPOS.filter((g) => METRICAS.some((m) => m.grupo === g && (m.k === valor || conDato(m, partidos)))).map((g) => (
          <optgroup key={g} label={g}>
            {METRICAS.filter((m) => m.grupo === g && (m.k === valor || conDato(m, partidos))).map((m) => (
              <option key={m.k} value={m.k}>
                {m.t}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

/* La referencia de un partido: la media de los OTROS (refEquipo). `refDe(m, id)`; con su diferencia, en % o en puntos si la cifra ya es un %. */
type RefDe = (m: Metrica, partido: string) => Referencia | null;
const valDe = (m: Metrica, porC: Map<ResumenComparativa, Partido>) => (c: ResumenComparativa) => {
  const x = porC.get(c);
  return x ? m.val(x) : null;
};
const difRef = (m: Metrica, v: number | null, r: Referencia | null) => (v == null || !r ? null : m.u === "%" ? { d: v - r.media, pts: true } : r.media ? { d: ((v - r.media) / Math.abs(r.media)) * 100, pts: false } : null);
const textoDif = (x: { d: number; pts: boolean }) => `${x.d > 0 ? "+" : x.d < 0 ? "−" : "±"}${fmt(Math.abs(x.d))}${x.pts ? (Math.round(Math.abs(x.d)) === 1 ? " punto" : " puntos") : " %"}`;

function Evolucion({ partidos, todos, indice, abierto, k, setK, refDe }: { partidos: Partido[]; todos: Partido[]; indice: FilaIndice[]; abierto: string; k: string; setK: (k: string) => void; refDe: RefDe }) {
  const [sobre, setSobre] = useState<string | null>(null);
  const estrecho = useEstrecho(640);
  /* Por debajo de 480 px, la media y «lo normal» se rotulan en la leyenda, no sobre los puntos (jueces, 16/12/2026). */
  const muyEstrecho = useEstrecho(480);
  const m = met(k);
  const puntos = partidos.map((x) => ({ x, v: m.val(x) })).filter((q): q is { x: Partido; v: number } => q.v != null);
  /* UNA referencia: la media de los otros partidos (sin el abierto), con su banda normal (p25-p75). */
  const ref = refDe(m, abierto);
  /* En el móvil, su propio lienzo (jueces: «al menos 220 px de alto y rótulos de 11 px»): a 340 px de ancho, 12 px de rótulo son ≈ 12 px. */
  const W = estrecho ? 360 : 1000;
  const H = estrecho ? 280 : 290;
  const FS = 12;
  const PI = estrecho ? 38 : 46;
  /* Margen derecho: el rótulo del abierto (la última jornada) no se corta en el borde. */
  const PD = estrecho ? 24 : 18;
  const PA = 22;
  const PB = 58;
  const R = estrecho ? 6 : 8;
  /* Eje x: las jornadas (con hueco para las que no tienen GPS); si no hay jornada, el orden. */
  const js = todos.map((x, i) => x.f.jornada ?? i + 1);
  const jMin = Math.min(...js);
  const jMax = Math.max(...js);
  const xDe = (x: Partido) => {
    const j = x.f.jornada ?? todos.indexOf(x) + 1;
    return PI + (jMax === jMin ? (W - PI - PD) / 2 : ((j - jMin) / (jMax - jMin)) * (W - PI - PD));
  };
  const vs = puntos.map((q) => q.v);
  const extra = ref ? [ref.media, ref.p25, ref.p75] : [];
  const lo0 = Math.min(...vs, ...extra);
  const hi0 = Math.max(...vs, ...extra);
  const marg = (hi0 - lo0) * 0.15 || Math.abs(hi0) * 0.1 || 1;
  const lo = lo0 - marg;
  const hi = hi0 + marg;
  const yDe = (v: number) => PA + (1 - (v - lo) / (hi - lo)) * (H - PA - PB);
  const nMarcas = estrecho ? 3 : 4;
  const marcas = Array.from({ length: nMarcas }, (_, i) => lo + ((hi - lo) * (i + 0.5)) / nMarcas);
  /* La línea sólo une jornadas seguidas (un hueco de GPS la corta). */
  const tramos: { x: number; y: number }[][] = [];
  let prevJ: number | null = null;
  for (const q of puntos) {
    const j = q.x.f.jornada ?? 0;
    if (!tramos.length || prevJ == null || j !== prevJ + 1) tramos.push([]);
    tramos[tramos.length - 1].push({ x: xDe(q.x), y: yDe(q.v) });
    prevJ = j;
  }
  const orden = [...puntos].sort((a, b) => b.v - a.v);
  const ab = puntos.find((q) => q.x.f.partido === abierto);
  const puesto = ab ? orden.indexOf(ab) + 1 : null;
  const hover = puntos.find((q) => q.x.f.partido === sobre);
  /* Las jornadas que faltan entre la primera y la última con GPS (no están en el índice): sólo si las hay. */
  const enIndice = new Set(indice.map((f) => f.jornada).filter((j): j is number => j != null));
  const sinGps = Number.isFinite(jMin) && Number.isFinite(jMax) ? Array.from({ length: jMax - jMin + 1 }, (_, i) => jMin + i).filter((j) => !enIndice.has(j)) : [];
  const dif = ab ? difRef(m, ab.v, ref) : null;
  const cortos = todos.filter((x) => x.descanso != null && x.descanso < DESCANSO_CORTO);
  const decRef = m.dec > 1 ? m.dec : Math.abs(hi - lo) < 10 ? 1 : 0;

  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-5" aria-labelledby="cp-evolucion">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h3 id="cp-evolucion" className="text-base font-bold text-white">
            La temporada, jornada a jornada
          </h3>
          <p className="mt-0.5 text-xs text-white/55">
            {m.largo}. Cada punto, un partido, del color de su resultado; la raya, la media de los otros partidos (sin el abierto); la franja, lo normal (la mitad central, del percentil 25 al 75).
          </p>
        </div>
        <ElegirMetrica valor={k} onCambia={setK} partidos={todos} />
      </div>
      {/* El titular: el abierto frente a la media de los OTROS (la misma cifra que Equipo y Post). */}
      {puntos.length >= 2 && (
        <p className="mt-3 text-lg font-bold leading-snug text-white sm:text-xl">
          {ab && puesto ? (
            <>
              <span className="text-[#C8A96B]">{etiqueta(ab.x.f)}</span>: {conU(m, ab.v)}, {puesto}.º de {puntos.length}
              {dif && ref ? `, ${textoDif(dif)} ${textoRefEquipo(ref)} (${conU(m, ref.media)})` : ""}
              {ref && (ab.v < ref.p25 || ab.v > ref.p75) ? <span className="text-white/70">: fuera de lo normal ({conU(m, ref.p25)} a {conU(m, ref.p75)})</span> : ref ? <span className="text-white/70">: dentro de lo normal</span> : null}
            </>
          ) : (
            <>
              El más alto, {etiqueta(orden[0].x.f)} ({conU(m, orden[0].v)}); el más bajo, {etiqueta(orden[orden.length - 1].x.f)} ({conU(m, orden[orden.length - 1].v)})
            </>
          )}
        </p>
      )}
      {sinGps.length > 0 && (
        <p className="mt-1 text-xs text-white/55">
          {sinGps.map((j) => `J${j}`).join(", ")} no {sinGps.length === 1 ? "entra" : "entran"}: sin GPS ({jMax - jMin + 1 - sinGps.length} de {jMax - jMin + 1} jornadas con GPS).
        </p>
      )}
      {puntos.length < 2 ? (
        <p className="mt-4 text-sm text-white/60">Con este filtro no hay al menos dos partidos con esta cifra.</p>
      ) : (
        <>
          <div className="relative mt-3">
            <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" style={estrecho ? { minHeight: 220 } : undefined} role="img" aria-label={`${m.t} en cada partido`}>
              {ref && (
                <g>
                  <rect x={PI} width={W - PI - PD} y={yDe(ref.p75)} height={Math.max(1, yDe(ref.p25) - yDe(ref.p75))} fill={tinta(0.07)} />
                  {!muyEstrecho && (
                    <text x={PI + 4} y={yDe(ref.p75) - 4} fontSize={FS - 1} fill={tinta(0.55)}>
                      lo normal
                    </text>
                  )}
                </g>
              )}
              {marcas.map((v, i) => (
                <g key={i}>
                  <line x1={PI} x2={W - PD} y1={yDe(v)} y2={yDe(v)} stroke={tinta(0.08)} />
                  <text x={PI - 6} y={yDe(v) + 4} textAnchor="end" fontSize={FS} fill={tinta(0.55)}>
                    {num(v, decRef)}
                  </text>
                </g>
              ))}
              {ref && (
                <g>
                  <line x1={PI} x2={W - PD} y1={yDe(ref.media)} y2={yDe(ref.media)} stroke={tinta(0.55)} strokeDasharray="6 5" strokeWidth={1.5} />
                  {!muyEstrecho && (
                    <text x={W - PD} y={yDe(ref.media) - 6} textAnchor="end" fontSize={FS} fontWeight={700} fill={tinta(0.75)}>
                      media de los otros {ref.n}: {num(ref.media, m.dec)}
                    </text>
                  )}
                </g>
              )}
              {tramos.map((t, i) => (
                <polyline key={i} points={t.map((q) => `${q.x},${q.y}`).join(" ")} fill="none" stroke={tinta(0.35)} strokeWidth={2} />
              ))}
              {todos.map((x, i) => {
                const j = x.f.jornada;
                if (j == null) return null;
                const esAb = x.f.partido === abierto;
                /* En el móvil, una de cada dos jornadas (y siempre la abierta), para que no se pisen. */
                const rotulo = !estrecho || esAb || i % 2 === 0;
                const corto = x.descanso != null && x.descanso < DESCANSO_CORTO;
                return (
                  <g key={x.f.partido}>
                    {rotulo && (
                      <text x={xDe(x)} y={H - PB + 18} textAnchor="middle" fontSize={FS} fill={tinta(esAb ? 0.95 : 0.55)} fontWeight={esAb ? 800 : 500}>
                        J{j}
                      </text>
                    )}
                    {corto && (
                      <g>
                        <title>{`J${j}: ${x.descanso} días desde ${x.anterior ? `J${x.anterior.f.jornada}` : "el anterior"} (descanso corto)`}</title>
                        <path d={`M ${xDe(x)} ${H - PB + 26} l 5 5 l -5 5 l -5 -5 z`} fill={tinta(0.8)} />
                      </g>
                    )}
                  </g>
                );
              })}
              {puntos.map((q) => {
                const cx = xDe(q.x);
                const cy = yDe(q.v);
                const esAb = q.x.f.partido === abierto;
                return (
                  <g key={q.x.f.partido} onMouseEnter={() => setSobre(q.x.f.partido)} onMouseLeave={() => setSobre((s) => (s === q.x.f.partido ? null : s))} onClick={() => setSobre(q.x.f.partido)} style={{ cursor: "pointer" }}>
                    <circle cx={cx} cy={cy} r={R + 10} fill="transparent" />
                    {esAb && <circle cx={cx} cy={cy} r={R + 5} fill="none" stroke={ORO} strokeWidth={3} />}
                    <circle cx={cx} cy={cy} r={R} fill={q.x.res ? COLOR_RES[q.x.res] : tinta(0.6)} stroke="var(--rmcf-surface, #0B0F14)" strokeWidth={2} />
                    {(esAb || q === orden[0] || q === orden[orden.length - 1]) && (
                      /* Cerca de un borde, el rótulo se apoya hacia dentro (antes, «117,1» se cortaba a la derecha en el móvil). */
                      <text x={cx > W - PD - 24 ? W - 2 : cx < PI + 24 ? PI : cx} y={cy - R - 8} textAnchor={cx > W - PD - 24 ? "end" : cx < PI + 24 ? "start" : "middle"} fontSize={FS + 1} fontWeight={800} fill={tinta(0.9)}>
                        {num(q.v, m.dec)}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
            {hover && (
              <div className="pointer-events-none absolute left-1/2 top-1 -translate-x-1/2 rounded-lg border border-white/15 bg-[#121820]/95 px-3 py-1.5 text-xs text-white shadow-xl">
                <b>{etiqueta(hover.x.f)}</b> · {marcador(hover.x.f)} {hover.x.casa === true ? "en casa" : hover.x.casa === false ? "fuera" : ""} · <span className="tabular-nums">{conU(m, hover.v)}</span>
                {hover.x.descanso != null ? ` · ${hover.x.descanso} días de descanso` : ""}
              </div>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/60">
            {(["G", "E", "P"] as const).map((r) => (
              <span key={r} className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: COLOR_RES[r] }} /> {TEXTO_RES[r]}
              </span>
            ))}
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-full border-2" style={{ borderColor: ORO }} /> El abierto
            </span>
            {ref && (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block w-4 border-t-2 border-dashed" style={{ borderColor: tinta(0.55) }} /> Media de los otros {ref.n}: {conU(m, ref.media)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-4 rounded-sm" style={{ background: tinta(0.12) }} /> Lo normal (p25-p75): {rango(m, ref.p25, ref.p75)}
                </span>
              </>
            )}
            {cortos.length > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2 w-2 rotate-45" style={{ background: tinta(0.8) }} /> Descanso corto (menos de {DESCANSO_CORTO} días): {cortos.map((x) => `J${x.f.jornada}`).join(", ")}
              </span>
            )}
          </div>
          <p className="mt-3 text-sm leading-relaxed text-white/75">
            {ab && puesto ? (
              <>
                El más alto, <b className="text-white">{etiqueta(orden[0].x.f)}</b> ({conU(m, orden[0].v)}); el más bajo, <b className="text-white">{etiqueta(orden[orden.length - 1].x.f)}</b> ({conU(m, orden[orden.length - 1].v)}).
              </>
            ) : null}
            {m.sentido == null && m.grupo !== "Opta" ? <span className="text-white/55"> Más no es mejor: depende de lo que pidió el partido.</span> : null}
            <span className="text-white/55"> La media y lo normal son de toda la temporada aunque se filtre (la misma referencia que Equipo y el Post).</span>
          </p>
        </>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  2. LA TABLA                                                        */
/* ------------------------------------------------------------------ */

/*
| LA TABLA POR PESTAÑAS (16/12/2026, jueces: «la columna Presión y las siguientes
| quedan cortadas sin aviso; en el móvil sólo se ven Jornada y Resultado»). Cada
| pestaña, un grupo de cifras que cabe; la columna Jornada, fija, con sombra al
| desplazar, y un degradado a la derecha mientras quede tabla por ver. En el móvil,
| una tarjeta por partido: la cifra de «Qué se mira» y dos más de la pestaña.
*/
const PESTANAS_TABLA: { k: string; t: string; ks: string[] }[] = [
  { k: "ritmo", t: "Ritmo", ks: ["mMin", "hsrMin", "hmldMin", "explMin", "sprints90", "accdec", "pico5", "vmax"] },
  { k: "partes", t: "Partes", ks: ["p1", "p2", "caida2", "caida15"] },
  /* 16/12/2026 (jueces): quién se cae por partido y cómo llegábamos. */
  { k: "fatiga", t: "Quién se cae y carga acumulada", ks: ["caen", "caida15", "descanso", "minAnt", "hmldAnt"] },
  { k: "juego", t: "Juego y presión", ks: ["enJuego", "posesion", "robos", "perdidas", "sinCon", "dosEncima", "robo8"] },
  { k: "acciones", t: "Acciones por 10′", ks: ["R", "Rok", "P", "Q", "C", "area"] },
  { k: "fuera", t: "Catapult y Opta", ks: ["catM", "catPl", "cat21", "catAcc", "catFc", "xg", "xga", "ppda"] },
  { k: "resumen", t: "Resumen de todo", ks: METRICAS.filter((m) => m.tabla).map((m) => m.k) },
];
const SOMBRA_FIJA = "6px 0 8px -4px rgba(0,0,0,0.45)";
/* La sombra de la columna fija y el aviso de «hay más a la derecha», según dónde esté el desplazamiento. */
type EstadoScroll = { izq: boolean; der: boolean };
function mideScroll(el: HTMLElement, set: (f: (s: EstadoScroll) => EstadoScroll) => void) {
  const izq = el.scrollLeft > 2;
  const der = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
  set((s) => (s.izq === izq && s.der === der ? s : { izq, der }));
}

function Tabla({ partidos, abierto, cara, alterna, k, refDe }: { partidos: Partido[]; abierto: string; cara: string[]; alterna: (id: string) => void; k: string; refDe: RefDe }) {
  const [pestana, setPestana] = useState("ritmo");
  const [orden, setOrden] = useState<{ k: string; asc: boolean }>({ k: "jornada", asc: true });
  const estrecho = useEstrecho(640);
  const caja = useRef<HTMLDivElement>(null);
  const [scroll, setScroll] = useState<EstadoScroll>({ izq: false, der: false });
  const columnas = useMemo(() => (PESTANAS_TABLA.find((x) => x.k === pestana) ?? PESTANAS_TABLA[0]).ks.map(met).filter((m) => conDato(m, partidos)), [pestana, partidos]);
  const filas = useMemo(() => {
    const v = (x: Partido) => (orden.k === "jornada" ? (x.f.jornada ?? 0) : (met(orden.k).val(x) ?? -Infinity));
    return [...partidos].sort((a, b) => (orden.asc ? v(a) - v(b) : v(b) - v(a)));
  }, [partidos, orden]);
  const ordena = (c: string) => setOrden((o) => (o.k === c ? { k: c, asc: !o.asc } : { k: c, asc: c === "jornada" }));
  const flecha = (c: string) => (orden.k === c ? orden.asc ? <ArrowUp size={11} className="inline" /> : <ArrowDown size={11} className="inline" /> : null);
  useEffect(() => {
    const el = caja.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => mideScroll(el, setScroll));
    ro.observe(el);
    if (el.firstElementChild) ro.observe(el.firstElementChild);
    return () => ro.disconnect();
  }, [estrecho, pestana]);
  /* Las tres cifras de la tarjeta del móvil: la de «Qué se mira» y las dos primeras de la pestaña. */
  const elegida = met(k);
  const tres = [elegida, ...columnas.filter((m) => m.k !== elegida.k)].slice(0, 3);
  /* ▲/▼: cada partido frente a la media de los OTROS (refEquipo), como el titular; en las cifras que ya son un %, más de 3 puntos. */
  const marca = (m: Metrica, v: number | null, partido: string) => {
    const r = refDe(m, partido);
    const md = r?.media ?? null;
    const dif = v != null && md != null && md !== 0 ? ((v - md) / Math.abs(md)) * 100 : null;
    const fuera = dif != null && Math.abs(dif) > UMBRAL_MARCA && !(m.u === "%" && Math.abs(v! - md!) < 3);
    if (!fuera) return null;
    const bueno = m.sentido ? (m.sentido === "mas" ? dif! > 0 : dif! < 0) : null;
    return (
      <span className="ml-1 text-[10px]" style={{ color: bueno == null ? tinta(0.55) : bueno ? MEJOR : PEOR }} aria-label={dif! > 0 ? "por encima de la media de los demás" : "por debajo de la media de los demás"} title={`${dif! > 0 ? "Por encima" : "Por debajo"} de la media de los otros ${r?.n} (${fmt(md, m.dec)})`}>
        {dif! > 0 ? "▲" : "▼"}
      </span>
    );
  };

  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-5" aria-labelledby="cp-tabla">
      <h3 id="cp-tabla" className="text-base font-bold text-white">
        Todos los partidos, cifra a cifra
      </h3>
      <p className="mt-0.5 text-xs text-white/55">
        Elige el grupo de cifras. Pulsa una columna para ordenar. ▲/▼: más de un {UMBRAL_MARCA} % por encima o por debajo de la media de los otros partidos (sin ese) (en verde o naranja sólo donde más es claramente mejor o peor). Marca la casilla para llevarlo al cara a cara (hasta 4).
      </p>
      <div className="mt-3 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Qué cifras se ven en la tabla">
        {PESTANAS_TABLA.map((x) => (
          <button
            key={x.k}
            type="button"
            role="radio"
            aria-checked={pestana === x.k}
            onClick={() => setPestana(x.k)}
            className={`min-h-[32px] rounded-full border px-3 text-xs ${pestana === x.k ? "border-[#C8A96B]/60 bg-[#C8A96B]/15 text-white" : "border-white/10 text-white/60 hover:border-white/25"}`}
          >
            {x.t}
          </button>
        ))}
      </div>
      {estrecho ? (
        <>
          <p className="mt-3 text-[11px] text-white/50">
            Primero, la de «Qué se mira» ({elegida.t}); al lado, dos de «{(PESTANAS_TABLA.find((x) => x.k === pestana) ?? PESTANAS_TABLA[0]).t}». Ordenar por:{" "}
            <button type="button" onClick={() => ordena("jornada")} className="text-[#C8A96B] underline-offset-2 hover:underline">
              jornada {flecha("jornada")}
            </button>{" "}
            ·{" "}
            <button type="button" onClick={() => ordena(elegida.k)} className="text-[#C8A96B] underline-offset-2 hover:underline">
              {enFrase(elegida.t)} {flecha(elegida.k)}
            </button>
          </p>
          <ul className="mt-2 space-y-2">
            {filas.map((x) => {
              const esAb = x.f.partido === abierto;
              return (
                <li key={x.f.partido} className={`rounded-xl border p-2.5 ${esAb ? "border-[#C8A96B]/60 bg-[#C8A96B]/10" : "border-white/10 bg-white/[0.02]"}`}>
                  <div className="flex items-center justify-between gap-2">
                    <Link href={hrefVista(x.f.partido, { vista: "equipo" })} className="min-w-0 truncate text-sm font-semibold text-white hover:underline">
                      {etiqueta(x.f)}
                    </Link>
                    <span className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold tabular-nums text-white">
                      {x.res && <span className="inline-block h-2 w-2 rounded-full" style={{ background: COLOR_RES[x.res] }} />}
                      {marcador(x.f)}
                      <span className="font-normal text-white/45">{x.casa === true ? "casa" : x.casa === false ? "fuera" : ""}</span>
                    </span>
                  </div>
                  <dl className="mt-2 grid grid-cols-3 gap-1.5">
                    {tres.map((m) => {
                      const v = m.val(x);
                      const b = m.base?.(x);
                      return (
                        <div key={m.k} className="min-w-0 rounded-lg bg-white/[0.04] px-2 py-1.5" title={m.nombres?.(x) ?? undefined}>
                          <dt className="text-[10px] leading-tight text-white/50">{m.t}</dt>
                          <dd className="mt-0.5 text-sm font-semibold tabular-nums text-white">
                            {conU(m, v)}
                            {marca(m, v, x.f.partido)}
                          </dd>
                          {b ? <dd className="text-[10px] tabular-nums text-white/45">{b}</dd> : null}
                        </div>
                      );
                    })}
                  </dl>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <EnlacesPartido f={x.f} />
                    <label className="inline-flex min-h-[32px] items-center gap-1.5 text-[11px] text-white/60">
                      <input type="checkbox" checked={cara.includes(x.f.partido)} onChange={() => alterna(x.f.partido)} className="h-4 w-4 accent-[#C8A96B]" />
                      Cara a cara
                    </label>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      ) : (
        <div className="relative mt-3">
          <div ref={caja} onScroll={(e) => mideScroll(e.currentTarget, setScroll)} className="overflow-x-auto rounded-xl border border-white/10">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/10 text-left align-bottom text-white/60">
                  <th className="sticky left-0 z-10 bg-[#121820] px-2 py-2 font-medium" style={scroll.izq ? { boxShadow: SOMBRA_FIJA } : undefined}>
                    <button type="button" onClick={() => ordena("jornada")} className="whitespace-nowrap hover:text-white">
                      Jornada {flecha("jornada")}
                    </button>
                  </th>
                  <th className="px-2 py-2 font-medium">Resultado</th>
                  {columnas.map((m) => (
                    <th key={m.k} className="px-2 py-2 text-right font-medium" title={m.largo}>
                      <button type="button" onClick={() => ordena(m.k)} className="max-w-[9rem] text-right leading-tight hover:text-white">
                        {m.t} {flecha(m.k)}
                      </button>
                    </th>
                  ))}
                  <th className="px-2 py-2 font-medium">Ver</th>
                  <th className="px-2 py-2 font-medium">Cara a cara</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((x) => {
                  const esAb = x.f.partido === abierto;
                  const enCara = cara.includes(x.f.partido);
                  return (
                    <tr key={x.f.partido} className={`border-b border-white/5 ${esAb ? "bg-[#C8A96B]/10" : "hover:bg-white/[0.03]"}`}>
                      <td className="sticky left-0 z-10 bg-[#121820] px-2 py-2" style={{ boxShadow: [esAb ? `inset 4px 0 0 ${ORO}` : "", scroll.izq ? SOMBRA_FIJA : ""].filter(Boolean).join(", ") || undefined }}>
                        <Link href={hrefVista(x.f.partido, { vista: "equipo" })} className="whitespace-nowrap font-semibold text-white hover:underline" title="Abrir este partido">
                          {etiqueta(x.f)}
                        </Link>
                        <span className="ml-1.5 text-[10px] text-white/45">{x.casa === true ? "casa" : x.casa === false ? "fuera" : ""}</span>
                      </td>
                      <td className="px-2 py-2">
                        {x.res ? (
                          <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-semibold tabular-nums text-white">
                            <span className="inline-block h-2 w-2 rounded-full" style={{ background: COLOR_RES[x.res] }} />
                            {marcador(x.f)}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      {columnas.map((m) => {
                        const v = m.val(x);
                        const b = m.base?.(x);
                        return (
                          <td key={m.k} className="whitespace-nowrap px-2 py-2 text-right tabular-nums text-white/85" title={m.nombres?.(x) ?? undefined}>
                            {conU({ ...m, u: m.u === "m/min" ? "" : m.u }, v)}
                            {marca(m, v, x.f.partido)}
                            {b ? <span className="block text-[10px] text-white/45">{b}</span> : null}
                          </td>
                        );
                      })}
                      <td className="whitespace-nowrap px-2 py-1.5">
                        <EnlacesPartido f={x.f} unaLinea />
                      </td>
                      <td className="px-2 py-2 text-center">
                        <input type="checkbox" checked={enCara} onChange={() => alterna(x.f.partido)} aria-label={`Llevar ${etiqueta(x.f)} al cara a cara`} className="h-4 w-4 accent-[#C8A96B]" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-white/15 font-semibold text-white">
                  <td className="sticky left-0 z-10 bg-[#121820] px-2 py-2" style={scroll.izq ? { boxShadow: SOMBRA_FIJA } : undefined}>
                    <span className="block whitespace-nowrap">Referencia del abierto</span>
                    <span className="block text-[10px] font-normal text-white/50">media de los otros (sin él)</span>
                  </td>
                  <td className="px-2 py-2" />
                  {columnas.map((m) => {
                    const r = refDe(m, abierto);
                    return (
                      <td key={m.k} className="whitespace-nowrap px-2 py-2 text-right tabular-nums" title={r ? `${textoRefEquipo(r)}: de ${fmt(r.min, m.dec)} a ${fmt(r.max, m.dec)}` : undefined}>
                        {conU({ ...m, u: m.u === "m/min" ? "" : m.u }, r?.media ?? null)}
                        {r ? <span className="block text-[10px] font-normal text-white/45">n = {r.n}</span> : null}
                      </td>
                    );
                  })}
                  <td className="px-2 py-2" colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
          {scroll.der && (
            <span aria-hidden className="pointer-events-none absolute inset-y-px right-px flex w-12 items-center justify-end rounded-r-xl bg-gradient-to-l from-[#121820] to-transparent pr-1.5 text-base font-bold text-[#C8A96B]">
              ›
            </span>
          )}
        </div>
      )}
      <p className="mt-2 text-[11px] text-white/45">
        Metros/min, carrera rápida (HSR), carga alta (HMLD) y pico, en m/min por jugador de campo; las acciones, por cada 10′ de balón en juego (debajo, el total y los minutos). Con el ratón sobre una columna, qué es.
        {scroll.der ? " Desliza la tabla a la derecha para ver el resto." : ""}
      </p>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  2 BIS. CÓMO LLEGAMOS A CADA PARTIDO                                */
/* ------------------------------------------------------------------ */

/*
| CÓMO LLEGAMOS (16/12/2026, jueces: «carga alta del anterior y días de descanso
| frente a la caída de los últimos 15′, un punto por partido con su resultado,
| aviso de tendencia con 15 puntos»). Un eje cada cosa: x, lo que traíamos (a
| elegir); y, la caída del equipo en los últimos 15′ (negativo = se cae). La recta
| es la de mínimos cuadrados; la correlación (r, de −1 a 1), cuánto se alinean.
| Con menos de N_FIRME_LLEGADA partidos es tendencia, y nunca se dice que una cosa
| cause la otra. Sólo entran los partidos con el anterior en el índice.
*/
const N_FIRME_LLEGADA = 30;
/* Por debajo de esto (en valor absoluto), «no se ve relación» (criterio de partida, ajustable). */
const R_RELACION = 0.3;
type EjeLlegada = "descanso" | "hmldAnt";
const EJES_LLEGADA: { k: EjeLlegada; t: string; frase: string; mas: string }[] = [
  { k: "descanso", t: "Días de descanso", frase: "los días de descanso", mas: "más días de descanso" },
  { k: "hmldAnt", t: "Carga alta del anterior", frase: "la carga alta (HMLD) del partido anterior", mas: "más carga alta en el partido anterior" },
];

function Llegada({ partidos, abierto }: { partidos: Partido[]; abierto: string }) {
  const [eje, setEje] = useState<EjeLlegada>("descanso");
  const [sobre, setSobre] = useState<string | null>(null);
  const estrecho = useEstrecho(640);
  const ej = EJES_LLEGADA.find((x) => x.k === eje)!;
  const mx = met(eje);
  const my = met("caida15");
  const pts = partidos.map((x) => ({ x, a: mx.val(x), b: my.val(x) })).filter((q): q is { x: Partido; a: number; b: number } => q.a != null && q.b != null);
  /* Con qué ejes hay al menos 3 partidos (el que no tiene, no se ofrece). */
  const ejes = EJES_LLEGADA.filter((e) => partidos.filter((x) => met(e.k).val(x) != null && my.val(x) != null).length >= 3);
  if (!ejes.length) return null;
  const n = pts.length;
  const ma = pts.reduce((s, q) => s + q.a, 0) / Math.max(1, n);
  const mb = pts.reduce((s, q) => s + q.b, 0) / Math.max(1, n);
  const sab = pts.reduce((s, q) => s + (q.a - ma) * (q.b - mb), 0);
  const saa = pts.reduce((s, q) => s + (q.a - ma) ** 2, 0);
  const sbb = pts.reduce((s, q) => s + (q.b - mb) ** 2, 0);
  const pend = saa ? sab / saa : null;
  const r = saa && sbb ? sab / Math.sqrt(saa * sbb) : null;
  /* Los que no entran, con su motivo: sin el anterior en el índice, o sin la caída (no hay los dos cuartos de hora). */
  const sinAnterior = partidos.filter((x) => x.f.jornada != null && mx.val(x) == null);
  const sinCaida = partidos.filter((x) => x.f.jornada != null && mx.val(x) != null && my.val(x) == null);

  const W = estrecho ? 360 : 1000;
  const H = estrecho ? 280 : 300;
  const FS = 12;
  const PI = estrecho ? 44 : 56;
  const PD = estrecho ? 16 : 24;
  const PA = 18;
  const PB = 46;
  const R = estrecho ? 6 : 8;
  const as = pts.map((q) => q.a);
  const bs = [...pts.map((q) => q.b), 0];
  const aLo0 = Math.min(...as);
  const aHi0 = Math.max(...as);
  const aM = (aHi0 - aLo0) * 0.08 || 1;
  const aLo = eje === "descanso" ? Math.floor(aLo0 - 0.5) : aLo0 - aM;
  const aHi = eje === "descanso" ? Math.ceil(aHi0 + 0.5) : aHi0 + aM;
  const bLo0 = Math.min(...bs);
  const bHi0 = Math.max(...bs);
  const bM = (bHi0 - bLo0) * 0.12 || 2;
  const bLo = bLo0 - bM;
  const bHi = bHi0 + bM;
  const xDe = (v: number) => PI + ((v - aLo) / (aHi - aLo || 1)) * (W - PI - PD);
  const yDe = (v: number) => PA + (1 - (v - bLo) / (bHi - bLo || 1)) * (H - PA - PB);
  const marcasX = eje === "descanso" ? Array.from({ length: aHi - aLo + 1 }, (_, i) => aLo + i).filter((v, i, xs) => xs.length <= 12 || i % 2 === 0) : Array.from({ length: 5 }, (_, i) => aLo + ((aHi - aLo) * (i + 0.5)) / 5);
  const marcasY = Array.from({ length: 4 }, (_, i) => bLo + ((bHi - bLo) * (i + 0.5)) / 4);
  /* Los que caen en el mismo sitio, uno al lado del otro. */
  const vistos = new Map<string, number>();
  const sitio = pts.map((q) => {
    const clave = `${q.a}|${q.b}`;
    const k = vistos.get(clave) ?? 0;
    vistos.set(clave, k + 1);
    return { q, cx: xDe(q.a) + k * (R * 1.6), cy: yDe(q.b) };
  });
  const hover = sitio.find((s) => s.q.x.f.partido === sobre);
  const peor = [...pts].sort((x, y) => x.b - y.b)[0];
  const tendencia = n < N_FIRME_LLEGADA;
  /* La conclusión: si se ve relación y en qué sentido, con su base; nunca una causa. */
  const conclusion = (() => {
    if (n < 3 || r == null || pend == null) return null;
    const base = `correlación ${num(r, 2)}, ${n} partidos${tendencia ? ": tendencia" : ""}`;
    if (Math.abs(r) < R_RELACION) return `Con ${n} partidos no se ve relación entre ${ej.frase} y la caída de los últimos 15′ (${base}).`;
    return `Con ${ej.mas}, el equipo ${pend > 0 ? "se cae menos" : "se cae más"} en los últimos 15′ (${base}). Es una relación, no una causa: en el mismo partido cambian el rival, el marcador y los cambios.`;
  })();
  /* Con los días: descanso corto frente al resto, si hay de los dos. */
  const cortos = eje === "descanso" ? pts.filter((q) => q.a < DESCANSO_CORTO) : [];
  const largos = eje === "descanso" ? pts.filter((q) => q.a >= DESCANSO_CORTO) : [];
  const med = (xs: { b: number }[]) => xs.reduce((s, q) => s + q.b, 0) / xs.length;

  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-5" aria-labelledby="cp-llegada">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h3 id="cp-llegada" className="text-base font-bold text-white">
            Cómo llegamos a cada partido
          </h3>
          <p className="mt-0.5 text-xs text-white/55">
            Cada punto, un partido, del color de su resultado. A lo ancho, {ej.frase}; a lo alto, la caída del equipo en los últimos 15′ frente a los primeros 15′ (m/min; por debajo de 0, se cae). La raya discontinua, la tendencia de los puntos.
          </p>
        </div>
        {ejes.length > 1 && (
          <div role="radiogroup" aria-label="Qué traíamos" className="flex flex-wrap gap-1.5">
            {ejes.map((e) => (
              <button
                key={e.k}
                type="button"
                role="radio"
                aria-checked={eje === e.k}
                onClick={() => setEje(e.k)}
                className={`min-h-[34px] rounded-full border px-3 text-xs font-medium ${eje === e.k ? "border-[#C8A96B]/60 bg-[#C8A96B]/15 text-white" : "border-white/10 text-white/60 hover:border-white/25"}`}
              >
                {e.t}
              </button>
            ))}
          </div>
        )}
      </div>
      {conclusion && (
        <p className="mt-3 text-base font-semibold leading-snug text-white sm:text-lg">
          {tendencia && <span className="mr-1.5 rounded-full border border-white/20 px-1.5 py-px align-middle text-[11px] font-semibold text-white/70">Tendencia</span>}
          {conclusion}
        </p>
      )}
      {/* Sólo con al menos MIN_GRUPO partidos a cada lado: un partido solo no es una media. */}
      {cortos.length >= MIN_GRUPO && largos.length >= MIN_GRUPO && (
        <p className="mt-1 text-sm text-white/70">
          Con menos de {DESCANSO_CORTO} días, la caída media fue {conU(my, med(cortos))} ({cortos.length} {cortos.length === 1 ? "partido" : "partidos"}: {cortos.map((q) => `J${q.x.f.jornada}`).join(", ")}); con {DESCANSO_CORTO} o más, {conU(my, med(largos))} ({largos.length}).
        </p>
      )}
      {n < 3 ? (
        <p className="mt-4 text-sm text-white/60">Hacen falta al menos 3 partidos con el anterior en el índice.</p>
      ) : (
        <>
          <div className="relative mt-3">
            <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" style={estrecho ? { minHeight: 220 } : undefined} role="img" aria-label={`${ej.t} frente a la caída de los últimos 15′, un punto por partido`}>
              {marcasY.map((v, i) => (
                <g key={`y${i}`}>
                  <line x1={PI} x2={W - PD} y1={yDe(v)} y2={yDe(v)} stroke={tinta(0.08)} />
                  <text x={PI - 6} y={yDe(v) + 4} textAnchor="end" fontSize={FS} fill={tinta(0.55)}>
                    {conU(my, Math.round(v))}
                  </text>
                </g>
              ))}
              <line x1={PI} x2={W - PD} y1={yDe(0)} y2={yDe(0)} stroke={tinta(0.4)} />
              {marcasX.map((v, i) => (
                <text key={`x${i}`} x={xDe(v)} y={H - PB + 18} textAnchor="middle" fontSize={FS} fill={tinta(0.55)}>
                  {num(v, eje === "descanso" ? 0 : 1)}
                </text>
              ))}
              <text x={(PI + W - PD) / 2} y={H - 8} textAnchor="middle" fontSize={FS} fill={tinta(0.7)}>
                {eje === "descanso" ? "días desde el partido anterior" : "carga alta del anterior (m/min)"}
              </text>
              {eje === "descanso" && DESCANSO_CORTO > aLo && DESCANSO_CORTO < aHi && (
                <g>
                  <line x1={xDe(DESCANSO_CORTO - 0.5)} x2={xDe(DESCANSO_CORTO - 0.5)} y1={PA} y2={H - PB} stroke={tinta(0.25)} strokeDasharray="2 4" />
                  <text x={xDe(DESCANSO_CORTO - 0.5) - 4} y={PA + 10} textAnchor="end" fontSize={FS - 1} fill={tinta(0.55)}>
                    descanso corto
                  </text>
                </g>
              )}
              {pend != null && (
                <line x1={xDe(aLo0)} x2={xDe(aHi0)} y1={yDe(mb + pend * (aLo0 - ma))} y2={yDe(mb + pend * (aHi0 - ma))} stroke={tinta(0.55)} strokeWidth={1.5} strokeDasharray="6 5" />
              )}
              {sitio.map(({ q, cx, cy }) => {
                const esAb = q.x.f.partido === abierto;
                const rotula = esAb || q === peor;
                const borde = cx > W - PD - 30 ? "end" : cx < PI + 30 ? "start" : "middle";
                return (
                  <g key={q.x.f.partido} onMouseEnter={() => setSobre(q.x.f.partido)} onMouseLeave={() => setSobre((s) => (s === q.x.f.partido ? null : s))} onClick={() => setSobre(q.x.f.partido)} style={{ cursor: "pointer" }}>
                    <circle cx={cx} cy={cy} r={R + 10} fill="transparent" />
                    {esAb && <circle cx={cx} cy={cy} r={R + 5} fill="none" stroke={ORO} strokeWidth={3} />}
                    <circle cx={cx} cy={cy} r={R} fill={q.x.res ? COLOR_RES[q.x.res] : tinta(0.6)} stroke="var(--rmcf-surface, #0B0F14)" strokeWidth={2} />
                    {rotula && (
                      <text x={borde === "end" ? cx + R : borde === "start" ? cx - R : cx} y={cy - R - 7} textAnchor={borde} fontSize={FS} fontWeight={800} fill={tinta(0.9)}>
                        J{q.x.f.jornada} {conU(my, q.b)}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
            {hover && (
              <div className="pointer-events-none absolute left-1/2 top-1 -translate-x-1/2 rounded-lg border border-white/15 bg-[#121820]/95 px-3 py-1.5 text-xs text-white shadow-xl">
                <b>{etiqueta(hover.q.x.f)}</b> · {marcador(hover.q.x.f)} · {conU(mx, hover.q.a)}
                {eje === "descanso" ? "" : " del anterior"} · últimos 15′ {conU(my, hover.q.b)}
              </div>
            )}
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/60">
            {(["G", "E", "P"] as const).map((rr) => (
              <span key={rr} className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: COLOR_RES[rr] }} /> {TEXTO_RES[rr]}
              </span>
            ))}
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-full border-2" style={{ borderColor: ORO }} /> El abierto
            </span>
            {pend != null && (
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block w-4 border-t-2 border-dashed" style={{ borderColor: tinta(0.55) }} /> Tendencia de los puntos
              </span>
            )}
          </div>
          {sinAnterior.length + sinCaida.length > 0 && (
            <p className="mt-2 text-[11px] text-white/45">
              {sinAnterior.length > 0 ? `${sinAnterior.map((x) => `J${x.f.jornada}`).join(", ")} no ${sinAnterior.length === 1 ? "entra" : "entran"}: sin la jornada anterior en el índice (sin GPS no sabemos si hubo otro partido entre medias). ` : ""}
              {sinCaida.length > 0 ? `${sinCaida.map((x) => `J${x.f.jornada}`).join(", ")}: sin la caída de los últimos 15′.` : ""}
            </p>
          )}
        </>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  3. CARA A CARA                                                     */
/* ------------------------------------------------------------------ */

const CARA_METRICAS = ["mMin", "hsrMin", "hmldMin", "sprints90", "accdec", "pico5", "p1", "p2", "caida15", "enJuego", "posesion", "conBalon", "sinBalon", "sinCon", "transDef", "transOf", "dosEncima", "robo8", "R", "P", "Q", "area", "catPl", "catFc", "xg", "xga", "ppda"];
const FASES: { k: "ataqueOrg" | "transOf" | "abpOf" | "defensaOrg" | "transDef" | "abpDef"; t: string; c: string }[] = [
  { k: "ataqueOrg", t: "Ataque organizado", c: "#4F8FE8" },
  { k: "transOf", t: "Tras robar", c: "#1B9E77" },
  { k: "abpOf", t: "ABP a favor", c: "#9B7FE6" },
  { k: "defensaOrg", t: "Defensa organizada", c: "#D9792B" },
  { k: "transDef", t: "Tras perder", c: "#D9534F" },
  { k: "abpDef", t: "ABP en contra", c: "#C77DBA" },
];

/* Las cifras clave del cara a cara (16/12/2026, jueces: «15 barras alejan la conclusión»): 6, con «Ver todas». */
const CARA_CLAVE = ["mMin", "hsrMin", "hmldMin", "sprints90", "sinCon", "dosEncima"];
const N_CLAVE = 6;
/* La base de cada barra: la de la cifra (acciones, presión, FC) o, en las de GPS, cuántos de campo con GPS. */
const GRUPOS_GPS: Grupo[] = ["Ritmo", "Partes", "Momentos"];
const baseBarra = (m: Metrica, x: Partido) => m.base?.(x) ?? (GRUPOS_GPS.includes(m.grupo) ? `${fmt(x.c.n)} de campo con GPS` : null);

function CaraACara({ partidos, cara, alterna }: { partidos: Partido[]; cara: string[]; alterna: (id: string) => void }) {
  const sel = cara.map((id) => partidos.find((x) => x.f.partido === id)).filter((x): x is Partido => Boolean(x));
  const [grupo, setGrupo] = useState<Grupo | "Todo">("Todo");
  const [todas, setTodas] = useState(false);
  const todasFilas = CARA_METRICAS.map(met).filter((m) => sel.some((x) => m.val(x) != null));
  /* Lo que más los separa: la métrica (de ritmo, juego o presión) con más distancia relativa entre el mayor y el menor. */
  const separa = (() => {
    if (sel.length < 2) return [];
    return CARA_METRICAS.map(met)
      .filter((m) => !["Acciones", "Opta", "Catapult"].includes(m.grupo))
      .map((m) => {
        const vs = sel.map((x) => ({ x, v: m.val(x) })).filter((q): q is { x: Partido; v: number } => q.v != null);
        if (vs.length < 2) return null;
        const max = vs.reduce((a, b) => (b.v > a.v ? b : a));
        const min = vs.reduce((a, b) => (b.v < a.v ? b : a));
        const rel = m.u === "%" ? Math.abs(max.v - min.v) / 25 : Math.abs(min.v) ? (max.v - min.v) / Math.abs(min.v) : 0;
        return { m, max, min, rel };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x && x.rel > 0.08))
      .sort((a, b) => b.rel - a.rel)
      .slice(0, 3);
  })();
  /* Las clave: primero las que más los separan, luego las de siempre, hasta 6. */
  const clave = [...new Set([...separa.map((x) => x.m.k), ...CARA_CLAVE])]
    .map(met)
    .filter((m) => sel.some((x) => m.val(x) != null))
    .slice(0, N_CLAVE);
  const filas = todas ? todasFilas.filter((m) => grupo === "Todo" || m.grupo === grupo) : clave;

  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-5" aria-labelledby="cp-cara">
      <h3 id="cp-cara" className="text-base font-bold text-white">
        Cara a cara
      </h3>
      <p className="mt-0.5 text-xs text-white/55">De 2 a 4 partidos, cifra a cifra. Elígelos aquí o con la casilla de la tabla.</p>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {partidos.map((x) => {
          const i = cara.indexOf(x.f.partido);
          const on = i >= 0;
          return (
            <button
              key={x.f.partido}
              type="button"
              aria-pressed={on}
              onClick={() => alterna(x.f.partido)}
              className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 text-xs ${on ? "border-white/30 bg-white/10 text-white" : "border-white/10 text-white/55 hover:border-white/25"}`}
            >
              {on && <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: SERIE[i] }} />}
              J{x.f.jornada ?? "?"} {x.f.rival}
            </button>
          );
        })}
      </div>
      {sel.length < 2 ? (
        <p className="mt-4 text-sm text-white/60">Elige al menos dos partidos.</p>
      ) : (
        <>
          <div className={`mt-4 grid gap-2 ${sel.length === 2 ? "sm:grid-cols-2" : sel.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2 lg:grid-cols-4"}`}>
            {sel.map((x, i) => (
              <div key={x.f.partido} className="rounded-xl border border-white/10 bg-white/[0.02] p-3" style={{ borderTop: `4px solid ${SERIE[i]}` }}>
                <p className="text-sm font-bold text-white">{etiqueta(x.f)}</p>
                <p className="mt-0.5 text-xs text-white/60">
                  {x.res ? (
                    <span className="font-semibold" style={{ color: COLOR_RES[x.res] }}>
                      {TEXTO_RES[x.res]} {marcador(x.f)}
                    </span>
                  ) : (
                    marcador(x.f)
                  )}{" "}
                  · {x.casa === true ? "en casa" : x.casa === false ? "fuera" : ""} · {x.f.fecha?.slice(8, 10)}/{x.f.fecha?.slice(5, 7)}
                </p>
                <p className="mt-1 text-xs text-white/55">
                  {fmt(x.c.n)} de campo con GPS · {fmt(x.c.enJuegoMin)}′ en juego{x.c.opta?.xg != null ? ` · goles esperados (xG) ${fmt(x.c.opta.xg, 2)}-${fmt(x.c.opta.xga, 2)}` : ""}
                </p>
                <EnlacesPartido f={x.f} className="mt-2" />
              </div>
            ))}
          </div>

          {separa.length > 0 && (
            <div className="mt-4 rounded-xl border border-[#C8A96B]/30 bg-[#C8A96B]/[0.07] p-3">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#C8A96B]">Lo que más los separa</p>
              <ul className="mt-1.5 space-y-1 text-sm text-white/85">
                {separa.map(({ m, max, min }) => (
                  <li key={m.k}>
                    <b className="text-white">{m.t}</b>: {etiqueta(max.x.f)} {conU(m, max.v)} frente a {etiqueta(min.x.f)} {conU(m, min.v)}
                    {m.u !== "%" && min.v ? ` (${fmt(((max.v - min.v) / Math.abs(min.v)) * 100)} % más)` : ""}.
                  </li>
                ))}
              </ul>
            </div>
          )}

          {todas && (
          <div className="mt-4 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Qué cifras">
            {(["Todo", ...GRUPOS.filter((g) => todasFilas.some((m) => m.grupo === g))] as const).map((g) => (
              <button
                key={g}
                type="button"
                role="radio"
                aria-checked={grupo === g}
                onClick={() => setGrupo(g)}
                className={`min-h-[32px] rounded-full border px-3 text-xs ${grupo === g ? "border-[#C8A96B]/60 bg-[#C8A96B]/15 text-white" : "border-white/10 text-white/60 hover:border-white/25"}`}
              >
                {g}
              </button>
            ))}
          </div>
          )}
          <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/45">{todas ? `Todas las cifras (${todasFilas.length})` : `Las ${filas.length} cifras clave`}</p>
          <div className="mt-2 space-y-3">
            {filas.map((m) => {
              const vs = sel.map((x) => m.val(x));
              const max = Math.max(...vs.map((v) => Math.abs(v ?? 0)), 0.0001);
              const nums = vs.filter((v): v is number => v != null);
              const top = nums.length ? Math.max(...nums) : null;
              return (
                <div key={m.k} className="grid gap-1.5 sm:grid-cols-[220px_minmax(0,1fr)] sm:items-center">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">{m.t}</p>
                    {/* 16/12/2026 (jueces): el texto entero, en dos líneas si hace falta (antes, cortado). */}
                    <p className="text-[11px] leading-snug text-white/45">{m.largo}</p>
                  </div>
                  <div className="space-y-1">
                    {sel.map((x, i) => {
                      const v = vs[i];
                      const anchura = v == null ? 0 : Math.max(2, (Math.abs(v) / max) * 100);
                      const b = v == null ? null : baseBarra(m, x);
                      return (
                        <div key={x.f.partido} className="flex items-center gap-2">
                          <span className="w-12 shrink-0 text-right text-[11px] text-white/50">J{x.f.jornada ?? "?"}</span>
                          <div className="relative h-4 min-w-0 flex-1 rounded-sm bg-white/[0.05]">
                            {v != null && <div className="absolute inset-y-0 left-0 rounded-sm" style={{ width: `${anchura}%`, background: SERIE[i], opacity: v < 0 ? 0.55 : 1 }} />}
                          </div>
                          <span className={`w-28 shrink-0 text-right text-xs tabular-nums leading-tight sm:w-36 ${v != null && v === top && sel.length > 1 ? "font-bold text-white" : "text-white/75"}`}>
                            {conU(m, v)}
                            {b ? <span className="block text-[10px] font-normal text-white/45">{b}</span> : null}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          {todasFilas.length > clave.length && (
            <button
              type="button"
              onClick={() => {
                setTodas((t) => !t);
                setGrupo("Todo");
              }}
              aria-expanded={todas}
              className="mt-3 inline-flex min-h-[34px] items-center rounded-full border border-[#C8A96B]/50 px-3 text-xs font-semibold text-[#C8A96B] hover:bg-[#C8A96B]/10"
            >
              {todas ? "Ver sólo las clave ▴" : `Ver todas las cifras (${todasFilas.length}) ▾`}
            </button>
          )}

          <div className="mt-5">
            <p className="text-sm font-semibold text-white">El reloj de las fases</p>
            <p className="text-[11px] text-white/45">Minutos de balón en juego en cada fase: dónde se fue el partido.</p>
            <div className="mt-2 space-y-1.5">
              {sel.map((x) => {
                const tot = FASES.reduce((a, f) => a + (x.c.fases[f.k] ?? 0), 0);
                return (
                  <div key={x.f.partido} className="flex items-center gap-2">
                    <span className="w-12 shrink-0 text-right text-[11px] text-white/50">J{x.f.jornada ?? "?"}</span>
                    <div className="flex h-6 min-w-0 flex-1 overflow-hidden rounded-sm">
                      {FASES.map((f) => {
                        const v = x.c.fases[f.k] ?? 0;
                        return v > 0 ? (
                          <div key={f.k} className="flex items-center justify-center text-[10px] font-bold text-white" style={{ width: `${(v / (tot || 1)) * 100}%`, background: f.c, borderRight: "2px solid var(--rmcf-surface, #0B0F14)" }} title={`${f.t}: ${fmt(v, 1)}′`}>
                            {v / (tot || 1) > 0.08 ? `${fmt(v)}′` : ""}
                          </div>
                        ) : null;
                      })}
                    </div>
                    <span className="w-12 shrink-0 text-right text-xs tabular-nums text-white/70">{fmt(tot)}′</span>
                  </div>
                );
              })}
            </div>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-white/60">
              {FASES.map((f) => (
                <span key={f.k} className="inline-flex items-center gap-1">
                  <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: f.c }} />
                  {f.t}
                </span>
              ))}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  4. SEGÚN EL RESULTADO Y EL CAMPO                                   */
/* ------------------------------------------------------------------ */

const GRUPO_METRICAS = ["mMin", "hsrMin", "hmldMin", "sprints90", "pico5", "caida2", "caen", "enJuego", "posesion", "sinCon", "dosEncima", "robo8", "R", "xg", "xga"];
/* Las cifras físicas del titular: si el ritmo y la carrera rápida separan o no los grupos. */
const FISICAS: { k: string; t: string }[] = [
  { k: "mMin", t: "el ritmo" },
  { k: "hsrMin", t: "la carrera rápida (HSR)" },
  { k: "hmldMin", t: "la carga alta (HMLD)" },
];
/* «Separa» también pide que las medias se aparten al menos esto (en %, o en puntos si la cifra ya es un %): criterio de partida, ajustable. */
const SEPARA_MIN = 3;
/* Con menos partidos por grupo, lo que separa es tendencia (criterio de partida, ajustable). */
const GRUPO_FIRME = 10;
/* Un rango legible: «106,8–112,8»; con negativos, «de −12 % a −2 %». */
const rango = (m: Metrica, a: number, b: number) => (a < 0 || b < 0 ? `de ${conU(m, a)} a ${conU(m, b)}` : `${num(a, m.dec)}–${num(b, m.dec)}`);
const mayus = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

type Est = { media: number; min: number; max: number; p25: number; p75: number; n: number };
function estDe(m: Metrica, xs: Partido[]): Est | null {
  const v = xs.map((x) => m.val(x)).filter((x): x is number => x != null && Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const q = (p: number) => {
    const i = (v.length - 1) * p;
    return v[Math.floor(i)] + (v[Math.ceil(i)] - v[Math.floor(i)]) * (i - Math.floor(i));
  };
  return { media: v.reduce((a, b) => a + b, 0) / v.length, min: v[0], max: v[v.length - 1], p25: q(0.25), p75: q(0.75), n: v.length };
}
const difMedias = (m: Metrica, a: Est, b: Est) => (m.u === "%" ? { d: a.media - b.media, pts: true } : b.media ? { d: ((a.media - b.media) / Math.abs(b.media)) * 100, pts: false } : null);
/*
| Separa (16/12/2026, cuarta ronda): las DOS cosas, la mitad central de un grupo
| (p25-p75) no se cruza con la del otro Y las medias se apartan SEPARA_MIN % o más
| (o puntos). Sólo con lo primero, «110,0 frente a 110,4» salía como que separa.
*/
const separa = (m: Metrica, a: Est | null, b: Est | null) => {
  if (!a || !b || a.n < MIN_GRUPO || b.n < MIN_GRUPO || !(a.p75 < b.p25 || b.p75 < a.p25)) return false;
  const d = difMedias(m, a, b);
  return d != null && Math.abs(d.d) >= SEPARA_MIN;
};

function PorGrupos({ partidos }: { partidos: Partido[] }) {
  const [eje, setEje] = useState<"resultado" | "campo">("resultado");
  const cols =
    eje === "resultado"
      ? (["G", "E", "P"] as const).map((r) => ({ k: r as string, t: `${TEXTO_RES[r]}s`, c: COLOR_RES[r], xs: partidos.filter((x) => x.res === r) }))
      : [
          { k: "casa", t: "En casa", c: ORO, xs: partidos.filter((x) => x.casa === true) },
          { k: "fuera", t: "Fuera", c: "#4F8FE8", xs: partidos.filter((x) => x.casa === false) },
        ];
  const filas = GRUPO_METRICAS.map(met).filter((m) => conDato(m, partidos));
  /* Los dos que se enfrentan en el titular: ganados y perdidos, o casa y fuera. */
  const [ga, gb] = eje === "resultado" ? [cols.find((c) => c.k === "G"), cols.find((c) => c.k === "P")] : [cols[0], cols[1]];
  const firmes = Boolean(ga && gb && ga.xs.length >= MIN_GRUPO && gb.xs.length >= MIN_GRUPO);
  const sepK = new Set(firmes ? filas.filter((m) => separa(m, estDe(m, ga!.xs), estDe(m, gb!.xs))).map((m) => m.k) : []);
  /* Con menos de GRUPO_FIRME partidos en uno de los dos, lo que separa es tendencia (y se ve en el chip). */
  const tend = Boolean(ga && gb && (ga.xs.length < GRUPO_FIRME || gb.xs.length < GRUPO_FIRME));
  const baseGrupos = ga && gb ? `${ga.xs.length} y ${gb.xs.length} partidos` : "";

  /* El titular (16/12/2026, cuarta ronda): primero lo que sí separa, con su base y «tendencia»; luego lo físico que no, con cuánto se apartan. */
  const titular = (() => {
    if (!firmes || !ga || !gb) return null;
    const ta = ga.t.toLowerCase();
    const tb = gb.t.toLowerCase();
    const si = filas
      .filter((m) => sepK.has(m.k))
      .sort((x, y) => Number(FISICAS.some((f) => f.k === y.k)) - Number(FISICAS.some((f) => f.k === x.k)))
      .map((m) => ({ m, a: estDe(m, ga.xs)!, b: estDe(m, gb.xs)! }));
    const noFis = FISICAS.map((x) => {
      const m = met(x.k);
      const a = estDe(m, ga.xs);
      const b = estDe(m, gb.xs);
      return a && b && !sepK.has(m.k) ? { ...x, m, dif: difMedias(m, a, b) } : null;
    }).filter((x): x is NonNullable<typeof x> => Boolean(x));
    const partes: string[] = [];
    if (si.length)
      partes.push(
        `Lo que separa ${ta} y ${tb}${tend ? " (tendencia)" : ""}: ${si
          .slice(0, 3)
          .map((o) => `${enFrase(o.m.t)}, ${conU(o.m, o.a.media)} frente a ${conU(o.m, o.b.media)} (mitades centrales ${rango(o.m, o.a.p25, o.a.p75)} y ${rango(o.m, o.b.p25, o.b.p75)})`)
          .join("; ")} (${baseGrupos})`,
      );
    if (noFis.length) {
      const mx = Math.max(...noFis.map((x) => Math.abs(x.dif?.d ?? 0)));
      const cuanto = mx < 1 ? "menos de un 1 % entre medias" : `hasta un ${fmt(mx)} % entre medias`;
      const ts = noFis.map((x) => x.t);
      const sujeto = ts.length === 1 ? `${mayus(ts[0])} no separa` : ts.length === 2 ? `Ni ${ts[0]} ni ${ts[1]} separan` : `Ni ${ts.slice(0, -1).join(", ni ")}, ni ${ts[ts.length - 1]} separan`;
      partes.push(`${sujeto} ${ta} y ${tb} (${cuanto}, ${baseGrupos})`);
    }
    if (!si.length) partes.push(noFis.length ? "ninguna otra cifra los separa con claridad" : `Ninguna cifra separa ${ta} y ${tb} con claridad (${baseGrupos})`);
    return `${partes.join(si.length ? ". " : "; ")}.`;
  })();

  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-5" aria-labelledby="cp-grupos">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h3 id="cp-grupos" className="text-base font-bold text-white">
            Qué cambia según el resultado y el campo
          </h3>
          <p className="mt-0.5 text-xs text-white/55">
            Cada grupo, su media y su rango (del más bajo al más alto): con {MIN_GRUPO}-5 partidos por grupo no se dan diferencias en %. «Separa»: la mitad central de un grupo no se cruza con la del otro y sus medias se apartan un {SEPARA_MIN} % o más ({SEPARA_MIN} puntos si la cifra ya es un %); criterio de partida, ajustable. Con menos de {GRUPO_FIRME} partidos por grupo, lo que separa es tendencia; con menos de {MIN_GRUPO}, la columna se atenúa.
          </p>
        </div>
        <div role="radiogroup" aria-label="Agrupar por" className="flex gap-1.5">
          {(
            [
              ["resultado", "Por resultado"],
              ["campo", "Casa o fuera"],
            ] as const
          ).map(([k, t]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={eje === k}
              onClick={() => setEje(k)}
              className={`min-h-[34px] rounded-full border px-3 text-xs font-medium ${eje === k ? "border-[#C8A96B]/60 bg-[#C8A96B]/15 text-white" : "border-white/10 text-white/60 hover:border-white/25"}`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>
      {titular && (
        <p className="mt-3 rounded-xl border border-[#C8A96B]/30 bg-[#C8A96B]/[0.07] px-3 py-2 text-sm font-medium text-white">
          {titular} <span className="font-normal text-white/60">Es una relación, no una causa.</span>
        </p>
      )}
      <div className="mt-3 overflow-x-auto rounded-xl border border-white/10">
        <table className="w-full min-w-[620px] border-collapse text-xs">
          <thead>
            <tr className="border-b border-white/10 text-left text-white/60">
              <th className="sticky left-0 z-10 bg-[#121820] px-3 py-2 font-medium">Cifra</th>
              <th className="px-3 py-2 text-right font-medium">Todos ({partidos.length})</th>
              {cols.map((c) => (
                <th key={c.k} className="px-3 py-2 text-right font-medium">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: c.c }} />
                    {c.t} ({c.xs.length})
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map((m) => {
              const todos = estDe(m, partidos);
              const sep = sepK.has(m.k);
              return (
                <tr key={m.k} className="border-b border-white/5">
                  <td className="sticky left-0 z-10 bg-[#121820] px-3 py-2 text-white/85" title={m.largo}>
                    {m.t}
                    {sep && (
                      <span className="ml-1.5 inline-block whitespace-nowrap rounded-full border border-[#C8A96B]/50 px-1.5 text-[10px] font-semibold text-[#C8A96B]" title={`La mitad central de ${ga?.t.toLowerCase()} y la de ${gb?.t.toLowerCase()} no se cruzan y sus medias se apartan un ${SEPARA_MIN} % o más (${baseGrupos})`}>
                        separa{tend ? ` · tendencia, ${baseGrupos.replace(" partidos", "")}` : ""}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-white/70">
                    {conU(m, todos?.media ?? null)}
                    {todos ? <span className="block text-[10px] text-white/40">{rango(m, todos.min, todos.max)}</span> : null}
                  </td>
                  {cols.map((c) => {
                    const e = estDe(m, c.xs);
                    const tenue = c.xs.length < MIN_GRUPO;
                    return (
                      <td key={c.k} className={`px-3 py-2 text-right tabular-nums ${tenue ? "text-white/40" : "text-white"}`} title={e ? `${c.t}: media ${conU(m, e.media)}, de ${conU(m, e.min)} a ${conU(m, e.max)}; mitad central ${conU(m, e.p25)} a ${conU(m, e.p75)} (${e.n} partidos)` : undefined}>
                        {conU(m, e?.media ?? null)}
                        {e ? <span className="block text-[10px] text-white/45">{tenue ? "tendencia" : rango(m, e.min, e.max)}</span> : null}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
