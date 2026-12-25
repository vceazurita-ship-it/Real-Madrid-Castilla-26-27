/**
 * EL VÍDEO DE CADA GOL, SACADO DE OPTA (16/11/2026).
 *
 *   node scripts/opta-goles-video.mjs              los que faltan, por prioridad
 *   node scripts/opta-goles-video.mjs --max 40     como mucho 40 en esta pasada
 *   node scripts/opta-goles-video.mjs --otros      también el otro grupo
 *   node scripts/opta-goles-video.mjs --reintentar vuelve a probar los «sin vídeo en Opta»
 *
 * ProVision sí tiene el vídeo de todos los partidos de Primera RFEF (probado
 * el 16/11 con un gol del Murcia en Alicante y uno nuestro al Antequera): su
 * reproductor pide `POST /vod-url` con el partido, la parte y el segundo y le
 * dan una lista HLS ya cortada (8 s antes y 8 después por defecto). Aquí se
 * pide igual, desde la pestaña de Opta del Chrome del club (puerto 9335, con
 * su sesión: no se teclea ninguna contraseña), se baja ese trozo con ffmpeg a
 * 720p (~2 MB) y se sube a B2. Así «Ver de seguido» lo reproduce en la app,
 * sin sesión de Opta y sin depender de que la RFEF suba resumen.
 *
 * Orden: el Castilla, el Murcia, los próximos rivales y el resto del grupo
 * (scripts/goles-prioridad.cjs); dentro, lo más reciente primero.
 *
 * Documento `opta:goles-video` → { clips: { "<partido>|<parte>|<segundo>":
 * { url, bytes, en } }, intentos, sinVideo, actualizado }.
 *
 * 25/12/2026: los mismos 14 goles daban «vod-url 500» todas las noches. Cada
 * gol que falla suma un intento (uno por día como mucho, en `intentos`); al
 * tercero pasa a `sinVideo` («sin vídeo en Opta») y no se vuelve a pedir
 * salvo con --reintentar.
 *
 * Desde el 25/12/2026 también sin el Chrome: con OPTA_USUARIO/OPTA_CLAVE entra
 * con la cuenta (scripts/opta-ssql.mjs) y corre en GitHub (jornada-nocturna.yml).
 *
 * Termina con «RESUMEN: …». Códigos: 0 bien · 8 falta el Chrome de Opta o su
 * sesión (se sigue en la próxima pasada) · 1 fallo.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { baseConfigurada, guardaDoc, leeDoc, leeDocs } from "./docs-base.mjs";
import { conectaOpta } from "./opta-ssql.mjs";

const require = createRequire(import.meta.url);
const { entorno } = require("./supabase-local.cjs");

for (const [k, v] of Object.entries(entorno() ?? {})) if (!process.env[k]) process.env[k] = v;

const b2 = require("./b2.cjs");
const { prioridades } = require("./goles-prioridad.cjs");

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const FFMPEG = path.join(RAIZ, "node_modules", "ffmpeg-static", process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg");
const CLAVE = "opta:goles-video";
const ANTES = 10;
const DESPUES = 6;

const arg = (n) => {
  const i = process.argv.indexOf(`--${n}`);

  return i > 0 ? process.argv[i + 1] : null;
};
const MAX = Number(arg("max") ?? 2000);
const OTROS = process.argv.includes("--otros");
const REINTENTAR = process.argv.includes("--reintentar");
const MAX_INTENTOS = 3;

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

async function fin(codigo, texto) {
  console.log(`RESUMEN: ${texto}`);
  process.exitCode = codigo;
  setTimeout(() => process.exit(codigo), 300);
  await new Promise(() => {});
}

if (!baseConfigurada()) await fin(1, "falta la base de datos (Supabase o DATOS_PG_URL)");
if (!b2.configurado()) await fin(1, "falta la llave de B2");

/* ---------- Opta: el Chrome del club o, sin él, usuario y contraseña ---------- */

