/**
 * NUESTROS PARTIDOS DE WYSCOUT A HUDL, SOLOS (29/12/2026).
 *
 *   node scripts/wyscout-a-hudl.mjs                 → los pendientes de los últimos 10 días
 *   node scripts/wyscout-a-hudl.mjs --fecha 2026-12-20
 *   node scripts/wyscout-a-hudl.mjs --en-seco       → dice qué mandaría, no manda nada
 *
 * El analista: «ya está en wys el partido de huesca castilla mándalo
 * directamente tú a hudl y deja ese proceso automático que se lance cada 6
 * horas tras cada partido nuestro». El análisis del partido (robos, pérdidas,
 * banda, faltas, goles, ABP) sale del timeline de la copia de Wyscout en Hudl
 * («AAAA-MM-DD Local - Visitante x - y»); hasta ahora esa copia la mandaba una
 * persona desde Wyscout con «Copiar vídeo a Hudl».
 *
 * Es el mismo botón, sin ratón: la plataforma de Wyscout llama a
 *   GET  rest.wyscout.com/v2/contentintegration/sendvideo/get_hudl_teams
 *   POST rest.wyscout.com/v2/contentintegration/sendvideo
 *        { matchId, teamId, hudlUserId, xmlTypes: ["player","team"], versionType: "0", visibility: "public" }
 * con el token de la sesión. Todo se ejecuta DENTRO de la página: el token no
 * sale de Chrome ni se escribe en ningún sitio.
 *
 * Orden de cada pasada (la lanza clips-al-dia.cmd, tarea «Clips 6h»):
 *   1. Calendario del Castilla: partidos jugados hace más de 2,5 h y menos de
 *      10 días que no estén «hechos» en .cache/wyscout/a-hudl.json. Sin
 *      pendientes no se abre Chrome.
 *   2. Hudl (hudl-partido.mjs --ver): si la copia con timeline ya está (la
 *      mandó alguien a mano o una pasada anterior), hecho.
 *   3. Wyscout: el partido en Primera RFEF por fecha. Sin eventos todavía, se
 *      espera (el timeline saldría vacío); a los 5 días se manda igual, sólo
 *      el vídeo. Con eventos, se copia con las dos sesiones (jugador y equipo).
 *   4. Hudl tarda en procesar la copia: la siguiente pasada la confirma. Si a
 *      las 24 h sigue sin aparecer, se vuelve a mandar una vez.
 *   5. Confirmado en Hudl, el vigía (partidoSolo) pide él solo el análisis
 *      del partido si aún no hay carpeta «Jnn …» en PARTIDOS/ANALISIS.
 *
 * Termina con «RESUMEN: …». Códigos: 0 hecho o nada pendiente, 3 esperando
 * (eventos de Wyscout o que Hudl procese), 2 la sesión no entra, 7 Chrome
 * ocupado, 1 otro fallo.
 */

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);

const EQUIPO_HUDL = "363689"; /* Castilla en Hudl */
const COMPETICION = "-602"; /* Primera RFEF en el motor de Wyscout */
const DIAS_ATRAS = 10;
const DIAS_SIN_EVENTOS = 5;
const REENVIO_MS = 24 * 3_600_000;

const ESTADO = path.join(RAIZ, ".cache", "wyscout", "a-hudl.json");

const arg = (n) => {
  const i = process.argv.indexOf(`--${n}`);

  return i > 0 ? process.argv[i + 1] : null;
};

const EN_SECO = process.argv.includes("--en-seco");
const FECHA = arg("fecha");

const espera = (ms) => new Promise((r) => setTimeout(r, ms));

const leeEstado = () => {
  try {
    return JSON.parse(fs.readFileSync(ESTADO, "utf8"));
  } catch {
    return { partidos: {} };
  }
};

/* Se relee antes de escribir y sólo se tocan las fechas de esta pasada (la
   espera del Chrome puede ser larga); a un temporal y se renombra. */
const tocadas = new Set();

