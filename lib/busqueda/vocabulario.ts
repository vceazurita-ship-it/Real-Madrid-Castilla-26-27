/**
 * EL VOCABULARIO DEL BUSCADOR (Ctrl+K, 08/12/2026).
 *
 * Petición del analista: «que cualquier sección / subsección o palabra de
 * alguna página sea buscable en el buscador del menú y me lleve a ese punto
 * de esa página, y si es interpretando lo que necesito mucho mejor».
 *
 * Aquí sólo hay palabras: cómo se dice cada cosa en el vestuario («ABP» =
 * balón parado, «córner» / «corner», «xG» = goles esperados, «HSR» = carrera
 * rápida…) y qué rankings se pueden contestar sin abrir ninguna pantalla. Lo
 * usan las dos puntas, y por eso no importa nada de React:
 *
 *   - `scripts/indice-busqueda.mjs`, que escribe el índice
 *     (`public/data/indice-busqueda.json`) con estas mismas palabras;
 *   - `lib/busqueda/interprete.ts`, que entiende la pregunta en la paleta.
 *
 * Todo gratis: reglas y vocabulario, ninguna IA de pago.
 */

/** Sin acentos, en minúsculas y sin signos: «¿Córner?» → «corner». */
export function pliega(texto: string): string {
  return String(texto ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[′'’`´]/g, "")
    .replace(/[^a-z0-9ñ]+/g, " ")
    .trim();
}

/*
| SINÓNIMOS. Cada fila: las formas en que se dice (ya plegadas) y la palabra
| canónica con la que se busca. Las de varias palabras se cambian antes que
| las sueltas. La canónica también es una forma: «abp» sigue siendo «abp».
*/
export const SINONIMOS: [string[], string][] = [
  [["balon parado", "balones parados", "acciones a balon parado", "accion a balon parado", "abp"], "abp"],
  [["saque de esquina", "saques de esquina", "corner", "corners", "corneres", "corne"], "corner"],
  [["saque de banda", "saques de banda", "saque banda", "throw in", "throw ins"], "saquebanda"],
  [["tiro libre", "tiros libres", "falta directa", "faltas directas", "falta lateral", "faltas laterales"], "faltaabp"],
  [["penalti", "penaltis", "penalty", "penaltys", "pena maxima"], "penalti"],
  [["goles esperados", "gol esperado", "expected goals", "xg"], "xg"],
  [["asistencias esperadas", "xa"], "xa"],
  [["carrera rapida", "carreras rapidas", "alta velocidad", "hsr", "alta intensidad"], "hsr"],
  [["carga alta", "hmld", "aceleraciones y frenadas"], "hmld"],
  /* 08/12/2026 (jueces): la presión tras pérdida no es el PPDA; van separadas. */
  [["presion tras perdida", "presion tras la perdida", "presion despues de perder", "reaccion tras perdida", "reaccion tras la perdida", "contrapresion", "presion tras perder"], "presiontras"],
  [["ppda", "presion", "presiona", "presionan", "pressing", "presion alta"], "presion"],
  [["gps", "catapult", "fisico", "fisicos", "carga fisica", "condicional", "metros", "distancia recorrida", "kilometros", "sprints", "sprint", "velocidad maxima"], "gps"],
  [["desmarque de ruptura", "desmarques de ruptura", "ruptura", "rupturas", "carreras a la espalda", "a la espalda"], "ruptura"],
  [["valoraciones", "valoracion", "notas", "nota", "puntuaciones", "puntuacion", "ratings", "rating"], "valoracion"],
  [["remata", "rematan", "rematador", "rematadores", "remates", "remate", "tiros", "tiro", "disparos", "disparo", "dispara", "chuta", "finaliza", "finalizacion"], "remate"],
  [["goleador", "goleadores", "maximo goleador", "pichichi", "marca los goles", "marcan los goles", "mete los goles", "quien marca", "quien mete"], "goleador"],
  [["goles", "gol", "marca", "marcan", "anota", "anotan"], "gol"],
  [["asistencias", "asistencia", "asiste", "asistente", "ultimo pase"], "asistencia"],
  [["regates", "regate", "regatea", "uno contra uno", "1v1", "encarar", "encara"], "regate"],
  [["duelos aereos", "duelo aereo", "juego aereo", "balon aereo", "por arriba", "cabeza", "cabezazos"], "aereo"],
  [["pases progresivos", "pase progresivo", "progresion", "progresa", "progresar"], "progresion"],
  [["recuperaciones", "recuperacion", "robos", "robo", "roba", "intercepciones", "interceptaciones", "intercepta"], "robo"],
  [["perdidas", "perdida", "pierde", "pierden"], "perdida"],
  [["centros", "centro", "centra", "centrar"], "centro"],
  [["paradas", "parada", "goles evitados", "paran"], "parada"],
  /* «el portero que más para»: «para» suelto es una preposición. */
  [["que mas para", "que mejor para"], "s_mas parada"],
  [["que menos para", "que peor para"], "s_menos parada"],
  [["pases clave", "pase clave", "jugadas clave", "jugadas claves", "ocasiones creadas", "crea ocasiones"], "paseclave"],
  [["posesion", "posesiones", "tener el balon", "tiene el balon", "dominio del balon"], "posesion"],
  [["video", "videos", "clips", "clip", "imagenes", "en video"], "video"],
  /* «cómo defiende X a balón parado»: lo defensivo, no el estilo. */
  [["como defiende", "como defienden", "su defensa", "defiende", "defienden"], "contra"],
  [["como juega", "como juegan", "estilo", "estilo de juego", "como ataca", "sistema", "dibujo", "fases del juego"], "estilo"],
  [["once probable", "alineacion probable", "once tipo", "alineacion", "once", "titulares"], "once"],
  [["apercibidos", "apercibido", "lesionados", "lesionado", "lesiones", "sancionados", "sancionado", "sanciones", "bajas", "baja", "ciclo de amarillas"], "bajas"],
  [["quien tira", "quienes tiran", "quien saca", "quienes sacan", "lanzador", "lanzadores", "lanza", "lanzan", "tira", "tiran", "saca", "sacan", "sacador", "sacadores", "ejecutor"], "lanzador quien"],
  [["minutos", "minutos jugados", "cuanto juega", "cuanto ha jugado"], "minutos"],
  [["comparar", "compara", "comparalo", "comparativa", "comparacion", "versus", "vs"], "comparar"],
  [["ultimo partido", "como fue el partido", "partido de ayer", "partido pasado"], "postpartido"],
  [["proximo rival", "siguiente rival", "rival de la semana", "rival del finde", "proximo partido", "siguiente partido", "proximo", "siguiente"], "proximo"],
  [["plan de partido", "planes de partido", "plan del partido", "plan"], "plan"],
  [["informe previo", "previa", "informe pre"], "previa"],
  [["informe post", "post partido", "postpartido", "informe del partido"], "postpartido"],
  [["clasificacion", "tabla", "puntos", "historico"], "clasificacion"],
  [["quiniela", "quinielas"], "quiniela"],
  [["apuestas", "apuesta"], "apuesta"],
  [["en contra", "defensivo", "defensiva", "defensivos", "defensivas", "encajados", "encajado", "encaja", "encajan", "nos hacen", "recibidos", "recibe", "concedido", "concedidos", "concede", "conceden", "concedida", "concedidas"], "contra"],
  [["a favor", "ofensivo", "ofensiva", "ofensivos", "ofensivas"], "favor"],
  [["ficha", "perfil"], "ficha"],
  [["seguimiento", "objetivos individuales"], "seguimiento"],
  [["microciclo", "microciclos", "semana"], "microciclo"],
  [["jornada a jornada", "evolucion", "tendencia"], "evolucion"],
  [["area", "centros al area"], "area"],
  [["faltas", "falta", "tarjetas", "tarjeta"], "falta"],
  [["duelos", "duelo", "emparejamientos", "once contra once"], "duelo"],
  [["pizarra"], "pizarra"],
  [["viaje", "desplazamiento", "hotel", "autobus"], "viaje"],
  /* Los puestos. */
  [["delantero", "delanteros", "delantero centro", "punta", "puntas", "nueve", "ariete", "arietes"], "p_del"],
  [["extremo", "extremos", "mediapunta", "mediapuntas", "media punta", "extremos y mediapuntas"], "p_ban"],
  [["mediocentro", "mediocentros", "centrocampista", "centrocampistas", "medio centro", "medios", "pivote", "pivotes", "interior", "interiores", "volante"], "p_med"],
  [["central", "centrales", "defensa central", "zaguero", "zagueros"], "p_cen"],
  [["lateral", "laterales", "carrilero", "carrileros"], "p_lat"],
  [["portero", "porteros", "guardameta", "guardametas", "arquero", "meta"], "p_por"],
  /* Los superlativos. */
  [["mas y mejor", "el mas", "la mas", "los mas", "las mas", "mas", "mejor", "mejores", "maximo", "lider", "top", "destaca", "destacan"], "s_mas"],
  [["el menos", "los menos", "menos", "peor", "peores", "minimo"], "s_menos"],
  /* Preguntas. */
  [["quien", "quienes", "cual", "cuales", "que jugador", "que jugadores"], "quien"],
];

/**
 * Títulos que no dicen qué hay (08/12/2026, jueces): metodología y rótulos de
 * relleno. No entran en «En las pantallas».
 */
export const TITULOS_GENERICOS = new Set(
  [
    "mas claro", "como se mide", "como se calcula", "como se lee", "de donde sale cada dato", "de donde sale", "hoy", "lo que hay", "mandos", "las pestanas",
    "las tarjetas", "arriba", "que mide cada cosa", "como se usa", "resumen", "ojo", "mas", "menos", "nota de metodo", "el sello", "segunda lectura", "la vista",
    "filtros", "leyenda", "como se rellena", "editar", "abrirlo", "en pocas palabras",
  ],
);

/** Las palabras que no dicen nada en una búsqueda. */
export const VACIAS = new Set(
  "a al ante como con cual de del el en es esta este eso hay la las le lo los me mi mis mucho muy nos o para pero por que quiero saber se ser sin sobre su sus tal te tiene tienen un una uno unos unas ver y ya yo dame dime ensename mira mirar busca buscar donde esta estan cuanto cuantos cuantas hace hacen equipo equipos jugador jugadores partido partidos temporada".split(" "),
);

const PARES = SINONIMOS.flatMap(([formas, canon]) => formas.map((f) => [pliega(f), canon] as const)).sort((a, b) => b[0].split(" ").length - a[0].split(" ").length || b[0].length - a[0].length);

/**
 * El texto con cada forma cambiada por su palabra canónica. Las palabras que
 * no están en el vocabulario quedan como estaban (plegadas).
 */
export function canoniza(texto: string): string {
  let t = ` ${pliega(texto)} `;
  for (const [forma, canon] of PARES) {
    if (forma === canon) continue;
    if (t.includes(` ${forma} `)) t = t.split(` ${forma} `).join(` ${canon} `);
  }
  return t.trim().replace(/\s+/g, " ");
}

/** Las palabras canónicas del vocabulario (para no confundirlas con apellidos). */
export const CANONICAS = new Set(SINONIMOS.map(([, c]) => c));
/** Todas las formas sueltas del vocabulario. */
export const FORMAS = new Set(SINONIMOS.flatMap(([formas]) => formas.flatMap((f) => pliega(f).split(" "))));

/* ------------------------------------------------------------------ */
/*  RANKINGS QUE SE CONTESTAN EN LA PALETA                             */
/* ------------------------------------------------------------------ */

export type PuestoBusqueda = "POR" | "CEN" | "LAT" | "MED" | "BAN" | "DEL";

export const PUESTO_DE_PALABRA: Record<string, PuestoBusqueda> = {
  p_del: "DEL",
  p_ban: "BAN",
  p_med: "MED",
  p_cen: "CEN",
  p_lat: "LAT",
  p_por: "POR",
};

export const NOMBRE_PUESTO: Record<PuestoBusqueda | "todos", { uno: string; varios: string }> = {
  POR: { uno: "portero", varios: "Porteros" },
  CEN: { uno: "central", varios: "Centrales" },
  LAT: { uno: "lateral", varios: "Laterales" },
  MED: { uno: "medio", varios: "Medios" },
  BAN: { uno: "extremo o mediapunta", varios: "Extremos y mediapuntas" },
  DEL: { uno: "delantero", varios: "Delanteros" },
  todos: { uno: "jugador", varios: "Jugadores" },
};

/**
 * Un ranking: qué columnas de Wyscout (Player Stats de los dos grupos) y qué
 * palabras lo piden. Con una columna se ordena por su valor; con varias, por
 * la media de sus percentiles dentro del puesto (los de 270′ o más) —lo mismo
 * que hace /scout-liga con `?orden=`—.
 */
export type Ranking = {
  clave: string;
  /** «más y mejor rematan»: lo que se escribe tras «Delanteros que…». */
  verbo: string;
  columnas: string[];
  /** Palabras canónicas que lo piden (todas deben estar). */
  pide: string[];
  /** Rótulo corto de cada columna para la respuesta. */
  rotulos: string[];
};

export const RANKINGS: Ranking[] = [
  { clave: "remates", verbo: "más y mejor rematan", columnas: ["Remates/90", "xG/90"], pide: ["remate"], rotulos: ["remates/90", "xG/90"] },
  { clave: "xg", verbo: "más xG generan", columnas: ["xG/90"], pide: ["xg"], rotulos: ["xG/90"] },
  { clave: "goles", verbo: "más goles marcan", columnas: ["Goles"], pide: ["gol"], rotulos: ["goles"] },
  { clave: "asistencias", verbo: "más asistencias dan", columnas: ["Asistencias", "xA/90"], pide: ["asistencia"], rotulos: ["asistencias", "xA/90"] },
  { clave: "xa", verbo: "más xA generan", columnas: ["xA/90"], pide: ["xa"], rotulos: ["xA/90"] },
  { clave: "regates", verbo: "más y mejor regatean", columnas: ["Regates/90", "Regates realizados, %"], pide: ["regate"], rotulos: ["regates/90", "% acierto"] },
  { clave: "aereos", verbo: "mejor van por arriba", columnas: ["Duelos aéreos en los 90", "Duelos aéreos ganados, %"], pide: ["aereo"], rotulos: ["aéreos/90", "% ganados"] },
  { clave: "progresion", verbo: "más progresan con el pase", columnas: ["Pases progresivos/90", "Carreras en progresión/90"], pide: ["progresion"], rotulos: ["pases progresivos/90", "carreras/90"] },
  { clave: "robos", verbo: "más recuperan", columnas: ["Interceptaciones/90", "Acciones defensivas realizadas/90"], pide: ["robo"], rotulos: ["interceptaciones/90", "acciones defensivas/90"] },
  { clave: "centros", verbo: "más y mejor centran", columnas: ["Centros/90", "Precisión centros, %"], pide: ["centro"], rotulos: ["centros/90", "% acierto"] },
  { clave: "paradas", verbo: "más paran", columnas: ["Paradas, %", "Goles evitados/90"], pide: ["parada"], rotulos: ["% paradas", "goles evitados/90"] },
  { clave: "paseclave", verbo: "más ocasiones crean", columnas: ["Jugadas claves/90", "xA/90"], pide: ["paseclave"], rotulos: ["pases clave/90", "xA/90"] },
  { clave: "duelos", verbo: "más duelos ganan", columnas: ["Duelos ganados, %", "Duelos/90"], pide: ["duelo"], rotulos: ["% ganados", "duelos/90"] },
];

/** Minutos para salir en una respuesta (los mismos que el filtro por defecto de /scout-liga). */
export const MINUTOS_RESPUESTA = 450;
/** Minutos para entrar en la vara del percentil (MINUTOS_REFERENCIA de /scout-liga). */
export const MINUTOS_VARA = 270;
