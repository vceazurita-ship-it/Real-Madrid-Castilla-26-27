/**
 * LOS CLIPS DE NUESTROS JUGADORES, PARTIDO A PARTIDO, DE OPTA (26/11/2026).
 *
 * Petición del analista: «saca todos los clips de Cestero, Sergio, Rober y el
 * que juegue de 10 (el último partido fue Pol) de cada partido que vayamos
 * jugando… que se pueda ir pasando de clip y se puedan descargar todos o
 * algunos», con una carátula como la del coding «pero con sus estadísticas de
 * ese partido».
 *
 *   node scripts/opta-clips-castilla.mjs                    el último partido del Castilla en Opta
 *   node scripts/opta-clips-castilla.mjs --partido <gameId> uno en concreto
 *   node scripts/opta-clips-castilla.mjs --ver              dice qué haría, sin bajar nada
 *   node scripts/opta-clips-castilla.mjs --rehacer          vuelve a montar aunque ya esté
 *   node scripts/opta-clips-castilla.mjs --solo Cestero     sólo ese jugador (o varios: --solo "Cestero,Sergio,Roberto")
 *   node scripts/opta-clips-castilla.mjs --recompone        rehace el documento con lo que ya hay en B2 (sin cortar)
 *
 * 1. QUIÉNES. Los fijos (FIJOS: Cestero, Sergio Martínez, Roberto Martín) y
 *    «el que juegue de 10»: el del Castilla con más acciones como mediapunta
 *    (Position de Opta «Attacking Midfielder», el del centro) en ese partido.
 *    Sólo los que jugaron.
 * 2. CLIPS. TODAS sus acciones del evento a evento de ProVision (pases,
 *    regates, remates, duelos, entradas, recuperaciones, intercepciones,
 *    despejes, pérdidas). Las que van seguidas (≤ 6 s entre una y otra) van en
 *    el mismo clip: 8 s antes de la primera y 6 s después de la última
 *    (02/12/2026, el analista: «3 o 4 segundos por delante y por detrás más»;
 *    antes eran 4 y 3).
 *    Cada clip con su rótulo (jugador, qué hace, minuto) y su etiqueta
 *    (con balón · sin balón · pérdida) para filtrar en la página.
 * 3. CARÁTULA. La del club (lib/rivals/portada.ts, en Node con
 *    scripts/caratula-node.cjs): foto, puesto en ese partido y la franja con
 *    sus números del partido (opta:castilla-partidos).
 * 4. VÍDEO COMPLETO. Carátula (4 s) + todos los clips, sin recodificar.
 * 5. GUARDA. B2 en `privado/opta-castilla/<partido>/<jugador>/…` (sólo el
 *    administrador) y el documento `opta:clips-castilla` (vetado en /api/docs;
 *    se lee por /api/opta/clips-castilla). Se quedan los últimos
 *    PARTIDOS_GUARDADOS partidos: los de antes se borran de B2 y del documento.
 *
 * 6. EDITADO A MANO (29/11/2026). Cada clip deja su fotograma JPG en B2 (la
 *    imagen en la que el analista toca al jugador) y cada jugador, sus
 *    `candidatos` (balones que le llegan en el último tercio y no están en
 *    ningún clip) para «Pedir más clips». Un jugador con el vídeo editado a
 *    mano (`opta:clips-castilla-edicion`) NO se vuelve a cortar aquí: lo monta
 *    scripts/opta-clips-castilla-edicion.mjs con SU lista. La lupa automática,
 *    apagada por defecto («las lupas no señalan al jugador correcto»):
 *    --lupa-auto la enciende y --mide-lupa la compara con las marcas del analista.
 *
 * Termina con «RESUMEN: …». Códigos: 0 bien · 8 falta el Chrome de Opta o su
 * sesión · 1 fallo.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { baseConfigurada, guardaDoc, leeDocs } from "./docs-base.mjs";
import { abreChromeOpta, conectaOpta } from "./opta-ssql.mjs";
import { grupoDe } from "./opta-rasgos-jugador.mjs";
import { duracion, ESCALA, ffmpeg, fotograma, hayVision, INTERMEDIO, marcaYComprime, pideBrutos, rutaFoto, SALIDA, saltos } from "./clips-comun.mjs";

const require = createRequire(import.meta.url);
require("./cargador-ts.cjs");
const { entorno } = require("./supabase-local.cjs");
for (const [k, v] of Object.entries(entorno() ?? {})) if (!process.env[k]) process.env[k] = v;

const { PUESTO_OPTA } = require("../lib/opta.ts");
const E = require("../lib/clips-edicion.ts");
const b2 = require("./b2.cjs");
const { caratulaJpeg, fotoDeCasa } = require("./caratula-node.cjs");

const CLAVE = "opta:clips-castilla";
const CASTILLA = "3kibouup3gxwnnxp3vhz83af7";
/* Los fijos, por el nombre de Opta (sin tildes, en minúsculas). */
const FIJOS = ["cestero", "sergio martinez", "roberto martin"];
/* 02/12/2026 (el analista): 3 partidos, por el tope de 10 GB de Backblaze (~1 GB por partido antes de comprimir más). */
/* 09/12/2026 (el analista, espacio de B2): 2 partidos (antes 3). */
const PARTIDOS_GUARDADOS = 2;
const CARATULA_SEGUNDOS = 4;
/* 02/12/2026: 8 y 6 (eran 4 y 3) para ver la jugada entera. El tope sube lo mismo (16 → 23) para que las acciones se agrupen igual que antes. */
const ANTES = 8;
const DESPUES = 6;
const JUNTA = 6;
const TOPE_CLIP = 23;
/* Sube cuando cambia la forma de los clips: se rehacen en la próxima pasada. */
/*
| c3 (26/11/2026, el analista: «no siempre son los jugadores y se marca el que no es»):
| el desfase de Opta se lee en el reloj del marcador de CADA clip (c4: varía de clip a
| clip, de 3 a 10 s) y sólo se marca a quien lleva su camiseta.
*/
/* c5 (29/11/2026): sin lupa automática, con fotograma por clip y candidatos. */
const VERSION = "c5";
const LUPA_AUTO = process.argv.includes("--lupa-auto");
const MIDE_LUPA = process.argv.includes("--mide-lupa");
const MAX_CANDIDATOS = 10;

const arg = (n) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : null;
};
const PARTIDO = arg("partido");
const VER = process.argv.includes("--ver");
const REHACER = process.argv.includes("--rehacer");
/*
| MODO HUDL (02/12/2026, el analista: «certeza absoluta»). Cuando el vídeo de
| Opta no sirve (el Majadahonda vino de una cámara Veo sin marcador y descuadrado),
| los clips se cortan de NUESTRO vídeo de Hudl: HUDL_DIR=<carpeta de
| scripts/hudl-partido.mjs> (timeline-hudl.json + hls.json). El segundo de cada
| acción = inicio de su parte en el timeline («Periods») + segundo de Opta +
| desfase medido. El desfase se mide aquí mismo: cada acción de Opta de los
| nuestros contra la más cercana DEL MISMO JUGADOR etiquetada en Hudl. Si menos
| del 70 % cuadra a ±3 s de la mediana en alguna parte, no se corta nada.
*/
const HUDL_DIR = process.env.HUDL_DIR || "";
const SOLO = arg("solo");
const RECOMPONE = process.argv.includes("--recompone");

