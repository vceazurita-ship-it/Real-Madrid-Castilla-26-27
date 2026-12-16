"use client";

/*
|--------------------------------------------------------------------------
| COMPARAR (07/12/2026)
|--------------------------------------------------------------------------
|
| El analista: «en condicional hay que poder ver a un jugador en comparativa
| contra otro, o contra sí mismo en otras jornadas o su promedio, y lo mismo
| del equipo».
|
| - Jugador A (en la jornada abierta) frente a: otro jugador B (en la jornada
|   que se elija), él mismo en otra jornada, o su media en las jornadas que se
|   marquen (por defecto, todas las demás con su GPS fiable; «Últimas N»).
| - Equipo (los de campo con GPS fiable): la jornada abierta frente a otra o
|   frente a la media de las marcadas; y el reparto del tiempo por fases.
|
| Siempre por minuto (o por 90′): la media de varias jornadas es metros
| totales entre minutos totales (no la media de medias), y se enseñan los
| minutos de cada lado. Un momento con menos de 2′ en cualquiera de los dos
| lados no se compara (y se dice); un GPS no fiable no entra.
|
| Jueces, 07/12/2026, tarde:
| - «Su media» de menos de 3 jornadas es tendencia: lo dice la tarjeta B y la
|   frase no afirma; cita siempre la base («95′ frente a 95′ de 1 jornada»).
| - Momento con menos de 10′ en A o en B: el % atenuado y «tendencia», con las
|   cifras absolutas al lado (m/min y HSR/min de A y de B).
| - Acciones por 90′: la cuenta real al lado («0 frente a 1»); con menos de 5
|   acciones entre los dos, sin porcentaje.
| - La diferencia ya no usa el azul/naranja de A y B: va en tinta neutra (el
|   signo dice el sentido, la intensidad cuánto se separa), con su leyenda al
|   lado. Más no es siempre mejor.
| - Métrica a métrica: B siempre a media barra y una raya común en ese nivel
|   en el lado de A, para leer la diferencia de un vistazo.
| - Ficha y seguimiento del jugador A (y del B si es otro jugador), con el
|   jugador ya elegido.
|
| Segunda ronda (07/12/2026, noche):
| - Con B de menos de 3 jornadas, todo se atenúa (perfil, métrica a métrica y
|   acciones), y la fila «Partido» dice su base («B: media de 1 jornada»).
| - El % de HSR se atenúa también si en un momento de menos de 20′ el HSR de
|   un lado baja de 8 m/min (un −74 % sobre 2 m/min no es un hecho).
| - Acciones: con menos de 10 entre los dos, sin porcentaje.
| - Cada momento lleva «ver sus jugadas» (pestaña Jugadas con A y esa fase).
| - «Qué hacemos»: la mayor caída firme (10′ o más en los dos lados, HSR no
|   atenuado, −10 % o más), con su cifra, su tarea y «Llevar al microciclo»
|   (components/microciclo/LlevarAlMicrociclo.tsx, lo mismo que el post).
| - Dani Meso: la cabecera ya dice «fuera de las cuentas»; el selector, no.
|
| Datos: condicional:indice (qué jornadas tienen a cada jugador fiable, sin
| bajar nada) y condicional:partido:<id> sólo de las jornadas elegidas
| (useDocsOpta, con su caché).
|
| Tercera ronda (16/12/2026, jueces: «una sola referencia»):
| - «Su media», por defecto, es la MISMA población que la pestaña Jugador:
|   sus otros partidos de 45′ o más (refJugador, lib/condicional-referencia.ts)
|   y se escribe con textoRefJugador. «Todos» suma los de 20′ o más; los de
|   menos de 20′ quedan desmarcados (chip con sus minutos), se marcan a mano.
| - Cada partido pesa lo mismo en una media (como refJugador y refEquipo): las
|   sumas de cada jornada se escalan a los minutos medios antes de juntarlas, así
|   el «Partido» de la tabla da la cifra de la pestaña Jugador.
| - Modo «Frente a su puesto en la temporada»: todas las apariciones de 45′ o más
|   de su puesto (fila.comparativa.jugadores de todos los partidos), con n y su
|   percentil.
| - Arriba, el titular con la conclusión y la decisión del lunes (decisionLunes)
|   y las barras de diferencia (metros, HSR, HMLD, sprints, acel.+fren., punta);
|   los 10 momentos, plegados. En «Métrica a métrica», pico de 1′ y de 3′ y la
|   caída del último cuarto de hora (75-90′+ frente a 0-15′).
| - Momento de menos de 10′ en un lado: sin %, con la base escrita («11,3
|   frente a 4,0 en 8′»).
| - Equipo: la media por defecto, los otros partidos con resumen (refEquipo), sin
|   el abierto, escrita con textoRefEquipo.
|
| Cuarta ronda (16/12/2026, jueces: «HSR 7,9 frente a 5,2 arriba y 5,1 en Métrica a
| métrica»):
| - UNA cifra: en «Partido» de «Métrica a métrica», las cifras que también salen en
|   el titular y en las barras (metros, HSR, HMLD, sprints, punta; en el equipo,
|   también aceleraciones y frenadas) se toman del MISMO cálculo que ellos (el
|   índice: cada partido pesa lo mismo, la media de las cifras por minuto de cada
|   partido). La media de varias jornadas siempre es esa (ya no se dice «metros
|   entre minutos de todas las jornadas juntas»: no lo era).
| - El titular, encima del selector de jornadas; HSR dicho la primera vez como
|   «carrera rápida (HSR)».
| - La caída del último cuarto: «1 punto menos» y la conclusión («se cae igual que
|   de costumbre»); medida como «quién se cae» (quienSeCae: 10′ o más en cada tramo).
| - «El equipo»: también su titular y sus barras de diferencia, arriba.
*/

import { useMemo, useState, type ReactNode } from "react";
import { ArrowLeftRight } from "lucide-react";

import { useDocsOpta } from "@/hooks/useDocsOpta";
import { MEJOR, PEOR } from "@/components/data/graficas";
import { EnlacesJugador, type JugadorEnlazable } from "@/components/individual/EnlacesJugador";
import { EnlaceVista } from "@/components/condicional/utiles";
import { LlevarAlMicrociclo } from "@/components/microciclo/LlevarAlMicrociclo";
import { deCampo, docPartidoCondicional, fmt as fmtLib, PUESTO_ES, type ClaveMomento, type FilaIndice, type JugadorCondicional, type PartidoCondicional } from "@/lib/condicional";
import { TRAMOS_15, type JugadorResumen, type ResumenComparativa } from "@/lib/condicional-partidos";
import { decisionLunes, MIN_REF_JUGADOR, MIN_REF_PARTIDOS, otrosConResumen, quienSeCae, refEquipo, refJugador, SEMAFORO, TEXTO_ESTADO, textoRefEquipo, textoRefJugador, type Referencia } from "@/lib/condicional-referencia";

import { Entrenar } from "@/components/ui/textos-analisis";
/* Lo que no tiene dato no se nombra: sin guion en vacío (el fmt de lib/condicional da «—»). */
const fmt = (n: number | null | undefined, dec = 0) => (n == null || !Number.isFinite(n) ? "" : fmtLib(n, dec));

/* Colores de A y de B (barras y tarjetas). La diferencia NO los usa: va en tinta neutra. */
const MAS = "#4F8FE8";
const MENOS = PEOR;
const MIN_COMPARA = 2;
/* Por debajo, tendencia: minutos de un momento en A o en B, jornadas de una media y acciones entre los dos. */
const MIN_MOMENTO_FIRME = 10;
const MIN_JORNADAS_MEDIA = 3;
const MIN_ACCIONES = 10;
/* HSR por minuto bajo en un momento corto: su % se atenúa (jueces, segunda ronda). */
const HSR_BAJO = 8;
const MIN_MOMENTO_HSR = 20;
/* Cada momento, a su fase de la pestaña Jugadas (?vista=secuencias&fase=…); juego detenido no tiene jugadas. */
const FASE_JUGADAS: Partial<Record<ClaveMomento, string>> = { total: "TODAS", conBalon: "CON", sinBalon: "SIN", transOf: "TO", transDef: "TD", ataqueOrg: "AO", defensaOrg: "DO", abpOf: "ABPF", abpDef: "ABPC" };

const MOMENTOS: { k: ClaveMomento; t: string }[] = [
  { k: "total", t: "Partido" },
  { k: "conBalon", t: "Con balón" },
  { k: "sinBalon", t: "Sin balón" },
  { k: "transOf", t: "Tras robar" },
  { k: "transDef", t: "Tras perder" },
  { k: "ataqueOrg", t: "Ataque org." },
  { k: "defensaOrg", t: "Defensa org." },
  { k: "abpOf", t: "ABP a favor" },
  { k: "abpDef", t: "ABP en contra" },
  { k: "parado", t: "Juego detenido" },
];
const nombreMomento = (k: ClaveMomento) => MOMENTOS.find((x) => x.k === k)?.t ?? k;

/* Sumas de un momento (una jornada o varias): de aquí salen todos los «por minuto». */
type Suma = { min: number; m: number; hsr: number; hmld: number; expl: number; sprints: number; esfAI: number; acc: number; dec: number; vmaxSuma: number; vmaxN: number };
const SUMA0 = (): Suma => ({ min: 0, m: 0, hsr: 0, hmld: 0, expl: 0, sprints: 0, esfAI: 0, acc: 0, dec: 0, vmaxSuma: 0, vmaxN: 0 });
const ACC = ["R", "D", "C", "P", "Q", "TP"] as const;
type ClaveAcc = (typeof ACC)[number];
type Perfil = {
  momentos: Partial<Record<ClaveMomento, Suma>>;
  acciones: Record<ClaveAcc, number>;
  /** Minutos (de jugador) con los que se cuentan las acciones. */
  minAcc: number;
  jornadas: number;
  /** Para el equipo: minutos de balón en juego y de cada fase, sumados. */
  enJuego: number;
  fases: Partial<Record<ClaveMomento, number>>;
};
const perfil0 = (): Perfil => ({ momentos: {}, acciones: { R: 0, D: 0, C: 0, P: 0, Q: 0, TP: 0 }, minAcc: 0, jornadas: 0, enJuego: 0, fases: {} });

/* `f`: el peso de la jornada en una media (cada partido pesa lo mismo; ver escalas()). Las acciones no se escalan: son cuentas. */
function sumaJugador(per: Perfil, p: PartidoCondicional, j: JugadorCondicional, f = 1) {
  for (const { k } of MOMENTOS) {
    const x = j.momentos?.[k];
    if (!x) continue;
    const s = (per.momentos[k] ??= SUMA0());
    s.min += x.min * f;
    s.m += x.m * f;
    s.hsr += x.hsr * f;
    s.hmld += (x.hmld ?? 0) * f;
    s.expl += (x.expl ?? 0) * f;
    s.sprints += x.sprints * f;
    s.esfAI += x.esfAI * f;
    s.acc += x.acc * f;
    s.dec += x.dec * f;
    if (x.min > 0) {
      s.vmaxSuma += x.vmax;
      s.vmaxN++;
    }
  }
  /* Las acciones: x[1] es el índice del jugador en p.jugadores. */
  const ji = p.jugadores.indexOf(j);
  for (const a of p.acciones?.lista ?? []) {
    if (a[1] !== ji) continue;
    const t = a[0];
    if (t === "R") per.acciones.R++;
    if (t === "R" || t === "A" || t === "L" || t === "S") per.acciones.D++;
    if (t === "C") per.acciones.C++;
    if (t === "P") per.acciones.P++;
    if (t === "Q") per.acciones.Q++;
  }
  per.acciones.TP += p.acciones?.presionTrasPerdida.jugadores[String(ji)]?.presiona ?? 0;
  per.minAcc += j.momentos?.total.min ?? 0;
}

