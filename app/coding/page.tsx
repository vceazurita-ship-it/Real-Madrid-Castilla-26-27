"use client";
import { traeJson } from "@/lib/hojaCsv";

/**
 * CODING DE PARTIDO.
 *
 * Ver el partido entero marcando cada acción de cada jugador, sin soltar el
 * teclado. El flujo que manda sobre todo lo demás es éste:
 *
 *     tecla del jugador  →  I  →  (la acción)  →  O  →  clip creado
 *
 * y el vídeo **no se para en ningún momento**. Nada de lo que hay en esta
 * pantalla puede interrumpir ese ciclo: por eso no hay formularios después de
 * crear un clip, el jugador elegido se queda elegido para el siguiente, y todo
 * lo que se guarda se guarda solo.
 *
 * La pantalla sirve para dos trabajos con la misma maquinaria:
 *
 * - **Nuestro partido** (`?ambito=partido`), con la plantilla del Castilla.
 * - **Un rival** (`?ambito=rival&equipo=…`), con la plantilla de scouting, para
 *   preparar el análisis individual de sus jugadores.
 *
 * Lo que cambia entre los dos es de dónde sale la lista de jugadores y qué
 * lleva la carátula de los vídeos; el coding es el mismo.
 *
 * **Y en los dos se puede codificar al equipo, no sólo a alguien.** El sujeto
 * del clip puede ser un jugador (su tecla) o un comportamiento colectivo —la
 * salida de balón, el repliegue— con `⇧` delante de la suya. Es un sujeto o el
 * otro, nunca los dos: elegir uno suelta al anterior, porque un clip contesta
 * a una pregunta sola.
 */

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent as PunteroReact,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowDownWideNarrow,
  BookOpen,
  Eraser,
  Eye,
  EyeOff,
  FileDown,
  FileUp,
  Film,
  Grid3x3,
  Keyboard,
  ListVideo,
  Pause,
  Maximize2,
  Minimize2,
  Minus,
  MoveDiagonal2,
  PanelRightClose,
  PanelRightOpen,
  PenTool,
  Play,
  Search,
  Plus,
  Settings2,
  SkipBack,
  SkipForward,
  Video,
  X,
  ZoomIn,
  ClipboardList,
} from "lucide-react";
import { toast } from "sonner";
import { anclaPedida } from "@/lib/ancla-pedida";
import { mismoClub } from "@/lib/rivals/mismoClub";
import { conRivalEnUrl } from "@/lib/rivals/rival-en-curso";

import {
  AbpHeader,
  Button,
  Dialog,
  Field,
  Notice,
  Panel,
  SaveState,
} from "@/components/abp/ui";
import { ConfiguraCoding } from "@/components/coding/ConfiguraCoding";
import {
  BarraExportacion,
  CARATULA_POR_JUGADOR,
  SEGUNDOS_CARATULA,
  useExportador,
  type ModoCorteUI,
  MEDIDA_POR_DEFECTO,
  TOPE_MEGAS_POR_DEFECTO,
  type ParadaDeClip,
} from "@/components/coding/ExportaClips";
import { FichaClip, ListaClips } from "@/components/coding/ListaClips";
import { LineaDeTiempo } from "@/components/coding/LineaDeTiempo";
import { MatrizCoding } from "@/components/coding/MatrizCoding";
import "./coding.css";
import {
  AyudaTeclado,
  MarcadorCoding,
  PanelCategorias,
  PanelColectivos,
  PanelJugadores,
  PasosCoding,
  TablaResumen,
} from "@/components/coding/piezas";
import {
  ANCLA_CUADRICULA,
  ANCLA_RELLENO,
  FilaPizarra,
  PizarraVideo,
  ReutilizaPizarra,
} from "@/components/coding/PizarraVideo";
import { PanelPantallaCompleta } from "@/components/coding/PanelPantallaCompleta";
import { AnalisisVisual } from "@/components/coding/AnalisisVisual";
import {
  SelectorFuente,
  type VideoElegido,
} from "@/components/coding/SelectorFuente";
import {
  AVISOS_YOUTUBE,
  DialogoNombreYoutube,
  PanelYoutube,
  useYoutube,
} from "@/components/coding/YoutubePanel";
import { Sidebar } from "@/components/ui/sidebar";
import { Bloque, InfoTip, Pastilla, Segmentos, ESTADO } from "@/components/ui/kit";
import { IrACoding } from "@/components/coding/IrACoding";
import { leePlantillasRivales, type PlantillaRival } from "@/lib/coding/plantillas-rivales";
import { PanelSinVideo, type CortadoDeJugador, type JugadorACortar } from "@/components/coding/PanelSinVideo";
import { BotonGolesEnVideo } from "@/components/rivals/BotonGolesEnVideo";
import { useRivalPerfiles } from "@/hooks/useRivalPerfiles";
import { asignaPerfiles } from "@/lib/rivals/perfil-wyscout";
import { rasgoEnPalabras } from "@/lib/rivals/rasgo-en-palabras";
import { useAmenazasRival } from "@/hooks/useAmenazasRival";
import { useOnceProbableRival } from "@/hooks/useOnceProbableRival";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { aObjetos, CASTILLA_OPTA, DOCS_OPTA, type TablaOpta } from "@/lib/opta";
import { casaEquipo } from "@/lib/opta-eventos";
import { repartoXg } from "@/lib/rivals/reparto-xg";
import { dorsalDeLaFila } from "@/lib/rivals/dorsal-fila";
import { playerKey } from "@/lib/rivals/once";
import { conTildes } from "@/lib/rivals/tildes";
import { comoNombre } from "@/lib/duelos-onces";
import { buscadorDeEscudos, traeEscudos } from "@/lib/data-analisis/escudos";
import { casaNombre } from "@/lib/data-analisis/once";
import { fraseAmenaza } from "@/lib/laboratorio/jugada-que-rompe";
import { rotuloDePuesto } from "@/lib/rivals/lineas-puesto";
import { accionesDe, jugadorDePlantilla, leeVideoDeJugador } from "@/lib/coding/jugador-de-video";
import { useAdmin } from "@/hooks/useAdmin";
import { useEtiquetadoEnVideo } from "@/hooks/useEtiquetadoEnVideo";
import { enlaceConPartido, urlPostDelPartido } from "@/lib/post-partido";
import { urlGolesDelEquipo } from "@/lib/rivals/goles-en-video";
import { Topbar } from "@/components/ui/topbar";
import { usePlayers } from "@/hooks/usePlayers";
import { useEscudos } from "@/hooks/useEscudos";
import { useRemoteDoc } from "@/hooks/useRemoteDoc";
import { useReproductor, VELOCIDADES } from "@/hooks/useReproductor";
import { useLanzadera } from "@/hooks/useLanzadera";
import { usePantallaCompleta } from "@/hooks/usePantallaCompleta";
import { acota, useVisor, VISOR_MAXIMO, VISOR_PASO } from "@/hooks/useVisor";
import {
  BarraMarcado,
  SelectorDeMarca,
} from "@/components/coding/BarraMarcado";
import { useSesionCoding } from "@/hooks/useSesionCoding";
import { useCalendario } from "@/hooks/useCalendario";
import { comoNuestro, ordenaPartidos } from "@/lib/castilla/calendario";
import { duracionDeVideoMs } from "@/lib/coding/duracion";
import { abreMp4 } from "@/lib/coding/mp4";
import {
  csvDeClips,
  leeXmlSportscode,
  xmlDeClips,
} from "@/lib/coding/intercambio";
import { encargaDescarga } from "@/lib/trabajos/descargas";
import { caratulaDeJugador } from "@/lib/coding/portada";
import {
  CLAVE_CONFIG_CODING,
  CONFIG_POR_DEFECTO,
  SUJETO_VIDEO_COMPLETO,
  TIPO_CODING,
  apodoCoding,
  apodoSinSiglas,
  clipsDeVideo,
  clipsParaExportar,
  nombreDeFuente,
  clipsPorVideo,
  dorsalDeVideos,
  duracionClip,
  enOrdenDePartido,
  formateaMs,
  formateaTotal,
  mismaFuente,
  normalizaConfig,
  hayFiltro,
  pasaFiltro,
  porCategoria,
  porColectivo,
  ordenIndividual,
  porJugador,
  reparteTeclas,
  tagsDeClips,
  totalCodificadoMs,
  type AmbitoCoding,
  type CategoriaCoding,
  type FiltroClips,
  type ClipCoding,
  type ConfigCoding,
  type FuenteVideo,
  type JugadorCoding,
  type SujetoCoding,
} from "@/lib/coding/modelo";
import {
  componeEscena,
  escenaEn,
  escenaVacia,
  nombreEscena,
  pintaEscena,
  type EscenaTel,
} from "@/lib/coding/telestracion";
import { DESENFOQUE_MS, type Pincel } from "@/lib/efectos-video";
import {
  NOMBRE_PRIVACIDAD,
  subeAYoutube,
  SUBIDA_CANCELADA,
} from "@/lib/coding/youtube-cliente";
import { fechaDeHoy, rellenaPlantilla } from "@/lib/coding/youtube-plantillas";
import { nombreVideo } from "@/lib/coding/nombres";
import { esperaFuentePortada, FAMILIA_PORTADA } from "@/lib/rivals/portada-font";
import { fetchMatches, matchLabel } from "@/lib/ratings/matches";
import {
  SIN_ORDEN,
  cargaOrdenRivales,
  comparaPorCalendario,
  type OrdenRivales,
} from "@/lib/rivals/orden-calendario";
import type { MatchMeta } from "@/lib/ratings/types";

const TEMPORADA = "26 / 27";

/* Lo que hay que decir cuando se marca sin haber elegido a nadie ni nada. */
const SIN_SUJETO =
  "Elige antes un jugador con su tecla, o un comportamiento colectivo con ⇧.";

/* ================================================================== */
/*  PLANTILLAS RIVALES                                                 */
/* ================================================================== */

/* 25/12/2026: la lectura vive en lib/coding/plantillas-rivales (también la usa Clips del rival). */

/* 29/10/2026: el nombre del fichero, legible: sin «.mp4», sin guiones bajos y con
   las tildes que el nombre del fichero perdió («Duelos_a_reos» -> «Duelos aéreos»). */
/* 08/11/2026: la limpieza vive en lib/coding/nombres para que la tabla de
   cortes diga lo mismo que los chips. */
const nombreLimpio = nombreVideo;

/**
 * 10/11/2026: los vídeos sacados del coding se llaman «2-O. Soldevila 1
 * contra 1 y dribling Remates»: jugador y etiquetas pegados. Se parte en el
 * nombre (lo que va antes de la primera etiqueta conocida) y las etiquetas,
 * para enseñarlas en una segunda línea más pequeña.
 */
function parteNombreVideo(
  nombre: string,
  etiquetas: string[],
): { titulo: string; chips: string[] } {
  const bajo = nombre.toLocaleLowerCase("es");
  let corte = -1;
  const chips: { en: number; texto: string }[] = [];

  for (const etiqueta of etiquetas) {
    const limpia = etiqueta.trim();
    if (limpia.length < 3) continue;
    const en = bajo.indexOf(limpia.toLocaleLowerCase("es"));
    if (en <= 0) continue;
    chips.push({ en, texto: limpia });
    if (corte < 0 || en < corte) corte = en;
  }

  if (corte <= 0) return { titulo: nombre, chips: [] };

  return {
    titulo: nombre.slice(0, corte).trim(),
    chips: chips.sort((a, b) => a.en - b.en).map((uno) => uno.texto),
  };
}

/*
| LO CODIFICADO, DE UN VISTAZO (27/11/2026, ronda 9). Dos columnas de barras
| —por categoría y por jugador— con su base y una frase de lectura. Los clips
| de jugador sueltos («Vídeo completo») no son una acción: se cuentan aparte,
| en la frase. Con menos de 2 cortes de partido no hay reparto: sale la guía
| de cuatro pasos (GuiaPasos, justo debajo).
*/
/** Avisa cuando cambia el ancla de la dirección. */
function escuchaAncla(avisa: () => void) {
  window.addEventListener("hashchange", avisa);

  return () => window.removeEventListener("hashchange", avisa);
}

/*
| 28/11/2026 (jueces de estilo): con menos de 2 cortes de partido, en lugar de
| nada (y de una tabla casi vacía como primera lectura), la guía de cuatro
| pasos con sus teclas; el paso hecho se marca.
*/
function GuiaPasos({ hayVideo, hayCortes, plegada = hayCortes }: { hayVideo: boolean; hayCortes: boolean; plegada?: boolean }) {
  const pasos: { n: number; titulo: string; teclas: string[]; texto: string; hecho: boolean }[] = [
    { n: 1, titulo: "Abrir el vídeo", teclas: [], texto: "En el panel del vídeo: su último partido de la carpeta, otro partido, las listas de Hudl, el ordenador o un enlace.", hecho: hayVideo },
    { n: 2, titulo: "Marcar la acción", teclas: ["I", "O"], texto: "Inicio y cierre, o Intro para un corte de un toque. Espacio reproduce o para.", hecho: hayCortes },
    { n: 3, titulo: "Quién y qué", teclas: ["⇧"], texto: "La tecla del jugador y la de la categoría (⇧ + letra, un comportamiento del equipo).", hecho: hayCortes },
    { n: 4, titulo: "Sacar los vídeos", teclas: [], texto: "Se guarda solo. Abajo, «Sacar los vídeos» corta de verdad (ZIP, unificado o YouTube).", hecho: false },
  ];
  return (
    /* 05/12/2026 (jueces): con el primer corte hecho, la guía se pliega. */
    /* 28/12/2026 (jueces de análisis): con sólo vídeos enteros de jugador, plegada pero sin «el primer corte ya está» (un vídeo entero no es un corte). */
    <details open={!plegada} className="mt-4 min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3" aria-label="Cómo se codifica, en cuatro pasos">
      <summary className="cursor-pointer text-[13px] font-semibold leading-snug text-white">Codificar en cuatro pasos{hayCortes ? " · el primer corte ya está" : ""}</summary>
      <ol className="mt-2.5 grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {pasos.map((p) => (
          <li key={p.n} className={`min-w-0 rounded-xl border px-3 py-2 ${p.hecho ? "border-[#C8A96B]/45 bg-[#C8A96B]/[0.08]" : "border-white/10"}`}>
            <p className="flex min-w-0 items-center gap-2 text-[12px] font-semibold text-white">
              <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-[#C8A96B]/60 text-[11px] tabular-nums" style={{ color: "var(--rmcf-gold-ink)" }}>
                {p.hecho ? "✓" : p.n}
              </span>
              <span className="min-w-0 truncate">{p.titulo}</span>
              {p.teclas.map((k) => (
                <kbd key={k} className="rounded border border-white/20 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[11px] text-white/85">{k}</kbd>
              ))}
            </p>
            <p className="mt-1 text-[12px] leading-snug text-white/60">{p.texto}</p>
          </li>
        ))}
      </ol>
    </details>
  );
}

/**
 * `?minutos=` → milisegundos (25/12/2026): separados por comas, «12»
 * (minuto), «34:30» (mm:ss) o «67.5» (decimal con punto). Lo que no se lee,
 * fuera; como mucho 30.
 */
function leeMinutos(crudo: string | null): number[] {
  if (!crudo) return [];
  return crudo
    .split(/[,;|\s]+/)
    .map((uno) => uno.trim())
    .filter(Boolean)
    .map((uno) => {
      const hm = /^(\d{1,3}):(\d{1,2})$/.exec(uno);
      /* «12:75» no es un minuto: los segundos van de 0 a 59 (25/12/2026). */
      if (hm) return Number(hm[2]) < 60 ? (Number(hm[1]) * 60 + Number(hm[2])) * 1000 : NaN;
      const min = Number(uno);
      return Number.isFinite(min) && min >= 0 && min < 200 ? Math.round(min * 60_000) : NaN;
    })
    .filter((ms) => Number.isFinite(ms))
    .slice(0, 30);
}

/** mm:ss de unos milisegundos. */
const mmss = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

/*
| 28/11/2026 (jueces de estilo, «al estilo de Sportscode»): la línea de tiempo
| de cada vídeo con sus cortes, coloreados por categoría. Un vídeo por fila (un
| corte sólo significa algo dentro de SU vídeo); la escala va de 00:00 al cierre
| del último corte, que es lo que se sabe sin abrir el vídeo.
*/
function LineaDeCortes({ cortes, categorias, primerVideo }: { cortes: ClipCoding[]; categorias: CategoriaCoding[]; primerVideo?: string }) {
  const porVideo = new Map<string, ClipCoding[]>();
  for (const c of cortes) {
    const v = c.video || primerVideo || "";
    porVideo.set(v, [...(porVideo.get(v) ?? []), c]);
  }
  const filas = [...porVideo.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 3);
  const colorDe = (id: string) => categorias.find((c) => c.id === id)?.color || "#C8A96B";
  const usadas = categorias.filter((cat) => cortes.some((c) => c.categoriaId === cat.id)).slice(0, 8);
  return (
    <div className="mt-2.5 min-w-0 space-y-2" aria-label="Los cortes en la línea de tiempo de cada vídeo">
      {filas.map(([video, lista]) => {
        const fin = Math.max(1, ...lista.map((c) => c.codingFinMs || c.finMs));
        return (
          <div key={video || "video"} className="min-w-0">
            <p className="flex min-w-0 items-baseline justify-between gap-2 text-[11px] text-white/55">
              <span className="min-w-0 truncate">{video || "Vídeo"} · {lista.length} {lista.length === 1 ? "corte" : "cortes"}</span>
              <span className="shrink-0 font-mono tabular-nums">00:00 – {mmss(fin)}</span>
            </p>
            <div className="relative mt-1 h-5 min-w-0 overflow-hidden rounded-md bg-white/[0.06]">
              {lista.map((c) => {
                const a = c.codingInicioMs || c.inicioMs;
                const b = c.codingFinMs || c.finMs;
                return (
                  <span
                    key={c.id}
                    className="absolute inset-y-0.5 rounded-[2px]"
                    style={{ left: `${(a / fin) * 100}%`, width: `max(3px, ${((b - a) / fin) * 100}%)`, background: colorDe(c.categoriaId) }}
                    title={`${mmss(a)} · ${c.jugadorNombre || ""} · ${categorias.find((x) => x.id === c.categoriaId)?.nombre ?? "Sin categoría"}`}
                  />
                );
              })}
            </div>
          </div>
        );
      })}
      {usadas.length > 0 && (
        <p className="flex min-w-0 flex-wrap gap-x-3 gap-y-1 text-[11px] text-white/60" aria-label="Leyenda de categorías">
          {usadas.map((cat) => (
            <span key={cat.id} className="inline-flex items-center gap-1">
              <span className="inline-block h-2.5 w-2.5 rounded-[2px]" style={{ background: cat.color || "#C8A96B" }} />
              {cat.nombre}
            </span>
          ))}
        </p>
      )}
    </div>
  );
}

