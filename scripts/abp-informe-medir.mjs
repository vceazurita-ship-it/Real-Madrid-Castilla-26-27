/**
 * INFORME DE ABP OFENSIVO: MEDIR ANTES DE FIJAR UMBRALES (07/12/2026).
 *
 *   node --env-file=.env.local scripts/abp-informe-medir.mjs
 *
 * Sólo lectura. Lee los documentos de Opta por `scripts/docs-base.mjs` (el
 * cliente de lib/datos/cliente.cjs, con la copia en disco por sello: sólo baja
 * lo que cambió) y saca:
 *
 * 1. La distribución de la distancia del primer pase de los córners y de las
 *    faltas ofensivas (x ≥ 50) de los 40 equipos, separando lo que Opta marca
 *    «Short», lo que cae dentro del área y lo que cae fuera. Con eso se fijan
 *    los umbrales de corto / directo de lib/abp-informe/definiciones.ts.
 * 2. Cómo casan los tiros directos de falta (remates «Direct Free Kick») con
 *    los saques de abp-eventos (que sólo trae pases).
 * 3. El tiempo entre el saque y sus remates de la misma secuencia.
 * 4. Las cifras del Castilla en la temporada con lib/abp-informe (para
 *    cotejarlas con la pantalla).
 *
 * No escribe nada en la base.
 */
import { createRequire } from "node:module";

import { leeDocs } from "./docs-base.mjs";

const require = createRequire(import.meta.url);
require("./cargador-ts.cjs");

const { aObjetos } = require("../lib/opta.ts");
const { pistaDe, rematesDe, saquesDe, enArea } = require("../lib/opta-eventos.ts");

const CLAVES = ["opta:abp-eventos", "opta:remates", "opta:partidos", "opta:castilla-eventos", "opta:jugadores", "opta:castilla", "castilla:calendario", "opta:abp-centros", "opta:abp-transiciones"];
const docs = await leeDocs(CLAVES);
/* Sin subir aún (--en-seco de opta-liga.mjs), la copia local. */
if (!docs["opta:abp-transiciones"]?.cols) {
  try {
    docs["opta:abp-transiciones"] = JSON.parse(require("node:fs").readFileSync(".cache/opta/opta-abp-transiciones.json", "utf8"));
  } catch {
    /* sin ella, el informe cuenta como antes */
  }
}
for (const k of CLAVES.slice(0, 4)) if (!docs[k]?.cols) throw new Error(`Falta ${k}`);

const pista = pistaDe(aObjetos(docs["opta:jugadores"]), aObjetos(docs["opta:castilla"]));
const remates = rematesDe(docs["opta:remates"], pista);
const saques = saquesDe(docs["opta:abp-eventos"], remates, pista);

/* Metros: x × 1,05 y y × 0,68 (campo de 105 × 68). */
const metros = (s) => Math.hypot((s.finX - s.x) * 1.05, (s.finY - s.y) * 0.68);

const cuantiles = (xs, qs = [0.05, 0.1, 0.25, 0.5, 0.75, 0.9, 0.95]) => {
  const o = [...xs].sort((a, b) => a - b);
  return Object.fromEntries(qs.map((q) => [`p${Math.round(q * 100)}`, o.length ? +o[Math.min(o.length - 1, Math.floor(q * o.length))].toFixed(1) : null]));
};

const histograma = (xs, paso = 2.5, tope = 60) => {
  const cubos = new Map();
  for (const x of xs) {
    const k = Math.min(tope, Math.floor(x / paso) * paso);
    cubos.set(k, (cubos.get(k) ?? 0) + 1);
  }
  return [...cubos.entries()].sort((a, b) => a[0] - b[0]).map(([k, n]) => `${String(k).padStart(4)}-${String(k + paso).padEnd(4)} ${"█".repeat(Math.ceil(n / Math.max(1, xs.length / 400)))} ${n}`);
};

