/*
| Captura del grupo «ficha» para los jueces (05/12/2026): las 8 pestañas de
| la ficha de un jugador en /individual (Perfil, Seguimiento, Valoraciones,
| Área de mejora, Tendencia, Opta, Vídeos, Informe), en escritorio y móvil.
|
| Además de las fotos, MIDE lo que el analista vio («textos cortados, letras o
| números unos encima de otros»): por pestaña y aparato, los textos que se
| pisan (dos cajas de texto visibles que se tapan más de un 25 %) y los textos
| de un gráfico que se salen de él. Van en medidas.json y en solapes.txt.
|
|   node scripts/agentes/captura-ficha.cjs [Jugador]     (por defecto «Pol Fortuny»)
|
| Necesita `next start -p 3124` en marcha. Ojo en Git Bash: MSYS_NO_PATHCONV=1.
*/
const { spawn } = require("child_process");
const { createHmac } = require("crypto");
const fs = require("fs");
const path = require("path");

const RAIZ = path.resolve(__dirname, "..", "..");
const SALIDA = path.join(RAIZ, ".cache", "expertos", "areas", "ficha");
const PUERTO = 9481;
const JUGADOR = process.argv[2] || "Pol Fortuny";
const SOLO = process.argv.find((a) => a.startsWith("--solo="))?.slice(7).split(",");
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const PESTANAS = [
  ["perfil", "Perfil"],
  ["seguimiento", "Seguimiento"],
  ["valoraciones", "Valoraciones"],
  ["mejora", "Área de mejora"],
  ["tendencia", "Tendencia"],
  ["opta", "Opta"],
  ["videos", "Vídeos"],
  ["informe", "Informe"],
];

/* Se ejecuta en la página: los textos que se pisan y los que se salen de su gráfico, dentro de la ficha. */
const MIDE = function () {
  /* La ficha es una capa fija (sin role=dialog): la que contiene el botón de la pestaña «Área de mejora». */
  const tab = [...document.querySelectorAll("button,[role=tab]")].find((x) => x.innerText.trim().toLowerCase() === "área de mejora");
  let raiz = tab;
  while (raiz && raiz !== document.body && getComputedStyle(raiz).position !== "fixed") raiz = raiz.parentElement;
  raiz = raiz || document.body;
  const visible = (el) => {
    /* Lo de dentro de un <details> plegado (fuera de su <summary>) no se ve, aunque Chrome le dé posición. */
    const d = el.closest("details:not([open])");
    if (d && !el.closest("summary")) return false;
    for (let e = el; e && e !== document.documentElement; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) < 0.15) return false;
      if (e.classList?.contains("sr-only")) return false;
    }
    return true;
  };
  const cajas = [];
  /* HTML: cada nodo de texto con letras, por su Range (la caja real de las letras). */
  const tw = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    const t = n.textContent.trim();
    if (!t || !n.parentElement || n.parentElement.closest("svg") || !visible(n.parentElement)) continue;
    const r = document.createRange();
    r.selectNodeContents(n);
    for (const b of r.getClientRects()) if (b.width > 2 && b.height > 4) cajas.push({ t: t.slice(0, 40), b, svg: null, el: n.parentElement });
  }
  /* SVG: cada <text>. */
  for (const el of raiz.querySelectorAll("svg text")) {
    const t = el.textContent.trim();
    if (!t || !visible(el)) continue;
    const b = el.getBoundingClientRect();
    if (b.width > 2 && b.height > 4) cajas.push({ t: t.slice(0, 40), b, svg: el.closest("svg"), el });
  }
  const solapes = [];
  for (let i = 0; i < cajas.length; i++) {
    const a = cajas[i].b;
    for (let j = i + 1; j < cajas.length; j++) {
      const c = cajas[j].b;
      const w = Math.min(a.right, c.right) - Math.max(a.left, c.left);
      if (w <= 0) continue;
      const h = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top);
      if (h <= 0) continue;
      const menor = Math.min(a.width * a.height, c.width * c.height);
      if ((w * h) / menor < 0.25) continue;
      /* El mismo nodo partido en líneas, o un texto dentro de otro (padre-hijo), no cuenta. */
      if (cajas[i].el === cajas[j].el || cajas[i].el.contains(cajas[j].el) || cajas[j].el.contains(cajas[i].el)) continue;
      solapes.push(`«${cajas[i].t}» × «${cajas[j].t}» (y=${Math.round(a.top + scrollY)})`);
      if (solapes.length >= 40) break;
    }
    if (solapes.length >= 40) break;
  }
  const cortados = [];
  for (const c of cajas) {
    if (!c.svg) continue;
    const s = c.svg.getBoundingClientRect();
    const fuera = Math.max(s.left - c.b.left, c.b.right - s.right, s.top - c.b.top, c.b.bottom - s.bottom);
    if (fuera > 3 && getComputedStyle(c.svg).overflow !== "visible") cortados.push(`«${c.t}» sale ${Math.round(fuera)} px de su gráfico`);
    if (cortados.length >= 30) break;
  }
  /* HTML recortado sin puntos suspensivos (un texto partido a la fuerza). */
  for (const el of raiz.querySelectorAll("*")) {
    if (el.childElementCount || !el.textContent.trim() || !visible(el)) continue;
    const cs = getComputedStyle(el);
    /* También los de «…»: el analista no quiere textos cortados (05/12/2026). */
    if (el.scrollWidth > el.clientWidth + 2 && cs.overflowX !== "visible") cortados.push(`«${el.textContent.trim().slice(0, 40)}» ${cs.textOverflow === "ellipsis" ? "cortado con «…»" : "recortado"} (${el.scrollWidth - el.clientWidth} px)`);
    if (cortados.length >= 40) break;
  }
  return { solapes, cortados };
};

