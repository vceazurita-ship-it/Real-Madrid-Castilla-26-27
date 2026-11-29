/**
 * LOS ENCARGOS AL ORDENADOR DEL CLUB.
 *
 * Hay trabajos que el servidor no puede hacer: BeSoccer no atiende a las IP de
 * centro de datos y Wyscout sólo se baja manejando un Chrome con la sesión
 * puesta. Los hace el ordenador del club. Los botones de Ajustes **dejan un
 * encargo** en el documento `mantenimiento` y el vigía de ese ordenador
 * (`scripts/vigia.cjs`) lo recoge en segundos, lo ejecuta y apunta cómo fue.
 *
 * Este módulo es la forma del documento y las reglas para leerlo. Lo comparten
 * la pantalla, las rutas y los scripts de Node (por `scripts/cargador-ts.cjs`),
 * así que no importa nada de React ni del servidor.
 */

import type { EstadoDatosWyscout } from "./data-analisis/wyscout-al-dia";
import type { EtapaHecha, ProgresoVivo } from "./progreso";

export const CLAVE_MANTENIMIENTO = "mantenimiento";

/** El latido del vigía va en su propio documento: escribe cada medio minuto y
    no debe pisar un encargo que se deja en ese mismo instante. */
export const CLAVE_VIGIA = "mantenimiento:vigia";

/**
 * La sesión de YouTube del ordenador del club (04/11/2026). La escribe
 * `scripts/abp-videos-youtube.mjs` cada vez que intenta leer los subtítulos de
 * los resúmenes (de ahí sale el segundo exacto de cada acción a balón parado).
 * Documento aparte: así no hace falta tocar ni reiniciar el vigía.
 */
export const CLAVE_YOUTUBE = "mantenimiento:youtube";

export type SesionYoutube = {
  /** `ok` dentro · `caducada` sin sesión · `comprobacion` YouTube pide demostrar que no es un robot · `sin-perfil` nunca se entró · `ocupado` el perfil está abierto en otra ventana. */
  estado: "ok" | "caducada" | "comprobacion" | "sin-perfil" | "ocupado";
  comprobadoEn: string;
  /** La última vez que estaba dentro. */
  bienEn?: string;
  /** Resúmenes con subtítulos leídos en esta pasada. */
  leidos?: number;
  detalle?: string;
};

/* `carpeta` (27/09/2026): recoger la carpeta de análisis de una jornada —vídeos
   de ABP y de centros, y los PDF— y dejarla en la ficha del rival.
   `partido` (02/10/2026): el análisis entero del último partido —Wyscout, el
   timeline de Hudl y la cámara táctica— volcado en todas las secciones que lo
   leen. Lo hace `scripts/analisis-partido.cjs`. */
/* `entreno` (16/10/2026, en obras): el análisis de un entrenamiento por objetivos
   (scripts/entreno/analiza-entreno.mjs). */
/* `x` (12/11/2026): leer las publicaciones nuevas de @fernandosb9 en X y sacar
   ideas para la app (scripts/x-ideas.mjs). `x-idea`: «Añadir» o «Deshacer»
   una de esas ideas (scripts/x-idea-aplica.mjs); la cola va en `x:ideas`
   (lib/x-ideas.ts), una idea por pasada. */
/* `hudl-clips` (17/11/2026): bajar a B2 los clips de las listas «RIVAL - JUGADOR»
   de Hudl (scripts/hudl-clips-rival.mjs, documento hudl:clips-rival). */
/* `clips-video` (29/11/2026): volver a montar los vídeos editados a mano en el
   Laboratorio (jugadores rivales y clips de los nuestros): scripts/clips-montaje.mjs,
   documentos opta:clips-jugador-edicion y opta:clips-castilla-edicion (lib/clips-edicion.ts). */
export const TAREAS = ["quiniela", "rivales", "wyscout", "carpeta", "partido", "entreno", "opta", "x", "x-idea", "hudl-clips", "clips-video"] as const;

export type Tarea = (typeof TAREAS)[number];

/**
 * Lo que se le puede mandar a una pasada EN MARCHA desde Ajustes (09/11/2026).
 * Lo pidió el analista: poder pausar, cancelar o reiniciar un proceso largo
 * sin tocar el ordenador del club. Lo atiende el vigía en su ronda (~10 s):
 * corta el árbol de procesos y apunta cómo acabó.
 *
 * - `cancelar`: se corta y se queda así.
 * - `pausar`: se corta y queda `pausado`; «Reanudar» sigue desde la etapa
 *   en que iba (las que repiten trabajo a trozos) o lo empieza de nuevo.
 * - `reiniciar`: se corta y se vuelve a pedir igual, desde el principio.
 */
export type OrdenEncargo = "cancelar" | "pausar" | "reiniciar";

