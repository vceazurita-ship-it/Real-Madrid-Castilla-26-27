import {
  AlarmClock,
  Bus,
  BarChart3,
  Binoculars,
  BookOpen,
  Brain,
  CalendarDays,
  ClipboardCheck,
  ClipboardList,
  ClipboardPen,
  ClipboardPlus,
  CircleSlash,
  Crosshair,
  Database,
  Dices,
  Magnet,
  Medal,
  Swords,
  Telescope,
  UsersRound,
  Flag,
  Globe2,
  Radio,
  CircleDot,
  Goal,
  Handshake,
  HeartHandshake,
  History,
  ListChecks,
  PenTool,
  Scale,
  Scissors,
  ScanSearch,
  Search,
  Shield,
  ShieldHalf,
  Sigma,
  Star,
  Trophy,
  User,
  Users,
} from "lucide-react";

import type { LucideIcon } from "lucide-react";

/**
 * Catálogo de módulos de la plataforma.
 *
 * Es la fuente de la portada: el área a la que pertenece cada módulo decide
 * su color, así que el color deja de ser decorativo y pasa a significar algo.
 */

export type AreaKey =
  | "IDENTIDAD"
  | "COMPETICIÓN"
  | "METODOLOGÍA"
  | "INDIVIDUAL"
  | "RELACIONAL"
  | "COLECTIVO"
  | "RIVAL"
  | "RENDIMIENTO"
  | "OPERATIVA";

export interface Area {
  key: AreaKey;
  label: string;
  /* Color del área. Se inyecta como variable CSS en cada tarjeta. */
  color: string;
}

export const AREAS: Area[] = [
  { key: "IDENTIDAD", label: "Identidad", color: "#D8B45A" },
  { key: "COMPETICIÓN", label: "Competición", color: "#60A5FA" },
  { key: "METODOLOGÍA", label: "Metodología", color: "#22D3EE" },
  { key: "INDIVIDUAL", label: "Individual", color: "#A78BFA" },
  { key: "RELACIONAL", label: "Relacional", color: "#F472B6" },
  { key: "COLECTIVO", label: "Colectivo", color: "#34D399" },
  { key: "RIVAL", label: "Rival", color: "#FB7185" },
  { key: "OPERATIVA", label: "Operativa", color: "#94A3B8" },
];

export const AREA_BY_KEY = new Map(AREAS.map((area) => [area.key, area]));

export interface AppModule {
  href: string;
  area: AreaKey;
  title: string;
  desc: string;
  icon: LucideIcon;
  /** Peso base en el orden de la portada; el uso real lo va corrigiendo. */
  rank: number;
  /** Sinónimos que también deben encontrar el módulo al buscar. */
  alias?: string[];
}

