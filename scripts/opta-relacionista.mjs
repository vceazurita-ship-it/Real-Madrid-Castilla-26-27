/**
 * EL FILTRO RELACIONISTA DE TODA LA LIGA (24/12/2026).
 *
 * Idea de X (@AlexDeLlano, «Tres filtros estadísticos para cazar a un equipo
 * relacionista», a raíz del vídeo de @migquintana): seis métricas de pase con
 * umbral, en tres filtros, medidas en las 5 grandes ligas. Aquí, las mismas
 * seis para los 40 equipos de Primera RFEF, desde el evento a evento de Opta
 * que ya guarda el directo (`opta:directo:<partido>`, uno por partido, y la
 * lista en `opta:directo:archivo`). NO pide nada nuevo a Opta.
 *
 *   node scripts/opta-relacionista.mjs              lee los partidos de la base (con la copia de .cache/docs-base) y sube opta:relacionista
 *   node scripts/opta-relacionista.mjs --en-seco    igual, pero deja el documento en .cache/opta y no sube nada
 *   node scripts/opta-relacionista.mjs --solo-copia sin tocar la base: sólo los partidos que ya hay en .cache/docs-base (implica --en-seco)
 *
 * Coordenadas de Opta: x 0-100 hacia la portería rival, y 0-100 de banda a
 * banda, siempre desde el equipo que hace la acción. A metros con un campo de
 * 105 × 68 (x · 1,05; y · 0,68).
 *
 * DEFINICIONES (las mismas que cuenta la ayuda de la pantalla):
 *   Pase en jugada   Pass / BlockedPass / OffsidePass con punto final, que no
 *                    sea saque de banda ni de puerta y que no sea el primero
 *                    tras una reanudación señalada (córner, falta, fuera de
 *                    juego, tarjeta): así se quitan córners y faltas sacadas.
 *   Posesión         tira de acciones de un equipo hasta que el rival hace una
 *                    acción con balón, se para el juego o hay remate (los
 *                    duelos perdidos del rival no la cortan; como lib/sala/pases.ts).
 *   01a pase         longitud media de los pases en jugada (m).
 *   01b rapidas      % del TOTAL de pases en jugada que son cortos (< 15 m) y los da un jugador
 *                    que recibió ese balón (pase completado de un compañero
 *                    en la misma posesión) menos de 3 s antes. Opta da el
 *                    segundo entero: «< 3 s» es una diferencia de 0, 1 o 2.
 *   02a anchura      en las posesiones largas (8 pases o más), la desviación
 *                    típica (m) de la posición a lo ancho de todas sus
 *                    acciones y destinos de pase; media de esas posesiones.
 *                    La lámina no publica su fórmula: la escala se parece
 *                    (13-16 m), pero se compara mejor con la liga.
 *   02b mismoLado    de cada dos pases en jugada seguidos de la misma posesión,
 *                    % en que los dos salen del mismo lado del campo (mitad
 *                    izquierda o derecha, y < 50 o ≥ 50).
 *   03a cambios      % de pases en jugada que cruzan más de 35 m a lo ancho,
 *                    sin contar los que acaban en el área rival (centros).
 *   03b largos       % de pases en jugada de 32 m o más (el «balón largo» de
 *                    Opta: 35 yardas).
 *
 * Documento `opta:relacionista` (~40 KB): por equipo, la suma de la temporada
 * y la de cada partido (para «últimos 5»), su grupo (1 = el del Castilla) y las
 * definiciones. Copia por partido en .cache/opta/relacionista-partidos.json.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = process.cwd();
const CACHE = path.join(RAIZ, ".cache", "opta");
const COPIA_BASE = path.join(RAIZ, ".cache", "docs-base");
const COPIA = path.join(CACHE, "relacionista-partidos.json");
const SOLO_COPIA = process.argv.includes("--solo-copia");
const EN_SECO = SOLO_COPIA || process.argv.includes("--en-seco");
const DOC = "opta:relacionista";
const CASTILLA_OPTA = "3kibouup3gxwnnxp3vhz83af7";
/* Sube si cambian las cuentas: la copia por partido se rehace. */
const VERSION = 1;

