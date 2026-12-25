/**
 * CORTAR UN TRAMO DEL VÍDEO DE HUDL (03/11/2026).
 *
 * Lo comparten el vídeo del informe (`partido/video-informe.mjs`) y los
 * cortes de cada gol (`goles-liga.mjs`). La retransmisión de Hudl va en HLS
 * con trozos de ~4 s cuyos nombres NO son correlativos: se leen de `hls.json`
 * (lo deja `hudl-partido.mjs` junto al timeline). Los trozos van firmados con
 * cookies de CloudFront: ffmpeg contra el m3u8 da 403, así que se bajan con
 * las cookies de la sesión de Chrome (`cabecerasPara`, sólo en memoria), se
 * pegan detrás del `init` y ffmpeg recorta y recodifica el tramo.
 *
 * Hudl a veces devuelve un trozo vacío o a medias: tres intentos, ampliando
 * un trozo por cada lado, y el corte sólo vale si tiene imagen y dura al
 * menos la mitad de lo pedido (`corteValido`).
 */

import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

import { cabecerasPara } from "./hudl-chrome.mjs";

const ejecuta = promisify(execFile);
const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

export const FFMPEG = path.join(REPO, "node_modules", "ffmpeg-static", "ffmpeg.exe");

const espera = (ms) => new Promise((listo) => setTimeout(listo, ms));

/**
 * Los trozos de Hudl van en tandas de 75 (~5 min): `9366_5000_000_003_0074.m4s`
 * y luego `9366_5000_000_004_0000.m4s`. Cada tanda (y cada parte, 9366/9367)
 * vuelve a empezar su reloj interno (tfdt), así que pegarlas en un solo fichero
 * pliega el tiempo: ffmpeg ve 8 s donde hay 16 y el corte que cruza una tanda
 * salía corto o vacío, sin error («ROTO» noche tras noche en J09, J11 y J12,
 * 25/12/2026). Si el tramo cruza tandas, cada una va en su fichero, se remonta
 * sin recodificar con su reloj desde 0 (si no, la que empieza a mitad de tanda
 * dice durar de más) y ffmpeg las une con su lista (concat), que suma bien.
 */
const tandaDe = (nombre) => String(nombre).replace(/_\d+\.m4s(\?.*)?$/i, "");

export async function escribeCrudo(crudo, init, nombres, trozos) {
  const tandas = [];

  nombres.forEach((n, i) => {
    const t = tandaDe(n);

    if (!tandas.length || tandas[tandas.length - 1].t !== t) tandas.push({ t, b: [] });
    tandas[tandas.length - 1].b.push(trozos[i]);
  });

  if (tandas.length <= 1) {
    fs.writeFileSync(crudo, Buffer.concat([init, ...trozos]));

    return { entrada: ["-i", crudo], ficheros: [crudo] };
  }

  const ficheros = [];
  const limpios = [];

  for (const [k, x] of tandas.entries()) {
    const f = `${crudo}.${k}.mp4`;
    const limpio = `${crudo}.${k}.0.mp4`;

    fs.writeFileSync(f, Buffer.concat([init, ...x.b]));
    ficheros.push(f, limpio);
    await ejecuta(FFMPEG, ["-y", "-loglevel", "error", "-i", f, "-map", "0", "-c", "copy", "-avoid_negative_ts", "make_zero", limpio]);
    limpios.push(limpio);
  }

  const lista = `${crudo}.lista.txt`;

  fs.writeFileSync(lista, limpios.map((f) => `file '${path.resolve(f).replace(/\\/g, "/").replace(/'/g, "'\\''")}'`).join("\n") + "\n");

  return { entrada: ["-f", "concat", "-safe", "0", "-i", lista], ficheros: [...ficheros, lista] };
}