/*
| CADA PARTIDO PESA LO MISMO (16/12/2026). La referencia de la pantalla Jugador y
| la del equipo son la media de los partidos (refJugador / refEquipo). Para que la
| media de aquí dé lo mismo, las sumas de cada jornada se escalan a los minutos
| medios: Σ(m·k) / Σ(min·k) con k = minutos medios / minutos de esa jornada es la
| media de los m/min de cada jornada, y los minutos totales no cambian.
*/
function escalas(mins: number[]) {
  const ok = mins.filter((x) => x > 0);
  const medio = ok.length ? ok.reduce((a, b) => a + b, 0) / ok.length : 0;
  return mins.map((x) => (x > 0 ? medio / x : 0));
}

/** Un jugador en varias jornadas (sólo las que tiene con GPS fiable). */
function perfilJugador(docs: PartidoCondicional[], id: string) {
  const per = perfil0();
  const js = docs.map((p) => {
    const j = p.jugadores.find((x) => x.playerId === id);
    return j && j.jugo && j.fiable && j.momentos ? j : null;
  });
  const k = escalas(js.map((j) => j?.momentos?.total.min ?? 0));
  docs.forEach((p, i) => {
    const j = js[i];
    if (!j) return;
    sumaJugador(per, p, j, k[i]);
    per.jornadas++;
  });
  return per;
}

/** El equipo (los de campo con GPS fiable) en varias jornadas. */
function perfilEquipo(docs: PartidoCondicional[]) {
  const per = perfil0();
  const k = escalas(docs.map((p) => p.jugadores.filter(deCampo).reduce((a, j) => a + (j.momentos?.total.min ?? 0), 0)));
  for (const [i, p] of docs.entries()) {
    for (const j of p.jugadores.filter(deCampo)) sumaJugador(per, p, j, k[i]);
    per.jornadas++;
    per.enJuego += p.equipo.enJuegoMin;
    for (const [k, v] of Object.entries(p.equipo.fases ?? {})) per.fases[k as ClaveMomento] = (per.fases[k as ClaveMomento] ?? 0) + (v ?? 0);
  }
  return per;
}

/* Las métricas, todas «por minuto» o «por 90′» (vmax, la media de sus puntas). */
type Metrica = { k: string; t: string; u: string; dec: number; valor: (s: Suma) => number | null; abs?: (s: Suma) => string };
const METRICAS: Metrica[] = [
  { k: "mMin", t: "Metros", u: "m/min", dec: 0, valor: (s) => s.m / s.min, abs: (s) => `${fmt(s.m)} m` },
  { k: "hsrMin", t: "Carrera rápida (HSR, > 19,8 km/h)", u: "m/min", dec: 1, valor: (s) => s.hsr / s.min, abs: (s) => `${fmt(s.hsr)} m` },
  { k: "hmldMin", t: "Carga alta (HMLD)", u: "m/min", dec: 1, valor: (s) => s.hmld / s.min, abs: (s) => `${fmt(s.hmld)} m` },
  { k: "explMin", t: "Explosiva", u: "m/min", dec: 1, valor: (s) => s.expl / s.min, abs: (s) => `${fmt(s.expl)} m` },
  { k: "sprints", t: "Sprints", u: "por 90′", dec: 1, valor: (s) => (s.sprints / s.min) * 90, abs: (s) => `${fmt(s.sprints)}` },
  { k: "esfAI", t: "Esfuerzos a alta intensidad", u: "por 90′", dec: 1, valor: (s) => (s.esfAI / s.min) * 90, abs: (s) => `${fmt(s.esfAI)}` },
  { k: "acc", t: "Aceleraciones", u: "por 90′", dec: 1, valor: (s) => (s.acc / s.min) * 90, abs: (s) => `${fmt(s.acc)}` },
  { k: "dec", t: "Frenadas", u: "por 90′", dec: 1, valor: (s) => (s.dec / s.min) * 90, abs: (s) => `${fmt(s.dec)}` },
  { k: "vmax", t: "Velocidad punta", u: "km/h", dec: 1, valor: (s) => (s.vmaxN ? s.vmaxSuma / s.vmaxN : null) },
];
const ACC_T: Record<ClaveAcc, string> = { R: "Rupturas", D: "Desmarques (suma de rupturas, apoyos y desmarques laterales)", C: "Conducciones", P: "Repliegues", Q: "Presiones", TP: "Presión tras pérdida" };

const difPct = (a: number | null, b: number | null) => (a == null || b == null || !Number.isFinite(a) || !Number.isFinite(b) || b === 0 ? null : ((a - b) / b) * 100);
const signo = (d: number) => `${d > 0 ? "+" : d < 0 ? "−" : "±"}${fmt(Math.abs(d), 0)} %`;

type Lado = {
  titulo: string;
  sub: string;
  per: Perfil | null;
  vacio?: string;
  /** Es una media de varias jornadas (con menos de 3, tendencia). */
  media?: boolean;
  /** El jugador, para sus enlaces a ficha y seguimiento. */
  jugador?: JugadorEnlazable;
  /** Para «ver sus jugadas»: el partido abierto y su playerId (sólo A). */
  jugadas?: { partido: string; quien: string };
};

export function VistaComparar({ p, todos }: { p: PartidoCondicional; todos: FilaIndice[] }) {
  const [que, setQue] = useState<"jugador" | "equipo">("jugador");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <ArrowLeftRight size={16} className="text-[#C8A96B]" aria-hidden />
        <span className="text-sm text-white/70">Comparar</span>
        <Chips valor={que} onCambia={setQue} opciones={[{ k: "jugador", t: "Un jugador" }, { k: "equipo", t: "El equipo" }]} etiqueta="Qué se compara" />
      </div>
      {que === "jugador" ? <CompararJugador p={p} todos={todos} /> : <CompararEquipo p={p} todos={todos} />}
    </div>
  );
}

const etiquetaJ = (f: { jornada: number | null; rival: string }) => `${f.jornada ? `J${f.jornada}` : "Jornada"} · ${f.rival}`;

/* Las jornadas elegidas, bajadas (la abierta, siempre: así nunca se pide una lista vacía). */
function useJornadas(p: PartidoCondicional, ids: string[]) {
  const otras = [...new Set(ids)].filter((x) => x && x !== p.partido).sort();
  const { docs, cargando } = useDocsOpta<PartidoCondicional[]>(docPartidoCondicional(p.partido), ...otras.map(docPartidoCondicional));
  const porId = useMemo(() => {
    const m = new Map<string, PartidoCondicional>([[p.partido, p]]);
    for (const d of docs) if (d && d.partido) m.set(d.partido, d);
    return m;
  }, [docs, p]);
  return { porId, cargando };
}

/* ------------------------------------------------------------------ */
/*  LO QUE SALE DEL ÍNDICE: la misma cifra que la pestaña Jugador       */
/* ------------------------------------------------------------------ */

type FilaC = FilaIndice & { comparativa?: ResumenComparativa };
const resDe = (f: FilaIndice | undefined, id: string) => (f as FilaC | undefined)?.comparativa?.jugadores?.find((x) => x.id === id);
const minDe = (f: FilaIndice, id: string) => resDe(f, id)?.min ?? f.resumen?.jugadores?.[id]?.min;
/* Por debajo, el chip de la jornada sale desmarcado también con «Todos» (una entrada de 15′ infla el m/min). */
const MIN_CORTO = 20;
/* Con menos apariciones, la referencia del puesto es tendencia (jueces de análisis, 16/12/2026: «aviso si n < 15»; criterio de partida, ajustable). */
const MIN_PUESTO = 15;
const r1 = (x: number) => Math.round(x * 10) / 10;

/* El jugador del partido abierto, del índice; si el índice aún no lo tiene, del documento (las cuentas de lib/condicional-partidos.ts). */
function resumenDoc(todos: FilaIndice[], p: PartidoCondicional, j: JugadorCondicional | undefined): JugadorResumen | null {
  if (!j || !j.momentos) return null;
  const ya = resDe(todos.find((f) => f.partido === p.partido), j.playerId);
  if (ya) return ya;
  if (!j.fiable) return null;
  const t = j.momentos.total;
  const pk = j.picos;
  const tramos = TRAMOS_15.map(([parte, desde, hasta]) => {
    const xs = (j.porMinuto ?? []).filter((f) => f[0] === parte && f[1] >= desde && f[1] < hasta);
    const s = xs.reduce((a, f) => a + (f[6] ?? 60), 0);
    return s < 300 ? null : { mMin: r1((xs.reduce((a, f) => a + f[2], 0) / s) * 60), hsrMin: r1((xs.reduce((a, f) => a + f[3], 0) / s) * 60), min: r1(s / 60) };
  });
  return {
    id: j.playerId,
    nombre: j.nombre,
    puesto: j.puesto ?? null,
    min: r1(t.min),
    minOpta: j.minOpta ?? null,
    m: Math.round(t.m),
    mMin: r1(t.mMin),
    hsr: Math.round(t.hsr),
    hsrMin: r1(t.hsrMin),
    hmldMin: r1(t.hmldMin ?? 0),
    sprints: t.sprints,
    accDec: t.acc + t.dec,
    vmax: t.vmax ? r1(t.vmax) : null,
    pico: { m1: pk?.m1 ?? null, m3: pk?.m3 ?? null, m5: pk?.m5 ?? null, ai1: pk?.ai1 ?? null, ai3: pk?.ai3 ?? null, ai5: pk?.ai5 ?? null, minuto: pk?.donde?.minuto ?? null, parte: pk?.donde?.parte ?? null },
    tramos,
  };
}