const llano = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

let TMP = null;
async function fin(codigo, texto) {
  if (TMP) fs.rmSync(TMP, { recursive: true, force: true });
  console.log(`RESUMEN: ${texto}`);
  process.exitCode = codigo;
  setTimeout(() => process.exit(codigo), 300);
  await new Promise(() => {});
}

if (!baseConfigurada()) await fin(1, "falta la base de datos (Supabase o DATOS_PG_URL)");
if (!VER && !b2.configurado()) await fin(1, "falta la llave de B2");

/* ------------------------------------------------------------------ */
/*  EL PARTIDO Y SUS NÚMEROS                                           */
/* ------------------------------------------------------------------ */

const docs = await leeDocs([CLAVE, E.CLAVE_EDICION_CASTILLA, "opta:partidos", "opta:jugadores", "opta:castilla-partidos"]);
const ediciones = E.normalizaDocEdicion(docs[E.CLAVE_EDICION_CASTILLA], "castilla").jugadores;
const tabla = (t) => (t?.cols ? t.filas.map((f) => Object.fromEntries(t.cols.map((c, i) => [c, f[i]]))) : []);
const jugadoresOpta = tabla(docs["opta:jugadores"]);

await abreChromeOpta();
const opta = await conectaOpta();
if (!opta) await fin(8, "no está abierto el Chrome de Opta del club (puerto 9335) con ProVision; se sigue en la próxima pasada");

/*
| Los partidos y los números, PREGUNTADOS A OPTA (26/11/2026): opta:partidos y
| opta:castilla-partidos se bajan los lunes, y el analista quiere los clips la
| noche del partido (o a las 6:00). Si la pregunta falla, los documentos.
*/
let S;
let partidosOpta = [];
let numerosOpta = [];
try {
  S = { sseas: [await opta.temporada()] };
  const SC = { ...S, spot: [CASTILLA] };
  partidosOpta = tabla(await opta.consulta(`SELECT game.gameId as partido, format("date","yyyy-MM-dd",game.gameDate) as fecha, teamId, opponent.game.fullName as rival, [Goal],[GA] FROM team 't' BY game LIMIT 200`, SC, "team t"))
    .filter((f) => String(f.teamId) === CASTILLA);
  numerosOpta = tabla(await opta.consulta(`SELECT game.gameId as partido, playerId, fullName as jugador, [Min],[PsAtt],[Pass%],[Chance],[Goal],[Ast],[Recovery],[Duel%],[PossLost],[Saves],[GAg],[LgBall],[LgBallCp] FROM player 'p' BY game LIMIT 3000`, SC, "player p"));
} catch (e) {
  if (e.sesion) {
    opta.cierra();
    await fin(8, "la sesión de Opta ha caducado: entra en ProVision en el Chrome de Opta del club");
  }
  console.log(`(Opta no da la lista de partidos: ${e.message}; tiro de los documentos del lunes)`);
}
const filasPartidos = tabla(docs["opta:partidos"]);
const deDocs = filasPartidos.filter((f) => String(f.teamId) === CASTILLA).map((f) => ({
  partido: String(f.partido), fecha: String(f.fecha).slice(0, 10), rival: String(filasPartidos.find((g) => g.partido === f.partido && String(g.teamId) !== CASTILLA)?.equipo ?? ""), Goal: f.Goal, GA: f.GA,
}));
const nuestros = (partidosOpta.length ? partidosOpta : deDocs).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
const fila = PARTIDO ? nuestros.find((f) => f.partido === PARTIDO) : nuestros[0];
if (!fila) await fin(1, PARTIDO ? `no encuentro el partido ${PARTIDO} del Castilla en Opta` : "no hay partidos del Castilla en Opta");

const partido = {
  partido: String(fila.partido),
  fecha: String(fila.fecha).slice(0, 10),
  rival: String(fila.rival ?? ""),
  /* Goles del Castilla - goles del rival. */
  marcador: `${Number(fila.Goal) || 0}-${Number(fila.GA) || 0}`,
};
const fechaCorta = partido.fecha.split("-").reverse().slice(0, 2).join("/");
console.log(`Castilla vs ${partido.rival} · ${partido.fecha} · ${partido.marcador}`);

const numeros = numerosOpta.length ? numerosOpta : tabla(docs["opta:castilla-partidos"]);
const numerosDe = new Map(numeros.filter((f) => f.partido === partido.partido).map((f) => [String(f.playerId), f]));
/* Los nuestros: los de la temporada y los que salen en los números del partido (un fichaje nuevo). */
const delCastilla = new Map(jugadoresOpta.filter((f) => String(f.teamId) === CASTILLA).map((f) => [String(f.playerId), f]));
for (const [id, f] of numerosDe) if (!delCastilla.has(id) && f.jugador) delCastilla.set(id, { playerId: id, jugador: f.jugador });

/* ------------------------------------------------------------------ */
/*  OPTA: SUS ACCIONES                                                 */
/* ------------------------------------------------------------------ */

