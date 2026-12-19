/**
 * JUGADORES DE LA SESIÓN: LOS EQUIPOS DE CADA TAREA.
 *
 * El cuerpo técnico recibe cada día la lista de la sesión en texto —la manda
 * el delegado así:
 *
 *   CASTILLA - SÁBADO 26/09/26
 *   ==========================
 *   LISTADO DE JUGADORES (20):
 *     - OSCAR NAASEI
 *     - MELVIN UKPEIGBE (RMC)
 *   LESIONADOS:
 *     - IZAN REGUEIRA
 *
 * y con ella hace los equipos de cada tarea. Aquí está todo lo que no es
 * pantalla: leer ese texto, la forma de lo que se guarda, el validador (nadie
 * olvidado, nadie en dos sitios, comodines y equipos cuadrados) y el reparto
 * automático. No importa nada de React, así que se puede probar en Node.
 *
 * **Cada jugador está en un solo sitio por tarea**: el reparto es un mapa
 * jugador → sitio, no una lista por equipo. Así repetir a alguien en dos
 * equipos es imposible por construcción, y el validador sólo tiene que mirar
 * los repetidos que vengan ya en la lista pegada.
 */

/* ------------------------------------------------------------------ */
/*  LA FORMA                                                           */
/* ------------------------------------------------------------------ */

export type JugadorSesion = {
  id: string;
  /** Tal y como viene en la lista: «OSCAR NAASEI». */
  nombre: string;
  /** Lo que va entre paréntesis: «RMC», «JA» (jugadores de otro equipo). */
  etiqueta?: string;
  /**
   * Si no está disponible, por qué: el nombre de su apartado en la lista
   * («Lesionados»). Un lesionado **puede** hacer alguna tarea: por defecto no
   * entra, pero se le puede meter en un equipo.
   */
  baja?: string;
  /**
   * El puesto puesto a mano. Si no está, sale de la plantilla (la pestaña
   * JUGADORES) cruzando por nombre; los de otro equipo (RMC, JA) no salen y
   * se les pone aquí.
   */
  puesto?: Puesto;
  /** La demarcación puesta a mano (14/10/2026): manda sobre la de la plantilla. Ver lib/sesion-equipos/demarcacion.ts. */
  demarcacion?: import("@/lib/sesion-equipos/demarcacion").Demarcacion;
};

/* ------------------------------------------------------------------ */
/*  PUESTOS                                                            */
/* ------------------------------------------------------------------ */

/** Lo justo para repartir: que los porteros y las líneas queden parejos. */
export type Puesto = "POR" | "DEF" | "MED" | "EXT" | "DEL";

export const PUESTOS: { clave: Puesto; nombre: string }[] = [
  { clave: "POR", nombre: "Portero" },
  { clave: "DEF", nombre: "Defensa" },
  { clave: "MED", nombre: "Medio" },
  { clave: "EXT", nombre: "Extremo" },
  { clave: "DEL", nombre: "Delantero" },
];

/*
| QUÉ QUIERE DECIR CADA ETIQUETA (11/11/2026). «JA» o «RMC» al lado del nombre
| no se entendía fuera del cuerpo técnico: se explica en el título de la
| etiqueta y en la leyenda de la tarea.
*/
const EQUIPOS_DE_FUERA: Record<string, string> = {
  JA: "Juvenil A",
  JB: "Juvenil B",
  JC: "Juvenil C",
  RMC: "Real Madrid C",
  CAD: "Cadete",
};

/** «Juvenil A» para «JA»; la etiqueta tal cual si no se conoce. */
export function significadoEtiqueta(etiqueta: string) {
  const clave = (etiqueta ?? "").trim().toUpperCase();

  return EQUIPOS_DE_FUERA[clave] ?? clave;
}

/** «Portero» para «POR». */
export function nombreDePuesto(puesto: Puesto) {
  return PUESTOS.find((p) => p.clave === puesto)?.nombre ?? puesto;
}

/** La columna POSICION de la plantilla: «PORTERO», «LATERAL D.», «CENTRAL», «6», «11»… */
export function puestoDePosicion(posicion: string): Puesto | undefined {
  const p = posicion.trim().toUpperCase();

  if (!p) return undefined;
  if (/PORTER|^1$/.test(p)) return "POR";
  if (/LATERAL|CENTRAL|DEFENS|CARRILERO|^[2-5]$/.test(p)) return "DEF";
  if (/^(6|8|10)$|PIVOTE|MEDIO|INTERIOR|MEDIAPUNTA/.test(p)) return "MED";
  if (/^(7|11)$|EXTREMO/.test(p)) return "EXT";
  if (/^9$|DELANTER|PUNTA/.test(p)) return "DEL";

  return undefined;
}

const ORDEN_LISTA: (Puesto | undefined)[] = ["POR", "DEF", "MED", "EXT", "DEL", undefined];

/** Una lista ordenada como se lee un equipo: portero, defensas, medios, extremos, delanteros. */
export function ordenPorPuesto(lista: JugadorSesion[], puestoDe: (j: JugadorSesion) => Puesto | undefined) {
  return [...lista].sort((a, b) => ORDEN_LISTA.indexOf(puestoDe(a)) - ORDEN_LISTA.indexOf(puestoDe(b)));
}

export type FichaPlantilla ={ nombre: string; apodo?: string; posicion: string };

/**
 * El puesto de cada uno de la lista según la plantilla.
 *
 * La lista dice «DANIEL YAÑEZ» y la plantilla «Yáñez» o «Melvin Ukpeigbe»:
 * casa si todas las palabras del nombre de la plantilla (o su apodo) están en
 * el de la lista. Si casan dos fichas distintas, no se pone ninguna.
 */
/**
 * Una palabra de la plantilla casa con el nombre de la lista si está entera o
 * es el principio de una de sus palabras (21/10/2026): la hoja trae nombres
 * cortados («Aimar Gar») y el delegado los escribe enteros («AIMAR GARCÍA»).
 * Desde tres letras: «de» no puede casar con «DEMBELÉ».
 */
export function casaPalabra(palabra: string, suyas: Set<string>) {
  if (suyas.has(palabra)) return true;
  if (palabra.length < 3) return false;
  for (const s of suyas) if (s.startsWith(palabra)) return true;
  return false;
}

export function puestosDesdePlantilla(jugadores: JugadorSesion[], plantilla: FichaPlantilla[]) {
  const salida: Record<string, Puesto> = {};

  for (const j of jugadores) {
    const suyas = new Set(claveNombre(j.nombre).split(" "));

    const casan = plantilla.filter((f) =>
      [f.nombre, f.apodo ?? ""].some((n) => {
        const pals = claveNombre(n).split(" ").filter((p) => p.length > 1);

        return pals.length > 0 && pals.every((p) => casaPalabra(p, suyas));
      }),
    );

    const puestos = [...new Set(casan.map((f) => puestoDePosicion(f.posicion)).filter(Boolean))] as Puesto[];

    if (puestos.length === 1) salida[j.id] = puestos[0];
  }

  return salida;
}

