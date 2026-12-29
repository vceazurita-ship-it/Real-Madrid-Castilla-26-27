/**
 * CONDICIONAL: EL GPS DEL PARTIDO, POR MOMENTOS DEL JUEGO (03/12/2026).
 *
 * Petición del analista: «analizar los datos de los GPS del partido de los
 * jugadores y, junto con Opta, Hudl, etc., discernir cuándo el equipo tiene el
 * balón, cuándo no, cuándo ese jugador lo tiene y cuándo no… con la máxima
 * rigurosidad y certeza de que es correcto».
 *
 *   node scripts/condicional/gps-partido.mjs --carpeta "<CONDICIONAL\J 14 - …>" --partido <gameId de Opta>
 *       [--hudl <carpeta de scripts/hudl-partido.mjs> | --sin-hudl] [--en-seco] [--salida fichero.json]
 *
 *   --sin-hudl (o sin --hudl): los momentos del juego (balón en juego, posesiones,
 *       ABP) salen del evento a evento de Opta (momentos-opta.mjs) mientras Hudl no
 *       tenga el partido; el documento y el índice lo dicen (momentos: "opta") y
 *       scripts/condicional/al-dia.mjs lo rehace con Hudl en cuanto llega (07/12/2026).
 *   --en-seco (o --ver): lo calcula todo y no escribe nada en la base.
 *
 * FUENTES
 *   · GPS: exportación en bruto de Catapult OpenField, un CSV por jugador a 10 Hz
 *     (hora, velocidad, aceleración, odómetro, lat/lon, Player Load, calidad).
 *   · Opta (opta:directo:<partido>): evento a evento con segundo de juego y x/y.
 *   · Hudl (timeline-hudl.json): «Ball in play», posesiones de cada equipo,
 *     balón parado, contraataques… en tiempo de vídeo.
 *
 * LOS TRES RELOJES (nada se calcula si un puente no se demuestra)
 *   1. GPS ↔ Opta. Para cada parte se busca la hora del GPS en la que arranca el
 *      reloj de Opta: la que hace que las posiciones GPS de nuestros jugadores
 *      caigan donde Opta sitúa sus acciones. Para cada hora candidata se ajusta
 *      una transformación afín (campo de Opta → metros del GPS) y se mide el
 *      error mediano. Vale si (a) el error es pequeño (≤ UMBRAL_M), (b) el
 *      mínimo es nítido (fuera de ±5 s el error es al menos 1,5 veces mayor) y
 *      (c) las medidas del campo que salen del ajuste son de un campo de verdad.
 *   2. Opta ↔ Hudl. El desfase de cada parte se mide con las acciones de cada
 *      jugador de Opta contra las etiquetadas en Hudl (como en los clips): vale
 *      si ≥ 70 % cae a ±3 s de la mediana.
 *   3. Con los dos, cada momento de Hudl se lleva a la hora del GPS.
 *   Sin Hudl, el 2 no se hace (se marca «sin Hudl», no es un fallo) y los
 *   momentos salen de Opta, ya a la hora del GPS por el reloj 1.
 *
 * Termina con «RESUMEN: …». Códigos: 0 bien · 1 fallo · 3 sin certeza (no se guarda).
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
require("../cargador-ts.cjs");
const { entorno } = require("../supabase-local.cjs");
for (const [k, v] of Object.entries(entorno() ?? {})) if (!process.env[k]) process.env[k] = v;

const arg = (n) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : null;
};
const CARPETA = arg("carpeta");
const PARTIDO = arg("partido");
const HUDL = arg("hudl");
const SALIDA = arg("salida");
/* --ver era ya «sin guardar»; --en-seco (07/12/2026) es el nombre claro. */
const VER = process.argv.includes("--ver") || process.argv.includes("--en-seco");
/* Sin timeline de Hudl, los momentos salen de Opta (07/12/2026). */
const SIN_HUDL = process.argv.includes("--sin-hudl") || !HUDL;
const FUENTE_MOMENTOS = SIN_HUDL ? "opta" : "hudl";
const CASTILLA = "3kibouup3gxwnnxp3vhz83af7";

/* Umbrales de la certeza. */
const UMBRAL_M = 8; /* error mediano máximo entre la posición de Opta y la del GPS */
const NITIDEZ = 1.5; /* el error a más de 5 s del mejor, al menos 1,5 veces mayor */
const HZ = 10;

function fin(codigo, texto) {
  console.log(`RESUMEN: ${texto}`);
  process.exit(codigo);
}
if (!CARPETA || !PARTIDO) fin(1, "faltan --carpeta y --partido");

const llano = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();

/* ------------------------------------------------------------------ */
/*  1. EL GPS                                                          */
/* ------------------------------------------------------------------ */

function csvs(dir) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...csvs(p));
    else if (/\.csv$/i.test(e.name)) out.push(p);
  }
  return out;
}

function leeGps(fichero) {
  const texto = fs.readFileSync(fichero, "utf8").replace(/^﻿/, "");
  const lineas = texto.split(/\r?\n/);
  const cab = {};
  let i = 0;
  for (; i < lineas.length && lineas[i].startsWith("#"); i++) {
    const m = lineas[i].match(/^#\s*([^:]+?)\s*:\s*(.*)$/);
    if (m) cab[m[1].trim()] = m[2].trim().replace(/^"|"$/g, "");
  }
  const cols = lineas[i].split(",");
  const c = (n) => cols.indexOf(n);
  const iS = c("Seconds"), iV = c("Velocity"), iA = c("Acceleration"), iO = c("Odometer"), iLa = c("Latitude"), iLo = c("Longitude"), iPL = c("Player Load"), iQ = c("Positional Quality (%)"), iH = c("HDOP"), iSat = c("#Sats"), iHR = c("Heart Rate");
  if ([iS, iV, iA, iO, iLa, iLo].some((x) => x < 0)) throw new Error(`${path.basename(fichero)}: faltan columnas (${cols.join(", ")})`);
  const ref = cab["Reference time"]?.match(/(\d+)\/(\d+)\/(\d+) (\d+):(\d+):(\d+)/);
  if (!ref) throw new Error(`${path.basename(fichero)}: sin «Reference time»`);
  const refMs = Date.UTC(+ref[3], +ref[2] - 1, +ref[1], +ref[4], +ref[5], +ref[6]);
  const n = lineas.length - i - 1;
  const g = { s: new Float64Array(n), v: new Float32Array(n), a: new Float32Array(n), odo: new Float64Array(n), lat: new Float64Array(n), lon: new Float64Array(n), pl: new Float32Array(n), q: new Float32Array(n), hdop: new Float32Array(n), sats: new Uint8Array(n), hr: new Uint16Array(n) };
  let k = 0;
  for (let j = i + 1; j < lineas.length; j++) {
    if (!lineas[j]) continue;
    const f = lineas[j].split(",");
    g.s[k] = +f[iS]; g.v[k] = +f[iV]; g.a[k] = +f[iA]; g.odo[k] = +f[iO]; g.lat[k] = +f[iLa]; g.lon[k] = +f[iLo];
    g.pl[k] = iPL >= 0 ? +f[iPL] : 0; g.q[k] = iQ >= 0 ? +f[iQ] : NaN; g.hdop[k] = iH >= 0 ? +f[iH] : NaN; g.sats[k] = iSat >= 0 ? +f[iSat] : 0; g.hr[k] = iHR >= 0 ? +f[iHR] : 0;
    k++;
  }
  for (const key of Object.keys(g)) g[key] = g[key].subarray(0, k);
  /*
  | Lo que de verdad grabó (13/12/2026, J16: Fortea y Hugo de Llanos). Un GPS que
  | se apaga o se quita (cambio, lesión, el descanso) sigue escribiendo filas sin
  | posición (calidad 0): eso no es «mala señal» del jugador, es que ya no graba.
  | Se recortan la cabeza y la cola muertas: el último (y el primer) minuto con la
  | mitad de muestras buenas marca dónde acaba (y empieza) el registro.
  */
  const buena = (j) => !(g.hdop[j] > 2 || g.sats[j] < 6 || g.q[j] < 40) && g.lat[j] !== 0;
  const BLOQUE = 600;
  let fin = -1;
  for (let e = k; e > 0 && fin < 0; e -= BLOQUE) {
    const ini = Math.max(0, e - BLOQUE);
    let n = 0;
    for (let j = ini; j < e; j++) if (buena(j)) n++;
    if (n >= (e - ini) / 2) for (let j = e - 1; j >= ini; j--) if (buena(j)) { fin = j; break; }
  }
  let ini = -1;
  for (let s0 = 0; s0 < k && ini < 0; s0 += BLOQUE) {
    const e = Math.min(k, s0 + BLOQUE);
    let n = 0;
    for (let j = s0; j < e; j++) if (buena(j)) n++;
    if (n >= (e - s0) / 2) for (let j = s0; j < e; j++) if (buena(j)) { ini = j; break; }
  }
  const recorte = { cabezaS: 0, colaS: 0 };
  if (fin >= 0 && ini >= 0 && fin > ini && (ini > 0 || fin < k - 1)) {
    recorte.cabezaS = Math.round((g.s[ini] - g.s[0]) * 10) / 10;
    recorte.colaS = Math.round((g.s[k - 1] - g.s[fin]) * 10) / 10;
    for (const key of Object.keys(g)) g[key] = g[key].subarray(ini, fin + 1);
    k = fin - ini + 1;
  }
  return { recorte, fichero, atleta: cab.Athlete ?? "", periodo: cab.Period ?? "", device: cab.DeviceId ?? "", refMs, unidades: cab["Speed Units"], n: k, ...g };
}

/*
| 16/12/2026: los preparadores mandan un zip por partido con el 10 Hz de todo el equipo
| (gps-10hz.mjs). --carpeta puede ser ese zip (o su CSV); el resto del motor no cambia.
| Los que no pisan el campo en ninguna parte según Catapult (banquillo entero o
| readaptación, «No convocado (RTP)») se apartan: no están en el partido de Opta.
*/
const { esGps10Hz, leeGps10Hz } = await import("./gps-10hz.mjs");
/* El JSON del Excel por partes (catapult-partes.py), si viene: se elige el partido por su nombre de actividad. */
const CATAPULT_JSON = arg("catapult");
let CATAPULT_PARTIDO = null;
/* Inicio y fin de cada parte según Catapult (sólo en el 10 Hz de los preparadores). */
let PARTES_CATAPULT = null;
if (!fs.existsSync(CARPETA)) fin(1, `no existe ${CARPETA}`);
const DE_PREPARADORES = fs.statSync(CARPETA).isFile() && esGps10Hz(CARPETA);
const ficheros = DE_PREPARADORES ? [] : csvs(CARPETA);
if (!DE_PREPARADORES && !ficheros.length) fin(1, `no hay CSV en ${CARPETA}`);
/*
| Cada jornada (03/12/2026): en la carpeta puede ir, además del bruto, otro CSV de
| Catapult (el resumen por jugador). No rompe nada: lo que no es bruto a 10 Hz se
| aparta, y si trae la distancia por jugador se cuadra con la nuestra (controles.catapult).
*/
const gps = [];
const resumenesCatapult = [];
for (const f of ficheros) {
  try {
    gps.push(leeGps(f));
  } catch (e) {
    const todas = fs.readFileSync(f, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/);
    const iCab = todas.slice(0, 40).findIndex((l) => /total distance/i.test(l) && /(player|athlete)/i.test(l));
    if (iCab >= 0) resumenesCatapult.push({ fichero: f, lineas: todas.slice(iCab) });
    console.log(`  (se aparta ${path.basename(f)}: ${iCab >= 0 ? "resumen de Catapult, se usará para cuadrar" : e.message})`);
  }
}
if (DE_PREPARADORES) {
  const leido = await leeGps10Hz(CARPETA);
  PARTES_CATAPULT = leido.partes;
  for (const g of leido.jugadores) {
    if (g.catapult.min1 + g.catapult.min2 < 0.5) console.log(`  (se aparta ${g.nombre}: Catapult no lo tiene en el campo en ninguna parte)`);
    else gps.push(g);
  }
  /* Pueden ser varios (separados por «;», el más nuevo primero): vale el primero que traiga la actividad. */
  for (const j of (CATAPULT_JSON ?? "").split(";").filter((x) => x && fs.existsSync(x))) {
    CATAPULT_PARTIDO ??= JSON.parse(fs.readFileSync(j, "utf8")).partidos?.[leido.actividad] ?? null;
  }
  if (CATAPULT_JSON && !CATAPULT_PARTIDO) console.log(`  (el Excel de Catapult no trae la actividad ${leido.actividad})`);
  console.log(`GPS de los preparadores: ${leido.actividad} (${leido.fecha}) · ${leido.jugadores.length} jugadores en el fichero, ${gps.length} pisan el campo`);
}
if (gps.length < 8) fin(1, `sólo ${gps.length} jugadores con 10 Hz en ${CARPETA}`);
const nombreFichero = (f) => (path.basename(f).match(/Export for (.+?) \d+\.csv$/i)?.[1] ?? "").trim();
for (const g of gps) g.nombre = (DE_PREPARADORES ? g.nombre : nombreFichero(g.fichero)) || g.atleta;

/* Todos en la misma rejilla de tiempo (misma referencia y 10 Hz), o no se sigue. */
const ref0 = gps[0].refMs;
for (const g of gps) {
  if (g.unidades && !/kilometers per hour/i.test(g.unidades)) fin(1, `${g.nombre}: velocidad en ${g.unidades} (se espera km/h)`);
  /* Huecos: el mayor salto entre muestras y cuánto tiempo falta en total (revisión del experto de datos, F1). */
  let maxSalto = 0;
  let falta = 0;
  for (let k = 1; k < g.n; k++) {
    const d = g.s[k] - g.s[k - 1];
    if (d > maxSalto) maxSalto = d;
    if (d > 0.15) falta += d - 0.1;
  }
  g.maxSalto = Math.round(maxSalto * 100) / 100;
  g.faltaS = Math.round(falta * 10) / 10;
  g.regular = maxSalto <= 0.11;
  g.desde = (g.refMs - ref0) / 1000 + g.s[0];
  /* Picos imposibles (v > 36 km/h o |a| > 8 m/s²) y calidad posicional de Catapult. */
  let picos = 0;
  for (let k = 0; k < g.n; k++) if (g.v[k] > 36 || Math.abs(g.a[k]) > 8) picos++;
  g.picos = picos;
}
for (const g of gps) if (g.recorte.cabezaS || g.recorte.colaS) console.log(`  recorte ${g.nombre}: cabeza ${g.recorte.cabezaS} s · cola ${g.recorte.colaS} s`);
console.log(`GPS: ${gps.length} jugadores · ${(gps[0].n / HZ / 60).toFixed(1)} min a 10 Hz · referencia ${new Date(ref0).toISOString()}`);

/* Metros locales (este-norte) desde el centro de todas las posiciones. */
let lat0 = 0, lon0 = 0, cuenta = 0;
for (const g of gps) for (let k = 0; k < g.n; k += 50) if (g.lat[k]) { lat0 += g.lat[k]; lon0 += g.lon[k]; cuenta++; }
lat0 /= cuenta; lon0 /= cuenta;
/* Metros por grado a esta latitud (elipsoide WGS84; 110.574 era el del ecuador). */
const fi = (lat0 * Math.PI) / 180;
const MY = 111132.954 - 559.822 * Math.cos(2 * fi) + 1.175 * Math.cos(4 * fi);
const MX = 111412.84 * Math.cos(fi) - 93.5 * Math.cos(3 * fi);
for (const g of gps) {
  g.x = new Float32Array(g.n); g.y = new Float32Array(g.n);
  for (let k = 0; k < g.n; k++) { g.x[k] = (g.lon[k] - lon0) * MX; g.y[k] = (g.lat[k] - lat0) * MY; }
}
/* La muestra de un jugador a una hora (segundos desde ref0), o -1. */
/*
| FIABILIDAD (03/12/2026, auditoría del experto de datos):
|   · los metros de una décima sólo cuentan si la muestra anterior está a ≤ 0,15 s
|     (con un hueco, el salto del odómetro no se carga entero a una décima);
|   · la velocidad punta es la media de 0,5 s (5 muestras), no un tick suelto;
|   · una muestra a más de 36 km/h es imposible en un futbolista y no cuenta.
*/
const V_IMPOSIBLE = 36;
const pasoM = (g, j) => {
  const dt = g.s[j] - g.s[j - 1];
  return dt > 0 && dt <= 0.15 ? Math.max(0, g.odo[j] - g.odo[j - 1]) : 0;
};
const vSuave = (g, j) => {
  let suma = 0;
  let n = 0;
  for (let d = -2; d <= 2; d++) {
    const i = j + d;
    if (i >= 0 && i < g.n && g.v[i] <= V_IMPOSIBLE) {
      suma += g.v[i];
      n++;
    }
  }
  return n ? suma / n : 0;
};
const muestra = (g, t) => {
  if (g.regular) {
    const k = Math.round((t - g.desde) * HZ);
    return k >= 0 && k < g.n ? k : -1;
  }
  /* Con huecos, por hora: la muestra más cercana, y nada si está a más de 0,15 s. */
  const objetivo = t - (g.refMs - ref0) / 1000;
  let lo = 0;
  let hi = g.n - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (g.s[m] < objetivo) lo = m;
    else hi = m;
  }
  const k = Math.abs(g.s[lo] - objetivo) <= Math.abs(g.s[hi] - objetivo) ? lo : hi;
  return Math.abs(g.s[k] - objetivo) <= 0.15 ? k : -1;
};

