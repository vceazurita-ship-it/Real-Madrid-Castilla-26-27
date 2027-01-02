"use client";
import { PendienteFuente, useFuentesAlDia } from "@/components/ui/PendienteFuente";
import { NOMBRE_FUENTE_DATOS } from "@/lib/fuentes-al-dia";
import { Antetitulo, nombreEnMenu } from "@/components/ui/Migas";
import dynamic from "next/dynamic";
import { nombreVisible } from "@/lib/nombreJugador";
import { traeCsv, traeJson } from "@/lib/hojaCsv";
import { coma } from "@/lib/formatoNumero";

import type { ReactNode } from "react";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import Link from "next/link";

import { useCastillaBesoccer } from "@/hooks/useCastillaBesoccer";
import {
  buscaBesoccer,
  minutosPorPartido,
  temporadaDestacada,
  type JugadorBesoccer,
} from "@/lib/castilla/besoccer";

import {
  AlertTriangle,
  BarChart3,
  Brain,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  ExternalLink,
  FileDown,
  FileText,
  Gauge,
  LayoutDashboard,
  Loader2,
  Pencil,
  PlayCircle,
  Plus,
  PlusCircle,
  RotateCcw,
  Scale,
  Search,
  Shield,
  Star,
  Target,
  Trash2,
  UserRound,
  Users,
  Video,
  X,
} from "lucide-react";

import { toast } from "sonner";

import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { AutoSaveStatus } from "@/components/save-guard/AutoSaveStatus";
import { useAutoSave, type AutoSaveResult } from "@/hooks/useAutoSave";
import { useBorradorLocal, type BorradorLocal } from "@/hooks/useBorradorLocal";
import { useSaveGuard } from "@/hooks/useSaveGuard";
import { useBodyScrollLock } from "@/components/season/useBodyScrollLock";
import { PlayerRatingsTab } from "@/components/ratings/PlayerRatingsTab";
import { useRatingsSeason } from "@/hooks/useRatings";
import { ClipsOptaJugador, DeUnVistazo, EnviarInforme, LaminaInforme, ResumenSeguimiento, borradorInforme, hayFiltroSeguimiento, isoDe, pasaFiltroSeguimiento, type FiltroSeguimiento } from "@/components/individual/FichaPiezas";
import { VitaminaFicha, VitaminasPlantilla, useVitaminas } from "@/components/individual/VitaminaSemana";
import { AreaMejora, useResumenMejora } from "@/components/individual/AreaMejora";
import { Tendencia } from "@/components/individual/Tendencia";
import { GolesEnVideo, OptaFicha } from "@/components/individual/OptaFicha";
import { mediaUltimas, playerEntries, summarizeAll, temporadaQueCuenta } from "@/lib/ratings/compute";
import { minutosDeValoraciones, partidosDeLiga } from "@/lib/plantilla/dashboard";
import { EnlacesJugador, hrefJugador, type DestinoJugador } from "@/components/individual/EnlacesJugador";
import { ESTADO, InfoTip, Pastilla, Segmentos } from "@/components/ui/kit";
import { getPlayerImage, normalizePlayerName, PLAYER_PHOTO_FALLBACK } from "@/lib/playerImages";
import { isHiddenPlayer } from "@/lib/hiddenPlayers";
import { cohorteCastilla, esDelCastilla, idVigente, mismoJugador } from "@/lib/fichajes";
import { jugadorPedido } from "@/lib/jugador-url";
import { alineaSeguimiento, DIAS_SIN_SEGUIMIENTO, esPortero, medianaSeguimientos, sinSeguimientoReciente } from "@/lib/seguimiento";
import { nombrePuesto, posicionDe } from "@/lib/posiciones";
import { detectRow } from "@/lib/ratings/pitch";
import { recordDateKey } from "@/lib/calendar";
import { creaSeguimientos } from "@/lib/seguimiento-escribir";
import { SeleccionJugadores } from "@/components/seguimiento/SeleccionJugadores";
import { FONDO_ROTULO, InterruptorNombres, colocaRotulos, type ModoRotulos, type SitioRotulo } from "@/components/data/visual/InterruptorNombres";

import { confirmar } from "@/lib/avisos";
import { encargaDescarga } from "@/lib/trabajos/descargas";

import { useTextosEntrenar } from "@/components/ui/textos-analisis";
/* ------------------------------------------------------------------ */
/*  CONSTANTES                                                         */
/* ------------------------------------------------------------------ */

const GOLD = "#C8A96B";

const SHEET_VIDEOS =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vTkdtHaPU7QWiWPxOWJYkfpD-RvFF3dsnRDGVjh9e3rkoA9pDQFNp6WPNRZafrAMNfe8cLlBqkf9S9k/pub?gid=1875419243&single=true&output=csv";

const SHEET_INFORMES =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vTkdtHaPU7QWiWPxOWJYkfpD-RvFF3dsnRDGVjh9e3rkoA9pDQFNp6WPNRZafrAMNfe8cLlBqkf9S9k/pub?gid=1812683440&single=true&output=csv";

const APPS_SCRIPT_URL =
  "https://script.google.com/macros/s/AKfycbxCaJ90F28CYdcLVNnI4RZjyQL5IJlXVunEAobWY-Qr6lUL8No9H1B3RdASk83Z_NUd/exec";

const DEFAULT_CON_BALON = "Contenido por definir";
const DEFAULT_SIN_BALON = "Contenido por definir";
const DEFAULT_MENTAL = "Contenido por definir";

/* ------------------------------------------------------------------ */
/*  TIPOS                                                              */
/* ------------------------------------------------------------------ */

type Player = {
  idJugador: string;
  name: string;
  position: string;

  /** Plano medio: tarjeta de la rejilla y aside del detalle. */
  photo: string;

  /** Primer plano de cara: avatar de la cabecera. */
  photoFace: string;

  externo?: boolean;

  conBalon?: string;
  sinBalon?: string;
  mental?: string;
  hudlPerfilUrl?: string;

  mentalidad?: number;
  habitos?: number;
  interpretacion?: number;
  capacidadFisica?: number;
  tecnica?: number;
};

/* Jugador con los datos de la hoja ya cruzados y sus contadores. */
type MergedPlayer = Player & {
  conBalon: string;
  sinBalon: string;
  mental: string;
  hudlPerfilUrl: string;

  mentalidad: number;
  habitos: number;
  interpretacion: number;
  capacidadFisica: number;
  tecnica: number;

  /*
  | Los tres contadores son `null` mientras su lectura va por el camino.
  |
  | No es lo mismo un jugador sin seguimientos que un jugador cuyos
  | seguimientos todavía no han bajado, y la rejilla se pinta antes de que
  | lleguen: un cero de mentira es peor que un guion.
  */
  sessions: number | null;
  videos: number | null;
  hasReport: boolean | null;
  score: number;
  lastSession: Date | null;
  /** 10/11/2026: el primer seguimiento con fecha posterior a hoy (programado). */
  programado: Date | null;

  /* 30/10/2026: el puesto de la hoja dicho con palabras (lib/posiciones,
     el mismo que /ratings) y la línea en la que se agrupa. */
  puesto: string;
  linea: string;
};

type TrackingRecord = {
  ID_REGISTRO: string;
  ID_JUGADOR: string;
  /* Lo que ata el registro a su dueño (ver `alineaSeguimiento`). */
  NOMBRE?: string;
  FECHA: string;
  OBJETIVO_OFENSIVO: string;
  OBJETIVO_DEFENSIVO: string;
  OBJETIVO_MENTAL: string;
  FEEDBACK: string;
  QUIEN: string;
  MODALIDAD: string;
  MOMENTO: string;
  ESTRATEGIA: string;
};

type VideoItem = {
  ID_VIDEO: string;
  ID_JUGADOR: string;
  CATEGORIA: string;
  TITULO: string;
  DESCRIPCION: string;
  URL_VIDEO: string;
  FECHA: string;
};

type ReportItem = {
  ID_JUGADOR: string;
  RESUMEN_EJECUTIVO: string;
  FORTALEZAS_INFORME: string;
  ASPECTOS_MEJORA_INFORME: string;
  OBJETIVOS: string;
  OBSERVACIONES_FINALES: string;
};

type TabKey =
  | "perfil"
  | "seguimiento"
  | "valoraciones"
  | "mejora"
  | "tendencia"
  | "opta"
  | "videos"
  | "informe";

/* ------------------------------------------------------------------ */
/*  OPCIONES DE FORMULARIO                                             */
/* ------------------------------------------------------------------ */

const QUIEN_OPTIONS = [
  "JULIÁN",
  "MIGUEL",
  "VICTOR",
  "JULIÁN Y MIGUEL",
  "JULIÁN Y VICTOR",
  "MIGUEL Y VICTOR",
  "TODOS",
];

const MODALIDAD_OPTIONS = ["GRUPAL", "INDIVIDUAL"];

const MOMENTO_OPTIONS = [
  "PRE-ENTRENAMIENTO",
  "ENTRENAMIENTO",
  "POST-ENTRENAMIENTO",
];

const ESTRATEGIA_OPTIONS = ["CAMPO", "VÍDEO", "CHARLA", "VÍDEO Y CHARLA"];

/* Las cinco competencias que alimentan el radar y la media del jugador. */
const METRICS = [
  { key: "mentalidad", label: "Mentalidad", short: "Mentalidad" },
  { key: "habitos", label: "Hábitos", short: "Hábitos" },
  { key: "interpretacion", label: "Interpretación", short: "Interpret." },
  { key: "capacidadFisica", label: "Capacidad física", short: "Cap. física" },
  { key: "tecnica", label: "Técnica", short: "Técnica" },
] as const;

/* 30/10/2026: las líneas salen de la demarcación de la hoja (lib/posiciones
   + detectRow, la misma lectura que /ratings), no de la lista escrita aquí:
   Leiva, Yáñez y Mesonero caían en Centrocampistas y en Delanteros quedaban
   dos. Extremos y mediapuntas van aparte. */
const LINES = [
  { key: "Portero", title: "Porteros", color: "#EAB308" },
  { key: "Defensa", title: "Defensas", color: "#38BDF8" },
  { key: "Centrocampista", title: "Centrocampistas", color: "#4ADE80" },
  { key: "Extremo", title: "Extremos y mediapuntas", color: "#C084FC" },
  { key: "Delantero", title: "Delanteros", color: "#F87171" },
];

/** La línea de un puesto de la hoja («7», «PIVOTE», «LATERAL D.»…). */
function lineaDelPuesto(posicionHoja: string, deLaLista: string): string {
  if (!String(posicionHoja ?? "").trim()) return deLaLista;

  const fila = detectRow(posicionHoja);

  if (fila === "por") return "Portero";
  if (fila === "def") return "Defensa";
  if (fila === "band" || fila === "diez") return "Extremo";
  if (fila === "del") return "Delantero";

  return "Centrocampista";
}

const PLAYERS_BASE: Omit<Player, "photoFace">[] = [
  // PORTEROS
  {
    idJugador: "JUG-23",
    name: "Mestre",
    position: "Portero",
    photo:
      "https://assets.realmadrid.com/is/image/realmadrid/SERGIO_MESTRE_380x501?$Desktop$&fit=wrap&wid=288&hei=384",
  },
  {
    idJugador: "JUG-24",
    name: "Javi Navarro",
    position: "Portero",
    photo:
      "https://assets.realmadrid.com/is/image/realmadrid/JAVI_NAVARRO_550x650?$Desktop$&fit=wrap&wid=288&hei=384",
  },
  {
    idJugador: "JUG-25",
    name: "F. Quetglas",
    position: "Portero",
    photo:
      "https://assets.realmadrid.com/is/image/realmadrid/FERRAN_QUETGLAS_380x501?$Desktop$&fit=wrap&wid=288&hei=384",
  },

  // DEFENSAS
  {
    idJugador: "JUG-01",
    name: "Fortea",
    position: "Defensa",
    photo:
      "https://assets.realmadrid.com/is/image/realmadrid/JESUS_FORTEA_380x501?$Desktop$&fit=wrap&wid=288&hei=384",
  },
  {
    idJugador: "JUG-02",
    name: "Melvin Ukpeigbe",
    position: "Defensa",
    photo:
      "https://assets.realmadrid.com/is/image/realmadrid/MELVIN_DB10242_380x501%20%E2%80%93%201?$Desktop$&fit=wrap&wid=288&hei=384",
  },
  {
    idJugador: "JUG-04",
    name: "Diego Aguado",
    position: "Defensa",
    photo:
      "https://assets.realmadrid.com/is/image/realmadrid/DIEGO_AGUADO_380x501?$Desktop$&fit=wrap&wid=288&hei=384",
  },
  {
    idJugador: "JUG-06",
    name: "Álvaro Lezcano",
    position: "Defensa",
    photo:
      "https://assets.realmadrid.com/is/image/realmadrid/ALVARO%20LEZCANO_JT11325_550x650?$Desktop$&fit=wrap&wid=288&hei=384",
  },
  {
    idJugador: "JUG-07",
    name: "Joan Martínez",
    position: "Defensa",
    photo:
      "https://assets.realmadrid.com/is/image/realmadrid/JOAN_MARTINEZ_380x501?$Desktop$&fit=wrap&wid=288&hei=384",
  },
  {
    idJugador: "JUG-08",
    name: "Mario Rivas",
    position: "Defensa",
    photo:
      "https://assets.realmadrid.com/is/image/realmadrid/MARIO_RIVAS_380x501?$Desktop$&fit=wrap&wid=288&hei=384",
  },
  {
    idJugador: "JUG-09",
    name: "Lamini",
    position: "Defensa",
    photo:
      "https://assets.realmadrid.com/is/image/realmadrid/LAMINI_DB10244_380x501?$Desktop$&fit=wrap&wid=288&hei=384",
  },
  {
    idJugador: "JUG-10",
    name: "Ariel Ncoghe",
    position: "Defensa",
    photo:
      "https://assets.realmadrid.com/is/image/realmadrid/ARIEL%20NKOGHE_JT11313_550x650?$Desktop$&fit=wrap&wid=288&hei=384",
  },

  // CENTROCAMPISTAS
  /*
  | Thiago Pitarch vuelve el 22/09/2026. Su JUG-13 de la temporada pasada lo
  | tiene hoy Diego Lacosta, porque la hoja renumeró. Entró por el puente con
  | JUG-54, pero la hoja lo dio de alta como JUG-51 (ver `IDS_ANTERIORES` en
  | lib/fichajes.ts): con el 54 no casaba con su fila de JUGADORES.
  */
  {
    idJugador: "JUG-51",
    name: "Thiago",
    position: "Centrocampista",
    photo:
      "https://assets.realmadrid.com/is/image/realmadrid/THIAGO_PITARCH_550x650?$Desktop$&fit=wrap&wid=288&hei=384",
  },
  {
    idJugador: "JUG-11",
    name: "Cestero",
    position: "Centrocampista",
    photo:
      "https://assets.realmadrid.com/is/image/realmadrid/JORGE_CESTERO_380x501?$Desktop$&fit=wrap&wid=288&hei=384",
  },
  {
    idJugador: "JUG-14",
    name: "M. Rezola",
    position: "Centrocampista",
    photo:
      "https://assets.realmadrid.com/is/image/realmadrid/MANEX-REZOLA_AV17806_550x650?$Desktop$&fit=wrap&wid=420",
  },
  {
    idJugador: "JUG-13",
    name: "Diego Lacosta",
    position: "Centrocampista",
    photo:
      "https://assets.realmadrid.com/is/image/realmadrid/DIEGO%20LASCOSTA_JT11305_550X650?$Desktop$&fit=wrap&wid=288&hei=384",
  },
  {
    idJugador: "JUG-15",
    name: "Roberto",
    position: "Centrocampista",
    photo:
      "https://assets.realmadrid.com/is/image/realmadrid/ROBERTO_MARTIN_380x501?$Desktop$&fit=wrap&wid=288&hei=384",
  },
  {
    idJugador: "JUG-16",
    name: "Pol Fortuny",
    position: "Centrocampista",
    photo:
      "https://assets.realmadrid.com/is/image/realmadrid/POL_FORTUNY_380x501?$Desktop$&fit=wrap&wid=288&hei=384",
  },
  {
    idJugador: "JUG-17",
    name: "Mesonero",
    position: "Centrocampista",
    photo:
      "https://assets.realmadrid.com/is/image/realmadrid/DANIEL_MESONERO_380x501?$Desktop$&fit=wrap&wid=288&hei=384",
  },
  {
    idJugador: "JUG-18",
    name: "Yáñez",
    position: "Centrocampista",
    photo:
      "https://assets.realmadrid.com/is/image/realmadrid/DANIEL_YAÑEZ_380x501?$Desktop$&fit=wrap&wid=288&hei=384",
  },
  {
    idJugador: "JUG-19",
    name: "Alexis Ciria",
    position: "Centrocampista",
    photo:
      "https://assets.realmadrid.com/is/image/realmadrid/ALEXIS-CIRIA_JT10268_380x501?$Desktop$&fit=wrap&wid=288&hei=384",
  },
  {
    idJugador: "JUG-20",
    name: "Á. Leiva",
    position: "Centrocampista",
    photo:
      "https://assets.realmadrid.com/is/image/realmadrid/ALVARO_LEIVA_380x501?$Desktop$&fit=wrap&wid=288&hei=384",
  },

  // DELANTEROS
  {
    idJugador: "JUG-22",
    name: "Rachad",
    position: "Delantero",
    photo:
      "https://assets.realmadrid.com/is/image/realmadrid/RACHAD_FETTAL_380x501?$Desktop$&fit=wrap&wid=288&hei=384",
  },
  {
    idJugador: "JUG-26",
    name: "Carvajal",
    position: "Delantero",
    photo:
      "https://assets.realmadrid.com/is/image/realmadrid/ANGEL-CARVAJAL_JT14583?$Desktop$&fit=wrap&wid=420",
  },
  // NUEVOS
// PORTEROS
{
  idJugador: "JUG-43",
  name: "Illia",
  position: "Portero",
  externo: true,
  photo:
    "https://assets.realmadrid.com/is/image/realmadrid/IILIA%20VOLOSHYN_DB10246_380x501%20%E2%80%93%201?$Desktop$&fit=wrap&wid=288&hei=384",
},
{
  idJugador: "JUG-44",
  name: "Álvaro",
  position: "Portero",
  externo: true,
  photo:
    "https://assets.realmadrid.com/is/image/realmadrid/ALVARO_GONZALEZ_380x501?$Desktop$&fit=wrap&wid=288&hei=384",
},

// DEFENSAS
{
  idJugador: "JUG-37",
  name: "Bailón",
  position: "Defensa",
  externo: true,
  photo:
    "https://assets.realmadrid.com/is/image/realmadrid/JAVIER%20BAILON_JT11321_JT11482_550X650?$Desktop$&fit=wrap&wid=288&hei=384",
},
{
  idJugador: "JUG-38",
  name: "Jime",
  position: "Defensa",
  externo: true,
  photo:
    "https://assets.realmadrid.com/is/image/realmadrid/DAVID_JIMENEZ_380x501?$Desktop$&fit=wrap&wid=288&hei=384",
},
{
  idJugador: "JUG-39",
  name: "Liberto",
  position: "Defensa",
  externo: true,
  photo:
    "https://assets.realmadrid.com/is/image/realmadrid/LIBERTO%20NAVASCUES_DB10237_380x501?$Desktop$&fit=wrap&wid=288&hei=384",
},
{
  idJugador: "JUG-40",
  name: "Aimar Gar",
  position: "Defensa",
  externo: true,
  photo: "/players/AIMAR_GARCIA.jpg",
},
{
  idJugador: "JUG-45",
  name: "Sotres",
  position: "Defensa",
  externo: true,
  photo:
    "https://assets.realmadrid.com/is/image/realmadrid/SOSTRES_380x501?$Desktop$&fit=wrap&wid=288&hei=384",
},
{
  /*
  | Fichaje del Granada, agosto de 2026. Central de origen que juega también
  | de lateral derecho, así que en la hoja va como LATERAL D. y aquí, donde
  | sólo hay cuatro líneas, como defensa.
  |
  | La foto no es de la sesión del club —todavía no ha pasado por ella—, así
  | que el respaldo apunta al recorte local en vez de a realmadrid.com; el
  | mapa de abajo lo sustituye igualmente por el de Supabase.
  |
  | 19/10/2026: era JUG-52, el ID del puente de fichajes, y la hoja lo tiene
  | como JUG-49 («Óscar Nassei»). Con el viejo, su ficha no leía sus datos de
  | la hoja ni los seguimientos de los demás, y lo que se guardaba aquí iba
  | sin nombre y no salía en el Dashboard (ver `lib/seguimiento.ts`).
  */
  idJugador: "JUG-49",
  name: "Óscar Naasei",
  position: "Defensa",
  photo: "/players/lejos/oscar-naasei.webp",
},

// CENTROCAMPISTAS
{
  idJugador: "JUG-34",
  name: "Mami",
  position: "Centrocampista",
  externo: true,
  photo:
    "https://assets.realmadrid.com/is/image/realmadrid/MANUEL_ANGEL_380x501?$Desktop$&fit=wrap&wid=288&hei=384",
},
{
  idJugador: "JUG-35",
  name: "Beto",
  position: "Centrocampista",
  externo: true,
  photo:
    "https://assets.realmadrid.com/is/image/realmadrid/diego_martinez?$Desktop$&fit=wrap&wid=288&hei=384",
},
{
  idJugador: "JUG-46",
  name: "Izan",
  position: "Centrocampista",
  photo:
    "https://assets.realmadrid.com/is/image/realmadrid/IZAN_REGUEIRA_380x501?$Desktop$&fit=wrap&wid=288&hei=384",
},
{
  /* Hugo de Llanos: la hoja JUGADORES aún no lo trae (puente en
     `lib/fichajes.ts`, JUG-55); la foto sale del recorte propio. */
  idJugador: "JUG-55",
  name: "Hugo de Llanos",
  position: "Centrocampista",
  photo: PLAYER_PHOTO_FALLBACK,
},
/* Los cinco de BeSoccer que no estaban en la hoja (26/10/2026, puente en `lib/fichajes.ts`).
   Sólo Arroyo es del Castilla: Rajado es del RMC y los otros tres, del Juvenil A. */
{ idJugador: "JUG-56", name: "D. Arroyo", position: "Portero", photo: PLAYER_PHOTO_FALLBACK },
{ idJugador: "JUG-57", name: "Jorge Rajado", position: "Delantero", photo: PLAYER_PHOTO_FALLBACK, externo: true },
{ idJugador: "JUG-58", name: "José Luis Sáez Espinosa", position: "Defensa", photo: PLAYER_PHOTO_FALLBACK, externo: true },
{ idJugador: "JUG-59", name: "F. Santamaría", position: "Delantero", photo: PLAYER_PHOTO_FALLBACK, externo: true },
{ idJugador: "JUG-60", name: "A. Pérez", position: "Delantero", photo: PLAYER_PHOTO_FALLBACK, externo: true },
{
  idJugador: "JUG-47",
  name: "Cherif",
  position: "Centrocampista",
  externo: true,
  photo:
    "https://assets.realmadrid.com/is/image/realmadrid/MOCTAR%20CHERIF_550x650?$Desktop$&fit=wrap&wid=288&hei=384",
},

// DELANTEROS
{
  idJugador: "JUG-33",
  name: "Castrelo",
  position: "Centrocampista",
  externo: true,
  photo:
    "https://assets.realmadrid.com/is/image/realmadrid/GABRIEL_CASTRELO_380x501?$Desktop$&fit=wrap&wid=288&hei=384",
},
{
  idJugador: "JUG-48",
  name: "Gabri",
  position: "Centrocampista",
  externo: true,
  photo:
    "https://assets.realmadrid.com/is/image/realmadrid/GABRIEL%20VALERO_JT11314_550x650?$Desktop$&fit=wrap&wid=288&hei=384",
},
{
  idJugador: "JUG-28",
  name: "Barroso",
  position: "Delantero",
  externo: true,
  photo:
    "https://assets.realmadrid.com/is/image/realmadrid/JAIME%20BARROSO_DB10239380x501%20%E2%80%93%201?$Desktop$&fit=wrap&wid=288&hei=384",
},
{
  idJugador: "JUG-32",
  name: "Carlos D.",
  position: "Centrocampista",
  externo: true,
  photo:
    "https://assets.realmadrid.com/is/image/realmadrid/CARLOS%20DIEZ_DB10299_380x501%20%E2%80%93%201?$Desktop$&fit=wrap&wid=288&hei=384",
},
{
  idJugador: "JUG-31",
  name: "Ginés",
  position: "Delantero",
  externo: true,
  photo:
    "https://assets.realmadrid.com/is/image/realmadrid/ALVARO_GINES_380x501?$Desktop$&fit=wrap&wid=288&hei=384",
},

{
  /* Alta del 4/9/2026. Mediocentro; ver lib/fichajes.ts. Era JUG-53, el ID
     del puente; la hoja lo tiene como JUG-50 (19/10/2026, igual que Óscar). */
  idJugador: "JUG-50",
  name: "Sergio Martínez",
  position: "Centrocampista",
  /* Vacío a propósito: el recorte del club lo pone el `map` de abajo. */
  photo: "",
},

];

/**
 * Sustituye las fotos remotas por los recortes locales. Se resuelve por
 * nombre a propósito: la hoja ha renumerado los `ID_JUGADOR` alguna vez y el
 * nombre es lo único que se mueve con la persona. Si alguien no tiene
 * recorte, se queda con su URL original.
 */
/*
| El panel de clips llega cuando se pide.
|
| Sólo se pinta dentro de la ficha de un jugador, pero arrastra el dibujo de
| carátulas y el empaquetado de imágenes, y eso viajaba en la primera carga de
| la pantalla aunque no se abriera a nadie.
*/
const ClipsDelJugador = dynamic(
  () =>
    import("@/components/coding/ClipsDelJugador").then(
      (modulo) => modulo.ClipsDelJugador,
    ),
  { ssr: false },
);

const players: Player[] = PLAYERS_BASE.filter(
  /* Esta lista está escrita a mano y no pasaba por el filtro de ocultos: los
     que se retiran de la plantilla seguían saliendo sólo aquí. */
  (player) => !isHiddenPlayer(player.name),
).map((player) => ({
  ...player,
  photo: getPlayerImage(player.name, "lejos") ?? player.photo,
  photoFace:
    getPlayerImage(player.name, "cerca") ??
    getPlayerImage(player.name, "lejos") ??
    player.photo,
}));

/* ------------------------------------------------------------------ */
/*  UTILIDADES                                                         */
/* ------------------------------------------------------------------ */

function normalize(text = "") {
  return text
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function parseCSV(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const next = text[i + 1];

    if (char === '"') {
      if (inQuotes && next === '"') {
        value += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      row.push(value.trim());
      value = "";
    } else if ((char === "\n" || char === "\r") && !inQuotes) {
      if (value || row.length) {
        row.push(value.trim());
        rows.push(row);
        row = [];
        value = "";
      }

      if (char === "\r" && next === "\n") {
        i++;
      }
    } else {
      value += char;
    }
  }

  if (value || row.length) {
    row.push(value.trim());
    rows.push(row);
  }

  const headers = rows[0] || [];

  return rows.slice(1).map((r) =>
    headers.reduce((obj: Record<string, string>, h, i) => {
      obj[String(h ?? "").trim()] = String(r[i] ?? "").trim();
      return obj;
    }, {}),
  );
}

/**
 * Relee una hoja publicada como CSV para verificar un guardado.
 *
 * Google sirve estos CSV cacheados varios minutos, así que el contenido puede
 * ir por detrás de lo que se acaba de escribir. Solo vale para comprobar qué
 * columnas existen —la fila de cabeceras sí es fiable—, por eso quien lo use
 * tiene que pedir la verificación con `soloColumnas`.
 *
 * Si la fila concreta todavía no aparece se devuelve la primera, que trae las
 * mismas claves: así una creación reciente no se confunde con un fallo.
 */
async function releerCsvPublicado(
  url: string,
  campoId: string,
  valorId: string,
): Promise<Record<string, string> | null> {
  const respuesta = await fetch(url, { cache: "no-store" });

  if (!respuesta.ok) return null;

  const filas = parseCSV(await respuesta.text()) as Record<string, string>[];

  if (!filas.length) return null;

  return (
    filas.find((fila) => String(fila[campoId]) === String(valorId)) ??
    filas[0] ??
    null
  );
}

/* Drive y YouTube necesitan la variante /preview o /embed para incrustarse. */
function embedUrl(url = "") {
  const clean = String(url ?? "").trim();

  if (!clean) return "";

  const drive = clean.match(/drive\.google\.com\/file\/d\/([^/?]+)/);

  if (drive) return `https://drive.google.com/file/d/${drive[1]}/preview`;

  const youtube = clean.match(
    /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/))([\w-]{6,})/,
  );

  if (youtube) return `https://www.youtube.com/embed/${youtube[1]}`;

  return clean.replace("/view", "/preview");
}