/**
 * LOS QUE COMPARTEN PUESTO (08/10/2026; varios desde el 07/11/2026).
 *
 * Titular → compañero(s). Lo guardado antes es un id suelto (dos en el
 * puesto) y se sigue leyendo; con tres o más va una lista. Una lista vacía es
 * un puesto «abierto»: se ha pedido que se comparta (p. ej. para que cuadre
 * con el otro equipo) y espera a que alguien se suelte en él. Se lee y se
 * escribe sólo con las funciones de aquí abajo (`companerosEn`,
 * `conCompaneros`, `quitaDePares`).
 */
export type Pares = Record<string, string | string[]>;

/** «A», «A y B», «A, B y C». */
export function yNombres(nombres: string[]) {
  if (nombres.length < 2) return nombres.join("");
  return `${nombres.slice(0, -1).join(", ")} y ${nombres[nombres.length - 1]}`;
}

/** Los compañeros guardados de un titular, siempre en lista (lo viejo era un id suelto). */
export function companerosEn(pares: Pares | undefined, titular: string): string[] {
  const v = pares?.[titular];
  if (v === undefined) return [];
  return (Array.isArray(v) ? v : [v]).filter(Boolean);
}

/** El puesto de un titular está abierto a compartirse: lista guardada, aunque esté vacía. */
export const puestoAbierto = (pares: Pares | undefined, titular: string) => Array.isArray(pares?.[titular]);

/**
 * Los pares con los compañeros de un titular puestos. `null` deshace el
 * puesto compartido; `[]` lo deja abierto. Uno solo se escribe como id suelto,
 * como antes: así lo sigue entendiendo una pantalla sin actualizar.
 */
export function conCompaneros(pares: Pares | undefined, titular: string, ids: string[] | null): Pares {
  const salida: Pares = { ...(pares ?? {}) };
  if (ids === null) delete salida[titular];
  else salida[titular] = ids.length === 1 ? ids[0] : [...ids];
  return salida;
}

/**
 * Saca a un jugador de los puestos compartidos de un equipo. Si era
 * compañero, se va de la lista (y si no queda nadie, el puesto deja de ser
 * compartido); si era el titular, el primer compañero se queda su hueco
 * (`orden`) y los demás siguen con él.
 */
export function quitaDePares(pares: Pares | undefined, orden: string[] | undefined, id: string): { pares: Pares | undefined; orden: string[] | undefined } {
  if (!pares) return { pares, orden };

  let tocado = false;
  let salida: Pares = { ...pares };
  let nuevoOrden = orden;

  for (const titular of Object.keys(pares)) {
    const companeros = companerosEn(pares, titular);

    if (titular === id) {
      tocado = true;
      delete salida[titular];
      const [heredero, ...resto] = companeros;
      if (heredero) {
        if (nuevoOrden) nuevoOrden = nuevoOrden.map((x) => (x === id ? heredero : x));
        if (resto.length) salida = conCompaneros(salida, heredero, resto);
      }
    } else if (companeros.includes(id)) {
      tocado = true;
      const quedan = companeros.filter((c) => c !== id);
      salida = conCompaneros(salida, titular, quedan.length ? quedan : null);
    }
  }

  return tocado ? { pares: salida, orden: nuevoOrden } : { pares, orden };
}

export type EquipoTarea = {
  id: string;
  nombre: string;
  /** «#F97316». */
  color: string;
  /** Su dibujo, si la tarea va «con estructura» («1-4-3-3»). Ver lib/sesion-equipos/estructura.ts. */
  estructura?: string;
  /** Ids de jugador por hueco del dibujo, tal y como se dejaron a mano («» = hueco vacío). */
  orden?: string[];
  /** El punto de cada hueco puesto a mano (mismo índice que `orden`; null = el del dibujo). */
  posiciones?: ({ x: number; y: number } | null)[];
  /** Varios en el mismo puesto (08/10 y 07/11/2026): titular → compañero(s). Ver `Pares`. */
  pares?: Pares;
  /**
   * El `orden` lo puso la herramienta, no una persona (14/10/2026): al cambiar
   * de dibujo se reubica sola. No se aprende de él (lib/sesion-equipos/aprendizaje.ts)
   * y deja de valer en cuanto alguien toca un hueco.
   */
  autoOrden?: boolean;
};

/** Lo que cambia a mitad de tarea (08/10/2026): dónde está cada uno y cómo se colocan los equipos. Ver lib/sesion-equipos/cambio.ts. */
export type FaseCambio = {
  sitio: Record<string, Sitio>;
  equipos: Record<string, Pick<EquipoTarea, "orden" | "posiciones" | "pares" | "autoOrden">>;
};

/** Dónde está cada jugador en una tarea. Sin entrada = todavía sin sitio. */
export type Sitio = string | typeof COMODIN | typeof FUERA;

export const COMODIN = "comodin";

/** No hace esta tarea (descansa, va con el preparador, o es la baja). */
export const FUERA = "fuera";

export type TareaEquipos = {
  id: string;
  nombre: string;
  equipos: EquipoTarea[];
  /** Cuántos comodines lleva; 0 es sin comodines. */
  comodines: number;
  colorComodin: string;
  sitio: Record<string, Sitio>;
  /** Cada equipo con su dibujo en un mini campograma, o sólo los equipos (06/10/2026). */
  conEstructura?: boolean;
  /** Las reglas de la tarea en una línea, para la diapositiva (21/10/2026): «máx. 3 toques; gol = 8 pases». */
  reglas?: string;
  /** Cómo queda la tarea tras el cambio a mitad (08/10/2026). */
  cambio?: FaseCambio;
  /** La tarea del microciclo de la que sale (24/10/2026): código, firma y el nombre que trajo. Ver lib/sesion-dia/conexion.ts. */
  plan?: import("@/lib/sesion-dia/conexion").VinculoPlan;
};

export type SesionEquipos = {
  id: string;
  /** «CASTILLA - SÁBADO 26/09/26». */
  titulo: string;
  /** «2026-09-26», si el título trae fecha. */
  fecha?: string;
  /** El texto que se pegó, para poder volver a él. */
  texto: string;
  jugadores: JugadorSesion[];
  tareas: TareaEquipos[];
  creadaEn: string;
  /** Firmas de las tareas del microciclo que se quitaron en la sesión (24/10/2026): el microciclo propone quitarlas. */
  planQuitadas?: string[];
  /**
   * Los porteros que traía la lista (16/11/2026), sólo por su nombre: llevan
   * un registro independiente, con su entrenador. No entran en los equipos
   * ni en ningún recuento de la sesión. Ver `apartaPorteros`.
   */
  porteros?: string[];
};

export type AlmacenEquipos = {
  sesiones: SesionEquipos[];
  /** Las estructuras que ha creado el cuerpo técnico (07/10/2026): salen arriba en el desplegable. */
  estructuras?: string[];
  /**
   * La demarcación corregida a mano en la ficha de un jugador, para todas las
   * sesiones (02/11/2026), por nombre (`claveNombre`): manda sobre lo
   * aprendido y sobre la plantilla. Ver lib/sesion-equipos/aprendizaje.ts.
   */
  puestosFijos?: Record<string, import("@/lib/sesion-equipos/demarcacion").Demarcacion>;
};

export const ALMACEN_VACIO: AlmacenEquipos = { sesiones: [] };

/* ------------------------------------------------------------------ */
/*  COLORES                                                            */
/* ------------------------------------------------------------------ */

/** Los petos del club. Los cuatro primeros son los de por defecto
    (05/11/2026: el segundo es el amarillo, no el verde). */
