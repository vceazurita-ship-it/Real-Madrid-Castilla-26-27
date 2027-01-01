import { corrigeErratas } from "@/lib/textos/erratas";
import { reescribeTextos } from "@/lib/abp/textos-jugadores";
/* Importación circular a propósito (siglas.ts lee `siglaDe` de aquí): sólo funciones, nada al cargar el módulo. */
import { siglasSinChoque } from "@/lib/abp/siglas";
import type { Player } from "@/types/player";
import type { SegundaJugada, ZonaPortero } from "@/lib/abp/capas-lamina";
import { idVigente } from "@/lib/fichajes";
import { BASES, JORNADA_DESDE_BASE, baseDe, rivalesDeBase, sitiosDeBase, trazosDeBase } from "./pizarra-base";
import {
  arrastraTrazos,
  ataHuerfanas,
  trazosQueSalenDe,
  clonaRivales,
  clonaTrazos,
  huellaRivales,
  huellaTrazos,
  type RivalPizarra,
  type TrazoPizarra,
} from "@/lib/abp/trazos";
/**
 * Pizarra de balón parado: vocabulario, plantillas de diapositiva y memoria.
 *
 * Es la versión viva del PowerPoint que el cuerpo técnico montaba a mano para
 * cada partido (`public/RMCF CASTILLA - LIG.01 CD TERUEL.pptx`): siete
 * diapositivas —córner ofensivo, falta lateral ofensiva, directas a portería,
 * córner defensivo, falta lateral defensiva, falta directa defensiva y saque
 * de banda defensivo— con el campo en perspectiva, la cara de cada jugador en
 * su sitio, una chapa con su puesto y un panel a la derecha que agrupa los
 * puestos por cometido.
 *
 * Las medidas SON las de la plantilla. 12192000×6858000 EMU son 1920×1080 px a
 * 6350 EMU por píxel, así que las coordenadas de cada chapa están sacadas del
 * `slide*.xml` del propio pptx y no reinventadas: el tablero se pinta en ese
 * lienzo y se escala entero para que quepa en la pantalla.
 *
 * Lo que la plantilla no podía tener porque se hacía a mano:
 *
 * - **Se reutiliza el partido anterior.** Un microciclo cambia cuatro nombres,
 *   no las siete diapositivas.
 * - **La app aprende el puesto de cada uno.** Cada vez que alguien se coloca en
 *   un puesto queda anotado, y «colocar automáticamente» rellena las
 *   diapositivas por orden de prioridad, sin repetir a nadie dentro de una.
 *
 * El diseño —papel, tipografía y chapas— es el de `public/INDIVIDUAL.pptx`,
 * que ya vive en `lib/rivals/portada.ts`. Aquí sólo está el modelo: quien
 * pinta es `components/abp/pizarra/`.
 */

/* ------------------------------------------------------------------ */
/*  LIENZO                                                             */
/* ------------------------------------------------------------------ */

/** El lienzo de la plantilla. Todas las coordenadas van en estos píxeles. */
export const TABLERO_W = 1920;
export const TABLERO_H = 1080;

/** Alto de la cabecera con el título, sacado del pptx (121 px). */
export const CABECERA_H = 121;

/** El panel de puestos de la derecha: 620×560 en 1279,141. */
export const PANEL = { x: 1279, y: 141, w: 620, h: 560 };

/** La caja de notas: 746×354 en 1153,714. */
export const NOTAS = { x: 1153, y: 714, w: 746, h: 354 };

/**
 * Paleta.
 *
 * Los tres primeros son los de `INDIVIDUAL.pptx` (ver `lib/rivals/portada.ts`);
 * el oro es el acento de toda la plataforma.
 *
 * **Todo lo oscuro del tablero es el mismo azul noche** (31/08/2026). Había
 * tres: la cabecera arrancaba y terminaba en negro puro, la caja de
 * asignaciones iba en azul casi negro y la chapa de debajo de cada foto en un
 * azul más vivo del pptx original. Proyectadas juntas, las tres se leían como
 * tres materiales distintos pegados sobre la misma foto. Ahora sólo cambia el
 * PESO —`noche` para los fondos, `nocheAlto` para lo que se levanta— y no el
 * color.
 */
export const COLORES = {
  papel: "#FFFFFF",
  verde: "#1B3A2E",
  navy: "#0F1E3D",
  crema: "#F7F4EC",
  rosa: "#F6AFB6",
  rosaHondo: "#D89AA6",
  /** El azul noche de la casa: cabecera, panel y chapas de puesto. */
  noche: "#0F2036",
  /** El mismo azul un peldaño más claro, para dar volumen sin cambiar de tono. */
  nocheAlto: "#17304F",
  /** El oro de la casa: el mismo acento que usa toda la plataforma. */
  oro: "#C8A96B",
  oroClaro: "#E4CE9B",
  /** El oro para texto sobre papel blanco: el de la casa sólo llega a 2,3 de contraste. */
  oroTinta: "#7A5F26",
  /**
   * El fondo del lienzo, por debajo de las fotos de campo.
   *
   * Es más hondo que `noche` a posta: es lo que hay DETRÁS de todo, y si fuera
   * el mismo azul los paneles dejarían de recortarse contra él.
   */
  tinta: "#081524",
};

/**
 * Cómo se firma la diapositiva.
 *
 * Va sobre el título de la acción, en la cabecera. La diapositiva se proyecta
 * en la sala y se imprime para el vestuario, y fuera de casa acaba en manos de
 * gente que no tiene por qué reconocer el escudo: se escribe el nombre entero.
 */
export const CLUB = "REAL MADRID CF - CASTILLA";

/* ------------------------------------------------------------------ */
/*  EJES                                                               */
/* ------------------------------------------------------------------ */

/** Qué foto de campo lleva la diapositiva. */
export type VistaCampo = "ancho" | "porteria";

/** Una foto del fondo, con el rectángulo que ocupa en el lienzo. */
export type CapaCampo = {
  src: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /**
   * Cuántos píxeles tarda el borde derecho en desaparecer.
   *
   * El plano de portería es más estrecho que el lienzo, así que su borde
   * cortaba en seco sobre el campo ancho de debajo —dos fotos del mismo
   * estadio a escalas distintas, una junto a otra— y en la diapositiva se veía
   * una línea vertical con el graderío duplicado a la derecha. Difuminando ese
   * borde las dos capas se funden y no hay costura.
   */
  fundido?: number;
};

/*
| Las dos vistas son las del pptx, y la de portería **no sustituye** al campo
| ancho: se pinta encima. En la plantilla, las diapositivas de portería llevan
| las dos fotos —el campo entero a sangre y, sobre él, el plano corto del área
| en 1576×1080 pegado a la izquierda—, de forma que la banda derecha del campo
| grande sigue asomando bajo el panel de puestos. Poniendo sólo la de portería,
| que es más estrecha que el lienzo, el recorte se comía la portería, que es
| justo lo que hay que ver.
*/
const CAMPO_ANCHO: CapaCampo = {
  src: "/abp-campo-ancho.png",
  x: 0,
  y: 0,
  w: TABLERO_W,
  h: TABLERO_H,
};

/**
 * El velo de una vista: un degradado que se pinta sobre las fotos.
 *
 * En el plano de portería la banda derecha del lienzo no es campo, es el
 * sobrante del campo ancho asomando a otra escala. Ahí es donde van el panel de
 * puestos y las consignas, así que en lugar de enseñar un trozo de graderío
 * descuadrado se apaga hacia la tinta de la casa: el panel gana un fondo limpio
 * y la costura desaparece.
 */
export type VistaCampoDef = {
  label: string;
  capas: CapaCampo[];
  velo?: string;
};

export const VISTAS: Record<VistaCampo, VistaCampoDef> = {
  ancho: { label: "Campo ancho", capas: [CAMPO_ANCHO] },
  porteria: {
    label: "Plano de portería",
    capas: [
      CAMPO_ANCHO,
      {
        src: "/abp-campo-porteria.png",
        x: 5,
        y: -2,
        w: 1576,
        h: TABLERO_H,
        fundido: 190,
      },
    ],
    /* El velo apaga la banda derecha hacia el MISMO azul noche del panel que
       se apoya en ella: con otro tono se veía el corte de la caja.
       12/11/2026 (jueces, falta directa): arrancaba en el 62 % y oscurecía la
       falta lateral derecha, que está en x≈1100 (57 %). Ahora empieza donde
       empieza el fundido de la foto de portería (x≈1390, 72 %): tapa la
       costura y deja el campo limpio. */
    velo:
      "linear-gradient(90deg, rgba(15,32,54,0) 0%, rgba(15,32,54,0) 72%, rgba(15,32,54,.5) 79%, rgba(15,32,54,.9) 87%, rgba(15,32,54,.96) 100%)",
  },
};

export type LadoPizarra = "ofensivo" | "defensivo";

export const LADO_PIZARRA_LABEL: Record<LadoPizarra, string> = {
  ofensivo: "Ofensivo",
  defensivo: "Defensivo",
};

/* ------------------------------------------------------------------ */
/*  PUESTOS Y GRUPOS                                                   */
/* ------------------------------------------------------------------ */

/** Una caja del panel de la derecha: agrupa puestos por cometido. */
export type GrupoAbp = {
  key: string;
  label: string;
};

/**
 * Un puesto de una diapositiva.
 *
 * `x`/`y` es dónde va la chapa en el lienzo de 1920×1080, sacado del pptx.
 * Sin coordenadas el puesto **sólo vive en el panel**: es el caso de los
 * lanzadores de falta directa o de los penaltis, que son una lista de nombres
 * por orden y no una posición en el campo.
 */
export type PuestoAbp = {
  key: string;
  /** Lo que se lee en la chapa: "R1", "M3", "RL"… */
  code: string;
  /**
   * Lo que se lee en la chapa cuando NO es el `code`.
   *
   * La clave de un puesto tiene que ser única dentro de la diapositiva, pero
   * lo que el cuerpo técnico dice en la sala no: en una barrera hay dos
   * centrales y los dos son «C», y los dos laterales son «L». Se separan por
   * dentro y se llaman igual por fuera.
   */
  sigla?: string;
  /** Lo que significa, para el panel y las ayudas. */
  label: string;
  grupo: string;
  x?: number;
  y?: number;
};

/** Lo que se pinta en la chapa de un puesto. */
export function siglaDe(puesto: Pick<PuestoAbp, "code" | "sigla">) {
  return puesto.sigla ?? puesto.code;
}

/* ------------------------------------------------------------------ */
/*  ADORNOS DEL CAMPO                                                  */
/* ------------------------------------------------------------------ */

/**
 * Dibujos que trae la propia diapositiva y que no son jugadores.
 *
 * Van sobre el césped, por debajo de las fichas, y **se exportan**: forman
 * parte de lo que se enseña en la sala, no del cromo de edición.
 *
 * - `zona` marca desde dónde se lanza —el punto de penalti, la frontal, cada
 *   lado—, y así la diapositiva de directas dice algo aunque el orden de
 *   lanzadores viva en el panel.
 * - `transicion` es la flecha de salida de las diapositivas defensivas: si la
 *   acción se defiende bien, se sale a la contra.
 */
export type AdornoAbp =
  | {
      tipo: "zona";
      x: number;
      y: number;
      label: string;
      /**
       * Dónde empieza el rótulo, si no va pegado al aro.
       *
       * El rótulo iba **debajo** del aro, que es justo donde se planta el
       * segundo de la columna: en las cuatro zonas de «directas» el nombre
       * quedaba tapado por una cara y la diapositiva no decía desde dónde se
       * lanzaba ninguna. Con esto el rótulo sube por encima de la cabeza del
       * primero, en la banda vacía de arriba, y se pinta por delante de todo.
       */
      etiquetaY?: number;
    }
  | { tipo: "transicion"; label: string; remate: string };

/* ------------------------------------------------------------------ */
/*  PLANTILLAS DE DIAPOSITIVA                                          */
/* ------------------------------------------------------------------ */

export type PlantillaSlide = {
  key: string;
  titulo: string;
  vista: VistaCampo;
  lado: LadoPizarra;
  grupos: GrupoAbp[];
  puestos: PuestoAbp[];
  /** Las consignas que la plantilla trae escritas. Se pueden cambiar. */
  notas: string[];
  /**
   * Versión del dibujo de la plantilla.
   *
   * Las pizarras guardadas llevan dentro la posición de cada ficha, no la de la
   * plantilla: se copian al colocar y luego se pueden arrastrar. Eso está bien
   * mientras la plantilla no cambie, pero cuando cambia —una barrera que pasa
   * de cuatro a cinco, una fila que se abre porque las chapas se tapaban— las
   * jornadas ya montadas se quedaban con el dibujo viejo y había que rehacerlas
   * a mano.
   *
   * Subiendo este número, `normalizaTablero` vuelve a plantar las fichas donde
   * dice la plantilla la próxima vez que se abre la pizarra. **Súbelo sólo al
   * mover coordenadas**: recolocar borra los ajustes que alguien haya hecho
   * arrastrando en esa diapositiva.
   */
  rev: number;
  /** Lo que la diapositiva dibuja en el campo además de las caras. */
  adornos?: AdornoAbp[];
  /**
   * Grupos que se eligen de una vez, y no puesto a puesto.
   *
   * En «directas a portería» lo que se decide no es quién es el lanzador 2 del
   * lado izquierdo: es **quién tira desde ese lado**, y en qué orden. Pulsar
   * cualquiera de sus puestos abre la lista entera del grupo y se marcan
   * varios de golpe; los marcados caen en los puestos del grupo por orden y se
   * pintan todos en el campo, uno detrás de otro.
   */
  elegirEnGrupo?: string[];
  /**
   * Si la misma cara puede salir en varios sitios de la diapositiva.
   *
   * La regla normal es que no: en un córner nadie puede ser a la vez el
   * rematador 1 y el que cierra, y ponerle en el segundo sitio le quita del
   * primero. En «directas a portería» esa regla estorba, porque lo que hay ahí
   * no son puestos de una misma jugada sino **opciones distintas** —lado
   * izquierdo, lado derecho, penalti— y el mismo tirador puede estar en las
   * tres. Dentro de un mismo sitio sigue sin poder repetirse: nadie lanza a la
   * vez de primero y de segundo desde la izquierda.
   */
  repite?: boolean;
  /**
   * Grupos cuyos puestos llevan una casilla vacía para el dorsal del rival.
   *
   * En el córner defensivo cada marca es un rival concreto, y el dorsal no se
   * sabe hasta que el rival sale al campo: la diapositiva se imprime con la
   * casilla en blanco y se rellena a boli en el vestuario. Va en la chapa del
   * campo **y** en la fila del panel, para que valga leerla de las dos formas.
   */
  dorsal?: string[];
  /**
   * Cómo se llamaba antes cada puesto que ha cambiado de nombre.
   *
   * De `code` viejo a `code` nuevo, sin el prefijo de la plantilla. Renombrar
   * un puesto cambia su clave, y sin este puente las jornadas ya montadas se
   * abrirían con las fichas sueltas por el campo: su puesto ya no existiría.
   *
   * Se aplica **de una vez**, nunca en cadena, para que dos puestos que se
   * intercambian el nombre no acaben los dos en el mismo sitio.
   */
  renombra?: Record<string, string>;
  /**
   * Sólo se renombra lo que venga de una revisión ANTERIOR a ésta.
   *
   * Sin tope, cada vez que se sube `rev` para mover chapas el cambio de nombre
   * se volvía a aplicar a tableros que ya lo tenían: en el córner defensivo, la
   * M1 de hoy pasaría a ser la Z2 y los jugadores se cruzarían de puesto.
   */
  renombraAntesDe?: number;
  /**
   * Lámina de principios (01/01/2027, el analista): el mismo diseño que las
   * demás pero sin campo ni puestos; las consignas son los principios
   * («Rótulo: explicación»), en tarjetas numeradas donde iría el campo.
   */
  principios?: boolean;
};

