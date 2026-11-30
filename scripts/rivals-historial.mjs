/**
 * EL HISTORIAL DE LOS JUGADORES RIVALES, DE LA PREFERENTE (30/11/2026).
 * Ver scripts/rivals-historial-comun.mjs (por qué, qué da y qué no).
 *
 *   node scripts/rivals-historial.mjs             plantillas (19 páginas) + fichas que falten o tengan más de 30 días; sube
 *   node scripts/rivals-historial.mjs --todas     vuelve a bajar todas las fichas
 *   node scripts/rivals-historial.mjs --rapido    sólo plantillas (la temporada en curso) y fichas nuevas; sube
 *   node scripts/rivals-historial.mjs --equipo "Real Jaén"
 *   node scripts/rivals-historial.mjs --ver       dice qué casaría, sin bajar fichas ni subir
 *
 * Termina con «RESUMEN: …». Códigos: 0 bien · 1 fallo (no sube nada a medias).
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import {
  HISTORIAL_DIR,
  HISTORIAL_FILE,
  LP_EQUIPOS,
  aplicaHistorial,
  buscaLP,
  casaJugador,
  fichas,
  normaliza,
  plantillaLP,
  sleep,
  temporadasDeLP,
  trayectoriaLP,
} from "./rivals-historial-comun.mjs";

const require = createRequire(import.meta.url);
const { createClient } = require("../lib/datos/cliente.cjs");

const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxCaJ90F28CYdcLVNnI4RZjyQL5IJlXVunEAobWY-Qr6lUL8No9H1B3RdASk83Z_NUd/exec";
const DOC_KEY = "rivals:stats";
const TEMPORADA = "2026/27";
const DIAS_FICHA = 30;
const PAUSA_MS = 1200;

const args = process.argv.slice(2);
const arg = (n) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : null;
};
const TODAS = args.includes("--todas");
const RAPIDO = args.includes("--rapido");
const VER = args.includes("--ver");
const SOLO_EQUIPO = arg("equipo");

function fin(codigo, texto) {
  console.log(`RESUMEN: ${texto}`);
  process.exit(codigo);
}

function entorno() {
  const env = { ...process.env };
  if (fs.existsSync(".env.local")) {
    for (const linea of fs.readFileSync(".env.local", "utf8").split(/\r?\n/)) {
      const m = linea.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m && !env[m[1]]) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
    }
  }
  return env;
}

async function leeHoja() {
  let ultimo = "";
  for (let i = 1; i <= 4; i++) {
    if (i > 1) await new Promise((r) => setTimeout(r, i * 4000));
    try {
      const r = await fetch(`${APPS_SCRIPT_URL}?action=rivalesPlantillas`, { cache: "no-store", signal: AbortSignal.timeout(120_000) });
      const t = (await r.text()).trim();
      if (!t.startsWith("[") && !t.startsWith("{")) {
        ultimo = `Google ha contestado una página (HTTP ${r.status})`;
        continue;
      }
      const d = JSON.parse(t);
      const lista = Array.isArray(d) ? d : d.data;
      if (Array.isArray(lista)) return lista.filter((p) => String(p.JUGADOR || "").trim());
      ultimo = "la hoja no ha devuelto una lista";
    } catch (e) {
      ultimo = String(e?.message ?? e).slice(0, 140);
    }
  }
  throw new Error(`No se ha podido leer la hoja RIVALES: ${ultimo}`);
}

const resfuId = (foto) => String(foto ?? "").match(/players\/[a-z]+\/(\d+)/)?.[1] ?? null;

/* ------------------------------------------------------------------ */

const env = entorno();
if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) fin(1, "faltan NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY");
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

fs.mkdirSync(HISTORIAL_DIR, { recursive: true });
const cache = fs.existsSync(HISTORIAL_FILE) ? JSON.parse(fs.readFileSync(HISTORIAL_FILE, "utf8")) : { jugadores: {} };
cache.jugadores ??= {};

let hoja;
try {
  hoja = await leeHoja();
} catch (e) {
  fin(1, e.message);
}
const { data: filaDoc } = await sb.from("app_documents").select("data").eq("key", DOC_KEY).maybeSingle();
const doc = filaDoc?.data;
if (!doc?.porId) fin(1, "no hay documento rivals:stats en la base");

console.log(`hoja: ${hoja.length} jugadores`);

/* El id de resfu de cada jugador de la hoja: el de su foto o el del índice por nombre del documento. */
const idDe = (p) => resfuId(p.FOTO) ?? doc.porNombre?.[`${normaliza(p.NOMBRE_EQUIPO)}|${normaliza(p.JUGADOR)}`] ?? null;