const PASES = new Set(["Pass", "BlockedPass", "OffsidePass"]);
/** Del rival, sin quitarle el balón al que lo tiene (lib/sala/pases.ts). */
const SIN_POSESION = new Set(["Aerial", "Challenge", "AttemptedTackle", "PenaltyFaced"]);
/** Reanudaciones señaladas: cortan la posesión y el pase siguiente es a balón parado. */
const PARADA = new Set(["Corner", "FreeKick", "Foul", "Card", "OffsideProvoked"]);
const TIROS = new Set(["Goal", "AttemptSaved", "Miss", "Post", "PenaltyGoal"]);
const POSESION_LARGA = 8;
const CORTO_M = 15;
const RAPIDO_S = 3;
const CAMBIO_M = 35;
const LARGO_M = 32;

/** Contadores sumables de un equipo en un partido (orden fijo: va así al documento). */
export const CONTADORES = ["pases", "metros", "rapidas", "pares", "mismoLado", "posLargas", "anchura", "cambios", "largos"];

const m = (dx, dy) => Math.hypot(dx * 1.05, dy * 0.68);
const clampY = (y) => Math.max(0, Math.min(100, y));

/** Los contadores de los dos equipos de un partido. */
export function cuentaPartido(doc) {
  const t = doc?.eventos;
  if (!t?.cols || !Array.isArray(t.filas)) return null;
  const c = (n) => t.cols.indexOf(n);
  const [iT, iP, iS, iTi, iJ, iR, iX, iY, iFX, iFY, iOk, iSa] = ["teamId", "parte", "segundo", "tipo", "jugadorId", "receptorId", "x", "y", "finX", "finY", "ok", "saque"].map(c);
  const evs = t.filas
    .map((f, i) => ({ i, team: String(f[iT] ?? ""), parte: Number(f[iP]) || 0, s: Number(f[iS]) || 0, tipo: String(f[iTi] ?? ""), j: String(f[iJ] ?? ""), r: String(f[iR] ?? ""), x: Number(f[iX]), y: Number(f[iY]), fx: f[iFX] == null ? null : Number(f[iFX]), fy: f[iFY] == null ? null : Number(f[iFY]), ok: Number(f[iOk]) === 1, saque: String(f[iSa] ?? "") }))
    .filter((e) => e.team && Number.isFinite(e.x) && Number.isFinite(e.y))
    .sort((a, b) => a.parte - b.parte || a.s - b.s || a.i - b.i);
  const porEquipo = new Map();
  const de = (team) => {
    let o = porEquipo.get(team);
    if (!o) porEquipo.set(team, (o = Object.fromEntries(CONTADORES.map((k) => [k, 0]))));
    return o;
  };
  let pos = null;
  let trasParada = false;
  let parte = -1;
  const cierra = () => {
    if (pos && pos.nPases >= POSESION_LARGA && pos.ys.length >= 3) {
      const med = pos.ys.reduce((a, b) => a + b, 0) / pos.ys.length;
      const sd = Math.sqrt(pos.ys.reduce((a, b) => a + (b - med) ** 2, 0) / pos.ys.length);
      const o = de(pos.team);
      o.posLargas += 1;
      o.anchura += sd;
    }
    pos = null;
  };
  for (const e of evs) {
    if (e.parte !== parte) {
      cierra();
      parte = e.parte;
      trasParada = false;
    }
    if (PARADA.has(e.tipo)) {
      cierra();
      trasParada = true;
      continue;
    }
    if (SIN_POSESION.has(e.tipo)) continue;
    if (!pos || pos.team !== e.team) {
      cierra();
      pos = { team: e.team, nPases: 0, ys: [], ultimo: null, ladoAnterior: null };
    }
    pos.ys.push(clampY(e.y) * 0.68);
    if (PASES.has(e.tipo) && e.fx != null && e.fy != null) {
      const enJuego = !e.saque && !trasParada;
      trasParada = false;
      const ok = e.tipo === "Pass" && e.ok;
      if (ok) pos.ys.push(clampY(e.fy) * 0.68);
      pos.nPases += 1;
      if (enJuego) {
        const o = de(e.team);
        const largo = m(e.fx - e.x, e.fy - e.y);
        o.pases += 1;
        o.metros += largo;
        if (largo < CORTO_M && pos.ultimo && pos.ultimo.r === e.j && e.s - pos.ultimo.s < RAPIDO_S) o.rapidas += 1;
        const lado = e.y >= 50 ? 1 : 0;
        if (pos.ladoAnterior != null) {
          o.pares += 1;
          if (pos.ladoAnterior === lado) o.mismoLado += 1;
        }
        pos.ladoAnterior = lado;
        /* Un centro al segundo palo cruza 35 m pero no es cambiar el juego: fuera los que acaban en el área. */
        const alArea = e.fx >= 83 && e.fy >= 21.1 && e.fy <= 78.9;
        if (Math.abs(e.fy - e.y) * 0.68 > CAMBIO_M && !alArea) o.cambios += 1;
        if (largo >= LARGO_M) o.largos += 1;
      } else pos.ladoAnterior = null;
      pos.ultimo = ok && e.r ? { r: e.r, s: e.s } : null;
      continue;
    }
    if (e.saque) trasParada = false;
    if (TIROS.has(e.tipo)) cierra();
  }
  cierra();
  const r1 = (v) => Math.round(v * 10) / 10;
  return Object.fromEntries([...porEquipo].map(([k, o]) => [k, CONTADORES.map((c2) => (c2 === "metros" || c2 === "anchura" ? r1(o[c2]) : o[c2]))]));
}

