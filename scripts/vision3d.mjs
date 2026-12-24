/**
 * LA JUGADA EN 3D DESDE EL VÍDEO DE LA TELE (24/12/2026).
 *
 *   node scripts/vision3d.mjs                         los clips de gol que faltan, por prioridad, con tope de tiempo
 *   node scripts/vision3d.mjs --minutos 90            tope de la pasada (por defecto 75 min)
 *   node scripts/vision3d.mjs --partido <id>          sólo los goles de ese partido
 *   node scripts/vision3d.mjs --clip <partido|parte|segundo>   uno solo
 *   node scripts/vision3d.mjs --en-seco               calcula y lo deja en .cache/vision/salida, sin guardar nada
 *   node scripts/vision3d.mjs --rehacer               también los ya hechos
 *   node scripts/vision3d.mjs --otros                 también los partidos fuera de nuestro grupo
 *
 * Idea del analista (X, @eugene_aistats: «le dimos un clip de la tele y
 * reconstruyó toda la jugada en 3D»). Sobre cada corte de gol que ya está en
 * B2 (opta:goles-video, scripts/opta-goles-video.mjs) se sacan los jugadores,
 * el árbitro y el balón fotograma a fotograma con visión por ordenador en la
 * CPU de este PC (modelos abiertos, ver scripts/vision3d/modelos.py), se pasan
 * a metros del campo con la homografía de cada fotograma y se comprueban
 * contra Opta y, en los partidos del Castilla con GPS, contra el GPS.
 *
 *   1. scripts/vision3d/inferencia.py  (lo pesado: ~5-7 min por clip de 16 s)
 *   2. scripts/vision3d/lineas.py      (~10 s: rayas blancas y césped de los fotogramas con puntos clave)
 *   3. scripts/vision3d/analisis.py    (~1 min: metros, equipos, quién es quién, calidad)
 *
 * Guarda `vision3d:<partido>:<parte>:<segundo>` (la clave de /api/docs no
 * admite «|») sólo si pasa la calidad, y siempre la línea del clip en
 * `vision3d:indice` (también los descartados, para no repetirlos cada noche).
 * No sube nada a B2: el visor usa el corte que ya está.
 *
 * Python: .cache/vision/venv (torch CPU, onnxruntime), siempre con -I.
 * Un clip cada vez (nunca dos procesos pesados a la vez en este PC).
 *
 * Termina con «RESUMEN: …». Códigos: 0 bien · 1 fallo · 8 falta el entorno de visión.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

import { baseConfigurada, guardaDoc, leeDoc, leeDocs } from "./docs-base.mjs";

const require = createRequire(import.meta.url);
const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const VISION = path.join(RAIZ, ".cache", "vision");
const PY = path.join(VISION, "venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
const CASTILLA = "3kibouup3gxwnnxp3vhz83af7";
const INDICE = "vision3d:indice";
const USADOS = ["football-player-detection", "football-pitch-detection"];
const ANTES = 10; /* opta-goles-video.mjs pide el corte 10 s antes del gol y 6 después */

const arg = (n) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : null;
};
const EN_SECO = process.argv.includes("--en-seco");
const REHACER = process.argv.includes("--rehacer");
const OTROS = process.argv.includes("--otros");
const MINUTOS = Number(arg("minutos") ?? 75);
const SOLO_PARTIDO = arg("partido");
const SOLO_CLIP = arg("clip")?.replace(/:/g, "|");
const inicio = Date.now();

async function fin(codigo, texto) {
  console.log(`RESUMEN: ${texto}`);
  process.exitCode = codigo;
  setTimeout(() => process.exit(codigo), 300);
  await new Promise(() => {});
}

if (!fs.existsSync(PY)) await fin(8, "falta el entorno de visión (.cache/vision/venv); ver scripts/vision3d/modelos.py");
if (!baseConfigurada()) await fin(1, "falta la base de datos");

