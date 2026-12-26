/*
|--------------------------------------------------------------------------
| PDF DEL ONCE PROBABLE DEL RIVAL
|--------------------------------------------------------------------------
|
| El botón flotante de exportar captura la pantalla y la mete en el PDF como
| una imagen: sirve para llevarse una ficha tal y como se ve, pero ahí no
| queda nada en lo que se pueda pulsar. Y de este documento se pide justo eso
| —abrir la ficha del jugador o su vídeo desde el propio PDF, en el móvil, de
| camino al campo—, así que se dibuja a mano con jsPDF: texto vectorial,
| enlaces de verdad y un diseño pensado para la hoja, no un recorte de la
| pantalla.
|
| De cada jugador sale **la misma ficha que se abre al pulsarlo en la app**:
| foto y dorsal, posición y rol, la banda de datos, el panel «en datos» —cómo
| juega contra los de su puesto (Wyscout), sus tres últimas temporadas con
| escudos (BeSoccer), lo de su puesto en Opta (con lo que más destaca frente
| a su puesto) y su balón parado—, la franja de etiquetas y el análisis en tres columnas —fortalezas
| en verde, por dónde se le gana en rojo, y quién es (características y
| observaciones) en la tercera—. Las columnas de la tabla salen del módulo que
| también usa la pantalla (`lib/rivals/stats-table.ts`) y lo de Wyscout y Opta
| lo resuelve `lib/rivals/once-pdf-datos.ts` con las mismas cuentas que la
| ficha de pantalla. El mapa «zona estimada por posición» se quitó el
| 25/12/2026: no era un dato medido.
|
| La portada no manda fuera del documento: pulsar a un jugador —en el campo o
| en la lista— salta a la página donde está su ficha, dentro del propio PDF.
| Es lo que se pide de camino al campo, donde no siempre hay cobertura para
| abrir la app. De hecho el PDF no enlaza a la app en ninguna ficha: el único
| enlace que sale fuera es «Ver vídeo», que abre el vídeo de YouTube del
| jugador. Se repite como chapa en el campograma, porque es lo que más se
| busca con el dedo.
|
| De la ficha también se vuelve: cada tarjeta lleva su botón «Volver al once»
| en su esquina de arriba a la derecha —lo primero que se ve al aterrizar en
| ella desde el campo— y el pie de cada hoja repite el mismo salto. En el
| móvil, que es donde se lee esto, el «atrás» del visor no se encuentra a la
| primera.
|
| El mismo molde monta dos documentos: el once probable de siempre y el
| **informe para el portero**, con los jugadores que el entrenador elige de
| ese once. Cambian los rótulos y el nombre del archivo, nada más (ver
| `VARIANTES`).
|
| El módulo **no sabe nada de la hoja ni del estado de la página**: recibe a
| los jugadores ya resueltos (posición, etiquetas, estadísticas y enlaces) y
| sólo se ocupa de pintarlos. Quien los prepara es `app/rivals/page.tsx`, que
| es donde viven el catálogo de etiquetas y la clasificación por líneas.
*/

import type { Theme } from "@/lib/theme";

import { highlightSeason, type RivalSeasonStats } from "@/lib/rivals/stats";

import { columnasTemporada } from "@/lib/rivals/stats-table";

import type { OncePos } from "@/lib/rivals/once";

import {
  FAMILIA_BARLOW,
  FAMILIA_RESPALDO,
  registraBarlow,
} from "@/lib/rivals/pdf-fuente";

/*
| Quién va dónde en el campo no se decide aquí: lo reparte `once-campo`, que
| es el mismo motor que mueve el pop-up de antes de exportar. Lo que se ve al
| arrastrar tiene que ser lo que salga en la hoja.
*/
import { pieChapa } from "@/lib/rivals/pie";

import {
  LINEA_LABEL,
  LINEA_ORDEN,
  reparteCampo,
  reparteLinea,
  type OnceLinea,
} from "@/lib/rivals/once-campo";

export type OncePdfEstado = "titular" | "duda";

export type OncePdfLinea = OnceLinea;

export type OncePdfTag = {
  label: string;
  tone: "fortaleza" | "debilidad";
};

export type OncePdfEnlace = {
  label: string;
  url: string;
};

/** Cada cuadradito de la banda de datos de la ficha ("Edad · 24"). */
export type OncePdfDato = {
  label: string;
  valor: string;
};

/** Una barra de «Cómo juega»: la métrica, su cifra y su percentil contra los de su puesto. */
export type OncePdfBarra = {
  nombre: string;
  /** Ya con su unidad («38,5 %», «1,2/90'»). */
  cifra: string;
  percentil: number;
  /** De cuántas acciones sale («13 de 34»), si se sabe. */
  detalle?: string;
};

/** «Cómo juega» (Wyscout): fuertes y flojos entre las métricas de su puesto. */
export type OncePdfJuego = {
  fuertes: OncePdfBarra[];
  flojos: OncePdfBarra[];
  /** La base en pequeño: contra cuántos, cuántos minutos, fuente y «tendencia». */
  base: string;
};

/** Una cifra suelta de la franja de Opta («Goles · xG» → «5 · 3,1»). */
export type OncePdfCifra = {
  label: string;
  valor: string;
  detalle?: string;
  /** Una de «lo que más destaca»: el percentil del detalle va en verde. */
  destaca?: boolean;
};

/**
 * Lo que la ficha sabe del jugador además de la hoja y BeSoccer (25/12/2026):
 * lo resuelve `lib/rivals/once-pdf-datos.ts`. Todo es opcional: lo que no
 * tiene dato no viene y no se pinta.
 */
export type OncePdfExtras = {
  juego?: OncePdfJuego;
  opta?: { cifras: OncePdfCifra[]; base: string };
  /** Líneas de balón parado ya escritas («Saca córners: 23 · 6 acaban en remate»). */
  abp?: string[];
  /**
   * Dónde toca el balón esta temporada (Opta, 26/12/2026): toques por celda de
   * una rejilla `columnas × filas`, celda = fila × columnas + columna. La
   * columna 0 es su portería y la última la rival; la fila 0, la banda
   * DERECHA del que ataca (la y de Opta). Sólo con 100 toques o más.
   */
  mapa?: { celdas: number[]; columnas: number; filas: number; toques: number };
};

export type OncePdfPlayer = OncePdfExtras & {
  /** Sólo para ordenar y depurar; no se pinta. */
  clave: string;
  dorsal: string;
  /** Nombre deportivo: el que se lee en el campograma. */
  nombre: string;
  /** Nombre completo de la hoja. Se pinta si aporta algo sobre el anterior. */
  nombreCompleto: string;
  /** Código corto de la posición (POR, DFC, MP…). */
  posCode: string;
  /** La posición tal y como está escrita en la hoja. */
  posicion: string;
  /** Segunda posición ya formateada ("2ª LI"), si aporta algo. */
  segunda: string;
  /** Rol en el equipo, tal cual lo escribe la hoja. */
  rol: string;
  /**
   * Pie dominante, tal y como lo escribe la hoja: se normaliza al pintarlo.
   *
   * Va suelto y no sólo dentro de `datos`, que es la banda de la ficha,
   * porque el campograma también lo pinta: por dónde se perfila un extremo o
   * hacia dónde sale un lateral se mira en el campo, no en la ficha.
   */
  pie: string;
  linea: OncePdfLinea | null;
  /** Color de la línea, en hexadecimal. */
  color: string;
  estado: OncePdfEstado;
  /**
   * Si se pinta en el campo. El titular siempre; la duda, sólo cuando se ha
   * metido en el pop-up de antes de exportar. Quien no entra sigue teniendo
   * su sitio en la lista de la derecha y su ficha, como siempre.
   */
  enCampo: boolean;
  /** URL de la foto de la ficha. Se descarga al montar el documento. */
  foto: string;
  /** Edad, altura, pie… ya limpios y en el orden en que se leen. */
  datos: OncePdfDato[];
  /** Slot (`por`, `ld`, `mc`…) y banda a la que tira. El PDF ya no pinta el mapa de zona (25/12/2026). */
  slot: string | null;
  side: -1 | 0 | 1;
  /** BeSoccer da columnas distintas a los porteros. */
  portero: boolean;
  /** De la más reciente a la más antigua, como en la ficha de pantalla. */
  temporadas: RivalSeasonStats[];
  /**
   * La temporada en curso ("2026/27"), la que trae el documento.
   *
   * Decide **qué fila se resalta** en la tabla de temporadas. Va aquí, en el
   * jugador, y no en el documento, porque el objeto del jugador es el que
   * viaja hasta el fondo del dibujo: así no hay que pasarla de mano en mano
   * por media docena de funciones.
   */
  temporadaActual?: string;
  tags: OncePdfTag[];
  caracteristicas: string;
  fortalezas: string;
  debilidades: string;
  observaciones: string;
  /**
   * Su ficha dentro de la app. La ficha del PDF ya no enlaza a ella: sólo se
   * usa como red de seguridad en el campograma, si un jugador se quedara sin
   * página propia y el salto interno no tuviera adónde ir.
   */
  ficha: string;
  /** Vídeo del jugador. Sin él, el botón no se pinta. */
  video: string;
  /** Lo demás que se pueda abrir: informe, BeSoccer… */
  enlaces: OncePdfEnlace[];
};

/**
 * Apunta un rectángulo de la portada que tiene que saltar a la ficha de un
 * jugador.
 *
 * El salto no se puede escribir mientras se pinta el campo: las fichas van
 * después y todavía no se sabe en qué página cae cada una. Se guarda el hueco
 * y se resuelve al final, volviendo a la página 1 con `doc.setPage`.
 */
type Ancla = (clave: string, x: number, y: number, w: number, h: number) => void;

export type OncePdfData = {
  equipo: string;
  /**
   * Escudo del rival, para la cabecera de la portada.
   *
   * Sale del documento de estadísticas (`equipos`), no de la hoja. Sin él la
   * cabecera queda como estaba, con el nombre pegado al margen: un documento
   * de estadísticas anterior al escudo no puede dejar el PDF a medias.
   */
  escudo?: string;
  jugadores: OncePdfPlayer[];
  /**
   * El tema con el que se está viendo la app. El documento sale igual: en
   * modo noche, oscuro; en modo día, sobre papel blanco. Sin él manda el
   * oscuro, que es el diseño original.
   */
  tema?: Theme;
  /**
   * Dónde ha dejado el entrenador a cada uno en el pop-up de antes de
   * exportar, en tanto por uno del campo. Quien no venga aquí se coloca solo
   * con su línea.
   */
  campo?: Record<string, OncePos>;
  /**
   * Qué hoja se está montando. Sin ella, la de siempre: el once probable.
   *
   * Sólo cambia lo que se lee —título, rótulos y nombre del archivo—; el
   * dibujo es el mismo (ver `VARIANTES`).
   */
  variante?: OncePdfVariante;
};

/*
|--------------------------------------------------------------------------
| PALETA
|--------------------------------------------------------------------------
| La misma de la app, resuelta a color sólido: las capas translúcidas se
| mezclan aquí contra su fondo y se pintan ya planas. Un PDF lleno de
| transparencias pesa más, tarda en abrirse en el móvil y algunos visores lo
| imprimen mal.
|
| Hay dos, una por tema. El documento tiene que salir como se está viendo la
| plataforma: quien trabaja en modo día no quiere que le llegue una hoja negra
| —ni gastarse el tóner en imprimirla—, y quien trabaja de noche no quiere un
| fogonazo blanco al abrirla en el móvil de camino al campo.
|
| `realce` dice hacia dónde separar un color de su fondo: hacia el blanco
| sobre oscuro, hacia el negro sobre claro. Es lo que hace `realza()`.
*/

export type OncePaleta = {
  fondo: string;
  panel: string;
  panelHondo: string;
  borde: string;
  bordeSuave: string;
  tinta: string;
  tintaMedia: string;
  tintaTenue: string;
  /**
   * El color con el que firma la casa: filo de la cabecera, rótulos de
   * sección y chapa del dorsal.
   *
   * Se sigue llamando `oro` porque es el papel que hacía antes, pero en la
   * plantilla del club ese sitio lo ocupa el rosa.
   */
  oro: string;
  /** El rosa de los filos, en su tono pleno: se pinta, no se lee. */
  rosa: string;
  /** El crema de la tinta de las chapas y del papel de los paneles. */
  crema: string;
  verde: string;
  ambar: string;
  rojo: string;
  /**
   * Un color por línea del equipo, en la familia de la plantilla.
   *
   * La app pinta las líneas con la paleta de pantalla —ámbar, celeste, menta,
   * salmón—, que sobre el papel crema de este documento suena a otra casa. El
   * documento las traduce a sus cuatro colores.
   */
  linea: Record<OncePdfLinea, string>;
  cesped: string;
  /** Franjas de siega: el césped un punto por encima o por debajo. */
  siega: string;
  lineaCampo: string;
  realce: 1 | -1;
};

/*
| La de noche es la misma plantilla con la luz apagada: el papel se va al
| fondo del azul y el crema pasa de ser el color de los paneles a ser el de la
| tinta. Los tres colores de la casa siguen siendo los mismos, sólo que
| aclarados lo justo para separarse del azul.
*/
const PALETA_NOCHE: OncePaleta = {
  fondo: "#0B1730",
  panel: "#132444",
  panelHondo: "#0E1C38",
  borde: "#27395C",
  bordeSuave: "#1B2C4C",
  tinta: "#F7F4EC",
  tintaMedia: "#A3B0C8",
  tintaTenue: "#6E7E9B",
  oro: "#F6AFB6",
  rosa: "#F6AFB6",
  crema: "#F7F4EC",
  verde: "#5FCB9B",
  ambar: "#E7B87A",
  rojo: "#EF9AA6",
  linea: {
    portero: "#E7B87A",
    defensa: "#8FB6E8",
    medio: "#5FCB9B",
    ataque: "#F6AFB6",
  },
  cesped: "#0F2A20",
  siega: "#143327",
  lineaCampo: "#3B6353",
  realce: 1,
};