/* 25/12/2026: por scripts/opta-ssql.mjs (conectaOpta), como los clips de los
   nuestros. Con el Chrome de Opta del club abierto se usa su pestaña; sin él y
   con OPTA_USUARIO/OPTA_CLAVE (secretos de GitHub) se entra con la cuenta, así
   que este paso corre en la nube sin el ordenador del club. Y si Opta no da el
   vídeo como «Goal» se pide como «Pass», igual que con las acciones. Los 14
   «vod-url 500» de cada noche tampoco salen así (probado el 25/12 con los del
   Villarreal B): Opta no tiene ese vídeo, y al tercer intento quedan en sinVideo. */
const opta = await conectaOpta();

if (!opta) await fin(8, "ni Chrome de Opta del club (puerto 9335) ni OPTA_USUARIO/OPTA_CLAVE; se sigue en la próxima pasada");

/** Lo mismo que pide el reproductor de ProVision. */
async function urlDelGol(g) {
  const v = await opta.video({ partido: g.partido, fecha: g.fecha, parte: g.parte, segundo: g.segundo, tipo: "Goal" }, ANTES, DESPUES).catch((e) => ({ error: String(e?.message ?? e).slice(0, 80) }));

  if (v?.sesion) return { sesion: true };
  if (v?.url) return { url: v.url };

  /*
  | 25/12/2026: sólo es «Opta no tiene el vídeo» si /vod-url contesta 500 o un
  | 200 sin url. Un 0 (red caída), un 502/503/504 o una excepción son de paso:
  | no cuentan como intento y se vuelve a probar la noche siguiente.
  */
  const error = v?.error ?? "sin vídeo";
  return { error, sinVideo: !v?.error || /^sin vídeo \((200|500)\)/.test(error) };
}

function baja(hls, salida) {
  return new Promise((ok) => {
    const p = spawn(FFMPEG, ["-y", "-loglevel", "error", "-i", hls, "-vf", "scale=-2:720", "-c:v", "libx264", "-preset", "slow", "-crf", "28", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", salida], { windowsHide: true });
    let err = "";

    p.stderr.on("data", (d) => (err += d));
    const reloj = setTimeout(() => p.kill(), 120_000);

    p.on("close", (c) => {
      clearTimeout(reloj);
      ok(c === 0 && fs.existsSync(salida) && fs.statSync(salida).size > 50_000 ? null : err.slice(0, 200) || `ffmpeg ${c}`);
    });
  });
}

/* ---------- datos ---------- */

/* 24/11/2026: ya no se habla con el Postgres directamente: scripts/docs-base.mjs (Supabase o la reserva). */
const sql = { end: async () => {} };

async function conReintento(fn) {
  for (let n = 1; ; n++) {
    try {
      return await fn();
    } catch (e) {
      if (n >= 3) throw e;
      console.log(`  (base: ${e.code ?? e.message}; reintento ${n})`);
      await espera(5000 * n);
    }
  }
}

const docs = Object.fromEntries(
  Object.entries(await leeDocs([CLAVE, "opta:remates", "castilla:calendario"])),
);
const remates = docs["opta:remates"];

if (!remates?.cols) await fin(1, "falta opta:remates");

const doc = docs[CLAVE] ?? { clips: {} };

doc.clips ??= {};
doc.intentos ??= {};
doc.sinVideo ??= {};

if (REINTENTAR) {
  doc.intentos = {};
  doc.sinVideo = {};
}

const hoy = new Date().toISOString().slice(0, 10);

/** Un intento fallido más (uno por día); al tercero, «sin vídeo en Opta». */
function apuntaFallo(g, error) {
  const a = doc.intentos[g.clave] ?? { n: 0, dia: "" };

  if (a.dia !== hoy) {
    a.n += 1;
    a.dia = hoy;
  }
  a.error = String(error).slice(0, 120);
  doc.intentos[g.clave] = a;

  if (a.n >= MAX_INTENTOS) {
    doc.sinVideo[g.clave] = { desde: hoy, error: a.error, intentos: a.n };
    delete doc.intentos[g.clave];
  }
}

const c = Object.fromEntries(remates.cols.map((k, i) => [k, i]));
const { dePartido, proximos } = prioridades(docs["castilla:calendario"]?.partidos);

/* Un gol por partido, parte y segundo (opta:remates trae cada remate una vez por equipo de la tabla). */
const goles = new Map();

for (const f of remates.filas) {
  if (!/^(Goal|PenaltyGoal)$/.test(String(f[c.tipo]))) continue;

  const g = { partido: f[c.partido], fecha: String(f[c.fecha]).slice(0, 10), parte: Number(f[c.parte]), segundo: Number(f[c.segundo]), equipo: f[c.equipo], rival: f[c.rival], tirador: f[c.tirador] };
  const clave = `${g.partido}|${g.parte}|${g.segundo}`;

  if (!goles.has(clave)) goles.set(clave, { ...g, clave, prioridad: dePartido(g.equipo, g.rival) });
}

const pendientes = [...goles.values()]
  .filter((g) => !doc.clips[g.clave])
  .filter((g) => !doc.sinVideo[g.clave])
  .filter((g) => OTROS || g.prioridad < 99)
  .sort((a, b) => a.prioridad - b.prioridad || b.fecha.localeCompare(a.fecha) || a.parte - b.parte || a.segundo - b.segundo)
  .slice(0, MAX);

console.log(`Próximos rivales: ${proximos.join(", ")}. Goles pendientes: ${pendientes.length} (de ${goles.size}).${Object.keys(doc.sinVideo).length ? ` Sin vídeo en Opta tras ${MAX_INTENTOS} intentos: ${Object.keys(doc.sinVideo).length} (--reintentar para volver a probar).` : ""}`);

const guarda = async () => {
  doc.actualizado = new Date().toISOString();
  await guardaDoc(CLAVE, "opta", doc);
};

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "opta-goles-"));
let hechos = 0;
let fallos = 0;