/** 19/12/2026: amarillo primero, que el equipo 1 es el de los titulares («el titular, siempre amarillo»). */
export const COLORES = [
  { nombre: "Amarillo", valor: "#FACC15" },
  { nombre: "Naranja", valor: "#F97316" },
  { nombre: "Verde", valor: "#22C55E" },
  { nombre: "Azul", valor: "#3B82F6" },
  { nombre: "Rojo", valor: "#EF4444" },
  { nombre: "Rosa", valor: "#EC4899" },
  { nombre: "Morado", valor: "#8B5CF6" },
  { nombre: "Celeste", valor: "#38BDF8" },
  { nombre: "Blanco", valor: "#F4F4F5" },
  { nombre: "Gris", valor: "#71717A" },
  { nombre: "Negro", valor: "#18181B" },
] as const;

export const COLOR_COMODIN = "#F4F4F5";

/** El peto del equipo titular. */
export const AMARILLO = "#FACC15";

export const nombreDeColor = (valor: string) =>
  COLORES.find((c) => c.valor.toLowerCase() === valor.toLowerCase())?.nombre ?? "Equipo";

/** ¿Letra clara u oscura sobre este color? Luminancia relativa de WCAG. */
export function tintaSobre(hex: string) {
  const limpio = hex.replace("#", "");

  const [r, g, b] = [0, 2, 4].map((i) => {
    const c = parseInt(limpio.slice(i, i + 2), 16) / 255;

    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });

  const luz = 0.2126 * r + 0.7152 * g + 0.0722 * b;

  /* Con 0,4 el naranja llevaba letra blanca a 2,8:1 en vez de negra a 7:1
     (Lighthouse, 14/10/2026). En 0,3: naranja, amarillo, verde, celeste y
     blanco con letra oscura; azul, rojo, rosa, morado y gris siguen en blanco. */
  return luz > 0.3 ? "#0B0F14" : "#FFFFFF";
}

/* ------------------------------------------------------------------ */
/*  IDENTIFICADORES Y NOMBRES                                          */
/* ------------------------------------------------------------------ */

export const nuevoId = (prefijo: string) =>
  `${prefijo}-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;

/** «Álvaro  Leiva» → «alvaro leiva»: para casar nombres al volver a pegar. */
export const claveNombre = (nombre: string) =>
  nombre
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9ñ]+/g, " ")
    .trim();

/* ------------------------------------------------------------------ */
/*  LEER LA LISTA PEGADA                                               */
/* ------------------------------------------------------------------ */

export type ListaLeida = {
  titulo: string;
  fecha?: string;
  jugadores: Omit<JugadorSesion, "id">[];
  /** Nombres que salen dos veces en la lista: el validador los enseña. */
  repetidos: string[];
  /**
   * Los que la lista marca como porteros (16/11/2026): un apartado
   * «PORTEROS:» o la etiqueta «(POR)» junto al nombre. Van aparte, no a la
   * lista de jugadores.
   */
  porteros: string[];
};

/** Un apartado de disponibles: «LISTADO DE JUGADORES», «CONVOCADOS»… */
const ES_DISPONIBLE = /jugador|convocad|listado|disponible|plantilla/i;

/** Un apartado de porteros: «PORTEROS», «PORTEROS (3)». */
const ES_APARTADO_PORTEROS = /porter/i;

/** La etiqueta de portero entre paréntesis: «(POR)», «(PORTERO)», «(GK)». */
export function esEtiquetaDePortero(etiqueta?: string) {
  return /^(POR|PORT|PORTERO|GK|PT)\.?$/i.test(String(etiqueta ?? "").trim());
}

function capitaliza(texto: string) {
  const t = texto.trim().toLowerCase();

  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** «26/09/26» o «26/09/2026» → «2026-09-26». */
function fechaDe(texto: string) {
  const m = texto.match(/(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);

  if (!m) return undefined;

  const anio = m[3].length === 2 ? `20${m[3]}` : m[3];

  return `${anio}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
}

/**
 * El nombre limpio y su etiqueta entre paréntesis (08/10/2026).
 *
 * WhatsApp marca la cursiva con guiones bajos y la negrita con asteriscos, y
 * al copiar la lista se vienen pegados: «_POL DURÁN (RMC)_». Con ellos el
 * paréntesis ya no estaba al final, la etiqueta no se separaba y el nombre
 * salía con las rayas en la pantalla y en la diapositiva.
 */
export function separaNombre(crudo: string): { nombre: string; etiqueta?: string } {
  let nombre = crudo
    .trim()
    .replace(/\s+/g, " ")
    .replace(/^[_*~]+|[_*~]+$/g, "")
    .trim();

  let etiqueta: string | undefined;

  const parentesis = nombre.match(/\(([^)]+)\)\s*$/);

  if (parentesis) {
    etiqueta = parentesis[1].replace(/[_*~]/g, "").trim() || undefined;
    nombre = nombre.slice(0, parentesis.index).replace(/[_*~]+$/g, "").trim();
  }

  return etiqueta ? { nombre, etiqueta } : { nombre };
}

/** Un jugador guardado antes de limpiar los nombres: se limpia al leer, sin tocar su id. */
export function limpiaJugador(j: JugadorSesion): JugadorSesion {
  if (!/^[_*~]|[_*~]$/.test(j.nombre) && !/\)\s*$/.test(j.nombre)) return j;

  const { nombre, etiqueta } = separaNombre(j.nombre);

  return { ...j, nombre, ...(etiqueta && !j.etiqueta ? { etiqueta } : {}) };
}

/**
 * Lee el texto del delegado.
 *
 * Es tolerante a propósito: la primera línea con letras es el título; una
 * línea que acaba en «:» abre un apartado; una que empieza por guion, punto o
 * asterisco es un jugador. Un apartado que no es el listado («LESIONADOS»,
 * «ENFERMOS», «SELECCIÓN»…) deja a sus jugadores como baja con ese motivo.
 * Si no hay ningún apartado, todas las líneas sueltas son jugadores.
 */
export function leeLista(texto: string): ListaLeida {
  const lineas = texto.replace(/\r/g, "").split("\n");

  let titulo = "";
  let apartado: string | null = null;

  const jugadores: Omit<JugadorSesion, "id">[] = [];
  const porteros: string[] = [];
  const vistos = new Map<string, number>();

  const anota = (crudo: string) => {
    const { nombre, etiqueta } = separaNombre(crudo);

    if (!nombre) return;

    const clave = claveNombre(nombre);

    if (!clave) return;

    /* 16/11/2026: los porteros llevan su registro aparte; se apuntan y no entran. */
    if ((apartado && ES_APARTADO_PORTEROS.test(apartado)) || esEtiquetaDePortero(etiqueta)) {
      if (!porteros.some((p) => claveNombre(p) === clave)) porteros.push(nombre);

      return;
    }

    vistos.set(clave, (vistos.get(clave) ?? 0) + 1);

    const baja = apartado && !ES_DISPONIBLE.test(apartado) ? capitaliza(apartado) : undefined;

    jugadores.push({ nombre, ...(etiqueta ? { etiqueta } : {}), ...(baja ? { baja } : {}) });
  };

  const hayApartados = lineas.some((l) => /^[^-•*].*:\s*$/.test(l.trim()));

  for (const cruda of lineas) {
    const linea = cruda.trim();

    if (!linea || /^[=\-_~*\s]+$/.test(linea)) continue;

    const item = linea.match(/^[-•*·]\s*(.+)$/);

    if (item) {
      anota(item[1]);

      continue;
    }

    if (/:\s*$/.test(linea)) {
      apartado = linea.replace(/:\s*$/, "").replace(/\(\s*\d+\s*\)/, "").trim();

      continue;
    }

    if (!titulo) {
      titulo = linea;

      continue;
    }

    /* Sin apartados, una línea suelta es un jugador. */
    if (!hayApartados) anota(linea);
  }

  const repetidos = jugadores
    .filter((j, i, todos) => (vistos.get(claveNombre(j.nombre)) ?? 0) > 1 && todos.findIndex((x) => claveNombre(x.nombre) === claveNombre(j.nombre)) === i)
    .map((j) => j.nombre);

  return { titulo: titulo || "Sesión", fecha: fechaDe(titulo), jugadores, repetidos, porteros };
}

