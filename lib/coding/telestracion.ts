/**
 * CODING DE PARTIDO · la pizarra de vídeo (telestración).
 *
 * Pintar encima del partido es la mitad del análisis: el clip enseña **qué**
 * pasó y el dibujo enseña **qué había que ver**. Esto es el motor de esa
 * pizarra —el modelo de lo que se dibuja y cómo se pinta en un `<canvas>`—,
 * sin una sola línea de React, para que la pantalla sólo tenga que decidir
 * cuándo llamarlo.
 *
 * Tres decisiones mandan sobre todo lo demás:
 *
 * **Todo se guarda en coordenadas de 0 a 1.** Ni un píxel. El mismo dibujo
 * tiene que caer sobre el mismo jugador con el vídeo a media pantalla, a
 * pantalla completa y en el PNG que se exporta al doble de resolución. Un
 * grosor o un tamaño de letra en píxeles se leería enorme en un sitio y
 * invisible en otro: se guardan en unidades de una referencia de 1000 de
 * ancho y se escalan al pintar.
 *
 * **Se dibuja sobre ESCENAS, no sobre el vídeo entero.** Una escena es un
 * instante del partido (`tMs`), lo que dura en pantalla (`duracionMs`) y lo
 * que hay pintado. Así el analista puede dejar veinte pizarras repartidas por
 * el partido y verlas aparecer solas al pasar por encima, en vez de tener un
 * único garabato eterno. Y por eso hay `progreso`: dentro de su ventana, una
 * flecha puede trazarse sola y un jugador puede moverse hasta su sitio.
 *
 * **Lo que necesita ver el vídeo se pinta con el vídeo.** El foco, la lupa, el
 * difuminado y el jugador movido no son formas: son operaciones sobre la
 * imagen. Reciben el `<video>` (o una instantánea congelada del fotograma) y
 * lo dibujan ellos mismos. Nunca se leen los píxeles de vuelta —`getImageData`
 * revienta con un vídeo de otro dominio—, sólo se dibujan.
 */
/* El motor de los efectos «como el vídeo del canal» (pausa con lupa y franja). */
import { pintaPausaCanal } from "@/lib/efectos-video";

/**
 * La letra de las chapas.
 *
 * La familia de verdad —la Barlow Condensed del club, con el nombre con hash
 * que le pone `next/font`— la trae quien pinta, porque `next/font` sólo puede
 * llamarse desde el árbol de componentes y este módulo lo importa también el
 * modelo de la sesión. Esto es el respaldo, no lo normal.
 */
const FAMILIA_RESPALDO = "'Barlow Condensed', system-ui, sans-serif";

/* ================================================================== */
/*  MODELO                                                             */
/* ================================================================== */

/** Un punto de la imagen, de 0 a 1. Nunca píxeles. */
export type PuntoTel = { x: number; y: number };

/**
 * Lo que se puede pintar.
 *
 * El orden de esta lista es el de la barra de herramientas, y va de lo que
 * más se usa a lo que menos: primero señalar, luego mover, luego medir.
 */
export type TipoDibujo =
  | "foco"
  | "anillo"
  | "flecha"
  | "pasillo"
  | "linea"
  | "libre"
  | "zona"
  | "cono"
  | "rect"
  | "elipse"
  | "seleccion"
  | "mover"
  | "texto"
  | "numero"
  | "lupa"
  | "difumina"
  | "fuera-juego"
  | "medida"
  /* Las del 30/10/2026: lo que traen Sportscode, Nacsport, KlipDraw, Metrica
     Play o Viz Libero y aquí faltaba. Van al final para no mover nada de lo
     guardado; en la barra se ordenan por grupos, no por esta lista. */
  | "muro"
  | "rejilla"
  | "cadena"
  | "llamada"
  | "fluor"
  | "haz"
  | "chapa"
  | "recuento"
  | "triangulo"
  /* 01/12/2026: la pausa del vídeo del canal (David Serrano): velo, caja con
     lupa que crece y franja con la frase. Ver lib/efectos-video. */
  | "pausa";

/**
 * Cómo se pinta una flecha.
 *
 * - `normal`: la de siempre.
 * - `conduccion`: ondulada, la carrera con balón de las pizarras de papel.
 * - `doble`: punta en los dos extremos (una permuta, un ida y vuelta).
 * - `suelo`: una cinta apoyada en el césped que se estrecha con la distancia,
 *   la flecha «3D» de la televisión.
 */
export type EstiloFlecha = "normal" | "conduccion" | "doble" | "suelo";

export const ESTILOS_FLECHA: { estilo: EstiloFlecha; nombre: string; ayuda: string }[] = [
  { estilo: "normal", nombre: "Normal", ayuda: "Pase o carrera, recta o combada." },
  {
    estilo: "conduccion",
    nombre: "Conducción",
    ayuda: "Ondulada: el jugador lleva el balón pegado.",
  },
  { estilo: "doble", nombre: "Doble punta", ayuda: "Punta en los dos extremos: permuta o ida y vuelta." },
  {
    estilo: "suelo",
    nombre: "En el suelo",
    ayuda: "Cinta apoyada en el césped: más fina cuanto más lejos (más arriba en la imagen).",
  },
];

/**
 * Cómo se rellena una zona (02/01/2027).
 *
 * - `sombra`: el color translúcido de siempre.
 * - `rayado`: rayas diagonales, que se leen mejor sobre césped claro.
 * - `borde`: sólo el contorno.
 * - `foco`: oscurece todo lo de fuera y deja la zona a plena luz.
 */
export type ModoRelleno = "sombra" | "rayado" | "borde" | "foco";

export const MODOS_RELLENO: { modo: ModoRelleno; nombre: string; ayuda: string }[] = [
  { modo: "sombra", nombre: "Sombra", ayuda: "El color, translúcido, por encima del césped." },
  { modo: "rayado", nombre: "Rayado", ayuda: "Rayas diagonales del color: se leen mejor sobre césped claro." },
  { modo: "borde", nombre: "Borde", ayuda: "Sólo el contorno, sin nada dentro." },
  { modo: "foco", nombre: "Foco", ayuda: "Oscurece todo lo de fuera y deja la zona a plena luz." },
];

/** Una casilla rellena de la cuadrícula: su fila, su columna y su color. */
export type CasillaTel = { f: number; c: number; color: string };

export type DibujoTel = {
  id: string;
  tipo: TipoDibujo;
  /** Los puntos que definen la forma, en coordenadas de 0 a 1. */
  puntos: PuntoTel[];
  color: string;
  /** Grosor del trazo en unidades de la referencia de 1000 de ancho. */
  grosor: number;
  opacidad: number;
  relleno: boolean;
  discontinua: boolean;
  /** Se traza solo mientras dura la escena, en vez de aparecer entero. */
  animado: boolean;
  /** De -1 a 1: cuánto se comba una flecha o una línea. 0 = recta. */
  curvatura: number;
  texto: string;
  /** Cuerpo de letra, en unidades de la referencia. */
  tamano: number;
  /** Radio del anillo, la lupa o el recorte del jugador (normalizado al ancho). */
  radio: number;
  /** Aumento de la lupa. */
  zoom: number;
  /** Oscuridad del foco (0..1) o desenfoque del difuminado (px de referencia). */
  intensidad: number;
  /** El dorsal o el nombre que acompaña a un anillo o a un jugador movido. */
  etiqueta: string;
  /** De 0 a 1: lo abierto que va el cono de cobertura. */
  apertura: number;
  /*
  | Los campos de aquí abajo son opcionales A PROPÓSITO: las pizarras pintadas
  | antes del 30/10/2026 no los traen, y quien pinta los lee siempre con su
  | valor de partida (`BASE_DIBUJO`). `normalizaDibujo` los rellena al cargar.
  */
  /** Sólo la flecha: cómo se pinta. */
  estilo?: EstiloFlecha;
  /** Lo alto del muro, en fracción del alto de la imagen (a pie de imagen). */
  altura?: number;
  /** Las filas de la cuadrícula (bandas paralelas al primer lado pinchado). */
  carriles?: number;
  /** Las columnas de la cuadrícula (cortes en la otra dirección). 0 = una sola. */
  alturas?: number;
  /**
   * Las casillas rellenas de la cuadrícula, cada una con su color.
   *
   * Sin este campo es un dibujo de antes del 02/01/2027 («Carriles»), que se
   * sigue pintando como entonces: una fila sí y otra no.
   */
  casillas?: CasillaTel[];
  /** Cuánto tapan las casillas rellenas (0..1). */
  rellenoCasillas?: number;
  /** Las líneas apagadas: quedan sólo las casillas rellenas. */
  sinLineas?: boolean;
  /** El color de las líneas; sin él, el del dibujo. */
  colorLineas?: string;
  /**
   * Dónde va cada línea interior, de 0 a 1 SOBRE EL CÉSPED (no en la imagen).
   * Sin ellas, a partes iguales. Siempre una menos que filas o columnas.
   */
  cortesFilas?: number[];
  cortesColumnas?: number[];
  /** Cómo se rellena la zona. Sin él, lo de antes: ver `modoRellenoDe`. */
  modoRelleno?: ModoRelleno;
  /** Cuánto tapa el relleno (0..1); en el foco, cuánto oscurece lo de fuera. */
  opacidadRelleno?: number;
  /** La zona o el aro, sin su contorno. */
  sinBorde?: boolean;
  /** El segundo color: el del rival en el recuento. */
  colorB?: string;
};

/**
 * Una pizarra colocada en un instante del partido.
 *
 * `congelada` es la que se comporta como la televisión: al llegar el vídeo a
 * ese fotograma se para solo, se enseña el dibujo y sigue. Va apagada por
 * defecto —parar el partido sin avisar en mitad de una revisión molesta—, pero
 * es justo lo que se quiere al enseñarle el análisis a la plantilla.
 */
export type EscenaTel = {
  id: string;
  nombre: string;
  /**
   * Sobre qué vídeo de la sesión se pintó, por su nombre.
   *
   * Lo mismo que en un clip: `tMs` es un instante DENTRO de un vídeo, así que
   * con dos partes abiertas una pizarra del minuto 12 de la primera aparecía
   * también en el minuto 12 de la segunda. Las pintadas antes de que una
   * sesión pudiera tener varios vídeos no lo llevan: son del primero.
   */
  video?: string;
  tMs: number;
  duracionMs: number;
  /** El clip que acompaña, cuando la pizarra se creó desde uno. */
  clipId?: string;
  /**
   * Los cortes donde esta pizarra sale **además** de en su instante.
   *
   * Una pizarra vale para más de un corte: el mismo dibujo que explica cómo
   * había que estar perfilado sirve para las tres veces que pasó, y hasta
   * ahora había que volver a pintarlo en cada una porque una pizarra sólo
   * salía en el corte que la contenía en el tiempo.
   *
   * En su propio instante sigue apareciendo sola —eso no se toca—. En los
   * cortes de esta lista se cuela **al principio**, antes de la acción: lo que
   * se quema es el fotograma de donde se pintó, así que enseñarlo a mitad de
   * otra jugada cortaría el corte por donde no toca.
   */
  clipIds?: string[];
  congelada: boolean;
  /**
   * Lo que el vídeo se queda parado antes de seguir él solo, en ms.
   *
   * Cero es lo de siempre: para y espera a que alguien le dé al play. Con un
   * número, la pizarra se comporta como una repetición de televisión —el
   * partido se detiene, se enseña el dibujo y sigue— sin tocar el teclado, que
   * es lo que hace falta cuando la charla ya está montada y no se quiere estar
   * pendiente del ordenador.
   */
  pausaMs: number;
  dibujos: DibujoTel[];
  creadoEn: string;
};

/** El tamaño del lienzo en píxeles de verdad (ya con el `devicePixelRatio`). */
export type MedidasTel = { ancho: number; alto: number };

/* ================================================================== */
/*  VALORES DE PARTIDA                                                 */
/* ================================================================== */

const REFERENCIA = 1000;

/**
 * Cuánto dura una pizarra en pantalla si nadie dice otra cosa.
 *
 * Dos segundos pintando sobre el partido en marcha y dos más con la imagen
 * parada. Es el ritmo de una repetición de televisión y es lo que se pide en
 * la sala: se ve la acción con el trazo encima, se congela para que dé tiempo
 * a leerlo, y sigue. Seis segundos de dibujo sobre el vídeo corriendo —lo de
 * antes— era el trazo persiguiendo a un jugador que ya no está ahí.
 *
 * Cambiar esto no toca ninguna pizarra ya pintada: lo guardado trae su propia
 * duración y se respeta.
 */
export const DURACION_ESCENA_MS = 2000;

/** Y lo que se queda la imagen parada enseñándola. */
export const PAUSA_ESCENA_MS = 2000;

/**
 * La paleta.
 *
 * El oro del club para lo que señala, y después los colores que ya usan las
 * pizarras tácticas: azul para lo nuestro, rojo para el rival, verde para lo
 * que sale bien y ámbar para lo que hay que corregir. Blanco y negro al final
 * para las líneas que tienen que leerse sobre cualquier césped.
 */
export const PALETA_TEL: { nombre: string; color: string }[] = [
  { nombre: "Oro", color: "#C8A96B" },
  { nombre: "Azul", color: "#3B82F6" },
  { nombre: "Rojo", color: "#EF4444" },
  { nombre: "Verde", color: "#22C55E" },
  { nombre: "Ámbar", color: "#F59E0B" },
  { nombre: "Violeta", color: "#A855F7" },
  { nombre: "Cian", color: "#22D3EE" },
  { nombre: "Blanco", color: "#FFFFFF" },
  { nombre: "Negro", color: "#0B0F14" },
];

/** Cómo se llama cada herramienta y qué hace, para la barra y la ayuda. */
export const HERRAMIENTAS: {
  tipo: TipoDibujo;
  nombre: string;
  tecla: string;
  ayuda: string;
}[] = [
  {
    tipo: "foco",
    nombre: "Foco",
    tecla: "f",
    ayuda: "Apaga todo menos al jugador. Clic para el foco de siempre, o arrastra para darle forma.",
  },
  {
    tipo: "anillo",
    nombre: "Anillo",
    tecla: "r",
    ayuda: "El aro de televisión bajo los pies. Arrastra para agrandarlo.",
  },
  {
    tipo: "flecha",
    nombre: "Flecha",
    tecla: "a",
    ayuda: "Pase o carrera. Con la curvatura se comba; discontinua para lo que no lleva balón.",
  },
  {
    tipo: "pasillo",
    nombre: "Pasillo",
    tecla: "i",
    ayuda: "La vía por la que cabía el pase. Arrastra de origen a destino y abre la cinta con «Ancho».",
  },
  { tipo: "linea", nombre: "Línea", tecla: "l", ayuda: "Una línea recta o combada, sin punta." },
  { tipo: "libre", nombre: "Lápiz", tecla: "p", ayuda: "Trazo a mano alzada." },
  {
    tipo: "zona",
    nombre: "Zona",
    tecla: "z",
    ayuda: "Polígono sombreado. Clic por cada vértice y doble clic para cerrarlo.",
  },
  {
    tipo: "cono",
    nombre: "Cono",
    tecla: "k",
    ayuda: "Lo que tapa un defensor: arrastra desde sus pies hacia donde cubre y ajusta «Apertura».",
  },
  { tipo: "rect", nombre: "Caja", tecla: "c", ayuda: "Rectángulo." },
  { tipo: "elipse", nombre: "Elipse", tecla: "e", ayuda: "Elipse o círculo." },
  {
    tipo: "seleccion",
    nombre: "Selección",
    tecla: "s",
    ayuda: "Clic en cada jugador: los marca y dibuja el bloque que forman. Doble clic para cerrar.",
  },
  {
    tipo: "mover",
    nombre: "Mover jugador",
    tecla: "m",
    ayuda: "Arrastra al jugador a donde tenía que estar: se recorta del fotograma y viaja hasta allí.",
  },
  { tipo: "texto", nombre: "Texto", tecla: "t", ayuda: "Una chapa con lo que hay que leer." },
  {
    tipo: "numero",
    nombre: "Número",
    tecla: "n",
    ayuda: "El orden de la jugada: 1, 2, 3… Se numera solo según los vas pinchando.",
  },
  { tipo: "lupa", nombre: "Lupa", tecla: "u", ayuda: "Aumenta un trozo de la imagen." },
  { tipo: "difumina", nombre: "Difuminar", tecla: "b", ayuda: "Desenfoca lo que estorba." },
  {
    tipo: "fuera-juego",
    nombre: "Fuera de juego",
    tecla: "o",
    ayuda: "Línea de último defensor, con su franja. Gira el segundo tirador hasta casarla con el campo.",
  },
  {
    tipo: "medida",
    nombre: "Distancia",
    tecla: "d",
    ayuda: "Cota entre dos puntos. Escribe encima los metros.",
  },
  {
    tipo: "muro",
    nombre: "Muro 3D",
    tecla: "w",
    ayuda: "La línea defensiva levantada en 3D: arrastra por el césped de un extremo al otro y sube o baja «Altura».",
  },
  {
    tipo: "rejilla",
    nombre: "Cuadrícula",
    tecla: "g",
    ayuda: "Pincha en orden las cuatro esquinas de un trozo de campo: sale la cuadrícula en perspectiva. Después, clic en una casilla la rellena o la vacía, y las líneas de dentro y las esquinas se arrastran.",
  },
  {
    tipo: "cadena",
    nombre: "Unir jugadores",
    tecla: "j",
    ayuda: "Clic en cada jugador y doble clic para terminar: los anilla y los enlaza. En el rótulo, las distancias de cada tramo separadas por «/».",
  },
  {
    tipo: "llamada",
    nombre: "Llamada",
    tecla: "q",
    ayuda: "Bocadillo con puntero: arrastra desde lo que señalas hasta donde va el texto y escribe.",
  },
  {
    tipo: "fluor",
    nombre: "Fluorescente",
    tecla: "h",
    ayuda: "Rotulador ancho y translúcido para subrayar una zona o un recorrido a mano.",
  },
  {
    tipo: "haz",
    nombre: "Haz de luz",
    tecla: "y",
    ayuda: "Cono de luz desde arriba hasta los pies del jugador. Clic en sus pies; arrastra para abrir el aro.",
  },
  {
    tipo: "chapa",
    nombre: "Etiqueta de jugador",
    tecla: "9",
    ayuda: "Dorsal y nombre unidos a la cabeza del jugador. Clic en la cabeza, o arrastra hasta donde quieres la chapa.",
  },
  {
    tipo: "recuento",
    nombre: "Superioridad",
    tecla: "x",
    ayuda: "La chapa «3 v 2» con los colores de los dos equipos. Clic donde va; los números se cambian abajo.",
  },
  {
    tipo: "triangulo",
    nombre: "Triángulo",
    tecla: "3",
    ayuda: "Triángulo de pase: clic en los tres jugadores y se cierra solo.",
  },
  {
    tipo: "pausa",
    nombre: "Pausa con lupa",
    tecla: "v",
    ayuda: "Como el vídeo del canal: apaga la imagen, abre una caja con lupa sobre el jugador y una franja al pie con la frase. Arrastra la caja alrededor del jugador y escribe la frase. Congela la pizarra para que el vídeo se pare.",
  },
];

