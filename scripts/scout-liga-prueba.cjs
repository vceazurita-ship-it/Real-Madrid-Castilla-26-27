/*
  Prueba en Node del Scout de la liga (29/11/2026): las cuentas puras de
  lib/scout-liga con los datos de verdad, sin navegador y sin escribir nada.

    node scripts/scout-liga-prueba.cjs [carpeta-opta]

  Wyscout sale de public/data/analisis.json. Opta, de una copia local de los
  documentos (por defecto .cache/opta de la carpeta principal del repo, la que
  deja scripts/opta-liga.mjs): opta-jugadores.json, opta-equipos.json y
  opta-partidos.json. Sin esa copia, prueba sólo con Wyscout.
*/

require("./cargador-ts.cjs");

const fs = require("fs");
const path = require("path");

const RAIZ = path.join(__dirname, "..");
const { expandeIndice } = require(path.join(RAIZ, "lib/data-analisis/leer.ts"));
const { aObjetos } = require(path.join(RAIZ, "lib/opta.ts"));
const F = require(path.join(RAIZ, "lib/scout-liga/fuentes.ts"));
const J = require(path.join(RAIZ, "lib/scout-liga/jugadores.ts"));
const E = require(path.join(RAIZ, "lib/scout-liga/equipos.ts"));

const candidatas = [process.argv[2], path.join(RAIZ, ".cache/opta"), path.join(RAIZ, "../../../.cache/opta")].filter(Boolean);
const carpeta = candidatas.find((c) => fs.existsSync(path.join(c, "opta-jugadores.json")));
const lee = (n) => {
  if (!carpeta) return null;
  const j = JSON.parse(fs.readFileSync(path.join(carpeta, n), "utf8"));
  return j.data ?? j;
};

const datos = expandeIndice(JSON.parse(fs.readFileSync(path.join(RAIZ, "public/data/analisis.json"), "utf8")));
const opJug = aObjetos(lee("opta-jugadores.json"));
const opEq = aObjetos(lee("opta-equipos.json"));
const opPar = aObjetos(lee("opta-partidos.json"));

const grupos = F.gruposDeOpta(opPar);
const temporada = E.partidosDeLaTemporada(datos.partidos);
const delGrupoWy = new Set(temporada.map((p) => p.equipo));
const actuales = datos.jugadores.filter((j) => j.temporada === "actual");
const equipos = F.equiposDeLaLiga(
  [...actuales.map((j) => j.equipo), ...delGrupoWy],
  opEq.map((f) => ({ teamId: String(f.teamId), equipo: String(f.equipo) })),
  grupos,
  delGrupoWy,
);

let fallos = 0;
const ok = (cond, texto) => {
  console.log(`${cond ? "ok " : "MAL"} ${texto}`);
  if (!cond) fallos++;
};

console.log(`Opta: ${carpeta ?? "(sin copia local)"}`);
const g0 = equipos.filter((e) => e.grupo === 0);
const g1 = equipos.filter((e) => e.grupo === 1);
console.log(`Equipos: ${equipos.length} (grupo del Castilla ${g0.length}, otro ${g1.length})`);
ok(equipos.some((e) => e.esCastilla && e.grupo === 0), "el Castilla está en el grupo 0");
if (carpeta) {
  ok(g0.length === 20 && g1.length === 20, "20 y 20 equipos");
  const sinWy = equipos.filter((e) => !e.nombreWy).map((e) => e.nombre);
  const sinOp = equipos.filter((e) => !e.nombreOpta).map((e) => e.nombre);
  ok(sinWy.length === 0 && sinOp.length === 0, `todos los equipos casan Wyscout↔Opta (sin Wyscout: ${sinWy.join(", ") || "—"}; sin Opta: ${sinOp.join(", ") || "—"})`);
  ok([...delGrupoWy].every((n) => equipos.find((e) => e.nombreWy === n)?.grupo === 0), "los Team Stats de Wyscout caen todos en el grupo del Castilla");
}

const jugadores = F.cruzaJugadores(datos.jugadores, opJug, equipos);
const ambos = jugadores.filter((j) => j.wy && j.op);
console.log(`Jugadores: ${jugadores.length} (en las dos fuentes ${ambos.length}; sólo Wyscout ${jugadores.filter((j) => j.wy && !j.op).length}; sólo Opta ${jugadores.filter((j) => !j.wy && j.op).length})`);
const conMin = jugadores.filter((j) => j.wy && j.wy.minutos >= 450);
if (carpeta) ok(conMin.filter((j) => j.op).length / conMin.length > 0.85, `con 450′ en Wyscout, casan con Opta ${conMin.filter((j) => j.op).length}/${conMin.length}`);
const usados = new Map();
for (const j of ambos) usados.set(String(j.op.playerId), (usados.get(String(j.op.playerId)) ?? 0) + 1);
ok([...usados.values()].every((n) => n === 1), "ninguna ficha de Opta se da a dos jugadores");
for (const j of ambos) if (j.wy.edad > 0 && j.op.Age > 0 && Math.abs(j.wy.edad - Math.round(j.op.Age)) > 1) console.log("  edad:", j.nombre, j.wy.jugador, j.wy.edad, j.op.jugador, j.op.Age);
ok(ambos.every((j) => j.wy.edad <= 0 || !(j.op.Age > 0) || Math.abs(j.wy.edad - Math.round(j.op.Age)) <= 1), "edades coherentes en los cruzados");
const lamini = jugadores.find((j) => j.equipo.esCastilla && /fati|lamini/i.test(j.nombre));
if (lamini) console.log(`  Lamini: ${lamini.nombre} · Wyscout ${lamini.wy?.jugador ?? "—"} · Opta ${lamini.op?.jugador ?? "—"}`);

