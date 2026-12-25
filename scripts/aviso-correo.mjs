/*
|--------------------------------------------------------------------------
| UN AVISO POR CORREO DESDE LA CUENTA DEL CLUB
|--------------------------------------------------------------------------
|
|   node scripts/aviso-correo.mjs <para> "<asunto>" "<texto>" [adjunto]
|
| Sale por la misma cuenta de Google del club que los informes
| (`lib/correo/gmail.ts`). El texto admite saltos de línea; cada párrafo va
| en su <p>.
|
| CORREOS AUTOMÁTICOS (25/12/2026): cada aviso dice de qué tipo es y sólo
| sale si ese tipo está encendido en Ajustes → «Correos automáticos»
| (documento `ajustes:correos`, catálogo en lib/correos-automaticos.ts). Por
| defecto no hay ninguno encendido.
|
|   --tipo <clave>   (o --tipo=<clave>, o CORREO_TIPO=<clave>) el tipo del aviso
|   --manual         lo manda una persona a mano: sale siempre. El correo de
|                    cada publicación va así:
|                    node scripts/aviso-correo.mjs --manual <para> "<asunto>" "<texto>"
|   --en-seco        dice qué haría y no manda nada
|
| Los indicadores van en cualquier posición. Sin --tipo y sin --manual cuenta
| como «otros» (automático): un script que se nos olvide no manda nada sin
| permiso. Apagado, dice «correo automático «<tipo>» desactivado en Ajustes:
| no se envía» y sale con 0, para que quien lo llama no lo cuente como fallo.
*/

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
require("./cargador-ts.cjs");

const { entorno } = require("./supabase-local.cjs");

/* Los indicadores, en cualquier posición; lo demás, por orden. */
const posicionales = [];
let tipo = String(process.env.CORREO_TIPO ?? "").trim();
let manual = false;
let enSeco = false;

for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];

  if (a === "--manual") manual = true;
  else if (a === "--en-seco") enSeco = true;
  else if (a === "--tipo") tipo = String(process.argv[++i] ?? "").trim();
  else if (a.startsWith("--tipo=")) tipo = a.slice("--tipo=".length).trim();
  else posicionales.push(a);
}

/* El cuarto, opcional: un fichero que va adjunto (un vídeo, un PDF). */
const [para, asunto, texto, adjunto] = posicionales;

if (!para || !asunto || !texto) {
  console.log('Uso: node scripts/aviso-correo.mjs [--tipo <clave> | --manual] [--en-seco] <para> "<asunto>" "<texto>" [adjunto]');
  process.exit(2);
}

for (const [k, v] of Object.entries(entorno() ?? {})) process.env[k] ??= v;

/* Sin tipo y sin --manual: «otros», que también hay que encender. */
if (!manual) {
  const { permitido, frasePara } = require("./correo-permitido.cjs");
  const clave = tipo || "otros";

  if (!(await permitido(clave))) {
    console.log(frasePara(clave));
    process.exit(0);
  }
}

if (enSeco) {
  console.log(`en seco (${manual ? "manual" : `tipo ${tipo || "otros"}`}): saldría a ${para}: ${asunto}`);
  process.exit(0);
}

const { envia } = require("../lib/correo/gmail.ts");
const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const parrafos = texto.split(/\n\s*\n|\n\n/).map((p) => p.trim()).filter(Boolean);

await envia({
  para: [para],
  asunto,
  html: `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5;color:#111">${parrafos.map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("")}</div>`,
  texto: parrafos.join("\n\n"),
  adjuntos: adjunto
    ? [{ nombre: path.basename(adjunto), tipo: /\.mp4$/i.test(adjunto) ? "video/mp4" : /\.pdf$/i.test(adjunto) ? "application/pdf" : "application/octet-stream", base64: fs.readFileSync(adjunto).toString("base64") }]
    : undefined,
});

console.log(`enviado a ${para}: ${asunto}`);
