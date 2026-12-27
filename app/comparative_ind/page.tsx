"use client";
import { PendienteFuente } from "@/components/ui/PendienteFuente";

/**
 * Comparativa con la categoría (antes «Comparativo U-21», un Power BI).
 *
 * Cada jugador del Castilla frente a los de su puesto en la categoría —los
 * sub-21, los sub-23 o todos—, con lo que recopilamos de él:
 * - la descarga de jugadores de Wyscout de TODA la categoría (edad, puesto,
 *   minutos y 86 métricas por noventa);
 * - nuestras valoraciones de partido (nota, titularidades, goles, asistencias);
 * - los seguimientos individuales.
 *
 * Tres pestañas con los mismos filtros arriba: el ranking de la plantilla, los
 * gráficos por fase del juego (una batería de preguntas como la de DATA, o dos
 * métricas a elección) y la ficha de cada uno. Pinchar en un jugador —en la
 * tabla o en un gráfico— abre su ficha.
 *
 * El modelo vive en `lib/comparativa-u21.ts` y reutiliza el de DATA
 * (`lib/data-analisis/individual.ts`), con sus reglas: percentil siempre, nada
 * de porcentajes de una acción y el portero sólo contra porteros.
 */

import { Antetitulo, nombreEnMenu } from "@/components/ui/Migas";
import Link from "next/link";
import { Fragment, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  ArrowDownRight,
  ArrowDownUp,
  ArrowUpRight,
  BarChart3,
  Loader2,
  Minus,
  ScatterChart,
  Search,
  Swords,
  UserRound,
  Users,
  X,
} from "lucide-react";

import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { COMPARADO, MEJOR, ORO, PEOR, tinta, useEscudos } from "@/components/data/graficas";
import { SelectorModoEquipo, useModoEquipo, type ModoEquipo } from "@/components/data/visual/EtiquetaEquipo";
import { FONDO_ROTULO, InterruptorNombres, colocaRotulos, type ModoRotulos } from "@/components/data/visual/InterruptorNombres";
import { usePlayers } from "@/hooks/usePlayers";
import { useOrdenRivales } from "@/hooks/useOrdenRivales";
import { ChapaJornada } from "@/components/rivals/ChapaJornada";
import type { JornadaDeEquipo } from "@/lib/rivals/orden-calendario";
import { useRatingsSeason } from "@/hooks/useRatings";
import { traeJson } from "@/lib/hojaCsv";
import { nombreVisible } from "@/lib/nombreJugador";
import { alineaSeguimiento, sinPorteros } from "@/lib/seguimiento";
import { summarizeAll } from "@/lib/ratings/compute";
import { casaNombre } from "@/lib/data-analisis/once";
import {
  aplicaA,
  esNuestro,
  gruposDe,
  MINUTOS_MINIMOS,
  METRICAS_JUGADOR,
  METRICA_JUGADOR_POR_COLUMNA,
  metricasDe,
  percentilEnPlantilla,
  PUESTOS,
  puestoDe,
  valorDe,
  volumenDelPorcentaje,
  type Puesto,
} from "@/lib/data-analisis/individual";
import type { FilaJugador, FilaPartido } from "@/lib/data-analisis/leer";
import { ajustaAPosesion, factorPosesion, posesionDe, posesionesDe, seAjustaAPosesion } from "@/lib/comparativa-posesion";
import {
  FASES,
  PREGUNTAS,
  REFERENCIAS,
  FRANJA_MINUTOS_DEFECTO,
  comparativa,
  indiceDe,
  mediana,
  CORTE_SUB21_TEXTO,
  mejoresDe,
  nubeDe,
  percentilesDe,
  puntosDe,
  referenciaDe,
  type FilaComparativa,
  type FranjaMinutos,
  type PuntoJugador,
  type Referencia,
} from "@/lib/comparativa-u21";
import { Explicativo, useTextosEntrenar, esFraseEntrenar } from "@/components/ui/textos-analisis";
import { MapaDosEjes, type PuntoMapa } from "@/components/data/visual/MapaDosEjes";
import { RadiografiaPercentiles, type CunaPercentil } from "@/components/data/visual/RadiografiaPercentiles";
import { MarcoGrafico, useTipoGrafico } from "@/components/data/visual/MarcoGrafico";
import { ComparativaOpta } from "./ComparativaOpta";
import { PerfilExtremo } from "./PerfilExtremo";
import { PorMinutos } from "./PorMinutos";
import { PerfilPivote } from "./PerfilPivote";
import { CuadranteLaterales } from "./CuadranteLaterales";
import { NueveSinGol } from "./NueveSinGol";
import { Referente } from "./Referente";
import { ConmutadorVista, useVistaAnalisis } from "@/components/ui/VistaVisual";
import { EnlacesJugador, IrAJugador, NombreJugador } from "@/components/individual/EnlacesJugador";
import { Delta, ESTADO, FilaConFundido, Heroe, InfoTip, Pastilla, Segmentos } from "@/components/ui/kit";
import { mismoJugador } from "@/lib/fichajes";
import { coma } from "@/lib/formatoNumero";
import { jugadorPedido } from "@/lib/jugador-url";

type Respuesta = { ok: boolean; jugadores?: FilaJugador[]; partidos?: FilaPartido[]; error?: string };
type RegistroSeguimiento = { ID_JUGADOR: string; NOMBRE?: string; FECHA?: string };
type Pestana = "ranking" | "graficos" | "ficha" | "cara";
type Orden = "nombre" | "edad" | "minutos" | "nota" | "indice" | "ranking" | "evolucion" | "seguimientos";

const colorIndice = (i: number | null) => (i === null ? tinta(0.2) : i >= 60 ? MEJOR : i < 45 ? PEOR : ORO);

const ordinal = (n: number) => `${n}º`;

/** Por debajo de 10 en el grupo del puesto, el ranking es tendencia (30/10/2026). */
const GRUPO_CORTO = 10;

/** «2º de 34 · empatado», «4º de 8 · tendencia». */
const textoRanking = (r: { posicion: number; de: number; empatados: number }) =>
  /* Los empates como tramo (06/11/2026): «2º-3º de 34», no «2º · empatado». */
  `${r.empatados > 0 ? `${r.posicion}º-${r.posicion + r.empatados}º` : ordinal(r.posicion)} de ${r.de}${r.de < GRUPO_CORTO ? " · tendencia" : ""}`;

/** Por debajo, el índice se marca con asterisco: muestra corta. */
const MUESTRA_CORTA = 300;

/** Entre −3 y +3 puntos de índice frente a 25/26 se lee «estable» (07/11/2026). */
const ESTABLE = 3;

const apellido = (nombre: string) => nombre.split(" ").slice(-1)[0];

const formatea = (v: number) => (Math.abs(v) >= 10 ? v.toFixed(0) : v.toFixed(2).replace(/\.?0+$/, ""));

/*
| EL ÍNDICE DE CADA UNO, EN UNA ESCALA (16/11/2026, «Visual» del ranking). Una
| fila por jugador del Castilla, ordenados de más a menos: la escala de 0 a 100
| con la raya del 50 (la media de su puesto en el grupo), su punto con el
| color del índice y, si jugó en la categoría en 25/26, un punto hueco con lo
| de entonces unido por una línea (la evolución, a la vista). La muestra corta,
| en gris. Pinchar abre su ficha.
*/
function EscalaIndices({
  filas,
  refLabel,
  onAbre,
}: {
  filas: {
    id: string;
    fichaId: string | null;
    nombre: string;
    puesto: string;
    indice: number;
    antes: number | null;
    /** 450′ o más el año pasado: su evolución cuenta (el mismo criterio que la cifra de arriba). */
    evolucionFiable: boolean;
    minutos: number;
    corta: boolean;
    ranking: string;
    /** Cuántos de su puesto entran en la comparación (por debajo de 25, tendencia). */
    comparables?: number;
  }[];
  refLabel: string;
  onAbre: (id: string) => void;
}) {
  if (!filas.length) return null;
  /* 14/12/2026 (análisis): los empatados en índice, de más a menos minutos. */
  const orden = [...filas].sort((a, b) => b.indice - a.indice || b.minutos - a.minutos);
  const firmes = orden.filter((f) => !f.corta);
  /* 27/11/2026 (fútbol, ronda 10): «por encima» es más de 50; quien está en 50 justo, en la media. */
  const arriba = firmes.filter((f) => f.indice > 50).length;
  const enMedia = firmes.filter((f) => f.indice === 50).length;
  const pocosComparables = filas.some((f) => f.comparables !== undefined && f.comparables > 0 && f.comparables < COMPARABLES_FIRMES);
  const mejor = firmes[0];
  /* 16/11/2026 (jueces): «suben» con el MISMO criterio que la cifra
     «Mejoran respecto a 25/26» (450′ o más el año pasado, más de 3 puntos);
     antes contaba otro grupo y salían 4 contra 5. */
  const suben = orden.filter((f) => f.antes !== null && f.evolucionFiable && f.indice - f.antes > ESTABLE).length;
  const cortas = orden.length - firmes.length;
  /* 05/12/2026: los índices que comparte más de uno, para marcar el empate. */
  const empatados = new Set(orden.filter((f, i) => orden.findIndex((g) => g.indice === f.indice) !== i).map((f) => f.indice));
  const titulo = [
    firmes.length
      ? `${arriba} de ${firmes.length} con ${MUESTRA_CORTA}′ o más por encima de la media de su puesto${enMedia ? ` y ${enMedia} en la media` : ""}${cortas ? ` (${cortas} más, con menos de ${MUESTRA_CORTA}′, son tendencia)` : ""}`
      : "",
    mejor ? `el más alto, ${mejor.nombre} (${mejor.indice})` : "",
    suben ? `${suben} ${suben === 1 ? "mejora" : "mejoran"} más de ${ESTABLE} puntos sobre 25/26` : "",
  ]
    .filter(Boolean)
    .join("; ");
  return (
    <section className="mt-3 rounded-2xl border border-white/10 bg-white/[0.02] p-4 sm:p-5">
      {/* 17/12/2026 (estilo visual común, los tres jueces: «titular de tres líneas»): una línea con la
          cifra y el mejor; el titular entero (tendencias y mejoras) y las bases, al ⓘ. */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <p className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#C8A96B]">Frente a su puesto · contra {refLabel.toLowerCase()}</p>
        <InfoTip etiqueta="Cómo se lee la escala de índices">
          {titulo ? `${titulo.charAt(0).toUpperCase() + titulo.slice(1)}. ` : ""}
          {orden.length} con índice esta temporada: {firmes.length} con {MUESTRA_CORTA}′ o más{cortas ? ` y ${cortas} con menos (tendencia)` : ""}. Quien no llega a los minutos mínimos no tiene índice y no entra en «Mejoran». Raya: 50, la media de su puesto; más es mejor. Punto relleno: base suficiente; hueco y discontinuo: menos de {MUESTRA_CORTA}′ (tendencia); punto gris hueco: su índice en 25/26. «=» delante del índice: empate con otro jugador de la lista (van de más a menos minutos). Al lado de cada uno, «Ir a ▾» con su ficha, seguimiento, vídeos y notas; la tabla entera, en «Detalle».
          {pocosComparables &&
            ` * tendencia: su puesto tiene menos de ${COMPARABLES_FIRMES} comparables (jugadores de su posición y edad en la categoría contra los que se mide): ${[...new Map(filas.filter((f) => f.comparables !== undefined && f.comparables > 0 && f.comparables < COMPARABLES_FIRMES).map((f) => [f.puesto, f.comparables!])).entries()].map(([p, n]) => `${p} ${n}`).join(" · ")}.`}
        </InfoTip>
      </div>
      {firmes.length > 0 && (
        <h3 className="mt-1 text-base font-semibold leading-snug text-white sm:text-lg">
          {/* 27/12/2026 (análisis, fútbol y marketing: «12 de 15 con 19 jugadores a la vista»): la base en el titular y cuántos quedan en tendencia. */}
          <span className="font-mono tabular-nums">{arriba}</span> de los <span className="font-mono tabular-nums">{firmes.length}</span> con {MUESTRA_CORTA}′ o más, por encima de la media de su puesto
          {cortas ? <>; <span className="font-mono tabular-nums">{cortas}</span> en tendencia</> : null}
        </h3>
      )}
      {/* 27/12/2026 (marketing): a 390 px el nombre va encima de la barra, y la escala 0-100 usa todo el ancho. */}
      <div className="mt-3 grid grid-cols-[minmax(0,1fr)_2.5rem_2rem] items-center gap-x-2 px-1 text-[12px] text-white/55 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)_3rem_10.5rem] sm:px-0 lg:pr-12">
        <span className="hidden sm:block" />
        <span className="relative h-3">
          {[0, 25, 50, 75, 100].map((v) => (
            <span key={v} className="absolute -translate-x-1/2 tabular-nums" style={{ left: `${v}%` }}>
              {v}
            </span>
          ))}
        </span>
        <span />
        <span />
      </div>
      {/* 27/11/2026 (marketing, ronda 9): margen a la derecha en escritorio para que el ⋮ flotante no tape los accesos. */}
      <ol className="mt-1 space-y-0.5 lg:pr-12">
        {orden.map((f) => {
          const color = f.corta ? tinta(0.4) : colorIndice(f.indice);
          return (
            <li key={f.id} className={`grid grid-cols-[minmax(0,1fr)_2rem] items-center gap-x-2 sm:grid-cols-[minmax(0,1fr)_10.5rem] ${f.corta ? "opacity-60" : ""}`}>
              {/* 27/12/2026 (marketing: «atenuar las filas en tendencia»): la fila de menos de 300′, atenuada. */}
              <button
                type="button"
                onClick={() => onAbre(f.id)}
                className="grid w-full grid-cols-[minmax(0,1fr)_2.5rem] items-center gap-x-2 gap-y-0.5 rounded-lg px-1 py-1 text-left transition hover:bg-white/[0.04] sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)_3rem]"
                title={`${f.nombre} · ${f.puesto} · índice ${f.indice} · ${f.minutos}′${f.antes !== null ? ` (25/26: ${f.antes})` : " · nuevo en la categoría"}${f.ranking ? ` · ${f.ranking}` : ""}${f.corta ? ` · menos de ${MUESTRA_CORTA}′, tendencia` : ""}`}
              >
                <span className="col-span-2 min-w-0 text-[13px] text-white/85 max-sm:flex max-sm:items-baseline max-sm:gap-1.5 sm:col-span-1">
                  <span className="block truncate">{f.nombre}</span>
                  {/* 06/12/2026 (marketing): sólo puesto y minutos; el puesto en la lista de su grupo, al pasar el ratón. */}
                  <span className="text-[12px] text-white/65">
                    {f.puesto} · {f.minutos}′
                  </span>
                  {/* 17/11/2026 (ronda 20, jueces): «tendencia» dentro de cada puesto corto, en su fila. */}
                  {/* 27/11/2026 (fútbol, ronda 9): con su espacio y con el porqué, para no
                      confundirla con la tendencia por menos de 300′. */}
                  {/* 27/11/2026 (marketing y análisis, ronda 10): una marca, «*», con la regla
                      en la leyenda (antes el rótulo largo se repetía en media lista) y el
                      punto con anillo discontinuo. */}
                  {f.comparables !== undefined && f.comparables > 0 && f.comparables < COMPARABLES_FIRMES && (
                    <span className="ml-1 font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)]" title={`Tendencia: su puesto tiene ${f.comparables} comparables (menos de ${COMPARABLES_FIRMES})`}>
                      {/* 30/11/2026 (jueces): «* tendencia · 24 comparables» se repetía en 16 de 19 filas; en la fila, sólo el asterisco; la cuenta, una vez por puesto en la leyenda. */}
                      *
                    </span>
                  )}
                </span>
                <span className="relative block h-5">
                  <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2" style={{ background: tinta(0.12) }} />
                  <span className="absolute top-0 h-5 w-px" style={{ left: "50%", background: tinta(0.35) }} />
                  {f.antes !== null && (
                    <>
                      <span
                        className="absolute top-1/2 h-0.5 -translate-y-1/2"
                        style={{ left: `${Math.min(f.antes, f.indice)}%`, width: `${Math.abs(f.indice - f.antes)}%`, background: tinta(0.3) }}
                      />
                      <span className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2" style={{ left: `${f.antes}%`, borderColor: tinta(0.45) }} />
                    </>
                  )}
                  {/* 16/11/2026 (jueces): la tendencia (menos de 300′), con punto hueco y discontinuo.
                      14/12/2026 (análisis y marketing): un solo código, hueco = menos de 300′
                      (anillo discontinuo del color de su índice, sobre fondo), relleno = base
                      suficiente. El puesto con pocos comparables ya lo marca el «*» de la fila. */}
                  <span
                    className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
                    style={
                      f.corta
                        ? { left: `${f.indice}%`, border: `2px dashed ${colorIndice(f.indice)}`, background: "var(--background, #0B0F14)", opacity: 0.85 }
                        : { left: `${f.indice}%`, background: color }
                    }
                  />
                </span>
                {/* 05/12/2026 (análisis): el empate en índice, con «=» delante. */}
                {/* 17/12/2026 (estilo visual común, regla 5): la cifra en tinta; el color, en el punto. */}
                <span className={`text-right font-mono text-[13px] font-semibold tabular-nums ${f.corta ? "text-white/55" : "text-white"}`} title={empatados.has(f.indice) ? `Empatado en ${f.indice} con otro de la lista` : undefined}>
                  {empatados.has(f.indice) ? "=" : ""}{f.indice}
                </span>
              </button>
              {f.fichaId ? (
                <>
                {/* 27/12/2026 (fútbol: «“Ir a ▾” desaparece en el móvil»): en el móvil, un «⋯» de 32 px con los mismos destinos. */}
                <span className="inline-flex h-8 w-8 items-center justify-center sm:hidden">
                  <IrAJugador jugador={{ id: f.fichaId, nombre: f.nombre }} destinos={["ficha", "valoraciones", "videos", "seguimiento"]} boton={<span aria-hidden>⋯</span>} />
                </span>
                <span className="hidden sm:inline-flex">
                <IrAJugador
                  jugador={{ id: f.fichaId, nombre: f.nombre }}
                  /* 28/11/2026 (análisis y marketing, estilo): la fila ya abre la ficha;
                     a la vista, los vídeos, y el resto en «Más» (antes, cuatro iconos).
                     05/12/2026 (análisis y marketing): a la vista, su ficha, su
                     seguimiento y sus vídeos, con él ya elegido; sus notas, en «Más». */
                  /* 06/12/2026 (marketing): sólo la ficha a la vista; el resto, en «Más». */
                  /* 17/12/2026 (estilo visual común): un solo «Ir a ▾». */
                  destinos={["ficha", "seguimiento", "videos", "valoraciones"]}
                />
                </span>
                </>
              ) : (
                <span />
              )}
            </li>
          );
        })}
      </ol>
      <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-white/60">
        <span className="inline-flex items-center gap-1.5"><i className="inline-block h-3 w-3 rounded-full" style={{ background: MEJOR }} />60 o más</span>
        <span className="inline-flex items-center gap-1.5"><i className="inline-block h-3 w-3 rounded-full" style={{ background: ORO }} />45 a 59</span>
        <span className="inline-flex items-center gap-1.5"><i className="inline-block h-3 w-3 rounded-full" style={{ background: PEOR }} />menos de 45</span>
        <span className="inline-flex items-center gap-1.5"><i className="inline-block h-2.5 w-2.5 rounded-full border-2" style={{ borderColor: tinta(0.45) }} />25/26</span>
        {/* 27/12/2026 (análisis y marketing: «la leyenda no explica el punto discontinuo, el * ni el =»). */}
        {cortas > 0 && <span className="inline-flex items-center gap-1.5"><i className="inline-block h-3 w-3 rounded-full border-2 border-dashed" style={{ borderColor: tinta(0.6) }} />anillo discontinuo: menos de {MUESTRA_CORTA}′</span>}
        {pocosComparables && <span className="inline-flex items-center gap-1.5"><b className="font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)]">*</b>puesto con menos de {COMPARABLES_FIRMES} comparables</span>}
        {empatados.size > 0 && <span className="inline-flex items-center gap-1.5"><b className="font-mono font-semibold text-white/80">=</b>empate</span>}
      </p>
    </section>
  );
}

function Barra({ valor, color }: { valor: number; color: string }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
      <div className="h-full rounded-full" style={{ width: `${Math.max(2, Math.min(100, valor))}%`, background: color }} />
    </div>
  );
}