/* ------------------------------------------------------------------ */
/*  2. OPTA Y EL EMPAREJADO DE NOMBRES                                 */
/* ------------------------------------------------------------------ */

const { leeDocs } = await import("../docs-base.mjs");
const docs = await leeDocs([`opta:directo:${PARTIDO}`]);
const directo = docs[`opta:directo:${PARTIDO}`];
if (!directo?.eventos) fin(1, `no está opta:directo:${PARTIDO}`);
const tabla = (t) => (t?.cols ? t.filas.map((f) => Object.fromEntries(t.cols.map((c, i) => [c, f[i]]))) : []);
const eventos = tabla(directo.eventos).sort((a, b) => a.parte - b.parte || a.segundo - b.segundo);
const jugadoresOpta = tabla(directo.jugadores).filter((j) => j.teamId === CASTILLA);
const marcas = tabla(directo.marcas);

/* Cada fichero con su jugador de Opta: por apellidos y nombre, sin dudas. */
/* Erratas de Opta en el nombre que se enseña (03/12/2026: «Ávaro Leiva»). */
const NOMBRE_BIEN = { "Ávaro Leiva": "Álvaro Leiva" };
const visible = (n) => NOMBRE_BIEN[n] ?? n;
const EQUIV = { "dani meso": "daniel mesonero", "avaro leiva": "alvaro leiva", "oscar naasei": "oscar nassei" };
function emparejaNombre(nombreGps) {
  const t = llano(nombreGps).split(" ");
  const puntua = (j) => {
    const o = llano(EQUIV[llano(j.jugador)] ?? j.jugador).split(" ");
    const comunes = o.filter((p) => t.includes(p)).length;
    return comunes / o.length + (t[0] === o[0] ? 0.25 : 0);
  };
  const orden = jugadoresOpta.map((j) => ({ j, p: puntua(j) })).sort((a, b) => b.p - a.p);
  if (!orden.length || orden[0].p < 0.5) return null;
  if (orden[1] && orden[1].p >= orden[0].p) return null; /* empate: no se adivina */
  return orden[0].j;
}
const sinPareja = [];
for (const g of gps) {
  g.opta = emparejaNombre(g.nombre);
  if (!g.opta) sinPareja.push(g.nombre);
}
if (sinPareja.length) fin(1, `sin pareja segura en Opta: ${sinPareja.join(", ")}`);
const repetidos = gps.filter((g, i) => gps.findIndex((h) => h.opta.playerId === g.opta.playerId) !== i);
if (repetidos.length) fin(1, `dos ficheros para el mismo jugador de Opta: ${repetidos.map((g) => g.nombre).join(", ")}`);
console.log(`Emparejados: ${gps.map((g) => `${g.nombre} → ${g.opta.jugador}`).join(" · ")}`);
const porId = new Map(gps.map((g) => [g.opta.playerId, g]));

/* ------------------------------------------------------------------ */
/*  3. RELOJ GPS ↔ OPTA                                                */
/* ------------------------------------------------------------------ */

/* Mínimos cuadrados de una afín 2D: [u v 1]·A = [x y]. */
function ajustaAfin(pares) {
  const S = Array.from({ length: 3 }, () => new Float64Array(3));
  const bx = new Float64Array(3), by = new Float64Array(3);
  for (const p of pares) {
    const r = [p.u, p.v, 1];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) S[i][j] += r[i] * r[j];
      bx[i] += r[i] * p.x; by[i] += r[i] * p.y;
    }
  }
  const resuelve = (b) => {
    const M = S.map((f, i) => [...f, b[i]]);
    for (let c = 0; c < 3; c++) {
      let piv = c;
      for (let f = c + 1; f < 3; f++) if (Math.abs(M[f][c]) > Math.abs(M[piv][c])) piv = f;
      [M[c], M[piv]] = [M[piv], M[c]];
      if (Math.abs(M[c][c]) < 1e-9) return null;
      for (let f = 0; f < 3; f++) if (f !== c) { const k = M[f][c] / M[c][c]; for (let j = c; j < 4; j++) M[f][j] -= k * M[c][j]; }
    }
    return M.map((f, i) => f[3] / M[i][i]);
  };
  const ax = resuelve(bx), ay = resuelve(by);
  return ax && ay ? { ax, ay } : null;
}
const aplica = (A, u, v) => [A.ax[0] * u + A.ax[1] * v + A.ax[2], A.ay[0] * u + A.ay[1] * v + A.ay[2]];
/* Con número par, la media de los dos del centro (revisión 04/12: devolvía el alto). */
const mediana = (xs) => { const s = [...xs].sort((a, b) => a - b); const h = Math.floor(s.length / 2); return !s.length ? NaN : s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };

/* Las acciones de Opta que sirven para cuadrar: de un jugador con GPS, con x/y. */
const BASE = { 1: 0, 2: 2700 };
const anclas = (parte) => eventos.filter((e) => e.parte === parte && e.teamId === CASTILLA && porId.has(e.jugadorId) && e.x != null && e.y != null);

/* Error de una hora candidata t0 (s desde ref0 en que el reloj de Opta marca BASE[parte]). */
function errorEn(parte, t0, lista) {
  const pares = [];
  for (const e of lista) {
    const g = porId.get(e.jugadorId);
    const k = muestra(g, t0 + (e.segundo - BASE[parte]));
    if (k < 0 || !g.lat[k]) continue;
    pares.push({ u: e.x, v: e.y, x: g.x[k], y: g.y[k] });
  }
  if (pares.length < 40) return { err: Infinity, n: pares.length };
  let A = ajustaAfin(pares);
  if (!A) return { err: Infinity, n: pares.length };
  /* Dos pasadas: fuera lo que se va a más de 15 m (un evento mal colocado por Opta). */
  const res = pares.map((p) => Math.hypot(...aplica(A, p.u, p.v).map((q, i) => q - (i ? p.y : p.x))));
  const buenos = pares.filter((_, i) => res[i] <= 15);
  if (buenos.length >= 30) A = ajustaAfin(buenos) ?? A;
  const res2 = pares.map((p) => Math.hypot(...aplica(A, p.u, p.v).map((q, i) => q - (i ? p.y : p.x))));
  return { err: mediana(res2), n: pares.length, A, dentro: res2.filter((r) => r <= 10).length / res2.length };
}

function sincroniza(parte, desde, hasta) {
  const lista = anclas(parte);
  let mejor = { err: Infinity };
  const curva = [];
  for (let t0 = desde; t0 <= hasta; t0 += 1) {
    const r = errorEn(parte, t0, lista);
    curva.push([t0, r.err]);
    if (r.err < mejor.err) mejor = { ...r, t0 };
  }
  if (!Number.isFinite(mejor.err)) return { ok: false, motivo: `parte ${parte}: sin acciones para cuadrar` };
  /* Afinado a 0,1 s. */
  for (let t0 = mejor.t0 - 1; t0 <= mejor.t0 + 1; t0 += 0.1) {
    const r = errorEn(parte, t0, lista);
    if (r.err < mejor.err) mejor = { ...r, t0 };
  }
  /* Ancho: las horas con error ≤ 1,1 veces el mínimo (la precisión real del reloj). */
  const cerca = curva.filter(([, e]) => e <= mejor.err * 1.1).map(([t]) => t);
  const ancho1 = cerca.length ? Math.max(...cerca) - Math.min(...cerca) : 0;
  /* El error de cada jugador con la afín de todos: si uno se va, su fichero o su emparejado fallan. */
  const porJugador = {};
  for (const e of lista) {
    const g = porId.get(e.jugadorId);
    const k = muestra(g, mejor.t0 + (e.segundo - BASE[parte]));
    if (k < 0 || !g.lat[k]) continue;
    const [px, py] = aplica(mejor.A, e.x, e.y);
    (porJugador[g.opta.playerId] ??= []).push(Math.hypot(px - g.x[k], py - g.y[k]));
  }
  const errJugador = Object.fromEntries(Object.entries(porJugador).map(([id, xs]) => [id, { err: Math.round(mediana(xs) * 10) / 10, n: xs.length }]));
  const lejos = curva.filter(([t]) => Math.abs(t - mejor.t0) > 5).map(([, e]) => e);
  const segundo = Math.min(...lejos);
  /* Las medidas del campo que salen de la afín: largo = |columna u| × 100, ancho = |columna v| × 100. */
  const largo = Math.hypot(mejor.A.ax[0], mejor.A.ay[0]) * 100;
  const ancho = Math.hypot(mejor.A.ax[1], mejor.A.ay[1]) * 100;
  const coseno = (mejor.A.ax[0] * mejor.A.ax[1] + mejor.A.ay[0] * mejor.A.ay[1]) / (largo * ancho / 1e4);
  const ok = mejor.err <= UMBRAL_M && segundo / mejor.err >= NITIDEZ && largo > 90 && largo < 125 && ancho > 55 && ancho < 85 && Math.abs(coseno) < 0.1;
  return {
    ok, parte, t0: Math.round(mejor.t0 * 10) / 10, err: Math.round(mejor.err * 10) / 10, n: mejor.n, dentro10: Math.round(mejor.dentro * 100), anchoS: ancho1, errJugador,
    nitidez: Math.round((segundo / mejor.err) * 10) / 10, largo: Math.round(largo * 10) / 10, ancho: Math.round(ancho * 10) / 10, angulo: Math.round(Math.acos(Math.min(1, Math.abs(coseno))) * 1800 / Math.PI) / 10,
    A: mejor.A,
  };
}

/*
| Con el fichero entero (13/12/2026): un GPS que dejó de grabar en el descanso no acorta la búsqueda del reloj.
| 16/12/2026: en el 10 Hz de los preparadores el que sale en el descanso no tiene filas
| después (J2: Cestero acaba a las 12:54), y con el mínimo la 2.ª parte quedaba sin
| horas que probar. La ventana va del primero que empieza al último que acaba; cada
| hora candidata sólo usa a quien tiene muestra en ella.
*/
const finGps = Math.max(...gps.map((g) => g.desde + g.n / HZ + g.recorte.colaS));
const iniGps = Math.min(...gps.map((g) => g.desde - g.recorte.cabezaS));
const s1 = sincroniza(1, iniGps - 600, finGps - 2700);
if (s1.t0 == null) fin(3, s1.motivo ?? "parte 1: no se puede fijar el reloj");
const reloj1 = `${new Date(ref0 + s1.t0 * 1000).toISOString().slice(11, 21)} UTC`;
console.log(`Reloj parte 1: el 0:00 de Opta = ${reloj1} · error mediano ${s1.err} m en ${s1.n} acciones (${s1.dentro10} % a ≤10 m) · nitidez ×${s1.nitidez} · campo ${s1.largo}×${s1.ancho} m, ángulo ${s1.angulo}° · ${s1.ok ? "VALE" : "NO VALE"}`);
const s2 = sincroniza(2, s1.t0 + 2700, finGps - 1500);
if (s2.t0 == null) fin(3, s2.motivo ?? "parte 2: no se puede fijar el reloj");
const reloj2 = `${new Date(ref0 + s2.t0 * 1000).toISOString().slice(11, 21)} UTC`;
console.log(`Reloj parte 2: el 45:00 de Opta = ${reloj2} · error mediano ${s2.err} m en ${s2.n} acciones (${s2.dentro10} % a ≤10 m) · nitidez ×${s2.nitidez} · campo ${s2.largo}×${s2.ancho} m, ángulo ${s2.angulo}° · ${s2.ok ? "VALE" : "NO VALE"}`);
if (!s1.ok || !s2.ok) fin(3, "los relojes del GPS y de Opta no cuadran con certeza; no se calcula nada");

/*
| PRUEBAS INDEPENDIENTES DEL RELOJ (revisión del experto de datos, 03/12/2026).
|   a) Las dos partes son el mismo campo: el centro (50,50) de las dos afines debe
|      caer en el mismo sitio y las medidas, parecidas.
|   b) El saque: en el 0:00 de cada parte, nuestros jugadores de campo están en su
|      mitad y casi quietos en los 2 s anteriores (nada de eso entra en el ajuste).
|   c) Ningún jugador se va: su error con la afín de todos no pasa de 2,5 veces la mediana.
*/
const centro = (A) => aplica(A, 50, 50);
const [c1x, c1y] = centro(s1.A);
const [c2x, c2y] = centro(s2.A);
const pruebas = {
  centros: Math.round(Math.hypot(c1x - c2x, c1y - c2y) * 10) / 10,
  difLargo: Math.round(Math.abs(s1.largo - s2.largo) * 10) / 10,
  difAncho: Math.round(Math.abs(s1.ancho - s2.ancho) * 10) / 10,
  saque: {},
  jugadoresFuera: [],
};
const aCampo = (A, x, y) => {
  const det = A.ax[0] * A.ay[1] - A.ax[1] * A.ay[0];
  const dx = x - A.ax[2];
  const dy = y - A.ay[2];
  return [(A.ay[1] * dx - A.ax[1] * dy) / det, (-A.ay[0] * dx + A.ax[0] * dy) / det];
};
/* La formación del saque a una hora tRef: cuántos de los nuestros de campo están en su mitad y cómo de quietos. */
function saqueEn(parte, r, tRef) {
  let enSuMitad = 0;
  let total = 0;
  const vel = [];
  for (const g of gps) {
    if (g.opta.puesto === "Goalkeeper") continue;
    /* Sólo los que estaban en el campo en ese saque (titulares o ya entrados, y no sustituidos). */
    const cambiosNuestros = marcas.filter((m) => m.tipo === "cambio" && m.teamId === CASTILLA);
    const antes = (m) => m.parte < parte || (m.parte === parte && m.segundo <= BASE[parte]);
    const entro = cambiosNuestros.find((m) => m.entraId === g.opta.playerId);
    const salio = cambiosNuestros.find((m) => m.jugadorId === g.opta.playerId);
    const titular = !entro && Number(g.opta.Min) > 0;
    if (!((titular || (entro && antes(entro))) && !(salio && antes(salio)))) continue;
    const k = muestra(g, tRef);
    if (k < 0) continue;
    const [u] = aCampo(r.A, g.x[k], g.y[k]);
    if (u < -5 || u > 105) continue; /* en el banquillo */
    total++;
    /*
    | En su mitad en el saque (07/12/2026, J15): el reloj se fija a ±1 s (el ancho de
    | la curva) y Opta da el segundo entero; en la J15 los de arriba ya arrancaban a
    | 17 km/h en el 0:00 y salían a 2-4 m pasada la línea. Vale estar en su mitad en
    | algún momento del segundo anterior al 0:00 (la precisión del propio reloj).
    | J15: antes 8/10 (1.ª) y 7/10 (2.ª), no pasaba; con esto, 10/10 y 9/10. La J14
    | sigue igual (9/9 y 10/10).
    */
    let uMin = u;
    for (let d = -HZ; d < 0; d++) {
      const j = muestra(g, tRef + d / HZ);
      if (j >= 0) uMin = Math.min(uMin, aCampo(r.A, g.x[j], g.y[j])[0]);
    }
    /*
    | Margen sobre la línea (16/12/2026, J12): 2 m, o el error mediano del propio reloj
    | de esa parte si es mayor (con 3,4 m de error no se puede pedir 2: Yáñez y Leiva,
    | en la línea en el saque, salían a 2,3 y 3 m). En unidades de Opta (100 = el largo).
    */
    if (uMin <= 50 + (Math.max(2, r.err) * 100) / r.largo) enSuMitad++;
    for (let d = -20; d < 0; d++) {
      const j = muestra(g, tRef + d / HZ);
      if (j >= 0) vel.push(g.v[j]);
    }
  }
  return { enSuMitad, de: total, velMediana: Math.round(mediana(vel) * 10) / 10 };
}
const saqueValido = (x) => x.de >= 8 && x.enSuMitad >= x.de - 1 && x.velMediana < 8;
for (const [parte, r] of [[1, s1], [2, s2]]) {
  pruebas.saque[parte] = saqueEn(parte, r, r.t0);
  /*
  | El reloj de Opta que arranca tarde (16/12/2026, J7 2.ª parte con el 10 Hz de los
  | preparadores): los eventos casan con el GPS a 3,7 m, pero en su 45:00 los nuestros
  | ya corrían a 11 km/h y los delanteros estaban 10 m pasada la línea: el operador de
  | Opta puso en marcha su reloj unos segundos después del pitido, y todo lo de esa
  | parte va con ese mismo retraso (por eso cuadra). Si en el 0:00 no hay formación de
  | saque, se busca en los 6 s anteriores, medio segundo a medio segundo, la más cercana
  | que lo sea: se da por buena y se apunta cuánto antes fue (adelanto, en s).
  */
  if (!saqueValido(pruebas.saque[parte]) && pruebas.saque[parte].de > 0) {
    for (let d = 0.5; d <= 6; d += 0.5) {
      const x = saqueEn(parte, r, r.t0 - d);
      if (saqueValido(x)) {
        pruebas.saque[parte] = { ...x, adelanto: d };
        break;
      }
    }
  }
  const { de: total } = pruebas.saque[parte];

  /*
  | Sin GPS en el saque (16/12/2026, J1 en el 10 Hz de los preparadores: su fichero
  | arranca con el botón de «Primera Parte», 5 s después del pitido): esta prueba no se
  | puede hacer. La sustituye otra igual de independiente: el inicio de la parte que
  | marcó Catapult cae a ±30 s del 0:00 que da el reloj (nada de eso entra en el ajuste).
  */
  if (total === 0 && PARTES_CATAPULT?.[parte]) {
    const dif = Math.round((PARTES_CATAPULT[parte].ini - r.t0) * 10) / 10;
    pruebas.saque[parte] = { ...pruebas.saque[parte], sinGps: true, inicioCatapult: dif, ok: Math.abs(dif) <= 30 };
  }
}
for (const r of [s1, s2]) {
  for (const [id, x] of Object.entries(r.errJugador)) if (x.n >= 10 && x.err > Math.max(8, r.err * 2.5)) pruebas.jugadoresFuera.push({ parte: r.parte, playerId: id, nombre: visible(porId.get(id).opta.jugador), err: x.err, n: x.n });
}
const saqueOk = [1, 2].every((p) => (pruebas.saque[p].sinGps ? pruebas.saque[p].ok : saqueValido(pruebas.saque[p])));
const textoSaque = (p) => (pruebas.saque[p].sinGps ? `sin GPS en el saque; el inicio de Catapult a ${pruebas.saque[p].inicioCatapult} s del reloj` : `${pruebas.saque[p].enSuMitad}/${pruebas.saque[p].de} en su mitad a ${pruebas.saque[p].velMediana} km/h${pruebas.saque[p].adelanto ? ` (${pruebas.saque[p].adelanto} s antes del 0:00 de Opta)` : ""}`);
/*
| 24/12/2026 (J17 Huesca: largo 109,1 frente a 104,3 m, ±4,8 m, con todo lo demás
| sobrado). Holgura acotada en el LARGO hasta 5 m sólo si el reloj lo confirman las
| otras pruebas con margen: centros a ≤1 m, los dos saques bien y error de cada parte
| ≤5 m. La J11 (error 5,7 m en la 1.ª parte) sigue fuera. Se dice en la salida.
*/
const holguraLargo = pruebas.difLargo > 4 && pruebas.difLargo <= 5 && pruebas.centros <= 1 && saqueOk && s1.err <= 5 && s2.err <= 5;
pruebas.holguraLargo = holguraLargo;
const geometriaOk = pruebas.centros <= 4 && (pruebas.difLargo <= 4 || holguraLargo) && pruebas.difAncho <= 4;
pruebas.ok = saqueOk && geometriaOk;
console.log(
  `Pruebas del reloj: centros de las dos partes a ${pruebas.centros} m, medidas ±${pruebas.difLargo}/${pruebas.difAncho} m${pruebas.holguraLargo ? " (largo con holgura: centros, saques y error lo confirman)" : ""} · saque 1.ª: ${textoSaque(1)} · saque 2.ª: ${textoSaque(2)} · ancho de la curva ${s1.anchoS}/${s2.anchoS} s · ${pruebas.jugadoresFuera.length ? `se van: ${pruebas.jugadoresFuera.map((x) => `${x.nombre} (${x.err} m)`).join(", ")}` : "ningún jugador se va"} · ${pruebas.ok ? "VALE" : "NO VALE"}`,
);
if (!pruebas.ok) fin(3, "las pruebas independientes del reloj no pasan; no se calcula nada");

