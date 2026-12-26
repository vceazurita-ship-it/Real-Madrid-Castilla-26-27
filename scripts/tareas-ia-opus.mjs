/**
 * EL CREADOR DE TAREAS CON CLAUDE OPUS (24/12/2026).
 *
 * La web (/laboratorio/tareas-ia, sólo el administrador) no puede llamar a
 * Opus: deja un pedido en `tareas-ia:pedido:<id>` y su id en la cola
 * `tareas-ia:cola`. El vigía del PC del club (scripts/tareas-ia-vigia.cjs) ve
 * la cola y lanza este script, que:
 *
 * 1. Se queda el pedido (sólo si sigue «pedido»: si la web ya contestó con
 *    Gemini porque tardaba, lo marcó «anulado» y aquí no se hace nada).
 * 2. Arma el encargo con el contexto de la casa que mandó la web (tareas
 *    reales del registro, carga por MD, modelo de juego, plantilla con
 *    disponibles, scouting del próximo rival).
 * 2b. (25/12/2026, listón del asistente del Athletic) PRIMERO una llamada
 *    corta (esfuerzo bajo) decide TRES caminos distintos con su porqué y un
 *    diagnóstico; se publican en el pedido (`plan`) y la pantalla enseña ya
 *    las tres tarjetas. Después cada tarea se diseña sabiendo cuál le toca y
 *    cuáles son las otras dos (`huecoDeIdea`). Si el plan falla, los huecos
 *    de siempre.
 * 3. Lanza Claude Code SIN VENTANA con el modelo opus, sin herramientas
 *    (sólo piensa y escribe), con la sesión del token de usuario
 *    CLAUDE_CODE_OAUTH_TOKEN que hereda del vigía. Una propuesta son TRES
 *    llamadas en paralelo (una tarea cada una): tarda lo de una.
 * 4. Publica el progreso de verdad (lo que lleva escrito cada tarea) en el
 *    pedido cada ~2,5 s y las tareas según van saliendo.
 * 5. Valida cada tarea con `validaTareaPro` (lib/laboratorio/tareas-pro.ts);
 *    si una no vale, la pide otra vez una sola vez.
 * 6. (26/12/2026) El contexto trae además cómo trabaja la casa ese MD
 *    (duración típica de una tarea por tipo, formatos, contenidos y tipos
 *    con el nombre de la hoja) y lo ya planeado hoy en el microciclo; cada
 *    tarea sale con «corregir» (3 consignas), «variantes» por número de
 *    jugadores y el papel del portero.
 *
 * Uso:
 *   node scripts/tareas-ia-opus.mjs --id <id>
 *   node scripts/tareas-ia-opus.mjs --prueba entrada.json [--salida resultado.json]
 *     (sin base de datos: lee la entrada de un fichero y escribe el resultado)
 *
 * Termina con `RESUMEN: …` como el resto de trabajos del vigía.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

import { CLAUDE, RAIZ, claro, require, sal, supabase } from "./x-comun.mjs";

const P = require(path.join(RAIZ, "lib/laboratorio/tareas-pro.ts"));
const V = require(path.join(RAIZ, "lib/laboratorio/tareas-ia.ts"));

const CACHE = path.join(RAIZ, ".cache", "tareas-ia");
fs.mkdirSync(CACHE, { recursive: true });

/* Fuera del repo: así Claude Code no carga el CLAUDE.md del proyecto (no le hace falta). */
const TRABAJO = path.join(os.tmpdir(), "rmcf-tareas-ia");
fs.mkdirSync(TRABAJO, { recursive: true });

