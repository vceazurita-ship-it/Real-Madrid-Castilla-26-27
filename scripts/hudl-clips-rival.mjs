/**
 * LOS CLIPS DE HUDL DE CADA JUGADOR RIVAL, A B2 (17/11/2026).
 *
 *   node scripts/hudl-clips-rival.mjs              lo que falte, por prioridad
 *   node scripts/hudl-clips-rival.mjs --max 40     como mucho 40 clips en esta pasada
 *   node scripts/hudl-clips-rival.mjs --lista YOLDI   sólo las listas cuyo título lleve eso
 *   node scripts/hudl-clips-rival.mjs --seco       baja y sube, pero no escribe el documento (lo enseña)
 *   node scripts/hudl-clips-rival.mjs --todos      también las listas de otros rivales (por defecto, sólo el próximo: 12/12/2026)
 *
 * El analista exporta de Wyscout los cortes de un jugador rival y los lleva a
 * Hudl; allí quedan como una LISTA (PlaylistItem) titulada «RIVAL - Nº»,
 * «RIVAL - NOMBRE» o «RIVAL - Nº NOMBRE» («UD IBIZA - YOLDI»). Aquí:
 *
 * 1. Se abre Hudl con el Chrome del club (`abreHudl`: perfil del Wyscout,
 *    puerto 9333, por turnos con Wyscout; sin contraseña).
 * 2. Se pide la biblioteca entera del equipo (`Web_PerformanceCore_GetLibraryItems_r1`)
 *    con la MISMA consulta y cabeceras que usa la página (se capturan al
 *    cargarla), y se quedan las listas con ese título (`leeTituloLista`).
 * 3. De cada lista, su página `watch/playlist/<id>` trae en
 *    `window.__hudlEmbed.data.playlistResult` los clips con su `playbackUri`
 *    (HLS con `#startOffsetMs=…&durationMs=…`). Se baja la variante de 720p
 *    trozo a trozo con las cookies de la sesión (ffmpeg contra el m3u8 da 403),
 *    ffmpeg recorta y recodifica (~2-4 MB por clip de 11 s) y se sube a B2:
 *    `hudl/clips/<lista>/<clip>.mp4` (ids internos de Hudl: estables).
 * 4. Documento `hudl:clips-rival` (lib/hudl-clips.ts).
 *
 * Incremental: una lista con el mismo `updatedAt` y todos sus clips bajados no
 * se vuelve a abrir; si cambia, se baja sólo lo nuevo. Orden: el próximo rival
 * primero (castilla:calendario, scripts/goles-prioridad.cjs), luego el resto.
 *
 * Termina con «RESUMEN: …». Códigos: 0 bien · 8 el Chrome del club está
 * ocupado o Hudl no tiene la sesión (se sigue en la próxima pasada) · 1 fallo.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

import { abreHudl, cabecerasPara, espera } from "./hudl-chrome.mjs";
import { FFMPEG, corteValido } from "./hudl-corte.mjs";
import { baseConfigurada, guardaDoc, leeDoc, leeDocs } from "./docs-base.mjs";
import { retiraOtrosRivales } from "./hudl-clips-retira.mjs";

const require = createRequire(import.meta.url);
const { entorno } = require("./supabase-local.cjs");

for (const [k, v] of Object.entries(entorno() ?? {})) if (!process.env[k]) process.env[k] = v;

require("./cargador-ts.cjs");

const b2 = require("./b2.cjs");
const { prioridades } = require("./goles-prioridad.cjs");
const { CLAVE_HUDL_CLIPS, MAX_SEGUNDOS_VIDEO_JUGADOR, esDelEquipo, leeTituloLista, leeTituloVideo, normalizaDocHudl } = require("../lib/hudl-clips.ts");

const ejecuta = promisify(execFile);

const EQUIPO = "363689";
const HUDL = "https://www.hudl.com";

const arg = (n) => {
  const i = process.argv.indexOf(`--${n}`);

  return i > 0 ? process.argv[i + 1] : null;
};
const MAX = Number(arg("max") ?? 300);
const SOLO = arg("lista");
const SECO = process.argv.includes("--seco");
const TODOS = process.argv.includes("--todos");
/* --ver-videos (11/12/2026): sólo lee la biblioteca y dice qué vídeo de jugador entra y por qué no; no baja ni escribe nada. */
/* El bruto con margen de cada clip (ver bajaBruto). */
const MARGEN = 8;
const BRUTOS = !process.argv.includes("--sin-brutos");
const VER_VIDEOS = process.argv.includes("--ver-videos");

/* Hay clips o brutos nuevos: al acabar se monta el vídeo de cada lista. */
let hayNuevos = false;

async function fin(codigo, texto) {
  /* 11/12/2026: con clips nuevos o brutos, el vídeo de cada lista (Clips rival · Hudl) se rehace aquí mismo. */
  if (!SECO && !VER_VIDEOS && codigo !== 1 && hayNuevos) {
    console.log("PASO: 4/4 · Montar el vídeo de cada lista (scripts/hudl-montaje.mjs)");
    const r = await ejecuta(process.execPath, [path.join(path.dirname(fileURLToPath(import.meta.url)), "hudl-montaje.mjs")], { windowsHide: true, timeout: 1_500_000, maxBuffer: 20e6 }).catch((e) => e);
    const resumen = String(r?.stdout ?? "").match(/^RESUMEN: (.*)$/m)?.[1];
    if (resumen) texto += ` · ${resumen}`;
  }
  console.log(`RESUMEN: ${texto}`);
  process.exitCode = codigo;
  setTimeout(() => process.exit(codigo), 300);
  await new Promise(() => {});
}