/* Atajo para no repetir el prefijo de la clave en cada puesto. */
const puestos = (
  plantilla: string,
  lista: (Omit<PuestoAbp, "key"> & { key?: string })[],
): PuestoAbp[] =>
  lista.map((puesto) => ({ ...puesto, key: `${plantilla}:${puesto.code}` }));

export const PLANTILLAS: PlantillaSlide[] = [
  {
    key: "corner-of",
    rev: 3,
    titulo: "CÓRNER OFENSIVO",
    vista: "ancho",
    lado: "ofensivo",
    grupos: [
      /* Nombres del cuerpo técnico (27/09/2026): el de atrás es el
         equilibrio y los dos de la banda, el saque y la corta. Las claves no
         cambian, así que las jornadas ya montadas no se mueven. */
      { key: "lanzadores", label: "EQUILIBRIO" },
      { key: "bloqueos", label: "BLOQUEOS" },
      { key: "rechace", label: "RECHACE" },
      { key: "rematadores", label: "REMATADORES" },
      { key: "cierra", label: "SAQUE Y CORTA" },
    ],
    /*
    | Fuera el puesto de «lanzador»: su chapa caía en 190,120, o sea **debajo
    | de la cabecera**, y en la diapositiva no se veía más que un filo. Quien
    | saca el córner es la corta —`C`—, que ya está en el grupo de lanzadores.
    |
    | `Z1` y `D1` van cambiados respecto a como estaban: el zaguero es el que
    | se queda arriba y el defensa el que cierra por delante.
    |
    | Los tres rematadores estaban a 40 px unos de otros con una ficha de 96 de
    | ancha: las chapas de R2 y R3 desaparecían detrás de la cara del de al
    | lado. Mismo trazado diagonal, con sitio para leerlos.
    */
    puestos: puestos("corner-of", [
      /* 16/11/2026 (jueces, ronda 18): «Corta» salía dos veces en el panel; el
         grupo es EQUILIBRIO y el cuerpo técnico le pone «E». La clave sigue siendo C. */
      { code: "C", sigla: "E", label: "Equilibrio", grupo: "lanzadores", x: 831, y: 845 },
      /* Nombres del cuerpo técnico (27/09/2026). Las claves siguen siendo BZ, BC
         y RC, así que nadie se mueve de su sitio: sólo cambian la sigla que se
         lee y el grupo en el que sale. */
      { code: "BZ", label: "Bloqueo a zona", grupo: "bloqueos", x: 960, y: 317 },
      { code: "BC", sigla: "CORTA", label: "Corta", grupo: "cierra", x: 880, y: 233 },
      { code: "RC", sigla: "BC", label: "Bloqueo en corta", grupo: "bloqueos", x: 590, y: 531 },
      { code: "RL", label: "Rechace largo", grupo: "rechace", x: 906, y: 537 },
      { code: "R1", label: "Rematador 1", grupo: "rematadores", x: 1000, y: 455 },
      { code: "R2", label: "Rematador 2", grupo: "rematadores", x: 1076, y: 415 },
      { code: "R3", label: "Rematador 3", grupo: "rematadores", x: 1152, y: 375 },
      /* 16/11/2026 (jueces): «Defensa 1» no se entendía en un córner a favor.
         Ronda 18: el grupo es SAQUE Y CORTA y el cuerpo técnico le pone la sigla
         «SAQUE»; con «Vigilancia 1» el panel leía «SAQUE → VIGILANCIA 1». La
         clave sigue siendo D1: nadie se mueve. */
      { code: "D1", label: "Saque", grupo: "cierra", x: 154, y: 258 },
      { code: "Z1", label: "Zaguero 1", grupo: "cierra", x: 290, y: 356 },
    ]),
    notas: [
      "1. Remate detrás de corta.",
      "2. Prolongación en primero.",
      "3. Pisada para segundo.",
      "Si hay 2x1 jugar rápido en corto para terminar acción.",
    ],
  },
  {
    key: "falta-lat-of",
    rev: 2,
    titulo: "FALTA LATERAL OFENSIVA",
    vista: "porteria",
    lado: "ofensivo",
    grupos: [
      /* Nombres del cuerpo técnico (27/09/2026): los dos de atrás son los
         lanzadores, y los de arriba, amplitud y equilibrio. Las claves no
         cambian, así que las jornadas ya montadas no se mueven. */
      { key: "lanzadores", label: "AMPLITUD Y EQUILIBRA" },
      { key: "bloqueo", label: "BLOQUEO Y CARRERA" },
      { key: "rechace", label: "RECHACE Y CORTA · FINALIZAR" },
      { key: "rematadores", label: "REMATADORES" },
      { key: "equilibra", label: "LANZADORES" },
    ],
    puestos: puestos("falta-lat-of", [
      { code: "E", label: "Ejecutor", grupo: "lanzadores", x: 831, y: 845 },
      { code: "C", label: "Corta", grupo: "lanzadores", x: 148, y: 550 },
      { code: "BR", label: "Bloqueo y carrera", grupo: "bloqueo", x: 781, y: 401 },
      { code: "RE", label: "Rechace", grupo: "rechace", x: 711, y: 677 },
      { code: "R1", label: "Rematador 1", grupo: "rematadores", x: 824, y: 466 },
      { code: "R2", label: "Rematador 2", grupo: "rematadores", x: 900, y: 466 },
      { code: "R3", label: "Rematador 3", grupo: "rematadores", x: 976, y: 466 },
      { code: "R4", label: "Rematador 4", grupo: "rematadores", x: 1052, y: 466 },
      { code: "D1", label: "Equilibra", grupo: "equilibra", x: 250, y: 760 },
      { code: "Z1", label: "Corta atrás", grupo: "equilibra", x: 326, y: 804 },
    ]),
    notas: [
      "Carril exterior: pasada · 2º palo.",
      "Carril interior: superar corta · penalti.",
      "Segunda falta lateral: zona 1.",
      "Si hay ventaja exterior sacar rápido corto para amenazar.",
    ],
  },
  {
    key: "directas",
    /* rev 6 (30/10/2026): la columna de la falta lateral I, simétrica a la D. */
    rev: 6,
    /* Se pinta «FALTA DIRECTA OFENSIVA» (`nombreDeSlide`); aquí no se cambia
       para que las diapositivas guardadas no pasen a tener «textos propios». */
    titulo: "DIRECTAS A PORTERÍA",
    vista: "porteria",
    lado: "ofensivo",
    grupos: [
      { key: "lado-i", label: "FALTA LATERAL I" },
      { key: "frontal", label: "FALTA FRONTAL" },
      { key: "penaltis", label: "PENALTIS" },
      { key: "lado-d", label: "FALTA LATERAL D" },
    ],
    /*
    | Esta diapositiva era sólo una lista: nueve nombres en el panel y el campo
    | entero vacío. Ahora dice DESDE DÓNDE se lanza y **quiénes** lanzan.
    |
    | Los tres de cada sitio van al campo, detrás de su marca: el primero de
    | pie sobre el balón y los otros dos en la fila de espera. Se eligen los
    | tres de una vez (`elegirEnGrupo`).
    |
    | **Cada grupo está donde se lanza de verdad** (31/08/2026), no en una
    | columna de una rejilla. Antes eran cuatro columnas iguales repartidas a
    | 260 px por el ancho del campo: se leía como una tabla y no como un campo,
    | y el penalti —que es el único de los cuatro que se lanza desde un punto
    | exacto y conocido— caía fuera del área, a la derecha de la frontal.
    |
    |   · El PENALTI va dentro del área: el primero de pie sobre el punto
    |     (775,360) y los otros dos flanqueándole ya dentro (620 y 930 a 460),
    |     que es donde esperan los que van detrás en la lista.
    |   · La FALTA FRONTAL sale en columna hacia fuera desde el centro de la
    |     frontal del área, en la misma vertical de la portería.
    |   · Las LATERALES se van a su banda, la D a x=1095 y la I a x=455:
    |     simétricas respecto al centro de la portería (775 ± 320). La I
    |     estuvo a 255 y el analista la veía demasiado abierta (30/10/2026).
    |
    | Las medidas que no se pueden tocar: 160 px entre fichas de una columna
    | —la ficha mide 120 de alta y su chapa 34, y con menos la cara tapa la
    | chapa de la de delante—; la columna derecha no pasa de 1095 porque la
    | caja de consignas empieza en x=1153; y la fila de abajo no pasa de 980
    | porque su chapa termina en 1014 y el lienzo mide 1080.
    */
    elegirEnGrupo: ["lado-i", "frontal", "penaltis", "lado-d"],
    repite: true,
    puestos: puestos("directas", [
      { code: "I1", label: "Falta lateral I · 1", grupo: "lado-i", x: 455, y: 560 },
      { code: "I2", label: "Falta lateral I · 2", grupo: "lado-i", x: 455, y: 720 },
      { code: "I3", label: "Falta lateral I · 3", grupo: "lado-i", x: 455, y: 880 },
      { code: "F1", label: "Falta frontal · 1", grupo: "frontal", x: 775, y: 660 },
      { code: "F2", label: "Falta frontal · 2", grupo: "frontal", x: 775, y: 820 },
      { code: "F3", label: "Falta frontal · 3", grupo: "frontal", x: 775, y: 980 },
      { code: "P1", label: "Penalti · 1", grupo: "penaltis", x: 775, y: 360 },
      { code: "P2", label: "Penalti · 2", grupo: "penaltis", x: 620, y: 460 },
      { code: "P3", label: "Penalti · 3", grupo: "penaltis", x: 930, y: 460 },
      { code: "D1", label: "Falta lateral D · 1", grupo: "lado-d", x: 1095, y: 560 },
      { code: "D2", label: "Falta lateral D · 2", grupo: "lado-d", x: 1095, y: 720 },
      { code: "D3", label: "Falta lateral D · 3", grupo: "lado-d", x: 1095, y: 880 },
    ]),
    /* El rótulo va siempre por encima de la cabeza del primero de su grupo:
       la foto mide 120 y la placa 34, así que `etiquetaY` = y - 162. El del
       penalti cae sobre el marco de la portería, que es papel pintado: la
       placa es de tinta y se lee igual. */
    adornos: [
      { tipo: "zona", x: 455, y: 560, label: "Falta lateral I", etiquetaY: 398 },
      { tipo: "zona", x: 775, y: 360, label: "Penalti", etiquetaY: 196 },
      { tipo: "zona", x: 775, y: 660, label: "Falta frontal", etiquetaY: 498 },
      { tipo: "zona", x: 1095, y: 560, label: "Falta lateral D", etiquetaY: 398 },
    ],
    notas: ["Orden de lanzamiento cerrado antes del partido."],
  },
  {
    key: "corner-def",
    /* rev 6 (28/09/2026): las siete marcas juntas y la M7 con ellas. rev 7: las
       filas más separadas, que la casilla del dorsal tapaba los nombres. */
    rev: 7,
    titulo: "CÓRNER DEFENSIVO",
    vista: "ancho",
    lado: "defensivo",
    grupos: [
      { key: "corta", label: "CORTA" },
      { key: "zonas", label: "ZONAS" },
      { key: "marcas", label: "MARCAS" },
      /* Nombre del cuerpo técnico (27/09/2026); la clave no cambia. */
      { key: "fuera", label: "FRONTAL Y CORTO" },
    ],
    /*
    | Los puestos cambiaron de nombre en la rev 5, y sus claves con ellos. Sin
    | este puente, `normalizaTablero` no encontraría «corner-def:B» en la
    | plantilla nueva y soltaría la ficha en mitad del campo: las jornadas ya
    | montadas se desarmarían solas al abrirlas.
    |
    | Se aplica de una vez, no en cadena: M3 pasa a ser M1 **y** el viejo M1
    | pasa a ser Z2, y hacerlo en dos pasos dejaría a los dos en el mismo sitio.
    */
    renombraAntesDe: 5,
    renombra: {
      B: "Z1",
      M1: "Z2",
      M2: "Z3",
      M4: "P2",
      RC: "MU",
      M3: "M1",
      M5: "M2",
      RL: "JC",
      AR: "AD",
    },
    /*
    | EL DIBUJO ES EL QUE SE DEFIENDE, NO UNA FILA (21/09/2026)
    |
    | Las cinco marcas salían en línea recta a la misma altura, repartidas a 74
    | px por el ancho del campo, y las tres del rechace donde cayeran: el
    | rechace corto en la banda izquierda, a medio campo de todo lo demás. Se
    | leía como un peine, no como un córner, y cada jornada había que arrastrar
    | a los diez a su sitio antes de proyectarla.
    |
    | Estas coordenadas son las del tablero que montó el cuerpo técnico para el
    | Sant Andreu, copiadas tal cual. La estructura tiene tres alturas:
    |
    |   · **El área pequeña.** C y M4 abren por los dos palos a la misma
    |     profundidad, y entre ellos B —el que sale al balón— con M1 y M2
    |     apenas un paso por delante.
    |   · **La frontal.** RC, M3 y M5 recogen a la altura del punto de
    |     penalti, que es donde cae lo que se despeja de cabeza.
    |   · **Fuera.** RL cubre el rechace largo por la izquierda, abierto; y AR
    |     se queda arriba, que es el principio de las flechas de la transición.
    |
    | La casilla del dorsal va sobre la cabeza de cada marca (ver `dorsal`),
    | así que dos marcas a la misma altura no se pueden acercar más de 74 px o
    | las casillas se pisan.
    |
    | ---
    |
    | LOS COMETIDOS SON LOS DE LA SALA (21/09/2026)
    |
    | Eran cinco «marcas» numeradas, un «balón» y tres de rechace, y no es así
    | como se defiende ni como se dice: dentro del área se defiende **por
    | zonas** y sólo tres van a un rival concreto. Ahora la diapositiva dice lo
    | que hace cada uno —zona 1, zona 2, zona 3, segundo palo— en vez de
    | numerarlos a todos igual.
    |
    | `1½` es el que marca y además cubre el uno y medio: va en MARCAS porque
    | lleva rival, y la casilla del dorsal se la lleva con él.
    */
    puestos: puestos("corner-def", [
      /*
      | NOMBRES DEL CUERPO TÉCNICO (28/09/2026): marcas de la M1 a la M7 y el
      | del balón. Z1, Z3 y 2ºP pasan a M1, M2 y M3 (y al grupo de marcas, que
      | es el que lleva la casilla del dorsal); 1½ es M4, M1 es M5, M2 es M6,
      | AD es M7 y Z2 es B, el del balón. Sólo cambia lo que se lee: las claves
      | siguen siendo las de antes, así que nadie se mueve de su sitio.
      */
      { code: "C", label: "Corta", grupo: "corta", x: 788, y: 254 },
      /*
      | Las siete marcas juntas, en dos filas: M1-M4 con los pies junto a la línea del
      | área y M5-M7 detrás. Una ficha de marca ocupa 96 de ancho y 176 de alto
      | —la casilla del dorsal va 34 px por ENCIMA de la foto, y fue lo que tapaba
      | los nombres de la fila de delante—, con el pie en (x, y): a 105 px de lado
      | y 188 de fondo no se tocan, no pisan a la
      | corta, al balón ni al juego en corto, y la M4 acaba antes del panel de
      | asignaciones (x 1279).
      */
      { code: "Z1", sigla: "M1", label: "Marca 1", grupo: "marcas", x: 880, y: 500 },
      { code: "Z2", sigla: "B", label: "Balón", grupo: "zonas", x: 930, y: 321 },
      { code: "Z3", sigla: "M2", label: "Marca 2", grupo: "marcas", x: 985, y: 500 },
      { code: "P2", sigla: "M3", label: "Marca 3", grupo: "marcas", x: 1090, y: 500 },
      { code: "MU", sigla: "M4", label: "Marca 4", grupo: "marcas", x: 1195, y: 500 },
      { code: "M1", sigla: "M5", label: "Marca 5", grupo: "marcas", x: 880, y: 688 },
      { code: "M2", sigla: "M6", label: "Marca 6", grupo: "marcas", x: 985, y: 688 },
      { code: "JC", label: "Juego en corto", grupo: "fuera", x: 759, y: 593 },
      { code: "AD", sigla: "M7", label: "Marca 7", grupo: "marcas", x: 1090, y: 688 },
    ]),
    /* Cada marca es un rival con nombre y apellidos, pero el dorsal no se sabe
       hasta que salen al campo: la casilla va en blanco y se rellena a boli.
       Los de zona no marcan a nadie, así que no la llevan. */
    dorsal: ["marcas"],
    adornos: [
      { tipo: "transicion", label: "Defendemos el córner", remate: "Volamos todos para hacer gol" },
    ],
    notas: [
      "Marcas: área pequeña «por delante».",
      "Marcas: hasta punto de penalti «marca pegada».",
      "Marcas: amenaza lejana «distancia de brazo».",
      "Bloqueos: cambio de marca.",
      "Bloques de 3 o más rivales: el último libra para marcar a la primera amenaza.",
      "Seguir marcas hasta el final de la acción.",
      "Reorganización a dos líneas de 4 tras despeje.",
    ],
  },
  {
    key: "falta-lat-def",
    rev: 2,
    titulo: "FALTA LATERAL DEFENSIVA",
    vista: "porteria",
    lado: "defensivo",
    grupos: [
      { key: "corta", label: "CORTA" },
      /* Nombres del cuerpo técnico (27/09/2026); las claves no cambian. */
      { key: "marcas", label: "ZONAS" },
      { key: "zona", label: "FRONTAL Y CORTO" },
    ],
    puestos: puestos("falta-lat-def", [
      { code: "C", label: "Corta", grupo: "corta", x: 680, y: 467 },
      { code: "M1", label: "Marca 1", grupo: "marcas", x: 787, y: 467 },
      { code: "M2", label: "Marca 2", grupo: "marcas", x: 857, y: 467 },
      { code: "M3", label: "Marca 3", grupo: "marcas", x: 927, y: 467 },
      { code: "M4", label: "Marca 4", grupo: "marcas", x: 997, y: 467 },
      { code: "M5", label: "Marca 5", grupo: "marcas", x: 1067, y: 467 },
      { code: "M6", label: "Marca 6", grupo: "marcas", x: 1137, y: 467 },
      { code: "AR", label: "Área", grupo: "zona", x: 425, y: 621 },
      { code: "RC", label: "Rechace corto", grupo: "zona", x: 879, y: 561 },
      { code: "RL", label: "Rechace largo", grupo: "zona", x: 1056, y: 560 },
    ]),
    adornos: [
      { tipo: "transicion", label: "Defendemos la falta", remate: "Volamos todos para hacer gol" },
    ],
    notas: [
      "Voz de mando.",
      "Amenaza delante de la corta: comunicación · 2º con la corta.",
      "Ante amagos, si nos movemos nos mantenemos.",
    ],
  },
  {
    key: "falta-dir-def",
    rev: 2,
    titulo: "FALTA DIRECTA DEFENSIVA",
    vista: "porteria",
    lado: "defensivo",
    grupos: [
      { key: "barrera", label: "BARRERA" },
      { key: "suelo", label: "SUELO" },
      { key: "segunda", label: "2ª JUGADA" },
    ],
    /*
    | La barrera es de cinco: dos laterales en los extremos, dos centrales y la
    | punta. Los dos laterales se llaman «L» y los dos centrales «C» —así se
    | dice en el campo—, pero por dentro cada puesto necesita su propia clave
    | para que la memoria sepa quién va en cada sitio: de ahí `LD` y `C2`, que
    | se leen «L» y «C».
    |
    | Y van a 76 px unos de otros, no a 60: con la ficha de 96 de ancha, la cara
    | del de la derecha tapaba la chapa del de al lado y en la diapositiva
    | impresa no se sabía quién era el cuarto de la barrera.
    */
    puestos: puestos("falta-dir-def", [
      { code: "L", label: "Barrera · lateral I", grupo: "barrera", x: 600, y: 467 },
      { code: "C2", sigla: "C", label: "Barrera · central I", grupo: "barrera", x: 676, y: 467 },
      { code: "C", label: "Barrera · central D", grupo: "barrera", x: 752, y: 467 },
      { code: "9", label: "Barrera · punta", grupo: "barrera", x: 828, y: 467 },
      { code: "LD", sigla: "L", label: "Barrera · lateral D", grupo: "barrera", x: 904, y: 467 },
      { code: "SU", label: "Suelo", grupo: "suelo", x: 742, y: 317 },
      { code: "AR", label: "Área", grupo: "segunda", x: 418, y: 556 },
      { code: "RL", label: "Rechace largo", grupo: "segunda", x: 865, y: 576 },
      { code: "2A", label: "2ª jugada", grupo: "segunda", x: 1005, y: 469 },
      { code: "2B", label: "2ª jugada", grupo: "segunda", x: 1120, y: 467 },
    ]),
    adornos: [
      { tipo: "transicion", label: "Aguanta la barrera", remate: "Volamos todos para hacer gol" },
    ],
    notas: [
      "En barreras de menor número se mantienen laterales y, si es necesario, punta.",
      "Centrales a marcar si no es barrera de 5.",
    ],
  },
  {
    key: "banda-def",
    rev: 2,
    titulo: "SAQUE DE BANDA DEFENSIVO",
    vista: "porteria",
    lado: "defensivo",
    grupos: [
      /* Grupos del cuerpo técnico (27/09/2026): el que va al sacador es de la
         defensa de banda, la corta es del área y los rechaces, del frontal.
         Las claves de los puestos no cambian: nadie se mueve de su sitio. */
      { key: "banda", label: "DEF BANDA" },
      { key: "area", label: "ÁREA" },
      { key: "frontal", label: "FRONTAL" },
    ],
    puestos: puestos("banda-def", [
      { code: "S", label: "Al sacador", grupo: "banda", x: 339, y: 345 },
      { code: "DB", label: "Defensa de banda", grupo: "banda", x: 345, y: 555 },
      { code: "C", label: "Corta", grupo: "area", x: 529, y: 346 },
      { code: "M1", label: "Marca 1", grupo: "area", x: 579, y: 487 },
      { code: "M2", label: "Marca 2", grupo: "area", x: 648, y: 361 },
      { code: "M3", label: "Marca 3", grupo: "area", x: 723, y: 471 },
      { code: "M4", label: "Marca 4", grupo: "area", x: 818, y: 365 },
      { code: "M5", label: "Marca 5", grupo: "area", x: 929, y: 363 },
      { code: "RC", label: "Rechace corto", grupo: "frontal", x: 639, y: 561 },
      { code: "RL", label: "Rechace largo", grupo: "frontal", x: 936, y: 523 },
    ]),
    adornos: [
      { tipo: "transicion", label: "Ganamos el duelo", remate: "Volamos todos para hacer gol" },
    ],
    notas: [
      "Atención a la segunda acción tras el duelo.",
      "Despeje expeditivo con la pierna corta.",
    ],
  },
  /*
  | Los principios (01/01/2027, el analista): «una slide de principios de ABP
  | defensivo, mismo diseño que el resto, sin posiciones de jugadores; ídem
  | ofensivo». Arrancan con lo que ya dicen las consignas de las láminas del
  | cuerpo técnico, ordenado como principio; se reescriben en la diapositiva.
  */
  {
    key: "principios-of",
    rev: 1,
    titulo: "PRINCIPIOS · ABP OFENSIVO",
    vista: "ancho",
    lado: "ofensivo",
    principios: true,
    grupos: [],
    puestos: [],
    notas: [
      "Todo decidido antes: quién lanza, el orden y cada cometido, cerrados antes del partido.",
      "Señal clara: el lanzador la da y nadie arranca antes de tiempo.",
      "Cada balón tiene destino: remate detrás de la corta, prolongación en el primero, pisada para el segundo.",
      "Atacar el balón: llegar en carrera, nunca esperarlo parado.",
      "Bloquear para liberar: el bloqueo es para que remate otro, sin falta.",
      "Ventaja, rápido: si hay 2x1 o el exterior libre, sacar en corto y terminar la acción.",
      "Segunda jugada: siempre alguien en la frontal para el rechace y para finalizar.",
      "Equilibrio: los de atrás vigilan su contra; perder el balón no puede costar un gol.",
    ],
  },
  {
    key: "principios-def",
    rev: 1,
    titulo: "PRINCIPIOS · ABP DEFENSIVO",
    vista: "ancho",
    lado: "defensivo",
    principios: true,
    grupos: [],
    puestos: [],
    notas: [
      "Voz de mando: uno ordena la línea, las marcas y la salida.",
      "Marca según la zona: área pequeña por delante, hasta el penalti marca pegada, amenaza lejana a distancia de brazo.",
      "Bloqueos: cambio de marca, dicho en voz alta.",
      "Seguir la marca hasta el final de la acción.",
      "Ante amagos: si nos movemos, nos mantenemos.",
      "Atacar el balón: el zonal sale a por él; despeje expeditivo, fuera y alto.",
      "Segunda acción: tras el despeje, a dos líneas de 4 y atentos al rechace.",
      "Si ganamos el duelo, volamos todos a la contra.",
    ],
  },
  {
    key: "libre",
    rev: 2,
    titulo: "PIZARRA LIBRE",
    vista: "ancho",
    lado: "ofensivo",
    grupos: [{ key: "campo", label: "EN EL CAMPO" }],
    puestos: [],
    notas: [],
  },
];

