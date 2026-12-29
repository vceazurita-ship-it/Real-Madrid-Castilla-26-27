/**
 * SIN CÁMARA TÁCTICA, LO QUE SE PUEDA SALE DE OPTA (29/12/2026).
 *
 *   node scripts/partido/opta-sin-tactica.cjs --carpeta "<carpeta del partido>" [--en-seco]
 *
 * Petición del analista (29/12/2026, J17 Huesca): «al no tener el vídeo en
 * cámara táctica saca esos datos de Opta, y que siempre se tenga en cuenta».
 * Lo lanza `analisis-partido.cjs` justo después de preparar la base y otra
 * vez antes de escribir, sólo si el partido no tiene `videoTactico`.
 *
 * Lo que da la cámara táctica y cómo se cubre sin ella:
 *  - Sitio de cada falta (zona, carril, distancia hacia la portería que
 *    ataca quien la saca): de las coordenadas del «FreeKick» de Opta, que son
 *    exactas (la base de Hudl sólo trae tercio y banda). Se cambia en la base
 *    (`faltas/of-hudl.csv`, `def-hudl.csv`) y, si ya existen, en
 *    `ANALISIS FALTAS/<slug>/of-partido.csv` y `def-partido.csv`. La nota
 *    lleva «Sitio: Opta.».
 *  - El desfase táctica − Hudl: no hay nada que atar, el segundo es el de
 *    Hudl. Se deja `ANALISIS TRANSICIONES/<slug>/tramos.json` = [] (lo que
 *    dice el manual) para que nada lo espere.
 *  - Defensores «entre» la falta y la portería: Opta apunta eventos, no dónde
 *    está cada jugador. Se quedan con «?» si la tele no los enseña, y el
 *    verificador no lo cuenta como fallo cuando no hay táctica.
 *  - El vídeo de robos y pérdidas sale de Hudl (transiciones-cortes) y de
 *    Opta (opta-acciones-video): no necesita la táctica.
 *
 * Empareja cada fila con la falta de Opta del mismo lado, la misma parte y el
 * minuto más cercano (±2), y si hay dos, la del mismo infractor. Sale con 0 si
 * todo va bien (aunque alguna fila no case: lo dice), 1 si no puede leer Opta.
 */
const fs = require("node:fs");
const path = require("node:path");

const { REPO, CLUB, leePartido } = require("./comun.cjs");

require(path.join(REPO, "scripts", "cargador-ts.cjs"));
const { createClient } = require(path.join(REPO, "lib", "datos", "cliente.cjs"));
const { entorno } = require(path.join(REPO, "scripts", "supabase-local.cjs"));
const { partidosCastilla, faltasDelPartido } = require(path.join(REPO, "lib", "opta-respaldo", "calcula.ts"));

const arg = (n) => {
  const i = process.argv.indexOf(`--${n}`);

  return i > 0 ? process.argv[i + 1] : null;
};

const CARPETA = arg("carpeta");
const EN_SECO = process.argv.includes("--en-seco");
const FORZAR = process.argv.includes("--forzar");

if (!CARPETA) {
  console.error('Uso: node scripts/partido/opta-sin-tactica.cjs --carpeta "<carpeta>" [--en-seco]');
  process.exit(1);
}

const P = leePartido(CARPETA);