/* ------------------------------------------------------------------ */
/*  CREAR Y ACTUALIZAR                                                 */
/* ------------------------------------------------------------------ */

export function equiposPorDefecto(n: number, previos: EquipoTarea[] = []): EquipoTarea[] {
  return Array.from({ length: n }, (_, i) => {
    if (previos[i]) return previos[i];

    const color = COLORES[i % COLORES.length].valor;

    return { id: nuevoId("eq"), nombre: nombreDeColor(color).toUpperCase(), color };
  });
}

export function nuevaTarea(numero: number, jugadores: JugadorSesion[]): TareaEquipos {
  /* Las bajas empiezan fuera: si alguna hace la tarea, se la mete a mano. */
  const sitio: Record<string, Sitio> = {};

  for (const j of jugadores) if (j.baja) sitio[j.id] = FUERA;

  return {
    id: nuevoId("ta"),
    nombre: `Tarea ${numero}`,
    equipos: equiposPorDefecto(2),
    comodines: 0,
    colorComodin: COLOR_COMODIN,
    sitio,
  };
}

export function nuevaSesion(texto: string): SesionEquipos {
  const lista = leeLista(texto);

  const jugadores = lista.jugadores.map((j) => ({ ...j, id: nuevoId("ju") }));

  return {
    id: nuevoId("se"),
    titulo: lista.titulo,
    ...(lista.fecha ? { fecha: lista.fecha } : {}),
    texto,
    jugadores,
    tareas: [nuevaTarea(1, jugadores)],
    creadaEn: new Date().toISOString(),
    ...(lista.porteros.length ? { porteros: lista.porteros } : {}),
  };
}

/**
 * Vuelve a pegar la lista sobre una sesión que ya tiene equipos.
 *
 * Pasa a menudo: llega uno tarde, otro se cae. Los que siguen conservan su
 * identificador —y con él su sitio en cada tarea—; los nuevos entran sin
 * sitio (el validador los marca) y los que ya no están desaparecen de todas.
 */
export function actualizaLista(sesion: SesionEquipos, texto: string): SesionEquipos {
  const lista = leeLista(texto);

  /* Por nombre, y cada previo se usa una sola vez: con un nombre repetido en
     la lista, los dos acababan con el mismo identificador y compartían sitio. */
  const antes = new Map<string, JugadorSesion[]>();

  /* Los que estaban de baja en la lista anterior. */
  const eraBaja = new Set<string>();

  for (const j of sesion.jugadores) {
    /* Limpio: uno guardado como «_POL DURÁN (RMC)_» es el «POL DURÁN» de la lista nueva. */
    const clave = claveNombre(limpiaJugador(j).nombre);

    antes.set(clave, [...(antes.get(clave) ?? []), j]);
  }

  const jugadores: JugadorSesion[] = lista.jugadores.map((j) => {
    const previo = antes.get(claveNombre(j.nombre))?.shift();

    if (previo?.baja) eraBaja.add(previo.id);

    return { ...j, id: previo?.id ?? nuevoId("ju"), ...(previo?.puesto ? { puesto: previo.puesto } : {}) };
  });

  const ids = new Set(jugadores.map((j) => j.id));

  const tareas = sesion.tareas.map((t) => {
    const sitio: Record<string, Sitio> = {};

    for (const [id, donde] of Object.entries(t.sitio)) if (ids.has(id)) sitio[id] = donde;

    /* Una baja nueva empieza fuera; si ya tenía sitio, se respeta. */
    for (const j of jugadores) if (j.baja && !(j.id in sitio)) sitio[j.id] = FUERA;

    /* Y quien vuelve de la baja deja de estar fuera: queda sin colocar, que
       es lo que el validador avisa. Si no, seguía fuera en todas las tareas
       sin que nada lo dijera. */
    for (const j of jugadores) {
      if (!j.baja && eraBaja.has(j.id) && sitio[j.id] === FUERA) delete sitio[j.id];
    }

    return { ...t, sitio };
  });

  /* Los porteros, los de la lista nueva (16/11/2026): lo que se apartó por la
     plantilla se vuelve a apartar con `apartaPorteros` al guardar y al leer. */
  const resto: SesionEquipos = { ...sesion };

  delete resto.porteros;

  return {
    ...resto,
    titulo: lista.titulo || sesion.titulo,
    ...(lista.fecha ? { fecha: lista.fecha } : {}),
    texto,
    jugadores,
    tareas,
    ...(lista.porteros.length ? { porteros: lista.porteros } : {}),
  };
}

/**
 * FUERA LOS PORTEROS (16/11/2026).
 *
 * El analista: «a los porteros que no los contabilice ni en el seguimiento ni
 * en jugadores sesión, que llevan un registro independiente». Quien
 * `esPortero` diga (el puesto de la sesión: a mano, su ficha o la plantilla)
 * sale de la lista y de todas las tareas —equipo, hueco, pareja y el cambio
 * a mitad, con `quitaJugador`— y queda sólo su nombre en `porteros`. Sirve
 * también para lo guardado antes con un portero dentro de un equipo: al leer
 * la sesión se le saca sin romper nada. Sin porteros, devuelve la misma
 * sesión (mismo objeto), para no rehacer lo que depende de ella.
 */
export function apartaPorteros(sesion: SesionEquipos, esPortero: (j: JugadorSesion) => boolean): SesionEquipos {
  const fuera = sesion.jugadores.filter(esPortero);

  if (!fuera.length) return sesion;

  let salida = sesion;

  for (const j of fuera) salida = quitaJugador(salida, j.id);

  const nombres = [...(sesion.porteros ?? [])];

  for (const j of fuera) {
    const nombre = limpiaJugador(j).nombre;

    if (!nombres.some((n) => claveNombre(n) === claveNombre(nombre))) nombres.push(nombre);
  }

  return { ...salida, porteros: nombres };
}

