/*
|--------------------------------------------------------------------------
| ¿SALE ESTE CORREO AUTOMÁTICO? (25/12/2026)
|--------------------------------------------------------------------------
|
|   const { permitido } = require("./correo-permitido.cjs");
|   if (!(await permitido("plataformas"))) return;   // no se manda
|
| Lee el documento `ajustes:correos` = { activos: [...] } (Ajustes →
| «Correos automáticos»; catálogo en lib/correos-automaticos.ts) por
| scripts/docs-base.mjs, con 5 minutos de memoria en el proceso.
|
| Seguro por defecto: sin documento, con la lista vacía o si la base no
| contesta, devuelve false (y lo dice en el registro). Un correo que no
| llega se echa de menos; uno que llega sin querer es justo lo que el
| analista ha pedido que no pase.
*/

const path = require("node:path");
const { pathToFileURL } = require("node:url");

const CLAVE = "ajustes:correos";
const MEMORIA_MS = 5 * 60_000;

let memoria = { activos: null, hasta: 0 };

async function activos() {
  if (memoria.activos && Date.now() < memoria.hasta) return memoria.activos;

  const base = await import(pathToFileURL(path.join(__dirname, "docs-base.mjs")).href);

  if (!base.baseConfigurada()) throw new Error("faltan las llaves de la base");

  const doc = await base.leeDoc(CLAVE);
  const lista = Array.isArray(doc?.activos) ? doc.activos.filter((c) => typeof c === "string") : [];

  memoria = { activos: lista, hasta: Date.now() + MEMORIA_MS };

  return lista;
}

/** ¿Está encendido en Ajustes el correo automático `tipo`? Ante la duda, no. */
async function permitido(tipo) {
  const clave = String(tipo || "otros").trim() || "otros";

  try {
    return (await activos()).includes(clave);
  } catch (e) {
    console.log(`correo automático «${clave}»: no se ha podido leer Ajustes (${e?.message || e}); no se envía`);

    return false;
  }
}

/** La frase que dicen todos cuando el interruptor está apagado. */
const frasePara = (tipo) => `correo automático «${String(tipo || "otros")}» desactivado en Ajustes: no se envía`;

module.exports = { permitido, frasePara, CLAVE_AJUSTES_CORREOS: CLAVE };
