/*
| EL ÚNICO QUE PUBLICA DATOS EN GITHUB (25/12/2026).
|
| Hasta hoy nueve scripts subían por su cuenta y tenían dos problemas:
|
|   1. Con un commit de código sin subir en el ordenador del club se negaban
|      (código 9) y los datos se quedaban días sin publicar.
|   2. Nadie miraba si Render estaba compilando: un push en plena compilación
|      la cancela sin avisar (pasó el 24/12).
|
| Este script sube SÓLO los ficheros que se le dan, encima de origin/main y sin
| arrastrar los commits locales de código. No usa una copia del repo: arma el
| commit con git a pelo (un índice temporal en .cache/git-publica, `read-tree`
| de origin/main, `hash-object` de los ficheros tal y como están en la carpeta
| de trabajo, `write-tree` y `commit-tree`) y lo empuja a main. No hay
| checkout que ocupe disco ni ficheros que Tailwind, eslint o tsc puedan
| rastrear. Si main del ordenador del club estaba igual que origin/main, se
| adelanta solo (ref e índice de esos ficheros); si tiene commits propios, se
| queda como está y un `git pull --rebase --autostash` lo pone al día sin
| conflictos (los ficheros de la carpeta ya son los publicados).
|
|   node scripts/git-publica.cjs --mensaje "<mensaje>" <rutas…>
|        --en-seco   todo menos el commit y el push (dice qué subiría)
|        --esperar   si Render compila, espera (máx. 25 min) en vez de dejarlo en cola
|   node scripts/git-publica.cjs --cola     sube lo que quedó en cola (lo lanza el vigía)
|
| Render compilando: `publica-prepara.mjs --publicar` deja
| `.cache/render-build.json` {etiqueta, sello, desde}. Mientras exista y la web
| (rmcf-castilla.onrender.com/publicado.txt) no enseñe el sello de esa
| etiqueta, no se empuja nada: se deja en `.cache/git-publica/cola.json` y se
| sale con 0. Pasados 25 minutos el candado se da por muerto. El vigía
| reintenta la cola en su siguiente vuelta.
|
| Los datos siempre van con [skip render]: compilan en el lote de publicar.
|
| Códigos: 0 subido, sin cambios o en cola · 4 ha fallado. Última línea: RESUMEN.
*/

const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const RAIZ = path.join(__dirname, "..");
const CARPETA = path.join(RAIZ, ".cache", "git-publica");
const FICHERO_COLA = path.join(CARPETA, "cola.json");
const CANDADO = path.join(CARPETA, "candado");
const REGISTRO = path.join(CARPETA, "registro.log");
const BLOQUEO_RENDER = path.join(RAIZ, ".cache", "render-build.json");
const WEB_PUBLICADO = "https://rmcf-castilla.onrender.com/publicado.txt";
const TOPE_BUILD_MS = 25 * 60_000;
const CANDADO_MUERTO_MS = 10 * 60_000;
/** Una entrada de la cola que falla tantas veces se deja (queda en el registro). */
const MAX_INTENTOS = 12;

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

function git(args, { env, input } = {}) {
  return execFileSync("git", args, {
    cwd: RAIZ,
    encoding: "utf8",
    input,
    stdio: [input === undefined ? "ignore" : "pipe", "pipe", "pipe"],
    env: env ? { ...process.env, ...env } : process.env,
    maxBuffer: 256 * 1024 * 1024,
    windowsHide: true,
  }).replace(/\s+$/, "");
}

/** Un error de git en una línea útil. */
const motivoDe = (e) =>
  String(e?.stderr || e?.stdout || e?.message || e)
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .slice(-2)
    .join(" · ")
    .slice(0, 300);

function anota(texto) {
  try {
    fs.mkdirSync(CARPETA, { recursive: true });
    if (fs.existsSync(REGISTRO) && fs.statSync(REGISTRO).size > 500_000) fs.renameSync(REGISTRO, `${REGISTRO}.anterior`);
    fs.appendFileSync(REGISTRO, `${new Date().toLocaleString("es-ES")} · ${texto}\n`);
  } catch {
    /* sin registro se sigue */
  }
}

/* ------------------------------------------------------------------ */
/*  RENDER COMPILANDO                                                  */
/* ------------------------------------------------------------------ */