const sinAcentos = (s) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** «T1 min 8. Falta de Jorge Cestero (del Castilla) sobre …» → parte, minuto, infractor. */
function leeNota(nota) {
  const m = /T(\d)\s+min\s+(\d+)/.exec(nota ?? "");
  const quien = /(?:Falta|Penalti) de ([^(]+?)\s*\(/.exec(nota ?? "");

  return m ? { parte: Number(m[1]), minuto: Number(m[2]), quien: quien ? quien[1].trim() : "" } : null;
}

/** El minuto de la hoja (29'22" es el 30), el mismo que lleva la nota de Opta: «T1 min 30.». */
const minutoOpta = (f) => {
  const m = /T\d\s+min\s+(\d+)/.exec(String(f.nota ?? ""));

  return m ? Number(m[1]) : NaN;
};

const mismoJugador = (a, b) => {
  const x = sinAcentos(a).split(/\s+/).filter((t) => t.length > 2);
  const y = sinAcentos(b);

  return x.length > 0 && x.some((t) => y.includes(t));
};

const MARCA = "Sitio: Opta.";

/** id → nota de la base de Hudl («T1 min 8. Falta de …»), para casar las filas que ya ha reescrito el análisis. */
const NOTA_BASE = new Map(
  ["of-hudl.csv", "def-hudl.csv"].flatMap((f) => {
    const fichero = path.join(CARPETA, "faltas", f);

    if (!fs.existsSync(fichero)) return [];

    return fs
      .readFileSync(fichero, "utf8")
      .split(/\r?\n/)
      .filter((l) => /^(of|def)-c?\d+;/i.test(l.trim()))
      .map((l) => {
        const c = l.split(";");

        return [c[0], c[5]];
      });
  }),
);

function aplica(fichero, lado, faltas, usadas, esBase) {
  if (!fs.existsSync(fichero)) return null;

  const lineas = fs.readFileSync(fichero, "utf8").split(/\r?\n/);
  let cambiadas = 0;
  let filas = 0;
  const sinCasar = [];

  const salida = lineas.map((l) => {
    if (esBase && l.startsWith("#")) {
      return l.replace(
        /revisar zona\/carril\/distancia\/entre con la cámara táctica/,
        "sin cámara táctica: zona/carril/distancia salen de Opta (no se tocan); entre con ? si la tele no los enseña",
      );
    }

    if (!/^(of|def)-c?\d+;/i.test(l.trim())) return l;

    filas += 1;

    const c = l.split(";");
    /* El análisis reescribe la nota a su manera: el minuto sale de la fila de la base con el mismo id. */
    const n = leeNota(c[5]) ?? leeNota(NOTA_BASE.get(c[0]));

    if (!n) {
      sinCasar.push(c[0]);

      return l;
    }

    const candidatas = faltas
      .map((f, i) => ({ f, i, d: Math.abs(minutoOpta(f) - n.minuto) }))
      .filter(({ f, i, d }) => !usadas.has(i) && f.lado === lado && f.optaEvento?.parte === n.parte && d <= 2)
      .sort((a, b) => {
        const ja = mismoJugador(n.quien, a.f.nota) ? 0 : 1;
        const jb = mismoJugador(n.quien, b.f.nota) ? 0 : 1;

        return a.d - b.d || ja - jb;
      });

    /* Con el mismo minuto, gana el del mismo infractor. */
    const mejor = candidatas.find((x) => x.d === candidatas[0]?.d && mismoJugador(n.quien, x.f.nota)) ?? candidatas[0];

    if (!mejor) {
      sinCasar.push(c[0]);

      return l;
    }

    usadas.add(mejor.i);

    const antes = c.slice(1, 4).join(";");

    c[1] = mejor.f.zona;
    c[2] = mejor.f.carril;
    c[3] = mejor.f.distancia;

    if (!String(c[5] ?? "").includes(MARCA)) c[5] = `${String(c[5] ?? "").trim()} ${MARCA}`.trim();

    if (c.slice(1, 4).join(";") !== antes) cambiadas += 1;

    return c.join(";");
  });

  if (!EN_SECO) fs.writeFileSync(fichero, salida.join(lineas.length && /\r\n/.test(fs.readFileSync(fichero, "utf8")) ? "\r\n" : "\n"), "utf8");

  return { filas, cambiadas, sinCasar };
}

(async () => {
  if (P.videoTactico && !FORZAR) {
    console.log("RESUMEN: el partido tiene cámara táctica: no hace falta Opta en su lugar");

    return;
  }

  /* El desfase: sin táctica no hay nada que atar. */
  const tramos = path.join(CLUB, "ANALISIS TRANSICIONES", P.slug, "tramos.json");

  if (fs.existsSync(path.dirname(tramos)) && !fs.existsSync(tramos) && !EN_SECO) {
    fs.writeFileSync(tramos, "[]\n", "utf8");
    console.log("  tramos.json = [] (sin cámara táctica, el segundo es el de Hudl)");
  }

  const env = entorno() ?? {};

  for (const [k, v] of Object.entries(env)) if (!process.env[k]) process.env[k] = v;

  const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

  const { data: filaPartidos, error } = await sb.from("app_documents").select("data").eq("key", "opta:partidos").maybeSingle();

  if (error || !filaPartidos?.data?.cols) {
    console.log(`RESUMEN: no se ha podido leer opta:partidos (${error?.message ?? "vacío"}): las faltas se quedan con el sitio de Hudl`);
    process.exitCode = 1;

    return;
  }

  const partido = partidosCastilla(filaPartidos.data, {}, []).find((p) => p.fecha === P.fecha);

  if (!partido) {
    console.log(`RESUMEN: Opta aún no tiene el partido del ${P.fecha}: las faltas se quedan con el sitio de Hudl`);

    return;
  }

  const { data: filaDirecto } = await sb.from("app_documents").select("data").eq("key", `opta:directo:${partido.partido}`).maybeSingle();

  if (!filaDirecto?.data?.eventos) {
    console.log(`RESUMEN: no está el evento a evento de Opta (opta:directo:${partido.partido}): las faltas se quedan con el sitio de Hudl`);

    return;
  }

  const faltas = faltasDelPartido(partido, filaDirecto.data).map((f) => ({ ...f, lado: f.lado === "ofensivo" ? "of" : "def" }));

  console.log(`  Opta: ${faltas.filter((f) => f.lado === "of").length} faltas a favor y ${faltas.filter((f) => f.lado === "def").length} en contra (partido ${partido.partido})`);

  const ficheros = [
    [path.join(CARPETA, "faltas", "of-hudl.csv"), "of", true],
    [path.join(CARPETA, "faltas", "def-hudl.csv"), "def", true],
    [path.join(CLUB, "ANALISIS FALTAS", P.slug, "of-partido.csv"), "of", false],
    [path.join(CLUB, "ANALISIS FALTAS", P.slug, "def-partido.csv"), "def", false],
  ];

  const partes = [];

  for (const [fichero, lado, esBase] of ficheros) {
    const r = aplica(fichero, lado, faltas, new Set(), esBase);

    if (!r) continue;

    const nombre = path.relative(CLUB, fichero).replace(/\\/g, "/");

    console.log(`  ${nombre}: ${r.filas - r.sinCasar.length} de ${r.filas} con su sitio de Opta (${r.cambiadas} cambiadas)${r.sinCasar.length ? ` · sin casar: ${r.sinCasar.join(", ")}` : ""}`);
    partes.push(`${path.basename(fichero)} ${r.filas - r.sinCasar.length}/${r.filas}`);
  }

  console.log(`RESUMEN: sin cámara táctica, el sitio de las faltas sale de Opta${EN_SECO ? " (en seco)" : ""} · ${partes.join(" · ")}`);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
