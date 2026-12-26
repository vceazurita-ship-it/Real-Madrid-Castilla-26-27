/**
 * LOS CORREOS AUTOMÁTICOS Y SU INTERRUPTOR (25/12/2026).
 *
 * El analista: «que no se envíen tantos mails, que desde Ajustes pueda
 * definir qué mails llegan automáticamente y por defecto ahora ninguno».
 *
 * Aquí está el catálogo de todo correo que sale SIN que nadie pulse un botón
 * (o que sale como aviso de vuelta de un encargo). Cada uno lleva una clave;
 * el documento `ajustes:correos` = { activos: string[], actualizado } dice
 * cuáles salen. Sin documento, o con la lista vacía, NO sale ninguno.
 *
 * Quién mira el interruptor:
 *   - los scripts del ordenador del club y de GitHub: scripts/correo-permitido.cjs
 *     (y scripts/aviso-correo.mjs con `--tipo <clave>`; sin tipo y sin
 *     `--manual` cuenta como «otros», así un script olvidado no se cuela);
 *   - la web: lib/correos-permitidos.ts;
 *   - el Apps Script de las alertas: GET /api/correos/permitido?tipo=alertas-tareas.
 *
 * Los correos que salen porque alguien pulsa «Enviar» (informes, quiniela a
 * mano, petición de informe, informe de ABP, «Enviar ahora» de una alerta,
 * el correo de cada publicación) NO pasan por aquí: los pide una persona.
 *
 * Sólo datos puros: lo leen la web y los scripts (por scripts/cargador-ts.cjs).
 */

export const CLAVE_AJUSTES_CORREOS = "ajustes:correos";

export type DocCorreos = { activos?: string[]; actualizado?: string };

export type CorreoAutomatico = {
  clave: string;
  titulo: string;
  /** Qué trae el correo. */
  que: string;
  /** Cuándo sale. */
  cuando: string;
  /** Qué lo manda (script, tarea o ruta). */
  quien: string;
};

export const CORREOS_AUTOMATICOS: readonly CorreoAutomatico[] = [
  {
    clave: "tareas-pendientes",
    titulo: "Mis tareas pendientes",
    que: "Lo que quedó sin hacer en «Mis tareas» de días anteriores.",
    cuando: "Cada día a las 7:00, sólo si queda algo.",
    quien: "scripts/tareas-pendientes-correo.mjs (GitHub, tareas-pendientes.yml, y el ordenador del club)",
  },
  {
    clave: "alertas-tareas",
    titulo: "Tareas con alerta",
    que: "El aviso de cada tarea con alerta de la hoja ALERTAS, con la cita del calendario.",
    cuando: "Cuando le toca a cada alerta (el Apps Script mira cada 15 min).",
    quien: "scripts/apps-script/alertas.gs (revisarAlertas), dentro de Google",
  },
  {
    clave: "quiniela",
    titulo: "Aviso de la quiniela",
    que: "«A las 12 se cierra» al staff y el recordatorio a quien no ha completado su apuesta.",
    cuando: "Miércoles, jueves y viernes a las 9:00.",
    quien: "GitHub (quiniela-aviso.yml) → /api/quiniela/aviso",
  },
  {
    clave: "condicional",
    titulo: "Condicional al día",
    que: "El post partido del Condicional listo o actualizado con Hudl.",
    cuando: "Tras cada partido, cuando entran los datos.",
    quien: "scripts/condicional/al-dia.mjs",
  },
  {
    clave: "video-partido",
    titulo: "Vídeo del partido",
    que: "El vídeo del partido montado, con el enlace en HD y una copia ligera adjunta.",
    cuando: "Al acabar el montaje (y sus reintentos hasta que hay voz).",
    quien: "scripts/partido/video-informe.mjs --correo (tarea video-informe-reintento)",
  },
  {
    clave: "clips",
    titulo: "Clips: volver a montar",
    que: "«Pendiente de montar» al pulsar «Volver a montar» y cómo ha quedado cada vídeo al acabar.",
    cuando: "Al pedir el montaje y al acabarlo el ordenador del club.",
    quien: "/api/opta/clips-edicion y scripts/clips-montaje.mjs (lib/clips-avisos.ts)",
  },
  {
    clave: "wyscout-pendientes",
    titulo: "Partidos pendientes de Wyscout",
    que: "Qué partidos jugados faltan en Wyscout y cuándo ya han entrado.",
    cuando: "Cada mañana desde las 10:00, sólo si hay novedad.",
    quien: "El vigía → scripts/partidos-pendientes.cjs --correo",
  },
  {
    clave: "agentes",
    titulo: "Red de agentes",
    que: "Los borradores del post y de la previa, y lo que falla en el ordenador del club.",
    cuando: "Cuando una pasada hace algo nuevo o el mantenimiento encuentra problemas.",
    quien: "scripts/agentes/red.mjs --avisar y el mantenimiento del vigía",
  },
  {
    clave: "plataformas",
    titulo: "Límites de las plataformas",
    que: "Render, la base de datos o Backblaze cerca de su límite gratis, y qué hacer.",
    cuando: "Como mucho uno al día, sólo si algo pasa del 70 %.",
    quien: "scripts/salud-datos.mjs (lo lanza el vigía)",
  },
  {
    clave: "google",
    titulo: "Conexión con Google",
    que: "El permiso de Google (correo y YouTube) se ha caído, con el enlace para volver a conectar.",
    cuando: "Al caer; si sigue caído, como mucho uno al día.",
    quien: "scripts/google-salud.mjs (el vigía, cada 3 h)",
  },
  {
    clave: "radar",
    titulo: "Radar semanal de novedades",
    que: "Lo nuevo de la semana en GitHub, X, Opta/Wyscout/Hudl y el stack de la app, con la pantalla que mejoraría y el enlace a /laboratorio/radar.",
    cuando: "Los lunes a las 6:15, sólo si el radar encuentra algo.",
    quien: "scripts/radar-semanal.mjs (tarea «RMCF Castilla - Radar semanal»)",
  },
  {
    clave: "otros",
    titulo: "Otros avisos",
    que: "Cualquier aviso de un script que no dice de qué tipo es.",
    cuando: "Cuando ese script lo mande.",
    quien: "scripts/aviso-correo.mjs sin --tipo ni --manual",
  },
];

export const CLAVES_CORREOS = new Set(CORREOS_AUTOMATICOS.map((c) => c.clave));

/** Sólo las claves conocidas, sin repetir. */
export function normalizaActivos(crudo: unknown): string[] {
  const lista = Array.isArray(crudo) ? crudo : [];

  return [...new Set(lista.filter((c): c is string => typeof c === "string" && CLAVES_CORREOS.has(c)))];
}