/** Cambia el número de equipos; los de los equipos que se quitan, sin sitio. */
export function conEquipos(tarea: TareaEquipos, n: number): TareaEquipos {
  const equipos = equiposPorDefecto(n, tarea.equipos.slice(0, n));

  const vivos = new Set(equipos.map((e) => e.id));

  const sitio: Record<string, Sitio> = {};

  for (const [id, donde] of Object.entries(tarea.sitio)) {
    if (donde === COMODIN || donde === FUERA || vivos.has(donde)) sitio[id] = donde;
  }

  /* Y lo mismo tras el cambio a mitad de tarea. */
  const cambio: FaseCambio | undefined = tarea.cambio
    ? {
        sitio: Object.fromEntries(
          Object.entries(tarea.cambio.sitio).filter(([, donde]) => donde === COMODIN || donde === FUERA || vivos.has(donde)),
        ),
        equipos: tarea.cambio.equipos,
      }
    : undefined;

  return { ...tarea, equipos, sitio, ...(cambio ? { cambio } : {}) };
}

/** Copia de una tarea: mismos equipos y colores, mismo reparto. */
export function duplicaTarea(tarea: TareaEquipos, nombre: string): TareaEquipos {
  const ids = new Map(tarea.equipos.map((e) => [e.id, nuevoId("eq")]));

  const sitio: Record<string, Sitio> = {};

  for (const [id, donde] of Object.entries(tarea.sitio)) sitio[id] = ids.get(donde) ?? donde;

  /* El cambio a mitad viaja con la tarea, con los equipos nuevos. */
  const cambio: FaseCambio | undefined = tarea.cambio
    ? {
        sitio: Object.fromEntries(Object.entries(tarea.cambio.sitio).map(([id, donde]) => [id, ids.get(donde) ?? donde])),
        equipos: Object.fromEntries(Object.entries(tarea.cambio.equipos).map(([id, e]) => [ids.get(id) ?? id, e])),
      }
    : undefined;

  return {
    ...tarea,
    id: nuevoId("ta"),
    nombre,
    /* La copia no es la tarea del microciclo de la original: si se queda, es una tarea más de la sesión. */
    plan: undefined,
    equipos: tarea.equipos.map((e) => ({ ...e, id: ids.get(e.id)! })),
    sitio,
    ...(cambio ? { cambio } : {}),
  };
}

/* ------------------------------------------------------------------ */
/*  QUIÉN ESTÁ DÓNDE                                                   */
/* ------------------------------------------------------------------ */

export type Reparto = {
  porEquipo: Record<string, JugadorSesion[]>;
  comodines: JugadorSesion[];
  fuera: JugadorSesion[];
  sinSitio: JugadorSesion[];
};

export function repartoDe(tarea: TareaEquipos, jugadores: JugadorSesion[]): Reparto {
  const porEquipo: Record<string, JugadorSesion[]> = Object.fromEntries(tarea.equipos.map((e) => [e.id, []]));

  const reparto: Reparto = { porEquipo, comodines: [], fuera: [], sinSitio: [] };

  for (const j of jugadores) {
    const donde = tarea.sitio[j.id];

    if (donde === COMODIN) reparto.comodines.push(j);
    else if (donde === FUERA) reparto.fuera.push(j);
    else if (donde && porEquipo[donde]) porEquipo[donde].push(j);
    else reparto.sinSitio.push(j);
  }

  return reparto;
}

/* ------------------------------------------------------------------ */
/*  EL VALIDADOR                                                       */
/* ------------------------------------------------------------------ */

export type Aviso = {
  nivel: "error" | "aviso" | "info" | "ok";
  texto: string;
  /** Un arreglo de un toque (21/10/2026): cambiar de equipo a estos dos. */
  arreglo?: { a: string; b: string; texto: string };
  /** Botón que deja los comodines en los que lleva la tarea (05/11/2026). */
  ajustaComodines?: string;
  /** Lo que dice el aviso en una línea («Faltan 3 jugadores»), si el texto es largo (10/11/2026). */
  titular?: string;
  /**
   * Es trabajo por hacer, no un fallo (11/11/2026): «faltan por colocar» y
   * «equipo sin jugadores». La franja lo pinta neutro con la tarea vacía y
   * ámbar tras el primer reparto; el rojo queda para los avisos de verdad.
   */
  pendiente?: boolean;
  /** Meter a este jugador en ese equipo, de un toque (16/11/2026): «falta 1» con uno que no hace la tarea. */
  mete?: { id: string; equipo: string; texto: string };
  /** 28/11/2026 (jueces, estilo): ajustar la tarea a lo que cabe con los de hoy (equipos y comodines) y proponer el reparto. */
  ajustaFormato?: { equipos: number; comodines: number; texto: string; /** Lo que hace, en una línea («8 contra 8 y 4 comodines», 16/12/2026). */ efecto?: string };
};

/** El puesto de un jugador: el puesto a mano, si no el de la plantilla. */
/**
 * El puesto de un jugador. La pantalla le cuelga además (14/10/2026) dónde
 * juega cada uno (`preferido`, para colocarlo en el dibujo) y su grupo fino
 * (`grupo`: laterales, centrales, pivotes… para repartir parejo); así llega
 * igual a la pantalla, a la lámina y al cambio sin pasarlo por veinte sitios.
 */
export type PuestoDe = ((j: JugadorSesion) => Puesto | undefined) & {
  preferido?: (j: JugadorSesion) => { x: number; y: number };
  grupo?: (j: JugadorSesion) => string | undefined;
};

const soloAMano: PuestoDe = (j) => j.puesto;