/*
| El modo día **es la plantilla**: papel blanco, verde 1B3A2E, azul 0F1E3D,
| crema F7F4EC en los paneles y el filo rosa de la cabecera. Es el mismo
| lenguaje de `public/INDIVIDUAL.pptx`, para que el once probable y el
| análisis individual de un jugador se vean como dos hojas del mismo informe
| y no como dos documentos de dos sitios.
|
| El papel es blanco puro y no el crema: el crema es el color de los paneles,
| y si el fondo también lo fuera las tarjetas dejarían de verse. Y la tinta
| es el azul y no el verde —una hoja entera de texto verde cansa—; el verde
| se guarda para lo que manda: titulares, fortalezas y el rótulo de la casa.
*/
const PALETA_DIA: OncePaleta = {
  fondo: "#FFFFFF",
  panel: "#F7F4EC",
  panelHondo: "#EFEADD",
  borde: "#D9D2C2",
  bordeSuave: "#E8E2D5",
  tinta: "#0F1E3D",
  tintaMedia: "#4C5B78",
  tintaTenue: "#8492AB",
  oro: "#A85B6C",
  rosa: "#F6AFB6",
  crema: "#F7F4EC",
  verde: "#1B3A2E",
  ambar: "#8A6A2C",
  rojo: "#9B2C3B",
  linea: {
    portero: "#8A6A2C",
    defensa: "#22456F",
    medio: "#1B3A2E",
    ataque: "#A85B6C",
  },
  cesped: "#E8EEE6",
  siega: "#DBE4D9",
  lineaCampo: "#8FA697",
  realce: -1,
};

/*
| Paleta viva del documento que se está montando. Es estado de módulo y no un
| parámetro porque la firman las cuarenta funciones de dibujo: pasarla a mano
| por todas no aportaría nada. `buildOncePdf` la fija antes de pintar el
| primer trazo —y antes de recortar las fotos, que también miran el fondo—.
*/
let C: OncePaleta = PALETA_NOCHE;

/**
 * La paleta del documento, para quien quiera enseñarla antes de imprimirla.
 *
 * La usa el pop-up de antes de exportar: si la vista previa se pintara con
 * los colores de la pantalla, el campo que se ve al arrastrar no sería el que
 * sale en la hoja —y el pop-up está justo para eso—.
 */
export function paletaOnce(tema?: Theme): OncePaleta {
  return tema === "light" ? PALETA_DIA : PALETA_NOCHE;
}

function estadoColor(estado: OncePdfEstado) {
  return estado === "titular" ? C.verde : C.ambar;
}

/**
 * El color con el que se pinta a un jugador: el de su línea, en la familia
 * del documento.
 *
 * `OncePdfPlayer.color` sigue llegando de la página —es el de la pantalla— y
 * se usa de red de seguridad para quien no tiene línea reconocible, que en el
 * campo tampoco tiene sitio.
 */
function colorLinea(jugador: OncePdfPlayer) {
  return jugador.linea ? C.linea[jugador.linea] : jugador.color;
}

const ESTADO_LABEL: Record<OncePdfEstado, string> = {
  titular: "TITULAR",
  duda: "DUDA",
};

/** Lo que se lee en el botón que sale fuera del documento. */
const BOTON_VIDEO = "Ver vídeo";

/*
|--------------------------------------------------------------------------
| VARIANTES DEL DOCUMENTO
|--------------------------------------------------------------------------
| El mismo molde sirve para dos hojas distintas, y sólo cambian los rótulos:
|
|   · el **once probable**, que es el documento de siempre —el equipo entero
|     tal y como se espera que salga—, y
|   · el **informe para el portero**, con los jugadores que el entrenador
|     elige de ese once: quién le va a tirar, cómo y por dónde.
|
| Lo que se dibuja —portada, campo, fichas— es idéntico a posta: el segundo
| documento se lee al lado del primero y no puede parecer de otra casa. Aquí
| sólo se guarda cómo se llama cada cosa en cada uno.
*/

export type OncePdfVariante = "once" | "portero";

type VarianteConfig = {
  /** Bajo el nombre del rival, en la portada. */
  subtitulo: string;
  /** Rótulo de la hoja donde empiezan las fichas. */
  fichas: string;
  /** Rótulo del bloque de la derecha de la portada, el de los titulares. */
  lista: string;
  /** Lo que se lee en el botón que devuelve a la portada. */
  volver: string;
  /** Con lo que empieza el nombre del archivo. */
  archivo: string;
};

const VARIANTES: Record<OncePdfVariante, VarianteConfig> = {
  once: {
    subtitulo: "Once probable",
    fichas: "FICHAS DEL ONCE PROBABLE",
    lista: "EL ONCE",
    volver: "Volver al once",
    archivo: "once-probable",
  },
  portero: {
    subtitulo: "Informe para el portero",
    fichas: "FICHAS PARA EL PORTERO",
    lista: "TITULARES",
    volver: "Volver al resumen",
    archivo: "informe-portero",
  },
};

/** La variante que se está montando. La fija `buildOncePdf`, como la paleta. */
let V: VarianteConfig = VARIANTES.once;

/*
|--------------------------------------------------------------------------
| MEDIDAS
|--------------------------------------------------------------------------
*/

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGEN = 36;
const CONTENT_W = PAGE_W - MARGEN * 2;
const PIE_H = 30;

/** Última línea de base que puede ocupar el contenido de una página. */
const FONDO_PAGINA = PAGE_H - MARGEN - PIE_H;

/* Portada: el campo a la izquierda y el resumen del once a la derecha. El
   campo ocupa casi toda la altura útil de la hoja; con menos, la portada se
   quedaba con un palmo de negro debajo. */
const CAMPO_W = 344;
const CAMPO_H = 632;
const COL_X = MARGEN + CAMPO_W + 18;
const COL_W = CONTENT_W - CAMPO_W - 18;

/* Ficha: aire interior, foto cuadrada como la del pop-up y banda de datos. */
const PAD = 14;
const FOTO = 76;
const DATO_H = 21;
const DATO_GAP = 5;

/** Dónde empieza la columna de la derecha de la cabecera, y cuánto mide. */
const CAB_X = PAD + FOTO + PAD;
const CAB_W = CONTENT_W - CAB_X - PAD;

/*
| El mapa «zona estimada por posición» (66 × 99 pt) se quitó el 25/12/2026:
| no era un dato medido y se comía el sitio de lo que sí lo es. En su hueco
| va «Cómo juega» (Wyscout), y debajo la franja de Opta y la de balón parado.
*/

/*
| El mapa de toques (26/12/2026, el analista: «su mapita de calor de por dónde
| ha jugado más»). Va en la cabecera, a la derecha, debajo de la chapa de
| estado y de «Volver al once»: ese hueco estaba vacío y así la ficha no
| crece. Campo en horizontal (105 × 68) con su portería a la izquierda y la
| flecha de ataque hacia la derecha.
*/
const MAPA_W = 92;
const MAPA_H = 60;
/** Dónde empieza el campo, desde el borde superior de la tarjeta (el rótulo va encima). */
const MAPA_TOP = 39;
const ROTULO_MAPA = "Dónde toca el balón · Opta";

/*
| Temporadas en el PDF: las tres últimas (la pantalla enseña cinco). Lo que
| dice algo antes de un partido es de dónde viene y cuánto juega ahora; la
| cuarta y la quinta temporada no cambian nada el lunes (jueces, 25/12/2026).
*/
const TEMPORADAS_PDF = 3;

/** Alto de una fila de «Cómo juega». */
const JUEGO_FILA = 11.5;
/** Alto de la franja de cifras de Opta (rótulo, valor y detalle). */
const OPTA_CELDA = 24;
/** Alto de una fila de chapas de balón parado. */
const ABP_FILA = 15;

const TABLA_CABECERA = 12;
/*
| Alto de una fila del historial. Eran 15 pt con el club escrito a 5 pt bajo
| la temporada; ahora el club manda —escudo y nombre legible—, y la fila
| necesita dos pt más.
*/
const TABLA_FILA = 17;

/** Lado del escudo del club dentro de la fila. */
const ESCUDO_FILA = 9;

/**
 * Tope de líneas de cada texto de análisis.
 *
 * Sin tope, una ficha con cuatro párrafos largos crece más que la hoja y se
 * parte por la mitad. Lo que sobra se corta con puntos suspensivos y sigue
 * estando entero en la app, a un toque de «Más información».
 *
 * Eran diez con los textos a media hoja de ancho; en tres columnas la misma
 * cantidad de texto ocupa más líneas, así que el tope sube a catorce para
 * cortar por donde cortaba antes.
 */
const MAX_LINEAS_BLOQUE = 14;

/*
|--------------------------------------------------------------------------
| COLOR
|--------------------------------------------------------------------------
*/

type RGB = [number, number, number];

function hexToRgb(hex: string): RGB {
  const limpio = hex.replace("#", "");

  const entero = parseInt(
    limpio.length === 3
      ? limpio
          .split("")
          .map((letra) => letra + letra)
          .join("")
      : limpio,
    16,
  );

  return [(entero >> 16) & 255, (entero >> 8) & 255, entero & 255];
}

/** Un color translúcido ya aplastado contra su fondo. */
function mezcla(color: string | RGB, fondo: string | RGB, alfa: number): RGB {
  const frente = typeof color === "string" ? hexToRgb(color) : color;
  const detras = typeof fondo === "string" ? hexToRgb(fondo) : fondo;

  return [
    Math.round(frente[0] * alfa + detras[0] * (1 - alfa)),
    Math.round(frente[1] * alfa + detras[1] * (1 - alfa)),
    Math.round(frente[2] * alfa + detras[2] * (1 - alfa)),
  ];
}

/**
 * Separa un color de su fondo hasta que se lea.
 *
 * Los colores de línea están pensados para chapas con fondo translúcido; en
 * texto plano sobre el panel algunos —el azul de la defensa— se quedan justos.
 * En modo noche eso se arregla aclarando; en modo día, oscureciendo.
 *
 * Sobre papel se empuja un 60 % más: el mismo salto que basta contra el negro
 * se queda corto contra el blanco, donde el ojo perdona mucho menos.
 */
function realza(color: string, cantidad: number): RGB {
  const [r, g, b] = hexToRgb(color);

  const destino = C.realce > 0 ? 255 : 0;
  const paso = C.realce > 0 ? cantidad : Math.min(0.75, cantidad * 1.6);

  return [
    Math.round(r + (destino - r) * paso),
    Math.round(g + (destino - g) * paso),
    Math.round(b + (destino - b) * paso),
  ];
}

/*
|--------------------------------------------------------------------------
| DIBUJO
|--------------------------------------------------------------------------
| De jsPDF se usa una porción pequeña y siempre igual, así que estos ayudantes
| evitan repetir la conversión de color en cada trazo.
*/

type Doc = import("jspdf").jsPDF;

type Estilo = "normal" | "semibold" | "bold" | "italic";

/*
|--------------------------------------------------------------------------
| TIPOGRAFÍA
|--------------------------------------------------------------------------
| La familia viva del documento, igual que `C` con los colores. La fija
| `buildOncePdf` cuando ya sabe si ha podido incrustar Barlow Condensed
| (`lib/rivals/pdf-fuente.ts`); si no ha podido, se queda Helvetica y el
| documento sale igual, sólo que con otra letra.
*/
let FAMILIA: string = FAMILIA_RESPALDO;

/*
| Cuánto hay que subir el cuerpo al cambiar de letra.
|
| Barlow Condensed es estrecha **y** de ojo pequeño: los mismos 7 pt que en
| Helvetica se leen un escalón por debajo, y este documento se abre en un
| móvil de camino al campo. Se corrige aquí y no en las cincuenta y ocho
| llamadas a `fuente()`, que además tendrían que volver atrás si algún día no
| hay fuente que incrustar.
*/
let ESCALA_LETRA = 1;

/**
 * Estilo que existe de verdad en la familia puesta.
 *
 * De Barlow Condensed se incrustan tres pesos y ninguno cursivo: en la
 * plantilla del club no hay cursivas, y las dos que usa este documento —los
 * pies del mapa de zona— pasan a la redonda sin perder nada. Helvetica, al
 * revés, no tiene *semibold*.
 */
function estiloReal(estilo: Estilo): string {
  if (FAMILIA === FAMILIA_RESPALDO) {
    return estilo === "semibold" ? "bold" : estilo;
  }

  return estilo === "italic" ? "normal" : estilo;
}

function fill(doc: Doc, color: string | RGB) {
  const [r, g, b] = typeof color === "string" ? hexToRgb(color) : color;

  doc.setFillColor(r, g, b);
}

function stroke(doc: Doc, color: string | RGB, grosor = 0.6) {
  const [r, g, b] = typeof color === "string" ? hexToRgb(color) : color;

  doc.setDrawColor(r, g, b);
  doc.setLineWidth(grosor);
}

function ink(doc: Doc, color: string | RGB) {
  const [r, g, b] = typeof color === "string" ? hexToRgb(color) : color;

  doc.setTextColor(r, g, b);
}

function fuente(doc: Doc, tamano: number, estilo: Estilo = "normal") {
  doc.setFont(FAMILIA, estiloReal(estilo));
  doc.setFontSize(tamano * ESCALA_LETRA);
}

/** Ancho real del texto con la fuente que esté puesta ahora mismo. */
function ancho(doc: Doc, texto: string) {
  return doc.getTextWidth(texto);
}

/** Recorta con puntos suspensivos si no cabe. */
function recorta(doc: Doc, texto: string, maxW: number) {
  if (ancho(doc, texto) <= maxW) return texto;

  let corte = texto;

  while (corte.length > 1 && ancho(doc, `${corte}…`) > maxW) {
    corte = corte.slice(0, -1);
  }

  return `${corte.trimEnd()}…`;
}

/**
 * Rótulo en mayúsculas espaciadas, como los de la app.
 *
 * jsPDF no tiene `letter-spacing`, así que se separa letra a letra. Sólo para
 * rótulos cortos: en un párrafo saldría carísimo en tamaño de archivo.
 */
function rotulo(doc: Doc, texto: string, x: number, y: number, espaciado = 1.1) {
  let cursor = x;

  for (const letra of texto.toUpperCase()) {
    doc.text(letra, cursor, y);
    cursor += ancho(doc, letra) + espaciado;
  }
}

/** Lo que ocupará ese rótulo, para reservarle sitio antes de pintarlo. */
function anchoRotulo(doc: Doc, texto: string, espaciado = 1.1) {
  return [...texto.toUpperCase()].reduce(
    (total, letra) => total + ancho(doc, letra) + espaciado,
    0,
  );
}

/**
 * Chapa redondeada con texto dentro. Devuelve lo que ha ocupado de ancho.
 *
 * La chapa de la plantilla es **maciza**: el color entero de fondo y el texto
 * en crema. Es lo que se ve desde el fondo de la sala, y lo que hace que una
 * hoja del club se reconozca de un vistazo.
 *
 * Con `suave` se pinta la versión teñida de antes —color al 16 % sobre el
 * papel, filo y texto del propio color—. Es para las tiras largas: una fila
 * de ocho etiquetas macizas deja de ser información y pasa a ser un muro de
 * color.
 */