function parseDate(value = "") {
  if (!value) return null;

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * La fecha de la hoja, lista para un <input type="date">.
 *
 * Antes era `FECHA.split("T")[0]`: si la hoja manda la fecha como ISO en UTC
 * (medianoche de Madrid = 22:00 del día anterior en UTC), el corte se quedaba
 * con el día de antes, y cada vez que se editaba y guardaba el registro
 * retrocedía un día. Con hora, se lee como instante y se toma el día local;
 * una "yyyy-mm-dd" pelada ya es el día y se deja tal cual.
 */
function fechaParaInput(value?: string) {
  if (!value) return "";

  if (/^d{4}-d{2}-d{2}$/.test(value)) return value;

  if (value.includes("T")) {
    const fecha = new Date(value);

    if (!Number.isNaN(fecha.getTime())) {
      const mes = String(fecha.getMonth() + 1).padStart(2, "0");
      const dia = String(fecha.getDate()).padStart(2, "0");

      return `${fecha.getFullYear()}-${mes}-${dia}`;
    }
  }

  return value.split("T")[0];
}

function formatDate(value = "") {
  const date = parseDate(value);

  if (!date) return value || "Sin fecha";

  return date.toLocaleDateString("es-ES", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function relativeFrom(date: Date | null) {
  if (!date) return "";

  const days = Math.round((Date.now() - date.getTime()) / 86400000);

  if (days < 0) return "programado";
  if (days === 0) return "hoy";
  if (days === 1) return "ayer";
  if (days < 30) return `hace ${days} días`;
  if (days < 60) return "hace 1 mes";

  return `hace ${Math.round(days / 30)} meses`;
}

/* Media de las competencias puntuadas (las que están a 0 no cuentan). */
function averageScore(player: Player) {
  const values = METRICS.map((m) => Number(player[m.key] || 0)).filter(
    (v) => v > 0,
  );

  if (!values.length) return 0;

  /* Todas las competencias en 5 es el valor por defecto de la hoja, no una
     valoración: el jugador cuenta como «sin valorar» (ni chapa ni media). */
  if (values.length === METRICS.length && values.every((v) => v === 5)) return 0;

  return values.reduce((a, b) => a + b, 0) / values.length;
}

/**
 * Color de la puntuación. Devuelve variables CSS para que la escala siga al
 * tema: los tonos del modo noche se apagan sobre el blanco del modo día.
 * Para atributos SVG hay que usar `scoreColorHex`, que no resuelve `var()`.
 */
function scoreColor(score: number) {
  if (score >= 8) return "var(--rmcf-rate-good)";
  if (score >= 6.5) return "var(--rmcf-gold-ink)";
  if (score >= 5) return "var(--rmcf-rate-mid)";

  return "var(--rmcf-rate-low)";
}

/** La misma escala en hexadecimal, para `fill` y `stroke` de SVG. */
function scoreColorHex(score: number) {
  if (score >= 8) return "#4ADE80";
  if (score >= 6.5) return GOLD;
  if (score >= 5) return "#FBBF24";

  return "#F87171";
}

/* ------------------------------------------------------------------ */
/*  PIEZAS DE UI                                                       */
/* ------------------------------------------------------------------ */

function StatTile({
  icon: Icon,
  label,
  value,
  hint,
  children,
}: {
  icon: typeof Users;
  label: string;
  value: string | number;
  hint?: string;
  /** Lo que va debajo de la cifra (la leyenda de colores, 07/11/2026). */
  children?: React.ReactNode;
}) {
  /* 17/12/2026 (estilo visual común, los tres jueces): la forma del Heroe del kit: rótulo en versalitas
     mono, cifra grande en Geist Mono y la base (`hint`) al ⓘ. `icon` queda por compatibilidad. */
  void Icon;
  return (
    <div className="relative flex min-w-0 flex-col gap-1.5 rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-4">
      <div className="flex min-w-0 items-center gap-1">
        {/* 27/12/2026: dos líneas como mucho, sin cortar con «…» a 390 px. */}
        <span className="line-clamp-2 min-w-0 break-words font-mono text-[10px] font-bold uppercase leading-tight tracking-[0.1em] text-white/55 sm:tracking-[0.2em]">{label}</span>
        {hint && <InfoTip etiqueta={`Cómo se lee: ${label}`}>{hint}</InfoTip>}
      </div>

      <p className="font-mono text-4xl font-bold leading-none tabular-nums tracking-tight text-white">{value}</p>

      {children}
    </div>
  );
}

function ScoreRing({ value, size = 56 }: { value: number; size?: number }) {
  const clamped = Math.max(0, Math.min(10, value));
  const pct = (clamped / 10) * 100;
  const color = scoreColor(clamped);
  const ringColor = scoreColorHex(clamped);

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox="0 0 36 36" className="h-full w-full -rotate-90">
        <circle
          cx="18"
          cy="18"
          r="15.9155"
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="3"
        />

        <circle
          cx="18"
          cy="18"
          r="15.9155"
          fill="none"
          stroke={ringColor}
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={`${pct} ${100 - pct}`}
        />
      </svg>

      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-sm font-semibold tabular-nums" style={{ color }}>
          {clamped ? coma(clamped) : "—"}
        </span>
      </div>
    </div>
  );
}

/*
|--------------------------------------------------------------------------
| LO QUE SABE BESOCCER DE UN JUGADOR NUESTRO
|--------------------------------------------------------------------------
| El enlace a su ficha y su historial por temporadas. Sale de
| `castilla:besoccer`, que escribe `scripts/castilla-besoccer.mjs` cruzando
| nuestra hoja con la plantilla del Castilla en BeSoccer.
|
| Es un bloque **discreto a propósito**: lo que manda en esta pantalla es el
| análisis del cuerpo técnico, y esto es contexto. Por eso va al final, sin
| color y con la letra pequeña, y desaparece del todo cuando el jugador no
| está en BeSoccer —un juvenil que sube a entrenar— en vez de dejar un panel
| vacío diciendo que no hay nada.
*/
function BesoccerPanel({ jugador }: { jugador: JugadorBesoccer | null }) {
  if (!jugador) return null;

  const destacada = temporadaDestacada(jugador.temporadas);

  return (
    <Panel title="BeSoccer" icon={ExternalLink}>
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-sm text-white/70">{jugador.nombre}</p>

            <p className="text-[11px] text-white/30">
              {jugador.puesto}
              {destacada ? ` · ${destacada.temporada}` : ""}
            </p>
          </div>

          <a
            href={jugador.ficha}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1.5 text-[11px] text-white/50 transition hover:border-[#C8A96B]/40 hover:text-[#C8A96B]"
          >
            Ver ficha
            <ExternalLink size={12} />
          </a>
        </div>

        {destacada && (
          <>
            {/*
              Los números de la temporada que dice algo: en agosto la actual
              está a cero y lo que cuenta de alguien es la anterior.
            */}
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { rotulo: "Partidos", valor: destacada.partidos },
                { rotulo: "Titular", valor: destacada.titular },
                { rotulo: "Minutos", valor: destacada.minutos },
                jugador.portero
                  ? { rotulo: "Encajados", valor: destacada.encajados ?? 0 }
                  : { rotulo: "Goles", valor: destacada.goles ?? 0 },
              ].map((dato) => (
                <div
                  key={dato.rotulo}
                  className="rounded-lg border border-white/5 bg-white/[0.02] px-3 py-2"
                >
                  <p className="text-[10px] uppercase tracking-[0.16em] text-white/30">
                    {dato.rotulo}
                  </p>

                  <p className="mt-0.5 text-base font-semibold tabular-nums text-white/80">
                    {dato.valor}
                  </p>
                </div>
              ))}
            </div>

            {destacada.partidos > 0 && (
              <p className="text-[11px] text-white/30">
                {minutosPorPartido(destacada).toFixed(0)} minutos por partido
                {jugador.portero
                  ? destacada.penaltisParados
                    ? ` · ${destacada.penaltisParados} penalti${destacada.penaltisParados === 1 ? "" : "s"} parado${destacada.penaltisParados === 1 ? "" : "s"}`
                    : ""
                  : destacada.asistencias
                    ? ` · ${destacada.asistencias} asistencia${destacada.asistencias === 1 ? "" : "s"}`
                    : ""}
                {destacada.amarillas || destacada.rojas
                  ? ` · ${destacada.amarillas} amarilla${destacada.amarillas === 1 ? "" : "s"}${destacada.rojas ? ` y ${destacada.rojas} roja${destacada.rojas === 1 ? "" : "s"}` : ""}`
                  : ""}
              </p>
            )}
          </>
        )}

        {jugador.temporadas.length > 1 && (
          <details className="group">
            <summary className="cursor-pointer list-none text-[11px] text-white/30 transition hover:text-white/60">
              Trayectoria · {jugador.temporadas.length} temporadas
            </summary>

            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[420px] text-left text-[11px]">
                <thead className="text-[10px] uppercase tracking-wide text-white/25">
                  <tr>
                    <th className="py-1.5 pr-3 font-medium">Temporada</th>
                    <th className="py-1.5 pr-3 font-medium">Club</th>
                    <th className="py-1.5 px-2 text-right font-medium">PJ</th>
                    <th className="py-1.5 px-2 text-right font-medium">Min.</th>
                    <th className="py-1.5 pl-2 text-right font-medium">
                      {jugador.portero ? "Enc." : "Goles"}
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-white/5">
                  {jugador.temporadas.map((una) => (
                    <tr key={una.temporada} className="text-white/55">
                      <td className="py-1.5 pr-3 tabular-nums">{una.temporada}</td>

                      <td className="py-1.5 pr-3">
                        <span className="flex min-w-0 items-center gap-1.5">
                          {una.escudos[0] ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              src={una.escudos[0]}
                              alt=""
                              className="h-3.5 w-3.5 shrink-0 rounded-sm object-contain"
                            />
                          ) : null}

                          <span className="truncate">
                            {una.equipos.join(" · ") || "—"}
                          </span>
                        </span>
                      </td>

                      <td className="py-1.5 px-2 text-right tabular-nums">
                        {una.partidos}
                      </td>

                      <td className="py-1.5 px-2 text-right tabular-nums">
                        {una.minutos}
                      </td>

                      <td className="py-1.5 pl-2 text-right tabular-nums">
                        {jugador.portero ? (una.encajados ?? 0) : (una.goles ?? 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        )}
      </div>
    </Panel>
  );
}

function Panel({
  title,
  icon: Icon,
  count,
  action,
  children,
  className = "",
}: {
  title: string;
  icon?: typeof Users;
  count?: string | number;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.025] ${className}`}
    >
      <div className="flex min-w-0 items-center justify-between gap-3 border-b border-white/10 bg-white/[0.025] px-4 py-3">
        <h3 className="flex min-w-0 items-center gap-2 truncate text-[11px] font-semibold uppercase tracking-[0.25em] text-[#C8A96B]">
          {Icon && <Icon size={13} className="shrink-0" />}
          <span className="truncate">{title}</span>
        </h3>

        <div className="flex shrink-0 items-center gap-3">
          {count !== undefined && (
            <span className="text-xs tabular-nums text-white/30">{count}</span>
          )}
          {action}
        </div>
      </div>

      <div className="min-w-0 p-4">{children}</div>
    </section>
  );
}

function EmptyState({
  icon: Icon,
  title,
  hint,
  action,
}: {
  icon: typeof Users;
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-white/10 bg-white/[0.02] px-6 py-12 text-center">
      <Icon size={26} className="text-white/20" />

      <p className="text-sm text-white/50">{title}</p>

      {hint && <p className="max-w-sm text-xs text-white/30">{hint}</p>}

      {action}
    </div>
  );
}

function GoldButton({
  onClick,
  children,
  icon: Icon,
  disabled,
  className = "",
}: {
  onClick?: () => void;
  children: ReactNode;
  icon?: typeof Users;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-3.5 py-2 text-xs font-medium text-[#C8A96B] transition hover:bg-[#C8A96B]/20 disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
    >
      {Icon && <Icon size={14} className="shrink-0" />}
      {children}
    </button>
  );
}

function IconButton({
  onClick,
  label,
  icon: Icon,
  tone = "neutral",
}: {
  onClick: () => void;
  label: string;
  icon: typeof Users;
  tone?: "neutral" | "danger";
}) {
  return (
    <button
      onClick={onClick}
      title={label}
      aria-label={label}
      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition ${
        tone === "danger"
          ? "border-white/10 text-white/40 hover:border-red-400/50 hover:bg-red-500/10 hover:text-red-300"
          : "border-white/10 text-white/40 hover:border-[#C8A96B]/50 hover:bg-[#C8A96B]/10 hover:text-[#C8A96B]"
      }`}
    >
      <Icon size={13} />
    </button>
  );
}

function Chip({
  children,
  tone = "muted",
}: {
  children: ReactNode;
  tone?: "muted" | "gold";
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] uppercase tracking-wider ${
        tone === "gold"
          ? "border border-[#C8A96B]/30 bg-[#C8A96B]/10 text-[#C8A96B]"
          : "border border-white/10 bg-white/5 text-white/50"
      }`}
    >
      {children}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/*  FORMULARIOS                                                        */
/* ------------------------------------------------------------------ */

const FIELD_CLASS =
  "w-full rounded-xl border border-white/10 bg-[#0B0F14] px-4 py-3 text-sm text-white placeholder-white/25 outline-none transition hover:border-white/20 focus:border-[#C8A96B] focus:ring-2 focus:ring-[#C8A96B]/20";

function Field({
  label,
  children,
  hint,
  className = "",
}: {
  label: string;
  children: ReactNode;
  hint?: string;
  className?: string;
}) {
  return (
    <div className={`min-w-0 space-y-2 ${className}`}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[10px] font-semibold uppercase tracking-[0.25em] text-white/40">
          {label}
        </span>

        {hint && <span className="text-[10px] text-white/25">{hint}</span>}
      </div>

      {children}
    </div>
  );
}

/**
 * El cartel de «tenías esto sin guardar».
 *
 * Sale arriba del formulario cuando una visita anterior dejó texto escrito que
 * nunca llegó a la hoja. **No se aplica solo**: entre medias se puede haber
 * editado el mismo registro desde otro sitio, y meter texto viejo sin
 * preguntar cambiaría una pérdida silenciosa por otra.
 */
function AvisoBorrador({
  fecha,
  onRecuperar,
  onDescartar,
}: {
  fecha: string;
  onRecuperar: () => void;
  onDescartar: () => void;
}) {
  const cuando = (() => {
    const momento = new Date(fecha);

    if (Number.isNaN(momento.getTime())) return null;

    return momento.toLocaleString("es-ES", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  })();

  return (
    <div className="mb-5 flex flex-wrap items-center gap-3 rounded-2xl border border-[#C8A96B]/30 bg-[#C8A96B]/[0.08] px-4 py-3">
      <RotateCcw size={16} className="shrink-0 text-[#C8A96B]" />

      <p className="min-w-0 flex-1 text-[12px] leading-relaxed text-white/70">
        Quedó texto escrito sin guardar
        {cuando ? ` el ${cuando}` : ""}. Está aquí, en este navegador.
      </p>

      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={onRecuperar}
          className="rounded-lg bg-[#C8A96B] px-3 py-1.5 text-[12px] font-medium text-black transition hover:bg-[#d8bd82]"
        >
          Recuperarlo
        </button>

        <button
          type="button"
          onClick={onDescartar}
          className="rounded-lg border border-white/10 px-3 py-1.5 text-[12px] text-white/55 transition hover:border-white/30 hover:text-white"
        >
          Descartar
        </button>
      </div>
    </div>
  );
}

/**
 * El modal de los cuatro formularios de la ficha.
 *
 * Tiene dos formas, según si lo que hay dentro **ya tiene sitio en la hoja**:
 *
 *   · **Editando** (`auto`): se escribe solo mientras se teclea. El botón de
 *     guardar pasa a ser «Hecho» —consolida y comprueba que la hoja se ha
 *     quedado con todo— y «Cancelar» pasa a «Deshacer», que ya no es «no
 *     guardar» —lo escrito ya está fuera— sino volver a como estaba al abrir.
 *   · **Dando de alta** (sin `auto`): no se puede autoguardar, porque cada
 *     pausa crearía una fila nueva en la hoja. El botón sigue siendo «Guardar»
 *     y lo que protege el texto es el borrador de `useBorradorLocal`, así que
 *     cerrar sin querer ya no se lleva nada.
 */
function FormModal({
  title,
  subtitle,
  onClose,
  onSubmit,
  submitLabel,
  saving,
  children,
  maxWidth = "max-w-3xl",
  auto,
  onDeshacer,
  aviso,
}: {
  title: string;
  subtitle?: ReactNode;
  onClose: () => void;
  onSubmit: () => void;
  submitLabel: string;
  saving: boolean;
  children: ReactNode;
  maxWidth?: string;
  /** Presente cuando el registro ya existe y se escribe solo. */
  auto?: AutoSaveResult<unknown> | null;
  onDeshacer?: () => void;
  aviso?: ReactNode;
}) {
  return (
    <div
      className="modal-veil fixed inset-0 z-[999999] flex items-center justify-center p-3 backdrop-blur-sm sm:p-6"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[92dvh] w-full ${maxWidth} min-w-0 flex-col overflow-hidden rounded-3xl border border-white/10 bg-[#11161D] shadow-2xl`}
      >
        <div className="flex min-w-0 shrink-0 items-center justify-between gap-4 border-b border-white/10 px-5 py-4">
          <div className="min-w-0">
            <h3 className="truncate text-lg font-semibold text-white">
              {title}
            </h3>

            {subtitle && (
              <p className="mt-0.5 truncate text-xs text-white/40">{subtitle}</p>
            )}
          </div>

          {/* Sin botón de guardar, esto es lo único que dice si está a salvo. */}
          {auto && (
            <AutoSaveStatus
              estado={auto.status}
              guardadoEn={auto.lastSavedAt}
              className="ml-auto shrink-0"
            />
          )}

          <button
            onClick={onClose}
            aria-label="Cerrar"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/50 transition hover:bg-white/10 hover:text-white"
          >
            <X size={16} />
          </button>
        </div>

        <div className="min-w-0 flex-1 overflow-y-auto px-5 py-5">
          {aviso}

          {children}
        </div>

        <div className="flex shrink-0 items-center gap-3 border-t border-white/10 px-5 py-4">
          {auto && (
            <p className="mr-auto hidden text-[11px] text-white/35 sm:block">
              Se guarda solo mientras escribes.
            </p>
          )}

          <button
            onClick={auto && onDeshacer ? onDeshacer : onClose}
            className={`rounded-xl border border-white/10 px-4 py-2.5 text-sm text-white/60 transition hover:border-white/30 hover:text-white ${auto ? "" : "ml-auto"}`}
          >
            {auto ? "Deshacer" : "Cancelar"}
          </button>

          <button
            onClick={onSubmit}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-[#C8A96B] px-5 py-2.5 text-sm font-medium text-black transition hover:bg-[#d8bd82] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving && <Loader2 size={14} className="animate-spin" />}
            {saving ? "Guardando..." : auto ? "Hecho" : submitLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/** ¿Tiene contenido de verdad? (lo vacío o el texto por defecto no cuentan). */
function hayTexto(text?: unknown) {
  const clean = String(text ?? "").trim();

  return Boolean(clean) && clean !== DEFAULT_CON_BALON && clean !== DEFAULT_SIN_BALON && clean !== DEFAULT_MENTAL;
}

/* Texto largo del perfil / informe. Lo vacío no se pinta (07/11/2026): quien lo usa ya no pone el panel. */
function ProfileText({ text }: { text?: string }) {
  /* String(): un fichaje del puente puede traer un número o nada en vez de texto (30/10/2026). */
  const clean = String(text ?? "").trim();

  const empty =
    !clean ||
    clean === DEFAULT_CON_BALON ||
    clean === DEFAULT_SIN_BALON ||
    clean === DEFAULT_MENTAL;

  if (empty) return null;

  return (
    <p className="whitespace-pre-line text-sm leading-relaxed text-white/70">
      {clean}
    </p>
  );
}

const REJILLA =
  "grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6";

/**
 * Las tarjetas de jugador, con el Castilla primero y, debajo, un subtítulo
 * «De otros equipos» con los que no son de la plantilla: antes iban
 * mezclados y sólo los distinguía una etiqueta pequeña sobre la foto.
 */
function RejillaJugadores({
  jugadores,
  onSelect,
  lista = false,
  rinde,
  onRegistrar,
}: {
  jugadores: MergedPlayer[];
  onSelect: (player: MergedPlayer) => void;
  /** Abre su ficha con «Nuevo seguimiento» ya puesto (27/11/2026, ronda 9). */
  onRegistrar?: (player: MergedPlayer) => void;
  /** Vista en lista compacta (la del móvil por defecto, 07/11/2026); «auto», según el ancho. */
  lista?: boolean | "auto";
  /** Nota de los 3 últimos y % de minutos, por ID (Valoraciones). */
  rinde?: Map<string, Rinde>;
}) {
  const propios = jugadores.filter((p) => !p.externo);
  const externos = jugadores.filter((p) => p.externo);

  /* Por defecto sólo los del Castilla (27/10/2026): los del RMC y el Juvenil
     que han ido convocados, a un clic. */
  const [verExternos, setVerExternos] = useState(false);
  const muestraExternos = verExternos || propios.length === 0;

  /* 17/11/2026 (ronda 19): sin elección guardada («auto»), las dos vistas
     van en el HTML y manda el ancho por CSS: lista en el móvil, fichas en el
     resto. Antes el resaltado del selector y la vista se decidían por
     separado y en escritorio llegaba a marcarse «Lista» con fichas. */
  const pinta = (grupo: MergedPlayer[], primeros: boolean): ReactNode =>
    lista === "auto" ? (
      <>
        <div className="sm:hidden">{pintaUna(grupo, primeros, true)}</div>
        <div className="hidden sm:block">{pintaUna(grupo, primeros, false)}</div>
      </>
    ) : (
      pintaUna(grupo, primeros, lista)
    );

  const pintaUna = (grupo: MergedPlayer[], primeros: boolean, enLista: boolean) =>
    enLista ? (
      <div className="grid min-w-0 gap-2 md:grid-cols-2">
        {grupo.map((player) => (
          <FilaListaJugador key={player.idJugador} player={player} onSelect={onSelect} onRegistrar={onRegistrar} rinde={rinde?.get(player.idJugador)} />
        ))}
      </div>
    ) : (
      <div className={REJILLA}>
        {grupo.map((player, i) => (
          <PlayerCard key={player.idJugador} player={player} onSelect={onSelect} onRegistrar={onRegistrar} prioridad={primeros && i < 8} rinde={rinde?.get(player.idJugador)} />
        ))}
      </div>
    );

  return (
    <div className="space-y-5">
      {propios.length > 0 && pinta(propios, true)}

      {externos.length > 0 && !muestraExternos && (
        <button
          type="button"
          onClick={() => setVerExternos(true)}
          className="text-[11px] font-semibold uppercase tracking-[0.2em] text-white/45 underline decoration-white/20 underline-offset-4 hover:text-[#F7D98B]"
        >
          Ver los de otros equipos (RMC, Juvenil) · {externos.length}
        </button>
      )}

      {externos.length > 0 && muestraExternos && (
        <div>
          {propios.length > 0 && (
            <button
              type="button"
              onClick={() => setVerExternos(false)}
              className="mb-3 text-[11px] font-semibold uppercase tracking-[0.2em] text-white/45 hover:text-[#F7D98B]"
            >
              De otros equipos · {externos.length} · ocultar
            </button>
          )}

          {pinta(externos, false)}
        </div>
      )}
    </div>
  );
}

/* Fichas o lista (07/11/2026): en el móvil arranca en lista, porque recorrer
   22 fichas de foto a dos columnas eran once pantallas. La elección se recuerda
   en el aparato; mientras no se elige, manda el ancho. */
const CLAVE_VISTA = "rmcf:individual:vista";
const MOVIL = "(max-width: 639px)";
const avisosVista = new Set<() => void>();
function suscribeVista(aviso: () => void) {
  avisosVista.add(aviso);
  const mq = typeof window !== "undefined" ? window.matchMedia(MOVIL) : null;
  mq?.addEventListener("change", aviso);
  return () => {
    avisosVista.delete(aviso);
    mq?.removeEventListener("change", aviso);
  };
}
function leeVista(): "fichas" | "lista" | "auto" {
  try {
    const v = localStorage.getItem(CLAVE_VISTA);
    if (v === "fichas" || v === "lista") return v;
  } catch {
    /* sin almacenamiento */
  }
  /* 20/11/2026 (ronda 7, análisis): sin elección, la lista en todos los
     anchos —abría con 22 fotos grandes—; las fichas, a un toque. */
  return "lista";
}
function guardaVista(v: "fichas" | "lista") {
  try {
    localStorage.setItem(CLAVE_VISTA, v);
  } catch {
    /* sin almacenamiento */
  }
  avisosVista.forEach((a) => a());
}
function useVistaPlantilla() {
  return useSyncExternalStore(suscribeVista, leeVista, () => "lista" as const);
}

/* La hora de abrir la pantalla, una vez (no en cada render: regla de pureza). */
const ABIERTA_EN = Date.now();

/** Medianoche de hoy y fin de hoy, al abrir la pantalla. */
const HOY_INICIO = (() => {
  const d = new Date(ABIERTA_EN);

  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
})();
const HOY_FIN = HOY_INICIO + 86_400_000 - 1;
/* «AAAA-MM-DD» de hoy, como lo lee `partidosDeLiga` (el mismo corte que el Dashboard de plantilla). */
const HOY_ISO = new Date(ABIERTA_EN).toISOString().slice(0, 10);

/*
| Días desde su último seguimiento (null si no tiene ninguno). 10/11/2026:
| por días de calendario, como /calendar, y nunca negativo: un registro
| fechado mañana salía «hace -1 días». Lo futuro ya no es «último» (ver
| `programado`).
*/
function diasDesdeSeguimiento(player: MergedPlayer) {
  if (!player.lastSession) return null;

  const l = player.lastSession;
  const dia = new Date(l.getFullYear(), l.getMonth(), l.getDate()).getTime();

  return Math.max(0, Math.round((HOY_INICIO - dia) / 86_400_000));
}

/** «hoy», «ayer», «hace 9 días»: los días de `diasDesdeSeguimiento`, para que la foto, la cabecera y la tarjeta digan lo mismo (06/12/2026, expertos r2). */
function haceSeguimiento(player: MergedPlayer) {
  const d = diasDesdeSeguimiento(player);
  if (d === null) return "";
  if (d === 0) return "hoy";
  if (d === 1) return "ayer";
  if (d < 30) return `hace ${d} días`;
  return d < 60 ? "hace 1 mes" : `hace ${Math.round(d / 30)} meses`;
}

const diaMes = (d: Date) => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;

/** Del Castilla, de campo y más de 14 días sin registro (la regla del aviso de arriba). */
function estaSinSeguir(player: MergedPlayer) {
  const dias = diasDesdeSeguimiento(player);
  return !player.externo && !esPortero(player.linea) && player.sessions !== null && (dias === null || dias > DIAS_SIN_SEGUIMIENTO);
}

/*
| CÓMO ESTÁ EN EL CAMPO (16/11/2026, ronda 18): la primera vista tenía que
| decir cómo está cada uno, no sólo la foto y los días sin seguimiento. Dos
| datos que ya viven en Valoraciones: la nota media de sus tres últimos
| partidos con nota y sus minutos sobre los posibles de los partidos que hay
| en Valoraciones (90′ por partido). Sin partidos, no se pinta.
*/
type Rinde = {
  ultimas3: number | null;
  nUltimas: number;
  nNotas: number;
  minutos: number;
  posibles: number;
  /** 07/12/2026: «Wyscout pendiente» si jugó el último partido y a esa fuente aún le falta (lib/fuentes-al-dia.ts). */
  pendiente?: { fuentes: string; partido: string };
};

/*
| A QUIÉN ATENDER, EN UN GRÁFICO (20/11/2026, ronda 7, análisis y
| marketing): cada jugador de campo del Castilla con ficha de scout, por días
| desde su último seguimiento (eje horizontal) y su nota del scout
| (vertical). La franja de la derecha, pasados los 14 días, es «a atender»;
| el titular dice cuántos caen ahí y quién es el mejor valorado de ellos.
| Quien no tiene ficha de scout no tiene altura: no sale en el gráfico, sí
| en la lista de al lado.
*/
function MapaAtender({
  filas,
  tope,
  onSelect,
}: {
  filas: { jugador: MergedPlayer; dias: number | null }[];
  tope: number;
  onSelect: (player: MergedPlayer) => void;
}) {
  /* Nombres (04/12/2026): Destacados = los de la franja «a atender» (como antes); Todos = también el resto, donde quepan; Ninguno. */
  /* 14/12/2026 (2.ª vuelta, análisis y marketing: «Roberto» y los «41 d» seguían
     pegados a los puntos): sin nombres fijos por defecto; el nombre sale al
     pasar el ratón o tocar el punto, y las chips de debajo hacen de leyenda. */
  /* 27/12/2026 (análisis y fútbol: «abre en “Ninguno” y son puntos sin nombre»): abre en «Destacados», con
     4 nombres como mucho (el mejor valorado a atender, los dos con más días y el peor valorado), sin pisarse. */
  const [modoRot, setModoRot] = useState<ModoRotulos>("destacados");
  const [encima, setEncima] = useState<string | null>(null);
  const puntos = filas.filter((f) => f.jugador.score > 0);
  if (puntos.length < 3) return null;

  const W = 320;
  /* 27/12/2026 (marketing: «los ejes no dicen qué miden»): margen para el nombre de cada eje. */
  const H = 192;
  const M = { l: 36, r: 10, t: 10, b: 38 };
  const notas = puntos.map((f) => f.jugador.score);
  const yMin = Math.max(0, Math.floor(Math.min(...notas) - 0.5));
  const yMax = Math.min(10, Math.ceil(Math.max(...notas) + 0.5));
  /*
  | 07/12/2026 (análisis, 2.ª ronda): un solo jugador a 72 días estiraba la
  | escala y apretaba a los demás. El eje se corta en 40 días: lo de más allá
  | va pegado al borde, tras la marca de corte, con sus días escritos.
  */
  const CORTE = 40;
  const cortado = tope > CORTE;
  const ejeTope = cortado ? CORTE + 5 : tope;
  const enEje = (d: number | null) => (d === null || (cortado && d > CORTE) ? ejeTope : Math.min(d, ejeTope));
  const x = (d: number | null) => M.l + (enEje(d) / ejeTope) * (W - M.l - M.r);
  const y = (n: number) => M.t + (1 - (n - yMin) / (yMax - yMin || 1)) * (H - M.t - M.b);
  const xRaya = x(DIAS_SIN_SEGUIMIENTO);
  const pasa = (d: number | null) => d === null || d > DIAS_SIN_SEGUIMIENTO;

  const atender = puntos.filter((f) => pasa(f.dias)).sort((a, b) => b.jugador.score - a.jugador.score);
  /** Los de la lista de al lado (con o sin ficha de scout) que pasan de 14 días. */
  const totalAtender = filas.filter((f) => pasa(f.dias)).length;
  const mejor = atender[0];
  const titular =
    atender.length === 0
      ? `Ninguno con ficha de scout pasa de ${DIAS_SIN_SEGUIMIENTO} días sin seguimiento`
      : /* 07/12/2026 (análisis): el mejor de ESOS, no de la plantilla (Cestero 7,4 y Fortuny 7,2 no están entre ellos). */
        /* 14/12/2026 (2.ª vuelta, análisis): la base del bloque en su título. */
        `${puntos.length} de campo con ficha de scout: ${atender.length} a atender; de ${atender.length === 1 ? "él" : `los ${atender.length}`}, el mejor valorado es ${nombreVisible(mejor.jugador.name)} (${coma(mejor.jugador.score)})`;
  /* La conclusión en una línea: los buenos (scout 7 o más) que llevan más de 14 días sin seguir. */
  const buenosSinSeguir = atender.filter((f) => f.jugador.score >= 7);
  const conclusion = buenosSinSeguir.length
    ? `${buenosSinSeguir.length === 1 ? "1 jugador" : `${buenosSinSeguir.length} jugadores`} con nota del scout de 7,0 o más y más de ${DIAS_SIN_SEGUIMIENTO} días sin seguir: ${buenosSinSeguir.map((f) => nombreVisible(f.jugador.name)).join(", ")}.`
    : "";

  /* 27/11/2026 (fútbol, ronda 9): dos jugadores en el mismo punto (Izan
     Regueira y Rachad) salían montados. Los que caen a menos de un punto de
     distancia van en un solo rótulo, «Izan Regueira · Rachad». */
  const grupos = [...atender]
    .sort((a, b) => y(a.jugador.score) - y(b.jugador.score))
    .reduce<{ f: (typeof atender)[number]; nombres: string[] }[]>((acc, f) => {
      const junto = acc.find(
        (g) => Math.abs(x(g.f.dias) - x(f.dias)) < 12 && Math.abs(y(g.f.jugador.score) - y(f.jugador.score)) < 8,
      );
      if (junto) {
        junto.nombres.push(nombreVisible(f.jugador.name));
        return acc;
      }
      return [...acc, { f, nombres: [nombreVisible(f.jugador.name)] }];
    }, []);
  /* Rótulos sólo de los que hay que atender, sin pisarse: de arriba abajo, 11 unidades como mínimo entre uno y otro. */
  /* 28/11/2026 (análisis y marketing, estilo): seguían rozándose (Óscar Naasei
     sobre Izan Regueira · Rachad). Ahora van en una columna dentro de la
     franja, a 13 unidades como mínimo, y con una guía hasta su punto. */
  const columna = Math.max(xRaya + 6, Math.min(xRaya + 34, W - M.r - 130));
  /* 10/12/2026 (los jueces: aún se pisaban): en el gráfico, el nombre fijo
     sólo de los 5 mejor valorados de la franja; todos, con su nota y sus
     días, en la lista de debajo, que abre la ficha. */
  const conRotulo = (() => {
    const porNota = [...grupos].sort((a, b) => b.f.jugador.score - a.f.jugador.score);
    const porDias = [...grupos].sort((a, b) => (b.f.dias ?? 9999) - (a.f.dias ?? 9999));
    const elegidos: typeof grupos = [];
    for (const g of [porNota[0], porDias[0], porDias[1], porNota[porNota.length - 1]]) if (g && !elegidos.includes(g)) elegidos.push(g);
    return elegidos.slice(0, 4);
  })();
  /* 14/12/2026 (análisis y marketing: «Roberto» pisaba «41 d»): las cifras de
     días de los puntos tras el corte también ocupan sitio. */
  const cajasDias = cortado
    ? puntos
        .filter((f) => f.dias !== null && f.dias > CORTE)
        .map((f) => {
          const tx = x(f.dias) - 6;
          const ty = y(f.jugador.score) + 15;
          return { x0: tx - `${f.dias} d`.length * 6, x1: tx, y0: ty - 10, y1: ty + 2 };
        })
    : [];
  const rotulos = grupos.filter((g) => conRotulo.includes(g)).reduce<{ f: (typeof atender)[number]; texto: string; px: number; py: number; xx: number; yy: number; izquierda: boolean }[]>(
    (acc, { f, nombres }) => {
      const previo = acc.length ? acc[acc.length - 1].yy : -Infinity;
      const px = x(f.dias);
      const py = y(f.jugador.score);
      let yy = Math.max(py + 3.5, previo + 13);
      const izquierda = px > W * 0.7;
      const xx = izquierda ? px - 7 : Math.max(px + 7, columna);
      const texto = nombres.join(" · ");
      /* 05/12/2026 (análisis y marketing): el rótulo tampoco cae sobre el
         punto de otro jugador («Mesonero» tapado por el de «Izan Regueira ·
         Rachad»): si lo pisa, baja un renglón (hasta cuatro veces). */
      const ancho = texto.length * 6.1;
      const x0 = izquierda ? xx - ancho : xx;
      const x1 = izquierda ? xx : xx + ancho;
      /* 14/12/2026: además de los puntos, ni las cifras de días ni otro rótulo ya
         puesto (en cualquier columna): hasta seis renglones abajo. */
      const cruza = (c: { x0: number; x1: number; y0: number; y1: number }, y0: number, y1: number) =>
        c.x0 < x1 + 2 && c.x1 > x0 - 2 && c.y0 < y1 && c.y1 > y0;
      for (let intento = 0; intento < 6; intento += 1) {
        const pisa =
          puntos.some((o) => {
            if (o.jugador.idJugador === f.jugador.idJugador) return false;
            const ox = x(o.dias);
            const oy = y(o.jugador.score);
            return ox >= x0 - 4 && ox <= x1 + 4 && oy >= yy - 14 && oy <= yy + 5;
          }) ||
          cajasDias.some((c) => cruza(c, yy - 11, yy + 2)) ||
          acc.some((r) => {
            const a = r.texto.length * 6.1;
            return cruza({ x0: r.izquierda ? r.xx - a : r.xx, x1: r.izquierda ? r.xx : r.xx + a, y0: r.yy - 11, y1: r.yy + 2 }, yy - 11, yy + 2);
          });
        if (!pisa) break;
        yy += 13;
      }
      return [...acc, { f, texto, px, py, xx, yy, izquierda }];
    },
    [],
  );

  const marcasY: number[] = [];
  for (let v = yMin; v <= yMax; v += 1) marcasY.push(v);
  /* «Todos»: el resto, alrededor de su punto y sin pisar los rótulos de los que hay que atender. */
  const resto =
    modoRot === "todos"
      ? colocaRotulos(
          puntos.filter((f) => !pasa(f.dias)).map((f) => ({ id: f.jugador.idJugador, x: x(f.dias), y: y(f.jugador.score), r: 4, texto: nombreVisible(f.jugador.name), destacado: false })),
          "todos",
          {
            ancho: W,
            alto: H - M.b + 2,
            letra: 10.5,
            /* Los rótulos de «a atender» ya ocupan su sitio. */
            ocupado: [...rotulos.map((r) => ({ x0: r.izquierda ? r.xx - r.texto.length * 6.1 : r.xx, x1: r.izquierda ? r.xx : r.xx + r.texto.length * 6.1, y0: r.yy - 11, y1: r.yy + 2 })), ...cajasDias],
          },
        )
      : new Map<string, SitioRotulo>();

  return (
    <figure className="min-w-0">
      {/* 17/12/2026 (estilo visual común): el titular en una línea; la conclusión y la base, al ⓘ. */}
      <figcaption className="flex min-w-0 flex-wrap items-center gap-x-2 text-[13px] font-semibold text-white/90">
        {/* 27/12/2026 (los tres jueces: «“13 a atender” convive con “15 de 18” sin explicación»): la base en el titular. */}
        <span className="min-w-0">
          {atender.length === 0 ? (
            titular
          ) : totalAtender > atender.length ? (
            <>
              <span className="font-mono tabular-nums">{atender.length}</span> de los <span className="font-mono tabular-nums">{totalAtender}</span> a atender tienen nota del scout; el mejor, {nombreVisible(mejor.jugador.name)} <span className="font-mono tabular-nums">{coma(mejor.jugador.score)}</span>
            </>
          ) : (
            <>
              <span className="font-mono tabular-nums">{atender.length}</span> a atender, todos con nota del scout; el mejor, {nombreVisible(mejor.jugador.name)} <span className="font-mono tabular-nums">{coma(mejor.jugador.score)}</span>
            </>
          )}
        </span>
        <InfoTip etiqueta="Cómo se lee el mapa nota × días">
          <span className="block">{titular}.</span>
          {conclusion && <span className="mt-1 block">{conclusion}</span>}
          <span className="mt-1 block">{`Base: ${puntos.length} de ${filas.length} de campo con ficha de scout${filas.length > puntos.length ? ` (${filas.length - puntos.length} sin ella, sólo en la lista)` : ""} · nota del scout (0-10) frente a días sin seguimiento; franja dorada, más de ${DIAS_SIN_SEGUIMIENTO} días.${cortado ? ` El eje se corta en ${CORTE} días (//): lo de más allá va pegado al borde con sus días escritos (el que más, ${tope} d).` : ""} Pasa o toca un punto para ver quién es; púlsalo para abrir su ficha. En la lista plegada: nota del scout · seguimientos · días.`}</span>
        </InfoTip>
      </figcaption>
      <div className="mt-1.5 max-w-[520px]">
        <InterruptorNombres rotulos={modoRot} onRotulos={setModoRot} cuantos={puntos.length} />
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="mt-1.5 w-full max-w-[520px]"
        role="img"
        aria-label={`Nota del scout frente a días sin seguimiento. ${titular}.`}
      >
        <rect x={xRaya} y={M.t} width={W - M.r - xRaya} height={H - M.t - M.b} fill="#C8A96B" opacity={0.12} />
        <text x={W - M.r - 3} y={M.t + 11} textAnchor="end" fontSize={10.5} fontWeight={600} fill="#C8A96B">a atender</text>
        {marcasY.map((v) => (
          <g key={v}>
            <line x1={M.l} x2={W - M.r} y1={y(v)} y2={y(v)} style={{ stroke: "rgb(var(--rmcf-ink-rgb) / .10)" }} strokeWidth={1} />
            <text x={M.l - 5} y={y(v) + 3.5} textAnchor="end" fontSize={10.5} style={{ fill: "rgb(var(--rmcf-ink-rgb) / .65)" }}>{v}</text>
          </g>
        ))}
        <line x1={xRaya} x2={xRaya} y1={M.t} y2={H - M.b} style={{ stroke: "rgb(var(--rmcf-ink-rgb) / .55)" }} strokeWidth={1} strokeDasharray="3 3" />
        {/* 27/12/2026 (marketing): el nombre de cada eje. */}
        <text x={(M.l + W - M.r) / 2} y={H - 4} textAnchor="middle" fontSize={10.5} fontWeight={600} style={{ fill: "rgb(var(--rmcf-ink-rgb) / .75)" }}>Días sin seguimiento</text>
        <text x={10} y={(M.t + H - M.b) / 2} textAnchor="middle" fontSize={10.5} fontWeight={600} transform={`rotate(-90 10 ${(M.t + H - M.b) / 2})`} style={{ fill: "rgb(var(--rmcf-ink-rgb) / .75)" }}>Nota del scout</text>
        <text x={M.l} y={H - M.b + 14} fontSize={10.5} style={{ fill: "rgb(var(--rmcf-ink-rgb) / .65)" }}>0 d</text>
        <text x={xRaya} y={H - M.b + 14} textAnchor="middle" fontSize={10.5} style={{ fill: "rgb(var(--rmcf-ink-rgb) / .65)" }}>{`${DIAS_SIN_SEGUIMIENTO} d`}</text>
        {cortado ? (
          <>
            <text x={x(CORTE)} y={H - M.b + 14} textAnchor="middle" fontSize={10.5} style={{ fill: "rgb(var(--rmcf-ink-rgb) / .65)" }}>{`≥${CORTE} d`}</text>
            {/* La marca de corte del eje: lo de la derecha está más lejos de lo que se pinta. */}
            <text x={(x(CORTE) + x(ejeTope)) / 2} y={H - M.b + 4} textAnchor="middle" fontSize={12} fontWeight={700} style={{ fill: "rgb(var(--rmcf-ink-rgb) / .65)" }}>{"//"}</text>
            {/* 17/12/2026 (fútbol y marketing: «40 d82 d» pegado): tras el corte, sin la cifra del tope; cada punto de más allá ya lleva sus días. */}
          </>
        ) : (
          <text x={W - M.r} y={H - M.b + 14} textAnchor="end" fontSize={10.5} style={{ fill: "rgb(var(--rmcf-ink-rgb) / .65)" }}>{`${tope} d`}</text>
        )}
        {cortado &&
          modoRot !== "ninguno" &&
          puntos
            .filter((f) => f.dias !== null && f.dias > CORTE)
            .map((f) => (
              <text key={`d${f.jugador.idJugador}`} x={x(f.dias) - 6} y={y(f.jugador.score) + 15} textAnchor="end" fontSize={10} fontWeight={700} style={{ fill: "rgb(var(--rmcf-ink-rgb) / .85)" }}>
                {`${f.dias} d`}
              </text>
            ))}
        {puntos.map((f) => {
          const fuera = pasa(f.dias);
          return (
            <circle
              key={f.jugador.idJugador}
              cx={x(f.dias)}
              cy={y(f.jugador.score)}
              r={fuera ? 4.5 : 3.5}
              style={{ fill: fuera ? "#C8A96B" : "rgb(var(--rmcf-ink-rgb) / .35)", stroke: "rgb(var(--rmcf-ink-rgb) / .8)" }}
              strokeWidth={fuera ? 1 : 0}
              className="cursor-pointer"
              onClick={() => onSelect(f.jugador)}
              onMouseEnter={() => setEncima(f.jugador.idJugador)}
              onMouseLeave={() => setEncima((v) => (v === f.jugador.idJugador ? null : v))}
              onTouchStart={() => setEncima(f.jugador.idJugador)}
            >
              <title>{`${nombreVisible(f.jugador.name)} · scout ${coma(f.jugador.score)} · ${f.dias === null ? "sin seguimiento" : `${f.dias} días desde el último`}`}</title>
            </circle>
          );
        })}
        {modoRot === "todos" &&
          puntos
            .filter((f) => !pasa(f.dias))
            .map((f) => {
              const s = resto.get(f.jugador.idJugador);
              return s ? (
                <text key={`r${f.jugador.idJugador}`} x={s.x} y={s.y} textAnchor={s.ancla} fontSize={10.5} style={{ ...FONDO_ROTULO, fill: "rgb(var(--rmcf-ink-rgb) / .72)", pointerEvents: "none" }}>
                  {nombreVisible(f.jugador.name)}
                </text>
              ) : null;
            })}
        {modoRot !== "ninguno" && rotulos.map(({ f, texto, px, py, xx, yy, izquierda }) => (
          <g key={f.jugador.idJugador}>
            {Math.hypot(xx - px, yy - 3.5 - py) > 9 && (
              <line
                x1={px + (izquierda ? -4 : 4)}
                y1={py}
                x2={izquierda ? xx + 2 : xx - 2}
                y2={yy - 3.5}
                style={{ stroke: "rgb(var(--rmcf-ink-rgb) / .35)" }}
                strokeWidth={0.8}
              />
            )}
            <text
              x={xx}
              y={yy}
              textAnchor={izquierda ? "end" : "start"}
              fontSize={10.5}
              fontWeight={600}
              /* 05/12/2026: con halo del fondo, para que un punto o una guía no lo tapen. */
              style={{ ...FONDO_ROTULO, fill: "rgb(var(--rmcf-ink-rgb) / .9)" }}
            >
              {texto}
            </text>
          </g>
        ))}
        {(() => {
          /* El nombre del punto que se señala, con su nota y sus días, sobre él. */
          const f = encima ? puntos.find((p) => p.jugador.idJugador === encima) : null;
          if (!f) return null;
          const px = x(f.dias);
          const py = y(f.jugador.score);
          const texto = `${nombreVisible(f.jugador.name)} · ${coma(f.jugador.score)} · ${f.dias === null ? "nunca" : `${f.dias} d`}`;
          const izquierda = px > W * 0.6;
          return (
            <text x={izquierda ? px - 8 : px + 8} y={Math.max(M.t + 10, py - 7)} textAnchor={izquierda ? "end" : "start"} fontSize={10.5} fontWeight={700} style={{ ...FONDO_ROTULO, fill: "rgb(var(--rmcf-ink-rgb) / .95)", pointerEvents: "none" }}>
              {texto}
            </text>
          );
        })()}
      </svg>
      {/* 17/12/2026 (fútbol: «quitar los chips de debajo, el nombre ya sale al tocar el punto»): plegados, no quitados. */}
      {atender.length > 0 && (
        <details className="mt-1.5 max-w-[520px]">
        <summary className="cursor-pointer select-none text-xs font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)]">Los {atender.length} a atender, en lista</summary>
        <ul aria-label="A atender" className="mt-1.5 flex max-w-[520px] min-w-0 flex-wrap gap-1.5">
          {atender.map((f) => (
            <li key={f.jugador.idJugador} className="min-w-0">
              <button
                type="button"
                onClick={() => onSelect(f.jugador)}
                className="inline-flex min-h-[28px] max-w-full items-center gap-1 rounded-full border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-2.5 py-0.5 text-xs text-white/85 hover:text-white"
              >
                <span className="min-w-0 truncate font-semibold">{nombreVisible(f.jugador.name)}</span>
                {/* 14/12/2026 (2.ª vuelta, marketing): la base en la propia chip: nota del scout, seguimientos y días. */}
                <span className="shrink-0 tabular-nums text-white/60">
                  {coma(f.jugador.score)}
                  {f.jugador.sessions != null ? ` · ${f.jugador.sessions} seguim.` : ""} · {f.dias === null ? "nunca" : `${f.dias} d`}
                </span>
              </button>
            </li>
          ))}
        </ul>
        </details>
      )}
    </figure>
  );
}

/*
| LAS DOS NOTAS, CADA UNA CON SU FUENTE (20/11/2026, ronda 7, los tres
| jueces): «scout 7,6» y «7,2 últ. 3» salían sueltas y no se sabía cuál era
| cuál. Ahora dos renglones fijos, en el mismo orden en todas las fichas:
| «scout» (su ficha de scout) y «partidos (últ. 3)» (Valoraciones). Lo que
| no tiene dato no se nombra, pero el hueco se guarda para que las fichas
| queden alineadas.
*/
function LineaNotas({ player, rinde, sinScout = false }: { player: MergedPlayer; rinde?: Rinde; sinScout?: boolean }) {
  const { valoradas, pocas, detalle } = baseFicha(player);
  const hayScout = !sinScout && player.score > 0;
  const hayPartidos = rinde?.ultimas3 != null;

  if (!hayScout && !hayPartidos) return null;

  return (
    /* 27/11/2026 (marketing, ronda 10): a 12 px, no a 11. */
    <span className="flex min-w-0 flex-col gap-0.5 text-xs tabular-nums text-white/65">
      {hayScout && (
        <span title={detalle} className="inline-flex min-w-0 items-center gap-1 whitespace-nowrap">
          <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: scoreColorHex(player.score) }} />
          {/* 28/11/2026 (análisis y marketing, estilo): dos rótulos que no se confunden. */}
          <span>nota del scout</span>
          <span className="font-semibold text-white">{coma(player.score)}</span>
          {/* 14/12/2026 (marketing): la base junto a la cifra, no sólo en la cabecera. */}
          <span className="text-white/50">({valoradas.length}/{METRICS.length})</span>
          {pocas && <span>· tend.</span>}
          {valoradas.length < METRICS.length && <span className="sr-only">, {valoradas.length} de {METRICS.length} competencias</span>}
        </span>
      )}
      {hayPartidos && rinde && rinde.ultimas3 !== null && (
        <span
          title={`Nota media de sus ${rinde.nUltimas} últimos partidos con nota: ${coma(rinde.ultimas3)} · Valoraciones`}
          className="inline-flex min-w-0 items-center gap-1 whitespace-nowrap"
        >
          <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ background: scoreColorHex(rinde.ultimas3) }} />
          {/* 27/11/2026 (fútbol, ronda 9): que no se confunda con la del scout. 07/12/2026: la fuente, una vez en la cabecera de la lista. */}
          <span>{`media de sus últ. ${rinde.nUltimas} ${rinde.nUltimas === 1 ? "nota" : "notas"}`}</span>
          <span className="font-semibold text-white">{coma(rinde.ultimas3)}</span>
          {/* 27/11/2026 (análisis, ronda 10): con menos de 4 partidos con nota en la temporada, tendencia. */}
          {rinde.nNotas < 4 && <span title={`${rinde.nNotas} ${rinde.nNotas === 1 ? "partido" : "partidos"} con nota en la temporada: tendencia`}>· tend.</span>}
        </span>
      )}
    </span>
  );
}

/*
| MINUTOS CON SU FUENTE (20/11/2026, ronda 7, fútbol): «810′ de 1080′ ·
| Valoraciones», porque el Dashboard de plantilla cuenta los de Wyscout y
| las cifras no casan. La misma regla para todos: sin minutos, no sale.
*/
/** Por debajo de estos minutos en Valoraciones, lo de un jugador es tendencia. */
const MINUTOS_TENDENCIA = 45;

function LineaMinutos({ rinde }: { rinde?: Rinde }) {
  if (!rinde || rinde.posibles === 0 || rinde.minutos <= 0) return null;

  const pct = Math.round((rinde.minutos / rinde.posibles) * 100);

  /* 07/12/2026 (jueces): «· Valoraciones» en cada tarjeta era ruido; la fuente va una vez, en la cabecera de la lista. */
  return (
    <span className="inline-flex min-w-0 flex-wrap items-center gap-x-1.5 text-xs tabular-nums text-white/70">
      <span
        className="whitespace-nowrap"
        title={`${rinde.minutos}′ de ${rinde.posibles}′ posibles (${pct} %) · minutos de Valoraciones (Opta, 90′ por partido); el Dashboard de plantilla cuenta los de Wyscout`}
      >
        <span className="font-semibold text-white/85">{rinde.minutos}′</span> de {rinde.posibles}′
      </span>
      {/* 14/12/2026 (2.ª vuelta, análisis): con menos de 45′ (Izan Regueira, 1′), su nota es tendencia. */}
      {rinde.minutos < MINUTOS_TENDENCIA && (
        <span className="whitespace-nowrap text-white/55" title={`Sólo ${rinde.minutos}′ en Valoraciones: su nota es tendencia y no entra en «Mejor valorados»`}>
          · tendencia
        </span>
      )}
      {/* 07/12/2026 (los tres jueces): el aviso de la fuente pendiente, ya en la lista.
          14/12/2026 (análisis y marketing): se repetía en casi cada tarjeta; lo dice
          una vez la línea de arriba de la lista (<PendienteFuente>). */}
    </span>
  );
}

/*
| ACCESOS DE LA FICHA CON NOMBRE (20/11/2026, ronda 7, marketing y análisis):
| eran cuatro o seis iconos iguales sin rótulo. Ahora cada uno dice adónde
| lleva, en dos columnas, con el jugador ya elegido. El alto es el mismo en
| todas las fichas (también las de los porteros, que no llevan seguimiento
| aquí: lo hacen con su entrenador).
*/
const ACCESOS_FICHA: { destino: DestinoJugador; texto: string; Icono: typeof Star }[] = [
  { destino: "notas", texto: "Valoraciones", Icono: Star },
  { destino: "comparativa", texto: "Comparativa", Icono: Scale },
  { destino: "videos", texto: "Vídeos", Icono: Video },
  { destino: "data", texto: "Data", Icono: BarChart3 },
  { destino: "dashboard", texto: "Seguimiento", Icono: LayoutDashboard },
  { destino: "calendario", texto: "Calendario", Icono: CalendarDays },
];

/*
| 27/11/2026 (ronda 9, marketing y análisis): seis botones iguales en cada
| una de las 22 fichas eran ruido. Ahora dos acciones a la vista —abrir su
| ficha y registrar un seguimiento con él ya elegido— y el resto (notas,
| comparativa, vídeos, Data, su seguimiento y su calendario) en «Más», que se
| despliega dentro de la propia ficha. Los porteros no llevan «Registrar»
| (su seguimiento lo lleva su entrenador). Mismo alto en todas las fichas.
*/
function AccesosFicha({
  player,
  enLista = false,
  onSelect,
  onRegistrar,
}: {
  player: MergedPlayer;
  enLista?: boolean;
  onSelect?: (player: MergedPlayer) => void;
  onRegistrar?: (player: MergedPlayer) => void;
}) {
  const portero = esPortero(player.linea);
  const jugador = { id: player.idJugador, nombre: nombreVisible(player.name) };
  /* 27/11/2026 (análisis, ronda 10): la Comparativa sale a la vista, con él
     ya elegido; en «Más» queda el resto y se suma su Emocional. */
  /* 27/11/2026 (marketing, ronda 11): a 390 px, tres botones y «Más» ocupaban
     una fila entera; en el móvil la Comparativa pasa a «Más» (a la vista desde sm). */
  /* 05/12/2026 (marketing y análisis): «Vídeos», la acción más buscada, sale
     a la vista junto a «Registrar»; en «Más» queda el resto. */
  const accesos = ACCESOS_FICHA.filter(
    (a) =>
      a.destino !== "videos" &&
      a.destino !== "notas" &&
      !(a.destino === "comparativa" && !player.externo) &&
      (!portero || (a.destino !== "dashboard" && a.destino !== "calendario")),
  );
  const titulo: Record<string, string> = {
    notas: "Sus notas en Valoraciones",
    comparativa: "Contra la categoría, en su puesto",
    videos: "Sus vídeos",
    data: "Sus datos de Wyscout y Opta (Data análisis)",
    dashboard: "Su seguimiento, ya filtrado",
    calendario: "Su seguimiento en el calendario",
  };
  const boton =
    "inline-flex min-h-[30px] min-w-0 items-center gap-1 rounded-lg border px-2 text-[12px] font-semibold transition";

  /* 28/11/2026 (análisis y marketing, estilo): toda la tarjeta (y la fila de
     la lista) ya abre la ficha; a la vista queda sólo «Registrar» y el resto,
     Ficha y Comparativa incluidas, en «Más». Los porteros, sin «Registrar»,
     llevan la ficha a la vista. */
  return (
    <nav aria-label={`Accesos de ${jugador.nombre}`} className="flex min-w-0 flex-wrap items-center gap-1">
      {/* 06/12/2026 (marketing): en todas las fichas, «Ficha» y «Más» y nada más
          a la vista; Registrar y Vídeos (con su número), dentro de «Más». */}
      {/*
        07/12/2026 (marketing, 2.ª ronda): un solo botón principal. A quien lleva
        más de 14 días sin seguimiento, «Registrar seguimiento»; al resto, «Ficha»
        (la tarjeta entera también la abre). «Seguimiento ›» y «Más», en texto.
      */}
      {/* 14/12/2026 (2.ª vuelta, marketing: «Registrar seguimiento» + «Seguimiento ›»
          + «Más» competían): un solo botón principal, «Ficha». (análisis): a la vista,
          en texto, sus Valoraciones y su fila de Frente a la categoría con él ya
          elegido; Registrar y Seguimiento, dentro de «Más». */}
      {onSelect && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onSelect(player);
          }}
          title={`Abrir la ficha completa de ${jugador.nombre}`}
          className={`${boton} border-[#C8A96B]/50 bg-[#C8A96B]/15 text-[color:var(--rmcf-gold-ink,#C8A96B)] hover:bg-[#C8A96B]/25`}
        >
          <UserRound size={12} className="shrink-0" aria-hidden />
          Ficha
        </button>
      )}
      {/* Abierto, ocupa la fila entera: los accesos caen debajo sin salirse de la ficha. */}
      <details className="group/mas min-w-0 open:basis-full" onClick={(e) => e.stopPropagation()}>
        <summary
          className={`${boton} w-fit cursor-pointer list-none border-white/10 bg-white/[0.03] text-white/75 hover:text-white [&::-webkit-details-marker]:hidden`}
          title={`Valoraciones, ${player.externo ? "" : "Categoría, "}${portero ? "" : "Registrar, su seguimiento, "}Vídeos, Data${portero ? "" : ", su calendario"} y Emocional`}
        >
          {/* 17/12/2026 (estilo visual común, los tres jueces: «Valoraciones › / Categoría › / Más juntos en un solo
              Ir a ▾»): todo en el mismo plegable (se abre dentro de la ficha: una capa flotante la recortaría). */}
          Ir a
          <ChevronDown size={12} className="shrink-0 transition group-open/mas:rotate-180" aria-hidden />
        </summary>
        <div className={`mt-1 grid min-w-0 gap-1 ${enLista ? "grid-cols-3 sm:grid-cols-4 lg:grid-cols-8" : "grid-cols-2"}`}>
          <Link
            href={hrefJugador("notas", jugador)}
            title={`${titulo.notas} · ${jugador.nombre}`}
            onClick={(e) => e.stopPropagation()}
            className="inline-flex min-h-[30px] min-w-0 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-1.5 text-[12px] font-semibold text-white/75 transition hover:border-[#C8A96B]/50 hover:text-white"
          >
            <Star size={12} className="shrink-0 text-[#C8A96B]" aria-hidden />
            <span className="min-w-0 break-words leading-tight">Valoraciones</span>
          </Link>
          {!player.externo && (
            <Link
              href={hrefJugador("comparativa", jugador)}
              title={`${titulo.comparativa} · ${jugador.nombre}`}
              onClick={(e) => e.stopPropagation()}
              className="inline-flex min-h-[30px] min-w-0 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-1.5 text-[12px] font-semibold text-white/75 transition hover:border-[#C8A96B]/50 hover:text-white"
            >
              <Scale size={12} className="shrink-0 text-[#C8A96B]" aria-hidden />
              <span className="min-w-0 break-words leading-tight">Categoría</span>
            </Link>
          )}
          {onRegistrar && !portero && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRegistrar(player);
              }}
              title={`Nuevo seguimiento con ${jugador.nombre} ya elegido`}
              className="inline-flex min-h-[30px] min-w-0 items-center gap-1 rounded-lg border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-1.5 text-[12px] font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)] transition hover:bg-[#C8A96B]/20"
            >
              <PlusCircle size={12} className="shrink-0" aria-hidden />
              <span className="min-w-0 break-words leading-tight">Registrar</span>
            </button>
          )}
          <Link
            href={hrefJugador("videos", jugador)}
            title={`Sus vídeos · ${jugador.nombre}`}
            onClick={(e) => e.stopPropagation()}
            className="inline-flex min-h-[30px] min-w-0 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-1.5 text-[12px] font-semibold text-white/75 transition hover:border-[#C8A96B]/50 hover:text-white"
          >
            <Video size={12} className="shrink-0 text-[#C8A96B]" aria-hidden />
            <span className="min-w-0 break-words leading-tight">Vídeos{player.videos ? ` · ${player.videos}` : ""}</span>
          </Link>
          {accesos.map(({ destino, texto, Icono }) => (
            <Link
              key={destino}
              href={hrefJugador(destino, jugador)}
              title={`${titulo[destino]} · ${jugador.nombre}`}
              onClick={(e) => e.stopPropagation()}
              className="inline-flex min-h-[30px] min-w-0 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-1.5 text-[12px] font-semibold text-white/75 transition hover:border-[#C8A96B]/50 hover:text-white"
            >
              <Icono size={12} className="shrink-0 text-[#C8A96B]" aria-hidden />
              <span className="min-w-0 break-words leading-tight">{texto}</span>
            </Link>
          ))}
          <Link
            href={`/emotion?jugador=${encodeURIComponent(jugador.nombre)}`}
            title={`Su valoración emocional · ${jugador.nombre}`}
            onClick={(e) => e.stopPropagation()}
            className="inline-flex min-h-[30px] min-w-0 items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-1.5 text-[12px] font-semibold text-white/75 transition hover:border-[#C8A96B]/50 hover:text-white"
          >
            <Gauge size={12} className="shrink-0 text-[#C8A96B]" aria-hidden />
            <span className="min-w-0 break-words leading-tight">Emocional</span>
          </Link>
        </div>
      </details>
    </nav>
  );
}

