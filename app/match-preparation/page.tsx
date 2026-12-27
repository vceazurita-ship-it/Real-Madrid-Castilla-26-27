"use client";
import { PendienteFuente } from "@/components/ui/PendienteFuente";

import { Antetitulo } from "@/components/ui/Migas";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import Link from "next/link";
import { toast } from "sonner";

import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { useSaveGuard } from "@/hooks/useSaveGuard";
import { useAutoSave } from "@/hooks/useAutoSave";
import { guardaEnLaHoja, leeRivales } from "@/lib/hojaRivales";
import { traeJson } from "@/lib/hojaCsv";
import { AutoSaveStatus } from "@/components/save-guard/AutoSaveStatus";
import { ColumnasPerdidas } from "@/components/save-guard/ColumnasPerdidas";
import RecursosRival, {
  type RecursoFijo,
} from "@/components/rivals/RecursosRival";
import { BocetoPlanDialog } from "@/components/match-preparation/BocetoPlanDialog";
import { PanelProyeccion, enClaro, useProyeccionJuego } from "@/components/proyeccion/PanelProyeccion";
import { PasesSegunPresion } from "@/components/proyeccion/PasesSegunPresion";
import { PartidoModeloRoboAlto } from "@/components/match-preparation/PartidoModeloRoboAlto";
import { fuerteYFlojoDelRival } from "@/components/rivals/VistazoRival";
import { useRivalPerfiles } from "@/hooks/useRivalPerfiles";
import { PorQueDelBoceto } from "@/components/match-preparation/PorQueDelBoceto";
import { KIND_MOTIVOS_PLAN, claveMotivosPlan, type BocetoPlan } from "@/lib/plan-partido/boceto";
import { EscudoEquipo } from "@/components/rivals/EscudoEquipo";
import { useEscudos } from "@/hooks/useEscudos";
import { useDuelosClaveConEstado, type DueloClave } from "@/hooks/useDuelosClave";
import { useContrasteRival } from "@/hooks/useContrasteRival";
import { useRivalOnce } from "@/hooks/useRivalOnce";
import { useRivalSquads } from "@/hooks/useRivalSquads";
import { desnuda } from "@/lib/rivals/youtube-listas";
import { conTildes } from "@/lib/rivals/tildes";
import { comoNombre } from "@/lib/duelos-onces";
import { mismoClub } from "@/lib/rivals/mismoClub";
import { sinErratas } from "@/lib/rivals/erratas";
import { useAdmin } from "@/hooks/useAdmin";
import { DUELOS, UMBRAL_DUELO, dueloQueDecide, fraseRecuentoPartes, ordenDelDuelo, pesoDelDuelo, sentidoDeLaConsigna } from "@/lib/duelos";
import { cargaOrdenRivales } from "@/lib/rivals/orden-calendario";
import { DESDE, comoNuestro, jornadaProxima, ordenaPartidos, type PartidoCastilla } from "@/lib/castilla/calendario";
import { cargaCalendario } from "@/hooks/useCalendario";
import { conRivalEnUrl } from "@/lib/rivals/rival-en-curso";
import { urlGolesDelEquipo } from "@/lib/rivals/goles-en-video";
import { BotonGolesEnVideo } from "@/components/rivals/BotonGolesEnVideo";
import { AccesosDelRival } from "@/components/rivals/AccesosDelRival";
import { useAmenazaDelRival } from "@/components/rivals/AmenazaDelRival";
import { useAmenazaAbp } from "@/components/rivals/AmenazaAbp";

import {
  Activity,
  Binoculars,
  Brain,
  CalendarDays,
  Check,
  ChevronDown,
  Copy,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  ClipboardList,
  Film,
  Flame,
  LoaderCircle,
  MapPin,
  Pencil,
  PlayCircle,
  Goal,
  Printer,
  RotateCcw,
  Ruler,
  Search,
  Shield,
  Sparkles,
  Swords,
  Target,
  ThumbsDown,
  ThumbsUp,
  TriangleAlert,
  MoreHorizontal,
} from "lucide-react";

import type { LucideIcon } from "lucide-react";
import { confirmar } from "@/lib/avisos";

import { useTextosEntrenar } from "@/components/ui/textos-analisis";
import { Desplegable, ESTADO, InfoTip, ORO_CP as ORO_DECIDE, Pastilla } from "@/components/ui/kit";
/*
|--------------------------------------------------------------------------
| PLAN DE PARTIDO
|--------------------------------------------------------------------------
| Página de consulta rápida en día de partido y de edición del informe.
| Dos modos claramente separados:
|
|   · LECTURA  -> el contenido se muestra como texto/listas legibles.
|   · EDICIÓN  -> los mismos bloques se convierten en campos editables.
|
| Todo el estado editable vive en `rivalActivo` y, en edición, se guarda solo
| unos segundos después de cada cambio (`useAutoSave`). `alEntrar` conserva la
| versión con la que se abrió la edición: es a la que vuelve «Deshacer».
*/

type Rival = Record<string, string>;

/*
| La fecha del partido, la de BeSoccer (29/10/2026, experto de fútbol). La
| hoja guarda «…T23:00:00Z» (la medianoche de Madrid del 1/11) y el partido es
| el sábado 31/10 a las 18:45: así lo dicen /rivals, /duelos y la pizarra. Sólo
| se cambia lo que se ve; el campo FECHA de la hoja no se toca (se autoguarda).
*/
const FECHAS_REALES = new Map<string, string>();
/* Y la hora oficial («21:15») cuando BeSoccer la publica (16/11/2026, fútbol: la cabecera iba sin hora). */
const HORAS_REALES = new Map<string, string>();

/*
| 21/11/2026 (jueces): el calendario de BeSoccer por jornada, también la de los
| partidos ya jugados. La J13 (vie 20/11) se quedaba con la fecha de la hoja
| (dom 22/11) porque el orden de /rivals sólo corrige las que quedan por jugar,
| y el sábado el plan abría «J13 Real Murcia · mañana, dom 22/11».
*/
const DEL_CALENDARIO = new Map<number, { fecha: string; hora: string; rival: string }>();

function apuntaCalendario(partidos: PartidoCastilla[]) {
  for (const uno of ordenaPartidos(partidos).map(comoNuestro)) {
    if (!uno.jornada || !/^\d{4}-\d{2}-\d{2}/.test(uno.cuando) || uno.cuando < DESDE) continue;

    const hora = uno.cuando.slice(11, 16);

    DEL_CALENDARIO.set(uno.jornada, { fecha: uno.cuando.slice(0, 10), hora: /^\d{2}:\d{2}$/.test(hora) && hora !== "00:00" ? hora : "", rival: uno.rival });
  }
}

/* La jornada de BeSoccer, si es contra el mismo equipo que la fila de la hoja. */
function delCalendario(r: Rival) {
  const uno = DEL_CALENDARIO.get(Number(r.JORNADA));

  return uno && mismoClub(uno.rival, String(r.EQUIPO ?? "")) ? uno : null;
}

function fechaDe(r: Rival | null | undefined): string {
  if (!r) return "";

  return delCalendario(r)?.fecha ?? FECHAS_REALES.get(`${r.EQUIPO}|${r.JORNADA}`) ?? r.FECHA;
}

function horaDe(r: Rival | null | undefined): string {
  if (!r) return "";

  return delCalendario(r)?.hora || HORAS_REALES.get(`${r.EQUIPO}|${r.JORNADA}`) || "";
}

/* Campos que cuentan para el porcentaje de preparación del informe. */
const CAMPOS_PLAN = [
  "ESTADO_EQUIPO",
  "CLAVES_PARTIDO",
  "CLAVES_EMOCIONALES",
  "ATAQUE",
  "DEFENSA",
  "ABP_OF",
  "ABP_DEF",
  "DUELOS_CB_FAVOR",
  "DUELOS_CB_CONTRA",
  "DUELOS_SB_FAVOR",
  "DUELOS_SB_CONTRA",
  "FORTALEZAS",
  "DEBILIDADES",
  "ESTRUCTURA_OF",
  "ESTRUCTURA_DEF",
  "HUDL_PLAYLIST",
  "HUDL_PARTIDO",
  "HUDL_ANALISIS",
  "DOC",
] as const;

/*
| Lo que se copia al replicar el plan de otra jornada: los textos. Los enlaces
| de vídeo y el informe son de ese rival, y la fecha, el campo y si somos
| locales son del partido, así que ésos no viajan.
*/
/*
| Las columnas de la hoja que se editan en esta pantalla: el plan y los datos
| del partido de la cabecera. Es lo único que se manda encima de la fila recién
| leída; el resto —el informe de scouting colectivo, sobre todo— se deja como
| esté en la hoja.
*/
const CAMPOS_DE_ESTA_PANTALLA: readonly string[] = [
  ...CAMPOS_PLAN,
  "EQUIPO",
  "FECHA",
  "DIMENSIONES",
  "LOCAL_VISITANTE",
];

const CAMPOS_REPLICABLES = CAMPOS_PLAN.filter(
  (campo) => !campo.startsWith("HUDL_") && campo !== "DOC",
);

const SECCIONES: { id: string; label: string; icon: LucideIcon }[] = [
  { id: "contexto", label: "Contexto", icon: ClipboardList },
  { id: "plan", label: "Plan de juego", icon: Target },
  { id: "duelos", label: "Duelos", icon: Swords },
  { id: "rival", label: "Análisis rival", icon: Shield },
  { id: "recursos", label: "Recursos", icon: Film },
];

/*
|--------------------------------------------------------------------------
| PALETAS POR BLOQUE
|--------------------------------------------------------------------------
| Las clases se escriben completas para que Tailwind las detecte al compilar.
*/

type Tone = "gold" | "green" | "red" | "violet" | "blue" | "neutral";

const TONES: Record<
  Tone,
  { text: string; border: string; bg: string; dot: string; ring: string }
> = {
  gold: {
    text: "text-[#C8A96B]",
    border: "border-[#C8A96B]/20",
    bg: "bg-[#C8A96B]/[0.05]",
    dot: "bg-[#C8A96B]",
    ring: "focus:border-[#C8A96B] focus:ring-[#C8A96B]/25",
  },
  green: {
    text: "text-emerald-300",
    border: "border-emerald-500/20",
    bg: "bg-emerald-500/[0.05]",
    dot: "bg-emerald-400",
    ring: "focus:border-emerald-400 focus:ring-emerald-400/25",
  },
  red: {
    text: "text-rose-300",
    border: "border-rose-500/20",
    bg: "bg-rose-500/[0.05]",
    dot: "bg-rose-400",
    ring: "focus:border-rose-400 focus:ring-rose-400/25",
  },
  violet: {
    text: "text-violet-300",
    border: "border-violet-500/20",
    bg: "bg-violet-500/[0.05]",
    dot: "bg-violet-400",
    ring: "focus:border-violet-400 focus:ring-violet-400/25",
  },
  blue: {
    text: "text-sky-300",
    border: "border-sky-500/20",
    bg: "bg-sky-500/[0.05]",
    dot: "bg-sky-400",
    ring: "focus:border-sky-400 focus:ring-sky-400/25",
  },
  neutral: {
    text: "text-white/70",
    border: "border-white/10",
    bg: "bg-white/[0.03]",
    dot: "bg-white/50",
    ring: "focus:border-white/40 focus:ring-white/20",
  },
};

/*
|--------------------------------------------------------------------------
| HELPERS
|--------------------------------------------------------------------------
*/

function relleno(valor: unknown) {
  return String(valor ?? "").trim().length > 0;
}

/*
| «LOCAL» de la hoja es que jugamos en casa (30/10/2026, fútbol): «CARTAGENA ·
| LOCAL · LO ESENCIAL» se leía como que el local era el Cartagena. Se dice
| desde nuestro lado, como la cabecera: «en casa» o «fuera».
*/
function ladoLegible(valor: unknown) {
  const lado = String(valor ?? "").trim();
  const bajo = lado.toLowerCase();

  return bajo.startsWith("l") ? "en casa" : bajo.startsWith("v") ? "fuera" : lado;
}

/*
| LO QUE ESCRIBE EL ANALISTA, ATADO A LO MEDIDO (30/10/2026, fútbol y análisis)
|
| Las cuatro listas del analista («Con balón · Ventaja: Extremos vs
| Laterales…») se leían aparte de las tarjetas medidas, y «Extremos vs
| Laterales» salía en ventaja y en desventaja sin decir que es el mismo
| duelo con y sin balón. Cada línea «A vs B» se lee como «nuestro A contra su
| B», se le saca el rol a cada lado y se busca el duelo medido de ese tipo
| (`DUELOS`, por `tipo`; con «D.» o «I.» también el lado). Si lo hay, la
| tarjeta lleva «El analista: ventaja con balón»; si no, la línea va a «Sólo
| en vídeo, sin medir». Sin «vs» no se intenta: va tal cual a esa línea.
|
| 31/10/2026 (petición del analista): lo escrito a mano se ve SIEMPRE y con su
| texto. En la tarjeta medida va la etiqueta con la línea tal cual la escribió
| («El analista · ventaja con balón: Extremos vs Laterales, 1v1 por fuera»), y
| lo que no casa con ningún duelo medido sale en tarjetas propias, «Duelos del
| analista», con el mismo diseño que las de los datos. Se edita donde siempre:
| «Editar» abre las cuatro listas.
*/
type LineaAnalista = { texto: string; etiqueta: string; campo: string };

const ETIQUETAS_ANALISTA: [string, string][] = [
  ["DUELOS_CB_FAVOR", "ventaja con balón"],
  ["DUELOS_CB_CONTRA", "desventaja con balón"],
  ["DUELOS_SB_FAVOR", "ventaja sin balón"],
  ["DUELOS_SB_CONTRA", "desventaja sin balón"],
];

function colorEtiquetaAnalista(etiqueta: string) {
  return etiqueta.startsWith("desventaja") ? "text-rose-300" : "text-emerald-300";
}

function rolDuelo(texto: string): string {
  const t = texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

  if (/media ?punta|enganche|\b10\b/.test(t)) return "mediapunta";
  if (/extrem|banda|\b(7|11)\b/.test(t)) return "extremo";
  if (/lateral|carriler|\b(2|3)\b/.test(t)) return "lateral";
  if (/central|zaguer|\b(4|5)\b/.test(t)) return "central";
  if (/delanter|punta|\b9\b/.test(t)) return "delantero";
  if (/pivote|mediocentro|medio centro|\b6\b|\b8\b|interior/.test(t)) return "pivote";

  return "";
}

function ladoDuelo(texto: string): "d" | "i" | "" {
  const t = texto.toLowerCase();

  if (/\b(d|dcho|der|derecho)\b\.?/.test(t)) return "d";
  if (/\b(i|izq|izquierdo)\b\.?/.test(t)) return "i";

  return "";
}

/* Palabras de puesto o de molde que, solas, no nombran un duelo. */
const MOLDE_DUELO = new Set(["perfil", "lateral", "extremo", "central", "centrales", "mediocentro", "pivote", "pivotes", "delantero", "interior", "mediapunta", "abp", "vs", "derecho", "izquierdo", "portero",
  /* «Duelos en ABP» a secas salía como tarjeta vacía (10/11/2026, jueces). */
  "duelos", "duelo", "extremos", "laterales", "banda", "bandas", "medios", "delanteros"]);

/**
 * ¿La línea del analista dice algo? (07/11/2026): con una cifra, con un nombre
 * propio o con seis palabras o más, sí; «ABP» o «Perfil derecho vs Perfil
 * izquierdo», no.
 */
function diceAlgo(texto: string) {
  const palabras = texto.trim().split(/\s+/).filter(Boolean);

  if (/\d/.test(texto) || palabras.length >= 6) return true;

  return palabras.some((p) => /^\p{Lu}/u.test(p) && !MOLDE_DUELO.has(p.toLowerCase().replace(/[^\p{L}]/gu, "")));
}

function lecturaDelAnalista(
  rival: Record<string, unknown> | null | undefined,
  grupos: { buscar: DueloClave[]; doble: DueloClave[]; vigilar: DueloClave[]; parejos: DueloClave[]; tendencia?: DueloClave[] },
) {
  const medidos = new Set([...grupos.buscar, ...grupos.doble, ...grupos.vigilar, ...grupos.parejos, ...(grupos.tendencia ?? [])].map((d) => d.clave));
  const etiquetas = new Map<string, LineaAnalista[]>();
  const sinMedir: LineaAnalista[] = [];

  for (const [campo, etiqueta] of ETIQUETAS_ANALISTA) {
    const lineas = String(rival?.[campo] ?? "")
      .split(/\r?\n|;/)
      .map((l) => l.replace(/^[\s\-–•*]+/, "").replace(/[.\s]+$/, "").trim())
      .filter(Boolean);

    for (const linea of lineas) {
      const [nuestro, suyo] = linea.split(/\s+vs\.?\s+|\s+contra\s+/i);
      const rolN = nuestro ? rolDuelo(nuestro) : "";
      const rolS = suyo ? rolDuelo(suyo) : "";
      const lado = nuestro ? ladoDuelo(nuestro) : "";

      const casan =
        rolN && rolS
          ? DUELOS.filter((def) => {
              const [a, b] = def.tipo.split("-");
              const encaja = (rol: string, parte: string) => rol === parte || (rol === "pivote" && parte === "medio");

              if (!encaja(rolN, a) || !encaja(rolS, b)) return false;

              return !lado || def.nuestros.some((h) => h.endsWith(`-${lado}`));
            }).filter((def) => medidos.has(def.clave))
          : [];

      if (casan.length === 0) {
        sinMedir.push({ texto: linea, etiqueta, campo });
        continue;
      }

      for (const def of casan) {
        const lista = etiquetas.get(def.clave) ?? [];

        if (!lista.some((l) => l.etiqueta === etiqueta && l.texto === linea)) lista.push({ texto: linea, etiqueta, campo });
        etiquetas.set(def.clave, lista);
      }
    }
  }

  return { etiquetas, sinMedir };
}

/** Frases genéricas de plantilla que se leerían como dato del partido («Buena energía…», «Foco de todos…»). */
function esTextoDePlantilla(valor: unknown) {
  const lineas = String(valor ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/\r?\n|;/)
    .map((l) => l.replace(/^[\s\-–•*\d.)]+/, "").trim())
    .filter(Boolean);

  return (
    lineas.length > 0 &&
    lineas.every((l) => /^(buena energia o mentalidad|foco de todos)/.test(l))
  );
}