export function valida(tarea: TareaEquipos, sesion: SesionEquipos, puestoDe: PuestoDe = soloAMano): Aviso[] {
  const r = repartoDe(tarea, sesion.jugadores);

  const avisos: Aviso[] = [];

  /* 1. Nadie olvidado. */
  if (r.sinSitio.length) {
    avisos.push({
      nivel: "error",
      texto: `${r.sinSitio.length === 1 ? "Falta por colocar" : `Faltan ${r.sinSitio.length} por colocar`}: ${r.sinSitio.map((j) => j.nombre).join(", ")}`,
      /* Los nombres ya están en la caja «Sin colocar»: el titular sólo cuenta (11/11/2026). */
      titular: r.sinSitio.length === 1 ? "Falta 1 por colocar" : `Faltan ${r.sinSitio.length} por colocar`,
      pendiente: true,
    });
  } else {
    avisos.push({ nivel: "ok", texto: "Nadie olvidado: todos tienen sitio" });
  }

  /* 2. Nadie repetido. En la tarea es imposible; en la lista pegada, no. */
  const repetidos = [
    ...new Set(
      sesion.jugadores
        .map((j) => claveNombre(j.nombre))
        .filter((clave, i, todas) => todas.indexOf(clave) !== i),
    ),
  ];

  if (repetidos.length) {
    avisos.push({
      nivel: "error",
      texto: `En la lista sale dos veces: ${repetidos
        .map((c) => sesion.jugadores.find((j) => claveNombre(j.nombre) === c)?.nombre ?? c)
        .join(", ")}`,
    });
  } else {
    avisos.push({ nivel: "ok", texto: "Nadie repetido: cada jugador está en un solo sitio" });
  }

  /* 3. Equipos. */
  const tamanos = tarea.equipos.map((e) => r.porEquipo[e.id]?.length ?? 0);

  const vacios = tarea.equipos.filter((e) => !(r.porEquipo[e.id]?.length));

  if (vacios.length) {
    avisos.push({ nivel: "error", texto: `Sin jugadores: ${vacios.map((e) => e.nombre).join(", ")}`, pendiente: true });
  } else if (Math.max(...tamanos) - Math.min(...tamanos) > 1 && /anal[ií]tic|espec[ií]fic/i.test(tarea.nombre)) {
    /* En una analítica o un trabajo específico el reparto desigual es buscado (09/11/2026): no se avisa. */
    avisos.push({
      nivel: "ok",
      texto: `Grupos de trabajo: ${tarea.equipos.map((e, i) => `${e.nombre} ${tamanos[i]}`).join(" · ")}`,
    });
  } else if (Math.max(...tamanos) - Math.min(...tamanos) > 1) {
    avisos.push({
      nivel: "aviso",
      texto: `Equipos descompensados: ${tarea.equipos.map((e, i) => `${e.nombre} ${tamanos[i]}`).join(" · ")}`,
    });
  } else {
    avisos.push({ nivel: "ok", texto: `Equipos de ${[...new Set(tamanos)].sort((a, b) => a - b).join(" y ")}` });
  }

  /* 4. Comodines. */
  if (tarea.comodines > 0 && r.comodines.length !== tarea.comodines) {
    avisos.push({
      nivel: "aviso",
      /* Con lo que hay que hacer (05/11/2026): «Comodines: 3 de 2» no lo decía. */
      texto:
        r.comodines.length > tarea.comodines
          ? `La tarea lleva ${tarea.comodines} · hay ${r.comodines.length} (${r.comodines.map((j) => j.nombre).join(", ")}): uno de más`
          : `${tarea.comodines - r.comodines.length === 1 ? "Falta un comodín" : `Faltan ${tarea.comodines - r.comodines.length} comodines`}: la tarea lleva ${tarea.comodines}`,
      /* El botón dice a quién mueve (06/11/2026). */
      ajustaComodines: (() => {
        const tras = ajustaComodines(tarea, sesion.jugadores, { puestoDe });
        const movidos = sesion.jugadores.filter((j) => (tarea.sitio[j.id] === COMODIN) !== (tras.sitio[j.id] === COMODIN)).map((j) => j.nombre);
        if (!movidos.length) return r.comodines.length > tarea.comodines ? "Pasar a los equipos los que sobran" : "Sacar comodines de los equipos más largos";
        return r.comodines.length > tarea.comodines ? `Pasar a ${movidos.join(" y ")} a un equipo` : `Pasar a ${movidos.join(" y ")} a comodín`;
      })(),
      /* Faltar un comodín es trabajo por hacer; uno de más, no (11/11/2026). */
      pendiente: r.comodines.length < tarea.comodines,
    });
  } else if (tarea.comodines === 0 && r.comodines.length > 0) {
    avisos.push({ nivel: "aviso", texto: `Hay ${r.comodines.length} comodín(es) en una tarea sin comodines` });
  } else if (tarea.comodines > 0) {
    avisos.push({ nivel: "ok", texto: `${tarea.comodines} comodín(es) puestos` });
  }

  /* 5. Colores repetidos: dos equipos con el mismo peto. */
  const colores = tarea.equipos.map((e) => e.color.toLowerCase());

  if (new Set(colores).size !== colores.length) {
    avisos.push({ nivel: "aviso", texto: "Dos equipos llevan el mismo color" });
  }

  if (tarea.comodines > 0 && colores.includes(tarea.colorComodin.toLowerCase())) {
    avisos.push({ nivel: "aviso", texto: "Los comodines llevan el color de un equipo" });
  }

  /* 6. Porteros: dos en un equipo y otro equipo sin ninguno. */
  if (tarea.equipos.length > 1) {
    const porteros = tarea.equipos.map((e) => (r.porEquipo[e.id] ?? []).filter((j) => puestoDe(j) === "POR").length);

    if (Math.max(...porteros) >= 2 && Math.min(...porteros) === 0) {
      avisos.push({
        nivel: "aviso",
        texto: `Porteros mal repartidos: ${tarea.equipos.map((e, i) => `${e.nombre} ${porteros[i]}`).join(" · ")}`,
      });
    }
  }

  /*
  | 6b. Líneas (21/10/2026): un equipo con tres defensas y otro con ninguno
  | no es una tarea igualada aunque los dos tengan siete. Se avisa cuando una
  | línea se lleva dos o más de diferencia entre equipos.
  */
  if (tarea.equipos.length > 1 && tarea.equipos.every((e) => (r.porEquipo[e.id]?.length ?? 0) >= 4)) {
    /*
    | El aviso acaba en lo que hay que hacer (21/10/2026) y trae el arreglo
    | de un toque: el último de esa línea del equipo que va sobrado, por uno
    | del corto que sea de la línea que a éste le sobra (así los dos siguen
    | con los mismos).
    */
    const nombreEq = (e: EquipoTarea) => e.nombre.charAt(0).toUpperCase() + e.nombre.slice(1).toLowerCase();
    let arreglo: Aviso["arreglo"];
    const descompensadas = (["DEF", "MED", "EXT", "DEL"] as Puesto[]).flatMap((p) => {
      const n = tarea.equipos.map((e) => (r.porEquipo[e.id] ?? []).filter((j) => puestoDe(j) === p).length);

      if (Math.max(...n) - Math.min(...n) < 2) return [];

      const mas = tarea.equipos[n.indexOf(Math.max(...n))];
      const menos = tarea.equipos[n.indexOf(Math.min(...n))];
      const plural = `${PUESTOS.find((x) => x.clave === p)?.nombre ?? p}s`;

      if (!arreglo) {
        const suyos = r.porEquipo[mas.id] ?? [];
        const otros = r.porEquipo[menos.id] ?? [];
        const a = [...suyos].reverse().find((j) => puestoDe(j) === p);
        const cuenta = (lista: JugadorSesion[], q: Puesto | undefined) => lista.filter((j) => puestoDe(j) === q).length;
        const b = [...otros]
          .filter((j) => puestoDe(j) !== p && puestoDe(j) !== "POR")
          .sort((x, y) => cuenta(otros, puestoDe(y)) - cuenta(suyos, puestoDe(y)) - (cuenta(otros, puestoDe(x)) - cuenta(suyos, puestoDe(x))))[0];

        /* 16/11/2026: con el sentido del cambio («Cambiar a X por Y» no decía quién iba adónde). */
        if (a && b) arreglo = { a: a.id, b: b.id, texto: `${a.nombre} pasa a ${nombreEq(menos)} y ${b.nombre} a ${nombreEq(mas)}` };
      }

      return [`${plural} ${p === "DEF" ? "descompensadas" : "descompensados"}: ${tarea.equipos.map((e, i) => `${nombreEq(e)} ${n[i]}`).join(", ")}. Pasa uno de ${nombreEq(mas)} a ${nombreEq(menos)}.`];
    });

    /* 29/10/2026: un aviso por línea (antes iban todos pegados en un párrafo); el botón de cambio cuelga del primero. */
    descompensadas.forEach((texto, i) => avisos.push({ nivel: "aviso", texto, arreglo: i === 0 ? arreglo : undefined }));
  }

  /* 7. Bajas que hacen la tarea: no es un error, pero que se vea. */
  const bajasDentro = sesion.jugadores.filter((j) => j.baja && tarea.sitio[j.id] && tarea.sitio[j.id] !== FUERA);

  if (bajasDentro.length) {
    avisos.push({
      nivel: "info",
      texto: `Hacen la tarea estando de baja: ${bajasDentro.map((j) => `${j.nombre} (${j.baja?.toLowerCase()})`).join(", ")}`,
    });
  }

  return avisos;
}

