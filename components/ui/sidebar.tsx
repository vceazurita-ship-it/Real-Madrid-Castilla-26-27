"use client"

import Link from "next/link"
import Image from "next/image"
import { usePathname, useRouter } from "next/navigation"
import { pantallaDeJugador } from "@/lib/acceso/rutas"
import { useEsJugador } from "@/hooks/useRolPlataforma"
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentType,
} from "react"
/*
| Un icono por entrada y ninguno repetido.
|
| El menú pasa la mayor parte del tiempo **plegado**: sin la etiqueta al lado,
| dos entradas con el mismo dibujo son la misma entrada. Los que se repetían
| se han repartido por lo que hace cada página, no por la sección en la que
| cae.
*/
import {
  AlarmClock,
  Settings,
  ArrowLeft,
  Binoculars,
  Magnet,
  Medal,
  ScrollText,
  Bus,
  CalendarClock,
  CalendarCog,
  CalendarDays,
  CalendarRange,
  Clapperboard,
  ClipboardCheck,
  Database,
  Dices,
  Dumbbell,
  FlaskConical,
  Gauge,
  Goal,
  HeartHandshake,
  HeartPulse,
  History,
  Home,
  LayoutGrid,
  Menu,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  PenTool,
  CircleDot,
  PencilRuler,
  Presentation,
  Projector,
  Scale,
  Scissors,
  Search,
  Sigma,
  Star,
  Target,
  Trophy,
  User,
  UserSearch,
  Users,
  UsersRound,
  X,
  Swords,
  ListChecks,
  Film,
  Telescope,
  Radio,
  Flame,
  TrendingUp,
  Globe,
  Compass,
  Crosshair,
  Video,
  Upload,
  Radar,
  SatelliteDish,
  Brain,
  Sparkles,
  FileText,
  FileSearch,
  FileChartColumn,
  Route,
  Wand2,
} from "lucide-react"

import { trackModuleVisit, useRutasMasVisitadas } from "@/lib/module-usage"
import { foldText } from "@/lib/modules"
import { cn } from "@/lib/utils"
import { useVolver } from "@/hooks/useVolver"
import { useAdmin } from "@/hooks/useAdmin"
import { useQuinielaSesion } from "@/hooks/useQuinielaSesion"
import { useBodyScrollLock } from "@/components/season/useBodyScrollLock"

/*
|--------------------------------------------------------------------------
| EL MENÚ LATERAL
|--------------------------------------------------------------------------
|
| Unas cincuenta entradas en doce secciones. Lo que hace que se pueda usar:
|
| - **En escritorio es un rail de 78 px que se despliega POR ENCIMA del
|   contenido**, no a su lado. Antes el `aside` crecía de 78 a 280 px dentro
|   del flujo y cada vez que el ratón lo rozaba la página entera se recolocaba
|   a la derecha. Ahora el hueco que ocupa en la página no cambia: lo que se
|   despliega es un panel absoluto con sombra, y el contenido no se mueve.
|   Se puede **fijar** (el botón de arriba, también para el iPad, donde no
|   hay ratón que pasar por encima); fijado sí ocupa sus 280 px de verdad y
|   se recuerda en este dispositivo.
|
| - **En móvil es un cajón, siempre con los rótulos.** Antes se abría como el
|   mismo rail plegado de 78 px —sólo iconos— porque `collapsed` nacía en
|   `true` y en un teléfono no hay `mouseenter` que lo pusiera a `false`.
|
| - **Un buscador**: se escribe un trozo del nombre y quedan sólo las
|   entradas que lo llevan, con su sección. Es la forma rápida en un teléfono
|   y en un rail que hay que desplazar.
|
| - **Se sabe dónde se está**: la entrada actual lleva una barra dorada y su
|   sección se ilumina, y al entrar en una página el listado se coloca solo
|   para que la entrada activa quede a la vista.
|
| - **Recientes** (11/10/2026): arriba del todo, lo que más se abre en este
|   dispositivo, para no bajar cada día hasta la misma entrada. Lo cuenta
|   `lib/module-usage`, el mismo contador que ordena la portada.
|
| Las entradas son datos (`SECCIONES`), no JSX: es lo que permite filtrarlas.
| Se exportan porque la paleta de Ctrl+K (`Paleta.tsx`) enseña lo mismo que el
| menú: un solo sitio donde añadir una página.
*/

export type Entrada = {
  href: string
  label: string
  icon: ComponentType<{ size?: number; className?: string }>
  /** Sin enlace: la página existe pero está en obras. */
  obras?: string
  /** Se puede entrar, pero sólo la ve el administrador: lo que se está construyendo (16/10/2026). */
  soloAdmin?: boolean
  /** Lo que también encuentra el buscador (01/12/2026): el nombre de antes y palabras de lo que hay dentro. */
  claves?: string[]
  /**
   * Pantallas hermanas que van juntas bajo una sola entrada (01/12/2026, fase 2
   * de la navegación): el menú enseña una entrada y cada pantalla lleva arriba
   * la tira de sus pestañas (NavSeccion). La primera es la de `href`. Las rutas
   * no cambian: los enlaces viejos siguen valiendo sin redirigir.
   */
  pestanas?: Pestana[]
}

/** Una pestaña de una entrada agrupada: `label` corto en la tira, `titulo` entero en el buscador y en la pestaña del navegador. */
export type Pestana = { href: string; label: string; titulo: string; claves?: string[] }

/** Todas las rutas de una entrada: la suya y las de sus pestañas. */
export function rutasDe(entrada: Entrada): string[] {
  return entrada.pestanas?.length ? entrada.pestanas.map((p) => p.href) : [entrada.href]
}

/** Lo que encuentra el buscador de una entrada: su nombre, sus claves y los de sus pestañas. */
export function textosDe(entrada: Entrada): string[] {
  return [entrada.label, ...(entrada.claves ?? []), ...(entrada.pestanas ?? []).flatMap((p) => [p.titulo, p.label, ...(p.claves ?? [])])]
}

