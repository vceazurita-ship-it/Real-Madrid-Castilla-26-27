/**
 * OPTA EN DIRECTO, SIN EL ORDENADOR DEL CLUB (09/11/2026).
 *
 * Corre en GitHub Actions (`.github/workflows/opta-directo.yml`), que se lanza
 * desde Ajustes (/api/opta/directo) o a mano en la pestaña Actions. Entra en
 * Opta ProVision con usuario y contraseña de los SECRETOS de GitHub
 * (OPTA_USUARIO, OPTA_CLAVE: nunca en el código; el repositorio es público) y,
 * cada `INTERVALO_S` segundos durante `DURACION_MIN`, pide las cifras de cada
 * partido de Primera RFEF del día y las deja en Supabase:
 *
 *   opta:directo              índice: los partidos del día y cuándo se miró
 *   opta:directo:<partido>    { partido, fecha, estado, actualizado, equipos: {cols, filas} }
 *
 * PARTIDO (opcional) limita a un partido (id de Opta); si no, la jornada del día.
 * Con PARTIDO vale también un partido ya jugado (el repaso del día después):
 * se lee una vez y se acaba.
 *
 * Desde el 14/11/2026 cada partido lleva además, para los mapas de la
 * pantalla (calor, red de pases, remates, robos y pérdidas, ficha de cada
 * jugador):
 *
 *   eventos    { cols, filas } evento a evento, sin la fila repetida que da
 *              Opta (sale una por equipo), con el equipo del que lo hace
 *   jugadores  { cols, filas } cada jugador: minutos, titular, dorsal, puesto
 *              y sus cifras del partido
 *
 * --chrome: en vez de entrar con usuario y contraseña, pregunta desde el
 * Chrome de Opta del ordenador del club (perfil rmcf-opta, puerto 9335), como
 * opta-liga.mjs. Para probar y para el repaso sin GitHub.
 *
 * Los registros de Actions de un repo público se ven: aquí sólo se escriben
 * recuentos, nunca cifras ni credenciales.
 *
 * Lo que no se sabe todavía (comprobar en el primer directo): si Opta publica
 * en ProVision los partidos de Primera RFEF durante el juego o sólo al acabar.
 * Si sólo al acabar, el índice lo dirá («sin datos en juego») y el proceso
 * acaba solo en cuanto el partido aparece completo.
 */
import { createRequire as crearRequireDatos } from "node:module";
const { createClient } = crearRequireDatos(import.meta.url)("../lib/datos/cliente.cjs"); /* con reserva: lib/datos/cliente.cjs */

const SITIO = "https://realmadrid.opta.trumediasports.com";
/*
| 24/11/2026: también el primer equipo (petición del analista: «probarlo con
| los partidos del primer equipo del Real Madrid»). LIGA = la competición de
| Opta («UEFA Champions League», «Primera División»); EQUIPO = sólo los
| partidos de ese equipo; CLAVE = dónde se guardan (por defecto opta:directo;
| el primer equipo va a opta:rm para no mezclarse con el archivo de Primera
| RFEF, del que beben los análisis de rivales).
*/
const LIGA = (process.env.LIGA || "Primera División RFEF").trim();
const EQUIPO = (process.env.EQUIPO || "").trim().toLowerCase();
/*
| 29/11/2026 (el analista: «los partidos del Como, del PSG y del Arsenal en la
| sala, sólo para mi usuario»): EQUIPO admite varios nombres separados por «|»
| y vale con que el nombre de Opta los contenga, sin tildes («paris|psg»).
| INDICE = el documento del día (por defecto CLAVE): con varios equipos en la
| misma noche (PSG y Arsenal en Champions), cada uno el suyo.
*/
const sinTildes = (v) => String(v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const EQUIPOS = EQUIPO ? EQUIPO.split("|").map((x) => sinTildes(x).trim()).filter(Boolean) : [];
/* Revisión 29/11: igualdad, no subcadena («paris» casaba también con el Paris FC). */
const esDeEquipo = (nombre) => EQUIPOS.includes(sinTildes(nombre).trim());
const CLAVE = /^opta:[a-z0-9-]+$/i.test(process.env.CLAVE ?? "") ? process.env.CLAVE : "opta:directo";
const INDICE = /^opta:[a-z0-9:-]+$/i.test(process.env.INDICE ?? "") ? process.env.INDICE : CLAVE;
/* Acotados aquí también: el workflow se puede lanzar a mano con cualquier
   texto, y un NaN dejaba el bucle sin vueltas (duración) o sin espera
   (intervalo: setTimeout(NaN) es 1 ms, una consulta tras otra a Opta). */
const numero = (v, porDefecto, min, max) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.min(max, Math.max(min, n)) : porDefecto;
};
const DURACION_MIN = numero(process.env.DURACION_MIN, 150, 1, 300);
const INTERVALO_S = numero(process.env.INTERVALO_S, 60, 30, 600);
/* Tantas vueltas seguidas fallando y se para: mejor eso que cinco horas de error. */
const FALLOS_SEGUIDOS_MAX = 10;
const SOLO = (process.env.PARTIDO || "").trim();
const DESDE = /^\d{4}-\d{2}-\d{2}$/.test(process.env.DESDE ?? "") ? process.env.DESDE : "";
const POR_CHROME = process.argv.includes("--chrome");
const PUERTO_CHROME = Number(process.env.OPTA_PUERTO ?? 9335);

