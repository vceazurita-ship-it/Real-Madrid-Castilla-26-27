/**
 * LAS HORAS DE LOS PARTIDOS, DE LA RFEF EN X (09/12/2026).
 *
 * El analista: «la cuenta de X de la RFEF, que es quien los publica». Desde que
 * BeSoccer bloquea (02/12), la J17 y siguientes estaban a 00:00 en el
 * calendario y el directo no tenía las horas del grupo. @Primera_RFEF publica
 * «HORARIOS Y TELEVISIONES | JORNADA N» con una imagen por grupo («HORARIOS
 * G2 / J 17») y, si cambia algo, «ACTUALIZACIÓN | …» con las imágenes nuevas.
 *
 *   1. Busca en X (el Chrome de X, perfil rmcf-x, puerto 9336, con su sesión)
 *      las publicaciones de @Primera_RFEF con «horarios»; el texto y las
 *      fotos salen de la ficha pública de cada una (cdn.syndication).
 *   2. Por jornada se queda la publicación más nueva (la actualización manda).
 *   3. Las imágenes las lee Claude Code (sólo la herramienta Read) y devuelve
 *      los partidos del Grupo 2 con día y hora, en JSON; se comprueba aquí.
 *   4. Deja `.cache/rfef-horarios/horarios.json` (el directo del grupo lo usa
 *      antes que la caché del informe de rivales) y pone la hora en
 *      `castilla:calendario` a nuestro partido de esa jornada si no la tenía o
 *      era otra.
 *
 *   node scripts/rfef-horarios.mjs           lo hace
 *   node scripts/rfef-horarios.mjs --seco    lee y dice qué cambiaría, sin escribir
 *   node scripts/rfef-horarios.mjs --rehacer vuelve a leer las imágenes ya leídas
 *
 * Termina con «RESUMEN: …». Códigos: 0 bien · 3 falta la sesión de X ·
 * 4 X pide comprobación · 1 fallo.
 */
import fs from "node:fs";
import path from "node:path";
import { RAIZ, X, claude, claro, pausa } from "./x-comun.mjs";
import { MIRA_PAGINA, PUBLICACIONES_X, abreChrome, conecta } from "./x-lector.mjs";
import { guardaDoc, leeDocs } from "./docs-base.mjs";

const CUENTA = "Primera_RFEF";
const GRUPO = 2;
const CARPETA = path.join(RAIZ, ".cache", "rfef-horarios");
const ESTADO = path.join(CARPETA, "estado.json");
const SALIDA = path.join(CARPETA, "horarios.json");
const SECO = process.argv.includes("--seco");
const REHACER = process.argv.includes("--rehacer");

fs.mkdirSync(CARPETA, { recursive: true });
const leeJson = (f, d) => {
  try {
    return JSON.parse(fs.readFileSync(f, "utf8"));
  } catch {
    return d;
  }
};

function fin(codigo, texto) {
  console.log(`RESUMEN: Horarios de la RFEF: ${texto}`);
  process.exit(codigo);
}

/* ------------------------------------------------------------------ */
/*  1. LAS PUBLICACIONES                                               */
/* ------------------------------------------------------------------ */

/* Texto y fotos de cada publicación tal como salen en la búsqueda (sesión de X del Chrome del club). */
const dePagina = new Map();

async function idsDeHorarios() {
  if (!(await abreChrome())) fin(1, "no arranca el Chrome de X");
  const c = await conecta();
  try {
    await c.ve(`https://x.com/search?q=${encodeURIComponent(`from:${CUENTA} horarios`)}&src=typed_query&f=live`);
    await pausa(4000, 6000);
    const pagina = await c.evalua(MIRA_PAGINA);
    if (X.pideComprobacion(pagina.url, pagina.marcas)) fin(4, "X pide comprobación: no se insiste");
    if (X.pideEntrar(pagina.url, pagina.marcas)) fin(3, "falta iniciar sesión en X (scripts\\x-sesion.cmd)");
    const ids = new Set();
    for (let vuelta = 0; vuelta < 3; vuelta++) {
      const xs = await c.evalua(
        /* 24/12/2026: los dos diseños de X (ver PUBLICACIONES_X en x-lector.mjs). */
        `${PUBLICACIONES_X}.filter((p) => p.autor.toLowerCase() === ${JSON.stringify(CUENTA.toLowerCase())})`,
      );
      for (const p of xs ?? []) {
        ids.add(p.id);
        const a = X.leeArticulo(p.html);
        /* Lo que ya se ve en la página, por si la ficha pública no responde (ver `ficha`). */
        if (a && !dePagina.has(p.id))
          dePagina.set(p.id, {
            text: a.texto,
            mediaDetails: a.imagenes.map((u) => ({ type: "photo", media_url_https: u.replace(/\?format=(\w+).*$/, ".$1") })),
          });
      }
      await c.evalua("window.scrollBy(0, Math.round(window.innerHeight * 1.5))");
      await pausa(2500, 4000);
    }
    return [...ids];
  } finally {
    c.cierra();
  }
}

