/**
 * PLANTILLAS RIVALES DESDE TRANSFERMARKT (30/12/2026).
 *
 * Sustituye a BeSoccer (antirrobots desde el 02/12) en lo que hacían
 * rivals-dorsales.mjs, rivals-fotos.mjs y rivals-alturas.mjs:
 *
 *   node scripts/rivals-transfermarkt.mjs                 informe: qué cambiaría
 *   node scripts/rivals-transfermarkt.mjs --fotos         rellena las FOTO vacías de la hoja
 *   node scripts/rivals-transfermarkt.mjs --dorsales      escribe los dorsales que cambian
 *   node scripts/rivals-transfermarkt.mjs --alturas       guarda las alturas en rivals:alturas
 *   node scripts/rivals-transfermarkt.mjs --equipo RIV-17 sólo ése
 *   node scripts/rivals-transfermarkt.mjs --refrescar     ignora la copia de 12 h
 *
 * Reglas (las de BeSoccer, más estrictas por no tener el id de la foto):
 * - Sólo se toca a quien empareja con DOS señales (apellido + edad o altura),
 *   lib/rivals/transfermarkt.ts (emparejaTM).
 * - Una FOTO que ya hay no se cambia nunca (la de BeSoccer es la llave de
 *   rivals:alturas y de otras cosas); sólo se rellenan las vacías.
 * - Un dorsal vacío en Transfermarkt no borra el de la hoja; a los
 *   «NO EN PLANTILLA» no se les toca nada.
 * - DORSALES (30/12/2026, el analista: «la fuente más fiable es el acta de la
 *   RFEF y si no Opta y Wyscout, mucho más que Transfermarkt»): el acta de la
 *   RFEF no se puede leer (resultados.rfef.es prohíbe a todos los programas en
 *   su robots.txt) y Wyscout no trae dorsal, así que MANDA OPTA: el número con
 *   el que jugó en su partido más reciente (de sus 3 últimos). Transfermarkt
 *   sólo rellena un dorsal VACÍO de quien aún no ha salido en Opta; nunca
 *   cambia uno.
 * - rivals:alturas sigue con su forma (id de BeSoccer → cm): se pone la altura
 *   de Transfermarkt a quien tiene foto de BeSoccer; lo demás se queda.
 * - 3 s entre páginas (lo pide su robots.txt), una página por equipo.
 *
 * Al escribir en la hoja se relee y se comprueba fila a fila (el `success` del
 * servidor no basta).
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

import { cargaHoja, resfuId } from "./rivals-cotejo.mjs";
import { leeDoc, guardaDoc } from "./docs-base.mjs";

const require = createRequire(import.meta.url);
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
require(path.join(RAIZ, "scripts", "cargador-ts.cjs"));
const { TM_EQUIPOS, urlPlantillaTM, leePlantillaTM, emparejaTM } = require(path.join(RAIZ, "lib", "rivals", "transfermarkt.ts"));
const { partidoDe } = require(path.join(RAIZ, "lib", "sala", "modelo.ts"));

const APPS_SCRIPT_URL =
  "https://script.google.com/macros/s/AKfycbxCaJ90F28CYdcLVNnI4RZjyQL5IJlXVunEAobWY-Qr6lUL8No9H1B3RdASk83Z_NUd/exec";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const CACHE = path.join(RAIZ, ".cache", "transfermarkt");
const COPIA_MS = 12 * 3_600_000;

const args = process.argv.slice(2);
const FOTOS = args.includes("--fotos");
const DORSALES = args.includes("--dorsales");
const ALTURAS = args.includes("--alturas");
const REFRESCAR = args.includes("--refrescar");
const SOLO = (() => {
  const i = args.indexOf("--equipo");
  return i >= 0 ? args[i + 1] : null;
})();

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const numero = (v) => {
  const n = Number(String(v ?? "").trim());
  return Number.isFinite(n) && n > 0 ? n : null;
};

let ultimaPeticion = 0;
async function plantilla(riv) {
  const e = TM_EQUIPOS[riv];
  fs.mkdirSync(CACHE, { recursive: true });
  const fichero = path.join(CACHE, `${e.id}.html`);
  if (!REFRESCAR && fs.existsSync(fichero) && Date.now() - fs.statSync(fichero).mtimeMs < COPIA_MS) return leePlantillaTM(fs.readFileSync(fichero, "utf8"));
  const falta = 3200 - (Date.now() - ultimaPeticion);
  if (falta > 0) await espera(falta);
  ultimaPeticion = Date.now();
  const r = await fetch(urlPlantillaTM(e), { headers: { "User-Agent": UA, "Accept-Language": "es-ES,es;q=0.9", Accept: "text/html" }, signal: AbortSignal.timeout(45_000) });
  if (!r.ok) throw new Error(`Transfermarkt ${r.status}`);
  const html = await r.text();
  const jugadores = leePlantillaTM(html);
  if (jugadores.length) fs.writeFileSync(fichero, html);
  return jugadores;
}

/* ------------------------------------------------------------------ */
/*  LA CONFIRMACIÓN DE OPTA (dorsales que cambian)                      */
/* ------------------------------------------------------------------ */