const fichas = J.fichasDe(jugadores);
console.log(`Fichas con índice: ${fichas.length}`);
ok(fichas.every((f) => f.indice >= 0 && f.indice <= 100), "índices entre 0 y 100");
const sinPerfil = fichas.filter((f) => !f.perfil).length;
ok(sinPerfil / fichas.length < 0.05, `casi todos con perfil (${sinPerfil} sin perfil)`);
for (const p of J.ORDEN_PUESTOS) {
  const del = fichas.filter((f) => f.puesto === p);
  const reparto = J.perfilesDe(p).map((pf) => `${pf.nombre} ${del.filter((f) => f.perfil?.clave === pf.clave).length}`);
  console.log(`  ${p} ${del.length}: ${reparto.join(" · ")}`);
}

/* Estabilidad: el perfil no cambia al filtrar (la vara es fija). */
const filtradas = J.fichasDe(jugadores.filter((j) => j.equipo.grupo === 0));
const cambian = filtradas.filter((f) => fichas.find((x) => x.id === f.id)?.perfil?.clave !== f.perfil?.clave).length;
console.log(`  (si la vara fuese sólo nuestro grupo, cambiaría el perfil de ${cambian} de ${filtradas.length}: por eso la vara son los dos grupos y no se mueve con los filtros)`);

const alertas = J.alertasJugadores(fichas, J.FILTROS_POR_DEFECTO);
console.log(`Alertas (por defecto): ${alertas.length}`);
for (const t of J.TIPOS_ALERTA) console.log(`  ${t.key}: ${alertas.filter((a) => a.tipo === t.key).length}`);
ok(alertas.every((a) => a.motivos.length > 0 && a.motivos.every((m) => m.percentil >= 0 && m.texto)), "cada alerta trae motivos con percentil y valor");
for (const a of alertas.slice(0, 6))
  console.log(`  · ${a.titulo}: ${a.ficha.nombre} (${a.ficha.equipo.nombre}, ${a.ficha.edad ?? "?"} años, ${a.ficha.perfil?.nombre ?? ""}) índice ${a.ficha.indice} — ${a.motivos.map((m) => `${m.nombre} ${m.texto} P${m.percentil} [${m.fuente}]`).join("; ")}`);
const sub21 = J.alertasJugadores(fichas, { ...J.FILTROS_POR_DEFECTO, edad: "sub21", grupo: "nuestro" });
ok(sub21.every((a) => a.ficha.edad != null && a.ficha.edad <= 21 && a.ficha.equipo.grupo === 0), `filtro sub-21 de nuestro grupo (${sub21.length} alertas)`);

const fe = E.fichasEquipos(equipos, datos.jugadores.length ? datos.partidos : [], opEq);
console.log(`Equipos con comportamientos: ${fe.length}`);
const cast = fe.find((f) => f.equipo.esCastilla);
if (cast) console.log(`  Castilla: ${cast.notas.map((n) => `${n.comportamiento.nombre} ${n.nota} (${n.puesto}.º/${n.de})`).join(" · ")}`);
if (carpeta) ok(fe.filter((f) => f.equipo.grupo === 1).every((f) => f.notas.every((n) => n.lecturas.every((l) => l.metrica.fuente === "opta"))), "en el otro grupo sólo Opta (no hay Team Stats)");
const ae = E.alertasEquipos(fe, "ambos");
console.log(`Alertas de equipo: ${ae.length} (líderes ${ae.filter((a) => a.tipo === "lider").length}, extremos ${ae.filter((a) => a.tipo === "extremo").length})`);
for (const a of ae.slice(0, 5)) console.log(`  · ${a.titulo} (${a.nota}) — ${a.motivos.map((m) => `${m.nombre} ${m.texto} P${m.percentil} [${m.metrica.fuente}]`).join("; ")}`);
ok(ae.filter((a) => a.tipo === "lider").every((a) => a.ficha.notas.find((n) => n.comportamiento.clave === a.comportamiento.clave)?.puesto === 1), "cada líder es el 1.º de su grupo");

/* Lo que monta la pantalla (lib/scout-liga/monta.ts) da lo mismo que las piezas sueltas. */
const { montaScout } = require(path.join(RAIZ, "lib/scout-liga/monta.ts"));
const s = montaScout({ wy: { jugadores: actuales, partidos: temporada }, opJugadores: lee("opta-jugadores.json"), opEquipos: lee("opta-equipos.json"), opPartidos: lee("opta-partidos.json") });
ok(s.fichas.length === fichas.length && s.fichasEquipo.length === fe.length, `montaScout: ${s.fichas.length} fichas, ${s.fichasEquipo.length} equipos, Opta hasta ${s.optaHasta}, WY hasta ${s.wyHasta}`);

/* El enjambre no pisa puntos (salvo los que topan con el alto de la fila). */
const { colocaEnjambre } = require(path.join(RAIZ, "lib/scout-liga/enjambre.ts"));
const pts = fichas.filter((f) => f.puesto === "MED").map((f, i) => ({ id: f.id, x: 20 + (f.indice ?? 0) * 8, r: 4, prioridad: i % 7 === 0 ? 1 : 0 }));
const dy = colocaEnjambre(pts, 400);
let pisan = 0;
for (let i = 0; i < pts.length; i++)
  for (let j = i + 1; j < pts.length; j++) {
    const ddx = pts[i].x - pts[j].x;
    const ddy = dy.get(pts[i].id) - dy.get(pts[j].id);
    if (ddx * ddx + ddy * ddy < 64 - 1e-6) pisan++;
  }
ok(pisan === 0, `enjambre de mediocentros sin solapes (${pts.length} puntos)`);

console.log(fallos ? `\n${fallos} comprobaciones fallan` : "\nTodo bien");
process.exitCode = fallos ? 1 : 0;