const arg = (n) => {
  const i = process.argv.indexOf(n);
  return i >= 0 ? process.argv[i + 1] : undefined;
};
const ID = arg("--id");
const PRUEBA = arg("--prueba");
const SALIDA = arg("--salida");
/* Fable 5.2 es el modelo más capaz (24/12/2026); si no responde o da error, Opus 5.6. */
const MODELOS = (process.env.TAREAS_IA_MODELO || "fable,opus").split(",").map((m) => m.trim()).filter(Boolean);
const ESFUERZO = process.env.TAREAS_IA_ESFUERZO || "medium";
/** El plan de tres caminos es corto: con esfuerzo bajo sale en ~15-30 s. */
const ESFUERZO_PLAN = process.env.TAREAS_IA_ESFUERZO_PLAN || "low";
/**
 * RÁPIDO (26/12/2026, «tarda demasiado»): medido con la misma petición, Fable
 * entero con esfuerzo medio 218 s, con esfuerzo bajo 166 s, y Fable para el plan
 * + Sonnet para las fichas con esfuerzo bajo 86 s. El tiempo es la propia ficha
 * (~13.000 caracteres a ~100 tokens/s), no el pensar. Por defecto va «rápido»:
 * Fable sigue pensando los tres caminos (lo creativo) y Sonnet redacta; con
 * `calidad: "elaborada"` en el pedido, todo con Fable como antes.
 */
const MODELOS_RAPIDO = (process.env.TAREAS_IA_MODELO_RAPIDO || "sonnet,fable").split(",").map((m) => m.trim()).filter(Boolean);
const ESFUERZO_RAPIDO = process.env.TAREAS_IA_ESFUERZO_RAPIDO || "low";
let MODELOS_TAREA = MODELOS;
let ESFUERZO_TAREA = ESFUERZO;
const PLAZO_MS = 7 * 60_000;
/** El plan: un solo intento, con el primer modelo y plazo corto; si no llega, los huecos de siempre. */
const PLAZO_PLAN_MS = 70_000;
/** Errores tras los que no se prueba el siguiente modelo ni se reintenta: un modelo muerto no quema 14 min. */
const ABORTA = /plazo|login|auth|token|credit|limit/i;
/** Lo que suele ocupar una tarea en JSON: la barra avanza con lo escrito. */
const CARACTERES_TAREA = 15_000;
/** Lo que suele pensar antes de escribir: mientras, la barra avanza con el reloj (hasta un 20 %). */
const PIENSA_MS = 35_000;

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const clave = (id) => `tareas-ia:pedido:${id}`;

/* ------------------------------------------------------------------ */
/*  EL DOCUMENTO DEL PEDIDO                                            */
/* ------------------------------------------------------------------ */

/** Cambia un documento sólo si nadie lo ha tocado entre medias. `cambia` devuelve null para no escribir. */
async function cambiaDoc(key, cambia) {
  for (let i = 0; i < 8; i++) {
    const { data: fila, error } = await supabase().from("app_documents").select("data, updated_at").eq("key", key).maybeSingle();
    if (error) throw new Error(error.message);
    const data = cambia(fila?.data ?? null);
    if (data === null) return null;
    const updated_at = new Date().toISOString();
    if (!fila) {
      const { error: e } = await supabase().from("app_documents").insert({ key, kind: "tareas-ia", data, updated_at });
      if (!e) return data;
      if (e.code !== "23505") throw new Error(e.message);
      continue;
    }
    const { data: filas, error: e2 } = await supabase().from("app_documents").update({ data, updated_at }).eq("key", key).eq("updated_at", fila.updated_at).select("key");
    if (e2) throw new Error(e2.message);
    if (filas?.length) return data;
    await espera(150 + Math.random() * 300);
  }
  throw new Error(`el documento ${key} cambia sin parar`);
}

let entradaPrueba = null;
let ultimoEscrito = 0;
let pendiente = null;
let escribiendo = Promise.resolve();

/** Apunta progreso en el pedido (como mucho cada 2,5 s, salvo `ya`). */
function apunta(cambio, { ya = false } = {}) {
  pendiente = { ...(pendiente ?? {}), ...cambio };
  if (!ya && Date.now() - ultimoEscrito < 2_500) return escribiendo;
  const lote = pendiente;
  pendiente = null;
  ultimoEscrito = Date.now();
  if (PRUEBA) {
    if (lote.detalle || lote.etapa != null) console.log(`PROGRESO: ${lote.pct ?? ""}% · ${lote.detalle ?? ""}`);
    return escribiendo;
  }
  escribiendo = escribiendo
    .then(() => cambiaDoc(clave(ID), (doc) => (doc ? { ...doc, ...lote } : null)))
    .catch((e) => console.log(`(no se pudo apuntar el progreso: ${claro(e)})`));
  return escribiendo;
}

