/**
 * QUÉ SE ACTUALIZA SOLO, Y CUÁNDO FUE LA ÚLTIMA VEZ (09/11/2026).
 *
 * Lo pidió el analista: una pestaña en Ajustes con la lista de los datos que
 * se van poniendo al día (quiniela, equipos rivales, ABP, datos de la jornada,
 * laboratorio de ABP…). Cada entrada dice qué alimenta, de dónde sale, cada
 * cuánto se hace y DÓNDE MIRAR SU FECHA, que es la del dato de verdad:
 *
 * - `docs` / `prefijos`: documentos de Supabase (`updated_at`).
 * - `ficheros`: ficheros de `public/data` que se publican con la web; su
 *   fecha es la del último commit en GitHub (el repo es público).
 *
 * `cadaHoras` es lo que se espera entre dos actualizaciones: con más del
 * doble (y un margen) se marca «atrasada». `encargo` enlaza con el botón de
 * siempre de Ajustes cuando se puede pedir a mano.
 *
 * Al añadir un proceso nuevo que ponga datos al día, añádelo aquí.
 */
import type { Tarea } from "@/lib/mantenimiento";

export type Grupo = "jornada" | "diario" | "semanal" | "continuo" | "mano";

export type Actualizacion = {
  clave: string;
  nombre: string;
  /** Qué pantallas o informes come de esto. */
  alimenta: string;
  fuente: string;
  /** Cuándo se hace, en palabras. */
  cuando: string;
  grupo: Grupo;
  cadaHoras?: number;
  /**
   * Sólo cambia cuando hay partido (24/12/2026): se marca atrasada si el
   * Castilla ha jugado hace más de 36 h y el dato es de antes de ese partido.
   * Sin esto, en el parón (20/12 → 02/01) salía «atrasada» lo que estaba bien.
   */
  porJornada?: boolean;
  docs?: string[];
  prefijos?: string[];
  ficheros?: string[];
  encargo?: Tarea;
  /** La pantalla donde se ve. */
  enlace?: string;
};

export const GRUPOS: { grupo: Grupo; titulo: string; texto: string }[] = [
  { grupo: "jornada", titulo: "Cada noche · la jornada", texto: "La tarea «Jornada nocturna» del ordenador del club, a las 00:00 y, si no sale, cada dos horas hasta que salga." },
  { grupo: "diario", titulo: "Cada mañana", texto: "Tareas del ordenador del club a primera hora." },
  { grupo: "semanal", titulo: "Cada semana o cada mes", texto: "Las descargas de Wyscout." },
  { grupo: "continuo", titulo: "Durante el día", texto: "Lo que el vigía del ordenador del club refresca solo o recoge en cuanto aparece." },
  { grupo: "mano", titulo: "Cuando se pide", texto: "No tienen hora: se lanzan desde aquí o desde su pantalla." },
];

