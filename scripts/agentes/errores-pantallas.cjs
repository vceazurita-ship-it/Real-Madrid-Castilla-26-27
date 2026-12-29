/*
 * ¿SE ROMPE ALGUNA PANTALLA AL CARGAR ENTERA? (04/12/2026)
 *
 * revisa-diseno.cjs mide la pantalla nada más cargar; algunos bloques pesados
 * sólo se montan al bajar (useAsoma) y un fallo suyo («Cannot access … before
 * initialization») rompía «Cómo juega» sin que nadie lo viera. Esto abre cada
 * ruta contra `next start -p 3124` con la cookie del cuerpo técnico, baja hasta
 * el final poco a poco, espera y apunta las excepciones, los console.error y
 * si sale «Esta pantalla se ha roto». Sólo lee (lo que no sea GET se contesta
 * «ok» sin salir).
 *
 *   node scripts/agentes/errores-pantallas.cjs /rivals /scout-rival-collective …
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
const RUTAS = process.argv.slice(2).filter((a) => a.startsWith("/"));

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
  let errores = [];
  const envia = (method, params = {}) => new Promise((res) => { const k = ++n; pend.set(k, res); ws.send(JSON.stringify({ id: k, method, params })); });
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.method === "Runtime.exceptionThrown") errores.push("EXC " + String(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text).split("\n").slice(0, 2).join(" ").slice(0, 300));
    if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errores.push("console " + d.params.args.map((a) => a.value ?? a.description).join(" ").split("\n").slice(0, 2).join(" ").slice(0, 300));
    if (d.id && pend.has(d.id)) { pend.get(d.id)(d.result ?? d.error); pend.delete(d.id); }
    if (d.method === "Fetch.requestPaused") {
      const r = d.params.request;
      if (!["GET", "HEAD", "OPTIONS"].includes(r.method)) envia("Fetch.fulfillRequest", { requestId: d.params.requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "application/json" }], body: Buffer.from('{"success":true,"ok":true}').toString("base64") });
      else envia("Fetch.continueRequest", { requestId: d.params.requestId });
    }
  };
  await new Promise((r) => (ws.onopen = r));
  await envia("Runtime.enable");
  await envia("Page.enable");
  await envia("Fetch.enable", { patterns: [{ urlPattern: "*" }] });
  await envia("Network.setCookie", { name: "admin_sesion", value: cookie, url: BASE });
  let malas = 0;
  for (const r of RUTAS) {
    errores = [];
    await envia("Page.navigate", { url: BASE + r });
    await espera(6000);
    for (let k = 0; k < 14; k++) {
      await envia("Runtime.evaluate", { expression: "window.scrollBy(0, 900)" });
      await espera(1200);
    }
    await espera(6000);
    const roto = (await envia("Runtime.evaluate", { returnByValue: true, expression: "/se ha roto/i.test(document.body.innerText)" }))?.result?.value;
    const utiles = [...new Set(errores)].filter((e) => !/Failed to load resource|favicon|net::ERR/i.test(e));
    const mal = roto || utiles.some((e) => e.startsWith("EXC") || /Error|Cannot|undefined|is not/i.test(e));
    if (mal) malas++;
    console.log(`${mal ? "MAL" : "OK "} ${r}${roto ? " · «se ha roto»" : ""}${utiles.length ? "\n      " + utiles.slice(0, 4).join("\n      ") : ""}`);
  }
  try { process.kill(chrome.pid); } catch {}
  spawn("taskkill", ["/T", "/F", "/PID", String(chrome.pid)], { stdio: "ignore", windowsHide: true });
  console.log(`RESUMEN: ${RUTAS.length - malas} de ${RUTAS.length} pantallas sin errores`);
  process.exit(0);
})();