/**
 * Cada pantalla de una entrada como entrada suelta (la paleta y el título de
 * la pestaña del navegador): «ABP en contra», no «ABP del partido».
 */
export function pantallasDe(entrada: Entrada): Entrada[] {
  if (!entrada.pestanas?.length) return [entrada]
  return entrada.pestanas.map((p) => ({ href: p.href, label: p.titulo, icon: entrada.icon, soloAdmin: entrada.soloAdmin, claves: [entrada.label, p.label, ...(p.claves ?? [])] }))
}

export type Seccion = { titulo: string; entradas: Entrada[] }

const EN_OBRAS = "Todavía estamos haciendo cambios"

/*
| EL ORDEN DEL MENÚ (reorganizado el 01/12/2026 con tres expertos: usabilidad,
| fútbol y análisis; antes, 10/10/2026 por momentos de la semana)
|
| Por **lo que se trabaja**, no por el día: el rival se mira de MD-5 a MD y el
| balón parado toda la semana, así que ordenarlo por momentos partía cada cosa
| en tres o cuatro secciones (el partido de ayer eran ~10 entradas en 3). El
| orden de las secciones sí sigue la semana:
|
|   Inicio — hoy y la Sala de partido (antes fuera del menú).
|   Semana — microciclo, sesión y el análisis del entreno.
|   Próximo rival — todo lo suyo; el rival elegido viaja de pantalla en pantalla.
|   Partido — lo que se prepara: plan, duelos, pizarra y viaje.
|   Balón parado — lo nuestro y su pizarra, de punta a punta.
|   Partido jugado — vídeo, coding y robos/pérdidas/faltas.
|   Plantilla — todo lo del jugador nuestro.
|   Datos y liga — consulta: datos, clasificación, scout y otras ligas.
|   Identidad — la referencia.
|   Club — calendario, material, tareas y lo que no es trabajo.
|   Admin — sólo el administrador (laboratorios de clips, CSV…).
|
| Los nombres dicen lo que hay (01/12/2026, aprobado por el analista). Cada
| entrada lleva `claves`: el nombre de antes y las palabras con que se busca
| («córner», «xG», «viaje»), para que el buscador y Ctrl+K lo encuentren.
| Ningún icono se repite.
*/
export const SECCIONES: Seccion[] = [
  {
    titulo: "Inicio",
    entradas: [
      { href: "/", label: "Hoy", icon: Home, claves: ["Real Madrid Castilla", "portada", "inicio"] },
      { href: "/directo", label: "Sala de partido", icon: Radio, claves: ["directo", "en vivo", "Opta", "marcador", "TV"] },
    ],
  },
  {
    titulo: "Semana",
    entradas: [
      {
        href: "/microcycles",
        label: "Microciclo",
        icon: CalendarDays,
        pestanas: [
          { href: "/microcycles", label: "Semana", titulo: "Microciclo", claves: ["Microciclos", "semana", "MD", "sesiones", "tareas"] },
          { href: "/micro_calendar", label: "Contenidos", titulo: "Contenidos de la semana", claves: ["Contenidos Microciclo", "calendario", "contenidos"] },
          { href: "/laboratorio/microciclo", label: "Editar", titulo: "Editar microciclo", claves: ["Crear o editar microciclo", "crear", "plan semanal"] },
        ],
      },
      {
        href: "/jugadores-sesion",
        label: "Sesión de hoy",
        icon: UsersRound,
        pestanas: [
          { href: "/jugadores-sesion", label: "Equipos", titulo: "Sesión de hoy", claves: ["Jugadores Sesión", "equipos", "petos", "disponibles"] },
          { href: "/training", label: "Disponibilidad", titulo: "Disponibilidad de la sesión", claves: ["disponibilidad", "importar WhatsApp"] },
        ],
      },
      /* Salió de obras el 19/10/2026: para el cuerpo técnico (pide entrar con su cuenta). */
      { href: "/analisis-entrenamiento", label: "Análisis del entreno", icon: ListChecks, claves: ["Análisis de entrenamiento", "objetivos", "entrenamiento"] },
      /* 24/12/2026 (idea de X, @ibonlanda): eliges qué trabajar, la IA propone tres tareas, la ves animada y la ajustas hablando. */
      { href: "/laboratorio/tareas-ia", label: "Creador de tareas", icon: Wand2, soloAdmin: true, claves: ["tareas con IA", "ejercicios", "diseñar tarea", "rondo", "juego de posición", "oleadas", "bloque bajo", "comodín"] },
    ],
  },
  {
    titulo: "Próximo rival",
    entradas: [
      { href: "/rivals", label: "Ficha del rival", icon: Users, claves: ["Plantillas Rivales", "plantilla", "once probable", "rival"] },
      { href: "/scout-rival-collective", label: "Cómo juega", icon: Binoculars, claves: ["Scout Colectivo", "sistema", "fases", "rival"] },
      { href: "/scout-rival-individual", label: "Sus jugadores en vídeo", icon: UserSearch, claves: ["Scout Individual", "clips", "vídeos", "jugadores rival"] },
      { href: "/scout-rival-abp", label: "Su balón parado", icon: Target, claves: ["ABP del Rival", "córner", "falta", "saque", "rival", "penalti", "lanzador", "portero"] },
      { href: "/scout-rival-area", label: "Sus centros", icon: CircleDot, claves: ["Área del Rival", "área", "centros", "remates"] },
      { href: "/analisis-goles", label: "Sus goles", icon: Flame, claves: ["Análisis de goles", "goles", "franjas", "tipología", "remate", "portero", "penalti"] },
    ],
  },
  {
    titulo: "Partido",
    entradas: [
      { href: "/match-preparation", label: "Plan de partido", icon: ClipboardCheck, claves: ["Plan de Partido", "plan"] },
      /* 01/12/2026 (2.ª ronda, fútbol): el informe previo tenía casa en el diálogo de Microciclo y nadie lo encontraba. */
      { href: "/microcycles?informe=previa", label: "Informe previo", icon: FileSearch, claves: ["previa", "informe previo", "informe del partido", "correo"] },
      { href: "/duelos", label: "Duelos", icon: Swords, claves: ["once contra once", "emparejamientos"] },
      { href: "/pizarra-tactica", label: "Pizarra táctica", icon: PenTool, claves: ["Pizarra Táctica", "once", "alineación", "tablero"] },
      /* El viaje vuelve a Partido (01/12/2026): se prepara para el partido; el delegado lo buscaba aquí. */
      { href: "/desplazamiento", label: "Viaje", icon: Bus, claves: ["Desplazamiento", "hotel", "horario", "autobús"] },
    ],
  },
  {
    titulo: "Balón parado",
    entradas: [
      {
        href: "/setpieces",
        label: "ABP del partido",
        icon: Goal,
        pestanas: [
          { href: "/setpieces", label: "A favor", titulo: "ABP a favor", claves: ["ABP Ofensivo", "córner", "falta", "balón parado"] },
          { href: "/setpieces_def", label: "En contra", titulo: "ABP en contra", claves: ["ABP Defensivo", "córner", "falta", "balón parado"] },
          { href: "/throw-ins", label: "Banda a favor", titulo: "Banda a favor", claves: ["Saque de Banda Ofensivo", "saque de banda"] },
          { href: "/throw-ins-def", label: "Banda en contra", titulo: "Banda en contra", claves: ["Saque de Banda Defensivo", "saque de banda"] },
        ],
      },
      /* 07/12/2026: el informe de nuestro ABP ofensivo (Opta), frente a filiales y categoría, con PDF a elegir. */
      /* 07/12/2026: sólo el administrador («que sólo pueda verlo yo con mi usuario»); el candado está en app/abp-informe/layout.tsx. */
      { href: "/abp-informe", label: "Informe de ABP ofensivo", icon: FileChartColumn, soloAdmin: true, claves: ["informe ABP", "córner corto", "córner directo", "falta", "xG", "filiales", "transición", "PDF"] },
      /* 19/12/2026: lo de setpiecegoals.com con nuestras fuentes (Wyscout), para la categoría y la élite. */
      { href: "/abp-goles", label: "Goles a balón parado", icon: Crosshair, claves: ["setpiecegoals", "goles ABP", "córner", "falta", "penalti", "saque de banda", "LaLiga", "Premier", "Serie A", "Bundesliga", "Ligue 1", "élite"] },
      { href: "/abp-pizarra", label: "Pizarra ABP", icon: Projector, claves: ["pizarra", "marcas", "PDF jugadores", "córner", "falta"] },
      { href: "/abp-microciclo", label: "Microciclo ABP", icon: CalendarRange, claves: ["semana ABP", "entreno ABP", "córner", "falta"] },
      /* «Solo que lo vea yo» (20/10/2026): referentes, taller, retos y datos de ABP. */
      /* 10/11/2026: a la vista de todos; sin ser el administrador, la página avisa (PuertaLaboratorio). */
      { href: "/laboratorio/abp", label: "Laboratorio ABP", icon: FlaskConical, claves: ["referentes", "retos", "taller"] },
    ],
  },
  {
    titulo: "Partido jugado",
    entradas: [
      { href: "/match-plans", label: "Vídeos de partidos", icon: Clapperboard, claves: ["Vídeo Análisis Partidos", "post", "vídeo", "balance"] },
      { href: "/coding", label: "Coding", icon: Scissors, claves: ["Coding de Partido", "cortes", "clips", "etiquetar"] },
      { href: "/microcycles?informe=post", label: "Informe post", icon: FileText, claves: ["post", "informe post", "informe del partido", "correo"] },
      /* 03/12/2026: el GPS del partido (Catapult) por momentos del juego, con Opta y Hudl. */
      { href: "/condicional", label: "Condicional", icon: HeartPulse, claves: ["GPS", "Catapult", "físico", "carga", "preparador", "metros", "sprints", "alta intensidad"] },
      /* 13/12/2026: el partido en 2D con la forma del equipo (idea de X, pitch-replay). Junto al Condicional, del que sale; abierta a todo el staff. */
      { href: "/laboratorio/replica", label: "Réplica del partido", icon: Radar, claves: ["réplica 2D", "forma del equipo", "entre líneas", "basculación", "tracking", "pitch replay", "GPS"] },
      {
        href: "/laboratorio/transiciones",
        label: "Robos, pérdidas y faltas",
        icon: Magnet,
        pestanas: [
          { href: "/laboratorio/transiciones", label: "Robos", titulo: "Robos", claves: ["Robos y transiciones", "transiciones", "recuperaciones"] },
          { href: "/laboratorio/perdidas", label: "Pérdidas", titulo: "Pérdidas", claves: ["Pérdidas y transiciones", "transiciones defensivas"] },
          { href: "/laboratorio/faltas", label: "Faltas", titulo: "Faltas", claves: ["Análisis de faltas", "tarjetas"] },
        ],
      },
    ],
  },
  {
    /* Con el nombre entero: «Individual» a secas chocaba con la sección del
       jugador, y el buscador del menú los confundía. */
    titulo: "Plantilla",
    entradas: [
      { href: "/individual", label: "Ficha del jugador", icon: User, claves: ["Plantilla", "individual", "jugador"] },
      {
        href: "/dashboard-plantilla",
        label: "Rendimiento",
        icon: Gauge,
        pestanas: [
          { href: "/dashboard-plantilla", label: "De un vistazo", titulo: "Rendimiento", claves: ["Dashboard de Plantilla", "jornada a jornada"] },
          { href: "/estadisticas-plantilla", label: "Estadísticas", titulo: "Estadísticas de la plantilla", claves: ["Estadísticas de la plantilla", "minutos", "goles", "xG"] },
        ],
      },
      /* 26/11/2026: «una sección general de estadísticas de nuestra plantilla». */
      { href: "/ratings", label: "Valoraciones", icon: Star, claves: ["notas", "puntuaciones"] },
      {
        href: "/individual_proc",
        label: "Seguimiento",
        icon: TrendingUp,
        pestanas: [
          { href: "/individual_proc", label: "Cuadro", titulo: "Seguimiento", claves: ["Dashboard Seguimiento", "objetivos individuales"] },
          { href: "/calendar", label: "Calendario", titulo: "Calendario de seguimiento", claves: ["Calendario Seguimiento", "reuniones"] },
        ],
      },
      { href: "/comparative_ind", label: "Frente a la categoría", icon: Scale, claves: ["Comparativa categoría", "sub-21", "sub-23", "percentil"] },
      { href: "/emotion", label: "Emocional", icon: HeartHandshake, claves: ["radares", "estado emocional"] },
    ],
  },
  {
    titulo: "Datos y liga",
    entradas: [
      { href: "/data-analisis", label: "Análisis de datos", icon: Sigma, claves: ["Wyscout", "Opta", "xG", "PPDA", "métricas", "estilos"] },
      { href: "/collective_history", label: "Clasificación", icon: History, claves: ["Histórico Competición", "puntos", "tabla", "liga"] },
      /* 29/11/2026: «scout de la liga» con Wyscout y Opta, en dos secciones (jugadores y equipos). */
      {
        href: "/scout-liga",
        label: "Scout de la liga",
        icon: Telescope,
        pestanas: [
          { href: "/scout-liga", label: "Jugadores", titulo: "Jugadores de la liga", claves: ["Scout de la liga", "fichajes", "talento", "buscador"] },
          { href: "/scout-liga-equipos", label: "Equipos", titulo: "Equipos de la liga", claves: ["Scout de la liga · Equipos", "equipos"] },
        ],
      },
      { href: "/comparativa-ligas", label: "Otras ligas", icon: Globe, claves: ["Comparativa de ligas", "Ligue 1", "Premier", "estilo"] },
      /* 04/12/2026: buscador de jugadores y equipos con pregunta o filtros. */
      { href: "/buscador", label: "Buscador", icon: Sparkles, claves: ["Buscador de jugadores", "buscar jugador", "buscar equipo", "scouting", "pregunta", "ranking", "pivote", "fichajes"] },
    ],
  },
  {
    titulo: "Identidad",
    entradas: [
      { href: "/game-model", label: "Modelo de juego", icon: Network, claves: ["Identidad de Juego", "principios"] },
      { href: "/identidad-posicional", label: "Perfil por puesto", icon: LayoutGrid, claves: ["Identidad Posicional", "puestos"] },
      {
        href: "/identidad-cultura",
        label: "Cultura y valores",
        icon: ScrollText,
        pestanas: [
          { href: "/identidad-cultura", label: "Cultura", titulo: "Cultura", claves: ["Identidad y Cultura", "documento", "valores"] },
          { href: "/team-values", label: "Votación de valores", titulo: "Valores del vestuario", claves: ["Dinámicas y Valores", "votación", "antivalores"] },
        ],
      },
      { href: "/identidad-campo", label: "Identidad en el campo", icon: Compass, claves: ["Identidad en el Campo", "cruce"] },
    ],
  },
  {
    /* Lo del club y lo que no es trabajo: la quiniela y las apuestas se miran
       el lunes, cuando ya está lo importante. */
    titulo: "Club",
    entradas: [
      { href: "/calendar_general", label: "Calendario del club", icon: CalendarCog, claves: ["Calendario Operativa", "operativa"] },
      { href: "/general", label: "Material semanal", icon: Database, claves: ["Repositorio semanal", "repositorio", "documentos"] },
      /* Los escudos son mantenimiento del club, no un laboratorio (11/10/2026); para todo el staff desde el 02/12/2026. */
      { href: "/laboratorio/escudos", label: "Escudos de la liga", icon: Medal, claves: ["escudos", "logos"] },
      /* Las tareas con alerta, con su barra de Operativa como /general (30/10/2026). */
      { href: "/alertas", label: "Tareas y alertas", icon: AlarmClock, claves: ["tareas", "avisos", "mis tareas"] },
      { href: "/quiniela", label: "Quiniela", icon: Trophy, claves: ["Quiniela de la Semana"] },
      { href: "/laboratorio/apuestas", label: "Apuestas del staff", icon: Dices, claves: ["apuestas"] },
    ],
  },
  {
    /* Sólo el administrador (01/12/2026): lo que se construye o se mantiene. */
    titulo: "Admin",
    entradas: [
      /* 24/11/2026: «en una sección que sólo vea yo» (layout con candado en el servidor).
         26/11/2026: «todo en zona de laboratorio de clips rivales o laboratorio de clips individuales propios». */
      { href: "/laboratorio/jugadores-rival", label: "Clips del rival", icon: Film, soloAdmin: true, claves: ["Laboratorio de clips rivales", "vídeo jugador rival"] },
      { href: "/laboratorio/clips-propios", label: "Clips propios", icon: Video, soloAdmin: true, claves: ["Laboratorio de clips individuales propios"] },
      /* 13/12/2026: idea de X (el gol explicado de Astra), «secciones privadas sólo para mí». */
      { href: "/laboratorio/gol-explicado", label: "Gol explicado", icon: Goal, soloAdmin: true, claves: ["gol explicado", "nota por jugador", "relato", "voz en off", "Astra"] },
      /* 15/12/2026: los rótulos Astra de LaLiga TV (estela de la conducción y «desde medio campo»), sólo para el admin. */
      { href: "/laboratorio/ruptura", label: "Rompe líneas", icon: Route, soloAdmin: true, claves: ["ruptura", "rompelíneas", "jugada que rompe", "huella", "km/h", "conducción", "metros ganados", "líneas superadas", "desde medio campo", "xT", "Astra"] },
      /* 26/12/2026: «sé proactivo una vez a la semana»: lo nuevo de GitHub, X, Opta/Wyscout/Hudl y el stack, con «Hazlo». */
      /* 30/12/2026: idea de X (@carzo4, «¿un pase acertado es siempre una buena decisión?»), «una sección nueva sólo para mí». */
      { href: "/laboratorio/decisiones", label: "Decisiones con balón", icon: Brain, soloAdmin: true, claves: ["toma de decisiones", "calidad de la decisión", "ejecución", "pase acertado", "conservador", "xPV", "tiempo con balón", "carzo4"] },
      { href: "/laboratorio/radar", label: "Radar semanal", icon: SatelliteDish, soloAdmin: true, claves: ["radar", "novedades", "GitHub", "avances", "últimas novedades", "estado del arte", "releases"] },
      { href: "/data-center", label: "Subir CSV", icon: Upload, soloAdmin: true, claves: ["Centro de Datos", "CSV"] },
    ],
  },
  {
    /* Lo que no está terminado, junto y al final: se ve, pero no se cruza con
       la semana. El área y el calendario condicional vinieron aquí el
       11/10/2026: el cuerpo técnico no los quiere usables de momento (y el
       01/12/2026 el analista decide que sigan aquí). */
    titulo: "En obras",
    entradas: [
      { href: "#area-condicional", label: "Área Condicional", icon: Dumbbell, obras: EN_OBRAS },
      { href: "#calendario-condicional", label: "Calendario Condicional", icon: CalendarClock, obras: EN_OBRAS },
      { href: "#pizarra-sesion", label: "Pizarra Sesión", icon: PencilRuler, obras: EN_OBRAS },
      { href: "#pizarra-competicion", label: "Pizarra Competición", icon: Presentation, obras: EN_OBRAS },
      {
        href: "#laboratorio",
        label: "Borrador del plan (IA)",
        icon: Sparkles,
        obras:
          "La prueba del borrador del plan sigue en /laboratorio, pero no se entra desde aquí hasta que se decida si pasa a producción",
      },
    ],
  },
]