const token = (id) => ((Number(id) / 1e15) * Math.PI).toString(36).replace(/(0+|\.)/g, "");
/* 24/12/2026: la ficha pública (cdn.syndication) da 403 a todo desde el cambio de
   diseño de X; entonces vale lo leído en la propia búsqueda (dePagina). */
async function ficha(id) {
  try {
    const r = await fetch(`https://cdn.syndication.twimg.com/tweet-result?id=${id}&lang=es&token=${token(id)}`, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(30_000) });
    if (!r.ok) throw new Error(`ficha ${id}: ${r.status}`);
    return await r.json();
  } catch (e) {
    if (dePagina.has(id)) return dePagina.get(id);
    throw e;
  }
}

/* ------------------------------------------------------------------ */
/*  2. LA IMAGEN DEL GRUPO 2, LEÍDA POR CLAUDE                         */
/* ------------------------------------------------------------------ */

const ENCARGO = (rutas, jornada) => `Lee con la herramienta Read estas imágenes de la cuenta de X de Primera Federación (RFEF). Son los horarios de la jornada ${jornada}; cada imagen es de un grupo («HORARIOS G1 / J …» o «HORARIOS G2 / J …»).

${rutas.map((r) => `- ${r}`).join("\n")}

Devuelve SÓLO un JSON, sin texto alrededor ni bloque de código, con la imagen del GRUPO 2:
{"grupo": 2, "jornada": <número de la imagen>, "partidos": [{"local": "...", "visitante": "...", "dia": "DD/MM", "hora": "HH:MM"}]}

Reglas: los nombres de los equipos tal y como salen; «dia» y «hora» tal cual (la hora en 24 h con dos dígitos, «16:00»); si un partido no tiene hora, "hora": null. Si ninguna imagen es del grupo 2, devuelve {"grupo": null}. No inventes nada.`;

function leeJsonDe(texto) {
  const i = texto.indexOf("{");
  const j = texto.lastIndexOf("}");
  if (i < 0 || j <= i) return null;
  try {
    return JSON.parse(texto.slice(i, j + 1));
  } catch {
    return null;
  }
}

/** Temporada 2026/27: de julio a diciembre es 2026; de enero a junio, 2027. */
const anio = (mes) => (mes >= 7 ? 2026 : 2027);
const valido = (p) => p && typeof p.local === "string" && typeof p.visitante === "string" && /^\d{1,2}\/\d{1,2}$/.test(String(p.dia ?? "")) && (p.hora == null || /^\d{1,2}:\d{2}$/.test(String(p.hora)));