export const ACTUALIZACIONES: Actualizacion[] = [
  /* ---------- Cada noche: la jornada ---------- */
  {
    clave: "jornada",
    nombre: "Datos de la jornada",
    alimenta: "Resultados, goleadores con su asistente, alineaciones, tarjetas y clasificación: plantillas rivales, informes y portada",
    fuente: "Opta (BeSoccer, que lo daba antes, está bloqueado desde el 02/12)",
    cuando: "Al acabar cada partido de la liga y cada noche",
    grupo: "jornada",
    porJornada: true,
    docs: ["rivals:informe"],
    encargo: "rivales",
    enlace: "/rivals",
  },
  {
    clave: "rivales-stats",
    nombre: "Fichas de los jugadores rivales",
    alimenta: "Minutos, goles y tarjetas de cada rival, «Cómo llega» y las fichas de /rivals",
    fuente: "La Preferente y las alineaciones de Opta",
    cuando: "Cada noche (con la jornada)",
    grupo: "jornada",
    cadaHoras: 24,
    docs: ["rivals:stats"],
    encargo: "rivales",
    enlace: "/rivals",
  },
  {
    clave: "plantillas-rivales",
    nombre: "Altas, bajas y dorsales de los equipos rivales",
    alimenta: "El aviso de cambios en las plantillas rivales y las caras que faltaban",
    fuente: "Opta: quien juega con el rival y no está en su plantilla de la hoja; dorsales de Opta (el número con el que jugó su último partido; el acta de la RFEF no se puede leer y Wyscout no trae dorsal), fotos vacías y alturas de Transfermarkt desde el 30/12 (BeSoccer, bloqueado)",
    cuando: "Cada noche (con la jornada)",
    grupo: "jornada",
    cadaHoras: 24,
    docs: ["rivals:cotejo"],
    encargo: "rivales",
    enlace: "/rivals",
  },
  {
    clave: "entrenadores-rivales",
    nombre: "Entrenador de cada rival y desde cuándo",
    alimenta: "El filtro «Temporada entera / Desde el cambio del último entrenador» de Cómo juega",
    fuente: "Historial de entrenadores de Transfermarkt (las actas de la RFEF lo traen, pero su web prohíbe la entrada a programas; Opta y Wyscout no lo dan), con Opta para contar sus partidos desde el cambio",
    cuando: "Cada lunes a las 6:30 (tarea «RMCF Castilla - Entrenadores rivales»)",
    grupo: "semanal",
    cadaHoras: 24 * 8,
    docs: ["rivals:entrenadores"],
    enlace: "/scout-rival-collective",
  },
  {
    clave: "castilla-besoccer",
    nombre: "Nuestra plantilla en BeSoccer",
    alimenta: "El enlace a su ficha de BeSoccer, la foto y el nombre completo de cada jugador en las fichas individuales",
    fuente: "BeSoccer (bloqueado desde el 02/12; no cambia: minutos, goles y tarjetas ya salen de Opta en Valoraciones)",
    cuando: "Cuando llega un jugador nuevo y BeSoccer deja leer",
    grupo: "mano",
    docs: ["castilla:besoccer"],
    encargo: "rivales",
    enlace: "/ratings",
  },
  {
    clave: "goles",
    nombre: "Goles de la liga",
    alimenta: "Análisis de goles: franjas, local/visitante y tipología",
    fuente: "Opta (con el informe de la jornada) y Hudl para los nuestros",
    cuando: "Cada noche (con la jornada)",
    grupo: "jornada",
    cadaHoras: 24,
    docs: ["goles:analisis"],
    encargo: "rivales",
    enlace: "/analisis-goles",
  },
  {
    clave: "goles-video-opta",
    nombre: "Vídeo de cada gol (Opta)",
    alimenta: "Análisis de goles → «Ver de seguido»: el corte de la retransmisión de cada gol",
    fuente: "Opta ProVision",
    cuando: "Cada noche en la nube (GitHub, 00:35); el PC sólo lo repite si la nube no lo hizo. Primero el Castilla, el Murcia y los próximos rivales",
    grupo: "jornada",
    cadaHoras: 24,
    docs: ["opta:goles-video"],
    enlace: "/analisis-goles",
  },
  {
    /* 17/11/2026: scripts/hudl-clips-rival.mjs (paso 11 de la jornada nocturna y encargo `hudl-clips`). */
    clave: "hudl-clips",
    nombre: "Clips de Hudl de los jugadores rivales",
    alimenta: "Scout individual, Plantillas rivales y la tira de accesos del rival: «⬇ Descargar sus clips» de cada jugador",
    fuente: "Hudl (listas «RIVAL - JUGADOR» de la biblioteca del Castilla)",
    cuando: "Cada noche (con la jornada) y al pulsar «Pedir a Hudl»; primero el próximo rival",
    grupo: "jornada",
    cadaHoras: 24,
    docs: ["hudl:clips-rival"],
    encargo: "hudl-clips",
    enlace: "/scout-rival-individual",
  },
  /* 12/12/2026: «Jugadores rivales en vídeo (Opta)» retirado; los del próximo rival salen de Hudl (hudl-clips). */
  {
    /* 26/11/2026: scripts/opta-clips-castilla.mjs. Desde el 25/12/2026, en la nube (opta-clips.yml cada 2 h) y en el PC sólo como respaldo con Hudl (clips-al-dia.cmd a las 6:00, 12:00 y 18:00, más las 10:00 de sábado a lunes). Sólo el administrador. */
    clave: "opta-clips-castilla",
    nombre: "Clips de los nuestros (Opta)",
    alimenta: "Laboratorio de clips individuales propios (sólo el administrador): todos los clips de Cestero, Sergio Martínez, Roberto Martín y el 10 de cada partido, con carátula y vídeo completo",
    fuente: "Opta ProVision (evento a evento, números y vídeo del partido)",
    cuando: "En la nube cada 2 h (7:20-23:20) en cuanto Opta tiene el vídeo; el PC lo repite con Hudl si el vídeo de Opta no trae marcador",
    grupo: "jornada",
    cadaHoras: 8 * 24,
    docs: ["opta:clips-castilla"],
    enlace: "/laboratorio/clips-propios",
  },
  {
    clave: "abp-cortes",
    nombre: "Vídeo de cada acción a balón parado",
    alimenta: "Los cortes de ABP ofensivo y defensivo de cada jornada",
    fuente: "Hudl y vídeo del partido",
    cuando: "Cada noche (con la jornada)",
    grupo: "jornada",
    cadaHoras: 24 * 7,
    docs: ["abp:cortes"],
    enlace: "/setpieces",
  },
  {
    clave: "quiniela",
    nombre: "Resultados de la quiniela",
    alimenta: "El 1-X-2 de la jornada y el ranking de acierto",
    fuente: "Opta (BeSoccer de reserva)",
    cuando: "Al acabar los partidos, cada noche en la nube (el PC de respaldo con BeSoccer) y al pulsar",
    grupo: "jornada",
    porJornada: true,
    docs: ["quiniela"],
    encargo: "quiniela",
    enlace: "/quiniela",
  },

  /* ---------- Cada mañana ---------- */
  {
    clave: "abp-acciones",
    nombre: "Lo mejor a balón parado de cada jornada",
    alimenta: "Laboratorio de ABP: acciones de Primera RFEF, LaLiga, Segunda, Premier y Champions con su resumen de YouTube",
    fuente: "Wyscout y YouTube",
    cuando: "Cada día desde las 8:40, cada 2 h hasta acabar (sigue donde se cortó; tope de 3 pasadas)",
    grupo: "diario",
    cadaHoras: 24,
    ficheros: ["public/data/abp-acciones.json"],
    enlace: "/laboratorio/abp",
  },

  /* ---------- Semanal / mensual ---------- */
  {
    clave: "wyscout",
    nombre: "Datos de Wyscout de la liga",
    alimenta: "Análisis de datos, el once por tres fuentes, Duelos, percentiles y las fichas individuales",
    fuente: "Wyscout",
    cuando: "Cada martes y al pulsar",
    grupo: "semanal",
    cadaHoras: 24 * 7,
    ficheros: ["public/data/analisis.json"],
    docs: ["wyscout-instantaneas"],
    encargo: "wyscout",
    enlace: "/data-analisis",
  },
  {
    clave: "elite",
    nombre: "Élite: Primera, Premier, Serie A, Ligue 1 y Champions",
    alimenta: "«Área de mejora» de las fichas individuales: cara a cara con la élite",
    fuente: "Wyscout",
    cuando: "Una vez al mes, liga a liga (tarea propia de los miércoles; la Champions no bloquea)",
    grupo: "semanal",
    cadaHoras: 24 * 31,
    ficheros: ["public/data/wys-elite"],
    enlace: "/individual",
  },

  {
    clave: "opta",
    nombre: "Datos de Opta de la categoría",
    alimenta: "Las áreas de Análisis de datos (y el post del partido), el balón parado de la categoría en el Laboratorio de ABP y el Área de mejora y la Tendencia de la ficha individual",
    fuente: "Opta ProVision",
    /* 09/11/2026: tarea «RMCF Castilla - Opta» (scripts/opta-semanal.cmd) y el botón de Ajustes. */
    cuando: "Cada lunes a primera hora (en la nube) y al pulsar",
    grupo: "semanal",
    cadaHoras: 24 * 7,
    docs: ["opta:meta"],
    encargo: "opta",
    enlace: "/data-analisis?area=colectivo",
  },

  /* ---------- Durante el día ---------- */
  {
    clave: "calendario",
    nombre: "Calendario del Castilla",
    alimenta: "La portada (próximo partido y semana), el boceto del microciclo y los desplazamientos",
    fuente: "@Primera_RFEF manda en las horas (salen antes y no se tocan); la web oficial del club da jornadas, fechas y marcadores y sólo pone hora donde no la hay (desde el 30/12); Opta, los resultados",
    cuando: "Cada seis horas",
    grupo: "continuo",
    cadaHoras: 6,
    docs: ["castilla:calendario"],
    enlace: "/",
  },
  {
    clave: "video-jugadores",
    nombre: "Vídeo de ABP para los jugadores",
    alimenta: "El vídeo de la jornada en el informe de ABP y en el del partido",
    fuente: "Carpeta del ordenador del club",
    cuando: "En cuanto aparece en la carpeta",
    grupo: "continuo",
    docs: ["abp:video-jugadores"],
    enlace: "/abp-pizarra",
  },

  /* ---------- Cuando se pide ---------- */
  {
    /* 29/11/2026: scripts/clips-montaje.mjs (encargo `clips-video`). Sólo el administrador. */
    clave: "clips-video",
    nombre: "Vídeos editados del Laboratorio (Opta)",
    alimenta: "Jugadores rivales en vídeo y Clips de los nuestros: el vídeo montado con los clips, los segundos y el jugador marcado por el analista",
    fuente: "Opta ProVision (sólo los clips que hay que volver a pedir) y lo que ya está en el almacén de vídeo",
    cuando: "Al pulsar «Volver a montar» en el editor de clips",
    grupo: "mano",
    docs: ["opta:clips-jugador-edicion", "opta:clips-castilla-edicion"],
    encargo: "clips-video",
    enlace: "/laboratorio/jugadores-rival",
  },
  {
    clave: "carpeta",
    nombre: "Análisis visual del rival",
    alimenta: "Las láminas por jornada de ABP y Área del rival",
    fuente: "Carpeta de análisis del rival",
    cuando: "Al pulsar en Análisis del rival",
    grupo: "mano",
    prefijos: ["coding:rival:"],
    encargo: "carpeta",
    enlace: "/scout-rival-area",
  },
  {
    clave: "partido",
    nombre: "Análisis del partido",
    alimenta: "Faltas, robos, pérdidas, ABP y banda del último partido; vídeo del informe",
    fuente: "Hudl, Wyscout y vídeo",
    cuando: "Al pulsar, tras cada partido",
    grupo: "mano",
    prefijos: ["informe-clips:"],
    encargo: "partido",
    enlace: "/laboratorio/faltas",
  },
  {
    clave: "entreno",
    nombre: "Análisis de entrenamiento",
    alimenta: "Objetivos, clips y validación de la sesión",
    fuente: "Vídeo de la sesión",
    cuando: "Al pulsar",
    grupo: "mano",
    encargo: "entreno",
    enlace: "/analisis-entrenamiento",
  },
  {
    /* 12/11/2026: tarea «RMCF Castilla - Ideas desde X» (scripts/x-ideas-diario.cmd → encargo `x`). */
    clave: "x-ideas",
    nombre: "Ideas para la app desde X",
    alimenta: "«Actualizaciones automáticas desde X» de Ajustes → Acceso y preferencias: ideas para mejorar la app sacadas de las publicaciones de @fernandosb9 y (desde el 23/11/2026) de @Q84_DANI, que pinta datos; desde el 30/12/2026 también @carzo4 (toma de decisiones con balón) y @hamedcodebox (reconstrucción táctica por vídeo)",
    fuente: "X, con la sesión del Chrome de X del ordenador del club",
    cuando: "Cada mañana a las 7:45",
    grupo: "diario",
    cadaHoras: 24,
    docs: ["x:fernandosb9", "x:Q84_DANI", "x:carzo4", "x:hamedcodebox"],
    encargo: "x",
    enlace: "/ajustes?pestana=acceso#ideas-x",
  },
  {
    /* 23/11/2026: al acabar las ideas de X, el mismo encargo lee los análisis de ABP de fuera (scripts/abp-externos.mjs). */
    clave: "abp-externos",
    nombre: "Análisis externos de ABP desde X",
    alimenta: "Laboratorio de ABP → «Análisis externos»: los hilos de @HybridMarking con su análisis en castellano y sus vídeos, y el aviso de lo nuevo",
    fuente: "X, con la sesión del Chrome de X del ordenador del club; vídeos y fotos desde la ficha pública de cada publicación",
    cuando: "Cada mañana a las 7:45, después de las ideas de X",
    grupo: "diario",
    cadaHoras: 24,
    docs: ["abp-externos"],
    encargo: "x",
    enlace: "/laboratorio/abp?seccion=externos",
  },
  {
    /* 23/11/2026: los Team Stats de LaLiga, Premier, Serie A, Bundesliga, Ligue 1, Segunda y 1.ª RFEF G1 (el G2 es el de DATA); 29/11/2026: y la Champions (sólo sus partidos de Champions). */
    clave: "ligas-comparativa",
    nombre: "Comparativa de ligas",
    alimenta: "/comparativa-ligas: perfil de cada liga, métricas a fondo y equipos parecidos",
    fuente: "Wyscout, informes de equipo de cada liga (scripts/wyscout-liga.mjs --solo-equipos) compactados por scripts/ligas-comparativa.cjs",
    cuando: "Cada lunes, después del balón parado de las ligas",
    grupo: "semanal",
    cadaHoras: 24 * 7,
    ficheros: ["public/data/ligas-comparativa.json"],
    enlace: "/comparativa-ligas",
  },
  {
    clave: "abp-ligas",
    nombre: "Goles a balón parado de las ligas",
    alimenta: "«Goles a balón parado» de Análisis de datos: la categoría frente a otras ligas",
    fuente: "Wyscout (equipos) y Opta",
    /* 09/11/2026: tarea «RMCF Castilla - ABP de las ligas» (scripts/abp-ligas-semanal.cmd). */
    cuando: "Cada lunes desde las 7:20, liga a liga cada 3 h hasta tener las 8",
    grupo: "semanal",
    cadaHoras: 24 * 7,
    ficheros: ["public/data/abp-ligas.json"],
    enlace: "/data-analisis",
  },
  {
    clave: "decisiones-video",
    nombre: "Decisiones con balón en vídeo",
    alimenta: "El bloque «En vídeo» de Decisiones con balón (sólo administrador): el pase pintado sobre la tele",
    fuente: "El vídeo de Opta de cada pase y el motor de visión del ordenador del club (jugadores y campo leídos de la imagen)",
    cuando: "Cada noche (con la jornada)",
    grupo: "jornada",
    cadaHoras: 24,
    docs: ["decisiones-video:indice"],
    enlace: "/laboratorio/decisiones",
  },
  {
    clave: "radar",
    nombre: "Radar semanal de novedades",
    alimenta: "El Radar semanal (sólo admin): lo nuevo de GitHub, X, Opta/Wyscout/Hudl, Next/React/ONNX y metodología, con «Hazlo»",
    fuente: "Claude con búsqueda web (scripts/radar-semanal.mjs, tope RADAR_TOPE_USD)",
    /* 26/12/2026: tarea «RMCF Castilla - Radar semanal» (scripts/instalar-tarea-radar.ps1). */
    cuando: "Cada lunes a las 6:15",
    grupo: "semanal",
    cadaHoras: 24 * 7,
    docs: ["radar:indice"],
    enlace: "/laboratorio/radar",
  },
  {
    clave: "escudos",
    nombre: "Escudos de la categoría",
    alimenta: "Los escudos de los dos grupos de Primera RFEF en toda la app",
    fuente: "BeSoccer (guardados; sólo hace falta al cambiar un club)",
    cuando: "Desde Escudos, cuando cambia algún club",
    grupo: "mano",
    docs: ["escudos:categoria"],
    enlace: "/laboratorio/escudos",
  },
];

