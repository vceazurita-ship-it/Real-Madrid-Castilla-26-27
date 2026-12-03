/**
 * EL VÍDEO COMPLETO DE LOS NUESTROS, EDITADO A MANO (29/11/2026).
 *
 * El analista: «que cada clip que compone el vídeo completo pueda quitarse o
 * añadirse, acortarse o alargarse de manera independiente; que se pueda pedir
 * algún clip más… lo mismo para los clips de nuestros propios jugadores tras
 * partido», y de la lupa: «si en algún vídeo no eres capaz, prefiero que no lo
 * hagas y me pidas que yo te lo indique».
 *
 * Monta los «Volver a montar» pendientes de /laboratorio/clips-propios
 * (documento `opta:clips-castilla-edicion`, lib/clips-edicion.ts): carátula +
 * los clips de la lista del analista, en su orden, con sus segundos y el
 * jugador marcado donde él lo tocó. Lo que ya está en B2 se aprovecha:
 *   - igual (mismos segundos y misma marca): el fichero tal cual;
 *   - más corto y sin marca pintada: se recorta del clip de B2 (sin Opta);
 *   - más largo, nuevo («Pedir más clips») o con una marca pintada que cambia:
 *     se vuelve a pedir a Opta (Chrome del club, 9335), sólo ése.
 * Cada clip que cambia se sube en su sitio (los nuevos, con número nuevo) y
 * deja su fotograma. El completo se rehace y se sube.
 *
 *   node scripts/opta-clips-castilla-edicion.mjs          los pendientes
 *   node scripts/opta-clips-castilla-edicion.mjs --ver    dice qué haría, sin bajar ni subir nada
 *   node scripts/opta-clips-castilla-edicion.mjs --mide-lupa
 *
 * Termina con «RESUMEN: …». Códigos: 0 bien · 8 hacía falta Opta y no está su
 * Chrome o su sesión (queda pendiente) · 1 fallo.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { baseConfigurada, guardaDoc, leeDocs } from "./docs-base.mjs";
import { abreChromeOpta, conectaOpta } from "./opta-ssql.mjs";
import { duracion, ESCALA, ffmpeg, fotograma, INTERMEDIO, marcaYComprime, minuto, pideBrutos, rutaFoto, SALIDA, saltos } from "./clips-comun.mjs";

const require = createRequire(import.meta.url);
require("./cargador-ts.cjs");
const E = require("../lib/clips-edicion.ts");
const b2 = require("./b2.cjs");

const CLAVE = "opta:clips-castilla";
const CARATULA_SEGUNDOS = 4;
const VER = process.argv.includes("--ver");
const MIDE_LUPA = process.argv.includes("--mide-lupa");

let TMP = null;
async function fin(codigo, texto) {
  if (TMP) fs.rmSync(TMP, { recursive: true, force: true });
  console.log(`RESUMEN: ${texto}`);
  process.exitCode = codigo;
  setTimeout(() => process.exit(codigo), 300);
  await new Promise(() => {});
}

if (!baseConfigurada()) await fin(1, "falta la base de datos (Supabase o DATOS_PG_URL)");
if (!VER && !b2.configurado()) await fin(1, "falta la llave de B2");

const docs = await leeDocs([CLAVE, E.CLAVE_EDICION_CASTILLA]);
const doc = docs[CLAVE] && typeof docs[CLAVE] === "object" ? docs[CLAVE] : { partidos: {} };
doc.partidos ??= {};
const ediciones = E.normalizaDocEdicion(docs[E.CLAVE_EDICION_CASTILLA], "castilla").jugadores;

const jugadorDe = (clave) => {
  const [partido, playerId] = clave.split("|");
  const p = doc.partidos[partido];
  return { p, j: p?.jugadores?.find((x) => x.playerId === playerId) ?? null };
};
const pendientes = Object.keys(ediciones).filter((k) => E.montajePendiente(ediciones[k], jugadorDe(k).j?.montaje));
if (!pendientes.length) await fin(0, "ningún vídeo de los nuestros pendiente de montar");

const FUENTE = ["C:/Windows/Fonts/arialbd.ttf", "C:/Windows/Fonts/arial.ttf"].find((f) => fs.existsSync(f));
const corta = (t, n) => (t.length > n ? `${t.slice(0, n - 1).trimEnd()}…` : t);
const texto = (fichero, x, y, tam, color, borde = 12) =>
  `drawtext=expansion=none:fontfile=fuente.ttf:textfile=${fichero}:x=${x}:y=${y}:fontsize=${tam}:fontcolor=${color}:box=1:boxcolor=0x0B0F14@0.72:boxborderw=${borde}`;
/* Con los efectos del vídeo del canal (01/12/2026): un clip marcado al estilo de antes no es «igual». */
/* «:rot»: el rótulo ya se apaga en la pausa (01/12/2026); los marcados de antes se rehacen. */
const firmaMarca = (c) => (c.punto ? `${c.punto.x},${c.punto.y},${c.punto.t}${E.firmaEfectos(c)}:rot` : "");
const casi = (a, b) => Math.abs(a - b) < 0.06;