const guardaEstado = (e) => {
  const ahora = leeEstado();

  for (const f of tocadas) if (e.partidos[f]) ahora.partidos[f] = { ...ahora.partidos[f], ...e.partidos[f] };

  fs.mkdirSync(path.dirname(ESTADO), { recursive: true });
  fs.writeFileSync(`${ESTADO}.tmp`, JSON.stringify(ahora, null, 2), "utf8");
  fs.renameSync(`${ESTADO}.tmp`, ESTADO);
};

function fin(codigo, texto) {
  console.log(`RESUMEN: ${texto}`);
  process.exitCode = codigo;
}

/* ------------------------------------------------------------------ */
/*  1. LOS PARTIDOS QUE TOCAN                                          */
/* ------------------------------------------------------------------ */

async function pendientes(estado) {
  const { leeDoc } = await import("./docs-base.mjs");
  require("./cargador-ts.cjs");
  const { ordenaPartidos, comoNuestro } = require("../lib/castilla/calendario.ts");

  const doc = await leeDoc("castilla:calendario");
  const partidos = ordenaPartidos((doc?.data ?? doc)?.partidos ?? []).map(comoNuestro);

  const ahora = Date.now();

  return partidos
    .filter((p) => {
      const t = Date.parse(p.cuando);

      if (FECHA) return p.cuando.slice(0, 10) === FECHA;

      return p.jugado && t < ahora - 2.5 * 3_600_000 && t > ahora - DIAS_ATRAS * 86_400_000;
    })
    .filter((p) => FECHA || !estado.partidos[p.cuando.slice(0, 10)]?.hecho)
    .map((p) => ({ fecha: p.cuando.slice(0, 10), cuando: p.cuando, rival: p.rival, jornada: p.jornada }));
}

/* ------------------------------------------------------------------ */
/*  2. ¿YA ESTÁ EN HUDL CON TIMELINE?                                  */
/* ------------------------------------------------------------------ */

function enHudl(fecha) {
  const r = spawnSync(process.execPath, [path.join(RAIZ, "scripts", "hudl-partido.mjs"), "--fecha", fecha, "--ver"], {
    cwd: RAIZ,
    encoding: "utf8",
    timeout: 15 * 60_000,
  });

  const resumen = (/RESUMEN: (.*)/.exec(r.stdout ?? "") || [])[1] ?? (r.stderr ?? "").trim().split("\n").pop();

  return { codigo: r.status, resumen };
}

/* ------------------------------------------------------------------ */
/*  3. COPIAR DESDE WYSCOUT                                            */
/* ------------------------------------------------------------------ */

/* Dentro de la página: busca el partido y, si se pide, lo copia. Devuelve sólo datos del partido. */
const EN_LA_PAGINA = (fecha, mandar, sinEventosVale) => `
  const motor = async (consulta) => {
    const r = await fetch("/app/aengine-service.php", {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8", "X-Requested-With": "XMLHttpRequest" },
      body: "query=" + encodeURIComponent(JSON.stringify(consulta)),
    });
    try { return await r.json(); } catch { return null; }
  };

  let partido = null;
  for (let pagina = 1; pagina <= 4 && !partido; pagina++) {
    const p = { key: 0, competitionId: ${JSON.stringify(COMPETICION)}, future_matches: 0 };
    p["aenavi@page"] = pagina;
    const j = await motor({ obj: "match", act: "list.competition", params: p });
    if (!j || !j.list) return { error: "la lista de partidos de Wyscout no contesta" };
    partido = j.list.find((x) => String(x.data || "").slice(0, 10) === ${JSON.stringify(fecha)} && /Real Madrid Castilla/i.test(x.title || ""));
    if (!j.list.length || String(j.list[j.list.length - 1].data || "") < ${JSON.stringify(fecha)}) break;
  }
  if (!partido) return { noEsta: true };

  const info = { id: Number(partido.objId), titulo: partido.title, eventos: Boolean(partido.hasEvents) };
  if (!${mandar}) return info;
  if (!info.eventos && !${sinEventosVale}) return { ...info, esperando: true };

  const rest = window.ui && ui.directives && ui.directives.REST_API_ROOT;
  const token = window.ae && window.ae.getAccessToken && window.ae.getAccessToken();
  if (!rest || !token) return { ...info, error: "la plataforma no da el token" };

  let hudlId = localStorage.getItem("hudl_id") || "";
  if (!hudlId) { const a = await motor({ obj: "auth0", act: "decode.jwt" }); hudlId = (a && a.hudlId) || ""; }
  if (!hudlId) return { ...info, error: "la cuenta de Wyscout no está ligada a un usuario de Hudl" };

  const eq = await fetch(rest + "v2/contentintegration/sendvideo/get_hudl_teams?hudlUserId=" + hudlId + "&access_token=" + token);
  const equipos = eq.ok ? await eq.json() : [];
  if (!(equipos || []).some((x) => String(x.TeamId) === ${JSON.stringify(EQUIPO_HUDL)})) return { ...info, error: "Hudl no deja copiar al Castilla (" + eq.status + ")" };

  const r = await fetch(rest + "v2/contentintegration/sendvideo?access_token=" + token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      matchId: info.id, teamId: ${JSON.stringify(EQUIPO_HUDL)}, hudlUserId: hudlId,
      xmlTypes: info.eventos ? ["player", "team"] : [], versionType: "0", visibility: "public",
    }),
  });
  const texto = await r.text();
  let cuerpo = null; try { cuerpo = JSON.parse(texto); } catch {}
  if (!r.ok) return { ...info, error: "Wyscout no acepta la copia (" + r.status + " " + texto.slice(0, 120) + ")" };
  return { ...info, mandado: true, conTimeline: info.eventos, video: (cuerpo && cuerpo.videoName) || null };
`;