const TIPOS = ["PASS", "TAKEON", "AERIAL", "TACKLE", "CHALLENGE", "BALLRECOVERY", "INTERCEPTION", "CLEARANCE", "GOAL", "ATTEMPTSAVED", "MISS", "POST", "DISPOSSESSED", "BALLTOUCH", "SAVE", "CLAIM", "PUNCH"];
let eventos;
try {
  S ??= { sseas: [await opta.temporada()] };
  const t = await opta.consulta(
    `SELECT game.gameId as partido, event.period as parte, event.gameClock as segundo, event.gameEventIndex AS idx, event.playType as tipo, event.primaryPlayerId AS jugadorId, event.receiverPlayerId AS receptorId, [EventX|EVENT],[PassEndX|EVENT],[PassEndY|EVENT],[PsCompleted|EVENT],[Chance|EVENT],[xPVAdded|EVENT],[Position|EVENT], event.q1 AS largo, event.q2 AS centro, event.q5 AS falta, event.q6 AS corner FROM team BY event WHERE game.gameId IN ('${partido.partido.replace(/[^a-z0-9]/gi, "")}') AND event.playType IN (${TIPOS.map((x) => `'${x}'`).join(",")}) ORDER BY event.gameEventIndex DEFAULT LIMIT 9000`,
    S,
    "team t",
  );
  const vistos = new Map();
  for (const f of tabla(t)) {
    if (!f.jugadorId || f.parte > 2 || !delCastilla.has(String(f.jugadorId))) continue;
    const e = {
      parte: Number(f.parte), segundo: Number(f.segundo), idx: Number(f.idx) || 0, tipo: String(f.tipo), jugadorId: String(f.jugadorId),
      x: Number(f["EventX|EVENT"]) || 0, finX: f["PassEndX|EVENT"] == null ? null : Number(f["PassEndX|EVENT"]),
      finY: f["PassEndY|EVENT"] == null ? null : Number(f["PassEndY|EVENT"]),
      receptorId: f.receptorId ? String(f.receptorId) : null, xPV: typeof f["xPVAdded|EVENT"] === "number" ? f["xPVAdded|EVENT"] : 0,
      ok: f["PsCompleted|EVENT"] === "Yes", ocasion: f["Chance|EVENT"] === "Yes", posicion: f["Position|EVENT"] ? String(f["Position|EVENT"]) : "",
      largo: f.largo === true, centro: f.centro === true, falta: f.falta === true, corner: f.corner === true,
    };
    const k = [e.idx, e.tipo, e.jugadorId].join("|");
    if (!vistos.has(k)) vistos.set(k, e);
  }
  eventos = [...vistos.values()].sort((a, b) => a.parte - b.parte || a.segundo - b.segundo || a.idx - b.idx);
} catch (e) {
  opta.cierra();
  await fin(e.sesion ? 8 : 1, e.sesion ? "la sesión de Opta ha caducado: entra en ProVision en el Chrome de Opta del club" : `Opta: ${e.message}`);
}
console.log(`${eventos.length} acciones del Castilla`);
/* La noche del partido Opta puede no tener aún el evento a evento: se vuelve a mirar a las 6:00. */
if (eventos.length < 150) {
  opta.cierra();
  await fin(0, `vs ${partido.rival} (${partido.fecha}): Opta aún no tiene el evento a evento (${eventos.length} acciones); se vuelve a mirar en la próxima pasada`);
}
/* --puestos: el puesto de cada uno en el partido (para comprobar quién hizo de 10). */
if (process.argv.includes("--puestos")) {
  const m = new Map();
  for (const e of eventos) {
    const k = `${delCastilla.get(e.jugadorId)?.jugador} · ${e.posicion}`;
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  for (const [k, n] of [...m].sort()) console.log(`  ${k}: ${n}`);
}

/* Su puesto en este partido: el más repetido en sus acciones. */
const puestoEn = new Map();
for (const e of eventos) {
  if (!e.posicion) continue;
  const m = puestoEn.get(e.jugadorId) ?? new Map();
  m.set(e.posicion, (m.get(e.posicion) ?? 0) + 1);
  puestoEn.set(e.jugadorId, m);
}
const puestoDe = (id) => [...(puestoEn.get(id) ?? new Map())].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";

/* Quiénes: los fijos y el 10 (el de más acciones como mediapunta del centro). */
const accionesComo = (id, grupo) => eventos.filter((e) => e.jugadorId === id && grupoDe(e.posicion) === grupo).length;
/*
| Opta no siempre lo llama mediapunta: el 20/11/2026 Pol hizo de 10 y Opta lo
| dio como «Centre Forward» (dos puntas). Sin mediapunta del centro, el 10 es,
| en cada parte, la punta más retrasada (menor X media) de las que coinciden.
*/
function diezDelPartido() {
  const mp = [...delCastilla.keys()].map((id) => ({ id, n: accionesComo(id, "MP") })).filter((x) => x.n >= 8).sort((a, b) => b.n - a.n)[0];
  if (mp) return [mp.id];
  const credito = new Map();
  for (const parte of [1, 2]) {
    const puntas = new Map();
    for (const e of eventos) {
      if (e.parte !== parte || grupoDe(e.posicion) !== "DC") continue;
      const p = puntas.get(e.jugadorId) ?? { n: 0, x: 0 };
      p.n++;
      p.x += e.x;
      puntas.set(e.jugadorId, p);
    }
    const lista = [...puntas].filter(([, p]) => p.n >= 5).map(([id, p]) => ({ id, n: p.n, x: p.x / p.n })).sort((a, b) => a.x - b.x);
    if (process.argv.includes("--puestos")) console.log(`  parte ${parte}: ${lista.map((p) => `${delCastilla.get(p.id)?.jugador} x=${p.x.toFixed(1)} (${p.n})`).join(" · ")}`);
    if (lista.length >= 2) credito.set(lista[0].id, (credito.get(lista[0].id) ?? 0) + lista[0].n);
  }
  /* Todos los que hicieron de 10 en alguna parte (el 20/11: Pol la primera, Ciria la segunda). */
  return [...credito].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}
const diez = new Set(arg("diez") ? [...delCastilla].filter(([, f]) => llano(f.jugador).includes(llano(arg("diez")))).map(([id]) => id) : diezDelPartido());
console.log(`El 10: ${[...diez].map((id) => delCastilla.get(id)?.jugador).join(" y ") || "nadie"}`);
const elegidos = [];
for (const [id, f] of delCastilla) {
  const nombre = String(f.jugador);
  const fijo = FIJOS.includes(llano(nombre));
  if (!fijo && !diez.has(id)) continue;
  if (SOLO && !SOLO.split(",").some((s) => s.trim() && llano(nombre).includes(llano(s)))) continue;
  if (!eventos.some((e) => e.jugadorId === id)) {
    console.log(`  · ${nombre}: no jugó`);
    continue;
  }
  elegidos.push({ id, nombre, diez: diez.has(id) && !fijo });
}
if (!elegidos.length) await fin(0, "ninguno de los elegidos jugó ese partido");

/* ------------------------------------------------------------------ */
/*  LOS CLIPS                                                          */
/* ------------------------------------------------------------------ */

const esPerdida = (e) => (e.tipo === "Pass" && !e.ok && !e.corner && !e.falta) || e.tipo === "Dispossessed" || (e.tipo === "TakeOn" && !e.ok) || (e.tipo === "BallTouch" && !e.ok);
const DEFENSIVAS = new Set(["Aerial", "Tackle", "Challenge", "BallRecovery", "Interception", "Clearance", "Save", "Claim", "Punch"]);

function etiqueta(e) {
  switch (e.tipo) {
    case "Pass":
      if (e.corner) return "Córner";
      if (e.falta) return "Falta sacada";
      if (e.centro) return e.ok ? "Centro" : "Centro fallado";
      if (!e.ok) return e.largo ? "Balón largo perdido" : "Pase fallado";
      if (e.ocasion) return "Pase de ocasión";
      if (e.finX != null && (e.finX - e.x >= 15 || (e.finX >= 83 && e.finX - e.x >= 8))) return e.largo ? "Balón largo que avanza" : "Pase que avanza";
      return e.largo ? "Balón largo" : "Pase";
    case "TakeOn": return e.ok ? "Regate" : "Regate fallido";
    case "Aerial": return e.ok ? "Duelo aéreo ganado" : "Duelo aéreo perdido";
    case "Tackle": return e.ok ? "Entrada ganada" : "Entrada";
    case "Challenge": return "Le superan";
    case "BallRecovery": return "Recuperación";
    case "Interception": return "Intercepción";
    case "Clearance": return "Despeje";
    case "Goal": return "Gol";
    case "AttemptSaved": return "Remate a puerta";
    case "Miss": return "Remate fuera";
    case "Post": return "Remate al palo";
    case "Dispossessed": return "Le roban";
    case "BallTouch": return "Mal control";
    case "Save": return "Parada";
    case "Claim": return "Blocaje";
    case "Punch": return "Despeje de puños";
    default: return e.tipo;
  }
}

/* Las acciones seguidas, en un clip; la etiqueta, la de lo más importante que pasa. */
const PESO = (e) => (e.tipo === "Goal" ? 9 : ["AttemptSaved", "Miss", "Post"].includes(e.tipo) ? 8 : e.ocasion ? 7 : esPerdida(e) ? 6 : e.tipo === "TakeOn" ? 5 : DEFENSIVAS.has(e.tipo) ? 4 : etiqueta(e) === "Pase" ? 1 : 3);
function clipsDe(id) {
  const suyas = eventos.filter((e) => e.jugadorId === id);
  const grupos = [];
  for (const e of suyas) {
    const g = grupos[grupos.length - 1];
    if (g && g[0].parte === e.parte && e.segundo - g[g.length - 1].segundo <= JUNTA && e.segundo - g[0].segundo <= TOPE_CLIP - ANTES - DESPUES) g.push(e);
    else grupos.push([e]);
  }
  return grupos.map((g) => {
    const orden = [...g].sort((a, b) => PESO(b) - PESO(a));
    const nombres = [...new Set(orden.map(etiqueta))];
    const cat = g.some(esPerdida) ? "perdida" : g.some((e) => !DEFENSIVAS.has(e.tipo)) ? (g.some((e) => DEFENSIVAS.has(e.tipo)) ? "mixta" : "balon") : "sinBalon";
    return {
      parte: g[0].parte, segundo: g[0].segundo, tipo: g[0].tipo,
      antes: ANTES, despues: g[g.length - 1].segundo - g[0].segundo + DESPUES,
      que: nombres.slice(0, 3).join(" · "), acciones: g.length, cat,
    };
  });
}

/*
| «PEDIR MÁS CLIPS» (29/11/2026). Todas sus acciones ya tienen clip; lo que
| falta son los balones que le LLEGAN: pases de un compañero que recibe en el
| último tercio (desmarques y apoyos) y que no salen en ninguno de sus clips.
| Lo más valioso primero (el xPV del pase), sin dos en los mismos 8 segundos.
*/
function candidatosDe(id, clips) {
  const enClip = (e) => clips.some((c) => c.parte === e.parte && e.segundo >= c.segundo - c.antes && e.segundo <= c.segundo + c.despues);
  const elegidos = [];
  const recibe = eventos
    .filter((e) => e.tipo === "Pass" && e.ok && e.receptorId === id && e.jugadorId !== id && (e.finX ?? 0) >= 66 && !enClip(e))
    .sort((a, b) => (b.xPV ?? 0) - (a.xPV ?? 0) || (b.finX ?? 0) - (a.finX ?? 0));
  for (const e of recibe) {
    if (elegidos.length >= MAX_CANDIDATOS) break;
    if (elegidos.some((c) => c.parte === e.parte && Math.abs(c.segundo - e.segundo) < 8)) continue;
    const area = (e.finX ?? 0) >= 83 && (e.finY ?? 50) >= 21 && (e.finY ?? 50) <= 79;
    const quien = delCastilla.get(e.jugadorId)?.jugador ?? "un compañero";
    elegidos.push({
      clave: `${partido.partido}|${e.parte}|${e.segundo}`, partido: partido.partido, parte: e.parte, segundo: e.segundo, tipo: "Pass",
      que: area ? "Recibe en el área" : "Recibe en el último tercio", antes: 3, despues: 5, fecha: partido.fecha, rival: partido.rival,
      xPV: e.xPV ? Math.round(e.xPV * 1000) / 1000 : null,
      porque: [`le da el balón ${quien}`, area ? "dentro o al borde del área" : "en el último tercio", e.xPV ? `xPV del pase ${e.xPV.toFixed(3).replace(".", ",")}` : ""].filter(Boolean).join(" · "),
    });
  }
  return elegidos.sort((a, b) => a.parte - b.parte || a.segundo - b.segundo);
}

/* ------------------------------------------------------------------ */
/*  EL VÍDEO                                                           */
/* ------------------------------------------------------------------ */

/* 02/12/2026: también en Linux (GitHub Actions), con la DejaVu del sistema. */
const FUENTE = ["C:/Windows/Fonts/arialbd.ttf", "C:/Windows/Fonts/arial.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"].find((f) => fs.existsSync(f));
/* ESCALA, SALIDA, INTERMEDIO, ffmpeg y duracion viven en scripts/clips-comun.mjs (29/11/2026), comunes con el vídeo de los rivales. */
const corta = (t, n) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);
const texto = (fichero, x, y, tam, color, borde = 12) =>
  `drawtext=expansion=none:fontfile=fuente.ttf:textfile=${fichero}:x=${x}:y=${y}:fontsize=${tam}:fontcolor=${color}:box=1:boxcolor=0x0B0F14@0.72:boxborderw=${borde}`;
