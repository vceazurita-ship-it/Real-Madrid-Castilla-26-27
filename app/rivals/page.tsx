"use client";

import { Antetitulo } from "@/components/ui/Migas";
import { ESTADO, InfoTip, Pastilla } from "@/components/ui/kit";
import dynamic from "next/dynamic";
import { traeJson } from "@/lib/hojaCsv";
import { CampoVectorial } from "@/components/rivals/CampoVectorial";

import {
  useCallback,
  useEffect,
  useDeferredValue,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { chipInk } from "@/lib/theme";
import { useTheme } from "@/components/theme-provider";
import { toast } from "sonner";

import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { useSaveGuard } from "@/hooks/useSaveGuard";
import { useLento } from "@/hooks/useLento";
import { AvisoLento } from "@/components/rivals/AvisoLento";
import { useRivalRapido } from "@/hooks/useRivalRapido";
import { useBodyScrollLock } from "@/components/season/useBodyScrollLock";
import RivalBoardPanel from "@/components/tactics/RivalBoardPanel";
import RivalVoicePanel from "@/components/voice/RivalVoicePanel";
import PlayerStatsCard from "@/components/rivals/PlayerStatsCard";
import { useRivalStats } from "@/hooks/useRivalStats";
import { useRivalInforme } from "@/hooks/useRivalInforme";
import { leeTipologia } from "@/lib/rivals/tipologia";
import { useAutoSave } from "@/hooks/useAutoSave";
import type { AutoSaveStatus as AutoSaveStatusValue } from "@/hooks/useAutoSave";
import { AutoSaveStatus } from "@/components/save-guard/AutoSaveStatus";
import { ColumnasPerdidas } from "@/components/save-guard/ColumnasPerdidas";
import { useRivalOnce } from "@/hooks/useRivalOnce";
import { useAdmin } from "@/hooks/useAdmin";
import type { AlineacionJugador } from "@/lib/rivals/alineacion-ppt";
import { findStats, findTeam, highlightSeason, type RivalSeasonStats } from "@/lib/rivals/stats";
import EscudoEquipo, { EquipoConEscudo } from "@/components/rivals/EscudoEquipo";
import { SelectorModoEquipo } from "@/components/data/visual/EtiquetaEquipo";
import { ChapaJornada } from "@/components/rivals/ChapaJornada";
import { EligeVideoDeLista } from "@/components/rivals/EligeVideoDeLista";
import {
  exportPortadaPdf,
  exportPortadaPng,
  metricasDeTemporada,
  portadaPdf,
  portadaPng,
  type PortadaData,
} from "@/lib/rivals/portada";
import { descargaEnMarcha, descargas, encargaDescarga } from "@/lib/trabajos/descargas";
import { ofrecePortada } from "@/lib/rivals/portada-slot";
import { mismoClub } from "@/lib/rivals/mismoClub";
import { centralesDelAnalista, estaEn, type CentralesDelAnalista } from "@/lib/rivals/lectura-analista";
import { explicaErrorScript } from "@/lib/appsScriptErrors";
import {
  AUSENCIAS,
  ONCE_COLOR,
  ONCE_ETIQUETA,
  PARAM_EQUIPO,
  PARAM_JUGADOR,
  fichaRivalPath,
  playerKey,
  seDibuja,
  type Ausencia,
  type OnceEstado,
} from "@/lib/rivals/once";
import { reparteCampo } from "@/lib/rivals/once-campo";
import {
  explicaSugerencia,
  sugiereOnce,
  type OnceSugerido,
} from "@/lib/rivals/once-sugerido";
import type {
  OnceCampoCandidato,
  OnceCampoFicha,
} from "@/components/rivals/OnceCampoDialog";
import type { PorteroCandidato } from "@/components/rivals/PorteroPdfDialog";
import Link from "next/link";

import { enlaceAbrible } from "@/lib/rivals/media";
import type {
  OncePdfEnlace,
  OncePdfPlayer,
  OncePdfEstado,
  OncePdfVariante,
} from "@/lib/rivals/once-pdf";
import { buildRivalSquads } from "@/lib/tactics/rivals";
import {
  cargaOrdenRivales,
  comparaPorCalendario,
  enfrentamientoDe,
  esElProximo,
  etiquetaDelProximo,
  jornadaDeEquipo,
  JUGADO,
  mismoRival,
  SIN_ORDEN,
  type OrdenRivales,
} from "@/lib/rivals/orden-calendario";
import {
  esLiga,
  findInforme,
  tipologiaGoles, partidosDeTipologia,
  type InformeEquipo,
} from "@/lib/rivals/informe";
import {
  dibujoParecido,
  leePosicionesDeLaTemporada,
  LECTURA_VACIA,
} from "@/lib/rivals/posiciones-temporada";
import type { InformeData } from "@/lib/rivals/informe-ppt";
import { traeDestacadosRival } from "@/lib/rivals/destacados-rival";
import { fraseDelVistazo, vistazoDe } from "@/lib/rivals/vistazo";
import { asignaPerfiles, type PerfilWyscout, type RasgoWyscout } from "@/lib/rivals/perfil-wyscout";
import { MINUTOS_TENDENCIA, cifraConUnidad, deCadaDiez, jerarquiaDelOnce, lecturaDelPuesto, nombreDelRasgo } from "@/lib/rivals/metricas-del-puesto";
import { conTildes } from "@/lib/rivals/tildes";
import { fraseDeDano, nombrePropio, ordenDelDuelo } from "@/lib/rivals/dano";
import { dueloQueDecide, seDecideEnContra } from "@/lib/duelos";
import { conRivalEnUrl, mismoNombreRival } from "@/lib/rivals/rival-en-curso";
import { normalizePlayerName } from "@/lib/playerImages";
import { nombreDeRival } from "@/lib/rivals/nombre-jugador";
import { sancionesDelUltimo, type SancionProbable } from "@/lib/rivals/sancion-ultimo";
import { AccesosDelRival } from "@/components/rivals/AccesosDelRival";
import { CHIP_VIDEO, ConclusionDelRival, type ClaveDelRival } from "@/components/rivals/ConclusionDelRival";
import { BotonGolesEnVideo } from "@/components/rivals/BotonGolesEnVideo";
import { useAmenazaDelRival } from "@/components/rivals/AmenazaDelRival";
import { ClipsHudlJugador } from "@/components/rivals/ClipsDeHudl";
import { useDuelosClaveConEstado } from "@/hooks/useDuelosClave";
import { useRivalPerfilesEstado } from "@/hooks/useRivalPerfiles";
import { sistemaDeWyscout } from "@/lib/duelos-onces";
import VistazoRival, { fuerteYFlojoDelRival } from "@/components/rivals/VistazoRival";
import { bajaDe } from "@/lib/rivals/bajas";
import { LINE_DEFINITIONS, type LineKey } from "@/lib/rivals/lineas-puesto";
import { ResumenDelOnce, type FichaResumen, type LineaResumen } from "@/components/rivals/ResumenDelOnce";
import ResumenesRival from "@/components/rivals/ResumenesRival";
import { SeccionGolesDelRival } from "@/components/rivals/GolesDelRivalEnVideo";
import { Revulsivos } from "@/components/rivals/Revulsivos";
import { CarasNuevas, useCarasNuevas, useMinutosOpta } from "@/components/rivals/CarasNuevas";
import { AmenazaXT } from "@/components/rivals/AmenazaXT";
import { PlanoLaterales } from "@/components/rivals/PlanoLaterales";
import { Relacionista } from "@/components/data/Relacionista";
import { HuecoPlantilla } from "@/components/rivals/HuecoPlantilla";
import { FondoDeArmario } from "@/components/rivals/FondoDeArmario";
import { ParejasCentrales } from "@/components/rivals/ParejasCentrales";
import { ConQuienDelante } from "@/components/rivals/ConQuienDelante";
import { cuadranteDe, CUADRANTES } from "@/lib/rivals/laterales-plano";
import { AvisoContraNosotros, FranjaContraNosotros } from "@/components/rivals/ContraNosotros";
import { useOptaLigero } from "@/hooks/useOptaLigero";
import PerfilWyscoutCard from "@/components/rivals/PerfilWyscoutCard";
import DefinicionDelantero from "@/components/rivals/DefinicionDelantero";
import CambioDePapel from "@/components/rivals/CambioDePapel";
import LoQueHaCambiado from "@/components/rivals/LoQueHaCambiado";
import RelevoFichaje, { SinRelevo } from "@/components/rivals/RelevoFichaje";
import { ligaEmpezadaDesde, llegaConLaLigaEmpezada } from "@/lib/rivals/relevo-fichaje";
import PorteroTirosEvitados from "@/components/rivals/PorteroTirosEvitados";
import { pieDominante } from "@/lib/rivals/pie";
import { lineasDelDibujo, puestoDelBloque, puestoDelRival } from "@/lib/rivals/colocacion-once";
import { centimetros, kilos } from "@/lib/rivals/lienzo-club";
import type { HojaInforme } from "@/lib/rivals/informe-elementos";
import { useRemoteDoc } from "@/hooks/useRemoteDoc";
import type { PartidoElegible } from "@/components/rivals/InformePartidosDialog";
import {
  PARTIDOS_ELEGIDOS_KEY,
  PARTIDOS_ELEGIDOS_VACIO,
  eleccionGuardada,
  type PartidosElegidosDoc,
} from "@/lib/rivals/informe-partidos-elegidos";
import {
  ANCLAS_SLOT,
  asignaTitulares,
  columnasDeBanda,
  columnasDeBloque,
  dibujoDeCampo,
  DIBUJOS,
  DIBUJO_POR_DEFECTO,
  fueraDeSuHueco,
  reparteCampograma,
  reparteEnOnce,
  type BloqueEntrada,
  type BloqueOnce,
} from "@/lib/rivals/campograma-motor";
import type { RivalVoiceField } from "@/lib/voice/types";

import {
  AlertTriangle,
  Anchor,
  ArrowBigUp,
  ArrowUpFromLine,
  Ban,
  Bandage,
  BarChart3,
  BatteryCharging,
  BatteryLow,
  Bolt,
  Brain,
  BrickWall,
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsUp,
  CircleAlert,
  CircleDot,
  CircleSlash,
  CircleX,
  Compass,
  CornerDownRight,
  Crosshair,
  Crown,
  DoorOpen,
  Dumbbell,
  ExternalLink,
  Eye,
  EyeOff,
  Feather,
  Fence,
  FileDown,
  FileText,
  Flag,
  Flame,
  Footprints,
  Frown,
  Gauge,
  Ghost,
  GitBranch,
  Goal,
  Hand,
  Handshake,
  HeartPulse,
  Hourglass,
  LayoutGrid,
  Loader2,
  Magnet,
  Mail,
  MessageCircle,
  Milestone,
  MoveDown,
  MoveRight,
  Network,
  Plus,
  Presentation,
  Radar,
  RectangleHorizontal,
  Repeat,
  Rewind,
  Rocket,
  RotateCcw,
  Route,
  Ruler,
  Save,
  Scissors,
  Search,
  Shield,
  ShieldOff,
  Shirt,
  Slice,
  Snail,
  SquarePen,
  Shuffle,
  Sparkles,
  Split,
  Star,
  Swords,
  Tags,
  ChevronDown,
  Target,
  ThumbsDown,
  Trash2,
  TrendingUp,
  UserRound,
  Video,
  MoreHorizontal,
  Wand2,
  Waypoints,
  Wind,
  X,
  Zap,
} from "lucide-react";

import type { LucideIcon } from "lucide-react";
import { guardaDocumentoRival, type TipoDocumentoRival } from "@/lib/rivals/documentos";
import { confirmar } from "@/lib/avisos";
import { BarraSecciones, type Seccion } from "@/components/ui/BarraSecciones";

/* Los bloques de la ficha, en el orden de la página (barra fija de secciones, 31/12/2026). */
const SECCIONES_FICHA: Seccion[] = [
  { id: "ficha-plantilla", t: "Plantilla y once" },
  { id: "ficha-centrales", t: "Sus centrales" },
  { id: "como-llega", t: "Cómo llega" },
  { id: "ficha-hueco", t: "Su hueco" },
  { id: "ficha-amenaza", t: "Quién crea" },
  { id: "ficha-caras", t: "Caras nuevas" },
  { id: "x-idea-2128519588073591012-1", t: "Laterales" },
  { id: "ficha-relacionista", t: "¿Relacionista?" },
  { id: "ficha-video", t: "Vídeo" },
  { id: "ficha-revulsivos", t: "Revulsivos" },
];

/** ¿Hay en marcha una descarga con este título? Se repinta al cambiar el gestor. */
function useDescargaEnMarcha(titulo: string) {
  return useSyncExternalStore(
    descargas.suscribe,
    () => descargaEnMarcha(titulo),
    () => false,
  );
}

/** Amarillas que suspenden un partido en Primera y Segunda RFEF (la 5.ª, la 10.ª…). */
const CICLO_AMARILLAS = 5;

/** «Dónde hacerles daño» sólo nombra a quien ha jugado al menos esto (cinco partidos enteros). */
const MINUTOS_MINIMOS_DANO = 450;

/** Un once entero: con menos titulares marcados, las vistas completan con el once sugerido (30/11/2026). */
const ONCE_COMPLETO = 11;

/*
|--------------------------------------------------------------------------
| LO QUE NO HACE FALTA PARA PINTAR LA PANTALLA
|--------------------------------------------------------------------------
|
| Ésta es la pantalla más grande de la app, y buena parte de lo que cargaba
| al abrirla no se usa hasta que alguien pulsa un botón: los cuatro pop-ups
| —el campo del once, la elección de partidos, el editor del informe y el
| del portero— y los tres motores de dibujo —el PDF del once, el .pptx del
| informe y el campograma de día de partido—, que entre todos son más de
| diez mil líneas de código de exportación.
|
| Ahora llegan cuando se piden. Los pop-ups con `next/dynamic`, porque sólo
| se montan si están abiertos; los motores con un `import()` dentro del
| propio manejador, que además ya cargaban así su `jspdf`.
|
| Los tipos siguen arriba con `import type`: no viajan al navegador.
*/

const ClipsDelJugador = dynamic(
  () =>
    import("@/components/coding/ClipsDelJugador").then(
      (modulo) => modulo.ClipsDelJugador,
    ),
  { ssr: false },
);

const OnceCampoDialog = dynamic(
  () => import("@/components/rivals/OnceCampoDialog"),
);

/* El visor del PDF: sólo se carga cuando alguien pulsa «Previsualizar». */
const VistaPreviaPdf = dynamic(
  () =>
    import("@/components/rivals/VistaPreviaPdf").then((m) => m.VistaPreviaPdf),
);

const PorteroPdfDialog = dynamic(
  () => import("@/components/rivals/PorteroPdfDialog"),
);

const InformePptEditor = dynamic(
  () => import("@/components/rivals/InformePptEditor"),
);

const InformePartidosDialog = dynamic(
  () => import("@/components/rivals/InformePartidosDialog"),
);


const RIVALS_API_URL = "/api/rivals";

/**
 * Cuántos partidos vienen marcados en el pop-up del informe.
 *
 * Cuatro, que son dos diapositivas —la 9 y la 10—. Desde el 04/11/2026 no hay
 * tope: se marcan los que se quieran de toda la temporada y las hojas, de dos
 * en dos, salen las que hagan falta.
 */
const PARTIDOS_INFORME_POR_DEFECTO = 4;

/**
 * Los goles de jugada de un rival, que son los que hay que repartir.
 *
 * La hoja de tipología cuenta arriba los goles de `partidosDeTipologia` —los de
 * liga con ficha, sin amistosos—, y pinta sola los penaltis y las propias puertas. Lo que queda por
 * repartir entre las casillas —y lo que propone Wyscout— son los demás: si se
 * repartieran todos, los penaltis saldrían dos veces.
 */
function golesDeJugada(informe: InformeEquipo) {
  const cuentas = tipologiaGoles(partidosDeTipologia(informe));

  return {
    aFavor: cuentas.aFavor.jugada,
    enContra: cuentas.enContra.jugada,
  };
}

/** "2026-09-06T18:00:00+02:00" -> "6 sep 2026". */
function fechaDePartido(iso: string) {
  const fecha = new Date(String(iso ?? ""));

  return Number.isNaN(fecha.getTime())
    ? String(iso ?? "")
    : fecha.toLocaleDateString("es-ES", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
}

/* Los estados del once en la ficha, en el orden en que se piensan; lesionado,
   sancionado y baja (02/01/2027) son «fuera» con motivo. */
type EstadoFicha = OnceEstado | Ausencia;
const ESTADOS_ONCE: { label: string; valor: EstadoFicha; color: string | null }[] = [
  { label: "Titular", valor: "titular", color: ONCE_COLOR.titular },
  { label: "Duda", valor: "duda", color: ONCE_COLOR.duda },
  { label: "Fuera", valor: null, color: null },
  ...AUSENCIAS.map((a) => ({ label: a.label, valor: a.valor as EstadoFicha, color: a.color })),
];

type RivalPlayer = {
  ID_JUGADOR: string;
  ID_EQUIPO: string;
  NOMBRE_EQUIPO: string;
  DORSAL: string | number;
  JUGADOR: string;
  "NOMBRE DEPORTIVO": string;
  "LUGAR DE NACIMIENTO": string;
  EDAD: string | number;
  PESO: string | number;
  ALTURA: string;
  "POSICIÓN": string;
  "2º POSICIÓN": string;
  "PIE DOMINANTE": string;
  PROCEDENCIA: string;
  "FECHA INCORPORACIÓN": string;

  IMPACTO: string;
  ROL: string;
  CARACTERÍSTICAS: string;
  FORTALEZAS: string;
  DEBILIDADES: string;
  OBSERVACIONES: string;

  VIDEO: string;
  DOC: string;
  FOTO: string;
  ESTADO: string;
};

/*
| La identidad de un jugador en la lista y en el campo.
|
| Se usaba `ID_JUGADOR` a secas, y en la hoja hay filas que no lo tienen: dos
| jugadores sin ID daban la misma `key` —React mezclaba sus filas— y al soltar
| un arrastre el `find` cogía al primero sin ID, que no era el arrastrado. Sin
| ID se cae a la clave del once (`playerKey`: la foto de BeSoccer o el nombre).
*/
function idDeJugador(player: RivalPlayer) {
  return player.ID_JUGADOR || playerKey(player);
}

/*
| Lo que la ficha del PDF sabe además de la hoja y BeSoccer (25/12/2026):
| «Cómo juega» (Wyscout), lo de su puesto en Opta, su balón parado y «Cómo
| pararle». Lo resuelve `lib/rivals/once-pdf-datos.ts` con la plantilla entera
| (el cruce de nombres es uno a uno) y, si falla o tarda, el PDF sale como
| antes: nunca se queda sin documento por esto.
*/
async function conDatosExtra(
  equipo: string,
  fichas: { player: RivalPlayer; ficha: OncePdfPlayer }[],
  plantilla: RivalPlayer[],
): Promise<OncePdfPlayer[]> {
  try {
    const { cargaExtrasPdf } = await import("@/lib/rivals/once-pdf-datos");
    const extras = await cargaExtrasPdf(equipo, plantilla, idDeJugador);

    return fichas.map(({ player, ficha }) => ({ ...ficha, ...(extras.get(idDeJugador(player)) ?? {}) }));
  } catch (error) {
    console.error("[rivals] datos extra del PDF", error);

    return fichas.map(({ ficha }) => ficha);
  }
}

/*
| El mismo once al defender (27/11/2026, ronda 11, fútbol): con tres centrales,
| los dos carrileros bajan y el 3-4-3 es un 5-2-3 (el 3-5-2, un 5-3-2).
| `null` si el dibujo no es de tres atrás.
*/
function dibujoAlDefender(dibujo: string): string | null {
  const partes = dibujo.split("-").map(Number);

  if (partes.length < 3 || partes.some((n) => !Number.isFinite(n))) return null;
  if (partes[0] === 3 && partes[1] >= 4) return [5, partes[1] - 2, ...partes.slice(2)].join("-");

  return null;
}

/*
| La hoja marca las bajas con «NO EN PLANTILLA» en vez de borrarlas
| (29/10/2026): salen en la lista, para poder corregirlas, pero no en el
| campograma, el once ni el informe.
*/
function sigueEnPlantilla(player: { ESTADO?: unknown }) {
  return String(player.ESTADO ?? "").trim().toUpperCase() !== "NO EN PLANTILLA";
}

/** ¿Se incorporó con la liga empezada? Lo dice la fecha de su ficha; sin fecha, no se sabe (01/01/2027). */
function esFichajeTardio(player: RivalPlayer) {
  return llegaConLaLigaEmpezada(formatDateForInput(player["FECHA INCORPORACIÓN"]), ligaEmpezadaDesde(new Date()));
}

function normalize(value: unknown) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/** Texto de la hoja listo para pintar: el "." de "sin dato" cuenta como vac\u00edo. */
function textoUtil(value: unknown) {
  const texto = String(value ?? "").trim();

  return texto && texto !== "." ? texto : "";
}

/*
| El retrato de la hoja, a la resoluci\u00f3n que pide una portada.
|
| La columna FOTO trae el recorte de BeSoccer a 128 px, que en la ficha va
| sobrado y en una diapositiva a 1920 px se ve a cuadros. El CDN sirve el
| mismo archivo al tama\u00f1o que se le pida con `?size=`, as\u00ed que se le piden
| 500, que es el m\u00e1ximo que devuelve. Cualquier otra URL \u2014una foto subida a
| Supabase, por ejemplo\u2014 se deja como est\u00e1.
*/
function fotoGrande(url: string) {
  if (!url || !/cdn\.resfu\.com/.test(url) || /[?&]size=/.test(url)) return url;

  return `${url}${url.includes("?") ? "&" : "?"}size=500x&lossy=1`;
}

/** "2026/27" -> "26 / 27", como lo escribe la plantilla de la portada. */
function temporadaCorta(temporada: string | undefined) {
  const match = String(temporada ?? "").match(/(\d{2})(\d{2})\/(\d{2})/);

  return match ? `${match[2]} / ${match[3]}` : "26 / 27";
}

/*
| Enlace directo a una ficha: `/rivals?equipo=\u2026&jugador=\u2026`.
|
| Es lo que llevan dentro los PDF del once probable, que se leen en el m\u00f3vil y
| desde donde hay que poder saltar al jugador sin buscarlo a mano. Se lee una
| sola vez, al montar la p\u00e1gina, y despu\u00e9s la URL se limpia.
*/
function leerEnlaceDirecto() {
  if (typeof window === "undefined") return null;

  const params = new URLSearchParams(window.location.search);

  const equipo = params.get(PARAM_EQUIPO) ?? "";
  const clave = params.get(PARAM_JUGADOR) ?? "";

  return equipo || clave ? { equipo, clave } : null;
}

/*
|--------------------------------------------------------------------------
| LÍNEAS DE POSICIÓN
|--------------------------------------------------------------------------
| Una única fuente de verdad para clasificar posiciones: la usan el listado
| por líneas, el color del badge y el campograma.
*/

/* Las líneas y sus puestos viven en lib/rivals/lineas-puesto.ts (08/11/2026). */

/* Qué línea es cada puesto, para poder pintar del color que toca cuando el
   sitio no sale de la hoja sino de lo que el jugador lleva jugado. */
const LINEA_DE_SLOT = new Map<string, { color: string }>();

/* Índice plano línea+slot con los patrones ya normalizados. */
const SLOT_INDEX = LINE_DEFINITIONS.flatMap((line) =>
  line.slots.map((slot, slotIndex) => ({
    line,
    slot,
    slotIndex,
    patterns: slot.match.map(normalize).filter(Boolean),
  })),
);

for (const entrada of SLOT_INDEX) {
  if (!LINEA_DE_SLOT.has(entrada.slot.key)) {
    LINEA_DE_SLOT.set(entrada.slot.key, entrada.line);
  }
}

/*
| Gana el patrón más largo que encaje, no el primero: así "mediocentro
| ofensivo" cae en MP y no en MC, y "lateral izquierdo" en LI y no en DEF.
*/
function getSlot(position: string) {
  const value = normalize(position);
  if (!value) return null;

  let best: (typeof SLOT_INDEX)[number] | null = null;
  let bestLength = 0;

  for (const entry of SLOT_INDEX) {
    for (const pattern of entry.patterns) {
      if (pattern.length > bestLength && value.includes(pattern)) {
        best = entry;
        bestLength = pattern.length;
      }
    }
  }

  return best;
}

function getLine(position: string) {
  return getSlot(position)?.line ?? null;
}

/* Orden de un jugador dentro de su línea (lateral → central → ...). */
function positionRank(position: string) {
  return getSlot(position)?.slotIndex ?? 999;
}

/*
| Portería → defensa → medio → ataque, y dentro de cada línea por posición: el
| mismo orden en el que se lee la lista de la pantalla y en el que salen las
| fichas de los PDF.
*/
function ordenDelOnce(a: RivalPlayer, b: RivalPlayer) {
  const linea = (player: RivalPlayer) =>
    LINE_DEFINITIONS.findIndex(
      (item) => item.key === getLine(player["POSICIÓN"])?.key,
    );

  const lineaA = linea(a);
  const lineaB = linea(b);

  if (lineaA !== lineaB) return lineaA - lineaB;

  return positionRank(a["POSICIÓN"]) - positionRank(b["POSICIÓN"]);
}

/*
| Los que el portero se lleva estudiados si no se le dice otra cosa: quien le
| va a tirar. Extremos, delanteros y medias puntas del once —titulares y
| dudas—; a los demás se les marca a mano en el pop-up.
*/
const SLOTS_DEL_PORTERO = new Set(["ed", "ei", "ext", "sd", "dc", "mp"]);

/**
 * La **forma** de lo que se manda a la hoja: qué campos llevan contenido y de
 * qué tamaño, sin el contenido en sí.
 *
 * Con ella se decide si hace falta volver a comprobar un guardado. Lo que la
 * comprobación descubre —una columna que la hoja no tiene, un campo que
 * vuelve en blanco— depende de qué campos se mandan, no de lo que digan; y lo
 * único que sí depende del texto es el truncado, que sólo aparece al acercarse
 * al límite de una celda. Por eso entra el tramo de diez mil caracteres: una
 * nota que crece de 9.000 a 11.000 vuelve a comprobarse, y las tres frases de
 * un scouting normal no.
 */
function huellaDeForma(form: RivalPlayer): string {
  return Object.entries(form)
    .map(([campo, valor]) => {
      const texto = String(valor ?? "").trim();

      if (!texto) return "";

      return `${campo}:${Math.floor(texto.length / 10000)}`;
    })
    .filter(Boolean)
    .sort()
    .join("|");
}

/*
| La cara de un jugador tal como la pinta el pop-up de antes del PDF. La usan
| los que están marcados en el once y también la plantilla entera —de ahí
| salen los recambios cuando allí se cambia a uno por otro—, así que vive
| fuera del componente.
*/
function fichaDeCampo(player: RivalPlayer): OnceCampoCandidato {
  const slotEntry = getSlot(player["POSICIÓN"]);

  return {
    clave: playerKey(player),
    dorsal: textoUtil(player.DORSAL),
    nombre: player["NOMBRE DEPORTIVO"] || player.JUGADOR || "Sin nombre",
    posCode: slotEntry?.slot.code ?? "",
    posicion: textoUtil(player["POSICIÓN"]),
    /* Sin normalizar: el pop-up lo lee con la misma regla que el PDF, para
       que lo que se ve al colocar sea lo que sale en la hoja. */
    pie: textoUtil(player["PIE DOMINANTE"]),
    linea: slotEntry?.line.key ?? null,
    color: slotEntry?.line.color ?? "#8892A0",
    foto: textoUtil(player.FOTO),
  };
}

const EMPTY_PLAYER_KEYS: (keyof RivalPlayer)[] = [
  "DORSAL",
  "JUGADOR",
  "NOMBRE DEPORTIVO",
  "LUGAR DE NACIMIENTO",
  "EDAD",
  "PESO",
  "ALTURA",
  "POSICIÓN",
  "2º POSICIÓN",
  "PIE DOMINANTE",
  "PROCEDENCIA",
  "FECHA INCORPORACIÓN",
  "IMPACTO",
  "ROL",
  "CARACTERÍSTICAS",
  "FORTALEZAS",
  "DEBILIDADES",
  "OBSERVACIONES",
  "VIDEO",
  "DOC",
  "FOTO",
  "ESTADO",
];

/**
 * Los partidos con alineación bajada que pueden ir a las hojas de partidos del
 * informe, y los que se marcan por defecto (los cuatro últimos de liga). Lo
 * usan el pop-up de elegir partidos y el informe que se monta sin pop-up
 * (pantalla incrustada).
 */
function partidosElegiblesDe(informe: InformeEquipo) {
  const porId = new Map(informe.partidos.map((uno) => [uno.id, uno]));

  const partidos: PartidoElegible[] = informe.onces.flatMap((once) => {
    const partido = porId.get(once.partidoId);

    if (!partido) return [];

    const contra = partido.enCasa ? partido.visitante : partido.local;

    return [
      {
        id: partido.id,
        fecha: fechaDePartido(partido.fecha),
        competicion: partido.competicion,
        deLiga: esLiga(partido),
        rival: contra.nombre,
        enCasa: partido.enCasa,
        marcador: partido.jugado
          ? `${partido.local.goles ?? 0}-${partido.visitante.goles ?? 0}`
          : "—",
        resultado: partido.resultado,
      },
    ];
  });

  /*
  | Los cuatro últimos de liga. Si no llegan a cuatro —agosto, cuando la
  | mitad de lo bajado es pretemporada— se completan con lo que haya, que
  | es mejor que dejar media hoja en blanco.
  */
  const porDefecto = new Set(
    [
      ...partidos.filter((uno) => uno.deLiga),
      ...partidos.filter((uno) => !uno.deLiga),
    ]
      .slice(0, PARTIDOS_INFORME_POR_DEFECTO)
      .map((uno) => uno.id),
  );

  /* Siempre en el orden de la lista —del más reciente al más antiguo—,
     que es el orden en el que van a salir las hojas. */
  const marcados = partidos
    .map((uno) => uno.id)
    .filter((id) => porDefecto.has(id));

  return { partidos, marcados };
}

/*
| INCRUSTADA PARA EL INFORME DEL PARTIDO (03/10/2026).
|
| El informe del partido (Microciclos) abre esta pantalla en un marco oculto con
| `?incrustado=documentos&equipo=<NOMBRE_EQUIPO>` para que el PDF de la
| plantilla y el PPT del rival vayan siempre adjuntos al informe completo. En
| ese modo la pantalla, sin pop-ups ni editor, monta los dos documentos igual
| que sus botones, los guarda como los últimos del rival
| (`guardaDocumentoRival`) y se lo dice a quien la abrió por `postMessage`.
|
| Se lee de la barra de direcciones con `useSyncExternalStore`, como en la
| pizarra táctica: con la instantánea de servidor vacía no hay desajuste al
| hidratar.
*/
const parametroIncrustado = () => new URLSearchParams(window.location.search).get("incrustado") ?? "";

function sinParametro() {
  return "";
}

function seSabraAlLlegar(avisa: () => void) {
  const aviso = setTimeout(avisa, 0);

  return () => clearTimeout(aviso);
}

/** Lo que la pantalla incrustada le devuelve al informe del partido. */
export type MensajeDocumentosRival =
  | {
      tipo: "rival-documentos";
      equipo: string;
      ok: true;
      docs: { tipo: TipoDocumentoRival; nombre: string; url: string; tamano: number }[];
      avisos: string[];
    }
  | { tipo: "rival-documentos"; equipo: string; ok: false; error: string };

export default function RivalPlayersPage() {
  const [players, setPlayers] = useState<RivalPlayer[]>([]);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  /* Si la plantilla tarda más de 8 s se avisa y se deja reintentar (24/10/2026). */
  const lento = useLento(loading);
  /* El próximo rival sin esperar a la hoja (calendario de BeSoccer), para el estado de carga (27/12/2026). */
  const rapido = useRivalRapido();

  /*
  | El enlace directo se resuelve antes del primer render: así la carga de
  | plantillas ya arranca con el equipo puesto y no se ve el salto desde el
  | primero de la lista al del enlace.
  */
  const [enlaceDirecto] = useState(leerEnlaceDirecto);

  const [selectedTeam, setSelectedTeam] = useState<string>(
    () => enlaceDirecto?.equipo ?? "",
  );

  /* Móvil (29/10/2026): con un equipo elegido, la fila se pliega en «Cambiar equipo». */
  const [cambiandoEquipo, setCambiandoEquipo] = useState(false);

  /*
  | En qué orden salen los equipos: por el calendario de la ida, empezando por
  | el rival de esta semana. Se lee de la hoja RIVALES junto con las plantillas
  | —ver la carga de más abajo— y hasta que llega manda el orden alfabético.
  */
  const [ordenRivales, setOrdenRivales] = useState<OrdenRivales>(SIN_ORDEN);

  const [search, setSearch] = useState("");

  /*
  | Las etiquetas, plegadas.
  |
  | Son cuatro grupos de píldoras y ocupaban media pantalla por encima del
  | listado; casi siempre se entra a esta pantalla a mirar el campograma, no a
  | filtrar. Se abren desde su propia línea, y las que estén puestas se ven en
  | esa línea aunque esté cerrada: un filtro activo que no se ve es la forma de
  | mirar una lista recortada creyendo que está entera.
  */
  const [etiquetasAbiertas, setEtiquetasAbiertas] = useState(false);

  /* Claves de etiqueta activas: un jugador debe tenerlas TODAS para pasar. */
  const [activeTags, setActiveTags] = useState<string[]>([]);

  const [selectedPlayer, setSelectedPlayer] = useState<RivalPlayer | null>(
    null,
  );

  const [editForm, setEditForm] = useState<RivalPlayer | null>(null);

  const [isCreating, setIsCreating] = useState(false);
  const [saving, setSaving] = useState(false);

  /* Comprueba que la hoja se ha quedado de verdad con lo que se le envía. */
  const {
    verificar: verificarGuardado,
    dialogo: avisoGuardado,
    columnasPerdidas,
  } = useSaveGuard();

  /* Partidos, minutos, goles y tarjetas de BeSoccer (Supabase, sólo lectura). */
  const {
    doc: statsDoc,
    loading: statsLoading,
    missing: statsMissing,
  } = useRivalStats();

  /*
  | El informe del rival (clasificación, resultados, entrenador, estadio y
  | alineaciones). Se pide **al abrir la pantalla**: además de armar el informe
  | en .pptx, de él salen el dibujo con el que se reparte la plantilla y el
  | sitio de cada jugador, así que sin él el campograma se pinta con la columna
  | POSICIÓN de la hoja y habría que moverlo todo al llegar.
  */
  const {
    pide: pideInforme,
    doc: informeDoc,
    falta: informeFalta,
  } = useRivalInforme({
    alEntrar: true,
  });

  /* Cada suyo contra los de su puesto en la categoría, y el equipo (Wyscout). */
  const { datos: perfilesRival, listo: perfilesListos } = useRivalPerfilesEstado(selectedTeam);

  /*
  | La lista por puesto, plegada (17/11/2026, jueces de análisis): abierto sólo
  | el puesto elegido; con una búsqueda, un filtro o etiquetas activas, todos.
  */
  const [lineaAbierta, setLineaAbierta] = useState<string | null>(null);

  /* Plantilla (listado + campograma) o pizarra táctica del rival. */
  const [view, setView] = useState<"plantilla" | "pizarra">("plantilla");

  const touchStartX = useRef<number | null>(null);

  /* Snapshot del jugador al abrir el modal, para detectar cambios sin guardar. */
  const [pristineForm, setPristineForm] = useState("");

  /*
  | La ficha se consulta mucho más de lo que se edita: los quince campos de
  | datos (altura, peso, procedencia, URLs…) viven plegados detrás de «Editar
  | datos» y lo que manda en pantalla es el análisis del jugador.
  */
  const [editandoDatos, setEditandoDatos] = useState(false);

  useBodyScrollLock(Boolean(editForm));

  /*
  |--------------------------------------------------------------------------
  | CARGA DE PLANTILLAS
  |--------------------------------------------------------------------------
  */

  useEffect(() => {
    let cancelled = false;

    async function loadPlayers() {
      try {
        setLoading(true);
        setLoadError(null);

        /*
        | Las plantillas y el calendario se piden a la vez: son dos hojas del
        | mismo libro y esperar una detrás de otra sólo retrasa la pantalla.
        | `cargaOrdenRivales` no lanza nunca, así que un calendario caído deja
        | las plantillas en orden alfabético en vez de tumbar la página.
        */
        const [data, orden] = await Promise.all([
          traeJson<RivalPlayer[]>(`${RIVALS_API_URL}?action=rivalesPlantillas`, {
            /* El botón de recargar sí vuelve a preguntar. */
            forzar: reloadKey > 0,
          }),
          cargaOrdenRivales(),
        ]);

        if (cancelled) return;

        setOrdenRivales(orden);

        if (Array.isArray(data)) {
          setPlayers(data);

          setSelectedTeam((current) => {
            if (current && data.some((p) => p.NOMBRE_EQUIPO === current)) {
              return current;
            }

            /*
            | El enlace de la portada trae el nombre del calendario de BeSoccer
            | («CD Teruel») y la hoja puede escribirlo a su manera («Teruel»).
            | Antes de rendirse se busca con la regla de siempre.
            */
            if (current) {
              const parecido = data.find((p) =>
                mismoClub(String(p.NOMBRE_EQUIPO || ""), current),
              );

              if (parecido) return String(parecido.NOMBRE_EQUIPO);
            }

            /* Al entrar, el rival de esta semana: es el primero de la fila y
               es la plantilla que se viene a mirar. */
            const equipos = [
              ...new Set(
                data
                  .map((p) => String(p.NOMBRE_EQUIPO || ""))
                  .filter(Boolean),
              ),
            ].sort(comparaPorCalendario(orden));

            return equipos[0] ?? data[0]?.NOMBRE_EQUIPO ?? "";
          });
        } else {
          console.error(data);
          setPlayers([]);
          setLoadError("La respuesta del servidor no es válida.");
        }
      } catch (error) {
        if (cancelled) return;

        console.error("Error cargando jugadores rivales:", error);

        setPlayers([]);
        setLoadError("No se han podido cargar las plantillas rivales.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadPlayers();

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  /*
  |--------------------------------------------------------------------------
  | EQUIPOS
  |--------------------------------------------------------------------------
  */

  /*
  | Los equipos salen **en el orden en que toca jugar contra ellos**,
  | arrancando por el rival de esta semana: es la plantilla que se abre cada
  | lunes. Al día siguiente del partido ese equipo se va al final solo, porque
  | su siguiente partido pasa a ser el de la vuelta.
  |
  | Mientras el calendario no ha llegado —o si la hoja no contesta—
  | `comparaPorCalendario` deja a todos empatados y manda el nombre, que es el
  | orden alfabético de siempre.
  */
  const teams = useMemo(() => {
    const counts = new Map<string, number>();

    players.forEach((player) => {
      const team = String(player.NOMBRE_EQUIPO || "");
      if (!team) return;

      counts.set(team, (counts.get(team) ?? 0) + (sigueEnPlantilla(player) ? 1 : 0));
    });

    const compara = comparaPorCalendario(ordenRivales);

    return [...counts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => compara(a.name, b.name));
  }, [players, ordenRivales]);

  /*
  | Los rivales ya jugados (28/11/2026, el analista: «no puedo ver los equipos
  | anteriores a la jornada actual»). En la fila mandan los próximos y los ya
  | jugados se iban al final con la jornada de la vuelta: aquí van aparte, del
  | más reciente al más antiguo y con la jornada en que se les jugó.
  */
  const anteriores = useMemo(
    () =>
      (ordenRivales.jugados ?? [])
        .map((partido) => {
          const team = teams.find((t) => mismoRival(t.name, partido.equipo));

          return team ? { team, jornada: partido.jornada, local: partido.local } : null;
        })
        .filter((x): x is { team: (typeof teams)[number]; jornada: string; local: boolean } => x !== null),
    [ordenRivales, teams],
  );

  /*
  | El escudo de un club rival.
  |
  | Viaja en el documento de estadísticas y no en la hoja: RIVALES escribe por
  | nombre de columna y no tiene ninguna para el escudo, así que un guardado
  | ahí se descartaría en silencio. Lo baja `scripts/rivals-stats.mjs`.
  */
  const escudoDe = useCallback(
    (equipo: { ID_EQUIPO?: unknown; NOMBRE_EQUIPO?: unknown } | string | null) =>
      findTeam(statsDoc, equipo)?.escudo,
    [statsDoc],
  );

  /* La plantilla del equipo elegido, reducida a lo que pinta la pizarra. */
  const boardSquad = useMemo(() => {
    if (!selectedTeam) return null;

    const [squad] = buildRivalSquads(
      players.filter((player) => player.NOMBRE_EQUIPO === selectedTeam),
    );

    return squad ?? { equipo: selectedTeam, players: [] };
  }, [players, selectedTeam]);

  /*
  |--------------------------------------------------------------------------
  | FILTRADO
  |--------------------------------------------------------------------------
  */

  /*
  | Lo que se teclea entra al momento en la caja; la lista se rehace
  | después, y sin bloquear. Son cientos de fichas filtrándose con cada
  | tecla, y hasta ahora el cursor se quedaba atrás al escribir deprisa.
  */
  const searchDiferido = useDeferredValue(search);

  /*
  | UN SOLO BUSCADOR (18/11/2026, jueces de marketing): antes había dos cajas
  | («Buscar jugador…» y «Buscar posición…») con el texto cortado. Ahora una:
  | un código de puesto a secas («LD», «DFC», «MP») filtra a los de ese puesto
  | en el equipo elegido; cualquier otra cosa busca en todos los equipos por
  | nombre, equipo, dorsal, posición, rol o etiqueta.
  */
  const filteredPlayers = useMemo(() => {
    const searchValue = normalize(searchDiferido);
    const esCodigo =
      searchValue.length > 0 &&
      searchValue.length <= 3 &&
      LINE_DEFINITIONS.some((line) => line.slots.some((slot) => normalize(slot.code) === searchValue));

    return players.filter((player) => {
      /* Sin búsqueda general se muestra solo el equipo seleccionado. */
      if (!searchValue) {
        return player.NOMBRE_EQUIPO === selectedTeam;
      }

      if (esCodigo) {
        return (
          player.NOMBRE_EQUIPO === selectedTeam &&
          (normalize(getSlot(player["POSICIÓN"])?.slot.code) === searchValue ||
            normalize(getSlot(player["2º POSICIÓN"])?.slot.code) === searchValue)
        );
      }

      /* Con búsqueda general se busca en todos los equipos. */
      return (
        normalize(player.JUGADOR).includes(searchValue) ||
        normalize(player["NOMBRE DEPORTIVO"]).includes(searchValue) ||
        normalize(player.NOMBRE_EQUIPO).includes(searchValue) ||
        String(player.DORSAL).includes(searchValue) ||
        normalize(player["POSICIÓN"]).includes(searchValue) ||
        normalize(player["2º POSICIÓN"]).includes(searchValue) ||
        normalize(player.ROL).includes(searchValue) ||
        normalize(player.IMPACTO).includes(searchValue)
      );
    });
  }, [players, selectedTeam, searchDiferido]);

  /*
  | El filtro por etiquetas sólo recorta el listado: en el campograma se sigue
  | pintando la plantilla entera y los que no cumplen quedan atenuados, que es
  | justo la lectura útil (dónde están los que me interesan).
  */
  /* Las bajas («NO EN PLANTILLA») van aparte, al final y atenuadas: ni cuentan ni se navegan (29/10/2026). */
  const bajasLista = useMemo(() => filteredPlayers.filter((player) => !sigueEnPlantilla(player)), [filteredPlayers]);

  const listPlayers = useMemo(() => {
    const activos = filteredPlayers.filter(sigueEnPlantilla);

    if (activeTags.length === 0) return activos;

    return activos.filter((player) => {
      const keys = new Set(
        parseTags(player.IMPACTO).tags.map((tag) => tag.key),
      );

      return activeTags.every((key) => keys.has(key));
    });
  }, [filteredPlayers, activeTags]);

  /* Recuento por etiqueta dentro del ámbito actual, para las píldoras. */
  const tagCounts = useMemo(() => {
    const counts = new Map<string, number>();

    filteredPlayers.forEach((player) => {
      parseTags(player.IMPACTO).tags.forEach((tag) => {
        counts.set(tag.key, (counts.get(tag.key) ?? 0) + 1);
      });
    });

    return counts;
  }, [filteredPlayers]);

  /*
  | Qué píldoras se ofrecen para filtrar.
  |
  | Las generales salen siempre, aunque no las tenga nadie: son pocas y verlas
  | apagadas dice lo que aún no se ha etiquetado. Las de puesto son casi
  | cuarenta y sólo tienen sentido para un bloque, así que aquí —donde la
  | lista mezcla porteros con delanteros— salen únicamente cuando alguien las
  | lleva puestas. Con todas, el panel eran seis filas de chapas apagadas y
  | encontrar la que se busca costaba más que no tener filtro.
  */
  const gruposDeFiltro = useMemo(
    () =>
      TAG_GROUPS.map((group) => ({
        ...group,
        tags: group.tags.filter(
          (tag) => !esDePuesto(tag) || (tagCounts.get(tag.key) ?? 0) > 0,
        ),
      })).filter((group) => group.tags.length > 0),
    [tagCounts],
  );

  /* Equipos representados en el resultado actual (relevante al buscar global). */
  const teamsInResults = useMemo(() => {
    return [
      ...new Set(filteredPlayers.map((p) => String(p.NOMBRE_EQUIPO || ""))),
    ].filter(Boolean);
  }, [filteredPlayers]);

  /*
  |--------------------------------------------------------------------------
  | CAMPOGRAMA
  |--------------------------------------------------------------------------
  | Sólo tiene sentido con un equipo: si la búsqueda mezcla plantillas nos
  | quedamos con la del equipo seleccionado (o la primera del resultado).
  */

  /*
  | El equipo elegido MANDA, aunque el filtro deje su plantilla a cero.
  |
  | Antes, si se tecleaba una posición que ningún jugador del Teruel cumple,
  | `pitchTeam` saltaba al primer equipo de la búsqueda: el campograma, el once
  | y las lecturas pasaban a ser de OTRO rival mientras el selector seguía
  | diciendo «Teruel»… y lo que se marcaba se guardaba en el documento de ese
  | otro. Sin equipo elegido —búsqueda global— sí vale el primero.
  */
  const pitchTeam = useMemo(() => {
    if (selectedTeam) return selectedTeam;

    return teamsInResults[0] ?? "";
  }, [teamsInResults, selectedTeam]);

  const pitchPlayers = useMemo(() => {
    return filteredPlayers.filter(
      (player) =>
        player["POSICIÓN"] && player.NOMBRE_EQUIPO === pitchTeam && sigueEnPlantilla(player),
    );
  }, [filteredPlayers, pitchTeam]);

  /*
  | La plantilla entera del equipo del campo, sin mirar la búsqueda ni el
  | filtro de puesto. De aquí salen los contadores del once y los botones que
  | trabajan con todo el equipo (PDF, portero, PPT, sugerir): con el filtro
  | «DC» puesto, el contador decía «2/11» con el once completo y «SUGERIR 11»
  | se saltaba la pregunta y pisaba el once marcado (19/10/2026).
  */
  const plantillaCampo = useMemo(
    () =>
      players.filter(
        (player) => player["POSICIÓN"] && player.NOMBRE_EQUIPO === pitchTeam && sigueEnPlantilla(player),
      ),
    [players, pitchTeam],
  );

  /*
  |--------------------------------------------------------------------------
  | ONCE PROBABLE
  |--------------------------------------------------------------------------
  | Quién sale de inicio y de quién se duda. Va por equipo, se guarda solo en
  | `app_documents` y no toca la hoja: es una lectura de análisis que cambia
  | varias veces por semana, no un dato del club.
  */

  const once = useRivalOnce(pitchTeam || selectedTeam);
  /* El aviso técnico del once («sin titular en…», «Rehacer el once») sólo lo ve el administrador (18/11/2026, jueces). */
  const { admin } = useAdmin();

  /*
  | El once vive por equipo, así que sólo se marca a la gente del equipo que
  | está en el campo. Con una búsqueda que cruce plantillas, las filas de los
  | otros equipos se quedan sin control en vez de escribir en el once que no es.
  */
  const onceDe = useCallback(
    (player: RivalPlayer): OnceEstado =>
      player.NOMBRE_EQUIPO === pitchTeam ? once.estado(playerKey(player)) : null,
    [once, pitchTeam],
  );


  const onceResumen = useMemo(() => {
    const claves = new Set(plantillaCampo.map((player) => playerKey(player)));

    /* Sólo cuenta la gente que sigue en la plantilla: si alguien se da de
       baja, su marca no puede seguir sumando en el contador. */
    return {
      titulares: once.doc.titulares.filter((key) => claves.has(key)).length,
      dudas: once.doc.dudas.filter((key) => claves.has(key)).length,
    };
  }, [once.doc, plantillaCampo]);

  /*
  |--------------------------------------------------------------------------
  | PDF DEL ONCE PROBABLE
  |--------------------------------------------------------------------------
  | Once titular y dudas en un documento que se pasa por WhatsApp. De cada
  | jugador sale la misma ficha que se abre al pulsarlo aquí —foto, datos,
  | rendimiento y análisis—, y con dos enlaces vivos: uno a su ficha en la app
  | y otro a su vídeo, tanto en el campograma como en la tarjeta. Lo dibuja
  | `lib/rivals/once-pdf.ts`; aquí sólo se resuelve qué entra y con qué datos.
  |
  | Se mira la plantilla entera del equipo, **no** la lista filtrada: una
  | búsqueda a medias no puede dejar fuera del PDF a medio once.
  |
  | El botón no descarga directamente: abre antes el pop-up
  | `OnceCampoDialog`, donde se coloca a cada uno en el campo y se decide qué
  | dudas se pintan. Lo que se decide ahí se guarda en el documento del once
  | y es lo que se le pasa a `once-pdf`.
  */

  const [exportando, setExportando] = useState(false);

  /* Con el pop-up abierto, lo que se está preparando es el documento. */
  const [preparandoPdf, setPreparandoPdf] = useState(false);
  const [exportarAbierto, setExportarAbierto] = useState(false);
  /* 29/10/2026: menú «Más» del campograma, sólo en el móvil. */
  const [masAbierto, setMasAbierto] = useState(false);

  /* El PDF sale con el tema con el que se está viendo la plataforma: en modo
     día, sobre papel blanco; en modo noche, oscuro como la pantalla. */
  const { theme } = useTheme();

  const equipoDelOnce = pitchTeam || selectedTeam;

  const marcados = useMemo(() => {
    if (!equipoDelOnce) return [];

    return players
      .filter((player) => player.NOMBRE_EQUIPO === equipoDelOnce)
      .map((player) => ({ player, estado: once.estado(playerKey(player)) }))
      .filter(
        (fila): fila is { player: RivalPlayer; estado: OncePdfEstado } =>
          fila.estado !== null,
      );
  }, [players, equipoDelOnce, once]);

  /* Lo que necesita el pop-up: la cara, el dorsal y a qué línea tira cada
     uno. El PDF se monta aparte, con la ficha entera. */
  const campoJugadores = useMemo<OnceCampoFicha[]>(
    () =>
      marcados.map(({ player, estado }) => ({
        ...fichaDeCampo(player),
        estado,
        enCampo: seDibuja(once.doc, playerKey(player)),
      })),
    [marcados, once.doc],
  );

  /*
  | La plantilla entera del rival, de portería a ataque: de aquí salen los
  | recambios cuando en el pop-up se cambia a uno por otro. Va sin filtrar por
  | la búsqueda, igual que `marcados` —una búsqueda a medias no puede esconder
  | al jugador por el que se quiere cambiar—.
  */
  const plantillaDelOnce = useMemo<OnceCampoCandidato[]>(() => {
    if (!equipoDelOnce) return [];

    /* La hoja acaba en filas en blanco —el sitio donde se dan las altas—:
       sin nombre no hay jugador, y además todas comparten clave. */
    const dePlantilla = players.filter(
      (player) =>
        player.NOMBRE_EQUIPO === equipoDelOnce &&
        Boolean(textoUtil(player["NOMBRE DEPORTIVO"]) || textoUtil(player.JUGADOR)),
    );

    /* Sin posición reconocible no hay línea, y ésos van al final: la lista se
       lee de portería a ataque. */
    const linea = (player: RivalPlayer) => {
      const indice = LINE_DEFINITIONS.findIndex(
        (item) => item.key === getLine(player["POSICIÓN"])?.key,
      );

      return indice < 0 ? LINE_DEFINITIONS.length : indice;
    };

    return dePlantilla
      .sort((a, b) => {
        const lineaA = linea(a);
        const lineaB = linea(b);

        if (lineaA !== lineaB) return lineaA - lineaB;

        return positionRank(a["POSICIÓN"]) - positionRank(b["POSICIÓN"]);
      })
      .map(fichaDeCampo);
  }, [players, equipoDelOnce]);

  /*
  | La ficha de un jugador tal y como la pide el PDF: la banda de datos, los
  | enlaces vivos, el mapa de zona y el análisis. La comparten los dos
  | documentos —el del once entero y el del portero—, así que se resuelve aquí
  | una sola vez: dos copias de esto se separan al primer campo nuevo de la
  | hoja.
  */
  const fichaDePdf = useCallback(
    (player: RivalPlayer, estado: OncePdfEstado): OncePdfPlayer => {
      const slotEntry = getSlot(player["POSICIÓN"]);
      const segundo = getSlot(player["2º POSICIÓN"]);

      const stats = findStats(statsDoc, player);

      const edad = textoUtil(player.EDAD);

      /*
      | La banda de datos, como se lee en la cabecera de la ficha («1,87 m»,
      | «Diestro»). Desde el 25/12/2026 sin nacimiento ni incorporación, que no
      | cambian nada el lunes y le quitaban sitio a lo medido (jueces), y el
      | estado sólo cuando no es «activo»: se ve la excepción, la baja.
      */
      const cm = centimetros(textoUtil(player.ALTURA));
      const kg = kilos(textoUtil(player.PESO));
      const pie = pieDominante(textoUtil(player["PIE DOMINANTE"]));
      const estadoHoja = textoUtil(player.ESTADO);

      const datos = [
        { label: "Edad", valor: edad ? (/^\d+$/.test(edad) ? `${edad} años` : edad) : "" },
        { label: "Altura", valor: cm ? `${(cm / 100).toFixed(2).replace(".", ",")} m` : textoUtil(player.ALTURA) },
        { label: "Peso", valor: kg ? `${kg} kg` : textoUtil(player.PESO) },
        { label: "Pie", valor: pie ? pie.charAt(0) + pie.slice(1).toLowerCase() : textoUtil(player["PIE DOMINANTE"]) },
        { label: "Estado", valor: /^activ/i.test(estadoHoja) ? "" : estadoHoja },
        { label: "Procedencia", valor: textoUtil(player.PROCEDENCIA) },
      ].filter((dato) => dato.valor);

      /* La ficha y el vídeo viajan aparte del resto de enlaces: el PDF les
         da sitio propio —un botón cada uno en la tarjeta y su chapa en el
         campograma—, porque son los dos que se buscan con el dedo. */
      const video = textoUtil(player.VIDEO);
      const documento = textoUtil(player.DOC);

      const enlaces: OncePdfEnlace[] = [];

      if (documento) {
        enlaces.push({ label: "Informe", url: enlaceAbrible(documento) });
      }

      /* La ficha de BeSoccer trae vídeos y datos de partido a partido: es
         el segundo sitio al que se va cuando el vídeo propio no basta. */
      if (stats?.url) {
        enlaces.push({ label: "BeSoccer", url: enlaceAbrible(stats.url) });
      }

      return {
        clave: playerKey(player),
        dorsal: textoUtil(player.DORSAL),
        nombre: player["NOMBRE DEPORTIVO"] || player.JUGADOR || "Sin nombre",
        nombreCompleto: textoUtil(player.JUGADOR),
        posCode: slotEntry?.slot.code ?? "",
        posicion: textoUtil(player["POSICIÓN"]),
        segunda:
          segundo && segundo.slot.key !== slotEntry?.slot.key
            ? `2ª ${segundo.slot.code}`
            : "",
        rol: textoUtil(player.ROL),
        /* En bruto: el «DCHO» de BeSoccer y el «zurda» escrito a mano los
           resuelve el documento, que es el que sabe cuánto sitio tiene. */
        pie: textoUtil(player["PIE DOMINANTE"]),
        linea: slotEntry?.line.key ?? null,
        color: slotEntry?.line.color ?? "#8892A0",
        estado,
        /* Los titulares siempre; las dudas, sólo las que se hayan metido
           en el campo desde el pop-up. */
        enCampo: seDibuja(once.doc, playerKey(player)),
        foto: textoUtil(player.FOTO),
        datos,
        /* El mapa de zona se deduce de la posición, igual que en la ficha
           de pantalla: el slot dice dónde y el lado hacia qué banda. */
        slot: slotEntry?.slot.key ?? null,
        side: detectSide(normalize(player["POSICIÓN"])),
        portero: Boolean(stats?.portero),
        temporadas: stats?.temporadas ?? [],
        temporadaActual: statsDoc?.temporada,
        tags: parseTags(player.IMPACTO).tags.map((tag) => ({
          label: tag.short,
          tone: tag.tone,
        })),
        caracteristicas: textoUtil(player["CARACTERÍSTICAS"]),
        fortalezas: textoUtil(player.FORTALEZAS),
        debilidades: textoUtil(player.DEBILIDADES),
        observaciones: textoUtil(player.OBSERVACIONES),
        ficha: new URL(
          fichaRivalPath(player.NOMBRE_EQUIPO, playerKey(player)),
          window.location.origin,
        ).toString(),
        video: video ? enlaceAbrible(video) : "",
        enlaces,
      };
    },
    [statsDoc, once.doc],
  );

  /*
  | Montar el documento y descargarlo. Es lo mismo para las dos hojas —se
  | ordenan los jugadores, se resuelven sus fichas y se guarda—; lo único que
  | cambia es la variante, que es la que pone los rótulos y el nombre del
  | archivo. Devuelve si ha salido, para que quien lo llame cierre su pop-up.
  */
  /*
  | El documento que se está mirando antes de bajarlo.
  |
  | Los PDF del rival salían a ciegas: se pulsaba y se descargaba, y si una
  | ficha había salido mal había que abrir la carpeta para enterarse —con el
  | documento ya repartido—. Ahora el mismo montaje puede acabar en la pantalla
  | en vez de en Descargas, y desde ahí se baja si convence.
  */
  const [vistaPdf, setVistaPdf] = useState<{
    blob: Blob;
    nombre: string;
    titulo: string;
  } | null>(null);

  const exportaPdf = useCallback(
    async (
      variante: OncePdfVariante,
      filas: { player: RivalPlayer; estado: OncePdfEstado }[],
      modo: "descargar" | "ver" = "descargar",
    ) => {
      if (modo === "descargar") {
        /*
        | En segundo plano (08/11/2026), como las de ABP: se fotografían los
        | datos ahora y el PDF se monta y se baja aunque se cambie de pantalla.
        | El pop-up se cierra al momento; la píldora enseña el progreso.
        */
        const equipo = equipoDelOnce;
        const titulo =
          variante === "portero" ? `PDF para el portero · ${equipo}` : `PDF del once · ${equipo}`;

        if (descargaEnMarcha(titulo)) {
          toast.message("Ya se está preparando", { description: titulo });

          return true;
        }

        try {
          const fichas = [...filas]
            .sort((a, b) => ordenDelOnce(a.player, b.player))
            .map(({ player, estado }) => ({ player, ficha: fichaDePdf(player, estado) }));
          const plantilla = players.filter((p) => p.NOMBRE_EQUIPO === equipo);

          const datos = {
            equipo,
            escudo: escudoDe(equipo),
            jugadores: fichas.map(({ ficha }) => ficha),
            tema: theme,
            campo: once.doc.campo,
            variante,
          };

          encargaDescarga({
            titulo,
            vuelta: "/rivals",
            tarea: async ({ avanza }) => {
              avanza("Cruzando Wyscout y Opta…");

              datos.jugadores = await conDatosExtra(equipo, fichas, plantilla);

              avanza("Montando el PDF…");

              const { buildOncePdf } = await import("@/lib/rivals/once-pdf");

              const { doc, nombre } = await buildOncePdf(datos);
              const blob = doc.output("blob") as Blob;

              /*
              | El del once se guarda también como el último PDF de la plantilla
              | del rival: el informe del partido (Microciclos) lo adjunta solo.
              | Sin esperar: la descarga no depende de esto.
              */
              if (variante === "once") {
                void guardaDocumentoRival(equipo, "plantilla-pdf", blob, nombre).then((r) =>
                  r.ok
                    ? toast.message("Guardado para el informe del partido", { description: "Irá adjunto al informe completo desde Microciclos." })
                    : toast.message("No se ha guardado para el informe del partido", { description: r.motivo }),
                );
              }

              return { blob, nombre };
            },
          });

          return true;
        } catch (error) {
          console.error("Error preparando el PDF del rival:", error);

          toast.error("No se ha podido generar el PDF.");

          return false;
        }
      }

      setExportando(true);

      try {
        const jugadores: OncePdfPlayer[] = await conDatosExtra(
          equipoDelOnce,
          [...filas]
            .sort((a, b) => ordenDelOnce(a.player, b.player))
            .map(({ player, estado }) => ({ player, ficha: fichaDePdf(player, estado) })),
          players.filter((p) => p.NOMBRE_EQUIPO === equipoDelOnce),
        );

        const datos = {
          equipo: equipoDelOnce,
          /* El escudo firma el título de la portada: en una carpeta con los
             diecinueve documentos del grupo es lo que dice de quién es cada
             hoja de un vistazo. */
          escudo: escudoDe(equipoDelOnce),
          jugadores,
          tema: theme,
          /* Dónde ha dejado el entrenador a cada uno en el pop-up. */
          campo: once.doc.campo,
          variante,
        };

        const rotulo =
          variante === "portero"
            ? `Para el portero · ${equipoDelOnce}`
            : `Once probable · ${equipoDelOnce}`;

        /* La vista previa: el mismo motor, pero el documento se queda en
           memoria: `blob` es lo que el visor del navegador sabe abrir sin
           ninguna librería. */
        const { buildOncePdf } = await import("@/lib/rivals/once-pdf");

        const { doc, nombre } = await buildOncePdf(datos);

        setVistaPdf({ blob: doc.output("blob"), nombre, titulo: rotulo });

        return true;
      } catch (error) {
        console.error("Error exportando el PDF del rival:", error);

        toast.error("No se ha podido generar el PDF.");

        return false;
      } finally {
        setExportando(false);
      }
    },
    [equipoDelOnce, escudoDe, theme, once.doc, fichaDePdf, players],
  );

  const exportarOncePdf = useCallback(async () => {
    if (!marcados.length) return;

    if (await exportaPdf("once", marcados)) setPreparandoPdf(false);
  }, [marcados, exportaPdf]);

  /*
  | Previsualizar **no cierra el pop-up**: se mira el documento, se cierra el
  | visor y se sigue colocando el once. Cerrarlo obligaría a recolocar a los
  | once para cambiar una duda.
  */
  const verOncePdf = useCallback(async () => {
    if (!marcados.length) return;

    await exportaPdf("once", marcados, "ver");
  }, [marcados, exportaPdf]);

  /*
  |--------------------------------------------------------------------------
  | EL .PPTX DE DÍA DE PARTIDO
  |--------------------------------------------------------------------------
  | La plantilla entera colocada en el campo, con **cada jugador como una
  | imagen suelta de PowerPoint**: cuando se cruzan alineaciones se borra a los
  | que no salen y lo que queda es el once del rival, ya colocado.
  |
  | No pasa por pop-up como el PDF, y es a propósito: aquí no hay nada que
  | elegir —sale la plantilla entera, que es el punto— y el sitio donde se
  | decide quién juega es el propio PowerPoint, media hora antes del partido.
  */
  /*
  | La plantilla del rival con la ficha entera: cara, dorsal, pie, altura, peso
  | y los números de la temporada que manda.
  |
  | La comparten el campograma de día de partido y las dos hojas de campograma
  | del informe del rival, que llevan **la misma ficha** a propósito: el mismo
  | equipo no puede salir de dos maneras distintas en dos documentos de la
  | misma carpeta.
  */
  /*
  | Va sobre **la plantilla entera del equipo**, no sobre la lista filtrada.
  |
  | Los dos documentos que la usan dicen lo mismo en su botón: «la plantilla
  | entera colocada, para borrar a los que no salgan». Saliendo de
  | `pitchPlayers`, una búsqueda a medias —«zurdo», el nombre de uno— dejaba
  | fuera del PowerPoint a los que no coincidían, sin avisar; es el mismo
  | motivo por el que `marcados` y `plantillaDelOnce` no miran el filtro.
  |
  | Y de aquí sale además el reparto de claves con el que se propone el once,
  | así que un jugador que no esté aquí no podría proponerse.
  */
  const plantillaDelEquipo = useMemo(
    () =>
      /* También sin puesto escrito en la hoja (28/10/2026): va al centro del
         campo («otros») antes que faltar en la hoja de toda la plantilla. */
      players.filter(
        (player) => player.NOMBRE_EQUIPO === (pitchTeam || selectedTeam) && sigueEnPlantilla(player),
      ),
    [players, pitchTeam, selectedTeam],
  );

  const jugadoresPlantilla = useMemo<AlineacionJugador[]>(
    () =>
      plantillaDelEquipo.map((player) => {
        const stats = findStats(statsDoc, player);

        /* La temporada en curso, la misma que resalta la ficha. Estas cifras
           van a las hojas de plantilla y de once probable del informe y al
           campograma de día de partido, donde se pinta **una sola temporada y
           sin etiqueta**: si fuera la del año pasado, quien mire el documento
           daría por hecho que es la de ahora. */
        const season = highlightSeason(
          stats?.temporadas ?? [],
          statsDoc?.temporada,
        );

        return {
          clave: playerKey(player),
          dorsal: textoUtil(player.DORSAL),
          nombre: player["NOMBRE DEPORTIVO"] || player.JUGADOR || "Sin nombre",
          slot: getSlot(player["POSICIÓN"])?.slot.key ?? "otros",
          lado: detectSide(normalize(player["POSICIÓN"])) as -1 | 0 | 1,
          edad: textoUtil(player.EDAD),
          /* En bruto: el «1,84» contra «184» y el «DCHO» contra «Diestro» los
             resuelve el documento, que es el que sabe cómo se lee proyectado. */
          pie: textoUtil(player["PIE DOMINANTE"]),
          altura: textoUtil(player.ALTURA),
          peso: textoUtil(player.PESO),
          foto: fotoGrande(textoUtil(player.FOTO)),
          estado: textoUtil(player.ESTADO),
          portero: Boolean(stats?.portero),
          titular: season ? season.titular : null,
          goles: season?.goles ?? null,
          encajados: season?.encajados ?? null,
        };
      }),
    [plantillaDelEquipo, statsDoc],
  );

  /*
  | ¿SANCIONADO POR EL ÚLTIMO PARTIDO? (02/01/2027, analista): 5.ª amarilla o
  | roja en su último partido de liga (tarjetas del informe de rivales). Se
  | pinta en rojo en el campograma —esté o no en el once— hasta que se le marca
  | «Sancionado» en su ficha (o se le pone de titular/duda a propósito, que
  | sigue en rojo para que se note). Clave de jugador → aviso.
  */
  const sancionesUltimo = useMemo(() => {
    const avisos = new Map<string, SancionProbable>();
    const lista = sancionesDelUltimo(findInforme(informeDoc, pitchTeam));
    if (!lista.length) return avisos;
    const fichas = plantillaCampo.map((p) => ({ p, nombre: String(p["NOMBRE DEPORTIVO"] || p.JUGADOR || "").trim(), completo: String(p.JUGADOR ?? "").trim() }));
    for (const s of lista) {
      const deportivo = nombreDeRival(s.jugador, fichas.map(({ nombre, completo }) => ({ nombre, completo })));
      /* «Marcel Sgrò» de las tarjetas contra «MARCEL SGRÓ» de la hoja: primero el mismo nombre sin tildes ni mayúsculas (si no, un «MARCEL» a secas de la plantilla lo hacía ambiguo). */
      const plano = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
      const exacta = fichas.filter((f) => plano(f.nombre) === plano(s.jugador) || plano(f.completo) === plano(s.jugador));
      const directa = exacta.length ? exacta : fichas.filter((f) => f.nombre === deportivo || f.completo === s.jugador);
      const casan = directa.length ? directa : fichas.filter((f) => mismoNombreRival(f.nombre, s.jugador));
      /* Filas repetidas de la hoja (mismo nombre deportivo) son el mismo jugador: se marcan todas; dos nombres distintos es ambiguo y no se marca ninguno. */
      if (casan.length && new Set(casan.map((f) => plano(f.nombre))).size === 1) {
        for (const f of casan) avisos.set(playerKey(f.p), s);
      }
    }
    return avisos;
  }, [informeDoc, pitchTeam, plantillaCampo]);

  /* Lesionados, sancionados y bajas (02/01/2027) no entran en ningún once que se proponga. */
  const plantillaDisponible = useMemo(
    () => jugadoresPlantilla.filter((j) => !once.doc.ausencias?.[j.clave]),
    [jugadoresPlantilla, once.doc.ausencias],
  );

  /*
  |--------------------------------------------------------------------------
  | LO QUE EL RIVAL LLEVA HECHO ESTA TEMPORADA
  |--------------------------------------------------------------------------
  |
  | Con qué dibujo sale y en qué sitio juega cada uno, deducido de todas sus
  | alineaciones oficiales. Se calcula aquí, sobre el documento del informe, y
  | por eso **se pone al día solo**: en cuanto la pasada de la noche trae una
  | jornada nueva, el campograma la tiene en cuenta sin tocar nada.
  |
  | La cuenta está en `lib/rivals/posiciones-temporada.ts`.
  */
  const lecturaTemporada = useMemo(
    () =>
      pitchTeam
        ? leePosicionesDeLaTemporada(
            findInforme(informeDoc, pitchTeam),
            jugadoresPlantilla,
          )
        : LECTURA_VACIA,
    [informeDoc, pitchTeam, jugadoresPlantilla],
  );

  /*
  | Con qué dibujo se reparte la plantilla de este rival.
  |
  | Manda lo que haya elegido una persona: vive en el documento del once —es
  | una decisión de análisis sobre ese equipo, como quién sale de inicio— y
  | sigue puesto la semana que viene. Si nadie ha elegido, el que más repite el
  | rival; y si todavía no hay alineaciones suyas, el de siempre.
  */
  /*
  | 17/11/2026 (jueces de fútbol): el de partida es **el sistema más usado
  | según Wyscout** («4-3-3 en 7 de 12»), que lee el sistema de cada partido;
  | sin Wyscout, el que más repite en las alineaciones de BeSoccer.
  */
  const sistemaWyscout = useMemo(() => {
    const datos = pitchTeam === selectedTeam ? perfilesRival?.sistemas : undefined;
    /* El de la temporada, o el de sus últimos partidos si ha cambiado (29/12/2026). */
    const elegido = sistemaDeWyscout(datos);

    if (!elegido) return null;

    const dibujo = dibujoParecido(elegido.sistema);

    return dibujo ? { dibujo, sistema: elegido.sistema, veces: elegido.veces, de: elegido.de, reciente: elegido.reciente } : null;
  }, [perfilesRival, pitchTeam, selectedTeam]);

  const dibujoSuyo = sistemaWyscout?.dibujo ?? lecturaTemporada.dibujo;

  const dibujoDelEquipo =
    once.doc.dibujo || dibujoSuyo || DIBUJO_POR_DEFECTO;

  /*
  | UNA SOLA FUENTE EN EL AVISO (28/11/2026, jueces de estilo): en el
  | escritorio salía «Wyscout le da el 4-2-3-1 (9 de 13 · BeSoccer)» y en el
  | móvil «(11 de 13 · Wyscout)»: era el mismo aviso pintado antes y después
  | de que llegara Wyscout. Ahora el aviso espera a Wyscout (`perfilesListos`)
  | y nombra la fuente de la que sale de verdad.
  */
  const fuenteDelSistema = sistemaWyscout ? "Wyscout" : "BeSoccer";

  /* Cómo se dice de dónde sale su sistema: «7 de 12 · Wyscout» (o BeSoccer, si no hay Wyscout). */
  const baseDelSistema = !perfilesListos ? "" : sistemaWyscout
    ? sistemaWyscout.reciente
      ? `${sistemaWyscout.veces} de sus últimos ${sistemaWyscout.de} · Wyscout`
      : `${sistemaWyscout.veces} de ${sistemaWyscout.de} · Wyscout${sistemaWyscout.de < 15 ? ", tendencia" : ""}`
    : lecturaTemporada.dibujo
      ? `${lecturaTemporada.veces} de ${lecturaTemporada.alineaciones} · BeSoccer${lecturaTemporada.alineaciones < 15 ? ", tendencia" : ""}`
      : "";

  /*
  | EL ONCE QUE SE VE SIN NADIE MARCADO (20/11/2026, jueces): el campograma
  | decía «Once probable en 4-2-3-1» con «0 titulares de 25» y «Sin titulares
  | marcados» en cada línea. Sin once marcado a mano, se enseña el que propone
  | el motor (`sugiereOnce`, sus últimos onces) **sin escribirlo**: el contador,
  | las líneas, el reparto por hueco y «El once de un vistazo» leen de aquí. Al
  | tocar a alguien se deja puesto y se cambia como siempre.
  */
  /*
  | EL ONCE A MEDIAS (30/11/2026, jueces de fútbol): con 4 titulares marcados de
  | 11, el campograma decía «4 titulares de 25», tres líneas «Ninguno en el once
  | marcado» y «El once de un vistazo» salía de 4 defensas. Mientras falten
  | titulares, las vistas leen el once probable sugerido con los marcados
  | dentro (`fijos`) y lo dicen arriba; el documento del once no se toca.
  */
  const onceAMedias = onceResumen.titulares > 0 && onceResumen.titulares < ONCE_COMPLETO;

  const onceSugeridoVivo = useMemo(() => {
    if (!pitchTeam || pitchTeam !== selectedTeam || onceResumen.titulares >= ONCE_COMPLETO) return null;

    const informe = findInforme(informeDoc, pitchTeam);

    if (!informe || jugadoresPlantilla.length === 0) return null;

    return sugiereOnce(informe, plantillaDisponible, {
      dibujo: dibujoDelEquipo,
      sitios: lecturaTemporada.porJugador,
      fijos: onceResumen.titulares > 0 ? once.doc.titulares : [],
    });
  }, [pitchTeam, selectedTeam, onceResumen.titulares, once.doc.titulares, informeDoc, jugadoresPlantilla, plantillaDisponible, dibujoDelEquipo, lecturaTemporada.porJugador]);

  /* Mientras llegan el once guardado o el informe del rival: esqueleto, no avisos. */
  const onceSugeridoCargando =
    onceResumen.titulares === 0 && !onceSugeridoVivo && (once.status === "loading" || (!informeDoc && !informeFalta));

  const titularesVistos = useMemo(
    () =>
      onceSugeridoVivo
        ? [...onceSugeridoVivo.titulares, ...(onceAMedias ? once.doc.titulares.filter((clave) => !onceSugeridoVivo.titulares.includes(clave)) : [])]
        : once.doc.titulares,
    [once.doc.titulares, onceSugeridoVivo, onceAMedias],
  );

  const titularesVistosSet = useMemo(() => new Set(titularesVistos), [titularesVistos]);

  /*
  | Tocar a alguien con el once sugerido a la vista lo deja puesto primero
  | (como «Sugerir el once») y después cambia a ese jugador: si no, el primer
  | clic dejaba un once de uno y los otros diez desaparecían.
  */
  const ciclarOnceDe = useCallback(
    (player: RivalPlayer) =>
      player.NOMBRE_EQUIPO === pitchTeam
        ? () => {
            /* Con un once a medias no se propone nada: lo marcado a mano se queda como está y sólo cambia este. */
            if (onceSugeridoVivo && !onceAMedias) {
              once.proponer(onceSugeridoVivo.titulares, onceSugeridoVivo.campo, { dibujo: onceSugeridoVivo.dibujo });
            }

            once.ciclar(playerKey(player));
          }
        : undefined,
    [once, pitchTeam, onceSugeridoVivo, onceAMedias],
  );

  /* El estado que se pinta: el marcado y, si no hay ninguno, el sugerido como titular. */
  const onceVistoDe = useCallback(
    (player: RivalPlayer): OnceEstado => {
      const marcado = onceDe(player);

      if (marcado || !onceSugeridoVivo || player.NOMBRE_EQUIPO !== pitchTeam) return marcado;

      return titularesVistosSet.has(playerKey(player)) ? "titular" : null;
    },
    [onceDe, onceSugeridoVivo, pitchTeam, titularesVistosSet],
  );

  /*
  | QUIÉN SE PINTA EN EL CAMPOGRAMA (02/01/2027, analista): «sólo aparece en el
  | campograma si es duda o titular». Fuera, lesionado, sancionado y baja no
  | salen; se marcan desde su ficha o la lista. Sin ningún once (ni marcado ni
  | sugerido) el campo enseña la plantilla menos los ausentes, para que no
  | quede vacío y se pueda empezar a marcar desde él.
  */
  const pitchVisibles = useMemo(() => {
    const sinAusentes = pitchPlayers.filter((player) => !once.doc.ausencias?.[playerKey(player)]);
    /* El que viene de ver la 5.ª amarilla o la roja se ve (en rojo) hasta que se le marca sancionado. */
    const enElOnce = sinAusentes.filter((player) => onceVistoDe(player) || sancionesUltimo.has(playerKey(player)));

    return enElOnce.some((player) => onceVistoDe(player)) ? enElOnce : sinAusentes;
  }, [pitchPlayers, once.doc.ausencias, onceVistoDe, sancionesUltimo]);

  const dudasYSancionados = useMemo(
    () => [...once.doc.dudas, ...[...sancionesUltimo.keys()].filter((k) => !once.doc.ausencias?.[k] && !once.doc.dudas.includes(k))],
    [once.doc.dudas, once.doc.ausencias, sancionesUltimo],
  );

  const sancionDe = useCallback(
    (player: RivalPlayer) => (once.doc.ausencias?.[playerKey(player)] ? "" : sancionesUltimo.get(playerKey(player))?.texto ?? ""),
    [once.doc.ausencias, sancionesUltimo],
  );

  /*
  | Su base, junto al dibujo (20/11/2026, jueces): «4-2-3-1 · sus últimos 5
  | onces», el dato con el que el motor ha puesto a cada uno; y si el dibujo no
  | es el que más repite, el suyo con su cuenta, para no contradecir a Scout
  | Colectivo («4-3-3 en 7 de 12»).
  */
  const baseDelDibujo = useMemo(() => {
    const partes: string[] = [];

    if (onceSugeridoVivo) {
      const n = onceSugeridoVivo.alineaciones;
      const deSusOnces = `${n === 1 ? "su último once" : `sus últimos ${n} onces`}${onceSugeridoVivo.conAmistosos ? " (con pretemporada)" : ""}`;
      partes.push(
        onceResumen.titulares > 0
          ? `${onceResumen.titulares} de 11 marcados a mano; el resto, propuesto con ${deSusOnces}`
          : deSusOnces,
      );
    } else if (onceResumen.titulares > 0) {
      partes.push("marcado a mano");
    }

    /*
    | 15/12/2026 (jueces): el dibujo y su porqué ya no van aquí. Convivían el
    | sistema de Wyscout/Opta y el de BeSoccer («4-2-3-1 · 7 de 16») en dos
    | avisos; ahora lo dice una sola línea junto al selector (`porQueElDibujo`).
    */
    return partes.join(" · ");
  }, [onceSugeridoVivo, onceResumen.titulares]);

  /* Cuántos hay puestos a mano, contando sólo a los que siguen en la hoja. */
  const puestosAMano = useMemo(() => {
    const claves = new Set(plantillaCampo.map((player) => playerKey(player)));

    return Object.keys(once.doc.puestos ?? {}).filter((clave) =>
      claves.has(clave),
    ).length;
  }, [once.doc.puestos, plantillaCampo]);

  /*
  | Quién está colocado a mano en la banda contraria a la suya (21/10/2026).
  |
  | José Carlos es lateral izquierdo en la hoja y alguien lo dejó de lateral
  | derecho; al preparar los duelos por banda, un perfil cambiado se lee como
  | un dato erróneo (experto de fútbol). La colocación a mano manda —puede ser
  | lo que se ha visto en vídeo— pero se avisa en la barra y al sugerir el once.
  | Sólo cuenta la banda: un central de un lado o del otro no cambia la lectura.
  */
  const fueraDePerfil = useMemo(() => {
    const bloques = dibujoDeCampo(dibujoDelEquipo);
    const banda = (lado: number) => (lado < 0 ? "izquierda" : "derecha");

    return Object.entries(once.doc.puestos ?? {}).flatMap(([clave, bloqueClave]) => {
      const bloque = bloques.find((uno) => uno.key === bloqueClave);
      const jugador = jugadoresPlantilla.find((uno) => uno.clave === clave);

      if (!bloque || !jugador || !bloque.banda || bloque.lado === 0 || jugador.lado === 0) return [];
      if (bloque.lado === jugador.lado) return [];

      return [{ nombre: conTildes(jugador.nombre), suya: banda(jugador.lado), bloque: bloque.code }];
    });
  }, [dibujoDelEquipo, jugadoresPlantilla, once.doc.puestos]);

  /*
  | Un titular por hueco del dibujo (17/11/2026, jueces de fútbol). Los
  | titulares marcados se reparten entre los once bloques con la misma cuenta
  | que usan Duelos, el Plan y la pizarra (`asignaTitulares`, vía
  | `colocacionDelOnce`): nunca dos en el LD con el EI vacío. Lo que no encaja
  | —un once marcado a mano con dos laterales derechos y ningún extremo— se
  | dice en la barra con los huecos que quedan sin titular.
  */
  const titularesEnSuHueco = useMemo(() => {
    const bloques = dibujoDeCampo(dibujoDelEquipo);
    /* Con el once sugerido (nadie ha marcado), el suyo y en los huecos que le da el motor. */
    const titulares = titularesVistosSet;
    const fijadoDe = (clave: string) => once.doc.puestos?.[clave] ?? onceSugeridoVivo?.puestos[clave];
    const suyos = plantillaCampo.filter((player) => titulares.has(playerKey(player)));

    if (suyos.length === 0) return { asignados: {} as Record<string, string>, vacios: [] as string[], sobran: [] as string[], fuera: [] as { clave: string; nombre: string; hueco: string }[] };

    /*
    | 18/11/2026 (jueces): el once guardado se respeta entero. Quien no tiene
    | hueco natural en el dibujo va al hueco libre más cercano (`rellena`) y se
    | rotula «fuera de su sitio»: 11 titulares en 11 huecos, nunca «sin
    | titular en EI». Es la misma cuenta de `colocacionDelOnce` (Scout
    | individual, Duelos, Plan, pizarra).
    */
    const sitio = (player: RivalPlayer) => sitioDelJugador(player, lecturaTemporada.porJugador);
    const reparto = asignaTitulares(suyos, sitio, bloques, {
      fijado: (player) => fijadoDe(playerKey(player)),
      rellena: true,
    });

    const asignados: Record<string, string> = {};
    const fuera: { clave: string; nombre: string; hueco: string }[] = [];
    reparto.forEach((clave, player) => {
      asignados[playerKey(player)] = clave;

      const bloque = bloques.find((b) => b.key === clave);
      const { slot, lado } = sitio(player);

      if (bloque && once.doc.puestos?.[playerKey(player)] !== clave && fueraDeSuHueco(bloque, slot, lado)) {
        fuera.push({ clave: playerKey(player), nombre: conTildes(nombrePropio(String(player["NOMBRE DEPORTIVO"] || player.JUGADOR || "").trim())), hueco: bloque.code });
      }
    });

    const ocupados = new Set(Object.values(asignados));
    /* Sólo con el once entero tiene sentido decir qué hueco falta. */
    const vacios = suyos.length >= bloques.length ? bloques.filter((b) => !ocupados.has(b.key)).map((b) => b.code) : [];
    const sobran = suyos
      .filter((player) => !asignados[playerKey(player)])
      .map((player) => conTildes(String(player["NOMBRE DEPORTIVO"] || player.JUGADOR || "").trim()));

    return { asignados, vacios, sobran, fuera };
  }, [dibujoDelEquipo, titularesVistosSet, once.doc.puestos, onceSugeridoVivo, plantillaCampo, lecturaTemporada.porJugador]);

  /*
  | Arrastrar a alguien a otro puesto del campograma.
  |
  | Se guarda con el once —es lo mismo: análisis de este rival que hay que
  | recordar de una semana para otra— y manda sobre la hoja y sobre lo que se
  | lee de sus alineaciones. Con `bloque` a `null` se quita la marca, que es
  | lo que pasa al soltarlo donde ya iba solo.
  */
  const mueveDePuesto = useCallback(
    (player: RivalPlayer, bloque: string | null) => {
      if (player.NOMBRE_EQUIPO !== pitchTeam) return;

      const clave = playerKey(player);

      /*
      | 15/12/2026 (analista): «que el arrastre cause efecto en ese momento».
      | Un titular soltado en el puesto de otro titular se CAMBIA con él: el
      | otro pasa al puesto que deja libre. Antes, si el otro estaba fijado
      | (once sugerido o puesto a mano) se quedaba el hueco y el arrastrado
      | volvía a su sitio sin que se viera nada.
      */
      const desde = titularesEnSuHueco.asignados[clave];
      const otro = bloque && desde
        ? Object.entries(titularesEnSuHueco.asignados).find(([k, b]) => b === bloque && k !== clave)?.[0]
        : undefined;
      const otroJugador = otro ? plantillaCampo.find((p) => playerKey(p) === otro) : undefined;

      if (otro && desde) once.ponPuesto(otro, desde);

      once.ponPuesto(clave, bloque);

      /*
      | Un aviso corto: el bloque de destino puede estar pegado al de salida y
      | el salto de la ficha se ve poco. Además dice que ha quedado guardado,
      | que es lo que nadie puede adivinar mirando el campo.
      */
      const nombre = player["NOMBRE DEPORTIVO"] || player.JUGADOR || "El jugador";

      const donde = dibujoDeCampo(dibujoDelEquipo).find(
        (uno) => uno.key === bloque,
      );

      const deDonde = dibujoDeCampo(dibujoDelEquipo).find((uno) => uno.key === desde);
      const nombreOtro = otroJugador ? otroJugador["NOMBRE DEPORTIVO"] || otroJugador.JUGADOR : "";

      toast.success(
        bloque
          ? nombreOtro
            ? `${nombre} pasa a ${donde?.code ?? bloque} y ${nombreOtro} a ${deDonde?.code ?? desde}`
            : `${nombre} pasa a ${donde?.code ?? bloque}`
          : `${nombre} vuelve a su sitio`,
        {
          description: bloque
            ? "Puesto a mano: se queda así hasta que lo cambies."
            : "Vuelve a colocarse solo, con la hoja y sus alineaciones.",
        },
      );
    },
    [dibujoDelEquipo, once, pitchTeam, titularesEnSuHueco.asignados, plantillaCampo],
  );




  /*
  | Dónde está puesto cada uno del once probable, en tanto por uno del campo
  | vertical: lo mismo que ve el pop-up del PDF y lo que se lleva la hoja de
  | «once probable» del informe. Quien tenga sitio a mano se queda con el suyo.
  */
  const onceProbableSitios = useMemo(() => {
    const enCampo = campoJugadores.filter((jugador) => jugador.enCampo);

    if (enCampo.length === 0) return [];

    const sitios = reparteCampo(enCampo, once.doc.campo);

    return enCampo.flatMap((jugador) => {
      const sitio = sitios.get(jugador.clave);

      return sitio
        ? [
            {
              clave: jugador.clave,
              x: sitio.x,
              y: sitio.y,
              estado: jugador.estado,
            },
          ]
        : [];
    });
  }, [campoJugadores, once.doc.campo]);

  /*
  |--------------------------------------------------------------------------
  | EL ONCE QUE SE PROPONE
  |--------------------------------------------------------------------------
  | Hay diecinueve rivales y la semana tiene los días que tiene: al abrir un
  | equipo al que todavía no se había mirado no hay once marcado, así que la
  | hoja de «once probable» del informe no salía y el documento llegaba a la
  | charla sin ella.
  |
  | Aquí se propone uno con los onces que el rival viene sacando
  | (`lib/rivals/once-sugerido.ts`). No decide nada: lo escribe en el documento
  | del once **como si lo hubiera puesto una persona**, así que después se
  | cambia con un clic en la lista, se arrastra en el pop-up del PDF o se
  | sustituye entero. Lo que diga el cuerpo técnico manda.
  |
  | El informe no se pide al abrir la pantalla —trae la temporada entera de los
  | diecinueve equipos—, así que se baja aquí, en el clic.
  */
  const [sugiriendo, setSugiriendo] = useState(false);

  const proponeOnce = useCallback(
    async (informeDoc?: Awaited<ReturnType<typeof pideInforme>>) => {
      if (!equipoDelOnce) return null;

      const doc = informeDoc ?? (await pideInforme());

      const informe = findInforme(doc, equipoDelOnce);

      if (!informe) return null;

      /* Los once huecos del dibujo que se está viendo (el de Wyscout si nadie ha elegido otro). */
      return sugiereOnce(informe, plantillaDisponible, {
        dibujo: dibujoDelEquipo,
        sitios: equipoDelOnce === pitchTeam ? lecturaTemporada.porJugador : undefined,
      });
    },
    [equipoDelOnce, plantillaDisponible, pideInforme, dibujoDelEquipo, pitchTeam, lecturaTemporada],
  );

  const sugerirOnce = useCallback(async () => {
    if (!equipoDelOnce) return;

    setSugiriendo(true);

    try {
      const sugerido = await proponeOnce();

      if (!sugerido) {
        toast.error("No hay de dónde sacar el once de este equipo.", {
          description: "Hacen falta alineaciones de sus últimos partidos.",
        });

        return;
      }

      /* El dibujo va con el once: Duelos, el Plan y la pizarra lo leen del mismo documento. */
      once.proponer(sugerido.titulares, sugerido.campo, { dibujo: sugerido.dibujo });

      /* Quien siga colocado a mano en la otra banda se dice aquí también:
         el once nuevo hereda esas colocaciones. */
      const titulares = new Set(sugerido.titulares);
      const avisoBanda = fueraDePerfil.filter((uno) =>
        jugadoresPlantilla.some((j) => conTildes(j.nombre) === uno.nombre && titulares.has(j.clave)),
      );

      toast.success(`Once probable propuesto · ${explicaSugerencia(sugerido)}`, {
        description: [
          sugerido.sinFicha.length > 0 ? `Sin ficha: ${sugerido.sinFicha.join(", ")}` : "",
          avisoBanda.length > 0
            ? `Ojo: ${avisoBanda.map((uno) => `${uno.nombre} va de ${uno.bloque} (colocado a mano; su banda es la ${uno.suya})`).join(" · ")}`
            : "",
        ]
          .filter(Boolean)
          .join(" · ") || "Cámbialo pulsando a cualquiera de la lista.",
      });
    } catch (error) {
      console.error("Error proponiendo el once del rival:", error);

      toast.error("No se ha podido proponer el once.");
    } finally {
      setSugiriendo(false);
    }
  }, [equipoDelOnce, fueraDePerfil, jugadoresPlantilla, once, proponeOnce]);

  const tituloAlineacion = `PowerPoint de día de partido · ${equipoDelOnce}`;
  const alineacionEnMarcha = useDescargaEnMarcha(tituloAlineacion);

  const exportarAlineacionPptx = useCallback(() => {
    if (!plantillaCampo.length) return;

    if (descargaEnMarcha(tituloAlineacion)) {
      toast.message("Ya se está preparando", { description: tituloAlineacion });

      return;
    }

    /* En segundo plano (08/11/2026): los datos se fotografían ahora; las
       fotos y el montaje siguen aunque se cambie de pantalla. */
    const datos = {
      equipo: equipoDelOnce,
      escudo: escudoDe(equipoDelOnce),
      temporada: temporadaCorta(statsDoc?.temporada),
      jugadores: jugadoresPlantilla,
      /* El mismo dibujo que se está viendo en la pantalla: el documento se
         lleva a la reunión lo que ya se ha mirado. */
      dibujo: dibujoDelEquipo,
    };

    encargaDescarga({
      titulo: tituloAlineacion,
      vuelta: "/rivals",
      tarea: async ({ avanza }) => {
        const { pptxAlineacion } = await import("@/lib/rivals/alineacion-ppt");

        return pptxAlineacion(datos, avanza);
      },
    });
  }, [
    tituloAlineacion,
    plantillaCampo,
    jugadoresPlantilla,
    statsDoc,
    equipoDelOnce,
    escudoDe,
    dibujoDelEquipo,
  ]);

  /*
  |--------------------------------------------------------------------------
  | EL INFORME DEL RIVAL (.pptx)
  |--------------------------------------------------------------------------
  | Las diez diapositivas de `public/INFORME RIVAL.pptx` —clasificación,
  | resultados con sus goleadores, estadísticas, entrenador, estadio y las
  | últimas alineaciones— montadas con lo que `scripts/rivals-informe.mjs` baja
  | de BeSoccer. Lo dibuja `lib/rivals/informe-ppt.ts`.
  |
  | Aquí sólo se resuelve **de qué partido se habla**: la jornada en la que
  | toca este rival y si se juega en su campo, que es lo que decide qué tabla
  | de la clasificación se destaca. Sale del calendario de la hoja, el mismo
  | que ordena la fila de equipos.
  |
  | **Sí pasa por pop-up**, al revés que el campograma. No para elegir datos
  | —eso lo decide el calendario—, sino para dar el último repaso al documento:
  | el informe se monta en piezas sueltas y en `InformePptEditor` se mueven, se
  | replican y se borran antes de exportar. Lo que salga de ahí es lo que se
  | escribe en el `.pptx`, con cada pieza como objeto propio de PowerPoint.
  */
  const [hojasInforme, setHojasInforme] = useState<HojaInforme[] | null>(null);

  const [datosInforme, setDatosInforme] = useState<InformeData | null>(null);

  /*
  |--------------------------------------------------------------------------
  | QUÉ PARTIDOS SE LLEVAN LAS HOJAS DE PARTIDOS (LAS 9 Y 10)
  |--------------------------------------------------------------------------
  |
  | Antes iban siempre los seis últimos onces bajados y salían tres hojas. En
  | agosto eso son dos hojas de amistosos y el partido que de verdad se estudia
  | queda en la tercera, así que ahora se eligen: un pop-up con los partidos
  | que tienen alineación bajada, cuatro marcados de casa —los últimos de
  | liga— y dos por diapositiva.
  |
  | Se guarda el documento entero de BeSoccer al abrir el pop-up para no
  | volver a bajarlo al aceptar: son los diecinueve equipos de la temporada.
  */
  const [eleccionInforme, setEleccionInforme] = useState<{
    doc: Awaited<ReturnType<typeof pideInforme>>;
    informe: InformeEquipo;
    partidos: PartidoElegible[];
    porDefecto: string[];
  } | null>(null);

  const [partidosInforme, setPartidosInforme] = useState<string[]>([]);

  /*
  | Qué partidos se eligieron la última vez para este rival.
  |
  | No se guardaba: cada semana había que rehacer la elección de memoria. Va
  | en su propio documento y no con los retoques del editor —que tiene el suyo
  | abierto mientras se trabaja dentro— porque dos `useRemoteDoc` sobre la
  | misma clave se pisan al guardar.
  */
  const partidosElegidosDoc = useRemoteDoc<PartidosElegidosDoc>({
    key: PARTIDOS_ELEGIDOS_KEY,
    kind: "rivals",
    fallback: PARTIDOS_ELEGIDOS_VACIO,
  });

  /** Marca unos partidos y los recuerda para la próxima vez. */
  const eligePartidos = useCallback(
    (ids: string[]) => {
      setPartidosInforme(ids);

      if (!selectedTeam) return;

      partidosElegidosDoc.setValue((previo) => ({
        ...previo,
        porEquipo: {
          ...previo.porEquipo,
          [selectedTeam]: { ids, actualizado: new Date().toISOString() },
        },
      }));
    },
    [partidosElegidosDoc, selectedTeam],
  );

  /* El equipo que se está mirando AHORA, para lo que vuelve de un `await`. */
  const equipoVivo = useRef(selectedTeam);

  useEffect(() => {
    equipoVivo.current = selectedTeam;
  }, [selectedTeam]);

  const abrirInforme = useCallback(async () => {
    if (!selectedTeam) return;

    const equipo = selectedTeam;

    setExportando(true);

    try {
      const doc = await pideInforme();

      /* El documento entero tarda: si mientras tanto se ha cambiado de
         equipo, el pop-up salía con los partidos del de antes bajo el nombre
         del nuevo, y la elección se guardaba en el que no era (19/10/2026). */
      if (equipoVivo.current !== equipo) return;

      const informe = findInforme(doc, selectedTeam);

      if (!informe) {
        toast.error("Todavía no hay informe de este equipo.");

        return;
      }

      /* Elegibles son los que tienen alineación: sin ella no hay campograma
         que dibujar y la hoja saldría vacía. */
      const { partidos, marcados } = partidosElegiblesDe(informe);

      setEleccionInforme({ doc, informe, partidos, porDefecto: marcados });

      /* Lo que se eligió la última vez para este rival manda sobre la
         propuesta; si aquellos partidos ya no están bajados, se cae solo. */
      setPartidosInforme(
        eleccionGuardada(
          partidosElegidosDoc.value,
          selectedTeam,
          partidos.map((uno) => uno.id),
          marcados,
          partidos.length,
        ),
      );
    } catch (error) {
      console.error("Error pidiendo el informe del rival:", error);

      toast.error(
        error instanceof Error
          ? error.message
          : "No se ha podido cargar el informe.",
      );
    } finally {
      setExportando(false);
    }
  }, [selectedTeam, pideInforme, partidosElegidosDoc.value]);

  /**
   * Los datos del informe del rival para unos partidos: lo que se monta al
   * aceptar el pop-up, y lo mismo que monta la pantalla incrustada sin él.
   */
  const armaDatosInforme = useCallback(
    async (
      doc: Awaited<ReturnType<typeof pideInforme>>,
      informe: InformeEquipo,
      elegidos: string[],
    ): Promise<InformeData> => {
    const partido = enfrentamientoDe(ordenRivales, selectedTeam);

    /*
    | La hoja de «once probable» tiene que salir **en todos** los informes.
    | Si el cuerpo técnico no ha marcado a nadie todavía —diecinueve
    | rivales y una semana— se propone uno con los onces que el rival viene
    | sacando, y se dice en la propia hoja que es una propuesta. Marcarlo a
    | mano en la pantalla lo sustituye siempre.
    */
    let sugerido: OnceSugerido | null = null;

    if (onceProbableSitios.length === 0) {
      sugerido = await proponeOnce(doc);
    }

    const onceProbable = sugerido
      ? sugerido.titulares.flatMap((clave) => {
          const pos = sugerido!.campo[clave];

          return pos
            ? [{ clave, x: pos.x, y: pos.y, estado: "titular" as const }]
            : [];
        })
      : onceProbableSitios;

    const data: InformeData = {
      informe,
      jornada: partido?.jornada ?? "",
      fecha: partido?.fecha ?? "",
      /* `local` de la hoja es **nuestro** campo: en su campo es lo
         contrario. Sin calendario se asume fuera, que es cuando el informe
         se mira con más detalle. */
      enSuCampo: partido ? !partido.local : true,
      temporada: temporadaCorta(doc?.temporada),
      competicion: doc?.competicion ?? "",
      /* Las dos hojas de campograma salen de la hoja RIVALES y del once
         que ha colocado el cuerpo técnico, no de BeSoccer. */
      plantilla: jugadoresPlantilla,
      dibujo: dibujoDelEquipo,
      onceProbable,
      /* Para que la hoja lo diga: un once propuesto no es el del míster. */
      onceSugerido: sugerido
        ? { motivo: explicaSugerencia(sugerido) }
        : undefined,
      /* Y los partidos que se han marcado en el pop-up: dos por hoja. */
      partidosElegidos: elegidos,
      /*
      | El reparto de goles: SÓLO lo que ha escrito el analista.
      |
      | Hasta el 15/09/2026 se le mezclaba la propuesta de Wyscout, y la
      | diapositiva enseñaba como dato un reparto que, con dos o tres
      | partidos por rival, no lo es. La propuesta sigue en el pop-up como
      | sugerencia y entra aquí sólo si el analista la da por buena; lo que
      | quede en blanco sale punteado y los penaltis y las propias los pinta
      | la hoja con lo que cuenta el marcador.
      */
      tipologia: await leeTipologia(equipoDelOnce),
      /* Y lo que le hace distinto contra la categoría entera, que sale de
         los informes de Wyscout y lo calcula el servidor. Si no hay dato
         —o el endpoint falla—, el informe se monta sin esas dos hojas. */
      destacados: await traeDestacadosRival(
        informe.nombreLargo || informe.nombre,
      ),
    };

      return data;
    },
    [
      dibujoDelEquipo,
      selectedTeam,
      equipoDelOnce,
      ordenRivales,
      proponeOnce,
      jugadoresPlantilla,
      onceProbableSitios,
    ],
  );

  const montarInforme = useCallback(
    async (elegidos: string[]) => {
      if (!eleccionInforme || !selectedTeam) return;

      const { doc, informe } = eleccionInforme;

      setExportando(true);

      try {
        const data = await armaDatosInforme(doc, informe, elegidos);

        const { construyeHojasInforme } = await import(
          "@/lib/rivals/informe-ppt"
        );

        const hojas = await construyeHojasInforme(data);

        setDatosInforme(data);
        setHojasInforme(hojas);
        setEleccionInforme(null);
      } catch (error) {
        console.error("Error montando el informe del rival:", error);

        toast.error(
          error instanceof Error
            ? error.message
            : "No se ha podido generar el informe.",
        );
      } finally {
        setExportando(false);
      }
    },
    [eleccionInforme, selectedTeam, armaDatosInforme],
  );

  /*
  |--------------------------------------------------------------------------
  | INCRUSTADA: LOS DOS DOCUMENTOS PARA EL INFORME DEL PARTIDO
  |--------------------------------------------------------------------------
  */
  const incrustado = useSyncExternalStore(
    seSabraAlLlegar,
    parametroIncrustado,
    sinParametro,
  );

  const documentosEntregados = useRef(false);

  const entregaDocumentos = useCallback((mensaje: MensajeDocumentosRival) => {
    if (documentosEntregados.current) return;

    documentosEntregados.current = true;

    if (window.parent !== window) {
      window.parent.postMessage(mensaje, window.location.origin);

      return;
    }

    /*
    | Abierta en una pestaña propia (el informe del partido la abre así para
    | que montar el PPT no congele su página): se contesta por un canal del
    | mismo origen y la pestaña se cierra sola.
    */
    try {
      const canal = new BroadcastChannel("rival-documentos");

      canal.postMessage(mensaje);
      canal.close();
    } catch {
      /* Sin BroadcastChannel no hay a quién contestar. */
    }

    window.setTimeout(() => window.close(), 400);
  }, []);

  /**
   * Monta y guarda el PDF de la plantilla y el PPT del rival, sin pop-ups.
   *
   * - PDF: el once marcado (titulares y dudas). Si nadie lo ha marcado, el que
   *   propone `sugiereOnce` con sus últimos onces, como hace el informe.
   * - PPT: los partidos que se eligieron la última vez para este rival o, si
   *   no, los cuatro últimos de liga; con los retoques guardados del editor.
   */
  const generaDocumentos = useCallback(async (): Promise<MensajeDocumentosRival> => {
    const equipo = selectedTeam;

    if (!equipo || !players.some((player) => player.NOMBRE_EQUIPO === equipo)) {
      return {
        tipo: "rival-documentos",
        equipo,
        ok: false,
        error: `No encuentro la plantilla de «${equipo || "?"}» en Ficha del rival.`,
      };
    }

    const avisos: string[] = [];

    const docs: { tipo: TipoDocumentoRival; nombre: string; url: string; tamano: number }[] = [];

    let sinSesion = "";

    const guarda = async (tipo: TipoDocumentoRival, blob: Blob, nombre: string) => {
      const r = await guardaDocumentoRival(equipo, tipo, blob, nombre);

      if (r.ok) {
        docs.push({ tipo, nombre, url: r.doc.url, tamano: r.doc.tamano });
      } else {
        if (/cuenta del cuerpo técnico/i.test(r.motivo)) sinSesion = r.motivo;

        avisos.push(`${tipo === "plantilla-pdf" ? "PDF de la plantilla" : "Informe del rival (PPT)"}: ${r.motivo}`);
      }
    };

    const doc = await pideInforme();

    const informe = findInforme(doc, equipo);

    /* ---------------- el PDF de la plantilla ---------------- */

    try {
      let filas = marcados;

      let campo = once.doc.campo;

      if (!filas.some((fila) => fila.estado === "titular")) {
        const sugerido = informe ? sugiereOnce(informe, jugadoresPlantilla, { dibujo: dibujoDelEquipo }) : null;

        if (sugerido?.titulares.length) {
          const titulares = new Set(sugerido.titulares);

          filas = players
            .filter((player) => player.NOMBRE_EQUIPO === equipo && titulares.has(playerKey(player)))
            .map((player) => ({ player, estado: "titular" as const }));

          campo = sugerido.campo;

          avisos.push(`PDF de la plantilla: nadie ha marcado el once; va el propuesto con sus últimos onces (${explicaSugerencia(sugerido)}).`);
        }
      }

      if (filas.length === 0) {
        avisos.push("PDF de la plantilla: no hay once marcado ni alineaciones de donde proponerlo.");
      } else {
        const jugadores: OncePdfPlayer[] = await conDatosExtra(
          equipo,
          [...filas]
            .sort((a, b) => ordenDelOnce(a.player, b.player))
            .map(({ player, estado }) => ({ player, ficha: fichaDePdf(player, estado) })),
          players.filter((p) => p.NOMBRE_EQUIPO === equipo),
        );

        const { buildOncePdf } = await import("@/lib/rivals/once-pdf");

        const { doc: pdf, nombre } = await buildOncePdf({
          equipo,
          escudo: escudoDe(equipo),
          jugadores,
          tema: theme,
          campo,
          variante: "once",
        });

        await guarda("plantilla-pdf", pdf.output("blob") as Blob, nombre);
      }
    } catch (error) {
      console.error("[incrustada] PDF de la plantilla", error);

      avisos.push(`PDF de la plantilla: ${error instanceof Error ? error.message : "no se ha podido montar"}.`);
    }

    /* ---------------- el PPT del rival ---------------- */

    if (!informe) {
      avisos.push("Informe del rival (PPT): todavía no hay informe de este equipo.");
    } else if (!sinSesion) {
      try {
        const { partidos, marcados: porDefecto } = partidosElegiblesDe(informe);

        const elegidos = eleccionGuardada(
          partidosElegidosDoc.value,
          equipo,
          partidos.map((uno) => uno.id),
          porDefecto,
          partidos.length,
        );

        const data = await armaDatosInforme(doc, informe, elegidos);

        const { construyeHojasInforme, pptxHojasInforme, piezaDeTexto } = await import("@/lib/rivals/informe-ppt");

        const { aplicaAjustes, AJUSTES_INFORME_KEY } = await import("@/lib/rivals/informe-ajustes");

        /* Los retoques que se dejaron en el editor, como al abrirlo. */
        const ajustes = (await fetch(`/api/docs?key=${encodeURIComponent(AJUSTES_INFORME_KEY)}`, { cache: "no-store" })
          .then((r) => r.json())
          .catch(() => null)) as { data?: { porEquipo?: Record<string, { porHoja?: Parameters<typeof aplicaAjustes>[1] }> } } | null;

        const hojas = await aplicaAjustes(
          await construyeHojasInforme(data),
          ajustes?.data?.porEquipo?.[equipo]?.porHoja,
          piezaDeTexto,
        );

        const { blob, nombre } = await pptxHojasInforme(hojas, data);

        await guarda("informe-pptx", blob, nombre);
      } catch (error) {
        console.error("[incrustada] PPT del rival", error);

        avisos.push(`Informe del rival (PPT): ${error instanceof Error ? error.message : "no se ha podido montar"}.`);
      }
    }

    if (docs.length === 0) {
      return {
        tipo: "rival-documentos",
        equipo,
        ok: false,
        error: sinSesion || avisos.join(" ") || "No se ha podido montar ningún documento.",
      };
    }

    return { tipo: "rival-documentos", equipo, ok: true, docs, avisos };
  }, [
    selectedTeam,
    players,
    pideInforme,
    marcados,
    once.doc.campo,
    jugadoresPlantilla,
    fichaDePdf,
    escudoDe,
    theme,
    partidosElegidosDoc.value,
    armaDatosInforme,
    dibujoDelEquipo,
  ]);

  /* Si algo se queda colgado, se dice: el informe del partido no espera para siempre. */
  useEffect(() => {
    if (incrustado !== "documentos") return;

    const reloj = window.setTimeout(() => {
      entregaDocumentos({
        tipo: "rival-documentos",
        equipo: selectedTeam,
        ok: false,
        error: "Ficha del rival no ha terminado a tiempo.",
      });
    }, 120_000);

    return () => window.clearTimeout(reloj);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incrustado, entregaDocumentos]);

  const documentosEmpezados = useRef(false);

  /* Cuando está todo cargado, una sola vez. */
  useEffect(() => {
    if (incrustado !== "documentos" || documentosEmpezados.current) return;

    if (loadError) {
      documentosEmpezados.current = true;

      entregaDocumentos({ tipo: "rival-documentos", equipo: selectedTeam, ok: false, error: loadError });

      return;
    }

    if (
      loading ||
      statsLoading ||
      once.status === "loading" ||
      partidosElegidosDoc.status === "loading" ||
      (!informeDoc && !informeFalta)
    ) {
      return;
    }

    documentosEmpezados.current = true;

    void generaDocumentos()
      .then(entregaDocumentos)
      .catch((error) =>
        entregaDocumentos({
          tipo: "rival-documentos",
          equipo: selectedTeam,
          ok: false,
          error: error instanceof Error ? error.message : "No se han podido montar los documentos.",
        }),
      );
  }, [
    incrustado,
    loadError,
    loading,
    statsLoading,
    once.status,
    partidosElegidosDoc.status,
    informeDoc,
    informeFalta,
    generaDocumentos,
    entregaDocumentos,
    selectedTeam,
  ]);

  /**
   * Lo que sale del editor: las hojas ya retocadas, al `.pptx`.
   *
   * En segundo plano (08/11/2026): las hojas y los datos se fotografían al
   * pulsar, el editor se cierra al momento (sus retoques ya están guardados
   * en su documento) y el PowerPoint se monta y se baja aunque se cambie de
   * pantalla.
   */
  const exportarInformeEditado = useCallback(
    (hojas: HojaInforme[]) => {
      if (!datosInforme) return;

      const equipo = equipoDelOnce;
      const titulo = `Informe del rival · ${equipo}`;

      if (descargaEnMarcha(titulo)) {
        toast.message("Ya se está preparando", { description: titulo });

        return;
      }

      const datos = datosInforme;

      encargaDescarga({
        titulo,
        vuelta: "/rivals",
        tarea: async ({ avanza }) => {
          avanza(`Montando ${hojas.length} diapositivas…`);

          const { pptxHojasInforme } = await import("@/lib/rivals/informe-ppt");

          const { blob, nombre } = await pptxHojasInforme(hojas, datos);

          /* Y se guarda como el último informe del rival, para el del partido. */
          void guardaDocumentoRival(equipo, "informe-pptx", blob, nombre).then((r) =>
            r.ok
              ? toast.message("Guardado para el informe del partido", { description: "Irá adjunto al informe completo desde Microciclos." })
              : toast.message("No se ha guardado para el informe del partido", { description: r.motivo }),
          );

          return { blob, nombre };
        },
      });

      setHojasInforme(null);
    },
    [datosInforme, equipoDelOnce],
  );

  /*
  |--------------------------------------------------------------------------
  | PDF PARA EL PORTERO
  |--------------------------------------------------------------------------
  | El mismo documento que el del once —portada, campo, fichas y saltos
  | internos—, pero con los jugadores que el portero tiene que llevarse
  | estudiados en vez de con el equipo entero. Lo dibuja el mismo módulo, con
  | otra variante (`lib/rivals/once-pdf.ts`).
  |
  | Se elige entre los que están marcados en el once, que es de donde sale
  | todo este flujo: quien no está ni de titular ni de duda no tiene ficha que
  | llevarse. Vienen marcados de casa los extremos, los delanteros y las
  | medias puntas, y desde el pop-up se quita o se añade a quien haga falta.
  */

  const [preparandoPortero, setPreparandoPortero] = useState(false);

  /*
  | Lo elegido a mano, con el equipo al que pertenece: cambiar de rival deja
  | la elección sin sentido —son otras claves— y guardar de quién era es lo
  | que la caduca sola, sin un efecto que la vacíe.
  |
  | Mientras no se haya tocado nada vale `null` y mandan los de siempre.
  */
  const [elegidosPortero, setElegidosPortero] = useState<{
    equipo: string;
    claves: string[];
  } | null>(null);

  const porteroElegidos =
    elegidosPortero && elegidosPortero.equipo === equipoDelOnce
      ? elegidosPortero.claves
      : null;

  /*
  | De quién se elige.
  |
  | Lo normal es que sean los del once probable, que es de donde sale este
  | flujo. Pero el botón está para todos los equipos —no sólo para el que se
  | está preparando—, y en un rival sin once marcado la lista salía vacía y el
  | pop-up no servía para nada: entonces se ofrece la plantilla entera.
  */
  const sinOnceMarcado = marcados.length === 0;

  const fuentePortero = useMemo(() => {
    if (!sinOnceMarcado) return marcados;

    if (!equipoDelOnce) return [];

    return players
      .filter(
        (player) =>
          player.NOMBRE_EQUIPO === equipoDelOnce &&
          Boolean(
            textoUtil(player["NOMBRE DEPORTIVO"]) || textoUtil(player.JUGADOR),
          ),
      )
      .map((player) => ({ player, estado: "titular" as OncePdfEstado }));
  }, [equipoDelOnce, marcados, players, sinOnceMarcado]);

  const candidatosPortero = useMemo<PorteroCandidato[]>(
    () =>
      [...fuentePortero]
        .sort((a, b) => ordenDelOnce(a.player, b.player))
        .map(({ player, estado }) => {
          const slotEntry = getSlot(player["POSICIÓN"]);

          return {
            ...fichaDeCampo(player),
            grupo: slotEntry?.line.title ?? "SIN POSICIÓN",
            estado,
          };
        }),
    [fuentePortero],
  );

  const porteroPorDefecto = useMemo(
    () =>
      candidatosPortero
        .filter((candidato) => {
          const clave = getSlot(candidato.posicion)?.slot.key;

          return Boolean(clave && SLOTS_DEL_PORTERO.has(clave));
        })
        .map((candidato) => candidato.clave),
    [candidatosPortero],
  );

  const exportarPorteroPdf = useCallback(
    async (claves: string[]) => {
      const elegidos = new Set(claves);

      const filas = fuentePortero.filter(({ player }) =>
        elegidos.has(playerKey(player)),
      );

      if (!filas.length) return;

      if (await exportaPdf("portero", filas)) setPreparandoPortero(false);
    },
    [fuentePortero, exportaPdf],
  );

  const verPorteroPdf = useCallback(
    async (claves: string[]) => {
      const elegidos = new Set(claves);

      const filas = fuentePortero.filter(({ player }) =>
        elegidos.has(playerKey(player)),
      );

      if (!filas.length) return;

      await exportaPdf("portero", filas, "ver");
    },
    [fuentePortero, exportaPdf],
  );


  /*
  |--------------------------------------------------------------------------
  | PORTADA DEL JUGADOR
  |--------------------------------------------------------------------------
  | La diapositiva que abre un análisis individual: escudo del rival, cara del
  | jugador y "ANÁLISIS INDIVIDUAL" a toda página, con los números de la
  | temporada que manda. La dibuja `lib/rivals/portada.ts`; aquí sólo se
  | resuelve con qué datos.
  |
  | La descarga no sale de la ficha sino del botón flotante de exportar, junto
  | al PNG y a los dos PDF: es el mismo gesto —«llévame esto»— y no tenía
  | sentido repartirlo en dos sitios de la pantalla. Como ese botón vive en el
  | layout y no sabe qué hay debajo, la portada se le **ofrece** mientras la
  | ficha está abierta (`lib/rivals/portada-slot.ts`).
  */
  const datosPortada = useMemo<PortadaData | null>(() => {
    if (!editForm || isCreating) return null;

    const stats = findStats(statsDoc, editForm);

    /* La temporada en curso, la misma que resalta la ficha y la que rotula
       la portada. */
    const season = highlightSeason(
      stats?.temporadas ?? [],
      statsDoc?.temporada,
    );

    return {
      equipo: textoUtil(editForm.NOMBRE_EQUIPO),
      escudo: escudoDe(editForm),
      temporada: temporadaCorta(statsDoc?.temporada),
      nombre:
        editForm["NOMBRE DEPORTIVO"] || editForm.JUGADOR || "Sin nombre",
      nombreCompleto: textoUtil(editForm.JUGADOR),
      posicion: textoUtil(editForm["POSICIÓN"]),
      pieDominante: textoUtil(editForm["PIE DOMINANTE"]),
      /* En bruto: las unidades y el «1,84» contra «184» los resuelve la
         portada, que es la que sabe cómo se lee proyectado. */
      altura: textoUtil(editForm.ALTURA),
      edad: textoUtil(editForm.EDAD),
      peso: textoUtil(editForm.PESO),
      dorsal: textoUtil(editForm.DORSAL),
      foto: fotoGrande(textoUtil(editForm.FOTO)),
      contexto: season
        ? [season.temporada, season.equipos.join(" / ")]
            .filter(Boolean)
            .join(" · ")
        : undefined,
      metricas: season
        ? metricasDeTemporada(season, Boolean(stats?.portero))
        : undefined,
    };
  }, [editForm, isCreating, statsDoc, escudoDe]);

  /*
  | Los datos van por referencia y no dentro de lo que se ofrece: el objeto se
  | rehace con cada tecla que se escribe en la ficha, y registrarlo cada vez
  | obligaría a repintar el menú del botón flotante mientras se teclea. Lo que
  | se ofrece sólo cambia al cambiar de jugador.
  */
  const portadaRef = useRef<PortadaData | null>(null);

  useEffect(() => {
    portadaRef.current = datosPortada;
  }, [datosPortada]);

  const etiquetaPortada = datosPortada
    ? [datosPortada.nombre, datosPortada.equipo].filter(Boolean).join(" · ")
    : "";

  useEffect(() => {
    if (!etiquetaPortada) {
      ofrecePortada(null);

      return;
    }

    ofrecePortada({
      etiqueta: etiquetaPortada,
      exportar: (formato) => {
        const data = portadaRef.current;

        if (!data) throw new Error("Ya no hay ninguna ficha abierta.");

        return formato === "png"
          ? exportPortadaPng(data)
          : exportPortadaPdf(data);
      },
      /* Para las descargas en segundo plano: los datos se leen ya, al pedirla. */
      genera: (formato) => {
        const data = portadaRef.current;

        if (!data) return Promise.reject(new Error("Ya no hay ninguna ficha abierta."));

        return formato === "png" ? portadaPng(data) : portadaPdf(data);
      },
    });

    return () => {
      ofrecePortada(null);
    };
  }, [etiquetaPortada]);

  /*
  |--------------------------------------------------------------------------
  | AGRUPACIÓN POR LÍNEAS
  |--------------------------------------------------------------------------
  */

  const lines = useMemo(() => {
    return LINE_DEFINITIONS.map((line) => {
      const linePlayers = listPlayers
        .filter((player) => getLine(player["POSICIÓN"])?.key === line.key)
        .sort((a, b) => {
          const rankA = positionRank(a["POSICIÓN"]);
          const rankB = positionRank(b["POSICIÓN"]);

          if (rankA !== rankB) return rankA - rankB;

          return (Number(a.DORSAL) || 999) - (Number(b.DORSAL) || 999);
        });

      /* Subgrupos por posición concreta, en el orden de los slots. */
      const groups = line.slots
        .map((slot) => ({
          slot,
          players: linePlayers.filter(
            (player) => getSlot(player["POSICIÓN"])?.slot.key === slot.key,
          ),
        }))
        .filter((group) => group.players.length > 0);

      return { ...line, players: linePlayers, groups };
    });
  }, [listPlayers]);

  /* Jugadores cuya posición no encaja en ninguna línea conocida. */
  const unclassified = useMemo(() => {
    return listPlayers.filter((player) => !getLine(player["POSICIÓN"]));
  }, [listPlayers]);

  /*
  |--------------------------------------------------------------------------
  | ABRIR / CERRAR JUGADOR
  |--------------------------------------------------------------------------
  */

  const createEmptyPlayer = useCallback((): RivalPlayer => {
    const empty = {
      ID_JUGADOR: "",
      ID_EQUIPO: "",
      NOMBRE_EQUIPO: selectedTeam,
    } as RivalPlayer;

    EMPTY_PLAYER_KEYS.forEach((key) => {
      (empty as Record<string, unknown>)[key] = "";
    });

    empty.ESTADO = "ACTIVO";

    return empty;
  }, [selectedTeam]);

  /*
  | Cambiar de ficha con el retardo del autoguardado a medias se llevaría por
  | delante lo último escrito, así que primero se consolida. El puente por
  | referencia hace falta porque el hook se declara más abajo.
  */
  const flushFicha = useRef<() => Promise<void>>(async () => {});

  const openPlayer = useCallback((player: RivalPlayer) => {
    void flushFicha.current().then(() => {
      const copy = { ...player };

      setIsCreating(false);
      setSelectedPlayer(player);
      setPristineForm(JSON.stringify(copy));
      setEditForm(copy);
    });
  }, []);

  const openCreatePlayer = () => {
    void flushFicha.current().then(() => {
      const empty = createEmptyPlayer();

      setIsCreating(true);
      setSelectedPlayer(null);
      setPristineForm(JSON.stringify(empty));
      setEditForm(empty);
    });
  };

  /*
  |--------------------------------------------------------------------------
  | ENLACE DIRECTO A UNA FICHA
  |--------------------------------------------------------------------------
  | El equipo ya viaja en el estado inicial; lo que falta es abrir la ficha, y
  | para eso hacen falta las plantillas cargadas.
  |
  | La clave del jugador es la misma que usa el once (`playerKey`), no el
  | `ID_JUGADOR` de la hoja: esos se renumeran con cada alta y el enlace
  | acabaría apuntando a otro.
  */

  const enlaceAtendido = useRef(false);

  useEffect(() => {
    if (enlaceAtendido.current || !enlaceDirecto || !players.length) return;
    /* Revisión 04/12: un `@portero` sin equipo espera a que haya rival elegido (si no, abría el de cualquier equipo). */
    if (enlaceDirecto.clave.startsWith("@") && !enlaceDirecto.equipo && !selectedTeam) return;

    enlaceAtendido.current = true;

    const { equipo, clave } = enlaceDirecto;

    /*
    | 04/12/2026 (el analista: «los enlaces de las ideas de X no me llevan a lo
    | nuevo»): lo nuevo de varias ideas vive DENTRO de la ficha de un jugador
    | (portero, cambio de papel, quién nos ganó). `jugador=@portero`,
    | `@delantero`, `@fichaje` o `@primero` abre ese jugador del rival pedido o, sin
    | `equipo`, del que está elegido (el próximo).
    */
    if (clave.startsWith("@")) {
      const club = equipo || selectedTeam;
      const suyos = players.filter((player) => !club || mismoClub(String(player.NOMBRE_EQUIPO ?? ""), club)).sort(ordenDelOnce);
      const encontrado =
        clave === "@portero"
          ? suyos.find((player) => getSlot(player["POSICIÓN"])?.line.key === "portero")
          : clave === "@delantero"
            ? suyos.find((player) => getSlot(player["POSICIÓN"])?.slot.key === "dc") ?? suyos.find((player) => getSlot(player["POSICIÓN"])?.line.key === "ataque")
            : clave === "@fichaje"
              ? /* El último en llegar con la liga empezada (01/01/2027); si este rival no tiene, el primero, que dice por qué. */
                suyos
                  .filter((player) => sigueEnPlantilla(player) && esFichajeTardio(player))
                  .sort((a, b) => formatDateForInput(b["FECHA INCORPORACIÓN"]).localeCompare(formatDateForInput(a["FECHA INCORPORACIÓN"])))[0] ?? suyos[0]
              : suyos[0];
      if (encontrado) openPlayer(encontrado);
    } else if (clave) {
      const encontrado =
        players.find(
          (player) =>
            playerKey(player) === clave &&
            (!equipo || player.NOMBRE_EQUIPO === equipo),
        ) ??
        /* Por nombre (16/11/2026): las otras pantallas del rival enlazan con el nombre del jugador, no con su clave. */
        players.find(
          (player) =>
            (!equipo || mismoClub(String(player.NOMBRE_EQUIPO ?? ""), equipo)) &&
            mismoNombreRival(String(player["NOMBRE DEPORTIVO"] || player.JUGADOR || ""), clave),
        );

      if (encontrado) openPlayer(encontrado);
      else toast.error("Ese jugador ya no está en la plantilla del rival.");
    }

    /* La URL vuelve a su sitio: si no, recargar reabriría la ficha y quien
       copiase la barra de direcciones compartiría la de otro jugador. En la
       pantalla incrustada no: de la barra se lee que lo está. */
    if (!new URLSearchParams(window.location.search).has("incrustado")) {
      /* Con el ancla (04/12/2026): si se quitaba, el resalte de lo nuevo no sabía adónde ir. */
      window.history.replaceState(null, "", window.location.pathname + window.location.hash);
    }
  }, [enlaceDirecto, players, openPlayer, selectedTeam]);

  const isDirty =
    editForm !== null && JSON.stringify(editForm) !== pristineForm;

  const closePlayer = useCallback(
    async (force = false) => {
      /* Con un jugador nuevo a medias todavía no hay nada guardado: la ficha
         sigue siendo la única copia y por eso aquí sí se pregunta. */
      if (!force && isCreating && isDirty) {
        const confirmed = await confirmar(
          "El jugador nuevo no se ha añadido todavía. ¿Descartarlo?",
        );

        if (!confirmed) return;
      }

      /* Los cambios sobre un jugador que ya existe se guardan solos; lo que
         quede pendiente sale ahora, sin preguntar nada. */
      if (!isCreating) void flushFicha.current();

      setSelectedPlayer(null);
      setEditForm(null);
      setIsCreating(false);
      setPristineForm("");
    },
    [isDirty, isCreating],
  );

  const updateForm = (key: keyof RivalPlayer, value: string) => {
    setEditForm((current) =>
      current ? { ...current, [key]: value } : current,
    );
  };

  /*
  |--------------------------------------------------------------------------
  | DICTADO POR VOZ
  |--------------------------------------------------------------------------
  | El dictado escribe en el formulario y de ahí lo recoge el autoguardado,
  | igual que si se hubiera tecleado: hay unos segundos de margen para
  | corregir antes de que salga hacia la hoja.
  */

  /*
  | En qué bloque juega el que está abierto. De aquí sale el catálogo de
  | etiquetas que se le ofrece —y el que se le pasa al dictado—, así que va
  | sobre el formulario y no sobre el jugador guardado: si se le acaba de
  | corregir la posición, el catálogo cambia en el mismo momento.
  */
  const lineaDelEditado = useMemo<LineKey | null>(
    () => getLine(editForm?.["POSICIÓN"] ?? "")?.key ?? null,
    [editForm],
  );

  /*
  | Del catálogo de etiquetas al dictado sólo le hace falta cómo se llaman, y
  | únicamente las de su puesto: si se le manda la lista entera, «para
  | penaltis» acaba puesto en un delantero porque en el audio se ha hablado de
  | penaltis, y quien dicta no está mirando la ficha para desmentirlo.
  */
  const voiceTagCatalog = useMemo(
    () =>
      PLAYER_TAGS.filter((tag) => valeParaLinea(tag, lineaDelEditado)).map(
        ({ key, label, aliases }) => ({ key, label, aliases }),
      ),
    [lineaDelEditado],
  );

  const voiceTagKeys = useMemo(
    () => parseTags(editForm?.IMPACTO).tags.map((tag) => tag.key),
    [editForm?.IMPACTO],
  );

  const applyVoice = useCallback(
    ({
      campos,
      etiquetas,
    }: {
      campos: Partial<Record<RivalVoiceField, string>>;
      etiquetas: string[] | null;
    }) => {
      setEditForm((current) => {
        if (!current) return current;

        const next = { ...current, ...campos } as RivalPlayer;

        if (etiquetas) {
          const known = new Map(PLAYER_TAGS.map((tag) => [tag.key, tag]));

          next.IMPACTO = serializeTags({
            tags: etiquetas
              .map((key) => known.get(key))
              .filter((tag): tag is PlayerTag => Boolean(tag)),
            /* El texto suelto que ya hubiera en IMPACTO se respeta. */
            extra: parseTags(current.IMPACTO).extra,
          });
        }

        return next;
      });
    },
    [],
  );

  /*
  |--------------------------------------------------------------------------
  | DERIVADOS DE LA FICHA
  |--------------------------------------------------------------------------
  */

  const slotDelJugador = useMemo(
    () => (editForm ? getSlot(editForm["POSICIÓN"]) : null),
    [editForm],
  );

  /*
  | Los datos de la cabecera, en horizontal. Sólo entran los que tienen valor:
  | una chapa que pone "Peso —" ocupa el mismo sitio que una que informa.
  */
  const datosCabecera = useMemo(() => {
    if (!editForm) return [];

    const limpio = (valor: unknown) => {
      const texto = String(valor ?? "").trim();

      /* La hoja escribe "." donde no hay dato (ver la 2ª posición). */
      return texto && texto !== "." ? texto : "";
    };

    /*
    | Con su unidad y como se dice (21/10/2026): la hoja mezcla «1,87» y «187»,
    | escribe el pie como «DCHO» y la fecha como la guarda el formulario
    | («2024-07-12»). En la cabecera se lee «1,87 m», «Diestro», «12/07/2024»;
    | lo que no se entienda se enseña tal cual, que es mejor que perderlo.
    */
    const cm = centimetros(limpio(editForm.ALTURA));
    const kg = kilos(limpio(editForm.PESO));
    const pie = pieDominante(limpio(editForm["PIE DOMINANTE"]));
    const fecha = formatDateForInput(editForm["FECHA INCORPORACIÓN"]).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const estado = limpio(editForm.ESTADO);

    return [
      { label: "Edad", valor: /^\d+$/.test(limpio(editForm.EDAD)) ? `${limpio(editForm.EDAD)} años` : limpio(editForm.EDAD) },
      { label: "Altura", valor: cm ? `${(cm / 100).toFixed(2).replace(".", ",")} m` : limpio(editForm.ALTURA) },
      { label: "Peso", valor: kg ? `${kg} kg` : limpio(editForm.PESO) },
      { label: "Pie", valor: pie ? pie.charAt(0) + pie.slice(1).toLowerCase() : limpio(editForm["PIE DOMINANTE"]) },
      /* «ACTIVO» lo lleva todo el que está disponible: sólo se ve la excepción. */
      { label: "Estado", valor: /^activ/i.test(estado) ? "" : estado },
      { label: "Procedencia", valor: limpio(editForm.PROCEDENCIA) },
      { label: "Nacimiento", valor: limpio(editForm["LUGAR DE NACIMIENTO"]) },
      {
        label: "Incorporación",
        valor: fecha ? `${fecha[3]}/${fecha[2]}/${fecha[1]}` : limpio(editForm["FECHA INCORPORACIÓN"]),
      },
    ].filter((dato) => dato.valor);
  }, [editForm]);

  /*
  | Cada ficha del equipo elegido con su entrada de Wyscout. Se casa la
  | plantilla entera a la vez y uno a uno (`asignaPerfiles`): con tres Pérez en
  | la hoja y uno en Wyscout, casar ficha a ficha les daba a los tres los datos
  | del mismo.
  */
  const perfilesPorFicha = useMemo(
    () =>
      perfilesRival
        ? asignaPerfiles(
            players.filter((p) => p.NOMBRE_EQUIPO === selectedTeam),
            perfilesRival.perfiles,
            idDeJugador,
          )
        : new Map<string, PerfilWyscout>(),
    [players, perfilesRival, selectedTeam],
  );

  /*
  | «Dónde hacerles daño» (23/10/2026): quien tiene a la vez etiquetas de
  | debilidad en la ficha y rasgos flojos en Wyscout contra los de su puesto.
  | Hasta tres, los que más suman. Lo que no tiene dato no se nombra: sin
  | candidatos, la línea no sale.
  */
  /*
  | Lo que dice el analista de sus centrales en Scout Colectivo
  | («Rentero / Bosch»: el de más capacidad y el de menos), para no mandar a
  | presionar a uno aquí y al otro allí (08/11/2026, jueces). Se lee de la
  | misma caché de la hoja que usa el colectivo; si no hay texto, nada.
  */
  const [centralesAnalista, setCentralesAnalista] = useState<({ equipo: string } & CentralesDelAnalista) | null>(null);
  /*
  | 11/11/2026 (jueces, fútbol): la lista se pintaba ANTES de que llegara el
  | texto del analista y mandaba presionar a Van Rijn, al que él da por el más
  | solvente. Hasta saber qué dice el analista de este equipo, el bloque espera.
  */
  const [analistaLeidoDe, setAnalistaLeidoDe] = useState("");
  /*
  | EL DIBUJO QUE VE EL ANALISTA (27/11/2026, ronda 11, fútbol): Scout
  | Colectivo dice «se espera el 5-2-3» tras el cambio de entrenador y aquí el
  | campograma decía «manda lo marcado» frente al 4-2-3-1 de Wyscout. Se lee
  | lo mismo que allí (las tres «Estructura» y el cambio de entrenador escrito
  | en el contexto o en las asociaciones) para decir un solo dibujo.
  */
  const [dibujoAnalista, setDibujoAnalista] = useState<{ equipo: string; dibujos: { dibujo: string; fase: string }[]; cambioEntrenador: boolean } | null>(null);

  useEffect(() => {
    if (!selectedTeam) return;

    let vivo = true;

    traeJson<unknown>("/api/rivals?action=rivales")
      .then((filas) => {
        if (!vivo) return;

        if (!Array.isArray(filas)) {
          setAnalistaLeidoDe(selectedTeam);
          return;
        }

        const suyas = (filas as Record<string, unknown>[]).filter((f) => mismoClub(String(f.EQUIPO ?? ""), selectedTeam));
        const texto = suyas
          .map((f) => String(f.OF_INICIO_CENTRAL_CAPACIDAD ?? "").split(/$/m)[0].trim())
          .filter(Boolean)
          .pop();
        /* La misma lectura que Scout Colectivo (10/11/2026): «Van Rijn + Royo / Fran Gil» son DOS de más. */
        const leidos = centralesDelAnalista(texto ?? "");

        /* Los mismos campos y la misma regla que Scout Colectivo («1-5-2-3» → «5-2-3»), de la última fila con alguno escrito. */
        const FASES = [
          { campo: "OF_INICIO_ESTRUCTURA", fase: "en la salida" },
          { campo: "OF_CAMPO_ESTRUCTURA", fase: "en campo contrario" },
          { campo: "DEF_BLOQUE_MEDIO_ESTRUCTURA", fase: "defendiendo en bloque medio" },
        ];
        const leeDibujos = (f: Record<string, unknown>) =>
          FASES.map((c) => ({ fase: c.fase, dibujo: (String(f[c.campo] ?? "").match(/\b1-\d(?:-\d){2,3}\b/)?.[0] ?? "").replace(/^1-/, "") })).filter((c) => c.dibujo);
        const conDibujo = suyas.filter((f) => leeDibujos(f).length > 0).pop();

        setDibujoAnalista(
          conDibujo
            ? {
                equipo: selectedTeam,
                dibujos: leeDibujos(conDibujo),
                cambioEntrenador: /cambi[a-z]* de (entrenador|m[ií]ster|t[eé]cnico)|nuevo (entrenador|m[ií]ster|t[eé]cnico)/i.test(
                  `${String(conDibujo.OF_REINICIO_CONTEXTO ?? "")} ${String(conDibujo.OF_INICIO_ASOCIACIONES ?? "")}`,
                ),
              }
            : null,
        );
        setCentralesAnalista(leidos ? { equipo: selectedTeam, ...leidos } : null);
        setAnalistaLeidoDe(selectedTeam);
      })
      /* Si la hoja no contesta, «Dónde hacerles daño» sale con lo de Wyscout, como antes. */
      .catch(() => {
        if (vivo) setAnalistaLeidoDe(selectedTeam);
      });

    return () => {
      vivo = false;
    };
  }, [selectedTeam]);

  /* Los duelos del partido, la misma cuenta que /duelos y el Plan: su orden manda sobre la de las etiquetas (16/11/2026, ronda 18). */
  const { datos: duelosDelRival, listo: duelosListos } = useDuelosClaveConEstado(selectedTeam);
  /* 14/12/2026 (2.ª vuelta, fútbol): su once probable, el mismo de Duelos, para nombrar sólo a titulares en «Dónde nos hacen daño». */
  const titularesSuyosDeDuelos = useMemo(
    () => (duelosDelRival?.titularesSuyos ?? []).flatMap((j) => [j.nombre, j.wyscout ?? ""]).filter(Boolean),
    [duelosDelRival],
  );
  /*
  | 14/12/2026 (3.ª vuelta, fútbol): «Dónde nos hacen daño» nombra sólo a
  | titulares de SU once probable, el marcado en esta Ficha (el mismo que lee
  | el Plan). Mientras llega el de Duelos, el de la Ficha; sin ninguno, la
  | orden va a la banda (AmenazaDelRival ya no deja pasar a cualquiera).
  */
  const titularesSuyosDeLaFicha = useMemo(
    () =>
      pitchTeam === selectedTeam
        ? players
            .filter((p) => p.NOMBRE_EQUIPO === selectedTeam && titularesVistosSet.has(playerKey(p)))
            .flatMap((p) => [String(p["NOMBRE DEPORTIVO"] ?? "").trim(), String(p.JUGADOR ?? "").trim()])
            .filter(Boolean)
        : [],
    [players, selectedTeam, pitchTeam, titularesVistosSet],
  );
  /* Las claves de ficha (idDeJugador) de su once probable, para «Fuera de tu once probable» de Caras nuevas. */
  const titularesClavesFicha = useMemo(
    () => new Set(players.filter((p) => p.NOMBRE_EQUIPO === selectedTeam && titularesVistosSet.has(playerKey(p))).map((p) => idDeJugador(p))),
    [players, selectedTeam, titularesVistosSet],
  );
  const titularesSuyosDuelos = titularesSuyosDeLaFicha.length ? titularesSuyosDeLaFicha : titularesSuyosDeDuelos;

  /* 07/12/2026 (jueces): la base de minutos y partidos de «Dónde hacerles daño», de Opta (BeSoccer, bloqueado desde el 02/12, queda de reserva y dicho). */
  /* «Cómo sale con balón ›» de El once de un vistazo: su Estructura en Cómo juega, con el rival ya elegido (07/12/2026, jueces). */
  const comoJuegaEstructura = `${conRivalEnUrl("/scout-rival-collective", { equipo: selectedTeam, id: enfrentamientoDe(ordenRivales, selectedTeam)?.id ?? "" })}#estructura-rival`;
  const plantillaParaMinutos = useMemo(() => players.filter((p) => p.NOMBRE_EQUIPO === selectedTeam), [players, selectedTeam]);
  const minutosOpta = useMinutosOpta(selectedTeam, plantillaParaMinutos, idDeJugador);

  const danoDelRival = useMemo(() => {
    if (!perfilesRival || analistaLeidoDe !== selectedTeam || !duelosListos) return [];

    const bloquesDelDibujo = dibujoDeCampo(dibujoDelEquipo);
    const todos = players
      .filter((p) => p.NOMBRE_EQUIPO === selectedTeam)
      .map((p) => {
        const perfil = perfilesPorFicha.get(idDeJugador(p));
        const debilidades = parseTags(p.IMPACTO)
          .tags.filter((tag) => tag.tone === "debilidad")
          .map((tag) => tag.label.toLowerCase());
        const flojos = perfil && !perfil.muestraCorta ? perfil.flojos.slice(0, 2).map((rasgo) => rasgo.nombre) : [];
        const frase = fraseDeDano(debilidades, flojos, perfil?.posicionTexto || String(p["POSICIÓN"] ?? ""), String(p["PIE DOMINANTE"] ?? ""));

        /*
        | 30/10/2026 (fútbol y marketing): el puesto y los minutos, los de la
        | plantilla. El puesto de Wyscout llamaba «lateral izquierdo» a un
        | central (DFC, 2.ª LI) y sus minutos no cuadraban con los «430′ ·
        | titular en 4 de 6» de la lista, que son de BeSoccer. Sin minutos de
        | BeSoccer se dejan los de Wyscout, rotulados.
        */
        const puestoHoja = getSlot(String(p["POSICIÓN"] ?? ""))?.slot.label ?? "";
        const temporada = statsDoc ? highlightSeason(findStats(statsDoc, p)?.temporadas ?? [], statsDoc.temporada) : null;
        /* Por su ficha y, si no casa, por su nombre en Wyscout (que suele ser el de Opta). */
        const deOpta = minutosOpta.porFicha.get(idDeJugador(p)) ?? (perfil?.jugador ? minutosOpta.porNombre.get(normalizePlayerName(perfil.jugador).toLowerCase()) : undefined);
        const hastaOpta = /^\d{4}-\d{2}-\d{2}/.test(minutosOpta.ultimo) ? ` (hasta el ${minutosOpta.ultimo.slice(8, 10)}/${minutosOpta.ultimo.slice(5, 7)})` : "";
        const base =
          deOpta && deOpta.minutos > 0
            ? { minutos: deOpta.minutos, partidos: deOpta.partidos, fuente: " en Opta", hasta: hastaOpta }
            : temporada && temporada.minutos > 0
              ? { minutos: temporada.minutos, partidos: temporada.partidos, fuente: " en BeSoccer", hasta: minutosOpta.hay ? " (hasta el 01/12: Opta no lo da con su nombre)" : " (hasta el 01/12)" }
              : perfil && perfil.minutos > 0
                ? { minutos: Math.round(perfil.minutos), partidos: perfil.partidos, fuente: " en Wyscout", hasta: "" }
                : null;

        /* 18/11/2026 (jueces): el titular, con el puesto de su once (Palmberg, pivote), el mismo de «El once de un vistazo» y Scout individual. */
        const bloqueDelOnce = bloquesDelDibujo.find((b) => b.key === titularesEnSuHueco.asignados[playerKey(p)]);
        const enSuOnce = bloqueDelOnce ? puestoDelRival(String(p["POSICIÓN"] ?? ""), bloqueDelOnce).enElOnce : null;

        return {
          nombre: conTildes(nombrePropio(String(p["NOMBRE DEPORTIVO"] || p.JUGADOR || "").trim())),
          puesto: enSuOnce ?? (puestoHoja || perfil?.posicionTexto || String(p["POSICIÓN"] ?? "").trim()).toLowerCase(),
          /* Sólo lo que tiene cifra detrás (17/11/2026, jueces): «pierde duelos» de la etiqueta, sin número, no se dice. */
          rasgos: frase?.conDato ?? [],
          accion: frase?.accion ?? "",
          /* La cifra que sostiene la orden (16/11/2026, jueces de fútbol): el rasgo de Wyscout, contra los de su puesto. */
          cifra: (() => {
            const rasgo = frase?.respaldo ? perfil?.flojos.find((x) => x.nombre === frase.respaldo) : null;
            if (!rasgo) return "";
            const valor = rasgo.valor.toLocaleString("es-ES", { maximumFractionDigits: 1 });
            /* Un porcentaje con sus intentos (17/11/2026, jueces): «50 % · 10 de 20», y con menos de 15, tendencia. */
            const intentos = rasgo.unidad === "porcentaje" && rasgo.intentos ? rasgo.intentos : 0;
            const deIntentos = intentos ? ` · ${Math.round((rasgo.valor * intentos) / 100)} de ${intentos}${intentos < 15 ? ", tendencia" : ""}` : "";
            /* 07/12/2026 (jueces): la unidad, siempre: «0,4 por 90′ · 5 en 1150′» (los minutos, los de Wyscout, con los que sale el «por 90′»). */
            const porNoventa = rasgo.casos != null ? ` por 90′ · ${Math.round(rasgo.casos)} en ${Math.round(perfil?.minutos ?? 0).toLocaleString("es-ES")}′ de Wyscout` : "";
            return `${rasgo.nombre.replace(/\s*%$/, "")}: ${valor}${rasgo.unidad === "porcentaje" ? " %" : ""}${deIntentos}${porNoventa}${rasgo.mejorAlto ? "" : " (menos es mejor)"} · peor que ${Math.min(9, Math.max(1, Math.round((100 - rasgo.percentil) / 10)))} de cada 10 de su puesto (Wyscout)`;
          })(),
          cruzan: debilidades.length > 0 && flojos.length > 0,
          titular: titularesVistosSet.has(playerKey(p)),
          base: base ? `${base.minutos}′${base.fuente} · ${base.partidos} ${base.partidos === 1 ? "partido" : "partidos"}${base.hasta}` : "",
          minutos: base?.minutos ?? 0,
        };
      });

    /*
    | 07/11/2026 (jueces, ronda 14): en escritorio y en el móvil salían
    | jugadores distintos (el empate a rasgos lo decidía el orden de la
    | hoja). Orden fijo: rasgos, después minutos y, por último, el nombre; y
    | fuera los de muestra corta (menos de 450′), que no sostienen un plan.
    */
    /*
    | 10/12/2026 (fútbol): no se propone atacar a quien no está en su once
    | probable (Raúl Pereira salía como lateral izquierdo con Marco Sangalli de
    | titular en el campograma). Con once, sólo los titulares.
    */
    const hayOnce = titularesVistosSet.size > 0;
    const candidatos = todos.filter((uno) => uno.nombre && uno.cruzan && uno.accion && uno.minutos >= MINUTOS_MINIMOS_DANO && (!hayOnce || uno.titular));

    /*
    | 11/11/2026 (jueces, fútbol): MANDA EL ANALISTA. Antes, si Wyscout
    | señalaba a un central que el analista da por uno de los de más capacidad,
    | salía su línea con un contraste debajo: dos órdenes en la misma pantalla.
    | Ahora ese jugador no sale, y el central que el analista da por el de
    | menor capacidad con balón va el primero, con la orden de Scout Colectivo.
    */
    const analista = centralesAnalista && centralesAnalista.equipo === selectedTeam ? centralesAnalista : null;
    const deAnalista = (analista?.menos ?? []).map((menos) => {
      /* Su ficha de la plantilla, para el puesto y los minutos; si no está, el nombre tal cual lo escribe el analista. */
      const ficha = todos.find((uno) => uno.nombre && estaEn(uno.nombre, [menos]));

      return {
        nombre: ficha?.nombre ?? conTildes(menos),
        puesto: ficha?.puesto ?? "",
        rasgos: ["el central de menor capacidad con balón según el analista (Cómo juega)"],
        accion: "presión alta orientada para que su salida pase por él",
        base: ficha?.base ?? "",
        minutos: ficha?.minutos ?? 0,
        contraste: "",
      };
    });

    const deWyscout = candidatos
      .filter((uno) => !(analista && (estaEn(uno.nombre, analista.mas) || estaEn(uno.nombre, analista.menos))))
      .sort((a, b) => b.rasgos.length - a.rasgos.length || b.minutos - a.minutos || a.nombre.localeCompare(b.nombre, "es"))
      .map(({ nombre, puesto, rasgos, accion, cifra, base, minutos }) => ({ nombre, puesto, rasgos, accion, cifra, base, minutos, contraste: "" }));

    /*
    | EL DUELO QUE DECIDE, PRIMERO (20/11/2026, ronda 5, fútbol): el Plan abre
    | con Leiva contra Jorge Mier (−57) y aquí «Dónde nos hacen daño» abría con
    | otro (−37). Si el que decide se pierde, su jugador va el primero, con la
    | orden de ese duelo; la regla es la de lib/duelos.ts, la misma del Plan.
    */
    const decide = dueloQueDecide(duelosDelRival?.grupos);
    const suyoQueDecide = decide && seDecideEnContra(decide) ? (decide.suyos[0] ?? "").split(" (")[0].trim() : "";
    /* El idéntico primero y, si no, sólo si casa uno («Moha» no es «Moha Keita», 30/11/2026). */
    const casanQueDecide = suyoQueDecide ? todos.filter((uno) => uno.nombre && mismoNombreRival(uno.nombre, suyoQueDecide)) : [];
    const fichaQueDecide = casanQueDecide.find((uno) => uno.nombre.toLowerCase() === suyoQueDecide.toLowerCase()) ?? (casanQueDecide.length === 1 ? casanQueDecide[0] : undefined);
    const primero = fichaQueDecide
      ? [{ nombre: fichaQueDecide.nombre, puesto: fichaQueDecide.puesto, rasgos: [] as string[], accion: "", cifra: "", base: fichaQueDecide.base, minutos: fichaQueDecide.minutos, contraste: "" }]
      : [];
    const resto = [...deAnalista.map((uno) => ({ ...uno, cifra: "" })), ...deWyscout]
      .filter((uno) => !fichaQueDecide || !mismoNombreRival(uno.nombre, fichaQueDecide.nombre))
      .slice(0, 3);

    /* Una sola orden por jugador: si está en un duelo que se despega, la del duelo, con su cifra. */
    return [...primero, ...resto].map((uno) => {
      const esElQueDecide = Boolean(fichaQueDecide && decide && uno.nombre === fichaQueDecide.nombre);
      const delDuelo = ordenDelDuelo(uno.nombre, esElQueDecide && decide ? { vigilar: [decide], doble: [], buscar: [] } : duelosDelRival?.grupos, mismoNombreRival);

      /*
      | 17/11/2026 (ronda 20, fútbol): en «Dónde nos hacen daño» salían sus
      | defectos («pierde duelos», «se carga de amarillas») bajo una orden
      | defensiva. Ahí manda lo que nos hace el duelo con su balón: sus
      | debilidades se quedan para «Dónde hacerles daño».
      */
      /* 20/11/2026 (ronda 7, fútbol): `decide` para que la tarjeta lo rotule y vaya la primera aunque su jugador ya tenga tarjeta de amenaza. */
      return delDuelo ? { ...uno, rasgos: delDuelo.enContra ? [] : uno.rasgos, accion: delDuelo.accion, cifra: "", base: delDuelo.minutaje || uno.base, duelo: delDuelo.duelo, enContra: delDuelo.enContra, decide: esElQueDecide } : uno;
    }).filter((uno) => uno.accion);
  }, [players, perfilesRival, perfilesPorFicha, selectedTeam, statsDoc, centralesAnalista, analistaLeidoDe, duelosDelRival, duelosListos, dibujoDelEquipo, titularesEnSuHueco, titularesVistosSet, minutosOpta]);

  /* La temporada en curso de cada uno, para el listado. */
  const temporadaDe = (player: RivalPlayer) =>
    statsDoc ? highlightSeason(findStats(statsDoc, player)?.temporadas ?? [], statsDoc.temporada) : null;

  /*
  | EL ONCE DE UN VISTAZO (17/11/2026, jueces de fútbol): los titulares por
  | línea, en su hueco del dibujo, con el más peligroso y el explotable de cada
  | una. Cada lectura lleva su cifra y su base; lo que no tiene dato no sale.
  */
  const resumenDelOnce = useMemo((): LineaResumen[] => {
    if (pitchTeam !== selectedTeam || titularesVistos.length === 0) return [];

    /*
    | 18/11/2026 (jueces): las líneas son las del dibujo (`lineasDelDibujo`), las
    | mismas filas del campograma, y cada titular va en el hueco que le da
    | `asignaTitulares` (`titularesEnSuHueco`): 4-2-3-1 = 4 + 2 + 3 + 1.
    */
    const bloques = dibujoDeCampo(dibujoDelEquipo);
    const lineas = lineasDelDibujo(dibujoDelEquipo);
    const titulares = titularesVistosSet;
    const suyos = plantillaCampo.filter((player) => titulares.has(playerKey(player)));
    const fuera = new Set(titularesEnSuHueco.fuera.map((uno) => uno.clave));

    const nombreDe = (player: RivalPlayer) => conTildes(nombrePropio(String(player["NOMBRE DEPORTIVO"] || player.JUGADOR || "").trim()));

    const fichas = suyos.flatMap((player) => {
      const bloque = bloques.find((b) => b.key === titularesEnSuHueco.asignados[playerKey(player)]);
      const linea = bloque ? lineas.find((l) => l.bloques.includes(bloque.key)) : null;

      if (!bloque || !linea) return [];

      /*
      | 18/11/2026 (ronda 23, fútbol y guionista): «Peligro» marcaba a 10 de 11.
      | El veredicto sale ahora sólo de las métricas clave de su puesto
      | (`lecturaDelPuesto`, la misma lista que Scout individual) y con
      | jerarquía (`jerarquiaDelOnce`): como mucho 3 de cada lado, los que pasan
      | de 8 de cada 10 o bajan de 2, los más extremos. Ni goles sueltos ni
      | etiquetas: esas viven en su ficha y en «Dónde hacerles daño».
      */
      const perfil = perfilesPorFicha.get(idDeJugador(player));
      const { fuerte, flojo } = lecturaDelPuesto(perfil);
      const contra = perfil ? perfil.puestoLabel.toLowerCase() : "";
      const tendencia = perfil && perfil.minutos < MINUTOS_TENDENCIA ? " · tendencia" : "";
      const base = perfil ? `${perfil.minutos.toLocaleString("es-ES")}′ en Wyscout${tendencia}` : "";
      const porque = (r: RasgoWyscout) => `${nombreDelRasgo(r)} ${cifraConUnidad(r)}, ${deCadaDiez(r.percentil)} ${contra}`;
      /* La línea corta de la lista (20/11/2026, ronda 5, marketing): «métrica · valor · P92». */
      const corto = (r: RasgoWyscout) => `${nombreDelRasgo(r)} · ${cifraConUnidad(r)} · P${Math.round(r.percentil)}`;

      return [
        {
          linea: linea.clave,
          x: bloque.anchorX,
          fuerte,
          flojo,
          ficha: {
            clave: playerKey(player),
            nombre: nombreDe(player),
            dorsal: String(player.DORSAL ?? ""),
            hueco: bloque.code,
            puesto: puestoDelRival(String(player["POSICIÓN"] ?? ""), bloque).enElOnce ?? puestoDelBloque(bloque),
            fuera: fuera.has(playerKey(player)),
            veredicto: null,
            /* 20/11/2026 (ronda 5, fútbol): Usse Diao, 234′, sin aviso aquí y con él en Scout individual. */
            muestraCorta: perfil && perfil.minutos < MINUTOS_TENDENCIA ? `${Math.round(perfil.minutos).toLocaleString("es-ES")}′` : "",
            /* 20/11/2026 (ronda 7, análisis): su Scout individual con el rival y él ya elegidos, el mismo enlace que su ficha. */
            individual: `/scout-rival-individual?equipo=${encodeURIComponent(String(player.NOMBRE_EQUIPO || selectedTeam || ""))}&jugador=${encodeURIComponent(String(player["NOMBRE DEPORTIVO"] || player.JUGADOR || ""))}`,
          } as FichaResumen,
          porque,
          corto,
          base,
        },
      ];
    });

    const jerarquia = jerarquiaDelOnce(fichas.map((uno) => ({ id: uno.ficha.clave, fuerte: uno.fuerte, flojo: uno.flojo })));

    for (const uno of fichas) {
      const tipo = jerarquia.get(uno.ficha.clave);
      const rasgo = tipo === "peligro" ? uno.fuerte : tipo === "explotable" ? uno.flojo : undefined;

      if (tipo && rasgo) uno.ficha.veredicto = { tipo, porque: uno.porque(rasgo), base: uno.base, corto: uno.corto(rasgo) };
    }

    const COLORES = Object.fromEntries(LINE_DEFINITIONS.map((linea) => [linea.key, linea.color])) as Record<string, string>;

    return lineas.map((linea) => ({
      clave: linea.clave,
      titulo: linea.titulo,
      color: COLORES[linea.color] ?? "#C8A96B",
      fichas: fichas
        .filter((uno) => uno.linea === linea.clave)
        .sort((a, b) => a.x - b.x)
        .map((uno) => uno.ficha),
    }));
  }, [pitchTeam, selectedTeam, titularesVistos, titularesVistosSet, dibujoDelEquipo, plantillaCampo, titularesEnSuHueco, perfilesPorFicha]);

  /* «Once probable en 4-2-3-1 · sus últimos 5 onces», el mismo rótulo del campograma (20/11/2026). */
  /*
  | UN SOLO NOMBRE DEL DIBUJO (27/11/2026, ronda 11, fútbol y análisis): si el
  | analista apunta un cambio de entrenador y ve otro dibujo que Wyscout
  | (cuyos partidos son, casi todos, del entrenador anterior), manda el suyo,
  | como en Scout Colectivo. Y el 3-4-3 del campo y su 5-2-3 son el mismo once
  | con los carrileros arriba o abajo: se dice «3-4-3 (5-2-3 al defender)».
  */
  const lecturaDibujo = dibujoAnalista && dibujoAnalista.equipo === selectedTeam ? dibujoAnalista : null;
  const esperadoAnalista = lecturaDibujo?.cambioEntrenador ? (lecturaDibujo.dibujos.find((d) => d.dibujo !== dibujoSuyo)?.dibujo ?? "") : "";
  const casaConAnalista = Boolean(esperadoAnalista) && (dibujoDelEquipo === esperadoAnalista || dibujoAlDefender(dibujoDelEquipo) === esperadoAnalista);
  const dibujoConNombre = casaConAnalista && dibujoDelEquipo !== esperadoAnalista ? `${dibujoDelEquipo} (${esperadoAnalista} al defender)` : dibujoDelEquipo;
  /* Lo que se dice en «Dibujo que más repite» de «Cómo llega»: el mismo nombre. */
  const dibujoEsperadoTexto = esperadoAnalista
    ? `Se espera el ${casaConAnalista ? dibujoConNombre : esperadoAnalista}: cambió de entrenador (lectura del analista, Cómo juega)`
    : "";

  /*
  | CUÁL SE DIBUJA Y POR QUÉ, EN UNA LÍNEA (15/12/2026, jueces). Antes
  | convivían «Once probable en 3-4-3 · …» arriba, el contraste dorado
  | «Marcado a mano en …; BeSoccer le da el 4-2-3-1 (7 de 16)» y el aviso del
  | cambio de entrenador: tres frases para una decisión. Ahora una, junto al
  | selector, con la fuente que manda primero y la otra sólo como contraste.
  */
  /* «(7 de 16 · BeSoccer, tendencia)»: la base ya nombra la fuente, así que la frase no la repite. */
  const conBase = baseDelSistema ? ` (${baseDelSistema})` : ` (${fuenteDelSistema})`;
  const porQueElDibujo = !perfilesListos
    ? ""
    : once.doc.dibujo
      ? casaConAnalista
        ? `Se dibuja el ${dibujoConNombre}: lo espera el analista tras el cambio de entrenador (Cómo juega). ${sistemaWyscout?.reciente ? "Su sistema de ahora" : "Su sistema más usado"} es el ${dibujoSuyo}${conBase}, casi todo con el entrenador anterior.`
        : dibujoSuyo && once.doc.dibujo !== dibujoSuyo
          ? /* 15/12/2026 (jueces): «marcado a mano» ya lo dice la línea de estado; aquí, sólo su sistema. */
            `${sistemaWyscout?.reciente ? "Su sistema de ahora" : "Su sistema más usado"} es el ${dibujoSuyo}${conBase}${esperadoAnalista ? `; el analista espera el ${esperadoAnalista} tras el cambio de entrenador` : ""}.`
          : dibujoSuyo ? `Es ${sistemaWyscout?.reciente ? "su sistema de ahora" : "su sistema más usado"}${conBase}.` : ""
      : dibujoSuyo
        ? esperadoAnalista && !casaConAnalista
          ? `Se dibuja el ${dibujoSuyo}: ${sistemaWyscout?.reciente ? "su sistema de ahora" : "su sistema más usado"}${conBase}, casi todo con el entrenador anterior; el analista espera el ${esperadoAnalista} (Cómo juega).`
          : `Se dibuja el ${dibujoConNombre}: ${sistemaWyscout?.reciente ? "su sistema de ahora" : "su sistema más usado"}${conBase}.`
        : `Se dibuja el ${dibujoDelEquipo}: dibujo de partida, aún no hay alineaciones suyas.`;

  /* El resumen ya no repite la base del dibujo: la dice una vez el campograma (27/11/2026, ronda 11, análisis). */
  const dibujoDelResumen = `Once probable en ${dibujoConNombre}${onceAMedias && onceSugeridoVivo ? ` · ${onceResumen.titulares} marcados a mano y el resto propuesto` : ""}`;

  /* Del resumen a la ficha: la clave del once → su fila de la plantilla. */
  const abreDelOnce = useCallback(
    (clave: string) => {
      const ficha = plantillaCampo.find((player) => playerKey(player) === clave);

      if (ficha) openPlayer(ficha);
    },
    [plantillaCampo, openPlayer],
  );

  /* El jugador abierto, en Wyscout: sólo si es del equipo cuyos perfiles hay. */
  const perfilDelEditado =
    editForm && !isCreating ? (perfilesPorFicha.get(idDeJugador(editForm)) ?? null) : null;

  /* Su plantilla entera, para cruzar su nombre con Opta uno a uno («Cómo define»). */
  const equipoDelEditado = editForm?.NOMBRE_EQUIPO || selectedTeam;
  const plantillaDelEditado = useMemo(
    () => players.filter((p) => p.NOMBRE_EQUIPO === equipoDelEditado),
    [players, equipoDelEditado],
  );

  /* Lo que dice BeSoccer de esta temporada, para explicar si no cuadra con Wyscout. */
  const besoccerDelEditado = (() => {
    if (!editForm || !statsDoc) return null;

    const actual = (findStats(statsDoc, editForm)?.temporadas ?? []).find((t) => t.temporada === statsDoc.temporada);

    return actual ? { partidos: actual.partidos, minutos: actual.minutos } : null;
  })();

  /* Cómo llega el rival: tabla, su campo en el partido, forma, dibujo, goles. */
  const vistazoRival = useMemo(() => {
    const partido = enfrentamientoDe(ordenRivales, selectedTeam);

    /* Sólo si el partido está por venir: el de la vuelta pasada no dice dónde se juega el siguiente. */
    const enCasa = partido && partido.grupo !== JUGADO ? partido.local : null;

    return vistazoDe(findInforme(informeDoc, selectedTeam), enCasa);
  }, [informeDoc, ordenRivales, selectedTeam]);

  /*
  | El rival en una frase (17/11/2026, jueces de marketing): lo más fuerte y lo
  | más flojo contra la categoría (Wyscout, la misma frase de «Cómo llega»); sin
  | Wyscout, su sitio en la tabla y su racha (BeSoccer).
  */
  /*
  | 27/11/2026 (ronda 10, fútbol): con las tablas de Opta, como «Cómo llega» y
  | la tira del Scout colectivo: sin ellas, el titular contaba el PPDA y el
  | Goles − xG de Wyscout y no casaba con la franja de debajo.
  */
  const { tablas: tablasOpta } = useOptaLigero();
  const titularDelRival = useMemo(() => {
    if (!selectedTeam) return "";

    const conDato = perfilesRival
      ? fuerteYFlojoDelRival(selectedTeam, perfilesRival.aspectos ?? [], perfilesRival.equipos ?? 0, tablasOpta).conDato
      : "";

    if (conDato) return `${conDato}.`;

    const frase = fraseDelVistazo(vistazoRival);

    return frase ? `${selectedTeam}: ${frase.replace(/\.$/, "")}.` : "";
  }, [perfilesRival, selectedTeam, vistazoRival, tablasOpta]);

  /*
  | EL RIVAL EN UNA LÍNEA (16/12/2026, jueces de fútbol, análisis y
  | marketing): antes del campograma, cómo llega, su arma y dónde hacerle
  | daño, cada una con su cifra. Los mismos datos que los bloques de abajo:
  | «Cómo llega» (tabla y racha), «Dónde nos hacen daño» (`useAmenazaDelRival`,
  | la misma llamada que VistazoRival), «Lo que le hace distinto» (lo flojo,
  | `fuerteYFlojoDelRival`) y el primer explotable de «El once de un vistazo».
  */
  const amenazaDelRival = useAmenazaDelRival(selectedTeam, [], titularesSuyosDuelos);
  const clavesDelRival = useMemo((): ClaveDelRival[] => {
    if (!selectedTeam) return [];
    const claves: ClaveDelRival[] = [];
    const coma = (v: number) => v.toLocaleString("es-ES", { maximumFractionDigits: 1 });

    const tabla = vistazoRival?.tabla;
    const forma = vistazoRival?.forma ?? [];
    if (tabla) {
      const ganados = forma.filter((r) => r.resultado === "G").length;
      claves.push({
        rotulo: "Cómo llega",
        texto: `${tabla.puesto}.º con ${tabla.puntos} ${tabla.puntos === 1 ? "punto" : "puntos"}${forma.length >= 3 ? `, ${ganados === 0 ? "ninguna victoria" : `${ganados} ${ganados === 1 ? "victoria" : "victorias"}`} en sus últimos ${forma.length}` : ""}`,
        ancla: "#como-llega",
        color: "var(--rmcf-gold-ink, #C8A96B)",
        /* 17/12/2026 (estilo visual común): la cifra en grande, con sus últimos resultados en el micrográfico (3 la victoria, 1 el empate). */
        cifra: `${tabla.puesto}.º`,
        unidad: `${tabla.puntos} ${tabla.puntos === 1 ? "pt" : "pts"}`,
        pie: forma.length >= 3 ? `${ganados === 0 ? "ninguna victoria" : `${ganados} ${ganados === 1 ? "victoria" : "victorias"}`} en sus últimos ${forma.length}` : undefined,
        /* 27/12/2026 (análisis y marketing): las barras grises no decían qué pasó; ahora pastillas V/E/D con su marcador. */
        forma: forma.length >= 2 ? forma : undefined,
      });
    }

    const arma = amenazaDelRival[0];
    if (arma) {
      const barra = arma.barras?.[0];
      const texto =
        arma.clave === "centros" && barra
          ? `el centro${arma.jugador ? `, con ${arma.jugador}` : ""}: ${coma(barra.valor)} ${barra.nombre.toLowerCase()} (mediana del grupo ${coma(barra.mediana)})`
          : arma.dato.replace(/\s*\([^()]*\)\s*$/, "");
      claves.push({
        /* 17/12/2026 (2.ª vuelta, fútbol): «Su arma» chocaba con el «su arma es el córner en corto» de ABP; aquí es su vía principal en juego. */
        rotulo: arma.clave === "centros" && barra ? "Su vía principal: el centro" : "Su vía principal",
        texto,
        fuente: arma.clave === "xg" ? "Opta, temporada" : "Wyscout, temporada",
        color: chipInk("#F87171"),
        /* 17/12/2026 (estilo visual común): con barra, su cifra en grande y el cambio frente a la mediana del grupo (neutro). */
        ...(barra
          ? {
              cifra: coma(barra.valor),
              pie: `${barra.nombre.toLowerCase()} · mediana ${coma(barra.mediana)}`,
              frenteMediana: barra.mediana ? (barra.valor / barra.mediana - 1) * 100 : null,
            }
          : {}),
      });
    }

    const flojo = perfilesRival ? fuerteYFlojoDelRival(selectedTeam, perfilesRival.aspectos ?? [], perfilesRival.equipos ?? 0, tablasOpta).flojo : "";
    const explotable = resumenDelOnce.flatMap((l) => l.fichas).find((f) => f.veredicto?.tipo === "explotable" && !f.muestraCorta);
    const partes = [
      flojo ? `su ${flojo.replace(/^(.)/, (c) => c.toLowerCase())}` : "",
      explotable?.veredicto ? `${explotable.nombre}, ${explotable.puesto} (${explotable.veredicto.corto ?? explotable.veredicto.porque})` : "",
    ].filter(Boolean);
    /*
    | 17/12/2026 (2.ª vuelta, fútbol): la tercera tarjeta no tenía cifra. Con el
    | explotable del once, su percentil en grande («P20») y debajo la métrica y
    | el jugador; la frase entera, al ⓘ.
    */
    const corto = explotable?.veredicto?.corto ?? "";
    const pDelExplotable = /\bP(\d{1,3})\b/.exec(corto)?.[0];
    if (partes.length)
      claves.push({
        rotulo: "Dónde hacerle daño",
        texto: partes.join(" y "),
        fuente: "Wyscout",
        color: chipInk("#34D399"),
        /*
        | 27/12/2026 (los tres jueces): «P12 de su puesto» en grande no se
        | entendía. A la vista, el jugador y la cifra («A. Campeny, central:
        | duelos aéreos ganados 45,0 %»); el percentil, en pequeño debajo.
        */
        ...(explotable && pDelExplotable
          ? (() => {
              const trozos = corto.replace(/\s*·\s*P\d{1,3}\b/, "").split(/\s*·\s*/).filter(Boolean);
              const metrica = (trozos[0] ?? "").toLowerCase();
              const valor = trozos.slice(1).join(" · ");
              return {
                frase: `${explotable.nombre}, ${explotable.puesto}: ${metrica}${valor ? ` ${valor}` : ""}`,
                fraseDetalle: `${pDelExplotable} de su puesto en la categoría (100 = el mejor) · Wyscout`,
              };
            })()
          : {}),
      });

    return claves;
  }, [selectedTeam, vistazoRival, amenazaDelRival, perfilesRival, tablasOpta, resumenDelOnce]);

  /*
  | Bajas y apercibidos (21/10/2026), lo primero que se mira para cerrar el
  | once probable. Lo pidió el experto de fútbol.
  |
  | - Fuera: lo que la hoja dice en ESTADO cuando no es «ACTIVO» (lesionado,
  |   baja…), que lo escribe el cuerpo técnico.
  | - A una amarilla: en Primera y Segunda RFEF el ciclo es de cinco (la
  |   quinta, la décima… suspenden un partido), así que 4, 9, 14 amarillas de
  |   esta temporada en BeSoccer.
  | - Roja: quien la ha visto esta temporada. No se dice «sancionado»: BeSoccer
  |   no trae de qué partido es ni cuánto le cayó.
  | Sin nada de eso la casilla no sale.
  */
  /*
  | LOS NOMBRES DE SU PLANTILLA, CON EL COMPLETO (30/11/2026, jueces de
  | marketing): para que «M. Sanhaji» (Wyscout) o «Mouhamadou Keita» (Opta)
  | salgan como en su ficha, «Moha» y «Moha Keita». Ver lib/rivals/nombre-jugador.
  */
  const fichasNombreRival = useMemo(
    () =>
      players
        .filter((p) => p.NOMBRE_EQUIPO === selectedTeam)
        .map((p) => ({ nombre: String(p["NOMBRE DEPORTIVO"] || p.JUGADOR || "").trim(), completo: String(p.JUGADOR ?? "").trim() }))
        .filter((f) => f.nombre),
    [players, selectedTeam],
  );

  /*
  | La ficha de un nombre de otra fuente (BeSoccer, Wyscout, Opta). Antes era la
  | PRIMERA que casaba con `mismoNombreRival`, y «Moha Keita» abría y se
  | escribía como «Moha» (otro jugador, el 21): «MOHA» está contenido en «MOHA
  | KEITA». Ahora manda el nombre idéntico o el cruce de `nombreDeRival`, y si
  | casan dos fichas, ninguna (30/11/2026).
  */
  const fichaRivalDe = useCallback(
    (nombre: string): RivalPlayer | null => {
      const suyos = players.filter((p) => p.NOMBRE_EQUIPO === selectedTeam);
      const deportivo = nombreDeRival(nombre, fichasNombreRival);
      const directa = suyos.filter((p) => String(p["NOMBRE DEPORTIVO"] || p.JUGADOR || "").trim() === deportivo);

      if (directa.length === 1) return directa[0];

      const parecidas = suyos.filter((p) => mismoNombreRival(String(p["NOMBRE DEPORTIVO"] || p.JUGADOR || ""), nombre));

      return parecidas.length === 1 ? parecidas[0] : null;
    },
    [players, selectedTeam, fichasNombreRival],
  );

  /*
  | CARAS NUEVAS EN SU ONCE (07/12/2026, idea de X): titulares por primera vez
  | o que vuelven tras 3+ partidos sin jugar en sus 2 últimos (Opta). La franja
  | va encima del once probable y su ficha del campograma lleva «NUEVO».
  */
  const plantillaDelRival = useMemo(() => players.filter((p) => p.NOMBRE_EQUIPO === selectedTeam), [players, selectedTeam]);
  const carasNuevasDatos = useCarasNuevas(selectedTeam, plantillaDelRival, idDeJugador);

  /*
  | EL ONCE A MANO, CONTRA LO HABITUAL (16/12/2026, jueces de fútbol): «va
  | marcado a mano en 3-4-3, pero su sistema más usado es el 4-2-3-1 (7 de 15)
  | y deja fuera a Víctor García (10 de 12) y a Pascu (12 de 12)». Con el once
  | entero marcado a mano, se avisa arriba del campograma si el dibujo no es su
  | más usado (salvo que lo espere el analista tras un cambio de entrenador) o
  | si se queda fuera alguien titular en 8 de cada 10 de sus últimos partidos
  | (Opta, la base de «Su once probable · quién juega siempre»), con un toque
  | al «Once probable sugerido».
  */
  const onceAManoContraLoHabitual = (() => {
    if (pitchTeam !== selectedTeam || onceSugeridoVivo || onceResumen.titulares < ONCE_COMPLETO) return null;
    const otroDibujo = Boolean(once.doc.dibujo && dibujoSuyo && once.doc.dibujo !== dibujoSuyo && !casaConAnalista);
    const fijosFuera = carasNuevasDatos.fijos
      .filter((f) => f.de >= 5 && f.titular / f.de >= 0.8 && !titularesClavesFicha.has(f.clave))
      /* Lesionado, sancionado o de baja: no es que se le deje fuera (02/01/2027). */
      .filter((f) => {
        const ficha = plantillaDelRival.find((p) => idDeJugador(p) === f.clave);
        return !(ficha && once.doc.ausencias?.[playerKey(ficha)]);
      })
      .map((f) => {
        const ficha = plantillaDelRival.find((p) => idDeJugador(p) === f.clave);
        const nombre = ficha ? conTildes(nombrePropio(String(ficha["NOMBRE DEPORTIVO"] || ficha.JUGADOR || "").trim())) : f.jugador;
        return `${nombre} (titular en ${f.titular} de ${f.de})`;
      });
    if (!otroDibujo && fijosFuera.length === 0) return null;
    const partes = [
      otroDibujo ? `va en ${once.doc.dibujo} y ${sistemaWyscout?.reciente ? "su sistema de ahora" : "su sistema más usado"} es el ${dibujoSuyo}${baseDelSistema ? ` (${baseDelSistema})` : ""}` : "",
      fijosFuera.length ? `deja fuera a ${fijosFuera.length === 1 ? fijosFuera[0] : `${fijosFuera.slice(0, -1).join(", ")} y ${fijosFuera[fijosFuera.length - 1]}`}, en sus últimos partidos según Opta` : "",
    ].filter(Boolean);
    return `Once marcado a mano distinto de lo habitual: ${partes.join("; ")}. Revisar.`;
  })();
  const nuevoDe = useCallback(
    (player: RivalPlayer) => {
      const c = carasNuevasDatos.porFicha.get(idDeJugador(player));
      return c ? `Nuevo en su once: ${c.motivo === "vuelve" ? `vuelve tras ${c.ausente} sin jugar` : c.motivo === "debut" ? "debuta" : "primera titularidad"}` : "";
    },
    [carasNuevasDatos],
  );

  /*
  | Sus laterales en el plano ataque-defensa (04/12/2026, idea de X): el nombre
  | de Wyscout con el de su ficha, y los titulares del once que caen en
  | «ofensivo» («sube mucho y defiende poco: atacar su espalda»).
  */
  const fichaPorWyscout = useMemo(() => {
    const m = new Map<string, RivalPlayer>();
    for (const player of players) {
      if (player.NOMBRE_EQUIPO !== selectedTeam) continue;
      const perfil = perfilesPorFicha.get(idDeJugador(player));
      if (perfil) m.set(perfil.jugador, player);
    }
    return m;
  }, [players, perfilesPorFicha, selectedTeam]);

  /* 15/12/2026 (jueces, fútbol): el puesto de su once marcado («carrilero izquierdo»), para el plano de laterales. */
  const puestoDeLateral = useCallback(
    (wyscout: string) => {
      const ficha = fichaPorWyscout.get(wyscout);
      const bloque = ficha ? dibujoDeCampo(dibujoDelEquipo).find((b) => b.key === titularesEnSuHueco.asignados[playerKey(ficha)]) : undefined;
      return bloque ? puestoDelBloque(bloque) : "";
    },
    [fichaPorWyscout, dibujoDelEquipo, titularesEnSuHueco],
  );

  const nombreDeLateral = useCallback(
    (wyscout: string) => {
      const ficha = fichaPorWyscout.get(wyscout);
      const suyo = ficha ? String(ficha["NOMBRE DEPORTIVO"] || ficha.JUGADOR || "").trim() : "";
      return suyo ? conTildes(nombrePropio(suyo)) : wyscout;
    },
    [fichaPorWyscout],
  );

  /*
  | FONDO DE ARMARIO (30/12/2026, idea de X): su once probable y sus bajas de
  | la hoja con el nombre de Wyscout, que es con el que se mide.
  */
  const titularesWyscout = useMemo(
    () =>
      pitchTeam === selectedTeam
        ? plantillaDelRival.filter((p) => titularesVistosSet.has(playerKey(p))).map((p) => perfilesPorFicha.get(idDeJugador(p))?.jugador ?? "").filter(Boolean)
        : [],
    [pitchTeam, selectedTeam, plantillaDelRival, titularesVistosSet, perfilesPorFicha],
  );
  const bajasWyscout = useMemo(
    () => plantillaDelRival.filter((p) => bajaDe(p)).map((p) => perfilesPorFicha.get(idDeJugador(p))?.jugador ?? "").filter(Boolean),
    [plantillaDelRival, perfilesPorFicha],
  );

  /* SUS CENTRALES (01/01/2027, idea de X): los del once probable que ocupan un hueco de central, por clave de ficha. */
  const centralesProbables = useMemo(() => {
    if (pitchTeam !== selectedTeam) return [];
    const bloques = dibujoDeCampo(dibujoDelEquipo);
    return plantillaDelRival
      .filter((p) => {
        const bloque = bloques.find((b) => b.key === titularesEnSuHueco.asignados[playerKey(p)]);
        return bloque ? puestoDelBloque(bloque) === "central" : false;
      })
      .map((p) => idDeJugador(p));
  }, [pitchTeam, selectedTeam, plantillaDelRival, dibujoDelEquipo, titularesEnSuHueco]);

  const lateralesQueSuben = useMemo(() => {
    const plano = pitchTeam === selectedTeam ? perfilesRival?.laterales : null;
    if (!plano) return [];
    return plantillaCampo.flatMap((player) => {
      if (!titularesVistosSet.has(playerKey(player))) return [];
      const perfil = perfilesPorFicha.get(idDeJugador(player));
      const punto = perfil ? plano.puntos.find((p) => p.suyo && p.jugador === perfil.jugador) : undefined;
      if (!punto || cuadranteDe(punto, plano) !== "ofensivo") return [];
      return [{ player, nombre: nombreDeLateral(punto.jugador), punto }];
    });
  }, [pitchTeam, selectedTeam, perfilesRival, plantillaCampo, titularesVistosSet, perfilesPorFicha, nombreDeLateral]);

  const avisosRival = useMemo(() => {
    const suyos = players.filter((player) => player.NOMBRE_EQUIPO === selectedTeam);
    const nombre = (player: RivalPlayer) => conTildes(player["NOMBRE DEPORTIVO"] || player.JUGADOR || "");

    const fuera: { nombre: string; estado: string }[] = [];
    const apercibidos: { nombre: string; amarillas: number; dorsal: string }[] = [];
    const rojas: { nombre: string; rojas: number }[] = [];

    for (const player of suyos) {
      const estado = textoUtil(player.ESTADO).toUpperCase();

      /*
      | «NO EN PLANTILLA» (se fue del club) ya sale en «Ya no están» de la lista, no aquí (29/10/2026).
      | 08/11/2026 (jueces): también las etiquetas de su ficha («Lesionado»,
      | «Tocado»), que es donde el cuerpo técnico las marca: Yago Cantero
      | estaba lesionado en su ficha y no salía aquí.
      */
      const baja = bajaDe(player as unknown as Record<string, unknown>);

      if (estado && estado !== "ACTIVO" && estado !== "NO EN PLANTILLA") fuera.push({ nombre: nombre(player), estado: estado.toLowerCase() });
      else if (baja) fuera.push({ nombre: nombre(player), estado: baja === "tocado" ? "tocado, duda" : baja });

      const temporada = statsDoc
        ? (findStats(statsDoc, player)?.temporadas ?? []).find((t) => t.temporada === statsDoc.temporada)
        : undefined;

      /* Quien ya se fue tampoco está «a una amarilla» (30/11/2026). */
      if (!temporada || estado === "NO EN PLANTILLA") continue;

      if (temporada.amarillas % CICLO_AMARILLAS === CICLO_AMARILLAS - 1) {
        apercibidos.push({ nombre: nombre(player), amarillas: temporada.amarillas, dorsal: textoUtil(player.DORSAL) });
      }

      /* Una roja pasada no es una baja ni un apercibimiento: no se pinta (experto de fútbol, 29/10/2026). */
    }

    /*
    | EL MISMO JUGADOR DOS VECES, O DOS QUE SE LLAMAN PARECIDO (30/11/2026,
    | jueces): en el Jaén «MOHA» y «MOHA KEITA» salían seguidos y parecían uno
    | repetido. Son dos (Mohamed Sanhaji, 21, y Mouhamadou Keita, 19, con 4
    | amarillas cada uno en BeSoccer). Con el mismo dorsal y un nombre dentro
    | del otro, es una fila repetida de la hoja: sale una vez. Si el dorsal es
    | distinto, cada uno con su dorsal, para que se vea que son dos.
    */
    const conDorsal = <T extends { nombre: string; dorsal?: string }>(lista: T[]): T[] => {
      const quedan = lista.filter(
        (uno, i) => !lista.some((otro, j) => j < i && otro.dorsal && otro.dorsal === uno.dorsal && mismoNombreRival(otro.nombre, uno.nombre)),
      );

      return quedan.map((uno) =>
        uno.dorsal && quedan.some((otro) => otro !== uno && mismoNombreRival(otro.nombre, uno.nombre)) ? { ...uno, nombre: `${uno.nombre} (${uno.dorsal})` } : uno,
      );
    };
    const apercibidosVistos = conDorsal(apercibidos).map(({ nombre, amarillas }) => ({ nombre, amarillas }));

    /* Primero los que no juegan seguro; los tocados (duda), después. */
    fuera.sort((a, b) => Number(/tocado/.test(a.estado)) - Number(/tocado/.test(b.estado)));

    return fuera.length || apercibidosVistos.length || rojas.length ? { fuera, apercibidos: apercibidosVistos, rojas } : null;
  }, [players, selectedTeam, statsDoc]);

  /*
  | Estadísticas del jugador y, con ellas, su ficha en BeSoccer.
  |
  | El enlace lo llevaba el PDF del once y no la pantalla, que es donde más se
  | usa: es a donde se va cuando el vídeo propio no basta —ahí están los datos
  | partido a partido y los vídeos de BeSoccer—. La URL no está en la hoja: la
  | trae el documento de estadísticas, que es quien sabe con qué ficha se ha
  | emparejado a cada uno.
  */
  const statsDelJugador = useMemo(
    () => (editForm ? findStats(statsDoc, editForm) : null),
    [statsDoc, editForm],
  );

  const besoccerDelJugador = statsDelJugador?.url
    ? enlaceAbrible(statsDelJugador.url)
    : "";

  /*
  | El once vive por equipo: la ficha sólo lo ofrece si el jugador es del
  | equipo que hay en el campo. Con un jugador de otro equipo (búsqueda global)
  | no hay nada que marcar sin escribir en el once que no es.
  */
  const onceDelJugador = useMemo(() => {
    if (!editForm || isCreating) return null;

    if (editForm.NOMBRE_EQUIPO !== pitchTeam) return null;

    const key = playerKey(editForm);

    return {
      estado: (once.ausencia(key) ?? once.estado(key)) as EstadoFicha,
      marcar: (siguiente: EstadoFicha) =>
        siguiente === "lesionado" || siguiente === "sancionado" || siguiente === "baja"
          ? once.marcarAusencia(key, siguiente)
          : once.marcar(key, siguiente),
    };
  }, [editForm, isCreating, once, pitchTeam]);

  /*
  |--------------------------------------------------------------------------
  | NAVEGACIÓN
  |--------------------------------------------------------------------------
  */

  const selectedIndex = selectedPlayer
    ? listPlayers.findIndex(
        (player) => idDeJugador(player) === idDeJugador(selectedPlayer),
      )
    : -1;

  const navigatePlayer = useCallback(
    async (direction: number) => {
      if (selectedIndex === -1 || listPlayers.length === 0) return;

      const nextIndex = selectedIndex + direction;

      if (nextIndex < 0 || nextIndex >= listPlayers.length) return;

      /* Sólo un jugador nuevo sin añadir se puede perder. Los cambios de uno
         que ya existe se guardan solos y `openPlayer` manda lo pendiente
         antes de cambiar: preguntar «¿descartar?» asustaba por nada
         (19/10/2026), como ya hace `closePlayer`. */
      if (isCreating && isDirty) {
        const confirmed = await confirmar(
          "El jugador nuevo no se ha añadido todavía. ¿Descartarlo?",
        );

        if (!confirmed) return;
      }

      openPlayer(listPlayers[nextIndex]);
    },
    [selectedIndex, listPlayers, openPlayer, isDirty, isCreating],
  );

  /*
  |--------------------------------------------------------------------------
  | TECLADO
  |--------------------------------------------------------------------------
  | Las flechas no deben navegar entre jugadores mientras se está escribiendo
  | dentro de un campo del formulario.
  */

  useEffect(() => {
    if (!editForm) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;

      const typing =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        target?.isContentEditable;

      if (event.key === "Escape") {
        /* Con otra ventana encima (el aviso de guardado, las etiquetas…) el
           Escape es para ella: cerraba la ficha entera de debajo (19/10/2026). */
        if (event.defaultPrevented || document.querySelectorAll('[aria-modal="true"]').length > 1) return;

        closePlayer();
        return;
      }

      if (typing || isCreating) return;

      if (event.key === "ArrowLeft") navigatePlayer(-1);
      if (event.key === "ArrowRight") navigatePlayer(1);
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [editForm, isCreating, navigatePlayer, closePlayer]);

  /*
  |--------------------------------------------------------------------------
  | AUTOGUARDADO DE LA FICHA
  |--------------------------------------------------------------------------
  |
  | Una ficha de rival se rellena a trozos: se ve un vídeo, se anota una
  | debilidad, se cambia de jugador con las flechas. Ahí es donde un
  | «Guardar» olvidado se lleva el trabajo, así que lo escrito sale solo unos
  | segundos después.
  |
  | Sólo para jugadores que ya existen. Dar de alta a uno nuevo sigue siendo
  | un botón: autoguardar un formulario a medias crearía una fila en la hoja
  | por cada pausa al teclear.
  */

  /*
  | Releer **una fila**, no la plantilla.
  |
  | `?jugador=` lo resuelve el servidor (`app/api/rivals/route.ts`): a Google
  | le pide lo de siempre, pero al navegador le devuelve el jugador y ya. Eran
  | 290 KB por comprobación. `fresco=1` sigue siendo obligatorio: una copia,
  | por reciente que sea, no puede decir si una escritura ha llegado.
  */
  const releerJugador = useCallback(async (id: string) => {
    const relectura = await fetch(
      `${RIVALS_API_URL}?action=rivalesPlantillas&jugador=${encodeURIComponent(
        id,
      )}&fresco=1`,
      { cache: "no-store" },
    );

    if (!relectura.ok) return null;

    const fila = await relectura.json();

    if (!fila || typeof fila !== "object" || Array.isArray(fila)) return null;

    return fila as Record<string, unknown>;
  }, []);

  /* Qué forma tenía lo último que se comprobó bien, por jugador. */
  const formaComprobada = useRef(new Map<string, string>());

  /*
  | Las columnas de la hoja: las que traen las filas de la plantilla (07/10/2026).
  | La ficha ya no espera a la hoja (va a una cola y se escribe por detrás), así
  | que la comprobación de «columna sin cabecera» se hace contra éstas, al
  | momento, en vez de releer la hoja (14-18 s cada vez).
  */
  const columnasHoja = useMemo(() => {
    const todas = new Set<string>();
    for (const p of players) for (const k of Object.keys(p)) todas.add(k);
    return todas;
  }, [players]);

  /* Mientras haya fichas en la cola, se mira cada poco si han llegado a la hoja o si algo falla. */
  const [colaPendiente, setColaPendiente] = useState(false);

  const avisadosCola = useRef(new Set<string>());

  useEffect(() => {
    if (!colaPendiente) return;

    let vivo = true;

    const mira = async () => {
      try {
        const lista = (await fetch(`${RIVALS_API_URL}?action=estadoColaRivales`, { cache: "no-store" }).then((r) => r.json())) as {
          id: string;
          nombre: string;
          intentos: number;
          error: string;
        }[];

        if (!vivo || !Array.isArray(lista)) return;

        for (const item of lista) {
          if (item.intentos >= 2 && item.error && !avisadosCola.current.has(item.id)) {
            avisadosCola.current.add(item.id);

            toast.error(`La ficha de ${item.nombre || item.id} no ha entrado en la hoja`, {
              id: `cola-${item.id}`,
              duration: 20000,
              description: `Está guardada aquí y se sigue reintentando sola. La hoja dice: ${explicaErrorScript(item.error)}`,
            });
          }
        }

        if (!lista.length) setColaPendiente(false);
      } catch {
        /* sin red: se mira en la siguiente vuelta */
      }
    };

    const reloj = window.setInterval(() => void mira(), 15_000);

    return () => {
      vivo = false;
      window.clearInterval(reloj);
    };
  }, [colaPendiente]);

  const escribirJugador = useCallback(
    async (form: RivalPlayer | null) => {
      if (!form) return true;

      /*
      | Sin `ID_JUGADOR` no hay fila donde escribir. Antes esto devolvía `true`
      | y el autoguardado enseñaba «guardado» sin haber mandado nada: lo
      | escrito en la ficha se perdía al cerrarla. No se trata como alta
      | (`crearRivalJugador`): la fila ya existe en la hoja, sólo le falta el
      | ID, y darla de alta la duplicaría. Se dice claro y no se da por bueno.
      */
      if (!form.ID_JUGADOR) {
        toast.error("Esta ficha no está enlazada con la hoja", {
          id: `ficha-sin-id-${form.NOMBRE_EQUIPO ?? ""}-${form.JUGADOR ?? ""}`,
          description:
            "A su fila de la hoja le falta el identificador del jugador (columna ID_JUGADOR) y los cambios no se pueden guardar. Copia lo escrito antes de cerrarla y avisa a quien mantiene la hoja.",
        });

        return false;
      }

      const response = await fetch(RIVALS_API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "guardarRivalJugador",
          player: form,
        }),
      });

      const result = await response.json();

      if (!result.success) {
        /* El error de la hoja, traducido a algo accionable. */
        throw new Error(explicaErrorScript(result.error));
      }

      if (result.encolado) setColaPendiente(true);

      /*
      | Con la cola, «releer» es lo que la hoja va a guardar: lo enviado menos
      | lo que no tiene columna. El save-guard compara igual que antes y avisa
      | igual de las columnas perdidas, pero sin esperar a Google.
      */
      const releerAhora =
        result.encolado && columnasHoja.size
          ? async () => Object.fromEntries(Object.entries(form).filter(([k]) => columnasHoja.has(k))) as Record<string, unknown>
          : () => releerJugador(form.ID_JUGADOR);

      /*
      | La comprobación sólo cuando puede decir algo nuevo.
      |
      | Se hacía en **cada** guardado, y un guardado es cada pausa al
      | teclear: una lectura de la hoja sin caché por cada frase escrita.
      | Medido el 06/09/2026, esa lectura tarda unos cinco segundos con el
      | script caliente y hasta un minuto en frío, así que la ficha pasaba más
      | tiempo comprobando lo ya comprobado que escribiendo. Y como Apps
      | Script atiende de uno en uno, esa relectura además retrasaba el
      | guardado siguiente.
      |
      | Lo que la comprobación detecta —una columna que la hoja no tiene, un
      | campo que vuelve en blanco— es un problema de **la forma** de lo que
      | se manda, no de un texto concreto: si «FORTALEZAS» llegó hace diez
      | segundos, va a llegar ahora. Así que se comprueba cuando cambia esa
      | forma: la primera vez de cada ficha y cada vez que un campo estrena
      | contenido. El tramo de longitud entra en la huella para no perder los
      | truncados, que es lo único que sí depende de lo escrito.
      */
      const huella = huellaDeForma(form);

      if (formaComprobada.current.get(form.ID_JUGADOR) === huella) {
        setPlayers((current) =>
          current.map((player) =>
            player.ID_JUGADOR === form.ID_JUGADOR ? form : player,
          ),
        );

        setPristineForm(JSON.stringify(form));

        return true;
      }

      const verificacion = await verificarGuardado({
        titulo: `Jugador rival · ${
          form["NOMBRE DEPORTIVO"] || form.JUGADOR
        }`,
        enviado: form as unknown as Record<string, unknown>,
        modoAuto: true,
        releer: releerAhora,
      });

      /*
      | La forma sólo se da por comprobada cuando de verdad se ha comparado.
      | `ok` sin `verificado` es «no he podido releer» —un corte de red, la
      | hoja caída— y apuntarlo aquí dejaría a esa ficha sin comprobar en toda
      | la sesión, que es justo lo que este atajo no puede permitirse.
      */
      if (verificacion.ok && verificacion.verificado) {
        formaComprobada.current.set(form.ID_JUGADOR, huella);
      }

      if (verificacion.ok) {
        setPlayers((current) =>
          current.map((player) =>
            player.ID_JUGADOR === form.ID_JUGADOR ? form : player,
          ),
        );

        setPristineForm(JSON.stringify(form));
      }

      return verificacion.ok;
    },
    [verificarGuardado, releerJugador, columnasHoja],
  );

  const autoFicha = useAutoSave<RivalPlayer | null>({
    value: editForm,
    enabled: Boolean(editForm) && !isCreating,
    debounce: 1800,
    save: escribirJugador,
  });

  /*
  |--------------------------------------------------------------------------
  | ETIQUETAS SIN ABRIR LA FICHA
  |--------------------------------------------------------------------------
  |
  | Etiquetar es lo que más se repite en esta pantalla: se recorre la
  | plantilla del rival de arriba abajo poniendo «el rápido» aquí y «lento»
  | allá. Hacerlo obligaba a abrir la ficha entera, buscar la franja,
  | desplegar el catálogo, cerrar y volver a la lista, doce veces seguidas.
  |
  | Ahora se toca la chapa —o el «+» si no tiene ninguna— y se abre este
  | pop-up encima de la lista, igual que la marca del once se cambia sin
  | entrar en la ficha. Escribe en la misma columna IMPACTO y por el mismo
  | camino que la ficha (`escribirJugador`), así que se guarda solo.
  */
  const [etiquetasForm, setEtiquetasForm] = useState<RivalPlayer | null>(null);

  const autoEtiquetas = useAutoSave<RivalPlayer | null>({
    value: etiquetasForm,
    enabled: Boolean(etiquetasForm),
    /* Más corto que en la ficha: aquí se pulsan chapas, no se escribe. */
    debounce: 900,
    save: escribirJugador,
  });

  /* Abrir otro jugador no es una edición: se toma como nueva base. */
  const idEtiquetas = etiquetasForm?.ID_JUGADOR ?? "";
  const idEtiquetasAnterior = useRef(idEtiquetas);

  useEffect(() => {
    if (idEtiquetasAnterior.current === idEtiquetas) return;

    idEtiquetasAnterior.current = idEtiquetas;

    autoEtiquetas.sync();
  }, [idEtiquetas, autoEtiquetas]);

  /*
  | Al cerrar se consolida lo pendiente antes de soltar el formulario: el
  | retardo a medias se llevaría la última chapa pulsada.
  */
  const cerrarEtiquetas = useCallback(async () => {
    await autoEtiquetas.flush();

    setEtiquetasForm(null);
  }, [autoEtiquetas]);

  /*
  | La chapa se pinta al momento y el guardado va detrás. Es lo mismo que hace
  | la marca del once: a cinco segundos por escritura, esperar a la hoja para
  | pintar una píldora haría el gesto inservible.
  |
  | Se toca también la lista, no sólo el formulario del pop-up: detrás del
  | velo están la fila y el campograma, y la chapa nueva tiene que verse ahí
  | al cerrar sin esperar a que vuelva la hoja.
  */
  const cambiaEtiquetas = useCallback(
    (tag: PlayerTag) => {
      if (!etiquetasForm) return;

      const siguiente: RivalPlayer = {
        ...etiquetasForm,
        IMPACTO: toggleTagValue(etiquetasForm.IMPACTO, tag),
      };

      setEtiquetasForm(siguiente);

      setPlayers((current) =>
        current.map((player) =>
          player.ID_JUGADOR === siguiente.ID_JUGADOR ? siguiente : player,
        ),
      );
    },
    [etiquetasForm],
  );

  /* Escape cierra el pop-up. El de la ficha no vale: aquél sólo escucha con
     la ficha abierta, y aquí no lo está. */
  useEffect(() => {
    if (!etiquetasForm) return;

    const alPulsar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") void cerrarEtiquetas();
    };

    window.addEventListener("keydown", alPulsar);

    return () => window.removeEventListener("keydown", alPulsar);
  }, [etiquetasForm, cerrarEtiquetas]);

  /*
  | Sólo se puede etiquetar desde la lista a quien tiene fila en la hoja: sin
  | `ID_JUGADOR` no hay dónde escribir, y ésos se arreglan desde la ficha.
  */
  const abrirEtiquetasDe = useCallback(
    (player: RivalPlayer) =>
      player.ID_JUGADOR ? () => setEtiquetasForm(player) : undefined,
    [],
  );

  useEffect(() => {
    flushFicha.current = autoFicha.flush;
  }, [autoFicha.flush]);

  /* Abrir otra ficha no es una edición: se toma como nueva base. */
  const idFicha = editForm?.ID_JUGADOR ?? "";
  const idFichaAnterior = useRef(idFicha);

  useEffect(() => {
    if (idFichaAnterior.current === idFicha) return;

    idFichaAnterior.current = idFicha;

    autoFicha.sync();
  }, [idFicha, autoFicha]);

  /*
  |--------------------------------------------------------------------------
  | GUARDAR
  |--------------------------------------------------------------------------
  */

  const savePlayer = async () => {
    if (!editForm) return;

    if (!editForm.JUGADOR.trim() && !editForm["NOMBRE DEPORTIVO"].trim()) {
      toast.error("Indica al menos el nombre del jugador.");
      return;
    }

    try {
      setSaving(true);

      const action = isCreating
        ? "crearRivalJugador"
        : "guardarRivalJugador";

      const timestamp = Date.now();

      const playerToSave: RivalPlayer = {
        ...editForm,

        ID_JUGADOR: editForm.ID_JUGADOR || `RIV-JUG-${timestamp}`,
        ID_EQUIPO: editForm.ID_EQUIPO || `RIV-${timestamp}`,
        NOMBRE_EQUIPO: editForm.NOMBRE_EQUIPO || selectedTeam,
        ESTADO: editForm.ESTADO || "ACTIVO",
      };

      const response = await fetch(RIVALS_API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, player: playerToSave }),
      });

      const result = await response.json();

      if (!result.success) {
        throw new Error(explicaErrorScript(result.error) || "No se pudo guardar");
      }

      /* La hoja escribe por nombre de columna: lo que no tiene cabecera se
         descarta sin que la respuesta lo refleje. Se relee la plantilla y se
         compara antes de cerrar la ficha. */
      const verificacion = await verificarGuardado({
        titulo: `Jugador rival · ${
          playerToSave["NOMBRE DEPORTIVO"] || playerToSave.JUGADOR
        }`,
        enviado: playerToSave as unknown as Record<string, unknown>,
        releer: () => releerJugador(playerToSave.ID_JUGADOR),
      });

      /* Un alta o un guardado a botón sí se comprueban siempre, y con eso
         queda apuntada la forma que el autoguardado ya no tiene que repetir.
         Si la relectura no llegó a hacerse, no hay nada que apuntar. */
      if (verificacion.ok && verificacion.verificado) {
        formaComprobada.current.set(
          playerToSave.ID_JUGADOR,
          huellaDeForma(playerToSave),
        );
      }

      /* Con campos perdidos la ficha se queda abierta y con el texto puesto,
         que es la única copia que queda. */
      if (!verificacion.ok) return;

      if (isCreating) {
        setPlayers((current) => [...current, playerToSave]);
        setSelectedTeam(playerToSave.NOMBRE_EQUIPO);

        toast.success("Jugador añadido correctamente");
      } else {
        setPlayers((current) =>
          current.map((player) =>
            player.ID_JUGADOR === playerToSave.ID_JUGADOR
              ? playerToSave
              : player,
          ),
        );

        toast.success("Jugador guardado correctamente");
      }

      closePlayer(true);
    } catch (error) {
      console.error(error);

      /* El motivo casi nunca está en la app: si la hoja se cae, el mensaje
         dice qué hay que tocar en ella. Tragárselo dejaba «no se pudo
         guardar» a secas y parecía un fallo de la pantalla. */
      toast.error(
        isCreating
          ? "No se pudo añadir el jugador"
          : "No se pudo guardar el jugador",
        { description: error instanceof Error ? error.message : undefined },
      );
    } finally {
      setSaving(false);
    }
  };

  const deletePlayer = async () => {
    if (!editForm) return;

    const playerName = editForm["NOMBRE DEPORTIVO"] || editForm.JUGADOR;

    const confirmed = await confirmar(
      `¿Seguro que quieres eliminar a ${playerName}?`,
    );

    if (!confirmed) return;

    /* Sin esto, un autoguardado pendiente volvería a escribir la fila que se
       acaba de borrar. `sync` da por buena la versión actual sin enviarla. */
    autoFicha.sync();

    try {
      setSaving(true);

      const response = await fetch(RIVALS_API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "eliminarRivalJugador",
          ID_JUGADOR: editForm.ID_JUGADOR,
        }),
      });

      const result = await response.json();

      if (!result.success) {
        throw new Error(explicaErrorScript(result.error) || "No se pudo eliminar");
      }

      setPlayers((current) =>
        current.filter(
          (player) => player.ID_JUGADOR !== editForm.ID_JUGADOR,
        ),
      );

      closePlayer(true);

      toast.success("Jugador eliminado correctamente");
    } catch (error) {
      console.error(error);

      toast.error("No se pudo eliminar el jugador", {
        description: error instanceof Error ? error.message : undefined,
      });
    } finally {
      setSaving(false);
    }
  };

  /*
  |--------------------------------------------------------------------------
  | TOUCH / SWIPE
  |--------------------------------------------------------------------------
  */

  const handleTouchStart = (event: React.TouchEvent) => {
    touchStartX.current = event.touches[0].clientX;
  };

  const handleTouchEnd = (event: React.TouchEvent) => {
    if (touchStartX.current === null || isCreating) {
      touchStartX.current = null;
      return;
    }

    const difference = touchStartX.current - event.changedTouches[0].clientX;

    if (Math.abs(difference) > 60) {
      navigatePlayer(difference > 0 ? 1 : -1);
    }

    touchStartX.current = null;
  };

  const resetFilters = () => {
    setSearch("");
    setActiveTags([]);
  };

  const hasFilters = Boolean(
    search || activeTags.length > 0,
  );

  /* Un puesto de la lista se ve abierto si es el elegido o si se está buscando. */
  const lineaVisible = (clave: string) => hasFilters || lineaAbierta === clave;

  /*
  |--------------------------------------------------------------------------
  | RENDER
  |--------------------------------------------------------------------------
  */

  return (
    <main className="min-h-screen overflow-x-clip bg-[#0B0F14] text-white">
      <div className="flex min-h-screen w-full">
        <Sidebar />

        <section className="min-w-0 flex-1">
          <Topbar />

          <div className="w-full min-w-0 px-4 py-6 sm:px-6 md:px-8 md:py-8">
            {/* HEADER */}
            {/* El antetítulo se queda: regla de la navegación del 01/12 (todas las pantallas lo llevan). */}
            <p className="text-xs uppercase tracking-[0.35em] text-[#C8A96B]">
              <Antetitulo />
            </p>

            <div className="mt-4 flex min-w-0 items-center gap-4">
              <h1 className="min-w-0 truncate text-2xl font-semibold md:text-4xl">
                Ficha del rival
              </h1>

              <div className="hidden h-px min-w-0 flex-1 bg-gradient-to-r from-[#C8A96B]/30 via-white/10 to-transparent md:block" />

              <div className="flex shrink-0 items-center gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1">
                <button
                  aria-label="Plantilla" aria-pressed={view === "plantilla"}
                  onClick={() => setView("plantilla")}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs transition ${
                    view === "plantilla"
                      ? "bg-[#C8A96B]/15 text-[#C8A96B]"
                      : "text-white/50 hover:text-white"
                  }`}
                >
                  <Shirt size={14} />
                  <span className="hidden sm:inline">Plantilla</span>
                </button>

                <button
                  aria-label="Pizarra" aria-pressed={view === "pizarra"}
                  onClick={() => setView("pizarra")}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs transition ${
                    view === "pizarra"
                      ? "bg-[#C8A96B]/15 text-[#C8A96B]"
                      : "text-white/50 hover:text-white"
                  }`}
                >
                  <SquarePen size={14} />
                  <span className="hidden sm:inline">Pizarra</span>
                </button>
              </div>
            </div>

            {/* ERROR */}

            {lento && !loadError && (
              <AvisoLento className="mt-6" onReintentar={() => setReloadKey((key) => key + 1)} />
            )}

            {loadError && (
              <div className="mt-6 flex flex-wrap items-center gap-4 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
                <span className="min-w-0 flex-1">{loadError}</span>

                <button
                  onClick={() => setReloadKey((key) => key + 1)}
                  className="flex items-center gap-2 rounded-xl border border-red-400/40 px-4 py-2 transition hover:bg-red-500/20"
                >
                  <RotateCcw size={14} />
                  Reintentar
                </button>
              </div>
            )}

            {/* SELECTOR DE EQUIPO */}

            {selectedTeam && !cambiandoEquipo && (
              <button
                type="button"
                onClick={() => setCambiandoEquipo(true)}
                className="mt-8 flex w-full items-center justify-between gap-3 rounded-xl border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-3.5 py-2.5 text-left sm:hidden"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <EscudoEquipo nombre={selectedTeam} escudo={escudoDe(selectedTeam)} lado={22} segunModo />
                  <span className="truncate text-sm font-semibold text-white">{selectedTeam}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1 text-[12px] text-[#C8A96B]">
                  Cambiar equipo <ChevronDown size={14} />
                </span>
              </button>
            )}

            {/* 27/12/2026 (los tres jueces): mientras no llegan las plantillas, ni «Ir a rival… (0)» ni «Añadir jugador». */}
            {players.length > 0 && (
            <div className={`mt-8 max-w-full flex-wrap items-center gap-2 lg:flex-nowrap ${selectedTeam && !cambiandoEquipo ? "hidden sm:flex" : "flex"}`}>
              {/*
                Una fila de chips bajos que se desliza (10/11/2026, jueces): antes empujaba «Cómo llega» hacia abajo.
                11/11/2026 (jueces, análisis): el próximo va FIJO a la izquierda, fuera de lo que se desliza,
                y los demás más compactos: al deslizar la fila no se pierde de vista contra quién se juega.
              */}
              {(() => {
                const proximo = teams.find((team) => esElProximo(ordenRivales, team.name));
                const chip = (team: (typeof teams)[number], fijo: boolean) => (
                  <button
                    key={team.name}
                    aria-pressed={selectedTeam === team.name}
                    title={
                      esElProximo(ordenRivales, team.name)
                        ? etiquetaDelProximo(ordenRivales)
                        : undefined
                    }
                    onClick={() => {
                      setSelectedTeam(team.name);
                      setCambiandoEquipo(false);
                      setSearch("");
                    }}
                    className={`flex min-h-[32px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border transition ${
                      fijo ? "px-3 py-1.5 text-[13px]" : "px-2.5 py-1 text-[12px]"
                    } ${
                      selectedTeam === team.name
                        ? "border-[#C8A96B] bg-[#C8A96B]/10 text-[#C8A96B]"
                        : "border-white/10 bg-white/[0.03] text-white/60 hover:border-white/30"
                    }`}
                  >
                    {/* El escudo se reconoce antes que el nombre escrito; 30/11/2026: según Escudo · Nombre · Ambos. */}
                    <EquipoConEscudo nombre={team.name} escudo={escudoDe(team.name)} lado={fijo ? 22 : 18} />

                    {/* Y en qué jornada toca: así se entiende el orden de la fila. */}
                    <ChapaJornada
                      jornada={jornadaDeEquipo(ordenRivales, team.name)}
                      activo={selectedTeam === team.name}
                    />

                    {/*
                    | Contra quién se juega ya. La fila se reordena sola cada
                    | jornada, así que conviene que se vea por qué éste está
                    | el primero y no es una casualidad del alfabeto.
                    */}
                    {fijo && (
                      <span className="rounded-full bg-[#C8A96B] px-2 py-0.5 text-[12px] font-semibold uppercase tracking-wider text-black">
                        Próximo
                      </span>
                    )}
                  </button>
                );

                return (
                  <>
                    {proximo && chip(proximo, true)}
                    {/*
                      17/11/2026 (ronda 21, análisis): el último escudo seguía
                      cortado sin indicio. En el móvil la fila se parte en
                      renglones (no se corta nada); en el ordenador, un degradado
                      del color de la página sobre el borde y la flecha dorada.
                    */}
                    {/*
                    | 20/11/2026 (ronda 7, análisis): la fila que se deslizaba dejaba
                    | el último escudo cortado («Huesc…»). En el ordenador salen el
                    | próximo y los tres siguientes del calendario, enteros, y el
                    | resto se elige en «Ir a rival…», a la vista. En el móvil, al
                    | pulsar «Cambiar equipo», la lista entera en renglones.
                    */}
                    <div className="min-w-0 flex-1">
                      <div id="fila-de-rivales" className="flex min-w-0 flex-wrap gap-1.5 pb-1">
                        {/*
                          14/12/2026 (3.ª vuelta, análisis): la tira de chips y «Ir a rival…» se
                          duplicaban. En el ordenador queda el próximo (y el elegido, si es otro)
                          y el resto se elige en el selector, agrupado en próximos y jugados; en
                          el móvil, al pulsar «Cambiar equipo», la lista entera en renglones.
                        */}
                        {teams.filter((team) => team !== proximo).map((team) => (team.name === selectedTeam ? chip(team, false) : <span key={team.name} className="contents sm:hidden">{chip(team, false)}</span>))}
                        {(() => {
                          const jugado = anteriores.find(({ team }) => team.name === selectedTeam && !teams.includes(team));
                          return jugado ? <span key={`ya-elegido-${jugado.team.name}`} className="hidden sm:contents">{chip(jugado.team, false)}</span> : null;
                        })()}
                      </div>
                    </div>
                    {/* 01/12/2026 (tableta): por debajo de lg, «Ir a rival…» y «Añadir» bajan a su renglón; antes los chips se montaban sobre el select. */}
                    <span aria-hidden className="hidden h-0 basis-full sm:block lg:hidden" />
                    {/* «Ir a rival» (20/11/2026, jueces de análisis): con 18 en la fila, cualquiera a un toque y ya elegido. */}
                    <select
                      aria-label="Ir a un rival"
                      value=""
                      onChange={(e) => {
                        if (!e.target.value) return;
                        setSelectedTeam(e.target.value);
                        setCambiandoEquipo(false);
                        setSearch("");
                      }}
                      className="hidden h-9 shrink-0 rounded-full border border-[#C8A96B]/60 bg-[#C8A96B]/10 px-3 text-[13px] font-semibold text-[#C8A96B] outline-none transition hover:bg-[#C8A96B]/20 sm:block"
                    >
                      {/* El contador, el de lo que hay en la lista (30/11/2026, jueces de marketing): decía «(19)» con 19 por jugar y 14 jugados debajo. */}
                      <option value="">{anteriores.length > 0 ? `Ir a rival… (próximos ${teams.length} · jugados ${anteriores.length})` : `Ir a rival… (${teams.length})`}</option>
                      <optgroup label={`Por jugar (su próximo partido) · ${teams.length}`}>
                        {teams.map((team) => (
                          <option key={team.name} value={team.name}>
                            {team.name}
                            {jornadaDeEquipo(ordenRivales, team.name) ? ` · ${jornadaDeEquipo(ordenRivales, team.name)!.etiqueta}` : ""}
                          </option>
                        ))}
                      </optgroup>
                      {anteriores.length > 0 && (
                        <optgroup label={`Ya jugados (del más reciente) · ${anteriores.length}`}>
                          {anteriores.map(({ team, jornada }) => (
                            <option key={`ya-${team.name}`} value={team.name}>
                              {team.name} · J{jornada} jugada
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                  </>
                );
              })()}

              <button
                aria-label="Añadir jugador"
                onClick={openCreatePlayer}
                className="flex shrink-0 items-center gap-2 rounded-xl border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-4 py-3 text-sm text-[#C8A96B] transition hover:bg-[#C8A96B]/20"
              >
                <Plus size={16} />

                <span className="hidden sm:inline">Añadir jugador</span>
              </button>
            </div>
            )}

            {/* Los ya jugados, aparte (28/11/2026): del más reciente al más antiguo, con su jornada. */}
            {anteriores.length > 0 && (
              /* 14/12/2026 (2.ª vuelta, análisis): plegados tras un solo botón; el selector «Ir a rival…» los lleva también. */
              <details className={`group mt-2 min-w-0 ${selectedTeam && !cambiandoEquipo ? "hidden" : "block sm:hidden"}`}>
                <summary className="inline-flex min-h-[32px] cursor-pointer select-none list-none items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.02] px-3 py-1 text-[12px] font-semibold text-white/65 hover:border-white/30 [&::-webkit-details-marker]:hidden">
                  Ya jugados ({anteriores.length})
                  <span aria-hidden className="transition group-open:rotate-180">▾</span>
                </summary>
              <div className="mt-2 flex min-w-0 flex-wrap items-center gap-1.5">
                {anteriores.map(({ team, jornada, local }, i) => (
                  <button
                    key={`ya-${team.name}`}
                    aria-pressed={selectedTeam === team.name}
                    title={`Jornada ${jornada} · ${local ? "en casa" : "fuera"}`}
                    onClick={() => {
                      setSelectedTeam(team.name);
                      setCambiandoEquipo(false);
                      setSearch("");
                    }}
                    className={`${i >= 6 ? "hidden sm:flex" : "flex"} min-h-[32px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-[12px] transition ${
                      selectedTeam === team.name
                        ? "border-[#C8A96B] bg-[#C8A96B]/10 text-[#C8A96B]"
                        : "border-white/10 bg-white/[0.02] text-white/60 hover:border-white/30"
                    }`}
                  >
                    <EquipoConEscudo nombre={team.name} escudo={escudoDe(team.name)} lado={16} />
                    <span className="rounded-full border border-white/15 px-1.5 text-[12px] tabular-nums text-white/55">J{jornada}</span>
                  </button>
                ))}
              </div>
              </details>
            )}

            {/* Una sola convención de jornada (16/11/2026, jueces de análisis): la J de cada chapa es la nuestra. */}
            <div className={`mt-1 flex flex-wrap items-center justify-between gap-2 ${selectedTeam && !cambiandoEquipo ? "hidden sm:flex" : "flex"}`}>
              <p className="text-[12px] text-white/55">J = nuestra jornada contra ese rival.</p>
              {/* 30/11/2026: el mando Escudo · Nombre · Ambos de los chips y los gráficos. */}
              <SelectorModoEquipo />
            </div>

            {/*
              01/12/2026 (3.ª ronda de expertos): fuera la línea «Cómo llega… ↓ ·
              Cómo juega › · Sus centros ›»: repetía pestañas de la tira de la
              sección. Lo que le hace distinto sigue más abajo (#como-llega).
            */}

            {/* A un toque, el resto del rival con él ya puesto: sus goles en vídeo, el Plan, el ABP… (16/11/2026, ronda 18). */}
            {selectedTeam && (
              <AccesosDelRival
                equipo={selectedTeam}
                rivalId={enfrentamientoDe(ordenRivales, selectedTeam)?.id ?? ""}
                aqui="/rivals"
                className="mt-3"
                /*
                  15/12/2026 (jueces, marketing): a la vista sólo «Informe» y «Plan de partido Jnn»;
                  «Sus goles en vídeo», «Cómo le marcan», «Su último partido», Duelos y el resto, en «Más».
                */
                /* 16/12/2026 (jueces): en la Ficha, el Plan va junto a la conclusión del rival (justo debajo), con sus goles, su ABP y Duelos. */
                principales={view === "plantilla" ? [] : ["/match-preparation"]}
                todoEnMas
                /*
                  27/12/2026 (fútbol y marketing): una sola fila de acciones —Informe, Sus goles
                  en vídeo e Ir a—; antes salían dos «Informe» y dos «Ir a», y la segunda fila
                  quedaba bajo el aviso flotante de la campana en el móvil.
                */
                accion={
                  <>
                    <button
                      type="button"
                      onClick={() => void abrirInforme()}
                      disabled={exportando}
                      title={`Informe de rival de ${selectedTeam}: clasificación, resultados, entrenador, estadio y los partidos que se marquen`}
                      className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border border-[#C8A96B] bg-[#C8A96B] px-3 py-1 text-[13px] font-semibold text-black transition hover:bg-[#d8ba7c] disabled:opacity-50 sm:min-h-0"
                    >
                      {exportando ? <Loader2 size={13} className="animate-spin" aria-hidden /> : <FileText size={13} aria-hidden />}
                      Informe
                    </button>
                    {view === "plantilla" && (
                      <BotonGolesEnVideo equipo={selectedTeam} lado="favor" etiqueta={`${selectedTeam} · vídeo`} className={CHIP_VIDEO} title={`Los goles de ${selectedTeam}, de seguido o uno a uno`}>
                        ▶ Sus goles en vídeo
                      </BotonGolesEnVideo>
                    )}
                  </>
                }
              />
            )}

            {view === "plantilla" && (
              <>
              {/* 31/12/2026 (el analista): la barra fija de secciones de Cómo juega, también aquí; sólo salen los bloques que tienen dato. */}
              {selectedTeam && !loading && (
                <div data-export-hide className="sticky top-[var(--alto-cabecera,0px)] z-20 -mx-4 mt-4 border-b border-white/10 bg-[#0B0F14] px-4 py-2 sm:-mx-6 sm:px-6 md:-mx-8 md:px-8">
                  <BarraSecciones etiqueta="Secciones de la ficha del rival" secciones={SECCIONES_FICHA} />
                </div>
              )}
              {/* EL RIVAL EN UNA LÍNEA — cómo llega, su arma y dónde hacerle daño, con sus enlaces (16/12/2026, jueces). */}
              {selectedTeam && !loading && (
                <ConclusionDelRival
                  className="mt-4"
                  equipo={selectedTeam}
                  rivalId={enfrentamientoDe(ordenRivales, selectedTeam)?.id ?? ""}
                  jornada={(() => {
                    const partido = enfrentamientoDe(ordenRivales, selectedTeam);
                    return partido?.jornada && partido.grupo !== JUGADO ? `J${partido.jornada}` : "";
                  })()}
                  claves={clavesDelRival}
                  sinAcciones
                />
              )}
              {columnasPerdidas.length > 0 && (
                <div className="mt-6">
                  <ColumnasPerdidas columnas={columnasPerdidas} />
                </div>
              )}

              {/* CONTRA NOSOTROS — quién nos hizo daño en el partido de ida frente a su media (Opta, 27/11/2026). */}

              {selectedTeam && !loading && (
                <AvisoContraNosotros
                  equipo={selectedTeam}
                  nombres={fichasNombreRival}
                />
              )}

              {/* PLANTILLA + CAMPOGRAMA */}

              {loading ? (
                <RivalsSkeleton rival={rapido.equipo} escudo={rapido.equipo ? escudoDe(rapido.equipo) : undefined} />
              ) : (
                /* El campograma manda: es donde se lee la plantilla de un
                   golpe. El listado se queda en una sola columna, como índice
                   para buscar a alguien concreto.

                   En `xl` —el ancho de un portátil normal— el listado pasa a
                   ancho fijo y TODO lo que sobra es del campograma: tumbado, el
                   campo se dibuja con las proporciones de la foto de fondo
                   (3:2), así que cada píxel de ancho que gana son dos tercios
                   de alto, y con ellos fichas más grandes. */
                <div id="ficha-plantilla" className="mt-6 grid min-w-0 scroll-mt-52 items-stretch gap-5 lg:grid-cols-[minmax(230px,1fr)_minmax(0,3fr)] xl:gap-4 xl:grid-cols-[236px_minmax(0,1fr)]">
                  {/* ============================================ */}
                  {/* COLUMNA IZQUIERDA — LISTADO DE JUGADORES */}
                  {/* ============================================ */}

                  {/* 17/12/2026 (2.ª vuelta, fútbol y análisis): en el móvil la lista va DEBAJO del campograma (antes, encima: el campo aparecía tras ~2.000 px). */}
                  <div className="order-2 min-w-0 space-y-4 lg:order-none">

                    {/* FILTROS */}

                    <div className="grid min-w-0 gap-2">
                      <SearchInput
                        value={search}
                        onChange={setSearch}
                        placeholder="Buscar jugador"
                        titulo="Busca por nombre, dorsal o puesto (LD, MP…)"
                      />
                    </div>

                    {/* ETIQUETAS */}

                    <div className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.025] px-3 py-2.5">
                      {/* LA LÍNEA: abre y cierra, y enseña lo que hay puesto */}
                      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
                        <button
                          type="button"
                          onClick={() => setEtiquetasAbiertas((abierto) => !abierto)}
                          aria-expanded={etiquetasAbiertas}
                          className="flex shrink-0 items-center gap-2 text-[12px] uppercase tracking-[0.25em] text-[#C8A96B] transition hover:text-white"
                        >
                          <Tags size={14} />
                          Etiquetas
                          <ChevronDown
                            size={14}
                            className={`transition-transform ${
                              etiquetasAbiertas ? "rotate-180" : ""
                            }`}
                          />
                        </button>

                        {/* Cerrada, las activas se siguen viendo y se quitan de aquí. */}
                        {!etiquetasAbiertas && activeTags.length > 0 && (
                          <div className="flex min-w-0 flex-wrap items-center gap-2">
                            {TAG_GROUPS.flatMap((group) => group.tags)
                              .filter((tag) => activeTags.includes(tag.key))
                              .map((tag) => (
                                <TagChip
                                  key={tag.key}
                                  tag={tag}
                                  count={tagCounts.get(tag.key) ?? 0}
                                  active
                                  onClick={() =>
                                    setActiveTags((current) =>
                                      current.filter((key) => key !== tag.key),
                                    )
                                  }
                                />
                              ))}
                          </div>
                        )}

                        <span className="ml-auto shrink-0 text-[12px] text-white/30">
                          {activeTags.length > 0
                            ? "Se atenúan en el campo los que no las cumplen"
                            : etiquetasAbiertas
                              ? "Pulsa para filtrar · se editan en la ficha del jugador"
                              : "Todas"}
                        </span>
                      </div>

                      <div
                        hidden={!etiquetasAbiertas}
                        className="mt-3 min-w-0 space-y-3"
                      >
                        {gruposDeFiltro.map((group) => (
                          <div key={group.tone} className="min-w-0">
                            <span className="mb-1.5 block text-[12px] uppercase tracking-[0.2em] text-white/25">
                              {group.label}
                            </span>

                            <div className="flex min-w-0 flex-wrap gap-2">
                              {group.tags.map((tag) => {
                                const count = tagCounts.get(tag.key) ?? 0;

                                /* Sin nadie etiquetado la píldora sigue visible pero apagada. */
                                return (
                                  <TagChip
                                    key={tag.key}
                                    tag={tag}
                                    count={count}
                                    active={activeTags.includes(tag.key)}
                                    onClick={() =>
                                      setActiveTags((current) =>
                                        current.includes(tag.key)
                                          ? current.filter((key) => key !== tag.key)
                                          : [...current, tag.key],
                                      )
                                    }
                                  />
                                );
                              })}
                            </div>
                          </div>
                        ))}

                        {activeTags.length > 0 && (
                          <button
                            onClick={() => setActiveTags([])}
                            className="flex shrink-0 items-center gap-1.5 rounded-full border border-white/10 px-2.5 py-1 text-[12px] text-white/50 transition hover:border-white/30 hover:text-white"
                          >
                            <X size={11} />
                            Quitar filtro
                          </button>
                        )}
                      </div>
                    </div>

                    {/* CONTADOR */}

                    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-3">
                        {/* Mientras la plantilla no ha contestado no se cuenta: «0 jugadores» decía que no había nadie. */}
                        {!loading && (
                          /* min-w-0 y sin shrink-0 (10/12/2026, fútbol): «…ya no están, al f…» se cortaba en la lista lateral. */
                          <p className="min-w-0 whitespace-normal text-sm text-white/50">
                            {listPlayers.length}{" "}
                            {/* «26 en plantilla · 2 ya no están»: la misma cifra que la pestaña del equipo (29/10/2026). */}
                            {bajasLista.length > 0 ? "en plantilla" : listPlayers.length === 1 ? "jugador" : "jugadores"}
                            {/* 07/12/2026 (análisis): que la cuenta cuadre con las filas: las bajas, aparte y al final. */}
                            {bajasLista.length > 0 && ` · y ${bajasLista.length} que ya no ${bajasLista.length === 1 ? "está" : "están"}, al final`}
                          </p>
                        )}

                        {search && teamsInResults.length > 1 && (
                          <span className="rounded-full border border-[#C8A96B]/30 bg-[#C8A96B]/10 px-3 py-1 text-xs text-[#C8A96B]">
                            {teamsInResults.length} equipos en el resultado
                          </span>
                        )}

                        {hasFilters && (
                          <button
                            onClick={resetFilters}
                            className="flex items-center gap-1.5 rounded-full border border-white/10 px-3 py-1 text-xs text-white/50 transition hover:border-white/30 hover:text-white"
                          >
                            <RotateCcw size={12} />
                            Limpiar
                          </button>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-3">
                        <p className="min-w-0 truncate text-right text-xs text-white/30">
                          {selectedTeam}
                        </p>

                        {/* 17/11/2026: el campograma y la lista van juntos también en el móvil (la lista, plegada por puesto). */}
                      </div>
                    </div>


                    {lines.map((line) =>
                      line.players.length === 0 ? null : (
                        <section
                          key={line.key}
                          className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.025]"
                        >
                          {/* Plegada (17/11/2026, jueces de análisis): la cabecera dice quién es titular y abre el puesto. */}
                          <button
                            type="button"
                            aria-expanded={lineaVisible(line.key)}
                            onClick={() => setLineaAbierta((actual) => (actual === line.key ? null : line.key))}
                            className={`flex w-full min-w-0 items-center justify-between gap-3 bg-white/[0.025] px-4 py-3 text-left transition hover:bg-white/[0.05] ${lineaVisible(line.key) ? "border-b border-white/10" : ""}`}
                          >
                            <span className="min-w-0">
                              {/* 10/12/2026 (fútbol): «CENTROCAMPISTA» se cortaba; menos espaciado y que parta si no cabe. */}
                              <span className="flex min-w-0 items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#C8A96B]">
                                <span
                                  className="h-2 w-2 shrink-0 rounded-full"
                                  style={{ background: line.color }}
                                />
                                <span className="min-w-0 break-words">{line.title}</span>
                              </span>
                              {!lineaVisible(line.key) && (
                                onceSugeridoCargando ? (
                                  /* El once sugerido aún no ha llegado (20/11/2026): esqueleto, no «Sin titulares marcados». */
                                  <span aria-hidden className="mt-1 block h-2.5 w-28 max-w-full animate-pulse rounded-full bg-white/10" />
                                ) : (
                                  /* 14/12/2026 (3.ª vuelta, marketing): a 390 px se cortaba («QUIQUE F…»); ahora parte en dos líneas y a 12 px. */
                                  /* 15/12/2026 (jueces, fútbol): el número de la derecha no se sabía qué contaba: «8 en plantilla · en el once: …». */
                                  <span className="mt-0.5 block break-words text-[12px] normal-case tracking-normal text-white/55">
                                    {(() => {
                                      const enElOnce = line.players.filter((player) => player.NOMBRE_EQUIPO === pitchTeam && titularesVistosSet.has(playerKey(player))).map((player) => conTildes(String(player["NOMBRE DEPORTIVO"] || player.JUGADOR || "").trim()));
                                      const cuantos = `${line.players.length} en plantilla`;
                                      return enElOnce.length
                                        ? `${cuantos} · en el once: ${enElOnce.join(" · ")}`
                                        : `${cuantos} · ${onceSugeridoVivo ? "ninguno en el once probable" : onceResumen.titulares > 0 ? "ninguno en el once marcado" : "sin titulares marcados"}`;
                                    })()}
                                  </span>
                                )
                              )}
                            </span>

                            <span className="flex shrink-0 items-center gap-1.5 text-xs text-white/40">
                              <ChevronDown size={14} className={`transition-transform ${lineaVisible(line.key) ? "rotate-180" : ""}`} aria-hidden />
                            </span>
                          </button>

                          {/* Subgrupos por posición concreta.
                              El `gap-px` es `bg-white/10` y no `bg-white/5`
                              porque en modo día esta última se resuelve al
                              mismo blanco que las filas: las separaciones se
                              perdían. */}

                          <div className="min-w-0" hidden={!lineaVisible(line.key)}>
                            {line.groups.map((group) => (
                              <div key={group.slot.key} className="min-w-0">
                                {line.groups.length > 1 && (
                                  /* `bg-[#181F27]` y no `bg-white/[0.02]`: en
                                     modo día las utilidades `bg-white/[0.0x]`
                                     caen todas en `--rmcf-surface`, el mismo
                                     blanco de las filas, y la banda
                                     desaparecía. */
                                  <div className="flex min-w-0 items-center gap-2 border-y border-white/5 bg-[#181F27] px-4 py-1.5">
                                    <span
                                      className="shrink-0 rounded px-1.5 py-0.5 text-[12px] font-bold tracking-wider"
                                      style={{
                                        background: `${line.color}26`,
                                        color: chipInk(line.color),
                                      }}
                                    >
                                      {group.slot.code}
                                    </span>

                                    <span className="min-w-0 truncate text-[12px] uppercase tracking-[0.18em] text-white/40">
                                      {group.slot.label}
                                    </span>

                                    <span className="ml-auto shrink-0 text-[12px] text-white/25">
                                      {group.players.length}
                                    </span>
                                  </div>
                                )}

                                <div className="grid min-w-0 gap-px bg-white/10 sm:grid-cols-2 lg:grid-cols-1">
                                  {group.players.map((player) => (
                                    <PlayerRow
                                      key={idDeJugador(player)}
                                      player={player}
                                      showTeam={teamsInResults.length > 1}
                                      onceEstado={onceVistoDe(player)}
                                      ausencia={once.doc.ausencias?.[playerKey(player)] ?? null}
                                      onCiclarOnce={ciclarOnceDe(player)}
                                      onEtiquetas={abrirEtiquetasDe(player)}
                                      temporada={temporadaDe(player)}
                                      onClick={() => openPlayer(player)}
                                    />
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        </section>
                      ),
                    )}

                    {unclassified.length > 0 && (
                      <section className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.025]">
                        <div className="flex min-w-0 items-center justify-between gap-4 border-b border-white/10 bg-white/[0.025] px-4 py-3">
                          <h2 className="min-w-0 truncate text-xs font-semibold uppercase tracking-[0.25em] text-white/40">
                            SIN CLASIFICAR
                          </h2>

                          <span className="shrink-0 text-xs text-white/30">
                            {unclassified.length}
                          </span>
                        </div>

                        <div className="grid min-w-0 gap-px bg-white/10 sm:grid-cols-2 lg:grid-cols-1">
                          {unclassified.map((player) => (
                            <PlayerRow
                              key={idDeJugador(player)}
                              player={player}
                              showTeam={teamsInResults.length > 1}
                              onceEstado={onceVistoDe(player)}
                              ausencia={once.doc.ausencias?.[playerKey(player)] ?? null}
                              onCiclarOnce={ciclarOnceDe(player)}
                              onEtiquetas={abrirEtiquetasDe(player)}
                              temporada={temporadaDe(player)}
                              onClick={() => openPlayer(player)}
                            />
                          ))}
                        </div>
                      </section>
                    )}

                    {bajasLista.length > 0 && (
                      <section className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.02] opacity-60">
                        {/* Sin cortar (05/12/2026, jueces de fútbol): en la columna estrecha salía «Y… salieron del club». Título y nota se parten en dos líneas si no caben. */}
                        <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 border-b border-white/10 px-4 py-3">
                          <h2 className="min-w-0 text-xs font-semibold uppercase tracking-[0.25em] text-white/40 [overflow-wrap:anywhere]">
                            Ya no están
                          </h2>

                          {/* 07/12/2026 (jueces): el número junto a la foto es su dorsal; se dice. */}
                          <span className="min-w-0 text-[12px] text-white/55">salieron del club · no cuentan · el número, su dorsal</span>
                        </div>

                        <div className="grid min-w-0 gap-px bg-white/10 sm:grid-cols-2 lg:grid-cols-1">
                          {bajasLista.map((player) => (
                            <PlayerRow
                              key={idDeJugador(player)}
                              player={player}
                              conDorsal
                              showTeam={teamsInResults.length > 1}
                              temporada={temporadaDe(player)}
                              onClick={() => openPlayer(player)}
                            />
                          ))}
                        </div>
                      </section>
                    )}

                    {/* FONDO DE ARMARIO — el recambio de cada titular del once probable (Wyscout, 30/12/2026, idea de X). */}
                    {selectedTeam && !loading && titularesWyscout.length > 0 && (
                      <FondoDeArmario equipo={selectedTeam} titulares={titularesWyscout} bajas={bajasWyscout} nombreDe={nombreDeLateral} />
                    )}

                    {listPlayers.length === 0 && (
                      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-10 text-center text-white/40">
                        {/* Que diga qué hacer: con filtros, quitarlos; sin
                            ellos, añadir a la plantilla (19/10/2026). */}
                        {hasFilters ? (
                          <>
                            Ningún jugador coincide con la búsqueda o el filtro.{" "}
                            <button
                              type="button"
                              onClick={resetFilters}
                              className="font-semibold text-[#C8A96B] underline underline-offset-2"
                            >
                              Limpiar filtros
                            </button>
                          </>
                        ) : (
                          "Este equipo todavía no tiene jugadores. Añádelos con el botón «+» (Añadir jugador)."
                        )}
                      </div>
                    )}
                  </div>

                  {/* ============================================ */}
                  {/* COLUMNA DERECHA — CAMPOGRAMA */}
                  {/* ============================================ */}

                  <div className="order-1 flex min-w-0 flex-col gap-4 lg:order-none">
                    {/* EL ONCE DE UN VISTAZO — la conclusión antes de los 25 (17/11/2026, jueces de fútbol). En el móvil, justo encima del campograma (17/12/2026). */}
                    {selectedTeam && (
                      <div className="min-w-0 lg:hidden">
                        <ResumenDelOnce equipo={selectedTeam} dibujo={dibujoDelResumen} lineas={resumenDelOnce} abrir={abreDelOnce} cargando={onceSugeridoCargando} comoJuega={comoJuegaEstructura} />
                      </div>
                    )}
                    {/* EL ONCE DE UN VISTAZO, en el escritorio: encima del campograma, minicampo y lista lado a lado (20/11/2026, jueces). */}
                    {selectedTeam && (
                      <div className="hidden min-w-0 lg:block">
                        <ResumenDelOnce equipo={selectedTeam} dibujo={dibujoDelResumen} lineas={resumenDelOnce} abrir={abreDelOnce} cargando={onceSugeridoCargando} leyendo={!perfilesListos} ancho comoJuega={comoJuegaEstructura} />
                      </div>
                    )}

                    <div id="campograma-rival" className="campograma-capa sticky top-[calc(var(--alto-cabecera,0px)+1.5rem)] flex h-fit w-full scroll-mt-24 flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#11161D]">
                      {/*
                        La cabecera se **parte en dos renglones** cuando no
                        caben los botones.

                        En el móvil iba en una sola fila con `shrink-0`: la
                        tira medía 627 px dentro de una tarjeta de 390 con
                        `overflow-hidden`, así que PPT e INFORME quedaban
                        fuera de la pantalla y no había forma de llegar a
                        ellos. Con `flex-wrap` bajan solos a su renglón y en
                        el ordenador se ve igual que antes, porque ahí caben.
                      */}
                      {/*
                        11/11/2026 (jueces, marketing): dos niveles. Arriba,
                        qué se ve —el once probable y en qué dibujo, frente al
                        que más repite el rival—, dicho en una línea; debajo,
                        los mandos. Antes iba todo en una tira y el campo en
                        3-5-2 al lado de «Suele jugar 4-4-2» parecía un error.
                      */}
                      <div className="flex min-w-0 flex-col gap-2 border-b border-white/10 bg-white/[0.025] px-4 py-3">
                        <div className="min-w-0">
                        <h2 className="min-w-0 truncate text-xs font-semibold uppercase tracking-[0.25em] text-[#C8A96B]">
                          CAMPOGRAMA
                          {pitchTeam && teamsInResults.length > 1 && (
                            <span className="ml-2 normal-case tracking-normal text-white/30">
                              · {pitchTeam}
                            </span>
                          )}
                        </h2>

                        {pitchPlayers.length > 0 && (
                          <p
                            className="mt-1 text-[13px] text-white/70"
                            title={
                              onceSugeridoVivo && onceAMedias
                                ? `${onceResumen.titulares} titulares marcados a mano; los que faltan hasta 11, propuestos con sus últimos onces (${explicaSugerencia(onceSugeridoVivo)}). Pulsa a uno para marcarlo`
                                : onceSugeridoVivo
                                  ? `Once probable propuesto con sus últimos onces (${explicaSugerencia(onceSugeridoVivo)}). Pulsa a cualquiera para dejarlo puesto y cambiarlo`
                                  : undefined
                            }
                          >
                            {/* «Once probable en 4-3-3 · su sistema en 7 de 12 · Wyscout» (17/11/2026, jueces de fútbol). */}
                            {/* 20/11/2026 (jueces): con su base al lado, «4-2-3-1 · sus últimos 5 onces · su sistema más usado: 4-3-3 (7 de 12 · Wyscout)». */}
                            {/*
                              15/12/2026 (jueces): una sola línea de estado. El contador «11 titulares
                              probables» y «N en duda» dejan de ser pastillas en la barra y van aquí; el
                              porqué del dibujo, junto al selector.
                            */}
                            {[
                              `Once probable en ${dibujoConNombre}`,
                              onceSugeridoCargando
                                ? ""
                                : onceSugeridoVivo
                                  ? `${titularesVistos.length} ${titularesVistos.length === 1 ? "titular" : "titulares"}`
                                  : `${onceResumen.titulares} ${onceResumen.titulares === 1 ? "titular" : "titulares"} de ${plantillaCampo.length}`,
                              onceResumen.dudas > 0 ? `${onceResumen.dudas} en duda` : "",
                              baseDelDibujo,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                            .
                          </p>
                        )}

                        {/* Su lateral titular en «ofensivo» del plano ataque-defensa (04/12/2026, idea de X). */}
                        {pitchPlayers.length > 0 && lateralesQueSuben.length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1.5">
                            {lateralesQueSuben.map(({ player, nombre, punto }) => (
                              <button
                                key={playerKey(player)}
                                type="button"
                                onClick={() => openPlayer(player)}
                                title={`Índice de ataque P${punto.ataque} · defensa P${punto.defensa} contra los laterales de su grupo (Wyscout)`}
                                className="min-h-[32px] rounded-full border border-[#C8A96B]/45 bg-[#C8A96B]/10 px-2.5 py-1 text-left text-[13px] font-semibold"
                                style={{ color: "var(--rmcf-gold-ink, #C8A96B)" }}
                              >
                                {nombre}: {CUADRANTES.ofensivo.lectura}
                              </button>
                            ))}
                          </div>
                        )}


                        {/* 16/12/2026 (jueces de fútbol): el once a mano contra lo habitual, arriba del campo y con el sugerido a un toque. */}
                        {pitchPlayers.length > 0 && onceAManoContraLoHabitual && (
                          /*
                          | 17/12/2026 (estilo visual común, jueces): el aviso ocupaba media
                          | pantalla del móvil y repetía «su sistema más usado». Ahora una
                          | `Pastilla` ámbar con lo corto, la frase entera al ⓘ y el botón.
                          */
                          <p role="status" className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] leading-snug">
                            <Pastilla color={ESTADO.medio} titulo={onceAManoContraLoHabitual}>
                              {once.doc.dibujo && dibujoSuyo && once.doc.dibujo !== dibujoSuyo && !casaConAnalista
                                ? `${once.doc.dibujo} marcado · el habitual ${dibujoSuyo}${baseDelSistema ? ` (${baseDelSistema})` : ""}`
                                : "Once marcado distinto de lo habitual"}
                            </Pastilla>
                            <InfoTip etiqueta="Por qué el aviso del once">{onceAManoContraLoHabitual}</InfoTip>
                            <button
                              type="button"
                              data-export-hide
                              disabled={sugiriendo || exportando}
                              onClick={async () => {
                                if (!(await confirmar("Ya hay un once marcado. ¿Sustituirlo por el que se propone con los últimos onces del rival?"))) return;
                                void sugerirOnce();
                              }}
                              title={`Proponer el once de ${equipoDelOnce} con los últimos onces que ha sacado (se pregunta antes de sustituir el marcado; después se cambia a mano)`}
                              className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-full border border-white/15 px-2.5 py-0.5 text-[12px] font-semibold text-white/80 transition hover:border-[#C8A96B]/60 hover:text-white disabled:opacity-50"
                            >
                              {sugiriendo ? <Loader2 size={12} className="animate-spin" aria-hidden /> : <Wand2 size={12} aria-hidden />}
                              Once probable sugerido
                            </button>
                          </p>
                        )}

                        {/* Un titular por hueco: lo que no cuadra se dice, con el arreglo a un toque. */}
                        {/* Quien juega en un hueco que no es el suyo, dicho como dato (como Duelos con fueraDeSitioEn). */}
                        {pitchPlayers.length > 0 && titularesEnSuHueco.fuera.length > 0 && (
                          <p className="mt-1 text-[12px] text-white/60">
                            Fuera de su sitio:{" "}
                            {titularesEnSuHueco.fuera.map((uno) => `${uno.nombre} en ${uno.hueco}`).join(", ")}.
                          </p>
                        )}

                        {/* El aviso técnico y el arreglo, sólo para el administrador: al cuerpo técnico le llega un once que cuadra. */}
                        {admin && pitchPlayers.length > 0 && (titularesEnSuHueco.vacios.length > 0 || titularesEnSuHueco.sobran.length > 0) && (
                          <p role="status" data-export-hide className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px]" style={{ color: chipInk("#F59E0B") }}>
                            <AlertTriangle size={12} aria-hidden />
                            {titularesEnSuHueco.vacios.length > 0 && <span>Sin titular en {titularesEnSuHueco.vacios.join(", ")}.</span>}
                            {titularesEnSuHueco.sobran.length > 0 && <span>{titularesEnSuHueco.sobran.join(", ")} no {titularesEnSuHueco.sobran.length === 1 ? "tiene" : "tienen"} hueco en el {dibujoDelEquipo}.</span>}
                            <button
                              type="button"
                              disabled={sugiriendo || exportando}
                              onClick={async () => {
                                if (await confirmar(`¿Rehacer el once en ${dibujoDelEquipo}, un titular por puesto, con sus últimos onces?`)) void sugerirOnce();
                              }}
                              className="rounded-full border border-current px-2 py-0.5 font-semibold transition hover:bg-amber-400/10 disabled:opacity-50"
                            >
                              Rehacer el once en {dibujoDelEquipo}
                            </button>
                          </p>
                        )}
                        </div>

                        <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[13px] text-white/40 sm:gap-2">
                          {activeTags.length > 0 && (
                            <span className="text-[#C8A96B]">
                              {listPlayers.length} destacados
                            </span>
                          )}

                          {/*
                            EL DIBUJO — con qué esqueleto se reparte la
                            plantilla entera.

                            Va el primero de la barra y no escondido en un
                            menú: es lo que decide la forma de todo lo que hay
                            debajo, y quien abre un rival de tres centrales lo
                            primero que quiere es dejar de verlo como un
                            4-2-3-1.

                            Viene puesto **el que más repite el rival esta
                            temporada**, sacado de sus alineaciones. Elegir uno
                            a mano lo fija: se guarda con el once y ya no lo
                            mueve la lectura de la semana siguiente.
                          */}
                          {pitchPlayers.length > 0 && (
                            <label
                              data-export-hide
                              title={
                                once.doc.dibujo
                                  ? "El dibujo lo ha puesto una persona. Cambiarlo reparte la plantilla de otra forma."
                                  : dibujoSuyo
                                    ? `Su sistema más usado esta temporada: ${dibujoSuyo}${baseDelSistema ? ` (${baseDelSistema})` : ""}. Se puede cambiar.`
                                    : "Cómo se reparte la plantilla en el campo"
                              }
                              className={
                                "relative flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 font-semibold transition sm:px-2 sm:py-0.5 " +
                                /*
                                | Dorado cuando el dibujo lo pone el propio
                                | rival con sus partidos, apagado cuando lo ha
                                | escrito una persona. Es la misma pareja de
                                | colores que usa toda la barra —dorado, lo que
                                | viene de los datos— así que no hace falta
                                | ponerle una palabra al lado: el color lo dice
                                | y el título lo explica.
                                */
                                (once.doc.dibujo
                                  ? "border-white/12 bg-white/[0.04] text-white/70 hover:text-white"
                                  : "border-[#C8A96B]/40 bg-[#C8A96B]/10 text-[#C8A96B] hover:bg-[#C8A96B]/20")
                              }
                            >
                              <LayoutGrid size={11} />

                              {/*
                                Sin la flecha del navegador: era el doble de
                                grande que los iconos de al lado y de otro
                                color, y hacía que este mando pareciera de otra
                                aplicación. La de dentro es la misma de siempre.
                              */}
                              <select
                                value={dibujoDelEquipo}
                                onChange={(evento) =>
                                  once.ponDibujo(evento.target.value)
                                }
                                className="cursor-pointer appearance-none bg-transparent pr-3 text-inherit outline-none [&>option]:bg-[#11161D] [&>option]:text-white"
                              >
                                {DIBUJOS.map((uno) => (
                                  <option key={uno.id} value={uno.id}>
                                    {uno.id}
                                  </option>
                                ))}
                              </select>

                              {/* De dónde sale el dibujo ya lo dice la línea de arriba (11/11/2026); aquí sólo el sitio de la flecha. */}
                              <span className="pr-2" aria-hidden />

                              <ChevronDown
                                size={11}
                                aria-hidden
                                className="pointer-events-none absolute right-2 opacity-70 sm:right-1.5"
                              />
                            </label>
                          )}

                          {/* 15/12/2026 (jueces): junto al selector, una sola línea con cuál se dibuja y por qué (antes, dos avisos con Wyscout/Opta y BeSoccer). */}
                          {pitchPlayers.length > 0 && porQueElDibujo && (
                            <span role="status" className="flex min-w-0 flex-1 basis-[16rem] flex-wrap items-center gap-x-2 gap-y-1 text-[12px] leading-snug text-white/65">
                              {/* 17/12/2026 (jueces de fútbol): con el aviso del once a mano encima, «su sistema más usado» salía dos veces; entonces sólo lo dice la pastilla. */}
                              {!(onceAManoContraLoHabitual && once.doc.dibujo && dibujoSuyo && once.doc.dibujo !== dibujoSuyo && !casaConAnalista) && <span className="min-w-0">{porQueElDibujo}</span>}
                              {/* Volver a su sistema: en el móvil, aquí; en el escritorio, en «Más» (14/12/2026, 3.ª vuelta, marketing). */}
                              {once.doc.dibujo && dibujoSuyo && once.doc.dibujo !== dibujoSuyo && (
                                <button
                                  type="button"
                                  data-export-hide
                                  onClick={() => once.ponDibujo(dibujoSuyo)}
                                  className="min-h-8 rounded-full border px-3 py-1 text-[12px] font-semibold transition hover:bg-white/[0.06] sm:hidden"
                                  style={{ borderColor: "color-mix(in srgb, var(--rmcf-gold-ink, #C8A96B) 55%, transparent)", color: "var(--rmcf-gold-ink, #C8A96B)" }}
                                >
                                  Usar el {dibujoSuyo}
                                </button>
                              )}
                            </span>
                          )}

                          {/*
                            El dibujo puesto a mano, contra el suyo (21/10/2026).
                            El Algeciras salía en 4-4-2 —lo eligió alguien en el
                            desplegable— al lado de «Dibujo que más repite:
                            1-4-2-3-1», y el experto de fútbol lo leyó como un
                            fallo del dato. No se pisa la decisión: se dice cuál
                            repite y se deja volver a él de un toque.
                          */}
                          {pitchPlayers.length > 0 &&
                            once.doc.dibujo &&
                            dibujoSuyo &&
                            once.doc.dibujo !== dibujoSuyo && (
                              <button
                                type="button"
                                data-export-hide
                                onClick={() => once.ponDibujo(dibujoSuyo)}
                                title={`El ${once.doc.dibujo} lo ha elegido una persona. Su sistema más usado es el ${dibujoSuyo}${baseDelSistema ? ` (${baseDelSistema})` : ""}. Pulsa para volver a él.`}
                                className="hidden"
                              >
                                <RotateCcw size={11} aria-hidden />
                                Volver al {dibujoSuyo}
                              </button>
                            )}

                          {fueraDePerfil.length > 0 && (
                            <span
                              data-export-hide
                              role="status"
                              title={fueraDePerfil
                                .map((uno) => `${uno.nombre}: la hoja le pone en la banda ${uno.suya}, y está colocado a mano en ${uno.bloque}`)
                                .join(" · ")}
                              className="flex items-center gap-1 rounded-full border border-amber-400/40 bg-amber-400/10 px-2.5 py-1 font-semibold"
                              style={{ color: chipInk("#F59E0B") }}
                            >
                              <AlertTriangle size={11} aria-hidden />
                              {fueraDePerfil.length === 1
                                ? `${fueraDePerfil[0].nombre} fuera de su banda`
                                : `${fueraDePerfil.length} fuera de su banda`}
                            </span>
                          )}

                          {/*
                            PUESTOS A MANO — sólo aparece si hay alguno.

                            Que alguien esté colocado a mano no se puede
                            adivinar mirando el campo: la ficha se ve igual.
                            Y hay que poder deshacerlo sin acordarse de a
                            quién se movió, porque la colocación automática se
                            pone al día sola cada jornada y la mano no.
                          */}
                          {puestosAMano > 0 && (
                            <button
                              type="button"
                              data-export-hide
                              /* Pregunta, como «Vaciar once»: de un toque se
                                 perdían todas las colocaciones a mano del
                                 rival (19/10/2026). */
                              onClick={async () => {
                                if (
                                  (await confirmar(
                                    `¿Devolver a su sitio a ${puestosAMano === 1 ? "el jugador colocado" : `los ${puestosAMano} jugadores colocados`} a mano?`,
                                  ))
                                ) {
                                  once.quitaPuestos();
                                }
                              }}
                              title={`${puestosAMano} jugador${
                                puestosAMano === 1 ? "" : "es"
                              } colocado${
                                puestosAMano === 1 ? "" : "s"
                              } a mano. Pulsa para que vuelvan a colocarse solos.`}
                              className="hidden items-center gap-1 rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-1 font-semibold text-white/70 transition hover:border-white/30 hover:text-white sm:flex sm:px-2 sm:py-0.5"
                            >
                              <Hand size={11} />
                              {puestosAMano}
                              <RotateCcw size={10} className="opacity-60" />
                            </button>
                          )}

                          {/* 15/12/2026 (jueces): el contador «11 titulares probables» y «N en duda» ya no son pastillas de la barra: van en la línea de estado de arriba. */}

                          {/*
                            El once que se propone con los que el rival viene
                            sacando. No decide nada: deja el once puesto para
                            poder cambiarlo —pulsando a cualquiera de la lista,
                            arrastrando en el pop-up del PDF o sustituyendo—.
                            Con un once ya marcado avisa antes de pisarlo.
                          */}

                          {plantillaCampo.length > 0 && (
                            <button
                              type="button"
                              data-export-hide
                              onClick={async () => {
                                if (
                                  onceResumen.titulares > 0 &&
                                  !(await confirmar(
                                    "Ya hay un once marcado. ¿Sustituirlo por el que se propone con los últimos onces del rival?",
                                  ))
                                ) {
                                  return;
                                }

                                void sugerirOnce();
                              }}
                              disabled={sugiriendo || exportando}
                              title={`Proponer el once de ${equipoDelOnce} con los últimos onces que ha sacado — después se cambia a mano`}
                              className="hidden"
                            >
                              {sugiriendo ? (
                                <Loader2 size={11} className="animate-spin" />
                              ) : (
                                <Wand2 size={11} />
                              )}
                              Sugerir 11
                            </button>
                          )}

                          {/*
                            Y el informe del rival: las diez diapositivas de
                            siempre —clasificación, resultados, entrenador,
                            estadio y las últimas alineaciones— con los datos
                            de BeSoccer en vez de con capturas pegadas a mano.

                            No depende de la plantilla ni del once: habla del
                            club, así que está siempre que haya equipo elegido.
                          */}

                          {/* 27/12/2026 (fútbol y marketing): el «Informe» de aquí repetía el de la fila de acciones de arriba; queda sólo aquél. */}

                          {/*
                            Lo que se descarga, junto (21/10/2026): seis botones del mismo
                            peso y en mayúsculas de 11 px se cortaban contra el borde y no
                            decían qué era cada uno. El informe queda a la vista como
                            botón principal y lo demás, con su nombre entero, en «Exportar».
                            Lo pidieron marketing y el editor de vídeo.
                          */}
                          {plantillaCampo.length > 0 && (
                            <div
                              data-export-hide
                              className="relative"
                              onBlur={(evento) => {
                                if (!evento.currentTarget.contains(evento.relatedTarget as Node | null)) setExportarAbierto(false);
                              }}
                              onKeyDown={(evento) => {
                                if (evento.key === "Escape") setExportarAbierto(false);
                              }}
                            >
                              <button
                                type="button"
                                aria-haspopup="menu"
                                aria-expanded={exportarAbierto}
                                onClick={() => setExportarAbierto((abierto) => !abierto)}
                                disabled={exportando}
                                className="flex items-center gap-1.5 rounded-full border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-3 py-1 font-semibold text-[#C8A96B] transition hover:bg-[#C8A96B]/20 disabled:opacity-50"
                              >
                                {exportando ? <Loader2 size={13} className="animate-spin" /> : <FileDown size={13} />}
                                {/* «Más» (10/11/2026, jueces): «Informe» es la única acción principal; aquí, sugerir el once y lo que se descarga. */}
                                Más
                                <ChevronDown size={13} aria-hidden />
                              </button>

                              {exportarAbierto && (
                                <div
                                  role="menu"
                                  className="absolute right-0 top-full z-30 mt-1 flex w-60 flex-col gap-0.5 rounded-xl border border-white/10 bg-[#11161D] p-1.5 shadow-xl"
                                >
                          <button
                            type="button"
                            role="menuitem"
                            disabled={sugiriendo || exportando}
                            onClick={async () => {
                              setExportarAbierto(false);
                              if (
                                onceResumen.titulares > 0 &&
                                !(await confirmar(
                                  "Ya hay un once marcado. ¿Sustituirlo por el que se propone con los últimos onces del rival?",
                                ))
                              ) {
                                return;
                              }
                              void sugerirOnce();
                            }}
                            title={`Proponer el once de ${equipoDelOnce} con los últimos onces que ha sacado — después se cambia a mano`}
                            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left font-semibold text-[#C8A96B] transition hover:bg-[#C8A96B]/15 disabled:opacity-50"
                          >
                            {sugiriendo ? <Loader2 size={11} className="animate-spin" /> : <Wand2 size={11} />}
                            Sugerir el once
                          </button>
                          {/* 14/12/2026 (3.ª vuelta, marketing): «Usar el …» / «Volver al …», aquí y no suelto en la barra. */}
                          {pitchPlayers.length > 0 && once.doc.dibujo && dibujoSuyo && once.doc.dibujo !== dibujoSuyo && (
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setExportarAbierto(false);
                                once.ponDibujo(dibujoSuyo);
                              }}
                              title={`El ${once.doc.dibujo} lo ha elegido una persona. Su sistema más usado es el ${dibujoSuyo}${baseDelSistema ? ` (${baseDelSistema})` : ""}.`}
                              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-white/80 transition hover:bg-white/10"
                            >
                              <RotateCcw size={11} aria-hidden />
                              Usar el {dibujoSuyo} (el que más repite)
                            </button>
                          )}
                          {/*
                            El once, en un PDF que salta a cada ficha.

                            Sale para **todos** los equipos, no sólo para los
                            que ya tienen once marcado: antes el botón aparecía
                            con el primer jugador marcado, así que en un rival
                            al que no se había mirado no había ni por dónde
                            empezar. El once se monta ahora dentro del pop-up.
                          */}

                          {plantillaCampo.length > 0 && (
                            <button
                              type="button"
                              data-export-hide
                              /* No descarga: abre el pop-up donde se coloca
                                 el once y se eligen las dudas que se pintan. */
                              onClick={() => { setExportarAbierto(false); setPreparandoPdf(true); }}
                              disabled={exportando}
                              title={`Preparar el PDF del once probable de ${equipoDelOnce}`}
                              role="menuitem"
                              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left font-semibold text-[#C8A96B] transition hover:bg-[#C8A96B]/15 disabled:opacity-50"
                            >
                              {exportando ? (
                                <Loader2 size={11} className="animate-spin" />
                              ) : (
                                <FileDown size={11} />
                              )}
                              PDF del once
                            </button>
                          )}

                          {/* Y el que se lleva el portero: los que le tiran. */}

                          {plantillaCampo.length > 0 && (
                            <button
                              type="button"
                              data-export-hide
                              /* Tampoco descarga: abre el pop-up donde se
                                 elige a quién se lleva estudiado. */
                              onClick={() => { setExportarAbierto(false); setPreparandoPortero(true); }}
                              disabled={exportando}
                              title={`Preparar el PDF para el portero — quién tira de ${equipoDelOnce}`}
                              role="menuitem"
                              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left font-semibold text-[#C8A96B] transition hover:bg-[#C8A96B]/15 disabled:opacity-50"
                            >
                              {exportando ? (
                                <Loader2 size={11} className="animate-spin" />
                              ) : (
                                <Hand size={11} />
                              )}
                              PDF para el portero
                            </button>
                          )}

                          {/*
                            Y la plantilla entera en un PowerPoint, con cada
                            jugador como imagen suelta: es el documento que se
                            abre al cruzar alineaciones para borrar a los que
                            no salen. No depende del once —sale todo el mundo—,
                            así que está siempre que haya gente en el campo.
                          */}

                          {plantillaCampo.length > 0 && (
                            <button
                              type="button"
                              data-export-hide
                              onClick={() => { setExportarAbierto(false); exportarAlineacionPptx(); }}
                              disabled={exportando || alineacionEnMarcha}
                              title={`PowerPoint de día de partido de ${equipoDelOnce} — la plantilla entera colocada, para borrar a los que no salgan`}
                              role="menuitem"
                              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left font-semibold text-[#C8A96B] transition hover:bg-[#C8A96B]/15 disabled:opacity-50"
                            >
                              {exportando || alineacionEnMarcha ? (
                                <Loader2 size={11} className="animate-spin" />
                              ) : (
                                <Presentation size={11} />
                              )}
                              {alineacionEnMarcha ? "PowerPoint en marcha…" : "PowerPoint de día de partido"}
                            </button>
                          )}

                          {/*
                            Mandarlo al cuerpo técnico (17/11/2026): antes iba en la
                            tarjeta «Para la semana», que repetía los botones de esta
                            barra. Abre WhatsApp o el correo con el mensaje escrito; lo
                            descargado se adjunta a mano.
                          */}
                          {(() => {
                            const cabecera = [`Rival: ${equipoDelOnce}`, jornadaDeEquipo(ordenRivales, equipoDelOnce)?.titulo].filter(Boolean).join(" · ");
                            const mensaje = [cabecera, titularDelRival, "Os paso el informe del rival y el once probable."].filter(Boolean).join("\n\n");

                            return (
                              <div className="mt-1 flex gap-1 border-t border-white/10 pt-1.5">
                                <a
                                  role="menuitem"
                                  href={`https://wa.me/?text=${encodeURIComponent(mensaje)}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  onClick={() => setExportarAbierto(false)}
                                  className="flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-2 font-semibold text-white/80 transition hover:bg-white/10"
                                >
                                  <MessageCircle size={12} aria-hidden /> WhatsApp
                                </a>
                                <a
                                  role="menuitem"
                                  href={`mailto:?subject=${encodeURIComponent(cabecera)}&body=${encodeURIComponent(mensaje)}`}
                                  onClick={() => setExportarAbierto(false)}
                                  className="flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-2 font-semibold text-white/80 transition hover:bg-white/10"
                                >
                                  <Mail size={12} aria-hidden /> Correo
                                </a>
                              </div>
                            );
                          })()}

                                </div>
                              )}
                            </div>
                          )}


                          {(onceResumen.titulares > 0 ||
                            onceResumen.dudas > 0) && (
                            <button
                              type="button"
                              data-export-hide
                              onClick={async () => {
                                if (
                                  (await confirmar(
                                    "¿Vaciar el once probable de este equipo?",
                                  ))
                                ) {
                                  once.limpiar();
                                }
                              }}
                              title="Vaciar el once probable"
                              aria-label="Vaciar el once probable"
                              className="hidden rounded-full border border-white/10 p-2.5 text-white/35 transition hover:border-white/30 hover:text-white sm:block sm:p-1"
                            >
                              <RotateCcw size={11} />
                            </button>
                          )}

                          {/*
                            «Más» (29/10/2026): en el móvil la barra llevaba
                            nueve botones; quedan a la vista el dibujo, los
                            titulares, Informe y Exportar, y el resto (sugerir
                            once, volver al dibujo habitual, soltar los puestos
                            a mano, vaciar el once) cuelga de este menú. En
                            escritorio no existe: están sueltos como siempre.
                          */}
                          {pitchPlayers.length > 0 && (
                            <div
                              data-export-hide
                              className="relative sm:hidden"
                              onBlur={(evento) => {
                                if (!evento.currentTarget.contains(evento.relatedTarget as Node | null)) setMasAbierto(false);
                              }}
                              onKeyDown={(evento) => {
                                if (evento.key === "Escape") setMasAbierto(false);
                              }}
                            >
                              <button
                                type="button"
                                aria-haspopup="menu"
                                aria-expanded={masAbierto}
                                aria-label="Más acciones"
                                title="Más acciones"
                                onClick={() => setMasAbierto((abierto) => !abierto)}
                                className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/[0.04] text-white/70 transition hover:border-[#C8A96B] hover:text-white"
                              >
                                <MoreHorizontal size={16} />
                              </button>

                              {masAbierto && (
                                <div
                                  role="menu"
                                  className="absolute right-0 top-full z-30 mt-1 flex w-64 flex-col gap-0.5 rounded-xl border border-white/10 bg-[#11161D] p-1.5 shadow-xl"
                                >
                                  {plantillaCampo.length > 0 && (
                                    <button
                                      type="button"
                                      role="menuitem"
                                      disabled={sugiriendo || exportando}
                                      onClick={async () => {
                                        setMasAbierto(false);
                                        if (
                                          onceResumen.titulares > 0 &&
                                          !(await confirmar(
                                            "Ya hay un once marcado. ¿Sustituirlo por el que se propone con los últimos onces del rival?",
                                          ))
                                        ) {
                                          return;
                                        }
                                        void sugerirOnce();
                                      }}
                                      className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left font-semibold text-[#C8A96B] transition hover:bg-[#C8A96B]/15 disabled:opacity-50"
                                    >
                                      <Wand2 size={13} />
                                      Sugerir 11
                                    </button>
                                  )}

                                  {once.doc.dibujo &&
                                    dibujoSuyo &&
                                    once.doc.dibujo !== dibujoSuyo && (
                                      <button
                                        type="button"
                                        role="menuitem"
                                        onClick={() => {
                                          setMasAbierto(false);
                                          once.ponDibujo(dibujoSuyo);
                                        }}
                                        className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-white/80 transition hover:bg-white/10"
                                      >
                                        <RotateCcw size={13} aria-hidden />
                                        Suele jugar {dibujoSuyo}
                                      </button>
                                    )}

                                  {puestosAMano > 0 && (
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={async () => {
                                        setMasAbierto(false);
                                        if (
                                          (await confirmar(
                                            `¿Devolver a su sitio a ${puestosAMano === 1 ? "el jugador colocado" : `los ${puestosAMano} jugadores colocados`} a mano?`,
                                          ))
                                        ) {
                                          once.quitaPuestos();
                                        }
                                      }}
                                      className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-white/80 transition hover:bg-white/10"
                                    >
                                      <Hand size={13} />
                                      Soltar los {puestosAMano} puestos a mano
                                    </button>
                                  )}

                                  {(onceResumen.titulares > 0 || onceResumen.dudas > 0) && (
                                    <button
                                      type="button"
                                      role="menuitem"
                                      onClick={async () => {
                                        setMasAbierto(false);
                                        if (await confirmar("¿Vaciar el once probable de este equipo?")) {
                                          once.limpiar();
                                        }
                                      }}
                                      className="flex min-h-11 w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-white/80 transition hover:bg-white/10"
                                    >
                                      <RotateCcw size={13} />
                                      Vaciar el once probable
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          )}

                          <span
                            title="Arrastra a un jugador de un puesto a otro si el campo no lo pone donde juega. Se queda guardado con este rival."
                          >
                            {pitchVisibles.length} jugadores
                          </span>
                        </div>
                      </div>

                      <TacticalPitch
                        players={pitchVisibles}
                        sancionDe={sancionDe}
                        selectedId={selectedPlayer ? idDeJugador(selectedPlayer) : undefined}
                        activeTags={activeTags}
                        onceEstado={onceVistoDe}
                        onCiclarOnce={ciclarOnceDe}
                        onEtiquetas={abrirEtiquetasDe}
                        onPlayerClick={openPlayer}
                        dibujo={dibujoDelEquipo}
                        sitios={lecturaTemporada.porJugador}
                        puestos={once.doc.puestos}
                        asignados={titularesEnSuHueco.asignados}
                        /* Los «¿sancionado?» sin marcar se ven como las dudas, no en el desplegable del puesto (02/01/2027). */
                        dudas={dudasYSancionados}
                        onMover={mueveDePuesto}
                        nuevoDe={nuevoDe}
                        /* 20/11/2026 (ronda 5, fútbol): Usse Diao (234′) sin «muestra corta» en el campo; Scout individual ya lo decía. */
                        muestraCortaDe={(p) => {
                          const perfil = perfilesPorFicha.get(idDeJugador(p));
                          return perfil && perfil.minutos > 0 && perfil.minutos < MINUTOS_TENDENCIA ? `${Math.round(perfil.minutos).toLocaleString("es-ES")}′` : "";
                        }}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* SUS CENTRALES — qué pareja pone y cuánto le llegan con cada una, justo bajo el once probable (Opta, 01/01/2027, idea de X). */}

              <div id="ficha-centrales" className="min-w-0 scroll-mt-52">
              {selectedTeam && !loading && (
                <ParejasCentrales
                  equipo={selectedTeam}
                  plantilla={plantillaDelRival}
                  claveDe={idDeJugador}
                  probables={centralesProbables}
                  perfilDe={(clave) => perfilesPorFicha.get(clave)}
                  bajaDe={(ficha) => bajaDe(ficha)}
                  abrir={openPlayer}
                />
              )}
              </div>

              {/* 17/11/2026 (jueces): el campograma y el once, primero; cómo llega y el vídeo, debajo. */}
              {/* CÓMO LLEGA — lo que se pregunta antes de mirar a nadie */}

              {selectedTeam && !loading && (
                <div id="como-llega" className="min-w-0 scroll-mt-52">
                <VistazoRival
                  equipo={selectedTeam}
                  titularesSuyos={titularesSuyosDuelos}
                  /* El dibujo que espera el analista, con el mismo nombre que el campograma (27/11/2026, ronda 11). */
                  dibujoEsperado={dibujoEsperadoTexto}
                  rivalId={enfrentamientoDe(ordenRivales, selectedTeam)?.id ?? ""}
                  vistazo={
                    /* El dibujo, el mismo dato que el campograma (29/10/2026): antes uno contaba 8 alineaciones y el otro 9. */
                    /* 17/11/2026: el de Wyscout, el mismo con el que se dibuja el once. */
                    /* 28/11/2026 (jueces de estilo): mientras Wyscout no contesta, la tarjeta del dibujo espera; antes salía con BeSoccer y cambiaba de cifra al llegar. */
                    vistazoRival && !perfilesListos
                      ? { ...vistazoRival, dibujo: null }
                      : vistazoRival && sistemaWyscout
                      ? { ...vistazoRival, dibujo: { estructura: sistemaWyscout.sistema, veces: sistemaWyscout.veces, de: sistemaWyscout.de } }
                      : vistazoRival && pitchTeam === selectedTeam && lecturaTemporada.estructura
                        ? { ...vistazoRival, dibujo: { estructura: lecturaTemporada.estructura, veces: lecturaTemporada.veces, de: lecturaTemporada.alineaciones } }
                        : vistazoRival
                  }
                  fuenteDibujo={sistemaWyscout ? "Wyscout" : "BeSoccer"}
                  jornada={jornadaDeEquipo(ordenRivales, selectedTeam)}
                  aspectos={perfilesRival?.aspectos ?? []}
                  equipos={perfilesRival?.equipos ?? 0}
                  partidosWyscout={perfilesRival?.partidos ?? 0}
                  avisos={avisosRival}
                  dano={danoDelRival}
                  enlaces={[]}
                  abreJugador={(nombre) => {
                    const ficha = fichaRivalDe(nombre);
                    return ficha ? () => openPlayer(ficha) : null;
                  }}
                  /* «Manín» de BeSoccer con el nombre de su ficha, «Manin» (27/11/2026, ronda 10, fútbol). */
                  nombreDe={(nombre) => {
                    const ficha = fichaRivalDe(nombre);
                    const suyo = ficha ? String(ficha["NOMBRE DEPORTIVO"] || ficha.JUGADOR || "").trim() : "";
                    return suyo ? conTildes(nombrePropio(suyo)) : nombre;
                  }}
                />
                </div>
              )}

              {/* EL HUECO DE SU PLANTILLA — el puesto más flojo frente a la categoría (Wyscout, 30/12/2026, idea de X). */}

              <div id="ficha-hueco" className="min-w-0 scroll-mt-52">
              {selectedTeam && !loading && (
                <HuecoPlantilla
                  equipo={selectedTeam}
                  nombreDe={nombreDeLateral}
                  abreJugador={(wyscout) => {
                    const ficha = fichaPorWyscout.get(wyscout);
                    return ficha ? () => openPlayer(ficha) : null;
                  }}
                />
              )}
              </div>

              {/* QUIÉN CREA LA AMENAZA — xT/90 de pases y conducciones, npxG/90 y xA/90 (Opta, 26/11/2026). */}
              {/* 15/12/2026 (jueces): tras «Cómo llega» y antes de «Caras nuevas»: lee el evento a evento de 12 partidos y tarda unos segundos; justo bajo el campograma, lo primero era un esqueleto. */}

              <div id="ficha-amenaza" className="min-w-0 scroll-mt-52">
              {selectedTeam && !loading && (
                <AmenazaXT
                  equipo={selectedTeam}
                  nombres={fichasNombreRival}
                />
              )}
              </div>

              {/* CARAS NUEVAS — quién debutó o vuelve en sus 2 últimos y qué aportó, encima del once probable (Opta, 07/12/2026). */}

              <div id="ficha-caras" className="min-w-0 scroll-mt-52">
              {selectedTeam && !loading && (
                <CarasNuevas
                  datos={carasNuevasDatos}
                  equipo={selectedTeam}
                  titulares={pitchTeam === selectedTeam ? titularesClavesFicha : undefined}
                  nombreDe={(clave) => {
                    const ficha = plantillaDelRival.find((p) => idDeJugador(p) === clave);
                    return ficha ? conTildes(nombrePropio(String(ficha["NOMBRE DEPORTIVO"] || ficha.JUGADOR || "").trim())) : "";
                  }}
                  abrir={(clave) => {
                    const ficha = plantillaDelRival.find((p) => idDeJugador(p) === clave);
                    if (ficha) openPlayer(ficha);
                  }}
                />
              )}
              </div>


              {/* SUS LATERALES — ¿suben y defienden, o dejan la espalda? Plano ataque-defensa de su grupo (04/12/2026, idea de X). */}

              {selectedTeam && !loading && perfilesListos && perfilesRival?.laterales && (
                <PlanoLaterales
                  id="x-idea-2128519588073591012-1"
                  /* (la barra de secciones salta aquí por este id) */
                  plano={perfilesRival.laterales}
                  equipo={selectedTeam}
                  nombreDe={nombreDeLateral}
                  carrileros={/^(3|5)-/.test(dibujoDelEquipo)}
                  puestoDe={puestoDeLateral}
                  abreJugador={(wyscout) => {
                    const ficha = fichaPorWyscout.get(wyscout);
                    return ficha ? () => openPlayer(ficha) : null;
                  }}
                />
              )}

              {/* ¿RELACIONISTA? — tres filtros de pase con umbral frente a su liga y al Castilla (24/12/2026, idea de X). */}

              <div id="ficha-relacionista" className="min-w-0 scroll-mt-52">{selectedTeam && !loading && <Relacionista foco={selectedTeam} compacto id="x-idea-relacionista" />}</div>

              {/* RESÚMENES — el vídeo oficial de cada partido suyo (canal de la RFEF). */}

              {/*
                17/11/2026 (ronda 19, jueces de análisis): plegados. Ya están a un
                toque en la tira de arriba («▶ Sus goles en vídeo», «▶ Su último
                partido»), y abiertos empujaban la plantilla seis capas abajo.
              */}
              {selectedTeam && !loading && (
                <details id="ficha-video" className="group mt-6 min-w-0 scroll-mt-52 rounded-2xl border border-white/10 bg-white/[0.02] px-3 py-2 sm:px-4" data-export-hide>
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-2 py-1 text-sm font-semibold text-white/80 hover:text-white">
                    <span>▶ Vídeo de {selectedTeam}: resúmenes de sus partidos y sus goles, uno a uno</span>
                    <span className="shrink-0 text-[12px] font-medium text-white/55 group-open:hidden">Abrir</span>
                    <span className="hidden shrink-0 text-[12px] font-medium text-white/55 group-open:inline">Cerrar</span>
                  </summary>

                  {/* RESÚMENES — el vídeo oficial de cada partido suyo (canal de la RFEF). */}
                  <ResumenesRival equipo={selectedTeam} />

                  {/* GOLES EN VÍDEO — los suyos y los que encaja, de seguido o uno a uno (16/11/2026). */}
                  <SeccionGolesDelRival equipo={selectedTeam} />
                </details>
              )}

              {/* REVULSIVOS — quién le cambia el partido desde el banquillo (Opta). */}

              <div id="ficha-revulsivos" className="min-w-0 scroll-mt-52">{selectedTeam && !loading && <Revulsivos equipo={selectedTeam} />}</div>

              </>
            )}

            {/* PIZARRA TÁCTICA DEL RIVAL */}

            {view === "pizarra" && boardSquad && (
              <RivalBoardPanel key={boardSquad.equipo} squad={boardSquad} />
            )}
          </div>
        </section>
      </div>

      {/* CÓMO VA A SALIR EL ONCE — PASO PREVIO AL PDF */}

      {preparandoPdf && (
        <OnceCampoDialog
          equipo={equipoDelOnce}
          jugadores={campoJugadores}
          plantilla={plantillaDelOnce}
          campo={once.doc.campo}
          tema={theme}
          exportando={exportando}
          onMover={once.mover}
          onAlCampo={once.alCampo}
          onQuitar={once.quitar}
          onAnadir={(clave) => once.marcar(clave, "titular")}
          onSustituir={once.sustituir}
          onRecolocar={once.recolocar}
          onSugerir={() => void sugerirOnce()}
          sugiriendo={sugiriendo}
          onExportar={() => void exportarOncePdf()}
          onPrevisualizar={() => void verOncePdf()}
          onCerrar={() => setPreparandoPdf(false)}
        />
      )}

      {/* EL DOCUMENTO, ANTES DE BAJARLO */}

      {vistaPdf && (
        <VistaPreviaPdf
          titulo={vistaPdf.titulo}
          subtitulo={vistaPdf.nombre}
          blob={vistaPdf.blob}
          nombre={vistaPdf.nombre}
          onDescargar={() => {
            /* Se baja **el mismo** documento que se está viendo, no uno nuevo:
               volver a montarlo podría dar otro si algo ha cambiado por debajo
               mientras se miraba. */
            const enlace = document.createElement("a");

            enlace.href = URL.createObjectURL(vistaPdf.blob);
            enlace.download = vistaPdf.nombre;
            enlace.click();

            /* Se suelta después: soltarlo al momento deja en Safari (y en
               algún Firefox) la descarga vacía o fallida (19/10/2026). */
            const url = enlace.href;
            window.setTimeout(() => URL.revokeObjectURL(url), 60_000);

            toast.success("Descargado", { description: vistaPdf.nombre });
          }}
          onCerrar={() => setVistaPdf(null)}
        />
      )}

      {/* QUÉ PARTIDOS SE LLEVAN LAS HOJAS 9 Y 10 */}

      {eleccionInforme && !hojasInforme && (
        <InformePartidosDialog
          equipo={equipoDelOnce}
          /* Los goles de jugada que cuenta BeSoccer: es lo que reparte la
             propuesta de Wyscout, para que el pop-up y la hoja digan lo
             mismo. */
          golesDeJugada={golesDeJugada(eleccionInforme.informe)}
          partidos={eleccionInforme.partidos}
          elegidos={partidosInforme}
          porDefecto={eleccionInforme.porDefecto}
          maximo={eleccionInforme.partidos.length}
          montando={exportando}
          onCambiar={eligePartidos}
          onMontar={(ids) => void montarInforme(ids)}
          onCerrar={() => setEleccionInforme(null)}
        />
      )}

      {/* EL INFORME DEL RIVAL, ANTES DE EXPORTARLO */}

      {hojasInforme && (
        <InformePptEditor
          equipo={equipoDelOnce}
          hojas={hojasInforme}
          exportando={exportando}
          onExportar={(hojas) => exportarInformeEditado(hojas)}
          onCerrar={() => setHojasInforme(null)}
        />
      )}

      {/* QUIÉN SALE EN EL PDF DEL PORTERO */}

      {preparandoPortero && (
        <PorteroPdfDialog
          equipo={equipoDelOnce}
          candidatos={candidatosPortero}
          porDefecto={porteroPorDefecto}
          elegidos={porteroElegidos}
          sinOnce={sinOnceMarcado}
          exportando={exportando}
          onCambiar={(claves) =>
            setElegidosPortero({ equipo: equipoDelOnce, claves })
          }
          onExportar={(claves) => void exportarPorteroPdf(claves)}
          onPrevisualizar={(claves) => void verPorteroPdf(claves)}
          onCerrar={() => setPreparandoPortero(false)}
        />
      )}

      {/* MODAL */}

      {editForm && (
        <div
          /* `modal-veil` y no `bg-black/80`: esa clase de Tailwind arrastra a
             blanco todo el texto que lleva dentro en modo día (ver
             `app/globals.css`), y la ficha se quedaba en blanco sobre blanco. */
          className="modal-veil fixed inset-0 z-50 flex items-center justify-center overflow-y-auto p-2 backdrop-blur-sm sm:p-4 md:p-8"
          role="dialog"
          aria-modal="true"
          onClick={() => closePlayer()}
        >
          <div
            /* Lo que se lleva la exportación a PNG / PDF: la ficha, no la
               página que ha quedado detrás del velo. */
            data-export-panel
            /* La ficha ya no es una columna estrecha con todo apilado: se
               despliega a lo ancho, así que necesita el ancho de la pantalla. */
            className="relative flex max-h-[96vh] w-full min-w-0 max-w-[1500px] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#11161D] shadow-2xl"
            onClick={(event) => event.stopPropagation()}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
          >
            {/* HEADER MODAL */}

            <div className="flex min-w-0 items-center justify-between gap-3 border-b border-white/10 p-3 sm:p-4 md:p-6">
              <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                {!isCreating && (
                  <button
                    data-export-hide
                    onClick={() => navigatePlayer(-1)}
                    disabled={selectedIndex <= 0}
                    aria-label="Jugador anterior"
                    className="shrink-0 rounded-full border border-white/10 p-2 transition hover:border-[#C8A96B] disabled:opacity-20"
                  >
                    <ChevronLeft size={20} />
                  </button>
                )}

                {/* El club al que se está mirando, con su escudo: la ficha se
                    exporta suelta y sin él no se sabe de quién es. */}
                {!isCreating && (
                  <EscudoEquipo
                    nombre={editForm.NOMBRE_EQUIPO || ""}
                    escudo={escudoDe(editForm)}
                    lado={40}
                    segunModo
                    className="hidden sm:flex"
                  />
                )}

                <div className="min-w-0">
                  <p className="truncate text-xs uppercase tracking-[0.2em] text-[#C8A96B]">
                    {isCreating ? "NUEVO JUGADOR" : editForm.NOMBRE_EQUIPO}

                    {!isCreating && selectedIndex >= 0 && (
                      <span className="ml-2 text-white/25">
                        {selectedIndex + 1}/{listPlayers.length}
                      </span>
                    )}
                  </p>

                  <h2 className="truncate text-lg font-semibold sm:text-xl md:text-2xl">
                    {isCreating
                      ? "Añadir jugador"
                      : editForm["NOMBRE DEPORTIVO"] || editForm.JUGADOR}
                  </h2>
                </div>

                {!isCreating && (
                  <button
                    data-export-hide
                    onClick={() => navigatePlayer(1)}
                    disabled={selectedIndex >= listPlayers.length - 1}
                    aria-label="Jugador siguiente"
                    className="shrink-0 rounded-full border border-white/10 p-2 transition hover:border-[#C8A96B] disabled:opacity-20"
                  >
                    <ChevronRight size={20} />
                  </button>
                )}
              </div>

              {/* Los mandos de la ventana no pintan nada en un PDF. */}

              <div data-export-hide className="flex shrink-0 items-center gap-3">
                {isCreating ? (
                  isDirty && (
                    <span className="hidden rounded-full border border-[#C8A96B]/30 bg-[#C8A96B]/10 px-3 py-1 text-xs text-[#C8A96B] sm:inline">
                      Sin añadir todavía
                    </span>
                  )
                ) : (
                  /* En una caja propia: el `inline-flex` del aviso le ganaba al
                     `hidden` y en el móvil salía dos veces (arriba y al pie),
                     comiéndose el nombre del jugador (21/10/2026). */
                  <span className="hidden sm:inline-flex">
                    <AutoSaveStatus
                      estado={autoFicha.status}
                      guardadoEn={autoFicha.lastSavedAt}
                      onReintentar={() => void autoFicha.flush()}
                    />
                  </span>
                )}

                <button
                  onClick={() => closePlayer()}
                  aria-label="Cerrar"
                  className="shrink-0 rounded-full p-2 text-white/50 transition hover:bg-white/10 hover:text-white"
                >
                  <X size={22} />
                </button>
              </div>
            </div>

            {/* BODY */}

            <div className="min-w-0 overflow-y-auto">
              {/* ================================================== */}
              {/* BANDA DE CABECERA — la ficha en horizontal          */}
              {/* ================================================== */}

              <div className="flex min-w-0 flex-col gap-4 border-b border-white/10 bg-gradient-to-r from-[#C8A96B]/[0.07] via-transparent to-transparent p-3 sm:p-4 md:flex-row md:items-start md:gap-5 md:p-6">
                {/* FOTO */}

                <div className="relative shrink-0 self-center md:self-start">
                  <div className="h-32 w-32 overflow-hidden rounded-2xl border border-white/10 bg-[#0B0F14] sm:h-40 sm:w-40">
                    {editForm.FOTO ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={editForm.FOTO}
                        alt={
                          editForm["NOMBRE DEPORTIVO"] || editForm.JUGADOR || ""
                        }
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center">
                        <UserRound size={64} className="text-white/20" />
                      </div>
                    )}
                  </div>

                  {editForm.DORSAL !== "" && editForm.DORSAL !== undefined && (
                    <span className="absolute -bottom-2 -right-2 flex h-9 min-w-9 items-center justify-center rounded-full bg-[#C8A96B] px-2 text-base font-bold text-black shadow-lg">
                      {editForm.DORSAL}
                    </span>
                  )}
                </div>

                {/* IDENTIDAD Y DATOS */}

                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    {slotDelJugador && (
                      <span
                        className="shrink-0 rounded-md px-2 py-0.5 text-[12px] font-bold tracking-wider"
                        style={{
                          background: `${slotDelJugador.line.color}26`,
                          color: chipInk(slotDelJugador.line.color),
                        }}
                      >
                        {slotDelJugador.slot.code}
                      </span>
                    )}

                    {editForm["POSICIÓN"] && (
                      <span className="min-w-0 truncate text-sm text-white/50">
                        {editForm["POSICIÓN"]}
                      </span>
                    )}

                    {editForm["2º POSICIÓN"] &&
                      editForm["2º POSICIÓN"] !== "." && (
                        <span className="shrink-0 rounded-md border border-white/10 px-1.5 py-0.5 text-[12px] text-white/40">
                          2ª {editForm["2º POSICIÓN"]}
                        </span>
                      )}

                    {editForm.ROL && (
                      <span className="shrink-0 rounded-full border border-[#C8A96B]/30 bg-[#C8A96B]/10 px-2.5 py-0.5 text-[12px] font-semibold text-[#E4C977]">
                        {editForm.ROL}
                      </span>
                    )}
                  </div>

                  <p className="mt-2 min-w-0 truncate text-sm text-white/45">
                    {editForm.JUGADOR}
                  </p>

                  {/* DATOS EN HORIZONTAL — lo que se mira de un vistazo */}

                  {datosCabecera.length > 0 && (
                  <dl className="mt-3 flex min-w-0 flex-wrap gap-2">
                    {datosCabecera.map((dato) => (
                      <div
                        key={dato.label}
                        className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-1.5"
                      >
                        <dt className="text-[12px] uppercase tracking-[0.16em] text-white/35">
                          {dato.label}
                        </dt>

                        <dd className="mt-0.5 max-w-[160px] truncate text-sm font-semibold text-white">
                          {dato.valor}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  )}
                </div>

                {/* ONCE PROBABLE + ENLACES */}

                <div className="flex shrink-0 flex-col gap-3 md:w-52">
                  {onceDelJugador && (
                    <div className="rounded-2xl border border-white/10 bg-[#0B0F14] p-3">
                      <p className="mb-2 text-[12px] uppercase tracking-[0.18em] text-white/35">
                        Once probable
                      </p>

                      {/*
                      | En el PNG / PDF sobrevive sólo la opción marcada: las
                      | otras dos son un selector que en papel no se puede
                      | pulsar, y la que queda se lee como el dato. Es el mismo
                      | criterio que siguen las etiquetas.
                      */}
                      <div
                        role="group"
                        aria-label="Estado en el once probable"
                        className="grid grid-cols-3 gap-1 md:grid-cols-2"
                      >
                        {ESTADOS_ONCE.map((opcion) => {
                          const activo = onceDelJugador.estado === opcion.valor;

                          const color = opcion.color;

                          return (
                            <button
                              key={opcion.label}
                              type="button"
                              {...(activo ? {} : { "data-export-hide": "" })}
                              onClick={() => onceDelJugador.marcar(opcion.valor)}
                              className={`min-w-0 truncate rounded-lg border px-1 py-1.5 text-[11.5px] font-semibold transition ${
                                activo
                                  ? ""
                                  : "border-white/10 text-white/40 hover:border-white/30 hover:text-white/70"
                              }`}
                              style={
                                activo && color
                                  ? {
                                      borderColor: `${color}80`,
                                      background: `${color}26`,
                                      color: chipInk(color),
                                    }
                                  : activo
                                    ? {
                                        /* «Fuera» no tiene color propio, así
                                           que lleva la tinta del tema: en
                                           blanco fijo desaparecía en modo
                                           día. */
                                        borderColor:
                                          "rgb(var(--rmcf-ink-rgb) / .35)",
                                        color: "rgb(var(--rmcf-ink-rgb) / 1)",
                                      }
                                    : undefined
                              }
                            >
                              {opcion.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    {editForm.VIDEO && (
                      <a
                        href={editForm.VIDEO}
                        target="_blank"
                        rel="noreferrer"
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[12px] transition hover:border-[#C8A96B]"
                      >
                        <Video size={14} className="text-[#C8A96B]" />
                        Ver vídeo
                        <ExternalLink size={11} />
                      </a>
                    )}

                    {editForm.DOC && (
                      <a
                        href={editForm.DOC}
                        target="_blank"
                        rel="noreferrer"
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[12px] transition hover:border-[#C8A96B]"
                      >
                        <FileText size={14} className="text-[#C8A96B]" />
                        Documento
                        <ExternalLink size={11} />
                      </a>
                    )}

                    {besoccerDelJugador && (
                      <a
                        href={besoccerDelJugador}
                        target="_blank"
                        rel="noreferrer"
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[12px] transition hover:border-[#C8A96B]"
                      >
                        <BarChart3 size={14} className="text-[#C8A96B]" />
                        BeSoccer
                        <ExternalLink size={11} />
                      </a>
                    )}
                  </div>

                  {/*
                    Su vídeo y su duelo, con él ya elegido (17/11/2026, jueces de
                    marketing): Scout individual abre con sus cortes filtrados
                    (`?jugador=`) y Duelos, con su rival puesto.
                  */}
                  {!isCreating && editForm.NOMBRE_EQUIPO && (
                    <div data-export-hide className="flex flex-wrap gap-2">
                      <Link
                        href={`/scout-rival-individual?equipo=${encodeURIComponent(String(editForm.NOMBRE_EQUIPO))}&jugador=${encodeURIComponent(String(editForm["NOMBRE DEPORTIVO"] || editForm.JUGADOR || ""))}`}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[12px] font-semibold transition hover:border-[#C8A96B]"
                      >
                        <Video size={14} className="text-[#C8A96B]" />
                        Sus cortes (Sus jugadores en vídeo)
                      </Link>
                      <Link
                        /* Con él ya elegido (20/11/2026, ronda 5, análisis): Duelos abre su duelo con `?jugador=`. */
                        href={`/duelos?equipo=${encodeURIComponent(String(editForm.NOMBRE_EQUIPO))}&jugador=${encodeURIComponent(String(editForm["NOMBRE DEPORTIVO"] || editForm.JUGADOR || ""))}`}
                        className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-[12px] font-semibold transition hover:border-[#C8A96B]"
                      >
                        <Swords size={14} className="text-[#C8A96B]" />
                        Su duelo
                      </Link>
                    </div>
                  )}

                  {/* Sus clips de Hudl («RIVAL - JUGADOR»), al portátil en un .zip o uno a uno (17/11/2026). */}
                  <ClipsHudlJugador
                    equipo={String(editForm.NOMBRE_EQUIPO ?? "")}
                    jugador={{ nombres: [String(editForm["NOMBRE DEPORTIVO"] ?? ""), String(editForm.JUGADOR ?? "")], dorsal: String(editForm.DORSAL ?? "") }}
                    /* Con la plantilla entera (17/11/2026): si el nombre de la lista casa a dos, decide el dorsal o nadie. */
                    plantilla={players
                      .filter((p) => p.NOMBRE_EQUIPO === editForm.NOMBRE_EQUIPO)
                      .map((p) => ({ nombres: [String(p["NOMBRE DEPORTIVO"] ?? ""), String(p.JUGADOR ?? "")], dorsal: String(p.DORSAL ?? "") }))}
                  />

                  <button
                    type="button"
                    data-export-hide
                    onClick={() => setEditandoDatos((abierto) => !abierto)}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-[12px] font-semibold transition ${
                      editandoDatos
                        ? "border-[#C8A96B] bg-[#C8A96B]/15 text-[#C8A96B]"
                        : "border-white/10 text-white/55 hover:border-[#C8A96B] hover:text-white"
                    }`}
                  >
                    {editandoDatos ? <X size={13} /> : <SquarePen size={13} />}
                    {editandoDatos ? "Cerrar datos" : "Editar datos"}
                  </button>
                </div>
              </div>

              {/* ================================================== */}
              {/* FICHA DE DATOS — sólo al pedirla                    */}
              {/* ================================================== */}

              {editandoDatos && (
                <div
                  data-export-hide
                  className="min-w-0 border-b border-white/10 bg-[#0B0F14]/60 p-3 sm:p-4 md:p-6"
                >
                  <p className="mb-4 text-[12px] uppercase tracking-[0.2em] text-white/35">
                    Datos del jugador
                  </p>

                  <div className="grid min-w-0 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <EditableField
                      label="Nombre completo"
                      value={editForm.JUGADOR}
                      onChange={(value) => updateForm("JUGADOR", value)}
                    />

                    <EditableField
                      label="Nombre deportivo"
                      value={editForm["NOMBRE DEPORTIVO"]}
                      onChange={(value) =>
                        updateForm("NOMBRE DEPORTIVO", value)
                      }
                    />

                    <EditableField
                      label="Equipo"
                      value={editForm.NOMBRE_EQUIPO}
                      onChange={(value) => updateForm("NOMBRE_EQUIPO", value)}
                    />

                    <EditableField
                      label="Dorsal"
                      value={editForm.DORSAL}
                      inputMode="numeric"
                      onChange={(value) => updateForm("DORSAL", value)}
                    />

                    <EditableField
                      label="Posición"
                      value={editForm["POSICIÓN"]}
                      onChange={(value) => updateForm("POSICIÓN", value)}
                    />

                    <EditableField
                      label="2ª posición"
                      value={editForm["2º POSICIÓN"]}
                      onChange={(value) => updateForm("2º POSICIÓN", value)}
                    />

                    <EditableField
                      label="Pie"
                      value={editForm["PIE DOMINANTE"]}
                      onChange={(value) => updateForm("PIE DOMINANTE", value)}
                    />

                    <EditableField
                      label="Edad"
                      value={editForm.EDAD}
                      inputMode="numeric"
                      onChange={(value) => updateForm("EDAD", value)}
                    />

                    <EditableField
                      label="Altura"
                      value={editForm.ALTURA}
                      onChange={(value) => updateForm("ALTURA", value)}
                    />

                    <EditableField
                      label="Peso"
                      value={editForm.PESO}
                      onChange={(value) => updateForm("PESO", value)}
                    />

                    <EditableField
                      label="Procedencia"
                      value={editForm.PROCEDENCIA}
                      onChange={(value) => updateForm("PROCEDENCIA", value)}
                    />

                    <EditableField
                      label="Lugar nacimiento"
                      value={editForm["LUGAR DE NACIMIENTO"]}
                      onChange={(value) =>
                        updateForm("LUGAR DE NACIMIENTO", value)
                      }
                    />

                    <EditableDateField
                      label="Fecha incorporación"
                      value={editForm["FECHA INCORPORACIÓN"]}
                      onChange={(value) =>
                        updateForm("FECHA INCORPORACIÓN", value)
                      }
                    />

                    <EditableField
                      label="Estado"
                      value={editForm.ESTADO}
                      onChange={(value) => updateForm("ESTADO", value)}
                    />

                    <EditableField
                      label="Rol"
                      value={editForm.ROL}
                      onChange={(value) => updateForm("ROL", value)}
                    />

                    <EditableField
                      label="Foto URL"
                      value={editForm.FOTO}
                      onChange={(value) => updateForm("FOTO", value)}
                    />

                    <div>
                      <EditableField
                        label="Vídeo YouTube (URL)"
                        value={editForm.VIDEO}
                        onChange={(value) => updateForm("VIDEO", value)}
                        placeholder="https://youtu.be/…"
                      />

                      {/*
                        Y si el corte ya está en el canal, se elige en vez de
                        pegarlo a mano. Los que se suben desde el coding
                        filtrando por el jugador caen solos en esta casilla;
                        esto cubre lo demás: lo subido antes, lo montado sin
                        filtrar y lo que alguien colgó a mano.

                        La `key` por equipo lo monta de nuevo al pasar a un
                        jugador de otro equipo: la lista elegida se conserva
                        (`previa || puesta`) y sin esto seguía la del anterior.
                      */}
                      <EligeVideoDeLista
                        key={String(editForm.NOMBRE_EQUIPO ?? "")}
                        equipo={String(editForm.NOMBRE_EQUIPO ?? "")}
                        jugador={String(
                          editForm["NOMBRE DEPORTIVO"] || editForm.JUGADOR || "",
                        )}
                        dorsal={String(editForm.DORSAL ?? "")}
                        valor={editForm.VIDEO}
                        onElegir={(url) => updateForm("VIDEO", url)}
                      />
                    </div>

                    <EditableField
                      label="Documento URL"
                      value={editForm.DOC}
                      onChange={(value) => updateForm("DOC", value)}
                    />
                  </div>
                </div>
              )}

              {/* ================================================== */}
              {/* RENDIMIENTO — a todo lo ancho, que es como se lee    */}
              {/* ================================================== */}

              <div className="min-w-0 p-3 sm:p-4 md:p-6">
                <PlayerStatsCard
                  stats={statsDelJugador}
                  loading={statsLoading}
                  missing={statsMissing}
                  slot={slotDelJugador?.slot.key ?? null}
                  side={detectSide(normalize(editForm["POSICIÓN"]))}
                  positionCode={slotDelJugador?.slot.code}
                  temporadaActual={statsDoc?.temporada}
                />

                {/* Y cómo juega, contra los de su puesto en la categoría. */}

                {perfilDelEditado && (
                  <div className="mt-5">
                    <PerfilWyscoutCard perfil={perfilDelEditado} besoccer={besoccerDelEditado} />
                  </div>
                )}

                {/* Si ha llegado con la liga empezada: contra el compañero al que sustituye (Wyscout, 01/01/2027, idea de X). */}

                {!isCreating &&
                  (esFichajeTardio(editForm) ? (
                    <RelevoFichaje
                      key={idDeJugador(editForm)}
                      equipo={String(equipoDelEditado || "")}
                      clave={idDeJugador(editForm)}
                      plantilla={plantillaDelEditado}
                      claveDe={idDeJugador}
                      sigue={sigueEnPlantilla}
                    />
                  ) : (
                    <SinRelevo
                      otros={players
                        .filter((p) => sigueEnPlantilla(p) && esFichajeTardio(p))
                        .slice(0, 4)
                        .map((p) => `${p["NOMBRE DEPORTIVO"] || p.JUGADOR} (${p.NOMBRE_EQUIPO})`)}
                    />
                  ))}

                {/* Lo que hace más y menos que la temporada pasada, aunque fuera en otro equipo (Wyscout, 01/01/2027, idea de X). */}

                {!isCreating && perfilesListos && (
                  <LoQueHaCambiado
                    cambio={perfilDelEditado?.cambio}
                    companeros={(perfilesRival?.perfiles ?? []).filter((p) => p.cambio?.suben.length || p.cambio?.bajan.length).map((p) => p.jugador).slice(0, 4)}
                  />
                )}

                {/* Si es lateral o carrilero: dónde cae en el plano ataque-defensa de su grupo (04/12/2026, idea de X). */}

                {perfilDelEditado?.puesto === "LAT" && perfilesRival?.laterales?.puntos.some((p) => p.suyo && p.jugador === perfilDelEditado.jugador) && (
                  <div className="mt-5">
                    <PlanoLaterales
                      plano={perfilesRival.laterales}
                      equipo={String(editForm.NOMBRE_EQUIPO || selectedTeam || "")}
                      nombreDe={nombreDeLateral}
                      foco={perfilDelEditado.jugador}
                    />
                  </div>
                )}

                {/* Si es lateral: con qué extremo delante juega cómo (Opta, 30/12/2026, idea de X). */}

                {!isCreating && perfilDelEditado?.puesto === "LAT" && (editForm.NOMBRE_EQUIPO || selectedTeam) && (
                  <ConQuienDelante
                    equipo={String(editForm.NOMBRE_EQUIPO || selectedTeam || "")}
                    clave={idDeJugador(editForm)}
                    plantilla={plantillaDelEditado}
                    claveDe={idDeJugador}
                    titulares={String(editForm.NOMBRE_EQUIPO || selectedTeam) === selectedTeam ? titularesClavesFicha : new Set<string>()}
                  />
                )}

                {/* Y si ya jugamos contra ellos, lo que hizo contra nosotros frente a su media (Opta, 27/11/2026). */}

                {!isCreating && (
                  <FranjaContraNosotros
                    equipo={String(editForm.NOMBRE_EQUIPO || selectedTeam || "")}
                    jugador={String(editForm["NOMBRE DEPORTIVO"] || editForm.JUGADOR || "").trim()}
                    nombres={plantillaDelEditado.map((p) => String(p["NOMBRE DEPORTIVO"] || p.JUGADOR || "").trim())}
                  />
                )}

                {/* Y si es delantero o mediapunta, cómo define (Opta): goles frente a xG y de dónde tira. */}

                {!isCreating && (editForm.NOMBRE_EQUIPO || selectedTeam) && (
                  <div className="mt-5">
                    <DefinicionDelantero
                      equipo={editForm.NOMBRE_EQUIPO || selectedTeam}
                      clave={idDeJugador(editForm)}
                      plantilla={plantillaDelEditado}
                      claveDe={idDeJugador}
                    />
                  </div>
                )}

                {/* ¿Ha cambiado de papel? Sus últimos 5 frente al resto: área, remates y xA (Opta, 02/12/2026). */}

                {!isCreating && (editForm.NOMBRE_EQUIPO || selectedTeam) && (
                  <div className="mt-5">
                    <CambioDePapel
                      equipo={editForm.NOMBRE_EQUIPO || selectedTeam}
                      clave={idDeJugador(editForm)}
                      plantilla={plantillaDelEditado}
                      claveDe={idDeJugador}
                    />
                  </div>
                )}

                {/* Si es portero: remates a puerta que recibe frente a goles que evita, y desde dónde le marcan (Opta, 02/12/2026). */}

                {!isCreating && (editForm.NOMBRE_EQUIPO || selectedTeam) && (
                  <div className="mt-5">
                    <PorteroTirosEvitados
                      equipo={editForm.NOMBRE_EQUIPO || selectedTeam}
                      clave={idDeJugador(editForm)}
                      plantilla={plantillaDelEditado}
                      claveDe={idDeJugador}
                    />
                  </div>
                )}

                {/* El dictado es una herramienta de edición: fuera del PDF. */}

                <div data-export-hide className="mt-5">
                  <RivalVoicePanel
                    current={editForm as unknown as Record<string, unknown>}
                    equipo={editForm.NOMBRE_EQUIPO || selectedTeam}
                    tagCatalog={voiceTagCatalog}
                    activeTagKeys={voiceTagKeys}
                    onApply={applyVoice}
                  />
                </div>

                {/* ============================================== */}
                {/* ANÁLISIS                                        */}
                {/* ============================================== */}

                {/*
                | Las etiquetas, en una franja fina a todo lo ancho: son el
                | resumen de lo que viene debajo y se leen de corrido, no
                | metidas en una columna.
                |
                | Y debajo tres columnas del mismo ancho y el mismo alto —lo que
                | hace bien en verde, por dónde se le gana en rojo, y quién es en
                | la tercera—, que es como sale también el PDF del once. Antes
                | eran tres columnas descuadradas (etiquetas + características,
                | fortalezas + debilidades, observaciones sola) y no había manera
                | de comparar lo bueno con lo malo de un vistazo.
                */}

                <div className="mt-5">
                  <TagPicker
                    value={editForm.IMPACTO}
                    onChange={(value) => updateForm("IMPACTO", value)}
                    linea={lineaDelEditado}
                    compacto
                  />
                </div>

                <div className="mt-3 grid min-w-0 items-stretch gap-3 lg:grid-cols-3">
                  <AnalisisColumna color={TONE_COLOR.fortaleza}>
                    <EditableTextarea
                      label="Fortalezas"
                      color={TONE_COLOR.fortaleza}
                      crece
                      value={editForm.FORTALEZAS}
                      onChange={(value) => updateForm("FORTALEZAS", value)}
                    />
                  </AnalisisColumna>

                  <AnalisisColumna color={TONE_COLOR.debilidad}>
                    <EditableTextarea
                      label="Debilidades"
                      color={TONE_COLOR.debilidad}
                      crece
                      value={editForm.DEBILIDADES}
                      onChange={(value) => updateForm("DEBILIDADES", value)}
                    />
                  </AnalisisColumna>

                  {/* La tercera junta las dos que describen al jugador: se leen
                      del tirón y por separado dejaban la fila coja. */}

                  <AnalisisColumna color={ORO}>
                    <EditableTextarea
                      label="Características"
                      color={ORO}
                      crece
                      rows={3}
                      value={editForm.CARACTERÍSTICAS}
                      onChange={(value) =>
                        updateForm("CARACTERÍSTICAS", value)
                      }
                    />

                    <EditableTextarea
                      label="Observaciones"
                      color={ORO}
                      crece
                      rows={3}
                      value={editForm.OBSERVACIONES}
                      onChange={(value) => updateForm("OBSERVACIONES", value)}
                    />
                  </AnalisisColumna>
                </div>

                {/*
                  Los cortes del coding de este jugador.

                  Salen de codificar un vídeo del rival en /coding: se marcan
                  allí y aparecen aquí solos, en la ficha desde la que se
                  prepara el análisis individual. El vídeo unificado se monta
                  con esta misma portada delante.

                  Va con `data-export-hide`: es cromo de trabajo y no tiene que
                  salir en el PNG ni en el PDF de la ficha.
                */}
                {!isCreating && editForm.ID_JUGADOR && (
                  <div
                    data-export-hide
                    /* Sin cortes, el bloque entero se esconde (guion, 21/10):
                       la lista deja una marca y el `has-` la ve. */
                    className="mt-4 rounded-2xl border border-white/10 bg-white/[0.02] p-4 has-[[data-sin-cortes]]:hidden"
                  >
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="text-sm font-semibold text-white/85">
                          Cortes del coding
                        </h4>

                        <p className="text-[12px] text-white/35">
                          Lo marcado en los vídeos de este rival
                        </p>
                      </div>

                      <Link
                        href={`/coding?ambito=rival&equipo=${encodeURIComponent(
                          textoUtil(editForm.NOMBRE_EQUIPO),
                        )}`}
                        className="rounded-xl border border-white/12 px-3 py-1.5 text-xs text-white/70 transition hover:border-white/25 hover:text-white"
                      >
                        Abrir el coding
                      </Link>
                    </div>

                    {/* El `key` limpia la ficha al pasar a otro jugador: ver
                        el mismo sitio en /individual. */}
                    <ClipsDelJugador
                      key={textoUtil(editForm.ID_JUGADOR)}
                      jugadorId={textoUtil(editForm.ID_JUGADOR)}
                      ambito="rival"
                      vacio={<span data-sin-cortes hidden />}
                      caratula={
                        datosPortada ?? {
                          equipo: textoUtil(editForm.NOMBRE_EQUIPO),
                          temporada: "",
                          nombre: textoUtil(editForm["NOMBRE DEPORTIVO"]),
                          posicion: textoUtil(editForm["POSICIÓN"]),
                          dorsal: textoUtil(editForm.DORSAL),
                        }
                      }
                    />
                  </div>
                )}
              </div>
            </div>

            {/* FOOTER MODAL */}

            <div
              data-export-hide
              className="flex items-center justify-between gap-3 border-t border-white/10 p-3 sm:p-4 md:p-6"
            >
              {/* «Eliminar» sólo con «Editar datos» abierto: al lado de «Hecho»
                  invitaba a tocar lo que no tiene vuelta atrás (marketing, 21/10). */}
              {!isCreating && editandoDatos ? (
                <button
                  onClick={deletePlayer}
                  disabled={saving}
                  className="flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300 transition hover:bg-red-500/20 disabled:opacity-50"
                >
                  <Trash2 size={16} />
                  Eliminar
                </button>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-3">
                {/* Dar de alta sigue siendo un botón: hasta pulsarlo, el
                    jugador nuevo no existe en ningún sitio. Editar uno que ya
                    existe, en cambio, se guarda solo. */}
                {isCreating ? (
                  <>
                    <button
                      onClick={() => closePlayer()}
                      className="rounded-xl border border-white/10 px-4 py-3 text-sm text-white/60 transition hover:border-white/30 hover:text-white"
                    >
                      Cancelar
                    </button>

                    <button
                      onClick={savePlayer}
                      disabled={saving}
                      className="flex items-center gap-2 rounded-xl bg-[#C8A96B] px-5 py-3 text-sm font-semibold text-black transition hover:bg-[#d8ba7c] disabled:opacity-50"
                    >
                      <Save size={16} />
                      {saving ? "Añadiendo..." : "Añadir jugador"}
                    </button>
                  </>
                ) : (
                  <>
                    <AutoSaveStatus
                      estado={autoFicha.status}
                      guardadoEn={autoFicha.lastSavedAt}
                      onReintentar={() => void autoFicha.flush()}
                      className="sm:hidden"
                    />

                    <button
                      onClick={() => closePlayer()}
                      className="flex items-center gap-2 rounded-xl bg-[#C8A96B] px-5 py-3 text-sm font-semibold text-black transition hover:bg-[#d8ba7c]"
                    >
                      <Check size={16} />
                      Hecho
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ETIQUETAS SIN FICHA — se abre desde la lista y desde el campograma */}

      {etiquetasForm && (
        <EtiquetasDialog
          player={etiquetasForm}
          estado={autoEtiquetas.status}
          guardadoEn={autoEtiquetas.lastSavedAt}
          onReintentar={() => void autoEtiquetas.flush()}
          onToggle={cambiaEtiquetas}
          onCerrar={() => void cerrarEtiquetas()}
        />
      )}

      {avisoGuardado}
    </main>
  );
}

/*
|--------------------------------------------------------------------------
| ETIQUETAS DE UN JUGADOR, SIN ABRIR SU FICHA
|--------------------------------------------------------------------------
|
| El catálogo de su puesto encima de la lista. Es la misma mecánica que el
| `TagPicker` de la ficha —las mismas chapas, el mismo campo IMPACTO— pero sin
| el modo «Editar» de por medio: aquí se ha entrado a etiquetar, así que el
| catálogo está abierto desde el primer momento.
|
| Lo elegido va arriba y se quita pulsándolo, que es lo que se espera de una
| chapa marcada. Debajo, el catálogo entero por bloques.
*/
function EtiquetasDialog({
  player,
  estado,
  guardadoEn,
  onReintentar,
  onToggle,
  onCerrar,
}: {
  player: RivalPlayer;
  estado: AutoSaveStatusValue;
  guardadoEn: Date | null;
  onReintentar: () => void;
  onToggle: (tag: PlayerTag) => void;
  onCerrar: () => void;
}) {
  const parsed = useMemo(() => parseTags(player.IMPACTO), [player.IMPACTO]);

  const activas = useMemo(
    () => new Set(parsed.tags.map((tag) => tag.key)),
    [parsed.tags],
  );

  const linea = getLine(player["POSICIÓN"])?.key ?? null;

  const catalogo = useMemo(() => gruposDelPuesto(linea), [linea]);

  const slotEntry = getSlot(player["POSICIÓN"]);

  const nombre = conTildes(player["NOMBRE DEPORTIVO"] || player.JUGADOR || "Sin nombre");

  /* Las debilidades primero, como en el campograma: es lo que se busca antes
     de un partido. El color de la chapa ya dice de cuál se trata. */
  const enFila = [
    ...parsed.tags.filter((tag) => tag.tone === "debilidad"),
    ...parsed.tags.filter((tag) => tag.tone === "fortaleza"),
  ];

  return (
    <div
      className="modal-veil fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto p-3 backdrop-blur-sm sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Etiquetas de ${nombre}`}
      onClick={onCerrar}
    >
      <div
        className="relative flex max-h-[92vh] w-full min-w-0 max-w-[720px] flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#11161D] shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        {/* CABECERA */}

        <div className="flex min-w-0 items-center gap-3 border-b border-white/10 p-4">
          <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full border border-white/10 bg-[#0B0F14]">
            {player.FOTO ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={String(player.FOTO)}
                alt={nombre}
                className="h-full w-full object-cover"
              />
            ) : (
              <UserRound
                size={22}
                className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-white/25"
              />
            )}
          </span>

          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{nombre}</p>

            <p className="truncate text-[12px] text-white/40">
              {player.DORSAL ? `${player.DORSAL} · ` : ""}
              {slotEntry?.slot.label || player["POSICIÓN"] || ""}
            </p>
          </div>

          {/* En caja propia: ver el mismo aviso en la cabecera de la ficha. */}
          <span className="hidden shrink-0 sm:inline-flex">
            <AutoSaveStatus
              estado={estado}
              guardadoEn={guardadoEn}
              onReintentar={onReintentar}
            />
          </span>

          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar"
            className="shrink-0 rounded-full p-2 text-white/50 transition hover:bg-white/10 hover:text-white"
          >
            <X size={20} />
          </button>
        </div>

        {/* LO ELEGIDO */}

        <div className="min-w-0 overflow-y-auto p-4">
          <span className="mb-2 block text-[12px] uppercase tracking-[0.2em] text-white/25">
            Puestas
          </span>

          {enFila.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {enFila.map((tag) => (
                <TagChip
                  key={tag.key}
                  tag={tag}
                  active
                  onClick={() => onToggle(tag)}
                />
              ))}
            </div>
          ) : (
            <p className="text-[12px] text-white/30">
              Ninguna todavía. Elígelas del catálogo de abajo.
            </p>
          )}

          {parsed.extra.length > 0 && (
            <p className="mt-2 text-[12px] text-white/40">
              Texto libre conservado:{" "}
              <span className="text-white/60">{parsed.extra.join(", ")}</span>
            </p>
          )}

          {/* EL CATÁLOGO DE SU PUESTO */}

          <div className="mt-4 space-y-3 border-t border-white/10 pt-4">
            {catalogo.map((group) => (
              <div key={group.key}>
                <span className="mb-1.5 block text-[12px] uppercase tracking-[0.2em] text-white/25">
                  {group.label}
                </span>

                <div className="flex flex-wrap gap-2">
                  {group.tags.map((tag) => (
                    <TagChip
                      key={tag.key}
                      tag={tag}
                      active={activas.has(tag.key)}
                      onClick={() => onToggle(tag)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* PIE */}

        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-white/10 p-4">
          <AutoSaveStatus
            estado={estado}
            guardadoEn={guardadoEn}
            onReintentar={onReintentar}
            className="sm:hidden"
          />

          <span className="hidden text-[12px] text-white/30 sm:inline">
            Se guarda solo.
          </span>

          <button
            type="button"
            onClick={onCerrar}
            className="flex items-center gap-2 rounded-xl bg-[#C8A96B] px-5 py-2.5 text-sm font-semibold text-black transition hover:bg-[#d8ba7c]"
          >
            <Check size={16} />
            Hecho
          </button>
        </div>
      </div>
    </div>
  );
}

/*
|--------------------------------------------------------------------------
| COMPONENTES AUXILIARES
|--------------------------------------------------------------------------
*/

function SearchInput({
  value,
  onChange,
  placeholder,
  titulo,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  /** La pista entera, al pasar el ratón: el texto de dentro, corto para que quepa en el móvil (30/11/2026). */
  titulo?: string;
}) {
  return (
    <div className="relative min-w-0">
      <Search
        size={18}
        className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40"
      />

      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        title={titulo}
        aria-label={titulo ?? placeholder}
        className="w-full min-w-0 rounded-xl border border-white/10 bg-[#11161D] py-3 pl-11 pr-11 outline-none transition focus:border-[#C8A96B]"
      />

      {value && (
        <button
          onClick={() => onChange("")}
          aria-label="Limpiar búsqueda"
          className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-white/40 transition hover:bg-white/10 hover:text-white"
        >
          <X size={16} />
        </button>
      )}
    </div>
  );
}

/*
| La cara de un jugador, con respaldo (21/10/2026).
|
| BeSoccer retira fotos de vez en cuando y la hoja sigue apuntando a ellas:
| el navegador pintaba el texto alternativo cortado encima del círculo
| («SERGI» sobre la ficha de Sergio García). Si la foto no carga, el mismo
| muñeco que lleva quien no tiene foto.
*/
/* «Javi Mier» → «JM»; «Flakus» → «FL». Para la ficha sin foto (17/11/2026, marketing). */
function inicialesDe(nombre: string) {
  const partes = conTildes(String(nombre || "")).trim().split(/\s+/).filter((p) => /\p{L}/u.test(p));

  if (partes.length === 0) return "";
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();

  return `${partes[0].charAt(0)}${partes[partes.length - 1].charAt(0)}`.toUpperCase();
}

function CaraJugador({
  foto: fotoHoja,
  alt,
  icono,
  className = "",
  iniciales = "",
}: {
  foto: string | undefined;
  alt: string;
  icono: number;
  className?: string;
  /** Sin foto, las iniciales (o el dorsal) en vez de un círculo vacío. */
  iniciales?: string;
}) {
  /* Se guarda QUÉ foto falló: si cambia la URL, se vuelve a intentar. */
  const [rota, setRota] = useState("");

  /* La silueta genérica de BeSoccer es una foto blanca: se trata como «sin foto». */
  const foto = fotoHoja && !/nofoto|no_foto|no-foto|default\.(png|jpe?g|webp)|placeholder/i.test(fotoHoja) ? fotoHoja : undefined;

  if ((!foto || rota === foto) && iniciales) {
    return (
      <span
        aria-hidden
        className="absolute inset-0 flex items-center justify-center font-bold tracking-wide"
        style={{
          fontSize: Math.max(9, Math.round(icono * 0.75)),
          color: "var(--rmcf-gold-ink, #C8A96B)",
          background: "rgb(var(--rmcf-ink-rgb, 255 255 255) / .08)",
        }}
      >
        {iniciales}
      </span>
    );
  }

  if (!foto || rota === foto) {
    return (
      <UserRound
        size={icono}
        aria-hidden
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-white/30"
      />
    );
  }

  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      src={foto}
      alt={alt}
      loading="lazy"
      draggable={false}
      onError={() => setRota(foto)}
      className={`h-full w-full object-cover ${className}`}
    />
  );
}

/*
| El nombre que cabe bajo la ficha del campograma (21/10/2026).
|
| El hueco lo fija el motor (el paso entre fichas) y no se toca. Lo que sí se
| elige es QUÉ se escribe: «DIEGO IGL…» no dice quién es y «D. IGLESIAS» sí.
| Se prueba el nombre entero, luego la inicial con los apellidos, luego la
| inicial con el último, y si nada cabe, el apellido (que la caja corta).
| La medida es una estimación de la letra en negrita: si se queda corta, la
| caja sigue cortando con «…» como antes.
*/
/* Ancho medio de una letra en mayúscula y negrita, en cuerpos. Con 0,62 el
   cálculo se quedaba corto y «JOE JAMES» se daba por bueno y salía «JOE JAM…». */
const ANCHO_LETRA = 0.7;

function nombreQueCabe(nombre: string, ancho: number, cuerpo: number, relleno: number) {
  const limpio = nombre.trim().replace(/\s+/g, " ");
  const cabe = (texto: string) => texto.length * cuerpo * ANCHO_LETRA + relleno <= ancho;

  if (!limpio || cabe(limpio)) return limpio;

  const partes = limpio.split(" ");

  if (partes.length < 2) return limpio;

  const inicial = partes[0].charAt(0);
  const conApellidos = `${inicial}. ${partes.slice(1).join(" ")}`;

  if (cabe(conApellidos)) return conApellidos;

  const ultimo = partes[partes.length - 1];
  const conUltimo = `${inicial}. ${ultimo}`;

  /* Y si ni así, el apellido solo: «GARRIDO» dice más que «D. GARRID…». */
  return cabe(conUltimo) ? conUltimo : ultimo;
}

/* El cuerpo de letra con el que el nombre elegido entra entero. Un apellido
   largo («PARADOWSKI») no cabe ni solo: antes se cortaba en «PARADO…», que
   en la charla no se lee; ahora baja la letra lo justo, hasta un mínimo que
   todavía se lee en el proyector. */
function cuerpoQueCabe(texto: string, ancho: number, cuerpo: number, relleno: number) {
  const necesario = texto.length * cuerpo * ANCHO_LETRA + relleno;
  if (!texto || necesario <= ancho) return cuerpo;
  return Math.max(7, Math.floor(((ancho - relleno) / (texto.length * ANCHO_LETRA)) * 10) / 10);
}

/** Sobre cuántos partidos se lee una etiqueta: «8 PJ», o «tendencia · 2 PJ» con menos de 3 (17/11/2026). */
function baseDeEtiquetas(temporada: RivalSeasonStats | null | undefined) {
  const partidos = temporada?.partidos ?? 0;

  if (partidos <= 0) return "";

  return partidos < 3 ? `tendencia · ${partidos} PJ` : `${partidos} PJ`;
}

function PlayerRow({
  player,
  showTeam,
  onceEstado = null,
  ausencia = null,
  onCiclarOnce,
  onEtiquetas,
  temporada = null,
  onClick,
  conDorsal = false,
}: {
  /** Lesionado, sancionado o baja (02/01/2027): se ve en la lista aunque no salga en el campo. */
  ausencia?: Ausencia | null;
  player: RivalPlayer;
  showTeam: boolean;
  /** 07/12/2026 (jueces, «Ya no están»): «dorsal 19» escrito junto al nombre, no sólo el número en la foto. */
  conDorsal?: boolean;
  /** Marca en el once probable, si el equipo tiene once montado. */
  onceEstado?: OnceEstado;
  onCiclarOnce?: () => void;
  /** Abre el pop-up de etiquetas. Sin fila en la hoja no hay dónde escribir. */
  onEtiquetas?: () => void;
  /** Su temporada en curso en BeSoccer: quién juega se ve sin abrir la ficha. */
  temporada?: RivalSeasonStats | null;
  onClick: () => void;
}) {
  const { tags } = parseTags(player.IMPACTO);
  const slotEntry = getSlot(player["POSICIÓN"]);

  /* La 2ª posición sólo aporta si es distinta de la principal. */
  const second = getSlot(player["2º POSICIÓN"]);
  const secondSlot = second?.slot.key === slotEntry?.slot.key ? null : second;

  const motivo = !onceEstado && ausencia ? AUSENCIAS.find((a) => a.valor === ausencia) ?? null : null;
  const onceColor = onceEstado ? ONCE_COLOR[onceEstado] : motivo?.color ?? null;

  /* La base de sus etiquetas: «8 PJ»; con menos de 3 partidos, tendencia. */
  const baseEtiquetas = baseDeEtiquetas(temporada);

  return (
    /* `div` y no `button`: dentro va el botón del once, y un botón dentro de
       otro no es HTML válido —el navegador lo desanida y se pierde el clic. */
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(event) => {
        /* Sólo la propia fila: el Enter de sus botones (once, etiquetas) subía hasta aquí y abría la ficha (19/10/2026). */
        if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
          event.preventDefault();
          onClick();
        }
      }}
      className="group flex min-w-0 cursor-pointer items-center gap-2.5 bg-[#11161D] px-3 py-2 text-left transition hover:bg-white/[0.07]"
    >
      {/* FOTO, con el dorsal en la esquina como en el campograma.

          El dorsal iba en una columna propia y, con el listado a 236 px,
          se comía el sitio del nombre: «IVAN M…», «PARIS A…» (21/10/2026).
          Pegado a la cara se lee igual y el nombre sale entero. */}

      <div className="relative h-10 w-10 shrink-0">
        <div
          className="relative h-full w-full overflow-hidden rounded-full border bg-[#0B0F14]"
          style={{
            borderColor: onceColor ?? "rgb(var(--rmcf-ink-rgb) / .1)",
            borderWidth: onceEstado ? 2 : 1,
            /* La duda va en línea discontinua: sin mirar el color ya se
               distingue del titular confirmado. */
            borderStyle: onceEstado === "duda" ? "dashed" : "solid",
          }}
        >
          <CaraJugador
            foto={player.FOTO}
            alt={player["NOMBRE DEPORTIVO"] || player.JUGADOR}
            icono={20}
            className="transition group-hover:scale-110"
            iniciales={inicialesDe(player["NOMBRE DEPORTIVO"] || player.JUGADOR) || String(player.DORSAL ?? "")}
          />
        </div>

        {player.DORSAL !== "" && player.DORSAL !== undefined && (
          <span
            aria-label={`Dorsal ${player.DORSAL}`}
            className="absolute -bottom-1 -right-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#C8A96B] px-1 text-[11px] font-bold tabular-nums text-black shadow"
          >
            {player.DORSAL}
          </span>
        )}
      </div>

      {/* NOMBRE Y POSICIÓN */}

      <div className="min-w-0 flex-1">
        {/* 15/12/2026 (jueces): a 390 px, el nombre entero, partido en dos líneas si hace falta (sin el «…» del line-clamp). */}
        <p
          className="break-words text-[13px] font-semibold leading-tight [overflow-wrap:anywhere]"
          title={conTildes(player["NOMBRE DEPORTIVO"] || player.JUGADOR)}
        >
          {conTildes(player["NOMBRE DEPORTIVO"] || player.JUGADOR)}
          {conDorsal && player.DORSAL !== "" && player.DORSAL !== undefined && (
            <span className="ml-1.5 text-[12px] font-normal tabular-nums text-white/55">dorsal {player.DORSAL}</span>
          )}
        </p>

        {/*
          FILA COMPACTA (30/10/2026, análisis): puesto y minutos en una sola
          línea, y la de etiquetas sólo si las hay. Las filas sin etiquetas
          dejaban un renglón con un «+» medio apagado y la lista pasaba de
          1.700 px. El «+» de quien no tiene etiquetas va al final de la línea
          del puesto.
        */}
        <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
          {slotEntry ? (
            <span
              className="shrink-0 rounded-md px-1.5 py-0.5 text-[12px] font-bold tracking-wider"
              style={{
                background: `${slotEntry.line.color}26`,
                color: chipInk(slotEntry.line.color),
              }}
            >
              {slotEntry.slot.code}
            </span>
          ) : (
            player["POSICIÓN"] && (
              <span className="min-w-0 shrink truncate text-[12px] text-white/45">
                {player["POSICIÓN"]}
              </span>
            )
          )}

          {secondSlot && (
            <span
              title={player["2º POSICIÓN"]}
              className="shrink-0 rounded-md border border-white/10 px-1 py-0.5 text-[12px] text-white/50"
            >
              2ª {secondSlot.slot.code}
            </span>
          )}

          {/* CUÁNTO JUEGA — los minutos de esta temporada (21/10/2026): lo
              primero que se busca es quién juega de verdad. Sin minutos no se
              pinta «0′». */}
          {temporada && temporada.minutos > 0 && (
            <span
              /* Dos líneas antes que «810′ · titular…» cortado (07/11/2026, jueces). */
              className="min-w-0 break-words text-[12px] tabular-nums text-white/55"
              title={`${temporada.temporada}:${temporada.partidos} partidos, titular en ${temporada.titular}, ${temporada.minutos} minutos (BeSoccer)`}
            >
              <span className="font-semibold text-white/75">{temporada.minutos.toLocaleString("es-ES")}′</span>
              {temporada.partidos > 0 &&
                (temporada.titular > 0
                  ? ` · titular en ${temporada.titular} de ${temporada.partidos}`
                  : ` · ${temporada.partidos} ${temporada.partidos === 1 ? "partido" : "partidos"}, suplente`)}
            </span>
          )}

          {onEtiquetas && tags.length === 0 && (
            <button
              type="button"
              data-export-hide
              onClick={(event) => {
                event.stopPropagation();
                onEtiquetas();
              }}
              title="Poner etiquetas a este jugador"
              aria-label="Poner etiquetas a este jugador"
              className="ml-auto flex shrink-0 items-center rounded-full border border-dashed border-white/15 px-1.5 py-0.5 text-[12px] text-white/35 opacity-40 transition hover:border-[#C8A96B] hover:text-[#C8A96B] focus-visible:opacity-100 group-hover:opacity-100"
            >
              <Plus size={9} className="shrink-0" />
            </button>
          )}
        </div>

        {showTeam && (
          <p className="mt-0.5 min-w-0 truncate text-[12px] text-white/30">
            {player.NOMBRE_EQUIPO}
          </p>
        )}

        {/* ETIQUETAS — se tocan aquí mismo, sin abrir la ficha */}

        {/*
          17/11/2026 (jueces): UNA sola línea —a 390 px tres etiquetas apiladas
          hacían la fila el doble de alta que la foto—, con las dos primeras a la
          vista y «+N» para el resto, y la BASE de la etiqueta: sobre cuántos
          partidos suyos de esta temporada se ha puesto (BeSoccer); con menos de
          3, «tendencia».
        */}
        {tags.length > 0 && (
          <div className="mt-1 flex min-w-0 flex-nowrap items-center gap-1 overflow-hidden">
            {tags.slice(0, 2).map((tag) => {
              const Icon = tag.icon;

              return (
                <span
                  key={tag.key}
                  title={`${tag.label}${baseEtiquetas ? ` · ${baseEtiquetas}` : ""}`}
                  className="flex min-w-0 max-w-[50%] shrink items-center gap-1 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[12px] font-medium"
                  style={{
                    background: `${tag.color}1F`,
                    color: chipInk(tag.color),
                  }}
                >
                  <Icon size={9} className="shrink-0" />
                  <span className="truncate">{tag.short}</span>
                </span>
              );
            })}

            {tags.length > 2 && (
              <span
                title={tags.slice(2).map((tag) => tag.label).join(" · ")}
                className="shrink-0 rounded-full border border-white/15 px-1.5 py-0.5 text-[12px] font-semibold text-white/60"
              >
                +{tags.length - 2}
              </span>
            )}

            {baseEtiquetas && (
              <span
                title="Sobre cuántos partidos suyos de esta temporada se han puesto las etiquetas (BeSoccer)"
                className="shrink-0 whitespace-nowrap text-[12px] text-white/45"
              >
                {baseEtiquetas}
              </span>
            )}

            {onEtiquetas && (
              <button
                type="button"
                data-export-hide
                onClick={(event) => {
                  /* El clic es del botón, no de la fila: si sube, abre la
                     ficha entera, que es justo lo que se quiere evitar. */
                  event.stopPropagation();
                  onEtiquetas();
                }}
                title="Añadir o quitar etiquetas"
                aria-label="Añadir o quitar etiquetas"
                className="flex items-center gap-1 rounded-full border border-dashed border-white/15 px-1.5 py-0.5 text-[12px] text-white/35 transition hover:border-[#C8A96B] hover:text-[#C8A96B]"
              >
                <Plus size={9} className="shrink-0" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* ROL — la columna estrecha ya no le deja sitio; vuelve en pantallas anchas */}

      {player.ROL && (
        <div className="hidden min-w-0 shrink-0 text-right 2xl:block">
          <p className="text-[12px] uppercase tracking-wider text-white/30">
            Rol
          </p>

          <p className="mt-0.5 max-w-[80px] truncate text-xs text-[#C8A96B]">
            {player.ROL}
          </p>
        </div>
      )}

      {/* ONCE PROBABLE — un clic recorre titular → duda → fuera */}

      {onCiclarOnce && (
        <button
          type="button"
          data-export-hide
          onClick={(event) => {
            /* El clic es del botón, no de la fila: si sube, abre la ficha. */
            event.stopPropagation();
            onCiclarOnce();
          }}
          title={
            onceEstado
              ? `${ONCE_ETIQUETA[onceEstado]} · pulsa para cambiar`
              : motivo
                ? `${motivo.label}: no sale en el campograma · pulsa para ponerlo de titular`
                : "Marcar en el once probable"
          }
          aria-label={`Once probable de ${
            player["NOMBRE DEPORTIVO"] || player.JUGADOR
          }: ${onceEstado ? ONCE_ETIQUETA[onceEstado] : motivo ? motivo.label : "sin marcar"}`}
          className={`flex h-7 shrink-0 items-center justify-center rounded-full border text-[12px] font-bold transition ${onceEstado === "titular" || onceEstado === "duda" || motivo ? "px-2" : "w-7"}`}
          style={
            onceColor
              ? {
                  borderColor: `${onceColor}80`,
                  background: `${onceColor}26`,
                  color: chipInk(onceColor),
                  borderStyle: onceEstado === "duda" ? "dashed" : "solid",
                }
              : undefined
          }
        >
          {/* Con palabras: «11» y «?» no se entendían sin leyenda (29/10/2026). */}
          {onceEstado === "titular" ? (
            "Titular"
          ) : onceEstado === "duda" ? (
            "Duda"
          ) : motivo ? (
            motivo.label
          ) : (
            <Shirt size={13} className="text-white/20" />
          )}
        </button>
      )}
    </div>
  );
}

function EditableField({
  label,
  value,
  onChange,
  inputMode,
  placeholder,
}: {
  label: string;
  value: unknown;
  onChange: (value: string) => void;
  inputMode?: "numeric" | "text";
  placeholder?: string;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-2 block text-xs uppercase tracking-wider text-white/40">
        {label}
      </span>

      <input
        value={String(value ?? "")}
        inputMode={inputMode}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="w-full min-w-0 rounded-xl border border-white/10 bg-[#0B0F14] px-4 py-3 text-sm outline-none transition focus:border-[#C8A96B]"
      />
    </label>
  );
}

/*
| Un texto de análisis.
|
| `color` es el tono del bloque —verde lo que hace bien, rojo por dónde se le
| gana— y tiñe el rótulo, el punto que lo precede y el filo del recuadro. Va en
| `style` y no en clases de Tailwind porque son colores de dato: los mismos que
| llevan las etiquetas y el PDF del once.
|
| Con `crece` la caja se estira hasta llenar su columna. Es lo que mantiene a la
| misma altura las tres columnas del análisis aunque una lleve un párrafo y otra
| dos líneas.
*/
function EditableTextarea({
  label,
  value,
  onChange,
  color,
  crece = false,
  rows = 4,
}: {
  label: string;
  value: unknown;
  onChange: (value: string) => void;
  color?: string;
  crece?: boolean;
  rows?: number;
}) {
  return (
    <label className={`flex min-w-0 flex-col ${crece ? "flex-1" : ""}`}>
      <span
        className="mb-2 flex items-center gap-1.5 text-xs uppercase tracking-wider text-white/40"
        style={color ? { color: chipInk(color) } : undefined}
      >
        {color && (
          <span
            aria-hidden
            className="h-1.5 w-1.5 shrink-0 rounded-full"
            style={{ background: color }}
          />
        )}

        {label}
      </span>

      <textarea
        value={String(value ?? "")}
        onChange={(event) => onChange(event.target.value)}
        rows={rows}
        className={`w-full min-w-0 resize-y rounded-xl border border-white/10 bg-[#0B0F14] px-4 py-3 text-sm outline-none transition focus:border-[#C8A96B] ${
          crece ? "min-h-[110px] flex-1" : ""
        }`}
        style={color ? { borderColor: `${color}3D` } : undefined}
      />
    </label>
  );
}

/*
| Una de las tres columnas del análisis. El panel tintado es lo que las hace
| distinguibles de un vistazo —y lo que ata la ficha de pantalla con la del PDF,
| que las pinta igual—. Todas ocupan el mismo ancho y la rejilla las estira al
| mismo alto.
*/
function AnalisisColumna({
  color,
  children,
}: {
  color: string;
  children: ReactNode;
}) {
  return (
    <div
      className="flex min-w-0 flex-col gap-4 rounded-2xl border p-3 sm:p-4"
      style={{ borderColor: `${color}2E`, background: `${color}0F` }}
    >
      {children}
    </div>
  );
}

function formatDateForInput(value: unknown) {
  if (!value) return "";

  const raw = String(value).trim();

  /* "DD/MM/YYYY" no lo interpreta bien `new Date()`: lo convertimos a mano. */
  const slash = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);

  if (slash) {
    const [, day, month, year] = slash;
    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }

  /* Ya viene como la quiere el <input type="date">: tal cual. Un instante
     con zona («…T22:00:00.000Z») no: va por la hora local de abajo. */
  const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);

  if (iso && !/T\d{2}:\d{2}.*(Z|[+-]\d{2}:?\d{2})$/.test(raw)) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  const date = new Date(raw);

  if (isNaN(date.getTime())) return "";

  /* Con el día de aquí, no el de UTC: una fecha de la hoja a medianoche de
     Madrid salía con `toISOString()` el día anterior (19/10/2026). */
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function EditableDateField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: unknown;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block min-w-0">
      <span className="mb-2 block text-xs uppercase tracking-wider text-white/40">
        {label}
      </span>

      <input
        type="date"
        value={formatDateForInput(value)}
        onChange={(event) => onChange(event.target.value)}
        className="w-full min-w-0 rounded-xl border border-white/10 bg-[#0B0F14] px-4 py-3 text-sm text-white outline-none transition focus:border-[#C8A96B]"
      />
    </label>
  );
}

/*
| 27/12/2026 (los tres jueces): en escritorio, en frío, la Ficha se quedaba en
| tarjetas blancas sin texto. Ahora dice qué está llegando y de quién (el
| próximo rival del calendario de BeSoccer, que no espera a la hoja); a los 8 s
| sale además el aviso con «Reintentar» (AvisoLento, arriba).
*/
function RivalsSkeleton({ rival = "", escudo }: { rival?: string; escudo?: string }) {
  return (
    <>
    <div role="status" aria-live="polite" className="mt-6 flex min-w-0 items-center gap-2 text-sm text-white/70">
      {rival && <EscudoEquipo nombre={rival} escudo={escudo} lado={22} segunModo />}
      <span className="min-w-0">{rival ? `Cargando la plantilla de ${rival}…` : "Cargando las plantillas rivales…"}</span>
    </div>
    <div className="mt-3 grid min-w-0 gap-5 lg:grid-cols-[minmax(230px,1fr)_minmax(0,3fr)]">
      <div className="space-y-5">
        {Array.from({ length: 3 }).map((_, index) => (
          <div
            key={index}
            className="h-56 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]"
          />
        ))}
      </div>

      <div className="h-[700px] animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]" />
    </div>
    </>
  );
}

/*
|--------------------------------------------------------------------------
| ETIQUETAS DE JUGADOR
|--------------------------------------------------------------------------
| Viven en el campo IMPACTO de la hoja, separadas por ";" (o ","), guardadas
| con su etiqueta legible para que la hoja siga siendo entendible a simple
| vista. Al leer aceptamos también la clave y varios alias, así que da igual
| si alguien escribe "cerebro", "El cerebro" u "organizador".
*/

/**
 * De qué habla la etiqueta: de lo que hace bien o de por dónde se le gana.
 *
 * No es sólo cosmética. Una ficha de rival se lee buscando dos cosas
 * distintas —a quién hay que frenar y por dónde se le puede hacer daño—, así
 * que el catálogo se presenta separado en los dos bloques y las debilidades
 * mandan en el campograma, donde sólo caben unas pocas píldoras.
 */
type TagTone = "fortaleza" | "debilidad";

/*
| El color sale del tono, no de la etiqueta.
|
| Antes cada una traía el suyo y una chapa morada no decía nada por sí sola:
| había que leerla para saber si era buena o mala noticia. Con verde y rojo la
| ficha se lee de un vistazo —lo verde es lo que hay que frenar, lo rojo por
| dónde se le gana— y quien distingue una etiqueta de otra es el icono.
*/
/* El dorado de la casa. La tercera columna del análisis —la que describe al
   jugador— no es ni fortaleza ni debilidad, así que lleva éste. */
const ORO = "#C8A96B";

const TONE_COLOR: Record<TagTone, string> = {
  fortaleza: "#34D399",
  debilidad: "#F87171",
};

type PlayerTag = {
  key: string;
  label: string;
  /* Texto corto que se pinta en fichas y tooltips del campograma. */
  short: string;
  icon: LucideIcon;
  color: string;
  aliases: string[];
  tone: TagTone;
  /**
   * En qué bloques de posición se ofrece. Sin esto, en todos.
   *
   * Sirve para las dos cosas a la vez: sacar del catálogo de un portero lo que
   * no significa nada en su puesto —«el regateador», «lento», «no repliega»— y
   * ofrecerle a cada bloque lo suyo, que es lo que de verdad describe a un
   * lateral o a un delantero y no cabía en una lista común a los cuatro.
   *
   * **Sólo decide qué se ofrece, nunca qué se lee.** Una etiqueta ya escrita
   * en IMPACTO se sigue reconociendo y pintando aunque el jugador haya
   * cambiado de puesto desde entonces: el catálogo filtra el mostrador, no la
   * hoja.
   */
  lineas?: LineKey[];
};

/* Todo el que no es portero. Es el filtro más repetido: casi ninguna etiqueta
   de campo —regate, velocidad, duelos, repliegue— dice nada bajo palos. */
const CAMPO: LineKey[] = ["defensa", "medio", "ataque"];

/* Cómo se nombra el bloque en el titulillo del catálogo: "Fortalezas de
   portero", "…de centrocampista". El title de la línea va en plural y es de
   otra pantalla. */
const PUESTO_EN_SINGULAR: Record<LineKey, string> = {
  portero: "portero",
  defensa: "defensa",
  medio: "centrocampista",
  ataque: "atacante",
};

/* El tono —y con él el color— lo pone el bloque, no cada entrada. */
type TagDef = Omit<PlayerTag, "tone" | "color">;

const FORTALEZAS: TagDef[] = [
  {
    key: "cerebro",
    label: "El cerebro",
    short: "Cerebro",
    icon: Brain,
    aliases: ["cerebro", "organizador", "director de juego", "faro"],
  },
  {
    key: "crack",
    label: "El crack",
    short: "Crack",
    icon: Star,
    aliases: ["crack", "estrella", "diferencial", "franquicia"],
  },
  {
    key: "desequilibrante",
    label: "El desequilibrante",
    short: "Desequilibra",
    icon: Zap,
    aliases: ["desequilibrante", "desequilibra", "desborde"],
    lineas: CAMPO,
  },
  {
    key: "regateador",
    label: "El regateador",
    short: "Regate",
    icon: Shuffle,
    aliases: ["regateador", "regate", "driblador", "encarador"],
    lineas: CAMPO,
  },
  {
    key: "rapido",
    label: "El rápido",
    short: "Rápido",
    icon: Wind,
    aliases: ["rapido", "veloz", "velocidad", "explosivo"],
    lineas: CAMPO,
  },
  {
    key: "fuerte",
    label: "El fuerte",
    short: "Fuerte",
    icon: Dumbbell,
    aliases: ["fuerte", "potente", "fisico", "poderoso"],
  },
  {
    key: "duro",
    label: "El duro",
    short: "Duro",
    icon: Swords,
    aliases: ["duro", "agresivo", "intenso", "guerrero"],
    lineas: CAMPO,
  },
  {
    key: "alto",
    label: "El alto",
    short: "Alto",
    icon: Ruler,
    aliases: ["alto", "aereo", "juego aereo", "dominante por alto"],
  },
  {
    key: "goleador",
    label: "El goleador",
    short: "Gol",
    icon: Target,
    aliases: ["goleador", "gol", "killer", "definidor"],
    lineas: CAMPO,
  },
  {
    key: "asistente",
    label: "El asistente",
    short: "Asiste",
    icon: Handshake,
    aliases: ["asistente", "asistencias", "ultimo pase", "pasador"],
    lineas: CAMPO,
  },
  {
    key: "tecnico",
    label: "El técnico",
    short: "Técnico",
    icon: Sparkles,
    aliases: ["tecnico", "calidad", "talento", "buen pie"],
  },
  {
    key: "motor",
    label: "El motor",
    short: "Motor",
    icon: BatteryCharging,
    aliases: ["motor", "incansable", "box to box", "recorrido", "pulmon"],
    lineas: CAMPO,
  },
  {
    key: "presionador",
    label: "El presionador",
    short: "Presiona",
    icon: Flame,
    aliases: ["presionador", "presion", "primer presionador", "robador"],
    lineas: CAMPO,
  },
  {
    key: "lider",
    label: "El líder",
    short: "Líder",
    icon: Crown,
    aliases: ["lider", "capitan", "referente"],
  },
  {
    key: "zurdo",
    label: "Zurdo diferencial",
    short: "Zurdo",
    icon: Footprints,
    aliases: ["zurdo diferencial", "zurdo", "pierna izquierda"],
  },
  {
    key: "abp-sacador",
    label: "Sacador de ABP",
    short: "Saca ABP",
    icon: Flag,
    aliases: [
      "sacador de abp",
      "sacador abp",
      "lanzador",
      "lanzador de abp",
      "saca abp",
      "especialista abp",
    ],
    lineas: CAMPO,
  },
  {
    key: "abp-rematador",
    label: "Rematador de ABP",
    short: "Remata ABP",
    icon: ArrowBigUp,
    aliases: [
      "rematador de abp",
      "rematador abp",
      "remata abp",
      "referencia abp",
      "rematador",
    ],
    lineas: CAMPO,
  },
  {
    key: "peligro",
    label: "Peligro",
    short: "Peligro",
    icon: AlertTriangle,
    aliases: ["peligro", "vigilar", "atencion", "ojo"],
  },

  /*
  |------------------------------------------------------------------------
  | LO QUE SÓLO SE DICE DE UN PUESTO
  |------------------------------------------------------------------------
  |
  | Las de arriba valen para cualquiera y por eso son gruesas: «el rápido»,
  | «el técnico». Lo que de verdad decide cómo se le juega a un rival es más
  | fino y no es lo mismo en cada bloque —a un lateral se le mira si sube y
  | si centra, a un pivote si se gira, a un portero si sale a los centros—,
  | y en una lista común a los cuatro puestos eso no cabía: habrían salido
  | cincuenta chapas en la ficha de todo el mundo.
  |
  | Van en el mismo campo IMPACTO y con la misma mecánica; lo único que hace
  | `lineas` es que cada ficha enseñe su mostrador.
  */

  /* -------------------------------------------------------- PORTEROS */
  {
    key: "por-reflejos",
    label: "Reflejos bajo palos",
    short: "Reflejos",
    icon: Radar,
    aliases: ["reflejos bajo palos", "reflejos", "buen reflejo", "para todo"],
    lineas: ["portero"],
  },
  {
    key: "por-juego-pies",
    label: "Juega con los pies",
    short: "Con los pies",
    icon: Waypoints,
    aliases: [
      "juega con los pies",
      "bueno con los pies",
      "portero jugador",
      "inicia el juego",
    ],
    lineas: ["portero"],
  },
  {
    key: "por-salidas",
    label: "Sale bien a los centros",
    short: "Sale a centros",
    icon: ChevronsUp,
    aliases: [
      "sale bien a los centros",
      "sale a los centros",
      "domina el area",
      "buenas salidas",
    ],
    lineas: ["portero"],
  },
  {
    key: "por-mano-a-mano",
    label: "Gana el mano a mano",
    short: "Mano a mano",
    icon: Shield,
    aliases: ["gana el mano a mano", "mano a mano", "bueno en el uno contra uno"],
    lineas: ["portero"],
  },
  {
    key: "por-penaltis",
    label: "Para penaltis",
    short: "Penaltis",
    icon: CircleDot,
    aliases: ["para penaltis", "penaltis", "especialista en penaltis"],
    lineas: ["portero"],
  },

  /* -------------------------------------------------------- DEFENSAS */
  {
    key: "def-anticipa",
    label: "Anticipa",
    short: "Anticipa",
    icon: Eye,
    aliases: ["anticipa", "anticipacion", "roba por delante", "lee el pase"],
    lineas: ["defensa"],
  },
  {
    key: "def-salida-limpia",
    label: "Saca el balón jugado",
    short: "Salida limpia",
    icon: Route,
    aliases: [
      "saca el balon jugado",
      "salida limpia",
      "saca jugado",
      "buena salida de balon",
    ],
    lineas: ["defensa"],
  },
  {
    key: "def-sube-banda",
    label: "Sube la banda",
    short: "Sube",
    icon: TrendingUp,
    aliases: ["sube la banda", "sube mucho", "lateral ofensivo", "se incorpora"],
    lineas: ["defensa"],
  },
  {
    key: "def-centrador",
    label: "Buen centrador",
    short: "Centra",
    icon: CornerDownRight,
    aliases: ["buen centrador", "centra bien", "buen centro", "centrador"],
    lineas: ["defensa"],
  },
  {
    key: "def-corrige",
    label: "Corrige en velocidad",
    short: "Corrige",
    icon: Gauge,
    aliases: ["corrige en velocidad", "corrige", "buena cobertura", "cubre bien"],
    lineas: ["defensa"],
  },

  /* -------------------------------------------------- CENTROCAMPISTAS */
  {
    key: "med-cambio-juego",
    label: "Cambia el juego",
    short: "Cambia juego",
    icon: GitBranch,
    aliases: ["cambia el juego", "cambio de orientacion", "cambia de banda"],
    lineas: ["medio"],
  },
  {
    key: "med-llegada",
    label: "Llega desde atrás",
    short: "Llegada",
    icon: ArrowUpFromLine,
    aliases: [
      "llega desde atras",
      "llegada",
      "llega al area",
      "segunda linea",
    ],
    lineas: ["medio"],
  },
  {
    key: "med-recuperador",
    label: "Recuperador",
    short: "Recupera",
    icon: Magnet,
    aliases: ["recuperador", "recupera", "roba balones", "corta el juego"],
    lineas: ["medio"],
  },
  {
    key: "med-entre-lineas",
    label: "Juega entre líneas",
    short: "Entre líneas",
    icon: Network,
    aliases: ["juega entre lineas", "entre lineas", "se perfila entre lineas"],
    lineas: ["medio"],
  },
  {
    key: "med-tiro-lejano",
    label: "Tira de lejos",
    short: "Tira de lejos",
    icon: Crosshair,
    aliases: ["tira de lejos", "tiro lejano", "disparo lejano", "tira desde fuera"],
    lineas: ["medio"],
  },

  /* ------------------------------------------------------- ATACANTES */
  {
    key: "atq-ruptura",
    label: "Desmarque de ruptura",
    short: "Ruptura",
    icon: Rocket,
    aliases: ["desmarque de ruptura", "ruptura", "ataca el espacio", "va a la espalda"],
    lineas: ["ataque"],
  },
  {
    key: "atq-espaldas",
    label: "Juega de espaldas",
    short: "De espaldas",
    icon: Milestone,
    aliases: ["juega de espaldas", "de espaldas", "pivotea", "aguanta el balon"],
    lineas: ["ataque"],
  },
  {
    key: "atq-cae-banda",
    label: "Cae a banda",
    short: "Cae a banda",
    icon: MoveRight,
    aliases: ["cae a banda", "se abre a banda", "se descuelga", "se va al costado"],
    lineas: ["ataque"],
  },
  {
    key: "atq-primeras",
    label: "Remata de primeras",
    short: "De primeras",
    icon: Bolt,
    aliases: ["remata de primeras", "de primeras", "remate rapido", "a la primera"],
    lineas: ["ataque"],
  },
];

/*
 * Por dónde se le gana. Se escriben en el mismo campo IMPACTO y con la misma
 * mecánica que las fortalezas: lo único que cambia es el bloque en el que se
 * presentan y que pesan más al recortar píldoras.
 */
const DEBILIDADES: TagDef[] = [
  {
    key: "perdedor-duelos",
    label: "Perdedor de duelos",
    short: "Pierde duelos",
    icon: ThumbsDown,
    aliases: [
      "perdedor de duelo",
      "perdedor de duelos",
      "pierde duelos",
      "pierde los duelos",
      "flojo en el duelo",
      "debil en el duelo",
    ],
    lineas: CAMPO,
  },
  {
    key: "lento",
    label: "Lento",
    short: "Lento",
    icon: Snail,
    aliases: [
      "lento",
      "lentitud",
      "poca velocidad",
      "falta de ritmo",
      "le ganan la espalda",
    ],
    lineas: CAMPO,
  },
  {
    key: "errores",
    label: "Comete errores no forzados",
    short: "Errores",
    icon: CircleAlert,
    aliases: [
      "comete errores no forzados",
      "errores no forzados",
      "errores",
      "impreciso",
      "regala balones",
      "perdidas",
    ],
  },
  {
    key: "lesionado",
    label: "Lesionado",
    short: "Lesionado",
    icon: Bandage,
    aliases: ["lesionado", "lesion", "baja", "de baja", "no disponible"],
  },
  {
    key: "tocado",
    label: "Tocado",
    short: "Tocado",
    icon: HeartPulse,
    aliases: [
      "tocado",
      "con molestias",
      "molestias",
      "entre algodones",
      "duda fisica",
    ],
  },
  {
    key: "tarjeteable",
    label: "Tarjeteable",
    short: "Tarjeta",
    icon: RectangleHorizontal,
    aliases: [
      "tarjeteable",
      "apercibido",
      "amonestado",
      "tarjetas",
      "ve muchas tarjetas",
    ],
  },
  {
    key: "flojo-alto",
    label: "Flojo por alto",
    short: "Flojo alto",
    icon: MoveDown,
    aliases: [
      "flojo por alto",
      "flojo de cabeza",
      "no gana por alto",
      "debil en el juego aereo",
      "bajo",
    ],
  },
  {
    key: "perfil-unico",
    label: "Sólo una pierna",
    short: "Perfil único",
    icon: Ban,
    aliases: [
      "solo una pierna",
      "solo un perfil",
      "perfil unico",
      "no usa la otra pierna",
      "monopierna",
    ],
  },
  {
    key: "presionable",
    label: "Sufre la presión",
    short: "Presionable",
    icon: ShieldOff,
    aliases: [
      "sufre la presion",
      "presionable",
      "se le presiona bien",
      "no sale bajo presion",
      "se atasca con presion",
    ],
  },
  {
    key: "no-repliega",
    label: "No repliega",
    short: "No repliega",
    icon: Ghost,
    aliases: [
      "no repliega",
      "no vuelve",
      "no defiende",
      "deja la espalda",
      "poco trabajo defensivo",
    ],
    lineas: CAMPO,
  },
  {
    key: "se-cae",
    label: "Se cae físicamente",
    short: "Se cae",
    icon: BatteryLow,
    aliases: [
      "se cae fisicamente",
      "se cae",
      "baja el ritmo",
      "le falta fondo",
      "poco fondo",
    ],
    lineas: CAMPO,
  },
  {
    key: "descentrado",
    label: "Se descentra",
    short: "Descentra",
    icon: Frown,
    aliases: [
      "se descentra",
      "nervioso",
      "se calienta",
      "pierde la cabeza",
      "reactivo",
    ],
  },

  /* Por dónde se le gana **a ese puesto**: el mismo criterio que arriba. */

  /* -------------------------------------------------------- PORTEROS */
  {
    key: "por-inseguro-pies",
    label: "Inseguro con los pies",
    short: "Inseguro con pies",
    icon: CircleSlash,
    aliases: [
      "inseguro con los pies",
      "malo con los pies",
      "no sale jugando",
      "se le presiona la salida",
    ],
    lineas: ["portero"],
  },
  {
    key: "por-no-sale",
    label: "No sale de la línea",
    short: "No sale",
    icon: Anchor,
    aliases: [
      "no sale de la linea",
      "no sale a los centros",
      "se queda en la linea",
      "no domina el area",
    ],
    lineas: ["portero"],
  },
  {
    key: "por-su-palo",
    label: "Se le cuela a su palo",
    short: "Su palo",
    icon: Goal,
    aliases: ["se le cuela a su palo", "flojo a su palo", "su palo", "primer palo"],
    lineas: ["portero"],
  },
  {
    key: "por-rechaces",
    label: "Suelta rechaces",
    short: "Rechaces",
    icon: Repeat,
    aliases: ["suelta rechaces", "rechaces", "no bloca", "escupe balones"],
    lineas: ["portero"],
  },

  /* -------------------------------------------------------- DEFENSAS */
  {
    key: "def-deja-centrar",
    label: "Deja centrar",
    short: "Deja centrar",
    icon: DoorOpen,
    aliases: ["deja centrar", "no tapa el centro", "le centran facil"],
    lineas: ["defensa"],
  },
  {
    key: "def-va-al-suelo",
    label: "Se tira al suelo",
    short: "Va al suelo",
    icon: Scissors,
    aliases: ["se tira al suelo", "va al suelo", "entra a destiempo", "se precipita"],
    lineas: ["defensa"],
  },
  {
    key: "def-fuera-de-juego",
    label: "Descoordina el fuera de juego",
    short: "Descoordina",
    icon: Split,
    aliases: [
      "descoordina el fuera de juego",
      "mal el fuera de juego",
      "rompe la linea",
      "no sube la linea",
    ],
    lineas: ["defensa"],
  },
  {
    key: "def-no-salta",
    label: "No salta al hombre",
    short: "No salta",
    icon: BrickWall,
    aliases: ["no salta al hombre", "no salta", "espera atras", "no aprieta"],
    lineas: ["defensa"],
  },

  /* -------------------------------------------------- CENTROCAMPISTAS */
  {
    key: "med-tarda",
    label: "Tarda en soltarla",
    short: "Tarda",
    icon: Hourglass,
    aliases: ["tarda en soltarla", "tarda", "se duerme", "juega lento"],
    lineas: ["medio"],
  },
  {
    key: "med-no-se-gira",
    label: "No se gira con el balón",
    short: "No se gira",
    icon: Rewind,
    aliases: ["no se gira con el balon", "no se gira", "siempre juega hacia atras"],
    lineas: ["medio"],
  },
  {
    key: "med-no-ayuda",
    label: "No ayuda al pivote",
    short: "No ayuda",
    icon: EyeOff,
    aliases: ["no ayuda al pivote", "no ayuda", "deja solo al pivote"],
    lineas: ["medio"],
  },
  {
    key: "med-no-cierra",
    label: "No cierra el pasillo interior",
    short: "No cierra",
    icon: Fence,
    aliases: [
      "no cierra el pasillo interior",
      "no cierra por dentro",
      "deja el pasillo",
    ],
    lineas: ["medio"],
  },

  /* ------------------------------------------------------- ATACANTES */
  {
    key: "atq-fuera-de-juego",
    label: "Cae en fuera de juego",
    short: "Fuera de juego",
    icon: Slice,
    aliases: ["cae en fuera de juego", "se pasa de largo", "muchos fueras de juego"],
    lineas: ["ataque"],
  },
  {
    key: "atq-no-participa",
    label: "No participa en el juego",
    short: "No participa",
    icon: Feather,
    aliases: ["no participa en el juego", "no participa", "desaparece", "se pierde"],
    lineas: ["ataque"],
  },
  {
    key: "atq-falla",
    label: "Falla ocasiones claras",
    short: "Falla",
    icon: CircleX,
    aliases: ["falla ocasiones claras", "falla mucho", "poco acierto", "mal definidor"],
    lineas: ["ataque"],
  },
  {
    key: "atq-no-ataca-area",
    label: "No ataca el área",
    short: "No ataca área",
    icon: Compass,
    aliases: ["no ataca el area", "no pisa area", "se queda fuera del area"],
    lineas: ["ataque"],
  },
];

function withTone(tags: TagDef[], tone: TagTone): PlayerTag[] {
  return tags.map((tag) => ({ ...tag, tone, color: TONE_COLOR[tone] }));
}

const TAG_GROUPS: { tone: TagTone; label: string; tags: PlayerTag[] }[] = [
  {
    tone: "fortaleza",
    label: "Fortalezas",
    tags: withTone(FORTALEZAS, "fortaleza"),
  },
  {
    tone: "debilidad",
    label: "Por dónde se le gana",
    tags: withTone(DEBILIDADES, "debilidad"),
  },
];

const PLAYER_TAGS: PlayerTag[] = TAG_GROUPS.flatMap((group) => group.tags);

/** Una etiqueta que sólo existe para un bloque: portero, defensa, medio… */
function esDePuesto(tag: PlayerTag) {
  return tag.lineas?.length === 1;
}

/**
 * Si a un jugador de esa línea se le puede poner esa etiqueta.
 *
 * De quien la hoja no dice dónde juega se ofrece todo lo que no es de un
 * bloque concreto: no se sabe si es portero, pero tampoco que no lo sea, y
 * quitarle «lento» o «el rápido» a una ficha a medio rellenar sería castigar
 * al que todavía no ha escrito la posición.
 */
function valeParaLinea(tag: PlayerTag, linea: LineKey | null) {
  if (!tag.lineas) return true;

  if (linea === null) return !esDePuesto(tag);

  return tag.lineas.includes(linea);
}

/**
 * El catálogo tal y como se le ofrece a un jugador de ese bloque.
 *
 * Salen cuatro bloques en vez de dos: primero lo que se dice **de ese
 * puesto** —lo que de verdad describe a un portero o a un lateral— y detrás
 * lo que vale para cualquiera. Al portero no se le ofrece nada de campo: una
 * lista con «el regateador» y «no repliega» hace perder el tiempo a quien la
 * lee y acaba en etiquetas puestas por descarte.
 *
 * Sin posición reconocible en la hoja quedan las generales y ya está: no hay
 * bloque del que sacar las suyas.
 */
function gruposDelPuesto(linea: LineKey | null) {
  const grupos: { key: string; label: string; tags: PlayerTag[] }[] = [];

  const puesto = linea ? PUESTO_EN_SINGULAR[linea] : "";

  for (const grupo of TAG_GROUPS) {
    const suyas = grupo.tags.filter(
      (tag) => valeParaLinea(tag, linea) && esDePuesto(tag),
    );

    const generales = grupo.tags.filter(
      (tag) => valeParaLinea(tag, linea) && !esDePuesto(tag),
    );

    if (suyas.length > 0) {
      grupos.push({
        key: grupo.tone + "-puesto",
        label:
          grupo.tone === "fortaleza"
            ? "Fortalezas de " + puesto
            : "Por dónde se le gana a un " + puesto,
        tags: suyas,
      });
    }

    if (generales.length > 0) {
      grupos.push({ key: grupo.tone, label: grupo.label, tags: generales });
    }
  }

  return grupos;
}

/* En el campograma sólo caben unas pocas: que una lesión no se quede fuera. */
function tagsByPriority(tags: PlayerTag[]) {
  return [
    ...tags.filter((tag) => tag.tone === "debilidad"),
    ...tags.filter((tag) => tag.tone === "fortaleza"),
  ];
}

const TAG_BY_TOKEN = new Map<string, PlayerTag>();

PLAYER_TAGS.forEach((tag) => {
  TAG_BY_TOKEN.set(tag.key, tag);
  TAG_BY_TOKEN.set(normalize(tag.label), tag);

  tag.aliases.forEach((alias) => TAG_BY_TOKEN.set(normalize(alias), tag));
});

/* Etiquetas del catálogo + cualquier texto suelto que ya hubiera escrito. */
type ParsedTags = { tags: PlayerTag[]; extra: string[] };

const NO_TAGS: ParsedTags = { tags: [], extra: [] };

function parseTags(value: unknown): ParsedTags {
  const raw = String(value ?? "").trim();

  if (!raw) return NO_TAGS;

  const tags: PlayerTag[] = [];
  const extra: string[] = [];
  const seen = new Set<string>();

  raw
    .split(/[;,|/\n]+/)
    .map((token) => token.trim())
    .filter(Boolean)
    .forEach((token) => {
      const tag = TAG_BY_TOKEN.get(normalize(token));

      if (!tag) {
        extra.push(token);
        return;
      }

      if (seen.has(tag.key)) return;

      seen.add(tag.key);
      tags.push(tag);
    });

  return { tags, extra };
}

function serializeTags({ tags, extra }: ParsedTags) {
  return [...tags.map((tag) => tag.label), ...extra].join("; ");
}

function toggleTagValue(value: unknown, tag: PlayerTag) {
  const parsed = parseTags(value);

  const exists = parsed.tags.some((item) => item.key === tag.key);

  const tags = exists
    ? parsed.tags.filter((item) => item.key !== tag.key)
    : [...parsed.tags, tag];

  return serializeTags({ tags, extra: parsed.extra });
}

/*
|--------------------------------------------------------------------------
| COMPONENTES DE ETIQUETA
|--------------------------------------------------------------------------
*/

function TagChip({
  tag,
  active = true,
  size = "md",
  count,
  onClick,
  hideOnExport = false,
}: {
  tag: PlayerTag;
  active?: boolean;
  size?: "sm" | "md";
  count?: number;
  onClick?: () => void;
  /** No sale en el PNG / PDF: es una opción del catálogo, no un dato. */
  hideOnExport?: boolean;
}) {
  const Icon = tag.icon;

  const className = `flex shrink-0 items-center gap-1.5 rounded-full border transition ${
    size === "sm" ? "px-1.5 py-0.5 text-[12px]" : "px-2.5 py-1 text-[12px]"
  } ${
    active
      ? ""
      : "border-white/10 bg-white/[0.03] text-white/40 hover:border-white/25 hover:text-white/70"
  }`;

  const style = active
    ? {
        borderColor: `${tag.color}59`,
        background: `${tag.color}1F`,
        color: chipInk(tag.color),
      }
    : undefined;

  const content = (
    <>
      <Icon size={size === "sm" ? 9 : 12} className="shrink-0" />

      <span className="truncate">{size === "sm" ? tag.short : tag.label}</span>

      {count !== undefined && (
        <span className={active ? "opacity-60" : "text-white/25"}>{count}</span>
      )}
    </>
  );

  const exportAttr = hideOnExport ? { "data-export-hide": "" } : {};

  if (!onClick) {
    return (
      <span
        {...exportAttr}
        className={className}
        style={style}
        title={tag.label}
      >
        {content}
      </span>
    );
  }

  return (
    <button
      {...exportAttr}
      type="button"
      onClick={onClick}
      className={className}
      style={style}
    >
      {content}
    </button>
  );
}

/*
| Selector de etiquetas del modal: escribe sobre el campo IMPACTO.
|
| De entrada sólo se ven **las elegidas**. El catálogo son treinta píldoras y
| en una ficha que se consulta más de lo que se edita eran treinta veces más
| ruido que dato: había que buscar las cuatro encendidas entre las apagadas.
| El catálogo entero vive detrás de «Editar», y ahí sí se despliega completo,
| agrupado y con su campo de texto libre.
*/
/*
| Las etiquetas de IMPACTO.
|
| `compacto` es la forma que tiene en la ficha del jugador: una franja fina a
| todo lo ancho, con el rótulo y las chapas en la misma línea. La forma alta
| —cada grupo con su titulillo y sus chapas debajo— sigue estando para donde el
| selector es el contenido y no un resumen.
|
| El catálogo completo, se elija la forma que se elija, sólo aparece al pulsar
| «Editar» y nunca sale en el PNG ni en el PDF.
*/
function TagPicker({
  value,
  onChange,
  linea = null,
  compacto = false,
}: {
  value: unknown;
  onChange: (value: string) => void;
  /**
   * En qué bloque juega, para ofrecerle lo suyo. Sólo cambia el catálogo que
   * se abre al pulsar «Editar»: lo que ya estuviera escrito se sigue viendo y
   * se puede quitar aunque hoy no le corresponda por puesto.
   */
  linea?: LineKey | null;
  compacto?: boolean;
}) {
  const [editando, setEditando] = useState(false);

  const catalogo = useMemo(() => gruposDelPuesto(linea), [linea]);

  const parsed = useMemo(() => parseTags(value), [value]);

  const activeKeys = useMemo(
    () => new Set(parsed.tags.map((tag) => tag.key)),
    [parsed.tags],
  );

  /* Agrupadas por tono para que las debilidades no se mezclen con las
     fortalezas ni siquiera en la vista corta. */
  const elegidasPorGrupo = TAG_GROUPS.map((group) => ({
    ...group,
    chosen: group.tags.filter((tag) => activeKeys.has(tag.key)),
  })).filter((group) => group.chosen.length > 0);

  /*
  | En la franja fina las chapas van seguidas, sin partir en dos bloques: las
  | debilidades primero, que es lo que se busca antes de un partido, y detrás
  | las fortalezas. El color de cada chapa ya dice de cuál se trata, así que el
  | titulillo del grupo sólo hace falta en la forma alta.
  */
  const enFila = [
    ...parsed.tags.filter((tag) => tag.tone === "debilidad"),
    ...parsed.tags.filter((tag) => tag.tone === "fortaleza"),
  ];

  if (compacto) {
    return (
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-white/10 bg-[#0B0F14] px-3 py-2">
        <span className="flex shrink-0 items-center gap-2 text-[12px] uppercase tracking-wider text-white/40">
          <Tags size={13} className="text-[#C8A96B]" />
          Etiquetas
        </span>

        {enFila.length > 0 ? (
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {enFila.map((tag) => (
              <TagChip
                key={tag.key}
                tag={tag}
                active
                onClick={
                  editando ? undefined : () => onChange(toggleTagValue(value, tag))
                }
              />
            ))}
          </span>
        ) : (
          <span className="flex-1 text-[12px] text-white/30">
            Sin etiquetas.
          </span>
        )}

        <button
          type="button"
          data-export-hide
          onClick={() => setEditando((abierto) => !abierto)}
          className={`flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] transition ${
            editando
              ? "border-[#C8A96B] bg-[#C8A96B]/15 text-[#C8A96B]"
              : "border-white/15 text-white/55 hover:border-[#C8A96B] hover:text-white"
          }`}
        >
          {editando ? <X size={11} /> : <SquarePen size={11} />}
          {editando ? "Cerrar" : "Editar"}
        </button>

        {/* CATÁLOGO COMPLETO — sólo al editar, y nunca en el PNG / PDF */}

        {editando && (
          <div
            data-export-hide
            className="w-full space-y-3 border-t border-white/10 pt-3"
          >
            {catalogo.map((group) => (
              <div key={group.key}>
                <span className="mb-1.5 block text-[12px] uppercase tracking-[0.2em] text-white/25">
                  {group.label}
                </span>

                <div className="flex flex-wrap gap-2">
                  {group.tags.map((tag) => (
                    <TagChip
                      key={tag.key}
                      tag={tag}
                      active={activeKeys.has(tag.key)}
                      onClick={() => onChange(toggleTagValue(value, tag))}
                    />
                  ))}
                </div>
              </div>
            ))}

            <label className="block pt-1">
              <span className="mb-2 block text-[12px] uppercase tracking-wider text-white/30">
                Texto que se guarda
              </span>

              <input
                value={String(value ?? "")}
                onChange={(event) => onChange(event.target.value)}
                placeholder="El cerebro; Sacador de ABP"
                className="w-full min-w-0 rounded-xl border border-white/10 bg-[#11161D] px-4 py-2.5 text-xs outline-none transition focus:border-[#C8A96B]"
              />
            </label>
          </div>
        )}

        {parsed.extra.length > 0 && (
          <p className="w-full text-[12px] text-white/40">
            Texto libre conservado:{" "}
            <span className="text-white/60">{parsed.extra.join(", ")}</span>
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="min-w-0 rounded-2xl border border-white/10 bg-[#0B0F14] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-xs uppercase tracking-wider text-white/40">
          <Tags size={14} className="text-[#C8A96B]" />
          Etiquetas

          {parsed.tags.length > 0 && (
            <span className="rounded-full bg-white/[0.06] px-1.5 text-[12px] text-white/40">
              {parsed.tags.length}
            </span>
          )}
        </span>

        <button
          type="button"
          data-export-hide
          onClick={() => setEditando((abierto) => !abierto)}
          className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] transition ${
            editando
              ? "border-[#C8A96B] bg-[#C8A96B]/15 text-[#C8A96B]"
              : "border-white/15 text-white/55 hover:border-[#C8A96B] hover:text-white"
          }`}
        >
          {editando ? <X size={11} /> : <SquarePen size={11} />}
          {editando ? "Cerrar" : "Editar"}
        </button>
      </div>

      {/* LO ELEGIDO — lo único que se ve de entrada y lo único que sale en PDF */}

      {elegidasPorGrupo.length > 0 ? (
        <div className="space-y-2.5">
          {elegidasPorGrupo.map((group) => (
            <div key={group.tone}>
              <span className="mb-1.5 block text-[12px] uppercase tracking-[0.2em] text-white/25">
                {group.label}
              </span>

              <div className="flex flex-wrap gap-2">
                {group.chosen.map((tag) => (
                  <TagChip
                    key={tag.key}
                    tag={tag}
                    active
                    /* En la vista corta la píldora también quita: es el gesto
                       que se espera al ver algo marcado. */
                    onClick={
                      editando
                        ? undefined
                        : () => onChange(toggleTagValue(value, tag))
                    }
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-[12px] text-white/30">
          Sin etiquetas.{" "}
          {!editando && "Pulsa «Editar» para elegirlas del catálogo."}
        </p>
      )}

      {/* CATÁLOGO COMPLETO — sólo al editar, y nunca en el PNG / PDF */}

      {editando && (
        <div
          data-export-hide
          className="mt-4 space-y-3 border-t border-white/10 pt-4"
        >
          {catalogo.map((group) => (
            <div key={group.key}>
              <span className="mb-1.5 block text-[12px] uppercase tracking-[0.2em] text-white/25">
                {group.label}
              </span>

              <div className="flex flex-wrap gap-2">
                {group.tags.map((tag) => (
                  <TagChip
                    key={tag.key}
                    tag={tag}
                    active={activeKeys.has(tag.key)}
                    onClick={() => onChange(toggleTagValue(value, tag))}
                  />
                ))}
              </div>
            </div>
          ))}

          <label className="block pt-1">
            <span className="mb-2 block text-[12px] uppercase tracking-wider text-white/30">
              Texto que se guarda
            </span>

            <input
              value={String(value ?? "")}
              onChange={(event) => onChange(event.target.value)}
              placeholder="El cerebro; Sacador de ABP"
              className="w-full min-w-0 rounded-xl border border-white/10 bg-[#11161D] px-4 py-2.5 text-xs outline-none transition focus:border-[#C8A96B]"
            />
          </label>
        </div>
      )}

      {parsed.extra.length > 0 && (
        <p className="mt-3 text-[12px] text-white/40">
          Texto libre conservado:{" "}
          <span className="text-white/60">{parsed.extra.join(", ")}</span>
        </p>
      )}
    </div>
  );
}

/*
|--------------------------------------------------------------------------
| CAMPOGRAMA · MOTOR DE COLOCACIÓN
|--------------------------------------------------------------------------
| El campograma no reparte a la gente por líneas anchas, sino por POSICIÓN:
| cada slot (POR, LI, DFC, MCD, EI…) tiene su ancla en el campo y todos los
| jugadores de ese slot se pintan juntos, en bloque compacto y bajo una misma
| chapa. Así se ve de un golpe cuántos centrales o extremos hay.
|
| La geometría —bandas, tamaño de ficha, reparto sin solapes— ya no vive aquí:
| está en `lib/rivals/campograma-motor.ts` y la comparte con el `.pptx` de día
| de partido, para que la plantilla salga colocada igual en la pantalla y en el
| documento que se lleva a la reunión. Lo que queda en este fichero es lo que
| sólo sabe la pantalla: quién cae en qué slot, cuánto ocupa una ficha con foto
| redonda y nombre debajo, y las medidas apretadas del móvil.
*/

/* La hoja mezcla IZQUIERDO / IZQ / IZDO / I y DERECHO / DCHO / DER / D. */
const LEFT_PATTERN =
  /(^|[\s\-/(.])(izquierd[oa]|izq(da|do)?|izd[oa]?|zurd[oa]|i)([\s\-/).]|$)/;

const RIGHT_PATTERN =
  /(^|[\s\-/(.])(derech[oa]|dch[oa]|dcha|der|dr|d)([\s\-/).]|$)/;

function detectSide(position: string) {
  if (LEFT_PATTERN.test(position)) return -1;
  if (RIGHT_PATTERN.test(position)) return 1;

  return 0;
}

type PlacedPlayer = {
  player: RivalPlayer;
  x: number;
  y: number;
  color: string;
  /** En qué bloque del dibujo ha caído: hace falta para arrastrarlo a otro. */
  bloque: string;
  /**
   * El bloque reserva fila de chapas. Se pinta aunque este jugador no lleve
   * ninguna: si unas fichas la tienen y otras no, cada una se centra con una
   * altura distinta y las fotos de una misma fila quedan a distinto nivel.
   */
  tagRow: boolean;
};

type PlacedCluster = {
  key: string;
  code: string;
  color: string;
  count: number;
  x: number;
  y: number;
  /**
   * Caja del bloque: el fondo que agrupa bajo una misma chapa a todos los de
   * una posición. Lleva su propia X porque la chapa puede acabar desplazada
   * para no pisar a la vecina, y el fondo tiene que quedarse donde está su
   * gente.
   */
  boxX: number;
  boxTop: number;
  boxWidth: number;
  boxHeight: number;
  /** Todos los del hueco, también los del desplegable «+N». */
  total: number;
  /** Los que no se pintan en un hueco amontonado: van en el «+N». */
  ocultos: RivalPlayer[];
};

type PitchLayout = {
  /**
   * En qué bloque caería cada jugador si nadie lo hubiera puesto a mano.
   *
   * Sirve para deshacer: soltar a alguien justo donde ya iba solo no deja una
   * marca guardada para siempre, la quita. Si no, cambiar de dibujo o traer
   * una jornada nueva no movería nunca a quien alguna vez se arrastró.
   */
  naturales: Map<string, string>;
  placed: PlacedPlayer[];
  clusters: PlacedCluster[];
  avatar: number;
  stepX: number;
};

const EMPTY_LAYOUT: PitchLayout = {
  naturales: new Map(),
  placed: [],
  clusters: [],
  avatar: 0,
  stepX: 0,
};

/*
| Medidas de la ficha para un tamaño de foto dado. Las comparten el motor de
| colocación (para reservar sitio) y el render (para pintar): cuando sólo las
| sabía el render, el motor reservaba menos alto del que ocupaba la ficha y las
| filas se pisaban.
*/
function cardMetrics(avatar: number, compact: boolean) {
  const badge = compact
    ? Math.max(9, Math.min(14, Math.round(avatar * 0.32)))
    : Math.max(11, Math.min(19, Math.round(avatar * 0.32)));

  /* 16/12/2026 (jueces de análisis y marketing): en el escritorio el nombre no baja de 12 px (antes, 9 con fotos pequeñas). */
  const nameFont = compact
    ? Math.max(8, Math.min(11, Math.round(avatar * 0.21)))
    : Math.max(12, Math.min(13, Math.round(avatar * 0.21)));

  return { badge, nameFont };
}

/** Dónde juega alguien: lo de esta temporada y, si no, la hoja (lo que usa el campograma). */
function sitioDelJugador(
  player: RivalPlayer,
  sitios: Map<string, { slot: string; lado: -1 | 0 | 1 }> = new Map(),
): { slot: string; lado: -1 | 0 | 1 } {
  const jugado = sitios.get(playerKey(player));

  if (jugado) return jugado;

  const position = player["POSICIÓN"];
  const entry = getSlot(position);

  const slotKey = entry?.slot.key ?? "otros";
  const anchor = ANCLAS_SLOT[slotKey];

  return {
    slot: slotKey,
    lado: (anchor?.xSide ? detectSide(normalize(position)) : 0) as -1 | 0 | 1,
  };
}

function layoutPitch(
  players: RivalPlayer[],
  width: number,
  height: number,
  compact = false,
  horizontal = false,
  dibujo: BloqueOnce[] = dibujoDeCampo(DIBUJO_POR_DEFECTO),
  /*
  | Dónde juega cada uno de verdad, sacado de sus alineaciones de esta
  | temporada. Manda sobre la columna POSICIÓN de la hoja, que envejece: la
  | hoja dice «MC» de quien lleva ocho jornadas de pivote. Vacío —todavía no
  | hay informe, o es un fichaje que aún no ha jugado— se sigue leyendo la
  | hoja, que es mejor que nada.
  */
  sitios: Map<string, { slot: string; lado: -1 | 0 | 1 }> = new Map(),
  /*
  | Dónde ha dejado a alguien una persona arrastrándolo por el campo: clave del
  | jugador → clave del bloque. Gana a todo lo demás, que para eso lo ha puesto
  | alguien mirando el partido.
  */
  puestos: Record<string, string> = {},
  /*
  | 17/11/2026: el hueco de cada titular del once probable, uno por bloque. Un
  | titular no comparte bloque con otro mientras haya hueco: va a lo suyo y el
  | que sobra, con los suplentes de su puesto. Cuenta como «natural», no a mano.
  */
  asignados: Record<string, string> = {},
  /* 15/12/2026 (analista): las dudas del once probable se ven siempre, como los titulares. */
  dudas: string[] = [],
): PitchLayout {
  if (players.length === 0 || width < 120 || height < 200) return EMPTY_LAYOUT;

  /*
  | 1 · Los once bloques del dibujo elegido.
  |
  | El esqueleto no cambia con cada rival —lo que cambia es cuánta gente cae en
  | cada bloque, y así dos plantillas seguidas se comparan de un vistazo—, pero
  | **cuál es ese esqueleto sí se elige**: un equipo de tres centrales leído
  | sobre un 4-2-3-1 no se parece a lo que se va a ver el domingo. Ver
  | `DIBUJOS` en el motor.
  */

  /* Lo que el motor no necesita saber y el render sí: el código de la chapa y
     el color de la línea. */
  const adornos = new Map<string, { code: string; color: string }>();

  const sitioDe = (player: RivalPlayer) => sitioDelJugador(player, sitios);

  const porBloque = reparteEnOnce(
    players,
    sitioDe,
    dibujo,
    /* El hueco del titular primero: ya respeta lo puesto a mano, sin dos titulares en el mismo bloque. */
    (player) => asignados[playerKey(player)] ?? puestos[playerKey(player)],
  );

  /* El mismo reparto sin lo puesto a mano: es lo que hace falta para saber si
     soltar a alguien en un bloque es fijarlo o devolverlo a su sitio. */
  const naturales = new Map<string, string>();

  reparteEnOnce(players, sitioDe, dibujo, (player) => asignados[playerKey(player)]).forEach((gente, clave) => {
    gente.forEach((player) => naturales.set(playerKey(player), clave));
  });

  const entradas: BloqueEntrada<RivalPlayer>[] = [];

  /*
  | FICHAS AMONTONADAS (18/11/2026, jueces): un hueco con cuatro o más (el
  | extremo izquierdo, el delantero) se leía como un racimo de fotos
  | diminutas. Ahí se pinta al titular del once probable —o a los dos
  | primeros, si el hueco no tiene titular— y el resto va a un desplegable
  | «+N» junto a la chapa. La chapa sigue contando a todos.
  */
  /*
  | 18/11/2026 (ronda 23, móvil): a 390 px un hueco con tres fichas ya era una
  | pila («EI 5 +4» tapaba los nombres). En el móvil se amontona desde tres y
  | se ve sólo una ficha (el titular, o el de dorsal más bajo); el resto, en la
  | lista que se abre al tocar «+N».
  */
  const AMONTONADO_DESDE = compact ? 3 : 4;
  const dudasSet = new Set(dudas);
  const ocultosDe = new Map<string, RivalPlayer[]>();
  const totalDe = new Map<string, number>();

  dibujo.forEach((bloque) => {
    const todos = porBloque.get(bloque.key);

    /* Un bloque vacío no se pinta: sería una chapa flotando en el césped. */
    if (!todos || todos.length === 0) return;

    totalDe.set(bloque.key, todos.length);

    let gente = todos;

    /*
    | 14/12/2026 (3.ª vuelta, fútbol): con el once probable puesto, en un
    | bloque con titular sólo se pinta el titular y los suplentes de ese
    | puesto van al desplegable, también en el escritorio (Djetei y Aznar
    | salían junto a Kembo y Salva Ruiz y la línea de tres no se leía).
    */
    /*
    | 15/12/2026 (analista): «que se vean los titulares y las dudas». Las dudas
    | de ese puesto se pintan junto al titular; al desplegable sólo va el resto.
    */
    const titular = todos.filter((player) => asignados[playerKey(player)] === bloque.key);
    const enDuda = todos.filter((player) => !titular.includes(player) && dudasSet.has(playerKey(player)));
    const marcados = [...titular, ...enDuda];
    if (todos.length > marcados.length && (todos.length >= AMONTONADO_DESDE || titular.length > 0)) {
      const porDorsal = [...todos].sort((a, b) => (Number(a.DORSAL) || 999) - (Number(b.DORSAL) || 999));
      const vistos = marcados.length > 0 ? marcados : porDorsal.slice(0, compact ? 1 : 2);

      gente = vistos;
      ocultosDe.set(
        bloque.key,
        porDorsal.filter((player) => !vistos.includes(player)),
      );
    }

    /*
    | El color de la chapa sale de la línea del PRIMER jugador del bloque y no
    | del bloque: dentro de "MP" puede haber una media punta y un segundo
    | punta, y el color dice de qué línea es la mayoría de ahí.
    */
    adornos.set(bloque.key, {
      code: bloque.code,
      color:
        LINEA_DE_SLOT.get(sitioDe(gente[0]).slot)?.color ??
        getSlot(gente[0]["POSICIÓN"])?.line.color ??
        "#9AA3AD",
    });

    entradas.push({
      key: bloque.key,
      anchorX: bloque.anchorX,
      anchorY: bloque.anchorY,
      banda: bloque.banda,
      etiquetado: false,
      jugadores: gente,
      anchoChapa: 0,
    });
  });

  entradas.forEach((bloque) => {
    /* 15/12/2026: el titular delante y sus dudas detrás; luego, por dorsal. */
    const esTitularAqui = (player: RivalPlayer) => (asignados[playerKey(player)] === bloque.key ? 0 : 1);
    bloque.jugadores.sort(
      (a, b) => esTitularAqui(a) - esTitularAqui(b) || (Number(a.DORSAL) || 999) - (Number(b.DORSAL) || 999),
    );

    bloque.etiquetado = bloque.jugadores.some(
      (player) => parseTags(player.IMPACTO).tags.length > 0,
    );

    /*
    | Ancho de la chapa de posición: px-1.5 y borde a cada lado, el código a
    | 9 px y el contador al lado. Un bloque de una sola columna es más estrecho
    | que su chapa, así que las chapas se deslizan aparte; ensanchar el bloque
    | para que cupiera la chapa le costaba 6 px de foto a toda la plantilla.
    */
    bloque.anchoChapa =
      14 +
      (adornos.get(bloque.key)?.code.length ?? 3) * 5.6 +
      4 +
      String(bloque.jugadores.length).length * 5.4 +
      /* 20/11/2026 (ronda 7): el «+N ▾» va pegado a la chapa; ocupa su sitio. */
      ((ocultosDe.get(bloque.key)?.length ?? 0) > 0 ? 34 : 0);
  });

  /* 2 · Medidas de la ficha de pantalla. */

  /*
  | En móvil el campo mide poco más de 300 px de ancho: con los márgenes y los
  | pasos de escritorio pedía más sitio del que hay, así que ahí van todos
  | apretados. Los valores de PC son los de siempre.
  */
  const padX = compact ? 10 : 26;
  const padY = compact ? 10 : 16;
  const chipHeight = compact ? 13 : 15;
  const rowGap = compact ? 6 : 8;
  const bandGap = compact ? 7 : 10;
  const stepFactor = compact ? 1.18 : 1.45;
  const gapFactor = compact ? 0.46 : 0.62;

  /*
  | Paso entre fichas de un mismo bloque. La foto no mide `avatar` sino
  | `avatar` más 2 px de borde por lado, así que con el factor a secas, en
  | fotos pequeñas, el paso se quedaba corto y los círculos se tocaban. El
  | mínimo garantiza el borde y un poco de aire.
  */
  const stepFor = (size: number) => Math.max(size * stepFactor, size + 6);

  /*
  | Lo que cuelga por debajo de la foto, medido con las mismas fórmulas que
  | pinta el render. Antes era un número fijo (28 en móvil, 34 en PC) que se
  | quedaba corto en cuanto la ficha llevaba fila de chapas, y las filas se
  | pisaban. La fila de chapas sólo se reserva en los bloques que llevan
  | alguna: reservarla para todos encogía la foto en plantillas donde casi
  | nadie va etiquetado.
  */
  const labelFor = (size: number, tagged: boolean) => {
    const { badge, nameFont } = cardMetrics(size, compact);

    /* border-2 (2+2) + mt-1 + alto de línea leading-tight + py-0.5 (2+2). */
    const base = 4 + 4 + Math.round(nameFont * 1.25) + 4;

    return tagged ? base + 4 + badge : base;
  };

  const reparto = reparteCampograma(entradas, {
    ancho: width,
    alto: height,
    horizontal,
    padAncho: padX,
    padAlto: padY,
    chapaAlto: () => chipHeight,
    huecoFila: () => rowGap,
    huecoBanda: () => bandGap,
    /*
    | Hueco entre dos bloques de la misma banda. De pie es aire lateral y se
    | paga a gusto. Tumbado los bloques van uno debajo de otro y ya vienen
    | separados por la chapa de posición del de abajo: cobrarles además medio
    | ancho de foto dejaba la ficha en 19 px en las plantillas con muchos
    | bloques atrás. Los píxeles de más son para que se vea el corte entre un
    | bloque y el siguiente —dos fondos pegados del mismo color se leían como
    | una sola mancha— y salen del alto que gana el campo al ensancharse.
    */
    huecoBloque: (size) => (horizontal ? rowGap + 12 : size * gapFactor),
    paso: stepFor,
    altoFicha: (size, tagged) => size + labelFor(size, tagged),
    /*
    | De pie una banda es una FILA y las bandas se apilan a lo alto, que es lo
    | que escasea: agrupar de más es lo que hace que quepa la plantilla.
    | Tumbado una banda es una COLUMNA y lo que escasea es el alto DENTRO de
    | ella, así que partirla no cuesta nada y reparte a su gente en dos
    | columnas más cortas. Con el margen ancho, tumbado, la media punta caía en
    | la banda de los extremos y el carrilero en la del pivote.
    */
    margenBanda: horizontal ? 0.03 : 0.07,
    busquedaMin: 1,
    busquedaMax: 62,
    /*
    | Suelo del tamaño de foto. Es sólo una red por si la búsqueda devolviera
    | algo absurdo: como ya devuelve la foto más grande que CABE, cualquier
    | mínimo por encima de ella es pedir un solape a cambio de unos píxeles.
    | Con plantillas reales nunca baja de 22 px.
    */
    suelo: 6,
    opcionesColumnas: [3, 2, 1],
    columnasDeBanda,
    columnasDeBloque,
    huecoChapa: 3,
  });

  /* 3 · Del reparto a lo que pinta el JSX. */

  const placed: PlacedPlayer[] = [];

  const clusters: PlacedCluster[] = reparto.bloques.map((bloque) => {
    const adorno = adornos.get(bloque.key);

    const color = adorno?.color ?? "#9AA3AD";

    bloque.fichas.forEach((ficha) => {
      placed.push({
        player: ficha.item,
        color,
        bloque: bloque.key,
        tagRow: ficha.etiquetado,
        x: ficha.x,
        y: ficha.y,
      });
    });

    return {
      key: bloque.key,
      code: adorno?.code ?? "S/P",
      color,
      count: bloque.cuantos,
      x: bloque.chapaX,
      y: bloque.arriba - 3,
      boxX: bloque.cajaX,
      boxTop: bloque.cajaArriba,
      boxWidth: bloque.cajaAncho,
      boxHeight: bloque.cajaAlto,
      total: totalDe.get(bloque.key) ?? bloque.cuantos,
      ocultos: ocultosDe.get(bloque.key) ?? [],
    };
  });

  /*
  | DENTRO DEL CAMPO (20/11/2026, ronda 7, fútbol). En el ordenador la caja del
  | DC (Ortuño/Giménez) salía cortada por el borde derecho. Sólo en pantalla
  | (el .pptx usa el motor tal cual): la caja que se sale se mete entera, con
  | su chapa y sus fichas, a un margen del borde.
  */
  const margenCampo = compact ? 4 : 10;

  clusters.forEach((caja) => {
    const izquierda = caja.boxX - caja.boxWidth / 2;
    const derecha = caja.boxX + caja.boxWidth / 2;
    let dx = 0;
    let dy = 0;

    if (derecha > width - margenCampo) dx = width - margenCampo - derecha;
    if (izquierda + dx < margenCampo) dx = margenCampo - izquierda;
    if (caja.boxTop + caja.boxHeight > height - margenCampo) dy = Math.max(height - margenCampo - caja.boxTop - caja.boxHeight, margenCampo + chipHeight - caja.boxTop);
    if (dy > 0) dy = 0;
    if (!dx && !dy) return;

    caja.boxX += dx;
    caja.x += dx;
    caja.boxTop += dy;
    caja.y += dy;
    placed.forEach((ficha) => {
      if (ficha.bloque !== caja.key) return;
      ficha.x += dx;
      ficha.y += dy;
    });
  });

  return {
    naturales,
    placed,
    clusters,
    avatar: reparto.tamano,
    stepX: reparto.paso,
  };
}

/*
|--------------------------------------------------------------------------
| CAMPOGRAMA · RENDER
|--------------------------------------------------------------------------
*/

/*
| Ancho del detalle que sale al pasar el ratón. Está aquí y no en una clase de
| Tailwind porque hace falta el número para saber cuánto hay que empujarlo
| hacia dentro en las fichas pegadas a una banda.
*/
const TOOLTIP_ANCHO = 192;

/*
| A partir de este ancho de columna el campo se tumba —atacando a la derecha—
| en vez de pintarse de pie. Es la pantalla de un portátil: ahí sobra ancho y
| falta alto, y un campo vertical de 680 px obliga a hacer scroll para ver la
| plantilla entera. El número es el ancho que la columna del campograma alcanza
| en un portátil normal (~1280 px de ventana), no antes: en `lg` justo, con la
| columna en 530 px, tumbarlo dejaría las bandas sin sitio a lo ancho.
*/
const HORIZONTAL_DESDE = 620;

function TacticalPitch({
  players,
  selectedId,
  activeTags,
  onceEstado,
  onCiclarOnce,
  onEtiquetas,
  onPlayerClick,
  dibujo,
  sitios,
  puestos,
  asignados,
  dudas,
  onMover,
  muestraCortaDe,
  nuevoDe,
  sancionDe,
}: {
  /** «5.ª amarilla en el último partido (20/12)» si no está marcado sancionado; vacío si no (02/01/2027). */
  sancionDe?: (player: RivalPlayer) => string;
  /** «Nuevo en su once: …» si debutó o volvió de titular en sus 2 últimos; vacío si no. */
  nuevoDe?: (player: RivalPlayer) => string;
  /** «234′» si sus minutos de Wyscout son muestra corta; vacío si no. */
  muestraCortaDe?: (player: RivalPlayer) => string;
  players: RivalPlayer[];
  selectedId?: string;
  activeTags: string[];
  /** El dibujo con el que se reparte la plantilla ("4-2-3-1", "3-5-2"…). */
  dibujo?: string;
  /** Dónde juega cada uno esta temporada, por clave de jugador. */
  sitios?: Map<string, { slot: string; lado: -1 | 0 | 1 }>;
  /** Sitios puestos a mano: clave del jugador → clave del bloque. */
  puestos?: Record<string, string>;
  /** El hueco de cada titular del once probable, uno por bloque (`asignaTitulares`). */
  asignados?: Record<string, string>;
  /** Claves de las dudas del once probable: se ven en el campo junto al titular (15/12/2026). */
  dudas?: string[];
  /**
   * Se ha soltado a alguien en otro puesto. Sin esto no se puede arrastrar.
   *
   * `null` significa «devuélvelo a donde iba solo»: es lo que pasa al soltarlo
   * en el bloque que le tocaba sin tocar nada.
   */
  onMover?: (player: RivalPlayer, bloque: string | null) => void;
  /** Marca de cada jugador en el once probable. */
  onceEstado?: (player: RivalPlayer) => OnceEstado;
  onCiclarOnce?: (player: RivalPlayer) => (() => void) | undefined;
  /** Abre el pop-up de etiquetas de ese jugador, sin pasar por su ficha. */
  onEtiquetas?: (player: RivalPlayer) => (() => void) | undefined;
  onPlayerClick: (player: RivalPlayer) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);

  const [size, setSize] = useState({ width: 0, height: 0 });

  /*
  | Móvil = por debajo de `md`, que es donde el campograma pasa a ocupar el
  | ancho completo de un teléfono. No vale mirar el ancho del contenedor: en PC
  | la columna del campo también puede ser estrecha y ahí el reparto de
  | escritorio ya está bien.
  */
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(max-width: 767px)");

    const update = () => setCompact(query.matches);

    update();

    query.addEventListener("change", update);

    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const node = containerRef.current;

    if (!node) return;

    const update = () =>
      setSize({ width: node.clientWidth, height: node.clientHeight });

    update();

    const observer = new ResizeObserver(update);

    observer.observe(node);

    return () => observer.disconnect();
  }, []);

  /*
  | En cuanto la columna es claramente apaisada el campo se tumba: es lo que
  | pide un portátil, y es como se pinta ya el campograma de la plantilla
  | propia (`components/ratings/SquadPitch.tsx`). En el móvil manda `compact` y
  | el campo se queda de pie, que es lo que cabe en una pantalla estrecha.
  */
  const horizontal = !compact && size.width >= HORIZONTAL_DESDE;

  const bloques = useMemo(() => dibujoDeCampo(dibujo), [dibujo]);

  const { naturales, placed, clusters, avatar, stepX } = useMemo(
    () =>
      layoutPitch(
        players,
        size.width,
        size.height,
        compact,
        horizontal,
        bloques,
        sitios,
        puestos,
        asignados,
        dudas,
      ),
    [
      players,
      size.width,
      size.height,
      compact,
      horizontal,
      bloques,
      sitios,
      puestos,
      asignados,
      dudas,
    ],
  );

  /* Las mismas medidas con las que el motor ha reservado el sitio. */
  const { badge: badgeSize, nameFont } = cardMetrics(avatar, compact);

  /*
  | El nombre nunca puede ser más ancho que el paso entre fichas: si lo es, las
  | etiquetas de dos vecinos se solapan aunque las fotos no lo hagan. En móvil
  | por eso ya no lleva suelo: el de 26 px en móvil y el de 46 en PC se comían
  | el paso en cuanto la foto era pequeña, que es cuando la plantilla aprieta.
  */
  const nameWidth = stepX - 4;

  const maxBadges = avatar < 34 ? 2 : avatar < 48 ? 3 : 4;
  /*
  | FICHAS COMPACTAS POR DEBAJO DE 480 PX (27/11/2026, ronda 11, fútbol): a 390
  | la fila de chapas («+2») de un carrilero se salía por la derecha y las del
  | medio se pisaban. Ahí la ficha es foto, dorsal y apellido; las etiquetas, en
  | su ficha y en la lista. El hueco de la fila se queda (el motor lo cuenta).
  */
  const estrecho = compact && size.width > 0 && size.width < 480;

  /*
  |--------------------------------------------------------------------------
  | ARRASTRAR A OTRO PUESTO
  |--------------------------------------------------------------------------
  |
  | La colocación automática acierta casi siempre, pero no lo sabe todo: la
  | hoja envejece, en septiembre hay dos alineaciones de las que tirar y hay
  | gente que juega de dos cosas. Discutirlo era abrir la hoja y cambiar la
  | columna POSICIÓN —que además se usa en otros sitios—; ahora se coge al
  | jugador y se suelta en el puesto donde va a jugar el domingo.
  |
  | Se suelta sobre un BLOQUE, no en un punto cualquiera del césped: el
  | campograma no es un dibujo libre, es un reparto por puestos que luego el
  | motor coloca para que quepan todos. Soltar en «MC» lo mete con los medios y
  | el motor recoloca esa columna sola.
  |
  | Con el ratón basta con arrastrar. Con el dedo hay que mantener pulsado un
  | instante antes: la ficha no se puede coger de refilón mientras se recorre
  | la plantilla con el dedo.
  |
  | La ficha lleva `touch-action: none` **siempre**, no sólo mientras se
  | arrastra. Ponérselo al empezar no sirve: el navegador decide al posar el
  | dedo si el gesto es suyo —desplazar la página— y ya no cambia de idea, así
  | que en tablet el arrastre se cancelaba nada más mover. Es lo mismo que hace
  | la rejilla del microciclo con sus bloques. Se pierde poder desplazar la
  | página empezando justo encima de una cara; el césped de alrededor, la barra
  | y el listado siguen desplazando.
  */
  const ARRANQUE_PX = 6;
  const ESPERA_DEDO_MS = 180;

  /* El desplegable «+N» abierto (clave del hueco). */
  const [masAbierto, setMasAbierto] = useState<string | null>(null);

  const [arrastre, setArrastre] = useState<{
    id: string;
    /** Dónde está el dedo o el ratón, en píxeles del campo. */
    x: number;
    y: number;
    /** Dónde se posó, para saber si se ha movido de verdad. */
    x0: number;
    y0: number;
    /** Distancia entre el punto agarrado y el centro de la ficha. */
    dx: number;
    dy: number;
    /** Bloque de partida y bloque sobre el que se está soltando. */
    desde: string;
    sobre: string | null;
    /** Ya se mueve de verdad: con el dedo, sólo después de la espera. */
    activo: boolean;
  } | null>(null);

  /* Para que soltar no cuente además como un clic en la ficha. */
  const seMovio = useRef(false);

  const esperaDedo = useRef<number | null>(null);

  const cancelaEspera = () => {
    if (esperaDedo.current !== null) {
      window.clearTimeout(esperaDedo.current);

      esperaDedo.current = null;
    }
  };

  /* Sobre qué bloque está el puntero: el que lo contiene y, si no, el más
     cercano. Así no hace falta afinar el sitio donde se suelta. */
  const bloqueBajo = (
    x: number,
    y: number,
    donde: PlacedCluster[] = clusters,
  ) => {
    let cerca: { key: string; distancia: number } | null = null;

    for (const cluster of donde) {
      const dentroX = x >= cluster.boxX && x <= cluster.boxX + cluster.boxWidth;
      const dentroY =
        y >= cluster.boxTop && y <= cluster.boxTop + cluster.boxHeight;

      if (dentroX && dentroY) return cluster.key;

      const cx = cluster.boxX + cluster.boxWidth / 2;
      const cy = cluster.boxTop + cluster.boxHeight / 2;

      const distancia = Math.hypot(x - cx, y - cy);

      if (!cerca || distancia < cerca.distancia) cerca = { key: cluster.key, distancia };
    }

    /* Sin radio máximo a propósito: soltar en un hueco entre dos bloques
       —o en una esquina vacía del césped— colocaba al jugador en ninguna parte
       y el arrastre se deshacía sin decir por qué. El bloque más cercano es
       siempre lo que se está señalando. */
    return cerca ? cerca.key : null;
  };

  const puntoEnElCampo = (clientX: number, clientY: number) => {
    const caja = containerRef.current?.getBoundingClientRect();

    return {
      x: clientX - (caja?.left ?? 0),
      y: clientY - (caja?.top ?? 0),
    };
  };

  const empiezaArrastre = (
    evento: React.PointerEvent,
    ficha: PlacedPlayer,
  ) => {
    if (!onMover) return;

    /* Sólo el botón principal: el derecho abre el menú del navegador. */
    if (evento.button !== 0) return;

    const punto = puntoEnElCampo(evento.clientX, evento.clientY);

    seMovio.current = false;

    /*
    | Capturar el puntero es sólo una ayuda: si falla —y con algunos punteros
    | sintéticos falla— el arrastre tiene que seguir funcionando, que para eso
    | se escucha además en la ventana.
    */
    try {
      evento.currentTarget.setPointerCapture?.(evento.pointerId);
    } catch {
      /* da igual */
    }

    const dedo = evento.pointerType === "touch";

    setArrastre({
      id: idDeJugador(ficha.player),
      x: punto.x,
      y: punto.y,
      x0: punto.x,
      y0: punto.y,
      dx: punto.x - ficha.x,
      dy: punto.y - ficha.y,
      desde: ficha.bloque,
      sobre: null,
      activo: !dedo,
    });

    if (dedo) {
      cancelaEspera();

      esperaDedo.current = window.setTimeout(() => {
        esperaDedo.current = null;

        setArrastre((actual) => (actual ? { ...actual, activo: true } : actual));
      }, ESPERA_DEDO_MS);
    }
  };

  /*
  | Mover y soltar se escuchan en la VENTANA, no en la ficha.
  |
  | Colgarlo de la ficha obliga a que el navegador capture el puntero, y eso
  | no siempre sale: cuando la captura falla —o cuando se suelta el ratón
  | fuera del campo, sobre el listado o sobre el menú— la ficha se quedaba
  | pegada al cursor y el movimiento no se guardaba nunca. Desde la ventana se
  | sigue el puntero vaya donde vaya y siempre llega el «suelta».
  |
  | Lo que necesitan los oyentes vive en un guardado que se pone al día en cada
  | pintado: si fueran dependencias del efecto, habría que volver a suscribirse
  | en cada píxel de movimiento.
  */
  const vivo = useRef({ arrastre, clusters, placed, naturales, onMover });

  useEffect(() => {
    vivo.current = { arrastre, clusters, placed, naturales, onMover };
  });

  const hayArrastre = arrastre !== null;

  useEffect(() => {
    if (!hayArrastre) return;

    const mueve = (evento: PointerEvent) => {
      const { arrastre: actual, clusters: bloques } = vivo.current;

      if (!actual) return;

      const punto = puntoEnElCampo(evento.clientX, evento.clientY);

      const lejos =
        Math.hypot(punto.x - actual.x0, punto.y - actual.y0) > ARRANQUE_PX;

      /* Con el dedo, moverse antes de tiempo es desplazar la página: se
         suelta el agarre y que haga su gesto. */
      if (!actual.activo) {
        if (lejos) {
          cancelaEspera();

          setArrastre(null);
        }

        return;
      }

      if (lejos) seMovio.current = true;

      setArrastre({
        ...actual,
        x: punto.x,
        y: punto.y,
        sobre: seMovio.current ? bloqueBajo(punto.x, punto.y, bloques) : null,
      });
    };

    const suelta = () => {
      cancelaEspera();

      const {
        arrastre: actual,
        placed: fichas,
        naturales: suyos,
        onMover: avisa,
      } = vivo.current;

      if (actual?.activo && seMovio.current && actual.sobre) {
        const ficha = fichas.find((uno) => idDeJugador(uno.player) === actual.id);

        if (ficha && actual.sobre !== actual.desde) {
          const suyo = suyos.get(playerKey(ficha.player));

          avisa?.(ficha.player, actual.sobre === suyo ? null : actual.sobre);
        }
      }

      setArrastre(null);
    };

    const cancela = () => {
      cancelaEspera();

      setArrastre(null);
    };

    window.addEventListener("pointermove", mueve);
    window.addEventListener("pointerup", suelta);
    window.addEventListener("pointercancel", cancela);

    return () => {
      window.removeEventListener("pointermove", mueve);
      window.removeEventListener("pointerup", suelta);
      window.removeEventListener("pointercancel", cancela);
    };
    /* eslint-disable-next-line react-hooks/exhaustive-deps -- lo demás se lee
       de `vivo`, que se pone al día en cada pintado; ponerlo aquí volvería a
       suscribir los oyentes en cada píxel de movimiento. */
  }, [hayArrastre]);

  useEffect(() => cancelaEspera, []);

  return (
    <div
      ref={containerRef}
      className={`relative w-full overflow-hidden rounded-b-2xl bg-[var(--campo-cesped)] ${
        horizontal
          ? /* Tumbado el campo ya no lleva un alto suelto: toma el ancho que
               le da la columna y de ahí saca el alto con la proporción de la
               foto de fondo (1536×1024 = 3:2). Antes el alto mandaba y la caja
               salía mucho más cuadrada que la foto, así que `object-cover` se
               comía las dos áreas —justo los extremos que se miran cuando el
               campo ataca hacia la derecha—. Ahora la caja ES la foto: se ve
               entera y, como en `xl` la columna se queda con todo el ancho
               sobrante, además es más grande que antes.

               El techo mantiene la tarjeta dentro de la ventana (nada de
               scroll para ver la plantilla) y el suelo de 500 px no es
               decorativo: lo que aprieta tumbado es el alto —es donde se
               reparten los bloques de cada banda— y por debajo la foto se
               queda en nada (a 460 px, una plantilla con cinco bloques atrás
               baja a 18 px). Sólo en pantallas de 1280 px justos entra ese
               suelo, y ahí la foto se estira un pelo en vez de recortarse. */
            "aspect-[3/2] max-h-[calc(100vh-96px)] min-h-[500px]"
          : /* De pie el alto manda: con menos de 680 px una plantilla de 25 no
               cabe en las seis bandas y la foto se va al mínimo. Antes bajaba a
               560 en md. */
            "h-[min(900px,calc(100vh-120px))] min-h-[680px]"
      }`}
    >
      {/* FONDO DEL CAMPO — dibujado (components/rivals/CampoVectorial.tsx, 15/11/2026) */}

      <CampoVectorial horizontal={horizontal} ancho={size.width} alto={size.height} />

      {/* FONDO DEL BLOQUE — el grupo de una posición, de un vistazo */}

      {/* Los colores van en `style` y no en clases de Tailwind porque son los
          de cada línea, y porque las utilidades `bg-white/[0.0x]` se resuelven
          al mismo blanco en modo día (ver `app/globals.css`) y el fondo
          desaparecería sobre el césped aclarado. */}

      {clusters.map((cluster) => (
        <div
          key={`caja-${cluster.key}`}
          className="caja-puesto pointer-events-none absolute rounded-2xl"
          /* 15/11/2026, con el experto de diseño: fondo casi opaco (el césped
             ya no se cuela y las fichas se leen) y el borde del color de la
             línea al 85 %, que es lo que dice qué puesto es. Fondo y sombra
             de cada tema en globals.css (.caja-puesto). */
          style={{
            left: cluster.boxX - cluster.boxWidth / 2,
            top: cluster.boxTop,
            width: cluster.boxWidth,
            height: cluster.boxHeight,
            border: `1.5px solid ${cluster.color}D9`,
          }}
        />
      ))}

      {/* CHAPA DE POSICIÓN — una por bloque, encima de su gente */}

      {/*
      | Dónde va a caer lo que se arrastra. Se pinta la caja entera del bloque
      | y no una línea: el bloque puede tener tres fichas en dos columnas y hay
      | que ver que se entra AHÍ, no entre dos.
      */}
      {arrastre?.activo && arrastre.sobre && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute z-20 rounded-xl border-2 border-dashed border-[#C8A96B] bg-[#C8A96B]/10"
          style={{
            left: (clusters.find((uno) => uno.key === arrastre.sobre)?.boxX ?? 0) - 6,
            top: (clusters.find((uno) => uno.key === arrastre.sobre)?.boxTop ?? 0) - 6,
            width: (clusters.find((uno) => uno.key === arrastre.sobre)?.boxWidth ?? 0) + 12,
            height: (clusters.find((uno) => uno.key === arrastre.sobre)?.boxHeight ?? 0) + 12,
          }}
        />
      )}

      {/*
      | 20/11/2026 (ronda 7, fútbol): el «+N» iba en la esquina de la caja y,
      | en el móvil, se montaba sobre las fichas del EI y del DC. Ahora va
      | pegado a la chapa del puesto, por encima de la caja: nunca tapa a nadie.
      */}
      {clusters.map((cluster) => (
        <div
          key={cluster.key}
          className={`pointer-events-none absolute z-30 flex -translate-x-1/2 -translate-y-full items-center ${estrecho ? "gap-0.5" : "gap-1"}`}
          style={{ left: cluster.x, top: cluster.y }}
        >
          <span
            /* A 12 px desde el 27/11/2026 (ronda 11, análisis): a 9 no se leía. */
            className={`flex items-center gap-1 rounded-full border py-[1px] text-[12px] font-bold uppercase leading-tight ${estrecho ? "px-1" : "px-1.5"} ${compact ? "tracking-normal" : "tracking-wider"}`}
            style={{
              color: "#0B0F14",
              borderColor: "rgba(8,12,16,0.45)",
              background: cluster.color,
            }}
          >
            {cluster.code}

            <span className="font-semibold text-black/45">{cluster.total}</span>
          </span>

          {cluster.ocultos.length > 0 && (
            <div data-export-hide className="pointer-events-auto relative">
              <button
                type="button"
                onClick={() => setMasAbierto((cual) => (cual === cluster.key ? null : cluster.key))}
                aria-expanded={masAbierto === cluster.key}
                title={cluster.ocultos.map((player) => player["NOMBRE DEPORTIVO"] || player.JUGADOR).join(", ")}
                aria-label={`Ver los otros ${cluster.ocultos.length} de ${cluster.code}`}
                className={`rounded-full border border-black/30 py-[1px] text-[12px] font-bold leading-tight tabular-nums shadow ${estrecho ? "px-1" : "px-1.5"}`}
                style={{ background: cluster.color, color: "#0B0F14" }}
              >
                {/*
                  28/11/2026 (jueces de estilo): a 390 px «MC 4 +3 ▾» medía más
                  que su caja y se montaba sobre la chapa vecina («+3 MC 3 +2
                  CAR 3»). En el móvil, sólo «▾»: la chapa ya dice cuántos son.
                */}
                {estrecho ? "▾" : `+${cluster.ocultos.length} ▾`}
              </button>
                {masAbierto === cluster.key && (
                  <ul className="absolute right-0 top-full mt-1 w-44 space-y-0.5 rounded-xl border border-white/15 bg-[#11161D] p-1.5 shadow-xl">
                    {cluster.ocultos.map((player) => (
                      <li key={idDeJugador(player)}>
                        <button
                          type="button"
                          onClick={() => {
                            setMasAbierto(null);
                            onPlayerClick(player);
                          }}
                          className="flex w-full min-w-0 items-center gap-1.5 rounded-lg px-1.5 py-1 text-left text-[12px] text-white/80 hover:bg-white/[0.06] hover:text-white"
                        >
                          {player.DORSAL && <span className="shrink-0 tabular-nums text-[#C8A96B]">{player.DORSAL}</span>}
                          <span className="truncate">{conTildes(nombrePropio(String(player["NOMBRE DEPORTIVO"] || player.JUGADOR || "")))}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
            </div>
          )}
        </div>
      ))}

      {/* JUGADORES */}

      {placed.map((ficha) => {
        const { player, color, tagRow } = ficha;

        /* Mientras se arrastra, la ficha va donde va el puntero. */
        const cogida = arrastre?.activo && arrastre.id === idDeJugador(player);

        const x = cogida ? arrastre.x - arrastre.dx : ficha.x;
        const y = cogida ? arrastre.y - arrastre.dy : ficha.y;
        const selected = selectedId === idDeJugador(player);

        const { tags } = parseTags(player.IMPACTO);

        const matchesFilter =
          activeTags.length === 0 ||
          activeTags.every((key) => tags.some((tag) => tag.key === key));

        const visibleTags = estrecho ? [] : tagsByPriority(tags).slice(0, maxBadges);
        const hiddenCount = estrecho ? 0 : tags.length - visibleTags.length;

        const name = conTildes(player["NOMBRE DEPORTIVO"] || player.JUGADOR);
        const corta = muestraCortaDe?.(player) ?? "";
        const nuevo = nuevoDe?.(player) ?? "";

        const enElOnce = onceEstado?.(player) ?? null;
        /* 5.ª amarilla o roja en el último partido y sin marcar sancionado (02/01/2027): en rojo, apagado y con cartel. */
        const sancion = sancionDe?.(player) ?? "";
        /* Con el once marcado, los que no están en él bajan de tono para que
           el once probable se lea de un vistazo (30/10/2026, fútbol). */
        const atenuado = !enElOnce && !sancion && !selected && !cogida && placed.some((otra) => onceEstado?.(otra.player));
        const ciclar = onCiclarOnce?.(player);
        const etiquetar = onEtiquetas?.(player);

        /*
        | El detalle es un cuadro de 192 px centrado en la ficha, y el campo
        | recorta lo que se salga (`overflow-hidden`). En los extremos —el
        | lateral izquierdo, el extremo derecho— eso dejaba media ventana
        | fuera: justo la gente que más se mira al preparar una banda. Se
        | empuja hacia dentro lo justo para que quepa entera.
        */
        const mitad = TOOLTIP_ANCHO / 2;

        const desplazado =
          size.width > TOOLTIP_ANCHO + 8
            ? Math.min(Math.max(x, mitad + 4), size.width - mitad - 4) - x
            : 0;

        return (
          <div
            key={idDeJugador(player)}
            role="button"
            tabIndex={0}
            onPointerDown={(evento) => empiezaArrastre(evento, ficha)}
            /* Ni la foto ni el nombre arrancan un arrastre del navegador. */
            onDragStart={(evento) => evento.preventDefault()}
            onClick={() => {
              /* Soltar después de arrastrar no es un clic: abriría la ficha
                 del jugador encima del campo recién ordenado. */
              if (seMovio.current) {
                seMovio.current = false;

                return;
              }

              onPlayerClick(player);
            }}
            onKeyDown={(event) => {
              if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) {
                event.preventDefault();
                onPlayerClick(player);
              }
            }}
            title={`${name} · ${getSlot(player["POSICIÓN"])?.slot.label || player["POSICIÓN"]}${
              enElOnce ? ` · ${ONCE_ETIQUETA[enElOnce]}` : ""
            }${sancion ? ` · ⚠ ${sancion}: probable sancionado, márcalo «Sancionado» en su ficha` : ""}${
              tags.length ? ` · ${tags.map((tag) => tag.label).join(", ")}` : ""
            }${onMover ? " · arrástralo a otro puesto" : ""}`}
            className={`group absolute flex -translate-x-1/2 -translate-y-1/2 select-none flex-col items-center hover:z-30 ${
              cogida
                ? "z-40 scale-110 cursor-grabbing drop-shadow-[0_10px_18px_rgba(0,0,0,0.6)]"
                : `z-10 transition duration-200 ${onMover ? "cursor-grab" : "cursor-pointer"}`
            } ${
              matchesFilter
                ? `${atenuado ? "opacity-50 hover:opacity-100" : "opacity-100"} ${cogida ? "" : "hover:scale-110"}`
                : "opacity-20 grayscale hover:opacity-70"
            }`}
            style={{
              left: x,
              top: y,
              /* Ver el comentario del arrastre: en tablet esto tiene que estar
                 puesto ANTES de posar el dedo, no al empezar a mover. */
              touchAction: onMover ? "none" : undefined,
            }}
          >
            {/* FOTO — el borde lleva el color de la línea */}

            {/* Contenedor sin recorte: el recorte circular es del `img` de
                dentro, para que dorsal y chapa del once puedan asomar fuera. */}
            <div
              className="relative shrink-0"
              style={{ height: avatar, width: avatar }}
            >
              <div
                className={`h-full w-full overflow-hidden rounded-full border-2 bg-[#11161D] shadow-[0_4px_14px_rgba(0,0,0,0.55)] ${
                  selected ? "ring-2 ring-[#C8A96B]/60" : ""
                }`}
                style={{
                  borderColor: selected ? "#C8A96B" : color,
                  /*
                  | El once se ve antes que nada: un aro exterior verde para el
                  | titular y ámbar para la duda, por fuera del borde de línea
                  | para no pisar el color de la posición. Con `box-shadow` en
                  | vez de otro borde porque no cambia el tamaño de la foto y
                  | el motor de colocación ya repartió el sitio contando con él.
                  */
                  boxShadow: sancion
                    ? "0 0 0 3px #EF4444, 0 0 14px rgba(239,68,68,0.75)"
                    : enElOnce
                      ? `0 0 0 3px ${ONCE_COLOR[enElOnce]}${
                          enElOnce === "duda" ? "99" : ""
                        }, 0 4px 14px rgba(0,0,0,0.55)`
                      : undefined,
                  filter: sancion ? "grayscale(0.85)" : undefined,
                  opacity: sancion ? 0.75 : undefined,
                }}
              >
                {/* Ver el comentario del arrastre: sin `draggable`, el
                    navegador se lleva el gesto para arrastrar la imagen. */}
                <CaraJugador
                  foto={player.FOTO}
                  alt={name}
                  icono={Math.round(avatar * 0.5)}
                  iniciales={inicialesDe(player["NOMBRE DEPORTIVO"] || player.JUGADOR) || String(player.DORSAL ?? "")}
                />
              </div>

              {/* DORSAL */}

              {player.DORSAL !== "" && player.DORSAL !== undefined && (
                <span
                  className="absolute -bottom-0.5 -right-0.5 flex items-center justify-center rounded-full bg-[#C8A96B] px-0.5 font-bold text-black shadow"
                  style={{
                    height: badgeSize,
                    minWidth: badgeSize,
                    fontSize: Math.max(8, Math.round(badgeSize * 0.55)),
                  }}
                >
                  {player.DORSAL}
                </span>
              )}

              {/* SANCIÓN PROBABLE — tarjeta roja encima de la cara (02/01/2027). */}
              {sancion && (
                <span
                  title={sancion}
                  className="absolute -right-1.5 -top-1.5 rounded-[3px] border border-black/50 bg-[#EF4444] shadow"
                  style={{ width: Math.max(9, Math.round(badgeSize * 0.6)), height: Math.max(12, Math.round(badgeSize * 0.85)) }}
                  aria-label={sancion}
                />
              )}

              {/* NUEVO — titular por primera vez o tras 3+ sin jugar en sus 2 últimos (07/12/2026, idea de X). */}
              {nuevo && (
                <span
                  title={nuevo}
                  className="absolute -bottom-0.5 -left-1 rounded-full border border-black/40 bg-[#F87171] px-1 font-bold leading-none text-black shadow"
                  style={{ fontSize: Math.max(7, Math.round(badgeSize * 0.45)), paddingTop: 2, paddingBottom: 2 }}
                >
                  NUEVO
                </span>
              )}

              {/* ONCE PROBABLE — chapa arriba a la izquierda, y también el
                  botón para marcarlo sin abrir la ficha. */}

              {ciclar ? (
                <button
                  type="button"
                  data-export-hide={enElOnce ? undefined : ""}
                  onClick={(event) => {
                    event.stopPropagation();
                    ciclar();
                  }}
                  title={
                    enElOnce
                      ? `${ONCE_ETIQUETA[enElOnce]} · pulsa para cambiar`
                      : "Marcar en el once probable"
                  }
                  aria-label={`Once probable de ${name}: ${
                    enElOnce ? ONCE_ETIQUETA[enElOnce] : "sin marcar"
                  }`}
                  className={`absolute -left-1 -top-1 flex items-center justify-center rounded-full border border-black/40 font-bold shadow transition pointer-coarse:before:absolute pointer-coarse:before:-inset-3 pointer-coarse:before:content-[''] ${
                    enElOnce
                      ? ""
                      : /*
                        | Invisible tiene que ser también intocable.
                        |
                        | Estos botones sólo aparecen al pasar el ratón, y en un
                        | teléfono no hay ratón: se quedaban transparentes pero
                        | seguían recibiendo el toque, con once píxeles de lado
                        | pegados a la esquina de la cara. Tocar a un jugador en
                        | el campo lo marcaba en el once sin que se viera por
                        | qué. Con `pointer-events-none` el toque llega a la
                        | ficha, que es lo que se buscaba; con el ratón y con el
                        | tabulador el botón sigue estando.
                        */
                        "pointer-events-none opacity-0 group-hover:pointer-events-auto group-hover:opacity-100 focus-visible:opacity-100"
                  }`}
                  style={{
                    height: badgeSize,
                    minWidth: badgeSize,
                    fontSize: Math.max(8, Math.round(badgeSize * 0.5)),
                    background: enElOnce
                      ? ONCE_COLOR[enElOnce]
                      : "rgba(8,12,16,0.85)",
                    color: enElOnce ? "#000" : "rgba(255,255,255,0.7)",
                  }}
                >
                  {enElOnce === "titular" ? "11" : enElOnce === "duda" ? "?" : "+"}
                </button>
              ) : (
                enElOnce && (
                  <span
                    title={ONCE_ETIQUETA[enElOnce]}
                    className="absolute -left-1 -top-1 flex items-center justify-center rounded-full border border-black/40 font-bold text-black shadow"
                    style={{
                      height: badgeSize,
                      minWidth: badgeSize,
                      fontSize: Math.max(8, Math.round(badgeSize * 0.5)),
                      background: ONCE_COLOR[enElOnce],
                    }}
                  >
                    {enElOnce === "titular" ? "11" : "?"}
                  </span>
                )
              )}

              {/*
              | ETIQUETAS — arriba a la derecha, enfrente de la marca del once.
              |
              | Va suelto sobre la foto y no en la fila de chapas de abajo
              | porque esa fila sólo se reserva en los bloques donde alguien va
              | etiquetado (ver `labelFor`): un botón ahí en un bloque sin
              | etiquetas se montaría sobre la ficha de al lado. Aquí no ocupa
              | sitio en el reparto y no hay que tocar el motor.
              |
              | Aparece al pasar el ratón, como el «+» del once: en el campo
              | caben veinticinco caras y un botón fijo en cada una taparía las
              | fotos, que es lo que se viene a mirar. En el móvil, donde no
              | hay ratón, se etiqueta desde la lista.
              */}
              {etiquetar && (
                <button
                  type="button"
                  data-export-hide
                  onClick={(event) => {
                    event.stopPropagation();
                    etiquetar();
                  }}
                  title={`Etiquetas de ${name}`}
                  aria-label={`Etiquetas de ${name}`}
                  className="pointer-events-none absolute -right-1 -top-1 flex items-center justify-center rounded-full border border-black/40 text-white/70 opacity-0 shadow transition group-hover:pointer-events-auto group-hover:opacity-100 focus-visible:opacity-100"
                  style={{
                    height: badgeSize,
                    minWidth: badgeSize,
                    background: "rgba(8,12,16,0.85)",
                  }}
                >
                  <Tags size={Math.max(8, Math.round(badgeSize * 0.55))} />
                </button>
              )}
            </div>

            {/* NOMBRE */}

            {/*
              18/11/2026 (ronda 23, móvil): «ORTUÑ…», «PALMB…». En el móvil el
              apellido no se corta: si no cabe en un renglón, va en dos (con
              guion donde el navegador sepa partirlo) y la letra no baja de 8 px.
            */}
            {(() => {
              /*
              | 27/11/2026 (ronda 11, fútbol): en el móvil la chapa «muestra
              | corta» bajo el nombre se salía y pisaba a la de al lado; ahí va
              | un * pegado al apellido (la leyenda, en «El once de un vistazo»).
              */
              const texto = `${nombreQueCabe(name, nameWidth, nameFont, compact ? 8 : 12)}${compact && corta && enElOnce ? "*" : ""}`;
              /*
              | 20/11/2026 (ronda 5, fútbol): en dos renglones el navegador partía
              | la palabra («MORE NO», «FLAK US»). Un renglón siempre, sin cortar
              | la palabra: la letra baja hasta 8 px y, si aun así no cabe, «…».
              */
              const enDos = false;
              const cuerpo = enDos
                ? Math.max(8, cuerpoQueCabe(texto.slice(0, Math.ceil(texto.length / 2) + 1), nameWidth, nameFont, 8))
                : compact
                  ? cuerpoQueCabe(texto, nameWidth, nameFont, 8)
                  : /* 16/12/2026 (jueces): 12 px como mínimo en el escritorio; el nombre ya llega acortado al apellido si no cabe. */ Math.max(12, cuerpoQueCabe(texto, nameWidth, nameFont, 12));

              return (
                <span
                  lang="es"
                  className={`mt-1 rounded py-0.5 font-semibold text-white ${sancion ? "bg-[#B91C1C]" : "bg-black/75"} ${compact ? "px-1" : "px-1.5"} ${
                    enDos ? "line-clamp-2 break-words text-center leading-[1.05] [overflow-wrap:anywhere]" : "truncate leading-tight"
                  }`}
                  style={{ fontSize: cuerpo, maxWidth: nameWidth, hyphens: enDos ? "auto" : undefined }}
                >
                  {texto}
                </span>
              );
            })()}
            {/* Sanción probable (02/01/2027): el motivo corto bajo el nombre; en el móvil basta el rojo y la tarjeta. */}
            {sancion && !compact && (
              <span className="siempre-oscuro mt-0.5 whitespace-nowrap rounded bg-[#B91C1C] px-1 text-[11px] font-semibold leading-tight text-white" title={`${sancion}: probable sancionado, márcalo «Sancionado» en su ficha`}>
                ¿Sancionado?
              </span>
            )}
            {/* Sólo en los del once probable: en el banquillo casi todos tienen pocos minutos y el campo se llenaría de avisos. */}
            {corta && enElOnce && !compact && (
              /*
              | 20/11/2026 (ronda 7, análisis y marketing): en modo día el ámbar
              | se volvía marrón sobre el negro (1,66). La chapa es oscura en los
              | dos modos (`siempre-oscuro`) y el ámbar claro se queda. En el
              | móvil, en dos renglones dentro del ancho de la ficha: antes se
              | salía y pisaba a la de al lado.
              */
              <span
                className={`siempre-oscuro mt-0.5 rounded bg-black/75 px-1 text-center font-semibold leading-tight ${compact ? "text-[11px]" : "whitespace-nowrap text-[12px]"}`}
                style={compact ? { maxWidth: nameWidth } : undefined}
                title={`Muestra corta: ${corta} en Wyscout (menos de 450′)`}
              >
                {/* 07/12/2026 (contraste 2,1 en modo día): el modo día oscurecía el ámbar de la clase sobre el fondo negro de la etiqueta; el color va fijo. */}
                <span style={{ color: "#FCD34D" }}>muestra corta</span>
              </span>
            )}

            {/* ETIQUETAS */}

            {tagRow && (
              <span
                /* Pulsar una chapa puesta abre el mismo pop-up: es el gesto
                   que se espera al ver algo marcado y querer cambiarlo. */
                onClick={
                  etiquetar && visibleTags.length > 0
                    ? (event) => {
                        event.stopPropagation();
                        etiquetar();
                      }
                    : undefined
                }
                className={`mt-1 flex items-center justify-center gap-0.5 ${
                  etiquetar && visibleTags.length > 0 ? "cursor-pointer" : ""
                }`}
                style={{ height: badgeSize }}
              >
                {visibleTags.map((tag) => {
                  const Icon = tag.icon;

                  return (
                    <span
                      key={tag.key}
                      title={tag.label}
                      className="flex items-center justify-center rounded-full border border-black/40 shadow"
                      style={{
                        height: badgeSize,
                        width: badgeSize,
                        background: tag.color,
                      }}
                    >
                      <Icon
                        size={Math.round(badgeSize * 0.62)}
                        strokeWidth={2.6}
                        className="text-black"
                      />
                    </span>
                  );
                })}

                {hiddenCount > 0 && (
                  <span
                    className="flex items-center justify-center rounded-full bg-black/80 font-bold text-white"
                    style={{
                      height: badgeSize,
                      minWidth: badgeSize,
                      fontSize: Math.max(7, Math.round(badgeSize * 0.5)),
                    }}
                  >
                    +{hiddenCount}
                  </span>
                )}
              </span>
            )}

            {/* DETALLE AL PASAR EL RATÓN */}

            <span
              /*
              | 27/11/2026 (ronda 11, análisis): con un enlace a su Scout
              | individual. El cuadro se puede tocar mientras se ve (con un
              | puente invisible de 8 px hasta la ficha para no perderlo al
              | bajar el ratón) y la letra no baja de 12 px.
              */
              className={`pointer-events-none absolute left-1/2 z-40 rounded-xl border border-white/15 bg-[#0B0F14]/95 p-2.5 text-left opacity-0 shadow-2xl transition before:absolute before:inset-x-0 before:h-2 before:content-[''] group-hover:pointer-events-auto group-hover:opacity-100 ${
                /* En móvil no hay ratón: el detalle sólo aparecía recortado
                   por el borde del campo al tocar la ficha. Y con la ficha en
                   la mano tampoco: el cuadro seguía al puntero tapando medio
                   campo justo cuando hay que ver dónde se suelta. */
                compact || arrastre?.activo ? "hidden" : ""
              } ${
                y > size.height / 2 ? "bottom-full mb-2 before:-bottom-2" : "top-full mt-2 before:-top-2"
              }`}
              style={{
                width: TOOLTIP_ANCHO,
                /* `-50%` centra sobre la ficha; `desplazado` lo mete dentro
                   del campo cuando la ficha está pegada a una banda. */
                transform: `translateX(calc(-50% + ${desplazado}px))`,
              }}
            >
              <span className="block truncate text-[13px] font-semibold text-white">
                {name}
              </span>

              <span className="mt-0.5 block text-[12px] leading-snug text-[#C8A96B]">
                {/* Con el bloque en el que le pone su once, si es otro (16/11/2026): «extremo izquierdo en su once (delantero de origen)». */}
                {(() => {
                  const visto = puestoDelRival(String(player["POSICIÓN"] ?? ""), ficha.bloque);
                  const texto = visto.texto || getSlot(player["POSICIÓN"])?.slot.label || player["POSICIÓN"];
                  return texto ? texto.charAt(0).toUpperCase() + texto.slice(1) : texto;
                })()}

                {(() => {
                  /* La 2ª posición, con el mismo nombre de puesto que la
                     1ª: la hoja la escribe a su manera («LATERAL DCHO»). */
                  const segunda = getSlot(player["2º POSICIÓN"]);
                  if (!segunda || segunda.slot.key === getSlot(player["POSICIÓN"])?.slot.key) return null;
                  return (
                    <span className="text-white/35">
                      {" "}
                      · también {segunda.slot.label.toLowerCase()}
                    </span>
                  );
                })()}
              </span>

              {enElOnce && (
                <span
                  className="mt-1.5 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[12px] font-semibold"
                  style={{
                    background: `${ONCE_COLOR[enElOnce]}26`,
                    color: chipInk(ONCE_COLOR[enElOnce]),
                  }}
                >
                  {enElOnce === "titular" ? "11" : "?"}{" "}
                  {ONCE_ETIQUETA[enElOnce]}
                </span>
              )}

              {tags.length > 0 && (
                <span className="mt-1.5 flex flex-wrap gap-1">
                  {tags.map((tag) => (
                    <span
                      key={tag.key}
                      className="rounded-full px-1.5 py-0.5 text-[12px] font-medium"
                      style={{
                        background: `${tag.color}26`,
                        color: chipInk(tag.color),
                      }}
                    >
                      {tag.short}
                    </span>
                  ))}
                </span>
              )}

              {/* Su Scout individual con el rival y él ya elegidos (27/11/2026, ronda 11, análisis). */}
              {player.NOMBRE_EQUIPO && (
                <Link
                  data-export-hide
                  href={`/scout-rival-individual?${new URLSearchParams({ equipo: String(player.NOMBRE_EQUIPO), jugador: String(player["NOMBRE DEPORTIVO"] || player.JUGADOR || "") }).toString()}`}
                  onPointerDown={(evento) => evento.stopPropagation()}
                  onClick={(evento) => evento.stopPropagation()}
                  className="mt-1.5 block text-[12px] font-semibold text-[#C8A96B] underline-offset-2 hover:underline"
                >
                  Su vídeo ›
                </Link>
              )}
            </span>
          </div>
        );
      })}

      {players.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-white/50">
          No hay jugadores con posición asignada.
        </div>
      )}
    </div>
  );
}
