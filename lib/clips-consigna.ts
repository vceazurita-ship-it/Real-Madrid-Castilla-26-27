/**
 * «CÓMO JUGARLE» (11/12/2026) · Clips rival.
 *
 * Los jueces: «cada jugador termina en datos sin una consigna». Del rasgo con
 * más peso que tiene vídeo (o el primero, si ninguno lo tiene) sale UNA orden
 * para el cuerpo técnico, atada a su título («Remate · zurda, frontal» →
 * «cerrarle la zurda en la frontal»). Sólo para los rasgos que dicen algo que
 * se pueda trabajar; si no hay ninguno, nada (lo que no tiene dato no se nombra).
 * Puro: lo prueban scripts/prueba-consigna.cjs y lo pinta /laboratorio/jugadores-rival.
 */

export type RasgoConsigna = { clave: string; titulo: string; texto?: string; enVideo?: boolean; reciente?: boolean };

const tras = (titulo: string) => (titulo.split("·")[1] ?? "").trim().toLowerCase();

function consignaDe(r: RasgoConsigna): string | null {
  const t = r.titulo.toLowerCase();
  const detalle = tras(r.titulo);
  switch (r.clave) {
    case "finalizacion":
      return detalle ? `Que no remate cómodo: ${detalle}. Cerrarle ese perfil antes de que arme` : "Que no remate cómodo: encima en la frontal";
    case "regateDireccion":
      return detalle ? `En el uno contra uno, quitarle su salida (${detalle}) y llevarle al otro lado` : "En el uno contra uno, quitarle su salida buena";
    case "piernaCambiada":
      return t.includes("cambiada") ? "Tapar su diagonal hacia dentro: que tenga que ir por fuera a su pierna mala" : "Llevarle hacia dentro: por fuera centra con su pierna buena";
    case "centros":
      return detalle ? `Saltar antes del centro y vigilar dónde lo pone: ${detalle}` : "Saltar antes de que centre";
    case "progresa":
      return detalle ? `Cortarle la vía por la que progresa: ${detalle}` : "Cortarle la vía por la que progresa";
    case "transicion":
      return "Tras perderla, su primera acción es la peligrosa: falta táctica o repliegue inmediato sobre él";
    case "riesgo":
      return "Presionarle en su campo: arriesga y pierde balones ahí";
    case "salida":
      return detalle ? `Presionar su salida (${detalle}) y orientarle hacia el lado fuerte nuestro` : "Presionar su salida";
    case "duelosAereos":
      return t.includes("pierde") ? "Buscarle por arriba: pierde los duelos aéreos" : t.includes("gana") ? "Evitar el balón aéreo a su zona: los gana" : null;
    case "anticipacion":
      return t.includes("delante") ? "Atacar su espalda: salta a anticipar y deja hueco" : "Recibir delante de él: espera atrás y no salta";
    case "unoContraUno":
      return t.includes("le superan") ? "Atacarle en el uno contra uno por su banda" : "No encararle: mejor combinar y atacar su espalda";
    case "llegadas":
      return t.includes("poco") ? null : "Seguir su llegada desde segunda línea: el que salta con él no lo suelta";
    case "apoyos":
      return "Anticipar en su recepción de espaldas: que no pueda descargar de cara";
    case "desmarque":
      return "Vigilar la profundidad: el central no le deja la espalda libre";
    case "paradasTipo":
      return t.includes("cerca") ? "Probarle de lejos: para mejor los tiros de cerca" : "Buscar el remate de cerca: para mejor de lejos";
    case "salidas":
      return t.includes("alto") ? "Centros tensos y lejos de él: sale bien por alto" : "Cuidado con el balón a la espalda: sale fuera del área";
    default:
      return null;
  }
}

/** La orden principal y de qué rasgo sale, o null si ningún rasgo da para una. */
export function comoJugarle(rasgos: RasgoConsigna[]): { texto: string; de: string; porque: string | null } | null {
  const orden = [...rasgos.filter((r) => r.enVideo && !r.reciente), ...rasgos.filter((r) => !r.enVideo || r.reciente)];
  for (const r of orden) {
    const texto = consignaDe(r);
    if (texto) return { texto, de: r.titulo, porque: porqueDe(r.texto) };
  }
  return null;
}

/**
 * La cifra que sostiene la orden (2.ª ronda de jueces, 11/12: «la misma frase
 * para tres jugadores; cada consigna con su cifra»): la primera frase del texto
 * del rasgo que lleve un número, tal cual. Si no hay número, nada.
 */
export function porqueDe(texto?: string): string | null {
  if (!texto) return null;
  const frases = texto.split(/(?<=[.;])\s+/).map((f) => f.trim().replace(/[.;]$/, "")).filter(Boolean);
  return frases.find((f) => /\d/.test(f)) ?? null;
}

/** «Real Jaén» → «Jaén», «Rayo Majadahonda» → «Majadahonda», «Atlético Madrileño» → «At. Madrileño»: corto y sin ambigüedad. */
export function equipoCorto(nombre: string) {
  const n = (nombre ?? "").trim();
  if (!n) return "";
  if (/^atl[ée]tico\s+/i.test(n)) return n.replace(/^atl[ée]tico\s+/i, "At. ");
  const sin = n.replace(/^(real|rayo|cd|ud|sd|cf|rcd|club|deportivo|juventud|sporting|racing)\s+/i, "").trim();
  return sin || n;
}