TMP = fs.mkdtempSync(path.join(os.tmpdir(), "clips-castilla-ed-"));
if (FUENTE) fs.copyFileSync(FUENTE, path.join(TMP, "fuente.ttf"));

/* Opta sólo si algún clip lo necesita, y una vez. */
let opta = null;
async function optaYa() {
  if (opta) return opta;
  await abreChromeOpta();
  opta = await conectaOpta();
  if (!opta) {
    await guarda();
    await fin(8, "hace falta Opta para algún clip y no está abierto su Chrome del club (puerto 9335); queda pendiente");
  }
  return opta;
}

const guarda = async () => {
  if (VER) return;
  doc.actualizado = new Date().toISOString();
  await guardaDoc(CLAVE, "opta", doc);
};

let hechos = 0;
let fallos = 0;
let deOpta = 0;
let aprovechados = 0;

for (const clave of pendientes) {
  const ed = ediciones[clave];
  const { p: partido, j } = jugadorDe(clave);
  const responde = (ok, dice) => {
    if (j) j.montaje = { pedidoEn: ed.pedidoEn, en: new Date().toISOString(), ok, texto: dice };
    console.log(`  · ${j?.nombre ?? clave}: ${dice}`);
    if (ok) hechos++;
    else fallos++;
  };
  if (!partido || !j) {
    responde(false, "ese partido ya no está entre los guardados");
    continue;
  }
  const trabajo = E.listaDeTrabajo([], ed);
  const enVideo = E.enVideo(trabajo);
  if (!enVideo.length) {
    responde(false, "no queda ningún clip en el vídeo");
    continue;
  }

  const fechaCorta = String(partido.fecha).split("-").reverse().slice(0, 2).join("/");
  const carpeta = `privado/opta-castilla/${partido.partido}/${j.playerId}`;
  const existentes = new Map((j.clips ?? []).map((c) => [`${partido.partido}|${c.parte}|${c.segundo}`, c]));
  let siguienteN = Math.max(0, ...(j.clips ?? []).map((c) => c.n)) + 1;
  const fotos = { ...(j.fotos ?? {}) };

  /* Qué hacer con cada clip. */
  const plan = enVideo.map((c) => {
    const ex = existentes.get(c.clave);
    const antesYa = ex?.antes ?? 4;
    const despuesYa = ex?.despues ?? Math.max(1, (ex?.dura ?? 7) - antesYa);
    if (ex && casi(antesYa, c.antes) && casi(despuesYa, c.despues) && (ex.marca ?? "") === firmaMarca(c) && !(ex.marcado && !ex.marca)) return { c, ex, como: "igual" };
    if (ex && !ex.marcado && c.antes <= antesYa + 0.05 && c.despues <= despuesYa + 0.05) return { c, ex, como: "recorta", desde: antesYa - c.antes };
    return { c, ex, como: "opta" };
  });
  const cuenta = (q) => plan.filter((x) => x.como === q).length;
  console.log(`  · ${j.nombre} vs ${partido.rival}: ${enVideo.length} clips (${cuenta("igual")} igual, ${cuenta("recorta")} recortados de B2, ${cuenta("opta")} de Opta), ${enVideo.filter((c) => c.punto).length} con el jugador marcado`);
  if (VER) continue;

  for (const viejo of fs.readdirSync(TMP)) if (viejo !== "fuente.ttf") fs.rmSync(path.join(TMP, viejo), { force: true });

  /* 1. Lo de B2: igual (se queda el fichero) o recortado (al intermedio, con su rótulo ya puesto). */
  const cortados = [];
  for (const [i, x] of plan.entries()) {
    if (x.como === "opta") continue;
    const local = `b${i}.mp4`;
    try {
      fs.writeFileSync(path.join(TMP, local), await b2.baja(x.ex.ruta));
    } catch (e) {
      console.log(`      ${minuto(x.c.segundo)} ${x.c.que}: no se ha podido bajar de B2 (${e.message}); se pide a Opta`);
      x.como = "opta";
      continue;
    }
    if (!fotos[x.c.clave] && !x.ex.marcado) {
      const jpg = await fotograma({ dir: TMP, bruto: local, en: x.ex.antes ?? 4, salida: `f${i}.jpg` });
      if (jpg) {
        const ruta = rutaFoto(carpeta, x.c.clave);
        await b2.sube(ruta, jpg, "image/jpeg").then(() => (fotos[x.c.clave] = ruta)).catch(() => {});
      }
    }
    if (x.como === "igual") {
      x.fichero = local;
      aprovechados++;
      continue;
    }
    const k = `k${i}.mp4`;
    const error = await ffmpeg(["-ss", String(Math.max(0, x.desde)), "-i", local, "-t", String(x.c.antes + x.c.despues), ...INTERMEDIO, k], TMP);
    if (error) {
      console.log(`      ${minuto(x.c.segundo)} ${x.c.que}: no se ha podido recortar; se pide a Opta`);
      x.como = "opta";
      continue;
    }
    aprovechados++;
    cortados.push({ c: x.c, k, m: `m${i}.mp4`, x });
  }

  /* 2. Lo que hay que pedir a Opta: tramo de sobra, reloj, rótulo. */
  const deOptaAqui = plan.filter((x) => x.como === "opta");
  if (deOptaAqui.length) {
    const o = await optaYa();
    let brutos;
    try {
      brutos = await pideBrutos({ dir: TMP, cortes: deOptaAqui.map((x) => x.c), pide: (c, a, d) => o.video({ partido: partido.partido, fecha: partido.fecha, parte: c.parte, segundo: c.segundo, tipo: c.tipo }, a, d) });
    } catch (e) {
      if (!e.sesion) throw e;
      await guarda();
      o.cierra();
      await fin(8, "la sesión de Opta ha caducado: entra en ProVision en el Chrome de Opta del club; queda pendiente");
    }
    const salta = await saltos({ dir: TMP, brutos });
    for (const [i, b] of brutos.entries()) {
      const x = deOptaAqui[b.n];
      const { c } = x;
      const n = `o${b.n}`;
      if (!fotos[c.clave]) {
        const jpg = await fotograma({ dir: TMP, bruto: b.bruto, en: salta[i] + c.antes, salida: `f${n}.jpg` });
        if (jpg) {
          const ruta = rutaFoto(carpeta, c.clave);
          await b2.sube(ruta, jpg, "image/jpeg").then(() => (fotos[c.clave] = ruta)).catch(() => {});
        }
      }
      fs.writeFileSync(path.join(TMP, `a${n}.txt`), corta(c.que, 46));
      fs.writeFileSync(path.join(TMP, `t${n}.txt`), corta(`${j.nombre} · vs ${partido.rival} · ${fechaCorta} · ${minuto(c.segundo)}`, 80));
      const rotulo = [texto(`a${n}.txt`, 36, "h-132", 36, "0xC8A96B", 14), texto(`t${n}.txt`, 36, "h-72", 24, "0xD7DEE6", 10)].join(",");
      /* Con el jugador marcado, el rótulo se pinta tras la marca y se apaga en la pausa (01/12/2026). */
      const vf = c.punto ? ESCALA : `${ESCALA},${rotulo}`;
      const error = await ffmpeg(["-ss", String(salta[i]), "-i", b.bruto, "-t", String(c.antes + c.despues), "-vf", vf, ...INTERMEDIO, `k${n}.mp4`], TMP);
      fs.rmSync(path.join(TMP, b.bruto), { force: true });
      if (error) {
        console.log(`      ${minuto(c.segundo)} ${c.que}: ${error.split(/\r?\n/)[0]}`);
        continue;
      }
      deOpta++;
      cortados.push({ c, k: `k${n}.mp4`, m: `m${n}.mp4`, x, rotulo: c.punto ? rotulo : null });
    }
  }

  /* 3. La marca del analista y la compresión (la automática no se usa aquí). */
  await marcaYComprime({ dir: TMP, cortados, nombre: j.nombre, mideLupa: MIDE_LUPA, conBalon: (c) => c.fortaleza === "balon", grupo: () => "partido", salidaExtra: ["-movflags", "+faststart"] });
  for (const y of cortados) y.x.fichero = y.m;

  /* 4. Cada clip que cambió, a B2 en su sitio (los nuevos, con número nuevo). */
  const nuevos = new Map();
  let bytes = 0;
  for (const x of plan) {
    if (!x.fichero) continue;
    const real = await duracion(TMP, x.fichero);
    if (x.como === "igual") {
      nuevos.set(x.c.clave, { ...x.ex, dura: real != null ? Math.round(real * 100) / 100 : x.ex.dura });
      continue;
    }
    const n = x.ex?.n ?? siguienteN++;
    const ruta = x.ex?.ruta ?? `${carpeta}/${String(n).padStart(3, "0")}.mp4`;
    const datos = fs.readFileSync(path.join(TMP, x.fichero));
    try {
      const url = await b2.sube(ruta, datos, "video/mp4");
      /* Sólo si el nombre ya existía (cada borraVersiones es una llamada Class C de Backblaze). */
      if (x.ex?.ruta) await b2.borraVersiones(ruta).catch(() => {});
      bytes += datos.length;
      const marcado = x.c.punto ? cortados.find((y) => y.x === x)?.marca?.marcado : false;
      nuevos.set(x.c.clave, {
        n, url, ruta, parte: x.c.parte, segundo: x.c.segundo, tipo: x.c.tipo, antes: x.c.antes, despues: x.c.despues, que: x.c.que,
        acciones: x.ex?.acciones ?? 1, cat: x.ex?.cat ?? (x.c.fortaleza || "balon"), dura: real != null ? Math.round(real * 100) / 100 : x.c.antes + x.c.despues,
        ...(marcado ? { marcado: "analista", marca: firmaMarca(x.c), tMarca: x.c.punto?.t ?? 0 } : {}),
      });
    } catch (e) {
      console.log(`      ${minuto(x.c.segundo)} ${x.c.que}: no se pudo subir (${e?.message || e})`);
    }
  }
  const piezas = plan.filter((x) => x.fichero && nuevos.has(x.c.clave)).map((x) => x.fichero);
  if (!piezas.length) {
    j.fotos = fotos;
    responde(false, "no ha salido ningún clip (ni de B2 ni de Opta)");
    continue;
  }

  /* 5. El completo: la carátula de siempre (la de B2) y los clips en el orden del analista. */
  const ficheros = [];
  if (j.caratula?.ruta) {
    try {
      fs.writeFileSync(path.join(TMP, "caratula.jpg"), await b2.baja(j.caratula.ruta));
      if (!(await ffmpeg(["-loop", "1", "-framerate", "25", "-i", "caratula.jpg", "-t", String(CARATULA_SEGUNDOS), "-vf", ESCALA, ...SALIDA, "c.mp4"], TMP))) ficheros.push("c.mp4");
    } catch {
      /* sin carátula: el completo empieza por el primer clip */
    }
  }
  ficheros.push(...piezas);
  fs.writeFileSync(path.join(TMP, "lista.txt"), ficheros.map((f) => `file '${f}'`).join("\n"));
  const errJunta = await ffmpeg(["-f", "concat", "-safe", "0", "-i", "lista.txt", "-c", "copy", "-movflags", "+faststart", "completo.mp4"], TMP);
  if (errJunta) {
    j.fotos = fotos;
    responde(false, `no se ha podido juntar: ${errJunta.split("\n")[0]}`);
    continue;
  }
  const datos = fs.readFileSync(path.join(TMP, "completo.mp4"));
  const rutaCompleto = `${carpeta}/completo.mp4`;
  let url;
  try {
    url = await b2.sube(rutaCompleto, datos, "video/mp4");
    await b2.borraVersiones(rutaCompleto).catch(() => {});
  } catch (e) {
    j.fotos = fotos;
    responde(false, `no se pudo subir el completo (${e?.message || e})`);
    continue;
  }
  const enCompleto = plan.filter((x) => x.fichero && nuevos.has(x.c.clave)).map((x) => nuevos.get(x.c.clave));
  const segundos = Math.round((ficheros[0] === "c.mp4" ? CARATULA_SEGUNDOS : 0) + enCompleto.reduce((s, c) => s + c.dura, 0));

  /* 6. La lista de clips en el orden del analista; los quitados siguen ahí (para descargar), marcados como fuera. */
  const clips = [];
  for (const c of E.listaDeTrabajo([], ed)) {
    const hecho = nuevos.get(c.clave) ?? existentes.get(c.clave);
    if (!hecho) continue;
    clips.push({ ...hecho, ...(c.fuera ? { fuera: true } : {}) });
  }
  for (const [k, c] of existentes) if (!clips.some((x) => `${partido.partido}|${x.parte}|${x.segundo}` === k)) clips.push({ ...c, fuera: true });
  for (const c of clips) if (!c.fuera) delete c.fuera;

  Object.assign(j, { clips, completo: { url, ruta: rutaCompleto, bytes: datos.length, segundos }, fotos, bytes: (j.bytes ?? 0) + bytes + datos.length, en: new Date().toISOString() });
  /* Los candidatos que ya están en la lista, fuera de la oferta. */
  const enLista = new Set(ed.cortes.map((c) => c.clave));
  j.candidatos = (j.candidatos ?? []).filter((c) => !enLista.has(c.clave));
  responde(true, `${enCompleto.length} clips en el completo (${segundos} s)${enVideo.some((c) => c.punto) ? `, ${enCompleto.filter((c) => c.marcado === "analista").length} con el jugador marcado` : ""}`);
  await guarda();
}

if (opta) opta.cierra();
await guarda();
await fin(
  fallos && !hechos ? 1 : 0,
  `${VER ? "(--ver, sin bajar ni subir nada) " : ""}clips de los nuestros editados: ${hechos} vídeos montados${fallos ? `, ${fallos} sin montar` : ""}; ${aprovechados} clips aprovechados de B2, ${deOpta} pedidos a Opta`,
);
