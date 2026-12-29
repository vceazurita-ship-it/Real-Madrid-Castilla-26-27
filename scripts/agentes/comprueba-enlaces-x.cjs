/*
 * ¿LLEVAN LOS ENLACES DE LAS IDEAS DE X A LO NUEVO? (04/12/2026)
 *
 * El analista: «revisa los enlaces de las cosas que añadimos de X, que no me
 * llevan correctamente a ver lo nuevo hecho». Abre cada `enlace` de x:ideas
 * en un Chrome sin ventana contra `next start -p 3124` (con la cookie del cuerpo
 * técnico, como captura-areas.cjs) y mira si el elemento `#x-idea-<id>` existe,
 * se ve (tiene tamaño, no está en un <details> cerrado ni oculto) y en cuánto
 * tarda. Sólo lee: toda petición que no sea GET se contesta «ok» sin salir.
 *
 *   node scripts/agentes/comprueba-enlaces-x.cjs [cuántas=20]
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
const CUANTAS = Number(process.argv[2] ?? 20);
const SOLO = process.argv[3] ?? "";

(async () => {
  require(path.join(RAIZ, "scripts", "cargador-ts.cjs"));
  const { entorno } = require(path.join(RAIZ, "scripts", "supabase-local.cjs"));
  for (const [k, v] of Object.entries(entorno() ?? {})) if (!process.env[k]) process.env[k] = v;
  const { leeDocs } = await import("file:///" + path.join(RAIZ, "scripts", "docs-base.mjs").replace(/\\/g, "/"));
  const ideas = ((await leeDocs(["x:ideas"]))["x:ideas"]?.ideas ?? [])
    .filter((i) => i.enlace)
    .sort((a, b) => String(b.anadidaEn ?? "").localeCompare(String(a.anadidaEn ?? "")))
    .slice(0, CUANTAS)
    .filter((i) => !SOLO || i.enlace.includes(SOLO));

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
  let errores = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.method === "Runtime.exceptionThrown") errores.push("EXC " + (d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text).split("\n").slice(0, 3).join(" ").slice(0, 400));
    if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errores.push("console " + d.params.args.map((a) => a.value ?? a.description).join(" ").split("\n").slice(0, 3).join(" ").slice(0, 400));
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

  const malos = [];
  for (const i of ideas) {
    const ancla = `x-idea-${i.id}`;
    errores = [];
    await envia("Page.navigate", { url: BASE + i.enlace });
    let estado = "no aparece";
    let t = 0;
    for (; t < 30; t++) {
      await espera(1000);
      const r = await envia("Runtime.evaluate", {
        returnByValue: true,
        expression: `(() => { const el = document.getElementById(${JSON.stringify(ancla)}); if (!el) return "no aparece"; const r = el.getBoundingClientRect(); if (el.closest("details:not([open])")) return "dentro de un desplegable cerrado"; if (!r.width || !r.height) return "existe pero no se ve (sin tamaño: pestaña o bloque oculto)"; return "ok"; })()`,
      });
      estado = r?.result?.value ?? "error";
      if (estado === "ok") break;
    }
    if (estado !== "ok") {
      const r = await envia("Runtime.evaluate", { returnByValue: true, expression: `[location.pathname + location.search + location.hash, [...document.querySelectorAll("[id^=x-idea-]")].map((e) => e.id.slice(7, 20)).join(","), (document.querySelector("main")?.innerText ?? "").slice(0, 160).replace(/\s+/g, " ")].join(" | ")` });
      estado += ` [${r?.result?.value ?? ""}]` + (errores.length ? `\n      ${[...new Set(errores)].slice(0, 4).join("\n      ")}` : "");
    }
    console.log(`${estado.startsWith("ok") ? "OK " : "MAL"} ${String(t + 1).padStart(2)} s · ${i.enlace} · ${String(i.titulo ?? "").slice(0, 60)}${estado === "ok" ? "" : ` → ${estado}`}`);
    if (estado !== "ok") malos.push({ id: i.id, enlace: i.enlace, estado });
  }
  fs.writeFileSync(path.join(RAIZ, ".cache", "enlaces-x.json"), JSON.stringify(malos, null, 1));
  try { process.kill(chrome.pid); } catch {}
  spawn("taskkill", ["/T", "/F", "/PID", String(chrome.pid)], { stdio: "ignore", windowsHide: true });
  console.log(`RESUMEN: ${ideas.length - malos.length} de ${ideas.length} enlaces llevan a lo nuevo`);
  process.exit(0);
})();