const minutoDe = (s) => `${Math.floor(s / 60) + 1}'`;

/* Los números del partido para la carátula (hasta 6; el portero, los suyos). */
function metricasDe(id, portero) {
  const f = numerosDe.get(id);
  if (!f) return [];
  const n = (k) => Number(f[k]) || 0;
  const pct = (k) => (f[k] == null ? null : `${Math.round(Number(f[k]) * 100)} %`);
  const pases = n("PsAtt") ? `${Math.round(n("PsAtt") * (Number(f["Pass%"]) || 0))}/${n("PsAtt")}` : "0";
  const lista = portero
    ? [["MINUTOS", `${n("Min")}'`], ["PARADAS", String(n("Saves"))], ["GOLES RECIBIDOS", String(n("GAg"))], ["PASES", pases], ["BALONES LARGOS", `${n("LgBallCp")}/${n("LgBall")}`], ["PÉRDIDAS", String(n("PossLost"))]]
    : [
        ["MINUTOS", `${n("Min")}'`],
        ["PASES", pases],
        ...(n("Goal") || n("Ast") ? [["GOLES · ASIST.", `${n("Goal")} · ${n("Ast")}`]] : [["OCASIONES", String(n("Chance"))]]),
        ["RECUPERACIONES", String(n("Recovery"))],
        ...(pct("Duel%") ? [["DUELOS GANADOS", pct("Duel%")]] : []),
        ["PÉRDIDAS", String(n("PossLost"))],
      ];
  return lista.slice(0, 6).map(([label, valor]) => ({ label, valor }));
}

