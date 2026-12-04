/*
  Prueba en Node de la estructura (lib/sala/estructura.ts, 04/12/2026) con los
  documentos de verdad de .cache/docs-base, sin navegador y sin escribir nada:
  base, entre líneas y punta con balón; las tres líneas por bloque sin balón.
  Comprueba que las cifras son de fútbol y saca un resumen por equipo.

    node scripts/sala-estructura-prueba.cjs [carpeta-docs]
*/
require("./cargador-ts.cjs");
const fs = require("fs");
const path = require("path");
const assert = require("assert");
const RAIZ = path.join(__dirname, "..");
const M = require(path.join(RAIZ, "lib/sala/modelo.ts"));
const E = require(path.join(RAIZ, "lib/sala/estructura.ts"));
const carpeta = [process.argv[2], path.join(RAIZ, ".cache/docs-base")].filter(Boolean).find((c) => fs.existsSync(c));
const ficheros = fs.readdirSync(carpeta).filter((n) => /^opta%3A(directo|rm)%3A[a-z0-9]{20,}\.json$/.test(n));
const f = (v) => (v == null ? "  — " : String(Math.round(v)).padStart(4));
let n = 0;
const todos = [];
for (const nombre of ficheros) {
  const j = JSON.parse(fs.readFileSync(path.join(carpeta, nombre), "utf8"));
  const d = j.eventos ? j : j.data;
  if (!d?.eventos?.filas?.length) continue;
  const p = M.partidoDe(d);
  if (!p || !p.eventos.length) continue;
  n++;
  for (const lado of ["L", "V"]) {
    const e = E.estructuraDe(p, lado);
    const c = E.leeCon(e);
    const s = E.leeSin(e);
    todos.push(e);
    const eq = lado === "L" ? p.local.nombre : p.visitante.nombre;
    const lineas = { atras: e.jugadores.filter((j) => j.linea === "atras").length, medio: e.jugadores.filter((j) => j.linea === "medio").length, arriba: e.jugadores.filter((j) => j.linea === "arriba").length };
    console.log(`${eq.slice(0, 18).padEnd(18)} con: base${f(c.base)} (${c.nBase}) · entre${f(c.entreX)} [${f(c.zona[0])}-${f(c.zona[1])}] ${String(c.recepciones).padStart(2)} rec · punta${f(c.punta)} · líneas ${lineas.atras}-${lineas.medio}-${lineas.arriba} | sin: ${s.bloques.map((b) => `${b.bloque} ${Math.round(b.parte * 100)}% eq${f(b.altura)}/${f(b.largoEquipo)} l${f(b.atras)}${f(b.medio)}${f(b.arriba)}`).join(" · ")}`);
    if (c.base != null) assert(c.base > 5 && c.base < 55, "base fuera de su campo");
    if (c.base != null && c.punta != null) assert(c.punta > c.base, "punta por detrás de la base");
  }
}
const suma = E.sumaEstructuras(todos);
const s = E.leeSin(suma);
console.log(`\nTODOS (${n} partidos): ${s.bloques.map((b) => `${b.bloque} ${Math.round(b.parte * 100)}%: ${f(b.atras)}${f(b.medio)}${f(b.arriba)} largo${f(b.largo)}`).join(" · ")}`);
console.log(`RESUMEN: ${n} partidos sin cifras imposibles`);
/* 04/12/2026: el tiempo de cada bloque (minutos por partido, veces y duración mediana). */
const sT = E.leeSin(suma);
console.log(`TIEMPO por partido: ${sT.bloques.map((b) => `${b.bloque} ${b.minutos} min (${Math.round((b.parteTiempo ?? 0) * 100)} %) · ${b.veces} veces · ${b.duracion} s cada vez`).join(" | ")}`);
const minTot = sT.bloques.reduce((a, b) => a + (b.minutos ?? 0), 0);
assert(minTot > 10 && minTot < 60, `minutos defendiendo imposibles: ${minTot}`);
