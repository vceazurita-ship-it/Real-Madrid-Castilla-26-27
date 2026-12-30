/**
 * OPTA (TruMedia ProVision) → SUPABASE (09/11/2026).
 *
 *   node scripts/opta-liga.mjs              descarga todo y lo sube
 *   node scripts/opta-liga.mjs --en-seco    descarga y deja copia en .cache/opta, sin subir
 *   node scripts/opta-liga.mjs --sesion     sólo comprueba que la sesión sigue viva
 *
 * Cómo funciona: Opta ProVision es una web (realmadrid.opta.trumediasports.com)
 * que pide sus datos con POST /dp-proxy y un SQL propio («SSQL»):
 *
 *   SELECT teamId, fullName, [Goal],[ExpG] FROM team 't' BY game LIMIT 50
 *
 * Las métricas van entre corchetes con su abreviatura; el catálogo entero
 * (≈1.570) sale de /dp-proxy-show-stats-custom. El filtro de temporada y de
 * equipo va en el `descriptor` (`f.sseas`, `f.spot`). Las consultas se hacen
 * DESDE LA PÁGINA (Runtime.evaluate) para que viajen con su cookie: no hay
 * token que guardar ni contraseña en ningún sitio.
 *
 * La sesión vive en un Chrome propio con perfil `%LOCALAPPDATA%\rmcf-opta`
 * (puerto 9335), igual que Wyscout. La primera vez el analista entra a mano en
 * esa ventana; después la sesión se guarda en el perfil.
 *
 * Los datos son de pago (licencia del club): van a Supabase, NO al repositorio,
 * que es público. Documentos:
 *
 *   opta:meta              temporada, fecha y catálogo de las métricas usadas
 *   opta:equipos           los 40 equipos de Primera RFEF, TODAS las métricas de equipo
 *   opta:partidos          cada equipo en cada partido (selección de métricas)
 *   opta:jugadores         todos los jugadores de la categoría (selección)
 *   opta:castilla          los jugadores del Castilla, TODAS las métricas de jugador
 *   opta:castilla-partidos cada jugador del Castilla en cada partido (selección)
 *   opta:remates           cada remate de la categoría (x, y, xG, xGOT, parte del cuerpo, presión…)
 *   opta:penaltis          cada penalti: lanzador, portero, pie, dónde entra (GoalmouthY/Z)
 *   opta:castilla-eventos  pases, recuperaciones, duelos… del Castilla con coordenadas
 *   opta:abp-eventos       cada saque de córner, falta y banda de la categoría
 *   opta:abp-centros       los pases dentro de la jugada de un córner o una falta (centro = q2)
 *   opta:momento           cada equipo en cada partido por tramos de 5 minutos
 *
 * Todas con la misma forma: { cols: string[], filas: (string|number|null)[][] }.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { banderasVentana, usaChrome, marcaLanzado, apuntaPestana } from "./chrome-ventana.cjs";
import { createRequire as crearRequireDatos } from "node:module";
const { createClient } = crearRequireDatos(import.meta.url)("../lib/datos/cliente.cjs"); /* con reserva: lib/datos/cliente.cjs */

const RAIZ = process.cwd();
const CACHE = path.join(RAIZ, ".cache", "opta");
const SITIO = "https://realmadrid.opta.trumediasports.com";
const PUERTO = Number(process.env.OPTA_PUERTO ?? 9335);
const PERFIL = path.join(process.env.LOCALAPPDATA ?? os.homedir(), "rmcf-opta");
const CHROME = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
].find((r) => fs.existsSync(r));

/** Castilla en Opta: «Real Madrid II». */
export const CASTILLA_OPTA = "3kibouup3gxwnnxp3vhz83af7";
const LIGA = "Primera División RFEF";

const EN_SECO = process.argv.includes("--en-seco");
const SOLO_SESION = process.argv.includes("--sesion");
/** Sólo lo de evento a evento (más rápido para probar). */
const SOLO_EVENTOS = process.argv.includes("--solo-eventos");
/**
 * Las temporadas anteriores de Primera RFEF (24/25, 25/26…): ya no cambian, así
 * que sólo se bajan con --historico (una vez, o al empezar temporada).
 * Docs: opta:hist:<2025-2026>:equipos | :jugadores | :castilla, misma forma.
 */
const HISTORICO = process.argv.includes("--historico");
/** Sólo opta:abp-centros, con el abp-eventos que ya está guardado (10/12/2026). */
const SOLO_CENTROS_ABP = process.argv.includes("--solo-centros-abp");
/** Sólo opta:abp-transiciones, con lo que ya está guardado (10/12/2026). */
const SOLO_TRANSICIONES_ABP = process.argv.includes("--solo-transiciones-abp");

/* Partido a partido (equipos): lo que se mira de un partido. */
const POR_PARTIDO = [
  "Goal", "GA", "ExpG", "ExpGAg", "ShtIncBl", "SOG", "ShotsAg", "SOGAg", "Poss%", "PPDA",
  "PsAtt", "Pass%", "Ps%InA3rd", "TouchOpBox", "Chance", "KeyPass", "Crosses", "CrossCmp",
  "LgBall", "LgBallCp", "ThrghBalls", "Recovery", "PosWonA3rd", "PosWonM3rd", "PosWonD3rd",
  "Int", "Clrnce", "AerialWon", "Aerial%", "Duel%", "Tackle%", "FoulCom", "FoulSuf", "Yellow",
  "PossLost", "PsLostD3", "PsLostM3", "PsLostA3", "ThrghBlCmp", "Disposs", "Sequences", "SeqEndInA3", "Seq9+Pass", "DirectSpeed",
  "Corners", "CrnrWon", "CrnrLost", "GoalCrnrs", "GoalDirFK", "GoalThr", "ShotDirFK",
  "ThrowIn", "ThrowInSc", "CrnrOnTgt", "CrnrOffTgt", "FKOnTgt", "FKOffTgt", "Saves",
];

/* La categoría entera (jugadores): para percentiles por puesto. */
const JUGADOR_CATEGORIA = [
  "GM", "Min", "Age", "Touches", "PsAtt", "Pass%", "Ps%InA3rd", "Chance", "KeyPass", "Ast", "xA",
  "Goal", "GoalExPn", "ExpG", "ShtIncBl", "SOG", "OnTarget%", "TouchOpBox", "TchsA3", "TchsM3", "TchsD3",
  "Crosses", "CrossCmp", "CrossOpen", "LgBall", "LgBallCp", "LongBall%", "ThrghBalls", "ThrghBlCmp",
  "1v1InBox", "Sc1v1InBox", "KPAf1v1", "Tackle%", "Duel%", "AerialWon", "Aerial%", "Arl%AH", "Arl%DH",
  "Recovery", "PosWonA3rd", "PosWonM3rd", "PosWonD3rd", "Int", "IntA3", "Clrnce", "CrossBlkd",
  "FoulCom", "FoulSuf", "Yellow", "PossLost", "PsLostA3", "PsLostM3", "PsLostD3", "Disposs",
  "Corners", "KeyPsCrn", "KeyPsFK", "AstCrnr", "AstFK", "GoalDirFK", "ShotDirFK", "CrossFK", "CrossCmpFK",
  "Saves", "SvInBox", "SvOutBox", "CrossClaim", "CrossPunch", "GAg", "ExpGAg", "GABA",
];