/** ¿El corte sirve? Que tenga imagen y dure al menos la mitad de lo pedido (dos cortes de la J09 salieron rotos). */
export async function corteValido(fichero, dura) {
  if (!fs.existsSync(fichero) || fs.statSync(fichero).size < 100_000) return false;

  /* ffmpeg -i sin salida sale con error, pero lo que importa es lo que cuenta del fichero. */
  const info = await ejecuta(FFMPEG, ["-hide_banner", "-i", fichero]).then(
    (r) => r.stderr,
    (e) => String(e.stderr ?? ""),
  );
  const d = info.match(/Duration: (\d+):(\d+):([\d.]+)/);
  const segundos = d ? Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]) : 0;

  return /Stream #.*Video:/.test(info) && segundos >= Math.min(dura ?? 0, 30) * 0.5;
}

/**
 * Prepara el vídeo de un partido para cortar: lee `hls.json` de su carpeta y
 * devuelve `corta(desde, dura, fichero)`. `nav` es la pestaña de `abreHudl()`.
 */
export async function preparaCortes(nav, carpeta, { anchoMax = 1920 } = {}) {
  const hls = JSON.parse(fs.readFileSync(path.join(carpeta, "hls.json"), "utf8"));
  const acumulado = [0];

  for (const d of hls.dur) acumulado.push(acumulado[acumulado.length - 1] + d);

  const cab = await cabecerasPara(nav, hls.base + hls.segs[0]);
  const baja = async (f) => {
    for (let i = 0; i < 4; i += 1) {
      const r = await fetch(hls.base + f, { headers: cab }).catch(() => null);

      if (r?.ok) return Buffer.from(await r.arrayBuffer());

      await espera(800);
    }

    throw new Error(`no baja ${f}`);
  };

  const init = hls.init ? await baja(hls.init) : Buffer.alloc(0);

  /** Corta [desde, desde + dura] (segundos del vídeo de Hudl) en `fichero`. Devuelve si ha salido bien. */
  async function corta(desde, dura, fichero) {
    if (await corteValido(fichero, dura)) return true;

    fs.rmSync(fichero, { force: true });
    fs.mkdirSync(path.dirname(fichero), { recursive: true });

    const crudo = `${fichero}.crudo.mp4`;
    let usados = [crudo];

    for (let intento = 0; intento < 3; intento += 1) {
      const s0 = Math.max(0, acumulado.findIndex((a) => a > desde) - 1 - intento);
      const fin = acumulado.findIndex((a) => a >= desde + dura + 0.5);
      const s1 = Math.min(hls.segs.length - 1, (fin < 0 ? hls.segs.length : fin) - 1 + intento);
      const trozos = [];
      const nombres = [];

      try {
        for (let s = s0; s <= (s1 < s0 ? s0 + 2 : s1); s += 1) {
          trozos.push(await baja(hls.segs[s]));
          nombres.push(hls.segs[s]);
        }

        const { entrada, ficheros } = await escribeCrudo(crudo, init, nombres, trozos);

        usados = [...new Set([...usados, ...ficheros])];

        await ejecuta(FFMPEG, [
          "-y", "-loglevel", "error",
          "-ss", String(Math.max(0, desde - acumulado[s0])),
          ...entrada,
          "-t", String(dura),
          "-vf", `scale='min(${anchoMax},iw)':-2`,
          "-c:v", "libx264", "-preset", "medium", "-crf", "21", "-pix_fmt", "yuv420p",
          "-c:a", "aac", "-b:a", "96k", "-ac", "1",
          "-movflags", "+faststart",
          fichero,
        ]);
      } catch (error) {
        console.log(`  (intento ${intento + 1}: ${String(error.message).split("\n")[0].slice(0, 120)})`);
      }

      if (await corteValido(fichero, dura)) break;

      fs.rmSync(fichero, { force: true });
      await espera(1500);
    }

    for (const f of usados) fs.rmSync(f, { force: true });

    return fs.existsSync(fichero);
  }

  return { corta, hls };
}

