"use client";

/*
|--------------------------------------------------------------------------
| CONDICIONAL (03/12/2026)
|--------------------------------------------------------------------------
|
| El GPS del partido (Catapult, 10 Hz) repartido por momentos del juego con
| Opta y Hudl: con balón y sin balón del equipo, él en la jugada, transiciones,
| ataque y defensa organizados y balón parado. Tres vistas: Equipo, Jugador y
| «Cómo se calcula» (los relojes cuadrados, las pruebas y lo que queda fuera).
| Datos: `lib/condicional.ts` y `scripts/condicional/gps-partido.mjs`.
|
| Reglas de los expertos (fútbol y datos, 03/12/2026): nada con GPS no fiable en
| medias ni rankings; porteros aparte; un «por minuto» sólo con muestra
| suficiente (MIN_MUESTRA); los minutos, los del GPS; más metros no es mejor:
| cada gráfico lleva su lectura táctica.
|
| Rediseño visual (16/12/2026, los tres jueces: «se lee como un informe y no como un
| panel»): barra fija de 56 px (BarraCondicional) con las pestañas fijas debajo; cada
| bloque con el kit (components/condicional/kit.tsx): titular de una línea, cifra
| héroe, gráfico y lo explicativo al ⓘ.
*/

import { ProcesarAhora } from "@/components/condicional/ProcesarAhora";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { Activity, ArrowLeftRight, BookOpen, ChevronDown, Info, Radar, CheckCircle2, Clapperboard, ClipboardList, Film, Gauge, Hourglass, PieChart, Presentation, Rocket, ShieldCheck, Swords, Target, Timer, Users, XCircle, CalendarRange } from "lucide-react";

import { EnlacesJugador, hrefJugador } from "@/components/individual/EnlacesJugador";

import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { EsqueletoPantalla, EstadoVacio } from "@/components/ui/estados";
import { Notice, Segmented } from "@/components/abp/ui";
import { Pestanas, usePestanaUrl } from "@/components/analisis/Pestanas";
import { reintentaDocsOpta, useDocsOpta } from "@/hooks/useDocsOpta";
import { VistaSecuencias } from "@/components/condicional/Secuencias";
import { VistaPost } from "@/components/condicional/PostPartido";
import { VistaComparar } from "@/components/condicional/Comparar";
import { VistaPartidos } from "@/components/condicional/CompararPartidos";
import { SusAcciones, VistaAcciones } from "@/components/condicional/Acciones";
import { MEJOR, ORO, PEOR, tinta } from "@/components/data/graficas";
import { Anillo, BarraBanda, Bloque, CalorSuave, Delta, Desplegable, ESTADO, Heroe, InfoTip, Micro, ORO_CP, Pastilla, type PuntoMini } from "@/components/condicional/kit";
import { EnlaceVista, IndiceFijo, PistaMas, Plegable, basePerdidas, useEstrecho } from "@/components/condicional/utiles";
import { enlaceConPartido } from "@/lib/post-partido";
import {
  DOC_INDICE_CONDICIONAL,
  HX,
  HY,
  MIN_MUESTRA,
  MIN_MUESTRA_JUGADA,
  MIN_TENDENCIA,
  REGLA_MUESTRA,
  PUESTO_ES,
  deCampo,
  docPartidoCondicional,
  ejeMinutos,
  fmt,
  mediaEquipo,
  nombresCortos,
  pct,
  puestoEn,
  mediana,
  type AccTemporada,
  type ClaveMomento,
  type FilaIndice,
  type IndiceCondicional,
  type JugadorCondicional,
  type Metricas,
  type PartidoCondicional,
} from "@/lib/condicional";

import { Entrenar, useTextosEntrenar } from "@/components/ui/textos-analisis";
import { PlantillaLunes, filasLunes, compensatorios, leFaltan, baseFalta, colorPct, decisionCorta, COLOR_ESTADO, REGLA_LUNES, LINEA_PLURAL, type FilaLunes } from "@/components/condicional/PlantillaLunes";
import { CAIDA, QuienSeCae, SusTramos } from "@/components/condicional/Fatiga";
import { SuTemporada, SuPeorEscenario } from "@/components/condicional/SuTemporada";
import { resumenComparativa, type JugadorResumen, type ResumenComparativa } from "@/lib/condicional-partidos";
import { accHoy, difPct, refEquipo, refJugador, refPuesto, refPuestoAcc, percentilDe, textoRefEquipo, textoRefJugador, textoRefPuesto, TEXTO_ESTADO, MIN_ENTERO, MIN_REF_JUGADOR, MIN_TRAMO_CAIDA, type RefPuesto } from "@/lib/condicional-referencia";
/* Colores: con balón azul, sin balón naranja, parado gris; las transiciones, más vivas. */
const AZUL = "#4F8FE8";
const NARANJA = PEOR;
const VERDE = MEJOR;
const ROJO = "#E5484D";
const COLOR: Partial<Record<ClaveMomento, string>> = {
  ataqueOrg: AZUL,
  transOf: VERDE,
  abpOf: "#8E7CF0",
  defensaOrg: NARANJA,
  transDef: ROJO,
  abpDef: "#C46BD0",
  parado: "rgb(var(--rmcf-ink-rgb) / .35)",
};
const CORTOS: Partial<Record<ClaveMomento, string>> = {
  ataqueOrg: "Ataque organizado",
  transOf: "Tras robar",
  abpOf: "ABP a favor",
  defensaOrg: "Defensa organizada",
  transDef: "Tras perder",
  abpDef: "ABP en contra",
  parado: "Juego detenido",
  yoConBalon: "Él en la jugada",
};
const MOMENTOS_JUEGO: ClaveMomento[] = ["ataqueOrg", "transOf", "abpOf", "defensaOrg", "transDef", "abpDef", "parado"];
const FASES_ANILLO: ClaveMomento[] = ["ataqueOrg", "transOf", "abpOf", "abpDef", "transDef", "defensaOrg"];

const VISTAS = ["equipo", "jugador", "comparar", "partidos", "acciones", "secuencias", "post", "metodo"] as const;
type Vista = (typeof VISTAS)[number];

/** Un «por minuto» con su muestra: si es corta, null (y se enseña el absoluto). */
type PorMinuto = "mMin" | "hsrMin" | "hmldMin" | "explMin";
const porMinutoSeguro = (x: Metricas, clave: PorMinuto, minimo = MIN_MUESTRA) => (x.min >= minimo ? (x[clave] ?? null) : null);
/* 03/12/2026 (el analista): HSR, HMLD y distancia explosiva, con su nombre de siempre. */
const NOMBRE_METRICA: Record<PorMinuto, { corto: string; largo: string }> = {
  hsrMin: { corto: "HSR", largo: "HSR · m/min a más de 21 km/h" },
  hmldMin: { corto: "HMLD", largo: "HMLD · m/min con potencia metabólica > 25,5 W/kg" },
  explMin: { corto: "Explosiva", largo: "Distancia explosiva · m/min de HMLD por debajo de 21 km/h" },
  mMin: { corto: "Metros", largo: "m/min" },
};

