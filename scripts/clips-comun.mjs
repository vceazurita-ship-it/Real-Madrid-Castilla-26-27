/**
 * LO COMÚN DE LOS DOS MONTAJES DE CLIPS DE OPTA (29/11/2026).
 *
 * scripts/opta-clips-jugador.mjs (cada jugador rival) y
 * scripts/opta-clips-castilla.mjs (los nuestros tras el partido) cortan igual:
 * piden a Opta un tramo de sobra de cada acción, leen el reloj del marcador
 * para saber cuánto adelanta Opta ESE clip, y cortan de `antes` a `despues`
 * de verdad alrededor del momento de la acción. Desde el 29/11/2026 además:
 *
 *   - FOTOGRAMA. De cada clip se guarda un JPG pequeño (640×360) del instante
 *     de la acción: es la imagen en la que el analista toca al jugador.
 *   - MARCA. La del analista (punto e instante) manda; la automática sólo con
 *     --lupa-auto (apagada por defecto: «las lupas no señalan al jugador
 *     correcto, fallan muchísimo»). Con --mide-lupa, en los clips que el
 *     analista ha marcado se mira también qué habría marcado la automática y
 *     se apunta si acierta (.cache/lupa-medida.jsonl): así se sabe de verdad
 *     cuántas acierta antes de volver a encenderla.
 *
 * Sin red ni base: se prueba con un vídeo local como si fuera Opta.
 */
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { relojDeClips, analiza, kitDe, pinta, marcaManual, decideAuto, aciertaAuto, hayVision, DESFASE_POR_DEFECTO } = require("./vision/marca.cjs");

