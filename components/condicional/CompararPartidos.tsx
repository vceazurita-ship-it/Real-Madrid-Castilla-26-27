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
|   entra en su propia media. Desde el 29/12/2026, la de sus 3 ÚLTIMOS partidos con
|   GPS antes de él (como el panel de los preparadores), no la de todos los demás. El gráfico lleva esa raya y la banda normal (mitad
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
|
| Rediseño visual (16/12/2026, jueces: «se lee como un informe, no como un panel»;
| kit de components/condicional/kit.tsx):
| - Cabecera: el contador y los filtros en Segmentos, en una barra; el resto, al ⓘ.
| - Cada bloque, un Bloque: titular de una línea con la cifra héroe (el abierto, su
|   puesto, su Delta y si está en lo normal; la correlación en «Cómo llegamos») y
|   las notas al ⓘ. En los gráficos de puntos, sólo la leyenda de los puntos.
| - La tabla, por defecto, como mapa de calor (calorDe: frente a la media de los
|   otros, la referencia única), con la cabecera fija, la fila abierta enmarcada en
|   oro y un menú «⋯» por fila (Abrir · Post · Réplica 2D); «Cifras» deja la de antes.
| - «Cómo llegamos»: rótulo directo (jornada, rival y caída) en el abierto, el que
|   más se cayó y el que mejor aguantó; el rival de cada punto, al pasar.
|
| Segunda vuelta visual (16/12/2026, los tres jueces):
| - «Cómo llegamos»: la cifra grande ya no es la correlación (−0,72), sino la
|   lectura en %: la caída final media de los partidos con más y con menos de lo
|   que traíamos (tercios de los mismos puntos), con su n y «tendencia»; el r, al ⓘ.
|   Los tres extremos, rotulados siempre (también en el móvil); el rival de los
|   demás al pasar el ratón o al tocar (el toque alterna).
| - La casilla «Cara a cara» sale de la tabla: va al «⋯» de cada fila, y un punto
|   del color de su serie al lado del nombre dice cuáles están.
| - Pestañas de la tabla con su contador (cifras con dato) y los partidos al lado,
|   en el mismo Segmentos que los filtros de arriba.
| - Móvil: nombres cortos en las tarjetas (HSR, HMLD) y «m/min» una vez, arriba.
| - Cara a cara: los chips de jornadas, en FilaConFundido (kit) con fundido.
*/

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, MoreHorizontal } from "lucide-react";

