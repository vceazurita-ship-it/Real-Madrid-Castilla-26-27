/**
 * Detección de personas y balón sobre un fotograma (Laboratorio del Coding).
 *
 * Funciones puras —sin DOM ni onnxruntime— para que el mismo código corra en
 * el navegador (motor.ts) y en la prueba de Node (scripts/vision-web-prueba.mjs).
 *
 * Modelo: RF-DETR nano (Roboflow, Apache-2.0) entrenado en COCO, exportado a
 * ONNX por onnx-community. Salidas: `logits` [1,300,91] (sigmoide, sin clase
 * «fondo») y `pred_boxes` [1,300,4] en cx,cy,w,h normalizados a la entrada.
 */

import { esCesped, type Cesped } from "./color";

export type ClaseDeteccion = "persona" | "balon";

/** Caja en píxeles del vídeo (no de la entrada del modelo). */
export type Deteccion = {
  x: number;
  y: number;
  w: number;
  h: number;
  score: number;
  clase: ClaseDeteccion;
};

/** Trozo del fotograma que se le pasa al modelo, en píxeles del vídeo. */
export type Region = { x: number; y: number; w: number; h: number };

export const MODELO_VISION = {
  nombre: "RF-DETR nano (COCO)",
  autor: "Roboflow · exportado a ONNX por onnx-community",
  licencia: "Apache-2.0",
  /** fp32: 108 MB. El fp16 en WebGPU no detecta a nadie (medido el 25/12 en Intel Gen12: logit máximo −2,5 frente a 2,8 del fp32 con el mismo fotograma); el fp32 va a ~230 ms por trozo. Se baja una vez y lo guarda la caché del navegador. */
  url: "https://huggingface.co/onnx-community/rfdetr_nano-ONNX/resolve/main/onnx/model.onnx",
  /** int8 (29 MB) para WASM, sin tarjeta gráfica. */
  urlLigera: "https://huggingface.co/onnx-community/rfdetr_nano-ONNX/resolve/main/onnx/model_int8.onnx",
  ficha: "https://huggingface.co/onnx-community/rfdetr_nano-ONNX",
} as const;

/** Clases COCO (índice del logit, ids de COCO con huecos). */
const CLASE_PERSONA = 1;
const CLASE_BALON = 37;

/** Normalización de ImageNet que espera el modelo. */
const MEDIA = [0.485, 0.456, 0.406];
const DESV = [0.229, 0.224, 0.225];

/**
 * Entrada fija de 384×384. Medido en esta máquina (25/12/2026): el ONNX
 * acepta otros tamaños sobre el papel, pero a 672×384 o 544×544 devuelve cero
 * detecciones o falla en un Reshape, y por debajo de 384 en un lado rompe el
 * Resize bicúbico de las posiciones. Para ver jugadores lejanos se trocea el
 * fotograma en cuadrados y cada uno va a 384×384.
 *
 * 27/12/2026 (radar semanal): RF-DETR 1.14 ya exporta bien en rectangular, y
 * se probó en 18 fotogramas de 6 córners (j10 y j15, 1280×720, onnxruntime
 * CPU). 2 cuadrados de 384: 15,8 jugadores por fotograma en 0,8 s. 16:9 en una
 * pasada: 12,3 en 1,5 s (672×384) y 13,3 en 2,4 s (896×512). Ve menos y va más
 * lento, así que se sigue troceando. Prueba: .cache/rfdetr-prueba/compara.py.
 */
export const LADO_ENTRADA = 384;

/** Cuánto se trocea: 1 pasada (todo aplastado), cuadrados de alto entero, o dos filas. */
export type Finura = "rapida" | "normal" | "fina";

/**
 * Regiones cuadradas en que se trocea el fotograma, con solape para que un
 * jugador partido por la costura salga entero en uno de los trozos.
 * - rapida: el fotograma entero (se deforma al aplastarlo; jugadores lejanos se pierden).
 * - normal: cuadrados del alto completo; 2 en 16:9.
 * - fina: dos filas de cuadrados de ~0,6 del alto; 6 en 16:9.
 */
export function regionesDelFotograma(ancho: number, alto: number, finura: Finura): Region[] {
  if (finura === "rapida") return [{ x: 0, y: 0, w: ancho, h: alto }];
  const filas = finura === "fina" ? 2 : 1;
  const lado = Math.min(ancho, Math.round(filas === 1 ? alto : alto * 0.6));
  const columnas = Math.max(1, Math.ceil((ancho - lado * 0.1) / (lado * 0.9)));
  const out: Region[] = [];
  for (let f = 0; f < filas; f++) {
    const y = filas === 1 ? 0 : Math.round((f * (alto - lado)) / (filas - 1));
    for (let c = 0; c < columnas; c++) {
      const x = columnas === 1 ? 0 : Math.round((c * (ancho - lado)) / (columnas - 1));
      out.push({ x, y, w: lado, h: Math.min(lado, alto) });
    }
  }
  return out;
}

/**
 * Píxeles ya redimensionados al tamaño de entrada (RGBA del canvas o RGB de
 * ffmpeg) → tensor CHW float32 normalizado.
 */
export function preprocesa(
  pix: ArrayLike<number>,
  canales: 3 | 4,
  w: number,
  h: number,
): Float32Array {
  const n = w * h;
  const out = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    const o = i * canales;
    out[i] = (pix[o] / 255 - MEDIA[0]) / DESV[0];
    out[n + i] = (pix[o + 1] / 255 - MEDIA[1]) / DESV[1];
    out[2 * n + i] = (pix[o + 2] / 255 - MEDIA[2]) / DESV[2];
  }
  return out;
}