console.log(`Saques deduplicados: ${saques.length} (córners ${saques.filter((s) => s.abp === "corner").length}, faltas ${saques.filter((s) => s.abp === "falta").length})`);
console.log(`Remates deduplicados: ${remates.length}\n`);

/* ---------- 1. Córners ---------- */
const corners = saques.filter((s) => s.abp === "corner");
const cShort = corners.filter((s) => s.rosca === "Short");
const cNoShort = corners.filter((s) => s.rosca !== "Short");
const cDentro = cNoShort.filter((s) => enArea(s.finX, s.finY));
const cFuera = cNoShort.filter((s) => !enArea(s.finX, s.finY));
console.log("=== CÓRNERS: distancia del primer pase (m) ===");
console.log(`Short de Opta (${cShort.length}):`, cuantiles(cShort.map(metros)));
console.log(`No Short y dentro del área (${cDentro.length}):`, cuantiles(cDentro.map(metros)));
console.log(`No Short y fuera del área (${cFuera.length}):`, cuantiles(cFuera.map(metros)));
console.log("Histograma de los no Short que caen fuera del área:");
console.log(histograma(cFuera.map(metros)).join("\n"));
console.log("Dónde caen los no Short de fuera del área (x de destino):", cuantiles(cFuera.map((s) => s.finX)));
const cFueraLargos = cFuera.filter((s) => metros(s) >= 20);
console.log(`  de ellos, a 20 m o más: ${cFueraLargos.length}; x destino`, cuantiles(cFueraLargos.map((s) => s.finX)));
console.log("Short de Opta que acaban dentro del área:", cShort.filter((s) => enArea(s.finX, s.finY)).length);
console.log("Histograma de los Short:");
console.log(histograma(cShort.map(metros)).join("\n"));

/* ---------- 2. Faltas ---------- */
const faltas = saques.filter((s) => s.abp === "falta" && s.x >= 50);
const fDentro = faltas.filter((s) => enArea(s.finX, s.finY));
const fFuera = faltas.filter((s) => !enArea(s.finX, s.finY));
console.log("\n=== FALTAS OFENSIVAS (x ≥ 50): distancia del primer pase (m) ===");
console.log(`Total ${faltas.length}; al área ${fDentro.length}; fuera del área ${fFuera.length}`);
console.log("Al área:", cuantiles(fDentro.map(metros)));
console.log("Fuera del área:", cuantiles(fFuera.map(metros)));
console.log("Histograma de las de fuera del área:");
console.log(histograma(fFuera.map(metros)).join("\n"));
console.log("x del saque de las que van al área:", cuantiles(fDentro.map((s) => s.x)));
console.log("x del saque de las que no van al área:", cuantiles(fFuera.map((s) => s.x)));
for (const desde of [50, 60, 67, 75]) {
  const ss = faltas.filter((s) => s.x >= desde);
  console.log(`  desde x ≥ ${desde}: ${ss.length} faltas; al área ${ss.filter((s) => enArea(s.finX, s.finY)).length}`);
}

/* ---------- 3. Tiros directos de falta ---------- */
const directos = remates.filter((r) => r.situacion === "Direct Free Kick");
let conPase = 0;
for (const r of directos) {
  const s = saques.find((x) => x.abp === "falta" && x.partido === r.partido && x.parte === r.parte && x.teamId === r.teamId && Math.abs(x.segundo - r.segundo) <= 2 && x.lanzador === r.tirador);
  if (s) conPase++;
}
console.log(`\n=== TIROS DIRECTOS DE FALTA ===\nRemates «Direct Free Kick»: ${directos.length}; con un pase de falta del mismo jugador a ≤ 2 s en abp-eventos: ${conPase}`);
console.log("x del tiro directo:", cuantiles(directos.map((r) => r.x)));
console.log("Distancia a portería (m):", cuantiles(directos.map((r) => Math.hypot((100 - r.x) * 1.05, (50 - r.y) * 0.68))));