function Foto({ src, nombre, size = 36 }: { src?: string; nombre: string; size?: number }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element -- recortes propios, ya optimizados
    <img src={src} alt={nombre} width={size} height={size} className="shrink-0 rounded-full bg-white/5 object-cover object-top" style={{ width: size, height: size }} />
  ) : (
    /* 30/10/2026: iniciales en círculo dorado, como el resto de la app. */
    <span
      className="flex shrink-0 items-center justify-center rounded-full border border-[#C8A96B]/40 bg-[#C8A96B]/10 text-[11px] font-semibold text-[#C8A96B]"
      style={{ width: size, height: size }}
    >
      {nombre
        .replace(/\./g, " ")
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((p) => p.charAt(0).toUpperCase())
        .join("")}
    </span>
  );
}

function Chip({ activo, onClick, children, fuerte }: { activo: boolean; onClick: () => void; children: React.ReactNode; fuerte?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      className={`rounded-full border px-3 py-1.5 text-xs transition ${
        activo
          ? fuerte
            ? "border-[#C8A96B] bg-[#C8A96B]/15 font-medium text-[#C8A96B]"
            : "border-white/40 bg-white/10 text-white"
          : "border-white/10 text-white/55 hover:border-white/25"
      }`}
    >
      {children}
    </button>
  );
}

/* ------------------------------------------------------------------ */
/*  AJUSTE A LA POSESIÓN (13/11/2026)                                  */
/* ------------------------------------------------------------------ */

const pct = (v: number) => `${v.toFixed(0)} %`;
const dec = (v: number) => v.toFixed(2).replace(".", ",");

/**
 * El interruptor «ajustar a la posesión». Va en el ranking, en la fase
 * defensiva de los gráficos y en la ficha; los tres comparten el estado.
 */
function InterruptorPosesion({
  activo,
  onCambia,
  disponible,
  posesionCastilla,
  equiposSinDato,
}: {
  activo: boolean;
  onCambia: (v: boolean) => void;
  disponible: boolean;
  posesionCastilla: number | null;
  equiposSinDato: number;
}) {
  if (!disponible) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      <Chip activo={activo} onClick={() => onCambia(!activo)} fuerte>
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden
            className={`relative inline-block h-3 w-5 rounded-full transition ${activo ? "bg-[#C8A96B]" : "bg-white/20"}`}
          >
            <span className={`absolute top-0.5 h-2 w-2 rounded-full bg-white transition-all ${activo ? "left-[10px]" : "left-0.5"}`} />
          </span>
          Ajustar a la posesión
        </span>
      </Chip>
      {/* 27/12/2026 (marketing: «el párrafo del interruptor va antes del dato»): al ⓘ. */}
      <InfoTip etiqueta="Qué hace «Ajustar a la posesión»">
        {activo
          ? `Sin balón por 90 × 50 / (100 − posesión de su equipo)${posesionCastilla !== null ? ` · Castilla ${pct(posesionCastilla)}: ×${dec(factorPosesion(posesionCastilla))}` : ""}${equiposSinDato ? ` · ${equiposSinDato} equipos sin posesión en Wyscout, sin ajustar` : ""}`
          : "Intercepciones, entradas, duelos y acciones defensivas como si cada equipo tuviera el 50 % del balón."}
      </InfoTip>
    </div>
  );
}