/* Cada jugador del Castilla en cada partido: la tendencia de la ficha. */
const JUGADOR_PARTIDO = [
  "Min", "Touches", "PsAtt", "Pass%", "Ps%InA3rd", "Chance", "KeyPass", "Ast", "xA", "Goal", "ExpG",
  "ShtIncBl", "SOG", "TouchOpBox", "Crosses", "CrossCmp", "LgBall", "LgBallCp", "1v1InBox", "Sc1v1InBox",
  "Tackle%", "Duel%", "AerialWon", "Aerial%", "Recovery", "PosWonA3rd", "Int", "Clrnce",
  "FoulCom", "FoulSuf", "PossLost", "Disposs", "Saves", "GAg",
];

/* ------------------------------------------------------------------ */
/*  CHROME                                                             */
/* ------------------------------------------------------------------ */

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function pestanas() {
  try {
    return await (await fetch(`http://127.0.0.1:${PUERTO}/json/list`)).json();
  } catch {
    return null;
  }
}

async function abreChrome() {
  if (await pestanas()) return;
  if (!CHROME) throw new Error("No encuentro Chrome en Program Files.");

  fs.mkdirSync(PERFIL, { recursive: true });
  marcaLanzado(PUERTO);
  spawn(
    CHROME,
    [
      `--remote-debugging-port=${PUERTO}`,
      `--user-data-dir=${PERFIL}`,
      "--no-first-run",
      "--no-default-browser-check",
      "--restore-last-session",
      ...banderasVentana("1500,950"),
      `${SITIO}/soccer/league-tables`,
    ],
    { stdio: "ignore", detached: true },
  ).unref();

  for (let i = 0; i < 30 && !(await pestanas()); i++) await espera(1000);
  await espera(6000);
}

/*
| EN LA NUBE (10/11/2026): sin Chrome. En GitHub Actions (o con --nube) se entra
| con OPTA_USUARIO / OPTA_CLAVE como hace el directo (probado: Opta deja entrar
| desde GitHub y no echa la sesión del Chrome del club), y las mismas
| expresiones que se mandaban a la página se ejecutan aquí con un `fetch` que
| pone la dirección de Opta y la cookie. Así todo lo demás no cambia.
*/
const EN_LA_NUBE = process.argv.includes("--nube") || (process.env.GITHUB_ACTIONS === "true" && !!process.env.OPTA_USUARIO);

async function conectaNube() {
  const usuario = process.env.OPTA_USUARIO;
  const clave = process.env.OPTA_CLAVE;
  if (!usuario || !clave) throw new Error("No encuentro OPTA_USUARIO / OPTA_CLAVE para entrar en Opta desde la nube.");

  const galletas = new Map();
  const guarda = (r) => {
    for (const c of r.headers.getSetCookie?.() ?? []) {
      const [par] = c.split(";");
      const i = par.indexOf("=");
      if (i > 0) galletas.set(par.slice(0, i).trim(), par.slice(i + 1).trim());
    }
  };
  const cabecera = () => [...galletas].map(([k, v]) => `${k}=${v}`).join("; ");

  const entra = async () => {
    galletas.clear();
    const r = await fetch(`${SITIO}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ username: usuario, password: clave, pathSite: "soccer" }),
      redirect: "manual",
    });
    guarda(r);
    if (r.status >= 400) throw new Error(`Opta rechaza la entrada desde la nube (${r.status}).`);
  };

  /* El `fetch` de la «página»: relativo a Opta, con la cookie, y si la
     sesión se cae a mitad (401/403), se vuelve a entrar una vez. */
  const fetchOpta = async (url, opciones = {}) => {
    const pide = () =>
      fetch(String(url).startsWith("http") ? url : `${SITIO}${url}`, {
        ...opciones,
        headers: { ...(opciones.headers ?? {}), Cookie: cabecera() },
        redirect: "manual",
      });
    let r = await pide();
    guarda(r);
    if (r.status === 401 || r.status === 403) {
      await entra();
      r = await pide();
      guarda(r);
    }
    return r;
  };

  await entra();

  const evalua = async (expresion) => new Function("fetch", `return (${expresion});`)(fetchOpta);

  return { evalua, cierra: () => {} };
}

/** Abre un canal CDP con la pestaña de Opta y devuelve `evalua(js)`. */
export async function conecta() {
  if (EN_LA_NUBE) return conectaNube();

  usaChrome(PUERTO); /* antes de conectar (30/12/2026) */
  await abreChrome();

  let pag = (await pestanas()).find((p) => p.type === "page" && p.url.includes("trumedia"));

  if (!pag) {
    const nueva = await fetch(`http://127.0.0.1:${PUERTO}/json/new?${SITIO}/soccer/league-tables`, { method: "PUT" });
    pag = await nueva.json();
    apuntaPestana(PUERTO, pag.id);
    await espera(8000);
  }

  const ws = new WebSocket(pag.webSocketDebuggerUrl);
  await new Promise((ok, mal) => { ws.onopen = ok; ws.onerror = mal; });

  let id = 0;
  const pend = new Map();
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
  };

  const evalua = (expresion, plazo = 480_000) =>
    new Promise((ok, mal) => {
      const i = ++id;
      const t = setTimeout(() => { pend.delete(i); mal(new Error("Opta no contesta (plazo agotado).")); }, plazo);
      pend.set(i, (m) => {
        clearTimeout(t);
        const r = m.result;
        if (r?.exceptionDetails) mal(new Error(r.exceptionDetails.exception?.description ?? "Error en la página"));
        else ok(r?.result?.value);
      });
      ws.send(JSON.stringify({ id: i, method: "Runtime.evaluate", params: { expression: expresion, awaitPromise: true, returnByValue: true } }));
    });

      /* 29/12/2026: la ventana a su sitio (pequeña, abajo a la derecha), por si Chrome ya estaba abierto. */
      {
        const mandaCdp = (method, params = {}) => new Promise((ok, mal) => { const i = ++id; const t = setTimeout(() => { pend.delete(i); mal(new Error(method)); }, 10_000); pend.set(i, (d) => { clearTimeout(t); if (d.error) mal(new Error(d.error.message)); else ok(d.result); }); ws.send(JSON.stringify({ id: i, method, params })); });
        await (await import("./chrome-ventana.cjs")).default.colocaVentana(mandaCdp);
      }

  return { evalua, cierra: () => ws.close() };
}