function chapa(
  doc: Doc,
  texto: string,
  x: number,
  y: number,
  opciones: {
    color: string;
    fondo?: string;
    tamano?: number;
    alto?: number;
    padding?: number;
    suave?: boolean;
  },
) {
  const {
    color,
    fondo = C.panel,
    tamano = 6.5,
    alto = 11,
    padding = 5,
    suave = false,
  } = opciones;

  fuente(doc, tamano, "semibold");

  const w = ancho(doc, texto) + padding * 2;

  if (suave) {
    fill(doc, mezcla(color, fondo, 0.16));
    stroke(doc, mezcla(color, fondo, 0.45), 0.5);
    doc.roundedRect(x, y, w, alto, alto / 2, alto / 2, "FD");

    ink(doc, realza(color, 0.25));
  } else {
    fill(doc, color);
    doc.roundedRect(x, y, w, alto, alto / 2, alto / 2, "F");

    /* La tinta de la chapa es el crema de la plantilla; de noche, el azul del
       papel, que es lo que hace de tinta cuando el color es claro. */
    ink(doc, C.realce === 1 ? C.fondo : C.crema);
  }

  doc.text(texto, x + padding, y + alto / 2 + tamano * 0.36);

  return w;
}

/**
 * Flechita de «se abre fuera».
 *
 * El carácter ↗ no existe en la codificación de las fuentes estándar de PDF y
 * saldría como un cuadro, así que se dibuja con tres trazos.
 */
function flechaExterna(doc: Doc, x: number, y: number, lado: number, color: RGB) {
  stroke(doc, color, 0.7);

  doc.line(x, y + lado, x + lado, y);
  doc.line(x + lado * 0.35, y, x + lado, y);
  doc.line(x + lado, y, x + lado, y + lado * 0.65);
}

/** Triangulito de «reproducir»: el del botón y la chapa de vídeo. */
function trianguloPlay(
  doc: Doc,
  x: number,
  y: number,
  lado: number,
  color: string | RGB,
) {
  fill(doc, color);

  doc.triangle(x, y, x, y + lado, x + lado * 0.86, y + lado / 2, "F");
}

/**
 * Punta hacia arriba: la del botón de vuelta, en la ficha y en el pie.
 *
 * Como la flechita de «se abre fuera», se dibuja: «↑» no existe en la
 * codificación de las fuentes estándar de PDF y saldría como un cuadro.
 */
function trianguloArriba(
  doc: Doc,
  x: number,
  y: number,
  lado: number,
  color: string | RGB,
) {
  fill(doc, color);

  doc.triangle(
    x + lado / 2,
    y,
    x,
    y + lado * 0.88,
    x + lado,
    y + lado * 0.88,
    "F",
  );
}

/**
 * Botón con enlace de verdad: el que abre el vídeo del jugador.
 *
 * Devuelve lo que ha ocupado de ancho, para poder encadenar los siguientes.
 */
function botonEnlace(
  doc: Doc,
  texto: string,
  url: string,
  x: number,
  y: number,
  opciones: {
    color: string;
    /** Relleno sólido: el botón que manda de la fila. */
    solido?: boolean;
    /** Triangulito de play delante del texto, para el de vídeo. */
    play?: boolean;
    fondo?: string;
    alto?: number;
  },
) {
  const {
    color,
    solido = false,
    play = false,
    fondo = C.panel,
    alto = 17,
  } = opciones;

  fuente(doc, 7.5, "bold");

  const icono = play ? 11 : 0;
  const w = ancho(doc, texto) + 26 + icono;

  if (solido) {
    fill(doc, realza(color, 0.04));
    stroke(doc, realza(color, 0.3), 0.6);
  } else {
    fill(doc, mezcla(color, fondo, 0.12));
    stroke(doc, mezcla(color, fondo, 0.45), 0.6);
  }

  doc.roundedRect(x, y, w, alto, alto / 2, alto / 2, "FD");

  const tintaBoton: RGB = solido ? hexToRgb(C.fondo) : realza(color, 0.2);

  if (play) trianguloPlay(doc, x + 10, y + alto / 2 - 3.4, 6.8, tintaBoton);

  ink(doc, tintaBoton);
  doc.text(texto, x + 10 + icono, y + alto / 2 + 2.6);

  flechaExterna(doc, x + w - 14, y + alto / 2 - 2.6, 5, tintaBoton);

  doc.link(x, y, w, alto, { url });

  return w;
}

/** Lo que ocupa el botón de vuelta. Se necesita antes de pintarlo, para
 *  poder alinearlo a la derecha de la fila. */
function anchoBotonVolver(doc: Doc) {
  fuente(doc, 7.5, "bold");

  return ancho(doc, V.volver) + 31;
}

/**
 * Botón de vuelta al campograma, el de cada ficha.
 *
 * No sale del documento: salta a la portada, que siempre es la página 1. Al
 * revés que los saltos del campo —que tienen que esperar a saber en qué
 * página cae cada ficha—, este destino se conoce de antemano y se puede
 * escribir mientras se pinta.
 *
 * Va perfilado y en tinta media, no macizo: es el camino de vuelta, no lo que
 * se viene a buscar a la ficha. El que manda en la ficha sigue siendo el
 * vídeo, que va abajo con los demás enlaces.
 */
function botonVolver(doc: Doc, x: number, y: number, alto = 17) {
  const w = anchoBotonVolver(doc);
  const color = C.tintaMedia;

  fill(doc, mezcla(color, C.panel, 0.12));
  stroke(doc, mezcla(color, C.panel, 0.45), 0.6);
  doc.roundedRect(x, y, w, alto, alto / 2, alto / 2, "FD");

  const tintaBoton = realza(color, 0.2);

  trianguloArriba(doc, x + 10, y + alto / 2 - 3.2, 6.4, tintaBoton);

  ink(doc, tintaBoton);
  doc.text(V.volver, x + 21, y + alto / 2 + 2.6);

  doc.link(x, y, w, alto, { pageNumber: 1, top: 0 });

  return w;
}

/*
|--------------------------------------------------------------------------
| FOTOS
|--------------------------------------------------------------------------
| Las fotos de los rivales son de BeSoccer, y ese CDN no manda cabeceras CORS:
| leerlas directamente contamina el `<canvas>` y `toDataURL()` revienta. Por
| eso pasan por `/api/rivals/foto`, que las sirve desde el mismo origen.
|
| Una foto que no se puede descargar **no** puede tumbar el PDF: se queda sin
| ella y en su hueco va la silueta, igual que en la ficha de pantalla.
*/

/** Lado en píxeles al que se normaliza la foto antes de meterla en el PDF. */
const FOTO_PX = 220;

/*
| Los escudos del historial de clubes van a un lado del nombre y se pintan a 9
| pt: con 64 px de lienzo sobran para que no se vean los dientes al imprimir,
| y pesan una décima parte de lo que pesaría un retrato.
*/
const ESCUDO_PX = 64;

/*
| El escudo del rival que firma la cabecera se pinta a 46 pt, cinco veces más
| grande que los del historial, así que necesita su propio lienzo: con 64 px
| se le verían los dientes en cuanto alguien imprima la hoja.
*/
const ESCUDO_CABECERA_PX = 200;

/** Lado del escudo del rival en la cabecera de la portada. */
const ESCUDO_CABECERA = 46;

type FotoCache = Map<string, string>;

/**
 * Descarga una imagen y la deja lista para el PDF.
 *
 * `encaje` decide qué hacer cuando no es cuadrada: los retratos se recortan
 * (`cover`, el `object-cover` de la ficha) y los escudos se encajan enteros
 * (`contain`), porque a un escudo recortado se le va justo la parte por la que
 * se reconoce.
 */
async function cargaImagen(
  url: string,
  lado: number,
  encaje: "cover" | "contain",
  fondo: string = C.panelHondo,
): Promise<string | null> {
  const respuesta = await fetch(
    `/api/rivals/foto?url=${encodeURIComponent(url)}`,
  );

  if (!respuesta.ok) return null;

  const blob = await respuesta.blob();
  const objectUrl = URL.createObjectURL(blob);

  try {
    const imagen = await new Promise<HTMLImageElement>((resolve, reject) => {
      const elemento = new Image();

      elemento.onload = () => resolve(elemento);
      elemento.onerror = () => reject(new Error("Foto ilegible"));
      elemento.src = objectUrl;
    });

    if (!imagen.naturalWidth || !imagen.naturalHeight) return null;

    const lienzo = document.createElement("canvas");

    lienzo.width = lado;
    lienzo.height = lado;

    const ctx = lienzo.getContext("2d");

    if (!ctx) return null;

    fillLienzo(ctx, lado, fondo);

    const escalas = [
      lado / imagen.naturalWidth,
      lado / imagen.naturalHeight,
    ];

    const escala =
      encaje === "cover" ? Math.max(...escalas) : Math.min(...escalas);

    const w = imagen.naturalWidth * escala;
    const h = imagen.naturalHeight * escala;

    ctx.drawImage(imagen, (lado - w) / 2, (lado - h) / 2, w, h);

    /* JPEG y no PNG: son fotos, y once retratos en PNG multiplican por cinco
       lo que pesa el documento que luego se manda por WhatsApp. */
    return lienzo.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/** Fondo del recorte, para las imágenes con transparencia o proporción rara. */
function fillLienzo(
  ctx: CanvasRenderingContext2D,
  lado: number,
  color: string,
) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, lado, lado);
}

/*
| Todo lo que hay que ir a buscar fuera, en una sola tanda: los retratos del
| campograma y de las fichas, y los escudos del historial de clubes. Van
| juntos porque el documento no puede empezar a montarse hasta que estén, y
| separarlos en dos esperas sólo alargaba la espera.
|
| Una imagen que no se puede descargar **no** tumba el PDF: en su hueco va la
| silueta (retratos) o la inicial del club (escudos).
*/
async function cargaFotos(
  jugadores: OncePdfPlayer[],
  escudoEquipo?: string,
): Promise<FotoCache> {
  const cache: FotoCache = new Map();

  if (typeof document === "undefined") return cache;

  const retratos = new Set(
    jugadores.map((jugador) => jugador.foto).filter(Boolean),
  );

  const escudos = new Set<string>();

  jugadores.forEach((jugador) =>
    jugador.temporadas
      .slice(0, TEMPORADAS_PDF)
      .forEach((season) =>
        (season.escudos ?? []).forEach((escudo) => {
          if (escudo) escudos.add(escudo);
        }),
      ),
  );

  type Encargo = [string, number, "cover" | "contain", string];

  const encargos: Encargo[] = [
    ...[...retratos].map(
      (url): Encargo => [url, FOTO_PX, "cover", C.panelHondo],
    ),
    ...[...escudos].map(
      (url): Encargo => [url, ESCUDO_PX, "contain", C.panelHondo],
    ),
  ];

  /* El escudo del rival va sobre el papel de la cabecera, no dentro de un
     círculo de panel: se recorta contra el fondo de la página o se le vería
     el cuadrado alrededor. */
  if (escudoEquipo) {
    encargos.push([escudoEquipo, ESCUDO_CABECERA_PX, "contain", C.fondo]);
  }

  const descargas = await Promise.all(
    encargos.map(async ([url, lado, encaje, fondo]) => {
      try {
        return [url, await cargaImagen(url, lado, encaje, fondo)] as const;
      } catch (error) {
        console.warn("No se ha podido descargar la imagen del rival:", url, error);

        return [url, null] as const;
      }
    }),
  );

  descargas.forEach(([url, dataUrl]) => {
    if (dataUrl) cache.set(url, dataUrl);
  });

  return cache;
}

/*
|--------------------------------------------------------------------------
| CAMPO
|--------------------------------------------------------------------------
*/

function dibujaCampo(doc: Doc, x: number, y: number, w: number, h: number) {
  fill(doc, C.cesped);
  stroke(doc, C.borde, 0.8);
  doc.roundedRect(x, y, w, h, 8, 8, "FD");

  /*
  | Franjas de siega, muy tenues a propósito: dan textura para que el campo no
  | sea un rectángulo vacío, pero no deben competir con los jugadores.
  */
  const franjas = 8;
  const altoFranja = h / franjas;

  fill(doc, C.siega);

  for (let i = 0; i < franjas; i += 2) {
    doc.rect(x + 1, y + 1 + i * altoFranja, w - 2, altoFranja, "F");
  }

  const margen = 13;
  const cx = x + w / 2;
  const izq = x + margen;
  const der = x + w - margen;
  const arriba = y + margen;
  const abajo = y + h - margen;

  stroke(doc, C.lineaCampo, 0.8);

  /* Perímetro y medio campo. */
  doc.rect(izq, arriba, der - izq, abajo - arriba, "S");
  doc.line(izq, y + h / 2, der, y + h / 2);

  /* Círculo central y punto. */
  doc.circle(cx, y + h / 2, (der - izq) * 0.155, "S");

  fill(doc, C.lineaCampo);
  doc.circle(cx, y + h / 2, 1.4, "F");

  /* Áreas grande y pequeña, arriba y abajo, con su punto de penalti. */
  const areaW = (der - izq) * 0.6;
  const areaH = (abajo - arriba) * 0.15;
  const chicaW = (der - izq) * 0.28;
  const chicaH = (abajo - arriba) * 0.055;

  ([arriba, abajo] as const).forEach((borde) => {
    const haciaDentro = borde === arriba ? 1 : -1;
    const topArea = borde === arriba ? borde : borde - areaH;
    const topChica = borde === arriba ? borde : borde - chicaH;

    stroke(doc, C.lineaCampo, 0.8);
    doc.rect(cx - areaW / 2, topArea, areaW, areaH, "S");
    doc.rect(cx - chicaW / 2, topChica, chicaW, chicaH, "S");

    fill(doc, C.lineaCampo);
    doc.circle(cx, borde + haciaDentro * areaH * 0.68, 1.2, "F");
  });
}

/*
|--------------------------------------------------------------------------
| LOS JUGADORES EN EL CAMPO
|--------------------------------------------------------------------------
| Dónde cae cada uno lo dice `once-campo`, el mismo motor que mueve el pop-up
| de antes de exportar; aquí sólo se pinta lo que aquél reparte.
*/

/*
| Radio de la cara de un jugador en el campograma.
|
| Eran 16 pt. El campo reparte 63 pt por jugador en una línea de cinco, así
| que sobraba sitio, y en el móvil —que es donde se lee este PDF— una cara de
| 32 pt de diámetro es un objetivo pequeño para el dedo. A 18 la cara se
| reconoce mejor y el toque acierta.
*/
const CARA = 18;

