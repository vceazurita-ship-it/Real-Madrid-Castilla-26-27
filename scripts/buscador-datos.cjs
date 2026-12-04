/**
 * EL BUSCADOR, EN UN JSON PEQUEÑO (04/12/2026)
 *
 * Petición del analista: «un buscador en una sección nueva al que pueda pedir
 * algo y me responda, y también con filtros… y lo mismo con un equipo».
 *
 * Lee los «Player Stats» de Wyscout de cada liga que hay en la app con el MISMO
 * parser de DATA (`jugadoresDeXlsx`) y deja en public/data/buscador-jugadores.json
 * una fila por jugador (180′ o más) con las métricas que usa el buscador
 * (lib/buscador/modelo.ts). Los equipos no hacen falta: salen de
 * public/data/ligas-comparativa.json (scripts/ligas-comparativa.cjs).
 *
 *   node scripts/buscador-datos.cjs
 *
 * Una liga sin ficheros se deja como estaba en el JSON. No tumba nada si falla.
 */
const fs = require("node:fs");
const path = require("node:path");

require("./cargador-ts.cjs");

const RAIZ = path.join(__dirname, "..");
const SALIDA = path.join(RAIZ, "public", "data", "buscador-jugadores.json");
const { jugadoresDeXlsx } = require(path.join(RAIZ, "lib", "data-analisis", "leer.ts"));
const { LIGAS_JUGADORES, METRICAS_JUGADOR } = require(path.join(RAIZ, "lib", "buscador", "modelo.ts"));

const MINUTOS = 180;
let previo = null;
try {
  previo = JSON.parse(fs.readFileSync(SALIDA, "utf8"));
} catch {
  previo = null;
}

const ligas = [];
for (const liga of LIGAS_JUGADORES) {
  const dir = path.join(RAIZ, liga.carpeta);
  const ficheros = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => (liga.patron ? new RegExp(liga.patron, "i") : /\.xlsx$/i).test(f)) : [];
  const porClave = new Map();
  for (const f of ficheros) {
    let filas = [];
    try {
      filas = jugadoresDeXlsx(fs.readFileSync(path.join(dir, f)));
    } catch (e) {
      console.warn(`  ${liga.slug}/${f}: no se lee (${e.message})`);
      continue;
    }
    for (const j of filas) {
      if (j.temporada === "anterior" || j.minutos < MINUTOS) continue;
      const clave = `${j.jugador}|${j.equipo}`;
      const hay = porClave.get(clave);
      /* El mismo jugador en dos ficheros: el de más minutos es el más reciente. */
      if (!hay || j.minutos > hay.minutos) porClave.set(clave, j);
    }
  }
  if (!porClave.size) {
    const antes = previo?.ligas?.find((l) => l.slug === liga.slug);
    if (antes) ligas.push(antes);
    console.log(`  ${liga.slug}: sin ficheros${antes ? ", se deja la de antes" : ""}`);
    continue;
  }
  const r = (x, d) => (Number.isFinite(x) ? Math.round(x * 10 ** d) / 10 ** d : null);
  const jugadores = [...porClave.values()].map((j) => [
    j.jugador,
    j.equipo,
    j.posicion,
    j.edad || null,
    j.minutos,
    j.partidos || null,
    j.pie || "",
    j.altura || null,
    ...METRICAS_JUGADOR.map((m) => r(j.datos[m.col], 2)),
  ]);
  ligas.push({ slug: liga.slug, nombre: liga.nombre, corto: liga.corto, nivel: liga.nivel, jugadores });
  console.log(`  ${liga.slug}: ${jugadores.length} jugadores`);
}

const salida = {
  version: 1,
  generado: new Date().toISOString(),
  orden: ["jugador", "equipo", "posicion", "edad", "minutos", "partidos", "pie", "altura", ...METRICAS_JUGADOR.map((m) => m.k)],
  ligas,
};
fs.writeFileSync(SALIDA, JSON.stringify(salida));
console.log(`RESUMEN: ${ligas.reduce((a, l) => a + l.jugadores.length, 0)} jugadores en ${ligas.length} ligas → public/data/buscador-jugadores.json (${Math.round(fs.statSync(SALIDA).size / 1024)} KB)`);