/* ------------------------------------------------------------------ */
/*  PRINCIPAL                                                          */
/* ------------------------------------------------------------------ */

const doc = docs[CLAVE] && typeof docs[CLAVE] === "object" ? docs[CLAVE] : {};
doc.partidos ??= {};
const guarda = async () => {
  doc.actualizado = new Date().toISOString();
  if (!VER) await guardaDoc(CLAVE, "opta", doc);
};

const previo = doc.partidos[partido.partido];
doc.partidos[partido.partido] = { ...partido, jugadores: previo?.jugadores ?? [], ...(previo?.sinReloj ? { sinReloj: true } : {}), ...(previo?.fuente ? { fuente: previo.fuente } : {}), ...(previo?.hudlIntento ? { hudlIntento: previo.hudlIntento } : {}) };
/* Ya se vio que el vídeo de Opta no trae marcador: no se vuelve a bajar en cada pasada, se va directo a Hudl (al final). */
const yaSinReloj = Boolean(previo?.sinReloj) && !HUDL_DIR;
const ficha = doc.partidos[partido.partido];

TMP = fs.mkdtempSync(path.join(os.tmpdir(), "clips-castilla-"));
if (FUENTE) fs.copyFileSync(FUENTE, path.join(TMP, "fuente.ttf"));

const hudl = HUDL_DIR ? await preparaHudl() : null;
if (hudl) ficha.fuente = "hudl";