/* Las cifras del titular y de las barras de diferencia (todas por minuto o por 90′: los minutos no cuentan). */
/* `frase`: cómo se dice en el titular, con la sigla explicada (jueces: «carrera rápida (HSR)», sin siglas sueltas). */
type Kpi<T = JugadorResumen> = { k: string; t: string; frase: string; u: string; dec: number; v: (j: T) => number | null };
const por90 = (n: number, j: JugadorResumen) => (j.min > 0 ? (n / j.min) * 90 : null);
const KPI: Kpi[] = [
  { k: "mMin", t: "Metros", frase: "metros", u: "m/min", dec: 0, v: (j) => j.mMin },
  { k: "hsrMin", t: "Carrera rápida (HSR)", frase: "carrera rápida (HSR, más de 19,8 km/h)", u: "m/min", dec: 1, v: (j) => j.hsrMin },
  { k: "hmldMin", t: "Carga alta (HMLD)", frase: "carga alta (HMLD)", u: "m/min", dec: 1, v: (j) => j.hmldMin },
  { k: "sprints", t: "Sprints", frase: "sprints", u: "por 90′", dec: 1, v: (j) => por90(j.sprints, j) },
  { k: "accDec", t: "Acel.+fren.", frase: "aceleraciones y frenadas", u: "por 90′", dec: 1, v: (j) => por90(j.accDec, j) },
  { k: "vmax", t: "Punta", frase: "velocidad punta", u: "km/h", dec: 1, v: (j) => j.vmax },
];
/* El equipo, del índice (fila.comparativa): las mismas cifras por jugador de campo. Sin la punta: la del índice es la del más rápido y la de «Métrica a métrica», la media de sus puntas. */
const KPI_EQ: Kpi<ResumenComparativa>[] = [
  { k: "mMin", t: "Metros", frase: "metros", u: "m/min", dec: 0, v: (c) => c.mMin },
  { k: "hsrMin", t: "Carrera rápida (HSR)", frase: "carrera rápida (HSR, más de 19,8 km/h)", u: "m/min", dec: 1, v: (c) => c.hsrMin },
  { k: "hmldMin", t: "Carga alta (HMLD)", frase: "carga alta (HMLD)", u: "m/min", dec: 1, v: (c) => c.hmldMin },
  { k: "sprints", t: "Sprints", frase: "sprints", u: "por 90′", dec: 1, v: (c) => c.sprints90 },
  { k: "accDec", t: "Acel.+fren.", frase: "aceleraciones y frenadas", u: "por 90′", dec: 1, v: (c) => (c.acc10 + c.dec10) * 9 },
];
/* Una fila del titular y de las barras: la cifra de A, la de B y su diferencia (un solo cálculo para los tres sitios). */
type FilaKpi = { k: Pick<Kpi, "k" | "t" | "frase" | "u" | "dec">; va: number | null; vb: number | null; d: number | null; pc?: number | null };
/* Las cifras de «Partido» en «Métrica a métrica» que salen del mismo cálculo que el titular (clave de METRICAS → A y B). */
type Fijas = Partial<Record<string, { va: number | null; vb: number | null }>>;
/* Su peor escenario (jueces: «comparar su peor escenario y su fatiga, no sólo los promedios»). */
const PICOS: Kpi[] = [
  { k: "m1", t: "Pico de 1′", frase: "pico de 1′", u: "m/min", dec: 0, v: (j) => j.pico?.m1 ?? null },
  { k: "m3", t: "Pico de 3′", frase: "pico de 3′", u: "m/min", dec: 0, v: (j) => j.pico?.m3 ?? null },
];
/* Qué cifra de «Métrica a métrica» (METRICAS) es la misma que cada una del titular. */
const MET_FIJA: Record<string, string> = { mMin: "mMin", hsrMin: "hsrMin", hmldMin: "hmldMin", sprints: "sprints", vmax: "vmax" };
/** Caída del último cuarto de hora (75-90′+) frente al primero (0-15′), en % de m/min; null si no estuvo en los dos. */
/* La misma medida que «quién se cae» (lib/condicional-referencia.ts): 10′ o más en cada tramo; si no, no se mide. */
const caidaUltimo = (j: JugadorResumen) => quienSeCae([j]).medidos[0]?.pct ?? null;
const mediaDe = (xs: (number | null | undefined)[]) => {
  const v = xs.filter((x): x is number => x != null && Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};
const cuantil = (xs: number[], q: number) => {
  const v = [...xs].sort((a, b) => a - b);
  if (!v.length) return null;
  const i = (v.length - 1) * q;
  const lo = Math.floor(i);
  const hi = Math.ceil(i);
  return v[lo] + (v[hi] - v[lo]) * (i - lo);
};
/** Percentil de x en una población: % por debajo, los empates a medias. */
const percentil = (x: number | null, xs: number[]) => (x == null || !xs.length ? null : Math.round(((xs.filter((v) => v < x).length + xs.filter((v) => v === x).length / 2) / xs.length) * 100));

/* La referencia B, del índice: un valor por cifra, su texto y su base. */
type RefB = {
  /** El valor de B en cada cifra (media de partidos, cada uno pesa lo mismo). */
  v: (k: Kpi) => number | null;
  /** «frente a sus otros 9 partidos de 45′ o más». */
  texto: string;
  /** Cuántos partidos (o apariciones) hay detrás. */
  n: number;
  tendencia: boolean;
  /** La población (para el percentil del puesto y la caída del último cuarto). */
  pob: JugadorResumen[];
};
const refDePoblacion = (pob: JugadorResumen[], texto: string, tendencia: boolean): RefB => ({ v: (k) => mediaDe(pob.map(k.v)), texto, n: pob.length, tendencia, pob });

type Modo = "media" | "puesto" | "jornada" | "otro";
const mismoConjunto = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

function CompararJugador({ p, todos }: { p: PartidoCondicional; todos: FilaIndice[] }) {
  const jugadores = useMemo(() => p.jugadores.filter((j) => j.jugo && j.momentos).sort((a, b) => Number(Boolean(b.fiable)) - Number(Boolean(a.fiable)) || (b.momentos?.total.min ?? 0) - (a.momentos?.total.min ?? 0)), [p]);
  const [aId, setAId] = useState(jugadores[0]?.playerId ?? "");
  const [modo, setModo] = useState<Modo>("media");
  const otrasFilas = todos.filter((f) => f.partido !== p.partido);
  /* Las jornadas en las que A tiene GPS fiable, desde el índice (sin bajarlas). */
  const deA = otrasFilas.filter((f) => minDe(f, aId) != null);
  /* Por defecto, la población de la pestaña Jugador (refJugador): sus otros partidos de 45′ o más. */
  const largos = deA.filter((f) => (resDe(f, aId)?.min ?? 0) >= MIN_REF_JUGADOR).map((f) => f.partido);
  const [bJornada, setBJornada] = useState(p.partido);
  const [bId, setBId] = useState("");
  const [suJornada, setSuJornada] = useState("");
  const [marcadas, setMarcadas] = useState<string[] | null>(null);
  const media = marcadas ?? largos;
  const esDefecto = mismoConjunto(media, largos);
  const suJ = deA.some((f) => f.partido === suJornada) ? suJornada : (deA[0]?.partido ?? "");
  const necesarias = modo === "otro" ? [bJornada] : modo === "jornada" ? [suJ] : modo === "media" ? media : [];
  const { porId, cargando } = useJornadas(p, necesarias);

  const jA = p.jugadores.find((j) => j.playerId === aId);
  const resA = resumenDoc(todos, p, jA);
  const docB = porId.get(bJornada);
  const jugadoresB = (docB?.jugadores ?? []).filter((j) => j.jugo && j.momentos && !(bJornada === p.partido && j.playerId === aId));
  const bElegido = jugadoresB.some((j) => j.playerId === bId) ? bId : (jugadoresB.find((j) => j.fiable && j.puesto === jA?.puesto)?.playerId ?? jugadoresB.find((j) => j.fiable)?.playerId ?? "");
  const filaDe = (id: string) => todos.find((f) => f.partido === id);
  const corto = (j?: JugadorCondicional) => j?.nombre ?? "";
  const jor = (id: string) => (filaDe(id)?.jornada ? `J${filaDe(id)?.jornada}` : "otra jornada");

  /* La referencia de su puesto: todas las apariciones de 45′ o más de ese puesto en la temporada (menos la suya de hoy). */
  const puesto = resA?.puesto ?? jA?.puesto ?? null;
  const pobPuesto = (() => {
    if (!puesto) return [] as JugadorResumen[];
    const xs: JugadorResumen[] = [];
    for (const f of todos as FilaC[])
      for (const j of f.comparativa?.jugadores ?? []) if (j.puesto === puesto && j.min >= MIN_REF_JUGADOR && !(f.partido === p.partido && j.id === aId)) xs.push(j);
    return xs;
  })();
  const nombrePuesto = puesto ? (PUESTO_ES[puesto] ?? puesto).toLowerCase() : "";

  /* B del índice, para el titular y las barras de diferencia. */
  let refB: RefB | null = null;
  if (modo === "media") {
    if (esDefecto) {
      const r = refJugador(todos, p.partido, aId, (x) => x.mMin);
      const pob = largos.map((id) => resDe(filaDe(id), aId)).filter((x): x is JugadorResumen => Boolean(x));
      /* La cifra, literal de refJugador (la de la pestaña Jugador). */
      if (r) refB = { v: (k) => refJugador(todos, p.partido, aId, k.v)?.media ?? null, texto: textoRefJugador(r), n: r.n, tendencia: r.tendencia, pob };
    } else {
      const pob = media.map((id) => resDe(filaDe(id), aId)).filter((x): x is JugadorResumen => Boolean(x));
      const cortos = pob.filter((x) => x.min < MIN_REF_JUGADOR).length;
      if (pob.length) refB = refDePoblacion(pob, `frente a su media de ${pob.length} ${pob.length === 1 ? "partido marcado" : "partidos marcados"}${cortos ? ` (${cortos} de menos de ${MIN_REF_JUGADOR}′)` : ""}`, pob.length < MIN_REF_PARTIDOS);
    }
  } else if (modo === "puesto") {
    if (pobPuesto.length) refB = refDePoblacion(pobPuesto, `frente a los ${nombrePuesto}s de ${MIN_REF_JUGADOR}′ o más de la temporada (${pobPuesto.length} apariciones de ${new Set(pobPuesto.map((x) => x.id)).size} jugadores)`, pobPuesto.length < MIN_PUESTO);
  } else if (modo === "jornada") {
    const x = resDe(filaDe(suJ), aId);
    if (x) refB = refDePoblacion([x], `frente a él en ${jor(suJ)} (${fmt(x.min)}′)`, false);
  } else {
    const jB = docB?.jugadores.find((j) => j.playerId === bElegido);
    const x = bJornada === p.partido ? resumenDoc(todos, p, jB) : resDe(filaDe(bJornada), bElegido);
    if (x) refB = refDePoblacion([x], `frente a ${x.nombre} en ${jor(bJornada)} (${fmt(x.min)}′)`, false);
  }
  const decision = resA ? decisionLunes(todos, p.partido, resA) : null;
  /* UN cálculo para el titular, las barras y «Partido» en «Métrica a métrica» (jueces: «7,9 frente a 5,2 arriba y 5,1 abajo»). */
  const rb0 = refB as RefB | null;
  const filasKpi: FilaKpi[] =
    resA && rb0
      ? KPI.map((k) => {
          const va = k.v(resA);
          const vb = rb0.v(k);
          return { k, va, vb, d: difPct(va, vb), pc: modo === "puesto" ? percentil(va, rb0.pob.map(k.v).filter((x): x is number => x != null)) : null };
        })
      : [];
  const fijas: Fijas | undefined = filasKpi.length ? Object.fromEntries(filasKpi.filter((f) => MET_FIJA[f.k.k]).map((f) => [MET_FIJA[f.k.k], { va: f.va, vb: f.vb }])) : undefined;
  /* Cómo se dice B en la conclusión de la caída («se cae igual que de costumbre»). */
  const comoB = modo === "media" ? "de costumbre" : modo === "puesto" ? `los ${nombrePuesto}s de la temporada` : modo === "jornada" ? `en ${jor(suJ)}` : (porId.get(bJornada)?.jugadores.find((j) => j.playerId === bElegido)?.nombre ?? "B");

  const a: Lado = {
    titulo: corto(jA),
    sub: `${etiquetaJ(filaDe(p.partido) ?? p)} · ${fmt(jA?.momentos?.total.min)}′`,
    per: jA && jA.fiable ? perfilJugador([p], aId) : null,
    vacio: jA && !jA.fiable ? `GPS no fiable en esta jornada (${jA.motivo ?? "fuera de las cuentas"}): no se compara` : undefined,
    jugador: jA?.nombre ? { nombre: jA.nombre } : undefined,
    jugadas: jA ? { partido: p.partido, quien: aId } : undefined,
  };
  let b: Lado;
  if (modo === "otro") {
    const jB = docB?.jugadores.find((j) => j.playerId === bElegido);
    b = {
      titulo: corto(jB),
      sub: docB ? `${etiquetaJ(filaDe(bJornada) ?? docB)} · ${fmt(jB?.momentos?.total.min)}′` : "Cargando la jornada…",
      per: jB && jB.fiable && docB ? perfilJugador([docB], bElegido) : null,
      vacio: !docB ? (cargando ? "Cargando…" : "No se encuentra esa jornada") : !jB ? "Elige un jugador" : !jB.fiable ? `GPS no fiable (${jB.motivo ?? "fuera de las cuentas"}): no se compara` : undefined,
      jugador: jB?.nombre ? { nombre: jB.nombre } : undefined,
    };
  } else if (modo === "jornada") {
    const d = porId.get(suJ);
    const jB = d?.jugadores.find((j) => j.playerId === aId);
    b = {
      titulo: `${corto(jA)} en ${jor(suJ)}`,
      sub: d ? `${etiquetaJ(filaDe(suJ) ?? d)} · ${fmt(jB?.momentos?.total.min)}′` : "",
      per: d && jB?.fiable ? perfilJugador([d], aId) : null,
      vacio: !deA.length ? "No tiene otra jornada con GPS fiable" : !d ? (cargando ? "Cargando…" : "No se encuentra esa jornada") : undefined,
    };
  } else {
    const docs = media.map((id) => porId.get(id)).filter((x): x is PartidoCondicional => Boolean(x));
    const per = perfilJugador(docs, aId);
    /* La base escrita como en la pestaña Jugador (textoRefJugador) si es la de por defecto. */
    const base = esDefecto && refB ? refB.texto.replace(/^frente a s/, "S") : `${per.jornadas} ${per.jornadas === 1 ? "jornada marcada" : "jornadas marcadas"}`;
    b = {
      titulo: `Su media`,
      sub: per.jornadas ? `${base} · ${fmt((per.momentos.total?.min ?? 0) / per.jornadas)}′ por partido` : "",
      per: per.jornadas ? per : null,
      media: true,
      vacio: !deA.length ? "No tiene otra jornada con GPS fiable: aún no hay media con la que comparar" : !media.length ? `No tiene otro partido de ${MIN_REF_JUGADOR}′ o más: marca las jornadas a mano o pulsa «Todos»` : cargando && !per.jornadas ? "Cargando…" : undefined,
    };
  }

  /* Pico de 1′ y de 3′ y caída del último cuarto: debajo de «Métrica a métrica», en «Partido». */
  const rb = refB as RefB | null;
  const extra =
    resA && rb ? (
      <>
        <ul className="mt-3 space-y-2.5 border-t border-white/10 pt-3">
          {PICOS.map((k) => (
            <Barras key={k.k} t={k.t} u={k.u} dec={k.dec} va={k.v(resA)} vb={rb.v(k)} tenue={rb.tendencia} />
          ))}
        </ul>
        <FilaCaida a={resA} pob={rb.pob} comoB={comoB} />
      </>
    ) : null;

  return (
    <div className="space-y-4">
      {/* La conclusión, lo primero (jueces: «se ven los 12 botones de las jornadas antes que la conclusión»). */}
      {resA && refB && <Titular nombre={corto(jA)} min={resA.min} filas={filasKpi} texto={refB.texto} tendencia={refB.tendencia} decision={decision} />}
      <div className="grid min-w-0 gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:grid-cols-2 sm:p-4">
        <label className="flex min-w-0 flex-col gap-1 text-xs text-white/55">
          Jugador A ({etiquetaJ(filaDe(p.partido) ?? p)})
          <select value={aId} onChange={(e) => { setAId(e.target.value); setMarcadas(null); }} className="min-h-[40px] w-full min-w-0 rounded-lg border border-white/10 bg-[#0B0F14] px-2 text-sm text-white">
            {jugadores.map((j) => (
              <option key={j.playerId} value={j.playerId}>
                {/* Una sola explicación: la cabecera de la pantalla ya dice quién queda fuera de las cuentas. */}
                {j.nombre} · {fmt(j.momentos?.total.min)}′
              </option>
            ))}
          </select>
        </label>
        <div className="flex min-w-0 flex-col gap-1 text-xs text-white/55">
          Frente a
          <Chips
            valor={modo}
            onCambia={setModo}
            etiqueta="Frente a"
            opciones={[
              { k: "media", t: "Su media" },
              { k: "puesto", t: "Su puesto en la temporada" },
              { k: "jornada", t: "Él en otra jornada" },
              { k: "otro", t: "Otro jugador" },
            ]}
          />
        </div>
        {modo === "otro" && (
          <>
            <label className="flex min-w-0 flex-col gap-1 text-xs text-white/55">
              Jornada de B
              <select value={bJornada} onChange={(e) => setBJornada(e.target.value)} className="min-h-[40px] w-full min-w-0 rounded-lg border border-white/10 bg-[#0B0F14] px-2 text-sm text-white">
                {todos.map((f) => (
                  <option key={f.partido} value={f.partido}>
                    {etiquetaJ(f)}{f.partido === p.partido ? " (la misma)" : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-0 flex-col gap-1 text-xs text-white/55">
              Jugador B
              <select value={bElegido} onChange={(e) => setBId(e.target.value)} className="min-h-[40px] w-full min-w-0 rounded-lg border border-white/10 bg-[#0B0F14] px-2 text-sm text-white" disabled={!jugadoresB.length}>
                {jugadoresB.map((j) => (
                  <option key={j.playerId} value={j.playerId}>
                    {j.nombre} · {fmt(j.momentos?.total.min)}′{j.fiable || bJornada === p.partido ? "" : " · fuera de las cuentas"}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        {modo === "jornada" && deA.length > 0 && (
          <label className="flex min-w-0 flex-col gap-1 text-xs text-white/55 sm:col-span-2">
            La otra jornada (las que tiene con GPS fiable)
            <select value={suJ} onChange={(e) => setSuJornada(e.target.value)} className="min-h-[40px] w-full min-w-0 rounded-lg border border-white/10 bg-[#0B0F14] px-2 text-sm text-white">
              {deA.map((f) => (
                <option key={f.partido} value={f.partido}>
                  {etiquetaJ(f)} · {fmt(minDe(f, aId))}′
                </option>
              ))}
            </select>
          </label>
        )}
        {modo === "media" && deA.length > 0 && (
          <ElegirJornadas
            filas={deA}
            marcadas={media}
            onCambia={setMarcadas}
            minutos={(f) => minDe(f, aId)}
            atajos={[
              { t: `${MIN_REF_JUGADOR}′ o más (como en Jugador)`, ids: largos },
              { t: `Todos (de ${MIN_CORTO}′ o más)`, ids: deA.filter((f) => (minDe(f, aId) ?? 0) >= MIN_CORTO).map((f) => f.partido) },
              ...[3, 5].filter((n) => largos.length > n).map((n) => ({ t: `Últimos ${n} de ${MIN_REF_JUGADOR}′+`, ids: largos.slice(0, n) })),
            ]}
            pie={`Por defecto, sus partidos de ${MIN_REF_JUGADOR}′ o más sin el abierto: la misma media que la pestaña Jugador. Los de menos de ${MIN_CORTO}′ (borde discontinuo) sólo entran a mano.`}
          />
        )}
        {modo === "puesto" && (
          <p className="text-xs text-white/55 sm:col-span-2">
            {pobPuesto.length
              ? `Todas las apariciones de ${MIN_REF_JUGADOR}′ o más de los ${nombrePuesto}s en los ${(todos as FilaC[]).filter((f) => f.comparativa?.jugadores).length} partidos con GPS (él incluido en sus otros partidos; su partido de hoy, no). Cada aparición pesa lo mismo.`
              : "Sin apariciones de su puesto con las que comparar."}
          </p>
        )}
      </div>
      {resA && refB && <BarrasDiferencia titulo="Diferencia de A, cifra a cifra" filas={filasKpi} sinPct={resA.min < MIN_MOMENTO_FIRME} tendencia={refB.tendencia} puesto={modo === "puesto"} />}
      {modo === "puesto" ? (
        resA && refB ? (
          <TablaPuesto a={resA} ref_={refB} nombrePuesto={nombrePuesto} />
        ) : (
          <p className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-white/65">
            {!resA ? "Este jugador no tiene GPS fiable de jugador de campo en el partido: no se compara con su puesto." : "Sin apariciones de su puesto con las que comparar."}
          </p>
        )
      ) : (
        <Comparacion a={a} b={b} quien={corto(jA)} frente={modo === "media" ? "su media" : modo === "jornada" ? "en la otra jornada" : corto(porId.get(bJornada)?.jugadores.find((j) => j.playerId === bElegido))} sinLectura={Boolean(resA && refB)} extra={extra} fijas={fijas} />
      )}
    </div>
  );
}

/*
| EL TITULAR (16/12/2026, jueces: «la conclusión arriba, y que acabe en una
| decisión»). La cifra que más se separa entre HSR, HMLD, sprints y acel.+fren.,
| más los metros, con su base; y la decisión del lunes de decisionLunes (la misma
| que el tablero de Equipo), con su regla. Con menos de 10′ jugados, sin %.
*/
const signoPct = (d: number) => (Math.abs(d) < 0.5 ? "±0 %" : signo(d));
/* La frase del titular: la cifra intensa que más se separa y los metros, con su base (la misma para el jugador y el equipo). */
function fraseTitular(nombre: string, filas: FilaKpi[], texto: string, min: number | null) {
  const metros = filas.find((x) => x.k.k === "mMin");
  const intensas = filas.filter((x) => ["hsrMin", "hmldMin", "sprints", "accDec"].includes(x.k.k) && x.d != null).sort((x, y) => Math.abs(y.d!) - Math.abs(x.d!));
  const top = intensas[0];
  if (min != null && min < MIN_MOMENTO_FIRME) {
    const h = filas.find((x) => x.k.k === "hsrMin");
    return `${nombre} jugó ${fmt(min)}′: con tan poco, sin porcentajes (metros ${fmt(metros?.va)} frente a ${fmt(metros?.vb)} m/min${h ? `; carrera rápida (HSR) ${fmt(h.va, 1)} frente a ${fmt(h.vb, 1)} m/min` : ""}) ${texto}`;
  }
  const partes: string[] = [];
  if (top) partes.push(`${top.k.frase} ${signoPct(top.d!)} (${fmt(top.va, top.k.dec)} frente a ${fmt(top.vb, top.k.dec)} ${top.k.u})`);
  if (metros?.d != null) partes.push(`metros ${signoPct(metros.d)} por minuto`);
  return `${nombre}: ${partes.join(" y ")} ${texto}`;
}
/* Cómo se hace la media (jueces: «explicar por qué la media sale distinta según el bloque, o unificar»): unificada, y dicho. */
const COMO_MEDIA = "En una media de varios partidos, cada partido pesa lo mismo (la media de las cifras por minuto de cada uno, como en la pestaña Jugador); el titular, las barras y «Partido» en «Métrica a métrica» salen de ese mismo cálculo.";
function Titular({ nombre, min, filas, texto, tendencia, decision }: { nombre: string; min: number; filas: FilaKpi[]; texto: string; tendencia: boolean; decision: ReturnType<typeof decisionLunes> | null }) {
  const frase = fraseTitular(nombre, filas, texto, min);
  const lunes = decision ? `${TEXTO_ESTADO[decision.estado].toLowerCase()}: MD+1 ${decision.md1.toLowerCase()}, MD+2 ${decision.md2.toLowerCase()}` : "";
  return (
    <section className="rounded-2xl border border-[#C8A96B]/30 bg-[#C8A96B]/[0.07] px-3 py-2.5 sm:px-4" aria-label="Conclusión">
      <p className="text-base font-semibold leading-snug text-white sm:text-lg">
        {tendencia && <span className="mr-1.5 rounded-full border border-white/20 px-1.5 py-px align-middle text-[11px] font-semibold text-white/70">Tendencia</span>}
        {frase}
        {lunes ? <span className="text-[#C8A96B]"> → {lunes}</span> : null}.
      </p>
      {decision && (
        <p className="mt-1 text-xs text-white/60">
          El lunes se decide frente a lo suyo, no frente a B: {decision.ref ? `metros ${decision.pctM != null ? `${fmt(decision.pctM)} %` : "sin dato"} y HSR ${decision.pctHsr != null ? `${fmt(decision.pctHsr)} %` : "sin dato"} de su media (totales, ${textoRefJugador(decision.ref)})` : "sin partidos suyos de 45′ o más, sólo por minutos"}. Regla: menos de {MIN_REF_JUGADOR}′, compensatorio; más del {SEMAFORO.alto} %, MD+2 sin alta intensidad; de {SEMAFORO.bajo} a {SEMAFORO.alto} %, normal; menos del {SEMAFORO.bajo} %, MD+2 con alta intensidad (criterio de partida del área, ajustable).
        </p>
      )}
    </section>
  );
}

/* El titular del equipo: la misma frase, y si la cifra que más se separa queda fuera de lo normal (p25-p75 de los otros partidos). */
function TitularEquipo({ nombre, filas, texto, tendencia, banda }: { nombre: string; filas: FilaKpi[]; texto: string; tendencia: boolean; banda: ((k: string) => Referencia | null) | null }) {
  const frase = fraseTitular(nombre, filas, texto, null);
  const top = filas.filter((x) => ["hsrMin", "hmldMin", "sprints", "accDec"].includes(x.k.k) && x.d != null).sort((x, y) => Math.abs(y.d!) - Math.abs(x.d!))[0];
  const r = top && banda ? banda(top.k.k) : null;
  const fuera = r && top?.va != null ? top.va < r.p25 || top.va > r.p75 : null;
  return (
    <section className="rounded-2xl border border-[#C8A96B]/30 bg-[#C8A96B]/[0.07] px-3 py-2.5 sm:px-4" aria-label="Conclusión">
      <p className="text-base font-semibold leading-snug text-white sm:text-lg">
        {tendencia && <span className="mr-1.5 rounded-full border border-white/20 px-1.5 py-px align-middle text-[11px] font-semibold text-white/70">Tendencia</span>}
        {frase}
        {r && fuera != null ? (
          <span className="text-white/70">
            {" "}
            → {top.k.frase.replace(/ \(.*\)$/, "")} {fuera ? "fuera de lo normal" : "dentro de lo normal"} (la mitad central de los otros {r.n}: de {fmt(r.p25, top.k.dec)} a {fmt(r.p75, top.k.dec)} {top.k.u})
          </span>
        ) : null}
        .
      </p>
      <p className="mt-1 text-xs text-white/60">{COMO_MEDIA}</p>
    </section>
  );
}

/*
| BARRAS DE DIFERENCIA (16/12/2026, jueces: «arriba un gráfico, no una tabla de
| porcentajes en gris»). Una barra por cifra, desde el 0: a la derecha A hace más,
| a la izquierda menos; tinta neutra (más no es siempre mejor). Al lado, las dos
| cifras. Con menos de 10′ jugados, sin barra: sólo las cifras. Las filas llegan ya
| calculadas: las mismas del titular.
*/
function BarrasDiferencia({ titulo, filas, sinPct, tendencia, puesto = false }: { titulo: string; filas: FilaKpi[]; sinPct: boolean; tendencia: boolean; puesto?: boolean }) {
  const tope = Math.max(25, ...filas.map((x) => Math.min(100, Math.abs(x.d ?? 0))));
  return (
    <section className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-4" aria-label="Diferencia, cifra a cifra">
      <h3 className="text-sm font-semibold text-white">{titulo}</h3>
      <p className="mt-0.5 text-xs text-white/55">
        Barra a la derecha: A hace más; a la izquierda, menos (en % de B; tope ±100 %). Al lado, A frente a B{puesto ? " y su percentil en el puesto" : ""}. Más no es siempre mejor.{tendencia ? " Tendencia: poca base." : ""} {COMO_MEDIA}
      </p>
      <ul className="mt-3 space-y-2">
        {filas.map(({ k, va, vb, d, pc }) => {
          const w = d == null ? 0 : (Math.min(100, Math.abs(d)) / tope) * 50;
          return (
            <li key={k.k} className="grid grid-cols-[6.5rem_minmax(0,1fr)_3.2rem] items-center gap-2 text-xs sm:grid-cols-[9rem_minmax(0,1fr)_3.6rem_10rem]" title={`${k.t}: A ${fmt(va, k.dec)} · B ${fmt(vb, k.dec)} ${k.u}${d != null && !sinPct ? ` (${signoPct(d)})` : ""}`}>
              <span className="min-w-0 truncate text-white/75">
                {k.t.replace(/ \(.*\)$/, "")} <span className="text-white/40">{k.u}</span>
              </span>
              <span className="relative block h-3" style={{ opacity: tendencia ? 0.6 : 1 }}>
                <span aria-hidden className="absolute -inset-y-1 left-1/2 block w-px" style={{ background: "rgb(var(--rmcf-ink-rgb) / .45)" }} />
                {!sinPct && d != null && <span className="absolute inset-y-0 block rounded-sm" style={{ width: `${w}%`, left: d >= 0 ? "50%" : `${50 - w}%`, background: TINTA_DIF }} />}
              </span>
              <span className="text-right font-semibold tabular-nums text-white">{sinPct || d == null ? "" : signoPct(d)}</span>
              <span className="col-span-3 text-[11px] tabular-nums text-white/55 sm:col-span-1">
                {fmt(va, k.dec)} frente a {fmt(vb, k.dec)}
                {pc != null ? ` · percentil ${pc}` : ""}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* Frente a su puesto: su cifra, la media del puesto, la mitad central (p25-p75), su percentil y la base. */
function TablaPuesto({ a, ref_, nombrePuesto }: { a: JugadorResumen; ref_: RefB; nombrePuesto: string }) {
  const filas = [...KPI, ...PICOS].map((k) => {
    const xs = ref_.pob.map(k.v).filter((x): x is number => x != null);
    const va = k.v(a);
    return { k, va, media: mediaDe(xs), p25: cuantil(xs, 0.25), p75: cuantil(xs, 0.75), pc: percentil(va, xs), n: xs.length };
  });
  const caidas = ref_.pob.map(caidaUltimo).filter((x): x is number => x != null);
  const ca = caidaUltimo(a);
  return (
    <section className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-4" aria-label="Frente a su puesto">
      <h3 className="text-sm font-semibold text-white">Frente a los {nombrePuesto}s de la temporada</h3>
      <p className="mt-0.5 text-xs text-white/55">
        Percentil: qué parte de las apariciones de su puesto queda por debajo (50, en la mitad). Mitad central: del percentil 25 al 75.{ref_.tendencia ? ` Con menos de ${MIN_PUESTO} apariciones, tendencia (criterio de partida, ajustable).` : ""}
      </p>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[440px] border-collapse text-xs">
          <thead>
            <tr className="border-b border-white/10 text-left text-white/55">
              <th className="sticky left-0 bg-[#121820] py-1.5 pr-2 font-medium">Cifra</th>
              <th className="px-2 py-1.5 text-right font-medium">Él</th>
              <th className="px-2 py-1.5 text-right font-medium">Media del puesto</th>
              <th className="px-2 py-1.5 text-right font-medium">Mitad central</th>
              <th className="px-2 py-1.5 text-right font-medium">Percentil</th>
              <th className="px-2 py-1.5 text-right font-medium">n</th>
            </tr>
          </thead>
          <tbody>
            {filas.map(({ k, va, media, p25, p75, pc, n }) => (
              <tr key={k.k} className="border-b border-white/5">
                <td className="sticky left-0 bg-[#121820] py-1.5 pr-2 text-white/80">
                  {k.t.replace(/ \(.*\)$/, "")} <span className="text-white/40">{k.u}</span>
                </td>
                <td className="px-2 py-1.5 text-right font-semibold tabular-nums text-white">{fmt(va, k.dec)}</td>
                <td className="px-2 py-1.5 text-right tabular-nums text-white/75">{fmt(media, k.dec)}</td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-white/60">{p25 != null && p75 != null ? `${fmt(p25, k.dec)}-${fmt(p75, k.dec)}` : ""}</td>
                <td className="px-2 py-1.5 text-right font-semibold tabular-nums text-white">{pc != null ? pc : ""}</td>
                <td className="px-2 py-1.5 text-right tabular-nums text-white/50">{n}</td>
              </tr>
            ))}
            {caidas.length > 0 && (
              <tr className="border-b border-white/5">
                <td className="sticky left-0 bg-[#121820] py-1.5 pr-2 text-white/80">
                  Caída del último cuarto <span className="text-white/40">%</span>
                </td>
                <td className="px-2 py-1.5 text-right font-semibold tabular-nums text-white">{ca != null ? signoPct(ca) : ""}</td>
                <td className="px-2 py-1.5 text-right tabular-nums text-white/75">{signoPct(mediaDe(caidas)!)}</td>
                <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums text-white/60">
                  {fmt(cuantil(caidas, 0.25))}-{fmt(cuantil(caidas, 0.75))} %
                </td>
                <td className="px-2 py-1.5 text-right tabular-nums text-white/50" title="En la caída no se da percentil: menos negativo no es mejor ni peor por sí solo." />
                <td className="px-2 py-1.5 text-right tabular-nums text-white/50">{caidas.length}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[11px] text-white/45">Del índice de la temporada (un resumen por jugador y partido); por minuto o por 90′, así los minutos no cuentan. La caída: m/min de 75-90′+ frente a 0-15′, sólo de quien estuvo en los dos.</p>
    </section>
  );
}

/* La caída del último cuarto de hora: la suya hoy frente a la de B (media de los partidos de B en los que estuvo en los dos tramos). */
/* Con menos de esto de diferencia, «igual que de costumbre» (criterio de partida del área, ajustable: la mitad del 10 % con el que «se cae» un jugador). */
const CAIDA_IGUAL_PTS = 5;
const puntos = (x: number) => {
  const n = Math.round(Math.abs(x));
  return `${fmt(n)} ${n === 1 ? "punto" : "puntos"}`;
};
function FilaCaida({ a, pob, comoB }: { a: JugadorResumen; pob: JugadorResumen[]; comoB: string }) {
  const ca = caidaUltimo(a);
  const cs = pob.map(caidaUltimo).filter((x): x is number => x != null);
  const cb = mediaDe(cs);
  if (ca == null && cb == null) return null;
  const t0 = a.tramos?.[0];
  const t5 = a.tramos?.[TRAMOS_15.length - 1];
  return (
    <p className="mt-3 text-xs text-white/70">
      <b className="text-white/85">Caída del último cuarto de hora</b> (m/min de {TRAMOS_15[TRAMOS_15.length - 1][3]} frente a {TRAMOS_15[0][3]}): A{" "}
      {ca != null && t0 && t5 ? (
        <>
          <b className="tabular-nums text-white">{signoPct(ca)}</b> ({fmt(t5.mMin)} frente a {fmt(t0.mMin)}, en {fmt(t5.min)}′ y {fmt(t0.min)}′)
        </>
      ) : (
        "no estuvo en los dos tramos"
      )}
      {" · "}B{" "}
      {cb != null ? (
        <>
          <b className="tabular-nums text-white">{signoPct(cb)}</b> ({cs.length === 1 ? "1 partido" : `media de ${cs.length} partidos`} con los dos tramos)
        </>
      ) : (
        "sin los dos tramos"
      )}
      {ca != null && cb != null ? ` · ${Math.round(Math.abs(ca - cb)) === 0 ? "la misma" : `${puntos(ca - cb)} ${ca - cb > 0 ? "más" : "menos"}`}` : ""}
      {ca != null && cb != null ? (
        <b className="text-white/85" title={`Igual: menos de ${CAIDA_IGUAL_PTS} puntos de diferencia (criterio de partida, ajustable)`}>
          {" → "}
          {Math.abs(ca - cb) < CAIDA_IGUAL_PTS ? `${ca < 0 ? "se cae" : "aguanta"} igual que ${comoB}` : ca < cb ? `se cae más que ${comoB}` : `aguanta mejor que ${comoB}`}
        </b>
      ) : null}
      .
    </p>
  );
}

function CompararEquipo({ p, todos }: { p: PartidoCondicional; todos: FilaIndice[] }) {
  const [modo, setModo] = useState<"media" | "jornada">("media");
  const otras = todos.filter((f) => f.partido !== p.partido);
  /* La media por defecto: la de refEquipo, los otros partidos con resumen (el abierto nunca entra en su referencia). */
  const deRef = otrosConResumen(todos, p.partido).map((f) => f.partido);
  const ref = refEquipo(todos, p.partido, (c) => c.mMin);
  const [otra, setOtra] = useState(otras[0]?.partido ?? "");
  const [marcadas, setMarcadas] = useState<string[] | null>(null);
  const media = marcadas ?? deRef;
  const esDefecto = mismoConjunto(media, deRef);
  const { porId, cargando } = useJornadas(p, modo === "jornada" ? [otra] : media);
  const filaDe = (id: string) => todos.find((f) => f.partido === id);
  const perA = perfilEquipo([p]);
  /* Titular y barras del equipo, del índice (un cálculo para los dos y para «Partido» en «Métrica a métrica»). */
  const cA = (filaDe(p.partido) as FilaC | undefined)?.comparativa;
  const filasB = (modo === "jornada" ? [otra] : media).map((id) => (filaDe(id) as FilaC | undefined)?.comparativa).filter((x): x is ResumenComparativa => Boolean(x));
  const filasEq: FilaKpi[] =
    cA && filasB.length
      ? KPI_EQ.map((k) => {
          const va = k.v(cA);
          /* La referencia por defecto, literal de refEquipo (la de Equipo y el Post). */
          const vb = modo === "media" && esDefecto ? (refEquipo(todos, p.partido, k.v)?.media ?? null) : mediaDe(filasB.map(k.v));
          return { k, va, vb, d: difPct(va, vb) };
        })
      : [];
  const fijasEq: Fijas | undefined = cA && filasEq.length
    ? {
        ...Object.fromEntries(filasEq.filter((f) => f.k.k !== "accDec").map((f) => [f.k.k, { va: f.va, vb: f.vb }])),
        acc: { va: cA.acc10 * 9, vb: modo === "media" && esDefecto ? (refEquipo(todos, p.partido, (c) => c.acc10 * 9)?.media ?? null) : mediaDe(filasB.map((c) => c.acc10 * 9)) },
        dec: { va: cA.dec10 * 9, vb: modo === "media" && esDefecto ? (refEquipo(todos, p.partido, (c) => c.dec10 * 9)?.media ?? null) : mediaDe(filasB.map((c) => c.dec10 * 9)) },
      }
    : undefined;
  const textoEq = modo === "jornada" ? `frente a ${etiquetaJ(filaDe(otra) ?? { jornada: null, rival: "la otra jornada" })}` : esDefecto && ref ? textoRefEquipo(ref) : `frente a la media de ${filasB.length} ${filasB.length === 1 ? "partido marcado" : "partidos marcados"}`;
  const tendEq = modo === "media" && filasB.length < MIN_REF_PARTIDOS;
  const a: Lado = { titulo: `${etiquetaJ(filaDe(p.partido) ?? p)}`, sub: `${fmt(p.equipo.enJuegoMin, 1)}′ en juego · ${p.jugadores.filter(deCampo).length} de campo con GPS fiable`, per: perA };
  let b: Lado;
  let frente = "la otra jornada";
  if (modo === "jornada") {
    const d = porId.get(otra);
    b = {
      titulo: d ? etiquetaJ(filaDe(otra) ?? d) : "Otra jornada",
      sub: d ? `${fmt(d.equipo.enJuegoMin, 1)}′ en juego · ${d.jugadores.filter(deCampo).length} de campo con GPS fiable` : "",
      per: d ? perfilEquipo([d]) : null,
      vacio: !otras.length ? "Es la única jornada con GPS: aún no hay con qué comparar" : !d ? (cargando ? "Cargando…" : "No se encuentra esa jornada") : undefined,
    };
  } else {
    const docs = media.map((id) => porId.get(id)).filter((x): x is PartidoCondicional => Boolean(x));
    const per = perfilEquipo(docs);
    frente = esDefecto && ref ? textoRefEquipo(ref).replace(/^frente a /, "") : `la media de las ${media.length} jornadas marcadas`;
    b = {
      media: true,
      titulo: "Media de la temporada",
      sub: per.jornadas ? `${esDefecto && ref ? textoRefEquipo(ref).replace(/^frente a la m/, "M") : `${per.jornadas} ${per.jornadas === 1 ? "jornada marcada" : "jornadas marcadas"}`} · ${fmt(per.enJuego / per.jornadas, 1)}′ en juego por partido` : "",
      per: per.jornadas ? per : null,
      vacio: !otras.length ? "Es la única jornada con GPS: aún no hay media con la que comparar" : !media.length ? "Marca al menos una jornada" : cargando && !per.jornadas ? "Cargando…" : undefined,
    };
  }
  return (
    <div className="space-y-4">
      {/* Como en «Un jugador»: la conclusión y sus barras, arriba (jueces, 16/12/2026). */}
      {filasEq.length > 0 && <TitularEquipo nombre="El equipo" filas={filasEq} texto={textoEq} tendencia={tendEq} banda={modo === "media" && esDefecto ? (k) => refEquipo(todos, p.partido, KPI_EQ.find((x) => x.k === k)!.v) : null} />}
      <div className="grid min-w-0 gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:grid-cols-2 sm:p-4">
        <div className="flex min-w-0 flex-col gap-1 text-xs text-white/55">
          {etiquetaJ(filaDe(p.partido) ?? p)} frente a
          <Chips valor={modo} onCambia={setModo} etiqueta="Frente a" opciones={[{ k: "media", t: "La media" }, { k: "jornada", t: "Otra jornada" }]} />
        </div>
        {modo === "jornada" && otras.length > 0 && (
          <label className="flex min-w-0 flex-col gap-1 text-xs text-white/55">
            La otra jornada
            <select value={otra} onChange={(e) => setOtra(e.target.value)} className="min-h-[40px] w-full min-w-0 rounded-lg border border-white/10 bg-[#0B0F14] px-2 text-sm text-white">
              {otras.map((f) => (
                <option key={f.partido} value={f.partido}>
                  {etiquetaJ(f)}
                </option>
              ))}
            </select>
          </label>
        )}
        {modo === "media" && otras.length > 0 && (
          <ElegirJornadas
            filas={otras}
            marcadas={media}
            onCambia={setMarcadas}
            atajos={[{ t: "Todas (sin el abierto)", ids: deRef }, ...[3, 5].filter((n) => deRef.length > n).map((n) => ({ t: `Últimas ${n}`, ids: deRef.slice(0, n) }))]}
            pie="Por defecto, la referencia de toda el área: los otros partidos con GPS, sin el abierto; cada partido pesa lo mismo."
          />
        )}
      </div>
      {filasEq.length > 0 && <BarrasDiferencia titulo={`Diferencia de ${etiquetaJ(filaDe(p.partido) ?? p)}, cifra a cifra (por jugador de campo)`} filas={filasEq} sinPct={false} tendencia={tendEq} />}
      <Comparacion a={a} b={b} quien="El equipo" frente={frente} equipo fijas={fijasEq} sinLectura={filasEq.length > 0} />
      {a.per && b.per && <RepartoFases a={a} b={b} />}
    </div>
  );
}

/* Las jornadas que entran en la media, con sus atajos. El índice va de la más reciente a la más antigua. */
function ElegirJornadas({ filas, marcadas, onCambia, minutos, atajos, pie }: { filas: FilaIndice[]; marcadas: string[]; onCambia: (x: string[]) => void; minutos?: (f: FilaIndice) => number | undefined; atajos: { t: string; ids: string[] }[]; pie?: string }) {
  const cambia = (id: string) => onCambia(marcadas.includes(id) ? marcadas.filter((x) => x !== id) : [...marcadas, id]);
  return (
    <div className="flex min-w-0 flex-col gap-1.5 text-xs text-white/55 sm:col-span-2">
      <span>
        Jornadas en la media ({marcadas.length} de {filas.length}):
        {atajos.map((x) => (
          <button key={x.t} type="button" aria-pressed={mismoConjunto(marcadas, x.ids)} className={`ml-2 underline-offset-2 hover:underline ${mismoConjunto(marcadas, x.ids) ? "font-semibold text-white" : "text-[#C8A96B]"}`} onClick={() => onCambia(x.ids)}>
            {x.t}
          </button>
        ))}
      </span>
      <div className="flex flex-wrap gap-1.5">
        {filas.map((f) => {
          const on = marcadas.includes(f.partido);
          const mins = minutos?.(f);
          const breve = mins != null && mins < MIN_CORTO;
          return (
            <button
              key={f.partido}
              type="button"
              aria-pressed={on}
              onClick={() => cambia(f.partido)}
              title={breve ? `Entrada corta (${fmt(mins)}′): infla el m/min; sólo entra a mano` : undefined}
              className={`min-h-[34px] rounded-full border px-3 text-xs ${breve ? "border-dashed" : ""} ${on ? "border-[#C8A96B]/60 bg-[#C8A96B]/15 text-white" : "border-white/10 text-white/55 hover:border-white/25"}`}
            >
              {etiquetaJ(f)}
              {mins != null ? <span className="tabular-nums"> · {fmt(mins)}′</span> : null}
            </button>
          );
        })}
      </div>
      {pie && <span className="text-[11px] text-white/45">{pie}</span>}
    </div>
  );
}

function Chips<T extends string>({ valor, onCambia, opciones, etiqueta }: { valor: T; onCambia: (v: T) => void; opciones: { k: T; t: string }[]; etiqueta: string }) {
  return (
    <div role="radiogroup" aria-label={etiqueta} className="flex flex-wrap gap-1.5">
      {opciones.map((o) => (
        <button
          key={o.k}
          type="button"
          role="radio"
          aria-checked={valor === o.k}
          onClick={() => onCambia(o.k)}
          className={`min-h-[34px] rounded-full border px-3 text-xs font-medium ${valor === o.k ? "border-[#C8A96B]/60 bg-[#C8A96B]/15 text-white" : "border-white/10 text-white/60 hover:border-white/25"}`}
        >
          {o.t}
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  LA COMPARACIÓN                                                     */
/* ------------------------------------------------------------------ */

/* La diferencia, en tinta neutra (no el azul/naranja de A y B): el signo da el sentido y la intensidad, cuánto se separa. */
const TINTA_DIF = "rgb(var(--rmcf-ink-rgb) / .85)";
const fondoDif = (d: number | null, tenue = false) => (d == null || tenue ? "transparent" : `rgb(var(--rmcf-ink-rgb) / ${(0.05 + Math.min(0.2, Math.abs(d) / 250)).toFixed(3)})`);

function LeyendaDif({ className = "" }: { className?: string }) {
  return (
    <p className={`text-xs text-white/55 ${className}`}>
      Diferencia = (A − B) / B, en gris: <b className="text-white/75">+</b> A hace más, <b className="text-white/75">−</b> A hace menos; más oscuro, más se separa. Más no es siempre mejor. <span className="text-white/45">Con menos de {MIN_MOMENTO_FIRME}′ en un lado, sin porcentaje: las dos cifras y los minutos («11,3 frente a 4,0 en 8′»).</span>
    </p>
  );
}

function Comparacion({ a, b, quien, frente, equipo = false, sinLectura = false, extra, fijas }: { a: Lado; b: Lado; quien: string; frente: string; equipo?: boolean; sinLectura?: boolean; extra?: ReactNode; fijas?: Fijas }) {
  const [mom, setMom] = useState<ClaveMomento>("total");
  const listo = a.per && b.per;
  const sA = a.per?.momentos[mom];
  const sB = b.per?.momentos[mom];
  const conMuestra = (s?: Suma) => Boolean(s && s.min >= MIN_COMPARA);
  /* Los momentos que no se comparan: menos de 2′ en cualquiera de los dos lados. */
  const sinMuestra = listo ? MOMENTOS.filter(({ k }) => !conMuestra(a.per!.momentos[k]) || !conMuestra(b.per!.momentos[k])) : [];
  /* Una media de menos de 3 jornadas es tendencia (jueces, 07/12/2026, tarde). */
  const nB = b.per?.jornadas ?? 0;
  const tendenciaB = Boolean(b.media && nB > 0 && nB < MIN_JORNADAS_MEDIA);
  const baseB = b.media && nB ? `media de ${nB} ${nB === 1 ? "jornada" : "jornadas"}` : "";
  const cortoMom = Boolean(sA && sB && (sA.min < MIN_MOMENTO_FIRME || sB.min < MIN_MOMENTO_FIRME));
  /* Con B de pocas jornadas, todo es tendencia (segunda ronda de jueces). */
  const tenueMom = cortoMom || tendenciaB;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        {/* A, alineada a la derecha en escritorio (como su barra): la píldora flotante de avisos del layout, abajo a la izquierda, no le tapa el nombre. */}
        <Tarjeta lado={a} color={MAS} letra="A" derecha />
        <Tarjeta lado={b} color={MENOS} letra="B" aviso={tendenciaB ? `tendencia · ${nB} ${nB === 1 ? "jornada" : "jornadas"}` : undefined} />
      </div>
      {!listo ? (
        <p className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-white/65">{a.vacio ?? b.vacio ?? "Cargando…"}</p>
      ) : (
        <>
          {!sinLectura && <Lectura a={a.per!} b={b.per!} quien={quien} frente={frente} equipo={equipo} tendencia={tendenciaB} baseB={baseB} />}
          {/* Los 10 momentos, plegados (jueces, 16/12/2026: «unas 30 cifras antes de ver el mensaje»). */}
          <details className="group rounded-2xl border border-white/10 bg-white/[0.02]">
            <summary className="flex min-h-[44px] cursor-pointer items-center px-3 text-sm font-semibold text-white sm:px-4">Los 10 momentos del juego, uno a uno <span className="ml-1.5 text-white/50 group-open:rotate-180">▾</span></summary>
            <PerfilMomentos a={a.per!} b={b.per!} actual={mom} elige={setMom} tendenciaB={tendenciaB} baseB={baseB} jugadas={a.jugadas} />
          </details>
          <QueHacemos a={a.per!} b={b.per!} quien={quien} tendenciaB={tendenciaB} baseB={baseB} />
          <section className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-4" aria-label="Métrica a métrica">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-white">Métrica a métrica · {nombreMomento(mom)}</h3>
              <span className="text-xs text-white/55">
                A {fmt(sA?.min, 1)}′ · B {fmt(sB?.min, 1)}′{baseB ? ` (${baseB})` : ""}{equipo ? " (minutos de jugador)" : ""}
              </span>
            </div>
            <div className="mt-2">
              <Chips valor={mom} onCambia={setMom} etiqueta="Momento" opciones={MOMENTOS.map((m) => ({ k: m.k, t: m.t }))} />
            </div>
            {conMuestra(sA) && conMuestra(sB) ? (
              <>
                <p className="mt-2 text-xs text-white/55">
                  B siempre a media barra; la raya del lado de A marca ese mismo nivel: si la barra de A la pasa, A hace más.
                  {cortoMom ? ` Menos de ${MIN_MOMENTO_FIRME}′ en un lado (A ${fmt(sA?.min)}′, B ${fmt(sB?.min)}′): sin porcentaje, sólo las cifras de cada lado (tendencia).` : tendenciaB ? ` Tendencia: B es la ${baseB}.` : ""}
                </p>
                <ul className="mt-2 space-y-2.5">
                  {METRICAS.map((m) => {
                    /* En «Partido», las del titular salen de su mismo cálculo: una cifra, un valor. */
                    const fija = mom === "total" ? fijas?.[m.k] : undefined;
                    return <Barras key={m.k} t={m.t} u={m.u} dec={m.dec} va={fija ? fija.va : m.valor(sA!)} vb={fija ? fija.vb : m.valor(sB!)} pieA={m.abs?.(sA!)} pieB={m.abs?.(sB!)} tenue={tenueMom} sinPct={cortoMom} />;
                  })}
                </ul>
                {mom === "total" && extra}
              </>
            ) : (
              <p className="mt-3 text-sm text-white/60">En «{nombreMomento(mom)}» hay menos de {MIN_COMPARA}′ en un lado ({fmt(sA?.min, 1)}′ frente a {fmt(sB?.min, 1)}′): no se compara.</p>
            )}
          </section>
          <section className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-4" aria-label="Acciones por 90 minutos">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold text-white">Acciones por 90′{equipo ? " (por jugador de campo)" : ""}</h3>
              <span className="text-xs text-white/55">
                A {fmt(a.per!.minAcc)}′ · B {fmt(b.per!.minAcc)}′{baseB ? ` (${baseB})` : ""}
              </span>
            </div>
            {a.per!.minAcc >= MIN_COMPARA && b.per!.minAcc >= MIN_COMPARA ? (
              <>
                <p className="mt-2 text-xs text-white/55">
                  Al lado de cada tasa, cuántas hizo cada uno{b.media && nB > 1 ? " (B, sumadas sus jornadas)" : ""}. Con menos de {MIN_ACCIONES} entre los dos, sin porcentaje.{tendenciaB ? ` Tendencia: B es la ${baseB}.` : ""}
                </p>
                <ul className="mt-2 space-y-2.5">
                  {ACC.map((k) => {
                    const ka = a.per!.acciones[k];
                    const kb = b.per!.acciones[k];
                    return (
                      <Barras
                        key={k}
                        t={ACC_T[k]}
                        u="por 90′"
                        dec={1}
                        va={(ka / a.per!.minAcc) * 90}
                        vb={(kb / b.per!.minAcc) * 90}
                        cuenta={`${fmt(ka)} frente a ${fmt(kb)}`}
                        sinPct={ka + kb < MIN_ACCIONES}
                        tenue={tendenciaB}
                      />
                    );
                  })}
                </ul>
              </>
            ) : (
              <p className="mt-3 text-sm text-white/60">Menos de {MIN_COMPARA}′ en un lado: no se compara.</p>
            )}
          </section>
          {sinMuestra.length > 0 && (
            <p className="text-xs text-white/55">
              Sin comparar (menos de {MIN_COMPARA}′ en un lado): {sinMuestra.map((m) => `${m.t} (${fmt(a.per!.momentos[m.k]?.min, 1)}′ / ${fmt(b.per!.momentos[m.k]?.min, 1)}′)`).join(", ")}. Un GPS no fiable no entra nunca.
            </p>
          )}
          <p className="text-xs text-white/45">
            Todo por minuto o por 90′. {COMO_MEDIA} La velocidad punta, la media de sus puntas. Diferencia = (A − B) / B, en gris: el azul y el naranja son sólo A y B.
          </p>
        </>
      )}
    </div>
  );
}

function Tarjeta({ lado, color, letra, aviso, derecha = false }: { lado: Lado; color: string; letra: string; aviso?: string; derecha?: boolean }) {
  return (
    <div className={`min-w-0 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 ${derecha ? "md:text-right" : ""}`} style={{ borderTopColor: color, borderTopWidth: 3 }}>
      <p className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-semibold uppercase tracking-[0.14em] ${derecha ? "md:justify-end" : ""}`} style={{ color }}>
        {letra}
        {aviso && <span className="rounded-full border border-white/15 px-1.5 py-px text-[10.5px] normal-case tracking-normal text-white/65">{aviso}</span>}
      </p>
      <p className="truncate text-sm font-semibold text-white" title={lado.titulo}>
        {lado.titulo}
      </p>
      <p className="text-xs text-white/55">{lado.sub}</p>
      {/* Ficha y seguimiento con el jugador ya elegido (jueces, 07/12/2026, tarde). */}
      {lado.jugador && <EnlacesJugador jugador={lado.jugador} destinos={["ficha", "seguimiento"]} className={`mt-1.5 ${derecha ? "md:justify-end" : ""}`} />}
    </div>
  );
}

/*
| Barras enfrentadas: A hacia la izquierda, B hacia la derecha. B siempre a
| media barra y A en proporción (A = B × su cociente, hasta la barra entera);
| en el lado de A, una raya común al nivel de B. Sin B (cero), escala propia.
*/
function Barras({ t, u, dec, va, vb, pieA, pieB, tenue = false, cuenta, sinPct = false }: { t: string; u: string; dec: number; va: number | null; vb: number | null; pieA?: string; pieB?: string; tenue?: boolean; cuenta?: string; sinPct?: boolean }) {
  const d = difPct(va, vb);
  const conBase = vb != null && vb > 0 && va != null;
  const max = Math.max(va ?? 0, vb ?? 0) || 1;
  const wA = conBase ? Math.min(100, ((va ?? 0) / vb) * 50) : ((va ?? 0) / max) * 90;
  const wB = conBase ? 50 : ((vb ?? 0) / max) * 90;
  const pastilla = d == null || sinPct ? "" : Math.abs(d) < 0.5 ? "=" : signo(d);
  return (
    <li className="min-w-0" style={tenue ? { opacity: 0.6 } : undefined}>
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="min-w-0 text-white/75" title={t}>
          {t} <span className="text-white/45">({u})</span>
          {cuenta && <span className="ml-1.5 whitespace-nowrap tabular-nums text-white/60">· {cuenta}</span>}
        </span>
        {pastilla && (
          <span className="shrink-0 rounded-full px-1.5 font-semibold tabular-nums" style={{ color: TINTA_DIF, background: fondoDif(d, tenue) }}>
            {pastilla}
          </span>
        )}
      </div>
      <div className="mt-1 grid grid-cols-[2.6rem_minmax(0,1fr)_minmax(0,1fr)_2.6rem] items-center gap-1.5">
        <span className="text-right text-xs font-semibold tabular-nums text-white" title={pieA}>
          {fmt(va, dec)}
        </span>
        <span className="relative block h-2.5">
          <span className="absolute inset-y-0 right-0 block rounded-l-full" style={{ width: `${wA}%`, background: MAS }} />
          {conBase && <span aria-hidden className="absolute -inset-y-1 block w-px" style={{ right: "50%", background: "rgb(var(--rmcf-ink-rgb) / .55)" }} />}
        </span>
        <span className="relative block h-2.5">
          <span className="absolute inset-y-0 left-0 block rounded-r-full" style={{ width: `${wB}%`, background: MENOS, opacity: 0.85 }} />
        </span>
        <span className="text-xs font-semibold tabular-nums text-white" title={pieB}>
          {fmt(vb, dec)}
        </span>
      </div>
    </li>
  );
}

/*
| El perfil por momentos: m/min y HSR/min de A frente a B en cada momento,
| con la diferencia y, debajo, las cifras de A y de B. Con menos de 10′ en un
| lado (o B de pocas jornadas), atenuado y «tendencia»; el HSR, también si en
| un momento corto un lado baja de 8 m/min. Tocando uno, se ve métrica a
| métrica; «ver sus jugadas» abre la pestaña Jugadas con A y esa fase.
*/
/* corto: menos de 10′ en un lado; entonces sin %, con la base («11,3 frente a 4,0 en 8′»). */
type CeldaMomento = { d: number | null; va: number; vb: number; dec: number; tenue: boolean; corto?: boolean; minCorto?: number };

function filaMomento(a: Perfil, b: Perfil, k: ClaveMomento, tendenciaB: boolean) {
  const sa = a.momentos[k];
  const sb = b.momentos[k];
  const ok = Boolean(sa && sb && sa.min >= MIN_COMPARA && sb.min >= MIN_COMPARA);
  const corto = ok && (sa!.min < MIN_MOMENTO_FIRME || sb!.min < MIN_MOMENTO_FIRME);
  const tenue = corto || (ok && tendenciaB);
  if (!ok) return { ok, corto, tenue, m: null, h: null, sa, sb };
  const hA = sa!.hsr / sa!.min;
  const hB = sb!.hsr / sb!.min;
  const hsrBajo = (sa!.min < MIN_MOMENTO_HSR || sb!.min < MIN_MOMENTO_HSR) && (hA < HSR_BAJO || hB < HSR_BAJO);
  const minCorto = Math.min(sa!.min, sb!.min);
  const m: CeldaMomento = { d: difPct(sa!.m / sa!.min, sb!.m / sb!.min), va: sa!.m / sa!.min, vb: sb!.m / sb!.min, dec: 0, tenue, corto, minCorto };
  const h: CeldaMomento = { d: difPct(hA, hB), va: hA, vb: hB, dec: 1, tenue: tenue || hsrBajo, corto, minCorto };
  return { ok, corto, tenue, m, h, sa, sb };
}

function PerfilMomentos({ a, b, actual, elige, tendenciaB, baseB, jugadas }: { a: Perfil; b: Perfil; actual: ClaveMomento; elige: (k: ClaveMomento) => void; tendenciaB: boolean; baseB: string; jugadas?: { partido: string; quien: string } }) {
  const celda = (x: CeldaMomento | null, k: ClaveMomento) => {
    if (!x) return <span className="block text-center text-[11px] text-white/40">sin muestra</span>;
    const { d, tenue } = x;
    if (x.corto)
      return (
        <button type="button" onClick={() => elige(k)} className="block w-full rounded-md px-1 py-0.5 text-center" style={{ opacity: 0.75 }} title={`Menos de ${MIN_MOMENTO_FIRME}′ en un lado: sin porcentaje`}>
          <span className="block text-[10.5px] tabular-nums leading-tight text-white/75">
            {fmt(x.va, x.dec)} frente a {fmt(x.vb, x.dec)} en {fmt(x.minCorto)}′
          </span>
        </button>
      );
    return (
      <button type="button" onClick={() => elige(k)} className="block w-full rounded-md px-1 py-0.5 text-center" style={{ background: fondoDif(d, tenue), opacity: tenue ? 0.6 : 1 }}>
        <span className="block text-xs font-semibold tabular-nums" style={{ color: TINTA_DIF }}>
          {d == null ? "" : Math.abs(d) < 0.5 ? "=" : signo(d)}
        </span>
        <span className="block text-[10.5px] tabular-nums text-white/55">
          {fmt(x.va, x.dec)} · {fmt(x.vb, x.dec)}
        </span>
      </button>
    );
  };
  return (
    <section className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-4" aria-label="Perfil por momentos">
      <h3 className="text-sm font-semibold text-white">Perfil por momentos: A frente a B</h3>
      <p className="mt-0.5 text-xs text-white/55">Metros por minuto y HSR por minuto en cada momento: arriba la diferencia, debajo A · B. Toca uno para verlo métrica a métrica.</p>
      <LeyendaDif className="mt-1" />
      {tendenciaB && <p className="mt-1 text-xs text-white/55">Todo atenuado: B es la {baseB}, tendencia hasta tener {MIN_JORNADAS_MEDIA}.</p>}
      <div className="mt-2 grid grid-cols-[minmax(0,1fr)_5.5rem_5.5rem] items-center gap-x-2 gap-y-1 text-xs">
        <span />
        <span className="text-center text-white/50">m/min</span>
        <span className="text-center text-white/50">HSR/min</span>
        {MOMENTOS.map(({ k, t }) => {
          const f = filaMomento(a, b, k, tendenciaB);
          const fase = FASE_JUGADAS[k];
          return (
            <div key={k} className={`col-span-3 grid grid-cols-subgrid items-center rounded-lg px-1 py-0.5 ${actual === k ? "bg-white/[0.06]" : "hover:bg-white/[0.04]"}`}>
              <span className="min-w-0 text-white/80">
                <button type="button" onClick={() => elige(k)} aria-pressed={actual === k} className="block w-full min-w-0 text-left">
                  <span className="block truncate">{t}</span>
                  <span className="block text-white/40">
                    {fmt(f.sa?.min, 0)}′/{fmt(f.sb?.min, 0)}′{f.corto ? " · tendencia" : ""}
                    {/* La fila «Partido» dice su base absoluta: «B: media de 1 jornada». */}
                    {k === "total" && baseB ? ` · B: ${baseB}` : ""}
                  </span>
                </button>
                {jugadas && fase && (
                  <EnlaceVista partido={jugadas.partido} params={{ vista: "secuencias", fase, quien: jugadas.quien }} className="mt-0.5 inline-block min-h-[28px] text-[11px] text-[#C8A96B] underline-offset-2 hover:underline" title={`Sus jugadas en «${t}», en la pestaña Jugadas`}>
                    ver sus jugadas
                  </EnlaceVista>
                )}
              </span>
              {celda(f.m, k)}
              {celda(f.h, k)}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/*
| «QUÉ HACEMOS» (segunda ronda de jueces): la mayor caída FIRME de A frente a
| B (10′ o más en los dos lados, HSR no atenuado, −10 % o menos), con su cifra
| y su base, la tarea que la entrena y el botón al microciclo. Juego detenido
| no se entrena; con B de pocas jornadas, se dice que es tendencia.
*/
const TAREA: Partial<Record<ClaveMomento, string>> = {
  total: "volumen de carrera en juego reducido con espacio, contando los metros por minuto",
  conBalon: "ataque con desmarques de ruptura y apoyo a la señal",
  sinBalon: "repliegue y basculación sin balón",
  transOf: "transición tras robo: carrera de apoyo o de ruptura en los 5 s siguientes",
  transDef: "transición tras pérdida: presión o repliegue en los 5 s siguientes",
  ataqueOrg: "ataque organizado con desmarques de ruptura",
  defensaOrg: "defensa organizada: repliegue y basculación",
  abpOf: "balón parado a favor: carreras de los rematadores",
  abpDef: "balón parado en contra: carreras de vigilancia y repliegue",
};

function QueHacemos({ a, b, quien, tendenciaB, baseB }: { a: Perfil; b: Perfil; quien: string; tendenciaB: boolean; baseB: string }) {
  let peor: { k: ClaveMomento; t: string; que: "m" | "hsr"; c: CeldaMomento; minA: number; minB: number } | null = null;
  for (const { k, t } of MOMENTOS) {
    if (!TAREA[k]) continue;
    const f = filaMomento(a, b, k, false);
    if (!f.ok || f.corto) continue;
    for (const [que, c] of [
      ["m", f.m],
      ["hsr", f.h],
    ] as const) {
      if (!c || c.d == null || c.tenue || c.d > -10) continue;
      if (!peor || c.d < (peor.c.d ?? 0)) peor = { k, t, que, c, minA: f.sa!.min, minB: f.sb!.min };
    }
  }
  if (!peor) return null;
  const metrica = peor.que === "hsr" ? "HSR" : "metros";
  const contando = peor.que === "hsr" ? "contando las carreras a más de 19,8 km/h" : "contando los metros por minuto";
  const texto = `${quien} · ${peor.t}: ${metrica} ${signo(peor.c.d!)} (${fmt(peor.c.va, peor.c.dec)} frente a ${fmt(peor.c.vb, peor.c.dec)} m/min, en ${fmt(peor.minA)}′ frente a ${fmt(peor.minB)}′) → tarea de ${TAREA[peor.k]}, ${contando}${tendenciaB ? ` (tendencia: B es la ${baseB})` : ""}`;
  return (
    <Entrenar>
      <section className="min-w-0 rounded-2xl border border-[#C8A96B]/30 bg-[#C8A96B]/[0.06] p-3 sm:p-4" aria-label="Qué hacemos">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C8A96B]">Qué hacemos</p>
        <p className="mt-1 text-sm text-white/85">{texto}.</p>
        <LlevarAlMicrociclo texto={`${texto}.`} className="mt-2" />
      </section>
    </Entrenar>
  );
}

/* La línea de lectura: lo que más se separa en con balón, sin balón y HSR, con su base; con una media de menos de 3 jornadas, como tendencia. */
function Lectura({ a, b, quien, frente, equipo, tendencia, baseB }: { a: Perfil; b: Perfil; quien: string; frente: string; equipo: boolean; tendencia: boolean; baseB: string }) {
  const d = (k: ClaveMomento, campo: "m" | "hsr") => {
    const sa = a.momentos[k];
    const sb = b.momentos[k];
    return sa && sb && sa.min >= MIN_COMPARA && sb.min >= MIN_COMPARA ? difPct(sa[campo] / sa.min, sb[campo] / sb.min) : null;
  };
  /* Un momento con menos de 10′ en un lado no entra en la frase. */
  const firme = (k: ClaveMomento) => (a.momentos[k]?.min ?? 0) >= MIN_MOMENTO_FIRME && (b.momentos[k]?.min ?? 0) >= MIN_MOMENTO_FIRME;
  const total = d("total", "m");
  const sin = firme("sinBalon") ? d("sinBalon", "m") : null;
  const con = firme("conBalon") ? d("conBalon", "m") : null;
  const hsr = d("total", "hsr");
  const partes: string[] = [];
  const dicho = (x: number) => (Math.abs(x) < 3 ? "lo mismo" : `un ${fmt(Math.abs(x))} % ${x > 0 ? "más" : "menos"}`);
  /* La base: minutos de A frente a minutos de B (por partido si es media) y de cuántas jornadas. */
  const minA = a.momentos.total?.min ?? 0;
  const minB = (b.momentos.total?.min ?? 0) / Math.max(1, b.jornadas);
  const base = `${fmt(minA)}′ frente a ${fmt(minB)}′${baseB ? ` de ${baseB.replace(/^media de /, "")}` : ""}${equipo ? " (minutos de jugador)" : ""}`;
  if (total != null) partes.push(`${quien} ${equipo ? "corrió (por jugador)" : "corrió"} ${dicho(total)} por minuto que ${frente} (${base})`);
  if (sin != null && con != null) partes.push(`sin balón ${Math.abs(sin) < 3 ? "igual" : signo(sin)}; con balón ${Math.abs(con) < 3 ? "igual" : signo(con)}`);
  if (hsr != null) partes.push(`HSR ${Math.abs(hsr) < 3 ? "igual" : signo(hsr)}`);
  if (!partes.length) return null;
  return (
    <p className="rounded-xl border border-[#C8A96B]/30 bg-[#C8A96B]/[0.07] px-3 py-2 text-sm font-medium text-white">
      {tendencia && <span className="mr-1.5 rounded-full border border-white/20 px-1.5 py-px text-[11px] font-semibold text-white/70">Tendencia</span>}
      {partes.join(" · ")}.
      {tendencia && <span className="font-normal text-white/65"> Con menos de {MIN_JORNADAS_MEDIA} jornadas en la media, es una pista, no una conclusión.</span>}
    </p>
  );
}

/* El reparto del tiempo por fases (equipo): minutos y % del balón en juego, A encima de B. */
const FASES: { k: ClaveMomento; t: string; c: string }[] = [
  { k: "ataqueOrg", t: "Ataque org.", c: "#4F8FE8" },
  { k: "transOf", t: "Tras robar", c: MEJOR },
  { k: "abpOf", t: "ABP a favor", c: "#8E7CF0" },
  { k: "defensaOrg", t: "Defensa org.", c: PEOR },
  { k: "transDef", t: "Tras perder", c: "#E5484D" },
  { k: "abpDef", t: "ABP en contra", c: "#C46BD0" },
];
function RepartoFases({ a, b }: { a: Lado; b: Lado }) {
  const fila = (l: Lado) => {
    const per = l.per!;
    const n = Math.max(1, per.jornadas);
    const mins = FASES.map((f) => (per.fases[f.k] ?? 0) / n);
    const tot = mins.reduce((x, y) => x + y, 0) || 1;
    return { mins, tot, enJuego: per.enJuego / n };
  };
  const fa = fila(a);
  const fb = fila(b);
  return (
    <section className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-4" aria-label="Reparto del tiempo por fases">
      <h3 className="text-sm font-semibold text-white">Reparto del tiempo por fases</h3>
      <p className="mt-0.5 text-xs text-white/55">
        Balón en juego: A {fmt(fa.enJuego, 1)}′ · B {fmt(fb.enJuego, 1)}′{b.per!.jornadas > 1 ? " (media por partido)" : ""}. % de las seis fases.
      </p>
      {[
        ["A", fa],
        ["B", fb],
      ].map(([letra, f]) => {
        const x = f as typeof fa;
        return (
          <div key={letra as string} className="mt-2 flex items-center gap-2">
            <span className="w-4 shrink-0 text-xs font-semibold text-white/70">{letra as string}</span>
            <div className="flex h-4 min-w-0 flex-1 overflow-hidden rounded-full">
              {x.mins.map((m, i) => (
                <span key={FASES[i].k} style={{ width: `${(m / x.tot) * 100}%`, background: FASES[i].c }} title={`${FASES[i].t}: ${fmt(m, 1)}′ (${fmt((m / x.tot) * 100)} %)`} />
              ))}
            </div>
          </div>
        );
      })}
      <ul className="mt-3 grid grid-cols-1 gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
        {FASES.map((f, i) => {
          const pa = (fa.mins[i] / fa.tot) * 100;
          const pb = (fb.mins[i] / fb.tot) * 100;
          const dp = pa - pb;
          return (
            <li key={f.k} className="flex min-w-0 items-center gap-1.5">
              <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: f.c }} aria-hidden />
              <span className="min-w-0 flex-1 truncate text-white/75">{f.t}</span>
              <span className="shrink-0 tabular-nums text-white/70">
                {fmt(fa.mins[i], 1)}′ ({fmt(pa)} %) · {fmt(fb.mins[i], 1)}′ ({fmt(pb)} %)
              </span>
              <span className="w-12 shrink-0 text-right font-semibold tabular-nums" style={{ color: Math.abs(dp) < 1 ? "rgb(var(--rmcf-ink-rgb) / .55)" : TINTA_DIF }}>
                {Math.abs(dp) < 0.5 ? "=" : `${dp > 0 ? "+" : "−"}${fmt(Math.abs(dp))} pt`}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