/* Lo último del menú: no se entra aquí a trabajar, se entra a poner algo al día. */
export const AJUSTES: Seccion = {
  titulo: "Ajustes",
  entradas: [{ href: "/ajustes", label: "Poner al día", icon: Settings }],
}

/*
| Lo que ve cada uno.
|
| «En obras» sólo lo ve el administrador (11/10/2026): al cuerpo técnico le
| salían cinco entradas tachadas que no llevan a ningún sitio, y en un menú
| que se desplaza eso es ruido. Quien las necesita ver para decidir qué pasa
| a producción es quien entra en Ajustes. Y Ajustes, sólo quien puede tocarlo.
|
| Lo usan el menú y la paleta, para que los dos enseñen exactamente lo mismo.
*/
export function entradasDelMenu({ admin, ajustes, jugador = false }: { admin: boolean; ajustes: boolean; jugador?: boolean }): Seccion[] {
  /* Acceso de jugadores (18/11/2026): sólo sus pantallas (lib/acceso/rutas.ts), con su inicio delante. */
  if (jugador) {
    /* Con pestañas, sólo las suyas; la entrada lleva a la primera que puede ver. */
    const paraJugador = (entrada: Entrada): Entrada | null => {
      if (entrada.obras || entrada.soloAdmin) return null
      if (!entrada.pestanas?.length) return pantallaDeJugador(entrada.href) ? entrada : null
      const pestanas = entrada.pestanas.filter((p) => pantallaDeJugador(p.href))
      return pestanas.length ? { ...entrada, href: pestanas[0].href, pestanas } : null
    }
    const suyas = SECCIONES.map((seccion) => ({ ...seccion, entradas: seccion.entradas.map(paraJugador).filter((e): e is Entrada => !!e) })).filter((seccion) => seccion.entradas.length)
    return [{ titulo: "Inicio", entradas: [{ href: "/jugadores", label: "Real Madrid Castilla", icon: Home }] }, ...suyas]
  }

  const visibles = admin
    ? SECCIONES
    : SECCIONES.map((seccion) => ({ ...seccion, entradas: seccion.entradas.filter((entrada) => !entrada.soloAdmin) })).filter(
        (seccion) => seccion.entradas.length && !seccion.entradas.every((entrada) => entrada.obras),
      )

  return ajustes ? [...visibles, AJUSTES] : visibles
}