async function wyscout(tareas) {
  const { abreChrome, conecta, reponeLasCookies, guardaLasCookies, esperaLogin, abreAplicacion } = await import("./wyscout-liga.mjs");
  const { esperaTurno } = await import("./chrome-turno.mjs");

  if (!(await esperaTurno("Wyscout → Hudl"))) return { ocupado: true };

  const chrome = await abreChrome();
  const nav = await conecta();
  let dentro = false;
  const resultados = [];

  try {
    if (await reponeLasCookies(nav)) {
      try {
        await nav.manda("Page.navigate", { url: "https://wyscout.hudl.com/app/" });
        await espera(4000);
      } catch {
        /* esperaLogin lo verá */
      }
    }

    if (!(await esperaLogin(nav))) return { sinSesion: true };

    dentro = true;

    const motor = `return typeof (window.ae && window.ae.getAccessToken) === "function" ? 1 : 0;`;

    if (!(await nav.esperaValor(motor, (v) => v === 1, 40))) {
      await abreAplicacion(nav, "Platform").catch(() => {});

      if (!(await nav.esperaValor(motor, (v) => v === 1, 40))) throw new Error("la plataforma de Wyscout no termina de cargar");
    }

    for (const t of tareas) resultados.push({ ...t, wy: await nav.js(EN_LA_PAGINA(t.fecha, !EN_SECO, t.sinEventosVale)) });
  } finally {
    if (dentro) await guardaLasCookies(nav);

    try {
      await nav.manda("Browser.close");
      await espera(2500);
    } catch {
      /* ya se había ido */
    }

    nav.cierra();
    chrome.kill();
  }

  return { resultados };
}

/* ------------------------------------------------------------------ */

