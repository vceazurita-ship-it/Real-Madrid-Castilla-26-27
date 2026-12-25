/**
 * CONDICIONAL AL DÍA (03/12/2026).
 *
 * El analista crea cada jornada una carpeta «J NN - RIVAL - …» dentro de
 * C:\Users\Usuario\Downloads\RMCF CASTILLA\CONDICIONAL con la exportación en
 * bruto de Catapult (un CSV por jugador). Esto la procesa sola:
 *   1. El partido: el del Castilla en opta:partidos cuya fecha cae a ±1 día de
 *      la «Reference time» del GPS (y se avisa si el rival de la carpeta no cuadra).
 *   2. El timeline de Hudl: el de .cache/hudl-clips/<partido> o se baja con
 *      scripts/hudl-partido.mjs. Si Hudl aún no lo tiene (07/12/2026, el analista:
 *      «si aún no está Hudl, que lo vaya haciendo con Opta y luego se actualice
 *      cuando esté Hudl»), se procesa con --sin-hudl (momentos de Opta) y se
 *      publica; en las pasadas siguientes, si la jornada está hecha con momentos
 *      «opta» y ya se puede bajar el timeline, se rehace con Hudl (aunque los CSV
 *      no hayan cambiado) y se avisa por correo («… actualizado con Hudl»).
 *   3. scripts/condicional/gps-partido.mjs. Si alguna prueba de certeza falla
 *      (código 3), no se publica nada y se reintenta en la siguiente pasada.
 * Una carpeta ya hecha no se repite, salvo que cambien sus ficheros.
 *
 *   node scripts/condicional/al-dia.mjs [--rehacer] [--ver] [--carpeta <nombre o J15>]
 *
 *   --carpeta: sólo esa jornada (el nombre de la carpeta, o «J15» / «15»). Lo usa
 *   el botón «Procesar ahora» de /condicional.
 *
 * 16/12/2026 · FORMATO DE LOS PREPARADORES FÍSICOS. Mandan, por partido, un zip con el
 * 10 Hz de todo el equipo («<fecha>_J01CAST_RIVAL_L.zip», un CSV con campo/banquillo
 * en cada muestra) y un Excel por partes («…por_partes.xlsx», cifras oficiales de
 * Catapult). Se dejan donde sea dentro de CONDICIONAL (p. ej. raw_liga_…/10hz/). Cada
 * zip es una jornada: su fecha sale del nombre y la jornada, del orden del calendario
 * de Opta (su «J15» puede estar mal: el del Zaragoza venía como J15). Si un partido
 * está a la vez en carpeta de OpenField y en zip, manda el zip. El Excel se pasa a
 * JSON (catapult-partes.py) y el motor cuadra con él distancias y minutos.
 *
 *   --sin-hudl: no baja el timeline de Hudl ahora (momentos de Opta; se rehace luego con Hudl).
 *   --sin-correo: no manda los avisos por jornada (para una carga de muchas de golpe).
 *
 * Lo llama scripts/clips-al-dia.cmd (cada 6 h). Termina con «RESUMEN: …».
 *
 * 25/12/2026 · RESULTADO DEFINITIVO. La J11 daba «NO VALE» en cada pasada (61
 * registros, ~6 min cada vez) y la J01/J02 preguntaban a Hudl por un timeline
 * que no llega. En .cache/condicional-al-dia.json se guarda, por partido:
 *   - «sin certeza» con la firma de sus ficheros (nombre, tamaño y fecha de los
 *     CSV/zip y del Excel de Catapult): no se reintenta hasta que cambien;
 *   - los intentos de Hudl sin timeline: uno cada 20 h como mucho y, pasados
 *     DIAS_HUDL días intentándolo, se deja con los momentos de Opta.
 * --rehacer o --carpeta (el botón «Procesar ahora») se saltan las dos cosas.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import crypto from "node:crypto";

const require = createRequire(import.meta.url);
require("../cargador-ts.cjs");
const { entorno } = require("../supabase-local.cjs");
for (const [k, v] of Object.entries(entorno() ?? {})) if (!process.env[k]) process.env[k] = v;
const { leeDocs } = await import("../docs-base.mjs");

const RAIZ = process.env.CONDICIONAL_DIR || "C:\\Users\\Usuario\\Downloads\\RMCF CASTILLA\\CONDICIONAL";
/* fileURLToPath (revisión 04/12): con `pathname` la carpeta «RMCF CASTILLA» salía como «RMCF%20CASTILLA» y no encontraba el timeline de Hudl ni los scripts. */
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const CASTILLA = "3kibouup3gxwnnxp3vhz83af7";
const REHACER = process.argv.includes("--rehacer");
const VER = process.argv.includes("--ver");
const SIN_CORREO = process.argv.includes("--sin-correo");
/* 24/12/2026: --sin-hudl = no se espera al Chrome de Hudl (ocupado horas con Wyscout); sale con
   momentos de Opta y las pasadas siguientes lo rehacen con Hudl en cuanto esté el timeline. */