(async () => {
  fs.mkdirSync(SALIDA, { recursive: true });
  const env = Object.fromEntries(fs.readFileSync(path.join(RAIZ, ".env.local"), "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).replace(/^["']|["']$/g, "")]; }));
  const cuerpo = `admin.${Date.now() + 6 * 3_600_000}`;
  const cookie = `${cuerpo}.${createHmac("sha256", `admin:${env.QUINIELA_SECRET ?? env.SUPABASE_SERVICE_ROLE_KEY}`).update(cuerpo).digest("base64url")}`;
  const perfil = path.join(RAIZ, ".cache", "expertos", "perfil-ficha");
  fs.rmSync(perfil, { recursive: true, force: true });
  const chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", "--remote-debugging-port=" + PUERTO, "--user-data-dir=" + perfil, "about:blank"], { stdio: "ignore", windowsHide: true });
  let ws;
  for (let i = 0; i < 40 && !ws; i++) { await espera(400); try { const l = await (await fetch(`http://127.0.0.1:${PUERTO}/json`)).json(); const p = l.find((x) => x.type === "page"); if (p) ws = new WebSocket(p.webSocketDebuggerUrl); } catch {} }
  await new Promise((r) => ws.addEventListener("open", r));
  let id = 0; const pend = new Map(); let errores = [];
  ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result ?? m.error); pend.delete(m.id); } if (m.method === "Runtime.exceptionThrown") errores.push(m.params.exceptionDetails.exception?.description?.slice(0, 200)); });
  const envia = (method, params = {}) => new Promise((r) => { const n = ++id; pend.set(n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  const js = async (expr) => (await envia("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true }))?.result?.value;
  await envia("Runtime.enable"); await envia("Page.enable");
  await envia("Network.setCookie", { name: "admin_sesion", value: cookie, url: "http://127.0.0.1:3124" });
  const hoy = new Date().toLocaleString("sv-SE", { timeZone: "Europe/Madrid" }).slice(0, 10);
  await envia("Page.addScriptToEvaluateOnNewDocument", { source: `try{localStorage.setItem("rmcf:aviso-base-datos","${hoy}")}catch(e){};addEventListener("DOMContentLoaded",()=>{const s=document.createElement("style");s.textContent="[data-sonner-toaster]{display:none!important}";document.head.appendChild(s)})` });

  const abreFicha = async () => {
    for (let i = 0; i < 60; i++) { await espera(1500); if (await js(`[...document.querySelectorAll("button")].some((x) => x.innerText.trim().startsWith(${JSON.stringify(JUGADOR)}))`)) break; }
    for (let k = 0; k < 6; k++) {
      await js(`[...document.querySelectorAll("button")].find((x) => x.innerText.trim().startsWith(${JSON.stringify(JUGADOR)}))?.click()`);
      await espera(2500);
      if (await js(`[...document.querySelectorAll("button")].some((x) => x.innerText.trim().toLowerCase() === "área de mejora")`)) return true;
    }
    return false;
  };
  const textoFicha = `(() => { let t = [...document.querySelectorAll("button,[role=tab]")].find((x) => x.innerText.trim().toLowerCase() === "área de mejora"); while (t && t !== document.body && getComputedStyle(t).position !== "fixed") t = t.parentElement; return (t || document.body).innerText; })()`;

  const medidas = [];
  const lineas = [];
  for (const movil of [false, true]) {
    const alto = movil ? 6000 : 4200;
    await envia("Emulation.setDeviceMetricsOverride", movil ? { width: 390, height: alto, deviceScaleFactor: 1, mobile: true } : { width: 1440, height: alto, deviceScaleFactor: 1, mobile: false });
    if (movil) await envia("Emulation.setTouchEmulationEnabled", { enabled: true });
    await envia("Page.navigate", { url: "http://127.0.0.1:3124/individual" });
    if (!(await abreFicha())) { console.log("no se abre la ficha de", JUGADOR); process.exit(1); }
    for (const [clave, rotulo] of PESTANAS) {
      if (SOLO && !SOLO.includes(clave)) continue;
      errores = [];
      await js(`[...document.querySelectorAll("button,[role=tab]")].find((x) => x.innerText.trim().toLowerCase().startsWith(${JSON.stringify(rotulo.toLowerCase())}))?.click()`);
      /* Hasta que no quede «Cargando…»/«Leyendo…» ni nada girando (o 40 s). */
      for (let k = 0; k < 20; k++) { await espera(2000); if (!(await js(`(() => { const t = ${textoFicha}; return /Cargando|Leyendo/.test(t) || false; })()`))) break; }
      await espera(2500);
      const m = await js(`(${MIDE.toString()})()`);
      const ancho = await js("document.documentElement.scrollWidth");
      const f = await envia("Page.captureScreenshot", { format: "jpeg", quality: 55, clip: { x: 0, y: 0, width: movil ? 390 : 1440, height: alto, scale: movil ? 1 : 0.6 } });
      fs.writeFileSync(path.join(SALIDA, `ficha-${clave}-${movil ? "movil" : "escritorio"}.jpg`), Buffer.from(f.data, "base64"));
      if (!movil) fs.writeFileSync(path.join(SALIDA, `ficha-${clave}.txt`), String(await js(textoFicha)).replace(/\n{3,}/g, "\n\n").slice(0, 14000));
      const r = { pestana: rotulo, aparato: movil ? "móvil 390" : "escritorio 1440", desborde: movil ? Math.max(0, ancho - 390) : 0, errores: errores.slice(0, 5), solapes: m?.solapes ?? [], cortados: m?.cortados ?? [] };
      medidas.push(r);
      lineas.push(`## ${rotulo} · ${r.aparato}: ${r.solapes.length} solapes, ${r.cortados.length} cortados${r.desborde ? `, desborda ${r.desborde} px` : ""}${r.errores.length ? `, ${r.errores.length} errores` : ""}`, ...r.solapes.map((x) => `  solape ${x}`), ...r.cortados.map((x) => `  cortado ${x}`));
      console.log(rotulo, r.aparato, "solapes", r.solapes.length, "cortados", r.cortados.length, "errores", r.errores.length);
    }
  }
  fs.writeFileSync(path.join(SALIDA, "medidas.json"), JSON.stringify(medidas, null, 1));
  fs.writeFileSync(path.join(SALIDA, "solapes.txt"), lineas.join("\n") + "\n");
  chrome.kill();
  spawn("taskkill", ["/T", "/F", "/PID", String(chrome.pid)], { stdio: "ignore", windowsHide: true });
  process.exit(0);
})();