let hechos = 0;
let clipsTotal = 0;
let bytesTotal = 0;
for (const j of elegidos) {
  if (yaSinReloj) break;
  const ya = ficha.jugadores.find((x) => x.playerId === j.id);
  if (ya && ya.version === VERSION && !REHACER) {
    console.log(`  · ${j.nombre}: ya está (${ya.clips.length} clips)`);
    continue;
  }
  /* Editado a mano (29/11/2026): se queda como lo dejó el analista; lo monta opta-clips-castilla-edicion.mjs. */
  if (ya && ediciones[E.claveCastilla(partido.partido, j.id)]?.cortes.length) {
    console.log(`  · ${j.nombre}: editado a mano en el Laboratorio; no se vuelve a cortar`);
    continue;
  }
  const posicion = puestoDe(j.id);
  const portero = grupoDe(posicion) === "POR";
  /* El 10 que Opta da como punta se llama por lo que hizo. */
  const rol = j.diez ? "Mediapunta (10)" : (PUESTO_OPTA[posicion] ?? posicion);
  const clips = clipsDe(j.id);
  const min = Number(numerosDe.get(j.id)?.Min) || 0;
  console.log(`  · ${j.nombre}${j.diez ? " (el 10)" : ""} · ${rol} · ${min}' · ${clips.length} clips (${clips.reduce((s, c) => s + c.antes + c.despues, 0)} s)`);
  if (VER) {
    for (const c of clips.slice(0, 12)) console.log(`      ${minutoDe(c.segundo)} ${c.que} [${c.cat}]`);
    continue;
  }

  const carpeta = `privado/opta-castilla/${partido.partido}/${j.id}`;

  /*
  | --recompone (26/11/2026): el documento desde lo que ya hay en B2, sin cortar
  | otra vez. Lo pidió un fallo: la primera pasada subió los 143 clips pero
  | guardó el documento vacío. Sólo si hay en B2 tantos clips como salen ahora
  | (si no, la numeración no casaría y hay que volver a cortarlo).
  */
  if (RECOMPONE) {
    const hay = await b2.lista(`${carpeta}/`);
    const numerados = [...hay.keys()].filter((r) => /\/\d{3}\.mp4$/.test(r)).sort();
    if (numerados.length !== clips.length) {
      console.log(`      en B2 hay ${numerados.length} clips y salen ${clips.length}: hay que volver a cortarlo (sin --recompone)`);
      continue;
    }
    const subidos = clips.map((c, i) => ({ n: i + 1, url: b2.urlPublicaYa(numerados[i]), ruta: numerados[i], parte: c.parte, segundo: c.segundo, que: c.que, acciones: c.acciones, cat: c.cat, dura: c.antes + c.despues }));
    const rCar = `${carpeta}/caratula.jpg`;
    const rCom = `${carpeta}/completo.mp4`;
    const bytes = [...hay.values()].reduce((s, b) => s + (Number(b) || 0), 0);
    const entrada = {
      playerId: j.id, nombre: j.nombre, rol, diez: j.diez || undefined, minutos: min, version: VERSION, en: new Date().toISOString(),
      metricas: metricasDe(j.id, portero),
      caratula: hay.has(rCar) ? { url: b2.urlPublicaYa(rCar), ruta: rCar } : null,
      completo: hay.has(rCom) ? { url: b2.urlPublicaYa(rCom), ruta: rCom, bytes: Number(hay.get(rCom)) || 0, segundos: Math.round(CARATULA_SEGUNDOS + subidos.reduce((s, c) => s + c.dura, 0)) } : null,
      clips: subidos, bytes,
    };
    ficha.jugadores = [...ficha.jugadores.filter((x) => x.playerId !== j.id), entrada];
    hechos++;
    clipsTotal += subidos.length;
    bytesTotal += bytes;
    console.log(`      recompuesto desde B2: ${subidos.length} clips · ${(bytes / 1e6).toFixed(1)} MB`);
    continue;
  }

  for (const viejo of fs.readdirSync(TMP)) if (viejo !== "fuente.ttf") fs.rmSync(path.join(TMP, viejo), { force: true });

  /*
  | El momento exacto de cada clip (26/11/2026, segunda vuelta): Opta corta por
  | trozos y cada clip llega adelantado una cantidad distinta (de 3 a 10 s el
  | 20/11). Se pide de sobra, se lee el reloj del marcador dentro del propio
  | clip y se corta de antes a después de verdad (scripts/clips-comun.mjs).
  */
  let brutos;
  try {
    brutos = await pideBrutos({
      dir: TMP,
      cortes: clips,
      pide: HUDL_DIR ? (c, a, d) => hudl.tramo(c, a, d, j.nombre) : (c, a, d) => opta.video({ partido: partido.partido, fecha: partido.fecha, parte: c.parte, segundo: c.segundo, tipo: c.tipo }, a, d),
    });
  } catch (e) {
    if (!e.sesion) throw e;
    await guarda();
    opta.cierra();
    await fin(8, `la sesión de Opta ha caducado tras ${hechos} jugadores: entra en ProVision en el Chrome de Opta del club`);
  }
  /* Con Hudl el tramo ya empieza donde toca (segundo exacto): sólo se quita lo pedido de más por redondear. */
  const salta = HUDL_DIR ? Object.assign(brutos.map((b) => Math.round((Math.max(0, Math.ceil(b.c.antes)) - b.c.antes) * 100) / 100), { leidos: brutos.length }) : await saltos({ dir: TMP, brutos });
  /*
  | CERTEZA ABSOLUTA (02/12/2026, el analista: «hay muchas acciones que no son
  | del jugador»). El Majadahonda vino de una cámara Veo, sin marcador: no se
  | pudo leer el reloj y el vídeo de Opta no casaba con sus tiempos (en el 0:00
  | no salía el saque). Sin ningún reloj leído no se sabe dónde cae cada acción:
  | no se sube nada de ese jugador y el partido queda «sin reloj».
  */
  if (brutos.length && !salta.leidos) {
    console.log("      sin reloj en el vídeo (cámara sin marcador): no se cortan clips sin certeza");
    ficha.sinReloj = true;
    continue;
  }

  const fotos = { ...(ya?.fotos ?? {}) };
  const cortados = [];
  for (const [i, b] of brutos.entries()) {
    const { c, n, bruto } = b;
    const k = String(n + 1).padStart(3, "0");
    /* El fotograma del instante de la acción (29/11/2026): la imagen en la que el analista toca al jugador. */
    const clave = `${partido.partido}|${c.parte}|${c.segundo}`;
    if (!fotos[clave]) {
      const jpg = await fotograma({ dir: TMP, bruto, en: salta[i] + c.antes, salida: `f${k}.jpg` });
      if (jpg) {
        const ruta = rutaFoto(carpeta, clave);
        try {
          await b2.sube(ruta, jpg, "image/jpeg");
          fotos[clave] = ruta;
        } catch (e) {
          console.log(`      fotograma sin subir (${e?.message || e})`);
        }
      }
    }
    fs.writeFileSync(path.join(TMP, `a${k}.txt`), corta(c.que, 46));
    fs.writeFileSync(path.join(TMP, `b${k}.txt`), corta(`${j.nombre} · vs ${partido.rival} · ${fechaCorta} · ${minutoDe(c.segundo)}`, 80));
    const rotulo = [texto(`a${k}.txt`, 36, "h-132", 36, "0xC8A96B", 14), texto(`b${k}.txt`, 36, "h-72", 24, "0xD7DEE6", 10)].join(",");
    /* Con el jugador marcado, el rótulo se pinta tras la marca y se apaga en la pausa (01/12/2026). */
    const vf = c.punto ? ESCALA : `${ESCALA},${rotulo}`;
    const error = await ffmpeg(["-ss", String(salta[i]), "-i", bruto, "-t", String(c.antes + c.despues), "-vf", vf, ...INTERMEDIO, `k${k}.mp4`], TMP);
    fs.rmSync(path.join(TMP, bruto), { force: true });
    if (error) {
      console.log(`      ${minutoDe(c.segundo)} ${c.que}: ${error.split(/\r?\n/)[0]}`);
      continue;
    }
    cortados.push({ c: { ...c, partido: partido.partido }, k: `k${k}.mp4`, m: `m${k}.mp4`, rotulo: c.punto ? rotulo : null });
  }

  /* La marca: la automática sólo con --lupa-auto (29/11/2026: «fallan muchísimo»); la del analista, en el editor. */
  await marcaYComprime({ dir: TMP, cortados, nombre: j.nombre, lupaAuto: LUPA_AUTO, mideLupa: MIDE_LUPA, conBalon: (c) => c.cat === "balon", grupo: () => "partido", salidaExtra: ["-movflags", "+faststart"] });
  if (hayVision() && LUPA_AUTO) console.log(`      lupa automática: ${cortados.filter((x) => x.marca?.marcado).length} de ${cortados.length} clips marcados`);
  const buenos = [];
  for (const x of cortados) {
    /* 02/12/2026 (Majadahonda): un clip que ffmpeg no llegó a escribir (m062) tumbaba la subida del jugador entero; se salta y siguen los demás. */
    if (!fs.existsSync(path.join(TMP, x.m))) {
      console.log(`      ${x.c.que ?? "clip"}: no se pudo cortar; se sigue con los demás`);
      continue;
    }
    const real = await duracion(TMP, x.m);
    if (real != null && real < 1) continue;
    buenos.push({ ...x.c, fichero: x.m, marcado: x.marca?.marcado ? (x.marca.quien ?? "auto") : null, dura: real != null ? Math.round(real * 100) / 100 : x.c.antes + x.c.despues });
  }
  if (!buenos.length) {
    console.log("      sin vídeo en Opta");
    continue;
  }

  /* La carátula, con sus números del partido. */
  const jpeg = await caratulaJpeg({
    equipo: "RMCF Castilla",
    escudo: "/logo.png",
    temporada: "26 / 27",
    nombre: j.nombre,
    posicion: rol.toUpperCase(),
    dorsal: "",
    foto: fotoDeCasa(j.nombre),
    contexto: `vs ${partido.rival} · ${fechaCorta} · ${partido.marcador}`,
    metricas: metricasDe(j.id, portero),
    firma: `RMCF CASTILLA · VÍDEO DEL PARTIDO · VS ${partido.rival.toUpperCase()}`,
  });
  let caratula = null;
  const piezas = [];
  if (jpeg) {
    fs.writeFileSync(path.join(TMP, "caratula.jpg"), jpeg);
    const err = await ffmpeg(["-loop", "1", "-framerate", "25", "-i", "caratula.jpg", "-t", String(CARATULA_SEGUNDOS), "-vf", ESCALA, ...SALIDA, "c.mp4"], TMP);
    if (!err) piezas.push("c.mp4");
  }
  piezas.push(...buenos.map((c) => c.fichero));
  fs.writeFileSync(path.join(TMP, "lista.txt"), piezas.map((p) => `file '${p}'`).join("\n"));
  const errJunta = await ffmpeg(["-f", "concat", "-safe", "0", "-i", "lista.txt", "-c", "copy", "-movflags", "+faststart", "completo.mp4"], TMP);

  /* Arriba: los clips, la carátula y el completo; lo de una pasada anterior que sobre, fuera. */
  const subidos = [];
  let bytes = 0;
  /*
  | 02/12/2026 (aviso de Backblaze: 75 % de las llamadas «Class C» gratis del día).
  | Cada borraVersiones es una lista (Class C): antes, una por clip. Ahora se
  | lista la carpeta UNA vez y sólo se limpian los nombres que ya existían.
  */
  const previos = await b2.lista(`${carpeta}/`).catch(() => null);
  const limpia = (ruta) => (!previos || previos.has(ruta) ? b2.borraVersiones(ruta).catch(() => {}) : null);
  try {
    for (const [i, c] of buenos.entries()) {
      const datos = fs.readFileSync(path.join(TMP, c.fichero));
      const ruta = `${carpeta}/${String(i + 1).padStart(3, "0")}.mp4`;
      const url = await b2.sube(ruta, datos, "video/mp4");
      await limpia(ruta);
      bytes += datos.length;
      /* Desde el 29/11/2026 cada clip dice su tipo de Opta y sus segundos de verdad (el editor los necesita). */
      subidos.push({
        n: i + 1, url, ruta, parte: c.parte, segundo: c.segundo, tipo: c.tipo, antes: c.antes, despues: c.despues, que: c.que, acciones: c.acciones, cat: c.cat, dura: c.dura,
        ...(c.marcado ? { marcado: c.marcado } : {}),
      });
    }
    if (jpeg) {
      const ruta = `${carpeta}/caratula.jpg`;
      caratula = { url: await b2.sube(ruta, jpeg, "image/jpeg"), ruta };
      await limpia(ruta);
    }
  } catch (e) {
    console.log(`      no se pudo subir a B2 (${e?.message || e})`);
    continue;
  }
  let completo = null;
  if (!errJunta) {
    const datos = fs.readFileSync(path.join(TMP, "completo.mp4"));
    const ruta = `${carpeta}/completo.mp4`;
    try {
      completo = { url: await b2.sube(ruta, datos, "video/mp4"), ruta, bytes: datos.length, segundos: Math.round((piezas[0] === "c.mp4" ? CARATULA_SEGUNDOS : 0) + buenos.reduce((s, c) => s + c.dura, 0)) };
      await limpia(ruta);
      bytes += datos.length;
    } catch (e) {
      console.log(`      no se pudo subir el completo (${e?.message || e})`);
    }
  }
  for (const viejo of ya?.clips ?? []) if (viejo.n > subidos.length && (!previos || previos.has(viejo.ruta))) await b2.borraVersiones(viejo.ruta, { todas: true }).catch(() => {});

  const entrada = {
    playerId: j.id, nombre: j.nombre, rol, diez: j.diez || undefined, minutos: min, version: VERSION, en: new Date().toISOString(),
    metricas: metricasDe(j.id, portero), caratula, completo, clips: subidos, bytes, fotos,
    /* «Pedir más clips» (29/11/2026): balones que le llegan en el último tercio y no salen en ningún clip. */
    candidatos: candidatosDe(j.id, clips),
  };
  ficha.jugadores = [...ficha.jugadores.filter((x) => x.playerId !== j.id), entrada];
  hechos++;
  clipsTotal += subidos.length;
  bytesTotal += bytes;
  console.log(`      ${subidos.length} clips (${subidos.filter((c) => c.marcado).length} con el jugador marcado) · ${(bytes / 1e6).toFixed(1)} MB${completo ? ` · completo ${completo.segundos} s` : ""} · ${entrada.candidatos.length} candidatos`);
  await guarda();
}
opta.cierra();