export const MODULES: AppModule[] = [
  /* ---------------------------------------------------------------- IDENTIDAD */
  {
    href: "/game-model",
    area: "IDENTIDAD",
    title: "Identidad de Juego",
    desc: "Principios ofensivos y defensivos del modelo",
    icon: Brain,
    rank: 100,
    alias: ["modelo de juego", "principios"],
  },
  {
    href: "/team-values",
    area: "IDENTIDAD",
    title: "Dinámicas y Valores",
    desc: "Cultura, normas y comportamientos del entorno",
    icon: Handshake,
    rank: 99,
    alias: ["cultura", "valores"],
  },
  {
    href: "/identidad-cultura",
    area: "IDENTIDAD",
    title: "Identidad y Cultura",
    desc: "Los documentos de cultura del vestuario, en PDF y PowerPoint",
    icon: BookOpen,
    rank: 95,
    alias: ["cultura", "valores", "antivalores", "documentos", "repositorio"],
  },
  {
    href: "/identidad-campo",
    area: "IDENTIDAD",
    title: "Identidad en el Campo",
    desc: "Si nuestra identidad se ve en el partido y en la semana de entrenamiento",
    icon: Sigma,
    rank: 94,
    alias: ["cumplimiento", "modelo de juego", "data", "coherencia", "entrenamiento", "encaje"],
  },
  {
    href: "/identidad-posicional",
    area: "IDENTIDAD",
    title: "Identidad Posicional",
    desc: "Exigencias y referencias de cada posición",
    icon: ShieldHalf,
    rank: 92,
    alias: ["posiciones", "perfiles"],
  },

  /* -------------------------------------------------------------- COMPETICIÓN */
  {
    href: "/coding",
    area: "COMPETICIÓN",
    title: "Coding de Partido",
    desc: "Marcar las acciones del partido y sacar los clips",
    icon: Scissors,
    rank: 97,
    alias: ["clips", "video", "vídeo", "cortes", "sportscode", "análisis de vídeo"],
  },
  {
    href: "/match-preparation",
    area: "COMPETICIÓN",
    title: "Plan de Partido",
    desc: "Preparación estratégica de la próxima jornada",
    icon: ClipboardCheck,
    rank: 98,
    alias: ["preparacion de partido", "previa"],
  },
  {
    href: "/collective_history",
    area: "COMPETICIÓN",
    title: "Histórico Competición",
    desc: "Evolución del rendimiento a lo largo del curso",
    icon: History,
    rank: 78,
  },
  {
    href: "/analisis-goles",
    area: "COMPETICIÓN",
    title: "Análisis de goles",
    desc: "Nuestros goles y los de la liga por franjas, local y visitante, y su tipología",
    icon: Goal,
    rank: 79,
    alias: ["goles", "minutos", "franjas", "tipologia", "tipología", "remates"],
  },
  {
    href: "/ratings",
    area: "COMPETICIÓN",
    title: "Valoraciones de Partido",
    desc: "Puntuación del staff jugador por jugador",
    icon: Star,
    rank: 84,
    alias: ["notas", "puntuaciones"],
  },
  /*
    Análisis de datos cierra la semana de competición: es la lectura de lo que
    dejó el partido. Los alias son largos a propósito —aquí se busca por el
    nombre de la plataforma («opta», «wyscout») tanto como por el del módulo—.
    10/11/2026 (fase 4): recoge también lo que era el «Área Opta» (/opta
    redirige aquí), así que se queda con sus alias.
  */
  {
    href: "/data-analisis",
    area: "COMPETICIÓN",
    title: "Análisis de datos",
    desc: "El partido, nuestro equipo, los jugadores, el rival y la categoría, y el balón parado",
    icon: Sigma,
    rank: 88,
    alias: [
      "datos",
      "estadisticas",
      "estadísticas",
      "opta",
      "wyscout",
      "xg",
      "metricas",
      "métricas",
      "percentiles",
      "abp propio",
      "data análisis",
      "data analisis",
      "área opta",
      "trumedia",
      "provision",
      "scouting",
      "buscador de jugadores",
      "talento",
      "estilos",
      "penaltis",
      "directo",
      "en vivo",
    ],
  },
  {
    /* 24/11/2026: el directo de Opta como sala de control, con repetición; Castilla y primer equipo. */
    href: "/directo",
    area: "COMPETICIÓN",
    title: "Sala de partido",
    desc: "El directo a pantalla completa: probabilidad en vivo, pulso, campo, alertas y repetición minuto a minuto",
    icon: Radio,
    rank: 87,
    alias: ["directo", "en vivo", "sala", "partido en directo", "repeticion", "repetición", "primer equipo", "real madrid", "probabilidad"],
  },
  {
    /* 23/11/2026: las cinco grandes, Segunda y los dos grupos de 1.ª RFEF con la misma vara (Wyscout). */
    href: "/comparativa-ligas",
    area: "COMPETICIÓN",
    title: "Comparativa de ligas",
    desc: "Cómo se juega en LaLiga, Premier, Serie A, Bundesliga, Ligue 1, Segunda y los dos grupos de 1.ª RFEF",
    icon: Globe2,
    rank: 80,
    alias: ["ligas", "comparar ligas", "premier", "laliga", "serie a", "bundesliga", "ligue 1", "segunda", "grupo 1", "estilo de liga", "equipos parecidos"],
  },

  /* ------------------------------------------------------------- METODOLOGÍA */
  {
    href: "/micro_calendar",
    area: "METODOLOGÍA",
    title: "Contenidos Microciclo",
    desc: "Qué se entrena cada día de la semana",
    icon: BookOpen,
    rank: 97,
    alias: ["calendario de contenidos"],
  },
  {
    href: "/microcycles",
    area: "METODOLOGÍA",
    title: "Microciclos",
    desc: "Diseño y control del proceso semanal",
    icon: CalendarDays,
    rank: 95,
  },
  /*
    «Jugadores Próxima Sesión», «Pizarra Sesión» y «Pizarra Competición» están
    en obras: fuera del menú y fuera de aquí, que es lo que las quita de la
    portada, del buscador y de los accesos recientes. Las páginas siguen en
    pie —se llega por URL— y vuelven a esta lista el día que se retomen.
  */
  {
    href: "/abp-microciclo",
    area: "METODOLOGÍA",
    title: "Microciclo ABP",
    desc: "Qué se trabaja de balón parado cada día y cómo se nota",
    icon: Goal,
    rank: 93,
    alias: ["balon parado", "abp", "microciclo de abp"],
  },
  {
    href: "/abp-pizarra",
    area: "METODOLOGÍA",
    title: "Pizarra de Balón Parado",
    desc: "Las diapositivas del partido: quién va en cada puesto",
    icon: ClipboardList,
    rank: 91,
    alias: ["balon parado", "abp", "pizarra abp", "powerpoint de abp"],
  },
  {
    href: "/pizarra-tactica",
    area: "METODOLOGÍA",
    title: "Pizarra Táctica",
    desc: "Escenas, dibujo y animación de jugadas",
    icon: PenTool,
    rank: 90,
    alias: ["dibujar jugada", "animacion", "dictar jugada"],
  },
  {
    href: "/match-plans",
    area: "METODOLOGÍA",
    title: "Vídeo Análisis de Partidos",
    desc: "Biblioteca de vídeos de los partidos ya jugados",
    icon: ClipboardPen,
    rank: 86,
    /* El nombre viejo sigue encontrando la página: era «Planes de Partido» y
       se confundía con la previa de /match-preparation. */
    alias: ["planes de partido", "video analisis", "biblioteca de videos"],
  },

  /* --------------------------------------------------------------- INDIVIDUAL */
  {
    href: "/individual",
    area: "INDIVIDUAL",
    title: "Plantilla",
    desc: "Ficha y gestión integral del jugador",
    icon: User,
    rank: 93,
  },
  {
    href: "/dashboard-plantilla",
    area: "INDIVIDUAL",
    title: "Dashboard Individual",
    desc: "Comparativa de la plantilla de un vistazo",
    icon: BarChart3,
    rank: 72,
  },
  {
    href: "/calendar",
    area: "INDIVIDUAL",
    title: "Calendario Seguimiento",
    desc: "Planificación y control de seguimientos",
    icon: ClipboardList,
    rank: 91,
  },
  {
    href: "/individual_proc",
    area: "INDIVIDUAL",
    title: "Dashboard Seguimiento",
    desc: "Indicadores del desarrollo individual",
    icon: BarChart3,
    rank: 89,
  },
  {
    href: "/comparative_ind",
    area: "INDIVIDUAL",
    title: "Comparativa con la categoría",
    desc: "Frente a los sub-21, los sub-23 o toda la categoría",
    icon: Scale,
    rank: 69,
  },

  /* --------------------------------------------------------------- RELACIONAL */
  {
    href: "/emotion",
    area: "RELACIONAL",
    title: "Emocional",
    desc: "Seguimiento del estado emocional del grupo",
    icon: HeartHandshake,
    rank: 68,
  },

  /* ---------------------------------------------------------------- COLECTIVO */
  {
    href: "/setpieces",
    area: "COLECTIVO",
    title: "ABP Ofensivo",
    desc: "Acciones ofensivas a balón parado",
    icon: Goal,
    rank: 77,
    alias: ["balon parado", "corners", "faltas"],
  },
  {
    href: "/setpieces_def",
    area: "COLECTIVO",
    title: "ABP Defensivo",
    desc: "Organización defensiva a balón parado",
    icon: Shield,
    rank: 76,
    alias: ["balon parado"],
  },
  {
    href: "/throw-ins",
    area: "COLECTIVO",
    title: "Saque de Banda Ofensivo",
    desc: "Saques de banda a favor",
    icon: Flag,
    rank: 74,
  },
  {
    href: "/throw-ins-def",
    area: "COLECTIVO",
    title: "Saque de Banda Defensivo",
    desc: "Saques de banda en contra",
    icon: Shield,
    rank: 73,
  },

  /* -------------------------------------------------------------------- RIVAL */
  {
    href: "/rivals",
    area: "RIVAL",
    title: "Plantillas Rivales",
    desc: "Fichas e informes de los jugadores del rival",
    icon: Users,
    rank: 87,
    alias: ["scouting", "informe rival", "dictar informe"],
  },
  {
    href: "/scout-rival-collective",
    area: "RIVAL",
    title: "Scout Colectivo",
    desc: "Cómo juega el rival como equipo",
    icon: Binoculars,
    rank: 85,
  },
  {
    href: "/scout-rival-individual",
    area: "RIVAL",
    title: "Scout Individual",
    desc: "Análisis jugador a jugador del rival",
    icon: Search,
    rank: 83,
  },
  {
    href: "/scout-rival-abp",
    area: "RIVAL",
    title: "ABP del Rival",
    desc: "Su balón parado: córners, faltas, bandas y amenaza aérea",
    icon: Flag,
    rank: 84,
    alias: ["abp rival", "balon parado rival", "corners rival", "estrategia rival"],
  },
  {
    href: "/scout-rival-area",
    area: "RIVAL",
    title: "Área del Rival",
    desc: "Sus centros laterales: cómo atacan y cómo defienden el área",
    icon: CircleDot,
    rank: 83,
    alias: ["area rival", "centros rival", "centros laterales", "remates rival"],
  },
  {
    /* 29/11/2026: los mejores de los dos grupos de 1.ª RFEF, con Wyscout y Opta. */
    href: "/scout-liga",
    area: "RIVAL",
    title: "Scout de la liga · Jugadores",
    desc: "Avisos de los mejores de los dos grupos de 1.ª RFEF por puesto, perfil y edad, con Wyscout y Opta",
    icon: Telescope,
    rank: 82,
    alias: ["scout liga", "scouting", "mejores jugadores", "jugadores de la liga", "otro grupo", "grupo 1", "sub-21", "sub-23", "jovenes", "jóvenes", "perfiles", "fichajes", "talento", "wyscout", "opta"],
  },
  {
    href: "/scout-liga-equipos",
    area: "RIVAL",
    title: "Scout de la liga · Equipos",
    desc: "Comportamientos colectivos que destacan en los dos grupos: presión, salida, juego directo, centros, transiciones y balón parado",
    icon: ScanSearch,
    rank: 81,
    alias: ["scout equipos", "comportamientos colectivos", "estilos de juego", "presion alta", "presión alta", "juego directo", "transiciones", "equipos de la liga", "otro grupo", "huella colectiva"],
  },

  /*
  | LAS QUE ESTABAN EN EL MENÚ Y NO EN LA PORTADA (19/10/2026)
  |
  | El buscador de «Áreas de trabajo» y el acceso rápido salen de este
  | catálogo, y aquí faltaban ocho pantallas que el menú lateral sí tiene:
  | escribir «duelos» o «faltas» en la portada decía «Nada coincide». Mismo
  | color por área que el resto; los `rank` las dejan detrás de las de cada
  | día hasta que el uso las suba.
  */
  {
    href: "/duelos",
    area: "COMPETICIÓN",
    title: "Duelos",
    desc: "Nuestro once contra el suyo, puesto a puesto",
    icon: Swords,
    rank: 82,
    alias: ["once contra once", "emparejamientos", "duelo"],
  },
  {
    href: "/laboratorio/transiciones",
    area: "COMPETICIÓN",
    title: "Robos y transiciones",
    desc: "Dónde robamos y qué hacemos después del robo",
    icon: Magnet,
    rank: 75,
    alias: ["robos", "recuperaciones", "transicion ofensiva", "contraataque"],
  },
  {
    href: "/laboratorio/perdidas",
    area: "COMPETICIÓN",
    title: "Pérdidas y transiciones",
    desc: "Dónde perdemos el balón y qué pasa después",
    icon: CircleSlash,
    rank: 74,
    alias: ["perdidas", "transicion defensiva", "tras perdida"],
  },
  {
    href: "/laboratorio/faltas",
    area: "COMPETICIÓN",
    title: "Análisis de faltas",
    desc: "Dónde se cometen las faltas y con cuántos defensores por delante",
    icon: Crosshair,
    rank: 73,
    alias: ["faltas", "infracciones", "tarjetas"],
  },
  {
    href: "/jugadores-sesion",
    area: "METODOLOGÍA",
    title: "Jugadores Sesión",
    desc: "Los equipos de cada tarea con la lista del día",
    icon: UsersRound,
    rank: 88,
    alias: ["equipos", "sesion", "petos", "convocados entrenamiento"],
  },
  /* Salió de obras el 19/10/2026 (antes /obras/entrenamiento, sólo el administrador). */
  {
    href: "/analisis-entrenamiento",
    area: "METODOLOGÍA",
    title: "Análisis de entrenamiento",
    desc: "Objetivos por jugador medidos en el vídeo de la sesión, con sus clips",
    icon: ListChecks,
    rank: 86,
    alias: ["entrenamiento", "objetivos", "sesion", "clips", "tu sesion", "evolucion jugador", "obras entrenamiento"],
  },
  {
    href: "/laboratorio/microciclo",
    area: "METODOLOGÍA",
    title: "Crear o editar microciclo",
    desc: "Escribir las sesiones de la semana y sus tareas",
    icon: ClipboardPlus,
    rank: 92,
    alias: ["registro", "tareas", "editor microciclo", "nueva sesion"],
  },
  {
    href: "/laboratorio/escudos",
    area: "OPERATIVA",
    title: "Escudos de la liga",
    desc: "Los escudos del grupo en un PowerPoint, para copiarlos de uno en uno",
    icon: Medal,
    rank: 40,
    alias: ["escudos", "logos", "equipos"],
  },
  {
    href: "/laboratorio/apuestas",
    area: "OPERATIVA",
    title: "Apuestas del staff",
    desc: "Predicciones del cuerpo técnico y quién acierta",
    icon: Dices,
    rank: 9,
    alias: ["apuestas", "predicciones", "porra"],
  },

  /*
    «Área Condicional» y «Calendario Condicional» pasaron a obras el
    11/10/2026: fuera del menú y fuera de aquí, como «Pizarra Sesión». Las
    páginas siguen en pie, por URL.
  */

  /* ---------------------------------------------------------------- OPERATIVA */
  {
    href: "/calendar_general",
    area: "OPERATIVA",
    title: "Calendario Operativa",
    desc: "Reuniones, viajes y logística del staff",
    icon: CalendarDays,
    rank: 60,
  },
  {
    href: "/alertas",
    area: "OPERATIVA",
    title: "Tareas y Alertas",
    desc: "Avisos por correo que se repiten y se envían solos",
    icon: AlarmClock,
    rank: 61,
    alias: [
      "recordatorio",
      "recordatorios",
      "aviso",
      "avisos",
      "alarma",
      "alarmas",
      "correo",
      "email",
      "tarea",
      "tareas",
    ],
  },
  {
    href: "/desplazamiento",
    area: "OPERATIVA",
    title: "Desplazamiento de Partido",
    desc: "Dossier del viaje y horario del día, en PPT y en PDF",
    icon: Bus,
    rank: 59,
    alias: ["viaje", "away", "hotel", "horario", "autobus", "bus"],
  },
  {
    href: "/general",
    area: "OPERATIVA",
    title: "Repositorio semanal",
    desc: "Material semanal del cuerpo técnico: planificaciones, imágenes y PDF",
    icon: Database,
    rank: 58,
    /* 17/11/2026: «repositorio» y «general» (la ruta) también lo encuentran. */
    alias: ["documentos", "archivos", "repositorio", "general", "material", "semana", "pdf"],
  },
  {
    href: "/data-center",
    area: "OPERATIVA",
    title: "Centro de Datos",
    desc: "Bases de datos y fuentes de la plataforma",
    icon: Database,
    rank: 55,
    alias: ["repositorio", "datos"],
  },

  /*
  | Lo único de la plataforma que no es trabajo, y por eso el `rank` más bajo
  | de todos: se busca cuando se busca, pero no puede colarse por delante de
  | nada en la portada.
  */
  {
    href: "/quiniela",
    area: "OPERATIVA",
    title: "La Quiniela de la Semana",
    desc: "Los pronósticos de la jornada y el ranking de acierto del cuerpo técnico",
    icon: Trophy,
    rank: 10,
    alias: [
      "quiniela",
      "pronostico",
      "pronósticos",
      "ranking",
      "acierto",
      "apuesta",
      "porra",
      "1x2",
    ],
  },
];

/** Texto sin acentos ni mayúsculas, para buscar sin pelearse con la tilde. */
export function foldText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

/** Índice de búsqueda de cada módulo, calculado una sola vez. */
const SEARCH_INDEX = new Map(
  MODULES.map((module) => [
    module.href,
    foldText(
      [module.title, module.desc, module.area, ...(module.alias ?? [])].join(" ")
    ),
  ])
);

export function matchesQuery(module: AppModule, query: string) {
  const needle = foldText(query);

  if (!needle) return true;

  const haystack = SEARCH_INDEX.get(module.href) ?? "";

  /* Todas las palabras deben aparecer: "pizarra tac" encuentra la táctica. */
  return needle.split(/\s+/).every((word) => haystack.includes(word));
}