/* ------------------------------------------------------------------ */
/*  EL MENÚ FIJADO, RECORDADO EN ESTE DISPOSITIVO                      */
/* ------------------------------------------------------------------ */

const CLAVE_FIJADO = "rmcf-menu-fijado"

const oyentes = new Set<() => void>()

/**
 * Si una entrada del menú es la pantalla en la que se está. También en sus
 * subrutas (19/10/2026): en /obras/entrenamiento o /laboratorio/apuestas el
 * menú no marcaba nada. Las de ancla (#…) y con consulta (?…) sólo exactas.
 */
function rutaActiva(pathname: string | null, href: string) {
  if (!pathname) return false;
  if (pathname === href) return true;
  if (href === "/" || href.startsWith("#") || href.includes("?")) return false;

  return pathname.startsWith(`${href}/`);
}

/** Si se está en la entrada o en cualquiera de sus pestañas. */
export function entradaActiva(pathname: string | null, entrada: Entrada) {
  return rutasDe(entrada).some((href) => rutaActiva(pathname, href))
}

function suscribeFijado(avisa: () => void) {
  oyentes.add(avisa)
  window.addEventListener("storage", avisa)

  return () => {
    oyentes.delete(avisa)
    window.removeEventListener("storage", avisa)
  }
}

function leeFijado() {
  try {
    return localStorage.getItem(CLAVE_FIJADO) === "1"
  } catch {
    return false
  }
}

