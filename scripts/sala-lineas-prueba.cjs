/*
  Prueba en Node de las líneas y el bloque (lib/sala/lineas.ts, 30/11/2026)
  con documentos de verdad, sin navegador y sin escribir nada.

    node scripts/sala-lineas-prueba.cjs [carpeta-docs]

  Lee las copias locales de .cache/docs-base (las de scripts/docs-base.mjs; si
  el worktree no la tiene, la de la carpeta principal del repo): todos los
  opta:directo:<id> y opta:rm:<id> que haya. Comprueba que las distancias son
  de fútbol (entre líneas 4-25 m, bloque 15-60 m) y saca el resumen de cada
  partido y la media de los previos del Castilla.
*/

require("./cargador-ts.cjs");

const fs = require("fs");
const path = require("path");
const assert = require("assert");

const RAIZ = path.join(__dirname, "..");
const M = require(path.join(RAIZ, "lib/sala/modelo.ts"));
const Lx = require(path.join(RAIZ, "lib/sala/lineas.ts"));

const candidatas = [process.argv[2], path.join(RAIZ, ".cache/docs-base"), path.join(RAIZ, "../../../.cache/docs-base")].filter(Boolean);
const carpeta = candidatas.find((c) => fs.existsSync(c));
if (!carpeta) {
  console.log("No hay copia local de documentos (.cache/docs-base).");
  process.exit(0);
}
const ficheros = fs.readdirSync(carpeta).filter((n) => /^opta%3A(directo|rm)%3A[a-z0-9]{20,}\.json$/.test(n));
const f1 = (v) => (v == null ? "  —  " : v.toFixed(1).padStart(5));

let probados = 0;
const cuenta = { sin: { orden: 0, total: 0 }, con: { orden: 0, total: 0 }, todas: { orden: 0, total: 0 } };
const bloquesCon = [];
const sinEquipo = [];
const resumenes = [];
for (const n of ficheros) {
  const j = JSON.parse(fs.readFileSync(path.join(carpeta, n), "utf8"));
  const d = j.eventos ? j : j.data;
  if (!d?.eventos?.filas?.length) continue;
  const p = M.partidoDe(d);
  if (!p) continue;
  probados++;
  console.log(`\n${p.fecha.slice(0, 10)} · ${p.local.nombre} – ${p.visitante.nombre}`);
  for (const lado of ["L", "V"]) {
    const nombre = lado === "L" ? p.local.nombre : p.visitante.nombre;
    for (const modo of ["sin", "con", "todas"]) {
      const l = Lx.lineasDe(p, lado, { desde: 0, hasta: Infinity }, modo);
      const c = Lx.cifras(l);
      console.log(
        `  ${nombre.slice(0, 22).padEnd(22)} ${modo.padEnd(5)} def ${f1(c.def)} med ${f1(c.med)} del ${f1(c.del)} · D-M ${f1(c.defMed)} M-D ${f1(c.medDel)} bloque ${f1(c.bloque)} · ancho def ${f1(c.anchoDef)} med ${f1(c.anchoMed)} · ${l.jugadores.length} jug, ${c.acciones} acc`,
      );
      /* Lo de fútbol: una distancia que sale es positiva (las desordenadas no se dan) y cabe en el campo. */
      for (const k of ["defMed", "medDel", "bloque"]) if (c[k] != null) assert(c[k] > 0 && c[k] < Lx.LARGO, `${k} fuera de rango: ${c[k]}`);
      if (c.anchoDef != null) assert(c.anchoDef <= Lx.ANCHO, "anchura mayor que el campo");
      cuenta[modo].total++;
      if (c.def != null && c.med != null && c.del != null && c.def < c.med && c.med < c.del) cuenta[modo].orden++;
      if (modo === "con" && c.bloque != null) bloquesCon.push(c.bloque);
      /* Sin balón, el equipo entero: la franja en orden y dentro del campo. */
      if (modo === "sin" && c.altura != null) {
        assert(c.presion >= c.altura && c.largo > 0 && c.presion <= Lx.LARGO, "sin balón: franja imposible");
        sinEquipo.push(c);
      }
    }
    /* Por tramos de 15′ y hasta un minuto: no rompe y no inventa. */
    const tramos = Lx.lineasPorParte(p, p.ultimo, "con");
    assert.strictEqual(tramos.length, 2);
    const hasta30 = Lx.lineasHasta(p, lado, 30, "sin");
    assert(hasta30.jugadores.every((x) => x.n >= Lx.MINIMO_SIN));
    assert(hasta30.acciones <= Lx.lineasHasta(p, lado, 90, "sin").acciones);
    console.log(`    por partes (con) bloque: ${tramos.map((t) => f1(t[lado] ? t[lado].bloque : null)).join(" ")}`);
  }
  /* El minuto 0: sin acciones, no sale nada. */
  const cero = Lx.lineasHasta(p, "L", -1, "todas");
  assert.strictEqual(cero.jugadores.length, 0);
  assert.strictEqual(cero.bloque, null);
  resumenes.push({ id: p.id, fecha: p.fecha.slice(0, 10), L: d.equipos.filas.find((f) => /home/i.test(String(f[d.equipos.cols.indexOf("campo")])))?.[d.equipos.cols.indexOf("equipo")] ?? p.local.nombre, V: "", lin: { L: Lx.resumenLineas(p, "L"), V: Lx.resumenLineas(p, "V") }, p });
}

