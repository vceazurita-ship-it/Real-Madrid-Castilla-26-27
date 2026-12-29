/*
 * Material para que el equipo de expertos puntúe la APP por áreas (23/10/2026).
 * Cada pantalla del menú, en escritorio (1440, modo día) y en el móvil (390),
 * con su texto visible y sus medidas (errores de JS, desborde en el móvil,
 * textos con contraste < 2,5). Toda petición que no sea GET se contesta «ok»
 * sin salir: no escribe en Supabase, la hoja ni Gmail.
 *
 * Necesita la app servida en el puerto 3124 (next build && next start -p 3124).
 *   node scripts/agentes/captura-areas.cjs [grupo|ruta …]
 * Deja .cache/expertos/areas/<grupo>/<pantalla>-{escritorio,movil}.jpg,
 * <pantalla>.txt y medidas.json.
 */
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

const RAIZ = path.join(__dirname, "..", "..");
const DIR = path.join(RAIZ, ".cache", "expertos", "areas");
const BASE = "http://127.0.0.1:3124";

const GRUPOS = {
  /* 25/12/2026: lo que pidió el analista mejorar con los expertos. */
  navidad: ["/", "/laboratorio/replica", "/laboratorio/gol-explicado", "/laboratorio/ruptura", "/laboratorio/jugadores-rival", "/coding", "/ajustes"],
  revision: ["/laboratorio/radar", "/individual?jugador=Cestero&pestana=mejora", "/ajustes?pestana=plataformas"],
  portada: ["/", "/alertas", "/general"],
  /* 14/12/2026: la Réplica del partido (Partido jugado), en la vuelta de toda la app. */
  replica: ["/laboratorio/replica"],
  /* Ronda dirigida (03/12/2026): la portada sola, a +0,5. */
  portadaSola: ["/"],
  /* 04/12/2026: el buscador nuevo. */
  buscador: ["/buscador"],
  planificacion: ["/microcycles", "/micro_calendar", "/laboratorio/microciclo", "/jugadores-sesion", "/analisis-entrenamiento", "/calendar_general", "/desplazamiento"],
  rival: ["/rivals", "/scout-rival-collective", "/scout-rival-individual", "/scout-rival-abp", "/scout-rival-area", "/match-preparation", "/duelos", "/pizarra-tactica"],
  /* 28/12/2026: segunda ronda de las pantallas con nota más baja. */
  bajas: ["/scout-rival-individual", "/scout-rival-abp", "/scout-rival-area", "/pizarra-tactica", "/laboratorio/apuestas", "/coding", "/calendar_general"],
  abp: ["/setpieces", "/setpieces_def", "/throw-ins", "/throw-ins-def", "/abp-microciclo", "/abp-pizarra"],
  partido: ["/coding", "/match-plans", "/laboratorio/transiciones", "/laboratorio/perdidas", "/laboratorio/faltas", "/analisis-goles", "/collective_history", "/data-analisis"],
  jugadores: ["/individual", "/dashboard-plantilla", "/ratings", "/calendar", "/individual_proc", "/comparative_ind", "/emotion"],
  identidad: ["/game-model", "/identidad-posicional", "/team-values", "/identidad-cultura"],
  club: ["/laboratorio/escudos", "/quiniela", "/laboratorio/apuestas"],
  laboratorio: ["/laboratorio/abp"],
  /* Ronda dirigida (29/10/2026): portada, coding de clips del ABP rival y plantillas rivales. */
  foco: ["/", "/scout-rival-abp?vista=coding", "/rivals"],
  /* 28/11/2026 (analista): visualización, usabilidad, estilo y tecnología de las pantallas de trabajo más usadas. */
  sala: ["/directo", "/directo?vista=banquillo"],
  /* 30/11/2026: visualizadores con equipos (escudo · nombre · ambos). */
  visual: ["/data-analisis", "/comparativa-ligas", "/opta", "/scout-liga", "/scout-liga-equipos", "/analisis-goles"],
  visual2: ["/collective_history", "/calendar_general", "/rivals", "/setpieces", "/laboratorio/abp", "/comparative_ind"],
  estilo: ["/directo", "/coding", "/jugadores-sesion", "/laboratorio/microciclo", "/rivals"],
  /* Segunda ronda dirigida (29/10/2026): plan de partido, scout del rival y quiniela. */
  foco2: ["/match-preparation", "/scout-rival-collective", "/scout-rival-individual", "/quiniela"],
  /* Ronda dirigida y barata (05/11/2026): portada y jugadores sesión hacia el 9,5. */
  foco3: ["/", "/jugadores-sesion"],
  foco4: ["/individual"],
  /* Ronda dirigida (11/11/2026): desplazamiento a +1. */
  foco5: ["/desplazamiento"],
  /* Ronda dirigida (11/11/2026): rival y microciclo a +1. */
  foco6: ["/scout-rival-abp", "/scout-rival-area", "/rivals", "/laboratorio/microciclo", "/jugadores-sesion"],
  foco7: ["/scout-rival-abp"],
  /* 16/12/2026: lo hecho del 15 al 16/12 (GPS de 10 Hz, comparar partidos, sala de tele del Laboratorio, ficha del rival, Sesión de hoy). */
  semana4: ["/condicional?vista=partidos", "/condicional?vista=metodo", "/laboratorio/ruptura", "/laboratorio/gol-explicado", "/laboratorio/replica", "/rivals", "/jugadores-sesion"],
  informes: ["exportables de /abp-pizarra (PDF general, PowerPoint y PDF de cada jugador, en pizarra/)", "informe de ABP de la semana (/abp-microciclo)", "informe del partido previa y post (/microcycles)"],
  nuevo: ["/comparative_ind", "/scout-rival-individual?vista=visionados", "/data-analisis?area=todos"],
  /* Ronda 17 (16/11/2026): las tres secciones del menú. */
  partidomenu: ["/match-preparation", "/duelos", "/pizarra-tactica"],
  balonparado: ["/setpieces", "/setpieces_def", "/throw-ins", "/throw-ins-def", "/abp-microciclo", "/abp-pizarra", "/laboratorio/abp"],
  analisis: ["/coding", "/match-plans", "/laboratorio/transiciones", "/laboratorio/perdidas", "/laboratorio/faltas", "/analisis-goles", "/collective_history", "/data-analisis"],
  /* Ronda 21 (17/11/2026): las cinco pantallas a +1 (portada, plantillas, scout individual, data y apuestas). */
  cinco: ["/", "/rivals", "/scout-rival-individual", "/data-analisis", "/laboratorio/apuestas"],
  /* 03/12/2026: Condicional (GPS por momentos), a +1. */
  condicional: ["/condicional", "/condicional?vista=jugador", "/condicional?vista=comparar", "/condicional?vista=partidos", "/condicional?vista=acciones", "/condicional?vista=secuencias", "/condicional?vista=post", "/condicional?vista=metodo"],
  /* 04/12/2026: revisión de lo hecho ayer y hoy (buscador, acciones del condicional, estructura en la sala y en el scout del rival), a +0,5. */
  hoy: ["/buscador", "/condicional?vista=acciones", "/directo", "/scout-rival-collective"],
  /* 07/12/2026: lo hecho el 06 y el 07/12 (tramo de minutos, posesión, informe de ABP, Comparar del Condicional; quiniela, directo, rivales, ficha y valoraciones sin BeSoccer). */
  semana1: ["/condicional?vista=comparar", "/data-analisis?area=post&desde=60&min=75", "/data-analisis?area=campo", "/data-analisis?area=posesion", "/abp-informe"],
  /* 08/12/2026: el informe post partido del Condicional (pantalla y, en paginas/, las hojas de su PDF). */
  informecond: ["/condicional?partido=b95scisy5vfg5u91wfwpj4es&vista=post"],
  /* 08/12/2026: el buscador del menú (Ctrl+K). Sin captura automática: las capturas y la salida del intérprete se dejan a mano en la carpeta. */
  buscadormenu: ["buscador del menú (Ctrl+K) en cualquier pantalla: paleta, respuesta, destino y bajada al bloque"],
  semana2: ["/quiniela", "/directo", "/rivals", "/individual", "/ratings"],
  /* 11/12/2026: lo nuevo de la semana del 07 al 11/12 (ABP y banda con Opta, balón parado equipo a equipo, clips del rival con las listas de Hudl, informe de ABP). */
  semana3: ["/setpieces?vista=opta", "/setpieces_def?vista=opta", "/throw-ins?vista=opta", "/data-analisis?area=abpOpta", "/laboratorio/jugadores-rival", "/abp-informe"],
  mejora: ["/individual (ficha → pestaña Área de mejora)", "/data-analisis?area=equipo (mapa «Progresar y pisar área»)"],
  ficha: ["/individual (ficha completa del jugador: Perfil, Seguimiento, Valoraciones, Área de mejora, Tendencia, Opta, Vídeos e Informe; captura propia scripts/agentes/captura-ficha.cjs)"],
};
module.exports = { GRUPOS };
if (require.main !== module) return;