const sigmoide = (v: number) => 1 / (1 + Math.exp(-v));

export type OpcionesDecodifica = {
  /** Confianza mínima para una persona (0..1). */
  umbralPersona: number;
  /** Confianza mínima para el balón; suele salir con menos. */
  umbralBalon: number;
};

export const OPCIONES_DECODIFICA: OpcionesDecodifica = { umbralPersona: 0.35, umbralBalon: 0.25 };

/**
 * Salidas del modelo → detecciones en píxeles del vídeo, ya trasladadas a la
 * región de la que salieron.
 */
export function decodifica(
  logits: ArrayLike<number>,
  cajas: ArrayLike<number>,
  consultas: number,
  clases: number,
  region: Region,
  opciones: OpcionesDecodifica = OPCIONES_DECODIFICA,
): Deteccion[] {
  const out: Deteccion[] = [];
  for (let q = 0; q < consultas; q++) {
    const base = q * clases;
    const sp = sigmoide(logits[base + CLASE_PERSONA]);
    const sb = sigmoide(logits[base + CLASE_BALON]);
    let clase: ClaseDeteccion | null = null;
    let score = 0;
    if (sp >= opciones.umbralPersona && sp >= sb) {
      clase = "persona";
      score = sp;
    } else if (sb >= opciones.umbralBalon) {
      clase = "balon";
      score = sb;
    }
    if (!clase) continue;
    const cx = cajas[q * 4];
    const cy = cajas[q * 4 + 1];
    const bw = cajas[q * 4 + 2];
    const bh = cajas[q * 4 + 3];
    out.push({
      x: region.x + (cx - bw / 2) * region.w,
      y: region.y + (cy - bh / 2) * region.h,
      w: bw * region.w,
      h: bh * region.h,
      score,
      clase,
    });
  }
  return out;
}

export function iou(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const union = a.w * a.h + b.w * b.h - inter;
  return union > 0 ? inter / union : 0;
}

/** Fracción de `a` que queda dentro de `b`. */
function contenida(a: Deteccion, b: Deteccion): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  return a.w * a.h > 0 ? inter / (a.w * a.h) : 0;
}

/**
 * Supresión de no máximos por clase. RF-DETR casi no duplica, pero al juntar
 * dos trozos solapados el mismo jugador sale dos veces (a veces una caja
 * cortada por el borde del trozo, por eso también se quita la que cabe casi
 * entera dentro de otra).
 */
export function nms(dets: Deteccion[], umbral = 0.5): Deteccion[] {
  const orden = [...dets].sort((a, b) => b.score - a.score);
  const quedan: Deteccion[] = [];
  for (const d of orden) {
    if (quedan.some((k) => k.clase === d.clase && (iou(k, d) > umbral || contenida(d, k) > 0.8))) continue;
    quedan.push(d);
  }
  return quedan;
}

export type OpcionesFiltro = {
  /** Fracción mínima de césped bajo los pies (0..1). Quita grada y banquillo. */
  cespedMinimo: number;
  /** Alto mínimo de la caja en píxeles del vídeo. */
  altoMinimo: number;
};

export const OPCIONES_FILTRO: OpcionesFiltro = { cespedMinimo: 0.3, altoMinimo: 10 };

/**
 * Fracción de césped en una franja justo debajo de los pies. Un jugador pisa
 * césped; uno de la grada, asiento o barandilla. `pix` es el fotograma (o una
 * copia reducida con su `escala`).
 */
export function cespedBajoLosPies(
  d: Deteccion,
  pix: ArrayLike<number>,
  ancho: number,
  alto: number,
  cesped: Cesped,
  canales: 3 | 4 = 4,
  escala = 1,
): number {
  const x0 = Math.max(0, Math.floor((d.x - d.w * 0.25) * escala));
  const x1 = Math.min(ancho - 1, Math.ceil((d.x + d.w * 1.25) * escala));
  const y0 = Math.max(0, Math.floor((d.y + d.h * 0.95) * escala));
  const y1 = Math.min(alto - 1, Math.ceil((d.y + d.h * 1.12) * escala));
  let total = 0;
  let verdes = 0;
  const pasoX = Math.max(1, Math.floor((x1 - x0) / 24));
  const pasoY = Math.max(1, Math.floor((y1 - y0) / 6));
  for (let y = y0; y <= y1; y += pasoY) {
    for (let x = x0; x <= x1; x += pasoX) {
      const o = (y * ancho + x) * canales;
      total++;
      if (esCesped(pix[o], pix[o + 1], pix[o + 2], cesped)) verdes++;
    }
  }
  return total ? verdes / total : 0;
}

/**
 * Quita lo que no está sobre el césped o es demasiado pequeño para fiarse.
 * Si el fotograma no tiene césped fiable (grada, primer plano) no filtra por
 * césped: mejor no pintar nada raro que borrar a todos.
 */
export function filtraCampo(
  dets: Deteccion[],
  pix: ArrayLike<number>,
  ancho: number,
  alto: number,
  cesped: Cesped,
  canales: 3 | 4 = 4,
  escala = 1,
  opciones: OpcionesFiltro = OPCIONES_FILTRO,
): Deteccion[] {
  return dets.filter((d) => {
    if (d.clase === "balon") return true;
    if (d.h < opciones.altoMinimo) return false;
    if (!cesped.fiable) return true;
    return cespedBajoLosPies(d, pix, ancho, alto, cesped, canales, escala) >= opciones.cespedMinimo;
  });
}