export const PLANTILLA_BY_KEY = new Map(
  PLANTILLAS.map((plantilla) => [plantilla.key, plantilla]),
);

/** Las de la plantilla de partido (siete acciones y, desde el 01/01/2027, los dos principios), en el orden en que se presentan. */
export const ORDEN_POR_DEFECTO = [
  "principios-of",
  "corner-of",
  "falta-lat-of",
  "directas",
  "principios-def",
  "corner-def",
  "falta-lat-def",
  "falta-dir-def",
  "banda-def",
];

/* ------------------------------------------------------------------ */
/*  EL DOCUMENTO                                                       */
/* ------------------------------------------------------------------ */

/** Una cara en el tablero. Sin `puesto` es una ficha suelta. */
export type FichaPizarra = {
  id: string;
  playerId: string;
  /** Clave del puesto que ocupa, o `null` si está puesta a mano. */
  puesto: string | null;
  /** Posición de la chapa en el lienzo de 1920×1080. */
  x: number;
  y: number;
};

/**
 * Los rótulos que alguien ha reescrito en una diapositiva.
 *
 * Todo lo que se lee en el tablero sale de la plantilla, y la plantilla es el
 * pptx del cuerpo técnico: sirve para la mayoría de las semanas y no para
 * todas. «MARCAS» puede querer llamarse «MARCAS AL SEGUNDO PALO» contra un
 * equipo que ataca ahí, y la flecha de transición decir otra cosa. Antes eso
 * obligaba a tocar el código.
 *
 * Se guarda **sólo lo cambiado**: lo que no está aquí lo sigue poniendo la
 * plantilla, así que arreglar un rótulo en el código llega a todas las
 * jornadas menos a las que lo hayan reescrito a mano, que es lo que se quiere.
 */
export type TextosSlide = {
  /** Por `key` de grupo: lo que se lee en la caja de asignaciones. */
  grupos?: Record<string, string>;
  /** Uno por adorno de la plantilla, en su mismo orden. */
  adornos?: { label?: string; remate?: string }[];
  /**
   * Por clave de puesto (`plantilla:code`): la sigla que se lee en la chapa y
   * en la caja de asignaciones cuando no es la de la plantilla (31/10/2026).
   * El `code` NO cambia —es la llave de las fichas y de la memoria—: sólo lo
   * que se lee. Lo aplica `puestosDe()`, así que llega también al PPT, al PDF,
   * a los PDF por jugador, a los vídeos y al informe.
   */
  siglas?: Record<string, string>;
};

/** Lo más largo que cabe en la chapa de un puesto sin salirse. */
export const SIGLA_MAX = 6;

/** Una sigla como se pinta: en mayúsculas, sin espacios de sobra y corta. */
export function limpiaSigla(texto: string) {
  return texto.replace(/\s+/g, " ").trim().toLocaleUpperCase("es-ES").slice(0, SIGLA_MAX).trim();
}

/**
 * Una bola del campograma de caídas (28/10/2026): la pinta sola el coding del
 * ABP del rival. En píxeles del lienzo; `libre` = zona que el rival deja sin
 * nadie al defender.
 */
export type CaidaPizarra = { x: number; y: number; n: number; color: string; libre?: boolean };

