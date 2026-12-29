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
|   sus 3 últimos partidos de 45′ o más antes del abierto (refJugador,
|   lib/condicional-referencia.ts; desde el 29/12/2026, antes todos los demás)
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
| - Equipo: la media por defecto, los 3 últimos partidos con GPS antes del abierto
|   (refEquipo, 29/12/2026), escrita con textoRefEquipo.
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
|
| Rediseño visual (16/12/2026, jueces: «se lee como un informe, no como un panel»;
| kit de components/condicional/kit.tsx):
| - Titular en UNA línea: el nombre, dos Delta (la cifra intensa que más se separa
|   y los metros) y la decisión del lunes en Pastilla; la frase entera, la regla y
|   cómo se hace la media, al ⓘ.
| - Selectores en una barra: A, «frente a» con Segmentos, jornadas en fila con
|   desplazamiento; los momentos, Segmentos.
| - Cabeceras de A y B (dorsal grande y su m/min a 32 px), que hacen de leyenda.
| - Primer gráfico, el perfil en radar (6 ejes, A en % de B; B es el 100 %).
| - «Diferencia de A, cifra a cifra» y «Métrica a métrica», fundidos en UN gráfico
|   de barras divergentes: A a la izquierda, B a la derecha, la barra sale del
|   centro hacia quien hace más (en su color) y el % en un Delta neutro (carga).
| - Acciones por 90′, ordenadas por diferencia; la cuenta («3 frente a 20») al
|   pasar. Notas y pies, al ⓘ.
|
| Segunda vuelta visual (16/12/2026, los tres jueces):
| - Acciones por 90′: cada fila con su base («A 3 en 99′ · B 11 en 826′»); con
|   menos de MIN_ACC_FIRME en un lado, el % en Pastilla gris con «tendencia»
|   (también en el titular); la columna del cambio, más ancha (el «+128 %» no se parte).
| - UNA barra de selectores: «Un jugador / El equipo», A, «frente a» y las jornadas
|   de la media en un Desplegable (el botón dice el atajo y «9/12»).
| - «Los 10 momentos»: ▸ y, plegado, el momento que más se separa con su Delta.
| - Tarjetas A y B con dos cifras a 32 px (m/min y HSR m/min) y, entre ellas, el
|   cambio de A frente a B en dos Delta.
*/

import { useMemo, useState, type ReactNode } from "react";
import { ArrowLeftRight } from "lucide-react";

import { useDocsOpta } from "@/hooks/useDocsOpta";
import { MEJOR, PEOR, tinta } from "@/components/data/graficas";
import { Bloque, Delta, Desplegable, ESTADO, FilaConFundido, InfoTip, Pastilla, Segmentos } from "@/components/condicional/kit";
import { EnlacesJugador, type JugadorEnlazable } from "@/components/individual/EnlacesJugador";
import { EnlaceVista } from "@/components/condicional/utiles";
import { LlevarAlMicrociclo } from "@/components/microciclo/LlevarAlMicrociclo";
import { deCampo, docPartidoCondicional, fmt as fmtLib, PUESTO_ES, type ClaveMomento, type FilaIndice, type JugadorCondicional, type PartidoCondicional } from "@/lib/condicional";
import { TRAMOS_15, type JugadorResumen, type ResumenComparativa } from "@/lib/condicional-partidos";
import { decisionLunes, MIN_REF_JUGADOR, MIN_REF_PARTIDOS, otrosConResumen, quienSeCae, refEquipo, refJugador, SEMAFORO, TEXTO_ESTADO, textoRefEquipo, textoRefJugador, ULTIMOS_REF, ultimosAntes, type Decision, type Estado, type Referencia } from "@/lib/condicional-referencia";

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
/* Con menos acciones entre los dos, el % es tendencia: pastilla gris (segunda vuelta visual, 16/12/2026, jueces: «+128 % sobre 2,7 frente a 1,2»; criterio de partida, ajustable). */
const MIN_ACC_FIRME = 15;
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
  { k: "hsrMin", t: "Carrera rápida (HSR, > 21 km/h)", u: "m/min", dec: 1, valor: (s) => s.hsr / s.min, abs: (s) => `${fmt(s.hsr)} m` },
  { k: "hmldMin", t: "Carga alta (HMLD)", u: "m/min", dec: 1, valor: (s) => s.hmld / s.min, abs: (s) => `${fmt(s.hmld)} m` },
  { k: "explMin", t: "Explosiva", u: "m/min", dec: 1, valor: (s) => s.expl / s.min, abs: (s) => `${fmt(s.expl)} m` },
  { k: "sprints", t: "Sprints", u: "por 90′", dec: 1, valor: (s) => (s.sprints / s.min) * 90, abs: (s) => `${fmt(s.sprints)}` },
  { k: "esfAI", t: "Esfuerzos a alta intensidad", u: "por 90′", dec: 1, valor: (s) => (s.esfAI / s.min) * 90, abs: (s) => `${fmt(s.esfAI)}` },
  { k: "acc", t: "Aceleraciones", u: "por 90′", dec: 1, valor: (s) => (s.acc / s.min) * 90, abs: (s) => `${fmt(s.acc)}` },
  { k: "dec", t: "Frenadas", u: "por 90′", dec: 1, valor: (s) => (s.dec / s.min) * 90, abs: (s) => `${fmt(s.dec)}` },
  { k: "vmax", t: "Velocidad punta", u: "km/h", dec: 1, valor: (s) => (s.vmaxN ? s.vmaxSuma / s.vmaxN : null) },
];
/* Cada acción, a su familia de la pestaña Acciones (?vista=acciones&tipo=…). */
const TIPO_ACC: Record<ClaveAcc, string> = { R: "rupturas", D: "desmarques", C: "conducciones", P: "repliegues", Q: "presion", TP: "presion" };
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
  /** Su dorsal, grande en la cabecera (si no hay, la letra). */
  dorsal?: number | string;
  /** Su cifra principal (m/min y HSR/min) del índice: la misma del titular. */
  cifra?: { m: number | null; hsr: number | null };
};