function pintaJugadorEnCampo(
  doc: Doc,
  jugador: OncePdfPlayer,
  fotos: FotoCache,
  cx: number,
  cy: number,
  hueco: number,
  ancla: Ancla,
) {
  const radio = CARA;
  const color = estadoColor(jugador.estado);
  const foto = jugador.foto ? fotos.get(jugador.foto) : undefined;

  /* Fondo del recorte: se ve por las esquinas de un retrato que no llene el
     círculo, y es lo que queda entero cuando no hay foto. */
  fill(doc, mezcla(colorLinea(jugador), C.cesped, 0.32));
  doc.circle(cx, cy, radio, "F");

  /*
  | La cara del jugador dentro del círculo. Es lo que se pide del campograma:
  | leer el once por caras y no por dorsales, que es como se reconoce a un
  | rival desde la banda. La foto ya viene recortada en cuadrado desde
  | `cargaFoto`, así que basta con recortar en círculo y encajarla.
  |
  | El `alias` es la URL: sin él jsPDF incrusta la misma foto dos veces —aquí
  | y en la ficha— y el documento pesa el doble.
  */
  if (foto) {
    doc.saveGraphicsState();
    doc.circle(cx, cy, radio, null);
    doc.clip();
    doc.discardPath();

    doc.addImage(
      foto,
      "JPEG",
      cx - radio,
      cy - radio,
      radio * 2,
      radio * 2,
      jugador.foto,
    );

    doc.restoreGraphicsState();
  } else {
    siluetaFoto(doc, cx - radio, cy - radio, radio * 2);
  }

  /* Aro exterior del estado: verde continuo el titular, ámbar discontinuo la
     duda. Se distinguen incluso impresos en blanco y negro. Va después de la
     foto para que quede por encima del recorte. */
  stroke(doc, color, 1.4);

  if (jugador.estado === "duda") doc.setLineDashPattern([2, 1.8], 0);

  doc.circle(cx, cy, radio, "S");
  doc.setLineDashPattern([], 0);

  /* Dorsal en chapa dorada abajo a la derecha, como en la ficha: dentro del
     círculo taparía la cara. */
  const dorsal = jugador.dorsal || "—";

  fuente(doc, 7, "bold");

  const anchoDorsal = Math.max(14, ancho(doc, dorsal) + 8);
  const dorsalX = cx + radio - anchoDorsal + 3;
  const dorsalY = cy + radio - 9;

  fill(doc, C.oro);
  stroke(doc, C.cesped, 0.8);
  doc.roundedRect(dorsalX, dorsalY, anchoDorsal, 11, 5.5, 5.5, "FD");

  ink(doc, C.fondo);
  doc.text(dorsal, dorsalX + (anchoDorsal - ancho(doc, dorsal)) / 2, dorsalY + 7.7);

  /*
  | Nombre y posición sobre una chapa oscura y no sueltos sobre el césped. Dos
  | cosas a la vez: se leen igual caiga la cara sobre franja clara u oscura, y
  | la ficha se ve como una pieza —cara + nombre— que se puede pulsar, que es
  | lo que hay que adivinar al abrir el documento.
  */
  fuente(doc, 7, "bold");

  const nombre = recorta(doc, jugador.nombre, hueco - 12);
  const anchoNombre = ancho(doc, nombre);

  fuente(doc, 5.5, "normal");

  /*
  | Puesto y pie en el mismo renglón: «LI · ZURDO».
  |
  | El pie va en el campo y no sólo en la banda de datos de la ficha porque es
  | ahí donde se usa: si el lateral izquierdo es diestro se sabe que va a
  | cerrarse hacia dentro, y eso se lee mirando el dibujo, no leyendo once
  | fichas. Comparte renglón con el puesto en vez de abrir uno propio para no
  | crecerle la chapa a la ficha: son once en un campo de 344 pt.
  */
  const pos = recorta(
    doc,
    [jugador.posCode || jugador.posicion, pieChapa(jugador.pie)]
      .filter(Boolean)
      .join(" · "),
    hueco - 12,
  );
  const anchoPos = ancho(doc, pos);

  const anchoTexto = Math.max(anchoNombre, anchoPos);

  /* Nunca más ancha que el sitio que el reparto le da al jugador: si se pasa,
     la chapa del vecino se le monta encima y el toque acaba en el que no es. */
  const anchoChapaNombre = Math.min(hueco, anchoTexto + 12);
  const chapaNombreX = cx - anchoChapaNombre / 2;
  const chapaNombreY = cy + radio + 3;
  const altoChapaNombre = 21;

  fill(doc, mezcla(C.fondo, C.cesped, 0.62));
  stroke(doc, mezcla(colorLinea(jugador), C.cesped, 0.45), 0.5);
  doc.roundedRect(
    chapaNombreX,
    chapaNombreY,
    anchoChapaNombre,
    altoChapaNombre,
    5,
    5,
    "FD",
  );

  fuente(doc, 7, "bold");
  ink(doc, C.tinta);
  doc.text(nombre, cx - ancho(doc, nombre) / 2, chapaNombreY + 9);

  fuente(doc, 5.5, "normal");
  ink(doc, realza(colorLinea(jugador), 0.25));
  doc.text(pos, cx - ancho(doc, pos) / 2, chapaNombreY + 17);

  /*
  | La ficha entera salta a la del jugador: la cara, el nombre y la posición.
  | Antes el enlace era una caja del ancho de la cara —36 pt— y el nombre, que
  | es lo más grande de la pieza y donde va el dedo, quedaba fuera; ahora el
  | rectángulo es exactamente lo que se ve pintado, cara y chapa incluidas.
  |
  | Salta dentro del documento —no abre el navegador—, así que el PDF se lee
  | entero de camino al campo aunque no haya cobertura.
  */
  const anclaW = Math.max(radio * 2, anchoChapaNombre);

  ancla(
    jugador.clave,
    cx - anclaW / 2,
    cy - radio - 2,
    anclaW,
    radio + 2 + (chapaNombreY - cy) + altoChapaNombre,
  );

  /*
  | Chapa de vídeo debajo del nombre. Es lo que se pide del campograma: verlo
  | montado y poder abrir de ahí mismo el vídeo de YouTube del jugador que
  | interesa, sin pasar por su ficha. Éste sí sale fuera del PDF. Sólo aparece
  | cuando la ficha del jugador trae el enlace.
  */
  if (!jugador.video) return;

  fuente(doc, 5.5, "bold");

  const texto = "VÍDEO";
  const anchoChapa = ancho(doc, texto) + 18;
  const chapaX = cx - anchoChapa / 2;

  /* Justo debajo de la chapa del nombre, sin tocarla: son dos destinos
     distintos —la ficha y YouTube— y pegadas se pulsa la que no es. */
  const chapaY = chapaNombreY + altoChapaNombre + 3;

  fill(doc, mezcla(C.oro, C.cesped, 0.2));
  stroke(doc, mezcla(C.oro, C.cesped, 0.55), 0.5);
  doc.roundedRect(chapaX, chapaY, anchoChapa, 11, 5.5, 5.5, "FD");

  const tintaChapa = realza(C.oro, 0.25);

  trianguloPlay(doc, chapaX + 6, chapaY + 3.4, 4.4, tintaChapa);

  ink(doc, tintaChapa);
  doc.text(texto, chapaX + 12.5, chapaY + 7.6);

  doc.link(chapaX, chapaY, anchoChapa, 11, { url: jugador.video });
}

/*
|--------------------------------------------------------------------------
| PORTADA
|--------------------------------------------------------------------------
*/

function fondoPagina(doc: Doc) {
  fill(doc, C.fondo);
  doc.rect(0, 0, PAGE_W, PAGE_H, "F");

  /*
  | El filo de arriba, como en la plantilla: la banda verde de la casa y,
  | debajo, la línea rosa. Son los dos trazos que hacen que una hoja se
  | reconozca como del club antes de leer nada.
  */
  fill(doc, C.verde);
  doc.rect(0, 0, PAGE_W, 4, "F");

  fill(doc, C.rosa);
  doc.rect(0, 4, PAGE_W, 1.6, "F");
}

function cabecera(
  doc: Doc,
  data: OncePdfData,
  fotos: FotoCache,
  titulares: number,
  dudas: number,
) {
  const y = MARGEN;

  /*
  | El escudo del rival firma el título: en una carpeta con los diecinueve
  | documentos del grupo, es lo que dice de quién es cada hoja antes de leer
  | nada. Si no está descargado, el bloque de texto se queda pegado al margen
  | como antes.
  */
  const escudo = data.escudo ? fotos.get(data.escudo) : undefined;

  if (escudo) {
    doc.addImage(
      escudo,
      "JPEG",
      MARGEN,
      y + 8,
      ESCUDO_CABECERA,
      ESCUDO_CABECERA,
      data.escudo,
    );
  }

  /* Donde empieza el bloque de texto: tras el escudo, si lo hay. */
  const titulo = escudo ? MARGEN + ESCUDO_CABECERA + 14 : MARGEN;

  fuente(doc, 6.5, "semibold");
  ink(doc, C.verde);
  rotulo(doc, "RMCF CASTILLA · SCOUTING RIVAL", titulo, y + 8, 1.6);

  fuente(doc, 23, "bold");
  ink(doc, C.tinta);
  doc.text(
    recorta(doc, data.equipo || "Rival", PAGE_W - MARGEN - 180 - titulo),
    titulo,
    y + 34,
  );

  fuente(doc, 8.5, "normal");
  ink(doc, C.tintaMedia);
  doc.text(V.subtitulo, titulo, y + 49);

  /* Contadores a la derecha, alineados con el título. Se colocan de derecha a
     izquierda para que el bloque quede pegado al margen. */
  let x = PAGE_W - MARGEN;

  const contadores = [
    {
      texto: `${titulares} ${titulares === 1 ? "TITULAR" : "TITULARES"}`,
      color: C.verde,
    },
  ];

  if (dudas > 0) {
    contadores.push({
      texto: `${dudas} ${dudas === 1 ? "DUDA" : "DUDAS"}`,
      color: C.ambar,
    });
  }

  contadores.reverse().forEach(({ texto, color }) => {
    fuente(doc, 7, "semibold");

    const w = ancho(doc, texto) + 16;

    chapa(doc, texto, x - w, y + 20, {
      color,
      fondo: C.fondo,
      tamano: 7,
      alto: 15,
      padding: 8,
    });

    x -= w + 6;
  });

  /* El filo rosa bajo la cabecera, calcado de la plantilla. */
  stroke(doc, C.rosa, 1.4);
  doc.line(MARGEN, y + 60, PAGE_W - MARGEN, y + 60);

  return y + 60;
}

/**
 * Una fila del resumen de la derecha.
 *
 * La fila entera salta a la ficha del jugador dentro del PDF; el triangulito
 * del final, cuando lo hay, abre su vídeo en YouTube. Son dos destinos
 * distintos sobre la misma línea, así que el de la ficha se recorta para no
 * comerse al del vídeo.
 */
function filaResumen(
  doc: Doc,
  jugador: OncePdfPlayer,
  x: number,
  y: number,
  w: number,
  opciones: {
    dorsalX: number;
    nombreX: number;
    colorDorsal: string | RGB;
    ancla: Ancla;
  },
) {
  const { dorsalX, nombreX, colorDorsal, ancla } = opciones;

  const conVideo = Boolean(jugador.video);
  const derecha = x + w - 12 - (conVideo ? 12 : 0);

  fuente(doc, 7.5, "bold");
  ink(doc, colorDorsal);
  doc.text(jugador.dorsal || "—", x + dorsalX, y);

  fuente(doc, 5.5, "normal");

  const anchoPos = ancho(doc, jugador.posCode);

  fuente(doc, 7.5, "normal");
  ink(doc, C.tinta);

  doc.text(
    recorta(doc, jugador.nombre, derecha - anchoPos - 6 - (x + nombreX)),
    x + nombreX,
    y,
  );

  fuente(doc, 5.5, "normal");
  ink(doc, C.tintaTenue);
  doc.text(jugador.posCode, derecha - anchoPos, y);

  ancla(jugador.clave, x + 8, y - 9, derecha - (x + 8), 12);

  if (!conVideo) return;

  trianguloPlay(doc, x + w - 12, y - 6.4, 7, realza(C.oro, 0.2));

  doc.link(x + w - 16, y - 9, 14, 12, { url: jugador.video });
}

