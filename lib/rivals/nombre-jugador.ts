/**
 * EL NOMBRE DE UN JUGADOR RIVAL, EL DE SU PLANTILLA (16/11/2026, ronda 16).
 *
 * Wyscout y Opta escriben «D. Flakus Bosilj» o «David Flakus Bosilj»; la
 * plantilla (hoja RIVALES) y el resto del área, «Flakus». Antes de pintar el
 * nombre de un rival que venga de Wyscout u Opta, se pasa por aquí con los
 * nombres de su plantilla.
 *
 * Vale si todas las palabras del nombre de la plantilla están en el de la otra
 * fuente y sólo una ficha casa; si no, se queda como venía (mejor el largo que
 * uno equivocado). Sólo para mostrar.
 *
 * CON EL NOMBRE COMPLETO DE LA HOJA (30/11/2026, jueces de marketing): en el
 * Jaén salían «M. Sanhaji» y «Mouhamadou Keita» (Wyscout, Opta) junto a «Moha»
 * y «Moha Keita» (su ficha), y «Marco Siverio» junto a «M. Siverio». Con el
 * nombre deportivo solo no hay palabra en común; con la columna JUGADOR de la
 * hoja («MOHAMED SANHAJI»), sí. Cada ficha puede llegar como texto (sólo el
 * nombre deportivo) o como `{ nombre, completo }`; se devuelve siempre el
 * deportivo, y sólo si casa UNA ficha.
 */

export type FichaNombre = string | { nombre: string; completo?: string };

const llano = (t: string) =>
  t
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

const deportivo = (f: FichaNombre) => (typeof f === "string" ? f : f.nombre);
const completo = (f: FichaNombre) => (typeof f === "string" ? "" : (f.completo ?? ""));

/** Los nombres deportivos, sin repetir. */
const unicos = (nombres: FichaNombre[]) => {
  const vistos = new Map<string, FichaNombre>();

  for (const f of nombres) {
    const clave = deportivo(f).trim();
    if (clave && !vistos.has(clave)) vistos.set(clave, f);
  }

  return [...vistos.values()];
};

/**
 * ¿Es «otro» el nombre completo de la hoja dicho de otra forma? Cada palabra de
 * «otro» es una palabra del completo o la inicial de una («M. Sanhaji» y
 * «MOHAMED SANHAJI»), y al menos una palabra entera de tres letras o más casa.
 */
function casaConCompleto(otro: string[], suyo: string[]) {
  if (otro.length === 0 || suyo.length === 0) return false;

  const enteras = otro.filter((p) => p.length >= 3 && suyo.includes(p));
  if (enteras.length === 0) return false;

  return otro.every((p) => suyo.includes(p) || (p.length === 1 && suyo.some((s) => s.startsWith(p))));
}

export function nombreDePlantilla(otro: string, nombres: FichaNombre[]): string {
  const lista = unicos(nombres);
  const suyas = new Set(llano(otro));
  const igual = llano(otro).join(" ");

  /* El mismo nombre, tal cual, manda («Moha Keita» no es «Moha»). */
  const identicos = lista.filter((f) => llano(deportivo(f)).join(" ") === igual || (completo(f) && llano(completo(f)).join(" ") === igual));
  if (identicos.length === 1) return deportivo(identicos[0]);

  /* «D.» de Wyscout: la inicial también vale como palabra suelta. */
  const casan = lista.filter((f) => {
    const palabras = llano(deportivo(f));

    return palabras.length > 0 && palabras.every((p) => suyas.has(p));
  });

  if (casan.length === 1) return deportivo(casan[0]);
  if (casan.length > 1) return otro;

  /* Con el nombre completo de la hoja: «M. Sanhaji» → «Moha». */
  const otroLlano = llano(otro);
  const porCompleto = lista.filter((f) => completo(f) && casaConCompleto(otroLlano, llano(completo(f))));

  return porCompleto.length === 1 ? deportivo(porCompleto[0]) : otro;
}

/**
 * Lo mismo, con una segunda oportunidad (27/11/2026, ronda 10, jueces de
 * fútbol): Opta escribe «Jeremy Jorge» y la plantilla «Jeremy José». Si el
 * cruce entero no casa, vale el mismo nombre de pila (cuatro letras o más) con
 * la misma inicial del apellido, y sólo si casa UNA ficha. Si no, como venía.
 */
export function nombreDeRival(otro: string, nombres: FichaNombre[]): string {
  const directo = nombreDePlantilla(otro, nombres);
  if (directo !== otro || !otro.trim()) return directo;

  const suyas = llano(otro);
  /*
  | 16/12/2026 (jueces de fútbol): Opta escribe a algunos con una sola palabra
  | («Jimmy») y la plantilla, «Jimmy Suárez»: la amenaza decía «Jimmy» y el
  | once, «Jimmy Suárez». Una palabra de cuatro letras o más que es el nombre
  | de pila de UNA sola ficha (y no el apellido de otra) toma el de la ficha.
  */
  if (suyas.length === 1 && suyas[0].length >= 4) {
    const lista = unicos(nombres);
    const dePila = lista.filter((f) => {
      const palabras = llano(deportivo(f));
      return palabras.length >= 2 && palabras[0] === suyas[0];
    });
    const enOtroSitio = lista.some((f) => llano(deportivo(f)).slice(1).includes(suyas[0]));
    return dePila.length === 1 && !enOtroSitio ? deportivo(dePila[0]) : otro;
  }
  if (suyas.length < 2 || suyas[0].length < 4) return otro;

  const casan = unicos(nombres).filter((f) => {
    const palabras = llano(deportivo(f));
    return palabras.length >= 2 && palabras[0] === suyas[0] && palabras[palabras.length - 1].charAt(0) === suyas[suyas.length - 1].charAt(0);
  });

  return casan.length === 1 ? deportivo(casan[0]) : otro;
}
