/**
 * DECISIONES CON BALÓN, EN EL VÍDEO (30/12/2026).
 *
 *   node scripts/decisiones-video.mjs                  los pases que faltan de nuestros 3 últimos partidos (tope 60 min)
 *   node scripts/decisiones-video.mjs --minutos 90     tope de la pasada
 *   node scripts/decisiones-video.mjs --partidos 5     cuántos partidos nuestros (los más recientes)
 *   node scripts/decisiones-video.mjs --partido <id>   sólo ése
 *   node scripts/decisiones-video.mjs --en-seco        elige y calcula, sin subir ni guardar nada
 *
 * El analista, al ver el vídeo del hilo de @carzo4: «es mucho mejor porque va
 * asociado y pintando vídeo a la vez»; «lo que pintamos es top, pero lo otro
 * debería estar también». César Arzo sigue a los jugadores en la imagen de la
 * tele y, en el pase, dibuja la línea a cada compañero con su probabilidad y el
 * rival que llega («a 6,2 m, se acerca a 4,8 m/s, llega en 1,8 s»).
 *
 * Aquí, con lo que ya tenemos:
 *   1. Los pases que más dicen de cada partido nuestro (lib/laboratorio/decisiones.ts):
 *      los «acertados pero conservadores» de decisión más baja, los que
 *      «trasladan el problema» y las mejores decisiones progresivas.
 *   2. Su vídeo de Opta (ProVision /vod-url, como los goles: 4 s antes y 3
 *      después), a 720p, a B2 (opta/decisiones/<partido>/<parte>-<segundo>.mp4).
 *   3. El motor de «jugada desde el vídeo» (scripts/vision3d/*.py, en la CPU,
 *      ~3 min por corte de 7 s): jugadores y balón en metros a 10 Hz y, desde el
 *      30/12, la homografía metros → píxeles de cada muestra (`imagen.hv`) para
 *      dibujar encima del vídeo.
 *   4. Guarda `decisiones-video:<partido>:<parte>:<segundo>` (lo del motor + el
 *      pase) y la línea en `decisiones-video:indice` (también los descartados
 *      por calidad, para no repetirlos).
 *
 * La pantalla (/laboratorio/decisiones) pinta sobre el vídeo las líneas a cada
 * compañero con lo que suele salir ese pase y el rival más cercano con su
 * distancia, velocidad de llegada y tiempo.
 *
 * Opta: el Chrome de Opta del club (puerto 9335) o OPTA_USUARIO/OPTA_CLAVE
 * (scripts/opta-ssql.mjs). Un corte cada vez (nunca dos procesos pesados).
 * Termina con «RESUMEN: …». Códigos: 0 bien · 1 fallo · 8 falta Opta o el entorno de visión.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

import { baseConfigurada, guardaDoc, leeDoc } from "./docs-base.mjs";

const require = createRequire(import.meta.url);
const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
require(path.join(RAIZ, "scripts", "cargador-ts.cjs"));
const { partidoDe } = require(path.join(RAIZ, "lib", "sala", "modelo.ts"));
const D = require(path.join(RAIZ, "lib", "laboratorio", "decisiones.ts"));

const VISION = path.join(RAIZ, ".cache", "vision");
const PY = path.join(VISION, "venv", process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
const FFMPEG = path.join(RAIZ, "node_modules", "ffmpeg-static", process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg");
const INDICE = "decisiones-video:indice";
const CASTILLA_DIRECTO = "Real Madrid II";
const ANTES = 4;
const DESPUES = 3;
/** Cuántos de cada clase por partido (publicados). Muchos cortes caen en una repetición o un plano corto sin campo: se prueban hasta 3 veces más candidatos. */
const CUANTOS = { conservador: 4, traslada: 3, mejor: 3 };