/* ---------- utilidades ---------- */
const tabla = (t) => (t?.cols ? t.filas.map((f) => Object.fromEntries(t.cols.map((c, i) => [c, f[i]]))) : []);
const ALFA = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const IDX = new Map([...ALFA].map((c, i) => [c, i]));
/** El código de condicional:* (3 letras por punto, x4*500 + y4 en Opta 0-100 con el Castilla a la derecha). */
function decodifica(txt) {
  const out = [];
  for (let k = 0; k + 3 <= txt.length; k += 3) {
    if (txt[k] === "~") {
      out.push(null);
      continue;
    }
    const n = (IDX.get(txt[k]) ?? 0) * 4096 + (IDX.get(txt[k + 1]) ?? 0) * 64 + (IDX.get(txt[k + 2]) ?? 0);
    out.push([Math.floor(n / 500) / 4 - 10, (n % 500) / 4 - 10]);
  }
  return out;
}
const claveDoc = (c) => `vision3d:${c.replace(/\|/g, ":")}`;

function corre(args, { registro } = {}) {
  return new Promise((ok) => {
    const p = spawn(PY, ["-I", ...args], { cwd: RAIZ, windowsHide: true });
    let out = "";
    let err = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    const reloj = setTimeout(() => p.kill(), 30 * 60_000);
    p.on("close", (c) => {
      clearTimeout(reloj);
      if (registro) fs.writeFileSync(registro, out + "\n" + err);
      const ultima = out.trim().split("\n").pop() ?? "";
      let json = null;
      try {
        json = JSON.parse(ultima);
      } catch {
        /* sin JSON: fallo */
      }
      ok({ codigo: c, json, error: c === 0 ? null : (err.trim().split("\n").slice(-3).join(" ").slice(0, 300) || `python ${c}`) });
    });
  });
}

/* ---------- qué clips ---------- */
const docs = await leeDocs(["opta:goles-video", "opta:remates", "castilla:calendario", INDICE]);
const cortes = docs["opta:goles-video"]?.clips ?? {};
const indice = docs[INDICE] ?? { clips: {} };
indice.clips ??= {};
const remates = docs["opta:remates"];
const c = Object.fromEntries((remates?.cols ?? []).map((k, i) => [k, i]));
const { prioridades } = require("./goles-prioridad.cjs");
const { dePartido, proximos } = prioridades(docs["castilla:calendario"]?.partidos);

const info = new Map();
for (const f of remates?.filas ?? []) {
  const clave = `${f[c.partido]}|${f[c.parte]}|${f[c.segundo]}`;
  if (!cortes[clave] || info.has(clave)) continue;
  info.set(clave, { clave, partido: f[c.partido], fecha: String(f[c.fecha]).slice(0, 10), parte: Number(f[c.parte]), segundo: Number(f[c.segundo]), prioridad: dePartido(f[c.equipo], f[c.rival]), texto: `${f[c.equipo]} - ${f[c.rival]} · ${f[c.tirador]} ${Math.floor(Number(f[c.segundo]) / 60)}'` });
}
let lista = [...info.values()];
if (SOLO_CLIP) lista = lista.filter((g) => g.clave === SOLO_CLIP);
else if (SOLO_PARTIDO) lista = lista.filter((g) => g.partido === SOLO_PARTIDO);
else lista = lista.filter((g) => OTROS || g.prioridad < 99);
if (!REHACER) lista = lista.filter((g) => !indice.clips[g.clave]);
lista.sort((a, b) => a.prioridad - b.prioridad || b.fecha.localeCompare(a.fecha) || a.parte - b.parte || a.segundo - b.segundo);
console.log(`Próximos rivales: ${proximos.join(", ")}. Clips por hacer: ${lista.length}. Tope: ${MINUTOS} min.${EN_SECO ? " EN SECO." : ""}`);

const b2 = require("./b2.cjs");
const TRABAJO = path.join(VISION, "trabajo");
const SALIDA = path.join(VISION, "salida");
fs.mkdirSync(TRABAJO, { recursive: true });
fs.mkdirSync(SALIDA, { recursive: true });
fs.mkdirSync(path.join(VISION, "clips"), { recursive: true });

let hechos = 0;
let publicados = 0;
let descartados = 0;
let fallos = 0;
const errores = [];