function PlayerCard({
  player,
  onSelect,
  onRegistrar,
  prioridad = false,
  rinde,
}: {
  player: MergedPlayer;
  onSelect: (player: MergedPlayer) => void;
  onRegistrar?: (player: MergedPlayer) => void;
  /** Las primeras de la rejilla cargan ya: con «lazy», en el móvil salía la inicial. */
  prioridad?: boolean;
  rinde?: Rinde;
}) {
  const [sinFoto, setSinFoto] = useState(!player.photo);
  const iniciales = player.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join("");
  /* 30/10/2026: el pie sale en todas en cuanto llegan los seguimientos
     (también con 0), para que ninguna ficha quede más baja que las demás. */
  /* «Sin seguir» en la propia ficha (06/11/2026): del Castilla, de campo y más de 14 días sin registro (PieFicha). */

  /* 17/11/2026 (ronda 19): la ficha es un bloque con dos partes: el botón
     que abre su ficha (foto, nombre y pie) y, debajo, los accesos de un
     toque a sus notas de Valoraciones y a su fila de la Comparativa (un
     enlace no puede ir dentro de un botón). */
  return (
    <div
      className={`group relative flex min-w-0 flex-col overflow-hidden rounded-2xl border text-left transition hover:-translate-y-0.5 hover:border-[#C8A96B]/50 hover:shadow-lg hover:shadow-black/40 ${
        player.externo
          ? "border-dashed border-[#C8A96B]/40 bg-[#C8A96B]/[0.04]"
          : "border-white/10 bg-white/[0.025]"
      }`}
    >
    <button type="button" onClick={() => onSelect(player)} className="flex min-w-0 flex-1 flex-col text-left">
      {/* 17/11/2026 (ronda 20): encuadre de cara y hombros (antes 3:4, hasta la cintura). */}
      <div className="relative aspect-[4/5] w-full overflow-hidden bg-[#0B0F14]">
        {/* Las iniciales van siempre debajo y la foto, si llega, las tapa: con
            loading="lazy" una foto fuera de pantalla ni carga ni falla, y la
            tarjeta quedaba en blanco. */}
        <div
          aria-hidden
          className="absolute inset-0 flex items-center justify-center pb-10"
        >
          {/* Círculo pequeño con las iniciales, no letras gigantes (26/10/2026). */}
          <span className="flex h-14 w-14 items-center justify-center rounded-full border border-[#C8A96B]/40 bg-[#C8A96B]/10 text-base font-semibold tracking-wide text-[#C8A96B]">
            {iniciales}
          </span>
        </div>
        {!sinFoto && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={player.photo}
            alt={player.name}
            loading={prioridad ? "eager" : "lazy"}
            fetchPriority={prioridad ? "high" : undefined}
            onError={() => setSinFoto(true)}
            onLoad={(e) => {
              /* Una imagen que «carga» pero es un punto o un hueco: iniciales. */
              if (e.currentTarget.naturalWidth < 20) setSinFoto(true);
            }}
            className="absolute inset-0 h-full w-full object-cover object-top transition duration-500 group-hover:scale-[1.04]"
          />
        )}


        {player.externo && (
          <span className="absolute right-1.5 top-1.5 rounded-full bg-[#C8A96B] px-1.5 py-0.5 text-[11px] font-bold uppercase text-black">
            Otro equipo
          </span>
        )}

        {/* 20/11/2026 (ronda 4, tres jueces): la nota del scout ya no va sobre
            la foto (contraste 1,8 en modo día): baja a la franja del nombre,
            en tinta sobre fondo sólido, como en la lista del móvil. Sin ficha
            no se rotula (lo que no tiene dato no se nombra). */}
      </div>

      {/* 07/11/2026: nombre y puesto en una franja sólida bajo la foto; sobre
          la camiseta (clara en modo día o con patrocinador) no se leían. */}
      <div className="min-w-0 px-2.5 pt-2">
        <div className="flex min-w-0 items-baseline justify-between gap-2">
          <h3 className="truncate text-sm font-semibold leading-tight">
            {nombreVisible(player.name)}
          </h3>
          {/* 20/11/2026 (ronda 7): la nota del scout baja al renglón «scout», junto a la de los partidos. */}
        </div>

        <p className="truncate text-[11px] uppercase tracking-[0.14em] text-white/55">
          {player.puesto}
        </p>
      </div>

      {/* Pie de la misma altura en todas las fichas (07/11/2026; 16/11/2026:
          dos renglones fijos, rendimiento y seguimiento, para que la
          parrilla no quede desalineada con o sin «Sin seguir»). */}
      <div className="mt-auto flex min-w-0 flex-col gap-1 px-2.5 py-2">
        {/* Alto fijo por renglón, para que todas las fichas queden alineadas (20/11/2026, ronda 7). */}
        {/* 27/11/2026 (marketing, ronda 10): «Sin seguir · N días», insignia
            a la derecha de las notas y no perdida en el pie. */}
        {/* 07/12/2026 (análisis, 2.ª ronda): sin huecos para lo que no tiene dato; el pie queda abajo (mt-auto) en todas. */}
        <div className="flex min-w-0 items-start justify-between gap-1.5">
          <LineaNotas player={player} rinde={rinde} />
          <InsigniaSinSeguir player={player} />
        </div>
        {rinde && rinde.minutos > 0 && rinde.posibles > 0 && (
          <div>
            <LineaMinutos rinde={rinde} />
          </div>
        )}
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <PieFicha player={player} sinInsignia />
        </div>
      </div>
    </button>
      {/* 17/11/2026 (ronda 20, jueces): además de Notas y Comparativa,
          a un toque sus vídeos, su Data análisis y su seguimiento. */}
      {/* 20/11/2026 (ronda 4 y 5): Notas, Comparativa, vídeos, Data, su
          Dashboard Seguimiento ya filtrado y su calendario (los porteros
          llevan el seguimiento con su entrenador). Ronda 7: con rótulo. */}
      {/* 06/12/2026 (marketing): «Ficha» en todas, también los de otros equipos (sin «Registrar»). */}
      <div className="min-w-0 border-t border-white/10 px-2 py-1.5">
        <AccesosFicha player={player} onSelect={onSelect} onRegistrar={player.externo ? undefined : onRegistrar} />
      </div>
    </div>
  );
}