/* ---------- lectura ---------- */

function leeCopiaBase(clave) {
  try {
    return JSON.parse(fs.readFileSync(path.join(COPIA_BASE, `${encodeURIComponent(clave)}.json`), "utf8")).data ?? null;
  } catch {
    return null;
  }
}

async function principal() {
  fs.mkdirSync(CACHE, { recursive: true });
  const base = SOLO_COPIA ? null : await import("./docs-base.mjs");
  if (base && !base.baseConfigurada()) throw new Error("No hay llaves de la base (ni DATOS_PG_URL): usa --solo-copia.");
  const leeVarios = async (claves) => {
    if (!base) return Object.fromEntries(claves.map((k) => [k, leeCopiaBase(k)]));
    return base.leeDocs(claves);
  };
  const archivo = (await leeVarios(["opta:directo:archivo"]))["opta:directo:archivo"];
  const lista = (archivo?.partidos ?? []).filter((p) => p?.partido && (p.equipos ?? []).length >= 2 && (p.estado == null || p.estado === "" || /played|full|final|finished/i.test(String(p.estado))));
  if (!lista.length) throw new Error("Sin opta:directo:archivo (o sin partidos terminados).");

  let copia = {};
  try {
    copia = JSON.parse(fs.readFileSync(COPIA, "utf8"));
  } catch {
    copia = {};
  }
  const faltan = lista.filter((p) => copia[p.partido]?.v !== VERSION);
  console.log(`Partidos terminados: ${lista.length}; por contar: ${faltan.length}.`);
  for (let i = 0; i < faltan.length; i += 10) {
    const lote = faltan.slice(i, i + 10);
    const docs = await leeVarios(lote.map((p) => `opta:directo:${p.partido}`));
    for (const p of lote) {
      const d = docs[`opta:directo:${p.partido}`];
      if (!d) continue;
      const cuenta = cuentaPartido(d);
      if (!cuenta || Object.keys(cuenta).length < 2) continue;
      const nombres = Object.fromEntries((d.equipos?.filas ?? []).map((f) => [String(f[d.equipos.cols.indexOf("teamId")]), String(f[d.equipos.cols.indexOf("equipo")])]));
      copia[p.partido] = { v: VERSION, fecha: String(p.fecha ?? d.fecha ?? "").slice(0, 10), nombres, cuenta };
    }
    fs.writeFileSync(COPIA, JSON.stringify(copia));
    process.stdout.write(`  ${Math.min(i + 10, faltan.length)}/${faltan.length}\r`);
  }
  console.log("");

  /* Equipos, sus partidos y los grupos (quién juega con quién; 1 = el del Castilla). */
  const equipos = new Map();
  const vecinos = new Map();
  const vale = lista.filter((p) => copia[p.partido]?.v === VERSION);
  for (const p of vale) {
    const g = copia[p.partido];
    const ids = Object.keys(g.cuenta);
    for (const id of ids) {
      let e = equipos.get(id);
      if (!e) equipos.set(id, (e = { teamId: id, nombre: g.nombres[id] ?? id, partidos: [] }));
      e.partidos.push([g.fecha, p.partido, ...g.cuenta[id]]);
      if (!vecinos.has(id)) vecinos.set(id, new Set());
      for (const o of ids) if (o !== id) vecinos.get(id).add(o);
    }
  }
  const grupo = new Map();
  let ng = 0;
  for (const inicio of [CASTILLA_OPTA, ...vecinos.keys()]) {
    if (!vecinos.has(inicio) || grupo.has(inicio)) continue;
    ng += 1;
    const pila = [inicio];
    while (pila.length) {
      const x = pila.pop();
      if (grupo.has(x)) continue;
      grupo.set(x, ng);
      for (const y of vecinos.get(x) ?? []) if (!grupo.has(y)) pila.push(y);
    }
  }
  const doc = {
    actualizado: new Date().toISOString(),
    version: VERSION,
    contadores: CONTADORES,
    umbrales: { posesionLarga: POSESION_LARGA, cortoM: CORTO_M, rapidoS: RAPIDO_S, cambioM: CAMBIO_M, largoM: LARGO_M },
    partidos: vale.length,
    hasta: vale.reduce((acc, p) => (copia[p.partido].fecha > acc ? copia[p.partido].fecha : acc), ""),
    soloCopia: SOLO_COPIA,
    equipos: [...equipos.values()].map((e) => ({ ...e, partidos: e.partidos.sort((a, b) => String(a[0]).localeCompare(String(b[0]))), grupo: grupo.get(e.teamId) ?? 0, castilla: e.teamId === CASTILLA_OPTA })),
  };
  fs.writeFileSync(path.join(CACHE, "opta-relacionista.json"), JSON.stringify(doc));
  console.log(`Relacionista: ${doc.partidos} partidos, ${doc.equipos.length} equipos, ${Math.round(JSON.stringify(doc).length / 1024)} KB → .cache/opta/opta-relacionista.json`);

  /* Resumen en pantalla: la temporada de cada equipo. */
  const fila = (e) => {
    const s = Object.fromEntries(CONTADORES.map((k, i) => [k, e.partidos.reduce((a, p) => a + (Number(p[i + 2]) || 0), 0)]));
    const pct = (a, b) => (b ? ((a / b) * 100).toFixed(1) : "—");
    return `${e.nombre.padEnd(28)} g${e.grupo} pj ${String(e.partidos.length).padStart(2)}  pase ${(s.metros / s.pases).toFixed(1)} m  rápidas ${pct(s.rapidas, s.pases)} %  anchura ${(s.anchura / Math.max(1, s.posLargas)).toFixed(1)} m (${s.posLargas})  mismo lado ${pct(s.mismoLado, s.pares)} %  cambios ${pct(s.cambios, s.pases)} %  largos ${pct(s.largos, s.pases)} %`;
  };
  for (const e of [...doc.equipos].sort((a, b) => a.grupo - b.grupo || a.nombre.localeCompare(b.nombre))) console.log(fila(e));

  if (EN_SECO) {
    console.log("En seco: no se sube nada.");
    return;
  }
  await base.guardaDoc(DOC, "opta", doc);
  console.log(`Subido ${DOC}.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  principal()
    .then(() => process.exit(0))
    .catch((e) => {
      console.error(String(e?.message ?? e));
      process.exit(1);
    });
}