const T0 = { 1: s1.t0, 2: s2.t0 };
/* La hora GPS de un segundo de Opta. */
const horaDeOpta = (parte, seg) => T0[parte] + (seg - BASE[parte]);

/* ------------------------------------------------------------------ */
/*  4. RELOJ OPTA ↔ HUDL Y LOS MOMENTOS DEL JUEGO                      */
/* ------------------------------------------------------------------ */

/*
| Dos caminos (07/12/2026): con Hudl, como siempre; sin Hudl, los mismos tres
| momentos (balón en juego, posesiones, ABP) desde Opta. Los dos dejan lo mismo:
| enJuego y abpNos/abpRiv como [desde, hasta] y posTramos como {a, b, val}
| (1 nuestra, 2 suya), todo en la hora del GPS.
*/
let enJuego;
let posTramos;
let abpNos;
let abpRiv;
let RIV = "";
const desfaseHudl = {};
if (SIN_HUDL) {
  const { momentosDeOpta } = await import("./momentos-opta.mjs");
  const mo = momentosDeOpta(eventos, CASTILLA);
  const aGps = (x) => [horaDeOpta(x.parte, x.a), horaDeOpta(x.parte, x.b)];
  enJuego = mo.enJuego.map(aGps).filter(([a, b]) => b > a);
  posTramos = mo.posesiones.map((x) => {
    const [a, b] = aGps(x);
    return { a, b, val: x.nos ? 1 : 2 };
  });
  abpNos = mo.abp.filter((x) => x.nos).map(aGps);
  abpRiv = mo.abp.filter((x) => !x.nos).map(aGps);
  console.log(`Momentos desde Opta (sin Hudl): ${mo.enJuego.length} tramos en juego · saques: ${Object.entries(mo.saques).map(([k, v]) => `${k} ${v}`).join(", ")} · ${abpNos.length} ABP a favor y ${abpRiv.length} en contra`);
} else {
  const { leeTimeline, codigo, sinDorsal } = require("../partido/comun.cjs");
  const tl = leeTimeline(HUDL);
  const inicioHudl = { 1: tl.inicioT1 / 1000, 2: tl.inicioT2 / 1000 };
  const parteHudl = (ms) => (ms >= tl.inicioT2 ? 2 : 1);

  /* El desfase Opta↔Hudl de cada parte: cada acción de Opta de los nuestros contra la más cercana del mismo jugador en Hudl. */
  const hudlJug = [...new Set(tl.acciones.map((a) => a.jug))].filter((n) => tl.esNuestro(n));
  const enHudl = (nombre) => {
    const full = llano(nombre);
    const ap = full.split(" ").slice(-1)[0];
    const cand = hudlJug.filter((h) => {
      const s = llano(sinDorsal(h));
      return s === full || s.includes(ap) || full.includes(s);
    });
    const conPila = cand.filter((h) => llano(sinDorsal(h)).includes(full.split(" ")[0]));
    return conPila.length === 1 ? conPila[0] : cand.length === 1 ? cand[0] : null;
  };
  for (const parte of [1, 2]) {
    const d = [];
    for (const g of gps) {
      const h = enHudl(g.opta.jugador);
      if (!h) continue;
      const tH = tl.acciones.filter((a) => a.jug === h && parteHudl(a.t) === parte).map((a) => a.t / 1000);
      for (const e of eventos.filter((x) => x.parte === parte && x.jugadorId === g.opta.playerId)) {
        const v = inicioHudl[parte] + (e.segundo - BASE[parte]);
        let mejor = Infinity;
        for (const t of tH) if (Math.abs(t - v) < Math.abs(mejor)) mejor = t - v;
        if (Math.abs(mejor) < 30) d.push(mejor);
      }
    }
    const med = mediana(d);
    const cuadran = d.filter((x) => Math.abs(x - med) <= 3).length / (d.length || 1);
    /* Prueba nula (auditoría, 03/12/2026): con el desfase corrido 15 y 30 s, ¿cuántas cuadrarían por azar? */
    const alAzar = Math.max(...[15, -15, 30, -30].map((o) => d.filter((x) => Math.abs(x - (med + o)) <= 3).length / (d.length || 1)));
    console.log(`Reloj Hudl parte ${parte}: desfase ${Number(med).toFixed(1)} s · ${Math.round(cuadran * 100)} % de ${d.length} acciones a ±3 s (al azar, ${Math.round(alAzar * 100)} %)`);
    if (d.length < 30 || cuadran < 0.7) fin(3, `Hudl y Opta no cuadran con certeza en la parte ${parte}; no se calcula nada`);
    if (cuadran - alAzar < 0.25) fin(3, `Hudl y Opta cuadran en la parte ${parte} casi igual que por azar (${Math.round(cuadran * 100)} % frente a ${Math.round(alAzar * 100)} %); no se calcula nada`);
    desfaseHudl[parte] = { s: Math.round(med * 10) / 10, cuadran: Math.round(cuadran * 100), n: d.length, alAzar: Math.round(alAzar * 100) };
  }
  /* La hora GPS de un instante del vídeo de Hudl. */
  const horaDeHudl = (ms) => {
    const p = parteHudl(ms);
    return T0[p] + (ms / 1000 - inicioHudl[p]) - desfaseHudl[p].s;
  };

  const NOS = "Real Madrid Castilla";
  RIV = tl.rivalHudl;
  const tramosDe = (filtro) =>
    tl.momentosEq
      .filter((m) => filtro(codigo(m)))
      .map((m) => [horaDeHudl(m.startTimeMs), horaDeHudl(m.endTimeMs)])
      .filter(([a, b]) => b > a);
  enJuego = tramosDe((c) => c === "Ball in play");
  posTramos = [
    ...tl.momentosEq.filter((m) => codigo(m) === `${NOS} - Possessions`).map((m) => ({ a: horaDeHudl(m.startTimeMs), b: horaDeHudl(m.endTimeMs), val: 1 })),
    ...tl.momentosEq.filter((m) => codigo(m) === `${RIV} - Possessions`).map((m) => ({ a: horaDeHudl(m.startTimeMs), b: horaDeHudl(m.endTimeMs), val: 2 })),
  ];
  abpNos = tramosDe((c) => c === `${NOS} - Set Pieces`);
  abpRiv = tramosDe((c) => c === `${RIV} - Set Pieces`);
}

/* ------------------------------------------------------------------ */
/*  5. LA LÍNEA DE TIEMPO A 10 Hz                                      */
/* ------------------------------------------------------------------ */

const TRANSICION = 10; /* s tras cambiar la posesión en juego */
const ultimo = (p) => Math.max(...eventos.filter((e) => e.parte === p).map((e) => e.segundo));
const finParte = { 1: horaDeOpta(1, ultimo(1)) + 3, 2: horaDeOpta(2, ultimo(2)) + 3 };
const t0Linea = T0[1];
const N = Math.ceil((finParte[2] - t0Linea) * HZ) + 1;
const tick = (t) => Math.round((t - t0Linea) * HZ);
const recorre = (a, b, fn) => {
  for (let k = Math.max(0, tick(a)); k <= Math.min(N - 1, tick(b)); k++) fn(k);
};
/* fase: 0 fuera del partido (descanso) · 1 balón parado o fuera · 2 en juego. */
const fase = new Uint8Array(N);
for (const p of [1, 2]) recorre(T0[p], finParte[p], (k) => (fase[k] = 1));
for (const [a, b] of enJuego) recorre(a, b, (k) => fase[k] && (fase[k] = 2));
/* pos: 1 nuestra, 2 suya. Si dos posesiones se pisan, manda la que empezó más tarde. */
const pos = new Uint8Array(N);
const inicioPos = new Float64Array(N).fill(-Infinity);
for (const { a, b, val } of posTramos) {
  recorre(a, b, (k) => {
    if (fase[k] === 2 && a >= inicioPos[k]) {
      pos[k] = val;
      inicioPos[k] = a;
    }
  });
}
/* abp: 1 a favor, 2 en contra (la jugada entera desde el saque, como la etiqueta Hudl). */
const abp = new Uint8Array(N);
for (const [a, b] of abpNos) recorre(a, b, (k) => fase[k] && (abp[k] = 1));
for (const [a, b] of abpRiv) recorre(a, b, (k) => fase[k] && (abp[k] = 2));
/*
| trans: los primeros TRANSICION s de una posesión que cambia de dueño en juego y
| DURA al menos 3 s (revisión de los expertos: sin eso, cada despeje o balón
| dividido contaba como robo). 1 ofensiva, 2 defensiva.
*/
const DURA_MIN = 3;
const trans = new Uint8Array(N);
let robos = 0;
let perdidas = 0;
const cambiosDueno = [];
for (let k = 1; k < N; k++) {
  if (pos[k] && pos[k - 1] && pos[k] !== pos[k - 1] && fase[k] === 2 && !abp[k]) {
    let dura = 0;
    while (k + dura < N && pos[k + dura] === pos[k] && fase[k + dura] === 2 && dura < DURA_MIN * HZ) dura++;
    if (dura < DURA_MIN * HZ) continue;
    if (pos[k] === 1) robos++;
    else perdidas++;
    cambiosDueno.push({ k, a: pos[k] === 1 ? "robo" : "perdida" });
    for (let j = k; j < Math.min(N, k + TRANSICION * HZ) && pos[j] === pos[k] && fase[j] === 2 && !abp[j]; j++) trans[j] = pos[k];
  }
}
let enJuegoTicks = 0;
let sinDueno = 0;
/* Los minutos de cada fase en el reloj del PARTIDO (no la media de los jugadores, que con suplentes salía de menos). */
const fasesTicks = { ataqueOrg: 0, transOf: 0, abpOf: 0, defensaOrg: 0, transDef: 0, abpDef: 0 };
for (let k = 0; k < N; k++) {
  if (fase[k] !== 2) continue;
  enJuegoTicks++;
  if (!pos[k]) sinDueno++;
  if (abp[k] === 1) fasesTicks.abpOf++;
  else if (abp[k] === 2) fasesTicks.abpDef++;
  else if (trans[k] === 1) fasesTicks.transOf++;
  else if (trans[k] === 2) fasesTicks.transDef++;
  else if (pos[k] === 1) fasesTicks.ataqueOrg++;
  else if (pos[k] === 2) fasesTicks.defensaOrg++;
}
console.log(`Línea de tiempo: ${(enJuegoTicks / HZ / 60).toFixed(1)} min en juego · ${Math.round((sinDueno / enJuegoTicks) * 100)} % sin dueño claro · ${robos} recuperaciones y ${perdidas} pérdidas en juego (posesión nueva de 3 s o más)`);

/* El balón en los pies de cada jugador (Opta, resolución de 1 s): desde que recibe un pase bueno de un compañero hasta su acción siguiente. */
const CON_BALON = new Set(["Pass", "TakeOn", "BallTouch", "AttemptSaved", "Miss", "Post", "Goal", "Dispossessed", "Shield", "Corner", "FreeKick", "OffsidePass", "Pickup", "DropOfBall"]);
const balonDe = new Map(gps.map((g) => [g.opta.playerId, new Uint8Array(N)]));
const accionesCon = new Map(gps.map((g) => [g.opta.playerId, 0]));
for (let i = 0; i < eventos.length; i++) {
  const e = eventos[i];
  const arr = balonDe.get(e.jugadorId);
  if (!arr || !CON_BALON.has(e.tipo)) continue;
  const prev = eventos[i - 1];
  const hasta = horaDeOpta(e.parte, e.segundo) + 0.5;
  let desde = hasta - 1.5;
  if (prev && prev.parte === e.parte && prev.tipo === "Pass" && prev.ok && prev.receptorId === e.jugadorId && e.segundo - prev.segundo <= 10) desde = horaDeOpta(prev.parte, prev.segundo) + 0.8;
  recorre(desde, hasta, (k) => fase[k] && (arr[k] = 1));
  accionesCon.set(e.jugadorId, accionesCon.get(e.jugadorId) + 1);
}

/* Prueba cruzada gratis: cuando Opta dice que uno de los nuestros toca el balón, Hudl debe decir que la posesión es nuestra. */
let tocaNuestra = 0;
let tocaSuya = 0;
for (const arr of balonDe.values()) {
  for (let k = 0; k < N; k++) {
    if (!arr[k] || fase[k] !== 2) continue;
    if (pos[k] === 1) tocaNuestra++;
    else if (pos[k] === 2) tocaSuya++;
  }
}
/* Sin Hudl la posesión sale de las mismas acciones de Opta: compararlas consigo mismas no prueba nada. Se marca «sin Hudl» (null), no es un fallo. */
const coherencia = SIN_HUDL ? null : Math.round((tocaNuestra / Math.max(1, tocaNuestra + tocaSuya)) * 1000) / 10;
console.log(SIN_HUDL ? "Prueba cruzada Opta↔Hudl: sin Hudl (los momentos salen de Opta); no cuenta como fallo" : `Prueba cruzada Opta↔Hudl: con uno de los nuestros en la jugada, Hudl da la posesión nuestra el ${coherencia} % del tiempo`);

/* ------------------------------------------------------------------ */
/*  6. QUIÉN ESTÁ EN EL CAMPO                                          */
/* ------------------------------------------------------------------ */