export function VistaComparar({ p, todos }: { p: PartidoCondicional; todos: FilaIndice[] }) {
  const [que, setQue] = useState<"jugador" | "equipo">("jugador");
  /* Segunda vuelta visual (16/12/2026, jueces: «tres bloques de selectores seguidos»): «Un jugador / El equipo» va al principio de LA barra de selectores. */
  const selector = (
    <span className="inline-flex items-center gap-1.5">
      <ArrowLeftRight size={15} className="text-[#C8A96B]" aria-hidden />
      <Segmentos pequeño valor={que} onCambia={setQue} opciones={[{ k: "jugador", t: "Un jugador" }, { k: "equipo", t: "El equipo" }]} etiqueta="Qué se compara" />
    </span>
  );
  return que === "jugador" ? <CompararJugador p={p} todos={todos} selector={selector} /> : <CompararEquipo p={p} todos={todos} selector={selector} />;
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
/* `c`: el nombre corto del titular y del radar («HSR +53 %»). */
type Kpi<T = JugadorResumen> = { k: string; t: string; c: string; frase: string; u: string; dec: number; v: (j: T) => number | null };
const por90 = (n: number, j: JugadorResumen) => (j.min > 0 ? (n / j.min) * 90 : null);
const KPI: Kpi[] = [
  { k: "mMin", t: "Metros", c: "Metros", frase: "metros", u: "m/min", dec: 0, v: (j) => j.mMin },
  { k: "hsrMin", t: "Carrera rápida (HSR)", c: "HSR", frase: "carrera rápida (HSR, más de 21 km/h)", u: "m/min", dec: 1, v: (j) => j.hsrMin },
  { k: "hmldMin", t: "Carga alta (HMLD)", c: "HMLD", frase: "carga alta (HMLD)", u: "m/min", dec: 1, v: (j) => j.hmldMin },
  { k: "sprints", t: "Sprints", c: "Sprints", frase: "sprints", u: "por 90′", dec: 1, v: (j) => por90(j.sprints, j) },
  { k: "accDec", t: "Acel.+fren.", c: "Acel.+fren.", frase: "aceleraciones y frenadas", u: "por 90′", dec: 1, v: (j) => por90(j.accDec, j) },
  { k: "vmax", t: "Punta", c: "Punta", frase: "velocidad punta", u: "km/h", dec: 1, v: (j) => j.vmax },
];
/* El equipo, del índice (fila.comparativa): las mismas cifras por jugador de campo. Sin la punta: la del índice es la del más rápido y la de «Métrica a métrica», la media de sus puntas. */
const KPI_EQ: Kpi<ResumenComparativa>[] = [
  { k: "mMin", t: "Metros", c: "Metros", frase: "metros", u: "m/min", dec: 0, v: (c) => c.mMin },
  { k: "hsrMin", t: "Carrera rápida (HSR)", c: "HSR", frase: "carrera rápida (HSR, más de 21 km/h)", u: "m/min", dec: 1, v: (c) => c.hsrMin },
  { k: "hmldMin", t: "Carga alta (HMLD)", c: "HMLD", frase: "carga alta (HMLD)", u: "m/min", dec: 1, v: (c) => c.hmldMin },
  { k: "sprints", t: "Sprints", c: "Sprints", frase: "sprints", u: "por 90′", dec: 1, v: (c) => c.sprints90 },
  { k: "accDec", t: "Acel.+fren.", c: "Acel.+fren.", frase: "aceleraciones y frenadas", u: "por 90′", dec: 1, v: (c) => (c.acc10 + c.dec10) * 9 },
];
/* Una fila del titular y de las barras: la cifra de A, la de B y su diferencia (un solo cálculo para los tres sitios). */
type FilaKpi = { k: Pick<Kpi, "k" | "t" | "c" | "frase" | "u" | "dec">; va: number | null; vb: number | null; d: number | null; pc?: number | null };
/* Las cifras de «Partido» en «Métrica a métrica» que salen del mismo cálculo que el titular (clave de METRICAS → A y B). */
type Fijas = Partial<Record<string, { va: number | null; vb: number | null }>>;
/* Su peor escenario (jueces: «comparar su peor escenario y su fatiga, no sólo los promedios»). */
const PICOS: Kpi[] = [
  { k: "m1", t: "Pico de 1′", c: "Pico 1′", frase: "pico de 1′", u: "m/min", dec: 0, v: (j) => j.pico?.m1 ?? null },
  { k: "m3", t: "Pico de 3′", c: "Pico 3′", frase: "pico de 3′", u: "m/min", dec: 0, v: (j) => j.pico?.m3 ?? null },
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
  /** «frente a sus 3 últimos partidos de 45′ o más». */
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

/* El color de la decisión del lunes (estado, no texto: la Pastilla lleva el texto en tinta). */
const COLOR_ESTADO: Record<Estado, string> = { compensa: ESTADO.medio, sobre: ESTADO.alto, nivel: ESTADO.bien, falta: ESTADO.bajo, sinRef: ESTADO.neutro };
const textoDecision = (d: Decision) => (d.estado === "compensa" ? "MD+1 compensatorio" : `MD+2 ${d.md2.toLowerCase()}`);
const SELECT = "min-h-[34px] min-w-0 max-w-full rounded-xl border border-white/10 bg-[#0B0F14] px-2 text-xs text-white";
const mayus = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const sinParentesis = (t: string) => t.replace(/ \(.*\)$/, "");
/* Las cifras intensas del titular: de ellas sale la que más se separa. */
const INTENSAS = ["hsrMin", "hmldMin", "sprints", "accDec"];
/* La cifra principal de cada lado, en su cabecera (m/min a 32 px y su HSR). */
type Cifra = { m: number | null; hsr: number | null };

function CompararJugador({ p, todos, selector }: { p: PartidoCondicional; todos: FilaIndice[]; selector: ReactNode }) {
  const jugadores = useMemo(() => p.jugadores.filter((j) => j.jugo && j.momentos).sort((a, b) => Number(Boolean(b.fiable)) - Number(Boolean(a.fiable)) || (b.momentos?.total.min ?? 0) - (a.momentos?.total.min ?? 0)), [p]);
  const [aId, setAId] = useState(jugadores[0]?.playerId ?? "");
  const [modo, setModo] = useState<Modo>("media");
  const otrasFilas = todos.filter((f) => f.partido !== p.partido);
  /* Las jornadas en las que A tiene GPS fiable, desde el índice (sin bajarlas). */
  const deA = otrasFilas.filter((f) => minDe(f, aId) != null);
  /* Por defecto, la población de la pestaña Jugador (refJugador): sus 3 últimos partidos de 45′ o más antes del abierto (29/12/2026). */
  const todosLargos = deA.filter((f) => (resDe(f, aId)?.min ?? 0) >= MIN_REF_JUGADOR);
  const largosAntes = todosLargos.filter((f) => String(f.fecha) < String(p.fecha)).sort((x, y) => String(y.fecha).localeCompare(String(x.fecha)));
  const largos = largosAntes.slice(0, ULTIMOS_REF).map((f) => f.partido);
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
  /* UN cálculo para el titular, el radar y «Partido» en «Métrica a métrica» (jueces: «7,9 frente a 5,2 arriba y 5,1 abajo»). */
  const rb = refB as RefB | null;
  const filasKpi: FilaKpi[] =
    resA && rb
      ? KPI.map((k) => {
          const va = k.v(resA);
          const vb = rb.v(k);
          return { k, va, vb, d: difPct(va, vb), pc: modo === "puesto" ? percentil(va, rb.pob.map(k.v).filter((x): x is number => x != null)) : null };
        })
      : [];
  const fijas: Fijas | undefined = filasKpi.length ? Object.fromEntries(filasKpi.filter((f) => MET_FIJA[f.k.k]).map((f) => [MET_FIJA[f.k.k], { va: f.va, vb: f.vb }])) : undefined;
  /* Cómo se dice B en la conclusión de la caída («se cae igual que de costumbre»). */
  const comoB = modo === "media" ? "de costumbre" : modo === "puesto" ? `los ${nombrePuesto}s de la temporada` : modo === "jornada" ? `en ${jor(suJ)}` : (porId.get(bJornada)?.jugadores.find((j) => j.playerId === bElegido)?.nombre ?? "B");
  /* El radar: las cinco del titular (sin la punta) y el pico de 3′. */
  const ejes: EjeRadar[] =
    resA && rb
      ? [...filasKpi.filter((f) => f.k.k !== "vmax").map((f) => ({ k: f.k.k, t: f.k.c, u: f.k.u, dec: f.k.dec, a: f.va, b: f.vb })), { k: "m3", t: PICOS[1].c, u: PICOS[1].u, dec: PICOS[1].dec, a: PICOS[1].v(resA), b: rb.v(PICOS[1]) }]
      : [];
  const cifraB: Cifra | undefined = filasKpi.length ? { m: filasKpi.find((f) => f.k.k === "mMin")?.vb ?? null, hsr: filasKpi.find((f) => f.k.k === "hsrMin")?.vb ?? null } : undefined;

  const a: Lado = {
    titulo: corto(jA),
    sub: `${etiquetaJ(filaDe(p.partido) ?? p)} · ${fmt(jA?.momentos?.total.min)}′`,
    per: jA && jA.fiable ? perfilJugador([p], aId) : null,
    vacio: jA && !jA.fiable ? `GPS no fiable en esta jornada (${jA.motivo ?? "fuera de las cuentas"}): no se compara` : undefined,
    jugador: jA?.nombre ? { nombre: jA.nombre } : undefined,
    jugadas: jA ? { partido: p.partido, quien: aId } : undefined,
    dorsal: jA?.dorsal,
    cifra: resA ? { m: resA.mMin, hsr: resA.hsrMin } : undefined,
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
      dorsal: jB?.dorsal,
      cifra: cifraB,
    };
  } else if (modo === "jornada") {
    const d = porId.get(suJ);
    const jB = d?.jugadores.find((j) => j.playerId === aId);
    b = {
      titulo: `${corto(jA)} en ${jor(suJ)}`,
      sub: d ? `${etiquetaJ(filaDe(suJ) ?? d)} · ${fmt(jB?.momentos?.total.min)}′` : "",
      per: d && jB?.fiable ? perfilJugador([d], aId) : null,
      vacio: !deA.length ? "No tiene otra jornada con GPS fiable" : !d ? (cargando ? "Cargando…" : "No se encuentra esa jornada") : undefined,
      dorsal: jA?.dorsal,
      cifra: cifraB,
    };
  } else if (modo === "puesto") {
    b = { titulo: `Los ${nombrePuesto}s`, sub: refB ? `${refB.n} apariciones de ${MIN_REF_JUGADOR}′ o más` : "", per: null, cifra: cifraB };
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
      dorsal: jA?.dorsal,
      cifra: cifraB,
    };
  }

  /* Pico de 1′ y de 3′ y caída del último cuarto: al final de «Métrica a métrica», en «Partido». */
  const extra =
    resA && rb ? (
      <>
        {PICOS.map((k) => (
          <FilaDif key={k.k} t={k.t} u={k.u} dec={k.dec} va={k.v(resA)} vb={rb.v(k)} tenue={rb.tendencia} />
        ))}
        <FilaCaida a={resA} pob={rb.pob} comoB={comoB} />
      </>
    ) : null;

  return (
    <div className="space-y-4">
      {/* La conclusión, lo primero, en una línea (jueces, rediseño visual). */}
      {resA && refB && <Titular nombre={corto(jA)} min={resA.min} filas={filasKpi} texto={refB.texto} tendencia={refB.tendencia} decision={decision} />}
      <div className={`flex min-w-0 flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-2 sm:p-2.5 ${modo === "otro" ? "" : "xl:flex-nowrap"}`}>
        {selector}
        <span aria-hidden className="hidden h-5 w-px bg-white/10 sm:inline-block" />
        <select
          aria-label={`Jugador A (${etiquetaJ(filaDe(p.partido) ?? p)})`}
          value={aId}
          onChange={(e) => {
            setAId(e.target.value);
            setMarcadas(null);
          }}
          className={`${SELECT} w-[11.5rem]`}
        >
          {jugadores.map((j) => (
            <option key={j.playerId} value={j.playerId}>
              {/* Una sola explicación: la cabecera de la pantalla ya dice quién queda fuera de las cuentas. */}
              {j.nombre} · {fmt(j.momentos?.total.min)}′
            </option>
          ))}
        </select>
        <span className="text-[11px] text-white/45">frente a</span>
        <Segmentos
          pequeño
          valor={modo}
          onCambia={setModo}
          etiqueta="Frente a"
          opciones={[
            { k: "media", t: "Su media" },
            { k: "puesto", t: "Su puesto" },
            { k: "jornada", t: "Otra jornada" },
            { k: "otro", t: "Otro jugador" },
          ]}
        />
        {modo === "otro" && (
          <>
            <select aria-label="Jornada de B" value={bJornada} onChange={(e) => setBJornada(e.target.value)} className={`${SELECT} w-[10.5rem]`}>
              {todos.map((f) => (
                <option key={f.partido} value={f.partido}>
                  {etiquetaJ(f)}
                  {f.partido === p.partido ? " (la misma)" : ""}
                </option>
              ))}
            </select>
            <select aria-label="Jugador B" value={bElegido} onChange={(e) => setBId(e.target.value)} className={`${SELECT} w-[10.5rem]`} disabled={!jugadoresB.length}>
              {jugadoresB.map((j) => (
                <option key={j.playerId} value={j.playerId}>
                  {j.nombre} · {fmt(j.momentos?.total.min)}′{j.fiable || bJornada === p.partido ? "" : " · fuera de las cuentas"}
                </option>
              ))}
            </select>
          </>
        )}
        {modo === "jornada" && deA.length > 0 && (
          <select aria-label="La otra jornada (las que tiene con GPS fiable)" value={suJ} onChange={(e) => setSuJornada(e.target.value)} className={`${SELECT} w-[12rem]`}>
            {deA.map((f) => (
              <option key={f.partido} value={f.partido}>
                {etiquetaJ(f)} · {fmt(minDe(f, aId))}′
              </option>
            ))}
          </select>
        )}
        {modo === "puesto" && (
          <InfoTip etiqueta="Quién entra en su puesto">
            {pobPuesto.length
              ? `Todas las apariciones de ${MIN_REF_JUGADOR}′ o más de los ${nombrePuesto}s en los ${(todos as FilaC[]).filter((f) => f.comparativa?.jugadores).length} partidos con GPS (él incluido en sus otros partidos; su partido de hoy, no). Cada aparición pesa lo mismo.`
              : "Sin apariciones de su puesto con las que comparar."}
          </InfoTip>
        )}
        {modo === "media" && deA.length > 0 && (
          <ElegirJornadas
            filas={deA}
            marcadas={media}
            onCambia={setMarcadas}
            minutos={(f) => minDe(f, aId)}
            atajos={[
              { t: `Últimos ${ULTIMOS_REF}`, ids: largos },
              { t: `${MIN_REF_JUGADOR}′ o más`, ids: todosLargos.map((f) => f.partido) },
              { t: `Todos (${MIN_CORTO}′+)`, ids: deA.filter((f) => (minDe(f, aId) ?? 0) >= MIN_CORTO).map((f) => f.partido) },
              ...(largosAntes.length > 5 ? [{ t: "Últimos 5", ids: largosAntes.slice(0, 5).map((f) => f.partido) }] : []),
            ]}
            info={`Por defecto, sus ${ULTIMOS_REF} últimos partidos de ${MIN_REF_JUGADOR}′ o más antes del abierto (como el panel de los preparadores): la misma media que la pestaña Jugador. «${MIN_REF_JUGADOR}′ o más», todos los de la temporada; «Todos» suma los de ${MIN_CORTO}′ o más; «Últimos 5», sus 5 últimos de ${MIN_REF_JUGADOR}′ o más antes del abierto. Los de menos de ${MIN_CORTO}′ (borde discontinuo) sólo entran a mano: una entrada corta infla el m/min.`}
          />
        )}
      </div>
      {modo === "puesto" ? (
        resA && refB ? (
          <>
            <CabeceraAB a={a} b={b} cifraA={a.cifra ?? { m: null, hsr: null }} cifraB={b.cifra ?? { m: null, hsr: null }} avisoB={refB.tendencia ? `tendencia · ${refB.n}` : undefined} />
            <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
              <BloqueRadar ejes={ejes} tenue={refB.tendencia} />
              <BloquePuesto a={resA} ref_={refB} nombrePuesto={nombrePuesto} />
            </div>
          </>
        ) : (
          <p className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-white/65">
            {!resA ? "Este jugador no tiene GPS fiable de jugador de campo en el partido: no se compara con su puesto." : "Sin apariciones de su puesto con las que comparar."}
          </p>
        )
      ) : (
        <Comparacion a={a} b={b} quien={corto(jA)} frente={modo === "media" ? "su media" : modo === "jornada" ? "en la otra jornada" : corto(porId.get(bJornada)?.jugadores.find((j) => j.playerId === bElegido))} sinLectura={Boolean(resA && refB)} extra={extra} fijas={fijas} ejes={ejes.length ? ejes : undefined} />
      )}
    </div>
  );
}