export type SlidePizarra = {
  id: string;
  /** Campograma de caídas del coding del rival (y de qué carpeta sale: la diapositiva se rehace sola). */
  caidas?: CaidaPizarra[];
  deCoding?: string;
  /** De qué plantilla salió: manda la vista, los grupos y los puestos. */
  plantilla: string;
  /** Se puede cambiar sin tocar la plantilla. */
  titulo: string;
  vista: VistaCampo;
  fichas: FichaPizarra[];
  notas: string[];
  /** Rótulos reescritos a mano en esta jornada. */
  textos?: TextosSlide;
  /**
   * Carreras, balón y bloqueos dibujados encima, con su fase.
   * Ver `lib/abp/trazos.ts`: van atados a las caras por dónde empiezan.
   */
  trazos?: TrazoPizarra[];
  /** Los rivales dibujados: a quién se bloquea, quién defiende cada zona. */
  rivales?: RivalPizarra[];
  /**
   * Dónde va cada puesto en ESTA diapositiva, por clave de puesto, cuando no
   * es el sitio de la plantilla: la colocación de una variante de la base
   * (`lib/abp/pizarra-base.ts`). «Colocar» y el replantado la respetan.
   */
  sitios?: Record<string, { x: number; y: number }>;
  /**
   * Puesto → dorsal del rival al que marca (27/10/2026, «Quién marca a
   * quién»). Rellena la casilla del dorsal; vacía, se imprime en blanco.
   */
  marcas?: Record<string, string>;
  /**
   * Señal, rutina e intención, cada una en su casilla (ronda del sobresaliente,
   * 21/10/2026). Optativo: las consignas de texto libre siguen como estaban y
   * se pintan detrás.
   */
  guion?: GuionConsigna;
  /** Con qué versión del dibujo de la plantilla se colocaron las fichas. */
  rev?: number;
  /**
   * 12/11/2026: las carreras sueltas (de un jugador cambiado que nacía en
   * otro sitio) ya se han vuelto a atar a su cara una vez. Se hace una sola
   * vez por diapositiva para no deshacer un arranque que se suelte a mano.
   */
  ataduras?: number;
  /**
   * La rutina del laboratorio de ABP de la que salió (o con la que se
   * sustituyó), para que «Abrir en el laboratorio» vuelva a ella y no cree
   * otra. Ver `lib/abp-lab/puente-pizarra.ts`.
   */
  laboratorio?: { rutinaId?: string; enviada: string };
  /**
   * Oculta en las exportaciones (12/12/2026, el analista: «en ese partido no
   * se van a usar, pero que no se eliminen»). Sigue en la pizarra, atenuada;
   * no sale en el PDF, el PPT, «Tal cual», el PDF por jugador ni el informe.
   */
  oculta?: boolean;
  /**
   * Segunda jugada del córner (30/12/2026): zonas de caída del rechace con
   * su jugador. Optativa; ver `lib/abp/capas-lamina.ts`.
   */
  segunda?: SegundaJugada;
  /**
   * Zona del portero dibujada sobre el campo (30/12/2026), con aviso si el
   * balón cae dentro. Optativa; ver `lib/abp/capas-lamina.ts`.
   */
  zonaPortero?: ZonaPortero;
};

/** El tablero tal como se exporta: sin las diapositivas ocultas (12/12/2026). */
export function sinOcultas<T extends { slides: SlidePizarra[] }>(tablero: T): T {
  return tablero.slides.some((s) => s.oculta) ? { ...tablero, slides: tablero.slides.filter((s) => !s.oculta) } : tablero;
}

/**
 * Por qué se guardó una versión.
 *
 * Se anota para que el histórico se lea sin adivinar: no es lo mismo la foto
 * que la app hace sola cuando el entrenador deja de tocar que la que él guarda
 * a propósito antes de enseñarla en la sala.
 */
export type MotivoVersion = "auto" | "mano" | "copia" | "previa";

export const MOTIVO_LABEL: Record<MotivoVersion, string> = {
  auto: "Automática",
  mano: "Guardada a mano",
  copia: "Traída de otra jornada",
  previa: "Antes de restaurar",
};

/**
 * Una jornada entera congelada.
 *
 * Guarda las diapositivas **y el nombre del rival**, porque el nombre se puede
 * escribir a mano y una versión tiene que poder decir contra quién se montó
 * aunque después se haya reescrito.
 */
export type VersionPizarra = {
  id: string;
  /** ISO de cuándo se guardó. */
  creada: string;
  /** Lo que se lee en la lista del histórico. */
  etiqueta: string;
  rival: string;
  motivo: MotivoVersion;
  /** Marcada a mano: no se cae nunca del histórico. */
  fijada?: boolean;
  slides: SlidePizarra[];
};

export type TableroPizarra = {
  /** `matchId` de `lib/ratings/matches`. */
  partidoId: string;
  /**
   * Contra quién se juega, **tal y como se quiere leer en la diapositiva**.
   *
   * Arranca con el nombre del calendario, pero se puede escribir a mano: la
   * hoja llama «CD Teruel» a quien en la sala se llama «Teruel», y la
   * diapositiva se proyecta, así que manda lo que escribe el cuerpo técnico.
   */
  rival: string;
  /** Jornada de la hoja RIVALES, cuando el tablero se ata a una fila. */
  jornada?: string;
  /**
   * `ID` de la fila de la hoja RIVALES.
   *
   * Es la misma llave con la que se abren el plan de partido
   * (`/match-preparation?rival=<ID>`) y el informe del rival
   * (`/scout-rival-collective?rival=<ID>`): con esto la pizarra deja de ser
   * una isla.
   */
  rivalId?: string;
  slides: SlidePizarra[];
  /** ISO del último cambio. */
  actualizado?: string;
  /** El histórico de la jornada, de lo más reciente a lo más antiguo. */
  versiones?: VersionPizarra[];
};

/**
 * Lo que la app ha aprendido de los puestos.
 *
 * Por cada puesto, quién lo ha ocupado, cuántas veces y cuándo fue la última.
 * No es una preferencia declarada a mano: se anota sola cada vez que alguien
 * se coloca, que es como el cuerpo técnico ya decide —por costumbre— quién
 * saca los córners.
 */
export type MemoriaPuesto = {
  playerId: string;
  veces: number;
  /** ISO de la última vez. Desempata cuando dos llevan las mismas veces. */
  ultima: string;
};

export type MemoriaPizarra = Record<string, MemoriaPuesto[]>;

/**
 * Los textos de una plantilla, tal y como deben salir **de aquí en adelante**.
 *
 * Cambiar un rótulo en una jornada lo cambia sólo ahí; eso es lo normal, porque
 * la mitad de los cambios son para el rival de esa semana. Cuando el cambio es
 * de los que valen siempre —el cuerpo técnico ha dejado de decir «RL / MARCA» y
 * dice «RECHACE»— se guarda aquí y lo heredan las jornadas que se creen
 * después. Las ya montadas no se tocan: eso reescribiría pizarras cerradas.
 */
export type TextosPlantilla = TextosSlide & {
  titulo?: string;
  notas?: string[];
};

export type PizarraStore = {
  tableros: Record<string, TableroPizarra>;
  memoria: MemoriaPizarra;
  /** Textos que heredan las jornadas nuevas, por clave de plantilla. */
  textos?: Record<string, TextosPlantilla>;
};

export const EMPTY_PIZARRA_STORE: PizarraStore = { tableros: {}, memoria: {} };

/* `crypto.randomUUID` no está en todos los navegadores de la caseta. */
function nuevoId(prefijo: string) {
  return `${prefijo}-${Math.random().toString(36).slice(2, 10)}`;
}

/* ------------------------------------------------------------------ */
/*  CONSTRUCCIÓN                                                       */
/* ------------------------------------------------------------------ */

export function slideDePlantilla(
  key: string,
  /** Lo que se dejó guardado «para las siguientes» en `store.textos`. */
  heredado?: TextosPlantilla,
): SlidePizarra {
  const plantilla = PLANTILLA_BY_KEY.get(key) ?? PLANTILLAS[0];

  let textos = clonaTextos(heredado);

  /*
  | 16/11/2026 (jueces, ronda 18): las siglas guardadas «para las siguientes»
  | traían dos puestos con la misma («R» = rechace largo y zaguero), y cada
  | jornada nueva nacía con la franja de aviso y el botón de renombrar. Al
  | crear la diapositiva se separan ya (RE y ZA); en una jornada montada lo
  | escrito a mano sigue sin tocarse.
  */
  if (textos?.siglas) {
    const conSiglas = plantilla.puestos.map((p) => (textos!.siglas![p.key] ? { ...p, sigla: limpiaSigla(textos!.siglas![p.key]) } : p));
    const separadas = siglasSinChoque(conSiglas);
    if (Object.keys(separadas).length) textos = { ...textos, siglas: { ...textos.siglas, ...separadas } };
  }

  return {
    id: nuevoId("SL"),
    plantilla: plantilla.key,
    titulo: heredado?.titulo?.trim() || plantilla.titulo,
    vista: plantilla.vista,
    fichas: [],
    notas: heredado?.notas ? [...heredado.notas] : [...plantilla.notas],
    ...(textos ? { textos } : {}),
    rev: plantilla.rev,
    ataduras: ATADURAS,
  };
}

/** Copia profunda de los rótulos, o nada si no hay ninguno reescrito. */
function clonaTextos(textos: TextosSlide | undefined): TextosSlide | undefined {
  if (!textos) return undefined;

  const grupos = textos.grupos ? { ...textos.grupos } : undefined;

  const adornos = textos.adornos?.map((uno) => ({ ...uno }));

  const siglas = textos.siglas ? { ...textos.siglas } : undefined;

  if (!grupos && !adornos && !siglas) return undefined;

  return {
    ...(grupos ? { grupos } : {}),
    ...(adornos ? { adornos } : {}),
    ...(siglas ? { siglas } : {}),
  };
}

/**
 * Los textos de una diapositiva, listos para guardarlos como los de siempre.
 *
 * Se lleva el título y las consignas además de los rótulos: son las tres cosas
 * que se escriben en el panel, y quien pulsa «dejarlo para las siguientes»
 * espera que se quede lo que tiene delante, no una parte.
 */
export function textosDeSlide(slide: SlidePizarra): TextosPlantilla {
  return {
    titulo: slide.titulo,
    notas: [...slide.notas],
    ...(clonaTextos(slide.textos) ?? {}),
  };
}

/** Si la diapositiva dice algo distinto de lo que trae su plantilla. */
export function tieneTextosPropios(slide: SlidePizarra) {
  const plantilla = PLANTILLA_BY_KEY.get(slide.plantilla);

  if (!plantilla) return false;

  if (slide.titulo !== plantilla.titulo) return true;

  if (slide.notas.join("\n") !== plantilla.notas.join("\n")) return true;

  const grupos = slide.textos?.grupos ?? {};

  if (plantilla.grupos.some((grupo) => grupos[grupo.key]?.trim())) return true;

  if (Object.values(slide.guion ?? {}).some((texto) => texto?.trim())) return true;

  const siglas = slide.textos?.siglas ?? {};

  if (
    plantilla.puestos.some((puesto) => {
      const propia = limpiaSigla(siglas[puesto.key] ?? "");

      return Boolean(propia) && propia !== siglaDe(puesto);
    })
  ) {
    return true;
  }

  return (slide.textos?.adornos ?? []).some(
    (uno) => uno?.label?.trim() || uno?.remate?.trim(),
  );
}

/** Devuelve la diapositiva a los textos de la plantilla. */
export function sinTextosPropios(slide: SlidePizarra): SlidePizarra {
  const plantilla = PLANTILLA_BY_KEY.get(slide.plantilla);

  if (!plantilla) return slide;

  const { textos: _fuera, guion: _guion, ...resto } = slide;

  return {
    ...resto,
    titulo: plantilla.titulo,
    notas: [...plantilla.notas],
  };
}

/* ------------------------------------------------------------------ */
/*  AL DÍA CON LA PLANTILLA                                            */
/* ------------------------------------------------------------------ */

/**
 * Replanta las fichas de un tablero cuando su plantilla ha cambiado de dibujo.
 *
 * Se hace **al leer**, no al guardar: así una jornada montada hace semanas se
 * abre ya con la barrera de cinco y las filas separadas, sin pedirle a nadie
 * que la rehaga, y la corrección viaja también a lo que se exporta. Sólo se
 * tocan las fichas que ocupan un puesto —las sueltas, las que alguien puso a
 * mano donde quiso, se quedan donde están—.
 *
 * Devuelve **el mismo objeto** si no hay nada que cambiar: la pizarra se lee en
 * cada render y crear un tablero nuevo cada vez dispararía el autoguardado.
 */
/**
 * La versión de `ataHuerfanas` que ya han pasado las diapositivas. Las que
 * nacen después (plantilla, base, laboratorio, primer trazo) la llevan ya
 * puesta: su arranque en el césped es a propósito y no se ata a nadie.
 */
export const ATADURAS = 1;

export function normalizaTablero(entrada: TableroPizarra): TableroPizarra {
  let tocado = false;

  const repara = (slide: SlidePizarra): SlidePizarra => {
    if (!slide.trazos?.length || (slide.ataduras ?? 0) >= ATADURAS) return slide;

    const trazos = ataHuerfanas(slide.trazos, slide.fichas.filter(enElCampo), slide.rivales ?? []);

    tocado = true;

    return { ...slide, ...(trazos ? { trazos } : {}), ataduras: ATADURAS };
  };

  /* Desde la J10 (30/10/2026), las diapositivas de córner y falta lateral
     ofensivos sin dibujar reciben los movimientos de la base. Las jornadas
     anteriores son el histórico y no se tocan. */
  const conLaBase =
    Number(entrada.jornada) >= JORNADA_DESDE_BASE ? conBases(entrada.slides) : entrada.slides;

  if (conLaBase !== entrada.slides && conLaBase.some((slide, i) => slide !== entrada.slides[i])) tocado = true;

  const tablero = tocado ? { ...entrada, slides: conLaBase } : entrada;

  const slides = tablero.slides.map((entrada) => {
    /* Fichas con un ID de jugador que ya no existe: al suyo de hoy (lib/fichajes). */
    const conIds = entrada.fichas.some((ficha) => idVigente(ficha.playerId) !== ficha.playerId)
      ? ((tocado = true),
        { ...entrada, fichas: entrada.fichas.map((ficha) => ({ ...ficha, playerId: idVigente(ficha.playerId) })) })
      : entrada;

    /* Las carreras que se quedaron sin cara al cambiar a un jugador (una vez). */
    const slide = repara(conIds);

    const plantilla = PLANTILLA_BY_KEY.get(slide.plantilla);

    if (!plantilla || slide.rev === plantilla.rev) return slide;

    const porClave = new Map(
      plantilla.puestos.map((puesto) => [puesto.key, puesto]),
    );

    /* Los puestos que han cambiado de nombre, de clave vieja a clave nueva. */
    const toca =
      plantilla.renombraAntesDe == null || (slide.rev ?? 0) < plantilla.renombraAntesDe;

    const renombrados = new Map(
      Object.entries(toca ? (plantilla.renombra ?? {}) : {}).map(([antes, ahora]) => [
        `${plantilla.key}:${antes}`,
        `${plantilla.key}:${ahora}`,
      ]),
    );

    /* Las carreras salen de los pies de quien se replanta: van con él. */
    let trazos = slide.trazos;

    const fichas = slide.fichas.map((ficha) => {
      if (!ficha.puesto) return ficha;

      const clave = renombrados.get(ficha.puesto) ?? ficha.puesto;

      const puesto = porClave.get(clave);

      /* El puesto ya no existe en la plantilla: la ficha se queda suelta. */
      if (!puesto) return { ...ficha, puesto: null };

      const { x, y } = slide.sitios?.[clave] ?? sitioDe(puesto);

      trazos = arrastraTrazos(trazos, ficha, { x, y });

      return ficha.x === x && ficha.y === y && ficha.puesto === clave
        ? ficha
        : { ...ficha, puesto: clave, x, y };
    });

    tocado = true;

    /* Las siglas reescritas van por clave de puesto: siguen al puesto renombrado. */
    const siglas = slide.textos?.siglas;

    const textos =
      siglas && renombrados.size
        ? {
            ...slide.textos,
            siglas: Object.fromEntries(
              Object.entries(siglas).map(([clave, sigla]) => [renombrados.get(clave) ?? clave, sigla]),
            ),
          }
        : slide.textos;

    return {
      ...slide,
      fichas,
      ...(trazos ? { trazos } : {}),
      ...(textos ? { textos } : {}),
      rev: plantilla.rev,
    };
  });

  return tocado ? { ...tablero, slides } : tablero;
}