const SIN_HUDL = process.argv.includes("--sin-hudl");
const SOLO = (() => {
  const i = process.argv.indexOf("--carpeta");
  return i > 0 ? process.argv[i + 1] : null;
})();
/* Lo definitivo de cada partido (25/12/2026). */
const ESTADO = path.join(path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", ".."), ".cache", "condicional-al-dia.json");
const DIAS_HUDL = 7;
const estado = (() => {
  try {
    return JSON.parse(fs.readFileSync(ESTADO, "utf8"));
  } catch {
    return {};
  }
})();
const guardaEstado = () => {
  if (VER) return;
  try {
    fs.mkdirSync(path.dirname(ESTADO), { recursive: true });
    fs.writeFileSync(ESTADO, JSON.stringify(estado, null, 1));
  } catch {
    /* sin estado: la próxima pasada lo vuelve a intentar */
  }
};
const firmaDe = (ficheros) =>
  crypto
    .createHash("sha1")
    .update(ficheros.map((x) => { const st = fs.statSync(x); return `${path.basename(x)}:${st.size}:${Math.round(st.mtimeMs)}`; }).sort().join("|"))
    .digest("hex")
    .slice(0, 16);
const llano = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function fin(texto, codigo = 0) {
  console.log(`RESUMEN: ${texto}`);
  process.exit(codigo);
}
if (!fs.existsSync(RAIZ)) fin(`no existe ${RAIZ}`);

const csvsDe = (dir) => {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...csvsDe(p));
    else if (/\.csv$/i.test(e.name)) out.push(p);
  }
  return out;
};
/* Los zip de 10 Hz de los preparadores, donde estén (16/12/2026), y su Excel por partes. */
const ZIP_10HZ = /^(\d{4}-\d{2}-\d{2})_(.+?)(?:_10hz)?\.(zip|csv)$/i;
const buscaFicheros = (dir, prueba, out = []) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) buscaFicheros(p, prueba, out);
    else if (prueba(e.name)) out.push(p);
  }
  return out;
};
const zips = buscaFicheros(RAIZ, (n) => ZIP_10HZ.test(n) && (/\.zip$/i.test(n) || /_10hz\.csv$/i.test(n)));
/* Su rival en el nombre: «J10MDCAST_CARTAGENA_L» → «cartagena». */
const rivalDelZip = (f) => llano(path.basename(f).match(ZIP_10HZ)?.[2] ?? "").replace(/^j\d+[a-z]*cast_/, "").replace(/_(l|v|md|n)$/, "").replace(/_/g, " ");
const fechaDelZip = (f) => path.basename(f).match(ZIP_10HZ)?.[1] ?? "";
/* El Excel por partes más reciente, a JSON si el JSON es más viejo. */
const excel = buscaFicheros(RAIZ, (n) => /por_partes\.xlsx$/i.test(n) && !n.startsWith("~$")).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
const catapultJson = [];
for (const x of excel) {
  const j = x.replace(/\.xlsx$/i, ".json");
  if (!fs.existsSync(j) || fs.statSync(j).mtimeMs < fs.statSync(x).mtimeMs) {
    const py = spawnSync(process.platform === "win32" ? "python" : "python3", ["-I", path.join(REPO, "scripts", "condicional", "catapult-partes.py"), x], { encoding: "utf8" });
    console.log((py.stdout || py.stderr || "").trim().split(/\r?\n/).pop());
  }
  if (fs.existsSync(j)) catapultJson.push(j);
}
const nombreDe = (c) => path.basename(c);
const entradas = [
  ...fs
    .readdirSync(RAIZ, { withFileTypes: true })
    .filter((e) => e.isDirectory() && /^J\s*\d+/i.test(e.name))
    .map((e) => ({ ruta: path.join(RAIZ, e.name), zip: false })),
  ...zips.map((z) => ({ ruta: z, zip: true })),
];
const carpetas = entradas.filter(({ ruta, zip }) => {
  if (!SOLO) return true;
  const nombre = nombreDe(ruta);
  const n = String(SOLO).match(/^\s*J?\s*(\d+)\s*$/i)?.[1];
  /* Un zip con «J16» se decide luego, con la jornada del calendario (su nombre puede traerla mal). */
  if (zip) return n ? true : llano(nombre).includes(llano(SOLO).trim()) || fechaDelZip(ruta) === String(SOLO).trim();
  return n ? Number(nombre.match(/^J\s*(\d+)/i)?.[1]) === Number(n) : llano(nombre).trim() === llano(SOLO).trim();
});
if (!carpetas.length) fin(SOLO ? `no hay ninguna carpeta de jornada que sea «${SOLO}» en CONDICIONAL` : "no hay carpetas de jornada en CONDICIONAL");

