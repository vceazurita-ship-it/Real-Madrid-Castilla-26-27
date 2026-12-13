/**
 * CONDICIONAL AL DÍA (03/12/2026).
 *
 * El analista crea cada jornada una carpeta «J NN - RIVAL - …» dentro de
 * C:\Users\Usuario\Downloads\RMCF CASTILLA\CONDICIONAL con la exportación en
 * bruto de Catapult (un CSV por jugador). Esto la procesa sola:
 *   1. El partido: el del Castilla en opta:partidos cuya fecha cae a ±1 día de
 *      la «Reference time» del GPS (y se avisa si el rival de la carpeta no cuadra).
 *   2. El timeline de Hudl: el de .cache/hudl-clips/<partido> o se baja con
 *      scripts/hudl-partido.mjs. Si Hudl aún no lo tiene (07/12/2026, el analista:
 *      «si aún no está Hudl, que lo vaya haciendo con Opta y luego se actualice
 *      cuando esté Hudl»), se procesa con --sin-hudl (momentos de Opta) y se
 *      publica; en las pasadas siguientes, si la jornada está hecha con momentos
 *      «opta» y ya se puede bajar el timeline, se rehace con Hudl (aunque los CSV
 *      no hayan cambiado) y se avisa por correo («… actualizado con Hudl»).
 *   3. scripts/condicional/gps-partido.mjs. Si alguna prueba de certeza falla
 *      (código 3), no se publica nada y se reintenta en la siguiente pasada.
 * Una carpeta ya hecha no se repite, salvo que cambien sus ficheros.
 *
 *   node scripts/condicional/al-dia.mjs [--rehacer] [--ver] [--carpeta <nombre o J15>]
 *
 *   --carpeta: sólo esa jornada (el nombre de la carpeta, o «J15» / «15»). Lo usa
 *   el botón «Procesar ahora» de /condicional.
 *
 * Lo llama scripts/clips-al-dia.cmd (cada 2 h). Termina con «RESUMEN: …».
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
require("../cargador-ts.cjs");
const { entorno } = require("../supabase-local.cjs");
for (const [k, v] of Object.entries(entorno() ?? {})) if (!process.env[k]) process.env[k] = v;
const { leeDocs } = await import("../docs-base.mjs");

const RAIZ = process.env.CONDICIONAL_DIR || "C:\\Users\\Usuario\\Downloads\\RMCF CASTILLA\\CONDICIONAL";
/* fileURLToPath (revisión 04/12): con `pathname` la carpeta «RMCF CASTILLA» salía como «RMCF%20CASTILLA» y no encontraba el timeline de Hudl ni los scripts. */
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const CASTILLA = "3kibouup3gxwnnxp3vhz83af7";
const REHACER = process.argv.includes("--rehacer");
const VER = process.argv.includes("--ver");
const SOLO = (() => {
  const i = process.argv.indexOf("--carpeta");
  return i > 0 ? process.argv[i + 1] : null;
})();
const llano = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function fin(texto, codigo = 0) {
  console.log(`RESUMEN: ${texto}`);
  process.exit(codigo);
}
if (!fs.existsSync(RAIZ)) fin(`no existe ${RAIZ}`);

const csvsDe = (dir) => {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...csvsDe(p));
    else if (/\.csv$/i.test(e.name)) out.push(p);
  }
  return out;
};
const carpetas = fs
  .readdirSync(RAIZ, { withFileTypes: true })
  .filter((e) => e.isDirectory() && /^J\s*\d+/i.test(e.name))
  .map((e) => path.join(RAIZ, e.name))
  .filter((c) => {
    if (!SOLO) return true;
    const nombre = path.basename(c);
    const n = String(SOLO).match(/^\s*J?\s*(\d+)\s*$/i)?.[1];
    return n ? Number(nombre.match(/^J\s*(\d+)/i)?.[1]) === Number(n) : llano(nombre).trim() === llano(SOLO).trim();
  });
if (!carpetas.length) fin(SOLO ? `no hay ninguna carpeta de jornada que sea «${SOLO}» en CONDICIONAL` : "no hay carpetas de jornada en CONDICIONAL");