/* ------------------------------------------------------------------ */
/*  CONSULTAS                                                          */
/* ------------------------------------------------------------------ */

/** Lo que se ejecuta dentro de la página: una consulta SSQL con su cookie. */
const CONSULTA_EN_PAGINA = `async (statement, f, tabla) => {
  const descriptor = JSON.stringify({ namespaces: ["f", "pc"], sport: "SOCCER", siteName: "realmadrid", f,
    pc: { sgbps: "totals", ssv: "totals", strp: "standard", stc: ["total"], pcspco: [] },
    queryByGameCheck: true, restrictiveEventCheck: true });
  const r = await fetch("/dp-proxy", { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ format: "MIXED", statement, descriptor,
      entityData: { modalIdClause: "TRUE", entityClause: "TRUE", entityTable: tabla }, site: "realmadrid" }) });
  const t = await r.text();
  if (!r.ok) return { error: r.status + " " + t.slice(0, 300) };
  const j = JSON.parse(t); const d = j._data ?? j;
  return { cols: d.header.map((h) => h.columnId), filas: d.rows.map((f) => f.map((v) => Array.isArray(v) ? v[1] : v)) };
}`;

/**
 * Si una consulta devuelve justo su LIMIT, casi seguro que se ha quedado
 * corta: Opta no avisa, corta. Se dice en el registro (lo lee el vigía) para
 * subir el tope antes de que falten filas sin que nadie lo vea.
 */
function avisaTope(statement, filas) {
  const tope = Number(statement.match(/\bLIMIT\s+(\d+)\s*$/i)?.[1]);
  if (tope && filas >= tope) {
    console.log(`AVISO: ${filas} filas, justo el LIMIT ${tope}: puede faltar algo; sube el tope en opta-liga.mjs. (${statement.slice(0, 120)})`);
  }
}

export async function consulta(evalua, statement, f, tabla, plazo) {
  const r = await evalua(`(${CONSULTA_EN_PAGINA})(${JSON.stringify(statement)}, ${JSON.stringify(f)}, ${JSON.stringify(tabla)})`, plazo);
  /* En una sola línea: el vigía enseña en Ajustes la última línea del
     registro, y con la consulta en otra se veía el SQL en vez del motivo. */
  if (!r || r.error) {
    const motivo = String(r?.error ?? "sin respuesta").replace(/\s+/g, " ").slice(0, 200);
    throw new Error(`Opta rechaza la consulta: ${motivo} · ${statement.slice(0, 120)}`);
  }
  avisaTope(statement, r.filas.length);
  return r;
}

/**
 * Muchas métricas en trozos (el SSQL no traga mil columnas de golpe) y se
 * cosen por la clave de la fila (las primeras `nClave` columnas).
 */
async function porTrozos(evalua, { base, desde, sufijo, f, tabla, metricas, nClave, trozo = 90 }) {
  let cols = null;
  const filas = new Map();
  /* Columnas de métricas cosidas hasta ahora. Una fila que falte en un trozo
     (o que sólo salga en uno posterior, p. ej. si el LIMIT corta distinto) se
     rellena con null: antes sus cifras se corrían a las columnas de otra
     métrica sin que nada lo dijera. */
  let ancho = 0;

  /*
  | 07/12/2026: tres veces seguidas «Opta no contesta (plazo agotado)» en los
  | jugadores del Castilla (8 min por trozo), con la categoría entera bajando
  | en segundos: una métrica cuelga la consulta. Ahora cada trozo tiene 150 s;
  | si no contesta, se parte en dos y se reintenta; una métrica suelta que no
  | contesta se deja vacía con AVISO y el resto se baja.
  */
  const cola = [];
  for (let i = 0; i < metricas.length; i += trozo) cola.push(metricas.slice(i, i + trozo));
  const saltadas = [];
  let hechas = 0;
  while (cola.length) {
    const parte = cola.shift();
    let r;
    try {
      r = await consulta(evalua, `SELECT ${base}, ${parte.map((m) => `[${m}]`).join(",")} FROM ${desde} ${sufijo}`, f, tabla, 150_000);
    } catch (e) {
      if (!/plazo agotado/.test(String(e?.message ?? e))) throw e;
      if (parte.length > 1) {
        const mitad = Math.ceil(parte.length / 2);
        cola.unshift(parte.slice(0, mitad), parte.slice(mitad));
        console.log(`\n  (${parte.length} métricas sin respuesta en 150 s: se parten en dos)`);
      } else {
        saltadas.push(parte[0]);
        console.log(`\nAVISO: la métrica ${parte[0]} no contesta en Opta; se deja vacía.`);
      }
      continue;
    }
    hechas += parte.length;

    /* La consulta de jugadores añade una columna de rango delante. */
    const salto = r.cols[0] == null ? 1 : 0;
    const rcols = r.cols.slice(salto);

    if (!cols) cols = rcols.slice(0, nClave);
    cols.push(...rcols.slice(nClave));

    for (const fila of r.filas) {
      const v = fila.slice(salto);
      const clave = v.slice(0, nClave).join("|");
      if (!filas.has(clave)) filas.set(clave, [...v.slice(0, nClave), ...Array(ancho).fill(null)]);
      const suya = filas.get(clave);
      /* Repetida en el mismo trozo: vale la primera. */
      if (suya.length === nClave + ancho) suya.push(...v.slice(nClave));
    }
    ancho += rcols.length - nClave;
    for (const suya of filas.values()) while (suya.length < nClave + ancho) suya.push(null);

    process.stdout.write(`  ${hechas}/${metricas.length} métricas\r`);
  }

  if (saltadas.length && cols) {
    cols.push(...saltadas);
    for (const suya of filas.values()) suya.push(...saltadas.map(() => null));
  }
  if (!cols) throw new Error("Opta no contesta (plazo agotado) en ninguna métrica.");
  process.stdout.write("\n");
  return { cols, filas: [...filas.values()] };
}

/* ------------------------------------------------------------------ */
/*  SUPABASE                                                           */
/* ------------------------------------------------------------------ */