export const tareaLista = (avisos: Aviso[]) => !avisos.some((a) => a.nivel === "error");

/* ------------------------------------------------------------------ */
/*  REPARTO AUTOMÁTICO                                                 */
/* ------------------------------------------------------------------ */

function baraja<T>(lista: T[], azar: () => number = Math.random) {
  const copia = [...lista];

  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(azar() * (i + 1));

    [copia[i], copia[j]] = [copia[j], copia[i]];
  }

  return copia;
}

export type OpcionesReparto = {
  azar?: () => number;
  puestoDe?: PuestoDe;
  /** Cuántas veces ha sido comodín cada uno en la sesión (`rotacionDe`). */
  vecesComodin?: Record<string, number>;
};

/** En qué orden se reparten las líneas: los escasos primero, para que caigan parejos. */
const ORDEN_PUESTO: (Puesto | "?")[] = ["POR", "DEL", "EXT", "DEF", "MED", "?"];

/**
 * Coloca a los que no tienen sitio. No mueve a nadie que ya esté colocado.
 *
 * Primero los comodines que falten —nunca un portero, y mejor un medio—;
 * luego línea a línea (porteros, delanteros, extremos, defensas, medios y los
 * que no tienen puesto), cada uno al equipo con menos de su línea y, a la
 * par, al más corto. Así un sorteo no deja dos porteros juntos ni a todos los
 * centrales en el mismo peto.
 */
export function completaReparto(
  tarea: TareaEquipos,
  jugadores: JugadorSesion[],
  { azar, puestoDe = soloAMano, vecesComodin = {} }: OpcionesReparto = {},
): TareaEquipos {
  const r = repartoDe(tarea, jugadores);

  const sitio = { ...tarea.sitio };

  const linea = (j: JugadorSesion) => puestoDe(j) ?? "?";

  /* Para repartir parejo: el grupo fino si se sabe (lateral, central, pivote…), si no la línea. */
  const grupo = (j: JugadorSesion) => puestoDe.grupo?.(j) ?? linea(j);

  let cola = baraja(r.sinSitio, azar);

  /* Los comodines que sobran vuelven a repartirse (05/11/2026): al bajar de 3
     a 2, el tercero se quedaba de comodín y un equipo con un hueco libre. Se
     queda de comodín quien menos veces lo ha sido. */
  if (r.comodines.length > tarea.comodines) {
    const sobran = [...r.comodines]
      .sort((a, b) => (vecesComodin[b.id] ?? 0) - (vecesComodin[a.id] ?? 0))
      .slice(0, r.comodines.length - tarea.comodines);

    for (const j of sobran) delete sitio[j.id];

    cola = [...cola, ...sobran];
  }

  /* Comodines: medios primero, después cualquiera que no sea portero. */
  let faltanComodines = Math.max(0, tarea.comodines - r.comodines.length);

  /* Y entre ellos, quien menos veces lo ha sido en la sesión: que roten. */
  const porVeces = (lista: JugadorSesion[]) =>
    [...lista].sort((a, b) => (vecesComodin[a.id] ?? 0) - (vecesComodin[b.id] ?? 0));

  const candidatos = [
    ...porVeces(cola.filter((j) => linea(j) === "MED")),
    ...porVeces(cola.filter((j) => !["MED", "POR"].includes(linea(j)))),
  ];

  for (const j of candidatos) {
    if (faltanComodines <= 0) break;

    sitio[j.id] = COMODIN;
    faltanComodines -= 1;
    cola = cola.filter((x) => x.id !== j.id);
  }

  if (!tarea.equipos.length) return { ...tarea, sitio };

  const tamano: Record<string, number> = {};
  const deLinea: Record<string, Record<string, number>> = {};

  for (const e of tarea.equipos) {
    tamano[e.id] = r.porEquipo[e.id]?.length ?? 0;
    deLinea[e.id] = {};

    for (const j of r.porEquipo[e.id] ?? []) deLinea[e.id][grupo(j)] = (deLinea[e.id][grupo(j)] ?? 0) + 1;
  }

  cola.sort((a, b) => ORDEN_PUESTO.indexOf(linea(a)) - ORDEN_PUESTO.indexOf(linea(b)));

  const total = Object.values(tamano).reduce((s, t) => s + t, 0) + cola.length;

  const cupo = Math.ceil(total / tarea.equipos.length);

  /* Cuántos equipos pueden llegar al cupo; los demás se quedan en uno menos. */
  const llenos = tarea.equipos.length - (cupo * tarea.equipos.length - total);

  for (const j of cola) {
    const l = grupo(j);

    const destino = [...tarea.equipos].sort(
      (a, b) =>
        tamano[a.id] - tamano[b.id] ||
        (deLinea[a.id][l] ?? 0) - (deLinea[b.id][l] ?? 0),
    );

    /*
    | El tamaño final de cada equipo está decidido de antemano: con T
    | jugadores y n equipos, todos llevan ⌊T/n⌋ y sólo T mod n llevan uno más.
    | Se elige sólo entre los que aún caben en ese cupo y, entre ellos, el que
    | menos tiene de su línea. Con «≤ el más corto + 1» salía 4-3-2 al
    | completar un 2-1-1.
    */
    const enCupo = tarea.equipos.filter((e) => tamano[e.id] >= cupo).length;

    const tope = enCupo < llenos ? cupo : cupo - 1;

    const caben = destino.filter((e) => tamano[e.id] < tope);

    const corto = (caben.length ? caben : destino).sort(
      (a, b) => (deLinea[a.id][l] ?? 0) - (deLinea[b.id][l] ?? 0) || tamano[a.id] - tamano[b.id],
    )[0];

    sitio[j.id] = corto.id;
    tamano[corto.id] += 1;
    deLinea[corto.id][l] = (deLinea[corto.id][l] ?? 0) + 1;
  }

  return { ...tarea, sitio };
}

/**
 * Deja los comodines justos que lleva la tarea (05/11/2026), sin tocar a nadie
 * más. Si sobran, vuelven al equipo más corto quienes más veces lo han sido; si
 * faltan, salen del equipo más largo (medios primero, nunca un portero) los que
 * menos veces lo han sido.
 */
export function ajustaComodines(tarea: TareaEquipos, jugadores: JugadorSesion[], opciones: OpcionesReparto = {}): TareaEquipos {
  const r = repartoDe(tarea, jugadores);

  if (r.comodines.length > tarea.comodines) return completaReparto(tarea, jugadores, opciones);

  const { puestoDe = soloAMano, vecesComodin = {} } = opciones;

  const sitio = { ...tarea.sitio };

  const porEquipo = Object.fromEntries(tarea.equipos.map((e) => [e.id, [...(r.porEquipo[e.id] ?? [])]]));

  for (let falta = tarea.comodines - r.comodines.length; falta > 0; falta--) {
    const largo = [...tarea.equipos].sort((a, b) => porEquipo[b.id].length - porEquipo[a.id].length)[0];

    if (!largo) break;

    const elegido = [...porEquipo[largo.id]]
      .filter((j) => puestoDe(j) !== "POR")
      .sort(
        (a, b) =>
          Number(puestoDe(b) === "MED") - Number(puestoDe(a) === "MED") ||
          (vecesComodin[a.id] ?? 0) - (vecesComodin[b.id] ?? 0),
      )[0];

    if (!elegido) break;

    sitio[elegido.id] = COMODIN;
    porEquipo[largo.id] = porEquipo[largo.id].filter((j) => j.id !== elegido.id);
  }

  return { ...tarea, sitio };
}