const docs = await leeDocs(["opta:partidos", "condicional:indice", "opta:directo:archivo"]);
const t = docs["opta:partidos"];
const partidos = t?.cols ? t.filas.map((f) => Object.fromEntries(t.cols.map((c, i) => [c, f[i]]))) : [];
const nuestros = partidos.filter((p) => p.teamId === CASTILLA);
/*
| 13/12/2026: opta:partidos se baja los lunes; el partido del sábado ya está
| en el directo de Opta (que es lo que usa el motor). Si no está en la lista
| de la temporada, se toma del archivo del directo.
*/
const rivalDirecto = new Map();
for (const p of docs["opta:directo:archivo"]?.partidos ?? []) {
  const eq = p?.equipos ?? [];
  if (p?.estado !== "Played" || !eq.includes("Real Madrid II") || nuestros.some((n) => n.partido === p.partido)) continue;
  nuestros.push({ partido: p.partido, fecha: p.fecha, teamId: CASTILLA });
  rivalDirecto.set(p.partido, eq.find((e) => e !== "Real Madrid II") ?? "");
}
const rivalDe = (id) => partidos.find((p) => p.partido === id && p.teamId !== CASTILLA)?.equipo ?? rivalDirecto.get(id) ?? "";
const hechos = new Map((docs["condicional:indice"]?.partidos ?? []).map((p) => [p.partido, p]));