export function tableroVacio(
  partidoId: string,
  rival: string,
  /** Los textos que se dejaron guardados «para las siguientes». */
  textos?: Record<string, TextosPlantilla>,
): TableroPizarra {
  return {
    partidoId,
    rival,
    /* 30/10/2026: con las tres variantes del córner ofensivo de la base y los movimientos ya pintados. */
    slides: conBases(
      ORDEN_POR_DEFECTO.flatMap((key) =>
        Array.from({ length: BASES[key]?.length ?? 1 }, () => slideDePlantilla(key, textos?.[key])),
      ),
    ),
    versiones: [],
  };
}

/* ------------------------------------------------------------------ */
/*  CONTROL DE GAZAPOS                                                 */
/* ------------------------------------------------------------------ */

/**
 * Quién sale y quién no en cada diapositiva de una misma jornada.
 *
 * En un partido juegan los mismos once, así que **la misma gente tiene que
 * aparecer en las siete diapositivas**: el que remata el córner es el que
 * marca en el córner de ellos. Cuando alguien sale en cinco y falta en dos, o
 * es que se coló un nombre que hoy no juega, o es que a dos diapositivas les
 * falta uno. Las dos cosas se descubren el domingo, con la sala llena.
 *
 * No se corrige solo a propósito: puede haber una semana en la que de verdad
 * no coincidan —un lesionado que entra en la lista a última hora—, y quien
 * decide es el entrenador. Esto sólo lo enseña.
 */
export type GazapoPizarra = {
  playerId: string;
  /** Diapositivas en las que sale. */
  sale: string[];
  /** Diapositivas en las que falta, con su título. */
  falta: { id: string; titulo: string }[];
};

export type RevisionPizarra = {
  /** Cuántas diapositivas tienen a alguien puesto. */
  slidesConGente: number;
  /** Todos los que aparecen en alguna. */
  total: number;
  /** Los que no están en todas. */
  gazapos: GazapoPizarra[];
  /** Cuántos hay en cada diapositiva, para ver de un vistazo la que cojea. */
  porSlide: { id: string; titulo: string; cuantos: number }[];
};

export function revisaTablero(tablero: TableroPizarra): RevisionPizarra {
  /*
  | Sólo cuentan las diapositivas que ya tienen a alguien. Una recién creada y
  | todavía vacía haría que TODA la plantilla saliera como gazapo, y el aviso
  | dejaría de mirarse a los dos minutos.
  */
  const conGente = tablero.slides.filter((slide) => slide.fichas.length > 0);

  const porSlide = tablero.slides.map((slide) => ({
    id: slide.id,
    titulo: nombreDeSlide(slide.titulo),
    cuantos: new Set(slide.fichas.map((ficha) => ficha.playerId)).size,
  }));

  const donde = new Map<string, Set<string>>();

  for (const slide of conGente) {
    for (const ficha of slide.fichas) {
      const suyas = donde.get(ficha.playerId) ?? new Set<string>();

      suyas.add(slide.id);
      donde.set(ficha.playerId, suyas);
    }
  }

  /*
  | Una diapositiva con todos sus puestos ocupados no admite a nadie más: que
  | «DIRECTAS A PORTERÍA», con cinco puestos, no lleve a los otros trece no es un
  | gazapo, es lo esperado. Sólo cuenta como ausencia la de una diapositiva en la
  | que cabría.
  */
  /*
  | 20/11/2026 (jueces, ronda 5): «Directas a portería» lleva a los
  | lanzadores, cuatro por diseño, aunque tenga doce puestos (tres por sitio).
  | Contaba como «no llena» y salían seis avisos falsos: los que no lanzan no
  | faltan ahí. Las plantillas que se eligen por grupo (`elegirEnGrupo`) son de
  | especialistas: nunca cuentan como ausencia.
  */
  const llenas = new Set(
    conGente
      .filter((slide) => {
        if (PLANTILLA_BY_KEY.get(slide.plantilla)?.elegirEnGrupo?.length) return true;

        const cupo = puestosDe(slide).length;

        return cupo > 0 && new Set(slide.fichas.map((ficha) => ficha.playerId)).size >= cupo;
      })
      .map((slide) => slide.id),
  );

  const gazapos: GazapoPizarra[] = [];

  for (const [playerId, suyas] of donde) {
    const falta = conGente
      .filter((slide) => !suyas.has(slide.id) && !llenas.has(slide.id))
      .map((slide) => ({ id: slide.id, titulo: nombreDeSlide(slide.titulo) }));

    if (!falta.length) continue;

    gazapos.push({ playerId, sale: [...suyas], falta });
  }

  /* Primero el que falta en más sitios: es el que más canta. */
  gazapos.sort((a, b) => b.falta.length - a.falta.length);

  return {
    slidesConGente: conGente.length,
    total: donde.size,
    gazapos,
    porSlide,
  };
}

/* ------------------------------------------------------------------ */
/*  CAMBIAR A UN JUGADOR EN TODA LA JORNADA                            */
/* ------------------------------------------------------------------ */

/**
 * Quién sale en el tablero y cuánto: en cuántas diapositivas y con cuántas
 * fichas. Es la lista de la que se elige al que se cambia, con el que más sale
 * primero —el que está en todas es casi siempre un titular—.
 */
export function jugadoresDelTablero(tablero: TableroPizarra) {
  const cuenta = new Map<string, { slides: Set<string>; fichas: number }>();

  for (const slide of tablero.slides) {
    for (const ficha of slide.fichas) {
      const suyo = cuenta.get(ficha.playerId) ?? { slides: new Set<string>(), fichas: 0 };

      suyo.slides.add(slide.id);
      suyo.fichas += 1;
      cuenta.set(ficha.playerId, suyo);
    }
  }

  return [...cuenta.entries()]
    .map(([playerId, suyo]) => ({
      playerId,
      slides: suyo.slides.size,
      fichas: suyo.fichas,
    }))
    .sort((a, b) => b.slides - a.slides || b.fichas - a.fichas);
}

export type AlcanceCambio = {
  /** Fichas del que sale que pasan a ser del que entra. */
  fichas: number;
  /** Diapositivas en las que cambia algo. */
  slides: { id: string; titulo: string }[];
  /**
   * Diapositivas en las que el que entra **ya estaba**: sustituyendo sin más
   * saldría dos veces. Ahí lo que tiene sentido es intercambiarlos.
   */
  choques: { id: string; titulo: string }[];
};

/** Lo que haría `cambiaJugador`, contado antes de hacerlo. */
export function alcanceDelCambio(
  tablero: TableroPizarra,
  sale: string,
  entra: string,
  /**
   * Con intercambio, el cambio toca también las diapositivas donde **sólo**
   * está el que entra: ahí pasa a ocupar el sitio del que sale. Sin contarlas,
   * el botón decía «cambiar en 3 diapositivas» y cambiaba siete.
   */
  intercambia = false,
): AlcanceCambio {
  const alcance: AlcanceCambio = { fichas: 0, slides: [], choques: [] };

  if (!sale || !entra || sale === entra) return alcance;

  for (const slide of tablero.slides) {
    const delQueSale = slide.fichas.filter((ficha) => ficha.playerId === sale).length;

    const delQueEntra = slide.fichas.filter((ficha) => ficha.playerId === entra).length;

    const suyas = delQueSale + (intercambia ? delQueEntra : 0);

    if (suyas === 0) continue;

    alcance.fichas += suyas;
    alcance.slides.push({ id: slide.id, titulo: slide.titulo });

    if (delQueSale > 0 && delQueEntra > 0) {
      alcance.choques.push({ id: slide.id, titulo: slide.titulo });
    }
  }

  return alcance;
}

/**
 * Pone a un jugador en el sitio de otro **en todas las diapositivas** de la
 * jornada.
 *
 * Es lo que pasa de verdad a mitad de semana: se cae uno del once y entra
 * otro, y el que entra hace lo que hacía el que sale —remata donde remataba,
 * marca a quien marcaba—. Antes eso eran siete diapositivas repasadas a mano y
 * alguna se quedaba sin cambiar, que es justo lo que canta el control de la
 * convocatoria.
 *
 * Cada ficha **conserva su puesto y su sitio en el campo**: sólo cambia de
 * quién es. La cara, el nombre y el dorsal salen de la plantilla por el
 * `playerId`, así que cambian solos en la pantalla y al exportar.
 *
 * Con `intercambia`, el que entra ocupa lo del que sale **y viceversa**: es lo
 * que se quiere cuando los dos ya estaban en la pizarra y se cambian los
 * papeles, y vale para toda la jornada, también donde sólo estaba el que
 * entra. Sin él, el que ya estaba se queda donde estaba.
 *
 * El histórico no se toca: las versiones guardadas son lo que se montó.
 */
export function cambiaJugador(
  tablero: TableroPizarra,
  sale: string,
  entra: string,
  opciones: {
    cuando: string;
    intercambia?: boolean;
    /**
     * Con los dos jugadores, su nombre también cambia en los textos de todas
     * las diapositivas: consignas, señal, rutina, rótulos (31/10/2026).
     */
    nombres?: { sale: Player; entra: Player };
  },
): TableroPizarra {
  if (!sale || !entra || sale === entra) return tablero;

  let tocado = false;

  const slides = tablero.slides.map((original) => {
    const slide = opciones.nombres
      ? reescribeTextos(original, opciones.nombres.sale, opciones.nombres.entra, opciones.intercambia)
      : original;

    if (slide !== original) tocado = true;

    const toca = slide.fichas.some(
      (ficha) =>
        ficha.playerId === sale || (opciones.intercambia && ficha.playerId === entra),
    );

    if (!toca) return slide;

    tocado = true;

    return {
      ...slide,
      fichas: slide.fichas.map((ficha) =>
        ficha.playerId === sale
          ? { ...ficha, playerId: entra }
          : opciones.intercambia && ficha.playerId === entra
            ? { ...ficha, playerId: sale }
            : ficha,
      ),
    };
  });

  return tocado ? { ...tablero, slides, actualizado: opciones.cuando } : tablero;
}

/**
 * Los puestos que pasa a ocupar el que entra, para anotarlos en la memoria
 * igual que si se hubiera colocado a mano en cada uno.
 */
export function puestosQueHereda(tablero: TableroPizarra, sale: string) {
  return tablero.slides.flatMap((slide) =>
    slide.fichas
      .filter((ficha) => ficha.playerId === sale && ficha.puesto)
      .map((ficha) => ficha.puesto as string),
  );
}

/**
 * Trae las diapositivas de otra jornada a este tablero.
 *
 * Se conservan las fichas —quién está en cada puesto y dónde— y las notas, que
 * es justo lo que no se quiere volver a montar. Los identificadores se renuevan
 * para que las dos semanas no compartan objeto.
 *
 * **Lo del destino que no son diapositivas no se toca**: el nombre del rival,
 * la jornada a la que está atado y, sobre todo, su histórico. Copiar la semana
 * pasada es empezar la de esta, no borrar lo que ya se había guardado aquí.
 */
export function copiaTablero(
  origen: TableroPizarra,
  destino: TableroPizarra,
  cuando: string,
): TableroPizarra {
  return {
    ...destino,
    actualizado: cuando,
    /* «Oculta» es de ese partido (12/12/2026): en la jornada nueva, todas a la vista. */
    slides: origen.slides.map(({ oculta: _oculta, ...slide }) => ({
      ...slide,
      id: nuevoId("SL"),
      /* Las consignas heredadas se limpian al traerlas (mayúsculas sostenidas,
         «2.DIRECTA:» sin espacio): se leen igual que se pintan. */
      notas: slide.notas.map((nota) => (nota.trim() ? normalizaConsigna(nota) : nota)),
      /* Los rótulos reescritos viajan con la diapositiva: si la semana pasada
         se llamó «MARCAS AL SEGUNDO PALO» es porque se decidió así, y traer la
         jornada es traerla entera. */
      ...(clonaTextos(slide.textos) ? { textos: clonaTextos(slide.textos)! } : {}),
      fichas: slide.fichas.map((ficha) => ({ ...ficha, id: nuevoId("FI") })),
      ...(slide.trazos ? { trazos: clonaTrazos(slide.trazos) } : {}),
      ...(slide.rivales ? { rivales: clonaRivales(slide.rivales) } : {}),
    })),
  };
}

/* ------------------------------------------------------------------ */
/*  HISTÓRICO DE LA JORNADA                                            */
/* ------------------------------------------------------------------ */

/**
 * Cuántas versiones automáticas se guardan por jornada.
 *
 * El histórico vive dentro del mismo documento que la pizarra, así que no
 * puede crecer sin freno: cada versión son las siete diapositivas enteras. Las
 * **fijadas no cuentan** —esas las ha marcado alguien a propósito— y las
 * automáticas viejas se van cayendo por abajo.
 */
export const MAX_VERSIONES = 20;

/**
 * La huella de un tablero: rival y diapositivas, sin identificadores.
 *
 * Sirve para no guardar dos versiones iguales. Los `id` se dejan fuera a
 * propósito: al traer la jornada anterior se renuevan todos y la pizarra sería
 * «distinta» sin que haya cambiado ni un nombre.
 */
export function huellaTablero(rival: string, slides: SlidePizarra[]) {
  return JSON.stringify([
    rival.trim(),
    slides.map((slide) => [
      slide.plantilla,
      slide.titulo,
      slide.vista,
      slide.notas,
      [...slide.fichas]
        .map((ficha) => [ficha.playerId, ficha.puesto, Math.round(ficha.x), Math.round(ficha.y)])
        .sort((a, b) => String(a).localeCompare(String(b))),
      /* Sin trazos no se añade nada: las versiones guardadas antes de que
         existieran conservan su huella y no salen como «distintas». */
      ...(slide.trazos?.length ? [huellaTrazos(slide.trazos)] : []),
      ...(slide.rivales?.length ? [huellaRivales(slide.rivales)] : []),
      /* Las capas de segunda jugada y zona del portero (30/12/2026): sólo si existen. */
      ...(slide.segunda ? [JSON.stringify(slide.segunda)] : []),
      ...(slide.zonaPortero ? [JSON.stringify(slide.zonaPortero)] : []),
    ]),
  ]);
}

export function huellaVersion(version: VersionPizarra) {
  return huellaTablero(version.rival, version.slides);
}