const cambios = marcas.filter((m) => m.tipo === "cambio" && m.teamId === CASTILLA);
const enCampo = new Map();
const cortes = new Map();
const sinRegistro = new Map();
/* Minuto del partido de una hora; en el descanso, el 45′. */
const minutoReloj = (t) => Math.round(t >= T0[2] ? 45 + (t - T0[2]) / 60 : t > finParte[1] ? 45 : (t - T0[1]) / 60);
for (const g of gps) {
  const id = g.opta.playerId;
  const entra = cambios.find((c) => c.entraId === id);
  const sale = cambios.find((c) => c.jugadorId === id);
  if (!entra && !(Number(g.opta.Min) > 0)) {
    enCampo.set(id, null);
    continue;
  }
  const a = entra ? horaDeOpta(entra.parte, entra.segundo) : T0[1];
  const b = sale ? horaDeOpta(sale.parte, sale.segundo) : finParte[2];
  /* Sólo lo que grabó su GPS (13/12/2026): si se apagó antes de salir (o se encendió tarde), cuenta su tramo grabado. */
  const gIni = g.desde;
  const gFin = (g.refMs - ref0) / 1000 + g.s[g.n - 1];
  let a2 = Math.max(a, gIni);
  let b2 = Math.min(b, gFin);
  /*
  | Minutos de Catapult cuando Opta se va (29/12/2026, revisión con el Excel oficial:
  | Fortea J10 y J16 y Aguado J5 salían con el partido entero y habían jugado una
  | parte; Yáñez, Leiva y Fettal en el J14, minutos cambiados). En el 10 Hz de los
  | preparadores cada muestra dice si estaba en el campo: si sus minutos en el campo
  | y los de los cambios de Opta difieren más de 3′, manda el tramo de Catapult.
  */
  const tramosCat = DE_PREPARADORES ? (g.catapult?.tramos ?? []) : [];
  if (tramosCat.length) {
    const base = (g.refMs - ref0) / 1000;
    const enPartes = (x, y) => Math.max(0, Math.min(y, finParte[1]) - Math.max(x, T0[1])) + Math.max(0, Math.min(y, finParte[2]) - Math.max(x, T0[2]));
    const minOpta = enPartes(a2, b2) / 60;
    const minCat = g.catapult.min1 + g.catapult.min2;
    if (Math.abs(minOpta - minCat) > 3) {
      const ca = Math.max(base + tramosCat[0].a, gIni);
      const cb = Math.min(base + tramosCat[tramosCat.length - 1].b, gFin);
      if (cb - ca >= 60) {
        console.log(`  ${visible(g.opta.jugador)}: los cambios de Opta le dan ${Math.round(minOpta * 10) / 10}′ y Catapult lo tiene ${Math.round(minCat * 10) / 10}′ en el campo: manda Catapult`);
        a2 = ca;
        b2 = cb;
      }
    }
  }
  if (b2 - a2 < 60) {
    /* Su GPS no grabó lo que jugó: sale (con lo de Opta) pero fuera de las cuentas, con su motivo. */
    enCampo.set(id, [a, b]);
    sinRegistro.set(id, { jugado: Math.round((b - a) / 60) });
    continue;
  }
  if (a2 - a > 60 || b - b2 > 60) cortes.set(id, { desde: minutoReloj(a2), hasta: minutoReloj(b2), jugadoDesde: minutoReloj(a), jugadoHasta: minutoReloj(b) });
  enCampo.set(id, [a2, b2]);
}
/*
| Minutos en el campo: Catapult (estado Campo, 10 Hz de los preparadores) frente a los
| cambios de Opta (16/12/2026). No bloquea: avisa si alguno se va más de 3 minutos.
*/
const cuadreMinutos = DE_PREPARADORES
  ? gps
      .map((g) => {
        const w = enCampo.get(g.opta.playerId);
        /* Sólo dentro de las partes (el descanso no cuenta), como Catapult. */
        const solapa = (a, b) => (w ? Math.max(0, Math.min(w[1], b) - Math.max(w[0], a)) : 0);
        const opta = Math.round(((solapa(T0[1], finParte[1]) + solapa(T0[2], finParte[2])) / 60) * 10) / 10;
        const cat = Math.round((g.catapult.min1 + g.catapult.min2) * 10) / 10;
        return { nombre: visible(g.opta.jugador), catapult: cat, opta, dif: Math.round((opta - cat) * 10) / 10 };
      })
      .sort((x, y) => Math.abs(y.dif) - Math.abs(x.dif))
  : null;
if (cuadreMinutos) {
  const lejos = cuadreMinutos.filter((x) => Math.abs(x.dif) > 3);
  console.log(`Minutos en el campo, Catapult frente a Opta: ${lejos.length ? lejos.map((x) => `${x.nombre} ${x.catapult} / ${x.opta}`).join(" · ") : `todos a ±3 min (peor ${cuadreMinutos[0]?.dif ?? 0})`}`);
}

/* ------------------------------------------------------------------ */
/*  7. MÉTRICAS POR JUGADOR Y MOMENTO                                  */
/* ------------------------------------------------------------------ */

/*
| Bandas de velocidad (km/h) y umbrales: LOS DE LOS PREPARADORES DEL CASTILLA
| (29/12/2026, el analista con la foto de su panel de Catapult del J17): HSR
| > 21 km/h, VHSR > 24, sprint > 28; SPR = esfuerzos de más de 24 km/h de
| medio segundo o más; aceleraciones y frenadas de ±3 m/s² de 0,4 s o más.
| Calibrado con el 10 Hz de Joan y Cestero contra su panel: >21 375/371 m,
| >24 139/131, >28 44/43, SPR 9/9 y 12/12, frenadas 37/39. Antes eran 19,8 y
| 25,2 (otra convención): no casaba con lo que enseña el preparador.
*/
const BANDAS = [0, 7, 15, 21, 24];
const HSR = 21;
const VHSR = 24;
const SPRINT_28 = 28;
/*
| HMLD Y DISTANCIA EXPLOSIVA (03/12/2026, el analista). Potencia metabólica
| (W/kg) de cada décima con el modelo de di Prampero (2005, Osgnach 2010):
|   ES = a/g · EM = √(a²/g² + 1) · CE = (155,4ES⁵ − 30,4ES⁴ − 43,3ES³ + 46,3ES² + 19,5ES + 3,6)·EM·1,29
|   P = CE · v (v en m/s).
| HMLD: metros con P > 25,5 W/kg (alta carga metabólica: correr rápido y
| también acelerar). Distancia explosiva: la parte del HMLD por debajo de
| 21 km/h (lo que el HSR no ve: arrancar, cambiar de ritmo).
*/
const POT_ALTA = 25.5;
const G = 9.81;
const potencia = (vKmh, a) => {
  const es = a / G;
  const em = Math.sqrt(es * es + 1);
  const ce = (155.4 * es ** 5 - 30.4 * es ** 4 - 43.3 * es ** 3 + 46.3 * es ** 2 + 19.5 * es + 3.6) * em * 1.29;
  return Math.max(0, ce) * (vKmh / 3.6);
};
const SPRINT = 24;
/* Duración mínima de un SPR y de una aceleración o frenada, en décimas (0,5 s y 0,4 s, como Catapult en el panel del preparador). */
const SPRINT_MIN = HZ / 2;
const ACC_MIN = 4;
const ACC = 3;
const DEC = -3;
const MOMENTOS = {
  total: "Partido (en el campo)",
  enJuego: "Balón en juego",
  parado: "Juego detenido (balón fuera o falta)",
  conBalon: "Su equipo con el balón",
  sinBalon: "El rival con el balón",
  yoConBalon: "Él en la jugada (≈2 s alrededor de cada acción suya, Opta)",
  conBalonSinMi: "Su equipo con el balón, él sin él",
  transOf: `Transición ofensiva (${TRANSICION} s tras recuperar)`,
  transDef: `Transición defensiva (${TRANSICION} s tras perder)`,
  ataqueOrg: "Ataque organizado (con balón, sin transición ni ABP)",
  defensaOrg: "Defensa organizada (sin balón, sin transición ni ABP)",
  abpOf: "ABP a favor",
  abpDef: "ABP en contra",
};
const vacio = () => ({ s: 0, m: 0, bandas: BANDAS.map(() => 0), hsr: 0, vhsr: 0, m28: 0, hmld: 0, expl: 0, sprintM: 0, sprints: 0, esfAI: 0, acc: 0, dec: 0, pl: 0, vmax: 0, malas: 0 });
/* Por minuto de partido (para las líneas de tiempo de la página): metros y metros a alta intensidad. */
/* El minuto de cada parte, con su parte: «p-m» (el descuento de la 1.ª no pisa el 45 de la 2.ª). */
const minutoDe = (k) => {
  const t = t0Linea + k / HZ;
  /* La parte, por la misma décima que la fase (13/12/2026: una décima del saque de la 2.ª salía como «minuto 64 de la 1.ª»). */
  return k >= tick(T0[2]) ? `2-${45 + Math.max(0, Math.floor((t - T0[2]) / 60))}` : `1-${Math.floor((t - T0[1]) / 60)}`;
};
const parteMinuto = (clave) => clave.split("-").map(Number);
/*
| LA CURVA DE LOS 10 SEGUNDOS (petición de los expertos, 03/12/2026): la velocidad
| media de cada jugador en cada segundo (0 a 10) tras perder y tras robar el balón
| en juego. Sólo cambios de dueño con él en el campo; se corta si el balón sale.
*/
function curvasDe(g, ventana) {
  const out = {};
  for (const tipo of ["perdida", "robo"]) {
    const suma = new Array(TRANSICION + 1).fill(0);
    const n = new Array(TRANSICION + 1).fill(0);
    for (const c of cambiosDueno.filter((x) => x.a === tipo)) {
      const t = t0Linea + c.k / HZ;
      if (t < ventana[0] || t > ventana[1]) continue;
      for (let sgd = 0; sgd <= TRANSICION; sgd++) {
        const k = c.k + sgd * HZ;
        if (k >= N || fase[k] !== 2) break;
        let v = 0;
        let cuenta = 0;
        for (let d = 0; d < HZ; d++) {
          const j = muestra(g, t0Linea + (k + d) / HZ);
          if (j >= 0) {
            v += g.v[j];
            cuenta++;
          }
        }
        if (cuenta) {
          suma[sgd] += v / cuenta;
          n[sgd]++;
        }
      }
    }
    out[tipo] = { v: suma.map((x, i) => (n[i] ? Math.round((x / n[i]) * 10) / 10 : null)), n: n[0] };
  }
  return out;
}
const res = [];
for (const g of gps) {
  const id = g.opta.playerId;
  const ventana = enCampo.get(id);
  if (!ventana) {
    res.push({ nombre: visible(g.opta.jugador), gps: g.nombre, playerId: id, jugo: false });
    continue;
  }
  const acum = Object.fromEntries(Object.keys(MOMENTOS).map((k) => [k, vacio()]));
  const balon = balonDe.get(id);
  const porMinuto = {};
  const momentosDe = (k) => {
    const out = ["total"];
    if (fase[k] === 2) {
      out.push("enJuego");
      if (pos[k] === 1) out.push("conBalon", balon[k] ? "yoConBalon" : "conBalonSinMi");
      if (pos[k] === 2) out.push("sinBalon");
      if (trans[k] === 1) out.push("transOf");
      if (trans[k] === 2) out.push("transDef");
      if (pos[k] === 1 && !trans[k] && !abp[k]) out.push("ataqueOrg");
      if (pos[k] === 2 && !trans[k] && !abp[k]) out.push("defensaOrg");
      if (abp[k] === 1) out.push("abpOf");
      if (abp[k] === 2) out.push("abpDef");
    } else out.push("parado");
    return out;
  };
  /*
  | Episodios (revisión del experto de datos, F4): un esfuerzo empieza al pasar el
  | umbral y sigue mientras no baje de él más de 0,3 s; cuenta si dura ≥ 1 s, se
  | apunta al momento en que empezó y suma su distancia entera.
  */
  const episodio = (umbral, alCerrar, minimo = HZ) => {
    let dentro = false;
    let bajo = 0;
    let sobre = 0;
    let m = 0;
    let mom = null;
    return {
      paso(v, dm, ms) {
        if (v >= umbral) {
          if (!dentro) {
            dentro = true;
            sobre = 0;
            m = 0;
            mom = ms;
          }
          bajo = 0;
          sobre++;
          m += dm;
        } else if (dentro && ++bajo > 3) this.cierra();
      },
      cierra() {
        if (dentro && sobre >= minimo) alCerrar(mom, m);
        dentro = false;
        bajo = 0;
      },
    };
  };
  const sprint = episodio(
    SPRINT,
    (mom, m) => {
      for (const n of mom) {
        acum[n].sprints++;
        acum[n].sprintM += m;
      }
    },
    SPRINT_MIN,
  );
  const esfAI = episodio(HSR, (mom) => {
    for (const n of mom) acum[n].esfAI++;
  });
  let enAcc = 0;
  let enDec = 0;
  let accMom = null;
  let decMom = null;
  /* Para los picos (peor momento de 1 y 5 minutos): metros y metros AI de cada décima, por parte. */
  const serie = { 1: { m: [], ai: [], hm: [], k: [] }, 2: { m: [], ai: [], hm: [], k: [] } };
  /* Huella en el campo (posición GPS en metros, cada segundo) por momento, para los mapas. */
  /* Huella: segundos en cada casilla del campo (16×10, de 0 a 100 atacando hacia la derecha), con y sin balón. */
  const HX = 16;
  const HY = 10;
  const huella = { conBalon: new Array(HX * HY).fill(0), sinBalon: new Array(HX * HY).fill(0) };
  for (let k = Math.max(0, tick(ventana[0])); k <= Math.min(N - 1, tick(ventana[1])); k++) {
    if (!fase[k]) {
      enAcc = enDec = 0;
      sprint.cierra();
      esfAI.cierra();
      continue;
    }
    const j = muestra(g, t0Linea + k / HZ);
    if (j < 1) continue;
    if (g.v[j] > V_IMPOSIBLE) continue;
    const v = g.v[j];
    const dm = pasoM(g, j);
    const v5 = vSuave(g, j);
    const dpl = Math.max(0, g.pl[j] - g.pl[j - 1]);
    const mala = g.hdop[j] > 2 || g.sats[j] < 6 || g.q[j] < 40 ? 1 : 0;
    const ms = momentosDe(k);
    const alta = potencia(v, g.a[j]) > POT_ALTA;
    const sp = k < tick(T0[2]) ? 1 : 2;
    serie[sp].m.push(dm);
    serie[sp].k.push(k);
    serie[sp].ai.push(v >= HSR ? dm : 0);
    serie[sp].hm.push(alta ? dm : 0);
    for (const nombre of ms) {
      const a = acum[nombre];
      a.s += 1 / HZ;
      a.m += dm;
      a.pl += dpl;
      a.malas += mala;
      let b = BANDAS.length - 1;
      while (b > 0 && v < BANDAS[b]) b--;
      a.bandas[b] += dm;
      if (v >= HSR) a.hsr += dm;
      if (v >= VHSR) a.vhsr += dm;
      if (v >= SPRINT_28) a.m28 += dm;
      if (alta) {
        a.hmld += dm;
        if (v < HSR) a.expl += dm;
      }
      if (v5 > a.vmax) a.vmax = v5;
    }
    const mi = minutoDe(k);
    porMinuto[mi] ??= { m: 0, hsr: 0, con: 0, sin: 0, s: 0 };
    porMinuto[mi].m += dm;
    porMinuto[mi].s += 1 / HZ;
    if (v >= HSR) porMinuto[mi].hsr += dm;
    if (pos[k] === 1 && fase[k] === 2) porMinuto[mi].con += dm;
    if (pos[k] === 2 && fase[k] === 2) porMinuto[mi].sin += dm;
    if (k % HZ === 0 && fase[k] === 2 && pos[k]) {
      const p = k < tick(T0[2]) ? 1 : 2;
      const A = (p === 1 ? s1 : s2).A;
      /* Del metro GPS al campo de Opta (0-100, atacando hacia la derecha): la afín al revés. */
      const det = A.ax[0] * A.ay[1] - A.ax[1] * A.ay[0];
      const dx = g.x[j] - A.ax[2];
      const dy = g.y[j] - A.ay[2];
      const u = (A.ay[1] * dx - A.ax[1] * dy) / det;
      const w = (-A.ay[0] * dx + A.ax[0] * dy) / det;
      if (u >= -5 && u <= 105 && w >= -5 && w <= 105) {
        const cx = Math.min(HX - 1, Math.max(0, Math.floor((u / 100) * HX)));
        const cy = Math.min(HY - 1, Math.max(0, Math.floor((w / 100) * HY)));
        (pos[k] === 1 ? huella.conBalon : huella.sinBalon)[cy * HX + cx] += 1;
      }
    }
    /* Esfuerzos: se cuentan una vez, en el momento en que empiezan; SPR ≥ 0,5 s, aceleración y frenada ≥ 0,4 s. */
    sprint.paso(v, dm, ms);
    esfAI.paso(v, dm, ms);
    if (g.a[j] >= ACC) {
      if (++enAcc === 1) accMom = ms;
      if (enAcc === ACC_MIN) for (const n of accMom) acum[n].acc++;
    } else enAcc = 0;
    if (g.a[j] <= DEC) {
      if (++enDec === 1) decMom = ms;
      if (enDec === ACC_MIN) for (const n of decMom) acum[n].dec++;
    } else enDec = 0;
  }
  sprint.cierra();
  esfAI.cierra();
  /* Picos: la ventana de 1 y de 5 minutos con más metros (y más metros AI), dentro de cada parte. */
  const pico = (arr, seg) => {
    const w = seg * HZ;
    if (arr.length < w) return null;
    let suma = 0;
    let max = 0;
    for (let i = 0; i < arr.length; i++) {
      suma += arr[i];
      if (i >= w) suma -= arr[i - w];
      if (i >= w - 1 && suma > max) max = suma;
    }
    return Math.round((max / (seg / 60)) * 10) / 10;
  };
  const mejorDe = (a, b) => (a == null ? b : b == null ? a : Math.max(a, b));
  /*
  | Dónde cae su minuto más exigente (03/12/2026, jueces): el minuto de partido
  | en que empieza la ventana de 1′ con más metros y qué hacía el equipo en ella.
  */
  const dondePico = () => {
    let mejor = null;
    for (const sp of [1, 2]) {
      const { m, k } = serie[sp];
      const w = 60 * HZ;
      if (m.length < w) continue;
      let suma = 0;
      for (let i = 0; i < m.length; i++) {
        suma += m[i];
        if (i >= w) suma -= m[i - w];
        if (i >= w - 1 && (!mejor || suma > mejor.suma)) mejor = { suma, desde: k[i - w + 1], hasta: k[i] };
      }
    }
    if (!mejor) return null;
    let con = 0;
    let sin = 0;
    let parado = 0;
    for (let kk = mejor.desde; kk <= mejor.hasta; kk++) {
      if (fase[kk] !== 2) parado++;
      else if (pos[kk] === 1) con++;
      else if (pos[kk] === 2) sin++;
    }
    const [parte, minuto] = parteMinuto(minutoDe(mejor.desde));
    const tot = con + sin + parado || 1;
    return { parte, minuto, con: Math.round((con / tot) * 100), sin: Math.round((sin / tot) * 100), parado: Math.round((parado / tot) * 100) };
  };
  const picos = {
    m1: mejorDe(pico(serie[1].m, 60), pico(serie[2].m, 60)),
    m5: mejorDe(pico(serie[1].m, 300), pico(serie[2].m, 300)),
    ai1: mejorDe(pico(serie[1].ai, 60), pico(serie[2].ai, 60)),
    ai5: mejorDe(pico(serie[1].ai, 300), pico(serie[2].ai, 300)),
    /* Peor escenario de 3′ y de carga alta (03/12/2026, el experto de fútbol: para dar a una tarea su intensidad objetivo). */
    m3: mejorDe(pico(serie[1].m, 180), pico(serie[2].m, 180)),
    ai3: mejorDe(pico(serie[1].ai, 180), pico(serie[2].ai, 180)),
    hm1: mejorDe(pico(serie[1].hm, 60), pico(serie[2].hm, 60)),
    hm3: mejorDe(pico(serie[1].hm, 180), pico(serie[2].hm, 180)),
    hm5: mejorDe(pico(serie[1].hm, 300), pico(serie[2].hm, 300)),
    donde: dondePico(),
  };
  const porMin = (x, s) => (s ? Math.round((x / (s / 60)) * 10) / 10 : 0);
  const redondea = (a) => ({
    min: Math.round((a.s / 60) * 10) / 10,
    m: Math.round(a.m),
    mMin: porMin(a.m, a.s),
    bandas: a.bandas.map(Math.round),
    hsr: Math.round(a.hsr),
    hsrMin: porMin(a.hsr, a.s),
    vhsr: Math.round(a.vhsr),
    m28: Math.round(a.m28),
    hmld: Math.round(a.hmld),
    hmldMin: porMin(a.hmld, a.s),
    expl: Math.round(a.expl),
    explMin: porMin(a.expl, a.s),
    sprintM: Math.round(a.sprintM),
    sprints: a.sprints,
    esfAI: a.esfAI,
    acc: a.acc,
    dec: a.dec,
    pl: Math.round(a.pl),
    plMin: a.s ? Math.round((a.pl / (a.s / 60)) * 100) / 100 : 0,
    vmax: Math.round(a.vmax * 10) / 10,
    calidad: a.s ? Math.round((1 - a.malas / (a.s * HZ)) * 1000) / 10 : null,
  });
  res.push({
    nombre: visible(g.opta.jugador),
    gps: g.nombre,
    playerId: id,
    jugo: true,
    puesto: g.opta.puesto,
    dorsal: g.opta.dorsal,
    minOpta: Number(g.opta.Min),
    gpsCorte: cortes.get(id) ?? null,
    accionesConBalon: accionesCon.get(id),
    momentos: Object.fromEntries(Object.entries(acum).map(([k, a]) => [k, redondea(a)])),
    porMinuto: Object.entries(porMinuto).map(([mi, x]) => [...parteMinuto(mi), Math.round(x.m), Math.round(x.hsr), Math.round(x.con), Math.round(x.sin), Math.round(x.s)]),
    curvas: curvasDe(g, ventana),
    picos,
    huella,
  });
}