export function PantallaCondicional() {
  const { docs: [indice], cargando } = useDocsOpta<[IndiceCondicional]>(DOC_INDICE_CONDICIONAL);
  const partidos = indice?.partidos ?? [];
  /* El partido, en la dirección (03/12/2026, jueces): se comparte por WhatsApp tal cual. */
  const [elegido, setElegido] = usePestanaUrl<string>("partido", partidos.map((x) => x.partido), partidos[0]?.partido ?? "");
  /*
  | 03/12/2026 (jueces: «se queda en Cargando»): el partido se pide A LA VEZ que el
  | índice, con la pista de la dirección (?partido=) o del último que se abrió en
  | este aparato. Antes se esperaba al índice para pedir el partido.
  */
  const pista = useSyncExternalStore(sinSuscripcion, leePista, () => null);
  const partidoId = elegido || partidos[0]?.partido || (cargando ? pista : null);
  const otros = useMemo(() => (indice?.partidos ?? []).filter((x) => x.partido !== partidoId), [indice, partidoId]);

  /*
  | LA BARRA FIJA DEL ÁREA (16/12/2026, rediseño visual, los tres jueces: «700 px de
  | cabecera repetida en las 8 pestañas»). `--alto-app` guarda el alto de la barra de
  | la app; dentro del partido, `--alto-cabecera` pasa a ser ese alto + los 3,5 rem de
  | la barra del Condicional, así que las pestañas y todo lo que se pega debajo
  | (índices, filtros de Jugadas, láminas del Post) baja solo, sin tocar sus archivos.
  */
  return (
    <main className="min-h-screen bg-[#0B0F14] text-white" style={{ "--alto-app": "var(--alto-cabecera, 0px)" } as CSSProperties}>
      <div className="flex">
        <Sidebar />
        <section className="flex min-w-0 flex-1 flex-col">
          <Topbar />
          <div className="mx-auto w-full max-w-[1400px] space-y-5 px-4 pb-5 sm:px-6 lg:px-10 xl:pr-16">
            {cargando && !indice && !partidoId ? (
              <>
                <BarraCondicional partidos={partidos} actual={partidoId} elige={setElegido} />
                <Esperando titulo="Condicional" />
              </>
            ) : !partidoId ? (
              <>
                <BarraCondicional partidos={partidos} actual={partidoId} elige={setElegido} />
                <EstadoVacio icon={Activity} titulo="Aún no hay partidos con GPS" texto="Deja la exportación en bruto de Catapult en la carpeta CONDICIONAL de la jornada y se procesa sola." />
              </>
            ) : (
              <Partido key={partidoId} id={partidoId} otros={otros} todos={indice?.partidos ?? []} partidos={partidos} elige={setElegido} />
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

const PISTA = "condicional:ultimo";
const sinSuscripcion = () => () => {};
const leePista = () => {
  try {
    return new URLSearchParams(window.location.search).get("partido") || window.localStorage.getItem(PISTA);
  } catch {
    return null;
  }
};

/*
| DE JORNADA EN JORNADA (03/12/2026, jueces: «no hay forma evidente de ir a otra
| jornada»): la anterior y la siguiente a un toque, sin perder la pestaña ni el
| jugador (van en la dirección). Con una sola, se dice que es la primera.
| 16/12/2026 (rediseño): dentro de la barra fija; en el móvil, sólo el selector.
*/
function Jornadas({ partidos, actual, elige }: { partidos: FilaIndice[]; actual: string | null; elige: (id: string) => void }) {
  /* El índice va del más reciente al más antiguo. */
  const i = Math.max(0, partidos.findIndex((x) => x.partido === actual));
  const anterior = partidos[i + 1];
  const siguiente = partidos[i - 1];
  const etiqueta = (x: FilaIndice) => `${x.jornada ? `J${x.jornada} · ` : ""}${x.rival}`;
  /* 27/12/2026 (jueces: «J17 · Huesca (20,» cortado a 390 px): en estrecho, la opción sin fecha. */
  const estrecho = useEstrecho(640);
  const flecha = "hidden min-h-[36px] min-w-[32px] items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] px-1.5 text-sm text-white/75 transition hover:bg-white/[0.07] disabled:opacity-30 sm:inline-flex";
  return (
    <div className="flex min-w-0 items-center gap-1">
      <button type="button" className={flecha} disabled={!anterior} onClick={() => anterior && elige(anterior.partido)} aria-label={anterior ? `Jornada anterior: ${etiqueta(anterior)}` : "No hay jornada anterior con GPS"} title={anterior ? etiqueta(anterior) : "No hay jornada anterior con GPS"}>
        ‹
      </button>
      {partidos.length > 1 ? (
        <select aria-label="Partido" value={partidos[i]?.partido ?? ""} onChange={(e) => elige(e.target.value)} className="min-h-[36px] w-[132px] min-w-0 rounded-lg border border-white/10 bg-[#0B0F14] px-1.5 text-[13px] text-white sm:w-auto sm:max-w-[240px] sm:px-2">
          {partidos.map((x) => (
            <option key={x.partido} value={x.partido}>
              {estrecho ? etiqueta(x) : `${etiqueta(x)} (${fechaLarga(x.fecha)})`}
            </option>
          ))}
        </select>
      ) : (
        <span className="max-w-[150px] truncate px-1 text-[13px] text-white/70 sm:max-w-none" title="Primera jornada con GPS: la siguiente sale sola cuando se deje su carpeta en CONDICIONAL">
          {etiqueta(partidos[0])}
        </span>
      )}
      <button type="button" className={flecha} disabled={!siguiente} onClick={() => siguiente && elige(siguiente.partido)} aria-label={siguiente ? `Jornada siguiente: ${etiqueta(siguiente)}` : "No hay jornada siguiente con GPS"} title={siguiente ? etiqueta(siguiente) : "No hay jornada siguiente con GPS"}>
        ›
      </button>
    </div>
  );
}

function Esperando({ titulo, claves = [DOC_INDICE_CONDICIONAL] }: { titulo: string; claves?: string[] }) {
  const [tarda, setTarda] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setTarda(true), 15000);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <div className="space-y-3">
      {tarda && (
        <Notice tone="warn" title="Está tardando más de lo normal">
          El servidor puede estar despertando.{" "}
          <button type="button" onClick={() => reintentaDocsOpta(claves)} className="font-semibold text-[#C8A96B] underline-offset-2 hover:underline">
            Reintentar
          </button>
        </Notice>
      )}
      <EsqueletoPantalla titulo={titulo} />
    </div>
  );
}

function Partido({ id, otros, todos, partidos, elige }: { id: string; otros: FilaIndice[]; todos: FilaIndice[]; partidos: FilaIndice[]; elige: (id: string) => void }) {
  const { docs: [p], cargando } = useDocsOpta<[PartidoCondicional]>(docPartidoCondicional(id));
  useEffect(() => {
    if (!p) return;
    try {
      window.localStorage.setItem(PISTA, id);
    } catch {
      /* sin almacenamiento: sólo se pierde la pista */
    }
  }, [p, id]);
  const [vista, setVista] = usePestanaUrl<Vista>("vista", VISTAS, "equipo");
  /* useMemo (05/12/2026, revisión): con un array nuevo en cada render, el Post partido rehacía sus cuentas y sus oyentes con cada flecha. */
  const orden = useMemo(() => (p?.jugadores ?? []).filter((j) => j.jugo && j.momentos).sort((a, b) => Number(Boolean(b.fiable)) - Number(Boolean(a.fiable)) || b.momentos!.total.min - a.momentos!.total.min), [p]);
  /* El jugador, en la dirección (?jugador=ID): desde cualquier nombre de la vista de equipo se abre el suyo. */
  const [jugadorId, setJugadorId] = usePestanaUrl<string>("jugador", orden.map((j) => j.playerId), orden[0]?.playerId ?? "");
  const abre = (pid: string) => {
    setJugadorId(pid);
    setVista("jugador");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  /*
  | 16/12/2026 (jueces: «Plantilla del lunes», «Su temporada», «¿Quién se cae?»): el
  | resumen por jugador del partido abierto, el del índice (el mismo que usan las
  | demás pestañas); si el índice aún no lo trae, se calcula con la misma función.
  */
  const rs = useMemo<JugadorResumen[]>(() => {
    if (!p) return [];
    const delIndice = todos.find((f) => f.partido === p.partido)?.comparativa?.jugadores;
    return delIndice?.length ? delIndice : (resumenComparativa(p).jugadores ?? []);
  }, [p, todos]);
  const lunes = useMemo(() => (p ? filasLunes(todos, p.partido, rs) : []), [p, todos, rs]);
  /* El HSR del equipo frente a la referencia única, para la conclusión del gráfico de la Plantilla (16/12/2026, 2.ª vuelta). */
  const hsrEquipo = useMemo(() => {
    if (!p) return null;
    const r = refEquipo(todos, p.partido, (c) => c.hsrMin);
    const d = difPct(mediaEquipo(p.jugadores, "total").hsrMin, r);
    return r && d != null ? { pct: d, n: r.n } : null;
  }, [p, todos]);
  const estilo = { "--alto-cabecera": "calc(var(--alto-app, 0px) + 3.5rem)" } as CSSProperties;
  if (cargando && !p)
    return (
      <div className="space-y-5" style={estilo}>
        <BarraCondicional partidos={partidos} actual={id} elige={elige} />
        <Esperando titulo="el partido" claves={[docPartidoCondicional(id)]} />
      </div>
    );
  if (!p)
    return (
      <div className="space-y-5" style={estilo}>
        <BarraCondicional partidos={partidos} actual={id} elige={elige} />
        <EstadoVacio icon={Activity} titulo="No se encuentra este partido" texto="Vuelve a procesar su carpeta de CONDICIONAL." />
      </div>
    );

  /*
  | 16/12/2026 (rediseño visual): la barra fija y, justo debajo, las pestañas (fijas
  | también): en el primer pantallazo de cualquier pestaña, a ~110 px del borde. Las
  | cifras del partido y la Plantilla del lunes, dentro de «Equipo».
  */
  return (
    <div className="space-y-5" style={estilo}>
      <BarraCondicional partidos={partidos} actual={id} elige={elige} p={p} todos={todos} />
      <Pestanas
        etiqueta="Vista"
        valor={vista}
        onCambia={setVista}
        opciones={[
          { clave: "equipo", label: "Equipo", icono: Users },
          { clave: "jugador", label: "Jugador", icono: Gauge },
          /* 07/12/2026 (el analista): un jugador frente a otro, a sí mismo o a su media; y el equipo. */
          { clave: "comparar", label: "Comparar", corto: "Comparar", icono: ArrowLeftRight },
          /* 16/12/2026 (el analista): todos los partidos de la temporada, comparados entre sí. */
          { clave: "partidos", label: "Partidos", corto: "Partidos", icono: CalendarRange },
          { clave: "acciones", label: "Acciones", icono: Rocket },
          { clave: "secuencias", label: "Jugadas", icono: Clapperboard },
          { clave: "post", label: "Post partido", corto: "Post", icono: Presentation },
          { clave: "metodo", label: "Cómo se calcula", corto: "Método", icono: ShieldCheck },
        ]}
      />
      {vista === "equipo" && <VistaEquipo p={p} abre={abre} otros={otros} todos={todos} rs={rs} lunes={lunes} hsrEquipo={hsrEquipo} />}
      {vista === "jugador" && <VistaJugador p={p} js={orden} id={jugadorId} setId={setJugadorId} todos={todos} rs={rs} lunes={lunes} ir={() => { setVista("acciones"); window.scrollTo({ top: 0, behavior: "smooth" }); }} />}
      {vista === "comparar" && <VistaComparar p={p} todos={todos} />}
      {vista === "partidos" && <VistaPartidos p={p} todos={todos} />}
      {vista === "acciones" && <VistaAcciones p={p} abre={abre} otros={otros} todos={todos} />}
      {vista === "secuencias" && <VistaSecuencias p={p} abre={abre} unSolo={!otros.length} />}
      {vista === "post" && <VistaPost p={p} js={orden} otros={otros} todos={todos} />}
      {vista === "metodo" && <VistaMetodo p={p} ir={setVista} todos={todos} lunes={lunes} />}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  CABECERA                                                           */
/* ------------------------------------------------------------------ */

/* «32.6 %» → «32,6 %»: los textos que escribe el motor, con la coma de España. */
const coma = (t: string | null | undefined) => String(t ?? "").replace(/(\d)\.(\d)/g, "$1,$2");
/*
| El motivo de «fuera de las cuentas» dentro de un paréntesis (16/12/2026, jueces:
| «(señal GPS mala (55,8 % buena…))»): su propio paréntesis final pasa a «: …».
*/
const motivoDicho = (t: string | null | undefined) => coma(t).replace(/\s*\(([^()]*)\)\s*$/, ": $1");

/* La altura media (en % del campo, 0 = nuestra portería) y el carril de una huella de casillas. */
function alturaDe(celdas: number[]) {
  let suma = 0;
  let sx = 0;
  let sy = 0;
  celdas.forEach((v, i) => {
    suma += v;
    sx += v * ((i % HX) + 0.5);
    sy += v * (Math.floor(i / HX) + 0.5);
  });
  if (!suma) return null;
  return { x: (sx / suma / HX) * 100, y: (sy / suma / HY) * 100 };
}
const carril = (y: number) => (y < 38 ? "el carril derecho" : y > 62 ? "el carril izquierdo" : "el centro");

/* «2026-11-29» → «29/11/2026». */
const fechaLarga = (iso: string) => (/^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10).split("-").reverse().join("/") : iso);

/* La presión tras pérdida de un partido del índice: % de pérdidas con 2 o más encima en 5 s (la cifra de cabecera del área). */
const presionDos = (c: ResumenComparativa) => (c.tp?.perdidas ? (100 * c.tp.dosEncima) / c.tp.perdidas : null);
/* «+6 %» con su signo (null → «—»). */
const signoPct = (d: number | null) => (d == null ? "—" : `${Math.round(d) > 0 ? "+" : ""}${Math.round(d)} %`);
/* Sin balón frente a con balón de un partido del índice (%). */
const brechaDe = (c: ResumenComparativa) => (c.momentos.sinBalon?.mMin && c.momentos.conBalon?.mMin ? pct(c.momentos.sinBalon.mMin, c.momentos.conBalon.mMin) : null);
/*
| 27/12/2026 (fútbol: «112, +1 % aquí y 111,7, 0 % en Partidos»): el ritmo de hoy, de la
| misma fuente que la referencia y que Partidos (la fila del índice), con un decimal.
*/
const ritmoHoy = (todos: FilaIndice[] | undefined, p: PartidoCondicional) => todos?.find((f) => f.partido === p.partido)?.comparativa?.mMin ?? mediaEquipo(p.jugadores, "total").mMin;
/* El % del balón en juego con balón nuestro: la misma cuenta en la cifra de arriba y en el reloj de las fases (27/12/2026, marketing: «46 % y 45 %»). */
function minutosFases(p: PartidoCondicional) {
  const n = Math.max(1, p.jugadores.filter(deCampo).length);
  return FASES_ANILLO.map((k) => p.equipo.fases?.[k] ?? mediaEquipo(p.jugadores, k).min / n);
}
function conBalonPct(p: PartidoCondicional) {
  const mins = minutosFases(p);
  const total = mins.reduce((s, v) => s + v, 0);
  return total ? Math.round(((mins[0] + mins[1] + mins[2]) / total) * 100) : 0;
}

/*
| LA TEMPORADA DEL EQUIPO EN UN MICROGRÁFICO (16/12/2026, rediseño): cada partido con
| GPS por fecha, el abierto en oro (con su cifra de hoy), el resto del índice.
*/
function serieEquipo(todos: FilaIndice[], p: PartidoCondicional, val: (c: ResumenComparativa) => number | null | undefined, hoy: number | null, dec = 0): PuntoMini[] {
  const filas = todos.some((f) => f.partido === p.partido) ? todos : [...todos, { partido: p.partido, jornada: p.jornada, rival: p.rival, fecha: p.fecha } as FilaIndice];
  return [...filas]
    .filter((f) => f.partido === p.partido || f.comparativa)
    .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)))
    .map((f) => {
      const actual = f.partido === p.partido;
      const v = actual ? hoy : (val(f.comparativa!) ?? null);
      return { v, actual, titulo: `${f.jornada ? `J${f.jornada} · ` : ""}${f.rival}: ${v == null ? "sin dato" : fmt(v, dec)}` };
    });
}

/*
| LA BARRA DEL CONDICIONAL (16/12/2026, rediseño visual): una sola franja de 56 px,
| fija al bajar: «Condicional ⓘ» · jornada · marcador · m/min · ↻ · «Ir a ▾» ·
| «fuera de las cuentas». Lo que antes ocupaba 700 px (párrafo, Procesar, cuatro
| tarjetas y nueve enlaces) va al ⓘ, al menú o a «Equipo».
*/
function BarraCondicional({ partidos, actual, elige, p, todos }: { partidos: FilaIndice[]; actual: string | null; elige: (id: string) => void; p?: PartidoCondicional; todos?: FilaIndice[] }) {
  const tot = p ? { mMin: ritmoHoy(todos, p) } : null;
  const refM = p && todos ? refEquipo(todos, p.partido, (c) => c.mMin) : null;
  const fuera = p ? p.jugadores.filter((j) => j.jugo && !j.fiable) : [];
  const err = p?.relojes.gpsOpta.length ? Math.max(...p.relojes.gpsOpta.map((r) => r.err)) : null;
  const casa = p?.campo ? (String(p.campo).toUpperCase() === "HOME" ? "en casa" : "fuera de casa") : null;
  return (
    <div style={{ top: "var(--alto-app, 0px)" }} className="sticky z-30 -mx-4 flex h-14 items-center gap-2 border-b border-white/10 bg-[#0B0F14]/95 px-4 backdrop-blur sm:-mx-6 sm:gap-3 sm:px-6 lg:-mx-10 lg:px-10" aria-label="Condicional: el partido">
      <div className="flex shrink-0 items-center">
        <h1 className="hidden font-mono text-[13px] font-bold uppercase tracking-[0.22em] text-[#C8A96B] sm:block">Condicional</h1>
        {/* Un desplegable y no un InfoTip: pegado al borde izquierdo, el globo centrado se salía de la pantalla. */}
        <Desplegable etiqueta="Qué es el área Condicional" boton={<Info size={15} aria-hidden />} lado="izquierda" ancho={340}>
          {() => (
            <p className="p-1.5 text-xs leading-relaxed text-white/80">
          El GPS de cada jugador, décima a décima, repartido por lo que pasaba en el partido: con balón, sin balón, transiciones, ABP y juego detenido. GPS, Opta y Hudl van sincronizados al segundo, y se comprueba en cada partido
          {err != null ? ` (relojes comprobados: ±${fmt(err, 1)} m; el detalle, en «Cómo se calcula»)` : ""}.
          {p?.momentosDe === "opta" ? " Momentos del juego sacados de Opta." : ""}
          {fuera.length ? ` Fuera de las cuentas: ${fuera.map((j) => `${j.nombre}${j.motivo ? ` (${motivoDicho(j.motivo)})` : ""}`).join(" · ")}. Su GPS no es fiable en este partido: no entra en medias, rankings ni mapas.` : ""}
            </p>
          )}
        </Desplegable>
      </div>
      {partidos.length ? <Jornadas partidos={partidos} actual={actual} elige={elige} /> : null}
      {p ? (
        <span className="flex min-w-0 shrink-0 items-baseline gap-1.5" title={`${p.jornada ? `J${p.jornada} · ` : ""}vs ${p.rival}${casa ? `, ${casa}` : ""} · ${fechaLarga(p.fecha)}`}>
          <b className="font-mono text-2xl font-bold leading-none tabular-nums text-white">
            {p.goles.nuestros ?? "?"}-{p.goles.suyos ?? "?"}
          </b>
          <span className="hidden max-w-[140px] truncate text-xs text-white/50 xl:inline">vs {p.rival}</span>
        </span>
      ) : null}
      {tot ? (
        <span className="hidden shrink-0 items-center gap-1.5 md:inline-flex" title={refM ? `Metros por minuto por jugador de campo; ${signoPct(difPct(tot.mMin, refM))} ${textoRefEquipo(refM)} (${fmt(refM.media)} m/min)` : "Metros por minuto por jugador de campo"}>
          <b className="font-mono text-lg font-bold tabular-nums text-white">{fmt(tot.mMin, 1)}</b>
          <span className="font-mono text-[11px] text-white/50">m/min</span>
          {refM ? <Delta pct={difPct(tot.mMin, refM)} /> : null}
        </span>
      ) : null}
      {/* 27/12/2026 (jueces): sin reloj de arena en la barra; «momentos sacados de Opta» queda en el ⓘ. */}
      {fuera.length ? (
        <span className="hidden min-w-0 lg:inline-flex">
          <Pastilla color={ESTADO.alto} titulo={fuera.map((j) => `${j.nombre}: ${motivoDicho(j.motivo) || "GPS no fiable"}. No entra en medias, rankings ni mapas.`).join(" · ")}>
            {fuera.length} fuera de las cuentas
          </Pastilla>
        </span>
      ) : null}
      <div className="ml-auto flex shrink-0 items-center gap-1.5">
        {/* 07/12/2026 (el analista): lanzarlo desde la app sin esperar a la pasada automática. */}
        <ProcesarAhora />
        {p ? <IrA p={p} /> : null}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  «IR A ▾»: lo que completa el partido (03/12/2026; menú, 16/12/2026) */
/* ------------------------------------------------------------------ */

/* shrink-0 (05/12/2026): en la fila con desplazamiento del móvil se aplastaban y los textos se montaban. */
const ENLACE = "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs text-white/75 transition hover:bg-white/[0.06] hover:text-white";

function IrA({ p }: { p: PartidoCondicional }) {
  const rival = encodeURIComponent(p.rival);
  const ic = "shrink-0 text-[#C8A96B]";
  /* 14/12/2026 (marketing): los dos más usados primero (Robos, pérdidas y faltas; Ficha del rival) y el plan con el rival ya elegido. */
  const enlaces: { href: string; texto: string; icono: ReactNode }[] = [
    { href: enlaceConPartido("/laboratorio/transiciones", { fecha: String(p.fecha).slice(0, 10), rival: p.rival }), texto: "Robos, pérdidas y faltas", icono: <Swords size={14} className={ic} aria-hidden /> },
    { href: `/rivals?equipo=${rival}`, texto: `Ficha del ${p.rival}`, icono: <Users size={14} className={ic} aria-hidden /> },
    { href: "/microcycles?informe=post", texto: "Informe post del partido", icono: <ClipboardList size={14} className={ic} aria-hidden /> },
    { href: "/match-plans", texto: "Vídeo del partido", icono: <Film size={14} className={ic} aria-hidden /> },
    { href: `/setpieces_def?vista=clips`, texto: "Nuestro ABP en vídeo", icono: <Target size={14} className={ic} aria-hidden /> },
    { href: "/microcycles", texto: "Microciclo de la semana", icono: <ClipboardList size={14} className={ic} aria-hidden /> },
    { href: `/match-preparation?equipo=${rival}`, texto: "Plan de partido", icono: <Target size={14} className={ic} aria-hidden /> },
    { href: `/scout-rival-abp?equipo=${rival}`, texto: `ABP del ${p.rival}`, icono: <Target size={14} className={ic} aria-hidden /> },
    /* 13/12/2026: la réplica en 2D de este partido. */
    { href: `/laboratorio/replica?partido=${p.partido}`, texto: "Réplica en 2D", icono: <Radar size={14} className={ic} aria-hidden /> },
  ];
  const item = "flex min-h-[38px] items-center gap-2 rounded-lg px-2.5 text-[13px] text-white/85 hover:bg-white/[0.06] hover:text-white";
  return (
    <Desplegable
      etiqueta="Ir a: este partido en el resto de la plataforma"
      boton={
        <>
          Ir a <ChevronDown size={14} aria-hidden />
        </>
      }
      ancho={290}
    >
      {(cierra) => (
        <nav aria-label="Este partido en el resto de la plataforma" className="grid gap-0.5">
          <span className="px-2.5 pb-1 pt-0.5 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/45">Este partido</span>
          <span onClickCapture={cierra} className="contents">
            <EnlaceVista partido={p.partido} params={{ vista: "post" }} className={item}>
              <Presentation size={14} className={ic} aria-hidden /> Post partido (lámina)
            </EnlaceVista>
          </span>
          {enlaces.map((e) => (
            <Link key={e.href} href={e.href} className={item} onClick={cierra}>
              {e.icono}
              {e.texto}
            </Link>
          ))}
          <span onClickCapture={cierra} className="contents">
            <EnlaceVista partido={p.partido} params={{ vista: "metodo" }} className={`${item} border-t border-white/10`}>
              <ShieldCheck size={14} className={ic} aria-hidden /> Cómo se calcula (relojes y pruebas)
            </EnlaceVista>
          </span>
        </nav>
      )}
    </Desplegable>
  );
}

/*
| LAS CUATRO CIFRAS DEL PARTIDO (04/12/2026; 16/12/2026, rediseño visual: «una sola
| cifra grande con su comparación y un micrográfico de 15 barras»). Cada una con
| Heroe: el cambio frente a la referencia única (neutro: la carga no es buena ni
| mala) y la temporada, la jornada abierta en oro y la raya en la media de los otros
| (29/12/2026: de sus 3 últimos partidos con GPS antes del abierto, como los preparadores).
| Las frases («más no es mejor», «lo ideal, cerca de 0», la posesión), al ⓘ.
*/
function CifrasEquipo({ p, todos }: { p: PartidoCondicional; todos: FilaIndice[] }) {
  const conB = mediaEquipo(p.jugadores, "conBalon");
  const sinB = mediaEquipo(p.jugadores, "sinBalon");
  const tot = mediaEquipo(p.jugadores, "total");
  const posNuestra = conBalonPct(p);
  const ritmo = ritmoHoy(todos, p);
  const sens = p.relojes.pruebas?.sensibilidad;
  /* 16/12/2026 (jueces: «la misma pregunta da +6, +5 y +3 %»): la referencia única; desde el 29/12/2026, la media de sus 3 ÚLTIMOS partidos con GPS antes del abierto. */
  const refM = refEquipo(todos, p.partido, (c) => c.mMin);
  const refH = refEquipo(todos, p.partido, (c) => c.hsrMin);
  const refB = refEquipo(todos, p.partido, brechaDe);
  const refJ = refEquipo(todos, p.partido, (c) => c.enJuegoMin);
  const bp = basePerdidas(p);
  const brecha = pct(sinB.mMin, conB.mMin);
  const vs = (r: { media: number } | null, d = 0) => (r ? ` vs ${fmt(r.media, d)}` : "");
  /* 16/12/2026 (rediseño, 2.ª vuelta, análisis: «“SIN BALÓN VS…” y “BALÓN EN JUE…” recortados en el móvil»): rótulos cortos a 390 px. */
  const estrecho = useEstrecho(640);
  /* 16/12/2026 (3.ª vuelta, análisis: «una leyenda mínima del micrográfico en el ⓘ»): la misma frase en las cuatro. */
  const nSerie = serieEquipo(todos, p, () => null, null).length;
  const leyenda = ` Barras: los ${nSerie} partidos con GPS de la temporada, la dorada es hoy; la raya discontinua, la media de sus 3 últimos partidos con GPS antes de hoy.`;
  return (
    <div className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
      <Heroe
        etiqueta={estrecho ? "Ritmo" : "Ritmo · m/min"}
        valor={fmt(ritmo, 1)}
        delta={refM ? <Delta pct={difPct(ritmo, refM)} sufijo={vs(refM, 1)} /> : <Pastilla color={ESTADO.neutro}>primer partido · tendencia</Pastilla>}
        serie={serieEquipo(todos, p, (c) => c.mMin, ritmo, 1)}
        media={refM?.media}
        info={
          <>
            Metros por minuto por jugador de campo con GPS fiable (HSR {fmt(tot.hsrMin, 1)} · HMLD {fmt(tot.hmldMin, 1)} m/min).{" "}
            {refM ? `${signoPct(difPct(ritmo, refM))} ${textoRefEquipo(refM)} (${fmt(refM.media, 1)} m/min; de ${fmt(refM.min)} a ${fmt(refM.max)}). La misma cifra y la misma cuenta que en Partidos.` : "Primer partido con GPS: aún no hay con qué comparar (sale con la siguiente jornada)."} Más no es mejor: depende del partido.{leyenda}
          </>
        }
      />
      <Heroe
        etiqueta={estrecho ? "HSR" : "HSR · m/min"}
        valor={fmt(tot.hsrMin, 1)}
        delta={refH ? <Delta pct={difPct(tot.hsrMin, refH)} sufijo={vs(refH, 1)} /> : null}
        serie={serieEquipo(todos, p, (c) => c.hsrMin, tot.hsrMin, 1)}
        media={refH?.media}
        info={<>Carrera rápida: metros por minuto a más de 21 km/h, por jugador de campo. {refH ? `${signoPct(difPct(tot.hsrMin, refH))} ${textoRefEquipo(refH)} (${fmt(refH.media, 1)}; de ${fmt(refH.min, 1)} a ${fmt(refH.max, 1)}).` : ""} Más no es mejor: dice cuánta carga lleva la semana.{leyenda}</>}
      />
      <Heroe
        etiqueta={estrecho ? "Sin vs con" : "Sin balón vs con balón"}
        valor={`${brecha > 0 ? "+" : ""}${brecha} %`}
        delta={refB ? <Delta puntos={brecha - refB.media} sufijo={` vs ${refB.media > 0 ? "+" : ""}${Math.round(refB.media)} %`} /> : null}
        serie={serieEquipo(todos, p, brechaDe, brecha)}
        media={refB?.media}
        info={
          <>
            {brecha > 0 ? `Corremos un ${brecha} % más sin balón que con él` : `Corremos un ${Math.abs(brecha)} % más con balón que sin él`} ({fmt(sinB.mMin)} m/min sin balón · {fmt(conB.mMin)} con balón). Lo ideal, cerca de 0 o por debajo.
            {p.controles?.brecha?.ic90 ? ` ${p.controles.brecha.aFavor} de ${p.controles.brecha.n} jugadores corren más sin balón.` : sens ? ` Se mantiene aunque el reloj se mueva 2 s (de +${fmt(Math.min(sens.menos2.brecha, sens.mas2.brecha), 0)} a +${fmt(Math.max(sens.menos2.brecha, sens.mas2.brecha), 0)} %).` : ""}
            {refB ? ` ${refB.n === 1 ? "Su último partido" : `Sus ${refB.n} últimos partidos`} con GPS, ${Math.round(refB.media)} % de media (el cambio, en puntos).` : ""}
            {leyenda} Hacia arriba, más carrera sin balón; hacia abajo (bajo la raya del cero), más con balón.
          </>
        }
      />
      <Heroe
        etiqueta={estrecho ? "En juego" : "Balón en juego"}
        valor={`${fmt(p.equipo.enJuegoMin)}′`}
        delta={refJ ? <Delta pct={difPct(p.equipo.enJuegoMin, refJ)} sufijo={` vs ${fmt(refJ.media)}′`} /> : null}
        serie={serieEquipo(todos, p, (c) => c.enJuegoMin, p.equipo.enJuegoMin)}
        media={refJ?.media}
        pie={`con balón nuestro: ${posNuestra} % del tiempo en juego`}
        info={
          <>
            Minutos con el balón en juego. {p.equipo.robosEnJuego} recuperaciones y {p.equipo.perdidasEnJuego} pérdidas en juego{bp.medidas != null && bp.sinMedir ? ` (${bp.medidas} con dato de presión)` : ""}. Con balón nuestro, {posNuestra} % del tiempo en juego (la misma cuenta que el reloj de las fases): más balón nuestro = menos carrera sin balón.
            {refJ ? ` ${textoRefEquipo(refJ)} (${fmt(refJ.media)}′).` : ""}
            {leyenda}
          </>
        }
      />
    </div>
  );
}

/*
| QUÉ TOCA EN EL MICROCICLO (03/12/2026, el experto de fútbol): tres lecturas
| sacadas del propio partido, cada una con su cifra y su base. Sin tareas
| inventadas: la carga y la fase que más cuesta.
*/
function QueToca({ p, abre, otros, todos, lunes }: { p: PartidoCondicional; abre: (id: string) => void; otros: FilaIndice[]; todos: FilaIndice[]; lunes: FilaLunes[] }) {
  const campo = p.jugadores.filter(deCampo);
  /* La tarea concreta sólo con «Qué entrenar» encendido en Ajustes, como el resto del área. */
  const entrenar = useTextosEntrenar();
  const ataque = mediaEquipo(p.jugadores, "ataqueOrg");
  const tdef = mediaEquipo(p.jugadores, "transDef");
  /*
  | Reacción tras perder, DENTRO DE SU LÍNEA (auditoría de fútbol, 03/12/2026): un
  | central o un pivote que vigila no presiona como un extremo. Más de un 15 % por
  | debajo de la mediana de los de su línea (con 3 o más de esa línea; si no, del equipo).
  */
  const refTdef = (j: JugadorCondicional) => {
    const misma = campo.filter((x) => x.puesto === j.puesto && x.momentos!.transDef.min >= MIN_MUESTRA).map((x) => x.momentos!.transDef.hmldMin ?? 0);
    return misma.length >= 3 ? (mediana(misma) ?? tdef.hmldMin) : tdef.hmldMin;
  };
  const lentos = campo.filter((j) => j.momentos!.transDef.min >= MIN_MUESTRA && (j.momentos!.transDef.hmldMin ?? 0) < refTdef(j) * 0.85);
  const nc = nombresCortos(p.jugadores.map((x) => x.nombre));
  const lista = (js: JugadorCondicional[], extra?: (j: JugadorCondicional) => string) =>
    js.map((j, i) => (
      <span key={j.playerId}>
        {i ? ", " : ""}
        <Nombre j={j} abre={abre} texto={nc.get(j.nombre)} />
        {extra ? ` ${extra(j)}` : ""}
      </span>
    ));
  /*
  | 04/12/2026 (expertos): «Tres conclusiones y qué hacemos», bajo las cifras de
  | arriba. Cada una con su cifra grande, su referencia y su sentido.
  | 05/12/2026 (expertos): un minigráfico bajo cada cifra; el titular ya no repite
  | la cifra (sólo la conclusión); el vídeo, en un botón visible con el partido
  | elegido; y con un solo partido con GPS, la marca «tendencia» en las tres.
  */
  const fecha = String(p.fecha).slice(0, 10);
  const boton = "inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-[#C8A96B]/45 bg-black/20 px-2.5 text-xs font-semibold text-white hover:border-[#C8A96B]";
  /* 11/12/2026 (jueces): cada conclusión con su muestra; «tendencia» en el titular si la base es corta (no sólo con un partido). */
  /* 27/12/2026 (marketing: «el título promete “qué hacemos” y sólo se ve en el ⓘ»): `hacemos`, una línea visible en cada tarjeta. */
  const lecturas: { titulo: string; cifra: string; base?: string; ref: string; grafico: ReactNode; titular: ReactNode; texto: ReactNode; accion: ReactNode; hacemos: ReactNode; video?: ReactNode; tendencia?: string }[] = [];
  const bp = basePerdidas(p);
  /*
  | 16/12/2026 (jueces: «el compensatorio que ya existe, intégralo en la plantilla, no lo
  | dupliques»): la primera conclusión es el resumen de la Plantilla del lunes (la misma
  | cuenta, filasLunes), con el que más atención necesita de cada estado.
  */
  if (lunes.length) {
    const cuenta = (e: FilaLunes["d"]["estado"]) => lunes.filter((f) => f.d.estado === e);
    const sobre = cuenta("sobre");
    /* 16/12/2026 (2.ª vuelta): los compensatorios de 15′ o más; las entradas cortas, aparte (compensatorios, la misma cuenta que la Plantilla). */
    const { largos, cortas, primero } = compensatorios(lunes);
    const bajo = cuenta("falta");
    const nivel = cuenta("nivel");
    const ncL = nombresCortos(lunes.map((f) => f.j.nombre));
    /*
    | 16/12/2026 (rediseño, 2.ª vuelta, fútbol: «“12 de 14” no tiene base y no cuadra con
    | el titular de la Plantilla, “7 por encima · 1 compensatorio · 2 en su nivel”»): la
    | misma cuenta y los mismos rótulos que la Plantilla (compensatorios: los de 15′ o
    | más; las entradas cortas, aparte) y la cifra dice qué cuenta.
    */
    const barras = [
      { k: "sobre", t: "Por encima", n: sobre.length, c: COLOR_ESTADO.sobre },
      { k: "comp", t: "Compensatorio", n: largos.length, c: COLOR_ESTADO.compensa },
      { k: "cortas", t: "Entrada corta", n: cortas.length, c: `${COLOR_ESTADO.compensa}88` },
      { k: "falta", t: "Por debajo", n: bajo.length, c: COLOR_ESTADO.falta },
      { k: "nivel", t: "En su nivel", n: nivel.length, c: COLOR_ESTADO.nivel },
      { k: "sinRef", t: "Sin referencia", n: cuenta("sinRef").length, c: COLOR_ESTADO.sinRef },
    ].filter((x) => x.n);
    const [cifraN, cifraQue] = sobre.length ? [sobre.length, "por encima de lo suyo"] : largos.length ? [largos.length, "con compensatorio"] : bajo.length ? [bajo.length, "por debajo de lo suyo"] : [nivel.length, "en su nivel"];
    lecturas.push({
      titulo: "Carga del partido",
      cifra: `${cifraN} de ${lunes.length}`,
      base: cifraQue,
      ref: `de los ${lunes.length} jugadores de campo con GPS fiable, ${cifraN} ${cifraQue} (metros u HSR por encima del 120 % de la media de sus 3 últimos partidos de 45′ o más; entre 80 y 120 %, en su nivel; con menos de 45′, compensatorio, y con menos de 15′, entrada corta) · la misma cuenta que la Plantilla del lunes`,
      grafico: (
        <div className="space-y-1 text-xs">
          {barras.map((x) => (
            <div key={x.k} className="grid grid-cols-[minmax(0,7.5rem)_1fr_auto] items-center gap-2">
              <span className="truncate text-white/70">{x.t}</span>
              <span className="relative h-2 rounded-full bg-white/10" aria-hidden>
                <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(x.n / lunes.length) * 100}%`, background: x.c }} />
              </span>
              <span className="tabular-nums text-white/70">{x.n}</span>
            </div>
          ))}
        </div>
      ),
      /* 16/12/2026 (rediseño): el titular en una línea; el compensatorio y las entradas cortas, al ⓘ. */
      titular: sobre.length ? (
        <>Por encima: {sobre.slice(0, 3).map((f, i) => <span key={f.j.id}>{i ? ", " : ""}<button type="button" onClick={() => abre(f.j.id)} className="underline decoration-white/20 underline-offset-2 hover:decoration-[#C8A96B]">{ncL.get(f.j.nombre)}</button></span>)}{sobre.length > 3 ? "…" : ""}</>
      ) : primero ? (
        <>Compensatorio primero: <button type="button" onClick={() => abre(primero.j.id)} className="underline decoration-white/20 underline-offset-2 hover:decoration-[#C8A96B]">{ncL.get(primero.j.nombre)}</button></>
      ) : (
        <>Todos en su nivel o por debajo: recuperación en MD+1</>
      ),
      texto: (
        <>
          {primero?.falta ? <>Compensatorio, primero {ncL.get(primero.j.nombre)}: {leFaltan(primero.falta)} ({baseFalta(primero.falta, primero.j.puesto)}). </> : largos.length ? <>{largos.length} con compensatorio. </> : null}
          {cortas.length ? <>Aparte, {cortas.length} {cortas.length === 1 ? "entrada corta" : "entradas cortas"} de menos de 15′ (cifra orientativa). </> : null}
          {REGLA_LUNES}
        </>
      ),
      accion: <>MD+1: recuperación para los que jugaron {MIN_ENTERO}′ o más; compensatorio para los de menos de 45′ con lo que les falta. MD+2 según el semáforo de cada uno.</>,
      hacemos: <>MD+1: recuperación los de {MIN_ENTERO}′ o más; compensatorio los de menos de 45′.</>,
      video: (
        <>
          <a href="#lunes" className={boton}>
            <Users size={13} className="text-[#C8A96B]" aria-hidden /> Ver la plantilla ↓
          </a>
          <Link href="/microcycles" className={boton}>
            <ClipboardList size={13} className="text-[#C8A96B]" aria-hidden /> Abrir el microciclo
          </Link>
        </>
      ),
    });
  }
  /* Los minutos de la fase en el reloj del partido (no la suma de los jugadores): con menos de MIN_MUESTRA no se calcula; hasta MIN_TENDENCIA, tendencia. */
  const minTdef = p.equipo.fases?.transDef ?? null;
  const dorg = mediaEquipo(p.jugadores, "defensaOrg");
  const minDorg = p.equipo.fases?.defensaOrg ?? null;
  if (ataque.min && tdef.min && (minTdef == null || minTdef >= MIN_MUESTRA)) {
    /* 27/12/2026 (fútbol): también la defensa organizada, para no leer «perder» como lo único caro. */
    const conDorg = dorg.min > 0 && (minDorg == null || minDorg >= MIN_MUESTRA);
    const maxH = Math.max(1, tdef.hmldMin, ataque.hmldMin, conDorg ? dorg.hmldMin : 0);
    lecturas.push({
      tendencia: minTdef != null && minTdef < MIN_TENDENCIA ? `tendencia: ${fmt(minTdef, 1)}′ tras perder` : undefined,
      titulo: "Lo que más cuesta: perder el balón",
      cifra: `${fmt(tdef.hmldMin / Math.max(0.1, ataque.hmldMin), 1)}×`,
      base: "tras perder, veces la carga alta del ataque organizado",
      ref: `carga alta (HMLD: correr, acelerar y frenar fuerte) en los ${p.reglas.transicion} s tras perder, contra el ataque organizado · cada cifra, en todo el tiempo de la fase (no la media por jugada de «Jugadas») · más = perder nos sale más caro`,
      grafico: (
        <div className="space-y-1 text-xs">
          {[
            { t: "Tras perder", v: tdef.hmldMin, c: ROJO },
            { t: "Ataque organizado", v: ataque.hmldMin, c: AZUL },
            ...(conDorg ? [{ t: "Defensa organizada", v: dorg.hmldMin, c: NARANJA }] : []),
          ].map((x) => (
            <div key={x.t} className="grid grid-cols-[minmax(0,7.5rem)_1fr_auto] items-center gap-2">
              <span className="text-white/70">{x.t}</span>
              <span className="relative h-2 rounded-full bg-white/10" aria-hidden>
                <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(x.v / maxH) * 100}%`, background: x.c }} />
              </span>
              <span className="tabular-nums text-white/70">{fmt(x.v, 1)} m/min</span>
            </div>
          ))}
          <p className="text-[11px] text-white/50">m/min de carga alta, en todo el tiempo de cada fase</p>
        </div>
      ),
      titular: (
        <>
          {minTdef != null && minTdef < MIN_TENDENCIA ? "Apunta a que perder nos cuesta más que atacar" : "Perder el balón nos cuesta más que atacar"}
        </>
      ),
      texto: (
        <>
          En los {p.reglas.transicion} s tras perder, la carga alta (HMLD) es {fmt(tdef.hmldMin, 1)} frente a {fmt(ataque.hmldMin, 1)} m/min en el ataque organizado, en {p.equipo.perdidasEnJuego} pérdidas.
          {lentos.length ? <> Más de un 15 % por debajo de los de su línea al reaccionar: {lista(lentos, (j) => `(${fmt(j.momentos!.transDef.hmldMin, 1)} frente a ${fmt(refTdef(j), 1)})`)}.</> : null}
        </>
      ),
      accion: <>Revisar la reacción tras pérdida con su vídeo.</>,
      hacemos: <>Revisar en vídeo la reacción tras pérdida{lentos.length ? ` de ${lentos.length === 1 ? nc.get(lentos[0].nombre) : `${lentos.length} jugadores por debajo de su línea`}` : ""}.</>,
      video: (
        <>
          <EnlaceVista partido={p.partido} params={{ vista: "secuencias", fase: "TD", orden: "exigente" }} className={boton}>
            <Film size={13} className="text-[#C8A96B]" aria-hidden /> Ver las pérdidas
          </EnlaceVista>
          <Link href={enlaceConPartido("/laboratorio/perdidas", { fecha, rival: p.rival })} className={boton}>
            <Film size={13} className="text-[#C8A96B]" aria-hidden /> Vídeo de Hudl vs {p.rival}
          </Link>
        </>
      ),
    });
  }
  /* La tercera: lo que dicen las acciones (presión tras pérdida y rupturas), con su enlace. */
  const acc = p.acciones;
  if (acc) {
    const perd = acc.presionTrasPerdida.perdidas;
    const conDos = perd.filter((x) => x[5].length >= 2);
    const nMenos = perd.length - conDos.length;
    const rc = conDos.filter((x) => x[4] != null).length;
    const rs = perd.filter((x) => x[5].length < 2 && x[4] != null).length;
    const rup = acc.lista.filter((x) => x[0] === "R");
    const rupOk = rup.filter((x) => x[12] & 3).length;
    const pc = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
    const mejorConDos = pc(rc, conDos.length) > pc(rs, nMenos);
    /* Menos de 25 pérdidas en cada lado: una diferencia así es indicio, no conclusión. */
    const cortaP = Math.min(conDos.length, nMenos) < 25;
    /*
    | 16/12/2026 (análisis: «Equipo titula 43 % y Acciones 63 %»): UNA cifra de cabecera en
    | toda el área, el % de pérdidas con 2 o más encima en 5 s, frente a la referencia
    | única; el robo en 8 s va como subdato con su nombre.
    */
    const pctDos = perd.length ? (100 * conDos.length) / perd.length : null;
    const refDos = refEquipo(todos, p.partido, presionDos);
    /* La media de temporada del robo en 8 s (todas las pérdidas), para el objetivo de «qué hacemos». */
    const refRobo = refEquipo(todos, p.partido, (c) => (c.tp?.perdidas ? (100 * c.tp.robo8) / c.tp.perdidas : null));
    lecturas.push({
      tendencia: cortaP ? `tendencia: ${conDos.length} y ${nMenos} pérdidas` : undefined,
      titulo: "Presión y rupturas",
      cifra: `${pc(conDos.length, perd.length)} %`,
      /* 27/12/2026 (análisis y marketing): el nombre del 76 % a la vista, con su base y su media. */
      base: `de las pérdidas, con 2 o más encima · ${conDos.length} de ${perd.length}${refDos ? ` · media ${fmt(refDos.media)} %` : ""}`,
      ref: `pérdidas con 2 o más encima en 5 s (${conDos.length} de ${perd.length})${refDos && pctDos != null ? ` · ${signoPct(difPct(pctDos, refDos) == null ? null : pctDos - refDos.media).replace(" %", " puntos")} ${textoRefEquipo(refDos)} (${fmt(refDos.media)} %)` : ""}${bp.sinMedir ? ` · ${bp.medidas} de las ${bp.total} pérdidas tienen dato de presión` : ""} · Robo en 8 s: ${pc(rc, conDos.length)} % con 2 o más encima (${rc} de ${conDos.length}), ${pc(rs, nMenos)} % con menos (${rs} de ${nMenos}) · más es mejor`,
      grafico: (
        <div className="space-y-1 text-xs">
          {[
            { t: "Robo 8 s · 2+ encima", a: rc, b: conDos.length, c: VERDE },
            { t: "Robo 8 s · menos", a: rs, b: nMenos, c: "rgb(var(--rmcf-ink-rgb) / .45)" },
            /* 16/12/2026 (rediseño, análisis: «rotura 18/52» en el gráfico, no en el titular). */
            ...(rup.length ? [{ t: "Rupturas con pase", a: rupOk, b: rup.length, c: ORO_CP }] : []),
          ].map((x) => (
            <div key={x.t} className="grid grid-cols-[minmax(0,7.5rem)_1fr_auto] items-center gap-2">
              <span className="text-white/70">{x.t}</span>
              <span className="relative h-2 rounded-full bg-white/10" aria-hidden>
                <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${pc(x.a, x.b)}%`, background: x.c }} />
              </span>
              <span className="tabular-nums text-white/70">
                {pc(x.a, x.b)} % · {x.a} de {x.b}
              </span>
            </div>
          ))}
        </div>
      ),
      titular: (
        <>
          {mejorConDos ? (cortaP ? "Apunta a que ir 2 o más da más robos" : "Ir 2 o más a la pérdida da más robos") : cortaP ? "Ir 2 o más no está dando más robos (indicio)" : "Ir 2 o más a la pérdida no da más robos"}
        </>
      ),
      texto: (
        <>
          {bp.nota ? <>Base: {bp.nota}. </> : null}De {perd.length} pérdidas con dato, en {conDos.length} se echan encima 2 o más de los nuestros en 5 s; robamos en 8 s {rc} de esas {conDos.length} y {rs} de las {nMenos} restantes. {rup.length} rupturas (carreras a la espalda a más de 21 km/h), {rupOk} con un pase hacia él (Opta).
        </>
      ),
      accion: <>Ver quién presiona y quién rompe, con su vídeo.</>,
      hacemos: entrenar ? <>Entrenar: tarea de pérdida con 2 encima; contar robos en 8 s{refRobo ? ` (media de temporada ${fmt(refRobo.media)} %)` : ""}.</> : <>Ver quién presiona y quién rompe; robos en 8 s{refRobo ? `, media de temporada ${fmt(refRobo.media)} %` : ""}.</>,
      video: (
        <>
          <EnlaceVista partido={p.partido} params={{ vista: "acciones", tipo: "presion" }} className={boton}>
            <Rocket size={13} className="text-[#C8A96B]" aria-hidden /> Abrir Acciones
          </EnlaceVista>
          <Link href={enlaceConPartido("/laboratorio/transiciones", { fecha, rival: p.rival })} className={boton}>
            <Film size={13} className="text-[#C8A96B]" aria-hidden /> Robos en vídeo vs {p.rival}
          </Link>
          {/* 27/12/2026 (análisis, pedido en la ronda anterior): el plan y la ficha del rival junto a la conclusión de presión. */}
          <Link href={`/match-preparation?equipo=${encodeURIComponent(p.rival)}`} className={boton}>
            <Target size={13} className="text-[#C8A96B]" aria-hidden /> Plan de partido · {p.rival}
          </Link>
          <Link href={`/rivals?equipo=${encodeURIComponent(p.rival)}`} className={boton}>
            <Users size={13} className="text-[#C8A96B]" aria-hidden /> Ficha del {p.rival}
          </Link>
        </>
      ),
    });
  }
  if (!lecturas.length) return null;
  const unSolo = !otros.length;
  /*
  | 16/12/2026 (rediseño visual, los tres jueces: «cifra héroe + un gráfico por tarjeta +
  | una frase + botones; nada de “El detalle ▸” con 4 líneas»): la base, el detalle y
  | qué hacemos, al ⓘ de cada tarjeta.
  */
  return (
    <section aria-label="Tres conclusiones y qué hacemos" className="space-y-2">
      <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">{lecturas.length === 3 ? "Tres conclusiones" : "Conclusiones"} y qué hacemos</h2>
      <div className="grid gap-2 sm:grid-cols-3">
        {lecturas.map((l) => (
          <div key={l.titulo} className="flex min-w-0 flex-col rounded-2xl border border-[#C8A96B]/35 bg-[#C8A96B]/[0.06] px-4 py-3">
            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/55">{l.titulo}</span>
              <InfoTip etiqueta={`El detalle: ${l.titulo}`}>
                <span className="block">{l.ref}.</span>
                <span className="mt-1.5 block">{l.texto}</span>
                <span className="mt-1.5 block font-semibold text-white">Qué hacemos: {l.accion}</span>
              </InfoTip>
              {unSolo ? (
                <Pastilla color={ESTADO.medio} titulo="Es el único partido con GPS: una foto, no una tendencia de la temporada">
                  un partido · tendencia
                </Pastilla>
              ) : l.tendencia ? (
                <Pastilla color={ESTADO.medio} titulo="Muestra corta: léelo como indicio">
                  {l.tendencia}
                </Pastilla>
              ) : null}
            </div>
            <p className="mt-1 whitespace-nowrap font-mono text-5xl font-bold leading-none tracking-tight tabular-nums text-white">{l.cifra}</p>
            {l.base ? <p className="mt-1 text-xs font-semibold text-white/70">{l.base}</p> : null}
            {l.grafico ? <div className="mt-2.5">{l.grafico}</div> : null}
            <p className="mt-2.5 line-clamp-2 text-[15px] font-semibold leading-snug text-white">{l.titular}</p>
            <p className="mt-1.5 text-[13px] leading-snug text-white/75">
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#C8A96B]">Qué hacemos · </span>
              {l.hacemos}
            </p>
            {l.video ? <div className="mt-auto flex flex-wrap gap-1.5 pt-2.5">{l.video}</div> : null}
          </div>
        ))}
      </div>
    </section>
  );
}

/* Un nombre que abre al jugador en su vista. */
function Nombre({ j, abre, texto }: { j: JugadorCondicional; abre?: (id: string) => void; texto?: string }) {
  if (!abre) return <>{texto ?? j.nombre}</>;
  return (
    <button type="button" onClick={() => abre(j.playerId)} className="truncate text-left underline decoration-white/20 underline-offset-2 hover:decoration-[#C8A96B]" title={`Ver a ${j.nombre}`}>
      {texto ?? j.nombre}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/*  EQUIPO                                                             */
/* ------------------------------------------------------------------ */

function VistaEquipo({ p, abre, otros, todos, rs, lunes, hsrEquipo }: { p: PartidoCondicional; abre: (id: string) => void; otros: FilaIndice[]; todos: FilaIndice[]; rs: JugadorResumen[]; lunes: FilaLunes[]; hsrEquipo: { pct: number; n: number } | null }) {
  /* El índice de la vista (03/12/2026, jueces: «más de 12 pantallas sin índice»). */
  /* 05/12/2026 (expertos: «9 chips y una cinta infinita en el móvil»): cuatro grupos; lo técnico (firma, peor escenario, ¿se cae?, números), al final. */
  const indice: [string, string][] = [
    ["lunes", "Plantilla del lunes"],
    ["se-cae", "¿Quién se cae?"],
    ["pulso", "Pulso y fases"],
    ["diez", "Tras perder y robar"],
    ["reaccion", "Reacción"],
    ["firma", "Lo técnico"],
  ];
  /* Las pérdidas de este partido en vídeo (Hudl), con el partido elegido. */
  const perdidasVideo = enlaceConPartido("/laboratorio/perdidas", { fecha: String(p.fecha).slice(0, 10), rival: p.rival });
  const video = (texto: string) => (
    <Link href={perdidasVideo} className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-white/10 px-2 text-xs text-white/75 hover:border-[#C8A96B]/60 hover:text-white" title={texto}>
      <Film size={13} className="text-[#C8A96B]" aria-hidden /> Vídeo
    </Link>
  );
  const huCon = sumaHuellas(p.jugadores, "conBalon");
  const huSin = sumaHuellas(p.jugadores, "sinBalon");
  const lh = lecturaHuella(huCon, huSin, p.relojes.gpsOpta[0]?.largo, p.relojes.gpsOpta[0]?.ancho, "El equipo");
  /*
  | 16/12/2026 (rediseño visual): arriba las cuatro cifras (Heroe), la Plantilla del lunes
  | (mapa y matriz) y las tres conclusiones; después, cada bloque con su titular de una
  | línea y lo explicativo al ⓘ.
  */
  return (
    <div className="space-y-5">
      <CifrasEquipo p={p} todos={todos} />
      {/* 16/12/2026 (rediseño, 2.ª vuelta, los tres jueces: «la decisión queda a dos pantallas»): las tres conclusiones, justo bajo las cuatro cifras; luego la Plantilla. */}
      <QueToca p={p} abre={abre} otros={otros} todos={todos} lunes={lunes} />
      {/* 04/12/2026 (expertos): el índice, pegado al bajar y con la sección que se ve marcada. */}
      <IndiceFijo secciones={indice} />
      {lunes.length ? <PlantillaLunes filas={lunes} abre={abre} hsrEquipo={hsrEquipo} /> : null}
      {/* 16/12/2026 (los tres jueces: «la fatiga sin nombres, escondida en Lo técnico»): quién se cae, tramo a tramo, arriba. */}
      <QuienSeCae p={p} rs={rs} todos={todos} abre={abre} />
      {otros.some((o) => o.comparativa) && <Evolucion p={p} todos={todos} />}
      <Pulso p={p} />
      <div className="grid gap-5 xl:grid-cols-[0.9fr_1.1fr]">
        <RelojFases p={p} />
        <CosteMomentos p={p} />
      </div>
      <CurvasDiez p={p} accion={video("Las pérdidas de este partido en vídeo")} />
      <div className="grid gap-5 xl:grid-cols-2">
        <Cuadrante p={p} abre={abre} />
        <Ranking p={p} clave="transDef" metrica="hmldMin" color={ROJO} abre={abre} id="reaccion" titulo="Reacción tras perder" accion={video("Esas pérdidas en vídeo")} />
      </div>
      <Matriz p={p} abre={abre} />
      <Bloque titulo="Dónde está el equipo" frase={lh?.frase} info={<>La huella de los jugadores de campo con balón y sin balón (atacamos hacia la derecha). {lh?.carril}</>}>
        <div className="grid gap-4 md:grid-cols-2">
          <Huella titulo="Con balón" color={AZUL} celdas={huCon} />
          <Huella titulo="Sin balón" color={NARANJA} celdas={huSin} />
        </div>
        <LeyendaHuella />
      </Bloque>
      <PeorEscenario p={p} abre={abre} />
      <Bloque id="numeros" titulo="Todos los números" frase={`${p.jugadores.filter(deCampo).length} de campo con GPS fiable, cifra a cifra`} info="Por jugador; el dorado, contra el resto de jugadores de campo (más intenso = más alto). Los minutos son los del GPS, con descuento. Toca una columna para ordenar.">
        <div className="-mx-3 sm:-mx-5">
          <Plegable titulo="Ver todos los números">
            <Tabla p={p} abre={abre} />
          </Plegable>
        </div>
      </Bloque>
    </div>
  );
}

/*
| EL PEOR ESCENARIO POR PUESTO (03/12/2026, el experto de fútbol): para dar a una
| tarea de 1, 3 o 5 minutos su intensidad objetivo. El máximo de cada línea entre
| los de campo con GPS fiable y 45′ o más (con menos, más ventanas = sesgo), y quién.
*/
const VENTANAS: { k: "m" | "ai" | "hm"; t: string; claves: ["m1" | "ai1" | "hm1", "m3" | "ai3" | "hm3", "m5" | "ai5" | "hm5"] }[] = [
  { k: "m", t: "Metros", claves: ["m1", "m3", "m5"] },
  { k: "ai", t: "HSR", claves: ["ai1", "ai3", "ai5"] },
  { k: "hm", t: "HMLD", claves: ["hm1", "hm3", "hm5"] },
];
/*
| LA TEMPORADA (03/12/2026, los tres jueces: «no pasa de un partido»): cada
| jornada procesada, del índice (sin bajar los partidos enteros), con la que se
| ve en oro y la mediana de la temporada. Con una sola jornada se dice qué saldrá.
*/
const EVO: { k: "mMin" | "hsrMin" | "hmldMin" | "sinMin" | "conMin"; t: string; d: number }[] = [
  { k: "mMin", t: "Metros por minuto", d: 1 },
  { k: "hsrMin", t: "Carrera rápida (HSR, +21 km/h)", d: 1 },
  { k: "hmldMin", t: "Carga alta (HMLD)", d: 1 },
  /* 27/12/2026 (análisis: «157 y 148 sin unidad, por encima del total»): son m/min sólo con el balón en juego. */
  { k: "sinMin", t: "m/min sin balón, en juego", d: 0 },
  { k: "conMin", t: "m/min con balón, en juego", d: 0 },
];
/* El valor de cada cifra de la temporada en el resumen de un partido del índice. */
const EVO_VAL: Record<(typeof EVO)[number]["k"], (c: ResumenComparativa) => number | null> = {
  mMin: (c) => c.mMin,
  hsrMin: (c) => c.hsrMin,
  hmldMin: (c) => c.hmldMin,
  sinMin: (c) => c.momentos.sinBalon?.mMin ?? null,
  conMin: (c) => c.momentos.conBalon?.mMin ?? null,
};
function Evolucion({ p, todos }: { p: PartidoCondicional; todos: FilaIndice[] }) {
  const tot = mediaEquipo(p.jugadores, "total");
  const actual = {
    partido: p.partido,
    jornada: p.jornada,
    rival: p.rival,
    fecha: p.fecha,
    v: { mMin: ritmoHoy(todos, p), hsrMin: tot.hsrMin, hmldMin: tot.hmldMin ?? null, sinMin: mediaEquipo(p.jugadores, "sinBalon").mMin, conMin: mediaEquipo(p.jugadores, "conBalon").mMin } as Record<string, number | null>,
  };
  /* 16/12/2026 (jueces: «media de 14 y mediana a la vez»): los partidos del índice con resumen y la raya en la referencia única (refEquipo). */
  const filas = [
    actual,
    ...todos
      .filter((o) => o.partido !== p.partido && o.comparativa)
      .map((o) => ({ partido: o.partido, jornada: o.jornada, rival: o.rival, fecha: o.fecha, v: Object.fromEntries(EVO.map((m) => [m.k, EVO_VAL[m.k](o.comparativa!)])) as Record<string, number | null> })),
  ].sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  if (filas.length < 2) return null;
  const rM = refEquipo(todos, p.partido, (c) => c.mMin);
  return (
    <Bloque
      id="temporada"
      titulo="La temporada, jornada a jornada"
      frase={rM ? `Ritmo ${fmt(ritmoHoy(todos, p), 1)} m/min: ${signoPct(difPct(ritmoHoy(todos, p), rM))} frente a la media de ${rM.n === 1 ? "su último partido" : `sus ${rM.n} últimos`}` : `Ritmo ${fmt(ritmoHoy(todos, p), 1)} m/min`}
      info={
        <>
          Cada jornada con GPS: el equipo por minuto (jugadores de campo con GPS fiable). En oro, la que estás viendo; la raya, la media de los 3 últimos partidos con GPS antes de ella (la referencia de toda el área, como el panel de los preparadores).
          {rM ? ` El % y la raya, ${textoRefEquipo(rM)} (el partido abierto no entra en su propia media; cada partido pesa lo mismo).` : ""} Pasa por encima de cada barra para ver la jornada.
        </>
      }
    >
      {/* 17/12/2026 (el analista: «el diseño se ve mal, se sale»): 15 barras con ancho mínimo no cabían en cinco columnas. Sin mínimo, tres columnas hasta pantallas muy anchas, y sólo la primera, la abierta y la última jornada rotuladas (todas, al pasar el ratón). */}
      <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
        {EVO.map((m) => {
          const vals = filas.map((f) => f.v[m.k]).filter((x): x is number => x != null);
          const max = Math.max(1e-9, ...vals);
          const ref = refEquipo(todos, p.partido, EVO_VAL[m.k]);
          const d = difPct(actual.v[m.k], ref);
          return (
            <div key={m.k} className="min-w-0 overflow-hidden rounded-xl border border-white/10 bg-white/[0.02] p-3">
              <p className="truncate font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/50" title={m.t}>{m.t}</p>
              <div className="relative mt-2 flex h-20 items-end gap-[3px]">
                {ref ? <span aria-hidden className="absolute inset-x-0 border-t border-dashed border-white/40" style={{ bottom: `${(ref.media / max) * 100}%` }} /> : null}
                {filas.map((f) => {
                  const v = f.v[m.k];
                  const esta = f.partido === p.partido;
                  return (
                    <span key={f.partido} className="relative flex h-full min-w-0 flex-1 items-end" title={`${f.jornada ? `J${f.jornada} · ` : ""}${f.rival}: ${fmt(v, m.d)}`}>
                      <span className="w-full rounded-t-md" style={{ height: `${v == null ? 0 : (v / max) * 100}%`, background: esta ? ORO : "rgb(var(--rmcf-ink-rgb) / 0.25)" }} />
                    </span>
                  );
                })}
              </div>
              {/* 14/12/2026 (marketing y análisis): la jornada bajo cada barra, sin pasar el ratón. */}
              <div className="relative mt-1 h-4 font-mono text-[10px] tabular-nums" aria-hidden>
                {filas.map((f, i) => {
                  const esta = f.partido === p.partido;
                  if (!(esta || i === 0 || i === filas.length - 1)) return null;
                  /* La abierta, si cae junto a un extremo, se rotula sola (no se pisan). */
                  const iAbierta = filas.findIndex((x) => x.partido === p.partido);
                  if (!esta && Math.abs(i - iAbierta) < 3) return null;
                  const pos = ((i + 0.5) / filas.length) * 100;
                  return (
                    <span key={f.partido} className={`absolute top-0 whitespace-nowrap ${esta ? "font-bold text-[#C8A96B]" : "text-white/45"}`} style={i === 0 ? { left: 0 } : i === filas.length - 1 ? { right: 0 } : { left: `${pos}%`, transform: "translateX(-50%)" }}>
                      {f.jornada ? `J${f.jornada}` : "·"}
                    </span>
                  );
                })}
              </div>
              <p className="mt-1.5 flex flex-wrap items-center justify-between gap-2" title={ref ? `raya: media ${fmt(ref.media, m.d)}` : undefined}>
                <span className="font-mono text-2xl font-bold tabular-nums text-white">{fmt(actual.v[m.k], m.d)}</span>
                {ref ? <Delta pct={d} /> : null}
              </p>
            </div>
          );
        })}
      </div>
    </Bloque>
  );
}

function PeorEscenario({ p, abre }: { p: PartidoCondicional; abre: (id: string) => void }) {
  const js = p.jugadores.filter((j) => deCampo(j) && j.momentos!.total.min >= 45 && j.picos);
  const nc = nombresCortos(p.jugadores.map((x) => x.nombre));
  const lineas = ["Defender", "Midfielder", "Attacker"].map((l) => ({ l, js: js.filter((j) => j.puesto === l) })).filter((x) => x.js.length >= 3);
  if (!lineas.length || !js.some((j) => j.picos?.m3 != null)) return null;
  const mejor = (lista: JugadorCondicional[], c: string) => {
    let top: { j: JugadorCondicional; v: number } | null = null;
    for (const j of lista) {
      const v = (j.picos as Record<string, number | null | undefined>)[c];
      if (v != null && (!top || v > top.v)) top = { j, v };
    }
    return top;
  };
  const medios = lineas.find((x) => x.l === "Midfielder") ?? lineas[0];
  const ej3 = mejor(medios.js, "m3");
  const ej3h = mejor(medios.js, "ai3");
  return (
    <Bloque
      id="peor"
      titulo="El peor escenario por puesto"
      frase={ej3 && ej3h ? `Tarea de 3′ para ${PUESTO_ES[medios.l]?.toLowerCase()}s: ${fmt(ej3.v)} m/min y ${fmt(ej3h.v, 1)} de HSR` : undefined}
      info={
        <>
          La ventana de 1, 3 y 5 minutos más exigente de cada línea (m/min): la intensidad objetivo de una tarea de esa duración.{ej3 && ej3h ? ` La de 3′ que reproduce lo peor del partido: ${fmt(ej3.v)} m/min (${nc.get(ej3.j.nombre)}) y ${fmt(ej3h.v, 1)} m/min de HSR (${nc.get(ej3h.j.nombre)})${medios.js.length < 5 ? `; tendencia (n=${medios.js.length})` : ""}.` : ""} El máximo de la línea entre los de 45′ o más (al pasar el ratón, quién; tocándolo, su vista). Las líneas con menos de 3 jugadores no salen; con menos de 5, «n» resaltada: tendencia. Un partido: tendencia.
        </>
      }
    >
      <div className="-mx-1 overflow-x-auto px-1">
        <table className="w-full min-w-[560px] text-sm">
          <thead>
            <tr className="text-[11px] uppercase tracking-[0.12em] text-white/45">
              <th className="py-1 text-left font-medium">Línea</th>
              {VENTANAS.map((v) => (
                <th key={v.k} colSpan={3} className="py-1 text-center font-medium">
                  {v.t}
                </th>
              ))}
            </tr>
            <tr className="text-[11px] text-white/40">
              <th />
              {VENTANAS.flatMap((v) => ["1′", "3′", "5′"].map((d) => <th key={v.k + d} className="py-1 text-right font-normal">{d}</th>))}
            </tr>
          </thead>
          <tbody>
            {lineas.map(({ l, js: lj }) => (
              <tr key={l} className="border-t border-white/[0.06]">
                <td className="py-2 pr-2 text-white/80">
                  {PUESTO_ES[l]}s <span className={`text-xs ${lj.length < 5 ? "font-semibold text-white/70" : "text-white/40"}`} title={lj.length < 5 ? "Menos de 5 jugadores: tendencia" : undefined}>(n={lj.length})</span>
                </td>
                {VENTANAS.flatMap((v) =>
                  v.claves.map((c) => {
                    const top = mejor(lj, c);
                    return (
                      <td key={c} className="py-2 text-right tabular-nums">
                        {top ? (
                          <button type="button" onClick={() => abre(top.j.playerId)} title={`${top.j.nombre}: ${fmt(top.v, 1)} m/min`} className="text-white hover:text-[#C8A96B]">
                            {fmt(top.v, v.k === "m" ? 0 : 1)}
                          </button>
                        ) : (
                          "—"
                        )}
                      </td>
                    );
                  }),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Bloque>
  );
}

function sumaHuellas(js: JugadorCondicional[], lado: "conBalon" | "sinBalon") {
  const out = new Array(HX * HY).fill(0);
  for (const j of js.filter(deCampo)) j.huella?.[lado].forEach((v, i) => (out[i] += v));
  return out;
}

function Pulso({ p }: { p: PartidoCondicional }) {
  /*
  | DOS PANELES, UN SOLO EJE DE MINUTOS (04/12/2026, expertos: «dos escalas en el
  | mismo lienzo»): arriba lo que corre el equipo (m/min, su escala a la izquierda);
  | abajo los segundos de balón de cada minuto (nuestro hacia arriba, del rival
  | hacia abajo, escala en segundos). Comparten el eje de minutos y la sombra.
  */
  const W = 1000;
  const H = 360;
  const R0 = 16; // arriba del panel de ritmo
  const R1 = 140; // abajo del panel de ritmo
  const MID = 258; // la raya del panel de balón
  const BAR = 82; // 60 s de balón
  const lin = p.equipo.linea;
  const eje = ejeMinutos(lin);
  const x = (parte: number, mi: number) => 30 + (eje.pos(parte, mi) / eje.total) * (W - 40);
  const bw = (W - 40) / eje.total - 1.5;
  const ritmo = useMemo(() => {
    const suma = new Map<string, { parte: number; mi: number; m: number; n: number; hsr: number }>();
    for (const j of p.jugadores.filter(deCampo)) {
      for (const [parte, mi, m, hsr] of j.porMinuto ?? []) {
        const k = `${parte}-${mi}`;
        const s = suma.get(k) ?? { parte, mi, m: 0, n: 0, hsr: 0 };
        s.m += m;
        s.hsr += hsr;
        s.n += 1;
        suma.set(k, s);
      }
    }
    return [...suma.values()].sort((a, b) => a.parte - b.parte || a.mi - b.mi).map((s) => ({ ...s, m: s.m / s.n, hsr: s.hsr / s.n }));
  }, [p]);
  if (!ritmo.length) return null;
  const maxR = Math.ceil(Math.max(170, ...ritmo.map((r) => r.m)) / 20) * 20;
  const minR = Math.max(0, Math.floor(Math.min(...ritmo.filter((r) => r.m > 20).map((r) => r.m), maxR) / 20) * 20 - 20);
  const yR = (v: number) => R1 - ((Math.max(minR, v) - minR) / Math.max(1, maxR - minR)) * (R1 - R0);
  /* La línea, sin los dos últimos minutos de cada parte: el pitido llega a mitad de minuto y caería a 0 sin que el ritmo baje. */
  const ultimoDe = (parte: number) => Math.max(...lin.filter((l) => l[0] === parte).map((l) => l[1]));
  const enLinea = ritmo.filter((r) => r.mi < ultimoDe(r.parte) - 1);
  const camino = enLinea.map((r, i) => `${i && (r.parte !== enLinea[i - 1].parte || r.mi !== enLinea[i - 1].mi + 1) ? "M" : i ? "L" : "M"}${x(r.parte, r.mi) + bw / 2},${yR(r.m)}`).join(" ");
  /* Sólo minutos enteros de juego: ni el último de cada parte (descuento a medias) ni minutos con menos de 55 s. */
  /* Ni los dos últimos de cada parte (el pitido llega a mitad de minuto y los jugadores ya paran) ni los que tienen menos de la mitad del equipo con dato. */
  const nMax = Math.max(...ritmo.map((r) => r.n));
  const llenos = ritmo.filter((r) => r.mi < ultimoDe(r.parte) - 1 && r.n >= nMax / 2 && lin.find((l) => l[0] === r.parte && l[1] === r.mi && l[2] + l[3] + l[4] >= 55));
  const pico = llenos.reduce((a, b) => (b.m > a.m ? b : a), llenos[0] ?? ritmo[0]);
  const valle = llenos.reduce((a, b) => (b.m < a.m ? b : a), llenos[0] ?? ritmo[0]);
  /* El tramo de más sufrimiento: 5 minutos seguidos con más segundos del rival con el balón. */
  let peor = { desde: 0, seg: 0 };
  for (let i = 0; i + 5 <= lin.length; i++) {
    if (lin[i][0] !== lin[i + 4][0]) continue;
    const seg = lin.slice(i, i + 5).reduce((s, l) => s + l[3], 0);
    if (seg > peor.seg) peor = { desde: i, seg };
  }
  const tramo = lin.slice(peor.desde, peor.desde + 5);
  return (
    <Bloque
      id="pulso"
      titulo="El pulso del partido"
      frase={
        <>
          Pico en el {pico.mi + 1}′ ({fmt(pico.m)} m/min){tramo.length === 5 ? ` · sufrimos del ${tramo[0][1] + 1}′ al ${tramo[4][1] + 1}′` : ""}
        </>
      }
      info={
        <>
          Dos paneles con el mismo eje de minutos. Arriba, lo que corre cada jugador de campo (m/min; los puntos, minutos de mucha carrera rápida; los rombos, los cambios). Abajo, los segundos de cada minuto con el balón nuestro (hacia arriba) y del rival (hacia abajo). Minuto de más ritmo, el {pico.mi + 1}′ ({fmt(pico.m)} m/min por jugador); el de menos, el {valle.mi + 1}′ ({fmt(valle.m)}).
          {tramo.length === 5 ? ` El tramo de más sufrimiento (sombreado): del ${tramo[0][1] + 1}′ al ${tramo[4][1] + 1}′, ${tramo.reduce((s, l) => s + l[3], 0)} s con el balón del rival y ${tramo.reduce((s, l) => s + l[2], 0)} s con el nuestro.` : ""} Sin los dos últimos minutos de cada parte (el pitido llega a mitad de minuto).
        </>
      }
    >
      <p className="mb-1 text-xs text-white/45 sm:hidden">Desliza para ver todo el partido →</p>
      <div className="-mx-1 overflow-x-auto px-1">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[720px]" role="img" aria-label="Pulso del partido minuto a minuto">
        {tramo.length === 5 && (
          <rect x={x(tramo[0][0], tramo[0][1]) - 2} y={8} width={x(tramo[4][0], tramo[4][1]) - x(tramo[0][0], tramo[0][1]) + bw + 4} height={H - 22} fill={NARANJA} opacity={0.08} rx={6} />
        )}
        {/* Panel de arriba: m/min, con su escala */}
        {[minR, (minR + maxR) / 2, maxR].map((v) => (
          <g key={v}>
            <line x1={30} x2={W - 10} y1={yR(v)} y2={yR(v)} stroke={tinta(0.1)} />
            <text x={26} y={yR(v) + 4} fontSize={10} textAnchor="end" fill={tinta(0.45)}>{Math.round(v)}</text>
          </g>
        ))}
        <text x={34} y={R0 - 4} fontSize={11} fill={ORO}>m/min por jugador de campo</text>
        {/* Panel de abajo: segundos de balón, con su escala */}
        <line x1={30} x2={W - 10} y1={MID} y2={MID} stroke={tinta(0.25)} />
        <text x={26} y={MID - BAR + 4} fontSize={10} textAnchor="end" fill={tinta(0.45)}>60 s</text>
        <text x={26} y={MID + BAR + 4} fontSize={10} textAnchor="end" fill={tinta(0.45)}>60 s</text>
        {lin.map(([parte, mi, con, sin, parado]) => (
          <g key={`${parte}-${mi}`}>
            <rect x={x(parte, mi)} y={MID - (con / 60) * BAR} width={bw} height={(con / 60) * BAR} fill={AZUL} opacity={0.85} rx={1.5}>
              <title>{`${mi + 1}′: ${con} s con balón, ${sin} s sin balón, ${parado} s parado`}</title>
            </rect>
            <rect x={x(parte, mi)} y={MID} width={bw} height={(sin / 60) * BAR} fill={NARANJA} opacity={0.85} rx={1.5}>
              <title>{`${mi + 1}′: ${con} s con balón, ${sin} s sin balón, ${parado} s parado`}</title>
            </rect>
          </g>
        ))}
        <path d={camino} fill="none" stroke={ORO} strokeWidth={2.5} strokeLinejoin="round" />
        {ritmo.filter((r) => r.hsr > 25).map((r) => (
          <circle key={`${r.parte}-${r.mi}`} cx={x(r.parte, r.mi) + bw / 2} cy={yR(r.m)} r={2 + r.hsr / 12} fill={ORO} opacity={0.75}>
            <title>{`${r.mi + 1}′: ${Math.round(r.m)} m/min y ${Math.round(r.hsr)} m de HSR por jugador`}</title>
          </circle>
        ))}
        <line x1={30 + (eje.inicio2 / eje.total) * (W - 40)} x2={30 + (eje.inicio2 / eje.total) * (W - 40)} y1={8} y2={H - 14} stroke={tinta(0.35)} strokeDasharray="3 4" />
        <text x={34 + (eje.inicio2 / eje.total) * (W - 40)} y={20} fontSize={11} fill={tinta(0.5)}>descanso</text>
        {(p.equipo.cambios ?? []).map((c, i) => (
          <g key={i}>
            <path d={`M${x(c.parte, c.minuto) + bw / 2},${R1 + 4} l5,6 l-5,6 l-5,-6 Z`} fill={tinta(0.75)}>
              <title>{`${c.minuto + 1}′: entra ${c.entra} por ${c.sale}`}</title>
            </path>
          </g>
        ))}
        {[0, 15, 30].map((m) => (
          <text key={m} x={x(1, m)} y={H - 1} fontSize={10} fill={tinta(0.45)}>{`${m}′`}</text>
        ))}
        {[45, 60, 75, 90].map((m) => (
          <text key={m} x={x(2, m)} y={H - 1} fontSize={10} fill={tinta(0.45)}>{`${m}′`}</text>
        ))}
        <text x={34} y={MID - BAR - 6} fontSize={11}>
          <tspan fill={AZUL}>▲ segundos con balón nuestro</tspan>
          <tspan fill={tinta(0.4)}> · </tspan>
          <tspan fill={NARANJA}>▼ con balón del rival</tspan>
        </text>
      </svg>
      </div>
    </Bloque>
  );
}

/* Un anillo con las fases: la longitud, minutos; el grosor, m/min del equipo. */
function RelojFases({ p }: { p: PartidoCondicional }) {
  const W = 360;
  const c = W / 2;
  const fases = FASES_ANILLO.map((k) => ({ k, ...mediaEquipo(p.jugadores, k) }));
  const n = Math.max(1, p.jugadores.filter(deCampo).length);
  /* Los minutos de cada fase en el reloj del partido (el motor los da desde el 03/12/2026); si no, los de un jugador medio. La misma cuenta que la cifra de arriba (minutosFases). */
  const mins = minutosFases(p);
  /* Las seis fases no se solapan (la transición se corta en un ABP); el total, el del balón en juego. */
  const total = mins.reduce((s, v) => s + v, 0) || 1;
  const enJuego = p.equipo.fases ? p.equipo.enJuegoMin : mediaEquipo(p.jugadores, "enJuego").min / n;
  /* 11/12/2026 (jueces): la regla de muestra del área también aquí; con menos de MIN_MUESTRA, la fase no da «por minuto». */
  const corta = (i: number) => mins[i] < MIN_MUESTRA;
  const maxI = Math.max(1e-9, ...fases.filter((_, i) => !corta(i)).map((f) => f.mMin));
  /* Ángulo de inicio de cada trozo, calculado antes de pintar (nada se reasigna durante el render). */
  const inicios = mins.map((_, i) => -Math.PI / 2 + (mins.slice(0, i).reduce((s, v) => s + v, 0) / total) * Math.PI * 2);
  const arco = (r0: number, r1: number, a: number, b: number) => {
    const g = b - a > Math.PI ? 1 : 0;
    return `M${c + r1 * Math.cos(a)},${c + r1 * Math.sin(a)} A${r1},${r1} 0 ${g} 1 ${c + r1 * Math.cos(b)},${c + r1 * Math.sin(b)} L${c + r0 * Math.cos(b)},${c + r0 * Math.sin(b)} A${r0},${r0} 0 ${g} 0 ${c + r0 * Math.cos(a)},${c + r0 * Math.sin(a)} Z`;
  };
  const conB = mins[0] + mins[1] + mins[2];
  return (
    <Bloque id="fases" titulo="El reloj de las fases" frase={`${fmt(enJuego || total, 0)}′ en juego · ${Math.round((conB / total) * 100)} % del tiempo en juego con balón nuestro`} info={`Los minutos de balón en juego por fase (sin el juego detenido); el grosor, lo que corre el equipo en cada una. Con menos de ${MIN_MUESTRA}′ una fase no da «por minuto»; hasta ${MIN_TENDENCIA}′, tendencia.`} className="h-full">
    <div className="grid items-center gap-3 sm:grid-cols-[1fr_0.9fr]">
      <svg viewBox={`0 0 ${W} ${W}`} className="mx-auto w-full max-w-[360px]" role="img" aria-label="Reloj de las fases">
        {fases.map((f, i) => {
          const a0 = inicios[i];
          const b = a0 + (mins[i] / total) * Math.PI * 2;
          const grosor = corta(i) ? 22 : 22 + (f.mMin / maxI) * 46;
          const d = arco(150 - grosor, 150, a0 + 0.01, b - 0.01);
          const medio = (a0 + b) / 2;
          return (
            <g key={f.k}>
              <path d={d} fill={COLOR[f.k]} opacity={0.88}>
                <title>{corta(i) ? `${CORTOS[f.k]}: ${fmt(mins[i], 1)} min` : `${CORTOS[f.k]}: ${fmt(mins[i], 1)} min · ${fmt(f.mMin)} m/min · HSR ${fmt(f.hsrMin, 1)} · HMLD ${fmt(f.hmldMin, 1)} m/min${mins[i] < MIN_TENDENCIA ? " · tendencia" : ""}`}</title>
              </path>
              {mins[i] / total > 0.06 && (
                <text x={c + 116 * Math.cos(medio)} y={c + 116 * Math.sin(medio)} fontSize={16} fontWeight={700} textAnchor="middle" dominantBaseline="middle" fill="#fff">
                  {fmt(mins[i], 0)}′
                </text>
              )}
            </g>
          );
        })}
        <text x={c} y={c - 10} fontSize={34} fontWeight={700} textAnchor="middle" fill={tinta(0.92)}>{fmt(enJuego || total, 0)}′</text>
        <text x={c} y={c + 16} fontSize={12} textAnchor="middle" fill={tinta(0.55)}>en juego</text>
        <text x={c} y={c + 34} fontSize={12} textAnchor="middle" fill={AZUL}>{`${Math.round((conB / total) * 100)} % balón nuestro`}</text>
      </svg>
      <ul className="space-y-1.5 text-sm">
        {fases.map((f, i) => (
          <li key={f.k} className="flex items-center gap-2">
            <span className="inline-block h-3 w-3 shrink-0 rounded-sm" style={{ background: COLOR[f.k] }} />
            <span className="min-w-0 flex-1 truncate text-white/70">{CORTOS[f.k]}</span>
            <span className="tabular-nums text-white">{fmt(mins[i], 1)}′</span>
            {corta(i) ? (
              <span className="w-24" aria-hidden />
            ) : (
              <span className="w-24 text-right tabular-nums text-white/50">
                {fmt(f.mMin)} m/min
                {mins[i] < MIN_TENDENCIA ? <span className="block text-[11px] text-white/55">tendencia</span> : null}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
    </Bloque>
  );
}

function CosteMomentos({ p }: { p: PartidoCondicional }) {
  const n = Math.max(1, p.jugadores.filter(deCampo).length);
  /* Los minutos de la fase en el reloj del partido; con menos de MIN_MUESTRA no se calcula el por minuto (regla del área, 11/12/2026). */
  const filas = MOMENTOS_JUEGO.map((k) => ({ k, ...mediaEquipo(p.jugadores, k) }))
    .filter((f) => f.min > 0)
    .map((f) => ({ ...f, minFase: p.equipo.fases?.[f.k] ?? f.min / n }));
  const max = Math.max(1e-9, ...filas.filter((f) => f.minFase >= MIN_MUESTRA).map((f) => f.mMin));
  const ataque = filas.find((f) => f.k === "ataqueOrg" && f.minFase >= MIN_MUESTRA);
  const tdef = filas.find((f) => f.k === "transDef" && f.minFase >= MIN_MUESTRA);
  return (
    <Bloque
      id="coste"
      titulo="Lo que cuesta cada momento"
      frase={ataque && tdef ? `Tras perder, ${fmt(tdef.hmldMin / Math.max(0.1, ataque.hmldMin), 1)}× la carga alta del ataque organizado${tdef.minFase < MIN_TENDENCIA ? " (tendencia)" : ""}` : undefined}
      info={
        <>
          Metros por minuto del equipo en cada momento (barra; la parte viva, el HSR a más de 21 km/h) y, a la derecha, la carga alta (HMLD, que suma además los arranques) con los minutos de cada momento.
          {ataque && tdef ? ` Tras perder, HMLD ${fmt(tdef.hmldMin, 1)} frente a ${fmt(ataque.hmldMin, 1)} m/min en el ataque organizado; en metros, ${fmt(tdef.mMin / ataque.mMin, 1)} veces.` : ""} Las fases con menos de {MIN_MUESTRA}′ no salen.
        </>
      }
      className="h-full"
    >
    <div className="space-y-3">
      {/* 14/12/2026 (fútbol): la fase con menos de MIN_MUESTRA no sale (antes, «poco para un por minuto»). */}
      {filas.map((f) =>
        f.minFase < MIN_MUESTRA ? null : (
        <div key={f.k} className="grid grid-cols-[112px_1fr_84px] items-center gap-2 text-sm sm:grid-cols-[140px_1fr_96px] sm:gap-3">
          <span className="truncate text-white/70">{CORTOS[f.k]}</span>
          <div className="relative h-7 overflow-hidden rounded-md bg-white/[0.04]">
            <div className="absolute inset-y-0 left-0 rounded-md" style={{ width: `${(f.mMin / max) * 100}%`, background: COLOR[f.k], opacity: 0.55 }} />
            <div className="absolute inset-y-0 left-0 rounded-md" style={{ width: `${(f.hsrMin / max) * 100}%`, background: COLOR[f.k] }} />
            <span className="absolute inset-y-0 left-2 flex items-center text-xs font-semibold text-white">{fmt(f.mMin)} m/min</span>
          </div>
          <span className="text-right text-xs tabular-nums text-white/55" title={`HSR ${fmt(f.hsrMin, 1)} · HMLD ${fmt(f.hmldMin, 1)} · explosiva ${fmt(f.explMin, 1)} m/min`}>
            {fmt(f.hmldMin, 1)} HMLD
            <span className="block text-[11px] text-white/40">
              {fmt(f.minFase, 1)}′{f.minFase < MIN_TENDENCIA ? " · tendencia" : ""}
            </span>
          </span>
        </div>
        ),
      )}
    </div>
    </Bloque>
  );
}

/* La curva de los 10 s: equipo en grueso, cada jugador en fino (al pasar, se resalta). */
function CurvasDiez({ p, accion }: { p: PartidoCondicional; accion?: ReactNode }) {
  const [resalta, setResalta] = useState<string | null>(null);
  const js = p.jugadores.filter((j) => deCampo(j) && j.curvas && j.curvas.perdida.n >= 5);
  const W = 1000;
  const H = 300;
  const media = (tipo: "perdida" | "robo") =>
    Array.from({ length: p.reglas.transicion + 1 }, (_, s) => {
      let suma = 0;
      let peso = 0;
      for (const j of js) {
        const v = j.curvas![tipo].v[s];
        if (v == null) continue;
        suma += v * j.curvas![tipo].n;
        peso += j.curvas![tipo].n;
      }
      return peso ? suma / peso : null;
    });
  const mp = media("perdida");
  const mr = media("robo");
  const todas = js.flatMap((j) => [...j.curvas!.perdida.v, ...j.curvas!.robo.v]).filter((v): v is number => v != null);
  const maxV = Math.max(14, ...todas);
  const minV = Math.min(4, ...todas);
  const mitad = W / 2;
  const x = (lado: 0 | 1, s: number) => (lado === 0 ? 50 : mitad + 30) + (s / p.reglas.transicion) * (mitad - 80);
  const y = (v: number) => H - 30 - ((v - minV) / (maxV - minV)) * (H - 60);
  const linea = (vals: (number | null)[], lado: 0 | 1) =>
    vals.map((v, s) => (v == null ? "" : `${s === 0 || vals[s - 1] == null ? "M" : "L"}${x(lado, s)},${y(v)}`)).join(" ");
  const quien = js.find((j) => j.playerId === resalta);
  if (!js.length || mp[1] == null || mr[1] == null) return null;
  /* La conclusión con la serie (03/12/2026, jueces): dónde está el pico tras perder y si se sostiene hasta el 5. */
  const vals = mp.map((v, i) => [i, v ?? 0] as const).slice(1);
  const [sPico, vPico] = vals.reduce((m, x) => (x[1] > m[1] ? x : m), vals[0]);
  const v5 = mp[5] ?? 0;
  const cae = vPico ? Math.round(((vPico - v5) / vPico) * 100) : 0;
  return (
    <Bloque
      id="diez"
      titulo="Los 10 segundos tras perder y tras robar"
      frase={cae > 10 ? `Tras perder, punta en el segundo ${sPico} y cae un ${cae} % al 5` : `Tras perder, punta en el segundo ${sPico} y se sostiene`}
      accion={accion}
      info={
        <>
          Velocidad media del equipo segundo a segundo después de cada cambio de posesión en juego; en fino, cada jugador (pasa por encima para verlo). Tras perder, el equipo llega a su punta en el segundo {sPico} ({fmt(vPico, 1)} km/h) y en el 5 va a {fmt(v5, 1)} km/h{cae > 10 ? `: cae un ${cae} %, la presión no se sostiene` : ": se sostiene"}. Tras robar, arranca a {fmt(mr[1], 1)} km/h.
        </>
      }
    >
      <div className="-mx-1 overflow-x-auto px-1">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[720px]" role="img" aria-label="Velocidad en los 10 segundos tras perder y tras robar" onMouseLeave={() => setResalta(null)}>
        {[0, 1].map((lado) => (
          <g key={lado}>
            <text x={x(lado as 0 | 1, 0)} y={18} fontSize={13} fontWeight={600} fill={lado === 0 ? ROJO : VERDE}>{lado === 0 ? "Tras PERDER el balón" : "Tras ROBAR el balón"}</text>
            {[0, 3, 6, 10].map((s) => (
              <g key={s}>
                <line x1={x(lado as 0 | 1, s)} x2={x(lado as 0 | 1, s)} y1={30} y2={H - 30} stroke={tinta(0.08)} />
                <text x={x(lado as 0 | 1, s)} y={H - 12} fontSize={10} textAnchor="middle" fill={tinta(0.45)}>{`${s} s`}</text>
              </g>
            ))}
          </g>
        ))}
        {[6, 9, 12, 15].filter((v) => v > minV && v < maxV).map((v) => (
          <text key={v} x={20} y={y(v) + 3} fontSize={10} fill={tinta(0.4)}>{v}</text>
        ))}
        <text x={20} y={30} fontSize={10} fill={tinta(0.4)}>km/h</text>
        {js.map((j) => (
          <g key={j.playerId} onMouseEnter={() => setResalta(j.playerId)} style={{ cursor: "pointer" }}>
            <path d={linea(j.curvas!.perdida.v, 0)} fill="none" stroke={ROJO} strokeWidth={resalta === j.playerId ? 3 : 1} opacity={resalta && resalta !== j.playerId ? 0.12 : 0.35} />
            <path d={linea(j.curvas!.robo.v, 1)} fill="none" stroke={VERDE} strokeWidth={resalta === j.playerId ? 3 : 1} opacity={resalta && resalta !== j.playerId ? 0.12 : 0.35} />
          </g>
        ))}
        <path d={linea(mp, 0)} fill="none" stroke={ROJO} strokeWidth={4} />
        <path d={linea(mr, 1)} fill="none" stroke={VERDE} strokeWidth={4} />
      </svg>
      </div>
      {quien ? (
        <p className="mt-2 text-sm text-white/70">
          <b className="text-white">{quien.nombre}</b>: tras perder, {fmt(quien.curvas!.perdida.v[1], 1)} km/h en el segundo 1 y {fmt(quien.curvas!.perdida.v[5], 1)} en el 5 ({quien.curvas!.perdida.n} pérdidas con él en el campo); tras robar, {fmt(quien.curvas!.robo.v[1], 1)} y {fmt(quien.curvas!.robo.v[5], 1)} km/h.
        </p>
      ) : (
        <Entrenar>
          <p className="mt-2 text-sm text-white/70">
            <b className="text-[#C8A96B]">Qué entrenamos:</b> {cae > 10 ? "rondo de transición con 5 s de presión obligatoria tras perder (la regla de los 5 s), series de 1′." : "mantener la regla de los 5 s y llevarla a la salida tras robar."}
          </p>
        </Entrenar>
      )}
    </Bloque>
  );
}

function Cuadrante({ p, abre }: { p: PartidoCondicional; abre: (id: string) => void }) {
  const [metrica, setMetrica] = useState<PorMinuto>("hsrMin");
  const js = p.jugadores.filter((j) => deCampo(j) && j.momentos!.conBalon.min >= MIN_MUESTRA * 2 && j.momentos!.sinBalon.min >= MIN_MUESTRA * 2);
  if (!js.length) return null;
  const W = 520;
  const H = 400;
  const val = (x: Metricas) => x[metrica] ?? 0;
  const xs = js.map((j) => val(j.momentos!.conBalon));
  const ys = js.map((j) => val(j.momentos!.sinBalon));
  const paso = metrica === "mMin" ? 10 : 5;
  const lo = Math.max(0, Math.floor(Math.min(...xs, ...ys) / paso) * paso - paso);
  const hi = Math.ceil(Math.max(...xs, ...ys) / paso) * paso + paso;
  const sx = (v: number) => 44 + ((v - lo) / (hi - lo)) * (W - 64);
  const sy = (v: number) => H - 34 - ((v - lo) / (hi - lo)) * (H - 54);
  const mx = mediaEquipo(p.jugadores, "conBalon")[metrica];
  const my = mediaEquipo(p.jugadores, "sinBalon")[metrica];
  const unidad = NOMBRE_METRICA[metrica].largo;
  const nc = nombresCortos(p.jugadores.map((x) => x.nombre));
  /* Etiquetas sin pisarse (03/12/2026, jueces): de arriba abajo, cada una sube hasta que no choca con otra ya puesta. */
  const puestas: { x: number; y: number; w: number }[] = [];
  /* Sólo los nombres de los extremos (los 6 más lejos de la media); el resto, al pasar o tocar (03/12/2026, jueces). */
  const lejos = new Set(
    [...js]
      .sort((a, b) => Math.hypot(val(b.momentos!.conBalon) - mx, val(b.momentos!.sinBalon) - my) - Math.hypot(val(a.momentos!.conBalon) - mx, val(a.momentos!.sinBalon) - my))
      .slice(0, 6)
      .map((j) => j.playerId),
  );
  const rompen = js.filter((j) => val(j.momentos!.conBalon) > mx && val(j.momentos!.sinBalon) > my);
  const etiquetas = js
    .map((j) => {
      const cx = sx(val(j.momentos!.conBalon));
      const cy = sy(val(j.momentos!.sinBalon));
      return { j, cx, cy, r: 5 + j.momentos!.enJuego.min / 8 };
    })
    .sort((a, b) => a.cy - b.cy)
    .map((e) => {
      const w = (nc.get(e.j.nombre) ?? "").length * 6.2 + 6;
      let ly = e.cy - e.r - 3;
      for (let intento = 0; intento < 12 && puestas.some((q) => Math.abs(q.x - e.cx) < (q.w + w) / 2 && Math.abs(q.y - ly) < 12); intento++) ly -= 12;
      puestas.push({ x: e.cx, y: ly, w });
      return { ...e, ly };
    });
  return (
    <Bloque
      titulo="Con balón o sin balón"
      frase={rompen.length ? `Rompen y presionan: ${rompen.slice(0, 4).map((j) => nc.get(j.nombre)).join(", ")}${rompen.length > 4 ? "…" : ""}` : "Nadie por encima de la media con y sin balón"}
      info={
        <>
          Cada jugador: lo que corre cuando tenemos el balón (→) y cuando lo tiene el rival (↑), en {unidad}. Las rayas, la media del equipo; el tamaño, los minutos en juego; los nombres, de los seis que más se alejan de la media (el resto al pasar el ratón); toca un jugador para verle.
          {rompen.length ? ` Por encima de la media con balón y sin balón: ${rompen.map((j) => nc.get(j.nombre)).join(", ")}.` : ""} Más carrera no es mejor: un central arriba a la izquierda suele ser que nos atacan a la espalda.
        </>
      }
      className="h-full"
    >
      <Segmented
        ariaLabel="Métrica"
        value={metrica}
        onChange={setMetrica}
        options={[
          { key: "hsrMin", label: "HSR" },
          { key: "hmldMin", label: "HMLD" },
          { key: "explMin", label: "Explosiva" },
          { key: "mMin", label: "Metros" },
        ]}
      />
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Con balón frente a sin balón">
        <line x1={sx(lo)} y1={sy(lo)} x2={sx(hi)} y2={sy(hi)} stroke={tinta(0.2)} strokeDasharray="4 4" />
        <line x1={sx(mx)} x2={sx(mx)} y1={20} y2={H - 34} stroke={tinta(0.15)} />
        <line y1={sy(my)} y2={sy(my)} x1={44} x2={W - 20} stroke={tinta(0.15)} />
        <text x={W - 22} y={30} fontSize={11} textAnchor="end" fill={ORO}>Rompe y presiona</text>
        <text x={50} y={30} fontSize={11} fill={tinta(0.5)}>Sólo presiona</text>
        <text x={W - 22} y={H - 40} fontSize={11} textAnchor="end" fill={tinta(0.5)}>Sólo ataca el espacio</text>
        <text x={50} y={H - 40} fontSize={11} fill={tinta(0.45)}>Juego posicional</text>
        {etiquetas.map(({ j, cx, cy, r, ly }) => (
          <g key={j.playerId} onClick={() => abre(j.playerId)} style={{ cursor: "pointer" }}>
            <title>{`${j.nombre}: ${fmt(j.momentos!.conBalon[metrica], 1)} con balón · ${fmt(j.momentos!.sinBalon[metrica], 1)} sin balón (${unidad}). Toca para verle.`}</title>
            <circle cx={cx} cy={cy} r={r} fill={AZUL} fillOpacity={0.25} stroke={AZUL} />
            {lejos.has(j.playerId) && Math.abs(ly - (cy - r - 3)) > 2 && <line x1={cx} y1={cy - r} x2={cx} y2={ly + 2} stroke={tinta(0.3)} />}
            {lejos.has(j.playerId) && (
              <text x={cx} y={ly} fontSize={11} textAnchor="middle" fill={tinta(0.85)}>
                {nc.get(j.nombre)}
              </text>
            )}
          </g>
        ))}
        <text x={W / 2} y={H - 8} fontSize={11} textAnchor="middle" fill={tinta(0.5)}>con balón →</text>
        <text x={12} y={H / 2} fontSize={11} textAnchor="middle" fill={tinta(0.5)} transform={`rotate(-90 12 ${H / 2})`}>sin balón →</text>
      </svg>
    </Bloque>
  );
}

function Ranking({ p, clave, metrica, color, abre, id, titulo, accion }: { p: PartidoCondicional; clave: ClaveMomento; metrica: PorMinuto; color: string; abre: (id: string) => void; id?: string; titulo: string; accion?: ReactNode }) {
  const nc = nombresCortos(p.jugadores.map((x) => x.nombre));
  const minFase = p.equipo.fases?.[clave];
  const val = (j: JugadorCondicional) => j.momentos![clave][metrica] ?? 0;
  const js = p.jugadores.filter((j) => deCampo(j) && j.momentos![clave].min >= MIN_MUESTRA).sort((a, b) => val(b) - val(a));
  const max = Math.max(1, ...js.map(val));
  const media = mediaEquipo(p.jugadores, clave)[metrica];
  if (!js.length) return null;
  return (
    <Bloque
      id={id}
      titulo={titulo}
      accion={accion}
      frase={`Más rápido al reaccionar: ${nc.get(js[0].nombre)} (${fmt(val(js[0]), 1)} m/min de ${NOMBRE_METRICA[metrica].corto === "HMLD" ? "carga alta" : NOMBRE_METRICA[metrica].corto}) · media ${fmt(media, 1)}`}
      info={
        <>
          {NOMBRE_METRICA[metrica].largo} en los {p.reglas.transicion} s tras perder el balón en juego. La raya vertical, la media del equipo ({fmt(media, 1)}); a la derecha, sus minutos en ese momento (resaltados, tendencia). La regla de muestra de toda el área: {REGLA_MUESTRA}. Sólo jugadores de campo con GPS fiable
          {minFase != null ? ` (el equipo estuvo ${fmt(minFase, 1)}′ en él, ${clave === "transDef" ? `${p.equipo.perdidasEnJuego} pérdidas` : clave === "transOf" ? `${p.equipo.robosEnJuego} recuperaciones` : "en total"})` : ""}.
          {minFase != null && minFase < MIN_TENDENCIA ? " Muestra corta: léelo como tendencia." : ""}
        </>
      }
      className="h-full"
    >
    <div className="space-y-1.5">
      {js.map((j) => {
        const v = val(j);
        return (
          <div key={j.playerId} className="grid grid-cols-[120px_1fr_56px_48px] items-center gap-2 text-sm">
            <span className="truncate text-white/75">
              <Nombre j={j} abre={abre} texto={nc.get(j.nombre)} />
            </span>
            <div className="relative h-4">
              <div className="absolute top-1/2 h-px w-full bg-white/10" />
              <div className="absolute top-1/2 h-0.5 -translate-y-1/2 rounded" style={{ width: `${(v / max) * 100}%`, background: color }} />
              <div className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: `${(v / max) * 100}%`, background: color }} />
              <div className="absolute inset-y-0 w-px bg-white/40" style={{ left: `${(media / max) * 100}%` }} title="media del equipo" />
            </div>
            <span className="text-right tabular-nums text-white/70">{fmt(v, 1)}</span>
            {/* Su base (jueces: «no se señala a un chaval sin enseñar en qué muestra»): sus minutos en ese momento. */}
            <span className={`text-right text-[11px] tabular-nums ${j.momentos![clave].min < MIN_TENDENCIA ? "font-semibold text-white/75" : "text-white/40"}`} title={`${fmt(j.momentos![clave].min, 1)} minutos en este momento${j.momentos![clave].min < MIN_TENDENCIA ? ": muestra corta, tendencia" : ""}`}>
              {fmt(j.momentos![clave].min, 1)}′
            </span>
          </div>
        );
      })}
    </div>
    </Bloque>
  );
}

const FASES_MATRIZ: ClaveMomento[] = ["ataqueOrg", "transOf", "abpOf", "defensaOrg", "transDef", "abpDef"];

function Matriz({ p, abre }: { p: PartidoCondicional; abre: (id: string) => void }) {
  const [metrica, setMetrica] = useState<PorMinuto>("hsrMin");
  const js = p.jugadores.filter(deCampo).sort((a, b) => b.momentos!.total.min - a.momentos!.total.min);
  /* Sin filas ni columnas vacías (03/12/2026, jueces: «parece un hueco»): fuera quien no tiene ningún dato y la fase que nadie tiene. */
  const fasesCon = FASES_MATRIZ.filter((k) => p.jugadores.filter(deCampo).some((j) => porMinutoSeguro(j.momentos![k], metrica) != null));
  const fuera = js.filter((j) => fasesCon.every((k) => porMinutoSeguro(j.momentos![k], metrica) == null));
  const jsVer = js.filter((j) => !fuera.includes(j));
  const rangos = fasesCon.map((k) => {
    const v = js.map((j) => porMinutoSeguro(j.momentos![k], metrica)).filter((x): x is number => x != null);
    return v.length ? [Math.min(...v), Math.max(...v)] : [0, 0];
  });
  /* 16/12/2026 (rediseño): el titular, la casilla más alta. */
  let top: { j: JugadorCondicional; k: ClaveMomento; v: number } | null = null;
  for (const j of jsVer)
    for (const k of fasesCon) {
      const v = porMinutoSeguro(j.momentos![k], metrica);
      if (v != null && (!top || v > top.v)) top = { j, k, v };
    }
  const nc = nombresCortos(p.jugadores.map((x) => x.nombre));
  return (
    <Bloque
      id="firma"
      titulo="La firma de cada uno"
      frase={top ? `Más ${NOMBRE_METRICA[metrica].corto} por minuto: ${nc.get(top.j.nombre)}, ${CORTOS[top.k]?.toLowerCase()} (${fmt(top.v, 1)} m/min)` : undefined}
      info={
        <>
          {NOMBRE_METRICA[metrica].largo} de cada jugador en cada fase; el color, contra el resto de jugadores de campo en esa fase. Regla de muestra de toda el área: {REGLA_MUESTRA}. Vacías, las fases con menos de {MIN_MUESTRA}′ para ese jugador; con un punto, las de {MIN_MUESTRA}′ a {MIN_TENDENCIA}′ (su tiempo, al pasar el ratón).
          {fuera.length ? ` Sin ninguna fase con ${MIN_MUESTRA}′ o más (fuera de la tabla): ${fuera.map((j) => j.nombre).join(", ")}.` : ""}
          {fasesCon.length < FASES_MATRIZ.length ? ` Sin columna, las fases en las que nadie llega a ${MIN_MUESTRA}′: ${FASES_MATRIZ.filter((k) => !fasesCon.includes(k)).map((k) => CORTOS[k]).join(", ")}.` : ""} Toca un nombre para ver al jugador.
        </>
      }
    >
    <div className="-mx-3 sm:-mx-5">
    <Plegable titulo="Ver la firma de cada uno">
    <div className="overflow-x-auto">
      <div className="px-3 pb-1 sm:px-5">
        <Segmented
          ariaLabel="Métrica de la firma"
          value={metrica}
          onChange={setMetrica}
          options={[
            { key: "hsrMin", label: "HSR" },
            { key: "hmldMin", label: "HMLD" },
            { key: "explMin", label: "Explosiva" },
          ]}
        />
      </div>
      <table className="w-full min-w-[720px] text-sm">
        <thead>
          <tr className="text-[11px] uppercase tracking-wider text-white/45">
            <th className="sticky left-0 z-10 bg-[#0B0F14] px-4 py-2 text-left">Jugador</th>
            {fasesCon.map((k) => (
              <th key={k} className="px-2 py-2 text-center" style={{ color: COLOR[k] }}>{CORTOS[k]}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {jsVer.map((j) => (
            <tr key={j.playerId} className="border-t border-white/5">
              <td className="sticky left-0 z-10 bg-[#0B0F14] px-4 py-1.5 text-white">
                <Nombre j={j} abre={abre} />
              </td>
              {fasesCon.map((k, i) => {
                const v = porMinutoSeguro(j.momentos![k], metrica);
                const [lo, hi] = rangos[i];
                const a = v == null || hi <= lo ? 0 : (v - lo) / (hi - lo);
                return (
                  <td key={k} className="px-1 py-1 text-center">
                    <div
                      className="rounded-md py-1.5 tabular-nums"
                      style={{ background: v == null ? "rgb(var(--rmcf-ink-rgb) / .05)" : `color-mix(in srgb, ${COLOR[k]} ${Math.round(10 + a * 55)}%, transparent)`, fontWeight: a > 0.55 ? 700 : undefined }}
                      title={v == null ? `Muestra corta: ${fmt(j.momentos![k].min, 1)} min en esta fase (no se calcula)` : `${fmt(j.momentos![k].min, 1)} min en esta fase${j.momentos![k].min < MIN_TENDENCIA ? ": tendencia" : ""}`}
                    >
                      {v == null ? <span className="sr-only">muestra corta</span> : fmt(v, 1)}
                      {v != null && j.momentos![k].min < MIN_TENDENCIA ? <span className="ml-0.5 align-super text-[10px] text-white/70" aria-label="tendencia">•</span> : null}
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    </Plegable>
    </div>
    </Bloque>
  );
}

/* La lectura de una huella: a qué altura está con balón y sin balón (en metros desde nuestra portería) y por dónde. 16/12/2026 (rediseño): frase de una línea + el carril al ⓘ. */
function lecturaHuella(con: number[], sin: number[], largo: number | undefined, ancho: number | undefined, quien: string) {
  const a = alturaDe(con);
  const b = alturaDe(sin);
  if (!a || !b) return null;
  const L = largo ?? 105;
  const A = ancho ?? 68;
  const m = (x: number) => Math.round((x / 100) * L);
  const dif = m(a.x) - m(b.x);
  return {
    frase: `Con balón a ${m(a.x)} m de nuestra portería, sin balón a ${m(b.x)} m`,
    carril: `${quien}: ${dif >= 0 ? `${dif} m más atrás al perderlo` : `${-dif} m más arriba sin balón`}. ${carril(a.y) === carril(b.y) ? `Con y sin balón, por ${carril(a.y)}.` : `Con balón carga ${carril(a.y)}; sin balón se desplaza ${Math.round((Math.abs(a.y - b.y) / 100) * A)} m hacia ${carril(b.y)}.`}`,
  };
}

function Huella({ titulo, color, celdas, pequena = false }: { titulo: string; color: string; celdas: number[]; pequena?: boolean }) {
  const W = 320;
  const H = 210;
  const max = Math.max(1, ...celdas);
  const cw = W / HX;
  const ch = H / HY;
  return (
    <figure className="space-y-1">
      <figcaption className="text-xs uppercase tracking-[0.18em]" style={{ color }}>{titulo}</figcaption>
      <svg viewBox={`-4 -4 ${W + 8} ${H + 8}`} className={pequena ? "w-full max-w-[360px] xl:max-w-[300px]" : "w-full"} role="img" aria-label={`Huella ${titulo}`}>
        <rect x={0} y={0} width={W} height={H} rx={4} fill="rgb(var(--rmcf-ink-rgb) / .03)" stroke={tinta(0.3)} />
        {/* 17/12/2026 (el analista: «mejor tipo mapa de calor y no pixelado»): las celdas, difuminadas dentro del campo. */}
        <CalorSuave ancho={W} alto={H} celda={Math.min(cw, ch)}>
          {celdas.map((v, i) => {
            const cx = i % HX;
            const cy = Math.floor(i / HX);
            return v > 0 ? <rect key={i} x={cx * cw} y={H - (cy + 1) * ch} width={cw} height={ch} fill={color} opacity={Math.min(1, Math.pow(v / max, 0.7) * 1.05)} /> : null;
          })}
        </CalorSuave>
        <line x1={W / 2} x2={W / 2} y1={0} y2={H} stroke={tinta(0.35)} />
        <circle cx={W / 2} cy={H / 2} r={H * 0.13} fill="none" stroke={tinta(0.35)} />
        <rect x={0} y={H * 0.2} width={W * 0.16} height={H * 0.6} fill="none" stroke={tinta(0.35)} />
        <rect x={W * 0.84} y={H * 0.2} width={W * 0.16} height={H * 0.6} fill="none" stroke={tinta(0.35)} />
        <text x={W - 6} y={H - 6} fontSize={10} textAnchor="end" fill={tinta(0.45)}>ataque →</text>
      </svg>
    </figure>
  );
}

const COLS: { k: ClaveMomento; m: keyof Metricas; t: string; d?: number }[] = [
  { k: "total", m: "min", t: "Min", d: 1 },
  { k: "total", m: "m", t: "Metros" },
  { k: "total", m: "mMin", t: "m/min", d: 1 },
  { k: "total", m: "hsr", t: "HSR (m)" },
  { k: "total", m: "hmld", t: "HMLD (m)" },
  { k: "total", m: "expl", t: "Explosiva (m)" },
  { k: "total", m: "esfAI", t: "Esf. HSR" },
  { k: "total", m: "sprints", t: "Sprints" },
  { k: "total", m: "vmax", t: "Vel. máx", d: 1 },
  { k: "total", m: "acc", t: "Acel." },
  { k: "total", m: "dec", t: "Fren." },
  { k: "conBalon", m: "mMin", t: "Con balón m/min", d: 1 },
  { k: "sinBalon", m: "mMin", t: "Sin balón m/min", d: 1 },
  { k: "transDef", m: "hsrMin", t: "Tras perder HSR/min", d: 1 },
];

function Tabla({ p, abre }: { p: PartidoCondicional; abre: (id: string) => void }) {
  /* Orden por columna (03/12/2026, jueces): un toque ordena de más a menos, otro de menos a más. */
  const [orden, setOrden] = useState<{ col: number; desc: boolean }>({ col: 0, desc: true });
  const valor = (j: JugadorCondicional, col: number) => (col < 0 ? (j.picos?.m1 ?? -1) : Number(j.momentos![COLS[col].k][COLS[col].m] ?? -1));
  const todos = p.jugadores.filter((j) => j.jugo && j.momentos);
  const ordena = (a: JugadorCondicional, b: JugadorCondicional) => (orden.desc ? valor(b, orden.col) - valor(a, orden.col) : valor(a, orden.col) - valor(b, orden.col));
  const campo = todos.filter(deCampo).sort(ordena);
  const porteros = todos.filter((j) => j.fiable && j.puesto === "Goalkeeper");
  const fuera = todos.filter((j) => !j.fiable);
  const rango = COLS.map((c) => {
    const v = campo.map((j) => Number(j.momentos![c.k][c.m] ?? 0));
    return v.length ? [Math.min(...v), Math.max(...v)] : [0, 0];
  });
  const cabecera = (texto: string, col: number) => (
    <th key={texto} className="px-2 py-2 text-right" aria-sort={orden.col === col ? (orden.desc ? "descending" : "ascending") : "none"}>
      <button type="button" onClick={() => setOrden((o) => ({ col, desc: o.col === col ? !o.desc : true }))} className="uppercase tracking-wider hover:text-white">
        {texto}
        {orden.col === col ? (orden.desc ? " ↓" : " ↑") : ""}
      </button>
    </th>
  );
  const fila = (j: JugadorCondicional, comparar: boolean) => (
    <tr key={j.playerId} className="border-b border-white/5">
      <td className="sticky left-0 z-10 bg-[#0B0F14] px-4 py-1.5">
        <span className="text-white">
          <Nombre j={j} abre={abre} />
        </span>
        <span className="ml-2 text-xs text-white/40">{PUESTO_ES[j.puesto ?? ""] ?? ""}</span>
        {!j.fiable && <span className="ml-2 rounded bg-white/10 px-1.5 text-[11px] text-white/60">GPS no fiable</span>}
      </td>
      <td className="px-2 py-1.5 text-right tabular-nums text-white/70">{j.fiable ? fmt(j.picos?.m1) : ""}</td>
      {COLS.map((c, i) => {
        const v = Number(j.momentos![c.k][c.m] ?? 0);
        const [lo, hi] = rango[i];
        const a = comparar && hi > lo ? (v - lo) / (hi - lo) : 0;
        return (
          <td key={c.t} className="px-2 py-1.5 text-right tabular-nums" style={{ background: comparar ? `rgba(200,169,107,${0.05 + a * 0.38})` : undefined, opacity: j.fiable ? 1 : 0.4 }}>
            {j.fiable || c.m === "min" ? fmt(v, c.d ?? 0) : ""}
          </td>
        );
      })}
    </tr>
  );
  const separador = (texto: string) => (
    <tr>
      <td colSpan={COLS.length + 2} className="sticky left-0 bg-white/[0.03] px-4 py-1.5 text-[11px] uppercase tracking-[0.16em] text-white/45">
        {texto}
      </td>
    </tr>
  );
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[1000px] text-sm">
        <thead>
          <tr className="border-b border-white/10 text-left text-[11px] uppercase tracking-wider text-white/45">
            <th className="sticky left-0 z-10 bg-[#0B0F14] px-4 py-2">Jugador</th>
            {cabecera("Pico 1′", -1)}
            {COLS.map((c, i) => cabecera(c.t, i))}
          </tr>
        </thead>
        <tbody>
          {campo.map((j) => fila(j, true))}
          {porteros.length > 0 && separador("Portero · va aparte, no entra en el color ni en las medias")}
          {porteros.map((j) => fila(j, false))}
          {fuera.length > 0 && separador("GPS no fiable · sólo sus minutos")}
          {fuera.map((j) => fila(j, false))}
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  JUGADOR                                                            */
/* ------------------------------------------------------------------ */

const LINEA_ES = LINEA_PLURAL;

/*
| SU PUESTO EN LA TEMPORADA (16/12/2026, jueces: «“su línea” es la mediana de 3
| defensas de este partido»): su percentil entre todas las apariciones de 45′ o más
| de los de su puesto en los otros partidos con GPS (refPuesto), con el n.
*/
function frenteLinea(v: number, rp: RefPuesto | null, linea: string | undefined) {
  if (!rp || !linea) return undefined;
  const pc = percentilDe(rp.valores, v);
  return `percentil ${pc} de los ${linea} (mediana ${fmt(rp.mediana, 1)}; ${rp.n} apariciones de 45′ o más en la temporada${rp.tendencia ? ", tendencia" : ""})`;
}

/*
| LO QUE PIDE SU SEMANA (03/12/2026; 16/12/2026, los tres jueces: «un veredicto con
| semáforo y verbo en la primera línea», «la misma referencia que en Comparar: sus
| partidos de 45′ o más, con el n», «su línea con toda la temporada»).
| 16/12/2026 (rediseño visual): en la cabecera del jugador sólo queda la decisión
| (Pastilla) y tres medidores; todo este texto va a su ⓘ.
*/
function textoSemana({ p, j, r, fl, todos }: { p: PartidoCondicional; j: JugadorCondicional; r: JugadorResumen; fl: FilaLunes | undefined; todos: FilaIndice[] }) {
  const M = j.momentos!;
  const frases: string[] = [];
  if (M.total.min < 30) frases.push(`Jugó ${fmt(M.total.min)}′: sus cifras por minuto son una tendencia, no una conclusión.`);
  const linea = LINEA_ES[j.puesto ?? ""] ?? "de su puesto";
  const rp = refPuesto(todos, p.partido, r.puesto, (x) => x.hmldMin);
  if (rp && M.total.min >= 30)
    frases.push(`Carga: ${fmt(M.total.hmld)} m de HMLD (${fmt(r.hmldMin, 1)} m/min), percentil ${percentilDe(rp.valores, r.hmldMin)} de los ${linea} (mediana ${fmt(rp.mediana, 1)}, ${textoRefPuesto(rp, linea)}).`);
  const rj = refJugador(todos, p.partido, r.id, (x) => x.hmldMin);
  if (rj && M.total.min >= 45) frases.push(`HMLD por minuto ${signoPct(difPct(r.hmldMin, rj))} ${textoRefJugador(rj)} (${fmt(rj.media, 1)}).`);
  /* La fase en que más se separa del equipo (con muestra suficiente: él con 5′ o más y el equipo con 5′ o más). */
  const fases = MOMENTOS_JUEGO.filter((k) => k !== "parado" && M[k].min >= MIN_MUESTRA && (p.equipo.fases?.[k] ?? 99) >= 5).map((k) => ({ k, yo: M[k].mMin, eq: mediaEquipo(p.jugadores, k).mMin }));
  const mas = fases.filter((f) => f.eq).sort((a, b) => Math.abs(b.yo / b.eq - 1) - Math.abs(a.yo / a.eq - 1))[0];
  if (mas && Math.abs(mas.yo / mas.eq - 1) >= 0.05)
    frases.push(`Donde más se separa del equipo: ${CORTOS[mas.k]}, ${fmt(mas.yo)} frente a ${fmt(mas.eq)} m/min (${pct(mas.yo, mas.eq) > 0 ? "+" : ""}${pct(mas.yo, mas.eq)} %, en ${fmt(M[mas.k].min, 1)}′).`);
  const d = fl?.d;
  return (
    <>
      {d ? (
        <span className="block font-semibold text-white">
          {TEXTO_ESTADO[d.estado]}: {d.estado === "compensa" ? <>MD+1 compensatorio{fl?.falta ? <>, {leFaltan(fl.falta)}</> : null}.</> : <>MD+1 {d.md1.toLowerCase()}, MD+2 {d.md2.charAt(0).toLowerCase() + d.md2.slice(1)}.</>}
        </span>
      ) : null}
      {d ? (
        <span className="mt-1 block">
          {d.estado === "compensa"
            ? fl?.falta
              ? `Frente a la ${baseFalta(fl.falta, r.puesto)}${fl.falta.orientativa ? " · entrada corta (menos de 15′): cifra orientativa" : ""}.`
              : `Jugó menos de 45′.`
            : d.pctM != null && d.pctHsr != null
              ? `Metros ${Math.round(d.pctM)} % y HSR ${Math.round(d.pctHsr)} % de su media, ${textoRefJugador(d.ref)}.`
              : "Sin partidos suyos de 45′ o más con GPS para compararlo."}{" "}
          Regla: más del 120 % → sin alta intensidad en MD+2; menos del 80 % → con alta intensidad (criterio de partida del área, ajustable).
        </span>
      ) : null}
      {frases.map((f) => (
        <span key={f} className="mt-1 block">
          {f}
        </span>
      ))}
    </>
  );
}

/* Una barra de percentil (0-100) con la raya en la mediana de su puesto (P50). */
function BarraPercentil({ pc }: { pc: number }) {
  return (
    <div className="relative h-2 w-full rounded-full bg-white/[0.06]" title={`Percentil ${pc}: la raya, la mediana de su puesto`}>
      <div className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.max(2, Math.min(100, pc))}%`, background: ORO_CP }} />
      <div className="absolute -inset-y-0.5 w-px bg-white/60" style={{ left: "50%" }} />
    </div>
  );
}

/*
| LA TIRA DE JUGADORES (16/12/2026, rediseño visual: «la fila de 17 chips ocupa media
| pantalla»): deslizable, fija bajo las pestañas, con el dorsal en un aro del color de
| su semáforo, el nombre corto y sus minutos («*» con menos de 45′). Los que quedan
| fuera de las cuentas, tachados; el portero, aparte al final.
*/
const PUESTO_TIRA: Record<string, string> = { Defender: "DEF", Midfielder: "MED", Attacker: "DEL" };
function TiraJugadores({ js, actual, setId, lunes }: { js: JugadorCondicional[]; actual: string; setId: (id: string) => void; lunes: FilaLunes[] }) {
  const caja = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = caja.current?.querySelector<HTMLElement>(`[data-jugador="${CSS.escape(actual)}"]`);
    const c = caja.current;
    if (el && c) c.scrollTo({ left: Math.max(0, el.offsetLeft - c.clientWidth / 2 + el.clientWidth / 2), behavior: "smooth" });
  }, [actual]);
  const nc = nombresCortos(js.map((x) => x.nombre));
  const orden = [...js.filter((x) => x.puesto !== "Goalkeeper"), ...js.filter((x) => x.puesto === "Goalkeeper")];
  return (
    <div style={{ top: "calc(var(--alto-cabecera, 0px) + 3.1rem)" }} className="sticky z-10 -mx-4 bg-[#0B0F14]/95 backdrop-blur sm:-mx-6 lg:-mx-10">
      <div className="relative">
        <PistaMas />
        <div ref={caja} role="group" aria-label="Elige jugador" className="flex gap-1.5 overflow-x-auto px-4 py-1.5 pr-10 scrollbar-none sm:px-6 lg:px-10">
          {orden.map((x, i) => {
            const mins = x.momentos!.total.min;
            const motivo = x.fiable ? "" : coma(x.motivo) || "GPS no fiable";
            const primerPortero = x.puesto === "Goalkeeper" && (i === 0 || orden[i - 1].puesto !== "Goalkeeper");
            const fl = lunes.find((f) => f.j.id === x.playerId);
            const color = fl ? COLOR_ESTADO[fl.d.estado] : "rgb(var(--rmcf-ink-rgb) / .3)";
            const on = x.playerId === actual;
            return (
              <span key={x.playerId} className="contents">
                {primerPortero ? <span className="shrink-0 self-center pl-1 font-mono text-[10px] uppercase tracking-[0.16em] text-white/45">Portero</span> : null}
                <button
                  type="button"
                  data-jugador={x.playerId}
                  onClick={() => setId(x.playerId)}
                  aria-pressed={on}
                  title={`${x.nombre} · ${x.fiable ? (mins < 45 ? `${fmt(mins)}′: muestra corta, sus cifras por minuto son tendencia` : `${fmt(mins)}′`) : `fuera de las cuentas: ${motivo}`}${fl ? ` · ${TEXTO_ESTADO[fl.d.estado]}` : ""}`}
                  className={`flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full border py-1 pl-1 pr-2.5 text-[13px] transition ${on ? "border-[#C8A96B] bg-[#C8A96B]/15 text-white" : "border-white/10 text-white/70 hover:border-white/30"}`}
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 font-mono text-[11px] font-bold tabular-nums text-white" style={{ borderColor: color }}>
                    {x.dorsal ?? x.nombre.slice(0, 1)}
                  </span>
                  <span className={x.fiable ? "" : "line-through opacity-60"}>{nc.get(x.nombre) ?? x.nombre}</span>
                  {/* 27/12/2026 (análisis, pedido en la ronda anterior): su puesto, «3 Aguado · DEF · 98′». */}
                  <span className="font-mono text-[10px] tabular-nums text-white/45">
                    {PUESTO_TIRA[x.puesto ?? ""] ? `${PUESTO_TIRA[x.puesto ?? ""]} · ` : ""}
                    {fmt(mins)}′{x.fiable && mins < 45 ? "*" : ""}
                  </span>
                </button>
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/*
| QUÉ ENTRENAMOS, JUGADOR A JUGADOR (16/12/2026, 2.ª vuelta, fútbol: «cuando quede por
| debajo de la mediana de su línea en presión tras pérdida, repliegues, rupturas o
| llegadas, por 90′ y con n: la tarea, qué se cuenta, el objetivo y su vídeo»). Su
| cifra de hoy frente a la mediana de los de su puesto con 45′ o más en los otros
| partidos con GPS (refPuestoAcc). Sólo con 45′ o más hoy; con menos de 10
| apariciones en la base, tendencia. Sólo con «Qué entrenar» encendido en Ajustes,
| como el resto de tareas del área (Acciones).
*/
type AccEntrenar = { k: string; t: string; tipo: string; u: string; dec: number; val: (a: AccTemporada, min: number) => number | null; min?: (a: AccTemporada) => boolean; tarea: string; cuenta: string; hoy: (a: AccTemporada, min: number) => string };
const ACC_ENTRENAR: AccEntrenar[] = [
  {
    k: "presion",
    t: "Presión tras pérdida",
    tipo: "presion",
    u: "%",
    dec: 0,
    val: (a) => (a.tpCerca >= 3 ? (100 * a.tpPresiona) / a.tpCerca : null),
    tarea: "rondo de transición 4×4+3 en 30×25 m: al perder, dos al balón en 2 s (6 series de 1′)",
    cuenta: "pérdidas cerca de él en las que se echa encima en 5 s",
    hoy: (a) => `${a.tpPresiona} de ${a.tpCerca} cerca (${Math.round((100 * a.tpPresiona) / Math.max(1, a.tpCerca))} %)`,
  },
  { k: "repliegues", t: "Repliegues", tipo: "repliegues", u: "por 90′", dec: 1, val: (a, m) => (a.P / m) * 90, tarea: "transición defensiva: al perder, repliegue por detrás del balón a la señal (bloques de 4′)", cuenta: "sus carreras hacia nuestra portería a más de 21 km/h tras perder (GPS)", hoy: (a, m) => `${a.P} en ${fmt(m)}′` },
  { k: "rupturas", t: "Rupturas", tipo: "rupturas", u: "por 90′", dec: 1, val: (a, m) => (a.R / m) * 90, tarea: "ataque en campo grande con ruptura a la espalda a la señal del pasador (bloques de 4′)", cuenta: "sus carreras de 1 s o más a más de 21 km/h hacia la espalda (GPS) y cuántas reciben pase", hoy: (a, m) => `${a.R} en ${fmt(m)}′` },
  { k: "area", t: "Llegadas al área", tipo: "area", u: "por 90′", dec: 1, val: (a, m) => ((a.areaN ?? a.area) / m) * 90, tarea: "finalización con llegada desde segunda línea al área (bloques de 4′)", cuenta: "sus carreras que acaban en el área rival (GPS)", hoy: (a, m) => `${a.areaN ?? a.area} en ${fmt(m)}′` },
];
function QueEntrenamosJugador({ p, r, todos }: { p: PartidoCondicional; r: JugadorResumen; todos: FilaIndice[] }) {
  const entrenar = useTextosEntrenar();
  if (!entrenar || r.min < MIN_REF_JUGADOR) return null;
  const hoy = accHoy(todos, p.partido, r.id);
  if (!hoy) return null;
  const linea = LINEA_ES[r.puesto ?? ""];
  if (!linea) return null;
  const filas = ACC_ENTRENAR.map((x) => {
    const v = x.val(hoy.acc, hoy.min);
    const ref = refPuestoAcc(todos, p.partido, r.puesto, x.val);
    return v != null && ref && v < ref.mediana ? { x, v, ref } : null;
  }).filter((x): x is NonNullable<typeof x> => x != null);
  if (!filas.length) return null;
  return (
    <div className="mt-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-sm text-white/75">
      <p className="font-semibold text-[#C8A96B]">Qué entrenamos</p>
      <ul className="mt-1 space-y-2">
        {filas.map(({ x, v, ref }) => (
          <li key={x.k}>
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <b className="text-white">{x.t}:</b>
              <span className="tabular-nums">
                {x.hoy(hoy.acc, hoy.min)}, {fmt(v, x.dec)} {x.u} frente a {fmt(ref.mediana, x.dec)} {x.u}, la mediana de los {linea} ({ref.n} {ref.n === 1 ? "aparición" : "apariciones"} de 45′ o más en los otros partidos con GPS{ref.tendencia ? ": tendencia" : ""})
              </span>
              <EnlaceVista partido={p.partido} params={{ vista: "acciones", jugador: r.id, tipo: x.tipo }} className="ml-auto inline-flex min-h-[28px] items-center gap-1 rounded-md border border-white/15 px-2 text-[11px] text-[#C8A96B] hover:border-white/30">
                <Film size={12} aria-hidden /> Su vídeo
              </EnlaceVista>
            </span>
            <span className={`mt-0.5 block ${ref.tendencia ? "text-white/50" : ""}`}>
              <b className="text-white/85">Tarea:</b> {x.tarea}. <b className="text-white/85">Se cuenta:</b> {x.cuenta}. <b className="text-white/85">{ref.tendencia ? "A vigilar" : "Objetivo"}:</b> ≥ {fmt(ref.mediana, x.dec)} {x.u}, la mediana de su línea.
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Los rótulos de los Heroe, enteros por debajo de sm (sin «…» y con menos espaciado): 16/12/2026, 3.ª vuelta. */
const SIN_RECORTE = "max-sm:[&_span.truncate]:overflow-visible max-sm:[&_span.truncate]:whitespace-normal max-sm:[&_span.truncate]:[text-overflow:clip] max-sm:[&_span.truncate]:tracking-[0.08em]";

function VistaJugador({ p, js, id, setId, todos, rs, lunes, ir }: { p: PartidoCondicional; js: JugadorCondicional[]; id: string; setId: (id: string) => void; todos: FilaIndice[]; rs: JugadorResumen[]; lunes: FilaLunes[]; ir?: () => void }) {
  /* 16/12/2026 (rediseño, 2.ª vuelta, fútbol: «“HSR · …”, “METRO…” cortados a 390 px»): rótulos cortos en el móvil. */
  const estrecho = useEstrecho(640);
  const j = js.find((x) => x.playerId === id) ?? js[0];
  if (!j) return null;
  /* 16/12/2026: su resumen (el del índice) y su fila de la Plantilla del lunes. */
  const r = rs.find((x) => x.id === j.playerId);
  const fl = lunes.find((x) => x.j.id === j.playerId);
  const unSolo = todos.length <= 1;
  const M = j.momentos!;
  const pTot = puestoEn(p.jugadores, j.playerId, (x) => x.momentos!.total.mMin);
  const pHsr = puestoEn(p.jugadores, j.playerId, (x) => x.momentos!.total.hsrMin);
  const pHmld = puestoEn(p.jugadores, j.playerId, (x) => x.momentos!.total.hmldMin ?? 0);
  const pVmax = puestoEn(p.jugadores, j.playerId, (x) => x.momentos!.total.vmax);
  /* Rankings y referencias sólo con 45′ o más (auditoría): por debajo, una foto corta. */
  const comparable = deCampo(j) && M.total.min >= 45;
  const dif = pct(M.sinBalon.mMin, M.conBalon.mMin);
  const difEq = pct(mediaEquipo(p.jugadores, "sinBalon").mMin, mediaEquipo(p.jugadores, "conBalon").mMin);
  const enJugada = porMinutoSeguro(M.yoConBalon, "mMin", MIN_MUESTRA_JUGADA);
  /* 16/12/2026 (jueces): su puesto con toda la temporada (apariciones de 45′ o más en los otros partidos), no 3 de este partido. */
  const mlHsr = comparable && r ? refPuesto(todos, p.partido, r.puesto, (x) => x.hsrMin) : null;
  const mlM = comparable && r ? refPuesto(todos, p.partido, r.puesto, (x) => x.mMin) : null;
  const mlHmld = comparable && r ? refPuesto(todos, p.partido, r.puesto, (x) => x.hmldMin) : null;
  const donde = j.picos?.donde;
  const queHacia = donde ? (donde.sin >= 50 ? "con el balón del rival" : donde.con >= 50 ? "con el balón nuestro" : "con el juego detenido buena parte") : "";
  const linea = LINEA_ES[j.puesto ?? ""];
  const deCampoFiable = j.fiable && j.puesto !== "Goalkeeper";
  const d = deCampoFiable ? fl?.d : undefined;
  /* El percentil de su carga alta entre los de su puesto (la temporada, 45′ o más). */
  const rpH = r && M.total.min >= 30 ? refPuesto(todos, p.partido, r.puesto, (x) => x.hmldMin) : null;
  const pcH = rpH && r ? percentilDe(rpH.valores, r.hmldMin) : null;
  const color = d ? COLOR_ESTADO[d.estado] : "rgb(var(--rmcf-ink-rgb) / .3)";
  const icono = "inline-flex min-h-[36px] min-w-[36px] items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-2 text-sm text-white/75 transition hover:bg-white/[0.07] hover:text-white";
  const muestra = deCampoFiable
    ? M.total.min < 45
      ? `Jugó ${fmt(M.total.min)}′ (menos de 45′): todo es tendencia, no se compara con su línea ni entra en los puestos.`
      : `Muestra: ${fmt(M.total.min)}′ · «1.º de ${pTot.de}» = entre los ${pTot.de} de campo con GPS fiable y 45′ o más en este partido${mlM && linea ? ` · su puesto: ${mlM.n} apariciones de 45′ o más de los ${linea} en los otros partidos con GPS${mlM.tendencia ? " (tendencia)" : ""}` : ""}${unSolo ? " · un solo partido: una foto, no su perfil" : ""}.`
    : null;
  const falta = d?.estado === "compensa" ? fl?.falta : null;
  return (
    <div className="space-y-5">
      {/* 16/12/2026 (rediseño visual): una tira de caras deslizable y fija bajo las pestañas. */}
      <TiraJugadores js={js} actual={j.playerId} setId={setId} lunes={lunes} />
      {/*
      | LA CABECERA DEL JUGADOR (16/12/2026, rediseño visual, los tres jueces: «semáforo
      | grande + 3 indicadores como medidores + Abrir microciclo; la regla y la explicación,
      | al ⓘ»).
      */}
      <section className="rounded-2xl border border-[#C8A96B]/35 bg-[#C8A96B]/[0.06] p-3 sm:p-4" aria-label="Lo que pide su semana">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-[3px] font-mono text-lg font-bold tabular-nums text-white" style={{ borderColor: color }} aria-hidden>
            {j.dorsal ?? j.nombre.slice(0, 1)}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-0.5">
              <h2 className="truncate text-xl font-semibold text-white">{j.nombre}</h2>
              {deCampoFiable && r ? (
                <InfoTip etiqueta="Lo que pide su semana">
                  {textoSemana({ p, j, r, fl, todos })}
                  {muestra ? <span className="mt-1 block text-white/60">{muestra}</span> : null}
                </InfoTip>
              ) : null}
            </div>
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-white/50">
              {PUESTO_ES[j.puesto ?? ""] ?? ""} · {fmt(M.total.min)}′{deCampoFiable && M.total.min < 45 ? " · tendencia" : ""}
            </p>
          </div>
          {d && fl ? (
            <Pastilla color={COLOR_ESTADO[d.estado]} fuerte titulo={`${TEXTO_ESTADO[d.estado]} · MD+1 ${d.md1.toLowerCase()} · MD+2 ${d.md2.toLowerCase()}`}>
              {TEXTO_ESTADO[d.estado]} · {decisionCorta(fl)}
            </Pastilla>
          ) : null}
          <div className="flex w-full flex-wrap items-center gap-1.5 sm:ml-auto sm:w-auto">
            {/* 27/12/2026 (marketing): con el jugador y el día MD+1 en la dirección. */}
            <Link href={`/microcycles?jugador=${encodeURIComponent(j.nombre)}&dia=MD%2B1`} className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#C8A96B] bg-[#C8A96B]/15 px-3 text-xs font-semibold text-white hover:bg-[#C8A96B]/25">
              <ClipboardList size={14} className="text-[#C8A96B]" aria-hidden /> Microciclo
            </Link>
            {deCampo(j) && (
              <>
                {/* 05/12/2026 (expertos): sus pérdidas y sus rupturas con su vídeo, con él ya elegido; 16/12/2026, como iconos. */}
                <EnlaceVista partido={p.partido} params={{ vista: "secuencias", fase: "TD", orden: "exigente", quien: j.playerId }} className={icono} title={`Sus pérdidas en vídeo: las jugadas tras perder en las que está ${j.nombre}`}>
                  {/* 27/12/2026 (fútbol y marketing: «dos iconos sin texto»): con su nombre. */}
                  <Film size={15} aria-hidden /> <span className="text-xs">Pérdidas</span>
                </EnlaceVista>
                <EnlaceVista partido={p.partido} params={{ vista: "acciones", jugador: j.playerId, tipo: "rupturas" }} className={icono} title={`Sus rupturas en vídeo: las de ${j.nombre} en el campo`}>
                  <Rocket size={15} aria-hidden /> <span className="text-xs">Rupturas</span>
                </EnlaceVista>
              </>
            )}
            {js.length > 1 && (
              <>
                <button type="button" onClick={() => setId(js[(js.indexOf(j) - 1 + js.length) % js.length].playerId)} className={icono} aria-label="Jugador anterior" title="Jugador anterior">
                  ‹
                </button>
                <button type="button" onClick={() => setId(js[(js.indexOf(j) + 1) % js.length].playerId)} className={icono} aria-label="Jugador siguiente" title="Jugador siguiente">
                  ›
                </button>
              </>
            )}
          </div>
        </div>
        <div className="mt-2">
          <EnlacesJugador jugador={{ nombre: j.nombre }} destinos={["ficha", "seguimiento", "videos", "comparativa"]} />
        </div>
        {/* 16/12/2026 (3.ª vuelta, fútbol: «a 390 px salen “METRO…” y “HMLD …”»): rótulos de una palabra por debajo de sm y sin recortar (el resto, en el ⓘ). */}
        {d && d.estado !== "compensa" && d.pctHsr != null && d.pctM != null ? (
          <div className={`mt-3 grid grid-cols-3 gap-2 ${SIN_RECORTE}`}>
            <Heroe etiqueta={estrecho ? "HSR total" : "HSR total · su media"} valor={Math.round(d.pctHsr)} unidad="%" delta={<div className="w-full"><BarraBanda pct={d.pctHsr} color={colorPct(d.pctHsr) ?? ORO_CP} titulo={`HSR ${Math.round(d.pctHsr)} % de su media; la franja, 80-120 %`} /></div>} pie={r ? `${fmt(r.hsr)} m en el partido` : undefined} info={`HSR total del partido (metros, no por minuto) en % de su media, ${textoRefJugador(d.ref)}: la cifra del semáforo del lunes. «Su temporada», más abajo, lo da por minuto, que es otra cuenta. La franja, su nivel (80-120 %); la raya, el 100 %.`} />
            <Heroe etiqueta={estrecho ? "Metros total" : "Metros total · su media"} valor={Math.round(d.pctM)} unidad="%" delta={<div className="w-full"><BarraBanda pct={d.pctM} color={colorPct(d.pctM) ?? ORO_CP} titulo={`Metros ${Math.round(d.pctM)} % de su media; la franja, 80-120 %`} /></div>} pie={r ? `${fmt(r.m)} m en el partido` : undefined} info={`Metros totales del partido (no por minuto) en % de su media, ${textoRefJugador(d.ref)}: la cifra del semáforo del lunes. «Su temporada» los da por minuto, que es otra cuenta. La franja, su nivel (80-120 %); la raya, el 100 %.`} />
            {pcH != null && rpH ? (
              <Heroe etiqueta={estrecho ? "Carga alta" : `Carga alta · ${linea ?? "su puesto"}`} valor={`P${pcH}`} delta={<div className="w-full"><BarraPercentil pc={pcH} /></div>} pie={r ? `percentil entre ${rpH.n} de ${linea ?? "su puesto"} · ${fmt(r.hmldMin, 1)} m/min (mediana ${fmt(rpH.mediana, 1)})` : undefined} info={`Su carga alta por minuto (${fmt(r?.hmldMin, 1)} m/min), percentil ${pcH} de los ${linea ?? "de su puesto"}: mediana ${fmt(rpH.mediana, 1)}, ${textoRefPuesto(rpH, linea ?? "de su puesto")}. La raya, la mediana (P50).`} />
            ) : null}
          </div>
        ) : falta ? (
          <div className={`mt-3 grid grid-cols-3 gap-2 ${SIN_RECORTE}`}>
            <Heroe etiqueta={estrecho ? "HSR" : "Le falta · HSR"} valor={fmt(falta.hsr)} unidad="m" info={`Lo que le falta frente a la ${baseFalta(falta, j.puesto ?? null)}${falta.orientativa ? " · entrada corta: cifra orientativa" : ""}.`} />
            <Heroe etiqueta={estrecho ? "Sprints" : "Le falta · sprints"} valor={fmt(falta.sprints)} />
            <Heroe etiqueta={estrecho ? "Acc+Dec" : "Le falta · acel.+fren."} valor={fmt(falta.accDec)} info="Aceleraciones y frenadas fuertes que le faltan, con la misma base que el HSR." />
          </div>
        ) : null}
        {deCampoFiable && r ? <QueEntrenamosJugador p={p} r={r} todos={todos} /> : null}
      </section>
      {!j.fiable && <Notice tone="warn" title={`El GPS de ${j.nombre} no es fiable en este partido`}>{coma(j.motivo)}. Sus números se enseñan sólo para ver qué falló; no se comparan con nadie.</Notice>}
      {j.puesto === "Goalkeeper" && <Notice title="Portero">Va aparte: no entra en las medias ni en los rankings de los jugadores de campo.</Notice>}
      {/* 16/12/2026 (los tres jueces): su temporada partido a partido y su peor escenario frente a su máximo. */}
      {r ? <SuTemporada j={r} todos={todos} partido={p.partido} /> : null}
      {/* 27/12/2026 (fútbol: «rupturas, presiones y repliegues son lo que se habla con el jugador»): abierto y justo debajo de su temporada. */}
      {j.fiable && j.puesto !== "Goalkeeper" && <SusAccionesPlegadas p={p} playerId={j.playerId} ir={ir} />}
      {r ? <SuPeorEscenario j={r} jc={j} todos={todos} partido={p.partido} /> : null}
      {/* 04/12/2026 (expertos): primero lo visual (la rosa y su partido minuto a minuto); 16/12/2026, la frase al ⓘ y las dos a la misma altura. */}
      <div className="grid items-stretch gap-5 xl:grid-cols-[1.1fr_1fr]">
        {/* 16/12/2026 (3.ª vuelta, análisis y marketing: «el radar flota en un hueco blanco»): la rosa centrada en vertical, con su lectura de una línea debajo. */}
        <Bloque
          className="flex h-full flex-col [&>div:last-child]:flex [&>div:last-child]:flex-1 [&>div:last-child]:flex-col [&>div:last-child]:justify-center"
          titulo="La rosa de su esfuerzo"
          frase={`Sin balón corre ${dif > 0 ? "+" : ""}${dif} % (el equipo, ${difEq > 0 ? "+" : ""}${difEq} %)`}
          info={
            <>
              Sus m/min en cada momento del juego; la línea discontinua, la media del equipo. En la jugada (unos 2 s alrededor de cada acción suya con balón, según Opta): {j.accionesConBalon} acciones{enJugada != null ? `, ${fmt(enJugada)} m/min` : " (muestra corta para un «por minuto»)"}.{M.total.min < 30 ? " Con tan pocos minutos, cada pétalo es una tendencia." : ""} Cada pétalo es su propio GPS: «=», igual que el equipo en metros (al pasar el ratón, su HMLD); «*», de {MIN_MUESTRA}′ a {MIN_TENDENCIA}′ en esa fase, tendencia; con menos, no sale. El pétalo más grande va destacado. La raya de puntos dorada, la mediana de los compañeros de su línea con 45′ o más hoy (con 2 o más), con su n.
            </>
          }
        >
          <Rosa p={p} j={j} />
        </Bloque>
        <Bloque className="h-full" titulo="Dónde estuvo" frase={lecturaHuella(j.huella?.conBalon ?? [], j.huella?.sinBalon ?? [], p.relojes.gpsOpta[0]?.largo, p.relojes.gpsOpta[0]?.ancho, j.nombre)?.frase} info={<>Su huella con balón y sin balón (atacamos hacia la derecha). {lecturaHuella(j.huella?.conBalon ?? [], j.huella?.sinBalon ?? [], p.relojes.gpsOpta[0]?.largo, p.relojes.gpsOpta[0]?.ancho, j.nombre)?.carril}</>}>
          {/* 16/12/2026 (rediseño, 2.ª vuelta, marketing: «el mapa de calor deja un hueco blanco bajo la rosa»): en dos columnas, los dos campos uno encima del otro para llegar a la altura de la rosa, y la leyenda de color. */}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1 xl:justify-items-center">
            <Huella titulo="Con balón" color={AZUL} celdas={j.huella?.conBalon ?? []} pequena />
            <Huella titulo="Sin balón" color={NARANJA} celdas={j.huella?.sinBalon ?? []} pequena />
          </div>
          <LeyendaHuella />
        </Bloque>
      </div>
      {/*
      | 16/12/2026 (rediseño, 2.ª vuelta, marketing: «la frase con la cifra grande y las
      | barras por minuto aparte de las seis tarjetas de tramos»): dos bloques. La fila de
      | cuatro cifras que iba debajo (minutos, ritmo, HSR y HMLD por minuto: repetía la
      | cabecera y su temporada, los tres jueces), dentro de «Más cifras».
      */}
      {r ? (
        <Bloque titulo="Su partido, cuarto a cuarto" info={`Sus cuartos de hora frente a su primer tramo: la cifra grande, los metros por minuto de su último tramo frente al primero (se cae con −${CAIDA} % o más); «se cae en … partidos», en cuántos de sus partidos con ${MIN_TRAMO_CAIDA}′ o más en el primer y el último cuarto le pasó. Cada tarjeta: barra dorada, metros por minuto; azul, HSR por minuto; el %, de metros frente a su primer tramo, resaltado si baja un ${CAIDA} % o más; «—», menos de 5′ en el tramo.`}>
          <SusTramos j={r} todos={todos} />
        </Bloque>
      ) : null}
      {/*
      | 16/12/2026 (3.ª vuelta, análisis y marketing: «la página a unas 2 pantallas con lo
      | esencial; el minuto a minuto, denso y sin leyenda»): «Su partido minuto a minuto» y
      | «Sus 10 segundos», plegados en una línea; dentro, con su leyenda de colores.
      */}
      <details className="group [&_summary::-webkit-details-marker]:hidden">
        <summary className="flex min-h-[40px] cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-1.5 text-sm text-white/80 hover:border-[#C8A96B]/60">
          <span className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">Minuto a minuto</span>
          <span className="text-xs text-white/70">su partido{j.curvas ? " y sus 10 segundos tras perder y tras robar" : ""}</span>
          <span className="ml-auto text-xs text-white/60 group-open:hidden">Ver ▾</span>
          <span className="ml-auto hidden text-xs text-white/60 group-open:inline">Ocultar ▴</span>
        </summary>
        <div className="mt-2 space-y-5">
          <Bloque titulo="Su partido minuto a minuto" info="Los metros de cada minuto: azul con balón, naranja sin balón, gris parado; el punto dorado, metros de HSR (más grande, más HSR). Sale del minuto a minuto del GPS de 10 Hz.">
            <p className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-white/65" aria-label="Leyenda">
              <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: AZUL }} /> con balón</span>
              <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: NARANJA }} /> sin balón</span>
              <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-sm bg-white/20" /> parado</span>
              <span className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: ORO }} /> HSR</span>
            </p>
            <div className="relative">
              <PistaMas />
              <div className="-mx-1 overflow-x-auto px-1">
                <div className="min-w-[720px]">
                  <PulsoJugador p={p} j={j} />
                </div>
              </div>
            </div>
          </Bloque>
          {j.curvas && (
            <CurvaJugador
              p={p}
              j={j}
              accion={
                <Link href={enlaceConPartido("/laboratorio/perdidas", { fecha: String(p.fecha).slice(0, 10), rival: p.rival })} className={ENLACE} title={`Las pérdidas del partido en vídeo; filtra por ${j.nombre}`}>
                  <Film size={13} className="text-[#C8A96B]" aria-hidden /> Vídeo
                </Link>
              }
            />
          )}
        </div>
      </details>
      {/* «Más cifras» y «Sus acciones», plegados (16/12/2026, rediseño, 2.ª vuelta, los tres jueces). */}
      <details className="group [&_summary::-webkit-details-marker]:hidden">
        <summary className="inline-flex min-h-[36px] cursor-pointer list-none items-center rounded-lg border border-white/10 px-3 text-sm text-white/80 hover:border-[#C8A96B]/60 hover:text-white">
          <span className="group-open:hidden">Más cifras ▾</span>
          <span className="hidden group-open:inline">Menos cifras ▴</span>
        </summary>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
          <Heroe etiqueta="Minutos" valor={`${fmt(M.total.min)}′`} pie={`${fmt(M.enJuego.min)}′ con el balón en juego`} />
          <Heroe etiqueta="Ritmo · m/min" valor={fmt(M.total.mMin, 1)} pie={comparable ? `${pTot.puesto}.º de ${pTot.de} del equipo` : undefined} info={frenteLinea(M.total.mMin, mlM, linea)} />
          <Heroe etiqueta="HSR · m/min" valor={fmt(M.total.hsrMin, 1)} pie={comparable ? `${pHsr.puesto}.º de ${pHsr.de} del equipo` : undefined} info={`Carrera rápida, a más de 21 km/h. ${frenteLinea(M.total.hsrMin, mlHsr, linea) ?? ""}`} />
          <Heroe etiqueta="HMLD · m/min" valor={fmt(M.total.hmldMin, 1)} pie={comparable ? `${pHmld.puesto}.º de ${pHmld.de} del equipo` : undefined} info={`Carga alta: correr, acelerar y frenar fuerte. ${frenteLinea(M.total.hmldMin ?? 0, mlHmld, linea) ?? ""}`} />
          <Heroe etiqueta="Metros" valor={fmt(M.total.m)} />
          <Heroe etiqueta="HSR · m" valor={fmt(M.total.hsr)} pie={`${M.total.esfAI} esfuerzos`} info="Metros a más de 21 km/h y cuántos esfuerzos (1 s o más por encima)." />
          <Heroe etiqueta="HMLD · m" valor={fmt(M.total.hmld)} pie={`explosiva ${fmt(M.total.expl)} m`} info="Potencia metabólica > 25,5 W/kg; la explosiva, el HMLD por debajo de 21 km/h." />
          <Heroe etiqueta="Sprints" valor={fmt(M.total.sprints)} pie={`${fmt(M.total.sprintM)} m`} info="SPR: esfuerzos a más de 24 km/h de 0,5 s o más (como el panel de los preparadores); los metros, los de esos esfuerzos." />
          <Heroe etiqueta="Vel. máx · km/h" valor={fmt(M.total.vmax, 1)} pie={comparable ? `${pVmax.puesto}.º de ${pVmax.de} del equipo` : undefined} />
          <Heroe
            etiqueta="Su minuto más exigente"
            valor={fmt(j.picos?.m1)}
            unidad="m/min"
            pie={j.picos?.m1 && M.total.mMin ? `${fmt(j.picos.m1 / M.total.mMin, 1)}× su media` : undefined}
            info={`Un solo minuto${j.picos?.m1 && M.total.mMin ? `, ${fmt(j.picos.m1 / M.total.mMin, 1)} veces su media (${fmt(M.total.mMin, 1)})` : ""}${donde ? ` · desde el ${donde.minuto + 1}′, ${queHacia}` : ""}${j.picos?.m5 != null ? ` · 5 minutos: ${fmt(j.picos.m5)} m/min` : ""}.`}
          />
        </div>
      </details>
      <Bloque titulo="A qué velocidad, en cada momento" info={`Reparto de sus metros por velocidad (km/h), con los minutos de cada fila. Con menos de ${MIN_MUESTRA}′ en un momento no se calcula; hasta ${MIN_TENDENCIA}′, tendencia.`}>
        <Bandas p={p} j={j} />
      </Bloque>
    </div>
  );
}

/*
| SUS ACCIONES, PLEGADAS (16/12/2026, rediseño, 2.ª vuelta, los tres jueces: «“Sus
| acciones” plegado por defecto, con cifra y una línea»). El resumen (rupturas,
| presión tras pérdida y repliegues) en la línea del plegable; dentro, las seis
| tarjetas de Acciones con su base recortada a una línea (entera, en Acciones).
*/
function SusAccionesPlegadas({ p, playerId, ir }: { p: PartidoCondicional; playerId: string; ir?: () => void }) {
  const ji = p.jugadores.findIndex((x) => x.playerId === playerId);
  if (!p.acciones || ji < 0) return null;
  const suyas = p.acciones.lista.filter((x) => x[1] === ji);
  const tp = p.acciones.presionTrasPerdida.jugadores[String(ji)];
  const resumen = [
    { t: "rupturas", n: suyas.filter((x) => x[0] === "R").length },
    { t: "presiones tras pérdida", n: tp?.presiona ?? null },
    { t: "repliegues", n: suyas.filter((x) => x[0] === "P").length },
  ].filter((x) => x.n != null);
  return (
    <details open className="group [&_summary::-webkit-details-marker]:hidden">
      <summary className="flex min-h-[40px] cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-1.5 text-sm text-white/80 hover:border-[#C8A96B]/60">
        <span className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">Sus acciones</span>
        {resumen.map((x) => (
          <span key={x.t} className="whitespace-nowrap text-xs text-white/70">
            <b className="font-mono text-sm tabular-nums text-white">{x.n}</b> {x.t}
          </span>
        ))}
        <span className="ml-auto text-xs text-white/60 group-open:hidden">Ver ▾</span>
        <span className="ml-auto hidden text-xs text-white/60 group-open:inline">Ocultar ▴</span>
      </summary>
      <div className="mt-2 [&_a>span:last-child]:line-clamp-1">
        <SusAcciones p={p} playerId={playerId} ir={ir} />
      </div>
    </details>
  );
}

/* La leyenda de color de la huella (16/12/2026, rediseño, 2.ª vuelta, marketing: «añadir la leyenda de color»). */
function LeyendaHuella() {
  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-white/60" aria-label="Leyenda de color">
      <span>menos tiempo</span>
      <span aria-hidden className="h-2 w-16 rounded-full" style={{ background: `linear-gradient(to right, color-mix(in srgb, ${AZUL} 8%, transparent), ${AZUL})` }} />
      <span aria-hidden className="h-2 w-16 rounded-full" style={{ background: `linear-gradient(to right, color-mix(in srgb, ${NARANJA} 8%, transparent), ${NARANJA})` }} />
      <span>más tiempo en esa zona</span>
    </p>
  );
}

function Rosa({ p, j }: { p: PartidoCondicional; j: JugadorCondicional }) {
  const estrecho = useEstrecho(640);
  const ks = MOMENTOS_JUEGO;
  const W = 440;
  const R = 150;
  const c = W / 2;
  const vals = ks.map((k) => porMinutoSeguro(j.momentos![k], "mMin"));
  const eqM = ks.map((k) => mediaEquipo(p.jugadores, k));
  const eq = eqM.map((x) => x.mMin);
  const max = Math.max(...vals.map((v) => v ?? 0), ...eq, 1);
  /*
  | 11/12/2026 (jueces: «Tras perder 167 y Tras robar 152 coinciden al metro con el
  | equipo: ¿se rellena con el del equipo?»). No: cada pétalo es su propio GPS
  | (comprobado en J15: Aguado 1.041 m en 6,2′ = 167,1; el equipo, 167,1). Cuando
  | coincide, se dice y se enseña su HMLD, que sí se separa. De 5′ a 8′, tendencia.
  */
  const igual = (i: number) => vals[i] != null && Math.abs(vals[i]! - eq[i]) < 1;
  /* 16/12/2026 (rediseño, fútbol: «“Tras perder 174” se destaca dentro del gráfico como dato principal»): el pétalo más grande, en grande. */
  const iMax = vals.reduce<number>((m, v, i) => (v != null && (m < 0 || v > (vals[m] ?? -1)) ? i : m), -1);
  const extra = (i: number) => {
    const k = ks[i];
    const t = j.momentos![k].min < MIN_TENDENCIA ? " · tendencia" : "";
    return igual(i) ? ` · igual que el equipo en metros; su HMLD ${fmt(j.momentos![k].hmldMin, 1)}, el equipo ${fmt(eqM[i].hmldMin, 1)}${t}` : t;
  };
  const ang = (i: number) => (i / ks.length) * Math.PI * 2 - Math.PI / 2;
  const paso = (Math.PI * 2) / ks.length;
  /*
  | 27/12/2026 (análisis, pedido en la ronda anterior): una segunda referencia, la mediana
  | de los compañeros de su línea con 45′ o más hoy (GPS fiable), con su n. Con menos de 2,
  | no sale.
  | Fútbol: «en el ordenador los rótulos pisan los pétalos»: la lista de debajo (color,
  | cifra, equipo y línea) también en el ordenador, al lado de la rosa.
  */
  const companeros = p.jugadores.filter((x) => x.playerId !== j.playerId && deCampo(x) && x.puesto === j.puesto && x.momentos!.total.min >= 45);
  const lineaM = companeros.length >= 2 ? ks.map((k) => mediana(companeros.map((x) => porMinutoSeguro(x.momentos![k], "mMin")).filter((v): v is number => v != null))) : null;
  const max2 = Math.max(max, ...(lineaM ?? []).map((v) => v ?? 0));
  const escala = (v: number) => Math.sqrt(v / max2) * R;
  const mediaE = eq.map((v, i) => `${i ? "L" : "M"}${c + escala(v) * Math.cos(ang(i))},${c + escala(v) * Math.sin(ang(i))}`).join(" ") + " Z";
  const mediaL = lineaM && lineaM.every((v) => v != null) ? lineaM.map((v, i) => `${i ? "L" : "M"}${c + escala(v!) * Math.cos(ang(i))},${c + escala(v!) * Math.sin(ang(i))}`).join(" ") + " Z" : null;
  const petalo2 = (i: number, v: number) => {
    const r = escala(v);
    const a0 = ang(i) - paso / 2 + 0.04;
    const a1 = ang(i) + paso / 2 - 0.04;
    return `M${c},${c} L${c + r * Math.cos(a0)},${c + r * Math.sin(a0)} A${r},${r} 0 0 1 ${c + r * Math.cos(a1)},${c + r * Math.sin(a1)} Z`;
  };
  const nombreLinea = LINEA_ES[j.puesto ?? ""] ?? "su línea";
  return (
    <div className="grid w-full items-center gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <svg viewBox={`-10 -10 ${W + 20} ${W + 20}`} className={`mx-auto w-full ${estrecho ? "max-w-[300px]" : "max-w-[360px]"}`} role="img" aria-label="Rosa de esfuerzo por momentos">
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <circle key={f} cx={c} cy={c} r={Math.sqrt(f) * R} fill="none" stroke={tinta(0.1)} />
        ))}
        {ks.map((k, i) =>
          vals[i] == null ? null : (
            <path key={k} d={petalo2(i, vals[i]!)} fill={COLOR[k]} fillOpacity={0.78} stroke={COLOR[k]}>
              <title>{`${CORTOS[k]}: ${fmt(vals[i])} m/min (equipo ${fmt(eq[i])}${lineaM?.[i] != null ? `; ${nombreLinea}, ${fmt(lineaM[i])}` : ""})${extra(i)}`}</title>
            </path>
          ),
        )}
        <path d={mediaE} fill="none" stroke={tinta(0.8)} strokeWidth={1.5} strokeDasharray="4 3" />
        {mediaL ? <path d={mediaL} fill="none" stroke={ORO} strokeWidth={2} strokeDasharray="1.5 4" strokeLinecap="round" /> : null}
      </svg>
      <div className="min-w-0">
        <ul className="grid grid-cols-1 gap-1 text-[13px] text-white/75">
          {/* 14/12/2026 (fútbol): con menos de 5′ en la fase, ni pétalo ni fila (la nota ya dice «con menos, no sale»). */}
          {ks.map((k, i) =>
            vals[i] == null ? null : (
              <li key={k} className="flex items-center gap-2">
                <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: COLOR[k] }} />
                <span className="min-w-0">{CORTOS[k]}</span>
                <span className="ml-auto text-right tabular-nums">
                  <b className={i === iMax ? "font-mono text-lg text-white" : "text-white"}>
                    {fmt(vals[i])}
                    {igual(i) ? " =" : ""}
                    {j.momentos![k].min < MIN_TENDENCIA ? "*" : ""}
                  </b>{" "}
                  <span className="text-white/55">
                    · eq. {fmt(eq[i])}
                    {lineaM?.[i] != null ? ` · lín. ${fmt(lineaM[i])}` : ""}
                  </span>
                  {extra(i) ? <span className="block text-right text-[11px] text-white/50">{extra(i).replace(/^ · /, "")}</span> : null}
                </span>
              </li>
            ),
          )}
        </ul>
        <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-white/60">
          <span>m/min</span>
          <span className="whitespace-nowrap">- - - el equipo</span>
          {mediaL ? (
            <span className="whitespace-nowrap">
              <span style={{ color: ORO }}>· · ·</span> mediana de los {nombreLinea} con 45′+ (n {companeros.length})
            </span>
          ) : null}
        </p>
      </div>
    </div>
  );
}

function PulsoJugador({ p, j }: { p: PartidoCondicional; j: JugadorCondicional }) {
  const datos = j.porMinuto ?? [];
  const eje = ejeMinutos(p.equipo.linea);
  const W = 1000;
  const H = 190;
  const max = Math.max(200, ...datos.map((d) => d[2]));
  const x = (parte: number, mi: number) => 30 + (eje.pos(parte, mi) / eje.total) * (W - 40);
  const bw = (W - 40) / eje.total - 1.5;
  const y = (v: number) => (v / max) * (H - 34);
  const xd = 30 + (eje.inicio2 / eje.total) * (W - 40);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Metros por minuto del jugador">
      <line x1={xd} x2={xd} y1={6} y2={H - 18} stroke={tinta(0.3)} strokeDasharray="3 4" />
      {datos.map(([parte, mi, m, hsr, con, sin]) => {
        const resto = Math.max(0, m - con - sin);
        return (
          <g key={`${parte}-${mi}`}>
            <title>{`${mi + 1}′: ${m} m (${con} con balón, ${sin} sin balón, ${resto} parado) · ${hsr} m de HSR`}</title>
            <rect x={x(parte, mi)} y={H - 20 - y(sin)} width={bw} height={y(sin)} fill={NARANJA} opacity={0.85} />
            <rect x={x(parte, mi)} y={H - 20 - y(sin) - y(con)} width={bw} height={y(con)} fill={AZUL} opacity={0.85} />
            <rect x={x(parte, mi)} y={H - 20 - y(m)} width={bw} height={y(resto)} fill={tinta(0.2)} />
            {hsr > 10 && <circle cx={x(parte, mi) + bw / 2} cy={H - 26 - y(m)} r={1.5 + hsr / 15} fill={ORO} />}
          </g>
        );
      })}
      {[0, 15, 30].map((m) => (
        <text key={m} x={x(1, m)} y={H - 4} fontSize={10} fill={tinta(0.45)}>{`${m}′`}</text>
      ))}
      {[45, 60, 75, 90].map((m) => (
        <text key={m} x={x(2, m)} y={H - 4} fontSize={10} fill={tinta(0.45)}>{`${m}′`}</text>
      ))}
    </svg>
  );
}