/**
 * Los grupos de la barra.
 *
 * Con veintisiete herramientas en una columna la barra ya no cabía junto al
 * vídeo. Se agrupan como en Sportscode o KlipDraw: un botón por grupo, que
 * enseña la última que se usó de él, y al pulsarlo se despliegan las demás.
 * Las teclas siguen yendo directas a cada una.
 */
export type GrupoHerramienta = "senalar" | "mover" | "zonas" | "medir" | "texto";

export const GRUPOS_HERRAMIENTAS: {
  grupo: GrupoHerramienta;
  nombre: string;
  tipos: TipoDibujo[];
}[] = [
  {
    grupo: "senalar",
    nombre: "Señalar",
    tipos: ["foco", "anillo", "haz", "chapa", "seleccion", "cadena", "numero"],
  },
  {
    grupo: "mover",
    nombre: "Mover",
    tipos: ["flecha", "pasillo", "linea", "libre", "fluor", "mover"],
  },
  {
    grupo: "zonas",
    nombre: "Zonas",
    tipos: ["zona", "triangulo", "rect", "elipse", "cono", "muro", "rejilla"],
  },
  { grupo: "medir", nombre: "Medir", tipos: ["medida", "fuera-juego", "recuento"] },
  { grupo: "texto", nombre: "Texto e imagen", tipos: ["pausa", "texto", "llamada", "lupa", "difumina"] },
];

/** Cuántos puntos pide cada herramienta para quedar hecha. */
export function formaDe(tipo: TipoDibujo): "punto" | "arrastre" | "muchos" {
  if (tipo === "texto" || tipo === "numero" || tipo === "recuento") return "punto";

  if (
    tipo === "libre" ||
    tipo === "fluor" ||
    tipo === "zona" ||
    tipo === "seleccion" ||
    tipo === "cadena" ||
    tipo === "rejilla" ||
    tipo === "triangulo"
  ) {
    return "muchos";
  }

  return "arrastre";
}

/** Las que se pintan a mano alzada, recogiendo el temblor del ratón. */
export function esTrazoLibre(tipo: TipoDibujo) {
  return tipo === "libre" || tipo === "fluor";
}

/** Las que se colocan con un clic en el centro y se abren arrastrando el radio. */
export function usaRadio(tipo: TipoDibujo) {
  return tipo === "anillo" || tipo === "lupa" || tipo === "haz";
}

/** Las que abren el cuadro de escribir al ponerlas y al hacerles doble clic. */
export function esEscribible(tipo: TipoDibujo) {
  return tipo === "texto" || tipo === "llamada" || tipo === "pausa";
}

/**
 * Los vértices con los que un polígono se cierra solo.
 *
 * Un triángulo son tres jugadores y una rejilla son cuatro esquinas: pedir el
 * doble clic ahí es un paso que no aporta nada. 0 = se cierra con doble clic.
 */
export function verticesFijos(tipo: TipoDibujo) {
  if (tipo === "triangulo") return 3;
  if (tipo === "rejilla") return 4;
  return 0;
}

/** Lo mínimo para que un dibujo de clic a clic tenga sentido. */
export function minimoPuntos(tipo: TipoDibujo) {
  return verticesFijos(tipo) || 2;
}

/** Las herramientas que se dibujan con el vídeo debajo, no con formas. */
export function usaImagen(tipo: TipoDibujo) {
  return tipo === "lupa" || tipo === "difumina" || tipo === "mover" || tipo === "pausa";
}

const BASE_DIBUJO: Omit<DibujoTel, "id" | "tipo" | "puntos"> = {
  color: "#C8A96B",
  grosor: 5,
  opacidad: 1,
  relleno: true,
  discontinua: false,
  animado: false,
  curvatura: 0,
  texto: "",
  tamano: 26,
  radio: 0.05,
  zoom: 2,
  intensidad: 0.66,
  etiqueta: "",
  apertura: 0.35,
  estilo: "normal",
  altura: 0.14,
  carriles: 3,
  alturas: 5,
  colorB: "#EF4444",
};

/** Los ajustes propios de cada herramienta, encima de los de todas. */
function porDefectoDe(tipo: TipoDibujo): Partial<DibujoTel> {
  switch (tipo) {
    case "foco":
      return { intensidad: 0.66, relleno: false };
    case "anillo":
      return { radio: 0.045, grosor: 4 };
    case "zona":
      return { opacidad: 0.9, relleno: true, discontinua: true, grosor: 3 };
    case "seleccion":
      return { color: "#3B82F6", relleno: true, discontinua: true, grosor: 3 };
    case "mover":
      return { radio: 0.05, discontinua: true, grosor: 4 };
    case "difumina":
      return { intensidad: 14, relleno: false };
    case "lupa":
      return { radio: 0.09, zoom: 2.2, grosor: 3 };
    case "fuera-juego":
      return { color: "#22D3EE", grosor: 4, texto: "" };
    case "medida":
      return { color: "#FFFFFF", grosor: 3 };
    case "pasillo":
      return { radio: 0.055, grosor: 3, relleno: true };
    case "cono":
      return { apertura: 0.32, grosor: 3, relleno: true, discontinua: true };
    case "numero":
      return { radio: 0.026, grosor: 4, relleno: true, tamano: 24 };
    case "texto":
      return { tamano: 28 };
    case "muro":
      return { grosor: 3, relleno: true, altura: 0.14 };
    case "rejilla":
      return { grosor: 2, relleno: true, discontinua: true, carriles: 3, alturas: 5 };
    case "cadena":
      return { grosor: 3, radio: 0.018, relleno: false };
    case "llamada":
      return { grosor: 3, tamano: 24 };
    case "fluor":
      return { grosor: 6, opacidad: 1 };
    case "haz":
      return { radio: 0.045, grosor: 3 };
    case "chapa":
      return { grosor: 3, tamano: 22 };
    case "recuento":
      return { tamano: 30, colorB: "#EF4444" };
    case "triangulo":
      return { grosor: 3, relleno: true, discontinua: true };
    case "pausa":
      /* zoom e intensidad son los del vídeo del canal; animado = la caja crece y la franja se abre. */
      return { zoom: 1.3, intensidad: 0.5, relleno: false, animado: true };
    default:
      return {};
  }
}

export function creaDibujo(
  tipo: TipoDibujo,
  puntos: PuntoTel[],
  ajustes: Partial<DibujoTel>,
  id: string,
): DibujoTel {
  /*
  | El rótulo y el dorsal no se heredan.
  |
  | Los ajustes son el estilo con el que se pinta lo siguiente —color, grosor,
  | tamaño de letra—, y ahí se cuela lo que se escribió en el dibujo anterior
  | porque el campo de la barra los guarda juntos. Sin esta poda, cada texto
  | nuevo nacía con las palabras del de antes.
  */
  const estilo: Partial<DibujoTel> = { ...ajustes };

  delete estilo.texto;
  delete estilo.etiqueta;

  const dibujo: DibujoTel = {
    ...BASE_DIBUJO,
    ...porDefectoDe(tipo),
    ...estilo,
    id,
    tipo,
    puntos,
  };

  /* Unir jugadores nace como siempre, sólo con los enlaces: el área se pide
     con la cadena elegida, aunque la última zona fuera rayada. */
  if (tipo === "cadena") return { ...dibujo, modoRelleno: "borde", opacidadRelleno: undefined };

  /* La cuadrícula nace vacía y con las líneas del color elegido: al cambiar
     luego el color para el otro equipo, las líneas se quedan como están. */
  return tipo === "rejilla"
    ? { ...dibujo, casillas: [], colorLineas: dibujo.color }
    : dibujo;
}

export function escenaVacia(tMs: number, id: string, ahora: string): EscenaTel {
  return {
    id,
    nombre: "",
    tMs: Math.max(0, Math.round(tMs)),
    duracionMs: DURACION_ESCENA_MS,
    /* Congelada y con su pausa: ver `DURACION_ESCENA_MS`. Se puede quitar
       pizarra a pizarra desde el editor. */
    congelada: true,
    pausaMs: PAUSA_ESCENA_MS,
    dibujos: [],
    creadoEn: ahora,
  };
}

/* ================================================================== */
/*  LEER LO GUARDADO                                                   */
/* ================================================================== */

function numero(valor: unknown, respaldo: number) {
  return typeof valor === "number" && Number.isFinite(valor) ? valor : respaldo;
}

function texto(valor: unknown, respaldo = "") {
  return typeof valor === "string" ? valor : respaldo;
}

/** Las líneas interiores guardadas, o nada si no cuadran con las divisiones. */
function normalizaCortes(crudo: unknown, divisiones: number): number[] | undefined {
  if (!Array.isArray(crudo) || crudo.length !== divisiones - 1) return undefined;

  const bien = crudo.every(
    (uno, i) =>
      typeof uno === "number" && uno > (i === 0 ? 0 : (crudo[i - 1] as number)) && uno < 1,
  );

  return bien ? (crudo as number[]) : undefined;
}

/** Lo propio de la cuadrícula. Un campo que no pase por aquí se pierde al recargar. */
function normalizaCuadricula(dato: Partial<DibujoTel>, base: Partial<DibujoTel>): Partial<DibujoTel> {
  if (dato.tipo !== "rejilla") return {};

  const { filas, columnas } = divisionesDe({
    carriles: numero(dato.carriles, base.carriles ?? 3),
    alturas: numero(dato.alturas, base.alturas ?? 5),
  });

  return {
    casillas: Array.isArray(dato.casillas)
      ? dato.casillas.filter(
          (una) =>
            una &&
            Number.isInteger(una.f) &&
            Number.isInteger(una.c) &&
            una.f >= 0 &&
            una.f < filas &&
            una.c >= 0 &&
            una.c < columnas &&
            typeof una.color === "string",
        )
      : undefined,
    rellenoCasillas: numero(dato.rellenoCasillas, RELLENO_CASILLAS),
    sinLineas: dato.sinLineas === true,
    colorLineas: texto(dato.colorLineas) || undefined,
    cortesFilas: normalizaCortes(dato.cortesFilas, filas),
    cortesColumnas: normalizaCortes(dato.cortesColumnas, columnas),
  };
}

/** El relleno, el borde y su opacidad. Vale también para lo recordado en el navegador. */
export function normalizaRelleno(
  dato: Partial<DibujoTel>,
): Pick<DibujoTel, "modoRelleno" | "opacidadRelleno" | "sinBorde"> {
  const { opacidadRelleno } = dato;

  return {
    modoRelleno: MODOS_RELLENO.some((uno) => uno.modo === dato.modoRelleno)
      ? dato.modoRelleno
      : undefined,
    opacidadRelleno:
      typeof opacidadRelleno === "number" && Number.isFinite(opacidadRelleno)
        ? Math.min(1, Math.max(0, opacidadRelleno))
        : undefined,
    sinBorde: dato.sinBorde === true,
  };
}

function normalizaDibujo(crudo: unknown, indice: number): DibujoTel | null {
  if (!crudo || typeof crudo !== "object") return null;

  const dato = crudo as Partial<DibujoTel>;

  if (!dato.tipo) return null;

  const puntos = Array.isArray(dato.puntos)
    ? dato.puntos
        .filter((punto) => punto && typeof punto === "object")
        .map((punto) => ({
          x: numero((punto as PuntoTel).x, 0),
          y: numero((punto as PuntoTel).y, 0),
        }))
    : [];

  if (puntos.length === 0) return null;

  const base = { ...BASE_DIBUJO, ...porDefectoDe(dato.tipo) };

  return {
    id: texto(dato.id) || `dib-${indice}`,
    tipo: dato.tipo,
    puntos,
    color: texto(dato.color, base.color),
    grosor: numero(dato.grosor, base.grosor),
    opacidad: numero(dato.opacidad, base.opacidad),
    relleno: dato.relleno ?? base.relleno,
    discontinua: dato.discontinua ?? base.discontinua,
    animado: dato.animado ?? base.animado,
    curvatura: numero(dato.curvatura, base.curvatura),
    texto: texto(dato.texto, base.texto),
    tamano: numero(dato.tamano, base.tamano),
    radio: numero(dato.radio, base.radio),
    zoom: numero(dato.zoom, base.zoom),
    intensidad: numero(dato.intensidad, base.intensidad),
    etiqueta: texto(dato.etiqueta, base.etiqueta),
    apertura: numero(dato.apertura, base.apertura),
    /* Lo del 30/10/2026: lo guardado antes no lo trae y sale con lo de partida. */
    estilo: ESTILOS_FLECHA.some((uno) => uno.estilo === dato.estilo)
      ? dato.estilo
      : base.estilo,
    altura: numero(dato.altura, base.altura ?? 0.14),
    carriles: Math.round(numero(dato.carriles, base.carriles ?? 3)),
    alturas: Math.round(numero(dato.alturas, base.alturas ?? 5)),
    colorB: texto(dato.colorB, base.colorB ?? "#EF4444"),
    ...normalizaRelleno(dato),
    ...normalizaCuadricula(dato, base),
  };
}

/**
 * Deja la lista de pizarras guardada lista para usar.
 *
 * Como con los clips: lo que falte se rellena aquí. Un campo nuevo que no se
 * añada a esta función no llega nunca a la pantalla.
 */
export function normalizaEscenas(crudo: unknown): EscenaTel[] {
  if (!Array.isArray(crudo)) return [];

  return crudo
    .map((cruda, indice): EscenaTel | null => {
      if (!cruda || typeof cruda !== "object") return null;

      const dato = cruda as Partial<EscenaTel>;

      const dibujos = Array.isArray(dato.dibujos)
        ? dato.dibujos
            .map((dibujo, posicion) => normalizaDibujo(dibujo, posicion))
            .filter((dibujo): dibujo is DibujoTel => dibujo !== null)
        : [];

      return {
        id: texto(dato.id) || `esc-${indice}`,
        nombre: texto(dato.nombre),
        video: texto(dato.video) || undefined,
        tMs: Math.max(0, numero(dato.tMs, 0)),
        duracionMs: Math.max(500, numero(dato.duracionMs, DURACION_ESCENA_MS)),
        clipId: dato.clipId,
        /* Sin esta línea, reutilizar una pizarra duraría hasta recargar. */
        clipIds: Array.isArray(dato.clipIds)
          ? dato.clipIds.filter(
              (uno): uno is string => typeof uno === "string" && uno.length > 0,
            )
          : undefined,
        congelada: dato.congelada === true,
        pausaMs: Math.max(0, numero(dato.pausaMs, 0)),
        dibujos,
        creadoEn: texto(dato.creadoEn),
      };
    })
    .filter((escena): escena is EscenaTel => escena !== null)
    .sort((a, b) => a.tMs - b.tMs);
}

/* ================================================================== */
/*  CUÁNDO SE VE CADA PIZARRA                                          */
/* ================================================================== */

export function escenaEn(escenas: EscenaTel[], tMs: number): EscenaTel | null {
  let elegida: EscenaTel | null = null;

  for (const escena of escenas) {
    if (tMs >= escena.tMs && tMs <= escena.tMs + escena.duracionMs) {
      /* La que empieza más tarde manda: dos pizarras solapadas se leen mal. */
      if (!elegida || escena.tMs > elegida.tMs) elegida = escena;
    }
  }

  return elegida;
}

/** De 0 a 1 dentro de la ventana de la escena. */
export function progresoEscena(escena: EscenaTel, tMs: number) {
  if (escena.duracionMs <= 0) return 1;

  return Math.min(1, Math.max(0, (tMs - escena.tMs) / escena.duracionMs));
}

/** El nombre que se enseña en la lista cuando el analista no ha puesto uno. */
export function nombreEscena(escena: EscenaTel, indice: number) {
  if (escena.nombre.trim()) return escena.nombre.trim();

  /* El recuento guarda en `texto` el número del rival y la cadena sus cotas:
     una pizarra no se llama «2» ni «8 m / 12 m». */
  const conTexto = escena.dibujos.find(
    (dibujo) =>
      dibujo.texto.trim() && dibujo.tipo !== "recuento" && dibujo.tipo !== "cadena",
  );

  if (conTexto) return conTexto.texto.trim().split("\n")[0].slice(0, 40);

  return `Pizarra ${indice + 1}`;
}

/* ================================================================== */
/*  GEOMETRÍA                                                          */
/* ================================================================== */

function aPx(punto: PuntoTel, medidas: MedidasTel) {
  return { x: punto.x * medidas.ancho, y: punto.y * medidas.alto };
}

type Px = { x: number; y: number };

function distancia(a: Px, b: Px) {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** El punto de control de una curva cuadrática con la comba pedida. */
function control(a: Px, b: Px, curvatura: number): Px {
  const medio = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };

  if (!curvatura) return medio;

  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const largo = Math.hypot(dx, dy) || 1;

  return {
    x: medio.x + (-dy / largo) * largo * curvatura * 0.5,
    y: medio.y + (dx / largo) * largo * curvatura * 0.5,
  };
}

function enCurva(a: Px, c: Px, b: Px, t: number): Px {
  const u = 1 - t;

  return {
    x: u * u * a.x + 2 * u * t * c.x + t * t * b.x,
    y: u * u * a.y + 2 * u * t * c.y + t * t * b.y,
  };
}

/** La envolvente convexa: el bloque que forman los jugadores marcados. */
export function envolvente(puntos: Px[]): Px[] {
  if (puntos.length < 3) return puntos;

  const orden = [...puntos].sort((a, b) => a.x - b.x || a.y - b.y);

  const cruz = (o: Px, a: Px, b: Px) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

  const abajo: Px[] = [];

  for (const punto of orden) {
    while (
      abajo.length >= 2 &&
      cruz(abajo[abajo.length - 2], abajo[abajo.length - 1], punto) <= 0
    ) {
      abajo.pop();
    }

    abajo.push(punto);
  }

  const arriba: Px[] = [];

  for (const punto of [...orden].reverse()) {
    while (
      arriba.length >= 2 &&
      cruz(arriba[arriba.length - 2], arriba[arriba.length - 1], punto) <= 0
    ) {
      arriba.pop();
    }

    arriba.push(punto);
  }

  abajo.pop();
  arriba.pop();

  return [...abajo, ...arriba];
}

function centroide(puntos: Px[]): Px {
  if (puntos.length === 0) return { x: 0, y: 0 };

  const suma = puntos.reduce(
    (total, punto) => ({ x: total.x + punto.x, y: total.y + punto.y }),
    { x: 0, y: 0 },
  );

  return { x: suma.x / puntos.length, y: suma.y / puntos.length };
}

function distanciaASegmento(punto: Px, a: Px, b: Px) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const largo2 = dx * dx + dy * dy;

  if (largo2 === 0) return distancia(punto, a);

  const t = Math.max(
    0,
    Math.min(1, ((punto.x - a.x) * dx + (punto.y - a.y) * dy) / largo2),
  );

  return distancia(punto, { x: a.x + t * dx, y: a.y + t * dy });
}