const pedidos = process.argv.slice(2);
const tareas = Object.entries(GRUPOS).flatMap(([g, rutas]) => rutas.map((r) => ({ g, r })))
  .filter(({ g, r }) => !pedidos.length || pedidos.includes(g) || pedidos.includes(r))
  /* Las rutas con espacio son descripciones (grupo «mejora»): las captura un arnés propio. */
  .filter(({ r }) => !r.includes(" "));

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/*
| Un Chrome por captura (30/10/2026). Con el puerto 9336 y el perfil fijos,
| dos capturas a la vez (dos grupos lanzados en paralelo) se enganchaban al
| MISMO Chrome y a la misma pestaña: cada una navegaba encima de la otra y
| /rivals salía con el texto del Scout Colectivo, /scout-rival-individual con
| el de ABP y /match-preparation aplastado con el ancho del móvil. Ahora cada
| proceso tiene su puerto y su perfil, y además se comprueba que la pestaña
| está en la ruta pedida antes de medir.
*/
const PUERTO = 9400 + (process.pid % 500);
const PERFIL = path.join(RAIZ, ".cache", "expertos", `perfil-chrome-${PUERTO}`);
const { apuntaChrome } = require("./perfil-temporal.cjs").preparaPerfil(PERFIL);

const MIDE = `(() => {
  const lum = (r, g, b) => { const f = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const rgba = (s) => { const m = s.match(/rgba?\\(([^)]+)\\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const fondo = (el) => { let capas = []; for (let e = el; e; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); if (c && c.a > 0) { capas.push(c); if (c.a >= 0.95) break; } if (getComputedStyle(e).backgroundImage !== "none") return null; } capas.reverse(); let r = 255, g = 255, b = 255; if (capas.length && capas[0].a >= 0.95) { ({ r, g, b } = capas[0]); capas = capas.slice(1); } for (const c of capas) { r = r * (1 - c.a) + c.r * c.a; g = g * (1 - c.a) + c.g * c.a; b = b * (1 - c.a) + c.b * c.a; } return { r, g, b }; };
  const malos = [];
  let revisados = 0;
  for (const el of document.querySelectorAll("main *")) {
    if (revisados > 4000) break;
    const texto = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(" ").trim();
    if (!texto || texto.length < 2) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === "hidden" || +cs.opacity < 0.5 || el.closest("[aria-hidden=true],svg,canvas")) continue;
    revisados++;
    const c = rgba(cs.color); const f = fondo(el);
    if (!c || !f || c.a < 0.35) continue;
    const cr = c.r * c.a + f.r * (1 - c.a), cg = c.g * c.a + f.g * (1 - c.a), cb = c.b * c.a + f.b * (1 - c.a);
    const ratio = (Math.max(lum(cr, cg, cb), lum(f.r, f.g, f.b)) + 0.05) / (Math.min(lum(cr, cg, cb), lum(f.r, f.g, f.b)) + 0.05);
    if (ratio < 2.5) malos.push(ratio.toFixed(2) + " «" + texto.slice(0, 40) + "»");
  }
  const main = document.querySelector("main") ?? document.body;
  return { ancho: document.documentElement.scrollWidth, vista: innerWidth, malos: malos.length, ejemplos: malos.slice(0, 5), texto: main.innerText.replace(/\\n{3,}/g, "\\n\\n").slice(0, 9000) };
})()`;