/** "render-20261225-0000" → "2026-12-25T00:00Z" (el formato de public/publicado.txt). */
function selloDeEtiqueta(etiqueta) {
  const m = /(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})/.exec(String(etiqueta ?? ""));
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}Z` : "";
}

/** Lo que dice la web ahora mismo ("" si no contesta). */
async function selloEnLaWeb() {
  try {
    const r = await fetch(`${WEB_PUBLICADO}?t=${Date.now()}`, { cache: "no-store", signal: AbortSignal.timeout(45_000) });
    if (!r.ok) return "";
    const texto = (await r.text()).trim();
    return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}Z$/.test(texto) ? texto : "";
  } catch {
    return "";
  }
}

/**
 * ¿Está Render compilando una publicación? Si el candado está muerto (más de
 * 25 min) o la web ya enseña su sello, se borra y se dice que no.
 */
async function renderCompilando() {
  let candado;
  try {
    candado = JSON.parse(fs.readFileSync(BLOQUEO_RENDER, "utf8"));
  } catch {
    if (fs.existsSync(BLOQUEO_RENDER)) fs.rmSync(BLOQUEO_RENDER, { force: true });
    return { compilando: false };
  }

  const desde = Date.parse(candado?.desde ?? "");
  const minutos = Number.isFinite(desde) ? Math.round((Date.now() - desde) / 60_000) : Infinity;

  if (!Number.isFinite(desde) || Date.now() - desde > TOPE_BUILD_MS) {
    fs.rmSync(BLOQUEO_RENDER, { force: true });
    anota(`candado de Render ${candado?.etiqueta ?? "?"} muerto (${Number.isFinite(minutos) ? `${minutos} min` : "sin fecha"}): se quita`);
    return { compilando: false, muerto: true };
  }

  const sello = candado.sello || selloDeEtiqueta(candado.etiqueta);
  const enWeb = await selloEnLaWeb();

  if (sello && enWeb && enWeb >= sello) {
    fs.rmSync(BLOQUEO_RENDER, { force: true });
    anota(`Render ya sirve ${candado.etiqueta ?? sello}: se quita el candado`);
    return { compilando: false };
  }

  return { compilando: true, etiqueta: candado.etiqueta ?? sello, minutos, enWeb };
}

/** Espera a que Render acabe (o a que el candado muera). Devuelve los minutos esperados. */
async function esperaRender({ alEsperar } = {}) {
  const t0 = Date.now();
  let r = await renderCompilando();
  let dicho = false;
  while (r.compilando) {
    if (!dicho && alEsperar) alEsperar(r);
    dicho = true;
    await espera(30_000);
    r = await renderCompilando();
  }
  return Math.round((Date.now() - t0) / 60_000);
}

/* ------------------------------------------------------------------ */
/*  COLA Y CANDADO                                                     */
/* ------------------------------------------------------------------ */

function leeCola() {
  try {
    const c = JSON.parse(fs.readFileSync(FICHERO_COLA, "utf8"));
    return Array.isArray(c?.entradas) ? c.entradas.filter((e) => e && Array.isArray(e.rutas)) : [];
  } catch {
    return [];
  }
}

function guardaCola(entradas) {
  fs.mkdirSync(CARPETA, { recursive: true });
  if (!entradas.length) {
    fs.rmSync(FICHERO_COLA, { force: true });
    return;
  }
  const temporal = `${FICHERO_COLA}.${process.pid}`;
  fs.writeFileSync(temporal, JSON.stringify({ entradas }, null, 1));
  fs.renameSync(temporal, FICHERO_COLA);
}

const hayCola = () => leeCola().length > 0;

/** Junta entradas con el mismo mensaje (las rutas se unen). */
function junta(entradas) {
  const porMensaje = new Map();
  for (const e of entradas) {
    const previa = porMensaje.get(e.mensaje);
    if (previa) {
      previa.rutas = [...new Set([...previa.rutas, ...e.rutas])];
      previa.intentos = Math.max(previa.intentos ?? 0, e.intentos ?? 0);
    } else porMensaje.set(e.mensaje, { ...e, rutas: [...new Set(e.rutas)] });
  }
  return [...porMensaje.values()];
}

async function cogeCandado() {
  fs.mkdirSync(CARPETA, { recursive: true });
  for (let i = 0; i < 60; i++) {
    try {
      fs.mkdirSync(CANDADO);
      fs.writeFileSync(path.join(CANDADO, "pid"), String(process.pid));
      return true;
    } catch {
      try {
        if (Date.now() - fs.statSync(CANDADO).mtimeMs > CANDADO_MUERTO_MS) {
          fs.rmSync(CANDADO, { recursive: true, force: true });
          continue;
        }
      } catch {
        continue;
      }
      await espera(5_000);
    }
  }
  return false;
}

const sueltaCandado = () => fs.rmSync(CANDADO, { recursive: true, force: true });

/* ------------------------------------------------------------------ */
/*  LOS FICHEROS                                                       */
/* ------------------------------------------------------------------ */

/** Rutas del repo (con «/»), con las carpetas abiertas en sus ficheros. Las que no existen se saltan. */
function abreRutas(rutas, avisos) {
  const ficheros = new Set();
  for (const ruta of rutas) {
    const absoluta = path.resolve(RAIZ, ruta);
    const rel = path.relative(RAIZ, absoluta).replace(/\\/g, "/");
    if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) {
      avisos.push(`${ruta}: fuera del repo, se salta`);
      continue;
    }
    if (rel === ".git" || rel.startsWith(".git/")) {
      avisos.push(`${rel}: no se publica`);
      continue;
    }
    let datos;
    try {
      datos = fs.statSync(absoluta);
    } catch {
      avisos.push(`${rel}: no existe, se salta`);
      continue;
    }
    if (datos.isDirectory()) {
      const lista = git(["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", rel]).split("\0").filter(Boolean);
      for (const f of lista) if (fs.existsSync(path.join(RAIZ, f))) ficheros.add(f);
      continue;
    }
    const seguido = git(["ls-files", "--", rel]) !== "";
    if (!seguido) {
      let ignorado = false;
      try {
        git(["check-ignore", "-q", "--", rel]);
        ignorado = true;
      } catch {
        /* no está ignorado */
      }
      if (ignorado) {
        avisos.push(`${rel}: está en .gitignore, se salta`);
        continue;
      }
    }
    ficheros.add(rel);
  }
  return [...ficheros].sort();
}

/**
 * El commit de los ficheros encima de `base`, sin tocar la carpeta de trabajo
 * ni su índice. `null` si no cambia nada. En seco no se crea el commit.
 */
function armaCommit(base, ficheros, mensaje, enSeco) {
  fs.mkdirSync(CARPETA, { recursive: true });
  const indice = path.join(CARPETA, `indice-${process.pid}`);
  const env = { GIT_INDEX_FILE: indice };
  try {
    git(["read-tree", base], { env });
    /* Con la ruta, git aplica sus filtros (fin de línea): el blob es el mismo que daría `git add`. */
    const blobs = git(["hash-object", "-w", "--stdin-paths"], { input: `${ficheros.join("\n")}\n` }).split(/\r?\n/);
    if (blobs.length !== ficheros.length) throw new Error(`hash-object devolvió ${blobs.length} de ${ficheros.length}`);

    const quiero = new Set(ficheros);
    const modos = new Map();
    for (const fila of git(["ls-files", "-s", "-z"], { env }).split("\0")) {
      const m = /^(\d{6}) [0-9a-f]{40} \d\t(.+)$/.exec(fila);
      if (m && quiero.has(m[2])) modos.set(m[2], m[1]);
    }
    const info = `${ficheros.map((f, i) => `${modos.get(f) === "100755" ? "100755" : "100644"} ${blobs[i]}\t${f}`).join("\n")}\n`;
    git(["update-index", "--index-info"], { env, input: info });

    const arbol = git(["write-tree"], { env });
    if (arbol === git(["rev-parse", `${base}^{tree}`])) return null;

    /* Con -z: los nombres con tildes salen tal cual, sin las comillas de git. */
    const trozos = git(["diff-tree", "-r", "-z", "--name-status", `${base}^{tree}`, arbol]).split("\0").filter(Boolean);
    const cambios = [];
    for (let i = 0; i + 1 < trozos.length; i += 2) cambios.push(`${trozos[i]}\t${trozos[i + 1]}`);
    const commit = enSeco ? null : git(["commit-tree", arbol, "-p", base, "-F", "-"], { input: mensaje });
    return { commit, arbol, cambios, info };
  } finally {
    fs.rmSync(indice, { force: true });
    fs.rmSync(`${indice}.lock`, { force: true });
  }
}

/**
 * Si main del ordenador del club estaba en la base, se adelanta al commit
 * publicado: primero el índice de esos ficheros (que ya están así en la
 * carpeta), después la ref. Nunca toca la carpeta de trabajo.
 */
function adelantaMain(commit, ficherosCambiados, info) {
  let rama = "";
  try {
    rama = git(["symbolic-ref", "-q", "HEAD"]);
  } catch {
    /* HEAD suelto */
  }
  if (rama !== "refs/heads/main") return "la carpeta no está en main: se queda como está";

  const head = git(["rev-parse", "HEAD"]);
  try {
    git(["merge-base", "--is-ancestor", head, commit]);
  } catch {
    return "main tiene commits propios sin subir: se queda como está (un «git pull --rebase --autostash» lo pone al día sin conflictos)";
  }

  /* Sólo si lo que separa main del commit son exactamente estos ficheros: si
     otro ordenador subió algo más, adelantar dejaría esos ficheros viejos en
     la carpeta como si alguien los hubiera revertido. */
  const separa = git(["diff", "--name-only", "-z", head, commit]).split("\0").filter(Boolean);
  const nuestros = new Set(ficherosCambiados);
  if (separa.some((f) => !nuestros.has(f))) return "en GitHub hay más cambios que estos datos: main se queda como está hasta el próximo «git pull»";

  try {
    git(["update-index", "--index-info"], { input: info });
  } catch (e) {
    return `no se ha podido poner al día el índice (${motivoDe(e)}): main se queda como está`;
  }
  try {
    git(["update-ref", "-m", "git-publica: datos publicados", "refs/heads/main", commit, head]);
  } catch (e) {
    return `no se ha podido adelantar main (${motivoDe(e)})`;
  }
  return "main al día";
}

const conSkip = (mensaje) => (/\[skip render\]/i.test(mensaje) ? mensaje : `${mensaje} [skip render]`);

/**
 * Sube las entradas como UN commit. Devuelve { codigo, resumen }.
 */
async function sube(entradas, { enSeco = false } = {}) {
  const avisos = [];
  const rutas = [...new Set(entradas.flatMap((e) => e.rutas))];
  const ficheros = abreRutas(rutas, avisos);
  for (const a of avisos) console.log(`aviso: ${a}`);

  if (!ficheros.length) return { codigo: 0, resumen: "ningún fichero que subir", vacio: true };

  const mensajes = [...new Set(entradas.map((e) => String(e.mensaje || "Datos").replace(/\s*\[skip render\]\s*/gi, " ").trim()))];
  const mensaje = conSkip(mensajes.length === 1 ? mensajes[0] : `Datos pendientes: ${mensajes.join(" · ")}`.slice(0, 600));

  for (let vuelta = 0; vuelta < 2; vuelta++) {
    try {
      git(["fetch", "-q", "origin", "main"]);
    } catch (e) {
      return { codigo: 4, resumen: `no se ha podido traer origin/main (${motivoDe(e)})` };
    }
    const base = git(["rev-parse", "origin/main"]);
    const hecho = armaCommit(base, ficheros, mensaje, enSeco);

    if (!hecho) return { codigo: 0, resumen: `sin cambios: los ${ficheros.length} fichero(s) ya están así en GitHub` };

    if (enSeco) {
      console.log(`EN SECO · base ${base.slice(0, 7)} (origin/main) · árbol ${hecho.arbol.slice(0, 7)}`);
      console.log(`EN SECO · mensaje: ${mensaje}`);
      for (const c of hecho.cambios.slice(0, 30)) console.log(`EN SECO ·   ${c}`);
      if (hecho.cambios.length > 30) console.log(`EN SECO ·   … y ${hecho.cambios.length - 30} más`);
      return { codigo: 0, resumen: `en seco: subiría ${hecho.cambios.length} fichero(s) encima de origin/main ${base.slice(0, 7)} (no se ha hecho commit ni push)` };
    }

    try {
      git(["push", "-q", "origin", `${hecho.commit}:refs/heads/main`]);
    } catch (e) {
      const motivo = motivoDe(e);
      if (vuelta === 0 && /non-fast-forward|fetch first|rejected|stale info/i.test(motivo)) {
        console.log("GitHub se ha movido mientras tanto: otra vuelta");
        continue;
      }
      return { codigo: 4, resumen: `el push ha fallado (${motivo})` };
    }

    const cambiados = hecho.cambios.map((c) => c.split("\t").pop());
    const main = adelantaMain(hecho.commit, cambiados, hecho.info);
    return { codigo: 0, resumen: `subido ${hecho.commit.slice(0, 7)} (${cambiados.length} fichero(s)) · ${main}`, commit: hecho.commit };
  }
  return { codigo: 4, resumen: "el push ha fallado dos veces" };
}

/* ------------------------------------------------------------------ */
/*  PRINCIPAL                                                          */
/* ------------------------------------------------------------------ */

function argumentos(argv) {
  const r = { mensaje: "", rutas: [], enSeco: false, esperar: false, cola: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--mensaje" || a === "-m") r.mensaje = argv[++i] ?? "";
    else if (a === "--en-seco") r.enSeco = true;
    else if (a === "--esperar") r.esperar = true;
    else if (a === "--cola") r.cola = true;
    else r.rutas.push(a);
  }
  return r;
}

async function principal() {
  const a = argumentos(process.argv.slice(2));

  if (!a.cola && (!a.rutas.length || !a.mensaje.trim())) {
    console.log('Uso: node scripts/git-publica.cjs --mensaje "<mensaje>" <rutas…> [--en-seco] [--esperar] · o --cola');
    return { codigo: 4, resumen: "faltan el mensaje o las rutas" };
  }

  if (!(await cogeCandado())) return { codigo: 4, resumen: "otro git-publica lleva más de cinco minutos con el candado" };

  try {
    const enCola = leeCola();
    const nuevas = a.cola ? [] : [{ mensaje: a.mensaje.trim(), rutas: a.rutas, en: new Date().toISOString() }];
    /* En seco no se mezcla la cola: se prueba sólo lo pedido. */
    const todas = junta(a.enSeco ? nuevas : [...enCola, ...nuevas]);

    if (!todas.length) return { codigo: 0, resumen: "nada en cola" };

    const render = await renderCompilando();
    if (render.compilando) {
      if (a.esperar) {
        console.log(`Render está compilando ${render.etiqueta} (${render.minutos} min): se espera…`);
        const minutos = await esperaRender();
        console.log(`Render libre tras ${minutos} min de espera`);
      } else {
        if (!a.enSeco) guardaCola(todas);
        return { codigo: 0, resumen: `Render está compilando ${render.etiqueta} (desde hace ${render.minutos} min): ${a.enSeco ? "en seco, se dejaría en cola" : `en cola (${todas.length}), lo sube el vigía cuando acabe`}` };
      }
    }

    const r = await sube(todas, { enSeco: a.enSeco });

    if (!a.enSeco) {
      if (r.codigo === 0) guardaCola([]);
      else {
        /* Que el vigía lo reintente; lo que ya ha fallado muchas veces se deja. */
        const otra = todas.map((e) => ({ ...e, intentos: (e.intentos ?? 0) + 1, ultimoFallo: r.resumen }));
        const vivas = otra.filter((e) => e.intentos < MAX_INTENTOS);
        for (const e of otra.filter((x) => x.intentos >= MAX_INTENTOS)) anota(`se deja de reintentar «${e.mensaje}» tras ${e.intentos} fallos: ${r.resumen}`);
        guardaCola(vivas);
        if (vivas.length) r.resumen += " · queda en cola para el vigía";
      }
    }
    return r;
  } finally {
    sueltaCandado();
  }
}

if (require.main === module) {
  principal()
    .catch((e) => ({ codigo: 4, resumen: `se ha roto (${motivoDe(e)})` }))
    .then(({ codigo, resumen }) => {
      anota(`${codigo === 0 ? "bien" : "FALLO"} · ${resumen}`);
      console.log(`RESUMEN: ${resumen}`);
      process.exitCode = codigo;
    });
}

module.exports = { renderCompilando, esperaRender, selloDeEtiqueta, hayCola, BLOQUEO_RENDER, FICHERO_COLA };
