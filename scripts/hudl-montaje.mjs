/**
 * EL VÍDEO DE CADA LISTA DE HUDL, COMO LOS DE CLIPS RIVAL (11/12/2026).
 *
 *   node scripts/hudl-montaje.mjs                lo que haya cambiado (clips nuevos, edición, «Volver a montar»)
 *   node scripts/hudl-montaje.mjs --lista JARDI  sólo las listas cuyo título lleve eso
 *   node scripts/hudl-montaje.mjs --ver          dice qué montaría, sin bajar ni subir nada
 *   node scripts/hudl-montaje.mjs --forzar       vuelve a montar aunque no haya cambios
 *   node scripts/hudl-montaje.mjs --todos        también otros rivales (por defecto, sólo el próximo: 12/12/2026)
 *
 * El analista: «deben aparecer en Clips rival y que tengan exactamente la
 * misma funcionalidad». Cada lista «RIVAL - JUGADOR» de `hudl:clips-rival`
 * (scripts/hudl-clips-rival.mjs) sale en UN vídeo como el de Opta
 * (scripts/opta-clips-jugador.mjs → monta): carátula del club, cada clip con
 * su rótulo (jugador, etiqueta de Wyscout, partido y fecha), la marca del
 * analista con la pausa y el haz (scripts/clips-comun.mjs → marcaYComprime),
 * su fotograma para marcar y el vídeo en `privado/hudl-lista/` de B2.
 *
 * Con edición (`hudl:clips-edicion`, lib/clips-edicion.ts, sección «hudl»)
 * manda SU lista: orden, quitados, segundos antes y después de la mitad del
 * clip (del «bruto» con margen si lo hay; si no, del clip tal cual) y marca.
 *
 * Lo lanzan scripts/hudl-clips-rival.mjs al acabar y scripts/clips-montaje.mjs
 * («Volver a montar», encargo `clips-video`). Documento `hudl:clips-montaje`
 * (lib/hudl-montaje.ts). Termina con «RESUMEN: …»; códigos 0 bien · 1 fallo.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

import { baseConfigurada, guardaDoc, leeDocs } from "./docs-base.mjs";
import { duracion, ESCALA, ffmpeg, fotograma, INTERMEDIO, marcaYComprime, rutaFoto, SALIDA } from "./clips-comun.mjs";

const require = createRequire(import.meta.url);
const { entorno } = require("./supabase-local.cjs");

for (const [k, v] of Object.entries(entorno() ?? {})) if (!process.env[k]) process.env[k] = v;

require("./cargador-ts.cjs");

const E = require("../lib/clips-edicion.ts");
const H = require("../lib/hudl-clips.ts");
const M = require("../lib/hudl-montaje.ts");
const b2 = require("./b2.cjs");
const { caratulaJpeg, leeHojaRivales, datosRival } = require("./caratula-node.cjs");

/* Si cambia cómo se monta, cambia la versión y se rehace todo. */
const VERSION = "h2";
const CARATULA = 3;
const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const CACHE = path.join(RAIZ, ".cache", "hudl-montaje");
const FUENTE = ["C:/Windows/Fonts/arialbd.ttf", "C:/Windows/Fonts/arial.ttf"].find((f) => fs.existsSync(f));

const arg = (n) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > 0 ? process.argv[i + 1] : null;
};
const SOLO = arg("lista");
const VER = process.argv.includes("--ver");
const FORZAR = process.argv.includes("--forzar");

let tmp = null;

async function fin(codigo, texto) {
  console.log(`RESUMEN: ${texto}`);
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
  process.exitCode = codigo;
  setTimeout(() => process.exit(codigo), 300);
  await new Promise(() => {});
}

if (!baseConfigurada()) await fin(1, "sin base de datos configurada");
if (!b2.configurado()) await fin(1, "falta la llave de B2");