async function leeImagenes(id, fotos, jornada) {
  const rutas = [];
  for (const [i, u] of fotos.entries()) {
    const ruta = path.join(CARPETA, `${id}-${i + 1}.jpg`);
    if (!fs.existsSync(ruta)) {
      const r = await fetch(`${u}?name=large`, { signal: AbortSignal.timeout(30_000) });
      if (!r.ok) throw new Error(`foto ${u}: ${r.status}`);
      fs.writeFileSync(ruta, Buffer.from(await r.arrayBuffer()));
    }
    rutas.push(ruta);
  }
  const { codigo, texto } = await claude(ENCARGO(rutas, jornada), { cwd: CARPETA, argumentos: ["--allowedTools", "Read", "--model", "sonnet"], plazoMs: 6 * 60_000 });
  const j = leeJsonDe(texto);
  if (codigo !== 0 || !j) throw new Error(`Claude no ha devuelto el JSON (código ${codigo}): ${texto.slice(-200)}`);
  if (j.grupo == null) return null;
  if (Number(j.grupo) !== GRUPO) throw new Error(`la imagen leída es del grupo ${j.grupo}`);
  const partidos = (j.partidos ?? []).filter(valido);
  if (partidos.length < 8) throw new Error(`sólo ${partidos.length} partidos legibles del grupo ${GRUPO}`);
  return {
    jornada: Number(j.jornada) || jornada,
    partidos: partidos.map((p) => {
      const [d, m] = String(p.dia).split("/").map(Number);
      const fecha = `${anio(m)}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const hora = p.hora ? String(p.hora).padStart(5, "0") : null;
      return { cuando: hora ? `${fecha}T${hora}` : `${fecha}T00:00`, conHora: Boolean(hora), local: p.local.trim(), visitante: p.visitante.trim() };
    }),
  };
}

/* ------------------------------------------------------------------ */
/*  3. AL CALENDARIO                                                   */
/* ------------------------------------------------------------------ */

/** «2026-12-20T16:00» (hora de Madrid) → «2026-12-20T16:00:00+01:00». */
function conDesfase(local) {
  const [f, h] = local.split("T");
  const prueba = new Date(`${f}T12:00:00Z`);
  const nombre = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Madrid", timeZoneName: "shortOffset" }).formatToParts(prueba).find((x) => x.type === "timeZoneName")?.value ?? "GMT+1";
  const horas = Number(nombre.replace("GMT", "") || 0);
  return `${f}T${h}:00${horas >= 0 ? "+" : "-"}${String(Math.abs(horas)).padStart(2, "0")}:00`;
}

/* ------------------------------------------------------------------ */

const estado = leeJson(ESTADO, { jornadas: {} });
let ids;
try {
  ids = await idsDeHorarios();
} catch (e) {
  fin(1, `no se ha podido leer X (${claro(e)})`);
}
console.log(`@${CUENTA}: ${ids.length} publicaciones con «horarios»`);

/* La más nueva de cada jornada con imagen (los ids de X crecen con el tiempo); las actualizaciones sólo de texto, aparte. */
const porJornada = new Map();
const retoques = [];
for (const id of ids) {
  let j;
  try {
    j = await ficha(id);
  } catch (e) {
    console.log(`  ${id}: ${claro(e)}`);
    continue;
  }
  const texto = String(j.text ?? "").normalize("NFKC");
  const m = texto.match(/HORARIOS\s+Y\s+TELEVISIONES\s*\|\s*JORNADA\s*(\d+)/i);
  const fotos = (j.mediaDetails ?? []).filter((x) => x.type === "photo").map((x) => x.media_url_https);
  if (!m) continue;
  const jornada = Number(m[1]);
  /* «ACTUALIZACIÓN» sin imagen: «➡️ @NASTICTARRAGONA - @AntequeraCF (sábado 12 de diciembre a las 18:45 horas)». */
  if (!fotos.length) {
    if (/ACTUALIZACI[ÓO]N/i.test(texto)) retoques.push({ id, jornada, texto });
    continue;
  }
  const ya = porJornada.get(jornada);
  if (!ya || BigInt(id) > BigInt(ya.id)) porJornada.set(jornada, { id, fotos, actualizacion: /ACTUALIZACI[ÓO]N/i.test(texto) });
  await pausa(300, 600);
}

let leidas = 0;
const fallos = [];
for (const [jornada, p] of [...porJornada].sort((a, b) => a[0] - b[0])) {
  if (!REHACER && estado.jornadas[jornada]?.id === p.id) continue;
  try {
    const r = await leeImagenes(p.id, p.fotos, jornada);
    if (!r) {
      console.log(`  J${jornada}: ninguna imagen del grupo ${GRUPO}`);
      continue;
    }
    estado.jornadas[r.jornada] = { id: p.id, actualizacion: p.actualizacion, leidoEn: new Date().toISOString(), partidos: r.partidos };
    leidas++;
    console.log(`  J${r.jornada}${p.actualizacion ? " (actualización)" : ""}: ${r.partidos.length} partidos`);
    for (const x of r.partidos.filter((x) => /castilla/i.test(`${x.local} ${x.visitante}`))) console.log(`    nuestro: ${x.cuando} ${x.local} - ${x.visitante}`);
  } catch (e) {
    fallos.push(`J${jornada}: ${claro(e)}`);
    console.log(`  J${jornada}: ${claro(e)}`);
  }
}

/* Las actualizaciones de texto posteriores a la imagen de su jornada, encima. */
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const plano = (t) => String(t).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const casaArroba = (arroba, nombre) => plano(nombre).split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !["real", "club", "union", "deportiva"].includes(w)).some((w) => plano(arroba).includes(w));
let retocados = 0;
for (const r of retoques.sort((a, b) => (BigInt(a.id) < BigInt(b.id) ? -1 : 1))) {
  const e = estado.jornadas[r.jornada];
  if (!e || BigInt(r.id) < BigInt(e.id) || (e.retoques ?? []).includes(r.id)) continue;
  for (const l of r.texto.split(/\r?\n/)) {
    const m = l.match(/@(\w+)\s*[-–]\s*@(\w+)\s*\(\s*\S+\s+(\d{1,2})\s+de\s+(\p{L}+)\s+a\s+las\s+(\d{1,2}[:.]\d{2})/u);
    if (!m) continue;
    const mes = MESES.indexOf(plano(m[4])) + 1;
    const p = e.partidos.find((x) => casaArroba(m[1], x.local) && casaArroba(m[2], x.visitante));
    if (!mes || !p) {
      console.log(`  J${r.jornada}: no sé a qué partido va «${l.trim().slice(0, 80)}»`);
      continue;
    }
    p.cuando = `${anio(mes)}-${String(mes).padStart(2, "0")}-${m[3].padStart(2, "0")}T${m[5].replace(".", ":").padStart(5, "0")}`;
    p.conHora = true;
    retocados++;
    console.log(`  J${r.jornada} (actualización de texto): ${p.local} - ${p.visitante} → ${p.cuando}`);
  }
  e.retoques = [...(e.retoques ?? []), r.id];
}

const todos = Object.entries(estado.jornadas).flatMap(([j, e]) => e.partidos.map((x) => ({ ...x, jornada: Number(j), fuente: `@${CUENTA}`, id: e.id })));
if (!SECO) {
  fs.writeFileSync(ESTADO, JSON.stringify(estado, null, 1));
  fs.writeFileSync(SALIDA, JSON.stringify({ hechoEn: new Date().toISOString(), partidos: todos.filter((x) => x.conHora).map(({ conHora, ...x }) => (void conHora, x)) }, null, 1));
}

/*
| Todas las horas del grupo en `rfef:horarios` (02/01/2027, analista: «los
| horarios de los partidos de la jornada para la quiniela o para cualquier otra
| cosa que se use … de X de la RFEF»). La quiniela los pinta en cada partido
| (lib/quiniela/horarios.ts). Sólo se escribe si cambian: unos 10 KB.
*/
try {
  const partidos = todos.filter((x) => x.conHora).map((x) => ({ jornada: x.jornada, local: x.local, visitante: x.visitante, cuando: x.cuando, fuente: x.fuente }));
  const previo = (await leeDocs(["rfef:horarios"]))["rfef:horarios"];
  const igual = JSON.stringify(previo?.partidos ?? []) === JSON.stringify(partidos);
  if (!igual && partidos.length && !SECO) await guardaDoc("rfef:horarios", "castilla", { actualizadoEn: new Date().toISOString(), fuente: `@${CUENTA}`, partidos });
  console.log(`rfef:horarios: ${igual ? "sin cambios" : SECO ? `escribiría ${partidos.length} partidos` : `${partidos.length} partidos guardados`}`);
} catch (e) {
  fallos.push(`rfef:horarios: ${claro(e)}`);
}

/* Nuestro calendario: la hora de cada partido del Castilla que la RFEF ya ha dado. */
const cambios = [];
try {
  const docs = await leeDocs(["castilla:calendario"]);
  const cal = docs["castilla:calendario"];
  for (const p of cal?.partidos ?? []) {
    const suyo = todos.find((x) => x.jornada === p.jornada && x.conHora && /castilla/i.test(`${x.local} ${x.visitante}`));
    if (!suyo || p.golesLocal != null) continue;
    const nuevo = conDesfase(suyo.cuando);
    if (String(p.cuando).slice(0, 16) === nuevo.slice(0, 16)) continue;
    cambios.push(`J${p.jornada} ${String(p.cuando).slice(0, 16).replace("T", " ")} → ${nuevo.slice(0, 16).replace("T", " ")}`);
    p.cuando = nuevo;
    p.horaDe = `@${CUENTA}`;
  }
  if (cambios.length && !SECO) {
    cal.actualizadoEn = new Date().toISOString();
    await guardaDoc("castilla:calendario", "castilla", cal);
  }
} catch (e) {
  fallos.push(`calendario: ${claro(e)}`);
}

const conocidas = Object.keys(estado.jornadas).map(Number).sort((a, b) => a - b);
fin(
  fallos.length && !leidas && !cambios.length ? 1 : 0,
  `${leidas ? `${leidas} jornada(s) leídas` : "nada nuevo"}${retocados ? `, ${retocados} cambio(s) de hora de sus actualizaciones` : ""}${conocidas.length ? ` (con horas: J${conocidas[0]}-J${conocidas[conocidas.length - 1]})` : ""}; ${
    cambios.length ? `${SECO ? "cambiaría" : "calendario"}: ${cambios.join(", ")}` : "el calendario ya tenía esas horas"
  }${fallos.length ? `; fallos: ${fallos.join(" | ")}` : ""}`,
);