/**
 * CORTES LIGEROS Y EN SERIE (04/11/2026), para los cientos de robos y
 * pérdidas de un partido: lo mismo que `preparaCortes`, pero
 *
 * - recodifica más ligero (por defecto 960 px, CRF 30, sin sonido): un corte
 *   de 13 s pesa ~0,7 MB en vez de ~8, y son ~100 por partido;
 * - guarda los últimos trozos bajados: las acciones van seguidas y dos
 *   cortes vecinos comparten trozos;
 * - si CloudFront deja de abrir (las cookies caducan en una tanda larga),
 *   vuelve a pedir las cabeceras a la pestaña y reintenta.
 *
 * Devuelve `corta(desde, dura, fichero)` como `preparaCortes`.
 */
export async function preparaCortesLigeros(nav, carpeta, { anchoMax = 960, crf = 30, sonido = false, guarda = 12 } = {}) {
  const hls = JSON.parse(fs.readFileSync(path.join(carpeta, "hls.json"), "utf8"));
  const acumulado = [0];

  for (const d of hls.dur) acumulado.push(acumulado[acumulado.length - 1] + d);

  let cab = await cabecerasPara(nav, hls.base + hls.segs[0]);
  const memoria = new Map();

  const baja = async (f) => {
    if (memoria.has(f)) return memoria.get(f);

    for (let i = 0; i < 5; i += 1) {
      const r = await fetch(hls.base + f, { headers: cab }).catch(() => null);

      if (r?.ok) {
        const b = Buffer.from(await r.arrayBuffer());

        memoria.set(f, b);
        while (memoria.size > guarda) memoria.delete(memoria.keys().next().value);

        return b;
      }

      if (r && (r.status === 403 || r.status === 401)) cab = await cabecerasPara(nav, hls.base + f).catch(() => cab);

      await espera(800);
    }

    throw new Error(`no baja ${f}`);
  };

  const init = hls.init ? await baja(hls.init) : Buffer.alloc(0);

  async function corta(desde, dura, fichero) {
    if (await corteValido(fichero, dura)) return true;

    fs.rmSync(fichero, { force: true });
    fs.mkdirSync(path.dirname(fichero), { recursive: true });

    const crudo = `${fichero}.crudo.mp4`;
    let usados = [crudo];

    for (let intento = 0; intento < 3; intento += 1) {
      const s0 = Math.max(0, acumulado.findIndex((a) => a > desde) - 1 - intento);
      const fin = acumulado.findIndex((a) => a >= desde + dura + 0.5);
      const s1 = Math.min(hls.segs.length - 1, (fin < 0 ? hls.segs.length : fin) - 1 + intento);
      const trozos = [];
      const nombres = [];

      try {
        for (let s = s0; s <= (s1 < s0 ? s0 + 2 : s1); s += 1) {
          trozos.push(await baja(hls.segs[s]));
          nombres.push(hls.segs[s]);
        }

        const { entrada, ficheros } = await escribeCrudo(crudo, init, nombres, trozos);

        usados = [...new Set([...usados, ...ficheros])];

        await ejecuta(FFMPEG, [
          "-y", "-loglevel", "error",
          "-ss", String(Math.max(0, desde - acumulado[s0])),
          ...entrada,
          "-t", String(dura),
          "-vf", `scale='min(${anchoMax},iw)':-2`,
          /* 22/11/2026: «slow» con CRF +2 = la misma imagen (SSIM medido igual o mejor en 3 cortes reales) y un 7-11 % menos que «veryfast». */
          "-c:v", "libx264", "-preset", "slow", "-crf", String(crf + 2), "-pix_fmt", "yuv420p",
          ...(sonido ? ["-c:a", "aac", "-b:a", "64k", "-ac", "1"] : ["-an"]),
          "-movflags", "+faststart",
          fichero,
        ]);
      } catch (error) {
        console.log(`  (intento ${intento + 1}: ${String(error.message).split("\n")[0].slice(0, 120)})`);
      }

      if (await corteValido(fichero, dura)) break;

      fs.rmSync(fichero, { force: true });
      await espera(1500);
    }

    for (const f of usados) fs.rmSync(f, { force: true });

    return fs.existsSync(fichero);
  }

  return { corta, hls };
}
