/**
 * COTEJO DE «POSESIÓN Y SECUENCIAS» (07/12/2026). Sólo lectura.
 *
 * Saca, para un equipo y sus partidos, las mismas cifras que la pantalla
 * (Análisis de datos → Nuestro equipo → Partido en el campo → «Posesión y
 * secuencias»), con las cuentas de lib/data-analisis/posesion-secuencias.ts, y
 * las coteja partido a partido con lo oficial de Opta (Poss% y Sequences de la
 * tabla `equipos` de cada documento).
 *
 *   node --env-file=.env.local scripts/posesion-cotejo.mjs
 *        [--equipo "Real Madrid II"] [--partido <id>]
 *        [--copia .cache/copias/datos-AAAA-MM-DD.json.gz]   (sin bajar nada)
 *        [--liga]   (con --copia: la media de la categoría, como opta:posesion-liga)
 *
 * Sin --copia baja de la base sólo los documentos de ese equipo (~220 KB cada uno).
 */
import fs from "node:fs";
import zlib from "node:zlib";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { partidoDe } = require("../lib/sala/modelo.ts");
const P = require("../lib/data-analisis/posesion-secuencias.ts");

const arg = (n) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : null);
const EQUIPO = arg("--equipo") ?? "Real Madrid II";
const PARTIDO = arg("--partido");
const COPIA = arg("--copia");

let docs; /* key → data */
let archivo;
if (COPIA) {
  const j = JSON.parse(zlib.gunzipSync(fs.readFileSync(COPIA)).toString("utf8"));
  docs = new Map(j.app_documents.filter((d) => d.key.startsWith("opta:directo:")).map((d) => [d.key, d.data]));
  archivo = docs.get("opta:directo:archivo");
} else {
  const { createClient } = require("../lib/datos/cliente.cjs");
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
  const lee = async (key) => {
    const { data, error } = await sb.from("app_documents").select("data").eq("key", key).maybeSingle();
    if (error) throw new Error(`${key}: ${error.message}`);
    return data?.data ?? null;
  };
  archivo = await lee("opta:directo:archivo");
  docs = new Map();
  const ids = (archivo?.partidos ?? []).filter((p) => (PARTIDO ? p.partido === PARTIDO : (p.equipos ?? []).includes(EQUIPO))).map((p) => p.partido);
  for (const id of ids) docs.set(`opta:directo:${id}`, await lee(`opta:directo:${id}`));
}

const terminado = (p) => p?.estado == null || p.estado === "" || /played|full|final|finished/i.test(String(p.estado));
const pct = (v) => (v == null ? "  ·  " : `${(v * 100).toFixed(1).padStart(5)}`);

/** El lado del equipo en un documento (por el nombre de Opta) y su fila de cifras oficiales. */
function ladoDe(doc, nombre) {
  const eq = doc?.equipos;
  if (!eq?.cols) return null;
  const c = (n) => eq.cols.indexOf(n);
  const filas = [...eq.filas].sort((a, b) => Number(String(b[c("campo")]).toUpperCase() === "HOME") - Number(String(a[c("campo")]).toUpperCase() === "HOME"));
  const i = filas.findIndex((f) => String(f[c("equipo")]) === nombre);
  if (i < 0) return null;
  const oficial = (f, n) => (c(n) < 0 ? null : f[c(n)]);
  return { lado: i === 0 ? "L" : "V", poss: oficial(filas[i], "Poss%"), seq: oficial(filas[i], "Sequences"), rival: String(filas[1 - i][c("equipo")]) };
}

const lista = (archivo?.partidos ?? [])
  .filter((p) => terminado(p) && (PARTIDO ? p.partido === PARTIDO : (p.equipos ?? []).includes(EQUIPO)))
  .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));

const resumenes = [];
console.log(`\n${EQUIPO} · ${lista.length} partidos\n`);
console.log("fecha       rival                      posesiones (Opta seq)  posesión % (Opta Poss%)");
for (const e of lista) {
  const doc = docs.get(`opta:directo:${e.partido}`);
  const l = ladoDe(doc, EQUIPO);
  const p = doc && partidoDe(doc);
  if (!l || !p) {
    console.log(`${e.fecha}  (sin documento)`);
    continue;
  }
  const r = P.posesionesDe(p)[l.lado];
  resumenes.push(r);
  const a = P.agrega([r]);
  console.log(`${e.fecha}  ${l.rival.padEnd(26)} ${String(r.posesiones.length).padStart(5)} (${String(l.seq ?? "·").padStart(3)})            ${pct(a.cuotaTotal)} (${l.poss ?? "·"})`);
}