/** Lista compacta del once, por líneas, a la derecha del campo. */
function columnaResumen(
  doc: Doc,
  y: number,
  porLinea: Map<OncePdfLinea, OncePdfPlayer[]>,
  sinLinea: OncePdfPlayer[],
  dudas: OncePdfPlayer[],
  ancla: Ancla,
) {
  const x = COL_X;
  const w = COL_W;

  let cursor = y;

  /* ---------------- EL ONCE ---------------- */

  const grupos: { titulo: string; jugadores: OncePdfPlayer[] }[] = [
    ...LINEA_ORDEN.map((linea) => ({
      titulo: LINEA_LABEL[linea],
      jugadores: porLinea.get(linea) ?? [],
    })),
    { titulo: "SIN POSICIÓN", jugadores: sinLinea },
  ].filter((grupo) => grupo.jugadores.length > 0);

  /* Sin titulares no hay panel: en el informe del portero se puede elegir a
     un par de dudas y a nadie más, y un recuadro con sólo el rótulo dentro se
     lee como que falta media portada. */
  if (grupos.length) {
    const altoOnce =
      32 +
      grupos.reduce(
        (total, grupo) => total + 12 + grupo.jugadores.length * 13.5 + 2,
        0,
      );

    fill(doc, C.panel);
    stroke(doc, C.bordeSuave, 0.6);
    doc.roundedRect(x, cursor, w, altoOnce, 7, 7, "FD");

    fuente(doc, 6.5, "bold");
    ink(doc, C.oro);
    rotulo(doc, V.lista, x + 12, cursor + 17, 1.4);

    let fy = cursor + 32;

    grupos.forEach((grupo) => {
      fuente(doc, 5.5, "bold");
      ink(doc, C.tintaTenue);
      rotulo(doc, grupo.titulo, x + 12, fy, 0.9);

      fy += 12;

      grupo.jugadores.forEach((jugador) => {
        /* Punto del color de la línea: ata la fila con su sitio en el campo. */
        fill(doc, realza(colorLinea(jugador), 0.1));
        doc.circle(x + 14, fy - 2.6, 2.1, "F");

        filaResumen(doc, jugador, x, fy, w, {
          dorsalX: 21,
          nombreX: 38,
          colorDorsal: C.tintaMedia,
          ancla,
        });

        fy += 13.5;
      });

      fy += 2;
    });

    cursor += altoOnce + 12;
  }

  /* ---------------- DUDAS ---------------- */

  if (dudas.length) {
    const altoDudas = 32 + dudas.length * 13.5;

    fill(doc, mezcla(C.ambar, C.fondo, 0.07));
    stroke(doc, mezcla(C.ambar, C.fondo, 0.32), 0.6);
    doc.roundedRect(x, cursor, w, altoDudas, 7, 7, "FD");

    fuente(doc, 6.5, "bold");
    ink(doc, C.ambar);
    rotulo(doc, `DUDAS · ${dudas.length}`, x + 12, cursor + 17, 1.4);

    let dy = cursor + 32;

    dudas.forEach((jugador) => {
      /* La duda que se ha metido en el campo lleva el punto de su línea, el
         mismo que las filas del once: es lo que dice de un vistazo a cuál de
         ellas hay que buscar ahí arriba. Las demás dejan el hueco vacío para
         que las dos listas sigan alineadas. */
      if (jugador.enCampo) {
        fill(doc, realza(colorLinea(jugador), 0.1));
        doc.circle(x + 14, dy - 2.6, 2.1, "F");
      }

      filaResumen(doc, jugador, x, dy, w, {
        dorsalX: 21,
        nombreX: 38,
        colorDorsal: realza(C.ambar, 0.15),
        ancla,
      });

      dy += 13.5;
    });

    cursor += altoDudas + 12;
  }

  /* ---------------- CÓMO SE LEE ---------------- */

  const leyenda = [
    { color: C.verde, texto: "Titular", discontinuo: false },
    { color: C.ambar, texto: "Duda", discontinuo: true },
  ];

  fuente(doc, 6, "italic");

  const nota: string[] = doc.splitTextToSize(
    "Pulsa a un jugador —en el campo o en la lista— y el PDF salta a su ficha. El triangulito abre su vídeo de YouTube.",
    w - 24,
  );

  const altoLeyenda = 30 + leyenda.length * 12 + 12 + 6 + nota.length * 7.5 + 8;

  fill(doc, C.panel);
  stroke(doc, C.bordeSuave, 0.6);
  doc.roundedRect(x, cursor, w, altoLeyenda, 7, 7, "FD");

  fuente(doc, 6.5, "bold");
  ink(doc, C.tintaTenue);
  rotulo(doc, "CÓMO LEERLO", x + 12, cursor + 17, 1.4);

  let ly = cursor + 32;

  leyenda.forEach(({ color, texto, discontinuo }) => {
    fill(doc, mezcla(color, C.panel, 0.2));
    stroke(doc, color, 1);

    if (discontinuo) doc.setLineDashPattern([1.4, 1.2], 0);

    doc.circle(x + 16, ly - 2.4, 4, "FD");
    doc.setLineDashPattern([], 0);

    fuente(doc, 7, "normal");
    ink(doc, C.tintaMedia);
    doc.text(texto, x + 26, ly);

    ly += 12;
  });

  trianguloPlay(doc, x + 13, ly - 6.6, 7, realza(C.oro, 0.2));

  fuente(doc, 7, "normal");
  ink(doc, C.tintaMedia);
  doc.text("Vídeo del jugador (YouTube)", x + 26, ly);

  ly += 12;

  fuente(doc, 6, "italic");
  ink(doc, C.tintaTenue);

  nota.forEach((linea, i) => doc.text(linea, x + 12, ly + 4 + i * 7.5));
}

/*
|--------------------------------------------------------------------------
| TABLA DE TEMPORADAS
|--------------------------------------------------------------------------
| Una fila por temporada y todas a la vista, con las mismas columnas que la
| ficha de pantalla: lo que dice algo de un jugador no es su 2026/27 aislado,
| sino ver que pasó de 2.400 minutos a 600.
*/

function altoTemporadas(jugador: OncePdfPlayer) {
  const filas = Math.min(jugador.temporadas.length, TEMPORADAS_PDF);

  /* Sin números no hay tabla, y no se avisa de que no la hay: no sale. */
  return filas ? TABLA_CABECERA + filas * TABLA_FILA : 0;
}

/*
| El club de una temporada: su escudo y su nombre. Sin escudo —el documento de
| estadísticas puede ser anterior a que el script los bajara— queda la inicial
| dentro del mismo círculo, así que la fila mide igual en los dos casos.
*/
function clubDeLaFila(
  doc: Doc,
  fotos: FotoCache,
  nombre: string,
  escudo: string | undefined,
  x: number,
  y: number,
  maxW: number,
) {
  const dataUrl = escudo ? fotos.get(escudo) : undefined;
  const centro = y - ESCUDO_FILA / 2 + 0.5;

  if (dataUrl) {
    doc.saveGraphicsState();
    doc.circle(x + ESCUDO_FILA / 2, centro + ESCUDO_FILA / 2, ESCUDO_FILA / 2, null);
    doc.clip();
    doc.discardPath();

    doc.addImage(
      dataUrl,
      "JPEG",
      x,
      centro,
      ESCUDO_FILA,
      ESCUDO_FILA,
      escudo,
    );

    doc.restoreGraphicsState();
  } else {
    fill(doc, mezcla(C.tintaTenue, C.panelHondo, 0.3));
    doc.circle(x + ESCUDO_FILA / 2, centro + ESCUDO_FILA / 2, ESCUDO_FILA / 2, "F");

    fuente(doc, 5.5, "bold");
    ink(doc, C.tintaMedia);

    const inicial = nombre.charAt(0).toUpperCase();

    doc.text(
      inicial,
      x + ESCUDO_FILA / 2 - ancho(doc, inicial) / 2,
      centro + ESCUDO_FILA / 2 + 2,
    );
  }

  fuente(doc, 6.5, "normal");
  ink(doc, C.tintaMedia);

  const texto = recorta(doc, nombre, maxW - ESCUDO_FILA - 3);

  doc.text(texto, x + ESCUDO_FILA + 3, y);

  return ESCUDO_FILA + 3 + ancho(doc, texto);
}

function dibujaTemporadas(
  doc: Doc,
  x: number,
  y: number,
  w: number,
  jugador: OncePdfPlayer,
  fotos: FotoCache,
) {
  const temporadas = jugador.temporadas.slice(0, TEMPORADAS_PDF);

  if (!temporadas.length) return;

  const cols = columnasTemporada(jugador.portero, temporadas);
  /* La misma que resalta la ficha de pantalla: la temporada en curso. */
  const destacada =
    highlightSeason(temporadas, jugador.temporadaActual)?.temporada ?? null;

  const wTemporada = Math.min(126, w * 0.34);
  const paso = (w - wTemporada) / cols.length;

  /* ---------------- CABECERA ---------------- */

  fuente(doc, 5.5, "bold");
  ink(doc, C.tintaTenue);
  rotulo(doc, "TEMPORADA", x, y + 7, 0.8);

  cols.forEach((col, i) => {
    fuente(doc, 5.5, "bold");
    ink(doc, C.tintaTenue);

    const derecha = x + wTemporada + paso * (i + 1) - 4;

    doc.text(col.label.toUpperCase(), derecha - ancho(doc, col.label.toUpperCase()), y + 7);
  });

  stroke(doc, C.borde, 0.5);
  doc.line(x, y + TABLA_CABECERA - 2, x + w, y + TABLA_CABECERA - 2);

  /* ---------------- FILAS ---------------- */

  temporadas.forEach((season, fila) => {
    const top = y + TABLA_CABECERA - 2 + fila * TABLA_FILA;
    const actual = season.temporada === destacada;

    /* La temporada que manda se resalta, como la fila dorada de la ficha. */
    if (actual) {
      fill(doc, mezcla(C.oro, C.panelHondo, 0.09));
      doc.rect(x - 4, top + 1, w + 8, TABLA_FILA - 1, "F");
    }

    fuente(doc, 6, "bold");
    ink(doc, actual ? realza(C.oro, 0.15) : C.tintaTenue);
    rotulo(doc, recorta(doc, season.temporada, wTemporada - 6), x, top + 7, 0.7);

    /*
    | Los clubes, debajo y con escudo. Es el dato que dice de dónde viene el
    | jugador —de Segunda, de un filial, cedido a mitad de curso— y a 5 pt no
    | se leía. Con dos clubes en la misma temporada se pinta el primero y se
    | avisa del otro con "+1": dos escudos con sus dos nombres no caben en la
    | columna sin comerse los números.
    */
    if (season.equipos.length) {
      const usado = clubDeLaFila(
        doc,
        fotos,
        season.equipos[0],
        season.escudos?.[0],
        x,
        top + 14.5,
        wTemporada - 6 - (season.equipos.length > 1 ? 14 : 0),
      );

      if (season.equipos.length > 1) {
        fuente(doc, 5.5, "bold");
        ink(doc, C.tintaTenue);

        doc.text(`+${season.equipos.length - 1}`, x + usado + 4, top + 14.5);
      }
    }

    cols.forEach((col, i) => {
      const derecha = x + wTemporada + paso * (i + 1) - 4;
      const valor = col.valor(season);

      /* El color sólo cuando hay algo que destacar: una columna de ceros en
         rojo y amarillo es ruido. */
      const vivo = col.color && valor !== "0" && valor !== "—";

      fuente(doc, 8, "bold");
      ink(doc, vivo && col.color ? realza(col.color, 0.1) : C.tinta);
      doc.text(valor, derecha - ancho(doc, valor), top + 8);

      const detalle = col.detalle?.(season);

      if (!detalle) return;

      fuente(doc, 5, "normal");
      ink(doc, C.tintaTenue);
      doc.text(detalle, derecha - ancho(doc, detalle), top + 13.5);
    });

    stroke(doc, C.bordeSuave, 0.4);
    doc.line(x, top + TABLA_FILA, x + w, top + TABLA_FILA);
  });
}

/*
|--------------------------------------------------------------------------
| FICHA DE JUGADOR
|--------------------------------------------------------------------------
| La ficha del pop-up llevada a la hoja: foto y dorsal, identidad, banda de
| datos, los dos botones vivos, el rendimiento y el análisis. El alto no es
| fijo: se calcula antes de pintar para saber si la tarjeta cabe entera en lo
| que queda de página y no partirla por la mitad.
*/

/*
| El análisis, en tres columnas fijas: lo que le sale bien, por dónde se le
| gana y quién es. Las dos primeras son las que se leen antes de un partido y
| por eso van solas y con su color —verde y rojo, como las etiquetas—; la
| tercera junta características y observaciones, que se leen del tirón.
|
| Antes eran cuatro bloques repartidos en dos columnas alternas: fortalezas
| arriba a la izquierda, debilidades arriba a la derecha, y debajo los otros
| dos. Con textos de distinto largo las columnas acababan descuadradas y no se
| veía dónde terminaba una cosa y empezaba otra.
|
| Las tres columnas ocupan el mismo ancho y **se pintan a la misma altura**,
| aunque una lleve menos texto: es lo que hace que la tarjeta se lea en
| horizontal, comparando lo bueno con lo malo.
*/
function columnasDe(jugador: OncePdfPlayer) {
  return [
    {
      color: C.verde,
      bloques: [{ titulo: "Fortalezas", texto: jugador.fortalezas }],
    },
    {
      color: C.rojo,
      bloques: [{ titulo: "Por dónde se le gana", texto: jugador.debilidades }],
    },
    {
      color: C.oro,
      bloques: [
        { titulo: "Características", texto: jugador.caracteristicas },
        { titulo: "Observaciones", texto: jugador.observaciones },
      ],
    },
  ].map((columna) => ({
    ...columna,
    bloques: columna.bloques.filter((bloque) => bloque.texto),
  }));
}

/** Hueco entre columnas de análisis y aire dentro del panel de cada una. */
const ANALISIS_HUECO = 12;
const ANALISIS_PAD = 9;

/**
 * Lo que mide cada columna cuando se reparten `n` a lo ancho de la tarjeta.
 *
 * Una columna sin nada escrito **no se pinta**: un panel vacío al lado de
 * «Por dónde se le gana» se lee como que ahí falta algo, y lo que pasa es que
 * ese jugador no tiene observaciones. Las que quedan se reparten el ancho
 * entero, así que dos columnas salen a media tarjeta y una, a tarjeta
 * completa, en vez de dejar el hueco de la que falta.
 */
function anchoColumnaAnalisis(columnas: number) {
  return (CONTENT_W - PAD * 2 - ANALISIS_HUECO * (columnas - 1)) / columnas;
}

type FilaDatos = { dato: OncePdfDato; w: number }[];

/**
 * Reparte los cuadraditos de datos en filas, como el `flex-wrap` de la ficha.
 *
 * Cada uno mide lo que pida su contenido: "Pie · DCHO" no tiene por qué
 * ocupar lo mismo que "Procedencia · CD GUADALAJARA".
 */
function distribuyeDatos(doc: Doc, datos: OncePdfDato[], maxW: number) {
  const filas: FilaDatos[] = [];

  let fila: FilaDatos = [];
  let usado = 0;

  datos.forEach((dato) => {
    fuente(doc, 5, "bold");

    const anchoLabel = anchoRotulo(doc, dato.label, 0.6);

    fuente(doc, 8, "bold");

    const anchoValor = ancho(doc, dato.valor);
    const w = Math.min(maxW, Math.max(anchoLabel, anchoValor) + 16);

    if (fila.length && usado + w > maxW) {
      filas.push(fila);
      fila = [];
      usado = 0;
    }

    fila.push({ dato, w });
    usado += w + DATO_GAP;
  });

  if (fila.length) filas.push(fila);

  return filas;
}

type BloqueMedido = {
  titulo: string;
  lineas: string[];
};

type ColumnaMedida = {
  color: string;
  bloques: BloqueMedido[];
};

/*
|--------------------------------------------------------------------------
| EL JUGADOR EN DATOS (25/12/2026)
|--------------------------------------------------------------------------
| Un solo panel con lo medido, de arriba abajo:
|
|   · «Cómo juega» (Wyscout) a la izquierda y las tres últimas temporadas
|     (BeSoccer) a la derecha. Si sólo hay una de las dos, ocupa todo el ancho.
|   · Una franja de cifras de Opta: lo de su puesto (últimos 5, goles frente a
|     xG, goles evitados…), cada una con su detalle debajo.
|   · Una fila de balón parado (Opta) con lo que lanza y lo que remata.
|
| Cada bloque lleva su fuente en el rótulo y su base en pequeño. Lo que no
| tiene dato no sale, y si no sale nada, tampoco el panel.
*/

/** Aire a cada lado dentro del panel. */
const DATOS_PAD = 12;
/** Ancho útil dentro del panel de datos. */
const DATOS_W = CONTENT_W - PAD * 2 - DATOS_PAD * 2;
/** Hueco entre «Cómo juega» y las temporadas. */
const DATOS_HUECO = 20;