export type EstadoFrescura = "al-dia" | "atrasada" | "sin-dato";

/** Cómo va de fresco: atrasada si pasa del doble de lo esperado (más 6 h de margen). */
export function frescura(a: Actualizacion, fecha: string | null, ahora: number, ultimoPartido?: string | null): EstadoFrescura {
  if (!fecha) return "sin-dato";

  if (a.porJornada) {
    const partido = ultimoPartido ? Date.parse(ultimoPartido) : NaN;

    if (!Number.isFinite(partido)) return "al-dia";

    return ahora - partido > 36 * 3_600_000 && Date.parse(fecha) < partido ? "atrasada" : "al-dia";
  }

  if (!a.cadaHoras) return "al-dia";

  const horas = (ahora - Date.parse(fecha)) / 3_600_000;

  return horas > a.cadaHoras * 2 + 6 ? "atrasada" : "al-dia";
}

/** Lo que devuelve /api/actualizaciones. */
export type FechaActualizacion = { clave: string; fecha: string | null };

/** El último partido ya jugado del Castilla, de `castilla:calendario` (para `porJornada`). */
export function ultimoPartidoJugado(calendario: unknown, ahora: number): string | null {
  const partidos = (calendario as { partidos?: { cuando?: string; golesLocal?: number | null }[] } | null)?.partidos ?? [];
  const jugados = partidos
    .filter((p) => p.cuando && Date.parse(p.cuando) < ahora && (p.golesLocal != null || ahora - Date.parse(p.cuando) > 3 * 3_600_000))
    .map((p) => p.cuando as string)
    .sort((x, y) => Date.parse(y) - Date.parse(x));

  return jugados[0] ?? null;
}
