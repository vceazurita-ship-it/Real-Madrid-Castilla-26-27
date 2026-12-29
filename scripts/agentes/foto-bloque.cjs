/*
 * FOTO DE UN BLOQUE DE UNA PANTALLA (04/12/2026)
 *
 * Abre la ruta contra `next start -p 3124` con la cookie del cuerpo técnico,
 * baja hasta que aparece el selector, opcionalmente pulsa un botón por su texto
 * y guarda la foto de ese bloque (escritorio 1440 o móvil 390). Sólo lee.
 *
 *   node scripts/agentes/foto-bloque.cjs <ruta> "<selector css>" <salida.jpg> [movil] [texto del botón a pulsar]
 */
const { spawn } = require("child_process");
const { createHmac } = require("crypto");
const fs = require("fs");
const path = require("path");

const RAIZ = path.join(__dirname, "..", "..");
const BASE = "http://127.0.0.1:3124";
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const PUERTO = 9400 + (process.pid % 500);
const PERFIL = path.join(RAIZ, ".cache", "expertos", `perfil-chrome-${PUERTO}`);
const { apuntaChrome } = require("./perfil-temporal.cjs").preparaPerfil(PERFIL);
const [ruta, selector, salida, modo, boton] = process.argv.slice(2);
const movil = modo === "movil";

(async () => {
  const env = Object.fromEntries(
    fs.readFileSync(path.join(RAIZ, ".env.local"), "utf8").split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i), l.slice(i + 1).replace(/^["']|["']$/g, "")];
    }),
  );
  const cuerpo = `admin.${Date.now() + 6 * 3_600_000}`;
  const cookie = `${cuerpo}.${createHmac("sha256", `admin:${env.QUINIELA_SECRET ?? env.SUPABASE_SERVICE_ROLE_KEY}`).update(cuerpo).digest("base64url")}`;
  const chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", "--remote-debugging-port=" + PUERTO, "--window-size=1440,1000", "--user-data-dir=" + PERFIL, "about:blank"], { stdio: "ignore", windowsHide: true });
  apuntaChrome(chrome);
  let ws;
  for (let i = 0; i < 40 && !ws; i++) {
    await espera(500);
    try {
      const l = await (await fetch(`http://127.0.0.1:${PUERTO}/json`)).json();
      const p = l.find((x) => x.type === "page");
      if (p) ws = new WebSocket(p.webSocketDebuggerUrl);
    } catch {}
  }
  let n = 0;
  const pend = new Map();
  const envia = (method, params = {}) => new Promise((res) => { const k = ++n; pend.set(k, res); ws.send(JSON.stringify({ id: k, method, params })); });
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id && pend.has(d.id)) { pend.get(d.id)(d.result ?? d.error); pend.delete(d.id); }
    if (d.method === "Fetch.requestPaused") {
      const r = d.params.request;
      if (!["GET", "HEAD", "OPTIONS"].includes(r.method)) envia("Fetch.fulfillRequest", { requestId: d.params.requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "application/json" }], body: Buffer.from('{"success":true,"ok":true}').toString("base64") });
      else envia("Fetch.continueRequest", { requestId: d.params.requestId });
    }
  };
  await new Promise((r) => (ws.onopen = r));
  await envia("Page.enable");
  await envia("Runtime.enable");
  await envia("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
  await envia("Network.setCookie", { name: "admin_sesion", value: cookie, url: BASE });
  /* Sin el aviso diario de administrador ni los avisos flotantes encima del bloque (revisión 04/12: tapaban la foto de la sala). */
  const hoy = new Date().toLocaleString("sv-SE", { timeZone: "Europe/Madrid" }).slice(0, 10);
  await envia("Page.addScriptToEvaluateOnNewDocument", { source: `try{localStorage.setItem("rmcf:aviso-base-datos","${hoy}")}catch(e){};addEventListener("DOMContentLoaded",()=>{const s=document.createElement("style");s.textContent="[data-sonner-toaster]{display:none!important}";document.head.appendChild(s)})` });
  if (movil) {
    await envia("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await envia("Emulation.setTouchEmulationEnabled", { enabled: true });
  } else await envia("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
  await envia("Page.navigate", { url: BASE + ruta });
  await espera(6000);
  let hay = false;
  for (let k = 0; k < 90 && !hay; k++) {
    hay = (await envia("Runtime.evaluate", { returnByValue: true, expression: `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (el) { el.scrollIntoView({ block: "start" }); return true; } window.scrollBy(0, 900); return false; })()` }))?.result?.value;
    await espera(1200);
  }
  if (!hay) {
    const info = (await envia("Runtime.evaluate", { returnByValue: true, expression: `[document.documentElement.scrollHeight, scrollY, [...document.querySelectorAll("section[aria-label]")].map((s) => s.getAttribute("aria-label")).join(" | ").slice(0, 900), /se ha roto/i.test(document.body.innerText)].join(" · ")` }))?.result?.value;
    console.log("NO APARECE", selector, "·", info);
    process.exit(1);
  }
  /* Que termine de cargar (el bloque «Leyendo…» mide poco): hasta 3 minutos. */
  for (let k = 0; k < 90; k++) {
    const alto = (await envia("Runtime.evaluate", { returnByValue: true, expression: `document.querySelector(${JSON.stringify(selector)})?.getBoundingClientRect().height ?? 0` }))?.result?.value ?? 0;
    if (alto > 300) break;
    await espera(2000);
  }
  if (boton) {
    await envia("Runtime.evaluate", { expression: `(() => { const el = document.querySelector(${JSON.stringify(selector)}); const b = [...el.querySelectorAll("button")].find((x) => x.textContent.includes(${JSON.stringify(boton)})); b?.click(); })()` });
    await espera(1500);
  }
  await espera(4000);
  const r = (await envia("Runtime.evaluate", { returnByValue: true, expression: `(() => { const b = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return { x: b.x + scrollX, y: b.y + scrollY, w: b.width, h: b.height }; })()` }))?.result?.value;
  const foto = await envia("Page.captureScreenshot", { format: "jpeg", quality: 70, captureBeyondViewport: true, clip: { x: r.x, y: r.y, width: r.w, height: Math.min(r.h, 4000), scale: movil ? 1 : 0.8 } });
  fs.writeFileSync(salida, Buffer.from(foto.data, "base64"));
  console.log("FOTO", salida, Math.round(r.w), "×", Math.round(r.h));
  try { process.kill(chrome.pid); } catch {}
  spawn("taskkill", ["/T", "/F", "/PID", String(chrome.pid)], { stdio: "ignore", windowsHide: true });
  process.exit(0);
})();
