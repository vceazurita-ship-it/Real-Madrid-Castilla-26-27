"use client";

/**
 * DATA ANÁLISIS · lo que dicen los informes de Opta y Wyscout.
 *
 * La carpeta `public/data` la llena el cuerpo técnico cada semana: los informes
 * por equipo de Wyscout y las descargas de Opta. Hasta ahora eso eran treinta
 * hojas de cálculo en una carpeta, y una hoja de cálculo con ciento tres
 * columnas no contesta a ninguna pregunta: hay que hacerle la pregunta.
 *
 * La pantalla son tres preguntas, en el orden en que se hacen:
 *
 *   1. **¿Cómo vamos respecto a lo que somos?** El Castilla contra su propia
 *      historia, temporada a temporada y partido a partido.
 *   2. **¿Cómo vamos respecto a la liga?** El Castilla contra los otros veinte,
 *      esta temporada, en percentiles: el número solo no dice si 12,01 de PPDA
 *      es presionar mucho o poco.
 *   3. **¿Cómo es cada uno?** Todos contra todos, para ordenar la liga por
 *      cualquier métrica y cruzar dos a la vez.
 *
 * Y una cuarta, que es la que sólo puede contestar el dato de evento: **quién,
 * cuándo y tras cuánto tiempo** —el log de Opta va acción por acción, con su
 * jugador y su reloj—.
 *
 * Dentro de «Contra la liga» todo se reparte además por **fase de juego** —con
 * balón, sin balón y balón parado—, que es como se habla en la caseta y como se
 * reparte el entrenamiento. Cincuenta y siete barras seguidas no se leen.
 *
 * **Cada gráfico escribe lo que muestra** (`lib/data-analisis/lectura.ts'). Un
 * dibujo enseña una forma pero no dice qué hacer con ella, y un gráfico sin
 * frase debajo se lee de ocho maneras distintas en un cuerpo técnico de ocho.
 */

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  Award,
  BarChart3,
  Brain,
  CircleDot,
  ClipboardCheck,
  Clock,
  Compass,
  Database,
  Crosshair,
  Flag,
  Footprints,
  Goal,
  History,
  LayoutGrid,
  Loader2,
  Network,
  Palette,
  Percent,
  Radio,
  RefreshCw,
  Scale,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Swords,
  Table2,
  Target,
  Timer,
  User,
  Users,
} from "lucide-react";

import { Sidebar } from "@/components/ui/sidebar";
import { Conclusiones, Explicativo } from "@/components/ui/textos-analisis";
import { nombreEquipo } from "@/lib/equipos";
import { Pestanas, usePestanaUrl } from "@/components/analisis/Pestanas";
import { Topbar } from "@/components/ui/topbar";
import { FilaConFundido } from "@/components/ui/kit";
import { IndiceBloques } from "@/components/data/IndiceBloques";
import { recargaOpta } from "@/app/opta/_piezas/useOpta";
import { PanelResumen, SelectorArea, type ConclusionResumen } from "@/components/data/NavegacionData";
import { mismoClub } from "@/lib/rivals/mismoClub";
import { AbpHeader, Button, Notice, Panel } from "@/components/abp/ui";
import { olvidaCsv, traeJson } from "@/lib/hojaCsv";
import {
  BarraPercentil,
  BarrasEquipos,
  COMPARADO,
  Dispersion,
  Evolucion,
  LeyendaPercentil,
  MEJOR,
  ORO,
  PEOR,
  tinta,
  type FilaPercentil,
} from "@/components/data/graficas";
import { ConmutadorVista, Lamina, TituloConclusion, useVistaAnalisis } from "@/components/ui/VistaVisual";
import {
  Composicion,
  Distribucion,
  Enfrentado,
  Lectura,
  type ParEnfrentado,
  type Trozo,
} from "@/components/data/formas";
import {
  avisoDeMuestra,
  lecturaDeComposicion,
  lecturaDeDispersion,
  lecturaDeDistribucion,
  lecturaDeEnfrentado,
  lecturaDeEvolucion,
  lecturaDeGrupo,
  lecturaDeLiga,
} from "@/lib/data-analisis/lectura";
import {
  FASES,
  GRUPOS,
  METRICAS,
  METRICA_POR_KEY,
  aFavorYEnContra,
  CASOS_MINIMOS,
  baseEnGrupo,
  casosEnGrupo,
  formatea,
  mediana,
  percentil,
  temporadaDe,
  valorEnGrupo,
  valorEnPartido,
  type Fase,
  type Metrica,
  type ModoValor,
} from "@/lib/data-analisis/metricas";
import { BateriaDePreguntas } from "@/components/data/preguntas";
import { PanelAbpPropio } from "@/components/data/PanelAbpPropio";
import { PanelCampograma } from "@/components/data/PanelCampograma";
import { TramoOptaDelPartido } from "@/components/data/TramoOpta";
import { PendienteFuente } from "@/components/ui/PendienteFuente";
import { PanelPostPartido } from "@/components/data/PanelPostPartido";
import { esAreaOpta, PanelAreaOpta, type AreaOpta } from "@/components/data/AreasOpta";
import { SelloFuente } from "@/components/ui/SelloFuente";
import { PanelDestacados } from "@/components/data/PanelDestacados";
import { PanelEquipo } from "@/components/data/PanelEquipo";
import { ClasificacionJusta } from "@/components/data/ClasificacionJusta";
import { OcasionesConcedidas } from "@/components/data/OcasionesConcedidas";
import { AlturaOcasiones } from "@/components/data/AlturaOcasiones";
import { SalidaContraPresion } from "@/components/data/SalidaContraPresion";
import { PanelParecidos } from "@/components/data/PanelParecidos";
import { SelloJornada, useCalendarioCastilla } from "@/components/data/SelloJornada";
import { alcanceDeFechas, alcanceWyscout } from "@/lib/data-analisis/alcance";
import { PanelGolesAbp } from "@/components/data/PanelGolesAbp";
import { PanelAbpCategoria } from "@/components/data/PanelAbpCategoria";
import { PanelAbpOptaEquipos } from "@/components/data/PanelAbpOptaEquipos";
import { PanelIndividual } from "@/components/data/PanelIndividual";
import { PanelOnce } from "@/components/data/PanelOnce";
import { PanelTransferencia } from "@/components/data/PanelTransferencia";
import { puntosConOpta, rotuloDeEje, type Pregunta } from "@/lib/data-analisis/preguntas";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { DOCS_OPTA, type MetaOpta, type TablaOpta } from "@/lib/opta";
import type { Fuente } from "@/lib/fuentes";
import {
  DURACION_POSESION,
  METRICAS_OPTA,
  OPTA_POR_COLUMNA,
  ORIGEN_ESTRATEGIA,
  POSESION_POR_TRAMO,
  SOLO_LIGA,
  contraLaMedia,
  filasDe,
  porPartidoOpta,
  resumenOpta,
  valorOpta,
  type AmbitoOpta,
  type MetricaOpta,
} from "@/lib/data-analisis/opta";
import type {
  FilaJugador,
  FilaPartido,
  HistoricoOpta,
} from "@/lib/data-analisis/leer";
import {
  familiaDe,
  porFamilia,
  porJugador,
  porTramo,
  tiempoHastaElRobo,
  type PartidoEventos,
} from "@/lib/data-analisis/eventos";

/* 29/10/2026: una tarea con nombre por fase, no «una tarea de sin balón» (fútbol). */
const TAREA_POR_FASE: Record<string, string> = {
    con: "llevar a la semana una tarea de progresión y finalización por dentro, con superioridades en tres cuartos",
    sin: "llevar a la semana una tarea de defensa de líneas de pase en bloque medio",
    abp: "llevar a la semana una tarea de balón parado con rutina de ataque y marcas del córner defensivo",
    general: "llevar a la semana una tarea de partido reducido con el plan del próximo rival",
  };

/** Cómo se llama el Castilla en los informes de Wyscout. */

const NOSOTROS = "Real Madrid Castilla";

type Respuesta = {
  ok: boolean;
  partidos?: FilaPartido[];
  equipos?: string[];
  /** El «Search results» de Wyscout: una fila por jugador. */
  jugadores?: FilaJugador[];
  /** El agregado histórico que baja Opta: cien partidos, casa y fuera. */
  historico?: HistoricoOpta[];
  eventos?: PartidoEventos[];
  origen?: "carpeta" | "indice";
  fuentes?: {
    wyscout: string[];
    opta: string[];
    ignorados: string[];
    leidoEn: string;
  };
  error?: string;
};

type Area =
  | "post"
  | "resumen"
  | "equipo"
  | "parecidos"
  | "campo"
  | "historia"
  | "liga"
  | "todos"
  | "destacados"
  | "golesAbp"
  | "abpCategoria"
  | "abpOpta"
  | "eventos"
  | "individual"
  | "once"
  | "abp"
  | "transferencia"
  /* 10/11/2026 (fase 4): las que eran pestañas de /opta (components/data/AreasOpta.tsx). */
  | AreaOpta;

/** Las áreas donde tiene sentido ponerse al lado de otro equipo de la categoría. */
const AREAS_CON_EQUIPO: Area[] = ["campo", "liga", "todos", "destacados", "golesAbp"];

const AREAS: { key: Area; label: string; icono: typeof History; pregunta: string }[] = [
  /*
    POST DEL PARTIDO (10/11/2026): la puerta con la que se abre la sección.
    El último partido del Castilla —o el que se elija— con Opta y Wyscout
    juntos bajo un solo selector (components/data/PanelPostPartido.tsx).
    Se integra por pregunta, no por proveedor: la fuente va en un sello.
  */
  {
    key: "post",
    label: "Post del partido",
    icono: ClipboardCheck,
    pregunta: "¿Qué pasó en el partido y por qué?",
  },
  /*
    RESUMEN (02/11/2026): la puerta de la sección. Las claves de la jornada,
    cada una con el botón que lleva a donde se ve entera, y el mapa de todo
    lo que hay. Se abrió sin `?area=` hasta el 10/11/2026; ahora abre «Post
    del partido» y el resumen sigue a un toque (`?area=resumen`).
  */
  {
    key: "resumen",
    label: "Resumen",
    icono: Compass,
    pregunta: "¿Qué hay que saber de esta jornada y dónde se ve?",
  },
  /*
    UN EQUIPO DE UN VISTAZO (06/10/2026): cualquier equipo de la categoría,
    colectivo e individual, resumido en una pantalla. Va primero porque es la
    pregunta rápida —«¿qué equipo es éste?»— y abre con el próximo rival.
  */
  {
    key: "equipo",
    label: "Un equipo de un vistazo",
    icono: Shield,
    pregunta: "¿Qué equipo es éste: cómo le va, cómo juega y quién lo hace?",
  },
  /*
    PARECIDOS (16/10/2026): nuestros partidos y nuestras sesiones de la
    2026/27 agrupados por cómo se juegan y cómo se entrenan (la idea de
    Football Hacking, sólo con lo nuestro). lib/data-analisis/parecidos.ts.
  */
  {
    key: "parecidos",
    label: "Partidos y sesiones parecidos",
    /* 19/10/2026: llevaba el mismo escudo que «Un equipo de un vistazo» y
       los dos botones, uno al lado del otro, parecían el mismo. */
    icono: Network,
    pregunta: "¿Qué partidos jugamos igual y qué sesiones se parecen?",
  },
  /*
    El campograma abre la pantalla a propósito: es la forma en la que se mira
    un partido el lunes por la mañana —por momentos y sobre el campo— y no
    hace falta saber nada de métricas para leerlo. Las tablas vienen después.
  */
  {
    key: "campo",
    label: "Partido en el campo",
    icono: LayoutGrid,
    pregunta: "¿Qué pasó en cada momento, y es lo que solemos hacer?",
  },
  {
    key: "historia",
    label: "Nuestra historia",
    icono: History,
    pregunta: "¿Cómo vamos respecto a lo que somos?",
  },
  {
    key: "liga",
    label: "Contra la liga",
    icono: Scale,
    pregunta: "¿Cómo vamos respecto a los demás, esta temporada?",
  },
  {
    key: "todos",
    label: "Todos contra todos",
    icono: BarChart3,
    pregunta: "¿Cómo es cada equipo de la categoría?",
  },
  /*
    Ésta no añade dato: ordena el que ya hay. Va detrás de «todos contra
    todos» porque es la misma tabla leída al revés —en vez de elegir una
    métrica y ver quién manda, se pregunta quién se sale y en qué—.
  */
  {
    key: "destacados",
    label: "Los más destacados",
    icono: Award,
    pregunta: "¿Quién se sale de la categoría, y en qué?",
  },
  /*
    Los goles, que es lo que la fase de balón parado de «Contra la liga» no
    enseña: allí está cuánta estrategia se juega y cuánta acaba en remate;
    aquí, cuántos goles da y cuántos cuesta, de toda la liga y de nuestras
    temporadas. Córner y falta son estimación y la pantalla lo dice.
  */
  {
    key: "golesAbp",
    label: "Goles a balón parado",
    icono: Target,
    pregunta: "¿Cuántos goles hacemos y recibimos a balón parado, y de qué tipo?",
  },
  /*
    04/11/2026. Los goles a balón parado de la Primera RFEF acción a acción,
    con los eventos de Wyscout (public/data/abp-acciones-todas.json): aquí el
    tipo de cada gol es dato, no la estimación de «Goles a balón parado».
  */
  {
    key: "abpCategoria",
    label: "ABP de la categoría",
    icono: Crosshair,
    pregunta: "¿Cómo se marcan los goles a balón parado en la categoría?",
  },
  /*
    10/12/2026 (el analista: «la misma idea en la sección de ABP de Opta, en
    contra y a favor»). Goles, remates y xG a balón parado de cada equipo con
    Opta, en once visualizaciones plegables (components/abp/AbpEquipoAEquipo).
  */
  {
    key: "abpOpta",
    label: "Balón parado equipo a equipo",
    icono: Shield,
    pregunta: "¿Cuánto hace y cuánto concede cada equipo a balón parado, según Opta?",
  },
  {
    key: "eventos",
    label: "Acción por acción",
    icono: Timer,
    pregunta: "¿Quién, cuándo y tras cuánto tiempo?",
  },
  {
    key: "once",
    label: "El once",
    icono: Users,
    pregunta:
      "¿Cómo se ve este once según Wyscout, según Opta y según nosotros?",
  },
  {
    key: "individual",
    label: "Jugador a jugador",
    icono: User,
    pregunta: "¿Cómo va cada uno, dentro de la plantilla?",
  },
  /*
    Las dos últimas no vienen de la carpeta de datos: una la registra el
    cuerpo técnico acción por acción en las hojas de balón parado y la otra
    cruza los microciclos con los informes. Van al final porque son de otra
    naturaleza, y las dos lo avisan en cuanto se entra.
  */
  {
    key: "abp",
    label: "Nuestro balón parado",
    icono: Flag,
    pregunta: "¿Qué sacamos de lo que ensayamos? (registro propio)",
  },
  {
    key: "transferencia",
    label: "Entrenamiento y partido",
    icono: Brain,
    pregunta: "¿Lo que se entrena se ve el domingo?",
  },
  /*
    LAS QUE ERAN EL «ÁREA OPTA» (10/11/2026, fase 4). Cada pestaña de /opta
    es ahora un área del bloque que responde a su pregunta; el nombre dice lo
    que se ve, nunca el proveedor (la fuente va en el sello). Las que
    responden a la misma pregunta que otra van con ella como segunda lectura
    (`LECTURAS`) y no ocupan botón propio.
  */
  { key: "directo", label: "En directo", icono: Radio, pregunta: "¿Cómo va el partido que se está jugando?" },
  { key: "partidosJugados", label: "Partidos ya jugados", icono: History, pregunta: "¿Qué pasó en un partido que ya no está en directo, con todo lo que se veía en él?" },
  { key: "fases", label: "Red de pases, progresión y robos", icono: Footprints, pregunta: "¿Cómo nos asociamos, cuánto progresamos y dónde robamos y perdimos?" },
  { key: "colectivo", label: "Contra el grupo, por fases", icono: Scale, pregunta: "¿En qué puesto de nuestro grupo estamos en cada fase, y cómo ha ido partido a partido?" },
  { key: "evolucion", label: "Nuestra evolución jornada a jornada", icono: History, pregunta: "¿Cómo evoluciona cada métrica, jornada a jornada, contra nuestros rivales y la media?" },
  { key: "remates", label: "Nuestros remates", icono: Goal, pregunta: "¿Desde dónde rematamos y nos rematan, y con qué peligro?" },
  { key: "plantilla", label: "La plantilla por 90′", icono: User, pregunta: "¿Qué hace cada uno por 90 minutos, contra los de su puesto en la categoría?" },
  { key: "buscador", label: "Buscador de la categoría", icono: Search, pregunta: "¿Quién destaca en la categoría por puesto, edad y métrica?" },
  { key: "talento", label: "Talento y goles que valen", icono: Sparkles, pregunta: "¿Quién está en la zona élite, qué goles dan puntos y quién marca desde el banquillo?" },
  { key: "tablaLiga", label: "La liga en una tabla", icono: Table2, pregunta: "¿Cómo queda la liga en las métricas que se elijan, y cruzando dos?" },
  { key: "estilos", label: "Estilos de juego", icono: Palette, pregunta: "¿Quién aprieta y cuándo, y qué equipo domina, crea peligro o es sólido?" },
  { key: "evolucionLiga", label: "Un equipo jornada a jornada", icono: History, pregunta: "¿Cómo ha evolucionado este equipo, contra sus rivales y la media?" },
  { key: "rematesLiga", label: "Los remates de un equipo", icono: Goal, pregunta: "¿Desde dónde remata este equipo y desde dónde le rematan?" },
  { key: "partidoCategoria", label: "Cualquier partido", icono: Activity, pregunta: "¿Qué pasó en cualquier partido de la categoría, tramo a tramo?" },
  { key: "huella", label: "Huella táctica de la liga", icono: Palette, pregunta: "¿Dónde toca cada equipo más y menos balón que la media de la liga?" },
  { key: "radiografia", label: "Radiografía y comparativa", icono: Sparkles, pregunta: "¿Cómo es un jugador frente a los de su puesto, y quién gana entre dos?" },
  { key: "penaltis", label: "Penaltis", icono: CircleDot, pregunta: "¿Dónde se tiran los penaltis, quién los mete y quién los para?" },
  /* 07/12/2026: posesión por zona y secuencias de pase, de cualquier equipo y con los partidos que se elijan (components/data/PosesionSecuencias.tsx). */
  { key: "posesion", label: "Posesión por zonas", icono: LayoutGrid, pregunta: "¿Dónde tiene el balón un equipo y cómo son sus posesiones, zona a zona?" },
  /* 14/12/2026 (el analista): acciones por fase y en qué terminan, de los equipos de la liga (components/data/FasesLiga.tsx). */
  { key: "fasesLiga", label: "Acciones por fase", icono: Activity, pregunta: "¿Cuántas acciones tiene cada equipo en cada fase del juego y en qué terminan?" },
];

/*
|--------------------------------------------------------------------------
| LAS ÁREAS, EN CUATRO BLOQUES (14/10/2026)
|--------------------------------------------------------------------------
|
| Trece botones en fila obligaban a leerlos todos para encontrar uno. Ahora
| se elige primero el bloque (equipo, jugadores, balón parado, entrenamiento)
| y dentro, el área. El bloque no se guarda aparte: es el del área elegida, y
| así `?area=` de las alertas de la portada sigue abriendo donde promete.
*/
/*
| SEIS BLOQUES (02/11/2026). «Equipo» llevaba siete áreas que mezclaban dos
| preguntas: cómo vamos NOSOTROS (campo, liga, historia, parecidos) y cómo es
| CUALQUIER equipo de la categoría (un vistazo, todos contra todos, los más
| destacados). Se separan en «Nuestro equipo» y «Rival y categoría», y delante
| va el resumen. Las claves de área son las mismas.
*/
/*
| UNA SOLA ÁREA DE DATOS (10/11/2026, fase 4). Había dos por proveedor —ésta,
| con Wyscout, y /opta con doce pestañas—; ahora es ésta sola, por pregunta.
| Cada bloque lleva cinco botones como mucho: lo que respondía a la misma
| pregunta en las dos se ha juntado en un botón con dos (o tres) lecturas
| (`LECTURAS`); la primera es la que se abre. /opta?pestana= lleva aquí
| (app/opta/page.tsx).
*/
type Bloque = "post" | "resumen" | "nosotros" | "jugadores" | "rival" | "balonParado" | "entrenamiento";

const BLOQUES: {
  clave: Bloque;
  label: string;
  icono: typeof History;
  areas: Area[];
  /** Una pantalla de fuera que es parte natural del bloque. */
  enlace?: { href: string; label: string };
}[] = [
  { clave: "post", label: "El partido", icono: ClipboardCheck, areas: ["post", "directo", "partidosJugados"] },
  { clave: "resumen", label: "Resumen", icono: Compass, areas: ["resumen"] },
  /* 07/12/2026 (jueces, 2.ª ronda): «Posesión por zonas» es un área propia del bloque (antes, lectura de «Partido en el campo»: salía dos veces seguida en las pestañas). */
  { clave: "nosotros", label: "Nuestro equipo", icono: Shield, areas: ["campo", "posesion", "liga", "historia", "remates", "parecidos"] },
  { clave: "jugadores", label: "Jugadores", icono: Users, areas: ["individual", "once", "eventos", "buscador", "talento"] },
  {
    clave: "rival",
    label: "Rival y categoría",
    icono: Swords,
    areas: ["equipo", "todos", "destacados", "estilos", "partidoCategoria"],
    enlace: { href: "/scout-rival-collective", label: "Datos del rival en Cómo juega" },
  },
  { clave: "balonParado", label: "Balón parado", icono: Flag, areas: ["golesAbp", "abpCategoria", "abpOpta", "abp", "penaltis"] },
  {
    clave: "entrenamiento",
    label: "Entreno e identidad",
    icono: Brain,
    areas: ["transferencia"],
    enlace: { href: "/identidad-campo", label: "Identidad en el campo" },
  },
];

/* Las áreas que se miran con los filtros de la liga (temporada, competición, sistema, por partido o total). */
const AREAS_SIN_FILTROS_LIGA: Area[] = ["post", "resumen", "eventos", "abp", "abpCategoria", "abpOpta", "individual", "transferencia", "parecidos"];

/* Las que pintan percentiles: llevan la leyenda de la escala en la cabecera. */
const AREAS_CON_PERCENTIL: Area[] = ["resumen", "liga", "equipo", "todos", "destacados", "individual", "once"];

const CLAVES_AREA = AREAS.map((a) => a.key);

