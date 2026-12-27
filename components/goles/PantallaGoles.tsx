"use client";

/*
|--------------------------------------------------------------------------
| ANÁLISIS DE GOLES (13/10/2026)
|--------------------------------------------------------------------------
|
| Los goles de un equipo y los de toda la liga, por franjas de minutos a
| medida (cada 15 y los descuentos aparte, por defecto), como local y como
| visitante, con los remates de Wyscout al lado, y la tipología de los goles
| de nuestros partidos (la hoja del cuerpo técnico: ataque organizado,
| transición y ABP). Los datos y de dónde sale cada uno: `lib/goles/analisis.ts`.
*/

import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { CircleCheck, Clock, Crosshair, Goal, Home, LayoutDashboard, Lightbulb, ListOrdered, Microscope, Shapes, Trophy } from "lucide-react";

import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { AbpHeader, Button, Dialog, Notice, Panel, SaveState, Segmented, Select, StatCard, StatRow } from "@/components/abp/ui";
import { FichaGol, VerGol, type CambiaFicha } from "@/components/goles/FichaGol";
import { opcionesDeAccion, useMenuAccion } from "@/components/video/MenuAccion";
import { DOC_TECNICO_MANUAL, fichaCoherente, fichaDe, nombreAccion, nombreCampo, nombreFase, tieneFicha, type FichaManual, type FichasManuales, type FichaTecnica } from "@/lib/goles/tecnico";
import { MEJOR, ORO, PEOR, tinta, type Punto } from "@/components/data/graficas";
import { urlGolesDelEquipo } from "@/lib/rivals/goles-en-video";
import { urlPostDelPartido } from "@/lib/post-partido";
import { VistaVisualDetalle } from "@/components/ui/VistaVisual";
import { Bloque, Desplegable, Segmentos } from "@/components/ui/kit";
import { Lectura } from "@/components/data/formas";
import { Pestanas, usePestanaUrl } from "@/components/analisis/Pestanas";
import { Explicativo, useTextosExplicativos } from "@/components/ui/textos-analisis";
import { GraficasTipologia, type GolConTipo } from "@/components/goles/GraficasTipologia";
import { EnlacesRapidos } from "@/components/ui/EnlacesRapidos";
import { NubeGoles } from "@/components/goles/NubeGoles";
import { EtiquetaEquipo } from "@/components/data/visual/EtiquetaEquipo";
import { GolesCampoVideo } from "@/components/goles/GolesCampoVideo";
import { useOpta } from "@/app/opta/_piezas/useOpta";
import { equiposDe } from "@/app/opta/_piezas/eventos";
import { fechaCorta as fechaCortaOpta } from "@/lib/opta-analisis";
import { conRivalEnUrl } from "@/lib/rivals/rival-en-curso";
import { avisoMuestra, loImportante, lecturaBalance, lecturaCondicion, lecturaFranjas, lecturaPrimero, lecturaTipologia, tramoLargo, tramosClave } from "@/lib/goles/lecturas";
import { useRemoteDoc } from "@/hooks/useRemoteDoc";
import { useCalendario } from "@/hooks/useCalendario";
import { useProximoRival } from "@/hooks/useAbpLigas";
import { nombreEquipo } from "@/lib/equipos";
import { comoNuestro, soloDia } from "@/lib/castilla/calendario";
import { mismoEquipo } from "@/lib/data-analisis/nombres";
import {
  CASTILLA,
  DOC_GOLES,
  DOC_TIPOLOGIA_MANUAL,
  FASES,
  GOLES_VACIO,
  NOMBRE_TIPO,
  fmt,
  franjaDe,
  franjas,
  franjasACortes,
  golesDe,
  ladoDe,
  marcadorTras,
  media,
  primerGol,
  rotuloMinuto,
  type Franja,
  type GolesDoc,
  type Lado,
  type RematesWyscout,
  type TipoGol,
  type TipologiaManual,
} from "@/lib/goles/analisis";

type Condicion = "todos" | Lado;

/*
| 03/11/2026: casa o fuera, en la dirección (`?lugar=casa|fuera`) para que un
| enlace abra ya filtrado. Es el mismo filtro que la «Condición» de los mandos
| y se repite encima del resumen (petición del analista).
*/
const LUGARES = ["todos", "casa", "fuera"] as const;
type Lugar = (typeof LUGARES)[number];
const CONDICION_DE: Record<Lugar, Condicion> = { todos: "todos", casa: "local", fuera: "visitante" };
const OPCIONES_LUGAR: { key: Lugar; label: string }[] = [
  { key: "todos", label: "Todos" },
  { key: "casa", label: "Casa" },
  { key: "fuera", label: "Fuera" },
];
/** «en casa» / «fuera», para los textos. */
const rotuloLugar = (c: Condicion) => (c === "local" ? "en casa" : c === "visitante" ? "fuera" : "");

const TAMANOS = [5, 10, 15, 30, 45];

const VISTAS = ["resumen", "minutos", "casa", "tipo", "goles", "campo"] as const;
type Vista = (typeof VISTAS)[number];

/* Un motivo que habla de las fuentes (Hudl, timeline…) es método, no fútbol: sólo con los textos explicativos encendidos. */
const esMetodo = (t: string) => /hudl|timeline|besoccer|wyscout|táctica/i.test(t);

const pct = (n: number, d: number) => (d > 0 ? `${Math.round((n / d) * 100)} %` : "");

/* ------------------------------------------------------------------ */
/*  Piezas                                                             */
/* ------------------------------------------------------------------ */

/**
 * Dos gráficas en espejo, una encima de otra: arriba los goles a favor y
 * abajo los en contra, con el número encima de cada barra y la media de la
 * liga como raya. Entre las dos partes, una línea de descanso. Antes iban las
 * dos barras pegadas por franja y había que mirar la leyenda para saber cuál
 * era cuál.
 */