const docs = await leeDocs([H.CLAVE_HUDL_CLIPS, M.CLAVE_HUDL_MONTAJE, E.CLAVE_EDICION_HUDL, "rivals:stats", "castilla:calendario"]);
/* Sólo el próximo rival (12/12/2026, el analista: «se montan sólo los clips del próximo rival»). */
const { prioridades } = require("./goles-prioridad.cjs");
const { deEquipo, proximos } = prioridades(docs["castilla:calendario"]?.partidos);
const TODOS = process.argv.includes("--todos");
const hudl = H.normalizaDocHudl(docs[H.CLAVE_HUDL_CLIPS]);
const doc = M.normalizaDocHudlMontaje(docs[M.CLAVE_HUDL_MONTAJE]);
const ediciones = E.normalizaDocEdicion(docs[E.CLAVE_EDICION_HUDL], "hudl").jugadores;

/* El id interno de Hudl va dentro del id en base64 (como en hudl-clips-rival.mjs). */
const interno = (id) => {
  try {
    return Buffer.from(String(id), "base64").toString("utf8").replace(/^[A-Za-z]+/, "") || String(id).replace(/\W/g, "");
  } catch {
    return String(id).replace(/\W/g, "");
  }
};
/** «https://…/api/video/hudl%2Fclips%2F…» → «hudl/clips/…». */
const rutaDeUrl = (url) =>
  String(url ?? "")
    .replace(/^.*?\/api\/video\//, "")
    .split("?")[0]
    .split("/")
    .map((p) => decodeURIComponent(p))
    .join("/");

const corta = (t, n) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);
const texto = (fichero, x, y, tam, color, borde = 12) =>
  `drawtext=expansion=none:fontfile=fuente.ttf:textfile=${fichero}:x=${x}:y=${y}:fontsize=${tam}:fontcolor=${color}:box=1:boxcolor=0x0B0F14@0.72:boxborderw=${borde}`;

/** Un fichero de B2 en la copia local (no se vuelve a bajar en cada montaje). */
async function local(ruta) {
  const destino = path.join(CACHE, crypto.createHash("sha1").update(ruta).digest("hex").slice(0, 20) + ".mp4");
  if (fs.existsSync(destino) && fs.statSync(destino).size > 1000) return destino;
  fs.mkdirSync(CACHE, { recursive: true });
  fs.writeFileSync(destino, await b2.baja(ruta));
  return destino;
}

const firmaDe = (cortes, edicion, clips) =>
  crypto
    .createHash("sha1")
    .update(
      `${VERSION};${edicion?.cortes.length ? `ed;${E.firmaEdicion(cortes)}` : cortes.map((c) => `${c.clave}|${c.que}`).join(";")};${clips
        .map((c) => `${c.id}:${c.bruto?.ruta ?? c.url}`)
        .join(",")}`,
    )
    .digest("hex")
    .slice(0, 16);

let hojaRivales = null;