const resumen = [];
for (const carpeta of carpetas) {
  const nombre = path.basename(carpeta);
  const csvs = csvsDe(carpeta);
  if (csvs.length < 8) {
    resumen.push(`${nombre}: ${csvs.length} CSV (se esperan los de todo el equipo), se espera`);
    continue;
  }
  /* La fecha del GPS: la «Reference time» del primer CSV. */
  const cab = fs.readFileSync(csvs[0], "utf8").slice(0, 600);
  const m = cab.match(/Reference time\s*:\s*(\d+)\/(\d+)\/(\d+)/);
  if (!m) {
    resumen.push(`${nombre}: el CSV no trae «Reference time» (¿es la exportación en bruto de OpenField?)`);
    continue;
  }
  const fechaGps = Date.UTC(+m[3], +m[2] - 1, +m[1]);
  const candidatos = nuestros.filter((p) => Math.abs(Date.parse(`${String(p.fecha).slice(0, 10)}T00:00:00Z`) - fechaGps) <= 864e5);
  if (candidatos.length !== 1) {
    resumen.push(`${nombre}: ${candidatos.length ? "más de un partido" : "ningún partido del Castilla en Opta"} a ±1 día del ${m[1]}/${m[2]}/${m[3]}; se reintenta`);
    continue;
  }
  const partido = candidatos[0].partido;
  const rival = rivalDe(partido);
  const palabras = llano(nombre).replace(/^j\s*\d+\s*-\s*/, "").split(/[^a-z]+/).filter((w) => w.length >= 4 && !["rmcf", "castilla", "real", "madrid", "local", "visitante"].includes(w));
  const cuadraRival = !palabras.length || palabras.some((w) => llano(rival).includes(w));
  if (!cuadraRival) {
    resumen.push(`${nombre}: la fecha del GPS da el partido contra ${rival}, que no es el de la carpeta; no se procesa`);
    continue;
  }
  /* ¿Ya está y no ha cambiado nada? */
  const ultimoCsv = Math.max(...csvs.map((f) => fs.statSync(f).mtimeMs));
  const previo = hechos.get(partido);
  const hudl = path.join(REPO, ".cache", "hudl-clips", partido);
  const hayTimeline = () => fs.existsSync(path.join(hudl, "timeline-hudl.json"));
  /* Hecha con los momentos de Opta (07/12/2026): sólo se rehace cuando llegue Hudl. */
  const deOpta = previo?.momentos === "opta";
  if (previo && !REHACER && Date.parse(previo.hecho) > ultimoCsv && !deOpta) {
    resumen.push(`${nombre}: ya está (vs ${rival})`);
    continue;
  }
  const soloPorHudl = previo && !REHACER && Date.parse(previo.hecho) > ultimoCsv && deOpta;
  if (VER) {
    resumen.push(
      soloPorHudl
        ? `${nombre}: hecha con momentos de Opta; se rehará con Hudl ${hayTimeline() ? "(el timeline ya está)" : "en cuanto se pueda bajar el timeline"} (vs ${rival})`
        : `${nombre}: se procesaría (vs ${rival}, ${partido}${hayTimeline() ? ", con Hudl" : ", con Hudl si se puede bajar y si no con Opta"})`,
    );
    continue;
  }
  /* El timeline de Hudl. */
  if (!hayTimeline()) {
    fs.mkdirSync(hudl, { recursive: true });
    const h = spawnSync(process.execPath, ["scripts/hudl-partido.mjs", "--fecha", String(candidatos[0].fecha).slice(0, 10), "--salida", hudl], { cwd: REPO, stdio: "inherit" });
    if (h.status !== 0 || !hayTimeline()) console.log(`  ${nombre}: Hudl aún no tiene el timeline (código ${h.status}); los momentos saldrán de Opta`);
  }
  const conHudl = hayTimeline();
  if (soloPorHudl && !conHudl) {
    resumen.push(`${nombre}: ya está con momentos de Opta (vs ${rival}); Hudl aún no tiene el timeline, se reintenta`);
    continue;
  }
  const r = spawnSync(process.execPath, ["scripts/condicional/gps-partido.mjs", "--carpeta", carpeta, "--partido", partido, ...(conHudl ? ["--hudl", hudl] : ["--sin-hudl"])], { cwd: REPO, encoding: "utf8" });
  process.stdout.write(r.stdout ?? "");
  const linea = (r.stdout ?? "").match(/RESUMEN: (.*)/)?.[1] ?? `terminó con código ${r.status}`;
  resumen.push(`${nombre}: ${r.status === 0 ? (conHudl ? "publicado" : "publicado con momentos de Opta (pendiente de Hudl)") : r.status === 3 ? "SIN CERTEZA, no se publica" : "falló"} · ${linea}`);
  /* Rehecha con Hudl tras salir con Opta: un aviso propio. */
  if (r.status === 0 && conHudl && deOpta) {
    const web = process.env.WEB_PUBLICA || "https://rmcf-castilla.onrender.com";
    const texto = [
      `El GPS de la jornada (${nombre}, contra ${rival}) se había publicado con los momentos del juego sacados de Opta; Hudl ya tiene el partido y se ha rehecho con su timeline (balón en juego, posesiones y ABP).`,
      `Equipo: ${web}/condicional?partido=${partido}`,
      `Cómo se calcula y sus pruebas: ${web}/condicional?partido=${partido}&vista=metodo`,
    ].join("\n");
    const para = process.env.AVISO_CONDICIONAL || "v.ceazurita@gmail.com";
    spawnSync(process.execPath, ["scripts/aviso-correo.mjs", para, `Condicional: ${nombre} actualizado con Hudl`, texto], { cwd: REPO, stdio: "inherit" });
  }
  /* Cada jornada nueva, un aviso con los enlaces (03/12/2026): lo que hay que mirar sin entrar a buscarlo. */
  if (r.status === 0 && !previo) {
    const salida = r.stdout ?? "";
    const acc = salida.match(/Acciones: (.*)/)?.[1] ?? "";
    const web = process.env.WEB_PUBLICA || "https://rmcf-castilla.onrender.com";
    const texto = [
      `El GPS de la jornada (${nombre}, contra ${rival}) ya está en Condicional.`,
      conHudl ? "" : "Los momentos del juego (balón en juego, posesiones, ABP) salen de Opta mientras Hudl no tenga el partido; se rehace solo cuando llegue y te aviso.",
      acc ? `Acciones: ${acc}.` : "",
      `Equipo: ${web}/condicional?partido=${partido}`,
      `Acciones (rupturas, presión tras pérdida, repliegues…): ${web}/condicional?partido=${partido}&vista=acciones`,
      `Jugadas con su vídeo: ${web}/condicional?partido=${partido}&vista=secuencias`,
      `Cómo se calcula y sus pruebas: ${web}/condicional?partido=${partido}&vista=metodo`,
    ].filter(Boolean).join("\n");
    const para = process.env.AVISO_CONDICIONAL || "v.ceazurita@gmail.com";
    spawnSync(process.execPath, ["scripts/aviso-correo.mjs", para, `Condicional: ${nombre} listo`, texto], { cwd: REPO, stdio: "inherit" });
  }
}
fin(resumen.join(" | "));