function dentroDelPoligono(punto: Px, poligono: Px[]) {
  let dentro = false;

  for (let i = 0, j = poligono.length - 1; i < poligono.length; j = i++) {
    const a = poligono[i];
    const b = poligono[j];

    const cruza =
      a.y > punto.y !== b.y > punto.y &&
      punto.x < ((b.x - a.x) * (punto.y - a.y)) / (b.y - a.y || 1e-9) + a.x;

    if (cruza) dentro = !dentro;
  }

  return dentro;
}

/**
 * La homografía que lleva el cuadrado unidad al cuadrilátero pinchado.
 *
 * Es lo que hace que los carriles «se vean en el campo»: con una interpolación
 * bilineal todas las filas saldrían igual de anchas en la imagen, y la del
 * fondo tiene que verse más estrecho que el de delante. Con la homografía las
 * rectas siguen siendo rectas y las distancias encogen con la perspectiva.
 * (`u` va de la esquina 1 a la 2; `v`, de la 1 a la 4.)
 */
function homografia(q: Px[]): (u: number, v: number) => Px {
  const { a, b, c, d, e, f, g, h } = coeficientes(q);

  return (u: number, v: number) => {
    const w = g * u + h * v + 1 || 1e-9;

    return { x: (a * u + b * v + c) / w, y: (d * u + e * v + f) / w };
  };
}

/** El camino de vuelta: de un píxel a su sitio (u, v) en el cuadrilátero. */
function homografiaInversa(q: Px[]): (p: Px) => { u: number; v: number } | null {
  const { a, b, c, d, e, f, g, h } = coeficientes(q);

  return (p: Px) => {
    /* De x·w = a·u + b·v + c (y lo mismo en y), un sistema de dos por dos. */
    const m11 = a - g * p.x;
    const m12 = b - h * p.x;
    const m21 = d - g * p.y;
    const m22 = e - h * p.y;
    const det = m11 * m22 - m12 * m21;

    if (Math.abs(det) < 1e-9) return null;

    const x = p.x - c;
    const y = p.y - f;

    return { u: (x * m22 - m12 * y) / det, v: (m11 * y - x * m21) / det };
  };
}

function coeficientes(q: Px[]) {
  const [p0, p1, p2, p3] = q;

  const sx = p0.x - p1.x + p2.x - p3.x;
  const sy = p0.y - p1.y + p2.y - p3.y;

  let a: number, b: number, c: number, d: number, e: number, f: number;
  let g = 0;
  let h = 0;

  const dx1 = p1.x - p2.x;
  const dx2 = p3.x - p2.x;
  const dy1 = p1.y - p2.y;
  const dy2 = p3.y - p2.y;
  const det = dx1 * dy2 - dx2 * dy1;

  if ((Math.abs(sx) < 1e-9 && Math.abs(sy) < 1e-9) || Math.abs(det) < 1e-9) {
    /* Un paralelogramo (o algo degenerado): basta con la afín. */
    a = p1.x - p0.x;
    b = p3.x - p0.x;
    c = p0.x;
    d = p1.y - p0.y;
    e = p3.y - p0.y;
    f = p0.y;
  } else {
    g = (sx * dy2 - dx2 * sy) / det;
    h = (dx1 * sy - sx * dy1) / det;
    a = p1.x - p0.x + g * p1.x;
    b = p3.x - p0.x + h * p3.x;
    c = p0.x;
    d = p1.y - p0.y + g * p1.y;
    e = p3.y - p0.y + h * p3.y;
    f = p0.y;
  }

  return { a, b, c, d, e, f, g, h };
}

/* ------------------------------------------------ la cuadrícula ---- */

export const MAX_FILAS = 8;
export const MAX_COLUMNAS = 10;

/** Cuánto tapan las casillas si nadie dice otra cosa: se ve el césped debajo. */
export const RELLENO_CASILLAS = 0.35;

/** Lo mínimo entre dos líneas, en fracción del trozo de campo. */
const HUECO_MINIMO = 0.02;

export type EjeCuadricula = "filas" | "columnas";

export function divisionesDe(dibujo: Pick<DibujoTel, "carriles" | "alturas">) {
  const entre = (valor: number, maximo: number) =>
    Math.max(1, Math.min(maximo, Math.round(valor)));

  return {
    filas: entre(dibujo.carriles ?? 3, MAX_FILAS),
    columnas: entre(dibujo.alturas ?? 5, MAX_COLUMNAS),
  };
}

/** Los bordes de las filas o las columnas, con el 0 y el 1 de los extremos. */
function bordesDe(dibujo: DibujoTel, eje: EjeCuadricula): number[] {
  const cuantas = divisionesDe(dibujo)[eje];
  const cortes = eje === "filas" ? dibujo.cortesFilas : dibujo.cortesColumnas;

  if (cortes && cortes.length === cuantas - 1) return [0, ...cortes, 1];

  return Array.from({ length: cuantas + 1 }, (_, i) => i / cuantas);
}

/** Las casillas rellenas; en un dibujo de antes, las filas alternas que pintaba. */
export function casillasDe(dibujo: DibujoTel): CasillaTel[] {
  if (dibujo.casillas) return dibujo.casillas;
  if (!dibujo.relleno) return [];

  const { filas, columnas } = divisionesDe(dibujo);
  const alternas: CasillaTel[] = [];

  for (let f = 0; f < filas; f += 2) {
    for (let c = 0; c < columnas; c += 1) alternas.push({ f, c, color: dibujo.color });
  }

  return alternas;
}

/**
 * Pasa un dibujo de antes a cuadrícula sin que cambie de aspecto: sus filas
 * alternas quedan como casillas, con el relleno suave que tenían.
 */
export function conCasillas(dibujo: DibujoTel): DibujoTel {
  if (dibujo.casillas) return dibujo;

  return {
    ...dibujo,
    casillas: casillasDe(dibujo),
    rellenoCasillas: dibujo.relleno ? 0.16 : RELLENO_CASILLAS,
    colorLineas: dibujo.colorLineas ?? dibujo.color,
  };
}

/** Rellena una casilla con el color, o la vacía si ya estaba rellena. */
export function alternaCasilla(
  dibujo: DibujoTel,
  f: number,
  c: number,
  color: string,
): DibujoTel {
  const base = conCasillas(dibujo);
  const resto = (base.casillas ?? []).filter((una) => una.f !== f || una.c !== c);
  const estaba = resto.length !== (base.casillas ?? []).length;

  return { ...base, casillas: estaba ? resto : [...resto, { f, c, color }] };
}

export function vaciaCasillas(dibujo: DibujoTel): DibujoTel {
  return { ...conCasillas(dibujo), casillas: [] };
}

/** Las líneas interiores, otra vez a partes iguales. */
export function igualaDivisiones(dibujo: DibujoTel): DibujoTel {
  return { ...dibujo, cortesFilas: undefined, cortesColumnas: undefined };
}

/**
 * Pone o quita filas o columnas por el final.
 *
 * Con las líneas movidas a mano no se pierde lo ajustado: la nueva parte en
 * dos la última banda, y al quitar se va la última línea.
 */
export function cambiaDivisiones(
  dibujo: DibujoTel,
  eje: EjeCuadricula,
  cuantas: number,
): DibujoTel {
  const deFilas = eje === "filas";
  const total = Math.max(1, Math.min(deFilas ? MAX_FILAS : MAX_COLUMNAS, cuantas));
  const antes = deFilas ? dibujo.cortesFilas : dibujo.cortesColumnas;

  let cortes = antes ? [...antes] : undefined;

  while (cortes && cortes.length > total - 1) cortes.pop();

  while (cortes && cortes.length < total - 1) {
    const ultimo = cortes[cortes.length - 1] ?? 0;

    if (1 - ultimo < HUECO_MINIMO * 2) cortes = undefined;
    else cortes.push((ultimo + 1) / 2);
  }

  if (cortes && cortes.length === 0) cortes = undefined;

  return {
    ...dibujo,
    ...(deFilas
      ? { carriles: total, cortesFilas: cortes }
      : { alturas: total, cortesColumnas: cortes }),
    casillas: dibujo.casillas?.filter((una) => (deFilas ? una.f : una.c) < total),
  };
}

export type SitioCuadricula = {
  casilla: { f: number; c: number };
  /** La línea interior que se está agarrando, si hay alguna al alcance. */
  linea: { eje: EjeCuadricula; indice: number } | null;
};

/**
 * Qué hay de la cuadrícula bajo un punto: su casilla y, si cae cerca, la línea.
 *
 * El alcance de la línea nunca pasa de un cuarto de la casilla: las del fondo
 * son muy bajas en la imagen y, si no, no habría forma de rellenarlas.
 */
export function sitioCuadricula(
  dibujo: DibujoTel,
  punto: PuntoTel,
  medidas: MedidasTel,
  alcance: number,
): SitioCuadricula | null {
  if (dibujo.puntos.length < 4) return null;

  const q = dibujo.puntos.slice(0, 4).map((uno) => aPx(uno, medidas));
  const p = aPx(punto, medidas);

  if (!dentroDelPoligono(p, q)) return null;

  const uv = homografiaInversa(q)(p);

  if (!uv) return null;

  const lleva = homografia(q);
  const filas = bordesDe(dibujo, "filas");
  const columnas = bordesDe(dibujo, "columnas");

  const hueco = (bordes: number[], valor: number) => {
    const i = bordes.findIndex((borde, k) => k > 0 && valor < borde);

    return i < 0 ? bordes.length - 2 : i - 1;
  };

  const casilla = { f: hueco(filas, uv.v), c: hueco(columnas, uv.u) };

  let linea: SitioCuadricula["linea"] = null;
  let mejor = Infinity;

  const mira = (eje: EjeCuadricula, bordes: number[], i: number) => {
    const aLinea = (t: number) =>
      eje === "filas"
        ? distanciaASegmento(p, lleva(0, t), lleva(1, t))
        : distanciaASegmento(p, lleva(t, 0), lleva(t, 1));

    const lados = [aLinea(bordes[i]), aLinea(bordes[i + 1])];
    const tope = Math.min(alcance, (lados[0] + lados[1]) / 4);

    lados.forEach((lejos, lado) => {
      const borde = i + lado;

      /* Los de fuera no se arrastran: para eso están las esquinas. */
      if (borde === 0 || borde === bordes.length - 1) return;

      if (lejos <= tope && lejos < mejor) {
        mejor = lejos;
        linea = { eje, indice: borde - 1 };
      }
    });
  };

  mira("filas", filas, casilla.f);
  mira("columnas", columnas, casilla.c);

  return { casilla, linea };
}

/** Lleva una línea interior a donde está el puntero, sin cruzar a las vecinas. */
export function mueveLinea(
  dibujo: DibujoTel,
  eje: EjeCuadricula,
  indice: number,
  punto: PuntoTel,
  medidas: MedidasTel,
): DibujoTel {
  const q = dibujo.puntos.slice(0, 4).map((uno) => aPx(uno, medidas));
  const uv = homografiaInversa(q)(aPx(punto, medidas));

  if (!uv) return dibujo;

  const bordes = bordesDe(dibujo, eje);
  const minimo = bordes[indice] + HUECO_MINIMO;
  const maximo = bordes[indice + 2] - HUECO_MINIMO;

  if (minimo >= maximo) return dibujo;

  const cortes = bordes.slice(1, -1);

  cortes[indice] = Math.min(maximo, Math.max(minimo, eje === "filas" ? uv.v : uv.u));

  return { ...dibujo, [eje === "filas" ? "cortesFilas" : "cortesColumnas"]: cortes };
}

/**
 * Cuánto encoge algo con la distancia, según lo alto que está en la imagen.
 *
 * La cámara de un partido está en la grada mirando hacia abajo: lo de arriba
 * de la imagen es lo lejano. Una regla lineal no es la perspectiva exacta,
 * pero sin calibrar la cámara es la que no engaña al ojo, y es la que usan las
 * flechas «en el suelo» de la televisión.
 */
function perspectiva(y: number, alto: number) {
  return 0.35 + 0.95 * Math.min(1.1, Math.max(0, y / (alto || 1)));
}

/** Las cuatro esquinas del muro: la base en el césped y la arista de arriba. */
function muroDe(dibujo: DibujoTel, medidas: MedidasTel, crece = 1) {
  const [a, b] = dibujo.puntos.map((punto) => aPx(punto, medidas));

  const altura = (dibujo.altura ?? 0.14) * medidas.alto * crece;

  const arribaA = { x: a.x, y: a.y - altura * perspectiva(a.y, medidas.alto) };
  const arribaB = b
    ? { x: b.x, y: b.y - altura * perspectiva(b.y, medidas.alto) }
    : arribaA;

  return { a, b: b ?? a, arribaA, arribaB };
}

/* ================================================================== */
/*  TOCAR LO PINTADO                                                   */
/* ================================================================== */

/**
 * Si un punto de la pantalla cae sobre un dibujo.
 *
 * El margen es generoso a propósito: se está señalando con el ratón encima de
 * un vídeo en movimiento, no colocando vectores en un editor.
 */
export function tocaDibujo(
  dibujo: DibujoTel,
  punto: PuntoTel,
  medidas: MedidasTel,
): boolean {
  const escala = medidas.ancho / REFERENCIA;
  const cerca = Math.max(10, dibujo.grosor * escala * 2.2);
  const p = aPx(punto, medidas);
  const puntos = dibujo.puntos.map((uno) => aPx(uno, medidas));

  const [a, b] = puntos;

  switch (dibujo.tipo) {
    case "foco":
    case "elipse":
    case "rect":
    case "pausa":
    case "difumina": {
      if (!b) return distancia(p, a) <= cerca;

      const x0 = Math.min(a.x, b.x);
      const x1 = Math.max(a.x, b.x);
      const y0 = Math.min(a.y, b.y);
      const y1 = Math.max(a.y, b.y);

      if (dibujo.tipo === "foco" || dibujo.tipo === "elipse") {
        const cx = (a.x + b.x) / 2;
        const cy = (a.y + b.y) / 2;
        const rx = Math.max(4, (x1 - x0) / 2);
        const ry = Math.max(4, (y1 - y0) / 2);

        return ((p.x - cx) / rx) ** 2 + ((p.y - cy) / ry) ** 2 <= 1.15;
      }

      return p.x >= x0 - cerca && p.x <= x1 + cerca && p.y >= y0 - cerca && p.y <= y1 + cerca;
    }

    case "anillo":
    case "lupa": {
      const radio = dibujo.radio * medidas.ancho;

      return Math.abs(distancia(p, a) - radio) <= cerca * 1.6 || distancia(p, a) <= radio;
    }

    case "mover": {
      const radio = dibujo.radio * medidas.ancho;

      if (distancia(p, a) <= radio) return true;
      if (b && distancia(p, b) <= radio) return true;

      return b ? distanciaASegmento(p, a, b) <= cerca : false;
    }

    case "numero": {
      return distancia(p, a) <= Math.max(9, dibujo.radio * medidas.ancho) + 6;
    }

    case "pasillo": {
      if (!b) return distancia(p, a) <= cerca;

      /* La cinta se abre, así que se coge por su ancho, no por el eje. */
      return distanciaASegmento(p, a, b) <= Math.max(6, dibujo.radio * medidas.ancho) + cerca;
    }

    case "cono": {
      if (!b) return distancia(p, a) <= cerca;

      const alcance = distancia(a, b);

      if (distancia(p, a) > alcance + cerca) return false;

      let giro = Math.atan2(p.y - a.y, p.x - a.x) - Math.atan2(b.y - a.y, b.x - a.x);

      /* El ángulo, traído al intervalo de -π a π: sin esto, un cono apuntando
         hacia la izquierda no se podía coger por su mitad de arriba. */
      while (giro > Math.PI) giro -= Math.PI * 2;
      while (giro < -Math.PI) giro += Math.PI * 2;

      return Math.abs(giro) <= medioAngulo(dibujo.apertura) + 0.12;
    }

    case "texto": {
      const alto = dibujo.tamano * escala * 1.9;
      const ancho = Math.max(60, dibujo.texto.length * dibujo.tamano * escala * 0.42);

      return (
        p.x >= a.x - 12 && p.x <= a.x + ancho + 12 && p.y >= a.y - alto && p.y <= a.y + alto
      );
    }

    case "zona":
    case "triangulo":
    case "rejilla":
    case "seleccion": {
      if (puntos.length < 3) {
        return puntos.some((uno) => distancia(p, uno) <= cerca * 2);
      }

      const forma = dibujo.tipo === "seleccion" ? envolvente(puntos) : puntos;

      if (dentroDelPoligono(p, forma)) return true;

      return forma.some((uno, indice) =>
        distanciaASegmento(p, uno, forma[(indice + 1) % forma.length]) <= cerca,
      );
    }

    case "libre":
      return puntos.some(
        (uno, indice) =>
          indice > 0 && distanciaASegmento(p, puntos[indice - 1], uno) <= cerca,
      );

    case "fluor": {
      /* Es ancho de verdad: se coge por todo lo que pinta, no por su eje. */
      const ancho = Math.max(cerca, dibujo.grosor * escala * 1.8);

      return puntos.some(
        (uno, indice) =>
          indice > 0 && distanciaASegmento(p, puntos[indice - 1], uno) <= ancho,
      );
    }

    case "cadena": {
      const aro = Math.max(10, dibujo.radio * medidas.ancho);

      if (puntos.some((uno) => distancia(p, uno) <= aro)) return true;

      /* Con el área rellena, también se coge por dentro. */
      if (
        puntos.length >= 3 &&
        modoRellenoDe(dibujo) !== "borde" &&
        dentroDelPoligono(p, envolvente(puntos))
      ) {
        return true;
      }

      return puntos.some(
        (uno, indice) =>
          indice > 0 && distanciaASegmento(p, puntos[indice - 1], uno) <= cerca,
      );
    }

    case "muro": {
      if (!b) return distancia(p, a) <= cerca;

      const muro = muroDe(dibujo, medidas);
      const forma = [muro.a, muro.b, muro.arribaB, muro.arribaA];

      return dentroDelPoligono(p, forma) || distanciaASegmento(p, muro.a, muro.b) <= cerca;
    }

    case "haz": {
      const rx = Math.max(10, dibujo.radio * medidas.ancho);

      /* El aro de los pies, no el chorro de luz: el chorro cruza media imagen
         y se comería los clics de todo lo que tiene detrás. */
      return ((p.x - a.x) / rx) ** 2 + ((p.y - a.y) / (rx * 0.42)) ** 2 <= 1.6;
    }

    case "llamada":
    case "chapa": {
      if (!b) return distancia(p, a) <= cerca * 2;

      const t = dibujo.tamano * escala;
      const largo = (dibujo.texto.length + dibujo.etiqueta.length + 4) * t * 0.5;
      const alto = t * 1.9 * Math.max(1, dibujo.texto.split("\n").length);

      const enChapa =
        Math.abs(p.x - b.x) <= Math.max(60, largo / 2 + 10) &&
        (dibujo.tipo === "chapa"
          ? p.y >= b.y - alto - 6 && p.y <= b.y + 6
          : Math.abs(p.y - b.y) <= alto / 2 + 8);

      return enChapa || distanciaASegmento(p, a, b) <= cerca || distancia(p, a) <= cerca * 1.5;
    }

    case "recuento": {
      const t = dibujo.tamano * escala;

      return Math.abs(p.x - a.x) <= t * 3 && Math.abs(p.y - a.y) <= t * 1.1;
    }

    default: {
      if (!b) return distancia(p, a) <= cerca;

      if (dibujo.curvatura) {
        const c = control(a, b, dibujo.curvatura);

        for (let paso = 0; paso <= 20; paso += 1) {
          if (distancia(p, enCurva(a, c, b, paso / 20)) <= cerca) return true;
        }

        return false;
      }

      return distanciaASegmento(p, a, b) <= cerca;
    }
  }
}