const arg = (k) => {
  const i = process.argv.indexOf(`--${k}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const EN_SECO = process.argv.includes("--en-seco");
const MINUTOS = Number(arg("minutos") ?? 60);
const N_PARTIDOS = Number(arg("partidos") ?? 3);
const SOLO = arg("partido");
const inicio = Date.now();

async function fin(codigo, texto) {
  console.log(`RESUMEN: ${texto}`);
  process.exitCode = codigo;
  setTimeout(() => process.exit(codigo), 300);
  await new Promise(() => {});
}

if (!fs.existsSync(PY)) await fin(8, "falta el entorno de visión (.cache/vision/venv); ver scripts/vision3d/modelos.py");
if (!baseConfigurada()) await fin(1, "falta la base de datos");

const tabla = (t) => (t?.cols ? t.filas.map((f) => Object.fromEntries(t.cols.map((c, i) => [c, f[i]]))) : []);
const claveDoc = (k) => `decisiones-video:${k.replace(/\|/g, ":")}`;

function corre(args, registro) {
  return new Promise((ok) => {
    const p = spawn(PY, ["-I", ...args], { cwd: RAIZ, windowsHide: true });
    let out = "";
    let err = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (err += d));
    const reloj = setTimeout(() => p.kill(), 20 * 60_000);
    p.on("close", (c) => {
      clearTimeout(reloj);
      fs.writeFileSync(registro, out + "\n" + err);
      let json = null;
      try {
        json = JSON.parse(out.trim().split("\n").pop() ?? "");
      } catch {
        /* sin JSON */
      }
      ok({ codigo: c, json, error: c === 0 ? null : err.trim().split("\n").slice(-3).join(" ").slice(0, 300) || `python ${c}` });
    });
  });
}

function baja(hls, salida) {
  return new Promise((ok) => {
    const p = spawn(FFMPEG, ["-y", "-loglevel", "error", "-i", hls, "-vf", "scale=-2:720", "-c:v", "libx264", "-preset", "slow", "-crf", "28", "-an", "-movflags", "+faststart", salida], { windowsHide: true });
    let err = "";
    p.stderr.on("data", (d) => (err += d));
    const reloj = setTimeout(() => p.kill(), 120_000);
    p.on("close", (c) => {
      clearTimeout(reloj);
      ok(c === 0 && fs.existsSync(salida) && fs.statSync(salida).size > 30_000 ? null : err.slice(0, 200) || `ffmpeg ${c}`);
    });
  });
}

/* ---------- los partidos y los pases que más dicen ---------- */
const archivo = ((await leeDoc("opta:directo:archivo")) ?? {}).partidos ?? [];
let nuestros = archivo.filter((p) => p.estado === "Played" && (p.equipos ?? []).includes(CASTILLA_DIRECTO)).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
if (SOLO) nuestros = nuestros.filter((p) => p.partido === SOLO);
/* El modelo de zonas con TODOS nuestros partidos (las medias de cada zona); la elección, en los más recientes. */
const crudos = new Map();
const pds = [];
for (const a of nuestros.length ? archivo.filter((p) => p.estado === "Played" && (p.equipos ?? []).includes(CASTILLA_DIRECTO)) : []) {
  const doc = await leeDoc(`opta:directo:${a.partido}`);
  const p = doc ? partidoDe(doc) : null;
  if (!p?.nuestro) continue;
  crudos.set(a.partido, doc);
  pds.push(D.partidoD(p, p.nuestro, (a.equipos ?? []).find((n) => n !== CASTILLA_DIRECTO) ?? ""));
}
if (!pds.length) await fin(0, "no hay partidos nuestros en opta:directo");
const modelo = D.modeloDe(pds);
const leidos = D.leePartidos(pds, modelo);

const indice = (await leeDoc(INDICE)) ?? { clips: {} };
indice.clips ??= {};

const elegidos = [];
for (const a of nuestros.slice(0, SOLO ? 1 : N_PARTIDOS)) {
  const suyos = leidos.filter((s) => s.partido === a.partido && s.s != null && s.s > 0);
  const toma = (lista, clase, n) => {
    for (const s of lista) {
      if (elegidos.filter((e) => e.partido === a.partido && e.clase === clase).length >= n) break;
      const clave = `${a.partido}|${s.p}|${s.s}`;
      if (elegidos.some((e) => e.clave === clave)) continue;
      elegidos.push({ ...s, clave, clase, fechaPartido: a.fecha });
    }
  };
  toma([...suyos.filter((s) => s.conservador)].sort((x, y) => x.decision - y.decision), "conservador", CUANTOS.conservador * 3);
  toma([...suyos.filter((s) => s.traslada && s.trHabitual < 0.2)].sort((x, y) => x.trHabitual - y.trHabitual), "traslada", CUANTOS.traslada * 3);
  toma([...suyos.filter((s) => s.ok && s.progresivo && !s.pr)].sort((x, y) => y.decision - x.decision), "mejor", CUANTOS.mejor * 3);
}

/*
| COMO EN LA TELE (30/12/2026). Con la homografía de cada corte publicado se
| sabe a qué lado ataca el Castilla en la imagen de esa parte; la otra parte, al
| revés (la cámara no se mueve). Va al doc `sentido-tele`, que leen los campos
| 2D de la Réplica, Gol explicado y Rompe líneas (lib/sentido-tele.ts).
*/
const proyecta = (h, x, y) => {
  const w = h[6] * x + h[7] * y + 1;
  return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w];
};
function ladoEnTele(doc) {
  const L = doc?.campo?.largo, W = doc?.campo?.ancho, hv = doc?.imagen?.hv ?? [];
  if (!L || !W) return null;
  let votos = 0;
  for (const h of hv) {
    if (!h) continue;
    const a = proyecta(h, L * 0.4, W / 2), b = proyecta(h, L * 0.6, W / 2);
    if (Number.isFinite(a[0]) && Number.isFinite(b[0])) votos += b[0] > a[0] ? 1 : -1;
  }
  return votos > 0 ? "der" : votos < 0 ? "izq" : null;
}
async function apuntaSentido() {
  if (EN_SECO) return;
  try {
    const sent = (await leeDoc("sentido-tele")) ?? {};
    sent.partidos ??= {};
    let cambia = 0;
    for (const [clave, c] of Object.entries(indice.clips)) {
      if (!c.video || c.estado === "descartada" || c.estado === "sin vídeo") continue;
      const [partido, parte] = clave.split("|");
      if (sent.partidos[partido]?.[parte]) continue;
      const lado = ladoEnTele(await leeDoc(claveDoc(clave)));
      if (!lado) continue;
      const otro = lado === "der" ? "izq" : "der";
      sent.partidos[partido] = { ...(sent.partidos[partido] ?? {}), [parte]: lado, ...(parte === "1" && !sent.partidos[partido]?.["2"] ? { 2: otro } : parte === "2" && !sent.partidos[partido]?.["1"] ? { 1: otro } : {}) };
      cambia++;
    }
    if (cambia) {
      sent.actualizado = new Date().toISOString();
      await guardaDoc("sentido-tele", "decisiones", sent);
      console.log(`Como en la tele: ${cambia} partes nuevas (${Object.keys(sent.partidos).length} partidos con lado).`);
    }
  } catch (e) {
    console.log(`Como en la tele: no se ha podido apuntar (${e?.message ?? e}).`);
  }
}
const pendientes = elegidos.filter((e) => !indice.clips[e.clave]);
console.log(`Partidos: ${nuestros.slice(0, SOLO ? 1 : N_PARTIDOS).map((p) => p.fecha).join(", ")}. Pases elegidos: ${elegidos.length}, por hacer: ${pendientes.length}. Tope ${MINUTOS} min.${EN_SECO ? " EN SECO." : ""}`);
if (!pendientes.length) await apuntaSentido();
if (!pendientes.length) await fin(0, `nada nuevo (${Object.keys(indice.clips).length} pases ya en vídeo)`);

const { conectaOpta, abreChromeOpta } = await import("./opta-ssql.mjs");
/* El Chrome de Opta del club, si está cerrado (pequeño y en la esquina, como el resto de pasadas). */
if (!process.env.OPTA_USUARIO) await abreChromeOpta().catch(() => false);
const opta = await conectaOpta();
if (!opta) await fin(8, "ni Chrome de Opta del club (puerto 9335) ni OPTA_USUARIO/OPTA_CLAVE; se sigue en la próxima pasada");
const b2 = require("./b2.cjs");

const TRABAJO = path.join(VISION, "trabajo-decisiones");
fs.mkdirSync(TRABAJO, { recursive: true });
let hechos = 0, publicados = 0, descartados = 0, fallos = 0;
const errores = [];

/* El cupo de cada clase y partido se llena con lo PUBLICADO (lo de antes y lo de esta pasada). */
const publicadosDe = (partido, clase) => Object.entries(indice.clips).filter(([k, c]) => k.startsWith(`${partido}|`) && c.clase === clase && c.estado && c.estado !== "descartada" && c.estado !== "sin vídeo").length;
for (const s of pendientes) {
  if (publicadosDe(s.partido, s.clase) >= CUANTOS[s.clase]) continue;
  if ((Date.now() - inicio) / 60_000 > MINUTOS) {
    console.log(`  tope de ${MINUTOS} min: sigue la próxima pasada`);
    break;
  }
  const t0 = Date.now();
  const base = s.clave.replace(/\|/g, "_");
  const nombre = pds.find((p) => p.id === s.partido)?.jugadores[s.j]?.nombre ?? s.j;
  const texto = `${s.fechaPartido} ${nombre} ${Math.floor(s.s / 60)}' (${s.clase})`;

  /* 1. El vídeo. */
  const fClip = path.join(TRABAJO, `${base}.mp4`);
  if (!fs.existsSync(fClip)) {
    const v = await opta.video({ partido: s.partido, fecha: s.fechaPartido, parte: s.p, segundo: s.s, tipo: "Pass" }, ANTES, DESPUES).catch((e) => ({ error: String(e?.message ?? e).slice(0, 80) }));
    if (v?.sesion) await fin(8, `la sesión de Opta ha caducado tras ${hechos} pases: entra en ProVision en el Chrome de Opta del club`);
    if (!v?.url) {
      fallos++;
      errores.push(`${texto}: ${v?.error ?? "sin vídeo"}`);
      if (/^sin vídeo \((200|500)\)/.test(String(v?.error ?? ""))) {
        indice.clips[s.clave] = { estado: "sin vídeo", hecho: new Date().toISOString() };
        if (!EN_SECO) await guardaDoc(INDICE, "decisiones", indice);
      }
      continue;
    }
    const error = await baja(v.url, fClip);
    if (error) {
      fallos++;
      errores.push(`${texto}: ${error}`);
      continue;
    }
  }

  /* 2. Lo que el motor necesita del partido. */
  const crudo = crudos.get(s.partido);
  const eventos = tabla(crudo.eventos).filter((e) => e.parte === s.p);
  const jugadoresOpta = tabla(crudo.jugadores);
  const castilla = jugadoresOpta.find((j) => j.playerId === s.j)?.teamId ?? null;
  const entrada = {
    clave: s.clave,
    partido: s.partido,
    parte: s.p,
    segundo: s.s,
    antes: ANTES,
    campo: { largo: 105, ancho: 68 },
    ataca: castilla,
    castilla,
    eventos: eventos.filter((e) => e.segundo >= s.s - ANTES - 6 && e.segundo <= s.s + DESPUES + 6).map((e) => ({ t: e.segundo, equipo: e.teamId, jugador: e.jugadorId, tipo: e.tipo, x: e.x, y: e.y, fx: e.finX, fy: e.finY })),
    jugadores: Object.fromEntries(jugadoresOpta.map((j) => [j.playerId, { nombre: j.jugador, dorsal: j.dorsal, equipo: j.teamId, puesto: j.puesto }])),
    gps: null,
  };
  const fEntrada = path.join(TRABAJO, `${base}.json`);
  const fCrudo = path.join(TRABAJO, `${base}.npz`);
  const fLineas = path.join(TRABAJO, `${base}-lineas.npz`);
  const fSalida = path.join(TRABAJO, `${base}-salida.json`);
  fs.writeFileSync(fEntrada, JSON.stringify(entrada));

  /* 3. El motor. */
  if (!fs.existsSync(fCrudo)) {
    const r = await corre([path.join("scripts", "vision3d", "inferencia.py"), fClip, fCrudo], path.join(TRABAJO, `${base}-inferencia.log`));
    if (r.codigo !== 0) {
      fallos++;
      errores.push(`${texto}: inferencia ${r.error}`);
      continue;
    }
  }
  if (!fs.existsSync(fLineas)) {
    const r = await corre([path.join("scripts", "vision3d", "lineas.py"), fClip, fCrudo, fLineas], path.join(TRABAJO, `${base}-lineas.log`));
    if (r.codigo !== 0) {
      fallos++;
      errores.push(`${texto}: rayas ${r.error}`);
      continue;
    }
  }
  const r = await corre([path.join("scripts", "vision3d", "analisis.py"), fCrudo, fEntrada, fSalida], path.join(TRABAJO, `${base}-analisis.log`));
  if (r.codigo !== 0 || !r.json) {
    fallos++;
    errores.push(`${texto}: análisis ${r.error}`);
    continue;
  }
  hechos++;
  const doc = JSON.parse(fs.readFileSync(fSalida, "utf8"));
  /*
   * El listón del 3D de los goles (acciones de Opta a ≤ 4,5 m del jugador visto)
   * es para reconstruir la jugada en metros; aquí se dibuja ENCIMA del propio
   * vídeo, así que basta con el campo reconocido y los jugadores vistos: hasta
   * 7 m (probado el 30/12 con el Huesca-Castilla: 5,5 m y las marcas caen en los pies).
   */
  const distancia = doc.calidad?.opta?.distancia_media;
  if (r.json.estado === "descartada" && (r.json.cobertura ?? 0) >= 0.6 && r.json.vistos >= 8 && distancia != null && distancia <= 7) {
    r.json.estado = "estimada";
    doc.calidad.estado = "estimada";
    doc.calidad.motivo += " · vale para dibujar sobre el vídeo (hasta 7 m)";
  }
  console.log(`  ${texto}: ${r.json.estado} · ${r.json.vistos} vistos · campo ${Math.round((r.json.cobertura ?? 0) * 100)} % · ${((Date.now() - t0) / 60_000).toFixed(1)} min`);

  /* 4. Al vídeo y a la base. */
  if (r.json.estado === "descartada") descartados++;
  else publicados++;
  if (EN_SECO) continue;
  let video = null;
  if (r.json.estado !== "descartada") {
    try {
      video = await b2.sube(`opta/decisiones/${s.partido}/${s.p}-${s.s}.mp4`, fs.readFileSync(fClip), "video/mp4");
    } catch (e) {
      fallos++;
      errores.push(`${texto}: B2 ${e?.message ?? e}`);
      continue;
    }
    doc.clave = s.clave;
    doc.video = video;
    doc.pase = { jugador: s.j, nombre, receptor: s.r ?? null, parte: s.p, segundo: s.s, x: s.x, y: s.y, fx: s.fx, fy: s.fy, ok: s.ok, t: s.t, clase: s.clase, decision: s.decision, ejecucion: s.ejecucion, resultado: s.resultado, traslada: s.traslada, trHabitual: s.trHabitual };
    doc.hecho = new Date().toISOString();
    await guardaDoc(claveDoc(s.clave), "decisiones", doc);
  }
  indice.clips[s.clave] = { estado: r.json.estado, clase: s.clase, jugador: s.j, nombre, segundo: s.s, parte: s.p, video, hecho: new Date().toISOString() };
  indice.actualizado = new Date().toISOString();
  await guardaDoc(INDICE, "decisiones", indice);
}
opta.cierra?.();
await apuntaSentido();

await fin(fallos && !hechos ? 1 : 0, `${hechos} pases en vídeo (${publicados} publicados, ${descartados} descartados por calidad)${fallos ? `, ${fallos} con fallo: ${errores.slice(0, 3).join(" | ")}` : ""}${EN_SECO ? " — en seco" : ""}`);
