/**
 * EL RASGO DE WYSCOUT EN LENGUAJE DE VESTUARIO (25/12/2026, ronda 3 de los
 * jueces en Clips del rival: «"Posesión tras interceptar · P8" o "xG en
 * contra · P17" no son lenguaje de vestuario ni dicen contra quién»).
 *
 * Cada rasgo de lib/rivals/perfil-wyscout.ts pasa a una frase con su base:
 * «Pisa mucho el área: más que el 99 % de los de su puesto». El percentil del
 * rasgo ya va «más alto, mejor para él» (en las métricas en las que menos es
 * mejor viene dado la vuelta), así que:
 *   - punto fuerte de una métrica en la que más es mejor: «más que el P %»;
 *   - punto fuerte de una en la que menos es mejor: «menos que el P %»;
 *   - punto débil: al revés, con 100 − P.
 * Sin frase conocida, el nombre de la métrica, sin «/90».
 */

import type { RasgoWyscout } from "@/lib/rivals/perfil-wyscout";

type Frase = { re: RegExp; alto: string; bajo: string };

const sinTildes = (v: string) => v.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/* El orden importa: lo más concreto primero («duelos aéreos ganados» antes que «duelos aéreos»). */
const FRASES: Frase[] = [
  { re: /toques en el area/, alto: "Pisa mucho el área", bajo: "Apenas pisa el área" },
  { re: /aceleracion/, alto: "Acelera mucho con balón", bajo: "Apenas acelera con balón" },
  { re: /carreras en progresion|conducciones progresivas/, alto: "Conduce mucho hacia delante", bajo: "Apenas conduce hacia delante" },
  { re: /regates (ganados|realizados)/, alto: "Gana muchos regates", bajo: "Gana pocos regates: encararle" },
  { re: /regates/, alto: "Encara mucho", bajo: "Apenas encara" },
  { re: /(precision|acierto de) pases? (progresivos?|hacia a?delante)/, alto: "Acierta al jugar hacia delante", bajo: "Acierta poco al jugar hacia delante" },
  { re: /pases? progresivos?/, alto: "Juega mucho hacia delante", bajo: "Apenas juega hacia delante: apretarle" },
  /* 27/12/2026 (fútbol: «Pases hacia adelante: menos que el 98 %», el nombre en crudo). */
  { re: /pases? hacia a?delante/, alto: "Juega mucho hacia delante", bajo: "Apenas juega hacia delante" },
  { re: /(ataques?|desmarques?|carreras?) (a|al|a la) espalda/, alto: "Ataca mucho la espalda", bajo: "Apenas ataca la espalda" },
  { re: /penalti/, alto: "Acierta desde el punto de penalti", bajo: "Falla desde el punto de penalti" },
  { re: /ultimo tercio/, alto: "Mete mucho balón al último tercio", bajo: "Apenas mete balón al último tercio" },
  { re: /jugadas claves|pases? clave|^xa/, alto: "Da muchas ocasiones", bajo: "Apenas da ocasiones" },
  { re: /xg en contra|goles esperados en contra/, alto: "Con él se concede poco peligro", bajo: "Con él se concede mucho peligro" },
  { re: /goles evitados/, alto: "Para más de lo esperado", bajo: "Para menos de lo esperado" },
  { re: /paradas/, alto: "Para mucho de lo que le llega", bajo: "Para poco de lo que le llega" },
  { re: /salidas/, alto: "Sale mucho de la portería", bajo: "Apenas sale de la portería" },
  { re: /goles de cabeza/, alto: "Marca de cabeza", bajo: "Apenas marca de cabeza" },
  { re: /(remates|tiros) a (puerta|la porteria)/, alto: "Remata mucho entre palos", bajo: "Remata poco entre palos" },
  { re: /^xg/, alto: "Genera mucho peligro de remate", bajo: "Apenas genera remates de peligro" },
  { re: /remates|tiros/, alto: "Remata mucho", bajo: "Apenas remata" },
  { re: /duelos aereos ganados/, alto: "Gana mucho por alto", bajo: "Gana poco por alto: buscarle por arriba" },
  { re: /duelos aereos/, alto: "Va mucho por alto", bajo: "Apenas va por alto" },
  { re: /duelos defensivos ganados/, alto: "Gana muchos duelos defensivos", bajo: "Gana pocos duelos defensivos: encararle" },
  { re: /duelos defensivos/, alto: "Entra mucho al duelo", bajo: "Apenas entra al duelo" },
  { re: /posesion.*intercep|tras intercep/, alto: "Tras interceptar, se queda el balón", bajo: "Tras interceptar, apenas se queda el balón" },
  { re: /interceptacion/, alto: "Corta muchas líneas de pase", bajo: "Apenas corta líneas de pase" },
  { re: /acciones defensivas/, alto: "Defiende mucho", bajo: "Defiende poco" },
  { re: /(precision|acierto de) centros?/, alto: "Centra con acierto", bajo: "Acierta pocos centros" },
  { re: /centros/, alto: "Centra mucho", bajo: "Apenas centra" },
  { re: /(precision|acierto en) (pases )?largos?/, alto: "Acierta en largo", bajo: "Acierta poco en largo" },
  { re: /pases largos/, alto: "Juega mucho en largo", bajo: "Apenas juega en largo" },
  { re: /acierto en corto|precision pases cortos/, alto: "Acierta en corto", bajo: "Acierta poco en corto: apretarle" },
  { re: /(precision|acierto de) pases?/, alto: "Apenas pierde un pase", bajo: "Acierta pocos pases: apretarle" },
  { re: /faltas (cometidas|hechas)|^faltas\//, alto: "Apenas hace faltas", bajo: "Hace muchas faltas" },
  { re: /perdidas/, alto: "Apenas pierde el balón", bajo: "Pierde muchos balones: presionarle" },
  { re: /acciones de ataque exitosas/, alto: "Acierta mucho en ataque", bajo: "Acierta poco en ataque" },
];

/**
 * «Pisa mucho el área: más que el 99 % de los de su puesto». `fuerte` = punto fuerte (▲) o débil (▼).
 * Con `iguales` (27/12/2026, análisis: «no dice de cuántos»), la base a la vista: «de los 64 de su puesto».
 */
export function rasgoEnPalabras(r: RasgoWyscout, fuerte: boolean, iguales?: number): string {
  const n = sinTildes(r.nombre);
  const f = FRASES.find((x) => x.re.test(n));
  const p = Math.round(r.percentil);
  /* Cuántos de su puesto quedan por detrás (fuerte) o por delante (débil). */
  const pct = fuerte ? p : 100 - p;
  /* «más que»/«menos que» va por la cifra, no por si es bueno. */
  const mas = r.mejorAlto ? fuerte : !fuerte;
  const que = `${mas ? "más" : "menos"} que el ${Math.max(1, Math.min(99, pct))} % de los ${iguales ? `${iguales} ` : ""}de su puesto`;
  const nombre = f ? (fuerte ? f.alto : f.bajo) : r.nombre.replace(/\s*\/\s*90\b/, "").replace(/,\s*%$/, " (%)");
  /* «Apenas juega hacia delante: apretarle» → la orden, al final y con flecha. */
  const [cabeza, orden] = nombre.split(/:\s*/);
  return orden ? `${cabeza}: ${que} → ${orden}` : `${cabeza}: ${que}`;
}
