/**
 * CONSULTAS A OPTA DESDE EL CHROME DEL CLUB (24/11/2026).
 *
 * Lo mínimo para preguntar a ProVision (SSQL por /dp-proxy) y pedir el vídeo
 * de un momento (/vod-url) desde la pestaña de Opta del Chrome del club
 * (puerto 9335, perfil rmcf-opta, con su sesión: no se teclea contraseña).
 * Lo usa scripts/opta-clips-jugador.mjs; los scripts de antes llevan su copia.
 *
 *   const opta = await conectaOpta();          // null si no hay pestaña viva
 *   const t = await opta.consulta(sql, { sseas: [id] }, "team t");
 *   const url = await opta.video({ partido, fecha, parte, segundo, tipo }, antes, despues);
 *   opta.cierra();
 */
export const PUERTO_OPTA = 9335;

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function pestanas() {
  try {
    return await (await fetch(`http://127.0.0.1:${PUERTO_OPTA}/json/list`)).json();
  } catch {
    return null;
  }
}

export async function conectaOpta() {
  /* 30/12/2026: el testigo, ANTES de conectar: así el recogedor de otro script que acaba no cierra este Chrome mientras conectamos. */
  (await import("./chrome-ventana.cjs")).default.usaChrome(PUERTO_OPTA);
  const lista = ((await pestanas()) ?? []).filter((t) => t.type === "page" && t.url.includes("trumedia")).reverse();
  for (const p of lista) {
    const ws = new WebSocket(p.webSocketDebuggerUrl);
    try {
      await new Promise((ok, mal) => {
        ws.onopen = ok;
        ws.onerror = mal;
        setTimeout(() => mal(new Error("sin conexión")), 10_000);
      });
    } catch {
      continue;
    }
    let n = 0;
    const pendientes = new Map();
    ws.onmessage = (m) => {
      const d = JSON.parse(m.data);
      pendientes.get(d.id)?.(d);
      pendientes.delete(d.id);
    };
    ws.onclose = () => {
      for (const r of pendientes.values()) r({ error: { message: "conexión cerrada" } });
      pendientes.clear();
    };
    const evalua = (expr, tope = 240_000) =>
      new Promise((ok) => {
        const i = ++n;
        const t = setTimeout(() => {
          pendientes.delete(i);
          ok({ error: { message: `la pestaña de Opta no contesta en ${tope / 1000} s` } });
        }, tope);
        pendientes.set(i, (d) => {
          clearTimeout(t);
          ok(d);
        });
        if (ws.readyState !== 1) {
          clearTimeout(t);
          pendientes.delete(i);
          ok({ error: { message: "conexión cerrada" } });
          return;
        }
        ws.send(JSON.stringify({ id: i, method: "Runtime.evaluate", params: { expression: expr, awaitPromise: true, returnByValue: true } }));
      });
    const vive = await evalua("1", 10_000);
    if (vive.error) {
      ws.close();
      continue;
    }

      /* 29/12/2026: la ventana a su sitio (pequeña, abajo a la derecha), por si Chrome ya estaba abierto. */
      {
        const mandaCdp = (method, params = {}) => new Promise((ok, mal) => { const i = ++n; const t = setTimeout(() => { pendientes.delete(i); mal(new Error(method)); }, 10_000); pendientes.set(i, (d) => { clearTimeout(t); if (d.error) mal(new Error(d.error.message)); else ok(d.result); }); ws.send(JSON.stringify({ id: i, method, params })); });
        await (await import("./chrome-ventana.cjs")).default.colocaVentana(mandaCdp);
      }

    const pide = async (ruta, cuerpo) => {
      const d = await evalua(
        `fetch(${JSON.stringify(ruta)}, ${JSON.stringify({ method: cuerpo ? "POST" : "GET", headers: { "Content-Type": "application/json" }, body: cuerpo ? JSON.stringify(cuerpo) : undefined })}).then(async (r) => [r.status, r.headers.get("content-type") || "", await r.text()]).catch((e) => [0, "", String(e)])`,
      );
      const [status, tipo, texto] = d.result?.result?.value ?? [0, "", d.error?.message ?? ""];
      return { status, tipo, texto };
    };

    return herramientas(pide, () => ws.close());
  }
  return conectaOptaConClave();
}

/*
| OPTA SIN EL CHROME DEL CLUB (02/12/2026, el analista: «que tras el partido se
| lance ese proceso y si puede ser sin tener que tener encendido el ordenador
| del club»). Si no hay pestaña de Opta viva y están OPTA_USUARIO y OPTA_CLAVE
| (secretos de GitHub, como el directo), se entra con usuario y contraseña y
| las mismas consultas viajan con la galleta de la sesión. Así los scripts de
| clips pueden correr en GitHub Actions. Sin los secretos, null como antes.
*/
const SITIO_OPTA = "https://realmadrid.opta.trumediasports.com";