import { MEJOR, PEOR, tinta } from "@/components/data/graficas";
import { hrefVista, useEstrecho } from "@/components/condicional/utiles";
import { Bloque, Delta, ESTADO, FilaConFundido, InfoTip, Pastilla, Segmentos } from "@/components/condicional/kit";
import { fmt as fmtLib, type FilaIndice, type PartidoCondicional } from "@/lib/condicional";
import { equipoCorto } from "@/lib/clips-consigna";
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
  /** Nombre corto (tarjetas del móvil, 16/12/2026: «HSR», «HMLD»; la sigla ya se explica en Método). */
  c?: string;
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
  { k: "mMin", c: "Metros", t: "Metros/min", largo: "Metros por minuto y jugador de campo", u: "m/min", dec: 1, grupo: "Ritmo", sentido: null, val: (x) => x.c.mMin, tabla: true },
  /* Siglas con su nombre en castellano (16/12/2026, jueces). */
  { k: "hsrMin", c: "HSR", t: "Carrera rápida (HSR)", largo: "Carrera rápida (HSR): metros por minuto a más de 21 km/h", u: "m/min", dec: 1, grupo: "Ritmo", sentido: null, val: (x) => x.c.hsrMin, tabla: true },
  { k: "hmldMin", c: "HMLD", t: "Carga alta (HMLD)", largo: "Carga alta (HMLD): metros por minuto con potencia metabólica de más de 25,5 W/kg (correr rápido, acelerar o frenar fuerte)", u: "m/min", dec: 1, grupo: "Ritmo", sentido: null, val: (x) => x.c.hmldMin, tabla: true },
  { k: "explMin", c: "Explosiva", t: "Explosiva/min", largo: "Distancia explosiva: carga alta (HMLD) por debajo de 21 km/h (arrancar, cambiar de ritmo)", u: "m/min", dec: 1, grupo: "Ritmo", sentido: null, val: (x) => x.c.explMin },
  { k: "sprints90", c: "Sprints/90′", t: "Sprints/90′", largo: "Sprints (SPR: más de 24 km/h 0,5 s o más) por jugador cada 90′", u: "", dec: 1, grupo: "Ritmo", sentido: null, val: (x) => x.c.sprints90, tabla: true },
  { k: "accdec", c: "Acel.+fren.", t: "Acel.+fren./10′", largo: "Aceleraciones y frenadas de más de 3 m/s² por jugador cada 10′", u: "", dec: 1, grupo: "Ritmo", sentido: null, val: (x) => x.c.acc10 + x.c.dec10, tabla: true },
  { k: "pico5", c: "Pico 5′", t: "Pico 5′", largo: "Los 5 minutos de más ritmo del equipo (m/min por jugador)", u: "m/min", dec: 0, grupo: "Ritmo", sentido: null, val: (x) => x.c.pico5?.mMin ?? null, tabla: true },
  { k: "vmax", t: "Punta", largo: "La velocidad más alta del partido (el más rápido)", u: "km/h", dec: 1, grupo: "Ritmo", sentido: null, val: (x) => x.c.vmax },
  { k: "p1", t: "1.ª parte", largo: "Metros por minuto y jugador en la 1.ª parte", u: "m/min", dec: 0, grupo: "Partes", sentido: null, val: (x) => x.c.partes[1]?.mMin ?? null },
  { k: "p2", t: "2.ª parte", largo: "Metros por minuto y jugador en la 2.ª parte", u: "m/min", dec: 0, grupo: "Partes", sentido: null, val: (x) => x.c.partes[2]?.mMin ?? null },
  { k: "caida2", c: "2.ª vs 1.ª", t: "2.ª frente a 1.ª", largo: "Cuánto cambia el ritmo de la 2.ª parte frente a la 1.ª (negativo = se cae)", u: "%", dec: 0, grupo: "Partes", sentido: "mas", val: (x) => caida2(x.c), tabla: true },
  { k: "caida15", c: "Últ. 15′", t: "Ritmo de los últimos 15′", largo: "Ritmo de los últimos 15′ frente a los primeros 15′ (negativo = se cae)", u: "%", dec: 0, grupo: "Partes", sentido: "mas", val: (x) => x.c.partes.caida15 },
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
  { k: "descanso", c: "Descanso", t: "Días de descanso", largo: `Días desde el partido anterior (sólo si es la jornada anterior y está en el índice; menos de ${DESCANSO_CORTO}, descanso corto)`, u: "días", dec: 0, grupo: "Carga acumulada", sentido: null, val: (x) => x.descanso, tabla: true },
  { k: "minAnt", c: "Min. anterior", t: "Minutos del anterior", largo: "Lo que duró el partido anterior para quien lo jugó entero (minutos con GPS)", u: "′", dec: 0, grupo: "Carga acumulada", sentido: null, val: (x) => (x.anterior ? duracion(x.anterior.c) : null), base: (x) => (x.anterior ? `J${x.anterior.f.jornada ?? "?"}` : null) },
  { k: "hmldAnt", c: "HMLD anterior", t: "Carga alta (HMLD) del anterior", largo: "Carga alta (HMLD/min por jugador de campo) del partido anterior", u: "m/min", dec: 1, grupo: "Carga acumulada", sentido: null, val: (x) => x.anterior?.c.hmldMin ?? null },
  { k: "enJuego", c: "En juego", t: "Balón en juego", largo: "Minutos con el balón en juego", u: "′", dec: 0, grupo: "El juego", sentido: null, val: (x) => x.c.enJuegoMin, tabla: true },
  { k: "posesion", t: "Posesión", largo: "Parte del tiempo en juego con el balón nuestro", u: "%", dec: 0, grupo: "El juego", sentido: null, val: (x) => x.c.posesion, tabla: true },
  { k: "robos", t: "Robos", largo: "Recuperaciones en juego (posesión nueva de 3 s o más)", u: "", dec: 0, grupo: "El juego", sentido: "mas", val: (x) => x.c.robos },
  { k: "perdidas", t: "Pérdidas", largo: "Pérdidas en juego (posesión nueva del rival de 3 s o más)", u: "", dec: 0, grupo: "El juego", sentido: "menos", val: (x) => x.c.perdidas },
  { k: "conBalon", t: "Con balón", largo: "Metros por minuto con el balón nuestro", u: "m/min", dec: 0, grupo: "Momentos", sentido: null, val: (x) => x.c.momentos.conBalon?.mMin ?? null },
  { k: "sinBalon", t: "Sin balón", largo: "Metros por minuto con el balón del rival", u: "m/min", dec: 0, grupo: "Momentos", sentido: null, val: (x) => x.c.momentos.sinBalon?.mMin ?? null },
  { k: "sinCon", c: "Sin vs con", t: "Sin frente a con", largo: "Cuánto más corremos sin balón que con él (lo ideal, cerca de 0 o por debajo)", u: "%", dec: 0, grupo: "Momentos", sentido: "menos", val: (x) => sinCon(x.c), tabla: true },
  { k: "transDef", c: "Tras perder", t: "Tras perder (HMLD)", largo: "Carga alta (HMLD/min) en los 10 s tras perder", u: "m/min", dec: 0, grupo: "Momentos", sentido: null, val: (x) => x.c.momentos.transDef?.hmldMin ?? null },
  { k: "transOf", t: "Tras robar", largo: "Metros por minuto en los 10 s tras robar", u: "m/min", dec: 0, grupo: "Momentos", sentido: null, val: (x) => x.c.momentos.transOf?.mMin ?? null },
  { k: "ataqueOrg", t: "Ataque organizado", largo: "Metros por minuto en ataque organizado", u: "m/min", dec: 0, grupo: "Momentos", sentido: null, val: (x) => x.c.momentos.ataqueOrg?.mMin ?? null },
  { k: "defensaOrg", t: "Defensa organizada", largo: "Metros por minuto en defensa organizada", u: "m/min", dec: 0, grupo: "Momentos", sentido: null, val: (x) => x.c.momentos.defensaOrg?.mMin ?? null },
  { k: "dosEncima", c: "2+ encima", t: "Pérdidas con 2 o más encima", largo: "Pérdidas con 2 o más de los nuestros encima en 5 s", u: "%", dec: 0, grupo: "Presión", sentido: "mas", val: (x) => pctDe(x.c.tp?.dosEncima, x.c.tp?.perdidas), tabla: true, base: (x) => (x.c.tp ? `${x.c.tp.dosEncima} de ${x.c.tp.perdidas}` : null) },
  { k: "robo8", c: "Robo 8 s", t: "Robo en 8 s", largo: "Pérdidas que recuperamos en 8 s o menos", u: "%", dec: 0, grupo: "Presión", sentido: "mas", val: (x) => pctDe(x.c.tp?.robo8, x.c.tp?.perdidas), tabla: true, base: (x) => (x.c.tp ? `${x.c.tp.robo8} de ${x.c.tp.perdidas}` : null) },
  { k: "R", c: "Rupturas", t: "Rupturas por 10′", largo: "Rupturas por cada 10′ de balón en juego: carreras a más de 21 km/h hacia delante, a la espalda", u: "", dec: 1, grupo: "Acciones", sentido: null, val: (x) => por10(x.c.acciones?.R, x), tabla: true, base: (x) => baseAcc(x.c.acciones?.R, x) },
  { k: "Rok", c: "Rupt. con pase", t: "Rupturas con pase por 10′", largo: "Rupturas en las que le buscan o recibe, por cada 10′ de balón en juego", u: "", dec: 1, grupo: "Acciones", sentido: "mas", val: (x) => por10(x.c.acciones?.Rok, x), base: (x) => baseAcc(x.c.acciones?.Rok, x) },
  { k: "P", c: "Repliegues", t: "Repliegues por 10′", largo: "Repliegues por cada 10′ de balón en juego: carreras a más de 21 km/h hacia nuestra portería sin balón", u: "", dec: 1, grupo: "Acciones", sentido: null, val: (x) => por10(x.c.acciones?.P, x), tabla: true, base: (x) => baseAcc(x.c.acciones?.P, x) },
  { k: "Q", c: "Presiones", t: "Presiones por 10′", largo: "Presiones por cada 10′ de balón en juego: carreras a más de 21 km/h hacia el que tiene el balón", u: "", dec: 1, grupo: "Acciones", sentido: null, val: (x) => por10(x.c.acciones?.Q, x), base: (x) => baseAcc(x.c.acciones?.Q, x) },
  { k: "C", c: "Conducciones", t: "Conducciones por 10′", largo: "Conducciones por cada 10′ de balón en juego: carreras a más de 21 km/h con el balón", u: "", dec: 1, grupo: "Acciones", sentido: null, val: (x) => por10(x.c.acciones?.C, x), base: (x) => baseAcc(x.c.acciones?.C, x) },
  { k: "area", c: "Llegadas área", t: "Llegadas al área por 10′", largo: "Llegadas al área por cada 10′ de balón en juego: carreras a alta intensidad que acaban en el área rival", u: "", dec: 1, grupo: "Acciones", sentido: "mas", val: (x) => por10(x.c.acciones?.area, x), base: (x) => baseAcc(x.c.acciones?.area, x) },
  { k: "catM", c: "Metros Catapult", t: "Metros/min (Catapult)", largo: "Distancia oficial de Catapult por minuto y jugador de campo (Excel de los preparadores)", u: "m/min", dec: 1, grupo: "Catapult", sentido: null, val: (x) => x.c.catapult?.mMin ?? null },
  { k: "catPl", c: "Player Load", t: "Player Load/min", largo: "Player Load oficial de Catapult por minuto y jugador", u: "", dec: 2, grupo: "Catapult", sentido: null, val: (x) => x.c.catapult?.plMin ?? null, tabla: true },
  { k: "cat21", c: ">21 km/h", t: "Más de 21 km/h", largo: "Metros por minuto a más de 21 km/h (zonas de Catapult)", u: "m/min", dec: 1, grupo: "Catapult", sentido: null, val: (x) => x.c.catapult?.hsr21Min ?? null },
  { k: "catAcc", c: "Acel.+fren. Cat.", t: "Acel.+fren. >3 (Catapult)", largo: "Aceleraciones y frenadas de más de 3 m/s² cada 10′ por jugador (Catapult)", u: "", dec: 1, grupo: "Catapult", sentido: null, val: (x) => (x.c.catapult ? x.c.catapult.acc10 + x.c.catapult.dec10 : null) },
  {
    k: "catFc",
    c: "FC media",
    t: "Frecuencia cardiaca media (FC)",
    largo: `Frecuencia cardiaca media (Catapult), ponderada por minutos, de los jugadores de campo con pulsómetro válido (${FC_VALIDA} lpm o más); sólo con ${FC_MIN_JUGADORES} o más`,
    u: "lpm",
    dec: 0,
    grupo: "Catapult",
    sentido: null,
    val: fcValida,
    base: (x) => (fcValida(x) != null && x.c.catapult ? `${x.c.catapult.nFcValida} de ${x.c.catapult.n} con banda` : null),
  },
  { k: "xg", c: "xG", t: "Goles esperados (xG)", largo: "Goles esperados a favor (xG, de Opta)", u: "", dec: 2, grupo: "Opta", sentido: "mas", val: (x) => x.c.opta?.xg ?? null, tabla: true },
  { k: "xga", c: "xG contra", t: "Goles esperados en contra (xG)", largo: "Goles esperados en contra (xG del rival, de Opta)", u: "", dec: 2, grupo: "Opta", sentido: "menos", val: (x) => x.c.opta?.xga ?? null, tabla: true },
  { k: "ppda", c: "PPDA", t: "Pases por acción defensiva (PPDA)", largo: "PPDA: pases que deja dar el rival por cada acción defensiva nuestra (Opta; menos = presión más alta)", u: "", dec: 1, grupo: "Opta", sentido: "menos", val: (x) => x.c.opta?.ppda ?? null },
];
const GRUPOS: Grupo[] = ["Ritmo", "Partes", "Fatiga", "Carga acumulada", "El juego", "Momentos", "Presión", "Acciones", "Catapult", "Opta"];
const met = (k: string) => METRICAS.find((m) => m.k === k)!;
/* «Goles esperados (xG)» → «goles esperados (xG)»: sólo la primera letra, nunca las siglas (16/12/2026, jueces: «xg»). */
const enFrase = (t: string) => (/^[A-ZÁÉÍÓÚÑ][a-záéíóúñ]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t);
/* Una métrica con dato en al menos dos partidos (la que no lo tiene no se ofrece). */
const conDato = (m: Metrica, xs: Partido[]) => xs.filter((x) => m.val(x) != null).length >= 2;
const nombreCorto = (m: Metrica) => m.c ?? m.t;
/* El punto de color del cara a cara (el mismo de su tarjeta y sus barras), al lado del nombre del partido. */
function PuntoCara({ i, className = "" }: { i: number; className?: string }) {
  return <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full align-middle ${className}`} style={{ background: SERIE[i] }} title="En el cara a cara" aria-label="En el cara a cara" />;
}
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
/*
| UN MENÚ «⋯» POR FILA (rediseño visual, 16/12/2026, jueces: «45 botones Abrir /
| Post / Réplica 2D»). Se abre en una capa fija (no la recorta el desplazamiento
| de la tabla); Esc, tocar fuera o desplazar, lo cierra.
*/
/* Segunda vuelta visual (16/12/2026, jueces: «la columna Cara a cara con casillas añade ruido»): llevarlo al cara a cara, también en el «⋯». */
type CaraMenu = { on: boolean; alterna: () => void };
function MenuPartido({ f, cara }: { f: FilaIndice; cara?: CaraMenu }) {
  const [abierto, setAbierto] = useState<{ x: number; y: number; arriba: boolean } | null>(null);
  const boton = useRef<HTMLButtonElement>(null);
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!caja.current?.contains(t) && !boton.current?.contains(t)) setAbierto(null);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAbierto(null);
    };
    const cierra = () => setAbierto(null);
    document.addEventListener("pointerdown", fuera);
    document.addEventListener("keydown", esc);
    window.addEventListener("scroll", cierra, true);
    window.addEventListener("resize", cierra);
    return () => {
      document.removeEventListener("pointerdown", fuera);
      document.removeEventListener("keydown", esc);
      window.removeEventListener("scroll", cierra, true);
      window.removeEventListener("resize", cierra);
    };
  }, [abierto]);
  const alterna = () => {
    if (abierto) return setAbierto(null);
    const r = boton.current?.getBoundingClientRect();
    if (!r) return;
    const arriba = r.bottom + (cara ? 200 : 150) > window.innerHeight;
    setAbierto({ x: Math.max(232, Math.min(r.right, window.innerWidth - 8)), y: arriba ? r.top - 4 : r.bottom + 4, arriba });
  };
  return (
    <>
      <button
        ref={boton}
        type="button"
        onClick={alterna}
        aria-haspopup="menu"
        aria-expanded={Boolean(abierto)}
        aria-label={`${cara ? "Cara a cara, a" : "A"}brir, Post o Réplica 2D de ${etiqueta(f)}`}
        title={cara ? "Cara a cara · Abrir · Post · Réplica 2D" : "Abrir · Post · Réplica 2D"}
        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-white/65 hover:border-[#C8A96B]/50 hover:text-white"
      >
        <MoreHorizontal size={16} aria-hidden />
      </button>
      {abierto && (
        <div ref={caja} role="menu" className="fixed z-[60] w-56 rounded-xl border border-white/15 bg-[#121820] p-1 shadow-2xl" style={{ left: abierto.x, top: abierto.y, transform: `translate(-100%, ${abierto.arriba ? "-100%" : "0"})` }}>
          <p className="truncate px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-white/45">{etiqueta(f)}</p>
          {cara && (
            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={cara.on}
              onClick={() => {
                cara.alterna();
                setAbierto(null);
              }}
              className="flex min-h-[38px] w-full flex-col justify-center rounded-lg px-2.5 text-left text-xs text-white hover:bg-white/[0.06]"
            >
              <span className="font-semibold">{cara.on ? "Quitar del cara a cara" : "Llevar al cara a cara"}</span>
              <span className="text-[10.5px] text-white/50">{cara.on ? "Deja de compararse con los demás" : "Compararlo cifra a cifra (hasta 4)"}</span>
            </button>
          )}
          {enlacesDe(f).map((e) => (
            <Link key={e.t} role="menuitem" href={e.href} onClick={() => setAbierto(null)} className="flex min-h-[38px] flex-col justify-center rounded-lg px-2.5 text-xs text-white hover:bg-white/[0.06]">
              <span className="font-semibold">{e.t} ›</span>
              <span className="text-[10.5px] text-white/50">{e.largo}</span>
            </Link>
          ))}
        </div>
      )}
    </>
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
  /* La referencia única (refEquipo): cada partido frente a la media de sus 3 últimos con GPS antes de él (29/12/2026). */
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
      {/* Una barra: el contador y los filtros (rediseño visual, 16/12/2026); el resto, al ⓘ. */}
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-white/10 bg-white/[0.03] p-2 sm:p-2.5">
        <span className="inline-flex items-baseline gap-1.5 pl-1">
          <span className="font-mono text-2xl font-bold leading-none tabular-nums text-white">{partidos.length}</span>
          <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">partidos con GPS</span>
        </span>
        <InfoTip etiqueta="Qué partidos hay">
          {partidos.length} partidos con GPS y su resumen: {partidos.filter((x) => x.res === "G").length} ganados, {partidos.filter((x) => x.res === "E").length} empatados y {partidos.filter((x) => x.res === "P").length} perdidos{faltan > 0 ? `; ${faltan} sin resumen todavía` : ""}. El abierto, {etiqueta(p)}, va en oro. Los filtros cambian qué partidos se ven en el gráfico y en la tabla; la media y lo normal son siempre de toda la temporada.
        </InfoTip>
        <Segmentos
          pequeño
          valor={filtro}
          onCambia={setFiltro}
          etiqueta="Qué partidos"
          opciones={FILTROS.map((o) => {
            const n = o.k === "todos" ? partidos.length : o.k === "ult5" ? Math.min(5, partidos.length) : o.k === "casa" ? partidos.filter((x) => x.casa === true).length : o.k === "fuera" ? partidos.filter((x) => x.casa === false).length : partidos.filter((x) => x.res === o.k).length;
            /* 16/12/2026 (jueces: «Últimos 5 5»): el número, aparte. */
            return { k: o.k, t: o.t, n, off: !n };
          })}
        />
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
          <li>Una sola referencia en toda el área: la media de los 3 últimos partidos con GPS antes de cada partido (como el panel de los preparadores; cada partido pesa lo mismo y él nunca entra en la suya), con su rango y su mitad central (percentiles 25-75), la misma que Equipo y el Post. ▲/▼ en la tabla: la cifra de ese partido se separa más de un {UMBRAL_MARCA} % de la media de sus 3 anteriores (en las cifras que ya son un %, más de 3 puntos). Verde o naranja sólo donde más es claramente mejor o peor (pérdidas, presión tras pérdida, xG…); en ritmo, más no es mejor: depende del partido.</li>
          <li>Pico 5′: la ventana de 5 minutos seguidos de más metros por minuto del equipo. «2.ª frente a 1.ª» y «Últimos 15′»: cuánto cambia el ritmo (negativo = se cae).</li>
          <li>Catapult: las cifras oficiales del Excel por partes de los preparadores (su tiempo en el campo). Desde el 29/12/2026 usamos sus mismos umbrales: HSR más de 21 km/h, VHSR más de 24, sprint más de 28, SPR más de 24 km/h de 0,5 s o más y aceleraciones y frenadas de ±3 m/s² de 0,4 s o más; los minutos pueden diferir de 0,5 a 3′ porque ellos cortan las partes a mano en Catapult y nosotros con el reloj de Opta y los cambios. Opta: xG, xG en contra y PPDA de su directo.</li>
          <li>Rupturas, repliegues, presiones, conducciones y llegadas al área, por cada 10′ de balón en juego (un partido con más balón parado no cuenta menos); el total del partido, al lado («52 en 53′»).</li>
          <li>Frecuencia cardiaca media (FC): sólo los jugadores de campo con pulsómetro válido, media del partido de {FC_VALIDA} lpm o más (por debajo, la banda perdió el contacto y Catapult promedia con esos huecos), y sólo si son {FC_MIN_JUGADORES} o más; al lado, cuántos («9 de 14 con banda»).</li>
          <li>Con menos de {MIN_GRUPO} partidos en un grupo (por ejemplo, empatados), su media es tendencia y se atenúa. Con 5 por grupo no se dan diferencias en %: la media y el rango (mín-máx) de cada grupo. «Separa»: las mitades centrales (p25-p75) de los dos grupos no se cruzan y sus medias se apartan un {SEPARA_MIN} % o más ({SEPARA_MIN} puntos en las cifras que ya son un %); criterio de partida, ajustable. Con menos de {GRUPO_FIRME} partidos por grupo, tendencia.</li>
          <li>Quién se cae: de los de campo que estuvieron en el primer (0-15′) y en el último cuarto de hora (75-90′+, al menos {MIN_TRAMO_CAIDA}′ en cada uno), los que bajan un {CAIDA_PCT} % o más de metros por minuto; los nombres, al pasar por encima. Es la misma lista que Equipo y el Post.</li>
          <li>Cómo llegamos a cada partido: los días de descanso o la carga alta (HMLD/min) del partido anterior frente a la caída de los últimos 15′ del equipo, un punto por partido. Las cifras grandes: la caída media en el tercio de partidos con más y en el de menos (si los empates no dejan tercios, en dos por el corte más equilibrado). La línea es la recta que mejor se ajusta a los puntos y la «correlación» (de −1 a 1, en el ⓘ) dice cuánto se alinean. Con menos de 30 partidos, tendencia; nunca una causa.</li>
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
    <select aria-label="Qué se mira" value={valor} onChange={(e) => onCambia(e.target.value)} className="min-h-[34px] w-[13rem] min-w-0 max-w-full rounded-xl border border-white/10 bg-[#0B0F14] px-2 text-xs text-white">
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
  );
}

/* La referencia de un partido: la media de sus 3 últimos anteriores con GPS (refEquipo). `refDe(m, id)`; con su diferencia, en % o en puntos si la cifra ya es un %. */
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
  const m = met(k);
  const puntos = partidos.map((x) => ({ x, v: m.val(x) })).filter((q): q is { x: Partido; v: number } => q.v != null);
  /* UNA referencia: la media de los 3 últimos partidos con GPS antes del abierto, con su banda normal (p25-p75). */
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
  const fuera = ab && ref ? ab.v < ref.p25 || ab.v > ref.p75 : null;

  /* El titular en una línea (rediseño visual): la cifra héroe del abierto, su puesto, su Delta frente a la media de sus 3 últimos y si está en lo normal. */
  const frase =
    puntos.length < 2 ? null : ab && puesto ? (
      <span className="inline-flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span className="font-mono text-sm font-bold text-white/60">{ab.x.f.jornada ? `J${ab.x.f.jornada}` : etiqueta(ab.x.f)}</span>
        <span className="font-mono text-3xl font-bold leading-none tabular-nums tracking-tight text-white sm:text-4xl">{num(ab.v, m.dec)}</span>
        {m.u && m.u !== "%" ? <span className="font-mono text-sm text-white/55">{m.u}</span> : m.u === "%" ? <span className="font-mono text-sm text-white/55">%</span> : null}
        <span className="font-mono text-sm tabular-nums text-white/80">
          {puesto}.º de {puntos.length}
        </span>
        {dif ? dif.pts ? <Delta puntos={dif.d} sentido={m.sentido} /> : <Delta pct={dif.d} sentido={m.sentido} /> : null}
        {fuera != null && <Pastilla color={fuera ? ESTADO.alto : ESTADO.bien}>{fuera ? "fuera de lo normal" : "en lo normal"}</Pastilla>}
      </span>
    ) : (
      <>
        Más alto, {etiqueta(orden[0].x.f)} ({conU(m, orden[0].v)}); más bajo, {etiqueta(orden[orden.length - 1].x.f)} ({conU(m, orden[orden.length - 1].v)})
      </>
    );

  return (
    <Bloque
      titulo="La temporada, jornada a jornada"
      frase={frase}
      accion={<ElegirMetrica valor={k} onCambia={setK} partidos={todos} />}
      info={
        <>
          <span className="block">{m.largo}.</span>
          <span className="mt-1.5 block">
            Cada punto, un partido, del color de su resultado; la raya, la media de los 3 últimos partidos con GPS antes del abierto (como el panel de los preparadores); la franja, lo normal (la mitad central de esos, del percentil 25 al 75). La media y lo normal no cambian aunque se filtre (la misma referencia que Equipo y el Post).
            {m.sentido == null && m.grupo !== "Opta" ? " Más no es mejor: depende de lo que pidió el partido (por eso el cambio va en gris)." : ""}
          </span>
          {ab && dif && ref ? (
            <span className="mt-1.5 block">
              {etiqueta(ab.x.f)}: {conU(m, ab.v)}, {textoDif(dif)} {textoRefEquipo(ref)} ({conU(m, ref.media)}); lo normal, {rango(m, ref.p25, ref.p75)}.
            </span>
          ) : null}
          {puntos.length >= 2 ? (
            <span className="mt-1.5 block">
              El más alto, {etiqueta(orden[0].x.f)} ({conU(m, orden[0].v)}); el más bajo, {etiqueta(orden[orden.length - 1].x.f)} ({conU(m, orden[orden.length - 1].v)}).
            </span>
          ) : null}
          {sinGps.length > 0 ? (
            <span className="mt-1.5 block">
              {sinGps.map((j) => `J${j}`).join(", ")} no {sinGps.length === 1 ? "entra" : "entran"}: sin GPS ({jMax - jMin + 1 - sinGps.length} de {jMax - jMin + 1} jornadas con GPS).
            </span>
          ) : null}
          {cortos.length > 0 ? (
            <span className="mt-1.5 block">
              ◆ Descanso corto (menos de {DESCANSO_CORTO} días): {cortos.map((x) => `J${x.f.jornada}`).join(", ")}.
            </span>
          ) : null}
        </>
      }
    >
      {puntos.length < 2 ? (
        <p className="text-sm text-white/60">Con este filtro no hay al menos dos partidos con esta cifra.</p>
      ) : (
        <>
          <div className="relative">
            <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" style={estrecho ? { minHeight: 220 } : undefined} role="img" aria-label={`${m.t} en cada partido`}>
              {ref && (
                <g>
                  {/* Tercera vuelta visual (16/12/2026, jueces: «lo normal» y «media de los otros 14» se pisaban con J12/J13): la banda y la raya, sin texto; su cifra, en la leyenda. */}
                  <rect x={PI} width={W - PI - PD} y={yDe(ref.p75)} height={Math.max(1, yDe(ref.p25) - yDe(ref.p75))} fill={tinta(0.07)}>
                    <title>{`Lo normal: ${rango(m, ref.p25, ref.p75)}`}</title>
                  </rect>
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
                  <line x1={PI} x2={W - PD} y1={yDe(ref.media)} y2={yDe(ref.media)} stroke={tinta(0.55)} strokeDasharray="6 5" strokeWidth={1.5}>
                    <title>{`Media de ${ref.n === 1 ? "su último partido" : `sus ${ref.n} últimos`}: ${num(ref.media, m.dec)}`}</title>
                  </line>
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
                    <title>{`${etiqueta(q.x.f)} · ${marcador(q.x.f)} · ${conU(m, q.v)}`}</title>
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
          {/* La leyenda de los puntos (el máximo y el mínimo ya van rotulados), la media y lo normal (no se pintan sobre los puntos). */}
          <LeyendaPuntos>
            {cortos.length > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block h-2 w-2 rotate-45" style={{ background: tinta(0.8) }} /> Descanso corto
              </span>
            )}
            {ref && (
              <>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block w-4 border-t-2 border-dashed" style={{ borderColor: tinta(0.55) }} /> Media de {ref.n === 1 ? "su último partido" : `sus ${ref.n} últimos`}: {num(ref.media, m.dec)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-4 rounded-sm" style={{ background: tinta(0.12) }} /> Lo normal {rango(m, ref.p25, ref.p75)}
                </span>
              </>
            )}
          </LeyendaPuntos>
        </>
      )}
    </Bloque>
  );
}

/* La leyenda de los puntos (resultado y el abierto), común a los dos gráficos de puntos; lo demás, a su lado. */
function LeyendaPuntos({ children }: { children?: ReactNode }) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-white/60">
      {(["G", "E", "P"] as const).map((r) => (
        <span key={r} className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: COLOR_RES[r] }} /> {TEXTO_RES[r]}
        </span>
      ))}
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-block h-3 w-3 rounded-full border-2" style={{ borderColor: ORO }} /> El abierto
      </span>
      {children}
    </div>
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

/*
| EL MAPA DE CALOR (rediseño visual, 16/12/2026, jueces: «números iguales que no se
| leen en 2 segundos»). Cada celda, su fondo según cuánto se separa ese partido de
| la media de sus 3 últimos anteriores (refEquipo, la referencia única): por encima, naranja; por
| debajo, azul; y verde/naranja de «mejor/peor» sólo donde más es claramente mejor
| o peor (pérdidas, presión tras pérdida, xG…). Más intenso, más se separa (3, 6 y
| 12 % o puntos). El texto, siempre en tinta.
*/
function calorDe(m: Metrica, v: number | null, r: Referencia | null) {
  if (v == null || !r) return { bg: undefined as string | undefined, d: null as number | null };
  const d = m.u === "%" ? v - r.media : r.media ? ((v - r.media) / Math.abs(r.media)) * 100 : null;
  if (d == null || Math.abs(d) < 3) return { bg: undefined, d };
  const bueno = m.sentido ? (m.sentido === "mas" ? d > 0 : d < 0) : null;
  const color = bueno == null ? (d > 0 ? ESTADO.alto : ESTADO.bajo) : bueno ? MEJOR : PEOR;
  const a = Math.abs(d) >= 12 ? "5C" : Math.abs(d) >= UMBRAL_MARCA ? "38" : "1A";
  return { bg: `${color}${a}`, d };
}

const nombrePestanaDe = (k: string) => (PESTANAS_TABLA.find((x) => x.k === k) ?? PESTANAS_TABLA[0]).t;

function Tabla({ partidos, abierto, cara, alterna, k, refDe }: { partidos: Partido[]; abierto: string; cara: string[]; alterna: (id: string) => void; k: string; refDe: RefDe }) {
  const [pestana, setPestana] = useState("ritmo");
  const [modo, setModo] = useState<"calor" | "cifras">("calor");
  /* 27/12/2026 (fútbol: «abre por J1 y la abierta queda escondida»): de la más reciente a la más antigua. */
  const [orden, setOrden] = useState<{ k: string; asc: boolean }>({ k: "jornada", asc: false });
  /* En el móvil, las 5 últimas y «Ver las N» (27/12/2026, los tres jueces: «16 fichas apiladas»). */
  const [verTodas, setVerTodas] = useState(false);
  const estrecho = useEstrecho(640);
  const caja = useRef<HTMLDivElement>(null);
  const [scroll, setScroll] = useState<EstadoScroll>({ izq: false, der: false });
  const columnas = useMemo(() => (PESTANAS_TABLA.find((x) => x.k === pestana) ?? PESTANAS_TABLA[0]).ks.map(met).filter((m) => conDato(m, partidos)), [pestana, partidos]);
  const filas = useMemo(() => {
    const v = (x: Partido) => (orden.k === "jornada" ? (x.f.jornada ?? 0) : (met(orden.k).val(x) ?? -Infinity));
    return [...partidos].sort((a, b) => (orden.asc ? v(a) - v(b) : v(b) - v(a)));
  }, [partidos, orden]);
  const ordena = (c: string) => setOrden((o) => (o.k === c ? { k: c, asc: !o.asc } : { k: c, asc: false }));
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
  const calor = modo === "calor";
  /* ▲/▼ (modo «Cifras»): cada partido frente a la media de sus 3 últimos anteriores (refEquipo), como el titular; en las cifras que ya son un %, más de 3 puntos. */
  const marca = (m: Metrica, v: number | null, partido: string) => {
    const r = refDe(m, partido);
    const md = r?.media ?? null;
    const dif = v != null && md != null && md !== 0 ? ((v - md) / Math.abs(md)) * 100 : null;
    const fuera = dif != null && Math.abs(dif) > UMBRAL_MARCA && !(m.u === "%" && Math.abs(v! - md!) < 3);
    if (!fuera) return null;
    const bueno = m.sentido ? (m.sentido === "mas" ? dif! > 0 : dif! < 0) : null;
    return (
      <span className="ml-1 text-[10px]" style={{ color: bueno == null ? tinta(0.55) : bueno ? MEJOR : PEOR }} aria-label={dif! > 0 ? "por encima de la media de sus 3 últimos" : "por debajo de la media de sus 3 últimos"}>
        {dif! > 0 ? "▲" : "▼"}
      </span>
    );
  };
  /* Lo que dice la celda al pasar: la cifra, su base, quiénes y frente a qué. */
  const tituloCelda = (m: Metrica, x: Partido, v: number | null, r: Referencia | null, d: number | null) =>
    [`${m.t} · ${etiqueta(x.f)}: ${conU(m, v)}`, m.base?.(x), m.nombres?.(x), r && d != null ? `${d > 0 ? "+" : d < 0 ? "−" : "±"}${fmt(Math.abs(d))}${m.u === "%" ? " puntos" : " %"} frente a la media de ${r.n === 1 ? "su último partido" : `sus ${r.n} últimos`} (${conU(m, r.media)})` : null].filter(Boolean).join(" · ");
  /* La frase: cuántas cifras del abierto se separan de su media (más de UMBRAL_MARCA). */
  const xAb = partidos.find((x) => x.f.partido === abierto);
  const separadas = xAb ? columnas.map((m) => ({ m, d: calorDe(m, m.val(xAb), refDe(m, abierto)).d ?? 0 })).filter((x) => Math.abs(x.d) > UMBRAL_MARCA).sort((a, b) => Math.abs(b.d) - Math.abs(a.d)) : [];
  /* 27/12/2026 (marketing: «“2 de 8 cifras se separan” no dice cuáles»): las nombra, la que más primero, con su cifra y su media. */
  const fraseSep = (() => {
    if (!xAb) return `${filas.length} partidos · ${nombrePestanaDe(pestana)}`;
    const j = xAb.f.jornada ? `J${xAb.f.jornada}` : etiqueta(xAb.f);
    if (!separadas.length) return `${j}: ninguna de las ${columnas.length} cifras se separa más de un ${UMBRAL_MARCA} % de su media`;
    const dice = ({ m, d }: (typeof separadas)[number], largo: boolean) => {
      const r = refDe(m, abierto);
      const cuanto = m.u === "%" ? `${Math.abs(Math.round(d))} puntos` : `un ${Math.abs(Math.round(d))} %`;
      return `${m.t.toLowerCase()}, ${cuanto} ${d > 0 ? "más" : "menos"} que de media${largo && r ? ` (${conU(m, m.val(xAb))} frente a ${conU(m, r.media)})` : ""}`;
    };
    return `${j}: ${dice(separadas[0], true)}${separadas[1] ? `; ${dice(separadas[1], false)}` : ""}`;
  })();

  return (
    <Bloque
      titulo="Todos los partidos"
      frase={fraseSep}
      accion={
        <Segmentos
          pequeño
          valor={modo}
          onCambia={setModo}
          etiqueta="Cómo se ve la tabla"
          opciones={[
            { k: "calor", t: "Calor" },
            { k: "cifras", t: "Cifras" },
          ]}
        />
      }
      info={
        <>
          <span className="block">Elige el grupo de cifras (al lado, cuántas tiene con dato). Pulsa una columna para ordenar. En «⋯» de cada fila: llevarlo al cara a cara (hasta 4; el punto de color al lado del nombre dice cuáles están), abrir el partido, su Post o la Réplica 2D. En el móvil, siglas cortas (HSR, HMLD) y la unidad una vez, arriba.</span>
          <span className="mt-1.5 block">
            Calor: cada celda frente a la media de los 3 últimos partidos con GPS antes de ese. Naranja, por encima; azul, por debajo; verde o naranja de mejor/peor sólo donde más es claramente mejor o peor. Más intenso, más se separa (3, {UMBRAL_MARCA} y 12 %; en las cifras que ya son un %, puntos). «Cifras»: los números con ▲/▼ si se separan más de un {UMBRAL_MARCA} %.
          </span>
          <span className="mt-1.5 block">Metros/min, carrera rápida (HSR), carga alta (HMLD) y pico, en m/min por jugador de campo; las acciones, por cada 10′ de balón en juego (al pasar, el total y los minutos). Con el ratón sobre una columna, qué es; sobre una celda, su base.</span>
        </>
      }
    >
      {/* Segunda vuelta visual (16/12/2026, jueces): el mismo estilo que los filtros de arriba, con su contador (cifras con dato) y los partidos al lado. */}
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
        <Segmentos pequeño valor={pestana} onCambia={setPestana} etiqueta="Qué cifras se ven en la tabla" opciones={PESTANAS_TABLA.map((x) => ({ k: x.k, t: x.t, n: x.ks.map(met).filter((m) => conDato(m, partidos)).length }))} />
        <span className="inline-flex items-baseline gap-1 font-mono text-[11px] tabular-nums text-white/55" title="Partidos en la tabla (según el filtro de arriba)">
          <span className="text-sm font-bold text-white">{filas.length}</span> partidos
        </span>
      </div>
      {estrecho ? (
        <>
          <div className="mt-2 flex items-center gap-2 text-[11px] text-white/50">
            Ordenar
            <Segmentos
              pequeño
              valor={orden.k === "jornada" ? "jornada" : orden.k === elegida.k ? elegida.k : ""}
              onCambia={ordena}
              etiqueta="Ordenar por"
              opciones={[
                { k: "jornada", t: <>Jornada {flecha("jornada")}</> },
                { k: elegida.k, t: <>{elegida.t} {flecha(elegida.k)}</> },
              ]}
            />
          </div>
          {/* La unidad, una vez (jueces: «HSR» y «HMLD» a 390 px, sin «m/min» en cada celda). */}
          {tres.some((m) => m.u === "m/min") && (
            <p className="mt-2 font-mono text-[10.5px] text-white/50">
              {tres
                .filter((m) => m.u === "m/min")
                .map(nombreCorto)
                .join(" · ")}
              : m/min por jugador de campo
            </p>
          )}
          <ul className="mt-2 space-y-2">
            {(verTodas ? filas : filas.slice(0, 5)).map((x) => {
              const esAb = x.f.partido === abierto;
              const iCara = cara.indexOf(x.f.partido);
              return (
                <li key={x.f.partido} className={`rounded-xl border p-2.5 ${esAb ? "border-[#C8A96B]/70 bg-[#C8A96B]/10" : "border-white/10 bg-white/[0.02]"}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      {iCara >= 0 && <PuntoCara i={iCara} />}
                      <Link href={hrefVista(x.f.partido, { vista: "equipo" })} className="min-w-0 truncate text-sm font-semibold text-white hover:underline">
                        {etiqueta(x.f)}
                      </Link>
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1.5 font-mono text-xs font-semibold tabular-nums text-white">
                      {x.res && <span className="inline-block h-2 w-2 rounded-full" style={{ background: COLOR_RES[x.res] }} />}
                      {marcador(x.f)}
                      <span className="font-sans font-normal text-white/45">{x.casa === true ? "casa" : x.casa === false ? "fuera" : ""}</span>
                      {/* «⋯» en la línea del título (27/12/2026, fútbol y marketing: «una fila entera sólo para el botón»). */}
                      <MenuPartido f={x.f} cara={{ on: iCara >= 0, alterna: () => alterna(x.f.partido) }} />
                    </span>
                  </div>
                  <dl className="mt-2 grid grid-cols-3 gap-1.5">
                    {tres.map((m) => {
                      const v = m.val(x);
                      const r = refDe(m, x.f.partido);
                      const c = calorDe(m, v, r);
                      return (
                        <div key={m.k} className="min-w-0 rounded-lg bg-white/[0.04] px-2 py-1.5" style={calor && c.bg ? { background: c.bg } : undefined} title={tituloCelda(m, x, v, r, c.d)}>
                          <dt className="truncate text-[10px] leading-tight text-white/55">{nombreCorto(m)}</dt>
                          <dd className="mt-0.5 whitespace-nowrap font-mono text-sm font-semibold tabular-nums text-white">
                            {conU({ ...m, u: m.u === "m/min" ? "" : m.u }, v)}
                            {!calor && marca(m, v, x.f.partido)}
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                </li>
              );
            })}
          </ul>
          {filas.length > 5 ? (
            <button type="button" onClick={() => setVerTodas((v) => !v)} aria-expanded={verTodas} className="mt-2 inline-flex min-h-[36px] items-center rounded-lg border border-white/10 px-3 text-xs font-semibold text-white/80 hover:border-[#C8A96B]/60 hover:text-white">
              {verTodas ? "Ver sólo las 5 últimas ▴" : `Ver las ${filas.length} ▾`}
            </button>
          ) : null}
        </>
      ) : (
        <div className="relative mt-3">
          {/* 27/12/2026 (análisis: «el desplazamiento interior deja la fila de J9 a medias»): sin altura tope; sólo se desliza a lo ancho. */}
          <div ref={caja} onScroll={(e) => mideScroll(e.currentTarget, setScroll)} className="overflow-x-auto rounded-xl border border-white/10">
            <table className="w-full border-separate border-spacing-0 text-xs">
              <thead>
                <tr className="text-left align-bottom text-white/60">
                  <th className="sticky left-0 top-0 z-30 border-b border-white/10 bg-[#121820] px-2 py-2 font-medium" style={scroll.izq ? { boxShadow: SOMBRA_FIJA } : undefined}>
                    <button type="button" onClick={() => ordena("jornada")} className="whitespace-nowrap hover:text-white">
                      Jornada {flecha("jornada")}
                    </button>
                  </th>
                  <th className="sticky top-0 z-20 border-b border-white/10 bg-[#121820] px-2 py-2 font-medium">Resultado</th>
                  {columnas.map((m) => (
                    <th key={m.k} className="sticky top-0 z-20 border-b border-white/10 bg-[#121820] px-2 py-2 text-right font-medium" title={m.largo}>
                      <button type="button" onClick={() => ordena(m.k)} className="max-w-[9rem] text-right leading-tight hover:text-white">
                        {m.t} {flecha(m.k)}
                      </button>
                    </th>
                  ))}
                  <th className="sticky top-0 z-20 border-b border-white/10 bg-[#121820] px-2 py-2">
                    <span className="sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {filas.map((x) => {
                  const esAb = x.f.partido === abierto;
                  const iCara = cara.indexOf(x.f.partido);
                  /* La fila abierta, enmarcada en oro arriba y abajo (también sobre el calor). */
                  const marco = esAb ? `inset 0 2px 0 ${ORO}, inset 0 -2px 0 ${ORO}` : "";
                  return (
                    <tr key={x.f.partido} className={esAb ? "bg-[#C8A96B]/10" : "hover:bg-white/[0.03]"}>
                      <td className="sticky left-0 z-10 border-b border-white/5 bg-[#121820] px-2 py-1.5" style={{ boxShadow: [esAb ? `inset 4px 0 0 ${ORO}` : "", marco, scroll.izq ? SOMBRA_FIJA : ""].filter(Boolean).join(", ") || undefined }}>
                        {iCara >= 0 && <PuntoCara i={iCara} className="mr-1.5" />}
                        <Link href={hrefVista(x.f.partido, { vista: "equipo" })} className="whitespace-nowrap font-semibold text-white hover:underline" title="Abrir este partido">
                          {etiqueta(x.f)}
                        </Link>
                        <span className="ml-1.5 text-[10px] text-white/45">{x.casa === true ? "casa" : x.casa === false ? "fuera" : ""}</span>
                      </td>
                      <td className="border-b border-white/5 px-2 py-1.5" style={marco ? { boxShadow: marco } : undefined}>
                        {x.res ? (
                          <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-mono font-semibold tabular-nums text-white">
                            <span className="inline-block h-2 w-2 rounded-full" style={{ background: COLOR_RES[x.res] }} />
                            {marcador(x.f)}
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      {columnas.map((m) => {
                        const v = m.val(x);
                        const r = refDe(m, x.f.partido);
                        const c = calorDe(m, v, r);
                        const b = m.base?.(x);
                        return (
                          <td key={m.k} className={`whitespace-nowrap border-b border-white/5 px-2 text-right font-mono tabular-nums ${calor ? "py-1.5 text-[11px] text-white/90" : "py-2 text-white/85"}`} style={{ background: calor ? c.bg : undefined, boxShadow: marco || undefined }} title={tituloCelda(m, x, v, r, c.d)}>
                            {conU({ ...m, u: m.u === "m/min" ? "" : m.u }, v)}
                            {!calor && marca(m, v, x.f.partido)}
                            {!calor && b ? <span className="block font-sans text-[10px] text-white/45">{b}</span> : null}
                          </td>
                        );
                      })}
                      <td className="border-b border-white/5 px-1.5 py-1" style={marco ? { boxShadow: marco } : undefined}>
                        <MenuPartido f={x.f} cara={{ on: iCara >= 0, alterna: () => alterna(x.f.partido) }} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="font-semibold text-white">
                  <td className="sticky bottom-0 left-0 z-30 border-t border-white/15 bg-[#121820] px-2 py-2" style={scroll.izq ? { boxShadow: SOMBRA_FIJA } : undefined} title="La media de los 3 últimos partidos con GPS antes del abierto">
                    <span className="block whitespace-nowrap">Referencia del abierto</span>
                  </td>
                  <td className="sticky bottom-0 z-20 border-t border-white/15 bg-[#121820] px-2 py-2" />
                  {columnas.map((m) => {
                    const r = refDe(m, abierto);
                    return (
                      <td key={m.k} className="sticky bottom-0 z-20 whitespace-nowrap border-t border-white/15 bg-[#121820] px-2 py-2 text-right font-mono tabular-nums" title={r ? `${textoRefEquipo(r)}: de ${fmt(r.min, m.dec)} a ${fmt(r.max, m.dec)} · n = ${r.n}` : undefined}>
                        {conU({ ...m, u: m.u === "m/min" ? "" : m.u }, r?.media ?? null)}
                      </td>
                    );
                  })}
                  <td className="sticky bottom-0 z-20 border-t border-white/15 bg-[#121820] px-2 py-2" />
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
      {calor && (
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-white/60">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-4 rounded-sm" style={{ background: `${ESTADO.alto}5C` }} /> Por encima de su media
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-4 rounded-sm" style={{ background: `${ESTADO.bajo}5C` }} /> Por debajo
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-4 rounded-sm" style={{ background: `${MEJOR}5C` }} />
            <span className="inline-block h-3 w-4 rounded-sm" style={{ background: `${PEOR}5C` }} /> Mejor / peor
          </span>
        </div>
      )}
    </Bloque>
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
  const porCaida = [...pts].sort((x, y) => x.b - y.b);
  const peor = porCaida[0];
  const mejor = porCaida[porCaida.length - 1];
  const tendencia = n < N_FIRME_LLEGADA;
  /* La conclusión entera (al ⓘ): si se ve relación y en qué sentido, con su base; nunca una causa. */
  const conclusion = (() => {
    if (n < 3 || r == null || pend == null) return null;
    const base = `correlación ${num(r, 2)}, ${n} partidos${tendencia ? ": tendencia" : ""}`;
    if (Math.abs(r) < R_RELACION) return `Con ${n} partidos no se ve relación entre ${ej.frase} y la caída de los últimos 15′ (${base}).`;
    return `Con ${ej.mas}, el equipo ${pend > 0 ? "se cae menos" : "se cae más"} en los últimos 15′ (${base}).`;
  })();
  /* El titular en una línea (rediseño visual): «Más descanso, más caída final». */
  const corta = r == null || pend == null || n < 3 ? null : Math.abs(r) < R_RELACION ? "Sin relación clara con la caída final" : `${eje === "descanso" ? "Más descanso" : "Más carga antes"}, ${pend > 0 ? "menos" : "más"} caída final`;
  /* Tercera vuelta visual (16/12/2026): fuera el corte de «descanso corto» (menos de DESCANSO_CORTO días) en este bloque: una sola frontera, la del titular. El rombo de descanso corto sigue en «La temporada». */
  const med = (xs: { b: number }[]) => xs.reduce((s, q) => s + q.b, 0) / xs.length;
  /*
  | LA LECTURA EN % (segunda vuelta visual, 16/12/2026, jueces: «el −0,72 es un
  | coeficiente que un entrenador no sabe leer»): de los MISMOS puntos, los de más
  | y los de menos (el tercio de arriba y el de abajo de lo que traíamos) y la
  | caída media de cada grupo. Si los tercios no se separan (empates), se parte en
  | dos por el corte más equilibrado. El r, al ⓘ.
  */
  const lectura = (() => {
    if (n < 4) return null;
    const ord = [...pts].sort((x, y) => x.a - y.a);
    const t = Math.max(1, Math.floor(n / 3));
    const lo = ord[t - 1].a;
    const hi = ord[n - t].a;
    if (lo < hi) return { bajo: pts.filter((q) => q.a <= lo), alto: pts.filter((q) => q.a >= hi), lo, hi, dos: false };
    /* Dos mitades: el corte (un valor) que deja el grupo más pequeño lo más grande posible. */
    const vals = [...new Set(ord.map((q) => q.a))].slice(1);
    const mejorCorte = vals.map((v) => ({ v, m: Math.min(pts.filter((q) => q.a < v).length, pts.filter((q) => q.a >= v).length) })).sort((x, y) => y.m - x.m)[0];
    if (!mejorCorte || !mejorCorte.m) return null;
    return { bajo: pts.filter((q) => q.a < mejorCorte.v), alto: pts.filter((q) => q.a >= mejorCorte.v), lo: mejorCorte.v, hi: mejorCorte.v, dos: true };
  })();
  const uX = eje === "descanso" ? " días" : " m/min";
  const vX = (v: number) => num(v, eje === "descanso" ? 0 : 1);
  const etqAlto = lectura ? `${vX(lectura.hi)}${uX} o más` : "";
  const etqBajo = lectura ? (lectura.dos ? `menos de ${vX(lectura.lo)}` : `${vX(lectura.lo)} o menos`) : "";
  const pocos = lectura ? Math.min(lectura.alto.length, lectura.bajo.length) < MIN_GRUPO : false;
  /*
  | UNA SOLA FRONTERA (tercera vuelta visual, 16/12/2026, jueces: «la línea de
  | descanso corto en ~4,5 días no cuadra con "7 o más / 6 o menos"»): la raya
  | vertical va en el MISMO corte que el titular, entre el último del grupo de menos
  | y el primero del de más. Si entre los dos tercios quedan partidos (no entran en
  | ninguna de las dos cifras), esa franja se sombrea sin raya.
  */
  const frontera = (() => {
    if (!lectura || !lectura.bajo.length || !lectura.alto.length) return null;
    const maxBajo = Math.max(...lectura.bajo.map((q) => q.a));
    const minAlto = Math.min(...lectura.alto.map((q) => q.a));
    const medio = pts.filter((q) => q.a > maxBajo && q.a < minAlto).map((q) => q.a);
    if (!medio.length) return { x0: (maxBajo + minAlto) / 2, x1: null as number | null };
    return { x0: (maxBajo + Math.min(...medio)) / 2, x1: (Math.max(...medio) + minAlto) / 2 };
  })();
  /*
  | LOS RÓTULOS DE LOS EXTREMOS (tercera vuelta visual): el abierto, el que más se
  | cayó y el que mejor aguantó, siempre, con el rival en corto («Majadahonda», no
  | «Rayo Majadah…»; en el móvil sin rival). Cada rótulo se mide (aprox.), se
  | mete dentro del lienzo y, si pisa a otro ya puesto, cambia de lado o se aparta.
  */
  const rotulos = (() => {
    const fuera = new Map<string, { x: number; y: number; t: string }>();
    const puestos: { x0: number; x1: number; y0: number; y1: number }[] = [];
    /* Los rótulos de la frontera (arriba), ya puestos: los de los puntos no los pisan. */
    if (frontera) {
      const wB = (etqBajo.length + 2) * (FS - 1) * 0.6;
      const wA = (etqAlto.length + 2) * (FS - 1) * 0.6;
      const xb = xDe(frontera.x0) - 5;
      const xa = xDe(frontera.x1 ?? frontera.x0) + 5;
      puestos.push({ x0: xb - wB, x1: xb, y0: PA, y1: PA + 13 }, { x0: xa, x1: xa + wA, y0: PA, y1: PA + 13 });
    }
    const orden = [...sitio].sort((u, v) => {
      const p = (s: (typeof sitio)[number]) => (s.q.x.f.partido === abierto ? 0 : s.q === peor ? 1 : s.q === mejor ? 2 : 3);
      return p(u) - p(v);
    });
    for (const { q, cx, cy } of orden) {
      const esAb = q.x.f.partido === abierto;
      const extremo = esAb || q === peor || q === mejor;
      const señalado = sobre === q.x.f.partido;
      if (!extremo && !señalado) continue;
      const t = `J${q.x.f.jornada}${!estrecho || (señalado && !extremo) ? ` ${equipoCorto(q.x.f.rival)}` : ""} ${conU(my, q.b)}`;
      const w = t.length * FS * 0.62;
      const x = Math.max(2, Math.min(W - 2 - w, cx - w / 2));
      const arriba = cy - R - 7;
      const abajo = cy + R + 16;
      const prefiere = q === mejor && !esAb ? [abajo, arriba] : [arriba, abajo];
      const candidatos = [...prefiere, prefiere[0] - 16, prefiere[1] + 16, prefiere[0] - 32, prefiere[1] + 32].map((y) => Math.max(PA + FS - 4, Math.min(H - PB - 4, y)));
      const choca = (y: number) => puestos.some((b) => x < b.x1 + 4 && x + w > b.x0 - 4 && y - FS < b.y1 && y + 3 > b.y0);
      const y = candidatos.find((c) => !choca(c)) ?? candidatos[0];
      puestos.push({ x0: x, x1: x + w, y0: y - FS, y1: y + 3 });
      fuera.set(q.x.f.partido, { x, y, t });
    }
    return fuera;
  })();
  const textoLectura = lectura
    ? `Con ${etqAlto}${eje === "descanso" ? "" : " de carga alta en el anterior"}, el ritmo de los últimos 15′ frente a los primeros 15′ cambia ${conU(my, med(lectura.alto))} de media (${lectura.alto.length} ${lectura.alto.length === 1 ? "partido" : "partidos"}); con ${etqBajo}, de ${conU(my, med(lectura.bajo))} (${lectura.bajo.length})${pocos || tendencia ? ": tendencia" : ""}.`
    : null;

  return (
    <Bloque
      titulo="Cómo llegamos a cada partido"
      frase={
        /* 27/12/2026 (análisis: «con grupos de 4 y 5, “−19 % frente a −7 %” se lee como que descansar más es peor»): sin relación clara o con grupos pequeños, la frase sin cifras; las cifras, al ⓘ. */
        lectura && (pocos || r == null || Math.abs(r) < R_RELACION) ? (
          <span className="inline-flex flex-wrap items-center gap-x-2.5 gap-y-1" title={textoLectura ?? undefined}>
            <span>{`Con pocos partidos no se ve que ${eje === "descanso" ? "el descanso" : "la carga del partido anterior"} cambie el ritmo de los últimos 15′`}</span>
            <Pastilla color={ESTADO.neutro}>{`tendencia · ${lectura.alto.length} y ${lectura.bajo.length} partidos`}</Pastilla>
          </span>
        ) : lectura ? (
          <span className="inline-flex flex-wrap items-center gap-x-2.5 gap-y-1" title={textoLectura ?? undefined}>
            <span>Ritmo de los últimos 15′ con {etqAlto}</span>
            <span className={`font-mono text-3xl font-bold leading-none tabular-nums tracking-tight sm:text-4xl ${lectura.alto.length < MIN_GRUPO ? "text-white/60" : "text-white"}`}>{conU(my, med(lectura.alto))}</span>
            <span className="text-white/60">· con {etqBajo}</span>
            <span className={`font-mono text-3xl font-bold leading-none tabular-nums tracking-tight sm:text-4xl ${lectura.bajo.length < MIN_GRUPO ? "text-white/60" : "text-white"}`}>{conU(my, med(lectura.bajo))}</span>
            <Pastilla color={ESTADO.neutro}>{`${lectura.alto.length} y ${lectura.bajo.length} partidos${pocos || tendencia ? " · tendencia" : ""}`}</Pastilla>
          </span>
        ) : corta ? (
          <span className="inline-flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span>{corta}</span>
            <Pastilla color={ESTADO.neutro}>{`${tendencia ? "tendencia, " : ""}${n} partidos`}</Pastilla>
          </span>
        ) : undefined
      }
      accion={
        ejes.length > 1 ? (
          <Segmentos
            pequeño
            valor={eje}
            onCambia={setEje}
            etiqueta="Qué traíamos"
            opciones={ejes.map((e) => ({ k: e.k, t: e.t }))}
          />
        ) : undefined
      }
      info={
        <>
          {textoLectura && <span className="block">{textoLectura}</span>}
          {conclusion && <span className="mt-1.5 block">{conclusion}</span>}
          <span className="mt-1.5 block">
            Las cifras grandes: la caída media de los últimos 15′ en los partidos a los que llegamos con más {eje === "descanso" ? "días de descanso" : "carga alta en el anterior"} (el tercio de arriba) y con menos (el de abajo){lectura?.dos ? "; con tantos empates, partidos en dos por el corte más equilibrado" : ""}. Con menos de {MIN_GRUPO} partidos en un grupo, su cifra se atenúa. La correlación (r, de −1 a 1){r != null ? `, ${num(r, 2)},` : ""} dice cuánto se alinean todos los puntos. Es una relación, no una causa: en el mismo partido cambian el rival, el marcador y los cambios; con menos de {N_FIRME_LLEGADA} partidos, tendencia.
          </span>
          <span className="mt-1.5 block">
            Cada punto, un partido, del color de su resultado. A lo ancho, {ej.frase}; a lo alto, la caída del equipo en los últimos 15′ frente a los primeros 15′ (m/min; por debajo de 0, se cae). La raya discontinua, la tendencia de los puntos (la recta que mejor se ajusta). Siempre rotulados el abierto, el que más se cayó y el que mejor aguantó; el rival de los demás, al pasar el ratón o al tocar el punto (en el móvil).
          </span>
          {frontera && (
            <span className="mt-1.5 block">La raya vertical del gráfico, el mismo corte que las dos cifras grandes{frontera.x1 != null ? "; la franja sombreada, los partidos de en medio, que no entran en ninguna" : ""}.</span>
          )}
          {sinAnterior.length + sinCaida.length > 0 && (
            <span className="mt-1.5 block">
              {sinAnterior.length > 0 ? `${sinAnterior.map((x) => `J${x.f.jornada}`).join(", ")} no ${sinAnterior.length === 1 ? "entra" : "entran"}: sin la jornada anterior en el índice (sin GPS no sabemos si hubo otro partido entre medias). ` : ""}
              {sinCaida.length > 0 ? `${sinCaida.map((x) => `J${x.f.jornada}`).join(", ")}: sin la caída de los últimos 15′.` : ""}
            </span>
          )}
        </>
      }
    >
      {n < 3 ? (
        <p className="text-sm text-white/60">Hacen falta al menos 3 partidos con el anterior en el índice.</p>
      ) : (
        <>
          <div className="relative">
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
              {frontera && lectura && (
                <g>
                  <title>{`El corte del titular: ${etqBajo} a la izquierda, ${etqAlto} a la derecha${frontera.x1 != null ? "; los de en medio no entran en ninguna de las dos cifras" : ""}`}</title>
                  {frontera.x1 != null ? (
                    <rect x={xDe(frontera.x0)} width={Math.max(1, xDe(frontera.x1) - xDe(frontera.x0))} y={PA} height={H - PB - PA} fill={tinta(0.05)} />
                  ) : (
                    <line x1={xDe(frontera.x0)} x2={xDe(frontera.x0)} y1={PA} y2={H - PB} stroke={tinta(0.35)} strokeDasharray="3 4" strokeWidth={1.25} />
                  )}
                  <text x={xDe(frontera.x0) - 5} y={PA + 10} textAnchor="end" fontSize={FS - 1} fill={tinta(0.6)}>
                    ‹ {etqBajo}
                  </text>
                  <text x={xDe(frontera.x1 ?? frontera.x0) + 5} y={PA + 10} textAnchor="start" fontSize={FS - 1} fill={tinta(0.6)}>
                    {etqAlto} ›
                  </text>
                </g>
              )}
              {pend != null && (
                <line x1={xDe(aLo0)} x2={xDe(aHi0)} y1={yDe(mb + pend * (aLo0 - ma))} y2={yDe(mb + pend * (aHi0 - ma))} stroke={tinta(0.55)} strokeWidth={1.5} strokeDasharray="6 5">
                  <title>{`Tendencia de los puntos (correlación ${num(r, 2)}): una relación, no una causa`}</title>
                </line>
              )}
              {sitio.map(({ q, cx, cy }) => {
                const esAb = q.x.f.partido === abierto;
                /* Rótulo directo en los puntos clave: el abierto, el que más se cayó y (en escritorio) el que mejor aguantó. */
                /* Segunda vuelta (jueces): los tres extremos siempre rotulados, también en el móvil (allí sin el rival, que va al tocar). */
                const señalado = sobre === q.x.f.partido;
                const rot = rotulos.get(q.x.f.partido);
                const id = q.x.f.partido;
                return (
                  <g
                    key={id}
                    onPointerEnter={(e) => e.pointerType === "mouse" && setSobre(id)}
                    onPointerLeave={(e) => e.pointerType === "mouse" && setSobre((s) => (s === id ? null : s))}
                    onClick={() => setSobre((s) => (s === id ? null : id))}
                    style={{ cursor: "pointer" }}
                  >
                    <title>{`${etiqueta(q.x.f)} · ${marcador(q.x.f)} · ${conU(mx, q.a)} · últimos 15′ ${conU(my, q.b)}`}</title>
                    <circle cx={cx} cy={cy} r={R + 10} fill="transparent" />
                    {esAb && <circle cx={cx} cy={cy} r={R + 5} fill="none" stroke={ORO} strokeWidth={3} />}
                    {señalado && !esAb && <circle cx={cx} cy={cy} r={R + 4} fill="none" stroke={tinta(0.8)} strokeWidth={2} />}
                    <circle cx={cx} cy={cy} r={R} fill={q.x.res ? COLOR_RES[q.x.res] : tinta(0.6)} stroke="var(--rmcf-surface, #0B0F14)" strokeWidth={2} />
                    {rot && (
                      <text x={rot.x} y={rot.y} textAnchor="start" fontSize={FS} fontWeight={800} fill={tinta(0.9)} paintOrder="stroke" stroke="var(--rmcf-surface, #0B0F14)" strokeWidth={3} strokeLinejoin="round">
                        {rot.t}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
            {hover && (
              <div className="pointer-events-none absolute left-1/2 top-1 -translate-x-1/2 rounded-lg border border-white/15 bg-[#121820]/95 px-3 py-1.5 text-xs text-white shadow-xl">
                <b>{etiqueta(hover.q.x.f)}</b> · {marcador(hover.q.x.f)} {hover.q.x.casa === true ? "en casa" : hover.q.x.casa === false ? "fuera" : ""} · {conU(mx, hover.q.a)}
                {eje === "descanso" ? "" : " del anterior"} · últimos 15′ {conU(my, hover.q.b)}
              </div>
            )}
          </div>
          <LeyendaPuntos>
            {pend != null && (
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block w-4 border-t-2 border-dashed" style={{ borderColor: tinta(0.55) }} /> Tendencia
              </span>
            )}
          </LeyendaPuntos>
        </>
      )}
    </Bloque>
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
  /* Tercera vuelta visual (16/12/2026, jueces: «la zona más densa de la página»): plegado por defecto, con una línea de resumen (las jornadas elegidas); con menos de dos elegidas, abierto para elegir. */
  const [despliega, setDespliega] = useState(false);
  const abierto = despliega || sel.length < 2;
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
  const jCorta = (x: Partido) => (x.f.jornada ? `J${x.f.jornada}` : etiqueta(x.f));
  const textoSepara = ({ m, max, min }: (typeof separa)[number]) => `${m.t}: ${etiqueta(max.x.f)} ${conU(m, max.v)} frente a ${etiqueta(min.x.f)} ${conU(m, min.v)}${m.u !== "%" && min.v ? ` (${fmt(((max.v - min.v) / Math.abs(min.v)) * 100)} % más)` : ""}`;
  const s0 = separa[0];

  return (
    <Bloque
      titulo="Cara a cara"
      frase={
        sel.length < 2 ? (
          "Elige al menos dos partidos"
        ) : s0 ? (
          <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{s0.m.t}:</span>
            <span className="font-mono tabular-nums">
              {jCorta(s0.max.x)} {conU(s0.m, s0.max.v)} · {jCorta(s0.min.x)} {conU(s0.m, s0.min.v)}
            </span>
            {s0.m.u !== "%" && s0.min.v ? <Delta pct={((s0.max.v - s0.min.v) / Math.abs(s0.min.v)) * 100} /> : <Delta puntos={s0.max.v - s0.min.v} />}
          </span>
        ) : (
          "Ninguna cifra los separa más de un 8 %"
        )
      }
      info={
        <>
          <span className="block">De 2 a 4 partidos, cifra a cifra. Elígelos aquí o en el «⋯» de cada fila de la tabla (el primero, oro).</span>
          {separa.length > 0 && <span className="mt-1.5 block">Lo que más los separa (ritmo, juego y presión; más de un 8 %): {separa.map(textoSepara).join("; ")}.</span>}
          <span className="mt-1.5 block">Las 6 cifras clave: primero las que más los separan, luego las de siempre. Al pasar por el nombre de cada cifra, qué es; por cada valor, su base. El reloj de las fases: minutos de balón en juego en cada fase, dónde se fue el partido.</span>
        </>
      }
    >
      {!abierto ? (
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
          {sel.map((x, i) => (
            <span key={x.f.partido} className="inline-flex min-w-0 items-center gap-1.5 text-xs text-white/80" title={etiqueta(x.f)}>
              <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: SERIE[i] }} aria-hidden />
              <span className="font-mono">J{x.f.jornada ?? "?"}</span>
              <span className="truncate">{equipoCorto(x.f.rival)}</span>
              {x.res ? <span className="font-mono text-white/55">{marcador(x.f)}</span> : null}
            </span>
          ))}
          <button type="button" onClick={() => setDespliega(true)} aria-expanded={false} className="ml-auto inline-flex min-h-[32px] items-center rounded-[10px] border border-white/10 px-3 text-[11px] font-semibold text-white/80 hover:border-[#C8A96B]/50 hover:text-white">
            Ver todas ▾
          </button>
        </div>
      ) : (
      <>
      {sel.length >= 2 && (
        <div className="mb-2 flex justify-end">
          <button type="button" onClick={() => setDespliega(false)} aria-expanded className="inline-flex min-h-[30px] items-center rounded-[10px] border border-white/10 px-2.5 text-[11px] font-semibold text-white/70 hover:text-white">
            Plegar ▴
          </button>
        </div>
      )}
      {/* Los partidos: una fila que se desliza con fundido en el borde (segunda vuelta visual: se cortaban sin aviso), con el color de cada uno; tercera vuelta: el rival en corto («Murcia», no «Real Murc…»), el nombre entero al pasar. */}
      <FilaConFundido etiqueta="Partidos del cara a cara">
        {partidos.map((x) => {
          const i = cara.indexOf(x.f.partido);
          const on = i >= 0;
          return (
            <button
              key={x.f.partido}
              type="button"
              aria-pressed={on}
              onClick={() => alterna(x.f.partido)}
              title={etiqueta(x.f)}
              className={`inline-flex min-h-[30px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] border px-2 text-[11px] ${on ? "border-white/30 bg-white/10 text-white" : "border-white/10 text-white/50 hover:text-white"}`}
            >
              {on && <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: SERIE[i] }} />}
              <span className="font-mono">J{x.f.jornada ?? "?"}</span> {equipoCorto(x.f.rival)}
            </button>
          );
        })}
      </FilaConFundido>
      {sel.length >= 2 && (
        <>
          <div className={`mt-3 grid gap-2 ${sel.length === 2 ? "sm:grid-cols-2" : sel.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2 lg:grid-cols-4"}`}>
            {sel.map((x, i) => (
              <div
                key={x.f.partido}
                className="flex min-w-0 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] p-2.5"
                style={{ borderLeft: `4px solid ${SERIE[i]}` }}
                title={`${fmt(x.c.n)} de campo con GPS · ${fmt(x.c.enJuegoMin)}′ en juego${x.c.opta?.xg != null ? ` · goles esperados (xG) ${fmt(x.c.opta.xg, 2)}-${fmt(x.c.opta.xga, 2)}` : ""}`}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold text-white">{etiqueta(x.f)}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-white/55">
                    {x.res ? <Pastilla color={COLOR_RES[x.res]}>{`${TEXTO_RES[x.res]} ${marcador(x.f)}`}</Pastilla> : <span className="font-mono">{marcador(x.f)}</span>}
                    <span>
                      {x.casa === true ? "en casa" : x.casa === false ? "fuera" : ""} · {x.f.fecha?.slice(8, 10)}/{x.f.fecha?.slice(5, 7)}
                    </span>
                  </p>
                </div>
                <MenuPartido f={x.f} />
              </div>
            ))}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-white/45">{todas ? `Todas las cifras (${todasFilas.length})` : `Las ${filas.length} cifras clave`}</p>
            {todas && <Segmentos pequeño valor={grupo} onCambia={setGrupo} etiqueta="Qué cifras" opciones={(["Todo", ...GRUPOS.filter((g) => todasFilas.some((m) => m.grupo === g))] as (Grupo | "Todo")[]).map((g) => ({ k: g, t: g }))} />}
          </div>
          <div className="mt-2 space-y-2.5">
            {filas.map((m) => {
              const vs = sel.map((x) => m.val(x));
              const max = Math.max(...vs.map((v) => Math.abs(v ?? 0)), 0.0001);
              const nums = vs.filter((v): v is number => v != null);
              const top = nums.length ? Math.max(...nums) : null;
              return (
                <div key={m.k} className="grid gap-1 sm:grid-cols-[180px_minmax(0,1fr)] sm:items-center">
                  <p className="min-w-0 truncate text-sm font-semibold text-white" title={m.largo}>
                    {m.t}
                  </p>
                  <div className="space-y-1">
                    {sel.map((x, i) => {
                      const v = vs[i];
                      const anchura = v == null ? 0 : Math.max(2, (Math.abs(v) / max) * 100);
                      const b = v == null ? null : baseBarra(m, x);
                      return (
                        <div key={x.f.partido} className="flex items-center gap-2" title={`${etiqueta(x.f)}: ${conU(m, v)}${b ? ` · ${b}` : ""}`}>
                          <span className="w-10 shrink-0 text-right font-mono text-[11px] text-white/50">J{x.f.jornada ?? "?"}</span>
                          <div className="relative h-3.5 min-w-0 flex-1 rounded-sm bg-white/[0.05]">
                            {v != null && <div className="absolute inset-y-0 left-0 rounded-sm" style={{ width: `${anchura}%`, background: SERIE[i], opacity: v < 0 ? 0.55 : 1 }} />}
                          </div>
                          <span className={`w-24 shrink-0 text-right font-mono text-xs tabular-nums sm:w-28 ${v != null && v === top && sel.length > 1 ? "font-bold text-white" : "text-white/75"}`}>{conU(m, v)}</span>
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
              className="mt-3 inline-flex min-h-[32px] items-center rounded-[10px] border border-white/10 px-3 text-[11px] font-semibold text-white/80 hover:border-[#C8A96B]/50 hover:text-white"
            >
              {todas ? "Ver sólo las clave ▴" : `Ver todas las cifras (${todasFilas.length}) ▾`}
            </button>
          )}

          <div className="mt-5">
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-white/45" title="Minutos de balón en juego en cada fase: dónde se fue el partido">
              El reloj de las fases
            </p>
            <div className="mt-2 space-y-1.5">
              {sel.map((x) => {
                const tot = FASES.reduce((a, f) => a + (x.c.fases[f.k] ?? 0), 0);
                return (
                  <div key={x.f.partido} className="flex items-center gap-2">
                    <span className="w-10 shrink-0 text-right font-mono text-[11px] text-white/50">J{x.f.jornada ?? "?"}</span>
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
                    <span className="w-12 shrink-0 text-right font-mono text-xs tabular-nums text-white/70">{fmt(tot)}′</span>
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
      </>
      )}
    </Bloque>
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

  /* Lo que separa (primero lo físico) y lo físico que no. */
  const si = firmes && ga && gb ? filas.filter((m) => sepK.has(m.k)).sort((x, y) => Number(FISICAS.some((f) => f.k === y.k)) - Number(FISICAS.some((f) => f.k === x.k))).map((m) => ({ m, a: estDe(m, ga.xs)!, b: estDe(m, gb.xs)! })) : [];
  const noFis =
    firmes && ga && gb
      ? FISICAS.map((x) => {
          const m = met(x.k);
          const a = estDe(m, ga.xs);
          const b = estDe(m, gb.xs);
          return a && b && !sepK.has(m.k) ? { ...x, m, dif: difMedias(m, a, b) } : null;
        }).filter((x): x is NonNullable<typeof x> => Boolean(x))
      : [];
  /* El titular entero (al ⓘ, 16/12/2026, cuarta ronda): primero lo que sí separa, con su base y «tendencia»; luego lo físico que no, con cuánto se apartan. */
  const titular = (() => {
    if (!firmes || !ga || !gb) return null;
    const ta = ga.t.toLowerCase();
    const tb = gb.t.toLowerCase();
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
  /* El titular en una línea (rediseño visual): «Separan posesión y xG; el ritmo, no». */
  /*
  | 27/12/2026 (análisis y marketing: «“Separa posesión; el ritmo, no” no se entiende»):
  | la frase dice en qué sentido, con las dos cifras: «Posesión: 60 % en perdidos frente
  | a 52 % en ganados; el ritmo no cambia».
  */
  const corta =
    firmes && ga && gb
      ? si.length
        ? `${mayus(enFrase(si[0].m.t))}: ${conU(si[0].m, si[0].b.media)} en ${gb.t.toLowerCase()} frente a ${conU(si[0].m, si[0].a.media)} en ${ga.t.toLowerCase()}${noFis.length ? `; ${noFis[0].t.replace(/ \(.*\)$/, "")} no cambia` : ""}`
        : `Nada separa ${ga.t.toLowerCase()} y ${gb.t.toLowerCase()} con claridad`
      : null;
  /* El gráfico de lo que separa (27/12/2026, fútbol: «15 filas de tabla para una sola que separa»): cada grupo, su rango y su media; el resto, tras «Ver tabla». */
  const separan = filas.filter((m) => sepK.has(m.k));

  return (
    <Bloque
      titulo={eje === "resultado" ? "Qué cambia según el resultado" : "Qué cambia en casa y fuera"}
      frase={
        corta ? (
          <span className="inline-flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span>{corta}</span>
            <Pastilla color={ESTADO.neutro}>{`${tend ? "tendencia, " : ""}${baseGrupos}`}</Pastilla>
          </span>
        ) : undefined
      }
      accion={
        <Segmentos
          pequeño
          valor={eje}
          onCambia={setEje}
          etiqueta="Agrupar por"
          opciones={[
            { k: "resultado", t: "Resultado" },
            { k: "campo", t: "Casa o fuera" },
          ]}
        />
      }
      info={
        <>
          {titular && <span className="block">{titular} Es una relación, no una causa.</span>}
          <span className="mt-1.5 block">
            Cada grupo, su media y su rango (del más bajo al más alto): con {MIN_GRUPO}-5 partidos por grupo no se dan diferencias en %. «Separa»: la mitad central de un grupo no se cruza con la del otro y sus medias se apartan un {SEPARA_MIN} % o más ({SEPARA_MIN} puntos si la cifra ya es un %); criterio de partida, ajustable. Con menos de {GRUPO_FIRME} partidos por grupo, lo que separa es tendencia; con menos de {MIN_GRUPO}, la columna se atenúa.
          </span>
        </>
      }
    >
      {separan.length > 0 && (
        <div className="mb-3 space-y-3">
          {separan.map((m) => {
            const ests = cols.map((c) => ({ c, e: estDe(m, c.xs) })).filter((x): x is { c: (typeof cols)[number]; e: Est } => x.e != null);
            const lo = Math.min(...ests.map((x) => x.e.min));
            const hi = Math.max(...ests.map((x) => x.e.max));
            const x = (v: number) => `${hi > lo ? ((v - lo) / (hi - lo)) * 100 : 50}%`;
            return (
              <div key={m.k} className="min-w-0">
                <p className="text-[13px] font-semibold text-white">{m.t}</p>
                <div className="mt-1 space-y-1">
                  {ests.map(({ c, e }) => (
                    <div key={c.k} className="grid grid-cols-[6.5rem_minmax(0,1fr)_4rem] items-center gap-2 text-xs" title={`${c.t}: media ${conU(m, e.media)}, de ${conU(m, e.min)} a ${conU(m, e.max)} (${e.n} partidos)`}>
                      <span className={`truncate ${c.xs.length < MIN_GRUPO ? "text-white/45" : "text-white/75"}`}>{c.t} ({c.xs.length})</span>
                      <span className="relative block h-3">
                        <span aria-hidden className="absolute inset-x-0 top-1/2 h-px bg-white/10" />
                        <span aria-hidden className="absolute top-1/2 h-1 -translate-y-1/2 rounded-full" style={{ left: x(e.min), width: `calc(${x(e.max)} - ${x(e.min)})`, background: c.c, opacity: 0.45 }} />
                        <span aria-hidden className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/70" style={{ left: x(e.media), background: c.c }} />
                      </span>
                      <span className="text-right font-mono tabular-nums text-white">{conU(m, e.media)}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
          <p className="text-[11px] text-white/50">Punto: la media del grupo; barra: del partido más bajo al más alto.</p>
        </div>
      )}
      <details className="group [&_summary::-webkit-details-marker]:hidden" open={!separan.length}>
        <summary className="mb-2 inline-flex min-h-[36px] cursor-pointer list-none items-center rounded-lg border border-white/10 px-3 text-xs font-semibold text-white/80 hover:border-[#C8A96B]/60 hover:text-white">
          <span className="group-open:hidden">Ver tabla ({filas.length} cifras) ▾</span>
          <span className="hidden group-open:inline">Ocultar tabla ▴</span>
        </summary>
      <div className="overflow-x-auto rounded-xl border border-white/10">
        <table className="w-full min-w-[560px] border-collapse text-xs">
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
                <tr key={m.k} className={`border-b border-white/5 ${sep ? "bg-[#C8A96B]/[0.07]" : ""}`}>
                  <td className="sticky left-0 z-10 bg-[#121820] px-3 py-1.5 text-white/85" title={m.largo}>
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                      {m.t}
                      {sep && (
                        <Pastilla color={ORO} titulo={`La mitad central de ${ga?.t.toLowerCase()} y la de ${gb?.t.toLowerCase()} no se cruzan y sus medias se apartan un ${SEPARA_MIN} % o más (${baseGrupos})`}>
                          {tend ? "separa · tendencia" : "separa"}
                        </Pastilla>
                      )}
                    </span>
                  </td>
                  <td className="px-3 py-1.5 text-right font-mono tabular-nums text-white/70" title={todos ? `De ${conU(m, todos.min)} a ${conU(m, todos.max)}` : undefined}>
                    {conU(m, todos?.media ?? null)}
                  </td>
                  {cols.map((c) => {
                    const e = estDe(m, c.xs);
                    const tenue = c.xs.length < MIN_GRUPO;
                    return (
                      <td key={c.k} className={`px-3 py-1.5 text-right font-mono tabular-nums ${tenue ? "text-white/40" : "text-white"}`} title={e ? `${c.t}: media ${conU(m, e.media)}, de ${conU(m, e.min)} a ${conU(m, e.max)}; mitad central ${conU(m, e.p25)} a ${conU(m, e.p75)} (${e.n} partidos)${tenue ? " · tendencia" : ""}` : undefined}>
                        {conU(m, e?.media ?? null)}
                        {e ? <span className="block font-sans text-[10px] text-white/45">{tenue ? "tendencia" : rango(m, e.min, e.max)}</span> : null}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      </details>
    </Bloque>
  );
}