/** La base de la media (07/11/2026): cuántas de las cinco competencias valoró el scout. */
function baseFicha(player: MergedPlayer) {
  const valoradas = METRICS.filter((m) => Number(player[m.key] || 0) > 0);
  const pocas = valoradas.length < 3;
  const detalle = `Media de ${valoradas.length} de ${METRICS.length} competencias del scout, sobre 10: ${valoradas
    .map((m) => `${m.label} ${coma(Number(player[m.key]))}`)
    .join(" · ")}${pocas ? ". Pocas valoradas: tendencia" : ""}.`;
  return { valoradas, pocas, detalle };
}

/** Una fila de la vista en lista (07/11/2026): lo mismo que la ficha, en 56 px. */
function FilaListaJugador({
  player,
  onSelect,
  onRegistrar,
  rinde,
}: {
  player: MergedPlayer;
  onSelect: (player: MergedPlayer) => void;
  onRegistrar?: (player: MergedPlayer) => void;
  rinde?: Rinde;
}) {
  const { valoradas, pocas, detalle } = baseFicha(player);
  /* 20/11/2026 (ronda 7): la lista es la vista de entrada; lleva los mismos accesos, con nombre, que la ficha. */
  return (
    <div
      className={`min-w-0 rounded-xl border transition hover:border-[#C8A96B]/50 ${
        player.externo ? "border-dashed border-[#C8A96B]/40" : "border-white/10 bg-white/[0.025]"
      }`}
    >
    <button
      type="button"
      onClick={() => onSelect(player)}
      className="flex w-full min-w-0 items-center gap-3 px-3 pb-1.5 pt-2 text-left"
    >
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-baseline gap-2">
          <span className="truncate text-sm font-semibold">{nombreVisible(player.name)}</span>
          <span className="shrink-0 truncate text-[11px] uppercase tracking-[0.12em] text-white/60">{player.puesto}</span>
        </p>
        <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5">
          <LineaNotas player={player} rinde={rinde} sinScout />
          <LineaMinutos rinde={rinde} />
          <PieFicha player={player} />
        </div>
      </div>
      {player.score > 0 && (
        <span className="shrink-0 text-right tabular-nums" title={detalle}>
          <span className="flex items-center justify-end gap-1.5 text-base font-bold text-white">
            <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: scoreColor(player.score) }} />
            {coma(player.score)}
          </span>
          <span className="block text-[11px] text-white/60">{valoradas.length < METRICS.length ? `nota del scout · ${valoradas.length} de ${METRICS.length}` : "nota del scout"}{pocas ? " · tendencia" : ""}</span>
        </span>
      )}
    </button>
      <div className="min-w-0 px-3 pb-2">
        <AccesosFicha player={player} enLista onSelect={onSelect} onRegistrar={player.externo ? undefined : onRegistrar} />
      </div>
    </div>
  );
}

/** Lo que se sabe de su seguimiento, rotulado: en la ficha y en la lista. */
function InsigniaSinSeguir({ player }: { player: MergedPlayer }) {
  const diasSinSeguir = diasDesdeSeguimiento(player);
  if (!estaSinSeguir(player)) return null;
  return (
    /* 17/12/2026 (estilo visual común, regla 5): Pastilla del kit, punto de color y texto en tinta. */
    <span className="shrink-0">
      <Pastilla
        color={diasSinSeguir === null || diasSinSeguir >= 2 * DIAS_SIN_SEGUIMIENTO ? ESTADO.mal : ESTADO.alto}
        titulo={`Más de ${DIAS_SIN_SEGUIMIENTO} días sin un registro de seguimiento`}
      >
        {diasSinSeguir !== null ? `Sin seguir · ${diasSinSeguir} d` : "Sin seguimiento"}
      </Pastilla>
    </span>
  );
}