async function conectaOptaConClave() {
  const usuario = process.env.OPTA_USUARIO;
  const clave = process.env.OPTA_CLAVE;
  if (!usuario || !clave) return null;

  let galletas = "";
  const guardaGalletas = (r) => {
    const nuevas = typeof r.headers.getSetCookie === "function" ? r.headers.getSetCookie() : [];
    if (!nuevas.length) return;
    const tarro = new Map(galletas.split("; ").filter(Boolean).map((c) => [c.split("=")[0], c]));
    for (const c of nuevas) {
      const par = c.split(";")[0];
      tarro.set(par.split("=")[0], par);
    }
    galletas = [...tarro.values()].join("; ");
  };

  const entra = await fetch(`${SITIO_OPTA}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: usuario, password: clave, pathSite: "soccer" }),
    redirect: "manual",
  }).catch(() => null);
  if (!entra) return null;
  guardaGalletas(entra);

  const pide = async (ruta, cuerpo) => {
    try {
      const r = await fetch(`${SITIO_OPTA}${ruta}`, {
        method: cuerpo ? "POST" : "GET",
        headers: { "Content-Type": "application/json", cookie: galletas },
        body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      });
      guardaGalletas(r);
      return { status: r.status, tipo: r.headers.get("content-type") || "", texto: await r.text() };
    } catch (e) {
      return { status: 0, tipo: "", texto: String(e) };
    }
  };

  const yo = await pide("/useraccount");
  if (yo.status !== 200) return null;
  console.log("Dentro de Opta con usuario y contraseña (sin el Chrome del club).");
  return herramientas(pide, () => {});
}

/** Consultas, temporada y vídeo sobre un `pide(ruta, cuerpo)` (Chrome del club o usuario y contraseña). */
function herramientas(pide, cierra) {
  const consulta = async (statement, f, tabla) => {
    const descriptor = JSON.stringify({
      namespaces: ["f", "pc"], sport: "SOCCER", siteName: "realmadrid", f,
      pc: { sgbps: "totals", ssv: "totals", strp: "standard", stc: ["total"], pcspco: [] },
      queryByGameCheck: true, restrictiveEventCheck: true,
    });
    const r = await pide("/dp-proxy", { format: "MIXED", statement, descriptor, entityData: { modalIdClause: "TRUE", entityClause: "TRUE", entityTable: tabla }, site: "realmadrid" });
    if (r.status === 401 || r.status === 403 || (r.status === 200 && !r.tipo.includes("json"))) throw Object.assign(new Error("la sesión de Opta ha caducado"), { sesion: true });
    if (r.status !== 200) throw new Error(`Opta rechaza la consulta (${r.status}): ${r.texto.slice(0, 200)}`);
    const j = JSON.parse(r.texto);
    const d = j._data ?? j;
    return { cols: d.header.map((h) => h.columnId), filas: d.rows.map((f) => f.map((v) => (Array.isArray(v) ? v[1] : v))) };
  };

  /** La temporada de una competición (por nombre, sin tildes). */
  const temporada = async (liga = "Primera División RFEF") => {
    const r = await pide("/dp/descriptor/query?name=queryFindSeasons&isOpponent=false&reportType=summary&site=realmadrid");
    const filas = JSON.parse(r.texto)._data.rows;
    const llano = (v) => String(v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const t = filas.filter((x) => llano(x[3]) === llano(liga)).sort((a, b) => String(b[5]).localeCompare(String(a[5])))[0];
    if (!t) throw new Error(`No encuentro ${liga} en Opta.`);
    return t[0];
  };

  /** El HLS de un momento, como lo pide el reproductor de ProVision. Si no acepta el tipo, «Pass». */
  const video = async (a, antes, despues, playType = a.tipo || "Pass") => {
    const cuerpo = {
      period: a.parte, gameClock: a.segundo, gameDate: a.fecha, playType, gameId: a.partido,
      numberOfPeriods: 2, periodLength: 45, preEventOffset: -antes, postEventOffset: despues, eventMetaData: {},
    };
    const r = await pide("/vod-url", cuerpo);
    if (r.status === 401 || r.status === 403) return { sesion: true };
    try {
      const j = r.status === 200 ? JSON.parse(r.texto) : null;
      if (j?.url) return { url: j.url };
    } catch {
      if (/login|sign in/i.test(r.texto)) return { sesion: true };
    }
    return playType !== "Pass" ? video(a, antes, despues, "Pass") : { error: `sin vídeo (${r.status})` };
  };


  return { consulta, temporada, video, cierra };
}

/** Abre el Chrome de Opta con su perfil si está cerrado (la sesión vive en el perfil). */
export async function abreChromeOpta() {
  (await import("./chrome-ventana.cjs")).default.usaChrome(PUERTO_OPTA);
  if ((await pestanas())?.some((t) => t.type === "page" && t.url.includes("trumedia"))) return true;
  const fs = await import("node:fs");
  const { spawn } = await import("node:child_process");
  const chrome = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find((r) => fs.existsSync(r));
  if (!chrome) return false;
  /* 29/12/2026: Chrome ya abierto pero sin la pestaña de Opta → pestaña nueva en su ventana (relanzar chrome.exe abría otra ventana grande). */
  const cv = (await import("./chrome-ventana.cjs")).default;
  if (await pestanas()) {
    const nueva = await fetch(`http://127.0.0.1:${PUERTO_OPTA}/json/new?https://realmadrid.opta.trumediasports.com/soccer/league-tables`, { method: "PUT" }).then((r) => r.json()).catch(() => null);
    cv.apuntaPestana(PUERTO_OPTA, nueva?.id);
  } else if (cv.marcaLanzado(PUERTO_OPTA) ?? true) spawn(chrome, [`--remote-debugging-port=${PUERTO_OPTA}`, `--user-data-dir=${process.env.LOCALAPPDATA}\\rmcf-opta`, "--no-first-run", "--no-default-browser-check", ...(await import("./chrome-ventana.cjs")).default.banderasVentana("1500,950"), "https://realmadrid.opta.trumediasports.com/soccer/league-tables"], { stdio: "ignore", detached: true }).unref();
  for (let i = 0; i < 40; i++) {
    if ((await pestanas())?.some((t) => t.type === "page" && t.url.includes("trumedia"))) {
      await espera(8000);
      return true;
    }
    await espera(1000);
  }
  return false;
}