/* Lo habitual del Castilla (Opta: «Real Madrid II») y la frase del último. */
const castilla = resumenes
  .map((r) => {
    const eqs = r.p.local.nombre === "Real Madrid Castilla" ? "L" : r.p.visitante.nombre === "Real Madrid Castilla" ? "V" : null;
    return eqs ? { fecha: r.fecha, r: r.lin[eqs], p: r.p } : null;
  })
  .filter(Boolean)
  .sort((a, b) => a.fecha.localeCompare(b.fecha));
if (castilla.length >= 3) {
  const ultimo = castilla[castilla.length - 1];
  const previos = castilla.slice(-6, -1).map((x) => x.r);
  const suele = Lx.mediaResumenes(previos);
  console.log(`\nCastilla, suele (sus ${suele.n} previos), sin balón: def ${f1(suele.c.sin.def)} D-M ${f1(suele.c.sin.defMed)} bloque ${f1(suele.c.sin.bloque)}`);
  console.log(`${ultimo.fecha}: ${Lx.conclusion(ultimo.r.sin, suele.c.sin, true, "", "sin")}`);
  console.log(`${ultimo.fecha}: ${Lx.conclusion(ultimo.r.con, suele.c.con, true, "", "con")}`);
  console.log(`sin previos: ${Lx.conclusion(ultimo.r.sin, null, false, "el Rayo", "sin")}`);
}

assert(probados > 0, "ningún documento con eventos");
for (const m of ["con", "sin", "todas"]) console.log(`${m}: las tres líneas en orden en ${cuenta[m].orden} de ${cuenta[m].total} equipos`);
bloquesCon.sort((a, b) => a - b);
console.log(`con balón, bloque: mediana ${bloquesCon[bloquesCon.length >> 1].toFixed(1)} m (de ${bloquesCon[0].toFixed(1)} a ${bloquesCon[bloquesCon.length - 1].toFixed(1)})`);
const med = (xs) => xs.sort((a, b) => a - b)[xs.length >> 1].toFixed(1);
console.log(`sin balón, equipo: altura ${med(sinEquipo.map((c) => c.altura))} m, presión ${med(sinEquipo.map((c) => c.presion))} m, largo ${med(sinEquipo.map((c) => c.largo))} m (${sinEquipo.length} equipos)`);
/* Con balón es la medida fiable: casi siempre en orden. */
assert(cuenta.con.orden >= cuenta.con.total * 0.95, "con balón, las líneas deberían salir en orden casi siempre");
console.log(`\nOK · ${probados} partidos`);