export const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
export const FFMPEG = path.join(RAIZ, "node_modules", "ffmpeg-static", process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg");
export { DESFASE_POR_DEFECTO, hayVision };

export const ESCALA = "scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2:color=black,fps=25,setsar=1";
/* Calidad (27/11/2026): intermedio casi sin pérdida y UNA sola compresión al final. */
/* 02/12/2026 (el analista, por el tope de Backblaze): 720p igual, algo más comprimido (crf 23, 1,5 Mb/s): ~40 % menos. */
export const SALIDA = ["-an", "-c:v", "libx264", "-preset", "medium", "-tune", "film", "-crf", "23", "-maxrate", "1500k", "-bufsize", "3000k", "-pix_fmt", "yuv420p", "-video_track_timescale", "12800"];
export const INTERMEDIO = ["-an", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "12", "-pix_fmt", "yuv420p", "-video_track_timescale", "12800"];
/* Lo que se pide de más tras el clip, para poder leer el reloj y saltar lo que adelanta Opta. */
export const SOBRA = 12;

export function ffmpeg(args, cwd, tope = 180_000) {
  return new Promise((ok) => {
    const p = spawn(FFMPEG, ["-y", "-loglevel", "error", ...args], { cwd, windowsHide: true });
    let err = "";
    p.stderr.on("data", (d) => (err += d));
    const reloj = setTimeout(() => p.kill(), tope);
    p.on("close", (c) => {
      clearTimeout(reloj);
      ok(c === 0 ? null : err.slice(0, 300) || `ffmpeg ${c}`);
    });
  });
}

/** Lo que dura de verdad un fichero (Opta a veces da unas décimas menos de lo pedido). */
export function duracion(dir, fichero) {
  return new Promise((ok) => {
    const p = spawn(FFMPEG, ["-hide_banner", "-i", fichero], { cwd: dir, windowsHide: true });
    let err = "";
    p.stderr.on("data", (d) => (err += d));
    p.on("close", () => {
      const m = err.match(/Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/);
      ok(m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null);
    });
  });
}

export const claveCorte = (c) => `${c.partido}|${c.parte}|${c.segundo}`;
/** Dónde va el fotograma de un clip: `<carpeta>/f-<hash de la clave>.jpg`. */
export const rutaFoto = (carpeta, clave) => `${carpeta}/f-${crypto.createHash("sha1").update(clave).digest("hex").slice(0, 12)}.jpg`;

/**
 * Pide a Opta el bruto de cada corte. `cortes` llevan `antes` y `despues` DE
 * VERDAD (segundos alrededor del momento de Opta); `pide(c, pideAntes,
 * pideDespues)` devuelve lo de opta.video ({ url } | { sesion } | { error }).
 * Lanza { sesion: true } si la sesión de Opta caduca a medias.
 */
export async function pideBrutos({ dir, cortes, pide, log = console.log }) {
  const brutos = [];
  for (const [n, c] of cortes.entries()) {
    /* `antes`/`despues` pueden ser negativos (recortado más allá del instante, 15/12/2026): se pide desde el instante como poco. */
    const pideAntes = Math.max(0, Math.ceil(c.antes));
    const pideDespues = Math.max(0, Math.ceil(c.despues)) + SOBRA;
    const v = await pide(c, pideAntes, pideDespues);
    if (v?.sesion) throw Object.assign(new Error("sesión de Opta caducada"), { sesion: true });
    if (!v?.url) {
      log(`      ${minuto(c.segundo)} ${c.que || c.tipo}: Opta no da el vídeo (${v?.error ?? "sin enlace"})`);
      continue;
    }
    const bruto = `r${n}.mp4`;
    const error = await ffmpeg(["-i", v.url, "-t", String(pideAntes + pideDespues), "-an", "-c", "copy", bruto], dir);
    if (error) {
      log(`      ${minuto(c.segundo)} ${c.que || c.tipo}: ${error.split(/\r?\n/)[0]}`);
      continue;
    }
    brutos.push({ c, n, bruto, inicioPedido: c.segundo - pideAntes });
  }
  return brutos;
}

/**
 * Cuánto saltar al principio de cada bruto para que el clip empiece de verdad
 * `antes` segundos antes de la acción: el reloj del marcador de cada clip y,
 * si no se lee, la mediana de su partido y parte (o el desfase de siempre).
 */
export async function saltos({ dir, brutos, log = console.log }) {
  const relojes = await relojDeClips({ dir, lista: brutos, ffmpeg: FFMPEG });
  const adelanto = brutos.map((b, i) => (relojes[i] == null ? null : b.inicioPedido - relojes[i]));
  const valido = (x) => x != null && x >= -2 && x <= 20;
  const medianaDe = (b) => {
    const v = brutos.map((x, i) => (x.c.partido === b.c.partido && x.c.parte === b.c.parte ? adelanto[i] : null)).filter(valido).sort((x, y) => x - y);
    return v.length ? v[Math.floor(v.length / 2)] : DESFASE_POR_DEFECTO;
  };
  log(`      reloj leído en ${relojes.filter((x) => x != null).length} de ${brutos.length} clips`);
  const salida = brutos.map((b, i) => {
    const d = valido(adelanto[i]) ? adelanto[i] : medianaDe(b);
    /* El bruto arranca en (segundo − pideAntes − d); el clip bueno, en (segundo − antes). */
    return Math.max(0, Math.round((b.c.segundo - b.c.antes - (b.inicioPedido - d)) * 100) / 100);
  });
  /* 02/12/2026 («certeza absoluta»): cuántos clips casaron con el reloj del marcador. Con 0, el corte es a ciegas. */
  salida.leidos = adelanto.filter(valido).length;
  return salida;
}

/** El JPG pequeño del instante de la acción (`en` = segundos dentro del bruto). */
export async function fotograma({ dir, bruto, en, salida }) {
  const error = await ffmpeg(["-ss", String(Math.max(0, en)), "-i", bruto, "-frames:v", "1", "-vf", `${ESCALA},scale=640:360`, "-q:v", "5", salida], dir, 60_000);
  const ruta = path.join(dir, salida);
  return !error && fs.existsSync(ruta) ? fs.readFileSync(ruta) : null;
}

/**
 * La marca de cada clip y su compresión final. `cortados` = [{ c, k, m }]
 * (k: el intermedio con rótulos; m: la salida). La marca del analista
 * (`c.punto`) manda; sin ella, la automática sólo con `lupaAuto`; con
 * `mideLupa`, en los marcados por el analista se compara la automática.
 * `kitDeGrupo(c)` agrupa los clips del mismo partido para aprender la camiseta.
 */
/**
 * LOS EFECTOS DEL VÍDEO DEL CANAL EN CADA CLIP (01/12/2026). Encendidos por
 * defecto; el editor del laboratorio los apaga clip a clip (`c.efectos`, ver
 * lib/clips-edicion.ts). La franja lleva el rótulo del clip (lo que hace) y,
 * si no hay, el nombre.
 */
export function efectosDeCorte(c, nombre) {
  const e = c.efectos ?? {};
  return { estilo: "canal", pausa: e.pausa !== false, haz: e.haz !== false, texto: String(c.que || c.titulo || nombre || "").slice(0, 90) };
}

export async function marcaYComprime({ dir, cortados, nombre, lupaAuto = false, mideLupa = false, conBalon = () => false, grupo = (c) => c.partido, salidaExtra = [], log = console.log }) {
  const auto = (lupaAuto || mideLupa) && hayVision();
  const cabezas = new Map();
  if (auto) {
    /* Todos: la camiseta se aprende de los clips con balón, estén marcados o no. */
    for (const x of cortados) {
      const an = await analiza({ dir, entrada: x.k, segundo: x.c.antes, json: `${x.k}.json` });
      x.cabeza = an?.cabeza ?? null;
      x.json = `${x.k}.json`;
    }
    for (const g of new Set(cortados.map((x) => grupo(x.c)))) {
      cabezas.set(g, kitDe(cortados.filter((x) => grupo(x.c) === g && conBalon(x.c)).map((x) => x.cabeza)));
    }
  }
  const medidas = [];
  const salida = [...SALIDA, ...salidaExtra];
  for (const x of cortados) {
    const { c, k, m } = x;
    let r = { marcado: false };
    if (c.punto) {
      if (mideLupa && x.json) {
        const kit = cabezas.get(grupo(c));
        const a = await decideAuto({ dir, json: x.json, kit });
        const tAnalista = c.antes + (c.punto.t ?? 0);
        const acierta = a ? aciertaAuto(a, c.punto, tAnalista, a.ancho || 1280, a.alto || 720) : null;
        medidas.push({ clave: claveCorte(c), auto: a ? (acierta ? "acierta" : "falla") : "no marca", motivo: a?.motivo ?? (kit ? "sin decisión" : "sin camiseta clara") });
      }
      /*
      | 01/12/2026 (el analista: «quita el rótulo mientras dura la pausa»): si
      | el clip trae su rótulo aparte (`x.rotulo`, los drawtext sin pintar en
      | k), la marca sale a un intermedio y el rótulo se pinta DESPUÉS, apagado
      | en los segundos de la pausa (los dice marca-jugador.py): en la pausa
      | sólo se lee la franja, como en el vídeo del canal.
      */
      const destino = x.rotulo ? `r${m}` : m;
      r = await marcaManual({ dir, entrada: k, salida: destino, punto: c.punto, segundo: c.antes + (c.punto.t ?? 0), nombre, ffmpeg: FFMPEG, salidaFfmpeg: x.rotulo ? INTERMEDIO : salida, efectos: efectosDeCorte(c, nombre) });
      if (r.marcado) r.quien = "analista";
      if (x.rotulo) {
        const apaga = Array.isArray(r.pausa) && r.pausa.length === 2 ? `:enable='not(between(t,${r.pausa[0]},${r.pausa[1]}))'` : "";
        const vf = x.rotulo.split(/,(?=drawtext=)/).map((f) => f + apaga).join(",");
        const err = await ffmpeg(["-i", destino, "-vf", vf, ...salida, m], dir);
        if (err) await ffmpeg(["-i", destino, ...salida, m], dir);
        fs.rmSync(path.join(dir, destino), { force: true });
        x.rotulo = null;
        r.conRotulo = true;
      }
    } else if (lupaAuto && !c.sinJugador && x.json) {
      r = await pinta({ dir, entrada: k, salida: m, json: x.json, nombre, kit: cabezas.get(grupo(c)), ffmpeg: FFMPEG, salidaFfmpeg: salida, efectos: efectosDeCorte(c, nombre) });
      if (r.marcado) r.quien = "auto";
    }
    /* Sin marca, se comprime aquí (la única vez); con el rótulo aparte, se pinta en la misma pasada. */
    if (!r.marcado && !r.conRotulo) await ffmpeg(["-i", k, ...(x.rotulo ? ["-vf", x.rotulo] : []), ...salida, m], dir);
    x.marca = r;
    fs.rmSync(path.join(dir, k), { force: true });
  }
  if (medidas.length) {
    const dirCache = path.join(RAIZ, ".cache");
    try {
      fs.mkdirSync(dirCache, { recursive: true });
      fs.appendFileSync(path.join(dirCache, "lupa-medida.jsonl"), medidas.map((x) => JSON.stringify({ en: new Date().toISOString(), nombre, ...x })).join("\n") + "\n");
    } catch {
      /* sin apunte: la medida sale en el registro igual */
    }
    const n = (q) => medidas.filter((x) => x.auto === q).length;
    log(`      lupa automática contra la del analista: acierta ${n("acierta")}, falla ${n("falla")}, no marca ${n("no marca")} (de ${medidas.length})`);
  }
  return medidas;
}

export const minuto = (segundo) => `${Math.floor(segundo / 60) + 1}'`;