const docs = await leeDocs(["opta:partidos", "condicional:indice", "opta:directo:archivo"]);
const t = docs["opta:partidos"];
const partidos = t?.cols ? t.filas.map((f) => Object.fromEntries(t.cols.map((c, i) => [c, f[i]]))) : [];
const nuestros = partidos.filter((p) => p.teamId === CASTILLA);
/*
| 13/12/2026: opta:partidos se baja los lunes; el partido del sábado ya está
| en el directo de Opta (que es lo que usa el motor). Si no está en la lista
| de la temporada, se toma del archivo del directo.
*/
const rivalDirecto = new Map();
for (const p of docs["opta:directo:archivo"]?.partidos ?? []) {
  const eq = p?.equipos ?? [];
  if (p?.estado !== "Played" || !eq.includes("Real Madrid II") || nuestros.some((n) => n.partido === p.partido)) continue;
  nuestros.push({ partido: p.partido, fecha: p.fecha, teamId: CASTILLA });
  rivalDirecto.set(p.partido, eq.find((e) => e !== "Real Madrid II") ?? "");
}
/* La jornada: el orden del partido en el calendario de Opta (los nuestros, por fecha). */
const jornadaDe = (id) => {
  const orden = [...nuestros].sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  const i = orden.findIndex((p) => p.partido === id);
  return i >= 0 ? i + 1 : null;
};
const rivalDe = (id) => partidos.find((p) => p.partido === id && p.teamId !== CASTILLA)?.equipo ?? rivalDirecto.get(id) ?? "";
const hechos = new Map((docs["condicional:indice"]?.partidos ?? []).map((p) => [p.partido, p]));