/*
| LAS LECTURAS (10/11/2026, fase 4): un botón, varias maneras de leer la misma
| pregunta. La clave es el área del botón; la lista, en orden, sus lecturas
| (la primera es la que se abre al pulsar el botón). Manda la fuente que
| manda en esa magnitud (lib/fuentes.ts): en lo colectivo contra la liga, la
| descarga de la categoría; en el perfil del jugador, la de la carpeta.
*/
const LECTURAS: Partial<Record<Area, { area: Area; label: string }[]>> = {
  campo: [
    { area: "campo", label: "Por momentos" },
    { area: "fases", label: "Pase a pase" },
  ],
  liga: [
    { area: "colectivo", label: "Lo esencial por fase" },
    { area: "liga", label: "Métrica a métrica" },
  ],
  historia: [
    { area: "historia", label: "Temporada a temporada" },
    { area: "evolucion", label: "Jornada a jornada" },
  ],
  individual: [
    { area: "individual", label: "Dentro de la plantilla" },
    { area: "plantilla", label: "Por 90′ y contra su puesto" },
  ],
  equipo: [
    { area: "equipo", label: "De un vistazo" },
    { area: "evolucionLiga", label: "Jornada a jornada" },
    { area: "rematesLiga", label: "Sus remates" },
  ],
  /* 14/11/2026: segundas lecturas nuevas (F. Sosa). */
  estilos: [
    { area: "estilos", label: "Estilos de juego" },
    { area: "huella", label: "Huella táctica" },
    { area: "fasesLiga", label: "Acciones por fase" },
  ],
  talento: [
    { area: "talento", label: "Talento y goles" },
    { area: "radiografia", label: "Radiografía y comparativa" },
  ],
  todos: [
    { area: "tablaLiga", label: "Tabla de toda la liga" },
    { area: "todos", label: "Una métrica, ordenada" },
  ],
};

/** El área del botón al que pertenece (la misma, si no es una lectura de otra). */
const cabezaDe = (area: Area): Area =>
  (Object.entries(LECTURAS) as [Area, { area: Area }[]][]).find(([, ls]) => ls.some((l) => l.area === area))?.[0] ?? area;

/** Lo que se abre al pulsar el botón de un área: su primera lectura. */
const entradaDe = (area: Area): Area => LECTURAS[area]?.[0]?.area ?? area;

const bloqueDe = (area: Area) => BLOQUES.find((g) => g.areas.includes(cabezaDe(area))) ?? BLOQUES[0];

/* Para el mapa del resumen, el buscador y el desplegable: cada lectura, también, con su nombre. */
const BLOQUES_NAV = BLOQUES.map((b) => ({ ...b, areas: b.areas.flatMap((a) => LECTURAS[a]?.map((l) => l.area) ?? [a]) }));

/** «06/09 · vs Teruel (2-1)», que es como se pide un partido de viva voz. */
function etiquetaDePartido(fila: FilaPartido) {
  const [, mes, dia] = fila.fecha.split("-");

  const donde = fila.partido.startsWith(fila.equipo) ? "vs" : "en";

  return `${dia}/${mes} · ${donde} ${nombreEquipo(fila.rival)} (${fila.golesFavor}-${fila.golesContra})`;
}

