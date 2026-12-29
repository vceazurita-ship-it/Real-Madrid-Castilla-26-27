/**
 * HUELLA TÁCTICA (14/11/2026, idea de F. Sosa · The Eye Intelligence Unit).
 *
 * Dónde toca cada equipo de Primera RFEF más y menos balón que el equipo
 * medio de su grupo. Lee el evento a evento de todos los partidos guardados
 * (`opta:directo:<partido>`, tabla `eventos`) y deja `opta:huella`:
 *
 *   { actualizado, mx, my, partidos, equipos: [{ teamId, nombre, grupo,
 *     castilla, partidos, toques, campoRival, malla: number[mx*my] }] }
 *
 * · Toque = la misma regla que el directo (lib/opta-directo-mapas.ts esToque):
 *   todo evento con sitio salvo falta, córner concedido, regateado, entrada
 *   fallida y falta cometida.
 * · Opta da la x de cada evento con su equipo atacando hacia x = 100.
 * · malla = recuento de toques por celda (mx a lo largo, my a lo ancho);
 *   la pantalla suaviza y compara con la media del grupo.
 * · grupo = componentes conexas de quién juega con quién (Opta no lo dice);
 *   el del Castilla es el 1.
 *
 * 07/12/2026: en la misma pasada (sin bajar nada más) deja también
 * `opta:posesion-liga`, la media de la categoría de «Posesión y secuencias»
 * (Análisis de datos): posesión por zona y cifras de las secuencias de cada
 * equipo, y su media (lib/data-analisis/posesion-secuencias.ts). Si esa parte
 * falla, la huella se guarda igual.
 *
 * Uso: node --env-file=.env.local scripts/opta-huella.mjs [--fichero <carpeta>]
 */
import { createRequire } from "node:module";
const requiere = createRequire(import.meta.url);
const { createClient } = requiere("../lib/datos/cliente.cjs");
const { leeDoc } = await import("./docs-base.mjs");

/* La posesión por zona (07/12/2026): las mismas cuentas que la pantalla. */
let posesion = null;
try {
  const { partidoDe } = requiere("../lib/sala/modelo.ts");
  const P = requiere("../lib/data-analisis/posesion-secuencias.ts");
  posesion = { partidoDe, P, porEquipo: new Map(), partidos: 0 };
} catch (e) {
  console.log(`Posesión por zona: no se ha podido cargar (${e.message}); sólo la huella.`);
}

const CASTILLA = "3kibouup3gxwnnxp3vhz83af7";
const MX = 30;
const MY = 20;
const NO_ES_TOQUE = new Set(["FreeKick", "Corner", "Challenge", "AttemptedTackle", "Foul"]);

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
const A_FICHERO = process.argv.includes("--fichero") ? process.argv[process.argv.indexOf("--fichero") + 1] : null;

async function claves() {
  const salida = [];
  for (let desde = 0; ; desde += 500) {
    const { data, error } = await sb.from("app_documents").select("key").like("key", "opta:directo:%").order("key").range(desde, desde + 499);
    if (error) throw new Error(error.message);
    salida.push(...data.map((d) => d.key).filter((k) => k !== "opta:directo:archivo"));
    if (data.length < 500) break;
  }
  return salida;
}

const equipos = new Map();
const vecinos = new Map();
const une = (x, y) => {
  if (!vecinos.has(x)) vecinos.set(x, new Set());
  if (!vecinos.has(y)) vecinos.set(y, new Set());
  vecinos.get(x).add(y);
  vecinos.get(y).add(x);
};