async function principal() {
  console.log("\n  RMCF · nuestros partidos de Wyscout a Hudl\n");

  const estado = leeEstado();
  const lista = await pendientes(estado);

  if (!lista.length) return fin(0, "nada pendiente: los partidos de los últimos días ya están en Hudl con su timeline");

  const aWyscout = [];
  const notas = [];
  let esperando = false;

  for (const p of lista) {
    const nombre = `J${p.jornada} ${p.rival} (${p.fecha})`;
    const previo = estado.partidos[p.fecha] ?? {};
    const h = enHudl(p.fecha);

    console.log(`  ${nombre} · Hudl: ${h.resumen}`);

    if (h.codigo === 0) {
      tocadas.add(p.fecha);
      estado.partidos[p.fecha] = { ...previo, jornada: p.jornada, rival: p.rival, hecho: true, confirmadoEn: new Date().toISOString(), hudl: h.resumen };
      notas.push(`${nombre} ya en Hudl con timeline`);
      continue;
    }

    if (h.codigo === 2) return fin(2, "la sesión de Hudl no entra: hay que abrir scripts\\actualizar-wys.cmd y entrar una vez a mano");

    /* Sólo se manda si Hudl ha dicho «no está» (3). Con cualquier otra cosa
       (Chrome ocupado, fallo al listar, plazo agotado) no se sabe si ya está:
       mandarlo podía dejar una copia repetida. Se mira en la siguiente pasada. */
    if (h.codigo !== 3) {
      esperando = true;
      notas.push(`${nombre}: no se ha podido mirar Hudl (${h.resumen ?? `código ${h.codigo}`}); se mira en la siguiente pasada`);
      continue;
    }

    /* Mandado y Hudl aún procesando: se espera hasta 24 h antes de repetir. */
    if (previo.mandadoEn && Date.now() - Date.parse(previo.mandadoEn) < REENVIO_MS) {
      esperando = true;
      notas.push(`${nombre} mandado a las ${previo.mandadoEn.slice(11, 16)} UTC, Hudl lo está procesando`);
      continue;
    }

    if ((previo.envios ?? 0) >= 2) {
      notas.push(`${nombre}: mandado dos veces y Hudl no lo enseña; mirar a mano`);
      continue;
    }

    const dias = (Date.now() - Date.parse(p.cuando)) / 86_400_000;

    aWyscout.push({ ...p, nombre, sinEventosVale: dias >= DIAS_SIN_EVENTOS });
  }

  if (aWyscout.length) {
    const w = await wyscout(aWyscout);

    if (w.ocupado) {
      guardaEstado(estado);
      return fin(7, "el Chrome del club está ocupado con otra cosa; la siguiente pasada lo intenta");
    }

    if (w.sinSesion) {
      guardaEstado(estado);
      return fin(2, "la sesión de Wyscout no entra: hay que abrir scripts\\actualizar-wys.cmd y entrar una vez a mano");
    }

    for (const r of w.resultados) {
      const previo = estado.partidos[r.fecha] ?? {};
      const wy = r.wy ?? { error: "sin respuesta de la página" };

      if (wy.noEsta) {
        esperando = true;
        notas.push(`${r.nombre}: Wyscout aún no tiene el partido`);
      } else if (wy.error) {
        notas.push(`${r.nombre}: ${wy.error}`);
        console.log(`  ${r.nombre} · FALLO: ${wy.error}`);
      } else if (wy.esperando) {
        esperando = true;
        notas.push(`${r.nombre}: en Wyscout sin eventos todavía, se espera para mandarlo con timeline`);
      } else if (EN_SECO) {
        notas.push(`${r.nombre}: se mandaría «${wy.titulo}» (Wyscout ${wy.id}, ${wy.eventos ? "con" : "sin"} eventos)`);
      } else if (wy.mandado) {
        esperando = true;
        tocadas.add(r.fecha);
        estado.partidos[r.fecha] = {
          ...previo,
          jornada: r.jornada,
          rival: r.rival,
          wyscout: wy.id,
          titulo: wy.titulo,
          mandadoEn: new Date().toISOString(),
          envios: (previo.envios ?? 0) + 1,
          conTimeline: wy.conTimeline,
          video: wy.video,
        };
        notas.push(`${r.nombre}: «${wy.titulo}» copiado a Hudl ${wy.conTimeline ? "con timeline" : "SOLO el vídeo (Wyscout sin eventos a los 5 días)"}`);
        console.log(`  ${r.nombre} · MANDADO a Hudl (${wy.video ?? "sin nombre de vídeo"})`);
      }
    }
  }

  if (!EN_SECO) guardaEstado(estado);

  const fallo = notas.some((n) => /no deja|no acepta|no da el token|no está ligada|no contesta|sin respuesta|mirar a mano/.test(n));

  fin(fallo ? 1 : esperando ? 3 : 0, notas.join(" · "));
}

principal().catch((error) => fin(1, `ha fallado: ${error.message}`));