/** Sortea de cero a todos los que hacen la tarea (los de fuera se quedan fuera). */
export function sorteaReparto(
  tarea: TareaEquipos,
  jugadores: JugadorSesion[],
  opciones: OpcionesReparto = {},
): TareaEquipos {
  const sitio: Record<string, Sitio> = {};

  for (const [id, donde] of Object.entries(tarea.sitio)) if (donde === FUERA) sitio[id] = FUERA;

  /*
  | Equipos nuevos, dibujo nuevo (21/10/2026): los huecos, puntos y parejas de
  | antes eran de otros equipos. Si se quedaban, el que caía en un equipo
  | ocupaba el hueco de quien ya no estaba y dos que compartían puesto volvían
  | a quedar emparejados. Sin ellos, cada uno va a su sitio preferido.
  */
  const equipos = tarea.equipos.map(({ id, nombre, color, estructura }) => ({ id, nombre, color, ...(estructura ? { estructura } : {}) }));

  return completaReparto({ ...tarea, sitio, equipos }, jugadores, opciones);
}

/* ------------------------------------------------------------------ */
/*  PARA MANDAR Y PARA ROTAR                                           */
/* ------------------------------------------------------------------ */

/** La tarea en texto, para pegarla en el grupo: un equipo por línea. */
export function textoDeTarea(tarea: TareaEquipos, sesion: SesionEquipos, numero: number) {
  const r = repartoDe(tarea, sesion.jugadores);

  const linea = (titulo: string, lista: JugadorSesion[]) =>
    /* Un equipo vacío no se nombra (salía «—» en el mensaje). */
    lista.length ? `*${titulo}* (${lista.length}): ${lista.map((j) => j.nombre).join(", ")}` : "";

  /* Con estructura, el dibujo va junto al nombre del equipo: «*AZUL · 1-4-3-3* (11)». */
  const titulo = (e: EquipoTarea) => (tarea.conEstructura && e.estructura ? `${e.nombre} · ${e.estructura}` : e.nombre);

  return [
    `*${numero}. ${tarea.nombre.toUpperCase()}*`,
    ...tarea.equipos.map((e) => linea(titulo(e), r.porEquipo[e.id] ?? [])),
    ...(tarea.comodines > 0 || r.comodines.length ? [linea("COMODINES", r.comodines)] : []),
    ...(r.fuera.length ? [`_No participan: ${r.fuera.map((j) => j.nombre).join(", ")}_`] : []),
  ]
    .filter(Boolean)
    .join("\n");
}

export function textoDeSesion(sesion: SesionEquipos) {
  return [`*${sesion.titulo.toUpperCase()}*`, ...sesion.tareas.map((t, i) => textoDeTarea(t, sesion, i + 1))].join("\n\n");
}

export type Rotacion = { jugador: JugadorSesion; comodin: number; fuera: number; juega: number };

/**
 * Cuántas veces ha sido cada uno comodín o se ha quedado fuera en la sesión.
 *
 * Sirve para rotar: que los comodines no recaigan siempre en los mismos y
 * que nadie descanse dos tareas seguidas sin querer.
 */
export function rotacionDe(sesion: SesionEquipos): Rotacion[] {
  return sesion.jugadores.map((jugador) => {
    const fila = { jugador, comodin: 0, fuera: 0, juega: 0 };

    for (const t of sesion.tareas) {
      const donde = t.sitio[jugador.id];

      if (donde === COMODIN) fila.comodin += 1;
      else if (donde === FUERA) fila.fuera += 1;
      else if (donde && t.equipos.some((e) => e.id === donde)) fila.juega += 1;
    }

    return fila;
  });
}

/* ------------------------------------------------------------------ */
/*  AÑADIR, QUITAR O REEMPLAZAR A UN JUGADOR (08/10/2026)              */
/* ------------------------------------------------------------------ */

/** Ya está en la sesión alguien con ese nombre (sin acentos ni mayúsculas). */
export function yaEnLaSesion(sesion: SesionEquipos, nombre: string, salvo?: string) {
  const clave = claveNombre(separaNombre(nombre).nombre);
  return sesion.jugadores.some((j) => j.id !== salvo && claveNombre(limpiaJugador(j).nombre) === clave);
}

/** Un jugador nuevo, disponible y sin sitio en ninguna tarea. */
export function anadeJugador(sesion: SesionEquipos, crudo: string): SesionEquipos {
  const { nombre, etiqueta } = separaNombre(crudo);
  if (!nombre) return sesion;
  const jugador: JugadorSesion = { id: nuevoId("ju"), nombre: nombre.toUpperCase(), ...(etiqueta ? { etiqueta: etiqueta.toUpperCase() } : {}) };
  return { ...sesion, jugadores: [...sesion.jugadores, jugador] };
}

/**
 * Otro jugador en lugar de uno: mismo identificador, así que hereda su sitio
 * en todas las tareas —equipo, hueco del campo, pareja y el cambio a mitad—.
 * El puesto a mano y la baja eran del que se va: no se heredan.
 */
export function reemplazaJugador(sesion: SesionEquipos, id: string, crudo: string): SesionEquipos {
  const { nombre, etiqueta } = separaNombre(crudo);
  if (!nombre) return sesion;
  return {
    ...sesion,
    jugadores: sesion.jugadores.map((j) =>
      j.id === id ? { id: j.id, nombre: nombre.toUpperCase(), ...(etiqueta ? { etiqueta: etiqueta.toUpperCase() } : {}) } : j,
    ),
  };
}

/** Saca a un jugador de un equipo: su hueco queda libre y, si era titular de un puesto compartido, el primer compañero se queda el hueco. */
function sinJugador<E extends { orden?: string[]; pares?: Pares }>(e: E, id: string): E {
  const quitado = quitaDePares(e.pares, e.orden, id);
  let orden = quitado.orden;
  const pares = quitado.pares;

  if (orden?.includes(id)) orden = orden.map((x) => (x === id ? "" : x));

  return orden === e.orden && pares === e.pares ? e : { ...e, orden, pares };
}

/** Fuera de la sesión: de la lista y de todas sus tareas (también del cambio a mitad). */
export function quitaJugador(sesion: SesionEquipos, id: string): SesionEquipos {
  const sinSitio = (sitio: Record<string, Sitio>) => {
    if (!(id in sitio)) return sitio;
    const resto = { ...sitio };
    delete resto[id];
    return resto;
  };

  return {
    ...sesion,
    jugadores: sesion.jugadores.filter((j) => j.id !== id),
    tareas: sesion.tareas.map((t) => ({
      ...t,
      sitio: sinSitio(t.sitio),
      equipos: t.equipos.map((e) => sinJugador(e, id)),
      ...(t.cambio
        ? {
            cambio: {
              sitio: sinSitio(t.cambio.sitio),
              equipos: Object.fromEntries(Object.entries(t.cambio.equipos).map(([k, e]) => [k, sinJugador(e, id)])),
            },
          }
        : {}),
    })),
  };
}