/* ---------- 4. Tiempo saque → remate ---------- */
const dts = saques.filter((s) => s.abp !== "banda").flatMap((s) => s.remates.map((r) => r.segundo - s.segundo));
console.log("\n=== SEGUNDOS ENTRE EL SAQUE Y SUS REMATES DE LA MISMA SECUENCIA ===");
console.log(cuantiles(dts));
console.log(histograma(dts, 1, 30).join("\n"));
const sinSec = saques.filter((s) => s.abp !== "banda" && s.secuencia == null).length;
console.log(`Saques sin secuencia: ${sinSec}`);

/* ---------- 4b. Faltas con opción de gol (07/12/2026, tarde) ---------- */
{
  const { enArea: dentro } = require("../lib/opta-eventos.ts");
  const dist = (s) => Math.hypot((100 - s.x) * 1.05, (50 - s.y) * 0.68);
  const conPase = faltas;
  const fila = (ss) => {
    const k = ss.filter((s) => s.remates.length).length;
    return `${String(ss.length).padStart(5)} · al área ${((100 * ss.filter((s) => dentro(s.finX, s.finY)).length) / Math.max(1, ss.length)).toFixed(0)} % · rematadas ${((100 * k) / Math.max(1, ss.length)).toFixed(1)} %`;
  };
  console.log("=== FALTAS POR DISTANCIA A LA PORTERÍA (m), con pase, x ≥ 50 ===");
  for (let b = 20; b < 60; b += 5) {
    const ss = conPase.filter((s) => dist(s) >= b && dist(s) < b + 5);
    console.log(`${b}-${b + 5} m: todas ${fila(ss)} | en corto ${fila(ss.filter((s) => !dentro(s.finX, s.finY)))} | al área ${fila(ss.filter((s) => dentro(s.finX, s.finY)))}`);
  }
}