const sinCasar = [];
const sinId = [];
const porDorsal = [];
const porBuscador = [];
const fuera = [];
let fichasBajadas = 0;
let fallos = 0;
const equipos = [...new Set(hoja.map((p) => String(p.NOMBRE_EQUIPO || "").trim()))].filter((n) => !SOLO_EQUIPO || normaliza(n) === normaliza(SOLO_EQUIPO));

for (const nombreEquipo of equipos) {
  const eq = LP_EQUIPOS[normaliza(nombreEquipo)];
  if (!eq) {
    console.log(`· ${nombreEquipo}: no está en la tabla de La Preferente (LP_EQUIPOS)`);
    fallos++;
    continue;
  }
  let plantilla;
  try {
    plantilla = plantillaLP(eq);
  } catch (e) {
    console.log(`· ${nombreEquipo}: ${e.message}`);
    fallos++;
    continue;
  }
  sleep(PAUSA_MS);
  const suyos = hoja.filter((p) => String(p.NOMBRE_EQUIPO || "").trim() === nombreEquipo);
  /*
  | Primero por nombre; después, los que quedan por dorsal, sólo si ese dorsal
  | lo lleva uno de La Preferente que nadie más ha reclamado (los apodos:
  | «CHINO» es el 16, Diego Fuentes). Se apunta para poder revisarlo.
  */
  const baja = (p) => /no en plantilla/i.test(String(p.ESTADO ?? ""));
  const casado = new Map(suyos.filter((p) => !baja(p)).map((p) => [p, casaJugador(p, plantilla)]));
  const reclamados = new Set([...casado.values()].filter(Boolean).map((x) => x.lp));
  /* Los que la hoja da como fuera de la plantilla, después y sólo con los que nadie ha reclamado. */
  for (const p of suyos.filter(baja)) {
    const x = casaJugador(p, plantilla.filter((q) => !reclamados.has(q.lp)));
    casado.set(p, x);
    if (x) reclamados.add(x.lp);
  }
  for (const p of suyos) {
    if (casado.get(p) || baja(p)) continue;
    const dorsal = String(p.DORSAL ?? "").trim();
    const mismos = dorsal ? plantilla.filter((x) => String(x.dorsal) === dorsal && !reclamados.has(x.lp)) : [];
    if (mismos.length === 1) {
      casado.set(p, mismos[0]);
      reclamados.add(mismos[0].lp);
      porDorsal.push(`${nombreEquipo} · ${p.JUGADOR} = ${mismos[0].completo || mismos[0].corto} (${dorsal})`);
    }
  }
  /* El último recurso: el buscador de La Preferente (canteranos que allí están en su filial). */
  for (const p of suyos) {
    if (casado.get(p) || baja(p)) continue;
    const x = buscaLP(p, nombreEquipo);
    sleep(PAUSA_MS);
    if (x && !reclamados.has(x.lp)) {
      casado.set(p, x);
      reclamados.add(x.lp);
      porBuscador.push(`${nombreEquipo} · ${p.JUGADOR} = ${x.completo} (${x.equipoLP})`);
    }
  }
  let casados = 0;
  for (const p of suyos) {
    const id = idDe(p);
    const lp = casado.get(p);
    if (!lp) {
      if (/no en plantilla/i.test(String(p.ESTADO ?? ""))) fuera.push(`${nombreEquipo} · ${p.JUGADOR}`);
      else sinCasar.push(`${nombreEquipo} · ${p.JUGADOR}`);
      continue;
    }
    if (!id) {
      sinId.push(`${nombreEquipo} · ${p.JUGADOR}`);
      continue;
    }
    casados++;
    const previo = cache.jugadores[id];
    const viejo = !previo?.bajado || Date.now() - Date.parse(previo.bajado) > DIAS_FICHA * 864e5 || previo.lp !== lp.lp;
    const portero = lp.portero || /portero/i.test(String(p["POSICIÓN"] ?? ""));
    let filas = previo?.filas ?? [];
    if (!VER && (TODAS || (viejo && (!RAPIDO || !previo)))) {
      try {
        const t = trayectoriaLP(lp.url);
        filas = t.filas;
        fichasBajadas++;
        sleep(PAUSA_MS);
      } catch (e) {
        console.log(`   ${p.JUGADOR}: no se ha podido leer su ficha (${String(e.message).slice(0, 80)})`);
        fallos++;
      }
    }
    /* La temporada en curso, siempre de la plantilla de hoy (la ficha puede tener semanas). */
    const delClub = (f) => f.temporada === TEMPORADA && fichas(nombreEquipo).filter((t) => t.length > 2).some((t) => normaliza(f.club).includes(t));
    const vieja = filas.find(delClub);
    const actual = { temporada: TEMPORADA, club: vieja?.club ?? nombreEquipo, competicion: vieja?.competicion ?? "Primera Federación Grupo 2", escudo: vieja?.escudo ?? "", rol: lp.demarcacion, convocado: lp.convocado, partidos: lp.partidos, titular: lp.titular, minutos: lp.minutos, goles: portero ? -Math.abs(lp.goles) : lp.goles, amarillas: lp.amarillas, rojas: lp.rojas };
    /* Los encontrados con el buscador no traen la plantilla de hoy: su ficha tal cual. */
    const filasConHoy = lp.buscado ? filas : [...filas.filter((f) => !delClub(f)), actual];
    cache.jugadores[id] = {
      lp: lp.lp,
      url: lp.url,
      nombre: lp.completo || lp.corto,
      equipo: nombreEquipo,
      portero,
      bajado: filas === previo?.filas ? previo?.bajado : new Date().toISOString(),
      filas,
      temporadas: temporadasDeLP(filasConHoy, portero),
    };
  }
  console.log(`· ${nombreEquipo}: ${casados} de ${suyos.length} casados (${plantilla.length} en su plantilla de La Preferente)`);
}