const sinTildes = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
let archivoOpta = null;
/** Jugadores (nombre, dorsal) de sus 3 últimos partidos de Opta. Los partidos acabados se guardan en disco: no cambian. */
async function dorsalesOpta(nombreEquipo) {
  if (!archivoOpta) archivoOpta = ((await leeDoc("opta:directo:archivo")) ?? {}).partidos ?? [];
  const clave = sinTildes(nombreEquipo).replace(/^(cd|cf|ud|ue|ad|sd|fc|ce|real)\s+/, "").split(" ")[0];
  const suyos = archivoOpta.filter((p) => p.estado === "Played" && (p.equipos ?? []).some((e) => sinTildes(e).includes(clave))).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))).slice(0, 3);
  const out = [];
  for (const p of suyos) {
    const fichero = path.join(CACHE, `opta-${p.partido}.json`);
    let lista = null;
    if (fs.existsSync(fichero)) lista = JSON.parse(fs.readFileSync(fichero, "utf8"));
    else {
      const doc = await leeDoc(`opta:directo:${p.partido}`);
      const partido = doc ? partidoDe(doc) : null;
      if (!partido) continue;
      lista = [...partido.jugadores.values()].map((j) => ({ nombre: j.nombre, dorsal: Number(j.dorsal) || null, equipo: (j.lado === "L" ? partido.local.nombre : partido.visitante.nombre) }));
      fs.writeFileSync(fichero, JSON.stringify(lista));
    }
    out.push(...lista.filter((j) => sinTildes(j.equipo).includes(clave)));
  }
  return out;
}
/**
 * El jugador de Opta que es esta fila de la hoja. Estricto (30/12/2026: por
 * apellido solo salían «Fernando Torres» por José David Fernández Torres o
 * «Marc Aznar» por Diego Aznar):
 * - nombre de pila Y apellido final de Opta en el nombre de la hoja (completo o
 *   deportivo), o un apodo de una palabra igual al nombre deportivo («Koke»);
 * - y ningún otro jugador de su equipo en Opta con ese apellido («Manu Sánchez»
 *   16 y «Manuel Sánchez Ruiz» 29 en el Torremolinos: no se toca).
 * Devuelve el dorsal de su partido más reciente.
 */
function optaDe(fila, opta) {
  const tk = (n) => sinTildes(n).split(/[^a-z]+/).filter((t) => t.length > 1);
  const tokens = new Set([...tk(fila.JUGADOR), ...tk(fila["NOMBRE DEPORTIVO"])]);
  const deportivo = tk(fila["NOMBRE DEPORTIVO"] || fila.JUGADOR);
  const porNombre = new Map();
  for (const j of opta) if (j.dorsal && !porNombre.has(j.nombre)) porNombre.set(j.nombre, j);
  const todos = [...porNombre.values()];
  const cand = todos.filter((j) => {
    const t = tk(j.nombre);
    if (t.length === 1) return deportivo.length === 1 && deportivo[0] === t[0] || (deportivo[0] === t[0] && deportivo.length <= 2);
    return t.length > 1 && tokens.has(t[0]) && tokens.has(t[t.length - 1]);
  });
  if (cand.length !== 1) return null;
  const elegido = cand[0];
  const apellido = tk(elegido.nombre).slice(-1)[0];
  if (tk(elegido.nombre).length > 1 && todos.some((j) => j.nombre !== elegido.nombre && tk(j.nombre).includes(apellido))) return null;
  return elegido;
}