/** El dibujo de más arriba que hay bajo el cursor, o `null`. */
export function dibujoEn(
  escena: EscenaTel,
  punto: PuntoTel,
  medidas: MedidasTel,
): DibujoTel | null {
  for (let i = escena.dibujos.length - 1; i >= 0; i -= 1) {
    if (tocaDibujo(escena.dibujos[i], punto, medidas)) return escena.dibujos[i];
  }

  return null;
}

/** Mueve un dibujo entero. */
export function mueveDibujo(
  dibujo: DibujoTel,
  dx: number,
  dy: number,
): DibujoTel {
  return {
    ...dibujo,
    puntos: dibujo.puntos.map((punto) => ({ x: punto.x + dx, y: punto.y + dy })),
  };
}

/** El tirador (vértice) que se está agarrando, o -1. */
export function tiradorEn(
  dibujo: DibujoTel,
  punto: PuntoTel,
  medidas: MedidasTel,
): number {
  const p = aPx(punto, medidas);

  return dibujo.puntos.findIndex((uno) => distancia(p, aPx(uno, medidas)) <= 14);
}

/* ================================================================== */
/*  PINTAR                                                             */
/* ================================================================== */

/**
 * Un lienzo auxiliar que se reaprovecha entre fotogramas.
 *
 * El foco y los recortes necesitan componer aparte (`destination-out` sobre
 * una capa propia). Crear un `<canvas>` sesenta veces por segundo es la forma
 * más rápida de que el navegador se atragante: se guarda uno y se redimensiona
 * sólo cuando cambia el tamaño.
 */
const auxiliares = new Map<string, HTMLCanvasElement>();

function lienzoAuxiliar(clave: string, ancho: number, alto: number) {
  let lienzo = auxiliares.get(clave);

  if (!lienzo) {
    lienzo = document.createElement("canvas");
    auxiliares.set(clave, lienzo);
  }

  const w = Math.max(1, Math.round(ancho));
  const h = Math.max(1, Math.round(alto));

  if (lienzo.width !== w || lienzo.height !== h) {
    lienzo.width = w;
    lienzo.height = h;
  }

  const ctx = lienzo.getContext("2d");

  if (ctx) ctx.clearRect(0, 0, lienzo.width, lienzo.height);

  return { lienzo, ctx };
}

/** El color con la transparencia pedida, sea `#rgb`, `#rrggbb` o lo que sea. */
function conAlfa(color: string, alfa: number) {
  const limpio = color.trim();

  if (limpio.startsWith("#")) {
    const hex =
      limpio.length === 4
        ? limpio
            .slice(1)
            .split("")
            .map((letra) => letra + letra)
            .join("")
        : limpio.slice(1, 7);

    const valor = Number.parseInt(hex, 16);

    if (Number.isFinite(valor)) {
      const r = (valor >> 16) & 255;
      const g = (valor >> 8) & 255;
      const b = valor & 255;

      return `rgba(${r}, ${g}, ${b}, ${alfa})`;
    }
  }

  return limpio;
}

type Contexto = {
  ctx: CanvasRenderingContext2D;
  medidas: MedidasTel;
  escala: number;
  /** De dónde salen los píxeles del vídeo para el foco, la lupa y el recorte. */
  imagen: CanvasImageSource | null;
  imagenAncho: number;
  imagenAlto: number;
  progreso: number;
  /** La familia de letra de las chapas, tal y como la quiere `ctx.font`. */
  familia: string;
};

/**
 * El truco que hace que un dibujo se lea sobre cualquier césped.
 *
 * Todo trazo se pinta dos veces: primero un contorno oscuro y ancho, y encima
 * el color. Sin él, una flecha amarilla sobre publicidad amarilla desaparece,
 * y es exactamente lo que separa una telestración de televisión de un garabato
 * en Paint.
 */
function trazaConContorno(
  entorno: Contexto,
  camino: () => void,
  color: string,
  grosor: number,
  discontinua: boolean,
  patron?: number[],
) {
  const { ctx } = entorno;

  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  ctx.save();
  ctx.setLineDash(discontinua ? (patron ?? [grosor * 2.2, grosor * 1.8]) : []);
  ctx.strokeStyle = "rgba(0, 0, 0, 0.45)";
  ctx.lineWidth = grosor + Math.max(2, grosor * 0.55);
  camino();
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.setLineDash(discontinua ? (patron ?? [grosor * 2.2, grosor * 1.8]) : []);
  ctx.strokeStyle = color;
  ctx.lineWidth = grosor;
  ctx.shadowColor = conAlfa(color, 0.55);
  ctx.shadowBlur = grosor * 1.6;
  camino();
  ctx.stroke();
  ctx.restore();
}

/** La punta de una flecha, orientada por su tangente. */
function pintaPunta(
  entorno: Contexto,
  extremo: Px,
  desde: Px,
  color: string,
  grosor: number,
) {
  const { ctx } = entorno;

  const angulo = Math.atan2(extremo.y - desde.y, extremo.x - desde.x);
  const largo = grosor * 3.4;
  const ancho = grosor * 2.2;

  const dibuja = () => {
    ctx.beginPath();
    ctx.moveTo(extremo.x, extremo.y);
    ctx.lineTo(
      extremo.x - Math.cos(angulo - 0.42) * largo,
      extremo.y - Math.sin(angulo - 0.42) * largo,
    );
    ctx.lineTo(
      extremo.x - Math.cos(angulo) * largo * 0.72,
      extremo.y - Math.sin(angulo) * largo * 0.72,
    );
    ctx.lineTo(
      extremo.x - Math.cos(angulo + 0.42) * largo,
      extremo.y - Math.sin(angulo + 0.42) * largo,
    );
    ctx.closePath();
  };

  ctx.save();
  ctx.strokeStyle = "rgba(0, 0, 0, 0.45)";
  ctx.lineWidth = Math.max(2, grosor * 0.55);
  ctx.lineJoin = "round";
  dibuja();
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.shadowColor = conAlfa(color, 0.55);
  ctx.shadowBlur = grosor * 1.4;
  dibuja();
  ctx.fill();
  ctx.restore();

  void ancho;
}

/**
 * Una chapa de texto con el aire de las portadas del club.
 *
 * Papel oscuro translúcido, filete de color a la izquierda y la condensada del
 * `INDIVIDUAL.pptx`. Devuelve el ancho, que es lo que necesita el que la pinta
 * para colocar la línea guía.
 */
function pintaChapa(
  entorno: Contexto,
  x: number,
  y: number,
  lineas: string[],
  color: string,
  tamano: number,
  anclaje: "izquierda" | "centro" = "izquierda",
) {
  const { ctx } = entorno;

  ctx.save();
  ctx.font = `600 ${tamano}px ${entorno.familia}`;
  ctx.textBaseline = "middle";

  const anchos = lineas.map((linea) => ctx.measureText(linea).width);
  const anchoTexto = Math.max(...anchos, 10);

  const relleno = tamano * 0.55;
  const altoLinea = tamano * 1.22;
  const alto = altoLinea * lineas.length + relleno * 1.1;
  const ancho = anchoTexto + relleno * 2.4;

  const x0 = anclaje === "centro" ? x - ancho / 2 : x;
  const y0 = y - alto / 2;

  const radio = Math.min(alto / 2, tamano * 0.42);

  ctx.beginPath();
  ctx.roundRect(x0, y0, ancho, alto, radio);
  ctx.fillStyle = "rgba(8, 11, 15, 0.86)";
  ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
  ctx.shadowBlur = tamano * 0.6;
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.strokeStyle = conAlfa(color, 0.5);
  ctx.lineWidth = Math.max(1, tamano * 0.045);
  ctx.stroke();

  /* El filete de color, recortado por la misma esquina redondeada. */
  ctx.save();
  ctx.clip();
  ctx.fillStyle = color;
  ctx.fillRect(x0, y0, Math.max(3, tamano * 0.16), alto);
  ctx.restore();

  ctx.fillStyle = "#FFFFFF";
  ctx.textAlign = "left";

  lineas.forEach((linea, indice) => {
    ctx.fillText(
      linea,
      x0 + relleno * 1.5,
      y0 + relleno * 0.55 + altoLinea * (indice + 0.5),
    );
  });

  ctx.restore();

  return { ancho, alto, x0, y0 };
}

/* ------------------------------------- el relleno de las zonas ---- */

/** Las formas que encierran un área y comparten el «Relleno de zonas». */
export function esZona(tipo: TipoDibujo) {
  return (
    tipo === "zona" ||
    tipo === "rect" ||
    tipo === "elipse" ||
    tipo === "rejilla" ||
    tipo === "seleccion" ||
    tipo === "triangulo" ||
    tipo === "cadena"
  );
}

/**
 * Cómo se rellena un dibujo. Los de antes del 02/01/2027 no lo traen y se
 * quedan como estaban: sombra, o sólo el borde si tenían el relleno apagado.
 */
export function modoRellenoDe(dibujo: DibujoTel): ModoRelleno {
  if (dibujo.modoRelleno) return dibujo.modoRelleno;
  if (dibujo.tipo === "cadena") return "borde";
  if (dibujo.tipo === "rejilla") return "sombra";

  return dibujo.relleno ? "sombra" : "borde";
}

/** Cuánto tapa; sin elegir, lo propio de cada relleno y de cada forma. */
export function opacidadRellenoDe(dibujo: DibujoTel): number {
  if (dibujo.opacidadRelleno !== undefined) return dibujo.opacidadRelleno;

  const modo = modoRellenoDe(dibujo);

  if (modo === "foco") return 0.66;
  if (modo === "rayado") return 0.65;

  switch (dibujo.tipo) {
    case "rejilla":
      return dibujo.casillas ? (dibujo.rellenoCasillas ?? RELLENO_CASILLAS) : 0.16;
    case "zona":
      return 0.22;
    case "rect":
      return 0.2;
    case "elipse":
      return 0.18;
    default:
      return 0.16;
  }
}

/** Con «Borde» el contorno es lo único que hay: no se puede quitar. */
function conBorde(dibujo: DibujoTel) {
  return !dibujo.sinBorde || modoRellenoDe(dibujo) === "borde";
}

/** Un trozo que se rellena: su camino, lo que ocupa y su color. */
type Area = {
  traza: (ctx: CanvasRenderingContext2D) => void;
  caja: { x0: number; y0: number; x1: number; y1: number };
  color: string;
};

function areaDePuntos(puntos: Px[], color: string): Area {
  const xs = puntos.map((punto) => punto.x);
  const ys = puntos.map((punto) => punto.y);

  return {
    traza: (ctx) => {
      ctx.beginPath();
      ctx.moveTo(puntos[0].x, puntos[0].y);
      puntos.slice(1).forEach((punto) => ctx.lineTo(punto.x, punto.y));
      ctx.closePath();
    },
    caja: { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) },
    color,
  };
}

/** Lo que encierra un dibujo: una forma, o una por casilla en la cuadrícula. */
function areasDe(entorno: Contexto, dibujo: DibujoTel): Area[] {
  const { medidas, escala, progreso } = entorno;
  const { color } = dibujo;
  const puntos = dibujo.puntos.map((punto) => aPx(punto, medidas));

  switch (dibujo.tipo) {
    case "zona":
      return puntos.length >= 3 ? [areaDePuntos(puntos, color)] : [];

    case "triangulo":
      return puntos.length >= 3 ? [areaDePuntos(puntos.slice(0, 3), color)] : [];

    case "seleccion":
      return puntos.length >= 3 ? [areaDePuntos(envolvente(puntos), color)] : [];

    case "cadena": {
      const unidos = recorridoCadena(dibujo, puntos, progreso);

      return unidos.length >= 3 ? [areaDePuntos(envolvente(unidos), color)] : [];
    }

    case "rect":
    case "elipse": {
      const [a, b] = puntos;

      if (!b) return [];

      const caja = {
        x0: Math.min(a.x, b.x),
        y0: Math.min(a.y, b.y),
        x1: Math.max(a.x, b.x),
        y1: Math.max(a.y, b.y),
      };
      const ancho = caja.x1 - caja.x0;
      const alto = caja.y1 - caja.y0;

      const traza = (ctx: CanvasRenderingContext2D) => {
        ctx.beginPath();

        if (dibujo.tipo === "rect") {
          ctx.roundRect(caja.x0, caja.y0, ancho, alto, Math.min(10 * escala, ancho / 2, alto / 2));
        } else {
          ctx.ellipse(
            caja.x0 + ancho / 2,
            caja.y0 + alto / 2,
            Math.max(2, ancho / 2),
            Math.max(2, alto / 2),
            0,
            0,
            Math.PI * 2,
          );
        }
      };

      return [{ traza, caja, color }];
    }

    case "rejilla": {
      if (puntos.length < 4) return [];

      const lleva = homografia(puntos.slice(0, 4));
      const filas = bordesDe(dibujo, "filas");
      const columnas = bordesDe(dibujo, "columnas");

      return casillasDe(dibujo)
        .filter(({ f, c }) => f + 1 < filas.length && c + 1 < columnas.length)
        .map((una) =>
          areaDePuntos(
            [
              lleva(columnas[una.c], filas[una.f]),
              lleva(columnas[una.c + 1], filas[una.f]),
              lleva(columnas[una.c + 1], filas[una.f + 1]),
              lleva(columnas[una.c], filas[una.f + 1]),
            ],
            una.color,
          ),
        );
    }

    default:
      return [];
  }
}

/**
 * La sombra o el rayado de un dibujo.
 *
 * El borde lo pinta cada forma con su trazo, y el foco va antes que todas las
 * formas, en la misma capa que los focos de jugador (`pintaFocos`).
 */
function pintaRelleno(entorno: Contexto, dibujo: DibujoTel) {
  const modo = modoRellenoDe(dibujo);

  if (modo === "borde" || modo === "foco") return;

  const { ctx, medidas, escala } = entorno;
  const alfa = opacidadRellenoDe(dibujo);

  for (const { traza, caja, color } of areasDe(entorno, dibujo)) {
    ctx.save();
    traza(ctx);

    if (modo === "sombra") {
      ctx.fillStyle = conAlfa(color, alfa);
      ctx.fill();
      ctx.restore();
      continue;
    }

    /* Un velo muy suave debajo une las rayas en una sola zona. */
    ctx.fillStyle = conAlfa(color, alfa * 0.18);
    ctx.fill();
    ctx.clip();

    /* Ancladas a la imagen y no a la zona: entre dos casillas pegadas las
       rayas siguen sin escalón. */
    const paso = Math.max(7, 15 * escala);
    const x0 = Math.max(0, caja.x0);
    const y0 = Math.max(0, caja.y0);
    const x1 = Math.min(medidas.ancho, caja.x1);
    const y1 = Math.min(medidas.alto, caja.y1);

    ctx.beginPath();

    for (let suma = Math.floor((x0 + y0) / paso) * paso; suma <= x1 + y1 + paso; suma += paso) {
      ctx.moveTo(suma - y0, y0);
      ctx.lineTo(suma - y1, y1);
    }

    ctx.setLineDash([]);
    ctx.lineCap = "butt";
    ctx.strokeStyle = conAlfa(color, alfa);
    ctx.lineWidth = paso * 0.36;
    ctx.stroke();
    ctx.restore();
  }
}

/* ------------------------------------------------------ el foco ---- */

/**
 * Apaga el partido menos a quien importa.
 *
 * Todos los focos de la escena se resuelven en **una sola capa**: dos focos
 * pintados uno detrás de otro dejarían el segundo velo encima del primer
 * agujero y el primer jugador se vería a media luz. Por lo mismo entran aquí
 * las zonas con relleno «Foco».
 */
function pintaFocos(entorno: Contexto, focos: DibujoTel[], zonas: DibujoTel[]) {
  /* Una cuadrícula sin casillas rellenas no ilumina nada: no apaga el resto. */
  const iluminadas = zonas
    .map((zona) => ({ zona, areas: areasDe(entorno, zona) }))
    .filter(({ areas }) => areas.length > 0);

  if (focos.length === 0 && iluminadas.length === 0) return;

  const { ctx, medidas } = entorno;

  const intensidad = Math.min(
    0.9,
    Math.max(
      ...focos.map((foco) => foco.intensidad),
      ...iluminadas.map(({ zona }) => opacidadRellenoDe(zona)),
    ),
  );

  const { lienzo, ctx: capa } = lienzoAuxiliar("foco", medidas.ancho, medidas.alto);

  if (!capa) return;

  capa.fillStyle = `rgba(4, 7, 11, ${intensidad})`;
  capa.fillRect(0, 0, medidas.ancho, medidas.alto);

  capa.globalCompositeOperation = "destination-out";

  for (const foco of focos) {
    const [a, b] = foco.puntos.map((punto) => aPx(punto, medidas));

    const centro = b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : a;

    const rx = b ? Math.max(12, Math.abs(b.x - a.x) / 2) : foco.radio * medidas.ancho;
    const ry = b ? Math.max(12, Math.abs(b.y - a.y) / 2) : foco.radio * medidas.ancho;

    capa.save();
    capa.translate(centro.x, centro.y);
    capa.scale(rx, ry);

    const degradado = capa.createRadialGradient(0, 0, 0, 0, 0, 1);

    degradado.addColorStop(0, "rgba(0, 0, 0, 1)");
    degradado.addColorStop(0.62, "rgba(0, 0, 0, 1)");
    degradado.addColorStop(1, "rgba(0, 0, 0, 0)");

    capa.fillStyle = degradado;
    capa.beginPath();
    capa.arc(0, 0, 1, 0, Math.PI * 2);
    capa.fill();
    capa.restore();
  }

  capa.fillStyle = "#000000";

  for (const { areas } of iluminadas) {
    for (const { traza } of areas) {
      traza(capa);
      capa.fill();
    }
  }

  capa.globalCompositeOperation = "source-over";

  ctx.drawImage(lienzo, 0, 0);

  /* El aro fino que remata el foco: sin él, el borde difuso no se lee. */
  for (const foco of focos) {
    if (!foco.relleno) continue;

    const [a, b] = foco.puntos.map((punto) => aPx(punto, medidas));

    const centro = b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : a;

    const rx = b ? Math.max(12, Math.abs(b.x - a.x) / 2) : foco.radio * medidas.ancho;
    const ry = b ? Math.max(12, Math.abs(b.y - a.y) / 2) : foco.radio * medidas.ancho;

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(centro.x, centro.y, rx * 0.72, ry * 0.72, 0, 0, Math.PI * 2);
    ctx.strokeStyle = conAlfa(foco.color, 0.55);
    ctx.lineWidth = Math.max(1.5, foco.grosor * entorno.escala * 0.4);
    ctx.stroke();
    ctx.restore();
  }
}