const ROTULO_ABP = "BALÓN PARADO · OPTA";

type MedidasRendimiento = {
  alto: number;
  /** El ancho de «Cómo juega» y dónde empiezan las temporadas (desde el borde útil). */
  juegoW: number;
  tempX: number;
  tempW: number;
  /** La base de «Cómo juega», ya partida. */
  baseJuego: string[];
  /** Desplazamientos desde el borde superior del panel; `null` si el bloque no sale. */
  yCuerpo: number | null;
  altoCuerpo: number;
  yOpta: number | null;
  yAbp: number | null;
  /** Las chapas de balón parado repartidas en filas. */
  filasAbp: string[][];
  anchoRotuloAbp: number;
};

function altoJuego(juego: OncePdfJuego, baseLineas: number) {
  const filas = juego.fuertes.length + juego.flojos.length;

  return (
    filas * JUEGO_FILA +
    (juego.fuertes.length && juego.flojos.length ? 4 : 0) +
    4 +
    baseLineas * 6
  );
}

function medidasRendimiento(doc: Doc, jugador: OncePdfPlayer): MedidasRendimiento | null {
  const juego =
    jugador.juego && jugador.juego.fuertes.length + jugador.juego.flojos.length
      ? jugador.juego
      : null;
  const hayTemporadas = jugador.temporadas.length > 0;
  const dos = Boolean(juego && hayTemporadas);

  const juegoW = juego ? (dos ? (DATOS_W - DATOS_HUECO) / 2 : DATOS_W) : 0;
  const tempX = dos ? juegoW + DATOS_HUECO : 0;
  const tempW = DATOS_W - tempX;

  let baseJuego: string[] = [];

  if (juego) {
    fuente(doc, 5, "normal");
    baseJuego = (doc.splitTextToSize(juego.base, juegoW) as string[]).slice(0, 2);
  }

  const altoCuerpo = Math.max(
    juego ? altoJuego(juego, baseJuego.length) : 0,
    altoTemporadas(jugador),
  );

  const cifras = jugador.opta?.cifras ?? [];
  const abp = jugador.abp ?? [];

  if (!altoCuerpo && !cifras.length && !abp.length) return null;

  let c = 0;
  let yCuerpo: number | null = null;
  let yOpta: number | null = null;
  let yAbp: number | null = null;

  if (altoCuerpo) {
    yCuerpo = 22;
    c = 22 + altoCuerpo;
  }

  if (cifras.length) {
    if (c) c += 6;
    yOpta = c;
    c += 15 + OPTA_CELDA;
  }

  /* Las chapas de balón parado, a lo ancho y saltando de fila si no caben. */
  fuente(doc, 5.5, "bold");

  const anchoRotuloAbp = anchoRotulo(doc, ROTULO_ABP, 1.2) + 10;
  const filasAbp: string[][] = [];

  if (abp.length) {
    let fila: string[] = [];
    let usado = anchoRotuloAbp;

    abp.forEach((texto) => {
      fuente(doc, 6, "semibold");

      const w = Math.min(ancho(doc, texto) + 10, DATOS_W - anchoRotuloAbp);

      if (fila.length && usado + w > DATOS_W) {
        filasAbp.push(fila);
        fila = [];
        usado = anchoRotuloAbp;
      }

      fila.push(texto);
      usado += w + 5;
    });

    if (fila.length) filasAbp.push(fila);

    c += c ? 6 : 10;
    yAbp = c;
    c += filasAbp.length * ABP_FILA;
  }

  return {
    alto: c + 8,
    juegoW,
    tempX,
    tempW,
    baseJuego,
    yCuerpo,
    altoCuerpo,
    yOpta,
    yAbp,
    filasAbp,
    anchoRotuloAbp,
  };
}

/*
| «Cómo juega»: una fila por métrica —nombre y de cuántas acciones sale, la
| cifra con su unidad, la barra del percentil con la mediana marcada y la «P»—.
| Verde lo que hace mejor que la mayoría de su puesto; rojo lo que hace peor.
*/
function dibujaJuego(
  doc: Doc,
  x: number,
  y: number,
  w: number,
  juego: OncePdfJuego,
  baseLineas: string[],
) {
  const barW = Math.min(56, w * 0.24);
  const pW = 17;
  const cifraW = 38;
  const nombreW = w - barW - pW - cifraW - 10;

  let cy = y;

  const fila = (barra: OncePdfBarra, color: string) => {
    const base = cy + 8;

    fuente(doc, 7, "normal");
    ink(doc, C.tinta);

    const nombre = recorta(doc, barra.nombre, nombreW);
    const anchoNombre = ancho(doc, nombre);

    doc.text(nombre, x, base);

    if (barra.detalle) {
      fuente(doc, 5.5, "normal");

      if (anchoNombre + 4 + ancho(doc, barra.detalle) <= nombreW) {
        ink(doc, C.tintaTenue);
        doc.text(barra.detalle, x + anchoNombre + 4, base);
      }
    }

    fuente(doc, 7.5, "bold");
    ink(doc, C.tinta);

    const cifra = recorta(doc, barra.cifra, cifraW);

    doc.text(cifra, x + nombreW + cifraW - ancho(doc, cifra), base);

    /* La barra: el carril entero es la categoría; lo lleno, su percentil. */
    const bx = x + nombreW + cifraW + 6;
    const by = base - 4.2;
    const p = Math.max(0, Math.min(100, barra.percentil));

    fill(doc, mezcla(C.tintaTenue, C.panelHondo, 0.22));
    doc.roundedRect(bx, by, barW, 4.4, 2.2, 2.2, "F");

    fill(doc, color);
    doc.roundedRect(bx, by, Math.max(4.4, (barW * p) / 100), 4.4, 2.2, 2.2, "F");

    /* La mediana de su puesto, para leer «por encima» y «por debajo». */
    stroke(doc, mezcla(C.tinta, C.panelHondo, 0.45), 0.5);
    doc.line(bx + barW / 2, by - 1, bx + barW / 2, by + 5.4);

    fuente(doc, 6.5, "bold");
    ink(doc, realza(color, 0.15));
    doc.text(`P${p}`, bx + barW + 4, base);

    cy += JUEGO_FILA;
  };

  juego.fuertes.forEach((barra) => fila(barra, C.verde));

  if (juego.fuertes.length && juego.flojos.length) cy += 4;

  juego.flojos.forEach((barra) => fila(barra, C.rojo));

  fuente(doc, 5, "normal");
  ink(doc, C.tintaTenue);

  baseLineas.forEach((linea, i) => doc.text(linea, x, cy + 6 + i * 6));
}

function pintaRendimiento(
  doc: Doc,
  jugador: OncePdfPlayer,
  fotos: FotoCache,
  x: number,
  y: number,
  m: MedidasRendimiento,
) {
  const rw = CONTENT_W - PAD * 2;
  const ix = x + DATOS_PAD;

  fill(doc, C.panelHondo);
  stroke(doc, C.bordeSuave, 0.6);
  doc.roundedRect(x, y, rw, m.alto, 7, 7, "FD");

  /* ---------------- CÓMO JUEGA Y TEMPORADAS ---------------- */

  if (m.yCuerpo !== null) {
    const top = y + m.yCuerpo;

    if (jugador.juego && m.juegoW) {
      fuente(doc, 5.5, "bold");
      ink(doc, C.tintaTenue);
      rotulo(doc, "CÓMO JUEGA · WYSCOUT", ix, y + 14, 1.2);

      dibujaJuego(doc, ix, top, m.juegoW, jugador.juego, m.baseJuego);
    }

    if (jugador.temporadas.length) {
      fuente(doc, 5.5, "bold");
      ink(doc, C.tintaTenue);
      rotulo(doc, "TEMPORADAS · BESOCCER", ix + m.tempX, y + 14, 1.2);

      dibujaTemporadas(doc, ix + m.tempX, top, m.tempW, jugador, fotos);
    }

    if (m.juegoW && m.tempX) {
      stroke(doc, C.bordeSuave, 0.5);
      const sx = ix + m.tempX - DATOS_HUECO / 2;

      doc.line(sx, y + 8, sx, top + m.altoCuerpo);
    }
  }

  /* ---------------- OPTA ---------------- */

  const cifras = jugador.opta?.cifras ?? [];

  if (m.yOpta !== null && cifras.length) {
    const top = y + m.yOpta;

    if (m.yOpta > 0) {
      stroke(doc, C.bordeSuave, 0.5);
      doc.line(ix, top + 2, ix + DATOS_W, top + 2);
    }

    fuente(doc, 5.5, "bold");
    ink(doc, C.tintaTenue);
    rotulo(doc, "ESTA TEMPORADA · OPTA", ix, top + 12, 1.2);

    if (jugador.opta?.base) {
      fuente(doc, 5.5, "normal");
      doc.text(jugador.opta.base, ix + DATOS_W - ancho(doc, jugador.opta.base), top + 12);
    }

    const hueco = 10;
    const celdaW = (DATOS_W - hueco * 3) / 4;

    cifras.slice(0, 4).forEach((cifra, i) => {
      const cx = ix + i * (celdaW + hueco);
      const cy = top + 15;

      fill(doc, mezcla("#FFFFFF", C.panelHondo, 0.04));
      stroke(doc, C.bordeSuave, 0.5);
      doc.roundedRect(cx, cy, celdaW, OPTA_CELDA - 2, 5, 5, "FD");

      fuente(doc, 5, "bold");
      ink(doc, C.tintaTenue);

      const etiqueta = recorta(doc, cifra.label.toUpperCase(), celdaW - 12);

      rotulo(doc, etiqueta, cx + 6, cy + 7, 0.5);

      /*
      | 25/12/2026: en las que destacan, el percentil («P93») es el dato y no se
      | cae nunca: se mide antes y, si no cabe, se encoge la cifra.
      */
      const util = celdaW - 12;
      const detalleDestaca = cifra.destaca && cifra.detalle ? cifra.detalle : "";
      let anchoDetalle = 0;

      if (detalleDestaca) {
        fuente(doc, 6.5, "bold");
        anchoDetalle = ancho(doc, detalleDestaca);
      }

      let tamValor = 9;
      fuente(doc, tamValor, "bold");

      if (detalleDestaca) {
        while (tamValor > 6 && ancho(doc, cifra.valor) > util - anchoDetalle - 5) {
          tamValor -= 0.5;
          fuente(doc, tamValor, "bold");
        }
      }

      ink(doc, C.tinta);

      const valor = recorta(doc, cifra.valor, detalleDestaca ? Math.max(10, util - anchoDetalle - 5) : util);

      doc.text(valor, cx + 6, cy + 16.5);

      if (cifra.detalle) {
        const anchoValor = ancho(doc, valor);

        fuente(doc, cifra.destaca ? 6.5 : 5.5, cifra.destaca ? "bold" : "normal");
        ink(doc, cifra.destaca ? realza(C.verde, 0.1) : C.tintaMedia);

        const libre = util - anchoValor - 5;

        if (detalleDestaca) {
          doc.text(detalleDestaca, cx + 6 + anchoValor + 5, cy + 16.5);
        } else if (libre > 20) {
          doc.text(recorta(doc, cifra.detalle, libre), cx + 6 + anchoValor + 5, cy + 16.5);
        }
      }
    });
  }

  /* ---------------- BALÓN PARADO ---------------- */

  if (m.yAbp !== null && m.filasAbp.length) {
    const top = y + m.yAbp;

    if (m.yAbp > 10) {
      stroke(doc, C.bordeSuave, 0.5);
      doc.line(ix, top - 3, ix + DATOS_W, top - 3);
    }

    fuente(doc, 5.5, "bold");
    ink(doc, C.tintaTenue);
    rotulo(doc, ROTULO_ABP, ix, top + 8, 1.2);

    m.filasAbp.forEach((fila, f) => {
      let cx = ix + m.anchoRotuloAbp;

      fila.forEach((texto) => {
        fuente(doc, 6, "semibold");

        const cabe = recorta(doc, texto, DATOS_W - m.anchoRotuloAbp - 10);

        cx +=
          chapa(doc, cabe, cx, top + f * ABP_FILA + 2, {
            color: C.ambar,
            fondo: C.panelHondo,
            tamano: 6,
            alto: 11,
            padding: 5,
            suave: true,
          }) + 5;
      });
    });
  }
}

type MedidasFicha = {
  alto: number;
  /** Filas de la banda de datos, ya repartidas. */
  filasDatos: FilaDatos[];
  /** Sólo las que tienen algo escrito; las vacías no llegan hasta aquí. */
  columnas: ColumnaMedida[];
  /** Lo que mide cada una de las columnas que sí se pintan. */
  anchoColumna: number;
  /** Alto del panel de las columnas: el de la más larga. */
  altoAnalisis: number;
  /** Desplazamientos desde el borde superior de la tarjeta. `null` si no hay. */
  yNombreCompleto: number | null;
  yDatos: number | null;
  /** `null` cuando el jugador no tiene ni vídeo ni enlaces que abrir. */
  yBotones: number | null;
  /** `null` cuando no hay ni Wyscout, ni temporadas, ni Opta, ni balón parado. */
  yRendimiento: number | null;
  rendimiento: MedidasRendimiento | null;
  yTags: number | null;
  yBloques: number | null;
};

/**
 * Dónde cae cada cosa dentro de la tarjeta, y cuánto mide en total.
 *
 * El alto se necesita antes de pintar —para saber si la tarjeta cabe entera en
 * lo que queda de hoja— y se calculaba aparte, en paralelo con el pintado. Dos
 * cuentas para lo mismo: en cuanto una tarjeta se quedaba corta de texto
 * sobraba un palmo de aire entre las etiquetas y los botones. Ahora la cuenta
 * es esta y `pintaFicha` sólo la sigue.
 */