async function escribeFila(fila, intentos = 3) {
  let ultimo = null;
  for (let i = 0; i < intentos; i++) {
    if (i) await espera(2000 * i);
    try {
      const r = await fetch(APPS_SCRIPT_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "guardarRivalJugador", player: fila }) });
      const texto = await r.text();
      let leido;
      try {
        leido = JSON.parse(texto);
      } catch {
        throw new Error(`La hoja no ha devuelto JSON: ${texto.slice(0, 120)}`);
      }
      if (!leido.success) throw new Error(String(leido.error ?? "guardado rechazado"));
      return;
    } catch (error) {
      ultimo = error;
    }
  }
  throw ultimo;
}

async function main() {
  const hoja = await cargaHoja();
  const equipos = Object.keys(TM_EQUIPOS).filter((riv) => !SOLO || riv === SOLO);
  const cambiosDorsal = [];
  const fotos = [];
  const alturas = {};
  let parejasTotal = 0, dudosasTotal = 0, filasTotal = 0, fallos = 0;

  for (const riv of equipos) {
    const filas = hoja.filter((f) => f.ID_EQUIPO === riv && f.JUGADOR && String(f.ESTADO ?? "").toUpperCase() !== "NO EN PLANTILLA");
    if (!filas.length) continue;
    filasTotal += filas.length;
    /* 1) Opta: el dorsal con el que ha jugado en su último partido (3 últimos). Manda. */
    let opta = [];
    try {
      opta = await dorsalesOpta(TM_EQUIPOS[riv].nombre);
    } catch {
      opta = [];
    }
    const conOpta = new Set();
    for (const fila of filas) {
      const o = optaDe(fila, opta);
      if (!o) continue;
      conOpta.add(fila.ID_JUGADOR);
      const viejo = numero(fila.DORSAL);
      if (o.dorsal !== viejo) cambiosDorsal.push({ riv, nombre: fila["NOMBRE DEPORTIVO"] || fila.JUGADOR, viejo, nuevo: o.dorsal, ok: "Opta", deOpta: o.nombre, fila: { ...fila, DORSAL: o.dorsal } });
    }
    /* 2) Transfermarkt: fotos vacías, alturas y sólo el dorsal vacío de quien aún no ha salido en Opta. */
    let jugadores = [];
    try {
      jugadores = await plantilla(riv);
    } catch (error) {
      console.log(`${riv}: Transfermarkt no ha dado la plantilla (${error.message}).`);
    }
    if (!jugadores.length) {
      fallos++;
      console.log(`${riv} ${TM_EQUIPOS[riv].nombre}: ${conOpta.size} con dorsal de Opta · sin Transfermarkt`);
      continue;
    }
    const { parejas, dudosas } = emparejaTM(filas, jugadores);
    parejasTotal += parejas.length;
    dudosasTotal += dudosas.length;
    for (const { fila, tm } of parejas) {
      const nombre = fila["NOMBRE DEPORTIVO"] || fila.JUGADOR;
      if (!conOpta.has(fila.ID_JUGADOR) && numero(fila.DORSAL) == null && tm.dorsal != null) cambiosDorsal.push({ riv, nombre, viejo: null, nuevo: tm.dorsal, ok: "hueco", fila: { ...fila, DORSAL: tm.dorsal } });
      if (!String(fila.FOTO ?? "").trim() && tm.foto) fotos.push({ riv, nombre, foto: tm.foto, fila: { ...fila, FOTO: tm.foto } });
      const id = resfuId(fila.FOTO);
      if (id && tm.altura) alturas[id] = tm.altura;
    }
    console.log(`${riv} ${TM_EQUIPOS[riv].nombre}: ${conOpta.size} con dorsal de Opta · ${parejas.length} de ${filas.length} en Transfermarkt${dudosas.length ? ` · ${dudosas.length} sin dos señales` : ""}`);
  }

  for (const c of cambiosDorsal) console.log(`  dorsal ${c.riv} ${String(c.nombre).padEnd(26)} ${c.viejo ?? "—"} -> ${c.nuevo}  ${c.ok === "Opta" ? `(Opta, su último partido: ${c.deOpta})` : "(estaba vacío; Transfermarkt, aún sin jugar)"}`);
  const dorsalesSeguros = cambiosDorsal;
  for (const f of fotos) console.log(`  foto   ${f.riv} ${f.nombre}`);

  /* Alturas: se juntan con las que había (forma de siempre: id de BeSoccer → cm). */
  let alturasCambiadas = 0;
  if (ALTURAS && Object.keys(alturas).length) {
    const antes = (await leeDoc("rivals:alturas")) ?? {};
    const porId = { ...(antes.porId ?? {}) };
    for (const [id, cm] of Object.entries(alturas)) if (porId[id] !== cm) {
      porId[id] = cm;
      alturasCambiadas++;
    }
    if (alturasCambiadas) await guardaDoc("rivals:alturas", "rivals", { ...antes, porId, actualizado: new Date().toISOString(), fuente: "transfermarkt" });
  }

  const escribir = [...(DORSALES ? dorsalesSeguros : []), ...(FOTOS ? fotos.filter((f) => !dorsalesSeguros.some((d) => d.fila.ID_JUGADOR === f.fila.ID_JUGADOR)) : [])];
  let hechos = 0;
  for (const c of escribir) {
    try {
      /* La fila entera con el dato nuevo: el Apps Script escribe columna a columna lo que le llega. */
      const base = dorsalesSeguros.find((d) => d.fila.ID_JUGADOR === c.fila.ID_JUGADOR);
      const fotoDe = fotos.find((f) => f.fila.ID_JUGADOR === c.fila.ID_JUGADOR);
      const fila = { ...c.fila, ...(DORSALES && base ? { DORSAL: base.nuevo } : {}), ...(FOTOS && fotoDe ? { FOTO: fotoDe.foto } : {}) };
      await escribeFila(fila);
      hechos++;
    } catch (error) {
      console.log(`  FALLA ${c.riv} ${c.nombre}: ${error.message}`);
    }
    await espera(700);
  }
  let comprobado = "";
  if (escribir.length) {
    const despues = new Map((await cargaHoja()).map((f) => [f.ID_JUGADOR, f]));
    const mal = escribir.filter((c) => {
      const f = despues.get(c.fila.ID_JUGADOR);
      if (!f) return true;
      const d = dorsalesSeguros.find((x) => x.fila.ID_JUGADOR === c.fila.ID_JUGADOR);
      const fo = fotos.find((x) => x.fila.ID_JUGADOR === c.fila.ID_JUGADOR);
      if (DORSALES && d && numero(f.DORSAL) !== d.nuevo) return true;
      if (FOTOS && fo && String(f.FOTO ?? "").trim() !== fo.foto) return true;
      return false;
    });
    comprobado = mal.length ? ` · ${mal.length} NO han quedado en la hoja` : " · comprobado en la hoja";
  }

  const partes = [`${parejasTotal} de ${filasTotal} jugadores emparejados con Transfermarkt`];
  partes.push(`${dorsalesSeguros.length} dorsal(es) ${DORSALES ? "escritos" : "por escribir"} (Opta manda; Transfermarkt sólo huecos)`);
  partes.push(`${fotos.length} foto(s) vacía(s) ${FOTOS ? "rellenadas" : "por rellenar"}`);
  if (ALTURAS) partes.push(`${alturasCambiadas} altura(s) al día`);
  if (dudosasTotal) partes.push(`${dudosasTotal} sin dos señales (sin tocar)`);
  if (fallos) partes.push(`${fallos} equipo(s) sin plantilla`);
  console.log(`RESUMEN: ${partes.join(" · ")}${escribir.length ? ` · ${hechos} de ${escribir.length} escritos${comprobado}` : ""}`);
  /* Que un equipo no conteste no es un fallo de la noche: se reintenta en la próxima pasada. */
  process.exitCode = fallos === equipos.length && equipos.length > 0 ? 1 : 0;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