async function quitaDeLaCola(id) {
  if (PRUEBA) return;
  await cambiaDoc("tareas-ia:cola", (doc) => {
    const pedidos = Array.isArray(doc?.pedidos) ? doc.pedidos : [];
    if (!pedidos.some((p) => p?.id === id)) return null;
    return { pedidos: pedidos.filter((p) => p?.id !== id) };
  }).catch((e) => console.log(`(no se pudo quitar de la cola: ${claro(e)})`));
}

/** Los pedidos de hace más de tres días se borran (los resultados que importan están en la biblioteca). */
async function limpiaViejos() {
  if (PRUEBA) return;
  const hace = new Date(Date.now() - 3 * 86_400_000).toISOString();
  const { error } = await supabase().from("app_documents").delete().like("key", "tareas-ia:pedido:%").lt("updated_at", hace);
  if (error) console.log(`(limpieza: ${claro(error)})`);
}

/* ------------------------------------------------------------------ */
/*  CLAUDE OPUS SIN VENTANA                                            */
/* ------------------------------------------------------------------ */

/**
 * Una llamada a Claude Code con salida por eventos: `alTexto(lleva)` recibe
 * cuánto lleva escrito. El encargo va por la entrada estándar, nunca en la
 * línea de órdenes. Sin herramientas: sólo piensa y contesta.
 */
async function opus(encargo, opciones) {
  let r = null;
  for (const m of MODELOS_TAREA) {
    r = await llamaClaude(encargo, opciones, m);
    if (r.ok) return r;
    if (ABORTA.test(r.error)) {
      console.error(`[tareas-ia] ${m} falló: ${r.error}; no se prueba otro modelo`);
      return r;
    }
    console.error(`[tareas-ia] ${m} falló: ${r.error}; siguiente modelo`);
  }
  return r;
}

