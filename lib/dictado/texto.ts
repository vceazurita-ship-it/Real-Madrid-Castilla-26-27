/**
 * DICTADO POR VOZ EN TODA LA APP (26/12/2026, el analista: «que la app tenga
 * entrada de audio y en cada parte de inclusión de texto de la app se pueda
 * hacer por audio, sobre todo para el uso desde el móvil»).
 *
 * Lo puro del dictado: convertir lo dictado en texto con sus signos y
 * encajarlo en lo que ya había escrito. Sin DOM ni imports, para poder
 * probarlo con node a secas (scripts/prueba-dictado.mjs).
 */

/*
| Los signos que se dictan. «punto» y «coma» sólo cuando suenan a signo: «el
| punto de penalti» o «un punto fuerte» son fútbol, no puntuación. Por eso
| «punto» no se toca detrás de un artículo o determinante, ni delante de las
| palabras con que suele ir como sustantivo.
*/
const ANTES_PUNTO_SUSTANTIVO =
  /(?:^|\s)(?:el|un|ese|este|aquel|al|del|buen|mal|primer|segundo|tercer|cada|otro|su|mi|tu|nuestro|vuestro|ningún|algún|qué|cuyo|mismo)\s+$/i;
const TRAS_PUNTO_SUSTANTIVO = /^\s+(?:de|del|fuerte|fuertes|débil|débiles|final|muerto|ciego|clave|negro|medio|álgido|flaco|exacto|justo|en\s+el|en\s+que|a\s+favor|en\s+contra|por\s+partido)\b/i;
const ANTES_COMA_SUSTANTIVO = /(?:^|\s)(?:en|un|el|del|de|estado\s+de)\s+$/i;

/** Mayúscula para la primera letra de una cadena (respeta lo que ya venga en mayúscula). */
const mayuscula = (s: string) => s.replace(/^(\s*)(\p{Ll})/u, (_m, esp: string, l: string) => esp + l.toLocaleUpperCase("es-ES"));

/**
 * Cambia las palabras de puntuación dictadas por su signo y deja los
 * espacios bien puestos. `unaLinea` (inputs) cambia los saltos por espacios.
 */
export function puntua(dictado: string, { unaLinea = false }: { unaLinea?: boolean } = {}): string {
  let t = ` ${dictado.replace(/\s+/g, " ").trim()} `;

  /* Primero lo de varias palabras, para que «punto y coma» no se quede en «. y ,». */
  t = t.replace(/\s(?:nueva\s+línea|nueva\s+linea|salto\s+de\s+línea|salto\s+de\s+linea|punto\s+y\s+aparte|nuevo\s+párrafo|nuevo\s+parrafo)(?=[\s.,;:!?]|$)/gi, (m) =>
    /punto/i.test(m) ? " .\n" : " \n",
  );
  t = t.replace(/\spunto\s+y\s+coma(?=\s)/gi, " ;");
  t = t.replace(/\spunto\s+y\s+seguido(?=\s)/gi, " .");
  t = t.replace(/\s(?:abrir|abre)\s+interrogación(?=\s)/gi, " ¿");
  t = t.replace(/\s(?:cerrar|cierra)\s+interrogación(?=\s)/gi, " ?");
  t = t.replace(/\s(?:abrir|abre)\s+exclamación(?=\s)/gi, " ¡");
  t = t.replace(/\s(?:cerrar|cierra)\s+exclamación(?=\s)/gi, " !");
  t = t.replace(/\s(?:signo\s+de\s+)?interrogación(?=\s)/gi, " ?");
  t = t.replace(/\s(?:signo\s+de\s+)?exclamación(?=\s)/gi, " !");

  /* «punto» y «coma» sueltos, con cuidado de no comerse el fútbol. */
  t = t.replace(/\s(punto|coma)(?=\s)/gi, (m, palabra: string, pos: number, todo: string) => {
    const antes = todo.slice(0, pos + 1);
    const despues = todo.slice(pos + m.length);
    if (/^punto$/i.test(palabra)) {
      if (ANTES_PUNTO_SUSTANTIVO.test(antes) || TRAS_PUNTO_SUSTANTIVO.test(despues)) return m;
      return " .";
    }
    if (ANTES_COMA_SUSTANTIVO.test(antes)) return m;
    return " ,";
  });

  /* Espacios: ninguno antes del signo, uno después; nada alrededor de un salto. */
  t = t.replace(/[ \t]+([.,;:!?])/g, "$1");
  t = t.replace(/([¿¡])[ \t]+/g, "$1");
  t = t.replace(/([.,;:!?])(?=[^\s.,;:!?\n)])/g, "$1 ");
  t = t.replace(/[ \t]*\n[ \t]*/g, "\n");
  /* Dos signos seguidos de lo mismo («. .») se quedan en uno. */
  t = t.replace(/([.,;])\s*\1/g, "$1");
  t = t.replace(/[ \t]{2,}/g, " ");

  /* En una sola línea, el salto dictado es un espacio (y sin mayúscula detrás). */
  if (unaLinea) t = t.replace(/[ \t]*\n[ \t]*/g, " ");

  /* Mayúscula tras punto, interrogación, exclamación o salto. */
  t = t.replace(/([.!?]\s+|\n)(\p{Ll})/gu, (_m, sep: string, l: string) => sep + l.toLocaleUpperCase("es-ES"));

  return t.replace(/^ +| +$/g, "");
}