/* Los fijos primero, el 10 al final; dentro, por minutos. */
ficha.jugadores.sort((a, b) => Number(Boolean(a.diez)) - Number(Boolean(b.diez)) || b.minutos - a.minutos);

/* Sólo los últimos PARTIDOS_GUARDADOS partidos: lo de antes, fuera de B2 y del documento (fotogramas incluidos). */
let borrados = 0;
const quedan = Object.values(doc.partidos).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))).slice(0, PARTIDOS_GUARDADOS).map((p) => p.partido);
if (!VER) {
  for (const [id, p] of Object.entries(doc.partidos)) {
    if (quedan.includes(id)) continue;
    for (const j of p.jugadores ?? []) {
      for (const r of [...(j.clips ?? []).map((c) => c.ruta), ...Object.values(j.fotos ?? {}), j.caratula?.ruta, j.completo?.ruta].filter(Boolean)) {
        await b2.borraVersiones(r, { todas: true }).catch(() => {});
        borrados++;
      }
    }
    delete doc.partidos[id];
  }
}
/* 03/12/2026 (revisión): «sin marcador» se quita sólo cuando el modo Hudl ya ha dejado clips; si no, se seguiría bajando el vídeo de Opta en cada pasada. */
if (hudl && ficha.jugadores.some((x) => x.clips?.length)) delete ficha.sinReloj;
await guarda();

/*
| Sin marcador en el vídeo de Opta (02/12/2026): se baja solo el timeline y el
| vídeo de Hudl del partido y se vuelve a lanzar en modo Hudl, que mide el
| desfase y no corta nada si no cuadra. Necesita el Chrome de Hudl del club.
*/
if (ficha.sinReloj && !HUDL_DIR && !VER) {
  /* 25/12/2026: en GitHub no hay Chrome de Hudl. Antes el intento fallaba y dejaba
     hudlIntento puesto, así que el ordenador del club no lo probaba en 24 h. Ahora la
     nube lo deja para el ordenador del club (clips-al-dia.cmd, nube-pasos.mjs clips-local). */
  if (process.env.GITHUB_ACTIONS === "true") {
    await fin(0, `vs ${partido.rival} (${partido.fecha}): sin marcador en Opta; los corta de Hudl el ordenador del club`);
  }
  /* Un intento cada 24 h como mucho (revisión, 03/12/2026): si Hudl aún no tiene el partido o no cuadra, no se repite cada 2 h. */
  if (ficha.hudlIntento && Date.now() - Date.parse(ficha.hudlIntento) < 24 * 3600e3 && !REHACER) {
    await fin(0, `vs ${partido.rival} (${partido.fecha}): sin marcador en Opta; el último intento con Hudl fue a las ${ficha.hudlIntento.slice(11, 16)} UTC, se vuelve a probar a las 24 h`);
  }
  ficha.hudlIntento = new Date().toISOString();
  await guarda();
  const { spawnSync } = await import("node:child_process");
  const carpeta = path.join(process.cwd(), ".cache", "hudl-clips", partido.partido);
  fs.mkdirSync(carpeta, { recursive: true });
  console.log("Vídeo de Opta sin marcador: se cortan de nuestro vídeo de Hudl");
  const h = spawnSync(process.execPath, ["scripts/hudl-partido.mjs", "--fecha", partido.fecha, "--salida", carpeta], { stdio: "inherit" });
  if (h.status === 0) {
    const r = spawnSync(process.execPath, [...process.execArgv, process.argv[1], "--partido", partido.partido], { stdio: "inherit", env: { ...process.env, HUDL_DIR: carpeta } });
    await fin(r.status ?? 1, `vs ${partido.rival} (${partido.fecha}): sin marcador en Opta; cortados de Hudl (código ${r.status})`);
  }
  await fin(0, `vs ${partido.rival} (${partido.fecha}): sin marcador en Opta y Hudl aún no tiene el partido (código ${h.status}); se vuelve a mirar en la próxima pasada`);
}
await fin(0, `vs ${partido.rival} (${partido.fecha}): ${hechos} jugadores, ${clipsTotal} clips, ${(bytesTotal / 1e6).toFixed(1)} MB${borrados ? `; ${borrados} ficheros de partidos viejos borrados` : ""}`);

/* ------------------------------------------------------------------ */
/*  MODO HUDL                                                          */
/* ------------------------------------------------------------------ */