export default function DataAnalisisPage() {
  /*
  | VISUAL / DETALLE en «Contra la liga» (16/11/2026, petición del analista: «de
  | primeras debe ser mucho más visual»). Visual: las conclusiones, los gráficos
  | de la fase, el cara a cara y los extremos (lo mejor y lo peor del Castilla
  | en la fase, en barras de percentil). Detalle: lo de siempre, con la lista
  | entera métrica a métrica.
  */
  const [vistaLiga, setVistaLiga] = useVistaAnalisis("data-analisis-liga");
  const ligaVisual = vistaLiga === "visual";
  const [datos, setDatos] = useState<Respuesta | null>(null);
  const [cargando, setCargando] = useState(true);
  const [intento, setIntento] = useState(0);

  /*
  | Con qué área se abre.
  |
  | Normalmente «Contra la liga», que es la pregunta más frecuente. Pero las
  | alertas de la portada enlazan aquí con `?area=` —«mira esto en jugador a
  | jugador»— y llegar a otra pantalla distinta de la que te han prometido es
  | la manera más rápida de que nadie vuelva a pulsar una alerta.
  |
  | Se lee **una sola vez, al montar** (`useState` con función), no en un
  | efecto: cambiar de área después con un efecto sería pisarle la elección al
  | que ya está navegando, y es lo que prohíbe `react-hooks/set-state-in-effect`.
  |
  | 19/10/2026: y ahora se escribe también al cambiar (`usePestanaUrl`, lo mismo
  | que en Análisis de goles). Antes, recargar o volver atrás desde otra
  | pantalla devolvía siempre a «Contra la liga», y un enlace copiado no
  | llevaba al área que se estaba mirando.
  */
  /* 02/11/2026: sin `?area=` se abre el resumen; los enlaces con área siguen igual.
     10/11/2026: sin `?area=` se abre «Post del partido» (también `?area=post`). */
  const [area, setArea] = usePestanaUrl<Area>("area", CLAVES_AREA, "post");

  /* La fase que se está mirando dentro de «Contra la liga». */
  const [fase, setFase] = useState<Fase>("con");

  /* El partido del log de eventos: «fecha|rival», o todos juntos. */
  const [elLog, setElLog] = useState<string>("todos");

  useEffect(() => {
    let vivo = true;

    void (async () => {
      try {
        /*
        | Por `traeJson`: la respuesta queda en el aparato y la pantalla abre
        | al momento con lo de la última vez. «Actualizar datos» (`intento`)
        | salta la copia y además pide al servidor que vuelva a leer los
        | ficheros (`?refrescar=1`), que es lo que el botón promete. Como esa
        | URL es otra, se tira también la copia de la normal: si no, la próxima
        | visita abriría con lo de antes de releer.
        */
        if (intento) olvidaCsv("/api/data-analisis");

        const pide = traeJson<Respuesta>(
          `/api/data-analisis${intento ? "?refrescar=1" : ""}`,
          { forzar: intento > 0 },
        );

        /*
        | Tiempo máximo: si el servidor no contesta en 25 s no se deja el
        | indicador de carga eterno. Se dice qué pasa y se ofrece «Releer la
        | carpeta»; si la respuesta llega tarde, entra igualmente.
        */
        const TARDA = Symbol("tarda");
        const primero = await Promise.race([
          pide,
          new Promise<typeof TARDA>((ok) => setTimeout(() => ok(TARDA), 25000)),
        ]);

        if (!vivo) return;

        if (primero === TARDA) {
          setDatos({ ok: false, error: "La carpeta de datos tarda más de lo normal en abrirse. Pulsa «Actualizar datos» para volver a intentarlo; si llega la lectura que sigue en marcha, los informes aparecerán solos." });
          setCargando(false);

          const r = await pide;

          if (vivo) setDatos(r);

          return;
        }

        setDatos(primero);
        setCargando(false);
      } catch (error) {
        if (!vivo) return;

        console.error("[data-analisis]", error);

        setDatos({ ok: false, error: "No se ha podido leer la carpeta." });
        setCargando(false);
      }
    })();

    return () => {
      vivo = false;
    };
  }, [intento]);

  /*
  | 28/11/2026 (estilo, análisis y marketing): si la carpeta de Wyscout no
  | llega, se vuelve a pedir sola en segundo plano (hasta dos veces, a los
  | 20 s) sin quitar lo que ya se ve; el estado va en la cabecera, junto a
  | «Actualizar datos», y no en la zona de lectura.
  */
  const [reintentosSolos, setReintentosSolos] = useState(0);
  useEffect(() => {
    if (cargando || !datos || datos.ok || reintentosSolos >= 2) return;
    const reloj = window.setTimeout(() => {
      setReintentosSolos((n) => n + 1);
      setIntento((n) => n + 1);
    }, 20_000);
    return () => window.clearTimeout(reloj);
  }, [cargando, datos, reintentosSolos]);

  const partidos = useMemo(() => datos?.partidos ?? [], [datos]);

  /* --------------------------- TEMPORADAS -------------------------- */

  const temporadas = useMemo(
    () =>
      [...new Set(partidos.map((p) => temporadaDe(p.fecha)))]
        .filter(Boolean)
        .sort()
        .reverse(),
    [partidos],
  );

  const actual = temporadas[0] ?? "";

  const [temporada, setTemporada] = useState("");

  const laQueMando = temporada || actual;

  /*
  | PROMEDIO O TOTAL.
  |
  | Las dos preguntas son distintas y las dos se hacen: «¿cuántos córners
  | sacamos por partido?» compara equipos con distinto número de partidos
  | jugados; «¿cuántos llevamos?» es lo que se cuenta en una reunión. Hasta
  | ahora sólo se podía contestar la primera.
  |
  | Obedecen **sólo las métricas de conteo** (`acumulable` en `metricas.ts`):
  | un porcentaje, un cociente o un PPDA se promedian siempre, se pida lo que
  | se pida, porque su suma no significa nada. Por eso el rótulo de al lado
  | avisa de que en total no cambian todas.
  */
  const [modo, setModo] = useState<ModoValor>("promedio");

  /*
  | QUÉ PARTIDOS ENTRAN: la competición y el sistema.
  |
  | Los dos salen de columnas que Wyscout sí trae y que hasta ahora no se
  | usaban: `competicion` («Spain. Primera Division RFEF», «Copa del Rey»…) y
  | `esquema` («4-2-3-1 (100.0%)»). Mezclar la Copa con la liga, o comparar un
  | equipo consigo mismo jugando con dos sistemas distintos, promedia cosas
  | que no se parecen.
  |
  | Vacío es «todas», que es como estaba hasta hoy.
  */
  const [competicion, setCompeticion] = useState("");
  const [sistema, setSistema] = useState("");
  /* En el móvil, los filtros secundarios se pliegan (07/11/2026); el que
     está puesto se queda siempre a la vista. */
  const [masFiltros, setMasFiltros] = useState(false);
  /*
  | 07/12/2026 (jueces, 2.ª ronda, marketing): en «Partido en el campo» la
  | primera pantalla eran selectores. Ahí temporada, competición, comparar con
  | y sistema van plegados tras «Filtros», en todos los anchos (lo que tenga
  | algo elegido sigue a la vista).
  */
  const filtrosEnBoton = area === "campo";
  const plegable = masFiltros ? "flex" : filtrosEnBoton ? "hidden" : "flex max-sm:hidden";

  /*
  | UN SOLO PARTIDO, cuando se quiere mirar una jornada y no la temporada.
  |
  | Filtra **sólo nuestras filas**, nunca las de la categoría: la gracia de
  | mirar un partido es ver dónde quedó ESE partido contra el listón de la liga
  | entera. Recortando también el listón, el percentil se compararía contra sí
  | mismo y saldría siempre el 50.
  |
  | La clave es `fecha|partido` y no el rótulo: dos enfrentamientos del mismo
  | par en la temporada comparten nombre.
  */
  const [partidoElegido, setPartidoElegido] = useState("");

  /* ------------------------ LO QUE SE MIRA ------------------------- */

  const deLaTemporada = useMemo(
    () => partidos.filter((p) => temporadaDe(p.fecha) === laQueMando),
    [partidos, laQueMando],
  );

  /** Las competiciones y los sistemas que hay en esa temporada. */
  const competiciones = useMemo(
    () =>
      [...new Set(deLaTemporada.map((p) => p.competicion).filter(Boolean))].sort(
        (a, b) => a.localeCompare(b, "es"),
      ),
    [deLaTemporada],
  );

  /** «4-2-3-1 (100.0%)» → «4-2-3-1»: el porcentaje es de ese partido. */
  const sistemaDe = (fila: FilaPartido) =>
    (fila.esquema || "").replace(/\s*\(.*\)\s*$/, "").trim();

  const sistemas = useMemo(
    () =>
      [...new Set(deLaTemporada.map(sistemaDe).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b, "es"),
      ),
    [deLaTemporada],
  );

  /*
  | LOS FILTROS VIVOS.
  |
  | Lo elegido sobrevive al cambiar de temporada, y la otra temporada puede no
  | tener esa competición o ese sistema. Como el desplegable sólo se pinta con
  | más de una opción, quedaba un filtro puesto que no se veía ni se podía
  | quitar, y la pantalla entera se quedaba vacía. Un valor que no existe en la
  | temporada mirada se lee como «todas».
  */
  const compViva = competiciones.includes(competicion) ? competicion : "";
  const sistemaVivo = sistemas.includes(sistema) ? sistema : "";

  const deLaLiga = useMemo(
    () =>
      deLaTemporada.filter(
        (p) =>
          (!compViva || p.competicion === compViva) &&
          (!sistemaVivo || sistemaDe(p) === sistemaVivo),
      ),
    [compViva, deLaTemporada, sistemaVivo],
  );

  const equiposLiga = useMemo(
    () =>
      [...new Set(deLaLiga.map((p) => p.equipo))].sort((a, b) =>
        a.localeCompare(b, "es"),
      ),
    [deLaLiga],
  );

  /** Nuestros partidos de ese filtro, del más reciente al más antiguo. */
  const nuestrosPartidos = useMemo(
    () =>
      deLaLiga
        .filter((p) => p.equipo === NOSOTROS)
        .slice()
        .sort((a, b) => b.fecha.localeCompare(a.fecha)),
    [deLaLiga],
  );

  const nuestros = useMemo(() => {
    if (!partidoElegido) return nuestrosPartidos;

    const uno = nuestrosPartidos.filter(
      (p) => p.fecha + "|" + p.partido === partidoElegido,
    );

    /* Si el partido elegido ya no está en el filtro —se cambió de competición
       o de sistema— se enseña la temporada entera en vez de nada. */
    return uno.length > 0 ? uno : nuestrosPartidos;
  }, [nuestrosPartidos, partidoElegido]);

  /*
  | Las filas de quien nos jugó: hacen falta para las cifras «en contra».
  |
  | **De NUESTROS partidos, no de los suyos.** Con el filtro de sistema puesto,
  | `deLaLiga` se queda con las filas cuyo dibujo es ése: las nuestras son los
  | partidos en los que jugamos con 4-2-3-1 y las del rival, los partidos en
  | los que el rival jugó con 4-2-3-1 —dos conjuntos distintos—. El campograma
  | los pinta emparejados, así que el «en contra» salía de partidos que no eran
  | los mismos. Con el filtro de competición no se nota porque es simétrico.
  */
  /*
  | 07/12/2026 (jueces): «Partido en el campo» (el único que las usaba) elige
  | el partido en su propio «Qué se mira» y su media es la de la temporada
  | entera, así que va con todos nuestros partidos del filtro (no con el
  | «Partido» de arriba, que ahí ya no sale) y con sus filas «en contra». Lo
  | elegido arriba en otra área abre el campo en ese partido.
  */
  const contraNosotrosTemporada = useMemo(() => {
    const mios = new Set(nuestrosPartidos.map((p) => `${p.fecha}|${p.partido}`));

    return deLaTemporada.filter(
      (p) => p.rival === NOSOTROS && mios.has(`${p.fecha}|${p.partido}`),
    );
  }, [deLaTemporada, nuestrosPartidos]);

  const campoInicial = useMemo(() => {
    const uno = nuestrosPartidos.find((p) => p.fecha + "|" + p.partido === partidoElegido);
    return uno ? `${uno.fecha}|${uno.rival}` : "";
  }, [nuestrosPartidos, partidoElegido]);

  /*
  | 07/12/2026 (jueces, fútbol): «Comparar con» listaba Valencia, Girona o
  | Elche (pretemporada, Copa) con «Primera RFEF» al lado. Sólo los equipos de
  | la competición elegida; con «Todas», los de nuestra liga (la competición
  | en la que más partidos tenemos).
  */
  const competicionLiga = useMemo(() => {
    const cuenta = new Map<string, number>();
    for (const p of deLaTemporada) if (p.equipo === NOSOTROS && p.competicion) cuenta.set(p.competicion, (cuenta.get(p.competicion) ?? 0) + 1);
    return [...cuenta.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
  }, [deLaTemporada]);

  const equiposComparables = useMemo(() => {
    if (compViva || !competicionLiga) return equiposLiga;
    const deLaComp = new Set(deLaLiga.filter((p) => p.competicion === competicionLiga).map((p) => p.equipo));
    const suyos = equiposLiga.filter((e) => deLaComp.has(e));
    return suyos.length > 1 ? suyos : equiposLiga;
  }, [compViva, competicionLiga, deLaLiga, equiposLiga]);

  /*
  | COMPARAR CON OTRO EQUIPO
  |
  | Un solo mando arriba para todas las áreas de equipo: se elige a quién se
  | quiere tener al lado y cada gráfico lo pinta en azul junto al Castilla en
  | oro. Si el equipo no tiene informes con el filtro puesto —otra temporada,
  | otra competición—, se apaga solo en vez de enseñar nada.
  */
  const [comparado, setComparado] = useState("");

  const otroEquipo =
    comparado && comparado !== NOSOTROS && equiposLiga.includes(comparado)
      ? comparado
      : "";

  /*
  | Las filas «en contra» de cualquier equipo, con la misma regla que
  | `contraNosotrosTemporada`: se sacan de la temporada entera emparejando por
  | `fecha|partido` con SUS filas ya filtradas. Tomarlas de `deLaLiga` con el
  | filtro de sistema puesto daba los partidos en los que el RIVAL jugó con
  | ese dibujo, que no son los mismos.
  */
  const contraDe = useCallback(
    (equipo: string, suyos: FilaPartido[]) => {
      const claves = new Set(suyos.map((p) => `${p.fecha}|${p.partido}`));

      return deLaTemporada.filter(
        (p) => p.rival === equipo && claves.has(`${p.fecha}|${p.partido}`),
      );
    },
    [deLaTemporada],
  );

  const otroCampo = useMemo(() => {
    if (!otroEquipo) return null;

    const suyos = deLaLiga.filter((p) => p.equipo === otroEquipo);

    return { nombre: otroEquipo, suyos, contra: contraDe(otroEquipo, suyos) };
  }, [contraDe, deLaLiga, otroEquipo]);

  /* --------------------------- PERCENTILES ------------------------- */

  /* Las filas de percentil de un grupo de partidos contra toda la liga. */
  const percentilesDe = useCallback(
    (filas: FilaPartido[], modoFilas: ModoValor = modo): FilaPercentil[] => {
    if (equiposLiga.length < 3 || filas.length === 0) return [];

    const porEquipo = new Map(
      equiposLiga.map((e) => [e, deLaLiga.filter((p) => p.equipo === e)]),
    );

    return METRICAS.map((met) => {
      const valores = equiposLiga
        .map((e) => valorEnGrupo(met, porEquipo.get(e) ?? [], modoFilas))
        .filter((v): v is number => v !== null);

      const mio = valorEnGrupo(met, filas, modoFilas);

      const orden = [...valores].sort((a, b) =>
        met.mejorAlto === false ? a - b : b - a,
      );

      return {
        key: met.key,
        nombre: met.nombre,
        unidad: met.unidad,
        mejorAlto: met.mejorAlto,
        valor: mio,
        mediana: mediana(valores),
        percentil: mio === null ? null : percentil(mio, valores, met.mejorAlto),
        puesto:
          mio === null ? null : orden.findIndex((v) => v === mio) + 1 || null,
        deCuantos: valores.length,
        comoLeer: met.comoLeer,
        base: baseEnGrupo(met, filas),
        casos: casosEnGrupo(met, filas),
      };
    });
    },
    [deLaLiga, equiposLiga, modo],
  );

  /*
  | Con UN partido elegido, el total de ese partido contra el total de
  | temporada de cada equipo no es comparable: saldría siempre el último. Un
  | partido suelto sólo se puede poner contra el promedio por partido de la
  | liga, así que ahí se manda «promedio» pida lo que pida el conmutador.
  */
  const unPartidoElegido =
    Boolean(partidoElegido) &&
    nuestros.length === 1 &&
    nuestros[0].fecha + "|" + nuestros[0].partido === partidoElegido;

  const percentiles = useMemo(
    () => percentilesDe(nuestros, unPartidoElegido ? "promedio" : modo),
    [modo, nuestros, percentilesDe, unPartidoElegido],
  );

  const percentilesOtro = useMemo(
    () => (otroCampo ? percentilesDe(otroCampo.suyos) : []),
    [otroCampo, percentilesDe],
  );

  /*
  | Tres conclusiones del Castilla antes de las barras (24/10/2026): lo más
  | fuerte, lo más flojo y qué se hace. Sólo con las métricas que tienen mejor
  | y peor y casos de sobra: un porcentaje de cinco contraataques no manda.
  */
  /*
  | 30/10/2026: sólo con las métricas de la pestaña abierta. Con «Con balón»
  | a la vista, el titular hablaba de Recuperaciones (Sin balón), que no
  | salía en pantalla (fútbol, análisis y marketing).
  */
  const conclusionesCastilla = useMemo(() => {
    const utiles = percentiles
      .map((fila) => ({ fila, met: METRICA_POR_KEY.get(fila.key) }))
      .filter(
        (x): x is { fila: FilaPercentil; met: Metrica } =>
          Boolean(x.met) &&
          x.met!.fase === fase &&
          x.met!.mejorAlto !== null &&
          x.fila.percentil !== null &&
          !(x.fila.casos != null && x.fila.casos < CASOS_MINIMOS),
      )
      .sort((a, b) => (b.fila.percentil as number) - (a.fila.percentil as number));

    if (utiles.length < 4) return [];

    const arriba = utiles[0];
    const abajo = utiles[utiles.length - 1];

    /* Un decimal cuando la cifra pasa de 10 (26,63 -> 26,6). 29/10/2026: también en
       las de unidad «entero», que aquí son medias por partido: salía «25 frente a
       16,9» (o 17) y debe leerse «25,0 frente a 16,9». */
    const cifra = (v: number | null, u: Parameters<typeof formatea>[1]) =>
      v !== null && Number.isFinite(v) && (Math.abs(v) >= 10 || u === "entero") && u !== "porcentaje" && u !== "minutos"
        ? v.toLocaleString("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 })
        : formatea(v, u);

    const dice = (x: { fila: FilaPercentil; met: Metrica }) =>
      `${x.fila.nombre}: ${cifra(x.fila.valor, x.fila.unidad)} frente a ${cifra(x.fila.mediana, x.fila.unidad)} de mediana de la liga${x.fila.puesto ? `, ${x.fila.puesto}º de ${x.fila.deCuantos}` : ""}`;

    return [
      (arriba.fila.percentil as number) >= 60 ? `Lo más fuerte, ${dice(arriba)}.` : null,
      (abajo.fila.percentil as number) <= 40 ? `Lo más flojo, ${dice(abajo)}.` : null,
      (abajo.fila.percentil as number) <= 40
        ? `Qué hacemos: ${TAREA_POR_FASE[abajo.met.fase] ?? "una tarea de juego"}; criterio de éxito, ${abajo.fila.nombre.toLowerCase()} por partido por encima de la mediana de la liga en el próximo partido.`
        : null,
    ];
  }, [fase, percentiles]);

  const avisoMuestra = useMemo(
    () => avisoDeMuestra(nuestros.length),
    [nuestros.length],
  );

  /* -------------------- MÉTRICA ELEGIDA (áreas 3) ------------------ */

  const [metricaX, setMetricaX] = useState("cuotaProgresivos");
  const [metricaY, setMetricaY] = useState("xg");
  const [metricaTabla, setMetricaTabla] = useState("xg");

  /*
  | LA PREGUNTA Y LOS DOS EJES
  |
  | El par de métricas es **uno solo**, y se llega a él por dos caminos: la
  | batería de preguntas de la izquierda o los dos selectores de la derecha.
  | Por eso el estado vive aquí arriba y no dentro de ninguno de los dos
  | bloques. `contra` marca el eje cuyo valor es el del rival —«¿cuántos
  | córners concedemos?» no es una columna, es la fila del contrario—, y tocar
  | un selector a mano apaga la pregunta: lo que se está viendo ya no es lo que
  | ella preguntaba.
  */
  const [contraX, setContraX] = useState(false);
  const [contraY, setContraY] = useState(false);
  const [pregunta, setPregunta] = useState<string | null>(null);

  const eligePregunta = useCallback((p: Pregunta) => {
    setMetricaX(p.x);
    setMetricaY(p.y);
    setContraX(Boolean(p.contraX));
    setContraY(Boolean(p.contraY));
    setPregunta(p.key);
  }, []);

  const cambiaX = useCallback((key: string) => {
    setMetricaX(key);
    setContraX(false);
    setPregunta(null);
  }, []);

  const cambiaY = useCallback((key: string) => {
    setMetricaY(key);
    setContraY(false);
    setPregunta(null);
  }, []);

  const filasEquipos = useMemo(() => {
    const met = METRICA_POR_KEY.get(metricaTabla);

    if (!met) return [];

    return equiposLiga.map((equipo) => ({
      equipo,
      valor: valorEnGrupo(met, deLaLiga.filter((p) => p.equipo === equipo), modo),
    }));
  }, [deLaLiga, equiposLiga, metricaTabla, modo]);

  /* La base de «Todos contra todos» (07/11/2026): fuente, equipos y partidos
     de cada uno, para el pie de los dos gráficos y la lectura del cruce. */
  const baseLiga = useMemo(() => {
    const porEquipo = new Map<string, number>();
    for (const p of deLaLiga) porEquipo.set(p.equipo, (porEquipo.get(p.equipo) ?? 0) + 1);
    const ns = [...porEquipo.values()];
    if (!ns.length) return null;
    const min = Math.min(...ns);
    const max = Math.max(...ns);
    return {
      equipos: ns.length,
      min,
      max,
      partidos: min === max ? `${max} ${max === 1 ? "partido" : "partidos"}` : `${min} a ${max} partidos`,
    };
  }, [deLaLiga]);

  /* Fuente principal (10/11/2026): en la temporada en curso y por partido,
     xG, remates y PPDA de cada equipo salen de Opta (lib/fuentes.ts); lo
     demás, de Wyscout. Son documentos ligeros que el Post ya trae. */
  const { docs: optaLigero } = useDocsOpta<[MetaOpta, TablaOpta, TablaOpta]>(DOCS_OPTA.meta, DOCS_OPTA.equipos, DOCS_OPTA.partidos);
  const tablasOpta = useMemo(
    () => (optaLigero[1] && optaLigero[2] ? { meta: optaLigero[0], equipos: optaLigero[1], partidos: optaLigero[2] } : null),
    [optaLigero],
  );

  const puntosWyscout = useMemo(() => {
    const mx = METRICA_POR_KEY.get(metricaX);
    const my = METRICA_POR_KEY.get(metricaY);

    if (!mx || !my) return [];

    return equiposLiga
      .map((equipo) => {
        /* Las suyas y, para las preguntas de «en contra», las de quien le
           jugó: el informe trae las dos filas de cada partido. */
        const suyos = deLaLiga.filter((p) => p.equipo === equipo);
        const rivales = contraDe(equipo, suyos);

        const x = valorEnGrupo(mx, contraX ? rivales : suyos, modo);
        const y = valorEnGrupo(my, contraY ? rivales : suyos, modo);

        return x === null || y === null ? null : { equipo, x, y };
      })
      .filter((p): p is { equipo: string; x: number; y: number } => p !== null);
  }, [contraDe, contraX, contraY, deLaLiga, equiposLiga, metricaX, metricaY, modo]);

  const conOpta = useMemo(
    () =>
      laQueMando === actual && modo === "promedio" && tablasOpta
        ? puntosConOpta(puntosWyscout, { x: metricaX, y: metricaY, contraX, contraY }, tablasOpta)
        : null,
    [actual, contraX, contraY, laQueMando, metricaX, metricaY, modo, puntosWyscout, tablasOpta],
  );
  const puntos = conOpta?.puntos ?? puntosWyscout;

  /* --------------------------- HISTORIA ---------------------------- */

  const [metricaHist, setMetricaHist] = useState("xg");
  const [porPartido, setPorPartido] = useState(false);

  const nuestraHistoria = useMemo(
    () => partidos.filter((p) => p.equipo === NOSOTROS),
    [partidos],
  );

  /* Lo que los rivales hicieron contra nosotros, para las preguntas de «en
     contra»: el informe de cada partido trae también la fila del contrario. */
  const contraNosotros = useMemo(
    () => partidos.filter((p) => p.rival === NOSOTROS),
    [partidos],
  );

  /*
  | A ESTAS ALTURAS
  |
  | Comparar la temporada en curso con las cerradas es comparar tres partidos
  | con treinta y ocho, y siempre gana la pequeña o la grande según la métrica.
  | Lo que se quiere saber es otra cosa: **cómo íbamos el año pasado por esta
  | misma jornada**. Así que cada temporada se recorta a los mismos partidos
  | que lleva la actual, en orden de calendario.
  */
  const jugadosAhora = useMemo(
    () => nuestraHistoria.filter((p) => temporadaDe(p.fecha) === actual).length,
    [actual, nuestraHistoria],
  );

  const [aEstasAlturas, setAEstasAlturas] = useState(false);

  const recorta = useCallback(
    (filas: FilaPartido[]) => {
      const ordenadas = [...filas].sort((a, b) => a.fecha.localeCompare(b.fecha));

      return aEstasAlturas && jugadosAhora > 0
        ? ordenadas.slice(0, jugadosAhora)
        : ordenadas;
    },
    [aEstasAlturas, jugadosAhora],
  );

  const deTemporada = useCallback(
    (t: string) =>
      recorta(nuestraHistoria.filter((p) => temporadaDe(p.fecha) === t)),
    [nuestraHistoria, recorta],
  );

  const deTemporadaContra = useCallback(
    (t: string) =>
      recorta(contraNosotros.filter((p) => temporadaDe(p.fecha) === t)),
    [contraNosotros, recorta],
  );

  const serieHistorica = useMemo(() => {
    const met = METRICA_POR_KEY.get(metricaHist);

    if (!met) return [];

    if (porPartido) {
      return [...nuestraHistoria]
        .filter((p) => temporadaDe(p.fecha) === laQueMando)
        .sort((a, b) => a.fecha.localeCompare(b.fecha))
        .map((p) => ({
          etiqueta: `${p.fecha.slice(8, 10)}/${p.fecha.slice(5, 7)}`,
          valor: valorEnPartido(met, p),
          nota: `${p.rival} · ${p.golesFavor}-${p.golesContra}`,
        }));
    }

    return [...temporadas]
      .sort()
      .map((t) => {
        const filas = deTemporada(t);

        return {
          etiqueta: t,
          valor: valorEnGrupo(met, filas, modo),
          nota: `${filas.length} partidos`,
        };
      })
      .filter((p) => p.valor !== null);
  }, [deTemporada, laQueMando, metricaHist, modo, nuestraHistoria, porPartido, temporadas]);

  const resumenTemporadas = useMemo(
    () =>
      [...temporadas].map((t) => {
        const filas = deTemporada(t);

        const ganados = filas.filter((p) => p.golesFavor > p.golesContra).length;
        const empates = filas.filter((p) => p.golesFavor === p.golesContra).length;

        return {
          temporada: t,
          partidos: filas.length,
          ganados,
          empates,
          perdidos: filas.length - ganados - empates,
          gf: filas.reduce((s, p) => s + p.golesFavor, 0),
          gc: filas.reduce((s, p) => s + p.golesContra, 0),
          xg: valorEnGrupo(METRICA_POR_KEY.get("xg")!, filas),
          filas,
        };
      }),
    [deTemporada, temporadas],
  );

  /*
  | UN CASTILLA CONTRA OTRO
  |
  | En la historia el «otro» no es un equipo de la categoría: es otra temporada
  | nuestra. Por defecto, la anterior a la que se mira. Respeta «a estas
  | alturas»: con él puesto las dos entran con los mismos partidos.
  */
  const [temporadaOtra, setTemporadaOtra] = useState("");

  const otraTemporada =
    temporadaOtra && temporadaOtra !== laQueMando && temporadas.includes(temporadaOtra)
      ? temporadaOtra
      : (temporadas.find((t) => t < laQueMando) ??
        temporadas.find((t) => t !== laQueMando) ??
        "");

  const caraACaraTemporadas = useMemo(() => {
    if (!otraTemporada) return null;

    const estas = deTemporada(laQueMando);
    const aquellas = deTemporada(otraTemporada);

    const resumen = (filas: FilaPartido[]) => {
      const ganados = filas.filter((p) => p.golesFavor > p.golesContra).length;
      const empates = filas.filter((p) => p.golesFavor === p.golesContra).length;

      return {
        partidos: filas.length,
        ganados,
        empates,
        perdidos: filas.length - ganados - empates,
        gf: filas.reduce((n, p) => n + p.golesFavor, 0),
        gc: filas.reduce((n, p) => n + p.golesContra, 0),
      };
    };

    return {
      a: { temporada: laQueMando, ...resumen(estas) },
      b: { temporada: otraTemporada, ...resumen(aquellas) },
      filas: METRICAS.map((met) => {
        const va = valorEnGrupo(met, estas, modo);
        const vb = valorEnGrupo(met, aquellas, modo);

        const bruta =
          va === null || vb === null || vb === 0
            ? null
            : ((va - vb) / Math.abs(vb)) * 100;

        return {
          met,
          va,
          vb,
          cambio: bruta,
          /* Con el sentido de la métrica puesto: positivo es mejor. */
          mejora:
            bruta === null || met.mejorAlto === null
              ? null
              : met.mejorAlto === false
                ? -bruta
                : bruta,
        };
      }),
    };
  }, [deTemporada, laQueMando, modo, otraTemporada]);

  /* ----------------------- LOCAL Y VISITANTE ----------------------- */

  const casaFuera = useMemo(() => {
    const met = METRICA_POR_KEY.get(metricaHist);

    if (!met) return null;

    const deLaTemporada = deTemporada(laQueMando);

    /* El rótulo del partido dice quién es local: «Local - Visitante 2:0». */
    const enCasa = deLaTemporada.filter((p) =>
      p.partido.startsWith(p.equipo.slice(0, 12)),
    );

    const fuera = deLaTemporada.filter((p) => !enCasa.includes(p));

    return {
      casa: { n: enCasa.length, valor: valorEnGrupo(met, enCasa, modo) },
      fuera: { n: fuera.length, valor: valorEnGrupo(met, fuera, modo) },
    };
  }, [deTemporada, laQueMando, metricaHist, modo]);

  /* ------------------- DOS MÉTRICAS, PERO NUESTRAS ----------------- */

  /*
  | El mismo cruce de la sección de la liga, con los puntos cambiados: aquí
  | cada punto es **una temporada del Castilla**, no un equipo. Contesta a la
  | otra mitad de la pregunta: no «quién lo hace mejor», sino «¿esto es nuevo o
  | llevamos años así?». Con «a estas alturas» puesto, además, cada curso entra
  | con los mismos partidos que lleva el actual.
  */
  const puntosHistoria = useMemo(() => {
    const mx = METRICA_POR_KEY.get(metricaX);
    const my = METRICA_POR_KEY.get(metricaY);

    if (!mx || !my) return [];

    return temporadas
      .map((t) => {
        const x = valorEnGrupo(mx, contraX ? deTemporadaContra(t) : deTemporada(t), modo);
        const y = valorEnGrupo(my, contraY ? deTemporadaContra(t) : deTemporada(t), modo);

        return x === null || y === null ? null : { equipo: t, x, y };
      })
      .filter((p): p is { equipo: string; x: number; y: number } => p !== null);
  }, [contraX, contraY, deTemporada, deTemporadaContra, metricaX, metricaY, modo, temporadas]);

  /* ---------------------------- PINTADO ---------------------------- */

  const metHist = METRICA_POR_KEY.get(metricaHist);
  const metTabla = METRICA_POR_KEY.get(metricaTabla);

  /*
  | La descarga de Opta trae los partidos seguidos, así que aquí se elige cuál
  | se mira. «Los tres juntos» no es un partido: es la suma, y sirve para el
  | reparto por jugador y por tramo, donde un solo partido es poca cosa.
  */
  const logs = useMemo(() => datos?.eventos ?? [], [datos]);

  /*
  | HASTA QUÉ JORNADA (06/10/2026): cada área dice de qué jornada son sus
  | datos y si esa jornada está completa, como el resto de páginas de análisis.
  | El balón parado propio lo dice dentro de su panel, que es quien lo lee.
  */
  const calendario = useCalendarioCastilla();
  const alcances = useMemo(() => {
    if (!calendario) return null;
    return {
      wyscout: alcanceWyscout(partidos, calendario.partidos, calendario.hoy),
      opta: alcanceDeFechas("Opta (log de eventos)", logs.map((l) => l.fecha), calendario.partidos, calendario.hoy, "log de eventos"),
    };
  }, [calendario, partidos, logs]);

  /*
  | LAS CLAVES DEL RESUMEN (02/11/2026)
  |
  | De tres a cinco tarjetas, cada una con su cifra y el área donde se ve
  | entera: el último partido, lo más fuerte y lo más flojo de la temporada
  | contra la liga (de cualquier fase) y el próximo rival. Sólo métricas con
  | mejor y peor y casos de sobra, la misma regla que las conclusiones de
  | «Contra la liga». Lo que no se puede calcular no sale.
  */
  const clavesResumen = useMemo((): ConclusionResumen[] => {
    if (area !== "resumen") return [];

    const fiables = (filas: FilaPercentil[]) =>
      filas
        .map((fila) => ({ fila, met: METRICA_POR_KEY.get(fila.key) }))
        .filter(
          (x): x is { fila: FilaPercentil; met: Metrica } =>
            Boolean(x.met) &&
            x.met!.mejorAlto !== null &&
            x.fila.percentil !== null &&
            x.fila.valor !== null &&
            !(x.fila.casos != null && x.fila.casos < CASOS_MINIMOS),
        )
        .sort((a, b) => (b.fila.percentil as number) - (a.fila.percentil as number));

    const nombreFase = (f: Fase) => FASES.find((x) => x.key === f)?.label.toLowerCase() ?? "";
    const p = (x: { fila: FilaPercentil }) => Math.round(x.fila.percentil as number);
    /* 07/11/2026: la métrica en palabras, con su cifra, la mediana de la liga
       y el puesto; nunca un «(P100)» suelto ni «goles − xg». */
    /* 08/11/2026: con el sentido (▲/▼) y, en un solo partido, la base dicha:
       «en el partido» frente a la mediana por partido de la liga. */
    const enPalabras = (x: { fila: FilaPercentil; met: Metrica }, unSoloPartido = false) => {
      const f = x.fila;
      const nombre =
        f.key === "golesMenosXg"
          ? (f.valor ?? 0) < 0
            ? "marca menos de lo que generan sus ocasiones"
            : "marca más de lo que generan sus ocasiones"
          : f.nombre.toLowerCase();
      const cifra = `${formatea(f.valor, f.unidad)}${f.unidad === "porcentaje" ? (unSoloPartido ? " en el partido" : "") : f.key === "golesMenosXg" ? " goles por partido frente a sus goles esperados (xG)" : unSoloPartido ? " en el partido" : " por partido"}`;
      const ref = f.mediana !== null
        ? unSoloPartido
          ? `, frente a la mediana por partido de los ${f.deCuantos} equipos, ${formatea(f.mediana, f.unidad)}`
          : `, mediana de la liga ${formatea(f.mediana, f.unidad)}`
        : "";
      const puesto = f.puesto && !unSoloPartido ? `; ${f.puesto}º de ${f.deCuantos}` : "";
      const sentido = x.met.mejorAlto ? "▲ más es mejor" : "▼ menos es mejor";

      return `${nombre} (${cifra}${ref}${puesto}; ${sentido})`;
    };
    const claves: ConclusionResumen[] = [];

    const ultimo = nuestrosPartidos[0];
    if (ultimo) {
      const delPartido = fiables(percentilesDe([ultimo], "promedio"));
      const mejor = delPartido[0];
      const peor = delPartido[delPartido.length - 1];
      const tono = ultimo.golesFavor > ultimo.golesContra ? "bien" : ultimo.golesFavor < ultimo.golesContra ? "mal" : "neutro";

      claves.push({
        id: "ultimo",
        rotulo: "Último partido",
        titular: etiquetaDePartido(ultimo),
        detalle:
          mejor && peor && mejor !== peor
            ? `Lo mejor, ${enPalabras(mejor, true)}; lo que más costó, ${enPalabras(peor, true)}.`
            : undefined,
        tono,
        area: "campo",
        ir: "Verlo en el campo",
      });
    }

    const temporada = fiables(percentilesDe(nuestrosPartidos, "promedio"));
    if (temporada.length >= 4) {
      const arriba = temporada[0];
      const abajo = temporada[temporada.length - 1];
      const dice = (x: { fila: FilaPercentil }) =>
        `${formatea(x.fila.valor, x.fila.unidad)}${x.fila.unidad === "porcentaje" ? "" : " por partido"}${x.fila.mediana !== null ? ` frente a ${formatea(x.fila.mediana, x.fila.unidad)} de mediana` : ""}${x.fila.puesto ? `; ${x.fila.puesto}º de ${x.fila.deCuantos}` : ""}.`;

      if (p(arriba) >= 60) {
        claves.push({
          id: "fuerte",
          rotulo: `Lo más fuerte · ${nombreFase(arriba.met.fase)}`,
          titular: `${arriba.fila.nombre}, P${p(arriba)} sobre ${arriba.fila.deCuantos} equipos · ${nuestrosPartidos.length} partidos`,
          detalle: dice(arriba),
          tono: "bien",
          area: "liga",
          fase: arriba.met.fase,
          ir: "Ver contra la liga",
        });
      }

      if (p(abajo) <= 40) {
        claves.push({
          id: "flojo",
          rotulo: `Lo más flojo · ${nombreFase(abajo.met.fase)}`,
          titular: `${abajo.fila.nombre}, P${p(abajo)} sobre ${abajo.fila.deCuantos} equipos · ${nuestrosPartidos.length} partidos`,
          /* 07/11/2026: la orden atada a la métrica, con su sentido y su objetivo. */
          detalle: `${dice(abajo)} Qué hacemos: ${TAREA_POR_FASE[abajo.met.fase] ?? "una tarea de juego"}; objetivo, ${abajo.met.mejorAlto ? "subir" : "bajar"} ${abajo.fila.nombre.toLowerCase()}${abajo.fila.mediana !== null ? ` hacia la mediana (${formatea(abajo.fila.mediana, abajo.fila.unidad)})` : ""} (${abajo.met.mejorAlto ? "más" : "menos"} es mejor).`,
          tono: "mal",
          area: "liga",
          fase: abajo.met.fase,
          ir: "Ver contra la liga",
        });
      }
    }

    if (calendario) {
      const proximo = calendario.partidos
        .filter((x) => x.cuando.slice(0, 10) >= calendario.hoy)
        .sort((a, b) => a.cuando.localeCompare(b.cuando))[0];

      if (proximo) {
        const rival = /castilla/i.test(proximo.local) ? proximo.visitante : proximo.local;
        const enLaLiga = equiposLiga.find((e) => mismoClub(e, rival));
        const suyas = enLaLiga ? fiables(percentilesDe(deLaLiga.filter((x) => x.equipo === enLaLiga), "promedio")) : [];
        const [, mes, dia] = proximo.cuando.slice(0, 10).split("-");

        claves.push({
          id: "rival",
          rotulo: `Próximo rival · ${dia}/${mes}`,
          titular: nombreEquipo(enLaLiga ?? rival),
          detalle:
            suyas.length >= 4
              ? `Su punto fuerte, ${enPalabras(suyas[0])}; su punto débil, ${enPalabras(suyas[suyas.length - 1])}.`
              : undefined,
          tono: "neutro",
          area: "equipo",
          ir: "Ver al rival de un vistazo",
        });
      }
    }

    return claves;
  }, [area, calendario, deLaLiga, equiposLiga, nuestrosPartidos, percentilesDe]);

  /* Cambiar de área desde el resumen, el buscador o la barra fija: arriba del todo. */
  const irA = useCallback(
    (clave: string, conclusion?: ConclusionResumen) => {
      if (!CLAVES_AREA.includes(clave as Area)) return;
      if (conclusion?.fase) setFase(conclusion.fase as Fase);
      setArea(clave as Area);
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    [setArea],
  );

  const evento = useMemo(() => {
    if (logs.length === 0) return null;

    if (elLog !== "todos") {
      return logs.find((l) => `${l.fecha}|${l.rival}` === elLog) ?? logs[0];
    }

    return {
      fecha: logs[logs.length - 1].fecha,
      equipo: logs[0].equipo,
      rival: logs.map((l) => l.rival).join(", "),
      resultado: logs.map((l) => l.resultado).join(" · "),
      eventos: logs.flatMap((l) => l.eventos),
    };
  }, [elLog, logs]);

  const tituloEvento = useMemo(() => {
    if (!evento) return "";

    const acciones = `${evento.eventos.length} acciones`;

    if (elLog !== "todos")
      return `${evento.fecha} · ${evento.equipo} contra ${evento.rival} (${evento.resultado}) · ${acciones}`;

    return `Los ${logs.length} partidos del curso · ${evento.rival} · ${acciones}`;
  }, [elLog, evento, logs.length]);

  /*
  | El sello de fuente de cada área (10/11/2026, fase 4): de dónde sale, con
  | quién se compara y hasta dónde llega. Las de la descarga de la categoría
  | lo ponen ellas (components/data/AreasOpta.tsx); el post, en cada bloque.
  | Lo registrado a mano (nuestro balón parado, el entrenamiento) no lleva.
  */
  const hastaWyscout = alcances?.wyscout.jornada ? `J${alcances.wyscout.jornada}` : undefined;
  const ligaWyscout = equiposLiga.length > 1 ? `liga (${equiposLiga.length} equipos)` : "liga";
  const SELLOS: Partial<Record<Area, Parameters<typeof SelloFuente>[0]>> = {
    campo: { fuente: "wyscout", poblacion: "informe del partido", hasta: hastaWyscout },
    historia: { fuente: "wyscout", poblacion: "nuestras temporadas", hasta: hastaWyscout },
    liga: { fuente: "wyscout", poblacion: ligaWyscout, hasta: hastaWyscout },
    todos: { fuente: "wyscout", poblacion: ligaWyscout, hasta: hastaWyscout },
    destacados: { fuente: "wyscout", poblacion: ligaWyscout, hasta: hastaWyscout },
    equipo: { fuente: "wyscout", poblacion: ligaWyscout, hasta: hastaWyscout },
    parecidos: { fuente: "wyscout", poblacion: "nuestros partidos", hasta: hastaWyscout },
    /* 01/12/2026 (fase 4 «una cifra, una fuente»): contra quién de verdad; otras pantallas comparan con otra muestra (sub-21, ≥270′, ≥450′). */
    individual: { fuente: "wyscout", poblacion: "su puesto en los dos grupos · ≥90′", hasta: hastaWyscout },
    golesAbp: { fuente: "wyscout", poblacion: ligaWyscout, hasta: hastaWyscout },
    abpCategoria: { fuente: "wyscout", poblacion: "los dos grupos, evento a evento" },
    abpOpta: { fuente: "opta", poblacion: "los dos grupos, cada remate a balón parado" },
    eventos: { fuente: "opta", poblacion: "log de eventos", hasta: alcances?.opta.jornada ? `J${alcances.opta.jornada}` : undefined },
  };
  const selloDelArea = SELLOS[area];

  /*
  | 17/11/2026 (ronda 21, análisis y marketing): las áreas del bloque ya no van
  | en una fila propia: entran en la cinta fija de arriba, delante de los chips
  | de los bloques de la pantalla («El partido, cara a cara», «Acción a
  | acción»…). Una sola fila de navegación antes del primer dato, y se queda
  | fija al bajar (también en el móvil).
  */
  /*
  | 20/11/2026 (jueces, ronda 8): a 390 px «Partidos ya jugados» se salía por la
  | derecha de la cinta (que se desliza en horizontal). En el móvil las áreas
  | del bloque van en su propia fila, que pasa de línea; desde `sm`, en la cinta.
  */
  /* 27/12/2026 (jueces, análisis y marketing): en el móvil, una sola fila que se desliza con fundido (FilaConFundido del kit); antes pasaba de línea y ocupaba hasta cuatro filas antes del primer dato. */
  const cajaSubareas = (movil: boolean, children: ReactNode) =>
    movil ? (
      <FilaConFundido etiqueta={`Áreas de ${bloqueDe(area).label}`} className="items-center gap-0.5 rounded-xl border border-white/10 bg-white/[0.03] p-0.5">
        {children}
      </FilaConFundido>
    ) : (
      <div role="group" aria-label={`Áreas de ${bloqueDe(area).label}`} className="flex shrink-0 items-center gap-0.5 rounded-xl border border-white/10 bg-white/[0.03] p-0.5">
        {children}
      </div>
    );
  const pintaSubareas = (movil: boolean) =>
    bloqueDe(area).areas.length > 1 || bloqueDe(area).enlace ? (
      cajaSubareas(movil, <>
        {bloqueDe(area).areas.map((clave) => {
          const item = AREAS.find((a) => a.key === clave)!;
          const activa = cabezaDe(area) === clave;

          return (
            <button
              key={clave}
              type="button"
              onClick={() => setArea(entradaDe(clave))}
              aria-pressed={activa}
              title={item.pregunta}
              /* 17/12/2026 (estilo visual común): el aspecto de `Segmentos` del kit (antes, pastilla oro maciza: otro estilo más). */
              className={`inline-flex min-h-[32px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[10px] px-3 text-xs font-medium transition ${
                activa ? "bg-[#C8A96B]/20 text-white shadow-[inset_0_0_0_1px_rgba(200,169,107,0.55)]" : "text-white/60 hover:text-white"
              }`}
            >
              <item.icono size={13} />
              {item.label}
            </button>
          );
        })}

        {bloqueDe(area).enlace && (
          <Link
            href={bloqueDe(area).enlace!.href}
            className="inline-flex min-h-[32px] shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-3 text-xs font-medium text-[#C8A96B] hover:bg-white/[0.06]"
          >
            {bloqueDe(area).enlace!.label} →
          </Link>
        )}
      </>)
    ) : null;

  /* 10/11/2026 (fase 4): la barra de bloques y áreas y la cabecera, las mismas
     para las áreas de la carpeta y para las de la descarga de la categoría. */
  const barraYCabecera = (
    <>

                {/* 02/11/2026: bloques a la izquierda, buscador de áreas a la derecha (debajo hasta 1536 px: a 1366 el sexto bloque salía cortado). 17/11/2026 (ronda 19, análisis): desde 1400 px ya en una fila, una menos antes del contenido. */}
                {/*
                  18/11/2026 (ronda 23, análisis y fútbol): a 1440 px «Más de
                  Análisis» salía cortada («s de Análisis») y la última pestaña
                  sólo con su icono. Lo tapaba la propia tira: pegada, se
                  estiraba 40 px a la derecha (margen negativo con fondo) por
                  encima del botón; dentro de esta fila no llegaba a pegarse.
                  Ahora va sin pegar, «Más de Análisis» al final de la tira
                  (fuera del scroll, nunca encoge) y el buscador, en la misma
                  fila sólo desde 1600 px, cuando caben las siete pestañas.
                */}
                <div data-pastillas-areas className="mt-4 flex min-w-0 flex-col gap-3 min-[1600px]:flex-row min-[1600px]:items-center min-[1600px]:justify-between">
                  {/* 20/11/2026 (ronda 7, marketing): a 390 px la tira de siete
                      pestañas se cortaba («Resum…»); en el móvil va un
                      desplegable con los siete bloques y «Más de Análisis» al
                      lado, y la tira sólo desde 640 px. */}
                  <div className="flex min-w-0 items-center gap-2 sm:hidden">
                    <label className="flex min-w-0 flex-1 items-center gap-2">
                      <span className="sr-only">Bloque de Análisis de datos</span>
                      <select
                        value={bloqueDe(area).clave}
                        onChange={(e) => setArea(entradaDe((BLOQUES.find((x) => x.clave === e.target.value) ?? BLOQUES[0]).areas[0]))}
                        className="min-h-[40px] w-full min-w-0 rounded-xl border border-white/15 bg-white/[0.04] px-3 text-sm font-semibold text-white outline-none focus:border-[#C8A96B]/50"
                      >
                        {BLOQUES.map((g) => (
                          <option key={g.clave} value={g.clave} className="bg-[#11161C]">
                            {g.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <div className="min-w-0 flex-1 max-sm:hidden">
                    <Pestanas<Bloque>
                      etiqueta="Bloques de Análisis de datos"
                      pegada={false}
                      /* 10/11/2026: sin el número de áreas al lado («Nuestro equipo 5»): no se entendía qué contaba. */
                      opciones={BLOQUES.map((g) => ({ clave: g.clave, label: g.label, icono: g.icono }))}
                      valor={bloqueDe(area).clave}
                      onCambia={(g) => setArea(entradaDe((BLOQUES.find((x) => x.clave === g) ?? BLOQUES[0]).areas[0]))}
                      /* 01/12/2026 (2.ª ronda de navegación, usabilidad): la tira de «Datos y liga» va arriba como en todas; aquí sólo los bloques. */
                    />
                  </div>

                  {/* 27/12/2026 (jueces, análisis y marketing; pedido en la ronda anterior): sin el segundo buscador «Buscar: rival, once, córner…»: el de la cabecera (Ctrl K) ya encuentra cada área de Análisis de datos, y en el móvil retrasaba el primer dato. */}
                </div>

                {/*
                  CABECERA DE CONTEXTO (02/11/2026): el nombre del área como
                  título, su pregunta, hasta qué jornada llegan los datos y la
                  escala del percentil, siempre en el mismo sitio.
                */}
                <div className="mt-5 flex min-w-0 flex-wrap items-end justify-between gap-x-6 gap-y-2">
                  <div className="min-w-0">
                    {/* 10/11/2026: con la barra de áreas a la vista, el nombre ya
                        está en su botón encendido; el título es la pregunta y el
                        nombre queda para el lector de pantalla. */}
                    {bloqueDe(area).areas.length > 1 ? (
                      /* En directo, en móvil, fuera: el marcador sube a la primera pantalla (expertos, 14/11/2026). */
                      <h2 className={`text-lg font-semibold tracking-tight text-white sm:text-xl ${area === "directo" ? "max-sm:sr-only" : ""}`}>
                        <span className="sr-only">{AREAS.find((a) => a.key === cabezaDe(area))?.label}: </span>
                        {AREAS.find((a) => a.key === area)?.pregunta}
                      </h2>
                    ) : (
                      <h2 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">
                        {AREAS.find((a) => a.key === cabezaDe(area))?.label}
                      </h2>
                    )}
                    <p className="mt-0.5 text-[13px] text-white/65">
                      {bloqueDe(area).areas.length > 1 ? null : AREAS.find((a) => a.key === area)?.pregunta}
                      {(cabezaDe(area) === "equipo" || area === "parecidos" || cabezaDe(area) === "liga") && (
                        <>
                          {" "}
                          {/* Enlace cruzado con Identidad (02/11/2026). */}
                          <Link href="/identidad-campo" className="whitespace-nowrap text-[#C8A96B] hover:underline">
                            Nuestra identidad en el campo →
                          </Link>
                        </>
                      )}
                    </p>
                    {selloDelArea && (
                      <div className="mt-1.5">
                        <SelloFuente {...selloDelArea} />
                      </div>
                    )}
                  </div>

                  {AREAS_CON_PERCENTIL.includes(area) && (
                    <LeyendaPercentil
                      poblacion={
                        area === "individual" || area === "destacados" || area === "once"
                          ? "los jugadores de su puesto en la liga"
                          : equiposLiga.length > 1
                            ? `los ${equiposLiga.length} equipos de la liga`
                            : undefined
                      }
                    />
                  )}
                </div>

                {LECTURAS[cabezaDe(area)] && (
                  <div
                    role="group"
                    aria-label="Cómo leerlo"
                    className="mt-3 flex min-w-0 max-w-full items-center gap-0.5 overflow-x-auto rounded-xl border border-white/10 bg-white/[0.03] p-0.5 scrollbar-none sm:inline-flex"
                  >
                    {LECTURAS[cabezaDe(area)]!.map((l) => (
                      <button
                        key={l.area}
                        type="button"
                        onClick={() => setArea(l.area)}
                        aria-pressed={area === l.area}
                        title={AREAS.find((a) => a.key === l.area)?.pregunta}
                        className={`min-h-[34px] shrink-0 whitespace-nowrap rounded-[10px] px-3 text-xs font-medium transition ${
                          area === l.area ? "bg-[#C8A96B]/20 text-white shadow-[inset_0_0_0_1px_rgba(200,169,107,0.55)]" : "text-white/60 hover:text-white"
                        }`}
                      >
                        {l.label}
                      </button>
                    ))}
                  </div>
                )}

                {/* LA CINTA FIJA (17/11/2026, ronda 21): áreas del bloque y bloques de la pantalla, en una fila. */}
                {pintaSubareas(true) ? <div className="mt-3 min-w-0 sm:hidden">{pintaSubareas(true)}</div> : null}
                <IndiceBloques
                  clave={area}
                  antes={
                    <>
                      <SelectorArea valor={area} areas={AREAS} bloques={BLOQUES_NAV} onIr={irA} />
                      {pintaSubareas(false) ? <div className="hidden shrink-0 sm:block">{pintaSubareas(false)}</div> : null}
                    </>
                  }
                />
    </>
  );

  return (
    <main className="min-h-screen bg-[#0B0F14] text-white">
      <div className="flex">
        <Sidebar />

        <section className="flex min-w-0 flex-1 flex-col">
          <Topbar />

          {/* 18/11/2026 (ronda 23): margen a la derecha, como la portada: el botón flotante ⋮ montaba sobre el canto de las tarjetas (las tres claves, el cara a cara). */}
          <div className="min-w-0 py-6 px-4 sm:pl-6 sm:pr-16 lg:pl-10 lg:pr-[76px]">
            <AbpHeader
              area="RMCF Castilla · Análisis de datos"
              title="Análisis de datos"
              lead={
                <Explicativo>
                  El partido, nuestro equipo, los jugadores, el rival y la categoría y el balón parado: cada pregunta en su sitio, contestada con la fuente que mejor la mide (va en un sello pequeño). Cada número lleva escrito cómo se lee.
                </Explicativo>
              }
              aside={
                <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
                {/* 28/11/2026 (estilo): el estado de Wyscout, aquí y corto; el aviso ya no va en el cuerpo del post. */}
                {!cargando && datos && !datos.ok ? (
                  <span className="text-[12px] text-white/60" role="status">
                    {reintentosSolos < 2 ? "Wyscout tarda: se vuelve a pedir solo" : "Wyscout no responde: «Actualizar datos»"}
                  </span>
                ) : null}
                <Button
                  icon={RefreshCw}
                  onClick={() => {
                    setCargando(true);
                    setIntento((n) => n + 1);
                    /* 10/11/2026: también lo de Opta, no sólo la carpeta de Wyscout. */
                    recargaOpta();
                  }}
                  disabled={cargando}
                  title="Vuelve a leer Wyscout y Opta"
                >
                  Actualizar datos
                </Button>
                </div>
              }
            />

            {cargando && !esAreaOpta(area) && area !== "post" && (
              <div className="mt-8 flex items-center justify-center gap-2 py-16 text-sm text-white/40">
                <Loader2 size={16} className="animate-spin" />
                Abriendo los informes de la carpeta…
              </div>
            )}

            {/* 10/11/2026: si Wyscout no carga, la puerta «Post del partido» no se
                tapa entera: se quita sólo lo de Wyscout (aviso corto dentro) y lo
                de Opta sigue. En las demás áreas, el aviso general de siempre. */}
            {/* 17/11/2026 (ronda 21): tampoco espera a la carpeta mientras se lee
                (en el móvil la captura sólo veía «Abriendo los informes…» y
                ningún selector de partido): lo de Opta sale ya y Wyscout entra
                al llegar. */}
            {(cargando || !datos?.ok || partidos.length === 0) && area === "post" && (
              <>
                {barraYCabecera}
                <div id="data-bloques">
                  <PanelPostPartido wyscout={[]} wyscoutCaido={!cargando} onIr={irA} />
                </div>
              </>
            )}

            {/* 10/11/2026 (fase 4): las áreas de la descarga de la categoría no
                dependen de la carpeta: salen aunque ésta no cargue (o mientras). */}
            {esAreaOpta(area) && (
              <>
                {barraYCabecera}
                {/* 07/12/2026: si Opta aún no tiene nuestro último partido, se dice. */}
                <PendienteFuente fuente="opta" comoSello className="mt-2" />
                <div id="data-bloques">
                  <PanelAreaOpta area={area} />
                </div>
              </>
            )}

            {!cargando && !datos?.ok && area !== "post" && !esAreaOpta(area) && (
              <div className="mt-6">
                <Notice tone="warn" title="No se ha podido leer la carpeta de datos">
                  {datos?.error ??
                    "Comprueba que existe public/data con sus carpetas opta y wys."}
                  <button
                    type="button"
                    onClick={() => setArea("post")}
                    className="mt-2 block text-left text-sm font-semibold text-[#C8A96B] underline-offset-2 hover:underline"
                  >
                    El post del partido de Opta sí se puede abrir →
                  </button>
                </Notice>
              </div>
            )}

            {!cargando && datos?.ok && partidos.length === 0 && area !== "post" && !esAreaOpta(area) && (
              <div className="mt-6">
                <Notice tone="warn" title="No ha llegado ningún informe">
                  <p>
                    Ni por la carpeta ni por el índice. Son dos cosas distintas y
                    conviene saber cuál falla:
                  </p>

                  <ul className="mt-2 space-y-1.5">
                    <li>
                      <strong className="text-white/70">
                        En el ordenador donde está la carpeta:
                      </strong>{" "}
                      comprueba que en <code>public/data/wys</code> hay «Team
                      Stats» en <code>.xlsx</code> y pulsa «Actualizar datos».
                    </li>

                    <li>
                      <strong className="text-white/70">
                        En la plataforma desplegada:
                      </strong>{" "}
                      esta copia no puede abrir la carpeta —sube al alojamiento
                      pero la función no la tiene en su disco—, así que lee el
                      índice que se monta al compilar. Si sale vacío, es que se
                      desplegó sin informes: vuelve a desplegar con los ficheros
                      dentro.
                    </li>
                  </ul>
                </Notice>
              </div>
            )}

            {!cargando && datos?.ok && partidos.length > 0 && !esAreaOpta(area) && (
              <>
                {barraYCabecera}

                {alcances && area !== "abp" && area !== "abpCategoria" && area !== "abpOpta" && area !== "post" && (
                  <SelloJornada
                    alcances={area === "eventos" ? [alcances.opta] : [alcances.wyscout]}
                    /* 07/12/2026 (jueces): «Jornada incompleta · faltan…», plegado en una pastilla discreta. */
                    plegado
                    nota={
                      area === "individual" || area === "once" || area === "equipo"
                        ? "Las cifras de jugadores son el acumulado de la temporada de la última descarga de jugadores de Wyscout."
                        : undefined
                    }
                  />
                )}

                {/* 07/12/2026 (el analista): «si tengo un proveedor tiro con él e indico que pendiente del otro». */}
                {area !== "post" && <PendienteFuente fuente={area === "eventos" ? "opta" : "wyscout"} comoSello className="mt-2" />}

                <div
                  className={
                    AREAS_SIN_FILTROS_LIGA.includes(area)
                      ? "mt-2 flex min-w-0 flex-wrap items-center gap-2"
                      : "mt-3 flex min-w-0 flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.02] px-3 py-2"
                  }
                >

                  {!AREAS_SIN_FILTROS_LIGA.includes(area) && (
                    <label className={`${filtrosEnBoton && !masFiltros ? "hidden" : "flex"} items-center gap-2`}>
                      <span className="text-[11px] uppercase tracking-[0.16em] text-white/40">
                        Temporada
                      </span>

                      <select
                        value={laQueMando}
                        onChange={(e) => setTemporada(e.target.value)}
                        className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white outline-none transition focus:border-[#C8A96B]/50"
                      >
                        {temporadas.map((t) => (
                          <option key={t} value={t} className="bg-[#11161C]">
                            {t}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  {/*
                    QUÉ PARTIDOS ENTRAN.

                    La competición separa la Copa y las categorías de años
                    anteriores; el sistema, lo que se hace jugando de una
                    manera o de otra. Los dos salen de columnas de Wyscout que
                    hasta ahora se descartaban al leer. Sólo se ofrecen cuando
                    hay más de una opción: un desplegable con un solo valor no
                    ayuda a nadie.
                  */}
                  {!AREAS_SIN_FILTROS_LIGA.includes(area) && competiciones.length > 1 && (
                    <label className={`${plegable} items-center gap-2`}>
                      <span className="text-[11px] uppercase tracking-[0.16em] text-white/40">
                        Competición
                      </span>

                      <select
                        value={compViva}
                        onChange={(e) => setCompeticion(e.target.value)}
                        className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white outline-none transition focus:border-[#C8A96B]/50"
                      >
                        <option value="" className="bg-[#11161C]">
                          Todas
                        </option>

                        {competiciones.map((una) => (
                          <option key={una} value={una} className="bg-[#11161C]">
                            {una.replace(/^Spain\.\s*/, "")}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  {/*
                    UN PARTIDO SUELTO.
                    Va después de competición y sistema porque los respeta: la
                    lista son nuestros partidos de ese filtro. Y afecta sólo a
                    nuestras cifras —el listón de la categoría se queda entero—,
                    que es lo que permite leer «en este partido fuimos el 15 %
                    peor de la liga presionando» en vez de compararnos con
                    nosotros mismos.
                  */}
                  {/* 07/12/2026 (jueces): en «Partido en el campo» el partido se elige en «Qué se mira» (eran dos selectores de lo mismo). */}
                  {!AREAS_SIN_FILTROS_LIGA.includes(area) && area !== "equipo" && area !== "campo" && nuestrosPartidos.length > 1 && (
                    <label className="flex min-w-0 max-w-full items-center gap-2 max-sm:w-full">
                      <span className="text-[11px] uppercase tracking-[0.16em] text-white/40">
                        Partido
                      </span>

                      <select
                        /*
                          Si el partido elegido se cae al cambiar de
                          competición o de sistema, el desplegable vuelve a
                          «toda la temporada» en vez de quedarse en blanco: los
                          números ya son los de la temporada entera y el
                          control tiene que decir lo mismo que la pantalla.
                        */
                        value={
                          nuestrosPartidos.some(
                            (uno) => uno.fecha + "|" + uno.partido === partidoElegido,
                          )
                            ? partidoElegido
                            : ""
                        }
                        onChange={(e) => setPartidoElegido(e.target.value)}
                        title="Mira un solo partido. La comparación sigue siendo contra toda la categoría."
                        /* 30/10/2026: a 390 px se salía por la derecha de la tarjeta. */
                        className="min-w-0 w-full max-w-full truncate sm:w-auto sm:max-w-[260px] rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white outline-none transition focus:border-[#C8A96B]/50"
                      >
                        <option value="" className="bg-[#11161C]">
                          Toda la temporada ({nuestrosPartidos.length})
                        </option>

                        {nuestrosPartidos.map((uno) => (
                          <option
                            key={uno.fecha + "|" + uno.partido}
                            value={uno.fecha + "|" + uno.partido}
                            className="bg-[#11161C]"
                          >
                            {etiquetaDePartido(uno)}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  {/*
                    CON QUIÉN SE COMPARA.
                    En las áreas de equipo, cualquier equipo de la categoría; en
                    la historia, cualquier otra temporada del Castilla. El
                    elegido va en azul en todos los gráficos.
                  */}
                  {AREAS_CON_EQUIPO.includes(area) && equiposComparables.length > 1 && (
                    /* 11/11/2026 (marketing): a 390 px cabe como el de «Partido» (a lo ancho, sin salirse). */
                    <label className={`${otroEquipo ? "flex" : plegable} min-w-0 max-w-full items-center gap-2 max-sm:w-full`}>
                      <span
                        className={`shrink-0 text-[11px] uppercase tracking-[0.16em] ${otroEquipo ? "" : "text-white/40"}`}
                        style={otroEquipo ? { color: COMPARADO } : undefined}
                      >
                        Comparar con
                      </span>

                      <select
                        value={otroEquipo}
                        onChange={(e) => setComparado(e.target.value)}
                        title="Otro equipo de la categoría para ponerlo al lado del Castilla en todos los gráficos"
                        className="min-w-0 w-full max-w-full truncate sm:w-auto sm:max-w-[220px] rounded-xl border bg-white/[0.04] px-3 py-2 text-sm text-white outline-none transition focus:border-[#C8A96B]/50"
                        style={{ borderColor: otroEquipo ? COMPARADO : "rgb(var(--rmcf-ink-rgb) / .1)" }}
                      >
                        <option value="" className="bg-[#11161C]">
                          Nadie (sólo la liga)
                        </option>

                        {equiposComparables
                          .filter((e) => e !== NOSOTROS)
                          .map((e) => (
                            <option key={e} value={e} className="bg-[#11161C]">
                              {nombreEquipo(e)}
                            </option>
                          ))}
                      </select>
                    </label>
                  )}

                  {area === "historia" && temporadas.length > 1 && (
                    <label className="flex items-center gap-2">
                      <span
                        className="text-[11px] uppercase tracking-[0.16em]"
                        style={{ color: COMPARADO }}
                      >
                        Comparar con el Castilla de
                      </span>

                      <select
                        value={otraTemporada}
                        onChange={(e) => setTemporadaOtra(e.target.value)}
                        title="Otra temporada del Castilla para ponerla cara a cara con la elegida"
                        className="rounded-xl border bg-white/[0.04] px-3 py-2 text-sm text-white outline-none transition focus:border-[#C8A96B]/50"
                        style={{ borderColor: COMPARADO }}
                      >
                        {temporadas
                          .filter((t) => t !== laQueMando)
                          .map((t) => (
                            <option key={t} value={t} className="bg-[#11161C]">
                              {t}
                            </option>
                          ))}
                      </select>
                    </label>
                  )}

                  {!AREAS_SIN_FILTROS_LIGA.includes(area) && sistemas.length > 1 && (
                    <label className={`${sistema ? "flex" : plegable} items-center gap-2`}>
                      <span className="text-[11px] uppercase tracking-[0.16em] text-white/40">
                        Sistema
                      </span>

                      <select
                        value={sistemaVivo}
                        onChange={(e) => setSistema(e.target.value)}
                        title="El esquema que más tiempo usó cada equipo en cada partido, según Wyscout"
                        className="rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm text-white outline-none transition focus:border-[#C8A96B]/50"
                      >
                        <option value="" className="bg-[#11161C]">
                          Todos
                        </option>

                        {sistemas.map((uno) => (
                          <option key={uno} value={uno} className="bg-[#11161C]">
                            {uno}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  {/* 07/11/2026: en el móvil, temporada y partido a la vista; lo demás tras «Más filtros». */}
                  {!AREAS_SIN_FILTROS_LIGA.includes(area) && (
                    <button
                      type="button"
                      onClick={() => setMasFiltros((v) => !v)}
                      aria-expanded={masFiltros}
                      className={`rounded-xl border border-white/10 px-3 py-2 text-xs text-white/70 ${filtrosEnBoton ? "" : "sm:hidden"}`}
                    >
                      {filtrosEnBoton
                        ? masFiltros
                          ? "Plegar los filtros ▴"
                          : `Filtros ▾ · ${laQueMando}${compViva ? ` · ${compViva.replace(/^Spain\.\s*/, "")}` : ""}`
                        : masFiltros
                          ? "Menos filtros"
                          : "Más filtros"}
                    </button>
                  )}

                  {!AREAS_SIN_FILTROS_LIGA.includes(area) && area !== "equipo" && (
                    <div className={`${modo === "promedio" ? plegable : "flex"} flex-wrap items-center rounded-xl border border-white/10 bg-white/[0.03] p-0.5`}>
                      {[
                        { valor: "promedio" as ModoValor, rotulo: "Por partido" },
                        { valor: "total" as ModoValor, rotulo: "Total" },
                      ].map((opcion) => (
                        <button
                          key={opcion.valor}
                          type="button"
                          onClick={() => setModo(opcion.valor)}
                          aria-pressed={modo === opcion.valor}
                          title={
                            opcion.valor === "promedio"
                              ? "La media por partido: es lo que compara equipos que no han jugado lo mismo"
                              : "Lo acumulado. Los porcentajes y las medias (PPDA, longitud de pase…) se siguen enseñando por partido: sumarlos no significaría nada"
                          }
                          className={`rounded-lg px-3 py-2 text-xs transition ${
                            modo === opcion.valor
                              ? "bg-[#C8A96B]/15 text-[#C8A96B]"
                              : "text-white/50 hover:text-white"
                          }`}
                        >
                          {opcion.rotulo}
                        </button>
                      ))}
                    </div>
                  )}

                  <Explicativo>
                  <span className="text-[11px] text-white/30">
                    {area === "post"
                      ? "El mismo partido en Opta y en Wyscout, con un solo selector"
                      : area === "abp"
                      ? "Registro propio del cuerpo técnico, no de Wyscout ni de Opta"
                      : area === "abpCategoria"
                        ? "Los balones parados con remate de la Primera RFEF, evento a evento de Wyscout"
                        : area === "abpOpta"
                        ? "Cada remate a balón parado de la Primera RFEF, evento a evento de Opta"
                        : area === "transferencia"
                        ? "Los microciclos cruzados con los informes de partido"
                        : area === "individual"
                          ? `${datos.jugadores?.length ?? 0} jugadores con minutos esta temporada`
                          : area === "eventos"
                            ? `${logs.length} ${logs.length === 1 ? "partido" : "partidos"} con log de eventos`
                            : `${equiposLiga.length} equipos · ${deLaLiga.length} informes de partido`}
                  </span>
                  </Explicativo>
                </div>

                {/* 29/10/2026: índice fijo con un chip por panel del área elegida; desde el
                    17/11/2026 va dentro de `barraYCabecera`, con las áreas del bloque. */}

                <div id="data-bloques">
                {area === "post" && <PanelPostPartido wyscout={partidos} onIr={irA} />}

                {area === "resumen" && (
                  <PanelResumen conclusiones={clavesResumen} areas={AREAS} bloques={BLOQUES_NAV} onIr={irA} />
                )}

                {/* =============== 0 · EL CAMPOGRAMA =============== */}

                {area === "campo" && (
                  <PanelCampograma
                    nuestros={nuestrosPartidos}
                    contrarios={contraNosotrosTemporada}
                    inicial={campoInicial}
                    liga={deLaLiga}
                    equipos={equiposLiga.length}
                    temporada={laQueMando}
                    otro={otroCampo}
                    /* 07/12/2026 (el analista): con un partido elegido, el minuto a minuto de Opta encima (Wyscout no da minutos). */
                    /* 07/12/2026 (2.ª ronda): un solo «Con balón / Sin balón» por bloque: el momento de arriba manda también en el campo de Opta. */
                    conPartido={(p, m) => <TramoOptaDelPartido partido={p} wyscout={partidos} temporada={laQueMando} momento={m === "sin" || m === "trDef" ? "sin" : "con"} />}
                  />
                )}

                {/* ================== 1 · HISTORIA ================= */}

                {area === "historia" && (
                  <>
                    {/*
                      A ESTAS ALTURAS

                      Comparar tres partidos de este curso con treinta y ocho
                      del anterior no compara nada. Este interruptor recorta
                      todas las temporadas a los mismos partidos que lleva la
                      actual, en orden de calendario, y entonces la tabla sí
                      contesta a «¿cómo íbamos el año pasado por esta jornada?».
                    */}
                    <div className="mt-5 flex flex-wrap items-center gap-2">
                      <div className="flex flex-wrap items-center rounded-xl border border-white/10 bg-white/[0.03] p-0.5">
                        {[
                          { valor: false, rotulo: "La temporada entera" },
                          {
                            valor: true,
                            rotulo: `A estas alturas (${jugadosAhora} partidos)`,
                          },
                        ].map((opcion) => (
                          <button
                            key={opcion.rotulo}
                            type="button"
                            onClick={() => setAEstasAlturas(opcion.valor)}
                            aria-pressed={aEstasAlturas === opcion.valor}
                            disabled={jugadosAhora === 0}
                            className={`rounded-lg px-3 py-2 text-xs transition ${
                              aEstasAlturas === opcion.valor
                                ? "bg-[#C8A96B]/15 text-[#C8A96B]"
                                : "text-white/50 hover:text-white"
                            }`}
                          >
                            {opcion.rotulo}
                          </button>
                        ))}
                      </div>

                      <span className="text-[11px] text-white/35">
                        {aEstasAlturas
                          ? `Cada temporada, recortada a sus ${jugadosAhora} primeros partidos: es el mismo punto del curso en el que estamos en ${actual}.`
                          : "Cada temporada, con todos los partidos que se jugaron."}
                      </span>
                    </div>

                    <div className="mt-5">
                      <Panel
                        title="Temporada a temporada"
                        subtitle={
                          aEstasAlturas
                            ? `Cómo iba el Castilla en cada curso tras ${jugadosAhora} partidos`
                            : "Lo que ha hecho el Castilla en cada curso del que hay informes"
                        }
                        icon={History}
                      >
                        <div className="overflow-x-auto">
                          <table className="w-full min-w-[680px] text-sm">
                            <thead>
                              <tr className="text-left text-[11px] uppercase tracking-[0.16em] text-white/40">
                                {/* 19/10/2026: las siglas, explicadas al pasar por encima. */}
                                <th className="pb-2 pr-3 font-medium">Temporada</th>
                                <th className="pb-2 pr-3 text-right font-medium" title="Partidos jugados">PJ</th>
                                <th className="pb-2 pr-3 text-right font-medium" title="Ganados, empatados y perdidos">G-E-P</th>
                                {/* 19/10/2026, lo pidió el usuario: con «a estas alturas», los puntos que llevaba cada Castilla por esta jornada. */}
                                <th className="pb-2 pr-3 text-right font-medium" title="Puntos: 3 por victoria y 1 por empate, en esos partidos">Puntos</th>
                                <th className="pb-2 pr-3 text-right font-medium" title="Goles a favor y goles en contra">GF-GC</th>
                                <th className="pb-2 pr-3 text-right font-medium" title="Goles esperados por partido: lo que valían las ocasiones creadas">xG/partido</th>
                                <th className="pb-2 text-right font-medium" title="Goles marcados por partido menos xG por partido">Goles − xG/partido</th>
                              </tr>
                            </thead>

                            <tbody>
                              {resumenTemporadas.map((t) => {
                                const diff =
                                  t.xg === null
                                    ? null
                                    : t.gf / Math.max(1, t.partidos) - t.xg;

                                return (
                                  <tr
                                    key={t.temporada}
                                    className={`border-t border-white/[0.06] ${
                                      t.temporada === actual
                                        ? "bg-[#C8A96B]/[0.07]"
                                        : ""
                                    }`}
                                  >
                                    <td
                                      className="py-2 pr-3 font-semibold"
                                      style={{
                                        color:
                                          t.temporada === actual
                                            ? ORO
                                            : undefined,
                                      }}
                                    >
                                      {t.temporada}
                                    </td>
                                    <td className="py-2 pr-3 text-right tabular-nums text-white/70">
                                      {t.partidos}
                                    </td>
                                    <td className="py-2 pr-3 text-right tabular-nums text-white/70">
                                      {t.ganados}-{t.empates}-{t.perdidos}
                                    </td>
                                    <td className="py-2 pr-3 text-right font-semibold tabular-nums text-white/90" title={`${(puntosDe(t) / Math.max(1, t.partidos)).toFixed(2).replace(".", ",")} puntos por partido`}>
                                      {puntosDe(t)}
                                    </td>
                                    <td className="py-2 pr-3 text-right tabular-nums text-white/70">
                                      {t.gf}-{t.gc}
                                    </td>
                                    <td className="py-2 pr-3 text-right tabular-nums text-white/70">
                                      {formatea(t.xg, "decimal")}
                                    </td>
                                    <td
                                      className="py-2 text-right tabular-nums"
                                      style={{
                                        color:
                                          diff === null
                                            ? tinta(0.4)
                                            : diff >= 0
                                              ? "#1B9E77"
                                              : "#D95F02",
                                      }}
                                    >
                                      {diff === null
                                        ? "—"
                                        : `${diff >= 0 ? "+" : "−"}${Math.abs(diff).toFixed(2).replace(".", ",")}`}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>

                        <Explicativo><p className="mt-3 text-[11px] leading-relaxed text-white/40">
                          PJ: partidos jugados · G-E-P: ganados, empatados y
                          perdidos · Puntos: 3 por victoria y 1 por empate (con
                          «a estas alturas», los que llevaba por esta jornada) · GF-GC: goles a favor y en contra · xG
                          (goles esperados): lo que valían las ocasiones.
                          «Goles − xG» es lo que se marcó por partido por encima
                          de lo que valían las ocasiones. Sostenido en positivo
                          es acierto; en negativo, ocasiones que no se terminan.
                        </p></Explicativo>
                      </Panel>
                    </div>

                    {/*
                      UN CASTILLA CONTRA OTRO

                      La temporada elegida arriba contra la que se elija en
                      «Comparar con el Castilla de», métrica a métrica y por
                      fase. Con «a estas alturas» las dos entran con los mismos
                      partidos.
                    */}
                    {caraACaraTemporadas && (
                      <div className="mt-5">
                        <PanelTemporadasCaraACara
                          datos={caraACaraTemporadas}
                          fase={fase}
                          onFase={setFase}
                          aEstasAlturas={aEstasAlturas}
                        />
                      </div>
                    )}

                    <div className="mt-5">
                      <Panel
                        title="La métrica a lo largo del tiempo"
                        subtitle="Elige qué mirar. Una sola serie: dos escalas en un mismo dibujo harían decir a la gráfica lo que uno quiera."
                        icon={BarChart3}
                        action={
                          <div className="flex flex-wrap items-center gap-2">
                            <SelectorMetrica
                              valor={metricaHist}
                              onCambio={setMetricaHist}
                            />

                            <Button onClick={() => setPorPartido(!porPartido)}>
                              {porPartido
                                ? "Ver por temporadas"
                                : `Ver partido a partido (${laQueMando})`}
                            </Button>
                          </div>
                        }
                      >
                        <Evolucion
                          serie={serieHistorica}
                          unidad={metHist?.unidad ?? "decimal"}
                          media={
                            serieHistorica.length
                              ? serieHistorica
                                  .map((p) => p.valor)
                                  .filter((v): v is number => v !== null)
                                  .reduce((a, b, _, arr) => a + b / arr.length, 0)
                              : null
                          }
                        />

                        {metHist && (
                          <>
                            <Lectura>
                              {lecturaDeEvolucion(
                                serieHistorica,
                                metHist.unidad,
                                metHist.nombre,
                                metHist.mejorAlto,
                              ) ?? metHist.comoLeer}
                            </Lectura>

                            <p className="mt-2 text-[12px] leading-relaxed text-white/45">
                              <strong className="text-white/65">
                                {metHist.nombre}:
                              </strong>{" "}
                              {metHist.comoLeer}
                            </p>
                          </>
                        )}

                        {casaFuera && (
                          <div className="mt-4 grid gap-3 sm:grid-cols-2">
                            {[
                              { rotulo: "En casa", dato: casaFuera.casa },
                              { rotulo: "Fuera", dato: casaFuera.fuera },
                            ].map((lado) => (
                              <div
                                key={lado.rotulo}
                                className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5"
                              >
                                <p className="text-[11px] uppercase tracking-[0.16em] text-white/40">
                                  {lado.rotulo} · {lado.dato.n} partidos
                                </p>

                                <p className="mt-1 text-lg font-semibold tabular-nums text-white">
                                  {formatea(
                                    lado.dato.valor,
                                    metHist?.unidad ?? "decimal",
                                  )}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}
                      </Panel>
                    </div>

                    {/*
                      EL MISMO CRUCE, CON NUESTRAS TEMPORADAS

                      Los mismos mandos que en «Todos contra todos» —la
                      pregunta a la izquierda, los dos ejes a la derecha— pero
                      cambiando los puntos: aquí cada punto es un curso del
                      Castilla. La pregunta deja de ser «¿quién lo hace mejor?»
                      y pasa a ser «¿esto es de este año o llevamos años así?».
                    */}
                    <ParDeMetricas
                      titulo="Dos métricas a la vez, curso a curso"
                      subtitulo="Un punto por temporada del Castilla, con su año escrito. Las rayas son las medianas de nuestra propia historia."
                      puntos={puntosHistoria}
                      destacado={actual}
                      comparado={otraTemporada}
                      /* Aquí cada punto es un curso: sin el año no se sabe
                         cuál es cuál, y son seis, así que caben los seis. */
                      rotulaTodos
                      metricaX={metricaX}
                      metricaY={metricaY}
                      contraX={contraX}
                      contraY={contraY}
                      pregunta={pregunta}
                      onPregunta={eligePregunta}
                      onCambiaX={cambiaX}
                      onCambiaY={cambiaY}
                      nota={
                        aEstasAlturas
                          ? `Cada temporada entra con sus ${jugadosAhora} primeros partidos, así que ${actual} se compara con las demás en igualdad. En oro, el curso en marcha.`
                          : `En oro, ${actual}. Ojo: entra con los partidos que lleva, y las demás con todos; pon «a estas alturas» arriba para comparar en igualdad.`
                      }
                    />

                    {/* Y lo que sólo tiene Opta: cien partidos, casa y fuera. */}
                    <PanelOpta historico={datos.historico ?? []} />

                    {/* Nuestra salida contra la presión (18/11/2026): PPDA del rival contra nuestras pérdidas en campo propio, con el próximo rival sobre la recta. */}
                    <SalidaContraPresion />
                  </>
                )}

                {/* ================ 2 · CONTRA LA LIGA ============= */}

                {area === "liga" && (
                  <>
                    {nuestros.length === 0 ? (
                      <div className="mt-5">
                        <Notice tone="warn" title="Sin partidos del Castilla en esta temporada">
                          No hay informes del Castilla en {laQueMando}. Elige otra
                          temporada arriba.
                        </Notice>
                      </div>
                    ) : (
                      <>
                        <div className="mt-5 flex justify-end">
                          <ConmutadorVista vista={vistaLiga} onCambia={setVistaLiga} />
                        </div>
                        <Conclusiones
                          className="mt-3"
                          titulo={`El Castilla en ${laQueMando} · ${(FASES.find((f) => f.key === fase)?.label ?? "").toLowerCase()}`}
                          items={conclusionesCastilla}
                        />

                        {/*
                          LAS FASES DEL JUEGO

                          Cincuenta y siete barras seguidas no se leen: hay que
                          bajar tres pantallas para ver si se presiona bien. Con
                          balón, sin balón y balón parado es como se habla en la
                          caseta y como se reparte el entrenamiento, así que es
                          como se reparte la pantalla.
                        */}
                        <div className="mt-5 flex flex-wrap items-center gap-2">
                          <div className="flex flex-wrap items-center rounded-xl border border-white/10 bg-white/[0.03] p-0.5">
                            {FASES.map((f) => (
                              <button
                                key={f.key}
                                type="button"
                                onClick={() => setFase(f.key)}
                                aria-pressed={fase === f.key}
                                title={f.pregunta}
                                className={`rounded-lg px-3 py-2 text-xs transition ${
                                  fase === f.key
                                    ? "bg-[#C8A96B]/15 text-[#C8A96B]"
                                    : "text-white/50 hover:text-white"
                                }`}
                              >
                                {f.label}
                              </button>
                            ))}
                          </div>

                          <span className="text-[11px] text-white/35">
                            {FASES.find((f) => f.key === fase)?.pregunta}
                          </span>
                        </div>

                        {avisoMuestra && (
                          <p className="mt-3 text-[12px] text-amber-500/90">{avisoMuestra}</p>
                        )}

                        {/*
                          CÓMO SE LEE CADA FILA (19/10/2026). El «p73» y el
                          «4º/20» no se explicaban en ningún sitio, ni contra
                          quién se comparaba el Castilla.
                        */}
                        {/*
                          30/10/2026: el ejemplo del percentil es una fila real
                          de la pestaña abierta (antes «p73», que no salía en
                          pantalla), y se dice sobre cuántos partidos va.
                        */}
                        {(() => {
                          const ejemplo = percentiles.find((f) => {
                            const met = METRICA_POR_KEY.get(f.key);

                            return (
                              met?.fase === fase &&
                              met.mejorAlto !== null &&
                              f.percentil !== null &&
                              !(f.casos != null && f.casos < CASOS_MINIMOS)
                            );
                          });
                          const p = ejemplo?.percentil != null ? Math.round(ejemplo.percentil) : null;

                          return (
                            <p className="mt-3 text-[12px] leading-relaxed text-white/55">
                              Cada fila: la cifra del Castilla{unPartidoElegido ? " en ese partido" : `${modo === "total" ? " (acumulada en las de conteo)" : " por partido"}, en ${nuestros.length} ${nuestros.length === 1 ? "partido" : "partidos"}`} · «liga», la mediana de los {equiposLiga.length} equipos de {laQueMando}{compViva ? ` en ${compViva.replace(/^Spain\.\s*/, "")}` : ""} · el puesto · y el percentil
                              {ejemplo && p !== null ? (
                                <>
                                  : <strong className="text-white/75">P{p}</strong> en {ejemplo.nombre.toLowerCase()} es estar mejor que el {p} % de ellos
                                </>
                              ) : null}
                              . Verde, por encima de la mediana; naranja, por debajo; gris, métricas de estilo, donde no hay mejor ni peor. Pulsa el nombre de una métrica para ver qué mide.
                            </p>
                          );
                        })()}

                        {/* Los gráficos propios de cada fase. */}
                        <PanelesDeFase
                          fase={fase}
                          nuestros={nuestros}
                          deLaLiga={deLaLiga}
                          equiposLiga={equiposLiga}
                          modo={modo}
                          comparado={otroEquipo}
                        />

                        {/* Cara a cara con el equipo elegido, en esta fase. */}
                        {otroEquipo && (
                          <div className="mt-5">
                            <Panel
                              title={`Cara a cara con ${otroEquipo}`}
                              subtitle="Las métricas de esta fase en las que más nos separamos, con el puesto de cada uno en la liga"
                              icon={Swords}
                            >
                              <CaraACara
                                nuestras={percentiles}
                                suyas={percentilesOtro}
                                otro={otroEquipo}
                                fase={fase}
                              />
                            </Panel>
                          </div>
                        )}

                        {/* Visual: lo mejor y lo peor de la fase, con su conclusión en el título. */}
                        {ligaVisual &&
                          (() => {
                            const deFase = percentiles.filter((f) => METRICA_POR_KEY.get(f.key)?.fase === fase && f.mejorAlto !== null && f.percentil !== null && (f.casos == null || f.casos >= 10));
                            if (deFase.length < 4) return null;
                            const orden = [...deFase].sort((a, b) => (b.percentil ?? 0) - (a.percentil ?? 0));
                            const mejores = orden.slice(0, 4);
                            const peores = orden.slice(-4).reverse();
                            const altas = deFase.filter((f) => (f.percentil ?? 0) >= 60).length;
                            const bajas = deFase.filter((f) => (f.percentil ?? 0) <= 40).length;
                            return (
                              <div className="mt-5">
                                <Lamina>
                                  <TituloConclusion
                                    pregunta={`Lo mejor y lo peor del Castilla · ${(FASES.find((f) => f.key === fase)?.label ?? "").toLowerCase()}`}
                                    fuente={`Wyscout · ${laQueMando} · percentil contra los ${equiposLiga.length} equipos de la liga`}
                                  >
                                    {mejores[0].nombre} es lo más alto (P{Math.round(mejores[0].percentil ?? 0)}) y {peores[0].nombre.toLowerCase()} lo más bajo (P{Math.round(peores[0].percentil ?? 0)}): {altas} de {deFase.length} métricas por encima y {bajas} por debajo de la mitad de la liga
                                  </TituloConclusion>
                                  <div className="grid gap-x-6 lg:grid-cols-2">
                                    <div>
                                      <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: MEJOR }}>Donde más destaca</p>
                                      {mejores.map((fila) => (
                                        <BarraPercentil key={fila.key} fila={fila} otra={percentilesOtro.find((o) => o.key === fila.key) ?? null} nombreOtra={otroEquipo} />
                                      ))}
                                    </div>
                                    <div>
                                      <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: PEOR }}>Donde más flojea</p>
                                      {peores.map((fila) => (
                                        <BarraPercentil key={fila.key} fila={fila} otra={percentilesOtro.find((o) => o.key === fila.key) ?? null} nombreOtra={otroEquipo} />
                                      ))}
                                    </div>
                                  </div>
                                  <p className="mt-2 text-[11px] text-white/50">La lista entera, métrica a métrica, en «Detalle».</p>
                                </Lamina>
                              </div>
                            );
                          })()}

                        {/*
                          29/10/2026: el detalle son más de tres pantallas de alto. Una
                          barra fija con los bloques de esta fase (Valor gol, Creación,
                          Ocupación del área…) lleva a cada uno sin bajar a ciegas.
                        */}
                        {!ligaVisual && (() => {
                          const conFilas = GRUPOS.filter((grupo) =>
                            percentiles.some((f) => {
                              const met = METRICA_POR_KEY.get(f.key);

                              return met?.grupo === grupo && met?.fase === fase;
                            }),
                          );

                          if (conFilas.length < 2) return null;

                          return (
                            <nav
                              aria-label="Bloques de métricas"
                              className="sticky top-[var(--alto-cabecera,0px)] z-20 -mx-1 mt-5 flex min-w-0 gap-1.5 overflow-x-auto max-sm:pr-6 max-sm:[mask-image:linear-gradient(to_right,black_calc(100%-32px),transparent)] rounded-xl border border-white/10 bg-[#11161C] px-1.5 py-1.5"
                            >
                              {conFilas.map((grupo) => (
                                <a
                                  key={grupo}
                                  href={`#bloque-${grupo.toLowerCase().replace(/\s+/g, "-")}`}
                                  /* 01/12/2026: salto dentro de la página: enlace con «↓», sin caja (las cajas cambian de vista). */
                                  className="inline-flex shrink-0 items-center gap-1 px-1.5 py-1 text-[12px] text-white/70 underline decoration-white/25 decoration-dotted underline-offset-4 transition hover:text-white hover:decoration-[#C8A96B]"
                                >
                                  <span aria-hidden>↓</span>
                                  {grupo}
                                </a>
                              ))}
                            </nav>
                          );
                        })()}

                        {/* Y el detalle métrica a métrica. */}
                        {!ligaVisual && GRUPOS.map((grupo) => {
                          const filas = percentiles.filter((f) => {
                            const met = METRICA_POR_KEY.get(f.key);

                            return met?.grupo === grupo && met?.fase === fase;
                          });

                          if (filas.length === 0) return null;

                          const lectura = lecturaDeGrupo(filas);

                          return (
                            <div key={grupo} id={`bloque-${grupo.toLowerCase().replace(/\s+/g, "-")}`} className="mt-5 scroll-mt-16">
                              <Panel
                                title={grupo}
                                subtitle={
                                  otroEquipo
                                    ? `A la derecha, mejor (en las de estilo, más). La raya del centro es la mediana de la liga y la marca azul, ${otroEquipo}.`
                                    : "A la derecha, mejor (en las de estilo, más). La raya del centro es la mediana de la liga."
                                }
                                icon={Scale}
                              >
                                {filas.map((fila) => (
                                  <BarraPercentil
                                    key={fila.key}
                                    fila={fila}
                                    otra={percentilesOtro.find((o) => o.key === fila.key) ?? null}
                                    nombreOtra={otroEquipo}
                                  />
                                ))}

                                {lectura && (
                                  <Lectura>
                                    {lectura.resumen}{" "}
                                    {lectura.fuerte} {lectura.debil}
                                  </Lectura>
                                )}
                              </Panel>
                            </div>
                          );
                        })}
                      </>
                    )}
                  </>
                )}

                {/* ============== 3 · TODOS CONTRA TODOS =========== */}

                {area === "todos" && (
                  <>
                    <div className="mt-5">
                      <Panel
                        title="La liga, ordenada"
                        subtitle={
                          otroEquipo
                            ? `Cualquier métrica, los equipos de mejor a peor. El Castilla va en oro y ${otroEquipo}, en azul.`
                            : "Cualquier métrica, los equipos de mejor a peor. El Castilla va en oro; pulsa otro equipo para ponerlo al lado."
                        }
                        icon={BarChart3}
                        action={
                          <SelectorMetrica
                            valor={metricaTabla}
                            onCambio={setMetricaTabla}
                          />
                        }
                      >
                        <BarrasEquipos
                          filas={filasEquipos}
                          unidad={metTabla?.unidad ?? "decimal"}
                          mejorAlto={metTabla?.mejorAlto ?? null}
                          destacado={NOSOTROS}
                          comparado={otroEquipo}
                          alPulsar={(e) => e !== NOSOTROS && setComparado(e === otroEquipo ? "" : e)}
                        />

                        {metTabla && (
                          <>
                            <Lectura>
                              {lecturaDeLiga(filasEquipos, NOSOTROS, metTabla)}
                              {otroEquipo &&
                                ` ${lecturaFrenteA(filasEquipos, NOSOTROS, otroEquipo, metTabla)}`}
                            </Lectura>

                            <p className="mt-2 text-[12px] leading-relaxed text-white/45">
                              <strong className="text-white/65">
                                {metTabla.nombre}:
                              </strong>{" "}
                              {metTabla.comoLeer}
                              {metTabla.mejorAlto === false && (
                                <span className="text-white/35">
                                  {" "}
                                  Aquí el primero es el que menos tiene.
                                </span>
                              )}
                            </p>

                            {/* Fuente, base y aviso de muestra, al pie (07/11/2026). */}
                            {baseLiga && (
                              <p className="mt-2 text-[11px] leading-relaxed text-white/45">
                                Wyscout · {baseLiga.equipos} equipos · {baseLiga.partidos} cada uno · {modo === "total" ? "total de la temporada" : "media por partido"} · {metTabla.mejorAlto === null ? "ni más ni menos es mejor: describe el estilo" : metTabla.mejorAlto ? "más es mejor" : "menos es mejor"}.
                                {baseLiga.max < 15 && " Con tan pocas jornadas, entre dos equipos cercanos en la lista puede no haber diferencia real: fíjate en el tramo (arriba, en la media o abajo), no en el puesto exacto."}
                                {modo === "total" && baseLiga.min !== baseLiga.max && " En total, quien lleva más partidos suma más: para comparar, mejor por partido."}
                              </p>
                            )}
                          </>
                        )}
                      </Panel>
                    </div>

                    <ParDeMetricas
                      titulo="Dos métricas a la vez"
                      subtitulo="Un punto por equipo. Las rayas son las medianas: los cuatro cuadrantes son la lectura."
                      puntos={puntos}
                      destacado={NOSOTROS}
                      comparado={otroEquipo}
                      metricaX={metricaX}
                      metricaY={metricaY}
                      contraX={contraX}
                      contraY={contraY}
                      pregunta={pregunta}
                      onPregunta={eligePregunta}
                      onCambiaX={cambiaX}
                      onCambiaY={cambiaY}
                      nota={`${equiposLiga.length} equipos de ${laQueMando}. El Castilla va en oro${otroEquipo ? ` y ${otroEquipo}, en azul` : ""}.${conOpta?.nota ? ` ${conOpta.nota}` : ""}`}
                      fuentes={conOpta?.fuentes}
                      base={baseLiga ? `Wyscout · ${baseLiga.equipos} equipos · ${baseLiga.partidos} cada uno · ${modo === "total" ? "total" : "por partido"}${conOpta && (conOpta.fuentes.x === "opta" || conOpta.fuentes.y === "opta") ? " · xG, remates y PPDA de Opta" : ""}` : undefined}
                    />
                  </>
                )}

                {/* ========== 3 bis · LOS MÁS DESTACADOS ========== */}

                {area === "destacados" && (
                  <PanelDestacados
                    partidos={datos.partidos ?? []}
                    jugadores={datos.jugadores ?? []}
                    comparado={otroEquipo}
                  />
                )}

                {/* ========= 3 ter · GOLES A BALÓN PARADO ========= */}

                {area === "golesAbp" && (
                  <PanelGolesAbp
                    partidos={partidos}
                    temporada={laQueMando}
                    historico={datos.historico ?? []}
                    nosotros={NOSOTROS}
                    comparado={otroEquipo}
                    onVerRegistro={() => setArea("abp")}
                  />
                )}

                {/* ========= 3 quater · ABP DE LA CATEGORÍA ========= */}

                {area === "abpCategoria" && <PanelAbpCategoria />}
                {area === "abpOpta" && <PanelAbpOptaEquipos />}

                {/* ============= 4 · ACCIÓN POR ACCIÓN ============= */}

                {area === "eventos" && (
                  <>
                    {!evento ? (
                      <div className="mt-5">
                        <Notice tone="warn" title="No hay ningún log de eventos">
                          En <code>public/data/opta</code> no hay ningún{" "}
                          <code>export.json</code> con acciones. Los informes de
                          Wyscout son totales por partido; para saber quién hace
                          cada acción y en qué minuto hace falta el log de Opta.
                        </Notice>
                      </div>
                    ) : (
                      <>
                        {logs.length > 1 && (
                          <div className="mt-5 flex flex-wrap items-center gap-2">
                            <div className="flex flex-wrap items-center rounded-xl border border-white/10 bg-white/[0.03] p-0.5">
                              <button
                                type="button"
                                onClick={() => setElLog("todos")}
                                aria-pressed={elLog === "todos"}
                                className={`rounded-lg px-3 py-2 text-xs transition ${
                                  elLog === "todos"
                                    ? "bg-[#C8A96B]/15 text-[#C8A96B]"
                                    : "text-white/50 hover:text-white"
                                }`}
                              >
                                Los {logs.length} juntos
                              </button>

                              {logs.map((l) => {
                                const clave = `${l.fecha}|${l.rival}`;

                                return (
                                  <button
                                    key={clave}
                                    type="button"
                                    onClick={() => setElLog(clave)}
                                    aria-pressed={elLog === clave}
                                    className={`rounded-lg px-3 py-2 text-xs transition ${
                                      elLog === clave
                                        ? "bg-[#C8A96B]/15 text-[#C8A96B]"
                                        : "text-white/50 hover:text-white"
                                    }`}
                                  >
                                    {l.rival} · {l.resultado}
                                  </button>
                                );
                              })}
                            </div>

                            <span className="text-[11px] text-white/35">
                              {elLog === "todos"
                                ? "Todo el log sumado: es como se ve quién carga con el trabajo defensivo del curso."
                                : "Un solo partido: los tramos y el tiempo hasta el robo se leen partido a partido."}
                            </span>
                          </div>
                        )}

                        <PanelEventos partido={evento} titulo={tituloEvento} />
                      </>
                    )}
                  </>
                )}

                {/* ============= 5 · JUGADOR A JUGADOR ============ */}

                {area === "equipo" && <PanelEquipo liga={deLaLiga} jugadores={datos.jugadores ?? []} />}

                {/* Clasificación justa (13/11/2026): puntos reales contra xPts del grupo, Opta. */}
                {area === "equipo" && <ClasificacionJusta />}

                {/* Ocasiones que concede (19/11/2026): cuántos remates deja y de qué calidad, con su mapa. Opta. */}
                {area === "equipo" && <OcasionesConcedidas />}

                {/* Mapa de la liga con escudos (23/11/2026): altura defensiva contra xG por partido. Opta. */}
                {area === "equipo" && <AlturaOcasiones />}

                {area === "parecidos" && <PanelParecidos partidos={datos.partidos ?? []} />}

                {area === "individual" && (
                  <PanelIndividual jugadores={datos.jugadores ?? []} />
                )}

                {/*
                  EL ONCE POR TRES FUENTES

                  La misma alineación contada por Wyscout, por Opta y por el
                  cuerpo técnico. No se mezclan: cada una mide cosas distintas
                  con escalas distintas, y el conmutador es justo para poder
                  mirarlas una a una sin promediarlas.
                */}
                {area === "once" && (
                  <PanelOnce
                    jugadores={datos.jugadores ?? []}
                    eventos={datos.eventos ?? []}
                    nuestros={nuestros}
                    sistema={sistemaVivo}
                    competicion={compViva}
                  />
                )}

                {/* ============ 6 · NUESTRO BALÓN PARADO ========== */}

                {area === "abp" && <PanelAbpPropio />}

                {/* ========= 7 · ENTRENAMIENTO Y PARTIDO ========== */}

                {area === "transferencia" && (
                  <PanelTransferencia
                    nuestros={nuestros}
                    liga={deLaLiga}
                    equipos={equiposLiga}
                    temporada={laQueMando}
                    jugadores={datos.jugadores ?? []}
                  />
                )}
                </div>

                {/*
                  EL PIE

                  Antes esto eran dos paneles enteros —lo que falta en los
                  informes y el inventario de la carpeta— y ocupaban más que
                  algunos gráficos. Ahora es el inventario y nada más: de dónde
                  sale el dato se explica ya donde hace falta, en el aviso de
                  carpeta vacía.
                */}
                <Explicativo><p className="mt-8 border-t border-white/[0.06] pt-4 text-[11px] leading-relaxed text-white/35">
                  {area === "abp"
                    ? "Las cuatro hojas de balón parado del cuerpo técnico"
                    : area === "abpCategoria"
                      ? "Los eventos de Wyscout de cada partido de los dos grupos de la Primera RFEF"
                      : area === "abpOpta"
                      ? "Los remates de Opta de cada partido de los dos grupos de la Primera RFEF (opta:remates)"
                      : area === "transferencia"
                      ? "La hoja de microciclos y los informes de Wyscout"
                      : `${datos.fuentes?.wyscout.length ?? 0} informes de Wyscout y ${datos.fuentes?.opta.length ?? 0} descargas de Opta`}
                </p></Explicativo>
              </>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}

/* ------------------------------------------------------------------ */
/*  LOS GRÁFICOS PROPIOS DE CADA FASE                                  */
/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/*  LOS AGREGADOS DE OPTA                                              */
/* ------------------------------------------------------------------ */

/**
 * El Castilla contra la media de la categoría, con las columnas de Opta.
 *
 * La carpeta trae dos agregados que parecen el mismo y no lo son: uno de cien
 * partidos con reparto de casa y fuera —que es **toda la categoría**: los
 * duelos dan 50,0 % clavado y los goles a favor igualan a los de contra— y
 * otro del **Castilla**, con sus tres partidos y las mismas columnas.
 *
 * Que compartan columnas es lo que hace valioso el panel: pone al Castilla al
 * lado de la media de la liga en cosas que Wyscout no mide —conducciones
 * progresivas, uno contra uno, duración de la posesión, acierto de pase
 * saliendo desde atrás—. Todo por partido, que es la única manera de comparar
 * tres con cien.
 */
function PanelOpta({ historico }: { historico: HistoricoOpta[] }) {
  const [faseOpta, setFaseOpta] = useState<"con" | "sin" | "abp">("con");

  const liga = filasDe(historico, "liga");
  const nuestro = filasDe(historico, "nuestro");

  if (liga.length === 0 && nuestro.length === 0) {
    return (
      <div className="mt-5">
        <Notice tone="warn" title="Sin los agregados de Opta">
          En <code>public/data/opta</code> no hay ningún <code>Summary</code> ni{" "}
          <code>Defense</code> con acumulados. Son las descargas que traen la
          media de la categoría y el acumulado del Castilla.
        </Notice>
      </div>
    );
  }

  const rLiga = resumenOpta(liga, "TOTAL");
  const rNuestro = resumenOpta(nuestro, "TOTAL");

  const hayComparacion = liga.length > 0 && nuestro.length > 0;

  const suyas = METRICAS_OPTA.filter((m) => m.fase === faseOpta);
  const soloLiga = SOLO_LIGA.filter((m) => m.fase === faseOpta);

  const grupos = [...new Set(suyas.map((m) => m.grupo))];

  /* Cuántas posesiones duran cada cosa: el reparto, no el total. */
  const duracionNuestra: Trozo[] = DURACION_POSESION.map((t) => ({
    etiqueta: t.etiqueta,
    valor: valorOpta(nuestro, "TOTAL", t.columna) ?? 0,
  }));

  const duracionLiga: Trozo[] = DURACION_POSESION.map((t) => ({
    etiqueta: t.etiqueta,
    valor: valorOpta(liga, "TOTAL", t.columna) ?? 0,
  }));

  const origen: Trozo[] = ORIGEN_ESTRATEGIA.map((o) => ({
    etiqueta: o.nombre,
    valor: valorOpta(liga, "TOTAL", o.columna) ?? 0,
  }));

  const tramos = POSESION_POR_TRAMO.map((t) => ({
    etiqueta: t.etiqueta,
    valor: valorOpta(nuestro, "TOTAL", t.columna),
  }));

  return (
    <>
      {/* Quiénes son los dos que se comparan. */}
      <div className="mt-5">
        <Panel
          title="Los agregados de Opta"
          subtitle="El Castilla de esta temporada contra la media de la categoría, con columnas que Wyscout no tiene"
          icon={Database}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              {
                rotulo: "El Castilla",
                r: rNuestro,
                oro: true,
                pie: "Lo que llevamos de temporada",
              },
              {
                rotulo: "La categoría",
                r: rLiga,
                oro: false,
                pie: "Todos los equipos, sumados partido a partido",
              },
            ].map((lado) => (
              <div
                key={lado.rotulo}
                className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5"
                style={
                  lado.oro
                    ? { borderColor: "rgb(var(--rmcf-gold-rgb, 200 169 107) / .35)" }
                    : undefined
                }
              >
                <p
                  className="text-[11px] uppercase tracking-[0.16em]"
                  style={{ color: lado.oro ? ORO : tinta(0.4) }}
                >
                  {lado.rotulo} · {lado.r.partidos} partidos
                </p>

                <p className="mt-1 text-xl font-semibold tabular-nums text-white">
                  {lado.r.ganados}-{lado.r.empates}-{lado.r.perdidos}
                </p>

                <p className="mt-0.5 text-[11px] tabular-nums text-white/45">
                  {lado.r.golesFavor}-{lado.r.golesContra} en goles ·{" "}
                  {formatea(lado.r.xg, "decimal")} de xG
                </p>

                <p className="mt-1 text-[11px] text-white/35">{lado.pie}</p>
              </div>
            ))}
          </div>

          <Explicativo><p className="mt-3 text-[11px] leading-relaxed text-white/40">
            El agregado de cien partidos <strong className="text-white/60">no
            es el Castilla</strong>: es la categoría entera. Se reconoce porque
            los duelos dan un 50,0 % clavado y los goles a favor igualan a los
            goles en contra —la aritmética de sumar a los dos equipos de cada
            partido—. Sirve de listón, que es justo lo que faltaba para leer
            estas columnas.
          </p></Explicativo>
        </Panel>
      </div>

      {/* La comparación métrica a métrica. */}
      <div className="mt-5">
        <Panel
          title="Contra la media de la categoría"
          subtitle="Todo por partido: tres partidos contra cien no se comparan en totales"
          icon={Compass}
          action={
            <div className="flex flex-wrap items-center rounded-xl border border-white/10 bg-white/[0.03] p-0.5">
              {[
                { key: "con" as const, label: "Con balón" },
                { key: "sin" as const, label: "Sin balón" },
                { key: "abp" as const, label: "Balón parado" },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setFaseOpta(f.key)}
                  aria-pressed={faseOpta === f.key}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] transition ${
                    faseOpta === f.key
                      ? "bg-[#C8A96B]/15 text-[#C8A96B]"
                      : "text-white/50 hover:text-white"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          }
        >
          {!hayComparacion ? (
            <p className="text-[12px] leading-relaxed text-white/45">
              Falta uno de los dos agregados, así que no hay con qué comparar.
            </p>
          ) : (
            <>
              <div className="mb-3 flex items-center gap-4 text-[11px] uppercase tracking-[0.16em]">
                <span className="flex items-center gap-1.5" style={{ color: ORO }}>
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-[2px]"
                    style={{ background: ORO }}
                  />
                  El Castilla
                </span>

                <span className="flex items-center gap-1.5 text-white/40">
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-[2px]"
                    style={{ background: tinta(0.28) }}
                  />
                  La categoría
                </span>
              </div>

              <div className="space-y-5">
                {grupos.map((grupo) => (
                  <div key={grupo} className="min-w-0">
                    <p className="mb-2 text-[11px] uppercase tracking-[0.16em] text-white/40">
                      {grupo}
                    </p>

                    <div className="space-y-2.5">
                      {suyas
                        .filter((m) => m.grupo === grupo)
                        .map((m) => (
                          <FilaContraLaLiga
                            key={m.columna}
                            metrica={m}
                            nuestro={porPartidoOpta(nuestro, "TOTAL", m)}
                            liga={porPartidoOpta(liga, "TOTAL", m)}
                            casa={porPartidoOpta(liga, "Home", m)}
                            fuera={porPartidoOpta(liga, "Away", m)}
                          />
                        ))}
                    </div>
                  </div>
                ))}
              </div>

              <Lectura>{lecturaDeOpta(suyas, nuestro, liga)}</Lectura>
            </>
          )}

          <Explicativo><p className="mt-3 text-[11px] leading-relaxed text-white/40">
            Pulsa una métrica para ver cómo se lee y cuánto cambia en la
            categoría entre jugar en casa y jugar fuera. Con{" "}
            {rNuestro.partidos} partidos nuestros, esto son indicios: sirve para
            decidir qué mirar en el vídeo, no para cerrar una conclusión.
          </p></Explicativo>
        </Panel>
      </div>

      {/* Lo que sólo se sabe de la categoría. */}
      {soloLiga.length > 0 && (
        <div className="mt-5">
          <Panel
            title="Cómo es la categoría"
            subtitle="Columnas que sólo trae el agregado de la liga: no hay con qué compararnos, pero dan el listón"
            icon={Scale}
          >
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {soloLiga.map((m) => (
                <div
                  key={m.columna}
                  className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5"
                >
                  <p className="text-[11px] uppercase tracking-[0.16em] text-white/40">
                    {m.nombre}
                  </p>

                  <p className="mt-1 text-lg font-semibold tabular-nums text-white">
                    {formatea(porPartidoOpta(liga, "TOTAL", m), m.unidad)}
                  </p>

                  <Explicativo><p className="mt-1 text-[11px] leading-relaxed text-white/35">
                    {m.comoLeer}
                  </p></Explicativo>
                </div>
              ))}
            </div>

            <Explicativo><p className="mt-3 text-[11px] leading-relaxed text-white/40">
              Los valores que no son porcentaje van por partido. Es lo normal en
              esta categoría: un número nuestro sólo significa algo al lado de
              esto.
            </p></Explicativo>
          </Panel>
        </div>
      )}

      {/* La duración de las posesiones y el balón parado. */}
      <div className="mt-5 grid min-w-0 gap-5 lg:grid-cols-2">
        <Panel
          title="Cuánto dura cada posesión"
          subtitle="Lo más cerca que llega el informe a «cuánto tiempo con balón hace falta para llegar»"
          icon={Clock}
        >
          {duracionNuestra.some((t) => t.valor > 0) ? (
            <Composicion
              trozos={duracionNuestra}
              trozosLiga={
                duracionLiga.some((t) => t.valor > 0) ? duracionLiga : undefined
              }
              rotulo="El Castilla"
              rotuloLiga="La categoría"
              lectura={lecturaDeComposicion(duracionNuestra, duracionLiga, {
                sustantivo: "posesiones",
                verbo: "duran",
                trozo: "duración",
              })}
            />
          ) : (
            <p className="py-8 text-center text-[12px] text-white/35">
              Esta descarga no trae el reparto por duración.
            </p>
          )}

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {tramos.map((t) => (
              <div
                key={t.etiqueta}
                className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5"
              >
                <p className="text-[11px] uppercase tracking-[0.16em] text-white/40">
                  Posesión {t.etiqueta}
                </p>

                <p className="mt-1 text-lg font-semibold tabular-nums text-white">
                  {formatea(t.valor, "porcentaje")}
                </p>
              </div>
            ))}
          </div>

          <Explicativo><p className="mt-3 text-[11px] leading-relaxed text-white/40">
            La posesión por tramos es sólo nuestra: en el agregado de la
            categoría da 50 % en los tres, porque suma a los dos equipos de cada
            partido y la posesión de uno es la del otro al revés.
          </p></Explicativo>
        </Panel>

        <Panel
          title="De dónde salen los goles de estrategia"
          subtitle="El reparto en la categoría: el listón de cuánto renta cada ensayo"
          icon={Flag}
        >
          <Composicion
            trozos={origen}
            rotulo="La categoría"
            lectura={lecturaDeComposicion(origen, undefined, {
              sustantivo: "goles de balón parado",
              verbo: "llegan de",
              trozo: "vía",
            })}
          />

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {[
              { rotulo: "Córners por partido", columna: "Corners" },
              { rotulo: "xG de córner por partido", columna: "xGCrnrs" },
            ]
              .map((c) => {
                const met = OPTA_POR_COLUMNA.get(c.columna);

                return met
                  ? {
                      rotulo: c.rotulo,
                      nuestro: porPartidoOpta(nuestro, "TOTAL", met),
                      liga: porPartidoOpta(liga, "TOTAL", met),
                    }
                  : null;
              })
              .filter((c): c is NonNullable<typeof c> => c !== null)
              .map((c) => (
              <div
                key={c.rotulo}
                className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5"
              >
                <p className="text-[11px] uppercase tracking-[0.16em] text-white/40">
                  {c.rotulo}
                </p>

                <p
                  className="mt-1 text-xl font-semibold tabular-nums"
                  style={{ color: ORO }}
                >
                  {formatea(c.nuestro, "decimal")}
                </p>

                <p className="mt-0.5 text-[11px] tabular-nums text-white/35">
                  la categoría, {formatea(c.liga, "decimal")}
                </p>
              </div>
            ))}
          </div>

          <Explicativo><p className="mt-3 text-[11px] leading-relaxed text-white/40">
            Sacar muchos córners y no sacarles xG es un problema de ensayo, no
            de volumen: la primera cifra la da el ataque y la segunda, el
            entrenamiento.
          </p></Explicativo>
        </Panel>
      </div>
    </>
  );
}

/**
 * Una métrica del Castilla al lado de la media de la categoría.
 *
 * Dos barras en la misma escala —la nuestra en oro, la de la liga apagada— y
 * la diferencia en tanto por ciento **con el sentido de la métrica puesto**:
 * en regates sufridos o en amarillas, tener menos sale en verde.
 */
function FilaContraLaLiga({
  metrica,
  nuestro,
  liga,
  casa,
  fuera,
}: {
  metrica: MetricaOpta;
  nuestro: number | null;
  liga: number | null;
  casa: number | null;
  fuera: number | null;
}) {
  const [abierto, setAbierto] = useState(false);

  const tope = Math.max(nuestro ?? 0, liga ?? 0, 0.0001);

  const dif = contraLaMedia(nuestro, liga, metrica.mejorAlto);

  /*
  | 19/10/2026: `dif` lleva el sentido puesto, así que en las de «menos es
  | mejor» tener un 20 % MENOS amarillas salía como «+20 % sobre la media», al
  | lado de dos barras que decían lo contrario. Se escribe el porcentaje tal
  | cual (como en el campograma) y el juicio va en palabra y en color.
  */
  const bruta = dif === null ? null : metrica.mejorAlto === false ? -dif : dif;

  return (
    <div className="min-w-0">
      <button
        type="button"
        onClick={() => setAbierto(!abierto)}
        aria-expanded={abierto}
        className="flex w-full items-baseline justify-between gap-3 text-left"
      >
        <span className="min-w-0 truncate text-[12.5px] text-white/70">
          {metrica.nombre}
          {metrica.mejorAlto === false && (
            <span className="ml-1.5 text-[11px] text-white/40">(menos es mejor)</span>
          )}
          {metrica.mejorAlto === null && (
            <span className="ml-1.5 text-[11px] text-white/40">(estilo)</span>
          )}
        </span>

        <span className="shrink-0 text-[11px] tabular-nums">
          {dif === null || bruta === null ? (
            <span className="text-white/30">—</span>
          ) : (
            <span
              style={{
                color:
                  metrica.mejorAlto === null
                    ? tinta(0.45)
                    : dif >= 0
                      ? MEJOR
                      : PEOR,
              }}
            >
              {bruta >= 0 ? "+" : ""}
              {bruta.toFixed(0)} % que la media
              {metrica.mejorAlto === null ? "" : dif >= 0 ? " · mejor" : " · peor"}
            </span>
          )}
        </span>
      </button>

      <div className="mt-1.5 space-y-1">
        {[
          { rotulo: "Nosotros", valor: nuestro, oro: true },
          { rotulo: "Liga", valor: liga, oro: false },
        ].map((lado) => (
          <div key={lado.rotulo} className="flex items-center gap-2">
            <span className="w-16 shrink-0 text-[11px] uppercase tracking-[0.12em] text-white/35">
              {lado.rotulo}
            </span>

            <span className="h-2.5 min-w-0 flex-1">
              <span
                className="block h-2.5 rounded-[3px]"
                style={{
                  width: `${((lado.valor ?? 0) / tope) * 100}%`,
                  background: lado.oro ? ORO : tinta(0.28),
                }}
              />
            </span>

            <span className="w-16 shrink-0 text-right text-[11px] tabular-nums text-white/60">
              {formatea(lado.valor, metrica.unidad)}
            </span>
          </div>
        ))}
      </div>

      {abierto && (
        <div className="mt-1.5 rounded-lg border border-white/[0.08] bg-white/[0.02] px-2.5 py-2">
          <p className="text-[11px] leading-relaxed text-white/50">
            {metrica.comoLeer}
          </p>

          {casa !== null && fuera !== null && (
            <p className="mt-1.5 text-[11px] tabular-nums text-white/35">
              En la categoría: {formatea(casa, metrica.unidad)} en casa contra{" "}
              {formatea(fuera, metrica.unidad)} fuera.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Lo que dice el conjunto de una fase.
 *
 * Se calcula con los mismos números del dibujo: dónde estamos más por encima
 * de la categoría y dónde más por debajo, con el sentido de cada métrica ya
 * puesto.
 */
function lecturaDeOpta(
  metricas: MetricaOpta[],
  nuestro: AmbitoOpta[],
  liga: AmbitoOpta[],
) {
  const con = metricas
    .map((m) => ({
      metrica: m,
      dif: contraLaMedia(
        porPartidoOpta(nuestro, "TOTAL", m),
        porPartidoOpta(liga, "TOTAL", m),
        m.mejorAlto,
      ),
    }))
    .filter(
      (x): x is { metrica: MetricaOpta; dif: number } =>
        x.dif !== null && x.metrica.mejorAlto !== null,
    );

  if (con.length === 0) return "No hay bastantes columnas comunes para comparar.";

  const orden = [...con].sort((a, b) => b.dif - a.dif);

  const mejor = orden[0];
  const peor = orden[orden.length - 1];

  const porEncima = con.filter((x) => x.dif > 0).length;

  /* 19/10/2026: en palabras («un 20 % mejor») y no con signo, que en las de
     «menos es mejor» el signo orientado se leía al revés que el número. */
  const juicio = (d: number) =>
    `un ${Math.abs(d).toFixed(0)} % ${d >= 0 ? "mejor" : "peor"} que la media`;

  return `De ${con.length} métricas con un sentido claro, el Castilla está mejor que la categoría en ${porEncima}. Lo más destacado, ${mejor.metrica.nombre.toLowerCase()} (${juicio(mejor.dif)}); lo más flojo, ${peor.metrica.nombre.toLowerCase()} (${juicio(peor.dif)}).`;
}

/* ------------------------------------------------------------------ */
/*  LA PAREJA: LA PREGUNTA Y EL CRUCE                                  */
/* ------------------------------------------------------------------ */

/**
 * Dos bloques en paralelo que miran el mismo par de métricas.
 *
 * A la izquierda se llega por la pregunta —«¿entramos al área o nos quedamos
 * en la frontal?»— y a la derecha por los dos selectores. **No son dos vistas
 * distintas del dato: son dos puertas a la misma.** El par vive fuera de los
 * dos, así que elegir una pregunta mueve los selectores y tocar un selector
 * apaga la pregunta.
 *
 * Se usa dos veces con los mismos mandos y puntos distintos: en la liga cada
 * punto es un equipo; en nuestra historia, una temporada del Castilla.
 */
function ParDeMetricas({
  titulo,
  subtitulo,
  puntos,
  destacado,
  metricaX,
  metricaY,
  contraX,
  contraY,
  pregunta,
  onPregunta,
  onCambiaX,
  onCambiaY,
  nota,
  rotulaTodos = false,
  comparado,
  base,
  fuentes,
}: {
  /** Fuente y muestra, al pie del dibujo y en la lectura (07/11/2026). */
  base?: string;
  titulo: string;
  subtitulo: string;
  puntos: { equipo: string; x: number; y: number }[];
  destacado: string;
  /** El segundo punto resaltado, en azul. */
  comparado?: string;
  metricaX: string;
  metricaY: string;
  contraX: boolean;
  contraY: boolean;
  pregunta: string | null;
  onPregunta: (p: Pregunta) => void;
  onCambiaX: (key: string) => void;
  onCambiaY: (key: string) => void;
  /** Lo que hay que saber de estos puntos en concreto. */
  nota?: string;
  /** Escribe el rótulo de todos los puntos: en nuestra historia, el año. */
  rotulaTodos?: boolean;
  /** De qué fuente sale cada eje (10/11/2026): «· Opta» junto al eje que manda Opta. */
  fuentes?: { x?: Fuente; y?: Fuente };
}) {
  const metX = METRICA_POR_KEY.get(metricaX);
  const metY = METRICA_POR_KEY.get(metricaY);

  return (
    <div data-dos-metricas className="mt-5 grid min-w-0 items-start gap-5 xl:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <Panel
        title="Pregúntaselo"
        subtitle="Por momento del juego. Al elegir una, se rellenan los dos ejes de al lado."
        icon={Compass}
      >
        <BateriaDePreguntas
          activa={pregunta}
          onElegir={onPregunta}
          metricaX={metricaX}
          metricaY={metricaY}
          contraX={contraX}
          contraY={contraY}
          fuentes={fuentes}
        />
      </Panel>

      <Panel
        title={titulo}
        subtitle={subtitulo}
        icon={Users}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <SelectorMetrica valor={metricaX} onCambio={onCambiaX} rotulo="Eje X" />

            <SelectorMetrica valor={metricaY} onCambio={onCambiaY} rotulo="Eje Y" />
          </div>
        }
      >
        {puntos.length < 3 ? (
          <p className="py-10 text-center text-[12px] text-white/35">
            {/* 19/10/2026: el vacío dice qué hacer, no sólo que está vacío. */}
            Con menos de tres {rotulaTodos ? "temporadas" : "equipos"} con dato
            en las dos métricas no hay dibujo que leer. Prueba con otra pareja
            de métricas{rotulaTodos ? "" : " u otra temporada"}.
          </p>
        ) : (
          <>
            <Dispersion
              puntos={puntos}
              etiquetaX={rotuloDeEje(metX?.nombre ?? "", contraX)}
              etiquetaY={rotuloDeEje(metY?.nombre ?? "", contraY)}
              unidadX={metX?.unidad ?? "decimal"}
              unidadY={metY?.unidad ?? "decimal"}
              destacado={destacado}
              comparado={comparado}
              rotulaTodos={rotulaTodos}
              cadaPunto={rotulaTodos ? "temporada del Castilla" : "equipo"}
              medianasDe={rotulaTodos ? "de nuestras temporadas" : "de la liga"}
            />

            {base && <p className="mt-1 text-[11px] text-white/45">{base}.</p>}

            {metX && metY && (
              <Lectura>
                {lecturaDeDispersion(puntos, destacado, metX, metY, base)}
              </Lectura>
            )}
          </>
        )}

        {(contraX || contraY) && (
          <Explicativo><p className="mt-2 text-[11px] leading-relaxed text-white/40">
            Los ejes marcados «del rival» no son columnas del informe: salen de
            la fila del contrario de cada partido, que el informe también trae.
            Es la única manera de contestar a «cuánto concedemos».
          </p></Explicativo>
        )}

        {nota && (
          <Explicativo><p className="mt-2 text-[11px] leading-relaxed text-white/40">{nota}</p></Explicativo>
        )}
      </Panel>
    </div>
  );
}

/** Suma una columna en un grupo de partidos. `null` si no hay ninguna. */
function suma(filas: FilaPartido[], columna: string) {
  let total = 0;
  let hay = false;

  for (const fila of filas) {
    const v = fila.datos[columna];

    if (v === undefined) continue;

    total += v;
    hay = true;
  }

  return hay ? total : null;
}

/**
 * Lo mismo, por partido: es lo que se compara entre equipos.
 *
 * Con `modo: "total"` devuelve la suma sin dividir. Estas barras cuentan
 * acciones —remates por origen, pases por tipo, córners a favor y en contra—,
 * así que sumarlas sí significa algo; si no obedecieran al conmutador, la misma
 * pantalla estaría enseñando totales arriba y medias aquí abajo.
 */
const porPartido = (
  filas: FilaPartido[],
  columna: string,
  modo: ModoValor = "promedio",
) => {
  const total = suma(filas, columna);

  if (total === null || filas.length === 0) return 0;

  return modo === "total" ? total : total / filas.length;
};

/**
 * Lo que cada fase pide y el percentil no da.
 *
 * Con balón interesa **de dónde salen los remates** y **cómo se reparte el
 * pase**: son composiciones, y una barra apilada las cuenta de un vistazo. Sin
 * balón interesa **dónde se roba y dónde se pierde**, que es la misma forma. Y
 * el balón parado es, por naturaleza, **a favor contra en contra**: sacamos
 * nueve córners y concedemos cinco.
 *
 * La distribución partido a partido va en las tres: una media de nueve córners
 * puede ser nueve todas las semanas o veinte un día y cuatro el resto, y son
 * dos equipos distintos.
 */
function PanelesDeFase({
  fase,
  nuestros,
  deLaLiga,
  equiposLiga,
  modo,
  comparado = "",
}: {
  fase: Fase;
  nuestros: FilaPartido[];
  deLaLiga: FilaPartido[];
  equiposLiga: string[];
  modo: ModoValor;
  /** El equipo elegido arriba: su reparto va en una tercera barra, en azul. */
  comparado?: string;
}) {
  const suyos = comparado ? deLaLiga.filter((p) => p.equipo === comparado) : [];

  /** El mismo reparto, sobre todos los equipos de la liga. */
  const enLaLiga = (columna: string) => {
    const valores = equiposLiga
      .map((e) => porPartido(deLaLiga.filter((p) => p.equipo === e), columna, modo))
      .filter((v) => Number.isFinite(v));

    return mediana(valores) ?? 0;
  };

  const composicion = (
    partes: { etiqueta: string; columna: string }[],
  ): { nuestra: Trozo[]; liga: Trozo[]; otro?: Trozo[] } => ({
    nuestra: partes.map((p) => ({
      etiqueta: p.etiqueta,
      valor: porPartido(nuestros, p.columna, modo),
    })),
    otro: suyos.length
      ? partes.map((p) => ({
          etiqueta: p.etiqueta,
          valor: porPartido(suyos, p.columna, modo),
        }))
      : undefined,
    liga: partes.map((p) => ({
      etiqueta: p.etiqueta,
      valor: enLaLiga(p.columna),
    })),
  });

  /* ------------------------------ CON BALÓN ----------------------- */

  if (fase === "con") {
    const origen = composicion([
      { etiqueta: "Ataque posicional", columna: "Ataques posicionales · con remate" },
      { etiqueta: "Balón parado", columna: "Jugadas a balón parado · con remate" },
      { etiqueta: "Contraataque", columna: "Contraataques · con remate" },
    ]);

    const pase = composicion([
      { etiqueta: "Adelante", columna: "Pases hacia adelante" },
      { etiqueta: "En horizontal", columna: "Pases laterales" },
      { etiqueta: "Atrás", columna: "Pases hacia atrás" },
    ]);

    return (
      <>
        <div className="mt-5 grid min-w-0 gap-5 lg:grid-cols-2">
          <Panel
            title="De dónde salen los remates"
            subtitle="El mismo volumen puede venir de tres sitios muy distintos"
            icon={Target}
          >
            <Composicion
              trozos={origen.nuestra}
              trozosLiga={origen.liga}
              trozosOtro={origen.otro}
              rotuloOtro={comparado}
              lectura={lecturaDeComposicion(origen.nuestra, origen.liga, {
                sustantivo: "remates",
                verbo: "nacen de",
                trozo: "vía",
              })}
            />
            {/* 30/10/2026: la base de cada trozo, en remates de verdad (análisis: «Contraataque 0,0» no decía sobre cuántos). */}
            {nuestros.length > 0 ? (
              <p className="mt-2 text-[11px] leading-relaxed text-white/55">
                {`En ${nuestros.length} ${nuestros.length === 1 ? "partido" : "partidos"}: ${[
                  ["de ataque posicional", "Ataques posicionales · con remate", "Ataques posicionales"],
                  ["a balón parado", "Jugadas a balón parado · con remate", "Jugadas a balón parado"],
                  ["de contraataque", "Contraataques · con remate", "Contraataques"],
                ]
                  .map(([que, conRemate, todos]) => {
                    const n = Math.round(porPartido(nuestros, conRemate, "total"));
                    const de = Math.round(porPartido(nuestros, todos, "total"));

                    return de > 0 ? `${n} de ${de} ${que}` : `${n} ${que}`;
                  })
                  .join(" · ")} acaban en remate.`}
              </p>
            ) : null}
          </Panel>

          <Panel
            title="Hacia dónde va el pase"
            subtitle="Adelante, de lado o atrás: el reparto dibuja la intención"
            icon={Compass}
          >
            <Composicion
              trozos={pase.nuestra}
              trozosLiga={pase.liga}
              trozosOtro={pase.otro}
              rotuloOtro={comparado}
              lectura={lecturaDeComposicion(pase.nuestra, pase.liga, {
                sustantivo: "pases",
                verbo: "van",
                trozo: "dirección",
              })}
            />
            {/*
            | 30/10/2026: el reparto es sobre los pases con dirección (adelante,
            | lado, atrás) y «Juego horizontal %» sobre todos los pases: 48 % y
            | 40,8 % no se contradicen, pero había que decirlo (fútbol).
            */}
            {(() => {
              const conDireccion =
                porPartido(nuestros, "Pases hacia adelante", modo) +
                porPartido(nuestros, "Pases laterales", modo) +
                porPartido(nuestros, "Pases hacia atrás", modo);
              const todos = porPartido(nuestros, "Pases", modo);

              if (!conDireccion || !todos || todos <= conDireccion) return null;

              const n = (v: number) => v.toLocaleString("es-ES", { maximumFractionDigits: 0 });

              return (
                <p className="mt-2 text-[11px] leading-relaxed text-white/55">
                  Sobre {n(conDireccion)} pases con dirección{modo === "total" ? "" : " por partido"}, de {n(todos)}. «Juego horizontal %», en la tabla, va sobre todos los pases.
                </p>
              );
            })()}
          </Panel>
        </div>

        <div className="mt-5">
          <DistribucionDeMetrica
            key={fase}
            claveInicial="xg"
            fase="con"
            nuestros={nuestros}
            deLaLiga={deLaLiga}
            equiposLiga={equiposLiga}
              comparado={comparado}
          />
        </div>
      </>
    );
  }

  /* ------------------------------ SIN BALÓN ----------------------- */

  if (fase === "sin") {
    const robos = composicion([
      { etiqueta: "Campo rival", columna: "Balones recuperados · altos" },
      { etiqueta: "Zona media", columna: "Balones recuperados · medios" },
      { etiqueta: "Campo propio", columna: "Balones recuperados · bajos" },
    ]);

    const perdidas = composicion([
      { etiqueta: "Campo rival", columna: "Balones perdidos · altos" },
      { etiqueta: "Zona media", columna: "Balones perdidos · medios" },
      { etiqueta: "Campo propio", columna: "Balones perdidos · bajos" },
    ]);

    return (
      <>
        <div className="mt-5 grid min-w-0 gap-5 lg:grid-cols-2">
          <Panel
            title="Dónde se roba"
            subtitle="El volumen de robos no dice nada sin la altura"
            icon={ShieldCheck}
          >
            <Composicion
              trozos={robos.nuestra}
              trozosLiga={robos.liga}
              trozosOtro={robos.otro}
              rotuloOtro={comparado}
              lectura={lecturaDeComposicion(robos.nuestra, robos.liga, {
                sustantivo: "recuperaciones",
                verbo: "se producen en",
                trozo: "zona",
              })}
            />
          </Panel>

          <Panel
            title="Dónde se pierde"
            subtitle="Las pérdidas en campo propio son las caras: cada una es una transición del rival"
            icon={AlertTriangle}
          >
            <Composicion
              trozos={perdidas.nuestra}
              trozosLiga={perdidas.liga}
              trozosOtro={perdidas.otro}
              rotuloOtro={comparado}
              lectura={lecturaDeComposicion(perdidas.nuestra, perdidas.liga, {
                sustantivo: "pérdidas",
                verbo: "se producen en",
                trozo: "zona",
              })}
            />
          </Panel>
        </div>

        <div className="mt-5">
          <DistribucionDeMetrica
            key={fase}
            claveInicial="ppda"
            fase="sin"
            nuestros={nuestros}
            deLaLiga={deLaLiga}
            equiposLiga={equiposLiga}
              comparado={comparado}
          />
        </div>
      </>
    );
  }

  /* ---------------------------- BALÓN PARADO ---------------------- */

  if (fase === "abp") {
    const claves = [
      { key: "abp", masEsMejor: true },
      { key: "corners", masEsMejor: true },
      { key: "cornersRemate", masEsMejor: true },
      { key: "faltasTiro", masEsMejor: true },
      { key: "abpRemate", masEsMejor: true },
      { key: "duelosAereos", masEsMejor: true },
    ];

    const pares: ParEnfrentado[] = claves
      .map(({ key, masEsMejor }) => {
        const met = METRICA_POR_KEY.get(key);

        if (!met) return null;

        const { aFavor, enContra } = aFavorYEnContra(met, nuestros, deLaLiga);

        return {
          etiqueta: met.nombre,
          aFavor,
          enContra,
          unidad: met.unidad,
          masEsMejor,
        };
      })
      .filter((p): p is ParEnfrentado => p !== null);

    const reparto = composicion([
      { etiqueta: "Córners", columna: "Córneres" },
      { etiqueta: "Faltas", columna: "Tiros libres" },
      { etiqueta: "Penaltis", columna: "Penaltis" },
    ]);

    return (
      <>
        <div className="mt-5">
          <Panel
            title="Lo nuestro contra lo suyo"
            subtitle="El balón parado es la única fase que se puede comparar de tú a tú: el informe trae también las filas del rival de cada partido"
            icon={Swords}
          >
            <Enfrentado pares={pares} lectura={lecturaDeEnfrentado(pares)} />
          </Panel>
        </div>

        <div className="mt-5 grid min-w-0 gap-5 lg:grid-cols-2">
          <Panel
            title="De qué son las jugadas"
            subtitle="Córners, faltas y penaltis no se entrenan igual ni valen lo mismo"
            icon={Flag}
          >
            <Composicion
              trozos={reparto.nuestra}
              trozosLiga={reparto.liga}
              trozosOtro={reparto.otro}
              rotuloOtro={comparado}
              lectura={lecturaDeComposicion(reparto.nuestra, reparto.liga, {
                sustantivo: "jugadas a balón parado",
                verbo: "son",
                trozo: "vía",
              })}
            />
          </Panel>

          <Panel
            title="Cuánto pesa la estrategia"
            subtitle="Qué parte de todo lo que se remata nace de una jugada parada"
            icon={Percent}
          >
            <DistribucionDeMetrica
              key={fase}
              claveInicial="cuotaRematesAbp"
              fase="abp"
              nuestros={nuestros}
              deLaLiga={deLaLiga}
              equiposLiga={equiposLiga}
              comparado={comparado}
              sinPanel
            />
          </Panel>
        </div>
      </>
    );
  }

  return null;
}

/**
 * La misma métrica, partido a partido.
 *
 * Va aparte porque es la pregunta que sigue siempre a un percentil: «vale, la
 * media está bien, pero ¿lo hacemos todas las semanas?».
 */
function DistribucionDeMetrica({
  claveInicial,
  fase,
  nuestros,
  deLaLiga,
  equiposLiga,
  sinPanel,
  comparado = "",
}: {
  claveInicial: string;
  fase: Fase;
  nuestros: FilaPartido[];
  deLaLiga: FilaPartido[];
  equiposLiga: string[];
  sinPanel?: boolean;
  comparado?: string;
}) {
  const [clave, setClave] = useState(claveInicial);

  const met = METRICA_POR_KEY.get(clave) ?? METRICA_POR_KEY.get(claveInicial)!;

  const puntos = [...nuestros]
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
    .map((fila) => ({
      etiqueta: `${fila.fecha.slice(8, 10)}/${fila.fecha.slice(5, 7)} · ${fila.rival}`,
      valor: valorEnPartido(met, fila),
      nota: `${fila.golesFavor}-${fila.golesContra}`,
    }))
    .filter((p): p is { etiqueta: string; valor: number; nota: string } =>
      p.valor !== null,
    );

  const referencia = mediana(
    equiposLiga
      .map((e) => valorEnGrupo(met, deLaLiga.filter((p) => p.equipo === e)))
      .filter((v): v is number => v !== null),
  );

  const cuerpo = (
    <Distribucion
      puntos={puntos}
      unidad={met.unidad}
      referencia={referencia}
      referenciaOtra={
        comparado
          ? valorEnGrupo(met, deLaLiga.filter((p) => p.equipo === comparado))
          : null
      }
      etiquetaOtra={comparado ? `media de ${comparado}` : undefined}
      lectura={lecturaDeDistribucion(puntos, met.unidad, met.nombre, met.mejorAlto)}
    />
  );

  if (sinPanel) {
    return (
      <>
        <div className="mb-2">
          <SelectorMetrica valor={clave} onCambio={setClave} soloFase={fase} />
        </div>

        {cuerpo}
      </>
    );
  }

  return (
    <Panel
      title="Partido a partido"
      subtitle="Una media puede ser «siempre lo mismo» o «un día muy bueno y el resto no»"
      icon={Activity}
      action={<SelectorMetrica valor={clave} onCambio={setClave} soloFase={fase} />}
    >
      {cuerpo}
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/*  CARA A CARA                                                        */
/* ------------------------------------------------------------------ */

/** Nosotros y el equipo elegido en la métrica de la tabla ordenada. */
function lecturaFrenteA(
  filas: { equipo: string; valor: number | null }[],
  nosotros: string,
  otro: string,
  met: Metrica,
) {
  const orden = filas
    .filter((f): f is { equipo: string; valor: number } => f.valor !== null)
    .sort((a, b) => (met.mejorAlto === false ? a.valor - b.valor : b.valor - a.valor));

  const mio = orden.findIndex((f) => f.equipo === nosotros);
  const suyo = orden.findIndex((f) => f.equipo === otro);

  if (mio < 0 || suyo < 0) return `${otro} no tiene este dato.`;

  const delante = met.mejorAlto === null ? null : mio < suyo;

  return `Frente a ${otro}: ${formatea(orden[mio].valor, met.unidad)} nuestro (${mio + 1}º) y ${formatea(orden[suyo].valor, met.unidad)} suyo (${suyo + 1}º)${
    delante === null ? "" : delante ? ", por delante nuestro." : ", por delante suyo."
  }`;
}

/**
 * Las métricas de una fase en las que más nos separamos de otro equipo.
 *
 * Se compara el percentil y no el número: es lo que deja poner en la misma
 * lista un PPDA y unos centros, y ya lleva dentro el sentido de cada métrica.
 */
function CaraACara({
  nuestras,
  suyas,
  otro,
  fase,
}: {
  nuestras: FilaPercentil[];
  suyas: FilaPercentil[];
  otro: string;
  fase: Fase;
}) {
  const pares = nuestras
    .map((n) => {
      const met = METRICA_POR_KEY.get(n.key);
      const s = suyas.find((x) => x.key === n.key);

      if (!met || met.fase !== fase || met.mejorAlto === null) return null;
      if (!s || n.percentil === null || s.percentil === null) return null;

      return { n, s, gap: n.percentil - s.percentil };
    })
    .filter((p): p is { n: FilaPercentil; s: FilaPercentil; gap: number } => p !== null)
    .sort((a, b) => b.gap - a.gap);

  if (pares.length === 0) {
    return (
      <p className="text-[12px] text-white/45">
        No hay métricas de esta fase con dato de los dos equipos.
      </p>
    );
  }

  const ganamos = pares.filter((p) => p.gap > 0).length;

  const nuestrasMejores = pares.filter((p) => p.gap > 0).slice(0, 4);
  const suyasMejores = pares
    .filter((p) => p.gap < 0)
    .slice(-4)
    .reverse();

  const fila = (p: (typeof pares)[number]) => (
    <div
      key={p.n.key}
      className="flex min-w-0 items-baseline gap-2 border-b border-white/[0.06] py-1.5 text-[12px] last:border-0"
    >
      <span className="min-w-0 flex-1 truncate text-white/75">{p.n.nombre}</span>
      <span className="shrink-0 font-semibold tabular-nums" style={{ color: ORO }}>
        {formatea(p.n.valor, p.n.unidad)}
      </span>
      <span className="shrink-0 text-white/25">·</span>
      <span className="shrink-0 font-semibold tabular-nums" style={{ color: COMPARADO }}>
        {formatea(p.s.valor, p.s.unidad)}
      </span>
      <span className="w-20 shrink-0 text-right text-[11px] tabular-nums text-white/40">
        {p.n.puesto ?? "—"}º vs {p.s.puesto ?? "—"}º
      </span>
    </div>
  );

  return (
    <>
      <div className="grid min-w-0 gap-5 lg:grid-cols-2">
        <div className="min-w-0">
          <p className="mb-1 text-[11px] uppercase tracking-[0.16em]" style={{ color: MEJOR }}>
            Donde le sacamos ventaja
          </p>
          {nuestrasMejores.length ? (
            nuestrasMejores.map(fila)
          ) : (
            <p className="text-[12px] text-white/40">En ninguna.</p>
          )}
        </div>

        <div className="min-w-0">
          <p className="mb-1 text-[11px] uppercase tracking-[0.16em]" style={{ color: PEOR }}>
            Donde nos saca ventaja
          </p>
          {suyasMejores.length ? (
            suyasMejores.map(fila)
          ) : (
            <p className="text-[12px] text-white/40">En ninguna.</p>
          )}
        </div>
      </div>

      <Lectura>
        De {pares.length} métricas de esta fase con un sentido claro, el
        Castilla está por delante de {otro} en {ganamos} y por detrás en{" "}
        {pares.filter((p) => p.gap < 0).length}.
        {nuestrasMejores[0] &&
          ` Donde más le saca: ${nuestrasMejores[0].n.nombre.toLowerCase()}.`}
        {suyasMejores[0] &&
          ` Donde más le sacan: ${suyasMejores[0].n.nombre.toLowerCase()}.`}
      </Lectura>

      <p className="mt-2 text-[11px] text-white/40">
        En oro, el Castilla; en azul, {otro}. A la derecha, el puesto de cada
        uno en la liga. El orden sale de la distancia en percentil, que ya
        lleva el sentido de cada métrica puesto.
      </p>
    </>
  );
}

type ResumenTemporada = {
  temporada: string;
  partidos: number;
  ganados: number;
  empates: number;
  perdidos: number;
  gf: number;
  gc: number;
};

/** Los puntos de una temporada (o de su tramo «a estas alturas»): 3 por victoria y 1 por empate. */
const puntosDe = (t: { ganados: number; empates: number }) => t.ganados * 3 + t.empates;

type DatosTemporadas = {
  a: ResumenTemporada;
  b: ResumenTemporada;
  filas: {
    met: Metrica;
    va: number | null;
    vb: number | null;
    cambio: number | null;
    mejora: number | null;
  }[];
};

/** Dos temporadas del Castilla, una al lado de la otra, por fase del juego. */
function PanelTemporadasCaraACara({
  datos,
  fase,
  onFase,
  aEstasAlturas,
}: {
  datos: DatosTemporadas;
  fase: Fase;
  onFase: (f: Fase) => void;
  aEstasAlturas: boolean;
}) {
  const { a, b } = datos;

  const filas = datos.filas.filter((f) => f.met.fase === fase);

  const conSentido = filas.filter(
    (f): f is (typeof filas)[number] & { mejora: number } => f.mejora !== null,
  );

  const orden = [...conSentido].sort((x, y) => y.mejora - x.mejora);

  const mejor = orden.filter((f) => f.mejora > 0);
  const peor = orden.filter((f) => f.mejora < 0).reverse();

  const cabecera = (t: ResumenTemporada, color: string) => (
    <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
      <p className="text-[11px] uppercase tracking-[0.16em]" style={{ color }}>
        Castilla {t.temporada}
      </p>
      <p className="mt-1 text-sm tabular-nums text-white/80">
        {t.partidos} PJ · {t.ganados}-{t.empates}-{t.perdidos} · {puntosDe(t)} pts · {t.gf}-{t.gc}
      </p>
    </div>
  );

  const cuenta = (f: (typeof conSentido)[number]) =>
    `${f.met.nombre.toLowerCase()} (${formatea(f.va, f.met.unidad)} frente a ${formatea(f.vb, f.met.unidad)})`;

  return (
    <Panel
      title={`El Castilla de ${a.temporada} contra el de ${b.temporada}`}
      subtitle={
        aEstasAlturas
          ? "Métrica a métrica, las dos con los mismos partidos jugados"
          : "Métrica a métrica, cada una con sus partidos; pon «a estas alturas» para igualarlas"
      }
      icon={Swords}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {cabecera(a, ORO)}
        {cabecera(b, COMPARADO)}
      </div>

      <div className="mt-4 flex flex-wrap items-center rounded-xl border border-white/10 bg-white/[0.03] p-0.5">
        {FASES.map((f) => (
          <button
            key={f.key}
            type="button"
            onClick={() => onFase(f.key)}
            aria-pressed={fase === f.key}
            title={f.pregunta}
            className={`rounded-lg px-3 py-2 text-xs transition ${
              fase === f.key
                ? "bg-[#C8A96B]/15 text-[#C8A96B]"
                : "text-white/50 hover:text-white"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-[0.16em] text-white/40">
              <th className="pb-2 pr-3 font-medium">Métrica</th>
              <th className="pb-2 pr-3 text-right font-medium" style={{ color: ORO }}>
                {a.temporada}
              </th>
              <th className="pb-2 pr-3 text-right font-medium" style={{ color: COMPARADO }}>
                {b.temporada}
              </th>
              <th
                className="pb-2 text-right font-medium"
                title="Cuánto cambia la cifra de una temporada a la otra. El color dice si el cambio es bueno o malo."
              >
                Cambio
              </th>
            </tr>
          </thead>

          <tbody>
            {filas.map((f) => (
              <tr key={f.met.key} className="border-t border-white/[0.06]">
                <td className="py-1.5 pr-3 text-white/75" title={f.met.comoLeer}>
                  {f.met.nombre}
                </td>
                <td className="py-1.5 pr-3 text-right font-semibold tabular-nums text-white">
                  {formatea(f.va, f.met.unidad)}
                </td>
                <td className="py-1.5 pr-3 text-right tabular-nums text-white/60">
                  {formatea(f.vb, f.met.unidad)}
                </td>
                <td
                  className="py-1.5 text-right tabular-nums"
                  style={{
                    color:
                      f.mejora === null ? tinta(0.4) : f.mejora >= 0 ? MEJOR : PEOR,
                  }}
                >
                  {f.cambio === null
                    ? "—"
                    : `${f.cambio >= 0 ? "+" : ""}${f.cambio.toFixed(0)} %`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {conSentido.length > 0 && (
        <Lectura>
          De {conSentido.length} métricas de esta fase con un sentido claro, el
          Castilla de {a.temporada} mejora al de {b.temporada} en {mejor.length}{" "}
          y empeora en {peor.length}.
          {mejor[0] && ` Lo que más ha subido: ${cuenta(mejor[0])}.`}
          {peor[0] && ` Lo que más ha caído: ${cuenta(peor[0])}.`}
        </Lectura>
      )}
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/*  PIEZAS                                                             */
/* ------------------------------------------------------------------ */

function SelectorMetrica({
  valor,
  onCambio,
  rotulo,
  soloFase,
}: {
  valor: string;
  onCambio: (key: string) => void;
  rotulo?: string;
  /** Deja sólo las métricas de esa fase: dentro de «Sin balón» no pinta nada
      poder elegir los centros laterales. */
  soloFase?: Fase;
}) {
  /* Buscador (06/11/2026): con unas 70 métricas, la lista sola no se recorre. */
  const [busca, setBusca] = useState("");
  const casa = (nombre: string) => !busca.trim() || nombre.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").includes(busca.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim());
  return (
    <label className="flex items-center gap-1.5">
      {rotulo && (
        <span className="text-[11px] uppercase tracking-[0.16em] text-white/40">
          {rotulo}
        </span>
      )}

      <input
        value={busca}
        onChange={(e) => {
          setBusca(e.target.value);
          /* Si sólo queda una, se elige sola. */
          const quedan = METRICAS.filter((m) => (!soloFase || m.fase === soloFase) && m.nombre.toLowerCase().includes(e.target.value.toLowerCase().trim()));
          if (e.target.value.trim() && quedan.length === 1) onCambio(quedan[0].key);
        }}
        placeholder="Buscar…"
        aria-label={`Buscar métrica${rotulo ? ` (${rotulo})` : ""}`}
        className="w-20 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1.5 text-xs text-white outline-none placeholder:text-white/35 focus:w-32 focus:border-[#C8A96B]/50"
      />

      <select
        value={valor}
        onChange={(e) => onCambio(e.target.value)}
        aria-label={rotulo ?? "Métrica"}
        className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs text-white outline-none transition focus:border-[#C8A96B]/50"
      >
        {GRUPOS.filter((grupo) => METRICAS.some((m) => m.grupo === grupo && (!soloFase || m.fase === soloFase) && (casa(m.nombre) || m.key === valor))).map((grupo) => (
          <optgroup key={grupo} label={grupo}>
            {METRICAS.filter(
              (m) => m.grupo === grupo && (!soloFase || m.fase === soloFase) && (casa(m.nombre) || m.key === valor),
            ).map((m) => (
              <option key={m.key} value={m.key} className="bg-[#11161C]">
                {m.nombre}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

/** Lo que sólo puede contestar el dato de evento. */
function PanelEventos({
  partido,
  titulo,
}: {
  partido: PartidoEventos;
  titulo: string;
}) {
  const familias = porFamilia(partido.eventos);
  const tramos = porTramo(partido.eventos);
  const jugadores = porJugador(partido.eventos);
  const robo = tiempoHastaElRobo(partido.eventos);

  const topeTramo = Math.max(...tramos.map((t) => t.total), 1);
  const topeJug = Math.max(...jugadores.map((j) => j.total), 1);

  /* La leyenda de color es lectura, no método (19/10/2026): iba dentro de los
     textos explicativos, que vienen apagados, y las barras verdes y grises se
     quedaban sin decir qué eran. */
  const leyendaRobo = (
    <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-white/50">
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-block h-2.5 w-2.5 rounded-[2px]" style={{ background: MEJOR }} />
        Robo: devuelve el balón
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-block h-2.5 w-2.5 rounded-[2px]" style={{ background: tinta(0.28) }} />
        El resto (despejes, duelos, faltas…): quita el peligro pero no el balón
      </span>
    </p>
  );

  return (
    <>
      {/* Qué partido (o partidos) se está mirando: antes sólo salía dentro del
          aviso explicativo, y con los textos apagados no se sabía. */}
      <p className="mt-5 text-[13px] font-semibold text-white/80">{titulo}</p>

      <div className="mt-3">
        <Explicativo><Notice title="Qué trae este log">
          Esta descarga de Opta son las{" "}
          <strong className="text-white/75">acciones defensivas</strong>, una
          por una, con su jugador y su minuto. Wyscout da el total —«74
          recuperaciones»— pero no quién, ni cuándo, ni después de cuánto tiempo
          con el balón el rival. Eso es lo que hay aquí.{" "}
          <strong className="text-white/75">Del momento con balón no hay
          nada</strong>: ni un pase, ni un remate, ni una conducción. Es otra
          descarga distinta en Opta y hay que pedirla aparte.
        </Notice></Explicativo>
      </div>

      {robo && (
        <div className="mt-5">
          <Panel
            title="Cuánto aguanta el rival el balón antes de que se lo quiten"
            subtitle="La medida de presión que ningún total puede dar"
            icon={Clock}
          >
            <div className="grid gap-3 sm:grid-cols-4">
              {[
                {
                  rotulo: "Mediana",
                  dato: `${robo.mediana.toFixed(0)}″`,
                  pie: "la mitad de los robos llegan antes",
                },
                {
                  rotulo: "Media",
                  dato: `${robo.media.toFixed(1)}″`,
                  pie: "una posesión larga del rival la dispara",
                },
                {
                  rotulo: "Robos en 5″ o menos",
                  dato: String(robo.rapidos),
                  pie: "presión tras pérdida",
                },
                {
                  rotulo: "Robos de más de 30″",
                  dato: String(robo.lentos),
                  pie: "repliegue y espera",
                },
              ].map((c) => (
                <div
                  key={c.rotulo}
                  className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5"
                >
                  <p className="text-[11px] uppercase tracking-[0.16em] text-white/40">
                    {c.rotulo}
                  </p>

                  <p className="mt-1 text-xl font-semibold tabular-nums text-white">
                    {c.dato}
                  </p>

                  <p className="mt-0.5 text-[11px] text-white/35">{c.pie}</p>
                </div>
              ))}
            </div>

            <Explicativo><p className="mt-3 text-[11px] leading-relaxed text-white/40">
              Se cuentan sólo los {robo.cuantos} robos de verdad —recuperación,
              intercepción, entrada—: un despeje no termina la posesión del
              rival, la alarga.
            </p></Explicativo>
          </Panel>
        </div>
      )}

      <div className="mt-5 grid min-w-0 gap-5 lg:grid-cols-2">
        <Panel
          title="Cuándo se defiende"
          subtitle="Acciones por tramos de cuarto de hora"
          icon={Timer}
        >
          <div className="space-y-1.5">
            {tramos.map((tramo) => (
              <div key={tramo.etiqueta} className="flex items-center gap-2">
                <span className="w-16 shrink-0 text-[11px] tabular-nums text-white/45">
                  {tramo.etiqueta}
                </span>

                <span className="h-3 min-w-0 flex-1">
                  <span
                    className="block h-3 rounded-[3px]"
                    style={{
                      width: `${(tramo.total / topeTramo) * 100}%`,
                      background: ORO,
                    }}
                  />
                </span>

                <span className="w-8 shrink-0 text-right text-[11px] tabular-nums text-white/60">
                  {tramo.total}
                </span>
              </div>
            ))}
          </div>

          <Explicativo><p className="mt-3 text-[11px] leading-relaxed text-white/40">
            Un equipo que defiende mucho más en los últimos tramos no está
            presionando mejor: está metido atrás.
          </p></Explicativo>
        </Panel>

        <Panel
          title="De qué tipo"
          subtitle="Robar no es lo mismo que despejar"
          icon={Database}
        >
          <div className="space-y-1.5">
            {familias.map((f) => (
              <div key={f.familia} className="flex items-center gap-2">
                <span className="w-28 shrink-0 truncate text-[11px] text-white/55">
                  {f.familia}
                </span>

                <span className="h-3 min-w-0 flex-1">
                  <span
                    className="block h-3 rounded-[3px]"
                    style={{
                      width: `${(f.total / (familias[0]?.total || 1)) * 100}%`,
                      background: f.familia === "Robo" ? "#1B9E77" : tinta(0.28),
                    }}
                  />
                </span>

                <span className="w-8 shrink-0 text-right text-[11px] tabular-nums text-white/60">
                  {f.total}
                </span>
              </div>
            ))}
          </div>

          {leyendaRobo}
        </Panel>
      </div>

      <div className="mt-5">
        <Panel
          title="Quién hace el trabajo"
          subtitle="Acciones defensivas por jugador, repartidas por tipo"
          icon={Users}
        >
          <div className="space-y-1">
            {jugadores.map((j) => (
              <div key={j.jugador} className="flex items-center gap-2">
                <span className="w-40 shrink-0 truncate text-[12px] text-white/70">
                  {j.jugador}
                </span>

                <span className="flex h-3 min-w-0 flex-1 gap-[2px]">
                  {Object.entries(j.familias).map(([familia, n]) => (
                    <span
                      key={familia}
                      title={`${familia}: ${n}`}
                      className="block h-3 rounded-[2px]"
                      style={{
                        width: `${(n / topeJug) * 100}%`,
                        background:
                          familia === "Robo" ? "#1B9E77" : tinta(0.28),
                      }}
                    />
                  ))}
                </span>

                <span className="w-8 shrink-0 text-right text-[12px] tabular-nums text-white/60">
                  {j.total}
                </span>
              </div>
            ))}
          </div>

          {leyendaRobo}

          <Explicativo><p className="mt-3 text-[11px] leading-relaxed text-white/40">
            Los tipos de acción se agrupan en familias ({familiaDe("BallRecovery")},{" "}
            {familiaDe("Clearance")}, {familiaDe("Aerial")}…) para que la barra se
            lea. En verde, lo que es robo.
          </p></Explicativo>
        </Panel>
      </div>
    </>
  );
}