/** Palabras corrientes que el motor de voz capitaliza al empezar y que en mitad de frase van en minúscula. */
const PALABRAS_CORRIENTES = new Set(
  "el la los las lo le les un una unos unas y e o u ni pero que de del al a en con por para sin sobre se no su sus mi mis tu tus muy más ya si es son está están hay como cuando donde porque pues entonces también este esta estos estas ese esa eso".split(" "),
);

/** El resultado de encajar lo dictado: el valor nuevo y dónde queda el cursor. */
export type Encaje = { valor: string; cursor: number; insertado: string };

/**
 * Mete `dictado` (ya puntuado) entre `antes` y `despues`, como si se hubiera
 * tecleado en el cursor: espacio para separarlo de la palabra de al lado,
 * mayúscula si empieza frase y nada de espacio delante de un signo.
 */
export function encaja(antes: string, dictado: string, despues: string): Encaje {
  let d = dictado;
  if (!d) return { valor: antes + despues, cursor: antes.length, insertado: "" };

  const empiezaFrase = antes.trim() === "" || /[.!?¿¡]\s*$|\n\s*$/.test(antes);
  if (empiezaFrase) d = mayuscula(d);
  else {
    /* El motor de voz pone mayúscula al principio de cada frase; en mitad de
       una frase ya escrita, la primera palabra va en minúscula SÓLO si es una
       palabra corriente («Con el nueve» → «con el nueve»). Lo demás puede ser
       un nombre propio («Gori», «Khalid», «Gonzalo García») y se respeta. */
    const primera = d.match(/^\p{Lu}\p{Ll}*/u)?.[0] ?? "";
    if (primera && PALABRAS_CORRIENTES.has(primera.toLocaleLowerCase("es-ES"))) d = primera.toLocaleLowerCase("es-ES") + d.slice(primera.length);
  }

  const signoDelante = /^[.,;:!?)\n]/.test(d);
  if (antes && !/[\s(¿¡]$/.test(antes) && !signoDelante) d = ` ${d}`;
  if (antes && signoDelante && /[ \t]$/.test(antes) && /^[.,;:!?)]/.test(d)) {
    /* «hola |» + «, qué tal» → «hola, qué tal». */
    antes = antes.replace(/[ \t]+$/, "");
  }
  if (despues && !/^[\s.,;:!?)]/.test(despues) && !/[\s\n]$/.test(d)) d = `${d} `;

  return { valor: antes + d + despues, cursor: antes.length + d.length, insertado: d };
}

/** Tipos de <input> que se dictan: los de texto libre. */
export const TIPOS_INPUT_DICTABLES = new Set(["text", "search", ""]);