if (!SECO && !process.env.DATOS_PG_URL) await fin(1, "falta DATOS_PG_URL");
if (!b2.configurado()) await fin(1, "falta la llave de B2");

/* ---------- datos ---------- */

/* 24/11/2026: scripts/docs-base.mjs (Supabase o la reserva). Antes, sin DATOS_PG_URL no se guardaba nada. */
const sql = baseConfigurada() ? { end: async () => {} } : null;

async function conReintento(fn) {
  for (let n = 1; ; n++) {
    try {
      return await fn();
    } catch (e) {
      if (n >= 3) throw e;
      console.log(`  (base: ${e.code ?? e.message}; reintento ${n})`);
      await espera(5000 * n);
    }
  }
}

const docs = sql
  ? await leeDocs([CLAVE_HUDL_CLIPS, "castilla:calendario"])
  : {};
const doc = normalizaDocHudl(docs[CLAVE_HUDL_CLIPS]);
const { deEquipo, proximos } = prioridades(docs["castilla:calendario"]?.partidos);

const guarda = async () => {
  doc.actualizado = new Date().toISOString();

  if (SECO || !sql) return;

  /* Dos pasadas a la vez (la de la noche y un «Pedir a Hudl», 17/11/2026) se
     pisaban el documento: antes de escribir se suman los clips que otra haya
     guardado mientras tanto, por id de clip, en las listas que siguen vivas. */
  const otro = normalizaDocHudl(await leeDoc(CLAVE_HUDL_CLIPS));

  for (const [id, suya] of Object.entries(otro.listas)) {
    const mia = doc.listas[id];

    /* Retirada (no es del rival de la jornada, 15/12/2026): sus clips ya no están en B2; no se recogen de la otra pasada. */
    if (!mia || mia.retirado) continue;
    const tengo = new Set(mia.clips.map((c) => c.id));

    for (const c of suya.clips) if (!tengo.has(c.id)) mia.clips.push(c);
  }

  /* Los vídeos de jugador (versión 2): lo que la otra pasada ya bajó y aquí aún no. */
  for (const [id, suyo] of Object.entries(otro.videos ?? {})) {
    const mio = doc.videos?.[id];

    if (mio && !mio.retirado && !mio.url && suyo.url && suyo.actualizada === mio.actualizada) doc.videos[id] = { ...mio, url: suyo.url, ruta: suyo.ruta, bytes: suyo.bytes, bajadaEn: suyo.bajadaEn };
  }

  await guardaDoc(CLAVE_HUDL_CLIPS, "hudl", doc);
};

/* El id interno de Hudl va dentro del id en base64: «PlaylistClip6ac4…» → «6ac4…». */
const interno = (id) => {
  try {
    return Buffer.from(String(id), "base64").toString("utf8").replace(/^[A-Za-z]+/, "") || String(id).replace(/\W/g, "");
  } catch {
    return String(id).replace(/\W/g, "");
  }
};

/* ---------- Hudl ---------- */

console.log("PASO: 1/4 · Abrir Hudl");

let nav;

try {
  nav = await abreHudl();
} catch (error) {
  await fin(8, `el Chrome del club no está libre (${error.message}); se sigue en la próxima pasada`);
}

const js = async (expresion) => {
  const r = await nav.manda("Runtime.evaluate", { expression: expresion, awaitPromise: true, returnByValue: true }, 120_000);

  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description?.split("\n")[0] ?? "fallo en la página");

  return r.result?.value;
};

/** Texto de una URL de hudl.com pedida desde la propia página (con su sesión). */
const textoDesdePagina = (url) =>
  js(`fetch(${JSON.stringify(url)},{credentials:"include"}).then(async r=>({s:r.status,t:await r.text()})).catch(e=>({s:0,t:String(e)}))`);

/** El objeto JSON que empieza en `desde` (llaves equilibradas, respetando cadenas). */
function objetoEn(texto, desde) {
  let nivel = 0;
  let cadena = false;

  for (let i = desde; i < texto.length; i++) {
    const c = texto[i];

    if (cadena) {
      if (c === "\\") i++;
      else if (c === '"') cadena = false;
    } else if (c === '"') cadena = true;
    else if (c === "{") nivel++;
    else if (c === "}" && --nivel === 0) return texto.slice(desde, i + 1);
  }

  return null;
}

let codigoFinal = 0;
let textoFinal = "";
let hechos = 0;
let fallos = 0;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hudl-clips-"));