/*
| Comprobaciones por jugador (nada sale como fiable sin pasarlas):
|   · señal: ≥ 90 % de muestras con HDOP ≤ 2 y ≥ 6 satélites;
|   · dentro: el GPS le pone dentro del campo (con 3 m de margen) ≥ 95 % del
|     tiempo en juego que se le cuenta (si no, los cambios o el reloj fallan).
*/
const SENAL_MIN = 90;
for (const r of res.filter((x) => x.jugo)) {
  const g = porId.get(r.playerId);
  const [a, b] = enCampo.get(r.playerId);
  let n = 0;
  let dentro = 0;
  for (let k = Math.max(0, tick(a)); k <= Math.min(N - 1, tick(b)); k += HZ) {
    if (fase[k] !== 2) continue;
    const j = muestra(g, t0Linea + k / HZ);
    if (j < 0) continue;
    const A = (k < tick(T0[2]) ? s1 : s2).A;
    const det = A.ax[0] * A.ay[1] - A.ax[1] * A.ay[0];
    const dx = g.x[j] - A.ax[2];
    const dy = g.y[j] - A.ay[2];
    const u = (A.ay[1] * dx - A.ax[1] * dy) / det;
    const w = (-A.ay[0] * dx + A.ax[0] * dy) / det;
    n++;
    if (u >= -3 && u <= 103 && w >= -4 && w <= 104) dentro++;
  }
  r.dentroPct = n ? Math.round((dentro / n) * 1000) / 10 : 0;
  const seVa = pruebas.jugadoresFuera.find((x) => x.playerId === r.playerId);
  r.huecosS = g.faltaS;
  r.picosImposibles = g.picos;
  /*
  | La señal, con el balón en juego (13/12/2026, J16: Hugo de Llanos perdió señal
  | en el suelo, lesionado y con el juego parado; eso no ensucia sus cifras).
  */
  const senal = r.momentos.enJuego?.calidad ?? r.momentos.total.calidad;
  r.senalJuego = senal;
  r.fiable = senal >= SENAL_MIN && r.dentroPct >= 95 && !seVa && g.faltaS <= 30;
  r.motivo = r.fiable
    ? null
    : senal < SENAL_MIN
      ? `señal GPS mala (${senal} % buena con el balón en juego)`
      : seVa
        ? `su posición no cuadra con sus acciones de Opta (${seVa.err} m)`
        : g.faltaS > 30
          ? `faltan ${g.faltaS} s de datos`
          : `el GPS no le sitúa en el campo (${r.dentroPct} % dentro)`;
  if (sinRegistro.has(r.playerId)) {
    r.fiable = false;
    r.motivo = `su GPS no grabó lo que jugó (${sinRegistro.get(r.playerId).jugado}′)`;
  }
}
for (const r of res.filter((x) => x.jugo)) {
  const t = r.momentos.total;
  console.log(`  ${r.fiable ? "OK " : "NO "} ${r.nombre.padEnd(16)} dentro del campo ${r.dentroPct} %${r.motivo ? ` · ${r.motivo}` : ""}`);
  console.log(
    `  ${r.nombre.padEnd(16)} ${String(t.min).padStart(5)}' (Opta ${r.minOpta}') · ${t.m} m · ${t.mMin} m/min · HSR ${t.hsr} m · ${t.sprints} sprints · ${t.acc}/${t.dec} acel/fren · vmax ${t.vmax} · con balón ${r.momentos.conBalon.mMin} · sin balón ${r.momentos.sinBalon.mMin} m/min · él con balón ${r.momentos.yoConBalon.min}' · señal ${t.calidad} %`,
  );
}

/*
| PRUEBA DE SENSIBILIDAD (revisión del experto de datos): las posesiones de Hudl
| corridas -2 s y +2 s. Si «sin balón corremos más que con balón» cambia mucho,
| la conclusión depende del reloj y no se puede afirmar.
*/
function brecha(despl) {
  let mCon = 0;
  let sCon = 0;
  let mSin = 0;
  let sSin = 0;
  for (const r of res.filter((x) => x.jugo && x.fiable && x.puesto !== "Goalkeeper")) {
    const g = porId.get(r.playerId);
    const [a, b] = enCampo.get(r.playerId);
    for (let k = Math.max(1, tick(a)); k <= Math.min(N - 1, tick(b)); k++) {
      const kk = k + despl;
      if (kk < 0 || kk >= N || fase[kk] !== 2) continue;
      const j = muestra(g, t0Linea + k / HZ);
      if (j < 1) continue;
      const dm = pasoM(g, j);
      if (pos[kk] === 1) {
        mCon += dm;
        sCon++;
      } else if (pos[kk] === 2) {
        mSin += dm;
        sSin++;
      }
    }
  }
  const con = mCon / (sCon / HZ / 60);
  const sin = mSin / (sSin / HZ / 60);
  return { con: Math.round(con * 10) / 10, sin: Math.round(sin * 10) / 10, brecha: Math.round(((sin - con) / con) * 1000) / 10 };
}
const sensibilidad = { menos2: brecha(-2 * HZ), cero: brecha(0), mas2: brecha(2 * HZ) };

/*
| CONTROLES DEL PARTIDO (03/12/2026, auditoría): lo que se comprueba fuera del
| ajuste antes de escribir nada. Los «bloquea» paran el motor; los «avisa» se
| guardan y se enseñan en «Cómo se calcula».
|   a) odómetro frente a la velocidad integrada, por jugador (±3 %): bloquea al jugador;
|   b) metros por 90′ dentro de lo humano (7 a 14 km, jugadores de campo con 45′+): avisa;
|   c) robos y pérdidas de Hudl con una acción de Opta del nuevo dueño en ±5 s: avisa (< 60 % bloquea);
|   d) Opta↔Hudl contra el azar (arriba, apartado 4): bloquea;
|   e) jugadas en las que Opta contradice la fase de Hudl: se marcan «dudosas»;
|   f) «sin balón corremos más»: diferencia de cada jugador con su intervalo (bootstrap).
*/
const controles = {};
{
  const filas = [];
  for (const r of res.filter((x) => x.jugo)) {
    const g = porId.get(r.playerId);
    const [a, b] = enCampo.get(r.playerId);
    let odo = 0;
    let integ = 0;
    for (let k = Math.max(1, tick(a)); k <= Math.min(N - 1, tick(b)); k++) {
      if (!fase[k]) continue;
      const j = muestra(g, t0Linea + k / HZ);
      if (j < 1) continue;
      const dt = g.s[j] - g.s[j - 1];
      if (!(dt > 0 && dt <= 0.15)) continue;
      odo += Math.max(0, g.odo[j] - g.odo[j - 1]);
      integ += (Math.min(g.v[j], V_IMPOSIBLE) / 3.6) * dt;
    }
    const dif = integ ? Math.round(((odo - integ) / integ) * 1000) / 10 : 0;
    filas.push({ playerId: r.playerId, nombre: r.nombre, dif });
    /* El portero anda casi todo el partido: a paso lento el ruido de posición pesa más; su tolerancia, 5 %. */
    if (r.fiable && Math.abs(dif) > (r.puesto === "Goalkeeper" ? 5 : 3)) {
      r.fiable = false;
      r.motivo = `el odómetro no cuadra con su velocidad (${dif > 0 ? "+" : ""}${dif} %)`;
    }
  }
  controles.odometro = { tolerancia: 3, peor: filas.reduce((m, x) => (Math.abs(x.dif) > Math.abs(m) ? x.dif : m), 0), jugadores: filas };
  /* El resumen de Catapult, si viene: su distancia frente a la nuestra (el tramo puede no ser igual: avisa, no bloquea). */
  if (resumenesCatapult.length) {
    const partes = (l) => l.match(/("([^"]|"")*"|[^,;]*)([,;]|$)/g).map((x) => x.replace(/[,;]$/, "").replace(/^"|"$/g, "").trim());
    const filasCat = [];
    for (const rc of resumenesCatapult) {
      const cols = partes(rc.lineas[0]);
      const iN = cols.findIndex((c) => /^(player name|athlete|player)$/i.test(c));
      const iD = cols.findIndex((c) => /^total distance/i.test(c));
      const iP = cols.findIndex((c) => /^period/i.test(c));
      for (const l of rc.lineas.slice(1)) {
        if (!l.trim()) continue;
        const f = partes(l);
        if (iP >= 0 && f[iP] && !/session|total|partido|match|game/i.test(f[iP])) continue;
        const d = Number(String(f[iD]).replace(",", "."));
        if (f[iN] && d > 0) filasCat.push({ nombre: f[iN], m: d });
      }
    }
    const cruces = [];
    for (const fc of filasCat) {
      const n = llano(fc.nombre);
      const r = res.find((x) => x.jugo && [x.gps, x.nombre].some((t) => llano(t) === n)) ?? res.find((x) => x.jugo && [x.gps, x.nombre].some((t) => llano(t).split(" ").filter((w) => w.length >= 4).some((w) => n.split(" ").includes(w))));
      if (!r) continue;
      const nuestra = filas.find((x) => x.playerId === r.playerId);
      const odoTotal = (() => {
        const g = porId.get(r.playerId);
        let m = 0;
        for (let j = 1; j < g.n; j++) m += pasoM(g, j);
        return m;
      })();
      cruces.push({ nombre: r.nombre, catapult: Math.round(fc.m), nuestra: Math.round(odoTotal), dif: Math.round(((odoTotal - fc.m) / fc.m) * 1000) / 10, enPartido: Math.round(r.momentos.total.m), odometro: nuestra?.dif ?? null });
    }
    controles.catapult = { n: cruces.length, peor: cruces.reduce((m, x) => (Math.abs(x.dif) > Math.abs(m) ? x.dif : m), 0), jugadores: cruces };
    console.log(`Resumen de Catapult: ${cruces.length} jugadores cruzados · diferencia máxima ${controles.catapult.peor} % (todo el fichero frente a su total)`);
  }
  /*
  | El Excel por partes de los preparadores (16/12/2026, catapult-partes.py → JSON,
  | --catapult): su distancia oficial EN EL CAMPO frente a la nuestra en el partido,
  | jugador a jugador por su id de Catapult. Sustituye al cruce de arriba (que era todo
  | el fichero) y deja las cifras oficiales de cada uno en el informe (catapultOficial).
  */
  if (CATAPULT_PARTIDO) {
    const cruces = [];
    for (const r of res.filter((x) => x.jugo)) {
      const g = porId.get(r.playerId);
      const of = CATAPULT_PARTIDO.jugadores[g?.idCatapult]?.total;
      if (!of?.dist || !(of.min > 0)) continue;
      cruces.push({ nombre: r.nombre, catapult: Math.round(of.dist), nuestra: Math.round(r.momentos.total.m), dif: Math.round(((r.momentos.total.m - of.dist) / of.dist) * 1000) / 10, minCatapult: Math.round(of.min * 10) / 10, minNuestros: r.momentos.total.min, fiable: r.fiable !== false });
    }
    const cuentan = cruces.filter((x) => x.fiable);
    controles.catapult = { n: cuentan.length, oficial: true, peor: cuentan.reduce((m, x) => (Math.abs(x.dif) > Math.abs(m) ? x.dif : m), 0), mediana: Math.round(mediana(cuentan.map((x) => Math.abs(x.dif))) * 10) / 10, jugadores: cruces };
    console.log(`Excel de Catapult: ${cuentan.length} jugadores fiables cruzados · diferencia mediana ${controles.catapult.mediana} %, la mayor ${controles.catapult.peor} % (distancia en el campo)`);
  }
  controles.rango = {
    fuera: res
      .filter((r) => r.jugo && r.fiable && r.puesto !== "Goalkeeper" && r.momentos.total.min >= 45)
      .map((r) => ({ nombre: r.nombre, por90: Math.round((r.momentos.total.m / r.momentos.total.min) * 90) }))
      .filter((x) => x.por90 < 7000 || x.por90 > 14000),
  };
  /* c) Cada robo o pérdida de Hudl, con una acción con balón de Opta del nuevo dueño entre 2 s antes y 5 s después. */
  const DEL_DUENO = new Set([...CON_BALON, "BallRecovery", "Interception", "Tackle", "Clearance"]);
  let conOpta = 0;
  for (const c of cambiosDueno) {
    const t = t0Linea + c.k / HZ;
    const nuevoNuestro = c.a === "robo";
    if (eventos.some((ev) => DEL_DUENO.has(ev.tipo) && (ev.teamId === CASTILLA) === nuevoNuestro && Math.abs(horaDeOpta(ev.parte, ev.segundo) - (t + 1.5)) <= 3.5)) conOpta++;
  }
  /* Sin Hudl, los cambios de dueño ya salen de Opta: la prueba se guarda marcada «sinHudl» y no bloquea. */
  controles.cambiosOpta = { n: cambiosDueno.length, conOpta, pct: cambiosDueno.length ? Math.round((conOpta / cambiosDueno.length) * 100) : null, ...(SIN_HUDL ? { sinHudl: true } : {}) };
  console.log(`Controles: odómetro ±${Math.abs(controles.odometro.peor)} % en el peor · ${controles.rango.fuera.length} jugadores fuera de 7-14 km/90′ · ${controles.cambiosOpta.pct} % de robos y pérdidas ${SIN_HUDL ? "(de Opta, sin Hudl: no cuenta)" : "de Hudl"} con acción de Opta del nuevo dueño`);
  if (!SIN_HUDL && controles.cambiosOpta.pct != null && controles.cambiosOpta.pct < 60) fin(3, `sólo el ${controles.cambiosOpta.pct} % de los robos y pérdidas de Hudl tienen una acción de Opta que lo confirme; no se calcula nada`);
  /* f) La diferencia sin balón − con balón de cada jugador, y su intervalo del 90 % por remuestreo (semilla fija: sale siempre igual). */
  const difs = res
    .filter((r) => r.jugo && r.fiable && r.puesto !== "Goalkeeper" && r.momentos.conBalon.min >= 5 && r.momentos.sinBalon.min >= 5)
    .map((r) => ((r.momentos.sinBalon.mMin - r.momentos.conBalon.mMin) / r.momentos.conBalon.mMin) * 100);
  let semilla = 12345;
  const azar = () => ((semilla = (semilla * 1103515245 + 12345) % 2147483648) / 2147483648);
  const medianas = [];
  for (let b = 0; b < 2000 && difs.length >= 3; b++) medianas.push(mediana(Array.from({ length: difs.length }, () => difs[Math.floor(azar() * difs.length)])));
  medianas.sort((a, b) => a - b);
  controles.brecha = difs.length >= 3
    ? { n: difs.length, mediana: Math.round(mediana(difs) * 10) / 10, ic90: [Math.round(medianas[100] * 10) / 10, Math.round(medianas[1899] * 10) / 10], aFavor: difs.filter((x) => x > 0).length }
    : { n: difs.length, mediana: null, ic90: null, aFavor: difs.filter((x) => x > 0).length };
  console.log(`Sin balón frente a con balón, jugador a jugador: mediana ${controles.brecha.mediana} % (IC 90 % ${controles.brecha.ic90?.join(" a ")}) · ${controles.brecha.aFavor} de ${controles.brecha.n} corren más sin balón`);
}
console.log(`Sensibilidad (${SIN_HUDL ? "posesiones de Opta" : "Hudl"} −2 s / 0 / +2 s): sin balón frente a con balón ${sensibilidad.menos2.brecha} % / ${sensibilidad.cero.brecha} % / ${sensibilidad.mas2.brecha} %`);