function leeEnv() {
  const env = {};
  if (fs.existsSync(".env.local")) {
    for (const linea of fs.readFileSync(".env.local", "utf8").split("\r").join("").split("\n")) {
      const m = linea.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m) env[m[1]] = m[2].trim();
    }
  }
  for (const k of ["NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]) if (process.env[k]) env[k] = process.env[k];
  if (!env.NEXT_PUBLIC_SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) throw new Error("Faltan NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY.");
  return env;
}

export async function subeDocs(docs) {
  const env = leeEnv();
  const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  const ahora = new Date().toISOString();

  for (const [key, data] of Object.entries(docs)) {
    const { error } = await sb.from("app_documents").upsert({ key, kind: "opta", data, updated_at: ahora }, { onConflict: "key" });
    if (error) throw new Error(`Supabase (${key}): ${error.message}`);
    console.log(`Subido ${key}${data.filas ? ` (${data.filas.length} filas)` : ""}`);
  }
}

/* ------------------------------------------------------------------ */
/*  PRINCIPAL                                                          */
/* ------------------------------------------------------------------ */

/*
| LOS PASES DE LA JUGADA DE CADA SAQUE (10/12/2026, el analista: «que el
| informe de ABP diferencie entre jugar en corto las faltas o los córners para
| terminar centrando o jugar en corto y finalizar (o lo que suceda) sin
| centro al área; es MUY IMPORTANTE tenerlo en cuenta en todo el análisis»).
| abp-eventos sólo trae el primer pase del saque. Aquí, CADA pase de la misma
| secuencia que un córner o una falta, con `centro` = lo marca Opta como
| centro (q2). No basta con q2: cotejado con castilla-eventos, Opta deja sin
| marcar muchos balones al área desde la banda tras un corto (Pol Fortuny
| desde x93 y91 a los 2 s). lib/abp-informe/calcula.ts decide qué es centro.
| Una consulta por partido (las secuencias van por partido); los partidos ya
| guardados no se vuelven a pedir (`partidos` del documento).
*/
async function centrosAbp(ev, abp) {
  const c = (n) => abp?.cols?.indexOf(n) ?? -1;
  const [iP, iS, iA] = [c("partido"), c("secuencia"), c("abp")];
  const [iParte, iSeg] = [c("parte"), c("segundo")];
  const porPartido = new Map();
  /* Cuándo empieza cada jugada con saque (partido|secuencia → parte y segundos de sus saques). */
  const saquesDe = new Map();
  for (const f of abp?.filas ?? []) {
    if (f[iA] === "banda" || f[iS] == null) continue;
    const p = String(f[iP]);
    if (!porPartido.has(p)) porPartido.set(p, new Set());
    porPartido.get(p).add(Number(f[iS]));
    const k = `${p}|${f[iS]}`;
    if (!saquesDe.has(k)) saquesDe.set(k, []);
    saquesDe.get(k).push([Number(f[iParte]), Number(f[iSeg])]);
  }
  /*
  | Sólo lo que decide si hubo centro (el documento lo baja la pantalla): el
  | pase marcado como centro o que acaba en el área, en los 30 s tras un saque
  | de su jugada. Medido el 10/12/2026: de 36.061 pases quedan unos pocos miles.
  */
  const enArea = (x, y) => x >= 83 && y >= 21.1 && y <= 78.9;
  const sirve = (fila) =>
    (fila[10] === 1 || enArea(Number(fila[7]), Number(fila[8]))) &&
    (saquesDe.get(`${fila[0]}|${fila[1]}`) ?? []).some(([parte, seg]) => parte === Number(fila[2]) && Number(fila[3]) >= seg && Number(fila[3]) - seg <= 30);
  if (!porPartido.size) throw new Error("sin opta:abp-eventos no se sabe qué secuencias son de un córner o una falta");
  const COLS = ["partido", "secuencia", "parte", "segundo", "lanzador", "EventX|EVENT", "EventY|EVENT", "PassEndX|EVENT", "PassEndY|EVENT", "PsCompleted|EVENT", "centro"];
  /* Lo ya guardado: esos partidos no cambian. */
  let previo = null;
  try {
    const { leeDoc } = await import("./docs-base.mjs");
    previo = await leeDoc("opta:abp-centros");
  } catch {
    previo = null;
  }
  const hechos = new Set(previo?.cols?.join("|") === COLS.join("|") ? (previo.partidos ?? []) : []);
  const filas = hechos.size ? previo.filas.filter((f) => hechos.has(String(f[0])) && porPartido.has(String(f[0])) && sirve(f)) : [];
  const campos = "event.sequenceId AS secuencia, lookup(event.passer,fullName) AS lanzador, [EventX|EVENT],[EventY|EVENT],[PassEndX|EVENT],[PassEndY|EVENT],[PsCompleted|EVENT], event.q2 AS centro";
  const nuevos = [...porPartido.keys()].filter((p) => !hechos.has(p));
  let k = 0;
  for (const p of nuevos) {
    const seqs = [...porPartido.get(p)].sort((a, b) => a - b).join(",");
    const r = await ev(campos, `game.gameId = '${p.replace(/[^a-z0-9]/gi, "")}' AND event.playType = 'PASS' AND event.sequenceId IN (${seqs})`, 8000);
    const ix = COLS.map((n) => r.cols.indexOf(n));
    const vistos = new Set();
    for (const f of r.filas) {
      const fila = ix.map((i) => (i >= 0 ? f[i] : null));
      const id = `${fila[2]}|${fila[3]}|${fila[5]}|${fila[6]}|${fila[7]}|${fila[8]}`;
      if (vistos.has(id)) continue;
      vistos.add(id);
      fila[10] = fila[10] === true || fila[10] === 1 || fila[10] === "1" || fila[10] === "true" || fila[10] === "Yes" ? 1 : 0;
      if (sirve(fila)) filas.push(fila);
    }
    hechos.add(p);
    process.stdout.write(`  ${++k}/${nuevos.length} partidos nuevos · ${filas.length} pases\r`);
  }
  if (nuevos.length) process.stdout.write("\n");
  console.log(`  centros y pases al área en la jugada de un córner o una falta: ${filas.length} (${nuevos.length} partidos nuevos, ${porPartido.size - nuevos.length} ya guardados)`);
  return { cols: COLS, filas, partidos: [...hechos].filter((p) => porPartido.has(p)) };
}

/*
| LA TRANSICIÓN DEL RIVAL TRAS CADA SAQUE (10/12/2026, el analista: «en el
| informe de ABP quiero un gráfico comparativo de la transición rival que han
| recibido y de qué tipos»). Hasta hoy sólo se sabía si el rival remataba en
| los 25 s siguientes. Aquí, partido a partido y con el evento a evento entero
| (medio segundo por partido), qué pasa tras cada córner y cada falta de campo
| rival: si el rival gana el balón EN JUEGO antes de que se pare (fuera, falta,
| fuera de juego, gol) y en 25 s, cómo lo gana y hasta dónde llega.
|   origen  portero = lo atrapa o lo para su portero (Pickup, Claim, Save, Smother);
|           despeje = lo despeja él y gana el rechace;
|           robo    = nos lo quita después (intercepción, entrada, pase perdido).
|   desdeX / maxX: dónde lo gana y hasta dónde llega su jugada (en su sentido de ataque).
|   inicio / fin: los segundos de su jugada; el informe le cuelga sus remates.
| El equipo de cada jugada sale de sus jugadores (opta:jugadores): el teamId de
| la fila no sirve (cada evento viene dos veces) y la posesión de Opta no cambia
| siempre de equipo. Cotejado el 10/12/2026 en 30 partidos: los 5 goles que
| salen son los 5 que Opta marca «Fastbreak/Counter».
| Sólo se guarda el saque tras el que el rival gana el balón en juego; los
| partidos medidos van en `partidos` (y no se vuelven a pedir).
*/
const PORTERO_EV = new Set(["Save", "Pickup", "Smother", "Claim", "KeeperPickup", "KeeperSweeper"]);
const PARA_JUEGO = new Set(["Out", "FreeKick", "Corner", "OffsidePass", "OffsideProvoked", "Goal", "PenaltyFaced", "End"]);
const DISPARO_EV = new Set(["Miss", "AttemptSaved", "Post", "Goal"]);
const MARCA_EV = new Set(["Sequence", "Possession"]);

async function transicionesAbp(ev, abp, remates, tablasJugadores) {
  const equipoDe = new Map();
  for (const t of tablasJugadores) {
    const a = t?.cols?.indexOf("playerId") ?? -1;
    const b = t?.cols?.indexOf("teamId") ?? -1;
    if (a < 0 || b < 0) continue;
    for (const f of t.filas) if (f[a] && f[b]) equipoDe.set(String(f[a]), String(f[b]));
  }
  if (!equipoDe.size) throw new Error("sin opta:jugadores no se sabe de qué equipo es cada jugada");
  const c = (n) => abp?.cols?.indexOf(n) ?? -1;
  const [iP, iA, iT, iParte, iSeg, iX, iY] = [c("partido"), c("abp"), c("teamId"), c("parte"), c("segundo"), c("EventX|EVENT"), c("EventY|EVENT")];
  /* Los saques de cada partido: córners y faltas de campo rival (y los tiros directos de falta). */
  const porPartido = new Map();
  const unEquipo = new Map();
  const pon = (p, s) => {
    if (!porPartido.has(p)) porPartido.set(p, new Map());
    porPartido.get(p).set(`${s.parte}|${s.segundo}`, s);
  };
  for (const f of abp?.filas ?? []) {
    const p = String(f[iP]);
    if (f[iT]) unEquipo.set(p, String(f[iT]));
    if (f[iA] === "banda" || (f[iA] === "falta" && Number(f[iX]) < 50)) continue;
    pon(p, { parte: Number(f[iParte]), segundo: Number(f[iSeg]), x: Number(f[iX]), y: Number(f[iY]), tiro: false });
  }
  const r = (n) => remates?.cols?.indexOf(n) ?? -1;
  for (const f of remates?.filas ?? []) {
    if (f[r("ShotPlayStyle|EVENT")] !== "Direct Free Kick") continue;
    pon(String(f[r("partido")]), { parte: Number(f[r("parte")]), segundo: Number(f[r("segundo")]), x: Number(f[r("EventX|EVENT")]), y: Number(f[r("EventY|EVENT")]), tiro: true });
  }
  if (!porPartido.size) throw new Error("sin opta:abp-eventos no se sabe dónde hay un córner o una falta");

  const COLS = ["partido", "parte", "segundo", "x", "y", "inicio", "fin", "origen", "desdeX", "maxX", "area"];
  let previo = null;
  try {
    const { leeDoc } = await import("./docs-base.mjs");
    previo = await leeDoc("opta:abp-transiciones");
  } catch {
    previo = null;
  }
  const hechos = new Set(previo?.cols?.join("|") === COLS.join("|") ? (previo.partidos ?? []) : []);
  const filas = hechos.size ? previo.filas.filter((f) => hechos.has(String(f[0])) && porPartido.has(String(f[0]))) : [];
  const nuevos = [...porPartido.keys()].filter((p) => !hechos.has(p) && unEquipo.has(p));
  const campos = "event.sequenceId AS secuencia, event.toucherPlayerId AS jugadorId, [EventX|EVENT],[EventY|EVENT],[PassEndX|EVENT],[PassEndY|EVENT],[PsCompleted|EVENT], event.q5 AS fk, event.q6 AS ck, event.q107 AS th, event.q124 AS gk";
  const si = (v) => v === true || v === "true" || v === 1 || v === "1";
  let k = 0;
  let sinCasar = 0;
  for (const p of nuevos) {
    const id = p.replace(/[^a-z0-9]/gi, "");
    /* Con un solo equipo del partido, cada evento viene una vez. */
    /* Un 502 suelto de Opta no tira la descarga: tres intentos. */
    let t = null;
    for (let intento = 1; !t; intento++) {
      try {
        t = await ev(campos, `game.gameId = '${id}' AND team.teamId = '${unEquipo.get(p).replace(/[^a-z0-9]/gi, "")}'`, 8000);
      } catch (e) {
        if (intento >= 3) throw e;
        await espera(5000 * intento);
      }
    }
    const g = (n) => t.cols.indexOf(n);
    const evs = t.filas.map((f) => ({
      parte: Number(f[g("parte")]),
      seg: Number(f[g("segundo")]),
      tipo: String(f[g("tipo")] ?? ""),
      seq: f[g("secuencia")] === "" || f[g("secuencia")] == null ? null : Number(f[g("secuencia")]),
      jug: f[g("jugadorId")] ? String(f[g("jugadorId")]) : "",
      x: Number(f[g("EventX|EVENT")]) || 0,
      y: Number(f[g("EventY|EVENT")]) || 0,
      fx: Number(f[g("PassEndX|EVENT")]) || 0,
      fy: Number(f[g("PassEndY|EVENT")]) || 0,
      ok: f[g("PsCompleted|EVENT")] === "Yes",
      reanuda: ["fk", "ck", "th", "gk"].some((n) => si(f[g(n)])),
      team: null,
    }));
    /* El equipo de cada jugada (secuencia): el de la mayoría de sus jugadores. */
    const votos = new Map();
    for (const e of evs) {
      if (e.seq == null || !e.jug || !equipoDe.has(e.jug)) continue;
      const m = votos.get(e.seq) ?? new Map();
      const eq = equipoDe.get(e.jug);
      m.set(eq, (m.get(eq) ?? 0) + 1);
      votos.set(e.seq, m);
    }
    const deSeq = new Map([...votos].map(([s, m]) => [s, [...m].sort((a, b) => b[1] - a[1])[0][0]]));
    for (const e of evs) e.team = e.seq != null ? (deSeq.get(e.seq) ?? null) : e.jug ? (equipoDe.get(e.jug) ?? null) : null;

    for (const s of porPartido.get(p).values()) {
      const i0 = evs.findIndex((e) => e.parte === s.parte && e.seg === s.segundo && (s.tiro ? DISPARO_EV.has(e.tipo) : e.reanuda) && Math.abs(e.x - s.x) < 0.6 && Math.abs(e.y - s.y) < 0.6);
      const A = i0 >= 0 ? evs[i0].team : null;
      if (!A) { sinCasar++; continue; }
      let ultimoA = i0;
      let inicio = -1;
      for (let i = i0 + 1; i < evs.length; i++) {
        const e = evs[i];
        if (e.parte !== s.parte || e.seg - s.segundo > 25 || PARA_JUEGO.has(e.tipo) || e.reanuda) break;
        if (MARCA_EV.has(e.tipo)) continue;
        if (e.seq != null && e.team === A) ultimoA = i;
        if (e.seq != null && e.team && e.team !== A) { inicio = i; break; }
      }
      if (inicio < 0) continue;
      const B = evs[inicio].team;
      const antes = evs.slice(ultimoA + 1, inicio + 1).filter((e) => e.team === B);
      const origen = antes.some((e) => PORTERO_EV.has(e.tipo)) ? "portero" : antes.some((e) => e.tipo === "Clearance" || e.tipo === "Punch") ? "despeje" : "robo";
      const seqB = evs[inicio].seq;
      let maxX = 0;
      let area = 0;
      let fin = evs[inicio].seg;
      for (let i = inicio; i < evs.length; i++) {
        const e = evs[i];
        if (e.parte !== s.parte || e.seg - evs[inicio].seg > 30) break;
        if (e.seq !== seqB) { if (e.seq != null && !MARCA_EV.has(e.tipo)) break; continue; }
        if (MARCA_EV.has(e.tipo)) continue;
        fin = e.seg;
        maxX = Math.max(maxX, e.x, e.ok ? e.fx : 0);
        if ((e.x >= 83 && e.y >= 21.1 && e.y <= 78.9) || (e.ok && e.fx >= 83 && e.fy >= 21.1 && e.fy <= 78.9)) area = 1;
      }
      filas.push([p, s.parte, s.segundo, s.x, s.y, evs[inicio].seg, fin, origen, Math.round(evs[inicio].x), Math.round(maxX), area]);
    }
    hechos.add(p);
    process.stdout.write(`  ${++k}/${nuevos.length} partidos nuevos · ${filas.length} recuperaciones del rival\r`);
  }
  if (nuevos.length) process.stdout.write("\n");
  console.log(`  transición del rival tras córner o falta: ${filas.length} recuperaciones en juego (${nuevos.length} partidos nuevos, ${porPartido.size - nuevos.length} ya guardados${sinCasar ? `, ${sinCasar} saques sin casar` : ""})`);
  return { cols: COLS, filas, partidos: [...hechos].filter((p) => porPartido.has(p)) };
}

export async function sesionViva(evalua) {
  return evalua(`fetch("/useraccount").then((r) => r.ok && r.headers.get("content-type")?.includes("json"))`);
}

async function principal() {
  const { evalua, cierra } = await conecta();

  if (!(await sesionViva(evalua))) {
    throw new Error(EN_LA_NUBE ? "Opta no deja entrar desde la nube: revisa OPTA_USUARIO / OPTA_CLAVE en los secretos de GitHub." : "La sesión de Opta ha caducado: entra a mano en la ventana de Opta (perfil rmcf-opta) y vuelve a lanzarlo.");
  }
  console.log("Sesión de Opta: viva.");
  if (SOLO_SESION) { cierra(); return; }

  /* Temporada: la más reciente de Primera RFEF. */
  const temporadas = await evalua(`fetch("/dp/descriptor/query?name=queryFindSeasons&isOpponent=false&reportType=summary&site=realmadrid").then((r) => r.json()).then((j) => j._data.rows)`);
  const todasRfef = temporadas.filter((t) => t[3] === LIGA).sort((a, b) => String(b[5]).localeCompare(String(a[5])));
  const rfef = todasRfef[0];
  if (!rfef) throw new Error(`No encuentro ${LIGA} en Opta.`);
  const S = { sseas: [rfef[0]] };
  console.log(`Temporada: ${rfef[1]} (último partido ${rfef[2]})`);

  /* Catálogo. */
  const catalogo = await evalua(`fetch("/dp-proxy-show-stats-custom?showTransforms=false&showEquations=true").then((r) => r.json()).then((j) => j.stats.filter((s) => s.abbrev).map((s) => ({ a: s.abbrev, n: s.name, c: s.context ?? [], f: s.format, d: s.desc ?? "", t: !!s.equations?.team, p: !!s.equations?.player })))`);
  const deEquipo = catalogo.filter((s) => s.t).map((s) => s.a);
  const deJugador = catalogo.filter((s) => s.p).map((s) => s.a);
  const existe = new Set(catalogo.map((s) => s.a));
  const solo = (lista) => lista.filter((a) => existe.has(a));
  console.log(`Catálogo: ${catalogo.length} métricas (${deEquipo.length} de equipo, ${deJugador.length} de jugador).`);

  const docs = {};

  if (HISTORICO) {
    for (const t of todasRfef.slice(1)) {
      const clave = `opta:hist:${String(t[5]).replace("/", "-")}`;
      const SH = { sseas: [t[0]] };
      console.log(`Histórico ${t[1]}: equipos…`);
      docs[`${clave}:equipos`] = await porTrozos(evalua, { base: "teamId, fullName as equipo, optaTeamId", desde: "team 't'", sufijo: "LIMIT 100", f: SH, tabla: "team t", metricas: deEquipo, nClave: 3 });
      console.log(`Histórico ${t[1]}: jugadores…`);
      docs[`${clave}:jugadores`] = await porTrozos(evalua, { base: "playerId, fullName as jugador, newest(team.game.teamId) as teamId, newest(team.game.fullName) as equipo, mode(game.gameDetailedPosition) as puesto", desde: "player 'p'", sufijo: "WHERE (game.player) RANK order ORDER BY [Min] DESC LIMIT 3000", f: SH, tabla: "player p", metricas: solo(JUGADOR_CATEGORIA), nClave: 5 });
    }
    docs["opta:temporadas"] = { temporadas: todasRfef.map((t) => ({ id: t[0], nombre: t[1], clave: String(t[5]).replace("/", "-"), actual: t === rfef })) };
  }

  if (!SOLO_EVENTOS && !HISTORICO && !SOLO_CENTROS_ABP && !SOLO_TRANSICIONES_ABP) {
  console.log("Equipos (todas las métricas)…");
  docs["opta:equipos"] = await porTrozos(evalua, {
    base: "teamId, fullName as equipo, optaTeamId", desde: "team 't'", sufijo: "LIMIT 100",
    f: S, tabla: "team t", metricas: deEquipo, nClave: 3,
  });

  console.log("Partido a partido (equipos)…");
  docs["opta:partidos"] = await porTrozos(evalua, {
    base: "game.gameId as partido, game.gameDate as fecha, teamId, fullName as equipo", desde: "team 't'", sufijo: "BY game LIMIT 3000",
    f: S, tabla: "team t", metricas: solo(POR_PARTIDO), nClave: 4,
  });

  const basePlayer = "playerId, fullName as jugador, newest(team.game.teamId) as teamId, newest(team.game.fullName) as equipo, mode(game.gameDetailedPosition) as puesto";
  const sufPlayer = "WHERE (game.player) RANK order ORDER BY [Min] DESC LIMIT 3000";

  console.log("Jugadores de la categoría…");
  docs["opta:jugadores"] = await porTrozos(evalua, {
    base: basePlayer, desde: "player 'p'", sufijo: sufPlayer, f: S, tabla: "player p", metricas: solo(JUGADOR_CATEGORIA), nClave: 5,
  });

  const SC = { ...S, spot: [CASTILLA_OPTA] };

  console.log("Castilla (todas las métricas de jugador)…");
  docs["opta:castilla"] = await porTrozos(evalua, {
    base: basePlayer, desde: "player 'p'", sufijo: sufPlayer, f: SC, tabla: "player p", metricas: deJugador, nClave: 5,
  });

  console.log("Castilla partido a partido…");
  docs["opta:castilla-partidos"] = await porTrozos(evalua, {
    base: "game.gameId as partido, game.gameDate as fecha, playerId, fullName as jugador, opponent.game.fullName as rival",
    desde: "player 'p'", sufijo: "BY game LIMIT 3000", f: SC, tabla: "player p", metricas: solo(JUGADOR_PARTIDO), nClave: 5,
  });

  /* Toda la categoría jugador × partido, ligero: si empezó (GS), minutos y lo
     de gol. Para «desde el banquillo» (titular / suplente) y el reparto de goles. */
  console.log("Jugadores de la categoría partido a partido…");
  docs["opta:jugadores-partidos"] = await porTrozos(evalua, {
    base: "game.gameId as partido, playerId, fullName as jugador, newest(team.game.teamId) as teamId",
    desde: "player 'p'", sufijo: "BY game LIMIT 60000", f: S, tabla: "player p",
    metricas: solo(["Min", "GS", "Goal", "ShtIncBl", "SOG", "ExpG", "Ast", "xA", "Chance", "TouchOpBox"]), nClave: 4,
  });

  }

  /*
  | EVENTO A EVENTO (09/11/2026): `FROM team BY event`. En el WHERE no valen
  | las métricas de evento ([x|EVENT]); se filtra con los «q» de Opta, como
  | hacen los filtros de la web: q9 = penalti; playType = tipo de jugada.
  | Coordenadas Opta: x 0-100 hacia la portería rival, y 0-100 de derecha a
  | izquierda; GoalmouthY/Z = por dónde cruza la línea (Y 45,2-54,8 = entre
  | palos; Z < 38 = bajo el larguero).
  */
  if (HISTORICO) {
    cierra();
    fs.mkdirSync(CACHE, { recursive: true });
    for (const [k, v] of Object.entries(docs)) fs.writeFileSync(path.join(CACHE, `${k.replaceAll(":", "-")}.json`), JSON.stringify(v));
    if (EN_SECO) { console.log("En seco: no se sube nada."); return; }
    await subeDocs(docs);
    return;
  }

  const ev = (campos, donde, limite = 30000) =>
    consulta(
      evalua,
      `SELECT game.gameId as partido, format("date","yyyy-MM-dd",game.gameDate) as fecha, teamId, newest(team.game.fullName) AS equipo, opponent.game.fullName as rival, event.period as parte, event.gameClock as segundo, event.playType as tipo, ${campos} FROM team BY event WHERE ${donde} ORDER BY game.gameDate DEFAULT, event.gameEventIndex DEFAULT LIMIT ${limite}`,
      S,
      "team t",
    );
  const TIROS = "event.playType IN ('GOAL','PENALTYGOAL','ATTEMPTSAVED','MISS','POST')";

  if (SOLO_CENTROS_ABP) {
    const { leeDoc } = await import("./docs-base.mjs");
    const sueltos = { "opta:abp-centros": await centrosAbp(ev, await leeDoc("opta:abp-eventos")) };
    cierra();
    if (EN_SECO) { console.log("En seco: no se sube nada."); return; }
    await subeDocs(sueltos);
    return;
  }

  if (SOLO_TRANSICIONES_ABP) {
    const { leeDoc } = await import("./docs-base.mjs");
    const [abpG, remG, jugG, jpG] = await Promise.all(["opta:abp-eventos", "opta:remates", "opta:jugadores", "opta:jugadores-partidos"].map((k) => leeDoc(k)));
    const sueltos = { "opta:abp-transiciones": await transicionesAbp(ev, abpG, remG, [jugG, jpG]) };
    cierra();
    fs.mkdirSync(CACHE, { recursive: true });
    fs.writeFileSync(path.join(CACHE, "opta-abp-transiciones.json"), JSON.stringify(sueltos["opta:abp-transiciones"]));
    if (EN_SECO) { console.log("En seco: no se sube nada."); return; }
    await subeDocs(sueltos);
    return;
  }

  console.log("Remates de la categoría (evento a evento)…");
  docs["opta:remates"] = await ev(
    "event.sequenceId AS secuencia, lookup(event.shooter,fullName) AS tirador, event.shooterPlayerId AS tiradorId, lookup(event.assister,fullName) AS asistente, [EventX|EVENT],[EventY|EVENT],[xG|EVENT],[xGOT|EVENT],[ShotBodyPart|EVENT],[ShotPlayStyle|EVENT],[Pressure|EVENT],[PlyrsBtwn|EVENT],[GoalmouthY|EVENT],[GoalmouthZ|EVENT],[MatchState|EVENT]",
    TIROS,
  );

  console.log("Penaltis de la categoría…");
  docs["opta:penaltis"] = await ev(
    "lookup(event.shooter,fullName) AS tirador, event.shooterPlayerId AS tiradorId, lookup(event.goalie,fullName) AS portero, event.goaliePlayerId AS porteroId, [ShotBodyPart|EVENT],[GoalmouthY|EVENT],[GoalmouthZ|EVENT],[xGOT|EVENT],[GKx|EVENT],[GKy|EVENT],[MatchState|EVENT]",
    `event.q9 AND ${TIROS}`,
    2000,
  );

  console.log("Castilla evento a evento (pases, recuperaciones, duelos…)…");
  /*
  | 07/12/2026: de una sola consulta (LIMIT 60000) a una por partido. Con 15
  | partidos ya no contestaba en 8 minutos y la descarga entera fallaba cuatro
  | veces seguidas («Opta no contesta (plazo agotado)» en esta etapa). Si no
  | hay lista de partidos, la consulta de siempre.
  */
  const camposCas = "event.sequenceId AS secuencia, event.possessionNumInPeriod AS posesion, lookup(event.toucher,fullName) AS jugador, event.toucherPlayerId AS jugadorId, lookup(event.receiver,fullName) AS receptor, [EventX|EVENT],[EventY|EVENT],[PassEndX|EVENT],[PassEndY|EVENT],[PsCompleted|EVENT],[Chance|EVENT],[xA|EVENT],[xPVAdded|EVENT],[MatchState|EVENT]";
  const dondeCas = `team.teamId = '${CASTILLA_OPTA}' AND event.playType IN ('PASS','BALLRECOVERY','INTERCEPTION','TACKLE','ATTEMPTEDTACKLE','DISPOSSESSED','TAKEON','AERIAL','CLEARANCE','CHALLENGE','BLOCKEDPASS','OFFSIDEPASS','FOUL','ERROR')`;
  const tp = docs["opta:partidos"];
  const iP = tp?.cols?.indexOf("partido") ?? -1;
  const iT = tp?.cols?.indexOf("teamId") ?? -1;
  const nuestros = iP >= 0 && iT >= 0 ? [...new Set(tp.filas.filter((f) => f[iT] === CASTILLA_OPTA).map((f) => String(f[iP])))] : [];
  if (nuestros.length) {
    let cas = null;
    for (const [k, id] of nuestros.entries()) {
      const r = await ev(camposCas, `${dondeCas} AND game.gameId = '${id}'`, 12000);
      cas = cas ? { cols: cas.cols, filas: cas.filas.concat(r.filas) } : r;
      process.stdout.write(`  ${k + 1}/${nuestros.length} partidos · ${cas.filas.length} eventos\r`);
    }
    process.stdout.write("\n");
    docs["opta:castilla-eventos"] = cas;
  } else {
    docs["opta:castilla-eventos"] = await ev(camposCas, dondeCas, 60000);
  }

  /* Balón parado de TODA la categoría: cada saque (córner q6, falta q5, banda q107) con
     dónde sale y dónde cae; con `secuencia` se ata al remate que provoca (opta:remates). */
  console.log("Balón parado de la categoría (cada saque)…");
  /* Una consulta por tipo de saque: las 36.000 de golpe pasan del plazo. */
  const abpCampos = "event.sequenceId AS secuencia, lookup(event.passer,fullName) AS lanzador, lookup(event.receiver,fullName) AS receptor, [EventX|EVENT],[EventY|EVENT],[PassEndX|EVENT],[PassEndY|EVENT],[PsCompleted|EVENT],[CornerType|EVENT],[MatchState|EVENT]";
  let abp = null;
  /* 07/12/2026: falta y banda, además, por parte (la de banda, con 23.000 saques de golpe, ya no contestaba en 8 minutos). */
  for (const [nombre, q] of [["corner", "event.q6"], ["falta", "event.q5"], ["banda", "event.q107"]]) {
    const partes = nombre === "corner" ? [""] : [" AND event.period = 1", " AND event.period = 2"];
    let n = 0;
    for (const extra of partes) {
      const r = await ev(`'${nombre}' AS abp, ${abpCampos}`, `${q} AND event.playType = 'PASS'${extra}`, 60000);
      abp = abp ? { cols: abp.cols, filas: abp.filas.concat(r.filas) } : r;
      n += r.filas.length;
    }
    console.log(`  ${nombre}: ${n}`);
  }
  docs["opta:abp-eventos"] = abp;
  docs["opta:abp-centros"] = await centrosAbp(ev, abp);
  /* Sin opta:jugadores (--solo-eventos), los guardados. */
  let tablasJug = [docs["opta:jugadores"], docs["opta:jugadores-partidos"]].filter(Boolean);
  if (!tablasJug.length) {
    const { leeDoc } = await import("./docs-base.mjs");
    tablasJug = (await Promise.all(["opta:jugadores", "opta:jugadores-partidos"].map((k) => leeDoc(k)))).filter(Boolean);
  }
  docs["opta:abp-transiciones"] = await transicionesAbp(ev, abp, docs["opta:remates"], tablasJug);

  /* Dónde toca el balón cada jugador de la categoría, en rejilla 12 × 8 (26/12/2026, PDF del once rival). Si falla, lo demás sigue. */
  console.log("Mapas de toques de cada jugador…");
  try {
    const { mapasJugador } = await import("./opta-mapas-jugador.mjs");
    docs["opta:mapas-jugador"] = await mapasJugador((sql, f, tabla) => consulta(evalua, sql, f, tabla, 150_000), rfef[0]);
  } catch (e) {
    console.log(`AVISO: mapas de toques sin bajar: ${String(e?.message ?? e).slice(0, 160)}`);
  }

  /* Momentum: cada equipo en cada partido por tramos de 5 minutos (tramo = minuto ÷ 5). */
  console.log("Momentum de cada partido (tramos de 5 minutos)…");
  docs["opta:momento"] = await consulta(
    evalua,
    "SELECT game.gameId as partido, teamId, newest(team.game.fullName) AS equipo, event.period as parte, floor(event.gameClock / 300) as tramo, [ExpG],[ShtIncBl],[TouchOpBox],[TchsA3],[PsAtt],[Poss%],[Recovery],[PosWonA3rd],[PossLost] FROM team BY event GROUP BY game.gameId, teamId, event.period, floor(event.gameClock / 300) LIMIT 60000",
    S,
    "team t",
  );

  const usadas = new Set(Object.values(docs).flatMap((d) => d.cols));
  docs["opta:meta"] = {
    actualizado: new Date().toISOString(),
    temporada: { id: rfef[0], nombre: rfef[1], ultimoPartido: rfef[2] },
    castilla: CASTILLA_OPTA,
    catalogo: catalogo.filter((s) => usadas.has(s.a)).map(({ a, n, c, f, d }) => ({ a, n, c, f, d })),
  };

  cierra();

  fs.mkdirSync(CACHE, { recursive: true });
  for (const [k, v] of Object.entries(docs)) fs.writeFileSync(path.join(CACHE, `${k.replaceAll(":", "-")}.json`), JSON.stringify(v));
  console.log(`Copia local en ${CACHE}`);

  if (EN_SECO) { console.log("En seco: no se sube nada."); return; }
  if (SOLO_EVENTOS) for (const k of Object.keys(docs)) if (!/remates|penaltis|eventos|centros|transiciones|momento|mapas/.test(k)) delete docs[k];
  await subeDocs(docs);
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, "/")}` || process.argv[1]?.endsWith("opta-liga.mjs")) {
  principal().then(() => process.exit(0)).catch((e) => { console.error(String(e?.message ?? e)); process.exit(1); });
}