try {
  /* La consulta y las cabeceras de la biblioteca, tal cual las manda la página. */
  let peticion = null;

  nav.al("Network.requestWillBeSent", (p) => {
    if (!peticion && /graphql/.test(p.request.url) && /GetLibraryItems/.test(p.request.postData ?? "")) peticion = p.request;
  });

  await nav.manda("Page.navigate", { url: `${HUDL}/library/${EQUIPO}` });

  for (let i = 0; i < 40 && !peticion; i++) await espera(1000);

  if (!peticion) {
    const donde = await js("location.href").catch(() => "");

    codigoFinal = 8;
    textoFinal = /login|sign/i.test(String(donde))
      ? "Hudl ha perdido la sesión en el Chrome del club: entra una vez en hudl.com con el perfil del Wyscout"
      : "la biblioteca de Hudl no ha cargado; se sigue en la próxima pasada";
    throw new Error("sin biblioteca");
  }

  console.log("PASO: 2/4 · Biblioteca de Hudl");

  const original = JSON.parse(peticion.postData);
  const cabeceras = Object.fromEntries(Object.entries(peticion.headers).filter(([k]) => !/^(content-length|cookie|host)$/i.test(k)));
  const items = [];
  let after = null;

  for (let pagina = 0; pagina < 80; pagina++) {
    const cuerpo = JSON.stringify({
      ...original,
      variables: {
        ...original.variables,
        teamId: EQUIPO,
        first: 100,
        includeActive: true,
        includeDeleted: false,
        includeItemsNotAttachedToEvents: true,
        sorts: [{ sortType: "createdAt", sortOrder: "descending" }],
        query: [],
        after,
      },
    });
    const r = await js(`fetch(${JSON.stringify(peticion.url)},{method:"POST",credentials:"include",headers:${JSON.stringify(cabeceras)},body:${JSON.stringify(cuerpo)}}).then(r=>r.text())`);
    const lib = JSON.parse(r ?? "{}")?.data?.library;

    if (!lib) throw new Error(`la biblioteca no contesta como se esperaba: ${String(r).slice(0, 160)}`);

    for (const e of lib.edges ?? []) items.push(e.node);

    if (!lib.pageInfo?.hasNextPage) break;

    after = lib.pageInfo.endCursor;
  }

  if (VER_VIDEOS) {
    const vids = items.filter((x) => x?.__typename === "VideoItem").sort((a, b) => String(b.uploadedAt ?? b.createdAt ?? "").localeCompare(String(a.uploadedAt ?? a.createdAt ?? "")));
    for (const x of vids.slice(0, 40)) {
      const seg = Number(x.durationMs) / 1000;
      const partes = leeTituloVideo(x.title);
      const por = x.deletedAt ? "borrado" : x.status && x.status !== "Ready" ? `estado ${x.status}` : !(seg > 0) ? "sin duración" : seg > MAX_SEGUNDOS_VIDEO_JUGADOR ? `dura ${Math.round(seg / 60)} min (> 20)` : !partes ? "el título no se lee como RIVAL - JUGADOR" : `ENTRA (${JSON.stringify(partes)})`;
      console.log(`${String(x.uploadedAt ?? x.createdAt ?? "").slice(0, 16)} · «${x.title}» · ${Math.round(seg)} s · ${por}`);
    }
    console.log("--- listas y otros que no son partidos ---");
    for (const x of items.filter((x) => x?.__typename !== "VideoItem").sort((a, b) => String(b.updatedAt ?? b.createdAt ?? "").localeCompare(String(a.updatedAt ?? a.createdAt ?? ""))).slice(0, 30))
      console.log(`${x.__typename} · ${String(x.updatedAt ?? x.createdAt ?? "").slice(0, 16)} · «${x.title}» · ${leeTituloLista(x.title) ? "se lee como lista de jugador" : "no se lee como RIVAL - JUGADOR"}`);
    /* Las listas sin «RIVAL - JUGADOR» de los dos últimos días: qué clips traen, para saber de quién son. */
    for (const x of items.filter((x) => x?.__typename === "PlaylistItem" && !leeTituloLista(x.title) && Date.now() - Date.parse(x.updatedAt ?? x.createdAt ?? 0) < 2 * 864e5)) {
      const pagina = await textoDesdePagina(`${HUDL}/watch/playlist/${encodeURIComponent(x.id)}`);
      const i = pagina?.t?.indexOf("window.__hudlEmbed=") ?? -1;
      try {
        const datos = JSON.parse(objetoEn(pagina.t, i + "window.__hudlEmbed=".length)).data;
        const pr = typeof datos.playlistResult === "string" ? JSON.parse(datos.playlistResult) : datos.playlistResult;
        const clips = pr?.data?.playlist?.clips?.items ?? [];
        console.log(`«${x.title}» (${clips.length} clips): ${clips.slice(0, 8).map((c) => `${c.title} [${c.description ?? ""}]`).join(" | ")}`);
      } catch {
        console.log(`«${x.title}»: no se leen sus clips`);
      }
    }
    const jar = items.filter((x) => /jard/i.test(String(x?.title)));
    console.log(`Con «jard» en el título: ${jar.length ? jar.map((x) => `${x.__typename} «${x.title}»`).join(" · ") : "ninguno"}`);
    process.exit(0);
  }

  /*
  | LISTAS SIN NOMBRE (11/12/2026): «Wyscout Playlist» es el nombre por defecto
  | al pasarla de Wyscout. Si todos sus clips son del mismo jugador
  | («E. Espiau - Remates») y todos los partidos de la descripción
  | («07/12/2026 Real Zaragoza-Águilas 1-0») comparten un equipo que no es el
  | nuestro, la lista es «Real Zaragoza - E. Espiau».
  */
  const deducidas = new Map();

  for (const x of items.filter((x) => x?.__typename === "PlaylistItem" && !x.deletedAt && !leeTituloLista(x.title) && /wyscout|playlist|lista/i.test(String(x.title)))) {
    const pagina = await textoDesdePagina(`${HUDL}/watch/playlist/${encodeURIComponent(x.id)}`);
    const i = pagina?.t?.indexOf("window.__hudlEmbed=") ?? -1;
    let clips = [];

    try {
      const datos = JSON.parse(objetoEn(pagina.t, i + "window.__hudlEmbed=".length)).data;
      const pr = typeof datos.playlistResult === "string" ? JSON.parse(datos.playlistResult) : datos.playlistResult;

      clips = pr?.data?.playlist?.clips?.items ?? [];
    } catch {
      continue;
    }

    const jugadores = new Set(clips.map((c) => String(c.title ?? "").match(/^(.+?)\s+-\s+/)?.[1]?.trim() ?? ""));
    const equipos = clips.map((c) => {
      const m = String(c.description ?? "").match(/^\d{2}\/\d{2}\/\d{4}\s+(.+?)\s+\d+\s*-\s*\d+\s*$/);

      return new Set(m ? m[1].split("-").map((e) => e.trim()) : []);
    });
    const comunes = equipos.length ? [...equipos[0]].filter((e) => e && equipos.every((s) => s.has(e)) && !/castilla|real madrid/i.test(e)) : [];

    if (clips.length && jugadores.size === 1 && !jugadores.has("") && comunes.length === 1) {
      const partes = leeTituloLista(`${comunes[0]} - ${[...jugadores][0]}`);

      if (partes) {
        deducidas.set(x.id, partes);
        console.log(`«${x.title}» se lee por sus clips como «${comunes[0]} - ${[...jugadores][0]}»`);
      }
    }
  }

  const listas = items
    .filter((x) => x?.__typename === "PlaylistItem" && !x.deletedAt)
    .map((x) => ({ x, partes: leeTituloLista(x.title) ?? deducidas.get(x.id) ?? null }))
    .filter(({ partes }) => partes)
    .filter(({ x, partes }) => !SOLO || `${x.title} ${partes.rival} ${partes.nombre ?? ""}`.toLowerCase().includes(SOLO.toLowerCase()))
    .map(({ x, partes }) => ({ id: x.id, titulo: String(x.title).trim(), ...partes, actualizada: x.updatedAt, enHudl: Number(x.clipCount) || 0, prioridad: deEquipo(partes.rival) }))
    .sort((a, b) => a.prioridad - b.prioridad || String(b.actualizada).localeCompare(String(a.actualizada)));

  console.log(`${items.length} elementos en la biblioteca; ${listas.length} listas de jugador rival. Próximos rivales: ${proximos.join(", ") || "—"}.`);

  /*
  | MANDADO A HUDL Y SIN ENTRAR (11/12/2026): las listas de los últimos 30 días
  | que no se leen como de un jugador rival, y los vídeos cortos (≤ 20 min) cuyo
  | título no se lee, con el porqué y cómo arreglarlo. Clips rival lo enseña.
  | Lo nuestro («Castilla», «Real Madrid», «RM») no se apunta: no es de rivales.
  */
  if (!SOLO) {
    const dentro = new Set(listas.map((l) => l.id));
    const reciente = (x) => Date.now() - Date.parse(x.updatedAt ?? x.uploadedAt ?? x.createdAt ?? 0) < 30 * 864e5;
    const nuestro = (t) => /castilla|real madrid|\bRM\b/i.test(String(t));
    const sinLeer = [];
    for (const x of items) {
      if (!x || x.deletedAt || !reciente(x) || nuestro(x.title)) continue;
      const en = String(x.updatedAt ?? x.uploadedAt ?? x.createdAt ?? "") || undefined;
      if (x.__typename === "PlaylistItem" && !dentro.has(x.id)) {
        const sinNombre = /wyscout|playlist|lista/i.test(String(x.title));
        sinLeer.push({
          id: x.id,
          titulo: String(x.title ?? "").trim(),
          tipo: "lista",
          en,
          clips: Number(x.clipCount) || 0,
          por: sinNombre ? "Lista sin nombre: sus clips no son de un solo jugador de un mismo rival" : "El título no se lee como «RIVAL - JUGADOR»",
          consejo: "Ponle de título «RIVAL - JUGADOR» (por ejemplo «ZARAGOZA - JARDI» o «ZARAGOZA - 10 JARDI») y vuelve a pedirlo",
        });
      } else if (x.__typename === "VideoItem" && (!x.status || x.status === "Ready")) {
        const seg = Number(x.durationMs) / 1000;
        if (seg > 0 && seg <= MAX_SEGUNDOS_VIDEO_JUGADOR && !leeTituloVideo(x.title))
          sinLeer.push({ id: x.id, titulo: String(x.title ?? "").trim(), tipo: "video", en, por: "Vídeo corto cuyo título no se lee como «RIVAL - JUGADOR»", consejo: "Si es de un jugador rival, ponle «RIVAL - JUGADOR» de título" });
      }
    }
    doc.sinLeer = sinLeer.sort((a, b) => String(b.en ?? "").localeCompare(String(a.en ?? ""))).slice(0, 15);
    doc.revisadoEn = new Date().toISOString();
    if (doc.sinLeer.length) console.log(`Sin entrar: ${doc.sinLeer.map((s) => `«${s.titulo}» (${s.por})`).join(" · ")}`);
  }

  /* El catálogo entero primero: la app sabe qué hay en Hudl aunque aún no esté bajado. */
  for (const l of listas) {
    const ya = doc.listas[l.id];

    doc.listas[l.id] = { ...(ya ?? { clips: [] }), titulo: l.titulo, rival: l.rival, dorsal: l.dorsal, nombre: l.nombre, enHudl: l.enHudl, actualizada: ya?.actualizada };
  }

  if (!SOLO) {
    const vivas = new Set(listas.map((l) => l.id));

    for (const id of Object.keys(doc.listas)) if (!vivas.has(id)) delete doc.listas[id];
  }

  await guarda();

  /*
  | SÓLO EL PRÓXIMO RIVAL (12/12/2026). El analista: «se montan sólo los clips
  | del próximo rival al que nos vamos a enfrentar de Hudl, sólo eso». El
  | catálogo sigue entero (la mesa enseña todo lo mandado), pero sólo se bajan
  | los clips de las listas del próximo rival; con --lista o --todos, lo pedido.
  */
  const proximo = proximos[0] ?? null;
  const delProximo = (l) => SOLO || TODOS || (proximo && deEquipo(l.rival) === deEquipo(proximo));
  if (!SOLO && !TODOS) console.log(`Sólo el próximo rival: ${proximo ?? "— (sin calendario: no se baja nada)"}`);

  const pendientes = listas.filter((l) => {
    const ya = doc.listas[l.id];

    if (!delProximo(l)) return false;

    return ya.actualizada !== l.actualizada || ya.clips.length < l.enHudl || (BRUTOS && ya.clips.some((c) => !c.bruto));
  });
  const totalClips = pendientes.reduce((s, l) => s + Math.max(0, l.enHudl - doc.listas[l.id].clips.length), 0);

  console.log(`PASO: 3/4 · Clips (${pendientes.length} listas por mirar, unos ${totalClips} clips)`);

  let cuenta = 0;

  for (const l of pendientes) {
    if (hechos >= MAX) break;

    const entrada = doc.listas[l.id];
    /* Vuelve a ser el rival de la jornada: se baja entera otra vez. */
    entrada.retirado = undefined;
    const pagina = await textoDesdePagina(`${HUDL}/watch/playlist/${encodeURIComponent(l.id)}`);
    const i = pagina?.t?.indexOf("window.__hudlEmbed=") ?? -1;
    const embed = i >= 0 ? objetoEn(pagina.t, i + "window.__hudlEmbed=".length) : null;
    let clips = null;

    try {
      const datos = JSON.parse(embed).data;
      const pr = typeof datos.playlistResult === "string" ? JSON.parse(datos.playlistResult) : datos.playlistResult;

      clips = pr?.data?.playlist?.clips?.items ?? null;
    } catch {
      clips = null;
    }

    if (!Array.isArray(clips)) {
      fallos++;
      console.log(`  ${l.titulo}: no se leen sus clips (HTTP ${pagina?.s ?? "?"})`);
      continue;
    }

    const hechosAntes = new Map(entrada.clips.map((c) => [c.id, c]));
    const nuevos = [];

    for (const [n, c] of clips.entries()) {
      const previo = hechosAntes.get(c.id);

      if (previo) {
        const sigue = { ...previo, titulo: String(c.title ?? previo.titulo), descripcion: c.description ?? previo.descripcion };

        /* El bruto con margen (11/12/2026) de los clips bajados antes: para poder alargarlos en el editor. */
        if (BRUTOS && !previo.bruto && hechos < MAX) {
          const bruto = await bajaBruto(c, l).catch((e) => (console.log(`  ${l.titulo} · ${c.title ?? ""}: bruto sin bajar (${String(e.message).split(String.fromCharCode(10))[0].slice(0, 100)})`), null));

          if (bruto) {
            sigue.bruto = bruto;
            hechos++;
            hayNuevos = true;
            console.log(`  ${l.titulo} · ${c.title ?? ""}: bruto con margen (${bruto.antes} s antes, ${bruto.despues} s después)`);
          }
        }

        nuevos.push(sigue);
        continue;
      }

      if (hechos >= MAX) continue;

      cuenta++;
      const uri = String(c.playbackUri ?? c.streams?.[0]?.playbackUri ?? "");
      const [ruta, fragmento = ""] = uri.split("#");
      const opciones = new URLSearchParams(fragmento);
      const desde = Number(opciones.get("startOffsetMs") ?? 0) / 1000;
      const dura = Number(opciones.get("durationMs") ?? (Number(c.endTimeMs) - Number(c.startTimeMs))) / 1000;
      const rotulo = `[${cuenta}/${totalClips}] ${l.titulo} · ${String(n + 1).padStart(2, "0")} ${c.title ?? ""}`;

      try {
        if (!ruta || !(dura > 0)) throw new Error("sin vídeo");

        const fichero = path.join(tmp, `${interno(c.id)}.mp4`);

        await bajaClip(`${HUDL}${ruta}`, desde, dura, fichero);

        const datos = fs.readFileSync(fichero);
        const url = await b2.sube(`hudl/clips/${interno(l.id)}/${interno(c.id)}.mp4`, datos, "video/mp4");
        aLaCopiaDelMontaje(`hudl/clips/${interno(l.id)}/${interno(c.id)}.mp4`, datos);

        fs.rmSync(fichero, { force: true });
        const bruto = BRUTOS ? await bajaBruto(c, l).catch(() => null) : null;
        nuevos.push({ ...(bruto ? { bruto } : {}), id: c.id, titulo: String(c.title ?? "").trim(), ...(c.description ? { descripcion: String(c.description).trim() } : {}), url, bytes: datos.length, segundos: Math.round(dura) });
        hechos++;
        hayNuevos = true;
        console.log(`  ${rotulo} (${(datos.length / 1e6).toFixed(1)} MB)`);
      } catch (error) {
        fallos++;
        console.log(`  ${rotulo}: FALLO ${String(error.message).split("\n")[0].slice(0, 140)}`);
      }
    }

    entrada.clips = nuevos;
    entrada.enHudl = clips.length;

    /* Sólo se da por mirada si está entera: si no, la próxima pasada vuelve. */
    if (nuevos.length >= clips.length) entrada.actualizada = l.actualizada;

    entrada.bajadaEn = new Date().toISOString();
    await guarda();
  }

  /* ---------- versión 2: el vídeo de un jugador rival (09/12/2026) ---------- */

  const hoyDia = new Date().toISOString().slice(0, 10);
  /** ¿Se ha jugado ya contra ese rival después de subir el vídeo? Entonces sobra en B2. */
  const jugadoTras = (v) =>
    (docs["castilla:calendario"]?.partidos ?? []).find((p) => {
      const dia = String(p.cuando ?? "").slice(0, 10);

      if (!dia || dia >= hoyDia || dia < String(v.subidoEn ?? "").slice(0, 10)) return false;

      const otro = /castilla/i.test(String(p.local)) ? p.visitante : p.local;

      return otro && esDelEquipo(v, String(otro));
    });

  const videos = items
    .filter((x) => x?.__typename === "VideoItem" && !x.deletedAt && (!x.status || x.status === "Ready"))
    .filter((x) => Number(x.durationMs) > 0 && Number(x.durationMs) / 1000 <= MAX_SEGUNDOS_VIDEO_JUGADOR)
    .map((x) => ({ x, partes: leeTituloVideo(x.title) }))
    .filter(({ partes }) => partes)
    .filter(({ x }) => !SOLO || String(x.title).toLowerCase().includes(SOLO.toLowerCase()));

  doc.videos ??= {};

  for (const { x, partes } of videos) {
    const ya = doc.videos[x.id];

    doc.videos[x.id] = { ...(ya ?? {}), titulo: String(x.title).trim(), ...partes, subidoEn: x.uploadedAt ?? x.createdAt, segundos: Math.round(Number(x.durationMs) / 1000), actualizada: ya?.actualizada };
  }

  /* Los que ya no están en Hudl (borrados o renombrados): fuera de B2 y del documento. */
  if (!SOLO) {
    const vivos = new Set(videos.map(({ x }) => x.id));

    for (const [id, v] of Object.entries(doc.videos)) {
      if (vivos.has(id)) continue;
      if (v.ruta && !SECO) await b2.borraVersiones(v.ruta, { todas: true }).catch(() => null);
      delete doc.videos[id];
    }
  }

  let videosNuevos = 0;
  let retirados = 0;

  console.log(`PASO: 3/4 · Vídeos de jugador (versión 2): ${videos.length} en Hudl`);

  for (const { x } of videos) {
    const v = doc.videos[x.id];
    const partido = jugadoTras(v);

    if (partido) {
      if (v.ruta && !SECO) await b2.borraVersiones(v.ruta, { todas: true }).catch(() => null);
      if (v.url) retirados++;
      doc.videos[x.id] = { ...v, url: undefined, ruta: undefined, bytes: undefined, actualizada: x.updatedAt, retirado: String(partido.cuando).slice(0, 10) };
      continue;
    }

    /* Sólo el próximo rival, también los vídeos sueltos (revisión 12/12). */
    if (!delProximo(v)) continue;
    if (v.url && v.actualizada === x.updatedAt) continue;

    const ruta = `privado/hudl-jugador/${x.internalId ?? interno(x.id)}.mp4`;
    const fichero = path.join(tmp, `v-${x.internalId ?? interno(x.id)}.mp4`);

    try {
      await bajaVideo(x, fichero);

      const datos = fs.readFileSync(fichero);
      const url = await b2.sube(ruta, datos, "video/mp4");

      fs.rmSync(fichero, { force: true });
      /* Si se rehízo (cambió en Hudl), la versión anterior sobra ya. */
      if (v.ruta === ruta) await b2.borraVersiones(ruta).catch(() => null);
      doc.videos[x.id] = { ...v, url, ruta, bytes: datos.length, actualizada: x.updatedAt, bajadaEn: new Date().toISOString(), retirado: undefined };
      videosNuevos++;
      console.log(`  ${v.titulo} (${Math.round(v.segundos / 60)} min, ${(datos.length / 1e6).toFixed(1)} MB)`);
    } catch (error) {
      fallos++;
      console.log(`  ${v.titulo}: FALLO ${String(error.message).split("\n")[0].slice(0, 140)}`);
    } finally {
      fs.rmSync(fichero, { force: true });
      fs.rmSync(`${fichero}.crudo.mp4`, { force: true });
    }

    await guarda();
  }

  /*
  | SÓLO EL RIVAL DE LA JORNADA EN B2 (15/12/2026). El analista: «sólo deja los
  | de la jornada en la que estamos, el resto elimina para que no ocupen
  | espacio». Clips y brutos de las listas de otros rivales, fuera de B2
  | (scripts/hudl-clips-retira.mjs); el montaje lo quita hudl-montaje.mjs.
  */
  if (!SOLO && !TODOS) {
    const r = await retiraOtrosRivales({ docClips: doc, proximo: proximos[0] ?? null, deEquipo, b2, hacer: !SECO });

    if (r.listas.length || r.videos.length) console.log(`Fuera de B2 (no son de ${proximos[0]}): ${[...r.listas, ...r.videos].join(" · ")} · ${Math.round(r.bytes / 1e6)} MB`);
  }

  console.log("PASO: 4/4 · Guardar");
  await guarda();

  const todas = Object.values(doc.listas);
  const bajados = todas.reduce((s, x) => s + x.clips.length, 0);
  const enHudl = todas.reduce((s, x) => s + x.enHudl, 0);

  const conVideo = Object.values(doc.videos ?? {}).filter((v) => v.url).length;

  textoFinal = `${hechos} clips nuevos de Hudl${fallos ? ` (${fallos} fallos)` : ""}; ${todas.length} listas de jugador rival, ${bajados} de ${enHudl} clips en la app; vídeos de jugador (versión 2): ${videosNuevos} nuevos, ${conVideo} en la app${retirados ? `, ${retirados} retirados tras jugar` : ""}${SECO ? " (en seco: documento sin escribir)" : ""}`;

  if (SECO) console.log(JSON.stringify(doc, null, 1).slice(0, 4000));
} catch (error) {
  if (!codigoFinal) {
    codigoFinal = 1;
    textoFinal = `ha fallado: ${error.message}`;
  }
} finally {
  await nav.cierra().catch(() => {});
  fs.rmSync(tmp, { recursive: true, force: true });
  await sql?.end().catch(() => {});
}