/*
| EL TITULAR (rediseño visual, 16/12/2026): UNA línea. El nombre, la cifra intensa
| que más se separa y los metros, cada una con su Delta (neutro: es carga), y la
| decisión del lunes (decisionLunes, la misma que el tablero de Equipo) en una
| Pastilla. La frase entera con su base, la regla y cómo se hace la media, al ⓘ.
| Con menos de 10′ jugados, sin %.
*/
const signoPct = (d: number) => (Math.abs(d) < 0.5 ? "±0 %" : signo(d));
/* La frase entera (va al ⓘ): la cifra intensa que más se separa y los metros, con su base. */
function fraseTitular(nombre: string, filas: FilaKpi[], texto: string, min: number | null) {
  const metros = filas.find((x) => x.k.k === "mMin");
  const intensas = filas.filter((x) => INTENSAS.includes(x.k.k) && x.d != null).sort((x, y) => Math.abs(y.d!) - Math.abs(x.d!));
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
const COMO_MEDIA = "En una media de varios partidos, cada partido pesa lo mismo (la media de las cifras por minuto de cada uno, como en la pestaña Jugador); el titular, el radar y «Partido» en «Métrica a métrica» salen de ese mismo cálculo.";
/* El equipo: si la cifra que más se separa queda dentro o fuera de lo normal (p25-p75 de sus 3 últimos partidos con GPS, la referencia). */
type Normal = { fuera: boolean; r: Referencia; top: FilaKpi };
function Titular({ nombre, min, filas, texto, tendencia, decision, normal }: { nombre: string; min: number | null; filas: FilaKpi[]; texto: string; tendencia: boolean; decision?: Decision | null; normal?: Normal | null }) {
  const frase = fraseTitular(nombre, filas, texto, min);
  const corto = min != null && min < MIN_MOMENTO_FIRME;
  const metros = filas.find((x) => x.k.k === "mMin");
  const top = filas.filter((x) => INTENSAS.includes(x.k.k) && x.d != null).sort((x, y) => Math.abs(y.d!) - Math.abs(x.d!))[0];
  /*
  | 27/12/2026 (marketing: «“Aguado Sprints −23 % Metros =0 %” es una etiqueta, no una
  | frase»): una frase con verbo, «Aguado corrió lo de siempre, con un 23 % menos de
  | sprints»; las cifras, al pasar el ratón y en el ⓘ.
  */
  const pctTxt = (d: number) => `un ${Math.abs(Math.round(d))} % ${d > 0 ? "más" : "menos"}`;
  const quienCorre = metros?.d == null ? null : Math.abs(metros.d) < 5 ? "corrió lo de siempre" : `corrió ${pctTxt(metros.d)}`;
  const conTop = top && top.d != null && Math.abs(top.d) >= 5 ? `con ${pctTxt(top.d)} de ${sinParentesis(top.k.frase)}` : null;
  const fraseCorta = [quienCorre, conTop].filter(Boolean).join(", ");
  const tituloCifras = [top, metros].filter((x): x is FilaKpi => Boolean(x && x.d != null)).map((x) => `${mayus(x.k.frase)}: ${fmt(x.va, x.k.dec)} frente a ${fmt(x.vb, x.k.dec)} ${x.k.u}`).join(" · ");
  return (
    <section aria-label="Conclusión" className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 rounded-2xl border border-[#C8A96B]/30 bg-[#C8A96B]/[0.07] px-3 py-2.5 sm:px-4">
      {corto ? (
        <>
          <span className="min-w-0 truncate text-base font-bold text-white sm:text-lg">{nombre}</span>
          <span className="font-mono text-sm tabular-nums text-white/75">{fmt(min)}′ · sin %</span>
        </>
      ) : (
        <span className="min-w-0 text-base font-semibold leading-snug text-white sm:text-lg" title={tituloCifras || undefined}>
          <b>{nombre}</b>
          {fraseCorta ? ` ${fraseCorta}` : ""}
          {decision || normal ? ":" : ""}
        </span>
      )}
      {decision && (
        <>
          <Pastilla color={COLOR_ESTADO[decision.estado]} fuerte titulo={`${TEXTO_ESTADO[decision.estado]}: MD+1 ${decision.md1.toLowerCase()}, MD+2 ${decision.md2.toLowerCase()}`}>
            {textoDecision(decision)}
          </Pastilla>
        </>
      )}
      {normal && (
        <>
          <Pastilla color={normal.fuera ? ESTADO.alto : ESTADO.bien} fuerte titulo={`Lo normal: la mitad central de ${normal.r.n === 1 ? "su último partido" : `sus ${normal.r.n} últimos`}, de ${fmt(normal.r.p25, normal.top.k.dec)} a ${fmt(normal.r.p75, normal.top.k.dec)} ${normal.top.k.u}`}>
            {normal.top.k.c} {normal.fuera ? "fuera de lo normal" : "en lo normal"}
          </Pastilla>
        </>
      )}
      {tendencia && <Pastilla color={ESTADO.neutro}>Tendencia</Pastilla>}
      <InfoTip etiqueta="La conclusión, entera">
        <span className="block">{frase}.</span>
        {decision && (
          <span className="mt-1.5 block">
            {TEXTO_ESTADO[decision.estado]}: MD+1 {decision.md1.toLowerCase()}, MD+2 {decision.md2.toLowerCase()}. El lunes se decide frente a lo suyo, no frente a B:{" "}
            {decision.ref ? `metros ${decision.pctM != null ? `${fmt(decision.pctM)} %` : "sin dato"} y HSR ${decision.pctHsr != null ? `${fmt(decision.pctHsr)} %` : "sin dato"} de su media (totales, ${textoRefJugador(decision.ref)})` : `sin partidos suyos de ${MIN_REF_JUGADOR}′ o más, sólo por minutos`}. Regla: menos de {MIN_REF_JUGADOR}′, compensatorio; más del {SEMAFORO.alto} %, MD+2 sin alta intensidad; de {SEMAFORO.bajo} a {SEMAFORO.alto} %, normal; menos del {SEMAFORO.bajo} %, MD+2 con alta intensidad (criterio de partida del área, ajustable).
          </span>
        )}
        {normal && (
          <span className="mt-1.5 block">
            {mayus(sinParentesis(normal.top.k.frase))} {normal.fuera ? "fuera de lo normal" : "dentro de lo normal"}: la mitad central de {normal.r.n === 1 ? "su último partido" : `sus ${normal.r.n} últimos partidos`} va de {fmt(normal.r.p25, normal.top.k.dec)} a {fmt(normal.r.p75, normal.top.k.dec)} {normal.top.k.u}.
          </span>
        )}
        <span className="mt-1.5 block text-white/60">HSR: carrera rápida, más de 21 km/h. HMLD: carga alta. El cambio va en gris: más no es siempre mejor. {COMO_MEDIA}</span>
      </InfoTip>
    </section>
  );
}

/*
| EL RADAR (rediseño visual, 16/12/2026): A en % de B en seis ejes; B es el 100 %
| (el polígono regular discontinuo) y un solo eje radial para todos. Con menos de
| 3 ejes con dato en los dos lados, no se dibuja.
*/
type EjeRadar = { k: string; t: string; u: string; dec: number; a: number | null; b: number | null };
type EjeOk = EjeRadar & { a: number; b: number };
const ejesValidos = (ejes: EjeRadar[]) => ejes.filter((e): e is EjeOk => e.a != null && e.b != null && Number.isFinite(e.a) && Number.isFinite(e.b) && e.b > 0);

function Radar({ ejes }: { ejes: EjeOk[] }) {
  const W = 400;
  const H = 340;
  const cx = W / 2;
  const cy = 172;
  const R = 110;
  const pcts = ejes.map((e) => (e.a / e.b) * 100);
  const tope = Math.min(200, Math.max(150, Math.ceil(Math.max(...pcts) / 50) * 50));
  const ang = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / ejes.length;
  const xy = (i: number, pct: number) => {
    const r = (Math.max(0, Math.min(pct, tope)) / tope) * R;
    return [cx + r * Math.cos(ang(i)), cy + r * Math.sin(ang(i))] as const;
  };
  const poli = (vals: number[]) => vals.map((v, i) => xy(i, v).map((n) => n.toFixed(1)).join(",")).join(" ");
  const anillos = [50, 100, 150, 200].filter((x) => x <= tope);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" preserveAspectRatio="xMidYMid meet" className="mx-auto block h-auto w-full max-w-full overflow-visible sm:max-w-[440px]" role="img" aria-label={`Perfil de A en % de B: ${ejes.map((e, i) => `${e.t} ${fmt(pcts[i])} %`).join(", ")}`}>
      {anillos.map((x) => (
        <polygon key={x} points={poli(ejes.map(() => x))} fill="none" stroke={tinta(0.1)} />
      ))}
      {ejes.map((e, i) => {
        const [x, y] = xy(i, tope);
        return <line key={e.k} x1={cx} y1={cy} x2={x} y2={y} stroke={tinta(0.08)} />;
      })}
      {anillos.map((x) => (
        <text key={`t${x}`} x={cx + 4} y={cy - (x / tope) * R - 3} fontSize={9} fill={tinta(0.45)}>
          {x} %
        </text>
      ))}
      <polygon points={poli(ejes.map(() => 100))} fill={MENOS} fillOpacity={0.1} stroke={MENOS} strokeWidth={1.75} strokeDasharray="5 4" />
      <polygon points={poli(pcts)} fill={MAS} fillOpacity={0.22} stroke={MAS} strokeWidth={2.5} strokeLinejoin="round" />
      {ejes.map((e, i) => {
        const [x, y] = xy(i, pcts[i]);
        return (
          <circle key={e.k} cx={x} cy={y} r={4} fill={MAS} stroke="var(--rmcf-surface, #0B0F14)" strokeWidth={1.5}>
            <title>{`${e.t}: A ${fmt(e.a, e.dec)} · B ${fmt(e.b, e.dec)} ${e.u} (${fmt(pcts[i])} % de B)`}</title>
          </circle>
        );
      })}
      {ejes.map((e, i) => {
        const c = Math.cos(ang(i));
        const s = Math.sin(ang(i));
        const x = cx + (R + 16) * c;
        const y = cy + (R + 16) * s + (s < -0.5 ? -14 : s > 0.5 ? 6 : -4);
        const anchor = Math.abs(c) < 0.3 ? "middle" : c > 0 ? "start" : "end";
        return (
          <text key={`l${e.k}`} x={x} y={y} textAnchor={anchor} fontSize={11.5} fill={tinta(0.7)}>
            <tspan x={x} fontWeight={600}>
              {e.t}
            </tspan>
            <tspan x={x} dy={14} fontWeight={800} fill={tinta(0.95)} style={{ fontFamily: "var(--font-geist-mono, ui-monospace)" }}>
              {signoPct(pcts[i] - 100)}
            </tspan>
          </text>
        );
      })}
    </svg>
  );
}

function BloqueRadar({ ejes, tenue = false }: { ejes: EjeRadar[]; tenue?: boolean }) {
  const ok = ejesValidos(ejes);
  if (ok.length < 3) return null;
  const mas = ok.filter((e) => e.a > e.b * 1.005).length;
  return (
    <Bloque
      className="w-full min-w-0"
      titulo="Perfil · A en % de B"
      frase={`A por encima de B en ${mas} de ${ok.length}`}
      info={
        <>
          Cada eje, la cifra de A en % de la de B (B = 100 %, el polígono discontinuo naranja); un solo eje radial para todos (anillos de 50 en 50 %; lo que pasa del último anillo, en el borde). Metros, HSR y HMLD en m/min; sprints y aceleraciones + frenadas por 90′; el pico, la mejor ventana de esos minutos. Más no es siempre mejor: es carga.
          {tenue ? " Tendencia: poca base en B." : ""}
        </>
      }
    >
      <div className="mx-auto w-full min-w-0 max-w-full" style={tenue ? { opacity: 0.7 } : undefined}>
        <Radar ejes={ok} />
      </div>
      <div className="mt-1 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11px] text-white/60">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block w-5 border-t-[3px]" style={{ borderColor: MAS }} /> A
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block w-5 border-t-2 border-dashed" style={{ borderColor: MENOS }} /> B = 100 %
        </span>
      </div>
    </Bloque>
  );
}

/* Frente a su puesto: su percentil en cada cifra sobre la mitad central (25-75) de su puesto; la media, la mitad central y n, al pasar. */
function BloquePuesto({ a, ref_, nombrePuesto }: { a: JugadorResumen; ref_: RefB; nombrePuesto: string }) {
  const filas = [...KPI, ...PICOS].map((k) => {
    const xs = ref_.pob.map(k.v).filter((x): x is number => x != null);
    const va = k.v(a);
    return { k, va, media: mediaDe(xs), p25: cuantil(xs, 0.25), p75: cuantil(xs, 0.75), pc: percentil(va, xs), n: xs.length };
  });
  const caidas = ref_.pob.map(caidaUltimo).filter((x): x is number => x != null);
  const ca = caidaUltimo(a);
  const pcH = filas.find((f) => f.k.k === "hsrMin")?.pc;
  const pcM = filas.find((f) => f.k.k === "mMin")?.pc;
  return (
    <Bloque
      className="w-full min-w-0"
      titulo={`Frente a los ${nombrePuesto}s`}
      frase={pcH != null && pcM != null ? `Percentil ${pcH} en HSR y ${pcM} en metros` : undefined}
      info={
        <>
          Percentil: qué parte de las apariciones de su puesto queda por debajo (50, en la mitad). La franja, la mitad central (del percentil 25 al 75). Del índice de la temporada (un resumen por jugador y partido); por minuto o por 90′, así los minutos no cuentan. La caída: m/min de 75-90′+ frente a 0-15′, sólo de quien estuvo en los dos; en ella no se da percentil (menos negativo no es mejor ni peor por sí solo).
          {ref_.tendencia ? ` Con menos de ${MIN_PUESTO} apariciones, tendencia (criterio de partida, ajustable).` : ""}
        </>
      }
    >
      <ul className="space-y-2">
        {filas.map(({ k, va, media, p25, p75, pc, n }) => (
          <li key={k.k} className="grid grid-cols-[minmax(0,6.5rem)_3rem_minmax(0,1fr)_2rem] items-center gap-2 text-xs sm:grid-cols-[9rem_3.4rem_minmax(0,1fr)_2.4rem]" title={`${k.t}: él ${fmt(va, k.dec)} ${k.u} · media del puesto ${fmt(media, k.dec)} · mitad central ${fmt(p25, k.dec)}-${fmt(p75, k.dec)} · n = ${n}`}>
            <span className="min-w-0 truncate text-white/75">{k.c}</span>
            <span className="text-right font-mono font-semibold tabular-nums text-white">{fmt(va, k.dec)}</span>
            <span className="relative block h-3 rounded-full bg-white/[0.05]">
              <span aria-hidden className="absolute inset-y-0 rounded-full bg-white/[0.1]" style={{ left: "25%", width: "50%" }} />
              <span aria-hidden className="absolute -inset-y-0.5 left-1/2 w-px bg-white/40" />
              {pc != null && <span aria-hidden className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2" style={{ left: `${pc}%`, background: MAS, borderColor: "var(--rmcf-surface, #0B0F14)" }} />}
            </span>
            <span className="text-right font-mono font-bold tabular-nums text-white">{pc ?? ""}</span>
          </li>
        ))}
        {caidas.length > 0 && (
          <li className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-2 text-xs" title={`Mitad central del puesto: ${fmt(cuantil(caidas, 0.25))} a ${fmt(cuantil(caidas, 0.75))} % · n = ${caidas.length}`}>
            <span className="text-white/75">Caída 75-90′</span>
            <span className="font-mono font-semibold tabular-nums text-white">{ca != null ? signoPct(ca) : "—"}</span>
            <span className="text-white/50">media del puesto</span>
            <span className="font-mono tabular-nums text-white/80">{signoPct(mediaDe(caidas)!)}</span>
          </li>
        )}
      </ul>
      <div className="mt-2 flex items-center justify-between font-mono text-[10px] text-white/45">
        <span>0</span>
        <span>mitad central (25-75)</span>
        <span>100</span>
      </div>
    </Bloque>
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
  const conclusion = ca != null && cb != null ? (Math.abs(ca - cb) < CAIDA_IGUAL_PTS ? `${ca < 0 ? "se cae" : "aguanta"} igual que ${comoB}` : ca < cb ? `se cae más que ${comoB}` : `aguanta mejor que ${comoB}`) : null;
  const titulo = [
    `Caída del último cuarto de hora: m/min de ${TRAMOS_15[TRAMOS_15.length - 1][3]} frente a ${TRAMOS_15[0][3]}.`,
    ca != null && t0 && t5 ? `A ${signoPct(ca)} (${fmt(t5.mMin)} frente a ${fmt(t0.mMin)}, en ${fmt(t5.min)}′ y ${fmt(t0.min)}′).` : "A no estuvo en los dos tramos.",
    cb != null ? `B ${signoPct(cb)} (${cs.length === 1 ? "1 partido" : `media de ${cs.length} partidos`} con los dos tramos).` : "B, sin los dos tramos.",
    ca != null && cb != null ? `${Math.round(Math.abs(ca - cb)) === 0 ? "La misma" : `${mayus(puntos(ca - cb))} ${ca - cb > 0 ? "más" : "menos"}`}. Igual: menos de ${CAIDA_IGUAL_PTS} puntos de diferencia (criterio de partida, ajustable).` : "",
  ].join(" ");
  return (
    <li className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/10 pt-2 text-xs" title={titulo}>
      <span className="text-white/75">Caída 75-90′</span>
      <span className="font-mono tabular-nums text-white">
        <span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: MAS }} aria-hidden />
        {ca != null ? signoPct(ca) : "—"}
      </span>
      <span className="font-mono tabular-nums text-white/75">
        <span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: MENOS }} aria-hidden />
        {cb != null ? signoPct(cb) : "—"}
      </span>
      {conclusion && <Pastilla color={ESTADO.neutro}>{conclusion}</Pastilla>}
    </li>
  );
}