/* La línea de tiempo del equipo, por minuto: segundos con balón, sin balón y parado (para el gráfico colectivo). */
const lineaEquipo = {};
for (let k = 0; k < N; k++) {
  if (!fase[k]) continue;
  const mi = minutoDe(k);
  lineaEquipo[mi] ??= [0, 0, 0];
  lineaEquipo[mi][fase[k] === 2 ? (pos[k] === 1 ? 0 : pos[k] === 2 ? 1 : 2) : 2] += 1 / HZ;
}

const equiposOpta = tabla(directo.equipos);
const rival = equiposOpta.find((e) => e.teamId !== CASTILLA);
/* La jornada: --jornada (al-dia la saca del orden del calendario de Opta) o el nombre de la carpeta. */
const jornada = Number(arg("jornada")) || Number(path.basename(CARPETA).match(/^J\s*(\d+)/i)?.[1]) || null;
if (cuadreMinutos) controles.minutosCatapult = { tolerancia: 3, peor: cuadreMinutos[0]?.dif ?? 0, jugadores: cuadreMinutos };
const informe = {
  partido: PARTIDO,
  carpeta: path.basename(CARPETA),
  jornada,
  fecha: String(directo.fecha ?? "").slice(0, 10),
  rival: rival?.equipo ?? RIV,
  rivalId: rival?.teamId ?? null,
  campo: equiposOpta.find((e) => e.teamId === CASTILLA)?.campo ?? null,
  goles: { nuestros: equiposOpta.find((e) => e.teamId === CASTILLA)?.Goal ?? null, suyos: rival?.Goal ?? null },
  hecho: new Date().toISOString(),
  version: 2,
  /* momentos: de dónde salen balón en juego, posesiones y ABP ("hudl" o, mientras Hudl no tenga el partido, "opta"). */
  fuentes: { gps: DE_PREPARADORES ? "Catapult, 10 Hz de los preparadores físicos (con campo/banquillo)" : "Catapult OpenField, 10 Hz", opta: `opta:directo:${PARTIDO}`, hudl: SIN_HUDL ? "pendiente" : "timeline-hudl.json", momentos: FUENTE_MOMENTOS },
  momentosDe: FUENTE_MOMENTOS,
  relojes: {
    gpsOpta: [s1, s2].map(({ A: _A, ...r }) => ({ ...r, hora: new Date(ref0 + r.t0 * 1000).toISOString() })),
    optaHudl: desfaseHudl,
    pruebas: { ...pruebas, coherenciaPosesion: coherencia, sinHudl: SIN_HUDL, sensibilidad, anchoS: [s1.anchoS, s2.anchoS] },
  },
  reglas: { bandas: BANDAS, hsr: HSR, vhsr: VHSR, sprint: SPRINT, sprint28: SPRINT_28, acc: ACC, dec: DEC, transicion: TRANSICION, sprintMinS: SPRINT_MIN / HZ, accMinS: ACC_MIN / HZ, potenciaAlta: POT_ALTA },
  momentos: MOMENTOS,
  controles,
  /* Las cifras oficiales de Catapult de cada uno (Excel de los preparadores), por id de Opta: total del partido y estado de cada parte. */
  ...(CATAPULT_PARTIDO
    ? {
        catapultOficial: Object.fromEntries(
          gps
            .map((g) => [g.opta.playerId, CATAPULT_PARTIDO.jugadores[g.idCatapult]])
            .filter(([, j]) => j?.total?.min > 0)
            .map(([id, j]) => [id, { ...j.total, estados: j.estados, posicion: j.posicion }]),
        ),
      }
    : {}),
  equipo: {
    enJuegoMin: Math.round((enJuegoTicks / HZ / 60) * 10) / 10,
    sinDuenoPct: Math.round((sinDueno / enJuegoTicks) * 100),
    robosEnJuego: robos,
    fases: Object.fromEntries(Object.entries(fasesTicks).map(([k, t]) => [k, Math.round((t / HZ / 60) * 10) / 10])),
    perdidasEnJuego: perdidas,
    linea: Object.entries(lineaEquipo).map(([mi, x]) => [...parteMinuto(mi), ...x.map((s) => Math.round(s))]),
    cambios: cambios.map((c) => ({ parte: c.parte, minuto: Math.floor((c.segundo - BASE[c.parte]) / 60) + BASE[c.parte] / 60, sale: porId.get(c.jugadorId)?.opta.jugador ?? jugadoresOpta.find((x) => x.playerId === c.jugadorId)?.jugador ?? "", entra: porId.get(c.entraId)?.opta.jugador ?? jugadoresOpta.find((x) => x.playerId === c.entraId)?.jugador ?? "" })),
  },
  jugadores: res,
};