let partidos = 0;
for (const key of await claves()) {
  /* 29/12/2026: con la copia por sello de docs-base (sólo baja lo que ha
     cambiado): antes bajaba cada semana todos los opta:directo:* enteros, los
     documentos que más gastaban de la cuota de Supabase. */
  const doc = await leeDoc(key);
  const ev = doc?.eventos;
  const eq = doc?.equipos;
  if (!ev?.cols || !Array.isArray(ev.filas) || ev.filas.length < 200 || !eq?.cols) continue;
  /* Sólo partidos acabados: un directo a medias pesaría menos que el resto. */
  if (!/played|full/i.test(String(doc.estado ?? ""))) continue;
  const iE = (n) => eq.cols.indexOf(n);
  const delPartido = eq.filas.map((f) => ({ teamId: String(f[iE("teamId")]), nombre: String(f[iE("equipo")] ?? "") }));
  if (delPartido.length !== 2) continue;
  partidos += 1;
  une(delPartido[0].teamId, delPartido[1].teamId);
  if (posesion) {
    try {
      const p = posesion.partidoDe(doc);
      if (p) {
        const r = posesion.P.posesionesDe(p);
        posesion.partidos += 1;
        for (const [lado, eq] of [["L", p.local], ["V", p.visitante]]) {
          if (!posesion.porEquipo.has(eq.teamId)) posesion.porEquipo.set(eq.teamId, { teamId: eq.teamId, nombre: delPartido.find((d) => d.teamId === eq.teamId)?.nombre || eq.nombre, resumenes: [] });
          posesion.porEquipo.get(eq.teamId).resumenes.push(r[lado]);
        }
      }
    } catch (e) {
      console.log(`Posesión por zona: ${key} no sale (${e.message}).`);
    }
  }
  for (const { teamId, nombre } of delPartido) {
    if (!equipos.has(teamId)) equipos.set(teamId, { teamId, nombre, partidos: 0, toques: 0, rival: 0, malla: new Array(MX * MY).fill(0), zonas: Array.from({ length: 9 }, () => new Map()) });
    const e = equipos.get(teamId);
    e.partidos += 1;
    if (nombre) e.nombre = nombre;
  }
  const i = (n) => ev.cols.indexOf(n);
  const [cT, cTipo, cX, cY, cJ] = [i("teamId"), i("tipo"), i("x"), i("y"), i("jugadorId")];
  /* Nombres del partido, para decir quién toca en cada zona (14/11/2026, expertos). */
  const jug = doc.jugadores;
  const nombres = new Map(jug?.cols ? jug.filas.map((f) => [String(f[jug.cols.indexOf("playerId")]), String(f[jug.cols.indexOf("jugador")] ?? "")]) : []);
  for (const f of ev.filas) {
    const e = equipos.get(String(f[cT]));
    if (!e || NO_ES_TOQUE.has(f[cTipo])) continue;
    const x = Number(f[cX]);
    const y = Number(f[cY]);
    if (!Number.isFinite(x) || !Number.isFinite(y) || (x === 0 && y === 0)) continue;
    const gx = Math.min(MX - 1, Math.max(0, Math.floor((x / 100) * MX)));
    const gy = Math.min(MY - 1, Math.max(0, Math.floor((y / 100) * MY)));
    e.malla[gy * MX + gx] += 1;
    e.toques += 1;
    /* Zona 3 × 3 (tercio × carril) y quién toca ahí. */
    const nombreJ = nombres.get(String(f[cJ] ?? ""));
    if (nombreJ) {
      const z = Math.min(2, Math.max(0, Math.floor((y / 100) * 3))) * 3 + Math.min(2, Math.max(0, Math.floor((x / 100) * 3)));
      e.zonas[z].set(nombreJ, (e.zonas[z].get(nombreJ) ?? 0) + 1);
    }
    if (x > 50) e.rival += 1;
  }
}

/* Grupos: el del Castilla, el 1. */
const grupo = new Map();
let n = 0;
const orden = [CASTILLA, ...[...vecinos.keys()].filter((k) => k !== CASTILLA)];
for (const inicio of orden) {
  if (!vecinos.has(inicio) || grupo.has(inicio)) continue;
  n += 1;
  const pila = [inicio];
  while (pila.length) {
    const x = pila.pop();
    if (grupo.has(x)) continue;
    grupo.set(x, n);
    for (const y of vecinos.get(x) ?? []) if (!grupo.has(y)) pila.push(y);
  }
}

const lista = [...equipos.values()]
  .filter((e) => e.toques > 0)
  .map((e) => ({
    teamId: e.teamId,
    nombre: e.nombre,
    grupo: grupo.get(e.teamId) ?? 0,
    castilla: e.teamId === CASTILLA,
    partidos: e.partidos,
    toques: e.toques,
    campoRival: e.rival / e.toques,
    malla: e.malla,
    /* Los tres que más tocan en cada zona 3 × 3 (índice = carril × 3 + tercio). */
    quien: e.zonas.map((m) => [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n]) => n)),
  }))
  .sort((a, b) => b.campoRival - a.campoRival);

const salida = { actualizado: new Date().toISOString(), mx: MX, my: MY, partidos, equipos: lista };
if (A_FICHERO) {
  const fs = await import("node:fs");
  fs.mkdirSync(A_FICHERO, { recursive: true });
  fs.writeFileSync(`${A_FICHERO}/opta-huella.json`, JSON.stringify(salida));
} else {
  const { error } = await sb.from("app_documents").upsert({ key: "opta:huella", kind: "opta", data: salida, updated_at: salida.actualizado }, { onConflict: "key" });
  if (error) throw new Error(error.message);
}
if (posesion?.partidos) {
  try {
    const liga = posesion.P.docPosesionLiga([...posesion.porEquipo.values()], posesion.partidos, salida.actualizado);
    if (A_FICHERO) {
      const fs = await import("node:fs");
      fs.writeFileSync(`${A_FICHERO}/opta-posesion-liga.json`, JSON.stringify(liga));
    } else {
      const { error } = await sb.from("app_documents").upsert({ key: posesion.P.DOC_POSESION_LIGA, kind: "opta", data: liga, updated_at: liga.actualizado }, { onConflict: "key" });
      if (error) throw new Error(error.message);
    }
    console.log(`Posesión por zona: ${liga.media.equipos} equipos con 3 partidos o más (${posesion.partidos} partidos).`);
  } catch (e) {
    console.log(`Posesión por zona: no se ha guardado (${e.message}).`);
  }
}
const g1 = lista.filter((e) => e.grupo === 1).length;
console.log(`Huella: ${partidos} partidos, ${lista.length} equipos (${g1} en el grupo del Castilla).`);
process.exit(0);