const a = P.agrega(resumenes);
const s = P.cifrasSecuencias(a);
console.log(`\nPOSESIÓN (tiempo con balón): ${pct(a.cuotaTotal)} %`);
console.log("Por zona (% de posesión del equipo; filas de la franja del área rival a la propia; columnas izquierda · centro · derecha):");
for (let f = P.FRANJAS - 1; f >= 0; f--) {
  const fila = [2, 1, 0].map((c) => pct(a.cuota[f * 3 + c]));
  console.log(`  ${P.NOMBRE_FRANJA[f].padEnd(13)} ${fila.join("  ")}`);
}
if (s) {
  console.log(`\nSECUENCIAS: ${a.todas.n} posesiones (${s.porPartido.toFixed(1)} por partido) · ${s.pases.toFixed(2)} pases de media · ${s.seg.toFixed(1)} s · último tercio ${pct(s.tercio)} % · área ${pct(s.area)} % · remate ${pct(s.remate)} %`);
  console.log("Longitudes:");
  for (const k of P.LONGITUDES) {
    const g = a.longitudes[k];
    console.log(`  ${P.NOMBRE_LONGITUD[k].padEnd(10)} ${String(g.n).padStart(5)} (${pct(g.n / a.todas.n)} %) · llegan al último tercio ${pct(g.n ? g.tercio / g.n : null)} % · remate ${pct(g.n ? g.remate / g.n : null)} %`);
  }
  console.log("Desenlaces:", Object.entries(a.desenlacesTotal).map(([k, v]) => `${P.NOMBRE_DESENLACE[k]} ${v} (${pct(v / a.todas.n).trim()} %)`).join(" · "));
  console.log("Por zona de inicio (n · % último tercio · % remate), filas del área rival a la propia, columnas izquierda · centro · derecha:");
  for (let f = P.FRANJAS - 1; f >= 0; f--) {
    const fila = [2, 1, 0].map((c) => {
      const g = a.porInicio[f * 3 + c];
      return `${String(g.n).padStart(4)}·${g.n ? Math.round((g.tercio / g.n) * 100) : "-"}%·${g.n ? Math.round((g.remate / g.n) * 100) : "-"}%`;
    });
    console.log(`  ${P.NOMBRE_FRANJA[f].padEnd(13)} ${fila.map((x) => x.padEnd(14)).join(" ")}`);
  }
}

if (process.argv.includes("--liga") && COPIA) {
  const porEquipo = new Map();
  let n = 0;
  for (const e of archivo.partidos ?? []) {
    if (!terminado(e)) continue;
    const doc = docs.get(`opta:directo:${e.partido}`);
    if (!doc?.eventos?.filas || doc.eventos.filas.length < 200) continue;
    const p = partidoDe(doc);
    if (!p) continue;
    n++;
    const r = P.posesionesDe(p);
    for (const [lado, eq] of [["L", p.local], ["V", p.visitante]]) {
      const nombre = eq.nombre === "Real Madrid Castilla" ? "Real Madrid II" : eq.nombre;
      if (!porEquipo.has(eq.teamId)) porEquipo.set(eq.teamId, { teamId: eq.teamId, nombre, resumenes: [] });
      porEquipo.get(eq.teamId).resumenes.push(r[lado]);
    }
  }
  const liga = P.docPosesionLiga([...porEquipo.values()], n, new Date().toISOString());
  console.log(`\nMEDIA DE LA CATEGORÍA (${liga.media.equipos} equipos, ${n} partidos): posesión ${pct(liga.media.cuotaTotal)} %`);
  for (let f = P.FRANJAS - 1; f >= 0; f--) console.log(`  ${P.NOMBRE_FRANJA[f].padEnd(13)} ${[2, 1, 0].map((c) => pct(liga.media.cuota[f * 3 + c])).join("  ")}`);
  const m = liga.media.secuencias;
  if (m) console.log(`  secuencias: ${m.porPartido.toFixed(1)} por partido · ${m.pases.toFixed(2)} pases · ${m.seg.toFixed(1)} s · último tercio ${pct(m.tercio)} % · remate ${pct(m.remate)} %`);
  const yo = liga.equipos.find((e) => e.nombre === EQUIPO);
  if (yo) {
    console.log(`  ${EQUIPO} contra la media (puntos de posesión por zona):`);
    for (let f = P.FRANJAS - 1; f >= 0; f--)
      console.log(`  ${P.NOMBRE_FRANJA[f].padEnd(13)} ${[2, 1, 0].map((c) => { const z = f * 3 + c; const v = yo.cuota[z], b = liga.media.cuota[z]; return v == null || b == null ? "   · " : `${((v - b) * 100 >= 0 ? "+" : "")}${((v - b) * 100).toFixed(1)}`.padStart(5); }).join("  ")}`);
  }
  if (arg("--salida")) fs.writeFileSync(arg("--salida"), JSON.stringify(liga));
}
process.exit(0);
