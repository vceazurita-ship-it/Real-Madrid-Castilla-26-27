// Prueba en Node del «Análisis visual» del Coding (Laboratorio).
//
// Corre el MISMO código que el navegador (lib/coding/vision/*.ts, con la
// eliminación de tipos de Node 24) y onnxruntime-web en WASM sobre un
// fotograma sacado con ffmpeg-static. No escribe nada fuera de --salida.
//
//   node scripts/vision-web-prueba.mjs --modelo <model.onnx> --video <mp4|mov> [--seg 3]
//        [--finura rapida|normal|fina] [--salida <carpeta>]
//
// Saca: detecciones, equipos y un PNG con las cajas pintadas.

import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire, register } from "node:module";
import * as ort from "onnxruntime-web";

// Los módulos de lib/ se importan entre sí sin extensión (como quiere Next);
// este gancho le añade «.ts» a Node cuando falta.
register(
  "data:text/javascript," +
    encodeURIComponent(
      `export async function resolve(s, c, n) { try { return await n(s, c); } catch (e) { if (s.startsWith(".") && !/\\.[cm]?[jt]s$/.test(s)) return n(s + ".ts", c); throw e; } }`,
    ),
);
const { decodifica, filtraCampo, nms, preprocesa, regionesDelFotograma, LADO_ENTRADA } = await import("../lib/coding/vision/deteccion.ts");
const { clasificaEquipos, rasgoDeCamiseta } = await import("../lib/coding/vision/equipos.ts");
const { estimaCesped, rgbAHex, rgbALab, distanciaLab } = await import("../lib/coding/vision/color.ts");

const require = createRequire(import.meta.url);
const ffmpeg = require("ffmpeg-static");

const arg = (n, d) => {
  const i = process.argv.indexOf(`--${n}`);
  return i >= 0 ? process.argv[i + 1] : d;
};
const modelo = arg("modelo");
const video = arg("video");
const seg = Number(arg("seg", "3"));
const finura = arg("finura", "normal");
const salida = arg("salida", path.dirname(modelo));
if (!modelo || !video) {
  console.error("Falta --modelo o --video");
  process.exit(1);
}

function sondea(v) {
  try {
    execFileSync(ffmpeg, ["-hide_banner", "-i", v], { stdio: "pipe" });
  } catch (e) {
    const m = String(e.stderr).match(/, (\d{2,5})x(\d{2,5})[, ]/);
    if (m) return { w: Number(m[1]), h: Number(m[2]) };
  }
  throw new Error("No se pudo leer el tamaño del vídeo");
}

function fotograma(v, s, filtro, w, h) {
  const buf = execFileSync(
    ffmpeg,
    ["-hide_banner", "-loglevel", "error", "-ss", String(s), "-i", v, "-frames:v", "1", "-vf", filtro, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
    { maxBuffer: 1 << 28 },
  );
  if (buf.length !== w * h * 3) throw new Error(`Fotograma de ${buf.length} bytes, esperaba ${w * h * 3}`);
  return buf;
}

const { w: W, h: H } = sondea(video);
const completo = fotograma(video, seg, "null", W, H);
console.log(`Vídeo ${W}×${H}, segundo ${seg}`);

const sesion = await ort.InferenceSession.create(fs.readFileSync(modelo), { executionProviders: ["wasm"], logSeverityLevel: 3 });
let dets = [];
const t0 = performance.now();
for (const r of regionesDelFotograma(W, H, finura)) {
  const e = { w: LADO_ENTRADA, h: LADO_ENTRADA };
  const pix = fotograma(video, seg, `crop=${r.w}:${r.h}:${r.x}:${r.y},scale=${e.w}:${e.h}:flags=bilinear`, e.w, e.h);
  const tensor = new ort.Tensor("float32", preprocesa(pix, 3, e.w, e.h), [1, 3, e.h, e.w]);
  const t = performance.now();
  const res = await sesion.run({ pixel_values: tensor });
  console.log(`  trozo ${r.w}×${r.h} → entrada ${e.w}×${e.h}: ${(performance.now() - t).toFixed(0)} ms`);
  const [, q, c] = res.logits.dims;
  dets.push(...decodifica(res.logits.data, res.pred_boxes.data, q, c, r));
}
const brutos = dets.length;
dets = nms(dets);
const trasNms = dets.length;
const cesped = estimaCesped(completo, W, H, 3);
console.log(`Césped ${rgbAHex(cesped.rgb)} ${cesped.fiable ? "fiable" : "NO fiable"}`);
dets = filtraCampo(dets, completo, W, H, cesped, 3);
console.log(`Detecciones: ${brutos} → NMS ${trasNms} → sobre el césped ${dets.length} (total ${(performance.now() - t0).toFixed(0)} ms)`);

const personas = dets.filter((d) => d.clase === "persona");
const rasgos = personas.map((d) => rasgoDeCamiseta(d, completo, W, H, cesped, 3));
const eq = clasificaEquipos(rasgos);
personas.forEach((d, i) => {
  const r = rasgos[i];
  console.log(
    `  ${String(i).padStart(2)} x=${d.x.toFixed(0).padStart(4)} y=${d.y.toFixed(0).padStart(4)} h=${d.h.toFixed(0).padStart(3)} s=${d.score.toFixed(2)} → ${eq.asignacion[i]} ${r ? `rgb(${r.rgb.map((v) => v.toFixed(0)).join(",")}) dA=${distanciaLab(r.lab, rgbALab(...eq.centros[0])).toFixed(0)} dB=${distanciaLab(r.lab, rgbALab(...eq.centros[1])).toFixed(0)}` : "sin color"}`,
  );
});
for (const b of dets.filter((d) => d.clase === "balon")) console.log(`  balón x=${b.x.toFixed(0)} y=${b.y.toFixed(0)} s=${b.score.toFixed(2)}`);
console.log("Colores de equipo:", eq.centros.map((c) => `rgb(${c.map((v) => v.toFixed(0)).join(",")})`).join(" · "));

// PNG con las cajas: se pintan sobre el RGB crudo y ffmpeg lo codifica.
const COLORES = { A: [255, 255, 255], B: [255, 60, 60], otro: [255, 220, 0] };
const img = Buffer.from(completo);
const pinta = (x, y, c) => {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const o = (y * W + x) * 3;
  img[o] = c[0];
  img[o + 1] = c[1];
  img[o + 2] = c[2];
};
const marco = (d, c) => {
  const x0 = Math.round(d.x), y0 = Math.round(d.y), x1 = Math.round(d.x + d.w), y1 = Math.round(d.y + d.h);
  for (let g = 0; g < 2; g++) {
    for (let x = x0; x <= x1; x++) { pinta(x, y0 - g, c); pinta(x, y1 + g, c); }
    for (let y = y0; y <= y1; y++) { pinta(x0 - g, y, c); pinta(x1 + g, y, c); }
  }
};
personas.forEach((d, i) => marco(d, COLORES[eq.asignacion[i]] ?? COLORES.otro));
dets.filter((d) => d.clase === "balon").forEach((d) => marco(d, [0, 255, 255]));
const png = path.join(salida, `vision-${path.basename(video).replace(/\W+/g, "_")}-${seg}-${finura}.png`);
execFileSync(ffmpeg, ["-hide_banner", "-loglevel", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${W}x${H}`, "-i", "-", "-vf", "scale=1280:-1", png], { input: img });
console.log("PNG:", png);