/** En la ficha, con el interruptor puesto: la cifra de Wyscout y la ajustada, y sus dos percentiles. */
function DosCifrasPosesion({ fila, bruta, posesion }: { fila: FilaComparativa; bruta: FilaComparativa; posesion: number | null }) {
  const filas = fila.percentiles
    .filter((p) => seAjustaAPosesion(p.metrica.columna))
    .map((p) => ({ ajustada: p, cruda: bruta.percentiles.find((b) => b.metrica.columna === p.metrica.columna) ?? null }));
  if (filas.length === 0) return null;
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 xl:col-span-3">
      <p className="text-sm font-semibold">Sin balón, ajustado a la posesión</p>
      <p className="mt-1 text-[11px] text-white/45">
        {posesion !== null
          ? `Su equipo tiene de media el ${pct(posesion)} del balón: cada cifra se multiplica por ${dec(factorPosesion(posesion))}. Los rivales de su puesto, con la posesión del suyo.`
          : "Su equipo no tiene posesión en la descarga de partidos: su cifra no cambia; la de los demás, sí."}
        {bruta.indice !== null && fila.indice !== null ? ` Índice: ${bruta.indice} sin ajustar → ${fila.indice} ajustado.` : ""}
      </p>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[420px] text-xs">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wider text-white/40">
              <th className="py-1.5 pr-2 font-medium">Métrica /90</th>
              <th className="px-2 py-1.5 text-right font-medium">Wyscout</th>
              <th className="px-2 py-1.5 text-right font-medium">Ajustada</th>
              <th className="px-2 py-1.5 text-right font-medium">Percentil</th>
            </tr>
          </thead>
          <tbody>
            {filas.map(({ ajustada, cruda }) => {
              const salto = cruda ? ajustada.percentil - cruda.percentil : 0;
              return (
                <tr key={ajustada.metrica.columna} className="border-t border-white/[0.06]" title={ajustada.metrica.comoLeer}>
                  <td className="py-1.5 pr-2 text-white/80">{ajustada.metrica.nombre}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums text-white/55">{cruda ? dec(cruda.valor) : dec(ajustada.valor)}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums text-white/85">{dec(ajustada.valor)}</td>
                  <td className="px-2 py-1.5 text-right tabular-nums">
                    {cruda ? <span className="text-white/45">P{cruda.percentil} → </span> : null}
                    <b style={{ color: salto > 0 ? MEJOR : salto < 0 ? PEOR : tinta(0.85) }}>P{ajustada.percentil}</b>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ?jugador=NOMBRE (16/11/2026): desde la ficha, las Valoraciones o el
   Dashboard se llega con el jugador ya elegido. Se lee sin useSearchParams
   (no pide Suspense) y sin setState en un efecto. */
const sinSuscripcion = () => () => {};
/* 01/12/2026: también ?nombre= (lib/jugador-url.ts). */
const jugadorDeLaUrl = () => jugadorPedido(window.location.search).nombre || null;
/* ?pestana=graficos (23/11/2026): el enlace «Ver lo nuevo» de las ideas de X abre la pestaña donde está. */
const pestanaDeLaUrl = () => new URLSearchParams(window.location.search).get("pestana");
const PESTANAS_URL: readonly string[] = ["ranking", "graficos", "ficha", "cara"];

/* Comparables por puesto: por debajo, el puesto se lee como tendencia. */
const COMPARABLES_FIRMES = 25;

/*
| QUÉ ENTRENAMOS, EN CONCRETO (16/11/2026, jueces): «una tarea con acierto en
| largo %» no es una tarea. Por la métrica que cae, una consigna de campo con
| algo que contar. Si no hay una escrita, se queda la frase general.
*/
const TAREA_POR_METRICA: { patron: RegExp; tarea: string }[] = [
  { patron: /largo/i, tarea: "salida en largo a la espalda del lateral rival; contar envíos acertados de cada 10" },
  { patron: /aére|cabeza/i, tarea: "duelos aéreos en centros laterales y despejes; contar los ganados de cada 10" },
  /* 27/11/2026 (fútbol, ronda 9): cada tarea cuenta la misma acción que su
     métrica. «Conducciones progresivas» caía en la de pases y se contaban
     pases que rompen línea: la conducción va antes y cuenta conducciones. */
  { patron: /conducc|carreras? progresiv/i, tarea: "recepción en banda o entre líneas y conducción hacia dentro ante un defensor; contar conducciones progresivas (10 m o más hacia portería) de cada 10 recepciones" },
  { patron: /regate|1c1|uno contra uno/i, tarea: "1c1 ofensivo en carril con portería pequeña; contar regates completados de cada 10 intentos" },
  { patron: /progresiv|hacia adelante|último tercio|entre líneas/i, tarea: "rondo de salida con pase entre líneas al pivote o al interior; contar pases progresivos acertados de cada 10" },
  /* 17/11/2026 (ronda 19): «acciones defensivas» se quedaba sin tarea («una acción sobre…»). */
  { patron: /acciones defens|defensivas? (realiz|con éxito|ganad)/i, tarea: "4c4+2 en zona media con presión tras pérdida en 5″; contar acciones defensivas ganadas (entradas, interceptaciones y duelos) por serie de 4′" },
  { patron: /intercep|recuper/i, tarea: "4c4+2 con lectura de la línea de pase; contar interceptaciones por serie" },
  { patron: /duelos? defens|entradas/i, tarea: "1c1 defensivo en carril con orientación a banda; contar duelos ganados de cada 10" },
  { patron: /centro/i, tarea: "centro tras desborde o pared en banda; contar centros que encuentran rematador de cada 10" },
  { patron: /pase|precisi/i, tarea: "posesión 5c5+3 a dos toques; contar pases acertados de cada 20" },
];
const tareaPara = (metrica: string) => TAREA_POR_METRICA.find((t) => t.patron.test(metrica))?.tarea ?? null;

/* Métricas que no son de su puesto: no se nombran como «lo que más cae». */
const AJENAS_AL_PUESTO: Partial<Record<Puesto, RegExp>> = {
  CEN: /remate|gol|xg|regate|centro/i,
  POR: /remate|gol|xg|regate|centro|conducc/i,
};

export default function ComparativaCategoria() {
  /* 13/12/2026: «Qué entrenamos», sólo con el interruptor de Ajustes encendido. */
  const verEntrenar = useTextosEntrenar();
  const { players } = usePlayers();
  const { season } = useRatingsSeason();
  /* 30/11/2026 (Escudo · Nombre · Ambos): en «Nombre» no sale ningún escudo en la pantalla. */
  const escudoBase = useEscudos();
  const [modoEquipo] = useModoEquipo();
  const escudoDe = useMemo(() => (equipo: string) => (modoEquipo === "nombre" ? null : escudoBase(equipo)), [escudoBase, modoEquipo]);
  /* Los equipos por calendario y con su jornada: los de nuestro grupo
     delante, en el orden en que tocan; los del otro grupo detrás, por nombre. */
  const { ordena, jornadaDe } = useOrdenRivales();

  const [datos, setDatos] = useState<Respuesta | null>(null);
  const [seguimientos, setSeguimientos] = useState<RegistroSeguimiento[]>([]);
  const [ref, setRef] = useState<Referencia>("u21");
  const [filtroPuesto, setFiltroPuesto] = useState<Puesto | "todos">("todos");
  const jugadorPedido = useSyncExternalStore(sinSuscripcion, jugadorDeLaUrl, () => null);
  const [pestanaElegida, setPestana] = useState<Pestana | null>(null);
  /* Con ?jugador= se abre su ficha; luego manda lo que se pinche. */
  const pestanaPedida = useSyncExternalStore(sinSuscripcion, pestanaDeLaUrl, () => null);
  const pestana: Pestana =
    pestanaElegida ?? (jugadorPedido ? "ficha" : pestanaPedida && PESTANAS_URL.includes(pestanaPedida) ? (pestanaPedida as Pestana) : "ranking");
  /* Visual / Detalle del ranking (16/11/2026, petición del analista): Visual, el índice de cada uno en una escala con su punto de 25/26; Detalle, la tabla de siempre. */
  const [vistaRanking, setVistaRanking] = useVistaAnalisis("comparativa-ranking");
  const rankingVisual = vistaRanking === "visual";
  const [elegido, setElegido] = useState<string | null>(null);
  const [orden, setOrden] = useState<{ por: Orden; desc: boolean }>({ por: "indice", desc: true });
  /* 09/11/2026: la misma comparativa con Opta y con sus temporadas pasadas. */
  const [fuente, setFuente] = useState<"wyscout" | "opta">("wyscout");
  /* 13/11/2026: las cifras sin balón llevadas a una posesión del 50 % (lib/comparativa-posesion.ts). */
  const [ajustado, setAjustado] = useState(false);
  /* 25/11/2026 (idea de X): «minutos parecidos», de 0,5 a 2 veces sus minutos, ajustable. */
  const [franjaActiva, setFranjaActiva] = useState(false);
  const [franjaDesde, setFranjaDesde] = useState(FRANJA_MINUTOS_DEFECTO.desde);
  const [franjaHasta, setFranjaHasta] = useState(FRANJA_MINUTOS_DEFECTO.hasta);
  const franja: FranjaMinutos | null = useMemo(() => {
    if (!franjaActiva) return null;
    const desde = Number.isFinite(franjaDesde) && franjaDesde >= 0 ? franjaDesde : FRANJA_MINUTOS_DEFECTO.desde;
    const hasta = Number.isFinite(franjaHasta) && franjaHasta >= desde ? franjaHasta : Math.max(desde, FRANJA_MINUTOS_DEFECTO.hasta);
    return { desde, hasta };
  }, [franjaActiva, franjaDesde, franjaHasta]);

  /* Subirlo relanza la lectura: el botón «Reintentar» del aviso de error. */
  const [intento, setIntento] = useState(0);

  useEffect(() => {
    const control = new AbortController();
    /* Con la copia del aparato (traeJson) los datos de la última vez salen al
       instante y se renuevan por detrás; y si ni siquiera hay copia, a los 25 s
       se deja de esperar y se ofrece «Reintentar» en vez de un «Cargando…»
       sin fin (el Apps Script en frío tarda 30-70 s). */
    const espera = new Promise<never>((_, falla) => {
      const reloj = setTimeout(() => falla(new Error("tarda")), 25_000);
      control.signal.addEventListener("abort", () => clearTimeout(reloj));
    });
    Promise.race([traeJson<Respuesta>("/api/data-analisis", { forzar: intento > 0 }), espera])
      .then((r) => {
        if (!control.signal.aborted) setDatos(r);
      })
      .catch((e: unknown) => {
        if (control.signal.aborted) return;
        setDatos({
          ok: false,
          error:
            e instanceof Error && e.message === "tarda"
              ? "Los datos de la categoría tardan más de lo normal en llegar."
              : "No se han podido leer los datos.",
        });
      });
    traeJson<unknown>("/api/rivals?action=seguimiento")
      .then((d) => setSeguimientos(Array.isArray(d) ? (d as RegistroSeguimiento[]) : []))
      .catch(() => setSeguimientos([]));
    return () => control.abort();
  }, [intento]);

  const reintenta = () => {
    setDatos(null);
    setIntento((n) => n + 1);
  };

  const jugadoresBase = useMemo(() => datos?.jugadores ?? [], [datos]);
  const posesiones = useMemo(() => posesionesDe(datos?.partidos ?? []), [datos]);
  const ajuste = useMemo(
    () => (ajustado && jugadoresBase.length ? ajustaAPosesion(jugadoresBase, posesiones) : null),
    [ajustado, jugadoresBase, posesiones],
  );
  /* Con el interruptor, TODO (percentiles, índice, ranking, gráficos) se calcula con la cifra ajustada. */
  const jugadores = ajuste?.jugadores ?? jugadoresBase;
  const filas = useMemo(() => (jugadores.length ? comparativa(jugadores, ref, franja) : []), [jugadores, ref, franja]);
  /* Las mismas filas sin ajustar, para que la ficha enseñe las dos cifras. */
  const filasBrutas = useMemo(
    () => (ajuste && jugadoresBase.length ? comparativa(jugadoresBase, ref, franja) : null),
    [ajuste, jugadoresBase, ref, franja],
  );
  const hayPosesion = posesiones.actual.size > 0;
  const posesionCastilla = useMemo(() => {
    const nuestro = jugadoresBase.find((j) => esNuestro(j) && j.temporada === "actual");
    return nuestro ? posesionDe(nuestro, posesiones) : null;
  }, [jugadoresBase, posesiones]);
  const interruptorPosesion = (
    <InterruptorPosesion
      activo={ajustado}
      onCambia={setAjustado}
      disponible={hayPosesion}
      posesionCastilla={posesionCastilla}
      equiposSinDato={ajuste?.equiposSinDato.length ?? 0}
    />
  );

  /*
  | De la fila de Wyscout a la ficha de la plantilla (foto, ID para
  | valoraciones y seguimientos). Contra la plantilla ENTERA —Alexis juega con
  | nosotros sin licencia nuestra— y por cuatro caminos, porque la hoja no
  | siempre escribe el nombre completo: nombre, apodo, inicial y apellido
  | («S. Martínez») y nombre de pila cuando no hay otro igual («Roberto»).
  */
  const fichaDe = useMemo(() => {
    const limpio = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
    return (fila: FilaJugador) =>
      casaNombre(fila.jugador, players, (p) => p.nombre) ??
      casaNombre(fila.jugador, players, (p) => p.apodo ?? "") ??
      (() => {
        const inicial = limpio(fila.jugador).match(/^(\p{L})\.\s*(.+)$/u);
        if (inicial) {
          const suyos = players.filter((p) => {
            const n = limpio(p.nombre);
            return n.startsWith(inicial[1]) && n.endsWith(inicial[2]);
          });
          if (suyos.length === 1) return suyos[0];
        }
        const pila = limpio(fila.jugador).split(/\s+/)[0];
        const suyos = players.filter((p) => limpio(p.nombre) === pila || limpio(p.apodo ?? "") === pila);
        return suyos.length === 1 ? suyos[0] : null;
      })();
  }, [players]);

  const nombreDeFila = useMemo(() => (j: FilaJugador) => nombreVisible(fichaDe(j)?.nombre ?? j.jugador), [fichaDe]);

  const resumenes = useMemo(() => summarizeAll(season), [season]);

  const cuentaSeguimientos = useMemo(() => {
    const m = new Map<string, { n: number; ultima: string }>();
    /* 16/11/2026: los porteros llevan un registro independiente y no se cuentan. */
    for (const s of sinPorteros(alineaSeguimiento(seguimientos, players), players)) {
      const previo = m.get(s.ID_JUGADOR) ?? { n: 0, ultima: "" };
      const fecha = String(s.FECHA ?? "").slice(0, 10);
      m.set(s.ID_JUGADOR, { n: previo.n + 1, ultima: fecha > previo.ultima ? fecha : previo.ultima });
    }
    return m;
  }, [seguimientos, players]);

  /* Desde cuándo cuenta la columna de seguimientos: el registro más antiguo. */
  const desdeSeguimientos = useMemo(() => {
    const fechas = sinPorteros(alineaSeguimiento(seguimientos, players), players)
      .map((s) => String(s.FECHA ?? "").slice(0, 10))
      .filter((f) => /^\d{4}-\d{2}-\d{2}$/.test(f))
      .sort();
    return fechas[0] ? fechas[0].split("-").reverse().join("/") : "";
  }, [seguimientos, players]);

  /* Todo lo nuestro de cada fila, resuelto una vez: la tabla ordena por ello. */
  const conFicha = useMemo(
    () =>
      filas.map((f) => {
        const ficha = fichaDe(f.jugador);
        const nota = ficha ? resumenes.get(ficha.id) : undefined;
        const seg = ficha ? cuentaSeguimientos.get(ficha.id) : undefined;
        return { f, ficha, nota, seg };
      }),
    [filas, fichaDe, resumenes, cuentaSeguimientos],
  );

  const visibles = useMemo(() => {
    const valor = (x: (typeof conFicha)[number]): number | string => {
      switch (orden.por) {
        case "nombre": return x.ficha?.nombre ?? x.f.jugador.jugador;
        case "edad": return x.f.jugador.edad;
        case "minutos": return x.f.jugador.minutos;
        case "nota": return x.nota?.played ? x.nota.avg : -1;
        case "indice": return x.f.indice ?? -1;
        case "ranking": return x.f.ranking ? -x.f.ranking.posicion / x.f.ranking.de : -99;
        case "evolucion": return x.f.evolucion?.salto ?? -99;
        case "seguimientos": return x.seg?.n ?? 0;
      }
    };
    return conFicha
      .filter((x) => filtroPuesto === "todos" || x.f.puesto === filtroPuesto)
      .sort((a, b) => {
        const va = valor(a);
        const vb = valor(b);
        const c = typeof va === "string" ? va.localeCompare(String(vb), "es") : va - (vb as number);
        return orden.desc ? -c : c;
      });
  }, [conFicha, filtroPuesto, orden]);

  /* La tabla sólo lleva a quien tiene índice; los de pocos minutos van en una
     línea al pie, sin filas con guiones. */
  const comparables = useMemo(() => visibles.filter((x) => x.f.indice !== null), [visibles]);
  /* Menos de 300′: el índice vale, pero con muestra corta (asterisco y atenuado). */
  const cortos = comparables.some((x) => x.f.jugador.minutos < MUESTRA_CORTA);
  const pocosMinutos = useMemo(
    () => visibles.filter((x) => x.f.indice === null).map((x) => x.ficha?.nombre || x.f.jugador.jugador),
    [visibles],
  );

  const sinFicha = useMemo(
    () => comparables.filter((x) => !x.ficha).map((x) => nombreVisible(x.f.jugador.jugador)),
    [comparables],
  );

  /*
  | Lectura que se calcula sola con lo que hay en la tabla. 16/11/2026
  | (jueces): cada tarjeta es titular + dato + qué hacemos, en dos líneas; el
  | porqué largo va plegado en «Por qué».
  */
  const lectura = useMemo(() => {
    const frases: {
      titulo: string;
      dato: string;
      accion?: string;
      mas?: string;
      tono: "bien" | "mal" | "ojo" | "tendencia";
      abre?: string[];
    }[] = [];
    /* La lectura sólo nombra a quien está en nuestra plantilla. */
    const propios = comparables.filter((x) => x.ficha);
    const nombre = (x: (typeof comparables)[number]) => x.ficha?.nombre || x.f.jugador.jugador;

    const primeros = propios.filter((x) => x.f.ranking?.posicion === 1 && x.f.ranking.de > 1);
    if (primeros.length)
      frases.push({
        titulo: "Los mejores de su puesto",
        /* 08/11/2026: cada uno con contra cuántos se compara. */
        dato: `${primeros.map((x) => `${nombre(x)} (1º de ${x.f.ranking?.de}${(x.f.ranking?.de ?? 0) < GRUPO_CORTO ? " · tendencia" : ""})`).join(", ")}.`,
        tono: "bien",
        abre: primeros.map((x) => x.f.jugador.jugador),
      });

    const baja = propios
      .filter((x) => x.f.evolucion?.fiable && x.f.evolucion.salto < -ESTABLE)
      .sort((a, b) => (a.f.evolucion?.salto ?? 0) - (b.f.evolucion?.salto ?? 0))[0];
    if (baja?.f.evolucion) {
      /* 10/11/2026: con la base de las dos temporadas, las métricas que más
         caen y el qué entrenamos. 16/11/2026: sin las métricas ajenas a su
         puesto (los remates de un central) y con una tarea de campo. */
      const ajenas = AJENAS_AL_PUESTO[baja.f.puesto];
      const peores = baja.f.evolucion.peores.filter((m) => !ajenas || !ajenas.test(m.nombre));
      const primera = peores[0];
      const tarea = primera ? tareaPara(primera.nombre) : null;
      frases.push({
        titulo: `Baja respecto a 25/26: ${nombre(baja)}`,
        /* 27/12/2026 (marketing: «no dice qué hacemos»): la métrica que más cae, a la vista. */
        dato: `${String(baja.f.evolucion.salto).replace("-", "−")} pts de índice${primera ? ` · lo que más cae: ${primera.nombre.toLowerCase()} (percentil ${primera.percentilAntes} → ${primera.percentilAhora})` : ""} · ${baja.f.evolucion.minutosAhora.toLocaleString("es-ES")}′ este año, ${baja.f.evolucion.minutosAntes.toLocaleString("es-ES")}′ el pasado${baja.f.evolucion.minutosAhora < 450 ? " (tendencia)" : ""}`,
        accion: primera
          ? `Qué entrenamos: ${tarea ?? `una tarea de ${primera.nombre.toLowerCase()}`}; objetivo, volver al percentil ${primera.percentilAntes} en ${primera.nombre.toLowerCase()}.`
          : "Qué hacemos: revisar con él qué ha cambiado (puesto, minutos o rol).",
        mas: peores.length
          ? `Lo que más cae: ${peores.map((m) => `${m.nombre.toLowerCase()} (percentil ${m.percentilAntes} → ${m.percentilAhora})`).join(" y ")}. Cada año, contra su categoría.`
          : undefined,
        tono: "mal",
        abre: [baja.f.jugador.jugador],
      });
    }

    /* 30/10/2026: todos los desajustes (antes sólo el primero) y qué hacer con cada uno. */
    const desajustes = propios.filter(
      /* Con menos de ${MUESTRA_CORTA}′ en Wyscout no se saca lectura: sería tendencia. */
      (x) => x.f.jugador.minutos >= MUESTRA_CORTA && x.nota && x.nota.played >= 3 && ((x.nota.avg >= 7 && (x.f.indice ?? 0) < 50) || (x.nota.avg < 6 && (x.f.indice ?? 0) >= 60)),
    );
    /* 07/11/2026 (jueces): el «qué hacemos» sale de la métrica del índice que
       más se separa de la nota, no una frase común para todos. */
    for (const d of desajustes.slice(0, 3)) {
      if (!d.nota) continue;
      const notaAlta = d.nota.avg >= 7;
      const porPercentil = [...d.f.percentiles].sort((a, b) => a.percentil - b.percentil);
      const peor = porPercentil[0];
      const mejor = porPercentil[porPercentil.length - 1];
      const puesto = PUESTOS.find((p) => p.key === d.f.puesto)?.label.toLowerCase() ?? "su puesto";
      /* 08/11/2026: «p98» era jerga; se escribe entero. */
      const p = (x: { percentil: number }) => `percentil ${Math.round(x.percentil)}: supera al ${Math.round(x.percentil)} % de los ${puesto} comparados`;
      const corto = (d.f.ranking?.de ?? 0) < GRUPO_CORTO;
      /* 27/11/2026 (marketing, ronda 9): la base de cada tarjeta, con sus minutos y sus comparables. */
      const dato = `${d.nota.avg.toFixed(1).replace(".", ",")} de nota (${d.nota.played} partidos) · ${d.f.indice} de índice${d.f.ranking ? ` (${textoRanking(d.f.ranking).replace(" · tendencia", "")})` : ""} · ${d.f.jugador.minutos.toLocaleString("es-ES")}′ en Wyscout${d.f.ranking ? ` · contra ${d.f.ranking.de} ${puesto}` : ""}`;
      const tarea = peor ? tareaPara(peor.metrica.nombre) : null;
      /* Con un grupo corto no se concluye: la tarjeta dice que es tendencia y qué se mira antes de decidir (Mestre mezclaba las dos cosas). */
      const accion = corto
        ? `Qué hacemos: con sólo ${d.f.ranking?.de ?? 0} comparables no es diagnóstico; ver en vídeo 3 acciones suyas de ${peor ? peor.metrica.nombre.toLowerCase() : "su puesto"} y apuntar lo que se vea en su seguimiento.`
        : notaAlta
        ? `Qué hacemos: ver con él 3 acciones de ${peor ? peor.metrica.nombre.toLowerCase() : "esa fase"} y decidir si es carencia o el rol que le damos.`
        : peor && peor !== mejor
          ? `Qué hacemos con ${peor.metrica.nombre.toLowerCase()} (Wyscout): ${tarea ?? "una tarea de su puesto donde se repita esa acción; contar las logradas de cada 10"}; objetivo, acercarlo al percentil 50 (hoy ${Math.round(peor.percentil)}).`
          : "Qué hacemos: contrastar en vídeo si su índice es lo que le pedimos en su puesto.";
      const mas = notaAlta
        ? `Le baja el índice ${peor ? `${peor.metrica.nombre.toLowerCase()} (${p(peor)})` : "su perfil en Wyscout"}. Lo que se decida se apunta en su seguimiento.`
        : `Su índice se sostiene en ${mejor ? `${mejor.metrica.nombre.toLowerCase()} (${p(mejor)})` : "sus números de Wyscout"}: contrastar en vídeo si eso es lo que le pedimos en su puesto.`;
      /* 08/11/2026 (jueces): con un grupo corto (8 porteros) no es alerta, es tendencia en gris. */
      frases.push({
        /* 10/11/2026: el titular dice quién y qué pasa, con las dos cifras. */
        titulo: corto
          ? `${nombre(d)} · índice ${(d.f.indice ?? 0) < 50 ? "bajo" : "alto"} frente a ${d.f.ranking?.de} ${puesto} (tendencia)`
          : `${nombre(d)}: ${d.nota.avg.toFixed(1).replace(".", ",")} de nota y ${d.f.indice} de índice no cuadran`,
        tono: corto ? "tendencia" : "ojo",
        dato,
        accion,
        mas,
        abre: [d.f.jugador.jugador],
      });
    }

    return frases;
  }, [comparables]);

  /*
  | El jugador abierto obedece a los filtros de arriba (06/10/2026): antes, con
  | uno ya elegido, cambiar el puesto no hacía nada en la ficha. Si el elegido
  | no es del puesto filtrado, se abre el primero que sí lo es.
  */
  const elegidoPorUrl = useMemo(() => {
    if (!jugadorPedido) return null;
    const suyo = conFicha.find(
      (x) => mismoJugador(x.ficha?.nombre ?? "", jugadorPedido) || mismoJugador(x.f.jugador.jugador, jugadorPedido),
    );
    return suyo?.f.jugador.jugador ?? null;
  }, [conFicha, jugadorPedido]);
  const elegidoEfectivo = elegido ?? elegidoPorUrl;
  const activo = visibles.find((x) => x.f.jugador.jugador === elegidoEfectivo) ?? visibles[0] ?? null;

  /* Los equipos de la categoría, para compararse con los suyos. */
  const [equiposSel, setEquiposSel] = useState<string[]>([]);
  const equipos = useMemo(
    () =>
      ordena(
        [...new Set(jugadores.filter((j) => j.temporada === "actual" && !esNuestro(j)).map((j) => j.equipo))].filter(Boolean),
        (e) => e,
      ),
    [jugadores, ordena],
  );

  const abreFicha = (nombre: string) => {
    const suyo = conFicha.find((x) => x.f.jugador.jugador === nombre);
    if (suyo && filtroPuesto !== "todos" && suyo.f.puesto !== filtroPuesto) setFiltroPuesto(suyo.f.puesto);
    setElegido(nombre);
    setPestana("ficha");
  };

  const refLabel = REFERENCIAS.find((r) => r.key === ref)?.label ?? "";
  const cargando = datos === null;

  const kpis = useMemo(() => {
    const conIndice = filas.filter((f) => f.indice !== null);
    return {
      comparados: conIndice.length,
      top3: filas.filter((f) => f.ranking && f.ranking.posicion <= 3).length,
      /* 27/11/2026 (análisis, ronda 10): cuántos de esos están empatados en índice. */
      top3Empate: filas.filter((f) => f.ranking && f.ranking.posicion <= 3 && f.ranking.empatados > 0).length,
      media: conIndice.length ? Math.round(conIndice.reduce((s, f) => s + (f.indice ?? 0), 0) / conIndice.length) : null,
      /* 17/11/2026 (ronda 19): sólo quien tiene índice esta temporada (salía
         A. Pérez, sin índice, y la tarjeta decía 5 contra 4 del gráfico). */
      mejoran: filas.filter((f) => f.indice !== null && f.evolucion?.fiable && f.evolucion.salto > ESTABLE).length,
      /* La base de «Mejoran» (27/11/2026, ronda 9): los que tienen muestra fiable del año pasado. */
      conAnoPasado: filas.filter((f) => f.indice !== null && f.evolucion?.fiable).length,
      /* 16/11/2026 (jueces): quiénes son, con su cambio y su base. */
      quienesMejoran: conFicha
        .filter((x) => x.f.indice !== null && x.f.evolucion?.fiable && x.f.evolucion.salto > ESTABLE)
        .sort((a, b) => (b.f.evolucion?.salto ?? 0) - (a.f.evolucion?.salto ?? 0))
        .map((x) => ({
          id: x.f.jugador.jugador,
          fichaId: x.ficha?.id ?? null,
          nombre: nombreVisible(x.ficha?.nombre ?? x.f.jugador.jugador),
          salto: x.f.evolucion?.salto ?? 0,
          antes: x.f.evolucion?.minutosAntes ?? 0,
        })),
      /* Puestos con menos de 25 comparables: su ranking es tendencia. */
      /* 27/11/2026 (fútbol, ronda 9): con el tramo real de cada puesto. El aviso
         decía «Delanteros (19)» y la fila de Rachad «de 18»: cada uno se
         compara con los de su franja de minutos, y el número cambia. */
      puestosCortos: PUESTOS.map((p) => {
        const des = filas.filter((f) => f.puesto === p.key).map((f) => f.ranking?.de ?? 0).filter((d) => d > 0);
        return { label: p.label, de: Math.max(0, ...des), desde: des.length ? Math.min(...des) : 0 };
      }).filter((x) => x.de > 0 && x.de < COMPARABLES_FIRMES),
      /* Contra cuántos jugadores de su puesto se compara cada uno. */
      grupoMin: Math.min(...filas.map((f) => f.ranking?.de ?? Infinity)),
      grupoMax: Math.max(...filas.map((f) => f.ranking?.de ?? 0)),
    };
  }, [filas, conFicha]);

  const PESTANAS: { key: Pestana; label: string; icono: React.ReactNode }[] = [
    { key: "ranking", label: "Ranking de la plantilla", icono: <Users size={15} /> },
    { key: "graficos", label: "Gráficos por fase", icono: <ScatterChart size={15} /> },
    { key: "ficha", label: "Ficha del jugador", icono: <UserRound size={15} /> },
    { key: "cara", label: "Contra otros equipos", icono: <Swords size={15} /> },
  ];

  /* Wyscout (esta temporada y la pasada, los dos grupos) u Opta (todas las temporadas de Primera RFEF que hay). */
  /* 17/12/2026 (estilo visual común): la fuente con Segmentos del kit. */
  const selectorFuente = (
    <>
      <span className="mr-1 text-[11px] uppercase tracking-wider text-white/55">Fuente</span>
      <Segmentos
        etiqueta="Fuente"
        pequeño
        valor={fuente}
        onCambia={setFuente}
        opciones={[
          { k: "wyscout", t: "Wyscout" },
          { k: "opta", t: "Opta" },
        ]}
      />
    </>
  );

  return (
    <main className="min-h-screen bg-[#0B0F14] pb-24 text-white">
      <div className="flex">
        <Sidebar />
        <div className="min-w-0 flex-1">
          <Topbar />

          <section className="px-4 pb-12 pt-6 sm:px-8 sm:pt-10">
            <p className="text-xs uppercase tracking-[0.35em] text-[#C8A96B]">
              <Antetitulo siNo="RMCF Castilla · Plantilla" />
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <BarChart3 className="h-7 w-7 text-[#C8A96B]" />
              <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{nombreEnMenu("/comparative_ind", "Frente a la categoría")}</h1>
              {/* 17/12/2026 (estilo visual común): la presentación y «Cómo se lee», al ⓘ. */}
              <InfoTip etiqueta="Cómo se lee Frente a la categoría">
                Cada jugador del Castilla frente a los de su puesto en la categoría: dónde queda y en qué destaca. Contra los sub-21 ({CORTE_SUB21_TEXTO}), los sub-23 o todos los de su puesto; por fase del juego y cómo ha cambiado desde el año pasado, junto a nuestras valoraciones y seguimientos. El asterisco (*) es tendencia: su puesto tiene menos de 25 comparables (jugadores de su posición y edad contra los que se mide).
              </InfoTip>
            </div>
            {/* 07/12/2026 (el analista): hasta dónde llega cada fuente. 14/12/2026
                (jueces): en positivo y sólo la fuente elegida en FUENTE, una vez. */}
            {/* 27/12/2026 (análisis y marketing: «“Pendiente…” no se le escribe al cuerpo técnico»): sello de hasta dónde llega cada fuente. */}
            <PendienteFuente comoSello className="mt-3 max-w-3xl" />
            {fuente === "opta" ? (
              <ComparativaOpta players={players} selectorFuente={selectorFuente} />
            ) : (
            <>
            {/* ---------------- filtros y pestañas, siempre a la vista ---------------- */}
            <div className="sticky top-[81px] z-20 -mx-4 mt-6 border-b border-white/[0.06] bg-[#0B0F14]/95 px-4 pb-3 pt-3 backdrop-blur sm:-mx-8 sm:px-8 md:top-[97px]">
              <div className="mb-2 flex flex-wrap items-center gap-2">{selectorFuente}</div>
              {/* 06/12/2026 (análisis y marketing): los tres filtros, plegados tras
                  un resumen de lo elegido, para que el gráfico suba al primer pantallazo. */}
              <details className="group rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2">
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-1 text-sm [&::-webkit-details-marker]:hidden">
                  <span className="font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)]">Filtros</span>
                  <span className="min-w-0 text-white/75 [overflow-wrap:anywhere]">
                    Contra {REFERENCIAS.find((r) => r.key === ref)?.label ?? ""} · {franjaActiva ? `minutos parecidos (${coma(franja?.desde ?? franjaDesde)}-${coma(franja?.hasta ?? franjaHasta)} veces)` : "todos los minutos"} · {filtroPuesto === "todos" ? "todos los puestos" : PUESTOS.find((p) => p.key === filtroPuesto)?.label}
                  </span>
                  <span className="ml-auto text-xs font-medium text-[color:var(--rmcf-gold-ink,#C8A96B)] group-open:hidden">Cambiar</span>
                  <span className="ml-auto hidden text-xs font-medium text-[color:var(--rmcf-gold-ink,#C8A96B)] group-open:inline">Plegar</span>
                </summary>
              {/* 16/11/2026 (jueces): cada grupo de chapas en su fila con su
                  rótulo; en el móvil «PUESTO» se quedaba colgado al final de «CONTRA». */}
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="mr-1 w-14 shrink-0 text-[11px] uppercase tracking-wider text-white/35 sm:w-auto">Contra</span>
                {REFERENCIAS.map((r) => (
                  <Chip key={r.key} activo={ref === r.key} onClick={() => setRef(r.key)} fuerte>
                    {r.label}
                  </Chip>
                ))}
              </div>
              <div id="x-idea-2125186000444113008-1" className="mt-2 flex flex-wrap items-center gap-2">
                <span className="mr-1 w-14 shrink-0 text-[11px] uppercase tracking-wider text-white/35 sm:w-auto">Minutos</span>
                <Chip activo={!franjaActiva} onClick={() => setFranjaActiva(false)}>
                  Todos los minutos
                </Chip>
                <Chip activo={franjaActiva} onClick={() => setFranjaActiva(true)} fuerte>
                  Minutos parecidos
                </Chip>
                {franjaActiva && (
                  <span className="flex flex-wrap items-center gap-1.5 text-xs text-white/60">
                    de
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step={0.1}
                      value={Number.isFinite(franjaDesde) ? franjaDesde : ""}
                      onChange={(e) => setFranjaDesde(e.target.valueAsNumber)}
                      aria-label="Desde cuántas veces sus minutos"
                      className="w-16 rounded-lg border border-white/15 bg-white/[0.04] px-2 py-1 text-right tabular-nums text-white outline-none focus:border-[#C8A96B]"
                    />
                    a
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      step={0.1}
                      value={Number.isFinite(franjaHasta) ? franjaHasta : ""}
                      onChange={(e) => setFranjaHasta(e.target.valueAsNumber)}
                      aria-label="Hasta cuántas veces sus minutos"
                      className="w-16 rounded-lg border border-white/15 bg-white/[0.04] px-2 py-1 text-right tabular-nums text-white outline-none focus:border-[#C8A96B]"
                    />
                    veces sus minutos
                    {(franja?.desde !== FRANJA_MINUTOS_DEFECTO.desde || franja?.hasta !== FRANJA_MINUTOS_DEFECTO.hasta) && (
                      <button
                        type="button"
                        onClick={() => {
                          setFranjaDesde(FRANJA_MINUTOS_DEFECTO.desde);
                          setFranjaHasta(FRANJA_MINUTOS_DEFECTO.hasta);
                        }}
                        className="ml-1 rounded-full border border-white/10 px-2 py-0.5 text-[11px] text-white/55 hover:border-white/25"
                      >
                        Volver a 0,5-2
                      </button>
                    )}
                  </span>
                )}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className="mr-1 w-14 shrink-0 text-[11px] uppercase tracking-wider text-white/35 sm:w-auto">Puesto</span>
                {[{ key: "todos" as const, label: "Todos" }, ...PUESTOS.map((p) => ({ key: p.key, label: p.label }))].map((p) => (
                  <Chip key={p.key} activo={filtroPuesto === p.key} onClick={() => setFiltroPuesto(p.key)}>
                    {p.label}
                  </Chip>
                ))}
              </div>
              </details>
              {/* 17/12/2026 (estilo visual común): pestañas con Segmentos del kit, deslizables con fundido. */}
              <div className="mt-3 min-w-0">
                <FilaConFundido etiqueta="Pestañas de Frente a la categoría">
                  <div className="shrink-0">
                    <Segmentos
                      etiqueta="Pestaña"
                      valor={pestana}
                      onCambia={(k) => setPestana(k)}
                      opciones={PESTANAS.map((p) => ({ k: p.key, t: (<>{p.icono}{p.label}</>) }))}
                    />
                  </div>
                </FilaConFundido>
              </div>
            </div>

            {cargando ? (
              <div role="status" className="mt-8">
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="h-24 animate-pulse rounded-2xl border border-white/10 bg-white/[0.04]" />
                  ))}
                </div>
                <p className="mt-4 flex items-center gap-2 text-sm text-white/50">
                  <Loader2 className="h-4 w-4 animate-spin" /> Cargando los datos de la categoría. Si tarda más de 25 s,
                  podrás reintentar.
                </p>
              </div>
            ) : !datos?.ok ? (
              /* Un fallo de lectura se puede reintentar sin recargar la página (19/10/2026). */
              <div className="mt-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
                <span>{datos?.error ?? "No se han podido leer los datos."}</span>
                <button
                  type="button"
                  onClick={reintenta}
                  className="rounded-lg border border-red-500/40 px-3 py-1.5 text-xs font-medium text-red-200 transition hover:bg-red-500/15"
                >
                  Reintentar
                </button>
              </div>
            ) : filas.length === 0 ? (
              /* Sin datos no es un error: falta la descarga. Se dice de dónde sale. */
              <div className="mt-10 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-4 text-sm text-white/70">
                <p className="font-medium text-white/85">Todavía no hay jugadores del Castilla con minutos esta temporada en Wyscout.</p>
                <p className="mt-1 text-xs text-white/50">
                  La comparativa sale de la descarga de jugadores de toda la categoría. Se actualiza con el botón de Wyscout en
                  Ajustes (o con la descarga semanal del ordenador del club) y aparece aquí en cuanto se publica.
                </p>
              </div>
            ) : (
              <>
                {pestana === "ranking" && (
                  <>
                    {/* 17/12/2026 (estilo visual común): la base común de las cifras, al ⓘ; los puestos de pocos
                        comparables, en una Pastilla gris «tendencia» (con la lista al pasar el ratón). */}
                    <div className="mt-6 flex flex-wrap items-center gap-2 text-xs text-white/60">
                      <span className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#C8A96B]">Contra {refLabel.toLowerCase()}</span>
                      <InfoTip etiqueta="Base de las cifras">
                        Contra {refLabel.toLowerCase()}
                        {franja ? ` con minutos parecidos (de ${String(franja.desde).replace(".", ",")} a ${String(franja.hasta).replace(".", ",")} veces los suyos)` : ""}
                        {Number.isFinite(kpis.grupoMin) && kpis.grupoMax > 0
                          ? `, ${kpis.grupoMin === kpis.grupoMax ? kpis.grupoMax : `${kpis.grupoMin} a ${kpis.grupoMax}`} jugadores por puesto`
                          : ""}
                        {" · "}índice = media de sus percentiles en las métricas de su puesto; más es mejor (50 = la media del grupo).
                        {kpis.puestosCortos.length > 0 &&
                          ` Con menos de ${COMPARABLES_FIRMES} comparables, el puesto se lee como tendencia: ${kpis.puestosCortos.map((x) => `${x.label} (${x.desde < x.de ? `${x.desde} a ${x.de}` : x.de})`).join(", ")}.`}
                      </InfoTip>
                      {kpis.puestosCortos.length > 0 && (
                        <Pastilla color={ESTADO.neutro} titulo={kpis.puestosCortos.map((x) => `${x.label} (${x.desde < x.de ? `${x.desde} a ${x.de}` : x.de})`).join(", ")}>
                          tendencia · {kpis.puestosCortos.length} {kpis.puestosCortos.length === 1 ? "puesto" : "puestos"} con menos de {COMPARABLES_FIRMES}
                        </Pastilla>
                      )}
                      {/* 27/12/2026 (marketing: «una sola barra»): el interruptor, en la misma fila. */}
                      <div id="x-idea-2121150280536306151-2" className="sm:ml-auto">{interruptorPosesion}</div>
                    </div>
                    {/* 17/12/2026 (estilo visual común, los tres jueces): las cuatro cifras como Heroe del kit; la base, al ⓘ. */}
                    {/* 27/12/2026 (fútbol: rótulos cortos que no se cortan a 390 px; marketing: fuera «Mejoran», que repite el bloque de debajo). */}
                    <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-3 [&>*:last-child:nth-child(odd)]:col-span-2 lg:[&>*:last-child:nth-child(odd)]:col-span-1">
                      <Heroe etiqueta="Comparados" valor={kpis.comparados} info="Jugadores con índice esta temporada." />
                      <Heroe
                        etiqueta="Top 3"
                        valor={kpis.top3}
                        unidad={`de ${kpis.comparados}`}
                        info={`Jugadores comparados, entre los 3 primeros del ranking de su puesto${kpis.top3Empate ? ` (${kpis.top3Empate} empatados en índice con otro)` : ""}.`}
                      />
                      {kpis.media !== null && (
                        <Heroe
                          etiqueta="Índice medio"
                          valor={kpis.media}
                          delta={<Delta puntos={kpis.media - 50} sentido="mas" sufijo=" sobre 50" />}
                          info={`De los nuestros comparados; 50 es la media de su puesto en la categoría.`}
                        />
                      )}
                    </div>

                    {/* 16/11/2026 (jueces): quiénes mejoran, con su cambio en una barra
                        con la marca del umbral (+3) y su base del año pasado. */}
                    {kpis.quienesMejoran.length > 0 && (
                      <section className="mt-3 rounded-2xl border border-white/10 bg-white/[0.02] p-4">
                        <div className="flex flex-wrap items-center gap-x-2">
                          <h3 className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-[#C8A96B]">Mejoran respecto a 25/26</h3>
                          <InfoTip etiqueta="Cómo se cuenta «Mejoran»">Más de {ESTABLE} puntos de índice sobre 25/26, con 450′ o más el año pasado. La raya de cada barra es el umbral (+{ESTABLE}).</InfoTip>
                        </div>
                        <p className="mt-1 text-base font-semibold text-white"><span className="font-mono tabular-nums">{kpis.quienesMejoran.length}</span> de <span className="font-mono tabular-nums">{kpis.conAnoPasado}</span> con 450′ o más en 25/26 suben más de {ESTABLE} puntos</p>
                        <ul className="mt-2 space-y-1">
                          {(() => {
                            const tope = Math.max(10, ...kpis.quienesMejoran.map((x) => x.salto));
                            return kpis.quienesMejoran.map((x) => (
                              <li key={x.id} className="grid grid-cols-[minmax(0,6.5rem)_minmax(0,1fr)_auto_2rem] items-center gap-2 text-[13px] sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)_auto_auto]">
                                <button type="button" onClick={() => abreFicha(x.id)} className="min-w-0 truncate text-left text-white/85 hover:text-[#C8A96B]">
                                  {x.nombre}
                                </button>
                                <span className="relative block h-2.5 rounded-full" style={{ background: tinta(0.1) }}>
                                  <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(x.salto / tope) * 100}%`, background: MEJOR }} />
                                  <span className="absolute -top-1 h-[18px] w-px" style={{ left: `${(ESTABLE / tope) * 100}%`, background: tinta(0.55) }} title={`Umbral: +${ESTABLE}`} />
                                </span>
                                <span className="text-right font-mono tabular-nums">
                                  <b className="text-white"><span aria-hidden style={{ color: MEJOR }}>▲</span> +{x.salto}</b>
                                  <span className="ml-1 text-[11px] text-white/50">· {x.antes.toLocaleString("es-ES")}′ en 25/26</span>
                                </span>
                                {x.fichaId ? (
                                  <>
                                    {/* 27/12/2026 (fútbol): en el móvil, un «⋯» de 32 px con los mismos destinos. */}
                                    <span className="inline-flex h-8 w-8 items-center justify-center sm:hidden"><IrAJugador jugador={{ id: x.fichaId, nombre: x.nombre }} destinos={["ficha", "valoraciones", "videos"]} boton={<span aria-hidden>⋯</span>} /></span>
                                    <span className="hidden sm:inline-flex"><IrAJugador jugador={{ id: x.fichaId, nombre: x.nombre }} destinos={["ficha", "valoraciones", "videos"]} /></span>
                                  </>
                                ) : (
                                  <span />
                                )}
                              </li>
                            ));
                          })()}
                        </ul>
                      </section>
                    )}

                    {/* 16/11/2026 (jueces): el gráfico es la primera vista; las lecturas, después. */}
                    <div className="mt-5 flex justify-end">
                      <ConmutadorVista vista={vistaRanking} onCambia={setVistaRanking} />
                    </div>
                    {rankingVisual && (
                      <EscalaIndices
                        filas={comparables.map(({ f, ficha }) => ({
                          id: f.jugador.jugador,
                          fichaId: ficha?.id ?? null,
                          nombre: nombreVisible(ficha?.nombre ?? f.jugador.jugador),
                          puesto: PUESTOS.find((p) => p.key === f.puesto)?.corto ?? "",
                          indice: f.indice ?? 0,
                          antes: f.evolucion ? (f.indice ?? 0) - f.evolucion.salto : null,
                          evolucionFiable: Boolean(f.evolucion?.fiable),
                          minutos: f.jugador.minutos,
                          corta: f.jugador.minutos < MUESTRA_CORTA,
                          /* 17/11/2026 (ronda 20, jueces): empates como tramo y n de comparables en la fila. */
                          ranking: f.ranking ? textoRanking({ ...f.ranking, de: f.ranking.de }).replace(" · tendencia", "") : "",
                          comparables: f.ranking?.de ?? 0,
                        }))}
                        refLabel={refLabel}
                        onAbre={abreFicha}
                      />
                    )}

                    {/* 21/11/2026 (idea de X): contra los de su puesto que juegan lo mismo, con percentil ajustado. */}
                    <PorMinutos jugadores={jugadores} refe={ref} filtroPuesto={filtroPuesto} nombreDe={nombreDeFila} onAbre={abreFicha} />

                    {/* 06/12/2026 (análisis y marketing): tarjetas iguales (titular y qué
                        hacemos) y todos los «Por qué» juntos, en un solo desplegable debajo. */}
                    {lectura.length > 0 && (
                      <>
                      {/* 27/12/2026 (los tres jueces: «la cuarta queda sola y las dos primeras casi vacías»): 2×2 y alto según contenido. */}
                      <div className="mt-5 grid items-start gap-3 md:grid-cols-2">
                        {lectura.map((l) => {
                          const suyos = (l.abre ?? []).map((j) => conFicha.find((x) => x.f.jugador.jugador === j)).filter((x) => x !== undefined);
                          return (
                            <div key={l.titulo} className={`flex flex-col rounded-2xl border border-white/10 bg-white/[0.03] p-4 ${l.tono === "tendencia" ? "opacity-80" : ""}`} style={{ borderTop: `3px solid ${l.tono === "bien" ? "#1B9E77" : l.tono === "mal" ? "#D95F02" : l.tono === "tendencia" ? tinta(0.3) : "#C8A96B"}` }}>
                              <p className={`text-sm font-semibold ${l.tono === "tendencia" ? "text-white/70" : "text-white"}`}>{l.titulo}</p>
                              {/* 17/11/2026 (ronda 19): a la vista, el titular y qué hacemos; las cifras y el porqué, plegados. */}
                              {/* 20/11/2026 (ronda 5, marketing): el objetivo en negrita y la primera tarjeta, abierta. */}
                              {/* 14/12/2026 (análisis y marketing): la tarjeta lleva siempre su cifra
                                  con la base; sin «qué hacemos» a la vista (interruptor apagado) quedaba vacía. */}
                              {l.dato && <p className="mt-1 text-[12px] leading-snug tabular-nums text-white/65">{l.dato}</p>}
                              {l.accion && (verEntrenar || !esFraseEntrenar(l.accion)) && <p className="mt-1.5 text-[13px] font-semibold leading-snug text-white">{l.accion}</p>}
                              {suyos.length > 0 && (
                                <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-2 text-xs">
                                  {suyos.map((x) => (
                                    <span key={x.f.jugador.jugador} className="inline-flex flex-wrap items-center gap-1.5">
                                      <button type="button" onClick={() => abreFicha(x.f.jugador.jugador)} className="font-semibold text-white underline decoration-[#C8A96B]/60 underline-offset-2 hover:decoration-[#C8A96B]">
                                        {/* 27/12/2026 (fútbol: «rótulos raros, “Diego Aguado aquí →”»). */}
                                        {suyos.length === 1 ? "Ver su ficha comparada" : nombreVisible(x.ficha?.nombre || x.f.jugador.jugador)} →
                                      </button>
                                      {/* 17/12/2026 (estilo visual común, fútbol y marketing): los accesos del jugador en un solo «Ir a ▾». */}
                                      {x.ficha && (
                                        <IrAJugador
                                          jugador={{ id: x.ficha.id, nombre: x.ficha.nombre }}
                                          destinos={l.tono === "bien" ? ["ficha", "valoraciones", "videos"] : ["ficha", "videos", "registrar", "valoraciones"]}
                                        />
                                      )}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                      {lectura.some((l) => l.mas) && (
                        <details className="mt-2 rounded-xl border border-white/10 px-3 py-2 text-xs text-white/70">
                          <summary className="cursor-pointer text-[12px] font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)]">Por qué · qué métricas mueven cada lectura</summary>
                          <dl className="mt-1.5 space-y-2">
                            {lectura.filter((l) => l.mas).map((l) => (
                              <div key={l.titulo}>
                                <dt className="font-semibold text-white/85">{l.titulo}</dt>
                                {l.mas && <dd className="leading-relaxed text-white/60">{l.mas}</dd>}
                              </div>
                            ))}
                          </dl>
                        </details>
                      )}
                      </>
                    )}
                    {!rankingVisual && (
                    <>
                    <p className="mt-5 text-xs text-white/40">Pincha en una columna para ordenar y en un jugador para abrir su ficha. El índice va de 0 a 100 (50 es la media del grupo de comparación); los minutos son los de Wyscout en la liga, así que pueden diferir de los minutos con nota de Valoraciones; el ranking compara con los jugadores de su puesto.</p>
                    <div className="mt-2 overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.02] pr-14">
                      <table className="w-full text-sm sm:min-w-[960px]">
                        <thead>
                          <tr className="text-left text-[11px] uppercase tracking-wider text-white/40">
                            {(
                              [
                                ["nombre", "Jugador", "sticky left-0 z-[1] bg-[#0F141B] px-4"],
                                ["edad", "Edad", "hidden sm:table-cell px-2"],
                                [null, "Puesto", "hidden sm:table-cell px-2"],
                                ["minutos", "Min. liga", "hidden sm:table-cell px-2 text-right", "Minutos en la liga según Wyscout"],
                                ["nota", "Nota", "hidden sm:table-cell px-2 text-right", "Nota media de partido en Valoraciones · nº de partidos con nota"],
                                /* 07/11/2026: rótulo corto (en el móvil ocupaba cuatro líneas); «más es mejor» va en la línea de arriba y en el globo. */
                                ["indice", `Índice ${ref === "todos" ? "categoría" : ref === "u21" ? "sub-21" : "sub-23"}`, "px-3 sm:w-44", "De 0 a 100; 50 = la media de su puesto en el grupo elegido. Más es mejor."],
                                ["ranking", "Ranking", "px-2", "Puesto entre los de su posición del grupo. «2º-3º de 34» = empatado en índice con otro."],
                                ["evolucion", "Evolución (pts)", "hidden sm:table-cell px-2", `Puntos de índice frente a 25/26; entre −${ESTABLE} y +${ESTABLE}, estable. «Nuevo»: sin minutos en la categoría el año pasado.`],
                                ["seguimientos", "Nº seguim.", "hidden sm:table-cell px-2 text-right", `Registros de Calendario Seguimiento de cada jugador${desdeSeguimientos ? `, desde el ${desdeSeguimientos}` : ""}.`],
                                [null, "Ir a", "hidden sm:table-cell px-2", "Su ficha, sus valoraciones y su seguimiento, con el jugador ya elegido"],
                              ] as [Orden | null, string, string, string?][]
                            ).map(([clave, texto, clase, ayuda]) => (
                              <th key={texto} className={`py-3 font-medium ${clase}`} title={ayuda}>
                                {clave ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setOrden((o) => ({ por: clave, desc: o.por === clave ? !o.desc : clave !== "nombre" }))
                                    }
                                    className={`inline-flex items-center gap-1 uppercase hover:text-white/80 ${orden.por === clave ? "text-[#C8A96B]" : ""}`}
                                  >
                                    {texto}
                                    <ArrowDownUp size={10} className={orden.por === clave ? "" : "opacity-40"} />
                                  </button>
                                ) : (
                                  texto
                                )}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {comparables.map(({ f, ficha, nota, seg }) => (
                            <tr
                              key={f.jugador.jugador}
                              onClick={() => abreFicha(f.jugador.jugador)}
                              /* También con teclado: Tab hasta la fila y Enter (19/10/2026). */
                              tabIndex={0}
                              onKeyDown={(e) => {
                                /* Un enlace de dentro (el nombre, «Ir a») hace lo suyo. */
                                if (e.target !== e.currentTarget) return;
                                if (e.key === "Enter" || e.key === " ") {
                                  e.preventDefault();
                                  abreFicha(f.jugador.jugador);
                                }
                              }}
                              aria-label={`Abrir la ficha de ${ficha?.nombre ?? f.jugador.jugador}`}
                              className={`cursor-pointer border-t border-white/[0.06] transition hover:bg-white/[0.04] focus-visible:bg-white/[0.06] focus-visible:outline-none ${f.jugador.minutos < MUESTRA_CORTA ? "italic" : ""}`}
                            >
                              <td className="sticky left-0 z-[1] bg-[#0F141B] px-4 py-2.5">
                                <div className="flex items-center gap-2.5">
                                  <Foto src={ficha?.foto} nombre={f.jugador.jugador} size={30} />
                                  <div className="min-w-0">
                                    <span className="font-medium text-white/90">
                                      {/* 01/12/2026 (navegación, 2.ª ronda): el nombre abre su ficha; el resto de la fila, la ficha de la comparativa. */}
                                      {ficha ? (
                                        <NombreJugador jugador={{ id: ficha.id, nombre: ficha.nombre }}>{nombreVisible(ficha.nombre)}</NombreJugador>
                                      ) : (
                                        nombreVisible(f.jugador.jugador)
                                      )}
                                      {f.jugador.minutos < MUESTRA_CORTA && <span className="text-[#C8A96B]" title={`Menos de ${MUESTRA_CORTA}′: muestra corta`}>*</span>}</span>
                                    {/* 30/10/2026: en el móvil, lo que en escritorio va en columnas. */}
                                    <span className="block text-[11px] text-white/55 sm:hidden">
                                      {[
                                        PUESTOS.find((p) => p.key === f.puesto)?.corto,
                                        `${f.jugador.minutos}′`,
                                        nota && nota.played ? `nota ${nota.avg.toFixed(1).replace(".", ",")}` : null,
                                        f.evolucion ? (Math.abs(f.evolucion.salto) <= ESTABLE ? "estable vs 25/26" : `${f.evolucion.salto > 0 ? "+" : ""}${f.evolucion.salto} pts vs 25/26`) : "nuevo",
                                        seg?.n ? `${seg.n} seguim.` : null,
                                      ]
                                        .filter(Boolean)
                                        .join(" · ")}
                                    </span>
                                  </div>
                                </div>
                              </td>
                              <td className="hidden sm:table-cell px-2 text-white/70">{f.jugador.edad}</td>
                              <td className="hidden sm:table-cell px-2 text-white/60">{PUESTOS.find((p) => p.key === f.puesto)?.corto}</td>
                              <td className="hidden sm:table-cell px-2 text-right tabular-nums text-white/70">{f.jugador.minutos}′</td>
                              <td className="hidden sm:table-cell px-2 text-right tabular-nums text-white/70" title={nota && nota.played ? `Nota media de ${nota.played} partidos con nota (Valoraciones)` : undefined}>{nota && nota.played ? <>{nota.avg.toFixed(1).replace(".", ",")}<span className="ml-1 text-[11px] text-white/45">· {nota.played} p.{nota.played < 3 ? " · tendencia" : ""}</span></> : ""}</td>
                              <td className="px-3">
                                <div className="flex items-center gap-2">
                                  {/* Muestra corta: en gris, que no se lea como fortaleza o carencia (07/11/2026). */}
                                  <span className={`w-7 text-right font-mono text-xs font-semibold tabular-nums ${f.jugador.minutos < MUESTRA_CORTA ? "text-white/55" : "text-white"}`}>
                                    {f.indice}
                                  </span>
                                  <Barra valor={f.indice ?? 0} color={f.jugador.minutos < MUESTRA_CORTA ? tinta(0.3) : colorIndice(f.indice)} />
                                </div>
                                {f.jugador.minutos < MUESTRA_CORTA && <span className="block text-[11px] not-italic text-white/45">tendencia · {f.jugador.minutos}′</span>}
                              </td>
                              <td
                                className="px-2 text-xs text-white/70"
                                title={f.ranking?.fueraDeEdad ? "Pasa de la edad del grupo: se le coloca entre ellos contando como uno más" : undefined}
                              >
                                {f.ranking ? textoRanking(f.ranking) : ""}
                                {f.ranking?.fueraDeEdad && <span className="block text-[11px] text-white/45">mayor de {ref === "u21" ? 21 : 23}, contado como uno más</span>}
                              </td>
                              <td className="hidden sm:table-cell px-2 text-xs">
                                {f.evolucion ? (
                                  <span
                                    className={`inline-flex items-center gap-0.5 ${f.evolucion.fiable ? "" : "opacity-45"}`}
                                    style={{ color: f.evolucion.salto > ESTABLE ? MEJOR : f.evolucion.salto < -ESTABLE ? PEOR : tinta(0.6) }}
                                    title={f.evolucion.fiable ? `${f.evolucion.salto > 0 ? "+" : ""}${f.evolucion.salto} puntos de índice frente a su categoría del año pasado` : "El año pasado jugó menos de 450′: poca muestra"}
                                  >
                                    {f.evolucion.salto > ESTABLE ? <ArrowUpRight size={13} /> : f.evolucion.salto < -ESTABLE ? <ArrowDownRight size={13} /> : <Minus size={13} />}
                                    {Math.abs(f.evolucion.salto) <= ESTABLE ? (
                                      <>estable<span className="ml-1 text-[11px] opacity-70">({f.evolucion.salto > 0 ? "+" : ""}{f.evolucion.salto})</span></>
                                    ) : (
                                      <>{f.evolucion.salto > 0 ? "+" : ""}{f.evolucion.salto} pts</>
                                    )}
                                  </span>
                                ) : (
                                  <span className="text-white/45" title="Sin minutos en la categoría en 25/26">nuevo</span>
                                )}
                              </td>
                              <td className="hidden sm:table-cell px-2 text-right tabular-nums text-white/60">{seg?.n ? seg.n : ""}</td>
                              <td className="hidden sm:table-cell px-2 not-italic">
                                {ficha && <EnlacesJugador compacto jugador={{ id: ficha.id, nombre: ficha.nombre }} destinos={["ficha", "valoraciones", "seguimiento"]} />}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {cortos && (
                      <p className="mt-3 text-xs text-white/50">
                        <span className="text-[#C8A96B]">*</span> Menos de {MUESTRA_CORTA}′: muestra corta, el índice va en gris porque puede moverse mucho (tendencia). El índice compara con su puesto en la categoría; la nota, sólo nuestras valoraciones.
                      </p>
                    )}

                    </>
                    )}

                    {/* 17/12/2026 (estilo visual común, fútbol: «las cuatro notas de pie a un solo ⓘ»): Evolución,
                        Nº de seguimientos, Ranking, los que no tienen índice y los que no tienen ficha. */}
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-white/60">
                      <span>Notas de la tabla{pocosMinutos.length > 0 ? ` · ${pocosMinutos.length} sin índice` : ""}{sinFicha.length > 0 ? ` · ${sinFicha.length} sin ficha` : ""}</span>
                      <InfoTip etiqueta="Notas de la tabla">
                        <span className="block"><b>Evolución</b>: puntos de índice frente a su categoría en 25/26; entre −{ESTABLE} y +{ESTABLE} se lee estable; «nuevo», sin minutos en la categoría el año pasado.</span>
                        <span className="mt-1 block"><b>Nº de seguimientos</b>: registros de Calendario Seguimiento de cada jugador{desdeSeguimientos ? `, desde el ${desdeSeguimientos}` : ""}.</span>
                        <span className="mt-1 block"><b>Ranking</b>: «2º-3º de 34» es un empate en índice con otro jugador del puesto.</span>
                        {pocosMinutos.length > 0 && (
                          <span className="mt-1 block">
                            {franja
                              ? `Sin índice (menos de ${MINUTOS_MINIMOS}′ en la liga o menos de 3 de su puesto con minutos parecidos), por eso no están en la tabla`
                              : `Con menos de ${MINUTOS_MINIMOS}′ en la liga no tienen índice y por eso no están en la tabla`}: {pocosMinutos.join(", ")}.
                          </span>
                        )}
                        {sinFicha.length > 0 && (
                          <span className="mt-1 block">
                            Sin ficha en nuestra plantilla (Wyscout lo da con el Castilla, pero no está en la hoja de jugadores; por eso no sale en Plantilla ni tiene nota): {sinFicha.join(", ")}.
                          </span>
                        )}
                      </InfoTip>
                    </div>

                    {/* 17/11/2026 (ronda 19): la nota de «Mayor de 21» pasa a la ayuda de la pantalla. */}
                    <details className="mt-3 text-xs text-white/55">
                      <summary className="cursor-pointer text-white/70">Qué mide el índice de cada puesto</summary>
                      <ul className="mt-2 space-y-1.5">
                        {PUESTOS.map((p) => (
                          <li key={p.key}>
                            <span className="font-medium text-white/75">{p.label}:</span>{" "}
                            {metricasDe(p.key)
                              .filter((m) => m.mejorAlto !== null)
                              .map((m) => m.nombre)
                              .join(", ")}
                            .
                          </li>
                        ))}
                      </ul>
                      <p className="mt-2">
                        Es la media de sus percentiles en esas métricas de Wyscout, contra los de su puesto del grupo
                        elegido. Con menos de {GRUPO_CORTO} en el grupo, el puesto es tendencia.
                      </p>
                    </details>
                  </>
                )}

                {pestana === "graficos" && (
                  <Graficos
                    jugadores={jugadores}
                    refe={ref}
                    refLabel={refLabel}
                    puesto={filtroPuesto}
                    elegido={activo?.f.jugador.jugador ?? null}
                    nombreDe={(j) => nombreVisible(fichaDe(j)?.nombre ?? j.jugador)}
                    onElige={abreFicha}
                    equipos={equipos}
                    equiposSel={equiposSel}
                    setEquiposSel={setEquiposSel}
                    escudoDe={escudoDe}
                    jornadaDe={jornadaDe}
                    interruptorPosesion={interruptorPosesion}
                  />
                )}

                {pestana === "cara" && activo && (
                  <CaraACara
                    fila={activo.f}
                    ficha={activo.ficha}
                    jugadores={jugadores}
                    opciones={visibles}
                    onElige={setElegido}
                    equipos={equipos}
                    equiposSel={equiposSel}
                    setEquiposSel={setEquiposSel}
                    escudoDe={escudoDe}
                    jornadaDe={jornadaDe}
                  />
                )}

                {(pestana === "ficha" || pestana === "cara") && !activo && (
                  <p className="mt-8 text-sm text-white/50">Ningún jugador nuestro con minutos en ese puesto.</p>
                )}

                {pestana === "ficha" && activo && (
                  <>
                    <label className="mt-6 flex max-w-sm flex-col gap-1 text-[11px] uppercase tracking-wider text-white/40">
                      Jugador
                      <select
                        value={activo.f.jugador.jugador}
                        onChange={(e) => setElegido(e.target.value)}
                        className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm normal-case tracking-normal text-white"
                      >
                        {[...visibles]
                          .sort((a, b) => (a.ficha?.nombre ?? a.f.jugador.jugador).localeCompare(b.ficha?.nombre ?? b.f.jugador.jugador, "es"))
                          .map((x) => (
                            <option key={x.f.jugador.jugador} value={x.f.jugador.jugador} className="bg-[#11161C]">
                              {x.ficha?.nombre ?? x.f.jugador.jugador} · {PUESTOS.find((p) => p.key === x.f.puesto)?.label}
                            </option>
                          ))}
                      </select>
                    </label>
                    {activo.ficha && (
                      <EnlacesJugador
                        className="mt-3"
                        jugador={{ id: activo.ficha.id, nombre: activo.ficha.nombre }}
                        destinos={["ficha", "registrar"]}
                        mas={["seguimiento", "valoraciones", "data", "videos"]}
                      />
                    )}
                    <div className="mt-4">{interruptorPosesion}</div>
                    <Detalle
                      fila={activo.f}
                      bruta={filasBrutas?.find((b) => ajuste?.original.get(activo.f.jugador) === b.jugador) ?? null}
                      posesion={ajuste?.posesion.get(activo.f.jugador) ?? null}
                      jugadores={jugadores}
                      refe={ref}
                      refLabel={refLabel}
                      franja={franja}
                      ficha={activo.ficha}
                      nota={activo.nota}
                      seg={activo.seg}
                      escudoDe={escudoDe}
                    />
                    {/* 02/12/2026 (idea de X): frente a un referente elegido, de esta temporada o de la pasada. */}
                    <Referente
                      key={`${activo.f.jugador.jugador}|${activo.f.puesto}`}
                      fila={activo.f}
                      nombre={nombreVisible(activo.ficha?.nombre ?? activo.f.jugador.jugador)}
                      jugadores={jugadores}
                    />
                  </>
                )}

                <Explicativo>
                <p className="mt-8 border-t border-white/[0.06] pt-4 text-[11px] leading-relaxed text-white/35">
                  Índice = media de sus percentiles en las métricas de su puesto frente a {refLabel.toLowerCase()} con al
                  menos 90′ esta temporada (Wyscout, datos por 90′). Es un resumen para ordenar, no una nota: la ficha dice
                  en qué destaca cada uno. Los porcentajes sacados de muy pocas acciones no cuentan. La evolución compara su
                  percentil de este año con el del año pasado, cada uno contra su categoría; si el año pasado jugó menos de
                  450′ sale atenuada.
                </p>
                </Explicativo>
              </>
            )}
            </>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}

/* ------------------------------------------------------------------ */
/*  LOS GRÁFICOS POR FASE                                              */
/* ------------------------------------------------------------------ */

const etiquetaDe = (columna: string) => {
  const m = METRICA_JUGADOR_POR_COLUMNA.get(columna);
  if (!m) return columna;
  return `${m.nombre}${m.unidad === "porcentaje" ? "" : " /90"}${m.mejorAlto === false ? " (menos es mejor)" : ""}`;
};

/**
 * Los equipos de la categoría para compararse con los suyos.
 *
 * Son más de cincuenta (Wyscout trae los dos grupos), así que se busca por
 * nombre y los elegidos quedan arriba como chapas que se quitan de un toque.
 */
/** Si en la lista de los mejores se escribe el equipo junto al jugador. */
function conEquipoEscrito(modo: ModoEquipo, listaEntera: boolean, conEscudo: boolean) {
  if (modo === "nombre" || !conEscudo) return true;
  return modo === "ambos" && listaEntera;
}

function SelectorEquipos({
  equipos,
  sel,
  setSel,
  escudoDe,
  jornadaDe,
  compacto,
}: {
  equipos: string[];
  sel: string[];
  setSel: (s: string[]) => void;
  escudoDe: (equipo: string) => string | null;
  /** La jornada en que se juega contra él, si es de nuestro grupo. */
  jornadaDe?: (equipo: string) => JornadaDeEquipo | null | undefined;
  compacto?: boolean;
}) {
  const [busca, setBusca] = useState("");
  const limpio = (t: string) => t.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const lista = equipos.filter((e) => !sel.includes(e) && limpio(e).includes(limpio(busca)));
  const alterna = (e: string) => setSel(sel.includes(e) ? sel.filter((x) => x !== e) : [...sel, e]);
  const escudo = (e: string) => {
    const src = escudoDe(e);
    return src ? (
      // eslint-disable-next-line @next/next/no-img-element -- escudo pequeño por el proxy propio
      <img src={src} alt="" className="h-4 w-4 shrink-0 object-contain" />
    ) : (
      <span className="h-4 w-4 shrink-0" />
    );
  };

  return (
    <div>
      {sel.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          {sel.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => alterna(e)}
              className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs"
              style={{ borderColor: COMPARADO, color: COMPARADO }}
              title="Quitar"
            >
              {escudo(e)}
              {e}
              <ChapaJornada jornada={jornadaDe?.(e)} />
              <X size={12} />
            </button>
          ))}
          <button type="button" onClick={() => setSel([])} className="px-1 text-[11px] text-white/40 hover:text-white/70">
            Quitar todos
          </button>
        </div>
      )}
      <label className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5">
        <Search size={13} className="text-white/35" />
        <input
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
          placeholder="Busca un equipo…"
          className="w-full bg-transparent text-sm text-white outline-none placeholder:text-white/30"
        />
      </label>
      <div className={`mt-2 flex flex-wrap gap-1.5 overflow-y-auto ${compacto ? "max-h-28" : "max-h-44"}`}>
        {lista.map((e) => (
          <button
            key={e}
            type="button"
            onClick={() => alterna(e)}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 px-2.5 py-1 text-xs text-white/65 transition hover:border-white/30 hover:text-white"
          >
            {escudo(e)}
            {e}
            <ChapaJornada jornada={jornadaDe?.(e)} />
          </button>
        ))}
        {lista.length === 0 && <span className="text-xs text-white/35">Ningún equipo con ese nombre.</span>}
      </div>
    </div>
  );
}

function Graficos({
  jugadores,
  refe,
  refLabel,
  puesto,
  elegido,
  nombreDe,
  onElige,
  equipos,
  equiposSel,
  setEquiposSel,
  escudoDe,
  jornadaDe,
  interruptorPosesion,
}: {
  jugadores: FilaJugador[];
  refe: Referencia;
  refLabel: string;
  puesto: Puesto | "todos";
  elegido: string | null;
  nombreDe: (j: FilaJugador) => string;
  onElige: (nombre: string) => void;
  equipos: string[];
  equiposSel: string[];
  setEquiposSel: (s: string[]) => void;
  escudoDe: (equipo: string) => string | null;
  jornadaDe: (equipo: string) => JornadaDeEquipo | null;
  interruptorPosesion: React.ReactNode;
}) {
  const [pregunta, setPregunta] = useState(0);
  const [ejes, setEjes] = useState<{ x: string; y: string } | null>(null);
  const [soloElegidos, setSoloElegidos] = useState(false);

  /*
  | Con porteros elegidos arriba (05/10/2026), sólo lo que le compete a un
  | portero: sus preguntas y, para elegir los ejes, sus métricas. Las de
  | jugador de campo —regates, centros, presión— no dicen nada de él.
  */
  const esPorteroArriba = puesto === "POR";
  const primeraDePortero = PREGUNTAS.findIndex((q) => q.fase === "por");
  const preguntaVista = esPorteroArriba && PREGUNTAS[pregunta].fase !== "por" ? primeraDePortero : pregunta;

  const p = PREGUNTAS[preguntaVista];
  const [faseVista, setFaseVista] = useState(p.fase);
  const fase = esPorteroArriba ? "por" : faseVista;
  /* En la fase de porteros, todo es de porteros: los puntos y las métricas que se ofrecen para los ejes. */
  const esPortero = fase === "por";
  const metricasEjes = METRICAS_JUGADOR.filter((m) => !esPortero || aplicaA(m, "POR"));
  const valeEje = (c?: string) => Boolean(c) && metricasEjes.some((m) => m.columna === c);
  const x = valeEje(ejes?.x) ? ejes!.x : p.x;
  const y = valeEje(ejes?.y) ? ejes!.y : p.y;

  /* Las de porteros, sólo con porteros; el resto, con el puesto de arriba. */
  const puestoGrafico: Puesto | "todos" = esPortero ? "POR" : puesto;
  const todos = useMemo(
    () => puntosDe(jugadores, refe, puestoGrafico, x, y, equiposSel),
    [jugadores, refe, puestoGrafico, x, y, equiposSel],
  );
  /* «Sólo los equipos elegidos»: los nuestros y los suyos; las medianas siguen siendo las de la categoría. */
  const puntos = soloElegidos && equiposSel.length ? todos.filter((q) => q.nuestro || q.comparado) : todos;

  /*
  | Las medianas, sólo con la referencia (19/10/2026). Los de los equipos
  | elegidos entran «de todas las edades», y metiéndolos en la cuenta elegir un
  | equipo movía las líneas: «la mediana de la categoría» cambiaba según a quién
  | se mirase. Ahora un comparado sólo cuenta si también es de la referencia.
  */
  const edadRef = REFERENCIAS.find((r) => r.key === refe)?.edad ?? 21;
  const deLaReferencia = todos.filter(
    (q) => !q.nuestro && (!q.comparado || (q.jugador.edad > 0 && q.jugador.edad <= edadRef)),
  );
  const mx = mediana(deLaReferencia.map((q) => q.x));
  const my = mediana(deLaReferencia.map((q) => q.y));
  const mejorX = !ejes && p.mejorX !== undefined ? p.mejorX : METRICA_JUGADOR_POR_COLUMNA.get(x)?.mejorAlto;
  const mejorY = METRICA_JUGADOR_POR_COLUMNA.get(y)?.mejorAlto;
  const porEncima = (v: number, m: number, mejor: boolean | null | undefined) => (mejor === false ? v < m : v > m);
  const destacan = puntos.filter((q) => q.nuestro && porEncima(q.x, mx, mejorX) && porEncima(q.y, my, mejorY));
  const destacanSuyos = puntos.filter((q) => q.comparado && porEncima(q.x, mx, mejorX) && porEncima(q.y, my, mejorY));

  const puestoTexto = puestoGrafico === "todos" ? "jugadores de campo" : PUESTOS.find((q) => q.key === puestoGrafico)?.label.toLowerCase();
  const fasesVisibles = FASES.filter((f) => (esPorteroArriba ? f.key === "por" : true));

  return (
    <div className="mt-5 space-y-3">
      {/* ---- la pregunta: fase y luego pregunta, en dos filas cortas ---- */}
      <div className="flex flex-wrap items-center gap-1.5">
        {fasesVisibles.map((f) => (
          <Chip
            key={f.key}
            activo={fase === f.key}
            onClick={() => {
              setFaseVista(f.key);
              const primera = PREGUNTAS.findIndex((q) => q.fase === f.key);
              if (primera >= 0) {
                setPregunta(primera);
                setEjes(null);
              }
            }}
          >
            {f.label}
          </Chip>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {PREGUNTAS.map((q, i) =>
          q.fase === fase ? (
            <button
              key={q.pregunta}
              type="button"
              onClick={() => {
                setPregunta(i);
                setEjes(null);
              }}
              className={`rounded-lg px-3 py-1.5 text-left text-sm transition ${
                !ejes && preguntaVista === i ? "bg-[#C8A96B]/15 text-[#C8A96B]" : "bg-white/[0.03] text-white/70 hover:bg-white/[0.07]"
              }`}
            >
              {q.pregunta}
            </button>
          ) : null,
        )}
      </div>
      {/* Sólo en la fase defensiva: es donde la posesión del equipo pesa en las cifras. */}
      {fase === "sin" && interruptorPosesion}

      <div className="grid gap-3 lg:grid-cols-[1fr_280px]">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <p className="text-base font-semibold">{ejes ? `${etiquetaDe(x)} frente a ${etiquetaDe(y)}` : p.pregunta}</p>
            <p className="text-[11px] text-white/40">
              {puntos.length} {puestoTexto} · líneas = mediana de la categoría
            </p>
          </div>
          <p className="mt-0.5 text-xs text-white/45">{ejes ? "Las dos métricas elegidas." : p.lectura}</p>

          {puntos.length < 3 ? (
            <p className="mt-6 text-sm text-white/45">No hay bastantes jugadores con esas dos métricas para dibujarlas.</p>
          ) : (
            <VistasDispersion puntos={puntos} x={x} y={y} mx={mx} my={my} elegido={elegido} nombreDe={nombreDe} onElige={onElige} />
          )}

          <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-white/45">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: ORO }} /> Castilla (pincha para abrir su ficha)
            </span>
            {equiposSel.length > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: COMPARADO }} /> Equipos elegidos (todas las edades)
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: tinta(0.3) }} /> {refLabel}
            </span>
          </div>
        </div>

        <aside className="space-y-3">
          {(destacan.length > 0 || destacanSuyos.length > 0) && (
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-sm text-white/70">
              <p className="text-[11px] uppercase tracking-wider text-white/40">Por encima de la mediana en las dos</p>
              {destacan.length > 0 && <p className="mt-1.5 text-[#C8A96B]">{destacan.map((q) => nombreDe(q.jugador)).join(", ")}</p>}
              {destacanSuyos.length > 0 && (
                <p className="mt-1.5" style={{ color: COMPARADO }}>
                  {destacanSuyos.map((q) => `${q.jugador.jugador} (${q.jugador.equipo})`).join(", ")}
                </p>
              )}
            </div>
          )}

          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <p className="text-[11px] uppercase tracking-wider text-white/40">Compararse con equipos</p>
            <div className="mt-2">
              <SelectorEquipos equipos={equipos} sel={equiposSel} setSel={setEquiposSel} escudoDe={escudoDe} jornadaDe={jornadaDe} compacto />
            </div>
            {equiposSel.length > 0 && (
              <label className="mt-2 flex items-center gap-2 text-xs text-white/60">
                <input type="checkbox" checked={soloElegidos} onChange={(e) => setSoloElegidos(e.target.checked)} />
                Ver sólo los nuestros y los de esos equipos
              </label>
            )}
          </div>

          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <p className="text-[11px] uppercase tracking-wider text-white/40">O elige tú las dos métricas</p>
            {(["x", "y"] as const).map((eje) => (
              <label key={eje} className="mt-2 block text-[11px] text-white/45">
                {eje === "x" ? "Eje horizontal" : "Eje vertical"}
                <select
                  value={eje === "x" ? x : y}
                  onChange={(e) => setEjes({ x: eje === "x" ? e.target.value : x, y: eje === "y" ? e.target.value : y })}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-sm text-white"
                >
                  {[
                    ["con", "Con balón"],
                    ["sin", "Sin balón"],
                    ["abp", "Balón parado"],
                    ["general", "General"],
                  ].map(([f, rotulo]) => (
                    <optgroup key={f} label={rotulo} className="bg-[#11161C]">
                      {metricasEjes.filter((m) => m.fase === f).map((m) => (
                        <option key={m.columna} value={m.columna} className="bg-[#11161C]">
                          {m.nombre}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>
            ))}
            {ejes && (
              <button type="button" onClick={() => setEjes(null)} className="mt-2 text-[11px] text-[#C8A96B] hover:underline">
                Volver a la pregunta
              </button>
            )}
          </div>
        </aside>
      </div>

      {/* Extremo conector o regateador (18/11/2026): con balón y con las bandas (o todos) arriba. */}
      {fase === "con" && (puesto === "BAN" || puesto === "todos") && (
        <PerfilExtremo jugadores={jugadores} refe={refe} refLabel={refLabel} elegido={elegido} nombreDe={nombreDe} />
      )}

      {/* Plano del pivote (27/11/2026, idea de X): con los medios (o todos) arriba, en cualquier fase. */}
      {(puesto === "MED" || puesto === "todos") && (
        <PerfilPivote jugadores={jugadores} refe={refe} refLabel={refLabel} elegido={elegido} nombreDe={nombreDe} />
      )}

      {/* Laterales en el cuadrante ataque-defensa (04/12/2026, idea de X): con los laterales (o todos) arriba. */}
      {(puesto === "LAT" || puesto === "todos") && (
        <CuadranteLaterales jugadores={jugadores} refe={refe} refLabel={refLabel} elegido={elegido} nombreDe={nombreDe} />
      )}

      {/* El 9 que suma sin marcar (12/12/2026, idea de X): con los delanteros (o todos) arriba. */}
      {(puesto === "DEL" || puesto === "todos") && (
        <NueveSinGol jugadores={jugadores} refe={refe} refLabel={refLabel} elegido={elegido} nombreDe={nombreDe} />
      )}
    </div>
  );
}

/*
| La dispersión con «ver como» (06/11/2026): la de siempre (valores), el mapa
| de élite (cada eje en percentil dentro de los que se ven, diagonales y zona
| de los mejores en las dos cosas) o el ranking por la suma.
*/
function VistasDispersion(props: Parameters<typeof Dispersion>[0]) {
  const [tipo, setTipo] = useTipoGrafico("comparativa-dispersion", "dispersion", ["dispersion", "mapa", "ranking"] as const);
  const { puntos, x, y, nombreDe } = props;
  const mapa = useMemo<PuntoMapa[]>(() => {
    const rango = (vals: number[]) => {
      const o = [...vals].sort((a, b) => a - b);
      return vals.map((v) => (vals.length < 2 ? 50 : (100 * o.indexOf(v)) / (vals.length - 1)));
    };
    const rx = rango(puntos.map((p) => p.x));
    const ry = rango(puntos.map((p) => p.y));
    return puntos.map((p, i) => ({
      id: `${p.jugador.jugador}|${p.jugador.equipo}`,
      nombre: nombreDe(p.jugador),
      x: rx[i],
      y: ry[i],
      propio: p.nuestro,
      color: p.nuestro ? ORO : p.comparado ? COMPARADO : undefined,
      detalle: `${p.jugador.equipo} · ${p.jugador.edad} años · ${x} ${p.x.toFixed(2).replace(".", ",")} · ${y} ${p.y.toFixed(2).replace(".", ",")}`,
    }));
  }, [puntos, x, y, nombreDe]);
  return (
    <MarcoGrafico
      tipos={[{ clave: "dispersion", nombre: "Dispersión (valores)" }, { clave: "mapa", nombre: "Mapa de élite (percentiles)" }, { clave: "ranking", nombre: "Ranking" }]}
      tipo={tipo}
      onTipo={(t) => setTipo(t as "dispersion" | "mapa" | "ranking")}
    >
      {tipo === "dispersion" && <Dispersion {...props} />}
      {tipo === "mapa" && <MapaDosEjes puntos={mapa} ejeX={x} ejeY={y} rotulos={{ ambos: "Mejores en las dos", soloX: `Sólo ${x.toLowerCase()}`, soloY: `Sólo ${y.toLowerCase()}`, nada: "Sin destacar todavía" }} />}
      {tipo === "ranking" && (
        <ol className="space-y-1 text-[13px]">
          {[...mapa].sort((a, b) => b.x + b.y - (a.x + a.y)).slice(0, 20).map((p, i) => (
            <li key={p.id} className={`flex items-center gap-2 rounded-lg px-2 py-1 ${p.propio ? "bg-[#C8A96B]/15 font-semibold" : ""}`}>
              <span className="w-7 tabular-nums text-white/50">{i + 1}º</span>
              <span className="min-w-0 flex-1 truncate text-white/85">{p.nombre} <span className="text-white/45">· {p.detalle}</span></span>
              <span className="shrink-0 tabular-nums text-white/70">{Math.round(p.x)} · {Math.round(p.y)}</span>
            </li>
          ))}
        </ol>
      )}
    </MarcoGrafico>
  );
}

function Dispersion({
  puntos,
  x,
  y,
  mx,
  my,
  elegido,
  nombreDe,
  onElige,
}: {
  puntos: PuntoJugador[];
  x: string;
  y: string;
  mx: number;
  my: number;
  elegido: string | null;
  nombreDe: (j: FilaJugador) => string;
  onElige: (nombre: string) => void;
}) {
  const W = 640;
  const H = 360;
  const M = { l: 48, r: 16, t: 14, b: 40 };
  const xs = puntos.map((p) => p.x);
  const ys = puntos.map((p) => p.y);
  /* Con margen, pero sin inventarse negativos: si nada baja de cero, el eje empieza en cero. */
  const rango = (v: number[]) => {
    const min = Math.min(...v);
    const max = Math.max(...v);
    const pad = (max - min || 1) * 0.06;
    return [min >= 0 ? Math.max(0, min - pad) : min - pad, max + pad] as const;
  };


  const [x0, x1] = rango(xs);
  const [y0, y1] = rango(ys);
  const sx = (v: number) => M.l + ((v - x0) / (x1 - x0)) * (W - M.l - M.r);
  const sy = (v: number) => H - M.b - ((v - y0) / (y1 - y0)) * (H - M.t - M.b);
  const ticks = (a: number, b: number) => [0, 0.25, 0.5, 0.75, 1].map((t) => a + (b - a) * t);

  /*
  | Los nombres de los nuestros sin pisarse: se prueba a la derecha arriba,
  | derecha abajo, izquierda arriba e izquierda abajo, y si no cabe en ningún
  | sitio se queda sin rótulo (el punto sigue diciendo quién es al pasar por
  | encima). El elegido va primero, para que el suyo salga siempre.
  */
  /* 04/12/2026: el mismo colocador para todos los planos (InterruptorNombres) y el mando «Destacados · Todos · Ninguno»; Destacados = los nuestros y los comparados, como antes. */
  const [modoRot, setModoRot] = useState<ModoRotulos>("destacados");
  const textoDe = (p: PuntoJugador) => (p.nuestro ? apellido(nombreDe(p.jugador)) : apellido(p.jugador.jugador));
  const rotulos = colocaRotulos(
    [...puntos]
      .sort((a, b) => Number(b.jugador.jugador === elegido) - Number(a.jugador.jugador === elegido) || Number(b.nuestro || b.comparado) - Number(a.nuestro || a.comparado))
      .map((p) => ({ id: `${p.jugador.jugador}|${p.jugador.equipo}`, x: sx(p.x), y: sy(p.y), r: p.nuestro ? 5 : p.comparado ? 4.4 : 3.4, texto: textoDe(p), destacado: p.nuestro || p.comparado })),
    modoRot,
    { ancho: W, alto: H - M.b + 2 },
  );

  return (
    <>
    <div className="mt-2">
      <InterruptorNombres rotulos={modoRot} onRotulos={setModoRot} cuantos={puntos.length} />
    </div>
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="mt-2 w-full"
      style={{ maxHeight: "max(260px, calc(100vh - 470px))" }}
      role="img"
      aria-label={`${etiquetaDe(x)} frente a ${etiquetaDe(y)}`}
    >
      {ticks(x0, x1).map((t) => (
        <g key={`x${t}`}>
          <line x1={sx(t)} x2={sx(t)} y1={M.t} y2={H - M.b} stroke={tinta(0.06)} />
          <text x={sx(t)} y={H - M.b + 14} fontSize={12} textAnchor="middle" fill={tinta(0.45)}>
            {formatea(t)}
          </text>
        </g>
      ))}
      {ticks(y0, y1).map((t) => (
        <g key={`y${t}`}>
          <line x1={M.l} x2={W - M.r} y1={sy(t)} y2={sy(t)} stroke={tinta(0.06)} />
          <text x={M.l - 6} y={sy(t) + 3} fontSize={12} textAnchor="end" fill={tinta(0.45)}>
            {formatea(t)}
          </text>
        </g>
      ))}
      <line x1={sx(mx)} x2={sx(mx)} y1={M.t} y2={H - M.b} stroke={tinta(0.3)} strokeDasharray="4 4" />
      <line x1={M.l} x2={W - M.r} y1={sy(my)} y2={sy(my)} stroke={tinta(0.3)} strokeDasharray="4 4" />
      <text x={(M.l + W - M.r) / 2} y={H - 6} fontSize={13} textAnchor="middle" fill={tinta(0.6)}>
        {etiquetaDe(x)}
      </text>
      <text x={12} y={(M.t + H - M.b) / 2} fontSize={13} textAnchor="middle" fill={tinta(0.6)} transform={`rotate(-90 12 ${(M.t + H - M.b) / 2})`}>
        {etiquetaDe(y)}
      </text>

      {puntos
        .filter((p) => !p.nuestro && !p.comparado)
        .map((p) => {
          const r = rotulos.get(`${p.jugador.jugador}|${p.jugador.equipo}`);
          return (
            <g key={`${p.jugador.jugador}-${p.jugador.equipo}`}>
              <circle cx={sx(p.x)} cy={sy(p.y)} r={3.4} fill={tinta(0.28)}>
                <title>{`${p.jugador.jugador} (${p.jugador.equipo}), ${p.jugador.edad} años · ${formatea(p.x)} · ${formatea(p.y)}`}</title>
              </circle>
              {r && (
                <text x={r.x} y={r.y} textAnchor={r.ancla} fontSize={11} style={{ ...FONDO_ROTULO, fill: tinta(0.7), pointerEvents: "none" }}>
                  {apellido(p.jugador.jugador)}
                </text>
              )}
            </g>
          );
        })}
      {puntos
        .filter((p) => p.comparado)
        .map((p) => {
          const r = rotulos.get(`${p.jugador.jugador}|${p.jugador.equipo}`);
          return (
            <g key={`c-${p.jugador.jugador}-${p.jugador.equipo}`}>
              <circle cx={sx(p.x)} cy={sy(p.y)} r={4.4} fill={COMPARADO}>
                <title>{`${p.jugador.jugador} (${p.jugador.equipo}), ${p.jugador.edad} años · ${formatea(p.x)} · ${formatea(p.y)}`}</title>
              </circle>
              {r && (
                <text x={r.x} y={r.y} textAnchor={r.ancla} fontSize={11} fill={COMPARADO} style={{ ...FONDO_ROTULO, pointerEvents: "none" }}>
                  {apellido(p.jugador.jugador)}
                </text>
              )}
            </g>
          );
        })}
      {puntos
        .filter((p) => p.nuestro)
        .map((p) => {
          const es = p.jugador.jugador === elegido;
          return (
            <g key={p.jugador.jugador} className="cursor-pointer" onClick={() => onElige(p.jugador.jugador)}>
              <circle cx={sx(p.x)} cy={sy(p.y)} r={es ? 6.5 : 5} fill={ORO} stroke={es ? "white" : "rgba(0,0,0,.35)"} strokeWidth={es ? 1.5 : 0.8}>
                <title>{`${nombreDe(p.jugador)}, ${p.jugador.edad} años · ${formatea(p.x)} · ${formatea(p.y)}`}</title>
              </circle>
              {rotulos.has(`${p.jugador.jugador}|${p.jugador.equipo}`) && (
                <text
                  x={rotulos.get(`${p.jugador.jugador}|${p.jugador.equipo}`)!.x}
                  y={rotulos.get(`${p.jugador.jugador}|${p.jugador.equipo}`)!.y}
                  textAnchor={rotulos.get(`${p.jugador.jugador}|${p.jugador.equipo}`)!.ancla}
                  fontSize={11}
                  fill={ORO}
                  fontWeight={es ? 700 : 500}
                  style={{ ...FONDO_ROTULO, pointerEvents: "none" }}
                >
                  {apellido(nombreDe(p.jugador))}
                </text>
              )}
            </g>
          );
        })}
    </svg>
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  LA FICHA                                                           */
/* ------------------------------------------------------------------ */

function Detalle({
  fila,
  bruta,
  posesion,
  jugadores,
  refe,
  refLabel,
  franja,
  ficha,
  nota,
  seg,
  escudoDe,
}: {
  fila: FilaComparativa;
  /** La misma fila sin ajustar a la posesión (sólo con el interruptor puesto). */
  bruta: FilaComparativa | null;
  /** La posesión media de su equipo usada en el ajuste. */
  posesion: number | null;
  jugadores: FilaJugador[];
  refe: Referencia;
  refLabel: string;
  franja: FranjaMinutos | null;
  ficha: { id: string; nombre: string; foto?: string } | null | undefined;
  nota?: ReturnType<ReturnType<typeof summarizeAll>["get"]>;
  seg?: { n: number; ultima: string };
  escudoDe: (equipo: string) => string | null;
}) {
  const j = fila.jugador;
  const orden = [...fila.percentiles].sort((a, b) => b.percentil - a.percentil);
  const cuantas = Math.min(5, Math.floor(orden.length / 2));
  const fuertes = orden.slice(0, cuantas);
  const flojos = cuantas ? orden.slice(-cuantas).reverse() : [];
  /* Todo el ranking del puesto; se enseñan los ocho primeros y «Ver todos» despliega el resto, con los nuestros marcados. */
  const ranking = useMemo(() => mejoresDe(jugadores, fila.puesto, refe, Infinity), [jugadores, fila.puesto, refe]);
  const [verTodos, setVerTodos] = useState(false);
  const [modoEquipo] = useModoEquipo();
  const mejores = verTodos ? ranking : ranking.slice(0, 8);
  const nuestrosFuera = ranking.slice(8).filter((m) => esNuestro(m.jugador)).length;
  const nube = useMemo(() => nubeDe(jugadores, fila.puesto), [jugadores, fila.puesto]);
  const puestoLabel = PUESTOS.find((p) => p.key === fila.puesto)?.label.toLowerCase() ?? "";

  /* La radiografía de percentiles (06/11/2026): seis con balón y seis sin balón, repartidas entre grupos. */
  const cunas: CunaPercentil[] = (["con", "sin"] as const).flatMap((lado) => {
    const suyas = fila.percentiles.filter((p) => p.metrica.fase === lado && p.valor !== 0 && !/penalti/i.test(p.metrica.nombre));
    const vistos = new Set<string>();
    const primero = suyas.filter((p) => (vistos.has(p.metrica.grupo) ? false : (vistos.add(p.metrica.grupo), true)));
    const resto = suyas.filter((p) => !primero.includes(p));
    return [...primero, ...resto].slice(0, 6).map((p) => ({
      nombre: `${p.metrica.nombre.replace(/ %$/, "")}${p.metrica.mejorAlto === false ? " ↓" : ""}`,
      valor: p.metrica.unidad === "porcentaje" ? `${p.valor.toFixed(1).replace(".", ",")} %` : p.valor.toFixed(Math.abs(p.valor) >= 10 ? 1 : 2).replace(".", ","),
      percentil: p.percentil,
      lado,
    }));
  });

  /* Con cuántos se le compara: los del puesto (y la edad) en su franja de minutos. */
  const enLaFranja = fila.referencia.filter((r) => r !== j).length;
  const franjaTexto =
    franja && fila.franjaMinutos
      ? `${enLaFranja} ${puestoLabel} ${refe === "todos" ? "de la categoría" : refe === "u21" ? "sub-21" : "sub-23"} entre ${fila.franjaMinutos.min.toLocaleString("es-ES")}′ y ${fila.franjaMinutos.max.toLocaleString("es-ES")}′ (de ${String(franja.desde).replace(".", ",")} a ${String(franja.hasta).replace(".", ",")} veces sus ${j.minutos.toLocaleString("es-ES")}′)`
      : null;

  return (
    <div className="mt-6 grid gap-4 xl:grid-cols-[320px_1fr_1fr]">
      {franjaTexto && (
        <p
          className={`rounded-xl border px-4 py-2.5 text-xs xl:col-span-3 ${enLaFranja < 3 ? "border-amber-400/30 bg-amber-400/10 text-amber-300" : "border-[#C8A96B]/30 bg-[#C8A96B]/[0.08] text-white/75"}`}
        >
          <b className="font-semibold text-[#C8A96B]">Minutos parecidos</b> · se le compara con {franjaTexto}.
          {enLaFranja < 3
            ? " Con menos de 3 en la franja no hay percentiles: abre la franja o vuelve a «Todos los minutos»."
            : enLaFranja < COMPARABLES_FIRMES
              ? ` Con menos de ${COMPARABLES_FIRMES}, léelo como tendencia.`
              : ""}
        </p>
      )}
      {cunas.length >= 6 && (
        <div className="hidden rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-white sm:block xl:col-span-3">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-[#C8A96B]">Radiografía de percentiles <span className="text-[11px] font-semibold normal-case tracking-normal text-white/55">· frente a su referencia ({REFERENCIAS.find((r) => r.key === refe)?.label.toLowerCase()}{franja ? `, ${enLaFranja} con minutos parecidos` : ""})</span></p>
          <p className="text-[12px] text-white/55">La cuña llega hasta su percentil; a la derecha con balón, a la izquierda sin balón. Alto siempre es mejor (en las marcadas con ↓ ya está dado la vuelta).</p>
          <div className="mx-auto max-w-[900px]"><RadiografiaPercentiles cunas={cunas} /></div>
        </div>
      )}
      {/* ---- quién es ---- */}
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <div className="flex items-center gap-3">
          <Foto src={ficha?.foto} nombre={j.jugador} size={64} />
          <div className="min-w-0">
            <p className="truncate text-lg font-semibold">{ficha?.nombre ?? j.jugador}</p>
            <p className="text-xs text-white/50">
              {j.edad} años · {PUESTOS.find((p) => p.key === fila.puesto)?.label} · {j.posicion}
            </p>
          </div>
        </div>
        {/* 17/11/2026 (ronda 20): sin índice no se pinta ni la cifra ni su rótulo. */}
        {fila.indice != null && (
          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-4xl font-semibold" style={{ color: colorIndice(fila.indice) }}>
              {fila.indice}
            </span>
            <span className="text-xs text-white/45">
              índice frente a {refLabel.toLowerCase()}
              {fila.ranking ? ` · ${textoRanking(fila.ranking)}` : ""}
            </span>
          </div>
        )}
        {/* Lo que no tiene dato no se nombra: la fila sin valor no sale (07/11/2026). */}
        <dl className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
          {[
            ["Minutos", `${j.minutos}′ en ${j.partidos} partidos`],
            ["Altura · peso", j.altura ? (j.peso ? `${j.altura} cm · ${j.peso} kg` : `${j.altura} cm`) : j.peso ? `${j.peso} kg` : ""],
            ["Pie", j.pie || ""],
            ["Contrato", j.contrato || ""],
            ["Nota media", nota && nota.played ? `${nota.avg.toFixed(1).replace(".", ",")} (${nota.played} partidos)` : ""],
            ["Titularidades", nota ? String(nota.starts) : ""],
            ["Goles · asist.", nota ? `${nota.goals} · ${nota.assists}` : ""],
            ["Seguimientos", seg ? `${seg.n}${seg.ultima ? ` · último ${seg.ultima.split("-").reverse().join("/")}` : ""}` : fila.puesto === "POR" ? "" : "0"],
            [
              "Evolución",
              fila.evolucion ? `${fila.evolucion.salto > 0 ? "+" : ""}${fila.evolucion.salto} pts${fila.evolucion.fiable ? "" : " (poca muestra)"}` : "",
            ],
          ].filter(([, v]) => v).map(([t, v]) => (
            <div key={t} className="contents">
              <dt className="text-white/40">{t}</dt>
              <dd className="text-right text-white/80">{v}</dd>
            </div>
          ))}
        </dl>
      </div>

      {/* ---- fuertes y a mejorar ---- */}
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <p className="text-sm font-semibold">Frente a {refLabel.toLowerCase().replace(" de la categoría", "")} ({puestoLabel})</p>
        <p className="mt-1 text-[11px] text-white/40">Percentil en cada métrica de su puesto: 100 = el mejor del grupo.</p>
        {fila.percentiles.length === 0 ? (
          <p className="mt-4 text-sm text-white/45">No hay bastantes jugadores de su puesto en la referencia para compararle.</p>
        ) : (
          [
            { t: "Donde destaca", lista: fuertes, color: MEJOR },
            { t: "Donde está por debajo", lista: flojos, color: PEOR },
          ].map((g) => (
            <div key={g.t} className="mt-4">
              <p className="mb-2 text-[11px] uppercase tracking-wider text-white/40">{g.t}</p>
              <div className="space-y-2.5">
                {g.lista.map((p) => (
                  <div key={p.metrica.columna} title={p.metrica.comoLeer}>
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="truncate text-white/80">{p.metrica.nombre}</span>
                      <span className="shrink-0 tabular-nums text-white/45">
                        {Number(p.valor.toFixed(2))} · <b style={{ color: g.color }}>P{p.percentil}</b>
                      </span>
                    </div>
                    <div className="mt-1">
                      <Barra valor={p.percentil} color={g.color} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </div>

      {bruta && <DosCifrasPosesion fila={fila} bruta={bruta} posesion={posesion} />}

      {/* ---- los mejores de su edad y la nube ---- */}
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-semibold">Los mejores {refe === "todos" ? "" : refe === "u21" ? "sub-21 " : "sub-23 "}del puesto en la categoría</p>
          {/* 30/11/2026: el mando Escudo · Nombre · Ambos (vale para toda la pantalla). */}
          <SelectorModoEquipo />
        </div>
        <ol className={`mt-3 space-y-1.5 ${verTodos ? "max-h-[440px] overflow-y-auto pr-1" : ""}`}>
          {mejores.map((m, i) => {
            const suyo = m.jugador === j;
            const nuestro = esNuestro(m.jugador);
            const escudo = escudoDe(m.jugador.equipo);
            return (
              <li
                key={`${m.jugador.jugador}-${m.jugador.equipo}`}
                title={m.jugador.equipo}
                className={`flex items-center gap-2 rounded-lg border-l-2 px-2 py-1 text-xs ${
                  suyo ? "border-[#C8A96B] bg-[#C8A96B]/20" : nuestro ? "border-[#C8A96B]/70 bg-[#C8A96B]/[0.08]" : "border-transparent"
                }`}
              >
                <span className={`w-6 tabular-nums ${nuestro ? "font-semibold text-[#C8A96B]" : "text-white/55"}`}>{i + 1}</span>
                {escudo ? (
                  // eslint-disable-next-line @next/next/no-img-element -- escudo pequeño por el proxy propio
                  <img src={escudo} alt="" className="h-4 w-4 shrink-0 object-contain" />
                ) : modoEquipo === "nombre" ? null : (
                  <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-white/10 text-[11px] text-white/60">{m.jugador.equipo.slice(0, 1)}</span>
                )}
                <span className={`min-w-0 flex-1 truncate ${nuestro ? "font-semibold text-[#C8A96B]" : "text-white/80"}`}>
                  {m.jugador.jugador}
                  {/* 30/11/2026: el equipo escrito en «Nombre» (siempre), en «Ambos» con la lista entera y, sin escudo, también en «Escudo». */}
                  {!nuestro && conEquipoEscrito(modoEquipo, verTodos, Boolean(escudo)) ? <span className="ml-1.5 text-[11px] font-normal text-white/55">{m.jugador.equipo}</span> : null}
                </span>
                {nuestro ? <span className="rounded bg-[#C8A96B]/20 px-1 text-[11px] font-semibold tracking-wider text-[#C8A96B]">RMC</span> : null}
                <span className="text-white/55">{m.jugador.edad}</span>
                <span className="w-7 text-right font-semibold tabular-nums" style={{ color: colorIndice(m.indice) }}>
                  {m.indice}
                </span>
              </li>
            );
          })}
        </ol>
        {ranking.length > 8 ? (
          <button
            type="button"
            onClick={() => setVerTodos((v) => !v)}
            className="mt-2 w-full rounded-lg border border-white/10 px-3 py-1.5 text-xs text-white/70 transition hover:border-[#C8A96B]/50 hover:text-[#C8A96B]"
          >
            {verTodos
              ? "Ver sólo los 8 primeros"
              : `Ver todos (${ranking.length})${nuestrosFuera ? ` · ${nuestrosFuera} ${nuestrosFuera === 1 ? "nuestro" : "nuestros"} más abajo` : ""}`}
          </button>
        ) : null}

        <p className="mt-5 text-sm font-semibold">Proyección: edad y nivel</p>
        <p className="mt-1 text-[11px] text-white/40">
          Todos los {puestoLabel} de la categoría con minutos. Arriba a la izquierda, jóvenes que ya rinden.
        </p>
        <Nube puntos={nube} activo={j} />
      </div>
    </div>
  );
}

function Nube({
  puntos,
  activo,
}: {
  puntos: { jugador: FilaJugador; edad: number; indice: number; nuestro: boolean }[];
  activo: FilaJugador;
}) {
  const W = 320;
  const H = 200;
  const edades = puntos.map((p) => p.edad);
  const xMin = Math.min(17, ...edades);
  const xMax = Math.max(34, ...edades);
  const x = (e: number) => 28 + ((e - xMin) / (xMax - xMin)) * (W - 40);
  const y = (i: number) => H - 22 - (i / 100) * (H - 34);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 w-full" role="img" aria-label="Edad frente a índice de nivel">
      <rect x={x(xMin)} y={y(100)} width={x(21.5) - x(xMin)} height={y(0) - y(100)} fill={ORO} opacity={0.07} />
      <text x={x(xMin) + 3} y={y(100) + 10} fontSize={11} fill={ORO} opacity={0.8}>
        sub-21
      </text>
      <line x1={x(xMin)} x2={W - 8} y1={y(50)} y2={y(50)} stroke={tinta(0.15)} strokeDasharray="3 3" />
      {[18, 21, 24, 27, 30, 33].filter((e) => e >= xMin && e <= xMax).map((e) => (
        <text key={e} x={x(e)} y={H - 6} fontSize={11} textAnchor="middle" fill={tinta(0.4)}>
          {e}
        </text>
      ))}
      {[0, 50, 100].map((v) => (
        <text key={v} x={20} y={y(v) + 3} fontSize={11} textAnchor="end" fill={tinta(0.4)}>
          {v}
        </text>
      ))}
      {puntos
        .filter((p) => !p.nuestro)
        .map((p) => (
          <circle key={`${p.jugador.jugador}-${p.jugador.equipo}`} cx={x(p.edad)} cy={y(p.indice)} r={2.6} fill={tinta(0.28)}>
            <title>{`${p.jugador.jugador} (${p.jugador.equipo}), ${p.edad} años · ${p.indice}`}</title>
          </circle>
        ))}
      {puntos
        .filter((p) => p.nuestro)
        .map((p) => {
          const es = p.jugador === activo;
          return (
            <g key={p.jugador.jugador}>
              <circle cx={x(p.edad)} cy={y(p.indice)} r={es ? 5.5 : 3.6} fill={ORO} stroke={es ? "white" : "none"} strokeWidth={1.2}>
                <title>{`${p.jugador.jugador}, ${p.edad} años · ${p.indice}`}</title>
              </circle>
              {es && (
                <text x={x(p.edad) + 7} y={y(p.indice) + 3} fontSize={11} fill={ORO} fontWeight={600}>
                  {p.jugador.jugador.split(" ").slice(-1)[0]}
                </text>
              )}
            </g>
          );
        })}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/*  CONTRA OTROS EQUIPOS                                               */
/* ------------------------------------------------------------------ */

/**
 * Uno de los nuestros contra los de su puesto de los equipos que se elijan,
 * métrica a métrica (06/10/2026).
 *
 * Todos se leen en percentil contra **toda la categoría del puesto** —no
 * contra los sub-21—: aquí la pregunta es «¿es mejor o peor que el lateral
 * del Ibiza?», y para eso los dos tienen que estar medidos con la misma vara.
 * En cada fila se marca el mejor y, arriba, en cuántas le gana el nuestro a
 * cada uno.
 */
function CaraACara({
  fila,
  ficha,
  jugadores,
  opciones,
  onElige,
  equipos,
  equiposSel,
  setEquiposSel,
  escudoDe,
  jornadaDe,
}: {
  fila: FilaComparativa;
  ficha: { id: string; nombre: string; foto?: string } | null | undefined;
  jugadores: FilaJugador[];
  opciones: { f: FilaComparativa; ficha: { nombre: string } | null | undefined }[];
  onElige: (nombre: string) => void;
  equipos: string[];
  equiposSel: string[];
  setEquiposSel: (s: string[]) => void;
  escudoDe: (equipo: string) => string | null;
  jornadaDe: (equipo: string) => JornadaDeEquipo | null;
}) {
  const [todas, setTodas] = useState(false);
  const puesto = fila.puesto;
  const nuestro = fila.jugador;

  const categoria = useMemo(() => referenciaDe(jugadores, puesto, "todos"), [jugadores, puesto]);

  const rivales = useMemo(
    () =>
      jugadores
        .filter(
          (j) =>
            j.temporada === "actual" &&
            j.minutos >= MINUTOS_MINIMOS &&
            equiposSel.includes(j.equipo) &&
            puestoDe(j.posicion) === puesto,
        )
        .sort((a, b) => b.minutos - a.minutos)
        .slice(0, 12),
    [jugadores, equiposSel, puesto],
  );

  /* Las métricas del puesto, por grupos; «las clave» son las tres primeras de cada grupo. */
  const metricas = useMemo(() => {
    const delPuesto = metricasDe(puesto).filter((m) => m.mejorAlto !== null);
    return gruposDe(puesto).flatMap((g) => {
      const suyas = delPuesto.filter((m) => m.grupo === g);
      return (todas ? suyas : suyas.slice(0, 3)).map((m) => ({ ...m, grupoRotulo: g }));
    });
  }, [puesto, todas]);

  const columnas = [nuestro, ...rivales];

  const celda = (j: FilaJugador, columna: string) => {
    const valor = valorDe(j, columna);
    if (valor === null) return null;
    const fiable = volumenDelPorcentaje(j, columna).fiable;
    const m = METRICA_JUGADOR_POR_COLUMNA.get(columna);
    const percentil = fiable
      ? percentilEnPlantilla(
          valor,
          categoria
            .filter((c) => volumenDelPorcentaje(c, columna).fiable)
            .map((c) => valorDe(c, columna))
            .filter((v): v is number => v !== null),
          m?.mejorAlto ?? true,
        )
      : null;
    return { valor, percentil };
  };

  const tabla = metricas.map((m) => ({ m, celdas: columnas.map((j) => celda(j, m.columna)) }));

  /* En cuántas le gana el nuestro a cada uno (sólo donde los dos tienen percentil). */
  const marcador = rivales.map((_, i) => {
    let gana = 0;
    let de = 0;
    for (const t of tabla) {
      const a = t.celdas[0]?.percentil;
      const b = t.celdas[i + 1]?.percentil;
      if (a == null || b == null) continue;
      de++;
      if (a > b) gana++;
    }
    return { gana, de };
  });

  const indices = columnas.map((j) => indiceDe(percentilesDe(j, categoria, puesto)));
  const puestoLabel = PUESTOS.find((p) => p.key === puesto)?.label.toLowerCase() ?? "";

  return (
    <div className="mt-6 grid gap-4 xl:grid-cols-[300px_1fr]">
      <aside className="space-y-4">
        <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-white/40">
          Nuestro jugador
          <select
            value={nuestro.jugador}
            onChange={(e) => onElige(e.target.value)}
            className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm normal-case tracking-normal text-white"
          >
            {[...opciones]
              .sort((a, b) => (a.ficha?.nombre ?? a.f.jugador.jugador).localeCompare(b.ficha?.nombre ?? b.f.jugador.jugador, "es"))
              .map((x) => (
                <option key={x.f.jugador.jugador} value={x.f.jugador.jugador} className="bg-[#11161C]">
                  {x.ficha?.nombre ?? x.f.jugador.jugador} · {PUESTOS.find((p) => p.key === x.f.puesto)?.label}
                </option>
              ))}
          </select>
        </label>
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <p className="text-[11px] uppercase tracking-wider text-white/40">Contra los {puestoLabel} de</p>
          <div className="mt-2">
            <SelectorEquipos equipos={equipos} sel={equiposSel} setSel={setEquiposSel} escudoDe={escudoDe} jornadaDe={jornadaDe} />
          </div>
          {/* 16/11/2026 (jueces): del cara a cara a la plantilla de ese rival, ya elegido. */}
          {equiposSel.length > 0 && (
            <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
              {equiposSel.map((e) => (
                <Link key={e} href={`/rivals?equipo=${encodeURIComponent(e)}`} className="font-medium text-[#C8A96B] underline-offset-2 hover:underline">
                  Plantilla de {e} →
                </Link>
              ))}
            </p>
          )}
        </div>
        <Explicativo>
        <p className="text-[11px] leading-relaxed text-white/35">
          Percentil de cada uno contra todos los {puestoLabel} de la categoría con al menos 90′ (P100 = el mejor). Entran los
          de su puesto de esos equipos con 90′ o más, de más a menos minutos. Los porcentajes de muy pocas acciones se enseñan sin
          percentil.
        </p>
        </Explicativo>
      </aside>

      <div className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        {equiposSel.length === 0 ? (
          <p className="py-10 text-center text-sm text-white/45">
            Elige uno o varios equipos a la izquierda para poner a {ficha?.nombre ?? nuestro.jugador} frente a sus {puestoLabel}.
          </p>
        ) : rivales.length === 0 ? (
          <p className="py-10 text-center text-sm text-white/45">
            Esos equipos no tienen {puestoLabel} con 90′ o más esta temporada.
          </p>
        ) : (
          <>
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold">
                {ficha?.nombre ?? nuestro.jugador} frente a {rivales.length} {puestoLabel}
              </p>
              <div className="flex gap-1.5">
                <Chip activo={!todas} onClick={() => setTodas(false)}>
                  Las clave
                </Chip>
                <Chip activo={todas} onClick={() => setTodas(true)}>
                  Todas las de su puesto
                </Chip>
              </div>
            </div>
            {/* La columna fija va en bg-[#0F141B], que la tabla del modo día
                traduce; el #0f1419 de antes no estaba y en modo día salía un
                bloque negro con el texto oscuro encima (19/10/2026). */}
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="align-bottom">
                    <th className="sticky left-0 z-10 min-w-[170px] bg-[#0F141B] py-2 pr-3 text-left font-normal text-white/40">Métrica</th>
                    {columnas.map((j, i) => {
                      const escudo = escudoDe(j.equipo);
                      return (
                        <th key={`${j.jugador}-${j.equipo}`} className="min-w-[92px] px-1.5 py-2 text-center font-normal">
                          <div className="flex flex-col items-center gap-1">
                            {i === 0 ? (
                              <Foto src={ficha?.foto} nombre={j.jugador} size={28} />
                            ) : escudo ? (
                              // eslint-disable-next-line @next/next/no-img-element -- escudo pequeño por el proxy propio
                              <img src={escudo} alt="" className="h-6 w-6 object-contain" />
                            ) : (
                              <span className="h-6 w-6" />
                            )}
                            <span className={`leading-tight ${i === 0 ? "font-semibold text-[#C8A96B]" : "text-white/80"}`}>
                              {i === 0 ? ficha?.nombre ?? j.jugador : j.jugador}
                            </span>
                            <span className="text-[11px] text-white/35">
                              {j.edad} años · {j.minutos}′
                            </span>
                            {i > 0 && marcador[i - 1].de > 0 && (
                              <span
                                className="rounded-full px-1.5 py-0.5 text-[11px]"
                                style={{
                                  background: `${marcador[i - 1].gana * 2 >= marcador[i - 1].de ? MEJOR : PEOR}22`,
                                  color: marcador[i - 1].gana * 2 >= marcador[i - 1].de ? MEJOR : PEOR,
                                }}
                                title={`El nuestro es mejor en ${marcador[i - 1].gana} de ${marcador[i - 1].de} métricas`}
                              >
                                le gana {marcador[i - 1].gana}/{marcador[i - 1].de}
                              </span>
                            )}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {/* 17/11/2026 (ronda 20): la celda sin índice va vacía y, si nadie lo tiene, la fila no sale. */}
                  {indices.some((v) => v != null) && (
                    <tr className="border-t border-white/[0.08]">
                      <td className="sticky left-0 z-10 bg-[#0F141B] py-2 pr-3 font-medium text-white/80">Índice del puesto</td>
                      {indices.map((v, i) => (
                        <td key={i} className="px-1.5 text-center text-sm font-semibold tabular-nums" style={v != null ? { color: colorIndice(v) } : undefined}>
                          {v ?? ""}
                        </td>
                      ))}
                    </tr>
                  )}
                  {tabla.map(({ m, celdas }, k) => {
                    const mejor = Math.max(...celdas.map((c) => c?.percentil ?? -1));
                    const nuevoGrupo = k === 0 || tabla[k - 1].m.grupoRotulo !== m.grupoRotulo;
                    return (
                      <Fragment key={m.columna}>
                        {nuevoGrupo && (
                          <tr>
                            <td colSpan={columnas.length + 1} className="pb-1 pt-3 text-[11px] uppercase tracking-wider text-white/35">
                              {m.grupoRotulo}
                            </td>
                          </tr>
                        )}
                        <tr className="border-t border-white/[0.05]" title={m.comoLeer}>
                          <td className="sticky left-0 z-10 bg-[#0F141B] py-1.5 pr-3 text-white/70">{m.nombre}</td>
                          {celdas.map((c, i) => (
                            <td key={i} className={`px-1.5 py-1.5 text-center ${i === 0 ? "bg-[#C8A96B]/[0.06]" : ""}`}>
                              {c ? (
                                <div className="flex flex-col items-center leading-tight">
                                  <span
                                    className="tabular-nums"
                                    style={{
                                      color: c.percentil === null ? tinta(0.45) : c.percentil === mejor ? MEJOR : tinta(0.85),
                                      fontWeight: c.percentil !== null && c.percentil === mejor ? 700 : 400,
                                    }}
                                  >
                                    {formatea(c.valor)}
                                  </span>
                                  <span className="text-[11px] text-white/35">{c.percentil === null ? "poca muestra" : `P${c.percentil}`}</span>
                                </div>
                              ) : (
                                /* 27/11/2026 (fútbol, ronda 10): sin dato, la celda vacía (sin «—»). */
                                null
                              )}
                            </td>
                          ))}
                        </tr>
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {/* 27/11/2026 (análisis, ronda 10): el sentido del percentil, en la propia leyenda de la rejilla. */}
            <p className="mt-3 text-xs text-white/55">P = percentil en su puesto: P50 es la media del puesto; más es mejor. En verde, el mejor de cada fila. «Le gana» cuenta las métricas con percentil de los dos.</p>
          </>
        )}
      </div>
    </div>
  );
}