async function monta(id, lista, cortes, firma) {
  for (const viejo of fs.readdirSync(tmp)) if (viejo !== "fuente.ttf") fs.rmSync(path.join(tmp, viejo), { force: true });

  const previo = doc.listas[id];
  const fotos = { ...(previo?.fotos ?? {}) };
  const carpeta = `privado/hudl-lista/${interno(id)}`;
  const clips = new Map(lista.clips.map((c) => [c.id, c]));

  hojaRivales ??= await leeHojaRivales();
  const ficha = datosRival({ hoja: hojaRivales, statsDoc: docs["rivals:stats"], equipo: lista.rival, nombre: lista.nombre ?? "", rol: "", edad: "" });
  const deFicha = ficha?.nombre && ficha.nombre !== lista.nombre ? String(ficha.nombre) : "";
  /* «ÓSCAR UREÑA» → «Óscar Ureña», como el resto (11/12/2026). */
  const nombre = (deFicha && deFicha === deFicha.toUpperCase() ? M.nombreDeLista({ nombre: deFicha }) : deFicha) || M.nombreDeLista(lista) || lista.titulo;

  const cortados = [];

  for (const [n, c] of cortes.entries()) {
    const clip = clips.get(c.partido);
    if (!clip) continue;

    let fuente;
    let momento;
    try {
      if (clip.bruto?.ruta) {
        fuente = await local(clip.bruto.ruta);
        momento = clip.bruto.antes + M.mitad(clip.segundos ?? 10);
      } else {
        fuente = await local(rutaDeUrl(clip.url));
        momento = M.mitad(clip.segundos ?? 10);
      }
    } catch (e) {
      console.log(`      ${clip.titulo}: no se ha podido bajar de B2 (${e?.message || e})`);
      continue;
    }

    const total = (await duracion(tmp, fuente)) ?? momento * 2;
    const desde = Math.max(0, momento - c.antes);
    const hasta = Math.min(total, momento + c.despues);
    if (hasta - desde < 1) continue;
    const cE = { ...c, antes: Math.round((momento - desde) * 100) / 100, despues: Math.round((hasta - momento) * 100) / 100 };
    /* La marca, dentro de lo que de verdad hay (recortes más allá del instante, 15/12/2026). */
    if (cE.punto) cE.punto = { ...cE.punto, t: Math.min(cE.despues - 0.2, Math.max(-cE.antes + 0.2, cE.punto.t ?? 0)) };
    const clave = `${c.partido}|${c.parte}|${c.segundo}`;

    /* El fotograma de la mitad del clip: donde el analista toca al jugador. */
    if (!fotos[clave]) {
      const jpg = await fotograma({ dir: tmp, bruto: fuente, en: momento, salida: `f${n}.jpg` });
      if (jpg) {
        const ruta = rutaFoto(carpeta, clave);
        try {
          await b2.sube(ruta, jpg, "image/jpeg");
          fotos[clave] = ruta;
        } catch (e) {
          console.log(`      fotograma sin subir (${e?.message || e})`);
        }
      }
    }

    /* El rótulo, como en el vídeo de Opta: el jugador, el capítulo y «qué · vs rival · fecha». */
    const arriba = c.titulo || c.que || "";
    const fecha = c.fecha ? c.fecha.split("-").reverse().slice(0, 2).join("/") : "";
    fs.writeFileSync(path.join(tmp, `a${n}.txt`), corta(arriba.toUpperCase(), 44));
    fs.writeFileSync(path.join(tmp, `b${n}.txt`), corta([c.que && c.que !== c.titulo ? c.que : "", c.rival ? `vs ${c.rival}` : "", fecha].filter(Boolean).join(" · "), 80));
    fs.writeFileSync(path.join(tmp, `c${n}.txt`), nombre);
    const rotulo = [texto(`c${n}.txt`, 36, "h-200", 26, "white", 10), texto(`a${n}.txt`, 36, "h-142", 40, "0xC8A96B", 14), texto(`b${n}.txt`, 36, "h-76", 26, "0xD7DEE6", 10)].join(",");
    const vf = c.punto ? ESCALA : `${ESCALA},${rotulo}`;
    const error = await ffmpeg(["-ss", String(desde), "-i", fuente, "-t", String(hasta - desde), "-vf", vf, ...INTERMEDIO, `k${n}.mp4`], tmp);
    if (error) {
      console.log(`      ${clip.titulo}: ${error.split(/\r?\n/)[0]}`);
      continue;
    }
    cortados.push({ c: cE, n, k: `k${n}.mp4`, m: `m${n}.mp4`, rotulo: c.punto ? rotulo : null });
  }

  await marcaYComprime({ dir: tmp, cortados, nombre, grupo: (c) => c.fecha ?? "" });

  const piezas = [];
  const buenos = [];
  for (const x of cortados) {
    const real = await duracion(tmp, x.m);
    if (real == null || real < 1) continue;
    piezas.push(x.m);
    const { c } = x;
    buenos.push({
      partido: c.partido, parte: c.parte, segundo: c.segundo, tipo: c.tipo, fortaleza: c.fortaleza ?? "clip", ...(c.titulo ? { titulo: c.titulo } : {}), que: c.que,
      antes: c.antes, despues: c.despues, dura: Math.round(real * 100) / 100, ...(c.fecha ? { fecha: c.fecha } : {}), ...(c.rival ? { rival: c.rival } : {}),
      ...(x.marca?.marcado ? { marcado: x.marca.quien ?? "analista", tMarca: c.punto?.t ?? 0 } : {}),
    });
  }
  if (!buenos.length) return { ok: false, texto: "ningún clip ha salido bien", fotos };

  /* La carátula del club (la de la ficha de /rivals), 3 s delante. */
  let conCaratula = false;
  const jpeg = await caratulaJpeg(ficha).catch(() => null);
  if (jpeg) {
    fs.writeFileSync(path.join(tmp, "caratula.jpg"), jpeg);
    conCaratula = !(await ffmpeg(["-loop", "1", "-framerate", "25", "-i", "caratula.jpg", "-t", String(CARATULA), "-vf", ESCALA, ...SALIDA, "c.mp4"], tmp));
  }
  fs.writeFileSync(path.join(tmp, "lista.txt"), [...(conCaratula ? ["c.mp4"] : []), ...piezas].map((p) => `file '${p}'`).join("\n"));
  const errJunta = await ffmpeg(["-f", "concat", "-safe", "0", "-i", "lista.txt", "-c", "copy", "-movflags", "+faststart", "final.mp4"], tmp);
  if (errJunta) return { ok: false, texto: `no se ha podido juntar: ${errJunta.split("\n")[0]}`, fotos };

  const datos = fs.readFileSync(path.join(tmp, "final.mp4"));
  const ruta = `${carpeta}.mp4`;
  let url;
  try {
    url = await b2.sube(ruta, datos, "video/mp4");
  } catch (e) {
    return { ok: false, texto: `no se pudo subir a B2 (${e?.message || e})`, fotos };
  }
  await b2.borraVersiones(ruta).catch(() => null);

  /* Los fotogramas de clips que ya no están en la lista, fuera. */
  const vivos = new Set(lista.clips.map((c) => `${c.id}|0|0`));
  for (const [clave, r] of Object.entries(fotos)) {
    if (vivos.has(clave)) continue;
    await b2.borraVersiones(r, { todas: true }).catch(() => null);
    delete fotos[clave];
  }

  const portada = conCaratula ? CARATULA : 0;
  doc.listas[id] = {
    titulo: lista.titulo, rival: lista.rival, ...(lista.nombre ? { nombre: lista.nombre } : {}), ...(lista.dorsal ? { dorsal: lista.dorsal } : {}), jugador: nombre,
    url, ruta, bytes: datos.length, firma, en: new Date().toISOString(), portada,
    segundos: Math.round(portada + buenos.reduce((s, c) => s + c.dura, 0)), cortes: buenos, fotos,
    ...(previo?.montaje ? { montaje: previo.montaje } : {}),
  };
  const marcados = buenos.filter((c) => c.marcado).length;
  return { ok: true, texto: `${buenos.length} clips, ${doc.listas[id].segundos} s${marcados ? `, ${marcados} con el jugador marcado` : ""}` };
}