const resumen = [];
/* Partidos que ya tienen zip de los preparadores: su carpeta de OpenField se deja (manda el zip). */
const conZip = new Set();
for (const { ruta, zip } of [...carpetas].sort((a, b) => Number(b.zip) - Number(a.zip))) {
  const carpeta = ruta;
  const nombre = path.basename(carpeta);
  const csvs = zip ? [carpeta] : csvsDe(carpeta);
  if (!zip && csvs.length < 8) {
    resumen.push(`${nombre}: ${csvs.length} CSV (se esperan los de todo el equipo), se espera`);
    continue;
  }
  /* La fecha del GPS: la del nombre del zip, o la «Reference time» del primer CSV. */
  /* m = [_, día, mes, año] en los dos casos. */
  const iso = zip ? fechaDelZip(carpeta).match(/^(\d{4})-(\d{2})-(\d{2})$/) : null;
  const m = zip ? (iso ? [iso[0], iso[3], iso[2], iso[1]] : null) : fs.readFileSync(csvs[0], "utf8").slice(0, 600).match(/Reference time\s*:\s*(\d+)\/(\d+)\/(\d+)/);
  if (!m) {
    resumen.push(`${nombre}: ${zip ? "el nombre no empieza por la fecha (AAAA-MM-DD_…)" : "el CSV no trae «Reference time» (¿es la exportación en bruto de OpenField?)"}`);
    continue;
  }
  const fechaGps = Date.UTC(+m[3], +m[2] - 1, +m[1]);
  const candidatos = nuestros.filter((p) => Math.abs(Date.parse(`${String(p.fecha).slice(0, 10)}T00:00:00Z`) - fechaGps) <= 864e5);
  if (candidatos.length !== 1) {
    resumen.push(`${nombre}: ${candidatos.length ? "más de un partido" : "ningún partido del Castilla en Opta"} a ±1 día del ${m[1]}/${m[2]}/${m[3]}; se reintenta`);
    continue;
  }
  const partido = candidatos[0].partido;
  const rival = rivalDe(partido);
  if (!zip && conZip.has(partido)) {
    resumen.push(`${nombre}: el partido ya va con el 10 Hz de los preparadores (zip); esta carpeta se deja`);
    continue;
  }
  const palabras = (zip ? rivalDelZip(carpeta) : llano(nombre).replace(/^j\s*\d+\s*-\s*/, "")).split(/[^a-z]+/).filter((w) => w.length >= 4 && !["rmcf", "castilla", "real", "madrid", "local", "visitante"].includes(w));
  /* Sin espacios también: «santandreu» es «Sant Andreu»; «nastic», «Gimnàstic». */
  const cuadraRival = !palabras.length || palabras.some((w) => llano(rival).includes(w) || llano(rival).replace(/[^a-z]/g, "").includes(w));
  if (!cuadraRival) {
    resumen.push(`${nombre}: la fecha del GPS da el partido contra ${rival}, que no es el de la carpeta; no se procesa`);
    continue;
  }
  if (zip) conZip.add(partido);
  const jornada = jornadaDe(partido);
  const soloN = SOLO && String(SOLO).match(/^\s*J?\s*(\d+)\s*$/i)?.[1];
  if (zip && soloN && Number(soloN) !== jornada) continue;
  /* ¿Ya está y no ha cambiado nada? */
  const ultimoCsv = Math.max(...csvs.map((f) => fs.statSync(f).mtimeMs));
  const previo = hechos.get(partido);
  const hudl = path.join(REPO, ".cache", "hudl-clips", partido);
  const hayTimeline = () => fs.existsSync(path.join(hudl, "timeline-hudl.json"));
  /* Hecha con los momentos de Opta (07/12/2026): sólo se rehace cuando llegue Hudl. */
  const deOpta = previo?.momentos === "opta";
  /* ¿Ya dio «sin certeza» con estos mismos ficheros? Entonces no se repite (25/12/2026). */
  const libre = REHACER || SOLO;
  /* 25/12/2026: el timeline de Hudl entra en la firma (nombre, tamaño, fecha): si llega o cambia, se vuelve a probar. */
  const timelineHudl = path.join(hudl, "timeline-hudl.json");
  const firmaAhora = () => firmaDe([...(zip ? [...csvs, ...catapultJson] : csvs), ...(hayTimeline() ? [timelineHudl] : [])]);
  const firma = firmaAhora();
  const est = (estado[partido] ??= {});
  if (!libre && est.sinCerteza && est.sinCerteza.firma === firma) {
    resumen.push(`${nombre}: SIN CERTEZA el ${String(est.sinCerteza.en).slice(0, 10)} (definitivo hasta que cambien sus ficheros o se pulse «Procesar ahora»)`);
    continue;
  }
  if (previo && !REHACER && Date.parse(previo.hecho) > ultimoCsv && !deOpta) {
    resumen.push(`${nombre}: ya está (vs ${rival})`);
    continue;
  }
  const soloPorHudl = previo && !REHACER && Date.parse(previo.hecho) > ultimoCsv && deOpta;
  if (VER) {
    resumen.push(
      soloPorHudl
        ? `${nombre}: hecha con momentos de Opta; se rehará con Hudl ${hayTimeline() ? "(el timeline ya está)" : "en cuanto se pueda bajar el timeline"} (vs ${rival})`
        : `${nombre}: se procesaría (vs ${rival}, ${partido}${hayTimeline() ? ", con Hudl" : ", con Hudl si se puede bajar y si no con Opta"})`,
    );
    continue;
  }
  /* El timeline de Hudl. */
  /* Hudl sin timeline: una vez cada 20 h y, tras DIAS_HUDL días de intentos, se deja (25/12/2026). */
  const hudlH = est.hudl ?? null;
  const hudlRendido = !libre && hudlH && Date.now() - Date.parse(hudlH.primero) > DIAS_HUDL * 864e5;
  const hudlReciente = !libre && hudlH && Date.now() - Date.parse(hudlH.ultimo) < 20 * 3600e3;
  if (!hayTimeline() && !SIN_HUDL && !hudlRendido && !hudlReciente) {
    fs.mkdirSync(hudl, { recursive: true });
    const h = spawnSync(process.execPath, ["scripts/hudl-partido.mjs", "--fecha", String(candidatos[0].fecha).slice(0, 10), "--salida", hudl], { cwd: REPO, stdio: "inherit" });
    if (h.status !== 0 || !hayTimeline()) {
      console.log(`  ${nombre}: Hudl aún no tiene el timeline (código ${h.status}); los momentos saldrán de Opta`);
      const ahora = new Date().toISOString();
      est.hudl = { primero: hudlH?.primero ?? ahora, ultimo: ahora, intentos: (hudlH?.intentos ?? 0) + 1 };
      guardaEstado();
    }
  }
  if (hayTimeline() && est.hudl) {
    delete est.hudl;
    guardaEstado();
  }
  const conHudl = hayTimeline();
  if (soloPorHudl && !conHudl) {
    resumen.push(
      hudlRendido
        ? `${nombre}: se queda con momentos de Opta (vs ${rival}); Hudl sin timeline desde hace más de ${DIAS_HUDL} días, ya no se pregunta («Procesar ahora» lo vuelve a intentar)`
        : `${nombre}: ya está con momentos de Opta (vs ${rival}); Hudl aún no tiene el timeline, se reintenta${hudlReciente ? " (una vez al día)" : ""}`,
    );
    continue;
  }
  const r = spawnSync(
    process.execPath,
    ["--max-old-space-size=4096", "scripts/condicional/gps-partido.mjs", "--carpeta", carpeta, "--partido", partido, ...(jornada ? ["--jornada", String(jornada)] : []), ...(zip && catapultJson.length ? ["--catapult", catapultJson.join(";")] : []), ...(conHudl ? ["--hudl", hudl] : ["--sin-hudl"])],
    { cwd: REPO, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
  );
  process.stdout.write(r.stdout ?? "");
  const linea = (r.stdout ?? "").match(/RESUMEN: (.*)/)?.[1] ?? `terminó con código ${r.status}`;
  /* Se recalcula: el timeline puede haberse bajado en esta misma pasada. */
  if (r.status === 3) est.sinCerteza = { firma: firmaAhora(), en: new Date().toISOString(), motivo: linea.slice(0, 160) };
  else if (r.status === 0) delete est.sinCerteza;
  if (r.status === 0 || r.status === 3) guardaEstado();
  resumen.push(`${nombre}: ${r.status === 0 ? (conHudl ? "publicado" : "publicado con momentos de Opta (pendiente de Hudl)") : r.status === 3 ? "SIN CERTEZA, no se publica" : "falló"} · ${linea}`);
  /* Rehecha con Hudl tras salir con Opta: un aviso propio. */
  if (r.status === 0 && conHudl && deOpta && !SIN_CORREO) {
    const web = process.env.WEB_PUBLICA || "https://rmcf-castilla.onrender.com";
    const texto = [
      `El GPS de la jornada (${nombre}, contra ${rival}) se había publicado con los momentos del juego sacados de Opta; Hudl ya tiene el partido y se ha rehecho con su timeline (balón en juego, posesiones y ABP).`,
      `Equipo: ${web}/condicional?partido=${partido}`,
      `Cómo se calcula y sus pruebas: ${web}/condicional?partido=${partido}&vista=metodo`,
    ].join("\n");
    const para = process.env.AVISO_CONDICIONAL || "v.ceazurita@gmail.com";
    spawnSync(process.execPath, ["scripts/aviso-correo.mjs", "--tipo", "condicional", para, `Condicional: ${nombre} actualizado con Hudl`, texto], { cwd: REPO, stdio: "inherit" });
  }
  /* Cada jornada nueva, un aviso con los enlaces (03/12/2026): lo que hay que mirar sin entrar a buscarlo. */
  if (r.status === 0 && !previo && !SIN_CORREO) {
    const salida = r.stdout ?? "";
    const acc = salida.match(/Acciones: (.*)/)?.[1] ?? "";
    const web = process.env.WEB_PUBLICA || "https://rmcf-castilla.onrender.com";
    const texto = [
      `El GPS de la jornada (${nombre}, contra ${rival}) ya está en Condicional.`,
      conHudl ? "" : "Los momentos del juego (balón en juego, posesiones, ABP) salen de Opta mientras Hudl no tenga el partido; se rehace solo cuando llegue y te aviso.",
      acc ? `Acciones: ${acc}.` : "",
      `Equipo: ${web}/condicional?partido=${partido}`,
      `Acciones (rupturas, presión tras pérdida, repliegues…): ${web}/condicional?partido=${partido}&vista=acciones`,
      `Jugadas con su vídeo: ${web}/condicional?partido=${partido}&vista=secuencias`,
      `Cómo se calcula y sus pruebas: ${web}/condicional?partido=${partido}&vista=metodo`,
    ].filter(Boolean).join("\n");
    const para = process.env.AVISO_CONDICIONAL || "v.ceazurita@gmail.com";
    spawnSync(process.execPath, ["scripts/aviso-correo.mjs", "--tipo", "condicional", para, `Condicional: ${nombre} listo`, texto], { cwd: REPO, stdio: "inherit" });
  }
}
fin(resumen.join(" | "));
