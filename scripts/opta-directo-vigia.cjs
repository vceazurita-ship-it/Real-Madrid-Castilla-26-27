/**
 * EL DIRECTO DE OPTA LO LANZA EL VIGÍA (21/11/2026).
 *
 * El directo (`.github/workflows/opta-directo.yml` → `scripts/opta-directo.mjs`)
 * colgaba de un `schedule` cada 30 min que GitHub casi no cumple en un repo
 * público: el 20/11 corrió a las 18:29 y no volvió hasta las 0:17, y el
 * Castilla jugó a las 21:15 sin directo. Ahora el vigía del ordenador del club
 * mira el calendario y, unos diez minutos antes de cada partido de la
 * jornada del grupo, lanza el workflow con `workflow_dispatch` (lo mismo que
 * el botón «Directo» de Ajustes, app/api/opta/directo/route.ts).
 *
 * De dónde salen las horas (las dos son de BeSoccer, hora de Madrid):
 *   - el Castilla: el documento `castilla:calendario` (sólo se lee);
 *   - los otros nueve: la quiniela tiene el calendario del grupo sin hora
 *     (lib/quiniela/calendario.ts), así que `traeResultados` lee la página de
 *     cada local en BeSoccer, como `quiniela-resultados.cjs`. Una vez cada
 *     seis horas y sólo si hay jornada cerca; se guarda en `.cache/`.
 *
 * Una sola vez por partido: lo lanzado se apunta en
 * `.cache/opta-directo-vigia/estado.json`. Un lanzamiento cubre también los
 * partidos que empiezan poco después (el script sigue todos los del día), y
 * la duración llega hasta el final del último que cubre (máx. 300 min).
 *
 * El token: GITHUB_TOKEN_DIRECTO en `.env.local` (fine-grained, Actions: Read
 * and write sobre este repo; el mismo que en Render). Si falta, se apunta una
 * vez al día en el registro del vigía y no se hace nada más.
 *
 * Prueba en seco (sin red, sin GitHub, sin base):
 *   node scripts/opta-directo-vigia.cjs --prueba
 */

const { execFile } = require("node:child_process");
const fs = require("node:fs");
const path = require("path");

const RAIZ = path.join(__dirname, "..");

const REPO = "vceazurita-ship-it/Real-Madrid-Castilla-26-27";
const FLUJO = "opta-directo.yml";

const CARPETA = path.join(RAIZ, ".cache", "opta-directo-vigia");
const FICHERO_ESTADO = path.join(CARPETA, "estado.json");
const FICHERO_HORARIOS = path.join(CARPETA, "horarios.json");

/** Cuánto antes del saque se lanza (Actions tarda 1-2 min en arrancar e instalar). */
const ANTES_MS = 10 * 60_000;
/** Hasta cuándo, ya empezado, todavía vale la pena lanzarlo (el vigía estaba apagado). */
const TARDE_MS = 100 * 60_000;
/** Lo que dura un partido con descanso y añadido, con margen. */
const PARTIDO_MS = 125 * 60_000;
/** Tope del workflow (duracion ≤ 300). */
const TOPE_MIN = 300;
const HORARIOS_CADA_MS = 6 * 3_600_000;
const REINTENTO_MS = 5 * 60_000;

/* ------------------------------------------------------------------ */
/*  HORAS DE MADRID                                                    */
/* ------------------------------------------------------------------ */

/** Cuánto va Madrid por delante de UTC en ese instante, en ms. */
function desfaseMadrid(t) {
  const local = new Date(t).toLocaleString("sv-SE", { timeZone: "Europe/Madrid" });

  return Date.parse(`${local.replace(" ", "T")}Z`) - t;
}

/** "2026-11-20T21:15" (hora de Madrid, como lo da BeSoccer) → instante. NaN si no se entiende. */
function madridAInstante(texto) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(String(texto ?? ""));

  if (!m) return NaN;

  const comoUtc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));

  /* Dos pasos: el desfase del instante bueno puede no ser el de comoUtc (cambio de hora). */
  const primero = comoUtc - desfaseMadrid(comoUtc);

  return comoUtc - desfaseMadrid(primero);
}

const diaDeMadrid = (t) => new Date(t).toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });

const claveDe = (p) => `${String(p.cuando).slice(0, 16)}|${p.local}|${p.visitante}`;

/* ------------------------------------------------------------------ */
/*  QUÉ TOCA AHORA (pura)                                              */
/* ------------------------------------------------------------------ */

/**
 * Decide si hay que lanzar el directo ahora.
 *
 * @param partidos  [{ cuando: "AAAA-MM-DDTHH:MM" (Madrid), local, visitante }]
 * @param ahora     instante (ms)
 * @param lanzados  { [clave]: … } lo ya lanzado o cubierto
 * @returns null si no toca; si toca, { duracion (min), cubre: [claves], partidos: [...] }
 */
function queToca(partidos, ahora, lanzados = {}) {
  const pendientes = partidos
    .map((p) => ({ ...p, clave: claveDe(p), inicio: madridAInstante(p.cuando) }))
    .filter((p) => Number.isFinite(p.inicio) && !lanzados[p.clave])
    .sort((a, b) => a.inicio - b.inicio);

  /* Lo que ya está en su ventana: desde diez minutos antes hasta bien empezado. */
  const ya = pendientes.filter((p) => ahora >= p.inicio - ANTES_MS && ahora < p.inicio + TARDE_MS);

  if (!ya.length) return null;

  /* Y los que empiezan después pero acaban dentro del tope: el mismo
     lanzamiento los sigue (opta-directo.mjs mira todos los del día). */
  const cabe = ahora + TOPE_MIN * 60_000 - PARTIDO_MS;

  const cubre = pendientes.filter((p) => p.inicio <= cabe && p.inicio + TARDE_MS > ahora);

  const hasta = Math.max(...cubre.map((p) => p.inicio + PARTIDO_MS));

  const duracion = Math.min(TOPE_MIN, Math.max(15, Math.ceil((hasta - ahora) / 60_000)));

  return { duracion, cubre: cubre.map((p) => p.clave), partidos: cubre };
}

/* ------------------------------------------------------------------ */
/*  ESTADO Y TOKEN                                                     */
/* ------------------------------------------------------------------ */

function leeJson(fichero, porDefecto) {
  try {
    return JSON.parse(fs.readFileSync(fichero, "utf8"));
  } catch {
    return porDefecto;
  }
}

function guardaJson(fichero, datos) {
  fs.mkdirSync(CARPETA, { recursive: true });
  fs.writeFileSync(fichero, JSON.stringify(datos, null, 2));
}

