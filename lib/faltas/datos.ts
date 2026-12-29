/**
 * Faltas etiquetadas a mano mirando el vídeo del partido.
 *
 * ESTE FICHERO SE GENERA. No lo edites: lo escribe
 * scripts/faltas-datos.mjs a partir de los CSV de
 * Downloads/RMCF CASTILLA/ANALISIS FALTAS.
 *
 * Generado: 2026-12-29
 */

export type LadoFalta = "ofensivo" | "defensivo";

export type Falta = {
  /** "of-c03": de qué clip salió, para poder volver al vídeo. */
  clip: string;
  /** Ofensivo = a favor del Castilla. Defensivo = del rival. */
  lado: LadoFalta;
  /** Tercio del campo, contado hacia la portería que ataca quien saca. */
  zona: string;
  carril: string;
  /** "frontal" · "media" · "lejana". */
  distancia: string;
  /**
   * Cuántos defensores hay entre la falta y su propia portería, portero
   * incluido. `null` cuando no se veía el campo entero para contarlos.
   */
  entre: number | null;
  /** «12'03" (táctica 12:58)»: minuto de la retransmisión y, si hay desfases, de la táctica. Vacío si no se sabe. */
  minuto: string;
  nota: string;
  /**
   * El jugador NUESTRO: en una falta en contra, el que la comete; en una a
   * favor, el que la recibe. Sale del timeline de Hudl (sesión por jugador)
   * cuando la falta casa con una suya; sin timeline (Sant Andreu, etiquetado
   * desde clips) no lo hay.
   */
  jugador?: string;
  /** El partido en Hudl y el segundo de su vídeo en que empieza la jugada (Hudl no enlaza a un instante). */
  hudl?: { url: string; seg: number };
  /** Nuestro corte de la falta (del vídeo de Hudl), en el bucket. */
  video?: string;
};

export type PartidoFaltas = {
  id: string;
  jornada: string;
  rival: string;
  local: boolean;
  fecha: string;
  resultado: string;
  /** De dónde salieron los clips, para poder volver al vídeo. */
  clips: string;
  notas: string[];
  faltas: Falta[];
};

export const PARTIDOS: PartidoFaltas[] = [
  {
    "jornada": "J3",
    "rival": "Águilas FC",
    "local": false,
    "fecha": "2026-09-12",
    "resultado": "1-0",
    "clips": "Hudl · Castilla · «2026-09-12 Águilas - Real Madrid Castilla 1 - 0» (timeline de Sportscode)",
    "notas": [
      "Sale del timeline de Sportscode subido a Hudl —minuto, quién la hace, sobre quién y la tarjeta— y cada falta se ha mirado después en la retransmisión: zona, carril, distancia y la nota salen de la imagen.",
      "Los defensores entre la falta y la portería no se cuentan en este partido: la retransmisión no enseña el campo entero.",
      "El campo se cuenta siempre hacia la portería que ataca quien saca la falta."
    ],
    "id": "aguilas",
    "faltas": [
      {
        "clip": "of-c01",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": null,
        "nota": "T1 min 4. Falta de José Mas (del Águilas FC) sobre Roberto Martín. La acción llega en una disputa cerca del círculo central y no se distingue bien el punto exacto ni el saque.",
        "minuto": "3'51\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWE3N2JmMDEyNDI5NTJlYzIwOWI5YmE=",
          "seg": 229
        },
        "jugador": "Roberto Martín",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/aguilas-of-229.mp4"
      },
      {
        "clip": "of-c02",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "derecha",
        "distancia": "media",
        "entre": null,
        "nota": "T1 min 7. Falta de Mario Abenza (del Águilas FC) sobre Roberto Martín. El árbitro saca la amarilla entre las protestas de los jugadores del Águilas, sin que se vea el punto exacto de la falta.",
        "minuto": "7'01\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWE3N2JmMDEyNDI5NTJlYzIwOWI5YmE=",
          "seg": 419
        },
        "jugador": "Roberto Martín",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/aguilas-of-419.mp4"
      },
      {
        "clip": "def-c01",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": null,
        "nota": "T1 min 9. Falta de Jorge Cestero (del Castilla) sobre José Manuel Raigal. José Manuel Raigal queda en el suelo junto a la banda y el árbitro le enseña la amarilla a Jorge Cestero.",
        "minuto": "8'41\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWE3N2JmMDEyNDI5NTJlYzIwOWI5YmE=",
          "seg": 519
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/aguilas-def-519.mp4"
      },
      {
        "clip": "of-c03",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "izquierda",
        "distancia": "media",
        "entre": null,
        "nota": "T1 min 34. Falta de Serpeta (del Águilas FC) sobre Diego Aguado. Diego Aguado cae junto a la banda izquierda en campo del Águilas y un jugador del Castilla coge el balón para colocarlo.",
        "minuto": "33'19\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWE3N2JmMDEyNDI5NTJlYzIwOWI5YmE=",
          "seg": 1997
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/aguilas-of-1997.mp4"
      },
      {
        "clip": "of-c04",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": null,
        "nota": "T1 min 37. Falta de Mario Abenza (del Águilas FC) sobre Roberto Martín. Roberto Martín queda en el suelo por la banda derecha a la altura del medio campo.",
        "minuto": "36'14\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWE3N2JmMDEyNDI5NTJlYzIwOWI5YmE=",
          "seg": 2172
        },
        "jugador": "Roberto Martín",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/aguilas-of-2172.mp4"
      },
      {
        "clip": "of-c05",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "centro",
        "distancia": "frontal",
        "entre": null,
        "nota": "T1 min 42. Falta de Héctor Martinez (del Águilas FC) sobre Pol Fortuny. Pol Fortuny cae por el centro en campo del Águilas, entre el área y la línea de medio campo.",
        "minuto": "41'30\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWE3N2JmMDEyNDI5NTJlYzIwOWI5YmE=",
          "seg": 2488
        },
        "jugador": "Pol Fortuny",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/aguilas-of-2488.mp4"
      },
      {
        "clip": "of-c06",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": null,
        "nota": "T1 min 48. Falta de Javi Castedo (del Águilas FC) sobre Álvaro Leiva. Entrada sobre Álvaro Leiva pegado a la banda izquierda, nada más pasar la línea de medio campo, y queda tendido junto a la línea.",
        "minuto": "45+2'52\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWE3N2JmMDEyNDI5NTJlYzIwOWI5YmE=",
          "seg": 2870
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/aguilas-of-2870.mp4"
      },
      {
        "clip": "of-c07",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": null,
        "nota": "T2 min 47. Falta de Johan Terranova (del Águilas FC) sobre Álvaro Leiva. Álvaro Leiva cae por la banda izquierda pasada la línea de medio campo y el árbitro habla con los jugadores antes del saque.",
        "minuto": "46'27\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWE3N2JmMDEyNDI5NTJlYzIwOWI5YmE=",
          "seg": 3105
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/aguilas-of-3105.mp4"
      },
      {
        "clip": "def-c02",
        "lado": "defensivo",
        "zona": "campo rival",
        "carril": "centro",
        "distancia": "frontal",
        "entre": null,
        "nota": "T2 min 52. Falta de Rachad Fettal (del Castilla) sobre Álex Revuelta. Álex Revuelta cae por el centro, unos metros por delante del área del Castilla.",
        "minuto": "51'15\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWE3N2JmMDEyNDI5NTJlYzIwOWI5YmE=",
          "seg": 3393
        },
        "jugador": "Rachad Fettal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/aguilas-def-3393.mp4"
      },
      {
        "clip": "of-c08",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": null,
        "nota": "T2 min 55. Falta de Héctor Martinez (del Águilas FC) sobre Pol Fortuny.",
        "minuto": "54'56\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWE3N2JmMDEyNDI5NTJlYzIwOWI5YmE=",
          "seg": 3614
        },
        "jugador": "Pol Fortuny",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/aguilas-of-3614.mp4"
      },
      {
        "clip": "def-c03",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": null,
        "nota": "T2 min 59. Falta de Álvaro Leiva (del Castilla) sobre Serpeta. No se distingue el punto de la falta y Serpeta acaba sentado junto a la banda mientras el árbitro se acerca.",
        "minuto": "58'48\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWE3N2JmMDEyNDI5NTJlYzIwOWI5YmE=",
          "seg": 3846
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/aguilas-def-3846.mp4"
      },
      {
        "clip": "of-c09",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "izquierda",
        "distancia": "media",
        "entre": null,
        "nota": "T2 min 62. Falta de Yasser El Arbaoui (del Águilas FC) sobre Álvaro Leiva. Álvaro Leiva cae por la banda izquierda junto al área del Águilas.",
        "minuto": "61'18\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWE3N2JmMDEyNDI5NTJlYzIwOWI5YmE=",
          "seg": 3996
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/aguilas-of-3996.mp4"
      },
      {
        "clip": "of-c10",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": null,
        "nota": "T2 min 64. Falta de Gonzalo Serrano (del Águilas FC) sobre Joan Martínez. Joan Martínez cae por el centro en campo propio, entre el área del Castilla y la línea de medio campo.",
        "minuto": "63'14\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWE3N2JmMDEyNDI5NTJlYzIwOWI5YmE=",
          "seg": 4112
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/aguilas-of-4112.mp4"
      },
      {
        "clip": "of-c11",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "izquierda",
        "distancia": "frontal",
        "entre": null,
        "nota": "T2 min 64. Penalti de Johan Terranova (del Águilas FC) sobre Diego Aguado. Sólo se ve la jugada del Castilla avanzando hacia el área del Águilas, sin llegar a verse el penalti.",
        "minuto": "63'59\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWE3N2JmMDEyNDI5NTJlYzIwOWI5YmE=",
          "seg": 4157
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/aguilas-of-4157.mp4"
      },
      {
        "clip": "of-c12",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": null,
        "nota": "T2 min 72. Falta de Gonzalo Serrano (del Águilas FC) sobre Mario Rivas. Tras un balón al área del Castilla quedan jugadores en el suelo cerca de la portería y el juego se para. Amarilla.",
        "minuto": "71'40\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWE3N2JmMDEyNDI5NTJlYzIwOWI5YmE=",
          "seg": 4618
        },
        "jugador": "Mario Rivas",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/aguilas-of-4618.mp4"
      },
      {
        "clip": "of-c13",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "derecha",
        "distancia": "media",
        "entre": null,
        "nota": "T2 min 74. Falta de Dani Merchán (del Águilas FC) sobre Jesús Fortea. Jesús Fortea cae por la banda derecha en campo del Águilas y un jugador del Águilas protesta de rodillas. Amarilla.",
        "minuto": "73'24\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWE3N2JmMDEyNDI5NTJlYzIwOWI5YmE=",
          "seg": 4722
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/aguilas-of-4722.mp4"
      },
      {
        "clip": "def-c04",
        "lado": "defensivo",
        "zona": "campo rival",
        "carril": "centro",
        "distancia": "frontal",
        "entre": null,
        "nota": "T2 min 75. Falta de Mario Rivas (del Castilla) sobre Yasser El Arbaoui. Yasser El Arbaoui cae justo delante del área del Castilla y el árbitro le enseña la amarilla a Mario Rivas.",
        "minuto": "74'47\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWE3N2JmMDEyNDI5NTJlYzIwOWI5YmE=",
          "seg": 4805
        },
        "jugador": "Mario Rivas",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/aguilas-def-4805.mp4"
      },
      {
        "clip": "of-c14",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": null,
        "nota": "T2 min 87. Falta de Adri Heredia (del Águilas FC) sobre Daniel Yáñez. Daniel Yáñez cae por la banda derecha nada más pasar la línea de medio campo.",
        "minuto": "86'20\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWE3N2JmMDEyNDI5NTJlYzIwOWI5YmE=",
          "seg": 5498
        },
        "jugador": "Daniel Yáñez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/aguilas-of-5498.mp4"
      },
      {
        "clip": "of-c15",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": null,
        "nota": "T2 min 94. Falta de Adrián Pérez (del Águilas FC) sobre Ángel Carvajal. Llega tras un saque de banda del Castilla y la falta, cerca de la línea de medio campo, no se distingue bien.",
        "minuto": "90+4'02\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWE3N2JmMDEyNDI5NTJlYzIwOWI5YmE=",
          "seg": 5960
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/aguilas-of-5960.mp4"
      },
      {
        "clip": "of-c16",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": null,
        "nota": "T2 min 97. Falta de Jesús Carrillo (del Águilas FC) sobre Roberto Martín. Roberto Martín cae a la altura del círculo central, en campo propio.",
        "minuto": "90+6'09\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWE3N2JmMDEyNDI5NTJlYzIwOWI5YmE=",
          "seg": 6087
        },
        "jugador": "Roberto Martín",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/aguilas-of-6087.mp4"
      }
    ]
  },
  {
    "id": "sant-andreu",
    "jornada": "J4",
    "rival": "UE Sant Andreu",
    "local": false,
    "fecha": "2026-09-23",
    "resultado": "1-1",
    "clips": "Hudl · Castilla · «2026-09-23 Sant Andreu - Real Madrid Castilla 1 - 1» (timeline de Sportscode) y la cámara táctica J 04 - SANT ANDREU - RM CASTILLA.mov",
    "notas": [
      "Sale del timeline de Sportscode subido a Hudl —minuto, quién la hace, sobre quién y la tarjeta— y cada falta se ha mirado después en la cámara táctica del club: zona, carril, distancia y la nota salen de la imagen.",
      "Los defensores entre la falta y la portería no se cuentan en este partido: la cámara táctica aplasta el campo lejano y no se distinguen todos.",
      "El campo se cuenta siempre hacia la portería que ataca quien saca la falta: «campo propio» es el del que la saca, no el nuestro."
    ],
    "faltas": [
      {
        "clip": "def-c01",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": null,
        "nota": "T1 min 3. Falta de Mario Rivas (del Castilla) sobre Jaume Tovar. El juego está en torno al círculo central pero no se distingue la falta ni el saque.",
        "minuto": "2'07\" (táctica 2:41)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJjMTJkYWZjMTkzYTQzY2E2MDI4MTY=",
          "seg": 125
        },
        "jugador": "Mario Rivas",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/sant-andreu-def-125.mp4"
      },
      {
        "clip": "of-c01",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": null,
        "nota": "T1 min 4. Falta de Jaume Tovar (del UE Sant Andreu) sobre Mario Rivas. Se saca pegado a la banda izquierda a la altura de nuestra área y el Castilla sigue la jugada en corto por fuera.",
        "minuto": "3'24\" (táctica 3:58)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJjMTJkYWZjMTkzYTQzY2E2MDI4MTY=",
          "seg": 202
        },
        "jugador": "Mario Rivas",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/sant-andreu-of-202.mp4"
      },
      {
        "clip": "def-c02",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": null,
        "nota": "T1 min 4. Falta de Pol Fortuny (del Castilla) sobre Pau Darbra. El juego está en el círculo central pero no se distingue la falta ni el saque.",
        "minuto": "3'56\" (táctica 4:30)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJjMTJkYWZjMTkzYTQzY2E2MDI4MTY=",
          "seg": 234
        },
        "jugador": "Pol Fortuny",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/sant-andreu-def-234.mp4"
      },
      {
        "clip": "def-c03",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": null,
        "nota": "T1 min 6. Falta de Oscar Naasei (del Castilla) sobre Jaume Tovar. Amarilla. Corrillo en el centro justo dentro de nuestro campo y el juego se reanuda en corto por el centro.",
        "minuto": "5'37\" (táctica 6:12)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJjMTJkYWZjMTkzYTQzY2E2MDI4MTY=",
          "seg": 335
        },
        "jugador": "Oscar Naasei",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/sant-andreu-def-335.mp4"
      },
      {
        "clip": "def-c04",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": null,
        "nota": "T1 min 8. Falta de Martínez (del Castilla) sobre Alberto García. El juego está en el medio campo pero no se distingue la falta ni el saque.",
        "minuto": "7'08\" (táctica 7:42)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJjMTJkYWZjMTkzYTQzY2E2MDI4MTY=",
          "seg": 426
        },
        "jugador": "Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/sant-andreu-def-426.mp4"
      },
      {
        "clip": "of-c02",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": null,
        "nota": "T1 min 11. Falta de Alberto García (del UE Sant Andreu) sobre Thiago Pitarch. Amarilla. El juego se mueve en nuestro campo por el centro pero no se distingue el punto exacto de la falta ni el saque.",
        "minuto": "10'32\" (táctica 11:07)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJjMTJkYWZjMTkzYTQzY2E2MDI4MTY=",
          "seg": 630
        },
        "jugador": "Thiago Pitarch",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/sant-andreu-of-630.mp4"
      },
      {
        "clip": "def-c05",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": null,
        "nota": "T1 min 13. Falta de Martínez (del Castilla) sobre Jordi Méndez. Se saca por el costado derecho del Sant Andreu junto a la línea de medio campo y el juego sigue en corto.",
        "minuto": "12'31\" (táctica 13:06)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJjMTJkYWZjMTkzYTQzY2E2MDI4MTY=",
          "seg": 749
        },
        "jugador": "Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/sant-andreu-def-749.mp4"
      },
      {
        "clip": "def-c06",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": null,
        "nota": "T1 min 28. Falta de Rachad Fettal (del Castilla) sobre Javi Gómez. El juego está en el campo del Sant Andreu pero no se distingue la falta ni el saque.",
        "minuto": "27'48\" (táctica 28:23)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJjMTJkYWZjMTkzYTQzY2E2MDI4MTY=",
          "seg": 1666
        },
        "jugador": "Rachad Fettal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/sant-andreu-def-1666.mp4"
      },
      {
        "clip": "def-c07",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": null,
        "nota": "T1 min 36. Falta de Thiago Pitarch (del Castilla) sobre Alexis García. Corrillo en el costado derecho del Sant Andreu algo por encima del medio campo y se reanuda en corto por esa banda.",
        "minuto": "35'38\" (táctica 35:14)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJjMTJkYWZjMTkzYTQzY2E2MDI4MTY=",
          "seg": 2136
        },
        "jugador": "Thiago Pitarch",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/sant-andreu-def-2136.mp4"
      },
      {
        "clip": "def-c08",
        "lado": "defensivo",
        "zona": "campo rival",
        "carril": "centro",
        "distancia": "frontal",
        "entre": null,
        "nota": "T1 min 38. Falta de Pol Fortuny (del Castilla) sobre Alexis García. Se ve un choque en la frontal de nuestra área pero no se ve cómo se saca la falta.",
        "minuto": "37'53\" (táctica 37:29)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJjMTJkYWZjMTkzYTQzY2E2MDI4MTY=",
          "seg": 2271
        },
        "jugador": "Pol Fortuny",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/sant-andreu-def-2271.mp4"
      },
      {
        "clip": "of-c03",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": null,
        "nota": "T2 min 46. Mano de Alberto García (del UE Sant Andreu). Se pone en juego por la izquierda en nuestro campo y el Castilla sale en corto para seguir la posesión.",
        "minuto": "45'48\" (táctica 48:59)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJjMTJkYWZjMTkzYTQzY2E2MDI4MTY=",
          "seg": 2929
        },
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/sant-andreu-of-2929.mp4"
      },
      {
        "clip": "def-c09",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": null,
        "nota": "T2 min 58. Falta de Jesús Fortea (del Castilla) sobre Marc Delgado. Jugador en el suelo en el costado izquierdo del Sant Andreu poco después del medio campo en nuestro campo y lejos de nuestra área, se reanuda en corto por la banda.",
        "minuto": "57'42\" (táctica 60:52)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJjMTJkYWZjMTkzYTQzY2E2MDI4MTY=",
          "seg": 3643
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/sant-andreu-def-3643.mp4"
      },
      {
        "clip": "of-c04",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": null,
        "nota": "T2 min 59. Falta de Alexis García (del UE Sant Andreu) sobre Álvaro Leiva. La falta es en la banda izquierda a la altura del medio campo y se saca en corto para seguir jugando.",
        "minuto": "58'42\" (táctica 61:53)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJjMTJkYWZjMTkzYTQzY2E2MDI4MTY=",
          "seg": 3703
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/sant-andreu-of-3703.mp4"
      },
      {
        "clip": "of-c05",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": null,
        "nota": "T2 min 60. Falta de Andreu Hernández (del UE Sant Andreu) sobre Thiago Pitarch. Amarilla. Jugador en el suelo en la izquierda junto a la línea de medio campo y el juego se reanuda en corto.",
        "minuto": "59'13\" (táctica 62:24)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJjMTJkYWZjMTkzYTQzY2E2MDI4MTY=",
          "seg": 3734
        },
        "jugador": "Thiago Pitarch",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/sant-andreu-of-3734.mp4"
      },
      {
        "clip": "def-c10",
        "lado": "defensivo",
        "zona": "campo rival",
        "carril": "izquierda",
        "distancia": "media",
        "entre": null,
        "nota": "T2 min 61. Falta de Pol Fortuny (del Castilla) sobre Alexis García. Se saca desde el costado izquierdo del Sant Andreu junto a nuestra área con los jugadores agrupados para un balón al área.",
        "minuto": "60'19\" (táctica 63:29)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJjMTJkYWZjMTkzYTQzY2E2MDI4MTY=",
          "seg": 3800
        },
        "jugador": "Pol Fortuny",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/sant-andreu-def-3800.mp4"
      },
      {
        "clip": "of-c06",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": null,
        "nota": "T2 min 62. Falta de Andreu Hernández (del UE Sant Andreu) sobre Diego Aguado. Es una falta en ataque del Sant Andreu dentro de nuestra área en un balón colgado y el Castilla la saca desde su área para salir.",
        "minuto": "61'58\" (táctica 65:09)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJjMTJkYWZjMTkzYTQzY2E2MDI4MTY=",
          "seg": 3899
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/sant-andreu-of-3899.mp4"
      },
      {
        "clip": "of-c07",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": null,
        "nota": "T2 min 67. Falta de Jaume Tovar (del UE Sant Andreu) sobre Jesús Fortea. Jugador en el suelo junto a la banda derecha a la altura del medio campo y se reanuda en corto por la derecha.",
        "minuto": "66'07\" (táctica 69:18)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJjMTJkYWZjMTkzYTQzY2E2MDI4MTY=",
          "seg": 4148
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/sant-andreu-of-4148.mp4"
      },
      {
        "clip": "of-c08",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": null,
        "nota": "T2 min 69. Falta de Sergi Serrano (del UE Sant Andreu) sobre Mario Rivas. El juego está en el medio campo pero no se distingue la falta ni cómo se saca.",
        "minuto": "68'20\" (táctica 71:30)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJjMTJkYWZjMTkzYTQzY2E2MDI4MTY=",
          "seg": 4281
        },
        "jugador": "Mario Rivas",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/sant-andreu-of-4281.mp4"
      },
      {
        "clip": "of-c09",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": null,
        "nota": "T2 min 71. Mano de Carlos Blanco (del UE Sant Andreu). El juego está en nuestro campo por la derecha pero no se distingue la mano ni el saque.",
        "minuto": "70'36\" (táctica 73:47)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJjMTJkYWZjMTkzYTQzY2E2MDI4MTY=",
          "seg": 4417
        },
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/sant-andreu-of-4417.mp4"
      },
      {
        "clip": "of-c10",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "derecha",
        "distancia": "media",
        "entre": null,
        "nota": "T2 min 72. Falta de Nil Jiménez (del UE Sant Andreu) sobre Dani Meso. Amarilla. Jugador en el suelo en la derecha cerca del área del Sant Andreu y los jugadores se juntan para el saque lateral al área.",
        "minuto": "71'31\" (táctica 74:42)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJjMTJkYWZjMTkzYTQzY2E2MDI4MTY=",
          "seg": 4472
        },
        "jugador": "Dani Meso",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/sant-andreu-of-4472.mp4"
      },
      {
        "clip": "of-c11",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": null,
        "nota": "T2 min 75. Falta de Jordi Méndez (del UE Sant Andreu) sobre Álvaro Leiva. La falta es en el campo del Sant Andreu por la izquierda y tras el saque el juego acaba junto al área rival por ese costado.",
        "minuto": "75'02\" (táctica 78:12)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJjMTJkYWZjMTkzYTQzY2E2MDI4MTY=",
          "seg": 4683
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/sant-andreu-of-4683.mp4"
      },
      {
        "clip": "def-c11",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": null,
        "nota": "T2 min 82. Falta de Dani Meso (del Castilla) sobre Nil Jiménez. Amarilla. Jugador en el suelo junto a la banda izquierda del Sant Andreu en su campo y el juego se reanuda en corto.",
        "minuto": "81'16\" (táctica 83:41)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJjMTJkYWZjMTkzYTQzY2E2MDI4MTY=",
          "seg": 5057
        },
        "jugador": "Dani Meso",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/sant-andreu-def-5057.mp4"
      },
      {
        "clip": "def-c12",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": null,
        "nota": "T2 min 85. Falta de Dani Meso (del Castilla) sobre Sergi Serrano. El juego está en el círculo central pero no se distingue la falta ni el saque.",
        "minuto": "84'30\" (táctica 86:55)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJjMTJkYWZjMTkzYTQzY2E2MDI4MTY=",
          "seg": 5251
        },
        "jugador": "Dani Meso",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/sant-andreu-def-5251.mp4"
      },
      {
        "clip": "of-c12",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": null,
        "nota": "T2 min 88. Falta de Andreu Hernández (del UE Sant Andreu) sobre Diego Aguado. Es una falta en ataque del Sant Andreu en nuestra área por la derecha tras un balón colgado y el Castilla la saca para salir.",
        "minuto": "87'36\" (táctica 90:02)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJjMTJkYWZjMTkzYTQzY2E2MDI4MTY=",
          "seg": 5437
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/sant-andreu-of-5437.mp4"
      },
      {
        "clip": "def-c13",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": null,
        "nota": "T2 min 90. Falta de Martínez (del Castilla) sobre Álex Bermejo. Corrillo con protestas en el círculo central y el juego se reanuda en corto por el centro.",
        "minuto": "89'33\" (táctica 91:58)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJjMTJkYWZjMTkzYTQzY2E2MDI4MTY=",
          "seg": 5554
        },
        "jugador": "Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/sant-andreu-def-5554.mp4"
      },
      {
        "clip": "def-c14",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": null,
        "nota": "T2 min 92. Falta de Álvaro Leiva (del Castilla) sobre Álex Bermejo. Amarilla. Corrillo en el costado derecho del Sant Andreu a la altura del medio campo y se reanuda en corto.",
        "minuto": "90+1'44\" (táctica 94:10)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJjMTJkYWZjMTkzYTQzY2E2MDI4MTY=",
          "seg": 5685
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/sant-andreu-def-5685.mp4"
      }
    ]
  },
  {
    "id": "alcorcon",
    "jornada": "J5",
    "rival": "AD Alcorcón",
    "local": true,
    "fecha": "2026-09-27",
    "resultado": "1-2",
    "clips": "Hudl · Castilla · «2026-09-27 Real Madrid Castilla - Alcorcón 1 - 2» (timeline de Sportscode)",
    "notas": [
      "Sale del timeline de Sportscode subido a Hudl —minuto, quién la hace, sobre quién y la tarjeta— y cada falta se ha mirado después en la retransmisión y en la cámara táctica del club, que enseña el campo entero: zona, carril, distancia, defensores y la nota salen de la imagen.",
      "Los defensores entre la falta y la portería están contados en las 28, con la cámara táctica. En las faltas laterales junto al área y en el penalti se cuentan en profundidad —los que están más cerca de su línea de fondo que el balón— y los que están a la misma altura no cuentan; por eso ahí sale 1, el portero. Esas no entran en «Faltas que cortaron algo»: son balón parado, no una transición cortada.",
      "La cámara táctica no tiene el mismo tiempo que la retransmisión (lleva cortes): cada falta se buscó en ella a mano.",
      "El campo se cuenta siempre hacia la portería que ataca quien saca la falta."
    ],
    "faltas": [
      {
        "clip": "of-c01",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "centro",
        "distancia": "frontal",
        "entre": 1,
        "nota": "T1, min 7. T1, min 7. Es PENALTI. Tras el cabezazo y la parada de Bañuz el balón queda suelto junto al segundo palo y en el rechace el portero del Alcorcón choca con Yáñez sobre la línea de gol a la derecha de la portería (en la táctica ambos quedan en el suelo pegados a la línea). El choque es en la propia línea así que entre el punto y la portería sólo está Bañuz (el resto del Alcorcón está a la altura del balón o por delante) y en el lanzamiento también queda él solo. El Alcorcón rodea al árbitro protestando. Hudl lo codifica como falta normal. Vídeo 7:22. Entre: 1 — contado en la táctica segundo 452,8-453,2 (el choque es hacia 453,2): Bañuz se tira a los pies de Yáñez sobre la línea de gol unos 4-5 m a la derecha del palo derecho. Sólo cuenta él. Dudoso: un jugador del Alcorcón está de pie junto a ese palo pisando la línea de gol (entre el punto y la portería de lado pero a la misma profundidad que el balón) y no se cuenta. Si se contara serían 2. Otro del Alcorcón a 1-2 m de la línea queda por delante del balón. Vídeo 7:22.",
        "minuto": "7'25\" (táctica 7:32)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJhODQxZGUwNTMyZTRkMThlNWQ2Y2Y=",
          "seg": 443
        },
        "jugador": "Daniel Yáñez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/alcorcon-of-443.mp4"
      },
      {
        "clip": "def-c01",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "frontal",
        "entre": 10,
        "nota": "T1, min 18. Tras el centro de Fortea Joan Martínez choca en el juego aéreo con Mayorga en el vértice del área pequeña del Alcorcón y Mayorga queda en el suelo. El árbitro deja seguir (remate de Leiva y el portero se queda el balón) y luego señala falta a favor del Alcorcón. En el choque los otros 9 jugadores de campo del Castilla y su portero quedan todos entre el punto y su portería. El Alcorcón saca desde su área con el Castilla lejos. Vídeo 18:03.",
        "minuto": "18'05\" (táctica 18:12)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJhODQxZGUwNTMyZTRkMThlNWQ2Y2Y=",
          "seg": 1083
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/alcorcon-def-1083.mp4"
      },
      {
        "clip": "of-c02",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 11,
        "nota": "T1, min 20. Cuesta derriba a Martínez pegado a la banda derecha del Castilla (la de los banquillos) a la altura del borde de nuestra área. En la táctica todo el Alcorcón (los 10 de campo más el portero) queda por delante del balón hacia su portería. Un jugador del Castilla coloca el balón sobre la línea de banda y al acabar las imágenes aún no ha sacado con el Alcorcón replegando sin presionar. Vídeo 20:55.",
        "minuto": "20'57\" (táctica 21:04)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJhODQxZGUwNTMyZTRkMThlNWQ2Y2Y=",
          "seg": 1255
        },
        "jugador": "Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/alcorcon-of-1255.mp4"
      },
      {
        "clip": "of-c03",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 10,
        "nota": "T1, min 34. Segunda pasada con táctica (falta encontrada en el segundo 2072-2073 de la táctica, desfase unos -22 s con Hudl 34:54). Davo entra a Joan Martínez en nuestro campo pegado a la banda de la tribuna, a unos 25-30 m de nuestra portería y lejos del área rival. Entre: los otros nueve de campo del Alcorcón y su portero están todos más cerca de su portería que el balón (Davo queda a la altura del punto y no se cuenta). El Castilla la saca rápido y en corto por la banda izquierda y sigue tocando en su campo. Vídeo 34:54.",
        "minuto": "34'57\" (táctica 34:33)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJhODQxZGUwNTMyZTRkMThlNWQ2Y2Y=",
          "seg": 2095
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/alcorcon-of-2095.mp4"
      },
      {
        "clip": "of-c04",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 7,
        "nota": "T1, min 35. Segunda pasada con táctica (falta en el segundo 2100 de la táctica, desfase -22 s con Hudl 35:22). Ouhdadi derriba a Fortea unos 5-8 m dentro de nuestro campo pegado a la banda de los banquillos. Entre: seis de campo del Alcorcón más su portero por delante del balón hacia su portería (8 si se cuenta a Ouhdadi, que queda a la altura del punto) y dos más quedan por detrás del balón. Fortea tarda en levantarse y el Castilla la saca en corto hacia dentro unos 6-7 s después y circula hacia el centro y la izquierda en su campo. Vídeo 35:22.",
        "minuto": "35'25\" (táctica 35:01)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJhODQxZGUwNTMyZTRkMThlNWQ2Y2Y=",
          "seg": 2123
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/alcorcon-of-2123.mp4"
      },
      {
        "clip": "def-c02",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 4,
        "nota": "T1, min 40. Segunda pasada con táctica (falta en el segundo 2381-2382 de la táctica, desfase -23 s con Hudl 40:05). Pol Fortuny derriba a Ouhdadi justo sobre la línea de medio campo pegado a la banda de los banquillos (no la de la tribuna como decía la primera pasada) y la izquierda del Alcorcón atacando. Entre: tres jugadores de campo del Castilla más Mestre por detrás del balón (Fortuny queda a la altura del punto y no se cuenta) y el resto del equipo está por encima. En los 13 s siguientes el Alcorcón aún no la ha sacado y los jugadores se juntan junto a la banda mientras el Castilla se reordena. Vídeo 40:05.",
        "minuto": "40'07\" (táctica 39:44)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJhODQxZGUwNTMyZTRkMThlNWQ2Y2Y=",
          "seg": 2405
        },
        "jugador": "Pol Fortuny",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/alcorcon-def-2405.mp4"
      },
      {
        "clip": "def-c03",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 9,
        "nota": "T1, min 42. Segunda pasada con táctica (falta en el segundo 2538 de la táctica, desfase -24 s con Hudl 42:42). Leiva entra a Mayorga unos 15 m dentro del campo del Alcorcón en el carril de la tribuna (derecha del Alcorcón atacando) entre banda y centro. Entre: ocho de campo del Castilla más Mestre están más cerca de su portería que el balón (uno de ellos apenas 2-3 m por detrás) y sólo Leiva y otro compañero quedan a su altura o por delante. Tras la entrada el balón sigue un momento en juego por la banda de la tribuna (la ventaja que se ve en la TV) y el saque del Alcorcón no se distingue antes de acabar el corte. Vídeo 42:42.",
        "minuto": "42'44\" (táctica 42:21)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJhODQxZGUwNTMyZTRkMThlNWQ2Y2Y=",
          "seg": 2562
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/alcorcon-def-2562.mp4"
      },
      {
        "clip": "def-c04",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 7,
        "nota": "T2, min 45. Joan Martínez choca con Esteban Aparicio unos 5-8 m dentro del campo del Castilla en el carril de la banda de los banquillos (izquierda de la imagen y derecha del Alcorcón) y el del Alcorcón cae (táctica 3131-3132). Más cerca de la portería del Castilla que el balón quedan cuatro jugadores claramente atrasados y dos casi a la altura pero algo por detrás más el portero (7). El Castilla se reordena en bloque medio y a 3146 la falta aún no se ha sacado. Segundo de táctica 3131. Vídeo 50:59.",
        "minuto": "45'52\" (táctica 52:16)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJhODQxZGUwNTMyZTRkMThlNWQ2Y2Y=",
          "seg": 3059
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/alcorcon-def-3059.mp4"
      },
      {
        "clip": "of-c05",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 8,
        "nota": "T2, min 46. Lancho entra por detrás a Pitarch pegado a la banda de la derecha del Castilla en su propio campo a unos 12-15 m del medio campo (táctica 3183). Entre el balón y la portería del Alcorcón quedan 7 de campo y el portero con el equipo replegado en bloque medio alrededor del medio campo (un 8º casi a la altura del balón y otro por detrás). El Castilla la saca rápido y corto desde la banda (3188-3189) con un pase hacia dentro y conduce hacia el centro sin presión. Vídeo 51:49.",
        "minuto": "46'42\" (táctica 53:06)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJhODQxZGUwNTMyZTRkMThlNWQ2Y2Y=",
          "seg": 3109
        },
        "jugador": "Thiago Pitarch",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/alcorcon-of-3109.mp4"
      },
      {
        "clip": "of-c06",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 10,
        "nota": "T2, min 48. Tras el saque de banda de Irurita Davo y Pitarch caen juntos pegados a la banda izquierda del Castilla a la altura del borde de su área (táctica 3319). Todo el Alcorcón salvo Davo queda por delante del balón hacia su portería: 8 de campo en plano más uno por encima del medio campo (se ve a los 10 a 3324) y el portero fuera de plano arriba. El Castilla la saca corto desde la banda (3324-3325) y conduce hacia dentro y hacia atrás mientras el Alcorcón repliega hacia el medio campo. Vídeo 54:06.",
        "minuto": "48'59\" (táctica 55:23)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJhODQxZGUwNTMyZTRkMThlNWQ2Y2Y=",
          "seg": 3246
        },
        "jugador": "Thiago Pitarch",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/alcorcon-of-3246.mp4"
      },
      {
        "clip": "of-c07",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 9,
        "nota": "T2, min 49. Ouhdadi derriba por detrás a Yáñez cuando conduce tras el robo por el carril derecho del Castilla a unos 20 m del medio campo y unos 15 m del borde de su área (táctica 3368). Por delante del balón quedan 8 del Alcorcón y su portero (fuera de plano arriba) con Ouhdadi encima del balón y otro por detrás. Un jugador del Alcorcón aleja el balón hacia la portería del Castilla (3370) y Mestre lo recoge y reanuda él desde su área con un envío largo hacia la izquierda (3378-3379) con el Alcorcón ya adelantado hasta el medio campo. Vídeo 54:53.",
        "minuto": "49'46\" (táctica 56:10)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJhODQxZGUwNTMyZTRkMThlNWQ2Y2Y=",
          "seg": 3293
        },
        "jugador": "Daniel Yáñez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/alcorcon-of-3293.mp4"
      },
      {
        "clip": "of-c08",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 8,
        "nota": "T2, min 50. Davo derriba a Fortea cuando conduce por el carril derecho del Castilla a unos 18-20 m del medio campo con el 11 del Alcorcón también encima (táctica 3392). Por delante del balón quedan 7 de campo del Alcorcón y su portero y además Davo y el otro presionador pegados al balón (no contados) con uno solo por detrás. El balón rueda hacia atrás y se coloca un poco más abajo (3395) y el Castilla la saca corto hacia dentro (3396) para que el central conduzca ante un Alcorcón en bloque medio. Vídeo 55:17.",
        "minuto": "50'11\" (táctica 56:34)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJhODQxZGUwNTMyZTRkMThlNWQ2Y2Y=",
          "seg": 3318
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/alcorcon-of-3318.mp4"
      },
      {
        "clip": "def-c05",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 7,
        "nota": "T2, min 50. Pitarch derriba a Irurita a unos 25-30 m de la portería del Alcorcón algo a la izquierda del eje en la imagen justo cuando el Castilla estaba en ataque (táctica 3423-3424 y el del Alcorcón queda en el suelo a 3424). Por detrás del balón seis jugadores del Castilla más el portero (7) con Pitarch a la altura del balón. Amarilla y parón y a 3436 aún no se ha sacado. Segundo de táctica 3423. Vídeo 55:49.",
        "minuto": "50'43\" (táctica 57:06)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJhODQxZGUwNTMyZTRkMThlNWQ2Y2Y=",
          "seg": 3350
        },
        "jugador": "Thiago Pitarch",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/alcorcon-def-3350.mp4"
      },
      {
        "clip": "def-c06",
        "lado": "defensivo",
        "zona": "campo rival",
        "carril": "izquierda",
        "distancia": "media",
        "entre": 1,
        "nota": "T2, min 52. T2, min 52. Mano de Naasei según Hudl en la carrera del Alcorcón hacia el banderín del Castilla por la banda de la derecha de la imagen (izquierda del Alcorcón) y el balón acaba fuera junto al córner (táctica 3520-3522 y los del Alcorcón reclaman con los brazos en alto a 3522). La mano no se distingue. El árbitro marca el punto fuera del área a la altura de su línea frontal o algo más adelantado pegado a la banda. Falta lateral: en profundidad sólo el portero está más cerca de su portería que el balón (el resto del Castilla a la altura del balón o por delante y un jugador a medio metro). A 3533 aún no se ha sacado y un jugador del Castilla va a por el balón. Segundo de táctica 3520. Vídeo 57:27. Entre: 1 — contado en la táctica segundo 3522,2 con zoom (el balón rebota en Naasei hacia 3522,1-3522,3 y sale hacia el córner): Naasei está fuera del área pegado a la banda a unos 10 m de su línea de fondo y sólo el portero del Castilla está más cerca de su línea de fondo. Dudoso no contado: otro del Castilla junto a Naasei a un metro por fuera. En la TV (52:23) se ve el rebote junto a esos dos del Castilla pero no enseña al portero. Ojo: si el punto de la falta fuera la altura de la línea frontal del área como decía la primera pasada entrarían más jugadores del Castilla que están dentro del área. Vídeo 57:27.",
        "minuto": "52'21\" (táctica 58:44)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJhODQxZGUwNTMyZTRkMThlNWQ2Y2Y=",
          "seg": 3448
        },
        "jugador": "Oscar Naasei",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/alcorcon-def-3448.mp4"
      },
      {
        "clip": "of-c09",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 5,
        "nota": "T2, min 53. Pablo Rivera derriba a Álvaro Leiva junto a la banda de los banquillos (izquierda del Castilla) a unos 12 m del medio campo en campo propio tras el saque de puerta (táctica 3590-3591). El Alcorcón estaba presionando arriba con 5 jugadores por detrás del balón así que entre el punto y su portería solo quedan 4 de campo y el portero. El Castilla la juega rápido y corto hacia atrás pegado a la banda (3593-3595) y sale conduciendo hacia dentro. Vídeo 58:35.",
        "minuto": "53'29\" (táctica 59:52)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJhODQxZGUwNTMyZTRkMThlNWQ2Y2Y=",
          "seg": 3516
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/alcorcon-of-3516.mp4"
      },
      {
        "clip": "of-c10",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 9,
        "nota": "T2, min 54. Miguel Berlanga (Alcorcón) llega tarde al balón dividido y derriba a Joan Martínez (Castilla) a unos 12 m del medio campo en campo propio y cerca de la banda de los banquillos. Por delante del punto hacia la portería del Alcorcón quedan su portero y 8 de campo (uno más casi a la altura del balón). El Castilla recoge el balón y saca rápido a los 16 s con un pase horizontal hacia el centro. Táctica 3656 (falta) y 3672 (saque). Vídeo 59:41.",
        "minuto": "54'34\" (táctica 60:58)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJhODQxZGUwNTMyZTRkMThlNWQ2Y2Y=",
          "seg": 3581
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/alcorcon-of-3581.mp4"
      },
      {
        "clip": "of-c11",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 5,
        "nota": "T2, min 55. Mano de Miguel Cuesta (Alcorcón) al controlar el centro de Berlanga justo fuera de la esquina derecha del área del Castilla. El árbitro deja seguir y la pita después con las protestas del Castilla. En el instante sólo el portero y 4 del Alcorcón están más cerca de su portería que el balón y otro queda a la misma altura. El Castilla la saca desde el pico del área con un pase corto. Táctica 3702 (mano) y ~3715 (saque). Vídeo 60:27.",
        "minuto": "55'20\" (táctica 61:44)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJhODQxZGUwNTMyZTRkMThlNWQ2Y2Y=",
          "seg": 3627
        },
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/alcorcon-of-3627.mp4"
      },
      {
        "clip": "def-c07",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 8,
        "nota": "T2, min 57. Pitarch pelea por arriba con Mayorga unos 8-10 m dentro del campo del Alcorcón y el árbitro pita con el brazo en alto (táctica 3811-3812). En la táctica no está junto a la banda sino a unos 22-25 m de la banda de los banquillos así que va al carril central en el límite con el derecho del Alcorcón (Hudl también la pone en el centro). Más atrasados que el balón siete jugadores del Castilla más el portero (8) y dos más a la misma altura. El Alcorcón coloca el balón a 3816 junto al círculo central. Segundo de táctica 3811. Vídeo 62:16.",
        "minuto": "57'10\" (táctica 63:33)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJhODQxZGUwNTMyZTRkMThlNWQ2Y2Y=",
          "seg": 3737
        },
        "jugador": "Thiago Pitarch",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/alcorcon-def-3737.mp4"
      },
      {
        "clip": "of-c12",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 10,
        "nota": "T2, min 58. Davo (Alcorcón) derriba por detrás a Jesús Fortea (Castilla) pegado a la banda derecha a la altura del borde del área propia cuando salía conduciendo. Todo el Alcorcón salvo el propio Davo queda entre el punto y su portería (portero y 9 de campo). El Castilla saca en corto hacia atrás y dentro y abre luego hacia el centro. Táctica 3895 (falta) y ~3904 (saque). Vídeo 63:40.",
        "minuto": "58'34\" (táctica 64:57)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJhODQxZGUwNTMyZTRkMThlNWQ2Y2Y=",
          "seg": 3821
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/alcorcon-of-3821.mp4"
      },
      {
        "clip": "of-c13",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 8,
        "nota": "T2, min 65. Ouhdadi (Alcorcón) choca y derriba a Martínez (Castilla) cuando conducía a unos 12 m del medio campo en campo propio algo a la derecha del círculo central. El Alcorcón se queda la pelota un segundo y el árbitro pita y saca la amarilla. Por delante del punto el portero y 7 de campo (uno más casi a la altura). El balón se coloca con Naasei al lado y a los 13 s aún no se ha sacado. Táctica 4324 (falta). Vídeo 70:49.",
        "minuto": "65'42\" (táctica 72:06)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJhODQxZGUwNTMyZTRkMThlNWQ2Y2Y=",
          "seg": 4249
        },
        "jugador": "Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/alcorcon-of-4249.mp4"
      },
      {
        "clip": "of-c14",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 4,
        "nota": "T2, min 68. Miguel Cuesta (Alcorcón) entra en plancha a Dani Meso (Castilla) pegado a la banda derecha unos 2 m dentro del campo del Alcorcón y acaba sentado en el suelo. Entre el punto y su portería sólo el portero y 3 de campo y otros 4 casi en línea con el balón. El Castilla saca rápido en corto hacia dentro y el receptor queda rodeado de rivales con el balón suelto hacia la izquierda. Táctica 4500 (falta) y ~4510 (saque). Vídeo 73:45.",
        "minuto": "68'38\" (táctica 75:02)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJhODQxZGUwNTMyZTRkMThlNWQ2Y2Y=",
          "seg": 4425
        },
        "jugador": "Dani Meso",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/alcorcon-of-4425.mp4"
      },
      {
        "clip": "def-c08",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 7,
        "nota": "T2, min 71. Dani Meso derriba a Mayorga en la frontal del área del Alcorcón justo encima del semicírculo y algo a la derecha del eje en la imagen tras perder el Castilla el balón en una jugada que nace de un saque de puerta del Alcorcón (táctica 4673 y el del Alcorcón queda en el suelo a 4674). Se ven los diez de campo del Castilla: seis por detrás del balón y el portero fuera de plano pero necesariamente detrás (7). A 4687 aún no se ha sacado. Segundo de táctica 4673. Vídeo 76:39.",
        "minuto": "71'33\" (táctica 77:56)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJhODQxZGUwNTMyZTRkMThlNWQ2Y2Y=",
          "seg": 4600
        },
        "jugador": "Dani Meso",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/alcorcon-def-4600.mp4"
      },
      {
        "clip": "of-c15",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "izquierda",
        "distancia": "media",
        "entre": 10,
        "nota": "T2, min 74. Irurita entra a Alexis Ciria cuando conduce pegado a la banda izquierda del Castilla unos 20 m pasado el medio campo y el balón queda suelto hacia atrás y hacia la banda (táctica 4871-4872 y a 4873 rueda suelto). Por delante del balón quedan los otros 9 de campo del Alcorcón y su portero (uno casi a la altura del balón) con el equipo replegado entre su área y la media luna. El Castilla la saca rápido y a 4879 ya hay juego dentro del área del Alcorcón pero el cambio de plano de la cámara no deja ver cómo se sacó. Desfase aquí +67/+68 (no +71). Vídeo 79:56.",
        "minuto": "74'50\" (táctica 81:13)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJhODQxZGUwNTMyZTRkMThlNWQ2Y2Y=",
          "seg": 4797
        },
        "jugador": "Alexis Ciria",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/alcorcon-of-4797.mp4"
      },
      {
        "clip": "def-c09",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 4,
        "nota": "T2, min 78. Tras la falta botada por el Castilla desde la izquierda (táctica 5034-5035) el balón queda suelto en el borde del área del Alcorcón por el lado de la banda de los banquillos y Mario Rivas se enreda con Luis Vacas justo fuera de la línea del área (táctica 5039-5040 y el del Alcorcón en el suelo a 5041). El Castilla estaba volcado: más cerca de su portería que el balón sólo tres jugadores más el portero fuera de plano (4) y otro a la misma altura. Segundo de táctica 5039. Vídeo 83:22.",
        "minuto": "78'15\" (táctica 84:02)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJhODQxZGUwNTMyZTRkMThlNWQ2Y2Y=",
          "seg": 5002
        },
        "jugador": "Mario Rivas",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/alcorcon-def-5002.mp4"
      },
      {
        "clip": "of-c16",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "izquierda",
        "distancia": "media",
        "entre": 1,
        "nota": "T2, min 83. T2, min 83. Nicola derriba a Diego Aguado fuera del área por la banda izquierda del Castilla a la altura de la esquina del área y a unos 9-11 m de la línea de fondo (táctica 5361-5362 y a 5362 ya está en el suelo). Es una falta lateral para centrar: más cerca de la línea de fondo que el balón sólo hay dos de campo del Alcorcón y el portero y otro está casi en línea con el balón. El árbitro deja seguir un instante y la jugada se para con amarilla y a 5375 aún no se ha sacado. Vídeo 88:43. Entre: 1 — contado en la táctica segundo 5361,7 (el contacto) con zoom a 5361,5 y 5361,9: el contacto es fuera del área casi a la altura de la línea frontal del área (unos 15-16 m de la línea de fondo) y Aguado cae resbalando hasta unos 10-11 m. En ese instante sólo el portero está claramente más cerca de su línea de fondo. Dudosos no contados: un jugador del Alcorcón dentro del área apenas medio metro más adentro que el balón y que a 5361,9 ya está en línea con él y otro a la misma altura más al centro. Contado desde donde cae Aguado (5362) saldrían 3 como decía la primera pasada. Vídeo 88:43.",
        "minuto": "83'36\" (táctica 89:23)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJhODQxZGUwNTMyZTRkMThlNWQ2Y2Y=",
          "seg": 5323
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/alcorcon-of-5323.mp4"
      },
      {
        "clip": "of-c17",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 10,
        "nota": "T2, min 87. Tras el saque de banda de Pol Domingo por la izquierda del Castilla (táctica 5606-5607) Davo carga a Mario Rivas en el salto dentro del área del Castilla unos 5-10 m a la izquierda del eje de la portería (táctica 5608-5609). Todo el Alcorcón salvo Davo queda más cerca de su portería que el punto de la falta (9 de campo y el portero). El balón de la falta se coloca dentro del área y el portero Mestre la saca en corto hacia el central de la izquierda (5617-5618) con el Alcorcón ya replegando. Vídeo 92:49.",
        "minuto": "87'42\" (táctica 93:29)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJhODQxZGUwNTMyZTRkMThlNWQ2Y2Y=",
          "seg": 5569
        },
        "jugador": "Mario Rivas",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/alcorcon-of-5569.mp4"
      },
      {
        "clip": "of-c18",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "derecha",
        "distancia": "media",
        "entre": 1,
        "nota": "T2, min 91. T2, min 91. Rober Ibáñez derriba a Jesús Fortea justo fuera del lateral derecho del área del Alcorcón a unos 8-9 m de la línea de fondo (táctica 5815). Es una falta lateral para centrar: sólo el portero está claramente más cerca de su portería que el balón y dos del Alcorcón quedan más o menos a la misma altura del balón (no contados). Casi a la vez caen un jugador de cada equipo dentro del área y los del Alcorcón protestan con los brazos en alto alrededor del árbitro y a 5828 aún no se ha sacado. Vídeo 96:16. Entre: 1 — contado en la táctica segundo 5815,0-5815,2 con zoom: la entrada es fuera del área a unos 10-11 m de la línea de fondo y sólo el portero está más cerca de su línea de fondo que el balón. Dudosos no contados: dos del Alcorcón dentro del área a 1-1,5 m por fuera de la altura del balón. Vídeo 96:16.",
        "minuto": "90+1'09\" (táctica 96:56)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJhODQxZGUwNTMyZTRkMThlNWQ2Y2Y=",
          "seg": 5776
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/alcorcon-of-5776.mp4"
      },
      {
        "clip": "of-c19",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 10,
        "nota": "T2, min 93. Tras despejar el Alcorcón el córner de Meso (con Mestre subido) Rober Ibáñez conduce la contra y Jesús Fortea le alcanza y caen juntos por la banda izquierda del Castilla unos 15 m pasado el medio campo en campo del Alcorcón (táctica 5973-5974). La jugada va a revisión de Video Support (acaba en no roja) y la falta no se saca hasta unos 85 s después: Pitarch la cuelga desde Z4 a la espalda de la línea y Rachad remata forzado ante el portero (táctica 6058-6059). Todo el Alcorcón salvo el que la comete queda por delante del balón en el instante de la falta. Vídeo 98:55.",
        "minuto": "90+3'48\" (táctica 99:35)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWJhODQxZGUwNTMyZTRkMThlNWQ2Y2Y=",
          "seg": 5935
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/alcorcon-of-5935.mp4"
      }
    ]
  },
  {
    "jornada": "J6",
    "rival": "Atlético Madrileño",
    "local": true,
    "fecha": "2026-10-02",
    "resultado": "3-2",
    "clips": "Hudl · Castilla · «2026-10-02 Real Madrid Castilla - Atlético Madrid B 3 - 2» (timeline de Sportscode) y la cámara táctica J 06 -CASTILLA - ATL. MADRILEÑO.mov",
    "notas": [
      "Sale del timeline de Sportscode subido a Hudl —minuto, quién la hace, sobre quién y la tarjeta— y cada falta se mira después en la retransmisión y en la cámara táctica del club: zona, carril, distancia, defensores y la nota salen de la imagen.",
      "El campo se cuenta siempre hacia la portería que ataca quien saca la falta."
    ],
    "id": "j06-atletico-madrileno",
    "faltas": [
      {
        "clip": "def-c18",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": null,
        "nota": "Infracción (no falta con contacto) de Pitarch (24) en campo del Atlético, por el centro, hacia el 5'56\" (Vídeo Hudl 5:54): la saca Helguera (16) desde su propio campo. Sacada del timeline de Hudl el 04/10/2026, sin revisar en vídeo: los defensores, sin contar.",
        "minuto": "5'55\" (táctica 6:46)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 355
        },
        "jugador": "Thiago Pitarch",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-def-355.mp4"
      },
      {
        "clip": "of-c01",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 7,
        "nota": "Min 8 (07:08 TV): Kamate (21) derriba a Cestero junto a la banda lejana unos metros pasado el medio campo en campo del Atlético. Se saca en corto y rápido (Fortea-Cestero) y el Castilla sigue jugando por fuera hasta Yáñez.",
        "minuto": "7'08\" (táctica 7:58)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 426
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-of-426.mp4"
      },
      {
        "clip": "of-c02",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 3,
        "nota": "Min 10 (09:50 TV): Arnau Solà (22) hace falta a Yáñez pegado a la banda derecha unos 10 m dentro del campo propio del Castilla. Fortea la saca rápida en corto hacia atrás (Óscar-Mestre) y el Castilla reinicia la salida. Entre aproximado: un rojiblanco casi a la altura del balón.",
        "minuto": "9'50\" (táctica 10:41)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 588
        },
        "jugador": "Daniel Yáñez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-of-588.mp4"
      },
      {
        "clip": "def-c01",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 11,
        "nota": "Tras el córner de Aguado (11:26), Martínez (16) comete falta en ataque sobre Miguel Cubo dentro del área pequeña del Atlético (11:29). La saca el portero del Atlético desde su área y el Castilla repliega (los 11 contados en la táctica al preparar el saque, s 745).",
        "minuto": "11'28\" (táctica 12:18)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 686
        },
        "jugador": "Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-def-686.mp4"
      },
      {
        "clip": "of-c03",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "izquierda",
        "distancia": "media",
        "entre": 5,
        "nota": "Min 13 (12:08 TV): Edgar Alcañiz (20) derriba a Leiva unos 8 m fuera del área, escorado a la izquierda (a la altura del lateral del área). Aguado la tira directa a los 12:56 y la barrera de 4 la bloquea, el rechace lo recoge Pitarch y no hay ocasión.",
        "minuto": "12'08\" (táctica 12:58)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 726
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-of-726.mp4"
      },
      {
        "clip": "def-c02",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 4,
        "nota": "Óscar (21) derriba a Miguel Cubo junto a la banda izquierda del Atlético, en su campo cerca de la línea media (13:39 TV). Cordero saca en corto y el Atlético la juega hacia atrás hasta su portero (abp-def-01).",
        "minuto": "13'38\" (táctica 14:28)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 816
        },
        "jugador": "Oscar Naasei",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-def-816.mp4"
      },
      {
        "clip": "def-c03",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 4,
        "nota": "Fortea (2) hace falta sobre Miguel Cubo en la misma línea de medio campo pegado a la banda izquierda del Atlético y ve amarilla (14:14 TV). Cubo se queda en el suelo y el saque no aparece en las imágenes.",
        "minuto": "14'14\" (táctica 15:04)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 852
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-def-852.mp4"
      },
      {
        "clip": "of-c04",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": null,
        "nota": "Tras un córner del Atlético, Hidalgo (15) derriba a Pitarch (24) cuando el Castilla salía a la contra a unos 35-40 m de su portería, carril izquierdo (TV 19:50), y ve amarilla. En la táctica no se ve la mitad del Atlético (faltan su portero y algún zaguero), a ojo unos 5 entre balón y portería.",
        "minuto": "19'50\" (táctica 20:43)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 1188
        },
        "jugador": "Thiago Pitarch",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-of-1188.mp4"
      },
      {
        "clip": "of-c05",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 10,
        "nota": "Sergio Diez (2) cae sobre Aguado (3) junto al banderín de córner del Castilla, lado izquierdo, al disputar un balón largo del Atlético (TV 22:50). La saca en largo el portero del Castilla desde junto a su línea de fondo, con todo el Atlético salvo Diez por delante del balón.",
        "minuto": "22'52\" (táctica 23:44)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 1370
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-of-1370.mp4"
      },
      {
        "clip": "of-c06",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 10,
        "nota": "Helguera (16) derriba a Pitarch (24) junto al círculo central, en campo del Castilla (TV 27:04-27:05). Mario la saca en corto unos 20 s después (abp-of-04) y el Castilla sigue jugando. Entre contado en la táctica en el saque (seg 1691), con el Atlético entero por delante.",
        "minuto": "27'06\" (táctica 27:58)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 1624
        },
        "jugador": "Thiago Pitarch",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-of-1624.mp4"
      },
      {
        "clip": "def-c04",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 8,
        "nota": "Yáñez (7) derriba a Edgar Alcañiz en campo del Atlético, por el carril izquierdo a unos 12 m de la línea media (30:59 TV). Alcañiz saca en corto y el Atlético circula en su campo (abp-def-03).",
        "minuto": "31'00\" (táctica 31:53)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 1858
        },
        "jugador": "Daniel Yáñez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-def-1858.mp4"
      },
      {
        "clip": "of-c07",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": null,
        "nota": "Helguera (16) derriba a Cestero (6) hacia el 33:10 cuando este conducía reculando hacia su campo, unos 10 m dentro del campo del Castilla por el carril izquierdo. La saca Naasei en corto para seguir jugando mientras la TV emite repeticiones. La táctica no muestra la jugada (desincronizada), entre sin contar.",
        "minuto": "33'08\" (táctica 34:00)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 1986
        },
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-of-1986.mp4"
      },
      {
        "clip": "of-c08",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": null,
        "nota": "Sergio Diez (2), con Alcañiz (20) encima, frena a Pitarch (24) en conducción hacia el 33:42, unos 8-10 m dentro del campo del Atlético por el carril izquierdo, el árbitro da ventaja y luego vuelve a la falta. Aguado la saca en corto atrás a Pitarch (33:55) y el Castilla mantiene la posesión. La táctica no muestra la jugada.",
        "minuto": "33'42\" (táctica 34:35)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 2020
        },
        "jugador": "Thiago Pitarch",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-of-2020.mp4"
      },
      {
        "clip": "def-c05",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 10,
        "nota": "Cestero (6) derriba por detrás a David Hidalgo unos 10 m por fuera del área del Atlético, algo escorado al lado lejano de la TV (37:00 TV). Hidalgo la saca rápido en corto (37:03) y el Atlético la juega atrás hacia su portero. Entre: los 10 de campo del Castilla menos Cestero, que queda a la altura del balón, más el portero (contado en TV y táctica, en la táctica se distinguen mal los colores).",
        "minuto": "37'00\" (táctica 37:52)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 2218
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-def-2218.mp4"
      },
      {
        "clip": "of-c09",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": null,
        "nota": "Tras un saque de banda de Yáñez, Helguera (16) derriba a Fortea (2) pegado a la banda derecha frente a los banquillos, unos 10 m dentro del campo del Atlético (40:36). Fortea la saca en corto hacia Pitarch (41:08) y el Castilla circula atrás. La táctica no muestra la jugada.",
        "minuto": "40'37\" (táctica 41:30)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 2435
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-of-2435.mp4"
      },
      {
        "clip": "def-c06",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": null,
        "nota": "Tras el disparo de Pitarch que para Astralaga (42:27), Pitarch (24) presiona y derriba a Miguel Cubo junto al banderín de córner del Atlético, en el lado lejano de la TV (42:31). El saque no sale en las imágenes (Hudl: lo saca Pan Pablo unos 20 s después). La táctica muestra otra jugada, así que no se puede contar entre (casi todo el Castilla queda por detrás del balón).",
        "minuto": "42'32\" (táctica 43:24)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 2550
        },
        "jugador": "Thiago Pitarch",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-def-2550.mp4"
      },
      {
        "clip": "of-c10",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 11,
        "nota": "Tras una llegada del Atlético al área del Castilla en el añadido de la 1ª parte, Kamate (21) derriba a Aguado (3) en la carrera por el balón junto al banderín de córner izquierdo del Castilla (48:40). Con el balón en su propia línea de fondo, los 11 del Atlético quedan entre el balón y su portería (deducido, la táctica no muestra la jugada).",
        "minuto": "45+3'39\" (táctica 49:31)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 2917
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-of-2917.mp4"
      },
      {
        "clip": "def-c07",
        "lado": "defensivo",
        "zona": "campo rival",
        "carril": "derecha",
        "distancia": "media",
        "entre": null,
        "nota": "En el descuento de la 1a parte (49:21 TV), Helguera cae junto a la banda cercana a unos 30 m de la portería del Castilla en el duelo con Aguado (3) tras la pared con Kamate. Hudl apunta la falta a Cestero (6) por su entrada a Helguera en el círculo central (49:16), con ventaja. Miguel Cubo la saca en corto hacia atrás (abp-def-04) y el Atlético circula. En la táctica la banda queda fuera de plano, así que no se cuentan todos.",
        "minuto": "45+4'21\" (táctica 50:14)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 2959
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-def-2959.mp4"
      },
      {
        "clip": "def-c08",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 6,
        "nota": "Óscar (21) derriba por detrás a Cordero (17) junto a la banda izquierda del Atlético, unos 15-20 m dentro de su campo (TV 50:35, min 51). Alcañiz (20) la saca en corto hacia atrás a Pan Pablo y el Atlético reinicia desde el portero. Entre contado en la táctica 3497 (la falta cae 1-2 s después del último fotograma, seg estimado): Óscar, 4 jugadores más y Mestre.",
        "minuto": "50'36\" (táctica 58:03)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 3348
        },
        "jugador": "Oscar Naasei",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-def-3348.mp4"
      },
      {
        "clip": "def-c09",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": null,
        "nota": "David Hidalgo (15) conduce junto al círculo central, ya en campo del Atlético, supera la entrada de un primer defensor (Martínez según Hudl) y cae en el choque con Pitarch (24) (TV 52:45, min 53). Hidalgo la saca rápido en corto y el Atlético sigue la posesión hacia su izquierda. La falta no sale en la ventana de la táctica (cae después), no se puede contar entre.",
        "minuto": "52'45\" (táctica 60:12)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 3477
        },
        "jugador": "Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-def-3477.mp4"
      },
      {
        "clip": "of-c11",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 7,
        "nota": "Alcañiz (20) derriba a Cestero (6) en el carril izquierdo, unos metros dentro del campo del Castilla junto a la línea de medio campo (TV 53:43), y ve amarilla. Cestero se queda en el suelo y el Castilla la saca en corto y sigue la jugada (seg 3679 de la táctica, no se ve quién la saca). Entre contado en el instante de la falta (seg 3660, Cestero ya en el suelo): 6 del Atlético más el portero por delante del balón, con Alcañiz a la altura de la falta (en el saque ya estaban los 11 por delante). Táctica: re-corte.",
        "minuto": "53'43\" (táctica 61:09)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 3535
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-of-3535.mp4"
      },
      {
        "clip": "of-c12",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "izquierda",
        "distancia": "frontal",
        "entre": null,
        "nota": "Kamate (21) derriba a Aguado (3) dentro del área, en su lado izquierdo, después de que Aguado recibiera el pase de Leiva (TV 54:44-54:45), y el árbitro pita penalti. Lo lanza el propio Aguado mucho después, a los 60:42 de la TV, y marca el 2-1 (abp-of-08). La táctica empieza ya con los jugadores protestando en el área, así que no se puede contar el entre. El re-corte empieza en el seg 3721 con Aguado ya en el suelo dentro del área y los del Castilla pidiendo penalti, un instante después de la falta. Táctica: tampoco se ve.",
        "minuto": "54'44\" (táctica 62:11)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 3596
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-of-3596.mp4"
      },
      {
        "clip": "def-c10",
        "lado": "defensivo",
        "zona": "campo rival",
        "carril": "derecha",
        "distancia": "frontal",
        "entre": null,
        "nota": "PENALTI: Cordero filtra para Miguel Cubo (10), que entra en el área por el lado derecho del ataque del Atlético y cae ante Aguado (3) (TV 62:39, min 63), el árbitro señala el punto a las 62:43. La táctica arranca con la jugada ya parada (protestas en el área), no se ve el instante de la falta ni se puede contar entre. El penalti se lanza minutos después (abp-def-07).",
        "minuto": "62'39\" (táctica 70:08)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 4071
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-def-4071.mp4"
      },
      {
        "clip": "def-c11",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 7,
        "nota": "Cestero (6) derriba a Sergio Diez junto a la banda derecha del ataque del Atlético, unos metros dentro del campo del Castilla (67:31 TV). Jorge Castillo la saca en corto hacia Cordero, que lanza en largo (abp-def-08).",
        "minuto": "67'31\" (táctica 74:03)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 4363
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-def-4363.mp4"
      },
      {
        "clip": "def-c12",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 11,
        "nota": "Martínez (16) derriba a Jorge Castillo en el centro, junto al círculo central en campo del Castilla, y ve amarilla (la falta no sale en las imágenes: sólo la repetición y la preparación, 73:35-73:52 TV). Jorge Castillo la saca en corto hacia atrás a David Hidalgo (74:12 TV) y el Atlético circula (abp-def-09). Los 11 del Castilla contados en la táctica en el saque (s 4843).",
        "minuto": "73'44\" (táctica 80:15)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 4736
        },
        "jugador": "Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-def-4736.mp4"
      },
      {
        "clip": "def-c13",
        "lado": "defensivo",
        "zona": "campo rival",
        "carril": "derecha",
        "distancia": "media",
        "entre": 11,
        "nota": "Pitarch (24) derriba a Romeo Hueso pegado a la banda derecha del ataque del Atlético, a unos 30 m de la portería del Castilla (74:27 TV). Arnau Solà la bota al área (75:09 TV) y Mestre la atrapa a la altura del penalti (abp-def-10). Los 11 del Castilla, contados en la táctica en el saque (s 4898), están por delante del balón.",
        "minuto": "74'26\" (táctica 80:58)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 4778
        },
        "jugador": "Thiago Pitarch",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-def-4778.mp4"
      },
      {
        "clip": "def-c14",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 9,
        "nota": "Carvajal (19) comete falta sobre Pan Pablo en un balón dividido en campo del Atlético, por su carril izquierdo a unos 30 m de su portería, con el Castilla atacando tras un saque de puerta de Mestre (77:14 TV). Pan Pablo la saca en corto a David Hidalgo y el Atlético sale jugando (abp-def-11).",
        "minuto": "77'13\" (táctica 83:44)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 4945
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-def-4945.mp4"
      },
      {
        "clip": "of-c13",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 9,
        "nota": "Jorge Castillo (8) derriba a Fortuny tras la recuperación de Mario, en el centro a unos 30 m de la portería del Castilla (82:18-82:19 TV). El Castilla la saca en corto y reinicia desde atrás (Mestre recibe en el área en la táctica). Entre contados en la táctica (principal, única) en el instante de la falta: 8 de campo más el portero.",
        "minuto": "82'17\" (táctica 88:51)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 5249
        },
        "jugador": "Pol Fortuny",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-of-5249.mp4"
      },
      {
        "clip": "def-c15",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 8,
        "nota": "Pitarch (24) derriba a Koke en el círculo central, a un par de metros dentro del campo del Castilla, y ve amarilla (84:47-84:48 TV). Jorge Castillo la saca en corto a David Hidalgo (85:35 TV) y el Atlético sigue jugando (abp-def-12). Táctica: alt (la principal muestra otra acción). Entre: 7 de campo más Mestre.",
        "minuto": "84'47\" (táctica 91:21)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 5399
        },
        "jugador": "Thiago Pitarch",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-def-5399.mp4"
      },
      {
        "clip": "def-c16",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 9,
        "nota": "Ciria derriba a Yaakobishvili junto a la banda derecha del ataque del Atlético, unos 10-15 m dentro del campo del Atlético, y ve amarilla (86:05 TV). Yaakobishvili la saca hacia atrás a su portero Astralaga (86:47 TV) y el Atlético reinicia (abp-def-13). Táctica: alt (la principal muestra otra acción). Entre: 8 de campo más Mestre.",
        "minuto": "86'04\" (táctica 92:38)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 5476
        },
        "jugador": "Alexis Ciria",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-def-5476.mp4"
      },
      {
        "clip": "of-c14",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 11,
        "nota": "Cuellar Pérez (38) derriba a Cestero junto al círculo central, recién pasada la línea media (91:01 TV). El árbitro da ventaja, para el juego a las 91:06 y le enseña amarilla. Cestero la saca en largo a las 91:34 hacia la banda izquierda y Romeo Hueso la despeja de cabeza a banda. Táctica: alt (la principal muestra otra jugada). La falta cae justo antes del primer fotograma (5852, Cestero ya en el suelo). Entre contados en el saque (5884): los 10 de campo y el portero, todos por delante del balón.",
        "minuto": "90+1'01\" (táctica 97:34)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 5773
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-of-5773.mp4"
      },
      {
        "clip": "def-c17",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 9,
        "nota": "Cestero comete falta sobre Miguel Cubo en la banda derecha del ataque del Atlético, justo dentro del campo del Castilla junto a la línea media (92:43-92:46 TV, con ventaja breve). El Atlético la saca en corto a las 92:59: Romeo Hueso se la da a Jorge Castillo, que vuelve hacia su campo para seguir jugando. Táctica: alt (la principal muestra la falta de la c14). Entre contados en el saque (5969), donde se ve al portero: 8 de campo más el portero. En el instante de la falta (5955) eran 6 de campo y el portero fuera de cuadro.",
        "minuto": "90+2'44\" (táctica 99:17)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 5876
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-def-5876.mp4"
      },
      {
        "clip": "of-c15",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 7,
        "nota": "Arnau Solà (22) derriba a Fortuny cuando este sale conduciendo por la derecha, a unos 25-30 m de la portería del Castilla (98:26 TV), tras robar el balón al borde del área. Táctica: principal (la alt no muestra la falta). Entre contados en el instante de la falta: 6 de campo más el portero. Uno más está a la altura del balón y no lo cuento.",
        "minuto": "90+8'25\" (táctica 104:16)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWMxZmVkODczMmIxNzA1OTI4NDU1NzA=",
          "seg": 6217
        },
        "jugador": "Pol Fortuny",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j06-atletico-madrileno-of-6217.mp4"
      }
    ]
  },
  {
    "jornada": "J7",
    "rival": "UD Ibiza",
    "local": false,
    "fecha": "2026-10-09",
    "resultado": "1-1",
    "clips": "Hudl · Castilla · «2026-10-09 Ibiza - Real Madrid Castilla 1 - 1» (timeline de Sportscode) y la cámara táctica J 07 - UD IBIZA - RM CASTILLA.mp4",
    "notas": [
      "Sale del timeline de Sportscode subido a Hudl —minuto, quién la hace, sobre quién y la tarjeta— y cada falta se mira después en la retransmisión y en la cámara táctica del club: zona, carril, distancia, defensores y la nota salen de la imagen.",
      "El campo se cuenta siempre hacia la portería que ataca quien saca la falta."
    ],
    "id": "j07-ibiza",
    "faltas": [
      {
        "clip": "of-c01",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 8,
        "nota": "Valls derriba a Yáñez junto al lateral del área propia (banda de los banquillos) justo después de que Cestero recupere y le pase, el árbitro deja seguir unos segundos y pita cuando el balón queda para el Ibiza (TV 00:28-00:31). En la táctica (seg 33) hay 8 del Ibiza entre el balón y su portería (portero incluido) sin contar a los dos que están encima del balón. El saque no aparece en las imágenes: falta lejana en campo propio para salir jugando.",
        "minuto": "0'27\" (táctica 0:30)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 25
        },
        "jugador": "Daniel Yáñez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-of-25.mp4"
      },
      {
        "clip": "of-c02",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 9,
        "nota": "Fortea recibe de Joan y conduce por la banda de los banquillos justo en la línea de medio campo, Yoldi le agarra y le derriba (TV 02:16-02:17). En la táctica (seg 142) hay 9 del Ibiza entre el balón y su portería (8 de campo + portero, uno queda por detrás y Yoldi encima del balón). Joan la saca en corto hacia atrás para Cestero y el Castilla sigue jugando (Óscar y Aguado en largo, recupera el Ibiza): no es ABP.",
        "minuto": "2'15\" (táctica 2:19)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 133
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-of-133.mp4"
      },
      {
        "clip": "of-c03",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 7,
        "nota": "Joan pasa a Cestero en el centro del campo, justo delante del círculo central en campo propio, y Valls le entra por detrás y le derriba (TV 08:45-08:46), el balón rueda hacia atrás y Valls se queda hablando con el árbitro. En la táctica (seg 531) hay 7 del Ibiza entre el balón y su portería (6 de campo + portero), con Yoldi y otro a la altura del balón y uno por detrás. Cestero la saca en corto hacia Joan unos 9 s después (TV 08:55, no se ve el golpeo en la TV) y el Castilla sigue en posesión por atrás con Mestre: no es ABP.",
        "minuto": "8'44\" (táctica 8:48)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 522
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-of-522.mp4"
      },
      {
        "clip": "def-c01",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 8,
        "nota": "Salida de balón del Ibiza desde su área por su banda izquierda (la de los banquillos): Víctor García (3) juega a Ortiz (20) junto a la banda y Cestero (6) le barre por detrás a unos 25-30 m de la portería del Ibiza. En la táctica (s_04) hay 2 jugadores del Castilla por delante del balón y Cestero sobre él, los 8 restantes (3 fuera de cuadro por la izquierda, portero incluido, en campo propio) quedan entre el balón y nuestra portería. La saca Víctor García en corto hacia atrás (seg 660) para seguir jugando desde atrás.",
        "minuto": "10'50\" (táctica 10:54)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 648
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-def-648.mp4"
      },
      {
        "clip": "def-c02",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 6,
        "nota": "Balón largo de Erik Ruiz (24) desde su área y duelo aéreo de Joan (5) con Manu Justo (9) junto a la línea de medio campo, en campo del Ibiza a 3-5 m de la línea y unos 13-16 m del centro hacia su banda izquierda (borde del círculo central del lado de los banquillos): falta de Joan y Manu Justo queda tendido. En la táctica (s_03 abajo) quedan 5 jugadores del Castilla entre el balón y nuestra portería más Mestre fuera de cuadro = 6, Joan está en el duelo. Tarda en sacarse (Manu Justo dolorido) y la saca Valls (17) en corto a Blasco (seg 735) para seguir con la posesión.",
        "minuto": "11'52\" (táctica 11:55)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 710
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-def-710.mp4"
      },
      {
        "clip": "of-c04",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 10,
        "nota": "Justo tras el 1-0 del Ibiza (Ortiz, 14:11) el Castilla saca de centro y abre a su banda izquierda (la lejana a los banquillos): Alexis (17) recibe pegado a la banda unos 10-12 m dentro de campo propio y Busto (2) le derriba en la presión (TV 14:23-14:24, táctica s_03 abajo). En el instante de la falta hay 2 del Ibiza por delante del balón y la defensa del Ibiza queda fuera de cuadro, en el saque (869) sólo 1 del Ibiza sigue por delante del balón, así que 10 entre el balón y su portería (portero incluido, inferido del total). Se saca en corto y hacia atrás (Alexis/Óscar a Cestero, seg 869-870) para reiniciar desde atrás.",
        "minuto": "14'20\" (táctica 14:23)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 858
        },
        "jugador": "Alexis Ciria",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-of-858.mp4"
      },
      {
        "clip": "of-c05",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 11,
        "nota": "Fortea (2) juega a Carvajal (19) y éste descarga a Yáñez (7), que conduce hacia dentro unos 4-8 m dentro de campo del Ibiza y a unos 17-20 m del centro hacia nuestra derecha (lado de los banquillos), Víctor García (3) le derriba por detrás (TV 14:41, táctica s_04 abajo) y ve amarilla. Yáñez queda dolorido y el saque se demora hasta el 15:17: en el saque (táctica abp-of-03 seg 916, todos en cuadro) los 11 del Ibiza están entre el balón y su portería (en el instante de la falta su defensa queda fuera de cuadro). La saca Fortea en corto hacia la izquierda, Alexis la pierde y el Ibiza sale en transición (ver abp-of-03).",
        "minuto": "14'40\" (táctica 14:43)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 878
        },
        "jugador": "Daniel Yáñez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-of-878.mp4"
      },
      {
        "clip": "of-c06",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 4,
        "nota": "Fortea abre a Carvajal (19) en la banda derecha (lado banquillos), unos 10-15 m pasado el medio campo, y Erik Ruiz (24) le derriba por detrás al controlar (TV 16:31). En la táctica (seg 996) quedan 3 del Ibiza de campo (24, 3 y otro) entre el balón y su portería más Prieto fuera de plano: 4, puede haber uno más fuera de cámara. Se saca rápido en corto hacia Yáñez por la derecha para seguir jugando (ver abp-of-04).",
        "minuto": "16'29\" (táctica 16:32)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 987
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-of-987.mp4"
      },
      {
        "clip": "def-c03",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 3,
        "nota": "Tras el tiro de Ciria que se va fuera, Prieto saca de puerta rápido, Valls mete el balón largo a Yoldi (10) y Joan (5) llega tarde al balón suelto y le derriba justo en la línea de medio campo, pegado a la banda de los banquillos (TV 23:58-23:59). En la táctica (seg 1441) entre el balón y nuestra portería quedan Óscar (a la altura del balón, un poco por detrás), otro del Castilla en la banda lejana y Mestre: 3, pero el plano de la táctica no llega a nuestra área. El Ibiza la saca en corto hacia dentro (Erik Ruiz a Blasco) para seguir jugando (ver abp-def-03).",
        "minuto": "23'58\" (táctica 24:01)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 1436
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-def-1436.mp4"
      },
      {
        "clip": "of-c07",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": null,
        "nota": "Fortea recupera en campo propio (24:41) y la juega a Martínez (16), que recibe de espaldas a unos 30-35 m de nuestra portería, entre el centro y la banda derecha, Calavera (6) le engancha y los dos acaban en el suelo (TV 24:46-24:47). Martínez la saca rápido en corto a Óscar, que conduce y abre a Aguado por la izquierda: el Castilla sigue en posesión. En la táctica (seg 1490) se ven 4 del Ibiza de campo por delante del balón pero el plano no llega al campo del Ibiza (ni Prieto), así que no se pueden contar todos.",
        "minuto": "24'46\" (táctica 24:49)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 1484
        },
        "jugador": "Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-of-1484.mp4"
      },
      {
        "clip": "of-c08",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 8,
        "nota": "Cestero abre a Fortea y éste da a Fortuny (10) pegado a la banda derecha (lado banquillos), unos 5-10 m pasado el medio campo. Yoldi (10) le agarra y le tira en la disputa (TV 25:12-25:13), protestan los del Ibiza. En la táctica (seg 1519) hay 7 del Ibiza de campo entre el balón y su portería más Prieto fuera de plano (8), falta uno del Ibiza que no sale en cámara. La falta se saca 15 s después en corto hacia atrás para seguir jugando (ver abp-of-05).",
        "minuto": "25'12\" (táctica 25:16)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 1510
        },
        "jugador": "Pol Fortuny",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-of-1510.mp4"
      },
      {
        "clip": "def-c04",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 4,
        "nota": "Tras un saque de puerta largo de Prieto, Joan gana el duelo aéreo a Yoldi y en la segunda jugada le derriba dentro del círculo central, junto a la línea de medio campo (31:43 TV), Hudl la pone en banda pero es central. Entre el balón y nuestra portería quedan Óscar, Aguado y Joan más Mestre. Valls la saca en corto hacia atrás para Blasco (abp-def-04) y el Ibiza circula por su defensa hasta un envío largo de Erik Ruiz que gana Fortea de cabeza.",
        "minuto": "31'43\" (táctica 31:47)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 1901
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-def-1901.mp4"
      },
      {
        "clip": "of-c09",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 11,
        "nota": "Mano de Yoldi al cortar un pase de Cestero justo fuera de la media luna del área del Castilla (unos 25 m de nuestra portería, zona central), min 37 de la TV, todo el Ibiza queda por delante del balón. Martínez (16) la saca en corto hacia Joan a los 8-10 s y el Castilla sigue con la posesión en campo propio.",
        "minuto": "37'04\" (táctica 37:07)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 2222
        },
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-of-2222.mp4"
      },
      {
        "clip": "of-c10",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 4,
        "nota": "Yáñez recibe de Cestero en la banda derecha (lado de los banquillos) nada más pasar el medio campo y Víctor García le derriba por detrás en carrera (37:40 TV), Yáñez queda unos segundos en el suelo. En la táctica quedan 4 del Ibiza (portero incluido) entre el balón y su portería. Fortea la saca en corto para seguir jugando (abp-of-06): el balón vuelve atrás hasta Mestre y Joan y el Castilla la pierde en el medio campo poco después.",
        "minuto": "37'40\" (táctica 37:43)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 2258
        },
        "jugador": "Daniel Yáñez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-of-2258.mp4"
      },
      {
        "clip": "of-c11",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 8,
        "nota": "Joan recibe de Fortea un pase atrás en la banda derecha (lado de los banquillos), unos 12-15 m dentro del campo del Ibiza, y Manu Justo le derriba al robarle (41:17 TV). Quedan unos 8 del Ibiza (portero incluido) entre el balón y su portería. Manu Justo retiene el balón unos segundos y luego Joan saca rápido y en corto hacia atrás (abp-of-07): el Castilla sigue en posesión en el medio campo.",
        "minuto": "41'17\" (táctica 41:20)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 2475
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-of-2475.mp4"
      },
      {
        "clip": "def-c05",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 9,
        "nota": "Calavera (6) conduce por el centro en campo propio del Ibiza, a unos 10-12 m de la línea de medio campo junto al borde del círculo central, y Carvajal (19) le entra por detrás y le derriba (TV 50:56). En la táctica (s_03 arriba, seg 3186) sólo Alexis (17) queda por delante del balón y Carvajal está sobre él: los otros 9 del Castilla (Mestre incluido, fuera de cuadro) quedan entre el balón y nuestra portería. La saca Blasco (4) en largo hacia la banda derecha del Ibiza (TV 51:13, Hudl 53:20) y la recupera Martínez (16).",
        "minuto": "50'56\" (táctica 53:06)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 3181
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-def-3181.mp4"
      },
      {
        "clip": "of-c12",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 8,
        "nota": "Tras la parada de Mestre a Manu Justo (TV 53:16), Fortuny (10) recoge el rechace junto al borde de nuestra área por el lado lejano (carril derecho atacando hacia la izquierda) y Yoldi (10) le derriba por detrás (TV 53:17-53:18). Falta en campo propio, a unos 20 m de nuestra portería. En la táctica (s_02 abajo, seg 3327) sólo 2 del Ibiza (Manu Justo y otro, junto a nuestra área) quedan por delante del balón y Yoldi encima: los otros 8 (Prieto incluido, fuera de cuadro) quedan entre el balón y su portería. Tarda en sacarse: la saca Joan (5) en corto (TV 53:37) a Óscar (21), que conduce por la derecha y sigue la posesión del Castilla.",
        "minuto": "53'17\" (táctica 55:28)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 3322
        },
        "jugador": "Pol Fortuny",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-of-3322.mp4"
      },
      {
        "clip": "of-c13",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 3,
        "nota": "Aguado (3) recibe de Óscar y conduce pegado a la banda de los banquillos (carril izquierdo atacando hacia la izquierda), cruza el medio campo (TV 53:44-53:45) y Almenara (23) le derriba desde atrás nada más pasar la línea central, a unos 45 m de la portería del Ibiza (TV 53:46). En la táctica (s_03 arriba, seg 3356) el Ibiza está volcado arriba: sólo 2 defensas y Prieto quedan entre el balón y su portería (entre = 3), Almenara encima del balón y los otros 7 por delante. La saca en corto hacia atrás Ciria (17) a Óscar (21) (TV 53:51, Hudl se la atribuye a Aguado) y el Castilla la vuelve a jugar desde Mestre.",
        "minuto": "53'46\" (táctica 55:56)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 3351
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-of-3351.mp4"
      },
      {
        "clip": "of-c14",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 6,
        "nota": "Joan (5) abre a Fortea (2) en la banda lejana (carril derecho atacando hacia la izquierda) y, nada más controlar junto a la línea de medio campo pegado a la banda (como mucho 3-5 m dentro del campo del Ibiza), Valls (17) le derriba (TV 55:16-55:17), Fortea queda dolorido y es atendido (TV 55:23), por eso el saque se retrasa más de un minuto. En la táctica (s_03, seg 3447-3448, se ve toda la mitad del Ibiza) quedan 5 del Ibiza de campo más Prieto entre el balón y su portería (entre = 6): Valls encima del balón, Manu Justo (9) a la altura y los otros 3 presionando en nuestro campo, fuera de cuadro. La saca Fortea en corto a Cestero (6) (TV 56:28) y el Castilla sigue en posesión por atrás con Martín y Aguado (es abp-of-09, no va).",
        "minuto": "55'16\" (táctica 57:27)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 3441
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-of-3441.mp4"
      },
      {
        "clip": "def-c06",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 8,
        "nota": "Cestero roba a Calavera tras un pase perdido de Fortea y en la disputa en el suelo le hace falta (TV 61:02-61:04, el balón se va solo hasta Prieto). Desde el Ibiza, que saca: banda izquierda suya (lado lejano de la cámara), unos 35 m de su portería, justo en la frontera entre su tercio y el medio campo (Hudl lo da como tercio medio), a unos 70 m de la nuestra. En la táctica (3792) quedan 8 del Castilla entre el balón y Mestre (portero incluido), 9 si se cuenta a Cestero sobre el balón, Leiva y otro quedan por delante. Erik Ruiz la saca en corto a los 15-17 s (TV 61:20-61:21) para seguir jugando por su banda.",
        "minuto": "61'02\" (táctica 63:12)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 3787
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-def-3787.mp4"
      },
      {
        "clip": "of-c15",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 6,
        "nota": "Tras una llegada del Ibiza a nuestra área (TV 62:20-62:23), Fortea (2) conduce por la banda lejana (carril derecho atacando hacia la izquierda) desde nuestro campo y, al llegar a la línea de medio campo pegado a la banda, Yoldi (10) le agarra y le derriba (TV 62:30-62:31, con Valls y Víctor García al lado). En la táctica (s_03 abajo, seg 3882) se ven 5 del Ibiza entre el balón y su portería más Prieto fuera de cuadro (entre = 6), el resto venía de atacar y está a la altura del balón o detrás, fuera de cuadro por la derecha (4 s después, TV 62:35, ya hay 7 de campo por delante). El saque se retrasa unos 25 s y la TV está en repetición de otra jugada cuando se saca (Hudl 65:06, TV 62:55): en la táctica (abp-of-10, seg 3906) el golpeo que Hudl registra como saque de Fortea sale desde el centro-derecha del campo del Ibiza, a unos 35-40 m de portería (más adelantado que la falta, con 4 de campo más Prieto por delante), en diagonal larga a los pies de Leiva (11) en la banda izquierda, Leiva encara, Almenara (23) la saca y hay saque de banda para el Castilla (TV 63:03-63:07).",
        "minuto": "62'30\" (táctica 64:41)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 3875
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-of-3875.mp4"
      },
      {
        "clip": "of-c16",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 8,
        "nota": "Saque largo de Prieto (TV 65:45), Óscar (21) gana el balón dividido a Manu Justo (9) por alto (los dos acaban en el suelo) y se la deja a Martín (20), Ortiz (20) le agarra y le derriba cuando se gira con el balón, unos 8-10 m dentro de nuestro campo y a unos 15-20 m de la banda de los banquillos (lado izquierdo del Castilla en la 2ª parte), TV 65:50-65:51, el árbitro pita en 65:52 (táctica s_03 arriba seg 4081). Entre el balón y la portería del Ibiza quedan 7 de campo más Prieto fuera de cuadro (8), con Ortiz encima del balón y un delantero del Ibiza por delante. El saque se demora por un cambio del Ibiza (entran 7 y 5 en 65:58-66:00, se ven en la táctica junto al cuarto árbitro) y lo hace Martín unos 50 s después (Hudl 68:50 = abp-of-11): no sale ni en la TV ni en la táctica de esta jugada.",
        "minuto": "65'50\" (táctica 68:01)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 4075
        },
        "jugador": "Roberto Martín",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-of-4075.mp4"
      },
      {
        "clip": "of-c17",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 8,
        "nota": "Viene del saque de banda banda-of-18: Aguado (3) saca en corto desde la banda de los banquillos (lado izquierdo del Castilla) y Alexis (17) recibe de espaldas unos 10 m dentro del campo, se gira hacia dentro y Calavera (6) y otro jugador del Ibiza le cierran y le derriban junto a la línea de banda (TV 68:16-68:17, táctica s_03 abajo seg 4227), a unos 25 m de la línea de fondo de Mestre, a la altura del borde del área: campo propio aunque Hudl lo dé como tercio medio (Hudl apunta a Leiva como derribado, pero en la TV el que cae y queda en el suelo es el 17). El Ibiza sigue jugando con el balón suelto 4-5 s hasta que el árbitro para el juego y señala la falta (68:21-68:22). En la táctica (4227) quedan 7 del Ibiza de campo entre el balón y su portería más Prieto fuera de cuadro (8), Calavera encima del balón y un delantero del Ibiza por delante. La saca el Castilla en corto desde el mismo sitio en 68:24 (Martín/Cestero junto al balón) para seguir jugando: no es ABP.",
        "minuto": "68'16\" (táctica 70:26)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 4221
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-of-4221.mp4"
      },
      {
        "clip": "def-c07",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 4,
        "nota": "Balón largo de Víctor García (3) que Fortea (2) despeja mal de cabeza, Yoldi (10) prolonga para Eslava (7) y Joan (5) le derriba por detrás junto a la banda lejana (izquierda del Ibiza), unos 10 m dentro del campo del Castilla (TV 71:19, táctica s_02 abajo seg 4407). Entre el balón y nuestra portería sólo quedan Joan en el balón, Óscar (21), Aguado (3) y Mestre, el resto del Castilla está por delante. La saca rápido y en corto Valls (17) hacia atrás para Blasco (4) y el Ibiza sigue en posesión (abp-def-07).",
        "minuto": "71'18\" (táctica 73:28)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 4403
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-def-4403.mp4"
      },
      {
        "clip": "def-c08",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 7,
        "nota": "Tras el saque corto de la falta anterior, Blasco (4) mete un pase interior a Yoldi (10) y Cestero (6) le derriba por detrás en el carril izquierdo del Ibiza, unos 10-12 m dentro de su propio campo y a unos 15 m de la banda lejana (TV 71:56, táctica s_02 arriba seg 4444). Entre el balón y nuestra portería: Cestero en el balón, Martín (20), Óscar (21), dos más junto al medio campo (Joan 5 y Aguado 3), otro defensor fuera de cuadro a la derecha y Mestre. La saca Erik Ruiz (24) en corto hacia atrás para Blasco (TV 72:16) y el Ibiza la juega hasta perderla en la banda derecha ante Aguado (abp-def-08).",
        "minuto": "71'56\" (táctica 74:06)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 4441
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-def-4441.mp4"
      },
      {
        "clip": "of-c18",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 10,
        "nota": "Pase perdido de Fadel (5) en nuestro tercio, Aguado (3) recoge y conduce pegado a la banda de los banquillos (lado izquierdo del Castilla en la 2ª parte) y Lazo (21) le entra por detrás y le derriba junto a la línea, a unos 20-25 m de la línea de fondo de Mestre, a la altura del borde del área (TV 83:38-83:39, táctica s_03 arriba seg 5149, Aguado queda dolorido fuera del campo hasta 83:46). Hudl la da en el tercio final del Ibiza (nuestro campo propio, carril izquierdo): falta lejana para salir jugando. En la táctica (5149) quedan 7 del Ibiza de campo entre el balón y su portería más Prieto fuera de cuadro (8), con Lazo encima del balón y otro jugador del Ibiza por delante. El saque no sale en las imágenes: según Hudl la saca Aguado en corto a los 17 s y Óscar da en lateral a Joan (no es ABP). Revisado en la táctica (5149): 7 del Ibiza de campo visibles entre el balón y su portería (a la izquierda del balón), Lazo sobre el balón y 2 de campo más Prieto fuera de cuadro por la izquierda, necesariamente entre: 10 sin contar a Lazo.",
        "minuto": "83'39\" (táctica 85:49)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 5144
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-of-5144.mp4"
      },
      {
        "clip": "def-c09",
        "lado": "defensivo",
        "zona": "campo rival",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 9,
        "nota": "Tras cortar Aguado (3) un pase de Lazo (21) en la frontal de nuestra área, Yáñez (7) sale conduciendo por el carril derecho del Castilla y, presionado por Fadel (5), le derriba a unos 40 m de nuestra portería y unos 12 m de la banda lejana (TV 84:34, táctica s_02 abajo seg 5203). Entre el balón y nuestra portería quedan 9: Yáñez y Martín (20) en el balón, otros 5 (Aguado 3, Carvajal 19, Cestero 6…), Leiva (11) y Mestre. La saca Lazo (21) a portería 40 s después, con tiro directo que se va alto (abp-def-10).",
        "minuto": "84'33\" (táctica 86:44)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 5198
        },
        "jugador": "Daniel Yáñez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-def-5198.mp4"
      },
      {
        "clip": "of-c19",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 4,
        "nota": "Saque de puerta largo de Mestre hacia la banda lejana (derecha del Castilla) y, en la disputa del balón justo sobre la línea de medio campo y a unos 5 m de la banda, Lazo (21) derriba a Alexis Ciria (17) (TV 85:38, táctica s_02 arriba seg 5268). Entre el balón y la portería del Ibiza quedan 4: Fadel (5), Almenara (23), otro jugador de campo y Prieto. La saca Fortea (2) en corto para Joan (5), que cambia en largo a Leiva (11) a la banda izquierda y el Castilla sigue jugando (abp-of-12).",
        "minuto": "85'40\" (táctica 87:50)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 5265
        },
        "jugador": "Alexis Ciria",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-of-5265.mp4"
      },
      {
        "clip": "def-c10",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 10,
        "nota": "Óscar (21) abre a Leiva (11) en la banda izquierda del ataque del Castilla (la de los banquillos) y Leiva encara a Astals (18) junto al vértice del área del Ibiza, a unos 18 m de la línea de fondo y 5 m de la banda: en el regate le derriba y Astals cae (TV 87:09, táctica s_02 arriba seg 5357), Leiva también acaba en el suelo y protestan Almenara (23) y Astals. Como el balón está en nuestro último tercio, todo el Castilla queda entre el balón y nuestra portería (8 en cuadro con Leiva, Mestre y 2 más fuera de cuadro a la derecha): 11. La saca rápido Blasco (4) en corto hacia Erik Ruiz (24) (TV 87:24-87:26), que abre a Fadel (5) y en seguida llega la falta de Carvajal (falta-def-c11). Revisado: se cuenta sin Leiva (sobre el balón), 10 = todo el Castilla restante, Mestre y los de fuera de cuadro por la derecha incluidos (el balón está en el tercio del Ibiza).",
        "minuto": "87'09\" (táctica 89:19)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 5354
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-def-5354.mp4"
      },
      {
        "clip": "def-c11",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 9,
        "nota": "Tras el saque rápido de la falta anterior, Erik Ruiz (24) mete el balón a Fadel (5), que conduce por el centro hacia el medio campo perseguido por Ciria (17) y Carvajal (19) y cae derribado a unos 30 m de la portería del Ibiza, unos 10 m antes del círculo central y en el carril central (TV 87:27, táctica s_02 arriba seg 5375). Hudl apunta la falta a Carvajal, en la TV el que está encima de Fadel al caer parece Ciria. Entre el balón y nuestra portería: el que comete la falta, 4 más en cuadro (Aguado 3, Cestero 6…), otros 3 fuera de cuadro ya en campo propio y Mestre: 10, sólo Leiva (11) queda por delante del balón. La saca Blasco (4) en corto para Almenara (23) unos 11 s después y el Ibiza sale jugando desde atrás (abp-def-11). Revisado: se cuenta sin el que comete la falta, como en el resto de filas: 9 (6-7 en cuadro, 2-3 fuera de cuadro en campo propio y Mestre, Leiva por delante del balón).",
        "minuto": "87'27\" (táctica 89:37)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 5372
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-def-5372.mp4"
      },
      {
        "clip": "of-c20",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": null,
        "nota": "Ciria (17) saca el balón conduciendo desde el borde de nuestra área por el semiespacio izquierdo (lado banquillos) y Yoldi (10) le derriba por detrás justo fuera del área, a unos 20 m de nuestra portería (TV 88:17, táctica 5428). En la táctica se ven 7 del Ibiza por delante del balón más el portero y un jugador que no entran en plano, por eso entre = ?. Tras la falta se monta una tangana (ver of-c21) y el saque no llega a verse en las imágenes.",
        "minuto": "88'18\" (táctica 90:28)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 5423
        },
        "jugador": "Alexis Ciria",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-of-5423.mp4"
      },
      {
        "clip": "of-c22",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 8,
        "nota": "Tras un tiro lejano de Fadel (5) que bloca Joan, el rechace lo controla Roberto Martín (20) en el carril central a unos 25 m de nuestra portería y Fadel le derriba desde atrás (TV 90:59, táctica 5590). En la táctica se ven los 10 de campo del Ibiza: 7 quedan entre el balón y su portería, más el portero fuera de plano = 8. Martín saca rápido y en corto hacia el lado del banquillo (TV 91:05, táctica 5595) y el Castilla sigue en posesión desde campo propio.",
        "minuto": "90+0'59\" (táctica 93:10)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 5584
        },
        "jugador": "Roberto Martín",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-of-5584.mp4"
      },
      {
        "clip": "of-c23",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": null,
        "nota": "Aguado roba y da a Roberto Martín (20), que conduce pegado a la banda izquierda (lado banquillos) para salir de nuestro campo y Astals (18), que le persigue, le derriba junto a la línea de banda a unos 30-35 m de nuestra portería, al lado del asistente (TV 92:59, táctica 5710). En la táctica se ven al menos 6 del Ibiza por delante del balón, pero faltan jugadores y el portero fuera de plano, por eso entre = ?. El saque no entra en las imágenes: el vídeo acaba con Martín colocando el balón en la banda (TV 93:05).",
        "minuto": "90+2'58\" (táctica 95:09)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWNhNWY0ZWFhNDhiMDRlNTZmNjcyMzE=",
          "seg": 5703
        },
        "jugador": "Roberto Martín",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j07-ibiza-of-5703.mp4"
      }
    ]
  },
  {
    "jornada": "J8",
    "rival": "Antequera CF",
    "local": true,
    "fecha": "2026-10-18",
    "resultado": "3-2",
    "clips": "Hudl · Castilla · «2026-10-18 Real Madrid Castilla - Antequera 3 - 2» (timeline de Sportscode) y la cámara táctica J 08 - CASTILLA - ANTEQUERA.mov",
    "notas": [
      "Sale del timeline de Sportscode subido a Hudl —minuto, quién la hace, sobre quién y la tarjeta— y cada falta se mira después en la retransmisión y en la cámara táctica del club: zona, carril, distancia, defensores y la nota salen de la imagen.",
      "El campo se cuenta siempre hacia la portería que ataca quien saca la falta."
    ],
    "id": "j08-antequera",
    "faltas": [
      {
        "clip": "of-c01",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 8,
        "nota": "T1 min 6. Cuenca (22) derriba a Yáñez (7) pegado a la banda derecha unos 15-18 m pasada la divisoria tras la conducción de Aguado por la izquierda y el cambio a Fortea, y Yáñez la saca rápido en corto para Óscar. En la táctica se ve en despues/s_07 arriba (el choque, unos 26 s después del momento esperado) y despues/s_07 abajo y s_08 con Yáñez en el suelo y el asistente al lado. Entre: el portero y 7 de campo por delante del balón (uno, en el carril izquierdo, apenas 2-3 m por delante), con Cuenca a su altura (no contado) y los 11 del Antequera a la vista.",
        "minuto": "5'15\" (táctica 5:46)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWQ2MGMxM2M2M2IxNWM5Y2EzN2MyOWI=",
          "seg": 313
        },
        "jugador": "Daniel Yáñez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j08-antequera-of-313.mp4"
      },
      {
        "clip": "def-c01",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 6,
        "nota": "T1 min 6. La falta de Leiva sobre Moha Bassele se ve en la táctica despues/s_07 abajo (cae dentro del círculo central, justo en campo del Antequera) y en despues/s_08 el juego ya se para, unos 27 s después del momento esperado. Entre el balón y la portería del Castilla quedan 5 jugadores de campo más Mestre (fuera de plano abajo), los otros 4 y Leiva están a la altura de la falta o por delante.",
        "minuto": "5'51\" (táctica 6:22)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWQ2MGMxM2M2M2IxNWM5Y2EzN2MyOWI=",
          "seg": 349
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j08-antequera-def-349.mp4"
      },
      {
        "clip": "of-c02",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 9,
        "nota": "T1 min 10. Tras la salida Mestre-Óscar-Mestre, Mestre abre a Mario (4) en el pico izquierdo del área propia, Mario conduce y se la adelanta e Isra Domínguez (23) lo derriba a la altura de la línea del área, a unos 10-15 m de la banda izquierda. En la táctica se ve en despues/s_07 abajo (el choque, unos 28 s después del momento esperado) y despues/s_08 con Mario en el suelo. Entre: el portero y 8 de campo por delante, con Isra Domínguez encima de Mario y otro a la altura del borde del área (no contados) y los 11 del Antequera a la vista.",
        "minuto": "9'30\" (táctica 10:02)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWQ2MGMxM2M2M2IxNWM5Y2EzN2MyOWI=",
          "seg": 568
        },
        "jugador": "Mario Rivas",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j08-antequera-of-568.mp4"
      },
      {
        "clip": "of-c03",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 8,
        "nota": "T1 min 11. Min 11, Antón (2) derriba a Leiva (11) junto a la banda izquierda unos 10 m antes del medio campo, en campo del Castilla, y Cestero la saca en corto para seguir jugando. En la táctica la falta se ve en s_02 abajo (se ven los 11 del Antequera): entre el balón y su portería hay 8, portero incluido, otro queda a la altura del balón, otro por detrás y Antón en el balón.",
        "minuto": "10'28\" (táctica 10:59)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWQ2MGMxM2M2M2IxNWM5Y2EzN2MyOWI=",
          "seg": 626
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j08-antequera-of-626.mp4"
      },
      {
        "clip": "of-c04",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 9,
        "nota": "T1 min 20. Aguado (3) sale conduciendo pegado a la banda izquierda en campo propio, a medio camino entre su área y la divisoria, y Moi Parra (11) lo persigue y lo derriba por detrás (amarilla en la TV). En la táctica la persecución se ve en despues/s_06 abajo y s_07 y el choque en despues/s_08 arriba (unos 28 s después del momento esperado), pero la ventana acaba ahí y no se ve la parada ni el saque. Entre: el portero y 8 de campo por delante, con Moi Parra a la altura de Aguado y otro por detrás (no contados) y los 11 del Antequera a la vista.",
        "minuto": "19'47\" (táctica 20:19)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWQ2MGMxM2M2M2IxNWM5Y2EzN2MyOWI=",
          "seg": 1185
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j08-antequera-of-1185.mp4"
      },
      {
        "clip": "of-c05",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 5,
        "nota": "T1 min 23. Aspra (20) derriba a Yáñez (7) unos metros dentro del campo del Castilla, junto al borde izquierdo del círculo central, en el lío tras el balón dividido de Roberto con Bassele, y el árbitro para el juego (no se ve el saque). En la táctica el choque se ve en despues/s_07 arriba (unos 26 s después del momento esperado) y Yáñez en el suelo con un compañero pidiendo falta en despues/s_07 abajo y s_08. Entre: el portero y 4 de campo claramente por delante, con Aspra y otro prácticamente a la altura del balón (no contados), 3 por detrás y los 11 del Antequera a la vista.",
        "minuto": "22'05\" (táctica 22:36)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWQ2MGMxM2M2M2IxNWM5Y2EzN2MyOWI=",
          "seg": 1323
        },
        "jugador": "Daniel Yáñez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j08-antequera-of-1323.mp4"
      },
      {
        "clip": "of-c06",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 7,
        "nota": "T1 min 26. La falta de Moi Parra sobre Cestero se ve en la táctica despues/s_07 abajo (duelo a unos 15 m del área del Castilla, por la izquierda) y en despues/s_08 arriba ya está el jugador del Castilla en el suelo con el árbitro llegando (unos 27-28 s después del momento esperado). En ese instante hay 6 jugadores de campo del Antequera más arriba que el balón más su portero (el que hace la falta y otros 3 quedan a su altura o por detrás), conteo justo porque uno está casi a la altura del balón.",
        "minuto": "25'46\" (táctica 26:18)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWQ2MGMxM2M2M2IxNWM5Y2EzN2MyOWI=",
          "seg": 1544
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j08-antequera-of-1544.mp4"
      },
      {
        "clip": "of-c07",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 10,
        "nota": "T1 min 28. La falta de Isra Domínguez sobre Mario se ve en la táctica despues/s_06 abajo y despues/s_07 arriba (los dos caen junto a la banda izquierda, unos metros pasado el medio campo en campo del Antequera), unos 25-26 s después del momento esperado. Los otros 9 jugadores de campo del Antequera y su portero están todos más cerca de su portería que el balón.",
        "minuto": "27'26\" (táctica 27:57)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWQ2MGMxM2M2M2IxNWM5Y2EzN2MyOWI=",
          "seg": 1644
        },
        "jugador": "Mario Rivas",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j08-antequera-of-1644.mp4"
      },
      {
        "clip": "def-c02",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 10,
        "nota": "T1 min 28. La falta de Aguado sobre Moi Parra se ve en la táctica despues/s_07 abajo (duelo junto a la banda derecha del Antequera, a unos 8 m de la banda y unos metros por delante del borde de su área) y en despues/s_08 está el jugador del Antequera en el suelo (unos 27 s después del momento esperado). Los otros 9 jugadores de campo del Castilla están por debajo del punto de la falta y el portero en su portería (fuera de plano abajo).",
        "minuto": "28'01\" (táctica 28:33)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWQ2MGMxM2M2M2IxNWM5Y2EzN2MyOWI=",
          "seg": 1679
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j08-antequera-def-1679.mp4"
      },
      {
        "clip": "of-c08",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 5,
        "nota": "T1 min 41. Falta de Javi Antón (2) sobre Ciria (17), con amarilla según Hudl, hacia el 40:33 pegada a la banda de los banquillos justo en la línea de medio campo (lado del Castilla), con los dos jugadores en el suelo y los del Castilla pidiendo tarjeta, sin que se vea el saque. Entre contados en la táctica: el portero y 4 de campo por delante del balón, con otro del Antequera casi a la altura de la línea (no contado).",
        "minuto": "40'34\" (táctica 40:22)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWQ2MGMxM2M2M2IxNWM5Y2EzN2MyOWI=",
          "seg": 2432
        },
        "jugador": "Alexis Ciria",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j08-antequera-of-2432.mp4"
      },
      {
        "clip": "def-c03",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 8,
        "nota": "T1 min 47. Mano de Carvajal (19) al saltar para cortar el pase de Luismi Gutiérrez (10), a unos 10 m del medio campo en campo del Antequera (TV 46:23 del añadido de la 1ª parte). El árbitro deja seguir y luego la pita, y según Hudl la saca Luismi y Moi Parra centra y el centro se bloquea. En la táctica quedan 8 del Castilla por detrás del balón con el portero, y Carvajal y otro compañero a su altura.",
        "minuto": "45+1'24\" (táctica 46:11)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWQ2MGMxM2M2M2IxNWM5Y2EzN2MyOWI=",
          "seg": 2782
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j08-antequera-def-2782.mp4"
      },
      {
        "clip": "def-c04",
        "lado": "defensivo",
        "zona": "campo rival",
        "carril": "izquierda",
        "distancia": "media",
        "entre": 5,
        "nota": "T2 min 48. Roberto Martín (20) entra en plancha a Adrià Gené (16) en conducción por la banda de los banquillos, a unos 30-35 m de la portería del Castilla (TV 47:10 de la 2ª parte), y ve amarilla. En la táctica, en el instante de la entrada, sólo 4 del Castilla y el portero están por detrás del balón. El saque no sale en las imágenes.",
        "minuto": "47'09\" (táctica 50:45)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWQ2MGMxM2M2M2IxNWM5Y2EzN2MyOWI=",
          "seg": 3001
        },
        "jugador": "Roberto Martín",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j08-antequera-def-3001.mp4"
      },
      {
        "clip": "def-c05",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 9,
        "nota": "T2 min 49. Min 49 (48:48): Roberto Martín derriba a Javi Antón en el carril derecho del Antequera, justo en su campo junto a la línea de medio campo. Se sacó en corto hacia atrás y el Antequera reinició con su portero, sin peligro.",
        "minuto": "48'48\" (táctica 52:23)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWQ2MGMxM2M2M2IxNWM5Y2EzN2MyOWI=",
          "seg": 3100
        },
        "jugador": "Roberto Martín",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j08-antequera-def-3100.mp4"
      },
      {
        "clip": "of-c09",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 7,
        "nota": "T2 min 56. Sin imágenes de TV (sólo táctica): Luismi Gutiérrez (10) derriba a Fortea (2, según Hudl) en la banda derecha de ataque del Castilla, junto a los banquillos y a la altura de la línea de medio campo, y el blanco queda en el suelo mientras el juego sigue unos segundos (Hudl da el saque de Fortea 19 s después, no se ve en estas imágenes). Entre en la táctica: el portero y 6 de campo por delante del balón, con los 11 del Antequera a la vista.",
        "minuto": "55'03\" (táctica 58:39)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWQ2MGMxM2M2M2IxNWM5Y2EzN2MyOWI=",
          "seg": 3475
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j08-antequera-of-3475.mp4"
      },
      {
        "clip": "of-c10",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "centro",
        "distancia": "frontal",
        "entre": 4,
        "nota": "T2 min 57. Iván Pérez (4) derriba a Carvajal (19) hacia el 56:50 cuando encaraba por el centro, a pocos metros de la frontal del área del Antequera, y el árbitro le enseña la roja al 56:56 mientras Ciria (17) coge el balón para el saque (no se ve la ejecución). Entre en la táctica: el portero y 3 de campo por delante del balón, con Iván Pérez a su altura (no contado) y los 11 del Antequera a la vista.",
        "minuto": "56'49\" (táctica 60:25)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWQ2MGMxM2M2M2IxNWM5Y2EzN2MyOWI=",
          "seg": 3581
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j08-antequera-of-3581.mp4"
      },
      {
        "clip": "of-c11",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "derecha",
        "distancia": "media",
        "entre": 6,
        "nota": "T2 min 63. Min 63 (62:24 TV): Gené (16) derriba a Yáñez (7) en la esquina derecha del área tras el pase de Fortea y ve la amarilla. Falta lateral pegada al vértice del área, en las imágenes el juego sigue parado con Yáñez en el suelo y no se ve el saque.",
        "minuto": "62'23\" (táctica 65:58)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWQ2MGMxM2M2M2IxNWM5Y2EzN2MyOWI=",
          "seg": 3915
        },
        "jugador": "Daniel Yáñez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j08-antequera-of-3915.mp4"
      },
      {
        "clip": "of-c12",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 10,
        "nota": "T2 min 72. Min 73 (72:02 TV): Luismi Gutiérrez (10) derriba por detrás a Óscar Naasei (21) cuando conducía por la derecha unos 10 m dentro de su propio campo. Todo el Antequera queda por delante del balón y la TV corta a repetición, no se ve el saque.",
        "minuto": "71'57\" (táctica 74:45)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWQ2MGMxM2M2M2IxNWM5Y2EzN2MyOWI=",
          "seg": 4489
        },
        "jugador": "Oscar Naasei",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j08-antequera-of-4489.mp4"
      },
      {
        "clip": "of-c13",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 5,
        "nota": "T2 min 73. Min 73 (72:44 TV): Aspra (20) derriba a Fortuny (10) pegado a la banda derecha, apenas pasada la línea de medio campo, poco después de sacar Martínez la falta anterior. El jugador del Castilla se queda en el suelo y en las imágenes no se ve el saque.",
        "minuto": "72'40\" (táctica 75:29)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWQ2MGMxM2M2M2IxNWM5Y2EzN2MyOWI=",
          "seg": 4532
        },
        "jugador": "Pol Fortuny",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j08-antequera-of-4532.mp4"
      },
      {
        "clip": "def-c06",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 8,
        "nota": "T2 min 76. Hacia el min 76 (sin TV, estimado por el marcador del estadio y el desfase con Hudl): Fortea (amarilla) derriba a Luismi Gutiérrez junto a la banda izquierda del Antequera, en su propio campo a unos 30-35 m de su portería, tras presionar el Castilla arriba. Sin imágenes de TV (sólo táctica): en esos 16 s el juego sigue parado con la tarjeta y no se ve el saque.",
        "minuto": "75'04\" (táctica 77:53)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWQ2MGMxM2M2M2IxNWM5Y2EzN2MyOWI=",
          "seg": 4676
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j08-antequera-def-4676.mp4"
      },
      {
        "clip": "def-c07",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 5,
        "nota": "T2 min 82. Min 82 (81:40): Martínez (16) derriba por detrás a Moha Bassele cuando recibía de espaldas justo fuera del área del Antequera, en el lado derecho de su ataque, tras una pérdida del Castilla en ataque. El Antequera la sacó en corto (Aspra) y la movió atrás hasta su portero, sin peligro.",
        "minuto": "81'35\" (táctica 84:23)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWQ2MGMxM2M2M2IxNWM5Y2EzN2MyOWI=",
          "seg": 5067
        },
        "jugador": "Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j08-antequera-def-5067.mp4"
      },
      {
        "clip": "def-c08",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 3,
        "nota": "T2 min 83. Min 83 (82:10): en un balón largo de Quintana, Fati Joao choca con Destiny y ambos caen en el carril derecho del Antequera, unos metros dentro de su campo. El balón lo recoge Mario y el juego sigue en las imágenes (TV y táctica), así que no se ve el pitido ni el saque (Hudl da la falta sacada por Bassele unos 20 s después).",
        "minuto": "82'10\" (táctica 84:58)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWQ2MGMxM2M2M2IxNWM5Y2EzN2MyOWI=",
          "seg": 5102
        },
        "jugador": "Fati Joao",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j08-antequera-def-5102.mp4"
      },
      {
        "clip": "of-c14",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 6,
        "nota": "T2 min 83. Min 83 (82:44 TV): Agüero (14) derriba a Cestero (6) en el carril derecho, unos 5 m dentro del campo del Castilla, tras la recuperación de Fortea y Adrián Pérez. Cestero se queda en el suelo, el saque no entra en las imágenes (Hudl lo da en corto de Fortuny con pase atrás de Fortea).",
        "minuto": "82'42\" (táctica 85:30)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWQ2MGMxM2M2M2IxNWM5Y2EzN2MyOWI=",
          "seg": 5134
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j08-antequera-of-5134.mp4"
      },
      {
        "clip": "of-c15",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "derecha",
        "distancia": "media",
        "entre": 6,
        "nota": "T2 min 84. Min 84 (83:38): Julio Martínez (3) derriba a Adrián Pérez (39) pegado a la banda derecha, a la altura del borde del área, tras pase de Fortuny. El árbitro parece amonestar a Julio Martínez y Fortea coloca el balón para sacar, pero el saque no se llega a ver.",
        "minuto": "83'37\" (táctica 86:25)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWQ2MGMxM2M2M2IxNWM5Y2EzN2MyOWI=",
          "seg": 5189
        },
        "jugador": "Adrián Pérez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j08-antequera-of-5189.mp4"
      },
      {
        "clip": "def-c09",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 3,
        "nota": "T2 min 90. Min 90 (TV 89:43): Cestero derriba a Destiny, que conducía por la banda izquierda del Antequera, a pocos metros de la línea de medio campo en campo del Antequera. El saque no entra en las imágenes, Hudl lo da como falta en corto de Aspra a Quintana para seguir jugando (entre contado en táctica s_06 abajo, uno casi a la altura del balón no contado).",
        "minuto": "89'41\" (táctica 92:30)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWQ2MGMxM2M2M2IxNWM5Y2EzN2MyOWI=",
          "seg": 5553
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j08-antequera-def-5553.mp4"
      },
      {
        "clip": "of-c16",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 8,
        "nota": "T2 min 92. Min 92 (91:57, añadido): Agüero (14) entra a Fortea (2) pegado a la banda derecha, unos 15 m pasada la divisoria, y Fortea acaba fuera del campo junto al banquillo del Antequera. Martínez (16) recoge el balón para sacar, pero el saque no se llega a ver.",
        "minuto": "90+1'56\" (táctica 94:49)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWQ2MGMxM2M2M2IxNWM5Y2EzN2MyOWI=",
          "seg": 5688
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j08-antequera-of-5688.mp4"
      },
      {
        "clip": "def-c10",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 6,
        "nota": "T2 min 93. Min 93 (TV 92:34): Fortuny derriba a Agüero junto a la banda izquierda del Antequera, en su propio campo a unos 30 m de su línea de fondo. Se saca rápido y en corto (Julio Martínez para Quintana, que conduce y lanza en largo) para seguir jugando.",
        "minuto": "90+2'33\" (táctica 95:26)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWQ2MGMxM2M2M2IxNWM5Y2EzN2MyOWI=",
          "seg": 5725
        },
        "jugador": "Pol Fortuny",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j08-antequera-def-5725.mp4"
      },
      {
        "clip": "def-c11",
        "lado": "defensivo",
        "zona": "campo rival",
        "carril": "derecha",
        "distancia": "media",
        "entre": 5,
        "nota": "T2 min 93. Min 93 (TV 92:55): Cestero derriba a Raúl Luque a unos 30 m de la portería del Castilla, a la altura de la prolongación del lateral derecho del área (atacando el Antequera). El Antequera la prepara para colgarla al área (es la falta lateral abp-def-07), entre contado en táctica s_03 abajo con otros dos defensores casi a la altura del balón no contados.",
        "minuto": "90+2'54\" (táctica 95:48)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWQ2MGMxM2M2M2IxNWM5Y2EzN2MyOWI=",
          "seg": 5746
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j08-antequera-def-5746.mp4"
      },
      {
        "clip": "of-c17",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 8,
        "nota": "T2 min 95. Min 95 (94:37, añadido): Agüero (14) derriba a Fortea (2) en un balón dividido tras un saque de puerta de Alcover, en el carril derecho, unos metros por detrás de la divisoria en campo propio, y ve la amarilla. Fortea se queda en el suelo junto al banquillo y el saque no se llega a ver.",
        "minuto": "90+4'37\" (táctica 97:35)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWQ2MGMxM2M2M2IxNWM5Y2EzN2MyOWI=",
          "seg": 5849
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j08-antequera-of-5849.mp4"
      }
    ]
  },
  {
    "jornada": "J9",
    "rival": "Algeciras CF",
    "local": false,
    "fecha": "2026-10-25",
    "resultado": "2-0",
    "clips": "Hudl · Castilla · «2026-10-25 Algeciras - Real Madrid Castilla 2 - 0» (timeline de Sportscode) y la cámara táctica J 09 - ALGECIRAS - CASTILLA.mov",
    "notas": [
      "Sale del timeline de Sportscode subido a Hudl —minuto, quién la hace, sobre quién y la tarjeta— y cada falta se mira después en la retransmisión y en la cámara táctica del club: zona, carril, distancia, defensores y la nota salen de la imagen.",
      "El campo se cuenta siempre hacia la portería que ataca quien saca la falta."
    ],
    "id": "j09-algeciras",
    "faltas": [
      {
        "clip": "of-c01",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 11,
        "nota": "T1 min 2. Diego Iglesias (19) derriba a Aguado en la banda izquierda a la altura del borde del área propia del Castilla (min 2, 1:09). Al final del corte aún no se ha sacado, con todo el Algeciras por delante del balón.",
        "minuto": "1'07\" (táctica 1:10)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWRmYWZjMmMzNTUxMDQ1MTVkZGE5NjM=",
          "seg": 65
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j09-algeciras-of-65.mp4"
      },
      {
        "clip": "def-c01",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 4,
        "nota": "T1 min 4. Leiva entra a Paris Adot (22) por la derecha del ataque del Algeciras, recién pasado el medio campo (min 4, 3:57), y ve amarilla. El árbitro deja seguir un instante y luego para el juego, el corte acaba sin que se saque.",
        "minuto": "3'56\" (táctica 3:59)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWRmYWZjMmMzNTUxMDQ1MTVkZGE5NjM=",
          "seg": 234
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j09-algeciras-def-234.mp4"
      },
      {
        "clip": "def-c02",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 7,
        "nota": "T1 min 5. Martínez (16) derriba a Martínez (18) del Algeciras por la derecha del ataque rival, unos 10 m dentro del campo del Castilla (min 5, 4:44). Se saca rápido hacia la banda derecha y Diego Iglesias acaba centrando (según Hudl).",
        "minuto": "4'42\" (táctica 4:45)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWRmYWZjMmMzNTUxMDQ1MTVkZGE5NjM=",
          "seg": 280
        },
        "jugador": "Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j09-algeciras-def-280.mp4"
      },
      {
        "clip": "of-c02",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "derecha",
        "distancia": "media",
        "entre": 8,
        "nota": "T1 min 15. José Carlos Márquez (3) derriba a Yáñez cuando conducía por la derecha en campo del Algeciras, unos 20 m fuera del área (min 15, 14:37). Yáñez queda en el suelo y el corte acaba sin que se saque.",
        "minuto": "14'35\" (táctica 14:38)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWRmYWZjMmMzNTUxMDQ1MTVkZGE5NjM=",
          "seg": 873
        },
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j09-algeciras-of-873.mp4"
      },
      {
        "clip": "of-c03",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 6,
        "nota": "T1 min 17. Carmona (2) derriba a Ciria por el carril izquierdo a pocos metros del medio campo, en campo propio del Castilla (min 17, 16:25), y ve amarilla. Ciria queda en el suelo y el corte acaba sin que se saque.",
        "minuto": "16'22\" (táctica 16:26)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWRmYWZjMmMzNTUxMDQ1MTVkZGE5NjM=",
          "seg": 980
        },
        "jugador": "Alexis Ciria",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j09-algeciras-of-980.mp4"
      },
      {
        "clip": "of-c04",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 9,
        "nota": "T1 min 19. Carmona derriba a Leiva en la banda izquierda nada más pasar la línea de medio campo (min 19). Cestero la saca en corto y el Castilla sigue jugando sin peligro.",
        "minuto": "18'54\" (táctica 18:57)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWRmYWZjMmMzNTUxMDQ1MTVkZGE5NjM=",
          "seg": 1132
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j09-algeciras-of-1132.mp4"
      },
      {
        "clip": "of-c05",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "derecha",
        "distancia": "media",
        "entre": 8,
        "nota": "T1 min 23. Martínez (18) entra con falta a Fortea en la banda derecha, unos metros por fuera del área del Algeciras (min 23). Fortea se queda sentado dolorido y el saque no llega a verse en los cortes.",
        "minuto": "22'55\" (táctica 22:59)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWRmYWZjMmMzNTUxMDQ1MTVkZGE5NjM=",
          "seg": 1373
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j09-algeciras-of-1373.mp4"
      },
      {
        "clip": "of-c06",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 8,
        "nota": "T1 min 29. Martínez (18) vuelve a derribar a Fortea pegado a la banda derecha, unos metros dentro del campo del Castilla (min 29). Fortea la saca en corto para Mario Rivas y el Castilla reinicia hacia atrás.",
        "minuto": "28'04\" (táctica 28:07)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWRmYWZjMmMzNTUxMDQ1MTVkZGE5NjM=",
          "seg": 1682
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j09-algeciras-of-1682.mp4"
      },
      {
        "clip": "of-c07",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 7,
        "nota": "T1 min 32. Iván Turrillo derriba a Leiva en el carril izquierdo, en campo propio a unos 15 m de la línea de medio campo (min 32). Leiva se queda en el suelo dolorido y el saque no llega a verse en los cortes.",
        "minuto": "31'25\" (táctica 31:28)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWRmYWZjMmMzNTUxMDQ1MTVkZGE5NjM=",
          "seg": 1883
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j09-algeciras-of-1883.mp4"
      },
      {
        "clip": "of-c08",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "derecha",
        "distancia": "media",
        "entre": 8,
        "nota": "T1 min 40. Iván Turrillo derriba a Fortea en el carril derecho, unos metros por fuera del pico derecho del área del Algeciras (TV 39:23, min 40). A +16 s de la táctica aún no se ha sacado, así que el saque no se ve en los cortes (en la táctica se cuentan los 11 del Algeciras: portero y 7 más por delante del balón, sin contar a Turrillo, que está a su altura).",
        "minuto": "39'21\" (táctica 38:47)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWRmYWZjMmMzNTUxMDQ1MTVkZGE5NjM=",
          "seg": 2359
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j09-algeciras-of-2359.mp4"
      },
      {
        "clip": "of-c09",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 9,
        "nota": "T2 min 48. Min 48 (47:24): Juanma García (7) derriba a Ciria (17) por la izquierda unos metros dentro del campo del Algeciras, ~38 m de la portería. Ventaja breve con Cestero con el balón y el árbitro para el juego para sacar amarilla a Juanma García.",
        "minuto": "47'23\" (táctica 51:03)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWRmYWZjMmMzNTUxMDQ1MTVkZGE5NjM=",
          "seg": 2910
        },
        "jugador": "Alexis Ciria",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j09-algeciras-of-2910.mp4"
      },
      {
        "clip": "def-c03",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 5,
        "nota": "T2 min 50. Min 50 (49:44): Aguado (3) derriba a Paris Adot (22) por el carril derecho del Algeciras, pocos metros dentro del campo del Castilla. La saca Carmona en largo hacia la banda derecha, Diego Iglesias entra en el área y remata y para Navarro.",
        "minuto": "49'43\" (táctica 53:23)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWRmYWZjMmMzNTUxMDQ1MTVkZGE5NjM=",
          "seg": 3050
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j09-algeciras-def-3050.mp4"
      },
      {
        "clip": "of-c10",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 9,
        "nota": "T2 min 53. Min 53 (52:55): tras un córner del Algeciras, Raúl Rubio (9) entra por detrás a Fati Joao (23) cuando sacaba el balón por la izquierda a la altura del borde del área propia. No se ve pitar la falta: Rubio sigue con el balón hacia la línea de fondo, Joao protesta y la jugada acaba en lo que parece un saque de puerta de Navarro.",
        "minuto": "52'52\" (táctica 56:33)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWRmYWZjMmMzNTUxMDQ1MTVkZGE5NjM=",
          "seg": 3239
        },
        "jugador": "Fati Joao",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j09-algeciras-of-3239.mp4"
      },
      {
        "clip": "of-c11",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "izquierda",
        "distancia": "media",
        "entre": null,
        "nota": "T2 min 57. Min 57 (56:59): tras un saque de banda de Aguado, Aleix Coch (4) derriba a Carvajal (19) pegado a la banda izquierda, a unos 30 m de la portería del Algeciras, y el árbitro la pita. En la táctica la jugada queda muy lejos y pequeña y no se distinguen todos los jugadores del Algeciras.",
        "minuto": "56'57\" (táctica 60:38)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWRmYWZjMmMzNTUxMDQ1MTVkZGE5NjM=",
          "seg": 3484
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j09-algeciras-of-3484.mp4"
      },
      {
        "clip": "def-c04",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": null,
        "nota": "T2 min 62. Min 62 (61:14): tras un centro de Aguado, Roberto Martín (20) derriba a Ramón (21) en la presión junto a la media luna del área del Algeciras, a unos 20 m de su portería. Falta defensiva para el Algeciras que corta el ataque del Castilla. En la táctica no se ve al portero Navarro (fuera de imagen), por eso entre va con ?.",
        "minuto": "61'12\" (táctica 64:52)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWRmYWZjMmMzNTUxMDQ1MTVkZGE5NjM=",
          "seg": 3739
        },
        "jugador": "Roberto Martín",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j09-algeciras-def-3739.mp4"
      },
      {
        "clip": "def-c05",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 7,
        "nota": "T2 min 67. Min 67 (66:12): tras la salida de Iván Moreno y pase de Coch, Yáñez (7) derriba a Tomás Sánchez (11) pegado a la banda izquierda del Algeciras, en su propio campo a unos 30 m de su portería. Falta en la presión alta del Castilla. En las imágenes no se llega a ver el saque.",
        "minuto": "66'10\" (táctica 69:51)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWRmYWZjMmMzNTUxMDQ1MTVkZGE5NjM=",
          "seg": 4037
        },
        "jugador": "Daniel Yáñez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j09-algeciras-def-4037.mp4"
      },
      {
        "clip": "of-c12",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 6,
        "nota": "T2 min 68. Tras un saque de banda de Aguado, Carmona derriba a Rachad junto a la banda izquierda en campo del Algeciras (TV 67:36, unos 35-40 m de la portería). Según Hudl la saca Ciria en corto para Joao, que conduce y pierde el balón.",
        "minuto": "67'33\" (táctica 71:14)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWRmYWZjMmMzNTUxMDQ1MTVkZGE5NjM=",
          "seg": 4120
        },
        "jugador": "Rachad Fettal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j09-algeciras-of-4120.mp4"
      },
      {
        "clip": "of-c13",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "izquierda",
        "distancia": "media",
        "entre": null,
        "nota": "T2 min 69. Diego Iglesias derriba a Leiva por detrás junto a la banda izquierda, fuera del área y cerca de la línea de fondo (TV 68:29), y ve la amarilla. En la táctica la falta es casi a la altura del área y varios defensores quedan en la misma línea que el balón, así que no se pueden contar los «entre» con seguridad.",
        "minuto": "68'27\" (táctica 72:08)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWRmYWZjMmMzNTUxMDQ1MTVkZGE5NjM=",
          "seg": 4174
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j09-algeciras-of-4174.mp4"
      },
      {
        "clip": "of-c14",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 10,
        "nota": "T2 min 76. Avilés, que conducía tras un balón largo, choca con Leiva y lo derriba a la altura del área del Castilla por la izquierda, fuera del área (TV 75:27). Falta defensiva para el Castilla en su propio campo, con todo el Algeciras por delante del balón salvo el infractor.",
        "minuto": "75'24\" (táctica 78:04)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWRmYWZjMmMzNTUxMDQ1MTVkZGE5NjM=",
          "seg": 4591
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j09-algeciras-of-4591.mp4"
      },
      {
        "clip": "def-c06",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 9,
        "nota": "T2 min 76. Tras un saque largo de Navarro, Rachad derriba a Carmona en la disputa del balón dividido, junto al círculo central en campo del Algeciras (TV 75:57). Según Hudl la saca Aleix Coch unos 20 s después.",
        "minuto": "75'56\" (táctica 78:36)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWRmYWZjMmMzNTUxMDQ1MTVkZGE5NjM=",
          "seg": 4623
        },
        "jugador": "Rachad Fettal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j09-algeciras-def-4623.mp4"
      },
      {
        "clip": "def-c07",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 9,
        "nota": "T2 min 79. Rachad derriba a Carmona en la conducción junto al círculo central, sobre la línea de medio campo, y ve la amarilla (min 79). Carmona se queda en el suelo y el saque no llega a verse en el corte.",
        "minuto": "78'25\" (táctica 81:05)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWRmYWZjMmMzNTUxMDQ1MTVkZGE5NjM=",
          "seg": 4772
        },
        "jugador": "Rachad Fettal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j09-algeciras-def-4772.mp4"
      },
      {
        "clip": "of-c15",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 10,
        "nota": "T2 min 81. Falta en ataque de Carmona sobre Fati Joao en un córner del Algeciras, en la línea del área pequeña del Castilla (min 81). La saca Navarro en corto desde dentro del área y el Castilla sale jugando desde atrás (en el instante sólo un jugador del Algeciras estaba más cerca de la línea de fondo que el balón).",
        "minuto": "80'46\" (táctica 83:26)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWRmYWZjMmMzNTUxMDQ1MTVkZGE5NjM=",
          "seg": 4913
        },
        "jugador": "Fati Joao",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j09-algeciras-of-4913.mp4"
      },
      {
        "clip": "def-c08",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 9,
        "nota": "T2 min 92. Fortea derriba a Ramón junto a la banda, a la altura del área del Algeciras, cuando éste le encaraba (min 92). El saque no se ve en el corte. En el recuento hay un jugador del Castilla prácticamente a la misma altura que el balón que no se ha contado.",
        "minuto": "90+1'36\" (táctica 94:17)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWRmYWZjMmMzNTUxMDQ1MTVkZGE5NjM=",
          "seg": 5563
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j09-algeciras-def-5563.mp4"
      },
      {
        "clip": "of-c16",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": null,
        "nota": "T2 min 93. Raúl Rubio derriba a Fati Joao en un duelo aéreo tras un saque largo del portero del Algeciras, junto al círculo central y apenas en campo del Castilla (min 93). Fati queda en el suelo y el saque no se ve en el corte. En la táctica se ven 9 de campo del Algeciras por delante del balón, pero el portero queda fuera de imagen.",
        "minuto": "90+2'08\" (táctica 94:48)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWRmYWZjMmMzNTUxMDQ1MTVkZGE5NjM=",
          "seg": 5595
        },
        "jugador": "Fati Joao",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j09-algeciras-of-5595.mp4"
      }
    ]
  },
  {
    "jornada": "J10",
    "rival": "FC Cartagena",
    "local": true,
    "fecha": "2026-10-31",
    "resultado": "2-0",
    "clips": "Hudl · Castilla · «2026-10-31 Real Madrid Castilla - Cartagena 2 - 0» (timeline de Sportscode) y la cámara táctica J 10 - CASTILLA - CARTAGENA.mov",
    "notas": [
      "Sale del timeline de Sportscode subido a Hudl —minuto, quién la hace, sobre quién y la tarjeta— y cada falta se mira después en la retransmisión y en la cámara táctica del club: zona, carril, distancia, defensores y la nota salen de la imagen.",
      "El campo se cuenta siempre hacia la portería que ataca quien saca la falta."
    ],
    "id": "j10-cartagena",
    "faltas": [
      {
        "clip": "of-c01",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 11,
        "nota": "T1 min 3. Minuto 3, Ibán Ribeiro derriba a Fortea junto a la banda derecha a la altura del medio campo tras una recuperación del Castilla. Joan la saca en corto para seguir la posesión, con todo el FC Cartagena por delante del balón.",
        "minuto": "2'54\" (táctica 3:02)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWU3NjZkMzIxMTJiZjUwOTE1YWU5MDI=",
          "seg": 172
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j10-cartagena-of-172.mp4"
      },
      {
        "clip": "of-c02",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 5,
        "nota": "T1 min 8. Minuto 8, Baz derriba a Carvajal pegado a la banda derecha unos 20 m dentro del campo del FC Cartagena (Hudl la daba en medio campo). El Castilla coloca el balón para sacarla junto a la banda y el saque no llega a verse en las imágenes.",
        "minuto": "7'20\" (táctica 7:28)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWU3NjZkMzIxMTJiZjUwOTE1YWU5MDI=",
          "seg": 438
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j10-cartagena-of-438.mp4"
      },
      {
        "clip": "of-c03",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 8,
        "nota": "T1 min 11. Minuto 11, Nacho Martínez derriba a Cestero en el carril izquierdo justo antes de la línea de medio campo, en una pérdida del FC Cartagena. Se saca rápido y en corto (Leiva y Cestero) para seguir la posesión por la izquierda.",
        "minuto": "10'26\" (táctica 10:34)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWU3NjZkMzIxMTJiZjUwOTE1YWU5MDI=",
          "seg": 624
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j10-cartagena-of-624.mp4"
      },
      {
        "clip": "of-c04",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 7,
        "nota": "T1 min 11. Minuto 11, Adrián Corral derriba a Fortea pegado a la banda derecha sobre la línea de medio campo y el juego se para unos segundos con Fortea en el suelo. El Castilla la saca en corto y circula hacia la izquierda (Hudl anota justo después el 1-0 de Fortuny, que no llega a verse en estas imágenes).",
        "minuto": "10'57\" (táctica 11:04)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWU3NjZkMzIxMTJiZjUwOTE1YWU5MDI=",
          "seg": 655
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j10-cartagena-of-655.mp4"
      },
      {
        "clip": "def-c01",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 9,
        "nota": "T1 min 17. Carvajal derriba a Baz en la línea de medio campo, a media distancia de la banda de los banquillos (reloj 16:06). Jules la saca en corto y Rubén Serrano la devuelve al portero García, sin peligro.",
        "minuto": "16'03\" (táctica 16:11)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWU3NjZkMzIxMTJiZjUwOTE1YWU5MDI=",
          "seg": 961
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j10-cartagena-def-961.mp4"
      },
      {
        "clip": "of-c05",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 10,
        "nota": "T1 min 22. Minuto 22, Nacho Martínez derriba a Ciria junto a la banda izquierda en campo propio, entre el área del Castilla y el medio campo, cuando salía con el balón tras una recuperación. Aguado la saca en corto hacia Joan para reiniciar la salida.",
        "minuto": "21'54\" (táctica 22:01)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWU3NjZkMzIxMTJiZjUwOTE1YWU5MDI=",
          "seg": 1312
        },
        "jugador": "Alexis Ciria",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j10-cartagena-of-1312.mp4"
      },
      {
        "clip": "def-c02",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 6,
        "nota": "T1 min 25. Sin TV (sólo táctica y ficha): Aguado derriba a Marcos Moreno tras la pérdida de Fortuny, unos 10 m dentro del campo del Cartagena pegado a su banda derecha. Se pone el balón para sacar en corto, sin peligro (Navarro fuera de plano en su portería, contado).",
        "minuto": "24'53\" (táctica 25:01)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWU3NjZkMzIxMTJiZjUwOTE1YWU5MDI=",
          "seg": 1491
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j10-cartagena-def-1491.mp4"
      },
      {
        "clip": "def-c03",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 7,
        "nota": "T1 min 26. Ciria derriba a Rubén Serrano cuando conducía, unos 7 m dentro de nuestro campo por el carril derecho del Cartagena (reloj 25:28). El Cartagena se prepara para sacar en corto, sin peligro inmediato.",
        "minuto": "25'25\" (táctica 25:32)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWU3NjZkMzIxMTJiZjUwOTE1YWU5MDI=",
          "seg": 1523
        },
        "jugador": "Alexis Ciria",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j10-cartagena-def-1523.mp4"
      },
      {
        "clip": "def-c04",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 5,
        "nota": "T1 min 28. Tras el saque de puerta de García, Óscar Naasei entra en plancha a Ibán Ribeiro a unos 35 m de la portería del Cartagena, pegado a su banda derecha (reloj 27:10). Presión alta del Castilla cortada con falta, el Cartagena reanuda en corto desde su campo.",
        "minuto": "27'08\" (táctica 27:16)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWU3NjZkMzIxMTJiZjUwOTE1YWU5MDI=",
          "seg": 1626
        },
        "jugador": "Oscar Naasei",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j10-cartagena-def-1626.mp4"
      },
      {
        "clip": "of-c06",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 10,
        "nota": "T1 min 30. Sin imágenes de TV, sólo táctica y ficha. Tras un remate del FC Cartagena bloqueado por Roberto, Ribeiro comete falta sobre Aguado dentro del área del Castilla, que queda en el suelo junto al área pequeña y el juego se para con todo el Cartagena por delante salvo el infractor (el saque no se ve, el dron gira hacia el corrillo junto a la portería).",
        "minuto": "29'53\" (táctica 30:06)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWU3NjZkMzIxMTJiZjUwOTE1YWU5MDI=",
          "seg": 1791
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j10-cartagena-of-1791.mp4"
      },
      {
        "clip": "def-c05",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": null,
        "nota": "T1 min 36. Ciria encara por nuestra derecha y el árbitro le pita mano dentro del área del Cartagena, junto a la línea de fondo por su lado izquierdo (reloj 35:44, en la táctica nueva hacia s_01 abajo). Por delante del balón hacia su línea de fondo sólo están el portero García y el defensor que le cerraba por dentro (otros dos quedan a su altura y no se cuentan), y el Cartagena saca desde su área. Revisión final: el agente contó 2 aplicando la regla de falta lateral junto al área, pero la mano es junto a la línea de fondo del Cartagena (el equipo que saca) y entonces casi todo el Castilla queda entre el balón y su portería  no se ve a los 11, así que va como ?.",
        "minuto": "35'43\" (táctica 35:03)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWU3NjZkMzIxMTJiZjUwOTE1YWU5MDI=",
          "seg": 2141
        },
        "jugador": "Alexis Ciria",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j10-cartagena-def-2141.mp4"
      },
      {
        "clip": "def-c06",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 4,
        "nota": "T1 min 37. Tras un saque de banda de Fortea cerca del medio campo, Fortuny derriba a Baz junto a la banda de los banquillos, unos metros dentro de nuestro campo (min 37, en la táctica nueva hacia s_03 arriba, con Baz en el suelo). Con el Castilla volcado hacia el saque sólo quedan por detrás del balón Navarro y tres compañeros, y el Cartagena reanuda en corto.",
        "minuto": "36'42\" (táctica 36:02)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWU3NjZkMzIxMTJiZjUwOTE1YWU5MDI=",
          "seg": 2200
        },
        "jugador": "Pol Fortuny",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j10-cartagena-def-2200.mp4"
      },
      {
        "clip": "of-c07",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 4,
        "nota": "T1 min 38. Tras despejar el Castilla la falta colgada al área, Dacosta derriba a Ciria en la salida a la altura de la media luna, algo escorado a la derecha (37:44, en la táctica nueva hacia s_02 abajo), y ve amarilla. El Cartagena sólo tenía al portero y tres jugadores entre el balón y su portería (uno más en la otra banda a la misma altura, sin contar), Ciria se queda en el suelo, entran las asistencias y el Castilla reanuda en corto hacia Navarro.",
        "minuto": "37'41\" (táctica 37:01)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWU3NjZkMzIxMTJiZjUwOTE1YWU5MDI=",
          "seg": 2259
        },
        "jugador": "Alexis Ciria",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j10-cartagena-of-2259.mp4"
      },
      {
        "clip": "def-c07",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 6,
        "nota": "T1 min 47. Leiva encara en la esquina del área del Cartagena y derriba a Nacho Martínez al pelear el balón (min 47, añadido de la 1ª parte, la falta se ve en la táctica hacia s_01, unos 6 s antes de lo esperado). La saca el portero García en largo desde el pico del área y el Castilla queda bien colocado (Leiva, a la altura del balón, no se cuenta).",
        "minuto": "45+1'55\" (táctica 46:15)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWU3NjZkMzIxMTJiZjUwOTE1YWU5MDI=",
          "seg": 2813
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j10-cartagena-def-2813.mp4"
      },
      {
        "clip": "of-c08",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "izquierda",
        "distancia": "media",
        "entre": null,
        "nota": "T2 min 47. Tras sacar de banda Aguado en la izquierda, Jurado le derriba cerca de la línea de fondo, entre la banda y el lateral del área (46:07), y ve amarilla. Falta lateral junto al área con el Cartagena amontonado en su área, en la táctica los jugadores salen muy pequeños y pegados a la línea de fondo y no se distingue cuáles están más cerca de ella que el balón.",
        "minuto": "46'05\" (táctica 51:19)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWU3NjZkMzIxMTJiZjUwOTE1YWU5MDI=",
          "seg": 3073
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j10-cartagena-of-3073.mp4"
      },
      {
        "clip": "of-c09",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 5,
        "nota": "T2 min 51. Tras un saque largo de García, Nacho Martínez derriba a Cestero junto a la banda izquierda, en la línea de medio campo del lado del Castilla (50:12). El Cartagena tenía a cinco por detrás del balón (portero y cuatro en su campo) y el Castilla saca rápido en corto junto a la banda.",
        "minuto": "50'11\" (táctica 55:24)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWU3NjZkMzIxMTJiZjUwOTE1YWU5MDI=",
          "seg": 3319
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j10-cartagena-of-3319.mp4"
      },
      {
        "clip": "of-c10",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 9,
        "nota": "T2 min 54. En la salida desde atrás tras saque de puerta, Joan filtra para Carvajal y Baz le derriba por detrás unos metros dentro del campo del Castilla, algo escorado a la derecha (53:57). Con nueve del Cartagena por delante del balón, Joan saca la falta y el Castilla sigue jugando en corto con Óscar.",
        "minuto": "53'56\" (táctica 59:09)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWU3NjZkMzIxMTJiZjUwOTE1YWU5MDI=",
          "seg": 3544
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j10-cartagena-of-3544.mp4"
      },
      {
        "clip": "def-c08",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 10,
        "nota": "T2 min 55. Sin TV (tramo de Hudl roto): sólo táctica y ficha. Tras un saque de banda de Aguado, Carvajal comete falta sobre Rubén Serrano en un duelo aéreo pegado a la banda de los banquillos, unos metros dentro de nuestro campo, y ve la amarilla. Nueve del Castilla más Navarro por detrás del balón.",
        "minuto": "54'52\" (táctica 60:06)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWU3NjZkMzIxMTJiZjUwOTE1YWU5MDI=",
          "seg": 3600
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j10-cartagena-def-3600.mp4"
      },
      {
        "clip": "of-c11",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 11,
        "nota": "T2 min 63. Minuto 63, en un córner del FC Cartagena Rubén Serrano derriba a Joan Martínez junto al área pequeña del Castilla y el árbitro pita falta en ataque. El Castilla la saca en corto desde su área y sale jugando.",
        "minuto": "62'25\" (táctica 67:39)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWU3NjZkMzIxMTJiZjUwOTE1YWU5MDI=",
          "seg": 4053
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j10-cartagena-of-4053.mp4"
      },
      {
        "clip": "def-c09",
        "lado": "defensivo",
        "zona": "campo rival",
        "carril": "derecha",
        "distancia": "media",
        "entre": 8,
        "nota": "T2 min 65. Ciria frena a Marc Jurado junto a la banda de los banquillos, a unos 30 m de nuestra portería (min 65, falta pitada hacia 64:14 en la TV). Falta lateral para centrar con siete del Castilla más Navarro por detrás del balón y la línea montada en el borde del área.",
        "minuto": "64'13\" (táctica 69:26)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWU3NjZkMzIxMTJiZjUwOTE1YWU5MDI=",
          "seg": 4161
        },
        "jugador": "Alexis Ciria",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j10-cartagena-def-4161.mp4"
      },
      {
        "clip": "of-c12",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 5,
        "nota": "T2 min 66. Minuto 66, Baz derriba a Jesús Fortea justo fuera del área del Castilla por la derecha y ve la amarilla. En los 30 s de táctica aún no se saca (el árbitro está con la tarjeta).",
        "minuto": "65'33\" (táctica 70:47)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWU3NjZkMzIxMTJiZjUwOTE1YWU5MDI=",
          "seg": 4241
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j10-cartagena-of-4241.mp4"
      },
      {
        "clip": "def-c10",
        "lado": "defensivo",
        "zona": "campo rival",
        "carril": "centro",
        "distancia": "frontal",
        "entre": 1,
        "nota": "T2 min 69. Tras una pérdida de Naasei, Joan corta con falta la conducción de Marcos Moreno justo fuera del área, al lado del semicírculo y algo escorado a la derecha del Cartagena, y ve la amarilla (min 69, hacia 68:43 en la TV). Falta táctica con el Castilla desordenado: sólo Navarro por detrás del balón, Joan y otro compañero quedan a su altura.",
        "minuto": "68'41\" (táctica 73:55)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWU3NjZkMzIxMTJiZjUwOTE1YWU5MDI=",
          "seg": 4429
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j10-cartagena-def-4429.mp4"
      },
      {
        "clip": "def-c11",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 6,
        "nota": "T2 min 78. Hacia el 78' (TV 77:49) Roberto Martín derriba a Ibán Ribeiro tras un balón dividido junto a la banda del banquillo, justo en campo del FC Cartagena pegado a la línea medular. Ribeiro queda en el suelo y el juego sigue parado en las imágenes, no se ve el saque.",
        "minuto": "77'48\" (táctica 81:57)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWU3NjZkMzIxMTJiZjUwOTE1YWU5MDI=",
          "seg": 4976
        },
        "jugador": "Roberto Martín",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j10-cartagena-def-4976.mp4"
      },
      {
        "clip": "def-c12",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 7,
        "nota": "T2 min 85. En el 85' (TV 84:10) Martínez comete falta sobre Dani Perejón pegado a la banda, a la altura del área del FC Cartagena, tras una presión del Castilla en campo rival. De Blasis la saca en corto hacia Hyjek, que conduce y recibe enseguida otra falta (def-c13).",
        "minuto": "84'09\" (táctica 88:18)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWU3NjZkMzIxMTJiZjUwOTE1YWU5MDI=",
          "seg": 5357
        },
        "jugador": "Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j10-cartagena-def-5357.mp4"
      },
      {
        "clip": "def-c13",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 6,
        "nota": "T2 min 85. En el 85' (TV 84:24), segundos después de sacar la falta anterior, Roberto Martín corta con falta la conducción de Javier Hyjek en campo del FC Cartagena, a unos 15-20 m de la medular, y ve amarilla. El árbitro para el juego para la tarjeta, no se ve el saque.",
        "minuto": "84'24\" (táctica 88:34)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWU3NjZkMzIxMTJiZjUwOTE1YWU5MDI=",
          "seg": 5372
        },
        "jugador": "Roberto Martín",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j10-cartagena-def-5372.mp4"
      },
      {
        "clip": "of-c13",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "izquierda",
        "distancia": "media",
        "entre": 4,
        "nota": "T2 min 87. Minuto 87, Dani Perejón derriba a Diego Aguado cuando conducía por la izquierda a unos 28 m de la portería del FC Cartagena y ve la amarilla. Falta lateral para el Castilla con el balón ya colocado.",
        "minuto": "86'12\" (táctica 90:21)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWU3NjZkMzIxMTJiZjUwOTE1YWU5MDI=",
          "seg": 5480
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j10-cartagena-of-5480.mp4"
      },
      {
        "clip": "of-c14",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 7,
        "nota": "T2 min 89. Minuto 89 (reloj 88:23), Marcelo Dos Santos derriba a Pol Fortuny unos 15 m pasado el medio campo por el carril izquierdo. Fortuny la saca en corto para Cestero y el Castilla sigue con la posesión.",
        "minuto": "88'21\" (táctica 92:31)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWU3NjZkMzIxMTJiZjUwOTE1YWU5MDI=",
          "seg": 5609
        },
        "jugador": "Pol Fortuny",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j10-cartagena-of-5609.mp4"
      },
      {
        "clip": "of-c15",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 6,
        "nota": "T2 min 89. Minuto 89 (reloj 88:34), 12 s después de la anterior, mano de Dani Perejón junto a la banda izquierda en campo del FC Cartagena cuando Aguado se le iba. Falta lejana pegada a la banda para el Castilla, con el balón colocado junto a la línea (el saque no se llega a ver).",
        "minuto": "88'34\" (táctica 92:43)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWU3NjZkMzIxMTJiZjUwOTE1YWU5MDI=",
          "seg": 5622
        },
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j10-cartagena-of-5622.mp4"
      },
      {
        "clip": "def-c14",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 5,
        "nota": "T2 min 91. En el 91' (TV 90:34) Pol Fortuny corta con falta a Javier Hyjek, que arrancaba en conducción desde el círculo central, ya unos metros en campo del Castilla. El árbitro deja seguir un instante, para el juego y le enseña amarilla a Fortuny, no se ve el saque.",
        "minuto": "90+0'32\" (táctica 94:42)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWU3NjZkMzIxMTJiZjUwOTE1YWU5MDI=",
          "seg": 5740
        },
        "jugador": "Pol Fortuny",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j10-cartagena-def-5740.mp4"
      },
      {
        "clip": "def-c15",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 10,
        "nota": "T2 min 95. En el 95' (TV 94:17) Aguado, presionando arriba, derriba a Dani Perejón junto a la banda cerca del córner del FC Cartagena (unos 10-15 m de su línea de fondo). Todo el Castilla salvo Aguado queda por detrás del balón, el saque no se ve en las imágenes.",
        "minuto": "90+4'16\" (táctica 98:26)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWU3NjZkMzIxMTJiZjUwOTE1YWU5MDI=",
          "seg": 5964
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j10-cartagena-def-5964.mp4"
      }
    ]
  },
  {
    "jornada": "J11",
    "rival": "Hércules",
    "local": true,
    "fecha": "2026-11-08",
    "resultado": "2-2",
    "clips": "Hudl · Castilla · «2026-11-08 Real Madrid Castilla - Hércules 2 - 2» (timeline de Sportscode) y la cámara táctica J 11 - RM Castilla - Hercules CF.mov",
    "notas": [
      "Sale del timeline de Sportscode subido a Hudl —minuto, quién la hace, sobre quién y la tarjeta— y cada falta se mira después en la retransmisión y en la cámara táctica del club: zona, carril, distancia, defensores y la nota salen de la imagen.",
      "El campo se cuenta siempre hacia la portería que ataca quien saca la falta."
    ],
    "id": "j11-hercules",
    "faltas": [
      {
        "clip": "of-c01",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 6,
        "nota": "T1 min 2 (TV 01:24). Narro (22) derriba por detrás a Rober (20) en conducción unos metros dentro del campo del Castilla cerca de la banda cercana (izquierda del Castilla). El balón lo recoge Ciria (17) junto a la medular y el saque no se ve en las imágenes (Hudl dice Cestero). Táctica: La táctica casa (s_02 abajo): Rober cae junto a la banda izquierda un par de metros dentro de nuestro campo. Más cerca de su portería que el balón quedan Abad y 5 del Hércules (línea de 4 y un medio), con Narro y otro medio a la altura del balón y 3 por detrás.",
        "minuto": "1'22\" (táctica 1:32)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWYxZWNhYzJlMTM3ODdjNTQ0NGRkYWY=",
          "seg": 80
        },
        "jugador": "Roberto Martín",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j11-hercules-of-80.mp4"
      },
      {
        "clip": "of-c02",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 9,
        "nota": "T1 min 3 (TV ~02:34). Antoñín Cortés (17) carga a Joan (5) en un duelo aéreo dentro del círculo central en el lado del Castilla tras un saque largo del Hércules. Joan queda en el suelo y el Castilla saca en corto y juega atrás (Hudl: Óscar y pase atrás de Fortea). Táctica: Casa: el duelo aéreo Cortés-Joan es en el círculo central, justo en nuestro lado, y el balón suelto se va hacia nuestra banda derecha. Entre el balón y su portería quedan Abad y 8 del Hércules, Cortés en el balón y sólo uno por detrás en la banda izquierda.",
        "minuto": "2'30\" (táctica 2:40)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWYxZWNhYzJlMTM3ODdjNTQ0NGRkYWY=",
          "seg": 148
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j11-hercules-of-148.mp4"
      },
      {
        "clip": "def-c01",
        "lado": "defensivo",
        "zona": "campo rival",
        "carril": "derecha",
        "distancia": "media",
        "entre": 5,
        "nota": "TV 03:57. Cestero (6) derriba a Samu Vázquez (2) cerca de la banda cercana (derecha del Hércules) a unos 10-15 m del área del Castilla tras una pared con Narro. Juego parado y Samu en el suelo, no se ve el saque. Entre el balón y la portería se ven al menos Aguado (3), Óscar (21), Cestero y Mestre, pero no a todos con claridad. Táctica: Casa: Cestero y Samu caen junto a la banda izquierda del Castilla en nuestro campo, más cerca del medio campo de lo que parecía en la TV (unos 20-25 m del área, sigue siendo media). Por detrás del balón quedan Mestre, los dos centrales, el lateral derecho y Aguado pegado a la banda, con otro jugador del Castilla a la altura del balón.",
        "minuto": "3'54\" (táctica 4:04)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWYxZWNhYzJlMTM3ODdjNTQ0NGRkYWY=",
          "seg": 232
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j11-hercules-def-232.mp4"
      },
      {
        "clip": "def-c02",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 5,
        "nota": "TV ~19:02. Mano de Pol Fortuny (10) en el círculo central, en el lado del Hércules a pocos metros de la línea de medio campo. Fortuny, Sergio Martínez (16) y Cestero protestan al árbitro y Ciria (17) retiene el balón antes de entregarlo. No se ve el saque (según Hudl lo saca Fidalgo y el Hércules juega atrás). Táctica: Casa: la acción es justo encima del círculo central, unos metros en campo del Hércules, y después Ciria retiene el balón con el juego parado. Por detrás del balón sólo quedan la línea de 4 del Castilla, ya pasado el medio campo en nuestro lado, y Mestre.",
        "minuto": "18'59\" (táctica 19:09)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWYxZWNhYzJlMTM3ODdjNTQ0NGRkYWY=",
          "seg": 1137
        },
        "jugador": "Pol Fortuny",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j11-hercules-def-1137.mp4"
      },
      {
        "clip": "of-c03",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 6,
        "nota": "T1 min 21 (TV 20:40). Gismera (16) derriba a Martínez (16) al borde del círculo central ya en campo del Hércules y casi en el eje del campo (Hudl lo pone en la izquierda: la imagen dice centro). Se saca en corto (Hudl: Cestero) y el Castilla progresa por la derecha con Fortea y Carvajal. Táctica: Casa: Martínez cae a la izquierda del círculo central unos 10 m dentro del campo del Hércules (en el carril, entre centro e izquierda: se deja centro). Entre el balón y su portería quedan Abad y 5 del Hércules (línea de 4 y un medio), con Gismera en el balón, otro más a la misma altura en el lado derecho y 3 por detrás.",
        "minuto": "20'38\" (táctica 20:49)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWYxZWNhYzJlMTM3ODdjNTQ0NGRkYWY=",
          "seg": 1236
        },
        "jugador": "Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j11-hercules-of-1236.mp4"
      },
      {
        "clip": "def-c03",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": null,
        "nota": "TV 26:16. Tras un saque de banda de Samu Vázquez en campo del Hércules, Aguado (3) derriba a Narro (22) en el borde del área del Hércules, junto al vértice del lado cercano (carril dudoso entre derecha y centro). Ningún jugador del Castilla queda por detrás del balón, por eso entre es 11, y la saca el portero Carlos Abad. Táctica: Casa: tras el saque de banda en la banda izquierda del Castilla, el derribado queda en el suelo junto al vértice izquierdo del área del Hércules, fuera del área entre el área y la banda (derecha del Hércules). Uno o dos blancos están a la altura del balón o algo más cerca de la línea de fondo rival y el portero Mestre queda fuera del plano, por eso entre en ? (no parece 11, más bien 9-10).",
        "minuto": "26'12\" (táctica 26:22)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWYxZWNhYzJlMTM3ODdjNTQ0NGRkYWY=",
          "seg": 1570
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j11-hercules-def-1570.mp4"
      },
      {
        "clip": "def-c04",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": null,
        "nota": "TV 33:02. Óscar Naasei (21) entra por detrás a Narro (22) en el carril central del campo del Hércules, unos 30 m por delante de su portería y no en medio campo como dice la propuesta. Óscar protesta y el balón vuelve hacia la zona de Abad para sacar, no se ven todos los jugadores del Castilla. Táctica: no casa con la TV. No está en la ventana (1810-1881): todo el tramo es posesión del Castilla en campo del Hércules (ataque por la izquierda hasta su área y circulación en medio campo) y no se ve la salida del Hércules ni la entrada de Óscar a Narro con el juego parado. Sólo en 1880-1881 empieza el Hércules a tener el balón cerca del círculo central, así que la falta debe caer justo después del final de la ventana.",
        "minuto": "32'58\" (táctica 30:52)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWYxZWNhYzJlMTM3ODdjNTQ0NGRkYWY=",
          "seg": 1976
        },
        "jugador": "Oscar Naasei",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j11-hercules-def-1976.mp4"
      },
      {
        "clip": "def-c05",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": null,
        "nota": "TV 37:18. Córner del Castilla sacado por Aguado desde la izquierda y en el salto Joan Martínez (5) hace falta a Rentero (4) dentro del área del Hércules, junto al vértice lejano del área pequeña, y ambos caen. Falta en ataque que corta el córner, con muchos jugadores del Castilla dentro del área rival. Táctica: Córner de Aguado desde la esquina izquierda en 2107 y en 2108 salto en el área con dos jugadores al suelo junto al vértice lejano del área pequeña (2109-2110 Castilla protesta con los brazos en alto) como en la TV 37:18. El dron sólo enfoca la mitad del Hércules y no se ven el portero ni toda la zaga del Castilla.",
        "minuto": "37'15\" (táctica 35:08)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWYxZWNhYzJlMTM3ODdjNTQ0NGRkYWY=",
          "seg": 2233
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j11-hercules-def-2233.mp4"
      },
      {
        "clip": "of-c04",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": null,
        "nota": "T1 min 43 (TV ~42:49). Choque junto al círculo central en campo del Castilla tras el despeje de Óscar y el juego sigue unos segundos hasta que el árbitro pita hacia 42:56 entre protestas de Narro (22). La entrada de Gismera sobre Fortuny no se distingue en la imagen y el balón se coloca algo a la derecha del eje en campo propio (Hudl: saca Fortea en corto). Táctica: En 2440 hay un jugador del Hércules en el suelo en el círculo central del lado del Castilla tras el duelo aéreo (TV 42:49) y el juego sigue hasta el pitido hacia 2447 con un jugador del Hércules protestando (TV 42:56-57). La falta se saca en 2455 algo a la derecha del eje unos 15 m dentro de campo propio. La entrada de Gismera a Fortuny no se distingue y.",
        "minuto": "42'51\" (táctica 40:44)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWYxZWNhYzJlMTM3ODdjNTQ0NGRkYWY=",
          "seg": 2569
        },
        "jugador": "Pol Fortuny",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j11-hercules-of-2569.mp4"
      },
      {
        "clip": "of-c05",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": null,
        "nota": "T1 min 44 (TV 43:34). Fidalgo (18) entra a Rober (20) en la medular junto al círculo central cuando recibía de Cestero. El Castilla coloca el balón en su lado del círculo y saca rápido en corto (Hudl: Martínez) y la jugada se pierde a los pocos segundos. Táctica: Rober recibe en el círculo en 2481 (TV 43:31) y en 2482-2483 se enreda con Fidalgo sobre la línea de medio campo en el borde izquierdo del círculo y cae con un compañero protestando (TV 43:33-34). Con el Hércules bastante adelantado parecen quedar unos 6 de campo más el portero por delante del balón pero a este tamaño no se cuentan con seguridad (entre ?).",
        "minuto": "43'29\" (táctica 41:22)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWYxZWNhYzJlMTM3ODdjNTQ0NGRkYWY=",
          "seg": 2607
        },
        "jugador": "Roberto Martín",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j11-hercules-of-2607.mp4"
      },
      {
        "clip": "def-c06",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": null,
        "nota": "T1 (46:03 TV, añadido). Tras pase de Narro, Diego Aguado derriba a Soldevila junto al pico del área del Hércules por el lado cercano (unos 25 m de su portería). El árbitro da ventaja porque el Hércules sigue con el balón y a los 10 s (46:13) para el juego y amonesta a Aguado. No se ve el saque. Táctica: Casa: en 2634-2635 hay un choque junto al pico izquierdo del área del Hércules (arriba) con un jugador al suelo como la entrada de Aguado a Soldevila en la TV (46:03) y el Hércules sigue con el balón con ventaja hasta que el árbitro para y amonesta hacia 2644-2645 (46:13 en la TV). Casi todo el Castilla está por detrás del balón (unos 8-9 con el portero) pero a esta resolución no se puede contar con seguridad quién queda a la altura del balón: entre=?. Zona/carril/distancia confirmados.",
        "minuto": "45+1'06\" (táctica 43:59)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWYxZWNhYzJlMTM3ODdjNTQ0NGRkYWY=",
          "seg": 2764
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j11-hercules-def-2764.mp4"
      },
      {
        "clip": "of-c06",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "izquierda",
        "distancia": "media",
        "entre": null,
        "nota": "T1 min 49 (TV 48:29, añadido). Samu Vázquez (2) derriba a Cestero (6) justo fuera de la esquina del área del Hércules por la banda cercana (izquierda del Castilla) tras una pared con Ciria (17). Falta lateral junto al área con muchos defensores dentro pero sin poder contarlos todos en la TV y el saque no entra en las imágenes. Táctica: Casa: en 2779 el duelo de Cestero con Samu Vázquez justo fuera de la esquina izquierda del área del Hércules y en 2780 los dos en el suelo (TV 48:29-48:30). El balón queda a la altura de la línea del área por fuera del lateral izquierdo. Casi todo el Hércules está dentro del área (7-8 más el portero) pero hay dos o tres a la altura del balón y no se puede afirmar el número: entre=?. Zona/carril/distancia confirmados.",
        "minuto": "45+3'26\" (táctica 46:20)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWYxZWNhYzJlMTM3ODdjNTQ0NGRkYWY=",
          "seg": 2904
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j11-hercules-of-2904.mp4"
      },
      {
        "clip": "of-c07",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "derecha",
        "distancia": "media",
        "entre": null,
        "nota": "TV 47:54. Gismera (16) derriba a Cestero (6) en campo del Hércules a unos 35-40 m de la portería, entre el centro y la banda cercana (derecha del Castilla), Cestero protesta con los brazos abiertos y el árbitro para el juego. Primeros planos de Gismera y de Cestero (amarilla según Hudl, la tarjeta no se ve en las imágenes) y no se ve cómo se saca. Táctica: Casa con desfase ≈ −80: tras el pelotazo de Abad y la disputa en el medio campo (3094-3095) el Castilla avanza por el centro-derecha y en 3100-3101 hay un choque en un grupo de jugadores a unos 33-38 m de la portería del Hércules a la derecha del centro y el juego se para en 3102-3103. Bloque granate replegado pero a esta resolución no se distingue quién queda por delante del balón: entre=?. Zona carril y distancia confirmados.",
        "minuto": "47'53\" (táctica 51:44)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWYxZWNhYzJlMTM3ODdjNTQ0NGRkYWY=",
          "seg": 3178
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j11-hercules-of-3178.mp4"
      },
      {
        "clip": "of-c08",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 6,
        "nota": "TV 51:56. Carvajal (19) conduce tras la salida de Mestre y Cestero y Miki Bosch (24) lo zancadillea en campo propio del Castilla, unos 15 m antes del medio campo y algo a la derecha del centro (entre centro y derecha). El árbitro saca amarilla a Bosch (se ve a las 52:00-52:01) y no se ve el saque. Táctica: Casa con desfase ≈ −80: Carvajal cae en 3344-3345 unos 10 m dentro de nuestro campo a la derecha del centro tras la salida de Mestre (lo deja en el suelo en 3345-3347 como en la TV). Se ven los 10 de campo del Hércules: 5 más cerca de su portería que el balón más el portero (entre=6) y otros 2 casi a la altura del balón.",
        "minuto": "51'56\" (táctica 55:47)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWYxZWNhYzJlMTM3ODdjNTQ0NGRkYWY=",
          "seg": 3421
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j11-hercules-of-3421.mp4"
      },
      {
        "clip": "def-c07",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 4,
        "nota": "T2 (53:59 TV). Jorge Cestero entra a Fidalgo cuando conduce en campo del Hércules (unos 15 m por detrás del medio campo, lado cercano) y Fidalgo queda en el suelo. Es casi el límite con campo propio (Hudl lo pone en el tercio propio). No se ve el saque. Táctica: Casa con desfase ≈ −80: Fidalgo conduce por nuestra banda derecha (la izquierda del Hércules) y en 3466 Cestero le entra unos 10 m dentro del campo del Hércules y en 3467 Fidalgo está en el suelo. Por detrás del balón quedan 3 del Castilla (dos centrales en el medio campo y el lateral derecho) más Mestre (entre=4) con otro casi a la altura del balón. Zona carril y distancia confirmados.",
        "minuto": "53'57\" (táctica 57:48)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWYxZWNhYzJlMTM3ODdjNTQ0NGRkYWY=",
          "seg": 3542
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j11-hercules-def-3542.mp4"
      },
      {
        "clip": "def-c08",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 10,
        "nota": "T2 (55:21-55:23 TV). Saque largo de Mestre hacia Aguado y duelo aéreo con Samu Vázquez junto a la banda lejana unos 10 m dentro del campo del Hércules. Samu queda dolorido en el suelo y Aguado se interesa por él (Hudl lo pone en el tercio propio del Hércules pero la imagen lo sitúa cerca del medio campo). No se ve el saque. Táctica: Casa con desfase ≈ −78 (TV 55:22 ↔ 3552): Mestre saca en largo desde su área en 3547 y en 3551 llega el balón al duelo aéreo de Aguado con Samu Vázquez junto a la banda izquierda del Castilla unos 10 m dentro del campo del Hércules  en 3552 Samu ya está en el suelo y el juego se para. En ese instante todos los demás jugadores del Castilla están por detrás del balón (9 de campo más el portero) aunque el conteo es a baja resolución. Zona carril y distancia confirmados.",
        "minuto": "55'22\" (táctica 59:13)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWYxZWNhYzJlMTM3ODdjNTQ0NGRkYWY=",
          "seg": 3627
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j11-hercules-def-3627.mp4"
      },
      {
        "clip": "def-c09",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": null,
        "nota": "T2 (56:21 TV). Miki Bosch conduce y entra en campo del Castilla por el lado cercano y Ángel Carvajal le hace falta unos 12 m pasado el medio campo. El árbitro deja seguir y unos 5 s después (56:26) para el juego y señala la falta. No se ve el saque. Táctica: Casa con desfase ≈ −78 a −74 (TV 56:21 ↔ 3611 ±2): tras el parón de la falta anterior el Hércules reanuda y Bosch conduce por la derecha del Castilla (lado de la TV) hasta pasar el medio campo y el duelo con Carvajal se ve en 3609-3613 unos 10-12 m dentro del campo del Castilla. El árbitro deja seguir y la ventana acaba (3616) antes de que se pare el juego. Varios jugadores del Castilla están a la altura del balón y no se distingue quién queda por delante: entre=?.",
        "minuto": "56'20\" (táctica 60:12)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWYxZWNhYzJlMTM3ODdjNTQ0NGRkYWY=",
          "seg": 3685
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j11-hercules-def-3685.mp4"
      },
      {
        "clip": "of-c09",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 3,
        "nota": "TV 64:36. Tras un córner del Hércules el Castilla despeja y Roberto Martín (20) cae junto a la esquina del área propia por la banda lejana (izquierda del Castilla) en una disputa con Soldevila (10). El juego sigue unos segundos (el Hércules recupera) y en las imágenes no se ve el pitido ni el saque. Táctica: Casa con desfase ≈ −79 (TV 64:36 ↔ 4105): tras el despeje del córner Rober cae en 4104-4105 en la disputa con Soldevila unos metros fuera del área del Castilla por el carril izquierdo (algo metido hacia dentro, a ~8 m del centro). En ese instante sólo dos jugadores de campo del Hércules más su portero están por delante del balón (el resto se había quedado tras el córner y un jugador del Hércules estaba siendo atendido fuera del campo). El juego sigue y hacia 4114-4119 se para y el Castilla reanuda más arriba en su campo por la izquierda: no se ve con seguridad dónde se sacó.",
        "minuto": "64'34\" (táctica 68:26)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWYxZWNhYzJlMTM3ODdjNTQ0NGRkYWY=",
          "seg": 4179
        },
        "jugador": "Roberto Martín",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j11-hercules-of-4179.mp4"
      },
      {
        "clip": "def-c10",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 5,
        "nota": "T2 (66:02-66:03 TV). Tras un ataque del Castilla con remate de Fortea, el balón queda en la frontal del área del Hércules y Ángel Carvajal comete falta sobre David López en el semicírculo. Falta para el Hércules a unos 20 m de su propia portería y los jugadores del Castilla protestan. No se ve el saque. Táctica: Casa con desfase ≈ −79 (balón por encima del larguero tras el remate en 4186 ↔ TV 65:57 y falta en 4191 ↔ TV 66:02): el duelo de Carvajal con David López es en el borde del área del Hércules justo a la derecha de la medialuna (vista del Castilla). En ese instante 4 jugadores de campo del Castilla más Mestre están por detrás del balón y los otros 5 metidos en el área o a la altura de la jugada. Zona carril y distancia confirmados.",
        "minuto": "65'57\" (táctica 69:48)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWYxZWNhYzJlMTM3ODdjNTQ0NGRkYWY=",
          "seg": 4262
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j11-hercules-def-4262.mp4"
      },
      {
        "clip": "of-c10",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": null,
        "nota": "TV 70:14. Tras un centro del Hércules Joan Martínez (5) despeja en la frontal de su área y Alex Jiménez (11) le golpea, Joan queda en el suelo junto a la media luna y el árbitro pita falta. La saca Mestre desde su campo (según Hudl, +18 s). Táctica: Casa con desfase ≈ −80 (TV 70:14-70:15 ↔ 4443-4444): tras el centro del Hércules Joan despeja en la medialuna de nuestra área en 4442-4443 y en 4444 está en el suelo junto a la medialuna con el balón suelto en el área y el juego sigue hasta que se para. Casi todo el Hércules está por delante del balón pero 2-3 granates quedan a la altura de la jugada o algo por detrás (entre ≈ 8-9 contando a su portero) y a esta resolución no se puede fijar. Zona carril y distancia confirmados.",
        "minuto": "70'13\" (táctica 74:04)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWYxZWNhYzJlMTM3ODdjNTQ0NGRkYWY=",
          "seg": 4518
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j11-hercules-of-4518.mp4"
      },
      {
        "clip": "of-c11",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": null,
        "nota": "TV ~74:45. En las imágenes (sólo a_01-a_06, hasta 74:54) se ve un duelo de Fortea (2) con Javi Jiménez (23) en la banda cercana (derecha del Castilla) junto a su área, el balón sale y Javi Jiménez saca de banda para el Hércules. La mano de Andy Escudero que marca Hudl no se ve porque el tramo se corta justo tras el saque de banda, así que zona y distancia salen del dato de Hudl y del sitio de la jugada y el carril queda como ?. Táctica: Casa con desfase ≈ −74 (algo distinto del −78): duelo de Fortea con Javi Jiménez junto a nuestra banda derecha un poco por encima de la altura del área en 4714-4721 y Javi espera en la banda para sacar en 4722-4725 (TV 74:46-74:51). Tras el saque largo (4726) no se distingue la mano de Escudero pero desde 4730 Mestre va con el brazo en alto a colocar el balón en el borde central de su área mientras todos esperan en el centro de nuestro campo (4733-4741): la falta se saca desde ahí en largo y el carril es centro. Entre no se puede contar porque no se ve el instante de la mano.",
        "minuto": "74'52\" (táctica 78:44)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWYxZWNhYzJlMTM3ODdjNTQ0NGRkYWY=",
          "seg": 4797
        },
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j11-hercules-of-4797.mp4"
      },
      {
        "clip": "def-c11",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 4,
        "nota": "TV 75:53 (min 76). Cestero (6) derriba a Soldevila (10) junto a la banda lejana unos metros dentro del campo del Hércules, en el tercio medio y no en su tercio propio como proponía la csv. La TV corta a Cestero protestando y no se ve el saque. Táctica: Casa con desfase ≈ −81 (TV 75:53 ↔ 4780-4781): duelo de Cestero con Soldevila en 4780 por nuestra banda izquierda unos 10-12 m dentro del campo del Hércules y en 4781-4782 Soldevila en el suelo con varios blancos alrededor. Por detrás del balón quedan 2 del Castilla junto al medio campo y uno en el círculo central más Mestre (entre=4) con otro casi a la altura de la falta en el centro-derecha. Zona carril y distancia confirmados.",
        "minuto": "75'52\" (táctica 79:44)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWYxZWNhYzJlMTM3ODdjNTQ0NGRkYWY=",
          "seg": 4857
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j11-hercules-def-4857.mp4"
      },
      {
        "clip": "def-c12",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 9,
        "nota": "TV 82:31 (min 83). Cestero (6) hace falta a Alex Jiménez (11), que conducía junto al borde del círculo central en campo del Hércules, en el tercio medio y no en su campo propio como proponía la csv. Según Hudl la saca Fidalgo (18) y siguen jugando, en la TV sólo se ve a Cestero yéndose. Táctica: Casa con desfase −114 (TV 82:31 ↔ 5145): Cestero entra a Alex Jiménez a un par de metros por encima del círculo central ya en campo del Hércules y en 5145-5146 están los dos en el suelo. Entre el balón y la portería del Hércules hay 8 de campo (el más cercano casi a la altura del balón) más el portero y sólo 1 granate queda por detrás. Zona carril y distancia confirmados.",
        "minuto": "82'30\" (táctica 85:47)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWYxZWNhYzJlMTM3ODdjNTQ0NGRkYWY=",
          "seg": 5255
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j11-hercules-def-5255.mp4"
      },
      {
        "clip": "def-c13",
        "lado": "defensivo",
        "zona": "campo rival",
        "carril": "derecha",
        "distancia": "media",
        "entre": 6,
        "nota": "TV 83:49 (min 84). Óscar Naasei (21) derriba a Soldevila (10) junto a la esquina lejana del área del Castilla, algo más abierto que el pico del área. La barrera es de 3 (con un granate dentro), hay 6 blancos más en el área y Mestre, y Soldevila marca directo el 1-2 (TV ~85:00). Táctica: Casa con desfase −114/−115 (TV 83:49 ↔ 5222-5223): Soldevila conduce por fuera de nuestra área en el lado izquierdo de la imagen (derecha del Hércules) y Óscar le derriba en 5222-5223 a unos metros del borde del área dentro de la anchura del área pero fuera del área chica. En ese instante hay 5 blancos claramente más cerca de nuestra línea de fondo que el balón más Mestre (6) y un 7º casi a la misma altura por fuera. Zona carril y distancia confirmados (el balón queda 4-5 m fuera del área y abierto).",
        "minuto": "83'48\" (táctica 87:05)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWYxZWNhYzJlMTM3ODdjNTQ0NGRkYWY=",
          "seg": 5333
        },
        "jugador": "Oscar Naasei",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j11-hercules-def-5333.mp4"
      },
      {
        "clip": "def-c14",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": null,
        "nota": "TV 91:07 (min 92, +6). Falta del Castilla sobre un jugador del Hércules (Hudl: Leiva sobre Samu Vázquez, no se ve el dorsal) junto a la banda lejana, a la altura del área del Hércules. Un blanco protesta en primer plano y no se ve el saque. Táctica: Casa con desfase ≈ −114 (TV 91:06-91:07 ↔ 5660-5662): duelo pegado a la banda izquierda del dron (derecha del Hércules) a la altura del borde de su área y en 5661-5663 hay un jugador en el suelo junto a la línea. Muchos blancos están dentro o a la altura del área del Hércules y con el dron tan lejos no se puede contar quién queda entre balón y nuestra portería (entre ? aunque son la mayoría). Zona carril y distancia confirmados.",
        "minuto": "90+1'07\" (táctica 94:23)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWYxZWNhYzJlMTM3ODdjNTQ0NGRkYWY=",
          "seg": 5772
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j11-hercules-def-5772.mp4"
      }
    ]
  },
  {
    "jornada": "J12",
    "rival": "Gimnàstic Tarragona",
    "local": false,
    "fecha": "2026-11-13",
    "resultado": "0-1",
    "clips": "Hudl · Castilla · «2026-11-13 Gimnàstic Tarragona - Real Madrid Castilla 0 - 1» (timeline de Sportscode) y la cámara táctica J 12 - NASTIC - RM CASTILLA.mov",
    "notas": [
      "Sale del timeline de Sportscode subido a Hudl —minuto, quién la hace, sobre quién y la tarjeta— y cada falta se mira después en la retransmisión y en la cámara táctica del club: zona, carril, distancia, defensores y la nota salen de la imagen.",
      "El campo se cuenta siempre hacia la portería que ataca quien saca la falta."
    ],
    "id": "j12-gimnastic-tarragona",
    "faltas": [
      {
        "clip": "of-c01",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": null,
        "nota": "Sin TV (tramo de Hudl roto) y vista sólo en la táctica. Se ve a Fortea (2) jugar en largo por la derecha y un duelo junto a la banda derecha hacia el 297-300 y luego el juego se concentra cerca de la línea de medio campo en el centro-derecha donde parece pararse hacia el 309-320 pero no se reconoce con seguridad el instante de la falta de Francisco Gil (4) sobre Fortea. Se deja la propuesta de Hudl (medio campo derecha lejana) sin poder comprobarla y entre sin contar. (Táctica: no se encontró la jugada en la cámara táctica.)",
        "minuto": "4'59\" (táctica 5:08)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 297
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-of-297.mp4"
      },
      {
        "clip": "def-c01",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 4,
        "nota": "TV 8:46: tras perder el Castilla el balón en ataque Carvajal (19) derriba por detrás a un jugador del Gimnàstic (Valderrama según Hudl, dorsal no legible) en el centro a media distancia entre la línea de medio campo y el área del Gimnàstic y el árbitro pita y señala. En la táctica (533-534) el jugador queda en el suelo en el carril central del campo del Gimnàstic con el Castilla muy adelantado y sólo 3 jugadores del Castilla más Mestre por detrás del balón. Coincide con la propuesta de Hudl.",
        "minuto": "8'44\" (táctica 8:53)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 522
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-def-522.mp4"
      },
      {
        "clip": "of-c02",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 8,
        "nota": "TV 12:26: tras la salida de Mestre y el pase de Aguado (3) Van Rijn (5) derriba a Fortuny (10) justo sobre la línea de medio campo en el carril izquierdo y Fortuny queda en el suelo. En la táctica (753-755) se ve el duelo y a Fortuny caído en la línea de medio campo a la izquierda con 8 jugadores del Gimnàstic a la altura o por delante del balón más el portero y sólo 2 por detrás (entre = 8 con el criterio común, sin contar al infractor que está a la altura del balón con él serían 9). Coincide con la propuesta de Hudl.",
        "minuto": "12'23\" (táctica 12:32)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 741
        },
        "jugador": "Pol Fortuny",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-of-741.mp4"
      },
      {
        "clip": "of-c03",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 8,
        "nota": "TV 16:02-16:03: Almansa (17) entra a Cestero (6) junto a la banda derecha del ataque del Castilla unos metros dentro de su propio campo y los dos quedan en el suelo y el árbitro pita. En la táctica (969-970) se ve el choque pegado a la banda derecha entre la línea de medio campo y el área del Castilla con 7 jugadores del Gimnàstic por delante del balón más el portero y el infractor a la altura del balón. Coincide con la propuesta de Hudl.",
        "minuto": "16'01\" (táctica 16:09)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 959
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-of-959.mp4"
      },
      {
        "clip": "of-c04",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 8,
        "nota": "TV 17:23: Fortea (2) conduce y Almansa (17) lo derriba justo fuera del círculo central unos metros dentro del campo del Castilla algo escorado a la izquierda del ataque y Fortea cae rodando. En la táctica (1050-1051) el duelo está en el borde del círculo con 7 jugadores del Gimnàstic por delante del balón más el portero y el infractor a su altura. Coincide con la propuesta de Hudl.",
        "minuto": "17'21\" (táctica 17:30)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 1039
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-of-1039.mp4"
      },
      {
        "clip": "def-c02",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 4,
        "nota": "TV 18:59: tras un saque de banda del Gimnàstic el 9 Peré Marco cae al chocar con un jugador del Castilla (Mario Rivas según Hudl, dorsal no legible) junto a la banda cercana a unos 40 m de la portería del Gimnàstic y el árbitro deja seguir hasta parar el juego hacia 19:04 y la saca el Gimnàstic. En la táctica (1146-1147) el jugador queda en el suelo pegado a la banda y por detrás del balón sólo hay 3 del Castilla (uno junto al círculo central y dos algo más atrás en la banda) más Mestre (dudoso alguno de los de la banda que está casi a la altura del balón). Coincide con la propuesta de Hudl.",
        "minuto": "18'58\" (táctica 19:06)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 1136
        },
        "jugador": "Mario Rivas",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-def-1136.mp4"
      },
      {
        "clip": "of-c05",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 9,
        "nota": "TV 22:03-22:04: tras un ataque del Gimnàstic Menargues (22) derriba a Leiva (11) cuando éste sale conduciendo pegado al lateral izquierdo del área del Castilla y Leiva queda sentado en el suelo fuera del área. En la táctica (1329-1330) el choque está junto a la línea lateral del área propia del Castilla a media altura entre el borde del área y la línea de fondo con 8 jugadores del Gimnàstic más el portero por delante del balón y 2 a su altura (el infractor incluido). Coincide con la propuesta de Hudl.",
        "minuto": "22'02\" (táctica 22:10)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 1320
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-of-1320.mp4"
      },
      {
        "clip": "of-c06",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 8,
        "nota": "TV 22:46-22:47: tras el saque en largo de Mestre Montalvo (8) derriba a Fortuny (10) unos 30 m por delante de la portería del Castilla en el carril central y Fortuny queda en el suelo. En la táctica (1373-1374) se ve el duelo y a Fortuny caído con 7 jugadores del Gimnàstic por delante del balón más el portero (Montalvo queda a la altura del balón y no se cuenta: serían 9 contándolo) y 2 por detrás. Coincide con la propuesta de Hudl.",
        "minuto": "22'44\" (táctica 22:53)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 1362
        },
        "jugador": "Pol Fortuny",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-of-1362.mp4"
      },
      {
        "clip": "of-c07",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 7,
        "nota": "TV 24:14-24:15: Fortea (2) conduce pegado a la banda derecha del Castilla y es derribado (Hudl: Almansa 17 con amarilla) un par de metros dentro del campo del Castilla junto a la línea de medio campo. En la táctica (1461-1463) se ve el choque y a Fortea en el suelo junto a la banda derecha con 6 jugadores del Gimnàstic por delante del balón más el portero y otros 2 a la altura del balón (con ellos serían 9) y 2 por detrás. Coincide con la propuesta de Hudl.",
        "minuto": "24'13\" (táctica 24:22)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 1451
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-of-1451.mp4"
      },
      {
        "clip": "of-c08",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 10,
        "nota": "TV 27:35-27:36: tras un balón largo de Almansa al área del Castilla Montalvo (8) carga por detrás a Leiva (11) dentro del área propia del Castilla junto al vértice del área pequeña del lado izquierdo y Leiva queda en el suelo y el árbitro pita falta en ataque. En la táctica (1664-1665) se ve el choque y a Leiva caído junto al área pequeña con todo el Gimnàstic por delante del balón: 9 jugadores de campo más el portero (Montalvo a la altura del balón no se cuenta: serían 11). Coincide con la propuesta de Hudl (la falta es dentro del área propia).",
        "minuto": "27'34\" (táctica 27:42)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 1652
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-of-1652.mp4"
      },
      {
        "clip": "of-c09",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 6,
        "nota": "TV 28:52-28:53: Montalvo (8) derriba por detrás a un jugador del Castilla (Hudl: Fortuny 10, dorsal no legible) que recibía junto a la línea de medio campo unos metros dentro del campo del Castilla y el jugador queda en el suelo. En la táctica (1739-1740) se ve el choque y al jugador caído justo por debajo de la línea de medio campo fuera del círculo central en el carril izquierdo cerca del límite con el centro con 5 jugadores del Gimnàstic por delante del balón más el portero (Montalvo y otro a la altura del balón no se cuentan) y 3 por detrás. Coincide con la propuesta de Hudl (Hudl anota el saque de Mario +18 s).",
        "minuto": "28'51\" (táctica 28:59)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 1729
        },
        "jugador": "Pol Fortuny",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-of-1729.mp4"
      },
      {
        "clip": "of-c10",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": null,
        "nota": "TV 29:32: falta de Francisco Gil (4) sobre Carvajal (19) en la banda derecha del Castilla (banda lejana de la TV) justo en la línea de medio campo, el árbitro la marca y la saca Yáñez (7) según Hudl. En la táctica el dron aterriza y vuelve a despegar entre los segundos 1751 y 1755 (justo el instante de la falta) y no se puede fijar ni contar los entre. (Táctica: no se encontró la jugada en la cámara táctica.)",
        "minuto": "29'31\" (táctica 29:21)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 1769
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-of-1769.mp4"
      },
      {
        "clip": "of-c11",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 8,
        "nota": "TV 30:11: Van Rijn (5) derriba a Leiva (11) en el borde cercano del círculo central justo en campo del Castilla (más centro que banda izquierda como dice Hudl) y el árbitro le saca amarilla a las 30:14. En la táctica el grupo está en el borde izquierdo del círculo sobre la línea de medio campo (seg ~1794) pero los jugadores se ven muy pequeños: los entre se cuentan apoyados en la TV (7 de campo + portero) sin contar a uno de rojo a la altura del balón ni a otro que presionaba por detrás.",
        "minuto": "30'10\" (táctica 30:00)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 1808
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-of-1808.mp4"
      },
      {
        "clip": "def-c03",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 5,
        "nota": "TV 31:29-31:30: el 22 Menargues conduce pegado a la banda cercana y la da a Joan Prohens (19) que cae ante Martínez (16) junto a la banda a la altura del área del Gimnàstic. El árbitro deja seguir un par de segundos con el balón para el Castilla y pita hacia 31:34 con protestas de Martínez y la saca el Gimnàstic. En la táctica la caída es en 1856-1857 (desfase ≈ -34 y no -19 como dice la ventana) y por detrás del balón quedan 4 del Castilla más Mestre (dos de ellos casi en la línea de medio campo y alguno dudoso por la distancia del dron).",
        "minuto": "31'29\" (táctica 30:58)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 1887
        },
        "jugador": "Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-def-1887.mp4"
      },
      {
        "clip": "def-c04",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 7,
        "nota": "TV 32:40: tras perder el Castilla el balón junto a la banda lejana en su campo un jugador del Gimnàstic (Manel Royo según Hudl) cae al conducir ante un jugador del Castilla (Yáñez según Hudl, dorsales no legibles) pegado a la banda lejana unos 10 m dentro del campo del Castilla y el árbitro pita y la saca el Gimnàstic. En la táctica la caída es en 1925-1926 (desfase ≈ -35 y no -19 como dice la ventana, la ventana estimada 1939 cae en otra jugada en el área del Castilla) y por detrás del balón quedan 6 del Castilla más Mestre (uno de ellos casi a la altura del balón, dudoso).",
        "minuto": "32'38\" (táctica 32:07)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 1956
        },
        "jugador": "Daniel Yáñez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-def-1956.mp4"
      },
      {
        "clip": "def-c05",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 5,
        "nota": "TV 34:21: tras perder el Castilla el balón en el campo del Gimnàstic un jugador del Castilla (Fortuny según Hudl, dorsal no legible) derriba a Carlos Segura (20) en el carril central algo cargado a la banda lejana a unos 12 m de la línea de medio campo y el árbitro pita y le enseña amarilla (34:24) y la saca el Gimnàstic. En la táctica la falta es en 2027 y las protestas en 2028 (desfase ≈ -35 y no -19 como dice la ventana) y por detrás del balón quedan 4 del Castilla más Mestre.",
        "minuto": "34'20\" (táctica 33:50)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 2058
        },
        "jugador": "Pol Fortuny",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-def-2058.mp4"
      },
      {
        "clip": "def-c06",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 7,
        "nota": "TV 35:15-35:16: tras el pase de cabeza de Fortuny a Carvajal (19) éste choca con un jugador del Gimnàstic (Van Rijn según Hudl, dorsal no legible) que cae a unos 15-20 m de la línea de medio campo en el campo del Gimnàstic cerca de la banda lejana y el juego sigue un par de segundos hasta que el balón sale hacia el campo del Castilla y se para con protestas de Fran Gil (4) Eugeni (10) y Royo (23) al árbitro. En la táctica la caída es en 2082-2083 (desfase ≈ -35 y no -19 como dice la ventana) con el jugador en el suelo hasta 2092 y por detrás del balón quedan unos 6 del Castilla más Mestre (uno junto al círculo central casi a la altura del balón, dudoso por la distancia del dron).",
        "minuto": "35'14\" (táctica 34:43)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 2112
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-def-2112.mp4"
      },
      {
        "clip": "of-c12",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 6,
        "nota": "TV 36:36: Menargues (22) derriba por detrás a Leiva (11) pegado a la banda izquierda del Castilla unos 10 m dentro de su campo, con Mestre bajo palos, y el Castilla la saca rápido y sigue jugando desde atrás. En la táctica casa en el seg 2167 (Leiva cae en 2168-2169, desfase ~-27 y no -19) y se cuentan 5 de rojo claramente más arriba que el balón + portero, con duda de uno junto al árbitro y 4 a la altura o por detrás presionando.",
        "minuto": "36'35\" (táctica 36:04)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 2193
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-of-2193.mp4"
      },
      {
        "clip": "of-c13",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 6,
        "nota": "TV 37:15: Carlos Segura (20) derriba a Joan Martínez (5) pegado a la banda derecha del Castilla unos 10 m dentro de su campo (banda lejana de la TV) y el Castilla la saca desde ahí. En la táctica casa en el seg 2207 (Joan en el suelo en 2208-2210, desfase ~-28) con 5 de rojo claramente más cerca de su portería que el balón + portero, 2 casi a la altura que no se cuentan y uno por detrás.",
        "minuto": "37'14\" (táctica 36:43)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 2232
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-of-2232.mp4"
      },
      {
        "clip": "of-c14",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "izquierda",
        "distancia": "media",
        "entre": null,
        "nota": "TV 40:52: Montalvo (8) derriba a Aguado (3) pegado a la banda izquierda del Castilla a la altura de la frontal del área del Gimnàstic (no en medio campo como dice Hudl) y el árbitro la señala a las 40:54. En la táctica casa en el seg 2422 (Aguado en el suelo 2423-2425, desfase ~-30) pero es en la portería de arriba y los de rojo junto al área se ven demasiado pequeños para contar los entre.",
        "minuto": "40'50\" (táctica 40:20)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 2448
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-of-2448.mp4"
      },
      {
        "clip": "of-c15",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 5,
        "nota": "TV 42:48: tras un ataque del Gimnàstic por la banda derecha del Castilla, Royo (23) derriba a Fortea (2) pegado a la banda a la altura de la frontal del área del Castilla (banda lejana de la TV) y Mestre pide la falta con el brazo. En la táctica casa en el seg 2535 (Fortea en el suelo en 2536-2538, desfase ~-34) con 4 de rojo claramente más cerca de su portería que el balón + portero, 2 casi a la altura que no se cuentan y 3 que se habían quedado dentro del área del Castilla.",
        "minuto": "42'46\" (táctica 42:16)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 2564
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-of-2564.mp4"
      },
      {
        "clip": "def-c07",
        "lado": "defensivo",
        "zona": "campo rival",
        "carril": "izquierda",
        "distancia": "media",
        "entre": null,
        "nota": "TV 45:29-45:30: Manel Royo (23) encara a un jugador del Castilla (Fortea según Hudl, dorsal no legible) pegado a la banda cercana junto al córner de la portería del Castilla y cae a pocos metros de la línea de fondo fuera del área y el juego se para hacia 45:33-45:35 con el balón en pies del Castilla y Mestre pidiendo calma. En la táctica la jugada está en la esquina izquierda de la portería de arriba (caída hacia 2812-2813 y brazos en alto de los del Gimnàstic en 2817-2820 con desfase ≈ +12) pero los jugadores se ven tan pequeños que no se pueden contar los «entre» (en la TV sólo se ve claro a Mestre más cerca de la línea de fondo que el balón).",
        "minuto": "45'29\" (táctica 46:53)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 2795
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-def-2795.mp4"
      },
      {
        "clip": "of-c16",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "centro",
        "distancia": "frontal",
        "entre": 4,
        "nota": "Min 49 (TV 48:21-22): Menargues (22) derriba a Mario Rivas (4) en conducción justo por encima de la media luna, algo escorado a la izquierda del ataque, a unos 22-24 m. En la táctica (desfase ≈ +15, la falta en 2986 y Mario en el suelo en 2987) quedan tres del Gimnàstic sobre la línea del área más el portero, el resto a la altura del balón. No se ve el lanzamiento en la ventana (en 2999 aún se forma la barrera).",
        "minuto": "48'19\" (táctica 49:48)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 2965
        },
        "jugador": "Mario Rivas",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-of-2965.mp4"
      },
      {
        "clip": "of-c17",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 5,
        "nota": "Min 52 (TV 51:42-43): Montalvo (8) derriba a Cestero (6) dentro del círculo central, apenas pasada la línea de medio campo, y Cestero queda en el suelo (en la táctica tendido en 3189). Su línea de cuatro está sólo 3-5 m por detrás del balón: cuento 4 más el portero, con un quinto defensor casi a la altura del balón que no cuento (duda), y hacia 3201-3204 ya se juega de nuevo desde el centro del campo (no se ve bien el saque).",
        "minuto": "51'41\" (táctica 53:10)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 3167
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-of-3167.mp4"
      },
      {
        "clip": "of-c18",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "derecha",
        "distancia": "frontal",
        "entre": 0,
        "nota": "Min 55 (TV 54:10-11): Carvajal (19) se va solo hacia portería tras el pase largo de Mestre y Van Rijn (5) lo derriba desde atrás justo en el borde del área, entre la media luna y el vértice derecho del ataque (Hudl dice centro, la imagen lo pone algo escorado a la derecha, en el límite del carril central). En la táctica (3336, Carvajal en el suelo en 3337) no queda ningún rival más cerca de la portería: el portero Ayesa había salido de su área y está a la altura del balón y más abierto hacia la banda, por eso entre=0 (si se le cuenta, 1). El juego sigue unos segundos (balón despejado hacia el centro del campo) antes de pararse para la roja a Van Rijn.",
        "minuto": "54'09\" (táctica 55:38)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 3315
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-of-3315.mp4"
      },
      {
        "clip": "of-c19",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 4,
        "nota": "Min 63 (TV 62:13-14): Segura (20) derriba a Cestero (6) por detrás cuando conducía, unos 10-15 m pasada la línea de medio campo en el carril derecho del ataque. En la táctica (3820, el grupo junto a la banda izquierda de la imagen, por debajo de la línea de medio campo) cuento tres del Gimnàstic claramente más cerca de su portería más el portero, y un cuarto en el lado contrario casi a la altura del balón que no cuento (duda). Según Hudl la saca Martínez (16) unos 14 s después para seguir jugando con Cestero (no se ve en las imágenes).",
        "minuto": "62'12\" (táctica 63:41)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 3798
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-of-3798.mp4"
      },
      {
        "clip": "def-c08",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 7,
        "nota": "TV 63:15-63:16: tras una recuperación del Gimnàstic Carvajal (19) presiona y derriba a Marc Montalvo (8) junto a la banda lejana en el campo del Gimnàstic a unos 30 m de su portería y el Gimnàstic la saca rápido en corto (63:19-63:20 ya conduce Francisco Gil). En la táctica el choque es en 3881-3882 y en 3883-3884 el balón está parado con brazos en alto de los del Gimnàstic (desfase ≈ +18) y con el Castilla presionando arriba quedan 6 claros entre el balón y su portería más Mestre (otros dos casi a la altura del balón no contados, dudosos).",
        "minuto": "63'15\" (táctica 64:43)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 3861
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-def-3861.mp4"
      },
      {
        "clip": "def-c09",
        "lado": "defensivo",
        "zona": "campo rival",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 6,
        "nota": "TV 63:29-63:30: Alex Almansa (17) conduce pegado a la banda cercana tras el pase de Francisco Gil y Fortea (2 según Hudl, amarilla según Hudl) le entra y caen los dos a unos 30 m de la portería del Castilla ya dentro de su campo (no en medio campo como propone Hudl). En la táctica la entrada es en 3896 y los dos siguen en el suelo en 3897-3899 con Mestre levantando los brazos (desfase ≈ +18) y entre el balón y la portería del Castilla quedan 5 más Mestre (uno o dos casi a la altura del balón, dudosos).",
        "minuto": "63'28\" (táctica 64:57)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 3874
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-def-3874.mp4"
      },
      {
        "clip": "def-c10",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 9,
        "nota": "TV 66:36-66:37: Eugeni Valderrama (10) conduce pegado a la banda cercana a unos 30 m de la portería del Gimnàstic y Fortea (2 según Hudl, dorsal no legible) le entra por detrás y lo derriba con el asistente levantando la bandera y el Gimnàstic la saca rápido en corto. En la táctica la caída junto a la banda izquierda es en 4082-4083 (desfase ≈ +20) y el saque en 4087-4088 y todo el Castilla salvo Fortea queda por detrás del balón: 8 claros más Mestre (uno casi a la altura del balón no contado, dudoso por los colores a esa distancia).",
        "minuto": "66'34\" (táctica 68:03)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 4060
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-def-4060.mp4"
      },
      {
        "clip": "of-c20",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 5,
        "nota": "Min 70 (TV 69:44): tras la salida de Mestre y Fortea un jugador del Castilla (Fortuny según Hudl, dorsal no legible en el suelo) conduce pegado a la banda cercana de la TV unos 35-40 m por delante de su portería y cae con Borja Sánchez (7) y Valderrama (10) encima, en el límite entre su campo y el medio campo. En la táctica (desfase ≈ +15, caída en 4269 y en el suelo en 4270-4277) quedan 4 del Gimnàstic claramente más cerca de su portería que el balón (en torno al círculo central) más Ayesa, con otro casi a la altura del balón que no cuento (duda).",
        "minuto": "69'42\" (táctica 71:11)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 4248
        },
        "jugador": "Pol Fortuny",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-of-4248.mp4"
      },
      {
        "clip": "def-c11",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 5,
        "nota": "TV 71:17-71:18: con el Castilla atacando Martínez (16) pierde el balón en el centro a unos 15 m de la línea de medio campo ya en campo del Gimnàstic y choca con Eugeni Valderrama (10) y caen los dos (71:19-71:20) y el Gimnàstic saca la falta (Montalvo según Hudl). En la táctica el choque es en 4364 y los dos en el suelo en 4365-4366 (desfase ≈ +20) y con el Castilla adelantado sólo quedan 4 claros por detrás del balón más Mestre (Fortea y otros dos abiertos en las bandas casi a la altura del balón no contados, dudosos).",
        "minuto": "71'15\" (táctica 72:44)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 4341
        },
        "jugador": "Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-def-4341.mp4"
      },
      {
        "clip": "def-c12",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 9,
        "nota": "TV 74:00-74:01: tras el pase de Eugeni Valderrama (10) un jugador del Castilla (Carvajal 19 según Hudl, dorsal no legible) se queda el balón en la disputa con Borja Sánchez (7) a unos 35-40 m de la portería del Gimnàstic y los del Gimnàstic levantan los brazos pidiendo mano (74:02) con el portero señalando y el árbitro la pita (Francisco Gil la saca según Hudl). En la táctica el control es en 4526 y el portero del Gimnàstic levanta el brazo en 4527-4528 (desfase ≈ +20) y con el Castilla presionando arriba quedan por detrás del balón unos 8 más Mestre (otro casi a la altura del balón no contado y colores dudosos a esa distancia).",
        "minuto": "73'59\" (táctica 75:28)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 4505
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-def-4505.mp4"
      },
      {
        "clip": "def-c13",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": null,
        "nota": "TV 78:40-78:47: tras el pase de Liberto (30) a Carvajal (19 según Hudl) hay un forcejeo pegado a la banda lejana a unos 10-15 m de la línea de medio campo ya en campo del Gimnàstic y un jugador del Gimnàstic (Darío Ramírez según Hudl, dorsal no legible) queda en el suelo en 78:47-78:48 y el juego se para (78:51-78:53 primer plano del jugador del Castilla con la mano vendada junto a Liberto). No está en la táctica: el dron se corta con planos fuera del campo (suelo y puerta GOL SUD) en 4779-4781 y vuelve a despegar en 4782-4783 y ni antes del corte (desfase ≈ +20) ni después (4784-4831) se reconoce el forcejeo ni la parada junto a la banda derecha. (Táctica: no se encontró la jugada en la cámara táctica.)",
        "minuto": "78'44\" (táctica 80:00)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 4790
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-def-4790.mp4"
      },
      {
        "clip": "def-c14",
        "lado": "defensivo",
        "zona": "campo rival",
        "carril": "derecha",
        "distancia": "media",
        "entre": null,
        "nota": "TV 82:02-82:03: Darío Ramírez (24 según Hudl) conduce pegado a la banda lejana hacia la portería del Castilla y cae ante un jugador del Castilla (Aguado según Hudl, dorsal no legible) a unos 16-20 m de la línea de fondo junto a la banda con Menargues (22) pidiendo la falta y el juego parado. En la táctica es en la esquina derecha de la portería de arriba (caída hacia 4966-4967 y brazos en alto en 4968, desfase ≈ -24) pero los jugadores se ven tan pequeños que no se pueden contar los «entre» (en la TV se ven al menos Mestre y 3-4 del Castilla más cerca de su línea de fondo que el balón).",
        "minuto": "82'01\" (táctica 82:48)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 4987
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-def-4987.mp4"
      },
      {
        "clip": "of-c21",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 5,
        "nota": "Min 87 (TV 86:53-54): tras la salida de Mestre, Martínez y Mario Rivas un jugador del Castilla (Cestero según Hudl, dorsal no legible) recibe junto a la banda cercana de la TV a unos 30 m de su portería y lo derriban entre dos del Gimnàstic (Francisco Gil según Hudl), con el banquillo del Castilla pidiendo la falta. En la táctica (desfase ≈ -25, caída en 5259 y en el suelo en 5260-5261) cuento 4 del Gimnàstic claramente más cerca de su portería que el balón (en la línea de medio campo) más Ayesa, y otro en el lado contrario casi a la altura del balón que no cuento. Hudl la pone en medio campo, la imagen la deja todavía en campo propio.",
        "minuto": "86'52\" (táctica 87:40)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 5278
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-of-5278.mp4"
      },
      {
        "clip": "def-c15",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 5,
        "nota": "TV 89:43-89:44: tras un saque largo de Gaizka Ayesa Peré Marco (9) cae en el duelo aéreo con Fati Joao (23) dentro del círculo central unos 5-8 m en el campo del Castilla y el árbitro pita y señala la falta (la saca después el Gimnàstic en largo al área). En la táctica el saque de Ayesa es en 5425 y el duelo en 5429 con el 9 en el suelo en 5430-5432 (desfase ≈ -23/-24) y por detrás del balón quedan 4 del Castilla más Mestre (otro del Castilla junto a la jugada casi a la altura del balón no contado y los colores en la zona de arriba se ven pequeños: algo dudoso).",
        "minuto": "89'42\" (táctica 90:29)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 5448
        },
        "jugador": "Fati Joao",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-def-5448.mp4"
      },
      {
        "clip": "of-c22",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 4,
        "nota": "Min 91 (TV 90:31): tras recuperar el Castilla el balón largo del Gimnàstic, un jugador del Castilla (Aguado según Hudl, dorsal no legible) sale conduciendo pegado a la banda lejana de la TV y lo derriban a unos 33-38 m de su portería, en el límite con el medio campo, y el árbitro enseña amarilla (Montalvo según Hudl) en 90:34. En la táctica (desfase ≈ -25, caída en 5476 y en el suelo en 5477-5479) quedan 3 del Gimnàstic claramente más cerca de su portería que el balón más Ayesa, y uno junto al balón casi a su altura que no cuento (duda).",
        "minuto": "90+0'29\" (táctica 91:17)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 5495
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-of-5495.mp4"
      },
      {
        "clip": "def-c16",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 8,
        "nota": "TV 91:44-91:45: tras el pase de Ayesa a Francisco Gil éste abre a Alex Almansa (17) pegado a la banda cercana a la altura del borde del área del Gimnàstic y Dani Meso (22) le entra y caen los dos y el juego se para y la saca el Gimnàstic. En la táctica el pase de Ayesa es en 5545 y la entrada en 5548-5549 con los dos en el suelo junto a la banda izquierda en 5549-5550 (desfase ≈ -24) y con el Castilla presionando arriba quedan unos 7 del Castilla más Mestre entre el balón y su portería (uno dentro del área del Gimnàstic y otro junto a la jugada casi a la altura del balón no contados: dudoso).",
        "minuto": "90+1'43\" (táctica 92:30)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 5569
        },
        "jugador": "Dani Meso",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-def-5569.mp4"
      },
      {
        "clip": "of-c23",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 7,
        "nota": "Min 93 (TV 92:07-08): saque de puerta largo de Ayesa y en el duelo aéreo en la frontal del área del Castilla un jugador del Gimnàstic (Bakış según Hudl, amarilla según Hudl) carga sobre un defensor del Castilla (Joan Martínez según Hudl, dorsal no legible), que queda tendido justo fuera del área, y el árbitro la pita en 92:10. En la táctica (desfase ≈ -24/-25, saque de puerta en 5569 y caída en 5572-5573) quedan 6 del Gimnàstic claramente más cerca de su portería que el balón más Ayesa (fuera de plano en ese instante tras sacar, contado), con otro casi a la altura del balón que no cuento (duda).",
        "minuto": "90+2'06\" (táctica 92:53)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 5592
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-of-5592.mp4"
      },
      {
        "clip": "def-c17",
        "lado": "defensivo",
        "zona": "campo rival",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 9,
        "nota": "TV 96:54-96:55: Alex Almansa (17) conduce pegado a la banda cercana y Dani Meso (22) le derriba por detrás a unos 30-35 m de la portería del Castilla ya dentro de su campo (no en medio campo como propone Hudl) y el árbitro le enseña amarilla (96:59) y el Gimnàstic la cuelga después al área. En la táctica la entrada es en 5859-5860 junto a la banda izquierda con los dos en el suelo en 5861 y Ayesa levantando los brazos en 5862 (desfase ≈ -24) y entre el balón y la portería del Castilla quedan unos 8 del Castilla más Mestre (sólo uno junto al círculo central por delante del balón y alguno de la banda lejana casi a la altura del balón dudoso).",
        "minuto": "90+6'53\" (táctica 97:41)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YWZkMzdkZGNmNTdjY2IxMTc4YTZlOGE=",
          "seg": 5879
        },
        "jugador": "Dani Meso",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j12-gimnastic-tarragona-def-5879.mp4"
      }
    ]
  },
  {
    "jornada": "J13",
    "rival": "Real Murcia",
    "local": true,
    "fecha": "2026-11-20",
    "resultado": "0-2",
    "clips": "Hudl · Castilla · «2026-11-20 Real Madrid Castilla - Real Murcia 0 - 2» (timeline de Sportscode) y la cámara táctica J 13 - RM CASTILLA - MURCIA.mov",
    "notas": [
      "Sale del timeline de Sportscode subido a Hudl —minuto, quién la hace, sobre quién y la tarjeta— y cada falta se mira después en la retransmisión y en la cámara táctica del club: zona, carril, distancia, defensores y la nota salen de la imagen.",
      "El campo se cuenta siempre hacia la portería que ataca quien saca la falta."
    ],
    "id": "j13-real-murcia",
    "faltas": [
      {
        "clip": "of-c01",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 8,
        "nota": "A las 03:40 Cristo Romero (3) derriba a un jugador del Castilla (Yáñez según Hudl) junto al banderín de córner de nuestra banda derecha, tras un centro del Murcia que se pasa (balón en nuestra línea de fondo). En la táctica (s 229, rejilla abajo izq. de v_06) el Murcia tiene casi todos por delante del balón: cuento 8 contando a su portero (fuera de plano, arriba) y dudo del 11 Bustos, que está a la altura del balón junto al infractor, y de uno del Murcia metido en nuestra portería, que no cuento.",
        "minuto": "3'39\" (táctica 3:50)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 217
        },
        "jugador": "Daniel Yáñez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-of-217.mp4"
      },
      {
        "clip": "def-c01",
        "lado": "defensivo",
        "zona": "campo rival",
        "carril": "izquierda",
        "distancia": "media",
        "entre": 3,
        "nota": "A las 10:06 Cisse (4) derriba a Álvaro Bustos (11), que había recibido el balón largo de Palmberg pegado a la banda, unos 3-4 m fuera de la esquina de nuestra área por el lado izquierdo del ataque del Murcia (nuestra banda derecha), sin ángulo de tiro claro, y Bustos queda en el suelo hasta las 10:12 (no se ve el saque en las imágenes). En la táctica (s 616 el choque, 618 Bustos en el suelo, desfase ≈ +12) sólo cuento 3 del Castilla más cerca de nuestra línea de fondo que el balón, Mestre y los dos centrales (Joan y Aguado) en la línea del área, sólo unos 3 m más atrás que el balón, y dejo fuera a Cisse y a los que estaban a la altura del balón o por delante.",
        "minuto": "10'06\" (táctica 10:17)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 604
        },
        "jugador": "Cisse",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-def-604.mp4"
      },
      {
        "clip": "of-c02",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 8,
        "nota": "A las 13:54-13:55 Jorge Mier (2) carga por detrás a Álvaro Leiva (11), que había recibido de Aguado pegado a la banda izquierda, en nuestro campo a unos 35-40 m de nuestra portería (cadena Mestre-Aguado-Leiva visible en la táctica, s 838-840). El balón se va hacia atrás y un compañero lo recoge para sacar, la TV corta a primeros planos y no se ve el saque. En la táctica el Murcia apretaba arriba: cuento 8 por delante del balón con su portero, dudo de uno a la altura del balón y dejo fuera a dos que presionaban más cerca de nuestra área.",
        "minuto": "13'53\" (táctica 14:04)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 831
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-of-831.mp4"
      },
      {
        "clip": "of-c03",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 6,
        "nota": "A las 20:57 Flakus Bosilj (23) derriba a Jorge Cestero (6), que había recibido de Cisse, justo pasado el medio campo junto al círculo central, algo escorado a nuestra derecha. Según Hudl la saca Cestero 18 s después (no se ve en las imágenes, la TV se queda con el árbitro y Flakus). En la táctica cuento 6 del Murcia por delante del balón con el portero, dudo del 8 Javi Mier, que está a la altura del balón, y quedan detrás el infractor y otros tres que habían ido a presionar.",
        "minuto": "20'56\" (táctica 21:07)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 1254
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-of-1254.mp4"
      },
      {
        "clip": "of-c04",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 7,
        "nota": "A las 23:11 Cristo Romero (3), con el 8 Javi Mier encima, derriba a Daniel Yáñez (7) junto a la banda derecha justo en la línea de medio campo, tras el pase de Joan. Según Hudl la saca Martínez (16) en corto y sigue la posesión con Cestero (no se ve el saque en las imágenes). En la táctica (s 1400 el choque, 1401 Yáñez en el suelo) cuento 7 del Murcia por delante del balón con el portero, dudo del 8, a la altura del balón, y quedan detrás el infractor, otro que presionaba y Flakus (23) ya en nuestro campo.",
        "minuto": "23'10\" (táctica 23:22)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 1388
        },
        "jugador": "Daniel Yáñez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-of-1388.mp4"
      },
      {
        "clip": "of-c05",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 8,
        "nota": "A las 23:44 Palmberg (14) derriba a Joan Martínez (5), que conducía por la banda derecha tras la pared con Mestre, en nuestro campo a unos 30-35 m de nuestra portería (en la frontera con el medio campo). Joan queda en el suelo y la TV no enseña el saque. En la táctica cuento 8 del Murcia por delante del balón con el portero, y quedan detrás el infractor y dos que habían saltado a presionar cerca de nuestra área (Flakus y Javi Moreno).",
        "minuto": "23'43\" (táctica 23:55)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 1421
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-of-1421.mp4"
      },
      {
        "clip": "def-c02",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 3,
        "nota": "SIN TV (tramo de Hudl roto): vista sólo en la táctica. Mano de Ángel Carvajal (19) presionando la salida del Murcia pegado a la banda izquierda del Murcia (derecha de la táctica) a unos 25-30 m de su línea de fondo (s 1505, v_05 abajo dcha., juego parado en 1505-1509) y el Murcia la saca atrás hacia Dani Jiménez, que juega en largo hacia el 1514. Entre cuento 3 (portero y dos centrales por detrás del balón) con los jugadores muy pequeños en la imagen: dudo de un cuarto del Murcia casi a la altura del balón, que no cuento.",
        "minuto": "24'58\" (táctica 25:09)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 1496
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-def-1496.mp4"
      },
      {
        "clip": "def-c03",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 4,
        "nota": "A las 27:28 Jorge Cestero (6) derriba a Cristo Romero (3, según Hudl) pegado a la banda de los banquillos, la izquierda del Murcia, unos metros dentro de nuestro campo, y el Murcia la saca en corto hacia atrás (Bustos) a las 27:47. En la táctica el jugador cae en el s 1617 junto a la banda derecha justo por debajo del medio campo: entre cuento 3 del Castilla claramente más cerca de nuestra portería más Mestre, y no cuento a Martínez (16), casi a la altura del balón por dentro, ni a los del grupo del balón.",
        "minuto": "27'27\" (táctica 26:58)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 1645
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-def-1645.mp4"
      },
      {
        "clip": "of-c06",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 5,
        "nota": "A las 28:13-28:15 Jorge Mier (2) agarra por detrás a Álvaro Leiva (11), que acababa de recibir de Aguado tras el saque con la mano de Mestre, pegado a nuestra banda izquierda y unos 5 m dentro de nuestro campo (en la TV parece más atrás). Se saca rápido y en corto hacia atrás (Martínez y luego Cisse) y seguimos la posesión. En la táctica (s 1662, v_03 arriba izq.) cuento 5 del Murcia más cerca de su portería con el portero, dudo de uno a la altura del balón junto al infractor y quedan detrás el infractor y dos más que presionaban.",
        "minuto": "28'14\" (táctica 27:44)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 1692
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-of-1692.mp4"
      },
      {
        "clip": "of-c07",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "centro",
        "distancia": "media",
        "entre": 4,
        "nota": "A las 28:43 Javi Moreno (17) derriba a Diego Aguado (3) lejos del balón (Cisse lo tenía en el círculo central), a unos 25 m de la portería del Murcia, algo escorado a la izquierda pero dentro de la anchura del área (no es borde del área: media, no frontal). La táctica (s 1690 el choque, 1691 Aguado en el suelo) cuenta 4 del Murcia claramente más cerca de su portería con el portero y dudo de dos a la altura de la falta. Se saca en la táctica hacia el s 1739 con un balón al costado izquierdo del área con el Murcia en línea en su frontal y la jugada sigue por la izquierda sin remate claro.",
        "minuto": "28'43\" (táctica 28:14)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 1721
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-of-1721.mp4"
      },
      {
        "clip": "of-c08",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 7,
        "nota": "A las 33:10-33:12 Cristo Romero (3) derriba a Joan Martínez (5) pegado a nuestra banda derecha, unos 8-10 m ya en campo del Murcia, tras la pared de Joan con Yáñez, y el árbitro la señala a las 33:13. Joan la saca en corto hacia dentro (táctica s 1966-1967) y seguimos la posesión con Martínez y Cisse. En la táctica (s 1959, Joan con los brazos en alto) cuento 7 del Murcia más cerca de su portería con el portero, dudo de uno a la altura del balón junto a la banda y quedan detrás el infractor y uno más.",
        "minuto": "33'11\" (táctica 32:41)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 1989
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-of-1989.mp4"
      },
      {
        "clip": "of-c09",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 7,
        "nota": "A las 35:33 Cristo Romero (3) derriba a Daniel Yáñez (7) pegado a nuestra banda derecha, unos 12-15 m dentro del campo del Murcia, tras el pase de Fortea. Se saca en corto desde la banda hacia dentro (táctica s 2103-2104, Fortea según Hudl) y seguimos la posesión con Joan y Cisse. En la táctica (s 2100 la entrada, 2101 Yáñez en el suelo) cuento 7 del Murcia más cerca de su portería con el portero, dudo de uno a la altura del balón y quedan detrás el infractor y los que habían basculado a la banda.",
        "minuto": "35'32\" (táctica 35:03)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 2130
        },
        "jugador": "Daniel Yáñez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-of-2130.mp4"
      },
      {
        "clip": "of-c10",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 5,
        "nota": "A las 39:05-39:06 Héctor (4) comete falta sobre Pol Fortuny (10), que había recogido el balón dividido tras el duelo aéreo de Carvajal, en nuestro campo a unos 10 m del medio campo y escorado a nuestra derecha (ya con 0-2). Según Hudl la saca Cestero en corto y seguimos con Aguado y Cisse (no se ve el saque en las imágenes de TV). En la táctica (s 2313, 2314 el jugador en el suelo) el Murcia presionaba alto: cuento 5 más cerca de su portería con el portero, dudo de dos a la altura del balón y quedan detrás el infractor y varios que presionaban en nuestro campo.",
        "minuto": "39'06\" (táctica 38:37)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 2344
        },
        "jugador": "Pol Fortuny",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-of-2344.mp4"
      },
      {
        "clip": "of-c11",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 7,
        "nota": "A las 41:06 Palmberg (14) agarra por detrás a un jugador del Castilla (Leiva según Hudl) que protegía el balón en el borde de nuestra área, algo escorado a nuestra izquierda (unos 8-9 m del centro, por eso centro y no izquierda como propone Hudl), el juego sigue un par de segundos hasta que pita y le enseña amarilla a las 41:12, y en la táctica Mestre se coloca en el borde del área para sacarla. En la táctica (s 2433, el desfase aquí es ≈ -30 respecto a la marca de Hudl, no -18) cuento 7 del Murcia por delante del balón con el portero, dejo fuera al infractor y a tres que estaban a la altura del balón en la línea del área, y dudo de uno de los 7 que se ve mal junto al árbitro.",
        "minuto": "41'05\" (táctica 40:36)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 2463
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-of-2463.mp4"
      },
      {
        "clip": "def-c04",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 3,
        "nota": "A las 42:06, tras un despeje largo de Mestre que recupera el Murcia, Joan Martínez (5) derriba por detrás a Flakus Bosilj (23) unos 12-15 m dentro de nuestro campo (en la táctica caen en el s 2493 y el jugador queda tendido junto al árbitro). La táctica lo sitúa a unos 8-9 m a la izquierda del centro del Murcia (carril central escorado, no en banda como dice Hudl) y el Murcia la saca tras una larga parada con el Castilla en línea en el borde del área (s 2503-2526). Entre cuento 3 con Mestre y dudo de uno del Castilla a la altura del balón por la derecha de la táctica, que no cuento.",
        "minuto": "42'05\" (táctica 41:35)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 2523
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-def-2523.mp4"
      },
      {
        "clip": "of-c12",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 6,
        "nota": "A las 43:48 Daniel Yáñez (7) conduce pegado a la banda derecha justo en la línea de medio campo, entre tres del Murcia, y cae derribado (Álvaro Bustos según Hudl), el árbitro pita y según Hudl la saca Martínez (16) unos 16 s después (no se ve el saque en las imágenes, la TV se queda con Yáñez en el suelo). En la táctica (s 2595 el choque, 2596 Yáñez en el suelo, desfase ≈ -30 como en of-c11) cuento 6 del Murcia por delante del balón con el portero, dejo fuera al infractor y a otros dos que rodeaban a Yáñez a la altura del balón y a dos que estaban ya en nuestro campo, y dudo de uno de los 6 que estaba sólo unos metros por delante.",
        "minuto": "43'47\" (táctica 43:17)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 2625
        },
        "jugador": "Daniel Yáñez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-of-2625.mp4"
      },
      {
        "clip": "of-c13",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 5,
        "nota": "A las 44:23-44:24 Héctor (4) entra por detrás a Ángel Carvajal (19), que conducía por nuestro carril izquierdo unos 10-15 m pasado el medio campo tras el pase de Cisse, el Murcia se queda el balón un par de segundos hasta que el árbitro para el juego (44:27) y según Hudl la saca Cestero en corto hacia Cisse (no se ve el saque en las imágenes). En la táctica (s 2631, desfase ≈ -31) cuento 5 del Murcia por delante del balón con el portero, dejo fuera al infractor y a los que estaban a la altura del balón o ya en nuestro campo, y dudo de uno a la altura del árbitro que se ve mal.",
        "minuto": "44'24\" (táctica 43:54)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 2662
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-of-2662.mp4"
      },
      {
        "clip": "def-c05",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 7,
        "nota": "A las 57:58 Ángel Carvajal (19) corta la conducción del 6 del Murcia (Alberto González según Hudl) justo sobre la línea de medio campo, apenas dentro del campo del Murcia y a unos 15 m de su banda izquierda (en la táctica el choque es en el s 3630, desfase ≈ +22 sobre la marca de Hudl), Yáñez (7) protesta y según Hudl el 6 la saca en corto unos 10 s después hacia atrás (la TV pasa a la repetición y no se ve el saque). Entre cuento 7 con Mestre (la línea de cuatro bastante adelantada y dos medios claramente por detrás, contados en la táctica con ayuda de la TV porque los jugadores se ven pequeños), dejo fuera a Carvajal y a Yáñez, que estaban a la altura del balón, y dudo de un medio cerca de la línea de medio campo.",
        "minuto": "57'59\" (táctica 60:32)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 3608
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-def-3608.mp4"
      },
      {
        "clip": "def-c06",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 5,
        "nota": "A las 60:11 Diego Aguado (3), que llega junto a Alexis Ciria (17), derriba a un jugador del Murcia (Javi Moreno según Hudl) pegado a la banda derecha del Murcia (la lejana de la TV) justo en la línea de medio campo, un par de metros dentro del campo del Murcia, y el jugador queda tendido (en la táctica el choque en el s 3764 junto a la banda izquierda de la imagen y el jugador en el suelo en el 3765, desfase ≈ +23 sobre la marca de Hudl). La TV se va a los planos cortos de Aguado y Ciria con el árbitro y no se ve el saque, y entre cuento 5 con Mestre (cuatro jugadores de campo claramente por debajo del medio campo) dejando fuera a Aguado, Ciria y otro blanco que estaban a la altura del balón.",
        "minuto": "60'12\" (táctica 62:45)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 3741
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-def-3741.mp4"
      },
      {
        "clip": "def-c07",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 3,
        "nota": "Tras un saque de banda de Cristo Romero (3) en la izquierda del Murcia, a las 62:05-62:06 Joan Martínez (5) agarra y derriba a Flakus Bosilj (23) cuando protegía el balón a unos 8-10 m de la banda izquierda del Murcia y unos 13-15 m dentro de su propio campo (en la táctica el forcejeo pegado a la banda derecha de la imagen en el 3877-3878 y la caída en el 3879, desfase ≈ +23 sobre la marca de Hudl), el árbitro señala la falta hacia nuestra portería y la TV se va al plano de Joan sin enseñar el saque. Entre cuento 3 (los dos centrales del Castilla sobre la línea de medio campo y Mestre, que la táctica no enfoca porque el dron encuadra la mitad del Murcia), dejo fuera a Joan y a los blancos que rodeaban la jugada y dudo de uno que estaba casi a la altura del balón.",
        "minuto": "62'07\" (táctica 64:40)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 3856
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-def-3856.mp4"
      },
      {
        "clip": "def-c08",
        "lado": "defensivo",
        "zona": "campo rival",
        "carril": "izquierda",
        "distancia": "media",
        "entre": 5,
        "nota": "A las 65:22 Martínez (16) derriba por detrás a Cristo Romero (3) cuando conducía pegado a la banda izquierda del Murcia (la cercana de la TV), a unos 4-5 m de la banda y unos 8 m por fuera de la línea del área del Castilla (unos 24 m de nuestra línea de fondo), y Cristo queda sentado en el césped mientras Martínez protesta (en la táctica el choque en el s 4075 junto a la banda derecha de la imagen y Cristo en el suelo en el 4076-4078, desfase ≈ +23 sobre la marca de Hudl), sin que se vea el saque en las imágenes. Entre cuento 5 (cuatro del Castilla en la frontal y el borde del área más cerca de nuestra línea de fondo que el balón y Mestre), dejo fuera a Martínez y dudo de dos blancos del centro que estaban casi a la altura del balón.",
        "minuto": "65'23\" (táctica 67:55)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 4052
        },
        "jugador": "Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-def-4052.mp4"
      },
      {
        "clip": "of-c14",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 6,
        "nota": "A las 67:37-67:38 un jugador del Murcia (Jorge Mier según Hudl) derriba a un jugador del Castilla (Leiva según Hudl, no se lee el dorsal) que recibía pegado a la banda izquierda tras la salida de Mestre, unos 10 m dentro de nuestro campo, y queda en el suelo hasta las 67:42 (no se ve el saque). En la táctica (s 4209 el choque, 4210-4211 en el suelo, desfase +21) cuento 6 del Murcia por delante del balón con el portero, dejo fuera al infractor y a los dos que estaban a su altura, y dudo de uno que se ve mal junto al medio campo.",
        "minuto": "67'39\" (táctica 70:11)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 4188
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-of-4188.mp4"
      },
      {
        "clip": "of-c15",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "derecha",
        "distancia": "media",
        "entre": 8,
        "nota": "A las 69:19 Álvaro Bustos (11) derriba por detrás a Ángel Carvajal (19), que conducía tras la recuperación por nuestra banda derecha, fuera del área a la altura de su línea frontal y por fuera de su lado derecho, sin ángulo claro de tiro (falta lateral), y Carvajal queda en el suelo hasta las 69:23 mientras el árbitro va a amonestar. En la táctica (s 4311 el choque, 4312 Carvajal en el suelo, desfase +22) la defensa del Murcia está casi en la línea del balón y se ve muy pequeña arriba, así que cuento los 8 (7 de campo y el portero) con apoyo de la TV de las 69:21, sin el infractor y sin el que queda por detrás junto a la banda, y dudo de uno o dos que están casi a la altura del balón.",
        "minuto": "69'20\" (táctica 71:52)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 4289
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-of-4289.mp4"
      },
      {
        "clip": "of-c16",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 8,
        "nota": "La TV no enseña la falta (a las 71:08-71:12 está en un plano corto de Meso y Cristo en otra zona), a las 71:13 ya se ve a un jugador del Castilla en el suelo pegado a la banda izquierda un par de metros pasado el medio campo (Javi Moreno sobre Aguado según Hudl, no se lee el dorsal del caído), y luego entra una repetición. En la táctica (s 4423-4424 el choque junto a la banda, 4425-4426 en el suelo, desfase +21) cuento 8 del Murcia por delante del balón con el portero, dejo fuera al infractor y a dos a su altura, y dudo de uno o dos que se ven pequeños junto a la línea de medio campo.",
        "minuto": "71'14\" (táctica 73:47)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 4403
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-of-4403.mp4"
      },
      {
        "clip": "def-c09",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 3,
        "nota": "A las 75:12 Dani Meso (22), que entraba en conducción desde la derecha del ataque del Castilla, se tira al suelo y derriba a Usse Diao (18) justo fuera del área del Murcia, a la altura de su esquina izquierda (la cercana de la TV), y el árbitro pita falta a favor del Murcia (en la táctica la entrada en el s 4628 junto al pico derecho del área de arriba y Diao en el suelo en el 4629-4632, desfase ≈ −14 sobre la marca de Hudl, ya pasado el corte del dron del min 72-78). Entre cuento 3 con Mestre (dos blancos claramente por detrás del balón cerca del círculo central más el portero, que la táctica deja fuera de cuadro en ese instante), dejo fuera a Meso y dudo de dos blancos que estaban casi a la altura del balón a los lados del área.",
        "minuto": "75'13\" (táctica 77:11)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 4642
        },
        "jugador": "Dani Meso",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-def-4642.mp4"
      },
      {
        "clip": "of-c17",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 9,
        "nota": "A las 77:51-77:52 un jugador del Murcia (Jorge Mier según Hudl, el 23 está al lado) derriba a un jugador del Castilla (Cisse según Hudl, no se lee el dorsal) en un balón dividido pegado a la banda izquierda unos 12-15 m dentro de nuestro campo, que queda en el suelo a las 77:53 frente a los banquillos. En la táctica (s 4787 la disputa, 4788 el choque, 4789 en el suelo, desfase ≈ −19 sobre la marca de Hudl) cuento 9 del Murcia más cerca de su portería que el balón con el portero, dejo fuera al infractor y al que está a su altura, y dudo de uno que se ve muy pequeño junto al medio campo.",
        "minuto": "77'54\" (táctica 79:51)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 4803
        },
        "jugador": "Cisse",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-of-4803.mp4"
      },
      {
        "clip": "of-c18",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 6,
        "nota": "La TV no enseña la jugada (de las 78:56 a las 79:13 pone repeticiones y el banquillo del Murcia), así que va sólo con la táctica: en s 4860 un jugador del Castilla (Rober según Hudl) que conducía por nuestro carril derecho unos 10 m fuera de nuestra área es derribado (en el suelo desde s 4861), el árbitro deja seguir, cae otro blanco en s 4870, para el juego hacia s 4873 y la falta se saca en corto desde el sitio del primer derribo hacia s 4883-4884 (desfase ≈ −15, como of-c17). Cuento 6 del Murcia más cerca de su portería que el balón con el portero, sin el infractor ni los dos que están a su altura, y dudo de uno algo por delante del balón.",
        "minuto": ""
      },
      {
        "clip": "def-c10",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 4,
        "nota": "A las 81:45-81:46 Cisse (4, en la camiseta MARIO RIVAS) derriba a Álvaro Giménez (20) junto a la banda derecha del Murcia (la lejana de la TV) a unos 8-10 m de la banda y justo dentro del campo del Murcia, sobre la línea de medio campo (en la táctica la caída en el s 5022 junto a la banda izquierda de la imagen y Giménez en el suelo hasta el 5027, desfase ≈ −14 sobre la marca de Hudl), y el Murcia la saca en corto hacia atrás a los 23 s (abp-def-07). Entre cuento 4 con Mestre (tres blancos claramente por debajo de la línea de medio campo más el portero), dejo fuera a Cisse y dudo de otro blanco que estaba casi a la altura del balón junto a la jugada.",
        "minuto": "81'47\" (táctica 83:44)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 5036
        },
        "jugador": "Cisse",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-def-5036.mp4"
      },
      {
        "clip": "def-c11",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 4,
        "nota": "A las 84:19-84:20 Jesús Fortea (2) derriba por detrás a Usse Diao (18) cuando recibía de Cristo Romero junto a la banda izquierda del Murcia (la cercana de la TV), a unos 8-10 m de la banda y unos 5-10 m dentro del campo del Murcia (en la táctica el choque junto a la banda derecha de la imagen justo por encima del medio campo en el s 5177 ±2 y el grupo parado hasta el 5186, desfase ≈ −17 sobre el reloj, casado con el pase largo posterior de González), Meso (22) protesta y el Murcia la saca en corto hacia las 84:29 durante la repetición (abp-def-08). Entre cuento 4 con Mestre (tres blancos claramente por debajo del balón, dos de ellos Rober (20) y otro junto a la línea de medio campo), dejo fuera a Fortea y a Meso, que estaban a la altura del balón, y el instante exacto de la caída no se distingue bien.",
        "minuto": "84'20\" (táctica 86:17)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 5189
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-def-5189.mp4"
      },
      {
        "clip": "of-c19",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 7,
        "nota": "Sin TV (tramo de Hudl roto), sólo táctica y ficha: tras un balón largo del Murcia y un duelo aéreo en nuestro carril izquierdo, Álvaro Giménez (20) comete falta sobre Jorge Cestero (6) según Hudl unos 5-10 m dentro de nuestro campo pegado a la izquierda, y la saca Cisse hacia el centro. En la táctica se ve el duelo en ese sitio en s 5206-5208 (tomo s 5207 por el desfase ≈ −15 medido en of-c17, of-c18 y of-c20, no se ve con claridad a nadie en el suelo), el balón se coloca en el centro-izquierda hacia s 5214-5216, y cuento 7 del Murcia más cerca de su portería con el portero, sin el infractor ni los dos a su altura, con dudas por lo pequeño que se ve.",
        "minuto": "84'53\" (táctica 86:51)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 5222
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-of-5222.mp4"
      },
      {
        "clip": "of-c20",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "izquierda",
        "distancia": "media",
        "entre": 6,
        "nota": "A las 86:42 Óscar Gil (15, según Hudl) derriba a Alexis Ciria (17) tras la combinación Joan-Cisse-Aguado-Leiva, en nuestro carril izquierdo unos 5 m por fuera del área del Murcia a la altura de su línea frontal y por fuera de su lado izquierdo (falta lateral, sin tiro claro), y Ciria queda en el suelo a las 86:43. En la táctica (s 5317 el choque, 5318 en el suelo, desfase ≈ −14 sobre la marca de Hudl) cuento 6 del Murcia más cerca de su línea de fondo que el balón con el portero, sin el infractor ni los dos que están a la altura del balón, y dudo de uno que está casi a esa altura.",
        "minuto": "86'42\" (táctica 88:39)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 5331
        },
        "jugador": "Alexis Ciria",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-of-5331.mp4"
      },
      {
        "clip": "of-c21",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 6,
        "nota": "A las 88:26 el Murcia ataca por nuestra banda izquierda junto al área (hay jugadores en el suelo) y Chema Núñez (10) toca con la mano según Hudl, el juego sigue y a las 88:34 el asistente levanta la bandera, unos 20-25 m de nuestra línea de fondo pegado a la banda izquierda, y Cestero la saca enseguida hacia atrás para Mestre. En la táctica (s 5427-5430 Mestre y los nuestros piden mano con el brazo, s 5431 se para el juego, s 5433-5434 el saque hacia Mestre, desfase ≈ −18) cuento 5 del Murcia de campo claramente por delante del balón más el portero, dejo fuera a los del corro del balón y dudo de uno o dos que se ven pequeños.",
        "minuto": "88'32\" (táctica 90:30)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 5441
        },
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-of-5441.mp4"
      },
      {
        "clip": "of-c22",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 6,
        "nota": "A las 89:28 Óscar Gil (15) derriba a Ángel Carvajal (19) en un balón dividido tras un despeje de cabeza, dentro del círculo central y un par de metros pasado el medio campo, y Carvajal queda en el suelo (a las 89:33 se ve de cerca al 15 Óscar Gil). En la táctica (s 5483 el choque, 5484-5485 Carvajal en el suelo en el círculo, desfase ≈ −20) cuento 5 del Murcia de campo por delante del balón más el portero, sin el infractor ni los que están a su altura, y dudo de uno que se ve pequeño casi en la línea del balón.",
        "minuto": "89'28\" (táctica 91:25)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 5497
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-of-5497.mp4"
      },
      {
        "clip": "of-c23",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "centro",
        "distancia": "frontal",
        "entre": 6,
        "nota": "A las 90:15 Óscar Gil (15) derriba a Roberto Martín (20), que recibía el pase de Meso en la frontal, justo fuera del área junto al semicírculo y algo escorado a la derecha, y el árbitro le enseña la amarilla a las 90:21-90:22 mientras un jugador del Murcia retiene el balón. En la táctica (s 5532 la caída, 5533-5534 Rober en el suelo junto al semicírculo, desfase ≈ −18) cuento 5 del Murcia de campo dentro del área más el portero, sin el infractor, y dudo del 10 Chema Núñez que está casi a la altura del balón. El saque es la falta directa de Meso, que se prepara después y queda fuera de esta ventana (hacia el s 5596 según la medida común).",
        "minuto": "90+0'17\" (táctica 92:14)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 5546
        },
        "jugador": "Roberto Martín",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-of-5546.mp4"
      },
      {
        "clip": "of-c24",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": null,
        "nota": "Tras un saque de banda de Aguado a las 92:20-92:21 en nuestra banda izquierda, a las 92:25 Jorge Mier (2, según Hudl, no se lee el dorsal) derriba a Alexis Ciria (17) pegado a esa banda, unos 15-20 m dentro de nuestro campo, Ciria queda en el suelo y el árbitro señala la falta a las 92:28. En la táctica (s 5654-5655 el saque de banda, s 5661 el choque junto a la banda frente a los banquillos, s 5664 el árbitro con el brazo levantado, desfase ≈ −19) el Murcia se ve muy pequeño por encima del balón y no puedo contar seguro (calculo unos 6-7 con el portero), así que dejo entre en ?.",
        "minuto": "90+2'26\" (táctica 94:23)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjAxNTY2M2JkM2M0NGE3MjI1Yzc0Njg=",
          "seg": 5675
        },
        "jugador": "Alexis Ciria",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j13-real-murcia-of-5675.mp4"
      }
    ]
  },
  {
    "jornada": "J14",
    "rival": "Rayo Majadahonda",
    "local": false,
    "fecha": "2026-11-29",
    "resultado": "0-0",
    "clips": "Hudl · Castilla · «2026-11-29 Rayo Majadahonda - Real Madrid Castilla 0 - 0» (timeline de Sportscode) y la cámara táctica J 14 RAYO MAJADAHONDA - RM CASTILLA.mp4",
    "notas": [
      "Sale del timeline de Sportscode subido a Hudl —minuto, quién la hace, sobre quién y la tarjeta— y cada falta se mira después en la retransmisión y en la cámara táctica del club: zona, carril, distancia, defensores y la nota salen de la imagen.",
      "El campo se cuenta siempre hacia la portería que ataca quien saca la falta."
    ],
    "id": "j14-rayo-majadahonda",
    "faltas": [
      {
        "clip": "def-c01",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 5,
        "nota": "T1 6:44 (min 7). Tras perder Aguado el balón en la frontal rival, Rober (20) derriba por detrás a Raúl Hernández (11) en la esquina del área del Rayo del lado de la cámara (su banda derecha) y el árbitro pita a las 6:46. entre = 4 del Castilla más atrás + Mestre, sacado por descarte porque 5 granates (Leiva y los que presionaban en el área) quedan por delante del balón y uno a su altura, la táctica no enseña la zona de Mestre (dudoso ±1).",
        "minuto": ""
      },
      {
        "clip": "of-c01",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 2,
        "nota": "Min 6 (TV 05:38): tras un despeje del Castilla Leiva (11) pelea el balón junto a la banda lejana con David del Pozo (6) y caen los dos, el árbitro pita falta del 6 (Hudl dice mano). Leiva coloca el balón para sacar rápido en su campo, a unos 20 m del medio campo (casi en el límite del tercio). Entre: sólo un jugador del Rayo cerca del medio campo y el portero, adelantado a unos 30 m de su portería (el resto estaba arriba tras su ataque), la parte izquierda del campo no se ve entera.",
        "minuto": "5'39\" (táctica 5:30)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjBkOGM4MGUzMWZjZDhiZTNhZmQyZjE=",
          "seg": 337
        },
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j14-rayo-majadahonda-of-337.mp4"
      },
      {
        "clip": "of-c02",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 10,
        "nota": "Min 21 (TV 20:11-20:12): Cestero (6) protege el balón pegado a la banda lejana a la altura del área propia y Manín (19) le carga por detrás, falta. Se saca rápido en corto y el Castilla sale jugando por dentro (Rober, Ciria, Leiva). Entre: el Rayo presionaba arriba, en la táctica quedan 9 de campo claramente más cerca de su portería que el balón más el portero (no se ve, se da por hecho), no cuento al que comete ni al blanco que está a la altura del balón. Dudoso el instante exacto: el juego sigue un segundo antes del pitido.",
        "minuto": "20'12\" (táctica 20:03)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjBkOGM4MGUzMWZjZDhiZTNhZmQyZjE=",
          "seg": 1210
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j14-rayo-majadahonda-of-1210.mp4"
      },
      {
        "clip": "of-c03",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 10,
        "nota": "Min 23 (TV 22:17): Rober (20) protege el balón junto a nuestro banderín de córner de la banda cercana (a pocos metros de nuestra línea de fondo) y Raúl Hernández (11) le derriba por detrás, falta. El Rayo tenía a casi todos en nuestro campo tras su ataque, en la TV no se ve el saque. Entre: 9 de campo del Rayo más cerca de su portería que el balón más el portero (no se ve en la táctica), dos de ellos (el 18 y otro) a sólo 5-8 m del balón, los cuento.",
        "minuto": "22'17\" (táctica 22:08)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjBkOGM4MGUzMWZjZDhiZTNhZmQyZjE=",
          "seg": 1335
        },
        "jugador": "Roberto Martín",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j14-rayo-majadahonda-of-1335.mp4"
      },
      {
        "clip": "of-c04",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 4,
        "nota": "Min 24 (TV 23:20): Óscar Mesa (17) conduce pegado a la banda lejana y choca con Cestero (6) con Carvajal (19) encima, falta del 17 a unos 7-10 m del medio campo en nuestra mitad (no en el tercio propio como dice la propuesta). Cestero coloca el balón y Carvajal la saca en corto hacia Fortuny para seguir jugando. Entre: 3 del Rayo en su campo más el portero, dudo de un blanco de la banda cercana casi a la altura del balón (no lo cuento).",
        "minuto": "23'19\" (táctica 23:09)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjBkOGM4MGUzMWZjZDhiZTNhZmQyZjE=",
          "seg": 1397
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j14-rayo-majadahonda-of-1397.mp4"
      },
      {
        "clip": "of-c05",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 6,
        "nota": "Sin TV (el tramo de Hudl no baja), vista sólo en la táctica: min 25, Raúl Hernández (11) entra con la pierna sobre Aguado (3) unos 5 m dentro de nuestro campo en el carril de la cámara y Aguado cae (1488-1490), el Castilla la pone en juego en corto unos segundos después (1497-1499). Entre: 5 blancos claramente por delante del balón hacia su portería más el portero (fuera de imagen), otro blanco a unos 5 m del balón por delante casi a su altura no lo cuento (podría ser 7), no cuento al 11.",
        "minuto": "24'58\" (táctica 24:49)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjBkOGM4MGUzMWZjZDhiZTNhZmQyZjE=",
          "seg": 1496
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j14-rayo-majadahonda-of-1496.mp4"
      },
      {
        "clip": "of-c06",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 8,
        "nota": "Min 28 (TV 27:04): tras un saque de banda de Fortea (2) en la banda lejana, Sina (24) entra por detrás a Rober (20) a unos 30 m de nuestra portería y 10-15 m dentro de la banda lejana (carril derecho, no centro como dice Hudl), Rober queda en el suelo y Aguado (3) recoge el balón con la mano, el saque no se ve. Entre: el Rayo tenía a casi todos alrededor del balón, sólo 2 blancos más cerca de nuestra portería que el balón, cuento 7 de campo más el portero sin el 24, uno de ellos a 4-5 m casi a la altura del balón (podría ser 7), en la táctica el instante es 1611 (desfase d ≈ −15).",
        "minuto": "27'04\" (táctica 26:54)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjBkOGM4MGUzMWZjZDhiZTNhZmQyZjE=",
          "seg": 1622
        },
        "jugador": "Roberto Martín",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j14-rayo-majadahonda-of-1622.mp4"
      },
      {
        "clip": "of-c07",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 10,
        "nota": "Min 30 (TV 29:32): Cestero (6) conduce unos 10-12 m dentro del campo del Rayo y Manín (19) le entra en plancha, Cestero cae y el árbitro para el juego (no es frontal ni en el último tercio como dice la propuesta, es junto al círculo central, en la frontera entre el carril central y el derecho, el saque no se ve). Entre: los otros 9 de campo del Rayo están más cerca de su portería que el balón más el portero, dos de ellos a unos 6-8 m por delante en la banda lejana, los cuento (desfase d ≈ −14).",
        "minuto": "29'32\" (táctica 29:23)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjBkOGM4MGUzMWZjZDhiZTNhZmQyZjE=",
          "seg": 1770
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j14-rayo-majadahonda-of-1770.mp4"
      },
      {
        "clip": "of-c08",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 5,
        "nota": "Min 33 (TV 33:01-33:02): Ciria (17) conduce junto a la banda de la cámara unos 8 m dentro de nuestro campo y David del Pozo (6) lo agarra por detrás y lo tira, el balón se va hacia la banda y Aguado (3) saca rápido en corto (TV 33:04) para seguir la jugada con Rober y Ciria. Entre: 3 blancos en su campo más el portero, más un décimo blanco que no sale en la táctica y que por descarte está en su campo (lo cuento), el resto del Rayo estaba por delante del balón (desfase d ≈ −14).",
        "minuto": "33'01\" (táctica 32:52)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjBkOGM4MGUzMWZjZDhiZTNhZmQyZjE=",
          "seg": 1979
        },
        "jugador": "Alexis Ciria",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j14-rayo-majadahonda-of-1979.mp4"
      },
      {
        "clip": "def-c02",
        "lado": "defensivo",
        "zona": "campo rival",
        "carril": "derecha",
        "distancia": "media",
        "entre": 1,
        "nota": "T1 35:12 (min 36). Ale Díez (3) conduce pegado a la banda de la cámara y Leiva (11) lo derriba junto a la línea de fondo, fuera del área del Castilla cerca del banderín (falta lateral sin ángulo de tiro). entre = sólo Mestre, que está sobre la línea, el central más retrasado queda hacia el área pequeña a la altura aproximada del balón y no lo cuento (dudoso).",
        "minuto": "35'11\" (táctica 35:02)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjBkOGM4MGUzMWZjZDhiZTNhZmQyZjE=",
          "seg": 2109
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j14-rayo-majadahonda-def-2109.mp4"
      },
      {
        "clip": "of-c09",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 5,
        "nota": "Min 38 (TV 37:14): tras un balón dividido de cabeza en la banda lejana, David del Pozo (6) derriba a Fortea (2) unos 8-10 m dentro del campo del Rayo, a pocos metros de la banda, el juego sigue un par de segundos hasta que el árbitro lo para (Ale Díez protesta con los brazos abiertos a las 37:17) y el saque no se ve. Entre: 4 blancos claramente más cerca de su portería que el balón (Ale Díez, el 4, el 5 y uno más en la banda lejana) más el portero, 3 blancos en el racimo a la altura del balón no los cuento, en la táctica el racimo se ve pequeño y oscuro y el instante sale por el gesto de protesta del 3 (2225, d ≈ −14, dudoso ±1).",
        "minuto": "37'15\" (táctica 37:05)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjBkOGM4MGUzMWZjZDhiZTNhZmQyZjE=",
          "seg": 2233
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j14-rayo-majadahonda-of-2233.mp4"
      },
      {
        "clip": "of-c10",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 7,
        "nota": "Min 39 (TV 38:48-38:49): Cestero (6) pelea el balón con Tarsi Aguado (18) unos 5-10 m dentro del campo del Rayo y cae, el juego sigue un par de segundos con un blanco conduciendo y el árbitro lo para hacia las 38:52 (Hudl: amarilla al 18, no se ve en las imágenes). Entre: 6 blancos claramente más cerca de su portería que el balón más el portero (fuera de imagen), no cuento al 18 ni a los dos blancos a la altura del balón, carril entre centro e izquierda (algo hacia la banda de la cámara).",
        "minuto": "38'49\" (táctica 38:39)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjBkOGM4MGUzMWZjZDhiZTNhZmQyZjE=",
          "seg": 2327
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j14-rayo-majadahonda-of-2327.mp4"
      },
      {
        "clip": "of-c11",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 9,
        "nota": "Min 46 (TV 45:45): Cestero (6) recibe junto a la esquina de nuestra área por la banda lejana y Tarsi Aguado (18) le entra, Rober sigue un segundo con el balón y el árbitro señala a las 45:47, Cestero coloca el balón (Hudl: la saca en corto a Joan). Entre: por descarte, todo el Rayo menos el 18 y Manín (19, por detrás del balón) = 8 de campo más el portero, la táctica está muy lejos y no deja contar uno a uno (Jeremy Jorge, 10, casi a la altura del balón, lo cuento), seg_tactica aproximado ±2.",
        "minuto": "45'45\" (táctica 45:37)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjBkOGM4MGUzMWZjZDhiZTNhZmQyZjE=",
          "seg": 2750
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j14-rayo-majadahonda-of-2750.mp4"
      },
      {
        "clip": "def-c03",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 7,
        "nota": "T2 46:41 (min 47). Ciria (17) derriba a David del Pozo (6) en la salida del Rayo, por el centro unos 15-20 m dentro de su campo (límite entre campo propio y medio campo). entre = 6 granates entre el balón y el medio campo (Rober y Joan entre ellos) + Mestre, que no sale en imagen, y 3 granates quedan por delante del balón.",
        "minuto": "46'41\" (táctica 46:32)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjBkOGM4MGUzMWZjZDhiZTNhZmQyZjE=",
          "seg": 2806
        },
        "jugador": "Alexis Ciria",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j14-rayo-majadahonda-def-2806.mp4"
      },
      {
        "clip": "of-c12",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 9,
        "nota": "Min 49 (TV 48:59): Aguado (3) conduce pegado a la banda lejana y Raúl Hernández (11) lo derriba justo pasada la línea de medio campo, ya en campo del Rayo, el árbitro para el juego enseguida y Hudl la saca Ciria en corto para seguir jugando. Entre: todo el Rayo menos el 11 y Manín (19, por detrás del balón) = 8 de campo más el portero, dudoso Jeremy Jorge (10) en el círculo central sólo unos metros por delante del balón (lo cuento, sin él serían 8).",
        "minuto": "48'59\" (táctica 48:50)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjBkOGM4MGUzMWZjZDhiZTNhZmQyZjE=",
          "seg": 2944
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j14-rayo-majadahonda-of-2944.mp4"
      },
      {
        "clip": "def-c04",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 9,
        "nota": "T2 51:03 (min 52). Tras el disparo de Fortuny que para Álvarez, Aguado (3) entra en el rechace dentro del área pequeña y arrolla a Sina (24), el árbitro pita falta en ataque y saca el Rayo desde su área. entre = todo el Castilla menos Aguado y Fortuny (que está más cerca de la portería rival), es decir 8 de campo + Mestre, por descarte porque en la táctica sólo se ve el racimo del área y el segundo exacto es aproximado (±1).",
        "minuto": "51'03\" (táctica 50:55)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjBkOGM4MGUzMWZjZDhiZTNhZmQyZjE=",
          "seg": 3068
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j14-rayo-majadahonda-def-3068.mp4"
      },
      {
        "clip": "def-c05",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 5,
        "nota": "T2 52:19 (min 53). Rober (20) va al suelo a por el balón ante Jeremy Jorge (10) unos 15 m dentro del campo del Rayo, en el carril de la cámara (izquierda del Rayo), el juego sigue un par de segundos con Fortea y el árbitro lo para a las 52:22-52:24, Fortea devuelve el balón. entre = Joan (5) y otros 3 granates por detrás del balón + Mestre, dos granates más quedan casi a la altura del balón y no los cuento (podría ser 6-7).",
        "minuto": ""
      },
      {
        "clip": "of-c13",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 8,
        "nota": "Min 53 (TV 52:48): balón largo del Rayo a la banda lejana y Joan (5) y Manín (19) chocan en el salto a unos 30 m de nuestra portería, Joan queda en el suelo y Manín sigue con el balón hacia el área hasta que el árbitro lo para, Cestero saca la falta (Hudl). Entre: 7 blancos de campo claramente más cerca de su portería que el balón más el portero (fuera de imagen), no cuento a Manín ni a Jeremy Jorge (10, por detrás), falta uno del Rayo que no se ve (podría ser 9).",
        "minuto": "52'49\" (táctica 52:40)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjBkOGM4MGUzMWZjZDhiZTNhZmQyZjE=",
          "seg": 3174
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j14-rayo-majadahonda-of-3174.mp4"
      },
      {
        "clip": "of-c14",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 8,
        "nota": "Min 56 (TV 55:23): Fortuny (10) recibe de Fortea junto a la banda de la cámara, unos metros pasado el medio campo ya en campo del Rayo, y Óscar Mesa (17) lo agarra y lo tira, el árbitro pita enseguida (Fortuny y otro granate protestan con los brazos en alto). Entre: 7 blancos de campo más cerca de su portería que el balón más el portero, no cuento al 17 ni a los dos que quedan por detrás, dudoso uno junto al círculo central casi a la altura del balón (lo cuento, sin él 7).",
        "minuto": "55'24\" (táctica 55:15)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjBkOGM4MGUzMWZjZDhiZTNhZmQyZjE=",
          "seg": 3329
        },
        "jugador": "Pol Fortuny",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j14-rayo-majadahonda-of-3329.mp4"
      },
      {
        "clip": "of-c15",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 4,
        "nota": "Min 60 (TV 59:12-59:13): Fortuny (10) conduce en el círculo central, unos metros pasado el medio campo, y Sina (24) le entra y lo derriba, Fortuny queda sentado en el suelo y el árbitro pita (se para el juego antes de sacar). Entre: 3 de campo del Rayo claramente más cerca de su portería (dos hacia la banda lejana y Jeremy Jorge en la cercana) más el portero, no cuento a Sina ni al blanco que está a la altura del balón, el resto del Rayo queda por detrás tras su presión (dudoso ±1).",
        "minuto": "59'13\" (táctica 59:04)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjBkOGM4MGUzMWZjZDhiZTNhZmQyZjE=",
          "seg": 3558
        },
        "jugador": "Pol Fortuny",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j14-rayo-majadahonda-of-3558.mp4"
      },
      {
        "clip": "of-c16",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "izquierda",
        "distancia": "media",
        "entre": 8,
        "nota": "Min 64 (TV 63:17-63:18): Ciria da a Leiva (11) pegado a la banda lejana a unos 30 m de la línea de fondo y lo derriban en la disputa junto a la línea, Hudl dice Ale Díez (3) con amarilla pero en la TV en la disputa se ven Raúl Hernández (11) y otro blanco. Entre: 7 de campo del Rayo más cerca de su línea de fondo (6, 3, 18, tres en el área y Jeremy Jorge en el borde del área en la cercana) más el portero, coinciden TV y táctica, no cuento a los dos blancos de la disputa ni al 7, que queda por detrás.",
        "minuto": "63'18\" (táctica 63:09)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjBkOGM4MGUzMWZjZDhiZTNhZmQyZjE=",
          "seg": 3803
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j14-rayo-majadahonda-of-3803.mp4"
      },
      {
        "clip": "of-c17",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 5,
        "nota": "Min 72 (TV 71:06-71:07): tras despejar el Castilla un córner del Rayo, Yáñez (7) se lleva el rechace en la media luna de nuestra área y lo derriban (Hudl dice Calçada (7), en la TV en la disputa están un blanco y Jeremy Jorge (10), que se queda el balón), Yáñez queda en el suelo y el juego se para. Entre: 3 del Rayo por delante del balón a la vista más uno que se deduce atrás fuera de plano y el portero (no se ven en la táctica), los cuatro que seguían en nuestra área y los dos de la disputa no cuentan (dudoso ±1).",
        "minuto": "71'07\" (táctica 70:59)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjBkOGM4MGUzMWZjZDhiZTNhZmQyZjE=",
          "seg": 4272
        },
        "jugador": "Daniel Yáñez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j14-rayo-majadahonda-of-4272.mp4"
      },
      {
        "clip": "def-c06",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 3,
        "nota": "T2 75:45 (min 76). Tras la salida de Mestre, Óscar (21) conduce por la banda de enfrente y choca con Yuya (14), el árbitro pita falta del Castilla unos 8-10 m dentro del campo del Rayo, pegada a su banda derecha, con Yuya en el suelo. entre = 2 granates por detrás del balón (el central que se queda en el círculo de su campo y otro junto a la banda) + Mestre, un tercero queda 2-3 m por detrás del grupo casi a la altura del balón y no lo cuento (podría ser 4, segundo de la táctica ±1).",
        "minuto": "75'47\" (táctica 75:38)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjBkOGM4MGUzMWZjZDhiZTNhZmQyZjE=",
          "seg": 4552
        },
        "jugador": "Oscar Naasei",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j14-rayo-majadahonda-def-4552.mp4"
      },
      {
        "clip": "def-c07",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 9,
        "nota": "T2 76:41 (min 77). Sina (24) conduce por el carril del lado de la cámara (izquierda del Rayo) y Rachad (9) lo derriba por detrás a unos 3-5 m del medio campo, dentro del campo del Rayo. entre = todo el Castilla salvo Rachad está por detrás del balón: 7 granates claros + Mestre + uno que sale de imagen por la izquierda (en el segundo anterior se ven los 10), otro granate queda casi en la línea de medio campo, pocos metros por detrás del balón, y no lo cuento (podría ser 10).",
        "minuto": "76'41\" (táctica 76:33)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjBkOGM4MGUzMWZjZDhiZTNhZmQyZjE=",
          "seg": 4606
        },
        "jugador": "Rachad Fettal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j14-rayo-majadahonda-def-4606.mp4"
      },
      {
        "clip": "of-c18",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 4,
        "nota": "Min 82 (TV 81:36-81:37): Fortea recupera y da a Yáñez (7), que conduce justo a la derecha del círculo central, unos 10-15 m pasado el medio campo, y David del Pozo (6) lo derriba entre dos blancos, Yáñez queda en el suelo. Hudl da el saque a Cestero unos 19 s después. Entre: 3 de campo del Rayo claramente más cerca de su portería más el portero, no cuento a los de la disputa ni a Jeremy Jorge (10), que está en la cercana a la altura del balón, dudo de un cuarto blanco en la banda lejana casi a la altura del balón (no lo cuento).",
        "minuto": "81'37\" (táctica 81:29)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjBkOGM4MGUzMWZjZDhiZTNhZmQyZjE=",
          "seg": 4902
        },
        "jugador": "Daniel Yáñez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j14-rayo-majadahonda-of-4902.mp4"
      },
      {
        "clip": "of-c19",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "centro",
        "distancia": "media",
        "entre": 5,
        "nota": "Min 85 (TV 84:05-84:06): Joan mete el balón a Yáñez (7), que conduce de frente a unos 25-28 m de la portería del Rayo, unos metros por fuera de la media luna, y lo derriban entre Óscar Mesa (17) y David del Pozo (6), el árbitro señala a las 84:08 y Fortea (2) la saca rápido en corto a las 84:09, acaba en pérdida de Rachad y amarilla a Joan. Entre: 4 de campo del Rayo entre el balón y el área más el portero, dudo de un blanco casi a la altura del balón y de Jeremy Jorge (10) en la cercana (no los cuento), la propuesta decía frontal pero está lejos del borde del área y sin tiro claro.",
        "minuto": "84'05\" (táctica 83:57)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjBkOGM4MGUzMWZjZDhiZTNhZmQyZjE=",
          "seg": 5050
        },
        "jugador": "Daniel Yáñez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j14-rayo-majadahonda-of-5050.mp4"
      },
      {
        "clip": "def-c08",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 3,
        "nota": "T2 84:17 (min 85). Tras el robo de Yuya en la frontal del Rayo, Joan (5) derriba por detrás a Gonzalo Calçada (7) unos 15 m dentro del campo del Rayo por el centro, el árbitro deja seguir (Jeremy Jorge se queda el balón y lo rodean Rachad y Martínez), para el juego a las 84:22-84:23 y saca amarilla a Joan, la TV no enseña el saque. entre = 2 granates por detrás del balón (uno cerca del círculo central y otro en el carril lejano, éste dudoso) + Mestre, en la táctica se ven los 10 de campo y uno pegado a la acción queda a la altura del balón y no lo cuento (podría ser 4).",
        "minuto": "84'17\" (táctica 84:08)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjBkOGM4MGUzMWZjZDhiZTNhZmQyZjE=",
          "seg": 5062
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j14-rayo-majadahonda-def-5062.mp4"
      },
      {
        "clip": "of-c20",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 7,
        "nota": "Min 87 (TV 86:56): Joan (5) conduce pegado a la banda de la cámara a la altura del borde de nuestra área y Gonzalo Calçada (7) le derriba, el juego sigue unos segundos con balón del Rayo y el árbitro vuelve a señalar la falta hacia las 87:00. Entre: en la táctica (d ≈ −18) hay 5-6 blancos claramente más cerca de su portería que el balón y otros fuera de plano por la derecha, más el portero, no cuento a Calçada ni a los dos blancos a la altura del balón o más atrás (dudoso entre 6 y 8).",
        "minuto": "86'56\" (táctica 86:48)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjBkOGM4MGUzMWZjZDhiZTNhZmQyZjE=",
          "seg": 5221
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j14-rayo-majadahonda-of-5221.mp4"
      },
      {
        "clip": "of-c21",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "derecha",
        "distancia": "media",
        "entre": 9,
        "nota": "Min 88 (TV 87:32): Yáñez (7) conduce por el carril de la cámara hacia el área del Rayo y Jeremy Jorge (10) le derriba a unos 30-33 m de la línea de fondo, fuera del área, falta con amarilla según Hudl (la tarjeta no se ve en las imágenes). Entre: 8 blancos de campo más cerca de su portería que el balón (casi todo el Rayo replegado en su área y alrededores) más el portero, sólo queda por detrás un blanco junto al círculo central, no cuento a Jeremy Jorge (dudoso 8-9 por la perspectiva).",
        "minuto": "87'33\" (táctica 87:24)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjBkOGM4MGUzMWZjZDhiZTNhZmQyZjE=",
          "seg": 5258
        },
        "jugador": "Daniel Yáñez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j14-rayo-majadahonda-of-5258.mp4"
      },
      {
        "clip": "def-c09",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 5,
        "nota": "T2 88:24 (min 89). Con el Castilla atacando por la banda de la cámara, Óscar Mesa roba a Fortea y Jeremy Jorge (10) sale con el balón junto al lateral del área del Rayo, Cestero (6) lo derriba a la altura de la línea del área entre ésta y la banda (izquierda del Rayo) y el árbitro señala falta a favor del Rayo, la TV no enseña el saque. entre = 3 granates claramente por detrás del balón (Martínez 16 entre ellos) + uno que no sale en la táctica (se ven 9 de campo, el que falta estaría en su campo, por descarte) + Mestre, uno junto al árbitro queda a la altura de la línea del área y no lo cuento (podría ser 6).",
        "minuto": "88'24\" (táctica 88:16)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjBkOGM4MGUzMWZjZDhiZTNhZmQyZjE=",
          "seg": 5309
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j14-rayo-majadahonda-def-5309.mp4"
      },
      {
        "clip": "of-c22",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 3,
        "nota": "Min 90 (TV 89:01): tras el saque largo de Álvarez Joan cabecea hacia Rachad (9) y Sina (24) le entra por detrás unos 10-15 m dentro de nuestro campo, en el carril de la cámara, el árbitro deja seguir (Meso pierde el balón y lo conduce Sina) y para el juego a las 89:08 señalando la falta a favor del Castilla. Entre: el Rayo estaba adelantado tras su saque, sólo 2 blancos claramente más cerca de su portería que el balón (uno pasado el medio campo y otro junto al círculo central) más el portero, Dani Ramos (4) queda a la altura del balón y no lo cuento.",
        "minuto": "89'01\" (táctica 88:53)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjBkOGM4MGUzMWZjZDhiZTNhZmQyZjE=",
          "seg": 5346
        },
        "jugador": "Rachad Fettal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j14-rayo-majadahonda-of-5346.mp4"
      },
      {
        "clip": "of-c23",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "centro",
        "distancia": "frontal",
        "entre": 7,
        "nota": "Min 94 (TV 93:40-93:41): tras el tiro de Yáñez rebotado Cestero (6) recupera el rechace en la frontal y David del Pozo (6) le derriba justo fuera del área, a la altura de la media luna algo escorado hacia la banda de la cámara, el saque no se ve en las imágenes. Entre: 6 blancos de campo dentro del área o en su línea más el portero, contados sobre todo con la TV porque en la táctica (d ≈ −19) el racimo se ve pequeño y lejos, no cuento a del Pozo ni a otro blanco a la altura del balón y quedan por detrás el 7 y el 10 (dudoso 6-8).",
        "minuto": "90+3'41\" (táctica 93:32)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjBkOGM4MGUzMWZjZDhiZTNhZmQyZjE=",
          "seg": 5626
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j14-rayo-majadahonda-of-5626.mp4"
      }
    ]
  },
  {
    "jornada": "J15",
    "rival": "Real Jaén",
    "local": true,
    "fecha": "2026-12-06",
    "resultado": "0-0",
    "clips": "Hudl · Castilla · «2026-12-06 Real Madrid Castilla - Real Jaén 0 - 0» (timeline de Sportscode) y la cámara táctica J 15 RM CASTILLA - REAL JAEN.mov",
    "notas": [
      "Sale del timeline de Sportscode subido a Hudl —minuto, quién la hace, sobre quién y la tarjeta— y cada falta se mira después en la retransmisión y en la cámara táctica del club: zona, carril, distancia, defensores y la nota salen de la imagen.",
      "El campo se cuenta siempre hacia la portería que ataca quien saca la falta."
    ],
    "id": "j15-real-jaen",
    "faltas": [
      {
        "clip": "of-c01",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 10,
        "nota": "Falta de Siverio (9) sobre Joan (5) en un duelo aéreo tras saque de banda, justo en campo propio pegado a la línea divisoria y cerca de la banda derecha (TV 0:51), y Cestero la saca en corto para seguir la circulación. En la táctica los 9 de campo del Jaén más el portero quedan por delante del balón (3 de ellos sólo 3-5 m, casi a su altura, si se descuentan serían 7).",
        "minuto": "0'50\" (táctica 0:55)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjE2NmY1OTlmMzBjMDYyNWM2N2M4Y2Y=",
          "seg": 48
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j15-real-jaen-of-48.mp4"
      },
      {
        "clip": "of-c02",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 8,
        "nota": "Entrada de Caballero (8) sobre Aguado (3) recién pasada la línea divisoria (TV 1:14), el árbitro deja seguir un par de segundos, para el juego y Cestero la saca en corto para seguir la circulación. En la táctica la falta queda a unos 16-18 m de la banda izquierda (Hudl dice centro en la falta pero izquierda en el saque) y hay 8 del Jaén por delante del balón con el portero, más uno casi a su altura que no cuento.",
        "minuto": "1'14\" (táctica 1:18)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjE2NmY1OTlmMzBjMDYyNWM2N2M4Y2Y=",
          "seg": 72
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j15-real-jaen-of-72.mp4"
      },
      {
        "clip": "def-c01",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 4,
        "nota": "Falta del Castilla (Hudl: 16 Martínez sobre 6 José Álvarez, dorsales no legibles en la TV) a las 02:31 de la TV en campo del Jaén unos 15 m pasada la divisoria, carril izquierdo del Jaén algo hacia el centro, con el jaenero en el suelo (táctica 153-154) y Meso (22) al lado. En la táctica entre balón y portería del Castilla quedan Navarro y 3 blancos claramente por detrás del balón (uno en la izquierda de nuestra defensa, uno en el círculo central y el lateral derecho abierto), con otros dos blancos a unos 2 m por delante del balón en la derecha, a su altura, no contados (dudosos). El saque no se ve en las imágenes.",
        "minuto": "2'31\" (táctica 2:35)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjE2NmY1OTlmMzBjMDYyNWM2N2M4Y2Y=",
          "seg": 149
        },
        "jugador": "Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j15-real-jaen-def-149.mp4"
      },
      {
        "clip": "def-c02",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 3,
        "nota": "No hay imágenes de TV de esta jugada (sólo táctica). Tras el ataque del Castilla por la derecha, a unos 25-30 m de la portería del Jaén y a medio camino entre el centro y su banda izquierda, choque de un blanco (Hudl: 6 Cestero sobre 19 Keita) con dos jaeneros pidiendo falta con los brazos abiertos y el juego parado hacia el segundo 302. Con el Castilla volcado arriba sólo quedan detrás del balón Navarro (fuera de plano, la cámara no baja a nuestra área pero se ven los 10 de campo) y 2 blancos claros (el que está abierto a la derecha y el 21 junto al círculo central), con dos más a la altura del balón no contados (uno en la izquierda a 3-4 m por delante, dudoso, y otro abierto a la derecha). El saque no se ve con claridad.",
        "minuto": "4'56\" (táctica 5:00)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjE2NmY1OTlmMzBjMDYyNWM2N2M4Y2Y=",
          "seg": 294
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j15-real-jaen-def-294.mp4"
      },
      {
        "clip": "def-c03",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 9,
        "nota": "Falta de Carvajal (19, se ve en la TV) sobre Alejandro Pérez (24) a las 05:25 de la TV cuando el 24 conducía pegado a la banda derecha del Jaén a unos 25-30 m de su portería, con Ciria (17) también encima. El Jaén la saca rápido en corto hacia las 05:32 (Hudl: Pérez para Jaume Pol, que conduce y lanza en largo a Siverio). En la táctica el Castilla presiona arriba y todos sus jugadores menos los dos que están encima del balón (Carvajal, que la comete, y Ciria, a su altura, no contados) quedan entre balón y portería: 8 de campo más Navarro.",
        "minuto": "5'24\" (táctica 5:29)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjE2NmY1OTlmMzBjMDYyNWM2N2M4Y2Y=",
          "seg": 322
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j15-real-jaen-def-322.mp4"
      },
      {
        "clip": "def-c04",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 4,
        "nota": "Tras el saque largo de la falta de Morillas, duelo aéreo de Óscar (Hudl: 21 sobre 9 Siverio, dorsales no legibles) a las 12:02 de la TV sobre la divisoria, en el carril izquierdo del Jaén a unos 15 m de la banda, y el jaenero queda en el suelo (táctica 727-728). Entre balón y portería del Castilla quedan Navarro y 3 blancos (uno en la izquierda de nuestra defensa, uno por dentro y otro a unos 4-5 m por detrás del duelo en la derecha, este algo dudoso), sin contar a otro blanco pegado al duelo a la altura del balón. El saque no se ve en las imágenes.",
        "minuto": "12'02\" (táctica 12:07)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjE2NmY1OTlmMzBjMDYyNWM2N2M4Y2Y=",
          "seg": 720
        },
        "jugador": "Oscar Naasei",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j15-real-jaen-def-720.mp4"
      },
      {
        "clip": "of-c03",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "derecha",
        "distancia": "media",
        "entre": 10,
        "nota": "Tras un córner corto en la derecha, Meso (22) conduce hacia dentro y Keita (19) le derriba justo en la esquina derecha del área, en el borde y escorado (TV 13:43-13:44), el árbitro pita falta (protesta Keita) en el borde del área. En la táctica los 9 de campo del Jaén y el portero quedan más cerca de su línea de fondo que el balón (todos metidos en el área por el córner), y la dejo en media por el ángulo aunque está casi al borde del área.",
        "minuto": "13'43\" (táctica 13:48)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjE2NmY1OTlmMzBjMDYyNWM2N2M4Y2Y=",
          "seg": 821
        },
        "jugador": "Dani Meso",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j15-real-jaen-of-821.mp4"
      },
      {
        "clip": "def-c05",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 3,
        "nota": "Falta del Castilla (Hudl: 5 Joan sobre 9 Siverio, dorsales no legibles) a las 16:56 de la TV, recién pasada la divisoria en campo del Castilla y por el centro, tras la secuencia del saque de puerta de Morillas, con el jaenero en el suelo junto al círculo central (táctica 1019). Entre balón y portería del Castilla quedan Navarro (fuera de plano en ese segundo, visible en su frontal segundos antes) y 2 blancos (uno por dentro unos 7 m por detrás y otro en la izquierda unos 4 m por detrás, este algo dudoso), sin contar al que comete ni al blanco a la altura del balón. El saque no se ve en las imágenes.",
        "minuto": "16'56\" (táctica 17:00)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjE2NmY1OTlmMzBjMDYyNWM2N2M4Y2Y=",
          "seg": 1014
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j15-real-jaen-def-1014.mp4"
      },
      {
        "clip": "def-c06",
        "lado": "defensivo",
        "zona": "campo rival",
        "carril": "izquierda",
        "distancia": "media",
        "entre": 5,
        "nota": "Falta de Aguado (3, se ve en la repetición) sobre Keita (19, sentado junto al banquillo a las 18:54) a las 18:42 de la TV, en campo del Castilla a unos 35-40 m de su portería y a 10-15 m de la banda del banquillo, que en la táctica es la derecha del Castilla (izquierda del Jaén, Hudl la da por la otra banda). En la táctica quedan 4 blancos y Navarro más cerca de la portería que el balón (uno a la altura del balón no contado) y el saque (centro según Hudl) cae fuera de las imágenes.",
        "minuto": "18'45\" (táctica 18:50)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjE2NmY1OTlmMzBjMDYyNWM2N2M4Y2Y=",
          "seg": 1123
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j15-real-jaen-def-1123.mp4"
      },
      {
        "clip": "of-c04",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 8,
        "nota": "Keita (19) derriba a Yáñez (7) pegado a la banda derecha unos 15-20 m dentro de nuestro campo cuando salía conduciendo tras la recuperación de Fortea (TV 19:16, en el límite entre campo propio y medio campo), Fortea la saca y el Castilla reinicia por dentro. En la táctica quedan 7 de campo del Jaén y el portero por delante del balón y uno a su altura en el carril izquierdo que no cuento (antes, en el segundo 1136, hay otro derribo parecido en la misma zona que no es esta falta).",
        "minuto": "19'16\" (táctica 19:20)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjE2NmY1OTlmMzBjMDYyNWM2N2M4Y2Y=",
          "seg": 1154
        },
        "jugador": "Daniel Yáñez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j15-real-jaen-of-1154.mp4"
      },
      {
        "clip": "def-c07",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 5,
        "nota": "Entrada en plancha de Ciria (17) sobre Fuentes (16) a las 21:43 de la TV, tras perder Aguado el balón en el ataque del Castilla, junto a la banda derecha del Jaén a la altura del borde de su área (unos 18-20 m de su línea de fondo), y Ciria protesta al árbitro. En la táctica quedan 4 blancos y Navarro más cerca de su portería que el balón (uno casi a la altura del balón, en duda, no contado) y el saque no se ve en las imágenes.",
        "minuto": "21'42\" (táctica 21:47)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjE2NmY1OTlmMzBjMDYyNWM2N2M4Y2Y=",
          "seg": 1300
        },
        "jugador": "Alexis Ciria",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j15-real-jaen-def-1300.mp4"
      },
      {
        "clip": "of-c05",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 8,
        "nota": "Mano de Dani Rodríguez (23) del Jaén al disputar el balón largo de Pol dentro del círculo central, recién pasado a nuestro campo y algo escorado a la derecha (TV 22:14, los blancos piden la mano y el árbitro la señala a las 22:16), Joan la pone en juego rápido y Cestero filtra hacia Meso. En la táctica quedan 7 de campo del Jaén y el portero por delante del balón y un octavo a unos 3 m casi a su altura que no cuento (el desfase sale aquí ≈ +5 s sobre la TV, no −18 como estimaba la ventana).",
        "minuto": "22'14\" (táctica 22:18)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjE2NmY1OTlmMzBjMDYyNWM2N2M4Y2Y=",
          "seg": 1332
        },
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j15-real-jaen-of-1332.mp4"
      },
      {
        "clip": "def-c08",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 4,
        "nota": "Ciria (17) pierde el balón ante Caballero (8) y le derriba por detrás a las 30:37 de la TV, recién pasada la divisoria en campo del Jaén y por su carril derecho (izquierdo del Castilla), el árbitro da ventaja (Siverio sigue la jugada) y luego amonesta a Ciria (amarilla según Hudl, la tarjeta no sale en las imágenes). En la táctica quedan 3 blancos y Navarro por detrás del balón (uno casi en la divisoria, un poco por delante, no contado) y como hubo ventaja no hay saque de falta en las imágenes.",
        "minuto": "30'38\" (táctica 30:43)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjE2NmY1OTlmMzBjMDYyNWM2N2M4Y2Y=",
          "seg": 1838
        },
        "jugador": "Alexis Ciria",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j15-real-jaen-def-1838.mp4"
      },
      {
        "clip": "of-c06",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "izquierda",
        "distancia": "media",
        "entre": 9,
        "nota": "Dani Rodríguez (23) agarra y derriba a Cestero (6) tras el pase de Ciria (17) por la izquierda, a unos 30-35 m de la portería del Jaén entre el área y el círculo central (TV 35:22-35:23), y los dos quedan tendidos con el juego parado para atenderles. En la táctica (desfase −34) la falta queda en el carril izquierdo a unos 32-35 m de la línea de fondo (límite entre media y lejana) con 8 jaeneros de campo y el portero más cerca de su portería que el balón (el que comete y uno por detrás no contados), y tras la pausa se ve hacia el segundo 2126-2129 la colocación para el saque con jugadores en el área.",
        "minuto": "35'22\" (táctica 34:50)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjE2NmY1OTlmMzBjMDYyNWM2N2M4Y2Y=",
          "seg": 2120
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j15-real-jaen-of-2120.mp4"
      },
      {
        "clip": "def-c09",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 3,
        "nota": "Falta de Cestero (6, Hudl, dorsal no legible) sobre Keita (19), que queda en el suelo a las 37:11 de la TV tras conducir por el carril izquierdo del Jaén, unos 10-15 m pasada la divisoria en campo del Castilla y a unos 10-15 m de la banda del banquillo. En la táctica sólo quedan 2 blancos y Navarro claramente por detrás del balón (otro defensor en el lado contrario está a la altura del balón, en duda, no contado) y el saque no sale en las imágenes.",
        "minuto": "37'10\" (táctica 36:39)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjE2NmY1OTlmMzBjMDYyNWM2N2M4Y2Y=",
          "seg": 2228
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j15-real-jaen-def-2228.mp4"
      },
      {
        "clip": "def-c10",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 3,
        "nota": "Falta en ataque de Martínez (16, Hudl, dorsal no legible) sobre Caballero (8) dentro del área del Jaén, entre el punto de penalti y el área pequeña, a las 46:11 de la TV tras el centro de Yáñez (7) en la jugada del córner, el jaenero queda en el suelo y el árbitro la pita como falta a favor del Jaén. En la táctica sólo quedan claramente por detrás 2 blancos y Navarro (adelantado cerca del centro del campo) y otros 4 blancos rondan la línea del área 1-2 m más atrás que el balón, en duda y no contados, el saque no sale en las imágenes.",
        "minuto": "46'10\" (táctica 45:48)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjE2NmY1OTlmMzBjMDYyNWM2N2M4Y2Y=",
          "seg": 2778
        },
        "jugador": "Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j15-real-jaen-def-2778.mp4"
      },
      {
        "clip": "of-c07",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 6,
        "nota": "Tras recuperar Fortea (2) junto a nuestra área, conduce por la banda derecha y al llegar a la línea divisoria, a unos 10-15 m de la banda, le encierran dos jaeneros y José Álvarez (6, Hudl, dorsal no legible) le derriba (TV 56:44), el asistente levanta la bandera y el árbitro enseña amarilla a las 56:46-56:47 mientras un blanco ya coloca el balón para sacar rápido. En la táctica (desfase −35) quedan 5 jaeneros de campo y el portero más cerca de su portería que el balón (3 por detrás y los 2 que presionaban a la altura del balón no contados, la cuenta es dudosa por la distancia y podría ser 6-7).",
        "minuto": "56'41\" (táctica 56:20)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjE2NmY1OTlmMzBjMDYyNWM2N2M4Y2Y=",
          "seg": 3409
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j15-real-jaen-of-3409.mp4"
      },
      {
        "clip": "def-c11",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 4,
        "nota": "Tras perder Yáñez (7) el balón en la derecha, Keita (19) conduce y Meso (22, se lee D. MESONERO) le derriba sobre la línea divisoria junto al círculo central (TV 57:36) y el árbitro le enseña la ROJA directa a las 57:38-57:39, confirmando a Hudl. En la táctica (desfase −34) la falta queda en el borde derecho del círculo central, casi por el centro (Hudl la pone en la izquierda del Jaén), con sólo 3 blancos de campo y Navarro claramente más cerca de nuestra portería que el balón (uno sobre la línea en la derecha, a la altura del balón, no contado) y el saque no se ve en las imágenes.",
        "minuto": "57'36\" (táctica 57:15)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjE2NmY1OTlmMzBjMDYyNWM2N2M4Y2Y=",
          "seg": 3464
        },
        "jugador": "Dani Meso",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j15-real-jaen-def-3464.mp4"
      },
      {
        "clip": "def-c12",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 7,
        "nota": "Tras el pase largo de Jaume Pol, Ciria (17) derriba a Fuentes (16) pegado a la banda derecha del Jaén unos 12-15 m dentro de nuestro campo (TV 61:55, el jaenero queda en el suelo y el juego se para hacia 61:58), y el Jaén la saca rápido en corto por la banda (Hudl: Moyano para Alejandro Pérez). En la táctica (desfase −36) quedan 6 blancos de campo y Navarro más cerca de nuestra portería que el balón, uno de ellos sólo 3-4 m por detrás del balón (si se descuenta serían 6).",
        "minuto": "61'54\" (táctica 61:32)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjE2NmY1OTlmMzBjMDYyNWM2N2M4Y2Y=",
          "seg": 3722
        },
        "jugador": "Alexis Ciria",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j15-real-jaen-def-3722.mp4"
      },
      {
        "clip": "of-c08",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 6,
        "nota": "Dani Rodríguez (23) derriba a Martínez (16) en el borde inferior del círculo central, unos 8-10 m dentro de nuestro campo (TV 65:48), el árbitro pita y le enseña amarilla (65:52-53) y el Castilla se dispone a sacarla desde el borde del círculo. En la táctica quedan 5 de campo del Jaén y el portero por delante del balón (uno de ellos a sólo 6-7 m, junto a la línea divisoria), con 3 por detrás y los 2 del duelo a su altura que no cuento.",
        "minuto": "65'45\" (táctica 65:24)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjE2NmY1OTlmMzBjMDYyNWM2N2M4Y2Y=",
          "seg": 3953
        },
        "jugador": "Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j15-real-jaen-of-3953.mp4"
      },
      {
        "clip": "of-c09",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 9,
        "nota": "En una contra del Jaén por nuestra banda izquierda, Dani Rodríguez (23) y Roberto Martín (20) caen enredados pegados a la línea de banda unos 10 m dentro de nuestro campo (TV 67:17-18) y el árbitro da falta para el Castilla, que Rober saca rápido en corto (67:21) para seguir circulando con Óscar y Joan. En la táctica quedan 8 de campo del Jaén y el portero por delante del balón (el más cercano, en la banda, a unos 6-7 m) y sólo uno por detrás además del infractor.",
        "minuto": "67'16\" (táctica 66:55)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjE2NmY1OTlmMzBjMDYyNWM2N2M4Y2Y=",
          "seg": 4044
        },
        "jugador": "Roberto Martín",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j15-real-jaen-of-4044.mp4"
      },
      {
        "clip": "of-c10",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 6,
        "nota": "Caballero (8) derriba a Fortuny (10) dentro del círculo central, 3-4 m pasada la línea divisoria en campo del Jaén y algo escorado a nuestra izquierda (TV 69:01, en el suelo a las 69:02), tras un balón dividido de cabeza, y el Castilla la reanuda junto a la divisoria en corto (Hudl: Óscar a Cestero, 69:09-69:11). En la táctica quedan 5 de campo del Jaén y el portero claramente por delante del balón, más uno en la banda izquierda a sólo ~3 m y dos a su altura que no cuento (si se contara ese, serían 7).",
        "minuto": "69'00\" (táctica 68:39)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjE2NmY1OTlmMzBjMDYyNWM2N2M4Y2Y=",
          "seg": 4148
        },
        "jugador": "Pol Fortuny",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j15-real-jaen-of-4148.mp4"
      },
      {
        "clip": "def-c13",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 9,
        "nota": "Tras el córner de Aguado (72:01) y el cabezazo de Joan que despeja Morillas, Leiva (11) va al balón suelto y choca con el portero dentro del área pequeña o junto a ella (TV 72:05-72:06, Morillas queda tendido con el balón a las 72:09) y el árbitro pita falta a favor del Jaén, que saca el portero. En la táctica (desfase −36, antes del corte) el balón queda a unos 6-8 m de la portería del Jaén con los otros 8 blancos de campo y Navarro más lejos de esa portería que el balón (dos dentro del área a pocos metros del portero, si se descuentan serían 7).",
        "minuto": "72'05\" (táctica 71:44)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjE2NmY1OTlmMzBjMDYyNWM2N2M4Y2Y=",
          "seg": 4333
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j15-real-jaen-def-4333.mp4"
      },
      {
        "clip": "def-c14",
        "lado": "defensivo",
        "zona": "campo rival",
        "carril": "derecha",
        "distancia": "media",
        "entre": 6,
        "nota": "Tras un duelo junto a la banda izquierda del Castilla (derecha del Jaén), el balón entra hacia dentro y Rober (20) derriba a un jaenero (José Álvarez según Hudl, dorsal no legible) a unos 25 m de nuestra portería (TV 76:13-76:14), los blancos protestan con los brazos en alto y el árbitro pita y Rober le devuelve el balón al rival a las 76:18. En la táctica (desfase −36, todavía antes del corte) la falta queda unos 8-9 m por fuera del área y unos 11-12 m a la derecha del eje (límite entre carril derecho y centro), con 5 blancos de campo y Navarro claramente más cerca de nuestra portería (uno en la banda casi a la altura del balón no contado, serían 7 con él).",
        "minuto": "76'13\" (táctica 75:51)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjE2NmY1OTlmMzBjMDYyNWM2N2M4Y2Y=",
          "seg": 4581
        },
        "jugador": "Roberto Martín",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j15-real-jaen-def-4581.mp4"
      },
      {
        "clip": "def-c15",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 8,
        "nota": "Aguado (3) derriba a un jaenero (Javi Moyano según Hudl, dorsal no legible) pegado a la banda izquierda del Castilla (derecha del Jaén) unos 6-10 m dentro de nuestro campo (TV 78:31, el jaenero queda en el suelo y el juego se para), y según Hudl la saca Moyano y sigue Alejandro Pérez con un pase largo. En la táctica (desfase −73, ya después del corte) quedan 7 blancos de campo y Navarro más cerca de nuestra portería que el balón (uno sobre la línea divisoria, a la altura del balón, no contado).",
        "minuto": "78'33\" (táctica 77:37)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjE2NmY1OTlmMzBjMDYyNWM2N2M4Y2Y=",
          "seg": 4721
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j15-real-jaen-def-4721.mp4"
      },
      {
        "clip": "of-c11",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 5,
        "nota": "Cea (7) derriba a Leiva (11) cuando conducía pegado a la banda izquierda unos 10-15 m pasada la línea divisoria, ya en campo del Jaén (TV 82:15, Leiva en el suelo a las 82:16), y el juego queda parado con el Castilla esperando para sacar. En la táctica (segundo 4877, Leiva en el suelo en el 4878) quedan 4 de campo del Jaén y el portero claramente más cerca de su portería que el balón, con otros dos a la altura del balón y uno a 3-5 m por delante que no cuento (si se contase serían 6).",
        "minuto": "82'15\" (táctica 81:19)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjE2NmY1OTlmMzBjMDYyNWM2N2M4Y2Y=",
          "seg": 4943
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j15-real-jaen-of-4943.mp4"
      },
      {
        "clip": "of-c12",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 5,
        "nota": "Tras el saque de banda de Aguado (3) junto a los banquillos, Caballero (8) hace falta en la disputa del balón unos 10 m dentro de nuestro campo y a unos 10 m de la banda izquierda (TV 85:52, jugador del Castilla en el suelo y árbitro señalando a las 85:53), Hudl dice que sobre Rober (20) y en la TV no se lee el dorsal. En la táctica (saque de banda en el 5089, falta en el 5092 y el balón se va rodando por la banda) quedan 4 de campo del Jaén y el portero claramente por delante del balón, con dos a su altura y uno a unos 3 m por delante que no cuento (serían 6).",
        "minuto": "85'51\" (táctica 84:54)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjE2NmY1OTlmMzBjMDYyNWM2N2M4Y2Y=",
          "seg": 5159
        },
        "jugador": "Roberto Martín",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j15-real-jaen-of-5159.mp4"
      },
      {
        "clip": "def-c16",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 6,
        "nota": "Sin TV (el tramo de Hudl no baja), vista sólo en la táctica: tras robar Joan (5) cerca de nuestra área, la jugada sube por la banda derecha del Castilla (izquierda del Jaén) y Joan choca con un jaenero (Antonio Caballero según Hudl, que añade amarilla a Joan, no se ve) pegado a la banda unos 8-10 m dentro de nuestro campo, y el jaenero queda en el suelo junto a la línea. En la táctica (desfase −68) quedan 5 blancos de campo y Navarro claramente más cerca de nuestra portería que el balón (uno en el carril izquierdo apenas por detrás y otro a la altura del balón no contados, serían 7 con el primero).",
        "minuto": "89'57\" (táctica 89:00)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjE2NmY1OTlmMzBjMDYyNWM2N2M4Y2Y=",
          "seg": 5405
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j15-real-jaen-def-5405.mp4"
      },
      {
        "clip": "def-c17",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 6,
        "nota": "Tras el saque de puerta de Navarro y el balón dividido, Cestero (6, Hudl) derriba a Cea (7, Hudl, dorsales no legibles) en el carril derecho del Jaén a unos 12-15 m de la banda, prácticamente sobre la línea divisoria (TV 91:17-91:18), el árbitro señala y el Jaén la saca en corto (Hudl: Alejandro Pérez). En la táctica (desfase −69) quedan 5 blancos de campo y Navarro más cerca de nuestra portería que el balón (dos de ellos sólo 4-6 m por detrás y uno en un duelo, si se descuentan serían 4) y otro blanco junto al círculo a la altura del balón no contado.",
        "minuto": "90+1'19\" (táctica 90:23)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjE2NmY1OTlmMzBjMDYyNWM2N2M4Y2Y=",
          "seg": 5487
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j15-real-jaen-def-5487.mp4"
      },
      {
        "clip": "def-c18",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 3,
        "nota": "Tras perder Leiva (11) el balón arriba, el Jaén sale pegado a la banda derecha y Leiva derriba por detrás a Fuentes (16, Hudl, dorsales no legibles) a unos 8-12 m de la línea divisoria dentro del campo del Jaén y a pocos metros de la banda (TV 92:19, jaenero en el suelo a las 92:20), con amarilla según Hudl (no se ve la tarjeta en la TV) y saque de Javi Moyano según Hudl. En la táctica (desfase −72) el Castilla está volcado y sólo 2 blancos de campo, ambos sobre la divisoria, y Navarro quedan más cerca de nuestra portería que el balón (otro blanco en la derecha del Jaén a la altura del balón no contado, serían 4).",
        "minuto": "90+2'18\" (táctica 91:22)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjE2NmY1OTlmMzBjMDYyNWM2N2M4Y2Y=",
          "seg": 5546
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j15-real-jaen-def-5546.mp4"
      },
      {
        "clip": "of-c13",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 9,
        "nota": "Moyano (17) derriba por detrás a Leiva (11), que salía conduciendo pegado a la banda izquierda a la altura de nuestra área (TV 92:56, Leiva en el suelo a las 92:57, la repetición confirma la falta), y el juego se para con el Castilla esperando para sacar desde muy atrás. En la táctica (segundo 5518) quedan 8 de campo del Jaén y el portero claramente más cerca de su portería que el balón, más uno metido en nuestra área a 3-4 m por delante que no cuento (serían 10, es decir todos menos el infractor).",
        "minuto": "90+2'56\" (táctica 91:59)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjE2NmY1OTlmMzBjMDYyNWM2N2M4Y2Y=",
          "seg": 5584
        },
        "jugador": "Álvaro Leiva",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j15-real-jaen-of-5584.mp4"
      }
    ]
  },
  {
    "jornada": "J16",
    "rival": "Real Zaragoza",
    "local": true,
    "fecha": "2026-12-12",
    "resultado": "0-2",
    "clips": "Hudl · Castilla · «2026-12-12 Real Madrid Castilla - Real Zaragoza 0 - 2» (timeline de Sportscode) y la cámara táctica J 16 RM CASTILLA - ZARAGOZA.mov",
    "notas": [
      "Sale del timeline de Sportscode subido a Hudl —minuto, quién la hace, sobre quién y la tarjeta— y cada falta se mira después en la retransmisión y en la cámara táctica del club: zona, carril, distancia, defensores y la nota salen de la imagen.",
      "El campo se cuenta siempre hacia la portería que ataca quien saca la falta."
    ],
    "id": "j16-real-zaragoza",
    "faltas": [
      {
        "clip": "of-c01",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 10,
        "nota": "Min 9-10 (TV 09:04): Mestre sale dentro de su área y choca con 9 Pau Sans en un balón suelto. El juego sigue, 23 Ureña acaba metiendo el balón junto al poste y el árbitro pita falta sobre el portero (saque desde dentro del área propia). En la táctica 9 de campo + portero por delante del balón (2 rojos al borde del área a ~4-5 m del balón, contados).",
        "minuto": "9'04\" (táctica 9:07)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjFlZjhkZjJiMmI5NzY2MTVkYzExNTk=",
          "seg": 542
        },
        "jugador": "Sergio Mestre",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j16-real-zaragoza-of-542.mp4"
      },
      {
        "clip": "def-c01",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 6,
        "nota": "Min 14 (TV 13:36) Martínez (16) choca con Terrer Casas (16) en el pico del área del Zaragoza en su banda derecha tras un ataque del Castilla y caen los dos. Táctica: además del portero quedan 5 blancos claramente más cerca de su portería y otros 3-4 del Castilla junto o por delante del balón (uno dentro del área a la altura del balón no contado).",
        "minuto": "13'36\" (táctica 13:40)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjFlZjhkZjJiMmI5NzY2MTVkYzExNTk=",
          "seg": 814
        },
        "jugador": "Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j16-real-zaragoza-def-814.mp4"
      },
      {
        "clip": "of-c02",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 6,
        "nota": "Min 16 (TV 15:23): 9 Pau Sans derriba a 10 Fortuny en la línea de medio campo, en el lado derecho del círculo central, tras pelear Fortuny un balón dividido. Saca 6 Cestero según Hudl. En la táctica 5 rojos de campo + portero por delante del balón (el rojo abierto en la banda derecha está a la altura del balón, no contado).",
        "minuto": "15'24\" (táctica 15:28)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjFlZjhkZjJiMmI5NzY2MTVkYzExNTk=",
          "seg": 922
        },
        "jugador": "Pol Fortuny",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j16-real-zaragoza-of-922.mp4"
      },
      {
        "clip": "def-c02",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 7,
        "nota": "Min 25 (TV 24:49) Carvajal (19) pierde el balón en conducción y derriba a un jugador del Zaragoza (Hudl dice Pau Sans) unos 20-25 m delante del área del Zaragoza, ligeramente a su izquierda. Carvajal aleja el balón tras el silbato. Táctica (d≈+1): portero y 6 blancos más cerca de su portería (el lateral izquierdo abierto está casi a la altura del balón, dudoso) y 2-3 del Castilla por delante del balón.",
        "minuto": "24'50\" (táctica 24:53)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjFlZjhkZjJiMmI5NzY2MTVkYzExNTk=",
          "seg": 1488
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j16-real-zaragoza-def-1488.mp4"
      },
      {
        "clip": "of-c03",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 8,
        "nota": "Min 26 (TV 25:42): 23 Ureña derriba a 17 Ciria justo por encima del círculo central ya en campo del Zaragoza, tras el envío largo de 21 Diego González. El árbitro deja seguir la ventaja unos segundos, para el juego y le enseña amarilla a Ureña. En la táctica 7 rojos de campo + portero por delante del balón (desfase d ≈ 0, aún antes del corte).",
        "minuto": "25'41\" (táctica 25:45)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjFlZjhkZjJiMmI5NzY2MTVkYzExNTk=",
          "seg": 1539
        },
        "jugador": "Alexis Ciria",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j16-real-zaragoza-of-1539.mp4"
      },
      {
        "clip": "def-c03",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 5,
        "nota": "Min 35 (TV 34:26) Martínez (16) entra por detrás a Óscar Ureña (23) en el centro a unos 30-35 m de la portería del Zaragoza (frontera entre campo propio y medio campo) tras la recuperación de Diego González. Táctica (d≈-36): portero y 4 blancos claramente más cerca de su portería, otro a la derecha casi a la altura del balón (dudoso, serían 6) y el resto alrededor o por delante.",
        "minuto": "34'28\" (táctica 33:54)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjFlZjhkZjJiMmI5NzY2MTVkYzExNTk=",
          "seg": 2066
        },
        "jugador": "Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j16-real-zaragoza-def-2066.mp4"
      },
      {
        "clip": "def-c04",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 6,
        "nota": "Min 37 (TV 36:38) Cestero (6) derriba a Pau Sans en la salida del Zaragoza justo fuera del pico derecho de su área (visto desde el Zaragoza) tras perder el Castilla el balón en el ataque por la izquierda de Aguado. Táctica (d≈-38): portero y 5 blancos más cerca de su portería (Fortuny incluido), Ciria a la altura del balón no contado y 2-3 del Castilla por delante dentro o junto al área.",
        "minuto": "36'38\" (táctica 36:05)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjFlZjhkZjJiMmI5NzY2MTVkYzExNTk=",
          "seg": 2196
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j16-real-zaragoza-def-2196.mp4"
      },
      {
        "clip": "of-c04",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "derecha",
        "distancia": "media",
        "entre": 1,
        "nota": "Min 40 (sin TV, sólo táctica): envío largo de 5 Joan a la banda derecha y 14 Iranzo derriba a 10 Fortuny pegado a la cal, a unos 30 m de la línea de fondo del Zaragoza (Fortuny en el suelo en el s 2357, d ≈ -34). En la táctica sólo el portero queda claramente por delante del balón: los otros 2 rojos del lío y uno por dentro están a la altura del balón (no contados, dudoso uno de ellos).",
        "minuto": "39'52\" (táctica 39:18)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjFlZjhkZjJiMmI5NzY2MTVkYzExNTk=",
          "seg": 2390
        },
        "jugador": "Pol Fortuny",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j16-real-zaragoza-of-2390.mp4"
      },
      {
        "clip": "def-c05",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 8,
        "nota": "Tras el tiro del Zaragoza bloqueado por Fortea el rechace sale hacia el centro del campo y Carvajal (19) hace falta a Rubén Iranzo (14) justo pasada la línea de medio campo en campo del Castilla (TV 42:51). En la táctica el juego se para con el balón en el círculo central y quedan unos 7 blancos más el portero por debajo del balón (alguno casi a la altura del balón, conteo aproximado).",
        "minuto": "42'50\" (táctica 42:16)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjFlZjhkZjJiMmI5NzY2MTVkYzExNTk=",
          "seg": 2568
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j16-real-zaragoza-def-2568.mp4"
      },
      {
        "clip": "def-c06",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 5,
        "nota": "Ciria (17) conduce por su banda izquierda hasta el pico del área del Zaragoza y en el duelo con Sangalli (25) le pitan mano (TV 45:24-45:26, el juego sigue un instante y los del Zaragoza la reclaman con los brazos). Falta para el Zaragoza en su propio campo junto al pico de su área en su banda derecha. En la táctica (al fondo y pequeño) quedan unos 4 blancos claramente más cerca de su portería más Mestre y varios a la altura del balón o dentro del área rival (conteo con duda por lo lejano).",
        "minuto": "45+0'24\" (táctica 44:50)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjFlZjhkZjJiMmI5NzY2MTVkYzExNTk=",
          "seg": 2722
        },
        "jugador": "Alexis Ciria",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j16-real-zaragoza-def-2722.mp4"
      },
      {
        "clip": "of-c05",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "izquierda",
        "distancia": "media",
        "entre": 1,
        "nota": "Min 47 de la 1ª parte, añadido (TV 46:39): tras el saque de banda de 25 Sangalli, 20 Martín roba junto a la banda izquierda y un rojo lo derriba (14 Iranzo según Hudl) justo fuera del lateral izquierdo del área, a unos 10 m de la línea de fondo (d ≈ -37). En la táctica sólo el portero está claramente más cerca de su línea de fondo: un rojo junto al palo corto está apenas 1-2 m por delante y los demás a la altura del balón (no contados, dudoso).",
        "minuto": "45+1'39\" (táctica 46:05)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjFlZjhkZjJiMmI5NzY2MTVkYzExNTk=",
          "seg": 2797
        },
        "jugador": "Roberto Martín",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j16-real-zaragoza-of-2797.mp4"
      },
      {
        "clip": "of-c06",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 5,
        "nota": "Tras el pase largo de Aguado, Terrer Casas (16) derriba a Roberto Martín (20) junto a la banda de los banquillos en campo propio del Castilla (TV 46:13, después hay empujones). En la táctica se ven 4 rojos claramente por delante del balón más el portero (uno a la altura del balón no cuenta) y la falta la saca Martínez hacia atrás para Mestre.",
        "minuto": "46'15\" (táctica 49:06)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjFlZjhkZjJiMmI5NzY2MTVkYzExNTk=",
          "seg": 2977
        },
        "jugador": "Roberto Martín",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j16-real-zaragoza-of-2977.mp4"
      },
      {
        "clip": "def-c07",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 3,
        "nota": "Tras el saque de Westerveld el Zaragoza juega largo a Pau Sans (9) y Joan Martínez (5) le hace falta en el duelo justo en la línea de medio campo por la banda derecha del Zaragoza (TV 48:32-48:33, la saca Terrer Casas unos 20 s después). En la táctica el Castilla estaba presionando arriba y por detrás del balón sólo quedan 2 blancos (Fortea y Aguado en la TV) más Mestre.",
        "minuto": "48'32\" (táctica 51:23)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjFlZjhkZjJiMmI5NzY2MTVkYzExNTk=",
          "seg": 3114
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j16-real-zaragoza-def-3114.mp4"
      },
      {
        "clip": "of-c07",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 5,
        "nota": "Después del saque de banda de Aguado (TV 49:14), Roberto Martín (20) cae entre el 16 y Ademo (6) delante del banquillo del Castilla, unos 10-15 m pasado el medio campo (TV 49:17). En la táctica quedan la línea de 4 rojos y el portero por delante del balón (un quinto rojo algo adelantado está casi a la altura, si se cuenta serían 6).",
        "minuto": "49'16\" (táctica 52:07)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjFlZjhkZjJiMmI5NzY2MTVkYzExNTk=",
          "seg": 3158
        },
        "jugador": "Roberto Martín",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j16-real-zaragoza-of-3158.mp4"
      },
      {
        "clip": "of-c08",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 4,
        "nota": "Rubén Iranzo (14) derriba a Roberto Martín (20) cuando recibe en el borde del círculo central, ya en campo del Zaragoza (TV 50:35, Martín en el suelo a las 50:36). En la táctica sólo 3 rojos y el portero quedan claramente por delante del balón (dos rojos más junto al balón y el resto por detrás).",
        "minuto": "50'35\" (táctica 53:25)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjFlZjhkZjJiMmI5NzY2MTVkYzExNTk=",
          "seg": 3237
        },
        "jugador": "Roberto Martín",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j16-real-zaragoza-of-3237.mp4"
      },
      {
        "clip": "of-c09",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 7,
        "nota": "Mario Rivas mete el balón a Jorge Cestero (6) en la línea de medio campo y un rojo lo derriba nada más recibir, a unos 12-14 m del centro hacia la banda de los banquillos (TV 54:35, Hudl marca a Ademo y amarilla a Rubén Díez). En la táctica quedan 6 rojos y el portero por delante del balón (no cuento al que está encima de Cestero ni al que llega en plancha casi a su altura, con él serían 8) y el carril está en el límite izquierda-centro.",
        "minuto": "54'35\" (táctica 57:26)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjFlZjhkZjJiMmI5NzY2MTVkYzExNTk=",
          "seg": 3477
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j16-real-zaragoza-of-3477.mp4"
      },
      {
        "clip": "def-c08",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 5,
        "nota": "Tras blocar Westerveld un centro del Castilla el Zaragoza sale rápido (Westerveld a Ademo y este a Terrer Casas) y Fortuny (10) corta la contra con falta sobre Terrer Casas (16) junto a la línea de medio campo por la banda izquierda del Zaragoza (TV 58:43-58:44, amarilla para Fortuny según Hudl). En la táctica quedan 4 blancos claramente por detrás del balón más Mestre y el resto a la altura o por delante.",
        "minuto": "58'43\" (táctica 61:33)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjFlZjhkZjJiMmI5NzY2MTVkYzExNTk=",
          "seg": 3725
        },
        "jugador": "Pol Fortuny",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j16-real-zaragoza-def-3725.mp4"
      },
      {
        "clip": "def-c09",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 5,
        "nota": "Tras un centro de Fortea (2) que se pierde por la banda, Fortuny (10) disputa el balón con Pau Sans (9) y lo derriba a la altura del borde del área del Zaragoza pegado a la banda (reloj TV 63:13), el Zaragoza la saca en su campo. En la táctica quedan por detrás del balón el portero y 4 de campo (tres en la línea media y uno a la izquierda), dudoso uno más junto a la línea del área a la altura del balón que no cuento.",
        "minuto": "63'13\" (táctica 66:03)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjFlZjhkZjJiMmI5NzY2MTVkYzExNTk=",
          "seg": 3995
        },
        "jugador": "Pol Fortuny",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j16-real-zaragoza-def-3995.mp4"
      },
      {
        "clip": "def-c10",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 2,
        "nota": "Tras el saque largo de Westerveld (en la táctica el balón vuela en el 4333), Mario Rivas (4) comete falta en el duelo aéreo sobre Rubén Díez (19) a unos 30 m de la portería del Zaragoza y a unos 15 m de su banda derecha (reloj TV 69:23-24, en la táctica 4335 y los dos en el suelo en el 4336, d aprox. -36), el Zaragoza la saca pero en el 4346 la táctica tiene un corte y no se ve cómo. Por detrás del balón sólo quedan el portero y un central cerca del círculo central (el Castilla estaba presionando arriba), dudosos dos más casi a la altura del balón (uno en cada lado del duelo) que no cuento.",
        "minuto": "69'24\" (táctica 72:15)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjFlZjhkZjJiMmI5NzY2MTVkYzExNTk=",
          "seg": 4366
        },
        "jugador": "Mario Rivas",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j16-real-zaragoza-def-4366.mp4"
      },
      {
        "clip": "of-c10",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 10,
        "nota": "Min 71 (TV 70:08): 3 Raúl Pereira presiona y derriba a 2 Fortea junto al lateral derecho del área del Castilla, cerca de su línea de fondo, y Fortea se queda con el balón para sacar. En la táctica (d ≈ −65) los 9 rojos de campo restantes + portero están por delante del balón (no cuento a Pereira, pegado al balón), el más cercano a la altura del frontal del área a unos 5 m (contado).",
        "minuto": "70'08\" (táctica 72:21)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjFlZjhkZjJiMmI5NzY2MTVkYzExNTk=",
          "seg": 4410
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j16-real-zaragoza-of-4410.mp4"
      },
      {
        "clip": "of-c11",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 6,
        "nota": "Min 74 (TV 73:16): 16 Terrer Casas derriba a 6 Cestero recién pasado el medio campo, en el centro-izquierda, por encima del círculo central. En la táctica (d ≈ −71) 5 rojos de campo + portero claramente por delante del balón y 3 rojos a su altura (no contados), dudoso alguno de ellos.",
        "minuto": "73'17\" (táctica 75:31)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjFlZjhkZjJiMmI5NzY2MTVkYzExNTk=",
          "seg": 4599
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j16-real-zaragoza-of-4599.mp4"
      },
      {
        "clip": "def-c11",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 5,
        "nota": "En la presión alta del Castilla, Carvajal (19) cae enredado con Jaime Tobajas (31) a unos 25-30 m de la portería del Zaragoza, por fuera del ancho del área en su banda izquierda (reloj TV 76:40), y el árbitro pita falta que saca el Zaragoza en su campo. En la táctica quedan por detrás del balón el portero y 4 de campo (los dos centrales y los laterales cerca del medio campo), dudoso un quinto en el centro casi a la altura del balón que no cuento.",
        "minuto": "76'40\" (táctica 78:53)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjFlZjhkZjJiMmI5NzY2MTVkYzExNTk=",
          "seg": 4802
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j16-real-zaragoza-def-4802.mp4"
      },
      {
        "clip": "def-c12",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 6,
        "nota": "Tras un pase de Joan Martínez (5) a la derecha del ataque, Fortuny (10) pelea el balón con Jaime Tobajas (31) justo fuera del área del Zaragoza junto a su esquina izquierda y lo derriba (reloj TV 78:40), falta que saca el Zaragoza en su campo. En la táctica quedan por detrás del balón el portero y 5 de campo (centrales, mediocentro y el lateral derecho), el extremo de la otra banda está a la altura del balón y no lo cuento.",
        "minuto": "78'40\" (táctica 80:54)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjFlZjhkZjJiMmI5NzY2MTVkYzExNTk=",
          "seg": 4922
        },
        "jugador": "Pol Fortuny",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j16-real-zaragoza-def-4922.mp4"
      },
      {
        "clip": "def-c13",
        "lado": "defensivo",
        "zona": "campo rival",
        "carril": "izquierda",
        "distancia": "media",
        "entre": 1,
        "nota": "Tras un balón largo de Diego González (21) a la espalda, Fortea (2) cae en el duelo con un jugador del Zaragoza en la banda derecha del Castilla a unos 35-40 m de su portería y toca el balón con la mano en el suelo (reloj TV 79:22), amarilla para Fortea y falta que saca el Zaragoza. En la táctica con el Castilla volcado sólo queda por detrás del balón el portero, dudoso un blanco a la altura del balón por dentro que no cuento.",
        "minuto": "79'22\" (táctica 81:35)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjFlZjhkZjJiMmI5NzY2MTVkYzExNTk=",
          "seg": 4964
        },
        "jugador": "Jesús Fortea",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j16-real-zaragoza-def-4964.mp4"
      },
      {
        "clip": "def-c14",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 3,
        "nota": "Tras un saque de banda del Castilla en campo del Zaragoza, Vadillo Nogues (17) se lleva el balón pegado a la banda derecha del Castilla y Joan Martínez (5) lo derriba por detrás (reloj TV 85:14), a unos 15-20 m del medio campo ya en campo del Zaragoza, que saca la falta. En la táctica quedan por detrás del balón el portero y los dos centrales cerca de la línea de medio campo, el resto del Castilla a la altura del balón o por delante.",
        "minuto": "85'14\" (táctica 87:28)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjFlZjhkZjJiMmI5NzY2MTVkYzExNTk=",
          "seg": 5316
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j16-real-zaragoza-def-5316.mp4"
      },
      {
        "clip": "of-c12",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 10,
        "nota": "Min 86 (TV 85:56): 17 Vadillo derriba a 4 Mario Rivas en la esquina derecha del frontal del área propia del Castilla y ve la amarilla (TV 86:00). En la táctica (d ≈ −72) los 9 rojos de campo restantes + portero por delante del balón, con 2-3 de ellos sólo a unos metros (contados) y Vadillo a la altura del balón (no contado).",
        "minuto": "85'56\" (táctica 88:10)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjFlZjhkZjJiMmI5NzY2MTVkYzExNTk=",
          "seg": 5358
        },
        "jugador": "Mario Rivas",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j16-real-zaragoza-of-5358.mp4"
      },
      {
        "clip": "def-c15",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 3,
        "nota": "Castellón (40) entra por detrás a Jaime Tobajas (31) cuando recibía de Diego González a unos 10 m del área del Zaragoza, por el centro algo caído a la banda derecha del Castilla (reloj TV 87:29), y el Zaragoza saca en su campo. En la táctica quedan claramente por detrás del balón dos de campo (uno en el círculo central y otro en el carril derecho) más el portero, que no sale en el encuadre, dudoso el lateral derecho casi a la altura del balón que no cuento.",
        "minuto": "87'30\" (táctica 89:44)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjFlZjhkZjJiMmI5NzY2MTVkYzExNTk=",
          "seg": 5452
        },
        "jugador": "Sergio Castellón Del Campo",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j16-real-zaragoza-def-5452.mp4"
      },
      {
        "clip": "def-c16",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 6,
        "nota": "Tras un saque de banda de Aguado (3) en la banda izquierda del Castilla, Castellón (40) disputa el balón dividido con Marco Sangalli (25) y lo derriba pegado a esa banda, unos 10 m dentro del campo del Castilla (reloj TV 88:12), y el Zaragoza la saca desde ahí. En la táctica quedan por detrás del balón cinco de campo (tres defensas atrás, uno por dentro y Yáñez en el carril derecho) más el portero, con el resto del Castilla amontonado junto al balón en la banda.",
        "minuto": "88'12\" (táctica 90:26)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjFlZjhkZjJiMmI5NzY2MTVkYzExNTk=",
          "seg": 5494
        },
        "jugador": "Sergio Castellón Del Campo",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j16-real-zaragoza-def-5494.mp4"
      },
      {
        "clip": "of-c13",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 7,
        "nota": "Min 94 (TV 93:34-93:36): 31 Jaime Tobajas derriba a 10 Fortuny junto al círculo central, en campo propio del Castilla, el balón se va suelto y un blanco lo recoge y lo coloca para sacar (TV 93:43). En la táctica (d ≈ −68) cuento 6 rojos de campo + portero claramente por delante del balón y 2-3 a su altura, recuento dudoso (6-8) por lo pequeños que se ven.",
        "minuto": "90+3'37\" (táctica 95:51)",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjFlZjhkZjJiMmI5NzY2MTVkYzExNTk=",
          "seg": 5819
        },
        "jugador": "Pol Fortuny",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j16-real-zaragoza-of-5819.mp4"
      }
    ]
  },
  {
    "jornada": "J17",
    "rival": "Huesca",
    "local": false,
    "fecha": "2026-12-20",
    "resultado": "1-3",
    "clips": "Hudl · Castilla · «2026-12-20 Huesca - Real Madrid Castilla 1 - 3» (timeline de Sportscode)",
    "notas": [
      "Sale del timeline de Sportscode subido a Hudl —minuto, quién la hace, sobre quién y la tarjeta— y cada falta se mira después en la retransmisión y en la cámara táctica del club: zona, carril, distancia, defensores y la nota salen de la imagen.",
      "El campo se cuenta siempre hacia la portería que ataca quien saca la falta."
    ],
    "id": "j17-huesca",
    "faltas": [
      {
        "clip": "of-c01",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "derecha",
        "distancia": "media",
        "entre": 5,
        "nota": "Gorostidi (22) derriba a Rober cuando recibe entre líneas, a unos 37 metros de la portería (los dos, según Hudl). Por delante del balón quedan la línea de cuatro y Gazzaniga, y Mario García (14) está a la altura de la jugada.",
        "minuto": "5'33\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 331
        },
        "jugador": "Roberto Martín",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-of-331.mp4"
      },
      {
        "clip": "def-c01",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 5,
        "nota": "Tras un ataque posicional del Castilla, el Huesca recupera a unos 30 m de su línea de fondo y su jugador queda en el suelo entre dos del Castilla (Cestero sobre Mario García, según Hudl), el árbitro deja seguir unos 3 s y pita al no haber ventaja. El Castilla tiene por detrás del balón a 4 de campo y a Navarro, que está fuera de plano pero claramente detrás (los dos que están encima de la acción no se cuentan), el saque no llega a verse.",
        "minuto": "7'53\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 471
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-def-471.mp4"
      },
      {
        "clip": "of-c02",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 5,
        "nota": "Gorostidi (22) derriba por detrás a Rober dentro del círculo central, en campo del Castilla (los dos, según Hudl). El Huesca tenía mucha gente por delante, y entre el balón y su portería quedan cuatro jugadores y Gazzaniga. Otro jugador del Huesca llega a la altura del balón y no se cuenta.",
        "minuto": "9'32\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 570
        },
        "jugador": "Roberto Martín",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-of-570.mp4"
      },
      {
        "clip": "def-c02",
        "lado": "defensivo",
        "zona": "campo rival",
        "carril": "izquierda",
        "distancia": "media",
        "entre": 5,
        "nota": "El Huesca mete un pase por dentro hacia el costado izquierdo del área y el receptor, de espaldas, cae ante el defensa que le aprieta por detrás, a unos 26 m de la portería del Castilla (Joan Martínez sobre Salva Ruiz, según Hudl). Entre el balón y la portería quedan 4 de campo y Navarro, con otro del Castilla a la altura del balón, el saque no llega a verse.",
        "minuto": "11'18\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 676
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-def-676.mp4"
      },
      {
        "clip": "def-c03",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 6,
        "nota": "Gazzaniga saca en corto, el Huesca avanza pegado a la banda derecha y su jugador cae junto a la cal, a unos 10 m de la línea de medio campo y todavía en su campo (Aguado sobre Gómez, según Hudl). El Castilla tiene por detrás del balón a 5 de campo y a Navarro, que está fuera de plano pero claramente detrás, el Huesca saca en largo hacia el s 913 y recupera el Castilla (Óscar, según Hudl).",
        "minuto": "15'03\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 901
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-def-901.mp4"
      },
      {
        "clip": "of-c03",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 6,
        "nota": "La imagen contradice a Hudl, que apunta falta de Kembo (4) sobre Carvajal. Un medio del Huesca derriba antes al jugador del Castilla que da el pase (Rober, según Hudl), junto al círculo central y en campo propio, el juego sigue unos 4 segundos y el árbitro lo para tras el forcejeo de Kembo con Carvajal, y se saca desde donde cayó el primero. En los 6 van Gazzaniga, que está fuera de plano, y un jugador que llega a tapar casi a la altura del balón.",
        "minuto": "16'24\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 982
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-of-982.mp4"
      },
      {
        "clip": "of-c04",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 10,
        "nota": "Tras un despeje del Huesca, Douglas Aurélio (8) derriba a Joan en la disputa del balón suelto, dentro del círculo central y ya en campo rival (los dos, según Hudl). El Huesca está replegado y tiene a los otros diez por detrás del balón.",
        "minuto": "17'14\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 1032
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-of-1032.mp4"
      },
      {
        "clip": "of-c05",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 9,
        "nota": "Yáñez baja a recibir el saque de banda de Óscar, se gira hacia campo propio y Cristian Herrera (19) lo derriba. En los 9 va Douglas Aurélio (8), que venía persiguiendo a Yáñez y está sólo unos metros por detrás del balón. Gómez (21) queda por delante y no se cuenta.",
        "minuto": "27'14\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 1632
        },
        "jugador": "Daniel Yáñez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-of-1632.mp4"
      },
      {
        "clip": "of-c06",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 7,
        "nota": "Disputa cerca de la banda izquierda, unos metros pasada la línea de medio campo: el jugador del Castilla (Cestero, según Hudl) se lleva el balón entre dos rivales, lo derriban y queda en el suelo mientras los compañeros protestan (la comete Mario García, según Hudl). El Huesca tiene por detrás del balón a 6 de campo y a Gazzaniga, el saque no llega a verse en las imágenes.",
        "minuto": "28'44\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 1722
        },
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-of-1722.mp4"
      },
      {
        "clip": "of-c07",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "derecha",
        "distancia": "frontal",
        "entre": 1,
        "nota": "Penalti: Yáñez (se le lee el 7) recibe un cambio de orientación en la derecha, encara, entra en el área por el costado con dos rivales encima y cae cerca de la línea de fondo por la entrada de Salva Ruiz (según Hudl). El árbitro señala el punto de penalti en el acto. Sólo Gazzaniga está claramente más cerca de la línea de fondo que el balón: los demás defensas del área quedan a su altura o más lejos.",
        "minuto": "29'16\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 1754
        },
        "jugador": "Daniel Yáñez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-of-1754.mp4"
      },
      {
        "clip": "def-c04",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 3,
        "nota": "Tras un balón dividido en el círculo central, el Huesca roba y sale conduciendo, su jugador cae dentro del círculo, unos metros ya en campo del Castilla (Joan Martínez sobre Mario García, según Hudl), y el árbitro enseña la amarilla. Corta una contra: por detrás del balón sólo quedan 2 de campo y Navarro, que en ese instante está fuera de plano pero claramente detrás, el saque no llega a verse.",
        "minuto": "33'09\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 1987
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-def-1987.mp4"
      },
      {
        "clip": "of-c08",
        "lado": "ofensivo",
        "zona": "campo rival",
        "carril": "izquierda",
        "distancia": "media",
        "entre": 9,
        "nota": "Tras un saque de banda en la izquierda (Aguado, según Hudl), el jugador del Castilla que disputa el balón pegado a la banda, a unos 30 m de la línea de fondo, cae derribado y se queda en el suelo (Gómez sobre Martínez, según Hudl). El Huesca está replegado, con 8 de campo y Gazzaniga por detrás del balón (uno de ellos muy cerca de la acción), el saque no llega a verse.",
        "minuto": "34'10\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 2048
        },
        "jugador": "Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-of-2048.mp4"
      },
      {
        "clip": "def-c05",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 5,
        "nota": "El Castilla pierde el balón tras su saque de banda en la izquierda y el Huesca sale por su derecha, el que conduce cae junto a la cal, poco antes de la línea de medio campo, rodeado de tres del Castilla (Martínez sobre Cristian Herrera, según Hudl). Por detrás del balón quedan 4 de campo (uno, muy cerca de la acción) y Navarro, que está fuera de plano pero claramente detrás, el Huesca saca en corto hacia el s 2240 y juega hacia atrás.",
        "minuto": "37'10\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 2228
        },
        "jugador": "Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-def-2228.mp4"
      },
      {
        "clip": "def-c06",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 7,
        "nota": "Disputa pegada a la banda derecha del Huesca, unos 10 m dentro del campo del Castilla: dos jugadores del Castilla y el del Huesca acaban en el suelo (Aguado sobre Gómez, con Ciria en la acción, según Hudl). El Castilla tiene por detrás del balón a 6 de campo, uno de ellos muy cerca de la acción, y a Navarro, el saque no llega a verse.",
        "minuto": "37'40\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 2258
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-def-2258.mp4"
      },
      {
        "clip": "of-c09",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 5,
        "nota": "El Castilla recupera cerca de la banda izquierda, unos metros dentro de su campo, y el receptor cae entre varios rivales que le aprietan (Mario García sobre Roberto Martín, según Hudl). Al Huesca lo coge adelantado: por detrás del balón quedan 4 de campo y el portero, que está fuera de plano pero claramente detrás, el saque no llega a verse.",
        "minuto": "38'18\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 2296
        },
        "jugador": "Roberto Martín",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-of-2296.mp4"
      },
      {
        "clip": "def-c07",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 8,
        "nota": "Tras perder el balón un compañero cerca del área del Huesca, dos jugadores del Castilla aprietan en la presión a Kembo, que sale con él hacia la izquierda, y lo derriban (Yáñez, según Hudl), con el asistente levantando la bandera. Por detrás del balón quedan 7 de campo y Navarro, que está fuera de plano igual que un central pero ambos claramente detrás, otros dos del Castilla están a la altura del balón y el saque no llega a verse.",
        "minuto": "39'31\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 2369
        },
        "jugador": "Daniel Yáñez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-def-2369.mp4"
      },
      {
        "clip": "of-c10",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 10,
        "nota": "El jugador del Castilla protege el balón hacia el rincón derecho de su campo, junto a su línea de fondo y cerca del banderín, y cae ante el rival que le aprieta por detrás (Mario García sobre Roberto Martín, según Hudl). Queda todo el Huesca por delante salvo el que comete la falta: 9 de campo y el portero, que está fuera de plano pero claramente detrás, el saque no llega a verse.",
        "minuto": "42'22\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 2540
        },
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-of-2540.mp4"
      },
      {
        "clip": "of-c11",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 7,
        "nota": "Tras un despeje largo de Gazzaniga, Mario García derriba a Joan Martínez en la disputa, unos 12 m por detrás del centro del campo (nombres según Hudl). Un jugador del Castilla se queda en el suelo y varios del Huesca protestan. El saque no llega a verse. Entre: 6 de campo más el portero, sin contar a otro del Huesca que está a la altura de la disputa.",
        "minuto": "44'44\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 2682
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-of-2682.mp4"
      },
      {
        "clip": "def-c08",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 6,
        "nota": "El Huesca sale conduciendo por el centro, a unos 35 m de su línea de fondo, y el jugador que lleva el balón cae entre varios del Castilla que le rodean (Roberto Martín sobre Gorostidi, según Hudl). Quedan por detrás del balón 5 de campo (dos de ellos a sólo un par de metros) y Navarro, fuera de plano pero claramente detrás, el saque no llega a verse.",
        "minuto": "45+0'24\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 2722
        },
        "jugador": "Roberto Martín",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-def-2722.mp4"
      },
      {
        "clip": "def-c09",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 8,
        "nota": "Gómez recibe en la derecha, avanza cerca de la banda y cae por la entrada del jugador del Castilla que le persigue (Ciria, según Hudl), a unos 34 m de la línea de fondo, en el límite con el último tercio. El Castilla está replegado, con 7 de campo y Navarro por detrás del balón, el Huesca saca rápido y en corto hacia delante por la derecha.",
        "minuto": "45+1'47\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 2805
        },
        "jugador": "Alexis Ciria",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-def-2805.mp4"
      },
      {
        "clip": "of-c12",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 5,
        "nota": "Balón largo de Navarro hacia la banda derecha y falta de Mario García a Roberto Martín en la disputa, casi en la línea de medio campo (nombres según Hudl). Se saca en corto y hacia atrás, unos metros por detrás, para seguir jugando. Entre: 4 de campo más Gazzaniga, que está fuera de plano pero claramente detrás.",
        "minuto": "45'10\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 2905
        },
        "jugador": "Roberto Martín",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-of-2905.mp4"
      },
      {
        "clip": "def-c10",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 8,
        "nota": "El Huesca sale en corto desde atrás y, a unos 25 m de su portería, el que recibe de espaldas cae ante el jugador del Castilla que salta a presionarle por detrás (Martínez sobre Ander Gorostidi, según Hudl) y queda en el suelo. Por detrás del balón el Castilla tiene 7 de campo y a Navarro (fuera de plano pero claramente detrás), sin contar a otro que está a la altura del balón. El saque no llega a verse.",
        "minuto": "51'40\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 3295
        },
        "jugador": "Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-def-3295.mp4"
      },
      {
        "clip": "def-c11",
        "lado": "defensivo",
        "zona": "campo rival",
        "carril": "derecha",
        "distancia": "media",
        "entre": 1,
        "nota": "Balón largo del 15 (Molina) a la espalda de la defensa, a la derecha del ataque del Huesca: el 9 (Sergi Enrich) lo controla cerca de la banda, a la altura de la frontal del área, y el central que le persigue lo derriba por detrás (Mario Rivas, según Hudl), con el asistente levantando la bandera. En ese instante sólo Navarro está más cerca de la línea de fondo que el balón, porque el resto del Castilla viene replegando. El saque no llega a verse.",
        "minuto": "54'03\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 3438
        },
        "jugador": "Mario Rivas",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-def-3438.mp4"
      },
      {
        "clip": "of-c13",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 9,
        "nota": "Balón largo del Huesca a la espalda y Mario Rivas cae en la disputa con dos rivales, a unos 30 m de la portería del Castilla. Hudl da la falta a Sergi Enrich (la imagen no aclara cuál de los dos la hace). Rivas sigue varios segundos en el suelo y el saque no llega a verse. Entre: 8 de campo más Gazzaniga, fuera de plano pero claramente detrás.",
        "minuto": "57'01\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 3616
        },
        "jugador": "Mario Rivas",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-of-3616.mp4"
      },
      {
        "clip": "def-c12",
        "lado": "defensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 10,
        "nota": "Tras un saque de banda de Aguado, el Castilla pierde el balón y Kembo lo saca hacia el centro, a unos 28 m de su portería: el jugador del Castilla que le aprieta por detrás lo derriba (Ángel Carvajal, según Hudl). El Castilla tiene a los otros 9 de campo por detrás del balón, dos de ellos por muy poco, y a Navarro, fuera de plano pero claramente detrás. El Huesca reanuda sin prisa, hacia atrás, con Quique Fornos.",
        "minuto": "59'41\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 3776
        },
        "jugador": "Ángel Carvajal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-def-3776.mp4"
      },
      {
        "clip": "of-c14",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 9,
        "nota": "Al poco de sacar en corto otra falta, Cestero recibe de espaldas junto a la banda derecha y Sergi Enrich lo derriba por detrás, a unos 30 m de la portería del Castilla (nombres según Hudl). El saque no llega a verse: Hudl lo da a Joan Martínez a los 16 s de la marca. Entre: 8 de campo más Gazzaniga, fuera de plano pero claramente detrás.",
        "minuto": "60'13\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 3808
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-of-3808.mp4"
      },
      {
        "clip": "of-c15",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 5,
        "nota": "Balón dividido en la banda derecha, ya en campo del Huesca (unos 8-9 m pasado el centro): Cestero cae entre varios rivales y Hudl da la falta a Gómez. El árbitro la señala a favor del Castilla y el saque no llega a verse. Entre: 4 de campo más el portero, sin contar a los tres del Huesca que están en la disputa, a la altura del balón.",
        "minuto": "61'53\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 3908
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-of-3908.mp4"
      },
      {
        "clip": "of-c16",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 4,
        "nota": "Córner del Huesca desde su izquierda colgado al área pequeña: en el salto cargan sobre los centrales, dos jugadores del Castilla acaban en el suelo y el árbitro pita falta en ataque (según Hudl, de Ander Gorostidi sobre Joan Martínez). Por delante quedan tres del Huesca en la frontal y Gazzaniga (fuera de plano, contado). No se cuentan el sacador ni los del montón, que están a la altura del balón.",
        "minuto": "65'21\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 4116
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-of-4116.mp4"
      },
      {
        "clip": "of-c17",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 5,
        "nota": "El 22 Ander Gorostidi (se le lee el dorsal) llega tarde y derriba a un jugador del Castilla que se giraba con el balón por dentro del carril izquierdo, a unos 35 m de la portería propia (según Hudl, Aguado). Con el Huesca volcado arriba, por delante sólo quedan cuatro jugadores y Gazzaniga (fuera de plano, contado).",
        "minuto": "68'48\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 4323
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-of-4323.mp4"
      },
      {
        "clip": "of-c18",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 8,
        "nota": "Cestero (según Hudl) sale de la primera presión de Douglas Aurélio (8), lo agarran por detrás y cae nada más tocar atrás para el central. Hudl da a Jimmy Suárez como autor. El árbitro tarda 2-3 s en parar el juego, con Aguado protestando. Por delante, siete del Huesca y Gazzaniga (fuera de plano, contado).",
        "minuto": "70'15\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 4410
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-of-4410.mp4"
      },
      {
        "clip": "def-c13",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 9,
        "nota": "Saque de banda largo de Aguado hacia Rachad, que forcejea con Quique Fornos cerca de la banda, unos 15 m dentro del campo del Huesca, mientras otro rival despeja de cabeza, y el árbitro pita enseguida. Hudl la da como mano de Rachad, pero en la imagen no se distingue la mano, sólo el forcejeo. Por detrás del balón quedan 8 de campo y Navarro (fuera de plano pero claramente detrás), sin contar a otro que está a la altura del balón, y el Huesca saca en corto.",
        "minuto": "72'51\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 4566
        },
        "jugador": "Rachad Fettal",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-def-4566.mp4"
      },
      {
        "clip": "of-c19",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 7,
        "nota": "Balón dividido junto a la banda izquierda, unos metros dentro de campo propio: el 8 Douglas Aurélio forcejea con Martínez (según Hudl) y lo tira al suelo. El asistente levanta la bandera y Hudl registra amarilla, que no se ve en estas imágenes. Por delante, seis del Huesca y Gazzaniga (fuera de plano, contado). El 31 Osán Ascaso está casi a la altura del balón y no se cuenta.",
        "minuto": "73'11\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 4586
        },
        "jugador": "Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-of-4586.mp4"
      },
      {
        "clip": "of-c20",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 8,
        "nota": "Cestero (según Hudl) recupera en la banda derecha y conduce hacia atrás para proteger el balón. Luismi Redondo (según Hudl) lo persigue y lo derriba por detrás, pegado a la línea y unos metros dentro del campo del Huesca. Por delante quedan siete del Huesca y Gazzaniga.",
        "minuto": "76'01\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 4756
        },
        "jugador": "Jorge Cestero",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-of-4756.mp4"
      },
      {
        "clip": "def-c14",
        "lado": "defensivo",
        "zona": "campo rival",
        "carril": "izquierda",
        "distancia": "media",
        "entre": 8,
        "nota": "Tras un balón suelto junto a la banda lejana, Meso (22) va al suelo con Salva Ruiz (16) pegado a la línea, a unos 30 m de nuestra línea de fondo (los dos, según Hudl). El Castilla está replegado, con ocho por detrás del balón contando a Navarro, y sólo dos quedan por delante. El saque no llega a verse.",
        "minuto": "79'11\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 4946
        },
        "jugador": "Dani Meso",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-def-4946.mp4"
      },
      {
        "clip": "def-c15",
        "lado": "defensivo",
        "zona": "campo rival",
        "carril": "derecha",
        "distancia": "media",
        "entre": 6,
        "nota": "Osán (31) recibe de cara el pase atrás de Luismi Redondo, encara hacia dentro y Martínez (16, según Hudl) lo derriba a unos 30 m de nuestra línea de fondo, entre la banda y el lateral del área. Ciria (17) está a la altura del balón y no se cuenta. Un jugador del Castilla se queda tendido tras la acción y el saque no llega a verse.",
        "minuto": "80'47\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 5042
        },
        "jugador": "Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-def-5042.mp4"
      },
      {
        "clip": "of-c21",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 9,
        "nota": "Aguado protege el balón junto a su línea de fondo, cerca del córner izquierdo, y cae ante un jugador del Huesca (Luismi Redondo, 11, según Hudl). El asistente levanta la bandera y el árbitro la da. El Huesca se queda casi entero por delante del balón: cuento al portero y a un jugador de campo, los dos fuera de plano por la izquierda, y no al que aprieta a la altura del balón. El saque no sale en las imágenes.",
        "minuto": "84'40\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 5275
        },
        "jugador": "Diego Aguado",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-of-5275.mp4"
      },
      {
        "clip": "of-c22",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 8,
        "nota": "Fati se gira con el balón en campo propio, a unos 10 m del medio campo, y cae al llegarle por detrás Sergi Enrich (9). El asistente levanta la bandera. Osán Ascaso (31) queda justo por delante del balón (contado) y Luismi Redondo (11) ya por detrás. El portero, fuera de plano, también se cuenta. Al final de las imágenes el Castilla coloca el balón y aún no ha sacado.",
        "minuto": "86'03\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 5358
        },
        "jugador": "Fati Joao",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-of-5358.mp4"
      },
      {
        "clip": "of-c23",
        "lado": "ofensivo",
        "zona": "campo propio",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 10,
        "nota": "Pegado a la banda derecha y a la altura del borde de su área, Joan (según Hudl) protege el balón y un jugador del Huesca (Gómez, 21, según Hudl) le hace falta en la presión. Todo el Huesca queda por delante del balón, aunque uno se ve tapado en el grupo de la banda y el portero está fuera de plano (contados los dos). El saque no sale en las imágenes.",
        "minuto": "87'21\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 5436
        },
        "jugador": "Joan Martínez",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-of-5436.mp4"
      },
      {
        "clip": "of-c24",
        "lado": "ofensivo",
        "zona": "medio campo",
        "carril": "derecha",
        "distancia": "lejana",
        "entre": 7,
        "nota": "Balón suelto tras el saque largo del Castilla: Óscar (según Hudl) llega antes, unos metros dentro de campo propio, y Gómez (21, según Hudl) lo derriba. Óscar se queda en el suelo y el árbitro para el juego. Tres jugadores del Huesca quedan por detrás del balón. El portero, fuera de plano, está contado. El saque no sale en las imágenes.",
        "minuto": "88'11\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 5486
        },
        "jugador": "Oscar Naasei",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-of-5486.mp4"
      },
      {
        "clip": "def-c16",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "izquierda",
        "distancia": "lejana",
        "entre": 6,
        "nota": "Óscar (21) derriba a Gómez (21) pegado a la banda lejana, junto a la línea de medio campo y aún en campo del Huesca (los dos, según Hudl). Otro jugador del Castilla llega a la ayuda casi a la altura del balón y no se cuenta. La sacan en corto unos segundos después.",
        "minuto": "89'25\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 5560
        },
        "jugador": "Oscar Naasei",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-def-5560.mp4"
      },
      {
        "clip": "def-c17",
        "lado": "defensivo",
        "zona": "medio campo",
        "carril": "centro",
        "distancia": "lejana",
        "entre": 8,
        "nota": "En la disputa de un balón alto tras el despeje de Kembo, Meso (22) carga sobre Salva Ruiz (16), que cae en el borde lejano del círculo central, unos metros dentro del campo del Castilla (los dos, según Hudl). El Castilla salía de su área y tiene ocho por detrás del balón contando a Navarro.",
        "minuto": "90+0'55\"",
        "hudl": {
          "url": "https://www.hudl.com/watch/video/VmlkZW82YjMzNjM1NmI1MDM5ZDRiZTIxY2U1MjA=",
          "seg": 5650
        },
        "jugador": "Dani Meso",
        "video": "https://rmcf-castilla.onrender.com/api/video/2026/faltas/clips/j17-huesca-def-5650.mp4"
      }
    ]
  }
];