/**
 * Una lámina que no enseña nada: ni una cara en el campo, ni una flecha, ni
 * un rival, ni el campograma de caídas. Al exportar no sale (12/11/2026,
 * jueces: «falta directa ofensiva» salía en el PDF con el césped vacío).
 */
/** ¿Es una lámina de principios (sin campo ni puestos)? */
export function esPrincipios(slide: Pick<SlidePizarra, "plantilla">) {
  return Boolean(PLANTILLA_BY_KEY.get(slide.plantilla)?.principios);
}

export function laminaVacia(slide: SlidePizarra) {
  if (esPrincipios(slide)) return !slide.notas.some((nota) => nota.trim());
  return (
    !slide.fichas.some(enElCampo) &&
    !slide.trazos?.length &&
    !slide.rivales?.length &&
    !slide.caidas?.length
  );
}

/**
 * Las variantes de una misma acción con las consignas copiadas (12/11/2026,
 * jueces: «las variantes 1 y 2 del córner ofensivo dicen lo mismo»). Grupos
 * de índices de diapositiva, de la misma plantilla y con las mismas
 * consignas, sin contar mayúsculas ni espacios. Una sola consigna o ninguna
 * no cuenta: «Voz de mando» puede valer para las dos.
 */
export function consignasRepetidas(slides: SlidePizarra[]): number[][] {
  const grupos = new Map<string, number[]>();

  slides.forEach((slide, i) => {
    const lineas = lineasConsignas(slide.notas).filter((linea) => linea.tipo === "consigna");

    if (lineas.length < 2) return;

    const clave = `${slide.plantilla}|${lineas.map((linea) => linea.texto.toLocaleLowerCase("es-ES").replace(/\s+/g, " ")).join("|")}`;

    grupos.set(clave, [...(grupos.get(clave) ?? []), i]);
  });

  return [...grupos.values()].filter((grupo) => grupo.length > 1);
}

/** Si no hay una sola cara puesta, no hay pizarra que guardar. */
export function tieneFichas(slides: SlidePizarra[]) {
  return slides.some((slide) => slide.fichas.length > 0);
}