export const ORDENES: readonly OrdenEncargo[] = ["cancelar", "pausar", "reiniciar"];

export type Encargo = {
  /** La última orden sobre la pasada en marcha; vale si es posterior a `empezadoEn`. */
  orden?: { que: OrdenEncargo; en: string; por?: string };
  /** La pasada se paró con «Pausar» y está esperando a «Reanudar». */
  pausado?: boolean;
  /** Cuándo se pidió la última vez, y quién. */
  pedidoEn?: string;
  pedidoPor?: string;
  /** La última pasada la hizo GitHub, no el ordenador del club (10/11/2026). */
  enLaNube?: boolean;
  /** Cuándo empezó el ordenador del club a hacerlo. */
  empezadoEn?: string;
  /** Cuándo terminó y cómo fue. */
  hechoEn?: string;
  resultado?: string;
  ok?: boolean;
  /** La última vez que salió bien: tras un fallo, dice de cuándo es lo publicado. */
  bienEn?: string;
  /** Dónde se ve lo que ha hecho («/rivals?area=equipo#x-idea-…»); sólo `x-idea`, 22/11/2026. */
  enlace?: string;
  /** Por dónde va un trabajo largo («3/6 · Timeline de Hudl»); sólo `partido`. */
  paso?: string;
  /**
   * Las etapas que hay que hacer en esta pasada (índices de `ETAPAS`); sin
   * él, todas. Lo pone quien pide «repetir sólo lo que falló»: el resto se
   * aprovecha de la pasada anterior (lib/progreso.ts, `planRecomendado`).
   */
  plan?: number[];
  /** Cómo fue cada etapa de la última pasada, con lo que tardó (lib/progreso.ts). */
  recorrido?: EtapaHecha[];
  /** Cómo quedó cada sección al acabar; sólo `partido`. */
  secciones?: SeccionPartido[];
  /** Lo que necesita el encargo para hacerse: `carpeta` (ruta y rival) y `entreno` (fecha). */
  datos?: DatosCarpeta | DatosEntreno;
  /** El partido elegido (12/10/2026); sólo `partido`. Sin él, el último jugado. */
  jornada?: number;
  /** Bajarlo todo desde cero (04/11/2026); sólo `wyscout`. Sin él, sólo lo nuevo. */
  completo?: boolean;
  /** Dónde se quedó la última pasada y cómo quedan los datos (04/11/2026); sólo `wyscout`. */
  datosWyscout?: EstadoDatosWyscout;
};

export type SeccionPartido = {
  /** «Saques de banda ofensivos», «Robos y transiciones»… */
  nombre: string;
  ok: boolean;
  /** «17 de 17 en la hoja», «no hay timeline en Hudl»… */
  detalle: string;
};

export type DatosCarpeta = {
  /** La carpeta tal y como se ve en el ordenador del club. */
  ruta: string;
  /** El equipo tal y como viene en la hoja de plantillas rivales. */
  equipo: string;
  /** «J5»; si no viene, sale del nombre de la carpeta. */
  jornada?: string;
};

/** El entrenamiento que hay que analizar (16/10/2026). */
export type DatosEntreno = { fecha: string };

export type Mantenimiento = Partial<Record<Tarea, Encargo>>;

export type Vigia = {
  vistoEn?: string;
  equipo?: string;
  /** Lo que está haciendo ahora mismo. */
  ocupado?: Tarea[];
  /** Por dónde va el análisis del partido, si está en marcha (va aquí y no en
      el encargo para no reescribir los encargos cada pocos segundos). */
  paso?: string;
  /** Por dónde va cada trabajo en marcha: etapa, cuenta y lo aprendido de
      otras pasadas (lib/progreso.ts). Viaja aquí, en el latido, por lo mismo
      que `paso`. */
  progreso?: Partial<Record<Tarea, ProgresoVivo>>;
};

/** Más de esto sin latido y el vigía se da por apagado. */
export const VIGIA_VIVO_MS = 2 * 60_000;

/**
 * Lo que puede tardar cada trabajo antes de darlo por cortado.
 *
 * Si el ordenador se apaga a media pasada, el encargo se quedaría «en marcha»
 * para siempre y el botón bloqueado. Pasado este plazo se puede volver a pedir
 * y el vigía lo vuelve a coger.
 */