function GraficaFranjas({
  filas,
  alVideo,
  conLeyenda = true,
  propia,
}: {
  /** 27/12/2026 (jueces, partido y visual): los goles en propia puerta de cada lado (BeSoccer), a la vista junto al total: el campo de Opta no los cuenta (no son remates). */
  propia?: { favor: number; contra: number };
  /** 17/12/2026 (estilo común): sin la leyenda de texto bajo el gráfico (va al ⓘ del Bloque: `leyendaFranjas`). */
  conLeyenda?: boolean;
  filas: { franja: Franja; gf: number; gc: number; ligaPP: number; ligaContraPP: number; partidos: number }[];
  /** «Ver en vídeo» los goles de un tramo (a favor o en contra), en el bloque del campo y el vídeo de arriba. */
  alVideo?: (f: Franja, lado: "favor" | "contra") => void;
}) {
  const totalF = filas.reduce((a, f) => a + f.gf, 0);
  const totalC = filas.reduce((a, f) => a + f.gc, 0);
  const partidosBase = filas[0]?.partidos ?? 0;
  const max = Math.max(0.01, ...filas.flatMap((f) => [media(f.gf, f.partidos), media(f.gc, f.partidos), f.ligaPP, f.ligaContraPP]));
  const alto = (v: number) => `${Math.max(0, Math.min(100, (v / max) * 100))}%`;
  /*
  | 20/11/2026 (ronda 4, análisis): el tramo que más pesa (el del titular) con
  | menos de 5 goles se marca como tendencia en la propia barra, no sólo en el
  | titular.
  */
  /* 14/12/2026 (jueces, segunda vuelta): toda franja con goles pero menos de 5 se marca en la barra (borde discontinuo y «*»), no sólo la que más pesa. */
  const fila = (aFavor: boolean) => (
    <div className={`flex h-24 gap-1 sm:gap-2 ${aFavor ? "items-end" : "items-start"}`}>
      {filas.map((f, i) => {
        const goles = aFavor ? f.gf : f.gc;
        const pp = media(goles, f.partidos);
        const liga = aFavor ? f.ligaPP : f.ligaContraPP;
        const color = aFavor ? ORO : PEOR;
        const descanso = i > 0 && f.franja.parte === 2 && filas[i - 1].franja.parte === 1;
        const esTendencia = goles > 0 && goles < 5;
        const total = aFavor ? totalF : totalC;

        return (
          <div key={f.franja.clave} className={`relative flex h-full min-w-0 flex-1 justify-center ${aFavor ? "items-end" : "items-start"} ${descanso ? "border-l border-dashed border-white/20 pl-1 sm:pl-2" : ""}`}>
            <div
              className={`relative w-3/5 max-w-[34px] transition-[height] duration-500 ${aFavor ? "rounded-t" : "rounded-b"}`}
              style={{ height: alto(pp), backgroundColor: color, opacity: goles ? 1 : 0.25, minHeight: 2, ...(esTendencia ? { outline: `1.5px dashed ${tinta(0.7)}`, outlineOffset: 2 } : {}) }}
              title={`${f.franja.nombre} · ${aFavor ? "a favor" : "en contra"}: ${goles} de ${total} (${fmt(pp)} por partido; liga ${fmt(liga)})${esTendencia ? " · tendencia, menos de 5 goles" : ""}`}
            />
            {/* 20/11/2026 (jueces, ronda 5): el número va FUERA de la barra, como hermano y con la tinta del texto: dentro se medía «4 *» naranja sobre naranja (1,0). */}
            <span
              className="pointer-events-none absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-[11px] font-semibold tabular-nums"
              style={{ [aFavor ? "bottom" : "top"]: `calc(${alto(pp)} + 2px)`, color: goles ? tinta(0.9) : tinta(0.55) }}
            >
              {/* 05/12/2026 (jueces, análisis): sin los «0» repetidos; la franja sin goles se queda en la raya de la liga. */}
              {/* 14/12/2026 (jueces, tercera vuelta): «2* de 18» se leía como una fracción rara. Ahora «2 goles» (en el móvil, la cifra);
                  la base («de 18») va en el título de cada mitad y la tendencia es el borde discontinuo, explicado en la leyenda. */}
              {/* 17/12/2026 (estilo común, fútbol): sólo la cifra, en Geist Mono; «goles ▶» se quita de las 16 barras (la base y el ▶ van al ⓘ). */}
              <span className="font-mono">{goles || ""}</span>
            </span>
            {alVideo && goles > 0 ? (
              <button
                type="button"
                onClick={() => alVideo(f.franja, aFavor ? "favor" : "contra")}
                className="absolute inset-0 cursor-pointer rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#C8A96B]"
                aria-label={`Ver en vídeo los ${goles} goles ${aFavor ? "a favor" : "en contra"} del tramo ${f.franja.nombre}`}
                title={`Ver en vídeo los goles ${aFavor ? "a favor" : "en contra"} del tramo ${f.franja.nombre}`}
              />
            ) : null}
            <div
              className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed"
              style={{ [aFavor ? "bottom" : "top"]: alto(liga), borderColor: tinta(0.5) }}
              title={`Liga: ${fmt(liga)} por equipo y partido`}
            />
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="min-w-0">
      <p className="mb-5 text-[11px] uppercase tracking-[0.16em]" style={{ color: ORO }}>
        Goles a favor <span className="normal-case tracking-normal text-white/55">· {totalF} en {partidosBase} {partidosBase === 1 ? "partido" : "partidos"}{propia?.favor ? ` · ${totalF - propia.favor} de remate y ${propia.favor} en propia puerta` : ""}</span>
      </p>
      {fila(true)}
      <div className="my-1 flex gap-1 border-y border-white/10 py-1.5 sm:gap-2">
        {filas.map((f, i) => (
          <span
            key={f.franja.clave}
            className={`min-w-0 flex-1 whitespace-nowrap text-center text-[11px] tracking-tight tabular-nums ${f.franja.descuento ? "font-semibold text-[#C8A96B]" : "text-white/55"} ${i > 0 && f.franja.parte === 2 && filas[i - 1].franja.parte === 1 ? "border-l border-dashed border-white/20" : ""}`}
          >
            {f.franja.nombre}
          </span>
        ))}
      </div>
      {fila(false)}
      <p className="mt-5 text-[11px] uppercase tracking-[0.16em]" style={{ color: PEOR }}>
        Goles en contra <span className="normal-case tracking-normal text-white/55">· {totalC} en {partidosBase} {partidosBase === 1 ? "partido" : "partidos"}{propia?.contra ? ` · ${totalC - propia.contra} de remate y ${propia.contra} en propia puerta` : ""}</span>
      </p>
      {/* 27/12/2026 (jueces, análisis): la raya discontinua, explicada a la vista también cuando la leyenda va al ⓘ. */}
      {!conLeyenda ? (
        <p className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-white/60">
          <span className="w-4 border-t-2 border-dashed" style={{ borderColor: tinta(0.5) }} aria-hidden /> Raya = media de la liga en ese tramo
        </p>
      ) : null}

      {conLeyenda ? <LeyendaFranjas filas={filas} alVideo={Boolean(alVideo)} /> : null}
    </div>
  );
}

/** La leyenda de las franjas: bajo el gráfico en Detalle, al ⓘ del Bloque en Visual (17/12/2026). */
function LeyendaFranjas({ filas, alVideo }: { filas: { franja: Franja; gf: number; gc: number }[]; alVideo: boolean }) {
  const hayTendencia = filas.some((f) => (f.gf > 0 && f.gf < 5) || (f.gc > 0 && f.gc < 5));
  const hayDescuento = filas.some((f) => f.franja.descuento);
  return (
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-white/60">
        <span>La altura es por partido; el número, los goles (sin número: ninguno).</span>
        {/* 20/11/2026 (ronda 4, marketing): qué son las columnas del añadido, en el gráfico. */}
        {hayDescuento ? <span>45+′ y 90+′: los goles en el tiempo añadido de cada parte.</span> : null}
        {hayTendencia ? <span>Borde discontinuo: tendencia, menos de 5 goles en ese tramo.</span> : null}
        {alVideo ? <span>▶ Pulsa una barra para ver esos goles en vídeo, arriba.</span> : null}
        <span className="inline-flex items-center gap-1.5">
          <span className="w-4 border-t-2 border-dashed" style={{ borderColor: tinta(0.5) }} /> Lo que marca (o encaja) un equipo medio de la liga
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 border-l border-dashed border-white/40" /> Raya del descanso: a la izquierda la 1.ª parte, a la derecha la 2.ª
        </span>
      </div>
  );
}

type FilaTabla = ReactNode[] | { seccion: string };

/* 29/10/2026: `ocultaMovil` quita columnas por debajo de sm (a 390 px se perdían sin aviso las de la derecha). */
function Tabla({ cabeza, filas, pie, ocultaMovil = [] }: { cabeza: string[]; filas: FilaTabla[]; pie?: ReactNode[]; ocultaMovil?: number[] }) {
  const oculta = (i: number) => (ocultaMovil.includes(i) ? " hidden sm:table-cell" : "");
  return (
    <div className="min-w-0 overflow-x-auto">
      <table className={`w-full text-sm ${ocultaMovil.length ? "sm:min-w-[420px]" : "min-w-[420px]"}`}>
        <thead>
          <tr className="border-b border-white/10 text-[11px] uppercase tracking-[0.14em] text-white/40">
            {cabeza.map((c, i) => (
              <th key={i} className={`px-3 py-2 font-medium ${i === 0 ? "text-left" : "text-right"}${oculta(i)}`}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((fila, i) =>
            Array.isArray(fila) ? (
              <tr key={i} className="border-b border-white/[0.06] last:border-0">
                {fila.map((celda, j) => (
                  <td key={j} className={`px-3 py-1.5 tabular-nums ${j === 0 ? "text-left text-white/75" : "text-right text-white/85"}${oculta(j)}`}>
                    {celda}
                  </td>
                ))}
              </tr>
            ) : (
              <tr key={i} className="bg-white/[0.05]">
                <td colSpan={cabeza.length} className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/60">
                  {fila.seccion}
                </td>
              </tr>
            ),
          )}
        </tbody>
        {pie ? (
          <tfoot>
            <tr className="border-t border-white/15 font-semibold">
              {pie.map((celda, j) => (
                <td key={j} className={`px-3 py-2 tabular-nums ${j === 0 ? "text-left text-white/75" : "text-right text-white"}${oculta(j)}`}>
                  {celda}
                </td>
              ))}
            </tr>
          </tfoot>
        ) : null}
      </table>
    </div>
  );
}

/**
 * Un valor del equipo frente a la liga: verde y ▲ si es mejor, naranja y ▼
 * si es peor (más de un 10 %), y nada si está en la media. La flecha va por
 * si el color no se distingue (modo día, pantalla del vestuario).
 */
function Contra({ valor, liga, mejorAlto, dec = 1, sufijo = "", n, sinBase = false }: { valor: number; liga: number; mejorAlto: boolean; dec?: number; sufijo?: string; n?: number; sinBase?: boolean }) {
  /* 29/10/2026: con menos de 5 partidos la flecha no juzga: gris y con los partidos a la vista. */
  const corta = n !== undefined && n < 5;
  /* Con valores que pueden ser negativos (goles menos xG) el 10 % no vale: se mira la diferencia. */
  const margen = liga > 0 ? liga * 0.1 : 0.1;
  const mejor = !corta && (mejorAlto ? valor > liga + margen : valor < liga - margen);
  const peor = !corta && (mejorAlto ? valor < liga - margen : valor > liga + margen);

  return (
    <span style={{ color: mejor ? MEJOR : peor ? PEOR : undefined }} title={`Liga: ${fmt(liga, dec)}${sufijo}`}>
      {mejor ? "▲ " : peor ? "▼ " : ""}
      {fmt(valor, dec)}
      {sufijo}
      {corta && !sinBase ? ` (${n} ${n === 1 ? "partido" : "partidos"})` : ""}
    </span>
  );
}

/** «1-15' y 16-30'»: las franjas empatadas en lo más alto. */
function franjasTop(filas: { franja: Franja; gf: number; gc: number }[], k: "gf" | "gc") {
  const max = Math.max(0, ...filas.map((f) => f[k]));

  if (!max) return null;

  const top = filas.filter((f) => f[k] === max).map((f) => f.franja.nombre);

  return { nombre: top.length > 2 ? `${top.length} franjas` : top.join(" y "), goles: max, empate: top.length > 1, tramos: top };
}

/**
 * 11/11/2026 (expertos, ronda 2): la tarjeta de tramo con pocos goles. Antes
 * decía «Sin tramo claro» a cuerpo grande y llamaba «el que más» al tramo más
 * por encima de la liga (45+' con 2 goles cuando otros tenían 3). Ahora: el
 * tramo con más goles, con su base y «tendencia», y aparte el que más se
 * separa de la liga si es otro.
 */
/** Desde cuántos goles un tramo es «el mejor» o «el más débil» con su color (16/11/2026). */
const TRAMO_CON_PESO = 6;

function tarjetaTramoCorto(
  top: { nombre: string; goles: number; tramos: string[] },
  total: number,
  partidos: number,
  sobreLiga: { nombre: string; goles: number; pp: number; liga: number } | undefined,
  lado: "a favor" | "en contra",
  conLiga: boolean,
) {
  const value = top.tramos.length > 2 ? `${top.tramos.length} tramos con ${top.goles}` : top.tramos.join(" y ");
  const nombres = top.tramos.length > 2 ? `${top.tramos.join(", ")}: ` : "";
  const otro =
    conLiga && sobreLiga && !top.tramos.includes(sobreLiga.nombre)
      ? ` · el más por encima de la liga, ${tramoLargo(sobreLiga.nombre)}: ${sobreLiga.goles} (${fmt(sobreLiga.pp)} por partido; liga ${fmt(sobreLiga.liga)})`
      : "";

  return {
    value,
    hint: `${nombres}${top.goles} de ${total} ${lado}${top.tramos.length > 1 ? " cada uno" : ""} · tendencia, ${partidos} ${partidos === 1 ? "partido" : "partidos"}${otro}`,
  };
}

/* ------------------------------------------------------------------ */
/*  Pantalla                                                           */
/* ------------------------------------------------------------------ */

/** Un parámetro de la dirección, sin `useSearchParams` (no pide Suspense). */
const suscribeUrl = (aviso: () => void) => {
  window.addEventListener("popstate", aviso);

  return () => window.removeEventListener("popstate", aviso);
};

function useParametroUrl(nombre: string) {
  return useSyncExternalStore(suscribeUrl, () => new URLSearchParams(window.location.search).get(nombre) ?? "", () => "");
}

export function PantallaGoles() {
  const { value: doc, status, reload } = useRemoteDoc<GolesDoc>({ key: DOC_GOLES, kind: "goles", fallback: GOLES_VACIO });
  /*
  | 30/10/2026: un tope a la espera. Si el documento no llega en 20 s (o
  | falla), se dice y se ofrece «Reintentar» en vez del esqueleto para
  | siempre (análisis).
  */
  const [agotado, setAgotado] = useState(false);
  const sinPartidos = !(doc.partidos ?? []).length;
  /*
  | 20/11/2026 (ronda 4, análisis): Opta y BeSoccer no llegan a la misma fecha.
  | La cabecera lleva el sello de las dos: hasta qué día llega Opta (el último
  | partido de su evento a evento) y hasta qué jornada BeSoccer.
  */
  const { datos: optaDatos } = useOpta();
  const optaUltima = useMemo(() => {
    let ultima = "";
    for (const f of optaDatos?.partidos ?? []) {
      const v = String((f as Record<string, unknown>).fecha ?? "");
      if (/^\d{4}-\d{2}-\d{2}/.test(v) && v > ultima) ultima = v;
    }
    return ultima;
  }, [optaDatos]);
  const optaHasta = optaUltima ? fechaCortaOpta(optaUltima) : "";

  useEffect(() => {
    if (status !== "loading" || !sinPartidos) return;

    const reloj = setTimeout(() => setAgotado(true), 20_000);

    return () => clearTimeout(reloj);
  }, [status, sinPartidos]);
  /* 17/12/2026 (estilo común): sin el botón «Filtros» del móvil; los mandos son ya una sola fila (equipo ▾, condición, jornadas ▾). */
  const manual = useRemoteDoc<TipologiaManual>({ key: DOC_TIPOLOGIA_MANUAL, kind: "goles", fallback: {} });
  /* 03/11/2026: la ficha técnica de cada gol nuestro, lo que corrige o añade el cuerpo técnico (lib/goles/tecnico.ts). Se guarda sola. */
  const tecnicoManual = useRemoteDoc<FichasManuales>({ key: DOC_TECNICO_MANUAL, kind: "goles", fallback: {}, debounce: 1200 });
  const [golAbierto, setGolAbierto] = useState<string | null>(null);
  const { abre: abreMenu, menu: menuAccion } = useMenuAccion();

  const todos = useMemo(() => doc.partidos ?? [], [doc.partidos]);
  const jornadas = useMemo(() => [...new Set(todos.map((p) => p.jornada))].sort((a, b) => a - b), [todos]);
  const ultima = jornadas.at(-1) ?? 1;

  const equipos = useMemo(() => [...new Set(todos.flatMap((p) => [p.local, p.visitante]))].sort((a, b) => a.localeCompare(b, "es")), [todos]);
  /*
  | 06/12/2026 (expertos, 2.ª vuelta): el desplegable salía en blanco cuando los
  | goles de BeSoccer aún no habían llegado (o no llegaban). Sin ellos, los
  | equipos salen de Opta, que es de donde viene lo primero de la pantalla (el
  | campo y el vídeo).
  */
  const equiposOpta = useMemo(() => (optaDatos ? equiposDe(optaDatos).map((e) => e.equipo) : []), [optaDatos]);
  const equiposSelector = equipos.length ? equipos : equiposOpta;
  const nuestroNombre = equiposSelector.find((e) => mismoEquipo(e, CASTILLA)) ?? CASTILLA;
  /* 16/11/2026 (marketing): en el selector, el Castilla y el próximo rival arriba; el resto, por orden alfabético. */
  const proximoRival = useProximoRival();
  const equiposEnOrden = useMemo(() => {
    const rival = proximoRival ? equiposSelector.find((e) => mismoEquipo(e, proximoRival)) : undefined;
    const arriba = [nuestroNombre, ...(rival && rival !== nuestroNombre ? [rival] : [])].filter((e) => equiposSelector.includes(e));
    return [...arriba, ...equiposSelector.filter((e) => !arriba.includes(e)).sort((a, b) => a.localeCompare(b, "es"))];
  }, [equiposSelector, nuestroNombre, proximoRival]);

  const [equipoElegido, setEquipo] = useState<string | null>(null);
  /*
  | 16/11/2026 (goles del rival en vídeo): `?equipo=` abre la pantalla con ese
  | equipo ya elegido (portada, Plantillas rivales, Scout colectivo, Plan de
  | partido) y `?lado=contra`, «En el campo» en sus goles encajados. El nombre
  | se casa con los del documento por `mismoEquipo`.
  */
  const equipoPedido = useParametroUrl("equipo");
  const ladoPedido = useParametroUrl("lado") === "contra" ? "contra" : "favor";
  /* 18/11/2026: un enlace de esta misma pantalla a otro equipo («Cómo marca el …») manda sobre lo elegido en el desplegable. */
  const [equipoPedidoVisto, setEquipoPedidoVisto] = useState(equipoPedido);
  if (equipoPedido !== equipoPedidoVisto) {
    setEquipoPedidoVisto(equipoPedido);
    setEquipo(null);
  }
  const equipoDeUrl = equipoPedido ? (equiposSelector.find((e) => e === equipoPedido) ?? equiposSelector.find((e) => mismoEquipo(e, equipoPedido)) ?? (equiposSelector.length ? undefined : equipoPedido)) : undefined;
  const [lugar, setLugar] = usePestanaUrl<Lugar>("lugar", LUGARES, "todos");
  const condicion = CONDICION_DE[lugar];
  const [desde, setDesde] = useState<number | null>(null);
  const [hasta, setHasta] = useState<number | null>(null);
  const [tamano, setTamano] = useState(15);
  const [cortes, setCortes] = useState("");
  const [descuentos, setDescuentos] = useState(true);
  /* 14/12/2026 (jueces, segunda vuelta): «Ver en vídeo» desde cada tramo de las franjas; vale sólo para el equipo con el que se pidió. */
  const [tramoVideo, setTramoVideo] = useState<{ equipo: string; clave: string; lado: "favor" | "contra" } | null>(null);
  const [vista, setVista] = usePestanaUrl<Vista>("vista", VISTAS, "resumen");
  const explicativos = useTextosExplicativos();

  /*
  | 18/11/2026 (petición del analista): sin `?equipo=` ni elección, la pantalla
  | abre con el próximo rival (sus goles en el campo y en vídeo, lo primero);
  | el Castilla sigue el primero del desplegable.
  */
  /* 06/12/2026: si el próximo rival no está en ninguna lista todavía, se elige igual por su nombre (nunca un desplegable en blanco). */
  const rivalEnLista = proximoRival && !mismoEquipo(proximoRival, CASTILLA) ? (equiposSelector.find((e) => mismoEquipo(e, proximoRival)) ?? (equiposSelector.length ? undefined : proximoRival)) : undefined;
  const equipo = equipoElegido ?? equipoDeUrl ?? rivalEnLista ?? nuestroNombre;
  const esNuestro = mismoEquipo(equipo, CASTILLA);
  /* 19/10/2026: con «desde» por detrás de «hasta» (J9 a J4) la pantalla se
     quedaba entera a cero sin decir por qué. Se lee como el tramo entre las
     dos, en el orden que sea. */
  const jA = desde ?? jornadas[0] ?? 1;
  /* «Hasta» abre en la última jornada con partido DEL EQUIPO, no en la última de la
     liga: si a él le falta la J9, decir «jornadas 1 a 9» lo cuenta como jugada. */
  const ultimaDelEquipo = useMemo(
    () => todos.reduce((m, p) => (ladoDe(p, equipo) ? Math.max(m, p.jornada) : m), 0),
    [todos, equipo],
  );
  const jB = hasta ?? (ultimaDelEquipo || ultima);
  const jDesde = Math.min(jA, jB);
  const jHasta = Math.max(jA, jB);

  /* Los desplegables no ofrecen una jornada que el equipo elegido todavía no ha jugado
     (la liga puede traer algún partido adelantado de la siguiente). */
  const jornadasJugadas = useMemo(() => {
    const tope = ultimaDelEquipo || ultima;
    const hasta = Math.max(tope, jDesde, jHasta);

    return jornadas.filter((j) => j <= hasta);
  }, [jornadas, ultimaDelEquipo, ultima, jDesde, jHasta]);

  const lista = useMemo(() => franjasACortes(cortes, descuentos) ?? franjas(tamano, descuentos), [cortes, descuentos, tamano]);

  /* Los partidos del tramo de jornadas: la liga entera y los del equipo con la condición. */
  const liga = useMemo(() => todos.filter((p) => p.jornada >= jDesde && p.jornada <= jHasta), [todos, jDesde, jHasta]);
  const delEquipo = useMemo(
    () =>
      liga.filter((p) => {
        const lado = ladoDe(p, equipo);

        return lado && (condicion === "todos" || lado === condicion);
      }),
    [liga, equipo, condicion],
  );

  /* Hasta qué jornada llegan los datos DEL EQUIPO: si le falta alguna, se dice
     en el resumen para que nadie compare un partido de menos con la liga. */
  const jUltimaEquipo = useMemo(
    () => liga.reduce((m, p) => (ladoDe(p, equipo) ? Math.max(m, p.jornada) : m), 0),
    [liga, equipo],
  );

  /* La última jornada de los partidos que entran con el filtro de casa o fuera. */
  const jUltimaFiltro = delEquipo.reduce((m, p) => Math.max(m, p.jornada), 0);

  const goles = useMemo(() => golesDe(delEquipo, equipo), [delEquipo, equipo]);
  /* Los totales salen del marcador de cada partido; las franjas, de los goles con minuto. */
  const gf = delEquipo.reduce((s, p) => s + (ladoDe(p, equipo) === "local" ? p.gl : p.gv), 0);
  const gc = delEquipo.reduce((s, p) => s + (ladoDe(p, equipo) === "local" ? p.gv : p.gl), 0);
  const sinMinuto = delEquipo.filter((p) => p.golesIncompletos);

  /* El calendario manda en cuántos partidos ha jugado el Castilla: si la lista no los tiene todos, se dice. */
  const { partidos: calendario } = useCalendario();
  /* 27/11/2026 (ronda 9): la última jornada ya jugada por el Castilla, para el sello de la cabecera. */
  const ultimaJugadaCalendario = useMemo(
    () => calendario.map(comoNuestro).filter((u) => u.jugado && u.jornada > 0).sort((x, y) => y.jornada - x.jornada)[0] ?? null,
    [calendario],
  );
  const jugadosCalendario = useMemo(
    () => (esNuestro ? calendario.map(comoNuestro).filter((u) => u.jugado && u.jornada >= jDesde && u.jornada <= jHasta && (lugar === "todos" || u.lado === lugar)).length : 0),
    [calendario, esNuestro, lugar, jDesde, jHasta],
  );

  /* Qué jornadas jugadas por el Castilla no están en la lista de goles. */
  const jornadasFaltan = useMemo(() => {
    if (!esNuestro) return [] as number[];

    const hay = new Set(delEquipo.map((p) => p.jornada));

    return calendario.map(comoNuestro).filter((u) => u.jugado && u.jornada >= jDesde && u.jornada <= jHasta && (lugar === "todos" || u.lado === lugar) && !hay.has(u.jornada)).map((u) => u.jornada);
  }, [calendario, esNuestro, lugar, jDesde, jHasta, delEquipo]);

  /* La liga, con la misma condición: goles por equipo y partido en cada franja. */
  const ligaPorFranja = useMemo(() => {
    const cuenta = new Map<string, number>();
    let equiposPartido = 0;

    for (const p of liga) {
      equiposPartido += condicion === "todos" ? 2 : 1;

      for (const g of p.goles) {
        if (condicion !== "todos" && g.lado !== condicion) continue;

        const f = franjaDe(lista, g.min, g.extra, g.parte);

        if (f) cuenta.set(f.clave, (cuenta.get(f.clave) ?? 0) + 1);
      }
    }

    return { cuenta, equiposPartido };
  }, [liga, lista, condicion]);

  /* En contra, la liga es el espejo: lo que marca el otro lado. */
  const ligaContraPorFranja = useMemo(() => {
    const cuenta = new Map<string, number>();

    for (const p of liga) {
      for (const g of p.goles) {
        if (condicion !== "todos" && g.lado === condicion) continue;

        const f = franjaDe(lista, g.min, g.extra, g.parte);

        if (f) cuenta.set(f.clave, (cuenta.get(f.clave) ?? 0) + 1);
      }
    }

    return cuenta;
  }, [liga, lista, condicion]);

  const filasFranja = useMemo(
    () =>
      lista.map((franja) => {
        const enFranja = goles.filter((g) => franjaDe(lista, g.min, g.extra, g.parte)?.clave === franja.clave);

        return {
          franja,
          gf: enFranja.filter((g) => g.aFavor).length,
          gc: enFranja.filter((g) => !g.aFavor).length,
          ligaPP: media(ligaPorFranja.cuenta.get(franja.clave) ?? 0, ligaPorFranja.equiposPartido),
          ligaContraPP: media(ligaContraPorFranja.get(franja.clave) ?? 0, ligaPorFranja.equiposPartido),
          partidos: delEquipo.length,
        };
      }),
    [lista, goles, ligaPorFranja, ligaContraPorFranja, delEquipo.length],
  );

  /* Del marcador, no de la lista de goles: un partido al que BeSoccer le quita el
     detalle de algún gol cuenta igual en los totales. */
  const golesDelLado = (p: { gl: number; gv: number }, lado: Lado) => (lado === "local" ? p.gl : p.gv);
  const ligaGolesPP = media(
    liga.reduce((s, p) => s + (condicion === "todos" ? p.gl + p.gv : golesDelLado(p, condicion)), 0),
    ligaPorFranja.equiposPartido,
  );
  const ligaContraPP = media(
    liga.reduce((s, p) => s + (condicion === "todos" ? p.gl + p.gv : golesDelLado(p, condicion === "local" ? "visitante" : "local")), 0),
    ligaPorFranja.equiposPartido,
  );

  const masGoleadora = franjasTop(filasFranja, "gf");
  const masEncajada = franjasTop(filasFranja, "gc");

  /* ---------------- local y visitante ---------------- */
  const condiciones = useMemo(() => {
    const deLado = (lado: Lado, soloEquipo: boolean) => {
      const ps = liga.filter((p) => !soloEquipo || ladoDe(p, equipo) === lado);
      const otro: Lado = lado === "local" ? "visitante" : "local";
      let favor = 0;
      let contra = 0;
      let puntos = 0;
      const wys: RematesWyscout[] = [];
      const wysContra: RematesWyscout[] = [];

      for (const p of ps) {
        const mio = lado === "local" ? p.gl : p.gv;
        const suyo = lado === "local" ? p.gv : p.gl;

        favor += mio;
        contra += suyo;
        puntos += mio > suyo ? 3 : mio === suyo ? 1 : 0;

        if (p.wys?.[lado] && p.wys?.[otro]) {
          wys.push(p.wys[lado]!);
          wysContra.push(p.wys[otro]!);
        }
      }

      const suma = (xs: RematesWyscout[], k: keyof RematesWyscout) => xs.reduce((s, x) => s + (x[k] ?? 0), 0);
      const n = ps.length;
      const nw = wys.length;

      return {
        n,
        nw,
        gf: media(favor, n),
        gc: media(contra, n),
        puntos: media(puntos, n),
        tiros: media(suma(wys, "tiros"), nw),
        aPuerta: media(suma(wys, "aPuerta"), nw),
        xg: media(suma(wys, "xg"), nw),
        tirosContra: media(suma(wysContra, "tiros"), nw),
        xgContra: media(suma(wysContra, "xg"), nw),
        conversion: media(suma(wys, "goles"), suma(wys, "tiros")) * 100,
        precision: media(suma(wys, "aPuerta"), suma(wys, "tiros")) * 100,
        golesMenosXg: media(suma(wys, "goles") - suma(wys, "xg"), nw),
        contraataques: media(suma(wys, "contra"), nw),
        abp: media(suma(wys, "abp"), nw),
      };
    };

    return {
      eqL: deLado("local", true),
      eqV: deLado("visitante", true),
      ligaL: deLado("local", false),
      ligaV: deLado("visitante", false),
    };
  }, [liga, equipo]);

  const filasFranjaLado = useMemo(
    () =>
      lista.map((franja) => {
        const cuenta = (lado: Lado, aFavor: boolean) =>
          golesDe(
            liga.filter((p) => ladoDe(p, equipo) === lado),
            equipo,
          ).filter((g) => g.aFavor === aFavor && franjaDe(lista, g.min, g.extra, g.parte)?.clave === franja.clave).length;

        const ligaLado = (lado: Lado) =>
          media(
            liga.reduce((s, p) => s + p.goles.filter((g) => g.lado === lado && franjaDe(lista, g.min, g.extra, g.parte)?.clave === franja.clave).length, 0),
            liga.length,
          );

        return [franja.nombre, `${cuenta("local", true)} - ${cuenta("local", false)}`, `${cuenta("visitante", true)} - ${cuenta("visitante", false)}`, fmt(ligaLado("local")), fmt(ligaLado("visitante"))];
      }),
    [lista, liga, equipo],
  );

  /* ---------------- tipología ---------------- */
  const tipoDe = (clave: string): TipoGol | null => {
    const m = manual.value[clave];

    if (m) return m as TipoGol;

    return doc.tipologia?.[clave]?.tipo ?? null;
  };

  const tipologia = useMemo(() => {
    const cuenta = { favor: new Map<string, number>(), contra: new Map<string, number>() };

    /* Sólo los goles con su tipo: los que faltan por elegir no se cuentan ni se rotulan (se eligen en Gol a gol). */
    for (const g of goles) {
      const t = manual.value[g.clave] || doc.tipologia?.[g.clave]?.tipo;

      if (!t) continue;

      const lado = g.aFavor ? cuenta.favor : cuenta.contra;

      lado.set(t, (lado.get(t) ?? 0) + 1);
    }

    const totalFavor = [...cuenta.favor.values()].reduce((s, n) => s + n, 0);
    const totalContra = [...cuenta.contra.values()].reduce((s, n) => s + n, 0);

    return { cuenta, totalFavor, totalContra };
  }, [goles, doc.tipologia, manual.value]);

  /* Lo que se sabe de todos: penalti y en propia puerta (BeSoccer). */
  const origenLiga = useMemo(() => {
    const deGoles = (gs: { tipo: string }[]) => ({ n: gs.length, penalti: gs.filter((g) => g.tipo === "penalti").length, propia: gs.filter((g) => g.tipo === "propia").length });

    return {
      favor: deGoles(goles.filter((g) => g.aFavor)),
      contra: deGoles(goles.filter((g) => !g.aFavor)),
      liga: deGoles(liga.flatMap((p) => p.goles)),
    };
  }, [goles, liga]);

  /*
  | 27/12/2026 (los tres jueces, partido y visual): el campo de Opta dice 14 y las
  | franjas 15. La diferencia, a la vista sólo cuando la explican los goles en
  | propia puerta que trae BeSoccer (si no cuadra, no se escribe nada).
  */
  const totalesPropia = origenLiga.favor.propia || origenLiga.contra.propia ? { favor: origenLiga.favor.propia, contra: origenLiga.contra.propia } : undefined;
  /* Para el titular del campo: sólo con la temporada entera, casa y fuera (lo mismo que mira Opta). */
  const totalesBeSoccer = condicion === "todos" && desde == null && hasta == null && delEquipo.length ? { favor: origenLiga.favor, contra: origenLiga.contra, partidos: delEquipo.length } : undefined;

  /* ---------------- remates por franja (Hudl) ---------------- */
  const rematesFranja = useMemo(() => {
    if (!esNuestro) return null;

    const ids = delEquipo.map((p) => p.id).filter((id) => doc.remates?.[id]);
    const rs = ids.flatMap((id) => doc.remates[id]);

    if (!ids.length) return null;

    const porFranja = lista.map((franja) => {
      const en = rs.filter((r) => franjaDe(lista, r.min, r.extra, r.parte)?.clave === franja.clave);

      return { franja, nuestros: en.filter((r) => r.nuestro), suyos: en.filter((r) => !r.nuestro) };
    });

    /* La lectura: el tramo en que más remata y en el que más le rematan (sin los descuentos, que duran menos). */
    const normales = porFranja.filter((f) => !f.franja.descuento);
    const masNuestro = [...normales].sort((a, b) => b.nuestros.length - a.nuestros.length)[0];
    const masSuyo = [...normales].sort((a, b) => b.suyos.length - a.suyos.length)[0];
    const nuestros = rs.filter((r) => r.nuestro);
    const suyos = rs.filter((r) => !r.nuestro);
    const lectura =
      masNuestro && masSuyo
        ? `Rematamos ${fmt(media(nuestros.length, ids.length), 1)} veces por partido y nos rematan ${fmt(media(suyos.length, ids.length), 1)}. Donde más rematamos es en el ${masNuestro.franja.nombre} (${masNuestro.nuestros.length}); donde más nos rematan, en el ${masSuyo.franja.nombre} (${masSuyo.suyos.length}). De cada 10 remates nuestros van ${Math.round(media(nuestros.filter((r) => r.aPuerta).length, nuestros.length) * 10)} a puerta; de los del rival, ${Math.round(media(suyos.filter((r) => r.aPuerta).length, suyos.length) * 10)}.`
        : "";

    return {
      n: ids.length,
      filas: porFranja.map(({ franja, nuestros: a, suyos: b }) => [franja.nombre, a.length, a.filter((r) => r.aPuerta).length, a.filter((r) => r.gol).length, b.length, b.filter((r) => r.aPuerta).length, b.filter((r) => r.gol).length]),
      total: rs,
      lectura,
    };
  }, [esNuestro, delEquipo, doc.remates, lista]);

  /* ---------------- quién marca primero ---------------- */
  const primero = useMemo(() => {
    const vacio = () => ({ n: 0, G: 0, E: 0, P: 0 });
    const eq = { propio: vacio(), rival: vacio(), nadie: vacio() };
    const lg = { propio: vacio(), rival: vacio(), nadie: vacio() };

    /* Sin el detalle completo no se sabe quién abrió el marcador: esos partidos no entran aquí. */
    for (const p of delEquipo) {
      if (p.golesIncompletos) continue;

      const lado = ladoDe(p, equipo)!;
      const r = primerGol(p, lado);

      eq[r.primero].n += 1;
      eq[r.primero][r.resultado] += 1;
    }

    for (const p of liga) {
      if (p.golesIncompletos) continue;

      for (const lado of ["local", "visitante"] as Lado[]) {
        if (condicion !== "todos" && lado !== condicion) continue;

        const r = primerGol(p, lado);

        lg[r.primero].n += 1;
        lg[r.primero][r.resultado] += 1;
      }
    }

    return { eq, lg };
  }, [delEquipo, liga, equipo, condicion]);

  /* ---------------- ficha técnica, desde el Castilla (03/11/2026) ---------------- */
  /* Sólo los goles de nuestros partidos: lo de Hudl con lo del cuerpo técnico encima. Respeta jornadas y casa o fuera. */
  /* La ficha va siempre de acuerdo con la tipología que se enseña (la elegida a mano o la de Hudl): `fichaCoherente`. */
  const golesTecnicos = esNuestro
    ? goles.map((g) => ({ clave: g.clave, aFavor: g.aFavor, jugador: g.jugador, asistente: g.asistente, tipo: g.tipo, ficha: fichaCoherente(fichaDe(doc.tecnico?.[g.clave], tecnicoManual.value[g.clave]), tipoDe(g.clave), g.aFavor) }))
    : [];
  const fichas = new Map<string, FichaTecnica>(golesTecnicos.map((g) => [g.clave, g.ficha]));
  /* Los nuestros que ya salen en algún gol, para sugerirlos al escribir un implicado. */
  const nombresNuestros = (() => {
    const s = new Set<string>();

    for (const g of golesTecnicos) {
      if (g.aFavor && g.jugador && g.tipo !== "propia") s.add(g.jugador);
      if (g.aFavor && g.asistente) s.add(g.asistente);
      for (const i of g.ficha.implicados ?? []) if (i.jugador.trim()) s.add(i.jugador.trim());
    }

    return [...s].sort((a, b) => a.localeCompare(b, "es"));
  })();

  /*
  | 06/12/2026 (expertos, 2.ª vuelta): la pantalla ya no espera entera a
  | BeSoccer ni pinta con su documento vacío («hasta la J1», «J1–J1»). Lo de
  | Opta (el campo y el vídeo) sale en cuanto llega; lo de BeSoccer (sello de la
  | cabecera, jornadas y franjas, el análisis por minutos) lleva su esqueleto
  | mientras carga y, si no llega, no se enseña: queda un botón para recargarlo.
  */
  const hayBeSoccer = todos.length > 0;
  const cargandoBeSoccer = !hayBeSoccer && status === "loading" && !agotado;
  const recargaBeSoccer = () => {
    setAgotado(false);
    reload();
  };

  const escudo = (() => {
    const p = todos.find((x) => ladoDe(x, equipo));

    return p ? (ladoDe(p, equipo) === "local" ? p.escudoLocal : p.escudoVisitante) : undefined;
  })();

  const cL = condiciones.eqL;
  const cV = condiciones.eqV;
  const lL = condiciones.ligaL;
  const lV = condiciones.ligaV;

  /* Lo que dicen los números, en frases (`lib/goles/lecturas.ts`). */
  const corto = esNuestro ? "El Castilla" : equipo;
  const enCasa = esNuestro ? "Castilla en casa" : `${nombreEquipo(equipo)} en casa`;
  const fuera = esNuestro ? "Castilla fuera" : `${nombreEquipo(equipo)} fuera`;
  /* Si al equipo le falta un partido jugado, los totales no son comparables con la liga: sin la J6 el Castilla
     "marca menos que la media" cuando con ella marca más. Se quedan sólo las lecturas que no dependen del total. */
  const incompleto = jugadosCalendario > delEquipo.length;
  const deFranjas = lecturaFranjas(filasFranja, corto).filter((f) => !incompleto || !/llegan en la|Marca sobre todo/.test(f));
  const deCondicion = lecturaCondicion(corto, cL, cV, lL, lV);
  const deTipologia = lecturaTipologia(tipologia.cuenta.favor, tipologia.cuenta.contra, tipologia.totalFavor, tipologia.totalContra);
  const dePrimero = incompleto ? [] : lecturaPrimero(primero.eq, primero.lg, esNuestro);
  const aviso = avisoMuestra(delEquipo.length);
  const totalFranjasGf = filasFranja.reduce((s, f) => s + f.gf, 0);
  const totalFranjasGc = filasFranja.reduce((s, f) => s + f.gc, 0);
  const tramos = tramosClave(filasFranja);
  const importante = loImportante({
    corto,
    partidos: delEquipo.length,
    gf,
    gc,
    ligaGF: ligaGolesPP,
    ligaGC: ligaContraPP,
    filas: filasFranja,
    /* Con casa o fuera elegido, la frase del otro lado no sale. */
    cL: condicion === "visitante" ? { ...cL, n: 0 } : cL,
    cV: condicion === "local" ? { ...cV, n: 0 } : cV,
    lL,
    lV,
    primeroEq: primero.eq,
    primeroLg: primero.lg,
    favor: tipologia.cuenta.favor,
    contra: tipologia.cuenta.contra,
    totalContra: tipologia.totalContra,
    conTipologia: esNuestro,
    incompleto,
    nosotros: esNuestro,
  });
  /* 08/11/2026: bajo la tabla, sólo la lectura que no esté ya en «Qué hacemos
     y qué concedemos» (antes la de «marca primero» salía dos veces). */
  const primeroSinRepetir = dePrimero.filter((f) => !importante.some((i) => i.texto === f));
  const conLigaContra = condicion !== "todos";
  /* De quién son los partidos de cada gráfico (16/11/2026, marketing). */
  const poblacion = `${esNuestro ? "el Castilla" : nombreEquipo(equipo)}, ${condicion === "todos" ? "en casa y fuera" : rotuloLugar(condicion)} · ${delEquipo.length} ${delEquipo.length === 1 ? "partido" : "partidos"}, J${jDesde}–J${jHasta}`;
  /*
  | 05/12/2026 (jueces, fútbol y análisis): un equipo al que BeSoccer sólo le
  | trae 2 de 14 partidos no se pinta en el mapa con una media de 2 partidos:
  | va en «Los equipos, uno a uno» con sus partidos, y la media de la liga se
  | saca sin él. Se considera incompleto con menos de 3/4 de los partidos del
  | que más tiene.
  */
  /* 06/12/2026: la cobertura se mide con TODOS sus partidos del tramo, casa y fuera: con «Casa» elegido, 5 en casa frente a 8 de otro no es un hueco de BeSoccer sino el calendario. */
  const partidosPorEquipo = (() => {
    const n = new Map<string, number>();
    for (const p of liga)
      for (const quien of [p.local, p.visitante]) n.set(quien, (n.get(quien) ?? 0) + 1);
    return n;
  })();
  const maxPartidosLiga = Math.max(0, ...partidosPorEquipo.values());
  const partidosDelEquipo = liga.filter((p) => ladoDe(p, equipo)).length;
  const sinCobertura = (e: string) => maxPartidosLiga >= 4 && (partidosPorEquipo.get(e) ?? 0) < maxPartidosLiga * 0.75;
  const yoSinCobertura = maxPartidosLiga >= 4 && partidosDelEquipo > 0 && partidosDelEquipo < maxPartidosLiga * 0.75;
  /*
  | La frase que abre el resumen (16/11/2026, marketing): qué dicen los goles,
  | con su base (cuántos, de qué jornadas) y su fuente. Sólo con todos los
  | partidos dentro: si falta uno, el total no se compara con la liga.
  */
  const fraseAbre =
    delEquipo.length && !incompleto && !yoSinCobertura
      ? `${gf + gc} goles en ${delEquipo.length} ${delEquipo.length === 1 ? "partido" : "partidos"} (J${jDesde}–J${jHasta}${condicion === "todos" ? "" : `, ${rotuloLugar(condicion)}`}), ${gf} a favor y ${gc} en contra. ${lecturaBalance(corto, delEquipo.length, gf, gc, ligaGolesPP, ligaContraPP)}`
      : "";

  /* Los goles con tipología (los de nuestros partidos), con la corrección a mano encima de la de Hudl. Los que faltan por elegir no se dibujan. */
  const conTipo: GolConTipo[] = goles.map((g) => ({ ...g, tipoFinal: tipoDe(g.clave) })).filter((g) => g.tipoFinal);

  /* 18/11/2026: «En el campo» subió arriba del todo; `?vista=campo` (enlaces de otras pantallas) sigue valiendo y abre el detalle en Resumen. */
  const vistaVer: Vista = vista === "campo" ? "resumen" : vista;

  /*
  | VISUAL (16/11/2026, petición del analista: «de primeras debe ser mucho más
  | visual»). Lo que se abre: tres láminas con su conclusión en el título,
  | todas con los datos que la pantalla ya tiene. «Detalle» es la pantalla de
  | antes, tal cual.
  */
  const nubeTodos: Punto[] = (() => {
    const suma = new Map<string, { gf: number; gc: number; n: number }>();
    for (const p of liga)
      for (const lado of ["local", "visitante"] as const) {
        if (condicion !== "todos" && condicion !== lado) continue;
        const quien = lado === "local" ? p.local : p.visitante;
        const v = suma.get(quien) ?? { gf: 0, gc: 0, n: 0 };
        v.gf += lado === "local" ? p.gl : p.gv;
        v.gc += lado === "local" ? p.gv : p.gl;
        v.n++;
        suma.set(quien, v);
      }
    return [...suma.entries()].filter(([, v]) => v.n > 0).map(([e, v]) => ({ equipo: e, x: v.gf / v.n, y: v.gc / v.n }));
  })();
  const nubeLiga = nubeTodos.filter((p) => !sinCobertura(p.equipo));
  const fueraDelMapa = nubeTodos.filter((p) => sinCobertura(p.equipo));
  const yoEnNube = nubeLiga.find((p) => p.equipo === equipo);
  /*
  | 16/11/2026 (expertos, ronda 18): una sola población en toda la pantalla, la
  | media de los equipos (la de la frase de arriba), y la misma regla: a menos
  | de 0,1 goles por partido es «como la media». Antes el titular decía «como
  | la media» y la nube «más que la mediana… de los mejores».
  */
  /* 20/11/2026 (jueces, ronda 5): el titular, una frase; el más parecido va debajo del gráfico. */
  const nube = (() => {
    if (!yoEnNube || nubeLiga.length < 4) return null;
    const media = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    const mx = media(nubeLiga.map((p) => p.x));
    const my = media(nubeLiga.map((p) => p.y));
    const cerca = (a: number, b: number) => Math.abs(a - b) < 0.1;
    const marca = cerca(yoEnNube.x, mx) ? "marca como la media" : yoEnNube.x > mx ? "marca más que la media" : "marca menos que la media";
    const encaja = cerca(yoEnNube.y, my) ? "encaja como la media" : yoEnNube.y < my ? "encaja menos que la media" : "encaja más que la media";
    const mejorX = !cerca(yoEnNube.x, mx) && yoEnNube.x > mx;
    const mejorY = !cerca(yoEnNube.y, my) && yoEnNube.y < my;
    const peorX = !cerca(yoEnNube.x, mx) && yoEnNube.x < mx;
    const peorY = !cerca(yoEnNube.y, my) && yoEnNube.y > my;
    /*
    | 17/11/2026 (ronda 19, marketing): la frase de arriba ya dice «marca como
    | la media… encaja menos»; la nube lleva su propio titular: su sitio y el
    | equipo que más se le parece en las dos cifras.
    */
    const otros = nubeLiga.filter((p) => p.equipo !== yoEnNube.equipo);
    const vecino = otros.reduce((a, b) => (Math.hypot(b.x - yoEnNube.x, b.y - yoEnNube.y) < Math.hypot(a.x - yoEnNube.x, a.y - yoEnNube.y) ? b : a), otros[0]);
    /* 17/11/2026 (ronda 20, análisis): sin la coma entre sujeto y verbo («El Castilla, marca…»). */
    const cuadrante = mejorX && mejorY ? "está en la esquina buena (marca más y encaja menos que la media)" : peorX && peorY ? "está en la esquina mala (marca menos y encaja más que la media)" : `${marca} y ${encaja}`;
    return {
      titulo: `${corto} ${cuadrante}`,
      vecino: vecino ? `El más parecido en las dos cifras: ${nombreEquipo(vecino.equipo)} (${fmt(vecino.x)} a favor y ${fmt(vecino.y)} en contra por partido).` : "",
    };
  })();
  const tituloNube = nube?.titulo ?? "";
  /* «el tramo 76-90'» o «los tramos 0-15' y 76-90'»; con tres o más empatados no hay tramo que nombrar. */
  /* 10/12/2026 (jueces, análisis): con su base, «(7 de 26)», no «(7)». */
  const enTramo = (t: { tramos: string[]; goles: number } | null, de = 0) =>
    !t || t.tramos.length > 2 ? "" : `${t.tramos.length === 2 ? "los tramos" : "el tramo"} ${t.tramos.map(tramoLargo).join(" y ")} (${t.goles}${t.tramos.length === 2 ? " cada uno" : ""}${de > 0 ? ` de ${de}` : ""})`;
  /* 16/11/2026 (expertos, ronda 18): con 0-4 goles por franja es tendencia, no fortaleza: se dice en el titular. */
  /*
  | 05/12/2026 (jueces, análisis y marketing): «sobre todo en 61-75′ y 90+′ (1
  | cada uno)» no es un patrón. Un tramo sólo se nombra con 3 goles o más; si
  | ninguno llega, se dice que ningún tramo destaca. Y si las franjas no suman
  | el marcador (goles sin minuto en BeSoccer), la base va en el titular
  | («2 de 6 goles con minuto»): la suma de las barras es esa, no la del total.
  */
  const TRAMO_MINIMO = 3;
  const conPeso = (t: typeof masGoleadora) => (t && t.goles >= TRAMO_MINIMO ? t : null);
  const golesConMinuto = totalFranjasGf + totalFranjasGc;
  const baseMinuto = golesConMinuto < gf + gc ? ` · ${golesConMinuto} de ${gf + gc} goles con minuto` : "";
  const tramosNombrados = [enTramo(conPeso(masGoleadora)) && `${corto} marca sobre todo en ${enTramo(conPeso(masGoleadora), totalFranjasGf)}`, enTramo(conPeso(masEncajada)) && `encaja sobre todo en ${enTramo(conPeso(masEncajada), totalFranjasGc)}`]
    .filter(Boolean)
    .join(" y ")
    .replace(/^encaja/, `${corto} encaja`);
  const tituloFranjas = (
    tramosNombrados ||
    (golesConMinuto
      ? `${corto}: ningún tramo destaca (ninguno pasa de ${Math.max(masGoleadora?.goles ?? 0, masEncajada?.goles ?? 0)} ${Math.max(masGoleadora?.goles ?? 0, masEncajada?.goles ?? 0) === 1 ? "gol" : "goles"})`
      : "")
  ).replace(/.+/, (t) => `${t}${baseMinuto}${yoSinCobertura ? ` · BeSoccer sólo trae ${partidosDelEquipo} de sus partidos (los demás equipos, hasta ${maxPartidosLiga})` : ""}${delEquipo.length < 20 ? ` · tendencia, ${delEquipo.length} ${delEquipo.length === 1 ? "partido" : "partidos"}` : ""}`);
  /*
  | 17/12/2026 (estilo visual común, los tres jueces): el titular del bloque de
  | franjas, en una línea y con una cifra por lado («4 de 17 a favor en
  | 16-30′»); la frase entera (con la base y «tendencia») va al ⓘ.
  */
  const fraseFranjas = (() => {
    /* 27/12/2026 (jueces, fútbol y marketing): con verbo y para qué sirve («Encaja al final: 8 de sus 28 goles en contra, en 76-90′»), no «8 de 28 en contra en 76-90'». */
    const alFinal = (t: NonNullable<typeof masGoleadora>) => t.tramos.every((n) => /^(7[5-9]|8\d|90)/.test(n));
    const alPrincipio = (t: NonNullable<typeof masGoleadora>) => t.tramos.every((n) => /^(1-|0-)/.test(n));
    const trozo = (t: typeof masGoleadora, total: number, favor: boolean) => {
      if (!t || t.goles < TRAMO_MINIMO || t.tramos.length > 2) return "";
      const cuando = alFinal(t) ? "al final" : alPrincipio(t) ? "de salida" : "sobre todo";
      const n = `${t.goles}${t.tramos.length === 2 ? " y " + t.goles : ""}`;
      return `${favor ? "Marca" : "Encaja"} ${cuando}: ${n} de sus ${total} goles ${favor ? "a favor" : "en contra"}, en ${t.tramos.map(tramoLargo).join(" y ")}`;
    };
    const partes = [trozo(masGoleadora, totalFranjasGf, true), trozo(masEncajada, totalFranjasGc, false)].filter(Boolean);
    return partes.length ? partes.map((x, i) => (i ? x.charAt(0).toLowerCase() + x.slice(1) : x)).join(" · ") : tituloFranjas.split(" · ")[0];
  })();
  /* 16/11/2026 (expertos, ronda 18): a un toque, lo que completa a este equipo. */
  const esElProximo = Boolean(proximoRival && !esNuestro && mismoEquipo(equipo, proximoRival));
  /* «Ver en vídeo» un tramo: se filtra el bloque del campo y el vídeo y se sube a él. */
  const abreTramo = (f: Franja, lado: "favor" | "contra") => {
    setTramoVideo({ equipo, clave: f.clave, lado });
    document.getElementById("goles-en-el-campo")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  const tramoActivo = (() => {
    if (!tramoVideo || tramoVideo.equipo !== equipo) return null;
    const lista = filasFranja.map((x) => x.franja);
    const franja = lista.find((x) => x.clave === tramoVideo.clave);
    return franja ? { franja, lista, lado: tramoVideo.lado } : null;
  })();
  const enlacesEquipo = esNuestro
    ? [
        { href: "/data-analisis?area=post", texto: "Post del último partido", icono: Goal },
        { href: "/setpieces", texto: "Nuestro ABP ofensivo", icono: Trophy },
        { href: "/collective_history", texto: "Histórico de la temporada", icono: ListOrdered },
        /* 17/11/2026 (ronda 20): y el próximo rival, a un toque: sus goles y cómo le marcan. */
        proximoRival ? { href: urlGolesDelEquipo(proximoRival), texto: `Cómo marca el ${nombreEquipo(proximoRival)}`, icono: Goal } : { texto: "" },
        proximoRival ? { href: urlGolesDelEquipo(proximoRival, "contra"), texto: "Cómo le marcan", icono: Goal } : { texto: "" },
        proximoRival ? { href: `/scout-rival-abp?equipo=${encodeURIComponent(proximoRival)}`, texto: "Su balón parado", icono: Trophy } : { texto: "" },
        /* 20/11/2026 (ronda 5, marketing): y al plan del próximo partido. */
        proximoRival ? { href: conRivalEnUrl("/match-preparation", { equipo: proximoRival }), texto: "Plan del próximo partido", icono: Lightbulb } : { texto: "" },
      ]
    : [
        /* 17/11/2026 (ronda 19, los tres jueces): con el rival elegido, sus goles y cómo le marcan
           en el campo (esta misma pantalla), su ABP y su plan con el rival puesto. */
        /* 18/11/2026: «Sus goles en vídeo» y «Cómo le marcan» ya no van aquí: son lo primero de esta pantalla. */
        /* 14/12/2026 (jueces, segunda vuelta): la ficha y su vídeo, delante, a un toque con el equipo elegido. */
        { href: `/rivals?equipo=${encodeURIComponent(equipo)}`, texto: "Ficha del rival", icono: Crosshair },
        { href: `/scout-rival-individual?equipo=${encodeURIComponent(equipo)}`, texto: "Sus jugadores en vídeo", icono: Goal },
        { href: `/scout-rival-abp?equipo=${encodeURIComponent(equipo)}`, texto: "Su balón parado", icono: Trophy },
        { href: conRivalEnUrl("/match-preparation", { equipo }), texto: esElProximo ? "Plan de partido" : "Su plan de partido", icono: Lightbulb },
        esElProximo ? { href: "/data-analisis?area=equipo", texto: "De un vistazo", icono: Microscope } : { texto: "" },
      ];
  const visualGoles = () => delEquipo.length ? (
    <div className="space-y-4">
      {/* 28/11/2026 (estilo, análisis y marketing): las dos láminas a ancho completo, una bajo otra; a medio ancho la nube de la liga se leía pequeña y la conclusión quedaba fuera. */}
      <div className="grid min-w-0 gap-4">
        {/*
        | 17/12/2026 (estilo visual común, los tres jueces): Bloques del kit. Una
        | cifra clave por titular (la base, la fuente y la leyenda, al ⓘ); en la
        | liga, el párrafo que repetía el titular y el más parecido van al ⓘ.
        */}
        {tituloFranjas ? (
          <Bloque
            titulo="¿Cuándo marca y cuándo encaja?"
            frase={fraseFranjas}
            info={
              <>
                <span className="block">{tituloFranjas}.</span>
                <span className="mt-1.5 block">BeSoccer y Opta · {poblacion}.</span>
                <span className="mt-1.5 block">
                  <LeyendaFranjas filas={filasFranja} alVideo />
                </span>
              </>
            }
          >
            <GraficaFranjas filas={filasFranja} alVideo={abreTramo} conLeyenda={false} propia={totalesPropia} />
          </Bloque>
        ) : null}
        {tituloNube || (yoSinCobertura && nubeLiga.length >= 4) ? (
          <Bloque
            titulo="¿Dónde está en la liga?"
            frase={
              tituloNube && nube && yoEnNube
                ? `${corto}: ${fmt(yoEnNube.x)} a favor y ${fmt(yoEnNube.y)} en contra por partido`
                : tituloNube || `${nombreEquipo(equipo)} no se pinta en el mapa: BeSoccer sólo trae ${partidosDelEquipo} de sus partidos`
            }
            info={
              <>
                {tituloNube ? <span className="block">{tituloNube}.</span> : <span className="block">BeSoccer sólo trae {partidosDelEquipo} de sus partidos (los demás, hasta {maxPartidosLiga}), y su media no se compara con la liga.</span>}
                {fraseAbre ? <span className="mt-1.5 block">{fraseAbre}</span> : null}
                {nube?.vecino ? <span className="mt-1.5 block">{nube.vecino}</span> : null}
                <span className="mt-1.5 block">
                  Cada escudo (o punto) es un equipo; las rayas, las medias de la liga. Tócalo para verlo. «La liga»: media por partido de los {nubeLiga.length} equipos, J{jDesde}–J{jHasta}. BeSoccer y Opta
                  {condicion === "todos" ? "" : `, ${rotuloLugar(condicion)}`}
                  {fueraDelMapa.length ? ` · ${fueraDelMapa.length} fuera del mapa por partidos incompletos` : ""}.
                </span>
              </>
            }
          >
            <NubeGoles
              puntos={nubeLiga}
              destacado={equipo}
              comparado={rivalEnLista && rivalEnLista !== equipo ? rivalEnLista : undefined}
              alPulsar={(e) => setEquipo(e)}
            />
            {/* 20/11/2026 (ronda 4, marketing): en el campo sólo llevan nombre el elegido, el comparado y los extremos; la lista entera, aquí. */}
            <details className="mt-2">
              <summary className="cursor-pointer font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/55 hover:text-white/75">Los {nubeTodos.length} equipos, uno a uno</summary>
              <ol className="mt-2 grid gap-x-4 gap-y-0.5 text-[12px] tabular-nums text-white/70 sm:grid-cols-2">
                {[...nubeLiga]
                  .sort((a, b) => b.x - b.y - (a.x - a.y) || a.equipo.localeCompare(b.equipo, "es"))
                  .map((p) => (
                    <li key={p.equipo} className={p.equipo === equipo ? "font-semibold text-white" : ""}>
                      <button type="button" onClick={() => setEquipo(p.equipo)} className="inline-flex max-w-full items-center align-middle text-left hover:underline">
                        <EtiquetaEquipo nombre={nombreEquipo(p.equipo)} lado={14} />
                      </button>
                      : <span className="font-mono">{fmt(p.x)}</span> a favor y <span className="font-mono">{fmt(p.y)}</span> en contra por partido
                    </li>
                  ))}
                {fueraDelMapa.map((p) => (
                  <li key={p.equipo} className={p.equipo === equipo ? "font-semibold text-white" : "text-white/55"}>
                    <button type="button" onClick={() => setEquipo(p.equipo)} className="inline-flex max-w-full items-center align-middle text-left hover:underline">
                      <EtiquetaEquipo nombre={nombreEquipo(p.equipo)} lado={14} />
                    </button>
                    : {partidosPorEquipo.get(p.equipo) ?? 0} de {maxPartidosLiga} partidos en BeSoccer, fuera del mapa (tendencia: {fmt(p.x)} a favor y {fmt(p.y)} en contra)
                  </li>
                ))}
              </ol>
            </details>
          </Bloque>
        ) : null}
      </div>
      {/* 17/11/2026 (ronda 20, marketing): el gráfico primero y el resumen debajo, con la base de la liga. */}
      {fraseAbre && !tituloNube ? (
        <p className="text-[15px] font-semibold leading-snug text-white">
          {fraseAbre}
          {nubeLiga.length >= 4 ? <span className="font-normal text-white/65"> «La liga»: media por partido de los {nubeLiga.length} equipos, J{jDesde}–J{jHasta}.</span> : null}
        </p>
      ) : null}
      {esNuestro && conTipo.length ? (
        <Bloque
          titulo="¿Cómo llegan los goles?"
          frase={deTipologia[0] ?? "Nuestros goles y los que encajamos, por cómo llegan"}
          info={`${conTipo.length} de ${gf + gc} goles con su tipo${delEquipo.length < 20 ? `, tendencia (${delEquipo.length} ${delEquipo.length === 1 ? "partido" : "partidos"})` : ""} · Hudl, nuestros partidos (con la corrección a mano).`}
        >
          <GraficasTipologia goles={conTipo} colorFavor={ORO} colorContra={PEOR} onGol={alPincharGol} totales={{ favor: gf, contra: gc, partidos: delEquipo.length }} />
        </Bloque>
      ) : null}
      {/* 18/11/2026: los goles en vídeo se fueron arriba del todo, con el campo (GolesCampoVideo). */}
    </div>
  ) : null;
  /* Los títulos hablan desde nosotros cuando el equipo es el Castilla. */
  const nos = (nuestro: string, otro: string) => (esNuestro ? nuestro : otro);

  /** Guarda un campo de la ficha de un gol; vacío, vuelve a lo de Hudl. */
  const cambiaFicha =
    (clave: string): CambiaFicha =>
    (campo, valor) => {
      tecnicoManual.setValue((actual) => {
        const m: FichaManual = { ...(actual[clave] ?? {}) };

        if (valor === undefined) delete m[campo];
        else m[campo] = valor;

        const siguiente = { ...actual };

        if (Object.keys(m).length) siguiente[clave] = m;
        else delete siguiente[clave];

        return siguiente;
      });
    };

  /** El selector de la tipología de un gol (en la tabla y en la ficha). */
  const selectTipologia = (clave: string) => {
    const info = doc.tipologia?.[clave];
    const elegido = manual.value[clave];

    return (
      <select
        value={elegido ?? ""}
        aria-label="Cómo llega el gol"
        onChange={(e) => {
          const v = e.target.value as TipoGol | "";

          manual.setValue((actual) => {
            const siguiente = { ...actual };

            if (v) siguiente[clave] = v;
            else delete siguiente[clave];

            return siguiente;
          });
        }}
        className={`w-full rounded-lg border bg-white/[0.04] px-2 py-1 text-xs text-white outline-none focus:border-[#C8A96B]/50 ${elegido ? "border-[#C8A96B]/50" : "border-white/10"}`}
      >
        <option value="" className="bg-[#11161C]">
          {info?.tipo ? NOMBRE_TIPO[info.tipo] : "Elegir cómo llega"}
        </option>
        {FASES.map((f) => (
          <optgroup key={f.fase} label={f.fase} className="bg-[#11161C]">
            {f.tipos.map((x) => (
              <option key={x.clave} value={x.clave} className="bg-[#11161C]">
                {x.nombre}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    );
  };

  /** «Transición defensiva · campo propio · centro lateral»: el eje de la ficha en una línea. */
  const ejeDe = (f: FichaTecnica | undefined) => (f ? [nombreFase(f.fase ?? ""), nombreCampo(f.campo ?? "").toLowerCase(), nombreAccion(f.accion ?? "").toLowerCase()].filter(Boolean).join(" · ") : "");

  const abierto = golAbierto ? goles.find((g) => g.clave === golAbierto) : undefined;

  /* Pinchar un gol de la línea de minutos (04/11/2026): su corte, Hudl y su fila de la lista. */
  const alPincharGol = (clave: string, titulo: string, origen: { currentTarget: EventTarget | null; clientX?: number; clientY?: number }) => {
    const ficha = fichas.get(clave);

    /* 17/11/2026 (ronda 19, fútbol): además del vídeo, el análisis de ese partido en Análisis de datos. */
    const gol = goles.find((g) => g.clave === clave);
    const rivalDelGol = gol ? (mismoEquipo(gol.partido.local, CASTILLA) ? gol.partido.visitante : gol.partido.local) : "";
    const opciones = opcionesDeAccion({ video: ficha?.video, hudl: ficha?.hudl, fila: gol ? clave : null, aLaTabla: () => setVista("goles") });
    if (esNuestro && gol?.partido.fecha && rivalDelGol) {
      opciones.push({ clave: "post", etiqueta: "Análisis de ese partido", detalle: "Post en Análisis de datos", icono: "grafico", href: urlPostDelPartido(gol.partido.fecha, rivalDelGol) });
    }
    abreMenu(origen, titulo, opciones);
  };

  return (
    <Marco>
      {menuAccion}
      <AbpHeader
        area="RMCF Castilla · Análisis"
        title="Goles"
        // eslint-disable-next-line @next/next/no-img-element
        crest={escudo ? <img src={escudo} alt="" className="h-9 w-9 shrink-0 object-contain" /> : undefined}
        lead={
          <>
          <span className="block text-[12px] font-semibold text-white/70">
            {/* 27/11/2026 (ronda 9, marketing y análisis): qué cifra sale de cuál, y si ya se jugó una jornada que aún no ha entrado. */}
            {/* 06/12/2026 (expertos, 2.ª vuelta): mientras llega BeSoccer, esqueleto (nunca «hasta la J1»); si no llega, sólo lo de Opta y un botón para recargar. */}
            {cargandoBeSoccer ? (
              <span className="inline-block h-3 w-44 animate-pulse rounded bg-white/10 align-middle" role="status" aria-label="Cargando los goles y minutos de BeSoccer" />
            ) : hayBeSoccer ? (
              `Goles y minutos: BeSoccer y Opta, hasta la J${jHasta}`
            ) : null}
            {/* 05/12/2026 (jueces, fútbol): la cobertura real del equipo elegido si BeSoccer no trae todos sus partidos. */}
            {yoSinCobertura ? ` (de ${nombreEquipo(equipo)}, sólo ${partidosDelEquipo} ${partidosDelEquipo === 1 ? "partido" : "partidos"})` : ""}
            {/* 14/12/2026 (jueces, partido): sin la fecha de Opta a la vista (dejaba ver que faltaba un partido); la base de los remates va en el titular de su bloque («N goles en N partidos»). */}
            {optaHasta ? `${hayBeSoccer || cargandoBeSoccer ? " · r" : "R"}emates, xG y vídeo: Opta` : ""}
            {!hayBeSoccer && !cargandoBeSoccer ? (
              <button type="button" onClick={recargaBeSoccer} className="ml-2 rounded-md border border-white/15 px-2 py-0.5 text-[11px] font-semibold text-white/70 hover:text-white">
                Volver a cargar minutos y liga
              </button>
            ) : null}
            {/* 06/12/2026 (fútbol): sólo si Opta tampoco tiene esa jornada; si la tiene, el campo y el vídeo ya la enseñan. */}
            {hayBeSoccer && esNuestro && ultimaJugadaCalendario && ultimaJugadaCalendario.jornada > jHasta && hasta == null && (!optaUltima || optaUltima.slice(0, 10) < soloDia(ultimaJugadaCalendario.cuando)) ? (
              <span className="block font-normal text-white/55">
                La J{ultimaJugadaCalendario.jornada} ({nombreEquipo(ultimaJugadaCalendario.rival)}) ya se jugó y entra en la próxima actualización.
              </span>
            ) : null}
          </span>
          {hayBeSoccer ? (
          <Explicativo>
            Goles de {nombreEquipo(equipo)} y de toda la liga por franjas de minutos, como local y como visitante, con los remates de Wyscout y la tipología de los goles de nuestros
            partidos (Hudl). Jornadas {jDesde} a {jHasta}
            {jUltimaEquipo > 0 && jUltimaEquipo < jHasta ? ` (los datos de ${nombreEquipo(equipo)} llegan hasta la J${jUltimaEquipo})` : ""}
            {doc.actualizado ? ` · actualizado el ${new Date(doc.actualizado).toLocaleDateString("es-ES", { day: "numeric", month: "long" })}` : ""}.
          </Explicativo>
          ) : null}
          </>
        }
      />

      {/* ---------------- mandos ---------------- */}
      {/*
      | 17/12/2026 (estilo visual común, los tres jueces): una sola fila. El
      | equipo, en un desplegable con escudo (las 20 fichas siguen dentro, el
      | Castilla y el próximo rival primero); la condición, con Segmentos del
      | kit; jornadas, franjas, tramos a medida y descuentos, en «Jornadas ▾».
      */}
      <div className="mt-5 flex min-w-0 flex-wrap items-center gap-2">
        <Desplegable
          etiqueta={`Equipo: ${nombreEquipo(equipo)}. Cambiar de equipo`}
          lado="izquierda"
          ancho={420}
          className="min-h-[38px] px-2.5"
          boton={
            <>
              <EtiquetaEquipo nombre={equipo} lado={18} corto modo="ambos" />
              {esElProximo ? <span className="font-mono text-[9px] font-bold uppercase tracking-[0.16em] text-white/55">próximo</span> : null}
              <span aria-hidden>▾</span>
            </>
          }
        >
          {(cierra) => (
            <div className="flex min-w-0 flex-wrap gap-1.5 p-1" role="group" aria-label="Equipo">
              {(equiposEnOrden.includes(equipo) ? equiposEnOrden : [equipo, ...equiposEnOrden]).map((e) => {
                const activo = e === equipo;
                const esProx = Boolean(proximoRival && !mismoEquipo(e, CASTILLA) && mismoEquipo(e, proximoRival));
                return (
                  <button
                    key={e}
                    type="button"
                    onClick={() => {
                      setEquipo(e);
                      cierra();
                    }}
                    aria-pressed={activo}
                    title={`${nombreEquipo(e)}${esProx ? " (próximo rival)" : ""}`}
                    className={`inline-flex min-h-9 items-center gap-1 rounded-full border px-2.5 py-1 text-[12px] transition ${activo ? "border-[#C8A96B] bg-[#C8A96B]/15 font-semibold text-white" : "border-white/10 text-white/75 hover:bg-white/[0.06] hover:text-white"}`}
                  >
                    <EtiquetaEquipo nombre={e} lado={16} corto />
                    {esProx && <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-white/55">próximo</span>}
                  </button>
                );
              })}
            </div>
          )}
        </Desplegable>
        <Segmentos<Lugar> etiqueta="Condición" valor={lugar} onCambia={setLugar} opciones={OPCIONES_LUGAR.map((o) => ({ k: o.key, t: o.label }))} />

        {cargandoBeSoccer ? <span className="inline-block h-8 w-40 max-w-full animate-pulse rounded-xl bg-white/[0.06]" role="status" aria-label="Cargando las jornadas" /> : null}
        {hayBeSoccer ? (
          <Desplegable
            etiqueta="Cambiar jornadas y franjas"
            ancho={380}
            boton={
              <>
                <span className="font-mono tabular-nums">J{jDesde}–J{jHasta}</span>
                <span className="text-white/55">· {cortes.trim() ? "a medida" : `${tamano}′`}{descuentos ? " · desc." : ""}</span>
                <span aria-hidden>▾</span>
              </>
            }
          >
            {() => (
              <div className="grid min-w-0 gap-3 p-1.5">
                <div className="grid min-w-0 grid-cols-2 gap-2">
                  <Select label="Desde la jornada" value={String(jDesde)} options={jornadasJugadas.map((j) => ({ value: String(j), label: `Jornada ${j}` }))} onChange={(v) => setDesde(Number(v))} />
                  <Select label="Hasta la jornada" value={String(jHasta)} options={jornadasJugadas.map((j) => ({ value: String(j), label: `Jornada ${j}` }))} onChange={(v) => setHasta(Number(v))} />
                </div>
                <div className="grid min-w-0 gap-1">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/45">Franjas de</span>
                  <Segmentos<string>
                    etiqueta="Tamaño de las franjas"
                    valor={cortes.trim() ? "" : String(tamano)}
                    pequeño
                    onCambia={(v) => {
                      setCortes("");
                      setTamano(Number(v));
                    }}
                    opciones={TAMANOS.map((t) => ({ k: String(t), t: `${t}′` }))}
                  />
                </div>
                {/* 07/11/2026: franjas de 15′ por defecto; los cortes a medida y los descuentos, que un entrenador casi nunca toca, aquí dentro. */}
                <div className="flex min-w-0 flex-wrap items-end gap-3">
                  <label className="block min-w-0">
                    <span className="mb-1.5 block font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/45">Tramos a medida (minutos de corte)</span>
                    <input
                      value={cortes}
                      onChange={(e) => setCortes(e.target.value)}
                      placeholder="20, 45, 70"
                      className="w-40 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white outline-none transition placeholder:text-white/25 focus:border-[#C8A96B]/50"
                    />
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-white/70">
                    <input type="checkbox" checked={descuentos} onChange={(e) => setDescuentos(e.target.checked)} className="accent-[#C8A96B]" />
                    Descuentos aparte
                  </label>
                </div>
              </div>
            )}
          </Desplegable>
        ) : null}
      </div>

      {/*
      | LO PRIMERO (18/11/2026, petición del analista): los goles del equipo
      | elegido en el campo y, pegado, en vídeo; pinchar uno lo reproduce.
      | Antes era la pestaña «En el campo» del detalle y «Sus goles en vídeo»
      | al final de Visual. `?lado=contra` abre en los que encaja.
      */}
      {/* 20/11/2026 (jueces, ronda 5): los accesos (plan de partido, su ABP…) arriba, sin bajar tres pantallas. */}
      {/* 06/12/2026 (fútbol): a la vista con cualquier equipo elegido, aunque BeSoccer no traiga sus goles. */}
      <div className="mt-4 min-w-0">
        <EnlacesRapidos enlaces={enlacesEquipo} />
      </div>

      <div id="goles-en-el-campo" className="mt-6 min-w-0 scroll-mt-24">
        <GolesCampoVideo
          key={`${equipo}-${ladoPedido}-${tramoActivo ? `${tramoActivo.franja.clave}-${tramoActivo.lado}` : "todo"}`}
          equipo={equipo}
          esCastilla={esNuestro}
          nombre={nombreEquipo(equipo)}
          ladoInicial={tramoActivo?.lado ?? ladoPedido}
          tramo={tramoActivo ? { franja: tramoActivo.franja, lista: tramoActivo.lista } : null}
          alQuitarTramo={() => setTramoVideo(null)}
          totales={totalesBeSoccer}
        />
      </div>

      {/* 06/12/2026 (expertos, 2.ª vuelta): sin el aviso que nombraba el script; sin datos de BeSoccer el bloque no sale (y mientras carga, su esqueleto). */}
      {!hayBeSoccer ? (
        cargandoBeSoccer ? <div className="mt-6 h-64 animate-pulse rounded-2xl bg-white/[0.05]" role="status" aria-label="Cargando el análisis por minutos" /> : null
      ) : (
        <div className="mt-6 min-w-0">
        <VistaVisualDetalle
          pantalla="analisis-goles"
          visual={visualGoles()}
          detalle={
        <div className="space-y-5">
          <Pestanas<Vista>
            etiqueta="Vistas del análisis de goles"
            valor={vistaVer}
            onCambia={setVista}
            opciones={[
              { clave: "resumen", label: "Resumen", icono: LayoutDashboard },
              { clave: "minutos", label: "Minutos", icono: Clock },
              /* 07/11/2026: nombres cortos en el móvil para que quepan las cinco. */
              /* 10/11/2026: la etiqueta entera también en el móvil («Casa» no decía qué era). */
              { clave: "casa", label: "Casa y fuera", icono: Home },
              { clave: "tipo", label: "Cómo llegan", icono: Shapes },
              /* 16/11/2026: sin el «29» suelto al lado (no se sabía qué era). */
              { clave: "goles", label: "Gol a gol", corto: "Goles", icono: ListOrdered },
            ]}
          />

          {vistaVer === "resumen" ? (
            <>
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
            <span className="text-[11px] uppercase tracking-[0.16em] text-white/40">Partidos</span>
            <Segmented<Lugar> ariaLabel="Partidos en casa o fuera" value={lugar} onChange={setLugar} options={OPCIONES_LUGAR} />
          </div>
          {jugadosCalendario > delEquipo.length ? (
            <Notice
              tone="warn"
              title={`${jornadasFaltan.length ? `Falta ${jornadasFaltan.map((j) => `la J${j}`).join(" y ")}` : "Faltan partidos por cargar"}: ${delEquipo.length} de ${jugadosCalendario} partidos jugados`}
            >
              Los goles a favor y en contra no cuadran con la clasificación, así que no se comparan con la media de la liga ni se dice quién marca primero hasta que llegue{" "}
              {jornadasFaltan.length === 1 ? "ese partido" : "esos partidos"}.
            </Notice>
          ) : null}

          {fraseAbre ? (
            <p className="text-[15px] font-semibold leading-snug text-white">
              {fraseAbre} <span className="text-[12px] font-normal text-white/55">Fuente: BeSoccer y Opta (goles y minutos) y Hudl (cómo llegan).</span>
            </p>
          ) : null}

          {delEquipo.length ? (
          <StatRow>
            <StatCard label="Partidos" value={jugadosCalendario > delEquipo.length ? `${delEquipo.length} de ${jugadosCalendario}` : delEquipo.length} hint={jugadosCalendario > delEquipo.length ? (jornadasFaltan.length ? `falta la ${jornadasFaltan.map((j) => `J${j}`).join(", ")}` : "faltan partidos por cargar") : condicion === "todos" ? "en casa y fuera" : rotuloLugar(condicion)} />
            {/* 30/10/2026: «liga 1,4» con su base: la media de los equipos de la liga (marketing). */}
            <StatCard label="Goles a favor" value={gf} hint={`${fmt(media(gf, delEquipo.length))} por partido${incompleto ? "" : ` · media de los ${equipos.length} equipos: ${fmt(ligaGolesPP)}`}`} accent={ORO} />
            <StatCard label="Goles en contra" value={gc} hint={`${fmt(media(gc, delEquipo.length))} por partido${incompleto ? "" : ` · media de los ${equipos.length} equipos: ${fmt(ligaContraPP)}`}`} accent={PEOR} />
            {/* 08/11/2026: con 3 goles o menos no es una fortaleza.
                11/11/2026 (expertos, ronda 2): en vez de «Sin tramo claro», el
                tramo con más goles con su base y «tendencia»; y, si es otro,
                el más por encima de la liga, dicho como tal. */}
            {/* 16/11/2026 (expertos, ronda 17): «mejor tramo» en verde sólo desde 6 goles; con 4 es una lectura de pocos goles y va neutra. */}
            {tramos.fuerte && tramos.fuerte.gf >= TRAMO_CON_PESO ? (
              <StatCard
                label={nos("Nuestro mejor tramo", "Su mejor tramo")}
                value={tramoLargo(tramos.fuerte.franja.nombre)}
                hint={`${tramos.fuerte.gf} de ${totalFranjasGf} goles a favor${incompleto ? "" : ` · ${fmt(media(tramos.fuerte.gf, delEquipo.length))}/partido (liga ${fmt(tramos.fuerte.ligaPP)})`}${aviso ? ` · tendencia (${delEquipo.length} partidos)` : ""}`}
                accent={MEJOR}
              />
            ) : masGoleadora ? (
              <StatCard
                label="Más goles a favor"
                {...tarjetaTramoCorto(
                  masGoleadora,
                  totalFranjasGf,
                  delEquipo.length,
                  tramos.fuerte ? { nombre: tramos.fuerte.franja.nombre, goles: tramos.fuerte.gf, pp: media(tramos.fuerte.gf, delEquipo.length), liga: tramos.fuerte.ligaPP } : undefined,
                  "a favor",
                  !incompleto,
                )}
              />
            ) : (
              <StatCard label="Más goles a favor" value={0} hint="ningún gol a favor todavía" />
            )}
            {tramos.flojo && tramos.flojo.gc >= TRAMO_CON_PESO ? (
              <StatCard
                label={nos("Nuestro tramo más débil", "Su tramo más débil")}
                value={tramoLargo(tramos.flojo.franja.nombre)}
                hint={`${tramos.flojo.gc} de ${totalFranjasGc} goles en contra${incompleto ? "" : ` · ${fmt(media(tramos.flojo.gc, delEquipo.length))}/partido (liga ${fmt(tramos.flojo.ligaContraPP)})`}${aviso ? ` · tendencia (${delEquipo.length} partidos)` : ""}`}
                accent={PEOR}
              />
            ) : masEncajada ? (
              <StatCard
                label="Más goles en contra"
                {...tarjetaTramoCorto(
                  masEncajada,
                  totalFranjasGc,
                  delEquipo.length,
                  tramos.flojo ? { nombre: tramos.flojo.franja.nombre, goles: tramos.flojo.gc, pp: media(tramos.flojo.gc, delEquipo.length), liga: tramos.flojo.ligaContraPP } : undefined,
                  "en contra",
                  !incompleto,
                )}
              />
            ) : (
              <StatCard label="Más goles en contra" value={0} hint="ningún gol en contra todavía" />
            )}
          </StatRow>
          ) : null}

          {/* 10/11/2026: el patrón por tramo en el resumen, no sólo el máximo:
              goles a favor y en contra por franja con la raya de la liga. */}
          {delEquipo.length && totalFranjasGf + totalFranjasGc > 0 ? (
            <Panel
              /* 16/11/2026 (expertos, ronda 17): la población y la base en el título. */
              title={`${nos("Nuestros goles, tramo a tramo", `Goles de ${nombreEquipo(equipo)}, tramo a tramo`)} · ${poblacion}`}
              subtitle={`Franjas de ${cortes.trim() ? "minutos a medida" : `${tamano}′`}${descuentos ? ", descuentos aparte" : ""}. Arriba los ${totalFranjasGf} a favor, abajo los ${totalFranjasGc} en contra; el número de cada barra, los goles del tramo («4» = 4 de ${totalFranjasGf}). La raya, lo que marca (o encaja) un equipo medio de la liga en ese tramo. Misma escala en los dos.`}
              icon={Clock}
            >
              <GraficaFranjas filas={filasFranja} alVideo={abreTramo} />
            </Panel>
          ) : null}

          {/* ---------------- lo importante ---------------- */}
          {importante.length > 0 ? (
          <Panel title={nos("Qué hacemos y qué concedemos", "Lo importante")} subtitle={`${nombreEquipo(equipo)} ·${jugadosCalendario > delEquipo.length ? `${delEquipo.length} de ${jugadosCalendario} partidos jugados` : `${delEquipo.length} ${delEquipo.length === 1 ? "partido" : "partidos"}`}${jUltimaFiltro > 0 ? `, hasta la J${jUltimaFiltro}` : ""}${condicion === "todos" ? "" : ` · sólo ${rotuloLugar(condicion)}`}.${incompleto ? "" : " Goles, tramos y resultados, comparados con la media de la liga; cómo llegan, de nuestros partidos (Hudl)."}${sinMinuto.length ? ` En ${sinMinuto.length === 1 ? "un partido" : `${sinMinuto.length} partidos`} falta el minuto de algún gol: cuenta en los totales y no en las franjas.` : ""}`} icon={Lightbulb}>
            <ul className="space-y-2.5">
              {importante.map((frase, i) => (
                <li key={i} className="flex gap-2.5 text-[14px] leading-relaxed text-white/80">
                  <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#C8A96B]" aria-hidden />
                  <span>
                    {frase.texto}
                    {frase.accion ? (
                      <span className="mt-0.5 block text-[13px] font-medium" style={{ color: "var(--rmcf-gold-ink)" }}>
                        {frase.accion}
                      </span>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
            {aviso ? <p className="mt-3 text-[11px] text-white/40">{aviso}</p> : null}
          </Panel>
          ) : null}

          {/* ---------------- marcar primero ---------------- */}
          {/* Un filtro (casa o fuera) que deja la tabla sin partidos la quita entera. */}
          {incompleto || !(primero.eq.propio.n + primero.eq.rival.n + primero.eq.nadie.n) ? null : (
          <Panel
            title={nos("¿Qué pasa cuando marcamos primero?", "¿Qué pasa cuando marca primero?")}
            subtitle="Cómo acaban los partidos según quién abre el marcador, frente a la liga con la misma condición."
            icon={Trophy}
            analisis={primeroSinRepetir.length ? <div className="px-4 pb-4 sm:px-5"><Lectura>{primeroSinRepetir.join(" ")}</Lectura></div> : undefined}
          >
            {/* 11/11/2026 (expertos, ronda 2): cabeceras cortas con su leyenda
                (a 390 px se partían en tres líneas), «tendencia» sólo en la
                columna Partidos y, con un solo partido, sin comparar con la liga. */}
            <Tabla
              cabeza={["", "PJ", "G", "E", "P", "Pts/PJ", "Liga"]}
              ocultaMovil={[2, 3, 4]}
              filas={(["propio", "rival", "nadie"] as const).filter((k) => primero.eq[k].n > 0).map((k) => {
                const e = primero.eq[k];
                const l = primero.lg[k];

                return [
                  <span key={`f-${k}`}>
                    {/* 10/11/2026: en el móvil, la primera columna corta («Marcamos 1.º»). */}
                    <span className="sm:hidden">{k === "propio" ? nos("Marcamos 1.º", "Marca 1.º") : k === "rival" ? nos("Nos marcan 1.º", "Recibe 1.º") : "0-0"}</span>
                    <span className="hidden sm:inline">{k === "propio" ? nos("Marcamos primero", "Marca primero") : k === "rival" ? nos("Nos marcan primero", "Recibe primero") : "Nadie marca (0-0)"}</span>
                    {/* 16/11/2026 (experto de fútbol): «tendencia» en la columna del
                        nombre, no bajo el número (a 390 px descuadraba la fila); y en
                        el móvil, donde no caben G, E y P, el balance en la misma celda. */}
                    {e.n < 5 ? <span className="block text-[11px] font-normal text-white/55">tendencia</span> : null}
                    <span className="block text-[11px] font-normal text-white/55 sm:hidden">
                      {e.G}G {e.E}E {e.P}P
                    </span>
                  </span>,
                  e.n,
                  e.G,
                  e.E,
                  e.P,
                  /* 30/10/2026: la base va en la columna Partidos, no repetida en cada celda (marketing). */
                  e.n === 1 ? fmt(media(e.G * 3 + e.E, e.n)) : <Contra key={k} valor={media(e.G * 3 + e.E, e.n)} liga={media(l.G * 3 + l.E, l.n)} mejorAlto n={e.n} sinBase />,
                  e.n === 1 ? "" : fmt(media(l.G * 3 + l.E, l.n)),
                ];
              })}
            />
            <p className="mt-2 text-[11px] text-white/50">
              PJ: partidos · G, E, P: ganados, empatados, perdidos · Pts/PJ: puntos por partido · Liga: puntos por partido de los equipos de la liga en la misma situación{condicion === "todos" ? "" : ` (${rotuloLugar(condicion)})`}.
            </p>
          </Panel>
          )}
            </>
          ) : null}

          {vistaVer === "minutos" ? (
            <>
          {/* ---------------- franjas ---------------- */}
          <Panel
            title={nos("¿En qué minutos marcamos y en cuáles nos marcan?", "¿En qué minutos marca y en cuáles le marcan?")}
            subtitle={`${poblacion}. Arriba los ${totalFranjasGf} goles a favor, abajo los ${totalFranjasGc} en contra. La raya es lo que marca (o encaja) un equipo medio de la liga en ese tramo.`}
            icon={Clock}
            analisis={deFranjas.length ? <div className="px-4 pb-4 sm:px-5"><Lectura>{deFranjas.join(" ")}</Lectura></div> : undefined}
          >
            <GraficaFranjas filas={filasFranja} alVideo={abreTramo} />

            <details className="mt-5">
              <summary className="cursor-pointer text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45 hover:text-white/70">Ver la tabla</summary>
              <div className="mt-3">
                <Tabla
                  cabeza={conLigaContra ? ["Franja", "A favor", "En contra", "Balance", "A favor / partido", "Liga", "En contra / partido", "Liga"] : ["Franja", "A favor", "En contra", "Balance", "A favor / partido", "En contra / partido", "Media liga / partido"]}
                  filas={filasFranja.map((f) => [
                    f.franja.nombre,
                    f.gf,
                    f.gc,
                    f.gf - f.gc > 0 ? `+${f.gf - f.gc}` : f.gf - f.gc,
                    <Contra key="a" valor={media(f.gf, f.partidos)} liga={f.ligaPP} mejorAlto />,
                    ...(conLigaContra
                      ? [fmt(f.ligaPP), <Contra key="b" valor={media(f.gc, f.partidos)} liga={f.ligaContraPP} mejorAlto={false} />, fmt(f.ligaContraPP)]
                      : [<Contra key="b" valor={media(f.gc, f.partidos)} liga={f.ligaContraPP} mejorAlto={false} />, fmt(f.ligaPP)]),
                  ])}
                  pie={
                    conLigaContra
                      ? ["Total", gf, gc, gf - gc > 0 ? `+${gf - gc}` : gf - gc, fmt(media(gf, delEquipo.length)), fmt(ligaGolesPP), fmt(media(gc, delEquipo.length)), fmt(ligaContraPP)]
                      : ["Total", gf, gc, gf - gc > 0 ? `+${gf - gc}` : gf - gc, fmt(media(gf, delEquipo.length)), fmt(media(gc, delEquipo.length)), fmt(ligaGolesPP)]
                  }
                />
              </div>
            </details>
          </Panel>

          {/* ---------------- remates por franja ---------------- */}
          {rematesFranja ? (
            <Panel
              title="¿Cuándo rematamos y cuándo nos rematan?"
              subtitle={explicativos ? `Del timeline de Hudl de ${rematesFranja.n} de nuestros partidos (Wyscout no da el minuto de los remates).` : `En ${rematesFranja.n} de nuestros partidos.`}
              icon={Crosshair}
              analisis={rematesFranja.lectura ? <div className="px-4 pb-4 sm:px-5"><Lectura>{rematesFranja.lectura}</Lectura></div> : undefined}
            >
              <Tabla
                cabeza={["Franja", "Remates nuestros", "A puerta", "Gol", "Remates del rival", "A puerta", "Gol"]}
                filas={rematesFranja.filas}
                pie={[
                  "Total",
                  rematesFranja.total.filter((r) => r.nuestro).length,
                  rematesFranja.total.filter((r) => r.nuestro && r.aPuerta).length,
                  rematesFranja.total.filter((r) => r.nuestro && r.gol).length,
                  rematesFranja.total.filter((r) => !r.nuestro).length,
                  rematesFranja.total.filter((r) => !r.nuestro && r.aPuerta).length,
                  rematesFranja.total.filter((r) => !r.nuestro && r.gol).length,
                ]}
              />
            </Panel>
          ) : null}
            </>
          ) : null}

          {vistaVer === "casa" ? (
            <>
          {/* ---------------- local y visitante ---------------- */}
          <Panel
            title={nos("¿Rendimos igual en casa que fuera?", "¿Rinde igual en casa que fuera?")}
            subtitle={`Por partido. ▲ mejor y ▼ peor que la liga en la misma condición.${explicativos ? ` Remates y xG de Wyscout: ${cL.nw + cV.nw} de ${cL.n + cV.n} partidos; el umbral es un 10 %.` : ""}`}
            icon={Home}
            analisis={deCondicion.length ? <div className="px-4 pb-4 sm:px-5"><Lectura>{deCondicion.join(" ")}</Lectura></div> : undefined}
          >
            <Tabla
              cabeza={["Por partido", enCasa, "Liga en casa", fuera, "Liga fuera"]}
              filas={[
                { seccion: "Resultado" },
                ["Partidos jugados", cL.n, "", cV.n, ""],
                ["Puntos", <Contra key="1" valor={cL.puntos} liga={lL.puntos} mejorAlto />, fmt(lL.puntos), <Contra key="2" valor={cV.puntos} liga={lV.puntos} mejorAlto />, fmt(lV.puntos)],
                ["Goles a favor", <Contra key="3" valor={cL.gf} liga={lL.gf} mejorAlto />, fmt(lL.gf), <Contra key="4" valor={cV.gf} liga={lV.gf} mejorAlto />, fmt(lV.gf)],
                ["Goles en contra", <Contra key="5" valor={cL.gc} liga={lL.gc} mejorAlto={false} />, fmt(lL.gc), <Contra key="6" valor={cV.gc} liga={lV.gc} mejorAlto={false} />, fmt(lV.gc)],
                { seccion: nos("Ataque: cuánto generamos y cuánto acertamos", "Ataque: cuánto genera y cuánto acierta") },
                ["Remates", <Contra key="7" valor={cL.tiros} liga={lL.tiros} mejorAlto dec={1} />, fmt(lL.tiros, 1), <Contra key="8" valor={cV.tiros} liga={lV.tiros} mejorAlto dec={1} />, fmt(lV.tiros, 1)],
                ["Remates a puerta", <Contra key="9" valor={cL.aPuerta} liga={lL.aPuerta} mejorAlto dec={1} />, fmt(lL.aPuerta, 1), <Contra key="10" valor={cV.aPuerta} liga={lV.aPuerta} mejorAlto dec={1} />, fmt(lV.aPuerta, 1)],
                ["% de remates a puerta", <Contra key="17" valor={cL.precision} liga={lL.precision} mejorAlto dec={0} sufijo=" %" />, `${fmt(lL.precision, 0)} %`, <Contra key="18" valor={cV.precision} liga={lV.precision} mejorAlto dec={0} sufijo=" %" />, `${fmt(lV.precision, 0)} %`],
                ["% de remates que son gol", <Contra key="15" valor={cL.conversion} liga={lL.conversion} mejorAlto dec={0} sufijo=" %" />, `${fmt(lL.conversion, 0)} %`, <Contra key="16" valor={cV.conversion} liga={lV.conversion} mejorAlto dec={0} sufijo=" %" />, `${fmt(lV.conversion, 0)} %`],
                ["Goles esperados (xG)", <Contra key="11" valor={cL.xg} liga={lL.xg} mejorAlto />, fmt(lL.xg), <Contra key="12" valor={cV.xg} liga={lV.xg} mejorAlto />, fmt(lV.xg)],
                ["Goles por encima (+) o por debajo (−) del xG", <Contra key="13" valor={cL.golesMenosXg} liga={lL.golesMenosXg} mejorAlto />, fmt(lL.golesMenosXg), <Contra key="14" valor={cV.golesMenosXg} liga={lV.golesMenosXg} mejorAlto />, fmt(lV.golesMenosXg)],
                ["Balón parado que acaba en remate", <Contra key="21" valor={cL.abp} liga={lL.abp} mejorAlto dec={1} />, fmt(lL.abp, 1), <Contra key="22" valor={cV.abp} liga={lV.abp} mejorAlto dec={1} />, fmt(lV.abp, 1)],
                { seccion: nos("Defensa: lo que concedemos", "Defensa: lo que concede") },
                ["Remates en contra", <Contra key="23" valor={cL.tirosContra} liga={lL.tirosContra} mejorAlto={false} dec={1} />, fmt(lL.tirosContra, 1), <Contra key="24" valor={cV.tirosContra} liga={lV.tirosContra} mejorAlto={false} dec={1} />, fmt(lV.tirosContra, 1)],
                ["xG en contra", <Contra key="25" valor={cL.xgContra} liga={lL.xgContra} mejorAlto={false} />, fmt(lL.xgContra), <Contra key="26" valor={cV.xgContra} liga={lV.xgContra} mejorAlto={false} />, fmt(lV.xgContra)],
              ]}
            />

            <details className="mt-5">
              <summary className="cursor-pointer text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45 hover:text-white/70">Goles por franja en casa y fuera</summary>
              <div className="mt-3">
                <Tabla cabeza={["Franja", "En casa (favor - contra)", "Fuera (favor - contra)", "Liga: goles del local / partido", "Liga: goles del visitante / partido"]} filas={filasFranjaLado} />
              </div>
            </details>
          </Panel>
            </>
          ) : null}

          {vistaVer === "tipo" ? (
            <>
          {/* ---------------- tipología ---------------- */}
          <Panel
            title={nos("¿Cómo marcamos y cómo nos marcan?", "¿Cómo llegan los goles?")}
            subtitle={
              esNuestro
                ? explicativos
                  ? "De nuestros partidos, con el timeline de Hudl y las grabaciones tácticas. Es una propuesta: cada gol se corrige en Gol a gol, donde está también su ficha técnica, su vídeo y el enlace a Hudl."
                  : "Cada gol se puede cambiar en Gol a gol, con su ficha técnica y su vídeo."
                : "Sólo los goles de sus partidos contra nosotros. Del resto de la liga se sabe si fue de penalti o en propia puerta."
            }
            icon={Shapes}
            analisis={esNuestro && deTipologia.length ? <div className="px-4 pb-4 sm:px-5"><Lectura>{deTipologia.join(" ")}</Lectura></div> : undefined}
            action={<SaveState status={manual.status} localOnly={manual.localOnly} savedAt={manual.lastSavedAt} sinGuardar={manual.sinGuardar} onGuardar={() => void manual.guardaYa()} />}
          >
            {conTipo.length ? <GraficasTipologia goles={conTipo} colorFavor={ORO} colorContra={PEOR} onGol={alPincharGol} totales={{ favor: gf, contra: gc }} /> : null}

            <details className="mt-6">
              <summary className="cursor-pointer text-[11px] font-semibold uppercase tracking-[0.14em] text-white/45 hover:text-white/70">Ver la tabla y lo que se sabe del resto de la liga</summary>
            <div className="mt-3 grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)]">
              <div className="min-w-0 overflow-x-auto">
                <table className="w-full min-w-[360px] text-sm">
                  <thead>
                    <tr className="border-b border-white/10 text-[11px] uppercase tracking-[0.14em] text-white/40">
                      <th className="px-3 py-2 text-left font-medium">Cómo llega el gol</th>
                      <th className="px-3 py-2 text-left font-medium" style={{ color: ORO }}>
                        A favor ({tipologia.totalFavor})
                      </th>
                      <th className="px-3 py-2 text-left font-medium" style={{ color: PEOR }}>
                        En contra ({tipologia.totalContra})
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {FASES.map((fase) => {
                      const sumaFase = (m: Map<string, number>) => fase.tipos.reduce((s, t) => s + (m.get(t.clave) ?? 0), 0);
                      const ff = sumaFase(tipologia.cuenta.favor);
                      const fc = sumaFase(tipologia.cuenta.contra);
                      const maximo = Math.max(1, tipologia.totalFavor, tipologia.totalContra);

                      return [
                        <tr key={fase.fase} className="bg-white/[0.05] text-[11px] font-semibold uppercase tracking-[0.12em] text-white/80">
                          <td className="px-3 py-1.5">{fase.fase}</td>
                          <td className="px-3 py-1.5 tabular-nums">
                            {ff} <span className="font-normal text-white/45">· {pct(ff, tipologia.totalFavor)}</span>
                          </td>
                          <td className="px-3 py-1.5 tabular-nums">
                            {fc} <span className="font-normal text-white/45">· {pct(fc, tipologia.totalContra)}</span>
                          </td>
                        </tr>,
                        ...fase.tipos.map((t) => {
                          const a = tipologia.cuenta.favor.get(t.clave) ?? 0;
                          const b = tipologia.cuenta.contra.get(t.clave) ?? 0;
                          const celda = (n: number, color: string) => (
                            <td className="px-3 py-1.5">
                              <span className="flex items-center gap-2">
                                <span className="h-2 rounded-full" style={{ width: `${(n / maximo) * 100}%`, maxWidth: 120, minWidth: n ? 6 : 0, backgroundColor: color }} />
                                <span className="tabular-nums" style={{ color: n ? undefined : tinta(0.25) }}>
                                  {n || ""}
                                </span>
                              </span>
                            </td>
                          );

                          return (
                            <tr key={t.clave} className="border-b border-white/[0.06]">
                              <td className={`px-3 py-1.5 pl-5 ${a || b ? "text-white/80" : "text-white/35"}`}>{t.nombre}</td>
                              {celda(a, ORO)}
                              {celda(b, PEOR)}
                            </tr>
                          );
                        }),
                      ];
                    })}
                  </tbody>
                </table>
              </div>

              <div className="min-w-0 space-y-3">
                <p className="text-[11px] uppercase tracking-[0.16em] text-white/40">Penaltis y goles en propia puerta: toda la liga</p>
                <Tabla
                  cabeza={["", "Penalti", "Propia puerta", "Resto"]}
                  filas={[
                    [`${equipo.split(" ").slice(-1)[0]} a favor`, pct(origenLiga.favor.penalti, origenLiga.favor.n), pct(origenLiga.favor.propia, origenLiga.favor.n), pct(origenLiga.favor.n - origenLiga.favor.penalti - origenLiga.favor.propia, origenLiga.favor.n)],
                    [`${equipo.split(" ").slice(-1)[0]} en contra`, pct(origenLiga.contra.penalti, origenLiga.contra.n), pct(origenLiga.contra.propia, origenLiga.contra.n), pct(origenLiga.contra.n - origenLiga.contra.penalti - origenLiga.contra.propia, origenLiga.contra.n)],
                    ["Liga", pct(origenLiga.liga.penalti, origenLiga.liga.n), pct(origenLiga.liga.propia, origenLiga.liga.n), pct(origenLiga.liga.n - origenLiga.liga.penalti - origenLiga.liga.propia, origenLiga.liga.n)],
                  ]}
                />
                {explicativos && doc.sinTimeline?.length ? (
                  <p className="text-[11px] leading-relaxed text-white/40">
                    Sin timeline de Hudl (no se pueden clasificar solos): {doc.sinTimeline.join(" · ")}. Se clasifican a mano en la lista.
                  </p>
                ) : null}
              </div>
            </div>
            </details>
          </Panel>
            </>
          ) : null}

          {vistaVer === "goles" ? (
            <>
          {/* ---------------- lista ---------------- */}
          <Panel
            title="Gol a gol"
            subtitle={esNuestro ? "Cada gol abre su ficha técnica: nuestra fase, desde dónde arranca, el tipo de acción y lo que hicimos nosotros." : "Los goles de sus partidos contra nosotros llevan tipología."}
            icon={ListOrdered}
            bodyClassName="p-0"
            action={esNuestro ? <SaveState status={tecnicoManual.status} localOnly={tecnicoManual.localOnly} savedAt={tecnicoManual.lastSavedAt} sinGuardar={tecnicoManual.sinGuardar} onGuardar={() => void tecnicoManual.guardaYa()} /> : undefined}
          >
            {/* 03/11/2026: en el móvil y la tablet pequeña, tarjetas; la tabla de 720 px no cabía. */}
            <ul className="divide-y divide-white/[0.06] md:hidden">
              {goles.map((g) => {
                const lado = ladoDe(g.partido, equipo)!;
                const info = doc.tipologia?.[g.clave];
                const t = tipoDe(g.clave);
                const ficha = fichas.get(g.clave);
                const eje = ejeDe(ficha);

                return (
                  <li key={g.clave} data-fila-accion={g.clave} className="min-w-0 px-4 py-3 outline-none">
                    <div className="flex min-w-0 items-center justify-between gap-2">
                      <span className="inline-flex min-w-0 items-center gap-2 text-sm">
                        <span className="tabular-nums text-white/50">J{g.partido.jornada}</span>
                        <span className="tabular-nums text-white/80">{rotuloMinuto(g)}</span>
                        <span className="inline-flex items-center gap-1 font-semibold tabular-nums" style={{ color: g.aFavor ? ORO : PEOR }}>
                          <Goal size={12} aria-hidden /> {marcadorTras(g.partido, g.indice, lado)}
                        </span>
                      </span>
                      {ficha?.revisado ? <CircleCheck size={15} className="shrink-0 text-[#C8A96B]" aria-label="Revisado en vídeo" /> : null}
                    </div>
                    <p className="mt-0.5 truncate text-[12px] text-white/55">
                      {g.partido.local} {g.partido.gl}-{g.partido.gv} {g.partido.visitante}
                    </p>
                    {g.jugador || g.asistente ? (
                      <p className="mt-0.5 text-[12px] text-white/75">
                        {g.jugador}
                        {g.jugador && g.tipo ? <span className="ml-1 text-white/40">({g.tipo === "penalti" ? "penalti" : "en propia"})</span> : null}
                        {g.asistente ? <span className="text-white/40">{g.jugador ? " · " : ""}asiste {g.asistente}</span> : null}
                      </p>
                    ) : null}
                    {eje ? <p className="mt-1 text-[12px] font-medium text-[#C8A96B]">{eje}</p> : t ? <p className="mt-1 text-[12px] text-white/60">{NOMBRE_TIPO[t]}</p> : null}
                    {ficha?.video || ficha?.hudl ? (
                      <div className="mt-2">
                        <VerGol video={ficha.video} hudl={ficha.hudl} />
                      </div>
                    ) : null}
                    {esNuestro ? (
                      <div className="mt-2">
                        <Button onClick={() => setGolAbierto(g.clave)} icon={Microscope}>
                          Abrir la ficha
                        </Button>
                      </div>
                    ) : info ? (
                      <div className="mt-2 max-w-xs">{selectTipologia(g.clave)}</div>
                    ) : null}
                  </li>
                );
              })}
            </ul>

            <div className="hidden min-w-0 overflow-x-auto md:block">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-[11px] uppercase tracking-[0.14em] text-white/40">
                    <th className="px-3 py-2 text-left font-medium">J.</th>
                    <th className="px-3 py-2 text-left font-medium">Partido</th>
                    <th className="px-3 py-2 text-right font-medium">Min.</th>
                    <th className="px-3 py-2 text-center font-medium">Marcador</th>
                    <th className="px-3 py-2 text-left font-medium">Autor</th>
                    <th className="px-3 py-2 text-left font-medium">Cómo llega</th>
                    {esNuestro ? <th className="px-3 py-2 text-left font-medium">Ficha técnica</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {goles.map((g) => {
                    const lado = ladoDe(g.partido, equipo)!;
                    const info = doc.tipologia?.[g.clave];
                    const t = tipoDe(g.clave);
                    const elegido = manual.value[g.clave];
                    const ficha = fichas.get(g.clave);
                    const eje = ejeDe(ficha);

                    return (
                      <tr key={g.clave} data-fila-accion={g.clave} className="border-b border-white/[0.06] align-top outline-none last:border-0">
                        <td className="px-3 py-2 tabular-nums text-white/50">{g.partido.jornada}</td>
                        <td className="px-3 py-2 text-white/75">
                          <span className="block max-w-[260px] truncate">
                            {g.partido.local} {g.partido.gl}-{g.partido.gv} {g.partido.visitante}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-white/80">{rotuloMinuto(g)}</td>
                        <td className="px-3 py-2 text-center tabular-nums">
                          <span className="inline-flex items-center gap-1.5" style={{ color: g.aFavor ? ORO : PEOR }}>
                            <Goal size={12} aria-hidden /> {marcadorTras(g.partido, g.indice, lado)}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-white/80">
                          {g.jugador}
                          {g.jugador && g.tipo ? <span className="ml-1.5 text-[11px] text-white/40">({g.tipo === "penalti" ? "penalti" : "en propia"})</span> : null}
                          {g.asistente ? <span className="block text-[11px] text-white/40">Asiste {g.asistente}</span> : null}
                        </td>
                        <td className="px-3 py-2">
                          {info || esNuestro ? (
                            <div className="min-w-0 max-w-[300px]">
                              {selectTipologia(g.clave)}
                              {info && (explicativos || !esMetodo(info.motivo)) ? (
                                <p className="mt-1 text-[11px] leading-snug text-white/40">
                                  {explicativos && elegido ? `Elegido a mano${t !== info.tipo && info.tipo ? ` (Hudl decía ${NOMBRE_TIPO[info.tipo]})` : ""}. ` : ""}
                                  {info.motivo}
                                </p>
                              ) : null}
                              <Explicativo>{info?.texto ? <p className="mt-0.5 text-[11px] leading-snug text-white/35">Táctica: {info.texto}</p> : null}</Explicativo>
                            </div>
                          ) : null}
                        </td>
                        {esNuestro ? (
                          <td className="px-3 py-2">
                            <button
                              type="button"
                              onClick={() => setGolAbierto(g.clave)}
                              className="group flex w-full min-w-[150px] max-w-[240px] items-start gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-left text-xs transition hover:bg-white/[0.06]"
                            >
                              {ficha?.revisado ? <CircleCheck size={14} className="mt-px shrink-0 text-[#C8A96B]" aria-label="Revisado en vídeo" /> : <Microscope size={14} className="mt-px shrink-0 text-white/40" aria-hidden />}
                              <span className="min-w-0">
                                <span className="block font-medium text-white/80">{ficha && tieneFicha(ficha) ? "Ver la ficha" : "Rellenar la ficha"}</span>
                                {eje ? <span className="block text-[11px] leading-snug text-white/50">{eje}</span> : null}
                              </span>
                            </button>
                            {ficha?.video || ficha?.hudl ? (
                              <div className="mt-1.5 max-w-[320px]">
                                <VerGol video={ficha.video} hudl={ficha.hudl} />
                              </div>
                            ) : null}
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {!goles.length ? <p className="px-4 py-6 text-center text-sm text-white/40">No hay goles en este tramo.</p> : null}
          </Panel>

          {abierto && esNuestro ? (
            <Dialog
              title={`J${abierto.partido.jornada} · ${rotuloMinuto(abierto)} · ${abierto.aFavor ? "gol nuestro" : "gol en contra"} ${marcadorTras(abierto.partido, abierto.indice, ladoDe(abierto.partido, equipo)!)}`}
              subtitle={[`${abierto.partido.local} ${abierto.partido.gl}-${abierto.partido.gv} ${abierto.partido.visitante}`, abierto.jugador ? `${abierto.jugador}${abierto.tipo ? ` (${abierto.tipo === "penalti" ? "penalti" : "en propia"})` : ""}` : "", abierto.asistente ? `asiste ${abierto.asistente}` : ""].filter(Boolean).join(" · ")}
              onClose={() => {
                void tecnicoManual.guardaYa();
                setGolAbierto(null);
              }}
              footer={
                <>
                  <SaveState status={tecnicoManual.status} localOnly={tecnicoManual.localOnly} savedAt={tecnicoManual.lastSavedAt} sinGuardar={tecnicoManual.sinGuardar} onGuardar={() => void tecnicoManual.guardaYa()} />
                  <Button
                    tone="primary"
                    onClick={() => {
                      void tecnicoManual.guardaYa();
                      setGolAbierto(null);
                    }}
                  >
                    Hecho
                  </Button>
                </>
              }
            >
              <FichaGol
                aFavor={abierto.aFavor}
                ficha={fichas.get(abierto.clave) ?? fichaDe(undefined, undefined)}
                onCambia={cambiaFicha(abierto.clave)}
                explicativos={explicativos}
                tipologia={selectTipologia(abierto.clave)}
                nombres={nombresNuestros}
              />
            </Dialog>
          ) : null}
            </>
          ) : null}

        </div>
          }
        />
        </div>
      )}
    </Marco>
  );
}

function Marco({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-screen bg-[#0B0F14] text-white">
      <div className="flex">
        <Sidebar />

        <section className="flex min-w-0 flex-1 flex-col">
          <Topbar />

          {/* 28/11/2026 (estilo, los tres jueces): `laminas-quietas`; «¿Dónde está en la liga?» salía al 35 %. */}
          <div className="laminas-quietas min-w-0 px-4 py-6 sm:px-6 lg:px-10">{children}</div>
        </section>
      </div>
    </main>
  );
}