/* ---------- qué hay que montar ---------- */

const listas = Object.entries(hudl.listas).filter(([, l]) => l.clips.some((c) => c.url) && (!SOLO || `${l.titulo} ${l.nombre ?? ""}`.toLowerCase().includes(SOLO.toLowerCase())));
let hechos = 0;
let fallos = 0;
let iguales = 0;
let porMontar = 0;
const nombres = [];

if (!VER) {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hudl-montaje-"));
  if (FUENTE) fs.copyFileSync(FUENTE, path.join(tmp, "fuente.ttf"));
}

console.log(`PASO: 1/2 · ${listas.length} listas de Hudl con clips · se monta sólo el próximo rival: ${proximos[0] ?? "—"}`);

for (const [id, lista] of listas) {
  const base = M.cortesBaseLista(lista);
  const enBase = new Set(base.map((c) => c.clave));
  const edicion = ediciones[id] ?? null;
  const cortes = E.enVideo(E.listaDeTrabajo(base, edicion)).filter((c) => enBase.has(c.clave));
  const firma = firmaDe(cortes, edicion, lista.clips);
  const previo = doc.listas[id];
  const pedido = E.montajePendiente(edicion, previo?.montaje);

  /* Sólo se monta el próximo rival; otro rival, sólo si se pide «Volver a montar» a mano o con --lista / --todos. */
  if (!SOLO && !TODOS && !pedido && !(proximos.length && deEquipo(lista.rival) === deEquipo(proximos[0]))) continue;

  if (!FORZAR && previo?.url && previo.firma === firma) {
    if (pedido && !VER) doc.listas[id].montaje = { pedidoEn: edicion.pedidoEn, en: new Date().toISOString(), ok: true, texto: "sin cambios: el vídeo ya estaba así" };
    iguales++;
    continue;
  }

  porMontar++;
  console.log(`  ${lista.titulo}: ${cortes.length} clips${edicion?.cortes.length ? " (editado)" : ""}${pedido ? " · pedido «Volver a montar»" : ""}`);
  if (VER) continue;

  let res;
  try {
    res = await monta(id, lista, cortes, firma);
  } catch (e) {
    res = { ok: false, texto: String(e?.message || e).split("\n")[0] };
  }
  if (!res.ok && doc.listas[id] && res.fotos) doc.listas[id].fotos = res.fotos;
  if (!res.ok && !doc.listas[id] && res.fotos) doc.listas[id] = { titulo: lista.titulo, rival: lista.rival, nombre: lista.nombre, dorsal: lista.dorsal, portada: 0, cortes: [], fotos: res.fotos };
  if (pedido && doc.listas[id]) doc.listas[id].montaje = { pedidoEn: edicion.pedidoEn, en: new Date().toISOString(), ok: res.ok, texto: res.texto };
  console.log(`      ${res.ok ? "" : "NO HA SALIDO: "}${res.texto}`);
  if (res.ok) {
    hechos++;
    nombres.push(doc.listas[id].jugador ?? lista.titulo);
    if (hechos % 3 === 0) await guardaDoc(M.CLAVE_HUDL_MONTAJE, "hudl", { ...doc, actualizado: new Date().toISOString() });
  } else fallos++;
}