(async () => {
  const chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", "--remote-debugging-port=" + PUERTO, "--window-size=1440,1000", "--user-data-dir=" + PERFIL, "about:blank"], { stdio: "ignore", windowsHide: true });
  apuntaChrome(chrome);
  let ws;
  for (let i = 0; i < 40 && !ws; i++) {
    await espera(500);
    try { const l = await (await fetch(`http://127.0.0.1:${PUERTO}/json`)).json(); const p = l.find((x) => x.type === "page"); if (p) ws = new WebSocket(p.webSocketDebuggerUrl); } catch {}
  }
  let id = 0;
  const pend = new Map();
  const envia = (method, params = {}) => new Promise((res) => { const n = ++id; pend.set(n, res); ws.send(JSON.stringify({ id: n, method, params })); });
  let errores = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pend.has(d.id)) { pend.get(d.id)(d.result ?? d.error); pend.delete(d.id); }
    if (d.method === "Fetch.requestPaused") {
      const r = d.params.request;
      if (!["GET", "HEAD", "OPTIONS"].includes(r.method)) envia("Fetch.fulfillRequest", { requestId: d.params.requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "application/json" }], body: Buffer.from('{"success":true,"ok":true}').toString("base64") });
      else envia("Fetch.continueRequest", { requestId: d.params.requestId });
    }
    if (d.method === "Runtime.exceptionThrown") errores.push("EXC " + (d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text).split("\n")[0].slice(0, 160));
    if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errores.push("console " + d.params.args.map((a) => a.value ?? a.description).join(" ").split("\n")[0].slice(0, 160));
  };
  await new Promise((r) => (ws.onopen = r));
  await envia("Runtime.enable");
  await envia("Page.enable");
  await envia("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
  /* Desde el 19/11/2026 la app pide entrar: sin sesión todo lleva a /entrar.
     La cookie del cuerpo técnico se firma aquí (como revisa-diseno.cjs);
     CAPTURA_ADMIN=<cookie> la sustituye. El aviso diario de la base, visto. */
  const env = Object.fromEntries(fs.readFileSync(path.join(RAIZ, ".env.local"), "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).replace(/^["']|["']$/g, "")]; }));
  const cuerpo = `admin.${Date.now() + 6 * 3_600_000}`;
  const firmada = `${cuerpo}.${require("crypto").createHmac("sha256", `admin:${env.QUINIELA_SECRET ?? env.SUPABASE_SERVICE_ROLE_KEY}`).update(cuerpo).digest("base64url")}`;
  await envia("Network.setCookie", { name: "admin_sesion", value: process.env.CAPTURA_ADMIN || firmada, url: BASE });
  const hoy = new Date().toLocaleString("sv-SE", { timeZone: "Europe/Madrid" }).slice(0, 10); /* el día de Madrid, como AvisoBaseDatos: en UTC, de 0:00 a 1:00 salía el aviso en las fotos */
  await envia("Page.addScriptToEvaluateOnNewDocument", { source: `try{localStorage.setItem("rmcf-theme","light");localStorage.setItem("rmcf:aviso-base-datos","${hoy}")}catch(e){}` });

  const medidas = {};
  for (const { g, r } of tareas) {
    const carpeta = path.join(DIR, g);
    fs.mkdirSync(carpeta, { recursive: true });
    const nombre = r === "/" ? "portada" : r.slice(1).replace(/[/?=&]/g, "_");
    const fila = { ruta: r };
    for (const modo of ["escritorio", "movil"]) {
      errores = [];
      const movil = modo === "movil";
      await envia("Emulation.setDeviceMetricsOverride", movil ? { width: 390, height: 844, deviceScaleFactor: 1, mobile: true } : { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
      await envia("Page.navigate", { url: BASE + r });
      await espera(movil ? 7000 : 11000);
      /* ¿Está donde se pidió? Si no (una redirección, otra navegación), se vuelve a pedir una vez. */
      const donde = (await envia("Runtime.evaluate", { expression: "location.pathname", returnByValue: true }))?.result?.value ?? "";
      if (donde !== r.split("?")[0]) {
        console.warn(`  ${r} (${modo}): la pestaña estaba en «${donde}»; se vuelve a pedir`);
        await envia("Page.navigate", { url: BASE + r });
        await espera(movil ? 7000 : 11000);
      }
      /* Que no se juzgue un esqueleto (09/11/2026): con el ordenador cargado
         (el análisis del partido con ffmpeg) una pantalla seguía en «cargando»
         a los 11 s y los jueces puntuaron cajas grises. Hasta 40 s más. */
      for (let i = 0; i < 20; i++) {
        const cargando = (await envia("Runtime.evaluate", { expression: "!!document.querySelector('main .animate-pulse, main [aria-label=\"Cargando\"], main [aria-busy=\"true\"]')", returnByValue: true }))?.result?.value;
        if (!cargando) break;
        await espera(2000);
      }
      const v = (await envia("Runtime.evaluate", { expression: MIDE, returnByValue: true }))?.result?.value ?? {};
      /* Página entera hasta 3 pantallas de alto, para que se vea más que la cabecera. */
      /* Avisos flotantes (p. ej. «7 tareas atrasadas»): en una foto de página entera salen en mitad de la pantalla y los jueces los toman por parte de ella. */
      await envia("Runtime.evaluate", { expression: "document.querySelectorAll('[role=status][data-export-hide]').forEach(e => e.style.display = 'none')" });
      const alto = Math.min(movil ? 2500 : 3000, (await envia("Runtime.evaluate", { expression: "document.documentElement.scrollHeight", returnByValue: true }))?.result?.value ?? 1000);
      const foto = await envia("Page.captureScreenshot", { format: "jpeg", quality: 50, captureBeyondViewport: true, clip: { x: 0, y: 0, width: movil ? 390 : 1440, height: alto, scale: movil ? 1 : 0.6 } });
      if (foto?.data) fs.writeFileSync(path.join(carpeta, `${nombre}-${modo}.jpg`), Buffer.from(foto.data, "base64"));
      if (!movil) fs.writeFileSync(path.join(carpeta, `${nombre}.txt`), v.texto ?? "");
      fila[modo] = { contraste: v.malos ?? "?", ejemplos: v.ejemplos ?? [], errores: [...new Set(errores)].slice(0, 5), ...(movil && v.ancho > v.vista + 2 ? { desborde: `${v.ancho}/${v.vista}` } : {}) };
    }
    (medidas[g] ??= []).push(fila);
    console.log(g, r, JSON.stringify(fila.escritorio.errores), fila.movil.desborde ?? "");
  }
  for (const [g, filas] of Object.entries(medidas)) {
    const f = path.join(DIR, g, "medidas.json");
    const antes = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")).filter((x) => !filas.some((y) => y.ruta === x.ruta)) : [];
    fs.writeFileSync(f, JSON.stringify([...antes, ...filas], null, 1));
  }
  try { process.kill(chrome.pid); } catch {}
  spawn("taskkill", ["/T", "/F", "/PID", String(chrome.pid)], { stdio: "ignore", windowsHide: true });
  process.exit(0);
})();