function ResumenCortes({ clips, categorias, hayVideo = false, primerVideo }: { clips: ClipCoding[]; categorias: CategoriaCoding[]; hayVideo?: boolean; primerVideo?: string }) {
  const cortes = clips.filter((c) => c.jugadorId !== SUJETO_VIDEO_COMPLETO.id);
  /* 05/12/2026 (jueces, análisis y marketing): sin vídeo y sin cortes ya está «Para empezar» en la lista; la guía de cuatro pasos repetía lo mismo. */
  /* 17/12/2026 (estilo visual común, jueces): con el primer corte hecho, la guía ya no ocupa sitio: los cuatro pasos están en el ⓘ de la cabecera. */
  /* 25/12/2026 (los jueces): con vídeos enteros ya en la lista, la guía sale plegada (abierta tapaba medio móvil). */
  if (cortes.length < 2) return (clips.length === 0 && !hayVideo) || cortes.length > 0 ? null : <GuiaPasos hayVideo={hayVideo} hayCortes={false} plegada={clips.length > 0} />;
  const sueltos = clips.length - cortes.length;
  const porCat = porCategoria(cortes, categorias).filter((f) => f.clave !== "sin-categoria").slice(0, 5);
  const porJug = porJugador(cortes).slice(0, 5);
  const columnas = [
    { titulo: "Por categoría", filas: porCat.map((f) => ({ clave: f.clave, nombre: f.etiqueta, n: f.clips, color: categorias.find((c) => c.id === f.clave)?.color })) },
    { titulo: "Por jugador", filas: porJug.map((f) => ({ clave: f.clave, nombre: f.etiqueta, n: f.clips, color: undefined as string | undefined })) },
  ].filter((c) => c.filas.length > 0);
  if (!columnas.length) return null;
  const top = porCat[0] ?? null;
  /* 17/12/2026 (estilo visual común): Bloque del kit; titular de una línea con la cifra, la base al ⓘ y «tendencia» como Pastilla gris. */
  const frase = top ? `Lo más cortado, ${top.etiqueta.toLowerCase()}: ${top.clips} de ${cortes.length}` : `${cortes.length} cortes de partido`;
  return (
    <Bloque
      className="mt-4 min-w-0"
      titulo="Lo codificado"
      frase={frase}
      info={`${cortes.length} cortes de partido${sueltos ? ` y ${sueltos} ${sueltos === 1 ? "clip" : "clips"} de jugador suelto${sueltos === 1 ? "" : "s"} (no cuentan aquí)` : ""}. La línea de tiempo enseña los tres vídeos con más cortes, coloreados por categoría; las barras, las cinco categorías y los cinco jugadores con más cortes. Con menos de 15 cortes, la lectura es tendencia.`}
      accion={cortes.length < 15 ? <Pastilla color={ESTADO.neutro} titulo="Con menos de 15 cortes, tendencia">tendencia</Pastilla> : undefined}
    >
      <LineaDeCortes cortes={cortes} categorias={categorias} primerVideo={primerVideo} />
      <div className={`mt-3 grid min-w-0 gap-4 ${columnas.length > 1 ? "sm:grid-cols-2" : ""}`}>
        {columnas.map((col) => {
          const tope = Math.max(1, ...col.filas.map((f) => f.n));
          return (
            <div key={col.titulo} className="min-w-0">
              <p className="mb-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">{col.titulo}</p>
              <ul className="space-y-1.5">
                {col.filas.map((f) => (
                  <li key={f.clave} className="grid min-w-0 grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)_2rem] items-center gap-2 text-[12px]">
                    <span className="truncate text-white/80" title={f.nombre}>{f.nombre}</span>
                    <span className="block h-2 rounded-full bg-white/[0.06]">
                      <span className="block h-2 rounded-full" style={{ width: `${(f.n / tope) * 100}%`, background: f.color || "#C8A96B" }} />
                    </span>
                    <span className="text-right font-mono font-semibold tabular-nums text-white">{f.n}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </Bloque>
  );
}

/**
 * 10/11/2026: sin vídeo abierto, la pantalla empieza por un solo paso
 * («Elige el vídeo») y lo que sólo sirve al marcar se pliega: en el móvil
 * eran unos 2.500 px de paneles antes de poder trabajar.
 */
function PliegaSinVideo({
  abierto,
  resumen,
  detalle,
  children,
}: {
  abierto: boolean;
  resumen: string;
  detalle: string;
  children: ReactNode;
}) {
  if (abierto) return <>{children}</>;

  return (
    <details className="group rounded-2xl border border-white/10 bg-white/[0.03]">
      {/* 17/12/2026 (estilo visual común, marketing): el mismo cromo que un Bloque del kit (título en versalitas mono oro y ⓘ), sin la frase suelta, que va al ⓘ. */}
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 items-center gap-1">
          <span className="min-w-0 font-mono text-[11px] font-bold uppercase leading-snug tracking-[0.22em] text-[#C8A96B]">{resumen}</span>
          {/* El ⓘ no pliega ni despliega: sólo explica. */}
          <span onClick={(e) => e.preventDefault()}>
            <InfoTip etiqueta={`Cómo se lee: ${resumen}`}>{detalle}</InfoTip>
          </span>
        </span>
        <span className="shrink-0 text-[11px] text-white/45 group-open:hidden">Mostrar</span>
        <span className="hidden shrink-0 text-[11px] text-white/45 group-open:inline">Ocultar</span>
      </summary>
      <div className="space-y-4 px-1 pb-1">{children}</div>
    </details>
  );
}

/* ================================================================== */
/*  A QUIÉN SE PUEDE ANALIZAR                                          */
/* ================================================================== */

/** Las cinco velocidades a la vista (16/11/2026); el resto, en el menú. */
const VELOCIDADES_FIJAS = [0.5, 1, 2, 4, 8];

/** «0,25×», «1×», «20×»: coma decimal y signo de multiplicar. */
function velocidadEnTexto(velocidad: number) {
  return `${velocidad.toLocaleString("es-ES", { maximumFractionDigits: 2 })}×`;
}

/** El documento donde viven los rivales añadidos a mano (los amistosos). */
const CLAVE_RIVALES_CODING = "coding:rivales";

/**
 * Lo que marca un partido nuestro que no sale del calendario.
 *
 * `?partido=propio:<apodo del rival>` es un vídeo propio —un amistoso, un
 * partido que la hoja de la liga todavía no tiene— con su propia sesión de
 * coding, separada de la del partido de liga que se le pareciera.
 */
const PREFIJO_PROPIO = "propio:";

/**
 * Si un nombre es el nuestro.
 *
 * La hoja de scouting trae al propio Castilla entre los equipos —está para
 * otras cosas—, y salía **el primero** en el desplegable de rivales: quien
 * entraba a analizar a un rival se encontraba codificando contra sí mismo. No
 * es un caso raro que merezca un aviso: es que no es un rival.
 */
function esNuestroEquipo(nombre: string) {
  const clave = apodoCoding(nombre);

  return (
    clave === "rmc" ||
    clave.startsWith("rmc-") ||
    clave.includes("castilla") ||
    clave === "real-madrid-c"
  );
}

/**
 * Los dorsales sueltos, para un rival del que no hay plantilla.
 *
 * En un amistoso —o en un rival que el scouting todavía no ha cargado— no hay
 * nombres, pero sí hay camisetas. Codificar «el 9» es exactamente lo que hace
 * un analista con el partido en marcha, y luego se le pone el nombre al vídeo.
 */
const DORSALES_SUELTOS: JugadorCoding[] = Array.from(
  { length: 20 },
  (_, indice) => ({
    id: `dorsal-${indice + 1}`,
    nombre: `Dorsal ${indice + 1}`,
    dorsal: indice + 1,
  }),
);

type RivalCoding = {
  /** El apodo, que es lo que va en la URL y en la clave de la sesión. */
  clave: string;
  nombre: string;
  /** De dónde ha salido: del calendario, del scouting o escrito a mano. */
  origen: "liga" | "scouting" | "propio";
};

/* ================================================================== */
/*  LA PÁGINA                                                          */
/* ================================================================== */

/**
 * Lleva el vídeo a un instante y espera al fotograma.
 *
 * Con plazo, y esto no es cautela de más: un `seeked` que no llega —un fichero
 * que se movió, un decodificador atascado— dejaría la exportación esperando
 * para siempre, con su aviso girando y sin decir nada. Devuelve `false` y esa
 * pizarra no se quema; el vídeo sale igual.
 */
function vePorElFotograma(video: HTMLVideoElement, segundos: number) {
  return new Promise<boolean>((listo) => {
    const acaba = (valor: boolean) => {
      clearTimeout(plazo);
      video.removeEventListener("seeked", llegada);
      listo(valor);
    };

    /*
    | Que haya llegado la búsqueda no quiere decir que haya imagen.
    |
    | `drawImage` de un vídeo sin fotograma **no pinta nada y no falla**: deja
    | el lienzo como estaba. Componer ahí daba una pizarra con el fotograma de
    | antes o —recién abierto el vídeo— con nada debajo del dibujo.
    | `requestVideoFrameCallback` avisa cuando el fotograma es de verdad; con
    | su propio plazo corto, porque un vídeo parado en el sitio no vuelve a
    | dar ninguno y eso también vale.
    */
    const conFotograma = video as HTMLVideoElement & {
      requestVideoFrameCallback?: (fn: () => void) => number;
    };

    const llegada = () => {
      if (typeof conFotograma.requestVideoFrameCallback !== "function") {
        acaba(true);
        return;
      }

      const corto = setTimeout(() => acaba(true), 400);

      conFotograma.requestVideoFrameCallback(() => {
        clearTimeout(corto);
        acaba(true);
      });
    };

    const plazo = setTimeout(() => acaba(false), 5000);

    video.addEventListener("seeked", llegada);

    /* Ya está ahí: no habría `seeked` y la espera se comería cinco segundos. */
    if (Math.abs(video.currentTime - segundos) < 0.001) llegada();
    else video.currentTime = segundos;
  });
}

/**
 * Abre un vídeo de la sesión en un reproductor que no se ve.
 *
 * Es para quemar las pizarras de un vídeo que no está en el reproductor: una
 * pizarra se compone con el fotograma de su propio vídeo. Va dentro de la
 * página —fuera de la vista— porque hay navegadores que no descodifican un
 * `<video>` suelto. `null` si no se abre en quince segundos.
 */
async function abreVideoOculto(src: string): Promise<HTMLVideoElement | null> {
  if (!src) return null;

  const video = document.createElement("video");

  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.style.cssText =
    "position:fixed;left:-10000px;top:0;width:4px;height:4px;opacity:0;pointer-events:none";

  document.body.appendChild(video);

  const abierto = await new Promise<boolean>((listo) => {
    const plazo = setTimeout(() => listo(false), 15_000);

    video.addEventListener(
      "loadeddata",
      () => {
        clearTimeout(plazo);
        listo(true);
      },
      { once: true },
    );

    video.addEventListener(
      "error",
      () => {
        clearTimeout(plazo);
        listo(false);
      },
      { once: true },
    );

    video.src = src;
  });

  if (!abierto) {
    cierraVideoOculto(video);

    return null;
  }

  return video;
}

function cierraVideoOculto(video: HTMLVideoElement) {
  video.removeAttribute("src");
  video.load();
  video.remove();
}

/**
 * ¿Hay que animar esta pizarra al montar? (01/12/2026, efectos del vídeo del
 * canal). La «Pausa con lupa» crece y abre su franja, y las flechas animadas
 * se trazan: con la imagen quieta de siempre se verían ya enteras.
 */
function escenaAnimada(escena: EscenaTel) {
  return escena.dibujos.some((dibujo) => dibujo.tipo === "pausa" || dibujo.animado);
}

/**
 * La parada animada para los motores del navegador: el fotograma limpio y la
 * pizarra encima con el `progreso` de la parada. Mismo encaje que la imagen
 * quieta (centrada, sin deformar) para que el vertical no se estire.
 */
function animaParada(escena: EscenaTel, limpio: ImageBitmap) {
  let capa: OffscreenCanvas | null = null;

  return (pincel: Pincel, ancho: number, alto: number, progreso: number) => {
    const escala = Math.min(ancho / limpio.width, alto / limpio.height);
    const w = Math.max(2, Math.round(limpio.width * escala));
    const h = Math.max(2, Math.round(limpio.height * escala));
    const x = Math.round((ancho - w) / 2);
    const y = Math.round((alto - h) / 2);

    if (!capa || capa.width !== w || capa.height !== h) capa = new OffscreenCanvas(w, h);

    const pincelCapa = capa.getContext("2d");

    pincel.fillStyle = "#000";
    pincel.fillRect(0, 0, ancho, alto);
    pincel.drawImage(limpio, x, y, w, h);

    if (!pincelCapa) return;

    pintaEscena(pincelCapa as unknown as CanvasRenderingContext2D, {
      escena,
      medidas: { ancho: w, alto: h },
      progreso,
      imagen: limpio,
      imagenAncho: limpio.width,
      imagenAlto: limpio.height,
      edicion: false,
      familia: FAMILIA_PORTADA,
    });

    pincel.drawImage(capa, x, y);
  };
}

export default function CodingPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen bg-[#0B0F14] p-10 text-white/40">
          Abriendo el coding…
        </main>
      }
    >
      <Coding />
    </Suspense>
  );
}

function Coding() {
  const router = useRouter();
  const params = useSearchParams();

  /*
  | De partida se codifica **a un rival**.
  |
  | Es para lo que se usa esto casi siempre: los cortes que se llevan a la
  | charla son del equipo al que se juega, no de nosotros. Nuestro partido
  | sigue a un toque en el conmutador de al lado, y quien llegue desde un
  | enlace con `?ambito=partido` —la biblioteca de un jugador, un enlace
  | guardado— cae donde dice el enlace.
  */
  const ambito: AmbitoCoding =
    params.get("ambito") === "partido" ? "partido" : "rival";

  /* Clips del rival es sección del administrador (25/12/2026): su enlace, sólo para él. */
  const { admin } = useAdmin();

  /* ------------------------------------------------- configuración */

  const configDoc = useRemoteDoc<ConfigCoding>({
    key: CLAVE_CONFIG_CODING,
    kind: TIPO_CODING,
    fallback: CONFIG_POR_DEFECTO,
  });

  const config = useMemo(
    () => normalizaConfig(configDoc.value),
    [configDoc.value],
  );

  /* ------------------------------------------------------ qué se ve */

  const { players } = usePlayers();
  const escudoDe = useEscudos();
  /* 28/12/2026 (ronda 3, marketing: el CE Europa salía como un círculo «CE»): de respaldo, los escudos de la categoría (pares nombre-escudo, una petición por pestaña). */
  const [escudosCategoria, setEscudosCategoria] = useState<((equipo: string) => string | null) | null>(null);
  useEffect(() => {
    let vivo = true;
    void traeEscudos().then((lista) => {
      if (vivo && lista.length) setEscudosCategoria(() => buscadorDeEscudos(lista));
    });
    return () => {
      vivo = false;
    };
  }, []);

  const [partidos, setPartidos] = useState<MatchMeta[]>([]);

  /*
  | 30/10/2026: el último partido jugado sale del calendario de BeSoccer, que
  | trae el marcador. La hoja de partidos no lo tenía en todos y el
  | desplegable se quedaba en el próximo rival (Cartagena) en vez del de la
  | última jornada, que es el vídeo que se codifica en la semana.
  */
  const { partidos: calendarioCastilla } = useCalendario();
  const ultimoJugadoRival = useMemo(() => {
    const jugados = ordenaPartidos(calendarioCastilla)
      .map(comoNuestro)
      .filter((uno) => uno.jugado);

    return jugados[jugados.length - 1]?.rival ?? "";
  }, [calendarioCastilla]);

  /*
  | 27/11/2026 (análisis, ronda 11): la lista de rivales no decía su orden.
  | Cada rival del calendario lleva su próximo partido («J14 · dom 29 nov»);
  | el que ya no tiene partido por delante, el último jugado.
  */
  const cuandoRival = useMemo(() => {
    const mapa = new Map<string, string>();
    const todos = ordenaPartidos(calendarioCastilla).map(comoNuestro);
    const rotulo = (p: (typeof todos)[number]) => {
      const f = new Date(`${p.cuando.slice(0, 10)}T12:00:00`);
      const dia = Number.isNaN(f.getTime())
        ? ""
        : f.toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "").replace(",", "");
      return [p.jornada ? `J${p.jornada}` : "", dia].filter(Boolean).join(" · ");
    };
    for (const p of todos.filter((uno) => !uno.jugado)) {
      const k = apodoSinSiglas(p.rival);
      if (!mapa.has(k)) mapa.set(k, rotulo(p));
    }
    for (const p of [...todos].reverse().filter((uno) => uno.jugado)) {
      const k = apodoSinSiglas(p.rival);
      if (!mapa.has(k)) mapa.set(k, `${rotulo(p)}, jugado`);
    }
    return mapa;
  }, [calendarioCastilla]);
  const [plantillas, setPlantillas] = useState<PlantillaRival[]>([]);
  /* 28/12/2026 (ronda 3 de los jueces): las filas tal cual, para su once probable y la regla de dorsales de Scout individual (ESTADO, FOTO). */
  const [filasPlantillas, setFilasPlantillas] = useState<Record<string, unknown>[]>([]);

  useEffect(() => {
    let vivo = true;

    void fetchMatches()
      .then((lista) => {
        if (vivo) setPartidos(lista);
      })
      .catch(() => undefined);

    void traeJson("/api/rivals?action=rivalesPlantillas")
      .then((datos) => {
        if (!vivo) return;
        setPlantillas(leePlantillasRivales(datos));
        setFilasPlantillas(Array.isArray(datos) ? (datos.filter((f) => f && typeof f === "object") as Record<string, unknown>[]) : []);
      })
      .catch(() => undefined);

    return () => {
      vivo = false;
    };
  }, []);

  const partidoId = params.get("partido") ?? "";
  const equipoRival = params.get("equipo") ?? "";
  const fechaPedida = (() => {
    const crudo = params.get("fecha") || partidoId;
    return /^\d{4}-\d{2}-\d{2}/.test(crudo) ? crudo.slice(0, 10) : "";
  })();

  /*
  | Contra quién toca esta jornada.
  |
  | Sale de la hoja RIVALES, que trae la liga entera, y es exactamente la
  | misma regla con la que se ordenan las plantillas en `/rivals`: el próximo
  | partido de cada equipo. Así, al abrir el coding sin decir nada, delante
  | está el rival de la semana —que es al que se le van a hacer los cortes— y
  | no el primero del calendario, que en marzo era un equipo de agosto.
  |
  | `cargaOrdenRivales` no lanza nunca: sin calendario se sigue como antes.
  */
  const [ordenRivales, setOrdenRivales] = useState<OrdenRivales>(SIN_ORDEN);
  /* 25/12/2026: sin el calendario leído no se elige rival por defecto (abría
     un instante el último jugado y cargaba su sesión antes de pasar al próximo). */
  const [ordenLeido, setOrdenLeido] = useState(false);

  useEffect(() => {
    let vivo = true;

    void cargaOrdenRivales().then((orden) => {
      if (!vivo) return;
      setOrdenRivales(orden);
      setOrdenLeido(true);
    });

    return () => {
      vivo = false;
    };
  }, []);

  /*
  | Un partido nuestro que no está en el calendario.
  |
  | El vídeo que se codifica no siempre es un partido de liga: un amistoso, un
  | entrenamiento contra otro equipo o un partido que la hoja todavía no tiene
  | se abren igual desde el ordenador, y hasta ahora el desplegable sólo
  | ofrecía el calendario, así que **no había manera de decir contra quién se
  | jugaba**: la sesión se guardaba bajo el partido de liga que tocara salir el
  | primero. Con el prefijo `propio:` el partido es «RMCF Castilla · <rival>»,
  | tiene sesión propia y el rival se elige —o se añade— igual que en el otro
  | ámbito.
  */
  const claveRivalPropio = partidoId.startsWith(PREFIJO_PROPIO)
    ? partidoId.slice(PREFIJO_PROPIO.length)
    : "";

  const partido = useMemo(
    () =>
      claveRivalPropio
        ? null
        : (partidos.find((uno) => uno.id === partidoId) ??
          /* 25/12/2026: `?fecha=AAAA-MM-DD` (o un `partido` que es una fecha), para
             llegar desde la Réplica o la Sala sin saber el id de la hoja. */
          (fechaPedida ? partidos.find((uno) => String(uno.date ?? "").slice(0, 10) === fechaPedida) : undefined) ??
          partidos[0] ??
          null),
    [claveRivalPropio, fechaPedida, partidoId, partidos],
  );

  /*
  | `?minutos=12,34:30,67` (25/12/2026): los momentos que trae quien manda a
  | la charla (la Réplica). Salen como botones encima del vídeo que saltan a
  | ese minuto del vídeo abierto; no se crea ningún corte solo.
  */
  const minutosPedidos = useMemo(() => leeMinutos(params.get("minutos")), [params]);

  /* ------------------------------------------------------ rivales */

  /** Los rivales de amistoso que ha escrito el analista. */
  const rivalesDoc = useRemoteDoc<{ nombres: string[] }>({
    key: CLAVE_RIVALES_CODING,
    kind: TIPO_CODING,
    fallback: { nombres: [] },
  });

  const rivalesPropios = useMemo(() => {
    const lista = rivalesDoc.value?.nombres;

    return Array.isArray(lista) ? lista.filter((uno) => typeof uno === "string") : [];
  }, [rivalesDoc.value]);

  /*
  | A quién se puede analizar.
  |
  | Manda **el calendario**: los rivales de la temporada, en el orden de las
  | jornadas, que es como los busca el cuerpo técnico. Detrás van los equipos
  | que el scouting tiene cargados y que no juegan liga con nosotros, y al
  | final los que se añaden a mano para un amistoso. Se cruzan por el apodo
  | —«CD Numancia» y «C.D. Numancia» son el mismo equipo— y el propio Castilla
  | se cae de la lista.
  */
  const rivales: RivalCoding[] = useMemo(() => {
    const vistos = new Map<string, RivalCoding>();

    const añade = (nombre: string, origen: RivalCoding["origen"]) => {
      const limpio = (nombre ?? "").trim();

      if (!limpio || esNuestroEquipo(limpio)) return;

      const clave = apodoCoding(limpio);
      const parecido = apodoSinSiglas(limpio);

      /* «CD Teruel» (amistoso) y «Teruel» (calendario) son el mismo rival. */
      if (
        vistos.has(clave) ||
        [...vistos.values()].some((uno) => apodoSinSiglas(uno.nombre) === parecido)
      )
        return;

      vistos.set(clave, { clave, nombre: limpio, origen });
    };

    partidos.forEach((uno) => añade(uno.opponent, "liga"));
    plantillas.forEach((una) => añade(una.equipo, "scouting"));
    rivalesPropios.forEach((uno) => añade(uno, "propio"));

    /*
    | Y en el orden en que tocan, no en el del calendario corrido: el rival de
    | esta semana el primero. Es lo mismo que hace la fila de `/rivals`, para
    | que el desplegable de aquí y aquella fila digan lo mismo. Los que no
    | están en el calendario —scouting, amistosos— se quedan al final.
    */
    const porJornada = comparaPorCalendario(ordenRivales);

    return [...vistos.values()].sort((uno, otro) =>
      porJornada(uno.nombre, otro.nombre),
    );
  }, [ordenRivales, partidos, plantillas, rivalesPropios]);

  const rival = useMemo(() => {
    /* Lo que diga el enlace manda. */
    const pedido = rivales.find(
      (uno) =>
        uno.clave === apodoCoding(equipoRival) ||
        apodoSinSiglas(uno.nombre) === apodoSinSiglas(equipoRival),
    );

    if (pedido) return pedido;

    /*
    | 25/12/2026 (los tres jueces, Navidad): sin nada en el enlace, EL PRÓXIMO
    | RIVAL. Abría en el Huesca, ya jugado, a ocho días del Europa: lo que se
    | corta de un rival es para preparar el partido que viene (el vídeo de
    | nuestro último partido va en «Nuestro partido»). Si el vídeo abierto
    | nombra a otro equipo, `rivalEnConflicto` sigue preguntando.
    */
    const proximo = ordenRivales.actual
      ? rivales.find(
          (uno) =>
            uno.clave === apodoCoding(ordenRivales.actual) ||
            apodoSinSiglas(uno.nombre) === apodoSinSiglas(ordenRivales.actual),
        )
      : undefined;

    if (proximo) return proximo;

    if (!ordenLeido) return null;

    /* 29/10/2026: y si no dice nada, el del último partido jugado (el Algeciras):
       lo que se codifica en la semana es el vídeo del partido que acaba de
       pasar, no el del próximo rival (el Cartagena). Si el vídeo abierto nombra a
       otro equipo, `rivalEnConflicto` pide elegir. Sin partidos jugados, el de
       la jornada. */
    const ultimo =
      ultimoJugadoRival ||
      (partidos
        .filter((uno) => uno.gf !== null && uno.date)
        .sort((a, b) => b.date.localeCompare(a.date))[0]?.opponent ??
        "");

    const delUltimo = ultimo
      ? rivales.find(
          (uno) =>
            uno.clave === apodoCoding(ultimo) ||
            apodoSinSiglas(uno.nombre) === apodoSinSiglas(ultimo),
        )
      : undefined;

    if (delUltimo) return delUltimo;

    const deLaJornada = ordenRivales.actual
      ? rivales.find((uno) => uno.clave === apodoCoding(ordenRivales.actual))
      : undefined;

    return deLaJornada ?? rivales[0] ?? null;
  }, [equipoRival, ordenLeido, ordenRivales.actual, rivales, partidos, ultimoJugadoRival]);

  /** La plantilla del scouting de ese rival, si la hay. */
  const plantilla = useMemo(
    () =>
      rival
        ? (plantillas.find((una) => apodoCoding(una.equipo) === rival.clave) ?? null)
        : null,
    [plantillas, rival],
  );

  /* Un rival sin plantilla se puede codificar por dorsales. */
  const [porDorsales, setPorDorsales] = useState(false);

  const [añadiendoRival, setAñadiendoRival] = useState(false);
  const [rivalNuevo, setRivalNuevo] = useState("");

  /* Sacar los vídeos y subirlos a YouTube se pliega por defecto: arriba, vídeo, marcar y cortes. */
  const [verExportacion, setVerExportacion] = useState(false);

  /* Vaciar los cortes para empezar otra tanda sobre el mismo vídeo: se
     pregunta antes, porque se lleva el trabajo de toda una tanda. */
  const [vaciando, setVaciando] = useState(false);

  /** El rival del partido propio, ya resuelto contra la lista de rivales. */
  const rivalPropio = useMemo(
    () =>
      claveRivalPropio
        ? (rivales.find(
            (uno) =>
              uno.clave === claveRivalPropio ||
              apodoSinSiglas(uno.nombre) === apodoSinSiglas(claveRivalPropio),
          ) ?? {
            clave: claveRivalPropio,
            nombre: claveRivalPropio,
            origen: "propio" as const,
          })
        : null,
    [claveRivalPropio, rivales],
  );

  const refId =
    ambito === "partido"
      ? rivalPropio
        ? `${PREFIJO_PROPIO}${rivalPropio.clave}`
        : (partido?.id ?? "sin-partido")
      : (rival?.clave ?? "sin-rival");

  const titulo =
    ambito === "partido"
      ? rivalPropio
        ? `RMCF Castilla · ${rivalPropio.nombre}`
        : partido
          ? matchLabel(partido)
          : "Partido sin elegir"
      : (rival?.nombre ?? "Rival sin elegir");

  /** La lista de jugadores del panel de teclas. */
  const jugadores: JugadorCoding[] = useMemo(() => {
    if (ambito === "rival") {
      const lista = plantilla?.jugadores ?? [];

      if (lista.length > 0) return lista;

      return porDorsales ? DORSALES_SUELTOS : [];
    }

    return players.map((jugador) => ({
      id: jugador.id,
      nombre: jugador.apodo || jugador.nombre,
      dorsal: jugador.dorsal,
      foto: jugador.foto,
      posicion: jugador.posicion,
    }));
  }, [ambito, plantilla, players, porDorsales]);

  /* --------------------------------------------------- la sesión */

  const sesion = useSesionCoding({ ambito, refId, titulo, config });
  /* 16/11/2026 (ronda 18): robos, pérdidas y faltas de nuestro partido, sólo si están etiquetados. */
  const etiquetado = useEtiquetadoEnVideo();

  const { ponFuente, añadeVideos, ponCortesCompletos, quitaVideo } = sesion;

  /*
  | La sesión que hay delante AHORA, para lo que termina tras un `await`
  | (07/10/2026). Medir los vídeos tarda: si en medio se cambia de partido o
  | de rival, los cortes caían en la sesión nueva —y normalizados como la
  | vieja—. Quien espera apunta la sesión antes y la compara al volver.
  */
  const sesionDelante = useRef(`${ambito}|${refId}`);

  useEffect(() => {
    sesionDelante.current = `${ambito}|${refId}`;
  }, [ambito, refId]);

  /* Las teclas de quien todavía no tenga: se reparten con la lista delante,
     y sin pisar las que ya se llevan las categorías. */
  const teclas = useMemo(
    () =>
      reparteTeclas(
        jugadores,
        config.teclasJugador,
        config.categorias.map((una) => una.tecla),
      ),
    [config.categorias, config.teclasJugador, jugadores],
  );

  /* ------------------------------------------------- el reproductor */

  const videoRef = useRef<HTMLVideoElement>(null);

  /*
  | El vídeo elegido en esta pestaña.
  |
  | Manda sobre lo que diga la sesión guardada por dos motivos: un fichero
  | abierto del ordenador sólo existe aquí —un navegador no puede guardar el
  | permiso sobre un fichero del disco—, y el documento remoto llega **después**
  | de montar la pantalla, así que sin esto un elegir-vídeo rápido se perdía en
  | cuanto contestaba el servidor.
  */
  /*
  | Con qué se reproduce cada vídeo abierto, por nombre.
  |
  | Es un mapa y no un solo `src` porque una sesión puede tener varios vídeos
  | delante —las dos partes de un partido— y pasar de uno a otro no puede
  | costar volver a abrir el fichero. Los de la carpeta y los de un enlace se
  | podrían recalcular, pero el del disco NO: su `blob:` sólo existe mientras
  | dure la pestaña.
  */
  const [srcPorVideo, setSrcPorVideo] = useState<Record<string, string>>({});

  const [cambiandoVideo, setCambiandoVideo] = useState(false);

  const reproductor = useReproductor(videoRef, sesion.sesion.fps);

  const { elemento, estado, montaVideo, salta, tiempoAhoraMs } = reproductor;

  /* 25/12/2026: hueco bajo el vídeo para los mandos del Análisis visual (Laboratorio, admin). */
  const [hostAnalisisVisual, setHostAnalisisVisual] = useState<HTMLDivElement | null>(null);

  /*
  | De dónde reproduce el vídeo. Se **deriva** de la fuente guardada en la
  | sesión en vez de copiarse a un estado propio: así, al volver a abrir el
  | partido, el vídeo ya está puesto sin que nadie tenga que sincronizar nada.
  */
  const src = useMemo(() => {
    const fuente = sesion.sesion.fuente;

    if (!fuente) return "";

    const abierto = srcPorVideo[fuente.nombre];

    if (abierto) return abierto;

    if (fuente.tipo === "archivo") {
      return `/api/coding/video?ruta=${encodeURIComponent(fuente.ruta)}`;
    }

    if (fuente.tipo === "url") return fuente.url;

    /* Era un fichero del ordenador: hay que volver a elegirlo. */
    return "";
  }, [sesion.sesion.fuente, srcPorVideo]);

  /*
  | 27/12/2026 (los tres jueces: «un rectángulo negro con 00:00.000, sin decir
  | si carga o ha fallado»). Cómo va el vídeo de delante: «cargando» hasta que
  | da su duración, «error» si el <video> avisa de fallo o pasan 15 s sin
  | metadatos. Se deriva por fuente: otra fuente vuelve a empezar en «cargando».
  | El estado sólo cambia en eventos del <video> o en el temporizador.
  */
  const [cargaVideo, setCargaVideo] = useState<{ src: string; intento: number; estado: "cargando" | "listo" | "error" }>({ src: "", intento: 0, estado: "cargando" });
  const estadoCarga: "cargando" | "listo" | "error" | null = !src
    ? null
    : cargaVideo.src === src && cargaVideo.estado === "error"
      ? "error"
      : estado.duracionMs > 0 || (cargaVideo.src === src && cargaVideo.estado === "listo")
        ? "listo"
        : "cargando";
  /* 28/12/2026 (jueces de fútbol): con el vídeo roto no se reproduce ni se marca (cortes a 00:00.000 sobre un vídeo que no existe). */
  const videoRoto = estadoCarga === "error";
  /*
  | 28/12/2026 (jueces de fútbol y marketing): el nombre de la fuente, nunca
  | una «v» suelta. Con menos de tres letras, el jugador de sus cortes; si no,
  | el partido (rival y fecha) o el rival.
  */
  const respaldoVideo = (() => {
    if (ambito === "partido" && partido?.opponent) {
      const [a, m, d] = String(partido.date ?? "").slice(0, 10).split("-");
      return [`Partido con ${partido.opponent}`, d && m && a ? `${d}/${m}/${a}` : ""].filter(Boolean).join(" · ");
    }
    return rival?.nombre ? `Vídeo · ${rival.nombre}` : "";
  })();
  /* El nombre de cualquier vídeo de la sesión, con el mismo respaldo si no dice nada («v.mp4»). */
  const nombreDeVideo = (nombre: string) => {
    const crudo = nombreLimpio(nombre ?? "");
    return (crudo.match(/\p{L}/gu)?.length ?? 0) >= 3 ? crudo : respaldoVideo || crudo;
  };
  const nombreFuente = (() => {
    const fuente = sesion.sesion.fuente;
    if (!fuente) return "";
    const crudo = nombreLimpio(fuente.nombre ?? "");
    if ((crudo.match(/\p{L}/gu)?.length ?? 0) >= 3) return crudo;
    const delJugador = sesion.sesion.clips.find(
      (c) => c.video === fuente.nombre && c.jugadorId !== SUJETO_VIDEO_COMPLETO.id && c.sujeto !== "colectivo" && c.jugadorNombre,
    )?.jugadorNombre;
    if (delJugador) return `Vídeo de ${delJugador}`;
    return respaldoVideo;
  })();
  useEffect(() => {
    if (!src || estadoCarga !== "cargando") return;
    const t = window.setTimeout(
      () => setCargaVideo((c) => (c.src === src && c.estado === "listo" ? c : { src, intento: c.intento, estado: "error" })),
      15000,
    );
    return () => window.clearTimeout(t);
  }, [src, estadoCarga, cargaVideo.intento]);
  const reabreVideo = () => {
    setCargaVideo((c) => ({ src, intento: c.intento + 1, estado: "cargando" }));
    elemento?.load();
  };

  /*
  | El fichero abierto del ordenador, mientras dure la pestaña.
  |
  | No se puede guardar en la sesión —un navegador no conserva el permiso sobre
  | un fichero del disco—, pero sí hace falta tenerlo a mano: es lo que se
  | copia a la carpeta de partidos cuando llega el momento de cortar. Al
  | recargar se pierde y hay que volver a abrirlo, y la exportación lo dice.
  */
  const [ficherosLocales, setFicherosLocales] = useState<Record<string, File>>(
    {},
  );

  /** El fichero del disco del vídeo que se está mirando, si lo hay. */
  const ficheroLocal = sesion.sesion.fuente
    ? (ficherosLocales[sesion.sesion.fuente.nombre] ?? null)
    : null;

  /**
   * Abre uno o varios vídeos en la sesión.
   *
   * El primero se pone delante; los demás quedan a un toque en la fila de
   * vídeos. Lo que hace falta guardar aquí y no en el documento es con qué se
   * reproduce cada uno y el fichero del disco: ninguna de las dos cosas
   * sobrevive a una recarga.
   *
   * **Cada vídeo entra con su corte de inicio a fin ya hecho.** Un vídeo que
   * se abre aquí es casi siempre un vídeo que se quiere entero —una jugada ya
   * recortada, la charla de un rival—, y marcarle el I y el O a lo que empieza
   * en 0 y acaba al final no informaba de nada. Quien quiera menos, lo marca
   * encima: el corte completo es uno más de la lista y se borra como los otros.
   */
  /*
  | 25/12/2026 (los jueces): un clip de Hudl «RIVAL - JUGADOR - nn - X. Apellido
  | - acciones» que se abre en el rival que nombra entra ya con su jugador (si
  | casa con uno solo de la plantilla) y con las acciones de Wyscout como
  | etiquetas. Antes entraba como «Vídeo completo», que no es de nadie, y no
  | llegaba ni a su ficha ni a Clips del rival. En una referencia: abreVideos
  | no se rehace al cambiar de rival.
  */
  const sujetoDeVideo = useRef<(nombre: string) => { jugadorId: string; jugadorNombre: string; jugadorDorsal?: number; tags?: string[] } | null>(() => null);
  useEffect(() => {
    sujetoDeVideo.current = (nombre: string) => {
      if (ambito !== "rival" || !rival || jugadores.length === 0) return null;
      const leido = leeVideoDeJugador(nombre);
      if (!leido || !mismoClub(leido.rival, rival.nombre)) return null;
      const suyo = jugadorDePlantilla(leido, jugadores);
      if (!suyo) return null;
      return { jugadorId: suyo.id, jugadorNombre: suyo.nombre, jugadorDorsal: suyo.dorsal, tags: accionesDe(leido.accion) };
    };
  }, [ambito, jugadores, rival]);

  const abreVideos = useCallback(
    (
      elegidos: VideoElegido[],
      /*
      | `forzar` (por defecto): los elegidos A MANO entran con su corte aunque
      | ya lo hubieran tenido alguna vez. Sólo los caminos automáticos —la
      | adopción desde la carpeta, la copia al exportar— pasan `false`, para
      | no resucitar un corte borrado a propósito. Ver `ponCortesCompletos`.
      */
      opciones: { forzar?: boolean } = {},
    ) => {
      if (elegidos.length === 0) return;

      const forzar = opciones.forzar ?? true;

      setSrcPorVideo((actual) => {
        const siguiente = { ...actual };

        for (const uno of elegidos) siguiente[uno.fuente.nombre] = uno.src;

        return siguiente;
      });

      setFicherosLocales((actual) => {
        const siguiente = { ...actual };

        for (const uno of elegidos) {
          if (uno.fichero) siguiente[uno.fuente.nombre] = uno.fichero;
        }

        return siguiente;
      });

      setCambiandoVideo(false);

      añadeVideos(elegidos.map((uno) => uno.fuente));

      /*
      | La duración se mide vídeo a vídeo, no se le pregunta al reproductor.
      |
      | Al abrir las dos partes de un partido sólo una se pone delante, así que
      | el reproductor no sabe nada de la otra —y de la que sí, tarda en
      | saberlo—. Cada medida es la cabecera del fichero y nada más.
      */
      /*
      | Y todos los cortes entran juntos, en el orden en que se eligieron.
      |
      | Si el reproductor no sabe decir cuánto dura un vídeo —un .mov, un
      | códec que Chrome no pinta—, se lee la cabecera del fichero, que es
      | lo que ya hace el montaje. Antes ese vídeo se quedaba sin su corte y
      | sin que nadie lo dijera.
      */
      const sesionDeLosVideos = sesionDelante.current;

      void (async () => {
        const medidas = await Promise.all(
          elegidos.map(async (uno) => {
            let duracionMs = await duracionDeVideoMs(uno.src);

            if (!(duracionMs > 0) && uno.fichero) {
              const abierto = await abreMp4(uno.fichero).catch(() => null);

              duracionMs = abierto?.duracionUs
                ? Math.round(abierto.duracionUs / 1000)
                : 0;
            }

            return { fuente: uno.fuente, duracionMs };
          }),
        );

        /*
        | Se ha cambiado de sesión mientras se medían: los cortes NO van a la
        | que hay delante, que es de otro partido. La sesión de los vídeos ya
        | los tiene apuntados (`añadeVideos`, antes de esperar); su corte
        | completo se marca a mano o al volver a elegirlos.
        */
        if (sesionDelante.current !== sesionDeLosVideos) {
          toast.warning("Los cortes completos no han entrado", {
            description:
              "Has cambiado de sesión mientras se medían los vídeos. Vuelve a la anterior y elígelos otra vez, o márcales el inicio y el final con la I y la O.",
            duration: 15000,
          });

          return;
        }

        ponCortesCompletos(medidas, { forzar, sujetoDe: (nombre) => sujetoDeVideo.current(nombre) });

        const sinMedir = medidas.filter((uno) => !(uno.duracionMs > 0));

        if (sinMedir.length > 0) {
          toast.warning(
            sinMedir.length === 1
              ? "Un vídeo ha entrado sin su corte completo"
              : `${sinMedir.length} vídeos han entrado sin su corte completo`,
            {
              description:
                `${sinMedir
                  .slice(0, 3)
                  .map((uno) => uno.fuente.nombre)
                  .join(", ")}${sinMedir.length > 3 ? "…" : ""}: no se ha ` +
                "podido saber cuánto duran. Márcales el inicio y el final con " +
                "la I y la O.",
              duration: 15000,
            },
          );
        }
      })();
    },
    [añadeVideos, ponCortesCompletos],
  );

  /*
  | La I pendiente y la cola de «Reproducir todos» se declaran aquí arriba, y
  | no donde se usan, porque cambiar de vídeo las tiene que cancelar: el
  | compilador de React no deja usar un estado antes de declararlo.
  */
  const [inicioMs, setInicioMs] = useState<number | null>(null);
  const [cola, setCola] = useState<ClipCoding[] | null>(null);
  const [enCola, setEnCola] = useState(0);
  const [bucle, setBucle] = useState(false);

  /** Pone delante uno de los vídeos que ya están en la sesión. */
  const miraVideo = useCallback(
    (fuente: FuenteVideo) => {
      setCambiandoVideo(false);

      /*
      | Lo que estaba a medias era del vídeo de antes: una I marcada en la
      | primera parte y una O en la segunda daban un clip con el inicio de
      | una y el final de la otra, y la cola de «Reproducir todos» seguía
      | aplicando los minutos de un vídeo sobre el otro.
      */
      setInicioMs(null);
      setCola(null);

      ponFuente(fuente);
    },
    [ponFuente],
  );

  /*
  | Un vídeo abierto del ordenador que ya está en la carpeta, se adopta solo.
  |
  | Es el camino que hace todo el mundo: se codifica con el fichero abierto del
  | disco —lo único que se puede hacer sin mover gigas— y después se deja el
  | partido en la carpeta para poder cortar. Antes había que acordarse de
  | volver a elegirlo a mano, y como la pantalla se ve igual, lo que se
  | encontraba uno era el error al exportar, media hora después.
  |
  | Se empareja por nombre de fichero, que es lo único que el navegador deja
  | saber de un fichero del disco. Y se busca una sola vez por nombre: si no
  | está, el aviso de la pantalla lo dice y no se vuelve a preguntar.
  */
  const fuenteGuardada = sesion.sesion.fuente;

  const buscadaEnCarpeta = useRef<string | null>(null);

  useEffect(() => {
    if (!fuenteGuardada || fuenteGuardada.tipo !== "local") return;

    if (buscadaEnCarpeta.current === fuenteGuardada.nombre) return;

    buscadaEnCarpeta.current = fuenteGuardada.nombre;

    let vivo = true;

    fetch("/api/coding/videos", { cache: "no-store" })
      .then((respuesta) => respuesta.json())
      .then((datos) => {
        if (!vivo || !datos?.ok) return;

        const igual = (datos.videos ?? []).find(
          (video: { nombre: string }) => video.nombre === fuenteGuardada.nombre,
        );

        if (!igual) return;

        abreVideos(
          [
            {
              fuente: { tipo: "archivo", ruta: igual.ruta, nombre: igual.nombre },
              src: `/api/coding/video?ruta=${encodeURIComponent(igual.ruta)}`,
            },
          ],
          /* Es el mismo vídeo por otro camino: no se le vuelve a poner nada. */
          { forzar: false },
        );

        toast.success("El vídeo ya está en la carpeta de partidos", {
          description: "Se corta desde ahí: el coding y las pizarras se quedan como están.",
        });
      })
      .catch(() => undefined);

    return () => {
      vivo = false;
    };
  }, [abreVideos, fuenteGuardada]);

  /*
  | DESDE ANÁLISIS DE DATOS, CON EL PARTIDO PRECARGADO (26/11/2026).
  |
  | El analista: «cuando en Análisis de datos pincho en Coding debería
  | precargar el partido de la grabación táctica en mi ordenador; en otros
  | usuarios, que le abra la opción de seleccionar el partido y con todo
  | preparado para cortar». El botón llega con `?dia=AAAA-MM-DD` (y
  | `&tactica=<jornada>` si hay grabación):
  | 1. se elige el partido de ese día (si la dirección no trae otro);
  | 2. si el servidor ve la grabación táctica de esa jornada (sólo el
  |    ordenador principal: /api/coding/videos la ofrece con «tactica/»), se
  |    abre con su corte de inicio a fin, lista para marcar;
  | 3. si no, se queda el selector de vídeo a la vista («El vídeo»).
  | Una vez por visita: elegir después otro vídeo a mano no se pisa.
  */
  const diaParam = params.get("dia") ?? "";
  const jornadaTactica = Number(params.get("tactica")) || 0;

  useEffect(() => {
    if (ambito !== "partido" || !diaParam || partidoId || !partidos.length) return;

    const delDia = partidos.find((uno) => uno.date === diaParam);

    if (!delDia) return;

    const siguientes = new URLSearchParams(params.toString());

    siguientes.set("partido", delDia.id);
    router.replace(`/coding?${siguientes.toString()}`);
  }, [ambito, diaParam, params, partidoId, partidos, router]);

  const tacticaPedida = useRef(false);

  useEffect(() => {
    if (tacticaPedida.current || ambito !== "partido" || !diaParam || !partidoId || sesion.status === "loading") return;

    tacticaPedida.current = true;

    const alSelector = () =>
      window.setTimeout(() => document.getElementById("coding-el-video")?.scrollIntoView({ behavior: "smooth", block: "start" }), 300);

    if (!jornadaTactica) {
      if (!sesion.sesion.fuente) alSelector();
      return;
    }

    fetch("/api/coding/videos", { cache: "no-store" })
      .then((respuesta) => respuesta.json())
      .then((datos) => {
        const grabacion = (datos?.videos ?? []).find(
          (video: { tactica?: number }) => video.tactica === jornadaTactica,
        ) as { ruta: string; nombre: string } | undefined;

        if (!grabacion) {
          if (!sesion.sesion.fuente) alSelector();
          return;
        }

        if (sesion.sesion.videos?.some((uno) => uno.nombre === grabacion.nombre) && sesion.sesion.fuente?.nombre === grabacion.nombre) return;

        abreVideos([
          {
            fuente: { tipo: "archivo", ruta: grabacion.ruta, nombre: grabacion.nombre },
            src: `/api/coding/video?ruta=${encodeURIComponent(grabacion.ruta)}`,
          },
        ]);

        toast.success("Grabación táctica cargada", { description: `${grabacion.nombre} · lista para cortar` });
      })
      .catch(() => {
        if (!sesion.sesion.fuente) alSelector();
      });
    /* Sin cancelar al cambiar la sesión: se pide una vez y la respuesta se usa siempre. */
  }, [abreVideos, ambito, diaParam, jornadaTactica, partidoId, sesion.status, sesion.sesion.fuente, sesion.sesion.videos]);

  /* ------------------------------------------------ estado de coding */

  /*
  | Lo que se está codificando ahora: un jugador o un comportamiento colectivo.
  |
  | Es UN estado y no dos a propósito. Con un `jugadorActivo` y un
  | `colectivoActivo` sueltos se puede llegar a tener los dos encendidos, y
  | entonces el clip sale del que mire primero el código —no del que el
  | analista cree tener elegido—. Aquí elegir uno suelta al otro por
  | construcción: un clip tiene un sujeto.
  */
  const [sujetoActivo, setSujetoActivo] = useState<{
    tipo: "jugador" | "colectivo";
    id: string;
  } | null>(null);

  const [categoriaActiva, setCategoriaActiva] = useState("");
  const [seleccionado, setSeleccionado] = useState<string | null>(null);

  /* Plegada por defecto: con el teclado abierto, «Marcar», «Cortes» y «Sacar los vídeos» quedaban fuera de la vista. */
  const [ayuda, setAyuda] = useState(false);

  /* 29/10/2026: con más de 6 vídeos la tira se pliega (en el móvil ocupaba una pantalla). */
  const [verTodosVideos, setVerTodosVideos] = useState(false);
  /* Los paneles de apoyo van plegados: la primera pantalla es vídeo, marcar y cortes. */
  const [verColectivos, setVerColectivos] = useState(false);
  /* 02/11/2026: los pads de etiquetar se ven de entrada; son lo que se pulsa. */
  const [verCategorias, setVerCategorias] = useState(true);
  const [ajustes, setAjustes] = useState(false);
  const [editando, setEditando] = useState<ClipCoding | null>(null);
  const [avisoSesion, setAvisoSesion] = useState(true);

  /* Filtros de la lista y de la exportación. */
  const [filtroSujeto, setFiltroSujeto] = useState<string | null>(null);
  const [filtroCategoria, setFiltroCategoria] = useState<string | null>(null);
  /* Por descriptor o etiqueta, y los que se marcaron para revisar. */
  const [filtroTag, setFiltroTag] = useState<string | null>(null);
  const [soloRevisar, setSoloRevisar] = useState(false);
  /* Buscar por texto (2/11/2026): nombre, dorsal, nota, etiquetas o vídeo. */
  const [filtroTexto, setFiltroTexto] = useState("");

  const filtro: FiltroClips = useMemo(
    () => ({
      sujeto: filtroSujeto,
      categoria: filtroCategoria,
      tag: filtroTag,
      soloRevisar,
      texto: filtroTexto,
    }),
    [filtroCategoria, filtroSujeto, filtroTag, filtroTexto, soloRevisar],
  );

  const quitaFiltros = useCallback(() => {
    setFiltroSujeto(null);
    setFiltroCategoria(null);
    setFiltroTag(null);
    setSoloRevisar(false);
    setFiltroTexto("");
  }, []);

  /* La lista guardada que se está mirando, si hay una. Manda sobre los filtros. */
  const [listaActiva, setListaActiva] = useState<string | null>(null);
  const [nombrandoLista, setNombrandoLista] = useState<string | null>(null);

  const [modoCorte, setModoCorte] = useState<ModoCorteUI>("preciso");

  /*
  |--------------------------------------------------------------------------
  | AL CAMBIAR DE SESIÓN SE EMPIEZA DE CERO
  |--------------------------------------------------------------------------
  |
  | Cambiar de partido o de rival no desmonta esta pantalla —es un
  | `router.replace`—, así que todo lo de la sesión anterior seguía puesto:
  |
  | - Los vídeos abiertos del disco se guardaban **por nombre de fichero**. Dos
  |   partidos con un «1T.mp4» cada uno y el segundo reproducía —y exportaba—
  |   el del primero.
  | - Los `blob:` de esos ficheros no se soltaban nunca: una tarde abriendo seis
  |   partidos de cuatro gigas los dejaba los seis vivos en memoria.
  | - Y los filtros: con el filtro puesto en el 10 del Teruel, subir el montaje
  |   a YouTube escribía el enlace en la ficha de **ese** jugador aunque ya
  |   estuvieras en otro rival.
  */
  const sesionAbierta = `${ambito}:${refId}`;

  const sesionAnterior = useRef(sesionAbierta);

  useEffect(() => {
    if (sesionAnterior.current === sesionAbierta) return;

    sesionAnterior.current = sesionAbierta;

    setSrcPorVideo((actual) => {
      for (const url of Object.values(actual)) {
        if (url.startsWith("blob:")) URL.revokeObjectURL(url);
      }

      return {};
    });

    setFicherosLocales({});
    setFiltroSujeto(null);
    setFiltroCategoria(null);
    setSujetoActivo(null);
    setSeleccionado(null);
    setEditando(null);
    setInicioMs(null);

    /* La cola de «Reproducir todos» son clips de la sesión anterior: seguía
       saltando por sus tiempos encima del vídeo del rival nuevo. (Las
       pizarras se sueltan más abajo, donde ya están declaradas.) */
    setCola(null);
    setEnCola(0);
    setBucle(false);
  }, [sesionAbierta]);

  /*
  | `?jugador=<nombre, dorsal o id>` (25/12/2026, los tres jueces): se llega
  | desde Clips del rival con «Cortar en Coding». El jugador queda elegido
  | como sujeto —cada corte nace con su nombre— y la lista se filtra a lo
  | suyo. Va DESPUÉS del vaciado de arriba (mismo cambio de sesión, el orden
  | de los efectos manda) y una vez por sesión y jugador: si el analista elige
  | a otro, no se le vuelve a imponer.
  */
  const jugadorPedido = (params.get("jugador") ?? "").trim();
  const jugadorPedidoHecho = useRef("");
  const jugadorDelEnlace = useMemo(() => {
    if (!jugadorPedido || jugadores.length === 0) return null;
    const porId = jugadores.find((uno) => uno.id === jugadorPedido);
    if (porId) return porId;
    const dorsal = /^\d{1,2}$/.test(jugadorPedido) ? jugadorPedido : undefined;
    return jugadorDePlantilla(dorsal ? { dorsal } : { nombre: jugadorPedido }, jugadores);
  }, [jugadorPedido, jugadores]);

  useEffect(() => {
    if (!jugadorDelEnlace) return;
    const clave = `${sesionAbierta}|${jugadorDelEnlace.id}`;
    if (jugadorPedidoHecho.current === clave) return;
    jugadorPedidoHecho.current = clave;
    setSujetoActivo({ tipo: "jugador", id: jugadorDelEnlace.id });
    setFiltroSujeto(jugadorDelEnlace.id);
  }, [jugadorDelEnlace, sesionAbierta]);

  /* Lo que puede pesar cada fichero que salga. Vive en la pestaña, como el
     modo de corte: es una decisión del momento de exportar. */
  const [topeMegas, setTopeMegas] = useState<number>(TOPE_MEGAS_POR_DEFECTO);

  /* El rótulo de cada corte (quién, qué, minuto). De partida, puesto: un
     montaje para la sala sin decir de quién es cada jugada no se entiende. */
  const [rotulos, setRotulos] = useState(true);

  /* Fundido a negro entre jugadas del unificado: de partida, puesto. */
  const [fundido, setFundido] = useState(true);
  /* La entrada con desenfoque de la carátula, como el vídeo del canal (01/12/2026). */
  const [desenfoque, setDesenfoque] = useState(true);

  /* Con qué medida sale la imagen. `0` es la del partido, sin encoger. */
  const [medidaVideo, setMedidaVideo] = useState<number>(MEDIDA_POR_DEFECTO);

  /* ------------------------------------------------- la pizarra */

  /*
  | La telestración: `null` mientras sólo se mira, y el id de la pizarra que se
  | está pintando cuando se entra a dibujar. Mientras se pinta, el teclado del
  | coding se apaga entero (`hayModal`): la `f` es el foco, no un jugador.
  */
  const [pizarraEditando, setPizarraEditando] = useState<string | null>(null);

  /* Si se llega desde «Ver lo nuevo» de la pizarra (en el servidor, no). */
  const novedadPizarra = useSyncExternalStore(
    escuchaAncla,
    () => [ANCLA_CUADRICULA, ANCLA_RELLENO].find(anclaPedida) ?? null,
    () => null,
  );

  /*
  | Cambiar de pizarra en edición —o salir de ella— recoge la que se deja si
  | se ha quedado vacía (19/10/2026). Abrir «Pizarra» para mirar y salir sin
  | pintar dejaba una escena sin dibujos que, congelada de partida, paraba el
  | vídeo en ese minuto sin enseñar nada. La comprobación va dentro de la
  | sesión: una pizarra con dibujos no se borra por aquí nunca.
  */
  const { borraEscenaSiVacia } = sesion;

  const cambiaPizarraEditando = useCallback(
    (siguiente: string | null) => {
      if (pizarraEditando && pizarraEditando !== siguiente) {
        borraEscenaSiVacia(pizarraEditando);
      }

      setPizarraEditando(siguiente);
    },
    [borraEscenaSiVacia, pizarraEditando],
  );

  /*
  | La hoja para elegir jugador y categoría con el dedo.
  |
  | Los paneles de la derecha caen debajo del vídeo en un móvil, así que
  | elegir obligaba a bajar y volver a subir. Desde la barra de marcado se
  | abren aquí encima y se cierran solas al tocar.
  */
  const [eligiendoMarca, setEligiendoMarca] = useState(false);

  /* Escape cierra la hoja. El teclado del coding está apagado mientras está
     abierta (`hayModal`), así que tiene que escuchar ella. */
  useEffect(() => {
    if (!eligiendoMarca) return;

    const alPulsar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") setEligiendoMarca(false);
    };

    window.addEventListener("keydown", alPulsar);

    return () => window.removeEventListener("keydown", alPulsar);
  }, [eligiendoMarca]);

  /*
  | La lanzadera: acelerar y frenar el partido arrastrando sobre la imagen, o
  | con dos dedos en el mousepad, como en QuickTime.
  |
  | Se apaga con la pizarra en modo edición: ahí el dedo está dibujando una
  | flecha, no buscando una acción, y las dos cosas ocupan el mismo sitio.
  */
  /* La función de ajuste es estable; el estado no. El teclado depende sólo de
     la primera, para no rearmar el escuchador en cada paso del gesto. */
  const lanzadera = useLanzadera({
    video: elemento,
    activa: pizarraEditando === null,
    alSoltar: reproductor.restauraVelocidad,
  });

  const ajustaLanzadera = lanzadera.ajusta;

  /*
  | LA PIZARRA, A PANTALLA COMPLETA
  |
  | Lo que se pone en grande es **el marco del vídeo**, que es donde vive la
  | pizarra: así las herramientas de dibujo —que van pegadas al borde
  | izquierdo de la imagen— entran con ella. Si se pusiera en grande la página
  | entera, la barra de abajo taparía el campo; y si se pusiera sólo el
  | `<video>`, el navegador enseñaría su propio reproductor y lo pintado se
  | quedaría detrás, invisible.
  |
  | La pizarra se recoloca sola: mide el rectángulo de imagen con un
  | `ResizeObserver`, así que al pasar a pantalla completa los dibujos siguen
  | encima de lo que estaban.
  */
  const {
    marco: marcoDeLaPantalla,
    enPantallaCompleta,
    disponible: hayPantallaCompleta,
    alterna: alternaPantalla,
  } = usePantallaCompleta<HTMLDivElement>();

  /*
  | EL TAMAÑO DEL VISOR
  |
  | Lo elige cada uno según su pantalla y se recuerda en su navegador. Se
  | agranda o se encoge con − y +, con «Ajustar» —lo que quepa en la altura
  | de la ventana— o arrastrando la esquina de la imagen.
  */
  const visor = useVisor();
  const ponTamañoVisor = visor.ponTamaño;

  /*
  | El porcentaje que ocupa ahora el marco. Hace falta al salir de «ajustado»,
  | que no guarda un número: el − y el + siguen desde lo que se está viendo.
  */
  const tamañoVisible = useCallback((): number => {
    const marco = marcoDeLaPantalla.current;
    const columna = marco?.parentElement?.clientWidth ?? 0;

    if (!marco || columna === 0) return VISOR_MAXIMO;

    return (marco.offsetWidth / columna) * 100;
  }, [marcoDeLaPantalla]);

  const cambiaVisor = useCallback(
    (paso: number) => {
      const desde = visor.tamaño || tamañoVisible();

      /* Se redondea al escalón para que no queden números sueltos. */
      ponTamañoVisor(Math.round((desde + paso) / VISOR_PASO) * VISOR_PASO);
    },
    [ponTamañoVisor, tamañoVisible, visor.tamaño],
  );

  /*
  | EL TIRADOR DE LA ESQUINA
  |
  | Mientras se arrastra se toca el `max-width` del marco a mano y sólo se
  | guarda al soltar: guardar en cada movimiento repintaría la página entera
  | del coding con cada píxel. Como el marco va centrado, la esquina se aleja
  | el doble de lo que crece cada lado; de ahí el `* 2`, que deja la esquina
  | debajo del dedo.
  |
  | Es un `<button>` para que la lanzadera no lo tome por un arrastre sobre la
  | imagen: la lanzadera deja pasar siempre los botones.
  */
  const arrastreVisor = useRef<{
    puntero: number;
    marco: HTMLDivElement;
    x: number;
    ancho: number;
    columna: number;
  } | null>(null);

  const alBajarTirador = (evento: PunteroReact<HTMLButtonElement>) => {
    const marco = marcoDeLaPantalla.current;
    const columna = marco?.parentElement?.clientWidth ?? 0;

    if (!marco || columna === 0 || evento.button !== 0) return;

    evento.preventDefault();
    evento.currentTarget.setPointerCapture(evento.pointerId);

    arrastreVisor.current = {
      puntero: evento.pointerId,
      marco,
      x: evento.clientX,
      ancho: marco.offsetWidth,
      columna,
    };
  };

  const tamañoArrastrado = (evento: PunteroReact<HTMLButtonElement>) => {
    const arrastre = arrastreVisor.current;

    if (!arrastre || arrastre.puntero !== evento.pointerId) return null;

    const ancho = arrastre.ancho + (evento.clientX - arrastre.x) * 2;

    return {
      marco: arrastre.marco,
      tamaño: acota((ancho / arrastre.columna) * 100),
    };
  };

  const alMoverTirador = (evento: PunteroReact<HTMLButtonElement>) => {
    const arrastrado = tamañoArrastrado(evento);

    if (arrastrado) arrastrado.marco.style.maxWidth = `${arrastrado.tamaño}%`;
  };

  const alSoltarTirador = (evento: PunteroReact<HTMLButtonElement>) => {
    const arrastrado = tamañoArrastrado(evento);

    arrastreVisor.current = null;

    if (arrastrado) ponTamañoVisor(arrastrado.tamaño);
  };

  /* La pizarra que se está repartiendo entre cortes, si es que hay alguna. */
  const [pizarraRepartida, setPizarraRepartida] = useState<string | null>(null);
  const [pizarraVisible, setPizarraVisible] = useState(true);

  /* Al cambiar de sesión, una pizarra a medio pintar o a medio repartir es de
     un clip que ya no está: se suelta, como el resto en «AL CAMBIAR DE SESIÓN
     SE EMPIEZA DE CERO». Va aquí y no allí porque el linter no deja usar un
     `set` antes de declararlo. */
  const sesionDeLaPizarra = useRef(sesionAbierta);

  useEffect(() => {
    if (sesionDeLaPizarra.current === sesionAbierta) return;

    sesionDeLaPizarra.current = sesionAbierta;

    setPizarraEditando(null);
    setPizarraRepartida(null);
  }, [sesionAbierta]);

  /* Los vídeos abiertos en esta sesión: uno normalmente, dos o tres cuando
     el partido viene partido en ficheros. */
  const videosSesion = sesion.sesion.videos;

  /*
  | El rival que se ve es el de la jornada (nadie lo ha elegido) y ningún vídeo
  | abierto lo nombra: los cortes y el título saldrían a su nombre. Se avisa en
  | vez de darlo por bueno; el rival de la semana sigue siendo el de partida.
  */
  const rivalSinElegir = useMemo(() => {
    if (ambito !== "rival" || !rival || equipoRival || videosSesion.length === 0) return false;

    const nombre = apodoSinSiglas(rival.nombre);

    if (videosSesion.some((video) => apodoCoding(video.nombre).includes(nombre))) return false;

    /* 28/11/2026 (jueces de estilo): un rival se codifica con SUS partidos, y
       el fichero de un partido suyo lleva el nombre del otro equipo
       («rayo-majadahonda-todo-el-partido» es un partido del Murcia). Si algún
       vídeo de la sesión nombra a un jugador de su plantilla («6 D. Bosilj Gol
       de cabeza»), los cortes son de este rival y no hay nada que preguntar. */
    const apellidos = (plantilla?.jugadores ?? [])
      .map((uno) => apodoCoding(uno.nombre).split("-").filter((trozo) => trozo.length >= 4).at(-1) ?? "")
      .filter(Boolean);

    if (apellidos.length > 0 && videosSesion.some((video) => {
      const trozos = apodoCoding(video.nombre).split("-");

      return apellidos.some((apellido) => trozos.includes(apellido));
    })) return false;

    return true;
  }, [ambito, rival, equipoRival, videosSesion, plantilla]);

  /* 29/10/2026: el aviso sólo sale si un vídeo abierto lleva el nombre de OTRO
     equipo del calendario; si ninguno nombra a nadie, el desplegable ya viene
     con el rival de la jornada y no hay nada que avisar. */
  /* 08/11/2026: devuelve el equipo que nombra el vídeo, para ofrecerlo como
     segunda opción junto al rival por defecto. */
  const rivalEnConflicto = useMemo(() => {
    if (!rivalSinElegir || !rival) return null;

    return (
      rivales.find(
        (uno) =>
          uno.clave !== rival.clave &&
          videosSesion.some((video) => apodoCoding(video.nombre).includes(apodoSinSiglas(uno.nombre))),
      ) ?? null
    );
  }, [rivalSinElegir, rival, rivales, videosSesion]);

  /*
  | Las pizarras del vídeo que se está mirando.
  |
  | Por lo mismo que los clips: `tMs` es un instante DENTRO de un vídeo, así
  | que una pizarra de la primera parte no puede asomar en el mismo minuto de
  | la segunda. Las pintadas antes de que esto existiera no llevan vídeo: son
  | del primero de la lista.
  */
  const escenas = useMemo(() => {
    const todas = sesion.sesion.escenas;

    if (videosSesion.length <= 1 || !sesion.sesion.fuente) return todas;

    const nombre = sesion.sesion.fuente.nombre;

    const esElPrimero = videosSesion[0]?.nombre === nombre;

    return todas.filter((escena) =>
      escena.video ? escena.video === nombre : esElPrimero,
    );
  }, [sesion.sesion.escenas, sesion.sesion.fuente, videosSesion]);

  /*
  |--------------------------------------------------------------------------
  | LOS CLIPS DEL VÍDEO QUE SE ESTÁ MIRANDO
  |--------------------------------------------------------------------------
  |
  | La sesión guarda los cortes de TODOS sus vídeos, pero la pantalla es la de
  | uno: la línea de tiempo, la lista, el montaje y lo que se exporta son de la
  | primera parte o de la segunda, nunca de las dos mezcladas —los minutos de
  | cada vídeo empiezan otra vez en cero—.
  |
  | Con un solo vídeo, que es lo normal, esto no filtra nada y todo se comporta
  | igual que siempre.
  */
  const clips = useMemo(
    () =>
      clipsDeVideo(sesion.sesion.clips, videosSesion, sesion.sesion.fuente),
    [sesion.sesion.clips, sesion.sesion.fuente, videosSesion],
  );

  /*
  | 07/11/2026: UN SOLO RECUENTO. La cabecera, el rótulo junto al rival y la
  | línea de tiempo decían 0, 1 y 6 a la vez. Todos salen de aquí: cortes del
  | vídeo abierto y del partido, sin los «vídeo completo» (clips de jugador de
  | otro uso), que se cuentan aparte.
  */
  const recuento = useMemo(() => {
    const esCorte = (clip: { jugadorId?: string }) => clip.jugadorId !== SUJETO_VIDEO_COMPLETO.id;
    const delPartido = sesion.sesion.clips.filter(esCorte);

    return {
      enVideo: clips.filter(esCorte).length,
      enPartido: delPartido.length,
      deJugador: sesion.sesion.clips.length - delPartido.length,
      msPartido: totalCodificadoMs(delPartido),
    };
  }, [clips, sesion.sesion.clips]);
  /*
  | 28/12/2026 (ronda 3 de los tres jueces): un vídeo que no se abre y una
  | sesión sin un solo corte de verdad es como no tener vídeo: la franja del
  | aviso arriba y debajo el panel de sin vídeo («Qué cortar» y las fuentes).
  */
  const rotoSinCortes = videoRoto && recuento.enPartido === 0;

  const clipsPorFuente = useMemo(
    () => clipsPorVideo(sesion.sesion.clips, videosSesion),
    [sesion.sesion.clips, videosSesion],
  );

  /*
  | Las fichas de vídeo van en el orden de la lista de cortes (que es el de la
  | exportación): el vídeo del primer corte, el del siguiente... Los que aún no
  | tienen cortes, al final y como estaban.
  */
  const videosEnOrden = useMemo(() => {
    const primero = nombreDeFuente(videosSesion[0]);
    const posicion = new Map<string, number>();

    sesion.sesion.clips.forEach((clip, i) => {
      const nombre = clip.video ?? primero;

      if (!posicion.has(nombre)) posicion.set(nombre, i);
    });

    return videosSesion
      .map((video, i) => ({ video, i }))
      .sort(
        (a, b) =>
          (posicion.get(nombreDeFuente(a.video)) ?? Infinity) -
            (posicion.get(nombreDeFuente(b.video)) ?? Infinity) || a.i - b.i,
      )
      .map(({ video }) => video);
  }, [sesion.sesion.clips, videosSesion]);

  /*
  | 14/12/2026 (jueces, tercera vuelta): «Lo ya hecho» (sin vídeo abierto)
  | decía «42 vídeos» y enseñaba 6. Ahora, primero los que tienen cortes,
  | del último corte al primero, y el rótulo dice cuántos tienen cortes de
  | cuántos. Sólo esa lista: el orden de la exportación no se toca.
  */
  const videosHechos = useMemo(() => {
    const primero = nombreDeFuente(videosSesion[0]);
    const ultimo = new Map<string, string>();

    for (const clip of sesion.sesion.clips) {
      const nombre = clip.video ?? primero;
      if ((ultimo.get(nombre) ?? "") < (clip.creadoEn ?? "")) ultimo.set(nombre, clip.creadoEn ?? "");
    }

    const con = videosSesion.filter((v) => ultimo.has(nombreDeFuente(v))).sort((a, b) => (ultimo.get(nombreDeFuente(b)) ?? "").localeCompare(ultimo.get(nombreDeFuente(a)) ?? ""));
    const sin = videosSesion.filter((v) => !ultimo.has(nombreDeFuente(v)));

    return { lista: [...con, ...sin], conCortes: con.length };
  }, [sesion.sesion.clips, videosSesion]);

  const clipsFiltrados = useMemo(
    () => clips.filter((clip) => pasaFiltro(clip, filtro)),
    [clips, filtro],
  );

  /* Lo que la línea de tiempo enseña encendido: sin filtro, todo. */
  const resaltados = useMemo(
    () =>
      hayFiltro(filtro) ? new Set(clipsFiltrados.map((clip) => clip.id)) : null,
    [clipsFiltrados, filtro],
  );

  /*
  | Lo que se EXPORTA: los cortes de todos los vídeos de la sesión.
  |
  | La pantalla es de un vídeo, pero quien sube los veintidós vídeos de un
  | jugador quiere un montaje con los veintidós sin tener que ir abriéndolos
  | uno a uno: cada vídeo entra solo con su corte de inicio a fin, y en la
  | barra de exportación se aparta el que sobre. Los filtros de sujeto y de
  | categoría se aplican igual que en la lista.
  */
  const videosFuera = sesion.sesion.videosFuera;

  /*
  | Una lista guardada se exporta y se enseña en SU orden, cortes de varios
  | vídeos mezclados si hace falta: es un montaje, no un filtro. Sus cortes
  | se buscan por id, así que uno borrado simplemente no sale.
  */
  const listaGuardada = useMemo(
    () =>
      (sesion.sesion.listas ?? []).find((lista) => lista.id === listaActiva) ??
      null,
    [listaActiva, sesion.sesion.listas],
  );

  const clipsDeLaListaGuardada = useMemo(() => {
    if (!listaGuardada) return null;

    const porId = new Map(sesion.sesion.clips.map((clip) => [clip.id, clip]));

    return listaGuardada.clipIds
      .map((id) => porId.get(id))
      .filter((clip): clip is ClipCoding => Boolean(clip));
  }, [listaGuardada, sesion.sesion.clips]);

  const clipsExportables = useMemo(
    () =>
      clipsDeLaListaGuardada ??
      clipsParaExportar(sesion.sesion.clips, videosSesion, videosFuera).filter(
        (clip) => pasaFiltro(clip, filtro),
      ),
    [clipsDeLaListaGuardada, filtro, sesion.sesion.clips, videosFuera, videosSesion],
  );


  /*
  | La LISTA, con los cortes de todos los vídeos.
  |
  | Al subir tres vídeos a la vez entran sus tres cortes completos, pero la
  | lista sólo enseñaba el del que estaba delante y parecía que se había
  | quedado uno. Con más de un vídeo se ven todos, agrupados por vídeo y con
  | su nombre al lado; «Este vídeo» vuelve a la vista de siempre.
  */
  const [listaDeTodos, setListaDeTodos] = useState(true);

  /* La columna de cortes a pantalla completa (30/10/2026): abierta de salida. */
  const [panelCompleta, setPanelCompleta] = useState(true);

  const verTodosEnLista = listaDeTodos && videosSesion.length > 1;

  const clipsDeLaLista = useMemo(
    () =>
      clipsDeLaListaGuardada ??
      (verTodosEnLista
        ? clipsParaExportar(sesion.sesion.clips, videosSesion, []).filter(
            (clip) => pasaFiltro(clip, filtro),
          )
        : clipsFiltrados),
    [
      clipsDeLaListaGuardada,
      clipsFiltrados,
      filtro,
      sesion.sesion.clips,
      verTodosEnLista,
      videosSesion,
    ],
  );

  /*
  | Lo que «Reproducir todos» encadena: el reproductor es de un vídeo, así que
  | con una lista guardada son sus cortes del vídeo de delante, en su orden.
  */
  const colaParaReproducir = useMemo(
    () =>
      clipsDeLaListaGuardada
        ? clipsDeVideo(clipsDeLaListaGuardada, videosSesion, sesion.sesion.fuente)
        : clipsFiltrados,
    [clipsDeLaListaGuardada, clipsFiltrados, sesion.sesion.fuente, videosSesion],
  );

  /* De qué vídeo es cada clip de la lista, por su nombre. */
  /* La miniatura de un corte sale del vídeo de delante: sólo los suyos la tienen. */
  const miniaturaDe = useMemo(() => {
    const delVideo = new Set(clips.map((clip) => clip.id));

    return (clip: ClipCoding) => (delVideo.has(clip.id) ? src : "");
  }, [clips, src]);

  const videoDeClip = useCallback(
    (clip: ClipCoding) => clip.video ?? videosSesion[0]?.nombre ?? "",
    [videosSesion],
  );

  /*
  | El último corte MARCADO, para «Ver el último» (19/10/2026).
  |
  | Es el de número más alto —la lista va en orden de vídeo, no de
  | creación—, pero sin contar los «Vídeo completo»: antes se cogía el más
  | alto y, si era uno de ésos, el botón desaparecía aunque hubiera cortes
  | marcados; pasaba en cuanto se añadía otro vídeo a la sesión.
  */
  const ultimoMarcado = useMemo(
    () =>
      clips.reduce<ClipCoding | null>(
        (mayor, uno) =>
          uno.jugadorId !== SUJETO_VIDEO_COMPLETO.id &&
          (!mayor || uno.numero > mayor.numero)
            ? uno
            : mayor,
        null,
      ),
    [clips],
  );

  /*
  | A qué corte van los descriptores (⇧1…⇧9).
  |
  | Al elegido en la lista, y si no hay ninguno, al último que se ha marcado:
  | en directo se marca y se califica sin tocar el ratón. Marcar uno nuevo
  | suelta la elección, así que la tecla no se va a un corte de hace diez
  | minutos.
  */
  const objetivoDescriptor = useMemo(
    () =>
      (seleccionado
        ? sesion.sesion.clips.find((uno) => uno.id === seleccionado)
        : null) ?? ultimoMarcado,
    [seleccionado, sesion.sesion.clips, ultimoMarcado],
  );

  /*
  | Lo que cuenta la matriz: lo mismo que la lista, pero sin su propio filtro
  | de quién y qué —si no, al pulsar un cruce se quedaría sola esa celda—.
  */
  const clipsDeLaMatriz = useMemo(
    () =>
      (verTodosEnLista
        ? clipsParaExportar(sesion.sesion.clips, videosSesion, [])
        : clips
      ).filter((clip) =>
        pasaFiltro(clip, { ...filtro, sujeto: null, categoria: null }),
      ),
    [clips, filtro, sesion.sesion.clips, verTodosEnLista, videosSesion],
  );

  /* Las etiquetas que hay, para filtrar por ellas. */
  const tagsUsados = useMemo(() => tagsDeClips(clips), [clips]);

  const porRevisar = useMemo(
    () => clips.filter((clip) => clip.estado === "revisar").length,
    [clips],
  );

  /* ¿Sigue la lista en el orden en el que ocurrió el partido? */
  const ordenDePartido = useMemo(() => enOrdenDePartido(clips), [clips]);

  /* La pizarra del diálogo de reparto, ya resuelta contra la sesión. */
  const escenaRepartida =
    escenas.find((una) => una.id === pizarraRepartida) ?? null;

  /*
  | Las cuentas de cada panel, separadas por tipo de sujeto.
  |
  | No basta con contar por `jugadorId`: un jugador y un comportamiento pueden
  | acabar con el mismo identificador —los dos salen de nombres— y entonces las
  | dos tarjetas enseñarían el mismo número.
  */
  const cuentasJugador = useMemo(() => {
    const cuenta: Record<string, number> = {};

    for (const clip of clips) {
      if (clip.sujeto === "colectivo") continue;

      cuenta[clip.jugadorId] = (cuenta[clip.jugadorId] ?? 0) + 1;
    }

    return cuenta;
  }, [clips]);

  const cuentasColectivo = useMemo(() => {
    const cuenta: Record<string, number> = {};

    for (const clip of clips) {
      if (clip.sujeto !== "colectivo") continue;

      cuenta[clip.jugadorId] = (cuenta[clip.jugadorId] ?? 0) + 1;
    }

    return cuenta;
  }, [clips]);

  const cuentasCategoria = useMemo(() => {
    const cuenta: Record<string, number> = {};

    for (const clip of clips) {
      cuenta[clip.categoriaId] = (cuenta[clip.categoriaId] ?? 0) + 1;
    }

    return cuenta;
  }, [clips]);

  /* ------------------------------------------------------ acciones */

  const jugadorDe = useCallback(
    (id: string | null) => jugadores.find((uno) => uno.id === id) ?? null,
    [jugadores],
  );

  /**
   * El sujeto elegido, ya resuelto contra su lista.
   *
   * Se recalcula en vez de guardarse: las plantillas llegan del servidor
   * después de pintar y los comportamientos se pueden editar en la
   * configuración, así que un nombre copiado al elegir podría quedarse viejo.
   */
  const sujeto: SujetoCoding | null = useMemo(() => {
    if (!sujetoActivo) return null;

    if (sujetoActivo.tipo === "colectivo") {
      const uno = config.comportamientos.find(
        (otro) => otro.id === sujetoActivo.id,
      );

      return uno
        ? { tipo: "colectivo", id: uno.id, nombre: uno.nombre }
        : null;
    }

    const jugador = jugadores.find((uno) => uno.id === sujetoActivo.id);

    return jugador
      ? {
          tipo: "jugador",
          id: jugador.id,
          nombre: jugador.nombre,
          dorsal: jugador.dorsal,
        }
      : null;
  }, [config.comportamientos, jugadores, sujetoActivo]);

  /*
  | Sin sujeto no hay corte, pero el aviso solo no basta con el dedo: decía
  | qué falta y no llevaba a ninguna parte. Se abre la hoja de selección, que
  | es lo que hay que hacer a continuación.
  */
  const marcaInicio = useCallback(() => {
    if (videoRoto) {
      toast.error("El vídeo no se abre: vuelve a abrirlo o elige otro para marcar.");
      return;
    }

    if (!sujetoActivo) {
      toast.error(SIN_SUJETO);
      setEligiendoMarca(true);
      return;
    }

    setInicioMs(tiempoAhoraMs());
  }, [sujetoActivo, tiempoAhoraMs, videoRoto]);

  const marcaFinal = useCallback(() => {
    if (inicioMs === null) {
      toast.error("Marca antes el inicio con la tecla I.");
      return;
    }

    if (!sujeto) {
      toast.error(SIN_SUJETO);
      return;
    }

    const problema = sesion.añadeClip({
      sujeto: sujeto.tipo,
      jugadorId: sujeto.id,
      jugadorNombre: sujeto.nombre,
      jugadorDorsal: sujeto.dorsal,
      categoriaId: categoriaActiva,
      codingInicioMs: inicioMs,
      codingFinMs: tiempoAhoraMs(),
      preRollMs: sesion.sesion.preRollMs,
      postRollMs: sesion.sesion.postRollMs,
      duracionVideoMs: estado.duracionMs || undefined,
    });

    if (problema) {
      toast.error(problema);
      return;
    }

    setInicioMs(null);
    setSeleccionado(null);

    /*
    | Cerrado el corte, la mesa queda recogida: se sale del modo de dibujo y
    | el trazo se queda con su corte —ver `escenasEnPantalla`—, así que la
    | imagen vuelve a estar limpia para buscar la jugada siguiente sin tener
    | que apagar nada a mano.
    */
    cambiaPizarraEditando(null);
  }, [
    cambiaPizarraEditando,
    categoriaActiva,
    estado.duracionMs,
    inicioMs,
    sesion,
    sujeto,
    tiempoAhoraMs,
  ]);

  /*
  | La marca de un toque (Intro).
  |
  | Para el directo: se ve la recuperación y se pulsa una vez. Coge lo que
  | diga la configuración hacia atrás y hacia delante del instante —el
  | «lead/lag» de SportsCode—, y luego se le suman los márgenes de siempre.
  | Con una marca de inicio abierta no hace nada distinto: la cierra, que es
  | lo que se quería.
  */
  const marcaToque = useCallback(() => {
    if (videoRoto) {
      toast.error("El vídeo no se abre: vuelve a abrirlo o elige otro para marcar.");
      return;
    }

    if (inicioMs !== null) {
      marcaFinal();
      return;
    }

    if (!sujeto) {
      toast.error(SIN_SUJETO);
      setEligiendoMarca(true);
      return;
    }

    const ahora = tiempoAhoraMs();
    const duracion = estado.duracionMs || Number.POSITIVE_INFINITY;

    const problema = sesion.añadeClip({
      sujeto: sujeto.tipo,
      jugadorId: sujeto.id,
      jugadorNombre: sujeto.nombre,
      jugadorDorsal: sujeto.dorsal,
      categoriaId: categoriaActiva,
      codingInicioMs: Math.max(0, ahora - config.toqueAntesMs),
      codingFinMs: Math.max(1, Math.min(duracion, ahora + config.toqueDespuesMs)),
      preRollMs: sesion.sesion.preRollMs,
      postRollMs: sesion.sesion.postRollMs,
      duracionVideoMs: estado.duracionMs || undefined,
    });

    if (problema) {
      toast.error(problema);
      return;
    }

    setSeleccionado(null);
    cambiaPizarraEditando(null);
  }, [
    cambiaPizarraEditando,
    categoriaActiva,
    config.toqueAntesMs,
    config.toqueDespuesMs,
    estado.duracionMs,
    inicioMs,
    marcaFinal,
    sesion,
    sujeto,
    tiempoAhoraMs,
    videoRoto,
  ]);

  /*
  | Traer un timeline de SportsCode / Nacsport sobre el vídeo de delante.
  |
  | Los jugadores se reconocen por el nombre (con o sin dorsal); lo que no se
  | reconoce entra como sujeto de equipo con su nombre, para no perderlo. Un
  | solo paso de deshacer para todo lo importado.
  */
  const entradaXml = useRef<HTMLInputElement>(null);

  const importaXml = useCallback(
    async (fichero: File) => {
      try {
        const leido = leeXmlSportscode(await fichero.text(), {
          jugadores,
          comportamientos: config.comportamientos,
          categorias: config.categorias,
        });

        const metidos = sesion.añadeImportados(
          leido.clips,
          estado.duracionMs || undefined,
        );

        if (metidos === 0) {
          toast.error("El XML no trae ningún corte que se pueda usar.");
          return;
        }

        const detalles = [
          leido.descartadas > 0
            ? `${leido.descartadas} sin tiempos válidos se han quedado fuera`
            : "",
          leido.sujetosNuevos.length > 0
            ? `${leido.sujetosNuevos.length} ${leido.sujetosNuevos.length === 1 ? "código entra" : "códigos entran"} como equipo: ${leido.sujetosNuevos.slice(0, 4).join(", ")}${leido.sujetosNuevos.length > 4 ? "…" : ""}`
            : "",
          "Retroceso lo deshace todo de una vez",
        ].filter(Boolean);

        toast.success(`${metidos} ${metidos === 1 ? "corte importado" : "cortes importados"} de ${fichero.name}`, {
          description: detalles.join(" · "),
        });
      } catch (error) {
        toast.error(
          error instanceof Error ? error.message : "No se ha podido leer el XML.",
        );
      }
    },
    [config.categorias, config.comportamientos, estado.duracionMs, jugadores, sesion],
  );

  const reproduceClip = useCallback(
    (clip: ClipCoding) => {
      /* Reproducir uno a mano deja la cola de «Reproducir todos»: si no, en
         cuanto pasaba el final del clip de la cola saltaba al siguiente. */
      setCola(null);
      setSeleccionado(clip.id);
      salta(clip.inicioMs);
      reproductor.play();
    },
    [reproductor, salta],
  );

  /*
  | Un clip de otro vídeo: se pone ese vídeo delante y, en cuanto tiene
  | imagen, se salta al clip.
  |
  | La lista enseña los cortes de todos los vídeos, pero el reproductor es
  | uno: los minutos de un clip sólo valen dentro de SU vídeo. Se espera al
  | `loadeddata` del propio `<video>` —un evento, no un efecto— porque hasta
  | que el vídeo nuevo no está cargado, saltar sería saltar en el viejo.
  */
  /* La espera del vídeo anterior, para quitarla si se pide otro antes. */
  const esperaCarga = useRef<(() => void) | null>(null);

  const reproduceDeCualquierVideo = useCallback(
    (clip: ClipCoding) => {
      /* Dos clics seguidos en clips de vídeos distintos: gana el último. */
      esperaCarga.current?.();
      esperaCarga.current = null;
      const nombre = clip.video ?? videosSesion[0]?.nombre ?? "";

      const delante = sesion.sesion.fuente?.nombre ?? "";

      if (videosSesion.length <= 1 || !nombre || nombre === delante) {
        reproduceClip(clip);

        return;
      }

      const fuente = videosSesion.find((uno) => uno.nombre === nombre);

      if (!fuente) return;

      if (fuente.tipo === "local" && !srcPorVideo[nombre]) {
        toast.error("Hay que volver a abrir ese vídeo", {
          description:
            `${nombre} está en tu ordenador y, al recargar la página, el ` +
            "navegador pierde el permiso. Ábrelo otra vez en «El vídeo».",
        });

        return;
      }

      setSeleccionado(clip.id);

      const video = videoRef.current;

      if (video) {
        const suelta = () => {
          video.removeEventListener("loadeddata", alListo);

          clearTimeout(plazo);

          esperaCarga.current = null;
        };

        const alListo = () => {
          suelta();

          reproduceClip(clip);
        };

        /* Si el vídeo no llega a cargar, no se queda nadie escuchando. */
        const plazo = setTimeout(suelta, 15_000);

        video.addEventListener("loadeddata", alListo);

        esperaCarga.current = suelta;
      }

      miraVideo(fuente);
    },
    [miraVideo, reproduceClip, sesion.sesion.fuente, srcPorVideo, videosSesion],
  );

  /*
  | Editar un clip de otro vídeo: ese vídeo se pone delante.
  |
  | La ficha recorta el corte a la duración del vídeo del reproductor y su
  | botón «Aquí» coge el instante del reproductor: con el clip de otro vídeo,
  | guardar sólo una nota dejaba un corte de diez minutos en los tres que
  | durase el vídeo de delante.
  */
  const editaClip = useCallback(
    (clip: ClipCoding) => {
      const nombre = clip.video ?? videosSesion[0]?.nombre ?? "";

      const delante = sesion.sesion.fuente?.nombre ?? videosSesion[0]?.nombre ?? "";

      if (videosSesion.length > 1 && nombre && nombre !== delante) {
        const fuente = videosSesion.find((uno) => uno.nombre === nombre);

        if (fuente && (fuente.tipo !== "local" || srcPorVideo[nombre])) {
          miraVideo(fuente);
        }
      }

      setEditando(clip);
    },
    [miraVideo, sesion.sesion.fuente, srcPorVideo, videosSesion],
  );

  /*
  | `?clip=<id>`: se llega desde la ficha de un jugador para ver UN corte
  | (19/10/2026). Antes el enlace abría el partido en el minuto cero y había
  | que buscar el corte en la lista. Se hace una vez por enlace, y cuando el
  | vídeo ya sabe lo que dura —saltar antes sería saltar en el vacío—. Si el
  | vídeo era del ordenador y hay que volver a abrirlo, no pasa nada: el
  | corte sigue en la lista.
  */
  const clipPedido = params.get("clip");
  const clipPedidoHecho = useRef<string | null>(null);

  useEffect(() => {
    if (!clipPedido || clipPedidoHecho.current === clipPedido) return;

    if (!elemento || !src) return;

    const clip = sesion.sesion.clips.find((uno) => uno.id === clipPedido);

    if (!clip) return;

    /* Se apunta como hecho al saltar, no antes: si el efecto se rearma
       mientras espera (llega otra versión de la sesión), vuelve a esperar. */
    const ve = () => {
      if (clipPedidoHecho.current === clipPedido) return;

      clipPedidoHecho.current = clipPedido;
      reproduceDeCualquierVideo(clip);
    };

    if (elemento.readyState >= 1) {
      const espera = setTimeout(ve, 0);

      return () => clearTimeout(espera);
    }

    elemento.addEventListener("loadedmetadata", ve, { once: true });

    return () => elemento.removeEventListener("loadedmetadata", ve);
  }, [clipPedido, elemento, reproduceDeCualquierVideo, sesion.sesion.clips, src]);

  /* ------------------------------------------------------ playlist */

  /* `cola`, `enCola` y `bucle` se declaran arriba, junto a `miraVideo`. */

  const clipEnCola = cola?.[enCola] ?? null;

  /*
  | Una pizarra sale en su corte **y en los que se le hayan repartido**.
  |
  | Lo primero es de siempre: la pizarra cae dentro del corte por el tiempo.
  | Lo segundo es poder reutilizarla —el dibujo que explica cómo había que
  | estar perfilado vale para las tres veces que pasó—, y ahí no hay instante
  | que valga: se cuela al principio del corte, antes de la acción.
  */
  const caeDentro = useCallback(
    (escena: EscenaTel, clip: ClipCoding) =>
      escena.tMs >= clip.inicioMs && escena.tMs <= clip.finMs,
    [],
  );

  /*
  |--------------------------------------------------------------------------
  | LO QUE SE VE SOBRE EL VÍDEO
  |--------------------------------------------------------------------------
  |
  | Un dibujo que ya está dentro de un corte cerrado **se va con el corte**: se
  | queda guardado ahí —sale al reproducirlo y se quema al exportarlo— pero
  | deja de aparecer sobre el vídeo mientras se busca la jugada siguiente.
  |
  | Antes se quedaba puesto en su instante, así que al cerrar un corte y seguir
  | mirando el partido el trazo volvía a salir cada vez que se pasaba por ahí,
  | y para marcar lo siguiente había que apagar la pizarra a mano.
  |
  | Se vuelve a ver de tres maneras: reproduciendo ese corte, eligiéndolo en la
  | lista, o abriéndolo para editarlo. Un dibujo que no cae dentro de ningún
  | corte —una anotación suelta sobre el partido— sale siempre, como antes.
  */
  const clipALaVista = useMemo(() => {
    if (clipEnCola) return clipEnCola;

    return clips.find((clip) => clip.id === seleccionado) ?? null;
  }, [clipEnCola, clips, seleccionado]);

  const escenasEnPantalla = useMemo(
    () =>
      escenas.filter((escena) => {
        /* La que se está pintando ahora mismo no se esconde nunca. */
        if (pizarraEditando === escena.id) return true;

        /*
        | El corte «Vídeo completo» no cuenta: cubre el vídeo de principio a
        | fin, así que con él TODAS las pizarras caían «dentro de un corte» y
        | desaparecían de la pantalla —y, como el vigilante de las congeladas
        | mira esta misma lista, tampoco se paraba el vídeo en ninguna—.
        */
        const suCorte = clips.find(
          (clip) =>
            clip.jugadorId !== SUJETO_VIDEO_COMPLETO.id && caeDentro(escena, clip),
        );

        if (!suCorte) return true;

        return clipALaVista?.id === suCorte.id;
      }),
    [caeDentro, clipALaVista, clips, escenas, pizarraEditando],
  );

  /*
  | Salta al siguiente cuando el actual llega a su final.
  |
  | Se vigila con el bucle de animación y no con el tiempo que ya tiene React:
  | el estado se refresca cuando el navegador quiere, y el salto tiene que
  | ocurrir en el fotograma en el que el clip termina o se cuela un trozo del
  | partido entre dos acciones.
  */
  useEffect(() => {
    const video = videoRef.current;

    if (!cola || !video) return;

    let mano = 0;

    const vigila = () => {
      const clip = cola[enCola];

      if (clip && video.currentTime * 1000 >= clip.finMs) {
        const siguiente = enCola + 1;

        if (siguiente < cola.length) {
          setEnCola(siguiente);
          salta(cola[siguiente].inicioMs);
        } else if (bucle) {
          setEnCola(0);
          salta(cola[0].inicioMs);
        } else {
          setCola(null);
          video.pause();
        }

        return;
      }

      mano = requestAnimationFrame(vigila);
    };

    mano = requestAnimationFrame(vigila);

    return () => cancelAnimationFrame(mano);
  }, [bucle, cola, enCola, salta]);

  const lanzaCola = useCallback(
    (lista: ClipCoding[]) => {
      if (lista.length === 0) return;

      setCola(lista);
      setEnCola(0);
      setSeleccionado(lista[0].id);
      salta(lista[0].inicioMs);
      reproductor.play();
    },
    [reproductor, salta],
  );

  const mueveCola = useCallback(
    (delta: number) => {
      if (!cola) return;

      const destino = Math.min(
        cola.length - 1,
        Math.max(0, enCola + delta),
      );

      setEnCola(destino);
      setSeleccionado(cola[destino].id);
      salta(cola[destino].inicioMs);
      reproductor.play();
    },
    [cola, enCola, reproductor, salta],
  );

  /* -------------------------------------------------- la pizarra */

  const { guardaEscena } = sesion;

  /**
   * Abre la pizarra en el fotograma en el que está el vídeo.
   *
   * Si el instante ya cae dentro de una pizarra existente se edita **ésa**: dos
   * pizarras solapadas se tapan la una a la otra al reproducir, y quien vuelve
   * a pintar en el mismo sitio quiere corregir lo que hay, no empezar de cero.
   */
  const abrePizarra = useCallback(() => {
    reproductor.pausa();

    const ahora = tiempoAhoraMs();

    const existente = escenaEn(escenas, ahora);

    if (existente) {
      cambiaPizarraEditando(existente.id);
      return;
    }

    const nueva = escenaVacia(
      ahora,
      `esc-${Math.round(ahora)}-${Math.random().toString(36).slice(2, 6)}`,
      new Date().toISOString(),
    );

    guardaEscena(nueva);
    setPizarraVisible(true);
    cambiaPizarraEditando(nueva.id);
  }, [cambiaPizarraEditando, escenas, guardaEscena, reproductor, tiempoAhoraMs]);

  const abreEscena = useCallback(
    (id: string, paraPintar: boolean) => {
      const escena = escenas.find((una) => una.id === id);

      if (!escena) return;

      salta(escena.tMs);
      setPizarraVisible(true);

      if (paraPintar) {
        reproductor.pausa();
        cambiaPizarraEditando(id);
      }
    },
    [cambiaPizarraEditando, escenas, reproductor, salta],
  );

  /*
  | Borrar una pizarra entera, con vuelta atrás (19/10/2026).
  |
  | Las pizarras van fuera del deshacer de los cortes —el Retroceso es para la
  | última acción marcada—, así que la papelera de la lista o el «Borrar
  | pizarra» del editor se llevaban un dibujo de diez minutos de un toque y
  | sin remedio. Se guarda la copia y el aviso trae «Deshacer»: volver a
  | guardarla la mete otra vez en su sitio, con su vídeo y sus cortes.
  */
  const borraPizarra = useCallback(
    (id: string) => {
      const copia = sesion.sesion.escenas.find((una) => una.id === id);

      sesion.borraEscena(id);

      if (pizarraEditando === id) setPizarraEditando(null);

      /* Una vacía no tiene nada que recuperar. */
      if (!copia || copia.dibujos.length === 0) {
        toast.success("Pizarra borrada");
        return;
      }

      const restaurada: EscenaTel = {
        ...copia,
        /* Las de antes de haber varios vídeos eran del primero. */
        video: copia.video ?? videosSesion[0]?.nombre,
      };

      /* Si entretanto se ha cambiado de partido, no se cuela en el otro. */
      const deLaSesion = sesionDelante.current;

      toast.success("Pizarra borrada", {
        duration: 10000,
        action: {
          label: "Deshacer",
          onClick: () => {
            if (sesionDelante.current !== deLaSesion) {
              toast.error("Esa pizarra era de otra sesión", {
                description:
                  "Has cambiado de partido o de rival y ya no se puede recuperar desde aquí.",
              });
              return;
            }

            guardaEscena(restaurada);
            toast.success("Pizarra recuperada");
          },
        },
      });
    },
    [guardaEscena, pizarraEditando, sesion, videosSesion],
  );

  /**
   * Llevar una pizarra a otro instante del vídeo.
   *
   * Lo pintado va en proporciones del lienzo, así que aquí no se toca ni un
   * dibujo: cambia el fotograma de debajo. El vídeo se lleva al sitio nuevo
   * —y se para— para que se vea enseguida si la pizarra ha caído donde
   * tenía que caer.
   */
  const mueveEscena = useCallback(
    (id: string, tMs: number) => {
      const escena = escenas.find((una) => una.id === id);

      if (!escena) return;

      const techo = estado.duracionMs > 0 ? estado.duracionMs : tMs;

      const sitio = Math.max(0, Math.min(techo, Math.round(tMs)));

      if (sitio === escena.tMs) return;

      sesion.ajustaEscena(id, { tMs: sitio });

      reproductor.pausa();
      salta(sitio);
      setPizarraVisible(true);
    },
    [escenas, estado.duracionMs, reproductor, salta, sesion],
  );

  const renombraEscena = useCallback(
    (id: string, nombre: string) => {
      sesion.ajustaEscena(id, { nombre });
    },
    [sesion],
  );

  /*
  | Las pizarras congeladas paran el vídeo al llegar.
  |
  | Se vigila con el bucle de animación por lo mismo que la lista de clips: el
  | tiempo de React llega tarde y el vídeo se pasaría de largo. Y se recuerda
  | cuál se acaba de congelar, porque si no, darle al play dentro de la ventana
  | de la pizarra volvería a pararlo en el acto y el vídeo no arrancaría nunca.
  */
  const congelada = useRef<string | null>(null);

  useEffect(() => {
    if (pizarraEditando || !pizarraVisible) return;

    /* Una pizarra sin dibujos no tiene nada que enseñar: no para el vídeo
       (19/10/2026; las había de antes, abiertas y dejadas sin pintar). */
    const conDibujo = escenasEnPantalla.filter((una) => una.dibujos.length > 0);

    if (!elemento || conDibujo.length === 0) return;

    const video = elemento;

    let mano = 0;

    /* La cuenta atrás de una pizarra que se descongela sola. */
    let despertador: ReturnType<typeof setTimeout> | null = null;

    const vigila = () => {
      mano = requestAnimationFrame(vigila);

      if (video.paused) return;

      const escena = escenaEn(conDibujo, video.currentTime * 1000);

      if (!escena) {
        congelada.current = null;
        return;
      }

      if (escena.congelada && congelada.current !== escena.id) {
        congelada.current = escena.id;
        video.pause();

        /*
        | Con `pausaMs` la pizarra es una repetición de televisión: para, se ve
        | el dibujo el rato dicho y el partido sigue sin que nadie toque nada.
        | Si alguien le da al play antes, el despertador ya no tiene nada que
        | hacer —el vídeo está andando— y se deja morir.
        */
        if (escena.pausaMs > 0) {
          if (despertador) clearTimeout(despertador);

          despertador = setTimeout(() => {
            despertador = null;

            if (video.paused) void video.play().catch(() => undefined);
          }, escena.pausaMs);
        }
      }
    };

    mano = requestAnimationFrame(vigila);

    return () => {
      cancelAnimationFrame(mano);

      if (despertador) clearTimeout(despertador);
    };
  }, [elemento, escenasEnPantalla, pizarraEditando, pizarraVisible]);

  /* ------------------------------------------------- exportación */

  /*
  | El partido está abierto del ordenador: el montaje se hace en el navegador.
  |
  | Es el camino normal con la app desplegada —el servidor no ve ese fichero, y
  | subir varios gigas no existe—, y cambia lo que se puede elegir en la barra
  | de exportación: ver `lib/coding/navegador.ts`.
  */
  const montaEnNavegador =
    !!ficheroLocal || sesion.sesion.fuente?.tipo === "local";

  /*
  | El nombre del filtro se resuelve mirando primero las dos listas de sujetos
  | y sólo después las categorías. Con `jugadores` a secas, filtrar por un
  | comportamiento colectivo dejaba el vídeo llamándose «jugador».
  */
  const comportamientoDe = useCallback(
    (id: string | null) =>
      config.comportamientos.find((uno) => uno.id === id) ?? null,
    [config.comportamientos],
  );

  /*
  | Lo que se está mirando, dicho entero: «Mestre · Recuperación · Bien».
  |
  | Antes decía sólo el primer filtro, y con la matriz se cruzan dos: el
  | subtítulo decía «Mestre» mientras la lista enseñaba sólo sus
  | recuperaciones.
  */
  const etiquetaFiltro = listaGuardada
    ? `lista «${listaGuardada.nombre}»`
    : hayFiltro(filtro)
    ? [
        filtroSujeto
          ? (jugadorDe(filtroSujeto)?.nombre ??
            comportamientoDe(filtroSujeto)?.nombre ??
            sesion.sesion.clips.find((uno) => uno.jugadorId === filtroSujeto)
              ?.jugadorNombre ??
            "sujeto")
          : null,
        filtroCategoria !== null
          ? (config.categorias.find((una) => una.id === filtroCategoria)
              ?.nombre ?? "Sin categoría")
          : null,
        filtroTag,
        soloRevisar ? "por revisar" : null,
        filtroTexto.trim() ? `«${filtroTexto.trim()}»` : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : "todo el partido";

  /*
  | ------------------------------------------------------ YOUTUBE
  |
  | El vídeo montado se descarga siempre, y además puede subirse al canal.
  |
  | La subida va **después** de la descarga y nunca antes: el fichero ya está
  | en el ordenador del analista pase lo que pase con la red, y si YouTube
  | falla lo único que se pierde es el enlace. Los bytes van del navegador a
  | Google directamente, sin pasar por el servidor —el vídeo de un partido son
  | cientos de megas—; ver `lib/coding/youtube-cliente.ts`.
  */
  const youtube = useYoutube();

  const estadoYoutube = youtube.estado;

  const subeSiempre = estadoYoutube.conectado && estadoYoutube.subeSiempre;

  /*
  | La vuelta de Google: se cuenta cómo ha ido y se limpia la URL.
  |
  | El callback no puede devolver un JSON —dejaría al analista mirando texto en
  | crudo—, así que vuelve aquí con `?youtube=…` y se traduce a un aviso. El
  | `ref` evita el aviso doble: en desarrollo los efectos se montan dos veces, y
  | dos avisos iguales apilados parecen dos intentos.
  */
  const avisoYoutubeDado = useRef<string | null>(null);

  useEffect(() => {
    const resultado = params.get("youtube");

    if (!resultado || avisoYoutubeDado.current === resultado) return;

    avisoYoutubeDado.current = resultado;

    const aviso = AVISOS_YOUTUBE[resultado] ?? {
      tono: "mal" as const,
      texto: "No se ha podido conectar la cuenta",
    };

    if (aviso.tono === "ok") toast.success(aviso.texto, { description: aviso.detalle });
    else toast.error(aviso.texto, { description: aviso.detalle, duration: 15000 });

    const limpia = new URLSearchParams(params.toString());

    limpia.delete("youtube");

    router.replace(limpia.size > 0 ? `/coding?${limpia}` : "/coding");
  }, [params, router]);

  /*
  | Cómo se va a llamar el vídeo en el canal.
  |
  | La plantilla del panel se rellena con este partido y con lo que se estaba
  | mirando; si el ajuste dice que hay que preguntar, eso mismo sale en un
  | aviso antes de subir para poder retocarlo. `pideNombre` guarda la promesa
  | del aviso: la exportación se queda esperando ahí hasta que alguien pulsa.
  */
  const [pideNombre, setPideNombre] = useState<{
    titulo: string;
    descripcion: string;
    fichero: string;
    resuelve: (nombre: { titulo: string; descripcion: string } | null) => void;
  } | null>(null);

  /**
   * Escribe el enlace de YouTube en la ficha del jugador rival.
   *
   * El vídeo se ha montado filtrando por un jugador, así que ya sabemos de
   * quién es: `filtroSujeto` guarda su `ID_JUGADOR`, el mismo identificador
   * con el que la hoja de plantillas rivales guarda su fila. No hay que
   * adivinar nada por el título.
   *
   * **La fila se relee antes de escribir.** El coding sólo conserva cinco
   * campos del jugador —nombre, dorsal, foto, posición e id— y la hoja se
   * guarda entera: mandar lo que tenemos aquí borraría el resto de su ficha.
   *
   * No escribe nada si el corte no es de un jugador concreto del rival: un
   * montaje del equipo, uno de «vídeo completo» o uno con varios sujetos no
   * son de nadie en particular. Y si falla, se dice y ya está: el vídeo está
   * subido, que es lo que costaba.
   */
  /**
   * Por qué el enlace no ha ido a ninguna ficha.
   *
   * Los cuatro motivos por los que esto no escribe eran cuatro `return` mudos:
   * el vídeo se subía, no aparecía en la ficha y no había forma de saber si
   * estaba roto o es que no tocaba. Un aviso corto y se acabó la duda.
   */
  const aviso = useCallback((porque: string) => {
    toast("El enlace no va a ninguna ficha", {
      duration: 9000,
      description: porque,
    });
  }, []);

  const ponVideoEnFichaRival = useCallback(
    async (url: string, sujeto: string | null) => {
      /*
      | A quién se le escribe se decide ANTES de subir, no después.
      |
      | Esto miraba `filtroSujeto` en el momento de terminar la subida, y una
      | subida son minutos: si en ese rato alguien quitaba el filtro para ver
      | otra cosa —que es lo normal mientras se espera— el enlace no iba a
      | ninguna ficha, y si lo cambiaba a otro jugador iba a la ficha
      | equivocada. Ahora el sujeto viaja desde que empieza el montaje.
      */
      if (ambito !== "rival") {
        aviso("Este coding es de un partido nuestro, no de un rival: el enlace no va a ninguna ficha.");

        return;
      }

      if (!sujeto) {
        aviso("El vídeo no está filtrado por un jugador, así que no es de nadie en particular y no va a ninguna ficha.");

        return;
      }

      /* Los dorsales sueltos son para rivales sin plantilla cargada: no
         tienen fila en la hoja a la que escribir. */
      if (sujeto.startsWith("dorsal-")) {
        aviso("Este rival va por dorsales sueltos: no hay ficha en plantillas rivales donde poner el enlace.");

        return;
      }

      const jugador = jugadorDe(sujeto);

      if (!jugador) {
        aviso("El filtro del vídeo no es un jugador —será un comportamiento—, así que no hay ficha donde ponerlo.");

        return;
      }

      try {
        const relectura = await fetch(
          `/api/rivals?action=rivalesPlantillas&jugador=${encodeURIComponent(
            jugador.id,
          )}&fresco=1`,
          { cache: "no-store" },
        );

        if (!relectura.ok) throw new Error("No se ha podido leer su ficha");

        const fila = (await relectura.json()) as Record<string, unknown> | null;

        if (!fila || typeof fila !== "object" || Array.isArray(fila)) {
          throw new Error("Ese jugador no está en la hoja de plantillas");
        }

        const respuesta = await fetch("/api/rivals", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "guardarRivalJugador",
            player: { ...fila, VIDEO: url },
          }),
        });

        const guardado = (await respuesta.json().catch(() => null)) as {
          success?: boolean;
          error?: string;
        } | null;

        if (!guardado?.success) {
          throw new Error(guardado?.error || "La hoja no lo ha guardado");
        }

        toast.success(`Vídeo puesto en la ficha de ${jugador.nombre}`, {
          description: "Ya sale en su plantilla de rivales.",
        });
      } catch (error) {
        console.error("[coding] vídeo a la ficha del rival", error);

        toast.warning("El vídeo está subido, pero no en su ficha", {
          duration: 12000,
          description: `${
            error instanceof Error ? error.message : "No se ha podido guardar"
          }. El enlace está en el aviso de arriba.`,
        });
      }
    },
    [ambito, aviso, jugadorDe],
  );

  const alTerminarVideo = useCallback(
    async (blob: Blob, nombre: string) => {
      if (!subeSiempre) return;

      /*
      | De quién es este vídeo, apuntado AHORA.
      |
      | Lo que sigue —preguntar el título y subir— tarda minutos, y en ese rato
      | el filtro de la pantalla puede cambiar. Lo que cuenta es con qué filtro
      | se montó, que es lo que de verdad hay dentro del vídeo.
      */
      /*
      | Si no hay filtro puesto pero TODOS los clips del montaje son del mismo
      | jugador, el vídeo es suyo igual y el enlace va a su ficha.
      |
      | Pasa constantemente: se eligen a mano los cortes de uno y se exporta sin
      | tocar el filtro. Antes eso no escribía nada, y la diferencia con el caso
      | que sí escribe era invisible desde fuera.
      */
      const deLosClips = (() => {
        const suyos = new Set(
          clipsExportables
            .map((clip) => clip.jugadorId)
            .filter(
              (id): id is string =>
                Boolean(id) && id !== SUJETO_VIDEO_COMPLETO.id,
            ),
        );

        return suyos.size === 1 ? [...suyos][0] : null;
      })();

      const sujetoAlEmpezar = filtroSujeto ?? deLosClips;

      const datos = {
        partido: titulo,
        filtro: etiquetaFiltro,
        fichero: nombre,
        fecha: fechaDeHoy(),
      };

      const porDefecto = {
        titulo: rellenaPlantilla(estadoYoutube.tituloPlantilla, datos),
        descripcion: rellenaPlantilla(estadoYoutube.descripcionPlantilla, datos),
      };

      /*
      | Preguntar es esperar: hasta que no se resuelve esto no hay subida, y si
      | se cierra el aviso no la hay en absoluto. El vídeo ya está descargado,
      | así que arrepentirse aquí no pierde nada más que el enlace.
      */
      const elegido = estadoYoutube.preguntaAntes
        ? await new Promise<{ titulo: string; descripcion: string } | null>(
            (resuelve) => setPideNombre({ ...porDefecto, fichero: nombre, resuelve }),
          )
        : porDefecto;

      if (!elegido) return;

      const aviso = toast.loading("Subiendo a YouTube… 0 %");

      const control = new AbortController();

      try {
        /* Si YouTube no tiene cuota y se aplaza, el servidor pondrá el enlace en esta ficha al subirlo. */
        const jugadorFicha =
          ambito === "rival" && sujetoAlEmpezar && !sujetoAlEmpezar.startsWith("dorsal-")
            ? jugadorDe(sujetoAlEmpezar)
            : null;

        const resultado = await subeAYoutube({
          blob,
          titulo: elegido.titulo,
          descripcion: elegido.descripcion,
          senal: control.signal,
          ficha: jugadorFicha ? { jugadorId: jugadorFicha.id, nombre: jugadorFicha.nombre } : undefined,
          onProgreso: (fraccion) => {
            toast.loading(`Subiendo a YouTube… ${Math.round(fraccion * 100)} %`, {
              id: aviso,
              action: { label: "Cancelar", onClick: () => control.abort() },
            });
          },
        });

        if (resultado.aplazado) {
          toast.success("Guardado para subirlo a YouTube", {
            id: aviso,
            duration: 20000,
            description: resultado.aviso,
          });

          return;
        }

        toast.success(`Subido en ${NOMBRE_PRIVACIDAD[resultado.privacidad]}`, {
          id: aviso,
          duration: 20000,
          description:
            resultado.enLista && resultado.listaNombre
              ? `${resultado.url} · en «${resultado.listaNombre}»`
              : (resultado.aviso ?? resultado.url),
          action: {
            label: "Abrir",
            onClick: () => window.open(resultado.url, "_blank", "noopener"),
          },
        });

        /*
        | Y el enlace va solo a la ficha del jugador en plantillas rivales.
        |
        | El vídeo se monta filtrando por un jugador, se sube, y hasta ahora el
        | enlace se quedaba en este aviso: quien lo quisiera en la ficha tenía
        | que copiarlo a mano antes de que el aviso se fuera. Es el paso que
        | más se olvidaba, y el que hace que el vídeo aparezca donde se busca.
        |
        | Sólo cuando el corte es **de un jugador del rival que se analiza**:
        | un vídeo del equipo, uno de «vídeo completo» o uno de varios sujetos
        | no son de nadie en particular y no se escriben en ninguna ficha.
        */
        void ponVideoEnFichaRival(resultado.url, sujetoAlEmpezar);
      } catch (error) {
        if (error instanceof Error && error.message === SUBIDA_CANCELADA) {
          toast("Subida cancelada", {
            id: aviso,
            description: "El vídeo se ha descargado igual.",
          });

          return;
        }

        console.error("[coding] subida a YouTube", error);

        /*
        | El vídeo ya está descargado, así que esto es un aviso y no un
        | desastre: se dice qué ha pasado y se sigue trabajando.
        */
        toast.error("No se ha podido subir a YouTube", {
          id: aviso,
          duration: 15000,
          description: `${
            error instanceof Error ? error.message : "Fallo al subir."
          } El vídeo está descargado en tu ordenador.`,
        });
      }
    },
    [
      estadoYoutube.descripcionPlantilla,
      estadoYoutube.preguntaAntes,
      estadoYoutube.tituloPlantilla,
      etiquetaFiltro,
      /* Se leen al entrar, para apuntar de quién es el vídeo antes de subirlo. */
      filtroSujeto,
      clipsExportables,
      ponVideoEnFichaRival,
      ambito,
      jugadorDe,
      /* El compilador lo cuenta como dependencia aunque `useState` lo dé estable. */
      setPideNombre,
      subeSiempre,
      titulo,
    ],
  );

  const exportador = useExportador({
    fuente: sesion.sesion.fuente,
    categorias: config.categorias,
    descriptores: config.descriptores,
    carpeta: apodoCoding(titulo),
    modo: modoCorte,
    topeMegas,
    topeAncho: medidaVideo,
    ficheroLocal,
    /* Los cortes de otros vídeos se leen de los suyos. */
    videos: videosSesion,
    ficheros: ficherosLocales,
    fps: sesion.sesion.fps,
    titulo,
    rotulos,
    familiaRotulo: FAMILIA_PORTADA,
    fundidoMs: fundido ? 300 : 0,
    desenfoqueMs: desenfoque ? DESENFOQUE_MS : 0,
    /* El vídeo copiado a la carpeta entra en la sesión y se pone delante. */
    onAdopta: (fuente, src) => abreVideos([{ fuente, src }], { forzar: false }),
    alTerminarVideo,
  });

  const { exporta } = exportador;

  /*
  | -------------------------------------------- LAS PIZARRAS QUEMADAS
  |
  | Meter la telestración dentro del fichero que sale.
  |
  | Lo que se manda al servidor no son los dibujos sino **el fotograma ya
  | compuesto**: el navegador es el único que sabe pintarlos —y el único que
  | tiene los píxeles que necesitan el difuminado, la lupa y el jugador
  | recortado—, así que aquí se compone a la resolución del vídeo y allí sólo
  | hay que enseñarlo. El vídeo se para en ese instante, se ve el dibujo y
  | sigue limpio, que es lo mismo que hace la pantalla y lo que hace la
  | televisión.
  |
  | Cuánto dura la parada: lo que diga «Sigue a los N s» si la pizarra está
  | congelada, y si no, lo que dure la pizarra. Nunca menos de medio segundo.
  */
  const [quemaPizarras, setQuemaPizarras] = useState(true);




  /* De qué vídeo es cada pizarra. Las de antes de haber varios, del primero. */
  const videoDeEscena = useCallback(
    (escena: EscenaTel) => escena.video ?? videosSesion[0]?.nombre ?? "",
    [videosSesion],
  );

  /*
  | Las pizarras de un clip, sea del vídeo que sea: las que caen dentro de su
  | tramo EN SU MISMO VÍDEO —el minuto 1 de la primera parte no es el de la
  | segunda— y las que se le hayan repartido a mano.
  */
  const pizarrasDeClip = useCallback(
    (clip: ClipCoding) =>
      sesion.sesion.escenas.filter(
        (escena) =>
          (videoDeEscena(escena) === videoDeClip(clip) && caeDentro(escena, clip)) ||
          Boolean(escena.clipIds?.includes(clip.id)),
      ),
    [caeDentro, sesion.sesion.escenas, videoDeClip, videoDeEscena],
  );

  /* Cuántas pizarras se van a quemar con lo que hay elegido ahora. */
  const pizarrasEnLaExportacion = useMemo(
    () =>
      clipsExportables.reduce((suma, clip) => suma + pizarrasDeClip(clip).length, 0),
    [clipsExportables, pizarrasDeClip],
  );

  /* De dónde se lee cada vídeo cuando no es el del reproductor. */
  const origenDeVideo = useCallback(
    (nombre: string) => {
      if (srcPorVideo[nombre]) return srcPorVideo[nombre];

      const fuente = videosSesion.find((uno) => uno.nombre === nombre);

      if (fuente?.tipo === "archivo") {
        return `/api/coding/video?ruta=${encodeURIComponent(fuente.ruta)}`;
      }

      if (fuente?.tipo === "url") return fuente.url;

      return "";
    },
    [srcPorVideo, videosSesion],
  );

  /*
  | Las pizarras quemadas de una exportación, cada una en SU clip.
  |
  | Una pizarra se quema componiendo el fotograma de su vídeo en su instante.
  | Hasta ahora sólo se podía con el vídeo del reproductor, así que las de los
  | demás vídeos salían limpias. Ahora cada vídeo que tenga pizarras se abre
  | en un reproductor oculto —el de delante se usa tal cual— y cada pizarra va
  | a los clips de su vídeo: las del vídeo uno en el clip uno, las del dos en
  | el dos.
  */
  const componePizarras = useCallback(
    async (lista: ClipCoding[]) => {
      const porClip = new Map<string, ParadaDeClip[]>();

      if (!quemaPizarras) return porClip;

      /* Las que hacen falta, agrupadas por el vídeo del que salen. */
      const porVideo = new Map<string, Map<string, EscenaTel>>();

      for (const clip of lista) {
        for (const escena of pizarrasDeClip(clip)) {
          if (escena.dibujos.length === 0) continue;

          const nombre = videoDeEscena(escena);

          const grupo = porVideo.get(nombre) ?? new Map<string, EscenaTel>();

          grupo.set(escena.id, escena);
          porVideo.set(nombre, grupo);
        }
      }

      if (porVideo.size === 0) return porClip;

      await esperaFuentePortada();

      const pngs = new Map<string, string>();
      /* El fotograma limpio de las pizarras que se animan al montar (pausa con lupa, flechas animadas). */
      const limpios = new Map<string, ImageBitmap>();
      const sinAbrir: string[] = [];

      let perdidas = 0;

      const delante = videoRef.current;

      const nombreDelante =
        sesion.sesion.fuente?.nombre ?? videosSesion[0]?.nombre ?? "";

      for (const [nombre, escenasDelVideo] of porVideo) {
        const esElDeDelante = Boolean(delante) && nombre === nombreDelante;

        const video = esElDeDelante
          ? delante
          : await abreVideoOculto(origenDeVideo(nombre));

        if (!video) {
          sinAbrir.push(nombre);
          perdidas += escenasDelVideo.size;
          continue;
        }

        const estabaEn = video.currentTime;
        const estabaParado = video.paused;

        video.pause();

        try {
          for (const escena of escenasDelVideo.values()) {
            const llegado = await vePorElFotograma(video, escena.tMs / 1000);

            const png = llegado
              ? componeEscena(video, escena, FAMILIA_PORTADA, "jpeg")
              : null;

            if (png) pngs.set(escena.id, png);
            else perdidas += 1;

            if (png && escenaAnimada(escena)) {
              try {
                limpios.set(escena.id, await createImageBitmap(video));
              } catch {
                /* Sin fotograma limpio, la parada sale quieta: como antes. */
              }
            }
          }
        } finally {
          if (esElDeDelante) {
            video.currentTime = estabaEn;

            if (!estabaParado) void video.play().catch(() => undefined);
          } else {
            cierraVideoOculto(video);
          }
        }
      }

      if (perdidas > 0) {
        toast.warning(
          perdidas === 1
            ? "Una pizarra no se ha podido quemar"
            : `${perdidas} pizarras no se han podido quemar`,
          {
            description: sinAbrir.length
              ? `No se ha podido abrir ${sinAbrir.slice(0, 3).join(", ")}. Si es un vídeo del ordenador, vuelve a abrirlo en «El vídeo». El resto sale igual.`
              : "No ha llegado el fotograma de esas pizarras. El resto sale igual.",
            duration: 15000,
          },
        );
      }

      for (const clip of lista) {
        const paradas = pizarrasDeClip(clip)
          .filter((escena) => pngs.has(escena.id))
          .map((escena) => ({
            imagen: pngs.get(escena.id)!,
            /* La reutilizada no tiene instante aquí: va delante de la acción. */
            enMs:
              videoDeEscena(escena) === videoDeClip(clip) && caeDentro(escena, clip)
                ? Math.max(0, escena.tMs - clip.inicioMs)
                : 0,
            duracionMs: Math.max(
              500,
              escena.congelada && escena.pausaMs > 0
                ? escena.pausaMs
                : escena.duracionMs,
            ),
            ...(limpios.has(escena.id)
              ? { anima: animaParada(escena, limpios.get(escena.id)!) }
              : {}),
          }))
          .sort((una, otra) => una.enMs - otra.enMs);

        if (paradas.length > 0) porClip.set(clip.id, paradas);
      }

      return porClip;
    },
    [
      caeDentro,
      origenDeVideo,
      pizarrasDeClip,
      quemaPizarras,
      sesion.sesion.fuente,
      videoDeClip,
      videoDeEscena,
      videosSesion,
    ],
  );

  /*
  | ------------------------------------------------------ LA CARÁTULA
  |
  | La diapositiva que abre el vídeo unificado: la misma que ya exporta la
  | ficha del jugador rival (`lib/rivals/portada.ts`).
  |
  | Antes se ponía sola y sólo si había un filtro de sujeto, así que era
  | invisible: quien exportaba «todo el partido» no tenía forma de pedirla, y
  | quien filtraba no tenía forma de quitarla. Ahora se elige —de quién es, o
  | ninguna— y se puede ver antes de montar el vídeo, que para eso es lo
  | primero que se ve en la sala.
  |
  | Los candidatos salen de los clips que se van a exportar y no de la
  | plantilla: si se codificó por dorsales, el nombre del clip es lo único que
  | hay, y también sirve para la carátula.
  */
  const sujetosDeClips = useMemo(() => {
    const vistos = new Map<string, { id: string; nombre: string }>();

    for (const clip of clipsExportables) {
      /* El corte de inicio a fin no es de nadie: no pide carátula propia. */
      if (clip.jugadorId === SUJETO_VIDEO_COMPLETO.id) continue;

      if (!vistos.has(clip.jugadorId)) {
        vistos.set(clip.jugadorId, {
          id: clip.jugadorId,
          nombre: clip.jugadorNombre,
        });
      }
    }

    return [...vistos.values()];
  }, [clipsExportables]);

  /*
  | La carátula por el dorsal de los nombres de los vídeos.
  |
  | Cuando los cortes no dicen de quién son —los veintidós vídeos de un
  | jugador entran como «Vídeo completo»— la carátula salía «VÍDEO
  | COMPLETO», sin cara. Los vídeos de la mesa de edición llevan el dorsal en
  | el nombre («01-15_OF_Pase_dentro.mp4»): si todos dicen el mismo y en la
  | plantilla hay uno solo con ese dorsal, la carátula es la suya. Si no,
  | no se adivina nada.
  */
  const caratulaPorDorsal = useMemo(() => {
    if (sujetosDeClips.length > 0) return null;

    const primero = videosSesion[0]?.nombre ?? "";

    const nombres = [
      ...new Set(clipsExportables.map((clip) => clip.video ?? primero)),
    ].filter(Boolean);

    const dorsal = dorsalDeVideos(nombres);

    if (dorsal === null) return null;

    const suyos = jugadores.filter(
      (uno) => uno.dorsal === dorsal && !uno.id.startsWith("dorsal-"),
    );

    return suyos.length === 1 ? { id: suyos[0].id, dorsal } : null;
  }, [clipsExportables, jugadores, sujetosDeClips.length, videosSesion]);

  /* Lo que se pone sin tocar nada: el del filtro, el único que haya, o el del dorsal. */
  const caratulaPorDefecto =
    filtroSujeto ??
    (sujetosDeClips.length === 1
      ? sujetosDeClips[0].id
      : (caratulaPorDorsal?.id ?? ""));

  /* Lo elegido se guarda con la sesión: no hay que volver a elegirlo en cada montaje. */
  const caratulaPedida = sesion.sesion.caratula ?? null;

  const setCaratulaPedida = sesion.ponCaratula;

  /* La plantilla entera, para poner la cara de quien sea. */
  const plantillaCaratula = useMemo(
    () =>
      jugadores
        .filter(
          (uno) =>
            !uno.id.startsWith("dorsal-") &&
            !sujetosDeClips.some((otro) => otro.id === uno.id),
        )
        .map((uno) => ({
          id: uno.id,
          nombre: uno.dorsal !== undefined ? `${uno.dorsal} · ${uno.nombre}` : uno.nombre,
        })),
    [jugadores, sujetosDeClips],
  );

  /*
  | «Una por jugador» sólo tiene sentido con más de uno dentro.
  |
  | Es el caso del vídeo de una charla: los cortes van seguidos y cada bloque
  | de jugador abre con su diapositiva, igual que el vídeo entero abre con la
  | del primero. Con un solo sujeto sería la carátula de siempre con otro
  | nombre, así que ni se ofrece.
  */
  const cabePorJugador = sujetosDeClips.length > 1;

  /* Lo pedido manda, pero sólo mientras siga estando entre lo exportable: así
     cambiar de filtro no deja la carátula de un jugador que ya no sale. */
  const caratulaSujeto =
    caratulaPedida !== null &&
    (caratulaPedida === "" ||
      (caratulaPedida === CARATULA_POR_JUGADOR && cabePorJugador) ||
      sujetosDeClips.some((uno) => uno.id === caratulaPedida) ||
      plantillaCaratula.some((uno) => uno.id === caratulaPedida))
      ? caratulaPedida
      : caratulaPorDefecto;

  const caratulaDe = useCallback(async (
    sujetoId: string,
    /** El vídeo de corrección de un jugador nuestro: firma propia y objetivo. */
    individual?: { objetivo: string },
  ) => {
    if (!sujetoId) return null;

    /*
    | Si el corte se marcó con otro id —una sesión importada, un dorsal— se
    | busca por el nombre en la plantilla: sin eso la carátula salía con la
    | silueta aunque el jugador tiene su foto.
    */
    const sinTildes = (texto: string) =>
      texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

    const nombreDelCorte = sujetosDeClips.find((uno) => uno.id === sujetoId)?.nombre ?? "";

    const porNombre = () => {
      const buscado = sinTildes(nombreDelCorte);

      if (!buscado) return null;

      const iguales = jugadores.filter((uno) => sinTildes(uno.nombre) === buscado);

      if (iguales.length === 1) return iguales[0];

      const parecidos = jugadores.filter((uno) =>
        sinTildes(uno.nombre).split(" ").includes(buscado),
      );

      return parecidos.length === 1 ? parecidos[0] : null;
    };

    const jugador = jugadorDe(sujetoId) ?? porNombre();
    const comportamiento = jugador ? null : comportamientoDe(sujetoId);

    /*
    | El vídeo de un comportamiento colectivo también se abre con la carátula
    | del club: es la misma diapositiva, con el nombre de la fase donde iría el
    | del jugador y sin cara ni dorsal, que es lo que hay que enseñar antes de
    | una sucesión de repliegues.
    */
    const nombre =
      jugador?.nombre ??
      comportamiento?.nombre ??
      sujetosDeClips.find((uno) => uno.id === sujetoId)?.nombre ??
      "";

    if (!nombre) return null;

    return caratulaDeJugador({
      equipo: ambito === "rival" ? titulo : "RMCF Castilla",
      escudo: ambito === "rival" ? escudoDe(rival?.nombre ?? "") : "/logo.png",
      temporada: TEMPORADA,
      nombre,
      posicion: jugador?.posicion ?? (comportamiento ? "COLECTIVO" : ""),
      dorsal: jugador?.dorsal !== undefined ? String(jugador.dorsal) : "",
      foto: jugador?.foto,
      contexto: titulo,
      /*
      | La firma dice para qué es el vídeo. Era siempre «SCOUTING RIVAL»,
      | también en el vídeo de corrección de un jugador nuestro.
      */
      firma:
        ambito === "rival"
          ? undefined
          : `RMCF CASTILLA · ${individual ? "FEEDBACK INDIVIDUAL" : "VÍDEO DE TRABAJO"} · ${titulo.replace(/^RMCF Castilla · /i, "")}`,
      objetivo: individual?.objetivo,
    });
  }, [
    ambito,
    comportamientoDe,
    escudoDe,
    jugadorDe,
    jugadores,
    rival,
    sujetosDeClips,
    titulo,
  ]);

  /**
   * Las carátulas de una exportación: la de delante y las de dentro.
   *
   * Con un sujeto elegido es la de siempre: una diapositiva y al primer corte.
   * Con «una por jugador» hay una por cada bloque —los cortes salen agrupados
   * por quién es—: la del primero abre el vídeo y las demás se cuelan **como
   * una pizarra más** al principio de su primer corte. No hace falta que los
   * motores sepan nada nuevo: una parada en el milisegundo cero de un corte ya
   * es exactamente eso, y funciona igual en los dos del navegador y en ffmpeg.
   */
  const construyeCaratulas = useCallback(
    async (lista: ClipCoding[]) => {
      if (!caratulaSujeto) return { portada: null as string | null, dentro: [] };

      if (caratulaSujeto !== CARATULA_POR_JUGADOR) {
        return { portada: await caratulaDe(caratulaSujeto), dentro: [] };
      }

      /* Cada sujeto, con el primer corte suyo que sale en el vídeo. */
      const primeros = new Map<string, ClipCoding>();

      for (const clip of lista) {
        if (!primeros.has(clip.jugadorId)) primeros.set(clip.jugadorId, clip);
      }

      const dentro: { clipId: string; imagen: string }[] = [];

      let portada: string | null = null;
      let faltan = 0;

      for (const [sujetoId, clip] of primeros) {
        const imagen = await caratulaDe(sujetoId);

        if (!imagen) {
          faltan += 1;
          continue;
        }

        if (portada === null && clip === lista[0]) portada = imagen;
        else dentro.push({ clipId: clip.id, imagen });
      }

      return { portada, dentro, faltan };
    },
    [caratulaDe, caratulaSujeto],
  );

  /* La vista previa: se pinta al pedirla y se queda hasta que se cierra. */
  const [caratulaVista, setCaratulaVista] = useState<string | null>(null);

  /*
  | Lo que se le pide al jugador en su vídeo individual. Se escribe al
  | montarlo y va a la carátula; vacío, la carátula no lo nombra.
  */
  const [objetivoIndividual, setObjetivoIndividual] = useState("");

  /* El objetivo es de un jugador: al cambiar de jugador no se arrastra a la carátula del siguiente. */
  const [objetivoDe, setObjetivoDe] = useState(filtroSujeto);

  if (objetivoDe !== filtroSujeto) {
    setObjetivoDe(filtroSujeto);
    setObjetivoIndividual("");
  }

  const verCaratula = useCallback(async () => {
    /* Con «una por jugador» se enseña la del primero: son todas la misma
       plantilla, y lo que se comprueba es que la plantilla sale bien. */
    const cual =
      caratulaSujeto === CARATULA_POR_JUGADOR
        ? (sujetosDeClips[0]?.id ?? "")
        : caratulaSujeto;

    const png = await caratulaDe(cual);

    if (!png) {
      toast.error("No se ha podido pintar la carátula.");
      return;
    }

    setCaratulaVista(png);
  }, [caratulaDe, caratulaSujeto, sujetosDeClips]);

  const exportaUnificado = useCallback(async (individual = false) => {
    /*
    | El vídeo individual es el mismo montaje en otro orden: abre y cierra con
    | lo bien hecho y deja en medio lo que corregir (`ordenIndividual`).
    */
    const lista = individual
      ? ordenIndividual(clipsExportables, config.descriptores)
      : clipsExportables;

    /*
    | El aviso es para la carátula, que es lo único que se dibuja aquí y tarda
    | —hay que traerse la foto y el escudo—. Estaba al revés: salía cuando NO
    | había carátula, y entonces nacía y se cerraba en el mismo tick, que es la
    | única forma de que se quede colgado en pantalla. Y colgado tapaba el
    | error de verdad, el que llega justo después desde `exporta`.
    */
    /*
    | El individual lleva SIEMPRE la carátula del jugador, con la firma de
    | corrección y su objetivo de la semana: es la que dice para qué es.
    */
    const elJugador = individual
      ? lista.find(
          (clip) =>
            clip.sujeto !== "colectivo" && clip.jugadorId !== SUJETO_VIDEO_COMPLETO.id,
        )?.jugadorId
      : undefined;

    const aviso =
      caratulaSujeto || elJugador
        ? toast.loading("Montando la carátula del vídeo…")
        : null;

    const { portada, dentro, faltan } = elJugador
      ? {
          portada: await caratulaDe(elJugador, { objetivo: objetivoIndividual }),
          dentro: [] as { clipId: string; imagen: string }[],
          faltan: 0,
        }
      : await construyeCaratulas(lista);

    if (aviso) toast.dismiss(aviso);

    /*
    | Este aviso se queda en pantalla hasta que lo cierren, a propósito.
    |
    | Antes duraba lo que dura un aviso normal y el montaje dura minutos: para
    | cuando el vídeo estaba hecho, nadie se había enterado de que salía sin
    | carátula, y lo que se veía era «pedí carátula y no la pone». Medido: los
    | dos motores la meten siempre que les llega; cuando no sale es porque no
    | se pudo pintar y este aviso fue lo único que lo dijo.
    */
    if (caratulaSujeto && !portada && dentro.length === 0) {
      toast.warning("El vídeo va a salir SIN carátula", {
        duration: Infinity,
        closeButton: true,
        description:
          "No se ha podido pintar (la foto o el escudo no han cargado). El " +
          "montaje sigue: si la quieres, cancélalo, dale a «Ver» para " +
          "comprobarla y vuelve a exportar.",
      });
    } else if (faltan) {
      toast.warning(
        `${faltan} ${faltan === 1 ? "jugador se queda" : "jugadores se quedan"} sin carátula`,
        {
          duration: Infinity,
          closeButton: true,
          description:
            "El resto sí la lleva. Suele ser una foto que no ha cargado; el " +
            "montaje sigue igual.",
        },
      );
    }

    /*
    | Las carátulas de dentro se mezclan con las pizarras **después** de
    | componerlas, y a propósito por delante de las de su corte: primero se ve
    | de quién es el bloque y luego el análisis que llevara ese primer corte.
    |
    | Y van aunque las pizarras estén en «Fuera»: apagar las pizarras es no
    | quemar los dibujos, no renunciar a las diapositivas que se han pedido.
    */
    const paradas = await componePizarras(lista);

    for (const { clipId, imagen } of dentro) {
      paradas.set(clipId, [
        { imagen, enMs: 0, duracionMs: SEGUNDOS_CARATULA * 1000 },
        ...(paradas.get(clipId) ?? []),
      ]);
    }

    await exporta({
      clips: lista,
      formato: "unificado",
      nombre: `${apodoCoding(titulo)}-${apodoCoding(etiquetaFiltro)}${individual ? "-individual" : ""}`,
      portada,
      paradas,
    });
  }, [
    caratulaDe,
    caratulaSujeto,
    clipsExportables,
    componePizarras,
    config.descriptores,
    construyeCaratulas,
    etiquetaFiltro,
    exporta,
    objetivoIndividual,
    titulo,
  ]);

  /* -------------------------------------------------- el teclado */

  /*
  | Mientras se pinta, el teclado es de la pizarra.
  |
  | Sin esto, elegir el foco con la `f` seleccionaría además al jugador que
  | tenga esa tecla, y la `o` de «fuera de juego» cerraría un clip a medias.
  */
  const hayModal =
    ajustes ||
    editando !== null ||
    pizarraEditando !== null ||
    pizarraRepartida !== null ||
    /* Con la pregunta de vaciar delante, una tecla no puede marcar un corte
       en el bloque que se está a punto de cerrar. */
    vaciando ||
    /* Con la hoja de selección abierta, la I no puede marcar por detrás. */
    eligiendoMarca ||
    /*
    | Y con el diálogo del nombre de YouTube delante, tampoco.
    |
    | Se quedaba fuera de esta lista, y ese diálogo no enfoca solo: bastaba
    | pinchar en su cuerpo o en un botón y darle a Retroceso para corregir el
    | título para que, por detrás, `sesion.deshacer()` se llevara el último
    | clip del partido —con su «Deshecho» y todo, invisible bajo el modal—.
    | El espacio paraba el vídeo y la I y la O movían los cortes.
    */
    pideNombre !== null;

  useEffect(() => {
    if (hayModal) return;

    const escucha = (evento: KeyboardEvent) => {
      const destino = evento.target as HTMLElement | null;

      /* Escribiendo en un campo, el teclado es del campo. */
      if (
        destino &&
        (destino.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(destino.tagName))
      ) {
        return;
      }

      /*
      | Alt + flecha: cinco segundos. Estaba en la ayuda desde el principio y
      | no hacía nada —el Alt salía aquí abajo sin mirar—. Se cancela el
      | evento porque, sin eso, Alt + ← es «atrás» en el navegador y la
      | pantalla se iba con la marca a medias.
      */
      if (
        evento.altKey &&
        !evento.ctrlKey &&
        !evento.metaKey &&
        (evento.key === "ArrowLeft" || evento.key === "ArrowRight")
      ) {
        evento.preventDefault();

        salta(
          Math.max(
            0,
            tiempoAhoraMs() + (evento.key === "ArrowLeft" ? -5000 : 5000),
          ),
        );

        return;
      }

      if (evento.metaKey || evento.ctrlKey || evento.altKey) return;

      const tecla = evento.key.toLowerCase();

      /* --------------------------------------------- reproductor */

      if (evento.key === " ") {
        evento.preventDefault();
        reproductor.alterna();
        return;
      }

      if (tecla === "k") {
        evento.preventDefault();
        reproductor.pausa();
        return;
      }

      /*
      | La J y la L bajan y suben un escalón. Con la lanzadera en la mano son
      | las suyas: rebobinando a ×8 la mano está abajo del todo y para pasar a
      | ×4 hay que subirla justo lo que mide un escalón —se falla, se pasa uno,
      | y mientras tanto el partido sigue yendo hacia atrás—. Con el teclado es
      | un toque y la mano que arrastra no se mueve.
      |
      | Sin gesto en curso, `ajusta` dice que no ha hecho nada y mandan los
      | escalones de siempre.
      */
      if (tecla === "j") {
        evento.preventDefault();

        if (!ajustaLanzadera(-1)) reproductor.cambiaVelocidad(-1);

        return;
      }

      if (tecla === "l") {
        evento.preventDefault();

        if (!ajustaLanzadera(1)) reproductor.cambiaVelocidad(1);

        return;
      }

      if (evento.key === "ArrowLeft" || evento.key === "ArrowRight") {
        evento.preventDefault();

        const signo = evento.key === "ArrowLeft" ? -1 : 1;

        if (evento.shiftKey) reproductor.fotograma(signo * 10);
        else reproductor.fotograma(signo);

        return;
      }

      /*
      | ↑ / ↓: corte anterior / siguiente de la lista (2/11/2026).
      |
      | Repasar cuarenta cortes era ratón, fila, play, ratón, fila… Con la
      | cola de «Reproducir todos» en marcha mueve la cola; si no, recorre la
      | lista tal y como se ve (filtros, búsqueda y lista guardada incluidos).
      */
      if (
        (evento.key === "ArrowUp" || evento.key === "ArrowDown") &&
        !evento.shiftKey
      ) {
        const paso = evento.key === "ArrowUp" ? -1 : 1;

        if (cola) {
          evento.preventDefault();
          mueveCola(paso);
          return;
        }

        if (clipsDeLaLista.length === 0) return;

        evento.preventDefault();

        const donde = clipsDeLaLista.findIndex((uno) => uno.id === seleccionado);

        const destino =
          donde < 0
            ? paso > 0
              ? 0
              : clipsDeLaLista.length - 1
            : Math.min(clipsDeLaLista.length - 1, Math.max(0, donde + paso));

        if (destino === donde) {
          toast.info(paso > 0 ? "Es el último corte de la lista" : "Es el primer corte de la lista");
          return;
        }

        reproduceDeCualquierVideo(clipsDeLaLista[destino]);
        return;
      }

      /* ------------------------------------------------- coding */

      /*
      | ⇧I / ⇧O: el inicio o el final del corte elegido, al instante del vídeo
      | (2/11/2026). Con ← / → de fotograma en fotograma, recortar es exacto
      | sin abrir la ficha. Mueve el momento marcado, como «Aquí» en la ficha:
      | los márgenes siguen encima. Entra en el deshacer.
      */
      if (evento.shiftKey && (tecla === "i" || tecla === "o")) {
        evento.preventDefault();

        /* El elegido o, si no hay, el último marcado: recién cerrado un
           corte, lo normal es retocarle el final. */
        const clip = objetivoDescriptor;

        if (!clip || clip.jugadorId === SUJETO_VIDEO_COMPLETO.id) {
          toast.info("Marca o elige antes un corte para recortarlo.");
          return;
        }

        const delante =
          sesion.sesion.fuente?.nombre ?? videosSesion[0]?.nombre ?? "";

        if ((clip.video ?? videosSesion[0]?.nombre ?? "") !== delante) {
          toast.info("Ese corte es de otro vídeo: pulsa su play para ponerlo delante.");
          return;
        }

        const ahora = Math.round(tiempoAhoraMs());

        if (tecla === "i" ? ahora >= clip.codingFinMs : ahora <= clip.codingInicioMs) {
          toast.error(
            tecla === "i"
              ? "El inicio tiene que quedar antes del final del corte."
              : "El final tiene que quedar después del inicio del corte.",
          );
          return;
        }

        sesion.actualizaClip(
          clip.id,
          tecla === "i" ? { codingInicioMs: ahora } : { codingFinMs: ahora },
          estado.duracionMs || undefined,
        );

        toast.success(
          `${tecla === "i" ? "Inicio" : "Final"} del corte ${clip.numero} en ${formateaMs(ahora)}`,
        );

        return;
      }

      if (tecla === "i") {
        evento.preventDefault();
        marcaInicio();
        return;
      }

      if (tecla === "o") {
        evento.preventDefault();
        marcaFinal();
        return;
      }

      if (evento.key === "Backspace") {
        evento.preventDefault();

        if (evento.shiftKey) {
          if (sesion.rehacer()) toast.success("Rehecho");
          else toast.info("No hay nada que rehacer");

          return;
        }

        if (sesion.deshacer()) toast.success("Deshecho");
        else toast.info("No hay nada que deshacer");

        return;
      }

      if (evento.key === "Enter") {
        /* Intro sobre un botón es pulsar ese botón, no marcar. */
        if (destino?.closest("button, a, [role=button]")) return;

        evento.preventDefault();
        marcaToque();
        return;
      }

      /*
      | ⇧ + cifra: un descriptor al corte elegido o al último.
      |
      | Se mira `code` y no `key`: con mayúscula, la tecla del 1 da «!» en un
      | teclado español y «!» también en uno inglés, pero la del 3 da «·» en
      | uno y «#» en otro.
      */
      const cifra = /^Digit([1-9])$/.exec(evento.code);

      if (evento.shiftKey && cifra) {
        const descriptor = config.descriptores[Number(cifra[1]) - 1];

        if (descriptor) {
          evento.preventDefault();

          if (!objetivoDescriptor) {
            toast.info("Marca antes un corte para ponerle un descriptor.");
            return;
          }

          sesion.alternaDescriptor(objetivoDescriptor.id, descriptor.nombre);
          return;
        }
      }

      if (evento.key === "Escape") {
        evento.preventDefault();

        if (inicioMs !== null) {
          setInicioMs(null);
          toast.info("Marca cancelada");
          return;
        }

        setSujetoActivo(null);
        setCategoriaActiva("");
        return;
      }

      if (evento.key === "?") {
        evento.preventDefault();
        setAyuda((abierta) => !abierta);
        return;
      }

      /* ------------------------------- sujetos y categorías */

      /*
      | Con ⇧ delante, la letra es de un comportamiento colectivo.
      |
      | Se mira antes que jugadores y categorías, y esas dos exigen que NO haya
      | mayúscula: el manejador compara con `key.toLowerCase()`, así que sin el
      | filtro un ⇧Q elegiría además la categoría de la `q` y el clip saldría
      | con la etiqueta equivocada sin que nadie lo hubiera pedido.
      */
      if (evento.shiftKey) {
        const colectivo = config.comportamientos.find(
          (uno) => uno.tecla && uno.tecla === tecla,
        );

        if (colectivo) {
          evento.preventDefault();

          setSujetoActivo((actual) =>
            actual?.tipo === "colectivo" && actual.id === colectivo.id
              ? null
              : { tipo: "colectivo", id: colectivo.id },
          );

          return;
        }
      }

      const jugador = evento.shiftKey
        ? undefined
        : jugadores.find((uno) => teclas[uno.id] === tecla);

      if (jugador) {
        evento.preventDefault();
        setSujetoActivo({ tipo: "jugador", id: jugador.id });
        return;
      }

      const categoria = evento.shiftKey
        ? undefined
        : config.categorias.find((una) => una.tecla === tecla);

      if (categoria) {
        evento.preventDefault();

        setCategoriaActiva((actual) =>
          actual === categoria.id ? "" : categoria.id,
        );
      }
    };

    window.addEventListener("keydown", escucha);

    return () => window.removeEventListener("keydown", escucha);
  }, [
    ajustaLanzadera,
    clipsDeLaLista,
    cola,
    config.categorias,
    config.comportamientos,
    config.descriptores,
    estado.duracionMs,
    hayModal,
    inicioMs,
    jugadores,
    marcaFinal,
    marcaInicio,
    marcaToque,
    mueveCola,
    objetivoDescriptor,
    reproduceDeCualquierVideo,
    reproductor,
    salta,
    seleccionado,
    sesion,
    teclas,
    tiempoAhoraMs,
    videosSesion,
  ]);

  /*
  | Cerrar la pestaña a mitad de un montaje o con una I puesta (2/11/2026).
  |
  | Los cortes ya se guardan solos, pero un montaje en el navegador vive en la
  | pestaña: cerrarla tiraba diez minutos de trabajo sin una pregunta. Y una I
  | pendiente es un corte que todavía no existe.
  */
  /* El montaje va en segundo plano (08/11/2026), pero sigue viviendo en la pestaña. */
  const hayAlgoEnVuelo = exportador.exportando || exportador.enSegundoPlano || inicioMs !== null;

  useEffect(() => {
    if (!hayAlgoEnVuelo) return;

    const avisa = (evento: BeforeUnloadEvent) => {
      evento.preventDefault();
      evento.returnValue = "";
    };

    window.addEventListener("beforeunload", avisa);

    return () => window.removeEventListener("beforeunload", avisa);
  }, [hayAlgoEnVuelo]);

  /* ---------------------------------------------------------- vista */

  const categoriaElegida = config.categorias.find(
    (una) => una.id === categoriaActiva,
  );

  const cambiaUrl = (clave: string, valor: string) => {
    const siguientes = new URLSearchParams(params.toString());

    siguientes.set("ambito", ambito);
    siguientes.set(clave, valor);
    /* El corte del enlace era de la sesión de antes. */
    siguientes.delete("clip");
    /* Y el jugador del enlace (25/12/2026), del rival de antes. */
    if (clave === "equipo" || clave === "partido") siguientes.delete("jugador");

    router.replace(`/coding?${siguientes.toString()}`);
  };

  /*
  | Cambiar de nuestro partido a un rival sin salir de la pantalla.
  |
  | Hasta ahora el ámbito sólo se elegía desde fuera —el enlace de la ficha del
  | rival o de la portada—, así que quien entraba por el menú lateral se
  | quedaba encerrado en «partido» y tenía que editar la dirección a mano. La
  | sesión no se toca: cada ámbito guarda la suya y volver la encuentra igual.
  */
  const cambiaAmbito = (nuevo: AmbitoCoding) => {
    if (nuevo === ambito) return;

    const siguientes = new URLSearchParams(params.toString());

    siguientes.set("ambito", nuevo);
    siguientes.delete("clip");
    siguientes.delete("jugador");

    router.replace(`/coding?${siguientes.toString()}`);
  };

  /* El selector de jugador y categoría. A pantalla completa va dentro del
     marco, que es lo único que el navegador enseña. */
  const selectorDeMarca = eligiendoMarca ? (
        <SelectorDeMarca
          jugadores={jugadores}
          teclas={teclas}
          comportamientos={config.comportamientos}
          categorias={config.categorias}
          sujetoActivo={sujetoActivo}
          categoriaActiva={categoriaActiva}
          cuentasJugador={cuentasJugador}
          cuentasColectivo={cuentasColectivo}
          cuentasCategoria={cuentasCategoria}
          onJugador={(id) =>
            setSujetoActivo((actual) =>
              actual?.tipo === "jugador" && actual.id === id
                ? null
                : { tipo: "jugador", id },
            )
          }
          onColectivo={(id) =>
            setSujetoActivo((actual) =>
              actual?.tipo === "colectivo" && actual.id === id
                ? null
                : { tipo: "colectivo", id },
            )
          }
          onCategoria={(id) =>
            setCategoriaActiva((actual) => (actual === id ? "" : id))
          }
          onCerrar={() => setEligiendoMarca(false)}
        />
  ) : null;

  /*
  | 16/11/2026 (expertos, ronda 18): a un toque, con el equipo o el partido ya
  | elegidos, lo que completa el coding: del rival, sus goles en vídeo, cómo le
  | marcan, su ABP, su plantilla y (si es el de esta semana) el plan; de
  | nuestro partido, su post en Análisis de datos y los laboratorios que lo
  | tengan etiquetado.
  */
  const nombreRival = ambito === "rival" ? (rival?.nombre ?? "") : "";
  const esElDeLaSemana = Boolean(rival && rivales.length > 0 && rivales[0].origen === "liga" && rivales[0].clave === rival.clave);
  const diaPartido = ambito === "partido" && !rivalPropio ? (partido?.date ?? "") : "";
  const rivalPartido = partido?.opponent ?? "";
  /* El último partido nuestro ya jugado contra el rival elegido (calendario de BeSoccer). */
  /* 20/11/2026 (ronda 4, análisis): nuestro último partido contra él, para su post, sus robos, sus pérdidas y sus faltas. */
  const partidoContraElRival = (() => {
    if (!nombreRival) return null;
    return (
      ordenaPartidos(calendarioCastilla)
        .map(comoNuestro)
        .filter((uno) => uno.jugado && uno.cuando && mismoClub(uno.rival, nombreRival))
        .at(-1) ?? null
    );
  })();
  const postContraElRival = partidoContraElRival ? urlPostDelPartido(partidoContraElRival.cuando, partidoContraElRival.rival) : "";
  const contraElRival = partidoContraElRival ? { fecha: partidoContraElRival.cuando.slice(0, 10), rival: partidoContraElRival.rival } : null;
  /* Y el jugador del último corte, a su ficha de vídeos con él ya elegido. */
  const ultimoJugadorRival =
    /* 27/11/2026 (jueces, ronda 10): sin los «Vídeo completo», que no son de nadie (salía «Ficha de Vídeo completo»). */
    ambito === "rival"
      ? ([...sesion.sesion.clips]
          .filter((c) => c.jugadorId !== SUJETO_VIDEO_COMPLETO.id && c.sujeto !== "colectivo")
          .sort((a, b) => b.creadoEn.localeCompare(a.creadoEn))[0]?.jugadorNombre ?? "")
      : "";
  /* 27/11/2026 (jueces, ronda 10): los cortes de comportamiento de verdad, sin los «Vídeo completo». */
  const cortesDeComportamiento = clips.filter((c) => c.sujeto === "colectivo" && c.jugadorId !== SUJETO_VIDEO_COMPLETO.id).length;
  /*
  | 25/12/2026 (los tres jueces): la vuelta a Clips del rival, con el mismo
  | rival y el jugador del enlace (o el del último corte). Es sección del
  | administrador: sólo a él se le ofrece.
  */
  const jugadorDeLosClips = jugadorDelEnlace?.nombre ?? ultimoJugadorRival;
  const urlClipsDelRival = nombreRival
    ? `/laboratorio/jugadores-rival?equipo=${encodeURIComponent(nombreRival)}${jugadorDeLosClips ? `&jugador=${encodeURIComponent(jugadorDeLosClips)}` : ""}`
    : "";
  const enlacesCodingBase =
    ambito === "rival"
      ? nombreRival
        ? [
            admin && urlClipsDelRival
              ? { href: urlClipsDelRival, texto: jugadorDeLosClips ? `Clips de ${jugadorDeLosClips}` : "Clips de sus jugadores", icono: ListVideo, title: `Lo de Hudl y lo cortado aquí, por jugador de ${nombreRival} (Clips del rival)` }
              : { texto: "" },
            /* 18/11/2026: los dos vídeos, en el pop-up de la portada; aparte, «Cómo son sus goles» en Análisis de goles. */
            /* 27/11/2026 (jueces, ronda 10): delante, los cinco que más se usan
               (goles en vídeo, plan, ABP, plantilla y el post); el resto, en «Más». */
            { golesEnVideo: { equipo: nombreRival, lado: "favor" as const }, texto: "Sus goles en vídeo", icono: Video },
            /* 06/12/2026 (expertos, 2.ª vuelta, marketing): «Sus goles» (el campo, con el rival ya elegido), a la vista. */
            { href: urlGolesDelEquipo(nombreRival), texto: "Sus goles", title: `Todos los goles de ${nombreRival}, en el campo (Sus goles)` },
            /* 17/11/2026 (ronda 19, los tres jueces): el plan siempre, con el rival puesto;
               su scout individual y, si ya jugamos contra él, el post de ese partido. */
            { href: conRivalEnUrl("/match-preparation", { equipo: nombreRival }), texto: esElDeLaSemana ? "Plan de partido" : "Su plan de partido", icono: ClipboardList },
            /* 05/12/2026 (jueces, marketing): delante, «ABP del rival» y «Sus jugadores en vídeo», ya con el rival elegido. */
            { href: `/scout-rival-abp?equipo=${encodeURIComponent(nombreRival)}`, texto: "ABP del rival" },
            { href: `/scout-rival-individual?equipo=${encodeURIComponent(nombreRival)}`, texto: "Sus jugadores en vídeo" },
            { href: `/rivals?equipo=${encodeURIComponent(nombreRival)}`, texto: "Ficha del rival" },
            postContraElRival ? { href: postContraElRival, texto: "Post de nuestro partido contra él" } : { texto: "" },
            { golesEnVideo: { equipo: nombreRival, lado: "contra" as const }, texto: "Cómo le marcan", icono: Video },
            /* 14/12/2026 (jueces, segunda vuelta): robos, pérdidas y faltas de ese partido siempre (lo no etiquetado sale de Opta en esas pantallas). */
            contraElRival ? { href: enlaceConPartido("/laboratorio/transiciones", contraElRival), texto: `Robos de ese partido${etiquetado?.robos(contraElRival) ? "" : " (Opta)"}` } : { texto: "" },
            contraElRival ? { href: enlaceConPartido("/laboratorio/perdidas", contraElRival), texto: `Pérdidas${etiquetado?.perdidas(contraElRival) ? "" : " (Opta)"}` } : { texto: "" },
            contraElRival ? { href: enlaceConPartido("/laboratorio/faltas", contraElRival), texto: `Faltas${etiquetado?.faltas(contraElRival) ? "" : " (Opta)"}` } : { texto: "" },
            ultimoJugadorRival
              ? { href: `/scout-rival-individual?equipo=${encodeURIComponent(nombreRival)}&jugador=${encodeURIComponent(ultimoJugadorRival)}`, texto: `Ficha de ${ultimoJugadorRival} (último corte)` }
              : { texto: "" },
          ]
        : []
      : diaPartido && rivalPartido
        ? [
            { href: urlPostDelPartido(diaPartido, rivalPartido), texto: "Análisis del partido (post)" },
            /* 14/12/2026 (jueces, segunda vuelta): los tres siempre, con el partido ya elegido (lo no etiquetado sale de Opta). */
            { href: enlaceConPartido("/laboratorio/transiciones", { fecha: diaPartido, rival: rivalPartido }), texto: "Robos" },
            { href: enlaceConPartido("/laboratorio/perdidas", { fecha: diaPartido, rival: rivalPartido }), texto: "Pérdidas" },
            { href: enlaceConPartido("/laboratorio/faltas", { fecha: diaPartido, rival: rivalPartido }), texto: "Faltas" },
            { href: `/rivals?equipo=${encodeURIComponent(rivalPartido)}`, texto: "Ficha del rival" },
          ]
        : [];
  /*
  | 14/12/2026 (jueces, tercera vuelta): con un rival contra el que ya jugamos
  | (y que no es el de esta semana), delante el análisis de ese partido en
  | Análisis de datos y sus robos, pérdidas y faltas; antes caían en «Más».
  */
  const PRIMERO_SI_JUGADO = ["Post de nuestro partido contra él", "Robos de ese partido", "Pérdidas", "Faltas"];
  const prioridadEnlace = (texto: string) => {
    const i = PRIMERO_SI_JUGADO.findIndex((t) => texto.startsWith(t));
    return i < 0 ? PRIMERO_SI_JUGADO.length : i;
  };
  const enlacesCoding =
    ambito === "rival" && contraElRival && !esElDeLaSemana
      ? enlacesCodingBase
          .map((e, i) => ({ e, i }))
          .sort((a, b) => prioridadEnlace(a.e.texto) - prioridadEnlace(b.e.texto) || a.i - b.i)
          .map(({ e }) => (e.texto === "Post de nuestro partido contra él" ? { ...e, texto: "Análisis de ese partido" } : e))
      : enlacesCodingBase;

  /*
  | 25/12/2026 (ronda 2 de los jueces): sin vídeo, el panel del reproductor
  | dice a quién se corta, lo ya cortado de este rival por jugador (cortes y
  | minutos) y, si no hay nada, «A quién cortar»: los 5 con más minutos en
  | Wyscout (la misma lectura que Scout individual, con la copia del aparato;
  | sólo se pide sin vídeo y con un rival). Un dorsal repetido en la hoja no
  | se enseña.
  */
  /* 27/12/2026 (jueces: los puestos de la lista «Jugadores» contradecían a Clips del rival): también con el vídeo
     abierto, para que el panel de teclas use el puesto de Wyscout. Es la copia del aparato: no baja nada nuevo. */
  const perfilesRival = useRivalPerfiles(ambito === "rival" && nombreRival ? nombreRival : "");
  const perfilDe = useMemo(
    () => asignaPerfiles(jugadores.map((uno) => ({ JUGADOR: uno.nombre, k: uno.id })), perfilesRival?.perfiles ?? [], (f) => f.k),
    [jugadores, perfilesRival],
  );
  /*
  | 28/12/2026 (ronda 3 de los jueces de los tres oficios): su once probable,
  | el mismo de Ficha del rival, Duelos y Scout individual
  | (`useOnceProbableRival`: el marcado o el sugerido con sus últimos onces).
  | Con él, la lista de jugadores empieza por los 11, los dorsales siguen la
  | regla de Scout individual (`dorsalDeLaFila`: el repetido se queda en el
  | único titular que lo lleva) y «Qué cortar» propone a su atacante con más
  | peso. Sólo con un rival con plantilla; no escribe nada.
  */
  const filasDelRival = useMemo(
    () => (ambito === "rival" && plantilla ? filasPlantillas.filter((f) => String(f.NOMBRE_EQUIPO ?? "").trim() === plantilla.equipo) : []),
    [ambito, plantilla, filasPlantillas],
  );
  const onceRival = useOnceProbableRival(plantilla?.equipo ?? "", filasDelRival, ambito === "rival" && filasDelRival.length > 0);
  /* La fila de la hoja de cada jugador de la lista: el mismo id que `leePlantillasRivales`. */
  const filaDeJugador = useMemo(() => {
    const mapa = new Map<string, Record<string, unknown>>();
    for (const f of filasDelRival) {
      const nombre = String(f["NOMBRE DEPORTIVO"] ?? "").trim() || String(f.JUGADOR ?? "").trim();
      if (!nombre) continue;
      mapa.set(String(f.ID_JUGADOR ?? "").trim() || `${plantilla?.equipo ?? ""}-${nombre}`, f);
    }
    return mapa;
  }, [filasDelRival, plantilla]);
  /* Los titulares de su once, por id de la lista; con menos de 7 casados no se usa (no es su once). */
  const titularesRival = useMemo(() => {
    const ids = new Set<string>();
    if (ambito !== "rival" || !onceRival.titulares.size) return ids;
    for (const uno of jugadores) {
      const f = filaDeJugador.get(uno.id);
      if (f && onceRival.titulares.has(playerKey(f as never))) ids.add(uno.id);
    }
    return ids.size >= 7 ? ids : new Set<string>();
  }, [ambito, onceRival, jugadores, filaDeJugador]);
  const filasParaDorsal = useMemo(
    () =>
      jugadores.map((uno) => ({
        nombre: uno.nombre,
        dorsal: uno.dorsal,
        titular: titularesRival.size ? titularesRival.has(uno.id) : undefined,
        estado: String(filaDeJugador.get(uno.id)?.ESTADO ?? ""),
      })),
    [jugadores, titularesRival, filaDeJugador],
  );
  /* El dorsal que se pinta de un rival: la misma regla que Scout individual. */
  const dorsalRival = (uno: JugadorCoding) => {
    const d = dorsalDeLaFila(
      { nombre: uno.nombre, dorsal: uno.dorsal, titular: titularesRival.size ? titularesRival.has(uno.id) : undefined, estado: String(filaDeJugador.get(uno.id)?.ESTADO ?? "") },
      filasParaDorsal,
    );
    const n = Number.parseInt(d, 10);
    return Number.isFinite(n) ? n : undefined;
  };
  /*
  | Su parte de los goles esperados (Opta), la misma cifra que Scout individual
  | enseña sin percentil: «21 % de los goles esperados de su equipo». Sólo con
  | un rival elegido (los dos documentos se comparten con el resto de la app).
  */
  const { docs: docsXg } = useDocsOpta<[TablaOpta, TablaOpta]>(...(ambito === "rival" && plantilla ? [DOCS_OPTA.equipos, DOCS_OPTA.jugadoresPartidos] : []));
  const xgDe = useMemo(() => {
    const mapa = new Map<string, { pct: number; minutos: number }>();
    const [tEquipos, tJugPartidos] = docsXg ?? [];
    if (!plantilla || !tEquipos || !tJugPartidos) return mapa;
    const id = casaEquipo(plantilla.equipo, aObjetos(tEquipos).map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") })));
    const reparto = id && id !== CASTILLA_OPTA ? repartoXg(aObjetos(tJugPartidos), id, 30) : null;
    if (!reparto) return mapa;
    const fichas = jugadores.map((uno) => {
      const f = filaDeJugador.get(uno.id);
      return { JUGADOR: f?.JUGADOR ?? uno.nombre, "NOMBRE DEPORTIVO": f?.["NOMBRE DEPORTIVO"] ?? uno.nombre, k: uno.id };
    });
    for (const [k, r] of asignaPerfiles(fichas, reparto.jugadores, (f) => f.k)) mapa.set(k, { pct: r.pct, minutos: r.minutos });
    return mapa;
  }, [docsXg, plantilla, jugadores, filaDeJugador]);
  const comoACortar = (uno: JugadorCoding): JugadorACortar => {
    const p = perfilDe.get(uno.id);
    return {
      id: uno.id,
      nombre: uno.nombre,
      foto: uno.foto,
      dorsal: ambito === "rival" ? dorsalRival(uno) : uno.dorsal,
      minutos: p?.minutos,
      partidos: p?.partidos,
      puesto: p?.posicionTexto || rotuloDePuesto(uno.posicion ?? "") || undefined,
    };
  };
  const porMinutos = ambito === "rival" ? jugadores.filter((uno) => (perfilDe.get(uno.id)?.minutos ?? 0) > 0).sort((a, b) => (perfilDe.get(b.id)?.minutos ?? 0) - (perfilDe.get(a.id)?.minutos ?? 0)) : [];
  /*
  | 25/12/2026 (ronda 3 de los jueces: Coding mandaba cortar a Mascaró por
  | minutos y Rompe líneas decía Ribeiro, 21 rupturas): quién amenaza sale del
  | MISMO resumen que Rompe líneas y Clips del rival (hooks/useAmenazasRival).
  | Pesa unos cientos de bytes y vive en el aparato; sólo el administrador, con
  | el rival de la semana y sin vídeo, baja lo que falte (los mismos documentos
  | de Rompe líneas). Sin resumen, se sigue por minutos y se dice así.
  */
  /* 27/12/2026: también con vídeo (el orden del panel de teclas y «Qué cortar» plegado); sólo baja lo que falte sin vídeo. */
  const amenazasRival = useAmenazasRival(ambito === "rival" && nombreRival ? nombreRival : "", { baja: Boolean(admin && esElDeLaSemana && !src) });
  const amenazasEnPlantilla = (amenazasRival?.amenazas ?? [])
    .filter((a) => a.rupturas > 0)
    .map((a) => ({ a, uno: casaNombre(a.jugador, jugadores, (j) => j.nombre) }));
  const esPortero = (uno: JugadorCoding) => perfilDe.get(uno.id)?.puesto === "POR" || /portero|guardameta/i.test(uno.posicion ?? "");
  const aQuienCortar: JugadorACortar[] = (() => {
    if (ambito !== "rival") return [];
    const salida: JugadorACortar[] = [];
    const usados = new Set<string>();
    for (const { a, uno } of amenazasEnPlantilla) {
      if (!uno || usados.has(uno.id)) continue;
      usados.add(uno.id);
      salida.push({ ...comoACortar(uno), amenaza: true, motivo: fraseAmenaza(a, amenazasRival!.partidos) });
    }
    /* Después, por minutos; el portero, al final. */
    const resto = porMinutos.filter((uno) => !usados.has(uno.id)).sort((a, b) => Number(esPortero(a)) - Number(esPortero(b)));
    for (const uno of resto) {
      if (salida.length >= 5) break;
      const p = perfilDe.get(uno.id);
      const fuerte = p && !p.muestraCorta ? p.fuertes[0] : null;
      salida.push({ ...comoACortar(uno), motivo: fuerte ? rasgoEnPalabras(fuerte, true) : "De los que más juegan" });
    }
    return salida;
  })();
  /* El primer encargo de «Qué cortar»: su amenaza de Rompe líneas; sin ella, su atacante de más minutos (dicho así). */
  /*
  | 28/12/2026 (ronda 3, fútbol y análisis: «Qué cortar: su atacante, JOAN
  | MASCARÓ», que no está en su once, cuando K. Noureddine hace el 21 % de sus
  | goles esperados). Con su once probable, sólo cuentan sus titulares: 1) su
  | amenaza de Rompe líneas si es titular; 2) el atacante del once con más
  | parte de sus goles esperados (Opta, desde el 8 % con 270′); 3) el atacante
  | del once con más minutos. Sin once, como antes (por minutos, y se dice).
  */
  const enSuOnce = (uno: JugadorCoding | null | undefined) => !titularesRival.size || Boolean(uno && titularesRival.has(uno.id));
  const rupturasRival = amenazasEnPlantilla.find((x) => x.uno && enSuOnce(x.uno)) ?? (titularesRival.size ? null : (amenazasEnPlantilla[0] ?? null));
  const BLOQUES_ATAQUE = new Set(["ei", "ed", "mi", "md", "mp", "dc", "dci", "dcd"]);
  const esAtacante = (uno: JugadorCoding) => {
    const p = perfilDe.get(uno.id);
    if (p && (p.puesto === "DEL" || p.puesto === "BAN")) return true;
    const f = filaDeJugador.get(uno.id);
    return Boolean(f && BLOQUES_ATAQUE.has(onceRival.colocacion.get(playerKey(f as never)) ?? ""));
  };
  const atacanteRival: { uno: JugadorCoding; motivo: string; deSuOnce: boolean } | null = (() => {
    if (ambito !== "rival") return null;
    if (titularesRival.size) {
      const delOnce = jugadores.filter((uno) => titularesRival.has(uno.id) && esAtacante(uno));
      const porXg = delOnce
        .map((uno) => ({ uno, x: xgDe.get(uno.id) }))
        .filter((o) => o.x && o.x.pct >= 8 && o.x.minutos >= 270)
        .sort((a, b) => b.x!.pct - a.x!.pct)[0];
      if (porXg) return { uno: porXg.uno, deSuOnce: true, motivo: `${Math.round(porXg.x!.pct)} % de los goles esperados de su equipo · ${Math.round(porXg.x!.minutos).toLocaleString("es-ES")}′ (Opta)` };
      const porMin = delOnce.filter((uno) => (perfilDe.get(uno.id)?.minutos ?? 0) > 0).sort((a, b) => (perfilDe.get(b.id)?.minutos ?? 0) - (perfilDe.get(a.id)?.minutos ?? 0))[0];
      if (porMin) return { uno: porMin, deSuOnce: true, motivo: `titular en su once probable · ${Math.round(perfilDe.get(porMin.id)!.minutos).toLocaleString("es-ES")}′` };
    }
    const viejo = porMinutos.find((uno) => {
      const p = perfilDe.get(uno.id);
      return p && !p.muestraCorta && (p.puesto === "DEL" || p.puesto === "BAN");
    });
    if (!viejo) return null;
    const p = perfilDe.get(viejo.id)!;
    const fuerte = p.fuertes[0];
    return { uno: viejo, deSuOnce: false, motivo: `${Math.round(p.minutos).toLocaleString("es-ES")}′${fuerte ? ` · ${rasgoEnPalabras(fuerte, true)}` : ""}` };
  })();
  /* El nombre en caja de nombre, con tildes: «JOAN MASCARÓ» → «Joan Mascaró». */
  const nombreEnCaja = (n: string) => conTildes(comoNombre(n));
  const cortadoPorJugador: CortadoDeJugador[] = (() => {
    const mapa = new Map<string, CortadoDeJugador>();
    for (const c of sesion.sesion.clips) {
      if (c.sujeto === "colectivo" || c.jugadorId === SUJETO_VIDEO_COMPLETO.id || !c.jugadorId) continue;
      const uno = mapa.get(c.jugadorId) ?? { id: c.jugadorId, nombre: c.jugadorNombre || "—", cortes: 0, ms: 0 };
      uno.cortes += 1;
      uno.ms += Math.max(0, c.finMs - c.inicioMs);
      mapa.set(c.jugadorId, uno);
    }
    return [...mapa.values()].sort((a, b) => b.cortes - a.cortes || b.ms - a.ms).slice(0, 12);
  })();
  /*
  | 27/12/2026 (jueces): «Qué cortar» se mantiene, plegado en una línea, mientras
  | el primer encargo no esté hecho (ningún corte del jugador que señala).
  */
  const objetivoQueCortar = rupturasRival?.uno?.id ?? atacanteRival?.uno.id ?? null;
  const encargoHecho = objetivoQueCortar ? cortadoPorJugador.some((c) => c.id === objetivoQueCortar) : recuento.enPartido > 0;
  /* El panel de teclas de un rival: primero las amenazas, luego los que más juegan; el resto como venía. */
  const jugadoresPanel = (() => {
    if (ambito !== "rival" || !perfilesRival) return jugadores;
    const amenaza = new Map(amenazasEnPlantilla.filter((x) => x.uno).map((x, i) => [x.uno!.id, i] as const));
    const minutos = (uno: JugadorCoding) => perfilDe.get(uno.id)?.minutos ?? 0;
    return jugadores
      .map((uno, i) => ({ uno, i }))
      .sort((a, b) => (amenaza.get(a.uno.id) ?? 99) - (amenaza.get(b.uno.id) ?? 99) || minutos(b.uno) - minutos(a.uno) || a.i - b.i)
      .map(({ uno }) => uno);
  })();
  const elegidoAntes = (() => {
    if (sujeto?.tipo !== "jugador") return null;
    const uno = jugadores.find((otro) => otro.id === sujeto.id);
    return uno ? comoACortar(uno) : null;
  })();
  const eligeSujeto = (id: string) => {
    setSujetoActivo({ tipo: "jugador", id });
    setFiltroSujeto(id);
  };
  /* «Reabrir el último vídeo»: el del último corte, si la sesión ya tiene. */
  const reabrirUltimo = (() => {
    if (src || sesion.sesion.clips.length === 0) return null;
    const ultimo = [...sesion.sesion.clips].sort((a, b) => b.creadoEn.localeCompare(a.creadoEn))[0];
    const nombre = ultimo?.video ?? nombreDeFuente(videosSesion[0]);
    const video = videosSesion.find((v) => nombreDeFuente(v) === nombre);
    if (!video) return null;
    const listo = video.tipo !== "local" || Boolean(srcPorVideo[video.nombre]);
    return {
      nombre: nombreDeVideo(video.nombre),
      onClick: () => {
        if (!listo) {
          toast("Vuelve a abrir ese vídeo", {
            description: "Es un fichero del ordenador y el navegador no guarda el permiso al recargar. Sus cortes siguen aquí: ábrelo desde «Del ordenador».",
          });
          return;
        }
        miraVideo(video);
      },
    };
  })();
  const equipoDelSelector =
    (ambito === "partido" ? (rivalPropio?.nombre ?? partido?.opponent) : rival?.nombre) || undefined;
  /* «Qué cortar de <rival>»: tres encargos. Abierto en el sitio del reproductor sin vídeo ni cortes; plegado encima mientras el primero no esté hecho (27/12/2026). */
  const listaQueCortar = nombreRival ? (
      <ol className="grid min-w-0 gap-2">
        <li className="flex min-w-0 flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-[#C8A96B]/60 font-mono text-[11px] text-white/85">1</span>
          {rupturasRival ? (
            <>
              <span className="min-w-0 flex-1 text-[13px] leading-snug text-white/80">
                <b className="text-white">Sus rupturas: {nombreEnCaja(rupturasRival.uno?.nombre ?? rupturasRival.a.jugador)}</b>
                {` · ${fraseAmenaza(rupturasRival.a, amenazasRival!.partidos)}`}
              </span>
              {rupturasRival.uno && (
                <Button onClick={() => eligeSujeto(rupturasRival.uno!.id)} title={`Elegir a ${rupturasRival.uno.nombre} como sujeto antes de abrir el vídeo`}>
                  Elegirle
                </Button>
              )}
              {admin && esElDeLaSemana ? (
                <Link href={`/laboratorio/ruptura?modo=rival&jugador=${encodeURIComponent(rupturasRival.a.jugador)}`} className="inline-flex min-h-9 items-center rounded-lg border border-white/15 px-2.5 text-[12px] font-semibold text-white/80 hover:text-white">
                  Ver sus rupturas ›
                </Link>
              ) : null}
            </>
          ) : atacanteRival ? (
            <>
              <span className="min-w-0 flex-1 text-[13px] leading-snug text-white/80">
                <b className="text-white">{atacanteRival.deSuOnce ? "Su atacante con más peso" : "Su atacante que más juega"}: {nombreEnCaja(atacanteRival.uno.nombre)}</b>
                {` · ${atacanteRival.motivo}`}
              </span>
              <Button onClick={() => eligeSujeto(atacanteRival.uno.id)} title={`Elegir a ${nombreEnCaja(atacanteRival.uno.nombre)} como sujeto antes de abrir el vídeo`}>
                Elegirle
              </Button>
            </>
          ) : (
            <>
              <span className="min-w-0 flex-1 text-[13px] leading-snug text-white/80"><b className="text-white">Sus jugadores en vídeo</b> · lo que ya hay de cada uno</span>
              <Link href={`/scout-rival-individual?equipo=${encodeURIComponent(nombreRival)}`} className="inline-flex min-h-9 items-center rounded-lg border border-white/15 px-2.5 text-[12px] font-semibold text-white/80 hover:text-white">
                Scout individual ›
              </Link>
            </>
          )}
        </li>
        <li className="flex min-w-0 flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-[#C8A96B]/60 font-mono text-[11px] text-white/85">2</span>
          <span className="min-w-0 flex-1 text-[13px] leading-snug text-white/80"><b className="text-white">Cómo le marcan</b> · los goles que encaja, en vídeo: por dónde hacerle daño</span>
          <BotonGolesEnVideo equipo={nombreRival} lado="contra" title={`Los goles que le han marcado a ${nombreRival}`} className="inline-flex min-h-9 items-center rounded-lg border border-white/15 px-2.5 text-[12px] font-semibold text-white/80 hover:text-white">
            Verlos ›
          </BotonGolesEnVideo>
        </li>
        <li className="flex min-w-0 flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-[#C8A96B]/60 font-mono text-[11px] text-white/85">3</span>
          <span className="min-w-0 flex-1 text-[13px] leading-snug text-white/80"><b className="text-white">Su balón parado</b> · córners y faltas, con sus acciones en vídeo</span>
          <Link href={`/scout-rival-abp?equipo=${encodeURIComponent(nombreRival)}`} className="inline-flex min-h-9 items-center rounded-lg border border-white/15 px-2.5 text-[12px] font-semibold text-white/80 hover:text-white">
            ABP del rival ›
          </Link>
        </li>
      </ol>
  ) : null;
  const resumenQueCortar = rupturasRival
    ? `rupturas de ${nombreEnCaja(rupturasRival.uno?.nombre ?? rupturasRival.a.jugador)} (${rupturasRival.a.rupturas})`
    : atacanteRival
      ? `su atacante, ${nombreEnCaja(atacanteRival.uno.nombre)}${atacanteRival.deSuOnce ? ` (${atacanteRival.motivo.split(" · ")[0]})` : ""}`
      : "sus jugadores";
  /* Por quién se empieza, para la cifra de la cabecera («CE Europa: 1 vídeo de jugador · empieza por Joan Mascaró»). */
  const empiezaPor = ambito === "rival" && !encargoHecho ? (rupturasRival ? nombreEnCaja(rupturasRival.uno?.nombre ?? rupturasRival.a.jugador) : atacanteRival ? nombreEnCaja(atacanteRival.uno.nombre) : "") : "";

  return (
    <main className="min-h-screen bg-[#0B0F14] text-white">
      <div className="flex">
        <Sidebar />

        <section className="flex min-w-0 flex-1 flex-col">
          <Topbar />

          {/* `tactil-holgado`: en la tablet y el móvil cada botón mide al menos
              40 px (regla en globals.css; con ratón no cambia nada). */}
          <div className="tactil-holgado min-w-0 px-4 py-6 sm:px-6 lg:px-8">
            <AbpHeader
              /* 16/11/2026 (ronda 18): el área del menú; el equipo ya lo dice el marcador de debajo. */
              area="Análisis · Coding"
              /* El mismo nombre que en el menú; qué se codifica lo dice el conmutador de debajo. */
              title="Coding"
              /* 17/12/2026 (estilo visual común, jueces de partido): sin el párrafo de dos líneas; va al ⓘ con los cuatro pasos. */
              aside={
                <div className="flex items-center gap-2">
                  <InfoTip etiqueta="Cómo se codifica">
                    <span className="block">Marca el inicio y el final de cada acción sin soltar el teclado. Los cortes se guardan solos y se convierten en vídeo de verdad desde aquí.</span>
                    <span className="mt-1.5 block">1 · Abrir el vídeo (carpeta, enlace u ordenador). 2 · Marcar con I y O (Intro, un toque). 3 · Quién y qué: la tecla del jugador y la de la categoría (⇧ + letra, un comportamiento del equipo). 4 · «Sacar los vídeos» corta de verdad (ZIP, unificado o YouTube).</span>
                  </InfoTip>
                  {/* Mientras lee la sesión no hay nada que contar: un
                      «Cargando…» fijo junto al título parecía un cuelgue. El
                      estado sale en cuanto hay lectura, buena o mala. */}
                  {sesion.status !== "loading" && (
                    <SaveState
                      status={sesion.status}
                      localOnly={sesion.localOnly}
                      savedAt={sesion.lastSavedAt}
                      /* 16/11/2026 (marketing): con cuántos cortes; la hora la pone SaveState. */
                      /* 27/11/2026 (ronda 9, análisis): con su reparto, la misma base que la línea junto al rival. */
                      /* 17/12/2026 (estilo visual común): la cifra ya la dice la tarjeta de debajo (una vez, no tres); aquí sólo el estado. */
                      rotulo={sesion.sesion.clips.length > 0 ? "Cortes guardados" : "Guardado"}
                      sinGuardar={sesion.sinGuardar}
                      onGuardar={() => {
                        void sesion.guardaYa().then((bien) => {
                          if (bien) toast.success("Cortes guardados");
                        });
                      }}
                    />
                  )}

                  <Button icon={Settings2} onClick={() => setAjustes(true)}>
                    Configuración
                  </Button>
                </div>
              }
            />

            {/* ===================== EL MARCADOR (02/11/2026) ============ */}

            {(() => {
              const nuestro = { nombre: "RM Castilla", escudo: "/logo.png" };
              const contrario =
                ambito === "partido"
                  ? (partido?.opponent ?? rival?.nombre ?? "")
                  : (rival?.nombre ?? "");
              const ellos = contrario
                ? { nombre: contrario, escudo: escudoDe(contrario) ?? escudosCategoria?.(contrario) ?? undefined }
                : null;
              const resultado =
                ambito === "partido" && partido && partido.gf !== null && partido.ga !== null
                  ? partido.isHome
                    ? `${partido.gf}-${partido.ga}`
                    : `${partido.ga}-${partido.gf}`
                  : "";
              const fecha = partido?.date
                ? partido.date.split("-").reverse().join("/")
                : "";
              const detalle =
                ambito === "partido"
                  ? [partido?.competition, fecha].filter(Boolean).join(" · ") || "Coding de partido"
                  : esElDeLaSemana
                    ? "Coding del rival · el de esta semana"
                    : "Coding del rival";
              const porEtiqueta = [
                ...config.categorias.map((una) => ({
                  id: una.id,
                  nombre: una.nombre,
                  color: una.color,
                  cuenta: cuentasCategoria[una.id] ?? 0,
                })),
                ...config.comportamientos.map((uno) => ({
                  id: `c:${uno.id}`,
                  nombre: uno.nombre,
                  color: uno.color,
                  cuenta: cuentasColectivo[uno.id] ?? 0,
                })),
              ];
              /* 07/11/2026: el marcador cuenta el partido, como el rótulo del rival. */
              const total = recuento.enPartido;
              /*
              | 17/12/2026 (estilo visual común, los tres jueces de partido): qué se
              | codifica (Segmentos del kit), el partido o el rival y «Ir a ▾» (la
              | antigua fila «A un toque») en una sola fila, dentro de la tarjeta del
              | marcador. La franja «00:22 cortados» pasa a la cifra de la tarjeta.
              */
              const controles = (
                <div className="flex min-w-0 flex-col gap-2 lg:flex-row lg:items-center">
                  <Segmentos
                    etiqueta="Qué se codifica"
                    valor={ambito}
                    onCambia={(v) => cambiaAmbito(v)}
                    opciones={[
                      { k: "partido" as AmbitoCoding, t: "Nuestro partido" },
                      { k: "rival" as AmbitoCoding, t: "Un rival" },
                    ]}
                  />
              {ambito === "partido" ? (
                <div className="block min-w-0 lg:flex-1">
                  <span className="sr-only">Partido</span>

                  {/*
                  | El calendario primero y, debajo, cualquier rival.
                  |
                  | Un vídeo propio —un amistoso, un partido que la hoja aún no
                  | tiene— no está en el calendario, y antes no había forma de
                  | decir contra quién era: se codificaba bajo el primer partido
                  | de la lista. Con el segundo grupo se elige el rival igual
                  | que en «Un rival», y «Otro» añade el que falte.
                  */}
                  <div className="flex min-w-0 gap-2">
                    <select
                      value={
                        rivalPropio
                          ? `${PREFIJO_PROPIO}${rivalPropio.clave}`
                          : (partido?.id ?? "")
                      }
                      aria-label="Partido"
                      onChange={(evento) => cambiaUrl("partido", evento.target.value)}
                      className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white outline-none transition focus:border-[#C8A96B]/50"
                    >
                      {partidos.length === 0 && rivales.length === 0 && (
                        <option value="">Cargando calendario…</option>
                      )}

                      {partidos.length > 0 && (
                        <optgroup label="Del calendario">
                          {partidos.map((uno) => (
                            <option
                              key={uno.id}
                              value={uno.id}
                              className="bg-[#11161C]"
                            >
                              {matchLabel(uno)}
                            </option>
                          ))}
                        </optgroup>
                      )}

                      {rivales.length > 0 && (
                        <optgroup label="Otro rival (vídeo propio)">
                          {rivales.map((uno) => (
                            <option
                              key={uno.clave}
                              value={`${PREFIJO_PROPIO}${uno.clave}`}
                              className="bg-[#11161C]"
                            >
                              RMCF Castilla · {uno.nombre}
                              {uno.origen === "propio" ? " · amistoso" : ""}
                            </option>
                          ))}
                        </optgroup>
                      )}

                      {/*
                      | Un vídeo propio que no está en la lista —una sesión de
                      | prueba, un rival añadido en otro ordenador— se sigue
                      | codificando bajo su clave, pero el desplegable, al no
                      | tener su opción, enseñaba el PRIMER partido del
                      | calendario: la pantalla decía un partido y guardaba en
                      | otro. Se le pone su opción para que diga la verdad.
                      */}
                      {rivalPropio &&
                        !rivales.some((uno) => uno.clave === rivalPropio.clave) && (
                          <optgroup label="Vídeo propio">
                            <option
                              value={`${PREFIJO_PROPIO}${rivalPropio.clave}`}
                              className="bg-[#11161C]"
                            >
                              RMCF Castilla · {rivalPropio.nombre}
                            </option>
                          </optgroup>
                        )}
                    </select>

                    <Button
                      icon={Plus}
                      onClick={() => {
                        setRivalNuevo("");
                        setAñadiendoRival(true);
                      }}
                      title="Codificar contra un equipo que no está en el calendario"
                    >
                      Otro
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="block min-w-0 lg:flex-1">
                  <span className="sr-only">Rival</span>

                  <div className="flex min-w-0 gap-2">
                    <select
                      /* 07/11/2026: el rival de la jornada viene elegido
                         siempre; si un vídeo nombra a otro equipo, el aviso
                         va junto al vídeo con un solo botón. */
                      value={rival?.clave ?? ""}
                      aria-label="Rival"
                      onChange={(evento) => cambiaUrl("equipo", evento.target.value)}
                      className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white outline-none transition focus:border-[#C8A96B]/50"
                    >
                      {rivales.length === 0 && (
                        <option value="">Cargando el calendario…</option>
                      )}

                      {/* 16/11/2026 (marketing, análisis): el de la semana
                          arriba y aparte; el resto de la liga, debajo. */}
                      {rivales.length > 1 && rivales[0].origen === "liga" ? (
                        <>
                          {/* 27/11/2026 (análisis, ronda 11): cada uno con su partido, para que se vea el orden. */}
                          <optgroup label="El próximo rival">
                            <option value={rivales[0].clave} className="bg-[#11161C]">
                              {rivales[0].nombre}
                              {cuandoRival.get(apodoSinSiglas(rivales[0].nombre)) ? ` · ${cuandoRival.get(apodoSinSiglas(rivales[0].nombre))}` : ""}
                            </option>
                          </optgroup>
                          <optgroup label="Los demás, por calendario">
                            {rivales.slice(1).map((uno) => (
                              <option key={uno.clave} value={uno.clave} className="bg-[#11161C]">
                                {uno.nombre}
                                {cuandoRival.get(apodoSinSiglas(uno.nombre)) ? ` · ${cuandoRival.get(apodoSinSiglas(uno.nombre))}` : ""}
                                {uno.origen === "propio" ? " · amistoso" : ""}
                              </option>
                            ))}
                          </optgroup>
                        </>
                      ) : (
                        rivales.map((uno) => (
                          <option
                            key={uno.clave}
                            value={uno.clave}
                            className="bg-[#11161C]"
                          >
                            {uno.nombre}
                            {uno.origen === "propio" ? " · amistoso" : ""}
                          </option>
                        ))
                      )}
                    </select>

                    <Button
                      icon={Plus}
                      onClick={() => {
                        setRivalNuevo("");
                        setAñadiendoRival(true);
                      }}
                      title="Añadir un rival que no está en el calendario"
                    >
                      Otro
                    </Button>
                  </div>
                </div>
              )}
                  <IrACoding enlaces={enlacesCoding} />
                </div>
              );
              const duracion = recuento.enPartido > 0 ? formateaTotal(recuento.msPartido) : undefined;
              /* 28/12/2026 (ronda 3, marketing): «CE Europa: 1 vídeo de jugador · empieza por Joan Mascaró» (el primer encargo de «Qué cortar», mientras no esté hecho). */
              const pie =
                [
                  recuento.enPartido > 0 && src && recuento.enVideo !== recuento.enPartido
                    ? `${recuento.enVideo} ${recuento.enVideo === 1 ? "corte" : "cortes"} en este vídeo`
                    : "",
                  empiezaPor ? `empieza por ${empiezaPor}` : "",
                ]
                  .filter(Boolean)
                  .join(" · ") || undefined;
              const info = (
                <InfoTip etiqueta="Qué cuenta cada cifra">
                  Cortes del partido: acciones marcadas con entrada y salida sobre el vídeo del partido; el tiempo es lo cortado de ellas. Vídeos enteros de jugador: subidos aparte; no son cortes, así que no entran en la cifra ni en el tiempo y se cuentan debajo.
                </InfoTip>
              );

              return ambito === "partido" ? (
                <MarcadorCoding
                  local={partido && !partido.isHome && ellos ? ellos : nuestro}
                  visitante={partido && !partido.isHome ? nuestro : ellos}
                  resultado={resultado}
                  detalle={detalle}
                  total={total}
                  aparte={recuento.deJugador}
                  porEtiqueta={porEtiqueta}
                  controles={controles}
                  duracion={duracion}
                  pie={pie}
                  info={info}
                />
              ) : (
                <MarcadorCoding
                  local={ellos ?? nuestro}
                  resultado=""
                  detalle={detalle}
                  total={total}
                  aparte={recuento.deJugador}
                  porEtiqueta={porEtiqueta}
                  controles={controles}
                  duracion={duracion}
                  pie={pie}
                  info={info}
                />
              );
            })()}



            {/* ===================== QUÉ SE CODIFICA ==================== */}

            {/* 25/12/2026 (los jueces): llegado desde Clips del rival con un
                jugador, se dice a quién se corta y se ofrece la vuelta. */}
            {/* Sin vídeo, a quién se corta lo dice el panel del reproductor (25/12/2026, ronda 2). */}
            {jugadorDelEnlace && ambito === "rival" && nombreRival && (src || !elegidoAntes) ? (
              <div className="mt-4 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2">
                <p className="min-w-0 flex-1 text-[13px] leading-snug text-white/75">
                  <b className="text-white">
                    Cortas a {jugadorDelEnlace.dorsal != null ? `${jugadorDelEnlace.dorsal} · ` : ""}
                    {jugadorDelEnlace.nombre}
                  </b>{" "}
                  de {nombreRival}: queda elegido, cada corte nace con su nombre y la lista enseña sólo lo suyo.
                </p>
                {admin && urlClipsDelRival ? (
                  <Link href={urlClipsDelRival} className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[#C8A96B]/45 px-3 text-[13px] font-semibold text-white/85 transition hover:bg-white/[0.06] hover:text-white">
                    <ListVideo size={14} aria-hidden className="text-[#C8A96B]" />
                    Ver sus clips
                  </Link>
                ) : null}
                {filtroSujeto === jugadorDelEnlace.id ? (
                  <button
                    type="button"
                    onClick={() => setFiltroSujeto(null)}
                    className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-white/15 px-3 text-[13px] font-medium text-white/80 transition hover:bg-white/[0.06] hover:text-white"
                  >
                    <X size={14} aria-hidden />
                    Ver todos los cortes
                  </button>
                ) : null}
              </div>
            ) : null}

            {/* 25/12/2026: los momentos que llegan en `?minutos=` (la Réplica, «Llevar a la charla»). */}
            {minutosPedidos.length > 0 ? (
              <div className="mt-4 flex min-w-0 flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2">
                <span className="text-[13px] font-semibold text-white">
                  {minutosPedidos.length === 1 ? "1 momento para cortar" : `${minutosPedidos.length} momentos para cortar`}
                </span>
                <InfoTip etiqueta="De dónde salen estos momentos">
                  Los trae el enlace (por ejemplo, desde la Réplica del partido). Cada botón salta a ese minuto del vídeo abierto: si el vídeo empieza en el saque inicial, cae en la jugada; si es la segunda parte suelta, réstale 45 minutos. No se crea ningún corte solo: márcalo con la I y la O, o con Intro.
                </InfoTip>
                {minutosPedidos.map((ms, i) => (
                  <button
                    key={`${i}-${ms}`}
                    type="button"
                    disabled={!src}
                    onClick={() => salta(ms)}
                    title={src ? `Ir al ${mmss(ms)} del vídeo` : "Abre antes el vídeo del partido"}
                    className="inline-flex min-h-9 items-center rounded-lg border border-white/15 px-2.5 font-mono text-[12px] tabular-nums text-white/85 transition hover:border-[#C8A96B]/50 hover:text-white disabled:opacity-40"
                  >
                    {mmss(ms)}
                  </button>
                ))}
              </div>
            ) : null}

            {rivalEnConflicto && rival ? (
              <div className="mt-4 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-[#C8A96B]/35 bg-[#C8A96B]/[0.08] px-3.5 py-2">
                {/* 08/11/2026: el rival por defecto era el del último partido
                    jugado; desde el 25/12/2026, el próximo.
                    27/11/2026 (jueces, ronda 10): una línea y un solo botón; quedarse
                    con el de por defecto es la equis (fija el rival y el aviso se va). */}
                {/* 27/11/2026 (análisis y marketing, ronda 11): la contradicción, como pregunta con sus dos respuestas a la vista. */}
                <p className="min-w-0 flex-1 text-[13px] leading-snug text-white/75">
                  <b className="text-white">¿De quién son estos cortes?</b> El vídeo es de {rivalEnConflicto.nombre} y se están guardando con {rival.nombre}.
                </p>
                <Button tone="primary" onClick={() => cambiaUrl("equipo", rivalEnConflicto.clave)} title={`Fijar ${rivalEnConflicto.nombre} como rival de estos vídeos`}>
                  Son de {rivalEnConflicto.nombre}
                </Button>
                <button
                  type="button"
                  onClick={() => cambiaUrl("equipo", rival.clave)}
                  title={`Seguir con ${rival.nombre} y quitar el aviso`}
                  className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-xl border border-white/15 px-3 text-[13px] font-medium text-white/80 transition hover:bg-white/[0.06] hover:text-white"
                >
                  <X size={14} aria-hidden />
                  Siguen con {rival.nombre}
                </button>
              </div>
            ) : null}

            {/* Sesión que quedó a medias (FASE 19). */}
            {/*
            | En una sola línea (10/10/2026): salía casi cada vez que se abría
            | la pantalla —toda sesión con cortes está «abierta»— y, con título,
            | párrafo y dos botones, empujaba el vídeo media pantalla abajo.
            */}
            {avisoSesion && sesion.sesion.abierta && clips.length > 0 && (
              /* 29/10/2026: en el móvil el texto va a todo el ancho y los botones debajo, en fila. */
              /* 17/12/2026 (estilo visual común, jueces de partido): de franja beis a todo el ancho a una fila con Pastilla de estado; la nota de «dar por terminada» va al title. Un solo botón oro: éste con el vídeo abierto; sin él, «Reabrir el último vídeo». */
              <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2">
                <Pastilla color={ESTADO.medio} titulo="Darla por terminada no borra ningún corte">
                  Sesión abierta{rival && !claveRivalPropio ? ` · ${rival.nombre}` : ""}
                </Pastilla>
                {/* Oro sólo con el vídeo abierto: sin él, el botón principal es «Reabrir el último vídeo» del reproductor. */}
                <Button tone={src ? "primary" : "ghost"} onClick={() => setAvisoSesion(false)}>
                  Seguir codificando
                </Button>
                <button
                  type="button"
                  onClick={() => {
                    sesion.cierra();
                    setAvisoSesion(false);
                  }}
                  title="Darla por terminada no borra ningún corte"
                  className="inline-flex min-h-9 items-center rounded-lg px-2 text-[12px] font-medium text-white/60 underline-offset-2 transition hover:text-white hover:underline"
                >
                  Dar por terminada
                </button>
              </div>
            )}

            {/* 27/11/2026 (ronda 9, los tres jueces): lo codificado de un vistazo,
                antes del vídeo y de la tabla: cortes por categoría y por jugador. */}
            <ResumenCortes clips={sesion.sesion.clips} categorias={config.categorias} hayVideo={Boolean(src)} primerVideo={videosSesion[0]?.nombre} />

            {/* 02/01/2027: desde «Ver lo nuevo», dónde está lo nuevo de la pizarra. Con la pizarra abierta, el ancla la lleva su barra. */}
            {novedadPizarra && pizarraEditando === null ? (
              <div
                id={novedadPizarra}
                className="mt-4 flex min-w-0 scroll-mt-24 flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-[#C8A96B]/35 bg-[#C8A96B]/[0.08] px-3.5 py-2"
              >
                <p className="min-w-0 flex-1 text-[13px] leading-snug text-white/75">
                  {novedadPizarra === ANCLA_RELLENO ? (
                    <>
                      <b className="text-white">Relleno de zonas: sombra, rayado, borde o foco.</b>{" "}
                      {src && !videoRoto
                        ? "Abre la pizarra y marca una zona: se elige en la barra de abajo (en el móvil, en «Más ajustes»)."
                        : "Se pinta sobre el vídeo: abre uno aquí debajo, pulsa «Pizarra» y marca una zona (tecla Z)."}
                    </>
                  ) : (
                    <>
                      <b className="text-white">Cuadrícula en el césped.</b>{" "}
                      {src && !videoRoto
                        ? "Abre la pizarra y pincha las cuatro esquinas de un trozo de campo."
                        : "Se pinta sobre el vídeo: abre uno aquí debajo y pulsa «Pizarra» (tecla G, grupo de zonas)."}
                    </>
                  )}
                </p>
                {src && !videoRoto ? (
                  <Button icon={Grid3x3} onClick={abrePizarra}>
                    Abrir la pizarra
                  </Button>
                ) : null}
              </div>
            ) : null}

            {/* ========================= EL TABLERO ===================== */}

            <div
              className={`mt-5 grid min-w-0 gap-4 ${
                visor.aLoAncho ? "" : "xl:grid-cols-[minmax(0,1fr)_380px]"
              }`}
            >
              {/* ------------------------- IZQUIERDA ------------------- */}

              <div className="min-w-0 space-y-4">
                {/*
                | `touch-action: pan-y` y no `none`: el arrastre horizontal es
                | de la lanzadera, pero el vertical se le deja al teléfono para
                | que se pueda bajar la página. El vídeo ocupa media pantalla en
                | un móvil, y sin esto no habría forma de llegar a la lista de
                | clips. El rebobinado —que va en vertical— se queda entonces
                | para el ratón y el mousepad, que es donde se ha pedido.
                */}
                {/*
                | El tamaño va en el marco y no en el `<video>`: la pizarra se
                | ancla a la esquina del marco, y los dos tienen que medir lo
                | mismo. A pantalla completa no hay tope: manda la pantalla.
                */}
                {/* 27/12/2026 (fútbol): con vídeo o con algún corte, «Qué cortar» no desaparece mientras el primer encargo no esté hecho: una línea plegada encima del reproductor. */}
                {!enPantallaCompleta && ambito === "rival" && listaQueCortar && !encargoHecho && !(rotoSinCortes && !listaGuardada) && (src || sesion.sesion.clips.length > 0 || listaGuardada) ? (
                  <details className="group min-w-0 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
                    <summary className="flex min-h-9 cursor-pointer list-none items-center gap-2 text-[13px] text-white/80 [&::-webkit-details-marker]:hidden">
                      <ListVideo size={14} className="shrink-0 text-[#C8A96B]" aria-hidden />
                      <span className="min-w-0 flex-1 break-words">
                        <b className="text-white">Qué cortar:</b> {resumenQueCortar} · cómo le marcan · balón parado
                      </span>
                      <span className="shrink-0 text-[11px] text-white/50 group-open:hidden">Ver</span>
                      <span className="hidden shrink-0 text-[11px] text-white/50 group-open:inline">Plegar</span>
                    </summary>
                    <div className="mt-2">{listaQueCortar}</div>
                  </details>
                ) : null}
                <div
                  ref={marcoDeLaPantalla}
                  style={{
                    touchAction: "pan-y",
                    maxWidth: enPantallaCompleta || !src ? undefined : visor.anchoMaximo,
                  }}
                  /*
                  | En el teléfono el vídeo se queda arriba al bajar: la lista
                  | de cortes, los marcadores y la matriz están debajo, y sin
                  | esto se pulsaba un corte sin ver qué se reproducía.
                  */
                  /*
                  | 31/10/2026: en el teléfono, de borde a borde. El margen de
                  | la página le quitaba 32 px a un vídeo que ya va justo, y el
                  | tamaño del visor no pinta nada en 390 px: manda el ancho.
                  */
                  className={`relative mx-auto min-w-0 ${
                    enPantallaCompleta
                      ? "overflow-hidden rounded-none border-0 bg-black"
                      : videoRoto
                        ? /* 28/12/2026 (jueces de marketing): roto, una franja de unos 120 px en el flujo, sin fondo negro ni pegada arriba en el móvil (el borde va en la franja: debajo puede ir el panel de sin vídeo). */
                          ""
                      : src
                        ? "overflow-hidden rounded-2xl border border-white/10 bg-black max-sm:sticky max-sm:top-0 max-sm:z-30 max-sm:-mx-4 max-sm:max-w-none! max-sm:rounded-none max-sm:border-x-0 max-sm:shadow-[0_12px_24px_rgba(0,0,0,0.45)]"
                        : /* 25/12/2026 (ronda 2): sin vídeo, el sitio del reproductor es el panel para elegirlo (colores del tema: se lee en modo día). */
                          ""
                  }`}
                >
                  {/*
                  | El <video> se monta SIEMPRE, también antes de elegir el
                  | partido: si sólo apareciera al haber fuente, el reloj y la
                  | línea de tiempo se armarían con la etiqueta todavía sin
                  | crear y se quedarían a cero para siempre. El aviso de
                  | «elige el vídeo» va encima, no en su lugar.
                  */}
                  {/*
                  | El vídeo mide **lo mismo que este contenedor**, también a
                  | pantalla completa, y por eso no lleva `object-contain` ni
                  | se centra: el lienzo de la pizarra se ancla a la esquina
                  | del contenedor, así que en cuanto la imagen deja de empezar
                  | ahí, los dibujos se despegan de lo que señalan. Centrarlo
                  | en una pantalla de 16:10 los movería medio dedo hacia
                  | arriba. Con `w-full` y 16:9 la imagen es la mayor que cabe
                  | por ancho, que en una pantalla de 16:9 es la pantalla
                  | entera; en una más alta queda una banda negra abajo.
                  */}
                  <video
                    ref={montaVideo}
                    src={src || undefined}
                    /* A pantalla completa el vídeo ocupa todo el alto y
                       deja su ancho a la columna de cortes. La imagen va
                       centrada dentro con `contain`: la pizarra mide el
                       rectángulo de imagen (useEncaje), así que no se despega.
                       De pie (31/10/2026) la lista es una hoja abajo: el
                       vídeo se queda con el 55 % de arriba y todo el ancho.
                       Los 320 px son ANCHO_PANEL_COMPLETA. */
                    /* Sin fuente sigue montado (el reloj se arma con él), pero oculto: en su sitio va el panel para elegir el vídeo. */
                    className={`${src && !videoRoto ? "aspect-video" : "hidden"} w-full bg-black ${
                      enPantallaCompleta && src
                        ? `h-full ${panelCompleta ? "landscape:w-[calc(100%-320px)] portrait:h-[55%]" : ""}`
                        : ""
                    }`}
                    style={
                      enPantallaCompleta && src
                        ? { objectFit: "contain" }
                        : undefined
                    }
                    preload="metadata"
                    playsInline
                    onLoadedMetadata={() => setCargaVideo((c) => ({ src, intento: c.intento, estado: "listo" }))}
                    onError={() => {
                      if (src) setCargaVideo((c) => ({ src, intento: c.intento, estado: "error" }));
                    }}
                  />

                  {/* 27/12/2026 (jueces): mientras abre, el nombre y «Abriendo el vídeo…»; si no se abre, la salida en el propio recuadro. */}
                  {src && estadoCarga === "cargando" && (
                    <div role="status" aria-live="polite" className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-black/80 p-4 text-center">
                      {nombreFuente ? <span className="max-w-full break-words text-[13px] font-semibold text-white/90">{nombreFuente}</span> : null}
                      <span className="inline-flex items-center gap-2 text-[13px] text-white/75">
                        <span aria-hidden className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/25 border-t-[#C8A96B] motion-reduce:animate-none" />
                        Abriendo el vídeo…
                      </span>
                    </div>
                  )}
                  {/*
                  | 28/12/2026 (jueces de fútbol y marketing): el vídeo que no se abre
                  | ya no deja un recuadro negro de media pantalla: una franja de unos
                  | 120 px con su nombre, «Volver a abrir» y «Elegir otro», para que
                  | los cortes se vean sin bajar.
                  */}
                  {src && videoRoto && (
                    <div role="alert" className={`flex min-h-[120px] min-w-0 flex-col justify-center gap-2 rounded-2xl border border-amber-400/35 bg-amber-400/[0.06] p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-4 ${rotoSinCortes ? "mb-3" : ""}`}>
                      <div className="min-w-0">
                        <p className="text-[14px] font-semibold text-white">Este vídeo no se abre</p>
                        {nombreFuente ? <p className="mt-0.5 line-clamp-2 break-words text-[12px] text-white/65" title={sesion.sesion.fuente?.nombre}>{nombreFuente}</p> : null}
                        {/* 28/12/2026 (ronda 3, marketing): sin vídeo, lo que ya hay de ellos a un toque. */}
                        {ambito === "rival" && nombreRival ? (
                          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
                            <Link href={urlGolesDelEquipo(nombreRival)} className="font-semibold text-[#C8A96B] hover:underline">Sus goles ›</Link>
                            <Link
                              href={admin && urlClipsDelRival ? urlClipsDelRival : `/scout-rival-individual?equipo=${encodeURIComponent(nombreRival)}`}
                              className="font-semibold text-[#C8A96B] hover:underline"
                            >
                              {admin && urlClipsDelRival ? "Clips de sus jugadores ›" : "Sus jugadores en vídeo ›"}
                            </Link>
                          </p>
                        ) : null}
                      </div>
                      <span className="flex shrink-0 flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            /* Sin cortes, las fuentes ya están debajo (panel de sin vídeo): sólo se baja hasta ellas. */
                            if (!rotoSinCortes) setCambiandoVideo(true);
                            window.setTimeout(() => document.getElementById("coding-el-video")?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
                          }}
                          className="inline-flex min-h-10 items-center rounded-lg bg-[#C8A96B] px-3 text-[13px] font-semibold text-[#0B0F14] hover:brightness-110"
                        >
                          Elegir otro
                        </button>
                        <button type="button" onClick={reabreVideo} className="inline-flex min-h-10 items-center rounded-lg border border-white/25 px-3 text-[13px] font-semibold text-white/90 hover:text-white">
                          Volver a abrir
                        </button>
                      </span>
                    </div>
                  )}

                  {/*
                  | 02/11/2026: el corte en marcha se ve EN el vídeo —marco rojo y
                  | piloto que late, como una cámara grabando—, y al cerrarlo el
                  | vídeo destella en oro. Sin animación si el sistema la pide fuera.
                  */}
                  {src && inicioMs !== null && (
                    <div aria-live="polite" className="cdg-rec-marco pointer-events-none absolute inset-0 z-20">
                      <span className="absolute left-3 top-3 flex items-center gap-2 rounded-full bg-black/75 px-3 py-1.5 text-[12px] font-semibold text-white shadow-lg backdrop-blur">
                        <span aria-hidden className="cdg-piloto h-2.5 w-2.5 rounded-full bg-red-500" />
                        <span className="tracking-[0.18em]">REC</span>
                        <span className="font-mono tabular-nums text-white/80">
                          {formateaMs(Math.max(0, estado.tiempoMs - inicioMs))}
                        </span>
                        {(sujeto || categoriaElegida) && (
                          <span className="flex max-w-[40vw] items-center gap-1.5 truncate border-l border-white/20 pl-2 font-medium text-white/85">
                            {categoriaElegida && (
                              <span
                                aria-hidden
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: categoriaElegida.color }}
                              />
                            )}
                            <span className="truncate">
                              {[sujeto?.nombre, categoriaElegida?.nombre].filter(Boolean).join(" · ")}
                            </span>
                          </span>
                        )}
                      </span>
                    </div>
                  )}

                  {src && ultimoMarcado && (
                    <div
                      key={ultimoMarcado.id}
                      aria-hidden
                      className="cdg-destello pointer-events-none absolute inset-0 z-20"
                    />
                  )}

                  {/*
                  | La pizarra va **dentro** de este contenedor y no debajo del
                  | vídeo: se coloca sola sobre el rectángulo de imagen, y es
                  | este mismo `div` el que se pone a pantalla completa cuando
                  | se enseña el análisis en la sala.
                  */}
                  {/*
                  | 25/12/2026: Análisis visual (Laboratorio, sólo admin). Su lienzo va
                  | ANTES que la pizarra para que lo dibujado quede encima; los mandos
                  | salen por portal al hueco de debajo del vídeo. `key` = la fuente:
                  | otro vídeo, otra calibración.
                  */}
                  {src && admin && !videoRoto ? <AnalisisVisual key={src} video={elemento} fuente={src} panel={hostAnalisisVisual} /> : null}

                  {src && !videoRoto && (
                    <PizarraVideo
                      video={elemento}
                      escenas={escenasEnPantalla}
                      todas={escenas}
                      editando={pizarraEditando}
                      alEditar={cambiaPizarraEditando}
                      alCambiar={guardaEscena}
                      alBorrar={borraPizarra}
                      alPintar={abrePizarra}
                      visible={pizarraVisible}
                    />
                  )}

                  {enPantallaCompleta && selectorDeMarca}

                  {/* Pasar y ordenar los cortes sin salir de la pantalla completa. */}
                  {enPantallaCompleta && src && (
                    <PanelPantallaCompleta
                      marcado={{
                        inicioMs,
                        tiempoMs: estado.tiempoMs,
                        sujeto: sujeto?.nombre ?? null,
                        categoria: categoriaElegida ? { nombre: categoriaElegida.nombre, color: categoriaElegida.color } : null,
                        formatea: formateaMs,
                        alInicio: marcaInicio,
                        alFinal: marcaFinal,
                        alCancelar: () => setInicioMs(null),
                        alElegir: () => setEligiendoMarca(true),
                      }}
                      pintando={pizarraEditando !== null}
                      abierto={panelCompleta}
                      alAbrir={setPanelCompleta}
                      clips={clipsDeLaLista}
                      categorias={config.categorias}
                      seleccionado={seleccionado}
                      reproduciendo={reproductor.estado.reproduciendo}
                      alReproducir={reproduceDeCualquierVideo}
                      alAlternar={reproductor.alterna}
                      alSaltar={reproductor.mueve}
                      alMover={(id, destinoId, donde) =>
                        listaGuardada
                          ? sesion.mueveEnLista(listaGuardada.id, id, destinoId, donde)
                          : sesion.mueveClipA(id, destinoId, donde)
                      }
                    />
                  )}

                  {/*
                  | El hueco negro se puede pulsar: lleva al panel «El vídeo»,
                  | que en un ordenador está al lado pero en un teléfono cae
                  | DEBAJO, fuera de la vista. Antes era un texto quieto y no
                  | se sabía por dónde se elegía el vídeo.
                  */}
                  {/*
                  | 14/12/2026 (jueces, tercera vuelta): con la sesión ya empezada, la
                  | acción principal es «Reabrir el último vídeo» (el del último corte),
                  | en una franja baja; «Elegir otro» queda al lado, en pequeño.
                  */}
                  {/*
                  | 25/12/2026 (ronda 2 de los jueces: tres entradas para lo mismo —la
                  | franja negra «Elegir vídeo», el paso 1 y el panel «El vídeo»—):
                  | queda UNA, este panel en el sitio del reproductor, con las fuentes,
                  | «Reabrir el último vídeo», a quién se corta y lo ya cortado.
                  */}
                  {/*
                  | 25/12/2026 (ronda 3 de los jueces): «Qué cortar de <rival>» es lo que
                  | decide el trabajo; va ENCIMA de «El vídeo de <rival>», en escritorio y
                  | en el móvil (antes quedaba debajo de carpeta, listas y enlace).
                  */}
                  {(!src ? sesion.sesion.clips.length === 0 : rotoSinCortes) && !enPantallaCompleta && !listaGuardada && ambito === "rival" && nombreRival ? (
                    <div className="mb-3 min-w-0">
                    <Panel title={`Qué cortar de ${nombreRival}`} subtitle="Tres encargos sacados de lo que ya tiene la plataforma" icon={ListVideo}>
                      {listaQueCortar}
                    </Panel>
                    </div>
                  ) : null}
                  {(!src || rotoSinCortes) && !enPantallaCompleta && (
                    <div id="coding-el-video" className="scroll-mt-24">
                    <PanelSinVideo
                      titulo={
                        ambito === "rival" && nombreRival
                          ? `El vídeo de ${nombreRival}`
                          : equipoDelSelector
                            ? `El vídeo del partido contra ${equipoDelSelector}`
                            : "El vídeo del partido"
                      }
                      equipo={ambito === "rival" ? nombreRival : ""}
                      elegido={elegidoAntes}
                      onQuitarElegido={() => {
                        setSujetoActivo(null);
                        setFiltroSujeto(null);
                      }}
                      reabrir={reabrirUltimo}
                      selector={
                        <SelectorFuente
                          fuente={sesion.sesion.fuente}
                          videos={videosSesion}
                          equipo={equipoDelSelector}
                          /* Elegidos a mano: entran siempre con su corte completo. */
                          onElegir={(elegidos) => abreVideos(elegidos)}
                        />
                      }
                      cortado={ambito === "rival" ? cortadoPorJugador : []}
                      onFiltra={(id) => {
                        setListaActiva(null);
                        setFiltroSujeto(id);
                      }}
                      aQuien={aQuienCortar}
                      onElige={eligeSujeto}
                    />
                    </div>
                  )}

                  {/*
                  | La salida, dentro del marco.
                  |
                  | La barra de mandos se queda fuera al agrandar —es hermana
                  | de este `div`, no hija—, así que el botón con el que se
                  | entró desaparece de la vista. En un portátil quedaba el
                  | Escape; en la tablet, que es donde más se usa esto, no hay
                  | tecla Escape y no habría forma de volver.
                  */}
                  {/*
                  | El tirador para agrandar o encoger arrastrando. Se quita
                  | mientras se pinta, que la esquina también es campo.
                  */}
                  {src && !enPantallaCompleta && pizarraEditando === null && (
                    <button
                      type="button"
                      aria-label="Arrastra para cambiar el tamaño del vídeo"
                      title="Arrastra para agrandar o encoger el vídeo · doble clic: todo el ancho"
                      onPointerDown={alBajarTirador}
                      onPointerMove={alMoverTirador}
                      onPointerUp={alSoltarTirador}
                      onPointerCancel={alSoltarTirador}
                      onDoubleClick={() => ponTamañoVisor(VISOR_MAXIMO)}
                      style={{ touchAction: "none" }}
                      className="absolute bottom-1.5 right-1.5 z-20 flex h-7 w-7 cursor-nwse-resize max-sm:hidden pointer-coarse:h-10 pointer-coarse:w-10 items-center justify-center rounded-md border border-white/15 bg-black/60 text-white/60 opacity-60 backdrop-blur transition hover:opacity-100"
                    >
                      <MoveDiagonal2 size={14} />
                    </button>
                  )}

                  {enPantallaCompleta && (
                    <button
                      type="button"
                      onClick={() => alternaPantalla()}
                      title="Volver al tamaño normal"
                      className="absolute right-3 top-3 z-20 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/70 px-3 py-1.5 text-xs font-semibold text-white/85 backdrop-blur transition hover:bg-black/85 pointer-coarse:min-h-10 pointer-coarse:px-4"
                    >
                      <Minimize2 size={14} />
                      Salir
                    </button>
                  )}

                  {/*
                  | LA LANZADERA — lo que se ve mientras se arrastra.
                  |
                  | Va en el centro y grande a propósito: el gesto se hace
                  | mirando la imagen, así que el número tiene que leerse sin
                  | apartar la vista. Desaparece al soltar, como el de
                  | QuickTime.
                  */}
                  {lanzadera.activa && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <span className="flex items-center gap-3 rounded-2xl border border-[#C8A96B]/40 bg-black/70 px-5 py-3 text-2xl font-semibold tabular-nums text-[#C8A96B] backdrop-blur">
                        {lanzadera.atras && "◀"}
                        {lanzadera.velocidad}x

                        <span className="text-xs font-normal uppercase tracking-[0.2em] text-white/45">
                          {lanzadera.atras
                            ? "rebobinando"
                            : lanzadera.velocidad < 1
                              ? "cámara lenta"
                              : lanzadera.velocidad > 1
                                ? "rápido"
                                : "normal"}
                        </span>
                      </span>
                    </div>
                  )}
                </div>


                {/* 16/11/2026 (expertos, ronda 18): las teclas de marcar, siempre a la vista bajo el vídeo. */}
                {/* 27/12/2026 (jueces): en pantallas táctiles no hay teclado; la fila se oculta y «Marcar inicio» queda más cerca del vídeo. */}
                {/* 28/12/2026 (ronda 3): fuera también a 390 px y con el vídeo roto. */}
                {src && !videoRoto ? (
                  <p className="flex flex-wrap pointer-coarse:hidden max-sm:hidden items-center gap-x-3 gap-y-1 px-1 text-[11px] text-white/60" aria-label="Teclas para marcar">
                    {[
                      ["I", "inicio"],
                      ["O", "cierre"],
                      ["Intro", "un toque"],
                      ["Espacio", "reproducir o parar"],
                      ["J / L", "velocidad"],
                    ].map(([k, q]) => (
                      <span key={k} className="inline-flex items-center gap-1">
                        <kbd className="rounded border border-white/20 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[11px] text-white/85">{k}</kbd>
                        {q}
                      </span>
                    ))}
                  </p>
                ) : null}

                {/*
                | LOS VÍDEOS DE LA SESIÓN
                |
                | Sólo aparece cuando hay más de uno: con un partido de una
                | sola cámara sería una fila vacía de sitio. Cada uno dice
                | cuántos cortes lleva, porque es lo que distingue «la parte
                | que ya está codificada» de la que falta.
                |
                | Un vídeo abierto del disco no sobrevive a una recarga —el
                | navegador no guarda el permiso—, así que ahí se avisa y el
                | toque lleva a volver a abrirlo en vez de dejar la pantalla en
                | negro sin explicar por qué.
                */}
                {/*
                | 06/12/2026 (expertos, 2.ª vuelta, marketing): sin vídeo abierto,
                | lo ya hecho va a la vista como lista —quién, qué acción, cuántos
                | cortes y «Ver»— en vez de una fila de chips que en el móvil se
                | cortaba al segundo. Con un vídeo delante vuelve la fila.
                */}
                {!src && videosSesion.length > 0 && (
                  <Panel
                    title={ambito === "rival" && nombreRival ? `Lo ya hecho de ${nombreRival}` : "Los vídeos de esta sesión"}
                    subtitle={`${videosHechos.conCortes > 0 && videosHechos.conCortes < videosHechos.lista.length ? `${videosHechos.conCortes} con cortes de ${videosHechos.lista.length} vídeos` : `${videosHechos.lista.length} ${videosHechos.lista.length === 1 ? "vídeo" : "vídeos"}`} · del último corte al primero · ▷ lo abre donde lo dejaste`}
                    icon={ListVideo}
                  >
                    <ul className="grid min-w-0 gap-1.5 sm:grid-cols-2">
                      {videosHechos.lista
                        .filter((_, i) => verTodosVideos || i < Math.max(6, videosHechos.conCortes))
                        .map((video) => {
                          const cuantos = clipsPorFuente.get(video.nombre) ?? 0;
                          const listo = video.tipo !== "local" || Boolean(srcPorVideo[video.nombre]);
                          const partes = parteNombreVideo(nombreDeVideo(video.nombre), [
                            ...config.categorias.map((una) => una.nombre),
                            ...config.comportamientos.map((uno) => uno.nombre),
                          ]);
                          return (
                            /* 17/12/2026 (estilo visual común, fútbol): la fila entera abre el vídeo; el «Ver/Reabrir» oro de cada una pasa a un ▷ neutro (un solo botón oro por pantalla). */
                            <li key={video.nombre} className="min-w-0">
                              <button
                                type="button"
                                onClick={() => {
                                  if (!listo) {
                                    setCambiandoVideo(true);
                                    toast("Vuelve a abrir ese vídeo", {
                                      description: "Es un fichero del ordenador y el navegador no guarda el permiso al recargar. Sus cortes siguen aquí.",
                                    });
                                    return;
                                  }
                                  miraVideo(video);
                                }}
                                title={listo ? `Ver ${video.nombre}` : `${video.nombre}: hay que volver a abrirlo`}
                                className="group flex w-full min-w-0 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2 text-left transition hover:border-[#C8A96B]/45 hover:bg-white/[0.06]"
                              >
                                <span className="flex min-w-0 flex-1 flex-col leading-tight">
                                  <span className="line-clamp-2 text-[13px] text-white/90 [overflow-wrap:anywhere]">{partes.titulo}</span>
                                  {partes.chips.length > 0 ? <span className="text-[11px] text-white/55 [overflow-wrap:anywhere]">{partes.chips.join(" · ")}</span> : null}
                                </span>
                                {cuantos > 0 ? <span className="shrink-0 font-mono text-[13px] font-semibold tabular-nums text-white" title={`${cuantos} ${cuantos === 1 ? "corte" : "cortes"}`}>{cuantos}</span> : null}
                                <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/15 text-white/70 transition group-hover:border-[#C8A96B]/60 group-hover:text-white" aria-hidden>
                                  <Play size={13} />
                                </span>
                                <span className="sr-only">{listo ? "Ver" : "Reabrir"}</span>
                              </button>
                            </li>
                          );
                        })}
                    </ul>
                    {videosHechos.lista.length > Math.max(6, videosHechos.conCortes) ? (
                      <div className="mt-2">
                        <Button onClick={() => setVerTodosVideos((v) => !v)}>{verTodosVideos ? "Ver menos" : `Ver los ${videosHechos.lista.length}`}</Button>
                      </div>
                    ) : null}
                  </Panel>
                )}

                {src && videosSesion.length > 1 && (
                  <div className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-2.5">
                    {/* 29/10/2026: en el móvil, una sola fila que se desliza; apilados eran
                        seis renglones y los mandos quedaban fuera de la primera pantalla. */}
                    <div className="flex min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto pr-6 [scrollbar-width:thin] max-sm:[mask-image:linear-gradient(to_right,black_calc(100%-32px),transparent)] sm:flex-wrap sm:overflow-visible sm:pr-0 [&>*]:shrink-0 sm:[&>*]:shrink">
                      <span className="px-1 text-[10px] uppercase tracking-[0.16em] text-white/35">
                        Vídeos
                      </span>

                      {videosEnOrden
                        .filter(
                          (video, i) =>
                            verTodosVideos ||
                            videosEnOrden.length <= 6 ||
                            i < 6 ||
                            mismaFuente(video, sesion.sesion.fuente),
                        )
                        .map((video) => {
                        const activo = mismaFuente(video, sesion.sesion.fuente);

                        const cuantos = clipsPorFuente.get(video.nombre) ?? 0;

                        const listo =
                          video.tipo !== "local" ||
                          Boolean(srcPorVideo[video.nombre]);

                        return (
                          <span
                            key={video.nombre}
                            className={`flex min-w-0 items-center rounded-full border transition ${
                              activo
                                ? "border-[#C8A96B]/60 bg-[#C8A96B]/[0.12]"
                                : "border-white/10 bg-white/[0.03] hover:border-white/25"
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                if (!listo) {
                                  setCambiandoVideo(true);

                                  toast("Vuelve a abrir ese vídeo", {
                                    description:
                                      "Es un fichero del ordenador y el navegador no guarda el permiso al recargar. Sus cortes siguen aquí.",
                                  });

                                  return;
                                }

                                miraVideo(video);
                              }}
                              data-video={video.nombre}
                              title={`${video.nombre} · ${cuantos} corte${
                                cuantos === 1 ? "" : "s"
                              }${listo ? "" : " · hay que volver a abrirlo"}`}
                              className="flex min-w-0 items-center gap-1.5 py-1 pl-2.5 pr-1.5"
                            >
                              <Video
                                size={11}
                                className={
                                  activo ? "text-[#C8A96B]" : "text-white/35"
                                }
                              />

                              {(() => {
                                const partes = parteNombreVideo(
                                  nombreDeVideo(video.nombre),
                                  [
                                    ...config.categorias.map((una) => una.nombre),
                                    ...config.comportamientos.map((uno) => uno.nombre),
                                  ],
                                );

                                return (
                                  /* 05/12/2026 (jueces, marketing): el nombre entero en dos líneas, no «4-J. Jorge 1 contra 1 y d…». */
                                  <span className="flex min-w-0 max-w-[220px] flex-col text-left leading-tight">
                                    <span
                                      className={`line-clamp-2 text-[11.5px] [overflow-wrap:anywhere] ${
                                        activo ? "text-white" : "text-white/70"
                                      } ${listo ? "" : "italic"}`}
                                    >
                                      {partes.titulo}
                                    </span>
                                    {partes.chips.length > 0 && (
                                      <span className="text-[11px] text-white/40 [overflow-wrap:anywhere]">
                                        {partes.chips.join(" · ")}
                                      </span>
                                    )}
                                  </span>
                                );
                              })()}

                              {/* 07/11/2026: tachado se leía como descartado; es
                                  un fichero que hay que volver a abrir.
                                  10/11/2026: el rótulo sólo en el vídeo
                                  abierto; los demás, en cursiva y con el
                                  motivo en el título. */}
                              {!listo && activo && (
                                <span className="shrink-0 rounded bg-white/10 px-1 text-[11px] uppercase tracking-wide text-white/55">
                                  reabrir
                                </span>
                              )}

                              {cuantos > 0 && (
                                <span className="shrink-0 text-[10px] tabular-nums text-white/40">
                                  {cuantos}
                                </span>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                if (cuantos > 0) {
                                  toast.error("Ese vídeo tiene cortes dentro", {
                                    description: `${cuantos} corte${
                                      cuantos === 1 ? "" : "s"
                                    } se perderían. Bórralos primero si de verdad lo quieres fuera.`,
                                  });

                                  return;
                                }

                                quitaVideo(video);
                              }}
                              title="Quitar este vídeo de la sesión"
                              aria-label={`Quitar ${video.nombre}`}
                              className="rounded-full px-1.5 py-1 text-white/25 transition hover:text-white"
                            >
                              <X size={11} />
                            </button>
                          </span>
                        );
                      })}

                      {videosEnOrden.length > 6 && (
                        <Button onClick={() => setVerTodosVideos((v) => !v)}>
                          {verTodosVideos ? "Ver menos" : `${videosEnOrden.length} vídeos · ver todos`}
                        </Button>
                      )}

                      <Button
                        icon={Plus}
                        onClick={() => setCambiandoVideo(true)}
                        title="Abrir más vídeos en esta sesión"
                      >
                        Añadir
                      </Button>
                    </div>
                  </div>
                )}

                {/* Mandos y estado del coding. 16/11/2026 (expertos): sin vídeo
                    no sale; los mandos apagados, la barra de marcar y la línea de
                    tiempo vacía («00:00.000 · 0 cortes») eran ruido. El <video>
                    sigue montado arriba, que es lo que importa al reloj. */}
                {/* 28/12/2026 (ronda 3, los tres jueces): con el vídeo roto, ni transporte ni velocidades ni marcar ni línea de tiempo (todo apagado ocupaba medio panel). */}
                {src && !videoRoto ? (
                <div className="siempre-oscuro cdg-consola min-w-0 rounded-2xl border p-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      icon={estado.reproduciendo ? Pause : Play}
                      onClick={reproductor.alterna}
                      disabled={videoRoto}
                      title={videoRoto ? "El vídeo no se abre" : undefined}
                    >
                      {/* 16/11/2026: en español y sin abreviar (expertos). */}
                      {estado.reproduciendo ? "Pausa" : "Reproducir"}
                    </Button>

                    <Button
                      icon={SkipBack}
                      onClick={() => reproductor.fotograma(-1)}
                      disabled={videoRoto}
                      title="Un fotograma atrás · tecla ← (⇧← diez)"
                    >
                      Fotograma ‹
                    </Button>

                    <Button
                      icon={SkipForward}
                      onClick={() => reproductor.fotograma(1)}
                      disabled={videoRoto}
                      title="Un fotograma adelante · tecla → (⇧→ diez)"
                    >
                      Fotograma ›
                    </Button>

                    <span className="mx-1 font-mono text-sm tabular-nums text-white">
                      {formateaMs(estado.tiempoMs)}
                    </span>

                    <span
                      title={
                        estado.extra > 0
                          ? "El navegador no pasa de ×16: lo que falta se adelanta a saltos"
                          : undefined
                      }
                      /* 28/12/2026 (ronda 3, análisis): en el móvil la velocidad la dice su único menú. */
                      className="rounded-full border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-2 py-0.5 text-[11px] tabular-nums text-[#C8A96B] max-sm:hidden"
                    >
                      {velocidadEnTexto(estado.velocidad)}{estado.extra > 0 ? " ·turbo" : ""}
                    </span>

                    <Button
                      icon={PenTool}
                      onClick={abrePizarra}
                      disabled={!src}
                      title="Pintar sobre el fotograma: focos, flechas, mover jugadores…"
                    >
                      Pizarra
                    </Button>

                    {hayPantallaCompleta && (
                      <Button
                        icon={enPantallaCompleta ? Minimize2 : Maximize2}
                        onClick={() => alternaPantalla()}
                        disabled={!src}
                        title={
                          enPantallaCompleta
                            ? "Volver al tamaño normal (o pulsa Escape)"
                            : "La pizarra y el vídeo ocupando toda la pantalla, para enseñarlo en la sala"
                        }
                      >
                        {enPantallaCompleta ? "Salir" : "Completa"}
                      </Button>
                    )}

                    {/*
                    | EL TAMAÑO DEL VISOR. Cada uno lo deja como le va a su
                    | pantalla, y la próxima vez sigue así.
                    */}
                    {/* En el teléfono el vídeo va siempre de borde a borde:
                        el tamaño no se puede cambiar y el control sobra. */}
                    <span className="inline-flex items-center rounded-xl border border-white/10 bg-white/[0.04] max-sm:hidden">
                      <button
                        type="button"
                        onClick={() => cambiaVisor(-VISOR_PASO)}
                        title="Vídeo más pequeño"
                        aria-label="Vídeo más pequeño"
                        className="px-2 py-1.5 text-white/60 transition hover:text-white"
                      >
                        <Minus size={14} />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          ponTamañoVisor(visor.tamaño === 0 ? VISOR_MAXIMO : 0)
                        }
                        title={
                          visor.tamaño === 0
                            ? "Ajustado a la altura de la pantalla · pulsa para ocupar todo el ancho"
                            : "Ajustar el vídeo a la altura de la pantalla, con los mandos a la vista"
                        }
                        className={`inline-flex min-w-[5.5rem] items-center justify-center gap-1 border-x border-white/10 px-2 py-1.5 text-[11px] tabular-nums transition ${
                          visor.tamaño === 0
                            ? "text-[#C8A96B]"
                            : "text-white/60 hover:text-white"
                        }`}
                      >
                        <ZoomIn size={12} />
                        {visor.tamaño === 0 ? "Ajustado" : `${visor.tamaño}%`}
                      </button>

                      <button
                        type="button"
                        onClick={() => cambiaVisor(VISOR_PASO)}
                        title="Vídeo más grande"
                        aria-label="Vídeo más grande"
                        className="px-2 py-1.5 text-white/60 transition hover:text-white"
                      >
                        <Plus size={14} />
                      </button>
                    </span>

                    {/* Sólo hay paneles a la derecha en pantallas anchas. */}
                    <span className="hidden xl:inline-flex">
                      <Button
                        icon={visor.aLoAncho ? PanelRightOpen : PanelRightClose}
                        onClick={visor.alternaAncho}
                        title={
                          visor.aLoAncho
                            ? "Devolver los paneles a la derecha del vídeo"
                            : "El vídeo a todo el ancho: los paneles de la derecha pasan abajo"
                        }
                      >
                        {visor.aLoAncho ? "Paneles" : "A lo ancho"}
                      </Button>
                    </span>

                    {/* 28/12/2026 (ronda 3, marketing): sin pizarras, el botón no sale («0 pizarras» era un contador vacío). */}
                    {escenas.length > 0 ? (
                    <Button
                      icon={pizarraVisible ? Eye : EyeOff}
                      onClick={() => setPizarraVisible((valor) => !valor)}
                      title={
                        pizarraVisible
                          ? "Ocultar lo pintado mientras se reproduce"
                          : "Volver a enseñar lo pintado"
                      }
                    >
                      {/* El número solo no decía de qué era (19/10/2026). */}
                      {escenas.length}{" "}
                      {escenas.length === 1 ? "pizarra" : "pizarras"}
                    </Button>
                    ) : null}

                    {/*
                    | Los trece escalones ocupan dos filas enteras en un
                    | teléfono y empujan la barra de marcar fuera de la
                    | pantalla, que es lo que se viene a usar. Con el dedo la
                    | velocidad se cambia arrastrando sobre la imagen, así que
                    | ahí no hacen falta; en cuanto hay ancho, vuelven.
                    */}
                    {/* 16/11/2026 (fútbol, análisis): cinco velocidades fijas
                        y el resto en un menú, con coma decimal y «×». En el
                        teléfono, sólo el menú, que cabe en 390 px. */}
                    <span className="ml-auto flex flex-wrap items-center gap-1">
                      {VELOCIDADES_FIJAS.map((velocidad) => (
                        <button
                          key={velocidad}
                          type="button"
                          onClick={() => reproductor.ponVelocidad(velocidad)}
                          aria-pressed={estado.velocidad === velocidad}
                          className={`hidden rounded-md border px-1.5 py-0.5 text-[11px] tabular-nums transition sm:inline-block ${
                            estado.velocidad === velocidad
                              ? "border-[#C8A96B] bg-[#C8A96B]/10 text-[#C8A96B]"
                              : "border-white/10 text-white/55 hover:text-white"
                          }`}
                        >
                          {velocidadEnTexto(velocidad)}
                        </button>
                      ))}
{/* 27/12/2026 (jueces: «la velocidad sale dos veces»): un solo control. En el teléfono, el menú con todas;
                          con ancho, las cinco fijas y «más» con SÓLO las que no están a la vista. */}
                      {([
                        { clase: "sm:hidden", lista: VELOCIDADES },
                        { clase: "hidden sm:inline-block", lista: VELOCIDADES.filter((v) => !VELOCIDADES_FIJAS.includes(v)) },
                      ] as const).map(({ clase, lista }) => (
                      <select
                        key={clase}
                        aria-label={clase === "sm:hidden" ? "Velocidad de reproducción" : "Otras velocidades"}
                        title="Velocidad · teclas J y L para bajar y subir"
                        value={lista.includes(estado.velocidad) ? String(estado.velocidad) : ""}
                        onChange={(evento) => {
                          const valor = Number(evento.target.value);

                          if (valor > 0) reproductor.ponVelocidad(valor);

                          /* Con el foco en el menú, el teclado del coding no
                             llega (las teclas en un SELECT se ignoran). */
                          evento.currentTarget.blur();
                        }}
                        className={`${clase} rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[11px] tabular-nums text-white/70 outline-none focus:border-[#C8A96B]/50`}
                      >
                        {!lista.includes(estado.velocidad) && (
                          <option value="" className="bg-[#11161C]">
                            {clase === "sm:hidden" ? velocidadEnTexto(estado.velocidad) : "más"}
                          </option>
                        )}
                        {lista.map((velocidad) => (
                          <option key={velocidad} value={String(velocidad)} className="bg-[#11161C]">
                            {velocidadEnTexto(velocidad)}
                          </option>
                        ))}
                      </select>
                      ))}
                    </span>
                  </div>

{/*
                  | LA MARCA EN CURSO, PULSABLE.
                  |
                  | Era una tira que **contaba** lo que estaba pasando —la I, el
                  | tiempo, la O— y para hacerlo hacía falta el teclado. Ahora es
                  | lo mismo pero se puede tocar, que es lo que hace que el
                  | coding se pueda llevar a una tablet o al banquillo. El
                  | teclado sigue mandando igual: la barra sólo añade dedo.
                  */}
                  <BarraMarcado
                    inicioMs={inicioMs}
                    tiempoMs={estado.tiempoMs}
                    sujeto={
                      sujeto
                        ? { tipo: sujeto.tipo, nombre: sujeto.nombre }
                        : null
                    }
                    categoria={categoriaElegida ?? null}
                    formatea={formateaMs}
                    listo={Boolean(src) && !videoRoto}
                    onInicio={marcaInicio}
                    onFinal={marcaFinal}
                    onCancelar={() => {
                      setInicioMs(null);
                      toast.info("Marca cancelada");
                    }}
                    onDeshacer={() => {
                      if (sesion.deshacer()) toast.success("Deshecho");
                      else toast.info("No hay nada que deshacer");
                    }}
                    onElegirSujeto={() => setEligiendoMarca(true)}
                    onElegirCategoria={() => setEligiendoMarca(true)}
                    /* El último que se CERRÓ: el de número más alto, que la
                       lista va en orden de vídeo y no de creación. */
                    ultimo={
                      ultimoMarcado
                        ? {
                            nombre: ultimoMarcado.jugadorNombre,
                            /* La misma duración que enseña la lista: con márgenes. */
                            largoMs: duracionClip(ultimoMarcado),
                          }
                        : null
                    }
                    onVerUltimo={() => {
                      if (ultimoMarcado) reproduceClip(ultimoMarcado);
                    }}
                    onRehacer={() => {
                      if (sesion.rehacer()) toast.success("Rehecho");
                      else toast.info("No hay nada que rehacer");
                    }}
                    toque={{
                      antesMs: config.toqueAntesMs,
                      despuesMs: config.toqueDespuesMs,
                    }}
                    onToque={marcaToque}
                    descriptores={config.descriptores}
                    objetivo={
                      objetivoDescriptor
                        ? {
                            numero: objetivoDescriptor.numero,
                            nombre: objetivoDescriptor.jugadorNombre,
                            tags: objetivoDescriptor.tags,
                          }
                        : null
                    }
                    onDescriptor={(nombre) => {
                      if (objetivoDescriptor) {
                        sesion.alternaDescriptor(objetivoDescriptor.id, nombre);
                      }
                    }}
                  />

                  <div className="mt-3">
                    <LineaDeTiempo
                      cortesDeEsteVideo={videosSesion.length > 1}
                      src={src}
                      duracionMs={estado.duracionMs}
                      tiempoMs={estado.tiempoMs}
                      inicioPendienteMs={inicioMs}
                      clips={clips}
                      categorias={config.categorias}
                      escenas={escenas}
                      seleccionado={seleccionado}
                      resaltados={resaltados}
                      onSalta={salta}
                      onElegirClip={(id) => {
                        const clip = clips.find((uno) => uno.id === id);

                        if (clip) reproduceClip(clip);
                      }}
                      onElegirEscena={(id) => abreEscena(id, false)}
                      onMueveEscena={mueveEscena}
                    />
                  </div>
                </div>
                ) : null}

                {/* 27/12/2026 (jueces): los mandos del Análisis visual (Laboratorio) van DEBAJO de la consola de marcar y
                    de la línea de tiempo: entre el vídeo y «Marcar inicio» alejaban el botón una pantalla en el móvil. */}
                {src && admin ? <div ref={setHostAnalisisVisual} className="min-w-0 empty:hidden" /> : null}

                {/* -------------------------- MATRIZ -------------------- */}

                {/* Sólo con cortes marcados: el «Vídeo completo» no es de nadie. */}
                {/* 30/10/2026: y con alguna categoría; si no, es una columna «Sin categoría» que repite «Por jugador». */}
                {clips.some(
                  (clip) =>
                    clip.jugadorId !== SUJETO_VIDEO_COMPLETO.id &&
                    config.categorias.some((c) => c.id === clip.categoriaId),
                ) && (
                  <Panel
                    /* 05/12/2026 (jueces, análisis): la base en la cabecera, «N cortes de M»: los que entran en la matriz (con jugador y categoría) de los de la lista. */
                    title={(() => {
                      const base = verTodosEnLista ? sesion.sesion.clips.length : clips.length;
                      const enMatriz = clipsDeLaMatriz.filter((c) => c.jugadorId !== SUJETO_VIDEO_COMPLETO.id && config.categorias.some((cat) => cat.id === c.categoriaId)).length;
                      return `Matriz · ${enMatriz} ${enMatriz === 1 ? "corte" : "cortes"} de ${base}`;
                    })()}
                    subtitle="Quién por qué, agrupado por fase · pulsa un cruce y la lista, la línea de tiempo y la exportación se quedan con esos cortes"
                    icon={Grid3x3}
                    bodyClassName="p-3 sm:p-3"
                  >
                    <MatrizCoding
                      clips={clipsDeLaMatriz}
                      categorias={config.categorias}
                      descriptores={config.descriptores}
                      sujeto={filtroSujeto}
                      categoria={filtroCategoria}
                      onFiltra={(quien, que) => {
                        /* Filtrar es mirar la sesión: se sale de la lista. */
                        setListaActiva(null);
                        setFiltroSujeto(quien);
                        setFiltroCategoria(que);
                      }}
                    />
                  </Panel>
                )}

                {/* --------------------------- CLIPS --------------------- */}

                {/* 16/11/2026 (análisis, marketing): con la sesión sin un solo
                    corte, en vez de la lista vacía y «Reproducir todos»
                    apagado, un único paso guiado. */}
                {/*
                | 25/12/2026 (ronda 2 de los jueces): «Para empezar» repetía «Elegir
                | vídeo» (sus pasos están ahora en el ⓘ del panel del vídeo). En su
                | lugar, con un rival, «Qué cortar»: tres encargos con su enlace.
                */}
                {!src && sesion.sesion.clips.length === 0 && !listaGuardada ? (
                  /* Ronda 3 (25/12/2026): «Qué cortar» sube encima de «El vídeo de…» (en el sitio del reproductor). */
                  null
                ) : (
                <Panel
                  /* 27/11/2026 (jueces, ronda 10): el titular dice lo que hay, no sólo «Cortes». */
                  title={(() => {
                    const n = clipsDeLaLista.length;
                    if (n === 0) return "Cortes";
                    const enteros = clipsDeLaLista.filter((c) => c.jugadorId === SUJETO_VIDEO_COMPLETO.id).length;
                    const ms = totalCodificadoMs(clipsDeLaLista);
                    const seg = Math.round(ms / 1000);
                    const cuanto = seg < 60 ? `${seg} s` : formateaTotal(ms);
                    /* 14/12/2026 (jueces, segunda vuelta): el mismo reparto que el marcador. */
                    /* 28/12/2026 (jueces de análisis): un vídeo entero de jugador no es un corte: «0 cortes · 1 vídeo entero de jugador». */
                    /* 28/12/2026 (ronda 3, marketing): sin cortes, nada de «0 cortes». */
                    const c = n - enteros;
                    return [c ? `${c} ${c === 1 ? "corte" : "cortes"}` : "", enteros ? `${enteros} ${enteros === 1 ? "vídeo entero" : "vídeos enteros"} de jugador` : "", cuanto].filter(Boolean).join(" · ");
                  })()}
                  subtitle={
                    listaGuardada
                      ? `${clipsDeLaLista.length} ${clipsDeLaLista.length === 1 ? "corte" : "cortes"} · ${etiquetaFiltro} · en el orden de la lista`
                      : verTodosEnLista
                      ? `${clipsDeLaLista.length} de ${sesion.sesion.clips.length} · de ${videosSesion.length} vídeos · ${etiquetaFiltro} · en el orden de la lista`
                      : `${clipsFiltrados.length} de ${clips.length} · ${etiquetaFiltro} · en el orden de la lista`
                  }
                  icon={ListVideo}
                  action={
                    <div className="flex flex-wrap items-center gap-2">
                      {/* Con varios vídeos, la lista enseña los cortes de
                          todos; esto vuelve a los del que está delante. */}
                      {videosSesion.length > 1 && (
                        <Button
                          onClick={() => setListaDeTodos((valor) => !valor)}
                          title={
                            listaDeTodos
                              ? "Enseñar sólo los cortes del vídeo que está delante"
                              : "Enseñar los cortes de todos los vídeos de la sesión"
                          }
                        >
                          {listaDeTodos
                            ? "Ver sólo este vídeo"
                            : `Ver los ${videosSesion.length} vídeos`}
                        </Button>
                      )}

                      {/* Con una lista abierta los filtros no mandan, y
                          «Ordenar por tiempo» reordenaría la sesión, no ella. */}
                      {!listaGuardada && hayFiltro(filtro) && (
                        <Button icon={X} onClick={quitaFiltros}>
                          Quitar filtros
                        </Button>
                      )}

                      {/*
                      | La vuelta atrás del reordenar.
                      |
                      | Sólo aparece cuando la lista ya no está en el orden del
                      | partido: en un coding recién hecho sería un botón que no
                      | hace nada.
                      */}
                      {!listaGuardada && !ordenDePartido && (
                        <Button
                          icon={ArrowDownWideNarrow}
                          onClick={() => {
                            /* Sólo los del vídeo de delante: el orden hecho a
                               mano en los demás vídeos se respeta. */
                            sesion.ordenaClipsPorTiempo(clips.map((clip) => clip.id));
                            toast.success("Cortes en el orden del partido");
                          }}
                          title="Deshacer el orden a mano y volver al del partido"
                        >
                          Ordenar por tiempo
                        </Button>
                      )}

                      {/*
                      | Cerrar la tanda y empezar otra sobre el mismo vídeo.
                      |
                      | Un partido se codifica por bloques —un jugador, un
                      | aspecto—, y entre uno y otro había que borrar los cortes
                      | de uno en uno o cambiar de sesión y perder el vídeo
                      | abierto. Sólo aparece cuando hay algo que vaciar.
                      */}
                      {/* 10/12/2026 (marketing): con un solo corte no hay tanda que vaciar (se borra desde su fila). */}
                      {sesion.sesion.clips.length > 1 && (
                        <Button
                          icon={Eraser}
                          onClick={() => setVaciando(true)}
                          title="Vaciar los cortes y las pizarras para empezar otra tanda, dejando los vídeos puestos"
                        >
                          Vaciar y empezar otro bloque
                        </Button>
                      )}

                      {/* 16/11/2026 (fútbol): sin nada que reproducir, el botón no sale (antes, apagado). */}
                      {/* 10/12/2026 (marketing): con un solo corte, «Reproducir todos» sobra: se reproduce desde su fila. */}
                      {colaParaReproducir.length > 1 && (
                      <Button
                        icon={Play}
                        onClick={() => lanzaCola(colaParaReproducir)}
                        title={
                          verTodosEnLista
                            ? "Reproducir uno detrás de otro los cortes del vídeo que está delante (el reproductor es de un vídeo)"
                            : "Reproducir todos los cortes filtrados, uno detrás de otro"
                        }
                      >
                        {verTodosEnLista ? "Reproducir todos (este vídeo)" : "Reproducir todos"}
                      </Button>
                      )}
                    </div>
                  }
                >
                  {/*
                  | Los descriptores y etiquetas que hay, como filtro.
                  |
                  | Sólo los que de verdad llevan los clips: una fila con los
                  | nueve descriptores a cero sería ruido.
                  */}
                  {/*
                  | LAS LISTAS: montajes con nombre y su propio orden.
                  |
                  | «Guardar lo que se ve» se lleva la lista tal cual está
                  | —filtros y orden incluidos—. Con una lista abierta, la lista
                  | de abajo, la exportación y «Reproducir» son los de ella; la
                  | papelera la saca de la lista sin borrar el corte.
                  */}
                  {/*
                  | Buscar (2/11/2026): con cuarenta cortes, encontrar «el del
                  | minuto 63 de Mestre con nota de la presión» era leer la
                  | lista entera. Busca en sujeto, dorsal, nota, etiquetas y
                  | vídeo; manda sobre la lista, la cola y la exportación como
                  | cualquier otro filtro.
                  */}
                  {!listaGuardada && sesion.sesion.clips.length > 0 && (
                    <label className="mb-3 flex min-w-0 items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-3 py-1.5 focus-within:border-[#C8A96B]/60">
                      <Search size={14} className="shrink-0 text-white/45" aria-hidden />
                      <input
                        type="search"
                        value={filtroTexto}
                        onChange={(evento) => setFiltroTexto(evento.target.value)}
                        onKeyDown={(evento) => {
                          /* Esc vacía y devuelve el teclado al vídeo. */
                          if (evento.key === "Escape") {
                            setFiltroTexto("");
                            evento.currentTarget.blur();
                          }
                          /* Intro deja la búsqueda puesta y suelta el foco. */
                          if (evento.key === "Enter") evento.currentTarget.blur();
                        }}
                        aria-label="Buscar en los cortes"
                        placeholder="Buscar: jugador, dorsal, nota, etiqueta…"
                        className="min-w-0 flex-1 bg-transparent text-[12px] text-white outline-none placeholder:text-white/35"
                      />
                    </label>
                  )}

                  {(clipsDeLaLista.length > 0 || (sesion.sesion.listas ?? []).length > 0) && (
                    <div className="mb-3 flex min-w-0 flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-[10px] uppercase tracking-[0.16em] text-white/35">
                        Listas
                      </span>

                      {(sesion.sesion.listas ?? []).length > 0 && (
                        <button
                          type="button"
                          aria-pressed={!listaGuardada}
                          onClick={() => setListaActiva(null)}
                          className={`rounded-full border px-2.5 py-1 text-[11px] transition ${
                            !listaGuardada
                              ? "border-[#C8A96B] bg-[#C8A96B]/15 font-semibold text-white"
                              : "border-white/10 text-white/60 hover:text-white"
                          }`}
                        >
                          Todos los cortes
                        </button>
                      )}

                      {(sesion.sesion.listas ?? []).map((lista) => {
                        const activa = lista.id === listaActiva;

                        return (
                          <span key={lista.id} className="inline-flex items-center">
                            <button
                              type="button"
                              aria-pressed={activa}
                              onClick={() => setListaActiva(activa ? null : lista.id)}
                              className={`flex items-center gap-1.5 border px-2.5 py-1 text-[11px] transition ${
                                activa ? "rounded-l-full" : "rounded-full"
                              } ${
                                activa
                                  ? "border-[#C8A96B] bg-[#C8A96B]/15 font-semibold text-white"
                                  : "border-white/10 text-white/60 hover:text-white"
                              }`}
                            >
                              <ListVideo size={12} />
                              {lista.nombre}
                              <span className="font-mono tabular-nums text-white/40">
                                {lista.clipIds.filter((id) => sesion.sesion.clips.some((clip) => clip.id === id)).length}
                              </span>
                            </button>

                            {activa && (
                              <button
                                type="button"
                                onClick={() => {
                                  sesion.borraLista(lista.id);
                                  setListaActiva(null);
                                  toast.success(`Lista «${lista.nombre}» borrada · los cortes siguen`);
                                }}
                                aria-label={`Borrar la lista ${lista.nombre}`}
                                title="Borrar la lista (los cortes se quedan)"
                                className="rounded-r-full border border-l-0 border-[#C8A96B] px-2 py-1 text-white/50 transition hover:text-red-300"
                              >
                                <X size={12} />
                              </button>
                            )}
                          </span>
                        );
                      })}

                      {!listaGuardada &&
                        clipsDeLaLista.length > 0 &&
                        (nombrandoLista === null ? (
                          <button
                            type="button"
                            onClick={() => setNombrandoLista(etiquetaFiltro === "todo el partido" ? "" : etiquetaFiltro)}
                            title="Guardar los cortes que se ven, en este orden, como un montaje con nombre"
                            className="flex items-center gap-1.5 rounded-full border border-dashed border-white/20 px-2.5 py-1 text-[11px] text-white/60 transition hover:border-[#C8A96B]/60 hover:text-white"
                          >
                            <Plus size={12} />
                            Guardar lo que se ve ({clipsDeLaLista.length})
                          </button>
                        ) : (
                          <form
                            className="flex min-w-0 items-center gap-1.5"
                            onSubmit={(evento) => {
                              evento.preventDefault();

                              const nombre = nombrandoLista.trim();

                              if (!nombre) return;

                              const id = sesion.guardaLista(
                                nombre,
                                clipsDeLaLista.map((clip) => clip.id),
                              );

                              setNombrandoLista(null);
                              setListaActiva(id);
                              toast.success(`Lista «${nombre}» guardada con ${clipsDeLaLista.length} cortes`);
                            }}
                          >
                            <input
                              autoFocus
                              value={nombrandoLista}
                              onChange={(evento) => setNombrandoLista(evento.target.value)}
                              onKeyDown={(evento) => {
                                if (evento.key === "Escape") setNombrandoLista(null);
                              }}
                              aria-label="Nombre de la lista"
                              placeholder="Charla del martes"
                              className="w-44 min-w-0 rounded-full border border-white/15 bg-white/[0.04] px-3 py-1 text-[12px] text-white outline-none focus:border-[#C8A96B]/60"
                            />
                            <Button tone="primary" type="submit" disabled={!nombrandoLista.trim()}>
                              Guardar
                            </Button>
                            <Button onClick={() => setNombrandoLista(null)}>Cancelar</Button>
                          </form>
                        ))}

                      {listaGuardada && (
                        <span className="text-[11px] text-white/40">
                          Se exporta en este orden · la papelera la saca de la lista
                        </span>
                      )}
                    </div>
                  )}

                  {!listaGuardada && (tagsUsados.length > 0 || porRevisar > 0) && (
                    <div className="mb-3 flex min-w-0 flex-wrap items-center gap-1.5">
                      <span className="mr-1 text-[10px] uppercase tracking-[0.16em] text-white/35">
                        Filtrar
                      </span>

                      {tagsUsados.map((tag) => {
                        const activo =
                          filtroTag?.toLowerCase() === tag.nombre.toLowerCase();
                        const color = config.descriptores.find(
                          (uno) =>
                            uno.nombre.toLowerCase() === tag.nombre.toLowerCase(),
                        )?.color;

                        return (
                          <button
                            key={tag.nombre}
                            type="button"
                            aria-pressed={activo}
                            onClick={() => setFiltroTag(activo ? null : tag.nombre)}
                            className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition ${
                              activo
                                ? "border-[#C8A96B] bg-[#C8A96B]/15 font-semibold text-white"
                                : "border-white/10 text-white/60 hover:border-white/25 hover:text-white"
                            }`}
                          >
                            {color && (
                              <span
                                aria-hidden
                                className="h-2 w-2 rounded-full"
                                style={{ background: color }}
                              />
                            )}
                            {tag.nombre}
                            <span className="font-mono tabular-nums text-white/40">
                              {tag.clips}
                            </span>
                          </button>
                        );
                      })}

                      {porRevisar > 0 && (
                        <button
                          type="button"
                          aria-pressed={soloRevisar}
                          onClick={() => setSoloRevisar((valor) => !valor)}
                          className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition ${
                            soloRevisar
                              ? "border-[#C8A96B] bg-[#C8A96B]/15 font-semibold text-white"
                              : "border-dashed border-white/20 text-white/60 hover:text-white"
                          }`}
                        >
                          Por revisar
                          <span className="font-mono tabular-nums text-white/40">
                            {porRevisar}
                          </span>
                        </button>
                      )}
                    </div>
                  )}

                  {cola && clipEnCola && (
                    <div className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-[#C8A96B]/30 bg-[#C8A96B]/[0.06] px-3 py-2">
                      <span className="text-[11px] text-[#C8A96B]">
                        Lista · {enCola + 1} / {cola.length}
                      </span>

                      <span className="text-[12px] text-white/70">
                        {clipEnCola.jugadorNombre}
                      </span>

                      <span className="ml-auto flex gap-1.5">
                        <Button icon={SkipBack} onClick={() => mueveCola(-1)}>
                          Anterior
                        </Button>

                        <Button icon={SkipForward} onClick={() => mueveCola(1)}>
                          Siguiente
                        </Button>

                        <Button
                          onClick={() => setBucle((valor) => !valor)}
                          tone={bucle ? "primary" : "ghost"}
                        >
                          Bucle
                        </Button>

                        <Button
                          onClick={() => {
                            setCola(null);
                            reproductor.pausa();
                          }}
                        >
                          Parar
                        </Button>
                      </span>
                    </div>
                  )}

                  {/* 16/11/2026: sin un solo corte, los pasos y no el texto largo de la lista vacía. */}
                  {sesion.sesion.clips.length === 0 && !listaGuardada ? (
                    <PasosCoding
                      hayVideo={Boolean(src)}
                      haySujeto={Boolean(sujeto)}
                      onElegirSujeto={() => setEligiendoMarca(true)}
                    />
                  ) : (
                  <ListaClips
                    clips={clipsDeLaLista}
                    respaldoEntero={respaldoVideo}
                    miniaturaDe={miniaturaDe}
                    /* 17/11/2026 (ronda 20, marketing): cada corte con jugador lleva a su ficha (la nuestra o la del rival). */
                    fichaDe={(clip) =>
                      !clip.jugadorNombre
                        ? null
                        : nombreRival
                          ? `/scout-rival-individual?equipo=${encodeURIComponent(nombreRival)}&jugador=${encodeURIComponent(clip.jugadorNombre)}`
                          : `/individual?nombre=${encodeURIComponent(clip.jugadorNombre)}`
                    }
                    videoDe={verTodosEnLista ? videoDeClip : undefined}
                    categorias={config.categorias}
                    seleccionado={seleccionado}
                    onSeleccionar={setSeleccionado}
                    onReproducir={reproduceDeCualquierVideo}
                    onEditar={editaClip}
                    onDuplicar={sesion.duplicaClip}
                    onBorrar={(id) => {
                      if (listaGuardada) {
                        sesion.quitaDeLista(listaGuardada.id, id);
                        toast.success(`Fuera de «${listaGuardada.nombre}» · el corte sigue en la sesión`);
                        return;
                      }

                      sesion.borraClip(id);
                      toast.success("Corte eliminado · se puede deshacer");
                    }}
                    libre={Boolean(listaGuardada)}
                    tituloBorrar={
                      listaGuardada
                        ? `Sacar de la lista «${listaGuardada.nombre}» (el corte no se borra)`
                        : undefined
                    }
                    onExportar={(clip) =>
                      void (async () =>
                        exporta({
                          clips: [clip],
                          formato: "clip",
                          nombre: `${apodoCoding(clip.jugadorNombre)}-${String(clip.numero).padStart(3, "0")}`,
                          paradas: await componePizarras([clip]),
                        }))()
                    }
                    onMover={(id, destinoId, donde) =>
                      listaGuardada
                        ? sesion.mueveEnLista(listaGuardada.id, id, destinoId, donde)
                        : sesion.mueveClipA(id, destinoId, donde)
                    }
                    /* Las pizarras son del vídeo que está delante: las de
                       otro no se pueden contar con estas escenas. */
                    pizarrasDe={(clip) => pizarrasDeClip(clip).length}
                    exportando={exportador.exportando}
                  />
                  )}

                  {/*
                  | Lo que entra y sale de otras herramientas: el timeline de
                  | SportsCode o Nacsport (XML) y la tabla para Excel (CSV).
                  | Sale lo que se ve en la lista, con sus filtros.
                  */}
                  <div className="mt-3">
                  <PliegaSinVideo
                    abierto={Boolean(src) || clipsDeLaLista.length > 0}
                    resumen="Intercambio con SportsCode y Excel"
                    detalle="Importar XML o sacar XML y CSV, con el vídeo abierto"
                  >
                  <div className="flex min-w-0 flex-wrap items-center gap-2 border-t border-white/10 pt-3">
                    <span className="mr-1 text-[10px] uppercase tracking-[0.16em] text-white/35">
                      Intercambio
                    </span>

                    <input
                      ref={entradaXml}
                      type="file"
                      accept=".xml,text/xml,application/xml"
                      className="hidden"
                      onChange={(evento) => {
                        const fichero = evento.target.files?.[0];

                        evento.target.value = "";

                        if (fichero) void importaXml(fichero);
                      }}
                    />

                    <Button
                      icon={FileUp}
                      onClick={() => entradaXml.current?.click()}
                      disabled={!src}
                      title={
                        src
                          ? "Traer un timeline de SportsCode, Hudl o Nacsport (XML) sobre el vídeo que está delante"
                          : "Abre antes el vídeo sobre el que va el timeline"
                      }
                    >
                      Importar XML
                    </Button>

                    <Button
                      icon={FileDown}
                      onClick={() => {
                        /* Por el gestor de descargas (08/11/2026): la foto se saca aquí. */
                        const blob = new Blob([xmlDeClips(clipsDeLaLista, config.categorias)], {
                          type: "application/xml",
                        });
                        const nombre = `${apodoCoding(titulo) || "coding"}-sportscode.xml`;

                        encargaDescarga({
                          titulo: `XML SportsCode · ${titulo || "coding"}`,
                          vuelta: window.location.pathname + window.location.search,
                          tarea: async () => ({ blob, nombre }),
                        });
                      }}
                      disabled={clipsDeLaLista.length === 0}
                      title="Los cortes de la lista como timeline de SportsCode (lo abren también Nacsport y Metrica Play)"
                    >
                      XML SportsCode
                    </Button>

                    <Button
                      icon={FileDown}
                      onClick={() => {
                        const blob = new Blob(
                          [csvDeClips(clipsDeLaLista, config.categorias, videoDeClip)],
                          { type: "text/csv;charset=utf-8" },
                        );
                        const nombre = `${apodoCoding(titulo) || "coding"}-cortes.csv`;

                        encargaDescarga({
                          titulo: `CSV de cortes · ${titulo || "coding"}`,
                          vuelta: window.location.pathname + window.location.search,
                          tarea: async () => ({ blob, nombre }),
                        });
                      }}
                      disabled={clipsDeLaLista.length === 0}
                      title="Los cortes de la lista en una tabla para Excel"
                    >
                      CSV
                    </Button>
                  </div>
                  </PliegaSinVideo>
                  </div>
                </Panel>
                )}

                {/* ------------------------ EXPORTACIÓN ------------------ */}

                {/* 17/11/2026 (ronda 19, análisis): sin cortes no hay nada que sacar;
                    el botón no sale y la primera pantalla es elegir vídeo y marcar. */}
                {(clips.length > 0 || exportador.exportando) && (
                <button
                  type="button"
                  onClick={() => setVerExportacion((v) => !v)}
                  aria-expanded={verExportacion || exportador.exportando}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3 text-left transition hover:border-white/20"
                >
                  {/* 17/12/2026 (estilo visual común, marketing): el cromo de un Bloque del kit. */}
                  <span className="inline-flex min-w-0 items-center gap-2">
                    <Film size={14} className="shrink-0 text-[#C8A96B]" aria-hidden />
                    <span className="min-w-0 break-words font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">Sacar los vídeos</span>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-white/55">{clipsExportables.length}</span>
                  </span>
                  <span className="text-[11px] text-white/45">
                    {verExportacion || exportador.exportando ? "Ocultar" : "Mostrar"}
                  </span>
                </button>
                )}

                {verExportacion || exportador.exportando ? (
                  <>
                <Panel
                  title="Sacar los vídeos"
                  subtitle={
                    montaEnNavegador
                      ? "Se montan aquí, en el navegador, con el fichero que tienes abierto: no se sube nada"
                      : "Los cortes se generan en el servidor con el vídeo original: no se sube nada"
                  }
                  icon={Film}
                >
                  <BarraExportacion
                    clips={clipsExportables}
                    etiqueta={etiquetaFiltro}
                    exportando={exportador.exportando}
                    modo={modoCorte}
                    onModo={setModoCorte}
                    topeMegas={topeMegas}
                    onTopeMegas={setTopeMegas}
                    medida={medidaVideo}
                    onMedida={setMedidaVideo}
                    caratula={caratulaSujeto}
                    opcionesCaratula={sujetosDeClips}
                    plantillaCaratula={plantillaCaratula}
                    pistaCaratula={
                      caratulaPedida === null &&
                      caratulaPorDorsal &&
                      caratulaSujeto === caratulaPorDorsal.id
                        ? `Por el dorsal ${caratulaPorDorsal.dorsal} de los nombres de los vídeos`
                        : undefined
                    }
                    cabePorJugador={cabePorJugador}
                    onCaratula={setCaratulaPedida}
                    onVerCaratula={() => void verCaratula()}
                    vistaCaratula={caratulaVista}
                    onCerrarVista={() => setCaratulaVista(null)}
                    pizarras={pizarrasEnLaExportacion}
                    quema={quemaPizarras}
                    onQuema={setQuemaPizarras}
                    rotulos={rotulos}
                    onRotulos={setRotulos}
                    fundido={fundido}
                    onFundido={setFundido}
                    desenfoque={desenfoque}
                    onDesenfoque={setDesenfoque}
                    enNavegador={montaEnNavegador}
                    videos={videosEnOrden.map((video) => ({
                      nombre: video.nombre,
                      dentro: !(videosFuera ?? []).includes(video.nombre),
                      clips: clipsPorFuente.get(video.nombre) ?? 0,
                    }))}
                    onVideo={(nombre, dentro) => sesion.ponVideoFuera(nombre, !dentro)}
                    onTodosLosVideos={(dentro) =>
                      sesion.ponVideoFuera(
                        videosSesion.map((video) => video.nombre),
                        !dentro,
                      )
                    }
                    youtube={{
                      conectado: estadoYoutube.conectado,
                      subeSiempre: estadoYoutube.subeSiempre,
                      privacidad: estadoYoutube.privacidad,
                      listaNombre: estadoYoutube.listaNombre,
                      preguntaAntes: estadoYoutube.preguntaAntes,
                      onSube: (sube) => youtube.guarda({ subeSiempre: sube }),
                    }}
                    onZip={() =>
                      void (async () =>
                        exporta({
                          clips: clipsExportables,
                          formato: "zip",
                          nombre: `${apodoCoding(titulo)}-${apodoCoding(etiquetaFiltro)}`,
                          paradas: await componePizarras(clipsExportables),
                        }))()
                    }
                    onUnificado={() => void exportaUnificado()}
                    onIndividual={() => void exportaUnificado(true)}
                    objetivoIndividual={objetivoIndividual}
                    onObjetivoIndividual={setObjetivoIndividual}
                    ultimoVideo={exportador.ultimo}
                    tituloMensaje={titulo}
                  />
                </Panel>

                {/* --------------------------- YOUTUBE ------------------- */}

                <PanelYoutube
                  estado={estadoYoutube}
                  cargando={youtube.cargando}
                  vuelta={youtube.vuelta}
                  onRecarga={() => void youtube.recarga()}
                  onGuarda={(cambios) => void youtube.guarda(cambios)}
                  onDesconecta={() => void youtube.desconecta()}
                />
                  </>
                ) : null}
              </div>

              {/* -------------------------- DERECHA -------------------- */}

              {/* 16/11/2026 (fútbol): en el móvil, sin vídeo abierto, «El vídeo» va
                  lo primero, encima del reproductor vacío. */}
              {/* 27/11/2026 (ronda 9, fútbol): sólo «El vídeo» sube en el móvil;
                  «Jugadores, categorías…» y «Por jugador» quedan detrás del
                  reproductor y de los cortes (la columna se deshace en la rejilla). */}
              {/* 28/11/2026 (jueces de estilo): sólo sube si la sesión no tiene ningún
                  vídeo. Con vídeos ya abiertos, el reproductor va primero y debajo sus
                  vídeos con «Reabrir»; «Elegir vídeo» baja hasta este panel. */}
              {/* 25/12/2026 (ronda 2): sin vídeo, las fuentes van en el sitio del reproductor; aquí sólo «Cambiar vídeo» con uno abierto. */}
              <div className="min-w-0 space-y-4">
                {src && cambiandoVideo && (
                  <div id="coding-el-video" className="scroll-mt-24">
                    <Panel title="Cambiar vídeo" icon={Video}>
                      <SelectorFuente
                        fuente={sesion.sesion.fuente}
                        videos={videosSesion}
                        equipo={equipoDelSelector}
                        /* Elegidos a mano: entran siempre con su corte completo. */
                        onElegir={(elegidos) => abreVideos(elegidos)}
                      />
                    </Panel>
                  </div>
                )}

                {/* Un rival sin plantilla cargada todavía se puede codificar. */}
                {ambito === "rival" &&
                  jugadores.length === 0 &&
                  rival !== null && (
                    <Notice tone="warn" title="Este rival no tiene plantilla">
                      <p>
                        El scouting todavía no ha cargado a los jugadores de{" "}
                        <b>{rival.nombre}</b>. Puedes codificar igualmente los
                        comportamientos colectivos, o trabajar por dorsales y
                        ponerle el nombre después.
                      </p>

                      <div className="mt-2">
                        <Button
                          tone="primary"
                          onClick={() => setPorDorsales(true)}
                        >
                          Codificar por dorsales
                        </Button>
                      </div>
                    </Notice>
                  )}

                {/* 20/11/2026 (ronda 4, marketing): sin vídeo abierto no se marca nada; aunque haya cortes, la columna va plegada y la lista de cortes sube. */}
                <PliegaSinVideo
                  abierto={Boolean(src) && !videoRoto}
                  resumen="Jugadores, categorías, teclado y pizarras"
                  detalle="Se despliegan solos al abrir el vídeo"
                >
                <Panel
                  title="Jugadores"
                  subtitle="Dorsal, nombre y puesto · con teclado, su tecla bajo el dorsal"
                  icon={BookOpen}
                  action={
                    src ? (
                      <Button onClick={() => setCambiandoVideo((abierto) => !abierto)}>
                        Cambiar vídeo
                      </Button>
                    ) : undefined
                  }
                  bodyClassName="p-3 sm:p-3"
                >
                  {/* 17/11/2026 (ronda 20, marketing y análisis): en el móvil la plantilla entera
                      (25 filas) empujaba la lista de cortes dos pantallas abajo; se queda en una
                      caja con su propio desplazamiento. */}
                  {/* 28/12/2026 (ronda 3, análisis y marketing): también en escritorio, una caja con su propio desplazamiento: las 28 filas dejaban dos pantallas en blanco junto al vídeo. */}
                  <div className="max-h-72 overflow-y-auto overscroll-contain lg:max-h-[min(70vh,40rem)]">
                  <PanelJugadores
                    jugadores={jugadoresPanel}
                    puestoDe={ambito === "rival" ? (uno) => perfilDe.get(uno.id)?.posicionTexto || rotuloDePuesto(uno.posicion ?? "") || undefined : undefined}
                    dorsalDe={ambito === "rival" ? dorsalRival : undefined}
                    titulares={ambito === "rival" && titularesRival.size ? titularesRival : undefined}
                    teclas={teclas}
                    activo={
                      sujetoActivo?.tipo === "jugador" ? sujetoActivo.id : null
                    }
                    cuentas={cuentasJugador}
                    onElegir={(id) =>
                      setSujetoActivo((actual) =>
                        actual?.tipo === "jugador" && actual.id === id
                          ? null
                          : { tipo: "jugador", id },
                      )
                    }
                  />
                  </div>
                </Panel>

                {/*
                | Lo que hace el equipo. Va debajo de los jugadores y no en otra
                | pestaña: en un partido se alterna entre las dos cosas —una
                | acción de un jugador, la salida de balón siguiente— y esconder
                | una de las dos obligaría a navegar en mitad del coding.
                */}
                <Panel
                  title="Comportamientos colectivos"
                  subtitle="Del equipo, no de un jugador · se eligen con ⇧"
                  bodyClassName="p-3 sm:p-3"
                  action={
                    <Button onClick={() => setVerColectivos((abierto) => !abierto)}>
                      {verColectivos || sujetoActivo?.tipo === "colectivo" ? "Ocultar" : "Ver"}
                    </Button>
                  }
                >
                  {verColectivos || sujetoActivo?.tipo === "colectivo" ? (
                  <PanelColectivos
                    comportamientos={config.comportamientos}
                    activo={
                      sujetoActivo?.tipo === "colectivo"
                        ? sujetoActivo.id
                        : null
                    }
                    cuentas={cuentasColectivo}
                    onElegir={(id) =>
                      setSujetoActivo((actual) =>
                        actual?.tipo === "colectivo" && actual.id === id
                          ? null
                          : { tipo: "colectivo", id },
                      )
                    }
                  />
                  ) : (
                    <p className="text-[11px] text-white/45">
                      Se eligen con ⇧ o con este botón.
                    </p>
                  )}
                </Panel>

                <Panel
                  title="Categorías"
                  subtitle="Opcional: se puede codificar sólo con el sujeto"
                  bodyClassName="p-3 sm:p-3"
                  action={
                    <Button onClick={() => setVerCategorias((abierto) => !abierto)}>
                      {verCategorias || categoriaActiva ? "Ocultar" : "Ver"}
                    </Button>
                  }
                >
                  {verCategorias || categoriaActiva ? (
                  <PanelCategorias
                    categorias={config.categorias}
                    activa={categoriaActiva}
                    cuentas={cuentasCategoria}
                    onElegir={(id) =>
                      setCategoriaActiva((actual) => (actual === id ? "" : id))
                    }
                  />
                  ) : (
                    <p className="text-[11px] text-white/45">
                      Opcional: despliégalas si quieres añadir una categoría al corte.
                    </p>
                  )}
                </Panel>

                <Panel
                  title="Teclado"
                  icon={Keyboard}
                  action={
                    <Button onClick={() => setAyuda((abierta) => !abierta)}>
                      {ayuda ? "Ocultar" : "Ver"}
                    </Button>
                  }
                >
                  {ayuda ? (
                    <AyudaTeclado />
                  ) : (
                    <p className="text-[11px] text-white/30">
                      Pulsa <b>?</b> para volver a verla.
                    </p>
                  )}
                </Panel>

                {/*
                | Las pizarras, DEBAJO de lo que se usa para marcar (10/10/2026).
                | Iban las primeras de la columna y empujaban a los jugadores
                | —el panel que se toca en cada corte— fuera de la vista.
                */}
                {/* --------------------------- PIZARRAS ------------------ */}

                <Panel
                  title="Pizarras"
                  subtitle={
                    escenas.length > 0
                      ? `${escenas.length} sobre el vídeo`
                      : "Pinta sobre el fotograma y se guarda aquí"
                  }
                  icon={PenTool}
                  action={
                    <Button icon={PenTool} onClick={abrePizarra} disabled={!src}>
                      Pintar aquí
                    </Button>
                  }
                  bodyClassName="p-3 sm:p-3"
                >
                  {escenas.length === 0 ? (
                    <p className="text-[11px] text-white/35">
                      Para el vídeo donde quieras explicar algo y pulsa{" "}
                      <b className="text-white/60">Pizarra</b>: focos sobre un
                      jugador, flechas, zonas, mover a alguien a donde tenía que
                      estar. Lo pintado vuelve a salir solo al pasar por ahí, y
                      con el botón de capas de cada pizarra se reutiliza en los
                      cortes que quieras.
                    </p>
                  ) : (
                    <div className="space-y-1.5">
                      {escenas.map((escena, indice) => (
                        <FilaPizarra
                          key={escena.id}
                          escena={escena}
                          nombre={nombreEscena(escena, indice)}
                          indice={indice}
                          tiempoVideoMs={estado.tiempoMs}
                          duracionVideoMs={estado.duracionMs}
                          fps={sesion.sesion.fps}
                          alMover={(tMs) => mueveEscena(escena.id, tMs)}
                          alRenombrar={(nombre) =>
                            renombraEscena(escena.id, nombre)
                          }
                          activa={escena.id === pizarraEditando}
                          alAbrir={() => abreEscena(escena.id, false)}
                          alEditar={() => abreEscena(escena.id, true)}
                          alRepartir={
                            clips.length > 0
                              ? () => setPizarraRepartida(escena.id)
                              : undefined
                          }
                          alBorrar={() => borraPizarra(escena.id)}
                        />
                      ))}
                    </div>
                  )}
                </Panel>
                </PliegaSinVideo>

                {/* 29/10/2026: sin cortes estas tablas son sólo «se llena al marcar…»; no se enseñan hasta que haya algo. */}
                {/* 29/10/2026: y tampoco si todos son «Vídeo completo»: la tabla sólo decía eso. */}
                {clips.some(
                  (uno) =>
                    uno.sujeto !== "colectivo" &&
                    uno.jugadorId !== SUJETO_VIDEO_COMPLETO.id,
                ) && (
                <Panel title="Por jugador" bodyClassName="p-3 sm:p-3">
                  <TablaResumen
                    filas={porJugador(clips, config.descriptores)}
                    vacio="Se llena al marcar el primer corte."
                    activa={filtroSujeto}
                    onElegir={(clave) =>
                      setFiltroSujeto((actual) =>
                        actual === clave ? null : clave,
                      )
                    }
                  />
                </Panel>
                )}

                {/* Sólo cuando hay algo: una tabla vacía más es ruido. */}
                {/* 27/11/2026 (jueces, ronda 10): sin los «Vídeo completo» (salía la
                    fila «Vídeo completo · 1») y a partir de 3 cortes, con la base en el título. */}
                {cortesDeComportamiento >= 3 && (
                  <Panel title={`Por comportamiento · ${cortesDeComportamiento} cortes`} bodyClassName="p-3 sm:p-3">
                    <TablaResumen
                      filas={porColectivo(clips.filter((c) => c.jugadorId !== SUJETO_VIDEO_COMPLETO.id), config.descriptores)}
                      vacio="Se llena al marcar el primer corte."
                      activa={filtroSujeto}
                      onElegir={(clave) =>
                        setFiltroSujeto((actual) =>
                          actual === clave ? null : clave,
                        )
                      }
                    />
                  </Panel>
                )}

                {clips.some((uno) => uno.categoriaId) && (
                <Panel title="Por categoría" bodyClassName="p-3 sm:p-3">
                  <TablaResumen
                    filas={porCategoria(clips, config.categorias, config.descriptores)}
                    vacio="Se llena al marcar el primer corte."
                    activa={filtroCategoria}
                    onElegir={(clave) =>
                      setFiltroCategoria((actual) =>
                        actual === clave ? null : clave,
                      )
                    }
                  />
                </Panel>
                )}

                {seleccionado && (
                  <Panel title="Corte elegido" bodyClassName="p-3 sm:p-3">
                    {(() => {
                      const clip = clips.find((uno) => uno.id === seleccionado);

                      if (!clip) return null;

                      return (
                        <div className="space-y-1 text-[12px] text-white/60">
                          <p className="text-white/85">{clip.jugadorNombre}</p>

                          <p className="font-mono tabular-nums">
                            <span className="font-sans text-white/40">Marcado: </span>
                            {formateaMs(clip.codingInicioMs)} →{" "}
                            {formateaMs(clip.codingFinMs)}
                          </p>

                          {/* Con coma decimal y diciendo qué es cada cosa:
                              «(3.40s)» no se leía como duración (19/10/2026). */}
                          <p className="text-white/35">
                            Con márgenes: {formateaMs(clip.inicioMs)} →{" "}
                            {formateaMs(clip.finMs)} · dura{" "}
                            {(duracionClip(clip) / 1000).toLocaleString("es-ES", {
                              minimumFractionDigits: 1,
                              maximumFractionDigits: 1,
                            })}{" "}
                            s
                          </p>

                          {clip.nota && (
                            <p className="text-white/50">«{clip.nota}»</p>
                          )}
                        </div>
                      );
                    })()}
                  </Panel>
                )}
              </div>
            </div>
          </div>
        </section>
      </div>

      {ajustes && (
        <ConfiguraCoding
          config={{ ...config, teclasJugador: teclas }}
          jugadores={jugadores}
          onCerrar={() => setAjustes(false)}
          onGuardar={(nueva) => {
            configDoc.setValue(nueva);

            sesion.ponAjustes({
              preRollMs: nueva.preRollMs,
              postRollMs: nueva.postRollMs,
              fps: nueva.fps,
            });

            setAjustes(false);

            toast.success("Configuración guardada");
          }}
        />
      )}

      {/*
      | Antes de vaciar se pregunta, y se dice EXACTAMENTE qué se lleva.
      |
      | Es la única acción de la pantalla que borra una tanda entera de un
      | toque. Se puede deshacer con el `Backspace` de siempre —el paso guarda
      | los cortes y las pizarras—, pero eso se avisa aquí y no se deja para
      | que lo descubra quien acabe de perder media tarde.
      */}
      {vaciando && (
        <Dialog
          title="Empezar otro bloque de cortes"
          subtitle="Los vídeos se quedan abiertos"
          onClose={() => setVaciando(false)}
          footer={
            <>
              <Button onClick={() => setVaciando(false)}>Cancelar</Button>

              <Button
                tone="primary"
                icon={Eraser}
                onClick={() => {
                  const llevado = sesion.vaciaCortes();

                  setVaciando(false);

                  /* Lo que estuviera a medias en pantalla deja de tener
                     sentido: la marca pendiente, la selección y la cola son
                     del bloque que se acaba de cerrar. */
                  setInicioMs(null);
                  setSeleccionado(null);
                  setFiltroSujeto(null);
                  setFiltroCategoria(null);

                  /*
                  | La cola, de verdad: aquí faltaba.
                  |
                  | El comentario de arriba ya decía que la cola es del bloque
                  | cerrado, pero no se vaciaba: con «Reproducir todos» en
                  | marcha, vaciar el bloque dejaba el vídeo dando saltos por
                  | los cortes que se acababan de quitar.
                  */
                  setCola(null);
                  setEnCola(0);
                  setBucle(false);

                  toast.success("Listo para el bloque siguiente", {
                    description: `${llevado.clips} corte${
                      llevado.clips === 1 ? "" : "s"
                    }${
                      llevado.escenas > 0
                        ? ` y ${llevado.escenas} pizarra${
                            llevado.escenas === 1 ? "" : "s"
                          }`
                        : ""
                    } fuera · se puede deshacer`,
                  });
                }}
              >
                Vaciar los cortes
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            <Notice
              tone="warn"
              title={`Se van ${sesion.sesion.clips.length} corte${
                sesion.sesion.clips.length === 1 ? "" : "s"
              }${
                sesion.sesion.escenas.length > 0
                  ? ` y ${sesion.sesion.escenas.length} pizarra${
                      sesion.sesion.escenas.length === 1 ? "" : "s"
                    }`
                  : ""
              }`}
            >
              Se puede deshacer con <kbd>Retroceso</kbd>, pero si este bloque va
              a hacer falta, expórtalo o súbelo antes.
            </Notice>

            <p className="text-[11.5px] leading-relaxed text-white/55">
              Se quedan como están los{" "}
              <strong className="text-white/75">
                {videosSesion.length} vídeo
                {videosSesion.length === 1 ? "" : "s"}
              </strong>{" "}
              de la sesión, cuál está delante, la carátula elegida y los
              márgenes. Al vaciar, cada vídeo vuelve a ofrecer su corte de
              inicio a fin para la tanda nueva.
            </p>
          </div>
        </Dialog>
      )}

      {/*
      | Añadir un rival que no está en el calendario.
      |
      | Los amistosos de pretemporada y los partidos de preparación no salen de
      | la hoja de la liga, y hasta ahora la única forma de codificarlos era
      | esperar a que el scouting cargara al equipo. Se guardan en su propio
      | documento —no se toca la hoja de nadie— y salen marcados como tales.
      */}
      {añadiendoRival && (
        <Dialog
          title="Añadir un rival"
          subtitle="Para un amistoso o un equipo que no esté en el calendario"
          onClose={() => setAñadiendoRival(false)}
          footer={
            <>
              <Button onClick={() => setAñadiendoRival(false)}>Cancelar</Button>

              <Button
                tone="primary"
                disabled={!rivalNuevo.trim()}
                onClick={() => {
                  const nombre = rivalNuevo.trim();

                  if (!nombre) return;

                  if (esNuestroEquipo(nombre)) {
                    toast.error("Ése somos nosotros: elige el equipo contrario.");
                    return;
                  }

                  const clave = apodoCoding(nombre);

                  if (rivales.some((uno) => uno.clave === clave)) {
                    toast.info("Ese rival ya está en la lista");
                  } else {
                    rivalesDoc.setValue((actual) => ({
                      nombres: [
                        ...(Array.isArray(actual?.nombres) ? actual.nombres : []),
                        nombre,
                      ],
                    }));

                    toast.success(`${nombre} añadido`);
                  }

                  setAñadiendoRival(false);

                  /* En «nuestro partido» el equipo añadido es el rival de un
                     vídeo propio; en «un rival», el equipo que se analiza. */
                  if (ambito === "partido") {
                    cambiaUrl("partido", `${PREFIJO_PROPIO}${clave}`);
                  } else {
                    cambiaUrl("equipo", clave);
                  }
                }}
              >
                {ambito === "partido" ? "Añadir y codificarlo" : "Añadir y analizarlo"}
              </Button>
            </>
          }
        >
          <div className="space-y-3">
            <Field
              label="Nombre del equipo"
              value={rivalNuevo}
              onChange={setRivalNuevo}
              placeholder="Ej.: Vitória SC"
              hint="Se queda guardado para todas las sesiones de coding."
            />

            {rivalesPropios.length > 0 && (
              <div>
                <span className="mb-1.5 block text-[10px] uppercase tracking-[0.16em] text-white/40">
                  Añadidos a mano
                </span>

                <div className="flex flex-wrap gap-1.5">
                  {rivalesPropios.map((uno) => (
                    <span
                      key={uno}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-2 py-1 text-[11px] text-white/60"
                    >
                      {uno}

                      <button
                        type="button"
                        aria-label={`Quitar ${uno}`}
                        onClick={() =>
                          rivalesDoc.setValue((actual) => ({
                            nombres: (Array.isArray(actual?.nombres)
                              ? actual.nombres
                              : []
                            ).filter((otro) => otro !== uno),
                          }))
                        }
                        className="text-white/30 transition hover:text-red-300"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Dialog>
      )}

      {editando && (
        <FichaClip
          clip={editando}
          jugadores={jugadores}
          comportamientos={config.comportamientos}
          categorias={config.categorias}
          descriptores={config.descriptores}
          tiempoActualMs={estado.tiempoMs}
          onCerrar={() => setEditando(null)}
          onGuardar={(cambios) => {
            /* Sólo se recorta a la duración del reproductor si el clip es
               de ese vídeo: si no, es la de otro. */
            const suyoDelante =
              videosSesion.length <= 1 ||
              (editando.video ?? videosSesion[0]?.nombre) ===
                sesion.sesion.fuente?.nombre;

            sesion.actualizaClip(
              editando.id,
              cambios,
              suyoDelante ? estado.duracionMs || undefined : undefined,
            );

            setEditando(null);

            toast.success("Corte corregido");
          }}
        />
      )}

      {/* ------------------ UNA PIZARRA EN VARIOS CORTES ---------------- */}

      {escenaRepartida && (
        <ReutilizaPizarra
          escena={escenaRepartida}
          nombre={nombreEscena(
            escenaRepartida,
            escenas.indexOf(escenaRepartida),
          )}
          clips={clips}
          categorias={config.categorias}
          onCerrar={() => setPizarraRepartida(null)}
          onGuardar={(clipIds) => {
            sesion.ponClipsDeEscena(escenaRepartida.id, clipIds);

            setPizarraRepartida(null);

            toast.success(
              clipIds.length === 0
                ? "La pizarra sólo sale donde cae por tiempo"
                : `La pizarra se reutiliza en ${clipIds.length} ${
                    clipIds.length === 1 ? "corte" : "cortes"
                  }`,
            );
          }}
        />
      )}

      {/* ------------------ EL NOMBRE DEL VÍDEO EN YOUTUBE -------------- */}

      {pideNombre && (
        <DialogoNombreYoutube
          titulo={pideNombre.titulo}
          descripcion={pideNombre.descripcion}
          fichero={pideNombre.fichero}
          privacidad={estadoYoutube.privacidad}
          listaNombre={estadoYoutube.listaNombre}
          onSube={(nombre) => {
            pideNombre.resuelve(nombre);

            setPideNombre(null);
          }}
          onCancela={() => {
            pideNombre.resuelve(null);

            setPideNombre(null);

            toast("No se ha subido a YouTube", {
              description: "El vídeo se ha descargado igual.",
            });
          }}
        />
      )}

      {/* Elegir jugador y categoría con el dedo, sin bajar a los paneles. */}

      {!enPantallaCompleta && selectorDeMarca}
    </main>
  );
}