function CompararEquipo({ p, todos, selector }: { p: PartidoCondicional; todos: FilaIndice[]; selector: ReactNode }) {
  const [modo, setModo] = useState<"media" | "jornada">("media");
  const otras = todos.filter((f) => f.partido !== p.partido);
  /* La media por defecto: la de refEquipo, los 3 últimos partidos con resumen antes del abierto (29/12/2026, como los preparadores). */
  const deRef = ultimosAntes(todos, p.partido).map((f) => f.partido);
  const todasRef = otrosConResumen(todos, p.partido).map((f) => f.partido);
  const antesRef = ultimosAntes(todos, p.partido, Infinity).map((f) => f.partido);
  const ref = refEquipo(todos, p.partido, (c) => c.mMin);
  const [otra, setOtra] = useState(otras[0]?.partido ?? "");
  const [marcadas, setMarcadas] = useState<string[] | null>(null);
  const media = marcadas ?? deRef;
  const esDefecto = mismoConjunto(media, deRef);
  const { porId, cargando } = useJornadas(p, modo === "jornada" ? [otra] : media);
  const filaDe = (id: string) => todos.find((f) => f.partido === id);
  const perA = perfilEquipo([p]);
  /* Titular, radar y «Partido» en «Métrica a métrica», del índice (un cálculo para los tres). */
  const cA = (filaDe(p.partido) as FilaC | undefined)?.comparativa;
  const filasB = (modo === "jornada" ? [otra] : media).map((id) => (filaDe(id) as FilaC | undefined)?.comparativa).filter((x): x is ResumenComparativa => Boolean(x));
  const refOMedia = (v: (c: ResumenComparativa) => number | null | undefined) => (modo === "media" && esDefecto ? (refEquipo(todos, p.partido, v)?.media ?? null) : mediaDe(filasB.map(v)));
  const filasEq: FilaKpi[] =
    cA && filasB.length
      ? KPI_EQ.map((k) => {
          const va = k.v(cA);
          /* La referencia por defecto, literal de refEquipo (la de Equipo y el Post). */
          const vb = refOMedia(k.v);
          return { k, va, vb, d: difPct(va, vb) };
        })
      : [];
  const fijasEq: Fijas | undefined =
    cA && filasEq.length
      ? {
          ...Object.fromEntries(filasEq.filter((f) => f.k.k !== "accDec").map((f) => [f.k.k, { va: f.va, vb: f.vb }])),
          acc: { va: cA.acc10 * 9, vb: refOMedia((c) => c.acc10 * 9) },
          dec: { va: cA.dec10 * 9, vb: refOMedia((c) => c.dec10 * 9) },
        }
      : undefined;
  /* El radar del equipo: las cinco del titular y el pico de 5′ (el índice no tiene el de 3′ del equipo). */
  const ejesEq: EjeRadar[] = cA && filasEq.length ? [...filasEq.map((f) => ({ k: f.k.k, t: f.k.c, u: f.k.u, dec: f.k.dec, a: f.va, b: f.vb })), { k: "pico5", t: "Pico 5′", u: "m/min", dec: 0, a: cA.pico5?.mMin ?? null, b: refOMedia((c) => c.pico5?.mMin ?? null) }] : [];
  const textoEq = modo === "jornada" ? `frente a ${etiquetaJ(filaDe(otra) ?? { jornada: null, rival: "la otra jornada" })}` : esDefecto && ref ? textoRefEquipo(ref) : `frente a la media de ${filasB.length} ${filasB.length === 1 ? "partido marcado" : "partidos marcados"}`;
  const tendEq = modo === "media" && filasB.length < MIN_REF_PARTIDOS;
  /* Dentro o fuera de lo normal (p25-p75 de sus 3 últimos partidos con GPS), sólo con la referencia por defecto. */
  const normal: Normal | null = (() => {
    if (!(modo === "media" && esDefecto)) return null;
    const top = filasEq.filter((x) => INTENSAS.includes(x.k.k) && x.d != null).sort((x, y) => Math.abs(y.d!) - Math.abs(x.d!))[0];
    const kq = top ? KPI_EQ.find((x) => x.k === top.k.k) : undefined;
    const r = kq ? refEquipo(todos, p.partido, kq.v) : null;
    return top && r && top.va != null ? { fuera: top.va < r.p25 || top.va > r.p75, r, top } : null;
  })();
  const fmtEq = (c?: ResumenComparativa): Cifra | undefined => (c ? { m: c.mMin, hsr: c.hsrMin } : undefined);
  const a: Lado = { titulo: `${etiquetaJ(filaDe(p.partido) ?? p)}`, sub: `${fmt(p.equipo.enJuegoMin, 1)}′ en juego · ${p.jugadores.filter(deCampo).length} de campo con GPS fiable`, per: perA, cifra: fmtEq(cA) };
  const cifraB: Cifra | undefined = filasEq.length ? { m: filasEq.find((f) => f.k.k === "mMin")?.vb ?? null, hsr: filasEq.find((f) => f.k.k === "hsrMin")?.vb ?? null } : undefined;
  let b: Lado;
  let frente = "la otra jornada";
  if (modo === "jornada") {
    const d = porId.get(otra);
    b = {
      titulo: d ? etiquetaJ(filaDe(otra) ?? d) : "Otra jornada",
      sub: d ? `${fmt(d.equipo.enJuegoMin, 1)}′ en juego · ${d.jugadores.filter(deCampo).length} de campo con GPS fiable` : "",
      per: d ? perfilEquipo([d]) : null,
      vacio: !otras.length ? "Es la única jornada con GPS: aún no hay con qué comparar" : !d ? (cargando ? "Cargando…" : "No se encuentra esa jornada") : undefined,
      cifra: cifraB,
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
      cifra: cifraB,
    };
  }
  return (
    <div className="space-y-4">
      {/* Como en «Un jugador»: la conclusión en una línea, arriba. */}
      {filasEq.length > 0 && <Titular nombre="El equipo" min={null} filas={filasEq} texto={textoEq} tendencia={tendEq} normal={normal} />}
      <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.03] p-2 sm:p-2.5">
        {selector}
        <span aria-hidden className="hidden h-5 w-px bg-white/10 sm:inline-block" />
        <span className="text-[11px] text-white/45">{etiquetaJ(filaDe(p.partido) ?? p)} frente a</span>
        <Segmentos
          pequeño
          valor={modo}
          onCambia={setModo}
          etiqueta="Frente a"
          opciones={[
            { k: "media", t: "La media" },
            { k: "jornada", t: "Otra jornada" },
          ]}
        />
        {modo === "jornada" && otras.length > 0 && (
          <select aria-label="La otra jornada" value={otra} onChange={(e) => setOtra(e.target.value)} className={`${SELECT} w-[12rem]`}>
            {otras.map((f) => (
              <option key={f.partido} value={f.partido}>
                {etiquetaJ(f)}
              </option>
            ))}
          </select>
        )}
        {modo === "media" && otras.length > 0 && (
          <ElegirJornadas
            filas={otras}
            marcadas={media}
            onCambia={setMarcadas}
            atajos={[{ t: `Últimas ${ULTIMOS_REF}`, ids: deRef }, { t: "Todas", ids: todasRef }, ...(antesRef.length > 5 ? [{ t: "Últimas 5", ids: antesRef.slice(0, 5) }] : [])]}
            info="Por defecto, la referencia de toda el área: los 3 últimos partidos con GPS antes del abierto (como el panel de los preparadores); cada partido pesa lo mismo."
          />
        )}
      </div>
      <Comparacion a={a} b={b} quien="El equipo" frente={frente} equipo fijas={fijasEq} sinLectura={filasEq.length > 0} ejes={ejesEq.length ? ejesEq : undefined} />
      {a.per && b.per && <RepartoFases a={a} b={b} />}
    </div>
  );
}

