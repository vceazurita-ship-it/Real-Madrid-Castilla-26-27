/**
 * Motor del análisis visual en el navegador (Laboratorio del Coding).
 *
 * onnxruntime-web se carga en tiempo de ejecución desde jsDelivr, con la
 * versión fijada en package.json, y NO pasa por el empaquetador: ni engorda
 * el bundle de la página ni toca las funciones del servidor
 * ([[vercel-tamano-funciones]]). El modelo (RF-DETR nano, Apache-2.0) se baja
 * de Hugging Face la primera vez y se guarda en la Cache API del navegador.
 * Nada del vídeo sale del aparato.
 *
 * Sólo cliente: no importar desde una ruta de API ni desde el servidor.
 */

import type * as Ort from "onnxruntime-web";
import {
  decodifica,
  filtraCampo,
  LADO_ENTRADA,
  MODELO_VISION,
  nms,
  preprocesa,
  regionesDelFotograma,
  type Deteccion,
  type Finura,
} from "./deteccion";
import { estimaCesped, type Cesped } from "./color";
import { huellaDeEscena } from "./campo";

/** La misma que `onnxruntime-web` en package.json (fijada sin ^). */
export const VERSION_ORT = "1.31.1";
const CDN_ORT = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${VERSION_ORT}/dist/`;
const CACHE = "rmcf-vision-v1";

export type Proveedor = "webgpu" | "wasm";

export type Fotograma = {
  /** Segundo del vídeo analizado. */
  t: number;
  anchoVideo: number;
  altoVideo: number;
  /** Personas sobre el césped, en píxeles del vídeo. */
  personas: Deteccion[];
  /** Copia reducida del fotograma (RGBA) para colores y huella. */
  pix: Uint8ClampedArray;
  anchoPix: number;
  altoPix: number;
  /** pix = vídeo × escala. */
  escala: number;
  cesped: Cesped;
  huella: number[];
  ms: number;
  inferencias: number;
};

export type Motor = {
  proveedor: Proveedor;
  analiza: (video: HTMLVideoElement, finura: Finura) => Promise<Fotograma>;
  libera: () => void;
};

export class VideoProtegido extends Error {
  constructor() {
    super("El vídeo viene de otro sitio sin permiso de lectura (CORS): el navegador no deja analizar sus píxeles.");
  }
}

async function hayWebGpu(): Promise<boolean> {
  const nav = navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } };
  if (!nav.gpu) return false;
  try {
    return Boolean(await nav.gpu.requestAdapter());
  } catch {
    return false;
  }
}

/** Baja el modelo con progreso, de la Cache API si ya está. */
async function bajaModelo(url: string, alProgreso?: (fraccion: number) => void): Promise<Uint8Array> {
  let cache: Cache | null = null;
  try {
    cache = await caches.open(CACHE);
    const guardado = await cache.match(url);
    if (guardado) {
      alProgreso?.(1);
      return new Uint8Array(await guardado.arrayBuffer());
    }
  } catch {
    cache = null; // modo privado o sin Cache API: se baja cada vez
  }
  const r = await fetch(url);
  if (!r.ok || !r.body) throw new Error(`No se pudo bajar el modelo (${r.status})`);
  const total = Number(r.headers.get("content-length")) || 0;
  const lector = r.body.getReader();
  const trozos: Uint8Array[] = [];
  let llevo = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    trozos.push(value);
    llevo += value.length;
    if (total) alProgreso?.(Math.min(0.99, llevo / total));
  }
  const bytes = new Uint8Array(llevo);
  let o = 0;
  for (const t of trozos) {
    bytes.set(t, o);
    o += t.length;
  }
  if (cache) {
    try {
      await cache.put(url, new Response(bytes, { headers: { "content-type": "application/octet-stream" } }));
    } catch {
      /* sin sitio: la próxima vez se baja de nuevo */
    }
  }
  alProgreso?.(1);
  return bytes;
}

let ortPromesa: Promise<typeof Ort> | null = null;

function cargaOrt(): Promise<typeof Ort> {
  if (!ortPromesa) {
    const url = `${CDN_ORT}ort.webgpu.min.mjs`;
    ortPromesa = (import(/* webpackIgnore: true */ url) as Promise<typeof Ort>).then((ort) => {
      ort.env.wasm.wasmPaths = CDN_ORT;
      ort.env.wasm.numThreads = globalThis.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;
      ort.env.logLevel = "error";
      return ort;
    });
    ortPromesa.catch(() => {
      ortPromesa = null;
    });
  }
  return ortPromesa;
}

/** Ancho de la copia reducida para colores y césped. */
const ANCHO_PIX = 960;

function lienzo(w: number, h: number): CanvasRenderingContext2D {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Sin contexto 2D");
  return ctx;
}

function lee(ctx: CanvasRenderingContext2D, w: number, h: number): Uint8ClampedArray {
  try {
    return ctx.getImageData(0, 0, w, h).data;
  } catch (e) {
    if (e instanceof DOMException && e.name === "SecurityError") throw new VideoProtegido();
    throw e;
  }
}

export async function cargaMotor(alProgreso?: (fase: string, fraccion: number) => void): Promise<Motor> {
  alProgreso?.("Cargando el motor", 0);
  const ort = await cargaOrt();
  const gpu = await hayWebGpu();
  let sesion: Ort.InferenceSession | null = null;
  let proveedor: Proveedor = "wasm";
  if (gpu) {
    try {
      const bytes = await bajaModelo(MODELO_VISION.url, (f) => alProgreso?.("Bajando el modelo (108 MB, una vez)", f));
      alProgreso?.("Preparando la tarjeta gráfica (la primera vez, hasta un minuto)", 1);
      sesion = await ort.InferenceSession.create(bytes, { executionProviders: ["webgpu"], graphOptimizationLevel: "all" });
      // Calentamiento: la primera pasada compila los sombreadores (~45 s en una
      // Intel integrada); se hace aquí, con la barra de carga, y no en el primer
      // fotograma. Si falla, la tarjeta no sirve y se va a WASM.
      const vacio = new ort.Tensor("float32", new Float32Array(3 * LADO_ENTRADA * LADO_ENTRADA), [1, 3, LADO_ENTRADA, LADO_ENTRADA]);
      const r = await sesion.run({ pixel_values: vacio });
      vacio.dispose();
      for (const v of Object.values(r)) v.dispose();
      proveedor = "webgpu";
    } catch {
      try { await sesion?.release(); } catch { /* nada */ }
      sesion = null;
    }
  }
  if (!sesion) {
    const bytes = await bajaModelo(MODELO_VISION.urlLigera, (f) => alProgreso?.("Bajando el modelo (29 MB, una vez)", f));
    alProgreso?.("Preparando el procesador", 1);
    sesion = await ort.InferenceSession.create(bytes, { executionProviders: ["wasm"], graphOptimizationLevel: "all" });
    proveedor = "wasm";
  }
  const s = sesion;
  let entrada = lienzo(LADO_ENTRADA, LADO_ENTRADA);
  // La copia reducida se crea una vez y sólo se redimensiona si cambia el vídeo.
  let red = lienzo(1, 1);
  /* Un lienzo en el que se pintó un vídeo sin permiso de lectura queda
     «manchado» para siempre: al fallar se cambian los dos por unos limpios,
     para que tras «Volver a abrirlo con permiso» el análisis funcione. */
  const leeOLimpia = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    try {
      return lee(ctx, w, h);
    } catch (e) {
      if (e instanceof VideoProtegido) {
        entrada = lienzo(LADO_ENTRADA, LADO_ENTRADA);
        red = lienzo(1, 1);
      }
      throw e;
    }
  };

  const analizaUna = async (video: HTMLVideoElement, finura: Finura): Promise<Fotograma> => {
    const t0 = performance.now();
    const t = video.currentTime;
    const W = video.videoWidth;
    const H = video.videoHeight;
    if (!W || !H) throw new Error("El vídeo todavía no tiene imagen");

    const escala = Math.min(1, ANCHO_PIX / W);
    const anchoPix = Math.round(W * escala);
    const altoPix = Math.round(H * escala);
    if (red.canvas.width !== anchoPix || red.canvas.height !== altoPix) {
      red.canvas.width = anchoPix;
      red.canvas.height = altoPix;
    }
    red.drawImage(video, 0, 0, anchoPix, altoPix);
    const pix = leeOLimpia(red, anchoPix, altoPix);

    const regiones = regionesDelFotograma(W, H, finura);
    let dets: Deteccion[] = [];
    for (const r of regiones) {
      entrada.drawImage(video, r.x, r.y, r.w, r.h, 0, 0, LADO_ENTRADA, LADO_ENTRADA);
      const rgba = leeOLimpia(entrada, LADO_ENTRADA, LADO_ENTRADA);
      const tensor = new ort.Tensor("float32", preprocesa(rgba, 4, LADO_ENTRADA, LADO_ENTRADA), [1, 3, LADO_ENTRADA, LADO_ENTRADA]);
      let res: Ort.InferenceSession.OnnxValueMapType | null = null;
      try {
        res = await s.run({ pixel_values: tensor });
        const logits = res.logits;
        const cajas = res.pred_boxes;
        const [, consultas, clases] = logits.dims as number[];
        dets.push(...decodifica(logits.data as Float32Array, cajas.data as Float32Array, consultas, clases, r));
      } finally {
        // Aunque s.run falle, los tensores se sueltan (en WebGPU ocupan memoria de la tarjeta).
        tensor.dispose();
        if (res) for (const v of Object.values(res)) v.dispose();
      }
    }
    dets = nms(dets);
    const cesped = estimaCesped(pix, anchoPix, altoPix, 4);
    // El balón de COCO a este tamaño da más falsos que aciertos: fuera.
    const personas = filtraCampo(dets, pix, anchoPix, altoPix, cesped, 4, escala).filter((d) => d.clase === "persona");
    return {
      t,
      anchoVideo: W,
      altoVideo: H,
      personas,
      pix,
      anchoPix,
      altoPix,
      escala,
      cesped,
      huella: huellaDeEscena(pix, anchoPix, altoPix, 4),
      ms: performance.now() - t0,
      inferencias: regiones.length,
    };
  };

  // Una sola pasada a la vez por sesión: s.run no admite llamadas simultáneas
  // (un cambio de finura o un apagar/encender rápido podían solaparlas).
  let cola: Promise<unknown> = Promise.resolve();
  const analiza = (video: HTMLVideoElement, finura: Finura): Promise<Fotograma> => {
    const turno = cola.then(() => analizaUna(video, finura));
    cola = turno.catch(() => undefined);
    return turno;
  };

  return {
    proveedor,
    analiza,
    libera: () => {
      // Se suelta tras la pasada en curso, no en mitad de un s.run.
      void cola.then(() => s.release()).catch(() => undefined);
    },
  };
}