function CurvaJugador({ p, j, accion }: { p: PartidoCondicional; j: JugadorCondicional; accion?: ReactNode }) {
  const js = p.jugadores.filter((x) => deCampo(x) && x.curvas && x.curvas.perdida.n >= 5);
  const media = (tipo: "perdida" | "robo") =>
    Array.from({ length: p.reglas.transicion + 1 }, (_, s) => {
      let suma = 0;
      let peso = 0;
      for (const x of js) {
        const v = x.curvas![tipo].v[s];
        if (v == null) continue;
        suma += v * x.curvas![tipo].n;
        peso += x.curvas![tipo].n;
      }
      return peso ? suma / peso : null;
    });
  const mp = media("perdida");
  const mr = media("robo");
  const W = 1000;
  const H = 240;
  const todas = [...j.curvas!.perdida.v, ...j.curvas!.robo.v, ...mp, ...mr].filter((v): v is number => v != null);
  const maxV = Math.max(14, ...todas);
  const minV = Math.min(4, ...todas);
  const mitad = W / 2;
  const x = (lado: 0 | 1, s: number) => (lado === 0 ? 50 : mitad + 40) + (s / p.reglas.transicion) * (mitad - 80);
  const y = (v: number) => H - 26 - ((v - minV) / (maxV - minV)) * (H - 56);
  const linea = (vals: (number | null)[], lado: 0 | 1) => vals.map((v, s) => (v == null ? "" : `${s === 0 || vals[s - 1] == null ? "M" : "L"}${x(lado, s)},${y(v)}`)).join(" ");
  const medio = (vals: (number | null)[]) => {
    const v = vals.slice(0, 4).filter((x): x is number => x != null);
    return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
  };
  const yoP = medio(j.curvas!.perdida.v);
  const eqP = medio(mp);
  const yoR = medio(j.curvas!.robo.v);
  const eqR = medio(mr);
  const corta = j.curvas!.perdida.n < 15;
  return (
    <Bloque
      titulo="Sus 10 segundos tras perder y tras robar"
      accion={accion}
      frase={`Tras perder, ${fmt(yoP, 1)} km/h en 3 s (el equipo, ${fmt(eqP, 1)})${corta ? " · tendencia" : ""}`}
      info={
        <>
          Su velocidad segundo a segundo (línea de color) contra la del equipo (discontinua). En los 3 primeros segundos, tras perder va a {fmt(yoP, 1)} km/h (el equipo, {fmt(eqP, 1)}) y tras robar a {fmt(yoR, 1)} km/h (el equipo, {fmt(eqR, 1)}).
          {corta ? ` Con ${j.curvas!.perdida.n} pérdidas con él en el campo, es una tendencia.` : ""}
        </>
      }
    >
      <div className="-mx-1 overflow-x-auto px-1">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[720px]" role="img" aria-label="Sus 10 segundos tras perder y tras robar">
          {[6, 9, 12, 15].filter((v) => v > minV && v < maxV).map((v) => (
            <g key={v}>
              <line x1={44} x2={W - 10} y1={y(v)} y2={y(v)} stroke={tinta(0.07)} />
              <text x={8} y={y(v) + 3} fontSize={10} fill={tinta(0.45)}>{`${v} km/h`}</text>
            </g>
          ))}
          {([["perdida", 0, ROJO, "Tras perder"], ["robo", 1, VERDE, "Tras robar"]] as const).map(([tipo, lado, color, titulo]) => (
            <g key={tipo}>
              <text x={x(lado, 0)} y={16} fontSize={13} fontWeight={600} fill={color}>{`${titulo} · ${j.curvas![tipo].n} veces con él en el campo`}</text>
              <path d={linea(tipo === "perdida" ? mp : mr, lado)} fill="none" stroke={tinta(0.5)} strokeWidth={2} strokeDasharray="5 4" />
              <path d={linea(j.curvas![tipo].v, lado)} fill="none" stroke={color} strokeWidth={4} />
              {[0, 5, 10].map((s) => (
                <text key={s} x={x(lado, s)} y={H - 8} fontSize={10} textAnchor="middle" fill={tinta(0.45)}>{`${s} s`}</text>
              ))}
            </g>
          ))}
        </svg>
      </div>
    </Bloque>
  );
}