function medidasFicha(doc: Doc, jugador: OncePdfPlayer): MedidasFicha {
  /* ---------------- CABECERA ---------------- */

  const mostrarCompleto =
    Boolean(jugador.nombreCompleto) &&
    jugador.nombreCompleto.toLowerCase() !== jugador.nombre.toLowerCase();

  const yNombreCompleto = mostrarCompleto ? 58 : null;

  /* Con mapa de toques, la banda de datos deja libre su columna. */
  const filasDatos = distribuyeDatos(doc, jugador.datos, CAB_W - (jugador.mapa ? MAPA_W + 12 : 0));

  const yDatos = filasDatos.length ? (mostrarCompleto ? 64 : 55) : null;

  const altoDatos = filasDatos.length
    ? filasDatos.length * (DATO_H + DATO_GAP) - DATO_GAP
    : 0;

  /* ---------------- BOTONES ---------------- */

  /*
  | La vuelta al once vive arriba, en la cabecera; aquí sólo quedan los
  | enlaces que salen fuera. Desde el 25/12/2026 van en la columna de la
  | derecha, debajo de la banda de datos y al lado de la foto, y no en una
  | fila propia bajo ella: ese hueco junto a la foto estaba vacío y la fila
  | costaba 29 pt, los que se lleva el panel «en datos». Sin enlaces no hay
  | fila.
  */
  const hayBotones = Boolean(jugador.video) || jugador.enlaces.length > 0;

  const finDerecha = (yDatos ?? (mostrarCompleto ? 62 : 52)) + altoDatos;

  const yBotones = hayBotones ? finDerecha + 8 : null;

  /* La foto marca el suelo de la cabecera: con pocos datos, la columna de la
     derecha termina antes que ella. */
  const finCabecera = Math.max(
    PAD + FOTO + PAD,
    (yBotones !== null ? yBotones + 17 : finDerecha) + 12,
    jugador.mapa ? MAPA_TOP + MAPA_H + 8 : 0,
  );

  let cursor = finCabecera;

  /* ---------------- EN DATOS ---------------- */

  /* Cómo juega, temporadas, Opta y balón parado. Sin nada de eso, el panel
     no existe y lo de abajo sube. */
  const rendimiento = medidasRendimiento(doc, jugador);
  const yRendimiento = rendimiento ? cursor : null;

  if (rendimiento) cursor += rendimiento.alto + 9;

  /* ---------------- ETIQUETAS ---------------- */

  const yTags = jugador.tags.length ? cursor + 8 : null;

  if (yTags !== null) cursor += 20;

  /* ---------------- ANÁLISIS ---------------- */

  let yBloques: number | null = null;
  let altoAnalisis = 0;

  fuente(doc, 7.5, "normal");

  /* Las que no tienen nada escrito se caen aquí, antes de medir el texto: el
     ancho de las demás depende de cuántas queden. */
  const conTexto = columnasDe(jugador).filter((columna) => columna.bloques.length);

  const anchoColumna = anchoColumnaAnalisis(Math.max(1, conTexto.length));
  const anchoTexto = anchoColumna - ANALISIS_PAD * 2;

  const columnas: ColumnaMedida[] = conTexto.map((columna) => ({
    color: columna.color,
    bloques: columna.bloques.map((bloque) => {
      const lineas: string[] = doc.splitTextToSize(bloque.texto, anchoTexto);

      return {
        titulo: bloque.titulo,
        lineas:
          lineas.length > MAX_LINEAS_BLOQUE
            ? [
                ...lineas.slice(0, MAX_LINEAS_BLOQUE - 1),
                `${lineas[MAX_LINEAS_BLOQUE - 1].trimEnd()}…`,
              ]
            : lineas,
      };
    }),
  }));

  if (columnas.length) {
    yBloques = cursor + 4;

    /* El panel de las tres mide lo que la columna más larga: es lo que las
       deja alineadas por abajo y no sólo por arriba. */
    altoAnalisis = Math.max(
      ...columnas.map(
        (columna) =>
          ANALISIS_PAD * 2 +
          columna.bloques.reduce(
            (total, bloque, i) =>
              total + (i ? 10 : 0) + 11 + bloque.lineas.length * 9.5,
            0,
          ),
      ),
    );

    cursor = yBloques + altoAnalisis;
  }

  return {
    alto: cursor + 8,
    filasDatos,
    columnas,
    anchoColumna,
    altoAnalisis,
    yNombreCompleto,
    yDatos,
    yBotones,
    yRendimiento,
    rendimiento,
    yTags,
    yBloques,
  };
}

/** Rótulo + párrafo con punto de color. Devuelve lo que ha crecido. */
function bloqueTexto(
  doc: Doc,
  x: number,
  y: number,
  titulo: string,
  lineas: string[],
  color: string,
) {
  fill(doc, color);
  doc.circle(x + 2, y - 2, 1.8, "F");

  fuente(doc, 5.5, "bold");
  ink(doc, realza(color, 0.15));
  rotulo(doc, titulo, x + 8, y, 0.9);

  fuente(doc, 7.5, "normal");
  ink(doc, C.tintaMedia);

  lineas.forEach((linea, i) => doc.text(linea, x, y + 11 + i * 9.5));

  return 11 + lineas.length * 9.5;
}

/** Silueta para el jugador sin foto, la misma que enseña la ficha vacía. */
function siluetaFoto(doc: Doc, x: number, y: number, lado: number) {
  const cx = x + lado / 2;

  fill(doc, mezcla(C.tintaTenue, C.panelHondo, 0.35));

  doc.circle(cx, y + lado * 0.38, lado * 0.13, "F");
  doc.roundedRect(
    cx - lado * 0.22,
    y + lado * 0.56,
    lado * 0.44,
    lado * 0.26,
    lado * 0.12,
    lado * 0.12,
    "F",
  );
}

function pintaFoto(
  doc: Doc,
  jugador: OncePdfPlayer,
  fotos: FotoCache,
  x: number,
  y: number,
) {
  const dataUrl = jugador.foto ? fotos.get(jugador.foto) : undefined;

  fill(doc, C.panelHondo);
  stroke(doc, C.borde, 0.6);
  doc.roundedRect(x, y, FOTO, FOTO, 9, 9, "FD");

  if (dataUrl) {
    doc.saveGraphicsState();
    doc.roundedRect(x, y, FOTO, FOTO, 9, 9, null);
    doc.clip();
    doc.discardPath();

    doc.addImage(dataUrl, "JPEG", x, y, FOTO, FOTO, jugador.foto);

    doc.restoreGraphicsState();

    stroke(doc, C.borde, 0.6);
    doc.roundedRect(x, y, FOTO, FOTO, 9, 9, "S");
  } else {
    siluetaFoto(doc, x, y, FOTO);
  }

  /* Dorsal en la esquina, dorado y sólido: es la chapa de la ficha. */
  if (!jugador.dorsal) return;

  fuente(doc, 9, "bold");

  const w = Math.max(19, ancho(doc, jugador.dorsal) + 12);
  const bx = x + FOTO - w + 7;
  const by = y + FOTO - 8;

  fill(doc, C.oro);
  doc.roundedRect(bx, by, w, 16, 8, 8, "F");

  ink(doc, C.fondo);
  doc.text(jugador.dorsal, bx + w / 2 - ancho(doc, jugador.dorsal) / 2, by + 11);
}

/*
| El mapa de toques: la rejilla de Opta (12 × 8) se suaviza (un desenfoque
| 1-2-1 y, al pintar, interpolación entre centros de celda a ×4) para que se
| lea como zonas y no como un tablero. Color de menos a más: del césped al ámbar y del ámbar al rojo,
| con la escala de CADA jugador (dónde juega él, no cuánto frente a otros).
*/
function dibujaMapaToques(doc: Doc, x: number, y: number, mapa: NonNullable<OncePdfExtras["mapa"]>) {
  const { columnas, filas } = mapa;
  const bruto = (c: number, f: number) =>
    mapa.celdas[Math.min(filas - 1, Math.max(0, f)) * columnas + Math.min(columnas - 1, Math.max(0, c))] ?? 0;
  const PESOS = [1, 2, 1];
  const celdas: number[] = [];

  for (let f = 0; f < filas; f++) {
    for (let c = 0; c < columnas; c++) {
      let suma = 0;

      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) suma += bruto(c + i, f + j) * PESOS[i + 1] * PESOS[j + 1];
      celdas.push(suma / 16);
    }
  }

  /* Rótulo y flecha de ataque, encima del campo. */
  fuente(doc, 4.6, "bold");
  ink(doc, C.tintaTenue);
  rotulo(doc, ROTULO_MAPA, x, y - 3.2, 0.35);

  const ay = y - 4.8;
  const ax = x + MAPA_W;

  stroke(doc, C.tintaMedia, 0.6);
  doc.line(ax - 10, ay, ax - 2.6, ay);
  fill(doc, C.tintaMedia);
  doc.triangle(ax - 3.2, ay - 1.7, ax, ay, ax - 3.2, ay + 1.7, "F");

  fill(doc, C.cesped);
  doc.rect(x, y, MAPA_W, MAPA_H, "F");

  /* Valor en un punto (columna, fila de Opta, en unidades de celda) por interpolación entre centros. */
  const valor = (cx: number, cy: number) => {
    const fx = Math.min(columnas - 1, Math.max(0, cx - 0.5));
    const fy = Math.min(filas - 1, Math.max(0, cy - 0.5));
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const x1 = Math.min(columnas - 1, x0 + 1);
    const y1 = Math.min(filas - 1, y0 + 1);
    const tx = fx - x0;
    const ty = fy - y0;
    const v = (c: number, f: number) => celdas[f * columnas + c] ?? 0;

    return (v(x0, y0) * (1 - tx) + v(x1, y0) * tx) * (1 - ty) + (v(x0, y1) * (1 - tx) + v(x1, y1) * tx) * ty;
  };

  const SUB = 4;
  const nx = columnas * SUB;
  const ny = filas * SUB;
  const valores: number[] = [];

  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) valores.push(valor((i + 0.5) / SUB, (j + 0.5) / SUB));
  }

  const tope = Math.max(...valores);

  if (tope > 0) {
    const dx = MAPA_W / nx;
    const dy = MAPA_H / ny;
    const medio = mezcla(C.ambar, C.cesped, 0.55);

    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const a = Math.pow(valores[j * nx + i] / tope, 0.8);

        if (a < 0.03) continue;

        fill(doc, a < 0.55 ? mezcla(C.ambar, C.cesped, a) : mezcla(C.rojo, medio, (a - 0.55) / 0.45));

        /* La fila 0 de Opta es la banda derecha del que ataca: abajo, mirando hacia la derecha. */
        doc.rect(x + i * dx, y + MAPA_H - (j + 1) * dy, Math.min(dx + 0.15, x + MAPA_W - (x + i * dx)), dy + (j === ny - 1 ? 0 : 0.15), "F");
      }
    }
  }

  /* Las líneas, por encima del color. */
  const largo = (m: number) => (m / 105) * MAPA_W;
  const ancho68 = (m: number) => (m / 68) * MAPA_H;
  const cy = y + MAPA_H / 2;

  stroke(doc, C.lineaCampo, 0.45);
  doc.rect(x, y, MAPA_W, MAPA_H, "S");
  doc.line(x + MAPA_W / 2, y, x + MAPA_W / 2, y + MAPA_H);
  doc.circle(x + MAPA_W / 2, cy, ancho68(9.15), "S");
  doc.rect(x, cy - ancho68(20.15), largo(16.5), ancho68(40.3), "S");
  doc.rect(x + MAPA_W - largo(16.5), cy - ancho68(20.15), largo(16.5), ancho68(40.3), "S");
  doc.rect(x, cy - ancho68(9.16), largo(5.5), ancho68(18.32), "S");
  doc.rect(x + MAPA_W - largo(5.5), cy - ancho68(9.16), largo(5.5), ancho68(18.32), "S");
}