/*
| Las listas que ya no están en Hudl, o que se han quedado sin clips porque no
| son del rival de la jornada (15/12/2026, scripts/hudl-clips-retira.mjs):
| fuera su vídeo y sus fotogramas.
*/
let quitados = 0;
if (!SOLO && !VER) {
  for (const [id, m] of Object.entries(doc.listas)) {
    if (hudl.listas[id] && !hudl.listas[id].retirado) continue;
    for (const r of [m.ruta, ...Object.values(m.fotos ?? {})].filter(Boolean)) await b2.borraVersiones(r, { todas: true }).catch(() => null);
    delete doc.listas[id];
    quitados++;
  }
}

console.log("PASO: 2/2 · Guardar");
if (!VER) await guardaDoc(M.CLAVE_HUDL_MONTAJE, "hudl", { ...doc, actualizado: new Date().toISOString() });

const partes = [
  hechos ? `listas de Hudl montadas: ${hechos} (${nombres.join(", ")})` : "",
  fallos ? `${fallos} sin montar` : "",
  quitados ? `${quitados} quitadas (ya no están en Hudl)` : "",
].filter(Boolean);
await fin(fallos && !hechos ? 1 : 0, partes.join(" · ") || (VER ? `${porMontar} por montar` : "ningún vídeo de Hudl por montar"));