/* Las jornadas que entran en la media: los atajos en Segmentos y las jornadas en una fila que se desliza. El índice va de la más reciente a la más antigua. */
function ElegirJornadas({ filas, marcadas, onCambia, minutos, atajos, info }: { filas: FilaIndice[]; marcadas: string[]; onCambia: (x: string[]) => void; minutos?: (f: FilaIndice) => number | undefined; atajos: { t: string; ids: string[] }[]; info?: ReactNode }) {
  const cambia = (id: string) => onCambia(marcadas.includes(id) ? marcadas.filter((x) => x !== id) : [...marcadas, id]);
  const actual = atajos.find((x) => mismoConjunto(marcadas, x.ids))?.t ?? "";
  /* Segunda vuelta visual (16/12/2026, jueces: «4 filas con estilos distintos»): las jornadas, en un desplegable de la misma barra; el botón dice el atajo y cuántas. */
  return (
    <span className="inline-flex items-center gap-1">
      <Desplegable
        etiqueta="Qué jornadas entran en la media"
        lado="izquierda"
        ancho={340}
        boton={
          <>
            <span className="text-white/55">Jornadas</span>
            {actual && <span className="text-white">{actual}</span>}
            <span className="font-mono tabular-nums text-white/60">
              {marcadas.length}/{filas.length}
            </span>
            <span aria-hidden className="text-white/45">
              ▾
            </span>
          </>
        }
      >
        {() => (
          <div className="space-y-2 p-1">
            <Segmentos pequeño valor={actual} onCambia={(t) => onCambia(atajos.find((x) => x.t === t)?.ids ?? marcadas)} etiqueta="Atajos de jornadas" opciones={atajos.map((x) => ({ k: x.t, t: x.t, n: x.ids.length }))} />
            <JornadasChips filas={filas} marcadas={marcadas} cambia={cambia} minutos={minutos} />
          </div>
        )}
      </Desplegable>
      {info && <InfoTip etiqueta="Qué jornadas entran">{info}</InfoTip>}
    </span>
  );
}