function Bandas({ p, j }: { p: PartidoCondicional; j: JugadorCondicional }) {
  const ks: ClaveMomento[] = ["total", "ataqueOrg", "defensaOrg", "transOf", "transDef"];
  const nombres = p.reglas.bandas.map((b, i, a) => (i === a.length - 1 ? `>${fmt(b, 1)}` : `${fmt(b, 0)}-${fmt(a[i + 1], 1)}`));
  const colores = ["rgb(var(--rmcf-ink-rgb) / .18)", "rgb(var(--rmcf-ink-rgb) / .35)", AZUL, ORO, ROJO];
  return (
    <div className="space-y-2.5">
      {ks.map((k) => {
        const b = j.momentos![k].bandas;
        const tot = b.reduce((s, v) => s + v, 0) || 1;
        return (
          <div key={k} className="grid grid-cols-[150px_1fr] items-center gap-3 text-sm">
            <span className="truncate text-white/70">
              {k === "total" ? "Todo el partido" : CORTOS[k]}
              <span className="block text-[11px] text-white/40">
                {fmt(j.momentos![k].min, 1)}′{j.momentos![k].min < MIN_MUESTRA ? " · no se calcula" : j.momentos![k].min < MIN_TENDENCIA ? " · tendencia" : ""}
              </span>
            </span>
            <div className="flex h-6 overflow-hidden rounded-md">
              {b.map((v, i) => (
                <div key={i} style={{ width: `${(v / tot) * 100}%`, background: colores[i] }} title={`${nombres[i]} km/h: ${fmt(v)} m (${fmt((v / tot) * 100)} %)`} className="flex items-center justify-center text-[11px] font-semibold text-white">
                  {v / tot > 0.08 ? `${fmt((v / tot) * 100)}%` : ""}
                </div>
              ))}
            </div>
          </div>
        );
      })}
      <div className="flex flex-wrap gap-3 pt-1 text-xs text-white/55">
        {nombres.map((n, i) => (
          <span key={n} className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: colores[i] }} />
            {n} km/h
          </span>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  CÓMO SE CALCULA                                                    */
/* ------------------------------------------------------------------ */

/* Una prueba con su marca: verde si pasa, roja si no. */
/* La línea ámbar (07/12/2026), con el estilo de components/ui/PendienteFuente.tsx: los momentos salen de Opta hasta que llegue Hudl. */
function MomentosDeOpta({ className = "" }: { className?: string }) {
  return (
    <p className={`flex min-w-0 items-start gap-1.5 rounded-lg border border-amber-400/25 bg-amber-400/[0.06] px-2.5 py-1.5 text-[12px] leading-snug text-amber-200/90 ${className}`} role="note" data-export-hide>
      <Info size={13} className="mt-0.5 shrink-0 text-amber-300" aria-hidden />
      <span className="min-w-0">Momentos del juego sacados de Opta.</span>
    </p>
  );
}

/* El saque, o, sin GPS en él (10 Hz de los preparadores), el inicio de la parte de Catapult a ±30 s (16/12/2026). */
const saqueBien = (sq: { enSuMitad: number; de: number; velMediana: number; sinGps?: boolean; ok?: boolean; adelanto?: number }) => (sq.sinGps ? Boolean(sq.ok) : sq.enSuMitad >= sq.de - 1 && sq.velMediana < 8);

function Prueba({ ok, titulo, children, sinDato = false }: { ok: boolean; titulo: string; children: ReactNode; sinDato?: boolean }) {
  return (
    <li className="flex gap-2">
      {/* sinDato (07/12/2026): la prueba no se puede hacer todavía (sin Hudl); ni pasa ni falla. */}
      {sinDato ? <Hourglass size={16} className="mt-0.5 shrink-0 text-amber-300" aria-label="Sin Hudl todavía" /> : ok ? <CheckCircle2 size={16} className="mt-0.5 shrink-0" style={{ color: VERDE }} aria-label="Pasa" /> : <XCircle size={16} className="mt-0.5 shrink-0" style={{ color: ROJO }} aria-label="No pasa" />}
      <span>
        <b className="text-white">{titulo}</b> {children}
      </span>
    </li>
  );
}

/* 16/12/2026 (2.ª vuelta, los tres jueces: «el fallo sale arriba y otra vez abajo como si pasara»): en la lista de «comprobaciones más», sólo las que pasan (o las que aún no se pueden hacer). */
function PruebaOk(props: { ok: boolean; titulo: string; children: ReactNode; sinDato?: boolean }) {
  return props.ok || props.sinDato ? <Prueba {...props} /> : null;
}

/* Una barra con el resultado y la marca del umbral (03/12/2026, jueces: lo primero, visual). */
function Medidor({ valor, umbral, max, unidad, mejorAbajo = false }: { valor: number; umbral: number; max: number; unidad: string; mejorAbajo?: boolean }) {
  const ok = mejorAbajo ? valor <= umbral : valor >= umbral;
  return (
    /* 04/12/2026 (expertos): medidor a lo ancho, con el umbral dibujado y rotulado encima de su raya. */
    /* 16/12/2026 (rediseño, 2.ª vuelta, marketing: «la etiqueta del umbral, gris pequeño pegado a la barra»): rotulada encima de su raya, en tinta y con borde. */
    <span className="mt-2 block">
      <span className="relative mb-1 block h-5" aria-hidden>
        <span className={`absolute top-0 whitespace-nowrap rounded-md border border-white/40 bg-[#0B0F14] px-1.5 font-mono text-[12px] font-bold leading-[18px] text-white ${umbral / max > 0.8 ? "-translate-x-full" : "-translate-x-1/2"}`} style={{ left: `${(umbral / max) * 100}%` }}>
          umbral {fmt(umbral, 0)} {unidad}
        </span>
      </span>
      <span className="relative block h-3 w-full rounded-full bg-white/10" aria-hidden>
        <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min(100, (valor / max) * 100)}%`, background: ok ? VERDE : ROJO }} />
        <span className="absolute -inset-y-1.5 w-[3px] -translate-x-1/2 rounded-full bg-white/90" style={{ left: `${(umbral / max) * 100}%` }} />
      </span>
      <span className="mt-1 flex items-baseline justify-between gap-2 tabular-nums">
        <b className="font-mono text-2xl font-bold text-white">
          {fmt(valor, 1)}
          <span className="ml-0.5 text-xs font-normal text-white/70">{unidad}</span>
        </b>
        <span className="sr-only">umbral {fmt(umbral, 0)} {unidad}</span>
        <span className="text-xs font-medium text-white/80">{mejorAbajo ? "menos es mejor" : "más es mejor"}</span>
      </span>
    </span>
  );
}

/* Los acordeones de una línea de «Cómo se calcula» (16/12/2026, rediseño). */
const ACORDEON = "group rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-1 [&_summary::-webkit-details-marker]:hidden";
const RESUMEN = "flex min-h-[44px] cursor-pointer list-none items-center gap-2 text-sm font-semibold text-white";

/* El número de contenido de un acordeón (16/12/2026, 3.ª vuelta, análisis: «hoy parecen cuatro filas iguales y vacías»). */
function Cuenta({ n, que }: { n: number; que: string }) {
  return (
    <span className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full border border-white/15 bg-white/[0.04] px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-white/80" title={`${n} ${que}`}>
      {n} <span className="font-sans font-normal text-white/60">{que}</span>
    </span>
  );
}
const FLECHA = "text-xs font-normal text-white/45";

/* Una de «Las tres que importan»: icono, título de una línea, ⓘ y su barra con umbral (16/12/2026, rediseño). */
function Importa({ ok, titulo, info, sinDato = false, children }: { ok: boolean; titulo: string; info: ReactNode; sinDato?: boolean; children: ReactNode }) {
  return (
    <li className="grid min-w-0 gap-1 md:grid-cols-[17rem_1fr] md:items-center md:gap-5">
      <div className="flex items-center gap-1.5">
        {sinDato ? <Hourglass size={16} className="shrink-0 text-amber-300" aria-label="Sin Hudl todavía" /> : ok ? <CheckCircle2 size={16} className="shrink-0" style={{ color: VERDE }} aria-label="Pasa" /> : <XCircle size={16} className="shrink-0" style={{ color: ROJO }} aria-label="No pasa" />}
        <b className="min-w-0 truncate text-sm text-white" title={titulo}>
          {titulo}
        </b>
        <InfoTip etiqueta={`Cómo se lee: ${titulo}`}>{info}</InfoTip>
      </div>
      <div className="min-w-0">{children}</div>
    </li>
  );
}

/* Un enlace de vuelta al gráfico de la vista de equipo que usa esa medida. */
function VerEn({ ir, ancla, texto }: { ir: (v: Vista) => void; ancla: string; texto: string }) {
  return (
    <button
      type="button"
      onClick={() => {
        ir("equipo");
        window.setTimeout(() => document.getElementById(ancla)?.scrollIntoView({ behavior: "smooth", block: "start" }), 150);
      }}
      className="ml-2 inline-flex items-center rounded-md border border-white/10 px-1.5 py-0.5 text-xs text-[#C8A96B] hover:bg-white/[0.05]"
    >
      Ver {texto} →
    </button>
  );
}

function VistaMetodo({ p, ir, todos, lunes }: { p: PartidoCondicional; ir: (v: Vista) => void; todos: FilaIndice[]; lunes: FilaLunes[] }) {
  /* El fallo abierto (su detalle, bajo los chips). */
  const [falloAbierto, setFalloAbierto] = useState<string | null>(null);
  /* 16/12/2026 (3.ª vuelta, análisis y marketing: «abrir con 3 visibles y “Ver las 12”»). */
  const [verPruebas, setVerPruebas] = useState(false);
  const [r1, r2] = p.relojes.gpsOpta;
  const h = p.relojes.optaHudl;
  const pr = p.relojes.pruebas;
  const hora = (iso: string) => new Date(iso).toLocaleTimeString("es-ES", { timeZone: "Europe/Madrid", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const hudl = Object.values(h ?? {});
  /* 07/12/2026: sin Hudl todavía, los momentos salen de Opta; sus pruebas con Hudl se marcan «sin Hudl» y no cuentan. */
  const sinHudl = p.momentosDe === "opta";
  const relojOk = [r1, r2].every((r) => r.ok);
  const hudlOk = sinHudl || hudl.every((x) => x.cuadran >= 70);
  const fuera = p.jugadores.filter((j) => j.jugo && !j.fiable);
  const conGps = p.jugadores.filter((j) => j.jugo).length;
  const fiable = relojOk && hudlOk;
  const ct = p.controles;
  const azares = hudl.map((x) => x.alAzar).filter((x): x is number => x != null);
  const hudlAzar = azares.length ? Math.max(...azares) : null;
  const eq = mediaEquipo(p.jugadores, "total");
  /* La base de las medidas (04/12/2026, expertos): «Hoy, X jugadores, Y minutos». */
  const campoFiable = p.jugadores.filter(deCampo);
  const minCampo = campoFiable.reduce((x, j) => x + (j.momentos?.total.min ?? 0), 0);
  const base = `${campoFiable.length} jugadores de campo, ${fmt(minCampo)} minutos`;
  /* Una sola población por bloque (05/12/2026, expertos): los de campo; el portero, aparte. */
  const campoConGps = p.jugadores.filter((j) => j.jugo && j.puesto !== "Goalkeeper").length;
  const hayPortero = p.jugadores.some((j) => j.jugo && j.puesto === "Goalkeeper");
  const f = p.equipo.fases;
  const enFases = f ? Object.values(f).reduce((x, y) => x + (y ?? 0), 0) : 0;
  /*
  | 16/12/2026 (jueces: «la comprobación que falla no dice qué cifras afecta ni
  | cuánto se desvía»): los metros frente a la velocidad, jugador a jugador. El que
  | se pasa del tope queda fuera de las cuentas (gps-partido.mjs), así que las cifras
  | del equipo se calculan sin él; sólo si alguno siguiera dentro afectaría a Metros/min,
  | HSR y HMLD del equipo.
  */
  const fueraIds = new Set(fuera.map((j) => j.playerId));
  const odoMal = ct?.odometro ? ct.odometro.jugadores.filter((x) => Math.abs(x.dif) > 5) : [];
  const odoDentro = odoMal.filter((x) => !fueraIds.has(x.playerId));
  const odoDetalle = odoMal.length
    ? `Mide si la distancia del odómetro de cada GPS y la que sale de su velocidad dan lo mismo (tope 3 %, el portero 5 %). ${odoMal.map((x) => `${x.nombre}: desvío ${x.dif > 0 ? "+" : ""}${fmt(x.dif, 1)} %`).join("; ")}. ${
        odoDentro.length
          ? `Afecta a Metros/min, carrera rápida (HSR) y carga alta (HMLD) del equipo, porque ${odoDentro.length === 1 ? "sigue" : "siguen"} en las cuentas: pulsa «Rehacer todo»; si sigue fallando, avisa al analista.`
          : `${odoMal.length === 1 ? "Está" : "Están"} fuera de las cuentas: sus cifras no se usan; el resto del equipo (Metros/min, HSR, HMLD) vale.`
      }`
    : undefined;
  /*
  | LOS MINUTOS CON CATAPULT (16/12/2026, jueces: «Fortea, Catapult 49′ frente a Opta 86′:
  | decir qué fuente manda y qué cifras dependen de él»). Las cuentas usan los minutos de
  | Opta (con el GPS); el estado campo/banquillo de Catapult sólo se usa para comprobar.
  */
  const tolMin = ct?.minutosCatapult?.tolerancia ?? 3;
  const minutosMal = ct?.minutosCatapult
    ? ct.minutosCatapult.jugadores
        .filter((x) => Math.abs(x.dif) > tolMin)
        .map((x) => {
          const jf = fuera.find((j) => j.nombre === x.nombre);
          return {
            fuera: Boolean(jf),
            texto: jf
              ? `${x.nombre}: Catapult ${fmt(x.catapult, 0)}′ frente a Opta ${fmt(x.opta, 0)}′. El motor usa los minutos de Opta; Catapult lo dejó marcado en el banquillo antes de que saliera (el estado campo/banquillo quedó mal registrado en el aparato). Su GPS ya está fuera de las cuentas por la señal, así que no cambia ninguna cifra del equipo: sólo sus propios minutos en el Excel de Catapult.`
              : `${x.nombre}: Catapult ${fmt(x.catapult, 0)}′ frente a Opta ${fmt(x.opta, 0)}′. El motor usa los minutos de Opta; afecta a sus cifras en el Excel de Catapult, no a las nuestras. Revisa su estado campo/banquillo en el aparato.`,
          };
        })
    : null;
  /* 11/12/2026 (jueces: «el banner no dice cuál falla»): cada comprobación con su nombre corto; 16/12/2026, con qué mide, su valor y su tope. */
  const pruebas: { ok: boolean; c: string; t: string; detalle?: string; resuelta?: boolean; jugador?: boolean; quien?: { id: string; nombre: string }[] }[] = pr
    ? [
        { ok: pr.centros <= 4 && pr.difLargo <= 4 && pr.difAncho <= 4, c: "campo", t: "las dos partes dan el mismo campo", detalle: `El centro de las dos partes, a ${fmt(pr.centros, 1)} m; el largo y el ancho, a ${fmt(pr.difLargo, 1)} y ${fmt(pr.difAncho, 1)} m (tope 4 m). Afecta a los mapas y a la altura.` },
        ...Object.entries(pr.saque).map(([parte, sq]) => ({ ok: saqueBien(sq), c: `saque ${parte}.ª`, t: `el saque de la ${parte}.ª parte`, detalle: sq.sinGps ? `El inicio de la parte de Catapult cae a ${fmt(Math.abs(sq.inicioCatapult ?? 0), 1)} s del 0:00 (tope 30 s).` : `${sq.enSuMitad} de ${sq.de} en su campo a ${fmt(sq.velMediana, 1)} km/h (en un saque, todos en su campo y parados, menos de 8 km/h).` })),
        ...(pr.coherenciaPosesion != null ? [{ ok: pr.coherenciaPosesion >= 80, c: "Opta y Hudl", t: "Opta y Hudl dicen lo mismo", detalle: `Cuando tocamos el balón, Hudl dice que es nuestro el ${fmt(pr.coherenciaPosesion, 1)} % de las veces (mínimo 80 %). Afecta a con balón y sin balón.` }] : []),
        { ok: !pr.jugadoresFuera.length, c: "jugadores apartados", t: `jugadores que cuadran con sus acciones (se apartan ${pr.jugadoresFuera.map((x) => x.nombre).join(", ")})`, detalle: pr.jugadoresFuera.length ? `${pr.jugadoresFuera.map((x) => `${x.nombre}, a ${fmt(x.err, 1)} m de sus acciones de Opta`).join("; ")}. Quedan fuera de las cuentas; el resto vale.` : undefined, resuelta: true },
        { ok: Math.sign(pr.sensibilidad.menos2.brecha) === Math.sign(pr.sensibilidad.mas2.brecha), c: "un segundo", t: "la conclusión no depende de un segundo", detalle: `«Sin balón frente a con balón» va de ${fmt(Math.min(pr.sensibilidad.menos2.brecha, pr.sensibilidad.mas2.brecha), 0)} a ${fmt(Math.max(pr.sensibilidad.menos2.brecha, pr.sensibilidad.mas2.brecha), 0)} % con el vídeo 2 s antes o después: cambia de signo, así que esa cifra no se afirma.` },
        ...(ct?.odometro ? [{ ok: ct.odometro.jugadores.every((x) => Math.abs(x.dif) <= 5), c: "metros", t: "los metros cuadran con la velocidad", detalle: odoDetalle, resuelta: !odoDentro.length, quien: odoMal.map((x) => ({ id: x.playerId, nombre: x.nombre })) }] : []),
        ...(ct?.cambiosOpta?.pct != null && !ct.cambiosOpta.sinHudl ? [{ ok: ct.cambiosOpta.pct >= 80, c: "robos y pérdidas", t: "robos y pérdidas confirmados por Opta", detalle: `${ct.cambiosOpta.conOpta} de ${ct.cambiosOpta.n} cambios de posesión con acción de Opta (${ct.cambiosOpta.pct} %, mínimo 80 %). Afecta a robos, pérdidas y transiciones.` }] : []),
        ...(hudlAzar != null ? [{ ok: hudlAzar < 20, c: "casualidad", t: "no cuadran por casualidad", detalle: `Con el vídeo corrido 15 o 30 s coincidirían en el ${hudlAzar} % (máximo 20 %).` }] : []),
        ...(ct?.rango ? [{ ok: !ct.rango.fuera.length, c: "distancias", t: `distancias de futbolista (${ct.rango.fuera.map((x) => x.nombre).join(", ")})`, detalle: ct.rango.fuera.length ? `Fuera de 7 a 14 km por 90′: ${ct.rango.fuera.map((x) => `${x.nombre}, ${fmt(x.por90)} m`).join("; ")}. Revisa su GPS en «Jugador».` : undefined }] : []),
        ...(ct?.secuencias ? [{ ok: ct.secuencias.dudosas / Math.max(1, ct.secuencias.n) < 0.1, c: "jugadas", t: "las jugadas cuadran con Opta", detalle: `${ct.secuencias.dudosas} de ${ct.secuencias.n} jugadas dudosas (máximo 10 %); salen marcadas y fuera por defecto en «Jugadas».` }] : []),
        /* 16/12/2026 (marketing: «la lista despliega 14 y hay dos ✗, pero dice 13 de 14»): todas las de la lista cuentan. */
        ...(ct?.acciones ? [{ ok: (ct.acciones.conBalonPct ?? 0) >= 80, c: "acciones", t: "las acciones tienen el balón al lado", detalle: `El ${ct.acciones.conBalonPct ?? 0} % de ${ct.acciones.carreras} carreras rápidas con una acción de Opta a 2 s o menos (mínimo 80 %). Afecta a rupturas, apoyos y presiones.` }] : []),
        ...(ct?.catapult && ct.catapult.n > 0 ? [ct.catapult.oficial ? { ok: (ct.catapult.mediana ?? 99) <= 2, c: "Catapult", t: "cuadra con las cifras oficiales de Catapult", detalle: `Diferencia mediana de distancia ${fmt(ct.catapult.mediana ?? 0, 1)} % (máximo 2 %). Afecta a todas las cifras de carrera.` } : { ok: Math.abs(ct.catapult.peor) <= 5, c: "Catapult", t: "cuadra con el resumen de Catapult", detalle: `La mayor diferencia de distancia, ${fmt(ct.catapult.peor, 1)} % (máximo 5 %).` }] : []),
        ...(minutosMal ? [{ ok: !minutosMal.length, c: "minutos", t: "los minutos en el campo cuadran con Catapult", detalle: minutosMal.length ? minutosMal.map((x) => x.texto).join(" ") : undefined, resuelta: minutosMal.every((x) => x.fuera), jugador: true, quien: (ct?.minutosCatapult?.jugadores ?? []).filter((x) => Math.abs(x.dif) > tolMin).flatMap((x) => { const jj = p.jugadores.find((y) => y.nombre === x.nombre); return jj ? [{ id: jj.playerId, nombre: jj.nombre }] : []; }) }] : []),
      ]
    : [];
  const pasan = pruebas.map((x) => x.ok);
  /*
  | EL RECUENTO, DE LA LISTA REAL (16/12/2026, marketing y análisis: «Confianza alta: 13 de
  | 14» con dos ✗). Las tres que importan + todas las de la lista; la de Hudl, si aún no
  | hay Hudl, no cuenta. Verde si pasan todas; ámbar si falla alguna que sólo toca a un
  | jugador o a los minutos (las cuentas del equipo valen); rojo si falla una de las tres.
  */
  const importantes = [relojOk, ...(sinHudl ? [] : [hudlOk]), campoFiable.length > 0];
  const total = importantes.length + pruebas.length;
  const aprobadas = importantes.filter(Boolean).length + pasan.filter(Boolean).length;
  const tono = !fiable || !campoFiable.length ? "baja" : aprobadas === total ? "alta" : "media";
  const AMBAR = "#D9A21B";
  const colorTono = tono === "alta" ? VERDE : tono === "media" ? AMBAR : ROJO;
  const fallan: { c: string; t: string; detalle?: string; resuelta?: boolean; quien?: { id: string; nombre: string }[] }[] = [
    ...(relojOk ? [] : [{ c: "GPS a la hora", t: "el GPS a la hora del partido", detalle: `Donde Opta pone una acción, el GPS pone al jugador a ${fmt(Math.max(r1.err, r2.err), 1)} m (tope 8 m). Afecta a mapas, fases y momentos.` }]),
    ...(hudlOk ? [] : [{ c: "vídeo y datos", t: "el vídeo y los datos a la misma hora", detalle: hudl.length ? `Hudl y Opta coinciden en el ${Math.min(...hudl.map((x) => x.cuadran))} % de las acciones (mínimo 70 %). Afecta a los momentos y al vídeo de cada acción.` : undefined }]),
    ...(campoFiable.length > 0 ? [] : [{ c: "GPS fiable", t: "jugadores con GPS fiable" }]),
    ...pruebas.filter((x) => !x.ok),
  ];
  /* El «qué hacer» general, sólo si algún fallo no lo trae ya resuelto en su línea. */
  const conConsejo = !fallan.length || fallan.some((x) => !x.resuelta);
  const bp = basePerdidas(p);
  /*
  | EL PANEL DE CONFIANZA (16/12/2026, rediseño visual, los tres jueces: «un indicador
  | grande 15/17 con la rejilla de 17 puntos ordenada por gravedad; cada ✗ en una línea
  | con su enlace y la explicación al tocar; el texto de los ✗ en tinta, no naranja sobre
  | crema (contraste 1,98)»). El color va en el icono y en las celdas; el texto, en tinta.
  */
  const nombresImp = ["el GPS a la hora del partido", ...(sinHudl ? [] : ["el vídeo y los datos a la misma hora"]), "jugadores con GPS fiable"];
  const colorFallo = (grave: boolean) => (grave || tono === "baja" ? ROJO : AMBAR);
  const celdas = [...importantes.map((ok, i) => ({ ok, t: nombresImp[i] ?? "comprobación", grave: true })), ...pruebas.map((x) => ({ ok: x.ok, t: x.t, grave: false }))].sort((a, b) => (a.ok ? 2 : a.grave ? 0 : 1) - (b.ok ? 2 : b.grave ? 0 : 1));
  const graves = new Set(fallan.slice(0, importantes.filter((x) => !x).length).map((x) => x.t));
  const mideGps = Math.max(r1.err, r2.err);
  const hudlPct = hudl.length ? Math.min(...hudl.map((x) => x.cuadran)) : null;
  /* Las que se listan en «comprobaciones más»: las que pasan y la de Hudl sin Hudl (ni pasa ni falla). */
  /* 27/12/2026 (análisis y fútbol: «la de Hudl sin hacer contaba como aprobada»): sólo las que pasan, para que cuadre con el anillo. */
  const nPasan = pasan.filter(Boolean).length;
  /* Con un solo fallo, su detalle abierto de entrada (27/12/2026, los tres jueces: «“lo que falla, abajo” y abajo no se ve»); "" = cerrado a mano. */
  const abierto = falloAbierto ?? (fallan.length === 1 ? fallan[0].t : "");
  const quienes = [...new Set(fallan.flatMap((x) => (x.quien ?? []).map((q) => q.nombre)))];
  const queFalla = fallan.length ? `falla ${fallan.length === 1 ? fallan[0].t : `${fallan.length} comprobaciones (${fallan.map((x) => x.c).join(", ")})`}${quienes.length ? `: toca a ${quienes.join(", ")}` : ""}` : "";
  return (
    <div className="space-y-5">
      <section className="grid items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:grid-cols-[auto_1fr] sm:p-5" aria-label="Veredicto">
        <Anillo
          pct={(aprobadas / Math.max(1, total)) * 100}
          color={colorTono}
          tam={128}
          grosor={11}
          etiqueta={`${aprobadas} de ${total} comprobaciones pasan`}
          dentro={
            <span className="text-center leading-none">
              <b className="block font-mono text-4xl tracking-tight">
                {aprobadas}/{total}
              </b>
              <span className="mt-1 block font-mono text-[9px] font-bold uppercase tracking-[0.2em] text-white/50">pasan</span>
            </span>
          }
        />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">Confianza {tono}</h2>
            <InfoTip etiqueta="Qué significa la confianza">
              {tono === "alta" ? "Las conclusiones de este partido se pueden usar." : tono === "media" ? "Las cifras del equipo se pueden usar; lo que falla toca a quien se nombra." : "Alguna de las tres que importan no pasa: este partido no se debería usar todavía."}
              {sinHudl ? " Momentos sacados de Opta: la prueba de Hudl frente a Opta no entra en la cuenta." : ""} Verde si pasan todas; ámbar si falla alguna que sólo toca a un jugador o a los minutos; rojo si falla una de las que importan. Las celdas, ordenadas por gravedad (al pasar el ratón, su nombre).
              {conConsejo ? " Si alguna falla: pulsa «Rehacer todo» (↻, arriba); si sigue fallando, avisa al analista." : ""}
            </InfoTip>
          </div>
          <p className="mt-1 text-base font-semibold leading-snug text-white sm:text-lg">
            {tono === "alta" ? "Las conclusiones de este partido se pueden usar" : tono === "media" ? `Las cifras del equipo valen; ${queFalla}` : `Este partido no se debería usar todavía${queFalla ? `: ${queFalla}` : ""}`}
          </p>
          <div className="mt-2.5 grid max-w-[460px] grid-cols-[repeat(auto-fill,minmax(20px,1fr))] gap-1" role="list" aria-label="Las comprobaciones, de la más grave a la que pasa">
            {celdas.map((c, i) => (
              <span key={i} role="listitem" title={`${c.ok ? "✓ pasa" : "✗ no pasa"}: ${c.t}${c.grave ? " (de las tres que importan)" : ""}`} aria-label={`${c.ok ? "Pasa" : "No pasa"}: ${c.t}`} className="h-5 rounded-[5px]" style={{ background: c.ok ? VERDE : colorFallo(c.grave), opacity: c.ok ? 0.75 : 1 }} />
            ))}
          </div>
          {/*
          | 16/12/2026 (rediseño, 2.ª vuelta, fútbol: «los ✗, chips rojos de una línea, “J16 ·
          | metros”, y que “por qué” abra el detalle»): un chip por fallo; al tocarlo, debajo,
          | qué mide, cuánto se desvía y el enlace al jugador al que toca.
          */}
          {fallan.length ? (
            <div className="mt-3">
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Las comprobaciones que no pasan">
                {fallan.map((x) => {
                  const c = colorFallo(graves.has(x.t));
                  const on = abierto === x.t;
                  return (
                    <button
                      key={x.t}
                      type="button"
                      aria-expanded={on}
                      onClick={() => setFalloAbierto(on ? "" : x.t)}
                      title={`No pasa: ${x.t}. Toca para ver por qué.`}
                      className="inline-flex min-h-[32px] items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-xs font-semibold text-white"
                      style={{ borderColor: on ? c : `${c}99`, background: `${c}${on ? "33" : "1F"}` }}
                    >
                      <XCircle size={14} className="shrink-0" style={{ color: c }} aria-hidden />
                      J{p.jornada ?? "?"} · {x.c}
                      <span className="font-normal text-white/60" aria-hidden>
                        {on ? "▴" : "▾"}
                      </span>
                    </button>
                  );
                })}
              </div>
              {(() => {
                const x = fallan.find((y) => y.t === abierto);
                if (!x) return null;
                return (
                  <div className="mt-2 rounded-xl border border-white/10 bg-white/[0.03] p-2.5 text-[13px] leading-snug text-white/80">
                    <b className="text-white">{x.t[0].toUpperCase() + x.t.slice(1)}.</b> {x.detalle ?? ""}
                    {x.quien?.length ? (
                      <span className="mt-1 flex flex-wrap gap-x-3">
                        {x.quien.map((q) => (
                          <EnlaceVista key={q.id} partido={p.partido} params={{ vista: "jugador", jugador: q.id }} className="text-[13px] text-[#C8A96B] underline-offset-2 hover:underline">
                            Ver a {q.nombre} →
                          </EnlaceVista>
                        ))}
                      </span>
                    ) : null}
                  </div>
                );
              })()}
            </div>
          ) : null}
        </div>
      </section>
      <QueMiroElLunes p={p} todos={todos} lunes={lunes} />
      {/*
      | 16/12/2026 (marketing: «“¿Nos fiamos del GPS?” y “Jugadores en las cuentas” repiten
      | 4,6 m y 14 de 15 de “Las tres que importan”»): un solo bloque; lo que sólo decían
      | ellas (cuántas acciones, cuántos minutos) pasa aquí. Rediseño: título + barra con
      | umbral + cifra; la frase, al ⓘ.
      */}
      <Bloque titulo={sinHudl ? "Las dos que importan" : "Las tres que importan"} info={`Las comprobaciones sin las que el partido no se usa. Cada barra, su resultado; la raya, el umbral.${sinHudl ? " Momentos sacados de Opta: la de vídeo y datos (Hudl frente a Opta) se añade sola cuando se rehaga con Hudl." : ""}`}>
        {/* 16/12/2026 (3.ª vuelta, marketing: «las tres barras a ancho completo con el umbral legible»): una por fila, título a la izquierda y barra a todo lo ancho. */}
        <ul className="grid gap-4">
          <Importa ok={relojOk} titulo="El GPS va a la hora del partido" info={`Donde Opta pone una acción, el GPS pone al jugador a ${fmt(mideGps, 1)} m (${p.relojes.gpsOpta.reduce((x, r) => x + r.n, 0)} acciones): ${relojOk ? "podemos fiarnos de dónde estaba cada jugador en cada segundo" : "el GPS no va a la hora del partido; los mapas y las fases no son fiables"}.`}>
            <Medidor valor={mideGps} umbral={8} max={12} unidad="m" mejorAbajo />
          </Importa>
          {/* 27/12/2026 (los tres jueces): sin Hudl, esa fila no se pinta (no se nombra lo que no hay); la nota, al ⓘ del bloque. */}
          {sinHudl ? null : (
            <Importa ok={hudlOk} titulo="Vídeo y datos a la misma hora" info={`Hudl y Opta coinciden (±3 s) en el ${hudlPct ?? 0} % de las acciones: ${hudlOk ? "cada acción se ve en el vídeo en su segundo" : "el vídeo puede no enseñar la acción en su segundo"}.`}>
              <Medidor valor={hudlPct ?? 0} umbral={70} max={100} unidad="%" />
            </Importa>
          )}
          <Importa
            ok={campoFiable.length > 0}
            titulo={`${campoFiable.length} de ${campoConGps} con GPS fiable`}
            info={
              <>
                {campoFiable.length} de {campoConGps} jugadores de campo con GPS fiable ({fmt(minCampo)} minutos){hayPortero ? "; el portero, aparte" : ""}.{" "}
                {fuera.length ? `Fuera: ${fuera.map((j) => `${j.nombre} (${motivoDicho(j.motivo)})`).join(", ")}.` : "Todos dentro."}
              </>
            }
          >
            <Medidor valor={(campoFiable.length / Math.max(1, campoConGps)) * 100} umbral={80} max={100} unidad="%" />
            {fuera.length ? (
              <p className="mt-1.5 text-xs text-white/65">
                Fuera:{" "}
                {fuera.map((j, i) => (
                  <span key={j.playerId}>
                    {i ? ", " : ""}
                    <Link href={hrefJugador("ficha", { nombre: j.nombre })} className="text-[#C8A96B] underline-offset-2 hover:underline" title={`Ficha individual de ${j.nombre}: ${motivoDicho(j.motivo)}`}>
                      {j.nombre}
                    </Link>
                  </span>
                ))}
              </p>
            ) : null}
          </Importa>
        </ul>
      </Bloque>
      {pr && (
        /* 16/12/2026 (rediseño, 2.ª vuelta, marketing: «ordenadas por uso, comprobaciones primero, y la primera abierta»). */
        <details className={ACORDEON} open>
          <summary className={RESUMEN} title={pasan.some((x) => !x) ? `Las ${pasan.filter((x) => !x).length} que no pasan, arriba con su ✗; en total, ${aprobadas} de ${total}` : undefined}>
            <ShieldCheck size={15} className="shrink-0 text-[#C8A96B]" aria-hidden /> Comprobaciones más que pasan <Cuenta n={nPasan} que="pasan" /> <span className={FLECHA}>▾</span>
          </summary>
          <ul className={`mt-3 space-y-2 text-sm text-white/70 ${verPruebas ? "" : "[&>li:nth-child(n+4)]:hidden"}`}>
            <PruebaOk ok={pasan[0]} titulo="Las dos partes dan el mismo campo:">
              el centro sale en el mismo sitio (a {fmt(pr.centros, 1)} m) y el campo mide {fmt(r1.largo, 0)} × {fmt(r1.ancho, 0)} m en las dos (se admiten 4 m).
            </PruebaOk>
            {Object.entries(pr.saque).map(([parte, sq]) =>
              sq.sinGps ? (
                <PruebaOk key={parte} ok={saqueBien(sq)} titulo={`Saque de la ${parte}.ª parte:`}>
                  el GPS de los preparadores empieza con su botón de la parte, después del pitido, así que no se puede ver el saque; en su lugar, el inicio de la parte que marcó Catapult cae a {fmt(Math.abs(sq.inicioCatapult ?? 0), 1)} s del 0:00 del reloj (se admiten 30 s).
                </PruebaOk>
              ) : (
                <PruebaOk key={parte} ok={saqueBien(sq)} titulo={`Saque de la ${parte}.ª parte:`}>
                  {sq.enSuMitad} de {sq.de} en su campo y parados ({fmt(sq.velMediana, 1)} km/h), como en un saque de verdad
                  {sq.adelanto ? `, ${fmt(sq.adelanto, 1)} s antes del 0:00 de Opta (su reloj arrancó esos segundos tarde; todo lo de esa parte va con el mismo retraso, por eso los eventos cuadran)` : ""}.
                </PruebaOk>
              ),
            )}
            {pr.coherenciaPosesion == null ? null : (
              <PruebaOk ok={pr.coherenciaPosesion >= 80} titulo="Opta y Hudl dicen lo mismo:">
                cuando uno de los nuestros toca el balón, Hudl dice que el balón es nuestro el {fmt(pr.coherenciaPosesion, 1)} % de las veces.
              </PruebaOk>
            )}
            <PruebaOk ok={!pr.jugadoresFuera.length} titulo={`${conGps - pr.jugadoresFuera.length} de ${conGps} jugadores cuadran con sus acciones`}>
              {pr.jugadoresFuera.length ? `(se apartan ${pr.jugadoresFuera.map((x) => `${x.nombre}, ${fmt(x.err, 1)} m`).join("; ")})` : "(ninguno se aparta del resto)"}.
            </PruebaOk>
            <PruebaOk ok={Math.sign(pr.sensibilidad.menos2.brecha) === Math.sign(pr.sensibilidad.mas2.brecha)} titulo="La conclusión no depende de un segundo:">
              «sin balón corremos más» sale +{fmt(pr.sensibilidad.cero.brecha, 0)} %, y con el vídeo 2 s antes o después, entre +{fmt(Math.min(pr.sensibilidad.menos2.brecha, pr.sensibilidad.mas2.brecha), 0)} y +{fmt(Math.max(pr.sensibilidad.menos2.brecha, pr.sensibilidad.mas2.brecha), 0)} %.
              {ct?.brecha?.ic90 ? ` Jugador a jugador: ${ct.brecha.aFavor} de ${ct.brecha.n}, mediana +${fmt(ct.brecha.mediana, 0)} % (intervalo del 90 %, +${fmt(ct.brecha.ic90[0], 0)} a +${fmt(ct.brecha.ic90[1], 0)} %; si tocara el 0, no se afirmaría).` : ""}
            </PruebaOk>
            {ct?.odometro && (
              <PruebaOk ok={ct.odometro.jugadores.every((x) => Math.abs(x.dif) <= 5)} titulo="Los metros cuadran con la velocidad:">
                el odómetro de cada GPS y su velocidad dan lo mismo con un {fmt(Math.abs(ct.odometro.peor), 1)} % de diferencia en el peor caso (tope: 3 %, el portero 5 %; si no, el jugador queda fuera).
              </PruebaOk>
            )}
            {ct?.cambiosOpta?.pct != null && !ct.cambiosOpta.sinHudl && (
              <PruebaOk ok={ct.cambiosOpta.pct >= 80} titulo="Los robos y pérdidas los confirma Opta:">
                {ct.cambiosOpta.conOpta} de {ct.cambiosOpta.n} cambios de posesión de Hudl tienen una acción del nuevo dueño en Opta en esos segundos ({ct.cambiosOpta.pct} %; por debajo del 60 % no se publica).
              </PruebaOk>
            )}
            {hudlAzar != null && (
              <PruebaOk ok={hudlAzar < 20} titulo="No cuadran por casualidad:">
                con el vídeo corrido 15 o 30 s, Opta y Hudl sólo coincidirían en el {hudlAzar} % (con la hora buena, {Math.min(...hudl.map((x) => x.cuadran))} %).
              </PruebaOk>
            )}
            {ct?.rango && (
              <PruebaOk ok={!ct.rango.fuera.length} titulo="Distancias de futbolista:">
                {ct.rango.fuera.length ? `fuera de 7 a 14 km por 90′: ${ct.rango.fuera.map((x) => `${x.nombre} (${fmt(x.por90)} m)`).join(", ")}.` : "todos los de campo con 45′ o más, entre 7 y 14 km por 90′."}
              </PruebaOk>
            )}
            {ct?.secuencias && (
              <PruebaOk ok={ct.secuencias.dudosas / Math.max(1, ct.secuencias.n) < 0.1} titulo="Las jugadas cuadran con Opta:">
                en {ct.secuencias.dudosas} de {ct.secuencias.n} jugadas la mayoría de acciones con balón son del otro equipo; salen marcadas como dudosas y fuera por defecto.
              </PruebaOk>
            )}
            {ct?.acciones && (
              <PruebaOk ok={(ct.acciones.conBalonPct ?? 0) >= 80} titulo="Las acciones tienen el balón al lado:">
                de {ct.acciones.carreras} carreras a más de 21 km/h, el {ct.acciones.conBalonPct} % tiene una acción de Opta a 2 s o menos (sin ella no se clasifica como ruptura, apoyo o presión); la presión tras pérdida se mide en {ct.acciones.perdidasConBalon} de {ct.acciones.perdidas} pérdidas{bp.sinMedir ? " (en las demás, Opta no da la posición del balón al perder)" : ""}.
              </PruebaOk>
            )}
            {ct?.catapult && ct.catapult.n > 0 && (ct.catapult.oficial ? (
              <PruebaOk ok={(ct.catapult.mediana ?? 99) <= 2} titulo="Cuadra con las cifras oficiales de Catapult:">
                {ct.catapult.n} jugadores cruzados con el Excel por partes de los preparadores físicos (su distancia en el campo frente a la nuestra en el partido): diferencia mediana {fmt(ct.catapult.mediana ?? 0, 1)} %, la mayor {String(ct.catapult.peor).replace(".", ",")} %
                {(() => {
                  const lejos = ct.catapult.jugadores.filter((x) => x.fiable !== false && Math.abs(x.dif) > 3);
                  return lejos.length ? ` (${lejos.map((x) => `${x.nombre}, ${fmt(x.minCatapult ?? 0, 0)}′`).join("; ")}: cambios de pocos minutos, donde unos segundos de entrada pesan)` : "";
                })()}
                .
              </PruebaOk>
            ) : (
              <PruebaOk ok={Math.abs(ct.catapult.peor) <= 5} titulo="Cuadra con el resumen de Catapult:">
                {ct.catapult.n} jugadores cruzados con el resumen que exporta Catapult; la mayor diferencia de distancia, {String(ct.catapult.peor).replace(".", ",")} % (todo el fichero frente a su total).
              </PruebaOk>
            ))}
            {ct?.minutosCatapult && (
              <PruebaOk ok={ct.minutosCatapult.jugadores.every((x) => Math.abs(x.dif) <= ct.minutosCatapult!.tolerancia)} titulo="Los minutos en el campo cuadran con Catapult:">
                {(() => {
                  const lejos = ct.minutosCatapult.jugadores.filter((x) => Math.abs(x.dif) > ct.minutosCatapult!.tolerancia);
                  return lejos.length
                    ? `todos a ±${ct.minutosCatapult.tolerancia}′ de lo que marcan los preparadores (campo/banquillo), salvo ${lejos.map((x) => `${x.nombre} (Catapult ${fmt(x.catapult, 0)}′, Opta ${fmt(x.opta, 0)}′)`).join("; ")}: el porqué y a qué afecta, arriba.`
                    : `los ${ct.minutosCatapult.jugadores.length} jugadores, a ±${ct.minutosCatapult.tolerancia}′ de lo que marcan los preparadores (campo/banquillo) frente a los cambios de Opta.`;
                })()}
              </PruebaOk>
            )}
          </ul>
          {nPasan > 3 ? (
            <button type="button" onClick={() => setVerPruebas((v) => !v)} aria-expanded={verPruebas} className="mb-2 mt-2 inline-flex min-h-[36px] items-center rounded-lg border border-white/10 px-3 text-xs font-semibold text-white/80 hover:border-[#C8A96B]/60 hover:text-white">
              {verPruebas ? "Ver sólo 3 ▴" : `Ver las ${nPasan} ▾`}
            </button>
          ) : null}
        </details>
      )}
      {/* Las dos listas a todo el ancho y abiertas: nada de columnas vacías. */}
      {/* 14/12/2026 (análisis): plegado; lo de arriba es el semáforo y qué mirar. */}
      <details className={ACORDEON} aria-label="Qué es cada momento" open={!pr}>
        <summary className={RESUMEN}>
          <PieChart size={15} className="shrink-0 text-[#C8A96B]" aria-hidden /> Qué es cada momento <Cuenta n={7} que="momentos" /> <span className={FLECHA}>▾</span>
        </summary>
        {sinHudl && <MomentosDeOpta className="mt-3" />}
        <ul className="mt-3 grid gap-x-6 gap-y-2 text-sm text-white/70 md:grid-cols-2">
          <li>
            <b className="text-white">Balón en juego ({fmt(p.equipo.enJuegoMin)}′):</b> desde que se pone en juego hasta que sale o se para, {sinHudl ? "según el evento a evento de Opta (de cada saque a la falta, el córner, el fuera de juego o 1,5 s después de la última acción antes de un saque de banda o de puerta)" : "como lo etiqueta Hudl"}. Incluye la jugada viva que sigue a un saque de esquina, falta o banda (eso es el ABP).<VerEn ir={ir} ancla="pulso" texto="el pulso" />
          </li>
          <li>
            <b className="text-white">Parado o fuera:</b> el resto: balón fuera, faltas, cambios, celebraciones. Ahí también se corre (se ve en gris).
          </li>
          <li>
            <b className="text-white">Con balón / sin balón:</b> la posesión de cada equipo según {sinHudl ? "Opta (el equipo de la última acción con el balón)" : "Hudl"}.{f ? ` Con balón, ${fmt((f.ataqueOrg ?? 0) + (f.transOf ?? 0) + (f.abpOf ?? 0), 1)}′; sin balón, ${fmt((f.defensaOrg ?? 0) + (f.transDef ?? 0) + (f.abpDef ?? 0), 1)}′.` : ""}<VerEn ir={ir} ancla="fases" texto="el reloj de fases" />
          </li>
          <li>
            <b className="text-white">Transición:</b> los {p.reglas.transicion} primeros segundos tras robar o perder con el balón en juego, si la nueva posesión dura 3 s o más (un despeje que vuelve no cuenta).{f ? ` ${fmt(f.transOf ?? 0, 1)}′ tras robar y ${fmt(f.transDef ?? 0, 1)}′ tras perder.` : ""}<VerEn ir={ir} ancla="diez" texto="los 10 segundos" />
          </li>
          <li>
            <b className="text-white">ABP a favor / en contra:</b> la jugada viva de un saque de esquina, falta o banda, {sinHudl ? "sacada de Opta hasta que toca el otro equipo (faltas, sólo las del último tercio, como las etiqueta Hudl)" : "como la etiqueta Hudl"}.{f ? ` ${fmt(f.abpOf ?? 0, 1)}′ a favor y ${fmt(f.abpDef ?? 0, 1)}′ en contra.` : ""}
          </li>
          <li>
            <b className="text-white">Ataque y defensa organizados:</b> lo demás con balón o sin balón.{f ? ` ${fmt(f.ataqueOrg ?? 0)}′ y ${fmt(f.defensaOrg ?? 0)}′; las seis fases suman ${fmt(enFases)}′ de ${fmt(p.equipo.enJuegoMin)}′ en juego.` : ""}
          </li>
          <li>
            <b className="text-white">Él en la jugada:</b> unos 2 s alrededor de cada acción suya con balón (Opta, al segundo); no es su tiempo de conducción.
          </li>
        </ul>
      </details>
      <details className={ACORDEON} aria-label="Las medidas y sus siglas">
        <summary className={RESUMEN}>
          <Gauge size={15} className="shrink-0 text-[#C8A96B]" aria-hidden /> Para el preparador físico: las medidas, con este partido <Cuenta n={9} que="medidas" /> <span className={FLECHA}>▾</span>
        </summary>
        <ul className="mt-3 grid gap-x-6 gap-y-2 text-sm text-white/70 md:grid-cols-2">
          <li>
            <b className="text-white">HSR (carrera rápida):</b> metros a más de {fmt(p.reglas.hsr, 1)} km/h. Hoy, {fmt(eq.hsrMin, 1)} m/min por jugador ({base}).<VerEn ir={ir} ancla="firma" texto="la firma" />
          </li>
          <li>
            <b className="text-white">HMLD (carga alta):</b> metros corriendo rápido, acelerando o frenando fuerte (más de {fmt(p.reglas.potenciaAlta ?? 25.5, 1)} W/kg). Hoy, {fmt(eq.hmldMin, 1)} m/min.<VerEn ir={ir} ancla="reaccion" texto="reacción tras perder" />
          </li>
          <li>
            <b className="text-white">Distancia explosiva:</b> el HMLD a menos de {fmt(p.reglas.hsr, 1)} km/h (arrancar, cambiar de ritmo). Hoy, {fmt(eq.explMin, 1)} m/min ({eq.hmldMin ? Math.round((eq.explMin / eq.hmldMin) * 100) : 0} % del HMLD).<VerEn ir={ir} ancla="coste" texto="lo que cuesta cada momento" />
          </li>
          <li>
            <b className="text-white">Sprint (SPR):</b> más de {fmt(p.reglas.sprint, 1)} km/h durante {fmt(p.reglas.sprintMinS ?? 1, 1)} s o más.{p.reglas.vhsr ? <> VHSR, metros a más de {fmt(p.reglas.vhsr, 1)} km/h; sprint en metros, a más de {fmt(p.reglas.sprint28 ?? 28, 1)}.</> : null} Hoy, {fmt(eq.sprints10, 1)} cada 10′ ({base}).<VerEn ir={ir} ancla="numeros" texto="todos los números" />
          </li>
          <li>
            <b className="text-white">Aceleración y frenada:</b> más de {p.reglas.acc} m/s² durante {fmt(p.reglas.accMinS ?? 0.5, 1)} s o más. Hoy, {fmt(eq.acc10, 1)} y {fmt(eq.dec10, 1)} cada 10′ ({base}).<VerEn ir={ir} ancla="numeros" texto="todos los números" />
          </li>
          <li>
            <b className="text-white">Minuto más exigente:</b> la ventana de 1 (y de 5) minutos con más metros dentro de cada parte. Es un solo minuto: se compara con su media.
          </li>
          <li>
            <b className="text-white">Referencia de su línea:</b> la mediana de los defensas, medios o delanteros con 45′ o más; con 4 o menos, es una tendencia.
          </li>
          <li>
            <b className="text-white">Muestra mínima (una sola regla en toda el área):</b> {REGLA_MUESTRA} en ese momento ({MIN_MUESTRA_JUGADA}′ basta en «él en la jugada»). La usan Reacción, Firma y este método.
          </li>
          <li>
            <b className="text-white">MD+1:</b> el día después del partido (p. ej., recuperación). La cuenta atrás al siguiente (MD-4…) sólo se pone si se sabe su fecha.
          </li>
        </ul>
      </details>
      {/* 16/12/2026 (análisis: «HSR, HMLD y sprint, dentro de un desplegable cerrado»); rediseño: un acordeón de una línea. */}
      <details className={ACORDEON}>
        <summary className={RESUMEN}>
          <BookOpen size={15} className="shrink-0 text-[#C8A96B]" aria-hidden /> Las siglas: HSR, HMLD y sprint <Cuenta n={3} que="siglas" /> <span className={FLECHA}>▾</span>
        </summary>
        <p className="mt-2 text-sm leading-relaxed text-white/70">
          Carrera rápida (HSR), más de {fmt(p.reglas.hsr, 1)} km/h · carga alta (HMLD), correr rápido, acelerar o frenar fuerte (más de {fmt(p.reglas.potenciaAlta ?? 25.5, 1)} W/kg) · sprint (SPR), más de {fmt(p.reglas.sprint, 1)} km/h durante {fmt(p.reglas.sprintMinS ?? 1, 1)} s o más. Con el partido de ejemplo, en «Para el preparador físico».
        </p>
      </details>
      <details className={ACORDEON}>
        <summary className={RESUMEN} title="La hora exacta de cada reloj (GPS, Opta y Hudl), de qué columna del CSV de Catapult sale cada dato, la fórmula del HMLD y cuándo un GPS es fiable">
          <Timer size={15} className="shrink-0 text-[#C8A96B]" aria-hidden /> Los detalles técnicos: relojes, columnas y fórmulas <Cuenta n={2 + Object.keys(h ?? {}).length + 3} que="notas" /> <span className={FLECHA}>▾</span>
        </summary>
        <ul className="mt-3 space-y-2 text-sm text-white/70">
          {[r1, r2].map((r) => (
            <li key={r.parte}>
              <b className="text-white">GPS ↔ Opta, {r.parte}.ª parte.</b> Saque a las {hora(r.hora)}. Error mediano {fmt(r.err, 1)} m en {r.n} acciones ({r.dentro10} % a menos de 10 m); ese segundo es {fmt(r.nitidez, 1)} veces mejor que cualquier otro a más de 5 s; precisión, ±{r.anchoS ?? 1} s. Campo deducido: {fmt(r.largo, 0)} × {fmt(r.ancho, 0)} m.
            </li>
          ))}
          {Object.entries(h).map(([parte, x]) => (
            <li key={parte}>
              <b className="text-white">Opta ↔ Hudl, {parte}.ª parte.</b> Desfase de {fmt(x.s, 1)} s; el {x.cuadran} % de {x.n} acciones a ±3 s de su etiqueta en Hudl.
            </li>
          ))}
          <li><b className="text-white">De dónde sale cada dato:</b> el CSV en bruto de Catapult de cada jugador (10 por segundo): distancia de «Odometer», velocidad de «Velocity», aceleración de «Acceleration», posición de «Latitude»/«Longitude» y calidad de «HDOP», «#Sats» y «Positional Quality (%)». Posesiones, balón en juego y ABP, {sinHudl ? "de Opta mientras Hudl no tenga el partido (se rehace solo cuando llegue)" : "del timeline de Hudl"}; acciones con balón, de Opta. Minutos: los del GPS, con descuento (Opta redondea a 90).</li>
          <li><b className="text-white">HMLD:</b> potencia metabólica de cada décima con el modelo de di Prampero (Osgnach 2010): ES = a/g, EM = √(ES² + 1), CE = (155,4·ES⁵ − 30,4·ES⁴ − 43,3·ES³ + 46,3·ES² + 19,5·ES + 3,6)·EM·1,29 y P = CE·v (m/s). Cuentan los metros de las décimas con P &gt; 25,5 W/kg.</li>
          <li><b className="text-white">GPS fiable:</b> el 90 % de la señal buena (HDOP ≤ 2, 6 satélites o más y calidad posicional de Catapult), dentro del campo el 95 % del tiempo y sin huecos largos. Los porteros van aparte.</li>
        </ul>
      </details>
    </div>
  );
}

/*
| QUÉ MIRO EL LUNES (04/12/2026, expertos): al final de «Cómo se calcula», qué
| cifra mirar y en qué vista, con su enlace. Sólo las que tienen dato.
*/
function QueMiroElLunes({ p, todos, lunes }: { p: PartidoCondicional; todos: FilaIndice[]; lunes: FilaLunes[] }) {
  const tot = mediaEquipo(p.jugadores, "total");
  const conB = mediaEquipo(p.jugadores, "conBalon");
  const sinB = mediaEquipo(p.jugadores, "sinBalon");
  /* 16/12/2026: los compensatorios, de la misma cuenta que la Plantilla del lunes. */
  const { largos, cortas, primero: primeroC } = compensatorios(lunes);
  const perd = p.acciones?.presionTrasPerdida.perdidas ?? [];
  const conDos = perd.filter((x) => x[5].length >= 2);
  const robDos = conDos.filter((x) => x[4] != null).length;
  const conMenos = perd.filter((x) => x[5].length < 2);
  const robMenos = conMenos.filter((x) => x[4] != null).length;
  const bp = basePerdidas(p);
  const br = pct(sinB.mMin, conB.mMin);
  /*
  | 16/12/2026 (jueces): cada tarjeta, un titular de lectura corto y su referencia
  | (la media de sus 3 últimos partidos con GPS antes de este, del índice); la tarjeta entera abre la vista.
  | Las pérdidas, de la misma base que «Jugadas» (basePerdidas): la diferencia, dicha.
  */
  /* 16/12/2026 (jueces: «el +14 % y el 63 % tienen que salir de la referencia única y decir n y si el abierto entra»): refEquipo. */
  const refBr = refEquipo(todos, p.partido, (c) => (c.momentos.sinBalon?.mMin && c.momentos.conBalon?.mMin ? pct(c.momentos.sinBalon.mMin, c.momentos.conBalon.mMin) : null));
  const refDos = refEquipo(todos, p.partido, presionDos);
  const pctDos = perd.length ? Math.round((100 * conDos.length) / perd.length) : 0;
  const signo = (n: number) => `${n > 0 ? "+" : ""}${n}`;
  const tarjetas: { vista: string; cifra: string; etiqueta: string; lectura: string; linea: string; ref?: string | null; params: Record<string, string>; extra?: ReactNode; serie?: PuntoMini[]; media?: number | null }[] = [
    /*
    | 16/12/2026 (2.ª vuelta, fútbol y marketing: «“+3 %… +14 % de media” no se entiende»): qué
    | es cada número. Es lo que corremos SIN balón frente a CON balón (m/min), no el ritmo
    | del equipo (ese va en la cabecera de Equipo).
    */
    {
      vista: "Equipo",
      cifra: `${signo(br)} %`,
      etiqueta: "sin balón vs con balón",
      lectura: refBr
        ? `Sin balón frente a con balón: hoy ${signo(br)} %; en ${refBr.n === 1 ? "su último partido" : `sus ${refBr.n} últimos partidos`} con GPS, ${signo(Math.round(refBr.media))} % de media`
        : `Sin balón frente a con balón: hoy ${signo(br)} %`,
      linea: refBr
        ? Math.abs(br - refBr.media) < 2
          ? "→ hoy corrimos sin balón, frente a con balón, como de costumbre"
          : `→ hoy corrimos ${br < refBr.media ? "menos" : "más"} sin balón (frente a con balón) que de costumbre`
        : "cuánto más corremos sin balón que con él; lo ideal, cerca de 0 o por debajo",
      ref: `m/min sin balón frente a m/min con balón (${fmt(sinB.mMin)} y ${fmt(conB.mMin)} hoy; el ritmo del equipo, ${fmt(tot.mMin)} m/min, es otra cifra)${refBr ? ` · ${textoRefEquipo(refBr)} (el abierto no entra)` : ""}`,
      params: { vista: "equipo" },
      serie: serieEquipo(todos, p, brechaDe, br),
      media: refBr?.media,
    },
  ];
  if (primeroC)
    tarjetas.push({
      vista: "Jugador",
      cifra: `${largos.length}`,
      etiqueta: largos.length === 1 ? "compensatorio" : "compensatorios",
      lectura: `Compensatorio: primero ${primeroC.j.nombre}`,
      linea: `${primeroC.falta ? `${leFaltan(primeroC.falta)} (${baseFalta(primeroC.falta, primeroC.j.puesto)})` : "jugó menos de 45′"}${cortas.length ? `; aparte, ${cortas.length} ${cortas.length === 1 ? "entrada corta" : "entradas cortas"} de menos de 15′ (cifra orientativa)` : ""}; toda la plantilla, en Equipo`,
      params: { vista: "jugador", jugador: primeroC.j.id },
      /* 27/12/2026 (marketing: «dice 2 compensatorios y sólo enlaza a uno»): un enlace por cada uno. */
      extra: (
        <span className="flex flex-wrap gap-x-3 gap-y-1">
          {largos.map((f) => (
            <EnlaceVista key={f.j.id} partido={p.partido} params={{ vista: "jugador", jugador: f.j.id }} className="text-xs text-[#C8A96B] underline-offset-2 hover:underline">
              {f.j.nombre} →
            </EnlaceVista>
          ))}
        </span>
      ),
    });
  if (perd.length)
    tarjetas.push({
      vista: "Acciones",
      cifra: `${pctDos} %`,
      etiqueta: "con 2+ encima al perder",
      lectura: `Con 2 o más encima: ${conDos.length} de ${perd.length}`,
      linea: `pérdidas con 2 o más de los nuestros encima en 5 s${bp.sinMedir ? ` (de las ${bp.total} en juego, ${perd.length} con dato de presión; en ${bp.sinMedir === 1 ? "la otra" : `las otras ${bp.sinMedir}`}, Opta no da dónde estaba el balón)` : ""}; con ellas robamos en 8 s el ${Math.round((100 * robDos) / Math.max(1, conDos.length))} %${conMenos.length ? ` (con menos, el ${Math.round((100 * robMenos) / conMenos.length)} %)` : ""}`,
      ref: refDos ? `${fmt(refDos.media)} % de media, ${textoRefEquipo(refDos)} (el abierto no entra)` : null,
      params: { vista: "acciones", tipo: "presion" },
      serie: serieEquipo(todos, p, presionDos, pctDos),
      media: refDos?.media,
    });
  if (perd.length || p.equipo.perdidasEnJuego)
    /* 16/12/2026 (3.ª vuelta, fútbol: «Método dice 57, Equipo y Jugadas 56»): la cifra de toda el área (las que tienen posición de Opta) y la base al lado. */
    tarjetas.push({ vista: "Jugadas", cifra: `${bp.medidas ?? bp.total}`, etiqueta: bp.sinMedir && bp.medidas != null ? `pérdidas · de ${bp.total} en juego` : "pérdidas", lectura: "Las más exigentes, primero, con su vídeo", linea: bp.sinMedir && bp.medidas != null ? `${bp.medidas} pérdidas con posición de Opta (la misma cifra que Equipo, ${conDos.length} + ${conMenos.length}, y Jugadas); de las ${bp.total} en juego, en ${bp.sinMedir === 1 ? "la otra" : `las otras ${bp.sinMedir}`} Opta no da dónde estaba el balón. Las barras, todas las pérdidas en juego de cada partido` : "todas las pérdidas en juego, cada una con su vídeo", params: { vista: "secuencias", fase: "TD", orden: "exigente" }, serie: serieEquipo(todos, p, (c) => c.perdidas, bp.total), media: refEquipo(todos, p.partido, (c) => c.perdidas)?.media });
  /* 16/12/2026 (rediseño visual): cifra héroe + micrográfico + una línea + «Abrir →»; el resto, al ⓘ. La tarjeta entera sigue siendo el enlace. */
  return (
    <section aria-label="Qué miro el lunes">
      <p className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">Qué miro el lunes</p>
      <ol className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {tarjetas.map((x, i) => (
          <li key={x.vista} className="group relative flex flex-col rounded-2xl border border-[#C8A96B]/35 bg-[#C8A96B]/[0.06] p-3.5 transition hover:border-[#C8A96B]/70 hover:bg-[#C8A96B]/10">
            <span className="flex items-center gap-1">
              <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/55">
                {i + 1}. {x.vista}
              </span>
              <span className="relative z-10">
                <InfoTip etiqueta={`El detalle: ${x.vista}`}>
                  <b className="block text-white">{x.lectura}.</b>
                  <span className="mt-1 block">{x.linea}.</span>
                  {x.ref ? <span className="mt-1 block text-white/60">{x.ref}</span> : null}
                </InfoTip>
              </span>
              <EnlaceVista partido={p.partido} params={x.params} className="ml-auto text-xs font-semibold text-[#C8A96B] after:absolute after:inset-0 after:rounded-2xl after:content-[''] group-hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C8A96B]" title={`Abrir ${x.vista}`}>
                Abrir →
              </EnlaceVista>
            </span>
            {/* 16/12/2026 (rediseño, 2.ª vuelta, los tres jueces: «“1 con compensatorio” parte en dos líneas»): cifra corta + etiqueta pequeña + micrográfico (o su hueco) y «Abrir →»; la lectura, al ⓘ. Mismo alto en las cuatro. */}
            <span className="mt-1.5 block whitespace-nowrap font-mono text-4xl font-bold leading-none tracking-tight text-white tabular-nums">{x.cifra}</span>
            <span className="mt-1 block truncate text-xs font-semibold text-white/75" title={x.lectura}>
              {x.etiqueta}
            </span>
            <span className="mt-2 block h-[26px]">{x.serie ? <Micro serie={x.serie} media={x.media} ancho={160} alto={26} /> : null}</span>
            {x.extra ? <span className="relative z-10 mt-auto pt-2">{x.extra}</span> : null}
          </li>
        ))}
      </ol>
    </section>
  );
}