function PieFicha({ player, sinInsignia = false }: { player: MergedPlayer; sinInsignia?: boolean }) {
  const diasSinSeguir = diasDesdeSeguimiento(player);
  const sinSeguir = estaSinSeguir(player);
  /* 16/11/2026: los porteros llevan su seguimiento con su entrenador, en un
     registro aparte. «8 seguim. · hace 91 días» parecía abandono y el rótulo
     repetido en cada ficha era ruido: lo dice una vez la cabecera PORTEROS y
     su ficha sólo enseña vídeos e informe. */
  const portero = esPortero(player.linea);
  return (
    <>
      {sinSeguir && !sinInsignia && (
        <Pastilla
          color={diasSinSeguir === null || diasSinSeguir >= 2 * DIAS_SIN_SEGUIMIENTO ? ESTADO.mal : ESTADO.alto}
          titulo={`Más de ${DIAS_SIN_SEGUIMIENTO} días sin un registro de seguimiento`}
        >
          {diasSinSeguir !== null ? `Sin seguir · ${diasSinSeguir} días` : "Sin seguimiento"}
        </Pastilla>
      )}
      {/* 08/11/2026: los porteros no entran en el aviso (llevan su propia
          planificación), pero su fila no puede quedarse sin señal. */}
      {!sinSeguir && !portero && player.sessions === 0 && (
        <span
          className="rounded-full border border-white/15 px-1.5 py-0.5 text-[11px] text-white/60"
          title="Sin registros de seguimiento en la temporada"
        >
          Sin seguimiento
        </span>
      )}
      {/* Rotulado y con su fecha (05/11/2026): «21» solo junto a una carpeta no decía qué contaba. */}
      {!portero && player.sessions !== null && player.sessions > 0 && (
        <span
          className="flex min-w-0 items-center gap-1 whitespace-nowrap text-xs tabular-nums text-white/70"
          title={`${player.sessions} seguimientos en la temporada`}
        >
          <ClipboardList size={11} className="shrink-0" />
          {`${player.sessions} seguim.${player.lastSession && diasSinSeguir !== null && !sinSeguir ? ` · ${diasSinSeguir === 0 ? "hoy" : diasSinSeguir === 1 ? "ayer" : `hace ${diasSinSeguir} días`}` : ""}`}
        </span>
      )}
      {player.programado && (
        <span className="whitespace-nowrap text-[11px] tabular-nums text-white/60" title="Seguimiento con fecha posterior a hoy">
          programado {diaMes(player.programado)}
        </span>
      )}

      {/* 06/12/2026 (marketing): el número de vídeos, dentro de «Más» (Vídeos · N). */}

      {player.hasReport && (
        <span className="flex items-center gap-1 text-[11px] text-[#C8A96B]" title="Con informe individual">
          <FileText size={11} className="shrink-0" />
          informe
        </span>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  PÁGINA                                                             */
/* ------------------------------------------------------------------ */

const TABS: { key: TabKey; label: string }[] = [
  { key: "perfil", label: "Perfil" },
  { key: "seguimiento", label: "Seguimiento" },
  { key: "valoraciones", label: "Valoraciones" },
  { key: "mejora", label: "Área de mejora" },
  { key: "tendencia", label: "Tendencia" },
  { key: "opta", label: "Opta" },
  { key: "videos", label: "Vídeos" },
  { key: "informe", label: "Informe" },
];

export default function IndividualPage() {
  /* 13/12/2026: el borrador lleva «Qué entrenamos» sólo con el interruptor de Ajustes encendido. */
  const verEntrenar = useTextosEntrenar();
  /* ---------------- datos remotos ---------------- */

  const { season: ratingsSeason, loading: loadingRatings } = useRatingsSeason();

  const [sheetData, setSheetData] = useState<Record<string, string>[]>([]);
  const [trackingData, setTrackingData] = useState<TrackingRecord[]>([]);
  const [videoData, setVideoData] = useState<VideoItem[]>([]);
  const [reportData, setReportData] = useState<ReportItem[]>([]);

  /*
  | Qué falta por llegar, lectura a lectura.
  |
  | Era un solo `loading` para las cuatro, y la pantalla esperaba a la más
  | lenta para enseñar algo. Ahora cada una se coloca cuando llega y esto es
  | sólo para decirlo: el guion de los contadores y el aviso de arriba.
  */
  const [pendiente, setPendiente] = useState({
    jugadores: true,
    seguimiento: true,
    videos: true,
    informes: true,
  });

  const cargandoAlgo =
    pendiente.jugadores ||
    pendiente.seguimiento ||
    pendiente.videos ||
    pendiente.informes;

  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  /* ---------------- listado ---------------- */

  const [search, setSearch] = useState("");
  const [lineFilter, setLineFilter] = useState("todas");
  const [teamFilter, setTeamFilter] = useState<
    "todos" | "castilla" | "externos"
  >("castilla"); // 29/10/2026: abre con la plantilla; los de otros equipos, un clic en «Otros».
  const [sortBy, setSortBy] = useState<
    "posicion" | "nombre" | "seguimientos" | "atrasados" | "valoracion"
  >("posicion");
  const vista = useVistaPlantilla();

  /* ---------------- ficha ---------------- */

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>("perfil");
  /* Filtros de la lista de Seguimiento (06/12/2026), atados al jugador: al cambiar de ficha se olvidan solos. */
  const [filtroSeg, setFiltroSeg] = useState<{ id: string; f: FiltroSeguimiento }>({ id: "", f: {} });

  /* PDF de la ficha (08/11/2026): mientras se exporta se pintan a la vez las
     pestañas pedidas (todas, o la que se elija) y se fotografían. */
  const [exportando, setExportando] = useState<TabKey[] | null>(null);
  const [pasoPdf, setPasoPdf] = useState<string | null>(null);
  const [menuPdf, setMenuPdf] = useState(false);
  const ver = (clave: TabKey) => (exportando ? exportando.includes(clave) : activeTab === clave);

  /* En el móvil la barra de pestañas se desplaza: la activa, al centro (05/11/2026). */
  useEffect(() => {
    document.querySelector(`[data-pestana-ficha="${activeTab}"]`)?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [activeTab]);
  const [videoCategory, setVideoCategory] = useState("todas");
  const [playingVideo, setPlayingVideo] = useState<string | null>(null);
  const [touchStart, setTouchStart] = useState<{ x: number; y: number } | null>(
    null,
  );

  /* ---------------- formularios ---------------- */

  const [showTrackingForm, setShowTrackingForm] = useState(false);
  const [editingTracking, setEditingTracking] = useState<TrackingRecord | null>(
    null,
  );
  /* El seguimiento grupal (13/10/2026): los demás jugadores en los que se replica el que se está creando. */
  const [replicarEn, setReplicarEn] = useState<string[]>([]);
  /** 14/12/2026: a dónde vuelve el formulario abierto desde otra pantalla (?volver=). */
  const [volverA, setVolverA] = useState("");
  const [trackingForm, setTrackingForm] = useState({
    FECHA: "",
    OBJETIVO_OFENSIVO: "",
    OBJETIVO_DEFENSIVO: "",
    OBJETIVO_MENTAL: "",
    FEEDBACK: "",
    QUIEN: "",
    MODALIDAD: "",
    MOMENTO: "",
    ESTRATEGIA: "",
  });

  const [showProfileForm, setShowProfileForm] = useState(false);
  const [profileForm, setProfileForm] = useState({
    conBalon: "",
    sinBalon: "",
    mental: "",
    hudlPerfilUrl: "",
    mentalidad: "",
    habitos: "",
    interpretacion: "",
    capacidadFisica: "",
    tecnica: "",
  });

  const [showVideoForm, setShowVideoForm] = useState(false);
  const [editingVideo, setEditingVideo] = useState<VideoItem | null>(null);
  const [videoForm, setVideoForm] = useState({
    CATEGORIA: "",
    TITULO: "",
    DESCRIPCION: "",
    URL_VIDEO: "",
    FECHA: "",
  });

  const [showReportForm, setShowReportForm] = useState(false);
  const [reportForm, setReportForm] = useState({
    RESUMEN_EJECUTIVO: "",
    FORTALEZAS_INFORME: "",
    ASPECTOS_MEJORA_INFORME: "",
    OBJETIVOS: "",
    OBSERVACIONES_FINALES: "",
  });

  const [saving, setSaving] = useState(false);

  /*
  | Cómo estaba cada formulario al abrirlo.
  |
  | Con el autoguardado puesto, «Cancelar» sería mentira: lo escrito ya está en
  | la hoja. El botón pasa a «Deshacer» y lo que hace es volver a esta foto y
  | escribirla de vuelta, así que hay que tomarla al abrir.
  |
  | Va en estado y no en una referencia porque quien la toma es el mismo
  | manejador que abre el formulario, y ese manejador se pasa como `onClick`
  | desde el render: tocar una referencia ahí lo prohíbe `react-hooks/refs`.
  */
  const [fotoTracking, setFotoTracking] = useState(trackingForm);
  const [fotoProfile, setFotoProfile] = useState(profileForm);
  const [fotoVideo, setFotoVideo] = useState(videoForm);
  const [fotoReport, setFotoReport] = useState(reportForm);

  /* Todas las escrituras acaban en una hoja que descarta lo que no tiene
     columna. Se releen para confirmar antes de cerrar cada formulario. */
  const { verificar: verificarGuardado, dialogo: avisoGuardado } =
    useSaveGuard();

  const anyFormOpen =
    showTrackingForm || showProfileForm || showVideoForm || showReportForm;

  /* ---------------- carga de datos ---------------- */

  useEffect(() => {
    let cancelled = false;

    /*
    | CADA LECTURA PINTA LO SUYO EN CUANTO LLEGA
    |
    | Las cuatro se pedían a la vez, pero se esperaba a las cuatro para enseñar
    | algo: la pantalla tardaba lo que la más lenta. Medido el 16/09/2026
    | contra el Apps Script en frío, `seguimiento` son 138 KB y **41 segundos**
    | —la lista de jugadores, 2,6; las dos hojas publicadas, segundo y medio
    | cada una—. Cuarenta segundos de esqueleto para enseñar una plantilla que
    | ya nos sabemos: los nombres, los puestos y las fotos están escritos aquí
    | arriba y no dependen de ninguna hoja.
    |
    | Las dos lecturas del Apps Script van por `/api/rivals`, que guarda la
    | respuesta en el servidor y así el arranque en frío lo paga como mucho
    | uno. Al recargar a mano —y después de guardar— se pide `fresco=1`, que se
    | salta esa copia: una de hace dos minutos diría que no está escrito algo
    | que sí lo está.
    */
    function carga() {
      setPendiente({
        jugadores: true,
        seguimiento: true,
        videos: true,
        informes: true,
      });

      setLoadError("");

      const fresco = reloadKey > 0 ? "&fresco=1" : "";
      const forzar = reloadKey > 0;

      const falla = (que: string) => (error: unknown) => {
        console.error(`[individual] no se pudo cargar ${que}`, error);

        if (cancelled) return;

        setLoadError(
          "No se han podido cargar todos los datos. Revisa la conexión y vuelve a intentarlo.",
        );
      };

      const listo = (que: keyof typeof pendiente) => () => {
        if (cancelled) return;

        setPendiente((antes) => ({ ...antes, [que]: false }));
      };

      /* 20/11/2026 (ronda 5, jueces): lo pintado desde la copia del aparato
         se repinta en cuanto llega lo nuevo (`alRenovar`, lib/hojaCsv): la
         pantalla enseñaba el seguimiento del 29/10 mientras /calendar ya
         tenía el de ayer. */
      const filasDe = (dato: Record<string, string>[] | { data?: Record<string, string>[] }) =>
        (Array.isArray(dato) ? dato : dato?.data || []).filter((fila) => !isHiddenPlayer(fila.NOMBRE, fila.APODO));

      void traeJson<
        Record<string, string>[] | { data?: Record<string, string>[] }
      >(`/api/rivals?action=jugadores${fresco}`, {
        forzar,
        alRenovar: (nuevo) => {
          if (!cancelled) setSheetData(filasDe(nuevo));
        },
      })
        .then((jugadores) => {
          if (cancelled) return;

          const filas: Record<string, string>[] = Array.isArray(jugadores)
            ? jugadores
            : jugadores?.data || [];

          setSheetData(
            filas.filter((fila) => !isHiddenPlayer(fila.NOMBRE, fila.APODO)),
          );

          /* Enlace directo /individual?player=JUG-XX */
          /* Traducido: un enlace guardado con un ID viejo (JUG-54) sigue
             abriendo a su jugador. */
          /* 01/12/2026: cualquiera de las tres llaves (?player, ?jugador, ?nombre): lib/jugador-url.ts. */
          const delEnlace = jugadorPedido(window.location.search);
          const pedido = delEnlace.id || null;
          /* Desde Data análisis llega el nombre de Wyscout («J. Rajado»). */
          const porNombre = delEnlace.nombre || null;
          const wanted = pedido
            ? idVigente(pedido)
            : porNombre
              ? (players.find((p) => mismoJugador(p.name, porNombre))?.idJugador ??
                /* 01/12/2026: también por el apodo de la hoja («Lamini» → su nombre completo): así llegan Ctrl+K y Sesión de hoy. */
                (() => {
                  const fila = filas.find((f) => mismoJugador(f.APODO || "", porNombre) || mismoJugador(f.NOMBRE || "", porNombre));
                  return fila ? (players.find((p) => mismoJugador(p.name, fila.NOMBRE || "") || (fila.APODO ? mismoJugador(p.name, fila.APODO) : false))?.idJugador ?? null) : null;
                })())
              : null;

          /* 07/11/2026: ?pestana=mejora abre directamente esa pestaña
             (desde /identidad-posicional, del puesto a su plan de trabajo). */
          const pestanaPedida = new URLSearchParams(window.location.search).get("pestana");
          const pestana = TABS.find((t) => t.key === pestanaPedida)?.key ?? "perfil";

          /* 16/11/2026 (ronda 18): ?nuevo=seguimiento abre el formulario de
             «Nuevo seguimiento» con el jugador ya elegido (desde Calendario,
             Dashboard Seguimiento, Valoraciones, Emocional…). */
          const nuevo = new URLSearchParams(window.location.search).get("nuevo") === "seguimiento";
          /* 14/12/2026 (2.ª vuelta, análisis): ?volver=/calendar (sólo rutas de la app)
             deja en el formulario un enlace de vuelta a la pantalla de origen. */
          const volver = new URLSearchParams(window.location.search).get("volver") ?? "";
          if (nuevo && /^\/[a-z_-]+$/i.test(volver)) setVolverA(volver);

          if (wanted && players.some((p) => p.idJugador === wanted)) {
            setSelectedId(wanted);
            setActiveTab(nuevo ? "seguimiento" : pestana);

            if (nuevo) {
              const vacio = {
                FECHA: "",
                OBJETIVO_OFENSIVO: "",
                OBJETIVO_DEFENSIVO: "",
                OBJETIVO_MENTAL: "",
                FEEDBACK: "",
                QUIEN: "",
                MODALIDAD: "",
                MOMENTO: "",
                ESTRATEGIA: "",
              };
              setEditingTracking(null);
              setReplicarEn([]);
              setFotoTracking(vacio);
              setTrackingForm(vacio);
              setShowTrackingForm(true);
            }

            /* 05/12/2026: con un enlace de «Partido a partido» (?ppj, ppm, ppa…) se conservan el jugador, la pestaña y esos parámetros, para que el Área de mejora abra con lo compartido. */
            const conservar = [...new URLSearchParams(window.location.search)].filter(([k]) => k.startsWith("pp") || ["nombre", "player", "jugador", "pestana"].includes(k));
            window.history.replaceState({}, "", conservar.some(([k]) => k.startsWith("pp")) ? `/individual?${new URLSearchParams(conservar).toString()}` : "/individual");
          }
        })
        .catch(falla("la ficha de los jugadores"))
        .finally(listo("jugadores"));

      void traeJson(`/api/rivals?action=seguimiento${fresco}`, {
        forzar,
        alRenovar: (nuevo) => {
          if (!cancelled && Array.isArray(nuevo)) setTrackingData(nuevo as TrackingRecord[]);
        },
      })
        .then((seguimiento) => {
          if (cancelled) return;

          setTrackingData(
            Array.isArray(seguimiento) ? (seguimiento as TrackingRecord[]) : [],
          );
        })
        .catch(falla("el seguimiento"))
        .finally(listo("seguimiento"));

      void traeCsv(SHEET_VIDEOS, {
        forzar,
        alRenovar: (nuevo) => {
          if (!cancelled) setVideoData(parseCSV(nuevo) as VideoItem[]);
        },
      })
        .then((videos) => {
          if (cancelled) return;

          setVideoData(parseCSV(videos) as VideoItem[]);
        })
        .catch(falla("los vídeos"))
        .finally(listo("videos"));

      void traeCsv(SHEET_INFORMES, {
        forzar,
        alRenovar: (nuevo) => {
          if (!cancelled) setReportData(parseCSV(nuevo) as ReportItem[]);
        },
      })
        .then((informes) => {
          if (cancelled) return;

          setReportData(parseCSV(informes) as ReportItem[]);
        })
        .catch(falla("los informes"))
        .finally(listo("informes"));
    }

    carga();

    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  /* ---------------- derivados ---------------- */

  /*
  | El seguimiento, atado a su dueño por NOMBRE.
  |
  | La hoja de seguimiento guarda ID y nombre, y los JUG-XX se han renumerado:
  | filtrar por el ID crudo enseñaba en la ficha de uno los seguimientos de
  | otro. Igual que la portada y /individual_proc, se reescribe el ID con la
  | plantilla de ahora (la de la hoja, que trae el nombre completo; la lista
  | de esta pantalla lleva apodos y no cruzaría) y el ID viejo que quede se
  | traduce con `idVigente`.
  */
  const trackingAlineado = useMemo(() => {
    const plantilla = sheetData
      .filter((fila) => fila.ID_JUGADOR && fila.NOMBRE)
      .map((fila) => ({ id: fila.ID_JUGADOR, nombre: fila.NOMBRE }));

    /* 08/11/2026: el ID de la lista de esta pantalla está escrito a mano y
       la hoja da de alta después con otro (Hugo de Llanos entró por el
       puente como JUG-55): sin esto, sus registros quedaban con el ID de la
       hoja y la ficha decía «Sin seguimiento» mientras /calendar le daba su
       último registro. Se traduce el ID de la hoja al de la lista por
       NOMBRE, la misma regla que /calendar. */
    /* Sólo los registros que traen NOMBRE: uno sin nombre con un ID que la
       hoja ha dado a otro puede ser de quien lo tuvo antes. */
    const porNombreLista = new Map<string, string>(
      players.map((p) => [normalizePlayerName(p.name), p.idJugador]),
    );

    /* 10/11/2026: el ID de la hoja (ya alineado) pasa al de la lista por el
       NOMBRE que la hoja le da a ese ID, antes que por `idVigente`: la hoja
       dio el JUG-52 a Hugo, e `idVigente` lo mandaba a Óscar (su ID viejo). */
    const porIdHoja = new Map<string, string>(
      plantilla.flatMap((fila) => {
        const id = porNombreLista.get(normalizePlayerName(fila.nombre));

        return id ? [[fila.id, id] as [string, string]] : [];
      }),
    );

    return alineaSeguimiento(trackingData, plantilla).map((fila) => {
      const vigente = porIdHoja.get(fila.ID_JUGADOR) ?? idVigente(fila.ID_JUGADOR);
      const porNombre = fila.NOMBRE ? porNombreLista.get(normalizePlayerName(fila.NOMBRE)) : undefined;
      const id = porNombre ?? vigente;

      return id === fila.ID_JUGADOR ? fila : { ...fila, ID_JUGADOR: id };
    });
  }, [trackingData, sheetData]);

  const mergedPlayers = useMemo<MergedPlayer[]>(() => {
    return players.map((p) => {
      /* El ID de esta lista está escrito a mano y la hoja renumera: si la
         hoja ya tiene al jugador con otro ID (Hugo de Llanos entró por el
         puente como JUG-55 y la hoja lo dio de alta después), se cruza por
         NOMBRE (los seguimientos ya vienen traducidos en `trackingAlineado`). */
      const filaPorNombre = sheetData.find(
        (r) => r.NOMBRE && normalizePlayerName(r.NOMBRE) === normalizePlayerName(p.name),
      );

      const row =
        sheetData.find((r) => idVigente(r.ID_JUGADOR) === p.idJugador) ||
        filaPorNombre ||
        {};

      const sessions = trackingAlineado.filter(
        (t) => t.ID_JUGADOR === p.idJugador,
      );

      const dates = sessions
        .map((s) => parseDate(s.FECHA))
        .filter((d): d is Date => Boolean(d));

      /* La licencia de la hoja manda sobre la marca fija de la lista: la
         misma regla que el Dashboard Plantilla, para que «del Castilla» sea
         la misma cifra en las dos pantallas. */
      const externo =
        "ID_JUGADOR" in row
          ? !esDelCastilla((row as Record<string, string>).NOMBRE || p.name, (row as Record<string, string>).LICENCIA)
          : p.externo;

      const fila = row as Record<string, string>;
      const posicionHoja = fila.POSICION
        ? posicionDe(fila.NOMBRE || p.name, fila.POSICION)
        : "";

      const base = {
        ...p,
        externo,
        puesto: posicionHoja ? nombrePuesto(posicionHoja) : p.position,
        linea: lineaDelPuesto(posicionHoja, p.position),

        conBalon: row.CON_BALON || DEFAULT_CON_BALON,
        sinBalon: row.SIN_BALON || DEFAULT_SIN_BALON,
        mental: row.MENTAL || DEFAULT_MENTAL,
        hudlPerfilUrl: row.HUDL_PERFIL_URL || "",

        mentalidad: Number(row.MENTALIDAD || 0),
        habitos: Number(row.HABITOS || 0),
        interpretacion: Number(row.INTERPRETACION || 0),
        capacidadFisica: Number(row.CAPACIDAD_FISICA || 0),
        tecnica: Number(row.TECNICA || 0),
      };

      return {
        ...base,

        sessions: pendiente.seguimiento ? null : sessions.length,
        videos: pendiente.videos
          ? null
          : videoData.filter((v) => idVigente(v.ID_JUGADOR) === p.idJugador)
              .length,
        hasReport: pendiente.informes
          ? null
          : reportData.some((r) => idVigente(r.ID_JUGADOR) === p.idJugador),
        score: averageScore(base),
        /* 10/11/2026: «último» es lo fechado hasta hoy; lo de después, programado. */
        lastSession: dates.some((d) => d.getTime() <= HOY_FIN)
          ? new Date(Math.max(...dates.filter((d) => d.getTime() <= HOY_FIN).map((d) => d.getTime())))
          : null,
        programado: dates.some((d) => d.getTime() > HOY_FIN)
          ? new Date(Math.min(...dates.filter((d) => d.getTime() > HOY_FIN).map((d) => d.getTime())))
          : null,
      };
    });
  }, [sheetData, trackingAlineado, videoData, reportData, pendiente]);

  /* La ficha se deriva del id: así nunca queda desfasada tras editar o recargar. */
  const selected = useMemo(
    () => mergedPlayers.find((p) => p.idJugador === selectedId) ?? null,
    [mergedPlayers, selectedId],
  );

  /*
  | Lo que BeSoccer sabe de nuestra plantilla.
  |
  | Se pide una vez por pestaña y se comparte; si no está el documento, el
  | bloque de la ficha no se pinta y ya está.
  */
  const { doc: besoccerDoc } = useCastillaBesoccer();

  const besoccerDelJugador = useMemo(
    () => buscaBesoccer(besoccerDoc, selected?.idJugador),
    [besoccerDoc, selected?.idJugador],
  );

  useBodyScrollLock(Boolean(selected));


  /* Cambiar de jugador reinicia el estado propio de las pestañas. */
  const goToPlayer = useCallback((player: MergedPlayer) => {
    setSelectedId(player.idJugador);
    setVideoCategory("todas");
    setPlayingVideo(null);
  }, []);

  const closePlayer = useCallback(() => {
    setSelectedId(null);
    setVideoCategory("todas");
    setPlayingVideo(null);
  }, []);

  const stats = useMemo(() => {
    /* Las cifras siguen al filtro Todos / Castilla / Otros (05/11/2026): con
       «Castilla» marcaban 45 jugadores y la media de todos. */
    const todos = teamFilter === "todos";
    const enFiltro = todos ? mergedPlayers : mergedPlayers.filter((p) => (teamFilter === "castilla" ? !p.externo : p.externo));

    const rated = enFiltro.filter((p) => p.score > 0);

    /* 16/11/2026: los porteros llevan un registro independiente y no
       cuentan en las cifras de seguimiento (`esPortero`, lib/seguimiento):
       ni en «con algún seguimiento», ni en el total, ni en la mediana. */
    const deCampo = enFiltro.filter((p) => !esPortero(p.linea));
    const porteros = new Set(mergedPlayers.filter((p) => esPortero(p.linea)).map((p) => p.idJugador));

    const ultimas = deCampo
      .map((p) => p.lastSession?.getTime() ?? 0)
      .filter((t) => t > 0);

    /* Referencias de las cifras (07/11/2026): mediana de seguimientos por
       jugador y el tramo de las medias de competencias. */
    /* 17/11/2026: la misma mediana que el Dashboard Seguimiento (lib/seguimiento). */
    const medianaSeg = coma(medianaSeguimientos(deCampo.map((p) => p.sessions ?? 0)));
    const notas = rated.map((p) => p.score);
    /* 27/11/2026 (análisis y marketing, ronda 11): la nota del scout con la
       misma base que el mapa y el seguimiento (los de campo); los porteros,
       aparte y con su rótulo. */
    const ratedCampo = rated.filter((p) => !esPortero(p.linea));
    const ratedPorteros = rated.filter((p) => esPortero(p.linea));
    const notasCampo = ratedCampo.map((p) => p.score);
    const scoutCampo = {
      n: ratedCampo.length,
      avg: notasCampo.length ? notasCampo.reduce((a, b) => a + b, 0) / notasCampo.length : 0,
      min: notasCampo.length ? Math.min(...notasCampo) : 0,
      max: notasCampo.length ? Math.max(...notasCampo) : 0,
      /* Cuántos de campo en cada color de la leyenda (los cortes de scoreColorHex). */
      bandas: [
        notasCampo.filter((v) => v >= 8).length,
        notasCampo.filter((v) => v >= 6.5 && v < 8).length,
        notasCampo.filter((v) => v >= 5 && v < 6.5).length,
        notasCampo.filter((v) => v < 5).length,
      ] as const,
    };
    const scoutPorteros = {
      n: ratedPorteros.length,
      de: enFiltro.length - deCampo.length,
      avg: ratedPorteros.length ? ratedPorteros.reduce((a, p) => a + p.score, 0) / ratedPorteros.length : 0,
    };

    return {
      todos,
      scoutCampo,
      scoutPorteros,
      medianaSeg,
      minScore: notas.length ? Math.min(...notas) : 0,
      maxScore: notas.length ? Math.max(...notas) : 0,
      players: enFiltro.length,
      /* La cohorte de lib/fichajes, la misma que el Dashboard Plantilla. */
      castilla: cohorteCastilla(mergedPlayers, (p) => p.name, (p) => (p.externo ? "otro" : undefined)).length,
      ratedCastilla: rated.filter((p) => !p.externo).length,
      ultimoRegistro: ultimas.length ? new Date(Math.max(...ultimas)) : null,
      externos: mergedPlayers.filter((p) => p.externo).length,
      rated: rated.length,
      deCampo: deCampo.length,
      tracked: deCampo.filter((p) => (p.sessions ?? 0) > 0).length,
      /* 20/11/2026 (ronda 5, análisis): la misma cuenta que el Dashboard
         Seguimiento: registros con fecha hasta hoy (lo programado no cuenta)
         de la población del filtro. */
      sessions: (() => {
        const hastaHoy = (t: TrackingRecord) => {
          const d = parseDate(t.FECHA);
          return d !== null && d !== undefined && d.getTime() <= HOY_FIN;
        };
        const ids = new Set(deCampo.map((p) => p.idJugador));

        return todos
          ? trackingAlineado.filter((t) => !porteros.has(t.ID_JUGADOR) && hastaHoy(t)).length
          : trackingAlineado.filter((t) => ids.has(t.ID_JUGADOR) && hastaHoy(t)).length;
      })(),
      videos: videoData.length,
      reports: reportData.length,
      withVideos: mergedPlayers.filter((p) => (p.videos ?? 0) > 0).length,
      withReport: mergedPlayers.filter((p) => p.hasReport).length,
      avg: rated.length
        ? rated.reduce((acc, p) => acc + p.score, 0) / rated.length
        : 0,
    };
  }, [mergedPlayers, trackingAlineado, videoData, reportData, teamFilter]);

  /* 30/10/2026: la misma regla que /calendar y /individual_proc
     (lib/seguimiento): jugadores de campo del Castilla sin ningún registro
     en los últimos 14 días, hoy incluido. */
  const [hoy] = useState(() => new Date());

  /* Vitamina de la semana (02/01/2027, idea de X 2120497146818384039-1): un solo documento para la ficha y la plantilla, que están a la vez en pantalla. */
  const vitaminas = useVitaminas();
  const jugadoresVitamina = useMemo(
    () =>
      mergedPlayers
        .filter((p) => !p.externo)
        .map((p) => ({ nombre: p.name, apodo: sheetData.find((r) => idVigente(r.ID_JUGADOR) === p.idJugador)?.APODO || undefined, jugador: p })),
    [mergedPlayers, sheetData],
  );

  /* 20/11/2026 (ronda 5, marketing): la banda «A quién toca seguir» enseña
     los seis que más tiempo llevan; el resto, tras «Ver los N». */
  const [verTodosSeguir] = useState(false);
  /* 27/12/2026 (fútbol: «dejar 6 filas con “Ver los 15”»): la lista de «A quién toca seguir», abierta o no. */
  const [verLosAtrasados, setVerLosAtrasados] = useState(false);

  const sinSeguimiento = useMemo(() => {
    if (pendiente.seguimiento || pendiente.jugadores || trackingData.length === 0) return [];

    const plantilla = mergedPlayers.map((p) => ({
      id: p.idJugador,
      nombre: nombreVisible(p.name),
      esCastilla: !p.externo,
      posicion: p.linea,
      jugador: p,
    }));

    return sinSeguimientoReciente(trackingAlineado, plantilla, hoy, (fecha) => recordDateKey(fecha));
  }, [mergedPlayers, trackingAlineado, trackingData.length, pendiente.seguimiento, pendiente.jugadores, hoy]);

  /* 16/11/2026 (ronda 18): nota de los tres últimos y minutos, por jugador,
     de Valoraciones; los posibles son 90′ por partido de la temporada. */
  /* 27/11/2026 (fútbol, ronda 9): la misma cuenta que el Dashboard de
     plantilla (`minutosDeValoraciones`: sin partidos ocultos ni futuros y por
     el ID vigente). Antes sumaba todo lo guardado y no casaban. */
  const cuentaValoraciones = useMemo(
    () => (ratingsSeason ? minutosDeValoraciones(partidosDeLiga(ratingsSeason, HOY_ISO)) : null),
    [ratingsSeason],
  );
  /* 07/12/2026 (jueces: Pitarch, 7,3 aquí y 7,8 en /ratings): la media de las 3 últimas, con la misma función y la misma temporada que /ratings (lib/ratings/compute.ts). */
  const resumenesValoraciones = useMemo(() => (ratingsSeason ? summarizeAll(temporadaQueCuenta(ratingsSeason, HOY_ISO)) : null), [ratingsSeason]);
  /* 07/12/2026 (los tres jueces): qué fuente aún no tiene nuestro último partido (la misma respuesta que <PendienteFuente>). */
  const fuentesAlDia = useFuentesAlDia();
  /* El último partido con notas de la temporada que cuenta: «hasta el 6/12, contra Real Jaén» (la cabecera de la lista). */
  const hastaValoraciones = useMemo(() => {
    if (!ratingsSeason) return "";
    const partidos = Object.values(temporadaQueCuenta(ratingsSeason, HOY_ISO).matches)
      .filter((m) => Object.values(m.players ?? {}).some((p) => p.rating > 0))
      .map((m) => m.match)
      .sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const ultimo = partidos[partidos.length - 1];
    if (!ultimo?.date) return "";
    const [, mes, dia] = ultimo.date.slice(0, 10).split("-");
    return `hasta el ${Number(dia)}/${Number(mes)}${ultimo.opponent ? `, contra ${ultimo.opponent}` : ""}`;
  }, [ratingsSeason]);
  const rinde = useMemo(() => {
    const m = new Map<string, Rinde>();
    if (!cuentaValoraciones) return m;
    const ultimoPartido = fuentesAlDia?.ultimo ?? null;
    const faltan = ultimoPartido ? (fuentesAlDia?.pendientes ?? []) : [];
    const fechaUltimo = ultimoPartido?.fecha.slice(0, 10) ?? "";

    cuentaValoraciones.porJugador.forEach((c, id) => {
      const resumen = resumenesValoraciones?.get(id);
      const ultimas = mediaUltimas(resumen, 3);
      m.set(id, {
        ultimas3: ultimas.media,
        nUltimas: ultimas.cuantas,
        nNotas: resumen?.played ?? c.notas.length,
        pendiente:
          faltan.length && fechaUltimo && resumen?.entries.some((e) => e.match.date?.slice(0, 10) === fechaUltimo && ((Number(e.entry.minutes) || 0) > 0 || e.entry.starter || e.entry.rating > 0))
            ? { fuentes: faltan.map((x) => NOMBRE_FUENTE_DATOS[x]).join(" y "), partido: `${Number(fechaUltimo.slice(8, 10))}/${Number(fechaUltimo.slice(5, 7))}${ultimoPartido?.rival ? `, ${ultimoPartido.rival}` : ""}` }
            : undefined,
        minutos: c.minutos,
        posibles: cuentaValoraciones.posibles,
      });
    });

    return m;
  }, [cuentaValoraciones, resumenesValoraciones, fuentesAlDia]);

  const posiblesValoraciones = cuentaValoraciones?.posibles ?? 0;

  /* 16/11/2026 (ronda 18): lo primero, un gráfico con conclusión: días desde
     el último seguimiento de cada jugador de campo del Castilla, con la raya
     de los 14 días del aviso y la mediana. Misma población que las cifras. */
  const diasCampo = useMemo(() => {
    if (pendiente.seguimiento || pendiente.jugadores || trackingData.length === 0) return null;

    const filas = mergedPlayers
      .filter((p) => !p.externo && !esPortero(p.linea) && p.sessions !== null)
      .map((p) => ({ jugador: p, dias: diasDesdeSeguimiento(p) }))
      .sort((a, b) => (b.dias ?? 9999) - (a.dias ?? 9999) || a.jugador.name.localeCompare(b.jugador.name, "es"));

    if (filas.length === 0) return null;

    const conDias = filas.map((f) => f.dias).filter((d): d is number => d !== null).sort((a, b) => a - b);
    const mitad = Math.floor(conDias.length / 2);
    const mediana = conDias.length
      ? conDias.length % 2
        ? conDias[mitad]
        : Math.round((conDias[mitad - 1] + conDias[mitad]) / 2)
      : null;
    const tope = Math.max(2 * DIAS_SIN_SEGUIMIENTO, ...conDias);
    const fuera = filas.filter((f) => f.dias === null || f.dias > DIAS_SIN_SEGUIMIENTO).length;

    return { filas, mediana, tope, fuera };
  }, [mergedPlayers, trackingData.length, pendiente.seguimiento, pendiente.jugadores]);

  /* La base de «X de N jugadores» sigue al filtro de equipo: con «Castilla»
     elegido, 1 vídeo es «1 de 21 del Castilla» y no «1 de 40». */
  const base = useMemo(() => {
    const lista =
      teamFilter === "castilla"
        ? mergedPlayers.filter((p) => !p.externo)
        : teamFilter === "externos"
          ? mergedPlayers.filter((p) => p.externo)
          : mergedPlayers;

    return {
      n: lista.length,
      conVideos: lista.filter((p) => (p.videos ?? 0) > 0).length,
      conInforme: lista.filter((p) => p.hasReport).length,
      conFicha: lista.filter((p) => p.score > 0).length,
      de:
        teamFilter === "castilla"
          ? " del Castilla"
          : teamFilter === "externos"
            ? " de otros equipos"
            : "",
    };
  }, [mergedPlayers, teamFilter]);

  /*
  | Lo que se teclea entra al momento en la caja; la lista se rehace
  | después, y sin bloquear. Son cientos de fichas filtrándose con cada
  | tecla, y hasta ahora el cursor se quedaba atrás al escribir deprisa.
  */
  const searchDiferido = useDeferredValue(search);

  /* Lista tras buscador y filtro de equipo: alimenta también los contadores. */
  const baseList = useMemo(() => {
    const query = normalize(searchDiferido);

    return mergedPlayers.filter((p) => {
      if (
        query &&
        !normalize(p.name).includes(query) &&
        !normalize(p.puesto).includes(query)
      ) {
        return false;
      }

      if (teamFilter === "castilla" && p.externo) return false;
      if (teamFilter === "externos" && !p.externo) return false;

      return true;
    });
  }, [mergedPlayers, searchDiferido, teamFilter]);

  const filtered = useMemo(() => {
    const list = baseList.filter(
      (p) => lineFilter === "todas" || p.linea === lineFilter,
    );

    if (sortBy === "nombre") {
      return [...list].sort((a, b) => a.name.localeCompare(b.name, "es"));
    }

    if (sortBy === "seguimientos") {
      return [...list].sort((a, b) => (b.sessions ?? 0) - (a.sessions ?? 0));
    }

    if (sortBy === "valoracion") {
      /* 14/12/2026 (2.ª vuelta, análisis: Izan Regueira, 1′): quien apenas ha jugado
         (menos de 45′ en Valoraciones) es tendencia y va al final, no entre los mejor valorados. */
      const corto = (p: MergedPlayer) => {
        const r = rinde.get(p.idJugador);
        return r ? r.minutos > 0 && r.minutos < MINUTOS_TENDENCIA : false;
      };
      return [...list].sort((a, b) => Number(corto(a)) - Number(corto(b)) || b.score - a.score);
    }

    /* 07/11/2026: los que llevan más tiempo sin seguimiento, primero (sin ninguno, arriba del todo). */
    if (sortBy === "atrasados") {
      const dias = (p: MergedPlayer) => diasDesdeSeguimiento(p) ?? Number.MAX_SAFE_INTEGER;
      return [...list].sort((a, b) => Number(Boolean(a.externo)) - Number(Boolean(b.externo)) || dias(b) - dias(a));
    }

    /* Sin otro orden, el Castilla va primero y los de otros equipos al final
       (el orden relativo de cada grupo se conserva); dentro, los que toca
       seguir delante, para que el aviso de arriba se vea en la rejilla. */
    return [...list].sort(
      (a, b) =>
        Number(Boolean(a.externo)) - Number(Boolean(b.externo)) ||
        Number(estaSinSeguir(b)) - Number(estaSinSeguir(a)),
    );
  }, [baseList, lineFilter, sortBy, rinde]);

  /*
  | 07/12/2026 (análisis y marketing, 2.ª ronda): /ratings cuenta a todos los que
  | tienen nota (Lezcano y Navascues, 8 defensas) y esta lista sólo a los de la
  | plantilla elegida (6). Se dice quién tiene nota y no está aquí, y por qué.
  */
  const fueraConNota = useMemo(() => {
    if (!resumenesValoraciones) return [] as { nombre: string; otroEquipo: boolean }[];
    const aqui = new Set(baseList.map((p) => p.idJugador));
    const salida: { nombre: string; otroEquipo: boolean }[] = [];
    resumenesValoraciones.forEach((r, id) => {
      if (r.played <= 0 || aqui.has(id)) return;
      const p = mergedPlayers.find((m) => m.idJugador === id);
      if (p) salida.push({ nombre: nombreVisible(p.name), otroEquipo: Boolean(p.externo) });
    });
    return salida;
  }, [resumenesValoraciones, baseList, mergedPlayers]);

  const hasFilters =
    Boolean(search) || lineFilter !== "todas" || teamFilter !== "castilla";

  const currentIndex = selected
    ? mergedPlayers.findIndex((p) => p.idJugador === selected.idJugador)
    : -1;

  const previousPlayer =
    currentIndex >= 0
      ? mergedPlayers[
          (currentIndex - 1 + mergedPlayers.length) % mergedPlayers.length
        ]
      : null;

  const nextPlayer =
    currentIndex >= 0
      ? mergedPlayers[(currentIndex + 1) % mergedPlayers.length]
      : null;

  useEffect(() => {
    if (!selected) return;

    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;

      const typing =
        target &&
        ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);

      if (e.key === "Escape" && !anyFormOpen) {
        closePlayer();
        return;
      }

      if (anyFormOpen || typing) return;

      if (e.key === "ArrowLeft" && previousPlayer) goToPlayer(previousPlayer);
      if (e.key === "ArrowRight" && nextPlayer) goToPlayer(nextPlayer);
    };

    window.addEventListener("keydown", handleKey);

    return () => window.removeEventListener("keydown", handleKey);
  }, [selected, previousPlayer, nextPlayer, anyFormOpen, goToPlayer, closePlayer]);

  const playerTracking = useMemo(() => {
    if (!selected) return [];

    return trackingAlineado
      .filter((item) => item.ID_JUGADOR === selected.idJugador)
      .sort((a, b) => {
        const da = parseDate(a.FECHA)?.getTime() ?? 0;
        const db = parseDate(b.FECHA)?.getTime() ?? 0;

        return db - da;
      });
  }, [trackingAlineado, selected]);

  const filtroSegActivo: FiltroSeguimiento = selected && filtroSeg.id === selected.idJugador ? filtroSeg.f : {};

  const trackingGroups = useMemo(() => {
    const groups: { key: string; label: string; items: TrackingRecord[] }[] = [];

    playerTracking.forEach((item) => {
      const date = parseDate(item.FECHA);

      const key = date
        ? `${date.getFullYear()}-${date.getMonth()}`
        : "sin-fecha";

      const label = date
        ? capitalize(
            date.toLocaleDateString("es-ES", {
              month: "long",
              year: "numeric",
            }),
          )
        : "Sin fecha";

      const group = groups.find((g) => g.key === key);

      if (group) group.items.push(item);
      else groups.push({ key, label, items: [item] });
    });

    return groups;
  }, [playerTracking]);

  const playerVideos = useMemo(() => {
    if (!selected) return [];

    return videoData
      .filter((item) => idVigente(item.ID_JUGADOR) === selected.idJugador)
      .sort((a, b) => {
        const da = parseDate(a.FECHA)?.getTime() ?? 0;
        const db = parseDate(b.FECHA)?.getTime() ?? 0;

        return db - da;
      });
  }, [videoData, selected]);

  const exportaPdf = useCallback(
    async (claves: TabKey[]) => {
      if (!selected || exportando) return;

      /* En la ficha completa, lo que no tiene dato no se nombra: sin vídeos
         ni informe, esas páginas sólo decían «no hay». */
      if (claves.length > 1) {
        claves = claves.filter(
          (clave) => !(clave === "videos" && playerVideos.length === 0) && !(clave === "informe" && !selected.hasReport),
        );
      }

      setMenuPdf(false);
      setExportando(claves);
      setPasoPdf("Preparando la ficha…");

      const jugador = nombreVisible(selected.name);
      const alcance = claves.length > 1 ? "Ficha completa" : (TABS.find((t) => t.key === claves[0])?.label ?? "Ficha");

      /*
      | En segundo plano (08/11/2026), como las de ABP: la píldora enseña el
      | progreso y avisa al terminar. Esta fotografía la ficha que está a la
      | vista (`pantalla`): si se pulsa un enlace mientras tanto, se va en
      | cuanto acaban las fotos; montar el PDF ya no necesita la pantalla.
      */
      encargaDescarga({
        titulo: `PDF · ${alcance} de ${jugador}`,
        vuelta: "/individual",
        pantalla: true,
        tarea: async ({ avanza, sueltaPantalla }) => {
          try {
            /* Que React monte las pestañas; esperar a sus datos lo hace exportaFichaPdf. */
            await new Promise((listo) => setTimeout(listo, 300));

            const secciones = claves
              .map((clave) => ({
                titulo: TABS.find((t) => t.key === clave)?.label ?? clave,
                nodo: document.querySelector<HTMLElement>(`[data-ficha-seccion="${clave}"]`),
              }))
              .filter((s): s is { titulo: string; nodo: HTMLElement } => Boolean(s.nodo));

            const { exportaFichaPdf } = await import("@/lib/export/fichaPdf");

            const hecho = await exportaFichaPdf({
              jugador,
              alcance,
              secciones,
              alPaso: (texto, fraccion) => {
                setPasoPdf(texto);
                avanza(texto, fraccion);
              },
              alSoltar: () => {
                setExportando(null);
                setPasoPdf(null);
                sueltaPantalla();
              },
            });

            return { blob: hecho.blob, nombre: hecho.nombre };
          } finally {
            setExportando(null);
            setPasoPdf(null);
          }
        },
      });
    },
    [selected, exportando, playerVideos.length],
  );

  const videoCategories = useMemo(
    () =>
      Array.from(
        new Set(playerVideos.map((v) => v.CATEGORIA).filter(Boolean)),
      ),
    [playerVideos],
  );

  const shownVideos =
    videoCategory === "todas"
      ? playerVideos
      : playerVideos.filter((v) => v.CATEGORIA === videoCategory);

  const playerReport = selected
    ? reportData.find(
        (item) => idVigente(item.ID_JUGADOR) === selected.idJugador,
      )
    : null;

  /* Los nombres del seleccionado, para que sus clips se crucen por nombre
     (ver `esDelJugador` en /api/coding/sesiones) y no por un ID renumerable. */
  const nombresSeleccionado = useMemo(() => {
    if (!selected) return [];

    const fila = sheetData.find(
      (r) => idVigente(r.ID_JUGADOR) === selected.idJugador,
    );

    return [selected.name, fila?.NOMBRE ?? "", fila?.APODO ?? ""].filter(
      Boolean,
    );
  }, [sheetData, selected]);

  /* Vídeos (05/12/2026): cuántos clips de Opta y cortes del coding tiene, para un solo estado vacío. */
  const [cuentaClipsOpta, setCuentaClipsOpta] = useState<number | null>(null);
  const [cuentaCortes, setCuentaCortes] = useState<number | null>(null);
  const [cuentaGoles, setCuentaGoles] = useState<number | null>(null);
  /* Perfil e Informe (05/12/2026, expertos): las fortalezas y carencias de Área de mejora, con su base («Destaca / Le falta» y el borrador); Wyscout sólo se pide con una de las dos abierta. */
  const mejoraInforme = useResumenMejora(selected?.name ?? "", undefined, Boolean(selected) && (ver("informe") || ver("perfil")));

  const playerRatings = useMemo(
    () => (selected ? playerEntries(ratingsSeason, selected.idJugador) : []),
    [ratingsSeason, selected],
  );

  /* ---------------- acciones ---------------- */

  const openPlayer = (player: MergedPlayer) => {
    goToPlayer(player);
    setActiveTab("perfil");
  };

  const openTrackingForm = (record?: TrackingRecord) => {
    setEditingTracking(record || null);
    setReplicarEn([]);

    const inicial = {
      FECHA: fechaParaInput(record?.FECHA),
      OBJETIVO_OFENSIVO: record?.OBJETIVO_OFENSIVO || "",
      OBJETIVO_DEFENSIVO: record?.OBJETIVO_DEFENSIVO || "",
      OBJETIVO_MENTAL: record?.OBJETIVO_MENTAL || "",
      FEEDBACK: record?.FEEDBACK || "",
      QUIEN: record?.QUIEN || "",
      MODALIDAD: record?.MODALIDAD || "",
      MOMENTO: record?.MOMENTO || "",
      ESTRATEGIA: record?.ESTRATEGIA || "",
    };

    setFotoTracking(inicial);

    setTrackingForm(inicial);

    setShowTrackingForm(true);
  };

  /* 27/11/2026 (ronda 9): «Registrar» de cada ficha: su ficha abierta en
     Seguimiento con el formulario nuevo ya puesto. */
  const registrarDe = (player: MergedPlayer) => {
    goToPlayer(player);
    setActiveTab("seguimiento");
    openTrackingForm();
  };

  const openVideoForm = (video?: VideoItem) => {
    setEditingVideo(video || null);

    const inicial = {
      CATEGORIA: video?.CATEGORIA || "",
      TITULO: video?.TITULO || "",
      DESCRIPCION: video?.DESCRIPCION || "",
      URL_VIDEO: video?.URL_VIDEO || "",
      FECHA: fechaParaInput(video?.FECHA),
    };

    setFotoVideo(inicial);

    setVideoForm(inicial);

    setShowVideoForm(true);
  };

  const openProfileForm = () => {
    if (!selected) return;

    const inicial = {
      conBalon:
        selected.conBalon === DEFAULT_CON_BALON ? "" : selected.conBalon || "",
      sinBalon:
        selected.sinBalon === DEFAULT_SIN_BALON ? "" : selected.sinBalon || "",
      mental: selected.mental === DEFAULT_MENTAL ? "" : selected.mental || "",
      hudlPerfilUrl: selected.hudlPerfilUrl || "",
      mentalidad: String(selected.mentalidad || ""),
      habitos: String(selected.habitos || ""),
      interpretacion: String(selected.interpretacion || ""),
      capacidadFisica: String(selected.capacidadFisica || ""),
      tecnica: String(selected.tecnica || ""),
    };

    setFotoProfile(inicial);

    setProfileForm(inicial);

    setShowProfileForm(true);
  };

  const openReportForm = () => {
    const inicial = {
      RESUMEN_EJECUTIVO: playerReport?.RESUMEN_EJECUTIVO || "",
      FORTALEZAS_INFORME: playerReport?.FORTALEZAS_INFORME || "",
      ASPECTOS_MEJORA_INFORME: playerReport?.ASPECTOS_MEJORA_INFORME || "",
      OBJETIVOS: playerReport?.OBJETIVOS || "",
      OBSERVACIONES_FINALES: playerReport?.OBSERVACIONES_FINALES || "",
    };

    setFotoReport(inicial);

    setReportForm(inicial);

    setShowReportForm(true);
  };

  /* Todas las escrituras van al mismo Apps Script con text/plain. */
  /*
  | El Apps Script contesta a veces con la página de error de Google («No se
  | puede abrir el archivo en estos momentos») en vez de JSON (16/10/2026).
  | Esto sólo se usa para editar y borrar, que se pueden repetir sin duplicar
  | nada: se reintenta tres veces. Crear un seguimiento va por `creaSeguimientos`, que mira en
  | la hoja antes de repetir.
  */
  const postToScript = async (payload: Record<string, string>) => {
    let ultimo = "";

    /* Sólo se repite lo que no duplica: editar y eliminar. Crear (un vídeo) va una vez. */
    const intentos = /^(editar|eliminar)/.test(payload.action ?? "") ? 3 : 1;

    for (let intento = 0; intento < intentos; intento += 1) {
      if (intento) await new Promise((r) => setTimeout(r, intento * 3000));

      try {
        const response = await fetch(APPS_SCRIPT_URL, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify(payload),
        });

        const text = await response.text();

        return JSON.parse(text);
      } catch {
        ultimo = "la hoja no ha contestado bien";
      }
    }

    return { success: false, error: intentos > 1 ? `${ultimo} (probado ${intentos} veces)` : ultimo };
  };

  const saveTracking = async () => {
    if (!selected || saving) return;

    if (!trackingForm.FECHA) {
      toast.error("La fecha es obligatoria");
      return;
    }

    setSaving(true);

    /* Con más jugadores marcados es grupal: la misma fila en cada uno. */
    const otros = editingTracking ? [] : replicarEn.filter((id) => id !== selected.idJugador);
    const formulario = otros.length ? { ...trackingForm, MODALIDAD: "GRUPAL" } : trackingForm;

    try {
      const payload = editingTracking
        ? {
            action: "editarSeguimiento",
            ID_REGISTRO: editingTracking.ID_REGISTRO,
            ...formulario,
          }
        : {
            action: "crearSeguimiento",
            ID_JUGADOR: selected.idJugador,
            ...formulario,
          };

      /* Crear, con reintentos que no duplican (lib/seguimiento-escribir.ts); editar, por postToScript. */
      const result = editingTracking
        ? await postToScript(payload)
        : await creaSeguimientos([selected.idJugador], formulario, undefined, () => selected.name).then((r) =>
            r.hechos.length ? { success: true, id: r.hechos[0].idRegistro } : { success: false, error: r.fallidos[0]?.motivo },
          );

      if (!result.success) {
        toast.error("Error guardando el seguimiento", { description: result.error });
        return;
      }

      /* `success` no garantiza que la hoja se haya quedado con el texto. */
      const idRegistro = editingTracking?.ID_REGISTRO ?? result.id;

      const verificacion = await verificarGuardado({
        titulo: `Seguimiento · ${nombreVisible(selected.name)}`,
        enviado: payload,
        releer: async () => {
          const respuesta = await fetch(
            `${APPS_SCRIPT_URL}?action=seguimiento`,
            { cache: "no-store" },
          );

          if (!respuesta.ok) return null;

          const filas = await respuesta.json();

          if (!Array.isArray(filas)) return null;

          return (
            filas.find(
              (fila) => String(fila?.ID_REGISTRO) === String(idRegistro),
            ) ?? null
          );
        },
      });

      /* Con pérdidas, el formulario se queda abierto con el texto dentro. */
      if (!verificacion.ok) return;

      if (editingTracking) {
        setTrackingData((prev) =>
          prev.map((r) =>
            r.ID_REGISTRO === editingTracking.ID_REGISTRO
              ? { ...r, ...trackingForm }
              : r,
          ),
        );

        toast.success("Seguimiento actualizado");
      } else {
        setTrackingData((prev) => [
          {
            ID_REGISTRO: result.id,
            ID_JUGADOR: selected.idJugador,
            ...formulario,
          },
          ...prev,
        ]);

        if (otros.length) {
          const r = await creaSeguimientos(otros, formulario, undefined, (id) => mergedPlayers.find((p) => p.idJugador === id)?.name);
          const nombreDe = (id: string) => mergedPlayers.find((p) => p.idJugador === id)?.name ?? id;

          setTrackingData((prev) => [
            ...r.hechos.map((h) => ({ ID_REGISTRO: h.idRegistro, ID_JUGADOR: h.idJugador, ...formulario })),
            ...prev,
          ]);

          if (r.fallidos.length) {
            toast.error(`Guardado en ${1 + r.hechos.length}; faltan ${r.fallidos.length}`, {
              description: r.fallidos.map((f) => `${nombreDe(f.idJugador)}: ${f.motivo}`).join(" · "),
            });
          } else {
            toast.success(`Seguimiento grupal guardado en ${1 + r.hechos.length} jugadores`);
          }
        } else {
          toast.success("Seguimiento guardado");
        }
      }

      borradorTracking.descarta();

      setEditingTracking(null);
      setShowTrackingForm(false);
    } catch (error) {
      console.error(error);
      toast.error("Error de conexión");
    } finally {
      setSaving(false);
    }
  };

  const saveVideo = async () => {
    if (!selected || saving) return;

    if (!videoForm.TITULO.trim() || !videoForm.URL_VIDEO.trim()) {
      toast.error("Título y URL son obligatorios");
      return;
    }

    setSaving(true);

    try {
      const payload = editingVideo
        ? {
            action: "editarVideo",
            ID_VIDEO: editingVideo.ID_VIDEO,
            ...videoForm,
          }
        : {
            action: "crearVideo",
            ID_JUGADOR: selected.idJugador,
            ...videoForm,
          };

      const result = await postToScript(payload);

      if (!result.success) {
        toast.error("Error guardando el vídeo");
        return;
      }

      /* La única lectura de vídeos es el CSV publicado, que va cacheado: se
         comprueban las columnas, no el contenido. */
      const verificacion = await verificarGuardado({
        titulo: `Vídeo · ${videoForm.TITULO}`,
        enviado: payload,
        soloColumnas: true,
        releer: () =>
          releerCsvPublicado(
            SHEET_VIDEOS,
            "ID_VIDEO",
            String(editingVideo?.ID_VIDEO ?? result.id ?? ""),
          ),
      });

      if (!verificacion.ok) return;

      if (editingVideo) {
        setVideoData((prev) =>
          prev.map((v) =>
            v.ID_VIDEO === editingVideo.ID_VIDEO ? { ...v, ...videoForm } : v,
          ),
        );

        toast.success("Vídeo actualizado");
      } else {
        setVideoData((prev) => [
          {
            ID_VIDEO: result.id,
            ID_JUGADOR: selected.idJugador,
            ...videoForm,
          },
          ...prev,
        ]);

        toast.success("Vídeo guardado");
      }

      borradorVideo.descarta();

      setEditingVideo(null);
      setShowVideoForm(false);
    } catch (error) {
      console.error(error);
      toast.error("Error guardando el vídeo");
    } finally {
      setSaving(false);
    }
  };

  /* El perfil se escribe desde dos sitios —el botón y el autoguardado—, así
     que la fila y el parche a la lista se arman una sola vez. */
  const filaPerfil = (valor: typeof profileForm) => ({
    CON_BALON: valor.conBalon,
    SIN_BALON: valor.sinBalon,
    MENTAL: valor.mental,
    HUDL_PERFIL_URL: valor.hudlPerfilUrl,
    MENTALIDAD: valor.mentalidad,
    HABITOS: valor.habitos,
    INTERPRETACION: valor.interpretacion,
    CAPACIDAD_FISICA: valor.capacidadFisica,
    TECNICA: valor.tecnica,
  });

  const aplicaPerfil = (idJugador: string, valor: typeof profileForm) => {
    const patch = filaPerfil(valor);

    setSheetData((prev) => {
      const exists = prev.some((row) => row.ID_JUGADOR === idJugador);

      if (exists) {
        return prev.map((row) =>
          row.ID_JUGADOR === idJugador ? { ...row, ...patch } : row,
        );
      }

      return [...prev, { ID_JUGADOR: idJugador, ...patch }];
    });
  };

  const aplicaInforme = (idJugador: string, valor: typeof reportForm) => {
    setReportData((prev) => {
      const exists = prev.some((r) => r.ID_JUGADOR === idJugador);

      if (exists) {
        return prev.map((r) =>
          r.ID_JUGADOR === idJugador ? { ...r, ...valor } : r,
        );
      }

      return [...prev, { ID_JUGADOR: idJugador, ...valor }];
    });
  };

  const saveProfile = async () => {
    if (!selected || saving) return;

    setSaving(true);

    try {
      const enviado = {
        action: "editarPerfil",
        ID_JUGADOR: selected.idJugador,
        ...filaPerfil(profileForm),
      };

      const result = await postToScript(enviado);

      if (!result.success) {
        toast.error("Error guardando el perfil");
        return;
      }

      const verificacion = await verificarGuardado({
        titulo: `Perfil · ${nombreVisible(selected.name)}`,
        enviado,
        releer: async () => {
          const respuesta = await fetch(`${APPS_SCRIPT_URL}?action=jugadores`, {
            cache: "no-store",
          });

          if (!respuesta.ok) return null;

          const cuerpo = await respuesta.json();

          const filas = Array.isArray(cuerpo) ? cuerpo : cuerpo?.data;

          if (!Array.isArray(filas)) return null;

          return (
            filas.find(
              (fila) =>
                String(fila?.ID_JUGADOR) === String(selected.idJugador),
            ) ?? null
          );
        },
      });

      if (!verificacion.ok) return;

      aplicaPerfil(selected.idJugador, profileForm);

      borradorProfile.descarta();

      setShowProfileForm(false);
      toast.success("Perfil actualizado");
    } catch (error) {
      console.error(error);
      toast.error("Error guardando el perfil");
    } finally {
      setSaving(false);
    }
  };

  const saveReport = async () => {
    if (!selected || saving) return;

    setSaving(true);

    try {
      const enviado = {
        action: "editarInforme",
        ID_JUGADOR: selected.idJugador,
        ...reportForm,
      };

      const result = await postToScript(enviado);

      if (!result.success) {
        toast.error("Error guardando el informe");
        return;
      }

      /* Igual que los vídeos: el informe solo se lee del CSV cacheado. */
      const verificacion = await verificarGuardado({
        titulo: `Informe · ${nombreVisible(selected.name)}`,
        enviado,
        soloColumnas: true,
        releer: () =>
          releerCsvPublicado(
            SHEET_INFORMES,
            "ID_JUGADOR",
            String(selected.idJugador),
          ),
      });

      if (!verificacion.ok) return;

      aplicaInforme(selected.idJugador, reportForm);

      borradorReport.descarta();

      setShowReportForm(false);
      toast.success("Informe guardado");
    } catch (error) {
      console.error(error);
      toast.error("Error guardando el informe");
    } finally {
      setSaving(false);
    }
  };

  /* ---------------- autoguardado y borradores ---------------- */

  /*
  | LO QUE SE ESCRIBE AQUÍ YA NO SE PIERDE (21/09/2026)
  |
  | Los cuatro formularios de la ficha vivían en el estado de React hasta que
  | alguien pulsaba «Guardar»: un clic fuera del modal, la X o «Cancelar» se
  | llevaban el informe entero —cinco textos largos— sin preguntar. Dos redes,
  | según lo que haya dentro:
  |
  |   · **El registro ya existe** → se escribe solo, como en el resto de la
  |     app. La hoja tarda de treinta a setenta segundos en frío, así que el
  |     retardo es más largo que el de siempre: no tiene sentido lanzar una
  |     escritura por cada palabra si la anterior sigue en vuelo.
  |   · **Es un alta** → NO se puede autoguardar: cada pausa crearía una fila
  |     nueva en la hoja, que es la misma razón por la que el alta de un rival
  |     sigue siendo un botón. Lo que protege el texto es el borrador del
  |     navegador, que se ofrece de vuelta al volver a abrir.
  |
  | El autoguardado escribe **sin** releer la hoja para comprobarlo: esa
  | comprobación cuesta otros cuarenta segundos y es la que hace el botón, que
  | es cuando el formulario se cierra. Si el POST falla, `useAutoSave` lo
  | reintenta solo y el indicador de la cabecera lo dice.
  */
  const RETARDO_HOJA = 3000;

  const idSel = selected?.idJugador ?? "";

  /*
  | El último registro abierto de cada formulario, que NO se vacía al cerrar
  | (07/10/2026). Al cerrar la ventana, `editingTracking`/`editingVideo` pasan
  | a null y el último guardado —lo escrito en los tres segundos anteriores, o
  | uno que esperaba reintento— salía con «no hay registro», se daba por bueno
  | y nunca llegaba a la hoja. Abrir otro registro llama a `sync()` antes, así
  | que no hay mezcla.
  */
  const ultimoTracking = useRef("");
  const ultimoVideo = useRef("");
  const ultimoJugador = useRef("");

  useEffect(() => {
    if (editingTracking?.ID_REGISTRO) ultimoTracking.current = editingTracking.ID_REGISTRO;
  }, [editingTracking]);

  useEffect(() => {
    if (editingVideo?.ID_VIDEO) ultimoVideo.current = editingVideo.ID_VIDEO;
  }, [editingVideo]);

  useEffect(() => {
    if (idSel) ultimoJugador.current = idSel;
  }, [idSel]);

  const autoguardaTracking = async (valor: typeof trackingForm) => {
    const id = editingTracking?.ID_REGISTRO || ultimoTracking.current;

    /* Sin registro no se da por guardado: false deja el aviso y el reintento. */
    if (!id) return false;

    const result = await postToScript({
      action: "editarSeguimiento",
      ID_REGISTRO: id,
      ...valor,
    });

    if (!result?.success) return false;

    setTrackingData((prev) => prev.map((r) => (r.ID_REGISTRO === id ? { ...r, ...valor } : r)));
  };

  const autoguardaVideo = async (valor: typeof videoForm) => {
    const id = editingVideo?.ID_VIDEO || ultimoVideo.current;

    if (!id) return false;

    const result = await postToScript({
      action: "editarVideo",
      ID_VIDEO: id,
      ...valor,
    });

    if (!result?.success) return false;

    setVideoData((prev) => prev.map((v) => (v.ID_VIDEO === id ? { ...v, ...valor } : v)));
  };

  const autoguardaPerfil = async (valor: typeof profileForm) => {
    const idSel = ultimoJugador.current;

    if (!idSel) return false;

    const result = await postToScript({
      action: "editarPerfil",
      ID_JUGADOR: idSel,
      ...filaPerfil(valor),
    });

    if (!result?.success) return false;

    aplicaPerfil(idSel, valor);
  };

  const autoguardaInforme = async (valor: typeof reportForm) => {
    const idSel = ultimoJugador.current;

    if (!idSel) return false;

    const result = await postToScript({
      action: "editarInforme",
      ID_JUGADOR: idSel,
      ...valor,
    });

    if (!result?.success) return false;

    aplicaInforme(idSel, valor);
  };

  const autoTracking = useAutoSave({
    value: trackingForm,
    enabled: showTrackingForm && Boolean(editingTracking),
    debounce: RETARDO_HOJA,
    save: autoguardaTracking,
  });

  const autoVideo = useAutoSave({
    value: videoForm,
    enabled: showVideoForm && Boolean(editingVideo),
    debounce: RETARDO_HOJA,
    save: autoguardaVideo,
  });

  const autoProfile = useAutoSave({
    value: profileForm,
    enabled: showProfileForm && Boolean(idSel),
    debounce: RETARDO_HOJA,
    save: autoguardaPerfil,
  });

  const autoReport = useAutoSave({
    value: reportForm,
    enabled: showReportForm && Boolean(idSel),
    debounce: RETARDO_HOJA,
    save: autoguardaInforme,
  });

  /*
  | Abrir un formulario no es una edición.
  |
  | Al sembrarlo con lo que ya hay en la hoja, el valor cambia de golpe y el
  | autoguardado lo tomaría por texto nuevo: reescribiría el registro con lo
  | que acaba de leer. `sync()` lo acepta como punto de partida. El efecto va
  | **después** del hook para poder cancelar el temporizador que aquél acaba de
  | programar.
  */
  const idTracking = editingTracking?.ID_REGISTRO ?? "";
  const idVideo = editingVideo?.ID_VIDEO ?? "";

  const syncTracking = autoTracking.sync;
  const syncVideo = autoVideo.sync;
  const syncProfile = autoProfile.sync;
  const syncReport = autoReport.sync;

  useEffect(() => {
    if (showTrackingForm) syncTracking();
  }, [showTrackingForm, idTracking, syncTracking]);

  useEffect(() => {
    if (showVideoForm) syncVideo();
  }, [showVideoForm, idVideo, syncVideo]);

  useEffect(() => {
    if (showProfileForm) syncProfile();
  }, [showProfileForm, idSel, syncProfile]);

  useEffect(() => {
    if (showReportForm) syncReport();
  }, [showReportForm, idSel, syncReport]);

  /* Una clave por registro: lo que quedó a medias de un jugador no puede
     aparecer al abrir la ficha de otro. */
  const borradorTracking = useBorradorLocal({
    clave: idSel ? `individual:seguimiento:${idTracking || `nuevo:${idSel}`}` : null,
    valor: trackingForm,
    activo: showTrackingForm,
    vacio: (v) =>
      !v.FECHA &&
      !v.FEEDBACK.trim() &&
      !v.OBJETIVO_OFENSIVO.trim() &&
      !v.OBJETIVO_DEFENSIVO.trim() &&
      !v.OBJETIVO_MENTAL.trim(),
  });

  const borradorVideo = useBorradorLocal({
    clave: idSel ? `individual:video:${idVideo || `nuevo:${idSel}`}` : null,
    valor: videoForm,
    activo: showVideoForm,
    vacio: (v) => !v.TITULO.trim() && !v.URL_VIDEO.trim() && !v.DESCRIPCION.trim(),
  });

  const borradorProfile = useBorradorLocal({
    clave: idSel ? `individual:perfil:${idSel}` : null,
    valor: profileForm,
    activo: showProfileForm,
    vacio: (v) =>
      !v.conBalon.trim() && !v.sinBalon.trim() && !v.mental.trim() && !v.hudlPerfilUrl.trim(),
  });

  const borradorReport = useBorradorLocal({
    clave: idSel ? `individual:informe:${idSel}` : null,
    valor: reportForm,
    activo: showReportForm,
    vacio: (v) => !Object.values(v).some((texto) => texto.trim()),
  });

  /*
  | «Deshacer»: vuelve a como estaba al abrir y lo escribe de vuelta.
  |
  | El `flush()` va primero para que no quede en vuelo una escritura de lo
  | tachado que llegase DESPUÉS de la foto y la pisara. Y la foto se envía a
  | mano porque al cerrar el formulario el autoguardado se apaga: sin este
  | envío, lo tecleado se quedaría en la hoja.
  */
  const deshace = async <T,>(
    auto: AutoSaveResult<T>,
    borrador: BorradorLocal<T>,
    foto: T,
    pon: (valor: T) => void,
    escribe: (valor: T) => Promise<boolean | void>,
    cierra: () => void,
  ) => {
    pon(foto);
    cierra();

    borrador.descarta();

    await auto.flush();

    await escribe(foto);
  };

  const deleteTracking = async (idRegistro: string) => {
    if (!(await confirmar("¿Eliminar este seguimiento?"))) return;

    /* Lo pendiente se descarta antes de borrar: si no, el autoguardado
       reescribiría la fila que se acaba de tirar. */
    autoTracking.sync();

    borradorTracking.descarta();

    try {
      const result = await postToScript({
        action: "eliminarSeguimiento",
        ID_REGISTRO: idRegistro,
      });

      if (!result.success) {
        toast.error("No se ha podido eliminar");
        return;
      }

      setTrackingData((prev) =>
        prev.filter((r) => r.ID_REGISTRO !== idRegistro),
      );

      toast.success("Seguimiento eliminado");
    } catch (error) {
      console.error(error);
      toast.error("Error de conexión");
    }
  };

  const deleteVideo = async (idVideo: string) => {
    if (!(await confirmar("¿Eliminar este vídeo?"))) return;

    autoVideo.sync();

    borradorVideo.descarta();

    try {
      const result = await postToScript({
        action: "eliminarVideo",
        ID_VIDEO: idVideo,
      });

      if (!result.success) {
        toast.error("No se ha podido eliminar");
        return;
      }

      setVideoData((prev) => prev.filter((v) => v.ID_VIDEO !== idVideo));

      toast.success("Vídeo eliminado");
    } catch (error) {
      console.error(error);
      toast.error("Error de conexión");
    }
  };

  /* ---------------- bloques de la ficha ---------------- */

  /* Sólo con alguna competencia valorada (07/11/2026, «que no salga vacío»). */
  const competencePanel = selected && METRICS.some((m) => Number(selected[m.key] || 0) > 0) && (
    <Panel title="Perfil competencial" icon={Gauge}>
      <div className="mb-3 flex items-center gap-3">
        <ScoreRing value={selected.score} />

        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-[0.25em] text-white/40">
            Media de competencias
          </p>

          {selected.score > 0 && (
            <p className="text-xs text-white/55">
              Media de las {METRICS.filter((m) => Number(selected[m.key] || 0) > 0).length} competencias que le ha puesto el cuerpo técnico en su ficha (0-10); no es la nota de partido
            </p>
          )}
        </div>
      </div>

      {/* 05/11/2026: fuera el radar pequeño, repetía las cinco barras de debajo. */}

      <div className="mt-3 space-y-2.5">
        {METRICS.filter((metric) => Number(selected[metric.key] || 0) > 0).map((metric) => {
          const value = Number(selected[metric.key] || 0);

          return (
            <div key={metric.key}>
              <div className="mb-1 flex items-baseline justify-between gap-2 text-[11px]">
                <span className="min-w-0 text-white/60">{metric.label}</span>

                <span className="shrink-0 tabular-nums text-white/70">
                  {value}
                  <span className="text-white/25">/10</span>
                </span>
              </div>

              <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${Math.max(0, Math.min(10, value)) * 10}%`,
                    background: scoreColor(value),
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
      {/* 05/12/2026 (expertos: «rojo/verde sin explicación»). */}
      <p className="mt-3 flex flex-wrap gap-x-2.5 gap-y-1 text-[10px] text-white/55">
        <span><b style={{ color: "var(--rmcf-rate-good)" }}>■</b> 8 o más</span>
        <span><b style={{ color: "var(--rmcf-gold-ink)" }}>■</b> 6,5 a 8</span>
        <span><b style={{ color: "var(--rmcf-rate-mid)" }}>■</b> 5 a 6,5</span>
        <span><b style={{ color: "var(--rmcf-rate-low)" }}>■</b> menos de 5</span>
      </p>
    </Panel>
  );

  /* 05/11/2026: sólo las que tienen dato («Vídeos 0» e «Informe —» no decían nada). */
  const hechos = selected
    ? [
        /* 05/12/2026: los seguimientos ya van en la pestaña y en «De un vistazo»: no se repiten aquí. */
        { icon: Video, label: "Vídeos", value: selected.videos ?? 0 },
        { icon: FileText, label: "Informe", value: selected.hasReport ? "Sí" : 0 },
      ].filter((h) => h.value !== 0)
    : [];

  const quickFacts = selected && hechos.length > 0 && (
    <div className={`grid gap-2 ${hechos.length === 1 ? "grid-cols-1" : hechos.length === 2 ? "grid-cols-2" : "grid-cols-3"}`}>
      {hechos.map((fact) => (
        <div
          key={fact.label}
          className="min-w-0 rounded-xl border border-white/10 bg-white/[0.025] px-3 py-2.5 text-center"
        >
          <fact.icon size={13} className="mx-auto text-[#C8A96B]" />

          <p className="mt-1 text-base font-semibold tabular-nums">
            {fact.value}
          </p>

          <p className="truncate text-[9px] uppercase tracking-[0.2em] text-white/30">
            {fact.label}
          </p>
        </div>
      ))}
    </div>
  );

  /* ---------------- render ---------------- */

  return (
    <>
      <main className="min-h-screen overflow-x-clip bg-[#0B0F14] pb-24 text-white">
        <div className="flex min-h-screen w-full">
          <Sidebar />

          <section className="min-w-0 flex-1">
            <Topbar />

            <div className="w-full min-w-0 px-4 py-6 sm:px-6 md:px-8 md:py-8">
              {/* CABECERA */}

              <p className="text-xs uppercase tracking-[0.35em] text-[#C8A96B]">
                <Antetitulo />
              </p>

              <div className="mt-4 flex min-w-0 items-center gap-4">
                {/* El mismo nombre que su entrada del menú (07/11/2026; «Ficha del jugador» desde el 01/12/2026). Lo variable, debajo. */}
                <div className="min-w-0">
                  <h1 className="min-w-0 truncate text-2xl font-semibold md:text-4xl">
                    {nombreEnMenu("/individual", "Ficha del jugador")}
                  </h1>
                  <p className="mt-1 min-w-0 truncate text-sm text-white/55">
                    {selected ? nombreVisible(selected.name) : "Elige un jugador de la plantilla"}
                  </p>
                </div>

                <div className="hidden h-px min-w-0 flex-1 bg-gradient-to-r from-[#C8A96B]/30 via-white/10 to-transparent md:block" />

                {/* La rejilla ya está puesta; esto dice que todavía están
                    bajando los seguimientos, los vídeos o los informes. */}
                {cargandoAlgo && (
                  <span className="hidden shrink-0 items-center gap-2 text-xs text-white/35 sm:flex">
                    <Loader2 size={13} className="animate-spin" />
                    Cargando datos…
                  </span>
                )}

                <button
                  aria-label="Actualizar"
                  onClick={() => setReloadKey((k) => k + 1)}
                  className="flex shrink-0 items-center gap-2 rounded-xl border border-white/10 px-3 py-2 text-xs text-white/50 transition hover:border-[#C8A96B] hover:text-white"
                >
                  <RotateCcw size={13} />
                  <span className="hidden sm:inline">Actualizar</span>
                </button>
              </div>

              {loadError && (
                <div className="mt-6 flex flex-wrap items-center gap-4 rounded-2xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
                  <AlertTriangle size={16} className="shrink-0" />

                  <span className="min-w-0 flex-1">{loadError}</span>

                  <button
                    onClick={() => setReloadKey((k) => k + 1)}
                    className="flex items-center gap-2 rounded-xl border border-red-400/40 px-4 py-2 transition hover:bg-red-500/20"
                  >
                    <RotateCcw size={14} />
                    Reintentar
                  </button>
                </div>
              )}

              {/* 27/12/2026 (fútbol: «la búsqueda queda por debajo de 15 filas, el mapa y tres tarjetas; quien entra
                  aquí viene a abrir una ficha»): el buscador, bajo el título; con texto, los que casan a un toque
                  (y la rejilla de abajo, filtrada igual). */}
              <div className="mt-5 min-w-0 max-w-2xl">
                <div className="flex min-w-0 items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.025] px-4 py-3 transition focus-within:border-[#C8A96B]/60">
                  <Search size={16} className="shrink-0 text-white/30" />

                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar jugador o posición..."
                    aria-label="Buscar jugador o posición"
                    className="w-full min-w-0 bg-transparent text-sm outline-none placeholder:text-white/25"
                  />

                  {search && (
                    <button
                      onClick={() => setSearch("")}
                      aria-label="Borrar la búsqueda"
                      className="shrink-0 text-white/30 transition hover:text-white"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
                {search.trim() && filtered.length > 0 && (
                  <ul className="mt-2 flex min-w-0 flex-wrap gap-1.5" aria-label="Jugadores que casan con la búsqueda">
                    {filtered.slice(0, 6).map((p) => (
                      <li key={p.idJugador} className="min-w-0">
                        <button
                          type="button"
                          onClick={() => openPlayer(p)}
                          className="inline-flex min-h-[32px] max-w-full items-center gap-1.5 rounded-full border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-3 text-xs text-white/85 hover:text-white"
                        >
                          <span className="min-w-0 truncate font-semibold">{nombreVisible(p.name)}</span>
                          <span className="shrink-0 text-white/55">{p.position}</span>
                          <span aria-hidden>›</span>
                        </button>
                      </li>
                    ))}
                    {filtered.length > 6 && (
                      <li>
                        <button
                          type="button"
                          onClick={() => document.getElementById("plantilla-filtros")?.scrollIntoView({ behavior: "smooth", block: "start" })}
                          className="inline-flex min-h-[32px] items-center rounded-full border border-white/15 px-3 text-xs font-semibold text-white/70 hover:text-white"
                        >
                          Ver los {filtered.length} ↓
                        </button>
                      </li>
                    )}
                  </ul>
                )}
              </div>

              {/* SIN SEGUIMIENTO EN 14 DÍAS (misma regla que /calendar).
                  16/11/2026 (ronda 18): un gráfico con su conclusión en el
                  título —días desde el último seguimiento de cada jugador de
                  campo del Castilla, la raya de los 14 días y la mediana— y,
                  en quien se pasa, «Registrar» con el jugador ya elegido. */}
              {diasCampo && (
                <section
                  aria-label="Días desde el último seguimiento"
                  className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-5"
                >
                  {/* 17/12/2026 (estilo visual común, los tres jueces): titular de una línea con la cifra; la partida,
                      el sentido de la barra, la raya, la mediana y los porteros, al ⓘ. */}
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <h2 className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">A quién toca seguir</h2>
                    <InfoTip etiqueta="Cómo se lee: a quién toca seguir">
                      {!pendiente.seguimiento && (
                        <span className="block">{`Partida: ${stats.players} jugadores = ${stats.deCampo} de campo + ${stats.players - stats.deCampo} porteros. Seguimiento y mapa, sobre los ${stats.deCampo} de campo; cada bloque dice su base en el título.`}</span>
                      )}
                      <span className="mt-1 block">Días desde su último seguimiento: menos es mejor; la raya, {DIAS_SIN_SEGUIMIENTO} días. En oro, por encima de la raya; en rojo, el doble o ninguno. Los porteros, en su registro.</span>
                      {diasCampo.mediana !== null && (
                        <span className="mt-1 block">Mediana: {diasCampo.mediana} {diasCampo.mediana === 1 ? "día" : "días"} desde el último seguimiento.</span>
                      )}
                    </InfoTip>
                  </div>
                  <p className="mt-1 text-base font-semibold leading-snug text-white sm:text-lg">
                    {sinSeguimiento.length > 0
                      ? <><span className="font-mono tabular-nums">{sinSeguimiento.length}</span> de <span className="font-mono tabular-nums">{diasCampo.filas.length}</span> llevan más de {DIAS_SIN_SEGUIMIENTO} días sin seguimiento</>
                      : <>Todos los <span className="font-mono tabular-nums">{diasCampo.filas.length}</span> con seguimiento en los últimos {DIAS_SIN_SEGUIMIENTO} días</>}
                  </p>

                  <div className="mt-3 grid min-w-0 items-start gap-x-6 gap-y-4 lg:grid-cols-2">
                  <div className="min-w-0">

                  {/* 20/11/2026 (ronda 5, marketing): los seis que más
                      llevan, y el resto plegado, para que las fichas se vean
                      sin bajar. El orden ya es de más a menos días. */}
                  {/* 20/11/2026 (ronda 7, análisis): de entrada sólo los que pasan de la raya, para que la lista y la cifra del titular sean los mismos. */}
                  <ul className="grid min-w-0 gap-y-1">
                    {(verTodosSeguir || diasCampo.fuera === 0 ? diasCampo.filas : diasCampo.filas.filter((f) => f.dias === null || f.dias > DIAS_SIN_SEGUIMIENTO)).slice(0, verLosAtrasados ? undefined : 6).map(({ jugador, dias }, i) => {
                      const pasa = dias === null || dias > DIAS_SIN_SEGUIMIENTO;
                      const ancho = dias === null ? 100 : Math.max(2, (dias / diasCampo.tope) * 100);
                      const color = dias === null || dias >= 2 * DIAS_SIN_SEGUIMIENTO ? ESTADO.mal : pasa ? "#C8A96B" : "rgb(var(--rmcf-ink-rgb) / .28)";
                      return (
                        <li key={jugador.idJugador} className="group grid min-w-0 grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)_auto] items-center gap-2 text-[11px] sm:grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto]">
                          <button
                            type="button"
                            onClick={() => openPlayer(jugador)}
                            title={`Abrir la ficha de ${jugador.name}`}
                            className={`truncate text-left transition hover:text-[#C8A96B] hover:underline ${pasa ? "font-semibold text-white/90" : "text-white/70"}`}
                          >
                            {nombreVisible(jugador.name)}
                          </button>
                          <span className="relative h-3 min-w-0 rounded-full bg-white/[0.05]">
                            <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${ancho}%`, background: color }} />
                            <span
                              aria-hidden
                              className="absolute -inset-y-0.5 w-px"
                              style={{ left: `${(DIAS_SIN_SEGUIMIENTO / diasCampo.tope) * 100}%`, background: "rgb(var(--rmcf-ink-rgb) / .55)" }}
                            />
                          </span>
                          <span className="flex items-center justify-end gap-1.5 font-mono tabular-nums">
                            <span className={pasa ? "font-semibold text-white/90" : "text-white/60"}>
                              {dias === null ? "ninguno" : dias === 0 ? "hoy" : `${dias} d`}
                            </span>
                            {pasa && (
                              <button
                                type="button"
                                onClick={() => {
                                  openPlayer(jugador);
                                  setActiveTab("seguimiento");
                                  openTrackingForm();
                                }}
                                title={`Nuevo seguimiento de ${jugador.name}`}
                                /* 27/12/2026 (marketing, pendiente de la ronda anterior: «15 botones “+ Registrar” iguales»): a la vista
                                   en los 3 primeros; en el resto, al pasar o tocar la fila (y con el teclado). */
                                className={`inline-flex items-center gap-1 rounded-full border border-[#C8A96B]/50 bg-[#C8A96B]/15 px-2 py-0.5 font-semibold text-[#C8A96B] transition hover:bg-[#C8A96B]/25 ${i < 3 ? "" : "opacity-0 focus-visible:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100"}`}
                              >
                                <Plus size={11} aria-hidden />
                                Registrar
                              </button>
                            )}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                  {(() => {
                    const n = verTodosSeguir || diasCampo.fuera === 0 ? diasCampo.filas.length : diasCampo.filas.filter((f) => f.dias === null || f.dias > DIAS_SIN_SEGUIMIENTO).length;
                    return n > 6 ? (
                      <button
                        type="button"
                        onClick={() => setVerLosAtrasados((v) => !v)}
                        aria-expanded={verLosAtrasados}
                        className="mt-2 mr-2 inline-flex min-h-[36px] items-center rounded-full border border-[#C8A96B]/50 px-3 text-[11px] font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)] transition hover:bg-[#C8A96B]/10 sm:min-h-[28px]"
                      >
                        {verLosAtrasados ? "Ver sólo los 6 primeros" : `Ver los ${n}`}
                      </button>
                    ) : null;
                  })()}
                  {/* 27/11/2026 (análisis, ronda 11): «Ver los 18» repetía la lista de
                      abajo; ahora la ordena por días sin seguimiento y baja a ella. */}
                  {diasCampo.fuera > 0 && diasCampo.filas.length > diasCampo.fuera && (
                    <button
                      type="button"
                      onClick={() => {
                        setSortBy("atrasados");
                        document.getElementById("plantilla-filtros")?.scrollIntoView({ behavior: "smooth", block: "start" });
                      }}
                      className="mt-2 inline-flex min-h-[36px] items-center rounded-full border border-white/15 px-3 text-[11px] font-semibold text-white/70 transition hover:text-white sm:min-h-[28px]"
                    >
                      {`Los ${diasCampo.filas.length}, en la plantilla por días sin seguimiento ↓`}
                    </button>
                  )}
                  </div>

                  <MapaAtender filas={diasCampo.filas} tope={diasCampo.tope} onSelect={openPlayer} />
                  </div>
                </section>
              )}


              {/* Vitamina de la semana (02/01/2027): quién tiene vitamina, de qué, qué día y cómo va. */}
              {jugadoresVitamina.length > 0 && (
                <div className="mt-6 min-w-0 lg:pr-12">
                  <VitaminasPlantilla
                    jugadores={jugadoresVitamina}
                    vitaminas={vitaminas}
                    onAbrir={(p: MergedPlayer) => {
                      goToPlayer(p);
                      setActiveTab("mejora");
                    }}
                  />
                </div>
              )}

              {/* INDICADORES */}

              {/* 10/12/2026 (marketing): cada tarjeta a su altura (items-start); en 390 px «Jugadores» quedaba estirada y vacía junto a «Seguimientos». */}
              <div className="mt-6 grid min-w-0 grid-cols-2 items-start gap-3 md:grid-cols-3 lg:pr-12 [&>*:last-child:nth-child(odd)]:col-span-2 md:[&>*:last-child:nth-child(odd)]:col-span-1">
                {/* 30/10/2026: tres cifras (2 + 1 en el móvil) y vídeos e
                    informes en una línea aparte, para que la primera ficha
                    se vea sin desplazarse. */}
                <StatTile
                  icon={Users}
                  label="Jugadores"
                  value={stats.players}
                  hint={
                    pendiente.seguimiento
                      ? "cargando los seguimientos…"
                      : `${stats.todos ? `${stats.castilla} del Castilla + ${stats.externos} de otros equipos · ` : base.de ? `${base.de.trim()} · ` : ""}${stats.deCampo} de campo + ${stats.players - stats.deCampo} porteros · ${stats.tracked} de ${stats.deCampo} de campo con seguimiento en la temporada (los porteros, en su registro)`
                  }
                />

                <StatTile
                  icon={ClipboardList}
                  label="Seguimientos"
                  value={pendiente.seguimiento ? "…" : stats.sessions}
                  hint={
                    pendiente.seguimiento
                      ? "cargando los seguimientos…"
                      : `registros de la temporada hasta hoy (lo programado, aparte), ${stats.todos ? "de todos los jugadores de campo" : `de los jugadores de campo${base.de}`} · mediana ${stats.medianaSeg} por jugador${
                          stats.ultimoRegistro
                            ? ` · último: ${stats.ultimoRegistro.toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit" })}`
                            : ""
                        }`
                  }
                >
                  {/* 27/11/2026 (marketing, ronda 10): vídeos, informes y «Cómo se
                      lee cada ficha», al pie de esta tarjeta y no sueltos debajo. */}
                  {!pendiente.videos && !pendiente.informes && (
                    <p className="mt-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 border-t border-white/10 pt-2 text-xs text-white/60">
                      <span className="inline-flex items-center gap-1.5">
                        <Video size={12} className="shrink-0 text-[#C8A96B]" />
                        {stats.videos} {stats.videos === 1 ? "vídeo individual" : "vídeos individuales"} · {base.conVideos} de {base.n} jugadores{base.de}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <FileText size={12} className="shrink-0 text-[#C8A96B]" />
                        {stats.reports} {stats.reports === 1 ? "informe" : "informes"} · {base.conInforme} de {base.n} jugadores{base.de}
                      </span>
                    </p>
                  )}

                  {/* 17/11/2026 (ronda 19): la base de la línea de cada ficha, una vez.
                      20/11/2026 (ronda 5, marketing y análisis): plegada tras
                      «Cómo se lee», con la leyenda de los iconos de cada ficha. */}
                  {/* 10/12/2026 (marketing): la fuente de minutos y notas y los de otros equipos, dentro de «Cómo se lee»; la tarjeta queda en cifra, vídeos e informes. */}
                  <details className="mt-2 text-xs text-white/60">
                    <summary className="inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 font-semibold text-white/70 hover:text-white">
                      <Star size={12} className="shrink-0 text-[#C8A96B]" aria-hidden />
                      Cómo se lee cada ficha
                    </summary>
                    <div className="mt-1 space-y-1.5 pl-5">
                  {posiblesValoraciones > 0 && (
                    <p>
                      Minutos y notas de cada ficha: Valoraciones (minutos de Opta; la nota, del cuerpo técnico){hastaValoraciones ? `, ${hastaValoraciones}` : ""}.
                      {fueraConNota.length > 0 &&
                        ` Con nota en Valoraciones y fuera de esta lista (por eso /ratings cuenta más): ${fueraConNota
                          .map((f) => `${f.nombre}${f.otroEquipo ? " (de otro equipo: «Otros»)" : ""}`)
                          .join(", ")}.`}
                    </p>
                  )}
                      {posiblesValoraciones > 0 && (
                        <p>
                          «nota del scout», la nota de su ficha de scout · «media de sus últ. 3 notas», la nota media de sus 3 últimos partidos en Valoraciones, la misma cuenta que /ratings (con menos de 4 partidos con nota en la temporada, «tend.»); las dos notas, de 0 a 10, más es mejor · «810′ de {posiblesValoraciones}′», sus minutos de los posibles en Valoraciones (Opta; la misma cuenta que el Dashboard de plantilla, que pone primero los de Wyscout). Sin minutos, la línea no sale. «Wyscout pendiente» (u Opta): jugó nuestro último partido y esa fuente aún no lo tiene; su ficha saldrá sin él en lo de esa fuente.
                        </p>
                      )}
                      <p>
                        La tarjeta abre su ficha completa; un solo botón, «Ficha»; en texto, «Valoraciones ›» (sus notas) y «Categoría ›» (su fila de Frente a la categoría, con él ya elegido); en «Más», «Registrar» (un seguimiento nuevo con él ya elegido), su seguimiento, sus vídeos, su Data análisis, su calendario y su Emocional. Quien lleva más de 14 días sin seguimiento lo dice en su chapa «Sin seguir».
                      </p>
                      <p>
                        «Sin seguir · N días»: jugador de campo del Castilla con más de {DIAS_SIN_SEGUIMIENTO} días sin registro (la misma regla que Calendario de seguimiento y Seguimiento).
                      </p>
                      <p className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                        <span>Accesos de cada ficha, con el jugador ya elegido:</span>
                        <span className="inline-flex items-center gap-1"><Star size={12} aria-hidden /> Notas en Valoraciones</span>
                        <span className="inline-flex items-center gap-1"><Scale size={12} aria-hidden /> Comparativa</span>
                        <span className="inline-flex items-center gap-1"><Video size={12} aria-hidden /> Vídeos</span>
                        <span className="inline-flex items-center gap-1"><BarChart3 size={12} aria-hidden /> Data análisis</span>
                        <span className="inline-flex items-center gap-1"><LayoutDashboard size={12} aria-hidden /> Seguimiento</span>
                        <span className="inline-flex items-center gap-1"><CalendarDays size={12} aria-hidden /> Calendario de seguimiento</span>
                      </p>
                    </div>
                  </details>
                </StatTile>

                {/* 27/11/2026 (marketing, ronda 11): mientras bajan los datos, la
                    tarjeta guarda su sitio (no salta al llegar). */}
                {pendiente.jugadores && (
                  <div aria-hidden className="min-w-0 animate-pulse rounded-2xl border border-white/10 bg-white/[0.025] p-4">
                    <div className="h-3 w-24 rounded bg-white/10" />
                    <div className="mt-3 h-7 w-14 rounded bg-white/10" />
                    <div className="mt-2 h-3 w-full rounded bg-white/[0.06]" />
                    <div className="mt-1.5 h-3 w-2/3 rounded bg-white/[0.06]" />
                  </div>
                )}
                {!pendiente.jugadores && stats.scoutCampo.n >= 3 && stats.scoutCampo.avg > 0 && (
                  <StatTile
                    icon={Gauge}
                    label="Nota del scout · de campo"
                    value={coma(stats.scoutCampo.avg)}
                    /* 10/11/2026: tres datos en el pie; el método, en la ayuda de la pantalla.
                       16/11/2026: «Media competencias» era jerga; se dice qué es y su escala. */
                    /* 17/11/2026 (ronda 20): la base, contra el total de la cifra «Jugadores». */
                    /* 27/11/2026 (análisis, ronda 10): por qué no casa con la base del mapa de arriba. */
                    /* 27/11/2026 (análisis y marketing, ronda 11): una sola base, la
                       de campo, la misma del mapa y del seguimiento; los porteros, aparte. */
                    hint={`media de los ${stats.scoutCampo.n} de ${stats.deCampo} de campo con ficha de scout (la base del mapa y del seguimiento) · escala 0-10, más es mejor (cinco competencias) · de ${coma(stats.scoutCampo.min)} a ${coma(stats.scoutCampo.max)}`}
                  >
                    {/* La leyenda del distintivo de las fichas, dentro de su tarjeta (07/11/2026),
                        con cuántos de campo hay en cada color (ronda 11). */}
                    {/* 27/12/2026 (análisis: «el 6,7 no lleva base»): la base, junto a la cifra. */}
                    <p className="text-[11px] leading-snug text-white/60">media de {stats.scoutCampo.n} jugadores de campo con ficha</p>
                    {/* 17/12/2026 (estilo visual común, fútbol): el reparto por tramos, en una barra apilada (cuántos de campo en cada color). */}
                    {(() => {
                      const tramos = ([8, 6.5, 5, 0] as const).map((v, i) => ({ v, n: stats.scoutCampo.bandas[i] ?? 0 }));
                      const total = tramos.reduce((a, t) => a + t.n, 0);
                      return total > 0 ? (
                        <span className="mt-1 flex h-2.5 w-full overflow-hidden rounded-full bg-white/10" role="img" aria-label={`Reparto de la nota del scout: ${tramos.map((t) => t.n).join(", ")}`}>
                          {tramos.filter((t) => t.n > 0).map((t) => (
                            <span key={t.v} className="h-full" style={{ width: `${(t.n / total) * 100}%`, background: scoreColorHex(t.v) }} />
                          ))}
                        </span>
                      ) : null;
                    })()}
                    <p className="mt-2 flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-white/60">
                      {([[8, "8 o más"], [6.5, "6,5 a 8"], [5, "5 a 6,5"], [0, "menos de 5"]] as const).map(([v, t], i) => (
                        <span key={t} className="inline-flex items-center gap-1">
                          <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: scoreColorHex(v) }} />
                          {t} · <span className="font-semibold tabular-nums text-white/80">{stats.scoutCampo.bandas[i]}</span>
                        </span>
                      ))}
                    </p>
                    {stats.scoutPorteros.n > 0 && (
                      <p className="mt-1 text-xs text-white/60">
                        Porteros, aparte: {stats.scoutPorteros.n} de {stats.scoutPorteros.de} con ficha, media {coma(stats.scoutPorteros.avg)}.
                      </p>
                    )}
                  </StatTile>
                )}
              </div>

              {/* FILTROS */}

              <div id="plantilla-filtros" className="mt-6 grid min-w-0 scroll-mt-24 gap-3 lg:grid-cols-[minmax(0,1fr)_auto]">
                <div className="flex min-w-0 flex-wrap items-center gap-3">
                  {/* 17/12/2026 (estilo visual común): el ámbito con Segmentos del kit. */}
                  <Segmentos
                    etiqueta="Qué jugadores"
                    valor={teamFilter}
                    onCambia={(k) => setTeamFilter(k)}
                    opciones={[
                      { k: "todos", t: "Todos" },
                      { k: "castilla", t: "Castilla" },
                      { k: "externos", t: "Otros" },
                    ]}
                  />

                  <select
                    value={sortBy}
                    onChange={(e) =>
                      setSortBy(e.target.value as typeof sortBy)
                    }
                    className="shrink-0 rounded-2xl border border-white/10 bg-[#0B0F14] px-3 py-2.5 text-xs text-white/70 outline-none transition hover:border-white/25 focus:border-[#C8A96B]"
                  >
                    <option value="posicion">Por posición</option>
                    <option value="nombre">Por nombre</option>
                    <option value="seguimientos">Más seguidos</option>
                    <option value="atrasados">Más días sin seguimiento</option>
                    <option value="valoracion">Mejor valorados</option>
                  </select>

                  {/* 17/11/2026: en «auto» hay dos selectores, uno por ancho,
                      cada uno marcando la vista que se ve a ese ancho. */}
                  {(vista === "auto"
                    ? ([["lista", "flex sm:hidden"], ["fichas", "hidden sm:flex"]] as const)
                    : ([[vista, "flex"]] as const)
                  ).map(([marcada, clases]) => (
                    /* 17/12/2026 (estilo visual común): Fichas / Lista con Segmentos del kit. */
                    <div key={clases} className={`${clases} shrink-0`}>
                      <Segmentos
                        etiqueta="Cómo ver la plantilla"
                        valor={marcada}
                        onCambia={(v) => guardaVista(v)}
                        opciones={[
                          { k: "fichas", t: "Fichas" },
                          { k: "lista", t: "Lista" },
                        ]}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* LÍNEAS */}

              {/* En el móvil, una sola fila que se desliza (07/11/2026): eran cuatro renglones. */}
              <div className="-mx-4 mt-4 flex min-w-0 flex-nowrap items-center gap-2 overflow-x-auto px-4 pb-1 [mask-image:linear-gradient(to_right,black_85%,transparent)] sm:mx-0 sm:[mask-image:none] sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
                <button
                  onClick={() => setLineFilter("todas")}
                  className={`flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs transition ${
                    lineFilter === "todas"
                      ? "border-[#C8A96B] bg-[#C8A96B]/10 text-[#C8A96B]"
                      : "border-white/10 text-white/50 hover:border-white/30 hover:text-white"
                  }`}
                >
                  Todas
                  <span className="rounded-full bg-white/5 px-1.5 py-0.5 text-[10px] tabular-nums">
                    {baseList.length}
                  </span>
                </button>

                {LINES.map((line) => {
                  const count = baseList.filter(
                    (p) => p.linea === line.key,
                  ).length;

                  if (count === 0) return null;

                  return (
                    <button
                      key={line.key}
                      onClick={() => setLineFilter(line.key)}
                      className={`flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs transition ${
                        lineFilter === line.key
                          ? "border-[#C8A96B] bg-[#C8A96B]/10 text-[#C8A96B]"
                          : "border-white/10 text-white/50 hover:border-white/30 hover:text-white"
                      }`}
                    >
                      <span
                        className="h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{ background: line.color }}
                      />

                      {line.title}

                      <span className="rounded-full bg-white/5 px-1.5 py-0.5 text-[10px] tabular-nums">
                        {count}
                      </span>
                    </button>
                  );
                })}

                {hasFilters && (
                  <button
                    onClick={() => {
                      setSearch("");
                      setLineFilter("todas");
                      setTeamFilter("castilla");
                    }}
                    className="flex shrink-0 items-center gap-1.5 rounded-full border border-white/10 px-3 py-1.5 text-xs text-white/40 transition hover:border-white/30 hover:text-white"
                  >
                    <X size={12} />
                    Limpiar
                  </button>
                )}
              </div>

              {/* PLANTILLA */}

              {/* Sin esqueleto: la plantilla no sale de ninguna hoja, así que
                  se pinta ya. Lo que falta por bajar son los contadores, y
                  ésos se enseñan como «—» hasta que llegan. */}
              {filtered.length === 0 ? (
                <div className="mt-8">
                  {/* 27/11/2026 (marketing, ronda 11): «Otros» vacío dice qué es, no «búsqueda». */}
                  <EmptyState
                    icon={Search}
                    title={teamFilter === "externos" && !search ? "Ningún jugador de otros equipos (RMC, Juvenil) en la lista" : "Ningún jugador coincide con la búsqueda"}
                    hint={teamFilter === "externos" && !search ? "Vuelve a «Castilla» para ver la plantilla." : "Prueba con otro nombre o quita los filtros activos."}
                    action={
                      hasFilters ? (
                        <GoldButton
                          icon={RotateCcw}
                          onClick={() => {
                            setSearch("");
                            setLineFilter("todas");
                            setTeamFilter("castilla");
                          }}
                        >
                          Limpiar filtros
                        </GoldButton>
                      ) : undefined
                    }
                  />
                </div>
              ) : sortBy === "posicion" ? (
                <div className="mt-8 space-y-6">
                  {LINES.map((line) => {
                    const linePlayers = filtered.filter(
                      (p) => p.linea === line.key,
                    );

                    if (!linePlayers.length) return null;

                    return (
                      <section key={line.key} className="min-w-0">
                        <div className="mb-4 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ background: line.color }}
                          />

                          <h2 className="shrink-0 text-xs font-semibold uppercase tracking-[0.25em] text-[#C8A96B]">
                            {line.title}
                          </h2>

                          <div className="h-px min-w-0 flex-1 bg-white/10" />

                          {/* 16/11/2026: una sola nota para los porteros, en
                              vez del mismo rótulo repetido en cada ficha. */}
                          {line.key === "Portero" && (
                            <span className="order-last min-w-0 basis-full text-[11px] text-white/60 sm:order-none sm:basis-auto">
                              Seguimiento con su entrenador, en un registro aparte
                            </span>
                          )}

                          <span className="shrink-0 text-xs tabular-nums text-white/40">
                            {linePlayers.length}
                          </span>
                        </div>

                        {(() => {
                          /* 27/11/2026 (marketing, ronda 10): los porteros del Castilla sin
                             minutos no son fichas vacías: van juntos en una fila, con su Ficha. */
                          const sinMinutos =
                            line.key === "Portero" && !pendiente.jugadores && rinde.size > 0
                              ? linePlayers.filter((p) => !p.externo && (rinde.get(p.idJugador)?.minutos ?? 0) <= 0)
                              : [];
                          const conFicha = sinMinutos.length ? linePlayers.filter((p) => !sinMinutos.includes(p)) : linePlayers;
                          return (
                            <>
                              {conFicha.length > 0 && (
                                <RejillaJugadores jugadores={conFicha} onSelect={openPlayer} onRegistrar={registrarDe} lista={vista === "auto" ? "auto" : vista === "lista"} rinde={rinde} />
                              )}
                              {sinMinutos.length > 0 && (
                                <div className={`${conFicha.length ? "mt-3 " : ""}flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2 text-xs text-white/70`}>
                                  <span className="font-semibold text-white/80">Porteros sin minutos ({sinMinutos.length}):</span>
                                  {sinMinutos.map((p) => (
                                    <button
                                      key={p.idJugador}
                                      type="button"
                                      onClick={() => openPlayer(p)}
                                      title={`Abrir la ficha completa de ${nombreVisible(p.name)}`}
                                      className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-2 font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)] transition hover:bg-[#C8A96B]/20"
                                    >
                                      <UserRound size={12} className="shrink-0" aria-hidden />
                                      {nombreVisible(p.name)}
                                      {p.score > 0 && <span className="font-normal text-white/60">· scout {coma(p.score)}</span>}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </>
                          );
                        })()}
                      </section>
                    );
                  })}
                </div>
              ) : (
                <div className="mt-8">
                  <RejillaJugadores jugadores={filtered} onSelect={openPlayer} onRegistrar={registrarDe} lista={vista === "auto" ? "auto" : vista === "lista"} rinde={rinde} />
                </div>
              )}
            </div>
          </section>
        </div>
      </main>

      {/* ================= FICHA DEL JUGADOR ================= */}

      {selected &&
        createPortal(
          <div
            className="modal-veil fixed inset-0 z-[99999] flex items-center justify-center p-0 backdrop-blur-sm sm:p-3 lg:p-4"
            onClick={closePlayer}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              onTouchStart={(e) =>
                setTouchStart({
                  x: e.touches[0].clientX,
                  y: e.touches[0].clientY,
                })
              }
              onTouchEnd={(e) => {
                if (!touchStart) return;

                const dx = touchStart.x - e.changedTouches[0].clientX;
                const dy = touchStart.y - e.changedTouches[0].clientY;

                /* Sólo se navega si el gesto es claramente horizontal. */
                if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2) {
                  if (dx > 0 && nextPlayer) goToPlayer(nextPlayer);
                  if (dx < 0 && previousPlayer) goToPlayer(previousPlayer);
                }

                setTouchStart(null);
              }}
              className="relative flex h-dvh w-full min-w-0 max-w-[1560px] flex-col overflow-hidden border-white/10 bg-[#11161D] shadow-2xl sm:h-[96dvh] sm:rounded-3xl sm:border"
            >
              {/* CABECERA */}

              <div className="flex min-w-0 shrink-0 items-center justify-between gap-3 border-b border-white/10 px-3 py-3 sm:px-5 sm:py-4">
                <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                  <button
                    onClick={() => previousPlayer && goToPlayer(previousPlayer)}
                    aria-label="Jugador anterior"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 text-white/50 transition hover:border-[#C8A96B] hover:text-[#C8A96B]"
                  >
                    <ChevronLeft size={16} />
                  </button>

                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={selected.photoFace}
                    alt={selected.name}
                    className="hidden h-11 w-11 shrink-0 rounded-xl border border-white/10 object-cover object-top sm:block"
                  />

                  <div className="min-w-0">
                    <p className="truncate text-[10px] uppercase tracking-[0.25em] text-[#C8A96B]">
                      {selected.puesto}

                      {selected.externo && (
                        <span className="ml-2 text-white/30">· Otro equipo</span>
                      )}
                    </p>

                    <h2 className="truncate text-lg font-semibold sm:text-2xl">
                      {nombreVisible(selected.name)}
                    </h2>
                  </div>

                  <button
                    onClick={() => nextPlayer && goToPlayer(nextPlayer)}
                    aria-label="Jugador siguiente"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/10 text-white/50 transition hover:border-[#C8A96B] hover:text-[#C8A96B]"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>

                <div className="flex shrink-0 items-center gap-3">
                  <span className="hidden rounded-full border border-white/10 px-3 py-1 text-xs tabular-nums text-white/40 sm:inline">
                    {currentIndex + 1} / {mergedPlayers.length}
                  </span>

                  <div className="relative" data-export-hide>
                    <button
                      onClick={() => setMenuPdf((abierto) => !abierto)}
                      disabled={Boolean(exportando)}
                      aria-expanded={menuPdf}
                      aria-label="Exportar la ficha a PDF"
                      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-3 text-xs font-medium text-[#C8A96B] transition hover:bg-[#C8A96B]/20 disabled:opacity-60"
                    >
                      {exportando ? <Loader2 size={14} className="animate-spin" /> : <FileDown size={14} />}
                      <span className="hidden sm:inline">{exportando ? "Haciendo PDF…" : "PDF"}</span>
                    </button>

                    {menuPdf && !exportando && (
                      <div className="absolute right-0 top-10 z-20 w-60 overflow-hidden rounded-2xl border border-white/10 bg-[#11161D] p-1.5 shadow-2xl">
                        <button
                          onClick={() => exportaPdf(TABS.map((t) => t.key))}
                          className="flex w-full flex-col rounded-xl px-3 py-2.5 text-left transition hover:bg-white/5"
                        >
                          <span className="text-sm font-semibold text-white">Ficha completa</span>
                          <span className="text-[11px] text-white/45">Todas las pestañas, una tras otra</span>
                        </button>

                        <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-white/35">Sólo una sección</p>

                        {TABS.map((tab) => (
                          <button
                            key={tab.key}
                            onClick={() => exportaPdf([tab.key])}
                            className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition hover:bg-white/5 ${
                              tab.key === activeTab ? "text-[#C8A96B]" : "text-white/80"
                            }`}
                          >
                            {tab.label}
                            {tab.key === activeTab && <span className="text-[10px] text-white/40">la que ves</span>}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    onClick={closePlayer}
                    aria-label="Cerrar ficha"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/50 transition hover:bg-white/10 hover:text-white"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>

              {/* PESTAÑAS */}

              <div className="shrink-0 border-b border-white/10 px-3 sm:px-5">
                <div className="flex min-w-0 gap-1 overflow-x-auto pr-6 [mask-image:linear-gradient(to_right,black_88%,transparent)] lg:pr-0 lg:[mask-image:none]">
                  {TABS.map((tab) => {
                    const count =
                      tab.key === "seguimiento"
                        ? playerTracking.length
                        : tab.key === "videos"
                          ? playerVideos.length
                          : tab.key === "valoraciones"
                            ? playerRatings.length
                            : null;

                    const active = activeTab === tab.key;

                    return (
                      <button
                        key={tab.key}
                        data-pestana-ficha={tab.key}
                        onClick={() => setActiveTab(tab.key)}
                        className={`relative flex shrink-0 items-center gap-2 whitespace-nowrap px-3 py-3 text-[11px] font-semibold uppercase tracking-[0.2em] transition ${
                          active
                            ? "text-[#C8A96B]"
                            : "text-white/35 hover:text-white/70"
                        }`}
                      >
                        {tab.label}

                        {count !== null && count > 0 && (
                          <span className="rounded-full bg-white/5 px-1.5 py-0.5 text-[9px] tabular-nums text-white/40">
                            {count}
                          </span>
                        )}

                        {tab.key === "informe" && selected.hasReport && (
                          <CheckCircle2 size={11} className="text-[#4ADE80]" />
                        )}

                        {active && (
                          <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-[#C8A96B]" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 07/12/2026 (el analista): «también en la ficha individual»: lo de Opta
                  del último partido ya está; si Wyscout (o Opta) aún no lo tiene, se dice. Fuera del PDF. */}
              <PendienteFuente className="mx-3 mt-2 sm:mx-5" />

              {/* 16/11/2026 (ronda 18): lo que completa la ficha, a un toque y
                  con el jugador ya elegido. Fuera del PDF. */}
              <div data-export-hide className="flex shrink-0 min-w-0 flex-wrap items-center gap-1.5 border-b border-white/10 px-3 py-2 sm:px-5">
                <span className="text-[11px] text-white/50">Seguir con él:</span>
                {!esPortero(selected.linea) && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab("seguimiento");
                      openTrackingForm();
                    }}
                    className="inline-flex min-h-[26px] items-center gap-1 rounded-full border border-[#C8A96B]/50 bg-[#C8A96B]/15 px-2 py-0.5 text-[11px] font-semibold text-[#C8A96B] transition hover:bg-[#C8A96B]/25"
                  >
                    <Plus size={12} aria-hidden />
                    Registrar seguimiento
                  </button>
                )}
                <EnlacesJugador
                  jugador={{ id: selected.idJugador, nombre: selected.name }}
                  destinos={esPortero(selected.linea) ? ["data", "comparativa"] : ["data", "comparativa", "calendario"]}
                />
              </div>

              {pasoPdf && (
                <div data-export-hide className="flex shrink-0 items-center gap-2 border-b border-[#C8A96B]/20 bg-[#C8A96B]/10 px-4 py-2 text-xs text-[#C8A96B]">
                  <Loader2 size={13} className="animate-spin" />
                  {pasoPdf}
                </div>
              )}

              {/* CUERPO */}

              <div className="min-w-0 flex-1 overflow-y-auto">
                <div className="grid min-w-0 gap-5 p-3 sm:p-5 md:grid-cols-[290px_minmax(0,1fr)] lg:grid-cols-[330px_minmax(0,1fr)]">
                  {/* COLUMNA IZQUIERDA */}

                  <aside className="hidden min-w-0 space-y-4 md:block">
                    <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#0B0F14]">
                      <div className="relative">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={selected.photo}
                          alt={selected.name}
                          className="aspect-[3/4] w-full object-cover object-top"
                        />

                        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0F14] via-transparent to-transparent" />

                        {selected.externo && (
                          <span className="absolute right-2 top-2 rounded-full bg-[#C8A96B] px-2 py-0.5 text-[9px] font-bold uppercase text-black">
                            Otro equipo
                          </span>
                        )}

                        {selected.lastSession && (
                          <span className="absolute bottom-2 left-2 rounded-full border border-white/10 bg-black/60 px-2.5 py-1 text-[10px] text-white/60 backdrop-blur">
                            Última sesión {haceSeguimiento(selected)}
                          </span>
                        )}
                      </div>
                    </div>

                    {quickFacts}

                    {/* 06/12/2026 (expertos r2): el perfil competencial, sólo con Perfil; en las demás pestañas lo primero es lo suyo. */}
                    {ver("perfil") && competencePanel}
                  </aside>

                  {/* COLUMNA DERECHA */}

                  <div className="min-w-0 space-y-5">
                    <div className="md:hidden">{quickFacts}</div>

                    {/* ---------- PERFIL ---------- */}

                    {ver("perfil") && (
                      <div data-ficha-seccion="perfil" className="min-w-0 space-y-5">
                        {/* 05/12/2026 (expertos: «el primer pantallazo es texto plano»): lo esencial de un vistazo, cada cifra con su base y a un toque de su pestaña. */}
                        <DeUnVistazo entradas={playerRatings} sesiones={playerTracking} hoy={HOY_ISO} alTab={(t) => setActiveTab(t)} mejora={mejoraInforme} diasSesion={diasDesdeSeguimiento(selected)} />
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="text-lg font-semibold sm:text-xl">
                              Aspectos de mejora
                            </h3>

                            <p className="text-xs text-white/35">
                              Plan de desarrollo del jugador
                            </p>
                          </div>

                          <Link
                            href={hrefJugador("data", { nombre: selected.name })}
                            className="ml-auto text-xs text-white/50 underline decoration-white/20 underline-offset-4 hover:text-[#F7D98B]"
                          >
                            Sus datos en Análisis de datos
                          </Link>

                          <GoldButton icon={Pencil} onClick={openProfileForm}>
                            Editar perfil
                          </GoldButton>
                        </div>

                        {/* Sólo lo escrito (07/11/2026, «que no salga vacío»). */}
                        {(hayTexto(selected.conBalon) || hayTexto(selected.sinBalon) || hayTexto(selected.mental)) && (
                          <div className="grid min-w-0 gap-4 lg:grid-cols-2">
                            {hayTexto(selected.conBalon) && (
                              <Panel title="Con balón" icon={Target}>
                                <ProfileText text={selected.conBalon} />
                              </Panel>
                            )}

                            {hayTexto(selected.sinBalon) && (
                              <Panel title="Sin balón" icon={Shield}>
                                <ProfileText text={selected.sinBalon} />
                              </Panel>
                            )}

                            {hayTexto(selected.mental) && (
                              <Panel title="Mental" icon={Brain} className="lg:col-span-2">
                                <ProfileText text={selected.mental} />
                              </Panel>
                            )}
                          </div>
                        )}

                        {selected.hudlPerfilUrl && (
                          <Panel title="Perfil Hudl" icon={ExternalLink}>
                            <a
                              href={selected.hudlPerfilUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-2 rounded-xl border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-4 py-2 text-xs font-medium text-[#C8A96B] transition hover:bg-[#C8A96B]/20"
                            >
                              <ExternalLink size={14} />
                              Abrir perfil Hudl
                            </a>
                          </Panel>
                        )}

                        {/*
                          Lo que BeSoccer sabe de él: el enlace a su ficha y el
                          historial por temporadas, que la hoja no tiene.

                          Va discreto y **sólo si está atado**: un juvenil que
                          sube a entrenar no aparece en la plantilla de
                          BeSoccer, y en su ficha esto sencillamente no sale.
                        */}
                        <BesoccerPanel jugador={besoccerDelJugador} />

                        <div className="md:hidden">{competencePanel}</div>
                      </div>
                    )}

                    {/* ---------- SEGUIMIENTO ---------- */}

                    {ver("seguimiento") && (
                      <div data-ficha-seccion="seguimiento" className="min-w-0 space-y-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="text-lg font-semibold sm:text-xl">
                              Seguimiento individual
                            </h3>

                            <p className="text-xs text-white/35">
                              {playerTracking.length}{" "}
                              {playerTracking.length === 1
                                ? "sesión registrada"
                                : "sesiones registradas"}

                              {selected.lastSession &&
                                ` · última ${haceSeguimiento(selected)}`}
                            </p>
                            {/* La escala de la última sesión (06/12/2026, expertos r2): pasados 14 días, aviso. */}
                            {!esPortero(selected.linea) && !selected.externo && (diasDesdeSeguimiento(selected) ?? Number.MAX_SAFE_INTEGER) > DIAS_SIN_SEGUIMIENTO && (
                              <p className="mt-1 inline-flex rounded-full border border-[#D97706]/40 bg-[#D97706]/10 px-2.5 py-0.5 text-[11px] font-semibold text-[#D97706]">
                                {selected.lastSession ? `Más de ${DIAS_SIN_SEGUIMIENTO} días sin seguimiento` : "Sin ningún seguimiento registrado"}
                              </p>
                            )}
                          </div>

                          <GoldButton
                            icon={Plus}
                            onClick={() => openTrackingForm()}
                          >
                            Nuevo seguimiento
                          </GoldButton>
                        </div>

                        {playerTracking.length === 0 ? (
                          <EmptyState
                            icon={ClipboardList}
                            title="Todavía no hay seguimientos"
                            hint="Registra la primera sesión con sus objetivos y el feedback del cuerpo técnico."
                            action={
                              <GoldButton
                                icon={Plus}
                                onClick={() => openTrackingForm()}
                              >
                                Registrar sesión
                              </GoldButton>
                            }
                          />
                        ) : (
                          <>
                          {/* 05/12/2026 (expertos): arriba, lo trabajado de un vistazo; los meses antiguos, plegados. */}
                          <ResumenSeguimiento
                            sesiones={playerTracking}
                            entradas={playerRatings}
                            filtro={filtroSegActivo}
                            onFiltro={exportando ? undefined : (f) => setFiltroSeg({ id: selected.idJugador, f })}
                            onMejora={exportando ? undefined : () => setActiveTab("mejora")}
                          />
                          {trackingGroups
                            .map((group) => ({ ...group, items: group.items.filter((item) => pasaFiltroSeguimiento(item, filtroSegActivo)) }))
                            .filter((group) => group.items.length > 0)
                            .map((group, gi) => (
                            <details key={group.key} open={gi < 2 || hayFiltroSeguimiento(filtroSegActivo)} className="group/mes min-w-0 space-y-3 [&_summary::-webkit-details-marker]:hidden">
                              <summary className="flex min-h-[32px] min-w-0 cursor-pointer list-none items-center gap-3">
                                <span className="shrink-0 text-[10px] uppercase tracking-[0.25em] text-white/55">
                                  {group.label}
                                </span>

                                <div className="h-px min-w-0 flex-1 bg-white/10" />

                                <span className="shrink-0 text-[10px] tabular-nums text-white/50">
                                  {group.items.length} {group.items.length === 1 ? "sesión" : "sesiones"}
                                  <span className="ml-1 group-open/mes:hidden">▾</span>
                                  <span className="ml-1 hidden group-open/mes:inline">▴</span>
                                </span>
                              </summary>

                              {group.items.map((item, indice) => (
                                <article
                                  /* Con el índice: las filas sin fecha pueden
                                     compartir ID_REGISTRO y React las
                                     confundía (una se pintaba dos veces). */
                                  key={`${item.ID_REGISTRO}-${indice}`}
                                  className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.025] transition hover:border-white/20"
                                >
                                  <div className="flex min-w-0 items-center justify-between gap-3 border-b border-white/10 bg-white/[0.02] px-4 py-2.5">
                                    <div className="flex min-w-0 items-center gap-2">
                                      <CalendarDays
                                        size={13}
                                        className="shrink-0 text-[#C8A96B]"
                                      />

                                      <span className="shrink-0 text-xs font-medium text-[#C8A96B]">
                                        {formatDate(item.FECHA)}
                                      </span>

                                      <span className="min-w-0 text-[11px] text-white/50 [overflow-wrap:anywhere]">
                                        {relativeFrom(parseDate(item.FECHA))}
                                        {/grupal/i.test(item.MODALIDAD) ? " · grupal: tarea común" : ""}
                                      </span>
                                      {/* Su día en «Contenidos de la semana», con la fecha ya elegida (06/12/2026, expertos r2). */}
                                      {/campo/i.test(item.ESTRATEGIA) && isoDe(item.FECHA) && (
                                        <a data-export-hide href={`/micro_calendar?fecha=${isoDe(item.FECHA)}`} className="shrink-0 text-[11px] font-semibold text-[#C8A96B] underline-offset-2 hover:underline">
                                          Ver el día
                                        </a>
                                      )}
                                    </div>

                                    <div className="flex shrink-0 gap-2">
                                      <IconButton
                                        icon={Pencil}
                                        label="Editar seguimiento"
                                        onClick={() => openTrackingForm(item)}
                                      />

                                      <IconButton
                                        icon={Trash2}
                                        tone="danger"
                                        label="Eliminar seguimiento"
                                        onClick={() =>
                                          deleteTracking(item.ID_REGISTRO)
                                        }
                                      />
                                    </div>
                                  </div>

                                  <div className="grid min-w-0 gap-3 p-4 lg:grid-cols-2">
                                    {[
                                      {
                                        label: "Objetivo ofensivo",
                                        value: item.OBJETIVO_OFENSIVO,
                                      },
                                      {
                                        label: "Objetivo defensivo",
                                        value: item.OBJETIVO_DEFENSIVO,
                                      },
                                      {
                                        label: "Objetivo mental",
                                        value: item.OBJETIVO_MENTAL,
                                      },
                                      {
                                        label: "Feedback",
                                        value: item.FEEDBACK,
                                      },
                                    ]
                                      .filter((block) => hayTexto(block.value))
                                      .map((block) => (
                                      <div
                                        key={block.label}
                                        className="min-w-0 rounded-xl border border-white/5 bg-white/[0.02] p-3"
                                      >
                                        <h4 className="mb-1.5 text-[9px] font-semibold uppercase tracking-[0.25em] text-[#C8A96B]">
                                          {block.label}
                                        </h4>

                                        <p className="whitespace-pre-line text-sm leading-relaxed text-white/70">
                                          {block.value}
                                        </p>
                                      </div>
                                    ))}
                                  </div>

                                  {(item.QUIEN ||
                                    item.MODALIDAD ||
                                    item.MOMENTO ||
                                    item.ESTRATEGIA) && (
                                    <div className="flex min-w-0 flex-wrap gap-1.5 px-4 pb-4">
                                      {item.QUIEN && <Chip>{item.QUIEN}</Chip>}
                                      {item.MODALIDAD && (
                                        <Chip>{item.MODALIDAD}</Chip>
                                      )}
                                      {item.MOMENTO && (
                                        <Chip>{item.MOMENTO}</Chip>
                                      )}
                                      {item.ESTRATEGIA && (
                                        <Chip tone="gold">
                                          {item.ESTRATEGIA}
                                        </Chip>
                                      )}
                                    </div>
                                  )}
                                </article>
                              ))}
                            </details>
                          ))}
                          </>
                        )}
                      </div>
                    )}

                    {/* ---------- VÍDEOS ---------- */}

                    {ver("videos") && (
                      <div data-ficha-seccion="videos" className="min-w-0 space-y-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="text-lg font-semibold sm:text-xl">
                              Biblioteca de vídeos
                            </h3>

                            <p className="text-xs text-white/55">
                              Sus goles, sus acciones de Opta partido a partido, los cortes del coding y lo que se añade a mano
                            </p>
                          </div>

                          <GoldButton icon={Plus} onClick={() => openVideoForm()}>
                            Nuevo vídeo
                          </GoldButton>
                        </div>

                        {/*
                          Los cortes del coding.

                          No son vídeos que alguien haya pegado aquí a mano:
                          salen de codificar el partido en /coding y aparecen
                          solos en la ficha del jugador al que se le asignaron.
                          Desde aquí se eligen y se bajan pegados en un solo
                          vídeo con la carátula del club delante.
                        */}
                        {/* 05/12/2026 (expertos): sus clips de Opta primero; los cortes del coding sólo si los hay; un solo estado vacío. */}
                        {/* 05/12/2026 (expertos r1): arriba, sus goles en vídeo (los «▶ gol» de Opta). */}
                        <GolesEnVideo key={`goles-${selected.idJugador}`} nombre={selected.name} onCuenta={setCuentaGoles} />
                        <ClipsOptaJugador key={`opta-${selected.idJugador}`} nombres={nombresSeleccionado} onCuenta={setCuentaClipsOpta} />

                        <section className={`min-w-0 rounded-2xl border border-white/10 bg-white/[0.02] p-4 ${cuentaCortes === 0 ? "hidden" : ""}`}>
                          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <h4 className="text-sm font-semibold text-white/85">
                                Cortes del coding
                              </h4>

                              <p className="text-[11px] text-white/35">
                                Los que se han marcado en los partidos
                                codificados
                              </p>
                            </div>

                            <Link
                              href={`/coding?ambito=partido`}
                              className="rounded-xl border border-white/12 px-3 py-1.5 text-xs text-white/70 transition hover:border-white/25 hover:text-white"
                            >
                              Abrir el coding
                            </Link>
                          </div>

                          {/*
                            EL `key` ES LO QUE LIMPIA LA FICHA AL CAMBIAR DE
                            JUGADOR. Sin él, las flechas ← y → pasaban al
                            siguiente sin cerrar la tarjeta y los cortes del
                            anterior se quedaban en pantalla debajo del nombre
                            nuevo; y como `elegidos` seguía con las claves del
                            de antes, la cabecera decía «0 de N» y «Vídeo
                            unificado» soltaba un aviso falso de que ningún
                            corte se podía leer.
                          */}
                          <ClipsDelJugador
                            key={selected.idJugador}
                            jugadorId={selected.idJugador}
                            nombres={nombresSeleccionado}
                            ambito="partido"
                            vacio={null}
                            onCuenta={setCuentaCortes}
                            caratula={{
                              equipo: "RMCF Castilla",
                              escudo: "/logo.png",
                              temporada: "26 / 27",
                              nombre: selected.name,
                              posicion: selected.puesto,
                              dorsal: "",
                              foto: selected.photoFace || selected.photo,
                            }}
                          />
                        </section>

                        {videoCategories.length > 1 && (
                          <div className="flex min-w-0 flex-wrap gap-2">
                            {["todas", ...videoCategories].map((category) => (
                              <button
                                key={category}
                                onClick={() => setVideoCategory(category)}
                                className={`shrink-0 rounded-full border px-3 py-1.5 text-[11px] uppercase tracking-wider transition ${
                                  videoCategory === category
                                    ? "border-[#C8A96B] bg-[#C8A96B]/10 text-[#C8A96B]"
                                    : "border-white/10 text-white/40 hover:border-white/30 hover:text-white"
                                }`}
                              >
                                {category}
                              </button>
                            ))}
                          </div>
                        )}

                        {playerVideos.length === 0 ? (
                          cuentaClipsOpta === 0 && cuentaCortes === 0 && !cuentaGoles ? (
                            <EmptyState
                              icon={Video}
                              title="Aún no hay vídeos suyos"
                              hint="Sus partidos en vídeo salen solos cuando Opta publica el partido; los cortes, al codificarlo en Coding de partido. Aquí también se pueden añadir clips de Drive o YouTube."
                              action={
                                <GoldButton icon={Plus} onClick={() => openVideoForm()}>
                                  Añadir vídeo
                                </GoldButton>
                              }
                            />
                          ) : null
                        ) : shownVideos.length === 0 ? (
                          <EmptyState
                            icon={Video}
                            title="Sin vídeos en esta vista"
                            hint="Añade clips de Drive o YouTube para acompañar el trabajo individual."
                            action={
                              <GoldButton
                                icon={Plus}
                                onClick={() => openVideoForm()}
                              >
                                Añadir vídeo
                              </GoldButton>
                            }
                          />
                        ) : (
                          <div className="grid min-w-0 gap-4 lg:grid-cols-2">
                            {shownVideos.map((video) => (
                              <article
                                key={video.ID_VIDEO}
                                className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.025] transition hover:border-white/20"
                              >
                                <div className="relative aspect-video w-full bg-black">
                                  {playingVideo === video.ID_VIDEO ? (
                                    <iframe
                                      src={embedUrl(video.URL_VIDEO)}
                                      title={video.TITULO}
                                      allow="autoplay; encrypted-media; fullscreen"
                                      allowFullScreen
                                      className="h-full w-full"
                                    />
                                  ) : (
                                    <button
                                      onClick={() =>
                                        setPlayingVideo(video.ID_VIDEO)
                                      }
                                      className="group flex h-full w-full items-center justify-center bg-gradient-to-br from-white/[0.07] to-transparent"
                                    >
                                      <PlayCircle
                                        size={44}
                                        className="text-white/30 transition group-hover:scale-110 group-hover:text-[#C8A96B]"
                                      />
                                    </button>
                                  )}
                                </div>

                                <div className="min-w-0 p-4">
                                  <div className="mb-2 flex min-w-0 flex-wrap items-center gap-2">
                                    {video.CATEGORIA && (
                                      <Chip tone="gold">{video.CATEGORIA}</Chip>
                                    )}

                                    {video.FECHA && (
                                      <span className="text-[11px] text-white/30">
                                        {formatDate(video.FECHA)}
                                      </span>
                                    )}
                                  </div>

                                  <h4 className="truncate text-sm font-semibold">
                                    {video.TITULO || "Sin título"}
                                  </h4>

                                  {video.DESCRIPCION && (
                                    <p className="mt-1.5 line-clamp-3 whitespace-pre-line text-xs leading-relaxed text-white/50">
                                      {video.DESCRIPCION}
                                    </p>
                                  )}

                                  <div className="mt-4 flex min-w-0 items-center justify-between gap-3">
                                    <a
                                      href={video.URL_VIDEO}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-3 py-1.5 text-[11px] text-white/60 transition hover:border-[#C8A96B] hover:text-[#C8A96B]"
                                    >
                                      <ExternalLink size={12} />
                                      Abrir
                                    </a>

                                    <div className="flex shrink-0 gap-2">
                                      <IconButton
                                        icon={Pencil}
                                        label="Editar vídeo"
                                        onClick={() => openVideoForm(video)}
                                      />

                                      <IconButton
                                        icon={Trash2}
                                        tone="danger"
                                        label="Eliminar vídeo"
                                        onClick={() =>
                                          deleteVideo(video.ID_VIDEO)
                                        }
                                      />
                                    </div>
                                  </div>
                                </div>
                              </article>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* ---------- VALORACIONES ---------- */}

                    {ver("mejora") && (
                      <div data-ficha-seccion="mejora" className="min-w-0">
                        {!selected.externo && !exportando && (
                          <div className="mb-5 min-w-0">
                            <VitaminaFicha nombre={selected.name} apodo={nombresSeleccionado.slice(1).find((n) => n !== selected.name)} vitaminas={vitaminas} hoy={hoy} />
                          </div>
                        )}
                        <AreaMejora nombre={selected.name} idJugador={selected.idJugador} ratings={ratingsSeason ?? null} />
                      </div>
                    )}

                    {/* Tendencia (07/11/2026): la nota y Wyscout semana a semana, y esta temporada frente a la pasada. */}
                    {ver("tendencia") && (
                      <div data-ficha-seccion="tendencia" className="min-w-0">
                        <Tendencia nombre={selected.name} idJugador={selected.idJugador} ratings={ratingsSeason ?? null} alIr={exportando ? undefined : setActiveTab} />
                      </div>
                    )}

                    {/* Opta (10/11/2026): partido a partido con titular/suplente, remates, acciones en el campo y temporadas pasadas. */}
                    {ver("opta") && (
                      <div data-ficha-seccion="opta" className="min-w-0">
                        <OptaFicha
                          nombre={selected.name}
                          apodo={nombresSeleccionado.slice(1).find((n) => n !== selected.name)}
                          alIr={exportando ? undefined : setActiveTab}
                        />
                      </div>
                    )}

                    {ver("valoraciones") && (
                      <div data-ficha-seccion="valoraciones" className="min-w-0 space-y-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="text-lg font-semibold sm:text-xl">
                              Valoraciones de partido
                            </h3>

                            <p className="text-xs text-white/35">
                              Histórico de notas, evolución y comentarios
                            </p>
                          </div>

                          <a
                            href="/ratings"
                            className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-4 py-2 text-xs font-medium text-[#C8A96B] transition hover:bg-[#C8A96B]/20"
                          >
                            <Star size={14} />
                            Registrar valoraciones
                          </a>
                        </div>

                        {loadingRatings ? (
                          <div className="flex items-center justify-center gap-3 rounded-2xl border border-white/10 bg-[#11161D] py-16 text-sm text-white/40">
                            <Loader2
                              size={18}
                              className="animate-spin text-[#C8A96B]"
                            />
                            Cargando valoraciones…
                          </div>
                        ) : (
                          <PlayerRatingsTab
                            season={ratingsSeason}
                            playerId={selected.idJugador}
                            compact
                          />
                        )}
                      </div>
                    )}

                    {/* ---------- INFORME ---------- */}

                    {ver("informe") && (
                      <div data-ficha-seccion="informe" className="min-w-0 space-y-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="text-lg font-semibold sm:text-xl">
                              Informe individual
                            </h3>

                            <p className="text-xs text-white/35">
                              Documento de síntesis del jugador
                            </p>
                          </div>

                          {playerReport && (
                            <div className="flex flex-wrap items-center gap-2" data-export-hide>
                              {/* 05/12/2026 (expertos): sólo el informe en PDF y mandarlo, sin pasar por la ficha entera. */}
                              <button type="button" onClick={() => void exportaPdf(["informe"])} disabled={Boolean(exportando)} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/12 px-3 text-xs font-semibold text-white/80 transition hover:border-white/30 hover:text-white disabled:opacity-50">
                                <FileText size={14} aria-hidden /> PDF del informe
                              </button>
                              <EnviarInforme
                                nombre={nombreVisible(selected.name)}
                                apartados={[
                                  { titulo: "Resumen", texto: playerReport.RESUMEN_EJECUTIVO },
                                  { titulo: "Fortalezas", texto: playerReport.FORTALEZAS_INFORME },
                                  { titulo: "Aspectos de mejora", texto: playerReport.ASPECTOS_MEJORA_INFORME },
                                  { titulo: "Objetivos", texto: playerReport.OBJETIVOS },
                                  { titulo: "Observaciones", texto: playerReport.OBSERVACIONES_FINALES },
                                ].filter((a) => hayTexto(a.texto))}
                              />
                              <GoldButton icon={Pencil} onClick={openReportForm}>
                                Editar informe
                              </GoldButton>
                            </div>
                          )}
                        </div>

                        {!playerReport ? (
                          /* 05/12/2026 (expertos, r1): el borrador como lámina (foto, titular con la conclusión, bloques), con las cifras de Área de mejora y su base, objetivos por tema sin repetidos, y PDF y envío al lado. */
                          (() => {
                            const borrador = borradorInforme({ nombre: nombreVisible(selected.name), puesto: selected.puesto, entradas: playerRatings, sesiones: playerTracking, conBalon: selected.conBalon, sinBalon: selected.sinBalon, mental: selected.mental, mejora: mejoraInforme, entrenar: verEntrenar });
                            const apartados = [
                              { titulo: "Resumen", texto: borrador.RESUMEN_EJECUTIVO, de: "Valoraciones y Seguimiento" },
                              { titulo: "Fortalezas", texto: borrador.FORTALEZAS_INFORME, de: "Área de mejora" },
                              { titulo: "Aspectos de mejora", texto: borrador.ASPECTOS_MEJORA_INFORME, de: mejoraInforme?.carencias.length ? "su Perfil y Área de mejora" : "su Perfil" },
                              { titulo: "Objetivos", texto: borrador.OBJETIVOS, de: playerTracking.some((s) => /individual/i.test(s.MODALIDAD)) ? "sus sesiones individuales" : "sus últimas sesiones de seguimiento" },
                            ].filter((a) => hayTexto(a.texto));
                            return (
                              <section className="min-w-0 space-y-3 rounded-2xl border border-[#C8A96B]/35 bg-[#C8A96B]/[0.05] p-4">
                                <div className="min-w-0" data-export-hide>
                                  <p className="text-sm font-semibold text-white">Borrador con lo que ya hay en su ficha</p>
                                  <p className="mt-0.5 text-[12px] text-white/60">Así saldría; se abre para editarlo y guardarlo.</p>
                                </div>
                                {apartados.length > 0 && <LaminaInforme nombre={nombreVisible(selected.name)} puesto={selected.puesto} foto={selected.photoFace || selected.photo} apartados={apartados} entradas={playerRatings} />}
                                <div className="flex flex-wrap items-center gap-2" data-export-hide>
                                  {apartados.length > 0 && (
                                    <button type="button" onClick={() => void exportaPdf(["informe"])} disabled={Boolean(exportando)} className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/12 px-3 text-xs font-semibold text-white/80 transition hover:border-white/30 hover:text-white disabled:opacity-50">
                                      <FileText size={14} aria-hidden /> PDF del borrador
                                    </button>
                                  )}
                                  <EnviarInforme nombre={nombreVisible(selected.name)} apartados={apartados} />
                                  <GoldButton
                                    icon={Pencil}
                                    onClick={() => {
                                      setFotoReport({ RESUMEN_EJECUTIVO: "", FORTALEZAS_INFORME: "", ASPECTOS_MEJORA_INFORME: "", OBJETIVOS: "", OBSERVACIONES_FINALES: "" });
                                      setReportForm(borrador);
                                      setShowReportForm(true);
                                    }}
                                  >
                                    {apartados.length ? "Usar este borrador" : "Escribir el informe"}
                                  </GoldButton>
                                </div>
                              </section>
                            );
                          })()
                        ) : (
                          <div className="grid min-w-0 gap-4 lg:grid-cols-2">
                            {/* Sólo los apartados escritos (07/11/2026). */}
                            {[
                              { titulo: "Resumen ejecutivo", icono: FileText, texto: playerReport.RESUMEN_EJECUTIVO, ancho: true },
                              { titulo: "Fortalezas", icono: CheckCircle2, texto: playerReport.FORTALEZAS_INFORME },
                              { titulo: "Aspectos de mejora", icono: Target, texto: playerReport.ASPECTOS_MEJORA_INFORME },
                              { titulo: "Objetivos", icono: Target, texto: playerReport.OBJETIVOS },
                              { titulo: "Observaciones finales", icono: ClipboardList, texto: playerReport.OBSERVACIONES_FINALES },
                            ]
                              .filter((a) => hayTexto(a.texto))
                              .map((a) => (
                                <Panel key={a.titulo} title={a.titulo} icon={a.icono} className={a.ancho ? "lg:col-span-2" : undefined}>
                                  <ProfileText text={a.texto} />
                                </Panel>
                              ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* ================= FORMULARIOS ================= */}

      {showTrackingForm &&
        selected &&
        createPortal(
          <FormModal
            title={
              editingTracking ? "Editar seguimiento" : "Nuevo seguimiento"
            }
            subtitle={
              volverA && !editingTracking ? (
                <>
                  {nombreVisible(selected.name)} ·{" "}
                  <Link href={volverA} className="font-semibold text-[color:var(--rmcf-gold-ink,#C8A96B)] hover:underline">
                    ← Volver {volverA === "/calendar" ? "al calendario" : "a la pantalla de antes"}
                  </Link>
                </>
              ) : (
                nombreVisible(selected.name)
              )
            }
            saving={saving}
            submitLabel={editingTracking ? "Actualizar" : "Guardar"}
            maxWidth="max-w-5xl"
            onClose={() => {
              setShowTrackingForm(false);
              setEditingTracking(null);
            }}
            onSubmit={saveTracking}
            auto={editingTracking ? autoTracking : null}
            onDeshacer={() =>
              void deshace(
                autoTracking,
                borradorTracking,
                fotoTracking,
                setTrackingForm,
                autoguardaTracking,
                () => {
                  setShowTrackingForm(false);
                  setEditingTracking(null);
                },
              )
            }
            aviso={
              borradorTracking.recuperado && (
                <AvisoBorrador
                  fecha={borradorTracking.recuperado.fecha}
                  onRecuperar={() => {
                    setTrackingForm(borradorTracking.recuperado!.valor);
                    borradorTracking.descarta();
                  }}
                  onDescartar={borradorTracking.descarta}
                />
              )
            }
          >
            <div className="grid min-w-0 gap-5">
              <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                <Field label="Fecha">
                  <input
                    type="date"
                    value={trackingForm.FECHA}
                    onChange={(e) =>
                      setTrackingForm({
                        ...trackingForm,
                        FECHA: e.target.value,
                      })
                    }
                    className={FIELD_CLASS}
                  />
                </Field>

                <Field label="Quién">
                  <select
                    value={trackingForm.QUIEN}
                    onChange={(e) =>
                      setTrackingForm({
                        ...trackingForm,
                        QUIEN: e.target.value,
                      })
                    }
                    className={FIELD_CLASS}
                  >
                    <option value="">Seleccionar...</option>

                    {QUIEN_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>

              <div className="grid min-w-0 gap-4 sm:grid-cols-3">
                <Field label="Modalidad">
                  <select
                    value={trackingForm.MODALIDAD}
                    onChange={(e) =>
                      setTrackingForm({
                        ...trackingForm,
                        MODALIDAD: e.target.value,
                      })
                    }
                    className={FIELD_CLASS}
                  >
                    <option value="">Seleccionar...</option>

                    {MODALIDAD_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="Momento">
                  <select
                    value={trackingForm.MOMENTO}
                    onChange={(e) =>
                      setTrackingForm({
                        ...trackingForm,
                        MOMENTO: e.target.value,
                      })
                    }
                    className={FIELD_CLASS}
                  >
                    <option value="">Seleccionar...</option>

                    {MOMENTO_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label="Estrategia">
                  <select
                    value={trackingForm.ESTRATEGIA}
                    onChange={(e) =>
                      setTrackingForm({
                        ...trackingForm,
                        ESTRATEGIA: e.target.value,
                      })
                    }
                    className={FIELD_CLASS}
                  >
                    <option value="">Seleccionar...</option>

                    {ESTRATEGIA_OPTIONS.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>

              {/* Seguimiento grupal: el mismo registro en más jugadores (sólo al crear). */}
              {!editingTracking && (
                <div className="min-w-0 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3">
                  <p className="mb-2 text-[11px] uppercase tracking-[0.14em] text-white/45">
                    Replicar en más jugadores{" "}
                    <span className="normal-case tracking-normal text-white/35">
                      {replicarEn.filter((id) => id !== selected.idJugador).length
                        ? `· grupal: se guarda también en ${replicarEn.filter((id) => id !== selected.idJugador).length}`
                        : "· opcional, para un seguimiento grupal"}
                    </span>
                  </p>
                  <SeleccionJugadores
                    jugadores={mergedPlayers
                      /* 16/11/2026: sin porteros (llevan su registro aparte), salvo el de la ficha. */
                      .filter((p) => !p.externo && (!esPortero(p.linea) || p.idJugador === selected.idJugador))
                      .map((p) => ({ id: p.idJugador, nombre: p.name, foto: p.photoFace || p.photo, posicion: p.position }))}
                    seleccion={replicarEn}
                    onCambia={(ids) => {
                      setReplicarEn(ids);

                      if (ids.some((id) => id !== selected.idJugador)) setTrackingForm((f) => ({ ...f, MODALIDAD: "GRUPAL" }));
                    }}
                    bloqueados={[selected.idJugador]}
                    alto="max-h-[180px]"
                  />
                </div>
              )}

              <div className="grid min-w-0 gap-4 lg:grid-cols-3">
                <Field label="Objetivo ofensivo">
                  <textarea
                    value={trackingForm.OBJETIVO_OFENSIVO}
                    onChange={(e) =>
                      setTrackingForm({
                        ...trackingForm,
                        OBJETIVO_OFENSIVO: e.target.value,
                      })
                    }
                    placeholder="Qué trabajamos con balón..."
                    className={`${FIELD_CLASS} min-h-[220px] resize-y`}
                  />
                </Field>

                <Field label="Objetivo defensivo">
                  <textarea
                    value={trackingForm.OBJETIVO_DEFENSIVO}
                    onChange={(e) =>
                      setTrackingForm({
                        ...trackingForm,
                        OBJETIVO_DEFENSIVO: e.target.value,
                      })
                    }
                    placeholder="Qué trabajamos sin balón..."
                    className={`${FIELD_CLASS} min-h-[220px] resize-y`}
                  />
                </Field>

                <Field label="Objetivo mental">
                  <textarea
                    value={trackingForm.OBJETIVO_MENTAL}
                    onChange={(e) =>
                      setTrackingForm({
                        ...trackingForm,
                        OBJETIVO_MENTAL: e.target.value,
                      })
                    }
                    placeholder="Actitud, hábitos, competitividad..."
                    className={`${FIELD_CLASS} min-h-[220px] resize-y`}
                  />
                </Field>
              </div>

              <Field label="Feedback" hint="Qué se le transmitió al jugador">
                <textarea
                  value={trackingForm.FEEDBACK}
                  onChange={(e) =>
                    setTrackingForm({
                      ...trackingForm,
                      FEEDBACK: e.target.value,
                    })
                  }
                  className={`${FIELD_CLASS} min-h-[220px] resize-y`}
                />
              </Field>
            </div>
          </FormModal>,
          document.body,
        )}

      {showProfileForm &&
        selected &&
        createPortal(
          <FormModal
            title="Editar perfil"
            subtitle={nombreVisible(selected.name)}
            saving={saving}
            submitLabel="Guardar perfil"
            maxWidth="max-w-4xl"
            onClose={() => setShowProfileForm(false)}
            onSubmit={saveProfile}
            auto={autoProfile}
            onDeshacer={() =>
              void deshace(
                autoProfile,
                borradorProfile,
                fotoProfile,
                setProfileForm,
                autoguardaPerfil,
                () => setShowProfileForm(false),
              )
            }
            aviso={
              borradorProfile.recuperado && (
                <AvisoBorrador
                  fecha={borradorProfile.recuperado.fecha}
                  onRecuperar={() => {
                    setProfileForm(borradorProfile.recuperado!.valor);
                    borradorProfile.descarta();
                  }}
                  onDescartar={borradorProfile.descarta}
                />
              )
            }
          >
            <div className="grid min-w-0 gap-5">
              <div className="grid min-w-0 gap-4 lg:grid-cols-3">
                <Field label="Con balón">
                  <textarea
                    value={profileForm.conBalon}
                    onChange={(e) =>
                      setProfileForm({
                        ...profileForm,
                        conBalon: e.target.value,
                      })
                    }
                    className={`${FIELD_CLASS} min-h-[150px] resize-y`}
                  />
                </Field>

                <Field label="Sin balón">
                  <textarea
                    value={profileForm.sinBalon}
                    onChange={(e) =>
                      setProfileForm({
                        ...profileForm,
                        sinBalon: e.target.value,
                      })
                    }
                    className={`${FIELD_CLASS} min-h-[150px] resize-y`}
                  />
                </Field>

                <Field label="Mental">
                  <textarea
                    value={profileForm.mental}
                    onChange={(e) =>
                      setProfileForm({
                        ...profileForm,
                        mental: e.target.value,
                      })
                    }
                    className={`${FIELD_CLASS} min-h-[150px] resize-y`}
                  />
                </Field>
              </div>

              <Field label="URL perfil Hudl">
                <input
                  value={profileForm.hudlPerfilUrl}
                  onChange={(e) =>
                    setProfileForm({
                      ...profileForm,
                      hudlPerfilUrl: e.target.value,
                    })
                  }
                  placeholder="https://..."
                  className={FIELD_CLASS}
                />
              </Field>

              <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4">
                <p className="mb-4 text-[10px] font-semibold uppercase tracking-[0.25em] text-[#C8A96B]">
                  Competencias · 0 a 10
                </p>

                <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                  {METRICS.map((metric) => {
                    const value = profileForm[metric.key];

                    return (
                      <div key={metric.key} className="min-w-0">
                        <div className="mb-2 flex items-baseline justify-between gap-2">
                          <span className="text-[10px] font-semibold uppercase tracking-[0.25em] text-white/40">
                            {metric.label}
                          </span>

                          <span
                            className="text-sm font-semibold tabular-nums"
                            style={{ color: scoreColor(Number(value || 0)) }}
                          >
                            {value || "—"}
                          </span>
                        </div>

                        <input
                          type="range"
                          min="0"
                          max="10"
                          step="1"
                          value={Number(value || 0)}
                          onChange={(e) =>
                            setProfileForm({
                              ...profileForm,
                              [metric.key]: e.target.value,
                            })
                          }
                          className="w-full accent-[#C8A96B]"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </FormModal>,
          document.body,
        )}

      {showVideoForm &&
        selected &&
        createPortal(
          <FormModal
            title={editingVideo ? "Editar vídeo" : "Nuevo vídeo"}
            subtitle={nombreVisible(selected.name)}
            saving={saving}
            submitLabel={editingVideo ? "Actualizar" : "Guardar"}
            onClose={() => {
              setShowVideoForm(false);
              setEditingVideo(null);
            }}
            onSubmit={saveVideo}
            auto={editingVideo ? autoVideo : null}
            onDeshacer={() =>
              void deshace(
                autoVideo,
                borradorVideo,
                fotoVideo,
                setVideoForm,
                autoguardaVideo,
                () => {
                  setShowVideoForm(false);
                  setEditingVideo(null);
                },
              )
            }
            aviso={
              borradorVideo.recuperado && (
                <AvisoBorrador
                  fecha={borradorVideo.recuperado.fecha}
                  onRecuperar={() => {
                    setVideoForm(borradorVideo.recuperado!.valor);
                    borradorVideo.descarta();
                  }}
                  onDescartar={borradorVideo.descarta}
                />
              )
            }
          >
            <div className="grid min-w-0 gap-5">
              <div className="grid min-w-0 gap-4 sm:grid-cols-2">
                <Field label="Fecha">
                  <input
                    type="date"
                    value={videoForm.FECHA}
                    onChange={(e) =>
                      setVideoForm({ ...videoForm, FECHA: e.target.value })
                    }
                    className={FIELD_CLASS}
                  />
                </Field>

                <Field label="Categoría" hint="Fortaleza, mejora, partido...">
                  <input
                    list="video-categorias"
                    value={videoForm.CATEGORIA}
                    onChange={(e) =>
                      setVideoForm({ ...videoForm, CATEGORIA: e.target.value })
                    }
                    className={FIELD_CLASS}
                  />

                  <datalist id="video-categorias">
                    {videoCategories.map((category) => (
                      <option key={category} value={category} />
                    ))}
                  </datalist>
                </Field>
              </div>

              <Field label="Título">
                <input
                  value={videoForm.TITULO}
                  onChange={(e) =>
                    setVideoForm({ ...videoForm, TITULO: e.target.value })
                  }
                  className={FIELD_CLASS}
                />
              </Field>

              <Field label="Descripción">
                <textarea
                  value={videoForm.DESCRIPCION}
                  onChange={(e) =>
                    setVideoForm({ ...videoForm, DESCRIPCION: e.target.value })
                  }
                  className={`${FIELD_CLASS} min-h-[130px] resize-y`}
                />
              </Field>

              <Field label="URL del vídeo" hint="Drive o YouTube">
                <input
                  value={videoForm.URL_VIDEO}
                  onChange={(e) =>
                    setVideoForm({ ...videoForm, URL_VIDEO: e.target.value })
                  }
                  placeholder="https://drive.google.com/file/d/..."
                  className={FIELD_CLASS}
                />
              </Field>
            </div>
          </FormModal>,
          document.body,
        )}

      {showReportForm &&
        selected &&
        createPortal(
          <FormModal
            title={playerReport ? "Editar informe" : "Nuevo informe"}
            subtitle={nombreVisible(selected.name)}
            saving={saving}
            submitLabel="Guardar informe"
            maxWidth="max-w-4xl"
            onClose={() => setShowReportForm(false)}
            onSubmit={saveReport}
            auto={autoReport}
            onDeshacer={() =>
              void deshace(
                autoReport,
                borradorReport,
                fotoReport,
                setReportForm,
                autoguardaInforme,
                () => setShowReportForm(false),
              )
            }
            aviso={
              borradorReport.recuperado && (
                <AvisoBorrador
                  fecha={borradorReport.recuperado.fecha}
                  onRecuperar={() => {
                    setReportForm(borradorReport.recuperado!.valor);
                    borradorReport.descarta();
                  }}
                  onDescartar={borradorReport.descarta}
                />
              )
            }
          >
            <div className="grid min-w-0 gap-5">
              <Field label="Resumen ejecutivo">
                <textarea
                  value={reportForm.RESUMEN_EJECUTIVO}
                  onChange={(e) =>
                    setReportForm({
                      ...reportForm,
                      RESUMEN_EJECUTIVO: e.target.value,
                    })
                  }
                  className={`${FIELD_CLASS} min-h-[130px] resize-y`}
                />
              </Field>

              <div className="grid min-w-0 gap-4 lg:grid-cols-2">
                <Field label="Fortalezas">
                  <textarea
                    value={reportForm.FORTALEZAS_INFORME}
                    onChange={(e) =>
                      setReportForm({
                        ...reportForm,
                        FORTALEZAS_INFORME: e.target.value,
                      })
                    }
                    className={`${FIELD_CLASS} min-h-[130px] resize-y`}
                  />
                </Field>

                <Field label="Aspectos de mejora">
                  <textarea
                    value={reportForm.ASPECTOS_MEJORA_INFORME}
                    onChange={(e) =>
                      setReportForm({
                        ...reportForm,
                        ASPECTOS_MEJORA_INFORME: e.target.value,
                      })
                    }
                    className={`${FIELD_CLASS} min-h-[130px] resize-y`}
                  />
                </Field>

                <Field label="Objetivos">
                  <textarea
                    value={reportForm.OBJETIVOS}
                    onChange={(e) =>
                      setReportForm({
                        ...reportForm,
                        OBJETIVOS: e.target.value,
                      })
                    }
                    className={`${FIELD_CLASS} min-h-[130px] resize-y`}
                  />
                </Field>

                <Field label="Observaciones finales">
                  <textarea
                    value={reportForm.OBSERVACIONES_FINALES}
                    onChange={(e) =>
                      setReportForm({
                        ...reportForm,
                        OBSERVACIONES_FINALES: e.target.value,
                      })
                    }
                    className={`${FIELD_CLASS} min-h-[130px] resize-y`}
                  />
                </Field>
              </div>
            </div>
          </FormModal>,
          document.body,
        )}

      {avisoGuardado}
    </>
  );
}