const fechaVersion = new Intl.DateTimeFormat("es-ES", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

/** "26 ago, 16:03", que es como se busca una versión: por cuándo fue. */
export function etiquetaVersion(cuando: string) {
  const fecha = new Date(cuando);

  return Number.isNaN(fecha.getTime()) ? cuando : fechaVersion.format(fecha);
}

/**
 * Congela el tablero tal y como está ahora y lo mete en su histórico.
 *
 * Si lo que hay ya es idéntico a la última versión guardada no se apunta nada:
 * el histórico de una jornada tiene que poder leerse, y veinte fotos iguales no
 * cuentan nada de cómo se llegó a la pizarra final.
 */
export function registraVersion(
  tablero: TableroPizarra,
  opciones: {
    cuando: string;
    motivo: MotivoVersion;
    etiqueta?: string;
    fijada?: boolean;
    /** Guardar aunque no haya cambiado nada: lo pide alguien a mano. */
    forzar?: boolean;
  },
): TableroPizarra {
  const versiones = tablero.versiones ?? [];

  const huella = huellaTablero(tablero.rival, tablero.slides);

  if (!opciones.forzar && versiones[0] && huellaVersion(versiones[0]) === huella) {
    return tablero;
  }

  const version: VersionPizarra = {
    id: nuevoId("VE"),
    creada: opciones.cuando,
    etiqueta: opciones.etiqueta?.trim() || etiquetaVersion(opciones.cuando),
    rival: tablero.rival,
    motivo: opciones.motivo,
    ...(opciones.fijada ? { fijada: true } : {}),
    slides: tablero.slides.map((slide) => ({
      ...slide,
      notas: [...slide.notas],
      fichas: slide.fichas.map((ficha) => ({ ...ficha })),
      ...(slide.trazos ? { trazos: clonaTrazos(slide.trazos) } : {}),
      ...(slide.rivales ? { rivales: clonaRivales(slide.rivales) } : {}),
    })),
  };

  return { ...tablero, versiones: podaVersiones([version, ...versiones]) };
}

/** Deja las fijadas y las `MAX_VERSIONES` automáticas más recientes. */
export function podaVersiones(versiones: VersionPizarra[]) {
  let sueltas = 0;

  return versiones.filter((version) => {
    if (version.fijada) return true;

    sueltas += 1;

    return sueltas <= MAX_VERSIONES;
  });
}

/**
 * Vuelve a una versión del histórico.
 *
 * Las diapositivas se copian con identificadores nuevos —para que editar la
 * pizarra no reescriba la versión guardada— y el nombre del rival vuelve al
 * que tenía entonces, que es parte de lo que se está restaurando.
 */
export function aplicaVersion(
  tablero: TableroPizarra,
  versionId: string,
  cuando: string,
): TableroPizarra {
  const version = (tablero.versiones ?? []).find((item) => item.id === versionId);

  if (!version) return tablero;

  return {
    ...tablero,
    rival: version.rival,
    actualizado: cuando,
    slides: version.slides.map((slide) => ({
      ...slide,
      id: nuevoId("SL"),
      notas: [...slide.notas],
      fichas: slide.fichas.map((ficha) => ({ ...ficha, id: nuevoId("FI") })),
      ...(slide.trazos ? { trazos: clonaTrazos(slide.trazos) } : {}),
      ...(slide.rivales ? { rivales: clonaRivales(slide.rivales) } : {}),
    })),
  };
}

export function fijaVersion(
  tablero: TableroPizarra,
  versionId: string,
  fijada: boolean,
): TableroPizarra {
  return {
    ...tablero,
    versiones: (tablero.versiones ?? []).map((version) =>
      version.id === versionId ? { ...version, fijada } : version,
    ),
  };
}

export function renombraVersion(
  tablero: TableroPizarra,
  versionId: string,
  etiqueta: string,
): TableroPizarra {
  return {
    ...tablero,
    versiones: (tablero.versiones ?? []).map((version) =>
      version.id === versionId
        ? { ...version, etiqueta: etiqueta.trim() || etiquetaVersion(version.creada) }
        : version,
    ),
  };
}

export function quitaVersion(tablero: TableroPizarra, versionId: string): TableroPizarra {
  return {
    ...tablero,
    versiones: (tablero.versiones ?? []).filter((version) => version.id !== versionId),
  };
}

/** El puesto con su plantilla resuelta. */
const PUESTOS_CACHE = new WeakMap<SlidePizarra, PuestoAbp[]>();

export function puestosDe(slide: SlidePizarra): PuestoAbp[] {
  const guardados = PUESTOS_CACHE.get(slide);

  if (guardados) return guardados;

  const puestos = PLANTILLA_BY_KEY.get(slide.plantilla)?.puestos ?? [];
  const sitios = slide.sitios;
  /* La sigla reescrita en esta diapositiva (la chapa y la caja); el `code` no se toca. */
  const siglas = slide.textos?.siglas;

  const base =
    !sitios && !siglas
      ? puestos
      : puestos.map((puesto) => {
          const sitio = sitios?.[puesto.key];
          const sigla = siglas?.[puesto.key] ? limpiaSigla(siglas[puesto.key]) : "";

          if (!sitio && !sigla) return puesto;

          return { ...puesto, ...(sitio ?? {}), ...(sigla ? { sigla } : {}) };
        });

  /*
  | 07/11/2026 (jueces, ronda 14): una sigla con dos significados en la misma
  | diapositiva («E» = Corta y Zaguero) se resolvía a mano con un botón. Ahora
  | se resuelve sola al pintarla: los puestos que chocan llevan siglas
  | distintas (las dos primeras letras de su significado) en la pantalla, el
  | PDF, el PPT y el PDF por jugador, porque todos leen de aquí. Lo que el
  | analista escribió a mano no se toca.
  */
  const auto = siglasSinChoque(base);
  const cambian = Object.keys(auto).filter((key) => !siglas?.[key]);
  const salida = cambian.length
    ? base.map((puesto) => (cambian.includes(puesto.key) ? { ...puesto, sigla: auto[puesto.key] } : puesto))
    : base;

  PUESTOS_CACHE.set(slide, salida);

  return salida;
}

/** Los puestos tal y como los escribe la plantilla: las siglas de marca de agua. */
export function puestosDePlantilla(slide: SlidePizarra): PuestoAbp[] {
  return PLANTILLA_BY_KEY.get(slide.plantilla)?.puestos ?? [];
}

/**
 * Un texto reescrito sobre la propia diapositiva (31/10/2026).
 *
 * Lo mismo que el panel «Textos de la diapositiva», pero desde el lienzo: se
 * toca el rótulo y se escribe en su sitio. Vacío vuelve a lo de la plantilla
 * (en las consignas, vacío quita la línea).
 */
export type CambioTexto =
  | { tipo: "titulo"; texto: string }
  | { tipo: "grupo"; key: string; texto: string }
  | { tipo: "sigla"; key: string; texto: string }
  | { tipo: "adorno"; indice: number; campo: "label" | "remate"; texto: string }
  /** `indice` es la posición en `slide.notas`; el texto puede traer saltos de línea. */
  | { tipo: "nota"; indice: number; texto: string }
  | { tipo: "guion"; key: keyof GuionConsigna; texto: string };

/** Aplica un `CambioTexto`. Devuelve la misma diapositiva si no cambia nada. */
export function conTexto(slide: SlidePizarra, cambio: CambioTexto): SlidePizarra {
  const plantilla = PLANTILLA_BY_KEY.get(slide.plantilla);
  const texto = cambio.texto.replace(/\s+$/g, "");

  /* Quita una clave de un objeto y lo deja fuera si se queda vacío. */
  const sinClave = <T,>(obj: Record<string, T> | undefined, clave: string) => {
    if (!obj || !(clave in obj)) return obj;
    const { [clave]: _fuera, ...resto } = obj;
    return Object.keys(resto).length ? resto : undefined;
  };

  const conTextos = (textos: TextosSlide) => {
    const limpio = Object.fromEntries(
      Object.entries(textos).filter(([, valor]) => valor !== undefined),
    ) as TextosSlide;
    const { textos: _antes, ...resto } = slide;
    return Object.keys(limpio).length ? { ...resto, textos: limpio } : resto;
  };

  switch (cambio.tipo) {
    case "titulo": {
      const titulo = texto.trim() || plantilla?.titulo || slide.titulo;
      return titulo === slide.titulo ? slide : { ...slide, titulo };
    }

    case "grupo": {
      const base = plantilla?.grupos.find((grupo) => grupo.key === cambio.key)?.label ?? "";
      const label = texto.trim();
      const grupos =
        !label || label === base
          ? sinClave(slide.textos?.grupos, cambio.key)
          : { ...slide.textos?.grupos, [cambio.key]: label };
      return conTextos({ ...slide.textos, grupos });
    }

    case "sigla": {
      const puesto = plantilla?.puestos.find((item) => item.key === cambio.key);
      const sigla = limpiaSigla(texto);
      const siglas =
        !sigla || (puesto && sigla === siglaDe(puesto))
          ? sinClave(slide.textos?.siglas, cambio.key)
          : { ...slide.textos?.siglas, [cambio.key]: sigla };
      return conTextos({ ...slide.textos, siglas });
    }

    case "adorno": {
      const lista = [...(slide.textos?.adornos ?? [])];
      while (lista.length <= cambio.indice) lista.push({});
      const base = plantilla?.adornos?.[cambio.indice];
      const original = base ? (cambio.campo === "label" ? base.label : base.tipo === "transicion" ? base.remate : "") : "";
      const valor = texto.trim();
      const uno = { ...lista[cambio.indice] };
      if (!valor || valor === original) delete uno[cambio.campo];
      else uno[cambio.campo] = valor;
      lista[cambio.indice] = uno;
      const adornos = lista.some((item) => item.label || item.remate) ? lista : undefined;
      return conTextos({ ...slide.textos, adornos });
    }

    case "nota": {
      const nuevas = texto
        .split("\n")
        .map((linea) => linea.trim())
        .filter(Boolean);
      const notas = [...slide.notas];
      notas.splice(cambio.indice, 1, ...nuevas);
      return notas.join("\n") === slide.notas.join("\n") ? slide : { ...slide, notas };
    }

    case "guion": {
      const valor = texto.trim();
      const guion: GuionConsigna = { ...slide.guion };
      if (valor) guion[cambio.key] = valor;
      else delete guion[cambio.key];
      const { guion: _antes, ...resto } = slide;
      return Object.keys(guion).length ? { ...resto, guion } : resto;
    }
  }
}

/*
| La base pintada (30/10/2026): pone en la diapositiva la colocación, los
| trazos y los rivales de su variante. Sólo si todavía no tiene ni un trazo:
| nunca pisa lo dibujado a mano. Las fichas ya puestas en un puesto se mueven
| a su sitio de la variante.
*/
export function conBase(slide: SlidePizarra, variante: number): SlidePizarra {
  if (slide.trazos?.length) return slide;

  const base = baseDe(slide.plantilla, variante);

  if (!base) return slide;

  const sitios = sitiosDeBase(slide.plantilla, base);
  const rivales = slide.rivales?.length ? slide.rivales : rivalesDeBase(base, slide.id);

  return {
    ...slide,
    sitios,
    fichas: slide.fichas.map((ficha) => (ficha.puesto && sitios[ficha.puesto] ? { ...ficha, ...sitios[ficha.puesto] } : ficha)),
    trazos: trazosDeBase(base, slide.id),
    ...(rivales ? { rivales } : {}),
    ataduras: ATADURAS,
  };
}

/** Le pone la base a cada diapositiva que la tenga, numerando las variantes por plantilla. */
function conBases(slides: SlidePizarra[]): SlidePizarra[] {
  const vistas = new Map<string, number>();

  return slides.map((slide) => {
    const n = vistas.get(slide.plantilla) ?? 0;
    vistas.set(slide.plantilla, n + 1);
    return BASES[slide.plantilla] ? conBase(slide, n) : slide;
  });
}

/*
| Los grupos y los adornos salen de la plantilla **con los rótulos reescritos
| ya puestos**. Se aplica aquí y no en el render porque por aquí pasan los dos
| que dibujan —la pantalla y la exportación a PPT y a PDF—: cambiar un rótulo y
| que el documento saliera con el viejo sería el gazapo más caro de todos.
*/
export function gruposDe(slide: SlidePizarra): GrupoAbp[] {
  /* «Dónde caen» (coding del rival) no lleva fichas: sin caja de asignaciones, el campo a lo ancho. */
  if (slide.caidas?.length) return [];

  const base = PLANTILLA_BY_KEY.get(slide.plantilla)?.grupos ?? [];

  const cambios = slide.textos?.grupos;

  if (!cambios) return base;

  return base.map((grupo) => {
    const label = cambios[grupo.key]?.trim();

    return label ? { ...grupo, label } : grupo;
  });
}

export function adornosDe(slide: SlidePizarra): AdornoAbp[] {
  const base = PLANTILLA_BY_KEY.get(slide.plantilla)?.adornos ?? [];

  const cambios = slide.textos?.adornos;

  if (!cambios) return base;

  return base.map((adorno, indice) => {
    const cambio = cambios[indice];

    if (!cambio) return adorno;

    const label = cambio.label?.trim();

    if (adorno.tipo === "zona") {
      return label ? { ...adorno, label } : adorno;
    }

    const remate = cambio.remate?.trim();

    if (!label && !remate) return adorno;

    return {
      ...adorno,
      label: label || adorno.label,
      remate: remate || adorno.remate,
    };
  });
}

/** Los adornos tal y como los escribe la plantilla, sin reescribir. */
export function adornosDePlantilla(slide: SlidePizarra): AdornoAbp[] {
  return PLANTILLA_BY_KEY.get(slide.plantilla)?.adornos ?? [];
}

/** Los grupos tal y como los escribe la plantilla, sin reescribir. */
export function gruposDePlantilla(slide: SlidePizarra): GrupoAbp[] {
  return PLANTILLA_BY_KEY.get(slide.plantilla)?.grupos ?? [];
}

/** Si el puesto lleva casilla en blanco para el dorsal del rival. */
export function pideDorsal(slide: SlidePizarra, puesto: PuestoAbp) {
  return (PLANTILLA_BY_KEY.get(slide.plantilla)?.dorsal ?? []).includes(
    puesto.grupo,
  );
}

/** Si el grupo se elige entero de una vez y no puesto a puesto. */
export function eligeEnGrupo(slide: SlidePizarra, grupoKey: string) {
  return (PLANTILLA_BY_KEY.get(slide.plantilla)?.elegirEnGrupo ?? []).includes(
    grupoKey,
  );
}

/**
 * Si en esta diapositiva la misma cara puede salir en varios sitios.
 *
 * Sólo lo dicen las plantillas donde los grupos son opciones y no puestos de
 * una misma jugada —las directas—. En el resto, poner a alguien en un puesto
 * le saca del anterior.
 */
export function admiteRepetidos(slide: SlidePizarra) {
  return PLANTILLA_BY_KEY.get(slide.plantilla)?.repite === true;
}

/** Los puestos de un grupo, en el orden en que los escribe la plantilla. */
export function puestosDeGrupo(slide: SlidePizarra, grupoKey: string) {
  return puestosDe(slide).filter((puesto) => puesto.grupo === grupoKey);
}

/** Quién ocupa un grupo, por orden de puesto y sin los huecos. */
export function ocupantesDeGrupo(slide: SlidePizarra, grupoKey: string) {
  return puestosDeGrupo(slide, grupoKey)
    .map(
      (puesto) =>
        slide.fichas.find((ficha) => ficha.puesto === puesto.key)?.playerId,
    )
    .filter(Boolean) as string[];
}

/**
 * Lo aprendido en todos los puestos de un grupo, sumado y por prioridad.
 *
 * Eligiendo por grupo, «los habituales» no pueden ser los del puesto pulsado:
 * quien lanzó el año pasado desde la izquierda es el habitual del lado, no del
 * hueco número dos. Se suman las veces de los tres puestos y se ordena igual
 * que la memoria de uno solo.
 */
export function memoriaDeGrupo(memoria: MemoriaPizarra, puestos: PuestoAbp[]) {
  const suma = new Map<string, MemoriaPuesto>();

  puestos.forEach((puesto) => {
    (memoria[puesto.key] ?? []).forEach((item) => {
      const previo = suma.get(item.playerId);

      suma.set(
        item.playerId,
        previo
          ? {
              playerId: item.playerId,
              veces: previo.veces + item.veces,
              ultima: previo.ultima > item.ultima ? previo.ultima : item.ultima,
            }
          : { ...item },
      );
    });
  });

  return ordenaMemoria([...suma.values()]);
}

/**
 * Deja en un grupo justo a los elegidos, por orden.
 *
 * Los que repiten puesto **conservan su ficha**: si alguien ya estaba de
 * primero del lado izquierdo y sólo se añade un tercero, la cara del primero
 * no se replanta y se queda donde el entrenador la hubiera arrastrado. Los
 * elegidos que estuvieran en otro puesto de la diapositiva se mueven aquí, que
 * es la misma regla que al asignar de uno en uno: nadie sale dos veces.
 *
 * Salvo donde la plantilla dice lo contrario (`repite`). En las directas los
 * grupos son opciones —izquierda, derecha, penalti— y no puestos de una misma
 * jugada: elegir al mismo tirador en dos de ellas es la decisión, no un
 * despiste, y no se le quita del otro sitio.
 */
export function conElegidosDelGrupo(
  slide: SlidePizarra,
  puestos: PuestoAbp[],
  playerIds: string[],
): SlidePizarra {
  const claves = new Set(puestos.map((puesto) => puesto.key));

  const elegidos = playerIds.slice(0, puestos.length);

  const repite = admiteRepetidos(slide);

  const previas = new Map(
    slide.fichas
      .filter((ficha) => ficha.puesto && claves.has(ficha.puesto))
      .map((ficha) => [ficha.puesto as string, ficha]),
  );

  const limpio = slide.fichas.filter(
    (ficha) =>
      !(ficha.puesto && claves.has(ficha.puesto)) &&
      (repite || !elegidos.includes(ficha.playerId)),
  );

  const nuevas = elegidos.map((playerId, indice) => {
    const previa = previas.get(puestos[indice].key);

    return previa && previa.playerId === playerId
      ? previa
      : fichaEnPuesto(slide, playerId, puestos[indice]);
  });

  return { ...slide, fichas: [...limpio, ...nuevas] };
}

export function puestoDe(slide: SlidePizarra, key: string | null) {
  if (!key) return null;

  return puestosDe(slide).find((puesto) => puesto.key === key) ?? null;
}

/**
 * Dónde cae una ficha nueva de un puesto.
 *
 * Los puestos de campo traen su sitio de la plantilla. Los que sólo viven en
 * el panel —lanzadores, penaltis— no se pintan en el campo, y por eso se les
 * da una posición fuera de él: la pizarra no los dibuja.
 */
export function sitioDe(puesto: PuestoAbp | null, indice = 0) {
  if (puesto?.x != null && puesto?.y != null) {
    return { x: puesto.x, y: puesto.y };
  }

  if (puesto) return { x: -1, y: -1 };

  /* Ficha suelta: en fila por el centro del campo, sin taparse. */
  return { x: 300 + (indice % 8) * 110, y: 620 + Math.floor(indice / 8) * 120 };
}

export function fichaNueva(
  playerId: string,
  puesto: PuestoAbp | null,
  indice = 0,
): FichaPizarra {
  const { x, y } = sitioDe(puesto, indice);

  return { id: nuevoId("FI"), playerId, puesto: puesto?.key ?? null, x, y };
}

/**
 * La ficha del que entra en un puesto de `slide` (12/11/2026).
 *
 * Nace **donde estaba el que sale**, no en el sitio de la plantilla: si a ése
 * lo habían arrastrado, sus carreras salían de allí, y el nuevo aparecía en
 * otro punto sin ninguna —la línea quedaba en el césped y al reproducir no se
 * movía nadie—. Sin nadie antes, el sitio del puesto (el de la variante si lo
 * hay, que ya lo aplica `puestoDe`).
 */
export function fichaEnPuesto(
  slide: SlidePizarra,
  playerId: string,
  puesto: PuestoAbp | null,
  indice = 0,
): FichaPizarra {
  const previa = puesto
    ? slide.fichas.find((ficha) => ficha.puesto === puesto.key && enElCampo(ficha))
    : undefined;

  const nueva = fichaNueva(playerId, puesto, indice);

  return previa ? { ...nueva, x: previa.x, y: previa.y } : nueva;
}

/**
 * Quita fichas de la diapositiva sin dejar sus carreras perdidas en el césped
 * (12/11/2026). Las de una ficha con puesto vuelven al sitio del puesto, que
 * es donde nacerá el próximo que se ponga ahí, y así las hereda; las de una
 * ficha suelta se quedan donde estaban (se borran a mano si sobran).
 */
export function quitaFichas(slide: SlidePizarra, quita: (ficha: FichaPizarra) => boolean): SlidePizarra {
  const fuera = slide.fichas.filter(quita);

  if (fuera.length === 0) return slide;

  const quedan = slide.fichas.filter((ficha) => !quita(ficha));
  let trazos = slide.trazos;

  for (const ficha of fuera) {
    const puesto = puestoDe(slide, ficha.puesto);

    if (!puesto || puesto.x == null || puesto.y == null || !enElCampo(ficha)) continue;

    /* Si otra cara está ya en ese sitio, no se le cuelgan carreras ajenas. */
    if (quedan.some((otra) => Math.hypot(otra.x - (puesto.x as number), otra.y - (puesto.y as number)) <= 3)) continue;

    trazos = arrastraTrazos(trazos, ficha, { x: puesto.x, y: puesto.y }, trazosQueSalenDe(trazos, ficha));
  }

  return { ...slide, fichas: quedan, ...(trazos ? { trazos } : {}) };
}

/** Una ficha del panel, sin sitio en el campo, no se dibuja sobre el césped. */
export function enElCampo(ficha: FichaPizarra) {
  return ficha.x >= 0 && ficha.y >= 0;
}

/* ------------------------------------------------------------------ */
/*  MEMORIA DE PUESTOS                                                 */
/* ------------------------------------------------------------------ */

/**
 * Anota que un jugador ha ocupado un puesto.
 *
 * Se cuenta por puesto y no por grupo: «rematador 1» y «rematador 3» son dos
 * sitios distintos del área y el que va al primer palo no es el que va al
 * segundo. La lista se deja ya ordenada por prioridad para que leerla sea
 * gratis.
 */
export function aprende(
  memoria: MemoriaPizarra,
  puesto: string,
  playerId: string,
  cuando: string,
): MemoriaPizarra {
  const lista = memoria[puesto] ?? [];

  const anterior = lista.find((item) => item.playerId === playerId);

  const siguiente = anterior
    ? lista.map((item) =>
        item.playerId === playerId
          ? { ...item, veces: item.veces + 1, ultima: cuando }
          : item,
      )
    : [...lista, { playerId, veces: 1, ultima: cuando }];

  return { ...memoria, [puesto]: ordenaMemoria(siguiente) };
}

/**
 * La memoria con los puestos que han cambiado de nombre ya traducidos.
 *
 * Lo aprendido va por clave de puesto, así que renombrar uno lo dejaría huérfano
 * y «colocar automáticamente» se olvidaría de quién lo hace desde agosto. Si la
 * clave nueva ya tiene lista propia, las dos se suman: es el mismo sitio.
 *
 * Devuelve **el mismo objeto** si no hay nada que traducir, para no disparar el
 * autoguardado al leer.
 */
export function normalizaMemoria(memoria: MemoriaPizarra): MemoriaPizarra {
  const renombrados = new Map<string, string>();

  for (const plantilla of PLANTILLAS) {
    for (const [antes, ahora] of Object.entries(plantilla.renombra ?? {})) {
      renombrados.set(`${plantilla.key}:${antes}`, `${plantilla.key}:${ahora}`);
    }
  }

  const conIdViejo = Object.values(memoria).some((lista) =>
    lista.some((item) => idVigente(item.playerId) !== item.playerId),
  );

  if (!conIdViejo && !Object.keys(memoria).some((clave) => renombrados.has(clave))) {
    return memoria;
  }

  const salida: MemoriaPizarra = {};

  for (const [clave, lista] of Object.entries(memoria)) {
    const destino = renombrados.get(clave) ?? clave;

    const juntas = [...(salida[destino] ?? []), ...lista].map((item) =>
      idVigente(item.playerId) === item.playerId ? item : { ...item, playerId: idVigente(item.playerId) },
    );

    /* Un jugador puede salir en las dos listas: se suman sus veces. */
    const porJugador = new Map<string, MemoriaPuesto>();

    for (const item of juntas) {
      const previo = porJugador.get(item.playerId);

      porJugador.set(
        item.playerId,
        previo
          ? {
              playerId: item.playerId,
              veces: previo.veces + item.veces,
              ultima: previo.ultima > item.ultima ? previo.ultima : item.ultima,
            }
          : item,
      );
    }

    salida[destino] = ordenaMemoria([...porJugador.values()]);
  }

  return salida;
}

/** Manda quién lo ha hecho más veces; a igualdad, quien lo hizo más tarde. */
export function ordenaMemoria(lista: MemoriaPuesto[]) {
  return [...lista].sort(
    (a, b) => b.veces - a.veces || b.ultima.localeCompare(a.ultima),
  );
}

/** Los candidatos de un puesto, por prioridad. */
export function prioridadDe(memoria: MemoriaPizarra, puesto: string) {
  return (memoria[puesto] ?? []).map((item) => item.playerId);
}

/**
 * Rellena los puestos vacíos de una diapositiva con lo aprendido.
 *
 * Dos reglas y las dos importan. **Nadie se repite dentro de una diapositiva**:
 * un jugador no puede ser a la vez el rematador 1 y el que cierra, y la memoria
 * por sí sola lo propondría para los dos. Y **no se toca lo que ya está
 * puesto**: si el entrenador ha colocado a alguien a mano, colocar
 * automáticamente rellena lo que falta, no rehace su trabajo.
 *
 * En las diapositivas de opciones (`repite`) la primera regla se estrecha a
 * cada grupo: el mismo tirador puede salir en la izquierda, en la derecha y en
 * el penalti —que es lo normal— pero no dos veces en el mismo lado.
 *
 * Devuelve las fichas nuevas; los puestos sin candidato se quedan vacíos, que
 * es más honesto que poner al primero de la plantilla.
 */
export function colocaAutomatico(
  slide: SlidePizarra,
  memoria: MemoriaPizarra,
  disponibles: Set<string>,
): FichaPizarra[] {
  const ocupados = new Set(
    slide.fichas.map((ficha) => ficha.puesto).filter(Boolean) as string[],
  );

  const repite = admiteRepetidos(slide);

  const puestos = puestosDe(slide);

  const puestoPorClave = new Map(
    puestos.map((puesto) => [puesto.key, puesto]),
  );

  /*
  | Con `repite`, un cubo por grupo; sin él, uno para toda la diapositiva. Se
  | crean todos de antemano: una ficha suelta tiene que caer en los cubos de
  | los grupos que todavía no ha visitado nadie.
  */
  const cubos = new Map<string, Set<string>>(
    (repite ? [...new Set(puestos.map((puesto) => puesto.grupo))] : ["*"]).map(
      (clave) => [clave, new Set<string>()],
    ),
  );

  const cuboDe = (grupo: string) => {
    const clave = repite ? grupo : "*";

    let cubo = cubos.get(clave);

    if (!cubo) {
      cubo = new Set<string>();
      cubos.set(clave, cubo);
    }

    return cubo;
  };

  slide.fichas.forEach((ficha) => {
    const grupo = ficha.puesto
      ? puestoPorClave.get(ficha.puesto)?.grupo
      : undefined;

    /* Una ficha suelta —sin puesto— no es de nadie: ocupa en toda la hoja. */
    if (repite && !grupo) {
      cubos.forEach((cubo) => cubo.add(ficha.playerId));

      return;
    }

    cuboDe(grupo ?? "*").add(ficha.playerId);
  });

  const nuevas: FichaPizarra[] = [];

  puestos.forEach((puesto) => {
    if (ocupados.has(puesto.key)) return;

    const usados = cuboDe(puesto.grupo);

    const elegido = prioridadDe(memoria, puesto.key).find(
      (playerId) => disponibles.has(playerId) && !usados.has(playerId),
    );

    if (!elegido) return;

    usados.add(elegido);
    nuevas.push(fichaNueva(elegido, puesto));
  });

  return nuevas;
}

/**
 * Cuántos puestos de la diapositiva tienen a alguien.
 *
 * Se cuentan cruzando con la plantilla y no contando las fichas: una pizarra
 * guardada hace semanas puede llevar fichas de un puesto que la plantilla ya
 * no tiene, y contándolas a secas salía «11/10 puestos».
 */
export function cuentaPuestos(slide: SlidePizarra) {
  const puestos = puestosDe(slide);

  const ocupados = new Set(
    slide.fichas.map((ficha) => ficha.puesto).filter(Boolean) as string[],
  );

  return {
    total: puestos.length,
    cubiertos: puestos.filter((puesto) => ocupados.has(puesto.key)).length,
  };
}

/* ------------------------------------------------------------------ */
/*  CONSIGNAS EN LA SALA                                               */
/* ------------------------------------------------------------------ */

/** Por encima de esto, una consigna no se lee de un vistazo en la sala. */
export const CONSIGNA_LARGA = 90;

/** Cuántas consignas caben en la franja sin que se lea como un párrafo. */
export const CONSIGNAS_MAX = 3;

/**
 * Una consigna tal y como se pinta.
 *
 * Se escriben deprisa y a menudo en mayúsculas sostenidas, que a tamaño de
 * proyección se leen peor que la caja normal. Si casi todas las letras son
 * mayúsculas, la línea pasa a minúsculas con la primera en mayúscula; si no,
 * se respeta como está (hay nombres y siglas que el cuerpo técnico escribe a
 * posta). «1ª» pasa a «1.ª», como se escribe el ordinal.
 */
/* «lanzadador», «ultimo»: erratas de la hoja corregidas al pintar (06/11/2026). */

export function normalizaConsigna(texto: string) {
  const base = puntuaConsigna(normalizaConsignaBase(texto));

  /* Primera letra en mayúscula, sin tocar nada más del texto. */
  return base.charAt(0).toLocaleUpperCase("es-ES") + base.slice(1);
}

/*
| 12/11/2026 (jueces, marketing): «Joan-Mario+ Dani-Cestero», «va a  juego»,
| «2. directa: sacador…». Espacios de más fuera, el «+» con un espacio a cada
| lado, sin espacio antes de coma o punto y mayúscula al empezar cada frase
| (tras un punto o tras el número de orden). Las parejas con guion
| («Joan-Mario») se quedan juntas: es como las escribe el cuerpo técnico.
*/
function puntuaConsigna(texto: string) {
  return texto
    .replace(/\s*\+\s*/g, " + ")
    /* 16/11/2026 (jueces): «Joan /Mario» → «Joan / Mario» (entre palabras; «1/2» se queda). */
    .replace(/([A-Za-zÁÉÍÓÚÜÑáéíóúüñ])\s*\/\s*(?=[A-Za-zÁÉÍÓÚÜÑáéíóúüñ])/g, "$1 / ")
    /* «amplia portería» es el verbo (el adjetivo iría detrás: «portería amplia»). */
    .replace(/\b([Aa])mplia (la )?(porter[ií]a)/g, (_, a: string, la = "", p: string) => `${a}mplía ${la}${p.replace("porteria", "portería")}`)
    .replace(/\s+([,.;:])/g, "$1")
    .replace(/([,;:])(?=[A-Za-zÁÉÍÓÚÜÑáéíóúüñ])/g, "$1 ")
    .replace(/\s{2,}/g, " ")
    .replace(/(^|[.!?]\s+|^\d{1,2}\.\s+)([a-záéíóúüñ])/g, (_, antes: string, letra: string) => antes + letra.toLocaleUpperCase("es-ES"))
    .trim();
}

function normalizaConsignaBase(texto: string) {
  const limpio = corrigeErratas(texto)
    .trim()
    .replace(/(\d)([ªº])/g, "$1.$2")
    /* «2.DIRECTA» sin espacio tras el número de orden. */
    /* «1.er palo» es un ordinal, no el número de orden (12/11/2026: salía «1. Er palo»). */
    .replace(/(^|\s)(\d{1,2})\.(?![eE][rR]\b)(?=[A-Za-zÁÉÍÓÚÜÑáéíóúüñ])/g, "$1$2. ");

  const letras = limpio.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, "");
  const mayusculas = letras.replace(/[^A-ZÁÉÍÓÚÜÑ]/g, "").length;

  if (letras.length < 4) return limpio;

  if (mayusculas / letras.length >= 0.8) {
    const bajada = limpio.toLocaleLowerCase("es-ES");

    return bajada.charAt(0).toLocaleUpperCase("es-ES") + bajada.slice(1);
  }

  /*
  | Una línea a medio escribir en mayúsculas («PORTERO LIDERA LA atención…»):
  | se bajan las palabras en mayúsculas del arranque, que son las que se
  | quedaron con el bloqueo puesto.
  */
  /*
  | 10/11/2026 (jueces): también los tramos en mayúsculas a media línea
  | («SACADOR Aguado Y SON DIRECTAS PARA REMATE»): dos o más palabras
  | seguidas en mayúsculas, alguna de cuatro letras o más, se bajan. Las
  | siglas sueltas («ABP», «R1») se quedan; los nombres los vuelve a subir
  | quien pinta (`ajustaNombres`).
  */
  const palabras = bajaTramosEnMayusculas(limpio).split(" ");
  let i = 0;

  while (i < palabras.length && /^[A-ZÁÉÍÓÚÜÑ]{2,}[.,;:]?$/.test(palabras[i])) {
    palabras[i] = palabras[i].toLocaleLowerCase("es-ES");
    i += 1;
  }

  if (i < 2) return palabras.join(" ");

  const junta = palabras.join(" ");

  return junta.charAt(0).toLocaleUpperCase("es-ES") + junta.slice(1);
}

