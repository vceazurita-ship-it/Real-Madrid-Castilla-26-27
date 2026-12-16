/**
 * COMPARAR PARTIDOS: rellena el resumen de cada jornada ya hecha (16/12/2026).
 *
 * El motor (gps-partido.mjs) deja `comparativa` en la fila del índice de cada jornada
 * que procesa desde hoy. Esto lo calcula para las que ya estaban, con la misma función
 * (lib/condicional-partidos.ts): lee cada condicional:partido:<id> y el contexto de Opta
 * de opta:partidos (un solo documento), y reescribe condicional:indice.
 *
 *   node scripts/condicional/comparativa-indice.mjs [--en-seco] [--todas]
 *
 * --todas: también las que ya tienen la versión actual. Termina con «RESUMEN: …».
 */
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
require("../cargador-ts.cjs");
const { entorno } = require("../supabase-local.cjs");
for (const [k, v] of Object.entries(entorno() ?? {})) if (!process.env[k]) process.env[k] = v;
const { leeDocs, guardaDoc } = await import("../docs-base.mjs");
const { resumenComparativa, contextoOpta, VERSION_COMPARATIVA } = require("../../lib/condicional-partidos.ts");

const EN_SECO = process.argv.includes("--en-seco");
const TODAS = process.argv.includes("--todas");
const CASTILLA = "3kibouup3gxwnnxp3vhz83af7";

const base = await leeDocs(["condicional:indice", "opta:partidos"]);
const indice = base["condicional:indice"];
if (!indice?.partidos?.length) {
  console.log("RESUMEN: no hay índice de condicional");
  process.exit(1);
}
const t = base["opta:partidos"];
const filasOpta = t?.cols ? t.filas.map((f) => Object.fromEntries(t.cols.map((c, i) => [c, f[i]]))) : [];

let hechas = 0;
for (const fila of indice.partidos) {
  if (!TODAS && fila.comparativa?.v === VERSION_COMPARATIVA) continue;
  const doc = (await leeDocs([`condicional:partido:${fila.partido}`]))[`condicional:partido:${fila.partido}`];
  if (!doc?.jugadores) {
    console.log(`  J${fila.jornada} ${fila.rival}: sin documento, se deja`);
    continue;
  }
  const nuestro = filasOpta.find((x) => x.partido === fila.partido && x.teamId === CASTILLA);
  const suyo = filasOpta.find((x) => x.partido === fila.partido && x.teamId !== CASTILLA);
  fila.comparativa = resumenComparativa(doc, contextoOpta(nuestro, suyo));
  hechas++;
  const c = fila.comparativa;
  console.log(`  J${fila.jornada} ${fila.rival}: ${c.mMin} m/min · HSR ${c.hsrMin} · pico 5′ ${c.pico5?.mMin ?? "—"} · posesión ${c.posesion ?? "—"} % · xG ${c.opta?.xg ?? "—"} · Catapult ${c.catapult ? `${c.catapult.mMin} m/min` : "—"} · ${Math.round(JSON.stringify(c).length / 102.4) / 10} KB`);
}
if (!hechas) {
  console.log("RESUMEN: todas las jornadas ya tenían su resumen");
  process.exit(0);
}
if (EN_SECO) {
  console.log(`RESUMEN: ${hechas} jornadas calculadas (en seco, sin guardar) · índice de ${Math.round(JSON.stringify(indice).length / 1024)} KB`);
  process.exit(0);
}
/* Se vuelve a leer justo antes de guardar: si entretanto el motor añadió una jornada, no se pierde. */
const ahora = (await leeDocs(["condicional:indice"]))["condicional:indice"];
const nuevas = new Map(indice.partidos.filter((f) => f.comparativa).map((f) => [f.partido, f.comparativa]));
const partidos = (ahora?.partidos ?? indice.partidos).map((f) => (f.comparativa?.v === VERSION_COMPARATIVA && !TODAS ? f : nuevas.has(f.partido) ? { ...f, comparativa: nuevas.get(f.partido) } : f));
await guardaDoc("condicional:indice", "condicional", { ...(ahora ?? indice), partidos });
console.log(`RESUMEN: ${hechas} jornadas con su resumen para comparar · índice de ${Math.round(JSON.stringify({ partidos }).length / 1024)} KB`);
