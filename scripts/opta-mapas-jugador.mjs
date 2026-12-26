/**
 * DÓNDE TOCA EL BALÓN CADA JUGADOR DE LA CATEGORÍA (OPTA, 26/12/2026).
 *
 *   node scripts/opta-mapas-jugador.mjs            consulta y guarda opta:mapas-jugador
 *   node scripts/opta-mapas-jugador.mjs --en-seco  consulta y deja copia en .cache/opta, sin guardar
 *
 * Lo pidió el analista para el PDF del once rival: «añadir a cada jugador su
 * mapita de calor de por dónde ha jugado más». Ningún documento tenía los
 * toques de los rivales con coordenadas (opta:castilla-eventos es sólo del
 * Castilla), así que aquí se pide ya agregado: los toques de cada jugador de
 * Primera RFEF esta temporada contados en una rejilla de 12 × 8.
 *
 * - Toque = evento con `event.toucherPlayerId` (pases, controles, regates,
 *   entradas, despejes, remates…): su recuento es la métrica «Touches» de
 *   Opta (Gori: 954 y 954, comprobado).
 * - Coordenadas de Opta: x 0-100 hacia la portería rival, y 0-100 con 0 en la
 *   banda DERECHA del que ataca. Columna = floor(x / 8,333) (0-11), fila =
 *   floor(y / 12,5) (0-7); el 100 cae en la última.
 * - `FROM team BY event` trae cada evento una vez por cada equipo del partido:
 *   se cuenta la mitad (Gori sale 1.908 en la categoría y 954 con su equipo).
 * - Una consulta por columna de la rejilla: la categoría entera de golpe
 *   pasaría del LIMIT y del plazo.
 *
 * Forma: { cols: ["playerId", "toques", "c0" … "c95"], filas, rejilla: [12, 8] },
 * celda = fila × 12 + columna. Sólo jugadores con 30 toques o más.
 *
 * También lo baja `scripts/opta-liga.mjs` en cada descarga de la temporada
 * (lunes y la mañana tras nuestro partido) con `mapasJugador`.
 */
import fs from "node:fs";
import path from "node:path";

const COLUMNAS = 12;
const FILAS = 8;
const MINIMO_TOQUES = 30;

/**
 * Los toques de la categoría en la rejilla. `consulta(sql, f, tabla)` es la de
 * `opta-ssql.mjs` o la de `opta-liga.mjs`: devuelve { cols, filas }.
 */
export async function mapasJugador(consulta, sseas) {
  const f = { sseas: [sseas] };
  const ancho = 100 / COLUMNAS;
  const alto = 100 / FILAS;

  /** playerId → recuentos dobles por celda. */
  const porJugador = new Map();

  for (let cx = 0; cx < COLUMNAS; cx++) {
    const desde = (cx * ancho).toFixed(4);
    const hasta = cx === COLUMNAS - 1 ? "100.01" : ((cx + 1) * ancho).toFixed(4);
    const sql =
      `SELECT event.toucherPlayerId AS jid, floor(event.y / ${alto}) AS cy, count(event.x) AS n FROM team BY event ` +
      `WHERE event.toucherPlayerId IS NOT NULL AND event.x >= ${desde} AND event.x < ${hasta} ` +
      `GROUP BY event.toucherPlayerId, floor(event.y / ${alto}) LIMIT 60000`;
    const r = await consulta(sql, f, "team t");
    const [iJ, iY, iN] = ["jid", "cy", "n"].map((c) => r.cols.indexOf(c));

    if (r.filas.length >= 60000) console.log(`AVISO: columna ${cx} llega al LIMIT; puede faltar algo.`);

    for (const fila of r.filas) {
      const jid = fila[iJ];
      const n = Number(fila[iN]) || 0;

      if (!jid || !n) continue;

      const cy = Math.min(FILAS - 1, Math.max(0, Number(fila[iY]) || 0));
      const celdas = porJugador.get(jid) ?? new Array(COLUMNAS * FILAS).fill(0);

      celdas[cy * COLUMNAS + cx] += n;
      porJugador.set(jid, celdas);
    }

    process.stdout.write(`  mapas de toques: columna ${cx + 1}/${COLUMNAS}\r`);
  }

  process.stdout.write("\n");

  const filas = [];

  for (const [jid, dobles] of porJugador) {
    const celdas = dobles.map((n) => Math.round(n / 2));
    const toques = celdas.reduce((a, b) => a + b, 0);

    if (toques >= MINIMO_TOQUES) filas.push([jid, toques, ...celdas]);
  }

  filas.sort((a, b) => b[1] - a[1]);

  return {
    cols: ["playerId", "toques", ...Array.from({ length: COLUMNAS * FILAS }, (_, i) => `c${i}`)],
    filas,
    rejilla: [COLUMNAS, FILAS],
    temporada: sseas,
    fecha: new Date().toISOString().slice(0, 10),
  };
}

async function principal() {
  const EN_SECO = process.argv.includes("--en-seco");
  const { conectaOpta } = await import("./opta-ssql.mjs");
  const opta = await conectaOpta();

  if (!opta) throw new Error("No hay pestaña de Opta viva en el Chrome del club (puerto 9335) ni OPTA_USUARIO/OPTA_CLAVE.");

  let doc;

  try {
    doc = await mapasJugador(opta.consulta, await opta.temporada());
  } finally {
    opta.cierra();
  }

  const json = JSON.stringify(doc);
  const cache = path.join(".cache", "opta");

  fs.mkdirSync(cache, { recursive: true });
  fs.writeFileSync(path.join(cache, "opta-mapas-jugador.json"), json);
  console.log(`${doc.filas.length} jugadores con ${MINIMO_TOQUES}+ toques · ${(json.length / 1024).toFixed(0)} KB`);

  if (EN_SECO) {
    console.log("En seco: no se guarda nada.");
    return;
  }

  const { guardaDoc } = await import("./docs-base.mjs");

  await guardaDoc("opta:mapas-jugador", "opta", doc);
  console.log("Guardado opta:mapas-jugador.");
}

if (process.argv[1]?.replace(/\\/g, "/").endsWith("opta-mapas-jugador.mjs")) {
  principal()
    .then(() => process.exit(0))
    .catch((e) => {
      console.error(String(e?.message ?? e));
      process.exit(1);
    });
}