for (const g of pendientes) {
  const v = await urlDelGol(g);

  if (v.sesion) {
    await guarda();
    await fin(8, `la sesión de Opta ha caducado tras ${hechos} goles: entra en ProVision en el Chrome de Opta del club${process.env.GITHUB_ACTIONS ? " (en la nube: revisa OPTA_USUARIO/OPTA_CLAVE)" : ""}`);
  }

  if (!v.url) {
    fallos++;
    /* Sólo cuenta como intento si Opta no tiene el vídeo; un fallo de red no acerca el gol a «sinVideo». */
    if (v.sinVideo) apuntaFallo(g, v.error);
    console.log(`  ${g.fecha} ${g.equipo} (${g.tirador}): ${v.error}${v.sinVideo ? "" : " (de paso: no cuenta como intento)"}`);
    continue;
  }

  const fichero = path.join(tmp, "gol.mp4");
  const error = await baja(v.url, fichero);

  if (error) {
    /* El vídeo existe: un fallo bajando el HLS o en ffmpeg no cuenta como intento. */
    fallos++;
    console.log(`  ${g.fecha} ${g.equipo} (${g.tirador}): ${error} (no cuenta como intento)`);
    continue;
  }

  const datos = fs.readFileSync(fichero);
  const ruta = `opta/goles/${g.partido}/${g.parte}-${g.segundo}.mp4`;
  /* Un fallo de B2 no tumba la pasada: se cuenta y se sigue (17/11/2026). */
  let url;
  try {
    url = await b2.sube(ruta, datos, "video/mp4");
  } catch (e) {
    fallos++;
    console.log(`  ${g.fecha} ${g.equipo} (${g.tirador}): no se pudo subir a B2 (${e?.message || e})`);
    continue;
  }

  doc.clips[g.clave] = { url, bytes: datos.length, en: new Date().toISOString() };
  delete doc.intentos[g.clave];
  hechos++;
  console.log(`  [${g.prioridad}] ${g.fecha} ${g.equipo} - ${g.rival}: ${g.tirador} ${Math.floor(g.segundo / 60)}' (${(datos.length / 1e6).toFixed(1)} MB)`);

  if (hechos % 10 === 0) await guarda();
}

await guarda();
await sql.end();
opta.cierra?.();
fs.rmSync(tmp, { recursive: true, force: true });

const total = Object.keys(doc.clips).length;

await fin(0, `${hechos} goles nuevos en vídeo${fallos ? ` (${fallos} sin vídeo o con fallo)` : ""}; en total ${total} de ${goles.size}`);