/** GITHUB_TOKEN_DIRECTO del entorno o de `.env.local`. Nunca se escribe en ningún sitio. */
function token() {
  if (process.env.GITHUB_TOKEN_DIRECTO) return process.env.GITHUB_TOKEN_DIRECTO.trim();

  try {
    for (const linea of fs.readFileSync(path.join(RAIZ, ".env.local"), "utf8").split(/\r?\n/)) {
      const m = linea.match(/^GITHUB_TOKEN_DIRECTO=(.*)$/);

      if (m) return m[1].trim().replace(/^["']|["']$/g, "");
    }
  } catch {
    /* sin .env.local */
  }

  return "";
}

/* ------------------------------------------------------------------ */
/*  SIN TOKEN: EL DIRECTO EN ESTE ORDENADOR (24/11/2026)               */
/* ------------------------------------------------------------------ */
/*
| El Castilla - Real Murcia del 20/11 se quedó sin directo: no había
| GITHUB_TOKEN_DIRECTO en .env.local (el vigía sólo lo apuntaba) y la pasada
| programada de GitHub no corrió. Ahora, sin token, el directo corre aquí
| mismo con el Chrome de Opta del club (opta-directo.mjs --chrome), como hijo
| suelto que sigue aunque el vigía se reinicie. Si el Chrome de Opta está
| cerrado, se abre con su perfil (rmcf-opta, puerto 9335).
*/

const { spawn } = require("node:child_process");

const PUERTO_OPTA = 9335;
const SITIO_OPTA = "https://realmadrid.opta.trumediasports.com";

async function chromeDeOpta() {
  const vivo = async () => {
    try {
      const r = await fetch(`http://127.0.0.1:${PUERTO_OPTA}/json/list`);
      return (await r.json()).some((t) => t.type === "page" && t.url.includes("trumedia"));
    } catch {
      return false;
    }
  };
  if (await vivo()) return true;
  const chrome = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find((r) => fs.existsSync(r));
  if (!chrome) return false;
  const perfil = path.join(process.env.LOCALAPPDATA ?? "", "rmcf-opta");
  /* 29/12/2026: Chrome ya abierto sin la pestaña de Opta → pestaña nueva, no otra ventana. */
  const abierto = await fetch(`http://127.0.0.1:${PUERTO_OPTA}/json/version`).then(() => true, () => false);
  if (abierto) await fetch(`http://127.0.0.1:${PUERTO_OPTA}/json/new?${SITIO_OPTA}/soccer/league-tables`, { method: "PUT" }).catch(() => null);
  else if (require("./chrome-ventana.cjs").marcaLanzado(PUERTO_OPTA) ?? true) spawn(chrome, [`--remote-debugging-port=${PUERTO_OPTA}`, `--user-data-dir=${perfil}`, "--no-first-run", "--no-default-browser-check", ...require("./chrome-ventana.cjs").banderasVentana("1500,950"), `${SITIO_OPTA}/soccer/league-tables`], { stdio: "ignore", detached: true }).unref();
  for (let i = 0; i < 40; i++) {
    await new Promise((ok) => setTimeout(ok, 1000));
    if (await vivo()) return true;
  }
  return false;
}

/** Lanza opta-directo.mjs --chrome aquí; devuelve el fichero de registro o null. */
async function lanzaAqui(entorno, nombre) {
  if (!(await chromeDeOpta())) return null;
  fs.mkdirSync(CARPETA, { recursive: true });
  const registro = path.join(CARPETA, `${nombre}.log`);
  const salida = fs.openSync(registro, "a");
  const hijo = spawn(process.execPath, ["--env-file=.env.local", path.join(RAIZ, "scripts", "opta-directo.mjs"), "--chrome"], {
    cwd: RAIZ,
    env: { ...process.env, ...entorno },
    stdio: ["ignore", salida, salida],
    detached: true,
    windowsHide: true,
  });
  hijo.unref();
  return registro;
}

const diaDe = (t) => new Date(t).toLocaleString("sv-SE", { timeZone: "Europe/Madrid" }).slice(0, 10);

/* ------------------------------------------------------------------ */
/*  CALENDARIO                                                         */
/* ------------------------------------------------------------------ */

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0 Safari/537.36";

/** Una página de BeSoccer con curl (asíncrono: el vigía no se queda parado). */
function traePagina(url) {
  const MARCA = "\n@@ESTADO@@";

  return new Promise((resolve) => {
    setTimeout(() => {
      execFile(
        "curl",
        ["-s", "--compressed", "--max-time", "45", "-H", `User-Agent: ${UA}`, "-H", "Accept: text/html,application/xhtml+xml", "-H", "Accept-Language: es-ES,es;q=0.9", "-w", `${MARCA}%{http_code}`, url],
        { maxBuffer: 64 * 1024 * 1024, encoding: "utf8", windowsHide: true },
        (error, salida) => {
          if (error && !salida) return resolve({ cuerpo: "", estado: 0 });

          const corte = salida.lastIndexOf(MARCA);

          resolve(corte === -1 ? { cuerpo: salida, estado: 0 } : { cuerpo: salida.slice(0, corte), estado: Number(salida.slice(corte + MARCA.length).trim()) || 0 });
        },
      );
    }, 1200);
  });
}

/*
| ¿DEJA LEER BESOCCER? (25/12/2026) Desde el 02/12 contesta 200 con una página
| antirrobots, y aquí se le seguía preguntando cada hora por cinco calendarios
| (419 líneas de «no se ha podido leer el calendario…» en el registro). Ahora
| se pregunta como mucho una vez al día con scripts/besoccer-abierto.cjs (0
| abierto, 3 antirrobots, 4 no contesta) y, mientras está cerrado, ni se le
| pide nada ni se apunta nada: los calendarios salen de las webs oficiales
| (realmadrid.com, UEFA, Premier), de la RFEF y de castilla:calendario. Sólo
| se apunta cuando cambia (se cierra o vuelve).
*/
const FICHERO_BESOCCER = path.join(CARPETA, "besoccer.json");
const BESOCCER_CADA_MS = 24 * 3_600_000;

function besoccerAbierto(ahora, apunta) {
  const sabido = leeJson(FICHERO_BESOCCER, null);

  if (sabido && ahora - (sabido.miradoEn ?? 0) < BESOCCER_CADA_MS) return Promise.resolve(sabido.abierto === true);

  return new Promise((resolve) => {
    execFile(process.execPath, [path.join(RAIZ, "scripts", "besoccer-abierto.cjs")], { cwd: RAIZ, timeout: 60_000, windowsHide: true }, (fallo) => {
      const codigo = fallo ? (typeof fallo.code === "number" ? fallo.code : -1) : 0;

      /* No contesta (o no se ha podido mirar): como cerrado, y se vuelve a mirar en una hora. */
      if (codigo !== 0 && codigo !== 3) {
        guardaJson(FICHERO_BESOCCER, { miradoEn: ahora - BESOCCER_CADA_MS + 3_600_000, abierto: false, codigo });
        resolve(false);
        return;
      }

      const abierto = codigo === 0;

      if (!sabido || sabido.abierto !== abierto) {
        apunta(
          abierto
            ? "BeSoccer vuelve a dejar leer: los calendarios vuelven a salir también de él."
            : "BeSoccer sigue con la página antirrobots: no se le pide nada; los calendarios salen de las webs oficiales, la RFEF y castilla:calendario (se vuelve a mirar mañana).",
        );
      }

      guardaJson(FICHERO_BESOCCER, { miradoEn: ahora, abierto, codigo });
      resolve(abierto);
    });
  });
}

/** Los otros nueve partidos de las jornadas cercanas, con su hora de BeSoccer (cacheado seis horas). */
async function horariosDelGrupo(ahora, apunta) {
  const guardado = leeJson(FICHERO_HORARIOS, null);

  if (guardado && ahora - (guardado.leidoEn ?? 0) < HORARIOS_CADA_MS) return guardado.partidos ?? [];

  const abierto = await besoccerAbierto(ahora, apunta);

  const { CALENDARIO } = require(path.join(RAIZ, "lib/quiniela/calendario.ts"));
  const { traeResultados } = require(path.join(RAIZ, "lib/quiniela/besoccer.ts"));

  const hoy = Date.parse(`${diaDeMadrid(ahora)}T12:00:00Z`);

  /* La fecha de la quiniela es la nominal (domingo); el partido puede caer de
     viernes a lunes, o entre semana: ±5 días. */
  const jornadas = [...new Set(CALENDARIO.filter((p) => Math.abs(Date.parse(`${p.fecha}T12:00:00Z`) - hoy) <= 5 * 86_400_000).map((p) => p.jornada))];

  const partidos = [];

  /* Con BeSoccer cerrado no se le pide nada (25/12/2026). */
  let bloqueado = !abierto;

  for (const jornada of abierto ? jornadas : []) {
    try {
      const lectura = await traeResultados(jornada, traePagina);

      for (const p of lectura.partidos) if (p.cuando) partidos.push({ cuando: p.cuando, local: p.local, visitante: p.visitante });

      if (lectura.bloqueado) bloqueado = true;
    } catch (error) {
      apunta(`Directo de Opta: no se han podido leer las horas de la jornada ${jornada} (${error.message}).`);
    }
  }

  /*
  | 07/12/2026: BeSoccer no deja leer la jornada desde el 02/12 y el directo se
  | quedaba sólo con el Castilla. Sin horas de BeSoccer, las del informe de
  | rivales (las bajó BeSoccer antes del bloqueo; rivals-informe-opta.cjs las
  | deja en su caché cada vez que lo lee). Las de hora desconocida (00:00) no
  | entran: el Castilla sigue llegando por castilla:calendario.
  */
  if (!partidos.length) {
    /* 09/12/2026: primero las horas de @Primera_RFEF (scripts/rfef-horarios.mjs), que llegan a la J17 y siguientes; después, la caché del informe de rivales. */
    const rfef = leeJson(path.join(RAIZ, ".cache", "rfef-horarios", "horarios.json"), null)?.partidos ?? [];
    const viejo = leeJson(path.join(RAIZ, ".cache", "rivals-informe-opta", "horarios.json"), null)?.partidos ?? [];
    const respaldo = { partidos: [...rfef, ...viejo.filter((v) => !rfef.some((r) => r.jornada === v.jornada))] };
    const cerca = (respaldo?.partidos ?? []).filter((p) => {
      const t = madridAInstante(p.cuando);
      return Number.isFinite(t) && Math.abs(t - ahora) <= 6 * 86_400_000 && !/castilla/i.test(`${p.local} ${p.visitante}`);
    });
    for (const p of cerca) partidos.push({ cuando: p.cuando, local: p.local, visitante: p.visitante });
    if (abierto && (bloqueado || jornadas.length)) apunta(`Directo de Opta: BeSoccer no deja leer la jornada; ${cerca.length ? `${cerca.length} partido(s) del grupo con la hora de la RFEF o del informe de rivales` : "sólo el Castilla (ni la RFEF ni el informe de rivales tienen horas de estos días)"}.`);
  } else if (bloqueado && abierto) {
    apunta("Directo de Opta: BeSoccer no deja leer alguna jornada; sigo con las horas que sí ha dado.");
  }

  /* Si no ha salido nada, se reintenta en una hora y no en seis. */
  guardaJson(FICHERO_HORARIOS, { leidoEn: partidos.length || !jornadas.length ? ahora : ahora - HORARIOS_CADA_MS + 3_600_000, jornadas, partidos });

  return partidos;
}

async function partidosDelCastilla(supabase) {
  const { data, error } = await supabase.from("app_documents").select("data").eq("key", "castilla:calendario").maybeSingle();

  if (error) throw new Error(error.message);

  return (data?.data?.partidos ?? [])
    .filter((p) => p && p.cuando && p.golesLocal == null)
    .map((p) => ({ cuando: p.cuando, local: p.local, visitante: p.visitante }));
}

/* ------------------------------------------------------------------ */
/*  EL PRIMER EQUIPO (29/11/2026)                                      */
/* ------------------------------------------------------------------ */
/*
| «El partido de ayer en directo que jugó el primer equipo no salió»: el
| Real Madrid-Alavés del 28/11. El directo del primer equipo sólo se había
| lanzado una vez, a mano (la tarea de prueba del RM-PSV del 24/11). Ahora el
| vigía lee su calendario de BeSoccer (equipo/partidos/real-madrid, cada seis
| horas, en .cache/) y, diez minutos antes de cada partido, lo lanza aquí con
| el Chrome de Opta, con su competición de Opta y en opta:rm.
| Sólo las competiciones que Opta ProVision tiene con ese nombre; las demás
| (Copa del Rey, Supercopa…) se apuntan una vez y se saltan.
*/
/*
| 29/11/2026: y el Como, el PSG y el Arsenal (el analista: «en la sala y en el
| directo, sólo para mi usuario»), en opta:elite (la API sólo se lo sirve al
| administrador) y cada uno con su índice del día.
*/
const SEGUIDOS = [
  { nombre: "primer equipo", slug: "real-madrid", equipo: "Real Madrid", clave: "opta:rm", indice: "opta:rm", registro: "rm" },
  { nombre: "Como", slug: "como", equipo: "como|como 1907", clave: "opta:elite", indice: "opta:elite:como", registro: "como" },
  { nombre: "PSG", slug: "paris-saint-germain-fc", equipo: "paris saint-germain|psg|paris sg|paris saint germain", clave: "opta:elite", indice: "opta:elite:psg", registro: "psg" },
  { nombre: "Arsenal", slug: "arsenal", equipo: "arsenal|arsenal fc", clave: "opta:elite", indice: "opta:elite:arsenal", registro: "arsenal" },
];
/** De la competición de BeSoccer a la de Opta (opta-directo.mjs la compara sin tildes). */
const LIGA_OPTA = [
  [/^primera divisi/i, "Primera Division"],
  [/^champions league/i, "UEFA Champions League"],
  [/^serie a\b/i, "Serie A"],
  [/^ligue 1/i, "Ligue 1"],
  [/^premier league/i, "Premier League"],
];

/** Los partidos de una página de equipo de BeSoccer, con su competición. Pura. */
function leeCalendarioEquipo(html) {
  const salida = [];
  for (const trozo of String(html).split('<a id="match-').slice(1)) {
    const enlace = trozo.slice(0, trozo.indexOf("</a>"));
    const cuando = (enlace.match(/starttime="([^"]+)"/) || [])[1] || "";
    const nombres = [...enlace.matchAll(/<div class="name">([^<]*)<\/div>/g)].map((m) => m[1].replace(/&amp;/g, "&").trim());
    const competicion = ((enlace.match(/"description":\s*"Partido ([^".:]+?)(?:\. Jornada[^"]*)?:/) || [])[1] || "").trim();
    if (!cuando || nombres.length < 2) continue;
    salida.push({ cuando: cuando.slice(0, 16), local: nombres[0], visitante: nombres[1], competicion });
  }
  return salida;
}
const ligaOpta = (competicion) => (LIGA_OPTA.find(([re]) => re.test(competicion)) || [])[1] || "";

/*
| HORARIOS DE LAS WEBS OFICIALES (09/12/2026, el analista: «mejor las webs
| oficiales de la liga o la federación»). Desde que BeSoccer bloquea, cada
| equipo seguido sale también de lo que su competición publica en abierto:
|   · UEFA (match.uefa.com, Champions): primer equipo, PSG y Arsenal.
|   · Premier League (su API pública de partidos, el equipo 3): Arsenal.
| LaLiga, Ligue 1 y Serie A no tienen una vía abierta (sus webs usan claves o
| direcciones internas): esos partidos siguen saliendo de lo último leído.
*/
const OFICIALES = {
  rm: { uefa: /^real madrid$/i, club: "primer" },
  psg: { uefa: /^paris/i },
  arsenal: { uefa: /^arsenal$/i, premier: "3" },
  como: {},
};
/** Un instante → "AAAA-MM-DDTHH:MM" en hora de Madrid. */
const aMadrid = (t) => new Date(t).toLocaleString("sv-SE", { timeZone: "Europe/Madrid" }).replace(" ", "T").slice(0, 16);
/** "2026-12-13 14:00:00" en hora de Londres → instante. */
function londresAInstante(texto) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(String(texto ?? ""));
  if (!m) return NaN;
  const comoUtc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  const desfase = (t) => Date.parse(`${new Date(t).toLocaleString("sv-SE", { timeZone: "Europe/London" }).replace(" ", "T")}Z`) - t;
  return comoUtc - desfase(comoUtc - desfase(comoUtc));
}
async function partidosOficiales(registro, ahora) {
  const de = OFICIALES[registro] ?? {};
  const salida = [];
  /*
  | 25/12/2026: el primer equipo, del calendario oficial del club
  | (publish.realmadrid.com, lib/club/partidos-casa.ts): LaLiga, Champions y
  | Copa con su hora oficial (sólo los que ya tienen hora). Manda sobre UEFA.
  */
  const delClub = [];
  if (de.club) {
    try {
      const { traeTramo } = require(path.join(RAIZ, "lib/club/partidos-casa.ts"));
      const dia = (t) => new Date(t).toISOString().slice(0, 10);
      const COMPETICION_OPTA = { LaLiga: "Primera División", Champions: "Champions League" };
      for (const p of await traeTramo(dia(ahora - 86_400_000), dia(ahora + 14 * 86_400_000))) {
        if (p.equipo !== de.club || !p.hora || p.jugado) continue;
        delClub.push({ cuando: `${p.fecha}T${p.hora}`, local: p.local, visitante: p.visitante, competicion: COMPETICION_OPTA[p.competicion] ?? p.competicion, fuente: "realmadrid.com" });
      }
    } catch {
      /* sin la web del club, siguen UEFA y lo leído antes */
    }
  }
  const pide = async (url) => {
    const r = await fetch(url, { headers: { Accept: "application/json", "User-Agent": "Mozilla/5.0 (RMCF Castilla, horarios)" }, signal: AbortSignal.timeout(20_000) });
    if (!r.ok) throw new Error(`${new URL(url).host} ${r.status}`);
    return r.json();
  };
  if (de.uefa) {
    const dia = (t) => new Date(t).toISOString().slice(0, 10);
    const anio = new Date(ahora).getUTCMonth() >= 6 ? new Date(ahora).getUTCFullYear() + 1 : new Date(ahora).getUTCFullYear();
    const lista = await pide(`https://match.uefa.com/v5/matches?competitionId=1&seasonYear=${anio}&fromDate=${dia(ahora - 86_400_000)}&toDate=${dia(ahora + 14 * 86_400_000)}&limit=100&offset=0&order=ASC`);
    for (const m of Array.isArray(lista) ? lista : []) {
      const local = m.homeTeam?.internationalName ?? "";
      const visitante = m.awayTeam?.internationalName ?? "";
      const t = Date.parse(m.kickOffTime?.dateTime ?? "");
      if (!Number.isFinite(t) || !(de.uefa.test(local) || de.uefa.test(visitante))) continue;
      salida.push({ cuando: aMadrid(t), local, visitante, competicion: "Champions League", fuente: "uefa.com" });
    }
  }
  if (de.premier) {
    const anio = new Date(ahora).getUTCMonth() >= 6 ? new Date(ahora).getUTCFullYear() : new Date(ahora).getUTCFullYear() - 1;
    const j = await pide(`https://sdp-prem-prod.premier-league-prod.pulselive.com/api/v2/matches?competition=8&season=${anio}&team=${de.premier}&_limit=60`);
    for (const m of j?.data ?? []) {
      const t = londresAInstante(m.kickoff);
      if (!Number.isFinite(t)) continue;
      salida.push({ cuando: aMadrid(t), local: m.homeTeam?.name ?? "", visitante: m.awayTeam?.name ?? "", competicion: "Premier League", fuente: "premierleague.com" });
    }
  }
  return delClub.length ? juntaPartidos(delClub, salida) : salida;
}
/** Junta dos listas: si es el mismo partido (mismo día y uno de los dos equipos casa por nombre), manda la primera. */
function juntaPartidos(primero, luego) {
  const plano = (x) => String(x).normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const mismo = (a, b) => a.cuando.slice(0, 10) === b.cuando.slice(0, 10) && [a.local, a.visitante].some((x) => [b.local, b.visitante].some((y) => plano(x).split(/\W+/).filter((w) => w.length > 3).some((w) => plano(y).includes(w))));
  return [...primero, ...luego.filter((b) => !primero.some((a) => mismo(a, b)))].sort((a, b) => a.cuando.localeCompare(b.cuando));
}

async function partidosDe(seguido, ahora, apunta) {
  const fichero = path.join(CARPETA, `horarios-${seguido.registro}.json`);
  const guardado = leeJson(fichero, null);
  if (guardado && ahora - (guardado.leidoEn ?? 0) < HORARIOS_CADA_MS) return guardado.partidos ?? [];
  /* Con BeSoccer cerrado (25/12/2026) ni se le pide: salen de las webs oficiales y de lo leído antes. */
  const abierto = await besoccerAbierto(ahora, apunta);
  const { cuerpo, estado } = abierto ? await traePagina(`https://es.besoccer.com/equipo/partidos/${seguido.slug}`) : { cuerpo: "", estado: "cerrado" };
  const deBesoccer = estado === 200 ? leeCalendarioEquipo(cuerpo) : [];
  /* Las webs oficiales (UEFA, Premier) mandan sobre BeSoccer en lo que dan; si fallan, se sigue sin ellas. */
  let oficiales = [];
  try {
    oficiales = await partidosOficiales(seguido.registro, ahora);
  } catch (error) {
    apunta(`Directo de Opta: la web oficial no ha dado el calendario del ${seguido.nombre} (${error.message}).`);
  }
  /* Sin BeSoccer, lo que se leyó antes de él (la liga de cada uno) sigue valiendo hasta que pase. */
  const previos = deBesoccer.length ? [] : (guardado?.partidos ?? []).filter((p) => !p.fuente);
  const todos = juntaPartidos(oficiales, [...deBesoccer, ...previos]);
  /* Sólo los de los próximos días (y los de ayer, por si se reinicia en pleno partido). */
  const partidos = todos.filter((p) => {
    const t = madridAInstante(p.cuando);
    return Number.isFinite(t) && t > ahora - 86_400_000 && t < ahora + 10 * 86_400_000;
  });
  if (!todos.length) {
    /* Revisión 29/11: sin lectura, se sigue con lo anterior y se reintenta en una hora (antes se perdía el partido de esa tarde). */
    if (abierto) apunta(`Directo de Opta: no se ha podido leer el calendario del ${seguido.nombre} (BeSoccer ${estado}, sin web oficial); sigo con el anterior.`);
    const anteriores = guardado?.partidos ?? [];
    guardaJson(fichero, { leidoEn: abierto ? ahora - HORARIOS_CADA_MS + 3_600_000 : ahora, partidos: anteriores });
    return anteriores;
  }
  /* Sin BeSoccer, se reintenta en una hora (la web oficial sola no trae la liga de todos); si está cerrado, a las seis horas de siempre. */
  guardaJson(fichero, { leidoEn: deBesoccer.length || !abierto ? ahora : ahora - HORARIOS_CADA_MS + 3_600_000, partidos });
  return partidos;
}

/* ------------------------------------------------------------------ */
/*  LANZAR                                                             */
/* ------------------------------------------------------------------ */

async function lanza(tok, duracion) {
  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${FLUJO}/dispatches`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${tok}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ ref: "main", inputs: { duracion: String(duracion), intervalo: "60", partido: "" } }),
  });

  return r.status;
}

/* En globalThis: el vigía recarga este módulo cada minuto y una variable suelta se perdería. */
const FALLO = "__optaDirectoUltimoFallo";

/**
 * Lo que llama el vigía en cada ronda (él ya lo limita a una vez por minuto).
 * Nunca lanza una excepción hacia fuera: apunta y sigue.
 */
/*
| LA QUINIELA, CON OPTA, A LA VEZ QUE EL DIRECTO (07/12/2026).
|
| El analista: «que la actualización de los resultados de la quiniela salga de
| Opta, que lo tenemos en directo», y luego «que se actualice a la vez». Cada
| minuto se mira el sello de opta:directo y opta:directo:archivo (unos bytes).
| Si el del día ha cambiado se lee su índice (pocos KB) y, en cuanto un
| partido pasa a acabado y cuadra, o el archivo cambia (repaso de la mañana),
| se pasa `quiniela-resultados.cjs --solo-opta`, que sólo escribe partidos
| acabados y que cuadran. A cualquier hora: uno de las 21:00 acaba pasadas
| las 23. El estado va en globalThis porque este módulo se recarga en cada
| pasada.
*/
const QUINIELA = Symbol.for("rmcf.quinielaOpta.v2");

/*
| EL MARCADOR DE NUESTROS PARTIDOS, DE OPTA (07/12/2026). BeSoccer bloquea desde
| el 02/12 y castilla:calendario se quedó sin el 0-0 del Jaén: el análisis del
| partido (encargo «partido») elige el último partido con marcador y se paraba.
| Cuando el directo o el repaso guardan algo, cada partido nuestro ya jugado y
| sin marcador toma el de Opta (acabado; local primero, como en el calendario).
*/
async function calendarioConOpta({ supabase, apunta }) {
  const { data: cal } = await supabase.from("app_documents").select("data, updated_at").eq("key", "castilla:calendario").maybeSingle();
  const lista = cal?.data?.partidos ?? [];
  const ahora = Date.now();
  const faltan = lista.filter((p) => p && p.cuando && p.golesLocal == null && Date.parse(p.cuando) < ahora - 2.5 * 3_600_000);
  if (!faltan.length) return;
  const { data: arch } = await supabase.from("app_documents").select("data").eq("key", "opta:directo:archivo").maybeSingle();
  const nuestros = (arch?.data?.partidos ?? []).filter((p) => (p.equipos ?? []).includes("Real Madrid II") && /played|full/i.test(String(p.estado ?? "")) && (p.goles ?? []).every((g) => typeof g === "number"));
  const dia = (t) => Date.parse(`${String(t).slice(0, 10)}T12:00:00Z`);
  let puestos = 0;
  const nueva = lista.map((p) => {
    if (!faltan.includes(p)) return p;
    const o = nuestros.find((x) => Math.abs(dia(x.fecha) - dia(p.cuando)) <= 86_400_000);
    if (!o) return p;
    const casaNuestra = /castilla|real madrid/i.test(String(p.local));
    const optaCasaNuestra = o.equipos[0] === "Real Madrid II";
    const [gl, gv] = casaNuestra === optaCasaNuestra ? [o.goles[0], o.goles[1]] : [o.goles[1], o.goles[0]];
    puestos++;
    return { ...p, golesLocal: gl, golesVisitante: gv, marcadorDe: "opta" };
  });
  if (!puestos) return;
  /* Sólo si nadie lo ha cambiado mientras tanto. */
  const { data: hecho } = await supabase.from("app_documents").update({ data: { ...cal.data, partidos: nueva }, updated_at: new Date().toISOString() }).eq("key", "castilla:calendario").eq("updated_at", cal.updated_at).select("key");
  if (hecho?.length) apunta(`Calendario del Castilla: ${puestos} marcador(es) puestos con Opta (BeSoccer no contesta).`);
}

/*
| EL INFORME DE RIVALES Y LOS GOLES DE LA LIGA, CON OPTA (07/12/2026). Con
| BeSoccer bloqueado, rivals:informe (resultados, goles, onces, clasificación)
| y goles:analisis se quedaron en la J14. A la vez que la quiniela (cuando el
| directo o el repaso guardan algo), `rivals-informe-opta.cjs --escribir`
| completa el informe con Opta (mira los sellos primero: si no hay nada nuevo
| acaba en un segundo) y, si ha escrito, `goles-liga.mjs` rehace los goles de
| la liga. Uno a la vez; si llega otro aviso en marcha, se repite al acabar.
*/
const INFORME = Symbol.for("rmcf.informeOpta.v1");

/**
 * Por qué ha fallado un execFile, en una línea útil (25/12/2026): el mensaje
 * de node empieza por la orden entera y el corte a 160 letras se comía el
 * error de verdad. Primero las últimas líneas de stderr, después las de la
 * salida, y si se cortó por el plazo, dicho.
 */
function motivoDeFallo(fallo, salida, errores) {
  const colas = (t) => String(t ?? "").trim().split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const err = colas(errores).filter((l) => !/^at |^node:internal|^\s*\^/.test(l)).slice(-2);
  const out = colas(salida).slice(-1);
  const plazo = fallo?.killed || fallo?.signal ? "plazo agotado" : "";
  const codigo = typeof fallo?.code === "number" ? `código ${fallo.code}` : String(fallo?.code ?? "");
  return [plazo || codigo, ...(err.length ? err : out)].filter(Boolean).join(" · ").slice(0, 400) || String(fallo?.message ?? fallo).slice(0, 200);
}

function informeConOpta({ apunta }) {
  const yo = (globalThis[INFORME] ??= { enMarcha: false, pendiente: false, ultimo: 0, programado: null });
  if (yo.enMarcha) {
    yo.pendiente = true;
    return;
  }
  /* Durante un directo el aviso llega cada minuto: como mucho una pasada cada cinco, y la última no se pierde. */
  const espera = yo.ultimo + 5 * 60_000 - Date.now();
  if (espera > 0) {
    yo.programado ??= setTimeout(() => {
      yo.programado = null;
      informeConOpta({ apunta });
    }, espera);
    return;
  }
  yo.ultimo = Date.now();
  yo.enMarcha = true;
  yo.pendiente = false;
  const acaba = () => {
    yo.enMarcha = false;
    if (yo.pendiente) informeConOpta({ apunta });
  };
  execFile(process.execPath, [path.join(RAIZ, "scripts", "rivals-informe-opta.cjs"), "--escribir"], { cwd: RAIZ, timeout: 5 * 60_000, windowsHide: true, maxBuffer: 16 * 1024 * 1024 }, (fallo, salida, errores) => {
    const dice = (String(salida ?? "").match(/^RESUMEN: (.*)$/m) || [])[1] || "";
    if (fallo && !dice) apunta(`Informe de rivales con Opta: ha fallado (${motivoDeFallo(fallo, salida, errores)}).`);
    else if (/ha fallado|cambiado/.test(dice)) apunta(`Informe de rivales con Opta: ${dice}.`);
    if (!/escrito/.test(dice)) return acaba();
    apunta(`Informe de rivales con Opta: ${dice}.`);
    execFile(process.execPath, [path.join(RAIZ, "scripts", "goles-liga.mjs")], { cwd: RAIZ, timeout: 15 * 60_000, windowsHide: true, maxBuffer: 64 * 1024 * 1024 }, (fallo2, salida2, errores2) => {
      const dice2 = (String(salida2 ?? "").match(/^RESUMEN: (.*)$/m) || [])[1] || "";
      apunta(fallo2 && !dice2 ? `Goles de la liga: no se han rehecho (${motivoDeFallo(fallo2, salida2, errores2)}).` : `Goles de la liga: ${dice2 || "rehechos"}.`);
      acaba();
    });
  });
}

async function quinielaConOpta({ supabase, apunta, ahora }) {
  const yo = (globalThis[QUINIELA] ??= { mirado: 0, selloDia: null, selloArchivo: null, acabados: null, enMarcha: false, pendiente: false });
  if (ahora - yo.mirado < 55_000) return;
  yo.mirado = ahora;
  const { data, error } = await supabase.from("app_documents").select("key, updated_at").in("key", ["opta:directo", "opta:directo:archivo"]);
  if (error) return;
  const sello = (k) => (data ?? []).find((f) => f.key === k)?.updated_at ?? "";
  let toca = yo.pendiente;
  if (sello("opta:directo:archivo") !== yo.selloArchivo) {
    yo.selloArchivo = sello("opta:directo:archivo");
    toca = true;
  }
  if (sello("opta:directo") !== yo.selloDia) {
    yo.selloDia = sello("opta:directo");
    const { data: fila } = await supabase.from("app_documents").select("data").eq("key", "opta:directo").maybeSingle();
    const acabados = (fila?.data?.partidos ?? [])
      .filter((p) => /played|full/i.test(String(p.estado ?? "")) && p.cuadra !== false)
      .map((p) => `${p.partido}:${(p.goles ?? []).join("-")}`)
      .sort()
      .join("|");
    if (acabados !== yo.acabados) {
      yo.acabados = acabados;
      toca = true;
    }
  }
  if (!toca) return;
  try {
    await calendarioConOpta({ supabase, apunta });
  } catch (error) {
    apunta(`Calendario con Opta: no se ha podido (${String(error?.message ?? error).slice(0, 160)}).`);
  }
  informeConOpta({ apunta });
  /* Si ya hay una pasada en marcha, se repite al acabar (no se pierde el cambio). */
  if (yo.enMarcha) {
    yo.pendiente = true;
    return;
  }
  yo.pendiente = false;
  yo.enMarcha = true;
  execFile(process.execPath, [path.join(RAIZ, "scripts", "quiniela-resultados.cjs"), "--solo-opta"], { cwd: RAIZ, timeout: 5 * 60_000, windowsHide: true, maxBuffer: 16 * 1024 * 1024 }, (fallo, salida, errores) => {
    yo.enMarcha = false;
    const dice = (String(salida ?? "").match(/^RESUMEN: (.*)$/m) || [])[1] || "";
    /* 25/12/2026: con su stderr; antes sólo quedaba «Command failed: …» cortado. */
    if (fallo && !dice) apunta(`Quiniela con Opta: ha fallado (${motivoDeFallo(fallo, salida, errores)}).`);
    else if (fallo) apunta(`Quiniela con Opta: ${dice} (${motivoDeFallo(fallo, "", errores)}).`);
    else if (/nuevos/.test(dice)) apunta(`Quiniela con Opta: ${dice}.`);
  });
}

/** Pide el encargo «opta» si el último partido del Castilla en el directo es más nuevo que opta:partidos. */
async function optaTrasNuestroPartido({ supabase, apunta, estado, pedidoPor = "el ordenador del club, solo: partido del Castilla nuevo en Opta" }) {
  const { data: arch } = await supabase.from("app_documents").select("data").eq("key", "opta:directo:archivo").maybeSingle();
  const nuestro = (arch?.data?.partidos ?? [])
    .filter((p) => (p.equipos ?? []).includes("Real Madrid II") && /played|full/i.test(String(p.estado ?? "")))
    .map((p) => String(p.fecha).slice(0, 10))
    .sort()
    .pop();
  if (!nuestro || (estado && estado.optaTemporadaPor === nuestro)) return false;
  const { data: sello } = await supabase.from("app_documents").select("updated_at").eq("key", "opta:partidos").maybeSingle();
  /* Bajado el día del partido o antes: no lo trae (un partido acaba como muy tarde a medianoche). */
  const bajado = sello?.updated_at ? diaDe(Date.parse(sello.updated_at)) : "";
  if (bajado > nuestro) {
    if (estado) estado.optaTemporadaPor = nuestro;
    return false;
  }
  const { CLAVE_MANTENIMIENTO, estadoEncargo, normalizaMantenimiento } = require(path.join(RAIZ, "lib/mantenimiento.ts"));
  for (let intento = 0; intento < 5; intento++) {
    const { data: fila, error } = await supabase.from("app_documents").select("data, updated_at").eq("key", CLAVE_MANTENIMIENTO).maybeSingle();
    if (error || !fila) return false;
    const m = normalizaMantenimiento(fila.data);
    const ya = estadoEncargo("opta", m.opta);
    if (ya === "pedido" || ya === "en-marcha") return false;
    const data = { ...m, opta: { ...m.opta, pedidoEn: new Date().toISOString(), pedidoPor } };
    const { data: hechas } = await supabase.from("app_documents").update({ data, updated_at: new Date().toISOString() }).eq("key", CLAVE_MANTENIMIENTO).eq("updated_at", fila.updated_at).select("key");
    if (hechas?.length) {
      if (estado) {
        estado.optaTemporadaPor = nuestro;
        guardaJson(FICHERO_ESTADO, estado);
      }
      apunta(`Opta: el partido del Castilla del ${nuestro} aún no está en los datos de la temporada (bajados el ${bajado || "?"}); se piden ya, sin esperar al lunes.`);
      return true;
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

async function miraDirectoOpta({ supabase, apunta, ahora = Date.now() }) {
  try {
    await quinielaConOpta({ supabase, apunta, ahora });
  } catch (error) {
    apunta(`Quiniela con Opta: no se ha podido mirar (${String(error?.message ?? error).slice(0, 160)}).`);
  }

  /* 07/12/2026: «Procesar ahora» del Condicional (botón de /condicional); se recarga cada pasada. */
  try {
    const modulo = path.join(RAIZ, "scripts", "condicional", "encargo-vigia.cjs");
    delete require.cache[require.resolve(modulo)];
    await require(modulo).miraEncargoCondicional({ supabase, apunta });
  } catch (error) {
    apunta(`Condicional: no se ha podido mirar el encargo (${String(error?.message ?? error).slice(0, 160)}).`);
  }

  try {
    const hora = Number(new Date(ahora).toLocaleString("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", hour12: false }));

    /* Partidos de Primera RFEF: de 10:00 a 22:30 como mucho. */
    if (hora < 8 || hora >= 23) return;

    if (ahora - (globalThis[FALLO] ?? 0) < REINTENTO_MS) return;

    const estado = leeJson(FICHERO_ESTADO, { lanzados: {} });
    estado.lanzados ??= {};

    const tok = token();

    /*
    | EL REPASO DE LA MAÑANA (24/11/2026): una vez al día, a partir de las 8,
    | los partidos de AYER se vuelven a leer aquí (un par de minutos). Si alguno
    | se quedó sin directo, así entra igual. Sólo escribe los partidos, no el
    | índice del día.
    */
    /* Revisión 24/11/2026: se da por hecho sólo si arranca; si el Chrome no abre, se reintenta cada 30 min. */
    if (hora >= 8 && estado.repasoDe !== diaDe(ahora) && ahora - (estado.repasoIntento ?? 0) > 30 * 60_000) {
      estado.repasoIntento = ahora;
      guardaJson(FICHERO_ESTADO, estado);
      const ayer = diaDe(ahora - 86_400_000);
      const registro = await lanzaAqui({ DIA: ayer, SIN_INDICE: "1", DURACION_MIN: "10", INTERVALO_S: "60" }, `repaso-${ayer}`);
      if (registro) {
        estado.repasoDe = diaDe(ahora);
        guardaJson(FICHERO_ESTADO, estado);
      }
      apunta(registro ? `Directo de Opta: repaso de los partidos del ${ayer} en marcha (por si alguno se quedó sin guardar).` : "Directo de Opta: el repaso de ayer no arranca (el Chrome de Opta no abre).");
    }

    /*
    | LA HUELLA, TRAS EL REPASO (01/12/2026, repaso de datos de Opta): la huella
    | táctica (opta:huella) se rehacía el lunes a las 05:11 UTC, ANTES de que el
    | repaso guardara los directos de la jornada: le faltaba la última (30
    | equipos con un partido menos). Ahora, media hora después de arrancar el
    | repaso, se rehace una vez al día con lo ya guardado (no necesita Chrome).
    */
    if (estado.repasoDe === diaDe(ahora) && estado.huellaDe !== diaDe(ahora) && ahora - (estado.repasoIntento ?? 0) > 30 * 60_000) {
      estado.huellaDe = diaDe(ahora);
      guardaJson(FICHERO_ESTADO, estado);
      fs.mkdirSync(CARPETA, { recursive: true });
      const salida = fs.openSync(path.join(CARPETA, `huella-${diaDe(ahora)}.log`), "a");
      const hijo = spawn(process.execPath, ["--env-file=.env.local", path.join(RAIZ, "scripts", "opta-huella.mjs")], {
        cwd: RAIZ,
        stdio: ["ignore", salida, salida],
        detached: true,
        windowsHide: true,
      });
      hijo.unref();
      apunta("Opta: huella táctica rehecha tras el repaso de la mañana (con la última jornada).");
    }

    /*
    | EL VÍDEO SEGUIDO DE CADA PARTE (09/12/2026). Para «Ver el tramo seguido»
    | del minuto a minuto: scripts/opta-video-partes.mjs pide a Opta el HLS de
    | cada parte de nuestros partidos (firma de 24 h; renueva las que caducan en
    | menos de 12). Cada 6 horas, con el Chrome de Opta.
    */
    if (ahora - (estado.videoPartes ?? 0) > 6 * 3_600_000) {
      estado.videoPartes = ahora;
      guardaJson(FICHERO_ESTADO, estado);
      fs.mkdirSync(CARPETA, { recursive: true });
      const salida = fs.openSync(path.join(CARPETA, `video-partes-${diaDe(ahora)}.log`), "a");
      const hijo = spawn(process.execPath, ["--env-file=.env.local", path.join(RAIZ, "scripts", "opta-video-partes.mjs")], {
        cwd: RAIZ,
        stdio: ["ignore", salida, salida],
        detached: true,
        windowsHide: true,
      });
      hijo.unref();
    }

    /*
    | OPTA DE LA TEMPORADA, LA MAÑANA DESPUÉS DE NUESTRO PARTIDO (07/12/2026).
    |
    | El analista: «si tengo un proveedor de datos tiro con él e indico que
    | pendiente del otro». Los documentos de temporada (opta:partidos,
    | opta:castilla…, de los que beben Data análisis y la ficha del jugador)
    | sólo se bajaban el lunes a las 6:30 (GitHub, y con retraso): el
    | Castilla-Jaén del domingo no salía. Ahora, veinte minutos después del
    | repaso de la mañana (que suelta el Chrome de Opta), si el último partido
    | del Castilla que guardó el directo es más nuevo que esos documentos, se
    | pide el encargo «opta» del vigía (scripts/opta-liga.mjs, el Chrome de
    | Opta de este ordenador). Una vez por partido.
    */
    if (estado.repasoDe === diaDe(ahora) && ahora - (estado.repasoIntento ?? 0) > 20 * 60_000 && estado.optaTemporadaMirado !== diaDe(ahora)) {
      estado.optaTemporadaMirado = diaDe(ahora);
      guardaJson(FICHERO_ESTADO, estado);
      await optaTrasNuestroPartido({ supabase, apunta, estado });
    }

    /*
    | EL REPASO DEL PRIMER EQUIPO (27/11/2026): el Real Madrid-PSV se quedó en
    | 3-1 (fue 5-1) porque la lectura de la noche se cortó antes de que Opta
    | tuviera todo, y el repaso de arriba sólo mira Primera RFEF. Media hora
    | después del de la categoría, si opta:rm es de ayer, se relee con su liga.
    */
    if (hora >= 8 && estado.repasoDe === diaDe(ahora) && estado.repasoRmDe !== diaDe(ahora) && ahora - (estado.repasoIntento ?? 0) > 30 * 60_000 && ahora - (estado.repasoRmIntento ?? 0) > 30 * 60_000) {
      estado.repasoRmIntento = ahora;
      guardaJson(FICHERO_ESTADO, estado);
      const ayer = diaDe(ahora - 86_400_000);
      /* 07/12/2026: «data->dia» es sintaxis de Supabase y la base de reserva no la entiende («columna no válida»): se lee el documento (pequeño, el índice del día). */
      const { data: fila } = await supabase.from("app_documents").select("data").eq("key", "opta:rm").maybeSingle();
      const data = fila?.data ? { dia: fila.data.dia, liga: fila.data.liga } : null;
      if (!data || String(data.dia ?? "").slice(0, 10) !== ayer || !data.liga) {
        estado.repasoRmDe = diaDe(ahora);
        guardaJson(FICHERO_ESTADO, estado);
      } else {
        const registro = await lanzaAqui({ DIA: ayer, SIN_INDICE: "1", DURACION_MIN: "10", INTERVALO_S: "60", LIGA: String(data.liga), EQUIPO: "Real Madrid", CLAVE: "opta:rm" }, `repaso-rm-${ayer}`);
        if (registro) {
          estado.repasoRmDe = diaDe(ahora);
          guardaJson(FICHERO_ESTADO, estado);
        }
        apunta(registro ? `Directo de Opta: repaso del partido del primer equipo del ${ayer} en marcha.` : "Directo de Opta: el repaso del primer equipo no arranca (el Chrome de Opta no abre).");
      }
    }

    /* El primer equipo, el Como, el PSG y el Arsenal: aparte (otra competición, otra clave), siempre aquí con el Chrome de Opta. */
    estado.lanzadosRm ??= {};
    for (const seguido of SEGUIDOS) {
      try {
        const suyos = await partidosDe(seguido, ahora, apunta);
        /* Lo lanzado se apunta por equipo: PSG-Arsenal en Champions lleva un directo para cada índice. */
        const yaDeEste = Object.fromEntries(Object.entries(estado.lanzadosRm).filter(([k]) => k.startsWith(`${seguido.registro}#`)).map(([k, v]) => [k.slice(seguido.registro.length + 1), v]));
        const toca = queToca(suyos, ahora, yaDeEste);
        if (!toca) continue;
        const p = toca.partidos[0];
        const liga = ligaOpta(p.competicion);
        const cuando = new Date(ahora).toISOString();
        if (!liga) {
          apunta(`Directo de Opta: ${p.local} - ${p.visitante} (${p.competicion || "competición sin nombre"}) no está en Opta ProVision; sin directo.`);
        } else {
          const registro = await lanzaAqui({ DURACION_MIN: String(Math.min(TOPE_MIN, 150)), INTERVALO_S: "60", LIGA: liga, EQUIPO: seguido.equipo, CLAVE: seguido.clave, INDICE: seguido.indice }, `${seguido.registro}-${diaDe(ahora).replace(/-/g, "")}`);
          if (!registro) {
            apunta(`Directo de Opta del ${seguido.nombre}: el Chrome de Opta no abre; se reintenta en la próxima vuelta.`);
            continue;
          }
          apunta(`Directo de Opta del ${seguido.nombre} lanzado (${liga}): ${p.local} - ${p.visitante} ${String(p.cuando).slice(11, 16)}.`);
        }
        for (const x of toca.partidos) estado.lanzadosRm[`${seguido.registro}#${claveDe(x)}`] = { lanzadoEn: cuando, liga };
        for (const [clave, v] of Object.entries(estado.lanzadosRm)) if (ahora - Date.parse(v.lanzadoEn ?? 0) > 31 * 86_400_000) delete estado.lanzadosRm[clave];
        guardaJson(FICHERO_ESTADO, estado);
      } catch (error) {
        apunta(`Directo de Opta del ${seguido.nombre}: no se ha podido mirar (${String(error?.message ?? error).slice(0, 160)}).`);
      }
    }

    const delCastilla = await partidosDelCastilla(supabase);
    const delGrupo = await horariosDelGrupo(ahora, apunta);

    const toca = queToca([...delCastilla, ...delGrupo], ahora, estado.lanzados);

    if (!toca) return;

    /* Sin token: aquí mismo, con el Chrome de Opta (antes sólo se avisaba y el partido se quedaba sin directo). */
    const codigo = tok ? await lanza(tok, toca.duracion) : (await lanzaAqui({ DURACION_MIN: String(toca.duracion), INTERVALO_S: "60" }, `directo-${diaDe(ahora)}`)) ? 201 : 0;

    if (codigo < 200 || codigo >= 300) {
      globalThis[FALLO] = ahora;
      apunta(tok ? `Directo de Opta: GitHub no lo ha lanzado (${codigo}); se reintenta en 5 min. Revisa el token y su permiso de Actions.` : "Directo de Opta: sin token de GitHub y el Chrome de Opta no abre; se reintenta en 5 min.");

      return;
    }

    const cuando = new Date(ahora).toISOString();

    for (const clave of toca.cubre) estado.lanzados[clave] = { lanzadoEn: cuando, duracion: toca.duracion };

    /* Lo de hace más de un mes, fuera. */
    for (const [clave, v] of Object.entries(estado.lanzados)) {
      if (ahora - Date.parse(v.lanzadoEn ?? 0) > 31 * 86_400_000) delete estado.lanzados[clave];
    }

    guardaJson(FICHERO_ESTADO, estado);

    apunta(`Directo de Opta lanzado solo${tok ? "" : " en este ordenador"} (${toca.duracion} min): ${toca.partidos.map((p) => `${p.local} - ${p.visitante} ${String(p.cuando).slice(11, 16)}`).join(" · ")}.`);
  } catch (error) {
    globalThis[FALLO] = ahora;
    apunta(`Directo de Opta: no se ha podido mirar (${String(error?.message ?? error).slice(0, 160)}).`);
  }
}

/** ¿Hay algo de este módulo corriendo? El vigía no lo recarga mientras tanto (25/12/2026). */
function ocupado() {
  return Boolean(globalThis[QUINIELA]?.enMarcha || globalThis[INFORME]?.enMarcha || globalThis[INFORME]?.programado);
}

module.exports = { ocupado, besoccerAbierto, motivoDeFallo, miraDirectoOpta, optaTrasNuestroPartido, calendarioConOpta, horariosDelGrupo, queToca, madridAInstante, claveDe, leeCalendarioEquipo, ligaOpta, SEGUIDOS };

/* ------------------------------------------------------------------ */
/*  PRUEBA EN SECO                                                     */
/* ------------------------------------------------------------------ */

if (require.main === module && process.argv.includes("--prueba")) {
  const assert = require("node:assert");

  /* Horas de Madrid: invierno (UTC+1) y verano (UTC+2). */
  assert.strictEqual(new Date(madridAInstante("2026-11-20T21:15")).toISOString(), "2026-11-20T20:15:00.000Z");
  assert.strictEqual(new Date(madridAInstante("2026-09-20T12:00")).toISOString(), "2026-09-20T10:00:00.000Z");
  assert.ok(Number.isNaN(madridAInstante("")));

  const t = (s) => madridAInstante(s);
  const partidos = [
    { cuando: "2026-11-22T12:00", local: "A", visitante: "B" },
    { cuando: "2026-11-22T16:00", local: "C", visitante: "D" },
    { cuando: "2026-11-22T18:00", local: "E", visitante: "F" },
    { cuando: "2026-11-22T18:30", local: "G", visitante: "H" },
    { cuando: "2026-11-22T21:15", local: "Real Madrid Castilla", visitante: "I" },
  ];

  /* 11:45: aún no. */
  assert.strictEqual(queToca(partidos, t("2026-11-22T11:45"), {}), null);

  /* 11:50: el de las 12:00 y nada más (el de las 16:00 cae fuera de 300 min con su final). */
  let r = queToca(partidos, t("2026-11-22T11:50"), {});
  assert.deepStrictEqual(r.cubre, ["2026-11-22T12:00|A|B"]);
  assert.strictEqual(r.duracion, 135);

  /* Ya lanzado: no se repite. */
  const lanzados = Object.fromEntries(r.cubre.map((c) => [c, { lanzadoEn: "x" }]));
  assert.strictEqual(queToca(partidos, t("2026-11-22T11:55"), lanzados), null);

  /* 15:50: el de las 16:00 y, por caber, los de las 18:00 y 18:30 (hasta las 20:35 = 285 min). */
  r = queToca(partidos, t("2026-11-22T15:50"), lanzados);
  assert.deepStrictEqual(r.cubre, ["2026-11-22T16:00|C|D", "2026-11-22T18:00|E|F", "2026-11-22T18:30|G|H"]);
  assert.strictEqual(r.duracion, 285);
  for (const c of r.cubre) lanzados[c] = { lanzadoEn: "x" };

  /* 18:20: nada (cubiertos). 21:05: el Castilla. */
  assert.strictEqual(queToca(partidos, t("2026-11-22T18:20"), lanzados), null);
  r = queToca(partidos, t("2026-11-22T21:05"), lanzados);
  assert.deepStrictEqual(r.cubre, ["2026-11-22T21:15|Real Madrid Castilla|I"]);
  assert.strictEqual(r.duracion, 135);

  /* El vigía estaba apagado y vuelve a las 22:00: aún se lanza (45 min jugados), con lo que queda. */
  r = queToca(partidos, t("2026-11-22T22:00"), lanzados);
  assert.strictEqual(r.duracion, 80);

  /* A las 23:00 ya no. */
  assert.strictEqual(queToca(partidos, t("2026-11-22T23:00"), lanzados), null);

  /* Partido sin hora: se ignora. */
  assert.strictEqual(queToca([{ cuando: "", local: "X", visitante: "Y" }], t("2026-11-22T12:00"), {}), null);

  /* El calendario del primer equipo: competición de BeSoccer → la de Opta. */
  const html = `<a id="match-1" starttime="2026-12-09T21:00:00+01:00"><div class="name">Arsenal</div><div class="name">Real Madrid</div>"description": "Partido Champions League. Jornada 6: Arsenal vs Real Madrid"</a><a id="match-2" starttime="2026-12-02T19:00:00+01:00"><div class="name">Real Sociedad</div><div class="name">Real Madrid</div>"description": "Partido Primera División. Jornada 23: Real Sociedad vs Real Madrid"</a><a id="match-3" starttime="2027-01-08T20:00:00+01:00"><div class="name">X</div><div class="name">Real Madrid</div>"description": "Partido Supercopa de España: X vs Real Madrid"</a>`;
  const cal = leeCalendarioEquipo(html);
  assert.deepStrictEqual(cal.map((x) => [x.cuando, x.competicion, ligaOpta(x.competicion)]), [
    ["2026-12-09T21:00", "Champions League", "UEFA Champions League"],
    ["2026-12-02T19:00", "Primera División", "Primera Division"],
    ["2027-01-08T20:00", "Supercopa de España", ""],
  ]);

  console.log("Prueba en seco: bien.");
}
