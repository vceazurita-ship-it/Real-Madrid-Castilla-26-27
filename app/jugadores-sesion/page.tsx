"use client";

/**
 * JUGADORES SESIÓN: LOS EQUIPOS DE CADA TAREA, A PARTIR DE LA LISTA DEL DÍA.
 *
 * Se pega la lista que manda el delegado («CASTILLA - SÁBADO 26/09/26 …
 * LISTADO DE JUGADORES … LESIONADOS …») y se hacen los equipos tarea a tarea:
 * cuántos equipos, si hay comodines y cuántos, de qué color va cada uno. Una
 * diapositiva por tarea, como la pizarra de ABP, que se presenta a pantalla
 * completa o se exporta en imagen (una o todas de golpe).
 *
 * El validador vigila lo que se escapa con prisa: alguien sin colocar, alguien
 * repetido en la lista, equipos descompensados o vacíos, comodines de más o de
 * menos, dos equipos del mismo color. Los lesionados empiezan fuera pero se
 * pueden meter en una tarea (a veces hacen alguna).
 *
 * Todo se guarda solo en Supabase (documento `jugadores-sesion`).
 * La lógica está en `lib/sesion-equipos/modelo.ts`; el dibujo, en
 * `components/sesion-equipos/LaminaEquipos.tsx`.
 */

import { ajustaMenu } from "@/lib/ui/ajusta-menu";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Download,
  Expand,
  GripVertical,
  Info,
  Loader2,
  MoreHorizontal,
  RefreshCw,
  Minus,
  Plus,
  Shuffle,
  Trash2,
  Undo2,
  Redo2,
  FileDown,
  MessageSquareText,
  Repeat2,
  UsersRound,
  UserRound,
  Users,
  Wand2,
  Shirt,
  Keyboard,
  Zap,
  History,
  X,
  Eraser,
  Send,
  SlidersHorizontal,
  Presentation,
  Activity,
} from "lucide-react";
import { createPortal } from "react-dom";
import { toast } from "sonner";

import { RepartoRecuperacion } from "@/components/sesion-equipos/RepartoRecuperacion";
import { AbpHeader, Button, Dialog, Notice, Panel, SaveState, Segmented, sePuedeDescartar } from "@/components/abp/ui";
import { Pestanas, usePestanaUrl } from "@/components/analisis/Pestanas";
import { Sidebar } from "@/components/ui/sidebar";
import { Anillo, Bloque, ESTADO, InfoTip, ORO_CP, Pastilla } from "@/components/ui/kit";
import { Topbar } from "@/components/ui/topbar";
import { LAMINA_H, LAMINA_W, LaminaEquipos, LaminaEscalada } from "@/components/sesion-equipos/LaminaEquipos";
import { CampoEstructura } from "@/components/sesion-equipos/CampoEstructura";
import type { RegistroTarea } from "@/lib/abp/registro";
import { useSemanaDeHoy } from "@/hooks/useSemanaDeHoy";
import { hrefJugador } from "@/components/individual/EnlacesJugador";
import { fechaIsoDeHoja } from "@/lib/microciclo/cuenta";
import { lineaDeDetalle, type ContextoSesion } from "@/lib/sesion-equipos/registro";
import { apuntaQuitada, cambiosDelPlan, detalleDePlan, enlaza, equiposDeTarea, firmaTarea, hayCambiosDelPlan, nombreEnSesion, parecido, planDeRegistro, resultadosPorTarea, sesionDeFecha, traeDelPlan } from "@/lib/sesion-dia/conexion";
import { useDiasConectados } from "@/hooks/useDiasConectados";
import { EnlacesDia } from "@/components/sesion-dia/EnlacesDia";
import { LineaResultado } from "@/components/sesion-dia/DiaConectado";
import type { PointerEvent as ReactPointerEvent } from "react";
import {
  ESTRUCTURAS,
  colocaEnEstructura,
  colocaEnPunto,
  conPortero,
  guardaHuecos,
  gruposDeEstructuras,
  intercambia,
  lineasDe,
  normalizaEstructura,
  parejasDe,
  huecoMasCercano,
  huecosDeCampo,
  paraGuardar,
  type Hueco,
  type Punto,
} from "@/lib/sesion-equipos/estructura";
import { conEstructurasPreferidas, masUsadas, usoDeEstructuras, type UsoEstructura } from "@/lib/sesion-equipos/estructuras-usadas";
import { useRemoteDoc } from "@/hooks/useRemoteDoc";
import { cambiosDe, creaCambio, guardaVistaCambio, quitaCambio, vistaCambio, type Fase } from "@/lib/sesion-equipos/cambio";
import { apodo, capturaLienzos, pdfDeLienzos } from "@/lib/export/lienzos";
import { descargaEnMarcha, descargas, encargaDescarga, type ResultadoDescarga } from "@/lib/trabajos/descargas";
import { barlowCondensed } from "@/lib/rivals/portada-font";
import {
  ALMACEN_VACIO,
  COLORES,
  COMODIN,
  FUERA,
  PUESTOS,
  actualizaLista,
  apartaPorteros,
  ajustaComodines,
  completaReparto,
  conEquipos,
  limpiaJugador,
  leeLista,
  anadeJugador,
  quitaJugador,
  reemplazaJugador,
  yaEnLaSesion,
  duplicaTarea,
  nombreDeColor,
  nuevaSesion,
  nuevaTarea,
  ordenPorPuesto,
  casaPalabra,
  claveNombre,
  nuevoId,
  repartoDe,
  rotacionDe,
  tareaLista,
  textoDeSesion,
  textoDeTarea,
  tintaSobre,
  valida,
  companerosEn,
  conCompaneros,
  quitaDePares,
  nombreDePuesto,
  significadoEtiqueta,
  yNombres,
  type AlmacenEquipos,
  type Aviso,
  type EquipoTarea,
  type JugadorSesion,
  type Pares,
  type Puesto,
  type PuestoDe,
  type SesionEquipos,
  type Sitio,
  type TareaEquipos,
} from "@/lib/sesion-equipos/modelo";
import { usePlayers } from "@/hooks/usePlayers";
import { DEMARCACIONES, demarcacion, puntosDeLineas, reubicaEnDibujo, type Demarcacion } from "@/lib/sesion-equipos/demarcacion";
import { aprendePosiciones } from "@/lib/sesion-equipos/aprendizaje";
import { puestosDeLaSesion } from "@/lib/sesion-equipos/puestos";
import { CRITERIOS, esCriterio, proponeConCriterio, type Criterio, type LineaExplicada } from "@/lib/sesion-equipos/criterios";
import { jugadoresConWyscout, parejasDeLaSesion, rasgosDeLaSesion, titularesDeLaSesion } from "@/lib/sesion-equipos/fuentes";
import { onceDeLaPizarra, type OnceDeLaPizarra } from "@/lib/tactics/onceDeLaPizarra";
import { traeJson } from "@/lib/hojaCsv";
import type { FilaJugador } from "@/lib/data-analisis/leer";
import { confirmar } from "@/lib/avisos";
import { corrigeErratas } from "@/lib/textos/erratas";

/*
| Lo que llega de la hoja en mayúsculas y con prisa («ÚTIL TRANSFERENCIA
| COMPETCIÓN») se lee en frase normal y sin la errata (07/11/2026). La hoja
| no se toca.
*/
const ERRATAS_SESION: Record<string, string> = { competcion: "competición", competción: "competición", competicon: "competición" };
function textoDeHoja(texto: string): string {
  const limpio = corrigeErratas(texto.trim()).replace(/[\p{L}]+/gu, (p) => ERRATAS_SESION[p.toLocaleLowerCase("es-ES")] ?? p);
  const letras = limpio.replace(/[^\p{L}]/gu, "");
  if (letras.length < 4 || letras !== letras.toLocaleUpperCase("es-ES")) return limpio;
  const bajo = limpio.toLocaleLowerCase("es-ES");
  return bajo.charAt(0).toLocaleUpperCase("es-ES") + bajo.slice(1);
}

/*
| 14/12/2026 (jueces de marketing): el ejemplo del recuadro era una lista real
| del 26/09 con nombres de la plantilla y parecía un dato vigente. Ahora es
| la FORMA de la lista, sin nombres ni fecha.
*/
const EJEMPLO = `CASTILLA - DÍA DD/MM/AA
==========================

LISTADO DE JUGADORES (n):
  - NOMBRE APELLIDO
  - NOMBRE APELLIDO (RMC)
  …

LESIONADOS:
  - NOMBRE APELLIDO`;

/** El ancho de un elemento, al día. */
function useAncho<T extends HTMLElement>() {
  /* Con el nodo en el estado y no en una ref: el hueco aparece cuando llega la
     sesión, después del primer render, y una ref no avisaría. */
  const [nodo, ref] = useState<T | null>(null);

  const [ancho, setAncho] = useState(0);

  useEffect(() => {
    if (!nodo) return;

    const observa = new ResizeObserver(([entrada]) => setAncho(Math.floor(entrada.contentRect.width)));

    observa.observe(nodo);

    return () => observa.disconnect();
  }, [nodo]);

  return [ref, ancho] as const;
}

/* ------------------------------------------------------------------ */
/*  PIEZAS                                                             */
/* ------------------------------------------------------------------ */

/*
| ARRASTRAR CON EL DEDO Y CON EL RATÓN (06/10/2026).
|
| El arrastre nativo del navegador (`draggable`) sólo va con ratón: en la
| tableta y en el móvil no se podía arrastrar a nadie. Ahora la ficha se
| arrastra con eventos de puntero, que valen para los dos, y lo que hay debajo
| al soltar dice dónde va (`data-destino`). Tocar sin mover sigue siendo
| elegir.
*/
function Chip({
  jugador,
  color,
  puesto,
  seleccionado,
  arrastrando,
  onClick,
  onPointerDown,
  onQuitar,
  enlaceFicha,
  enlaceSeguimiento,
  destino,
  encima = false,
  conQuien,
  aprendido,
  onCorrige,
}: {
  jugador: JugadorSesion;
  color?: string;
  puesto?: Puesto;
  /**
   * El puesto aprendido o fijado de los que suben (02/11/2026): «LI» en un
   * chip pequeño; tocarlo abre la corrección. `corto` vacío = aún sin puesto.
   */
  aprendido?: { corto: string; texto: string; fijo: boolean };
  onCorrige?: (donde: { x: number; y: number }) => void;
  seleccionado: boolean;
  arrastrando?: boolean;
  /** Soltar encima de él (08/10/2026): «jug:<id>». */
  destino?: string;
  encima?: boolean;
  /** Con quién comparte puesto. */
  conQuien?: string;
  onClick: () => void;
  onPointerDown: (e: ReactPointerEvent) => void;
  /** Sacarlo de su equipo en un toque (sólo si está en uno). */
  onQuitar?: () => void;
  /** Su ficha en /individual (sólo los de la plantilla). */
  enlaceFicha?: string;
  /** 28/11/2026 (jueces, estilo): su seguimiento (pestaña de /individual), en otra pestaña. */
  enlaceSeguimiento?: string;
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      aria-pressed={seleccionado}
      aria-label={`${jugador.nombre}${puesto ? `, ${puesto}` : ""}${conQuien ? `, comparte puesto con ${conQuien}` : ""}${jugador.baja ? `, ${jugador.baja.toLowerCase()}` : ""}`}
      data-destino={destino}
      onPointerDown={onPointerDown}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick();
        }
      }}
      title="Arrástralo a otro equipo, o tócalo y luego toca dónde va. Con él elegido: 1-6 equipo, C comodín, F fuera"
      /* El peto se ve en el borde izquierdo de la ficha (02/11/2026): de un vistazo, de qué color va cada uno. */
      style={{ touchAction: "pan-y", ...(color ? { borderLeftColor: color, borderLeftWidth: 3 } : {}) }}
      /* 17/11/2026 (r20, jueces): el nombre ya no se corta («AIMAR …»): salta de línea y
         las chapas (puesto, RMC) pasan debajo si no caben. */
      /* 16/12/2026 (jueces): una fila limpia: nombre a la izquierda y Ficha, Seg. y × alineados a la derecha, nunca en otra línea. */
      className={`js-ficha group flex w-full min-w-0 cursor-grab select-none items-center gap-x-1.5 rounded-lg border px-2.5 py-1.5 text-left text-[12px] font-semibold uppercase tracking-wide outline-none transition focus-visible:ring-2 focus-visible:ring-[#C8A96B] active:cursor-grabbing ${
        arrastrando
          ? "opacity-35"
          : encima
            ? "scale-[1.04] border-[#C8A96B] bg-[#C8A96B]/25 text-white ring-2 ring-[#C8A96B]/50"
            : seleccionado
            ? "border-[#C8A96B] bg-[#C8A96B]/20 text-white ring-2 ring-[#C8A96B]/40"
            : "border-white/10 bg-white/[0.04] text-white/85 hover:border-white/25 hover:bg-white/[0.07]"
      }`}
    >
      {color ? (
        <Shirt size={14} aria-hidden className="shrink-0" style={{ color: "rgba(0,0,0,0.35)", fill: color }} strokeWidth={1.5} />
      ) : (
        <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: "rgba(255,255,255,0.25)" }} />
      )}
      <span className="min-w-0 flex-1 break-words leading-tight">{jugador.nombre}</span>
      {/* 28/11/2026 (jueces, estilo): un solo rótulo de puesto; si hay demarcación aprendida o fijada («EI»), manda ella y la línea va en su título. */}
      {puesto && !(aprendido?.corto && onCorrige && puesto !== "POR") && (
        <span
          title={nombreDePuesto(puesto)}
          className={`shrink-0 rounded px-1 text-[11px] font-bold ${
            puesto === "POR" ? "bg-[#C8A96B] text-black" : "bg-white/[0.07] text-white/45"
          }`}
        >
          {puesto}
        </span>
      )}
      {conQuien && (
        <span className="min-w-0 max-w-[50%] truncate rounded bg-[#C8A96B]/15 px-1 text-[11px] font-bold text-[#E9D5A8]" title={`Comparte puesto con ${conQuien}`}>
          = {conQuien}
        </span>
      )}
      {jugador.etiqueta && (
        <span className="shrink-0 rounded border border-[#C8A96B]/40 px-1 text-[11px] font-bold text-[#C8A96B]" title={`Viene del ${significadoEtiqueta(jugador.etiqueta)}`}>
          {jugador.etiqueta}
        </span>
      )}
      {aprendido && onCorrige && (
        <span
          role="button"
          tabIndex={0}
          aria-label={`${aprendido.texto}. Corregir el puesto de ${jugador.nombre}`}
          title={`${aprendido.texto}${puesto ? ` (${nombreDePuesto(puesto)})` : ""}. Toca para corregirlo`}
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
            onCorrige({ x: r.left, y: r.bottom });
          }}
          onKeyDown={(e) => {
            if (e.key !== "Enter" && e.key !== " ") return;
            e.preventDefault();
            e.stopPropagation();
            const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
            onCorrige({ x: r.left, y: r.bottom });
          }}
          className={`js-aprendido shrink-0 rounded px-1 text-[11px] font-bold normal-case transition hover:bg-[#C8A96B]/25 ${
            aprendido.fijo ? "border border-[#C8A96B]/70 bg-[#C8A96B]/15 text-[#E9D5A8]" : "border border-dashed border-[#C8A96B]/60 text-[#C8A96B]"
          }`}
        >
          {aprendido.corto || "¿puesto?"}
        </span>
      )}
      {jugador.baja && (
        <span className="shrink-0 rounded border border-red-300/40 px-1 text-[11px] font-bold text-red-300">
          {jugador.baja.replace(/s$/i, "").toUpperCase()}
        </span>
      )}
      {/*
      | Su ficha a un toque (16/11/2026, jueces), sin romper el arrastre: el
      | icono no empieza a arrastrar y abre /individual en otra pestaña, para
      | no perder el reparto. 16/12/2026: las tres acciones en un grupo a la
      | derecha; la palabra sólo si la caja es ancha (consulta de contenedor),
      | si no, el icono con su título.
      */}
      {(enlaceFicha || enlaceSeguimiento || onQuitar) && (
      <span className="ml-auto flex shrink-0 items-center gap-1">
      {enlaceFicha && (
        <a
          href={enlaceFicha}
          target="_blank"
          rel="noreferrer"
          aria-label={`Ficha de ${jugador.nombre}`}
          title="Su ficha y su seguimiento (otra pestaña)"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          /* 17/11/2026 (r20, jueces): con su palabra, no un icono sin destino claro. */
          className="relative inline-flex h-6 min-w-6 shrink-0 items-center justify-center gap-0.5 rounded border border-white/15 px-1 text-[11px] font-bold normal-case tracking-normal text-white/60 transition hover:border-[#C8A96B]/60 hover:bg-[#C8A96B]/15 hover:text-[#C8A96B] max-md:h-6 max-md:after:absolute max-md:after:-inset-1.5 max-md:after:content-['']"
        >
          <UserRound size={12} aria-hidden />
          <span className="hidden @[30rem]:inline">Ficha</span>
        </a>
      )}
      {enlaceSeguimiento && (
        <a
          href={enlaceSeguimiento}
          target="_blank"
          rel="noreferrer"
          aria-label={`Seguimiento de ${jugador.nombre}`}
          title="Su seguimiento: carga y minutos de la semana (otra pestaña)"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          className="relative inline-flex h-6 min-w-6 shrink-0 items-center justify-center gap-0.5 rounded border border-white/15 px-1 text-[11px] font-bold normal-case tracking-normal text-white/60 transition hover:border-[#C8A96B]/60 hover:bg-[#C8A96B]/15 hover:text-[#C8A96B] max-md:h-6 max-md:after:absolute max-md:after:-inset-1.5 max-md:after:content-['']"
        >
          <Activity size={12} aria-hidden />
          <span className="hidden @[30rem]:inline">Seg.</span>
        </a>
      )}
      {onQuitar && (
        <span
          role="button"
          tabIndex={-1}
          aria-label={`Quitar a ${jugador.nombre} del equipo`}
          title="Quitar del equipo"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onQuitar();
          }}
          /* 10/11/2026: en el móvil el toque abarca 44 px (un ::after invisible) sin agrandar la ficha. */
          className="relative -mr-1 flex h-5 w-5 shrink-0 items-center justify-center rounded text-white/35 transition hover:bg-red-400/20 hover:text-red-300 max-md:h-6 max-md:w-6 max-md:after:absolute max-md:after:-inset-2.5 max-md:after:content-['']"
        >
          <X size={12} />
        </span>
      )}
      </span>
      )}
    </div>
  );
}

/** Una caja donde se sueltan jugadores: equipo, comodines, sin colocar o fuera. */
function Caja({
  titulo,
  color,
  cuenta,
  objetivo,
  activa,
  tenue,
  alerta,
  cabecera,
  onSoltar,
  children,
  vacio,
  atajo,
  destino,
  encima = false,
  compacta = false,
  resumen,
}: {
  titulo: ReactNode;
  color?: string;
  cuenta: number;
  objetivo?: number;
  activa: boolean;
  tenue?: boolean;
  alerta?: boolean;
  cabecera?: ReactNode;
  onSoltar: () => void;
  children: ReactNode;
  vacio: string;
  atajo?: string;
  /** Lo que significa soltar aquí a alguien que se arrastra («eq:<id>», «comodin», «fuera», «sin»). */
  destino: string;
  /** Hay alguien arrastrándose justo encima. */
  encima?: boolean;
  /** Vacía y sin nada que hacer: una franja fina en vez de una caja (08/10/2026). */
  compacta?: boolean;
  /** Una franja bajo la cabecera (el reparto por puestos del equipo). */
  resumen?: ReactNode;
}) {
  const tinta = color ? tintaSobre(color) : "#FFFFFF";

  return (
    <div
      data-destino={destino}
      onClick={(e) => {
        /* Tocar el fondo de la caja suelta ahí al elegido. */
        if (activa && e.target === e.currentTarget) onSoltar();
      }}
      className={`flex min-w-0 flex-col overflow-hidden rounded-2xl border transition ${
        encima
          ? "js-encima border-[#C8A96B] bg-[#C8A96B]/10"
          : alerta
            ? "border-amber-400/40 bg-amber-400/[0.05]"
            : tenue
              ? "border-dashed border-white/10 bg-white/[0.015]"
              : "border-white/10 bg-white/[0.03]"
      } ${activa ? "cursor-copy" : ""}`}
    >
      {/* Un div y no un botón: dentro van la muestra de color y el nombre,
          que son controles propios. */}
      <div
        role={activa ? "button" : undefined}
        tabIndex={activa ? 0 : undefined}
        onClick={(e) => {
          if (activa && !(e.target instanceof HTMLInputElement) && !(e.target as HTMLElement).closest("[data-muestra]")) onSoltar();
        }}
        onKeyDown={(e) => {
          if (activa && e.key === "Enter") onSoltar();
        }}
        className="flex min-w-0 items-center justify-between gap-2 px-3 py-2 text-left"
        style={color ? { background: color, color: tinta } : undefined}
      >
        <span className="flex min-w-0 items-center gap-2 text-[12px] font-bold uppercase tracking-[0.12em]">
          {cabecera ?? <span className="truncate">{titulo}</span>}
        </span>
        <span className="flex shrink-0 items-center gap-1.5">
          {atajo && activa && (
            <kbd
              className="rounded border px-1 text-[11px] font-semibold opacity-70"
              style={{ borderColor: color ? `${tinta}55` : "rgba(255,255,255,0.2)" }}
            >
              {atajo}
            </kbd>
          )}
          {!(compacta && cuenta === 0) && (
          <span
            className="inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-[12px] font-bold tabular-nums"
            style={{ background: color ? (tinta === "#FFFFFF" ? "rgba(0,0,0,0.22)" : "rgba(255,255,255,0.5)") : "rgba(255,255,255,0.08)" }}
          >
            {cuenta}
            {objetivo !== undefined ? `/${objetivo}` : ""}
          </span>
          )}
        </span>
      </div>

      {resumen}

      <div
        /* 16/12/2026 (jueces): rejilla de columnas iguales (una en un equipo, varias en una caja ancha): todas las fichas del mismo ancho en todos los equipos. */
        className={`@container grid flex-1 grid-cols-[repeat(auto-fill,minmax(min(100%,15rem),1fr))] content-start gap-1.5 ${compacta ? (cuenta === 0 && !activa ? "hidden" : "min-h-[36px] px-2 py-1.5") : "min-h-[64px] p-2"}`}
        onClick={(e) => {
          if (activa && e.target === e.currentTarget) onSoltar();
        }}
      >
        {children}
        {/* Vacía y plegada, sin el texto de ayuda salvo con alguien en la mano (21/10/2026): dos cajas con un cero eran ruido. */}
        {cuenta === 0 && (!compacta || activa) && (
          <span className="pointer-events-none col-span-full self-center px-1 text-[12px] text-white/50">{vacio}</span>
        )}
      </div>
    </div>
  );
}

/**
 * Saca a un jugador de las parejas de la tarea (08/10/2026). Si era titular,
 * su compañero se queda con su hueco del dibujo.
 */
function sueltaPareja(t: TareaEquipos, id: string): TareaEquipos {
  let tocada = false;

  const equipos = t.equipos.map((e) => {
    const { pares, orden } = quitaDePares(e.pares, e.orden, id);

    if (pares === e.pares) return e;
    tocada = true;
    return { ...e, pares, orden };
  });

  return tocada ? { ...t, equipos } : t;
}

/**
 * EL MISMO PUESTO COMPARTIDO EN LOS DEMÁS EQUIPOS (07/11/2026). En un equipo
 * comparten puesto dos (o más) y el otro equipo tiene que poder hacer lo
 * mismo. El «mismo puesto» es el hueco del otro equipo más cerca de ese punto
 * del campo (con el mismo dibujo, el mismo hueco). Si el otro equipo tiene a
 * gente fuera del dibujo, los más cercanos a ese sitio (por su sitio
 * preferido) pasan a compartirlo, tantos como compañeros hay en el original;
 * si no, el puesto queda abierto (una lista vacía en `pares`) con un «+» en
 * el campo donde soltar a quien sea. Devuelve la tarea y una nota por equipo.
 */
function compartePuestoEnOtros(
  t: TareaEquipos,
  jugadores: JugadorSesion[],
  puestoDe: PuestoDe,
  equipoId: string,
  titularId: string,
  soloEn?: string,
): { tarea: TareaEquipos; notas: string[]; cambia: boolean } {
  const notas: string[] = [];
  const reparto = repartoDe(t, jugadores);
  const origen = t.equipos.find((e) => e.id === equipoId);
  if (!origen) return { tarea: t, notas, cambia: false };

  const fuente = colocaEnEstructura(reparto.porEquipo[equipoId] ?? [], origen.estructura, puestoDe, origen.orden, origen.posiciones, origen.pares).huecos.find(
    (h) => h.jugador?.id === titularId,
  );
  if (!fuente) return { tarea: t, notas, cambia: false };

  const cuantos = Math.max(1, fuente.companeros?.length ?? 0);
  let cambia = false;

  const equipos = t.equipos.map((e) => {
    if (e.id === equipoId || (soloEn && e.id !== soloEn)) return e;

    const { huecos, sobran } = colocaEnEstructura(reparto.porEquipo[e.id] ?? [], e.estructura, puestoDe, e.orden, e.posiciones, e.pares);
    const k = huecoMasCercano(huecos, fuente);
    const tit = huecos[k]?.jugador;
    if (!tit) return e;

    /* Ya comparte ese puesto: no se toca. */
    if (huecos[k].companeros?.length || huecos[k].abierto) {
      notas.push(`${e.nombre || "El otro"}: ya lo comparte ${tit.nombre}`);
      return e;
    }

    const pref = puestoDe.preferido;
    const candidatos = sobran
      .filter((j) => puestoDe(j) !== "POR")
      .map((j) => {
        const p = pref?.(j);
        return { j, d: p ? (p.x - fuente.x) ** 2 + (p.y - fuente.y) ** 2 : 0 };
      })
      .sort((a, b) => a.d - b.d)
      .slice(0, cuantos)
      .map((c) => c.j);
    const ids = candidatos.map((j) => j.id);
    /* Los que pasan a compartirlo dejan de ser un hueco suelto en el orden («» lo deja vacío sin correr a nadie). */
    const orden = e.orden?.some((x) => ids.includes(x)) ? e.orden.map((x) => (ids.includes(x) ? "" : x)) : e.orden;

    notas.push(candidatos.length ? `${e.nombre || "El otro"}: ${yNombres([tit, ...candidatos].map((j) => j.nombre))}` : `${e.nombre || "El otro"}: abierto el de ${tit.nombre}`);
    cambia = true;

    return { ...e, orden, pares: conCompaneros(e.pares, tit.id, ids), autoOrden: undefined };
  });

  return { tarea: cambia ? { ...t, equipos } : t, notas, cambia };
}

/**
 * Cambia a dos jugadores de sitio (21/10/2026): cada uno se va al del otro,
 * equipo y hueco del dibujo incluidos. Antes, soltar a uno encima de otro en
 * modo «Cambiar» sólo movía al primero y el segundo se quedaba donde estaba,
 * con un equipo de más y otro de menos. Si el que llega no tenía sitio, el
 * otro queda sin colocar.
 */
function intercambiaSitios(t0: TareaEquipos, a: string, b: string): TareaEquipos {
  const t = sueltaPareja(sueltaPareja(t0, a), b);
  const sa = t.sitio[a];
  const sb = t.sitio[b];
  const sitio = { ...t.sitio };

  if (sb === undefined) delete sitio[a];
  else sitio[a] = sb;

  if (sa === undefined) delete sitio[b];
  else sitio[b] = sa;

  const equipos = t.equipos.map((e) =>
    e.orden?.some((x) => x === a || x === b) ? { ...e, orden: e.orden.map((x) => (x === a ? b : x === b ? a : x)), autoOrden: undefined } : e,
  );

  return { ...t, sitio, equipos };
}

/*
| FORMATOS RÁPIDOS (02/11/2026). Las formas de tarea que más se repiten en un
| toque: pone los equipos y los comodines y propone el reparto a la vez. Lo
| que había se deshace con Ctrl+Z.
*/
const FORMATOS_RAPIDOS: { clave: string; rotulo: string; detalle: string; equipos: number; comodines: number }[] = [
  { clave: "2", rotulo: "2 equipos", detalle: "Partido o posesión", equipos: 2, comodines: 0 },
  { clave: "2c1", rotulo: "2 + 1 comodín", detalle: "Superioridad con uno", equipos: 2, comodines: 1 },
  { clave: "2c2", rotulo: "2 + 2 comodines", detalle: "Posesión con apoyos", equipos: 2, comodines: 2 },
  { clave: "3", rotulo: "3 grupos", detalle: "Oleadas o rotación", equipos: 3, comodines: 0 },
  { clave: "3c2", rotulo: "3 + 2 comodines", detalle: "Dos juegan, uno espera", equipos: 3, comodines: 2 },
  { clave: "4", rotulo: "4 rondos", detalle: "Cuatro grupos parejos", equipos: 4, comodines: 0 },
];

/** Cambia la forma de la tarea (equipos y comodines) sin sortear todavía. */
function conFormato(t: TareaEquipos, equipos: number, comodines: number): TareaEquipos {
  const base = conEquipos(t, equipos);
  const sitio = { ...base.sitio };

  if (comodines === 0) for (const [id, d] of Object.entries(sitio)) if (d === COMODIN) delete sitio[id];

  return { ...base, comodines, sitio };
}

/**
 * COPIAR EL REPARTO DE OTRA TAREA, AUNQUE SEA DE OTRO DÍA (02/11/2026).
 * Los ids de jugador cambian de una sesión a otra, así que se casa por el
 * nombre limpio. Los equipos llegan con sus petos y su dibujo, sin huecos ni
 * parejas viejas (cada uno cae en su sitio preferido). Quien hoy está fuera
 * sigue fuera; quien no estaba aquel día, sin colocar.
 */
function copiaRepartoDe(destino: TareaEquipos, jugadores: JugadorSesion[], origen: TareaEquipos, jugadoresOrigen: JugadorSesion[]): { tarea: TareaEquipos; casados: number } {
  const ids = new Map(origen.equipos.map((e) => [e.id, nuevoId("eq")]));
  const porNombre = new Map(jugadoresOrigen.map((j) => [claveNombre(j.nombre), origen.sitio[j.id]]));
  const sitio: Record<string, Sitio> = {};
  let casados = 0;

  for (const j of jugadores) {
    if (destino.sitio[j.id] === FUERA) {
      sitio[j.id] = FUERA;
      continue;
    }

    const antes = porNombre.get(claveNombre(j.nombre));

    if (antes === undefined || antes === FUERA) continue;

    sitio[j.id] = ids.get(antes) ?? antes;
    casados++;
  }

  return {
    casados,
    tarea: {
      ...destino,
      conEstructura: origen.conEstructura,
      comodines: origen.comodines,
      colorComodin: origen.colorComodin,
      equipos: origen.equipos.map((e) => ({ id: ids.get(e.id)!, nombre: e.nombre, color: e.color, ...(e.estructura ? { estructura: e.estructura } : {}) })),
      sitio,
      cambio: undefined,
    },
  };
}

/** El titular con el que comparte puesto un jugador, si es compañero de alguien. */
function titularDe(t: TareaEquipos, id: string): string | null {
  for (const e of t.equipos) for (const titular of Object.keys(e.pares ?? {})) if (companerosEn(e.pares, titular).includes(id)) return titular;
  return null;
}

/** Sus compañeros, si es titular de un puesto compartido (07/11/2026: pueden ser varios). */
function companerosDe(t: TareaEquipos, id: string): string[] {
  for (const e of t.equipos) if (e.pares?.[id] !== undefined) return companerosEn(e.pares, id);
  return [];
}

/** Con quiénes comparte puesto un jugador, sea el titular o uno de los compañeros. */
function compartenCon(t: TareaEquipos, id: string): string[] {
  const titular = titularDe(t, id) ?? id;
  return [titular, ...companerosDe(t, titular)].filter((x) => x !== id);
}

/** Las siglas cortas de cada puesto, en el orden en que se lee un equipo. */
const ORDEN_PUESTOS: Puesto[] = ["POR", "DEF", "MED", "EXT", "DEL"];

/**
 * Cuántos hay de cada puesto en un equipo (08/10/2026): de un vistazo se ve
 * si un equipo se ha quedado sin defensas o con todos los delanteros.
 */
