/*
|--------------------------------------------------------------------------
| CORREO DE LAS 7:00: LO QUE QUEDÓ SIN HACER EN «MIS TAREAS»  (31/10/2026)
|--------------------------------------------------------------------------
|
|   node scripts/tareas-pendientes-correo.mjs [--seco] [--forzar] [--hoy AAAA-MM-DD]
|
| Lee «Mis tareas» (documentos `agenda:responsabilidades` y `agenda:mis-tareas`
| de Supabase), el calendario del Castilla y los días con sesión de la hoja de
| registro de tareas, y cuenta lo que quedó sin hacer de días anteriores con
| la MISMA función que el aviso de la app (`pendientesAnteriores`). Si hay
| algo, manda el correo desde la cuenta del club con scripts/aviso-correo.mjs.
|
| Desde el 29/11/2026 cuenta también lo que la plataforma ya sabe hecho (las
| mismas reglas que la portada, `lib/portada/tareas-auto.ts`, con los rastros
| de `lib/portada/rastros-tareas.ts` y la hoja RIVALES de la copia del
| servidor): lo hecho sale de la lista aunque nadie lo marcara.
|
| Sólo lee: no escribe nada en Supabase ni en la hoja.
|
|   --seco     imprime el correo y no lo manda.
|   --forzar   lo manda aunque hoy ya se haya mandado.
|   --hoy      hace como si fuera ese día (para probar).
|
| Lo lanza cada mañana GitHub (.github/workflows/tareas-pendientes.yml, sin el
| ordenador del club) y, mientras siga instalada, la tarea «RMCF Castilla -
| Tareas pendientes» de las 7:00 (scripts/instalar-tarea-tareas-pendientes.cmd).
| 25/12/2026: el sello del día va en la base (`sello:tareas-pendientes`), no
| sólo en .cache/tareas-pendientes: la nube no tiene esa carpeta, y con el
| sello local el correo podía salir dos veces (una de GitHub y otra del PC).
| Quien llega primero lo manda; el otro ve el sello y no hace nada.
|
| Termina con «RESUMEN: …». Código 0 enviado o nada que enviar, 1 fallo.
*/

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
require("./cargador-ts.cjs");

const { RAIZ, entorno, salir } = require("./supabase-local.cjs");

const PARA = "v.ceazurita@gmail.com";
const URL_APP = "https://rmcf-castilla.onrender.com/?tareas=1";

const args = process.argv.slice(2);
const seco = args.includes("--seco");
const forzar = args.includes("--forzar");
const iHoy = args.indexOf("--hoy");

const hoy = iHoy >= 0 && /^\d{4}-\d{2}-\d{2}$/.test(args[iHoy + 1] ?? "") ? args[iHoy + 1] : new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });

const SELLOS = path.join(RAIZ, ".cache", "tareas-pendientes");
const sello = path.join(SELLOS, `enviado-${hoy}.txt`);
const SELLO_BASE = "sello:tareas-pendientes";

const env = entorno();

if (!env) {
  console.log("  RESUMEN: faltan las llaves de Supabase (.env.local); no se ha mirado nada.");
  salir(1);
} else {
  try {
    await principal();
  } catch (e) {
    console.log(`  RESUMEN: fallo al preparar el correo de tareas: ${e instanceof Error ? e.message : String(e)}`);
    salir(1);
  }
}

/* 24/12/2026: por docs-base (la base de verdad: Render desde el 09/12). Leer Supabase por REST
   fallaba con «fetch failed» desde que Supabase quedó parado. */
async function doc(clave) {
  const { leeDoc } = await import("./docs-base.mjs");

  return leeDoc(clave);
}