function pintaFicha(
  doc: Doc,
  jugador: OncePdfPlayer,
  fotos: FotoCache,
  y: number,
  medidas: MedidasFicha,
) {
  const { alto } = medidas;
  const x = MARGEN;
  const w = CONTENT_W;
  const color = estadoColor(jugador.estado);

  fill(doc, C.panel);
  stroke(doc, C.bordeSuave, 0.6);
  doc.roundedRect(x, y, w, alto, 8, 8, "FD");

  /* Filo del estado a la izquierda: recorre toda la tarjeta para distinguir
     un titular de una duda pasando las hojas deprisa. */
  fill(doc, color);
  doc.roundedRect(x, y + 8, 2.6, alto - 16, 1.3, 1.3, "F");

  /* ---------------- FOTO ---------------- */

  pintaFoto(doc, jugador, fotos, x + PAD, y + PAD);

  /* ---------------- IDENTIDAD ---------------- */

  const px = x + CAB_X;

  /*
  | La vuelta al campograma, arriba del todo y pegada al filo derecho de la
  | tarjeta: es lo primero que se ve al aterrizar en la ficha desde el campo,
  | que es como se llega aquí. Abajo, en la fila de enlaces, había que bajar
  | la hoja entera para encontrarla —y en las fichas largas ni se veía—.
  |
  | La chapa de estado se queda a su izquierda, en la misma línea, y entre las
  | dos marcan hasta dónde puede crecer la línea de la posición. Por eso se
  | pintan antes que nada.
  */
  const anchoVolver = anchoBotonVolver(doc);
  const volverX = x + w - PAD - anchoVolver;

  botonVolver(doc, volverX, y + 11);

  fuente(doc, 6.5, "semibold");

  const anchoEstado = ancho(doc, ESTADO_LABEL[jugador.estado]) + 12;
  const estadoX = volverX - 8 - anchoEstado;
  const topeCabecera = estadoX - 8;

  chapa(doc, ESTADO_LABEL[jugador.estado], estadoX, y + 14, {
    color,
    tamano: 6.5,
    padding: 6,
  });

  let cx = px;

  if (jugador.posCode) {
    cx += chapa(doc, jugador.posCode, cx, y + 16, {
      color: colorLinea(jugador),
      tamano: 6.5,
      padding: 6,
    }) + 6;
  }

  fuente(doc, 7.5, "normal");
  ink(doc, C.tintaMedia);

  const posicion = recorta(
    doc,
    jugador.posicion || "Sin posición",
    Math.max(0, topeCabecera - cx - 4),
  );

  doc.text(posicion, cx, y + 24);

  cx += ancho(doc, posicion) + 8;

  if (jugador.segunda) {
    fuente(doc, 6, "semibold");

    if (cx + ancho(doc, jugador.segunda) + 12 <= topeCabecera) {
      cx += chapa(doc, jugador.segunda, cx, y + 16, {
        color: C.tintaTenue,
        tamano: 6,
        alto: 10,
        padding: 5,
      }) + 6;
    }
  }

  if (jugador.rol) {
    fuente(doc, 6.5, "semibold");

    if (cx + ancho(doc, jugador.rol) + 12 <= topeCabecera) {
      chapa(doc, jugador.rol, cx, y + 15.5, {
        color: C.oro,
        tamano: 6.5,
        padding: 6,
      });
    }
  }

  /* Nombre. Va sin enlace: la ficha del PDF no manda a la app. */
  fuente(doc, 14, "bold");
  ink(doc, C.tinta);

  /* Con mapa, el nombre llega hasta él y no por encima. */
  const finTexto = jugador.mapa ? x + w - PAD - MAPA_W - 10 : x + w - PAD;
  const nombre = recorta(doc, jugador.nombre, finTexto - px);

  doc.text(nombre, px, y + 46);

  if (medidas.yNombreCompleto !== null) {
    fuente(doc, 7, "normal");
    ink(doc, C.tintaTenue);

    doc.text(
      recorta(doc, jugador.nombreCompleto, finTexto - px),
      px,
      y + medidas.yNombreCompleto,
    );
  }

  /* ---------------- MAPA DE TOQUES ---------------- */

  if (jugador.mapa) dibujaMapaToques(doc, x + w - PAD - MAPA_W, y + MAPA_TOP, jugador.mapa);

  /* ---------------- BANDA DE DATOS ---------------- */

  if (medidas.yDatos !== null) {
    let dy = y + medidas.yDatos;

    medidas.filasDatos.forEach((fila) => {
      let dx = px;

      fila.forEach(({ dato, w: anchoDato }) => {
        fill(doc, mezcla("#FFFFFF", C.panel, 0.03));
        stroke(doc, C.bordeSuave, 0.5);
        doc.roundedRect(dx, dy, anchoDato, DATO_H, 5, 5, "FD");

        fuente(doc, 5, "bold");
        ink(doc, C.tintaTenue);
        rotulo(doc, dato.label, dx + 8, dy + 8, 0.6);

        fuente(doc, 8, "bold");
        ink(doc, C.tinta);
        doc.text(recorta(doc, dato.valor, anchoDato - 14), dx + 8, dy + 17);

        dx += anchoDato + DATO_GAP;
      });

      dy += DATO_H + DATO_GAP;
    });
  }

  /* ---------------- BOTONES ---------------- */

  /* La fila sólo existe si hay algo que abrir: desde que la vuelta al once se
     subió a la cabecera, una ficha sin vídeo ni informe no tiene botones, y
     dejarle el hueco reservado abría un palmo de blanco. */
  if (medidas.yBotones !== null) {
    const by = y + medidas.yBotones;
    const topeBotones = finTexto;

    let bx = px;

    if (jugador.video) {
      bx +=
        botonEnlace(doc, BOTON_VIDEO, jugador.video, bx, by, {
          color: C.oro,
          play: true,
          solido: true,
        }) + 7;
    }

    jugador.enlaces.forEach((enlace) => {
      fuente(doc, 7.5, "bold");

      if (bx + ancho(doc, enlace.label) + 26 > topeBotones) return;

      bx +=
        botonEnlace(doc, enlace.label, enlace.url, bx, by, {
          color: C.tintaMedia,
        }) + 7;
    });
  }

  /* ---------------- EN DATOS ---------------- */

  if (medidas.yRendimiento !== null && medidas.rendimiento) {
    pintaRendimiento(doc, jugador, fotos, x + PAD, y + medidas.yRendimiento, medidas.rendimiento);
  }

  /* ---------------- ETIQUETAS ---------------- */

  /*
  | Franja fina a todo lo ancho, justo encima de las tres columnas de
  | análisis: las etiquetas son el resumen de lo que viene debajo y se leen de
  | corrido, así que ocupan la misma anchura que ellas y ni un pt más de alto
  | del que piden las chapas.
  */
  if (medidas.yTags !== null) {
    fill(doc, mezcla("#FFFFFF", C.panel, 0.03));
    stroke(doc, C.bordeSuave, 0.5);
    doc.roundedRect(
      x + PAD,
      y + medidas.yTags - 11.5,
      w - PAD * 2,
      16,
      6,
      6,
      "FD",
    );

    let tx = x + PAD + 5;

    jugador.tags.forEach((tag) => {
      fuente(doc, 6, "semibold");

      const anchoChapa = ancho(doc, tag.label) + 10;

      /* Lo que no cabe en la fila se cae: son un resumen visual, y una
         segunda fila descuadraría el alto ya calculado. */
      if (tx + anchoChapa > x + w - PAD - 5) return;

      chapa(doc, tag.label, tx, y + medidas.yTags! - 8, {
        color: tag.tone === "fortaleza" ? C.verde : C.rojo,
        tamano: 6,
        alto: 11,
        padding: 5,
        suave: true,
      });

      tx += anchoChapa + 4;
    });
  }

  /* ---------------- ANÁLISIS ---------------- */

  if (medidas.yBloques === null) return;

  const ay = y + medidas.yBloques;

  medidas.columnas.forEach((columna, i) => {
    const bloqueX = x + PAD + i * (medidas.anchoColumna + ANALISIS_HUECO);

    /* Panel tintado del color de la columna: verde lo que hace bien, rojo por
       dónde se le gana. Es lo que se busca de un vistazo con la hoja en la
       mano, y en blanco y negro sigue distinguiéndose por el rótulo. */
    fill(doc, mezcla(columna.color, C.panel, 0.07));
    stroke(doc, mezcla(columna.color, C.panel, 0.3), 0.6);
    doc.roundedRect(
      bloqueX,
      ay,
      medidas.anchoColumna,
      medidas.altoAnalisis,
      7,
      7,
      "FD",
    );

    let cursor = ay + ANALISIS_PAD + 4;

    columna.bloques.forEach((bloque, indice) => {
      if (indice) cursor += 10;

      cursor += bloqueTexto(
        doc,
        bloqueX + ANALISIS_PAD,
        cursor,
        bloque.titulo,
        bloque.lineas,
        columna.color,
      );
    });
  });
}

/*
|--------------------------------------------------------------------------
| PIE
|--------------------------------------------------------------------------
*/

function pies(doc: Doc, data: OncePdfData) {
  const total = doc.getNumberOfPages();

  for (let pagina = 1; pagina <= total; pagina += 1) {
    doc.setPage(pagina);

    stroke(doc, C.bordeSuave, 0.6);
    doc.line(MARGEN, PAGE_H - MARGEN - 12, PAGE_W - MARGEN, PAGE_H - MARGEN - 12);

    fuente(doc, 6.5, "normal");
    ink(doc, C.tintaTenue);

    doc.text(
      `Real Madrid Castilla · ${data.equipo} · ${V.subtitulo}`,
      MARGEN,
      PAGE_H - MARGEN,
    );

    const paginacion = `${pagina} / ${total}`;

    doc.text(paginacion, PAGE_W - MARGEN - ancho(doc, paginacion), PAGE_H - MARGEN);

    /* Vuelta al campograma, la misma que lleva cada ficha en su fila de
       botones: aquí está en todas las hojas y a la misma altura, así que
       sirve también a media tarjeta. En la portada no se pinta, que ya se
       está. */
    if (pagina === 1) continue;

    fuente(doc, 6.5, "bold");
    ink(doc, realza(C.oro, 0.2));

    const anchoVolver = ancho(doc, V.volver);
    const volverX = (PAGE_W - anchoVolver + 10) / 2;

    doc.text(V.volver, volverX, PAGE_H - MARGEN);

    trianguloArriba(
      doc,
      volverX - 10,
      PAGE_H - MARGEN - 6.4,
      5.2,
      realza(C.oro, 0.2),
    );

    doc.link(volverX - 16, PAGE_H - MARGEN - 9, anchoVolver + 24, 13, {
      pageNumber: 1,
      top: 0,
    });
  }
}

/*
|--------------------------------------------------------------------------
| MONTAJE
|--------------------------------------------------------------------------
*/

function nombreArchivo(equipo: string, prefijo: string) {
  const limpio = equipo
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()
    .slice(0, 40);

  const hoy = new Date();

  const sello = [
    hoy.getFullYear(),
    String(hoy.getMonth() + 1).padStart(2, "0"),
    String(hoy.getDate()).padStart(2, "0"),
  ].join("-");

  return `${prefijo}_${limpio || "rival"}_${sello}.pdf`;
}

export async function buildOncePdf(data: OncePdfData) {
  const { jsPDF } = await import("jspdf");

  /* El tema y la variante, lo primero de todo: mandan sobre cada trazo del
     documento y también sobre el fondo con el que se recortan las fotos. */
  C = data.tema === "light" ? PALETA_DIA : PALETA_NOCHE;
  V = VARIANTES[data.variante ?? "once"];

  /* Las fotos después: son lo único del documento que hay que ir a buscar
     fuera, y con jsPDF ya cargado tardan lo mismo. */
  const fotos = await cargaFotos(data.jugadores, data.escudo);

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "pt",
    format: "a4",
    compress: true,
  });

  /*
  | La letra de la casa, antes del primer trazo: los anchos con los que se
  | reparten las columnas y se recortan los nombres son los de la fuente que
  | esté puesta, así que medir con Helvetica y pintar con Barlow descuadraría
  | la hoja entera.
  */
  FAMILIA = await registraBarlow(doc);
  ESCALA_LETRA = FAMILIA === FAMILIA_BARLOW ? 1.14 : 1;

  doc.setProperties({
    title: `${V.subtitulo} · ${data.equipo}`,
    subject: "Scouting rival · Real Madrid Castilla",
    creator: "RMCF Castilla",
  });

  const titulares = data.jugadores.filter((jugador) => jugador.estado === "titular");
  const dudas = data.jugadores.filter((jugador) => jugador.estado === "duda");

  /* ---------------- PORTADA ---------------- */

  fondoPagina(doc);

  const campoY =
    cabecera(doc, data, fotos, titulares.length, dudas.length) + 18;

  dibujaCampo(doc, MARGEN, campoY, CAMPO_W, CAMPO_H);

  /*
  | Los saltos de la portada se apuntan aquí mientras se pinta el campo y la
  | lista, y se escriben al final: hasta que no están montadas las fichas no
  | se sabe en qué página cae cada jugador.
  */
  const saltos: {
    clave: string;
    x: number;
    y: number;
    w: number;
    h: number;
  }[] = [];

  const ancla: Ancla = (clave, x, y, w, h) => saltos.push({ clave, x, y, w, h });

  const porLinea = new Map<OncePdfLinea, OncePdfPlayer[]>();

  LINEA_ORDEN.forEach((linea) => {
    porLinea.set(
      linea,
      reparteLinea(titulares.filter((jugador) => jugador.linea === linea)),
    );
  });

  /*
  | En el campo entran los titulares y las dudas que se hayan metido en el
  | pop-up de antes de exportar. Quien no tiene línea reconocible no tiene
  | sitio en el campo —sale en la columna de la derecha—.
  |
  | Las dudas se pintan antes: si el entrenador ha dejado a una pegada a un
  | titular, el que manda encima es el que va a jugar.
  */
  const enElCampo = data.jugadores
    .filter(
      (jugador) =>
        jugador.linea !== null &&
        (jugador.estado === "titular" || jugador.enCampo),
    )
    .sort((a, b) => Number(a.estado === "titular") - Number(b.estado === "titular"));

  const sitios = reparteCampo(enElCampo, data.campo ?? {});

  enElCampo.forEach((jugador) => {
    const sitio = sitios.get(jugador.clave);

    if (!sitio) return;

    pintaJugadorEnCampo(
      doc,
      jugador,
      fotos,
      MARGEN + sitio.x * CAMPO_W,
      campoY + sitio.y * CAMPO_H,
      Math.min(sitio.ancho * CAMPO_W - 4, 78),
      ancla,
    );
  });

  /* Un titular con la posición vacía o irreconocible no tiene sitio en el
     campo, pero tampoco puede desaparecer del documento: sale en la columna
     de la derecha y tiene su ficha como los demás. */
  const sinLinea = titulares.filter((jugador) => jugador.linea === null);

  columnaResumen(doc, campoY, porLinea, sinLinea, dudas, ancla);

  /* ---------------- FICHAS ---------------- */

  const enOrden = [
    ...LINEA_ORDEN.flatMap((linea) => porLinea.get(linea) ?? []),
    ...sinLinea,
    ...dudas,
  ];

  /* Dónde ha acabado la ficha de cada jugador: la página y el alto por el que
     tiene que quedarse el visor al llegar. Es el destino de los saltos. */
  const destinos = new Map<string, { pagina: number; top: number }>();

  if (enOrden.length) {
    doc.addPage();
    fondoPagina(doc);

    fuente(doc, 6.5, "bold");
    ink(doc, C.oro);
    rotulo(doc, V.fichas, MARGEN, MARGEN + 8, 1.6);

    fuente(doc, 7, "normal");
    ink(doc, C.tintaTenue);

    const ayuda = `«${BOTON_VIDEO}» abre el vídeo de YouTube del jugador`;

    doc.text(ayuda, PAGE_W - MARGEN - ancho(doc, ayuda), MARGEN + 8);

    stroke(doc, C.borde, 0.7);
    doc.line(MARGEN, MARGEN + 16, PAGE_W - MARGEN, MARGEN + 16);

    let cursor = MARGEN + 28;

    enOrden.forEach((jugador) => {
      const medidas = medidasFicha(doc, jugador);

      if (cursor + medidas.alto > FONDO_PAGINA) {
        doc.addPage();
        fondoPagina(doc);

        cursor = MARGEN + 10;
      }

      destinos.set(jugador.clave, {
        pagina: doc.getCurrentPageInfo().pageNumber,
        /* Un poco por encima del borde de la tarjeta: si se cuadra al pixel,
           el visor deja la ficha pegada al filo de la pantalla. */
        top: Math.max(0, cursor - 14),
      });

      pintaFicha(doc, jugador, fotos, cursor, medidas);

      cursor += medidas.alto + 10;
    });
  }

  /*
  | Ahora sí: se vuelve a la portada y se escriben los saltos. Un jugador sin
  | ficha montada —no debería pasar, pero el documento no puede quedarse con
  | una zona muerta— se queda con el enlace a la app, que es lo que había.
  */
  if (saltos.length) {
    const ultima = doc.getCurrentPageInfo().pageNumber;

    doc.setPage(1);

    saltos.forEach((salto) => {
      const destino = destinos.get(salto.clave);

      if (destino) {
        doc.link(salto.x, salto.y, salto.w, salto.h, {
          pageNumber: destino.pagina,
          top: destino.top,
        });

        return;
      }

      const jugador = data.jugadores.find((item) => item.clave === salto.clave);

      if (jugador?.ficha) {
        doc.link(salto.x, salto.y, salto.w, salto.h, { url: jugador.ficha });
      }
    });

    doc.setPage(ultima);
  }

  pies(doc, data);

  return { doc, nombre: nombreArchivo(data.equipo, V.archivo) };
}

/** Genera el PDF y lo descarga. Devuelve el nombre del archivo. */
export async function exportOncePdf(data: OncePdfData) {
  const { doc, nombre } = await buildOncePdf(data);

  doc.save(nombre);

  return nombre;
}