/* ------------------------------------------------------------------ */
/*  9. LAS SECUENCIAS, UNA A UNA (03/12/2026)                           */
/* ------------------------------------------------------------------ */
/*
| Petición del analista: «todo lo condicional en varios campogramas, todas las
| secuencias o faseadas, cada una con su vídeo de Opta». Definido con los
| expertos (fútbol, datos y comunicación):
|   · Secuencia = un tramo seguido de balón en juego con la misma fase (ataque
|     organizado, transición tras robar, ABP a favor, defensa organizada,
|     transición tras perder, ABP en contra). Mínimo 4 s (3 s las transiciones,
|     que ya exigen una posesión de 3 s o más).
|   · Posiciones de los nuestros con GPS fiable a 2 Hz en el campo de Opta
|     (0-100, atacando a la derecha), codificadas en 4 letras por muestra.
|   · Carreras HSR/sprint como vectores (calculadas a 10 Hz, no se pierde el pico).
|   · Balón: los eventos de Opta del tramo (los del rival, girados a nuestro campo).
|   · Desenlace en una lista cerrada, por prioridad.
|   · Vídeo: el segundo de Opta del arranque (2 s antes), para VideoOpta.
| Del rival no hay GPS: no se pinta ni se adivina.
*/
const FASE_SEQ = ["", "ataqueOrg", "transOf", "abpOf", "defensaOrg", "transDef", "abpDef"];
const faseDe = (k) => {
  if (fase[k] !== 2) return 0;
  if (abp[k] === 1) return 3;
  if (abp[k] === 2) return 6;
  if (trans[k] === 1) return 2;
  if (trans[k] === 2) return 5;
  if (pos[k] === 1) return 1;
  if (pos[k] === 2) return 4;
  return 0;
};
const ALFA = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
/* Un punto (x, y de -10 a 114,75) en 3 letras, a 0,25 de campo (≈25 cm; el GPS se equivoca 4,6 m). */
const cod = (x, y) => {
  const q = (c) => Math.max(0, Math.min(499, Math.round((c + 10) * 4)));
  const n = q(x) * 500 + q(y);
  return ALFA[(n >> 12) & 63] + ALFA[(n >> 6) & 63] + ALFA[n & 63];
};
const decod = (t) => {
  const n = ALFA.indexOf(t[0]) * 4096 + ALFA.indexOf(t[1]) * 64 + ALFA.indexOf(t[2]);
  return [Math.floor(n / 500) / 4 - 10, (n % 500) / 4 - 10];
};
const alCampo = (g, j, parte) => {
  const A = (parte === 1 ? s1 : s2).A;
  const det = A.ax[0] * A.ay[1] - A.ax[1] * A.ay[0];
  const dx = g.x[j] - A.ax[2];
  const dy = g.y[j] - A.ay[2];
  return [(A.ay[1] * dx - A.ax[1] * dy) / det, (-A.ay[0] * dx + A.ax[0] * dy) / det];
};
const fiables = res.filter((r) => r.jugo && r.fiable).map((r) => ({ r, g: porId.get(r.playerId), v: enCampo.get(r.playerId) }));
/* Cada jugador con una clave corta (j0, j1…): el documento pesa la mitad. */
const clave = new Map(fiables.map(({ r }, k) => [r.playerId, `j${k}`]));
const puestoDe = new Map(fiables.map(({ r }) => [clave.get(r.playerId), r.puesto]));
const parteDeTick = (k) => (k < tick(T0[2]) ? 1 : 2);
const optaDe = (parte, t) => Math.round(t - T0[parte] + BASE[parte]);
const TIRO = new Set(["AttemptSaved", "Miss", "Post", "Goal"]);
const LARGO = (s1.largo + s2.largo) / 2;
const ANCHO = (s1.ancho + s2.ancho) / 2;
const tramosSeq = [];
for (let k = 0; k < N; ) {
  const f = faseDe(k);
  let e = k;
  while (e + 1 < N && faseDe(e + 1) === f) e++;
  const dura = (e - k + 1) / HZ;
  if (f && dura >= (f === 2 || f === 5 ? 3 : 4)) tramosSeq.push({ f, a: k, b: e, dura });
  k = e + 1;
}
const secuencias = [];
/* Cada evento de Opta va a UNA sola jugada (la primera que lo contiene): un gol no puede salir en dos. */
const usados = new Set();
const SOLO_BALON = new Set([...CON_BALON, "Goal", "AttemptSaved", "Miss", "Post"]);
for (const [i, sq] of tramosSeq.entries()) {
  const parte = parteDeTick(sq.a);
  const ta = t0Linea + sq.a / HZ;
  const tb = t0Linea + sq.b / HZ;
  const nuestra = sq.f <= 3;
  /* El balón: eventos de Opta del tramo, con su x/y en nuestro campo. */
  const evs = [];
  for (let q = 0; q < eventos.length; q++) {
    const ev = eventos[q];
    if (usados.has(q) || ev.parte !== parte || ev.x == null) continue;
    const h = horaDeOpta(ev.parte, ev.segundo) + 0.5; /* Opta da el segundo entero: el centro de ese segundo */
    if (h >= ta && h < tb + 0.1) {
      evs.push(ev);
      usados.add(q);
    }
  }
  const balon = evs.map((ev) => {
    const nos = ev.teamId === CASTILLA;
    return [Math.round((horaDeOpta(ev.parte, ev.segundo) - ta) * 10) / 10, Math.round(nos ? ev.x : 100 - ev.x), Math.round(nos ? ev.y : 100 - ev.y), ev.tipo, nos ? 1 : 2, nos ? (clave.get(ev.jugadorId) ?? "") : ""];
  });
  /* El desenlace, en lista cerrada y por prioridad. */
  /* Para el desenlace, sólo acciones con el balón (un despeje o una entrada nuestra no es «llegar al área»). */
  const nuestros = evs.filter((ev) => ev.teamId === CASTILLA && SOLO_BALON.has(ev.tipo));
  const suyos = evs.filter((ev) => ev.teamId !== CASTILLA && SOLO_BALON.has(ev.tipo));
  const enArea = (ev) => ev.x >= 83 && ev.y >= 21 && ev.y <= 79;
  const kSig = Math.min(N - 1, sq.b + 1);
  const siguiente = faseDe(kSig);
  const seParo = fase[kSig] !== 2;
  const sigueSuya = siguiente >= 4;
  const sigueNuestra = siguiente >= 1 && siguiente <= 3;
  let desenlace;
  if (nuestra) {
    if (nuestros.some((ev) => ev.tipo === "Goal")) desenlace = "gol";
    else if (nuestros.some((ev) => TIRO.has(ev.tipo))) desenlace = "remate";
    else if (nuestros.some(enArea)) desenlace = "area";
    else if (nuestros.some((ev) => ev.x >= 67)) desenlace = "ultimoTercio";
    else if (sigueSuya) desenlace = "perdida";
    else if (seParo) desenlace = "parado";
    else desenlace = "sigue";
  } else {
    if (suyos.some((ev) => ev.tipo === "Goal")) desenlace = "golContra";
    else if (suyos.some((ev) => TIRO.has(ev.tipo))) desenlace = "remateContra";
    else if (suyos.some(enArea)) desenlace = "areaContra";
    else if (sigueNuestra) desenlace = "robo";
    else if (seParo) desenlace = "parado";
    else desenlace = "sigue";
  }
  /* Los jugadores: posiciones a 2 Hz, carga y carreras rápidas. */
  const pasos = Math.floor(sq.dura * 2) + 1;
  const pos2 = {};
  const carga = {};
  const carreras = [];
  for (const { r, g, v } of fiables) {
    if (!v || ta < v[0] || tb > v[1] + 1) continue;
    let txt = "";
    let vistas = 0;
    for (let n = 0; n < pasos; n++) {
      const j = muestra(g, ta + n / 2);
      if (j < 0 || !g.lat[j]) {
        txt += "~~~";
        continue;
      }
      const [u, w] = alCampo(g, j, parte);
      txt += cod(u, w);
      vistas++;
    }
    if (vistas < pasos * 0.8) continue;
    const cj = clave.get(r.playerId);
    pos2[cj] = txt;
    let m = 0, hsr = 0, hmld = 0, vmax = 0, sprints = 0;
    let corre = null;
    const cierra = (j) => {
      if (corre && corre.n >= HZ) {
        const [u1, w1] = alCampo(g, j, parte);
        carreras.push([cj, Math.round(corre.u * 10) / 10, Math.round(corre.w * 10) / 10, Math.round(u1 * 10) / 10, Math.round(w1 * 10) / 10, Math.round(corre.vmax * 10) / 10, Math.round((corre.t - ta) * 10) / 10, corre.nSprint >= HZ ? 1 : 0]);
        if (corre.nSprint >= HZ) sprints++;
      }
      corre = null;
    };
    let jPrev = -1;
    for (let k = sq.a; k <= sq.b; k++) {
      const j = muestra(g, t0Linea + k / HZ);
      if (j < 1) continue;
      jPrev = j;
      if (g.v[j] > V_IMPOSIBLE) continue;
      const vv = g.v[j];
      const dm = pasoM(g, j);
      m += dm;
      if (vv > HSR) hsr += dm;
      if (potencia(vv, g.a[j]) > POT_ALTA) hmld += dm;
      const v5 = vSuave(g, j);
      if (v5 > vmax) vmax = v5;
      if (vv > HSR) {
        if (!corre) {
          const [u0, w0] = alCampo(g, j, parte);
          corre = { u: u0, w: w0, n: 0, nSprint: 0, vmax: 0, t: t0Linea + k / HZ };
        }
        corre.n++;
        if (vv >= SPRINT) corre.nSprint++;
        if (v5 > corre.vmax) corre.vmax = v5;
      } else if (corre) cierra(j);
    }
    if (corre && jPrev > 0) cierra(jPrev);
    carga[cj] = [Math.round(m), Math.round(hsr), Math.round(hmld), Math.round(vmax * 10) / 10, sprints];
  }
  const ids = Object.keys(carga);
  if (!ids.length) continue;
  /* Dudosa: con 2 o más acciones con balón, el 70 % o más son del equipo que NO tiene la posesión según Hudl. */
  const delDueno = nuestra ? nuestros.length : suyos.length;
  const delOtro = nuestra ? suyos.length : nuestros.length;
  const dudosa = delDueno + delOtro >= 2 && delOtro / (delDueno + delOtro) >= 0.7;
  /*
  | El vídeo: ProVision abre el evento de ESE segundo (±1 s) con 8 s antes y 8 después.
  | Se ata al evento real de Opta más cercano al punto que deja ver la jugada entera.
  */
  const ideal = optaDe(parte, ta) + Math.min(6, Math.max(1, sq.dura - 7));
  const ancla = evs.slice().sort((x, y) => Math.abs(x.segundo - ideal) - Math.abs(y.segundo - ideal))[0];
  /* El bloque (jugadores de campo) al empezar y al acabar, en metros. */
  const bloqueEn = (n) => {
    const ps = ids
      .filter((id) => puestoDe.get(id) !== "Goalkeeper")
      .map((id) => pos2[id].slice(n * 3, n * 3 + 3))
      .filter((c) => c.length === 3 && !c.includes("~"))
      .map(decod);
    if (ps.length < 7) return null;
    const xs = ps.map((q) => q[0]).sort((a, b) => a - b);
    const ys = ps.map((q) => q[1]).sort((a, b) => a - b);
    return {
      /* Línea defensiva = la media de los 4 más retrasados; largo y ancho sin el más extremo de cada lado. */
      altura: Math.round((xs.slice(0, 4).reduce((a, b) => a + b, 0) / 4 / 100) * LARGO),
      longitud: Math.round(((xs[xs.length - 2] - xs[1]) / 100) * LARGO),
      anchura: Math.round(((ys[ys.length - 2] - ys[1]) / 100) * ANCHO),
    };
  };
  const de = ids.filter((id) => puestoDe.get(id) !== "Goalkeeper");
  const tot = (c) => de.reduce((acc, id) => acc + carga[id][c], 0);
  const minJug = (sq.dura / 60) * Math.max(1, de.length);
  const masExigido = de.slice().sort((a, b) => carga[b][2] - carga[a][2])[0];
  secuencias.push({
    i,
    fase: FASE_SEQ[sq.f],
    parte,
    minuto: Math.floor(optaDe(parte, ta) / 60),
    seg: optaDe(parte, ta),
    video: ancla ? ancla.segundo : Math.max(BASE[parte] + 1, ideal),
    videoExacto: Boolean(ancla),
    dudosa,
    dura: Math.round(sq.dura * 10) / 10,
    desenlace,
    equipo: {
      mMin: Math.round(tot(0) / minJug),
      hsr: tot(1),
      hmld: tot(2),
      hmldMin: Math.round((tot(2) / minJug) * 10) / 10,
      sprints: tot(4),
      masExigido: masExigido ?? null,
    },
    bloque: [bloqueEn(0), bloqueEn(pasos - 1)],
    pos: pos2,
    carga,
    carreras,
    balon,
  });
}
controles.secuencias = { n: secuencias.length, dudosas: secuencias.filter((x) => x.dudosa).length, videoExacto: secuencias.filter((x) => x.videoExacto).length };
console.log(`Jugadas: ${controles.secuencias.dudosas} de ${controles.secuencias.n} dudosas (Opta contradice a Hudl) · ${controles.secuencias.videoExacto} con el vídeo atado a un evento de Opta`);
const nombresSeq = Object.fromEntries(fiables.map(({ r }) => [clave.get(r.playerId), { id: r.playerId, nombre: r.nombre, dorsal: r.dorsal ?? null, puesto: r.puesto ?? null }]));
const docSecuencias = { partido: PARTIDO, momentos: FUENTE_MOMENTOS, fecha: informe.fecha, rival: informe.rival, hecho: informe.hecho, version: 1, codigo: "3 letras por punto: n = x4*500 + y4 en base 64 (ALFA), x4 = (x+10)*4; ~~~ sin dato", campo: { largo: Math.round(LARGO), ancho: Math.round(ANCHO) }, hz: 2, jugadores: nombresSeq, secuencias };
console.log(`Secuencias: ${secuencias.length} (${Object.entries(secuencias.reduce((a, x) => ((a[x.fase] = (a[x.fase] ?? 0) + 1), a), {})).map(([k, v]) => `${k} ${v}`).join(" · ")}) · ${Math.round(JSON.stringify(docSecuencias).length / 1024)} KB`);
/* ------------------------------------------------------------------ */
/*  10. LAS ACCIONES: RUPTURAS, DESMARQUES, PRESIÓN Y REPLIEGUES         */
/* ------------------------------------------------------------------ */
/*
| Petición del analista (03/12/2026): «cuántas rupturas, en qué momentos y a qué
| velocidad; los mejores en presión tras pérdida, los mejores repliegues, los que
| más se desmarcan… apoyado en Opta y Catapult». Definido con los expertos:
|   · Carrera = 1 s o más seguido por encima de 21 km/h (la misma regla del HSR),
|     con el balón en juego. Sale del GPS a 10 Hz.
|   · El balón = las acciones de Opta (al segundo), con el pase llevado a su punto
|     final; entre dos acciones a ≤ 6 s se interpola. Sin balón a ≤ 2 s, la carrera
|     no se clasifica por el balón (no se adivina).
|   · Con balón nuestro (Hudl) y él sin el balón (Opta):
|       ruptura      = hacia delante ≥ 8 m, más de frente que de lado, acaba en campo
|                      rival y por delante del balón (ataque al espacio);
|       apoyo        = se acerca al balón ≥ 5 m (para ofrecerse);
|       lateral      = más de lado que de frente, ≥ 6 m (abrir, arrastrar);
|       se suma      = hacia delante ≥ 8 m por detrás del balón (incorporación).
|     Con él con el balón: conducción.
|   · Con balón suyo: repliegue = hacia nuestra portería ≥ 8 m, más de frente que de
|     lado; presión = se acerca al balón ≥ 5 m y acaba a ≤ 10 m de él.
|   · Desenlace con Opta: recibe (pase bueno a él), le buscan (pase de un compañero
|     que acaba a ≤ 10 m de donde termina, o a él), remata, llega al área; el
|     repliegue acaba por detrás del balón; la presión acaba en robo nuestro.
|   · Presión tras pérdida, pérdida a pérdida: los que estaban a ≤ 25 m del balón,
|     si cierran ≥ 3 m y llegan a ≤ 8 m en 5 s (o cierran 5 m a alta intensidad),
|     su tiempo de reacción y si recuperamos en 8 s.
*/
const ACC_COD = { ruptura: "R", apoyo: "A", lateral: "L", suma: "S", conduccion: "C", repliegue: "P", presion: "Q", otra: "O" };
const MXU = LARGO / 100;
const MYU = ANCHO / 100;
const metrosEntre = (a, b) => Math.hypot((a[0] - b[0]) * MXU, (a[1] - b[1]) * MYU);
/* La pista del balón: cada acción de Opta en nuestro campo; el pase, también en su punto final. */
const pistaBalon = [];
for (let q = 0; q < eventos.length; q++) {
  const ev = eventos[q];
  if (ev.x == null) continue;
  const nos = ev.teamId === CASTILLA;
  const t = horaDeOpta(ev.parte, ev.segundo) + 0.5;
  pistaBalon.push({ t, parte: ev.parte, x: nos ? ev.x : 100 - ev.x, y: nos ? ev.y : 100 - ev.y });
  if (ev.tipo === "Pass" && ev.finX != null) {
    const sig = eventos.slice(q + 1).find((e2) => e2.x != null);
    const tSig = sig && sig.parte === ev.parte ? horaDeOpta(sig.parte, sig.segundo) + 0.5 : t + 3;
    pistaBalon.push({ t: Math.min(t + 1.2, Math.max(t + 0.3, tSig - 0.1)), parte: ev.parte, x: nos ? ev.finX : 100 - ev.finX, y: nos ? ev.finY : 100 - ev.finY });
  }
}
pistaBalon.sort((a, b) => a.t - b.t);
const balonEn = (t) => {
  /* El primer punto posterior a t (revisión 04/12: la búsqueda no llegaba nunca al último ni al primero). */
  const n = pistaBalon.length;
  if (!n) return null;
  let lo = 0;
  let hi = n;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (pistaBalon[m].t <= t) lo = m + 1;
    else hi = m;
  }
  const a = lo > 0 ? pistaBalon[lo - 1] : null;
  const b = lo < n ? pistaBalon[lo] : null;
  if (a && b && a.parte === b.parte && b.t - a.t <= 6) {
    const f = (t - a.t) / Math.max(0.01, b.t - a.t);
    return [a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f];
  }
  if (a && t - a.t <= 2) return [a.x, a.y];
  if (b && b.t - t <= 2) return [b.x, b.y];
  return null;
};
const idxRes = new Map(res.map((r, i) => [r.playerId, i]));
const eventosT = eventos.map((ev) => ({ ev, t: horaDeOpta(ev.parte, ev.segundo) + 0.5 }));
const eventosEntre = (a, b) => eventosT.filter((x) => x.t >= a && x.t <= b).map((x) => x.ev);
const RECUPERA = new Set(["BallRecovery", "Interception", "Tackle"]);
const anclaVideo = (parte, tGps) => {
  const ideal = optaDe(parte, tGps);
  let mejor = null;
  for (const ev of eventos) {
    if (ev.parte !== parte) continue;
    const d = Math.abs(ev.segundo - ideal);
    if (!mejor || d < mejor.d) mejor = { d, s: ev.segundo };
  }
  return mejor && mejor.d <= 4 ? [mejor.s, 1] : [Math.max(BASE[parte] + 1, ideal), 0];
};
const acciones = [];
let carrerasTot = 0;
let carrerasConBalon = 0;
for (const { r, g, v } of fiables) {
  if (r.puesto === "Goalkeeper" || !v) continue;
  const ji = idxRes.get(r.playerId);
  const balonMio = balonDe.get(r.playerId);
  let corre = null;
  const cierra = () => {
    const c = corre;
    corre = null;
    if (!c || c.n < HZ) return;
    const parte = parteDeTick(c.kA);
    if (parteDeTick(c.kB) !== parte) return;
    const jA = muestra(g, t0Linea + c.kA / HZ);
    const jB = muestra(g, t0Linea + c.kB / HZ);
    if (jA < 0 || jB < 0) return;
    carrerasTot++;
    const p0 = alCampo(g, jA, parte);
    const p1 = alCampo(g, jB, parte);
    const tA = t0Linea + c.kA / HZ;
    const tB = t0Linea + c.kB / HZ;
    const bA = balonEn(tA);
    const bB = balonEn(tB);
    if (bA && bB) carrerasConBalon++;
    const dx = (p1[0] - p0[0]) * MXU;
    const dy = (p1[1] - p0[1]) * MYU;
    const nuestra = c.nos > c.suya && c.nos >= c.n * 0.6;
    const suya = c.suya > c.nos && c.suya >= c.n * 0.6;
    const cierraBalon = bA && bB ? metrosEntre(p0, bA) - metrosEntre(p1, bB) : null;
    let tipo = "otra";
    let bits = 0;
    const evs = eventosEntre(tA - 0.5, tB + 3);
    if (nuestra) {
      /*
      | 07/12/2026 (el analista: «raro que Carvajal no tenga rupturas en la segunda
      | parte»): su carrera del 62′ (de medio campo al área, 47 m a 31,2 km/h,
      | recibe y remata) salía «conducción» porque llevaba el balón más del 30 %
      | del tiempo. Si la carrera EMPIEZA sin balón hacia delante y recibe un pase
      | ya lanzado (tras 1 s y un tercio del recorrido), es una ruptura que acaba
      | conduciendo; conducción, sólo si el balón ya era suyo al arrancar.
      */
      const recibeEnCarrera = evs.some((ev) => ev.tipo === "Pass" && ev.ok && ev.receptorId === r.playerId);
      const antesDelBalon = c.primerConmigo ?? c.n;
      /*
      | 07/12/2026, tarde (el analista: «hay acciones que tipificas como conducción
      | —la de Carvajal que coge un pico alto de velocidad— y para mí es una
      | ruptura»): en el Majadahonda, Carvajal 47′ y 59′ (27 km/h hacia delante,
      | recibe un pase buscado) seguían siendo conducción porque el balón se le
      | asigna desde que sale el pase hacia él. Ahora: si en la carrera hacia
      | delante RECIBE un pase, es ruptura aunque acabe con el balón; conducción
      | sólo si ya lo llevaba (sin pase de por medio).
      */
      void antesDelBalon;
      if (c.conmigo >= c.n * 0.3 && !(recibeEnCarrera && dx >= 8 && dx >= Math.abs(dy) && p1[0] >= 50)) tipo = "conduccion";
      else if (c.conmigo >= c.n * 0.3) tipo = "ruptura";
      else if (dx >= 8 && dx >= Math.abs(dy) && p1[0] >= 50 && bB && p1[0] >= bB[0] + 2) tipo = "ruptura";
      else if (cierraBalon != null && cierraBalon >= 5 && dx < 3) tipo = "apoyo";
      else if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) >= 6) tipo = "lateral";
      else if (dx >= 8 && dx >= Math.abs(dy)) tipo = "suma";
      if (evs.some((ev) => ev.tipo === "Pass" && ev.ok && ev.receptorId === r.playerId)) bits |= 1;
      if (evs.some((ev) => ev.teamId === CASTILLA && ev.jugadorId !== r.playerId && (ev.tipo === "Pass" || ev.tipo === "OffsidePass") && (ev.receptorId === r.playerId || (ev.finX != null && metrosEntre([ev.finX, ev.finY], p1) <= 10)))) bits |= 2;
      if (evs.some((ev) => ev.jugadorId === r.playerId && TIRO.has(ev.tipo))) bits |= 4;
      if (p1[0] >= 83 && p1[1] >= 21 && p1[1] <= 79) bits |= 8;
      if (evs.some((ev) => ev.tipo === "OffsidePass" && ev.teamId === CASTILLA && ev.finX != null && metrosEntre([ev.finX, ev.finY], p1) <= 10)) bits |= 128;
    } else if (suya) {
      if (dx <= -8 && -dx >= Math.abs(dy)) {
        tipo = "repliegue";
        if (bB && p1[0] < bB[0]) bits |= 16;
      } else if (cierraBalon != null && cierraBalon >= 5 && bB && metrosEntre(p1, bB) <= 10) tipo = "presion";
      if (evs.some((ev) => ev.jugadorId === r.playerId && RECUPERA.has(ev.tipo))) bits |= 32;
      const kFin = Math.min(N - 1, c.kB + 5 * HZ);
      for (let k = c.kB; k <= kFin; k++) if (pos[k] === 1 && fase[k] === 2) { bits |= 64; break; }
    }
    if (tipo === "otra") return;
    const [vid, exacto] = anclaVideo(parte, tA + 1);
    acciones.push([
      ACC_COD[tipo],
      ji,
      parte,
      optaDe(parte, tA),
      Math.round(p0[0] * 10) / 10,
      Math.round(p0[1] * 10) / 10,
      Math.round(p1[0] * 10) / 10,
      Math.round(p1[1] * 10) / 10,
      Math.round(c.vmax * 10) / 10,
      Math.round(c.m),
      c.nSprint >= HZ ? 1 : 0,
      faseDe(c.kA),
      bits,
      vid,
      exacto,
      Math.round(((c.kB - c.kA + 1) / HZ) * 10) / 10,
    ]);
  };
  for (let k = Math.max(1, tick(v[0])); k <= Math.min(N - 1, tick(v[1])); k++) {
    const j = fase[k] === 2 ? muestra(g, t0Linea + k / HZ) : -1;
    const vv = j >= 1 && g.v[j] <= V_IMPOSIBLE ? g.v[j] : 0;
    if (vv > HSR) {
      corre ??= { kA: k, kB: k, n: 0, nSprint: 0, vmax: 0, m: 0, nos: 0, suya: 0, conmigo: 0, primerConmigo: null };
      corre.kB = k;
      corre.n++;
      if (vv >= SPRINT) corre.nSprint++;
      const v5 = vSuave(g, j);
      if (v5 > corre.vmax) corre.vmax = v5;
      corre.m += pasoM(g, j);
      if (pos[k] === 1) corre.nos++;
      else if (pos[k] === 2) corre.suya++;
      if (balonMio?.[k]) {
        if (corre.primerConmigo == null) corre.primerConmigo = corre.n - 1;
        corre.conmigo++;
      }
    } else if (corre) cierra();
  }
  cierra();
}
/* Presión tras pérdida, pérdida a pérdida. */
const presionTP = [];
const porJugadorTP = new Map();
for (const c of cambiosDueno.filter((x) => x.a === "perdida")) {
  const t = t0Linea + c.k / HZ;
  const parte = parteDeTick(c.k);
  const b0 = balonEn(t);
  if (!b0) continue;
  /* ¿Recuperamos en 8 s? El primer tick con balón nuestro sostenido 2 s. */
  let recup = null;
  for (let s = 0; s <= 8 * HZ && c.k + s < N; s++) {
    const k = c.k + s;
    if (fase[k] !== 2) break;
    if (pos[k] === 1) {
      let dura = 0;
      while (k + dura < N && pos[k + dura] === 1 && dura < 2 * HZ) dura++;
      if (dura >= 2 * HZ) {
        recup = Math.round((s / HZ) * 10) / 10;
        break;
      }
    }
  }
  const quien = [];
  for (const { r, g, v } of fiables) {
    if (r.puesto === "Goalkeeper" || !v || t < v[0] || t > v[1]) continue;
    const j0 = muestra(g, t);
    if (j0 < 0) continue;
    const p0 = alCampo(g, j0, parte);
    const d0 = metrosEntre(p0, b0);
    if (d0 > 25) continue;
    let dMin = d0;
    let vPico = 0;
    /* Llega: segundos hasta estar a ≤ 8 m del balón (0 si ya lo estaba). Cierra3: metros que cierra en los 3 primeros segundos. */
    let llega = d0 <= 8 ? 0 : null;
    let d3 = d0;
    for (let s = 1; s <= 5 * HZ; s++) {
      const k = c.k + s;
      if (k >= N || fase[k] !== 2) break;
      const j = muestra(g, t0Linea + k / HZ);
      if (j < 0) continue;
      const bb = balonEn(t0Linea + k / HZ);
      if (!bb) continue;
      const d = metrosEntre(alCampo(g, j, parte), bb);
      if (d < dMin) dMin = d;
      const vv = g.v[j] <= V_IMPOSIBLE ? vSuave(g, j) : 0;
      if (vv > vPico) vPico = vv;
      if (llega == null && d <= 8) llega = Math.round((s / HZ) * 10) / 10;
      if (s <= 3 * HZ) d3 = Math.min(d3, d);
    }
    const cierraM = d0 - dMin;
    const presiona = (cierraM >= 3 && dMin <= 8) || (cierraM >= 5 && vPico >= HSR);
    const recEl = eventosEntre(t - 0.5, t + 8).some((ev) => ev.jugadorId === r.playerId && RECUPERA.has(ev.tipo));
    const ji = idxRes.get(r.playerId);
    const acc = porJugadorTP.get(ji) ?? { cerca: 0, presiona: 0, llegadas: [], cierres: [], recupera: 0, recuperaEl: 0, vPico: 0 };
    acc.cerca++;
    if (presiona) {
      acc.presiona++;
      if (llega != null && d0 > 8) acc.llegadas.push(llega);
      acc.cierres.push(d0 - d3);
      if (recup != null) acc.recupera++;
      quien.push(ji);
    }
    if (recEl) acc.recuperaEl++;
    if (vPico > acc.vPico) acc.vPico = vPico;
    porJugadorTP.set(ji, acc);
  }
  const [vid, exacto] = anclaVideo(parte, t + 1);
  presionTP.push([parte, optaDe(parte, t), Math.round(b0[0]), Math.round(b0[1]), recup, quien, vid, exacto]);
}
const tpJugadores = Object.fromEntries(
  [...porJugadorTP.entries()].map(([ji, a]) => [ji, { cerca: a.cerca, presiona: a.presiona, llega: a.llegadas.length ? Math.round(mediana(a.llegadas) * 10) / 10 : null, cierra3: a.cierres.length ? Math.round(mediana(a.cierres) * 10) / 10 : null, recupera: a.recupera, recuperaEl: a.recuperaEl, vPico: Math.round(a.vPico * 10) / 10 }]),
);
const cuentaAcc = (cod) => acciones.filter((x) => x[0] === cod).length;
controles.acciones = {
  carreras: carrerasTot,
  conBalonPct: carrerasTot ? Math.round((carrerasConBalon / carrerasTot) * 100) : null,
  clasificadas: acciones.length,
  perdidasConBalon: presionTP.length,
  perdidas: cambiosDueno.filter((x) => x.a === "perdida").length,
};
informe.acciones = {
  version: 1,
  orden: ["tipo", "jugador", "parte", "seg", "x0", "y0", "x1", "y1", "vmax", "metros", "sprint", "fase", "bits", "video", "videoExacto", "dura"],
  bits: { recibe: 1, buscada: 2, remata: 4, area: 8, porDetras: 16, recuperaEl: 32, recuperamos: 64, fueraDeJuego: 128 },
  lista: acciones,
  presionTrasPerdida: { perdidas: presionTP, jugadores: tpJugadores },
};
console.log(
  `Acciones: ${carrerasTot} carreras a alta intensidad (${controles.acciones.conBalonPct} % con el balón de Opta al lado) · rupturas ${cuentaAcc("R")} · apoyos ${cuentaAcc("A")} · laterales ${cuentaAcc("L")} · se suma ${cuentaAcc("S")} · conducciones ${cuentaAcc("C")} · repliegues ${cuentaAcc("P")} · presiones ${cuentaAcc("Q")} · presión tras pérdida en ${presionTP.length} pérdidas (${presionTP.filter((x) => x[4] != null).length} recuperadas en 8 s)`,
);
/* ------------------------------------------------------------------ */
/*  10. RÉPLICA DEL PARTIDO Y GOLES (13/12/2026, Laboratorio)           */
/* ------------------------------------------------------------------ */
/*
| Inspirado en «pitch-replay» y en el gol explicado de Astra (X, 12-13/12/2026).
| Sólo los nuestros con GPS fiable (del rival no hay posiciones: no se adivinan).
|   · condicional:replica:<partido>: el partido entero a 2 Hz, en el campo de Opta
|     (0-100, atacando a la derecha), con la fase de cada medio segundo y todos los
|     eventos de Opta con x/y (los del rival, girados a nuestro campo).
|   · condicional:goles:<partido>: los 20 s antes de cada gol (y 2 después) a 5 Hz,
|     con la velocidad de cada uno, para «Gol explicado».
| Se leen sólo al abrir esas pantallas del Laboratorio.
*/
const finOpta = { 1: optaDe(1, finParte[1]), 2: optaDe(2, finParte[2]) };
const posEnOpta = (g, v, parte, s, hz = 2) => {
  const t = T0[parte] + (s - BASE[parte]);
  if (!v || t < v[0] || t > v[1]) return null;
  const j = muestra(g, t);
  if (j < 0 || !g.lat[j]) return null;
  return { j, uw: alCampo(g, j, parte), hz };
};
const docReplica = { partido: PARTIDO, fecha: informe.fecha, rival: informe.rival, hecho: informe.hecho, version: 1, hz: 2, codigo: docSecuencias.codigo, campo: docSecuencias.campo, jugadores: nombresSeq, partes: {}, pos: {}, fase: {}, balon: [] };
for (const parte of [1, 2]) {
  const ini = BASE[parte];
  const fin = finOpta[parte];
  const pasos = Math.max(0, Math.floor((fin - ini) * 2) + 1);
  docReplica.partes[parte] = { ini, fin, pasos };
  let f = "";
  for (let n = 0; n < pasos; n++) {
    const k = tick(T0[parte] + n / 2);
    f += k >= 0 && k < N ? String(faseDe(k)) : "0";
  }
  docReplica.fase[parte] = f;
  for (const { r, g, v } of fiables) {
    const cj = clave.get(r.playerId);
    let txt = "";
    let vistos = 0;
    for (let n = 0; n < pasos; n++) {
      const q = posEnOpta(g, v, parte, ini + n / 2);
      if (!q) {
        txt += "~~~";
        continue;
      }
      vistos++;
      txt += cod(q.uw[0], q.uw[1]);
    }
    if (vistos) (docReplica.pos[cj] ??= {})[parte] = txt;
  }
}
for (const ev of eventos) {
  if (ev.x == null || ev.y == null) continue;
  const nos = ev.teamId === CASTILLA;
  docReplica.balon.push([ev.parte, Math.round(ev.segundo * 10) / 10, Math.round(nos ? ev.x : 100 - ev.x), Math.round(nos ? ev.y : 100 - ev.y), ev.tipo, nos ? 1 : 2, nos ? (clave.get(ev.jugadorId) ?? "") : ""]);
}
const nombreOpta = new Map(tabla(directo.jugadores ?? null).map((j) => [String(j.playerId), visible(String(j.jugador ?? ""))]));
/* 25/12/2026: el penalti marcado llega como «PenaltyGoal» y se quedaba fuera de Gol explicado (J5, J6 y J17). */
const golesOpta = eventos.filter((e) => e.tipo === "Goal" || e.tipo === "PenaltyGoal" || e.tipo === "OwnGoal" || e.tipo === "GolPropia");
const docGoles = { partido: PARTIDO, fecha: informe.fecha, rival: informe.rival, hecho: informe.hecho, version: 1, hz: 5, codigo: docSecuencias.codigo, campo: docSecuencias.campo, jugadores: nombresSeq, goles: [] };
for (const ev of golesOpta) {
  const propia = ev.tipo === "OwnGoal" || ev.tipo === "GolPropia";
  const aFavor = (ev.teamId === CASTILLA) !== propia;
  const ini = Math.max(BASE[ev.parte], ev.segundo - 20);
  const fin = Math.min(finOpta[ev.parte] + 3, ev.segundo + 2);
  const pasos = Math.floor((fin - ini) * 5) + 1;
  const pos = {};
  const vel = {};
  for (const { r, g, v } of fiables) {
    const cj = clave.get(r.playerId);
    let txt = "";
    const vs = [];
    let vistos = 0;
    for (let n = 0; n < pasos; n++) {
      const q = posEnOpta(g, v, ev.parte, ini + n / 5, 5);
      if (!q) {
        txt += "~~~";
        vs.push(null);
        continue;
      }
      vistos++;
      txt += cod(q.uw[0], q.uw[1]);
      vs.push(Math.round(vSuave(g, q.j) * 10) / 10);
    }
    if (vistos) {
      pos[cj] = txt;
      vel[cj] = vs;
    }
  }
  const balon = eventos
    .filter((e) => e.parte === ev.parte && e.segundo >= ini - 0.5 && e.segundo <= fin && e.x != null && e.y != null)
    .map((e) => {
      const nos = e.teamId === CASTILLA;
      const gx = (v) => (v == null ? null : Math.round(nos ? v : 100 - v));
      /* [t, x, y, tipo, lado, clave nuestra o nombre suyo, fin x, fin y, xG, nombre] */
      return [Math.round((e.segundo - ini) * 10) / 10, gx(e.x), gx(e.y), e.tipo, nos ? 1 : 2, nos ? (clave.get(e.jugadorId) ?? "") : (nombreOpta.get(String(e.jugadorId)) ?? ""), gx(e.finX), gx(e.finY), e.xG ?? null, nombreOpta.get(String(e.jugadorId)) ?? ""];
    });
  docGoles.goles.push({ parte: ev.parte, segundo: ev.segundo, minuto: Math.floor(ev.segundo / 60), aFavor, propia, autor: nombreOpta.get(String(ev.jugadorId)) ?? "", xG: ev.xG ?? null, ini, pasos, pos, vel, balon });
}
console.log(`Réplica: ${Object.keys(docReplica.pos).length} jugadores, ${docReplica.partes[1].pasos + docReplica.partes[2].pasos} instantes, ${docReplica.balon.length} eventos · ${Math.round(JSON.stringify(docReplica).length / 1024)} KB · goles: ${docGoles.goles.length} (${Math.round(JSON.stringify(docGoles).length / 1024)} KB)`);
if (SALIDA) fs.writeFileSync(SALIDA.replace(/\.json$/i, "") + "-replica.json", JSON.stringify(docReplica));
if (SALIDA) fs.writeFileSync(SALIDA.replace(/\.json$/i, "") + "-goles.json", JSON.stringify(docGoles));
if (SALIDA) fs.writeFileSync(SALIDA.replace(/\.json$/i, "") + "-secuencias.json", JSON.stringify(docSecuencias));
if (SALIDA) fs.writeFileSync(SALIDA, JSON.stringify(informe));
if (VER) fin(0, `relojes cuadrados y ${res.filter((r) => r.jugo).length} jugadores calculados con momentos de ${SIN_HUDL ? "Opta (sin Hudl)" : "Hudl"} (en seco, sin guardar)`);
const { guardaDoc, leeDoc } = await import("../docs-base.mjs");
await guardaDoc(`condicional:partido:${PARTIDO}`, "condicional", informe);
await guardaDoc(`condicional:secuencias:${PARTIDO}`, "condicional", docSecuencias);
await guardaDoc(`condicional:replica:${PARTIDO}`, "condicional", docReplica);
await guardaDoc(`condicional:goles:${PARTIDO}`, "condicional", docGoles);
/* El índice de la sección: un partido por fila, el más reciente primero. */
/* Si la base falla al leer el índice, no se pisa con un solo partido (revisión, 03/12/2026): se para. */
let indiceLeido;
try {
  indiceLeido = await leeDoc("condicional:indice");
} catch (e) {
  fin(1, `partido guardado, pero no se ha podido leer el índice para añadirlo (${e?.message ?? e}); se reintenta en la próxima pasada`);
}
const indice = indiceLeido?.partidos ?? [];
/* El resumen de cada partido en el índice (03/12/2026): la pantalla compara este partido con la media de los demás sin bajarlos enteros. */
const deCampoFiables = res.filter((r) => r.jugo && r.fiable && r.puesto !== "Goalkeeper");
const sumaDe = (clave, campo) => deCampoFiables.reduce((s, r) => s + (r.momentos[clave][campo] ?? 0), 0);
const porMinEq = (clave, campo) => {
  const mins = sumaDe(clave, "min");
  return mins ? Math.round((sumaDe(clave, campo) / mins) * 10) / 10 : null;
};
const resumen = {
  mMin: porMinEq("total", "m"),
  hsrMin: porMinEq("total", "hsr"),
  hmldMin: porMinEq("total", "hmld"),
  conMin: porMinEq("conBalon", "m"),
  sinMin: porMinEq("sinBalon", "m"),
  transDefHmld: porMinEq("transDef", "hmld"),
  jugadores: Object.fromEntries(
    res
      .filter((r) => r.jugo && r.fiable)
      .map((r) => {
        /* Las acciones de la temporada (03/12/2026): se suman jornada a jornada en la pantalla. */
        const ji = idxRes.get(r.playerId);
        const mias = acciones.filter((x) => x[1] === ji);
        const de = (c) => mias.filter((x) => x[0] === c);
        const tp = tpJugadores[ji];
        const acc = {
          R: de("R").length,
          Rrec: de("R").filter((x) => x[12] & 1).length,
          A: de("A").length,
          L: de("L").length,
          S: de("S").length,
          C: de("C").length,
          P: de("P").length,
          Pdet: de("P").filter((x) => x[12] & 16).length,
          Q: de("Q").length,
          area: mias.filter((x) => x[12] & 8).length,
          vR: de("R").reduce((m, x) => Math.max(m, x[8]), 0),
          /* 04/12: el éxito y la punta de cada familia, para que «Temporada» mida lo mismo que «Partido». */
          Rok: de("R").filter((x) => x[12] & 3).length,
          Dok: mias.filter((x) => "RALS".includes(x[0]) && x[12] & 3).length,
          vD: mias.filter((x) => "RALS".includes(x[0])).reduce((m, x) => Math.max(m, x[8]), 0),
          Cok: de("C").filter((x) => x[12] & 12).length,
          vC: de("C").reduce((m, x) => Math.max(m, x[8]), 0),
          vP: de("P").reduce((m, x) => Math.max(m, x[8]), 0),
          areaN: mias.filter((x) => x[12] & 8 && "RALSC".includes(x[0])).length,
          areaOk: mias.filter((x) => x[12] & 8 && ("RALS".includes(x[0]) ? x[12] & 3 : x[0] === "C")).length,
          vA: mias.filter((x) => x[12] & 8 && "RALSC".includes(x[0])).reduce((m, x) => Math.max(m, x[8]), 0),
          tpCerca: tp?.cerca ?? 0,
          tpPresiona: tp?.presiona ?? 0,
          tpRecupera: tp?.recupera ?? 0,
        };
        return [r.playerId, { nombre: r.nombre, min: r.momentos.total.min, m: r.momentos.total.m, mMin: r.momentos.total.mMin, hsr: r.momentos.total.hsr, hmld: r.momentos.total.hmld, sprints: r.momentos.total.sprints, vmax: r.momentos.total.vmax, acc }];
      }),
  ),
};
/* Comparar partidos (16/12/2026): el resumen compacto de la jornada, con la misma función que la pantalla. */
const { resumenComparativa, contextoOpta } = require("../../lib/condicional-partidos.ts");
let comparativa = null;
try {
  comparativa = resumenComparativa(informe, contextoOpta(equiposOpta.find((e) => e.teamId === CASTILLA), equiposOpta.find((e) => e.teamId !== CASTILLA)));
} catch (e) {
  console.log(`  (sin resumen para comparar partidos: ${e?.message ?? e})`);
}
const fila = { partido: PARTIDO, jornada, carpeta: informe.carpeta, momentos: FUENTE_MOMENTOS, fecha: informe.fecha, rival: informe.rival, rivalId: informe.rivalId, campo: informe.campo, goles: informe.goles, jugadores: res.filter((r) => r.jugo && r.fiable).length, hecho: informe.hecho, resumen, ...(comparativa ? { comparativa } : {}) };
const partidos = [fila, ...indice.filter((p) => p.partido !== PARTIDO)].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
await guardaDoc("condicional:indice", "condicional", { partidos });
fin(0, `${res.filter((r) => r.jugo).length} jugadores con el GPS repartido por momentos (momentos de ${SIN_HUDL ? "Opta, pendiente de Hudl" : "Hudl"}); guardado condicional:partido:${PARTIDO}`);