function llamaClaude(encargo, { alTexto, etiqueta, esfuerzo = ESFUERZO_TAREA, plazo = PLAZO_MS }, MODELO) {
  if (!CLAUDE) return Promise.resolve({ ok: false, texto: "", error: "no está Claude Code en este ordenador (~/.local/bin/claude.exe)" });
  const esCmd = CLAUDE.endsWith(".cmd");
  const args = [
    ...(esCmd ? ["/d", "/c", CLAUDE] : []),
    "-p",
    "--output-format",
    "stream-json",
    "--verbose",
    "--include-partial-messages",
    "--model",
    MODELO,
    "--effort",
    esfuerzo,
    "--tools",
    "",
    "--strict-mcp-config",
    "--no-session-persistence",
  ];
  const env = { ...process.env };
  delete env.CLAUDECODE;
  delete env.CLAUDE_CODE_ENTRYPOINT;
  if (env.CLAUDE_CODE_OAUTH_TOKEN) env.CLAUDE_CODE_OAUTH_TOKEN = env.CLAUDE_CODE_OAUTH_TOKEN.trim();

  return new Promise((resolve) => {
    const hijo = spawn(esCmd ? "cmd.exe" : CLAUDE, args, { cwd: TRABAJO, env, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
    let resto = "";
    let texto = "";
    let final = null;
    let modelo = "";
    let error = "";
    let crudo = "";

    hijo.stdout.on("data", (trozo) => {
      crudo = (crudo + trozo.toString()).slice(-400_000);
      const lineas = (resto + trozo.toString()).split(/\r?\n/);
      resto = lineas.pop() ?? "";
      for (const l of lineas) {
        if (!l.trim().startsWith("{")) continue;
        let ev;
        try {
          ev = JSON.parse(l);
        } catch {
          continue;
        }
        if (ev.type === "system" && ev.subtype === "init" && ev.model) modelo = ev.model;
        if (ev.type === "stream_event" && ev.event?.type === "content_block_delta" && ev.event.delta?.type === "text_delta") {
          texto += ev.event.delta.text ?? "";
          alTexto?.(texto.length);
        }
        if (ev.type === "result") {
          final = typeof ev.result === "string" ? ev.result : null;
          if (ev.is_error) error = String(ev.result ?? ev.subtype ?? "error");
        }
      }
    });
    hijo.stderr.on("data", (t) => {
      error = (error + t.toString()).slice(-2_000);
    });

    const reloj = setTimeout(() => {
      error = `plazo agotado (${plazo >= 60_000 ? `${Math.round(plazo / 60_000)} min` : `${Math.round(plazo / 1000)} s`})`;
      try {
        spawn("taskkill", ["/PID", String(hijo.pid), "/T", "/F"], { windowsHide: true });
      } catch {
        hijo.kill();
      }
    }, plazo);

    hijo.on("error", (e) => {
      clearTimeout(reloj);
      resolve({ ok: false, texto, modelo, error: e.message });
    });
    hijo.on("close", (codigo) => {
      clearTimeout(reloj);
      fs.writeFileSync(path.join(CACHE, `${ID ?? "prueba"}-${etiqueta}.jsonl`), crudo, "utf8");
      const salida = final ?? texto;
      resolve({ ok: codigo === 0 && !!salida, texto: salida, modelo, error: codigo === 0 ? "" : error.trim().split(/\r?\n/).pop() || `código ${codigo}` });
    });

    hijo.stdin.end(encargo, "utf8");
  });
}

/** «claude-opus-5-6» → «Claude Opus 5.6». */
const nombreModelo = (m) =>
  m
    ? m
        .replace(/^claude-/, "Claude ")
        .replace(/-(\d+)-(\d+)$/, " $1.$2")
        .replace(/-/g, " ")
        .replace(/\b(opus|sonnet|haiku|fable)\b/i, (x) => x[0].toUpperCase() + x.slice(1))
    : "Claude Opus";

/* ------------------------------------------------------------------ */
/*  LOS TRABAJOS                                                       */
/* ------------------------------------------------------------------ */

const ETAPAS_PROPUESTA = ["Recibido en el PC del club", "Contexto de la casa", "Tres caminos", "Claude diseña las tres tareas", "Comprobación y animación", "Listo"];
const ETAPAS_CAMBIO = ["Recibido en el PC del club", "Claude rehace la tarea", "Comprobación", "Listo"];

function contextoDe(entrada) {
  const c = entrada?.contexto;
  if (!c || typeof c !== "object") return null;
  return {
    md: String(c.md ?? "MD-3"),
    campo: Number(c.campo) || 18,
    /* 26/12/2026: con «|| 2», pedir 0 porteros los volvía 2. */
    porteros: Number.isFinite(Number(c.porteros)) ? Math.max(0, Math.min(2, Number(c.porteros))) : 2,
    proximo: c.proximo ?? null,
    usarRival: !!c.usarRival,
    plantilla: Array.isArray(c.plantilla) ? c.plantilla.slice(0, 40) : [],
    ejemplos: Array.isArray(c.ejemplos) ? c.ejemplos.slice(0, 24) : [],
    referenciaMd: Array.isArray(c.referenciaMd) ? c.referenciaMd : [],
    modelo: Array.isArray(c.modelo) ? c.modelo.slice(0, 160) : [],
    ausentes: Array.isArray(c.ausentes) ? c.ausentes.slice(0, 30) : [],
    rivalScouting: c.rivalScouting && Array.isArray(c.rivalScouting.campos) ? { ...c.rivalScouting, campos: c.rivalScouting.campos.slice(0, 45) } : null,
    /* 26/12/2026: cómo trabaja la casa ese día y lo ya planeado hoy (lib/laboratorio/tareas-casa.ts). */
    tiposCasa: Array.isArray(c.tiposCasa) ? c.tiposCasa.slice(0, 20).map(String) : [],
    perfilMd: c.perfilMd && typeof c.perfilMd === "object" && Number(c.perfilMd.minutosTarea) > 0 ? c.perfilMd : null,
    hoy: c.hoy && typeof c.hoy === "object" && Array.isArray(c.hoy.tareas) ? { ...c.hoy, tareas: c.hoy.tareas.slice(0, 8) } : null,
  };
}

async function proponer(entrada) {
  const contexto = contextoDe(entrada) ?? { md: "MD-3", campo: 18, porteros: 2, plantilla: [], ejemplos: [], referenciaMd: [], modelo: [] };
  const objetivos = entrada.objetivos ?? {};
  const lineas = V.objetivosEnTexto(objetivos);
  const sello = Date.now().toString(36);
  let modelo = "";

  apunta(
    {
      etapa: 1,
      pct: 5,
      detalle: `${contexto.ejemplos.length} tareas reales del registro, ${contexto.plantilla.length} disponibles, ${contexto.modelo.length} principios del modelo${contexto.rivalScouting ? `, scouting de ${contexto.rivalScouting.equipo}` : ""} · ${contexto.md}`,
    },
    { ya: true },
  );

  /* 1. Tres caminos distintos (rápido). */
  apunta({ etapa: 2, pct: 6, detalle: "Claude piensa tres caminos distintos para lo que pides" }, { ya: true });
  let plan = null;
  const desdePlan = Date.now();
  const relojPlan = setInterval(() => apunta({ etapa: 2, pct: Math.min(14, 6 + Math.round((Date.now() - desdePlan) / 4000)) }), 3_000);
  try {
    /* Un solo intento con el primer modelo y plazo corto: si se agota, las tres tareas por los huecos de siempre. */
    const r = await llamaClaude(P.encargoPlan(objetivos, contexto, lineas), { etiqueta: "plan", esfuerzo: ESFUERZO_PLAN, plazo: PLAZO_PLAN_MS }, MODELOS[0]);
    if (r.modelo) modelo = nombreModelo(r.modelo);
    plan = r.ok ? P.validaPlan(P.extraeJson(r.texto)) : null;
    /* Sin sesión o sin cuota tampoco saldrían las tareas; el plazo agotado, en cambio, sólo quita el plan. */
    if (!r.ok && /login|auth|token|credit|limit/i.test(r.error)) throw new Error(r.error);
    console.log(plan ? `Plan en ${Math.round((Date.now() - desdePlan) / 1000)} s: ${plan.ideas.map((x) => `«${x.titulo}»`).join(" · ")}` : `Sin plan (${r.error || "respuesta no válida"}): huecos de siempre`);
  } finally {
    clearInterval(relojPlan);
  }
  if (plan) apunta({ etapa: 3, pct: 15, plan, detalle: plan.ideas.map((x, i) => `${i + 1}. ${x.titulo}`).join(" · "), ...(modelo ? { modelo } : {}) }, { ya: true });

  /* 2. Las tres tareas a la vez, cada una con su camino. */
  const lleva = [0, 0, 0];
  const hechas = [null, null, null];
  const desde = Date.now();
  const etapaTareas = 3;
  const pinta = () => {
    const pensado = Math.min(0.2, ((Date.now() - desde) / PIENSA_MS) * 0.2);
    const parte = lleva.map((n, i) => (hechas[i] ? 1 : n > 0 ? Math.min(0.97, 0.2 + (n / CARACTERES_TAREA) * 0.8) : pensado));
    const media = parte.reduce((a, b) => a + b, 0) / 3;
    apunta({
      etapa: etapaTareas,
      pct: Math.round(16 + media * 78),
      detalle: parte.map((p, i) => `${plan ? plan.ideas[i].titulo.split(" ").slice(0, 4).join(" ") : `Tarea ${i + 1}`}: ${hechas[i] ? "lista" : lleva[i] > 0 ? `${Math.round(p * 100)} %` : "pensando"}`).join(" · "),
      parciales: hechas.map((h) => h ?? null),
      ...(modelo ? { modelo } : {}),
    });
  };

  const unaTarea = async (i) => {
    const hueco = plan ? P.huecoDeIdea(plan, i) : P.HUECOS_PROPUESTA[i];
    const encargo = P.encargoPropuesta(objetivos, contexto, lineas, hueco);
    for (let intento = 0; intento < 2; intento++) {
      const r = await opus(intento ? `${encargo}\n\nIMPORTANTE: tu respuesta anterior no se pudo leer como JSON válido de una tarea. Devuelve SOLO el objeto JSON, completo.` : encargo, {
        etiqueta: `t${i + 1}${intento ? "b" : ""}`,
        alTexto: (n) => {
          lleva[i] = n;
          pinta();
        },
      });
      if (r.modelo) modelo = nombreModelo(r.modelo);
      if (!r.ok) {
        console.log(`Tarea ${i + 1}: Claude ha fallado (${r.error})`);
        if (ABORTA.test(r.error)) return { error: r.error };
        continue;
      }
      const t = P.validaTareaPro(P.extraeJson(r.texto), "opus", `opus-${sello}-${i}`);
      if (t) {
        t.id = `opus-${sello}-${i}`;
        if (!t.md) t.md = contexto.md;
        if (plan && !t.porque) t.porque = plan.ideas[i].porque;
        hechas[i] = t;
        console.log(`Tarea ${i + 1}: «${t.titulo}» (${P.formatoPro(t)}, ${t.fases.length} fases)`);
        pinta();
        return { tarea: t };
      }
      console.log(`Tarea ${i + 1}: la respuesta no es una tarea válida (${r.texto.length} caracteres)`);
    }
    return { error: "la respuesta no era una tarea válida" };
  };

  apunta({ etapa: etapaTareas, pct: 16, detalle: "Claude diseña las tres tareas a la vez" }, { ya: true });
  /* Mientras piensa no escribe nada: la barra se mueve con el reloj. */
  const reloj = setInterval(pinta, 3_000);
  const resultados = await Promise.all([0, 1, 2].map(unaTarea)).finally(() => clearInterval(reloj));
  const tareas = resultados.map((r) => r.tarea).filter(Boolean);

  apunta({ etapa: 4, pct: 96, detalle: `${tareas.length} de 3 tareas válidas` }, { ya: true });
  if (!tareas.length) throw new Error(resultados.map((r) => r.error).filter(Boolean)[0] ?? "ninguna tarea válida");
  return {
    tareas,
    ...(plan ? { plan, diagnostico: plan.diagnostico } : {}),
    modelo: modelo || "Claude Opus",
    ...(tareas.length < 3 ? { aviso: `Claude dio ${tareas.length} de 3 tareas válidas.` } : {}),
  };
}

async function cambiar(entrada) {
  const actual = P.validaTareaPro(entrada.tarea, "opus", "tarea");
  const pedido = String(entrada.pedido ?? "").slice(0, 500);
  if (!actual || !pedido) throw new Error("falta la tarea o el cambio");
  const contexto = contextoDe(entrada);
  const conversacion = Array.isArray(entrada.conversacion) ? entrada.conversacion.slice(-6) : [];
  const encargo = P.encargoCambio(actual, pedido, conversacion, contexto);
  const largo = JSON.stringify(actual).length;
  let modelo = "";

  apunta({ etapa: 1, pct: 10, detalle: `«${pedido.slice(0, 80)}»` }, { ya: true });
  for (let intento = 0; intento < 2; intento++) {
    const r = await opus(intento ? `${encargo}\n\nIMPORTANTE: tu respuesta anterior no se pudo leer. Devuelve SOLO el JSON pedido, completo.` : encargo, {
      etiqueta: `cambio${intento ? "b" : ""}`,
      alTexto: (n) => apunta({ etapa: 1, pct: Math.round(10 + Math.min(0.97, n / (largo * 1.05)) * 82), detalle: `Reescribiendo la tarea: ${Math.round(Math.min(97, (n / (largo * 1.05)) * 100))} %` }),
    });
    if (r.modelo) modelo = nombreModelo(r.modelo);
    if (!r.ok) {
      if (ABORTA.test(r.error)) throw new Error(r.error);
      continue;
    }
    const crudo = P.extraeJson(r.texto);
    const tarea = P.validaTareaPro(crudo?.tarea, "opus", actual.id);
    if (tarea) {
      tarea.id = actual.id;
      apunta({ etapa: 2, pct: 97, detalle: "Comprobada" }, { ya: true });
      return {
        tarea,
        cambio: String(crudo.cambio ?? "").slice(0, 300),
        porque: String(crudo.porque ?? "").slice(0, 300),
        modelo: modelo || "Claude Opus",
      };
    }
  }
  throw new Error("la respuesta no era una tarea válida");
}

/* ------------------------------------------------------------------ */
/*  PRINCIPAL                                                          */
/* ------------------------------------------------------------------ */

async function principal() {
  if (!ID && !PRUEBA) {
    console.log("Uso: node scripts/tareas-ia-opus.mjs --id <id> | --prueba entrada.json");
    return sal(1);
  }

  let entrada;
  if (PRUEBA) {
    entradaPrueba = JSON.parse(fs.readFileSync(PRUEBA, "utf8"));
    entrada = entradaPrueba;
  } else {
    await limpiaViejos();
    /* Me lo quedo sólo si sigue «pedido». */
    const empezado = new Date().toISOString();
    let tomado = false;
    const doc = await cambiaDoc(clave(ID), (d) => {
      if (!d || d.estado !== "pedido") return null;
      tomado = true;
      return { ...d, estado: "en-marcha", empezadoEn: empezado, equipo: os.hostname(), etapa: 0, pct: 3, etapas: d.accion === "cambiar" ? ETAPAS_CAMBIO : ETAPAS_PROPUESTA, detalle: "El PC del club lo ha recogido" };
    });
    if (!tomado || !doc) {
      await quitaDeLaCola(ID);
      console.log(`RESUMEN: el pedido ${ID} ya no está pendiente (contestado por otra vía o caducado).`);
      return sal(0);
    }
    entrada = { ...doc.entrada, accion: doc.accion };
    ultimoEscrito = Date.now();
  }

  const inicio = Date.now();
  try {
    if (entrada.calidad !== "elaborada") {
      MODELOS_TAREA = MODELOS_RAPIDO;
      ESFUERZO_TAREA = ESFUERZO_RAPIDO;
    }
    console.log(`Modo ${entrada.calidad === "elaborada" ? "elaborado" : "rápido"}: fichas con ${MODELOS_TAREA[0]} (esfuerzo ${ESFUERZO_TAREA}).`);
    const resultado = entrada.accion === "cambiar" ? await cambiar(entrada) : await proponer(entrada);
    const segundos = Math.round((Date.now() - inicio) / 1000);
    if (PRUEBA) {
      if (SALIDA) fs.writeFileSync(SALIDA, JSON.stringify({ ...resultado, segundos }, null, 2), "utf8");
    } else {
      await escribiendo;
      pendiente = null;
      await cambiaDoc(clave(ID), (d) => (d ? { ...d, estado: "hecho", hechoEn: new Date().toISOString(), etapa: (d.etapas?.length ?? 5) - 1, pct: 100, detalle: `Hecho en ${segundos} s`, parciales: undefined, resultado: { ...resultado, motor: "opus", segundos } } : null));
      await quitaDeLaCola(ID);
    }
    const que = resultado.tareas ? `${resultado.tareas.length} tareas` : "cambio aplicado";
    console.log(`RESUMEN: ${que} con ${resultado.modelo} en ${segundos} s.`);
    sal(0);
  } catch (error) {
    const motivo = claro(error);
    if (!PRUEBA) {
      await escribiendo;
      pendiente = null;
      await cambiaDoc(clave(ID), (d) => (d ? { ...d, estado: "fallido", hechoEn: new Date().toISOString(), error: motivo, parciales: undefined } : null)).catch(() => {});
      await quitaDeLaCola(ID);
    }
    console.log(`RESUMEN: ha fallado: ${motivo}`);
    sal(1);
  }
}

principal();