async function principal() {
  if (!forzar && !seco && fs.existsSync(sello)) {
    console.log(`  RESUMEN: el correo de hoy (${hoy}) ya salió.`);
    salir(0);

    return;
  }

  /* El sello de la base: si otro (la nube o el PC) ya lo mandó hoy, nada. Si la base no contesta, se sigue. */
  const selloBase = await doc(SELLO_BASE).catch(() => null);

  if (!forzar && !seco && selloBase?.dias?.[hoy]) {
    console.log(`  RESUMEN: el correo de hoy (${hoy}) ya salió (${selloBase.dias[hoy].donde ?? "?"}, ${String(selloBase.dias[hoy].en ?? "").slice(11, 16)} UTC).`);
    salir(0);

    return;
  }

  const m = require("../lib/portada/mis-tareas.ts");

  const [calendario, hechas, propias] = await Promise.all([doc("castilla:calendario"), doc(m.CLAVE_HECHAS), doc(m.CLAVE_PROPIAS)]);

  const partidos = calendario?.partidos ?? [];

  if (!partidos.length) throw new Error("el calendario del Castilla no ha llegado");

  /* Los días con sesión; si la hoja no contesta, se supone la semana de siempre (como en la app). */
  let sesiones = null;
  let registro = null;

  try {
    const { loadRegistro } = require("../lib/abp/registro.ts");

    registro = (await loadRegistro()).tareas;
    sesiones = m.sesionesDeRegistro(registro);
  } catch (e) {
    console.log(`Hoja de registro sin leer (${e instanceof Error ? e.message : e}): se supone la semana de siempre.`);
  }

  /* Lo que la plataforma ya sabe hecho (29/11/2026). Si falla, cuenta sólo lo marcado a mano. */
  let rastros = { registro };

  try {
    const { createClient } = require("../lib/datos/cliente.cjs");
    const { reuneRastros } = require("../lib/portada/rastros-tareas.ts");

    const servidor = await reuneRastros(createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY), hoy);
    const copiaRivales = await doc("cache:apps-script:rivales").catch(() => null);

    rastros = { ...servidor, registro, rivales: Array.isArray(copiaRivales?.data) ? copiaRivales.data : null };
  } catch (e) {
    console.log(`Rastros de lo hecho sin leer (${e instanceof Error ? e.message : e}): cuenta sólo lo marcado a mano.`);
  }

  const pendientes = m.pendientesAnteriores({
    partidos,
    hoy,
    hechas: hechas && typeof hechas === "object" ? hechas : {},
    doc: m.normalizaPropias(propias),
    sesiones,
    rastros,
  });

  if (!pendientes.length) {
    console.log(`  RESUMEN: ${hoy}: nada pendiente de días anteriores; no se manda correo.`);
    salir(0);

    return;
  }

  const n = pendientes.length;

  const asunto = n === 1 ? "Mis tareas: queda 1 sin hacer de días anteriores" : `Mis tareas: quedan ${n} sin hacer de días anteriores`;

  const porDia = new Map();

  for (const t of pendientes) {
    if (!porDia.has(t.fecha)) porDia.set(t.fecha, []);

    porDia.get(t.fecha).push(t);
  }

  const bloques = [...porDia].map(([fecha, lista]) =>
    [m.rotuloDia(fecha), ...lista.map((t) => `· ${t.texto}${t.prioridad === "alta" ? " (prioridad alta)" : ""}`)].join("\n"),
  );

  const texto = [
    `Buenos días. ${n === 1 ? "Sigue sin marcar esta tarea" : `Siguen sin marcar estas ${n} tareas`} de «Mis tareas»:`,
    ...bloques,
    `Para marcarlas como hechas o pasarlas a hoy: ${URL_APP}`,
  ].join("\n\n");

  if (seco) {
    console.log("--- EN SECO: no se manda nada ---");
    console.log(`Para:   ${PARA}`);
    console.log(`Asunto: ${asunto}`);
    console.log("");
    console.log(texto);
    console.log("");
    console.log(`  RESUMEN: ${hoy}: ${n} pendientes; correo preparado en seco, sin enviar.`);
    salir(0);

    return;
  }

  const envio = spawnSync(process.execPath, [path.join(RAIZ, "scripts", "aviso-correo.mjs"), "--tipo", "tareas-pendientes", PARA, asunto, texto], { cwd: RAIZ, encoding: "utf8" });

  process.stdout.write(envio.stdout ?? "");
  process.stderr.write(envio.stderr ?? "");

  if (envio.status !== 0) {
    console.log(`  RESUMEN: ${hoy}: ${n} pendientes, pero el correo NO ha salido (código ${envio.status}).`);
    salir(1);

    return;
  }

  /* Apagado en Ajustes → «Correos automáticos»: aviso-correo sale con 0 sin mandar nada; entonces no se sella el día. */
  if (/desactivado/i.test(envio.stdout ?? "")) {
    console.log(`  RESUMEN: ${hoy}: ${n} pendientes; el correo «tareas-pendientes» está apagado en Ajustes → Correos automáticos.`);
    salir(0);

    return;
  }

  fs.mkdirSync(SELLOS, { recursive: true });
  fs.writeFileSync(sello, `${new Date().toISOString()} · ${n} pendientes\n`, "utf8");

  try {
    const { guardaDoc } = await import("./docs-base.mjs");
    const dias = { ...(selloBase?.dias ?? {}), [hoy]: { en: new Date().toISOString(), n, donde: process.env.GITHUB_ACTIONS === "true" ? "nube" : "pc" } };

    for (const viejo of Object.keys(dias).sort().slice(0, -15)) delete dias[viejo];
    await guardaDoc(SELLO_BASE, "mantenimiento", { dias });
  } catch (e) {
    console.log(`(sello en la base sin guardar: ${e instanceof Error ? e.message : e}; puede salir otra vez desde la nube o el PC)`);
  }

  for (const viejo of fs.readdirSync(SELLOS).filter((f) => f.startsWith("enviado-")).sort().slice(0, -15)) fs.rmSync(path.join(SELLOS, viejo), { force: true });

  console.log(`  RESUMEN: ${hoy}: correo enviado a ${PARA} con ${n} pendientes.`);
  salir(0);
}