for (const g of lista) {
  if ((Date.now() - inicio) / 60_000 > MINUTOS) {
    console.log(`  tope de ${MINUTOS} min: sigue la próxima pasada`);
    break;
  }
  const t0 = Date.now();
  const base = g.clave.replace(/\|/g, "_");

  /* El partido: eventos y jugadores de Opta; el GPS si es nuestro y está en el Condicional. */
  const dOpta = await leeDoc(`opta:directo:${g.partido}`);
  if (!dOpta?.eventos) {
    console.log(`  ${g.texto}: sin opta:directo, se salta`);
    continue;
  }
  const eventos = tabla(dOpta.eventos).filter((e) => e.parte === g.parte);
  const jugadoresOpta = tabla(dOpta.jugadores);
  const remate = eventos.filter((e) => /^(Goal|PenaltyGoal)$/.test(e.tipo)).sort((a, b) => Math.abs(a.segundo - g.segundo) - Math.abs(b.segundo - g.segundo))[0];
  if (!remate || Math.abs(remate.segundo - g.segundo) > 3) {
    console.log(`  ${g.texto}: el gol no está en el evento a evento, se salta`);
    continue;
  }
  const equiposIds = [...new Set(jugadoresOpta.map((j) => j.teamId))];
  const castilla = equiposIds.includes(CASTILLA) ? CASTILLA : null;

  let campo = { largo: 105, ancho: 68 };
  let gps = null;
  if (castilla) {
    const dg = await leeDocs([`condicional:goles:${g.partido}`, `condicional:replica:${g.partido}`]);
    const golesGps = dg[`condicional:goles:${g.partido}`];
    const replica = dg[`condicional:replica:${g.partido}`];
    const conCampo = golesGps?.campo ?? replica?.campo;
    if (conCampo?.largo && conCampo?.ancho) campo = { largo: conCampo.largo, ancho: conCampo.ancho };
    const nombres = golesGps?.jugadores ?? replica?.jugadores ?? {};
    const gol = golesGps?.goles?.find((x) => x.parte === g.parte && Math.abs(x.segundo - g.segundo) <= 3);
    if (gol) {
      gps = { hz: golesGps.hz || 5, ini: gol.ini, fuente: "condicional:goles", jugadores: {} };
      for (const [cj, txt] of Object.entries(gol.pos)) if (nombres[cj]?.id) gps.jugadores[nombres[cj].id] = { pos: decodifica(txt) };
    } else if (replica?.partes?.[g.parte]) {
      const parte = replica.partes[g.parte];
      const desde = Math.max(0, Math.floor((g.segundo - ANTES - 8 - parte.ini) * replica.hz));
      const hasta = Math.floor((g.segundo + 10 - parte.ini) * replica.hz);
      gps = { hz: replica.hz, ini: parte.ini + desde / replica.hz, fuente: "condicional:replica", jugadores: {} };
      for (const [cj, porParte] of Object.entries(replica.pos ?? {})) {
        const txt = porParte?.[g.parte];
        if (!txt || !nombres[cj]?.id) continue;
        const pos = decodifica(txt).slice(desde, hasta + 1);
        if (pos.some(Boolean)) gps.jugadores[nombres[cj].id] = { pos };
      }
    }
    if (gps && !Object.keys(gps.jugadores).length) gps = null;
  }

  const entrada = {
    clave: g.clave,
    partido: g.partido,
    parte: g.parte,
    segundo: remate.segundo,
    antes: ANTES,
    campo,
    ataca: remate.teamId,
    castilla,
    eventos: eventos
      .filter((e) => e.segundo >= g.segundo - ANTES - 8 && e.segundo <= g.segundo + 10)
      .map((e) => ({ t: e.segundo, equipo: e.teamId, jugador: e.jugadorId, tipo: e.tipo, x: e.x, y: e.y, fx: e.finX, fy: e.finY })),
    jugadores: Object.fromEntries(jugadoresOpta.map((j) => [j.playerId, { nombre: j.jugador, dorsal: j.dorsal, equipo: j.teamId, puesto: j.puesto }])),
    gps,
  };
  const fEntrada = path.join(TRABAJO, `${base}.json`);
  const fCrudo = path.join(TRABAJO, `${base}.npz`);
  const fSalida = path.join(SALIDA, `${base}.json`);
  fs.writeFileSync(fEntrada, JSON.stringify(entrada));

  /* El vídeo (de B2, con la llave) y lo pesado, si no está ya. */
  const fClip = path.join(VISION, "clips", `${base}.mp4`);
  try {
    if (!fs.existsSync(fClip)) fs.writeFileSync(fClip, await b2.baja(`opta/goles/${g.partido}/${g.parte}-${g.segundo}.mp4`));
  } catch (e) {
    fallos++;
    errores.push(`${g.texto}: ${e.message}`);
    continue;
  }
  if (!fs.existsSync(fCrudo)) {
    const r = await corre([path.join("scripts", "vision3d", "inferencia.py"), fClip, fCrudo], { registro: path.join(TRABAJO, `${base}-inferencia.log`) });
    if (r.codigo !== 0) {
      fallos++;
      errores.push(`${g.texto}: inferencia ${r.error}`);
      continue;
    }
  }
  const fLineas = path.join(TRABAJO, `${base}-lineas.npz`);
  if (!fs.existsSync(fLineas)) {
    const r = await corre([path.join("scripts", "vision3d", "lineas.py"), fClip, fCrudo, fLineas], { registro: path.join(TRABAJO, `${base}-lineas.log`) });
    if (r.codigo !== 0) {
      fallos++;
      errores.push(`${g.texto}: rayas ${r.error}`);
      continue;
    }
  }
  const r = await corre([path.join("scripts", "vision3d", "analisis.py"), fCrudo, fEntrada, fSalida], { registro: path.join(TRABAJO, `${base}-analisis.log`) });
  if (r.codigo !== 0 || !r.json) {
    fallos++;
    errores.push(`${g.texto}: análisis ${r.error}`);
    continue;
  }
  hechos++;
  const res = r.json;
  const minutos = ((Date.now() - t0) / 60_000).toFixed(1);
  console.log(`  [${g.prioridad}] ${g.fecha} ${g.texto}: ${res.estado} · ${res.motivo} · ${res.vistos} jugadores vistos · ${minutos} min`);

  const doc = JSON.parse(fs.readFileSync(fSalida, "utf8"));
  doc.clave = g.clave;
  doc.partido = g.partido;
  doc.parte = g.parte;
  doc.segundo = g.segundo;
  doc.video = cortes[g.clave]?.url ?? null;
  doc.gpsFuente = gps?.fuente ?? null;
  doc.hecho = new Date().toISOString();
  const registro = JSON.parse(fs.readFileSync(path.join(VISION, "modelos", "modelos.json"), "utf8"));
  const modelos = {};
  for (const nombre of USADOS) if (registro[nombre]) modelos[nombre] = { origen: registro[nombre].origen ?? registro[nombre].url ?? null, sha256: registro[nombre].sha256, onnx_sha256: registro[nombre].onnx_sha256 };
  doc.motor = { version: 1, segundos: Math.round((Date.now() - t0) / 1000), modelos };
  fs.writeFileSync(fSalida, JSON.stringify(doc));

  const linea = { estado: res.estado, mediana: doc.calidad.gps?.mediana ?? null, vistos: res.vistos, hecho: doc.hecho, kb: Math.round(JSON.stringify(doc).length / 1024) };
  if (res.estado === "descartada") descartados++;
  else publicados++;
  if (EN_SECO) continue;
  if (res.estado !== "descartada") await guardaDoc(claveDoc(g.clave), "vision3d", doc);
  indice.clips[g.clave] = linea;
  indice.actualizado = new Date().toISOString();
  await guardaDoc(INDICE, "vision3d", indice);
}

const texto = `${hechos} clips (${publicados} publicados, ${descartados} descartados por calidad)${fallos ? `, ${fallos} con fallo: ${errores.slice(0, 3).join(" | ")}` : ""}${EN_SECO ? " — en seco, sin guardar" : ""}`;
await fin(fallos && !hechos ? 1 : 0, texto);