export const LIMITE_MIN: Record<Tarea, number> = {
  quiniela: 10,
  /* Medido (09/10/2026): la jornada llega a 150 min y Wyscout a 65, más
     hasta 90 de espera si el análisis del partido tiene el Chrome. Con los
     plazos de antes (100 y 60) el botón se soltaba con la pasada viva y un
     segundo pedido quedaba contestado con el resultado de la vieja. */
  rivales: 180,
  wyscout: 120,
  carpeta: 45,
  /* Wyscout, Hudl y mirar en vídeo cada jugada a balón parado: horas. Más
     allá de esto, el ordenador se apagó a media pasada. */
  partido: 12 * 60,
  /* Bajar de Hudl un entrenamiento de dos horas, que Gemini lo vea por partes
     (con su espera por la cuota) y cortar los clips. */
  entreno: 4 * 60,
  /* Medido (09/11/2026): unos cuatro minutos toda la categoría. */
  opta: 30,
  /* Abrir X, leer el perfil con calma y que Claude saque las ideas. */
  x: 30,
  /* Claude programando la idea, y luego tsc, eslint y `next build`. */
  "x-idea": 3 * 60,
  /* Unos 10 s por clip (bajar de Hudl, recodificar y subir a B2); cientos la primera vez. */
  "hudl-clips": 90,
  /* Unos 10-15 s por clip que hay que volver a pedir a Opta; un vídeo de rival, 2-4 min. */
  "clips-video": 90,
};

export function esTarea(valor: unknown): valor is Tarea {
  return typeof valor === "string" && (TAREAS as readonly string[]).includes(valor);
}

const ms = (iso?: string) => {
  const valor = iso ? Date.parse(iso) : NaN;

  return Number.isFinite(valor) ? valor : 0;
};

const masReciente = (a?: string, b?: string) => (ms(a) >= ms(b) ? a : b);

/**
 * El documento tal y como venga, en la forma de ahora.
 *
 * Hasta el 19/09/2026 sólo había un encargo —el de los rivales— y sus campos
 * iban sueltos en la raíz. Si aparecen, se leen como del de los rivales y se
 * queda la fecha más reciente de cada uno.
 */
export function normalizaMantenimiento(crudo: unknown): Mantenimiento {
  const doc = (crudo && typeof crudo === "object" ? crudo : {}) as Record<string, unknown>;

  const salida: Mantenimiento = {};

  for (const tarea of TAREAS) {
    const suyo = doc[tarea];

    if (suyo && typeof suyo === "object") salida[tarea] = { ...(suyo as Encargo) };
  }

  const viejo = doc as Encargo;

  if (viejo.pedidoEn || viejo.hechoEn) {
    const rivales = salida.rivales ?? {};

    const pedido = masReciente(rivales.pedidoEn, viejo.pedidoEn);

    const hecho = masReciente(rivales.hechoEn, viejo.hechoEn);

    salida.rivales = {
      ...rivales,
      pedidoEn: pedido,
      pedidoPor: pedido === viejo.pedidoEn ? viejo.pedidoPor : rivales.pedidoPor,
      hechoEn: hecho,
      resultado: hecho === viejo.hechoEn ? viejo.resultado : rivales.resultado,
    };
  }

  return salida;
}

export type EstadoEncargo =
  /** Nada pendiente. */
  | "libre"
  /** Pedido y todavía sin empezar. */
  | "pedido"
  /** El ordenador del club está en ello. */
  | "en-marcha"
  /** Empezó hace más de lo que puede durar y no terminó: se cortó. */
  | "cortado";

export function estadoEncargo(
  tarea: Tarea,
  encargo: Encargo | undefined,
  ahora = Date.now(),
): EstadoEncargo {
  if (!encargo) return "libre";

  const pedido = ms(encargo.pedidoEn);

  const empezado = ms(encargo.empezadoEn);

  const hecho = ms(encargo.hechoEn);

  /* Un pedido posterior a todo lo demás manda: es lo que se vuelve a pedir
     después de una pasada cortada. */
  if (pedido && pedido > hecho && pedido > empezado) return "pedido";

  if (empezado && empezado > hecho) {
    return ahora - empezado > LIMITE_MIN[tarea] * 60_000 ? "cortado" : "en-marcha";
  }

  return "libre";
}

/**
 * Hay una pasada corriendo, aunque ya se haya pedido la siguiente (16/11/2026).
 *
 * `estadoEncargo` da «pedido» en cuanto llega un pedido posterior al arranque,
 * y la pantalla escondía la idea de X que se estaba programando tras un «En
 * cola» que parecía que no arrancaba nada.
 */
export function corriendo(tarea: Tarea, encargo: Encargo | undefined, ahora = Date.now()) {
  if (!encargo) return false;

  const empezado = ms(encargo.empezadoEn);

  return empezado > ms(encargo.hechoEn) && ahora - empezado <= LIMITE_MIN[tarea] * 60_000;
}

export function vigiaVivo(vigia: Vigia | null | undefined, ahora = Date.now()) {
  const visto = ms(vigia?.vistoEn);

  return visto > 0 && ahora - visto < VIGIA_VIVO_MS;
}