function normalizar(valor: unknown) {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/* Sheets puede devolver ISO completo; <input type="date"> exige yyyy-mm-dd. */
function aValorDeInput(raw: unknown) {
  const texto = String(raw ?? "").trim();

  if (!texto) return "";

  const directo = texto.match(/^(\d{4})-(\d{2})-(\d{2})/);

  /* Un instante con zona («…T22:00:00.000Z», la medianoche de Madrid que
     manda la hoja) no se recorta: daba el día anterior. Ése va por la
     conversión a hora local de abajo (19/10/2026). */
  const conZona = /T\d{2}:\d{2}.*(Z|[+-]\d{2}:?\d{2})$/.test(texto);

  if (directo && !conZona) return `${directo[1]}-${directo[2]}-${directo[3]}`;

  const fecha = new Date(texto);

  if (Number.isNaN(fecha.getTime())) return "";

  const local = new Date(
    fecha.getTime() - fecha.getTimezoneOffset() * 60000
  );

  return local.toISOString().slice(0, 10);
}

function aFecha(raw: unknown) {
  const valor = aValorDeInput(raw);

  if (!valor) return null;

  const [anio, mes, dia] = valor.split("-").map(Number);

  return new Date(anio, mes - 1, dia);
}

function fechaLarga(raw: unknown) {
  const fecha = aFecha(raw);

  if (!fecha) return "Sin fecha";

  /* «Domingo, 25 de octubre de 2026»: sólo la inicial en mayúscula, que en español «de» no la lleva. */
  const larga = fecha.toLocaleDateString("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return larga.charAt(0).toUpperCase() + larga.slice(1);
}

/* «Sáb 31 oct» (30/10/2026). */
function fechaConDia(raw: unknown) {
  const fecha = aFecha(raw);

  if (!fecha) return "";

  const dia = fecha.toLocaleDateString("es-ES", { weekday: "short" }).replace(/\.$/, "");
  const resto = fecha.toLocaleDateString("es-ES", { day: "numeric", month: "short" }).replace(/\.$/, "");

  return `${dia.charAt(0).toUpperCase()}${dia.slice(1)} ${resto}`;
}

function fechaCorta(raw: unknown) {
  const fecha = aFecha(raw);

  if (!fecha) return "";

  return fecha.toLocaleDateString("es-ES", {
    day: "2-digit",
    month: "short",
  });
}

/* Días completos entre hoy y la fecha del partido. */
function diasHasta(raw: unknown, ahora: number) {
  const fecha = aFecha(raw);

  if (!fecha || !ahora) return null;

  /* El reloj llega de fuera (21/11/2026): nada de `new Date()` en el render. */
  const hoy = new Date(ahora);

  hoy.setHours(0, 0, 0, 0);

  return Math.round((fecha.getTime() - hoy.getTime()) / 86400000);
}

function etiquetaCuentaAtras(dias: number | null) {
  if (dias === null) return { texto: "Fecha por definir", urgente: false };

  if (dias === 0) return { texto: "Hoy es el partido", urgente: true };

  if (dias === 1) return { texto: "Mañana", urgente: true };

  if (dias === -1) return { texto: "Ayer", urgente: false };

  if (dias > 1) return { texto: `Faltan ${dias} días`, urgente: dias <= 3 };

  return { texto: `Hace ${Math.abs(dias)} días`, urgente: false };
}

/* Convierte un texto libre en viñetas: salto de línea y, opcionalmente, ";". */
function aVinetas(valor: unknown, separarPorPuntoYComa = false) {
  const texto = String(valor ?? "");

  if (!texto.trim()) return [];

  const partes = separarPorPuntoYComa
    ? texto.split(/[\n;]+/)
    : texto.split(/\r?\n+/);

  return partes
    /* Fuera también la numeración de la hoja: «1.», «A.», «2.B.», «b)» (30/10/2026). */
    .map((linea) => linea.replace(/^[\s•\-–·]+/, "").replace(/^(?:(?:\d{1,2}|[A-Za-z])[.)]){1,3}\s+/, "").trim())
    .filter(Boolean);
}

/* Cuántas claves del partido salen arriba, en «Lo esencial». */
const CLAVES_ESENCIALES = 3;

/* Las claves del partido, una por línea y sin la viñeta que traiga escrita. */
function lineasDeClaves(valor: unknown) {
  return String(valor ?? "")
    .split(/\r?\n/)
    .map((l) => l.replace(/^[\s\-–•*·]+/, "").trim())
    .filter(Boolean);
}

/*
 * Una línea que es sólo un título (ATAQUE CP, ÁREA, DEFENSA CR…): en
 * mayúsculas, corta y sin punto final. Se pinta como subtítulo y no como
 * viñeta.
 */
function esTituloDeApartado(linea: string) {
  const texto = linea.replace(/:\s*$/, "").trim();

  if (texto.length < 2 || texto.length > 40 || /[.;]$/.test(texto)) return false;

  return /\p{Lu}/u.test(texto) && !/\p{Ll}/u.test(texto);
}

/* Lo que quieren decir las siglas que el cuerpo técnico usa en el plan de juego. */
const SIGLAS_PLAN: Record<string, string> = {
  CP: "Ataque posicional u organizado",
  CR: "Contraataque o transición",
  ABP: "Acciones a balón parado",
  PTO: "Portero",
  /* 30/10/2026: también las abreviaturas que se escriben a mano. */
  def: "defensiva",
  Meso: "Mesociclo: el bloque de semanas de trabajo",
  MdJ: "Día de partido (MD-1, un día antes; MD+1, un día después)",
};

/*
 * El texto tal cual lo escribió el analista, con un `title` en cada sigla
 * conocida (y en Z1, Z2…: zonas del campo). No cambia ni una letra.
 */
/* La glosa corta que va al lado de la sigla la primera vez en cada línea (16/11/2026, ronda 18: «explicar las siglas junto a su primer uso»). */
const GLOSA_CORTA: Record<string, string> = {
  CP: "ataque posicional",
  CR: "contraataque",
  ABP: "balón parado",
  PTO: "portero",
};

function ConSiglas({ texto }: { texto: string }) {
  const partes = texto.split(/(?<![\p{L}\d])(CP|CR|ABP|PTO|Z\d|def|Meso|MdJ)(?![\p{L}\d])/u);
  const vistas = new Set<string>();

  return (
    <>
      {partes.map((p, i) => {
        const significado = i % 2 === 1 ? (SIGLAS_PLAN[p] ?? (/^Z\d$/.test(p) ? `Zona ${p.slice(1)} del campo` : "")) : "";
        const glosa = significado && !vistas.has(p) ? (GLOSA_CORTA[p] ?? (/^Z\d$/.test(p) ? `zona ${p.slice(1)}` : "")) : "";

        if (significado) vistas.add(p);

        return significado ? (
          /* Subrayado de puntos siempre a la vista: que se note que se explica (30/10/2026). */
          <span key={i}>
            <abbr title={significado} tabIndex={0} className="cursor-help underline decoration-white/40 decoration-dotted underline-offset-2">
              {p}
            </abbr>
            {glosa && <span className="text-[0.85em] text-white/55"> ({glosa})</span>}
          </span>
        ) : (
          p
        );
      })}
    </>
  );
}

/**
 * Informe colectivo del rival de este partido.
 *
 * El scouting y el plan comparten la misma hoja (`action=rivales`), así que
 * basta con arrastrar el ID para que la otra página abra el mismo partido.
 */
function enlaceAnalisisRival(rival: Rival | null) {
  const id = String(rival?.ID ?? "").trim();

  return id
    ? `/scout-rival-collective?rival=${encodeURIComponent(id)}`
    : "/scout-rival-collective";
}

/**
 * La pizarra de balón parado de este mismo partido.
 *
 * La pizarra se monta sobre el calendario y no sobre esta hoja, así que el
 * `ID` no le sirve de llave directa: lo traduce ella —por tablero ya atado,
 * por fecha o por nombre— al llegar. Lo que aquí importa es que el ABP que se
 * está escribiendo y las diapositivas que se van a proyectar dejen de estar en
 * dos sitios sin puente.
 */
/** El balón parado de este rival (/scout-rival-abp?equipo=NOMBRE). */
function enlaceAbpRival(rival: Rival | null) {
  const equipo = String(rival?.EQUIPO ?? "").trim();

  return equipo ? `/scout-rival-abp?equipo=${encodeURIComponent(equipo)}` : "/scout-rival-abp";
}

function enlacePizarraAbp(rival: Rival | null) {
  const id = String(rival?.ID ?? "").trim();

  return id ? `/abp-pizarra?rival=${encodeURIComponent(id)}` : "/abp-pizarra";
}

/*
|--------------------------------------------------------------------------
| TEXTAREA QUE CRECE CON EL CONTENIDO
|--------------------------------------------------------------------------
| Definido a nivel de módulo (no dentro de la página) para que React no lo
| desmonte en cada render y el campo no pierda el foco al escribir.
*/

function AutoTextarea({
  value,
  onChange,
  placeholder,
  minHeight = 150,
  tone = "neutral",
  label,
}: {
  value: string;
  onChange: (valor: string) => void;
  placeholder?: string;
  minHeight?: number;
  tone?: Tone;
  label: string;
}) {
  const ref = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = ref.current;

    if (!el) return;

    el.style.height = "auto";
    el.style.height = `${Math.max(el.scrollHeight, minHeight)}px`;
  }, [value, minHeight]);

  return (
    <textarea
      ref={ref}
      aria-label={label}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      style={{ minHeight }}
      className={`
        w-full resize-none rounded-2xl border border-white/15
        bg-[#0B0F14]/70 p-4 text-sm leading-6 text-white
        outline-none transition placeholder:text-white/25
        focus:ring-2 ${TONES[tone].ring}
      `}
    />
  );
}

/*
|--------------------------------------------------------------------------
| TEXTO EN MODO LECTURA
|--------------------------------------------------------------------------
*/

