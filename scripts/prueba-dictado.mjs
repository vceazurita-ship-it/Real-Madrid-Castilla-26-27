/**
 * Prueba de lo puro del dictado (lib/dictado/texto.ts): signos dictados y
 * cómo se encaja el texto en el cursor. `node scripts/prueba-dictado.mjs`
 * (node 22.6+ lee el .ts directamente).
 */
import assert from "node:assert/strict";
import { encaja, puntua } from "../lib/dictado/texto.ts";

const casos = [
  ["presiona alto coma salta la línea punto", "presiona alto, salta la línea."],
  ["vigilar el punto de penalti coma marca al nueve", "vigilar el punto de penalti, marca al nueve"],
  ["es su punto fuerte punto bien", "es su punto fuerte. Bien"],
  ["primera idea nueva línea segunda idea", "primera idea\nSegunda idea"],
  ["fin punto y aparte otra cosa", "fin.\nOtra cosa"],
  ["uno punto y coma dos", "uno; dos"],
  ["abrir interrogación llega cerrar interrogación", "¿llega?"],
  ["está en coma", "está en coma"],
  ["Hola, qué tal.", "Hola, qué tal."],
];
for (const [entra, sale] of casos) assert.equal(puntua(entra), sale, entra);
assert.equal(puntua("a nueva línea b", { unaLinea: true }), "a b");

const e1 = encaja("", "presiona alto.", "");
assert.equal(e1.valor, "Presiona alto.");
assert.equal(e1.cursor, e1.valor.length);
const e2 = encaja("Bloque medio", "Con el nueve", "");
assert.equal(e2.valor, "Bloque medio con el nueve");
const e3 = encaja("Uno.", "dos", "");
assert.equal(e3.valor, "Uno. Dos");
const e4 = encaja("hola ", ", qué tal", "");
assert.equal(e4.valor, "hola, qué tal");
const e5 = encaja("antes", "medio", "despues");
assert.equal(e5.valor, "antes medio despues");
assert.equal(e5.cursor, "antes medio ".length);
const e6 = encaja("Habla con", "Gonzalo García", "");
assert.equal(e6.valor, "Habla con Gonzalo García");
const e7 = encaja("línea\n", "nueva", "");
assert.equal(e7.valor, "línea\nNueva");
/* Nombres propios en mitad de frase: no se pasan a minúscula (26/12/2026). */
assert.equal(encaja("Ojo:", "Gori centra bien", "").valor, "Ojo: Gori centra bien");
assert.equal(encaja("Habla con", "Khalid", "").valor, "Habla con Khalid");
assert.equal(encaja("Pase a", "Khalid y vuelve", "").valor, "Pase a Khalid y vuelve");
assert.equal(encaja("Bloque medio", "Y salimos", "").valor, "Bloque medio y salimos");
assert.equal(encaja("Gori", "La pide al pie", "").valor, "Gori la pide al pie");
console.log("dictado: todo bien");
