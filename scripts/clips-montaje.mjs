/**
 * «VOLVER A MONTAR» DEL LABORATORIO (29/11/2026): el encargo `clips-video`.
 *
 * Lo lanza el vigía (scripts/vigia.cjs) cuando el analista pulsa «Volver a
 * montar» en /laboratorio/jugadores-rival o en /laboratorio/clips-propios.
 * Monta lo editado a mano en las dos secciones, una detrás de otra:
 *   PASO 2/3  scripts/opta-clips-jugador.mjs --edicion   (jugadores rivales)
 *   PASO 3/3  scripts/opta-clips-castilla-edicion.mjs   (los nuestros)
 *   y las listas de Hudl de Clips rival (11/12/2026): scripts/hudl-montaje.mjs
 * Cada uno sólo hace lo pendiente (pedido después de su último montaje), así
 * que pedir dos veces no monta dos veces.
 *
 *   node scripts/clips-montaje.mjs [--ver] [--mide-lupa]
 *
 * Termina con «RESUMEN: …» y, para el aviso, «ENLACE: /laboratorio/…».
 * Códigos: 0 bien · 8 hacía falta Opta y no estaba (queda pendiente) · 1 fallo.
 *
 * 04/12/2026 (el analista: «sería bueno que me mandara un mail de aviso según
 * estuvieran y a mi usuario le saltara un alert»): al acabar, cada vídeo que
 * estaba pedido queda MONTADO, NO HA SALIDO o sigue PENDIENTE en
 * `opta:clips-avisos` (el aviso de la app, lib/clips-avisos.ts) y sale un
 * correo con cómo ha quedado cada uno (scripts/aviso-correo.mjs). Si el correo
 * o el documento fallan, se apunta y el montaje no se da por fallido. Los
 * documentos se leen por docs-base.mjs, que los guarda en disco por su sello:
 * los que acaban de escribir los montajes no se vuelven a bajar.
 */
import { spawn } from "node:child_process";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { baseConfigurada, guardaDoc, leeDocs } from "./docs-base.mjs";

const require = createRequire(import.meta.url);
require("./cargador-ts.cjs");
const E = require("../lib/clips-edicion.ts");
const A = require("../lib/clips-avisos.ts");

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const extra = process.argv.slice(2).filter((a) => a === "--ver" || a === "--mide-lupa");

function corre(script, args) {
  return new Promise((ok) => {
    const p = spawn(process.execPath, [path.join(AQUI, script), ...args], { cwd: path.join(AQUI, ".."), windowsHide: true });
    let salida = "";
    const pasa = (d) => {
      salida += d;
      process.stdout.write(d);
    };
    p.stdout.on("data", pasa);
    p.stderr.on("data", pasa);
    p.on("close", (codigo) => ok({ codigo: codigo ?? 1, resumen: salida.match(/^RESUMEN: (.*)$/m)?.[1] ?? "" }));
  });
}

const nada = (r) => /^ningún vídeo/.test(r.resumen);

const SITIO = (process.env.SITIO_PUBLICO || "https://rmcf-castilla.onrender.com").replace(/\/$/, "");
const PARA = (process.env.AVISO_CLIPS_PARA || A.PARA_CLIPS_POR_DEFECTO).trim();
const CLAVES = ["opta:clips-jugador", "opta:clips-castilla", E.CLAVE_EDICION_RIVAL, E.CLAVE_EDICION_CASTILLA, "hudl:clips-montaje", E.CLAVE_EDICION_HUDL];

/** Los vídeos editados de las dos secciones, con su edición y su último montaje. */
async function videosEditados() {
  const docs = await leeDocs(CLAVES);
  const salida = [];
  const rival = docs["opta:clips-jugador"]?.jugadores ?? {};
  for (const [id, edicion] of Object.entries(E.normalizaDocEdicion(docs[E.CLAVE_EDICION_RIVAL], "rival").jugadores)) {
    const j = rival[id];
    salida.push({ seccion: "rival", clave: id, nombre: j?.nombre ?? id, detalle: [j?.equipo, j?.rol || j?.puesto].filter(Boolean).join(" · ") || undefined, edicion, montaje: j?.montaje ?? null });
  }
  const partidos = Object.values(docs["opta:clips-castilla"]?.partidos ?? {});
  for (const [clave, edicion] of Object.entries(E.normalizaDocEdicion(docs[E.CLAVE_EDICION_CASTILLA], "castilla").jugadores)) {
    const [partido, playerId] = clave.split("|");
    const p = partidos.find((x) => x?.partido === partido);
    const j = p?.jugadores?.find((x) => x.playerId === playerId);
    salida.push({ seccion: "castilla", clave, nombre: j?.nombre ?? clave, detalle: p ? `vs ${p.rival} · ${p.fecha}` : undefined, edicion, montaje: j?.montaje ?? null });
  }
  /* Las listas de Hudl (11/12/2026). */
  const listas = docs["hudl:clips-montaje"]?.listas ?? {};
  for (const [id, edicion] of Object.entries(E.normalizaDocEdicion(docs[E.CLAVE_EDICION_HUDL], "hudl").jugadores)) {
    const l = listas[id];
    salida.push({ seccion: "hudl", clave: id, nombre: l?.jugador ?? l?.titulo ?? id, detalle: l ? `${l.rival} · Hudl` : undefined, edicion, montaje: l?.montaje ?? null });
  }
  return salida;
}