/* ---------- 5. Castilla con el informe ---------- */
try {
  const { preparaBase, informeDe } = require("../lib/abp-informe/calcula.ts");
  const calendario = docs["castilla:calendario"]?.partidos ?? [];
  const base = preparaBase({
    abpEventos: docs["opta:abp-eventos"],
    remates: docs["opta:remates"],
    partidos: docs["opta:partidos"],
    castillaEventos: docs["opta:castilla-eventos"],
    jugadores: docs["opta:jugadores"],
    castilla: docs["opta:castilla"],
    calendario,
    abpCentros: docs["opta:abp-centros"],
    abpTransiciones: docs["opta:abp-transiciones"],
  });
  const inf = informeDe(base, { jornada: null });
  const c = inf.nuestro;
  console.log("\n=== CASTILLA · TEMPORADA (lib/abp-informe) ===");
  console.log(`Partidos ${c.partidos} · hasta la J${inf.hastaJornada}`);
  console.log(`Córners ${c.corners.n} (corto ${c.corto.n} = ${(c.pctCorto * 100).toFixed(1)} %, directo ${c.directo.n})`);
  console.log(`Faltas ofensivas ${c.faltas.n} (tiro directo ${c.faltaTiro.n}, centro ${c.faltaCentro.n}, corta ${c.faltaCorta.n})`);
  console.log(`Saques rematados ${c.todos.rematados} de ${c.todos.n} = ${(c.todos.pctRematado * 100).toFixed(1)} %`);
  console.log(`  córner corto ${c.corto.rematados}/${c.corto.n}, directo ${c.directo.rematados}/${c.directo.n}`);
  /* 10/12/2026: el corto por cómo acaba (opta:abp-centros). */
  if (base.hayCentros) {
    console.log(`  corto y centro al área ${c.cortoCentro.rematados}/${c.cortoCentro.n} · corto sin centro ${c.cortoSinCentro.rematados}/${c.cortoSinCentro.n}`);
    console.log(`  falta en corto y centro ${c.faltaCortaCentro.rematados}/${c.faltaCortaCentro.n} · falta en corto sin centro ${c.faltaCortaSinCentro.rematados}/${c.faltaCortaSinCentro.n}`);
    const cat = inf.equipos.filter((e) => e.corto.n >= 10 && e.pctCortoCentro != null).map((e) => e.pctCortoCentro).sort((a, b) => a - b);
    const tot = (f) => inf.equipos.reduce((s, e) => s + f(e), 0);
    console.log(`  categoría: ${tot((e) => e.cortoCentro.n)} córners en corto con centro (${tot((e) => e.cortoCentro.rematados)} rematados) y ${tot((e) => e.cortoSinCentro.n)} sin centro (${tot((e) => e.cortoSinCentro.rematados)} rematados); mediana del % con centro ${cat.length ? (100 * cat[Math.floor(cat.length / 2)]).toFixed(0) : "-"} % (${cat.length} equipos)`);
    console.log(`  categoría faltas en corto: ${tot((e) => e.faltaCortaCentro.n)} con centro (${tot((e) => e.faltaCortaCentro.rematados)} rematadas) y ${tot((e) => e.faltaCortaSinCentro.n)} sin centro (${tot((e) => e.faltaCortaSinCentro.rematados)} rematadas)`);
  } else console.log("  (sin opta:abp-centros: el corto no se parte)");
  console.log(`xG ${c.todos.xG.toFixed(2)} → xG por saque ${c.todos.xGPorSaque.toFixed(3)}; por partido ${(c.todos.xG / c.partidos).toFixed(2)}`);
  console.log(`Goles ${c.todos.goles}`);
  console.log(`Transiciones del rival con remate (≤ 25 s): ${c.todos.transicionesConRemate} de ${c.todos.n} saques; xG concedido ${c.todos.xGConcedido.toFixed(2)}`);
  if (inf.segunda) console.log(`Segunda jugada (castilla-eventos): despejes ${inf.segunda.despejes}, recuperados arriba ≤ 10 s ${inf.segunda.recuperados}, con remate ${inf.segunda.conRemate}`);
  /* 10/12/2026: la transición del rival, medida (opta:abp-transiciones). */
  if (c.contras) {
    const k = c.contras;
    const f = (x) => (x == null ? "-" : x.toFixed(1));
    console.log(`Transiciones del rival (gana el balón en juego y llega a nuestro campo, 25 s): ${k.contras} de ${k.medidos} saques medidos = ${f(k.por100)} cada 100 · portero ${k.porOrigen.portero}, despeje ${k.porOrigen.despeje}, robo ${k.porOrigen.robo} · área ${k.area}, remate ${k.remate}, gol ${k.gol}; recupera en juego ${k.recuperan}`);
    for (const t of inf.coste.porTipo) console.log(`  ${t.tipo}: ${t.contras.contras} de ${t.contras.medidos} (${f(t.contras.por100)}) · portero ${t.contras.porOrigen.portero}, despeje ${t.contras.porOrigen.despeje}, robo ${t.contras.porOrigen.robo} · remate ${t.contras.remate}`);
    const cat = inf.equipos.filter((e) => e.contras && e.contras.medidos >= 25).map((e) => [e.equipo, e.contras]).sort((a, b) => b[1].por100 - a[1].por100);
    const tot = (g) => cat.reduce((s, [, x]) => s + g(x), 0);
    console.log(`  categoría (${cat.length} equipos): mediana ${f(cat[Math.floor(cat.length / 2)]?.[1].por100)} · ${tot((x) => x.contras)} transiciones de ${tot((x) => x.medidos)} saques · portero ${tot((x) => x.porOrigen.portero)}, despeje ${tot((x) => x.porOrigen.despeje)}, robo ${tot((x) => x.porOrigen.robo)} · remate ${tot((x) => x.remate)}, gol ${tot((x) => x.gol)}`);
    console.log(`  más: ${cat.slice(0, 4).map(([n, x]) => `${n} ${f(x.por100)}`).join(", ")} · menos: ${cat.slice(-4).map(([n, x]) => `${n} ${f(x.por100)}`).join(", ")}`);
    console.log(`  filiales: ${cat.filter(([n]) => / II$|Madrileño|Fabril/.test(n)).map(([n, x]) => `${n} ${f(x.por100)}`).join(", ")}`);
  } else console.log("  (sin opta:abp-transiciones: la transición sólo cuenta los remates)");
  if (inf.coste.rivalCruza != null) console.log(`Transiciones rivales que pasan del medio campo: ${inf.coste.rivalCruza}`);
  console.log(`Córners rematados ${c.corners.rematados} de ${c.corners.n}; faltas al área rematadas ${c.faltaCentro.rematados} de ${c.faltaCentro.n}; tiros directos ${c.faltaTiro.n} (${c.faltaTiro.aPuerta} a puerta)`);
  console.log(`xG cada 100 saques ${(c.todos.xGPorSaque * 100).toFixed(1)}; goles en la jugada ${c.todos.goles}, en segunda jugada ${c.todos.golesSegunda}; xG con la segunda jugada ${(c.todos.xG + c.todos.xGSegunda).toFixed(2)}`);
  console.log("Veredicto:", inf.claves.map((k) => `${k.nombre}: ${k.texto} (${k.detalle}; filiales ${k.filiales ? `${k.filiales.puesto}.º de ${k.filiales.de}` : "sin puesto"}, otras filiales ${k.mediaFiliales ?? "-"}, percentil ${k.categoria?.p ?? "-"}, mediana ${k.categoria?.mediana ?? "-"}, semáforo ${k.semaforo ?? "-"})`).join(" | "));

  /* ---------- 6. Lo que dice la pantalla (titulares, órdenes y cuadres) ---------- */
  const { lecturas } = require("../lib/abp-informe/textos.ts");
  const ls = lecturas(inf);
  console.log("\n=== CASTILLA · LO QUE DICE LA PANTALLA ===");
  for (const [k, l] of Object.entries(ls)) {
    if (!l.titular) continue;
    console.log(`[${k}] ${l.titular}${l.dato ? `\n    dato: ${l.dato}` : ""}${l.nota ? `\n    nota: ${l.nota}` : ""}`);
    for (const o of l.queHacer) console.log(`    · ${o.texto}\n      Éxito: ${o.exito}`);
  }
  const ps = inf.posiciones.pctSegunda;
  console.log(`
Segunda jugada frente a la categoría: ${(100 * (ps.valor ?? 0)).toFixed(1)} % (mediana ${ps.categoria ? (100 * ps.categoria.mediana).toFixed(1) : "-"} %, percentil ${ps.categoria?.p ?? "-"})`);
  /* El cuadre del bloque 5: remates sin tiro directo = todos − los de las acciones de tiro directo (con su rechace). */
  const sinTiro = inf.remates.filter((r) => r.tipoSaque !== "faltaTiro");
  const deTiro = inf.remates.filter((r) => r.tipoSaque === "faltaTiro");
  const sinZona = sinTiro.filter((r) => !r.zona);
  console.log(`\nRemates ${inf.remates.length} = ${deTiro.length} de las faltas de tiro directo (${inf.nuestro.faltaTiro.n} tiros + ${deTiro.length - inf.nuestro.faltaTiro.n} rechaces y segundas jugadas) + ${sinTiro.length} del resto; de esos, ${sinZona.length} sin zona (lejos o muy abiertos)`);
  for (const r of sinZona) console.log(`    sin zona: ${r.tirador} · ${r.minuto}′ · x ${r.x} y ${r.y} · ${r.tipoSaque}${r.segundaJugada ? " · 2.ª jugada" : ""}`);
  console.log("Lanzadores de falta:", inf.lanzadoresFalta.map((f) => `${f.lanzador} ${f.n} (tiros ${f.tiros}, a puerta ${f.tirosAPuerta}; centros ${f.centros}, rematados ${f.centrosRematados})`).join(" | "));
} catch (e) {
  console.log("\n(lib/abp-informe aún no está:", e.message, ")");
}