function ReadText({
  value,
  separarPorPuntoYComa = false,
  vacio = "Sin escribir todavía. Se rellena con «Editar informe».",
  apartados = false,
  titulo,
}: {
  value: unknown;
  separarPorPuntoYComa?: boolean;
  /* El título de la sección: el botón de plegar lo nombra («Desplegar Con balón»). */
  titulo?: string;
  vacio?: string;
  /* Las líneas en mayúsculas son títulos de apartado y las siglas llevan su significado. */
  apartados?: boolean;
}) {
  /*
  | Las erratas y las frases a medias (11/11/2026, marketing): «sentimento»,
  | o «Continuidad en la evolución de:» sin nada detrás. Una línea que acaba
  | en dos puntos se junta con la siguiente; si es la última, no sale. Sólo
  | pinta: lo guardado no se toca.
  */
  const items = useMemo(() => {
    const crudas = aVinetas(value, separarPorPuntoYComa).map((t) => sinErratas(t));
    const limpias: string[] = [];

    for (let i = 0; i < crudas.length; i++) {
      const item = crudas[i];

      if (!/:\s*$/.test(item) || (apartados && esTituloDeApartado(item))) {
        limpias.push(item);
        continue;
      }

      const siguiente = crudas[i + 1];

      if (siguiente === undefined) continue;
      if (apartados) {
        limpias.push(item);
        continue;
      }

      limpias.push(`${item.trim()} ${siguiente}`);
      i++;
    }

    return limpias;
  }, [value, separarPorPuntoYComa, apartados]);

  /*
  | Cinco líneas y «ver más» (10/11/2026, jueces): las columnas del plan
  | llegaban a veinte líneas y se leían como un muro. Lo plegado sigue en el
  | papel (print:flex), que es donde se lee entero.
  */
  const [todo, setTodo] = useState(false);
  const LIMITE = 5;
  const plegadas = todo ? 0 : Math.max(0, items.length - LIMITE);
  const oculta = (indice: number) => (!todo && plegadas > 1 && indice >= LIMITE ? "hidden print:flex" : "");
  const verMas =
    plegadas > 1 ? (
      <button
        type="button"
        onClick={() => setTodo(true)}
        className="mp-no-print mt-2 text-[13px] font-semibold text-[#C8A96B] hover:underline print:hidden"
      >
        {titulo ? `Desplegar «${titulo}» (${plegadas} más)` : `Ver ${plegadas} líneas más`}
      </button>
    ) : null;

  if (!items.length) {
    return (
      /* El aviso dice cómo rellenarlo: en el papel no pinta nada (lo que no
         tiene dato no se nombra en un informe; 19/10/2026). */
      <div className="flex items-center gap-2 rounded-2xl border border-dashed border-white/10 px-4 py-5 text-sm text-white/30 print:hidden">
        <CircleAlert size={15} />
        {vacio}
      </div>
    );
  }

  if (apartados) {
    /* El título sin viñeta y en negrita; lo que cuelga de él, sangrado. */
    return (
      <>
      <ul className="space-y-2.5 text-[14px] leading-6 text-white/85">
        {items.map((item, indice) => {
          const titulo = esTituloDeApartado(item);
          const dentro = items.slice(0, indice).some(esTituloDeApartado);

          return titulo ? (
            <li
              key={`${indice}-${item.slice(0, 12)}`}
              className={`font-bold tracking-wide text-white ${indice > 0 ? "pt-2" : ""} ${oculta(indice)}`}
            >
              <ConSiglas texto={item} />
            </li>
          ) : (
            <li key={`${indice}-${item.slice(0, 12)}`} className={`flex gap-2.5 ${dentro ? "pl-4" : ""} ${oculta(indice)}`}>
              <span
                aria-hidden
                className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#C8A96B]/70"
              />

              <span>
                <ConSiglas texto={item} />
              </span>
            </li>
          );
        })}
      </ul>
      {verMas}
      </>
    );
  }

  return (
    <>
    <ul className="space-y-2.5 text-[14px] leading-6 text-white/85">
      {items.map((item, indice) => (
        <li key={`${indice}-${item.slice(0, 12)}`} className={`flex gap-2.5 ${oculta(indice)}`}>
          <span
            aria-hidden
            className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-[#C8A96B]/70"
          />

          <span>
            <ConSiglas texto={item} />
          </span>
        </li>
      ))}
    </ul>
    {verMas}
    </>
  );
}

/*
|--------------------------------------------------------------------------
| BLOQUE DE CONTENIDO
|--------------------------------------------------------------------------
*/

function Bloque({
  titulo,
  icon: Icon,
  tone = "gold",
  value,
  editando,
  onChange,
  placeholder,
  minHeight = 150,
  separarPorPuntoYComa = false,
  vacio,
  apartados = false,
  className = "",
  lectura,
}: {
  /** Cómo se pinta en lectura, si no es la lista de viñetas de siempre. */
  lectura?: ReactNode;
  titulo: string;
  icon?: LucideIcon;
  tone?: Tone;
  value: unknown;
  editando: boolean;
  onChange: (valor: string) => void;
  placeholder?: string;
  minHeight?: number;
  separarPorPuntoYComa?: boolean;
  vacio?: string;
  apartados?: boolean;
  className?: string;
}) {
  const t = TONES[tone];

  const completo = relleno(value);

  /* En lectura, un bloque sin texto no se pinta (ni «pendiente» ni aviso). Tampoco si sólo trae frases de plantilla que nadie escribió para este partido. */
  if (!editando && (!completo || esTextoDePlantilla(value))) return null;

  return (
    <div
      className={`mp-card flex flex-col rounded-2xl border ${t.border} ${t.bg} p-5 ${className}`}
    >
      <div className="mb-4 flex items-center gap-2.5">
        {Icon && <Icon size={15} className={t.text} />}

        <h3
          className={`text-[12px] font-semibold uppercase tracking-[0.16em] ${t.text}`}
        >
          {titulo}
        </h3>

        <span
          aria-hidden
          title={completo ? "Completado" : "Pendiente"}
          className={`ml-auto h-1.5 w-1.5 rounded-full ${
            completo ? t.dot : "bg-white/15"
          }`}
        />
      </div>

      {editando ? (
        <AutoTextarea
          label={titulo}
          value={String(value ?? "")}
          onChange={onChange}
          placeholder={placeholder}
          minHeight={minHeight}
          tone={tone}
        />
      ) : lectura ? (
        lectura
      ) : (
        <ReadText
          value={value}
          separarPorPuntoYComa={separarPorPuntoYComa}
          vacio={vacio}
          apartados={apartados}
          titulo={titulo}
        />
      )}
    </div>
  );
}

/*
| ESTADO DEL EQUIPO COMO LISTA (10/11/2026, jueces): «Hugo: lesión muscular…»
| pasa a una fila por jugador con su estado en una chapa. El estado se lee de
| lo escrito (lesión, selección, sanción, duda); la fecha de vuelta sólo sale
| si el analista la escribió: no se inventa.
*/
function estadoDe(texto: string) {
  const t = texto.toLowerCase();

  if (/sanci/.test(t)) return { rotulo: "Sancionado", clase: "border-rose-400/40 text-rose-300" };
  if (/selecci|convocad/.test(t)) return { rotulo: "Con su selección", clase: "border-sky-400/40 text-sky-300" };
  if (/lesi|rotura|operad|baja/.test(t)) return { rotulo: "Lesionado", clase: "border-rose-400/40 text-rose-300" };
  if (/duda|molest|tocad|carga/.test(t)) return { rotulo: "Duda", clase: "border-amber-400/40 text-amber-300" };
  if (/disponible|alta|vuelve|recuperad/.test(t)) return { rotulo: "Disponible", clase: "border-emerald-400/40 text-emerald-300" };

  return null;
}

function vueltaDe(texto: string) {
  const m = /(vuelve|regresa|alta|disponible)[^.;]*?(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|MD[+-]?\d|\bJ\d{1,2}\b|\d{1,2} de [a-záéíóú]+)/i.exec(texto);

  return m ? m[2] : "";
}

function EstadoEquipo({ value }: { value: unknown }) {
  const lineas = aVinetas(value, false);

  return (
    <ul className="space-y-2.5 text-[14px] leading-6 text-white/85">
      {lineas.map((linea, i) => {
        const m = /^([^:]{2,32}):\s*(.+)$/.exec(linea);
        const estado = m ? estadoDe(m[2]) : null;
        const vuelta = m ? vueltaDe(m[2]) : "";

        return m ? (
          <li key={`${i}-${linea.slice(0, 10)}`} className="min-w-0">
            <span className="flex flex-wrap items-center gap-2">
              <b className="font-semibold text-white">{m[1].trim()}</b>
              {estado && <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${estado.clase}`}>{estado.rotulo}</span>}
              {vuelta && <span className="text-[12px] text-white/60">vuelve: {vuelta}</span>}
            </span>
            <span className="block text-[13px] leading-5 text-white/65">{m[2]}</span>
          </li>
        ) : (
          <li key={`${i}-${linea.slice(0, 10)}`} className="flex gap-2.5 text-white/75">
            <span aria-hidden className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-sky-300/60" />
            <span>{linea}</span>
          </li>
        );
      })}
    </ul>
  );
}

/*
|--------------------------------------------------------------------------
| DATO DE CABECERA
|--------------------------------------------------------------------------
*/

function DatoCabecera({
  etiqueta,
  icon: Icon,
  children,
}: {
  etiqueta: string;
  icon: LucideIcon;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3.5">
      <p className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.16em] text-white/45">
        <Icon size={12} />
        {etiqueta}
      </p>

      <div className="mt-1.5 text-sm font-semibold text-white">{children}</div>
    </div>
  );
}

/*
|--------------------------------------------------------------------------
| SELECTOR DE PARTIDO
|--------------------------------------------------------------------------
| Buscador + listado con jornada, rival y fecha. Sustituye al <select>
| nativo, ilegible cuando hay 30+ jornadas.
*/

function RivalPicker({
  rivales,
  activo,
  onSelect,
  bloqueado,
}: {
  rivales: Rival[];
  activo: Rival | null;
  onSelect: (rival: Rival) => void;
  bloqueado: boolean;
}) {
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState("");

  const escudoDe = useEscudos();

  const contenedor = useRef<HTMLDivElement | null>(null);
  const inputBusqueda = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!abierto) return;

    const fuera = (evento: MouseEvent) => {
      if (
        contenedor.current &&
        !contenedor.current.contains(evento.target as Node)
      ) {
        setAbierto(false);
      }
    };

    const escape = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") setAbierto(false);
    };

    document.addEventListener("mousedown", fuera);
    document.addEventListener("keydown", escape);

    inputBusqueda.current?.focus();

    return () => {
      document.removeEventListener("mousedown", fuera);
      document.removeEventListener("keydown", escape);
    };
  }, [abierto]);

  const filtrados = useMemo(() => {
    const consulta = normalizar(busqueda);

    if (!consulta) return rivales;

    return rivales.filter((r) =>
      normalizar(`J${r.JORNADA} ${r.EQUIPO}`).includes(consulta)
    );
  }, [rivales, busqueda]);

  return (
    <div ref={contenedor} className="relative min-w-0 flex-1">
      <button
        type="button"
        disabled={bloqueado}
        onClick={() => {
          setBusqueda("");
          setAbierto((v) => !v);
        }}
        aria-haspopup="listbox"
        aria-expanded={abierto}
        title={
          bloqueado
            ? "Guarda o cancela los cambios para cambiar de partido"
            : "Cambiar de partido"
        }
        className="
          flex w-full items-center gap-3 rounded-2xl border border-white/10
          bg-[#111827] px-4 py-3 text-left transition
          hover:border-[#C8A96B]/40
          focus:outline-none focus:ring-2 focus:ring-[#C8A96B]/40
          disabled:cursor-not-allowed disabled:opacity-50
        "
      >
        <span className="shrink-0 rounded-lg bg-[#C8A96B]/15 px-2 py-1 text-[11px] font-bold tracking-wider text-[#C8A96B]">
          J{String(activo?.JORNADA ?? "--").padStart(2, "0")}
        </span>

        {activo?.EQUIPO && (
          <EscudoEquipo
            nombre={activo.EQUIPO}
            escudo={escudoDe(activo.EQUIPO)}
            lado={26}
            segunModo
          />
        )}

        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-white">
            {activo?.EQUIPO || "Selecciona un partido"}
          </span>

          <span className="block text-[11px] text-white/40">
            {fechaLarga(fechaDe(activo))}
          </span>
        </span>

        <ChevronDown
          size={16}
          className={`shrink-0 text-white/40 transition-transform ${
            abierto ? "rotate-180" : ""
          }`}
        />
      </button>

      {abierto && (
        <div
          role="listbox"
          className="
            absolute left-0 right-0 top-full z-40 mt-2 overflow-hidden
            rounded-2xl border border-white/10 bg-[#111827] shadow-2xl
          "
        >
          <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
            <Search size={15} className="shrink-0 text-white/35" />

            <input
              ref={inputBusqueda}
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar rival o jornada..."
              aria-label="Buscar partido"
              className="w-full bg-transparent text-sm text-white outline-none placeholder:text-white/30"
            />
          </div>

          <div className="max-h-[340px] overflow-y-auto py-1">
            {filtrados.length === 0 && (
              <p className="px-4 py-6 text-center text-sm text-white/35">
                Ningún partido coincide
              </p>
            )}

            {filtrados.map((r) => {
              const seleccionado = String(r.ID) === String(activo?.ID);

              return (
                <button
                  key={r.ID}
                  type="button"
                  role="option"
                  aria-selected={seleccionado}
                  onClick={() => {
                    onSelect(r);
                    setAbierto(false);
                  }}
                  className={`
                    flex w-full items-center gap-3 px-4 py-2.5 text-left transition
                    ${seleccionado ? "bg-[#C8A96B]/10" : "hover:bg-white/[0.04]"}
                  `}
                >
                  <span
                    className={`
                      w-9 shrink-0 rounded-lg px-1.5 py-1 text-center text-[11px] font-bold
                      ${
                        seleccionado
                          ? "bg-[#C8A96B] text-black"
                          : "bg-white/[0.06] text-white/50"
                      }
                    `}
                  >
                    {String(r.JORNADA ?? "--").padStart(2, "0")}
                  </span>

                  <EscudoEquipo
                    nombre={r.EQUIPO ?? ""}
                    escudo={escudoDe(r.EQUIPO ?? "")}
                    lado={22}
                    segunModo
                  />

                  <span className="min-w-0 flex-1 truncate text-sm text-white">
                    {r.EQUIPO}
                  </span>

                  <span className="shrink-0 text-[11px] text-white/55">
                    {fechaCorta(fechaDe(r))}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/*
|--------------------------------------------------------------------------
| ANILLO DE PROGRESO
|--------------------------------------------------------------------------
*/

function AnilloProgreso({
  porcentaje,
  completados,
  total,
}: {
  porcentaje: number;
  completados: number;
  total: number;
}) {
  const radio = 30;

  const circunferencia = 2 * Math.PI * radio;

  return (
    <div className="flex items-center gap-4">
      <div className="relative h-[76px] w-[76px] shrink-0">
        <svg viewBox="0 0 76 76" className="h-full w-full -rotate-90">
          <circle
            cx="38"
            cy="38"
            r={radio}
            fill="none"
            /* En `style`, que sí resuelve la variable del tema: el blanco
               escrito como atributo desaparecía en modo día (19/10/2026). */
            style={{ stroke: "rgb(var(--rmcf-ink-rgb) / .1)" }}
            strokeWidth="6"
          />

          <circle
            cx="38"
            cy="38"
            r={radio}
            fill="none"
            stroke="#C8A96B"
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={circunferencia}
            strokeDashoffset={
              circunferencia - (circunferencia * porcentaje) / 100
            }
            className="transition-all duration-700"
          />
        </svg>

        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-base font-bold text-white">{porcentaje}%</span>
        </div>
      </div>

      <div>
        <p className="text-[11px] uppercase tracking-[0.16em] text-white/45">
          Informe preparado
        </p>

        <p className="mt-1 text-sm font-semibold text-white">
          {completados} de {total} bloques
        </p>

        <p className="mt-0.5 text-[11px] text-white/35">
          {total - completados === 0
            ? "Plan completo"
            : `${total - completados} pendientes`}
        </p>
      </div>
    </div>
  );
}

/*
|--------------------------------------------------------------------------
| ESQUELETO DE CARGA
|--------------------------------------------------------------------------
*/

function Esqueleto() {
  return (
    <div className="animate-pulse space-y-6">
      <div className="h-44 rounded-3xl border border-white/10 bg-white/[0.03]" />

      <div className="grid gap-6 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-56 rounded-2xl border border-white/10 bg-white/[0.03]"
          />
        ))}
      </div>

      <div className="h-80 rounded-3xl border border-white/10 bg-white/[0.03]" />
    </div>
  );
}

/*
|--------------------------------------------------------------------------
| PÁGINA
|--------------------------------------------------------------------------
*/

/*
|--------------------------------------------------------------------------
| REPLICAR DE OTRA JORNADA
|--------------------------------------------------------------------------
| Un desplegable con las jornadas que tienen plan escrito. Elegir una copia
| sus textos en el partido abierto (lo hace la página, con confirmación).
*/
function ReplicarPlan({
  jornadas,
  onElegir,
}: {
  jornadas: { rival: Rival; apartados: number }[];
  onElegir: (rival: Rival) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;

    const fuera = (e: MouseEvent) => {
      if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false);
    };

    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setAbierto(false);
    };

    document.addEventListener("mousedown", fuera);
    document.addEventListener("keydown", escape);

    return () => {
      document.removeEventListener("mousedown", fuera);
      document.removeEventListener("keydown", escape);
    };
  }, [abierto]);

  return (
    <div ref={caja} className="relative">
      <button
        type="button"
        onClick={() => setAbierto(!abierto)}
        disabled={jornadas.length === 0}
        aria-expanded={abierto}
        title={
          jornadas.length === 0
            ? "Todavía no hay otra jornada con plan escrito"
            : "Copiar el plan de otra jornada en ésta y editarlo desde ahí"
        }
        className="
          flex items-center gap-2 rounded-xl border border-white/10
          bg-white/[0.03] px-3.5 py-2.5 text-sm text-white/70 transition
          hover:border-white/25 hover:text-white
          disabled:cursor-not-allowed disabled:opacity-40
        "
      >
        <Copy size={15} />

        <span className="md:hidden">Replicar</span>
        <span className="hidden md:inline">Replicar de otra jornada</span>
      </button>

      {abierto && (
        <div className="absolute right-0 top-full z-40 mt-2 max-h-80 w-[min(20rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border border-white/10 bg-[#11161C] p-1 shadow-2xl">
          <p className="px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-white/45">
            Copiar el plan de…
          </p>

          {jornadas.map(({ rival, apartados }) => (
            <button
              key={String(rival.ID)}
              type="button"
              onClick={() => {
                setAbierto(false);
                onElegir(rival);
              }}
              className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition hover:bg-white/[0.05]"
            >
              <span className="w-8 shrink-0 text-xs font-semibold tabular-nums text-[#C8A96B]">
                J{String(rival.JORNADA ?? "--").padStart(2, "0")}
              </span>

              <span className="min-w-0 flex-1 truncate text-sm text-white/85">
                {rival.EQUIPO}
              </span>

              <span className="shrink-0 text-[11px] tabular-nums text-white/40">
                {apartados}/{CAMPOS_REPLICABLES.length}
              </span>
            </button>
          ))}

          <p className="px-3 py-2 text-[11px] leading-relaxed text-white/35">
            Se copian los textos del plan; los vídeos, el informe, la fecha y
            el campo se quedan los de este partido.
          </p>
        </div>
      )}
    </div>
  );
}

export default function MatchPreparation() {
  /* 13/12/2026: «Qué entrenamos», sólo con el interruptor de Ajustes encendido. */
  const verEntrenar = useTextosEntrenar();
  const [rivales, setRivales] = useState<Rival[]>([]);
  /* Sólo para repintar cuando llega el calendario de BeSoccer. */
  const [, setCalendarioListo] = useState(0);

  useEffect(() => {
    let vivo = true;

    void cargaOrdenRivales().then((orden) => {
      if (!vivo) return;

      for (const partido of orden.partidos) {
        if (partido.fecha && partido.jornada) FECHAS_REALES.set(`${partido.equipo}|${partido.jornada}`, partido.fecha);
        if (partido.hora && partido.jornada) HORAS_REALES.set(`${partido.equipo}|${partido.jornada}`, partido.hora);
      }

      setCalendarioListo((n) => n + 1);
    });

    return () => {
      vivo = false;
    };
  }, []);
  const [rivalActivo, setRivalActivo] = useState<Rival | null>(null);

  /* El reloj, una vez y fuera del render (como la portada): la cuenta atrás del partido. */
  const [ahora, setAhora] = useState(0);

  useEffect(() => {
    const id = setTimeout(() => setAhora(Date.now()), 0);

    return () => clearTimeout(id);
  }, []);

  const [modoEdicion, setModoEdicion] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [seccionActiva, setSeccionActiva] = useState("contexto");

  /*
  | La pestaña activa, centrada en la barra (29/10/2026): en el móvil la barra
  | se desliza y «Análisis rival» quedaba cortada en «An» aunque fuera la
  | sección en pantalla. Se mueve sólo el `scrollLeft` de la barra, nunca la
  | página.
  */
  const barraSecciones = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const barra = barraSecciones.current;
    const activa = barra?.querySelector<HTMLElement>('[data-activa="true"]');

    if (!barra || !activa || barra.scrollWidth <= barra.clientWidth) return;

    barra.scrollTo({ left: activa.offsetLeft - (barra.clientWidth - activa.offsetWidth) / 2, behavior: "smooth" });
  }, [seccionActiva]);

  /* El escudo del club, que la hoja no trae: ver `hooks/useEscudos`. */
  const escudoDeRival = useEscudos();

  /* La hoja de destino descarta en silencio los campos sin columna propia,
     así que el guardado se comprueba releyendo antes de cerrar la edición. */
  const {
    verificar: verificarGuardado,
    dialogo: avisoGuardado,
    columnasPerdidas,
  } = useSaveGuard();

  /* ---------------------------------------------------------------- CARGA */

  /* `recargas` fuerza un nuevo fetch; `idPreferido` conserva el partido
     abierto tras un reintento. */
  const [recargas, setRecargas] = useState(0);

  const idPreferido = useRef<string | undefined>(undefined);

  const recargar = useCallback((id?: string) => {
    idPreferido.current = id;

    setRecargas((valor) => valor + 1);
  }, []);

  /* Si se está editando cuando llega la hoja al día, no se pisa lo escrito. */
  const editandoAhora = useRef(false);

  useEffect(() => {
    editandoAhora.current = modoEdicion;
  }, [modoEdicion]);

  /*
  | Cuándo empezó y cuándo se verificó el último guardado (ms). La relectura
  | al día de la carga tarda lo suyo y puede volver DESPUÉS de cerrar la
  | edición con la fila de antes de guardar: con `editandoAhora` ya en falso,
  | pisaba lo recién escrito. Si ha habido un guardado desde que salió —o hay
  | uno en marcha—, se descarta.
  */
  const ultimoGuardadoVerificado = useRef(0);

  /*
  | LA CARGA, EN DOS TIEMPOS
  |
  | Antes se pedía al Apps Script directamente y sin caché: 30-70 segundos en
  | frío cada vez que se entraba, y a veces ni eso («No se han podido cargar
  | los partidos»). Ahora se abre con la copia de `/api/rivals` —memoria del
  | servidor o Supabase, décimas de segundo; con `rancia=1`, aunque sea de
  | antes del último guardado— y por detrás se pide la hoja al
  | día (`fresco=1`). Cuando llega, se cambia en silencio; si para entonces
  | ya se está editando y la fila abierta había cambiado en la hoja, se avisa
  | en vez de pisar nada.
  */
  useEffect(() => {
    let cancelado = false;

    const ordena = (data: unknown) => {
      const lista: Rival[] = Array.isArray(data) ? (data as Rival[]) : [];

      return lista.sort(
        (a, b) => Number(a?.JORNADA ?? 0) - Number(b?.JORNADA ?? 0)
      );
    };

    async function alDia(copia: Rival[]) {
      const empezo = Date.now();

      try {
        const res = await fetch("/api/rivals?action=rivales&fresco=1", {
          cache: "no-store",
        });

        if (!res.ok) return;

        const nueva = ordena(await res.json());

        if (cancelado || nueva.length === 0) return;

        /* Se guardó algo mientras volaba: esto puede ser la hoja de antes. */
        if (ultimoGuardadoVerificado.current > empezo) return;

        setRivales(nueva);

        setRivalActivo((previo) => {
          if (!previo) return previo;

          const suya = nueva.find((r) => String(r.ID) === String(previo.ID));

          if (!suya) return previo;

          if (!editandoAhora.current) return suya;

          const deAntes = copia.find((r) => String(r.ID) === String(previo.ID));

          if (JSON.stringify(deAntes) !== JSON.stringify(suya)) {
            toast.warning(
              "Este plan había cambiado en la hoja mientras abrías la edición. Revisa que no falte nada de lo último antes de seguir."
            );
          }

          return previo;
        });
      } catch {
        /* Sin la hoja al día se queda la copia, que es lo que ya se ve. */
      }
    }

    async function cargarRivales() {
      setCargando(true);
      setError(null);

      try {
        /* La hoja y el calendario de BeSoccer a la vez: el próximo lo decide el calendario. */
        const [data, partidos] = await Promise.all([
          traeJson("/api/rivals?action=rivales&rancia=1", {
            forzar: recargas > 0,
          }),
          cargaCalendario(),
        ]);

        if (cancelado) return;

        apuntaCalendario(partidos);

        const lista = ordena(data);

        void alDia(lista);

        setRivales(lista);

        /*
        | Por defecto abrimos el próximo partido, no el primero de la lista.
        | 21/11/2026: con la regla de la portada (`alrededorDe`: la hora de
        | Madrid de BeSoccer y 2,5 h de gracia). Antes era la primera fila con
        | fecha de hoy en adelante, y la fecha de la hoja de la J13 (dom 22/11)
        | la dejaba de «próxima» el sábado, con la J13 ya jugada el viernes.
        | Sin calendario, la regla de antes.
        */
        const ahoraMismo = Date.now();
        const jornadaBs = jornadaProxima(partidos, ahoraMismo);
        const proximo =
          (jornadaBs ? lista.find((r) => Number(r.JORNADA) === jornadaBs && delCalendario(r)) : undefined) ??
          lista.find((r) => {
            const dias = diasHasta(fechaDe(r), ahoraMismo);

            return dias !== null && dias >= 0;
          }) ?? lista[lista.length - 1];

        /* Enlace directo desde el análisis del rival:
           /match-preparation?rival=<ID>. Manda sobre el próximo partido, pero
           no sobre el partido que se estuviera viendo antes de un reintento. */
        const enlazado = new URLSearchParams(window.location.search).get(
          "rival"
        );

        const buscado = idPreferido.current ?? enlazado ?? undefined;
        /* Con sólo `?equipo=` (la Pizarra táctica, 05/12/2026): su partido que viene; si ya se jugó, el último. */
        const equipoEnlazado = new URLSearchParams(window.location.search).get("equipo") ?? "";
        const delEquipo = equipoEnlazado && !buscado ? lista.filter((r) => mismoClub(String(r.EQUIPO ?? ""), equipoEnlazado)) : [];
        const porEquipo =
          delEquipo.find((r) => {
            const dias = diasHasta(fechaDe(r), ahoraMismo);
            return dias !== null && dias >= 0;
          }) ?? delEquipo[delEquipo.length - 1];

        const elegido =
          lista.find((r) => String(r.ID) === String(buscado)) ?? porEquipo ?? proximo ?? null;

        /* El `?rival=` se queda en la barra y se mantiene al día (ver el
           efecto de abajo): un plan se puede guardar en marcadores y mandar. */
        setRivalActivo(elegido ?? null);
          } catch (e) {
        if (cancelado) return;

        console.error("Error cargando rivales:", e);

        setRivales([]);

        setError(
          "No se han podido cargar los partidos. Comprueba la conexión e inténtalo de nuevo."
        );
      } finally {
        if (!cancelado) setCargando(false);
      }
    }

    cargarRivales();

    return () => {
      cancelado = true;
    };
  }, [recargas]);

  /*
  | LA URL DICE QUÉ PARTIDO SE ESTÁ VIENDO (11/10/2026).
  |
  | Hasta ahora el `?rival=<ID>` con el que llegaba el enlace del scouting se
  | borraba nada más abrir, así que un plan no tenía dirección: no se podía
  | guardar en marcadores ni pegar en un mensaje. Ahora la barra sigue al
  | partido elegido, con `replaceState` para no apilar un paso del historial
  | por cada cambio de rival. Se conserva `history.state`: Next guarda ahí
  | el árbol de la ruta.
  */
  const idActivo = String(rivalActivo?.ID ?? "").trim();

  useEffect(() => {
    if (!idActivo) return;

    const url = new URL(window.location.href);

    if (url.searchParams.get("rival") === idActivo) return;

    url.searchParams.set("rival", idActivo);

    window.history.replaceState(window.history.state, "", url);
  }, [idActivo]);

  /* --------------------------------------------------------------- ESTADO */

  const setCampo = useCallback((campo: string, valor: string) => {
    setRivalActivo((previo) =>
      previo ? { ...previo, [campo]: valor } : previo
    );
  }, []);

  const completados = useMemo(
    () => CAMPOS_PLAN.filter((campo) => relleno(rivalActivo?.[campo])).length,
    [rivalActivo]
  );

  const porcentaje = Math.round((completados / CAMPOS_PLAN.length) * 100);

  const indiceActual = useMemo(
    () => rivales.findIndex((r) => String(r.ID) === String(rivalActivo?.ID)),
    [rivales, rivalActivo]
  );

  const dias = diasHasta(fechaDe(rivalActivo), ahora);

  const cuentaAtras = etiquetaCuentaAtras(dias);

  /* Los duelos de más ventaja y de más riesgo de /duelos, con jugador y cifra. */
  const { datos: duelosClave, listo: duelosListos } = useDuelosClaveConEstado(rivalActivo?.EQUIPO ?? "");
  /* Mientras se miden, la sección y su pestaña ya salen (en el móvil tardan y no salían, 16/11/2026). */
  const duelosEnCamino = !duelosListos && Boolean(rivalActivo?.EQUIPO);
  /* `/duelos` se abre con el mismo rival que este plan, no con el próximo. */
  /* Con las dos llaves del plan elegido (21/11/2026): `?equipo=` y `?rival=`, como la tira de accesos. */
  const enlaceDuelos = rivalActivo?.EQUIPO || rivalActivo?.ID ? conRivalEnUrl("/duelos", { equipo: String(rivalActivo?.EQUIPO ?? ""), id: String(rivalActivo?.ID ?? "") }) : "/duelos";
  const contraste = useContrasteRival(rivalActivo?.EQUIPO ?? "");
  /*
  | 01/12/2026 (navegación, fase 4 «una cifra, una fuente»): el dibujo puesto
  | en la ficha del rival manda en Plantillas, Duelos y la pizarra. Si el de
  | BeSoccer no es ése (J14: 3-4-3 puesto, BeSoccer empatado, Wyscout 4-2-3-1),
  | el plan lo dice en vez de enseñar otro dibujo como si fuera el único.
  */
  const dibujoPuesto = useRivalOnce(rivalActivo?.EQUIPO ?? "").doc.dibujo ?? "";
  /* El balón parado, plegado: sólo se pide al abrirlo (pesa en el servidor). */
  /* Abierto (17/11/2026, ronda 20, fútbol y marketing): contra un rival que defiende mal el córner es lo que más pesa. */
  const [abpAbierto, setAbpAbierto] = useState(true);
  /*
  | TRES IDEAS ARRIBA (16/11/2026, jueces): dónde hacerle daño, de qué cuidarnos
  | y el duelo que decide, cada una con su dato. Salen de la proyección y de los
  | duelos de abajo; lo que no tiene dato no sale.
  */
  const jornadaDelPlan = Number(rivalActivo?.JORNADA) || null;
  const proyeccionJuego = useProyeccionJuego(rivalActivo?.EQUIPO ?? null, jornadaDelPlan);
  /*
  | CÓMO LE GANAMOS (16/11/2026, ronda 17, jueces de fútbol): arriba del todo,
  | una idea por fase y cada una con la métrica que ya está en pantalla —su
  | salida ante nuestra presión, lo nuestro con balón y su punto débil— y, como
  | cuarta línea, el duelo que decide. Lo que no tiene dato no sale.
  */
  const perfilesRival = useRivalPerfiles(rivalActivo?.EQUIPO ?? "");
  const extremosRival = perfilesRival && rivalActivo?.EQUIPO ? fuerteYFlojoDelRival(rivalActivo.EQUIPO, perfilesRival.aspectos ?? [], perfilesRival.equipos ?? 0) : null;
  const cornerEnContra = (() => {
    if (!perfilesRival) return null;
    const fila = (perfilesRival.aspectos ?? []).flatMap((a) => a.filas).find((f) => /c[óo]rners con remate/i.test(f.nombre));
    if (!fila || !fila.puesto || !fila.de) return null;
    /* La base en bruto (27/11/2026, jueces, ronda 9): «44,6 % · 25 de 56 córners», con «tendencia» por debajo de 15 remates. */
    const base = fila.base ? `${Math.round(fila.base.arriba)} de ${Math.round(fila.base.abajo)} córners${fila.partidos ? ` en ${fila.partidos} partidos` : ""}` : "";
    const tendencia = !!fila.base && (fila.base.arriba < 15 || fila.base.abajo < 25);
    return { valor: `${fila.valor.toLocaleString("es-ES", { maximumFractionDigits: 1 })} %`, puesto: fila.puesto, de: fila.de, base, tendencia };
  })();
  /*
  | Nuestro córner, en la misma unidad que el suyo (17/11/2026, ronda 19, jueces
  | de fútbol): «rematamos el 23,6 % · 13 de 55; objetivo, la mediana de la liga,
  | 30,7 %», la misma cuenta que ABP del rival (Wyscout, abpRival del Castilla).
  */
  const [nuestroCorner, setNuestroCorner] = useState<{ valor: number; mediana: number; base?: { arriba: number; abajo: number } } | null>(null);
  useEffect(() => {
    let vivo = true;
    traeJson<{ ok?: boolean; aspectos?: { clave: string; filas: { nombre: string; valor: number; mediana: number; base?: { arriba: number; abajo: number } }[] }[] }>(
      `/api/data-analisis?abpRival=${encodeURIComponent("Real Madrid Castilla")}&v=7`,
    )
      .then((r) => {
        const fila = r?.aspectos?.find((a) => a.clave === "abpOf")?.filas.find((f) => f.nombre === "Córners con remate %");
        if (vivo && fila && Number.isFinite(fila.valor)) setNuestroCorner({ valor: fila.valor, mediana: fila.mediana, base: fila.base });
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, []);
  /* Lo suyo que hay que parar: el mismo bloque «Cómo nos hacen daño» del Scout colectivo. */
  /* 14/12/2026 (2.ª vuelta, fútbol): sólo nombra a titulares de su once probable (el mismo de Duelos). */
  const titularesSuyos = useMemo(() => (duelosClave?.titularesSuyos ?? []).flatMap((j) => [j.nombre, j.wyscout ?? ""]).filter(Boolean), [duelosClave]);
  const amenaza = useAmenazaDelRival(rivalActivo?.EQUIPO ?? "", [], titularesSuyos);
  /* Su balón parado como amenaza, la misma regla que «Cómo nos hacen daño» del Scout colectivo (10/12/2026). */
  const amenazaAbp = useAmenazaAbp(String(rivalActivo?.EQUIPO ?? ""));
  /* El duelo que decide va en «Cómo le ganamos»; abajo no se repite (16/11/2026, ronda 17). */
  /* La regla es la de lib/duelos.ts (20/11/2026, ronda 5): la misma en Plantillas rivales y en Duelos. */
  const claveDelQueDecide = dueloQueDecide(duelosClave?.grupos)?.clave;
  const tresIdeas = (() => {
    /* Cada idea, con el enlace al dato que la sostiene y el rival puesto (16/11/2026, ronda 18). */
    /* `unidad` (17/12/2026, 2.ª vuelta, los tres jueces): qué es la cifra y su base, en una línea bajo ella. */
    const ideas: { titulo: string; texto: string; base: string; cifra?: string; unidad?: string; enlaces?: { href: string; texto: string }[] }[] = [];
    const equipoQ = rivalActivo?.EQUIPO ? `?equipo=${encodeURIComponent(String(rivalActivo.EQUIPO))}` : "";
    const salida = proyeccionJuego?.fases.find((f) => f.titulo === "Su salida ante nuestra presión" && f.consigna);
    if (salida)
      ideas.push({
        titulo: "Sin balón · su salida",
        texto: salida.consigna,
        base: salida.frase,
        enlaces: rivalActivo ? [{ href: enlaceAnalisisRival(rivalActivo), texto: "Su salida, en Cómo juega →" }] : undefined,
      });
    const nuestro = proyeccionJuego?.nuestroFuerte;
    const VERBO: Record<string, string> = {
      TouchOpBox: "Entrar al área con tres o cuatro y llegada de segunda línea",
      ShtIncBl: "Terminar las jugadas",
      ExpG: "Rematar desde dentro del área",
      PosWonA3rd: "Presionar arriba tras pérdida",
      wContra: "Correr al robo",
    };
    /* 14/12/2026 (2.ª vuelta, análisis): también con su enlace y el rival elegido, como las otras. */
    /* 27/12/2026 (los tres jueces): «26,5 · por partido» no decía de qué. La unidad, la media del grupo y lo que concede el rival. */
    const UNIDAD_NUESTRA: Record<string, string> = {
      TouchOpBox: "toques en el área rival por partido",
      ShtIncBl: "remates por partido",
      ExpG: "goles esperados (xG) por partido",
      PosWonA3rd: "balones recuperados en su último tercio por partido",
      wContra: "contraataques por partido",
    };
    if (nuestro)
      ideas.push({
        titulo: "Con balón · lo nuestro",
        texto: VERBO[nuestro.clave] ?? "Explotar lo nuestro",
        ...(nuestro.cifra && UNIDAD_NUESTRA[nuestro.clave]
          ? {
              cifra: nuestro.cifra,
              unidad: `${UNIDAD_NUESTRA[nuestro.clave]} · media ${nuestro.media}${nuestro.delRival && rivalActivo?.EQUIPO ? `; el ${rivalActivo.EQUIPO} concede ${nuestro.delRival}` : ""}`,
            }
          : {}),
        base: nuestro.frase,
        enlaces: rivalActivo?.EQUIPO
          ? [
              { href: `/scout-rival-area?${new URLSearchParams({ equipo: String(rivalActivo.EQUIPO), ...(rivalActivo.ID ? { rival: String(rivalActivo.ID) } : {}) }).toString()}`, texto: "Cómo defiende su área →" },
              { href: `/duelos${equipoQ}`, texto: "Quién nos abre el área, en Duelos →" },
            ]
          : undefined,
      });
    const partidosW = perfilesRival?.partidos ? `Wyscout, ${perfilesRival.partidos} partidos` : "Wyscout";
    if (cornerEnContra) {
      ideas.push({
        titulo: "Su punto débil",
        texto: "El córner a favor: atacar el primer palo con bloqueo",
        cifra: String(cornerEnContra.valor),
        unidad: `de los córners que le sacan acaba en remate · ${cornerEnContra.puesto}.º de ${cornerEnContra.de}`,
        base: `De los córners que le sacan, el ${cornerEnContra.valor} acaba en remate${cornerEnContra.base ? ` · ${cornerEnContra.base}` : ""} (${cornerEnContra.puesto}.º de ${cornerEnContra.de}${cornerEnContra.puesto === cornerEnContra.de ? ", el que más remates concede" : ""}; ${partidosW})${cornerEnContra.tendencia ? ", tendencia" : ""}.${
          nuestroCorner
            ? ` Nosotros rematamos el ${nuestroCorner.valor.toLocaleString("es-ES", { maximumFractionDigits: 1 })} %${nuestroCorner.base ? ` (${Math.round(nuestroCorner.base.arriba)} de ${Math.round(nuestroCorner.base.abajo)})` : ""}; objetivo, ${
                nuestroCorner.valor < nuestroCorner.mediana ? "subir a" : "sostenerlo por encima de"
              } la mediana de la liga, ${nuestroCorner.mediana.toLocaleString("es-ES", { maximumFractionDigits: 1 })} %.`
            : ""
        }`,
        enlaces: [
          { href: `/scout-rival-abp${equipoQ}`, texto: "Su balón parado →" },
          ...(rivalActivo ? [{ href: enlacePizarraAbp(rivalActivo), texto: "La rutina en la Pizarra ABP →" }] : []),
        ],
      });
    } else if (extremosRival?.flojo && /presi[óo]n|ppda/i.test(extremosRival.flojo) && proyeccionJuego?.presion) {
      /*
      | UNA FUENTE PARA LA PRESIÓN (05/12/2026, jueces de análisis y fútbol): aquí
      | salía el PPDA de Wyscout (14,3) y en «Tipo de partido» el de Opta (12,8).
      | Ahora es el de Opta, el mismo de abajo, y la orden se puede entrenar.
      */
      const p = proyeccionJuego.presion;
      const ppda = p.valor.toLocaleString("es-ES", { maximumFractionDigits: 1 });
      ideas.push({
        titulo: "Su punto débil",
        texto: `Salir jugando desde atrás con calma: nos deja dar ${ppda} pases antes de presionar`,
        cifra: ppda,
        unidad: `PPDA: pases que deja dar antes de presionar · ${p.puesto}.º de ${p.de}`,
        base: `PPDA ${ppda} (pases que deja dar por cada acción defensiva; menos es más presión), ${p.puesto}.º de ${p.de} que más aprieta (${p.proveedor}, temporada); la misma cifra que «Tipo de partido».`,
        enlaces: [{ href: `/rivals${equipoQ}`, texto: "Cómo llega, en Plantillas →" }],
      });
    } else if (extremosRival?.flojo)
      ideas.push({
        titulo: "Su punto débil",
        texto: `Atacar su ${extremosRival.flojo.split(" (")[0]}`,
        base: `${enClaro(extremosRival.flojo.charAt(0).toUpperCase() + extremosRival.flojo.slice(1))} (${partidosW}).`,
        enlaces: [{ href: `/rivals${equipoQ}`, texto: "Cómo llega, en Plantillas →" }],
      });
    const duelo = dueloQueDecide(duelosClave?.grupos);
    if (duelo) {
      /*
      | UNA CIFRA (05/12/2026, jueces de análisis y fútbol): aquí salía la más
      | despegada (−33, con nuestro balón) y en la sección Duelos, en /duelos y en
      | la Pizarra la del momento de la consigna (−21, con su balón). Ahora es la
      | misma en las cuatro: la del momento de la consigna (`sentidoDeLaConsigna`).
      */
      const sentido = sentidoDeLaConsigna(duelo);
      const v = sentido === "sin" ? duelo.sinBalon : duelo.conBalon;
      const firma = v == null ? "" : ` (${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v)}: diferencia de percentil; ${v < 0 ? "negativo, ventaja suya" : "positivo, ventaja nuestra"})`;
      const momento = sentido === "sin" ? "con su balón" : "con nuestro balón";
      ideas.push({
        titulo: "El duelo que decide",
        /* 17/12/2026 (2.ª vuelta, fútbol): la orden con todos los nuestros del duelo, la misma función que Duelos. */
        texto: ordenDelDuelo(duelo.nuestros, duelo.consigna),
        cifra: v == null ? undefined : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v)}`,
        /* 27/12/2026 (análisis): «−23 diferencia de percentil» en palabras: quién supera a quién, en qué momento y con qué minutos. */
        unidad: (() => {
          if (v == null) return undefined;
          const nuestros = duelo.quienes || duelo.nuestros.join(" y ");
          const suyos = duelo.suyos.map((n) => n.replace(/\s*\(.*\)\s*$/, "")).join(" y ");
          const quien = v < 0 ? `${suyos} supera a ${nuestros}` : `${nuestros} supera a ${suyos}`;
          return `${quien} ${momento}${duelo.minutaje ? ` · ${duelo.minutaje}` : ""}`;
        })(),
        base: `${duelo.titulo}, ${momento}: ${duelo.nuestros.join(" y ")} contra ${duelo.suyos.join(" y ")}${firma}.${duelo.base ? ` ${duelo.base.replace(/^Base, /, "").replace(/^m/, "M")}.` : ""}`,
        /* 20/11/2026 (jueces de fútbol): también la ficha de nuestro jugador y la del suyo (con sus cortes), no sólo el duelo. */
        enlaces: [
          { href: enlaceDuelos, texto: "Ver el duelo →" },
          ...duelo.nuestros.slice(0, 1).map((n) => ({ href: `/individual?nombre=${encodeURIComponent(n)}`, texto: `${n}, su ficha →` })),
          ...(rivalActivo?.EQUIPO
            ? duelo.suyos.slice(0, 1).map((n) => ({
                href: `/scout-rival-individual?${new URLSearchParams({ equipo: String(rivalActivo.EQUIPO), jugador: n }).toString()}`,
                texto: `${n}, su ficha y vídeo →`,
              }))
            : []),
        ],
      });
    }
    /* 4 · Lo suyo que hay que parar (17/11/2026, ronda 19, jueces de fútbol): ninguno de los tres frenaba su amenaza principal. */
    if (amenaza.length > 0 && rivalActivo?.EQUIPO) {
      const [primero, segundo] = amenaza;
      /* 27/12/2026 (marketing): una frase a la vista («Marcar a Noureddine: 21 % de los goles esperados de su equipo»); la otra orden, al ⓘ. */
      const pctXg = primero.clave === "xg" ? /hace el (\d+) %/.exec(primero.dato)?.[1] : undefined;
      ideas.push({
        titulo: "Lo suyo que hay que parar",
        texto: pctXg && primero.jugador ? `Marcar a ${primero.jugador} en el área: ${pctXg} % de los goles esperados de su equipo` : primero.orden.replace(/^./, (c) => c.toUpperCase()),
        base: `${amenaza.map((p) => `${p.dato}.`).join(" ")} Qué hacemos: ${[primero, segundo].filter(Boolean).map((p) => p!.orden).join("; ")}.`,
        ...(primero.barras?.[0]
          ? {
              cifra: primero.barras[0].valor.toLocaleString("es-ES", { maximumFractionDigits: 1 }),
              unidad: `${primero.barras[0].nombre.toLowerCase()} · mediana ${primero.barras[0].mediana.toLocaleString("es-ES", { maximumFractionDigits: 1 })}`,
            }
          : {}),
        enlaces: [
          ...(primero.jugador
            ? [{ href: `/scout-rival-individual?${new URLSearchParams({ equipo: String(rivalActivo.EQUIPO), jugador: primero.jugador }).toString()}`, texto: `${primero.jugador}, su ficha →` }]
            : []),
          /* 14/12/2026 (2.ª vuelta, marketing): Área del rival siempre, con el rival elegido. */
          {
            href: `/scout-rival-area?${new URLSearchParams({ equipo: String(rivalActivo.EQUIPO), ...(rivalActivo.ID ? { rival: String(rivalActivo.ID) } : {}) }).toString()}`,
            texto: amenaza.some((p) => p.clave === "centros") ? "Sus centros, en Área del rival →" : "Área del rival →",
          },
        ],
      });
    }
    /*
    | SU BALÓN PARADO (10/12/2026, jueces de fútbol): «Cómo le ganamos» no
    | hablaba del balón parado con un rival que es el mejor de su grupo en
    | córners con remate. Si su ABP es una de sus vías (la regla de
    | components/rivals/AmenazaAbp.tsx), va como punto propio con su dato y los
    | enlaces a su ABP y a la pizarra de balón parado con el rival ya elegido.
    */
    if (amenazaAbp && rivalActivo?.EQUIPO) {
      ideas.push({
        titulo: "A balón parado",
        texto: amenazaAbp.orden.replace(/^./, (c) => c.toUpperCase()),
        base: `${amenazaAbp.dato}. Fuente: ${amenazaAbp.base}.`,
        enlaces: [
          { href: `/scout-rival-abp${equipoQ}`, texto: "Su balón parado →" },
          { href: enlacePizarraAbp(rivalActivo), texto: "La pizarra de ABP →" },
        ],
      });
    }
    return ideas;
  })();

  /* «Contraste con Scout Colectivo» por la posesión: quitado (11/11/2026, fútbol). La posesión es nuestro plan y el juego directo el suyo; no se contradicen. */

  /*
  | Las estructuras, el plan frente a Scout Colectivo (10/11/2026, jueces): el
  | plan decía 1-5-4-1 y 1-3-5-2, el colectivo 1-5-3-2 y BeSoccer 4-4-2, y sólo
  | se avisaba de la posesión. Si los dibujos escritos aquí no son los del
  | colectivo, se ponen juntos en una línea; BeSoccer va en la de los datos.
  */
  const contrasteEstructuras = useMemo(() => {
    if (!rivalActivo) return null;
    const dibujos = (texto: unknown) => [...new Set(String(texto ?? "").match(/\b1\s*-\s*\d(?:\s*-\s*\d){2,3}\b/g) ?? [])].map((d) => d.replace(/\s+/g, ""));
    const delPlan = [...new Set([...dibujos(rivalActivo.ESTRUCTURA_OF), ...dibujos(rivalActivo.ESTRUCTURA_DEF)])];
    const delColectivo = [
      { campo: "OF_INICIO_ESTRUCTURA", fase: "en la salida" },
      { campo: "OF_CAMPO_ESTRUCTURA", fase: "en campo contrario" },
      { campo: "DEF_BLOQUE_MEDIO_ESTRUCTURA", fase: "defendiendo en bloque medio" },
    ]
      .map((c) => ({ ...c, dibujo: dibujos(rivalActivo[c.campo])[0] ?? "" }))
      .filter((c) => c.dibujo);

    if (!delColectivo.length) return null;
    /* 11/11/2026: lo del colectivo sale siempre en el «Dibujo de referencia»; el cotejo, sólo si no casan. */
    const enAmbos = delColectivo.every((c) => delPlan.includes(c.dibujo)) && delPlan.every((d) => delColectivo.some((c) => c.dibujo === d));

    return { delPlan, delColectivo, chocan: delPlan.length > 0 && !enAmbos };
  }, [rivalActivo]);

  /*
  | Nombres de jugadores de OTRO rival en el plan (07/11/2026): se buscan los
  | nombres deportivos de las demás plantillas (varias palabras, o una de seis
  | letras o más) que no son de la plantilla de este rival.
  */
  const { squads } = useRivalSquads();
  /* Los avisos de cotejo (nombres de otro rival, dibujos que no casan) son del analista: sólo con sesión (11/11/2026, jueces). */
  const { admin } = useAdmin();
  const nombresDeOtroRival = useMemo(() => {
    const equipo = String(rivalActivo?.EQUIPO ?? "");

    if (!rivalActivo || !equipo || squads.length === 0) return [];

    const suya = squads.find((s) => mismoClub(s.equipo, equipo));

    if (!suya) return [];

    /*
    | Con y sin la inicial (10/11/2026, jueces): la hoja escribe «P. DE BLASIS»
    | y el plan «De Blasis»; con la «p» suelta el nombre se descartaba entero.
    */
    const variantes = (nombre: string) => {
      const limpio = desnuda(nombre);
      const sinInicial = limpio.split(" ").filter((w) => w.length >= 2).join(" ");

      return [...new Set([limpio, sinInicial])].filter(Boolean);
    };
    const propios = new Set(suya.players.flatMap((p) => variantes(p.nombre)));
    const texto = ` ${desnuda(Object.values(rivalActivo).filter((v): v is string => typeof v === "string").join(" \n "))} `;
    const vistos = new Map<string, { nombre: string; equipo: string }>();

    for (const otra of squads) {
      if (mismoClub(otra.equipo, equipo)) continue;

      for (const p of otra.players) {
        for (const limpio of variantes(p.nombre)) {
          const palabras = limpio.split(" ").filter(Boolean);

          if (!limpio || propios.has(limpio) || (palabras.length < 2 && limpio.length < 6) || palabras.some((w) => w.length < 2)) continue;
          if (!texto.includes(` ${limpio} `) || vistos.has(limpio)) continue;

          vistos.set(limpio, { nombre: conTildes(comoNombre(p.nombre)), equipo: otra.equipo });
          break;
        }
      }
    }

    return [...vistos.values()].slice(0, 4);
  }, [rivalActivo, squads]);

  const recursosDisponibles = [
    rivalActivo?.HUDL_PLAYLIST,
    rivalActivo?.HUDL_PARTIDO,
    rivalActivo?.HUDL_ANALISIS,
    rivalActivo?.DOC,
  ].filter(relleno).length;

  /* ------------------------------------------------------------- ACCIONES */

  /* Puente hacia el `flush` del autoguardado, que se declara más abajo. Dice
     si lo pendiente ha llegado a la hoja. */
  const flushPendiente = useRef<() => Promise<boolean>>(async () => true);

  /* Hay un archivo subiéndose a los recursos de este rival (ver `RecursosRival`). */
  const subiendoRecursos = useRef(false);

  const seleccionarRival = useCallback((rival: Rival) => {
    /*
    | A media subida no se cambia (07/10/2026): el archivo llegaría al bucket
    | pero no a la lista del rival, que se desmonta con el cambio.
    */
    if (subiendoRecursos.current) {
      toast.warning("Espera a que termine la subida", {
        description:
          "Se está subiendo un archivo a los recursos de este rival. En cuanto acabe, puedes cambiar.",
      });

      return;
    }

    /* Con el retardo del autoguardado a medias, cambiar de partido se llevaría
       por delante lo último escrito: primero se consolida. */
    void flushPendiente.current().then((guardado) => {
      /*
      | Y si no ha llegado a la hoja, no se cambia (07/10/2026), igual que en
      | el informe de scouting. Cambiar era darlo por perdido: el autoguardado
      | toma el partido nuevo como base y lo que fallaba del anterior ya no lo
      | reintentaba nadie.
      */
      if (!guardado) {
        toast.error("No se ha podido guardar el plan de este partido", {
          description:
            "No se cambia de partido hasta que llegue a la hoja: se sigue reintentando solo. Si no hay conexión, espera a que vuelva.",
        });

        return;
      }

      setRivalActivo(rival);
    });
  }, []);

  const navegar = useCallback(
    (paso: number) => {
      if (indiceActual < 0) return;

      const destino = rivales[indiceActual + paso];

      if (destino) seleccionarRival(destino);
    },
    [indiceActual, rivales, seleccionarRival]
  );

  /*
  | Foto del plan al entrar en edición.
  |
  | No vale comparar con la última versión guardada: el autoguardado la va
  | adelantando a cada escritura, así que al pulsar «Deshacer» ya sería
  | idéntica a lo que hay en pantalla y el botón no haría nada. Ésta se queda
  | quieta desde que se abre la edición.
  */
  const [alEntrar, setAlEntrar] = useState<Rival | null>(null);

  const entrarEnEdicion = useCallback(() => {
    setAlEntrar(rivalActivo);
    setModoEdicion(true);
  }, [rivalActivo]);

  const hayCambiosDeSesion =
    modoEdicion && JSON.stringify(rivalActivo) !== JSON.stringify(alEntrar);

  /*
  | Deshacer con autoguardado no es «no guardar»: lo escrito ya está en la
  | hoja. Lo que se hace es devolver la fila a como estaba al entrar en
  | edición y dejar que el autoguardado escriba de vuelta esa versión.
  */
  const deshacerCambios = useCallback(async () => {
    if (!hayCambiosDeSesion) {
      setModoEdicion(false);
      return;
    }

    if (
      !(await confirmar(
        "¿Devolver el plan a como estaba al entrar en edición? Lo escrito desde entonces ya se ha guardado, así que esto lo revierte también en la hoja."
      ))
    ) {
      return;
    }

    setRivalActivo(alEntrar);

    toast.info("Cambios deshechos");
  }, [alEntrar, hayCambiosDeSesion]);

  /*
  | REPLICAR EL PLAN DE OTRA JORNADA
  |
  | Se parte de un plan ya hecho y se retoca. Copia los textos encima de este
  | partido, abre la edición y deja que el autoguardado lo escriba en la hoja
  | como cualquier otro cambio. «Deshacer» vuelve a como estaba antes de
  | copiar, porque la foto de entrada se toma justo antes.
  */
  const replicarDe = useCallback(
    async (origen: Rival) => {
      if (!rivalActivo) return;

      const conTexto = CAMPOS_REPLICABLES.filter((c) => relleno(rivalActivo[c]));

      if (
        conTexto.length > 0 &&
        !(await confirmar(
          `Este plan ya tiene ${conTexto.length} ${conTexto.length === 1 ? "apartado escrito" : "apartados escritos"}. ¿Sustituirlos por los de la jornada ${origen.JORNADA ?? "-"} (${origen.EQUIPO ?? ""})? Podrás deshacerlo.`
        ))
      ) {
        return;
      }

      const copiado: Rival = { ...rivalActivo };

      for (const campo of CAMPOS_REPLICABLES) copiado[campo] = String(origen[campo] ?? "");

      if (!modoEdicion) setAlEntrar(rivalActivo);

      setRivalActivo(copiado);
      setModoEdicion(true);

      toast.success(
        `Plan de la jornada ${origen.JORNADA ?? "-"} copiado. Edítalo: se guarda solo.`
      );
    },
    [modoEdicion, rivalActivo]
  );

  /*
  |--------------------------------------------------------------------------
  | PROPONER BOCETO (11/10/2026)
  |
  | Como replicar, pero con criterio: el plan de la jornada anterior entra
  | línea a línea con «?» donde los datos del rival que viene (y los nuestros)
  | dicen que puede cambiar, y «*» en lo que proponen incorporar. El motor es
  | `lib/plan-partido/boceto.ts`; aquí sólo se abre el diálogo y se aplica lo
  | que vuelve, igual que una réplica: edición abierta, autoguardado y
  | «Deshacer» a la foto de antes.
  */
  const [bocetoAbierto, setBocetoAbierto] = useState(false);

  /* Sube cada vez que se guardan unos porqués nuevos: es la `key` de su sección. */
  const [versionMotivos, setVersionMotivos] = useState(0);

  const aplicaBoceto = useCallback(
    (campos: Record<string, string>, boceto: BocetoPlan) => {
      if (!rivalActivo) return;

      if (!modoEdicion) setAlEntrar(rivalActivo);

      setRivalActivo({ ...rivalActivo, ...campos });
      setModoEdicion(true);
      setBocetoAbierto(false);

      /* Los porqués, aparte del plan: los lee la sección plegada del pie
         (`PorQueDelBoceto`), sólo con sesión de administrador. */
      void fetch("/api/docs", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          key: claveMotivosPlan(String(rivalActivo.ID ?? "")),
          kind: KIND_MOTIVOS_PLAN,
          data: {
            generadoEn: new Date().toISOString(),
            origen: boceto.anterior,
            rival: boceto.rival,
            fuentes: boceto.fuentes,
            campos: boceto.campos,
          },
        }),
      })
        /* Al llegar, se vuelve a montar la sección del pie para que los lea:
           `useRemoteDoc` no relee solo y se quedaban los del boceto anterior
           (o ninguno) hasta recargar la página (19/10/2026). */
        .then(() => setVersionMotivos((n) => n + 1))
        .catch(() => {});

      toast.success("Boceto aplicado: «?» a valorar cambiar, «*» a valorar incorporar. Los porqués, abajo del todo. Edítalo: se guarda solo.");
    },
    [modoEdicion, rivalActivo]
  );

  /* Las otras jornadas que tienen algo que copiar, la más reciente primero. */
  const jornadasReplicables = useMemo(
    () =>
      rivales
        .filter((r) => String(r.ID) !== String(rivalActivo?.ID))
        .map((r) => ({
          rival: r,
          apartados: CAMPOS_REPLICABLES.filter((c) => relleno(r[c])).length,
        }))
        .filter((r) => r.apartados > 0)
        .reverse(),
    [rivales, rivalActivo?.ID]
  );

  /*
  |--------------------------------------------------------------------------
  | AUTOGUARDADO
  |--------------------------------------------------------------------------
  |
  | El plan se escribe la noche antes del partido y en varias sentadas. Ya no
  | depende de que alguien se acuerde de pulsar «Guardar»: en cuanto se deja
  | de escribir, sale hacia la hoja.
  |
  | Lo que no cambia es la desconfianza: la hoja escribe por nombre de columna
  | y descarta en silencio lo que no tiene cabecera, así que cada envío se
  | verifica releyendo la fila. Con `modoAuto`, el aviso a pantalla completa
  | sale una vez por columna nueva y después vive en la banda roja de arriba.
  */

  /*
  | La base contra la que se mira qué campos ha tocado el usuario (07/10/2026):
  | la fila tal y como se cargó —o como se ve fuera de edición— y, después,
  | lo último que llegó a la hoja. En edición sólo la mueve un guardado bueno
  | o el cambio de partido (ver el efecto tras `useAutoSave`).
  */
  const baseGuardado = useRef<Rival | null>(rivalActivo);

  const guardarEnLaHoja = useCallback(
    async (rival: Rival | null) => {
      if (!rival) return true;

      /* Una escritura que empieza también invalida la relectura en vuelo:
         puede volver antes de que ésta termine, con la fila de antes. */
      ultimoGuardadoVerificado.current = Date.now();

      /*
      | SÓLO LO QUE SE EDITA AQUÍ. La fila la comparte el informe de scouting
      | colectivo, que escribe con la misma acción: mandar la fila tal y como
      | se leyó al abrir devolvía a la hoja el informe de ESE momento y borraba
      | lo escrito allí desde entonces. Se relee la fila justo antes y encima
      | van sólo los campos del plan. Sin relectura no se escribe: el
      | autoguardado reintenta.
      */
      const filas = await leeRivales();

      const fresca = filas.find((r) => String(r.ID) === String(rival.ID));

      /*
      | Y de esos, sólo los que han cambiado respecto a la base (07/10/2026):
      | lo cargado o lo último que llegó a la hoja. Mandar los quince campos
      | del plan devolvía a la hoja los que no se habían tocado tal y como se
      | leyeron al abrir, encima de lo que otro hubiera escrito en ellos.
      */
      const base = baseGuardado.current;
      const mismaBase = String(base?.ID ?? "") === String(rival.ID ?? "");

      const editados: Rival = { ID: String(rival.ID ?? "") };

      for (const campo of CAMPOS_DE_ESTA_PANTALLA) {
        if (!(campo in rival)) continue;

        const valor = String(rival[campo] ?? "");

        if (mismaBase && fresca && valor === String(base?.[campo] ?? "")) continue;

        editados[campo] = valor;
      }

      const aMandar: Rival = fresca
        ? { ...fresca, ...editados, ID: String(rival.ID ?? "") }
        : rival;

      /* En JSON, no como formulario: el `doPost` de la hoja pasa el cuerpo por
         `JSON.parse` y un formulario se estrella antes de guardar nada
         (`lib/hojaRivales.ts`). */
      await guardaEnLaHoja("guardarRival", aMandar);

      const verificacion = await verificarGuardado({
        titulo: `Plan de partido · ${rival.EQUIPO ?? ""} · Jornada ${
          rival.JORNADA ?? "-"
        }`,
        /* Se comprueba lo que es de esta pantalla: el resto es de la hoja. */
        enviado: editados,
        registro: rival,
        ignorar: ["FECHA"],
        modoAuto: true,
        releer: async () => {
          try {
            const filas = await leeRivales();

            return filas.find((r) => String(r.ID) === String(rival.ID)) ?? null;
          } catch {
            /* Con autoguardado una relectura fallida no avisa: pasa en
               cualquier corte de red y el siguiente intento lo resuelve. */
            return null;
          }
        },
      });

      /*
      | Una columna que la hoja no tiene no va a aparecer en el intento
      | siguiente (07/10/2026): devolver `false` hacía que el autoguardado
      | reescribiera la fila sin fin. Si el envío llegó y sólo faltan columnas,
      | está guardado todo lo que se puede guardar; la pérdida se sigue
      | enseñando en la banda roja de la cabecera (`columnasPerdidas`). Igual
      | que en el informe de scouting.
      */
      const soloColumnas =
        !verificacion.ok &&
        verificacion.perdidos.every((p) => p.motivo === "columna-inexistente");

      const bueno = verificacion.ok || soloColumnas;

      if (bueno) {
        ultimoGuardadoVerificado.current = Date.now();

        /* Lo enviado pasa a ser la base, salvo que mientras volaba se haya
           cambiado de partido. */
        if (String(baseGuardado.current?.ID ?? "") === String(rival.ID ?? "")) {
          baseGuardado.current = rival;
        }

        setRivales((previo) =>
          previo.map((r) => (String(r.ID) === String(rival.ID) ? aMandar : r))
        );
      }

      return bueno;
    },
    [verificarGuardado]
  );

  /* Si el último guardado llegó a la hoja. Lo lee `seleccionarRival` tras el
     `flush`: el estado del hook todavía no se ha repintado en ese momento. */
  const ultimoGuardadoOk = useRef(true);

  const guardarYAnotar = useCallback(
    async (rival: Rival | null) => {
      try {
        const bueno = await guardarEnLaHoja(rival);

        ultimoGuardadoOk.current = bueno;

        return bueno;
      } catch (error) {
        ultimoGuardadoOk.current = false;

        throw error;
      }
    },
    [guardarEnLaHoja]
  );

  const auto = useAutoSave<Rival | null>({
    value: rivalActivo,
    enabled: modoEdicion,
    debounce: 1800,
    save: guardarYAnotar,
    /* Una copia por partido: lo pendiente del Águilas no puede salir al abrir
       el Teruel. Sin `ID` no hay respaldo, que es lo correcto: no se sabría a
       qué fila devolverlo. */
    respaldo: rivalActivo?.ID ? `match-prep:${rivalActivo.ID}` : undefined,
  });

  const { flush: flushAuto, pending: hayPendiente } = auto;

  /* Fuera de edición lo que se ve es la base, salvo que quede algo sin llegar
     a la hoja: entonces la base sigue siendo la de antes y el reintento manda
     lo que falta. */
  useEffect(() => {
    const otroPartido =
      String(baseGuardado.current?.ID ?? "") !== String(rivalActivo?.ID ?? "");

    if (otroPartido || (!modoEdicion && !hayPendiente)) {
      baseGuardado.current = rivalActivo;
    }
  }, [modoEdicion, rivalActivo, hayPendiente]);

  useEffect(() => {
    flushPendiente.current = async () => {
      /* Si no hay nada pendiente, `flush` no llega a guardar y esto se queda
         en `true`, que es lo que es. */
      ultimoGuardadoOk.current = true;

      await flushAuto();

      return ultimoGuardadoOk.current;
    };
  }, [flushAuto]);

  /*
  |--------------------------------------------------------------------------
  | RECUPERAR LO QUE NO LLEGÓ A LA HOJA
  |--------------------------------------------------------------------------
  |
  | El respaldo de `useAutoSave` se compara con la fila que sirve la hoja: sólo
  | se ofrece si de verdad dice algo distinto. Un respaldo que ya se guardó
  | —se cerró la pestaña justo después de que el servidor contestara— no tiene
  | por qué molestar a nadie.
  */
  const camposRecuperados = useMemo(() => {
    const copia = auto.recuperado?.valor;

    if (!copia || !rivalActivo) return 0;

    if (String(copia.ID ?? "") !== String(rivalActivo.ID ?? "")) return 0;

    return Object.keys({ ...rivalActivo, ...copia }).filter(
      (campo) =>
        campo !== "FECHA" &&
        String(copia[campo] ?? "") !== String(rivalActivo[campo] ?? ""),
    ).length;
  }, [auto.recuperado, rivalActivo]);

  const hayQueRecuperar = camposRecuperados > 0 && !modoEdicion;

  const fechaRecuperado = useMemo(() => {
    const cuando = auto.recuperado?.fecha;

    if (!cuando) return "en otro momento";

    const fecha = new Date(cuando);

    return Number.isNaN(fecha.getTime())
      ? "en otro momento"
      : `el ${fecha.toLocaleDateString("es-ES", {
          day: "numeric",
          month: "long",
        })} a las ${fecha.toLocaleTimeString("es-ES", {
          hour: "2-digit",
          minute: "2-digit",
        })}`;
  }, [auto.recuperado]);

  /*
  | Recuperar es poner el texto en pantalla y **abrir la edición**: así el
  | autoguardado lo manda a la hoja como cualquier otro cambio —con su
  | verificación releyendo— y de paso queda a la vista antes de escribirse. El
  | respaldo se tira ya: a partir de aquí el que manda es el autoguardado.
  */
  const recuperarPendiente = useCallback(() => {
    const copia = auto.recuperado?.valor;

    if (!copia) return;

    setRivalActivo(copia);
    setAlEntrar(rivalActivo);
    setModoEdicion(true);

    auto.descartaRecuperado();

    toast.success("Recuperado lo que no se había guardado. Revísalo: se está escribiendo en la hoja.");
  }, [auto, rivalActivo]);

  /* Cambiar de partido no es una edición del usuario: nueva base y a otra cosa. */
  const idRivalActivo = String(rivalActivo?.ID ?? "");
  const idAnterior = useRef(idRivalActivo);

  useEffect(() => {
    if (idAnterior.current === idRivalActivo) return;

    idAnterior.current = idRivalActivo;

    auto.sync();
  }, [idRivalActivo, auto]);

  const terminarEdicion = useCallback(async () => {
    setGuardando(true);

    try {
      await auto.flush();
    } finally {
      setGuardando(false);
    }

    setModoEdicion(false);
  }, [auto]);

  /* Columnas de la hoja que se pintan dentro de la lista de recursos. */
  const recursosFijos = useMemo<RecursoFijo[]>(
    () => [
      {
        campo: "HUDL_PLAYLIST",
        nombre: "HUDL · Playlist",
        tipo: "video",
        url: String(rivalActivo?.HUDL_PLAYLIST ?? ""),
      },
      {
        campo: "HUDL_PARTIDO",
        nombre: "HUDL · Partido completo",
        tipo: "video",
        url: String(rivalActivo?.HUDL_PARTIDO ?? ""),
      },
      {
        campo: "HUDL_ANALISIS",
        nombre: "HUDL · Análisis",
        tipo: "video",
        url: String(rivalActivo?.HUDL_ANALISIS ?? ""),
      },
      {
        campo: "DOC",
        nombre: "Informe del rival",
        tipo: "doc",
        url: String(rivalActivo?.DOC ?? ""),
      },
    ],
    [rivalActivo]
  );

  /* --------------------------------------------------------------- ATAJOS */

  useEffect(() => {
    const atajos = (evento: KeyboardEvent) => {
      const conModificador = evento.ctrlKey || evento.metaKey;

      if (!conModificador) return;

      const tecla = evento.key.toLowerCase();

      /* Ctrl+S ya no es «guarda esto»: el plan se guarda solo. Es «cierra la
         edición», que es lo que el dedo quiere decir al pulsarlo. */
      if (tecla === "s" && modoEdicion) {
        evento.preventDefault();

        void terminarEdicion();
      }

      if (tecla === "e" && !modoEdicion) {
        evento.preventDefault();

        entrarEnEdicion();
      }
    };

    window.addEventListener("keydown", atajos);

    return () => window.removeEventListener("keydown", atajos);
  }, [modoEdicion, terminarEdicion, entrarEnEdicion]);

  /* El aviso de «tienes cosas sin guardar» al cerrar la pestaña lo pone ya
     `useAutoSave`, que además intenta un último envío. */

  /* Sección visible para resaltar el índice de navegación. */
  useEffect(() => {
    if (cargando || !rivalActivo) return;

    const observador = new IntersectionObserver(
      (entradas) => {
        const visible = entradas
          .filter((e) => e.isIntersecting)
          .sort(
            (a, b) => a.boundingClientRect.top - b.boundingClientRect.top
          )[0];

        if (visible) setSeccionActiva(visible.target.id);
      },
      { rootMargin: "-25% 0px -65% 0px" }
    );

    SECCIONES.forEach(({ id }) => {
      const el = document.getElementById(id);

      if (el) observador.observe(el);
    });

    return () => observador.disconnect();
  }, [cargando, rivalActivo]);

  /* La pestaña activa se centra en la tira (29/10/2026): en el móvil la tira se corta y la activa quedaba fuera. */
  /*
  | Sólo se mueve la tira (16/11/2026): `scrollIntoView` también desplaza el
  | `body` en horizontal aunque lleve `overflow-x-hidden`, y la página salía
  | corrida 70 px a la izquierda con el menú lateral tapado.
  */
  useEffect(() => {
    const activa = document.querySelector<HTMLElement>('nav[aria-label="Secciones del plan"] [data-activa="true"]');

    let tira = activa?.parentElement ?? null;

    while (tira && tira.scrollWidth <= tira.clientWidth) tira = tira.parentElement;

    if (!activa || !tira || tira === document.body || tira === document.documentElement) return;

    const caja = tira.getBoundingClientRect();
    const pestaña = activa.getBoundingClientRect();

    tira.scrollBy({ left: pestaña.left + pestaña.width / 2 - (caja.left + caja.width / 2) });
  }, [seccionActiva]);

  const irASeccion = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ block: "start" });
  };

  const editando = modoEdicion;

  /* En lectura, una sección sin nada escrito no sale (ni su título). */
  const hayEnLectura = (...campos: string[]) =>
    editando || campos.some((campo) => relleno(rivalActivo?.[campo]));

  const seccionVisible = (id: string) =>
    id === "plan"
      ? hayEnLectura("ATAQUE", "DEFENSA", "ABP_OF", "ABP_DEF")
      : id === "duelos"
        ? hayEnLectura("DUELOS_CB_FAVOR", "DUELOS_CB_CONTRA", "DUELOS_SB_FAVOR", "DUELOS_SB_CONTRA") || duelosClave !== null || duelosEnCamino
        : id === "rival"
          ? hayEnLectura("FORTALEZAS", "DEBILIDADES", "ESTRUCTURA_OF", "ESTRUCTURA_DEF")
          : true;

  /* ---------------------------------------------------------------- VISTA */

  return (
    <div className="flex min-h-screen bg-[#0B0F14] text-white">
      <Sidebar />

      <main className="min-w-0 flex-1">
        <Topbar />

        <div className="mp-print-area pb-28 px-4 pt-6 md:px-10 md:pb-16">
          {/* CABECERA */}
          <header className="mp-page-title mb-6">
            <p className="text-[11px] uppercase tracking-[0.3em] text-[#C8A96B] md:text-xs">
              <Antetitulo />
            </p>

            <h1 className="mt-2 text-3xl font-bold tracking-tight md:text-4xl">
              Plan de partido
            </h1>

            {/* 07/12/2026 (el analista): si Wyscout u Opta aún no tienen nuestro último partido, se dice.
                14/12/2026 (jueces de fútbol, análisis y marketing): sólo al analista; el cuerpo técnico no ve lo que falta. */}
            {/* 14/12/2026 (2.ª vuelta, los tres jueces): ni la franja ámbar ni «pendiente»; una línea gris de hasta dónde llega cada fuente. */}
            <PendienteFuente comoSello prefijo="Nuestros partidos: " className="mt-2 max-w-3xl" />

            {/* 17/12/2026 (estilo visual común, marketing): la hilera de accesos del rival, en «Ir a ▾» junto a la línea de qué es. */}
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
              <p className="text-sm text-white/55">Contexto, plan de juego, duelos y recursos de vídeo de la jornada.</p>
              {/* Todo el rival a un toque, con este partido ya puesto: sus goles en vídeo, su último partido, el ABP, Duelos… (16/11/2026, ronda 18). */}
              {rivalActivo && (
                <span className="mp-no-print">
                  <Desplegable boton={<>Ir a <ChevronDown size={13} aria-hidden /></>} etiqueta={`Ir a otra pantalla de ${String(rivalActivo.EQUIPO ?? "el rival")}`} ancho={360} lado="izquierda">
                    {() => (
                      <div className="p-1.5">
                        <AccesosDelRival equipo={String(rivalActivo.EQUIPO ?? "")} rivalId={String(rivalActivo.ID ?? "")} aqui="/match-preparation" />
                      </div>
                    )}
                  </Desplegable>
                </span>
              )}
            </div>
          </header>

          {/* «Los duelos, en una línea» se quitó (10/11/2026, jueces): repetía la sección «Duelos», que es la que queda, con su enlace al detalle. */}

          {/* BARRA DE CONTROL */}
          <div className="mp-no-print sticky top-[81px] z-20 -mx-4 mb-6 border-b border-white/10 bg-[#0B0F14]/90 px-4 py-3 backdrop-blur-xl md:top-[97px] md:-mx-10 md:px-10">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
              {/* Selector de partido */}
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <button
                  type="button"
                  onClick={() => navegar(-1)}
                  disabled={editando || indiceActual <= 0}
                  aria-label="Partido anterior"
                  title="Partido anterior"
                  className="
                    shrink-0 rounded-xl border border-white/10 bg-white/[0.03] p-2.5
                    text-white/70 transition hover:border-white/25 hover:text-white
                    disabled:cursor-not-allowed disabled:opacity-25
                  "
                >
                  <ChevronLeft size={16} />
                </button>

                <RivalPicker
                  rivales={rivales}
                  activo={rivalActivo}
                  onSelect={seleccionarRival}
                  bloqueado={editando}
                />

                <button
                  type="button"
                  onClick={() => navegar(1)}
                  disabled={
                    editando ||
                    indiceActual < 0 ||
                    indiceActual >= rivales.length - 1
                  }
                  aria-label="Partido siguiente"
                  title="Partido siguiente"
                  className="
                    shrink-0 rounded-xl border border-white/10 bg-white/[0.03] p-2.5
                    text-white/70 transition hover:border-white/25 hover:text-white
                    disabled:cursor-not-allowed disabled:opacity-25
                  "
                >
                  <ChevronRight size={16} />
                </button>
              </div>

              {/* Acciones: en el móvil, en UNA fila (29/10/2026): Informe, Más y Editar,
                  con rótulos cortos; antes bajaban en tres filas antes del contenido. */}
              <div className="flex flex-nowrap items-center gap-2 sm:flex-wrap">

                {/* El estado del autoguardado ya se pinta al lado de «Hecho»;
                    esta chapa sólo tiene sentido fuera de la edición, cuando
                    algo se ha quedado sin escribir en la hoja. */}
                {!editando && auto.pending && (
                  <span className="hidden items-center gap-1.5 rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-medium text-amber-300 sm:flex">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-400" />
                    Sin guardar
                  </span>
                )}

                {/* Los enlaces del plan y la impresión, juntos: ocho botones en fila no caben (23/10/2026). */}
                {rivalActivo && (
                  <details className="mp-no-print group relative">
                    <summary
                      className="
                        flex cursor-pointer list-none items-center gap-2 rounded-xl
                        bg-[#C8A96B] px-3.5 py-2.5 text-sm font-bold text-[#0B0F14]
                        transition hover:brightness-110
                        [&::-webkit-details-marker]:hidden
                      "
                      title="El botón principal del plan (16/11/2026): Cómo juega, Pizarra ABP e imprimir"
                    >
                      <Binoculars size={15} />

                      <span>Informe</span>

                      <ChevronDown size={13} className="transition group-open:rotate-180" />
                    </summary>

                    <div className="absolute left-0 top-full z-30 mt-2 w-60 space-y-1 rounded-xl sm:left-auto sm:right-0 border border-white/10 bg-[#0B0F14] p-1.5 shadow-xl">
                      <Link
                        href={enlaceAnalisisRival(rivalActivo)}
                        title="Abrir el informe completo del rival"
                        className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-white/75 transition hover:bg-white/[0.06] hover:text-white"
                      >
                        <Binoculars size={14} />
                        Cómo juega
                      </Link>

                      {/* 18/11/2026: sus goles en vídeo, en el pop-up de la portada (sin salir del plan); aparte, «Cómo son sus goles», en Análisis de goles. */}
                      {rivalActivo?.EQUIPO && (
                        <BotonGolesEnVideo
                          equipo={String(rivalActivo.EQUIPO)}
                          title={`Los goles de ${rivalActivo.EQUIPO} en vídeo, de seguido o uno a uno`}
                          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-white/75 transition hover:bg-white/[0.06] hover:text-white"
                        >
                          <PlayCircle size={14} />
                          Sus goles en vídeo
                        </BotonGolesEnVideo>
                      )}
                      {rivalActivo?.EQUIPO && (
                        <Link
                          href={urlGolesDelEquipo(String(rivalActivo.EQUIPO))}
                          title={`Todos los goles de ${rivalActivo.EQUIPO}, en el campo (Sus goles)`}
                          className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-white/60 transition hover:bg-white/[0.06] hover:text-white"
                        >
                          <Goal size={14} />
                          Sus goles ›
                        </Link>
                      )}

                      <Link
                        href={enlacePizarraAbp(rivalActivo)}
                        title="Abrir la pizarra de balón parado de este partido"
                        className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-white/75 transition hover:bg-white/[0.06] hover:text-white"
                      >
                        <Flame size={14} />
                        Pizarra ABP
                      </Link>

                      {!editando && (
                        <button
                          type="button"
                          onClick={() => window.print()}
                          title="Imprimir o exportar a PDF"
                          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-white/75 transition hover:bg-white/[0.06] hover:text-white"
                        >
                          <Printer size={14} />
                          Imprimir o PDF
                        </button>
                      )}
                    </div>
                  </details>
                )}

                {!cargando && rivalActivo && (
                  <>
                    {/* Un solo botón principal, «Informe» (10/11/2026, jueces): boceto, replicar y editar van en «Más» en todas las pantallas. */}
                    <details className="group relative">
                      <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded-xl border border-white/15 px-3.5 py-2.5 text-sm text-white/75 [&::-webkit-details-marker]:hidden">
                        Más
                        <ChevronDown size={13} className="transition group-open:rotate-180" />
                      </summary>

                      <div className="absolute right-0 top-full z-30 mt-2 flex w-56 flex-col gap-2 rounded-xl border border-white/10 bg-[#0B0F14] p-2 shadow-xl">
                        <button
                          type="button"
                          onClick={() => setBocetoAbierto(true)}
                          disabled={jornadasReplicables.length === 0}
                          className="flex items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-[#C8A96B] hover:bg-white/[0.06] disabled:opacity-40"
                        >
                          <Sparkles size={14} />
                          Proponer boceto
                        </button>

                        <ReplicarPlan jornadas={jornadasReplicables} onElegir={replicarDe} />

                        {!editando && (
                          <button
                            type="button"
                            onClick={entrarEnEdicion}
                            title="Editar informe (Ctrl+E)"
                            className="flex items-center gap-2 rounded-lg px-3 py-2 text-left text-sm text-white/80 hover:bg-white/[0.06]"
                          >
                            <Pencil size={14} />
                            Editar informe
                          </button>
                        )}
                      </div>
                    </details>

                    {bocetoAbierto && (
                      <BocetoPlanDialog
                        actual={rivalActivo}
                        candidatas={jornadasReplicables.map((j) => j.rival)}
                        onAplicar={aplicaBoceto}
                        onCerrar={() => setBocetoAbierto(false)}
                      />
                    )}
                  </>
                )}

                {editando ? (
                  <>
                    <AutoSaveStatus
                      estado={auto.status}
                      guardadoEn={auto.lastSavedAt}
                      onReintentar={() => void auto.flush()}
                      className="hidden lg:inline-flex"
                    />

                    <button
                      type="button"
                      onClick={deshacerCambios}
                      disabled={guardando || !hayCambiosDeSesion}
                      title="Volver a como estaba al entrar en edición"
                      className="
                        hidden items-center gap-2 rounded-xl border border-white/15
                        px-3.5 py-2.5 text-sm text-white/70 transition
                        hover:border-white/30 hover:text-white
                        disabled:opacity-40 lg:flex
                      "
                    >
                      <RotateCcw size={15} />
                      Deshacer
                    </button>

                    <button
                      type="button"
                      onClick={terminarEdicion}
                      disabled={guardando}
                      title="Guardar lo pendiente y salir de edición (Ctrl+S)"
                      className="
                        hidden items-center gap-2 rounded-xl bg-[#C8A96B] px-4 py-2.5
                        text-sm font-semibold text-black transition
                        hover:bg-[#d9bd82]
                        disabled:cursor-not-allowed disabled:opacity-40 lg:flex
                      "
                    >
                      {guardando ? (
                        <LoaderCircle size={15} className="animate-spin" />
                      ) : (
                        <Check size={15} />
                      )}

                      {guardando ? "Guardando..." : "Hecho"}
                    </button>

                    <span className="rounded-xl border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-3 py-2.5 text-xs font-semibold text-[#C8A96B] lg:hidden">
                      Modo edición
                    </span>
                  </>
                ) : null}
              </div>
            </div>

            {/* Índice de secciones */}
            {rivalActivo && !cargando && (
              <nav
                ref={barraSecciones}
                aria-label="Secciones del plan"
                className="scrollbar-none relative mt-3 flex gap-1 overflow-x-auto [mask-image:linear-gradient(to_right,#000_calc(100%-28px),transparent)] pr-6 sm:[mask-image:none] sm:pr-0"
              >
                {SECCIONES.filter(({ id }) => seccionVisible(id)).map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => irASeccion(id)}
                    data-activa={seccionActiva === id}
                    className={`
                      flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5
                      text-[12px] font-medium transition
                      ${
                        seccionActiva === id
                          ? "bg-[#C8A96B]/15 text-[#C8A96B]"
                          : "text-white/45 hover:bg-white/[0.04] hover:text-white/80"
                      }
                    `}
                  >
                    <Icon size={13} />
                    {label}
                  </button>
                ))}
              </nav>
            )}
          </div>

          <ColumnasPerdidas columnas={columnasPerdidas} />

          {/*
          | Trabajo que se quedó a medio camino de la hoja en una visita
          | anterior. **No se aplica solo**: entre medias puede haber escrito
          | otro, y pisar la fila sin preguntar cambiaría una pérdida
          | silenciosa por otra. Se enseña y se decide.
          */}
          {hayQueRecuperar && (
            <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-amber-400/30 bg-amber-400/[0.07] px-4 py-3">
              <TriangleAlert size={16} className="shrink-0 text-amber-300" />

              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-white/85">
                  Hay cambios de este plan que no llegaron a guardarse
                </p>

                <p className="mt-0.5 text-[12px] leading-relaxed text-white/55">
                  Se escribieron {fechaRecuperado} y quedaron en este navegador
                  —{camposRecuperados}
                  {camposRecuperados === 1 ? " campo distinto" : " campos distintos"}{" "}
                  de lo que hay en la hoja—. Recupéralos para revisarlos antes de
                  que se escriban.
                </p>
              </div>

              <button
                type="button"
                onClick={recuperarPendiente}
                className="rounded-xl bg-[#C8A96B] px-4 py-2 text-sm font-semibold text-black transition hover:bg-[#d9bd82]"
              >
                Recuperar
              </button>

              <button
                type="button"
                /* Es la única copia de lo que no llegó a la hoja: se pregunta
                   antes de tirarla (19/10/2026). */
                onClick={async () => {
                  if (await confirmar("¿Descartar los cambios que no llegaron a guardarse? No se podrán recuperar.")) {
                    auto.descartaRecuperado();
                  }
                }}
                className="rounded-xl border border-white/15 px-4 py-2 text-sm text-white/70 transition hover:border-white/30 hover:text-white"
              >
                Descartar
              </button>
            </div>
          )}

          {/* ESTADOS */}
          {cargando && <Esqueleto />}

          {!cargando && error && (
            <div className="rounded-3xl border border-rose-500/25 bg-rose-500/[0.06] p-10 text-center">
              <TriangleAlert size={30} className="mx-auto text-rose-400" />

              <h2 className="mt-4 text-lg font-semibold">Error de conexión</h2>

              <p className="mx-auto mt-2 max-w-md text-sm text-white/50">
                {error}
              </p>

              <button
                type="button"
                onClick={() => recargar(rivalActivo?.ID)}
                className="mt-6 rounded-xl bg-[#C8A96B] px-5 py-2.5 text-sm font-semibold text-black transition hover:bg-[#d9bd82]"
              >
                Reintentar
              </button>
            </div>
          )}

          {!cargando && !error && !rivalActivo && (
            <div className="rounded-3xl border border-white/10 bg-white/[0.03] p-12 text-center">
              <ClipboardList size={30} className="mx-auto text-white/25" />

              <h2 className="mt-4 text-lg font-semibold">
                Todavía no hay partidos
              </h2>

              <p className="mx-auto mt-2 max-w-md text-sm text-white/45">
                Cuando se den de alta los rivales aparecerán aquí para preparar
                el plan.
              </p>
            </div>
          )}

          {/* CONTENIDO */}
          {!cargando && !error && rivalActivo && (
            <div className="space-y-6">
              {/* -------------------------------------------------- CONTEXTO */}
              <section id="contexto" className="scroll-mt-56 space-y-5">
                <div className="mp-card overflow-hidden rounded-3xl border border-[#C8A96B]/20 bg-gradient-to-br from-[#C8A96B]/[0.12] via-[#111827] to-[#0B0F14] p-6 md:p-8">
                  <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-lg bg-[#C8A96B] px-2.5 py-1 text-[11px] font-bold tracking-wider text-black">
                          JORNADA{" "}
                          {String(rivalActivo.JORNADA ?? "--").padStart(2, "0")}
                        </span>

                        {relleno(rivalActivo.LOCAL_VISITANTE) && (
                          <span className="rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-white/70">
                            {ladoLegible(rivalActivo.LOCAL_VISITANTE)}
                          </span>
                        )}

                        {ahora > 0 && (
                          <span
                            className={`
                              rounded-lg px-2.5 py-1 text-[11px] font-semibold
                              ${
                                cuentaAtras.urgente
                                  ? "bg-rose-500/15 text-rose-300"
                                  : "bg-white/[0.05] text-white/50"
                              }
                            `}
                          >
                            {cuentaAtras.texto}
                          </span>
                        )}
                      </div>

                      <p className="mt-5 text-[11px] uppercase tracking-[0.25em] text-white/35">
                        Real Madrid Castilla vs
                      </p>

                      {editando ? (
                        <input
                          value={rivalActivo.EQUIPO || ""}
                          onChange={(e) => setCampo("EQUIPO", e.target.value)}
                          aria-label="Nombre del rival"
                          className="
                            mt-2 w-full max-w-xl rounded-xl border border-white/15
                            bg-[#0B0F14]/70 px-4 py-2.5 text-2xl font-bold text-white
                            outline-none focus:border-[#C8A96B] focus:ring-2 focus:ring-[#C8A96B]/25
                          "
                        />
                      ) : (
                        <h2 className="mt-1.5 flex min-w-0 items-center gap-3 break-words text-3xl font-bold tracking-tight md:text-4xl">
                          {rivalActivo.EQUIPO && (
                            <EscudoEquipo
                              nombre={rivalActivo.EQUIPO}
                              escudo={escudoDeRival(rivalActivo.EQUIPO)}
                              lado={44}
                              segunModo
                            />
                          )}

                          <span className="min-w-0">
                            {rivalActivo.EQUIPO || "Rival sin definir"}
                          </span>
                        </h2>
                      )}

                      {/* Fecha, campo y medidas en una línea (30/10/2026): las
                          tres tarjetas empujaban «Lo esencial» fuera de la
                          primera pantalla del móvil. Al editar vuelven. */}
                      {!editando && (() => {
                        /* «En casa» ya va en la etiqueta de arriba (07/11/2026, fútbol): aquí, fecha y medidas. */
                        /* La hora oficial al lado y la medida dicha («campo de 105×68 m»):
                           suelta no se entendía (16/11/2026, fútbol). */
                        const medida = String(rivalActivo.DIMENSIONES ?? "").replace(/\s*[xX×]\s*/, "×").replace(/\s*m\.?$/i, "").trim();
                        const partes = [
                          fechaConDia(fechaDe(rivalActivo)),
                          horaDe(rivalActivo),
                          medida ? `campo de ${medida} m` : "",
                        ].filter(Boolean);

                        return partes.length ? (
                          <p className="mt-2 flex flex-wrap items-center gap-x-2 text-base font-semibold text-white/75">
                            <CalendarDays size={15} className="shrink-0 text-white/40" />
                            {partes.join(" · ")}
                          </p>
                        ) : null;
                      })()}
                    </div>

                    {/* El avance del plan es del analista: sólo en edición. */}
                    {editando && (
                      <div className="mp-no-print shrink-0 rounded-2xl border border-white/10 bg-[#0B0F14]/50 px-5 py-4">
                        <AnilloProgreso
                          porcentaje={porcentaje}
                          completados={completados}
                          total={CAMPOS_PLAN.length}
                        />
                      </div>
                    )}
                  </div>

                  {editando && (
                  <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <DatoCabecera etiqueta="Fecha" icon={CalendarDays}>
                      {editando ? (
                        <input
                          type="date"
                          value={aValorDeInput(rivalActivo.FECHA)}
                          onChange={(e) => setCampo("FECHA", e.target.value)}
                          aria-label="Fecha del partido"
                          className="
                            w-full rounded-lg border border-white/15 bg-[#0B0F14]/70
                            px-2.5 py-1.5 text-sm outline-none [color-scheme:dark]
                            focus:border-[#C8A96B] focus:ring-2 focus:ring-[#C8A96B]/25
                          "
                        />
                      ) : (
                        <span>{fechaLarga(fechaDe(rivalActivo))}</span>
                      )}
                    </DatoCabecera>

                    {(editando || rivalActivo.DIMENSIONES) && (
                    <DatoCabecera etiqueta="Dimensiones del campo" icon={Ruler}>
                      {editando ? (
                        <input
                          value={rivalActivo.DIMENSIONES || ""}
                          placeholder="105 x 68 m"
                          onChange={(e) =>
                            setCampo("DIMENSIONES", e.target.value)
                          }
                          aria-label="Dimensiones del campo"
                          className="
                            w-full rounded-lg border border-white/15 bg-[#0B0F14]/70
                            px-2.5 py-1.5 text-sm outline-none placeholder:text-white/25
                            focus:border-[#C8A96B] focus:ring-2 focus:ring-[#C8A96B]/25
                          "
                        />
                      ) : (
                        rivalActivo.DIMENSIONES
                      )}
                    </DatoCabecera>
                    )}

                    {(editando || rivalActivo.LOCAL_VISITANTE) && (
                    <DatoCabecera etiqueta="Condición" icon={MapPin}>
                      {editando ? (
                        <input
                          value={rivalActivo.LOCAL_VISITANTE || ""}
                          placeholder="Local / Visitante"
                          onChange={(e) =>
                            setCampo("LOCAL_VISITANTE", e.target.value)
                          }
                          aria-label="Local o visitante"
                          className="
                            w-full rounded-lg border border-white/15 bg-[#0B0F14]/70
                            px-2.5 py-1.5 text-sm outline-none placeholder:text-white/25
                            focus:border-[#C8A96B] focus:ring-2 focus:ring-[#C8A96B]/25
                          "
                        />
                      ) : (
                        ladoLegible(rivalActivo.LOCAL_VISITANTE)
                      )}
                    </DatoCabecera>
                    )}
                  </div>
                  )}
                </div>

                {!editando && tresIdeas.length > 0 && (
                  /*
                  | 17/12/2026 (estilo visual común, los tres jueces): cada idea, la orden
                  | de titular y su cifra en grande; el «Dato» y la fuente, al ⓘ de la
                  | tarjeta; los enlaces, en su «⋯»; las siglas, al ⓘ de la cabecera.
                  */
                  <div className="mp-no-print" aria-label="Cómo le ganamos">
                  <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <p className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">Cómo le ganamos</p>
                    {/* 14/12/2026 (2.ª vuelta, análisis): marcado como lectura del analista, no como dato. */}
                    <Pastilla color={ESTADO.neutro}>lectura del analista</Pastilla>
                    <InfoTip etiqueta="Cómo se lee: Cómo le ganamos">
                      <span className="block">La orden es nuestra; en el ⓘ de cada tarjeta, el dato del que sale y su fuente; en su «⋯», la pantalla.</span>
                      {/* 14/12/2026 (2.ª vuelta, análisis): las siglas, explicadas. */}
                      <span className="mt-1.5 block">
                        <b>PPDA</b> pases que nos deja dar antes de presionar (menos, más presión) · <b>xG</b> goles esperados · <b>CP</b> ataque posicional · <b>CR</b> contraataque · <b>PTO</b> portero
                      </span>
                    </InfoTip>
                  </div>
                  <div className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${tresIdeas.length === 4 ? "xl:grid-cols-4" : "xl:grid-cols-3"}`}>
                    {tresIdeas.map((idea, i) => {
                      const cifra = cifraDeLaIdea(idea);
                      return (
                      /* 01/12/2026 (S23, modo día): fondo de tarjeta con borde como el resto (gris sobre gris), con el oro en el filo. */
                      <div key={idea.titulo} className="flex min-w-0 flex-col gap-1.5 rounded-2xl border border-white/10 border-l-[3px] border-l-[#C8A96B] bg-white/[0.03] p-4">
                        <div className="flex items-center gap-1">
                          <p className="min-w-0 truncate font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-white/60">
                            {i + 1} · {idea.titulo}
                          </p>
                          {idea.base && (
                            <InfoTip etiqueta={`De dónde sale: ${idea.titulo}`}>
                              <BaseDeLaIdea texto={idea.base} />
                            </InfoTip>
                          )}
                          {idea.enlaces && idea.enlaces.length > 0 && (
                            <span className="ml-auto">
                              <Desplegable boton={<MoreHorizontal size={16} />} etiqueta={`Ir a: ${idea.titulo}`} ancho={280}>
                                {(cierra) =>
                                  idea.enlaces!.map((e) => (
                                    <Link key={e.href} href={e.href} onClick={cierra} role="menuitem" className="block rounded-lg px-2.5 py-2 text-white/85 hover:bg-white/[0.06] hover:text-white">
                                      {e.texto}
                                    </Link>
                                  ))
                                }
                              </Desplegable>
                            </span>
                          )}
                        </div>
                        {cifra && <p className="font-mono text-3xl font-bold leading-none tabular-nums tracking-tight text-white">{cifra}</p>}
                        {/* Qué es la cifra y su base, en mono y una línea (17/12/2026, 2.ª vuelta: «27,1» sin unidad no decía nada). */}
                        {cifra && unidadDeLaIdea(idea, cifra) && <p className="font-mono text-[11px] leading-snug text-white/60">{unidadDeLaIdea(idea, cifra)}</p>}
                        {/* Dato y decisión separados (17/11/2026, ronda 20, análisis): la orden es lectura nuestra; el dato, su origen (al ⓘ). */}
                        <p className="text-[15px] font-semibold leading-snug text-white">{idea.texto}</p>
                      </div>
                      );
                    })}
                  </div>
                  </div>
                )}

                {!editando && (() => {
                  const claves = lineasDeClaves(rivalActivo.CLAVES_PARTIDO).slice(0, CLAVES_ESENCIALES);

                  if (!claves.length) return null;

                  return (
                    <div className="mp-no-print mb-5 rounded-2xl border border-[#C8A96B]/25 bg-[#C8A96B]/[0.06] px-5 py-4">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C8A96B]">
                        {rivalActivo.EQUIPO ? `${rivalActivo.EQUIPO}` : "El rival"}
                        {rivalActivo.LOCAL_VISITANTE ? ` · ${ladoLegible(rivalActivo.LOCAL_VISITANTE)}` : ""} · lo esencial
                      </p>
                      <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm leading-6 text-white/85">
                        {claves.map((c) => (
                          <li key={c}>
                            <ConSiglas texto={c} />
                          </li>
                        ))}
                      </ol>
                    </div>
                  );
                })()}

                {(() => {
                  /* Las claves que ya salen en «Lo esencial» no se repiten debajo: la
                     tarjeta sólo lleva las que no caben arriba (29/10/2026). */
                  const lineas = lineasDeClaves(rivalActivo.CLAVES_PARTIDO);
                  const resto = editando ? [] : lineas.slice(CLAVES_ESENCIALES);
                  const sinTarjeta = !editando && lineas.length > 0 && resto.length === 0;

                  return (
                <div className={`grid items-start gap-5 ${sinTarjeta ? "lg:grid-cols-2 print:grid-cols-3" : "lg:grid-cols-3"}`}>
                  <Bloque
                    titulo="Estado del equipo"
                    icon={Activity}
                    tone="blue"
                    value={rivalActivo.ESTADO_EQUIPO}
                    lectura={<EstadoEquipo value={rivalActivo.ESTADO_EQUIPO} />}
                    editando={editando}
                    onChange={(v) => setCampo("ESTADO_EQUIPO", v)}
                    placeholder="Lesionados, sanciones, carga acumulada, dinámica..."
                    minHeight={170}
                  />

                  {sinTarjeta || resto.length > 0 ? (
                    <>
                      {resto.length > 0 && (
                        <div className="print:hidden">
                          <Bloque
                            titulo="Más claves del partido"
                            icon={Target}
                            tone="gold"
                            value={resto.join("\n")}
                            editando={false}
                            onChange={() => {}}
                          />
                        </div>
                      )}

                      {/* «Lo esencial» no sale en el papel: ahí van todas las claves. */}
                      <div className="hidden print:block">
                        <Bloque
                          titulo="Claves del partido"
                          icon={Target}
                          tone="gold"
                          value={rivalActivo.CLAVES_PARTIDO}
                          editando={false}
                          onChange={() => {}}
                        />
                      </div>
                    </>
                  ) : (
                    <Bloque
                      titulo="Claves del partido"
                      icon={Target}
                      tone="gold"
                      value={rivalActivo.CLAVES_PARTIDO}
                      editando={editando}
                      onChange={(v) => setCampo("CLAVES_PARTIDO", v)}
                      placeholder="Una clave por línea..."
                      minHeight={170}
                    />
                  )}

                  <Bloque
                    titulo="Claves emocionales"
                    icon={Brain}
                    tone="violet"
                    value={rivalActivo.CLAVES_EMOCIONALES}
                    editando={editando}
                    onChange={(v) => setCampo("CLAVES_EMOCIONALES", v)}
                    placeholder="Mensaje, foco competitivo, gestión del grupo..."
                    minHeight={170}
                  />
                </div>
                  );
                })()}
              </section>

              {/* ----------------------------------- PROYECCIÓN (12/11/2026) */}
              {/* El juego que se espera con Opta y Wyscout; el del balón parado va en /scout-rival-abp. */}
              {rivalActivo.EQUIPO && (
                <div id="proyeccion" className="mp-no-print scroll-mt-56 print:hidden">
                  <PanelProyeccion
                    tipo="juego"
                    equipo={String(rivalActivo.EQUIPO)}
                    jornada={jornadaDelPlan}
                    yaEnElPlan={{ salida: tresIdeas.some((i) => i.titulo === "Sin balón · su salida"), presion: tresIdeas.some((i) => i.unidad?.startsWith("PPDA")) }}
                  />
                  {/* 14/12/2026 (2.ª vuelta, análisis y marketing): plegados, para recortar la página; dentro, lo mismo de antes. */}
                  <details className="group mt-4 rounded-2xl border border-white/10 bg-white/[0.02] p-3">
                    {/* 17/12/2026 (estilo visual común): el rótulo corto; el detalle, en su ⓘ. */}
                    <summary className="cursor-pointer select-none text-sm font-semibold text-white/80">
                      Más del partido · si le dejamos tocar y el partido modelo
                    </summary>
                    {/* Si le dejamos tocar, ¿se nos va? (18/11/2026): pases por posesión según el PPDA. */}
                    <PasesSegunPresion equipo={String(rivalActivo.EQUIPO)} />
                    {/* Partido modelo (19/11/2026, idea de X): quién ya le hizo daño robándole alto. */}
                    <PartidoModeloRoboAlto equipo={String(rivalActivo.EQUIPO)} rivalId={String(rivalActivo.ID ?? "")} />
                  </details>
                </div>
              )}

              {/*
                BALÓN PARADO (16/11/2026, jueces de fútbol): el mismo panel de
                /scout-rival-abp (ventajas y riesgos con su consigna, cómo saca el
                córner y sus rematadores), plegado y pedido sólo al abrirlo.
              */}
              {rivalActivo.EQUIPO && (
                <section id="abp" className="mp-no-print scroll-mt-56 rounded-3xl border border-white/10 bg-white/[0.03] print:hidden">
                  <button
                    type="button"
                    onClick={() => setAbpAbierto((v) => !v)}
                    aria-expanded={abpAbierto}
                    className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left md:px-7"
                  >
                    {/* 17/12/2026 (estilo visual común, análisis): la cifra clave en la cabecera plegada. */}
                    <span className="min-w-0">
                      <span className="flex flex-wrap items-baseline gap-x-2 text-lg font-bold">
                        Balón parado
                        {cornerEnContra && (
                          <span className="text-sm font-semibold text-white/80">
                            · <span className="font-mono tabular-nums">{cornerEnContra.valor}</span> de los córners que le sacan acaba en remate
                          </span>
                        )}
                      </span>
                      <span className="block text-xs text-white/60">
                        Qué hacemos a favor y en contra, cómo saca el córner y quién remata (Opta)
                      </span>
                    </span>
                    <ChevronDown size={16} className={`shrink-0 transition ${abpAbierto ? "rotate-180" : ""}`} />
                  </button>
                  {/*
                    La orden a la vista aunque esté plegado (20/11/2026, ronda 5, fútbol):
                    el bloque se quedaba en un título y un enlace. Su córner en contra,
                    con su puesto, y el enlace a su ABP con el rival puesto.
                  */}
                  {!abpAbierto && cornerEnContra && (
                    <div className="-mt-1 space-y-1 px-5 pb-4 text-[13px] leading-5 text-white/80 md:px-7">
                      <p>
                        <b className="font-semibold text-white">Córner a favor:</b> de los córners que le sacan, el {cornerEnContra.valor} acaba en remate ({cornerEnContra.puesto}.º de {cornerEnContra.de}, Wyscout).{" "}
                        Qué hacemos: atacar el primer palo con bloqueo.
                      </p>
                      <p>
                        <Link href={`/scout-rival-abp?equipo=${encodeURIComponent(String(rivalActivo.EQUIPO))}`} className="font-semibold text-[#C8A96B] hover:underline">
                          Sus lanzadores, sus rematadores y su ABP →
                        </Link>
                      </p>
                    </div>
                  )}
                  {abpAbierto && (
                    <div className="space-y-3 px-3 pb-4 md:px-5">
                      <PanelProyeccion tipo="abp" equipo={String(rivalActivo.EQUIPO)} jornada={jornadaDelPlan} />
                      <p className="px-2 text-[13px]">
                        <Link href={enlacePizarraAbp(rivalActivo)} className="font-semibold text-[#C8A96B] hover:underline">
                          Marcas, lanzadores y pizarra de este partido →
                        </Link>
                      </p>
                    </div>
                  )}
                </section>
              )}

              {/* ------------------------------------------------------ PLAN */}
              {hayEnLectura("ATAQUE", "DEFENSA", "ABP_OF", "ABP_DEF") && (
              <section
                id="plan"
                className="mp-card scroll-mt-56 rounded-3xl border border-white/10 bg-white/[0.03] p-5 md:p-7"
              >
                <div className="mb-6 flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#C8A96B]/25 bg-[#C8A96B]/10 text-[#C8A96B]">
                    <Target size={17} />
                  </span>

                  <div>
                    <h2 className="text-lg font-bold">Plan de juego</h2>

                    <p className="text-xs text-white/60">
                      Comportamientos con y sin balón, y acciones a balón parado
                    </p>
                  </div>
                </div>

                {/*
                  Nombres de otro rival (07/11/2026, fútbol): al replicar el plan de
                  otra jornada se quedó «Ojo a salidas de 3 con De Blasis», que es
                  del Cartagena. Se avisa en lectura y en edición; no se toca el texto.
                */}
                {admin === true && nombresDeOtroRival.length > 0 && (
                  <p className="mp-no-print mb-5 rounded-xl border border-rose-400/30 bg-rose-400/[0.07] px-4 py-2.5 text-[13px] leading-6 text-rose-200">
                    <b className="font-semibold">Sólo lo ves tú, como analista · Revisa el plan:</b>{" "}
                    {nombresDeOtroRival.map((n) => `«${n.nombre}» no está en la plantilla de ${rivalActivo.EQUIPO} (es de ${n.equipo})`).join("; ")}. Puede venir de replicar otra jornada.
                  </p>
                )}

                <div className="grid gap-5 lg:grid-cols-[1fr_1fr_0.8fr]">
                  <Bloque
                    titulo="Con balón"
                    icon={Sparkles}
                    tone="gold"
                    value={rivalActivo.ATAQUE}
                    editando={editando}
                    onChange={(v) => setCampo("ATAQUE", v)}
                    placeholder="Inicio, progresión, finalización..."
                    minHeight={360}
                    apartados
                  />

                  <Bloque
                    titulo="Sin balón"
                    icon={Shield}
                    tone="blue"
                    value={rivalActivo.DEFENSA}
                    editando={editando}
                    onChange={(v) => setCampo("DEFENSA", v)}
                    placeholder="Presión, bloque, repliegue, vigilancias..."
                    minHeight={360}
                    apartados
                  />

                  <div className="grid content-start gap-5">
                    <Bloque
                      titulo="ABP ofensivo"
                      icon={Flame}
                      tone="gold"
                      value={rivalActivo.ABP_OF}
                      editando={editando}
                      onChange={(v) => setCampo("ABP_OF", v)}
                      placeholder="Córners, faltas, saques de banda..."
                      minHeight={150}
                    />

                    <Bloque
                      titulo="ABP defensivo"
                      icon={Shield}
                      tone="blue"
                      value={rivalActivo.ABP_DEF}
                      editando={editando}
                      onChange={(v) => setCampo("ABP_DEF", v)}
                      placeholder="Marcajes, zonas, rechaces..."
                      minHeight={150}
                    />

                    {/* El dato que justifica el ABP del plan, a un toque (11/11/2026, marketing). */}
                    {!editando && (relleno(rivalActivo.ABP_OF) || relleno(rivalActivo.ABP_DEF)) && (
                      <Link href={enlaceAbpRival(rivalActivo)} className="mp-no-print text-[13px] font-semibold text-[#C8A96B] hover:underline">
                        Su balón parado con cifras (Wyscout y goles) →
                      </Link>
                    )}

                  </div>
                </div>

                {/* Fuera de la tarjeta de ABP defensivo y como botón primario (29/10/2026). */}
                {!editando && (
                  <div className="mp-no-print mt-5 flex justify-end">
                    <Link
                      href={enlacePizarraAbp(rivalActivo)}
                      className="
                        inline-flex items-center justify-center gap-2 rounded-xl
                        bg-[#C8A96B] px-4 py-2.5 text-sm font-semibold text-black
                        transition hover:bg-[#D8B97B]
                      "
                    >
                      <Flame size={15} />
                      Montar las diapositivas de balón parado
                    </Link>
                  </div>
                )}

                {/* Las siglas que se usan arriba (29/10/2026). */}
                {!editando && (
                  /* Plegado otra vez (10/11/2026, jueces): abierto empujaba el contenido. El resumen
                     ya dice cuáles son, y cada sigla subrayada se explica al tocarla. */
                  <details className="mp-no-print mt-4 text-[13px] text-white/60">
                    <summary className="cursor-pointer select-none text-[12px] font-semibold text-white/55">
                      Siglas: CP, CR, ABP, PTO, Z1… · tócalas en el texto o ábrelas aquí
                    </summary>
                    <ul className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
                      {Object.entries(SIGLAS_PLAN).map(([sigla, significado]) => (
                        <li key={sigla}>
                          <b className="text-white/75">{sigla}</b> · {significado}
                        </li>
                      ))}
                      <li>
                        <b className="text-white/75">Z1, Z2…</b> · Zonas del campo
                      </li>
                    </ul>
                  </details>
                )}
              </section>
              )}

              {/* ---------------------------------------------------- DUELOS */}
              {(hayEnLectura("DUELOS_CB_FAVOR", "DUELOS_CB_CONTRA", "DUELOS_SB_FAVOR", "DUELOS_SB_CONTRA") || duelosClave !== null || duelosEnCamino) && (
              <section
                id="duelos"
                className="mp-card scroll-mt-56 rounded-3xl border border-white/10 bg-white/[0.03] p-5 md:p-7"
              >
                <div className="mb-6 flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#C8A96B]/25 bg-[#C8A96B]/10 text-[#C8A96B]">
                    <Swords size={17} />
                  </span>

                  <div>
                    <h2 className="text-lg font-bold">Duelos</h2>

                    <p className="text-xs text-white/40">
                      Dónde ganamos y dónde nos exponemos en el uno contra uno
                    </p>
                  </div>

                  <Link href={enlaceDuelos} className="ml-auto shrink-0 text-xs text-[#C8A96B] hover:underline">
                    Quién contra quién, con percentil
                  </Link>
                </div>

                {/*
                  LOS DUELOS MEDIDOS, TODOS Y SIN REPETIR (30/10/2026)

                  Antes eran dos columnas con los dos de más ventaja y los dos
                  de más riesgo, y un mismo cruce (Leiva contra Jurado) salía en
                  las dos con la nota «Mismo duelo». Ahora cada duelo medido va
                  una sola vez en su grupo: para buscar (ventaja con nuestro
                  balón), de doble cara (ganamos con balón y perdemos sin él,
                  con las dos cifras), para vigilar (ventaja suya con su balón)
                  y los parejos, plegados. Lo que escribió el analista se ata a
                  la tarjeta con la que coincide («El analista: ventaja con
                  balón: <su línea>») y lo que no casa va en tarjetas propias,
                  «Duelos del analista» (31/10/2026).
                */}
                {/* El recuento como titular de la sección (10/11/2026): la línea de arriba de la página se quitó. */}
                {duelosClave && !editando && (() => {
                  const r = fraseRecuentoPartes(duelosClave.medidos - duelosClave.grupos.tendencia.length, duelosClave.conVentajaNuestra, duelosClave.conVentajaSuya, duelosClave.enLosDos);

                  return (
                    /* 17/12/2026 (estilo visual común, jueces): el recuento en pastillas (cada una lleva a su grupo) y la regla al ⓘ. */
                    <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1.5">
                      {/* La misma frase que el titular de Duelos (17/11/2026, ronda 19); 14/12/2026: un solo recuento, igual que en Duelos. */}
                      <p className="text-[15px] font-semibold text-white/90">
                        <span className="font-mono tabular-nums">{duelosClave.medidos}</span> {duelosClave.medidos === 1 ? "duelo" : "duelos"}
                      </p>
                      {r.partes.map((p) => (
                        <a key={p.grupo} href={`#duelos-${p.grupo}`} className="rounded-full hover:opacity-80">
                          <Pastilla color={p.grupo === "buscar" ? ESTADO.bien : p.grupo === "vigilar" ? ESTADO.mal : p.grupo === "doble" ? ESTADO.medio : ESTADO.neutro}>{p.texto}</Pastilla>
                        </a>
                      ))}
                      {duelosClave.grupos.tendencia.length > 0 && (
                        <a href="#duelos-tendencia" className="rounded-full hover:opacity-80">
                          <Pastilla color={ESTADO.neutro}>{duelosClave.grupos.tendencia.length} con pocos minutos (tendencia)</Pastilla>
                        </a>
                      )}
                      {r.partes.length > 0 && (
                        <InfoTip etiqueta="Cómo se cuentan los duelos">
                          Cada duelo con nuestro balón y con el suyo; cuenta desde ±{UMBRAL_DUELO} de diferencia de percentil, como en Duelos. El número es la diferencia de percentil: positivo, ventaja nuestra; negativo, suya.
                        </InfoTip>
                      )}
                    </div>
                  );
                })()}
                {duelosClave && !editando && (() => {
                  const lectura = lecturaDelAnalista(rivalActivo, duelosClave.grupos);
                  const signo = (n: number | null) => (n == null ? "" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n)}`);

                  /*
                  | SIN REPETIR (16/11/2026, fútbol): con S. Martínez sin minutos, «nuestros
                  | pivotes vs su mediapunta» y «doble pivote vs doble pivote» eran Cestero
                  | dos veces. Quien no tiene minutos se dice una vez, arriba, y el duelo que
                  | sólo repite a los mismos nuestros va en una línea, sin tarjeta.
                  */
                  const vistos = new Set<string>();
                  const repetidos = new Set<string>();
                  for (const d of [...duelosClave.grupos.buscar, ...duelosClave.grupos.doble, ...duelosClave.grupos.vigilar, ...duelosClave.grupos.parejos, ...duelosClave.grupos.tendencia]) {
                    if (d.sinMinutosNuestros.length > 0 && d.nuestros.length > 0 && d.nuestros.every((n) => vistos.has(n))) repetidos.add(d.clave);
                    d.nuestros.forEach((n) => vistos.add(n));
                  }

                  const tarjeta = (d: DueloClave, modo: "buscar" | "doble" | "vigilar" | "parejos" | "tendencia") =>
                    repetidos.has(d.clave) ? (
                    <li key={d.clave} className="text-[13px] text-white/60">
                      <b className="tabular-nums">{signo(modo === "buscar" ? d.conBalon : modo === "vigilar" ? d.sinBalon : d.valor)}</b> {d.titulo}: otra vez {d.nuestros.join(" y ")}, ahora contra {d.suyos.join(" y ")}.
                    </li>
                    ) : (
                    /* 17/12/2026 (estilo visual común, jueces): la cifra en grande y en tinta, los nombres a su ficha, «Qué le decimos» en una línea; la base y «Qué entrenamos», al ⓘ. */
                    <li key={d.clave} className="flex min-w-0 flex-col gap-1">
                      {modo !== "doble" && modo !== "parejos" ? (
                        <span className="font-mono text-3xl font-bold leading-none tabular-nums tracking-tight text-white">{signo(d.valor)}</span>
                      ) : (
                        <span className="font-mono text-xl font-bold leading-tight tabular-nums text-white">
                          {signo(d.conBalon)} <span className="font-sans text-[12px] font-normal text-white/55">con nuestro balón</span>
                          {" · "}
                          {signo(d.sinBalon)} <span className="font-sans text-[12px] font-normal text-white/55">con el suyo</span>
                        </span>
                      )}

                      <span className="min-w-0">
                        <span className="flex items-center gap-1 font-semibold text-white/90">
                          {d.titulo}
                          {(() => {
                            /* Qué entrenamos, con la tarea y el objetivo de la mediana de su puesto (17/11/2026, ronda 19): la misma consigna de Duelos. */
                            const tarea = d.consigna.match(/Tarea: ([^.]+)\./)?.[1] ?? "";
                            const objetivo = d.consigna.match(/Objetivo: ([^.]+(?:\.\d[^.]*)?)\./)?.[1] ?? "";
                            const entrena = (tarea || objetivo) && verEntrenar ? [tarea, objetivo ? `objetivo: ${objetivo}` : ""].filter(Boolean).join("; ") : "";
                            if (!d.base && !entrena) return null;
                            return (
                              <InfoTip etiqueta={`De dónde sale: ${d.titulo}`}>
                                {d.base && <span className="block">{d.base}</span>}
                                {entrena && <span className="mt-1 block"><b>Qué entrenamos:</b> {entrena}.</span>}
                              </InfoTip>
                            );
                          })()}
                        </span>
                        {/* Cada jugador, a su ficha (17/11/2026, ronda 20, marketing): los nuestros en Individual; los suyos, con sus vídeos. */}
                        <span className="block text-[13px] text-white/70">
                          {d.nuestros.map((n, i) => (
                            <span key={n}>
                              {i > 0 && " y "}
                              <Link href={`/individual?nombre=${encodeURIComponent(n)}`} className="underline decoration-white/20 underline-offset-2 hover:text-white">{n}</Link>
                            </span>
                          ))}{" "}
                          contra{" "}
                          {d.suyos.map((n, i) => (
                            <span key={n}>
                              {i > 0 && " y "}
                              <Link
                                href={`/scout-rival-individual?${new URLSearchParams({ equipo: String(rivalActivo.EQUIPO ?? ""), jugador: n.replace(/\s*\(.*\)\s*$/, "") }).toString()}`}
                                title={`La ficha y los vídeos de ${n}`}
                                className="underline decoration-white/20 underline-offset-2 hover:text-white"
                              >
                                {n}
                              </Link>
                            </span>
                          ))}
                        </span>
                        {/* Una orden de una línea; la consigna entera (tarea y objetivo), en Duelos (16/11/2026, ronda 17). */}
                        {d.consigna && (
                          <span className="mt-1 block text-[13px] leading-5 text-white/85">
                            <b className="font-semibold text-white">Qué le decimos:</b> {ordenDelDuelo(d.nuestros, d.consigna)}
                          </span>
                        )}
                        {(lectura.etiquetas.get(d.clave) ?? []).map((e, i) => (
                          <span
                            key={`${e.campo}-${i}`}
                            className="mt-1.5 block rounded-md border border-[#C8A96B]/35 bg-[#C8A96B]/10 px-2 py-1 text-[13px] leading-5 text-white/80"
                          >
                            <b className="font-semibold text-[#C8A96B]">El analista</b>
                            <span className={colorEtiquetaAnalista(e.etiqueta)}> · {e.etiqueta}</span>: {e.texto}
                          </span>
                        ))}
                      </span>
                    </li>
                  );

                  /*
                  | SÓLO LOS TRES DECISIVOS (16/11/2026, jueces): el plan repetía /duelos
                  | entero. Aquí van los tres de más diferencia (sin tendencias ni
                  | repetidos), con su consigna, y el resto en la pantalla de Duelos.
                  */
                  const decisivos = [
                    ...duelosClave.grupos.buscar.map((d) => ({ d, modo: "buscar" as const })),
                    ...duelosClave.grupos.doble.map((d) => ({ d, modo: "doble" as const })),
                    ...duelosClave.grupos.vigilar.map((d) => ({ d, modo: "vigilar" as const })),
                  ]
                    /*
                    | 20/11/2026 (ronda 5, fútbol): el que decide abre el resumen, con
                    | su rótulo; antes se quitaba de aquí por ir en «Cómo le ganamos» y
                    | el bloque empezaba por otro (Cestero, −41, con Leiva −57 arriba).
                    */
                    .filter((x) => !repetidos.has(x.d.clave) || x.d.clave === claveDelQueDecide)
                    .sort((x, y) => Number(y.d.clave === claveDelQueDecide) - Number(x.d.clave === claveDelQueDecide) || pesoDelDuelo(y.d) - pesoDelDuelo(x.d))
                    .slice(0, 3);
                  const ETIQUETA = { buscar: ["Para buscar", ESTADO.bien], doble: ["Doble cara", ESTADO.medio], vigilar: ["Para vigilar", ESTADO.mal] } as const;

                  return (
                    <>
                      {decisivos.length > 0 && (
                        <div className="mb-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
                          {decisivos.map(({ d, modo }) => (
                            <div key={d.clave} id={`duelos-${modo}`} className="scroll-mt-56 min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                              {/* 17/12/2026 (estilo visual común): qué es, en pastilla (antes, texto de color). */}
                              <p className="flex flex-wrap items-center gap-1.5">
                                <Pastilla color={ETIQUETA[modo][1]}>{ETIQUETA[modo][0]}</Pastilla>
                                {d.clave === claveDelQueDecide && <Pastilla color={ORO_DECIDE} fuerte>el que decide</Pastilla>}
                              </p>
                              <ul className="mt-2 text-[14px] leading-6 text-white/85">{tarjeta(d, modo)}</ul>
                            </div>
                          ))}
                        </div>
                      )}
                      <p className="mb-4 text-[13px]">
                        <Link href={enlaceDuelos} className="font-semibold text-[#C8A96B] hover:underline">
                          Ver los {duelosClave.medidos} duelos, con los parejos y los de pocos minutos, en Duelos →
                        </Link>
                      </p>

                      {/*
                        Los duelos que el analista escribió a mano y no casan con
                        ninguno medido (31/10/2026): tarjetas propias, con el mismo
                        diseño que las de los datos, una por cada lista suya.
                      */}
                      {lectura.sinMedir.some((s) => diceAlgo(s.texto)) && (() => {
                        /* 07/11/2026 (fútbol): «ABP» o «Perfil derecho vs Perfil izquierdo» a secas no dicen nada: la tarjeta no sale. */
                        const listas = ETIQUETAS_ANALISTA.map(([campo, etiqueta]) => ({
                          campo,
                          etiqueta,
                          lineas: lectura.sinMedir.filter((s) => s.campo === campo && diceAlgo(s.texto)),
                        })).filter((l) => l.lineas.length > 0);

                        return (
                          <div id="duelos-analista" className="mb-2 scroll-mt-56">
                            <p className="mb-2 text-[13px] text-white/55">
                              Duelos del analista: escritos a mano desde el vídeo, sin un cruce de los datos con el que atarlos. Se cambian con «Editar».
                            </p>
                            <div className={`grid gap-4 ${listas.length >= 3 ? "lg:grid-cols-3" : listas.length === 2 ? "md:grid-cols-2" : ""}`}>
                              {listas.map((l) => (
                                <div key={l.campo} className="rounded-2xl border border-[#C8A96B]/20 bg-white/[0.02] p-4">
                                  <p className="text-[12px] font-semibold uppercase tracking-[0.2em] text-[#C8A96B]">
                                    Duelos del analista · {l.lineas.length}
                                  </p>
                                  <p className={`mt-0.5 text-[13px] ${colorEtiquetaAnalista(l.etiqueta)}`}>
                                    {l.etiqueta.charAt(0).toUpperCase() + l.etiqueta.slice(1)}
                                  </p>

                                  <ul className="mt-3 space-y-3 text-[14px] leading-6 text-white/85">
                                    {l.lineas.map((s, i) => (
                                      <li key={`${s.texto}-${i}`} className="flex gap-2.5">
                                        <b className={`w-10 shrink-0 ${colorEtiquetaAnalista(s.etiqueta)}`}>
                                          {s.etiqueta.startsWith("desventaja") ? "−" : "+"}
                                        </b>
                                        <span className="min-w-0">{s.texto}</span>
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })()}
                    </>
                  );
                })()}

                {duelosEnCamino && !duelosClave && !editando && (
                  <p className="animate-pulse text-sm text-white/55">Midiendo los duelos con Wyscout…</p>
                )}
                {(editando || (!duelosClave && !duelosEnCamino)) && (<div className="grid gap-5 lg:grid-cols-2">
                  {hayEnLectura("DUELOS_CB_FAVOR", "DUELOS_CB_CONTRA") && (
                  <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">
                    <p className="mb-4 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-white/45">
                      <Sparkles size={13} />
                      Con balón
                    </p>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <Bloque
                        titulo="Ventaja"
                        icon={ThumbsUp}
                        tone="green"
                        value={rivalActivo.DUELOS_CB_FAVOR}
                        editando={editando}
                        onChange={(v) => setCampo("DUELOS_CB_FAVOR", v)}
                        placeholder="Duelos a buscar..."
                        minHeight={130}
                      />

                      <Bloque
                        titulo="Desventaja"
                        icon={ThumbsDown}
                        tone="red"
                        value={rivalActivo.DUELOS_CB_CONTRA}
                        editando={editando}
                        onChange={(v) => setCampo("DUELOS_CB_CONTRA", v)}
                        placeholder="Duelos a evitar..."
                        minHeight={130}
                      />
                    </div>
                  </div>
                  )}

                  {hayEnLectura("DUELOS_SB_FAVOR", "DUELOS_SB_CONTRA") && (
                  <div className="rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">
                    <p className="mb-4 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-white/45">
                      <Shield size={13} />
                      Sin balón
                    </p>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <Bloque
                        titulo="Ventaja"
                        icon={ThumbsUp}
                        tone="green"
                        value={rivalActivo.DUELOS_SB_FAVOR}
                        editando={editando}
                        onChange={(v) => setCampo("DUELOS_SB_FAVOR", v)}
                        placeholder="Duelos que dominamos..."
                        minHeight={130}
                      />

                      <Bloque
                        titulo="Desventaja"
                        icon={ThumbsDown}
                        tone="red"
                        value={rivalActivo.DUELOS_SB_CONTRA}
                        editando={editando}
                        onChange={(v) => setCampo("DUELOS_SB_CONTRA", v)}
                        placeholder="Duelos a proteger..."
                        minHeight={130}
                      />
                    </div>
                  </div>
                  )}
                </div>)}
              </section>
              )}

              {/* ----------------------------------------------------- RIVAL */}
              {hayEnLectura("FORTALEZAS", "DEBILIDADES", "ESTRUCTURA_OF", "ESTRUCTURA_DEF") && (
              <section
                id="rival"
                className="mp-card scroll-mt-56 rounded-3xl border border-white/10 bg-white/[0.03] p-5 md:p-7"
              >
                <div className="mb-6 flex flex-wrap items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#C8A96B]/25 bg-[#C8A96B]/10 text-[#C8A96B]">
                    <Shield size={17} />
                  </span>

                  <div className="min-w-0">
                    <h2 className="truncate text-lg font-bold">
                      Análisis del rival

                      {rivalActivo.EQUIPO ? (
                        <span className="ml-2 font-normal text-white/40">
                          · {rivalActivo.EQUIPO}
                        </span>
                      ) : null}
                    </h2>

                    <p className="text-xs text-white/40">
                      Fortalezas, debilidades y estructuras de referencia
                    </p>
                  </div>

                  <Link
                    href={enlaceAnalisisRival(rivalActivo)}
                    className="
                      mp-no-print ml-auto flex shrink-0 items-center gap-2 rounded-xl
                      border border-[#C8A96B]/30 bg-[#C8A96B]/10 px-3.5 py-2
                      text-xs font-semibold text-[#E4C977] transition
                      hover:border-[#C8A96B] hover:bg-[#C8A96B]/20
                    "
                  >
                    <Binoculars size={14} />
                    Informe completo
                  </Link>
                </div>

                {/* items-start (29/10/2026): con una sola debilidad la caja se estiraba al alto de las fortalezas y dejaba un hueco. */}
                <div className="grid items-start gap-5 lg:grid-cols-2">
                  <Bloque
                    titulo="Fortalezas"
                    icon={ThumbsUp}
                    tone="green"
                    value={rivalActivo.FORTALEZAS}
                    editando={editando}
                    onChange={(v) => setCampo("FORTALEZAS", v)}
                    placeholder="Separa cada fortaleza con ; o un salto de línea"
                    minHeight={150}
                    separarPorPuntoYComa
                    vacio="Sin fortalezas escritas. Se añaden con «Editar informe»."
                  />

                  <Bloque
                    titulo="Debilidades"
                    icon={ThumbsDown}
                    tone="red"
                    value={rivalActivo.DEBILIDADES}
                    editando={editando}
                    onChange={(v) => setCampo("DEBILIDADES", v)}
                    placeholder="Separa cada debilidad con ; o un salto de línea"
                    minHeight={150}
                    separarPorPuntoYComa
                    vacio="Sin debilidades escritas. Se añaden con «Editar informe»."
                  />

                  <Bloque
                    titulo="Estructuras ofensivas"
                    icon={Sparkles}
                    tone="gold"
                    value={rivalActivo.ESTRUCTURA_OF}
                    editando={editando}
                    onChange={(v) => setCampo("ESTRUCTURA_OF", v)}
                    placeholder="1-4-3-3 en salida, 1-3-2-5 en campo contrario..."
                    minHeight={120}
                  />

                  <Bloque
                    titulo="Estructuras defensivas"
                    icon={Shield}
                    tone="blue"
                    value={rivalActivo.ESTRUCTURA_DEF}
                    editando={editando}
                    onChange={(v) => setCampo("ESTRUCTURA_DEF", v)}
                    placeholder="1-4-4-2 en bloque medio, 1-5-3-2 en repliegue..."
                    minHeight={120}
                  />
                </div>

                {/*
                  UN SOLO DIBUJO DE REFERENCIA (11/11/2026, jueces). Antes eran
                  tres avisos («Contraste con Scout Colectivo», «Contraste de
                  estructuras» y «Contraste con los datos»), y el de la posesión
                  leía mal: la posesión es nuestro plan y el juego directo, el
                  suyo; no se contradicen, y se quitó. Ahora una sola caja: el
                  dibujo de partida (BeSoccer, con su base), cómo se transforma en
                  cada fase (Scout Colectivo) y su balón parado (Wyscout), con la
                  fortaleza o debilidad escrita arriba que respalda o contradice.
                  Lo que el analista tiene que cotejar, sólo con su sesión.
                */}
                {contraste && !editando && (
                  <div className="mp-no-print mt-4 rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-2.5 text-[13px] leading-6 text-white/70">
                    {contraste.dibujo && (
                      <p>
                        {/* La misma cuenta que el campograma de /rivals (29/10/2026). */}
                        <b className="text-white/85">Dibujo de referencia: {contraste.dibujo.estructura.replace(/^1-/, "")}</b>
                        {" · "}sale en {contraste.dibujo.veces} de sus {contraste.dibujo.de} alineaciones (BeSoccer)
                        {contrasteEstructuras?.delColectivo.length
                          ? `; según «Cómo juega», se transforma en ${contrasteEstructuras.delColectivo.map((c) => `${c.dibujo.replace(/^1-/, "")} ${c.fase}`).join(", ")}`
                          : ""}
                        .
                        {dibujoPuesto && dibujoPuesto.replace(/^1-/, "") !== contraste.dibujo.estructura.replace(/^1-/, "") ? (
                          <>
                            {" "}
                            <b className="text-[#C8A96B]">En su ficha está puesto el {dibujoPuesto.replace(/^1-/, "")}</b>: es el que usan Ficha del rival, Duelos y la pizarra.
                          </>
                        ) : null}{" "}
                        <span className="text-white/45">Dibujos sin contar al portero.</span>
                      </p>
                    )}
                    {contraste.abp && (
                      <p className={contraste.dibujo ? "mt-1" : ""}>
                        <b className="text-white/85">Su balón parado (Wyscout)</b>
                        {" · "}
                        {contraste.abp.valor.toFixed(1).replace(".", ",")} % de sus remates
                        {contraste.abp.arriba != null && contraste.abp.abajo != null ? ` (${contraste.abp.arriba} de ${contraste.abp.abajo})` : ""}
                        {contraste.abp.percentil <= 3
                          ? `, el que menos de los ${contraste.abp.equipos}`
                          : contraste.abp.percentil >= 97
                            ? `, el que más de los ${contraste.abp.equipos}`
                            : contraste.abp.percentil >= 60
                              ? `, más que ${Math.round(contraste.abp.percentil / 10)} de cada 10 equipos`
                              : contraste.abp.percentil <= 40
                                ? `, menos que ${Math.max(1, Math.round((100 - contraste.abp.percentil) / 10))} de cada 10 equipos`
                                : ", en la media de la liga"}
                        {/* Contra lo escrito arriba (11/11/2026, fútbol y marketing): «ABP ofensivo» como fortaleza con la cifra en la media. */}
                        {/\bABP\b|bal[oó]n parado/i.test(String(rivalActivo.FORTALEZAS ?? ""))
                          ? contraste.abp.percentil >= 60
                            ? ": respalda el balón parado que figura en sus fortalezas"
                            : ": no respalda el balón parado que figura en sus fortalezas, que se lee como lectura de vídeo"
                          : ""}
                        .{" "}
                        <Link href={enlaceAbpRival(rivalActivo)} className="text-[#C8A96B] hover:underline">
                          Su balón parado entero →
                        </Link>
                      </p>
                    )}
                    {admin === true && contrasteEstructuras?.chocan && (
                      <p className="mt-1 text-[12px] text-amber-300/90">
                        Sólo lo ves tú, como analista · Este plan escribe {contrasteEstructuras.delPlan.map((d) => d.replace(/^1-/, "")).join(", ")} y «Cómo juega»{" "}
                        {contrasteEstructuras.delColectivo.map((c) => `${c.dibujo.replace(/^1-/, "")} ${c.fase}`).join(", ")}: conviene dejar un solo dibujo antes de la charla.
                      </p>
                    )}
                  </div>
                )}
              </section>
              )}

              {/* -------------------------------------------------- RECURSOS */}
              <section
                id="recursos"
                className="mp-card hidden scroll-mt-56 rounded-3xl border border-[#C8A96B]/20 bg-gradient-to-br from-[#C8A96B]/[0.08] to-[#111827] p-5 has-[[data-recursos-con-datos]]:block md:p-7"
              >
                <div className="mb-6 flex flex-wrap items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#C8A96B]/25 bg-[#C8A96B]/10 text-[#C8A96B]">
                    <Film size={17} />
                  </span>

                  <div className="min-w-0 flex-1">
                    <h2 className="text-lg font-bold text-[#C8A96B]">
                      HUDL &amp; Recursos
                    </h2>

                    <p className="text-xs text-white/40">
                      Vídeo y documentación de apoyo para la charla
                    </p>
                  </div>

                  {editando && (
                  <div className="flex items-center gap-2.5">
                    <div className="h-1.5 w-24 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-[#C8A96B] transition-all duration-500"
                        style={{ width: `${(recursosDisponibles / 4) * 100}%` }}
                      />
                    </div>

                    <span className="text-xs font-semibold text-white/60">
                      {recursosDisponibles}/4
                    </span>
                  </div>
                  )}
                </div>

                {/* Las columnas HUDL_* y DOC de la hoja se pintan dentro de la
                    misma lista; los vídeos y documentos nuevos —tantos como
                    hagan falta, con su nombre— van a Supabase. */}
                <RecursosRival
                  key={String(rivalActivo.ID ?? "")}
                  idRival={String(rivalActivo.ID ?? "")}
                  editando={editando}
                  fijos={recursosFijos}
                  onCampoFijo={setCampo}
                  onSubiendo={(si) => {
                    subiendoRecursos.current = si;
                  }}
                />
              </section>
            </div>
          )}
        </div>

        {/* BARRA FLOTANTE DE EDICIÓN (MÓVIL / TABLET) */}
        {editando && (
          <div className="mp-no-print fixed inset-x-0 bottom-0 z-40 flex items-center gap-3 border-t border-white/10 bg-[#0B0F14]/95 px-4 py-3 backdrop-blur-xl lg:hidden">
            <AutoSaveStatus
              estado={auto.status}
              guardadoEn={auto.lastSavedAt}
              onReintentar={() => void auto.flush()}
              className="flex-1"
            />

            <button
              type="button"
              onClick={deshacerCambios}
              disabled={guardando || !hayCambiosDeSesion}
              className="rounded-xl border border-white/15 px-4 py-2.5 text-sm text-white/70 disabled:opacity-40"
            >
              Deshacer
            </button>

            <button
              type="button"
              onClick={terminarEdicion}
              disabled={guardando}
              className="flex items-center gap-2 rounded-xl bg-[#C8A96B] px-4 py-2.5 text-sm font-semibold text-black disabled:opacity-40"
            >
              {guardando ? (
                <LoaderCircle size={15} className="animate-spin" />
              ) : (
                <Check size={15} />
              )}
              Hecho
            </button>
          </div>
        )}

        {/* Los porqués del boceto, plegados y sólo para el administrador. */}
        {rivalActivo && (
          <div className="px-4 pb-10 sm:px-6 lg:px-10">
            <PorQueDelBoceto key={`${String(rivalActivo.ID ?? "")}|${versionMotivos}`} idRival={String(rivalActivo.ID ?? "")} />
          </div>
        )}

        {avisoGuardado}
      </main>
    </div>
  );
}

/** El dato de cada idea de «Cómo le ganamos»: tres líneas y «ver más» (17/11/2026, ronda 20, marketing). */
/*
| 20/11/2026 (los tres jueces): entero, sin «…». Cortado a tres líneas se
| leía como texto roto; la tarjeta crece lo que haga falta. La fuente, que
| va entre paréntesis al final del dato, sale aparte en su línea.
*/
function BaseDeLaIdea({ texto }: { texto: string }) {
  const fuente = texto.match(/\s*\(([^()]*(?:Wyscout|Opta|BeSoccer|Hudl|analista|hoja)[^()]*)\)\.?\s*$/i);
  const dato = fuente ? texto.slice(0, fuente.index).trim() : texto;
  /*
  | 28/11/2026 (jueces de fútbol): la tarjeta de Manin ponía «Fuente: Wyscout» a
  | un xG que es de Opta (y lo dice el dato). Las fuentes que nombra el dato y
  | no están en la del final se añaden a la línea de la fuente.
  */
  const otras = fuente
    ? ["Opta", "Wyscout", "BeSoccer", "Hudl"].filter((f) => dato.toLowerCase().includes(f.toLowerCase()) && !fuente[1].toLowerCase().includes(f.toLowerCase()))
    : [];

  /* 17/12/2026 (estilo visual común): va dentro del ⓘ de la tarjeta; en spans, que un <p> no cabe en el globo. */
  return (
    <>
      <span className="block">
        <b className="font-semibold">Dato: </b>
        {dato}
      </span>
      {fuente && <span className="mt-1 block">{otras.length > 0 ? "Fuentes" : "Fuente"}: {fuente[1]}{otras.length > 0 ? ` · ${otras.join(" y ")}, donde lo dice el dato` : ""}</span>}
    </>
  );
}

/** La cifra que se ve en grande en cada idea (17/12/2026): la que se le da o, si no, la primera del dato. */
/** Qué es la cifra: la explícita, o lo que sigue a la cifra en su base hasta el primer paréntesis, punto y coma o dos puntos (≤ 70 caracteres). */
function unidadDeLaIdea(idea: { unidad?: string; base: string }, cifra: string) {
  if (idea.unidad) return idea.unidad;
  const numero = cifra.replace(/\s?%$/, "");
  const i = idea.base.indexOf(numero);
  if (i < 0) return "";
  const resto = idea.base.slice(i + numero.length).replace(/^\s*%/, (m) => m.trim());
  const corte = resto.split(/\s*[(;:)]|\.\s|\.$/)[0].trim();
  return corte.length <= 70 ? corte : `${corte.slice(0, 69)}…`;
}

function cifraDeLaIdea(idea: { cifra?: string; base: string }) {
  if (idea.cifra) return idea.cifra;
  return idea.base.match(/[−+]?\d+(?:,\d+)?(?:\s?%)?/)?.[0]?.replace(/\s?%$/, " %") ?? "";
}