/* En el servidor —y en el primer pintado— el menú va plegado. */
const fijadoEnServidor = () => false

function guardaFijado(valor: boolean) {
  try {
    localStorage.setItem(CLAVE_FIJADO, valor ? "1" : "0")
  } catch {
    /* Modo privado: se fija sólo hasta recargar. */
  }

  oyentes.forEach((avisa) => avisa())
}

/* ------------------------------------------------------------------ */
/*  EL COMPONENTE                                                      */
/* ------------------------------------------------------------------ */

export function Sidebar() {
  const pathname = usePathname()
  const router = useRouter()

  const { visible: puedeVolver, volver } = useVolver()

  /* Cajón del móvil. */
  const [open, setOpen] = useState(false)

  /* Escritorio: el ratón está encima (se despliega sin fijar). */
  const [encima, setEncima] = useState(false)

  const fijado = useSyncExternalStore(suscribeFijado, leeFijado, fijadoEnServidor)

  const [busca, setBusca] = useState("")

  const nav = useRef<HTMLElement>(null)
  const cajaBusca = useRef<HTMLInputElement>(null)

  /* Ajustes sólo para Víctor: con la sesión de administrador o con su cuenta. */
  const { admin } = useAdmin()
  const { yo } = useQuinielaSesion()
  const esJugador = useEsJugador()
  const veAjustes = !esJugador && (admin === true || yo?.slug === "victor-cea")

  /* En escritorio, desplegado = ratón encima o fijado. En móvil siempre. */
  const desplegado = encima || fijado

  useBodyScrollLock(open)

  /* Escape cierra el cajón del móvil. */
  useEffect(() => {
    if (!open) return

    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false)
    }

    window.addEventListener("keydown", tecla)

    return () => window.removeEventListener("keydown", tecla)
  }, [open])

  /*
  | El rail no se despliega al primer roce.
  |
  | Cruzar la pantalla con el ratón pasa por el rail, y si se abriera al
  | instante parpadearía cada vez. Un cuarto de segundo distingue «paso por
  | aquí» de «vengo a mirar el menú». Al salir se pliega en el acto.
  */
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null)

  const alEntrar = useCallback(() => {
    if (window.innerWidth < 768) return

    espera.current = setTimeout(() => setEncima(true), 220)
  }, [])

  const alSalir = useCallback(() => {
    if (espera.current) clearTimeout(espera.current)

    setEncima(false)
  }, [])

  useEffect(() => () => {
    if (espera.current) clearTimeout(espera.current)
  }, [])

  /*
  | La entrada activa, a la vista.
  |
  | Con cuarenta entradas la de la página actual suele estar por debajo del
  | borde. Al cambiar de página —y al abrir el cajón— el listado se coloca
  | para que quede centrada. Se mueve el `scrollTop` del `nav`, no
  | `scrollIntoView`, que también arrastraría la página de detrás.
  */
  useEffect(() => {
    const lista = nav.current

    if (!lista) return

    const activa = lista.querySelector<HTMLElement>('[aria-current="page"]')

    if (!activa) return

    const destino = activa.offsetTop - lista.clientHeight / 2 + activa.offsetHeight / 2

    lista.scrollTop = Math.max(0, destino)
  }, [pathname, open])

  /*
  | Recientes: las cinco entradas del menú que más se abren aquí, sin la
  | página en la que ya se está ni la portada (que tiene su icono fijo
  | arriba). Se piden más de cinco porque el contador también cuenta rutas
  | que no están en el menú (lo que se abre desde las tarjetas de la portada).
  */
  const masVisitadas = useRutasMasVisitadas(12, [pathname, "/"])

  const recientes = useMemo(() => {
    const porHref = new Map(
      SECCIONES.concat(AJUSTES).flatMap((seccion) =>
        seccion.entradas.filter((entrada) => !entrada.obras && !entrada.soloAdmin).flatMap((entrada) => rutasDe(entrada).map((href) => [href, entrada] as const)),
      ),
    )

    return masVisitadas
      .map((href) => porHref.get(href))
      .filter((entrada): entrada is Entrada => Boolean(entrada))
      .filter((entrada, i, todas) => todas.indexOf(entrada) === i)
      .filter((entrada) => entrada.href !== "/ajustes" || veAjustes)
      .filter((entrada) => !esJugador || pantallaDeJugador(entrada.href))
      .slice(0, 5)
  }, [masVisitadas, veAjustes, esJugador])

  const secciones = useMemo(() => {
    const todas = entradasDelMenu({ admin: admin === true, ajustes: veAjustes, jugador: esJugador })

    const clave = foldText(busca.trim())

    /* Sin búsqueda, los recientes van delante; buscando, sólo el menú:
       repetir la misma entrada dos veces en un resultado confunde. */
    if (!clave) {
      return recientes.length > 0 ? [{ titulo: "Recientes", entradas: recientes }, ...todas] : todas
    }

    return todas
      .map((seccion) => ({
        ...seccion,
        entradas: seccion.entradas.filter(
          (entrada) =>
            foldText(entrada.label).includes(clave) ||
            foldText(seccion.titulo).includes(clave) ||
            textosDe(entrada).some((c) => foldText(c).includes(clave)),
        ),
      }))
      .filter((seccion) => seccion.entradas.length > 0)
  }, [busca, admin, veAjustes, recientes, esJugador])

  const seccionActiva = useMemo(
    () =>
      SECCIONES.concat(AJUSTES).find((seccion) =>
        seccion.entradas.some((entrada) => entradaActiva(pathname, entrada)),
      )?.titulo ?? "",
    [pathname],
  )

  const cierra = () => {
    setOpen(false)
    setBusca("")
  }

  /* El icono plegado se centra; desplegado va con su rótulo al lado. */
  const soloIcono = (ocultoEnEscritorio: boolean) =>
    cn("md:hidden", !ocultoEnEscritorio && "md:inline")

  return (
    <>
      {/* BOTÓN MÓVIL */}
      <button
        data-export-hide
        onClick={() => setOpen(true)}
        aria-label="Abrir el menú"
        aria-expanded={open}
        className="fixed left-1 top-4 z-50 rounded-2xl border border-white/10 bg-[#111827]/90 p-3 text-white backdrop-blur-md shadow-lg md:hidden"
      >
        <Menu size={20} />
      </button>

      {/*
        VOLVER — MÓVIL

        Al lado de la hamburguesa y no dentro del menú: si hay que abrir el
        menú para volver, ya no es un atajo. Va más estrecho que ella a
        propósito, para que la cabecera siga cabiendo en un móvil de 360 px.
      */}
      {puedeVolver && (
        <button
          data-export-hide
          onClick={volver}
          title="Volver a la página anterior"
          aria-label="Volver a la página anterior"
          className="fixed left-[52px] top-[18px] z-50 rounded-2xl border border-white/10 bg-[#111827]/90 p-2.5 text-white backdrop-blur-md shadow-lg md:hidden"
        >
          <ArrowLeft size={18} />
        </button>
      )}

      {/* VELO MÓVIL */}
      {open && (
        <div
          data-export-hide
          onClick={cierra}
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px] md:hidden"
        />
      )}

      {/*
        EL HUECO EN LA PÁGINA

        En escritorio este contenedor es lo único que ocupa sitio en el flujo:
        78 px plegado, 280 fijado. Es pegajoso y mide la pantalla de alto, y el
        panel de dentro va en absoluto respecto de él: puede desplegarse por
        encima del contenido sin que éste se mueva. En móvil no ocupa nada
        (el panel es `fixed`).
      */}
      {/*
        LA FRANJA DE TODA LA PÁGINA (07/11/2026, fútbol). El hueco pegajoso
        mide la pantalla; en páginas largas, al bajar (y en las capturas de
        página entera) el blanco del rail se cortaba a media altura y debajo
        quedaba el gris de la página. Esta franja estira hasta el final con el
        mismo fondo y borde, y el hueco pegajoso va dentro.
      */}
      <div
        data-export-hide
        className={cn(
          /* `bg-[#111827]` sin prefijo (16/11/2026): con `md:` la tabla del modo día no lo
             traducía y, por debajo del panel fijo (100dvh), el hueco salía en franja oscura.
             En el móvil el hueco mide 0, así que el fondo no se ve. */
          "w-0 shrink-0 self-stretch bg-[#111827] transition-[width] duration-300 ease-in-out md:min-h-[100dvh] md:border-r md:border-white/10",
          fijado ? "md:w-[280px]" : "md:w-[78px]",
        )}
      >
      <div
        data-export-hide
        /*
          El `z-40` va AQUÍ y no sólo en el panel: un elemento `sticky` crea su
          propio contexto de apilado, así que el `z` del panel no sale de él y
          el menú desplegado se quedaba por debajo de la cabecera (`z-30`) y de
          las fotos de la página. Por debajo de los modales (`z-50`) sigue.
        */
        className="relative w-full md:sticky md:top-0 md:z-40 md:h-[100dvh]"
      >
      <aside
        onMouseEnter={alEntrar}
        onMouseLeave={alSalir}
        aria-label="Menú de la plataforma"
        /* 19/12/2026: lo mide lib/ui/ajusta-menu.ts para que ningún desplegable quede debajo. */
        data-menu-lateral
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[min(300px,86vw)] flex-col border-r border-white/10 bg-[#111827] transition-[transform,width,box-shadow] duration-300 ease-in-out",
          open ? "translate-x-0 shadow-[24px_0_80px_rgba(0,0,0,.5)]" : "-translate-x-full",
          /* En escritorio: en absoluto dentro del hueco, siempre a la vista. */
          "md:absolute md:inset-y-0 md:left-0 md:z-40 md:translate-x-0 md:shadow-none",
          desplegado ? "md:w-[280px]" : "md:w-[78px]",
          /* Desplegado por el ratón (no fijado) va por encima: con sombra. */
          encima && !fijado && "md:shadow-[24px_0_80px_rgba(0,0,0,.45)]",
        )}
      >
        {/* ---------- CABECERA ---------- */}

        <div
          className={cn(
            "flex shrink-0 items-center gap-3 border-b border-white/[0.08] px-4 py-3 md:py-4",
            !desplegado && "md:justify-center md:px-0",
          )}
        >
          {/* Móvil: el escudo y el nombre; escritorio: el botón de fijar. */}
          <div className="flex min-w-0 flex-1 items-center gap-3 md:hidden">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.04]">
              <Image src="/logo.png" alt="" width={22} height={22} />
            </span>

            <span className="min-w-0">
              <span className="block truncate text-[10px] uppercase tracking-[0.28em] text-[#C8A96B]">
                Real Madrid Castilla
              </span>
              <span className="block truncate text-sm font-semibold text-white">
                Plataforma Integral
              </span>
            </span>
          </div>

          <button
            onClick={cierra}
            aria-label="Cerrar el menú"
            className="shrink-0 rounded-xl p-2 text-white/70 hover:bg-white/5 hover:text-white md:hidden"
          >
            <X size={20} />
          </button>

          {/*
            FIJAR EL MENÚ

            Fijado deja de depender del ratón —que en el iPad no existe— y
            ocupa su sitio en la página. Se recuerda en este dispositivo.
          */}
          <button
            onClick={() => guardaFijado(!fijado)}
            title={fijado ? "Soltar el menú: se pliega y se abre al pasar el ratón" : "Fijar el menú abierto"}
            aria-label={fijado ? "Soltar el menú" : "Fijar el menú abierto"}
            aria-pressed={fijado}
            className={cn(
              "hidden items-center gap-3 rounded-2xl px-3 py-2 text-gray-300 transition hover:bg-white/5 hover:text-white md:flex",
              desplegado ? "w-full" : "justify-center",
            )}
          >
            {fijado ? <PanelLeftClose size={18} /> : <PanelLeftOpen size={18} />}

            {desplegado && (
              <span className="truncate text-[12px] uppercase tracking-[0.2em] text-gray-500">
                {fijado ? "Soltar menú" : "Fijar menú"}
              </span>
            )}
          </button>
        </div>

        {/* ---------- VOLVER (escritorio) y BUSCAR ---------- */}

        <div className={cn("shrink-0 space-y-2 px-3 pt-3", !desplegado && "md:px-2")}>
          {puedeVolver && (
            <button
              onClick={volver}
              title="Volver a la página anterior"
              aria-label="Volver a la página anterior"
              className={cn(
                "hidden w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-sm text-gray-300 transition hover:bg-white/5 hover:text-white md:flex",
                !desplegado && "md:justify-center md:px-0",
              )}
            >
              <ArrowLeft size={18} className="shrink-0" />
              {desplegado && <span>Volver</span>}
            </button>
          )}

          {/* Plegado, la lupa despliega y enfoca; desplegado, es la caja. */}
          {desplegado || open ? (
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />

              <input
                ref={cajaBusca}
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setBusca("")

                  /* Intro entra en la primera que queda (19/10/2026): antes no
                     hacía nada y había que ir a por ella con el ratón. */
                  if (e.key === "Enter" && busca.trim()) {
                    const primera = secciones.flatMap((s) => s.entradas).find((entrada) => !entrada.obras)

                    if (primera) {
                      e.preventDefault()
                      trackModuleVisit(primera.href)
                      cierra()
                      router.push(primera.href)
                    }
                  }
                }}
                enterKeyHint="go"
                placeholder="Buscar en el menú…"
                aria-label="Buscar en el menú"
                className="w-full rounded-2xl border border-white/10 bg-white/[0.03] py-2.5 pl-10 pr-9 text-sm text-white outline-none transition placeholder:text-white/30 focus:border-[#D8B45A]/50 focus:bg-white/[0.06]"
              />

              {busca && (
                <button
                  type="button"
                  onClick={() => setBusca("")}
                  aria-label="Limpiar la búsqueda"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-white/40 transition hover:bg-white/10 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                guardaFijado(true)
                setTimeout(() => cajaBusca.current?.focus(), 50)
              }}
              title="Buscar en el menú"
              aria-label="Buscar en el menú"
              className="hidden w-full items-center justify-center rounded-2xl px-0 py-2.5 text-gray-300 transition hover:bg-white/5 hover:text-white md:flex"
            >
              <Search size={18} />
            </button>
          )}
        </div>

        {/* ---------- LAS ENTRADAS ---------- */}

        {/*
          Más alto que la pantalla: scrollea aquí dentro, no en la página. Así
          el listado entero se alcanza siempre, aunque el contenedor de la
          página cree su propio contexto de scroll.
        */}
        <nav
          ref={nav}
          className={cn(
            "min-h-0 flex-1 space-y-7 overflow-y-auto overflow-x-hidden overscroll-contain px-3 pb-8 pt-4",
            !desplegado && "md:px-2",
          )}
          /* 01/12/2026 (2.ª ronda, usabilidad): plegado y desplazado, el primer icono salía cortado a ras de la lupa.
             El borde de arriba se funde (los 16 px de `pt-4` no tapan nada sin desplazar). */
          style={{ WebkitOverflowScrolling: "touch", maskImage: "linear-gradient(to bottom, transparent, black 16px)", WebkitMaskImage: "linear-gradient(to bottom, transparent, black 16px)" }}
        >
          {secciones.length === 0 && (
            <p className="px-2 py-6 text-center text-[12px] text-white/35">
              Nada en el menú se llama «{busca}».
            </p>
          )}

          {secciones.map((seccion) => {
            const activa = seccion.titulo === seccionActiva

            return (
              <div key={seccion.titulo}>
                {/*
                  Plegado no cabe el rótulo: va una rayita, y la de la sección
                  en la que se está, dorada. Desplegado, el rótulo entero.
                */}
                <div
                  aria-hidden="true"
                  className={cn(
                    "mx-auto mb-3 hidden h-px w-7",
                    activa ? "bg-[#D8B45A]/70" : "bg-white/10",
                    !desplegado && "md:block",
                  )}
                />

                <p
                  className={cn(
                    "mb-2 flex items-center gap-2 px-2 text-[11px] uppercase tracking-[0.25em]",
                    activa ? "text-[#D8B45A]" : "text-gray-500",
                    !desplegado && "md:hidden",
                  )}
                >
                  {seccion.titulo === "Recientes" && <History size={11} className="text-[#C8A96B]" />}
                  {seccion.titulo}
                </p>

                <div className="space-y-1 text-sm">
                  {seccion.entradas.map((entrada) => {
                    const Icono = entrada.icon

                    const esActiva = entradaActiva(pathname, entrada)

                    if (entrada.obras) {
                      return (
                        <div
                          key={entrada.href}
                          aria-disabled="true"
                          title={`${entrada.label} — ${entrada.obras}`}
                          className={cn(
                            "flex cursor-not-allowed select-none items-center gap-3 rounded-2xl px-4 py-2.5 text-gray-500 opacity-60",
                            !desplegado && "md:justify-center md:px-0",
                          )}
                        >
                          <Icono size={18} className="shrink-0" />

                          <span
                            className={cn(
                              "min-w-0 flex-1 truncate line-through decoration-gray-600",
                              soloIcono(!desplegado),
                            )}
                          >
                            {entrada.label}
                          </span>
                        </div>
                      )
                    }

                    return (
                      <Link
                        key={entrada.href}
                        href={entrada.href}
                        prefetch={false}
                        title={entrada.label}
                        aria-current={esActiva ? "page" : undefined}
                        onClick={() => {
                          trackModuleVisit(entrada.href)
                          cierra()
                        }}
                        className={cn(
                          "relative flex items-center gap-3 rounded-2xl px-4 py-2.5 transition-all duration-200",
                          esActiva
                            ? "border border-white/10 bg-white/5 text-white"
                            : "text-gray-300 hover:bg-white/5 hover:text-white",
                          !desplegado && "md:justify-center md:px-0",
                        )}
                      >
                        {/* La barra dorada: se ve también plegado. */}
                        {esActiva && (
                          <span
                            aria-hidden
                            className="absolute inset-y-2 left-0 w-[3px] rounded-full"
                            style={{ background: "#D8B45A" }}
                          />
                        )}

                        <Icono
                          size={18}
                          className={cn("shrink-0", esActiva && "text-[#F7D98B]")}
                        />

                        <span className={cn("min-w-0 flex-1 truncate", soloIcono(!desplegado))}>
                          {entrada.label}
                        </span>
                      </Link>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </nav>
      </aside>
      </div>
      </div>
    </>
  )
}