function JornadasChips({ filas, marcadas, cambia, minutos }: { filas: FilaIndice[]; marcadas: string[]; cambia: (id: string) => void; minutos?: (f: FilaIndice) => number | undefined }) {
  return (
    <div>
      <div role="group" aria-label="Jornadas en la media" className="flex flex-wrap gap-1">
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
              title={`${etiquetaJ(f)}${mins != null ? ` · ${fmt(mins)}′` : ""}${breve ? ` · entrada corta: infla el m/min; sólo entra a mano` : ""}`}
              className={`min-h-[30px] shrink-0 whitespace-nowrap rounded-[10px] border px-2 font-mono text-[11px] tabular-nums ${breve ? "border-dashed" : ""} ${on ? "border-[#C8A96B]/60 bg-[#C8A96B]/20 text-white" : "border-white/10 text-white/50 hover:text-white"}`}
            >
              J{f.jornada ?? "?"}
              {mins != null ? <span className="text-white/45"> {fmt(mins)}′</span> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  LA COMPARACIÓN                                                     */
/* ------------------------------------------------------------------ */

/* La diferencia en el perfil por momentos, en tinta neutra: el signo da el sentido y la intensidad, cuánto se separa. */
const TINTA_DIF = "rgb(var(--rmcf-ink-rgb) / .85)";
const fondoDif = (d: number | null, tenue = false) => (d == null || tenue ? "transparent" : `rgb(var(--rmcf-ink-rgb) / ${(0.05 + Math.min(0.2, Math.abs(d) / 250)).toFixed(3)})`);
/* Las barras divergentes, de −TOPE_DIF a +TOPE_DIF % (lo que pasa, a tope con una marca): la misma escala en todas las filas. */
const TOPE_DIF = 60;
/* La pista de las barras divergentes, con el mismo ancho máximo en «Métrica a métrica» y en «Acciones por 90′» (tercera vuelta visual, 16/12/2026, jueces: «la misma escala visual en los dos bloques»): cada lado, como mucho la mitad de esa pista. */
const PISTA = "mx-auto w-full min-w-0 max-w-[18rem]";

function Comparacion({ a, b, quien, frente, equipo = false, sinLectura = false, extra, fijas, ejes }: { a: Lado; b: Lado; quien: string; frente: string; equipo?: boolean; sinLectura?: boolean; extra?: ReactNode; fijas?: Fijas; ejes?: EjeRadar[] }) {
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
  /* La cifra principal de cada cabecera: la del índice si la hay (la del titular), si no, la de sus sumas. */
  const cifra = (l: Lado, lado: "va" | "vb"): Cifra => {
    if (l.cifra) return l.cifra;
    const s = l.per?.momentos.total;
    return { m: fijas?.mMin?.[lado] ?? (s && s.min ? s.m / s.min : null), hsr: fijas?.hsrMin?.[lado] ?? (s && s.min ? s.hsr / s.min : null) };
  };
  /* Las filas de «Métrica a métrica»: en «Partido», las del titular salen de su mismo cálculo (una cifra, un valor). */
  const filasMet =
    listo && sA && sB
      ? METRICAS.map((m) => {
          const fija = mom === "total" ? fijas?.[m.k] : undefined;
          return { m, va: fija ? fija.va : m.valor(sA), vb: fija ? fija.vb : m.valor(sB) };
        })
      : [];
  const masSepara = cortoMom || !(conMuestra(sA) && conMuestra(sB)) ? null : filasMet.map((x) => ({ ...x, d: difPct(x.va, x.vb) })).filter((x) => x.d != null).sort((x, y) => Math.abs(y.d!) - Math.abs(x.d!))[0];
  /* Acciones por 90′, ordenadas por diferencia (las que no llegan a 10 entre los dos, al final). */
  /* 27/12/2026 (análisis y marketing: «B 1217′ en Métrica y 1216′ en Acciones»): los mismos minutos que «Métrica a métrica» (el total de momentos). */
  const minAccA = listo ? (a.per!.momentos.total?.min ?? a.per!.minAcc) : 0;
  const minAccB = listo ? (b.per!.momentos.total?.min ?? b.per!.minAcc) : 0;
  const filasAcc = listo
    ? ACC.map((k) => {
        const ka = a.per!.acciones[k];
        const kb = b.per!.acciones[k];
        const va = minAccA ? (ka / minAccA) * 90 : null;
        const vb = minAccB ? (kb / minAccB) * 90 : null;
        return { k, ka, kb, va, vb, d: difPct(va, vb), sinPct: ka + kb < MIN_ACCIONES, tend: Math.min(ka, kb) < MIN_ACC_FIRME };
      }).sort((x, y) => Number(x.sinPct) - Number(y.sinPct) || Number(x.tend) - Number(y.tend) || Math.abs(y.d ?? 0) - Math.abs(x.d ?? 0))
    : [];
  /* 27/12/2026 (análisis y fútbol: «Presiones +115 % con 5 acciones»): el titular sólo con acciones de MIN_ACC_FIRME o más en los dos lados; si ninguna llega, en recuentos y sin %. */
  const accTop = filasAcc.find((x) => !x.sinPct && !x.tend && x.d != null);
  const accMas = [...filasAcc].sort((x, y) => y.ka - x.ka)[0];
  const todasTend = filasAcc.length > 0 && filasAcc.every((x) => x.tend || x.sinPct);
  /* El momento que más se separa (m/min, firme: 10′ o más en los dos lados), para la cabecera plegada de «Los 10 momentos». */
  const momTop = listo
    ? MOMENTOS.filter((x) => x.k !== "total")
        .map((x) => ({ ...x, f: filaMomento(a.per!, b.per!, x.k, tendenciaB) }))
        .filter((x) => x.f.ok && !x.f.corto && x.f.m?.d != null)
        .sort((x, y) => Math.abs(y.f.m!.d!) - Math.abs(x.f.m!.d!))[0]
    : undefined;
  return (
    <div className="space-y-4">
      {/* A y B, con su color: la leyenda de todo lo de abajo (jueces: «que el color se entienda sin leer»). */}
      <CabeceraAB a={a} b={b} cifraA={cifra(a, "va")} cifraB={cifra(b, "vb")} avisoB={tendenciaB ? `tendencia · ${nB} ${nB === 1 ? "jornada" : "jornadas"}` : undefined} />
      <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {ejes && <BloqueRadar ejes={ejes} tenue={tendenciaB} />}
        {!listo ? (
          <p className={`self-start rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-white/65 ${ejes ? "" : "lg:col-span-2"}`}>{a.vacio ?? b.vacio ?? "Cargando…"}</p>
        ) : (
          <Bloque
            titulo={`Métrica a métrica · ${nombreMomento(mom)}`}
            frase={masSepara ? `${sinParentesis(masSepara.m.t)}, la que más se separa: ${signoPct(masSepara.d!)}` : cortoMom ? `Menos de ${MIN_MOMENTO_FIRME}′ en un lado: sólo las cifras` : undefined}
            className={`w-full min-w-0 ${ejes ? "" : "lg:col-span-2"}`}
            accion={
              <span className="font-mono text-[11px] tabular-nums text-white/50">
                A {fmt(sA?.min)}′ · B {fmt(sB?.min)}′
              </span>
            }
            info={
              <>
                Cada fila: A a la izquierda, B a la derecha. La barra sale del centro (0 %) hacia quien hace más, en su color, en % de B (de −{TOPE_DIF} a +{TOPE_DIF} %; lo que pasa, a tope). El cambio, (A − B) / B, en gris: más no es siempre mejor. Todo por minuto o por 90′; la velocidad punta, la media de sus puntas. Minutos: A {fmt(sA?.min, 1)}′ · B {fmt(sB?.min, 1)}′{baseB ? ` (${baseB})` : ""}{equipo ? " (minutos de jugador)" : ""}.
                {cortoMom ? ` Menos de ${MIN_MOMENTO_FIRME}′ en un lado: sin porcentaje, sólo las cifras de cada lado (tendencia).` : tendenciaB ? ` Tendencia: B es la ${baseB}.` : ""}
                {sinMuestra.length > 0 ? ` Sin comparar (menos de ${MIN_COMPARA}′ en un lado): ${sinMuestra.map((m) => `${m.t} (${fmt(a.per!.momentos[m.k]?.min, 1)}′ / ${fmt(b.per!.momentos[m.k]?.min, 1)}′)`).join(", ")}. Un GPS no fiable no entra nunca.` : ""} {COMO_MEDIA}
              </>
            }
          >
            {/* Tercera vuelta visual (16/12/2026): en el móvil la fila se desliza con fundido (antes se cortaba sin aviso). */}
            <FilaConFundido etiqueta="Momentos">
              <div className="shrink-0">
                <Segmentos pequeño valor={mom} onCambia={setMom} etiqueta="Momento" opciones={MOMENTOS.map((m) => ({ k: m.k, t: m.t, off: !(conMuestra(a.per!.momentos[m.k]) && conMuestra(b.per!.momentos[m.k])) && m.k !== mom }))} />
              </div>
            </FilaConFundido>
            {conMuestra(sA) && conMuestra(sB) ? (
              <>
                <CabezaDif />
                <ul className="mt-1.5 space-y-2">
                  {filasMet.map(({ m, va, vb }) => (
                    <FilaDif key={m.k} t={sinParentesis(m.t)} u={m.u} dec={m.dec} va={va} vb={vb} titulo={`${m.t}: A ${fmt(va, m.dec)}${m.abs ? ` (${m.abs(sA!)})` : ""} · B ${fmt(vb, m.dec)}${m.abs ? ` (${m.abs(sB!)})` : ""} ${m.u}`} tenue={tenueMom} sinPct={cortoMom} />
                  ))}
                  {mom === "total" && extra}
                </ul>
              </>
            ) : (
              <p className="mt-3 text-sm text-white/60">
                En «{nombreMomento(mom)}» hay menos de {MIN_COMPARA}′ en un lado ({fmt(sA?.min, 1)}′ frente a {fmt(sB?.min, 1)}′): no se compara.
              </p>
            )}
          </Bloque>
        )}
      </div>
      {listo && (
        <>
          {!sinLectura && <Lectura a={a.per!} b={b.per!} quien={quien} frente={frente} equipo={equipo} tendencia={tendenciaB} baseB={baseB} />}
          {/* Los 10 momentos, plegados (jueces, 16/12/2026: «unas 30 cifras antes de ver el mensaje»). */}
          {/* Segunda vuelta visual (jueces: «parece una franja vacía»): flecha ▸ y, plegado, el momento que más se separa con su cifra. */}
          <details className="group rounded-2xl border border-white/10 bg-white/[0.03]">
            <summary className="flex min-h-[52px] cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 sm:px-5 [&::-webkit-details-marker]:hidden">
              <span aria-hidden className="inline-block text-sm text-[#C8A96B] transition-transform group-open:rotate-90">
                ▸
              </span>
              <span className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">Los 10 momentos, uno a uno</span>
              {momTop ? (
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-white" title={`${momTop.t}: A ${fmt(momTop.f.m!.va)} · B ${fmt(momTop.f.m!.vb)} m/min, en ${fmt(momTop.f.sa?.min)}′ y ${fmt(momTop.f.sb?.min)}′`}>
                  {momTop.t}, el que más se separa
                  <span className="font-mono text-xs font-normal text-white/55">m/min</span>
                  <Delta pct={momTop.f.m!.d} />
                </span>
              ) : null}
              <span className="ml-auto text-[11px] text-white/50 group-open:hidden">Ver los 10</span>
            </summary>
            <PerfilMomentos a={a.per!} b={b.per!} actual={mom} elige={setMom} tendenciaB={tendenciaB} baseB={baseB} jugadas={a.jugadas} />
          </details>
          <QueHacemos a={a.per!} b={b.per!} quien={quien} tendenciaB={tendenciaB} baseB={baseB} />
          <Bloque
            className="w-full min-w-0"
            titulo={`Acciones por 90′${equipo ? " · por jugador de campo" : ""}`}
            frase={
              accTop ? (
                <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>{`${sinParentesis(ACC_T[accTop.k])}, la que más se separa: ${signoPct(accTop.d!)}`}</span>
                  {tendenciaB && <Pastilla color={ESTADO.neutro}>tendencia</Pastilla>}
                </span>
              ) : accMas ? (
                <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>{`${fmt(accMas.ka) || "0"} ${sinParentesis(ACC_T[accMas.k]).toLowerCase()} en ${fmt(minAccA)}′ (B, ${fmt(accMas.vb, 1)} por 90′)`}</span>
                  <Pastilla color={ESTADO.neutro} titulo={`Ninguna acción llega a ${MIN_ACC_FIRME} en los dos lados: todo es tendencia, sin porcentaje en el titular`}>
                    tendencia
                  </Pastilla>
                </span>
              ) : undefined
            }
            accion={
              <span className="font-mono text-[11px] tabular-nums text-white/50">
                A {fmt(minAccA)}′ · B {fmt(minAccB)}′
              </span>
            }
            info={
              <>
                Ordenadas por cuánto se separan. Al pasar por cada fila, cuántas hizo cada uno{b.media && nB > 1 ? " (B, sumadas sus jornadas)" : ""}. Debajo de cada nombre, su base: cuántas hizo cada uno y en cuántos minutos («A 3 en 99′»). Si uno de los dos tiene menos de {MIN_ACC_FIRME}, el % va en una pastilla gris con «tendencia» (no es un hallazgo); con menos de {MIN_ACCIONES}, sin porcentaje (al final). Desmarques: suma de rupturas, apoyos y desmarques laterales. Minutos: A {fmt(minAccA)}′ · B {fmt(minAccB)}′{baseB ? ` (${baseB})` : ""}, los mismos que «Métrica a métrica». El titular sólo da un % si la acción llega a {MIN_ACC_FIRME} en los dos lados.{todasTend ? " Aquí ninguna llega: todo es tendencia (dicho una vez, arriba)." : ""} Toca una acción para verla en vídeo.{tendenciaB ? ` Tendencia: B es la ${baseB}.` : ""}
              </>
            }
          >
            {a.per!.minAcc >= MIN_COMPARA && b.per!.minAcc >= MIN_COMPARA ? (
              <>
                <CabezaDif />
                <ul className="mt-1.5 space-y-2">
                  {filasAcc.map((x) => (
                    <FilaDif
                      key={x.k}
                      t={sinParentesis(ACC_T[x.k])}
                      u="por 90′"
                      dec={1}
                      va={x.va}
                      vb={x.vb}
                      titulo={`${ACC_T[x.k]}: ${fmt(x.ka) || "0"} frente a ${fmt(x.kb) || "0"} (A ${fmt(x.va, 1)} · B ${fmt(x.vb, 1)} por 90′)`}
                      base={`A ${fmt(x.ka) || "0"} en ${fmt(minAccA)}′ · B ${fmt(x.kb) || "0"} en ${fmt(minAccB)}′`}
                      sinPct={x.sinPct}
                      tendencia={x.tend && !x.sinPct}
                      rotuloTendencia={!todasTend}
                      tenue={tendenciaB}
                      enlace={a.jugadas ? { partido: a.jugadas.partido, params: { vista: "acciones", jugador: a.jugadas.quien, tipo: TIPO_ACC[x.k] } } : undefined}
                    />
                  ))}
                </ul>
              </>
            ) : (
              <p className="text-sm text-white/60">Menos de {MIN_COMPARA}′ en un lado: no se compara.</p>
            )}
          </Bloque>
        </>
      )}
    </div>
  );
}

/*
| A Y B (segunda vuelta visual, 16/12/2026, jueces: «2 cifras de 32 px en cada
| tarjeta, metros/min y HSR/min, con el delta en un chip entre ambas»). En el
| escritorio, A · chips · B en una fila; en el móvil, los chips entre las dos.
*/
function CabeceraAB({ a, b, cifraA, cifraB, avisoB }: { a: Lado; b: Lado; cifraA: Cifra; cifraB: Cifra; avisoB?: string }) {
  const dm = difPct(cifraA.m, cifraB.m);
  const dh = difPct(cifraA.hsr, cifraB.hsr);
  return (
    <div className="grid min-w-0 gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-stretch">
      <Tarjeta lado={a} color={MAS} letra="A" cifra={cifraA} />
      {(dm != null || dh != null) && (
        <div className="flex items-center justify-center gap-2 sm:flex-col sm:gap-1.5" aria-label="A frente a B">
          <span className="font-mono text-[9.5px] font-bold uppercase tracking-[0.18em] text-white/45">A vs B</span>
          {dm != null && (
            <span className="inline-flex items-center gap-1 whitespace-nowrap text-[10.5px] text-white/60" title={`Metros por minuto: A ${fmt(cifraA.m)} · B ${fmt(cifraB.m)} (cada uno en su tarjeta)`}>
              m/min <Delta pct={dm} />
            </span>
          )}
          {dh != null && (
            <span className="inline-flex items-center gap-1 whitespace-nowrap text-[10.5px] text-white/60" title={`Carrera rápida (HSR) por minuto: A ${fmt(cifraA.hsr, 1)} · B ${fmt(cifraB.hsr, 1)}`}>
              HSR <Delta pct={dh} />
            </span>
          )}
        </div>
      )}
      <Tarjeta lado={b} color={MENOS} letra="B" cifra={cifraB} aviso={avisoB} />
    </div>
  );
}

/* La cabecera de cada lado: dorsal (o su letra), nombre, base y sus dos cifras a 32 px (metros/min y HSR/min). */
function Tarjeta({ lado, color, letra, aviso, cifra }: { lado: Lado; color: string; letra: string; aviso?: string; cifra: Cifra }) {
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-2.5" style={{ borderLeftColor: color, borderLeftWidth: 4 }}>
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-mono text-xl font-bold tabular-nums text-white" style={{ background: `${color}26`, boxShadow: `inset 0 0 0 1.5px ${color}` }} aria-label={lado.dorsal != null ? `Dorsal ${lado.dorsal}` : `Lado ${letra}`}>
          {lado.dorsal ?? letra}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex min-w-0 items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/55">
            <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
            {letra}
            {aviso && <Pastilla color={ESTADO.neutro}>{aviso}</Pastilla>}
          </p>
          <p className="truncate text-sm font-semibold text-white" title={lado.titulo}>
            {lado.titulo}
          </p>
          <p className="truncate text-[11px] text-white/50" title={lado.sub}>
            {lado.sub}
          </p>
        </div>
      </div>
      {(cifra.m != null || cifra.hsr != null) && (
        <div className="grid grid-cols-2 gap-2">
          {[
            { v: cifra.m, dec: 0, u: "m/min", t: "Metros por minuto" },
            { v: cifra.hsr, dec: 1, u: "HSR m/min", t: "Carrera rápida (HSR, más de 21 km/h) por minuto" },
          ]
            .filter((x) => x.v != null)
            .map((x) => (
            <div key={x.u} className="min-w-0" title={x.t}>
              <span className="block font-mono text-[32px] font-bold leading-none tabular-nums tracking-tight text-white">{fmt(x.v, x.dec)}</span>
              <span className="mt-1 block font-mono text-[10px] uppercase tracking-[0.12em] text-white/50">{x.u}</span>
            </div>
          ))}
        </div>
      )}
      {/* Ficha y seguimiento con el jugador ya elegido (jueces, 07/12/2026, tarde). */}
      {lado.jugador && <EnlacesJugador jugador={lado.jugador} destinos={["ficha", "seguimiento"]} />}
    </div>
  );
}

/* La cabecera de las barras divergentes: hacia qué lado hace más cada uno. */
function CabezaDif() {
  return (
    <div className="mt-3 grid grid-cols-[2.8rem_minmax(0,1fr)_2.8rem_5.6rem] items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-white/45 sm:grid-cols-[10rem_3.2rem_minmax(0,1fr)_3.2rem_6rem]">
      <span className="hidden sm:block" />
      <span className="inline-flex items-center justify-end gap-1">
        <span className="inline-block h-2 w-2 rounded-full sm:hidden" style={{ background: MAS }} aria-hidden />A
      </span>
      {/* Tercera vuelta visual (16/12/2026): en el móvil, sólo «A · B» con sus puntos (la cabecera se partía en tres líneas). */}
      <span className={`${PISTA} hidden items-center justify-between sm:flex`}>
        <span className="inline-flex items-center gap-1">
          <span className="inline-block h-2 w-2 rounded-full" style={{ background: MAS }} aria-hidden />‹ A más
        </span>
        <span className="inline-flex items-center gap-1">
          B más ›<span className="inline-block h-2 w-2 rounded-full" style={{ background: MENOS }} aria-hidden />
        </span>
      </span>
      <span aria-hidden className="text-center sm:hidden">·</span>
      <span className="inline-flex items-center gap-1">
        B<span className="inline-block h-2 w-2 rounded-full sm:hidden" style={{ background: MENOS }} aria-hidden />
      </span>
      <span />
    </div>
  );
}

/*
| BARRA DIVERGENTE (rediseño visual, 16/12/2026): A a la izquierda, B a la
| derecha; desde el centro (0 %), la barra va hacia quien hace más, en su color,
| con su largo en % de B (tope ±TOPE_DIF). El cambio, en un Delta neutro (carga).
| Con menos de 10′ en un lado o de 10 acciones entre los dos: sin barra ni %, las
| dos cifras. En el móvil, el nombre en su propia línea.
*/
/* `base`: la cuenta de cada lado («A 3 en 99′ · B 11 en 826′»); `tendencia`: pocas acciones, el % en una pastilla gris con «tendencia» (segunda vuelta visual, 16/12/2026). */
function FilaDif({ t, u, dec, va, vb, tenue = false, sinPct = false, titulo, base, tendencia = false, rotuloTendencia = true, enlace }: { t: string; u: string; dec: number; va: number | null; vb: number | null; tenue?: boolean; sinPct?: boolean; titulo?: string; base?: string; tendencia?: boolean; rotuloTendencia?: boolean; enlace?: { partido: string; params: Record<string, string> } }) {
  const d = difPct(va, vb);
  const ver = !sinPct && d != null;
  const w = ver ? (Math.min(TOPE_DIF, Math.abs(d)) / TOPE_DIF) * 50 : 0;
  const pasa = ver && Math.abs(d) > TOPE_DIF;
  return (
    <li className="grid min-w-0 grid-cols-[2.8rem_minmax(0,1fr)_2.8rem_5.6rem] items-center gap-x-1.5 gap-y-0.5 text-xs sm:grid-cols-[10rem_3.2rem_minmax(0,1fr)_3.2rem_6rem]" style={tenue ? { opacity: 0.6 } : undefined} title={titulo ?? `${t}: A ${fmt(va, dec)} · B ${fmt(vb, dec)} ${u}`}>
      {/* 27/12/2026 (los tres jueces: «la base se corta, “A 9 en 98′ · B 185 en 121…”»): sin truncate, en dos líneas si hace falta. */}
      <span className="col-span-4 min-w-0 break-words text-white/75 sm:col-span-1">
        {enlace ? (
          <EnlaceVista partido={enlace.partido} params={enlace.params} className="underline decoration-white/25 underline-offset-2 hover:text-white hover:decoration-[#C8A96B]" title={`${t}: verlas en vídeo, en Acciones`}>
            {t}
          </EnlaceVista>
        ) : (
          t
        )}{" "}
        <span className="text-white/40">{u}</span>
        {base && <span className="block font-mono text-[10px] leading-snug tabular-nums text-white/45">{base}</span>}
      </span>
      <span className="text-right font-mono font-semibold tabular-nums text-white">{fmt(va, dec)}</span>
      <span className={`${PISTA} relative block h-3 rounded-full bg-white/[0.05]`}>
        <span aria-hidden className="absolute -inset-y-1 left-1/2 block w-px" style={{ background: tinta(0.45) }} />
        {w > 0 && <span className="absolute inset-y-0 block" style={{ width: `${w}%`, ...(d! > 0 ? { right: "50%", borderRadius: "999px 0 0 999px" } : { left: "50%", borderRadius: "0 999px 999px 0" }), background: d! > 0 ? MAS : MENOS }} />}
        {pasa && (
          <span aria-hidden className={`absolute -top-1 text-[10px] font-bold leading-none text-white/70 ${d! > 0 ? "left-0" : "right-0"}`}>
            {d! > 0 ? "‹" : "›"}
          </span>
        )}
      </span>
      <span className="font-mono tabular-nums text-white/70">{fmt(vb, dec)}</span>
      <span className="flex flex-col items-end gap-0.5 whitespace-nowrap text-right">
        {ver && !tendencia ? <Delta pct={d} /> : null}
        {ver && tendencia ? (
          <Pastilla color={ESTADO.neutro} titulo="Pocas acciones: tendencia, no un hallazgo">
            {signoPct(d)}
          </Pastilla>
        ) : null}
        {rotuloTendencia && (tendencia || sinPct) ? <span className="font-mono text-[9.5px] uppercase tracking-[0.12em] text-white/45">tendencia</span> : null}
      </span>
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
          <span className="block font-mono text-[10.5px] tabular-nums leading-tight text-white/75">
            {fmt(x.va, x.dec)} · {fmt(x.vb, x.dec)} en {fmt(x.minCorto)}′
          </span>
        </button>
      );
    return (
      <button type="button" onClick={() => elige(k)} className="block w-full rounded-md px-1 py-0.5 text-center" style={{ background: fondoDif(d, tenue), opacity: tenue ? 0.6 : 1 }} title={`A ${fmt(x.va, x.dec)} · B ${fmt(x.vb, x.dec)} m/min`}>
        <span className="block font-mono text-xs font-semibold tabular-nums" style={{ color: TINTA_DIF }}>
          {d == null ? "" : Math.abs(d) < 0.5 ? "=" : signo(d)}
        </span>
        <span className="block font-mono text-[10.5px] tabular-nums text-white/55">
          {fmt(x.va, x.dec)} · {fmt(x.vb, x.dec)}
        </span>
      </button>
    );
  };
  return (
    <div className="min-w-0 px-3 pb-3 sm:px-4 sm:pb-4" aria-label="Perfil por momentos">
      <div className="flex items-center gap-2 text-[11px] text-white/55">
        <span>Toca uno para verlo métrica a métrica.</span>
        <InfoTip etiqueta="Cómo se leen los momentos">
          Metros por minuto y HSR por minuto en cada momento: arriba la diferencia, (A − B) / B, en gris (+ A hace más, − A hace menos; más oscuro, más se separa; más no es siempre mejor); debajo, A · B. Con menos de {MIN_MOMENTO_FIRME}′ en un lado, sin porcentaje: las dos cifras y los minutos («11,3 · 4,0 en 8′»). El HSR se atenúa también si en un momento de menos de {MIN_MOMENTO_HSR}′ un lado baja de {HSR_BAJO} m/min.
          {tendenciaB ? ` Todo atenuado: B es la ${baseB}, tendencia hasta tener ${MIN_JORNADAS_MEDIA}.` : ""}
        </InfoTip>
      </div>
      <div className="mt-2 grid grid-cols-[minmax(0,1fr)_5.5rem_5.5rem] items-center gap-x-2 gap-y-1 text-xs">
        <span />
        <span className="text-center font-mono text-[10px] uppercase tracking-[0.12em] text-white/50">m/min</span>
        <span className="text-center font-mono text-[10px] uppercase tracking-[0.12em] text-white/50">HSR/min</span>
        {MOMENTOS.map(({ k, t }) => {
          const f = filaMomento(a, b, k, tendenciaB);
          const fase = FASE_JUGADAS[k];
          return (
            <div key={k} className={`col-span-3 grid grid-cols-subgrid items-center rounded-lg px-1 py-0.5 ${actual === k ? "bg-white/[0.06]" : "hover:bg-white/[0.04]"}`}>
              <span className="min-w-0 text-white/80">
                <button type="button" onClick={() => elige(k)} aria-pressed={actual === k} className="block w-full min-w-0 text-left">
                  <span className="block truncate">{t}</span>
                  <span className="block font-mono text-[10.5px] text-white/40">
                    {fmt(f.sa?.min, 0)}′/{fmt(f.sb?.min, 0)}′{f.corto ? " · tendencia" : ""}
                    {/* La fila «Partido» dice su base absoluta: «B: media de 1 jornada». */}
                    {k === "total" && baseB ? ` · B: ${baseB}` : ""}
                  </span>
                </button>
                {jugadas && fase && (
                  <EnlaceVista partido={jugadas.partido} params={{ vista: "secuencias", fase, quien: jugadas.quien }} className="mt-0.5 inline-block min-h-[28px] text-[11px] text-white/70 underline decoration-[#C8A96B] underline-offset-2 hover:text-white" title={`Sus jugadas en «${t}», en la pestaña Jugadas`}>
                    ▶ sus jugadas
                  </EnlaceVista>
                )}
              </span>
              {celda(f.m, k)}
              {celda(f.h, k)}
            </div>
          );
        })}
      </div>
    </div>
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
  const contando = peor.que === "hsr" ? "contando las carreras a más de 21 km/h" : "contando los metros por minuto";
  const texto = `${quien} · ${peor.t}: ${metrica} ${signo(peor.c.d!)} (${fmt(peor.c.va, peor.c.dec)} frente a ${fmt(peor.c.vb, peor.c.dec)} m/min, en ${fmt(peor.minA)}′ frente a ${fmt(peor.minB)}′) → tarea de ${TAREA[peor.k]}, ${contando}${tendenciaB ? ` (tendencia: B es la ${baseB})` : ""}`;
  return (
    <Entrenar>
      <section className="min-w-0 rounded-2xl border border-[#C8A96B]/30 bg-[#C8A96B]/[0.06] p-3 sm:p-4" aria-label="Qué hacemos">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">Qué hacemos</p>
          <Pastilla color={ESTADO.alto} fuerte>
            {peor.t} · {metrica} {signo(peor.c.d!)}
          </Pastilla>
          <InfoTip etiqueta="Qué hacemos, entero">{texto}.</InfoTip>
        </div>
        <p className="mt-1 truncate text-sm text-white/85" title={texto}>
          Tarea de {TAREA[peor.k]}
        </p>
        <LlevarAlMicrociclo texto={`${texto}.`} className="mt-2" />
      </section>
    </Entrenar>
  );
}

/* La línea de lectura (sólo sin índice): lo que más se separa en con balón, sin balón y HSR, con su base; con una media de menos de 3 jornadas, como tendencia. */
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
  /* La fase que más cambia, en la frase. */
  const top = FASES.map((f, i) => ({ f, dp: (fa.mins[i] / fa.tot) * 100 - (fb.mins[i] / fb.tot) * 100 })).sort((x, y) => Math.abs(y.dp) - Math.abs(x.dp))[0];
  return (
    <Bloque
      titulo="Reparto del tiempo por fases"
      frase={top && Math.abs(top.dp) >= 0.5 ? `${top.f.t}, la que más cambia: ${top.dp > 0 ? "+" : "−"}${fmt(Math.abs(top.dp))} pt` : "El mismo reparto"}
      info={`% de las seis fases del balón en juego. Balón en juego: A ${fmt(fa.enJuego, 1)}′ · B ${fmt(fb.enJuego, 1)}′${b.per!.jornadas > 1 ? " (media por partido)" : ""}. Al pasar por cada tramo, sus minutos.`}
    >
      {[
        ["A", fa, MAS],
        ["B", fb, MENOS],
      ].map(([letra, f, color]) => {
        const x = f as typeof fa;
        return (
          <div key={letra as string} className="mt-2 flex items-center gap-2">
            <span className="inline-flex w-5 shrink-0 items-center gap-1 font-mono text-xs font-bold text-white/70">
              <span className="inline-block h-2 w-2 rounded-full" style={{ background: color as string }} aria-hidden />
              {letra as string}
            </span>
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
            <li key={f.k} className="flex min-w-0 items-center gap-1.5" title={`A ${fmt(fa.mins[i], 1)}′ (${fmt(pa)} %) · B ${fmt(fb.mins[i], 1)}′ (${fmt(pb)} %)`}>
              <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: f.c }} aria-hidden />
              <span className="min-w-0 flex-1 truncate text-white/75">{f.t}</span>
              <span className="shrink-0 font-mono tabular-nums text-white/70">
                {fmt(pa)} · {fmt(pb)} %
              </span>
              <span className="w-12 shrink-0 text-right font-mono font-semibold tabular-nums" style={{ color: Math.abs(dp) < 1 ? "rgb(var(--rmcf-ink-rgb) / .55)" : TINTA_DIF }}>
                {Math.abs(dp) < 0.5 ? "=" : `${dp > 0 ? "+" : "−"}${fmt(Math.abs(dp))} pt`}
              </span>
            </li>
          );
        })}
      </ul>
    </Bloque>
  );
}