/** Manda el correo con aviso-correo.mjs; devuelve si salió y lo que dijo. */
function mandaCorreo(asunto, texto) {
  return new Promise((ok) => {
    const p = spawn(process.execPath, [path.join(AQUI, "aviso-correo.mjs"), "--tipo", "clips", PARA, asunto, texto], { cwd: path.join(AQUI, ".."), windowsHide: true });
    let salida = "";
    p.stdout.on("data", (d) => (salida += d));
    p.stderr.on("data", (d) => (salida += d));
    p.on("error", (e) => ok({ ok: false, texto: e.message }));
    /* 25/12/2026: con «Clips» apagado en Ajustes → Correos automáticos sale con 0 sin mandar: se apunta como no enviado. */
    p.on("close", (codigo) => {
      const dicho = salida.trim().split(/\r?\n/).filter(Boolean).pop() ?? `código ${codigo}`;
      ok({ ok: codigo === 0 && !/desactivado en Ajustes/.test(dicho), texto: dicho });
    });
  });
}

/* Lo pendiente ANTES de montar: es lo que el correo cuenta al acabar. */
const VER = extra.includes("--ver");
let antes = [];
if (!VER && baseConfigurada()) {
  try {
    antes = await videosEditados();
  } catch (e) {
    console.log(`AVISO: no se ha podido leer qué estaba pendiente (${e?.message || e}); sin correo por vídeo`);
  }
}

/* Revisión 29/11: lo que se pide mientras se monta entra en otra vuelta (antes se perdía y la pantalla decía «hecho»). Como mucho 3 vueltas. */
console.log("PASO: 1/3 · qué vídeos hay que montar");
let rival = { codigo: 0, resumen: "" }, nuestros = { codigo: 0, resumen: "" }, deHudl = { codigo: 0, resumen: "" };
const juntos = { rival: [], nuestros: [] };
for (let vuelta = 0; vuelta < 3; vuelta++) {
  /* 12/12/2026: los vídeos de jugador rival de Opta, retirados (el analista: «elimina y no volvamos a traerlos»). */
  const r = { codigo: 0, resumen: "" };
  console.log("PASO: 3/3 · clips de los nuestros");
  const n = await corre("opta-clips-castilla-edicion.mjs", extra);
  console.log("PASO: 3/3 · listas de Hudl");
  const h = await corre("hudl-montaje.mjs", extra.filter((a) => a === "--ver"));
  if (!nada(h) && h.resumen && !/^listas de Hudl montadas: 0/.test(h.resumen)) deHudl = { codigo: h.codigo === 1 ? 1 : deHudl.codigo, resumen: h.resumen };
  if (!nada(r) && r.resumen) juntos.rival.push(r.resumen);
  if (!nada(n) && n.resumen) juntos.nuestros.push(n.resumen);
  rival = { codigo: Math.max(rival.codigo === 1 ? 1 : 0, r.codigo === 1 ? 1 : r.codigo), resumen: juntos.rival.join(" · ") || r.resumen };
  nuestros = { codigo: Math.max(nuestros.codigo === 1 ? 1 : 0, n.codigo === 1 ? 1 : n.codigo), resumen: juntos.nuestros.join(" · ") || n.resumen };
  /* Nada nuevo en esta vuelta, o falta Opta / falló: no se repite. */
  if ((nada(r) && nada(n)) || [r.codigo, n.codigo].some((c) => c !== 0) || extra.includes("--ver")) break;
}

const codigos = [rival.codigo, nuestros.codigo, deHudl.codigo];
const codigo = codigos.includes(1) ? 1 : codigos.includes(8) ? 8 : 0;
const partes = [rival, nuestros, deHudl].filter((r) => !nada(r)).map((r) => r.resumen).filter(Boolean);
if (!nada(rival)) console.log("ENLACE: /laboratorio/jugadores-rival");
else if (deHudl.resumen) console.log("ENLACE: /laboratorio/jugadores-rival?vista=hudl");
else if (!nada(nuestros)) console.log("ENLACE: /laboratorio/clips-propios");

/* El aviso: documento de la app y correo. Nada de esto cambia el código de salida. */
if (antes.some((v) => E.montajePendiente(v.edicion, v.montaje))) {
  try {
    const ahora = new Date().toISOString();
    const motivo = [rival, nuestros, deHudl].find((r) => r.codigo !== 0)?.resumen ?? "";
    const avisos = A.resultadoMontaje(antes, await videosEditados(), motivo, ahora);
    const correo = A.correoMontaje(avisos, SITIO, partes.join(" · "));
    const enviado = correo ? await mandaCorreo(correo.asunto, correo.texto) : null;
    if (enviado) console.log(enviado.ok ? `AVISO: correo enviado a ${PARA} («${correo.asunto}»)` : `AVISO: el correo no ha salido (${enviado.texto}); queda apuntado en opta:clips-avisos`);
    /* Se relee justo antes de escribir: un «Volver a montar» de mientras no se pisa. */
    const previo = A.normalizaDocAvisos((await leeDocs([A.CLAVE_CLIPS_AVISOS]))[A.CLAVE_CLIPS_AVISOS]);
    const nuevo = A.ponAvisos(previo, avisos.filter((a) => {
      const ya = previo.entradas[A.idAviso(a.seccion, a.clave)];
      /* Un pedido posterior al que se acaba de atender sigue mandando. */
      return !(ya?.estado === "pendiente" && !ya.intentoEn && Date.parse(ya.pedidoEn) > Date.parse(a.pedidoEn));
    }));
    if (enviado) nuevo.correo = { en: ahora, ok: enviado.ok, texto: enviado.ok ? correo.asunto : `no ha salido «${correo.asunto}»: ${enviado.texto}`.slice(0, 300) };
    await guardaDoc(A.CLAVE_CLIPS_AVISOS, "opta", nuevo);
  } catch (e) {
    console.log(`AVISO: no se ha podido dejar el aviso (${e?.message || e})`);
  }
}

console.log(`RESUMEN: ${partes.join(" · ") || "no había nada pendiente de montar"}`);
process.exitCode = codigo;
