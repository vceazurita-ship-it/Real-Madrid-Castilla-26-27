/**
 * LAS ERRATAS DEL TEXTO DEL ANALISTA (30/10/2026).
 *
 * El informe del rival se escribe deprisa, entre partido y partido, y salía
 * tal cual en la charla: «especíalmente», «recepciónes», «tambien». Como
 * `conTildes`, esto **sólo pinta**: lo guardado en la hoja no se toca, y en
 * edición se ve lo escrito.
 *
 * Es una lista cerrada de palabras que en español sólo se escriben de una
 * manera; una palabra que no está en la lista se deja como viene.
 */

const ARREGLO: Record<string, string> = {
  /* Tilde que sobra. */
  "especíalmente": "especialmente",
  "recepciónes": "recepciones",
  "transiciónes": "transiciones",
  "posiciónes": "posiciones",
  "situaciónes": "situaciones",
  "acciónes": "acciones",
  "presiónes": "presiones",
  "intenciónes": "intenciones",
  "conducciónes": "conducciones",
  /* Tilde que falta. */
  tambien: "también",
  ademas: "además",
  despues: "después",
  rapido: "rápido",
  rapida: "rápida",
  rapidos: "rápidos",
  rapidas: "rápidas",
  balon: "balón",
  transicion: "transición",
  posicion: "posición",
  presion: "presión",
  recepcion: "recepción",
  conduccion: "conducción",
  intencion: "intención",
  situacion: "situación",
  accion: "acción",
  linea: "línea",
  lineas: "líneas",
  area: "área",
  areas: "áreas",
  practicamente: "prácticamente",
  facilmente: "fácilmente",
  dificil: "difícil",
  dificiles: "difíciles",
  util: "útil",
  utiles: "útiles",
  ultimo: "último",
  ultima: "última",
  ultimos: "últimos",
  ultimas: "últimas",
  tecnico: "técnico",
  tecnica: "técnica",
  fisico: "físico",
  fisica: "física",
  maximo: "máximo",
  minimo: "mínimo",
  segun: "según",
  aqui: "aquí",
  alli: "allí",
  tambíen: "también",
  /* 10/11/2026 (jueces): las que salieron en la charla del Nàstic. */
  recurrido: "recorrido",
  disminuyo: "disminuyó",
  /* 11/11/2026 (jueces): la del plan del Nàstic. */
  sentimento: "sentimiento",
  sentimentos: "sentimientos",
  /* 05/12/2026 (jueces de fútbol): la del Scout colectivo del Real Jaén. */
  "difícultad": "dificultad",
  "difícultades": "dificultades",
};

/* Una palabra suelta: letras (con tildes) y nada pegado. */
const PALABRA = /[\p{L}]+/gu;

/** El texto con las erratas de la lista corregidas, respetando la mayúscula inicial. */
export function sinErratas(texto: string): string {
  if (!texto) return texto;

  /*
  | Lo que no es una palabra suelta (10/11/2026, jueces): «defensa en. bloque»
  | (un punto tras una preposición, antes de minúscula) y «Si, se encuentran»
  | (el «sí» afirmativo al empezar la frase).
  */
  /* 11/11/2026 (marketing): «especialmente por dentro .» — el espacio antes del signo. */
  const arreglado = texto
    .replace(/[ \t]+([.,;:])(?=\s|$)/g, "$1")
    .replace(/\b(en|de|del|al|a|con|por|y)\.\s+(?=\p{Ll})/gu, "$1 ")
    .replace(/(^|[.!?]\s+|\n)Si,\s/g, "$1Sí, ")
    /*
    | 20/11/2026 (ronda 5, fútbol): «muy activo e saltos» y «saltan a CT's». La
    | «e» suelta sólo va delante de «i»/«hi»; delante de otra letra es «en».
    | «CT's» (plural inglés) es «centrales».
    */
    .replace(/(^|\s)e\s+(?![iíIÍyY]|h[iíIÍ])(?=\p{Ll})/gu, "$1en ")
    .replace(/\bCT['’]?s\b/g, "centrales");

  return arreglado.replace(PALABRA, (palabra) => {
    const bien = ARREGLO[palabra.toLowerCase()];

    if (!bien || bien === palabra.toLowerCase()) return palabra;

    /* «TAMBIEN» en mayúsculas se deja: es un rótulo, no una errata de tilde. */
    if (palabra === palabra.toUpperCase() && palabra.length > 1) return palabra;

    return palabra[0] === palabra[0].toUpperCase() ? bien[0].toUpperCase() + bien.slice(1) : bien;
  });
}