const METRICAS = [
  "Goal", "ExpG", "ShtIncBl", "SOG", "Poss%", "PPDA", "PsAtt", "Pass%", "Ps%InA3rd", "TouchOpBox",
  "Chance", "Crosses", "Corners", "Recovery", "PosWonA3rd", "Duel%", "Aerial%", "FoulCom", "Yellow",
  "PossLost", "Sequences", "SeqEndInA3", "Saves", "PosWonM3rd", "LgBall", "AerialWon",
];

/* Cada jugador en el partido (la ficha de la pantalla). */
const METRICAS_JUGADOR = [
  "Min", "GS", "Touches", "PsAtt", "Pass%", "Chance", "KeyPass", "Ast", "xA", "Goal", "ExpG", "ShtIncBl", "SOG",
  "TouchOpBox", "Crosses", "Recovery", "PosWonA3rd", "Int", "Clrnce", "Duel%", "AerialWon", "Aerial%", "Tackle%",
  "PossLost", "Disposs", "FoulCom", "FoulSuf", "Yellow", "Saves",
];

/* Lo que no es una acción de un jugador (marcas del registro). */
const NO_ACCION = new Set(["Possession", "Sequence", "Out", "Booking", "SubstitutionOut", "SubstitutionIn", "ContentiousRefereeDecision", "Dismissal", "OffsideProvoked", "Error", "Start", "End", "FormationChange", "PlayerOff", "PlayerOn"]);

/**
 * Opta da cada evento dos veces (una por equipo, iguales salvo el equipo y
 * el xPV, que sólo trae una): se deja una, con el equipo del jugador que la
 * hace (de la consulta de jugadores) y el xPV que no es cero.
 * Salida: partido, teamId, parte, segundo, tipo, jugadorId, receptorId, x, y, finX, finY, ok, xG, xPV.
 */