/* --------------------------------------------------- el anillo ---- */

function pintaAnillo(entorno: Contexto, dibujo: DibujoTel) {
  const { ctx, medidas, escala } = entorno;

  const centro = aPx(dibujo.puntos[0], medidas);
  const rx = Math.max(10, dibujo.radio * medidas.ancho);
  const ry = rx * 0.42;
  const grosor = Math.max(2, dibujo.grosor * escala);

  ctx.save();
  ctx.globalAlpha = dibujo.opacidad;

  /* La sombra en el suelo: lo que hace que el aro parezca apoyado. */
  const suelo = ctx.createRadialGradient(centro.x, centro.y, 0, centro.x, centro.y, rx);

  /* Sin borde la mancha es lo único que marca al jugador: más cargada. */
  suelo.addColorStop(0, conAlfa(dibujo.color, dibujo.sinBorde ? 0.7 : 0.28));
  suelo.addColorStop(1, conAlfa(dibujo.color, 0));

  ctx.save();
  ctx.translate(centro.x, centro.y);
  ctx.scale(1, 0.42);
  ctx.translate(-centro.x, -centro.y);
  ctx.fillStyle = suelo;
  ctx.beginPath();
  ctx.arc(centro.x, centro.y, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (!dibujo.sinBorde) {
    const arco = ctx.createLinearGradient(0, centro.y - ry, 0, centro.y + ry);

    arco.addColorStop(0, conAlfa(dibujo.color, 0.35));
    arco.addColorStop(1, dibujo.color);

    ctx.beginPath();
    ctx.ellipse(centro.x, centro.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(0, 0, 0, 0.4)";
    ctx.lineWidth = grosor + 3;
    ctx.stroke();

    ctx.strokeStyle = arco;
    ctx.lineWidth = grosor;
    ctx.shadowColor = conAlfa(dibujo.color, 0.7);
    ctx.shadowBlur = grosor * 3;
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.beginPath();
    ctx.ellipse(centro.x, centro.y, rx * 1.16, ry * 1.16, 0, 0, Math.PI * 2);
    ctx.strokeStyle = conAlfa(dibujo.color, 0.3);
    ctx.lineWidth = Math.max(1, grosor * 0.4);
    ctx.stroke();
  }

  ctx.restore();

  if (dibujo.etiqueta.trim() || dibujo.texto.trim()) {
    const alto = rx * 1.5;

    ctx.save();
    ctx.globalAlpha = dibujo.opacidad;
    ctx.beginPath();
    ctx.moveTo(centro.x, centro.y - ry);
    ctx.lineTo(centro.x, centro.y - alto);
    ctx.strokeStyle = conAlfa(dibujo.color, 0.8);
    ctx.lineWidth = Math.max(1.5, grosor * 0.4);
    ctx.stroke();
    ctx.restore();

    const lineas = [dibujo.etiqueta.trim(), dibujo.texto.trim()].filter(Boolean);

    ctx.save();
    ctx.globalAlpha = dibujo.opacidad;
    pintaChapa(
      entorno,
      centro.x,
      centro.y - alto - dibujo.tamano * escala * 0.7,
      lineas,
      dibujo.color,
      dibujo.tamano * escala,
      "centro",
    );
    ctx.restore();
  }
}

/* ------------------------------------------- mover a un jugador ---- */

/**
 * El recorte del jugador, con los bordes difuminados.
 *
 * Se recorta del fotograma congelado y se le aplica una máscara redonda con
 * `destination-in`: sin ella se vería el cuadrado del recorte —el césped de al
 * lado pegado sobre el césped—, que es lo que delata a los montajes malos.
 */
function recorta(
  entorno: Contexto,
  centro: Px,
  radio: number,
): HTMLCanvasElement | null {
  const { imagen, imagenAncho, imagenAlto, medidas } = entorno;

  if (!imagen || !imagenAncho || !imagenAlto) return null;

  const lado = Math.max(8, radio * 2);

  const { lienzo, ctx: capa } = lienzoAuxiliar("recorte", lado, lado * 1.55);

  if (!capa) return null;

  /* Del centro para arriba hay cuerpo; para abajo, poco más que los pies. */
  const alto = lienzo.height;
  const arriba = alto * 0.72;

  const escalaX = imagenAncho / medidas.ancho;
  const escalaY = imagenAlto / medidas.alto;

  capa.drawImage(
    imagen,
    (centro.x - radio) * escalaX,
    (centro.y - arriba) * escalaY,
    lado * escalaX,
    alto * escalaY,
    0,
    0,
    lado,
    alto,
  );

  capa.globalCompositeOperation = "destination-in";

  const mascara = capa.createRadialGradient(
    lado / 2,
    arriba * 0.78,
    0,
    lado / 2,
    arriba * 0.78,
    Math.max(lado, alto) * 0.55,
  );

  mascara.addColorStop(0, "rgba(0, 0, 0, 1)");
  mascara.addColorStop(0.66, "rgba(0, 0, 0, 0.98)");
  mascara.addColorStop(1, "rgba(0, 0, 0, 0)");

  capa.fillStyle = mascara;
  capa.fillRect(0, 0, lado, alto);
  capa.globalCompositeOperation = "source-over";

  return lienzo;
}

function pintaMover(entorno: Contexto, dibujo: DibujoTel) {
  const { ctx, medidas, escala, progreso } = entorno;

  const origen = aPx(dibujo.puntos[0], medidas);
  const destino = dibujo.puntos[1] ? aPx(dibujo.puntos[1], medidas) : origen;

  const radio = Math.max(10, dibujo.radio * medidas.ancho);
  const grosor = Math.max(2, dibujo.grosor * escala);

  const avance = dibujo.animado ? progreso : 1;

  const actual = {
    x: origen.x + (destino.x - origen.x) * avance,
    y: origen.y + (destino.y - origen.y) * avance,
  };

  /* Dónde estaba de verdad: el aro discontinuo que no deja mentir al dibujo. */
  ctx.save();
  ctx.globalAlpha = dibujo.opacidad * 0.85;
  ctx.setLineDash([grosor * 1.6, grosor * 1.4]);
  ctx.beginPath();
  ctx.ellipse(origen.x, origen.y, radio, radio * 0.42, 0, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(0, 0, 0, 0.45)";
  ctx.lineWidth = grosor + 2.5;
  ctx.stroke();
  ctx.strokeStyle = conAlfa(dibujo.color, 0.9);
  ctx.lineWidth = grosor;
  ctx.stroke();
  ctx.restore();

  /* La flecha del movimiento. */
  if (distancia(origen, destino) > radio * 0.6) {
    trazaConContorno(
      entorno,
      () => {
        ctx.beginPath();
        ctx.moveTo(origen.x, origen.y);
        ctx.lineTo(destino.x, destino.y);
      },
      conAlfa(dibujo.color, 0.9),
      grosor,
      true,
    );

    pintaPunta(entorno, destino, origen, dibujo.color, grosor);
  }

  const recortado = recorta(entorno, origen, radio);

  if (recortado) {
    const ancho = recortado.width;
    const alto = recortado.height;
    const arriba = alto * 0.72;

    /* La estela: tres fantasmas por el camino ya recorrido. */
    if (dibujo.animado && avance > 0.05) {
      for (let paso = 1; paso <= 3; paso += 1) {
        const t = Math.max(0, avance - paso * 0.14);

        if (t <= 0) break;

        const punto = {
          x: origen.x + (destino.x - origen.x) * t,
          y: origen.y + (destino.y - origen.y) * t,
        };

        ctx.save();
        ctx.globalAlpha = dibujo.opacidad * (0.22 - paso * 0.05);
        ctx.drawImage(recortado, punto.x - ancho / 2, punto.y - arriba, ancho, alto);
        ctx.restore();
      }
    }

    ctx.save();
    ctx.globalAlpha = dibujo.opacidad;
    ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
    ctx.shadowBlur = radio * 0.5;
    ctx.drawImage(recortado, actual.x - ancho / 2, actual.y - arriba, ancho, alto);
    ctx.restore();
  } else {
    /* Sin fotograma que recortar, al menos se marca el destino. */
    ctx.save();
    ctx.globalAlpha = dibujo.opacidad;
    ctx.beginPath();
    ctx.ellipse(actual.x, actual.y, radio, radio * 0.42, 0, 0, Math.PI * 2);
    ctx.fillStyle = conAlfa(dibujo.color, 0.25);
    ctx.fill();
    ctx.restore();
  }

  /* Y el aro de destino, para que se vea dónde acaba. */
  ctx.save();
  ctx.globalAlpha = dibujo.opacidad;
  ctx.beginPath();
  ctx.ellipse(actual.x, actual.y, radio, radio * 0.42, 0, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(0, 0, 0, 0.45)";
  ctx.lineWidth = grosor + 2.5;
  ctx.stroke();
  ctx.strokeStyle = dibujo.color;
  ctx.lineWidth = grosor;
  ctx.shadowColor = conAlfa(dibujo.color, 0.7);
  ctx.shadowBlur = grosor * 2.5;
  ctx.stroke();
  ctx.restore();

  if (dibujo.etiqueta.trim()) {
    ctx.save();
    ctx.globalAlpha = dibujo.opacidad;
    pintaChapa(
      entorno,
      actual.x,
      actual.y + radio * 0.9,
      [dibujo.etiqueta.trim()],
      dibujo.color,
      dibujo.tamano * escala * 0.8,
      "centro",
    );
    ctx.restore();
  }
}

/* ----------------------------------------------------- la lupa ---- */

/**
 * La pausa del vídeo del canal: la pinta el motor compartido
 * (`lib/efectos-video`), el mismo que usan los montajes. `progreso` hace de
 * entrada: la caja crece y la franja se abre en el primer tercio de la escena.
 */
function pintaPausa(entorno: Contexto, dibujo: DibujoTel) {
  const { ctx, medidas, imagen, imagenAncho, imagenAlto, progreso, familia } = entorno;
  const [a, b] = dibujo.puntos.map((punto) => aPx(punto, medidas));

  if (!a) return;

  const fin = b ?? { x: a.x + medidas.ancho * 0.04, y: a.y + medidas.alto * 0.08 };

  pintaPausaCanal(ctx, {
    imagen,
    imagenAncho,
    imagenAlto,
    ancho: medidas.ancho,
    alto: medidas.alto,
    caja: {
      x0: Math.min(a.x, fin.x),
      y0: Math.min(a.y, fin.y),
      x1: Math.max(a.x, fin.x),
      y1: Math.max(a.y, fin.y),
    },
    texto: dibujo.texto,
    entrada: dibujo.animado ? Math.min(1, progreso * 3) : 1,
    zoom: dibujo.zoom,
    oscurece: dibujo.intensidad,
    familia,
  });
}

function pintaLupa(entorno: Contexto, dibujo: DibujoTel) {
  const { ctx, medidas, escala, imagen, imagenAncho, imagenAlto } = entorno;

  const centro = aPx(dibujo.puntos[0], medidas);
  const radio = Math.max(20, dibujo.radio * medidas.ancho);
  const zoom = Math.max(1.1, dibujo.zoom);
  const grosor = Math.max(2, dibujo.grosor * escala);

  ctx.save();
  ctx.beginPath();
  ctx.arc(centro.x, centro.y, radio, 0, Math.PI * 2);
  ctx.clip();

  if (imagen && imagenAncho && imagenAlto) {
    const escalaX = imagenAncho / medidas.ancho;
    const escalaY = imagenAlto / medidas.alto;
    const lado = radio / zoom;

    ctx.drawImage(
      imagen,
      (centro.x - lado) * escalaX,
      (centro.y - lado) * escalaY,
      lado * 2 * escalaX,
      lado * 2 * escalaY,
      centro.x - radio,
      centro.y - radio,
      radio * 2,
      radio * 2,
    );
  } else {
    ctx.fillStyle = "rgba(4, 7, 11, 0.8)";
    ctx.fillRect(centro.x - radio, centro.y - radio, radio * 2, radio * 2);
  }

  ctx.restore();

  ctx.save();
  ctx.beginPath();
  ctx.arc(centro.x, centro.y, radio, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(0, 0, 0, 0.5)";
  ctx.lineWidth = grosor + 3;
  ctx.stroke();
  ctx.strokeStyle = dibujo.color;
  ctx.lineWidth = grosor;
  ctx.shadowColor = "rgba(0, 0, 0, 0.6)";
  ctx.shadowBlur = radio * 0.25;
  ctx.stroke();
  ctx.restore();

  ctx.save();
  pintaChapa(
    entorno,
    centro.x,
    centro.y - radio - dibujo.tamano * escala * 0.8,
    [dibujo.texto.trim() || `×${zoom.toFixed(1)}`],
    dibujo.color,
    dibujo.tamano * escala * 0.72,
    "centro",
  );
  ctx.restore();
}

/* ------------------------------------------------ el difuminado ---- */

function pintaDifumina(entorno: Contexto, dibujo: DibujoTel) {
  const { ctx, medidas, escala, imagen, imagenAncho, imagenAlto } = entorno;

  const [a, b] = dibujo.puntos.map((punto) => aPx(punto, medidas));

  if (!b) return;

  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  const ancho = Math.abs(b.x - a.x);
  const alto = Math.abs(b.y - a.y);

  if (ancho < 4 || alto < 4) return;

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, ancho, alto, 8 * escala);
  ctx.clip();

  if (imagen && imagenAncho && imagenAlto) {
    const escalaX = imagenAncho / medidas.ancho;
    const escalaY = imagenAlto / medidas.alto;
    const margen = dibujo.intensidad * escala;

    ctx.filter = `blur(${Math.max(2, margen)}px)`;

    /*
    | EL ORIGEN NO SE PEGA AL BORDE, Y ESTO ERA UN AGUJERO DE VERDAD.
    |
    | El recorte de origen llevaba `Math.max(0, …)` pero el destino no, y los
    | anchos tampoco: con la caja pegada al borde izquierdo o al de arriba, el
    | origen empezaba en 0 y se pintaba en `x - margen` —negativo— con el mismo
    | ancho, así que la imagen salía CORRIDA unos veinte píxeles a la derecha y
    | lo de debajo del borde aparecía sin difuminar. Justo la cara o la
    | matrícula que se quería tapar.
    |
    | `drawImage` sabe recortar un origen que se sale: recorta el destino en la
    | misma proporción, que es exactamente lo que hace falta. Es lo que ya hace
    | `recorta()` unas líneas más arriba, sin tope y bien.
    */
    ctx.drawImage(
      imagen,
      (x - margen) * escalaX,
      (y - margen) * escalaY,
      (ancho + margen * 2) * escalaX,
      (alto + margen * 2) * escalaY,
      x - margen,
      y - margen,
      ancho + margen * 2,
      alto + margen * 2,
    );

    ctx.filter = "none";
  } else {
    ctx.fillStyle = "rgba(4, 7, 11, 0.85)";
    ctx.fillRect(x, y, ancho, alto);
  }

  ctx.restore();
}

/* ------------------------------------------- el fuera de juego ---- */

function pintaFueraDeJuego(entorno: Contexto, dibujo: DibujoTel) {
  const { ctx, medidas, escala } = entorno;

  const [a, b] = dibujo.puntos.map((punto) => aPx(punto, medidas));

  if (!b) return;

  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const largo = Math.hypot(dx, dy) || 1;

  /* La línea se estira hasta salirse del cuadro: un fuera de juego no acaba
     donde el ratón soltó el botón. */
  const diagonal = Math.hypot(medidas.ancho, medidas.alto);

  const ux = dx / largo;
  const uy = dy / largo;

  const desde = { x: a.x - ux * diagonal, y: a.y - uy * diagonal };
  const hasta = { x: a.x + ux * diagonal, y: a.y + uy * diagonal };

  const grosor = Math.max(2, dibujo.grosor * escala);

  /* La franja que se va apagando hacia el lado en fuera de juego. */
  const ancho = medidas.ancho * 0.09;
  const nx = -uy;
  const ny = ux;

  const franja = ctx.createLinearGradient(
    a.x,
    a.y,
    a.x + nx * ancho,
    a.y + ny * ancho,
  );

  franja.addColorStop(0, conAlfa(dibujo.color, 0.34));
  franja.addColorStop(1, conAlfa(dibujo.color, 0));

  ctx.save();
  ctx.globalAlpha = dibujo.opacidad;
  ctx.beginPath();
  ctx.moveTo(desde.x, desde.y);
  ctx.lineTo(hasta.x, hasta.y);
  ctx.lineTo(hasta.x + nx * ancho, hasta.y + ny * ancho);
  ctx.lineTo(desde.x + nx * ancho, desde.y + ny * ancho);
  ctx.closePath();
  ctx.fillStyle = franja;
  ctx.fill();
  ctx.restore();

  trazaConContorno(
    entorno,
    () => {
      ctx.beginPath();
      ctx.moveTo(desde.x, desde.y);
      ctx.lineTo(hasta.x, hasta.y);
    },
    dibujo.color,
    grosor,
    dibujo.discontinua,
  );

  const etiqueta = dibujo.texto.trim() || "FUERA DE JUEGO";

  ctx.save();
  ctx.globalAlpha = dibujo.opacidad;
  pintaChapa(
    entorno,
    a.x + nx * ancho * 0.5,
    a.y + ny * ancho * 0.5,
    [etiqueta],
    dibujo.color,
    dibujo.tamano * escala * 0.72,
    "centro",
  );
  ctx.restore();
}

/* ------------------------------------------------- la distancia ---- */

function pintaMedida(entorno: Contexto, dibujo: DibujoTel) {
  const { ctx, medidas, escala } = entorno;

  const [a, b] = dibujo.puntos.map((punto) => aPx(punto, medidas));

  if (!b) return;

  const grosor = Math.max(1.5, dibujo.grosor * escala);
  const angulo = Math.atan2(b.y - a.y, b.x - a.x);
  const tope = grosor * 4;

  const traza = () => {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);

    for (const extremo of [a, b]) {
      ctx.moveTo(
        extremo.x - Math.cos(angulo + Math.PI / 2) * tope,
        extremo.y - Math.sin(angulo + Math.PI / 2) * tope,
      );
      ctx.lineTo(
        extremo.x + Math.cos(angulo + Math.PI / 2) * tope,
        extremo.y + Math.sin(angulo + Math.PI / 2) * tope,
      );
    }
  };

  trazaConContorno(entorno, traza, dibujo.color, grosor, dibujo.discontinua);

  if (dibujo.texto.trim()) {
    ctx.save();
    ctx.globalAlpha = dibujo.opacidad;
    pintaChapa(
      entorno,
      (a.x + b.x) / 2,
      (a.y + b.y) / 2 - grosor * 5,
      [dibujo.texto.trim()],
      dibujo.color,
      dibujo.tamano * escala * 0.7,
      "centro",
    );
    ctx.restore();
  }
}

/* ------------------------------------------------- la selección ---- */

function pintaSeleccion(entorno: Contexto, dibujo: DibujoTel) {
  const { ctx, medidas, escala } = entorno;

  const puntos = dibujo.puntos.map((punto) => aPx(punto, medidas));
  const grosor = Math.max(2, dibujo.grosor * escala);
  const radio = Math.max(10, medidas.ancho * 0.018);

  if (puntos.length >= 3) {
    const [area] = areasDe(entorno, dibujo);

    pintaRelleno(entorno, dibujo);

    if (conBorde(dibujo)) {
      trazaConContorno(
        entorno,
        () => area.traza(ctx),
        dibujo.color,
        grosor,
        dibujo.discontinua,
      );
    }
  } else if (puntos.length === 2) {
    trazaConContorno(
      entorno,
      () => {
        ctx.beginPath();
        ctx.moveTo(puntos[0].x, puntos[0].y);
        ctx.lineTo(puntos[1].x, puntos[1].y);
      },
      dibujo.color,
      grosor,
      dibujo.discontinua,
    );
  }

  /* Y el aro de cada jugador marcado. */
  puntos.forEach((punto) => {
    ctx.save();
    ctx.globalAlpha = dibujo.opacidad;
    ctx.beginPath();
    ctx.ellipse(punto.x, punto.y, radio, radio * 0.45, 0, 0, Math.PI * 2);

    /* Sin borde, el jugador sigue marcado con la mancha en el suelo. */
    if (!conBorde(dibujo)) {
      ctx.fillStyle = conAlfa(dibujo.color, 0.55);
      ctx.fill();
      ctx.restore();
      return;
    }

    ctx.strokeStyle = "rgba(0, 0, 0, 0.45)";
    ctx.lineWidth = grosor + 2.5;
    ctx.stroke();
    ctx.strokeStyle = dibujo.color;
    ctx.lineWidth = grosor;
    ctx.shadowColor = conAlfa(dibujo.color, 0.7);
    ctx.shadowBlur = grosor * 2;
    ctx.stroke();
    ctx.restore();
  });

  const etiqueta = dibujo.texto.trim() || dibujo.etiqueta.trim();

  if (etiqueta && puntos.length >= 2) {
    const centro = centroide(puntos);

    ctx.save();
    ctx.globalAlpha = dibujo.opacidad;
    pintaChapa(
      entorno,
      centro.x,
      centro.y,
      [etiqueta],
      dibujo.color,
      dibujo.tamano * escala * 0.72,
      "centro",
    );
    ctx.restore();
  }
}

/* --------------------------------------- el pasillo de pase ---- */

/**
 * La vía por la que cabía el pase, o por la que se iba a llegar.
 *
 * Una flecha dice la dirección; un pasillo dice el HUECO, que es lo que se
 * discute de verdad en la charla: «por aquí cabía». Se pinta como una cinta
 * que se abre del origen al destino —lo de lejos siempre se ve más ancho— con
 * los bordes marcados y el interior velado, para que se lea por dónde va sin
 * tapar a quién hay dentro.
 */
function pintaPasillo(entorno: Contexto, dibujo: DibujoTel) {
  const { ctx, medidas, escala, progreso } = entorno;

  const [a, b] = dibujo.puntos.map((punto) => aPx(punto, medidas));

  if (!b) return;

  const avance = dibujo.animado ? Math.max(0.06, progreso) : 1;

  const fin = { x: a.x + (b.x - a.x) * avance, y: a.y + (b.y - a.y) * avance };

  const largo = Math.hypot(fin.x - a.x, fin.y - a.y);

  if (largo < 1) return;

  /* El eje y su normal: por la normal es por donde se abre la cinta. */
  const ux = (fin.x - a.x) / largo;
  const uy = (fin.y - a.y) / largo;
  const nx = -uy;
  const ny = ux;

  const ancho = Math.max(6, dibujo.radio * medidas.ancho);
  const estrecho = ancho * 0.45;

  const p1 = { x: a.x + nx * estrecho, y: a.y + ny * estrecho };
  const p2 = { x: fin.x + nx * ancho, y: fin.y + ny * ancho };
  const p3 = { x: fin.x - nx * ancho, y: fin.y - ny * ancho };
  const p4 = { x: a.x - nx * estrecho, y: a.y - ny * estrecho };

  const grosor = Math.max(1.5, dibujo.grosor * escala);

  if (dibujo.relleno) {
    const velo = ctx.createLinearGradient(a.x, a.y, fin.x, fin.y);

    velo.addColorStop(0, conAlfa(dibujo.color, 0.34));
    velo.addColorStop(1, conAlfa(dibujo.color, 0.08));

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.lineTo(p4.x, p4.y);
    ctx.closePath();
    ctx.fillStyle = velo;
    ctx.fill();
    ctx.restore();
  }

  /*
  | Los dos bordes se trazan por separado, y no es capricho.
  |
  | Cerrando el polígono se pintarían también la raya de la salida y la del
  | final, y entonces un pasillo es una caja torcida: deja de leerse como un
  | camino abierto, que es justo lo único que tiene que decir.
  */
  trazaConContorno(
    entorno,
    () => {
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.moveTo(p4.x, p4.y);
      ctx.lineTo(p3.x, p3.y);
    },
    dibujo.color,
    grosor,
    dibujo.discontinua,
  );

  pintaPunta(entorno, fin, a, dibujo.color, grosor * 1.3);

  if (dibujo.texto.trim()) {
    pintaChapa(
      entorno,
      (a.x + fin.x) / 2 + nx * (ancho + 12 * escala),
      (a.y + fin.y) / 2 + ny * (ancho + 12 * escala),
      [dibujo.texto.trim()],
      dibujo.color,
      dibujo.tamano * escala * 0.72,
      "centro",
    );
  }
}

/* ------------------------------------------ el cono que cubre ---- */

/** Medio ángulo del cono, en radianes, a partir de la apertura de 0 a 1. */
function medioAngulo(apertura: number) {
  /*
  | De unos 8° a unos 64° a cada lado.
  |
  | Por debajo de 8° el cono es una flecha gorda y por encima de 64° tapa
  | medio campo y ya no señala a nadie: fuera de esa horquilla el dibujo deja
  | de explicar nada, así que la apertura no llega ahí.
  */
  const grados = 8 + Math.min(1, Math.max(0, apertura)) * 56;

  return (Math.PI / 180) * grados;
}

/**
 * Lo que un jugador tapa: su sombra de cobertura.
 *
 * Es el dibujo que explica un dos contra uno sin decir una palabra. Desde el
 * vértice —los pies del defensor— se abre el ángulo que cubre, y lo que queda
 * FUERA del cono es el pase que había. El borde va discontinuo por omisión
 * porque un cono no es una línea del campo: es una estimación, y tiene que
 * verse que lo es.
 */
function pintaCono(entorno: Contexto, dibujo: DibujoTel) {
  const { ctx, medidas, escala, progreso } = entorno;

  const [a, b] = dibujo.puntos.map((punto) => aPx(punto, medidas));

  if (!b) return;

  const largo = Math.hypot(b.x - a.x, b.y - a.y);

  if (largo < 2) return;

  const eje = Math.atan2(b.y - a.y, b.x - a.x);
  const medio = medioAngulo(dibujo.apertura);

  const alcance = dibujo.animado ? largo * Math.max(0.08, progreso) : largo;

  const traza = () => {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.arc(a.x, a.y, alcance, eje - medio, eje + medio);
    ctx.closePath();
  };

  if (dibujo.relleno) {
    const velo = ctx.createRadialGradient(a.x, a.y, 0, a.x, a.y, alcance);

    velo.addColorStop(0, conAlfa(dibujo.color, 0.36));
    velo.addColorStop(1, conAlfa(dibujo.color, 0.05));

    ctx.save();
    traza();
    ctx.fillStyle = velo;
    ctx.fill();
    ctx.restore();
  }

  trazaConContorno(
    entorno,
    traza,
    dibujo.color,
    Math.max(1.5, dibujo.grosor * escala),
    dibujo.discontinua,
  );

  /* El punto del vértice: sin él no se sabe de quién es el cono. */
  ctx.save();
  ctx.beginPath();
  ctx.arc(a.x, a.y, Math.max(3.5, dibujo.grosor * escala * 1.1), 0, Math.PI * 2);
  ctx.fillStyle = dibujo.color;
  ctx.fill();
  ctx.strokeStyle = "rgba(0, 0, 0, 0.5)";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  if (dibujo.texto.trim()) {
    pintaChapa(
      entorno,
      a.x + Math.cos(eje) * alcance * 0.62,
      a.y + Math.sin(eje) * alcance * 0.62,
      [dibujo.texto.trim()],
      dibujo.color,
      dibujo.tamano * escala * 0.72,
      "centro",
    );
  }
}

/* ------------------------------------------ el orden numerado ---- */

/**
 * El orden de lo que pasó, en chapas numeradas.
 *
 * Una jugada son tres o cuatro cosas seguidas, y en la pizarra salían todas a
 * la vez: quien la ve no sabe qué fue antes. El número lo pone la pantalla
 * según el orden en que se pinchan, y se puede corregir a mano en el campo del
 * dorsal.
 */
function pintaNumero(entorno: Contexto, dibujo: DibujoTel) {
  const { ctx, medidas, escala } = entorno;

  const a = aPx(dibujo.puntos[0], medidas);

  const radio = Math.max(9, dibujo.radio * medidas.ancho);
  const grosor = Math.max(2, dibujo.grosor * escala);

  ctx.save();

  ctx.beginPath();
  ctx.arc(a.x, a.y, radio, 0, Math.PI * 2);
  ctx.fillStyle = dibujo.relleno ? dibujo.color : "rgba(8, 11, 15, 0.86)";
  ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
  ctx.shadowBlur = radio * 0.7;
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.strokeStyle = dibujo.relleno ? "rgba(8, 11, 15, 0.75)" : dibujo.color;
  ctx.lineWidth = grosor * 0.6;
  ctx.stroke();

  ctx.fillStyle = dibujo.relleno ? "#0B0F14" : "#FFFFFF";
  ctx.font = `700 ${radio * 1.2}px ${entorno.familia}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(dibujo.etiqueta.trim() || "1", a.x, a.y + radio * 0.05);

  ctx.restore();

  if (dibujo.texto.trim()) {
    pintaChapa(
      entorno,
      a.x + radio * 1.35,
      a.y,
      [dibujo.texto.trim()],
      dibujo.color,
      dibujo.tamano * escala * 0.66,
    );
  }
}

/* ------------------------------------------ la flecha y sus estilos ---- */

/** Los puntos de la curva desde el arranque hasta `hasta` (0..1). */
function muestrasCurva(a: Px, c: Px, b: Px, hasta: number, pasos = 48): Px[] {
  const lista: Px[] = [];

  for (let paso = 0; paso <= pasos; paso += 1) {
    lista.push(enCurva(a, c, b, (hasta * paso) / pasos));
  }

  return lista;
}

/**
 * La flecha y la línea, con su estilo.
 *
 * La de siempre se queda exactamente como estaba (curva cuadrática y punta):
 * lo pintado antes del 30/10/2026 tiene que verse igual. Los estilos nuevos
 * sólo los coge la flecha.
 */
function pintaFlecha(entorno: Contexto, dibujo: DibujoTel, a: Px, b: Px) {
  const { ctx, escala, progreso } = entorno;

  const grosor = Math.max(1.5, dibujo.grosor * escala);
  const avance = dibujo.animado ? Math.max(0.02, progreso) : 1;
  const estilo = dibujo.tipo === "flecha" ? (dibujo.estilo ?? "normal") : "normal";

  const c = control(a, b, dibujo.curvatura);
  const fin = enCurva(a, c, b, avance);

  if (estilo === "suelo") {
    pintaFlechaSuelo(entorno, dibujo, muestrasCurva(a, c, b, avance));
    return;
  }

  if (estilo === "conduccion") {
    pintaConduccion(entorno, dibujo, muestrasCurva(a, c, b, avance, 96), grosor);
    return;
  }

  trazaConContorno(
    entorno,
    () => {
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);

      if (avance >= 1) {
        ctx.quadraticCurveTo(c.x, c.y, b.x, b.y);
      } else {
        for (let paso = 1; paso <= 24; paso += 1) {
          const punto = enCurva(a, c, b, (avance * paso) / 24);

          ctx.lineTo(punto.x, punto.y);
        }
      }
    },
    dibujo.color,
    grosor,
    dibujo.discontinua,
  );

  if (dibujo.tipo !== "flecha") return;

  const antes = enCurva(a, c, b, Math.max(0, avance - 0.06));

  pintaPunta(entorno, fin, antes, dibujo.color, grosor);

  if (estilo === "doble") {
    pintaPunta(entorno, a, enCurva(a, c, b, 0.06), dibujo.color, grosor);
  }
}

/**
 * La conducción: el trazo ondulado de las pizarras de papel.
 *
 * La onda se mide en distancia recorrida, no en pasos de la curva: así las
 * ondas salen iguales en una conducción de cinco metros y en una de cuarenta.
 * Se apaga en el último tramo para que la punta salga recta y se lea hacia
 * dónde va.
 */
function pintaConduccion(
  entorno: Contexto,
  dibujo: DibujoTel,
  muestras: Px[],
  grosor: number,
) {
  const { ctx } = entorno;

  if (muestras.length < 2) return;

  const acumulado = [0];

  for (let i = 1; i < muestras.length; i += 1) {
    acumulado.push(acumulado[i - 1] + distancia(muestras[i - 1], muestras[i]));
  }

  const total = acumulado[acumulado.length - 1];

  if (total < 2) return;

  const onda = Math.max(10, grosor * 5.5);
  const amplitud = Math.max(3, grosor * 1.3);
  const cola = Math.min(total * 0.25, grosor * 7);

  const ondulada = muestras.map((punto, i) => {
    const anterior = muestras[Math.max(0, i - 1)];
    const siguiente = muestras[Math.min(muestras.length - 1, i + 1)];

    const dx = siguiente.x - anterior.x;
    const dy = siguiente.y - anterior.y;
    const largo = Math.hypot(dx, dy) || 1;

    const recorrido = acumulado[i];
    const queda = total - recorrido;

    /* Entra suave y se apaga antes de la punta. */
    const fuerza = Math.min(1, recorrido / (onda * 0.5), Math.max(0, (queda - cola) / onda));

    const desvio = Math.sin((recorrido / onda) * Math.PI * 2) * amplitud * fuerza;

    return { x: punto.x + (-dy / largo) * desvio, y: punto.y + (dx / largo) * desvio };
  });

  trazaConContorno(
    entorno,
    () => {
      ctx.beginPath();
      ctx.moveTo(ondulada[0].x, ondulada[0].y);
      ondulada.slice(1).forEach((punto) => ctx.lineTo(punto.x, punto.y));
    },
    dibujo.color,
    grosor,
    dibujo.discontinua,
  );

  const fin = muestras[muestras.length - 1];
  const antes = muestras[Math.max(0, muestras.length - 4)];

  pintaPunta(entorno, fin, antes, dibujo.color, grosor);
}

/**
 * La flecha «en el suelo»: una cinta apoyada en el césped.
 *
 * Es la de la televisión. Se estrecha con la perspectiva —más fina cuanto más
 * arriba en la imagen, que es lo lejano— y la punta es un triángulo plano de
 * la misma cinta, no un adorno pegado. Se rellena con un degradado que gana
 * fuerza hacia la punta, para que se lea el sentido aunque sea recta.
 */
function pintaFlechaSuelo(entorno: Contexto, dibujo: DibujoTel, muestras: Px[]) {
  const { ctx, medidas, escala } = entorno;

  if (muestras.length < 2) return;

  const fin = muestras[muestras.length - 1];
  const inicio = muestras[0];

  if (distancia(inicio, fin) < 4) return;

  const media = (y: number) =>
    Math.max(2, dibujo.grosor * escala * 1.35) * perspectiva(y, medidas.alto);

  const anchoPunta = media(fin.y) * 2.5;
  const largoPunta = media(fin.y) * 4.2;

  /* El cuerpo acaba donde empieza la punta. */
  let corte = muestras.length - 1;

  while (corte > 1 && distancia(muestras[corte], fin) < largoPunta) corte -= 1;

  const cuerpo = muestras.slice(0, corte + 1);

  const normal = (i: number) => {
    const anterior = cuerpo[Math.max(0, i - 1)];
    const siguiente = cuerpo[Math.min(cuerpo.length - 1, i + 1)];
    const dx = siguiente.x - anterior.x;
    const dy = siguiente.y - anterior.y;
    const largo = Math.hypot(dx, dy) || 1;

    return { x: -dy / largo, y: dx / largo };
  };

  const izquierda = cuerpo.map((punto, i) => {
    const n = normal(i);
    const w = media(punto.y);

    return { x: punto.x + n.x * w, y: punto.y + n.y * w };
  });

  const derecha = cuerpo.map((punto, i) => {
    const n = normal(i);
    const w = media(punto.y);

    return { x: punto.x - n.x * w, y: punto.y - n.y * w };
  });

  const base = cuerpo[cuerpo.length - 1];
  const nBase = normal(cuerpo.length - 1);

  const forma = () => {
    ctx.beginPath();
    ctx.moveTo(izquierda[0].x, izquierda[0].y);
    izquierda.slice(1).forEach((punto) => ctx.lineTo(punto.x, punto.y));
    ctx.lineTo(base.x + nBase.x * anchoPunta, base.y + nBase.y * anchoPunta);
    ctx.lineTo(fin.x, fin.y);
    ctx.lineTo(base.x - nBase.x * anchoPunta, base.y - nBase.y * anchoPunta);

    for (let i = derecha.length - 1; i >= 0; i -= 1) ctx.lineTo(derecha[i].x, derecha[i].y);

    ctx.closePath();
  };

  const velo = ctx.createLinearGradient(inicio.x, inicio.y, fin.x, fin.y);

  velo.addColorStop(0, conAlfa(dibujo.color, dibujo.relleno ? 0.25 : 0.12));
  velo.addColorStop(0.7, conAlfa(dibujo.color, 0.75));
  velo.addColorStop(1, conAlfa(dibujo.color, 0.95));

  ctx.save();
  ctx.lineJoin = "round";

  /* La sombra en el césped, desplazada hacia abajo: lo que la «apoya». */
  ctx.save();
  ctx.translate(0, Math.max(1.5, 2.5 * escala));
  forma();
  ctx.fillStyle = "rgba(0, 0, 0, 0.32)";
  ctx.fill();
  ctx.restore();

  forma();
  ctx.fillStyle = velo;
  ctx.shadowColor = conAlfa(dibujo.color, 0.45);
  ctx.shadowBlur = media(fin.y) * 1.5;
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.setLineDash(dibujo.discontinua ? [media(fin.y) * 2, media(fin.y) * 1.5] : []);
  ctx.strokeStyle = conAlfa(dibujo.color, 0.95);
  ctx.lineWidth = Math.max(1, escala * 1.6);
  ctx.stroke();
  ctx.restore();
}

/* ------------------------------------------------------ el muro ---- */

/**
 * La línea defensiva levantada en 3D.
 *
 * Un plano vertical, semitransparente, que sale del césped por la línea que se
 * arrastró. Es más alto cuanto más cerca (más abajo en la imagen) y lleva una
 * malla tenue para que se lea como superficie y no como un rectángulo pegado.
 */
function pintaMuro(entorno: Contexto, dibujo: DibujoTel) {
  const { ctx, medidas, escala, progreso } = entorno;

  if (!dibujo.puntos[1]) return;

  const crece = dibujo.animado ? Math.max(0.05, progreso) : 1;
  const { a, b, arribaA, arribaB } = muroDe(dibujo, medidas, crece);

  if (distancia(a, b) < 3) return;

  const grosor = Math.max(1.5, dibujo.grosor * escala);

  const cara = () => {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.lineTo(arribaB.x, arribaB.y);
    ctx.lineTo(arribaA.x, arribaA.y);
    ctx.closePath();
  };

  const abajo = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const arriba = { x: (arribaA.x + arribaB.x) / 2, y: (arribaA.y + arribaB.y) / 2 };

  ctx.save();

  if (dibujo.relleno) {
    const velo = ctx.createLinearGradient(abajo.x, abajo.y, arriba.x, arriba.y);

    velo.addColorStop(0, conAlfa(dibujo.color, 0.5));
    velo.addColorStop(1, conAlfa(dibujo.color, 0.06));

    cara();
    ctx.fillStyle = velo;
    ctx.fill();
  }

  /* La malla: renglones y postes muy suaves. */
  ctx.save();
  cara();
  ctx.clip();
  ctx.strokeStyle = conAlfa(dibujo.color, 0.28);
  ctx.lineWidth = Math.max(1, grosor * 0.35);
  ctx.beginPath();

  for (const t of [0.25, 0.5, 0.75]) {
    ctx.moveTo(a.x + (arribaA.x - a.x) * t, a.y + (arribaA.y - a.y) * t);
    ctx.lineTo(b.x + (arribaB.x - b.x) * t, b.y + (arribaB.y - b.y) * t);
  }

  const postes = Math.max(2, Math.min(14, Math.round(distancia(a, b) / (45 * escala))));

  for (let i = 1; i < postes; i += 1) {
    const t = i / postes;

    ctx.moveTo(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
    ctx.lineTo(arribaA.x + (arribaB.x - arribaA.x) * t, arribaA.y + (arribaB.y - arribaA.y) * t);
  }

  ctx.stroke();
  ctx.restore();

  /* La arista de arriba y los dos postes de los extremos. */
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(arribaA.x, arribaA.y);
  ctx.lineTo(arribaB.x, arribaB.y);
  ctx.lineTo(b.x, b.y);
  ctx.strokeStyle = "rgba(0, 0, 0, 0.35)";
  ctx.lineWidth = grosor * 0.8 + 2;
  ctx.stroke();
  ctx.strokeStyle = conAlfa(dibujo.color, 0.85);
  ctx.lineWidth = Math.max(1, grosor * 0.6);
  ctx.shadowColor = conAlfa(dibujo.color, 0.6);
  ctx.shadowBlur = grosor * 2;
  ctx.stroke();
  ctx.restore();

  /* Y la línea del césped, que es la que manda: con su contorno. */
  trazaConContorno(
    entorno,
    () => {
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    },
    dibujo.color,
    grosor,
    dibujo.discontinua,
  );

  if (dibujo.texto.trim()) {
    pintaChapa(
      entorno,
      arriba.x,
      arriba.y - dibujo.tamano * escala * 0.7,
      [dibujo.texto.trim()],
      dibujo.color,
      dibujo.tamano * escala * 0.72,
      "centro",
    );
  }
}

/* ------------------------------------------- pintar la cuadrícula ---- */

/**
 * La cuadrícula en perspectiva sobre un trozo de campo.
 *
 * Las cuatro esquinas se pinchan en orden; las filas corren paralelas al lado
 * de las dos primeras y las columnas lo cortan. Debajo van las casillas
 * rellenas, cada una con su color, y encima las líneas, si están encendidas.
 */
function pintaRejilla(entorno: Contexto, dibujo: DibujoTel) {
  const { ctx, medidas, escala } = entorno;

  const puntos = dibujo.puntos.map((punto) => aPx(punto, medidas));
  const grosor = Math.max(1.2, dibujo.grosor * escala);

  /* Mientras se pinchan las esquinas: el contorno que va saliendo. */
  if (puntos.length < 4) {
    trazaConContorno(
      entorno,
      () => {
        ctx.beginPath();
        ctx.moveTo(puntos[0].x, puntos[0].y);
        puntos.slice(1).forEach((punto) => ctx.lineTo(punto.x, punto.y));
      },
      dibujo.color,
      grosor,
      true,
    );

    return;
  }

  const lleva = homografia(puntos.slice(0, 4));
  const filas = bordesDe(dibujo, "filas");
  const columnas = bordesDe(dibujo, "columnas");
  const colorLineas = dibujo.colorLineas ?? dibujo.color;

  const cuadro = (u0: number, u1: number, v0: number, v1: number) => {
    const esquinas = [lleva(u0, v0), lleva(u1, v0), lleva(u1, v1), lleva(u0, v1)];

    ctx.beginPath();
    ctx.moveTo(esquinas[0].x, esquinas[0].y);
    esquinas.slice(1).forEach((punto) => ctx.lineTo(punto.x, punto.y));
    ctx.closePath();
  };

  pintaRelleno(entorno, dibujo);

  if (!dibujo.sinLineas) {
    /* Las líneas de dentro, discontinuas si así va: son referencias, no rayas
       del campo. */
    trazaConContorno(
      entorno,
      () => trazaInteriores(ctx, lleva, filas, columnas),
      conAlfa(colorLineas, 0.85),
      grosor,
      dibujo.discontinua,
    );

    trazaConContorno(entorno, () => cuadro(0, 1, 0, 1), colorLineas, grosor * 1.2, false);
  }

  /* Con «Borde», el contorno de cada casilla marcada, encima de las líneas. */
  if (modoRellenoDe(dibujo) === "borde") {
    for (const { traza, color } of areasDe(entorno, dibujo)) {
      trazaConContorno(entorno, () => traza(ctx), color, grosor * 1.6, false);
    }
  }

  if (dibujo.texto.trim()) {
    const centro = lleva(0.5, 0.5);

    pintaChapa(
      entorno,
      centro.x,
      centro.y,
      [dibujo.texto.trim()],
      dibujo.color,
      dibujo.tamano * escala * 0.7,
      "centro",
    );
  }
}

/** El camino de las líneas interiores de la cuadrícula. */
function trazaInteriores(
  ctx: CanvasRenderingContext2D,
  lleva: (u: number, v: number) => Px,
  filas: number[],
  columnas: number[],
) {
  ctx.beginPath();

  const une = (desde: Px, hasta: Px) => {
    ctx.moveTo(desde.x, desde.y);
    ctx.lineTo(hasta.x, hasta.y);
  };

  filas.slice(1, -1).forEach((v) => une(lleva(0, v), lleva(1, v)));
  columnas.slice(1, -1).forEach((u) => une(lleva(u, 0), lleva(u, 1)));
}

/* ------------------------------------------ unir a los jugadores ---- */

/** Un aro plano en el césped, con su contorno, para marcar a un jugador. */
function pintaAroSuelo(
  entorno: Contexto,
  centro: Px,
  radio: number,
  color: string,
  grosor: number,
  borde = true,
) {
  const { ctx } = entorno;

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(centro.x, centro.y, radio, radio * 0.45, 0, 0, Math.PI * 2);
  ctx.fillStyle = conAlfa(color, borde ? 0.18 : 0.55);
  ctx.fill();

  if (!borde) {
    ctx.restore();
    return;
  }

  ctx.strokeStyle = "rgba(0, 0, 0, 0.45)";
  ctx.lineWidth = grosor + 2.5;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = grosor;
  ctx.shadowColor = conAlfa(color, 0.7);
  ctx.shadowBlur = grosor * 2;
  ctx.stroke();
  ctx.restore();
}

/** Lo ya unido de la cadena: entera, o hasta donde va si se anima. */
function recorridoCadena(dibujo: DibujoTel, puntos: Px[], progreso: number): Px[] {
  if (puntos.length === 0) return [];

  const tramos = puntos.length - 1;
  const hechos = dibujo.animado ? Math.max(0, progreso) * tramos : tramos;

  const recorrido: Px[] = [puntos[0]];

  for (let i = 1; i < puntos.length; i += 1) {
    const parte = Math.min(1, Math.max(0, hechos - (i - 1)));

    if (parte <= 0) break;

    const a = puntos[i - 1];
    const b = puntos[i];

    recorrido.push({ x: a.x + (b.x - a.x) * parte, y: a.y + (b.y - a.y) * parte });
  }

  return recorrido;
}

/**
 * La cadena: los jugadores de una línea, anillados y enlazados.
 *
 * A diferencia de la selección no dibuja el bloque, sino el orden en el que
 * se pincharon: es la línea de cuatro, o el escalonamiento de una presión.
 * Las distancias de cada tramo se escriben en el rótulo separadas por «/» y
 * salen en mitad de su tramo.
 */
function pintaCadena(entorno: Contexto, dibujo: DibujoTel) {
  const { ctx, medidas, escala, progreso } = entorno;

  const puntos = dibujo.puntos.map((punto) => aPx(punto, medidas));
  const grosor = Math.max(1.5, dibujo.grosor * escala);
  const radio = Math.max(8, dibujo.radio * medidas.ancho);

  if (puntos.length === 0) return;

  /* Animada, los tramos se van uniendo uno detrás de otro. */
  const tramos = puntos.length - 1;
  const hechos = dibujo.animado ? Math.max(0, progreso) * tramos : tramos;

  const recorrido = recorridoCadena(dibujo, puntos, progreso);

  pintaRelleno(entorno, dibujo);

  /* Sin borde queda el área sola; con menos de tres no hay área y los enlaces
     se pintan siempre. */
  const borde = conBorde(dibujo) || puntos.length < 3;

  if (recorrido.length >= 2 && borde) {
    trazaConContorno(
      entorno,
      () => {
        ctx.beginPath();
        ctx.moveTo(recorrido[0].x, recorrido[0].y);
        recorrido.slice(1).forEach((punto) => ctx.lineTo(punto.x, punto.y));
      },
      dibujo.color,
      grosor,
      dibujo.discontinua,
    );
  }

  puntos.forEach((punto) => pintaAroSuelo(entorno, punto, radio, dibujo.color, grosor * 0.9, borde));

  const cotas = dibujo.texto
    .split(/[/,;]/)
    .map((uno) => uno.trim());

  cotas.forEach((cota, i) => {
    if (!cota || i >= tramos || i + 1 > Math.ceil(hechos)) return;

    const a = puntos[i];
    const b = puntos[i + 1];

    pintaChapa(
      entorno,
      (a.x + b.x) / 2,
      (a.y + b.y) / 2 - grosor * 3.2,
      [cota],
      dibujo.color,
      dibujo.tamano * escala * 0.62,
      "centro",
    );
  });
}

/* --------------------------------------------- llamada (bocadillo) ---- */

/**
 * El bocadillo: un rótulo con su puntero hacia lo que señala.
 *
 * El puntero es una cuña que sale de la chapa, no una raya: así se lee como
 * parte del rótulo, que es lo que lo distingue de un texto con guía.
 */
function pintaLlamada(entorno: Contexto, dibujo: DibujoTel) {
  const { ctx, medidas, escala } = entorno;

  const punta = aPx(dibujo.puntos[0], medidas);
  const sitio = dibujo.puntos[1] ? aPx(dibujo.puntos[1], medidas) : punta;

  const tamano = dibujo.tamano * escala;
  const grosor = Math.max(1.5, dibujo.grosor * escala);
  const lineas = (dibujo.texto || "Escribe aquí").split("\n");

  const dx = punta.x - sitio.x;
  const dy = punta.y - sitio.y;
  const largo = Math.hypot(dx, dy);

  if (largo > 4) {
    const nx = -dy / largo;
    const ny = dx / largo;
    const base = tamano * 0.42;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(sitio.x + nx * base, sitio.y + ny * base);
    ctx.lineTo(punta.x, punta.y);
    ctx.lineTo(sitio.x - nx * base, sitio.y - ny * base);
    ctx.closePath();
    ctx.fillStyle = "rgba(8, 11, 15, 0.86)";
    ctx.shadowColor = "rgba(0, 0, 0, 0.5)";
    ctx.shadowBlur = tamano * 0.4;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = conAlfa(dibujo.color, 0.85);
    ctx.lineWidth = Math.max(1, grosor * 0.45);
    ctx.stroke();
    ctx.restore();
  }

  /* La chapa, centrada en su sitio: tapa el arranque de la cuña. */
  pintaChapa(entorno, sitio.x, sitio.y, lineas, dibujo.color, tamano, "centro");

  ctx.save();
  ctx.beginPath();
  ctx.arc(punta.x, punta.y, Math.max(3, grosor * 0.9), 0, Math.PI * 2);
  ctx.fillStyle = dibujo.color;
  ctx.fill();
  ctx.strokeStyle = "rgba(0, 0, 0, 0.55)";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}

/* ------------------------------------------------ el fluorescente ---- */

function pintaFluor(entorno: Contexto, dibujo: DibujoTel) {
  const { ctx, medidas, escala, progreso } = entorno;

  const puntos = dibujo.puntos.map((punto) => aPx(punto, medidas));

  if (puntos.length < 2) return;

  const avance = dibujo.animado ? Math.max(0.02, progreso) : 1;
  const hasta = Math.max(2, Math.round(puntos.length * avance));

  /*
  | Un solo trazo, no uno por tramo.
  |
  | La gracia del rotulador fluorescente es que es translúcido parejo: pintado
  | tramo a tramo, cada solape entre dos tramos sale el doble de opaco y queda
  | una ristra de nudos.
  */
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = conAlfa(dibujo.color, 0.4);
  ctx.lineWidth = Math.max(6, dibujo.grosor * escala * 3.2);
  ctx.beginPath();
  ctx.moveTo(puntos[0].x, puntos[0].y);

  for (let i = 1; i < hasta; i += 1) {
    const medio = {
      x: (puntos[i - 1].x + puntos[i].x) / 2,
      y: (puntos[i - 1].y + puntos[i].y) / 2,
    };

    ctx.quadraticCurveTo(puntos[i - 1].x, puntos[i - 1].y, medio.x, medio.y);
  }

  ctx.stroke();
  ctx.restore();
}

/* ------------------------------------------------ el haz de luz ---- */

/**
 * El cono de luz de las repeticiones: baja desde lo alto de la imagen hasta
 * un aro en los pies del jugador.
 *
 * Se suma a la imagen (`lighter`) en vez de taparla: la luz aclara lo que hay
 * debajo, no lo pinta encima, y así el jugador sigue viéndose dentro del haz.
 */
function pintaHaz(entorno: Contexto, dibujo: DibujoTel) {
  const { ctx, medidas, escala, progreso } = entorno;

  const pie = aPx(dibujo.puntos[0], medidas);
  const rx = Math.max(10, dibujo.radio * medidas.ancho);
  const ry = rx * 0.42;
  const arriba = rx * 0.32;
  const grosor = Math.max(1.5, dibujo.grosor * escala);
  const luz = dibujo.animado ? Math.max(0.05, progreso) : 1;

  ctx.save();
  ctx.globalCompositeOperation = "lighter";

  const chorro = ctx.createLinearGradient(0, 0, 0, pie.y);

  chorro.addColorStop(0, conAlfa(dibujo.color, 0));
  chorro.addColorStop(0.55, conAlfa(dibujo.color, 0.1 * luz));
  chorro.addColorStop(1, conAlfa(dibujo.color, 0.3 * luz));

  ctx.beginPath();
  ctx.moveTo(pie.x - arriba, 0);
  ctx.lineTo(pie.x + arriba, 0);
  ctx.lineTo(pie.x + rx, pie.y);
  ctx.ellipse(pie.x, pie.y, rx, ry, 0, 0, Math.PI);
  ctx.lineTo(pie.x - rx, pie.y);
  ctx.closePath();
  ctx.fillStyle = chorro;
  ctx.fill();

  const suelo = ctx.createRadialGradient(pie.x, pie.y, 0, pie.x, pie.y, rx);

  suelo.addColorStop(0, conAlfa(dibujo.color, 0.42 * luz));
  suelo.addColorStop(1, conAlfa(dibujo.color, 0));

  ctx.save();
  ctx.translate(pie.x, pie.y);
  ctx.scale(1, 0.42);
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fillStyle = suelo;
  ctx.fill();
  ctx.restore();

  ctx.restore();

  /* El aro de los pies, nítido. */
  ctx.save();
  ctx.globalAlpha *= luz;
  ctx.beginPath();
  ctx.ellipse(pie.x, pie.y, rx, ry, 0, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(0, 0, 0, 0.4)";
  ctx.lineWidth = grosor + 3;
  ctx.stroke();
  ctx.strokeStyle = dibujo.color;
  ctx.lineWidth = grosor;
  ctx.shadowColor = conAlfa(dibujo.color, 0.8);
  ctx.shadowBlur = grosor * 3;
  ctx.stroke();
  ctx.restore();

  if (dibujo.etiqueta.trim() || dibujo.texto.trim()) {
    pintaChapa(
      entorno,
      pie.x,
      pie.y + ry + dibujo.tamano * escala * 0.9,
      [dibujo.etiqueta.trim(), dibujo.texto.trim()].filter(Boolean),
      dibujo.color,
      dibujo.tamano * escala * 0.75,
      "centro",
    );
  }
}

/* ------------------------------------------ etiqueta de jugador ---- */

/**
 * La chapa de jugador de televisión: dorsal en su color y el nombre al lado,
 * colgada de un palito que acaba en la cabeza.
 */
function pintaChapaJugador(entorno: Contexto, dibujo: DibujoTel) {
  const { ctx, medidas, escala } = entorno;

  const cabeza = aPx(dibujo.puntos[0], medidas);
  const sitio = dibujo.puntos[1] ? aPx(dibujo.puntos[1], medidas) : cabeza;

  const tamano = dibujo.tamano * escala;
  const grosor = Math.max(1.5, dibujo.grosor * escala);

  const dorsal = dibujo.etiqueta.trim();
  const nombre = dibujo.texto.trim().toUpperCase() || (dorsal ? "" : "JUGADOR");

  ctx.save();
  ctx.font = `700 ${tamano}px ${entorno.familia}`;

  const alto = tamano * 1.5;
  const anchoDorsal = dorsal ? Math.max(alto, ctx.measureText(dorsal).width + tamano * 0.8) : 0;
  const anchoNombre = nombre ? ctx.measureText(nombre).width + tamano * 1.1 : 0;
  const ancho = anchoDorsal + anchoNombre;

  const x0 = sitio.x - ancho / 2;
  const y0 = sitio.y - alto;

  /* El palito, de la cabeza a la chapa. */
  if (distancia(cabeza, sitio) > 3) {
    ctx.beginPath();
    ctx.moveTo(cabeza.x, cabeza.y);
    ctx.lineTo(sitio.x, sitio.y);
    ctx.strokeStyle = "rgba(0, 0, 0, 0.45)";
    ctx.lineWidth = grosor * 0.7 + 2;
    ctx.stroke();
    ctx.strokeStyle = dibujo.color;
    ctx.lineWidth = Math.max(1.2, grosor * 0.7);
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.arc(cabeza.x, cabeza.y, Math.max(2.5, grosor * 0.8), 0, Math.PI * 2);
  ctx.fillStyle = dibujo.color;
  ctx.fill();

  const radio = tamano * 0.3;

  ctx.beginPath();
  ctx.roundRect(x0, y0, ancho, alto, radio);
  ctx.fillStyle = "rgba(8, 11, 15, 0.9)";
  ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
  ctx.shadowBlur = tamano * 0.6;
  ctx.fill();
  ctx.shadowBlur = 0;

  if (dorsal) {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x0, y0, ancho, alto, radio);
    ctx.clip();
    ctx.fillStyle = dibujo.color;
    ctx.fillRect(x0, y0, anchoDorsal, alto);
    ctx.restore();
  }

  ctx.strokeStyle = conAlfa(dibujo.color, 0.6);
  ctx.lineWidth = Math.max(1, tamano * 0.05);
  ctx.beginPath();
  ctx.roundRect(x0, y0, ancho, alto, radio);
  ctx.stroke();

  ctx.textBaseline = "middle";
  ctx.textAlign = "center";

  if (dorsal) {
    ctx.fillStyle = "#0B0F14";
    ctx.fillText(dorsal, x0 + anchoDorsal / 2, y0 + alto / 2 + tamano * 0.04);
  }

  if (nombre) {
    ctx.fillStyle = "#FFFFFF";
    ctx.font = `600 ${tamano}px ${entorno.familia}`;
    ctx.fillText(nombre, x0 + anchoDorsal + anchoNombre / 2, y0 + alto / 2 + tamano * 0.04);
  }

  ctx.restore();
}

/* ----------------------------------------- la chapa de recuento ---- */

/**
 * «3 v 2»: cuántos hay de cada equipo en la zona.
 *
 * Cada número va sobre el color de su equipo —el nuestro es el color del
 * dibujo; el del rival, el segundo color— y la «v» en el papel oscuro del club.
 */
function pintaRecuento(entorno: Contexto, dibujo: DibujoTel) {
  const { ctx, medidas, escala } = entorno;

  const centro = aPx(dibujo.puntos[0], medidas);
  const tamano = dibujo.tamano * escala;

  const nuestros = dibujo.etiqueta.trim() || "0";
  const rivales = dibujo.texto.trim() || "0";
  const rival = dibujo.colorB ?? "#EF4444";

  ctx.save();
  ctx.font = `700 ${tamano}px ${entorno.familia}`;

  const alto = tamano * 1.45;
  const lado = (texto: string) => Math.max(alto, ctx.measureText(texto).width + tamano * 0.8);
  const anchoA = lado(nuestros);
  const anchoB = lado(rivales);
  const anchoV = tamano * 1.05;
  const ancho = anchoA + anchoV + anchoB;

  const x0 = centro.x - ancho / 2;
  const y0 = centro.y - alto / 2;
  const radio = tamano * 0.32;

  ctx.beginPath();
  ctx.roundRect(x0, y0, ancho, alto, radio);
  ctx.fillStyle = "rgba(8, 11, 15, 0.92)";
  ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
  ctx.shadowBlur = tamano * 0.6;
  ctx.fill();
  ctx.shadowBlur = 0;

  ctx.save();
  ctx.clip();
  ctx.fillStyle = dibujo.color;
  ctx.fillRect(x0, y0, anchoA, alto);
  ctx.fillStyle = rival;
  ctx.fillRect(x0 + anchoA + anchoV, y0, anchoB, alto);
  ctx.restore();

  ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
  ctx.lineWidth = Math.max(1, tamano * 0.05);
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  /* El número sobre un color claro se escribe oscuro, y al revés. */
  const tinta = (color: string) => (luminancia(color) > 0.55 ? "#0B0F14" : "#FFFFFF");

  ctx.fillStyle = tinta(dibujo.color);
  ctx.fillText(nuestros, x0 + anchoA / 2, centro.y + tamano * 0.04);

  ctx.fillStyle = tinta(rival);
  ctx.fillText(rivales, x0 + anchoA + anchoV + anchoB / 2, centro.y + tamano * 0.04);

  ctx.fillStyle = "rgba(255, 255, 255, 0.75)";
  ctx.font = `600 ${tamano * 0.62}px ${entorno.familia}`;
  ctx.fillText("v", x0 + anchoA + anchoV / 2, centro.y + tamano * 0.02);

  ctx.restore();
}

/** De 0 (negro) a 1 (blanco), para elegir la tinta que se lee encima. */
function luminancia(color: string) {
  const rgba = conAlfa(color, 1).match(/\d+/g);

  if (!rgba || rgba.length < 3) return 0.5;

  const [r, g, b] = rgba.map(Number);

  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/* ------------------------------------------- el triángulo de pase ---- */

function pintaTriangulo(entorno: Contexto, dibujo: DibujoTel) {
  const { ctx, medidas, escala } = entorno;

  const puntos = dibujo.puntos.map((punto) => aPx(punto, medidas));
  const grosor = Math.max(1.5, dibujo.grosor * escala);

  if (puntos.length < 2) return;

  const cerrado = puntos.length >= 3;

  const traza = () => {
    ctx.beginPath();
    ctx.moveTo(puntos[0].x, puntos[0].y);
    puntos.slice(1, 3).forEach((punto) => ctx.lineTo(punto.x, punto.y));
    if (cerrado) ctx.closePath();
  };

  pintaRelleno(entorno, dibujo);

  if (!cerrado || conBorde(dibujo)) {
    trazaConContorno(entorno, traza, dibujo.color, grosor, dibujo.discontinua);
  }

  /* Un punto en cada vértice: son jugadores, no esquinas. */
  puntos.slice(0, 3).forEach((punto) => {
    ctx.save();
    ctx.beginPath();
    ctx.arc(punto.x, punto.y, Math.max(4, grosor * 1.3), 0, Math.PI * 2);
    ctx.fillStyle = dibujo.color;
    ctx.fill();
    ctx.strokeStyle = "rgba(0, 0, 0, 0.5)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  });

  if (cerrado && dibujo.texto.trim()) {
    const centro = centroide(puntos.slice(0, 3));

    pintaChapa(
      entorno,
      centro.x,
      centro.y,
      [dibujo.texto.trim()],
      dibujo.color,
      dibujo.tamano * escala * 0.66,
      "centro",
    );
  }
}

/* ================================================================== */
/*  UN DIBUJO                                                          */
/* ================================================================== */

function pintaDibujo(entorno: Contexto, dibujo: DibujoTel) {
  const { ctx, medidas, escala, progreso } = entorno;

  const puntos = dibujo.puntos.map((punto) => aPx(punto, medidas));

  if (puntos.length === 0) return;

  const grosor = Math.max(1.5, dibujo.grosor * escala);
  const avance = dibujo.animado ? Math.max(0.02, progreso) : 1;

  ctx.save();
  ctx.globalAlpha = dibujo.opacidad;

  switch (dibujo.tipo) {
    case "anillo":
      pintaAnillo(entorno, dibujo);
      break;

    case "mover":
      pintaMover(entorno, dibujo);
      break;

    case "lupa":
      pintaLupa(entorno, dibujo);
      break;

    case "difumina":
      pintaDifumina(entorno, dibujo);
      break;

    case "fuera-juego":
      pintaFueraDeJuego(entorno, dibujo);
      break;

    case "medida":
      pintaMedida(entorno, dibujo);
      break;

    case "seleccion":
      pintaSeleccion(entorno, dibujo);
      break;

    case "pasillo":
      pintaPasillo(entorno, dibujo);
      break;

    case "cono":
      pintaCono(entorno, dibujo);
      break;

    case "numero":
      pintaNumero(entorno, dibujo);
      break;

    case "flecha":
    case "linea": {
      const [a, b] = puntos;

      if (!b) break;

      pintaFlecha(entorno, dibujo, a, b);

      break;
    }

    case "muro":
      pintaMuro(entorno, dibujo);
      break;

    case "rejilla":
      pintaRejilla(entorno, dibujo);
      break;

    case "cadena":
      pintaCadena(entorno, dibujo);
      break;

    case "llamada":
      pintaLlamada(entorno, dibujo);
      break;

    case "fluor":
      pintaFluor(entorno, dibujo);
      break;

    case "haz":
      pintaHaz(entorno, dibujo);
      break;

    case "chapa":
      pintaChapaJugador(entorno, dibujo);
      break;

    case "recuento":
      pintaRecuento(entorno, dibujo);
      break;

    case "triangulo":
      pintaTriangulo(entorno, dibujo);
      break;

    case "pausa":
      pintaPausa(entorno, dibujo);
      break;

    case "libre": {
      const hasta = Math.max(2, Math.round(puntos.length * avance));

      trazaConContorno(
        entorno,
        () => {
          ctx.beginPath();
          ctx.moveTo(puntos[0].x, puntos[0].y);

          for (let i = 1; i < hasta; i += 1) {
            const medio = {
              x: (puntos[i - 1].x + puntos[i].x) / 2,
              y: (puntos[i - 1].y + puntos[i].y) / 2,
            };

            ctx.quadraticCurveTo(puntos[i - 1].x, puntos[i - 1].y, medio.x, medio.y);
          }
        },
        dibujo.color,
        grosor,
        dibujo.discontinua,
      );

      break;
    }

    case "zona": {
      if (puntos.length < 2) break;

      const traza = () => {
        ctx.beginPath();
        ctx.moveTo(puntos[0].x, puntos[0].y);
        puntos.slice(1).forEach((punto) => ctx.lineTo(punto.x, punto.y));
        ctx.closePath();
      };

      pintaRelleno(entorno, dibujo);

      /* Con dos vértices aún no hay zona: la línea se ve siempre. */
      if (puntos.length < 3 || conBorde(dibujo)) {
        trazaConContorno(entorno, traza, dibujo.color, grosor, dibujo.discontinua);
      }

      if (dibujo.texto.trim()) {
        const centro = centroide(puntos);

        pintaChapa(
          entorno,
          centro.x,
          centro.y,
          [dibujo.texto.trim()],
          dibujo.color,
          dibujo.tamano * escala * 0.72,
          "centro",
        );
      }

      break;
    }

    case "rect":
    case "elipse": {
      const [area] = areasDe(entorno, dibujo);

      if (!area) break;

      pintaRelleno(entorno, dibujo);

      if (conBorde(dibujo)) {
        trazaConContorno(
          entorno,
          () => area.traza(ctx),
          dibujo.color,
          grosor,
          dibujo.discontinua,
        );
      }

      break;
    }

    case "texto": {
      const [a, b] = puntos;

      const lineas = (dibujo.texto || "Escribe aquí").split("\n");

      const chapa = pintaChapa(
        entorno,
        a.x,
        a.y,
        lineas,
        dibujo.color,
        dibujo.tamano * escala,
      );

      /* La guía hasta lo que señala el texto, cuando se ha estirado. */
      if (b) {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(chapa.x0 + chapa.ancho, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle = conAlfa(dibujo.color, 0.85);
        ctx.lineWidth = Math.max(1.5, grosor * 0.5);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(b.x, b.y, Math.max(3, grosor * 0.9), 0, Math.PI * 2);
        ctx.fillStyle = dibujo.color;
        ctx.fill();
        ctx.restore();
      }

      break;
    }

    default:
      break;
  }

  ctx.restore();
}

/* ================================================================== */
/*  LA ESCENA ENTERA                                                   */
/* ================================================================== */

export type OpcionesPintado = {
  escena: EscenaTel;
  medidas: MedidasTel;
  /** De 0 a 1 dentro de la escena. En edición siempre 1. */
  progreso: number;
  /** El vídeo o el fotograma congelado del que salen los píxeles. */
  imagen: CanvasImageSource | null;
  imagenAncho: number;
  imagenAlto: number;
  /** El dibujo elegido, para pintarle los tiradores. */
  seleccion?: string | null;
  /** En edición se ven los vértices y las guías; al reproducir, no. */
  edicion?: boolean;
  /** La Barlow Condensed del club; sin ella se pinta con el respaldo. */
  familia?: string;
};

/**
 * Pinta una pizarra entera sobre el lienzo que se le dé.
 *
 * El orden importa y no es el de creación: primero lo que toca la imagen
 * (difuminado y lupa), después el foco —que apaga lo que hay debajo—, y sólo
 * entonces las formas y los textos, que tienen que quedar por encima de todo o
 * el propio foco se los comería.
 */
export function pintaEscena(
  ctx: CanvasRenderingContext2D,
  opciones: OpcionesPintado,
) {
  const { escena, medidas, progreso, imagen, imagenAncho, imagenAlto } = opciones;

  const entorno: Contexto = {
    ctx,
    medidas,
    escala: medidas.ancho / REFERENCIA,
    imagen,
    imagenAncho,
    imagenAlto,
    progreso,
    familia: opciones.familia || FAMILIA_RESPALDO,
  };

  ctx.clearRect(0, 0, medidas.ancho, medidas.alto);

  /* La pausa del canal va la primera: apaga TODA la imagen y lo demás va encima. */
  for (const dibujo of escena.dibujos) {
    if (dibujo.tipo === "pausa") pintaDibujo(entorno, dibujo);
  }

  const fondo = escena.dibujos.filter(
    (dibujo) => dibujo.tipo === "difumina" || dibujo.tipo === "lupa",
  );

  for (const dibujo of fondo) pintaDibujo(entorno, dibujo);

  pintaFocos(
    entorno,
    escena.dibujos.filter((dibujo) => dibujo.tipo === "foco"),
    escena.dibujos.filter(
      (dibujo) => esZona(dibujo.tipo) && modoRellenoDe(dibujo) === "foco",
    ),
  );

  for (const dibujo of escena.dibujos) {
    if (
      dibujo.tipo === "foco" ||
      dibujo.tipo === "difumina" ||
      dibujo.tipo === "lupa" ||
      dibujo.tipo === "pausa"
    ) {
      continue;
    }

    pintaDibujo(entorno, dibujo);
  }

  if (opciones.edicion && opciones.seleccion) {
    const elegido = escena.dibujos.find((dibujo) => dibujo.id === opciones.seleccion);

    if (elegido) pintaTiradores(entorno, elegido);
  }
}

function pintaTiradores(entorno: Contexto, dibujo: DibujoTel) {
  const { ctx, medidas } = entorno;

  ctx.save();

  /* Con las líneas apagadas, una guía tenue mientras está elegida: sin ella no
     se sabría dónde pinchar. No sale ni al reproducir ni en lo exportado. */
  if (dibujo.tipo === "rejilla" && dibujo.sinLineas && dibujo.puntos.length >= 4) {
    const q = dibujo.puntos.slice(0, 4).map((punto) => aPx(punto, medidas));

    trazaInteriores(ctx, homografia(q), bordesDe(dibujo, "filas"), bordesDe(dibujo, "columnas"));
    ctx.moveTo(q[0].x, q[0].y);
    q.slice(1).forEach((p) => ctx.lineTo(p.x, p.y));
    ctx.closePath();
    ctx.setLineDash([4, 6]);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  dibujo.puntos.forEach((punto) => {
    const p = aPx(punto, medidas);

    ctx.beginPath();
    ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
    ctx.fillStyle = "#0B0F14";
    ctx.fill();
    ctx.strokeStyle = "#C8A96B";
    ctx.lineWidth = 2;
    ctx.stroke();
  });

  ctx.restore();
}

/* ================================================================== */
/*  EL PNG DE UNA PIZARRA                                              */
/* ================================================================== */

/**
 * El fotograma con lo pintado encima, para llevárselo a la charla.
 *
 * Se compone a la resolución del vídeo, no a la de la pantalla: lo que se
 * enseña en el proyector no puede depender de cómo tuviera el analista la
 * ventana. Devuelve `null` si el navegador se niega a exportar el lienzo, que
 * es lo que pasa con un vídeo servido desde otro dominio sin permiso: no es un
 * fallo que deba tumbar nada, se avisa y ya.
 */
export function componeEscena(
  video: HTMLVideoElement,
  escena: EscenaTel,
  familia?: string,
  /**
   * `png` para guardar y llevar a la charla; `jpeg` para mandarlo al servidor.
   *
   * Un fotograma de 1080p en PNG son varios megas, y quemar quince pizarras
   * en un vídeo serían cincuenta megas de JSON subiendo por una petición.
   * En JPEG son unos cientos de kilobytes y, sobre un fotograma de vídeo —que
   * ya viene comprimido—, la diferencia no se ve.
   */
  formato: "png" | "jpeg" = "png",
): string | null {
  const ancho = video.videoWidth || 1280;
  const alto = video.videoHeight || 720;

  const lienzo = document.createElement("canvas");

  lienzo.width = ancho;
  lienzo.height = alto;

  const ctx = lienzo.getContext("2d");

  if (!ctx) return null;

  try {
    ctx.drawImage(video, 0, 0, ancho, alto);

    /*
    | El dibujo se pinta aparte y se pega encima, **no sobre el fotograma**.
    |
    | `pintaEscena` empieza borrando su lienzo, porque en pantalla es una capa
    | transparente por encima del `<video>`: pintarla sobre el mismo lienzo
    | que acaba de recibir el fotograma se lo llevaba por delante, y lo que
    | salía era el dibujo flotando en negro —negro, y no transparente, porque
    | esto acaba en JPEG—. Dos lienzos es además exactamente lo que hace la
    | pantalla, así que lo quemado y lo que ve el analista son lo mismo.
    */
    const capa = document.createElement("canvas");

    capa.width = ancho;
    capa.height = alto;

    const pincel = capa.getContext("2d");

    if (!pincel) return null;

    pintaEscena(pincel, {
      escena,
      medidas: { ancho, alto },
      progreso: 1,
      imagen: video,
      imagenAncho: ancho,
      imagenAlto: alto,
      edicion: false,
      familia,
    });

    ctx.drawImage(capa, 0, 0);

    return formato === "jpeg"
      ? lienzo.toDataURL("image/jpeg", 0.92)
      : lienzo.toDataURL("image/png");
  } catch (error) {
    console.warn("[telestración] no se ha podido componer el PNG", error);

    return null;
  }
}