if (VER) fin(0, `(--ver) ${Object.keys(cache.jugadores).length} casados; por dorsal ${porDorsal.length}: ${porDorsal.join("; ")} || por buscador ${porBuscador.length}: ${porBuscador.join("; ")} || fuera de la plantilla ${fuera.length} || sin casar ${sinCasar.length}: ${sinCasar.join("; ")}`);

cache.actualizado = new Date().toISOString();
fs.writeFileSync(HISTORIAL_FILE, JSON.stringify(cache));

/* Al documento: cada jugador de la hoja con su historial. Nunca se quita a nadie. */
const antes = Object.keys(doc.porId).length;
let conHistorial = 0;
let temporadasAntes = 0;
let temporadasDespues = 0;
for (const p of hoja) {
  const id = idDe(p);
  if (!id || !cache.jugadores[id]) continue;
  temporadasAntes += doc.porId[id]?.temporadas?.length ?? 0;
  doc.porId[id] = aplicaHistorial(doc.porId[id], cache.jugadores[id], TEMPORADA);
  temporadasDespues += doc.porId[id].temporadas.length;
  if (doc.porId[id].temporadas.some((t) => t.temporada !== TEMPORADA)) conHistorial++;
  /* Sin foto: que se encuentre por nombre. */
  doc.porNombre ??= {};
  doc.porNombre[`${normaliza(p.NOMBRE_EQUIPO)}|${normaliza(p.JUGADOR)}`] ??= id;
}
doc.historial = { fuente: "lapreferente", actualizado: cache.actualizado };
doc.actualizado = new Date().toISOString();
if (Object.keys(doc.porId).length < antes) fin(1, "el documento saldría con menos jugadores: no se sube");

const { error } = await sb.from("app_documents").upsert({ key: DOC_KEY, kind: "rivals", data: doc, updated_at: new Date().toISOString() }, { onConflict: "key" });
if (error) fin(1, `Supabase: ${error.message}`);
const { data: vuelta } = await sb.from("app_documents").select("data").eq("key", DOC_KEY).maybeSingle();
const guardadas = Object.values(vuelta?.data?.porId ?? {}).reduce((s, j) => s + (j.temporadas?.length ?? 0), 0);
const enviadas = Object.values(doc.porId).reduce((s, j) => s + (j.temporadas?.length ?? 0), 0);
if (guardadas !== enviadas) fin(1, `se enviaron ${enviadas} temporadas y la base guardó ${guardadas}`);

if (sinCasar.length) console.log(`sin casar con La Preferente (${sinCasar.length}):\n  ${sinCasar.join("\n  ")}`);
if (porDorsal.length) console.log(`casados por dorsal, a revisar (${porDorsal.length}):\n  ${porDorsal.join("\n  ")}`);
if (porBuscador.length) console.log(`casados con el buscador de La Preferente (${porBuscador.length}):\n  ${porBuscador.join("\n  ")}`);
if (sinId.length) console.log(`sin id de BeSoccer (sin foto ni fila en el documento) (${sinId.length}):\n  ${sinId.join("\n  ")}`);
fin(
  fallos && !conHistorial ? 1 : 0,
  `${conHistorial} jugadores con historial de temporadas anteriores; temporadas en el documento ${temporadasAntes} → ${temporadasDespues} (${guardadas} verificadas); ${fichasBajadas} fichas bajadas; ${sinCasar.length} sin casar${fallos ? `; ${fallos} fallos` : ""}`,
);