await fin(codigoFinal, textoFinal);

/* ---------- un vídeo entero (versión 2) ---------- */

/**
 * Baja un vídeo suelto de Hudl a mp4 de 720p (09/12/2026). La biblioteca da
 * su mp4 (`downloadUri`) y su HLS (`playbackUrl`, sin cookie si
 * `requiresCookieAuth` es falso): primero el mp4 desde Node; si no abre, desde
 * la página; si tampoco, ffmpeg contra el HLS.
 */
async function bajaVideo(item, fichero) {
  const crudo = `${fichero}.crudo.mp4`;
  let origen = null;

  if (item.downloadUri) {
    const r = await fetch(item.downloadUri).catch(() => null);

    if (r?.ok) {
      fs.writeFileSync(crudo, Buffer.from(await r.arrayBuffer()));
      origen = crudo;
    } else {
      const cab = await cabecerasPara(nav, item.downloadUri).catch(() => null);
      const r2 = cab ? await fetch(item.downloadUri, { headers: cab }).catch(() => null) : null;

      if (r2?.ok) {
        fs.writeFileSync(crudo, Buffer.from(await r2.arrayBuffer()));
        origen = crudo;
      }
    }
  }

  /* El HLS: la variante de 720 (la maestra empieza por la de 1080 y ffmpeg cogería esa). */
  if (!origen && item.playbackUrl) {
    origen = item.playbackUrl;
    const m = await fetch(item.playbackUrl).then((r) => (r.ok ? r.text() : "")).catch(() => "");
    const lineas = m.split(/\r?\n/);
    const i = lineas.findIndex((l) => /^#EXT-X-STREAM-INF:.*RESOLUTION=\d+x720\b/.test(l));

    if (i >= 0 && lineas[i + 1] && !lineas[i + 1].startsWith("#")) origen = new URL(lineas[i + 1].trim(), item.playbackUrl).href;
  }
  if (!origen) throw new Error("Hudl no da el vídeo");

  try {
    await ejecuta(FFMPEG, [
      "-y", "-loglevel", "error",
      "-i", origen,
      "-map", "0:v:0", "-map", "0:a:0?",
      "-vf", "scale=-2:'min(720,ih)'",
      "-c:v", "libx264", "-preset", "slow", "-crf", "26", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "96k", "-ac", "2",
      "-movflags", "+faststart",
      fichero,
    ], { windowsHide: true, timeout: 1_800_000 });
  } finally {
    fs.rmSync(crudo, { force: true });
  }

  const dura = Number(item.durationMs) / 1000;

  if (!(await corteValido(fichero, dura))) throw new Error("el vídeo no ha salido bien");
}

/* ---------- un clip ---------- */

/**
 * Baja un clip de Hudl a mp4 de 720p.
 *
 * El m3u8 maestro (www.hudl.com, con la cookie de sesión) tiene variantes de
 * 540, 720 y 1080; la de 720 trae trozos de 4 s en veuw1p.hudl.com firmados
 * con cookies de CloudFront. Se bajan con esas cookies (en memoria) o, si no
 * abren, desde la página; se pegan detrás del `init` y ffmpeg recorta
 * [desde, desde + dura] y recodifica.
 */
/*
| EL BRUTO CON MARGEN (11/12/2026, el analista: «que tenga exactamente la
| misma funcionalidad que Clips rival»): para poder ALARGAR un clip en el
| editor hace falta vídeo de antes y de después. La URI del clip es
| `encodedVideoTimeRanges=<vídeo>-s:<inicio ms>-<duración ms>` y los trozos
| del HLS van alineados cada 4 s desde el principio del vídeo (comprobado:
| startOffsetMs = inicio mod 4000). Se pide el tramo con MARGEN s por cada
| lado y se sube a `privado/hudl-bruto/`. `antes`/`despues` = los segundos
| de verdad que hay antes y después del clip de Hudl.
*/

async function bajaBruto(c, l) {
  const uri = String(c.playbackUri ?? c.streams?.[0]?.playbackUri ?? "");
  const ruta = uri.split("#")[0];
  const m = ruta.match(/-s:(\d+)-(\d+)/);

  if (!m) throw new Error("la URI no trae el tramo");

  const inicio = Number(m[1]);
  const dura = Number(m[2]);
  const nuevoInicio = Math.max(0, inicio - MARGEN * 1000);
  const ancha = ruta.replace(/-s:\d+-\d+/, `-s:${nuevoInicio}-${dura + (inicio - nuevoInicio) + MARGEN * 1000}`);
  /* Dónde empieza el clip dentro del HLS ancho (que arranca en el trozo de 4 s anterior a nuevoInicio). */
  const offset = (inicio - Math.floor(nuevoInicio / 4000) * 4000) / 1000;
  const antes = Math.min(MARGEN, offset);
  const fichero = path.join(tmp, `b-${interno(c.id)}.mp4`);

  await bajaClip(`${HUDL}${ancha}`, offset - antes, antes + dura / 1000 + MARGEN, fichero);

  const datos = fs.readFileSync(fichero);
  const real = await duracionDe(fichero);

  fs.rmSync(fichero, { force: true });

  const rutaB2 = `privado/hudl-bruto/${interno(l.id)}/${interno(c.id)}.mp4`;

  await b2.sube(rutaB2, datos, "video/mp4");
  aLaCopiaDelMontaje(rutaB2, datos);

  return { ruta: rutaB2, antes, despues: Math.max(0, Math.round(((real ?? antes + dura / 1000 + MARGEN) - antes - dura / 1000) * 10) / 10), bytes: datos.length };
}

/*
| 11/12/2026: el montaje (scripts/hudl-montaje.mjs, función local) volvía a
| bajar de B2 lo que se acababa de subir, y eso gasta el tope diario de bajada
| de B2 (se agotó el 11/12 y los vídeos dejaron de verse en la app). El clip se
| deja en SU copia local, con la misma clave (sha1 de la ruta de B2).
*/
function aLaCopiaDelMontaje(ruta, datos) {
  try {
    const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", ".cache", "hudl-montaje");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, crypto.createHash("sha1").update(ruta).digest("hex").slice(0, 20) + ".mp4"), datos);
  } catch {
    /* sin copia, el montaje la baja de B2 como antes */
  }
}

async function duracionDe(fichero) {
  const r = await ejecuta(FFMPEG, ["-i", fichero], { windowsHide: true }).catch((e) => e);
  const m = String(r?.stderr ?? "").match(/Duration: (\d+):(\d+):([\d.]+)/);
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null;
}

async function bajaClip(maestro, desde, dura, fichero) {
  const m = await textoDesdePagina(maestro);

  if (m?.s !== 200 || !/#EXTM3U/.test(m.t)) throw new Error(`lista maestra HTTP ${m?.s}`);

  const lineas = m.t.split(/\r?\n/);
  const variantes = [];

  lineas.forEach((linea, i) => {
    const alto = Number(linea.match(/^#EXT-X-STREAM-INF:.*RESOLUTION=\d+x(\d+)/)?.[1] ?? 0);

    if (alto && lineas[i + 1] && !lineas[i + 1].startsWith("#")) variantes.push({ alto, url: new URL(lineas[i + 1].trim(), maestro).href });
  });

  /* 720 si la hay; si no, la más alta que no pase de 720; si no, la que haya. */
  const elegida =
    variantes.find((v) => v.alto === 720) ??
    variantes.filter((v) => v.alto < 720).sort((a, b) => b.alto - a.alto)[0] ??
    variantes.sort((a, b) => a.alto - b.alto)[0];
  const lista = elegida ? await textoDesdePagina(elegida.url) : m;

  if (lista?.s !== 200) throw new Error(`lista de trozos HTTP ${lista?.s}`);

  const base = elegida?.url ?? maestro;
  const init = lista.t.match(/#EXT-X-MAP:URI="([^"]+)"/)?.[1];
  const trozos = lista.t
    .split(/\r?\n/)
    .filter((l) => l && !l.startsWith("#"))
    .map((l) => new URL(l.trim(), base).href);

  if (!trozos.length) throw new Error("la lista no trae trozos");

  let cab = await cabecerasPara(nav, trozos[0]);
  const baja = async (url) => {
    for (let i = 0; i < 4; i++) {
      const r = await fetch(url, { headers: cab }).catch(() => null);

      if (r?.ok) return Buffer.from(await r.arrayBuffer());

      if (r && (r.status === 401 || r.status === 403)) {
        /* Sin las cookies de CloudFront, desde la propia página. */
        const b64 = await js(
          `fetch(${JSON.stringify(url)},{credentials:"include"}).then(async r=>{if(!r.ok)return null;const b=new Uint8Array(await r.arrayBuffer());let s="";for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode.apply(null,b.subarray(i,i+32768));return btoa(s)}).catch(()=>null)`,
        ).catch(() => null);

        if (b64) return Buffer.from(b64, "base64");

        cab = await cabecerasPara(nav, url).catch(() => cab);
      }

      await espera(800);
    }

    throw new Error(`no baja un trozo (${url.split("?")[0].split("/").pop()})`);
  };

  const partes = [];

  if (init) partes.push(await baja(new URL(init, base).href));
  for (const t of trozos) partes.push(await baja(t));

  const crudo = `${fichero}.crudo.mp4`;

  fs.writeFileSync(crudo, Buffer.concat(partes));

  try {
    await ejecuta(FFMPEG, [
      "-y", "-loglevel", "error",
      "-ss", String(Math.max(0, desde)),
      "-i", crudo,
      "-t", String(dura),
      "-vf", "scale=-2:'min(720,ih)'",
      "-c:v", "libx264", "-preset", "slow", "-crf", "26", "-pix_fmt", "yuv420p", /* 22/11/2026: slow + CRF 2 = misma imagen, menos peso */
      "-c:a", "aac", "-b:a", "96k", "-ac", "2",
      "-movflags", "+faststart",
      fichero,
    ], { windowsHide: true, timeout: 180_000 });
  } finally {
    fs.rmSync(crudo, { force: true });
  }

  if (!(await corteValido(fichero, dura))) throw new Error("el corte no ha salido bien");
}