function bajaTramosEnMayusculas(texto: string) {
  const palabras = texto.split(" ");
  const gritada = (p: string) => /^[A-ZÁÉÍÓÚÜÑ]{1,}[.,;:]?$/.test(p) && !/\d/.test(p);
  let i = 0;

  while (i < palabras.length) {
    if (!gritada(palabras[i])) {
      i += 1;
      continue;
    }

    let j = i;

    while (j < palabras.length && gritada(palabras[j])) j += 1;

    const tramo = palabras.slice(i, j);

    if (tramo.length >= 2 && tramo.some((p) => p.replace(/[.,;:]$/, "").length >= 4)) {
      for (let k = i; k < j; k += 1) palabras[k] = palabras[k].toLocaleLowerCase("es-ES");
    }

    i = j;
  }

  return palabras.join(" ");
}

export type LineaConsigna =
  | { tipo: "subtitulo" | "consigna"; texto: string }
  | { tipo: "guion"; rotulo: string; texto: string };

/** Las tres casillas fijas de la jugada, en el orden en que se cuentan. */
export type GuionConsigna = { senal?: string; rutina?: string; intencion?: string };

export const CASILLAS_GUION = [
  { key: "senal", rotulo: "Señal", ejemplo: "Brazo levantado desde el banquillo" },
  { key: "rutina", rotulo: "Rutina", ejemplo: "Directa a zona 2 con bloqueo del 9" },
  { key: "intencion", rotulo: "Intención", ejemplo: "Centro al segundo palo en movimiento" },
] as const;

/**
 * Todo lo que va en la franja de consignas: primero la señal, la rutina y la
 * intención que estén escritas, cada una con su rótulo, y después las
 * consignas de texto libre.
 */
export function lineasDeSlide(
  slide: Pick<SlidePizarra, "notas" | "guion">,
  ajusta?: (texto: string) => string,
): LineaConsigna[] {
  const guion = CASILLAS_GUION.flatMap((casilla) => {
    const texto = slide.guion?.[casilla.key]?.trim();

    return texto ? [{ tipo: "guion" as const, rotulo: casilla.rotulo, texto: normalizaConsigna(texto) }] : [];
  });

  return [...guion, ...lineasConsignas(slide.notas)].map((linea) =>
    ajusta ? { ...linea, texto: ajusta(linea.texto) } : linea,
  );
}

/**
 * Junta las consignas que sobran (más de `CONSIGNAS_MAX`) en la última que
 * cabe, separadas por « · ». Los rótulos (líneas que acaban en «:») se quedan
 * donde están. Si no sobra nada, devuelve las notas tal cual.
 */
export function juntaConsignas(notas: string[]): string[] {
  const lineas = notas.map((nota) => nota.trim()).filter(Boolean);
  const total = lineas.filter((nota) => !nota.endsWith(":")).length;

  if (total <= CONSIGNAS_MAX) return notas;

  const sinPunto = (nota: string) => nota.replace(/[.;]+$/, "");
  const salida: string[] = [];
  let vistas = 0;
  let ultima = 0;

  for (const nota of lineas) {
    if (nota.endsWith(":")) {
      salida.push(nota);
      continue;
    }

    vistas += 1;

    if (vistas <= CONSIGNAS_MAX) {
      salida.push(nota);
      ultima = salida.length - 1;
    } else {
      salida[ultima] = `${sinPunto(salida[ultima])} · ${sinPunto(nota)}`;
    }
  }

  return salida;
}

/**
 * Las consignas de la diapositiva, listas para pintar.
 *
 * Una línea que acaba en dos puntos («ORDEN:») no es una consigna: es el
 * rótulo de las que vienen detrás, y con viñeta se leía como una consigna
 * vacía. Va como subtítulo, sin los dos puntos.
 */
export function lineasConsignas(notas: string[]): LineaConsigna[] {
  return notas
    .map((nota) => nota.trim())
    .filter(Boolean)
    .map((nota) =>
      nota.endsWith(":")
        ? { tipo: "subtitulo" as const, texto: normalizaConsigna(nota.slice(0, -1)) }
        : { tipo: "consigna" as const, texto: normalizaConsigna(nota) },
    );
}

/**
 * Qué le sobra a las consignas para leerse en la sala: más de tres, o alguna
 * de más de 90 caracteres. Se avisa en el editor; la diapositiva no se toca.
 */
export function avisosConsignas(notas: string[]) {
  const lineas = lineasConsignas(notas).filter((linea) => linea.tipo === "consigna");

  const largasLineas = lineas.filter((linea) => linea.texto.length > CONSIGNA_LARGA);
  const largas = largasLineas.length;

  /* Cuáles son, por el arranque de cada una. */
  const cuales = largasLineas
    .map((linea) => `«${linea.texto.slice(0, 24).trimEnd()}…» ${linea.texto.length}`)
    .join(", ");

  const avisos: string[] = [];

  if (lineas.length > CONSIGNAS_MAX) {
    avisos.push(
      `Junta ${lineas.length - CONSIGNAS_MAX === 1 ? "una consigna" : `${lineas.length - CONSIGNAS_MAX} consignas`}: en la sala se leen bien ${CONSIGNAS_MAX}.`,
    );
  }

  if (largas > 0) {
    avisos.push(
      largas === 1
        ? `Una consigna pasa de ${CONSIGNA_LARGA} caracteres (${cuales}): córtala en dos o resúmela.`
        : `${largas} consignas pasan de ${CONSIGNA_LARGA} caracteres (${cuales}): córtalas o resúmelas.`,
    );
  }

  return avisos;
}

/**
 * El título que se ve en la cabecera.
 *
 * En una pizarra con dos córneres ofensivos, las dos diapositivas se llamaban
 * igual y en el proyector no se distinguía una variante de la otra. Si el
 * título se repite, se le añade la primera consigna que va detrás de «Orden»
 * (o, si no la hay, la primera consigna), cortada por palabras.
 */
export function tituloVisible(slides: SlidePizarra[], indice: number) {
  const slide = slides[indice];

  if (!slide) return "";

  const titulo = slide.titulo.trim();

  const repetido = slides.some(
    (otra, i) => i !== indice && otra.titulo.trim().toLowerCase() === titulo.toLowerCase(),
  );

  if (!repetido) return nombreDeSlide(titulo);

  /*
  | 10/11/2026 (jueces): las tres de córner salían con la misma pista
  | («1. cortas para 3x2.»). Si la pista se repite entre las del mismo
  | título, cada una lleva su número de variante; y sin el «1.» de delante
  | ni el punto final.
  */
  const hermanas = slides
    .map((otra, i) => ({ otra, i }))
    .filter(({ otra }) => otra.titulo.trim().toLowerCase() === titulo.toLowerCase());
  const pista = pistaDe(slide);
  const pistaRepetida = hermanas.some(({ otra, i }) => i !== indice && pistaDe(otra).toLowerCase() === pista.toLowerCase());

  if (!pista || pistaRepetida) {
    const numero = hermanas.findIndex(({ i }) => i === indice) + 1;

    return `${nombreDeSlide(titulo)} · variante ${numero} de ${hermanas.length}`;
  }

  /* Hasta los dos puntos, si los hay («1.ª y 2.ª: …» → «1.ª y 2.ª»). */
  const corta = pista.includes(":") ? pista.split(":")[0] : pista;

  const palabras = corta.split(/\s+/);
  let pie = "";

  for (const palabra of palabras) {
    if ((pie + " " + palabra).trim().length > 34) break;
    pie = (pie + " " + palabra).trim();
  }

  return pie ? `${nombreDeSlide(titulo)} · ${limpiaPista(pie)}` : nombreDeSlide(titulo);
}

/** La primera consigna tras «Orden» (o la primera), sin el número de orden ni el punto final. */
function pistaDe(slide: SlidePizarra) {
  const lineas = lineasConsignas(slide.notas);
  const orden = lineas.findIndex((linea) => linea.tipo === "subtitulo" && /^orden/i.test(linea.texto));
  const texto = (orden >= 0 ? lineas.slice(orden + 1) : lineas).find((linea) => linea.tipo === "consigna")?.texto ?? "";
  const limpio = texto.replace(/^\s*\d{1,2}\s*[.)]\s*/, "").replace(/[.;:,\s]+$/, "").trim();

  return limpio ? limpio.charAt(0).toLocaleUpperCase("es-ES") + limpio.slice(1) : "";
}

/*
| 07/11/2026 (jueces): los nombres de diapositiva, como los defensivos.
| «DIRECTAS A PORTERÍA» → «FALTA DIRECTA OFENSIVA» (la defensiva se llama
| «FALTA DIRECTA DEFENSIVA»), y la pista «4.º Y 5.º» → «4.º y 5.º».
*/
function nombreDeSlide(titulo: string) {
  return /^directas a porter[ií]a$/i.test(titulo.trim()) ? "FALTA DIRECTA OFENSIVA" : titulo;
}

function limpiaPista(pista: string) {
  return pista.replace(/(\d\.?[ºª])\s+Y\s+(?=\d)/g, "$1 y ");
}