function ResumenPuestos({
  jugadores,
  puestoDe,
  color,
  ideal,
}: {
  jugadores: JugadorSesion[];
  puestoDe: PuestoDe;
  color: string;
  /**
   * 28/11/2026 (jueces, estilo): lo que tocaría a este equipo por línea si el
   * reparto fuese parejo. Con él, el resumen es un gráfico de equilibrio
   * (DEF/MED/EXT/DEL) que se ve aunque el equipo esté vacío y cambia al soltar.
   */
  ideal?: Partial<Record<Puesto, number>>;
}) {
  const cuenta = new Map<string, number>();

  for (const j of jugadores) {
    const p = puestoDe(j) ?? "?";
    cuenta.set(p, (cuenta.get(p) ?? 0) + 1);
  }

  const lineas = ideal ? ORDEN_PUESTOS.filter((p) => p !== "POR" && ((ideal[p] ?? 0) > 0 || cuenta.has(p))) : [];

  if (!jugadores.length && !lineas.length) return null;

  /* Sin el ideal (o sin líneas que medir): las chapas de siempre. */
  if (!lineas.length) {
    const partes = [...ORDEN_PUESTOS.filter((p) => cuenta.has(p)), ...(cuenta.has("?") ? ["?"] : [])];

    return (
      <div className="flex flex-wrap items-center gap-1 border-b border-white/[0.06] px-3 py-1.5" style={{ background: `${color}14` }}>
        {partes.map((p) => (
          <span
            key={p}
            className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-bold tracking-wide ${p === "POR" ? "bg-[#C8A96B]/20 text-[#E9D5A8]" : p === "?" ? "bg-white/[0.04] text-white/35" : "bg-white/[0.06] text-white/70"}`}
            title={p === "?" ? "Sin puesto: ponlo en «Plantilla del día»" : PUESTOS.find((x) => x.clave === p)?.nombre}
          >
            {p === "?" ? "SIN PUESTO" : p}
            <span className="tabular-nums text-white">{cuenta.get(p)}</span>
          </span>
        ))}
      </div>
    );
  }

  const extra = [...(cuenta.has("POR") ? ["POR"] : []), ...(cuenta.has("?") ? ["?"] : [])];

  return (
    <div className="border-b border-white/[0.06] px-3 py-1.5" style={{ background: `${color}14` }} aria-label="Equilibrio por líneas">
      <div className="grid min-w-0 gap-x-3 gap-y-1" style={{ gridTemplateColumns: `repeat(${Math.min(lineas.length, 2)}, minmax(0, 1fr))` }}>
        {lineas.map((p) => {
          const n = cuenta.get(p) ?? 0;
          const meta = ideal?.[p] ?? 0;
          const escala = Math.max(1, Math.ceil(meta * 1.5), n);
          /* Más de uno por debajo o por encima de lo parejo, con el equipo ya empezado: en ámbar (vacío, neutro). */
          const fuera = jugadores.length > 0 && Math.abs(n - meta) >= 1.5;
          const metaTexto = Number.isInteger(meta) ? String(meta) : meta.toFixed(1).replace(".", ",");

          return (
            <div
              key={p}
              className="flex min-w-0 items-center gap-1.5 text-[11px] font-bold tracking-wide"
              title={`${PUESTOS.find((x) => x.clave === p)?.nombre ?? p}: ${n} en este equipo; parejo serían ${metaTexto}`}
            >
              <span className="w-7 shrink-0 text-white/70">{p}</span>
              <span className="relative h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-white/[0.08]">
                <span
                  className={`absolute inset-y-0 left-0 rounded-full transition-[width] duration-300 ${fuera ? "bg-amber-400" : "bg-emerald-400/80"}`}
                  style={{ width: `${(100 * n) / escala}%` }}
                />
                {meta > 0 ? <span className="absolute inset-y-0 w-0.5 bg-white/70" style={{ left: `calc(${(100 * meta) / escala}% - 1px)` }} aria-hidden /> : null}
              </span>
              <span className={`shrink-0 tabular-nums ${fuera ? "text-amber-300" : "text-white/85"}`}>
                {n}
                <span className="font-normal text-white/45">/{metaTexto}</span>
              </span>
            </div>
          );
        })}
      </div>
      {extra.length ? (
        <div className="mt-1 flex flex-wrap gap-1">
          {extra.map((p) => (
            <span
              key={p}
              className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-bold tracking-wide ${p === "POR" ? "bg-[#C8A96B]/20 text-[#E9D5A8]" : "bg-white/[0.04] text-white/35"}`}
              title={p === "?" ? "Sin puesto: ponlo en «Plantilla del día»" : PUESTOS.find((x) => x.clave === p)?.nombre}
            >
              {p === "?" ? "SIN PUESTO" : p}
              <span className="tabular-nums text-white">{cuenta.get(p)}</span>
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Cómo se reparte la tarea, en una barra (08/10/2026): un tramo por equipo
 * con su color, los comodines y lo que queda sin colocar.
 */
function BarraReparto({
  tramos,
  total,
}: {
  tramos: { clave: string; nombre: string; color: string; n: number; rayado?: boolean }[];
  total: number;
}) {
  const visibles = tramos.filter((t) => t.n > 0);

  if (total === 0) return null;

  return (
    <div className="space-y-1.5">
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-white/[0.05]">
        {visibles.map((t) => (
          <div
            key={t.clave}
            title={`${t.nombre}: ${t.n}`}
            style={{
              width: `${(t.n / total) * 100}%`,
              background: t.rayado ? `repeating-linear-gradient(45deg, ${t.color} 0 4px, transparent 4px 8px)` : t.color,
            }}
            className="h-full border-r border-[#0B0F14]/60 last:border-r-0"
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-white/55">
        {visibles.map((t) => (
          <span key={t.clave} className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full" style={{ background: t.color }} />
            <span className="uppercase tracking-wide">{t.nombre}</span>
            <b className="tabular-nums text-white/85">{t.n}</b>
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * El dibujo de un equipo (06/10/2026): su estructura y el mini campograma.
 * Se toca a un jugador y luego a otro (o a un hueco libre) para cambiarlos.
 *
 * 07/10/2026: el campo ocupa todo el ancho de la tarjeta (con «Campo grande»,
 * hasta 640 px), la lista trae decenas de dibujos agrupados por jugadores
 * —primero los que encajan con los que tiene el equipo— y se puede crear uno
 * línea a línea y guardarlo en «Mis estructuras», que ve todo el cuerpo
 * técnico. Además, soltar a un jugador en el césped lo deja en ese punto.
 */
function EstructuraEquipo({
  equipo,
  descompensado = false,
  jugadores,
  puestoDe,
  elegido,
  sobre,
  grande,
  mias,
  usadas = [],
  onToca,
  onArrastra,
  onEstructura,
  onRecoloca,
  onGuardaMia,
  onBorraMia,
  otrosEquipos = [],
  onCompartirEnOtros,
  onCierraAbierto,
}: {
  equipo: EquipoTarea;
  /** Los demás equipos de la tarea, para ofrecer «compartirlo también en…» (07/11/2026). */
  otrosEquipos?: { id: string; nombre: string; color: string }[];
  /** Abre el mismo puesto a compartirse en los demás equipos (o en uno, con `destino`). */
  onCompartirEnOtros?: (hueco: Hueco, destino?: string) => void;
  /** Deja de ofrecer el «+» de un puesto abierto sin compañero. */
  onCierraAbierto?: (titular: string) => void;
  /** Hay un aviso de líneas descompensadas: el «10/10» no va en verde. */
  descompensado?: boolean;
  jugadores: JugadorSesion[];
  puestoDe: PuestoDe;
  elegido: number | null;
  /** El destino que hay debajo del arrastre, para iluminar el hueco. */
  sobre: string | null;
  /** «Campo grande»: el campo puede crecer hasta 640 px. */
  grande: boolean;
  /** Las estructuras creadas por el cuerpo técnico. */
  mias: string[];
  /** Las más usadas con los jugadores que tiene este equipo (15/12/2026), de más a menos. */
  usadas?: UsoEstructura[];
  onToca: (hueco: number, huecos: Hueco[]) => void;
  onArrastra: (jugador: JugadorSesion, e: ReactPointerEvent) => void;
  onEstructura: (estructura: string) => void;
  /** Vuelve a colocar a todos según el dibujo, sin lo movido a mano. */
  onRecoloca: () => void;
  onGuardaMia: (estructura: string) => void;
  onBorraMia: (estructura: string) => void;
}) {
  const { huecos, sobran, porteros, parejas } = colocaEnEstructura(jugadores, equipo.estructura, puestoDe, equipo.orden, equipo.posiciones, equipo.pares);
  /* Los porteros no se dibujan: la cuenta es de los de campo contra los huecos de campo. */
  const total = huecosDeCampo(equipo.estructura);
  /* Los que comparten puesto ocupan un solo hueco: el compañero no cuenta. */
  const enParejas = new Set([...parejas.values()].flat().map((j) => j.id));
  const companerosFuera = sobran.filter((j) => enParejas.has(j.id)).length;
  const deCampo = jugadores.length - porteros.length - huecos.reduce((n, h) => n + (h.companeros?.length ?? 0), 0) - companerosFuera;
  const compartidos = huecos.filter((h) => h.jugador && h.companeros?.length);
  /* Todos los de campo, también los que comparten puesto (16/11/2026). */
  const todosDeCampo = jugadores.length - porteros.length;
  const abiertos = huecos.filter((h) => h.jugador && h.abierto);
  const actual = normalizaEstructura(equipo.estructura ?? "");
  /*
  | Sólo los dibujos que cuadran (30/10/2026): la lista entera pasa de cien y,
  | con 9 en el equipo, lo útil son los de 9. Los demás, a un toque con «Ver
  | todos los dibujos…»; «Crear la mía…» sigue al final.
  */
  const [verTodos, setVerTodos] = useState(false);
  /* 15/12/2026: cuadran por sus huecos DE CAMPO (los porteros van aparte): con 10, los de diez huecos. */
  const cuadran = ESTRUCTURAS.filter((e) => huecosDeCampo(e.valor) === todosDeCampo);
  const soloLosQueCuadran = !verTodos && cuadran.length > 0;
  const grupos = soloLosQueCuadran ? [{ rotulo: `Para ${todosDeCampo} (los que tiene)`, opciones: cuadran }] : gruposDeEstructuras(todosDeCampo);
  const miasVisibles = soloLosQueCuadran ? mias.filter((m) => m === actual || huecosDeCampo(m) === todosDeCampo) : mias;
  /* Las que más usáis con este número de jugadores (lo guardado), arriba del todo. */
  const usadasAqui = usadas.filter((u) => !mias.includes(u.estructura)).slice(0, 4);
  const enUsadas = new Set(usadasAqui.map((u) => u.estructura));
  const enLista = grupos.some((g) => g.opciones.some((e) => e.valor === actual)) || mias.includes(actual) || enUsadas.has(actual);
  const conocida = ESTRUCTURAS.some((e) => e.valor === actual);
  const tocado = Boolean(equipo.orden?.length || equipo.posiciones?.some(Boolean));
  const esMia = mias.includes(actual);

  /* El creador: las líneas de campo (sin el portero) y si lleva portero. */
  const [creando, setCreando] = useState<{ portero: boolean; lineas: number[] } | null>(null);

  const [refCaja, anchoCaja] = useAncho<HTMLDivElement>();
  const anchoCampo = Math.max(180, Math.min(grande ? 640 : 440, anchoCaja || 220));

  const abreCreador = () => {
    const l = lineasDe(equipo.estructura);
    const portero = conPortero(equipo.estructura) || !l.length;
    setCreando({ portero, lineas: (portero ? l.slice(1) : l).length ? (portero ? l.slice(1) : l) : [3, 2, 1] });
  };

  const textoCreado = creando ? [...(creando.portero ? [1] : []), ...creando.lineas].join("-") : "";
  const cuentaCreado = creando ? creando.lineas.reduce((s, n) => s + n, 0) + (creando.portero ? 1 : 0) : 0;

  return (
    <div className="col-span-full min-w-0 max-w-full basis-full space-y-2" onClick={(e) => e.stopPropagation()}>
      {/* 29/10/2026: con tres equipos y comodines a 1440 px se cortaban «6/6 huecos» y
          «Recolocar según el dibujo»: el desplegable tiene un ancho base y, si no cabe,
          «Crear» y el contador bajan a otra línea enteros; el pie va en dos renglones. */}
      <div className="flex min-w-0 flex-wrap items-center gap-1.5">
        <select
          value={enLista || conocida ? actual : "otra"}
          onChange={(e) => {
            if (e.target.value === "crear") return abreCreador();
            if (e.target.value === "todos") return setVerTodos(true);
            if (e.target.value === "otra") return;
            setCreando(null);
            onEstructura(e.target.value);
          }}
          className="min-w-[8rem] flex-1 basis-[10rem] rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-[13px] font-semibold text-white outline-none focus:border-[#C8A96B]/50"
          aria-label={`Estructura de ${equipo.nombre}`}
        >
          {!enLista && conocida && (
            <option value={actual} className="bg-[#11161C]">
              {actual} (la de ahora)
            </option>
          )}
          {!enLista && !conocida && (
            <option value="otra" className="bg-[#11161C]">
              {actual ? `${actual} (a mano)` : "Elige una…"}
            </option>
          )}
          {/* 27/11/2026 (jueces): «★ 1-2-3-1 (7)» salía para un equipo de 10. Con la lista corta, sólo las mías que cuadran (y la de ahora); el número dice para cuántos es. */}
          {usadasAqui.length > 0 && (
            <optgroup label={`Las que más usáis con ${todosDeCampo}`} className="bg-[#11161C]">
              {usadasAqui.map((u) => (
                <option key={`uso-${u.estructura}`} value={u.estructura} className="bg-[#11161C]">
                  {u.estructura} · {u.veces} {u.veces === 1 ? "vez" : "veces"}
                </option>
              ))}
            </optgroup>
          )}
          {miasVisibles.length > 0 && (
            <optgroup label="Mis estructuras" className="bg-[#11161C]">
              {miasVisibles.map((m) => (
                <option key={`mia-${m}`} value={m} className="bg-[#11161C]">
                  ★ {m} · para {huecosDeCampo(m)}
                </option>
              ))}
            </optgroup>
          )}
          {grupos.map((g) => (
            <optgroup key={g.rotulo} label={g.rotulo} className="bg-[#11161C]">
              {g.opciones
                .filter((e) => !mias.includes(e.valor) && !enUsadas.has(e.valor))
                .map((e) => (
                  <option key={e.valor} value={e.valor} className="bg-[#11161C]">
                    {e.rotulo}
                  </option>
                ))}
            </optgroup>
          ))}
          {soloLosQueCuadran && (
            <option value="todos" className="bg-[#11161C]">
              Ver todos los dibujos…
            </option>
          )}
          <option value="crear" className="bg-[#11161C]">
            ✎ Crear la mía…
          </option>
        </select>
        <button
          type="button"
          onClick={() => (creando ? setCreando(null) : abreCreador())}
          className={`shrink-0 whitespace-nowrap rounded-lg border px-2 py-1.5 text-[12px] font-semibold transition ${creando ? "border-[#C8A96B]/60 bg-[#C8A96B]/15 text-[#C8A96B]" : "border-white/10 text-white/70 hover:bg-white/[0.06]"}`}
          title="Crear o retocar la estructura línea a línea"
        >
          {creando ? "Cerrar" : "Crear"}
        </button>
        {/*
        | 16/11/2026 (jueces): con dos en un mismo puesto el contador decía 10/10
        | con 11 en el equipo. Ahora cuenta a TODOS los de campo (compañeros de
        | puesto incluidos) y, si pasan de los huecos, va en rojo y dice quiénes
        | comparten: se ve que hay que resolverlo (ampliar el dibujo o pasarlo).
        */}
        <span
          className={`shrink-0 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
            todosDeCampo > total
              ? "bg-red-500/15 text-red-300"
              : deCampo === total && !descompensado
                ? "bg-emerald-400/10 text-emerald-300/90"
                : "bg-amber-400/10 text-amber-300/90"
          }`}
          title={
            todosDeCampo > total
              ? `${todosDeCampo} de campo para ${total} huecos${compartidos.length ? `: ${compartidos.map((h) => yNombres([h.jugador!, ...(h.companeros ?? [])].map((j) => j.nombre))).join("; ")} comparten puesto` : ""}. Amplía el dibujo o pasa a uno a otro equipo`
              : descompensado
                ? "Los huecos están llenos, pero las líneas no van parejas entre equipos: mira el validador"
                : "Jugadores de campo del equipo / huecos del dibujo (el portero no se dibuja)"
          }
        >
          {/* Sin la palabra (05/11/2026): «9/10 huecos» se partía en «hueco s»; lo explica el title. */}
          {todosDeCampo}/{total}
        </span>
      </div>

      {creando && (
        <div className="space-y-2 rounded-xl border border-[#C8A96B]/30 bg-[#C8A96B]/[0.06] p-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <label className="mr-1 flex items-center gap-1.5 text-[12px] text-white/75">
              <input
                type="checkbox"
                checked={creando.portero}
                onChange={(e) => setCreando({ ...creando, portero: e.target.checked })}
                className="h-3.5 w-3.5 accent-[#C8A96B]"
              />
              Con portero (no se dibuja)
            </label>
            {creando.lineas.map((n, i) => (
              <span key={i} className="inline-flex items-center rounded-lg border border-white/10 bg-black/20">
                <button
                  type="button"
                  className="px-1.5 py-1 text-white/60 hover:text-white"
                  aria-label={`Quitar uno a la línea ${i + 1}`}
                  onClick={() =>
                    setCreando({
                      ...creando,
                      lineas: n <= 1 ? creando.lineas.filter((_, k) => k !== i) : creando.lineas.map((x, k) => (k === i ? x - 1 : x)),
                    })
                  }
                >
                  <Minus size={12} />
                </button>
                <span className="min-w-[1.2em] text-center text-[13px] font-bold text-white">{n}</span>
                <button
                  type="button"
                  className="px-1.5 py-1 text-white/60 hover:text-white disabled:opacity-30"
                  aria-label={`Añadir uno a la línea ${i + 1}`}
                  disabled={n >= 7}
                  onClick={() => setCreando({ ...creando, lineas: creando.lineas.map((x, k) => (k === i ? x + 1 : x)) })}
                >
                  <Plus size={12} />
                </button>
              </span>
            ))}
            <button
              type="button"
              disabled={creando.lineas.length >= 6}
              onClick={() => setCreando({ ...creando, lineas: [...creando.lineas, 1] })}
              className="rounded-lg border border-dashed border-white/25 px-2 py-1 text-[12px] text-white/70 hover:bg-white/[0.06] disabled:opacity-30"
            >
              + línea
            </button>
          </div>
          <p className="text-[11px] text-white/50">
            De atrás adelante: <b className="text-white/85">{textoCreado || "—"}</b> · {cuentaCreado} jugador{cuentaCreado === 1 ? "" : "es"}
            {deCampo !== cuentaCreado - (creando.portero ? 1 : 0) ? ` (el equipo tiene ${deCampo} de campo)` : ""}
          </p>
          <div className="flex flex-wrap gap-1.5">
            <Button tone="primary" disabled={!creando.lineas.length} onClick={() => onEstructura(textoCreado)}>
              Usar
            </Button>
            <Button
              disabled={!creando.lineas.length || mias.includes(textoCreado)}
              onClick={() => {
                onGuardaMia(textoCreado);
                onEstructura(textoCreado);
              }}
              title="La guarda arriba del desplegable, para todo el cuerpo técnico"
            >
              {mias.includes(textoCreado) ? "Ya está en mis estructuras" : "Usar y guardar en mis estructuras"}
            </Button>
          </div>
        </div>
      )}

      {total > 0 ? (
        <div ref={refCaja} className="flex w-full min-w-0 justify-center">
          <CampoEstructura
            flecha
            huecos={huecos}
            color={equipo.color}
            ancho={anchoCampo}
            elegido={elegido}
            onToca={(i) => onToca(i, huecos)}
            destinoDe={(i) => `hueco:${equipo.id}:${i}`}
            destinoParDe={(i) => `par:${equipo.id}:${huecos[i]?.jugador?.id ?? ""}`}
            campoDestino={`campo:${equipo.id}`}
            sobre={sobre}
            onArrastra={(i, e) => {
              const j = huecos[i]?.jugador;
              if (j) onArrastra(j, e);
            }}
            onArrastraCompanero={onArrastra}
          />
        </div>
      ) : (
        <p className="text-[11px] text-white/40">Elige una estructura o créala con «Crear».</p>
      )}
      {/*
      | PUESTOS COMPARTIDOS (07/11/2026): debajo del campo, quiénes comparten y
      | un botón para que ese mismo puesto se comparta también en los demás
      | equipos (si tienen a alguien fuera del dibujo, se le pone ahí; si no, el
      | puesto queda con un «+» donde soltar al que lo comparta).
      */}
      {/* 07/11/2026: con dos o más, una sola línea plegable («7 puestos compartidos») en vez de siete avisos seguidos. */}
      {compartidos.length > 1 && (
        <details className="group rounded-lg border border-[#C8A96B]/25 bg-[#C8A96B]/[0.04] px-2 py-1.5 text-[11px] text-white/75">
          <summary className="cursor-pointer select-none font-semibold text-white/85">
            {compartidos.length} puestos compartidos
            <span className="ml-1 font-normal text-white/50">
              · {compartidos.map((h) => yNombres([h.jugador!, ...(h.companeros ?? [])].map((j) => j.nombre.split(" ")[0]))).join(" · ")}
            </span>
          </summary>
          <ul className="mt-2 flex flex-col gap-1.5" aria-label="Puestos compartidos">
            {compartidos.map((h) => (
              <li key={h.jugador!.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-[#C8A96B]/20 px-2 py-1.5">
                <span className="min-w-0">
                  <b className="text-white/90">{yNombres([h.jugador!, ...(h.companeros ?? [])].map((j) => j.nombre))}</b>
                </span>
                {onCompartirEnOtros && otrosEquipos.length > 0 && (
                  <span className="flex flex-wrap gap-1">
                    {otrosEquipos.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => onCompartirEnOtros(h, o.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/[0.04] px-2 py-0.5 text-[11px] font-semibold text-white/80 transition hover:border-[#C8A96B]/50 hover:text-white"
                        title={`El mismo puesto, compartido también en ${o.nombre}`}
                      >
                        <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: o.color }} />
                        También en {o.nombre || "el otro"}
                      </button>
                    ))}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
      {compartidos.length === 1 && (
        <ul className="flex flex-col gap-1.5" aria-label="Puestos compartidos">
          {compartidos.map((h) => (
            <li key={h.jugador!.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-[#C8A96B]/25 bg-[#C8A96B]/[0.06] px-2 py-1.5 text-[11px] text-white/75">
              <span className="min-w-0">
                <b className="text-white/90">{yNombres([h.jugador!, ...(h.companeros ?? [])].map((j) => j.nombre))}</b> comparten puesto
              </span>
              {onCompartirEnOtros && otrosEquipos.length > 0 && (
                <span className="flex flex-wrap gap-1">
                  {otrosEquipos.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onCompartirEnOtros(h)}
                      className="rounded-md border border-[#C8A96B]/50 bg-[#C8A96B]/15 px-2 py-0.5 text-[11px] font-semibold text-[#E9D5A8] transition hover:bg-[#C8A96B]/25"
                      title="El mismo puesto, compartido también en los demás equipos"
                    >
                      Compartirlo también en los demás
                    </button>
                  )}
                  {otrosEquipos.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => onCompartirEnOtros(h, o.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/[0.04] px-2 py-0.5 text-[11px] font-semibold text-white/80 transition hover:border-[#C8A96B]/50 hover:text-white"
                      title={`El mismo puesto, compartido también en ${o.nombre}`}
                    >
                      <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: o.color }} />
                      También en {o.nombre || "el otro"}
                    </button>
                  ))}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {abiertos.length > 0 && (
        <ul className="flex flex-col gap-1.5" aria-label="Puestos abiertos para compartir">
          {abiertos.map((h) => (
            <li key={h.jugador!.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-dashed border-[#C8A96B]/40 px-2 py-1.5 text-[11px] text-white/70">
              <span className="min-w-0">
                El puesto de <b className="text-white/90">{h.jugador!.nombre}</b> está abierto: suelta en el «+» a quien lo comparte.
              </span>
              {onCierraAbierto && (
                <button
                  type="button"
                  onClick={() => onCierraAbierto(h.jugador!.id)}
                  className="rounded-md border border-white/15 px-2 py-0.5 text-[11px] font-semibold text-white/70 transition hover:border-white/30 hover:text-white"
                >
                  No compartir
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {porteros.length > 0 && (
        <p className="text-[11px] text-white/55">
          {porteros.length === 1 ? "Portero" : "Porteros"} (fuera del campograma): <b className="text-white/80">{porteros.map((j) => j.nombre).join(", ")}</b>
        </p>
      )}
      {sobran.length > 0 && (
        <p className="text-[11px] text-amber-300/90">
          Fuera del dibujo: {sobran.map((j) => j.nombre).join(", ")}. Arrástralos a un punto del campo para colocarlos.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {elegido !== null ? (
          <p className="min-w-0 basis-full text-[11px] text-[#C8A96B]">Toca otro jugador o un hueco libre para cambiarlos.</p>
        ) : (
          <p className="min-w-0 basis-full text-[11px] text-white/40">
            Arrastra a un jugador a cualquier punto del campo, a otro hueco o a otro equipo; o toca dos para cambiarlos.
          </p>
        )}
        {tocado && (
          <button type="button" onClick={onRecoloca} className="whitespace-normal text-left text-[11px] font-semibold text-white/60 underline-offset-2 hover:text-white hover:underline">
            Recolocar según el dibujo
          </button>
        )}
        {esMia && (
          <button
            type="button"
            onClick={() => onBorraMia(actual)}
            className="text-[11px] text-white/40 underline-offset-2 hover:text-rose-300 hover:underline"
            title="Quitarla de «Mis estructuras» (los equipos que la usan la conservan)"
          >
            Quitar de mis estructuras
          </button>
        )}
      </div>
    </div>
  );
}

/** Los petos: una fila de muestras. */
function Paleta({ valor, onElige, onCierra }: { valor: string; onElige: (c: string) => void; onCierra: () => void }) {
  return (
    <div
      className="absolute left-0 top-full z-30 mt-1 grid w-[220px] grid-cols-6 gap-1.5 rounded-xl border border-white/15 bg-[#11161C] p-2 shadow-2xl"
      onClick={(e) => e.stopPropagation()}
    >
      {COLORES.map((c) => (
        <button
          key={c.valor}
          type="button"
          title={c.nombre}
          onClick={() => {
            onElige(c.valor);
            onCierra();
          }}
          className={`h-7 w-7 rounded-full border-2 transition hover:scale-110 ${
            c.valor.toLowerCase() === valor.toLowerCase() ? "border-[#C8A96B]" : "border-white/15"
          }`}
          style={{ background: c.valor }}
        />
      ))}
    </div>
  );
}

/** «CASTILLA SABADO» de la hoja → «Castilla sábado» (05/11/2026). */
function tituloLegible(texto: string) {
  const base = texto === texto.toUpperCase() && /[A-ZÁÉÍÓÚÑ]{3}/.test(texto) ? texto.toLowerCase() : texto;
  const conTildes = base
    .replace(/\bsabado\b/gi, (m) => (m[0] === "S" ? "Sábado" : "sábado"))
    .replace(/\bmiercoles\b/gi, (m) => (m[0] === "M" ? "Miércoles" : "miércoles"))
    .replace(/\bcompetcion\b|\bcompeticion\b/gi, "competición")
    .replace(/\bsesion\b/gi, (m) => (m[0] === "S" ? "Sesión" : "sesión"));

  return conTildes.charAt(0).toUpperCase() + conTildes.slice(1);
}

function Muestra({ color, onCambia, titulo }: { color: string; onCambia: (c: string) => void; titulo: string }) {
  const [abierta, setAbierta] = useState(false);

  useEffect(() => {
    if (!abierta) return;

    const cierra = () => setAbierta(false);

    window.addEventListener("click", cierra);

    return () => window.removeEventListener("click", cierra);
  }, [abierta]);

  return (
    <span className="relative inline-flex" data-muestra>
      <button
        type="button"
        title={titulo}
        onClick={(e) => {
          e.stopPropagation();
          setAbierta((v) => !v);
        }}
        className="h-5 w-5 rounded-full border-2 border-white/60 shadow"
        style={{ background: color }}
      />
      {abierta && <Paleta valor={color} onElige={onCambia} onCierra={() => setAbierta(false)} />}
    </span>
  );
}

function Contador({ valor, min, max, onCambia }: { valor: number; min: number; max: number; onCambia: (n: number) => void }) {
  return (
    <span className="inline-flex items-center rounded-xl border border-white/10 bg-white/[0.03]">
      <button
        type="button"
        aria-label="Menos"
        disabled={valor <= min}
        onClick={() => onCambia(valor - 1)}
        className="px-2 py-1.5 text-white/60 transition hover:text-white disabled:opacity-30"
      >
        <Minus size={13} />
      </button>
      <span className="w-6 text-center text-sm font-semibold tabular-nums text-white">{valor}</span>
      <button
        type="button"
        aria-label="Más"
        disabled={valor >= max}
        onClick={() => onCambia(valor + 1)}
        className="px-2 py-1.5 text-white/60 transition hover:text-white disabled:opacity-30"
      >
        <Plus size={13} />
      </button>
    </span>
  );
}

/**
 * Lo que se ha leído de la lista pegada, antes de crear nada (21/10/2026):
 * título, cuántos hacen la sesión y cuántos son baja y por qué. Con la sesión
 * ya hecha, además quién entra y quién sale. Así un listado mal copiado (sin
 * guiones, o con el apartado de lesionados pegado al de disponibles) se ve
 * antes de hacer equipos con él.
 */
/** Por dónde va la descarga en segundo plano con este título (null si no hay ninguna en marcha). */
function useTrabajoEnMarcha(titulo: string) {
  return useSyncExternalStore(
    descargas.suscribe,
    () => descargas.foto().trabajos.find((t) => t.titulo === titulo && (t.estado === "esperando" || t.estado === "en-marcha"))?.texto ?? null,
    () => null,
  );
}

function LecturaLista({ texto, sesion, esPorteroNombre }: { texto: string; sesion?: SesionEquipos | null; esPorteroNombre?: (nombre: string) => boolean }) {
  const leida = useMemo(() => leeLista(texto), [texto]);

  /* 16/11/2026: los porteros (marcados en la lista o por la plantilla) van aparte y no cuentan. */
  const lista = useMemo(() => {
    if (!esPorteroNombre) return leida;

    const deLaPlantilla = leida.jugadores.filter((j) => esPorteroNombre(j.nombre)).map((j) => j.nombre);

    return deLaPlantilla.length
      ? { ...leida, jugadores: leida.jugadores.filter((j) => !esPorteroNombre(j.nombre)), porteros: [...leida.porteros, ...deLaPlantilla] }
      : leida;
  }, [leida, esPorteroNombre]);

  if (!texto.trim()) return null;

  const disponibles = lista.jugadores.filter((j) => !j.baja);
  const motivos = new Map<string, number>();

  for (const j of lista.jugadores) if (j.baja) motivos.set(j.baja, (motivos.get(j.baja) ?? 0) + 1);

  const antes = new Set((sesion?.jugadores ?? []).map((j) => claveNombre(j.nombre)));
  const ahora = new Set(lista.jugadores.map((j) => claveNombre(j.nombre)));
  const entran = sesion ? lista.jugadores.filter((j) => !antes.has(claveNombre(j.nombre))) : [];
  const salen = sesion ? sesion.jugadores.filter((j) => !ahora.has(claveNombre(j.nombre))) : [];

  return (
    <div aria-live="polite" className="mt-3 space-y-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-[12px] text-white/70">
      {lista.jugadores.length ? (
        <>
          <p>
            <b className="text-white">{lista.titulo}</b>
            {" · "}
            <b className="tabular-nums text-white">{disponibles.length}</b> disponibles
            {[...motivos].map(([m, n]) => (
              <span key={m}>
                {" · "}
                <b className="tabular-nums text-white">{n}</b> {m.toLowerCase()}
              </span>
            ))}
          </p>
          {lista.porteros.length > 0 && <p className="text-white/50">Porteros aparte: {lista.porteros.join(", ")}</p>}
          {lista.repetidos.length > 0 && (
            <p className="flex items-start gap-1.5 text-amber-200">
              <AlertTriangle size={13} className="mt-0.5 shrink-0" /> Sale dos veces: {lista.repetidos.join(", ")}
            </p>
          )}
          {sesion && (entran.length > 0 || salen.length > 0) && (
            <p>
              {entran.length > 0 && (
                <>
                  Entran: <b className="text-emerald-300">{entran.map((j) => j.nombre).join(", ")}</b>.{" "}
                </>
              )}
              {salen.length > 0 && (
                <>
                  Salen de todas las tareas: <b className="text-red-300">{salen.map((j) => j.nombre).join(", ")}</b>.
                </>
              )}
            </p>
          )}
          {sesion && !entran.length && !salen.length && <p>Los mismos jugadores: nadie entra ni sale.</p>}
        </>
      ) : (
        <p className="flex items-start gap-1.5 text-amber-200">
          <AlertTriangle size={13} className="mt-0.5 shrink-0" /> No leo ningún jugador. Cada uno en su línea, empezando por un guion: «- OSCAR NAASEI».
        </p>
      )}
    </div>
  );
}

const ICONO_AVISO = {
  error: <X size={13} className="mt-0.5 shrink-0 text-red-300" />,
  aviso: <AlertTriangle size={13} className="mt-0.5 shrink-0 text-amber-300" />,
  info: <Info size={13} className="mt-0.5 shrink-0 text-sky-300" />,
  ok: <Check size={13} className="mt-0.5 shrink-0 text-emerald-300" />,
};

/** «Jue 12/11», para el titular (16/11/2026). */
function fechaCortaTitular(iso: string) {
  const d = new Date(`${iso}T12:00:00Z`);

  if (Number.isNaN(d.getTime())) return "";

  return `${["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"][d.getUTCDay()]} ${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

/*
| LA LISTA DE OTRO DÍA, CON LA FECHA DE HOY (26/12/2026). El analista:
| «sesión de hoy debería ser mucho más fácil de rellenar». Casi todos los
| días la lista es la del anterior: en vez de ir a WhatsApp, copiar y pegar,
| se parte de la última guardada. En su título se cambia la fecha (y el día
| de la semana, si lo trae) por la del día que toca, así la sesión nace con
| su fecha y su texto dice el día bueno.
*/
const DIAS_LISTA = ["DOMINGO", "LUNES", "MARTES", "MIÉRCOLES", "JUEVES", "VIERNES", "SÁBADO"];

function listaConOtraFecha(texto: string, iso: string) {
  const d = new Date(`${iso}T12:00:00Z`);

  if (Number.isNaN(d.getTime())) return texto;

  const lineas = texto.split("\n");
  const primera = lineas.findIndex((l) => /[A-Za-zÁÉÍÓÚÑáéíóúñ]/.test(l));

  if (primera < 0) return texto;

  lineas[primera] = lineas[primera]
    .replace(/(\d{1,2})([/.-])(\d{1,2})\2(\d{2,4})/, (_m, _d, sep: string, _mes, anio: string) =>
      [iso.slice(8, 10), iso.slice(5, 7), anio.length === 2 ? iso.slice(2, 4) : iso.slice(0, 4)].join(sep),
    )
    .replace(/\b(lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo)\b/i, (dia: string) => {
      const nuevo = DIAS_LISTA[d.getUTCDay()];

      return dia === dia.toUpperCase() ? nuevo : nuevo.charAt(0) + nuevo.slice(1).toLowerCase();
    });

  return lineas.join("\n");
}

/** «ANALÍTICA» → «Analítica»: el nombre de la tarea sin gritar en el titular. */
function tituloTarea(nombre: string) {
  const limpio = nombre.trim();

  return limpio === limpio.toUpperCase() ? limpio.charAt(0) + limpio.slice(1).toLowerCase() : limpio;
}

/* ------------------------------------------------------------------ */
/*  LA PÁGINA                                                          */
/* ------------------------------------------------------------------ */

export default function JugadoresSesionPage() {
  const {
    value: almacen,
    setValue: escribeAlmacen,
    status,
    localOnly,
    lastSavedAt,
    sinGuardar,
    guardaYa,
    reload,
  } = useRemoteDoc<AlmacenEquipos>({
    key: "jugadores-sesion",
    kind: "jugadores-sesion",
    fallback: ALMACEN_VACIO,
  });

  /*
  | La carga con tiempo límite (30/10/2026). Si el servidor no contesta, la
  | petición se queda colgada y la pantalla, en «Cargando…» para siempre. A
  | los 15 s se avisa con «Reintentar». Se cuenta por intento: al reintentar,
  | el aviso del anterior no vale, sin tener que borrarlo dentro de un efecto.
  */
  const [intentoCarga, setIntentoCarga] = useState(0);
  const [agotadoEn, setAgotadoEn] = useState(-1);
  /* En el móvil los ajustes de la tarea van plegados (05/11/2026): el primer campo salía a 2.000 px. */
  const [ajustesMovil, setAjustesMovil] = useState(false);
  /* Formato y «Al soltar» plegados mientras estén en su valor de siempre (07/11/2026). */
  const [masOpciones, setMasOpciones] = useState(false);

  useEffect(() => {
    if (status !== "loading") return;

    const reloj = setTimeout(() => setAgotadoEn(intentoCarga), 15_000);

    return () => clearTimeout(reloj);
  }, [status, intentoCarga]);

  const cargaAgotada = status === "loading" && agotadoEn === intentoCarga;

  const reintentaCarga = () => {
    setIntentoCarga((n) => n + 1);
    reload();
  };

  /* El menú «Más» de la cabecera: se cierra al tocar fuera. */
  const menuMas = useRef<HTMLDetailsElement>(null);
  /* El «Más» de las acciones de la tarea (11/11/2026): igual, se cierra al tocar fuera. */
  const menuTarea = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const fuera = (e: PointerEvent) => {
      for (const menu of [menuMas.current, menuTarea.current]) {
        if (menu?.open && !menu.contains(e.target as Node)) menu.removeAttribute("open");
      }
    };

    document.addEventListener("pointerdown", fuera);

    return () => document.removeEventListener("pointerdown", fuera);
  }, []);

  /*
  | Deshacer y rehacer. Con prisa se suelta a alguien en el equipo que no es,
  | o se sortea sin querer encima de unos equipos hechos a mano: cada cambio
  | guarda cómo estaba todo antes (los 60 últimos).
  |
  | 21/10/2026: escribir un nombre (de la tarea o de un equipo) es UN paso, no
  | uno por letra: los cambios seguidos del mismo `grupo` en menos de 1,5 s se
  | juntan. Y lo deshecho se puede rehacer (Ctrl+Y o Ctrl+Mayús+Z) hasta que
  | se cambie otra cosa.
  */
  const historia = useRef<AlmacenEquipos[]>([]);

  const futuro = useRef<AlmacenEquipos[]>([]);

  const ultimoGrupo = useRef<{ clave: string; t: number } | null>(null);

  const almacenAhora = useRef(almacen);

  useEffect(() => {
    almacenAhora.current = almacen;
  }, [almacen]);

  const [pasos, setPasos] = useState({ atras: 0, adelante: 0 });

  const setAlmacen = useCallback(
    (cambio: (actual: AlmacenEquipos) => AlmacenEquipos, grupo?: string) => {
      const ahora = Date.now();
      const previo = ultimoGrupo.current;
      const seguido = Boolean(grupo) && previo !== null && previo.clave === grupo && ahora - previo.t < 1500;

      if (!seguido) historia.current = [...historia.current.slice(-59), almacenAhora.current];

      ultimoGrupo.current = grupo ? { clave: grupo, t: ahora } : null;
      futuro.current = [];

      setPasos({ atras: historia.current.length, adelante: 0 });

      escribeAlmacen(cambio);
    },
    [escribeAlmacen],
  );

  const deshaz = useCallback(() => {
    const previo = historia.current.pop();

    if (previo) {
      futuro.current = [...futuro.current, almacenAhora.current];
      escribeAlmacen(previo);
    }

    ultimoGrupo.current = null;
    setPasos({ atras: historia.current.length, adelante: futuro.current.length });
  }, [escribeAlmacen]);

  const rehaz = useCallback(() => {
    const siguiente = futuro.current.pop();

    if (siguiente) {
      historia.current = [...historia.current, almacenAhora.current];
      escribeAlmacen(siguiente);
    }

    ultimoGrupo.current = null;
    setPasos({ atras: historia.current.length, adelante: futuro.current.length });
  }, [escribeAlmacen]);

  /* El puesto de cada uno: el puesto a mano manda; si no, el de la plantilla. */
  const { players: plantilla } = usePlayers();

  const sesiones = useMemo(
    () =>
      [...(almacen.sesiones ?? [])]
        /* Los nombres pegados de WhatsApp con «_…_» se ven limpios (el id no cambia). */
        .map((s) => (s.jugadores.some((j) => limpiaJugador(j) !== j) ? { ...s, jugadores: s.jugadores.map(limpiaJugador) } : s))
        .sort((a, b) => (b.fecha ?? b.creadaEn).localeCompare(a.fecha ?? a.creadaEn)),
    [almacen.sesiones],
  );

  const [sesionId, setSesionId] = useState<string | null>(null);

  /*
  | LA FECHA PEDIDA (24/10/2026): «?fecha=2026-10-21» abre la sesión de ese
  | día (los enlaces del microciclo y del análisis llegan así). Si no la hay,
  | se ofrece crearla y sus tareas salen del microciclo. Se lee tras montar:
  | en el servidor no hay dirección.
  */
  const [fechaDeLaDireccion, setFechaPedida] = useState<string | null>(null);

  useEffect(() => {
    const id = setTimeout(() => {
      const f = new URLSearchParams(window.location.search).get("fecha");

      if (f && /^\d{4}-\d{2}-\d{2}$/.test(f)) setFechaPedida(f);
    }, 0);

    return () => clearTimeout(id);
  }, []);

  /*
  | EL DÍA DE HOY (16/11/2026, jueces): sin «?fecha», la pantalla se abría en
  | la última sesión guardada (el 12/11) aunque el micro 22 ya tuviera sus
  | tareas del 16. Ahora abre en el día de trabajo de hoy de la semana común
  | (hooks/useSemanaDeHoy.ts): hoy si se entrena, si no el próximo con tareas.
  | Si aún no hay sesión de ese día, se dice con sus tareas planificadas.
  */
  const { semana: semanaHoy, registro: registroComun, hoy } = useSemanaDeHoy();

  /*
  | HOY, LA PRÓXIMA O LA ÚLTIMA (01/12/2026, experto de fútbol: el martes
  | abría en la del sábado 28/11 y no en la del miércoles 02/12). Sin
  | «?fecha», por este orden: la sesión guardada de HOY; si no, el día de
  | trabajo de la semana común (hoy si se entrena, si no el próximo con
  | tareas); si la semana no lo da (entre dos micros), la próxima fecha con
  | tareas planificadas en el registro. Sólo si no hay ninguna, la última
  | guardada. Si la de hoy o la próxima aún no está creada, arriba se dice
  | con sus tareas y «Crear la sesión»; la última queda a un toque, detrás.
  */
  const hoyGuardada = hoy ? sesionDeFecha(sesiones, hoy) : null;
  const proximaDelRegistro = useMemo(() => {
    if (!hoy) return null;

    const fechas = [...new Set(registroComun.map((t) => fechaIsoDeHoja(t.fecha)).filter((f): f is string => Boolean(f) && f >= hoy))].sort();

    return fechas.find((f) => planDeRegistro(registroComun, f).length > 0) ?? null;
  }, [registroComun, hoy]);
  const deHoy = !fechaDeLaDireccion && !hoyGuardada && semanaHoy?.diaDeTrabajo ? semanaHoy.diaDeTrabajo : null;
  const fechaAuto = hoyGuardada ? hoy : (deHoy?.fecha ?? proximaDelRegistro);
  const fechaPedida = fechaDeLaDireccion ?? fechaAuto ?? null;

  /* «Ver la última guardada» desde la tarjeta de la fecha pedida sin sesión. */
  const ultimaGuardada = sesiones[0] ?? null;

  const sesionGuardada =
    sesiones.find((s) => s.id === sesionId) ??
    (fechaPedida ? sesionDeFecha(sesiones, fechaPedida) : null) ??
    /* La pedida sin sesión no se tapa con otra: la última espera detrás de su botón. */
    (fechaPedida ? null : ultimaGuardada);

  const fichasPlantilla = useMemo(() => plantilla.map((p) => ({ nombre: p.nombre, apodo: p.apodo, posicion: p.posicion })), [plantilla]);
  /*
  | 16/12/2026 (jueces): el nombre como en la plantilla. La lista del delegado
  | llega sin tildes («JESUS FORTEA», «DANIEL YAÑEZ»); si casa letra a letra
  | (sin contar tildes ni mayúsculas) con uno solo de la plantilla, se escribe
  | como allí («JESÚS FORTEA», «DANIEL YÁÑEZ»). Sólo se pinta: lo guardado no cambia.
  */
  const nombreDePlantilla = useMemo(() => {
    const mapa = new Map<string, string | null>();
    for (const p of plantilla) {
      const k = claveNombre(p.nombre ?? "");
      if (k) mapa.set(k, mapa.has(k) ? null : String(p.nombre).toUpperCase());
    }
    return mapa;
  }, [plantilla]);

  /* Lo aprendido de todas las sesiones (dónde coloca el cuerpo técnico a cada uno y lo que se le ha puesto a mano). */
  const aprendido = useMemo(() => aprendePosiciones(almacen), [almacen]);

  /*
  | El puesto de cada uno (02/11/2026, lib/sesion-equipos/puestos.ts): a mano
  | en la sesión > fijado en su ficha > para los que suben del RMC o del
  | Juvenil A, lo aprendido y después la plantilla; para los del Castilla, la
  | plantilla y después lo aprendido. Con lo que necesita la colocación
  | colgado: dónde juega cada uno y su grupo fino para repartir parejo.
  */
  const puestos = useMemo(
    () => puestosDeLaSesion(sesionGuardada?.jugadores ?? [], fichasPlantilla, almacen, aprendido),
    [sesionGuardada, fichasPlantilla, almacen, aprendido],
  );

  const { puestosAuto, fichas: demarcacionesAuto, demarcacionDe, puestoDe, resuelve: origenDeDemarcacion } = puestos;

  /*
  | LOS PORTEROS, APARTE (16/11/2026). El analista: «a los porteros que no
  | los contabilice ni en jugadores sesión, que llevan un registro
  | independiente». Toda la pantalla trabaja sobre esta sesión sin porteros:
  | ni en los equipos, ni en el reparto, ni en las cifras. Lo guardado antes
  | con un portero dentro de un equipo se lee sin él (`apartaPorteros`); sólo
  | queda su nombre en «Porteros aparte».
  */
  const sesion = useMemo(
    () => (sesionGuardada ? apartaPorteros(sesionGuardada, (j) => puestoDe(limpiaJugador(j)) === "POR") : null),
    [sesionGuardada, puestoDe],
  );

  /* Para lo que se pega (nueva sesión o lista nueva): fuera los porteros antes de guardar. */
  const sinPorterosDeLista = useCallback(
    (s: SesionEquipos) => {
      const suyos = puestosDeLaSesion(s.jugadores.map(limpiaJugador), fichasPlantilla, almacen, aprendido).puestoDe;

      return apartaPorteros(s, (j) => suyos(limpiaJugador(j)) === "POR");
    },
    [fichasPlantilla, almacen, aprendido],
  );

  /* Lo mismo para la vista previa de la lista pegada, nombre a nombre. */
  const esPorteroNombre = useCallback(
    (nombre: string) => {
      const j: JugadorSesion = { id: "vista-previa", nombre };

      return puestosDeLaSesion([j], fichasPlantilla, almacen, aprendido).puestoDe(j) === "POR";
    },
    [fichasPlantilla, almacen, aprendido],
  );

  const faltaLaPedida = Boolean(fechaPedida) && !sesionDeFecha(sesiones, fechaPedida ?? "");

  const [pedida, setPedida] = useState(0);

  const activa = sesion ? Math.min(pedida, Math.max(0, sesion.tareas.length - 1)) : 0;

  /*
  | En el móvil la tira de tareas se desliza (12/12/2026): la elegida, a la
  | vista. Sólo se mueve la tira, nunca la página (scrollIntoView la bajaría).
  */
  const tira = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const caja = tira.current;
    const boton = caja?.querySelector<HTMLElement>('[aria-current="true"]');

    if (!caja || !boton || caja.scrollWidth <= caja.clientWidth) return;

    /* La tira es `relative`: offsetLeft se mide desde ella, sin el desplazamiento. */
    const izq = boton.offsetLeft;

    if (izq < caja.scrollLeft || izq + boton.offsetWidth > caja.scrollLeft + caja.clientWidth) caja.scrollTo({ left: Math.max(0, izq - 16), behavior: "smooth" });
  }, [activa, sesion?.id]);

  const tareaBase = sesion?.tareas[activa] ?? null;

  /*
  | EL MOMENTO QUE SE EDITA (08/10/2026): el inicio o «tras el cambio», si la
  | tarea lo tiene. Todo lo de abajo trabaja sobre `tarea`, que es la tarea
  | tal y como está en ese momento; `cambiaTarea` devuelve lo editado a su
  | sitio (ver lib/sesion-equipos/cambio.ts).
  */
  const [faseElegida, setFase] = useState<Fase>("inicio");

  const fase: Fase = tareaBase?.cambio ? faseElegida : "inicio";

  const tarea = useMemo(() => (tareaBase && fase === "cambio" ? vistaCambio(tareaBase) : tareaBase), [tareaBase, fase]);

  /* Al soltar a un jugador encima de otro: se cambian de sitio o comparten puesto. */
  const [modoSoltar, setModoSoltar] = useState<"cambiar" | "compartir">("cambiar");

  /*
  | Tres vistas (14/10/2026): hacer los equipos, las diapositivas (ver,
  | presentar, exportar) y la plantilla del día. Antes todo iba en un scroll
  | y la plantilla quedaba al fondo, debajo de la diapositiva.
  */
  const [vista, setVista] = usePestanaUrl<"equipos" | "diapositivas" | "plantilla">("vista", ["equipos", "diapositivas", "plantilla"], "equipos");

  const [elegido, setElegido] = useState<string | null>(null);

  /* El arrastre en curso (con el dedo o el ratón) y la caja que hay debajo. */
  const [arrastre, setArrastre] = useState<{ id: string; nombre: string; color?: string; x: number; y: number } | null>(null);

  const [sobre, setSobre] = useState<string | null>(null);

  /* Al soltar tras arrastrar, el navegador manda además un clic: no es elegir. */
  const acabaDeArrastrar = useRef(false);

  /* En el campograma: el hueco tocado, a la espera del segundo. */
  /* 12/12/2026: con el id del jugador tocado, para su barra (ficha, seguimiento, cancelar). */
  type HuecoTocado = { equipo: string; hueco: number; jugador?: string };
  const [huecoTocadoBruto, setHuecoTocadoBruto] = useState<(HuecoTocado & { de: unknown }) | null>(null);
  /* Revisión 12/12: atado a la sesión en que se tocó. Si la sesión cambia (vaciar, proponer, deshacer…),
     el hueco ya no es el mismo: se suelta solo y la barra de abajo no se queda colgada. */
  const huecoTocado: HuecoTocado | null = huecoTocadoBruto && huecoTocadoBruto.de === sesion ? huecoTocadoBruto : null;
  /* La sesión vista por el setter en el momento del toque: así el setter es estable (no cambia con cada edición). */
  const sesionActual = useRef(sesion);
  useEffect(() => {
    sesionActual.current = sesion;
  }, [sesion]);
  const setHuecoTocado = useCallback((h: HuecoTocado | null) => setHuecoTocadoBruto(h ? { ...h, de: sesionActual.current } : null), []);

  /* Esc suelta al jugador tocado en el campo, como al elegido. */
  useEffect(() => {
    if (!huecoTocado) return;

    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") setHuecoTocado(null);
    };

    window.addEventListener("keydown", tecla);

    return () => window.removeEventListener("keydown", tecla);
  }, [huecoTocado, setHuecoTocado]);

  /* «Campo grande»: menos campos por fila y cada uno más grande, para colocar con calma. */
  const [campoGrande, setCampoGrande] = useState(false);

  /*
  | 15/12/2026 (el analista: «que se puedan usar las opciones de propuesta o
  | de número de equipos a la vez que se ven los campogramas y los
  | jugadores»): cuando los ajustes de la tarea se van por arriba al bajar a
  | los equipos, una barra fija con lo de siempre se queda encima de ellos.
  */
  const [ajustesEl, setAjustesEl] = useState<HTMLDivElement | null>(null);
  /* 16/12/2026 (jueces): la columna propia del panel de herramientas en portátil (antes flotaba fijo encima de la página). */
  const [slotPanel, setSlotPanel] = useState<HTMLDivElement | null>(null);

  /* Las estructuras creadas por el cuerpo técnico: viajan en el documento, las ve todo el mundo. */
  const misEstructuras = useMemo(() => almacen.estructuras ?? [], [almacen.estructuras]);
  /* 15/12/2026: cuántas veces se ha usado cada dibujo con cada número de jugadores (todo lo guardado). */
  const usoEstructuras = useMemo(() => usoDeEstructuras(almacen), [almacen]);

  const arrastrado = useRef<string | null>(null);

  const [dialogo, setDialogo] = useState<null | "nueva" | "lista">(null);

  const [texto, setTexto] = useState("");

  const [presentando, setPresentando] = useState(false);


  /*
  | Con la cabecera de la tarea por defecto (21/10/2026): la imagen que va al
  | grupo tiene que decir qué tarea es y de qué día. Sólo equipos, desmarcándola.
  */
  /*
  | Y la LIMPIA (07/11/2026): sólo el título de la tarea y los campos, con los
  | nombres más grandes. Es una de las tres formas de la imagen; las otras dos
  | siguen como estaban (con cabecera, o sólo los equipos).
  */
  const [formaLamina, setFormaLamina] = useState<"cabecera" | "equipos" | "limpia">("cabecera");
  const conCabecera = formaLamina === "cabecera";
  const limpia = formaLamina === "limpia";

  /*
  | LA TAREA DE LA HOJA (21/10/2026). Lo que el cuerpo técnico escribió en el
  | registro de tareas para el día de la sesión (formato, espacio, tiempo,
  | contenido) y el micro, el rival y el MD: salen en la diapositiva. Sólo se
  | lee; si la hoja no tiene el día, la diapositiva queda como estaba.
  */
  /* 16/11/2026: el registro y la semana de hoy, de la fuente común de las pantallas de planificación. */
  const registro: RegistroTarea[] = registroComun;

  /*
  | EL MICROCICLO DEL DÍA (24/10/2026). Las tareas planificadas para la fecha
  | de la sesión, cada tarea de la sesión atada a la suya (por la firma que
  | guarda, el código, el nombre o el orden: lib/sesion-dia/conexion.ts), y
  | lo que concluyó el análisis de entrenamiento de ese día por tarea.
  */
  const fechaSesion = sesion?.fecha;

  const planSesion = useMemo(() => planDeRegistro(registro, fechaSesion), [registro, fechaSesion]);

  /*
  | 29/10/2026: el selector de sesiones, agrupado por microciclo
  | («Micro 19 · FC Cartagena»). El micro sale del plan de ese día en la hoja;
  | las sesiones seguidas del mismo micro van juntas (ya vienen por fecha). Una
  | sesión sin plan en la hoja va suelta, sin grupo.
  */
  const gruposSesiones = useMemo(() => {
    const grupos: { clave: string; rotulo: string; sesiones: { s: (typeof sesiones)[number]; i: number }[] }[] = [];

    sesiones.forEach((s, i) => {
      const plan = planDeRegistro(registro, s.fecha)[0];
      const rotulo = plan?.micro ? `Micro ${plan.micro}${plan.rival ? ` · ${plan.rival}` : ""}` : "";
      const ultimo = grupos[grupos.length - 1];

      if (ultimo && ultimo.rotulo === rotulo) ultimo.sesiones.push({ s, i });
      else grupos.push({ clave: `${rotulo || "suelta"}-${i}`, rotulo, sesiones: [{ s, i }] });
    });

    return grupos;
  }, [sesiones, registro]);

  const enlacePlan = useMemo(() => (sesion ? enlaza(sesion.tareas, planSesion) : []), [sesion, planSesion]);

  const cambiosPlan = useMemo(() => (sesion ? cambiosDelPlan(sesion, planSesion) : null), [sesion, planSesion]);

  const fechasSesion = useMemo(() => (fechaSesion ? [fechaSesion] : []), [fechaSesion]);

  const { entrenos } = useDiasConectados(fechasSesion, { equipos: false });

  const resultados = useMemo(() => {
    const dia = fechaSesion ? entrenos[fechaSesion] : undefined;

    return resultadosPorTarea(dia?.sesion, dia?.analisis, planSesion);
  }, [entrenos, fechaSesion, planSesion]);

  const resultadosDe = (i: number) => {
    const k = enlacePlan[i];

    return k === null || k === undefined ? [] : (resultados.porTarea.get(k) ?? []);
  };

  /* ---------------- escribir ---------------- */

  const cambiaSesion = useCallback(
    (id: string, cambio: (s: SesionEquipos) => SesionEquipos, grupo?: string) =>
      setAlmacen(
        (actual) => ({
          ...actual,
          sesiones: (actual.sesiones ?? []).map((s) => (s.id === id ? cambio(s) : s)),
        }),
        grupo,
      ),
    [setAlmacen],
  );

  const cambiaTarea = useCallback(
    (cambio: (t: TareaEquipos) => TareaEquipos, grupo?: string) => {
      if (!sesion || !tarea) return;

      cambiaSesion(
        sesion.id,
        (s) => ({
          ...s,
          tareas: s.tareas.map((t) => {
            if (t.id !== tarea.id) return t;

            /* Tras el cambio: se edita la vista y se guarda en su sitio, sin tocar el inicio. */
            return fase === "cambio" && t.cambio ? guardaVistaCambio(t, cambio(vistaCambio(t))) : cambio(t);
          }),
        }),
        grupo,
      );
    },
    [cambiaSesion, sesion, tarea, fase],
  );

  /*
  | Ir a otra tarea (21/10/2026): siempre por su inicio y sin nada elegido. Si
  | no, quien estaba editando «tras el cambio» de una tarea seguía en «tras el
  | cambio» en la siguiente sin darse cuenta, y el hueco tocado de un campo se
  | quedaba esperando en otra tarea.
  */
  const irATarea = useCallback((i: number) => {
    setPedida(i);
    setFase("inicio");
    setElegido(null);
    setHuecoTocado(null);
  }, [setHuecoTocado]);

  /** Cambia la tarea guardada tal cual, sin pasar por el momento (marcar o quitar el cambio). */
  const cambiaTareaBase = useCallback(
    (cambio: (t: TareaEquipos) => TareaEquipos) => {
      if (!sesion || !tareaBase) return;

      cambiaSesion(sesion.id, (s) => ({ ...s, tareas: s.tareas.map((t) => (t.id === tareaBase.id ? cambio(t) : t)) }));
    },
    [cambiaSesion, sesion, tareaBase],
  );

  const coloca = useCallback(
    (jugadorId: string, sitio: Sitio | null) => {
      cambiaTarea((t0) => {
        /* Cambiar de sitio deshace su pareja (el compañero se queda con el hueco). */
        const t = t0.sitio[jugadorId] === (sitio ?? undefined) ? t0 : sueltaPareja(t0, jugadorId);
        const nuevo = { ...t.sitio };

        if (sitio === null) delete nuevo[jugadorId];
        else nuevo[jugadorId] = sitio;

        return { ...t, sitio: nuevo };
      });
    },
    [cambiaTarea],
  );

  /**
   * Lleva a un jugador al destino de una caja o de un hueco del campograma.
   *
   * «hueco:<equipo>:<n>» lo mete en ese equipo y en ese hueco: si el hueco
   * estaba ocupado por un compañero, se cambian de sitio; si lo ocupaba alguien
   * y el que llega es de otro equipo, el de antes pasa al primer hueco libre.
   */
  /*
  | Se ofrece desde el aviso de «comparten puesto», que se crea antes de que
  | se guarde ese cambio: el botón lee la tarea de ahora (la ref), no la
  | de cuando se creó el aviso.
  */
  const tareaVigente = useRef(tarea);
  useEffect(() => {
    tareaVigente.current = tarea;
  }, [tarea]);

  const compartirEnOtros = useCallback(
    (equipoId: string, titularId: string, soloEn?: string) => {
      const actual = tareaVigente.current;
      if (!sesion || !actual) return;

      const { notas, cambia } = compartePuestoEnOtros(actual, sesion.jugadores, puestoDe, equipoId, titularId, soloEn);

      if (!cambia) {
        toast.error(notas.length ? "Ese puesto ya se comparte en los demás" : "Ningún otro equipo tiene a alguien en ese puesto", {
          description: notas.length ? notas.join(" · ") : "Coloca primero a alguien en ese sitio del otro campo.",
        });
        return;
      }

      cambiaTarea((t) => compartePuestoEnOtros(t, sesion.jugadores, puestoDe, equipoId, titularId, soloEn).tarea);

      toast.success("Puesto compartido también en el otro equipo", {
        description: `${notas.join(" · ")}.${notas.some((n) => n.includes("abierto")) ? " Lo abierto lleva un «+» en el campo: suelta ahí a quien lo comparte." : ""}`,
        action: { label: "Deshacer", onClick: deshaz },
      });
    },
    [cambiaTarea, deshaz, puestoDe, sesion],
  );

  /**
   * Dos en el mismo puesto (08/10/2026): `jugadorId` pasa a compartir el de
   * `otroId` en su equipo. Sale de su pareja anterior y de su hueco.
   */
  const emparejaCon = useCallback(
    (jugadorId: string, otroId: string) => {
      if (!tarea || jugadorId === otroId) return;

      const equipoId = tarea.sitio[otroId];

      if (!equipoId || equipoId === COMODIN || equipoId === FUERA) {
        toast.error("Para compartir puesto, el otro tiene que estar en un equipo");
        return;
      }

      /*
      | Si el otro ya es compañero de alguien, se comparte con su titular. Desde
      | el 07/11/2026 caben tantos como se quiera: el que llega se suma a la
      | lista (antes, con dos, decía «ese puesto ya lo comparten dos»).
      */
      const titular = titularDe(tarea, otroId) ?? otroId;

      if (titular === jugadorId || companerosDe(tarea, titular).includes(jugadorId)) return;

      /* Si el que llega era titular de otro puesto compartido, sus compañeros se quedan su hueco (sueltaPareja). */
      cambiaTarea((t0) => {
        const t = sueltaPareja(t0, jugadorId);

        return {
          ...t,
          sitio: { ...t.sitio, [jugadorId]: equipoId },
          equipos: t.equipos.map((e) => {
            /* Fuera de cualquier hueco: va en el de su titular. */
            const orden = e.orden?.includes(jugadorId) ? e.orden.map((x) => (x === jugadorId ? "" : x)) : e.orden;

            return e.id === equipoId
              ? { ...e, orden, pares: conCompaneros(e.pares, titular, [...companerosEn(e.pares, titular), jugadorId]) }
              : orden === e.orden
                ? e
                : { ...e, orden };
          }),
        };
      });

      const todos = [titular, ...companerosDe(tarea, titular), jugadorId].map((id) => sesion?.jugadores.find((j) => j.id === id)?.nombre ?? "");
      const otros = tarea.conEstructura ? tarea.equipos.filter((e) => e.id !== equipoId) : [];

      toast.success(`${yNombres(todos)} comparten puesto`, {
        description: otros.length
          ? `¿También en ${yNombres(otros.map((e) => e.nombre || "el otro"))}? Lo tienes debajo del campo.`
          : "Arrastra a cualquiera a otro sitio para separarlo.",
        action: otros.length ? { label: otros.length === 1 ? `También en ${otros[0].nombre || "el otro"}` : "También en los demás", onClick: () => compartirEnOtros(equipoId, titular) } : undefined,
      });
    },
    [cambiaTarea, compartirEnOtros, sesion, tarea],
  );



  /** Quita el «+» de un puesto abierto que al final no se comparte. */
  const cierraAbierto = useCallback(
    (titularId: string) =>
      cambiaTarea((t) => ({
        ...t,
        equipos: t.equipos.map((e) => (e.pares && Array.isArray(e.pares[titularId]) && !companerosEn(e.pares, titularId).length ? { ...e, pares: conCompaneros(e.pares, titularId, null) } : e)),
      })),
    [cambiaTarea],
  );

  const aplicaDestino = useCallback(
    (jugadorId: string, destino: string, punto?: Punto) => {
      if (destino === "sin") return coloca(jugadorId, null);

      /* En el «+» de un puesto abierto (07/11/2026): lo comparte, esté como esté «Al soltar encima de otro». */
      if (destino.startsWith("par:")) {
        const titular = destino.split(":")[2];
        if (titular && titular !== jugadorId) emparejaCon(jugadorId, titular);
        return;
      }

      /* Encima de otro jugador (en las fichas): comparte su puesto, o va a su sitio. */
      if (destino.startsWith("jug:")) {
        const otro = destino.slice(4);

        if (otro === jugadorId) return;
        if (modoSoltar === "compartir") return emparejaCon(jugadorId, otro);
        if (!tarea || tarea.sitio[otro] === tarea.sitio[jugadorId]) return;

        cambiaTarea((t) => intercambiaSitios(t, jugadorId, otro));

        const a = sesion?.jugadores.find((j) => j.id === jugadorId)?.nombre;
        const b = sesion?.jugadores.find((j) => j.id === otro)?.nombre;

        toast.success(`${a} ⇄ ${b}`, { description: "Cada uno ocupa el sitio del otro.", action: { label: "Deshacer", onClick: deshaz } });

        return;
      }
      if (destino === COMODIN || destino === FUERA) return coloca(jugadorId, destino);
      if (destino.startsWith("eq:")) return coloca(jugadorId, destino.slice(3));

      /*
      | En el césped (07/10/2026): el jugador se queda en ese punto. Si venía
      | de otro equipo, entra en éste; si el dibujo está lleno, se le abre un
      | hueco ahí en vez de echar a nadie.
      */
      if (destino.startsWith("campo:") && sesion && punto) {
        const equipoId = destino.slice(6);
        const jugador = sesion.jugadores.find((j) => j.id === jugadorId);

        if (!jugador) return;

        cambiaTarea((t1) => {
          const t = titularDe(t1, jugadorId) || t1.sitio[jugadorId] !== equipoId ? sueltaPareja(t1, jugadorId) : t1;
          const equipo = t.equipos.find((e) => e.id === equipoId);

          if (!equipo) return t;

          const suyos = repartoDe(t, sesion.jugadores).porEquipo[equipoId] ?? [];
          const { huecos } = colocaEnEstructura(suyos, equipo.estructura, puestoDe, equipo.orden, equipo.posiciones, equipo.pares);
          const guardado = paraGuardar(equipo.estructura, colocaEnPunto(huecos, jugador, punto));

          return {
            ...t,
            sitio: { ...t.sitio, [jugadorId]: equipoId },
            equipos: t.equipos.map((e) => (e.id === equipoId ? { ...e, orden: guardado.orden, posiciones: guardado.posiciones, autoOrden: undefined } : e)),
          };
        });

        return;
      }

      if (destino.startsWith("hueco:") && sesion) {
        const [, equipoId, n] = destino.split(":");
        const indice = Number(n);
        const jugador = sesion.jugadores.find((j) => j.id === jugadorId);

        if (!jugador) return;

        /* Compartir puesto: encima del que ocupa el hueco. */
        if (modoSoltar === "compartir" && tarea) {
          const equipo = tarea.equipos.find((e) => e.id === equipoId);
          const suyos = repartoDe(tarea, sesion.jugadores).porEquipo[equipoId] ?? [];
          const ocupante = equipo ? colocaEnEstructura(suyos, equipo.estructura, puestoDe, equipo.orden, equipo.posiciones, equipo.pares).huecos[indice]?.jugador : null;

          if (ocupante && ocupante.id !== jugadorId) return emparejaCon(jugadorId, ocupante.id);
        }

        cambiaTarea((t1) => {
          /* Un compañero, o uno que llega de otro equipo, deja su pareja. */
          const t = titularDe(t1, jugadorId) || t1.sitio[jugadorId] !== equipoId ? sueltaPareja(t1, jugadorId) : t1;
          const equipo = t.equipos.find((e) => e.id === equipoId);

          if (!equipo) return t;

          const suyos = repartoDe(t, sesion.jugadores).porEquipo[equipoId] ?? [];
          const { huecos } = colocaEnEstructura(suyos, equipo.estructura, puestoDe, equipo.orden, equipo.posiciones, equipo.pares);

          if (!huecos[indice]) return t;

          /* Los puntos son de los huecos: quien llega ocupa el sitio y el de antes se va al suyo. */
          const nuevos = huecos.map((h) => ({ ...h }));
          const antes = nuevos.findIndex((h) => h.jugador?.id === jugadorId);
          const desplazado = nuevos[indice].jugador;

          if (antes >= 0) nuevos[antes].jugador = desplazado;

          nuevos[indice].jugador = jugador;

          /*
          | Llega de fuera del equipo y el hueco estaba ocupado (21/10/2026): en
          | modo «Cambiar», el de antes se va al sitio que deja el que llega
          | (su equipo y su hueco, o sin colocar), como al soltar en una ficha.
          */
          if (antes < 0 && desplazado && modoSoltar === "cambiar") {
            const desde = t.sitio[jugadorId];
            const guardado = paraGuardar(equipo.estructura, guardaHuecos(nuevos));
            const sitio = { ...t.sitio, [jugadorId]: equipoId };

            if (desde === undefined) delete sitio[desplazado.id];
            else sitio[desplazado.id] = desde;

            return {
              ...t,
              sitio,
              equipos: t.equipos.map((e) =>
                e.id === equipoId
                  ? { ...e, orden: guardado.orden, posiciones: guardado.posiciones, autoOrden: undefined }
                  : e.orden?.includes(jugadorId)
                    ? { ...e, orden: e.orden.map((x) => (x === jugadorId ? desplazado.id : x)), autoOrden: undefined }
                    : e,
              ),
            };
          }

          if (antes < 0 && desplazado) {
            const libre = nuevos.findIndex((h, k) => !h.jugador && k !== indice);
            if (libre >= 0) nuevos[libre].jugador = desplazado;
          }

          const guardado = paraGuardar(equipo.estructura, guardaHuecos(nuevos));

          /* Sin hueco libre, el desplazado sigue en el equipo, fuera del dibujo. */
          if (antes < 0 && desplazado && !nuevos.some((h) => h.jugador?.id === desplazado.id)) guardado.orden.push(desplazado.id);

          return {
            ...t,
            sitio: { ...t.sitio, [jugadorId]: equipoId },
            equipos: t.equipos.map((e) => (e.id === equipoId ? { ...e, orden: guardado.orden, posiciones: guardado.posiciones, autoOrden: undefined } : e)),
          };
        });
      }
    },
    [cambiaTarea, coloca, puestoDe, sesion, modoSoltar, emparejaCon, tarea, deshaz],
  );

  /** Quita los escuchadores del arrastre en curso (también si la pantalla se va a mitad). */
  const limpiaArrastre = useRef<(() => void) | null>(null);

  useEffect(() => () => limpiaArrastre.current?.(), []);

  /** La ficha que sigue al dedo: se mueve con `transform`, sin volver a pintar la página. */
  const fantasma = useRef<HTMLDivElement | null>(null);

  const posFantasma = useRef({ x: 0, y: 0 });

  /**
   * Empieza a arrastrar a un jugador (ficha o campograma). Sin moverse, es un toque normal.
   *
   * Con el dedo (06/10/2026) el arrastre no puede arrancar con cualquier
   * movimiento: deslizar hacia abajo para bajar la página empezaba a arrastrar
   * al jugador que hubiera debajo. Ahora con el dedo arranca con una pulsación
   * de un cuarto de segundo o con un deslizamiento de lado; hacia arriba o
   * abajo, la página se desplaza. Con el ratón, como siempre.
   */
  const empiezaArrastre = useCallback(
    (jugador: JugadorSesion, color: string | undefined, e: ReactPointerEvent) => {
      if (e.button !== 0) return;

      /* Un arrastre cada vez: un segundo dedo no abre otro. */
      if (limpiaArrastre.current) return;

      const puntero = e.pointerId;
      const tactil = e.pointerType !== "mouse";
      const x0 = e.clientX;
      const y0 = e.clientY;
      let activo = false;
      let ultimo = { x: x0, y: y0 };
      let destinoActual: string | null = null;

      const destinoEn = (x: number, y: number) =>
        (document.elementFromPoint(x, y) as HTMLElement | null)?.closest<HTMLElement>("[data-destino]")?.dataset.destino ?? null;

      const coloca = (x: number, y: number) => {
        ultimo = { x, y };
        posFantasma.current = { x, y };
        if (fantasma.current) fantasma.current.style.transform = `translate(${x + 12}px, ${y - 18}px)`;
        const d = destinoEn(x, y);
        if (d !== destinoActual) {
          destinoActual = d;
          setSobre(d);
        }
      };

      const activa = () => {
        if (activo) return;
        activo = true;
        setElegido(null);
        setArrastre({ id: jugador.id, nombre: jugador.nombre, color, x: ultimo.x, y: ultimo.y });
        coloca(ultimo.x, ultimo.y);
      };

      /* Con el dedo, mantenerlo quieto un momento también lo coge. */
      const pulsacion = tactil ? window.setTimeout(activa, 250) : null;

      /*
      | La página se desplaza sola cerca del borde (21/10/2026): en el móvil la
      | tarea es más alta que la pantalla y no había forma de llevar a alguien
      | de un equipo de arriba a «No hacen esta tarea» de abajo. Encima de los
      | dos botones del pie no se desplaza, para poder soltar ahí.
      */
      let velocidad = 0;
      let bucle: number | null = null;

      const desplaza = () => {
        if (!velocidad) {
          bucle = null;
          return;
        }

        window.scrollBy(0, velocidad);
        coloca(ultimo.x, ultimo.y);
        bucle = window.requestAnimationFrame(desplaza);
      };

      const miraBorde = (y: number) => {
        const alto = window.innerHeight;

        velocidad = y > alto - 140 && y < alto - 76 ? 14 : y < 90 ? -14 : 0;

        if (velocidad && bucle === null) bucle = window.requestAnimationFrame(desplaza);
      };

      const paraDesplazar = () => {
        velocidad = 0;
        if (bucle !== null) window.cancelAnimationFrame(bucle);
        bucle = null;
      };

      const mueve = (ev: PointerEvent) => {
        if (ev.pointerId !== puntero) return;

        if (!activo) {
          const dx = ev.clientX - x0;
          const dy = ev.clientY - y0;

          if (Math.hypot(dx, dy) < 6) return;

          /* Con el dedo, un movimiento vertical antes de cogerlo es desplazar la página. */
          if (tactil && Math.abs(dy) > Math.abs(dx)) {
            termina(null, true);
            return;
          }

          ultimo = { x: ev.clientX, y: ev.clientY };
          activa();
        }

        ev.preventDefault();
        coloca(ev.clientX, ev.clientY);
        miraBorde(ev.clientY);
      };

      /* Ya cogido, el dedo no desplaza la página. */
      const sinDesplazar = (ev: TouchEvent) => {
        if (activo) ev.preventDefault();
      };

      const termina = (ev: PointerEvent | null, cancelado: boolean) => {
        if (ev && ev.pointerId !== puntero) return;

        if (pulsacion) window.clearTimeout(pulsacion);
        paraDesplazar();
        window.removeEventListener("pointermove", mueve);
        window.removeEventListener("pointerup", alSoltar);
        window.removeEventListener("pointercancel", alCancelar);
        window.removeEventListener("touchmove", sinDesplazar);
        limpiaArrastre.current = null;

        if (activo) {
          acabaDeArrastrar.current = true;
          window.setTimeout(() => (acabaDeArrastrar.current = false), 50);

          const destino = cancelado || !ev ? null : destinoEn(ev.clientX, ev.clientY);

          /* En el césped, también dónde: en tanto por uno del campo. */
          let punto: Punto | undefined;

          if (ev && destino?.startsWith("campo:")) {
            const campo = (document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null)?.closest<HTMLElement>("[data-campo-estructura]");
            const r = campo?.getBoundingClientRect();

            if (r && r.width > 0 && r.height > 0) punto = { x: (ev.clientX - r.left) / r.width, y: (ev.clientY - r.top) / r.height };
          }

          if (destino) aplicaDestino(jugador.id, destino, punto);
        }

        setArrastre(null);
        setSobre(null);
      };

      const alSoltar = (ev: PointerEvent) => termina(ev, false);
      const alCancelar = (ev: PointerEvent) => termina(ev, true);

      window.addEventListener("pointermove", mueve, { passive: false });
      window.addEventListener("pointerup", alSoltar);
      window.addEventListener("pointercancel", alCancelar);
      window.addEventListener("touchmove", sinDesplazar, { passive: false });

      /* Si la pantalla se desmonta a mitad, se suelta sin aplicar nada. */
      limpiaArrastre.current = () => {
        if (pulsacion) window.clearTimeout(pulsacion);
        paraDesplazar();
        window.removeEventListener("pointermove", mueve);
        window.removeEventListener("pointerup", alSoltar);
        window.removeEventListener("pointercancel", alCancelar);
        window.removeEventListener("touchmove", sinDesplazar);
        limpiaArrastre.current = null;
      };
    },
    [aplicaDestino],
  );


  const guardaMia = useCallback(
    (estructura: string) => {
      const limpia = normalizaEstructura(estructura);

      if (!limpia) return;

      setAlmacen((actual) => ({ ...actual, estructuras: [limpia, ...(actual.estructuras ?? []).filter((e) => e !== limpia)].slice(0, 30) }));
      toast.success(`${limpia} guardada en «Mis estructuras»`);
    },
    [setAlmacen],
  );

  const borraMia = useCallback(
    (estructura: string) => setAlmacen((actual) => ({ ...actual, estructuras: (actual.estructuras ?? []).filter((e) => e !== estructura) })),
    [setAlmacen],
  );

  /** Suelta al elegido (o al arrastrado) en un sitio. */
  const suelta = useCallback(
    (sitio: Sitio | null) => {
      const quien = arrastrado.current ?? elegido;

      arrastrado.current = null;

      if (!quien) return;

      coloca(quien, sitio);

      setElegido(null);
    },
    [coloca, elegido],
  );

  /* Con un jugador elegido: 1-6 equipo, C comodín, F fuera, Retroceso sin colocar. */
  useEffect(() => {
    if (!elegido || !tarea || presentando) return;

    const tecla = (e: KeyboardEvent) => {
      const objetivo = e.target as HTMLElement | null;

      if (
        objetivo instanceof HTMLInputElement ||
        objetivo instanceof HTMLTextAreaElement ||
        objetivo instanceof HTMLSelectElement ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey
      ) {
        return;
      }

      const n = Number(e.key);

      if (n >= 1 && n <= tarea.equipos.length) suelta(tarea.equipos[n - 1].id);
      else if (e.key.toLowerCase() === "c") suelta(COMODIN);
      else if (e.key.toLowerCase() === "f") suelta(FUERA);
      else if (e.key === "Backspace" || e.key === "0") suelta(null);
      else if (e.key === "Escape") setElegido(null);
      else return;

      e.preventDefault();
    };

    window.addEventListener("keydown", tecla);

    return () => window.removeEventListener("keydown", tecla);
  }, [elegido, tarea, suelta, presentando]);

  /* Ctrl/Cmd+Z deshace, salvo escribiendo (ahí deshace el propio campo). */
  useEffect(() => {
    if (presentando) return;

    const tecla = (e: KeyboardEvent) => {
      const objetivo = e.target as HTMLElement | null;

      if (objetivo instanceof HTMLInputElement || objetivo instanceof HTMLTextAreaElement) return;

      if (!(e.ctrlKey || e.metaKey)) return;

      const k = e.key.toLowerCase();

      if (k === "z" && !e.shiftKey) {
        e.preventDefault();
        deshaz();
      } else if (k === "y" || (k === "z" && e.shiftKey)) {
        e.preventDefault();
        rehaz();
      }
    };

    window.addEventListener("keydown", tecla);

    return () => window.removeEventListener("keydown", tecla);
  }, [deshaz, rehaz, presentando]);

  /* ---------------- sesiones ---------------- */

  /* La lista llega por WhatsApp: copiarla allí y pegarla aquí de un toque. */
  const pegaPortapapeles = async () => {
    try {
      const leido = await navigator.clipboard.readText();

      if (!leido.trim()) return toast.error("El portapapeles está vacío", { description: "Copia la lista del grupo y vuelve a pulsar." });

      setTexto(leido);
    } catch {
      toast.error("El navegador no deja leer el portapapeles", { description: "Pega con Ctrl+V (o mantén pulsado en el móvil) dentro del recuadro." });
    }
  };

  const creaSesion = (otroTexto?: string, origen?: string) => {
    const leida = sinPorterosDeLista(nuevaSesion(otroTexto ?? texto));

    if (!leida.jugadores.length) {
      toast.error("No he encontrado jugadores", {
        description: "Cada jugador en su línea, empezando por un guion: «- OSCAR NAASEI».",
      });

      return;
    }

    /*
    | Las tareas salen del microciclo de ese día (24/10/2026): nombre, equipos
    | y comodines del formato, en el orden del plan. Si la lista no trae fecha,
    | vale la del enlace por el que se llegó.
    */
    const fecha = leida.fecha ?? fechaPedida ?? undefined;
    const delPlan = planDeRegistro(registro, fecha);
    const conFecha = fecha ? { ...leida, fecha } : leida;
    const nueva = delPlan.length ? traeDelPlan(conFecha, delPlan) : conFecha;

    setAlmacen((actual) => ({ ...actual, sesiones: [nueva, ...(actual.sesiones ?? [])] }));
    setSesionId(nueva.id);
    irATarea(0);
    setDialogo(null);
    setTexto("");

    const bajas = nueva.jugadores.filter((j) => j.baja).length;

    toast.success(nueva.titulo, {
      description: `${origen ? `${origen}: ` : ""}${nueva.jugadores.length - bajas} jugadores${bajas ? ` y ${bajas} de baja` : ""}.${delPlan.length ? ` ${delPlan.length} ${delPlan.length === 1 ? "tarea" : "tareas"} del microciclo.` : ""}${nueva.porteros?.length ? ` Porteros aparte: ${nueva.porteros.join(", ")}.` : ""}`,
    });
  };

  /* Con la lista de la última sesión guardada, para el día que toca: un toque en vez de copiar y pegar. */
  const fechaParaCrear = fechaPedida ?? hoy ?? null;
  /*
  | 26/12/2026: la lista de la sesión guardada más reciente ANTERIOR al día que
  | se crea (fecha < la que toca), no `sesiones[0]`, que puede ser de un día
  | posterior (una sesión ya preparada para mañana).
  */
  const anteriorACrear = fechaParaCrear
    ? ([...sesiones]
        .filter((s) => s.fecha && s.fecha < fechaParaCrear && s.texto?.trim())
        .sort((a, b) => (b.fecha ?? "").localeCompare(a.fecha ?? "") || b.creadaEn.localeCompare(a.creadaEn))[0] ?? null)
    : null;
  const listaReutilizable = !sesion && anteriorACrear ? anteriorACrear : null;
  const disponiblesReutilizables = listaReutilizable ? listaReutilizable.jugadores.filter((j) => !j.baja).length : 0;

  const creaConLaUltima = () => {
    if (!listaReutilizable || !fechaParaCrear) return;

    creaSesion(
      listaConOtraFecha(listaReutilizable.texto, fechaParaCrear),
      `Con la lista del ${listaReutilizable.fecha ? fechaCortaTitular(listaReutilizable.fecha) : "último día"} (si alguien cambia, «Cambiar la lista»)`,
    );
  };

  /* «Traer del microciclo»: ata, añade lo que falta, pone los nombres y el orden del plan. Se puede deshacer. */
  const traeDelMicrociclo = () => {
    if (!sesion || !planSesion.length) return;

    cambiaSesion(sesion.id, (s) => traeDelPlan(s, planSesion));
    irATarea(0);
    toast.success("Tareas al día con el microciclo", { description: "Nadie pierde su sitio en las que ya estaban.", action: { label: "Deshacer", onClick: deshaz } });
  };

  const cambiaLista = () => {
    if (!sesion) return;

    const antes = sesion.jugadores.length;

    const nueva = sinPorterosDeLista(actualizaLista(sesion, texto));

    cambiaSesion(sesion.id, () => nueva);
    setDialogo(null);

    toast.success("Lista actualizada", {
      description: `${nueva.jugadores.length} jugadores (antes ${antes}). Los que seguían conservan su sitio en cada tarea.${nueva.porteros?.length ? ` Porteros aparte: ${nueva.porteros.join(", ")}.` : ""}`,
    });
  };

  const borraSesion = async () => {
    if (!sesion) return;

    if (!(await confirmar(`¿Borrar «${sesion.titulo}» y todas sus tareas?`))) return;

    setAlmacen((actual) => ({ ...actual, sesiones: (actual.sesiones ?? []).filter((s) => s.id !== sesion.id) }));
    setSesionId(null);

    /* Con su «Deshacer» a mano (19/10/2026): el botón de arriba ya lo hacía,
       pero tras un borrado nadie lo busca. */
    toast.success(`«${sesion.titulo}» borrada`, { action: { label: "Deshacer", onClick: deshaz } });
  };

  /* ---------------- tareas ---------------- */

  const anadeTarea = () => {
    if (!sesion) return;

    const nueva = nuevaTarea(sesion.tareas.length + 1, sesion.jugadores);

    /* La nueva hereda equipos y colores de la que se está viendo: casi siempre
       se juega con los mismos petos. El reparto, vacío. */
    const conMolde: TareaEquipos = tarea
      ? {
          ...nueva,
          /* Sólo el peto y el dibujo (19/10/2026): con `...e` viajaban también
             los huecos, los puntos y las parejas de la tarea anterior, y dos
             que compartían puesto allí volvían a quedar emparejados en ésta
             en cuanto se les metía en ese equipo. */
          equipos: tarea.equipos.map((e) => ({
            id: `${e.id}-${nueva.id.slice(-4)}`,
            nombre: e.nombre,
            color: e.color,
            ...(e.estructura ? { estructura: e.estructura } : {}),
          })),
          comodines: tarea.comodines,
          colorComodin: tarea.colorComodin,
        }
      : nueva;

    cambiaSesion(sesion.id, (s) => ({ ...s, tareas: [...s.tareas, conMolde] }));
    irATarea(sesion.tareas.length);
  };

  const duplica = () => {
    if (!sesion || !tarea) return;

    const copia = duplicaTarea(tarea, `${tarea.nombre} (copia)`);

    cambiaSesion(sesion.id, (s) => {
      const tareas = [...s.tareas];

      tareas.splice(activa + 1, 0, copia);

      return { ...s, tareas };
    });

    irATarea(activa + 1);
  };

  const copiaAnterior = () => {
    if (!sesion || !tarea || activa === 0) return;

    const previa = sesion.tareas[activa - 1];

    const molde = duplicaTarea(previa, tarea.nombre);

    cambiaTarea((t) => ({ ...molde, id: t.id, nombre: t.nombre, plan: t.plan }));

    toast.success(`Equipos de «${previa.nombre}» copiados`);
  };

  /** Al portapapeles, con el formato que se lee bien en WhatsApp. */
  const copiaTexto = async (todo: boolean) => {
    if (!sesion || !tarea) return;

    const texto = todo ? textoDeSesion(sesion) : textoDeTarea(tarea, sesion, activa + 1);

    try {
      await navigator.clipboard.writeText(texto);

      toast.success(todo ? "Todas las tareas copiadas" : "Equipos copiados", {
        description: "Pégalos en el grupo: un equipo por línea.",
      });
    } catch {
      toast.error("El navegador no deja copiar", { description: "Prueba otra vez con la página en primer plano." });
    }
  };

  /* WhatsApp con el texto de toda la sesión (21/10/2026): wa.me abre la app y se elige el grupo; aquí no se manda nada. */
  const mandaAlGrupo = () => {
    if (!sesion) return;
    /* Primero WhatsApp, en el mismo toque (si no, el navegador lo bloquea); luego se descarga la imagen para adjuntarla. */
    window.open(`https://wa.me/?text=${encodeURIComponent(textoDeSesion(sesion))}`, "_blank", "noopener");
    void exporta(laminasDe(sesion.tareas.map((_, i) => i)), "vertical");
  };

  /*
  | AÑADIR, QUITAR O REEMPLAZAR A UN JUGADOR DE LA SESIÓN (08/10/2026).
  |
  | Sin volver a pegar la lista: llega uno tarde, se cae otro o se cambia
  | uno por otro. Reemplazar conserva el identificador, así que el nuevo
  | hereda el sitio del que se va en todas las tareas.
  */
  const [nuevoNombre, setNuevoNombre] = useState("");

  const [reemplazando, setReemplazando] = useState<{ id: string; texto: string } | null>(null);

  const anade = () => {
    const nombre = nuevoNombre.trim();

    if (!sesion || !nombre) return;

    if (yaEnLaSesion(sesion, nombre)) {
      toast.error("Ese jugador ya está en la sesión");
      return;
    }

    cambiaSesion(sesion.id, (s) => anadeJugador(s, nombre));
    setNuevoNombre("");
    toast.success(`${nombre.toUpperCase()} añadido a la sesión`, { description: "Queda sin colocar en cada tarea: arrástralo a su equipo." });
  };

  const reemplaza = () => {
    if (!sesion || !reemplazando) return;

    const nombre = reemplazando.texto.trim();
    const antes = sesion.jugadores.find((j) => j.id === reemplazando.id);

    if (!nombre || !antes) return setReemplazando(null);

    if (yaEnLaSesion(sesion, nombre, reemplazando.id)) {
      toast.error("Ese jugador ya está en la sesión", { description: "Para cambiarlo por otro de la lista, quita a uno de los dos." });
      return;
    }

    cambiaSesion(sesion.id, (s) => reemplazaJugador(s, reemplazando.id, nombre));
    setReemplazando(null);
    toast.success(`${antes.nombre} → ${nombre.toUpperCase()}`, { description: "Ocupa su sitio en todas las tareas.", action: { label: "Deshacer", onClick: deshaz } });
  };

  const quita = async (j: JugadorSesion) => {
    if (!sesion) return;

    if (!(await confirmar(`¿Quitar a ${j.nombre} de la sesión? Sale de todas las tareas.`))) return;

    cambiaSesion(sesion.id, (s) => quitaJugador(s, j.id));
    if (elegido === j.id) setElegido(null);
    toast.success(`${j.nombre} fuera de la sesión`, { action: { label: "Deshacer", onClick: deshaz } });
  };

  /* Los nombres de la plantilla del club que aún no están en la sesión: sugerencias al añadir o reemplazar. */
  const sugerenciasPlantilla = useMemo(
    () =>
      sesion
        ? [...new Set(plantilla.map((pl) => (pl.nombre ?? "").toUpperCase()).filter(Boolean))].filter((n) => !yaEnLaSesion(sesion, n)).sort()
        : [],
    [plantilla, sesion],
  );

  /* La demarcación a mano (14/10/2026): fija también el puesto de cinco, que es el que usan el validador y el sorteo. */
  const ponDemarcacion = (jugadorId: string, valor: string) => {
    if (valor.startsWith("p:")) return;
    if (!sesion) return;

    cambiaSesion(sesion.id, (s) => ({
      ...s,
      jugadores: s.jugadores.map((j) => {
        if (j.id !== jugadorId) return j;

        const { puesto: _p, demarcacion: _d, ...resto } = j;

        void _p;
        void _d;

        const d = demarcacion(valor as Demarcacion);

        return d ? { ...resto, demarcacion: d.clave, puesto: d.puesto } : resto;
      }),
    }));
  };


  const quitaTarea = async () => {
    if (!sesion || !tarea || sesion.tareas.length <= 1) return;

    if (Object.keys(tarea.sitio).length > 3 && !(await confirmar(`¿Quitar «${tarea.nombre}»?`))) return;

    /* Si salía del microciclo, se apunta: el microciclo propone quitarla y «Traer» no la devuelve. */
    cambiaSesion(sesion.id, (s) => apuntaQuitada({ ...s, tareas: s.tareas.filter((t) => t.id !== tarea.id) }, tareaBase ?? tarea));
    irATarea(Math.max(0, activa - 1));

    /* Con tres o menos colocados se quita sin preguntar: que se pueda volver atrás. */
    toast.success(`«${tarea.nombre}» quitada`, { action: { label: "Deshacer", onClick: deshaz } });
  };

  const mueveTarea = (desde: number, hasta: number) => {
    if (!sesion || desde === hasta) return;

    cambiaSesion(sesion.id, (s) => {
      const tareas = [...s.tareas];

      const [movida] = tareas.splice(desde, 1);

      tareas.splice(hasta, 0, movida);

      return { ...s, tareas };
    });

    irATarea(hasta);
  };

  const tiraArrastrada = useRef<number | null>(null);

  /* ---------------- lo que se ve ---------------- */

  const reparto = sesion && tarea ? repartoDe(tarea, sesion.jugadores) : null;

  /*
  | 28/11/2026 (jueces, estilo): lo parejo por línea en cada equipo —los de
  | los equipos más los que faltan por colocar, sin porteros ni comodines,
  | entre el número de equipos—. Es la marca de las barras de equilibrio.
  */
  const idealPorLinea: Partial<Record<Puesto, number>> = {};

  if (reparto && tarea && tarea.equipos.length > 0) {
    for (const j of [...Object.values(reparto.porEquipo).flat(), ...reparto.sinSitio]) {
      const p = puestoDe(j);

      if (p && p !== "POR") idealPorLinea[p] = (idealPorLinea[p] ?? 0) + 1;
    }

    for (const p of Object.keys(idealPorLinea) as Puesto[]) idealPorLinea[p] = (idealPorLinea[p] ?? 0) / tarea.equipos.length;
  }

  /* Con el mismo enlace que el microciclo (24/10/2026): antes la diapositiva casaba por su cuenta, sólo por el nombre. */
  const contexto = useMemo<ContextoSesion | null>(() => (planSesion[0] ? { micro: planSesion[0].micro, rival: planSesion[0].rival, md: planSesion[0].md } : null), [planSesion]);
  /*
  | 30/10/2026: «De la hoja» y el aviso de formato van atados a la tarea por su
  | código del plan (V-T2), no por el sitio que ocupa en la sesión: al reordenar
  | enseñaban la línea, la valoración y el «faltan» de otra tarea. Sin código
  | del plan (tarea creada a mano), no se adivina nada.
  */
  /*
  | 07/11/2026: el código solo no basta. Si el plan se renumeró («1 tarea del
  | plan que no está aquí · 2 renombradas»), el V-T1 de la sesión casaba con
  | el nuevo V-T1 de la hoja y ANALÍTICA enseñaba «De la hoja: Rondo Complejo ·
  | 7v3» y un «sobran 10» falso. La fila del plan tiene que ser la misma tarea
  | —misma firma, el mismo nombre con que se trajo o un nombre parecido—; si
  | no, no hay pareja: ni «De la hoja» ni comparación de formato.
  */
  const detalles = useMemo(
    () =>
      enlacePlan.map((k, i) => {
        const t = sesion?.tareas[i];
        const p = k === null || k === undefined ? undefined : planSesion[k];

        if (!t?.plan || !p) return null;

        const misma =
          firmaTarea(p) === t.plan.firma ||
          claveNombre(nombreEnSesion(p)) === claveNombre(t.plan.nombre) ||
          parecido(t.nombre, nombreEnSesion(p)) >= 0.5 ||
          (p.contenidoPrincipal.trim() !== "" && parecido(t.nombre, p.contenidoPrincipal) >= 0.5);

        return misma ? detalleDePlan(p) : null;
      }),
    [enlacePlan, planSesion, sesion],
  );
  const detalleDe = (i: number) => (sesion ? lineaDeDetalle(detalles[i], sesion.tareas[i]?.nombre ?? "") : "");

  /* ---------------- exportar ---------------- */

  /** Las diapositivas de unas tareas: con cambio a mitad, dos (inicio y tras el cambio). */
  const laminasDe = (indices: number[]) =>
    indices.flatMap((i) => (sesion?.tareas[i]?.cambio ? [{ i, fase: "inicio" as Fase }, { i, fase: "cambio" as Fase }] : [{ i, fase: "inicio" as Fase }]));

  /** El rótulo de cada exportación: el mismo en la píldora y en el botón. */
  const tituloExporta = (formato: "jpg" | "pdf" | "vertical", laminas: { i: number; fase: Fase }[]) => {
    const nombre = sesion?.titulo ?? "Sesión";

    if (formato === "pdf") return `PDF de la sesión · ${nombre}`;
    if (formato === "vertical") return `Imagen para el grupo · ${nombre}`;
    if (laminas.length === 1 && sesion) return `Imagen · ${sesion.tareas[laminas[0].i]?.nombre ?? "tarea"}${laminas[0].fase === "cambio" ? " (tras el cambio)" : ""}`;

    return `Imágenes de la sesión · ${nombre}`;
  };

  /* Por dónde va «Descargar las N», para rotular el botón aunque se haya ido y vuelto. */
  const pasoTodas = useTrabajoEnMarcha(tituloExporta("jpg", laminasDe((sesion?.tareas ?? []).map((_, i) => i))));

  /*
  | EN SEGUNDO PLANO (08/11/2026), como las de ABP: el clic deja el encargo
  | con la foto de la sesión tal como está (tareas, forma de la lámina,
  | detalle) y el anfitrión del layout pinta las láminas fuera de pantalla, las
  | fotografía y baja el fichero aunque se cambie de pantalla.
  */
  const exporta = (laminas: { i: number; fase: Fase }[], formato: "jpg" | "pdf" | "vertical" = "jpg") => {
    if (!sesion || !laminas.length) return;

    const titulo = tituloExporta(formato, laminas);

    if (descargaEnMarcha(titulo)) {
      toast.info("Ya se está preparando", { description: titulo });

      return;
    }

    const foto = sesion;
    const cabecera = conCabecera;
    const sinNada = limpia;
    const ctx = contexto;
    const puestos = puestoDe;
    const detallesFoto = laminas.map(({ i }) => detalleDe(i));

    encargaDescarga({
      titulo,
      vuelta: "/jugadores-sesion",
      ancho: LAMINA_W,
      mesa: (
        <div>
          {laminas.map(({ i, fase: f }, k) => (
            <LaminaEquipos key={`${foto.tareas[i].id}-${f}`} puestoDe={puestos} sesion={foto} tarea={foto.tareas[i]} fase={f} cabecera={cabecera} limpia={sinNada} indice={i} total={foto.tareas.length} detalle={detallesFoto[k]} contexto={ctx} />
          ))}
        </div>
      ),
      tarea: ({ raiz, avanza }) => exportaLaminas({ raiz, avanza, laminas, formato, sesion: foto, limpia: sinNada }),
    });

    if (formato === "jpg" && laminas.length > 1) {
      toast.info("Se descargan una a una al terminar", { description: "Si el navegador pregunta si permite varias descargas, di que sí." });
    }
  };

  const exportaLaminas = async ({
    raiz,
    avanza,
    laminas,
    formato,
    sesion,
    limpia,
  }: {
    raiz: HTMLElement | null;
    avanza: (texto: string, fraccion?: number) => void;
    laminas: { i: number; fase: Fase }[];
    formato: "jpg" | "pdf" | "vertical";
    sesion: SesionEquipos;
    limpia: boolean;
  }): Promise<ResultadoDescarga | ResultadoDescarga[]> => {
    {
      if (!raiz) throw new Error("no se ha podido montar la imagen");

      avanza("Fotografiando las diapositivas…", 0);

      const imagenes = await capturaLienzos(raiz, "[data-lamina-equipos]", {
        ancho: LAMINA_W,
        alto: LAMINA_H,
        /*
        | Blanco, como la lámina (21/10/2026). `html-to-image` pone este color
        | de fondo al nodo que captura, encima del suyo: con el azul noche de
        | antes la imagen y el PDF salían con el marco oscuro que no se veía en
        | la vista previa.
        */
        fondo: "#FFFFFF",
        alPaso: (hechas, total) => avanza(`Imagen ${hechas} de ${total}…`, (hechas / total) * 0.9),
      });

      /*
      | En un solo PDF (21/10/2026): una página por diapositiva, en el orden de
      | la sesión. Es lo que se manda al grupo o se deja en la tableta del campo
      | de una vez, sin diez imágenes sueltas.
      */
      /*
      | Para el móvil (21/10/2026): la sesión entera en una imagen vertical de
      | 1080 × 1920, las diapositivas una debajo de otra. Es la que se adjunta
      | al mensaje del grupo; se descarga y la adjunta el analista.
      */
      if (formato === "vertical") {
        avanza("Montando la imagen vertical…", 0.95);

        const lienzo = document.createElement("canvas");
        lienzo.width = 1080;
        lienzo.height = 1920;
        const ctx = lienzo.getContext("2d");
        if (!ctx) throw new Error("el navegador no deja dibujar la imagen");

        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, 1080, 1920);
        ctx.fillStyle = "#0B1A33";
        ctx.fillRect(0, 0, 1080, 12);
        ctx.font = "700 40px sans-serif";
        ctx.fillText(sesion.titulo.toUpperCase(), 40, 80, 1000);

        const arriba = 120;
        const sitio = (1920 - arriba - 30) / imagenes.length;
        const alto = Math.min(LAMINA_H * (1000 / LAMINA_W), sitio - 20);
        const ancho = alto * (LAMINA_W / LAMINA_H);

        for (let k = 0; k < imagenes.length; k += 1) {
          const img = new Image();
          img.src = imagenes[k];
          await img.decode();
          ctx.drawImage(img, (1080 - ancho) / 2, arriba + k * sitio, ancho, alto);
        }

        const blob = await new Promise<Blob | null>((listo) => lienzo.toBlob(listo, "image/png"));
        if (!blob) throw new Error("no se ha podido montar la imagen");

        /* Adjúntala al mensaje del grupo: el aviso del anfitrión dice cuándo está. */
        return { blob, nombre: `${apodo(sesion.titulo, "sesion")}-movil.png` };
      }

      if (formato === "pdf") {
        avanza("Montando el PDF…", 0.95);

        const doc = await pdfDeLienzos(imagenes, { ancho: LAMINA_W, alto: LAMINA_H, orientacion: "landscape", margen: 0 });

        return { blob: doc.output("blob") as Blob, nombre: `${apodo(sesion.titulo, "sesion")}-equipos.pdf` };
      }

      const nombreDe = ({ i, fase: f }: { i: number; fase: Fase }) =>
        `${String(i + 1).padStart(2, "0")}${f === "cambio" ? "b" : ""}-${apodo(sesion.tareas[i].nombre, "tarea")}${f === "cambio" ? "-tras-el-cambio" : ""}${limpia ? "-limpia" : ""}.jpg`;

      /*
      | Una a una, sin .zip (08/10/2026): cada imagen se descarga suelta, de
      | seguido. El anfitrión deja un respiro entre una y otra, porque el
      | navegador ignora descargas disparadas en el mismo instante (la primera
      | vez puede preguntar si se permiten varias: hay que decir que sí).
      */
      const salida: ResultadoDescarga[] = [];

      for (let k = 0; k < imagenes.length; k += 1) {
        salida.push({ blob: await fetch(imagenes[k]).then((r) => r.blob()), nombre: `${apodo(sesion.titulo, "sesion")}-${nombreDe(laminas[k])}` });
      }

      return salida;
    }
  };


  /* Los que hacen la tarea sin demarcación: el reparto «por puesto» no sabe dónde juegan (21/10/2026). */
  const sinDemarcacion = sesion && reparto ? [...Object.values(reparto.porEquipo).flat(), ...reparto.comodines, ...reparto.sinSitio].filter((j) => !puestoDe(j)) : [];

  const enLaTarea = reparto ? [...Object.values(reparto.porEquipo).flat(), ...reparto.comodines] : [];

  /*
  | El formato de la hoja contra los colocados (21/10/2026): «8v8+1» son 17, y
  | si en la tarea hay 20, o sobran tres o son comodines. Lo pidió el entrenador:
  | la diapositiva ya trae el formato de la hoja y no puede decir otra cosa.
  */
  /*
  | 16/12/2026 (jueces): el formato de la hoja leído para proponer. «8v8+1»
  | → equipos [8, 8] y 1 comodín; con la lista del día de 20, los equipos van
  | de 8 y los 4 restantes (el comodín y los 3 que sobran) son comodines. La
  | propuesta inicial cumple la tarea en vez de proponer 10 contra 10 (o lo
  | que hubiera) y avisar después.
  */
  const formatoDe = (i: number) => {
    const m = (detalles[i]?.formato ?? "").match(/\d+(?:\s*v\s*\d+)+(?:\s*\+\s*\d+)?/i);
    if (!m) return null;
    const [lados, extra = "0"] = m[0].split("+");
    const porEquipo = lados.split(/v/i).map((n) => Number(n.trim()));
    return { texto: m[0].replace(/\s+/g, ""), porEquipo, comodines: Number(extra.trim()) || 0 };
  };
  /** La tarea ajustada al formato de la hoja (equipos del tamaño pedido y el resto, comodines), con los que la hacen. */
  const aFormato = (t: TareaEquipos, f: ReturnType<typeof formatoDe>) => {
    if (!sesion || !f || f.porEquipo.length !== t.equipos.length) return null;
    const juegan = sesion.jugadores.filter((j) => t.sitio[j.id] !== FUERA).length;
    const enEquipos = f.porEquipo.reduce((s, n) => s + n, 0);
    const comodines = juegan - enEquipos;
    /* Sólo si cabe y sin pisar a quien ha puesto más comodines a mano; el contador llega a 8. */
    if (comodines < Math.max(0, t.comodines) || comodines > 8) return null;
    return { tarea: comodines === t.comodines ? t : { ...t, comodines }, cupos: f.porEquipo, comodines, enEquipos };
  };

  const avisoDeFormato = ((): Aviso[] => {
    const formato = detalles[activa]?.formato ?? "";
    /* «10v10», «8v8+1» y también «6v6v6+2» (29/10/2026). */
    const m = formato.match(/\d+(?:\s*v\s*\d+)+(?:\s*\+\s*\d+)?/i);
    if (!m || !reparto || !tarea) return [];
    const pedido = formatoDe(activa);
    /*
    | 29/10/2026: si la tarea se ha cambiado en la sesión —renombrada (el
    | «Juego de Posesión 10v10» que pasó a REDUCIDOS) o con otro número de
    | equipos que el formato de la hoja (6+6+6 y comodín contra un 10v10)—, la
    | hoja ya no describe la tarea y el aviso era falso: el validador decía
    | «todo en verde» y la franja ámbar, «falta 1». Entonces no se compara.
    */
    /*
    | 16/11/2026 (jueces): renombrada ya no calla el aviso si el número de
    | equipos cuadra con el formato —la «ANALÍTICA» con reglas «10v10» y
    | equipos de 11 y 10 no avisaba—; se dice de qué tarea de la hoja sale. Y
    | se mira equipo a equipo: 11 contra 10 en un 10v10 también avisa.
    */
    const renombrada = Boolean(tarea.plan && tarea.plan.nombre.trim() && tarea.plan.nombre.trim() !== tarea.nombre.trim());
    const [lados, extra = "0"] = m[0].split("+");
    const porEquipo = lados.split(/v/i).map((n) => Number(n.trim()));
    const esperados = porEquipo.reduce((s, n) => s + n, 0) + Number(extra.trim());
    const hay = enLaTarea.length;
    /*
    | 27/11/2026 (fútbol, ronda 9): antes de hacer los equipos, si la lista del
    | día no llega al formato de la hoja (V-T1 10v8 = 18 con 13 disponibles),
    | se avisa con una propuesta que sí cabe: mismos equipos, repartidos lo más
    | parejos posible, y dos comodines desde 10 jugadores.
    */
    const disponibles = sesion ? sesion.jugadores.filter((j) => !j.baja).length : 0;
    if (!hay && disponibles > 0 && disponibles < esperados && porEquipo.length > 1) {
      const comodines = disponibles >= 10 ? 2 : 0;
      const resto = disponibles - comodines;
      const base = Math.floor(resto / porEquipo.length);
      const propuesta = porEquipo.map((_, i) => base + (i < resto % porEquipo.length ? 1 : 0)).join("v") + (comodines ? `+${comodines} comodines` : "");
      const texto = `La tarea pide ${esperados} (${formato.trim()}) y hay ${disponibles} disponibles: ajustarla a ${propuesta}.`;

      return [{ nivel: "aviso", texto, titular: texto, ajustaFormato: { equipos: porEquipo.length, comodines, texto: `Ajustar a ${propuesta}` } }];
    }
    if (tarea.equipos.length !== porEquipo.length) return [];
    const tamanos = tarea.equipos.map((e) => (reparto.porEquipo[e.id] ?? []).length);
    const descuadre = [...tamanos].sort((a, b) => a - b).join() !== [...porEquipo].sort((a, b) => a - b).join();
    const deLaHoja = renombrada && tarea.plan ? ` (tarea «${tarea.plan.nombre.trim()}» de la hoja)` : "";
    if (!hay || (hay === esperados && !descuadre)) return [];
    /* 16/12/2026 (jueces): los equipos ya son del tamaño pedido y los que sobran van de comodín: cumple la tarea, no hay aviso. */
    const ajuste = aFormato(tarea, pedido);
    if (!descuadre && ajuste && reparto.comodines.length === hay - ajuste.enEquipos && hay - ajuste.enEquipos >= Number(extra.trim())) return [];
    if (hay === esperados) {
      const texto = `La hoja${deLaHoja} dice ${formato.trim()} y los equipos son de ${tarea.equipos.map((e, i) => `${tamanos[i]} (${e.nombre || `equipo ${i + 1}`})`).join(" y ")}: pasa uno para que cuadren.`;

      return [{ nivel: "aviso", texto, titular: texto }];
    }
    const dif = Math.abs(hay - esperados);
    const reparto2 = descuadre ? ` Equipos: ${tarea.equipos.map((e, i) => `${e.nombre || `equipo ${i + 1}`} ${tamanos[i]}`).join(", ")}.` : "";
    /*
    | Segunda vuelta (16/11/2026): si falta gente, la solución en un toque —meter
    | al primero sin colocar o, si no hay, al primero disponible que no hace la
    | tarea— en el equipo más corto respecto a su formato.
    */
    const corto = tarea.equipos
      .map((e, i) => ({ e, falta: (porEquipo[i] ?? 0) - tamanos[i] }))
      .sort((a, b) => b.falta - a.falta)[0]?.e;
    const candidato =
      hay < esperados && corto
        ? (reparto.sinSitio[0] ?? sesion?.jugadores.find((j) => !j.baja && tarea.sitio[j.id] === FUERA) ?? null)
        : null;
    const mete = candidato && corto ? { id: candidato.id, equipo: corto.id, texto: `Meter a ${candidato.nombre} en ${corto.nombre || "el equipo más corto"}` } : undefined;
    return [
      {
        nivel: "aviso",
        texto:
          (hay > esperados
            ? `La hoja${deLaHoja} dice ${formato.trim()} (${esperados}) y hay ${hay} colocados: ¿${dif} ${dif === 1 ? "sobra o es comodín" : "sobran o son comodines"}?`
            : `La hoja${deLaHoja} dice ${formato.trim()} (${esperados}) y hay ${hay} colocados: ${dif === 1 ? "falta 1" : `faltan ${dif}`}.`) + reparto2,
        /* 11/11/2026: el titular lleva la base. «Faltan 3 jugadores» a secas
           parecía que había tres sin colocar con los 11 ya dentro. */
        titular:
          hay > esperados
            ? `La tarea pide ${esperados} (${formato.trim()}) y hay ${hay}: ${dif === 1 ? "sobra 1" : `sobran ${dif}`}`
            : /* 17/11/2026 (jueces): si ni con todos los disponibles se llega, se dice. */
              `La tarea pide ${esperados} (${formato.trim()}) y hay ${hay} colocados${
                sesion && sesion.jugadores.filter((j) => !j.baja).length < esperados
                  ? `: faltan ${esperados - sesion.jugadores.filter((j) => !j.baja).length} aunque entren los ${sesion.jugadores.filter((j) => !j.baja).length} disponibles`
                  : ""
              }`,
        mete,
        /* 16/12/2026 (jueces): sobran jugadores → la propuesta que cumple la tarea, en un toque y con su efecto en una línea. */
        ...(hay > esperados && ajuste
          ? {
              ajustaFormato: {
                equipos: porEquipo.length,
                comodines: ajuste.comodines,
                texto: "Aplicar propuesta",
                efecto: `${porEquipo.join(" contra ")} y ${ajuste.comodines} ${ajuste.comodines === 1 ? "comodín" : "comodines"}`,
              },
            }
          : {}),
      },
    ];
  })();

  const avisos = sesion && tarea ? [...valida(tarea, sesion, puestoDe), ...avisoDeFormato] : [];

  /* Hay líneas descompensadas: el «10/10 huecos» no puede quedarse en verde. */
  const lineasDescompensadas = avisos.some((a) => a.nivel === "aviso" && /descompensad/i.test(a.texto));

  /* De dónde sale el puesto de cada uno de la tarea: lo que el reparto sabe de ellos. */
  const origenPuestos = enLaTarea.reduce(
    (cuenta, j) => {
      if (j.demarcacion || j.puesto || demarcacionesAuto[j.id] || puestosAuto[j.id]) cuenta.suya += 1;
      else if (demarcacionDe(j)) cuenta.vuestra += 1;
      else cuenta.sin += 1;
      return cuenta;
    },
    { suya: 0, vuestra: 0, sin: 0 },
  );

  const estadoTareas = useMemo(
    () => (sesion ? sesion.tareas.map((t) => valida(t, sesion, puestoDe)) : []),
    [sesion, puestoDe],
  );

  const rotacion = useMemo(() => (sesion ? rotacionDe(sesion) : []), [sesion]);

  /* Las veces que cada uno ha sido comodín en las OTRAS tareas: para rotar. */
  const vecesComodin = useMemo(() => {
    const veces: Record<string, number> = {};

    if (!sesion || !tarea) return veces;

    for (const t of sesion.tareas) {
      if (t.id === tarea.id) continue;

      for (const [id, donde] of Object.entries(t.sitio)) if (donde === COMODIN) veces[id] = (veces[id] ?? 0) + 1;
    }

    return veces;
  }, [sesion, tarea]);

  const opcionesReparto = { puestoDe, vecesComodin };

  /* ---------------- ir más rápido (02/11/2026) ---------------- */

  /*
  | ---------------- el criterio del reparto (02/11/2026) ----------------
  | Titulares contra suplentes (el once de la pizarra táctica), mezcla parcial
  | o total, por líneas, sinergias o perfiles (Wyscout). Lo elegido se
  | recuerda en este aparato. Ver lib/sesion-equipos/criterios.ts.
  */
  const [criterio, setCriterioEstado] = useState<Criterio>("lineas");
  const [mezcla, setMezclaEstado] = useState(50);
  const [modoPerfiles, setModoPerfilesEstado] = useState<"repartidos" | "juntos">("repartidos");

  useEffect(() => {
    const id = setTimeout(() => {
      try {
        const guardado = JSON.parse(localStorage.getItem("jugadores-sesion:criterio") ?? "null") as { criterio?: unknown; mezcla?: unknown; modoPerfiles?: unknown } | null;

        if (guardado && esCriterio(guardado.criterio)) setCriterioEstado(guardado.criterio);
        if (guardado && typeof guardado.mezcla === "number") setMezclaEstado(Math.min(100, Math.max(0, guardado.mezcla)));
        if (guardado && (guardado.modoPerfiles === "juntos" || guardado.modoPerfiles === "repartidos")) setModoPerfilesEstado(guardado.modoPerfiles);
      } catch {
        /* Sin almacenamiento (ventana privada): se queda «Por líneas». */
      }
    }, 0);

    return () => clearTimeout(id);
  }, []);

  const recuerdaCriterio = (cambio: { criterio?: Criterio; mezcla?: number; modoPerfiles?: "repartidos" | "juntos" }) => {
    const siguiente = { criterio, mezcla, modoPerfiles, ...cambio };

    if (cambio.criterio) setCriterioEstado(cambio.criterio);
    if (cambio.mezcla !== undefined) setMezclaEstado(cambio.mezcla);
    if (cambio.modoPerfiles) setModoPerfilesEstado(cambio.modoPerfiles);

    try {
      localStorage.setItem("jugadores-sesion:criterio", JSON.stringify(siguiente));
    } catch {
      /* Sin almacenamiento: vale para esta visita. */
    }
  };

  /* El once de la pizarra táctica (sólo lectura): los titulares. */
  const [oncePizarra, setOncePizarra] = useState<OnceDeLaPizarra | null | undefined>(undefined);

  useEffect(() => {
    let vivo = true;

    void onceDeLaPizarra().then((o) => {
      if (vivo) setOncePizarra(o);
    });

    return () => {
      vivo = false;
    };
  }, []);

  /* Wyscout (sinergias y perfiles): sólo se pide cuando el criterio lo necesita; queda en el aparato. */
  const necesitaWyscout = criterio === "sinergias" || criterio === "perfiles";
  const [filasWyscout, setFilasWyscout] = useState<FilaJugador[] | null>(null);

  useEffect(() => {
    if (!necesitaWyscout || filasWyscout) return;

    let vivo = true;

    traeJson<{ ok?: boolean; jugadores?: FilaJugador[] }>("/api/data-analisis")
      .then((r) => {
        if (vivo) setFilasWyscout(r.jugadores ?? []);
      })
      .catch(() => {
        if (vivo) setFilasWyscout([]);
      });

    return () => {
      vivo = false;
    };
  }, [necesitaWyscout, filasWyscout]);

  /* Los nombres por los que se conoce a cada uno: el de la lista y los de su ficha de la plantilla. */
  const nombresDe = useCallback(
    (j: JugadorSesion) => {
      const suyas = new Set(claveNombre(j.nombre).split(" "));
      const suyasFichas = fichasPlantilla.filter((f) =>
        [f.nombre, f.apodo ?? ""].some((n) => {
          const pals = claveNombre(n).split(" ").filter((p) => p.length > 1);

          return pals.length > 0 && pals.every((p) => casaPalabra(p, suyas));
        }),
      );

      return [j.nombre, ...suyasFichas.flatMap((f) => [f.nombre, f.apodo ?? ""].filter(Boolean))];
    },
    [fichasPlantilla],
  );

  const titularesSesion = useMemo(
    () => (sesion && oncePizarra ? titularesDeLaSesion(oncePizarra, sesion.jugadores, nombresDe) : new Set<string>()),
    [sesion, oncePizarra, nombresDe],
  );

  const datosWyscout = useMemo(() => {
    if (!sesion || !filasWyscout?.length) return null;

    const conWyscout = jugadoresConWyscout(sesion.jugadores, filasWyscout, demarcacionDe, nombresDe);

    return { parejas: parejasDeLaSesion(conWyscout, filasWyscout), rasgos: rasgosDeLaSesion(conWyscout, filasWyscout) };
  }, [sesion, filasWyscout, demarcacionDe, nombresDe]);

  /* La explicación del último reparto propuesto, una línea por equipo (hasta que se cambie de tarea). */
  const [explicacion, setExplicacion] = useState<{ tarea: string; fase: Fase; criterio: string; lineas: LineaExplicada[]; aviso?: string } | null>(null);

  const rotuloCriterio = (c: Criterio) =>
    c === "parcial" ? `Mezcla parcial ${mezcla} %` : c === "perfiles" ? `Por perfiles (${modoPerfiles === "juntos" ? "juntos los parecidos" : "repartidos"})` : (CRITERIOS.find((x) => x.clave === c)?.rotulo ?? "");

  /** El reparto con el criterio elegido. Si los datos de Wyscout aún no han llegado, se dice y va por líneas. */
  const proponCon = (t0: TareaEquipos, formato?: ReturnType<typeof formatoDe>) => {
    if (!sesion) return { tarea: t0, lineas: [] as LineaExplicada[], aviso: undefined as string | undefined };

    /* 16/12/2026 (jueces): con el formato de la hoja, los equipos del tamaño que pide la tarea y los sobrantes de comodín. */
    const ajuste = formato ? aFormato(t0, formato) : null;
    const t = ajuste?.tarea ?? t0;
    const esperaWyscout = necesitaWyscout && !datosWyscout;
    const cruda = proponeConCriterio(t, sesion.jugadores, {
      cupos: ajuste?.cupos,
      criterio: esperaWyscout ? "lineas" : criterio,
      puestoDe,
      vecesComodin,
      titulares: titularesSesion,
      mezcla,
      modoPerfiles,
      parejas: datosWyscout?.parejas,
      rasgos: datosWyscout?.rasgos,
    });

    /* 15/12/2026: con estructura, cada equipo recibe el dibujo que más usáis con los jugadores que le tocan (el que ya cuadra, o el del mismo equipo de antes, se queda). */
    const propuesta = { ...cruda, tarea: conEstructurasPreferidas(cruda.tarea, usoEstructuras, t) };

    return esperaWyscout
      ? { ...propuesta, aviso: filasWyscout ? "Wyscout no tiene filas del Castilla para esta sesión: reparto por líneas." : "Los datos de Wyscout aún están llegando: reparto por líneas. Pulsa otra vez en unos segundos." }
      : propuesta;
  };

  const propon = () => {
    if (!sesion || !tarea) return;

    const habia = enTareaAhora();
    const p = proponCon(tarea, formatoDe(activa));

    cambiaTarea(() => p.tarea);
    setExplicacion({ tarea: tarea.id, fase, criterio: rotuloCriterio(criterio), lineas: p.lineas, aviso: p.aviso });
    toast.success(`${habia > 0 ? "Otra propuesta" : "Equipos propuestos"} · ${rotuloCriterio(criterio)}`, {
      description: p.aviso ?? "Por qué va cada uno donde va, debajo de los botones. Pulsa otra vez (o P) para otra.",
      action: { label: "Deshacer", onClick: deshazPropuesta },
    });
  };

  /*
  | 28/11/2026 (jueces, estilo): un solo botón arriba para todas las tareas
  | que aún no tienen a nadie colocado, con el criterio elegido. Un único paso
  | de deshacer para todas.
  */
  const tareasSinEquipos = sesion ? sesion.tareas.filter((t) => t.equipos.length > 0 && !Object.values(t.sitio).some((d) => d !== FUERA)) : [];

  const proponFaltan = () => {
    if (!sesion || !tareasSinEquipos.length) return;

    const nuevas = new Map(tareasSinEquipos.map((t) => [t.id, proponCon(t, formatoDe(sesion.tareas.indexOf(t))).tarea]));
    const cuantas = nuevas.size;

    cambiaSesion(sesion.id, (s) => ({ ...s, tareas: s.tareas.map((t) => nuevas.get(t.id) ?? t) }));
    setExplicacion(null);
    toast.success(`Equipos propuestos en ${cuantas === 1 ? "1 tarea" : `${cuantas} tareas`} · ${rotuloCriterio(criterio)}`, {
      description: "Repasa cada una: en cada tarea, «Otra propuesta» (o P) da otra.",
      action: { label: "Deshacer", onClick: deshazPropuesta },
    });
  };

  /** Deshacer una propuesta: vuelve lo de antes y se va su explicación. */
  const deshazPropuesta = () => {
    deshaz();
    setExplicacion(null);
  };

  /** Lo colocado ahora mismo en la tarea (equipos y comodines). */
  const enTareaAhora = () => (tarea ? Object.values(tarea.sitio).filter((d) => d !== FUERA).length : 0);

  /* Sin tablero de onces en la pizarra táctica no hay titulares: esos dos criterios se apagan y lo dicen. */
  const sinOnce = oncePizarra === null || (oncePizarra !== undefined && titularesSesion.size === 0);

  /** El selector del criterio: en «En un toque» y junto a «Proponer» tras el cambio a mitad. */
  const selectorCriterio = (
    <div className="js-criterio flex min-w-0 flex-col gap-2">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <span className="flex shrink-0 items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.18em] text-white/50">
          <SlidersHorizontal size={13} /> Criterio
        </span>
        <div role="radiogroup" aria-label="Criterio para proponer los equipos" className="flex min-w-0 flex-wrap gap-1.5">
          {CRITERIOS.map((c) => {
            const apagado = (c.clave === "titulares" || c.clave === "parcial") && sinOnce;
            const activo = criterio === c.clave;

            return (
              <button
                key={c.clave}
                type="button"
                role="radio"
                aria-checked={activo}
                disabled={apagado}
                onClick={() => recuerdaCriterio({ criterio: c.clave })}
                title={
                  apagado
                    ? oncePizarra === null
                      ? "La pizarra táctica no tiene el tablero «Once 4-2-3-1»: no hay titulares que separar"
                      : "Ninguno de la lista está en el once de la pizarra táctica"
                    : c.explica
                }
                className={`js-criterio-boton min-h-[32px] rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-35 ${
                  activo ? "border-[#C8A96B] bg-[#C8A96B]/15 text-white" : "border-white/10 bg-white/[0.03] text-white/70 hover:border-[#C8A96B]/60 hover:text-white"
                }`}
              >
                {c.rotulo}
              </button>
            );
          })}
        </div>
      </div>
      {criterio === "parcial" && (
        <label className="flex min-w-0 flex-wrap items-center gap-2 text-[11px] text-white/70">
          <span className="shrink-0">Titulares contra suplentes</span>
          <input
            type="range"
            min={0}
            max={100}
            step={10}
            value={mezcla}
            onChange={(e) => recuerdaCriterio({ mezcla: Number(e.target.value) })}
            aria-label="Cuánto se mezclan titulares y suplentes"
            className="js-mezcla h-6 w-40 min-w-0 flex-1 accent-[#C8A96B] sm:max-w-[220px]"
          />
          <span className="shrink-0">Mitad y mitad</span>
          <span className="shrink-0 rounded bg-[#C8A96B]/15 px-1.5 py-0.5 font-bold tabular-nums text-[#E9D5A8]">{mezcla} % mezclado</span>
        </label>
      )}
      {criterio === "perfiles" && (
        <div role="radiogroup" aria-label="Cómo se reparten los perfiles" className="flex min-w-0 flex-wrap items-center gap-1.5 text-[11px]">
          {(
            [
              { clave: "repartidos", rotulo: "Repartidos", explica: "Cada rasgo (aéreo, salida, regate…) repartido entre los equipos: perfiles complementarios en cada uno" },
              { clave: "juntos", rotulo: "Juntos los parecidos", explica: "Los del mismo rasgo en el mismo equipo" },
            ] as const
          ).map((m) => (
            <button
              key={m.clave}
              type="button"
              role="radio"
              aria-checked={modoPerfiles === m.clave}
              onClick={() => recuerdaCriterio({ modoPerfiles: m.clave })}
              title={m.explica}
              className={`min-h-[30px] rounded-lg border px-2 py-0.5 font-semibold transition ${
                modoPerfiles === m.clave ? "border-[#C8A96B] bg-[#C8A96B]/15 text-white" : "border-white/10 text-white/65 hover:text-white"
              }`}
            >
              {m.rotulo}
            </button>
          ))}
        </div>
      )}
      <p className="text-[11px] leading-snug text-white/50">
        {CRITERIOS.find((c) => c.clave === criterio)?.explica}
        {(criterio === "titulares" || criterio === "parcial" || criterio === "mezcla") && titularesSesion.size > 0 && oncePizarra
          ? ` ${titularesSesion.size} de la lista están en el once de la pizarra (${oncePizarra.escena || "Once 4-2-3-1"}).`
          : ""}
        {necesitaWyscout && !filasWyscout ? " Leyendo Wyscout…" : ""}
        {necesitaWyscout && datosWyscout
          ? criterio === "sinergias"
            ? ` ${datosWyscout.parejas.length} ${datosWyscout.parejas.length === 1 ? "pareja medida" : "parejas medidas"} entre los de hoy.`
            : ` ${Object.keys(datosWyscout.rasgos).length} de hoy con un rasgo que destaca.`
          : ""}
      </p>
    </div>
  );

  /* La explicación del último reparto, si es de esta tarea y de este momento. */
  const explicacionVisible = explicacion && tarea && explicacion.tarea === tarea.id && explicacion.fase === fase ? explicacion : null;

  const aplicaFormato = (f: (typeof FORMATOS_RAPIDOS)[number]) => {
    if (!sesion || !tarea) return;

    const p = proponCon(conFormato(tarea, f.equipos, f.comodines));

    cambiaTarea(() => p.tarea);
    setExplicacion({ tarea: tarea.id, fase, criterio: rotuloCriterio(criterio), lineas: p.lineas, aviso: p.aviso });
    toast.success(`${f.rotulo}: equipos propuestos · ${rotuloCriterio(criterio)}`, {
      description: p.aviso ?? "Por qué va cada uno donde va, debajo de los botones. Ctrl+Z vuelve a lo de antes.",
      action: { label: "Deshacer", onClick: deshazPropuesta },
    });
  };

  /* De dónde se puede copiar: las otras tareas de hoy y las de las seis sesiones anteriores. */
  const fuentesCopia = useMemo(() => {
    if (!sesion || !tarea) return [];

    const otras = sesiones.filter((s) => s.id !== sesion.id).slice(0, 6);

    return [sesion, ...otras]
      .map((s) => ({
        sesion: s,
        tareas: s.tareas.filter((t) => t.id !== tarea.id && Object.values(t.sitio).some((d) => d !== FUERA)),
      }))
      .filter((g) => g.tareas.length);
  }, [sesiones, sesion, tarea]);

  /* La misma tarea (por nombre) del último día en que se hizo: «como la última vez». */
  const ultimaVez = (() => {
    if (!tarea || !tarea.nombre.trim()) return null;

    const clave = claveNombre(tarea.nombre);

    for (const g of fuentesCopia) {
      if (g.sesion.id === sesion?.id) continue;

      const t = g.tareas.find((x) => claveNombre(x.nombre) === clave);

      if (t) return { sesion: g.sesion, tarea: t };
    }

    return null;
  })();

  const fechaCorta = (s: SesionEquipos) => {
    const dia = s.fecha ? new Date(`${s.fecha}T12:00:00`) : new Date(s.creadaEn);

    /* Con el día de la semana (07/11/2026): «jue 5 nov». */
    return Number.isNaN(dia.getTime()) ? s.titulo || "Sesión" : dia.toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" }).replace(",", "");
  };

  const copiaDe = (origenSesion: SesionEquipos, origen: TareaEquipos) => {
    if (!sesion || fase === "cambio") return;

    const { tarea: nueva, casados } = copiaRepartoDe(tarea ?? origen, sesion.jugadores, origen, origenSesion.jugadores);

    cambiaTarea((t) => ({ ...nueva, id: t.id, nombre: t.nombre, plan: t.plan, reglas: t.reglas }));

    const faltan = sesion.jugadores.filter((j) => !j.baja).length - casados;

    toast.success(`Reparto de «${origen.nombre}»${origenSesion.id === sesion.id ? "" : ` (${fechaCorta(origenSesion)})`} copiado`, {
      description: `${casados} colocados como entonces${faltan > 0 ? `; ${faltan} ${faltan === 1 ? "queda" : "quedan"} sin colocar: «Completar» los mete en el equipo más corto` : ""}.`,
      action: { label: "Deshacer", onClick: deshaz },
    });
  };

  /*
  | ATAJOS SIN NADIE ELEGIDO: P propone, ← → cambian de tarea, N tarea nueva,
  | ? la chuleta. Los manejadores viven en una referencia que se pone al día
  | tras cada pintado, para no volver a enganchar el oyente en cada cambio.
  */
  const [chuleta, setChuleta] = useState(false);
  const atajos = useRef<{ propon: () => void; ir: (d: number) => void; nueva: () => void }>({ propon: () => {}, ir: () => {}, nueva: () => {} });

  useEffect(() => {
    atajos.current = {
      propon,
      ir: (d) => {
        if (!sesion) return;
        const i = activa + d;
        if (i >= 0 && i < sesion.tareas.length) irATarea(i);
      },
      nueva: anadeTarea,
    };
  });

  useEffect(() => {
    if (elegido || presentando || dialogo) return;

    const tecla = (e: KeyboardEvent) => {
      const objetivo = e.target as HTMLElement | null;

      if (
        objetivo instanceof HTMLInputElement ||
        objetivo instanceof HTMLTextAreaElement ||
        objetivo instanceof HTMLSelectElement ||
        objetivo?.isContentEditable ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey
      ) {
        return;
      }

      const k = e.key.toLowerCase();

      if (k === "p") atajos.current.propon();
      else if (e.key === "ArrowRight") atajos.current.ir(1);
      else if (e.key === "ArrowLeft") atajos.current.ir(-1);
      else if (k === "n") atajos.current.nueva();
      else if (e.key === "?") setChuleta((v) => !v);
      else if (e.key === "Escape") setChuleta(false);
      else return;

      e.preventDefault();
    };

    window.addEventListener("keydown", tecla);

    return () => window.removeEventListener("keydown", tecla);
  }, [elegido, presentando, dialogo]);

  const [refPrevia, anchoPrevia] = useAncho<HTMLDivElement>();

  const disponibles = sesion?.jugadores.filter((j) => !j.baja).length ?? 0;
  const bajas = sesion?.jugadores.filter((j) => j.baja) ?? [];

  /*
  | Las tareas del día en cifras (12/12/2026): fuera del JSX para pintar la
  | tarjeta en la fila de cifras y lo que falta en su propia línea.
  | 27/11/2026: «listas» (sin nada que corregir) y «con equipos» (la regla de
  | Microciclos) son dos cuentas; se dicen las dos.
  | 05/12/2026: de cada una que falta, qué le falta («sin equipos», «1 aviso»).
  */
  const resumenTareas = (() => {
    if (!sesion || !sesion.tareas.length) return null;

    const esLista = (a: (typeof estadoTareas)[number]) => tareaLista(a) && !a.some((x) => x.nivel === "aviso");
    const total = sesion.tareas.length;
    const listas = estadoTareas.filter(esLista).length;
    const conEquipos = sesion.tareas.filter((t) => Object.values(t.sitio).some((d) => d !== FUERA)).length;
    const codigoDe = (i: number) => (enlacePlan[i] != null && planSesion[enlacePlan[i] as number]?.codigo) || `Tarea ${i + 1}`;
    const faltan = estadoTareas
      .map((a, i) => ({ a, i }))
      .filter(({ a, i }) => Boolean(sesion.tareas[i]) && !esLista(a))
      .map(({ a, i }, n) => {
        const sinEquipos = !Object.values(sesion.tareas[i]?.sitio ?? {}).some((d) => d !== FUERA);
        let que = "";

        if (sinEquipos) que = "sin equipos";
        else if (n === 0) {
          /* La primera, en pocas palabras: el primer error o aviso («faltan 3 por colocar»). */
          const aviso = a.find((x) => x.nivel === "error") ?? a.find((x) => x.nivel === "aviso");
          const corto = aviso ? aviso.texto.split(":")[0].trim() : "";
          que = corto ? `${corto.charAt(0).toLowerCase()}${corto.slice(1)}` : "";
        } else {
          const errores = a.filter((x) => x.nivel === "error").length;
          const avisosN = a.filter((x) => x.nivel === "aviso").length;
          que = [errores ? `${errores} ${errores === 1 ? "error" : "errores"}` : "", avisosN ? `${avisosN} ${avisosN === 1 ? "aviso" : "avisos"}` : ""].filter(Boolean).join(" y ");
        }

        return { i, que, codigo: codigoDe(i), nombre: sesion.tareas[i]?.nombre ?? "" };
      });

    return { total, listas, conEquipos, pct: Math.round((listas / total) * 100), faltan };
  })();

  const colorDe = (sitio: Sitio | undefined) => {
    if (!tarea || !sitio) return undefined;

    if (sitio === COMODIN) return tarea.colorComodin;

    return tarea.equipos.find((e) => e.id === sitio)?.color;
  };

  /*
  | EL PUESTO APRENDIDO EN LA FICHA (02/11/2026). Los que suben del RMC o del
  | Juvenil A no tienen puesto fiable en la plantilla del Castilla: se enseña
  | el que se ha aprendido de cómo los colocáis (o el fijado a mano) y se
  | puede corregir; lo corregido vale para todas las sesiones.
  */
  const [corrigiendo, setCorrigiendo] = useState<{ id: string; x: number; y: number } | null>(null);

  const puestoAprendidoDe = (j: JugadorSesion) => {
    const r = origenDeDemarcacion(j);
    const d = demarcacion(r.demarcacion);

    if (r.origen === "fijo" && d) return { corto: d.corto, texto: `Puesto fijado a mano: ${d.nombre}`, fijo: true };

    if (r.origen === "aprendido" && d) {
      const veces = aprendido[claveNombre(j.nombre)]?.veces ?? 0;

      return { corto: d.corto, texto: `Puesto aprendido de cómo lo colocáis: ${d.nombre.replace(/\s*\(\d+\)$/, "")}${veces ? `, ${veces} ${veces === 1 ? "vez" : "veces"}` : ""}`, fijo: false };
    }

    /* Uno que sube y del que aún no se sabe nada: el chip invita a decirlo. */
    if (j.etiqueta && !r.demarcacion) return { corto: "", texto: "Aún no se sabe dónde juega", fijo: false };

    return undefined;
  };

  const fijaPuesto = (j: JugadorSesion, d: Demarcacion | null) => {
    const clave = claveNombre(j.nombre);

    setAlmacen((actual) => {
      const fijos = { ...(actual.puestosFijos ?? {}) };

      if (d) fijos[clave] = d;
      else delete fijos[clave];

      return { ...actual, puestosFijos: fijos };
    });
    setCorrigiendo(null);
    toast.success(d ? `${j.nombre}: ${demarcacion(d)?.nombre}` : `${j.nombre}: vuelve a lo aprendido`, {
      description: d ? "Fijado para todas las sesiones; manda sobre lo aprendido y sobre la plantilla." : undefined,
      action: { label: "Deshacer", onClick: deshaz },
    });
  };

  const jCorrige = corrigiendo ? sesion?.jugadores.find((x) => x.id === corrigiendo.id) : undefined;
  const rCorrige = jCorrige ? origenDeDemarcacion(jCorrige) : {};

  const chip = (j: JugadorSesion) => {
    const donde = tarea?.sitio[j.id];
    const enEquipo = Boolean(donde && donde !== FUERA);

    const comoEnPlantilla = nombreDePlantilla.get(claveNombre(limpiaJugador(j).nombre));

    return (
      <Chip
        key={j.id}
        jugador={comoEnPlantilla ? { ...j, nombre: comoEnPlantilla } : j}
        color={colorDe(donde)}
        puesto={puestoDe(j)}
        seleccionado={elegido === j.id}
        arrastrando={arrastre?.id === j.id}
        onClick={() => {
          if (acabaDeArrastrar.current) return;
          setElegido((actual) => (actual === j.id ? null : j.id));
        }}
        onPointerDown={(e) => empiezaArrastre(j, colorDe(donde), e)}
        onQuitar={enEquipo ? () => coloca(j.id, null) : undefined}
        /* 16/11/2026 (jueces): su ficha, en otra pestaña, sólo si está en la plantilla.
           28/11/2026 (jueces, estilo): también sin colocar, y su seguimiento al lado. */
        enlaceFicha={puestosAuto[j.id] ? hrefJugador("ficha", { nombre: limpiaJugador(j).nombre }) : undefined}
        enlaceSeguimiento={puestosAuto[j.id] ? hrefJugador("seguimiento", { nombre: limpiaJugador(j).nombre }) : undefined}
        destino={`jug:${j.id}`}
        encima={sobre === `jug:${j.id}`}
        aprendido={puestoAprendidoDe(j)}
        onCorrige={(donde) => setCorrigiendo({ id: j.id, ...donde })}
        conQuien={(() => {
          if (!tarea) return undefined;
          const otros = compartenCon(tarea, j.id).map((id) => sesion?.jugadores.find((x) => x.id === id)?.nombre ?? "").filter(Boolean);
          return otros.length ? otros.join(", ") : undefined;
        })()}
      />
    );
  };

  /** Una lista de equipo con cada compañero justo detrás de su titular. */
  const conParejasJuntas = (lista: JugadorSesion[], pares?: Pares) => {
    const parejas = parejasDe(lista, pares);
    const companeros = new Set([...parejas.values()].flat().map((j) => j.id));

    return ordenPorPuesto(lista.filter((j) => !companeros.has(j.id)), puestoDe).flatMap((j) => [j, ...(parejas.get(j.id) ?? [])]);
  };

  /* Lo pegado en el diálogo que aún no se ha usado: nueva lista, o una lista cambiada sin «Actualizar». */
  const listaSinUsar = dialogo === "nueva" ? Boolean(texto.trim()) : dialogo === "lista" && texto !== (sesion?.texto ?? "");

  const enTarea = reparto
    ? Object.values(reparto.porEquipo).reduce((s, l) => s + l.length, 0) + reparto.comodines.length
    : 0;

  /*
  | EL DÍA QUE TOCA, SIN SESIÓN (17/12/2026, estilo común). Lo que antes se
  | calculaba dentro de la tarjeta, aquí, para que el titular de la pantalla
  | diga la cifra del día («Vie 18/12 · MD-2 · 4 tareas sin equipos»). Mismas
  | cuentas de siempre; sólo cambia dónde se enseñan.
  */
  const planPedida = faltaLaPedida && fechaPedida ? planDeRegistro(registro, fechaPedida) : [];
  const mdPedida = faltaLaPedida && fechaPedida
    ? (deHoy?.fecha === fechaPedida ? deHoy.md : "") ||
      String(registro.find((t) => fechaIsoDeHoja(t.fecha) === fechaPedida && String(t.md ?? "").trim())?.md ?? "").trim().toUpperCase()
    : "";
  const tituloSinSesion =
    !sesion && faltaLaPedida && fechaPedida && status !== "loading"
      ? [
          fechaCortaTitular(fechaPedida),
          mdPedida,
          planPedida.length ? `${planPedida.length} ${planPedida.length === 1 ? "tarea sin equipos" : "tareas sin equipos"}` : "sin sesión",
        ]
          .filter(Boolean)
          .join(" · ")
      : "";

  return (
    <main
      className="min-h-screen bg-[#0B0F14] text-white"
      style={{ ["--fuente-sesion" as string]: barlowCondensed.style.fontFamily }}
    >
      <div className="flex">
        <Sidebar />

        <section className="flex min-w-0 flex-1 flex-col">
          <Topbar />

          <div className="js-pagina-sesion min-w-0 px-4 pb-24 pt-6 sm:px-6 md:pr-20 lg:pl-10">
            <AbpHeader
              area="RMCF Castilla · Entrenamiento"
              /* 11/11/2026: el titular con el dato del día; sin sesión, el nombre de la pantalla. */
              title={
                sesion && tarea
                  ? /* 11/11/2026: «2 equipos en la tarea 1» con nadie colocado prometía lo que no había.
                       16/11/2026: el titular dice la sesión y la tarea: «Jue 12/11 · MD-1 · Tarea 1, Analítica: …». */
                    `${[
                      sesion.fecha ? fechaCortaTitular(sesion.fecha) : "",
                      contexto?.md ?? "",
                      /* 17/11/2026 (jueces): el código del microciclo (L-T2), el mismo que usan Microciclos y el análisis; sin plan, el número. */
                      `${(enlacePlan[activa] != null && planSesion[enlacePlan[activa] as number]?.codigo) || `Tarea ${activa + 1}`}${tarea.nombre?.trim() ? `, ${tituloTarea(tarea.nombre)}` : ""}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}`
                  : /* 17/12/2026 (estilo común, jueces): sin sesión, el titular es la cifra del día que toca. */
                    tituloSinSesion || "Sesión de hoy"
              }
              /* 28/11/2026 (jueces, estilo): el titular en dos niveles; el día y la tarea en grande, y el estado en una píldora. */
              /* 16/12/2026 (jueces): sin la píldora «20 disponibles · 2 equipos»: los disponibles ya van en la cifra de abajo y los equipos, en su panel. */
              /* 17/12/2026 (estilo común): la explicación de la pantalla, al ⓘ junto al guardado. */
              aside={
                <div className="flex items-center gap-1.5">
                  <InfoTip etiqueta="Qué es esta pantalla">
                    Pega la lista del día y haz los equipos de cada tarea. Una diapositiva por tarea, lista para proyectar o mandar en imagen.
                  </InfoTip>
                  <SaveState status={status} localOnly={localOnly} savedAt={lastSavedAt} sinGuardar={sinGuardar} onGuardar={() => void guardaYa()} />
                </div>
              }
            />

            {/* 02/01/2027 (idea de X 2126262767661289537-1): el reparto MD+1 / MD+2 que llega de /training. */}
            <RepartoRecuperacion
              fecha={fechaPedida}
              sesion={sesion && sesion.fecha === fechaPedida ? sesion : null}
              onCrear={({ tarea: nueva, sinCasar, colocados }) => {
                if (!sesion) return;
                cambiaSesion(sesion.id, (s) => ({ ...s, tareas: [...s.tareas, nueva] }));
                irATarea(sesion.tareas.length);
                toast.success(`«${nueva.nombre}» creada con ${colocados} colocados`, {
                  description: sinCasar.length ? `Sin casar con la lista del día: ${sinCasar.join(", ")}` : undefined,
                  action: { label: "Deshacer", onClick: deshaz },
                });
              }}
            />

            {/* ---------------- BARRA DE SESIÓN ---------------- */}

            {sesion && (
              <div className="mt-5 flex flex-wrap items-center gap-2">
                {/* A todo el ancho en el móvil (02/11/2026, revisión de diseño): se quedaba a 285 px y lo de debajo llegaba al borde. */}
                <label className="w-full min-w-0 sm:w-auto">
                  <span className="sr-only">Sesión</span>
                  <select
                    value={sesion.id}
                    onChange={(e) => {
                      setSesionId(e.target.value);
                      setFechaPedida(null);
                      irATarea(0);
                      setElegido(null);
                    }}
                    className="w-full truncate rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-sm font-semibold sm:w-auto sm:max-w-[320px] text-white outline-none focus:border-[#C8A96B]/50"
                  >
                    {gruposSesiones.map((grupo) => {
                      const opciones = grupo.sesiones.map(({ s }) => {
                        /* 29/10/2026: una sesión sin título lleva SIEMPRE su fecha («Sesión · 15 oct»);
                           sola entre dos fechas parecía un separador. Las repetidas, igual. */
                        const sinTitulo = !s.titulo || s.titulo === "Sesión";
                        /* 30/10/2026: sin fecha de sesión, la del día en que se creó; el «nº 7» se colaba entre fechas. */
                        const dia = s.fecha ? `${s.fecha}T12:00:00` : s.creadaEn;
                        const cuando = dia ? new Date(dia) : null;
                        /* 05/11/2026: todas con el mismo patrón, «jue 29/10 · Castilla sábado»: la
                           fecha delante y el título de la hoja en letra normal y con tildes. */
                        const fechaCorta = cuando && !Number.isNaN(cuando.getTime())
                          ? cuando.toLocaleDateString("es-ES", { weekday: "short", day: "2-digit", month: "2-digit" }).replace(",", "")
                          : "";
                        /* 07/11/2026: sin título, el mismo patrón que las demás («Castilla - viernes 16/10/26»). */
                        /*
                        | 07/11/2026: «sáb 07/11 · Castilla - sábado 07/11/26» repetía la fecha.
                        | El título sólo sale si dice algo más que el equipo, el día y la fecha.
                        */
                        const legible = sinTitulo ? "" : tituloLegible(s.titulo);
                        const resto = legible
                          .toLowerCase()
                          .normalize("NFD")
                          .replace(/[̀-ͯ]/g, "")
                          .replace(/\b(rm|real madrid|castilla|sesion|lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/g, "")
                          .replace(/\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?/g, "")
                          .replace(/[\s\-–·,.:/]+/g, "");
                        const titulo = resto ? legible : fechaCorta ? "" : legible;
                        const etiqueta = [fechaCorta, titulo].filter(Boolean).join(" · ") || "Sesión";

                        return (
                          <option key={s.id} value={s.id} className="bg-[#11161C]">
                            {etiqueta}
                          </option>
                        );
                      });

                      return grupo.rotulo ? (
                        <optgroup key={grupo.clave} label={grupo.rotulo} className="bg-[#11161C]">
                          {opciones}
                        </optgroup>
                      ) : (
                        <Fragment key={grupo.clave}>{opciones}</Fragment>
                      );
                    })}
                  </select>
                </label>

                {/*
                | Las cifras del día (02/11/2026), en UNA fila y a la misma altura (12/12/2026,
                | jueces de comunicación): la tarjeta de disponibles se estiraba hasta la altura
                | de la de tareas y dejaba un hueco vacío bajo la cifra. Qué falta, debajo y a
                | todo el ancho (`resumenTareas`, más abajo en esta barra).
                */}
                <div className="flex min-w-0 flex-wrap items-center gap-1.5" role="group" aria-label="El día en cifras">
                  <span className="js-cifra flex min-h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1">
                    <Users size={13} className="text-[#C8A96B]" aria-hidden />
                    <b className="js-num text-[20px] leading-none text-white">{disponibles}</b>
                    <span className="text-[11px] uppercase tracking-[0.12em] text-white/55">disponibles</span>
                  </span>
                  {bajas.length > 0 && (
                    <span
                      className="js-cifra flex min-h-10 items-center gap-1.5 rounded-xl border border-red-300/25 bg-red-500/[0.06] px-3 py-1"
                      title={bajas.map((j) => `${j.nombre}${j.baja ? ` (${j.baja.toLowerCase()})` : ""}`).join("\n")}
                    >
                      <b className="js-num text-[20px] leading-none text-red-200">{bajas.length}</b>
                      <span className="text-[11px] uppercase tracking-[0.12em] text-red-200/75">{bajas.length === 1 ? "baja" : "bajas"}</span>
                    </span>
                  )}
                  {resumenTareas && (
                    <span
                      className="js-cifra flex min-h-10 flex-col justify-center gap-1 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1"
                      title={`Lista = sin nada que corregir. Con equipos: ${resumenTareas.conEquipos} de ${resumenTareas.total} (la cuenta de Microciclos).`}
                    >
                      <span className="flex items-baseline gap-1.5">
                        <b className={`js-num text-[20px] leading-none ${resumenTareas.listas === resumenTareas.total ? "text-emerald-300" : "text-white"}`}>
                          {resumenTareas.listas}/{resumenTareas.total}
                        </b>
                        <span className="text-[11px] uppercase tracking-[0.12em] text-white/55">tareas listas</span>
                        <span className="text-[11px] text-white/55">· {resumenTareas.conEquipos} con equipos</span>
                      </span>
                      <span className="block h-1 w-full overflow-hidden rounded-full bg-white/10" aria-hidden>
                        <span className="js-barra block h-full rounded-full bg-[#C8A96B]" style={{ width: `${resumenTareas.pct}%` }} />
                      </span>
                    </span>
                  )}
                  {/* 16/11/2026: los porteros llevan su registro aparte; no cuentan en ninguna cifra. */}
                  {sesion.porteros?.length ? (
                    <span className="px-1 text-[11px] text-white/55" title="Llevan un registro independiente, con su entrenador: no entran en los equipos ni en las cifras">
                      Porteros aparte: {sesion.porteros.join(", ")}
                    </span>
                  ) : null}
                </div>

                {/* 28/11/2026 (jueces, estilo): la acción que falta, una vez y arriba, para todas las tareas sin equipos. */}
                {tareasSinEquipos.length > 0 && (
                  <button
                    type="button"
                    onClick={proponFaltan}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#C8A96B] bg-[#C8A96B]/15 px-3 py-1.5 text-[13px] font-semibold text-[var(--rmcf-gold-ink)] transition hover:bg-[#C8A96B]/25 sm:min-h-0"
                    title={`Con el criterio «${rotuloCriterio(criterio)}». Se deshace en un paso.`}
                  >
                    <Shuffle size={14} aria-hidden />
                    {tareasSinEquipos.length === 1 ? "Proponer equipos para la tarea que falta" : `Proponer equipos para las ${tareasSinEquipos.length} tareas que faltan`}
                  </button>
                )}

                <span className="flex-1" />

                {/* 16/11/2026 (jueces): la acción principal a la vista, en oro; lo demás, agrupado en «Más». */}
                {vista !== "diapositivas" && (
                  <button
                    type="button"
                    onClick={() => setVista("diapositivas")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#C8A96B] px-3 py-1.5 text-[12px] font-semibold text-[#0B0F14] transition hover:bg-[#D8B97B] max-md:min-h-10"
                    /* Segunda vuelta: tinta azul noche fija en los dos temas (en día, el blanco sobre oro daba 2,25:1). */
                    style={{ color: "#0B0F14" }}
                    title="Ver, presentar y exportar las diapositivas de la sesión"
                  >
                    <Presentation size={14} /> Diapositivas y exportar
                  </button>
                )}

                {/* 17/11/2026 (jueces): franja más ligera; deshacer y rehacer, sólo icono; los atajos de teclado, en el menú «Sesión». */}
                <Button icon={Undo2} disabled={pasos.atras === 0} onClick={deshaz} title="Deshacer el último cambio (Ctrl+Z)" aria-label="Deshacer" />
                <Button icon={Redo2} disabled={pasos.adelante === 0} onClick={rehaz} title="Rehacer lo deshecho (Ctrl+Y)" aria-label="Rehacer" />

                {/*
                | Lo secundario, en «Más» (30/10/2026): seis botones en la cabecera
                | eran tres filas en el móvil antes de ver un solo campo. Quedan a la
                | vista deshacer y rehacer, que se usan mientras se hacen equipos.
                */}
                <details ref={menuMas} className="relative" onToggle={(e) => ajustaMenu(e.currentTarget)}>
                  <summary
                    className="inline-flex h-9 cursor-pointer list-none items-center gap-1.5 rounded-xl border border-white/12 px-3 text-xs font-medium text-white/75 transition hover:border-white/25 hover:text-white max-md:h-10 [&::-webkit-details-marker]:hidden"
                    aria-label="Más acciones de la sesión"
                  >
                    <MoreHorizontal size={14} /> Sesión
                  </summary>
                  <div className="absolute right-0 top-full z-30 mt-1 flex w-56 max-w-[calc(100vw-24px)] flex-col gap-1 rounded-xl border border-white/15 bg-[#11161C] p-1.5 shadow-2xl">
                    {[
                      { icono: MessageSquareText, texto: "Copiar todo", titulo: "Todas las tareas en texto, para el grupo", hace: () => void copiaTexto(true) },
                      { icono: Keyboard, texto: "Atajos de teclado", titulo: "Atajos de teclado (?)", hace: () => setChuleta(true) },
                      {
                        icono: ClipboardPaste,
                        texto: "Cambiar la lista",
                        titulo: "Volver a pegar la lista del día",
                        hace: () => {
                          setTexto(sesion.texto);
                          setDialogo("lista");
                        },
                      },
                      {
                        icono: Plus,
                        texto: "Nueva sesión",
                        titulo: "Pegar la lista de otro día",
                        hace: () => {
                          setTexto("");
                          setDialogo("nueva");
                        },
                      },
                    ].map(({ icono: Icono, texto: rotulo, titulo, hace }) => (
                      <button
                        key={rotulo}
                        type="button"
                        title={titulo}
                        onClick={() => {
                          menuMas.current?.removeAttribute("open");
                          hace();
                        }}
                        className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] font-semibold text-white/80 hover:bg-white/[0.06] hover:text-white max-md:min-h-10"
                      >
                        <Icono size={14} className="shrink-0" /> {rotulo}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        menuMas.current?.removeAttribute("open");
                        borraSesion();
                      }}
                      className="flex items-center gap-2 rounded-lg border-t border-white/[0.06] px-2.5 py-2 text-left text-[12px] font-semibold text-red-300 hover:bg-red-500/10 max-md:min-h-10"
                    >
                      <Trash2 size={14} className="shrink-0" /> Borrar esta sesión
                    </button>
                  </div>
                </details>

                {/*
                | Qué falta, a todo el ancho y en una línea (12/12/2026): antes colgaba
                | de la tarjeta de tareas y la estiraba. Cada código abre su tarea.
                */}
                {resumenTareas && resumenTareas.faltan.length > 0 && (
                  <p className="flex basis-full flex-wrap items-center gap-x-1 gap-y-0.5 text-[12px] leading-snug text-white/60">
                    <span className="mr-0.5">{resumenTareas.faltan.length === 1 ? "Falta:" : "Faltan:"}</span>
                    {resumenTareas.faltan.map((o, n) => (
                      <Fragment key={o.i}>
                        {n > 0 && <span aria-hidden className="text-white/30">·</span>}
                        <button
                          type="button"
                          onClick={() => {
                            setVista("equipos");
                            irATarea(o.i);
                          }}
                          className="inline-flex min-h-8 items-center rounded-md px-1 font-semibold text-[var(--rmcf-gold-ink)] underline-offset-2 hover:underline max-md:min-h-10"
                          title={`Abrir ${o.codigo} · ${o.nombre}`}
                        >
                          {o.codigo}
                          {n === 0 && o.nombre ? <span className="ml-1 font-normal text-white/70">{o.nombre}</span> : null}
                          {o.que ? <span className="font-normal text-white/60">: {o.que}</span> : null}
                          {n === 0 ? <ArrowRight size={12} className="ml-1" aria-hidden /> : null}
                        </button>
                      </Fragment>
                    ))}
                  </p>
                )}
              </div>
            )}

            {/* ---------------- LA FECHA PEDIDA, SIN SESIÓN ---------------- */}

            {faltaLaPedida && fechaPedida && status !== "loading" && (
              /* max-md:pr-12 (17/11/2026, jueces): el botón flotante ⋮ tapaba la tarjeta en el móvil.
                 01/12/2026: sin sesión elegida, va la primera, debajo del titular: el día que toca
                 manda y la última guardada espera detrás de su botón.
                 17/12/2026 (estilo común, jueces): un `Bloque` con titular de una línea y la
                 `Pastilla` «sin sesión»; las tareas, fichas con el color de su fase (los de
                 /micro_calendar); la explicación, al ⓘ. El botón oro es el de pegar: aquí no. */
              <div className="mt-4">
                {(() => {
                  /* 16/11/2026: las tareas planificadas del día, a la vista antes de pegar la lista. */
                  const plan = planPedida;
                  /* 14/12/2026 (jueces de marketing): cada tarea planificada abre su día en Microciclos. */
                  const microDelDia = Number(registro.find((t) => fechaIsoDeHoja(t.fecha) === fechaPedida && Number(t.micro) > 0)?.micro ?? 0);
                  const hrefMicro = microDelDia > 0 ? `/microcycles?micro=${microDelDia}${mdPedida ? `&md=${encodeURIComponent(mdPedida.replace(/\s+/g, ""))}` : ""}` : "";
                  const faseDe = (codigo: string) => String(registro.find((t) => fechaIsoDeHoja(t.fecha) === fechaPedida && t.tarea.trim() === codigo)?.fase ?? "").trim();
                  const delMicro =
                    deHoy?.fecha === fechaPedida && semanaHoy
                      ? `Micro ${semanaHoy.etiqueta}${semanaHoy.rival ? ` · ${semanaHoy.rival}` : ""}${fechaPedida === hoy ? " · hoy" : " · la próxima sesión"}`
                      : "";

                  return (
                    <Bloque
                      titulo={sesion ? `${fechaCortaTitular(fechaPedida)}${mdPedida ? ` · ${mdPedida}` : ""}` : "El día que toca"}
                      info={
                        <>
                          Pega la lista del delegado para crearla{plan.length ? ": estas tareas salen del microciclo de ese día" : ""}. Cada ficha abre su día en Microciclos; el color es el de su fase (el mismo del calendario del microciclo).
                          {sesion?.fecha && sesion.fecha !== fechaPedida ? ` Estás viendo la del ${fechaCortaTitular(sesion.fecha)}.` : ""}
                        </>
                      }
                      accion={<Pastilla color={ESTADO.neutro}>sin sesión</Pastilla>}
                      frase={
                        <>
                          {delMicro ? <span className="text-white/60">{delMicro}: </span> : null}
                          {plan.length ? `${plan.length} ${plan.length === 1 ? "tarea planificada" : "tareas planificadas"}, a la espera de la lista` : "Sin tareas planificadas: a la espera de la lista"}
                        </>
                      }
                    >
                      {plan.length ? (
                        /* 01/12/2026 (S23): el formato y el contenido, en una segunda línea gris (en el móvil partían a media frase). */
                        <ol className="grid min-w-0 gap-2 sm:grid-cols-2 xl:grid-cols-4" aria-label="Tareas planificadas">
                          {plan.map((p, i) => {
                            const fase = faseDe(p.codigo);
                            const color = colorDeFase(fase);
                            const detalle = [p.formato, p.tiempo > 0 ? `${p.tiempo}′` : "", p.contenidoPrincipal && p.tipo ? p.contenidoPrincipal : ""].filter(Boolean).join(" · ");
                            const nombre = p.tipo || p.contenidoPrincipal || p.codigo;
                            return (
                              <li key={`${p.codigo}-${i}`} className="min-w-0 rounded-xl border border-white/10 border-l-4 bg-white/[0.03] px-3 py-2" style={{ borderLeftColor: color }}>
                                <p className="flex min-w-0 items-center gap-1.5">
                                  <span className="font-mono text-[11px] font-bold tabular-nums text-white/50">{i + 1}</span>
                                  {hrefMicro ? (
                                    <a href={hrefMicro} className="min-w-0 truncate text-[13px] font-semibold text-white underline-offset-2 hover:text-[var(--rmcf-gold-ink)] hover:underline" title={`${p.codigo} en Microciclos`}>
                                      {nombre}
                                    </a>
                                  ) : (
                                    <span className="min-w-0 truncate text-[13px] font-semibold text-white" title={p.codigo}>
                                      {nombre}
                                    </span>
                                  )}
                                </p>
                                {detalle ? <p className="mt-0.5 truncate font-mono text-[11px] tabular-nums text-white/60" title={detalle}>{detalle}</p> : null}
                                {fase ? (
                                  <div className="mt-1.5">
                                    <Pastilla color={color}>{fase}</Pastilla>
                                  </div>
                                ) : null}
                              </li>
                            );
                          })}
                        </ol>
                      ) : null}
                      {/*
                      | 27/12/2026 (jueces de fútbol): «Pegar la lista» aquí y «Pegar del
                      | portapapeles» abajo parecían dos caminos, y ninguna acción principal
                      | estaba activa. Ahora hay un solo botón de pegar, en oro: lee el
                      | portapapeles y lo deja en el recuadro de abajo; «Con la lista del…»
                      | es la alternativa. Con lo pegado, el oro pasa a «Crear la sesión».
                      */}
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button
                          icon={sesion ? Plus : ClipboardPaste}
                          tone={!sesion && !texto.trim() ? "primary" : undefined}
                          onClick={() => {
                            /* Sin sesión a la vista, el recuadro de pegar ya está debajo: se pega del portapapeles y se va a él. */
                            const caja = sesion ? null : document.getElementById("lista-del-dia");

                            if (caja instanceof HTMLTextAreaElement) {
                              caja.scrollIntoView({ behavior: "smooth", block: "center" });
                              caja.focus({ preventScroll: true });
                              void pegaPortapapeles();
                              return;
                            }

                            setTexto("");
                            setDialogo("nueva");
                          }}
                          title={sesion ? undefined : "Pega lo que hayas copiado del grupo (o pégalo con Ctrl+V en el recuadro de abajo)"}
                        >
                          {sesion ? "Crear la sesión" : "Pegar la lista"}
                        </Button>
                        {listaReutilizable ? (
                          <Button
                            icon={Repeat2}
                            onClick={creaConLaUltima}
                            title={`Crea la sesión de este día con los mismos jugadores (y las mismas bajas) que la del ${listaReutilizable.fecha ? fechaCortaTitular(listaReutilizable.fecha) : "último día"}, y las tareas del microciclo. Si alguien cambia, se arregla con «Cambiar la lista».`}
                          >
                            {`Con la lista del ${listaReutilizable.fecha ? fechaCortaTitular(listaReutilizable.fecha) : "último día"} (${disponiblesReutilizables})`}
                          </Button>
                        ) : null}
                        {!sesion && ultimaGuardada ? (
                          <Button icon={History} onClick={() => setSesionId(ultimaGuardada.id)}>
                            {`Ver la última guardada${ultimaGuardada.fecha ? ` (${fechaCortaTitular(ultimaGuardada.fecha)})` : ""}`}
                          </Button>
                        ) : null}
                      </div>
                      {/* 27/12/2026 (jueces de fútbol): el día ya elegido, a un toque de su micro y de los objetivos de su entreno. */}
                      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
                        {microDelDia > 0 ? (
                          <a href={hrefMicro} className="inline-flex min-h-8 items-center gap-1 font-semibold text-[var(--rmcf-gold-ink)] underline-offset-2 hover:underline">
                            Su micro ({microDelDia}) <ArrowRight size={12} aria-hidden />
                          </a>
                        ) : null}
                        <a href={`/analisis-entrenamiento?fecha=${fechaPedida}`} className="inline-flex min-h-8 items-center gap-1 font-semibold text-[var(--rmcf-gold-ink)] underline-offset-2 hover:underline">
                          Objetivos del entreno <ArrowRight size={12} aria-hidden />
                        </a>
                      </p>
                    </Bloque>
                  );
                })()}
              </div>
            )}

            {/* ---------------- EL MICROCICLO DEL DÍA ---------------- */}

            {sesion?.fecha && (
              /* 11/11/2026 (revisión de los expertos): dos líneas a 12-13 px. Arriba el día (micro, MD, rival) y los enlaces; debajo, sólo si hay, lo que el plan tiene distinto con «Traer» al lado. */
              <div className="mt-3 flex min-w-0 flex-col gap-2 rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
                <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
                {contexto ? (
                  <p className="min-w-0 text-[13px] text-white/75">
                    <span className="font-semibold text-[#C8A96B]">Micro {contexto.micro}</span>
                    {contexto.md ? ` · ${contexto.md}` : ""}
                    {contexto.rival ? ` · ${contexto.rival}` : ""}
                    <span className="text-white/55">{` · ${planSesion.length} ${planSesion.length === 1 ? "tarea planificada" : "tareas planificadas"}`}</span>
                  </p>
                ) : null}
                {/* 16/12/2026 (jueces): el rival del microciclo a un toque: su ficha y el plan de partido contra él. */}
                {contexto?.rival ? (
                  <span className="flex flex-wrap items-center gap-1.5">
                    <a
                      href={`/rivals?equipo=${encodeURIComponent(contexto.rival)}`}
                      className="inline-flex min-h-8 items-center rounded-lg border border-[#C8A96B]/40 px-2.5 text-[12px] font-semibold text-[var(--rmcf-gold-ink)] transition hover:bg-[#C8A96B]/10 max-md:min-h-10"
                      title={`La ficha del rival de esta semana: ${contexto.rival}`}
                    >
                      Ficha de {contexto.rival} ›
                    </a>
                    <a
                      href={`/match-preparation?equipo=${encodeURIComponent(contexto.rival)}`}
                      className="inline-flex min-h-8 items-center rounded-lg border border-[#C8A96B]/40 px-2.5 text-[12px] font-semibold text-[var(--rmcf-gold-ink)] transition hover:bg-[#C8A96B]/10 max-md:min-h-10"
                      title={`El plan de partido contra ${contexto.rival}`}
                    >
                      Plan de partido ›
                    </a>
                  </span>
                ) : null}
                <span className="flex-1" />
                <EnlacesDia fecha={sesion.fecha} micro={contexto?.micro} actual="sesion" />
                </div>
                {cambiosPlan && planSesion.length > 0 && (hayCambiosDelPlan(cambiosPlan) || cambiosPlan.sinVinculo > 0) ? (
                <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 border-t border-white/[0.06] pt-2">
                {hayCambiosDelPlan(cambiosPlan) ? (
                  <div className="min-w-0 flex-1 space-y-0.5 text-[12px] leading-snug">
                    {/*
                    | 16/11/2026 (jueces): una tarea del plan que no está en la
                    | sesión es la que Microciclos marca «no se hizo» (misma regla,
                    | lib/sesion-dia/conexion.ts). Ya no se avisa en ámbar como si
                    | faltara: sale en gris, igual que allí; «Traer» la añade si sí
                    | se va a hacer.
                    */}
                    {cambiosPlan.nuevas.length ? (
                      /* 17/11/2026 (jueces): chip de estado con color y enlace al análisis de ese día. */
                      <p className="flex flex-wrap items-center gap-1.5 text-white/70">
                        <span className="rounded-full border border-amber-400/40 bg-amber-400/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-amber-300">no se hizo</span>
                        <span>{cambiosPlan.nuevas.map((p) => `${p.codigo} ${nombreEnSesion(p).toLowerCase()}`).join(", ")}</span>
                        {sesion.fecha ? (
                          <a href={`/analisis-entrenamiento?fecha=${sesion.fecha}`} className="text-[12px] font-semibold text-[#C8A96B] underline-offset-2 hover:underline">
                            Análisis del día →
                          </a>
                        ) : null}
                      </p>
                    ) : null}
                    {cambiosPlan.renombradas.length || cambiosPlan.orden ? (
                      <p className="text-amber-300">
                        {[
                          /* 11/11/2026: las tareas ya casan por el nombre antes que por el código; aquí sólo llega un cambio de nombre de verdad. */
                          cambiosPlan.renombradas.length
                            ? `El plan ${cambiosPlan.renombradas.length === 1 ? "la llama" : "las llama"} de otra forma: ${cambiosPlan.renombradas.map((r) => `${r.de.toLowerCase()} → ${r.a.toLowerCase()}`).join(", ")}`
                            : "",
                          cambiosPlan.orden ? "El plan tiene las tareas en otro orden" : "",
                        ]
                          .filter(Boolean)
                          .join(". ")}
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <p className="min-w-0 flex-1 text-[12px] text-white/55">Hay tareas sin atar a las del plan.</p>
                )}
                  <Button icon={Repeat2} onClick={traeDelMicrociclo} title="Añade las tareas del plan que faltan, pone sus nombres y su orden y ata cada tarea a la suya. Nadie pierde su sitio; se puede deshacer.">
                    Traer
                  </Button>
                </div>
                ) : null}
              </div>
            )}

            {/* ---------------- SIN SESIÓN: PEGAR ---------------- */}

            {/*
            | 14/12/2026 (jueces de marketing): sin sesión, la pantalla se quedaba
            | en un recuadro en medio del vacío. Al lado, los tres pasos y la
            | última sesión guardada a la vista (quién estuvo, quién de baja y
            | los equipos de cada tarea), con cada jugador a su ficha.
            */}
            {!sesion && status !== "loading" && (
              /* 17/12/2026 (estilo común, jueces): mismo ancho que la tarjeta de arriba; los tres
                 pasos, una fila de una línea y su explicación al ⓘ; un solo botón oro. */
              <div className="mt-4 grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
                <Bloque
                  titulo="Pega la lista del día"
                  info={
                    <ol className="list-decimal space-y-1 pl-4">
                      <li><b>Pega la lista</b>: la que manda el delegado al grupo (título, listado y lesionados); los disponibles y los de baja salen solos.</li>
                      <li><b>Haz los equipos</b>: cada tarea del microciclo de ese día, con sus equipos propuestos por puesto; se cambian arrastrando.</li>
                      <li><b>Proyecta o manda</b>: una diapositiva por tarea, en pantalla, PDF o imagen.</li>
                    </ol>
                  }
                >
                  <ol className="mb-3 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[12px]" aria-label="Cómo se hace">
                    {["Pega la lista", "Haz los equipos", "Proyecta o manda"].map((t, i) => (
                      <li key={t} className="flex items-center gap-1.5">
                        {i > 0 && <ArrowRight size={12} className="text-white/30" aria-hidden />}
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-bold tabular-nums ${i === 0 ? "bg-[#C8A96B]/25 text-white" : "bg-white/[0.06] text-white/55"}`}
                        >
                          {i + 1}
                        </span>
                        <span className={i === 0 ? "font-semibold text-white" : "text-white/60"}>{t}</span>
                      </li>
                    ))}
                  </ol>
                  <textarea
                    value={texto}
                    onChange={(e) => setTexto(e.target.value)}
                    rows={14}
                    placeholder={EJEMPLO}
                    aria-label="Lista del día"
                    id="lista-del-dia"
                    className="w-full resize-y rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 font-mono text-[13px] text-white outline-none placeholder:text-white/20 focus:border-[#C8A96B]/50"
                  />
                  <LecturaLista texto={texto} esPorteroNombre={esPorteroNombre} />
                  <div className="mt-3 flex flex-wrap justify-end gap-2">
                    {/* 27/12/2026 (jueces de fútbol): con «El día que toca» arriba, su botón de pegar es el único; aquí sólo cuando esa tarjeta no sale. */}
                    {!(faltaLaPedida && fechaPedida) ? (
                      <Button icon={ClipboardPaste} tone={!texto.trim() ? "primary" : undefined} onClick={() => void pegaPortapapeles()} title="Pega lo que hayas copiado del grupo">
                        Pegar la lista
                      </Button>
                    ) : null}
                    {listaReutilizable && !texto.trim() && !faltaLaPedida ? (
                      <Button icon={Repeat2} onClick={creaConLaUltima} title="Crea la sesión con los mismos jugadores y bajas que la última guardada">
                        {`Con la lista del ${listaReutilizable.fecha ? fechaCortaTitular(listaReutilizable.fecha) : "último día"} (${disponiblesReutilizables})`}
                      </Button>
                    ) : null}
                    <Button tone={texto.trim() ? "primary" : undefined} icon={Wand2} disabled={!texto.trim()} onClick={() => creaSesion()}>
                      Crear la sesión
                    </Button>
                  </div>
                </Bloque>
                <div className="min-w-0 space-y-4">
                  {ultimaGuardada ? <UltimaSesionVista sesion={ultimaGuardada} onAbrir={() => setSesionId(ultimaGuardada.id)} /> : null}
                </div>
              </div>
            )}

            {/* Mientras llega: la forma de la pantalla (sesión, tareas y dos campos), no un «Cargando…» suelto (30/10/2026). */}
            {status === "loading" && !sesion && !cargaAgotada && (
              <div aria-busy="true" aria-label="Cargando las sesiones" className="mt-5 animate-pulse space-y-4">
                <div className="flex flex-wrap gap-2">
                  <div className="h-8 w-64 max-w-full rounded-xl bg-white/[0.07]" />
                  <div className="h-8 w-24 rounded-xl bg-white/[0.05]" />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {Array.from({ length: 4 }, (_, i) => (
                    <div key={i} className="h-9 w-40 rounded-xl bg-white/[0.05]" />
                  ))}
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {Array.from({ length: 2 }, (_, i) => (
                    <div key={i} className="aspect-[3/4] max-h-[420px] w-full rounded-2xl bg-white/[0.04]" />
                  ))}
                </div>
              </div>
            )}

            {cargaAgotada && !sesion && (
              <div className="mt-5">
                <Notice tone="warn" title="Las sesiones no han llegado">
                  <p>El servidor no ha contestado en 15 segundos. Vuelve a pedirlas; lo que tengas en este aparato no se pierde.</p>
                  <div className="mt-2">
                    <Button icon={RefreshCw} onClick={reintentaCarga}>
                      Reintentar
                    </Button>
                  </div>
                </Notice>
              </div>
            )}

            {sesion && tarea && reparto && (
              <>
                {/* ---------------- TIRA DE TAREAS ---------------- */}

                {/* 16/11/2026 (jueces): en el móvil, margen a la derecha para que el botón flotante no tape «+ Tarea».
                    12/12/2026: en el móvil, en una fila que se desliza: apiladas eran cuatro o cinco filas antes de ver un equipo. */}
                <div ref={tira} className="relative mt-5 flex min-w-0 flex-wrap items-stretch gap-1.5 max-md:-mx-4 max-md:flex-nowrap max-md:overflow-x-auto max-md:px-4 max-md:pb-1 max-md:[scrollbar-width:none]">
                  {sesion.tareas.map((t, i) => {
                    const suyos = estadoTareas[i] ?? [];

                    const punto = !tareaLista(suyos)
                      ? "bg-red-400"
                      : suyos.some((a) => a.nivel === "aviso")
                        ? "bg-amber-300"
                        : "bg-emerald-400";

                    return (
                      <button
                        key={t.id}
                        type="button"
                        draggable
                        onDragStart={(e) => {
                          tiraArrastrada.current = i;
                          e.dataTransfer.setData("text/plain", t.id);
                        }}
                        onDragOver={(e) => {
                          if (tiraArrastrada.current !== null) e.preventDefault();
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (tiraArrastrada.current !== null) mueveTarea(tiraArrastrada.current, i);
                          tiraArrastrada.current = null;
                        }}
                        onClick={() => {
                          irATarea(i);
                          setElegido(null);
                        }}
                        /* El código del microciclo y el porqué del punto, en el title (05/11/2026): visibles eran ruido. */
                        title={`${t.nombre}${enlacePlan[i] != null && planSesion[enlacePlan[i] as number]?.codigo ? ` (${planSesion[enlacePlan[i] as number]?.codigo} en el microciclo)` : ""}. ${!tareaLista(suyos) ? "Punto rojo: falta algo" : suyos.some((a) => a.nivel === "aviso") ? "Punto ámbar: con avisos" : "Punto verde: lista"}${suyos.some((a) => a.nivel === "error" || a.nivel === "aviso") ? ` (${suyos.filter((a) => a.nivel === "error" || a.nivel === "aviso").map((a) => a.texto).join(" · ")})` : ""}. Arrástrala para cambiar el orden.`}
                        aria-label={`Tarea ${i + 1}: ${t.nombre}. ${!tareaLista(suyos) ? "Hay algo que corregir" : suyos.some((a) => a.nivel === "aviso") ? "Con avisos" : "Lista"}`}
                        aria-current={i === activa ? "true" : undefined}
                        className={`flex min-w-0 cursor-grab items-center gap-2 rounded-xl border px-3 py-2 text-left transition active:cursor-grabbing max-md:min-h-10 max-md:shrink-0 ${
                          i === activa
                            ? "border-[#C8A96B] bg-[#C8A96B]/12 text-white"
                            : "border-white/10 text-white/60 hover:border-white/25 hover:text-white"
                        }`}
                      >
                        <GripVertical size={12} className="shrink-0 text-white/25" />
                        <span className={`mr-0.5 h-2.5 w-2.5 shrink-0 rounded-full ${punto}`} />
                        {/* 17/11/2026 (r20, jueces): el mismo código del micro que el titular (M-T1…). */}
                        <span className="max-w-[220px] truncate text-[13px] font-semibold uppercase tracking-wide">
                          {(enlacePlan[i] != null && planSesion[enlacePlan[i] as number]?.codigo) || `${i + 1}.`} {t.nombre}
                        </span>
                        {/* Si el análisis la midió, su resultado (24/10/2026). */}
                        {(() => {
                          const r = resultadosDe(i);
                          const pct = r.map((x) => x.porcentaje).filter(Boolean)[0];

                          return r.length && pct ? (
                            <span className={`shrink-0 text-[12px] font-semibold ${r.some((x) => x.cumple === false) ? "text-amber-300" : r.some((x) => x.cumple === true) ? "text-emerald-300" : "text-white/55"}`} title={r.map((x) => `${x.objetivo}: ${x.lectura}`).join("\n")}>
                              {pct}
                            </span>
                          ) : null;
                        })()}
                        <span className="flex shrink-0 -space-x-1">
                          {t.equipos.map((e) => (
                            <span key={e.id} className="h-3 w-3 rounded-full border border-[#0B0F14]" style={{ background: e.color }} />
                          ))}
                        </span>
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={anadeTarea}
                    className="flex items-center gap-1.5 rounded-xl border border-dashed border-white/15 px-3 py-2 text-[12px] font-semibold text-white/55 transition hover:border-[#C8A96B]/60 hover:text-white max-md:min-h-10 max-md:shrink-0 max-md:mr-12"
                  >
                    <Plus size={13} /> Tarea
                  </button>
                </div>

                {/* Qué dice el punto de cada tarea, a la vista (07/11/2026): antes sólo en el title. */}
                <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-white/55">
                  <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-400" /> lista</span>
                  <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-amber-300" /> con avisos</span>
                  <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-red-400" /> falta algo</span>
                </p>

                <div className="mt-4 max-md:pr-10">
                  <Pestanas
                    etiqueta="Vistas de la sesión"
                    valor={vista}
                    onCambia={setVista}
                    opciones={[
                      { clave: "equipos", label: "Equipos", icono: UsersRound },
                      { clave: "diapositivas", label: "Diapositivas", corto: "Diapos", icono: Expand, cuenta: sesion.tareas.length },
                      { clave: "plantilla", label: "Plantilla del día", corto: "Plantilla", icono: Repeat2, cuenta: sesion.jugadores.length },
                    ]}
                  />
                </div>

                {/* grid-cols-1 (30/10/2026): sin columnas declaradas, la pista implícita
                    crecía al ancho mínimo del campo y a 390 px se salía por la derecha
                    (POL FORTUNY y «Crear» cortados). minmax(0,1fr) la ata al ancho. */}
                <div className={`mt-4 grid min-w-0 grid-cols-1 gap-5 ${vista === "equipos" ? "xl:grid-cols-[minmax(0,1fr)_15rem] 2xl:grid-cols-[minmax(0,1fr)_minmax(0,420px)_15rem]" : ""}`}>
                  {/*
                  | 16/12/2026 (jueces): el panel de herramientas en su columna, a la
                  | derecha de los equipos y pegado al bajar; ya no flota encima de la
                  | página. Colocado a mano en la rejilla: el orden no importa.
                  */}
                  {vista === "equipos" && <div ref={setSlotPanel} className="hidden min-w-0 xl:col-start-2 xl:row-span-2 xl:row-start-1 xl:block 2xl:col-start-3" />}
                  {/* ================= EDITOR ================= */}
                  {vista === "equipos" && (
                  <div className="flex min-w-0 flex-col gap-4">
                    {/*
                    | --- ir rápido (02/11/2026) ---
                    | Las formas de tarea de siempre en un toque (equipos, comodines y
                    | propuesta a la vez) y el reparto de otra tarea, de hoy o de otro día,
                    | casado por nombre.
                    */}
                    {fase === "inicio" && (
                      <div className="js-rapido flex min-w-0 flex-col gap-2.5 rounded-2xl border border-[#C8A96B]/25 bg-gradient-to-r from-[#C8A96B]/[0.08] via-white/[0.02] to-transparent p-3">
                        <div className="flex min-w-0 flex-wrap items-center gap-2">
                          <span className="flex shrink-0 items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.18em] text-[#C8A96B]">
                            <Zap size={13} /> En un toque
                          </span>
                          <div className="flex min-w-0 flex-wrap gap-1.5">
                            {FORMATOS_RAPIDOS.map((f) => {
                              const actual = tarea.equipos.length === f.equipos && tarea.comodines === f.comodines;

                              return (
                                <button
                                  key={f.clave}
                                  type="button"
                                  onClick={() => aplicaFormato(f)}
                                  title={`${f.detalle}: pone ${f.equipos} equipos${f.comodines ? ` y ${f.comodines} ${f.comodines === 1 ? "comodín" : "comodines"}` : ""} y propone el reparto`}
                                  className={`js-formato group flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left transition max-md:min-h-10 ${
                                    actual ? "border-[#C8A96B] bg-[#C8A96B]/15 text-white" : "border-white/10 bg-white/[0.03] text-white/75 hover:border-[#C8A96B]/60 hover:text-white"
                                  }`}
                                >
                                  <span className="flex shrink-0 -space-x-1.5" aria-hidden>
                                    {Array.from({ length: f.equipos }, (_, i) => (
                                      <Shirt key={i} size={13} strokeWidth={1.5} style={{ color: "rgba(0,0,0,0.4)", fill: tarea.equipos[i]?.color ?? COLORES[i % COLORES.length].valor }} />
                                    ))}
                                    {f.comodines > 0 && <Shirt size={13} strokeWidth={1.5} style={{ color: "rgba(0,0,0,0.4)", fill: tarea.colorComodin }} />}
                                  </span>
                                  <span className="text-[12px] font-semibold uppercase tracking-wide">{f.rotulo}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* 10/11/2026: el criterio y «Repetir reparto», plegados bajo «Más»;
                            a la vista sólo la fila de formatos. El rótulo dice el criterio en uso. */}
                        <details className="group min-w-0">
                          <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1.5 rounded-lg px-1 py-1 text-[12px] font-semibold text-white/70 hover:text-white max-md:min-h-10 [&::-webkit-details-marker]:hidden">
                            {/* 16/11/2026 (jueces): tres «Más» distintos confundían; éste dice lo que abre. */}
                            <SlidersHorizontal size={13} /> Criterio: {rotuloCriterio(criterio)}
                            {ultimaVez || fuentesCopia.length > 0 ? " · repetir reparto" : ""}
                            <ChevronRight size={13} className="transition group-open:rotate-90" />
                          </summary>
                          <div className="mt-2 flex min-w-0 flex-col gap-2.5">
                        {selectorCriterio}

                        {(ultimaVez || fuentesCopia.length > 0) && (
                          <div className="flex min-w-0 flex-wrap items-center gap-2">
                            <span className="flex shrink-0 items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.18em] text-white/60">
                              <History size={13} /> Repetir reparto
                            </span>
                            {ultimaVez && (
                              <Button
                                icon={History}
                                onClick={() => copiaDe(ultimaVez.sesion, ultimaVez.tarea)}
                                title={`Los equipos de «${ultimaVez.tarea.nombre}» del ${fechaCorta(ultimaVez.sesion)}, casados por nombre`}
                              >
                                Como el {fechaCorta(ultimaVez.sesion)}
                              </Button>
                            )}
                            {fuentesCopia.length > 0 && (
                              <label className="min-w-0">
                                <span className="sr-only">Copiar el reparto de otra tarea</span>
                                <select
                                  value=""
                                  onChange={(e) => {
                                    const [sid, tid] = e.target.value.split("::");
                                    const g = fuentesCopia.find((x) => x.sesion.id === sid);
                                    const t = g?.tareas.find((x) => x.id === tid);
                                    if (g && t) copiaDe(g.sesion, t);
                                  }}
                                  className="max-w-[280px] truncate rounded-xl border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[12px] font-semibold text-white/80 outline-none focus:border-[#C8A96B]/50"
                                >
                                  <option value="" className="bg-[#11161C]">
                                    Copiar de otra tarea…
                                  </option>
                                  {fuentesCopia.map((g) => (
                                    <optgroup key={g.sesion.id} label={g.sesion.id === sesion.id ? "Hoy" : `${fechaCorta(g.sesion)}${g.sesion.titulo && g.sesion.titulo !== "Sesión" ? ` · ${tituloLegible(g.sesion.titulo)}` : ""}`} className="bg-[#11161C]">
                                      {g.tareas.map((t) => (
                                        <option key={t.id} value={`${g.sesion.id}::${t.id}`} className="bg-[#11161C]">
                                          {/* Con la fecha (05/11/2026): «Ataque - Defensa · 2 equipos» salía cuatro veces igual. */}
                                          {g.sesion.id === sesion.id ? "Hoy" : fechaCorta(g.sesion)} · {t.nombre} · {t.equipos.length} {t.equipos.length === 1 ? "equipo" : "equipos"}
                                          {t.comodines ? ` + ${t.comodines}` : ""}
                                        </option>
                                      ))}
                                    </optgroup>
                                  ))}
                                </select>
                              </label>
                            )}
                          </div>
                        )}
                          </div>
                        </details>
                      </div>
                    )}

                    {/* --- configuración de la tarea --- */}
                    <div
                      ref={setAjustesEl}
                      className={`flex min-w-0 flex-wrap items-end gap-x-5 gap-y-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4 max-md:p-3 ${
                        ajustesMovil ? "" : "max-md:[&>*:not(.js-acciones)]:hidden"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setAjustesMovil((v) => !v)}
                        aria-expanded={ajustesMovil}
                        className="js-acciones flex min-h-10 w-full min-w-0 items-center gap-2 text-left text-[13px] font-semibold text-white/80 md:hidden"
                      >
                        <SlidersHorizontal size={14} className="shrink-0 text-[#C8A96B]" />
                        <span className="min-w-0 flex-1 truncate">
                          Ajustes de la tarea
                          <span className="font-normal text-white/50">
                            {" "}
                            · {tarea.equipos.length} {tarea.equipos.length === 1 ? "equipo" : "equipos"}
                            {tarea.comodines > 0 ? ` · ${tarea.comodines} ${tarea.comodines === 1 ? "comodín" : "comodines"}` : ""}
                          </span>
                        </span>
                        <ChevronRight size={15} className={`shrink-0 text-white/50 transition ${ajustesMovil ? "rotate-90" : ""}`} />
                      </button>
                      <label className="block min-w-[200px] flex-1">
                        <span className="mb-1.5 block text-[12px] uppercase tracking-[0.14em] text-white/55">Tarea</span>
                        <input
                          value={tarea.nombre}
                          onChange={(e) => cambiaTarea((t) => ({ ...t, nombre: e.target.value }), `nombre:${tarea.id}`)}
                          placeholder="Rondo 4v4+3"
                          className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-base font-semibold text-white outline-none focus:border-[#C8A96B]/50"
                        />
                      </label>

                      {/* Las reglas en una línea (21/10/2026): salen bajo el título de la diapositiva, con lo que trae la hoja de registro.
                          12/12/2026 (jueces de comunicación): vacías, plegadas en «Más opciones»; los equipos suben. */}
                      {(masOpciones || Boolean(tarea.reglas?.trim())) && (
                      <label className="block min-w-[220px] flex-[2]">
                        <span className="mb-1.5 block text-[12px] uppercase tracking-[0.14em] text-white/55">
                          Reglas <span className="normal-case tracking-normal text-white/30">(salen en la diapositiva)</span>
                        </span>
                        <input
                          value={tarea.reglas ?? ""}
                          onChange={(e) => cambiaTarea((t) => ({ ...t, reglas: e.target.value || undefined }), `reglas:${tarea.id}`)}
                          placeholder="Escribe las reglas de la tarea"
                          className="w-full rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[13px] text-white outline-none placeholder:text-white/30 focus:border-[#C8A96B]/50"
                        />
                        {detalleDe(activa) && <span className="mt-1 block truncate text-[12px] text-white/50" title="Lo que trae la hoja de registro para esta tarea">De la hoja: {detalleDe(activa)}</span>}
                      </label>
                      )}

                      {/* Lo que concluyó el análisis de entrenamiento en esta tarea (24/10/2026), y su valoración en la hoja. */}
                      {(() => {
                        const k = enlacePlan[activa];
                        /* Sólo la de su código del plan (30/10/2026): sin él, la valoración sería de otra tarea. */
                        /* 07/11/2026: y sólo si es la misma tarea (la pareja de «De la hoja»): con el plan renumerado era la nota de otra. */
                        const p = k === null || k === undefined || !tarea.plan || !detalles[activa] ? null : planSesion[k];
                        const suyos = resultadosDe(activa);

                        if (!suyos.length && !(p && (p.evaluacion > 0 || p.analisisPost))) return null;

                        /* «SENSACIÓN JUGADOR» tal cual de la hoja no se leía: en minúscula y diciendo qué es. */
                        const post = p?.analisisPost ? textoDeHoja(p.analisisPost) : "";
                        const postLegible = post && post === post.toUpperCase() ? post.toLowerCase() : post;

                        return (
                          <div className="w-full min-w-0 space-y-1 rounded-xl border border-white/[0.06] px-3 py-2">
                            {p && (p.evaluacion > 0 || p.analisisPost) ? (
                              <p
                                className="text-[11px] text-white/60"
                                title={postLegible ? "Lo que el cuerpo técnico apuntó en la hoja después de la tarea: «conceptual» = sobre la idea de juego; «sensación jugador» = cómo la vivieron los jugadores" : undefined}
                              >
                                {[
                                  p.evaluacion > 0 ? `Valoración en el microciclo: ${String(p.evaluacion).replace(".", ",")} de 10` : "",
                                  /* 17/11/2026 (jueces): «análisis post: Conceptual» no se entendía; dice qué es. */
                                  postLegible ? `${p.evaluacion > 0 ? "r" : "R"}evisión del cuerpo técnico tras la tarea: ${postLegible === "conceptual" ? "conceptual (sobre la idea de juego)" : postLegible}` : "",
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            ) : null}
                            {suyos.map((r) => (
                              <LineaResultado key={r.id} r={r} />
                            ))}
                          </div>
                        );
                      })()}

                      {/* 16/12/2026 (jueces): en portátil, el número de equipos sólo en el panel de su columna; aquí no se repite. */}
                      <div className="xl:hidden">
                        <span className="mb-1.5 block text-[12px] uppercase tracking-[0.14em] text-white/55">Equipos</span>
                        <Segmented
                          ariaLabel="Número de equipos"
                          value={String(tarea.equipos.length)}
                          options={["1", "2", "3", "4", "5", "6"].map((n) => ({ key: n, label: n }))}
                          onChange={(n) => cambiaTarea((t) => conEstructurasPreferidas(conEquipos(t, Number(n)), usoEstructuras, t))}
                        />
                      </div>

                      {/* 12/12/2026: el formato, también plegado; el botón de abajo dice «con estructura» cuando lo está. */}
                      {masOpciones && (
                      <div>
                        <span className="mb-1.5 block text-[12px] uppercase tracking-[0.14em] text-white/55">Formato</span>
                        <Segmented
                          ariaLabel="Sólo equipos o con estructura"
                          value={tarea.conEstructura ? "estructura" : "equipos"}
                          options={[
                            { key: "equipos", label: "Sólo equipos" },
                            { key: "estructura", label: "Con estructura" },
                          ]}
                          onChange={(v) =>
                            cambiaTarea((t) =>
                              /* Al encenderla, cada equipo sin dibujo recibe el que más usáis con los que tiene (15/12/2026). */
                              conEstructurasPreferidas({ ...t, conEstructura: v === "estructura" }, usoEstructuras, t),
                            )
                          }
                        />
                      </div>
                      )}

                      {/*
                      | Segunda vuelta (16/11/2026, jueces): lo secundario se pliega en
                      | «Más opciones» —cambio a mitad, tamaño del campo y comodines— y
                      | sólo sale solo si ya se está usando. Los equipos suben.
                      */}
                      {(masOpciones || tareaBase?.cambio) && (
                      <div>
                        <span className="mb-1.5 block text-[12px] uppercase tracking-[0.14em] text-white/55">Cambio a mitad</span>
                        {tareaBase?.cambio ? (
                          <div className="flex items-center gap-1.5">
                            <Segmented
                              ariaLabel="Qué momento de la tarea se edita"
                              value={fase}
                              options={[
                                { key: "inicio", label: "Inicio" },
                                { key: "cambio", label: "Tras el cambio" },
                              ]}
                              onChange={(v) => {
                                setFase(v);
                                setElegido(null);
                                setHuecoTocado(null);
                              }}
                            />
                            <button
                              type="button"
                              onClick={async () => {
                                if (!(await confirmar("¿Quitar el cambio a mitad de tarea? Se queda sólo el inicio."))) return;
                                cambiaTareaBase(quitaCambio);
                                setFase("inicio");
                              }}
                              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-white/45 transition hover:border-red-300/40 hover:text-red-300 max-md:h-10 max-md:w-10"
                              title="Quitar el cambio a mitad de tarea"
                              aria-label="Quitar el cambio a mitad de tarea"
                            >
                              <X size={14} />
                            </button>
                          </div>
                        ) : (
                          <Button
                            icon={Repeat2}
                            onClick={() => {
                              cambiaTareaBase(creaCambio);
                              setFase("cambio");
                              toast.success("Marcado el cambio a mitad de tarea", {
                                description: "Ahora estás en «Tras el cambio»: mueve a quien cambie de equipo o de sitio. El inicio no se toca.",
                              });
                            }}
                            title="Marcar qué jugadores cambian de equipo o de sitio a mitad de tarea"
                          >
                            Marcar cambio
                          </Button>
                        )}
                      </div>
                      )}

                      {(masOpciones || modoSoltar === "compartir") && (
                      <div>
                        <span className="mb-1.5 block text-[12px] uppercase tracking-[0.14em] text-white/55">Al soltar encima de otro</span>
                        <Segmented
                          ariaLabel="Qué pasa al soltar a un jugador encima de otro"
                          value={modoSoltar}
                          options={[
                            { key: "cambiar", label: "Cambiar" },
                            { key: "compartir", label: "Compartir puesto" },
                          ]}
                          onChange={setModoSoltar}
                        />
                      </div>
                      )}

                      {/*
                      | 12/12/2026: siempre a la vista, y plegado dice lo que esconde en uso
                      | («Más opciones · con estructura, reglas»).
                      */}
                      <button
                        type="button"
                        onClick={() => setMasOpciones((v) => !v)}
                        aria-expanded={masOpciones}
                        className="flex min-h-[32px] max-w-full items-center gap-1 self-end rounded-lg px-2 py-1 text-left text-[12px] font-semibold text-white/60 transition hover:text-white max-md:min-h-10"
                        title="Reglas, formato con estructura, cambio a mitad, tamaño del campo, comodines y qué pasa al soltar a un jugador encima de otro"
                      >
                        <ChevronRight size={13} className={`shrink-0 transition ${masOpciones ? "rotate-90" : ""}`} />
                        <span className="min-w-0">
                          {masOpciones ? "Menos opciones" : "Más opciones"}
                          {!masOpciones && (tarea.conEstructura || (!tarea.reglas?.trim() && detalleDe(activa))) ? (
                            <span className="font-normal text-white/50">
                              {" · "}
                              {[tarea.conEstructura ? "con estructura" : "", !tarea.reglas?.trim() && detalleDe(activa) ? "reglas de la hoja" : ""].filter(Boolean).join(", ")}
                            </span>
                          ) : null}
                        </span>
                      </button>

                      {tarea.conEstructura && (masOpciones || campoGrande) && (
                        <div>
                          <span className="mb-1.5 block text-[12px] uppercase tracking-[0.14em] text-white/55">Tamaño del campo</span>
                          <Segmented
                            ariaLabel="Tamaño del campo"
                            value={campoGrande ? "grande" : "normal"}
                            options={[
                              { key: "normal", label: "Normal" },
                              { key: "grande", label: "Campo grande" },
                            ]}
                            onChange={(v) => setCampoGrande(v === "grande")}
                          />
                        </div>
                      )}

                      {(masOpciones || tarea.comodines > 0) && (
                      <div>
                        <span className="mb-1.5 block text-[12px] uppercase tracking-[0.14em] text-white/55">Comodines</span>
                        <div className="flex items-center gap-2">
                          <Segmented
                            ariaLabel="¿Hay comodines?"
                            value={tarea.comodines > 0 ? "si" : "no"}
                            options={[
                              { key: "no", label: "No" },
                              { key: "si", label: "Sí" },
                            ]}
                            onChange={(v) =>
                              cambiaTarea((t) => {
                                if (v === "si") return { ...t, comodines: Math.max(1, t.comodines || 2) };

                                /* Sin comodines: los que lo eran se quedan sin colocar. */
                                const sitio = { ...t.sitio };

                                for (const [id, d] of Object.entries(sitio)) if (d === COMODIN) delete sitio[id];

                                return { ...t, comodines: 0, sitio };
                              })
                            }
                          />
                          {tarea.comodines > 0 && (
                            <>
                              <Contador
                                valor={tarea.comodines}
                                min={1}
                                max={8}
                                onCambia={(n) => cambiaTarea((t) => ({ ...t, comodines: n }))}
                              />
                              <Muestra
                                color={tarea.colorComodin}
                                titulo="Color de los comodines"
                                onCambia={(c) => cambiaTarea((t) => ({ ...t, colorComodin: c }))}
                              />
                            </>
                          )}
                        </div>
                      </div>
                      )}

                      {/*
                      | 11/11/2026 (revisión de los expertos): una sola acción principal,
                      | «Proponer equipos», en dorado. «Completar» sólo cuando sirve (hay
                      | alguien colocado y alguien pendiente) y lo demás —vaciar, copiar,
                      | duplicar, mover y quitar la tarea— plegado en «Más».
                      */}
                      {/* 16/12/2026 (jueces): «Proponer / Otra propuesta» y «Completar» van sólo en el panel de herramientas (columna en portátil, barra en móvil); aquí no se repiten. */}
                      <div className="js-acciones flex flex-wrap items-center gap-2">
                        <details ref={menuTarea} className="relative" onToggle={(e) => ajustaMenu(e.currentTarget)}>
                          <summary
                            className="inline-flex h-9 cursor-pointer list-none items-center gap-1.5 rounded-xl border border-white/12 px-3 text-xs font-medium text-white/75 max-md:h-10 transition hover:border-white/25 hover:text-white [&::-webkit-details-marker]:hidden"
                            aria-label="Más acciones de esta tarea"
                          >
                            <MoreHorizontal size={13} /> Tarea
                          </summary>
                          <div className="absolute right-0 top-full z-30 mt-1 flex w-60 max-w-[calc(100vw-24px)] flex-col gap-1 rounded-xl border border-white/15 bg-[#11161C] p-1.5 shadow-2xl">
                            {(
                              [
                                { clave: "vaciar", icono: Eraser, texto: "Vaciar la tarea", titulo: "Saca a todos de los equipos y los comodines de esta tarea (se puede deshacer)", apagado: enTarea === 0 },
                                { clave: "anterior", icono: Copy, texto: "Como la anterior", titulo: "Mismos equipos, colores y comodines que la tarea anterior", apagado: activa === 0 || fase === "cambio" },
                                { clave: "duplicar", icono: Plus, texto: "Duplicar la tarea", titulo: "Duplicar esta tarea con sus equipos", apagado: false },
                                /* Reordenar sin arrastrar (21/10/2026): la tira sólo se arrastra con ratón; en la tableta y con teclado, así. */
                                { clave: "antes", icono: ChevronLeft, texto: "Mover antes", titulo: "Mover esta tarea un puesto antes", apagado: activa === 0 },
                                { clave: "despues", icono: ChevronRight, texto: "Mover después", titulo: "Mover esta tarea un puesto después", apagado: activa >= sesion.tareas.length - 1 },
                              ] as const
                            ).map(({ clave, icono: Icono, texto: rotulo, titulo, apagado }) => (
                              <button
                                key={clave}
                                type="button"
                                title={titulo}
                                disabled={apagado}
                                onClick={(e) => {
                                  e.currentTarget.closest("details")?.removeAttribute("open");
                                  if (clave === "vaciar") {
                                    cambiaTarea((t) => ({
                                      ...t,
                                      sitio: Object.fromEntries(Object.entries(t.sitio).filter(([, d]) => d === FUERA)),
                                      equipos: t.equipos.map((eq) => ({ ...eq, orden: undefined, posiciones: undefined, pares: undefined, autoOrden: undefined })),
                                    }));
                                    toast.success("Tarea vaciada", { action: { label: "Deshacer", onClick: deshaz } });
                                  } else if (clave === "anterior") copiaAnterior();
                                  else if (clave === "duplicar") duplica();
                                  else mueveTarea(activa, clave === "antes" ? activa - 1 : activa + 1);
                                }}
                                className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] font-semibold text-white/80 hover:bg-white/[0.06] hover:text-white disabled:cursor-not-allowed disabled:opacity-40 max-md:min-h-10"
                              >
                                <Icono size={14} className="shrink-0" /> {rotulo}
                              </button>
                            ))}
                            <button
                              type="button"
                              disabled={sesion.tareas.length <= 1}
                              onClick={(e) => {
                                e.currentTarget.closest("details")?.removeAttribute("open");
                                quitaTarea();
                              }}
                              className="flex items-center gap-2 rounded-lg border-t border-white/[0.06] px-2.5 py-2 text-left text-[12px] font-semibold text-red-300 hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-40 max-md:min-h-10"
                            >
                              <Trash2 size={14} className="shrink-0" /> Quitar esta tarea
                            </button>
                          </div>
                        </details>
                      </div>

                      {/* Tras el cambio a mitad no se ve «En un toque»: el criterio, aquí. */}
                      {fase === "cambio" && <div className="mt-3">{selectorCriterio}</div>}
                    </div>

                    {/*
                    | --- por qué va cada uno donde va (02/11/2026) ---
                    | Una línea por equipo del último reparto propuesto con el
                    | criterio elegido. Se va al tocar «Cerrar» o al cambiar de tarea.
                    */}
                    {explicacionVisible && (
                      <div className="js-explicacion min-w-0 rounded-2xl border border-[#C8A96B]/25 bg-[#C8A96B]/[0.05] p-3" aria-live="polite">
                        <div className="mb-1.5 flex min-w-0 items-center gap-2">
                          <span className="min-w-0 flex-1 truncate text-[11px] font-bold uppercase tracking-[0.18em] text-[#C8A96B]">Reparto · {explicacionVisible.criterio}</span>
                          <button
                            type="button"
                            onClick={deshazPropuesta}
                            className="flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg px-2 text-[11px] font-semibold text-white/60 transition hover:bg-white/[0.06] hover:text-white max-md:min-h-10"
                            title="Vuelve a como estaba antes de proponer (Ctrl+Z)"
                          >
                            <Undo2 size={13} /> Deshacer
                          </button>
                          <button
                            type="button"
                            onClick={() => setExplicacion(null)}
                            aria-label="Cerrar la explicación del reparto"
                            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white/45 transition hover:bg-white/[0.06] hover:text-white max-md:h-10 max-md:w-10"
                          >
                            <X size={14} />
                          </button>
                        </div>
                        {explicacionVisible.aviso && <p className="mb-1.5 text-[11px] text-amber-300">{explicacionVisible.aviso}</p>}
                        <ul className="flex min-w-0 flex-col gap-1">
                          {explicacionVisible.lineas.map((l) => (
                            <li key={l.equipo} className="flex min-w-0 items-start gap-2 text-[12px] leading-snug text-white/80">
                              <Shirt size={14} aria-hidden className="mt-0.5 shrink-0" strokeWidth={1.5} style={{ color: "rgba(0,0,0,0.4)", fill: l.color }} />
                              <span className="min-w-0 break-words">
                                <b className="font-semibold text-white">{l.nombre}:</b> {l.texto}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/*
                    | --- estado de la tarea, a la vista (21/10/2026) ---
                    | El validador iba al final de la página (o a la derecha sólo
                    | en pantallas muy anchas): con el portátil o el móvil nadie
                    | lo veía mientras hacía los equipos. Aquí, en una línea.
                    */}
                    {(() => {
                      /*
                      | Una sola franja de estado (30/10/2026): primero lo que bloquea
                      | (los errores y el «faltan 2 para 10v10» de la hoja) y después los
                      | desequilibrios por puesto, uno por línea. «Todos colocados» ya no
                      | va aparte y el validador de abajo va plegado: antes decían tres
                      | cosas distintas a la vez.
                      */
                      const peso = (a: (typeof avisos)[number]) => (a.nivel === "error" && !a.pendiente ? 0 : a.nivel === "error" ? 1 : /^La hoja dice/.test(a.texto) ? 2 : 3);
                      const problemas0 = avisos.filter((a) => a.nivel === "error" || a.nivel === "aviso").sort((a, b) => peso(a) - peso(b));
                      /*
                      | 11/11/2026 (revisión de los expertos): con la tarea vacía, «faltan
                      | 10 por colocar» no es un fallo, es lo que hay que hacer. Estado
                      | neutro en una línea y sin nombres (están en «Sin colocar»); tras el
                      | primer reparto, ámbar. El rojo, sólo para los avisos de verdad: la
                      | lista con repetidos, un comodín de más o quien no tiene demarcación.
                      */
                      const pendientes = problemas0.filter((a) => a.pendiente);
                      const reales = problemas0.filter((a) => !a.pendiente);
                      const vacia = enTarea === 0;
                      const problemas = vacia ? reales : problemas0;
                      const comodinDeMas = reparto.comodines.length > tarea.comodines && tarea.comodines > 0;
                      /* Quien no tiene demarcación, en rojo cuando ya hay reparto (el reparto por puesto lo ha colocado a ciegas); antes, ámbar. */
                      const grave = reales.some((a) => a.nivel === "error") || comodinDeMas || (!vacia && sinDemarcacion.length > 0);
                      const aColocar = reparto.sinSitio.length;

                      if (vacia && !problemas.length && !sinDemarcacion.length) {
                        return (
                          <p role="status" className="flex min-w-0 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[13px] text-white/70 max-md:order-last">
                            <Info size={14} className="shrink-0 text-white/50" />
                            <span className="min-w-0">
                              {aColocar > 0 ? `Coloca a ${aColocar === 1 ? "1 jugador" : `los ${aColocar}`} o pulsa «Proponer equipos».` : "Nadie hace esta tarea: pasa a alguien de «No hacen esta tarea» a un equipo."}
                            </span>
                          </p>
                        );
                      }

                      return (
                        <div
                          role="status"
                          /* En el móvil el aviso va DEBAJO de los campos (order-last): encima ocupaba media pantalla antes de ver los equipos. */
                          className={`flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5 rounded-xl border px-3 py-2 text-[12px] leading-snug max-md:order-last ${
                            grave
                              ? "border-red-400/30 bg-red-500/[0.06] text-red-200"
                              : problemas.length || pendientes.length
                                ? "border-amber-400/40 bg-amber-400/[0.05] text-amber-100"
                                : "border-emerald-400/30 bg-emerald-400/[0.05] text-emerald-200"
                          }`}
                        >
                          {grave ? ICONO_AVISO.error : problemas.length || pendientes.length ? ICONO_AVISO.aviso : ICONO_AVISO.ok}
                          <span className="min-w-0 flex-1 basis-60">
                            {vacia && aColocar > 0 && <span className="mb-0.5 block text-white/70">Coloca a los {aColocar} o pulsa «Proponer equipos».</span>}
                            {/* 10/11/2026: una línea de titular («Faltan 3 jugadores») y el
                                detalle plegado; las acciones siguen a la vista debajo. */}
                            {problemas.length === 0 ? (
                              vacia ? null : sinDemarcacion.length ? (
                                "Todos colocados y equipos parejos."
                              ) : (
                                "Lista para presentar: nadie olvidado, nadie repetido y equipos parejos por puesto."
                              )
                            ) : problemas.length === 1 ? (
                              /* 16/11/2026 (jueces): un aviso solo es una frase y su acción; sin «Ver el detalle» que lo repite. */
                              <span className="block font-semibold">{problemas[0].mete ? (problemas[0].titular ?? problemas[0].texto) : problemas[0].texto}</span>
                            ) : (
                              <>
                                <span className="block font-semibold">
                                  {problemas[0].titular ?? problemas[0].texto}
                                  {problemas.length > 1 ? ` · ${problemas.length - 1} ${problemas.length === 2 ? "aviso más" : "avisos más"}` : ""}
                                </span>
                                <details className="mt-0.5">
                                  <summary className="cursor-pointer select-none text-[11px] underline underline-offset-2 opacity-80">Ver el detalle</summary>
                                  {problemas.map((a) => (
                                    <span key={a.texto} className="mt-0.5 block">
                                      {a.texto}
                                    </span>
                                  ))}
                                </details>
                              </>
                            )}
                            {sinDemarcacion.length > 0 && (
                              <span className="mt-1 block">
                                {sinDemarcacion.length === 1 ? "1 sin demarcación" : `${sinDemarcacion.length} sin demarcación`} ({sinDemarcacion.map((j) => j.nombre).join(", ")}): el reparto por puesto no sabe dónde juegan.{" "}
                                <button type="button" onClick={() => setVista("plantilla")} className="font-semibold underline underline-offset-2">
                                  Asignar
                                </button>
                              </span>
                            )}
                            {/* La propuesta de cambio, en su propio botón y en su propia línea. */}
                            {problemas.some((a) => a.ajustaComodines) && (
                              <span className="mt-1.5 flex flex-wrap gap-1.5">
                                {problemas
                                  .filter((a) => a.ajustaComodines)
                                  .map((a) => (
                                    <button
                                      key={a.texto}
                                      type="button"
                                      onClick={() => {
                                        cambiaTarea((t) => ajustaComodines(t, sesion.jugadores, opcionesReparto));
                                        toast.success("Comodines ajustados", { action: { label: "Deshacer", onClick: deshaz } });
                                      }}
                                      className="inline-flex rounded-md border border-current px-2 py-1 text-[12px] font-semibold"
                                    >
                                      {a.ajustaComodines}
                                    </button>
                                  ))}
                              </span>
                            )}
                            {/* Segunda vuelta (16/11/2026): «falta 1» con su solución en un toque. */}
                            {problemas.some((a) => a.mete) && (
                              <span className="mt-1.5 flex flex-wrap gap-1.5">
                                {problemas
                                  .filter((a) => a.mete)
                                  .map((a) => (
                                    <button
                                      key={a.mete!.id}
                                      type="button"
                                      onClick={() => {
                                        cambiaTarea((t) => ({ ...t, sitio: { ...t.sitio, [a.mete!.id]: a.mete!.equipo } }));
                                        toast.success(a.mete!.texto, { action: { label: "Deshacer", onClick: deshaz } });
                                      }}
                                      /* 16/11/2026 (jueces): la acción principal del aviso, rellena en oro. */
                                      className="inline-flex min-h-9 items-center rounded-lg bg-[#C8A96B] px-3 py-1.5 text-[13px] font-semibold text-black transition hover:bg-[#d8bc80]"
                                    >
                                      {a.mete!.texto}
                                    </button>
                                  ))}
                              </span>
                            )}
                            {problemas.some((a) => a.arreglo) && (
                              <span className="mt-1.5 flex flex-wrap gap-1.5">
                                {problemas
                                  .filter((a) => a.arreglo)
                                  .map((a) => (
                                    <button
                                      key={a.arreglo!.a}
                                      type="button"
                                      onClick={() => {
                                        cambiaTarea((t) => intercambiaSitios(t, a.arreglo!.a, a.arreglo!.b));
                                        toast.success(a.arreglo!.texto, { action: { label: "Deshacer", onClick: deshaz } });
                                      }}
                                      className="inline-flex rounded-md border border-current px-2 py-1 text-[11px] font-semibold"
                                    >
                                      {a.arreglo!.texto}
                                    </button>
                                  ))}
                              </span>
                            )}
                          </span>
                          {/* 28/11/2026 (jueces, estilo): la tarea no cabe con los de hoy: ajustarla en un toque (y proponer el reparto).
                              16/12/2026 (jueces): a la derecha del titular, en la misma línea, con su efecto: «Aplicar propuesta · 8 contra 8 y 4 comodines». */}
                          {problemas.some((a) => a.ajustaFormato) && (
                            <span className="ml-auto flex shrink-0 flex-wrap items-center gap-1.5">
                              {problemas
                                .filter((a) => a.ajustaFormato)
                                .map((a) => (
                                  <button
                                    key={a.ajustaFormato!.texto}
                                    type="button"
                                    onClick={() => {
                                      if (!tarea) return;
                                      const p = proponCon(conFormato(tarea, a.ajustaFormato!.equipos, a.ajustaFormato!.comodines), formatoDe(activa));
                                      cambiaTarea(() => p.tarea);
                                      setExplicacion({ tarea: tarea.id, fase, criterio: rotuloCriterio(criterio), lineas: p.lineas, aviso: p.aviso });
                                      toast.success(`${a.ajustaFormato!.efecto ?? a.ajustaFormato!.texto}: equipos propuestos`, { action: { label: "Deshacer", onClick: deshazPropuesta } });
                                    }}
                                    title={a.ajustaFormato!.efecto ? `${a.ajustaFormato!.efecto}, con el criterio «${rotuloCriterio(criterio)}». Se deshace en un paso.` : undefined}
                                    className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-[#C8A96B] px-3 py-1.5 text-[13px] font-semibold text-black transition hover:bg-[#d8bc80]"
                                    style={{ color: "#0B0F14" }}
                                  >
                                    {a.ajustaFormato!.texto}
                                    {a.ajustaFormato!.efecto ? <span className="font-normal">· {a.ajustaFormato!.efecto}</span> : null}
                                  </button>
                                ))}
                            </span>
                          )}
                        </div>
                      );
                    })()}

                    {/* --- sin colocar --- (con todos colocados no se pinta: eso ya lo dice la franja; sí con alguien en la mano, para soltarlo aquí) */}
                    {(reparto.sinSitio.length > 0 || Boolean(elegido)) && (
                    <Caja
                      destino="sin"
                      encima={sobre === "sin"}
                      titulo="Sin colocar"
                      cuenta={reparto.sinSitio.length}
                      activa={Boolean(elegido)}
                      alerta={reparto.sinSitio.length > 0}
                      tenue={reparto.sinSitio.length === 0}
                      compacta={reparto.sinSitio.length === 0}
                      atajo="0"
                      onSoltar={() => suelta(null)}
                      vacio="Nadie pendiente. Arrastra a un jugador para cambiarlo de sitio, o tócalo y toca su sitio."
                    >
                      {ordenPorPuesto(reparto.sinSitio, puestoDe).map(chip)}
                    </Caja>
                    )}

                    {/*
                    | 12/12/2026 (jueces de comunicación): el jugador elegido, en una barra
                    | fija abajo. Antes la línea iba encima de los campos y, al tocar a
                    | alguien en el campo, quedaba fuera de la pantalla: ni se veía qué
                    | hacer ni su ficha. A la izquierda en el móvil, para no tapar el botón
                    | flotante de herramientas.
                    */}
                    {elegido && (
                      <div
                        role="status"
                        data-export-hide
                        className="fixed bottom-3 left-3 right-16 z-40 mx-auto flex max-w-2xl flex-wrap items-center gap-x-3 gap-y-1.5 rounded-2xl border border-[#C8A96B]/50 bg-[#11161C] px-3 py-2 text-[12px] text-white/75 shadow-2xl print:hidden sm:bottom-6 sm:right-24"
                      >
                        <p className="min-w-0 flex-1 basis-56">
                          <b className="uppercase text-[var(--rmcf-gold-ink)]">{sesion.jugadores.find((j) => j.id === elegido)?.nombre}</b>: toca su equipo, un hueco del campo u otro jugador
                          <span className="max-md:hidden">
                            {tarea.equipos.length > 1 ? ` (o pulsa 1-${tarea.equipos.length}` : " (o pulsa 1"}
                            {tarea.comodines > 0 ? ", C comodín" : ""}, F fuera, Esc cancelar)
                          </span>
                        </p>
                        {/*
                        | 17/11/2026 (jueces): con un jugador elegido, su ficha y su
                        | seguimiento, rotulados y con él ya elegido (otra pestaña, para
                        | no perder el reparto). Sólo los de la plantilla.
                        */}
                        {(() => {
                          const j = sesion.jugadores.find((x) => x.id === elegido);

                          if (!j || !puestosAuto[j.id]) return null;

                          const nombre = limpiaJugador(j).nombre;

                          return (
                            <span className="flex flex-wrap gap-2">
                              <a href={hrefJugador("ficha", { nombre })} target="_blank" rel="noreferrer" className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[#C8A96B]/40 px-2 py-0.5 font-semibold text-[var(--rmcf-gold-ink)] hover:bg-[#C8A96B]/10 max-md:min-h-10">
                                <UserRound size={12} aria-hidden /> Su ficha
                              </a>
                              <a href={hrefJugador("seguimiento", { nombre })} target="_blank" rel="noreferrer" className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-white/15 px-2 py-0.5 font-semibold text-white/75 hover:text-white max-md:min-h-10">
                                Su seguimiento
                              </a>
                            </span>
                          );
                        })()}
                        <button
                          type="button"
                          onClick={() => setElegido(null)}
                          className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 font-semibold text-white/60 transition hover:bg-white/[0.06] hover:text-white max-md:min-h-10"
                          title="Soltar al jugador elegido (Esc)"
                        >
                          <X size={13} aria-hidden /> Cancelar
                        </button>
                      </div>
                    )}

                    {/*
                    | 12/12/2026 (pendiente de los jueces): tocar a un jugador EN EL CAMPO
                    | también saca su barra, con lo que hace el siguiente toque y su ficha.
                    */}
                    {!elegido && huecoTocado?.jugador && (() => {
                      const j = sesion.jugadores.find((x) => x.id === huecoTocado.jugador);

                      if (!j) return null;

                      const nombre = limpiaJugador(j).nombre;

                      return (
                        <div
                          role="status"
                          data-export-hide
                          className="fixed bottom-3 left-3 right-16 z-40 mx-auto flex max-w-2xl flex-wrap items-center gap-x-3 gap-y-1.5 rounded-2xl border border-[#C8A96B]/50 bg-[#11161C] px-3 py-2 text-[12px] text-white/75 shadow-2xl print:hidden sm:bottom-6 sm:right-24"
                        >
                          <p className="min-w-0 flex-1 basis-56">
                            <b className="uppercase text-[var(--rmcf-gold-ink)]">{j.nombre}</b>: toca otro hueco de su campo para cambiarlos de sitio
                          </p>
                          {puestosAuto[j.id] ? (
                            <span className="flex flex-wrap gap-2">
                              <a href={hrefJugador("ficha", { nombre })} target="_blank" rel="noreferrer" className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-[#C8A96B]/40 px-2 py-0.5 font-semibold text-[var(--rmcf-gold-ink)] hover:bg-[#C8A96B]/10 max-md:min-h-10">
                                <UserRound size={12} aria-hidden /> Su ficha
                              </a>
                              <a href={hrefJugador("seguimiento", { nombre })} target="_blank" rel="noreferrer" className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-white/15 px-2 py-0.5 font-semibold text-white/75 hover:text-white max-md:min-h-10">
                                Su seguimiento
                              </a>
                            </span>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => setHuecoTocado(null)}
                            className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 font-semibold text-white/60 transition hover:bg-white/[0.06] hover:text-white max-md:min-h-10"
                            title="Soltar al jugador tocado"
                          >
                            <X size={13} aria-hidden /> Cancelar
                          </button>
                        </div>
                      );
                    })()}

                    {/* --- el cambio a mitad de tarea --- */}
                    {tareaBase?.cambio && sesion && (
                      <div
                        className={`rounded-2xl border px-4 py-3 ${fase === "cambio" ? "border-[#C8A96B]/60 bg-[#C8A96B]/[0.08]" : "border-white/10 bg-white/[0.02]"}`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.14em] text-[#E9D5A8]">
                            <Repeat2 size={14} />
                            {fase === "cambio" ? "Editando: tras el cambio" : "Inicio de la tarea"}
                          </p>
                          <button
                            type="button"
                            onClick={() => {
                              setFase(fase === "cambio" ? "inicio" : "cambio");
                              setElegido(null);
                              setHuecoTocado(null);
                            }}
                            className="text-[11px] font-semibold text-white/60 underline-offset-2 hover:text-white hover:underline"
                          >
                            {fase === "cambio" ? "Ver el inicio" : "Ir a «Tras el cambio»"}
                          </button>
                        </div>
                        {(() => {
                          const lista = cambiosDe(tareaBase, sesion.jugadores, puestoDe);

                          return lista.length ? (
                            <ul className="mt-2 grid gap-1 text-[12px] text-white/75 sm:grid-cols-2">
                              {lista.map((c) => (
                                <li key={c.jugador.id} className="flex min-w-0 items-baseline gap-2">
                                  <ArrowRight size={12} className="shrink-0 translate-y-0.5 text-[#C8A96B]" />
                                  <span className="min-w-0">
                                    <b className="uppercase text-white">{c.jugador.nombre}</b> · {c.texto}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="mt-1.5 text-[12px] text-white/50">
                              Todavía no cambia nadie. En «Tras el cambio», mueve a quien cambie de equipo, de sitio en el campo o de pareja.
                            </p>
                          );
                        })()}
                      </div>
                    )}

                    {/*
                    | --- el panel de herramientas (15/12/2026, 2.ª vuelta; el analista: «el menú con las
                    | herramientas o alternativas debería ser lateral o flotante»). En portátil, un panel fijo a
                    | la derecha, siempre a mano mientras se colocan jugadores; en móvil y tableta, una barra
                    | flotante abajo con lo esencial y «Más». Va por portal al body: ningún padre con transform
                    | lo arrastra. Sustituye a la barra fija que sólo salía al bajar. ---
                    */}
                    <PanelSesion slot={slotPanel}>
                      {(compacto, mas, setMas) => {
                        const boton = (
                          <Button tone="primary" icon={Shuffle} onClick={propon} title={`${rotuloCriterio(criterio)}: una propuesta distinta cada vez (P)`}>
                            {enTarea > 0 ? "Otra propuesta" : "Proponer equipos"}
                          </Button>
                        );
                        const proponer = compacto ? boton : <div className="grid [&>button]:w-full [&>button]:justify-center">{boton}</div>;
                        const equipos = compacto ? (
                          <label className="flex shrink-0 items-center gap-1 pl-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-white/55">
                            Equipos
                            <select
                              value={tarea.equipos.length}
                              onChange={(e) => {
                                const n = Number(e.target.value);
                                cambiaTarea((t) => conEstructurasPreferidas(conEquipos(t, n), usoEstructuras, t));
                              }}
                              aria-label="Número de equipos"
                              className="h-10 rounded-lg border border-white/12 bg-[#0B0F14] px-2 text-[15px] font-bold text-white"
                            >
                              {[1, 2, 3, 4, 5, 6].map((n) => (
                                <option key={n} value={n}>
                                  {n}
                                </option>
                              ))}
                            </select>
                          </label>
                        ) : (
                          <span className="grid grid-cols-6 gap-1" role="group" aria-label="Número de equipos">
                            <span className="col-span-6 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/45">Equipos</span>
                            {[1, 2, 3, 4, 5, 6].map((n) => (
                              <button
                                key={n}
                                type="button"
                                aria-pressed={tarea.equipos.length === n}
                                aria-label={`${n} ${n === 1 ? "equipo" : "equipos"}`}
                                onClick={() => cambiaTarea((t) => conEstructurasPreferidas(conEquipos(t, n), usoEstructuras, t))}
                                className={`h-9 min-w-0 rounded-lg border text-[13px] font-bold tabular-nums transition ${tarea.equipos.length === n ? "border-transparent text-[#0B0F14] shadow-sm" : "border-white/10 bg-white/[0.03] text-white/70 hover:border-white/25 hover:bg-white/[0.08]"}`}
                                style={tarea.equipos.length === n ? { background: "#C8A96B" } : undefined}
                              >
                                {n}
                              </button>
                            ))}
                          </span>
                        );
                        const criterioSel = (
                          <label className="flex min-w-0 flex-col gap-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/45">
                            Criterio
                            <select
                              value={criterio}
                              onChange={(e) => esCriterio(e.target.value) && recuerdaCriterio({ criterio: e.target.value })}
                              className="h-9 w-full rounded-lg border border-white/12 bg-[#0B0F14] px-2 text-[13px] font-semibold normal-case tracking-normal text-white"
                            >
                              {CRITERIOS.map((c) => (
                                <option key={c.clave} value={c.clave} disabled={(c.clave === "titulares" || c.clave === "parcial") && sinOnce}>
                                  {c.rotulo}
                                </option>
                              ))}
                            </select>
                          </label>
                        );
                        const resto = (
                          <>
                            {enTarea > 0 && reparto.sinSitio.length > 0 && (
                              <div className="grid [&>button]:w-full [&>button]:justify-center">
                                <Button icon={Wand2} onClick={() => cambiaTarea((t) => completaReparto(t, sesion.jugadores, opcionesReparto))} title="Coloca a los que faltan en el equipo más corto, sin mover a los demás">
                                  Completar ({reparto.sinSitio.length})
                                </Button>
                              </div>
                            )}
                            <div className="grid grid-cols-2 gap-1.5">
                              <button
                                type="button"
                                aria-pressed={Boolean(tarea.conEstructura)}
                                onClick={() => cambiaTarea((t) => conEstructurasPreferidas({ ...t, conEstructura: !t.conEstructura }, usoEstructuras, t))}
                                title="Cada equipo con su dibujo (el que más usáis con los jugadores que tiene) o sólo los equipos"
                                className={`h-10 rounded-xl border px-2 text-[12px] font-semibold transition ${tarea.conEstructura ? "border-[#C8A96B]/60 bg-[#C8A96B]/15 text-[#C8A96B]" : "border-white/12 text-white/70 hover:border-white/25"}`}
                              >
                                Estructura
                              </button>
                              <button
                                type="button"
                                aria-pressed={campoGrande}
                                disabled={!tarea.conEstructura}
                                onClick={() => setCampoGrande((v) => !v)}
                                title="Menos campos por fila y cada uno más grande"
                                className={`h-10 rounded-xl border px-2 text-[12px] font-semibold transition disabled:opacity-35 ${campoGrande ? "border-white/40 bg-white/10 text-white" : "border-white/12 text-white/70 hover:border-white/25"}`}
                              >
                                Campo grande
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => ajustesEl?.scrollIntoView({ behavior: "smooth", block: "start" })}
                              className="h-10 w-full rounded-xl border border-white/12 px-2 text-[12px] font-semibold text-white/70 hover:border-white/25"
                            >
                              ↑ Todos los ajustes de la tarea
                            </button>
                          </>
                        );
                        if (compacto)
                          return (
                            <>
                              <div className="flex min-w-0 items-center gap-1.5 overflow-x-auto rounded-2xl border border-white/10 bg-[#121820]/95 p-1.5 shadow-xl backdrop-blur" role="toolbar" aria-label="Herramientas de la tarea">
                                {equipos}
                                <Button icon={Undo2} disabled={pasos.atras === 0} onClick={deshaz} title="Deshacer el último cambio (Ctrl+Z)" aria-label="Deshacer" />
                                {proponer}
                                <button type="button" aria-expanded={mas} onClick={() => setMas(!mas)} className="ml-auto h-10 shrink-0 rounded-xl border border-white/12 px-3 text-[12px] font-semibold text-white/80">
                                  {mas ? "Menos" : "Más"}
                                </button>
                              </div>
                              {mas && (
                                <div className="mt-2 space-y-2 rounded-2xl border border-white/10 bg-[#121820]/95 p-3 shadow-xl backdrop-blur">
                                  {criterioSel}
                                  {resto}
                                </div>
                              )}
                            </>
                          );
                        return (
                          <div className="flex flex-col gap-2.5" role="toolbar" aria-label="Herramientas de la tarea" aria-orientation="vertical">
                            <div className="min-w-0 border-b border-white/10 pb-2.5">
                              <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#C8A96B]">Tarea {activa + 1}</p>
                              <p className="truncate text-[15px] font-bold leading-tight text-white" title={tarea.nombre}>
                                {tarea.nombre || `Tarea ${activa + 1}`}
                              </p>
                              {/* 16/12/2026 (jueces): sin «20 en la tarea», que ya dicen la barra del reparto y el contador de cada equipo. */}
                              {reparto.sinSitio.length ? (
                                <p className="mt-1 flex flex-wrap gap-1 text-[11px] tabular-nums">
                                  <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 font-semibold text-amber-300">{reparto.sinSitio.length} sin colocar</span>
                                </p>
                              ) : null}
                            </div>
                            {equipos}
                            {/* 16/12/2026 (jueces): el criterio, en un solo sitio («En un toque»); aquí se dice cuál propone. */}
                            <p className="text-[11px] leading-snug text-white/55">
                              Criterio: <b className="font-semibold text-[var(--rmcf-gold-ink)]">{rotuloCriterio(criterio)}</b>
                            </p>
                            <div className="space-y-1.5 border-t border-white/10 pt-2.5">
                              {proponer}
                              <div className="grid [&>button]:w-full [&>button]:justify-center">
                                <Button icon={Undo2} disabled={pasos.atras === 0} onClick={deshaz} title="Deshacer el último cambio (Ctrl+Z)">
                                  Deshacer
                                </Button>
                              </div>
                            </div>
                            <div className="space-y-1.5 border-t border-white/10 pt-2.5">
                              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-white/45">Vista</p>
                              {resto}
                            </div>
                            <p className="flex flex-wrap items-center gap-1 text-[10.5px] leading-snug text-white/45">
                              Atajos <kbd className="rounded border border-white/15 bg-white/[0.05] px-1 font-mono text-[10px]">P</kbd> propone · <kbd className="rounded border border-white/15 bg-white/[0.05] px-1 font-mono text-[10px]">Ctrl+Z</kbd> deshace
                            </p>
                          </div>
                        );
                      }}
                    </PanelSesion>

                    {/* --- equipos --- */}
                    {/* 16/11/2026 (jueces): el criterio del reparto, en la cabecera de los equipos y no sólo en el validador plegado. */}
                    {enTarea > 0 && (
                      <p className="mb-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-white/65">
                        <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/45">{explicacion?.tarea === tarea.id ? "Reparto propuesto" : "Criterio elegido"}</span>
                        <span className="font-semibold text-[#C8A96B]">{explicacion?.tarea === tarea.id ? explicacion.criterio : rotuloCriterio(criterio)}</span>
                        <span>·</span>
                        <span>{tarea.equipos.map((e) => `${e.nombre || "Equipo"} ${(reparto?.porEquipo[e.id] ?? []).length}`).join(" · ")}</span>
                      </p>
                    )}
                    {/* 11/12/2026 (jueces de fútbol): la leyenda de las barras de cada equipo («DEF 4/4 · MED 4/4,5»). */}
                    {enTarea > 0 && tarea.equipos.length > 1 ? (
                      <p className="mb-2 text-[11px] text-white/50">
                        En cada equipo, <span className="font-semibold text-white/65">DEF · MED · EXT · DEL n/m</span>: jugadores de esa línea / los que le tocarían en un reparto equilibrado.
                      </p>
                    ) : null}
                    <div
                      className="grid min-w-0 gap-3"
                      style={{
                        gridTemplateColumns: tarea.conEstructura
                          ? `repeat(auto-fit, minmax(min(100%, ${campoGrande ? 480 : 300}px), 1fr))`
                          : `repeat(auto-fit, minmax(${tarea.equipos.length + (tarea.comodines > 0 ? 1 : 0) > 4 ? 170 : 210}px, 1fr))`,
                      }}
                    >
                      {tarea.equipos.map((equipo, i) => (
                        <Caja
                          key={equipo.id}
                          destino={`eq:${equipo.id}`}
                          encima={sobre === `eq:${equipo.id}` || Boolean(sobre?.startsWith(`hueco:${equipo.id}:`))}
                          titulo={equipo.nombre}
                          color={equipo.color}
                          resumen={<ResumenPuestos jugadores={reparto.porEquipo[equipo.id] ?? []} puestoDe={puestoDe} color={equipo.color} ideal={tarea.equipos.length > 1 ? idealPorLinea : undefined} />}
                          cuenta={reparto.porEquipo[equipo.id]?.length ?? 0}
                          /* Dos o más por debajo del equipo más largo: la caja avisa en ámbar (02/11/2026). */
                          alerta={Math.max(...tarea.equipos.map((x) => reparto.porEquipo[x.id]?.length ?? 0)) - (reparto.porEquipo[equipo.id]?.length ?? 0) >= 2}
                          activa={Boolean(elegido)}
                          atajo={String(i + 1)}
                          onSoltar={() => suelta(equipo.id)}
                          vacio="Suelta aquí"
                          cabecera={
                            <>
                              <Muestra
                                color={equipo.color}
                                titulo="Color del equipo"
                                onCambia={(c) =>
                                  cambiaTarea((t) => ({
                                    ...t,
                                    equipos: t.equipos.map((e) =>
                                      e.id === equipo.id
                                        ? {
                                            ...e,
                                            color: c,
                                            /* Si el nombre era el del color, cambia con él. */
                                            nombre:
                                              e.nombre.toUpperCase() === nombreDeColor(e.color).toUpperCase()
                                                ? nombreDeColor(c).toUpperCase()
                                                : e.nombre,
                                          }
                                        : e,
                                    ),
                                  }))
                                }
                              />
                              <input
                                value={equipo.nombre}
                                onClick={(e) => e.stopPropagation()}
                                onChange={(e) =>
                                  cambiaTarea((t) => ({
                                    ...t,
                                    equipos: t.equipos.map((x) => (x.id === equipo.id ? { ...x, nombre: e.target.value.toUpperCase() } : x)),
                                  }), `equipo:${equipo.id}`)
                                }
                                className="w-full min-w-0 bg-transparent text-[12px] font-bold uppercase tracking-[0.12em] outline-none placeholder:opacity-50"
                                style={{ color: "inherit" }}
                                aria-label="Nombre del equipo"
                              />
                            </>
                          }
                        >
                          {tarea.conEstructura && (
                            <EstructuraEquipo
                              equipo={equipo}
                              descompensado={lineasDescompensadas}
                              jugadores={reparto.porEquipo[equipo.id] ?? []}
                              puestoDe={puestoDe}
                              elegido={huecoTocado?.equipo === equipo.id ? huecoTocado.hueco : null}
                              sobre={sobre}
                              grande={campoGrande}
                              mias={misEstructuras}
                              usadas={masUsadas(usoEstructuras, (reparto.porEquipo[equipo.id] ?? []).filter((j) => puestoDe(j) !== "POR").length)}
                              onGuardaMia={guardaMia}
                              onBorraMia={borraMia}
                              otrosEquipos={tarea.equipos.filter((x) => x.id !== equipo.id).map((x) => ({ id: x.id, nombre: x.nombre, color: x.color }))}
                              onCompartirEnOtros={(h, soloEn) => h.jugador && compartirEnOtros(equipo.id, h.jugador.id, soloEn)}
                              onCierraAbierto={cierraAbierto}
                              onRecoloca={() =>
                                cambiaTarea((t) => ({
                                  ...t,
                                  equipos: t.equipos.map((x) => (x.id === equipo.id ? { ...x, orden: undefined, posiciones: undefined } : x)),
                                }))
                              }
                              onArrastra={(j, e) => empiezaArrastre(j, equipo.color, e)}
                              onEstructura={(estructura) =>
                                cambiaTarea((t) => ({
                                  ...t,
                                  /*
                                  | Otro dibujo (14/10/2026): si cambian las líneas, cada uno va al hueco
                                  | nuevo más parecido al que tenía (el lateral sigue en su banda, el de
                                  | atrás sigue atrás) en vez de borrar lo colocado. Es colocación de la
                                  | herramienta (`autoOrden`): no se aprende de ella.
                                  */
                                  equipos: t.equipos.map((x) => {
                                    if (x.id !== equipo.id) return x;
                                    if (lineasDe(x.estructura).join("-") === lineasDe(estructura).join("-")) return { ...x, estructura };

                                    const antes = colocaEnEstructura(reparto.porEquipo[equipo.id] ?? [], x.estructura, puestoDe, x.orden, x.posiciones, x.pares).huecos;
                                    const viejos = antes.flatMap((h) => (h.jugador ? [{ id: h.jugador.id, punto: { x: h.x, y: h.y }, preferido: puestoDe.preferido?.(h.jugador) }] : []));

                                    if (!viejos.length) return { ...x, estructura, orden: undefined, posiciones: undefined, autoOrden: undefined };

                                    const lineasCampo = lineasDe(estructura).slice(conPortero(estructura) ? 1 : 0);
                                    const orden = reubicaEnDibujo(viejos, puntosDeLineas(lineasCampo));
                                    const fuera = viejos.filter((v) => !orden.includes(v.id)).map((v) => v.id);
                                    const guardado = paraGuardar(estructura, { orden: [...orden, ...fuera] });

                                    return { ...x, estructura, orden: guardado.orden, posiciones: undefined, autoOrden: true };
                                  }),
                                }))
                              }
                              onToca={(hueco, huecos) => {
                                if (acabaDeArrastrar.current) return;
                                if (!huecoTocado || huecoTocado.equipo !== equipo.id) {
                                  if (huecos[hueco]?.jugador) setHuecoTocado({ equipo: equipo.id, hueco, jugador: huecos[hueco]?.jugador?.id });
                                  return;
                                }
                                if (huecoTocado.hueco !== hueco) {
                                  const { orden, posiciones } = paraGuardar(equipo.estructura, intercambia(huecos, huecoTocado.hueco, hueco));
                                  cambiaTarea((t) => ({ ...t, equipos: t.equipos.map((x) => (x.id === equipo.id ? { ...x, orden, posiciones, autoOrden: undefined } : x)) }));
                                }
                                setHuecoTocado(null);
                              }}
                            />
                          )}
                          {(tarea.conEstructura
                            ? (({ sobran, porteros, huecos }) => [...porteros, ...sobran, ...huecos.flatMap((h) => h.companeros ?? [])])(
                                colocaEnEstructura(reparto.porEquipo[equipo.id] ?? [], equipo.estructura, puestoDe, equipo.orden, equipo.posiciones, equipo.pares),
                              )
                            : conParejasJuntas(reparto.porEquipo[equipo.id] ?? [], equipo.pares)
                          ).map(chip)}
                        </Caja>
                      ))}

                      {tarea.comodines > 0 && (
                        <Caja
                          destino={COMODIN}
                          encima={sobre === COMODIN}
                          titulo={tarea.comodines === 1 ? "Comodín" : "Comodines"}
                          color={tarea.colorComodin}
                          cuenta={reparto.comodines.length}
                          objetivo={tarea.comodines}
                          activa={Boolean(elegido)}
                          atajo="C"
                          onSoltar={() => suelta(COMODIN)}
                          vacio="Suelta aquí los comodines"
                          /* 11/11/2026: si no cuadran, se dice en la misma caja y con el arreglo a mano. */
                          resumen={
                            reparto.comodines.length !== tarea.comodines && reparto.comodines.length > 0 ? (
                              <div className="flex flex-wrap items-center gap-2 border-b border-white/10 px-3 py-1.5 text-[11px] text-amber-100">
                                <span>
                                  La tarea lleva {tarea.comodines} · hay {reparto.comodines.length}
                                </span>
                                {avisos.some((a) => a.ajustaComodines) && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      cambiaTarea((t) => ajustaComodines(t, sesion.jugadores, opcionesReparto));
                                      toast.success("Comodines ajustados", { action: { label: "Deshacer", onClick: deshaz } });
                                    }}
                                    className="rounded-md border border-current px-1.5 py-0.5 font-semibold"
                                  >
                                    {avisos.find((a) => a.ajustaComodines)?.ajustaComodines}
                                  </button>
                                )}
                              </div>
                            ) : undefined
                          }
                        >
                          {ordenPorPuesto(reparto.comodines, puestoDe).map(chip)}
                        </Caja>
                      )}
                    </div>

                    {/* 11/11/2026: con la tarea vacía la barra sólo repetía «Sin colocar» (la tercera vez en la pantalla); sale con el primer reparto. */}
                    {enTarea > 0 && (
                      <>
                        <BarraReparto
                          total={enTarea + reparto.sinSitio.length}
                          tramos={[
                            ...tarea.equipos.map((e) => ({ clave: e.id, nombre: e.nombre, color: e.color, n: reparto.porEquipo[e.id]?.length ?? 0 })),
                            { clave: "comodin", nombre: reparto.comodines.length === 1 ? "Comodín" : "Comodines", color: tarea.colorComodin, n: reparto.comodines.length },
                            { clave: "sin", nombre: "Sin colocar", color: "#F59E0B", n: reparto.sinSitio.length, rayado: true },
                          ]}
                        />
                        <p className="-mt-2 text-[11px] text-white/40">
                          {enTarea} en la tarea
                          {reparto.fuera.length ? ` · ${reparto.fuera.length} no la hacen` : ""}
                        </p>
                      </>
                    )}

                    {/* --- fuera --- (vacía no se pinta, salvo con alguien en la mano o arrastrándose: va al final y no mueve los campos) */}
                    {(reparto.fuera.length > 0 || Boolean(elegido) || Boolean(arrastre)) && (
                    <Caja
                      destino={FUERA}
                      encima={sobre === FUERA}
                      titulo="No hacen esta tarea"
                      cuenta={reparto.fuera.length}
                      activa={Boolean(elegido)}
                      tenue
                      compacta={reparto.fuera.length === 0}
                      atajo="F"
                      onSoltar={() => suelta(FUERA)}
                      vacio="Los lesionados empiezan aquí; si alguno hace la tarea, muévelo a un equipo."
                    >
                      {ordenPorPuesto(reparto.fuera, puestoDe).map(chip)}
                      {/* 17/11/2026 (jueces): el porqué de cada uno; sin baja, es que no se le ha colocado. */}
                      {(() => {
                        const sinBaja = reparto.fuera.filter((j) => !j.baja);

                        return sinBaja.length ? (
                          <p className="mt-1 w-full text-[12px] text-white/60">
                            {sinBaja.map((j) => j.nombre).join(", ")}: {sinBaja.length === 1 ? "está disponible y no se le ha colocado" : "están disponibles y no se les ha colocado"} en esta tarea. Arrástralo a un equipo si la hace.
                          </p>
                        ) : null;
                      })()}
                    </Caja>
                    )}
                  </div>
                  )}

                  {/* ================= DERECHA ================= */}
                  <div className="min-w-0 space-y-4">
                    {vista === "equipos" && (
                    /*
                    | El validador, plegado (30/10/2026): lo que hay que corregir ya está
                    | en la franja de estado; aquí quedan las comprobaciones en verde, el
                    | criterio del reparto y las otras tareas por revisar. Abierto, con
                    | su propio «Lista» al lado de cinco avisos naranjas, se contradecía.
                    */
                    <details className="group rounded-2xl border border-white/10 bg-white/[0.03]">
                      <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-[13px] font-semibold text-white/80 [&::-webkit-details-marker]:hidden">
                        {estadoTareas.some((s) => !tareaLista(s)) ? <AlertTriangle size={14} className="shrink-0 text-amber-300" /> : <Check size={14} className="shrink-0 text-emerald-300" />}
                        <span className="min-w-0 flex-1">
                          {/* 20/11/2026 (jueces): lo que falta se dice una vez, arriba («Falta …»); aquí sólo el validador y el criterio. */}
                          Validador y criterio del reparto
                        </span>
                        <ChevronRight size={14} className="shrink-0 text-white/40 transition group-open:rotate-90" />
                      </summary>
                      <div className="border-t border-white/[0.06] p-4">
                      <ul className="space-y-1.5 text-[12px] leading-snug">
                        {avisos.filter((a) => a.nivel !== "error" && a.nivel !== "aviso").map((a) => (
                          <li
                            key={a.texto}
                            className={`flex items-start gap-2 ${
                              a.nivel === "error" ? "text-red-200" : a.nivel === "aviso" ? "text-amber-100" : a.nivel === "info" ? "text-sky-100" : "text-white/60"
                            }`}
                          >
                            {ICONO_AVISO[a.nivel]}
                            <span>{a.texto}</span>
                          </li>
                        ))}
                      </ul>
                      {/*
                      | El criterio, siempre a la vista (21/10/2026): «parejos» sólo lo decía
                      | el aviso al proponer, y desaparecía. Y de dónde sale el puesto de los
                      | de esta tarea, que es lo que el reparto sabe de ellos.
                      */}
                      <p className="mt-3 rounded-lg border border-white/8 bg-white/[0.03] px-2.5 py-2 text-[11px] leading-snug text-white/55">
                        <span className="font-semibold text-white/75">Criterio del reparto:</span> misma demarcación, sí · nivel, no se mide.
                        {enLaTarea.length > 0 && (
                          <span className="mt-1 block text-white/45">
                            {[
                              origenPuestos.suya ? `${origenPuestos.suya} por su demarcación` : "",
                              origenPuestos.vuestra ? `${origenPuestos.vuestra} por dónde los colocáis` : "",
                              origenPuestos.sin ? `${origenPuestos.sin} sin demarcación, donde haya sitio` : "",
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        )}
                      </p>
                      {/*
                      | Las otras tareas por revisar, una por línea y sin la lista de
                      | nombres (30/10/2026): «ANALÍTICA (faltan 18 por colocar: …18
                      | nombres…)» pasa a «ANALÍTICA: sin equipos · Hacer equipos».
                      */}
                      </div>
                    </details>

                    )}

                    {vista === "diapositivas" && (
                    <Panel
                      title="Diapositiva"
                      subtitle={`${activa + 1} de ${sesion.tareas.length} · ${enTarea} en la tarea`}
                      icon={Expand}
                      bodyClassName="p-3"
                      action={
                        <div className="flex flex-wrap gap-1.5">
                          <Button icon={Expand} onClick={() => setPresentando(true)}>
                            Presentar
                          </Button>
                          <Button icon={MessageSquareText} onClick={() => void copiaTexto(false)} title="Los equipos de esta tarea en texto, para el grupo">
                            Copiar texto
                          </Button>
                          <Button icon={Download} onClick={() => exporta([{ i: activa, fase }])} title="Esta tarea en imagen (.jpg), en el momento que estás viendo">
                            Descargar esta
                          </Button>
                          <Button
                            tone="primary"
                            icon={pasoTodas ? Loader2 : Download}
                            disabled={Boolean(pasoTodas)}
                            onClick={() => exporta(laminasDe(sesion.tareas.map((_, i) => i)))}
                            title="Todas las tareas, una imagen cada una (dos si hay cambio a mitad), descargadas una a una"
                          >
                            {pasoTodas ?? `Descargar las ${laminasDe(sesion.tareas.map((_, i) => i)).length}`}
                          </Button>
                          <Button
                            icon={FileDown}
                            onClick={() => exporta(laminasDe(sesion.tareas.map((_, i) => i)), "pdf")}
                            title="Todas las tareas en un solo PDF, una página por diapositiva"
                          >
                            PDF de la sesión
                          </Button>
                          <Button
                            icon={Send}
                            onClick={mandaAlGrupo}
                            title="Abre WhatsApp con los equipos de todas las tareas en texto y descarga la sesión en una imagen vertical para adjuntarla (no se manda nada solo)"
                          >
                            Mandar al grupo
                          </Button>
                        </div>
                      }
                    >
                      {/* En el móvil la diapositiva entera queda diminuta (21/10/2026): tocarla la abre en grande. */}
                      <div
                        ref={refPrevia}
                        className="w-full min-w-0 cursor-zoom-in overflow-hidden rounded-xl sm:cursor-default"
                        onClick={() => {
                          if (window.innerWidth < 640) setPresentando(true);
                        }}
                        title="En el móvil, toca para verla en grande"
                      >
                        {anchoPrevia > 0 && (
                          <LaminaEscalada ancho={anchoPrevia} puestoDe={puestoDe} sesion={sesion} tarea={tareaBase ?? tarea} fase={fase} cabecera={conCabecera} limpia={limpia} indice={activa} total={sesion.tareas.length} detalle={detalleDe(activa)} contexto={contexto} />
                        )}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                        <span className="text-[12px] uppercase tracking-[0.14em] text-white/55">La imagen</span>
                        <Segmented
                          ariaLabel="Qué lleva la imagen que se descarga"
                          value={formaLamina}
                          options={[
                            { key: "cabecera", label: "Con cabecera" },
                            { key: "equipos", label: "Sólo equipos" },
                            { key: "limpia", label: "Limpia" },
                          ]}
                          onChange={setFormaLamina}
                        />
                        <span className="min-w-0 text-[11px] text-white/40">
                          {formaLamina === "cabecera"
                            ? "Título de la tarea, sesión y pie."
                            : formaLamina === "equipos"
                              ? "Los equipos, con quién no hace la tarea al pie."
                              : "Sólo el título de la tarea y los campos, con los nombres más grandes."}
                        </span>
                      </div>
                      <div className="mt-2 flex items-center justify-between text-[11px] text-white/40">
                        <button type="button" disabled={activa === 0} onClick={() => { irATarea(activa - 1); setElegido(null); }} className="inline-flex items-center gap-1 hover:text-white disabled:opacity-30">
                          <ChevronLeft size={13} /> Anterior
                        </button>
                        <span className="sm:hidden">Toca la diapositiva para verla en grande</span>
                        <span className="hidden sm:inline">Lista para proyectar o mandar</span>
                        <button type="button" disabled={activa >= sesion.tareas.length - 1} onClick={() => { irATarea(activa + 1); setElegido(null); }} className="inline-flex items-center gap-1 hover:text-white disabled:opacity-30">
                          Siguiente <ChevronRight size={13} />
                        </button>
                      </div>
                    </Panel>

                    )}

                    {/* --- plantilla del día: puestos y rotación --- */}
                    {vista === "plantilla" && (
                    <Panel
                      title="Plantilla del día"
                      subtitle="Demarcación de cada uno (para colocarlos en el dibujo y repartir parejo), cuántas veces ha sido comodín o ha descansado, y añadir, reemplazar o quitar jugadores"
                      icon={Repeat2}
                      bodyClassName="p-0"
                    >
                      <form
                        className="flex flex-wrap items-center gap-2 border-b border-white/[0.06] px-3 py-2.5 md:px-4"
                        onSubmit={(e) => {
                          e.preventDefault();
                          anade();
                        }}
                      >
                        <input
                          value={nuevoNombre}
                          onChange={(e) => setNuevoNombre(e.target.value)}
                          list="plantilla-club"
                          placeholder="Añadir jugador (nombre, y la etiqueta entre paréntesis si la lleva)"
                          aria-label="Nombre del jugador que se añade"
                          className="min-w-0 flex-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[12px] uppercase text-white outline-none placeholder:normal-case placeholder:text-white/30 focus:border-[#C8A96B]/50"
                        />
                        <Button tone="primary" icon={Plus} disabled={!nuevoNombre.trim()} onClick={anade}>
                          Añadir
                        </Button>
                        <datalist id="plantilla-club">
                          {sugerenciasPlantilla.map((n) => (
                            <option key={n} value={n} />
                          ))}
                        </datalist>
                      </form>
                      <div className="max-h-[420px] overflow-y-auto">
                        <table className="w-full text-[12px]">
                          <thead className="sticky top-0 bg-[#11161C] text-[11px] uppercase tracking-[0.14em] text-white/35">
                            <tr>
                              <th className="px-4 py-2 text-left font-medium">Jugador</th>
                              <th className="hidden px-2 py-2 text-left font-medium sm:table-cell">Puesto</th>
                              <th className="px-2 py-2 text-center font-medium" title="Tareas de esta sesión como comodín (vacío: ninguna)">Com.</th>
                              <th className="px-2 py-2 text-center font-medium" title="Tareas de esta sesión sin participar (vacío: ninguna)">Fuera</th>
                              <th className="px-2 py-2 text-right font-medium">
                                <span className="sr-only">Reemplazar o quitar</span>
                              </th>
                            </tr>
                          </thead>
                          <tbody>
                            {ordenPorPuesto(
                              rotacion.map((r) => r.jugador),
                              puestoDe,
                            ).map((j) => {
                              const r = rotacion.find((x) => x.jugador.id === j.id)!;

                              const auto = puestosAuto[j.id];

                              /* En el móvil va debajo del nombre (21/10/2026): en su columna, la tabla no cabía y los botones de reemplazar y quitar quedaban fuera. */
                              const selector = (
                                      <select
                                        value={j.demarcacion ?? (j.puesto ? `p:${j.puesto}` : "")}
                                        onChange={(e) => ponDemarcacion(j.id, e.target.value)}
                                        aria-label={`Demarcación de ${j.nombre}`}
                                        className={`rounded-lg border bg-transparent px-1.5 py-1 text-[11px] outline-none focus:border-[#C8A96B]/50 ${
                                          j.puesto || j.demarcacion ? "border-[#C8A96B]/40 text-white" : "border-white/10 text-white/50"
                                        }`}
                                      >
                                        <option value="" className="bg-[#11161C]">
                                          {(() => {
                                            /* Lo que vale sin tocar nada, y de dónde sale (02/11/2026). */
                                            const r = origenDeDemarcacion({ ...j, demarcacion: undefined });
                                            const nombre = demarcacion(r.demarcacion)?.nombre;

                                            if (nombre && r.origen === "fijo") return `${nombre} (fijado en su ficha)`;
                                            if (nombre && r.origen === "aprendido") return `${nombre} (por dónde lo colocáis)`;
                                            if (nombre) return `${nombre} (plantilla)`;
                                            if (auto) return `${PUESTOS.find((p) => p.clave === auto)?.nombre} (plantilla)`;

                                            return "Elige su demarcación";
                                          })()}
                                        </option>
                                        {DEMARCACIONES.map((d) => (
                                          <option key={d.clave} value={d.clave} className="bg-[#11161C]">
                                            {d.nombre}
                                          </option>
                                        ))}
                                        {j.puesto && !j.demarcacion ? (
                                          <option value={`p:${j.puesto}`} className="bg-[#11161C]">
                                            {PUESTOS.find((p) => p.clave === j.puesto)?.nombre} (sin banda)
                                          </option>
                                        ) : null}
                                      </select>
                              );

                              return (
                                <tr key={j.id} className="border-t border-white/[0.05]">
                                  <td className="min-w-[128px] px-3 py-1.5 md:px-4">
                                    {reemplazando?.id === j.id ? (
                                      <form
                                        className="flex items-center gap-1"
                                        onSubmit={(e) => {
                                          e.preventDefault();
                                          reemplaza();
                                        }}
                                      >
                                        <input
                                          autoFocus
                                          value={reemplazando.texto}
                                          onChange={(e) => setReemplazando({ id: j.id, texto: e.target.value })}
                                          onKeyDown={(e) => {
                                            if (e.key === "Escape") setReemplazando(null);
                                          }}
                                          list="plantilla-club"
                                          placeholder={`En lugar de ${j.nombre}`}
                                          aria-label={`Quién entra en lugar de ${j.nombre}`}
                                          className="min-w-0 flex-1 rounded-md border border-[#C8A96B]/50 bg-white/[0.04] px-2 py-1 text-[12px] uppercase text-white outline-none placeholder:normal-case placeholder:text-white/30"
                                        />
                                        <button type="submit" className="rounded-md p-1 text-emerald-300 hover:bg-emerald-400/15" aria-label="Confirmar el reemplazo" title="Reemplazar">
                                          <Check size={14} />
                                        </button>
                                        <button type="button" onClick={() => setReemplazando(null)} className="rounded-md p-1 text-white/45 hover:bg-white/10" aria-label="Cancelar" title="Cancelar">
                                          <X size={14} />
                                        </button>
                                      </form>
                                    ) : (
                                      <span className="block font-semibold uppercase leading-tight text-white/80">
                                        {j.nombre}
                                        {j.etiqueta && <span className="ml-1.5 text-[11px] text-[#C8A96B]" title={`Viene del ${significadoEtiqueta(j.etiqueta)}`}>{j.etiqueta}</span>}
                                        {(() => {
                                          /* El puesto aprendido o fijado de los que suben, también aquí (02/11/2026): se corrige igual. */
                                          const ap = puestoAprendidoDe(j);

                                          return ap ? (
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                const r = e.currentTarget.getBoundingClientRect();
                                                setCorrigiendo({ id: j.id, x: r.left, y: r.bottom });
                                              }}
                                              title={`${ap.texto}. Toca para corregirlo`}
                                              aria-label={`${ap.texto}. Corregir el puesto de ${j.nombre}`}
                                              className={`js-aprendido ml-1.5 rounded px-1 align-middle text-[11px] font-bold normal-case transition hover:bg-[#C8A96B]/25 ${
                                                ap.fijo ? "border border-[#C8A96B]/70 bg-[#C8A96B]/15 text-[#E9D5A8]" : "border border-dashed border-[#C8A96B]/60 text-[#C8A96B]"
                                              }`}
                                            >
                                              {ap.corto || "¿puesto?"}
                                            </button>
                                          ) : null;
                                        })()}
                                        {j.baja && <span className="ml-1.5 text-[11px] text-red-300">{j.baja.toLowerCase()}</span>}
                                      </span>
                                    )}
                                    {reemplazando?.id !== j.id && <div className="mt-1 sm:hidden">{selector}</div>}
                                  </td>
                                  <td className="hidden px-2 py-1 sm:table-cell">
                                    {selector}
                                  </td>
                                  <td className={`px-2 py-1 text-center tabular-nums ${r.comodin >= 2 ? "font-bold text-amber-300" : r.comodin ? "text-white/70" : "text-white/30"}`}>
                                    {r.comodin || ""}
                                  </td>
                                  <td className={`px-2 py-1 text-center tabular-nums ${r.fuera >= 2 && !j.baja ? "font-bold text-amber-300" : r.fuera ? "text-white/70" : "text-white/30"}`}>
                                    {r.fuera || ""}
                                  </td>
                                  <td className="whitespace-nowrap px-2 py-1 text-right">
                                    <button
                                      type="button"
                                      onClick={() => setReemplazando({ id: j.id, texto: "" })}
                                      className="rounded-md p-1.5 text-white/40 transition hover:bg-white/10 hover:text-white"
                                      title="Reemplazar: otro jugador ocupa su sitio en todas las tareas"
                                      aria-label={`Reemplazar a ${j.nombre}`}
                                    >
                                      <Repeat2 size={14} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => quita(j)}
                                      className="rounded-md p-1.5 text-white/40 transition hover:bg-red-400/15 hover:text-red-300"
                                      title="Quitar de la sesión (sale de todas las tareas)"
                                      aria-label={`Quitar a ${j.nombre} de la sesión`}
                                    >
                                      <Trash2 size={14} />
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </Panel>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </section>
      </div>

      {/* ---------------- DIÁLOGO: LISTA ---------------- */}

      {dialogo && (
        <Dialog
          title={dialogo === "nueva" ? "Nueva sesión" : "Cambiar la lista"}
          subtitle={
            dialogo === "nueva"
              ? "Pega la lista del delegado tal cual"
              : "Los que siguen conservan su sitio en cada tarea; los nuevos quedan sin colocar"
          }
          onClose={() => setDialogo(null)}
          sinGuardar={listaSinUsar}
          footer={
            <div className="flex flex-wrap justify-end gap-2">
              <Button icon={ClipboardPaste} onClick={() => void pegaPortapapeles()} title="Pega lo que hayas copiado del grupo">
                Pegar
              </Button>
              <span className="flex-1" />
              {/* Como la X y Escape: si hay lista pegada sin usar, pregunta antes de tirarla. */}
              <Button onClick={() => void sePuedeDescartar(listaSinUsar).then((si) => si && setDialogo(null))}>Cancelar</Button>
              <Button tone="primary" icon={Wand2} disabled={!texto.trim()} onClick={dialogo === "nueva" ? () => creaSesion() : cambiaLista}>
                {dialogo === "nueva" ? "Crear la sesión" : "Actualizar"}
              </Button>
            </div>
          }
        >
          <textarea
            autoFocus
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            rows={16}
            placeholder={EJEMPLO}
            aria-label="Lista del día"
            className="w-full resize-y rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 font-mono text-[13px] text-white outline-none placeholder:text-white/20 focus:border-[#C8A96B]/50"
          />
          <LecturaLista texto={texto} sesion={dialogo === "lista" ? sesion : null} esPorteroNombre={esPorteroNombre} />
        </Dialog>
      )}

      {/* ---------------- ATAJOS DE TECLADO (02/11/2026) ---------------- */}

      {chuleta && (
        <Dialog title="Atajos de teclado" subtitle="Para hacer los equipos sin soltar el teclado" onClose={() => setChuleta(false)}>
          <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
            {[
              { teclas: ["P"], que: "Proponer equipos (otra vez: otra propuesta)" },
              { teclas: ["←", "→"], que: "Tarea anterior o siguiente" },
              { teclas: ["N"], que: "Tarea nueva con los mismos petos" },
              { teclas: ["Ctrl", "Z"], que: "Deshacer" },
              { teclas: ["Ctrl", "Y"], que: "Rehacer" },
              { teclas: ["Clic"], que: "Elegir a un jugador" },
              { teclas: ["1", "…", "6"], que: "Con uno elegido: a ese equipo" },
              { teclas: ["C"], que: "Con uno elegido: comodín" },
              { teclas: ["F"], que: "Con uno elegido: no hace la tarea" },
              { teclas: ["0"], que: "Con uno elegido: sin colocar" },
              { teclas: ["Esc"], que: "Soltar lo elegido o cerrar" },
              { teclas: ["?"], que: "Abrir o cerrar esta chuleta" },
            ].map((a) => (
              <div key={a.que} className="flex items-center gap-3 border-b border-white/[0.06] py-1.5">
                <span className="flex shrink-0 gap-1">
                  {a.teclas.map((t) => (
                    <kbd key={t} className="min-w-7 rounded-md border border-white/20 bg-white/[0.06] px-1.5 py-0.5 text-center text-[11px] font-bold text-[#E9D5A8]">
                      {t}
                    </kbd>
                  ))}
                </span>
                <span className="text-[12px] text-white/75">{a.que}</span>
              </div>
            ))}
          </div>
        </Dialog>
      )}

      {/* Corregir el puesto aprendido de uno que sube (02/11/2026): vale para todas las sesiones. */}
      {corrigiendo && jCorrige && (
            <>
              <button type="button" aria-label="Cerrar sin cambiar" className="fixed inset-0 z-[45] cursor-default" onClick={() => setCorrigiendo(null)} />
              <div
                role="dialog"
                aria-label={`Puesto de ${jCorrige.nombre}`}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setCorrigiendo(null);
                }}
                className="js-corrige fixed z-50 w-[224px] rounded-xl border border-white/15 bg-[#11161C] p-2 shadow-2xl"
                style={{ left: `min(${Math.max(8, corrigiendo.x)}px, calc(100vw - 232px))`, top: `min(${corrigiendo.y + 4}px, calc(100vh - 360px))` }}
              >
                <p className="px-1.5 pb-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-[#C8A96B]">¿Dónde juega {jCorrige.nombre}?</p>
                <div className="grid grid-cols-2 gap-1">
                  {DEMARCACIONES.map((d, i) => (
                    <button
                      key={d.clave}
                      type="button"
                      autoFocus={i === 0}
                      onClick={() => fijaPuesto(jCorrige, d.clave)}
                      className={`min-h-[32px] rounded-lg border px-1.5 py-1 text-left text-[11px] font-semibold transition ${
                        rCorrige.demarcacion === d.clave ? "border-[#C8A96B] bg-[#C8A96B]/15 text-white" : "border-white/10 text-white/75 hover:border-[#C8A96B]/60 hover:text-white"
                      }`}
                    >
                      <span className="mr-1 text-[11px] font-bold text-[#C8A96B]">{d.corto}</span>
                      {d.nombre.replace(/\s*\(\d+\)$/, "")}
                    </button>
                  ))}
                </div>
                {rCorrige.origen === "fijo" && (
                  <button
                    type="button"
                    onClick={() => fijaPuesto(jCorrige, null)}
                    className="mt-1.5 min-h-[32px] w-full rounded-lg px-1.5 text-left text-[11px] font-semibold text-white/60 transition hover:bg-white/[0.06] hover:text-white"
                  >
                    Volver a lo aprendido
                  </button>
                )}
              </div>
            </>
      )}

      {/*
      | Micro-animaciones (02/11/2026): la ficha entra con un pequeño salto al
      | cambiar de equipo, la caja donde se va a soltar late en oro y las cifras
      | del día suben. Nada de esto con «reducir movimiento».
      */}
      <style>{`
        .js-num { font-family: var(--fuente-sesion), "Barlow Condensed", sans-serif; font-weight: 700; letter-spacing: 0.01em; }
        @media (prefers-reduced-motion: no-preference) {
          .js-ficha { animation: js-entra 220ms cubic-bezier(.2,.8,.2,1) both; }
          .js-ficha:hover { transform: translateY(-1px); }
          .js-encima { animation: js-late 900ms ease-in-out infinite; }
          .js-cifra { animation: js-sube 380ms cubic-bezier(.2,.8,.2,1) both; }
          .js-barra { transition: width 500ms cubic-bezier(.2,.8,.2,1); }
          .js-formato:active { transform: scale(0.97); }
        }
        @keyframes js-entra { from { opacity: 0; transform: translateY(4px) scale(0.96); } to { opacity: 1; transform: none; } }
        @keyframes js-late { 0%, 100% { box-shadow: 0 0 0 0 rgba(200,169,107,0.0); } 50% { box-shadow: 0 0 0 4px rgba(200,169,107,0.28); } }
        @keyframes js-sube { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
      `}</style>

      {/* ---------------- PRESENTACIÓN ---------------- */}

      {presentando && sesion && (
        <Presentacion
          sesion={sesion}
          inicial={activa}
          puestoDe={puestoDe}
          detalleDe={detalleDe}
          contexto={contexto}
          onCierra={(ultima) => {
            setPresentando(false);
            irATarea(ultima);
          }}
        />
      )}

      {/* Los lienzos para exportar los pinta ya el anfitrión de descargas (la `mesa` de `exporta`). */}

      {/* ---------------- EL ARRASTRE EN CURSO ---------------- */}

      {arrastre && (
        <>
          <div
            aria-hidden
            ref={(el) => {
              /* La posición la pone el arrastre, nunca el render: si no, cada repintado la devolvía al principio. */
              fantasma.current = el;
              if (el) el.style.transform = `translate(${posFantasma.current.x + 12}px, ${posFantasma.current.y - 18}px)`;
            }}
            className="pointer-events-none fixed left-0 top-0 z-[90] flex items-center gap-2 rounded-lg border border-[#C8A96B] bg-[#11161C]/95 px-3 py-1.5 text-[12px] font-bold uppercase tracking-wide text-white shadow-2xl"
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: arrastre.color ?? "rgba(255,255,255,0.3)" }} />
            {arrastre.nombre}
          </div>

          {/* Abajo, siempre a mano: quitarlo del equipo o dejarlo fuera de la tarea. */}
          <div className="fixed inset-x-0 bottom-3 z-[80] flex justify-center gap-2 px-4">
            {[
              { destino: "sin", rotulo: "Quitar del equipo", pie: "queda sin colocar" },
              { destino: FUERA, rotulo: "No hace esta tarea", pie: "descansa o va aparte" },
            ].map((z) => (
              <div
                key={z.destino}
                data-destino={z.destino}
                className={`flex min-w-[140px] flex-col items-center rounded-2xl border-2 border-dashed px-4 py-1.5 text-center shadow-2xl backdrop-blur transition ${
                  sobre === z.destino ? "scale-105 border-red-300 bg-red-500/30 text-white" : "border-white/30 bg-[#0B0F14]/90 text-white/80"
                }`}
              >
                <span className="text-sm font-bold">{z.rotulo}</span>
                <span className="text-[11px] text-white/50">{z.pie}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </main>
  );
}

/* ------------------------------------------------------------------ */
/*  MODO PRESENTACIÓN                                                  */
/* ------------------------------------------------------------------ */

/*
| El panel de herramientas de la tarea (15/12/2026): lateral en portátil
| (desde 1280 px), barra abajo en móvil y tableta.
| 16/12/2026 (jueces): en portátil va en su propia columna de la rejilla
| (`slot`), pegado arriba al bajar, sin tapar nada; en móvil y tableta, la
| barra va en su sitio, entre los ajustes y los equipos, y se pega arriba al
| bajar: ya no flota encima de los avisos ni de la tarjeta del microciclo.
*/
function PanelSesion({ slot, children }: { slot: HTMLElement | null; children: (compacto: boolean, mas: boolean, setMas: (v: boolean) => void) => ReactNode }) {
  const [mas, setMas] = useState(false);
  const ancho = useSyncExternalStore(
    (cb) => {
      window.addEventListener("resize", cb);
      return () => window.removeEventListener("resize", cb);
    },
    () => window.innerWidth >= 1280,
    () => false,
  );
  if (ancho) {
    if (!slot) return null;
    return createPortal(
      <aside
        className="sticky w-full overflow-y-auto overscroll-contain rounded-2xl border border-white/10 bg-[#121820]/95 p-3.5 text-white shadow-xl"
        style={{ top: "calc(var(--alto-cabecera, 97px) + 12px)", maxHeight: "calc(100vh - var(--alto-cabecera, 97px) - 24px)" }}
        aria-label="Herramientas de la tarea"
      >
        {children(false, mas, setMas)}
      </aside>,
      slot,
    );
  }
  return (
    <div className="sticky z-30 text-white" style={{ top: "calc(var(--alto-cabecera, 0px) + 8px)" }}>
      {children(true, mas, setMas)}
    </div>
  );
}

function Presentacion({
  sesion,
  inicial,
  onCierra,
  puestoDe,
  detalleDe,
  contexto,
}: {
  sesion: SesionEquipos;
  inicial: number;
  onCierra: (ultima: number) => void;
  puestoDe: PuestoDe;
  detalleDe: (i: number) => string;
  contexto: ContextoSesion | null;
}) {
  /* Cada tarea es una diapositiva; con cambio a mitad, dos. */
  const pasos = useMemo(
    () => sesion.tareas.flatMap((t, k) => (t.cambio ? [{ k, fase: "inicio" as Fase }, { k, fase: "cambio" as Fase }] : [{ k, fase: "inicio" as Fase }])),
    [sesion.tareas],
  );

  const [i, setI] = useState(() => Math.max(0, pasos.findIndex((p) => p.k === inicial)));

  const [hueco, setHueco] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const mide = () => setHueco({ w: window.innerWidth, h: window.innerHeight });

    mide();

    window.addEventListener("resize", mide);

    document.documentElement.requestFullscreen?.().catch(() => {});

    return () => {
      window.removeEventListener("resize", mide);

      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    };
  }, []);

  /* En pantalla completa, Esc lo consume el navegador para salir de ella y la
     página no recibe la tecla: la capa negra se quedaba puesta. Salir de la
     pantalla completa es salir de la presentación. */
  const ultima = useRef(pasos[i]?.k ?? 0);

  /* `onCierra` llega nuevo en cada render: en una ref, para no volver a
     enganchar el oyente (y perder el «entró») cada vez. */
  const cierra = useRef(onCierra);

  useEffect(() => {
    ultima.current = pasos[i]?.k ?? 0;
    cierra.current = onCierra;
  });

  useEffect(() => {
    let entro = false;

    const cambia = () => {
      if (document.fullscreenElement) entro = true;
      else if (entro) cierra.current(ultima.current);
    };

    document.addEventListener("fullscreenchange", cambia);

    return () => document.removeEventListener("fullscreenchange", cambia);
  }, []);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") setI((n) => Math.min(pasos.length - 1, n + 1));
      else if (e.key === "ArrowLeft" || e.key === "PageUp") setI((n) => Math.max(0, n - 1));
      else if (e.key === "Escape") onCierra(pasos[i]?.k ?? 0);
      else return;

      e.preventDefault();
    };

    window.addEventListener("keydown", tecla);

    return () => window.removeEventListener("keydown", tecla);
  }, [i, onCierra, pasos]);

  const ancho = Math.min(hueco.w, (hueco.h * 16) / 9);

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center" style={{ background: "#FFFFFF" }} onClick={() => setI((n) => Math.min(pasos.length - 1, n + 1))}>
      {ancho > 0 && pasos[i] && (
        <LaminaEscalada ancho={ancho} puestoDe={puestoDe} sesion={sesion} tarea={sesion.tareas[pasos[i].k]} fase={pasos[i].fase} indice={pasos[i].k} total={sesion.tareas.length} detalle={detalleDe(pasos[i].k)} contexto={contexto} />
      )}

      <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full px-2 py-1 opacity-80 shadow-lg transition hover:opacity-100"
        style={{ background: "rgba(11,26,51,0.88)", color: "#FFFFFF" }} onClick={(e) => e.stopPropagation()}>
        <button type="button" aria-label="Anterior" onClick={() => setI((n) => Math.max(0, n - 1))} className="rounded-full p-1.5 hover:bg-white/15">
          <ArrowLeft size={16} />
        </button>
        <span className="text-xs tabular-nums">
          {i + 1} / {pasos.length}
        </span>
        <button type="button" aria-label="Siguiente" onClick={() => setI((n) => Math.min(pasos.length - 1, n + 1))} className="rounded-full p-1.5 hover:bg-white/15">
          <ArrowRight size={16} />
        </button>
        {/* La tarea, no el paso: con cambios a mitad hay más pasos que tareas y se volvía a otra. */}
        <button type="button" aria-label="Salir" onClick={() => onCierra(pasos[i]?.k ?? 0)} className="rounded-full p-1.5 hover:bg-white/15">
          <X size={16} />
        </button>
      </div>
    </div>
  );
}

/*
| LA ÚLTIMA SESIÓN, A LA VISTA (14/12/2026, jueces de marketing). Sin sesión
| del día, al lado del recuadro de pegar: cuántos estuvieron, quién estaba de
| baja (cada uno a su ficha y su seguimiento) y los equipos de cada tarea con
| su color. Sólo lectura: «Abrirla» la trae para trabajar.
*/
function UltimaSesionVista({ sesion, onAbrir }: { sesion: SesionEquipos; onAbrir: () => void }) {
  const bajas = sesion.jugadores.filter((j) => j.baja);
  const disponibles = sesion.jugadores.length - bajas.length;
  const total = sesion.jugadores.length;
  const tareas = sesion.tareas
    .map((t) => equiposDeTarea(sesion, t))
    .filter((t) => t.equipos.some((e) => e.jugadores.length));

  /*
  | 17/12/2026 (estilo común, jueces): la cifra de disponibles en grande con su
  | anillo frente a la lista del día, los equipos de cada tarea como una barra
  | partida en sus colores (proporcional a cuántos hay en cada uno) y el
  | análisis del entreno de ese día a un toque.
  */
  return (
    <Bloque
      titulo="La última guardada"
      info="Sólo lectura: «Abrirla» la trae para trabajar. Disponibles frente a todos los de la lista de ese día (los de baja incluidos). La barra de cada tarea reparte a los jugadores entre sus equipos, cada uno en su color."
      accion={
        sesion.fecha ? (
          <a
            href={`/analisis-entrenamiento?fecha=${sesion.fecha}`}
            className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-white/10 px-2 text-[12px] font-semibold text-white/80 hover:border-[#C8A96B]/50 hover:text-white max-md:min-h-10"
            title={`El análisis del entreno del ${fechaCortaTitular(sesion.fecha)}`}
            aria-label={`Análisis del entreno del ${fechaCortaTitular(sesion.fecha)}`}
          >
            <Activity size={13} aria-hidden /> Análisis
          </a>
        ) : null
      }
    >
      <section className="min-w-0" aria-label="La última sesión guardada">
        <div className="flex min-w-0 items-center gap-3">
          {total > 0 ? (
            <Anillo pct={(disponibles / total) * 100} color={ORO_CP} dentro={`${Math.round((disponibles / total) * 100)}%`} tam={64} etiqueta={`${disponibles} de ${total} disponibles`} />
          ) : null}
          <div className="min-w-0">
            <p className="truncate text-[13px] font-semibold text-white/80">{sesion.fecha ? fechaCortaTitular(sesion.fecha) : sesion.titulo}</p>
            <p className="flex items-baseline gap-1.5">
              <span className="font-mono text-3xl font-bold leading-none tabular-nums text-white">{disponibles}</span>
              <span className="font-mono text-[12px] text-white/55">{disponibles === 1 ? "disponible" : "disponibles"}</span>
            </p>
            <p className="truncate text-[11px] text-white/55">
              de {total} en la lista
              {tareas.length ? ` · ${tareas.length} ${tareas.length === 1 ? "tarea con equipos" : "tareas con equipos"}` : ""}
            </p>
          </div>
        </div>
        {bajas.length ? (
          <p className="mt-3 flex flex-wrap items-center gap-1.5 text-[12px]">
            <Pastilla color={ESTADO.mal}>{`${bajas.length} de baja`}</Pastilla>
            {bajas.map((j) => (
              <a key={j.id} href={hrefJugador("seguimiento", { nombre: j.nombre })} className="rounded-md border border-white/12 px-1.5 py-0.5 font-medium text-white/80 hover:border-[#C8A96B]/50" title={`${j.nombre} · ${j.baja} · su seguimiento`}>
                {j.nombre}
              </a>
            ))}
          </p>
        ) : null}
        {tareas.length ? (
          <ul className="mt-3 space-y-2.5">
            {tareas.slice(0, 5).map((t, i) => {
              const equipos = t.equipos.filter((e) => e.jugadores.length);
              const suma = equipos.reduce((n, e) => n + e.jugadores.length, 0) || 1;
              return (
                <li key={`${t.nombre}-${i}`} className="min-w-0 text-[12px]">
                  <p className="truncate font-semibold text-white/85">{t.nombre || `Tarea ${i + 1}`}</p>
                  <div className="mt-1 flex h-2 w-full overflow-hidden rounded-full bg-white/[0.06]" role="img" aria-label={equipos.map((e) => `${e.nombre} ${e.jugadores.length}`).join(", ")}>
                    {equipos.map((e) => (
                      <span key={e.nombre + e.color} className="h-full border-r border-[#0B0F14]/40 last:border-r-0" style={{ width: `${(e.jugadores.length / suma) * 100}%`, background: e.color }} title={`${e.nombre} ${e.jugadores.length}: ${e.jugadores.join(", ")}`} />
                    ))}
                  </div>
                  <p className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[11px] text-white/60">
                    {equipos.map((e) => (
                      <span key={e.nombre + e.color} className="inline-flex items-center gap-1" title={e.jugadores.join(", ")}>
                        <span aria-hidden className="h-2 w-2 shrink-0 rounded-full border border-white/20" style={{ background: e.color }} />
                        <span className="capitalize">{e.nombre.toLowerCase()}</span>
                        <b className="font-mono tabular-nums text-white/85">{e.jugadores.length}</b>
                      </span>
                    ))}
                  </p>
                </li>
              );
            })}
          </ul>
        ) : null}
        <button
          type="button"
          onClick={onAbrir}
          className="mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#C8A96B]/40 px-3 text-[12px] font-semibold text-[var(--rmcf-gold-ink)] hover:bg-[#C8A96B]/10"
        >
          <History size={13} aria-hidden />
          Abrirla
        </button>
      </section>
    </Bloque>
  );
}

/*
| EL COLOR DE CADA FASE (17/12/2026, estilo común): los de /micro_calendar
| (verde ofensiva, rojo defensiva, azul y naranja las transiciones, violeta
| ABP, amarillo global), para que la ficha de una tarea se lea igual en las
| dos pantallas. Las transiciones antes que ofensiva/defensiva («TR OFENSIVA»
| contiene las dos palabras).
*/
function colorDeFase(fase: string): string {
  const v = fase.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
  if (!v) return "#8A94A3";
  const tr = /\bTR\b|TRANSICION/.test(v);
  if (tr && v.includes("OFENS")) return "#38BDF8";
  if (tr && v.includes("DEFENS")) return "#FB923C";
  if (v.includes("ABP")) return "#A78BFA";
  if (v.includes("GLOBAL")) return "#FACC15";
  if (v.includes("OFENS")) return "#34D399";
  if (v.includes("DEFENS")) return "#F87171";
  return "#8A94A3";
}