function limpiaEventos(t, jugadores) {
  const c = (n) => t.cols.indexOf(n);
  const equipoDe = new Map(jugadores.filas.map((f) => [f[1], f[3]]));
  const vistos = new Map();
  const filas = [];
  const r1 = (v) => (typeof v === "number" ? Math.round(v * 10) / 10 : null);
  const si = (n) => c(n) >= 0 && f0(n) === true;
  let f0 = () => null;
  /*
  | Cambios y tarjetas (26/11/2026, la sala de partido): se guardan aparte. El
  | cambio: «SubstitutionOut» (sale) y, del mismo equipo y en el mismo segundo,
  | «SubstitutionIn» (entra). Tarjeta: «Booking» con q31 (amarilla), q32
  | (segunda amarilla, cuenta como roja) o q33 (roja).
  */
  const marcas = [];
  const sales = [];
  const entran = [];
  for (const f of t.filas) {
    const tipo = f[c("tipo")];
    const jugador = f[c("jugadorId")] || f[c("tocaId")];
    if (!jugador) continue;
    f0 = (n) => f[c(n)];
    const base = { partido: f[c("partido")], teamId: equipoDe.get(jugador) ?? "", parte: f[c("parte")], segundo: f[c("segundo")], jugador };
    if (tipo === "Booking") {
      const color = si("roja") || si("segunda") ? "roja" : "amarilla";
      if (!marcas.some((m) => m.tipo === color && m.jugador === jugador && Math.abs(m.segundo - base.segundo) <= (color === "roja" ? 90 : 0))) marcas.push({ ...base, tipo: color });
    }
    /*
    | 09/12/2026 (el analista: «que aparezcan las rojas»): Opta da la expulsión
    | como «Dismissal» (directa o por segunda amarilla), a veces sin que el
    | «Booking» traiga q32/q33 (o sin esos campos, si la consulta con ellos no
    | entra). Una roja por jugador y momento.
    */
    if (tipo === "Dismissal" && !marcas.some((m) => m.tipo === "roja" && m.jugador === jugador && Math.abs(m.segundo - base.segundo) <= 90)) marcas.push({ ...base, tipo: "roja" });
    if (tipo === "SubstitutionOut" && !sales.some((x) => x.jugador === jugador)) sales.push(base);
    if (tipo === "SubstitutionIn" && !entran.some((x) => x.jugador === jugador)) entran.push(base);
  }
  for (const s of sales) {
    /* 09/12/2026: si uno de los dos no está en la lista de jugadores (sin equipo), el cambio toma el equipo del otro; antes se quedaba sin lado y no salía. */
    const e =
      entran.find((x) => x.partido === s.partido && x.teamId === s.teamId && s.teamId && Math.abs(x.segundo - s.segundo) <= 5 && !x.usado) ??
      entran.find((x) => x.partido === s.partido && (!x.teamId || !s.teamId) && Math.abs(x.segundo - s.segundo) <= 5 && !x.usado);
    if (e) e.usado = true;
    marcas.push({ ...s, teamId: s.teamId || e?.teamId || "", tipo: "cambio", entra: e?.jugador ?? "" });
  }
  const tablaMarcas = { cols: ["partido", "teamId", "parte", "segundo", "tipo", "jugadorId", "entraId"], filas: marcas.sort((a, b) => a.parte - b.parte || a.segundo - b.segundo).map((m) => [m.partido, m.teamId, m.parte, m.segundo, m.tipo, m.jugador, m.entra ?? ""]) };

  for (const f of t.filas) {
    f0 = (n) => f[c(n)];
    const tipo = f[c("tipo")];
    const jugador = f[c("jugadorId")] || f[c("tocaId")];
    if (!tipo || !jugador || NO_ACCION.has(tipo)) continue;
    const x = f[c("EventX|EVENT")], y = f[c("EventY|EVENT")];
    const fx = f[c("PassEndX|EVENT")], fy = f[c("PassEndY|EVENT")];
    const clave = [f[c("partido")], f[c("parte")], f[c("segundo")], tipo, jugador, x, y, fx, fy].join("|");
    const xpv = typeof f[c("xPVAdded|EVENT")] === "number" ? f[c("xPVAdded|EVENT")] : 0;
    const ya = vistos.get(clave);
    if (ya) {
      if (Math.abs(xpv) > Math.abs(ya[13] ?? 0)) ya[13] = Math.round(xpv * 10000) / 10000;
      continue;
    }
    const conFin = tipo === "Pass" || tipo === "OffsidePass" || tipo === "BlockedPass";
    const fila = [
      f[c("partido")], equipoDe.get(jugador) ?? "", f[c("parte")], f[c("segundo")], tipo, jugador, f[c("receptorId")] || "",
      r1(x), r1(y), conFin ? r1(fx) : null, conFin ? r1(fy) : null, f[c("PsCompleted|EVENT")] === "Yes" ? 1 : 0,
      typeof f[c("xG|EVENT")] === "number" ? Math.round(f[c("xG|EVENT")] * 1000) / 1000 : null, Math.round(xpv * 10000) / 10000,
      /* Saque de banda o de puerta: Opta no los cuenta en «pases intentados». */
      f[c("banda")] === true ? "banda" : f[c("puerta")] === true ? "puerta" : "",
      /* Remate bloqueado (q82) y de qué jugada viene (q9 penalti, q25 córner, q26 falta, q24 balón parado). Sin las columnas, null y «». */
      c("bloqueado") < 0 ? null : si("bloqueado") ? 1 : 0,
      si("penalti") ? "penalti" : si("decorner") ? "corner" : si("defalta") ? "falta" : si("abp") ? "abp" : "",
    ];
    vistos.set(clave, fila);
    filas.push(fila);
  }
  return { cols: ["partido", "teamId", "parte", "segundo", "tipo", "jugadorId", "receptorId", "x", "y", "finX", "finY", "ok", "xG", "xPV", "saque", "bloqueado", "jugada"], filas, marcas: tablaMarcas };
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

/* ------------------------------ sesión ------------------------------ */

let galletas = "";

function guardaGalletas(r) {
  const nuevas = r.headers.getSetCookie?.() ?? [];
  const tarro = new Map(galletas.split("; ").filter(Boolean).map((c) => [c.split("=")[0], c]));
  for (const c of nuevas) { const par = c.split(";")[0]; tarro.set(par.split("=")[0], par); }
  galletas = [...tarro.values()].join("; ");
}

/* El Chrome de Opta del club (--chrome): las consultas viajan desde la página con su cookie. */
let pagina = null;
async function enChrome(ruta, init) {
  if (!pagina) {
    /* 14/11/2026: una pestaña de Opta dormida (descartada por Chrome) no contesta, la promesa
       se quedaba colgada y Node salía sin decir nada. Ahora se prueba cada pestaña con «1» y
       un tope de 10 s, y cada consulta tiene un tope de 4 min (error, no silencio). */
    /* 24/11/2026: si el Chrome de Opta está cerrado, se abre con su perfil (la sesión se queda en él). */
    const pestanas = async () => {
      try {
        return await (await fetch(`http://127.0.0.1:${PUERTO_CHROME}/json/list`)).json();
      } catch {
        return null;
      }
    };
    (await import("./chrome-ventana.cjs")).default.usaChrome(PUERTO_CHROME); /* antes de conectar (30/12/2026) */
    if (!(await pestanas())?.some((t) => t.type === "page" && t.url.includes("trumedia"))) {
      const fs = await import("node:fs");
      const { spawn } = await import("node:child_process");
      const chrome = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find((r) => fs.existsSync(r));
      if (chrome) {
        /* 29/12/2026: Chrome ya abierto sin la pestaña de Opta → pestaña nueva, no otra ventana. */
        const cv = (await import("./chrome-ventana.cjs")).default;
        if (await pestanas()) cv.apuntaPestana(PUERTO_CHROME, (await fetch(`http://127.0.0.1:${PUERTO_CHROME}/json/new?${SITIO}/soccer/league-tables`, { method: "PUT" }).then((r) => r.json()).catch(() => null))?.id);
        else if (cv.marcaLanzado(PUERTO_CHROME) ?? true) spawn(chrome, [`--remote-debugging-port=${PUERTO_CHROME}`, `--user-data-dir=${process.env.LOCALAPPDATA}\\rmcf-opta`, "--no-first-run", "--no-default-browser-check", ...(await import("./chrome-ventana.cjs")).default.banderasVentana("1500,950"), `${SITIO}/soccer/league-tables`], { stdio: "ignore", detached: true }).unref();
        for (let i = 0; i < 40 && !(await pestanas())?.some((t) => t.type === "page" && t.url.includes("trumedia")); i++) await espera(1000);
        await espera(8000);
      }
    }
    const lista = (await pestanas()) ?? [];
    const candidatas = lista.filter((t) => t.type === "page" && t.url.includes("trumedia")).reverse();
    if (!candidatas.length) throw new Error("No hay pestaña de Opta en el Chrome del club (puerto 9335).");
    for (const p of candidatas) {
      const ws = new WebSocket(p.webSocketDebuggerUrl);
      try {
        await new Promise((ok, mal) => { ws.onopen = ok; ws.onerror = mal; setTimeout(() => mal(new Error("sin conexión")), 10_000); });
      } catch {
        continue;
      }
      let n = 0;
      const pendientes = new Map();
      ws.onmessage = (m) => { const d = JSON.parse(m.data); pendientes.get(d.id)?.(d); pendientes.delete(d.id); };
      const evalua = (expr, tope) => new Promise((ok, mal) => {
        const i = ++n;
        const t = setTimeout(() => { pendientes.delete(i); mal(new Error(`la pestaña de Opta no contesta en ${tope / 1000} s`)); }, tope);
        pendientes.set(i, (d) => { clearTimeout(t); ok(d); });
        ws.send(JSON.stringify({ id: i, method: "Runtime.evaluate", params: { expression: expr, awaitPromise: true, returnByValue: true } }));
      });
      const vive = await evalua("1", 10_000).then(() => true, () => false);
      if (!vive) { ws.close(); continue; }

      /* 29/12/2026: la ventana a su sitio (pequeña, abajo a la derecha), por si Chrome ya estaba abierto. */
      {
        const mandaCdp = (method, params = {}) => new Promise((ok, mal) => { const i = ++n; const t = setTimeout(() => { pendientes.delete(i); mal(new Error(method)); }, 10_000); pendientes.set(i, (d) => { clearTimeout(t); if (d.error) mal(new Error(d.error.message)); else ok(d.result); }); ws.send(JSON.stringify({ id: i, method, params })); });
        await (await import("./chrome-ventana.cjs")).default.colocaVentana(mandaCdp);
      }
      pagina = (expr) => evalua(expr, 240_000);
      pagina.cierra = () => ws.close();
      break;
    }
    if (!pagina) throw new Error("Ninguna pestaña de Opta del Chrome del club contesta (puerto 9335).");
  }
  const d = await pagina(`fetch(${JSON.stringify(ruta)}, ${JSON.stringify({ method: init.method ?? "GET", headers: init.headers ?? {}, body: init.body })}).then(async (r) => [r.status, r.headers.get("content-type") || "", await r.text()])`);
  const [status, tipo, texto] = d.result?.result?.value ?? [0, "", ""];
  return { status, ok: status >= 200 && status < 300, headers: { get: () => tipo }, json: async () => JSON.parse(texto) };
}

async function entra() {
  if (POR_CHROME) {
    const yo = await pide("/useraccount");
    if (!yo.ok) throw new Error("El Chrome de Opta del club no tiene la sesión abierta.");
    console.log("Dentro de Opta (Chrome del club).");
    return;
  }
  const usuario = process.env.OPTA_USUARIO;
  const clave = process.env.OPTA_CLAVE;
  if (!usuario || !clave) throw new Error("Faltan los secretos OPTA_USUARIO y OPTA_CLAVE en GitHub.");

  const r = await fetch(`${SITIO}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: usuario, password: clave, pathSite: "soccer" }),
    redirect: "manual",
  });
  guardaGalletas(r);
  if (!r.ok && r.status !== 302) throw new Error(`Opta no deja entrar (${r.status}).`);

  const yo = await pide("/useraccount");
  if (!yo.ok) throw new Error("Opta no reconoce la sesión tras entrar.");
  console.log("Dentro de Opta.");
}

async function pide(ruta, init = {}) {
  if (POR_CHROME) return enChrome(ruta, init);
  const r = await fetch(`${SITIO}${ruta}`, { ...init, headers: { ...(init.headers ?? {}), cookie: galletas } });
  guardaGalletas(r);
  return r;
}

async function consulta(statement, f, tabla) {
  const descriptor = JSON.stringify({
    namespaces: ["f", "pc"], sport: "SOCCER", siteName: "realmadrid", f,
    pc: { sgbps: "totals", ssv: "totals", strp: "standard", stc: ["total"], pcspco: [] },
    queryByGameCheck: true, restrictiveEventCheck: true,
  });
  const r = await pide("/dp-proxy", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ format: "MIXED", statement, descriptor, entityData: { modalIdClause: "TRUE", entityClause: "TRUE", entityTable: tabla }, site: "realmadrid" }),
  });
  if (r.status === 401 || r.status === 403) throw Object.assign(new Error("sesión caída"), { sesion: true });
  if (!r.ok) throw new Error(`Opta rechaza la consulta (${r.status}).`);
  /* Con la sesión caducada puede contestar 200 con la página de entrar. */
  if (!(r.headers.get("content-type") ?? "").includes("json")) throw Object.assign(new Error("sesión caída"), { sesion: true });
  const j = await r.json();
  const d = j._data ?? j;
  return { cols: d.header.map((h) => h.columnId), filas: d.rows.map((f) => f.map((v) => (Array.isArray(v) ? v[1] : v))) };
}

/* ------------------------------ supabase ------------------------------ */

const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

/* --fichero <carpeta>: en vez de la base de datos, un .json por documento (para probar). */
const A_FICHERO = process.argv.includes("--fichero") ? process.argv[process.argv.indexOf("--fichero") + 1] : null;

async function guarda(key, data) {
  if (A_FICHERO) {
    const fs = await import("node:fs");
    fs.mkdirSync(A_FICHERO, { recursive: true });
    fs.writeFileSync(`${A_FICHERO}/${key.replaceAll(":", "-")}.json`, JSON.stringify(data));
    return;
  }
  const { error } = await sb.from("app_documents").upsert({ key, kind: "opta", data, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) throw new Error(`Supabase: ${error.message}`);
}

/* ------------------------------ principal ------------------------------ */

const hoy = () => new Date().toLocaleString("sv-SE", { timeZone: "Europe/Madrid" }).slice(0, 10);

async function temporada() {
  const r = await pide("/dp/descriptor/query?name=queryFindSeasons&isOpponent=false&reportType=summary&site=realmadrid");
  const filas = (await r.json())._data.rows;
  /* Sin tildes ni mayúsculas: desde un .cmd «División» llega mal (24/11/2026). */
  const llano = (v) => String(v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const t = filas.filter((x) => llano(x[3]) === llano(LIGA)).sort((a, b) => String(b[5]).localeCompare(String(a[5])))[0];
  if (!t) throw new Error(`No encuentro ${LIGA}.`);
  return t[0];
}

/*
| LA PREVIA (24/11/2026): cómo llega cada equipo, para el «plan contra
| realidad» de la sala de control (/directo). La media por partido de cada
| métrica en su competición esta temporada, SIN ese partido. Una consulta por
| proceso (la temporada entera, equipo × partido) y se guarda en cada partido.
*/
let temporadaEquipos = null;
async function previaDe(S, partido, teamIds) {
  try {
    temporadaEquipos ??= await consulta(
      `SELECT game.gameId as partido, teamId, ${METRICAS.map((m) => `[${m}]`).join(",")} FROM team 't' BY game ORDER BY game.gameDate DESC LIMIT 4000`,
      S, "team t");
  } catch (e) {
    if (e.sesion) throw e;
    return null;
  }
  const t = temporadaEquipos;
  const cP = t.cols.indexOf("partido"), cT = t.cols.indexOf("teamId");
  const salida = {};
  for (const id of teamIds) {
    const suyas = t.filas.filter((f) => f[cT] === id && f[cP] !== partido);
    if (!suyas.length) continue;
    const medias = {};
    for (const m of METRICAS) {
      const c = t.cols.indexOf(m);
      const xs = suyas.map((f) => f[c]).filter((v) => typeof v === "number" && Number.isFinite(v));
      if (xs.length) medias[m] = Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 1000) / 1000;
    }
    salida[id] = { pj: suyas.length, medias };
  }
  return Object.keys(salida).length ? salida : null;
}

/* La lectura anterior de cada partido: la pantalla sólo da una alerta si ya
   lo era en la lectura de antes (que no parpadee con una jugada suelta). */
const anteriores = new Map();
const previas = new Map();

async function vuelta(S) {
  /* DIA=AAAA-MM-DD (24/11/2026): los partidos de ese día; el repaso de la mañana (opta-directo-vigia.cjs) recoge así los de ayer. */
  const dia = /^\d{4}-\d{2}-\d{2}$/.test(process.env.DIA ?? "") ? process.env.DIA : hoy();
  const juegos = await consulta(
    `SELECT game.gameId, game.gameDate, game.status FROM game 'g' ${SOLO ? `WHERE game.gameId = '${SOLO.replace(/[^a-z0-9]/gi, "")}' ` : ""}ORDER BY game.gameDate DESC LIMIT ${DESDE ? 400 : 60}`, S, "game g");
  /* Con PARTIDO, el que sea (también uno ya jugado); si no, los de hoy. */
  let delDia = juegos.filas.filter((g) => (SOLO ? g[0] === SOLO : DESDE ? String(g[1]) >= DESDE && String(g[1]).slice(0, 10) < hoy() && /played|full/i.test(String(g[2])) : String(g[1]).startsWith(dia)));
  /*
  | 21/11/2026: de 0:00 a 6:00 (Madrid), si hoy no hay partidos, los de AYER.
  | El de las 21:15 del 20/11 se quedó sin directo (GitHub no lanzó las
  | pasadas de cada 30 min) y el botón «Directo» pulsado a la 1:00 buscaba
  | los del 21: ninguno. Así el botón de madrugada recoge los de la noche.
  */
  if (!SOLO && !delDia.length && Number(new Date().toLocaleString("sv-SE", { timeZone: "Europe/Madrid" }).slice(11, 13)) < 6) {
    const ayer = new Date(Date.now() - 864e5).toLocaleString("sv-SE", { timeZone: "Europe/Madrid" }).slice(0, 10);
    delDia = juegos.filas.filter((g) => String(g[1]).startsWith(ayer));
  }

  let ids = delDia.map((g) => g[0]);
  let cifras = { cols: [], filas: [] };
  if (ids.length) {
    cifras = await consulta(
      `SELECT game.gameId as partido, teamId, fullName as equipo, newest(team.game.teamColor) as color, newest(team.game.homeAway) as campo, ${METRICAS.map((m) => `[${m}]`).join(",")} FROM team 't' BY game ${SOLO ? `WHERE game.gameId = '${SOLO.replace(/[^a-z0-9]/gi, "")}' ` : DESDE ? `WHERE game.gameId IN (${ids.map((i) => `'${String(i).replace(/[^a-z0-9]/gi, "")}'`).join(",")}) ` : ""}ORDER BY game.gameDate DESC LIMIT ${DESDE ? ids.length * 2 + 10 : 60}`,
      /* El filtro por partido (smid) no lo coge el SSQL: se piden los últimos
         y se criban aquí. */
      S, "team t");
  }

  /* Sólo los partidos de EQUIPO (si se pide): los demás ni se guardan ni se piden sus eventos. */
  if (EQUIPO) {
    const cE = cifras.cols.indexOf("equipo");
    const suyos = new Set(cifras.filas.filter((f) => esDeEquipo(f[cE])).map((f) => f[0]));
    ids = ids.filter((i) => suyos.has(i));
    delDia = delDia.filter((g) => suyos.has(g[0]));
  }

  /* DESDE=AAAA-MM-DD (30/11/2026): sólo la lista de los partidos ya jugados de EQUIPO desde esa fecha, para cargarlos luego uno a uno con PARTIDO. */
  if (DESDE) {
    const cE = cifras.cols.indexOf("equipo");
    for (const g of delDia) console.log(`LISTA	${g[0]}	${String(g[1]).slice(0, 10)}	${cifras.filas.filter((f) => f[0] === g[0]).map((f) => f[cE]).join("-")}`);
    return [];
  }

  /* Los tramos de 5 minutos (para el «momento» y el minuto): la misma
     consulta que el momentum de opta-liga.mjs, sólo con los partidos de hoy.
     Si Opta no la acepta con el filtro, el directo sigue sin tramos. */
  let tramos = { cols: [], filas: [] };
  if (ids.length) {
    try {
      tramos = await consulta(
        `SELECT game.gameId as partido, teamId, newest(team.game.fullName) AS equipo, event.period as parte, floor(event.gameClock / 300) as tramo, [ExpG],[ShtIncBl],[TouchOpBox],[TchsA3],[PsAtt],[Poss%],[Recovery],[PosWonA3rd],[PossLost] FROM team BY event WHERE game.gameId IN (${ids.map((i) => `'${String(i).replace(/[^a-z0-9]/gi, "")}'`).join(",")}) GROUP BY game.gameId, teamId, event.period, floor(event.gameClock / 300) LIMIT 2000`,
        S, "team t");
    } catch (e) {
      if (e.sesion) throw e;
      console.log("Sin tramos de 5 minutos en esta vuelta.");
    }
  }

  /* Evento a evento y jugador a jugador (14/11/2026), para los mapas. Si
     Opta no los da en esta vuelta, el directo sigue con las cifras. */
  let eventos = { cols: [], filas: [] };
  let jugadores = { cols: [], filas: [] };
  if (ids.length) {
    try {
      jugadores = await consulta(
        `SELECT game.gameId as partido, playerId, fullName as jugador, newest(team.game.teamId) as teamId, newest(player.game.jerseyNum) as dorsal, newest(player.game.position) as puesto, ${METRICAS_JUGADOR.map((m) => `[${m}]`).join(",")} FROM player 'p' BY game WHERE game.gameId IN (${ids.map((i) => `'${String(i).replace(/[^a-z0-9]/gi, "")}'`).join(",")}) ORDER BY game.gameDate DESC LIMIT ${Math.max(120, ids.length * 60)}`,
        /* 30/11/2026: siempre por los partidos pedidos. Sin filtro, los 120 últimos de toda la liga dejaban fuera los de la Serie A, Ligue 1, Premier y Champions (sin jugadores: sin red de pases ni nombres en la sala). */
        S, "player p");
      jugadores = { cols: jugadores.cols, filas: jugadores.filas.filter((f) => ids.includes(f[0])) };
      const consultaEventos = (extra) =>
        consulta(
          `SELECT game.gameId as partido, event.period as parte, event.gameClock as segundo, event.playType as tipo, event.primaryPlayerId AS jugadorId, event.toucherPlayerId AS tocaId, event.receiverPlayerId AS receptorId, [EventX|EVENT],[EventY|EVENT],[PassEndX|EVENT],[PassEndY|EVENT],[PsCompleted|EVENT],[xG|EVENT],[xPVAdded|EVENT], event.q107 AS banda, event.q124 AS puerta${extra} FROM team BY event WHERE game.gameId IN (${ids.map((i) => `'${String(i).replace(/[^a-z0-9]/gi, "")}'`).join(",")}) ORDER BY event.gameEventIndex DEFAULT LIMIT ${ids.length * 6000}`,
          S, "team t");
      let crudos;
      try {
        crudos = await consultaEventos(", event.q82 AS bloqueado, event.q9 AS penalti, event.q25 AS decorner, event.q26 AS defalta, event.q24 AS abp, event.q31 AS amarilla, event.q32 AS segunda, event.q33 AS roja");
      } catch (e) {
        if (e.sesion) throw e;
        console.log(`  (Opta no acepta los qualifiers de bloqueado/jugada/tarjetas: ${String(e.message ?? e).slice(0, 120)}; va sin ellos)`);
        crudos = await consultaEventos("");
      }
      eventos = limpiaEventos(crudos, jugadores);
    } catch (e) {
      if (e.sesion) throw e;
      console.log("Sin evento a evento en esta vuelta.");
    }
  }

  const ahora = new Date().toISOString();
  const indice = [];
  for (const [partido, fecha, estado] of delDia) {
    /* El local primero (14/11/2026): Opta devuelve los dos en cualquier orden y la tira, el archivo y la galería salían al revés. */
    const cCampo = cifras.cols.indexOf("campo");
    const filas = cifras.filas
      .filter((f) => f[0] === partido)
      .sort((x, y) => Number(String(y[cCampo]).toUpperCase() === "HOME") - Number(String(x[cCampo]).toUpperCase() === "HOME"));
    /* Goles y xG en el índice (13/11/2026): la tira de la jornada de la pantalla, sin pedir cada partido. */
    const col = (m) => cifras.cols.indexOf(m);
    const cifra = (f, m) => (col(m) >= 0 && typeof f[col(m)] === "number" ? f[col(m)] : null);
    /*
    | ¿CUADRA? (27/11/2026, Real Madrid-PSV): Opta marca «Played» antes de tener
    | todo el evento a evento. La lectura de las 21:53 se quedó con 3-1 (fue 5-1)
    | y se dio por acabada. Ahora un partido sólo está acabado si los goles del
    | evento a evento (gol, penalti marcado y propia puerta, al que se beneficia)
    | son los oficiales; si no, se sigue leyendo cada minuto.
    */
    const golesEv = filas.map((f) => {
      const id = f[cifras.cols.indexOf("teamId")];
      let n = 0;
      for (const e of eventos.filas) {
        if (e[0] !== partido) continue;
        const tipo = e[4];
        if ((tipo === "Goal" || tipo === "PenaltyGoal") && e[1] === id) n++;
        else if (tipo === "OwnGoal" && e[1] && e[1] !== id) n++;
      }
      return n;
    });
    const cuadra = filas.length > 0 && filas.every((f, i) => cifra(f, "Goal") == null || cifra(f, "Goal") === golesEv[i]);
    if (filas.length && !cuadra) console.log(`  ${filas.map((f) => f[2]).join("-")}: oficial ${filas.map((f) => cifra(f, "Goal")).join("-")}, evento a evento ${golesEv.join("-")}: aún no cuadra.`);
    indice.push({ partido, fecha, estado, conDatos: filas.length > 0, cuadra, equipos: filas.map((f) => f[2]), goles: filas.map((f) => cifra(f, "Goal")), xg: filas.map((f) => cifra(f, "ExpG")) });
    const suyos = tramos.filas.filter((f) => f[0] === partido);
    /* «anterior» = la última lectura con cifras distintas de las de ahora. */
    if (filas.length && JSON.stringify(filas) !== JSON.stringify(anteriores.get(`${partido}:ultimo`)?.filas)) {
      if (anteriores.has(`${partido}:ultimo`)) anteriores.set(partido, anteriores.get(`${partido}:ultimo`));
      anteriores.set(`${partido}:ultimo`, { cols: cifras.cols, filas });
    }
    const cTeam = cifras.cols.indexOf("teamId");
    if (filas.length && !previas.has(partido)) previas.set(partido, await previaDe(S, partido, filas.map((f) => f[cTeam])));
    if (filas.length) {
      let tramosDe = { cols: tramos.cols, filas: suyos };
      let eventosDe = { cols: eventos.cols, filas: eventos.filas.filter((f) => f[0] === partido) };
      let marcasDe = eventos.marcas ? { cols: eventos.marcas.cols, filas: eventos.marcas.filas.filter((f) => f[0] === partido) } : undefined;
      let jugadoresDe = { cols: jugadores.cols, filas: jugadores.filas.filter((f) => f[0] === partido) };
      /*
      | 30/11/2026 (bug): si Opta no daba el evento a evento en esta vuelta, se
      | guardaba vacío y el partido (Rayo Majadahonda-Castilla del 29/11) perdía
      | todas sus acciones. Ahora lo que no llega se queda como estaba.
      */
      if (!eventosDe.filas.length || !jugadoresDe.filas.length || !tramosDe.filas.length) {
        const viejo = A_FICHERO ? null : (await sb.from("app_documents").select("data").eq("key", `${CLAVE}:${partido}`).maybeSingle()).data?.data;
        if (viejo) {
          if (!eventosDe.filas.length && viejo.eventos?.filas?.length) {
            eventosDe = viejo.eventos;
            marcasDe = viejo.marcas;
            console.log(`  ${partido}: sin evento a evento en esta vuelta; se conserva el anterior (${viejo.eventos.filas.length}).`);
          }
          if (!jugadoresDe.filas.length && viejo.jugadores?.filas?.length) jugadoresDe = viejo.jugadores;
          if (!tramosDe.filas.length && viejo.tramos?.filas?.length) tramosDe = viejo.tramos;
        }
      }
      await guarda(`${CLAVE}:${partido}`, { partido, fecha, estado, actualizado: ahora, liga: LIGA, previa: previas.get(partido) ?? null, equipos: { cols: cifras.cols, filas }, anterior: anteriores.get(partido) ?? null, tramos: tramosDe, eventos: eventosDe, marcas: marcasDe, jugadores: jugadoresDe });
    }
  }
  /* SIN_INDICE (carga de la temporada): no se pisa el índice del directo del día. */
  if (!process.env.SIN_INDICE) await guarda(INDICE, { liga: LIGA, dia: delDia[0] ? String(delDia[0][1]).slice(0, 10) : dia, actualizado: ahora, hasta: new Date(fin).toISOString(), partidos: indice });

  /* EL ARCHIVO (14/11/2026): todos los partidos que ya tienen su documento, para el
     desplegable «Ver otro partido» de la pantalla (sólo salen los que tienen datos). */
  const conDocs = indice.filter((p) => p.conDatos);
  if (conDocs.length) {
    const previo = A_FICHERO ? null : (await sb.from("app_documents").select("data").eq("key", `${CLAVE}:archivo`).maybeSingle()).data?.data;
    const lista = new Map((previo?.partidos ?? []).map((p) => [p.partido, p]));
    for (const p of conDocs) lista.set(p.partido, { partido: p.partido, fecha: String(p.fecha).slice(0, 10), equipos: p.equipos, goles: p.goles, estado: p.estado });
    await guarda(`${CLAVE}:archivo`, { actualizado: ahora, partidos: [...lista.values()].sort((x, y) => String(y.fecha).localeCompare(String(x.fecha))) });
  }

  console.log(`${ahora.slice(11, 19)} · ${delDia.length} partidos hoy, ${indice.filter((p) => p.conDatos).length} con datos, ${indice.filter((p) => /played|full/i.test(String(p.estado))).length} acabados.`);
  return indice;
}

const fin = Date.now() + DURACION_MIN * 60_000;

async function principal() {
  await entra();
  const S = { sseas: [await temporada()] };

  let fallos = 0;

  while (Date.now() < fin) {
    try {
      const indice = await vuelta(S);
      fallos = 0;
      /* Con EQUIPO se espera: su partido sale en Opta cuando empieza (o al acabar). */
      if (!indice.length && EQUIPO) console.log("Su partido aún no sale en Opta: sigo mirando.");
      else if (!indice.length) {
        console.log("Hoy no hay partidos: fin.");
        break;
      }
      if (indice.length && indice.every((p) => p.conDatos && p.cuadra && /played|full/i.test(String(p.estado)))) {
        console.log("Todos los partidos del día acabados: fin.");
        break;
      }
    } catch (e) {
      fallos += 1;
      if (e.sesion) {
        console.log("Sesión caída: vuelvo a entrar.");
        /* Si el re-login falla, se reintenta en la vuelta siguiente: antes
           el error salía del catch y tumbaba el directo entero. */
        await entra().catch((e2) => console.log(`No he podido volver a entrar: ${String(e2?.message ?? e2).slice(0, 120)}`));
      } else console.log(`Vuelta fallida: ${String(e?.message ?? e).slice(0, 120)}`);
      if (fallos >= FALLOS_SEGUIDOS_MAX) throw new Error(`${fallos} vueltas seguidas fallando: se para.`);
    }
    /* La última espera no pasa de la hora de acabar. */
    const queda = fin - Date.now();
    if (queda > 0) await espera(Math.min(INTERVALO_S * 1000, queda));
  }
}

principal().then(() => { pagina?.cierra?.(); process.exit(0); }).catch((e) => { console.error(String(e?.message ?? e)); process.exit(1); });