async function preparaHudl() {
  const req = createRequire(import.meta.url);
  const { leeTimeline } = req("./partido/comun.cjs");
  const { abreHudl, cabecerasPara } = await import("./hudl-chrome.mjs");
  const tl = leeTimeline(HUDL_DIR);
  const hls = JSON.parse(fs.readFileSync(path.join(HUDL_DIR, "hls.json"), "utf8"));
  const inicios = [];
  hls.dur.reduce((t, d, i) => ((inicios[i] = t), t + d), 0);
  const trozoDe = (seg) => {
    let i = 0;
    while (i + 1 < inicios.length && inicios[i + 1] <= seg) i += 1;
    return i;
  };
  const sinDorsal = (n) => llano(String(n).replace(/^\d+\.\s*/, ""));
  const hudlJug = [...new Set(tl.acciones.map((a) => a.jug))].filter((n) => tl.esNuestro(n));
  /* El nombre de Hudl de un jugador de Opta: el nombre entero o, si Hudl sólo pone el apellido, ése (y si hay dos, el de su nombre de pila). */
  const enHudl = (nombre) => {
    const full = llano(nombre);
    const exacto = hudlJug.find((h) => sinDorsal(h) === full);
    if (exacto) return exacto;
    const conte = hudlJug.filter((h) => full.includes(sinDorsal(h)) || sinDorsal(h).includes(full.split(" ").slice(-1)[0]));
    const conPila = conte.filter((h) => sinDorsal(h).includes(full.split(" ")[0]));
    const soloApellido = conte.filter((h) => sinDorsal(h).split(" ").length === 1);
    return conPila[0] ?? (soloApellido.length === 1 ? soloApellido[0] : conte.length === 1 ? conte[0] : null);
  };
  const inicio = (parte) => (parte === 2 ? tl.inicioT2 : tl.inicioT1) / 1000;
  const base = (parte) => (parte === 2 ? 2700 : 0);
  const enVideo = (c, desfase) => inicio(c.parte) + (c.segundo - base(c.parte)) + desfase;

  /* El desfase por parte, medido con las acciones de los elegidos en el evento a evento de Opta. */
  const deltas = { 1: [], 2: [] };
  for (const j of elegidos) {
    const h = enHudl(j.nombre);
    if (!h) continue;
    const tH = tl.acciones.filter((a) => a.jug === h).map((a) => a.t / 1000);
    for (const c of eventos.filter((e) => String(e.jugadorId) === String(j.id))) {
      const v = enVideo(c, 0);
      let mejor = Infinity;
      for (const t of tH) if (Math.abs(t - v) < Math.abs(mejor)) mejor = t - v;
      if (Number.isFinite(mejor) && Math.abs(mejor) < 30) deltas[c.parte === 2 ? 2 : 1].push(mejor);
    }
  }
  const desfase = {};
  for (const parte of [1, 2]) {
    const d = deltas[parte].sort((a, b) => a - b);
    if (d.length < 10) await fin(1, `modo Hudl: sólo ${d.length} acciones para medir la parte ${parte}; no se corta sin certeza`);
    const med = d[Math.floor(d.length / 2)];
    const cuadran = d.filter((x) => Math.abs(x - med) <= 3).length / d.length;
    console.log(`Hudl · parte ${parte}: desfase ${med.toFixed(1)} s · ${Math.round(cuadran * 100)} % de ${d.length} acciones a ±3 s`);
    if (cuadran < 0.7) await fin(1, `modo Hudl: en la parte ${parte} sólo cuadra el ${Math.round(cuadran * 100)} %; no se corta sin certeza`);
    desfase[parte] = med;
  }

  const nav = await abreHudl();
  const cab = await cabecerasPara(nav, hls.base + (hls.init ?? hls.segs[0]));
  /* 29/12/2026: con las cookies ya copiadas, la pestaña sobra. Antes no se
     cerraba nunca: el Chrome del club se quedaba abierto, sin guardar la
     sesión y con el turno cogido durante todos los cortes (Wyscout esperando). */
  await nav.cierra();
  const baja = async (nombre) => {
    for (let i = 0; i < 4; i++) {
      try {
        const r = await fetch(hls.base + nombre, { headers: cab });
        if (r.ok) return Buffer.from(await r.arrayBuffer());
      } catch {
        /* reintento */
      }
    }
    throw new Error(`no baja ${nombre}`);
  };
  const init = hls.init ? await baja(hls.init) : Buffer.alloc(0);
  let n = 0;
  return {
    /* El tramo [acción − a, acción + d] del vídeo de Hudl, cortado al segundo exacto. */
    async tramo(c, a, d) {
      const v = enVideo(c, desfase[c.parte === 2 ? 2 : 1]);
      if (v - a < 0) return { error: "Hudl: la acción cae antes del inicio del vídeo" };
      const desde = v - a;
      const s0 = trozoDe(desde);
      const s1 = trozoDe(desde + a + d);
      /*
      | 02/12/2026: 12 de 156 tramos salían sin vídeo o cortos («Output file does not contain
      | any stream») y el mismo tramo, repetido, sale bien. Se comprueba lo cortado
      | (que dure lo pedido) y se reintenta bajando los trozos otra vez, hasta 3.
      */
      let ultimo = "";
      for (let intento = 1; intento <= 3; intento++) {
        const exacto = path.join(TMP, `hudl-${n}-x.mp4`);
        n += 1;
        try {
          /*
          | 03/12/2026: cada trozo va en su propio fichero (init + trozo) y se unen con el
          | filtro concat, que rehace los tiempos. Pegados en un solo fichero, algunos
          | trozos de Hudl traen el tiempo interno hacia atrás y el corte salía de 3 s.
          */
          const trozos = [];
          for (let s = s0; s <= s1; s++) {
            const f = path.join(TMP, `hudl-${n}-${s}.mp4`);
            fs.writeFileSync(f, Buffer.concat([init, await baja(hls.segs[s])]));
            trozos.push(f);
          }
          const entradas = trozos.flatMap((f) => ["-i", f]);
          const filtro = `${trozos.map((_, i) => `[${i}:v]`).join("")}concat=n=${trozos.length}:v=1:a=0,trim=start=${(desde - inicios[s0]).toFixed(3)}:duration=${a + d},setpts=PTS-STARTPTS[v]`;
          const error = await ffmpeg([...entradas, "-filter_complex", filtro, "-map", "[v]", "-an", ...INTERMEDIO, exacto], TMP);
          const dura = error ? null : await duracion(TMP, path.basename(exacto)).catch(() => null);
          for (const f of trozos) fs.rmSync(f, { force: true });
          if (!error && dura != null && dura >= a + d - 1) return { url: exacto };
          ultimo = error ? error.split(/\r?\n/)[0] : `salió de ${dura ?? "?"} s`;
        } catch (e) {
          ultimo = e.message;
        }
        console.log(`      (Hudl ${Math.round(desde)} s, trozos ${s0}-${s1}, intento ${intento}: ${ultimo})`);
      }
      return { error: `Hudl: ${ultimo}` };
    },
  };
}
