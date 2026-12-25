/**
 * Pintado del análisis visual sobre un lienzo (Laboratorio del Coding).
 *
 * Sin React: lo usa la capa encima del vídeo y la «Captura con análisis»
 * (PNG a tamaño del vídeo). Todo llega en píxeles del vídeo y se escala con
 * `escala` al lienzo.
 */

import { aplica, bloqueDe, enElCampo, PUNTOS_CONOCIDOS, rayasDelCampo, ultimoDefensorX, type Bloque, type Calibracion, type Punto } from "./campo";
import { rgbAHex, type Rgb } from "./color";
import type { Equipo } from "./equipos";
import { velocidadKmh, type Pista } from "./seguimiento";

export type Capas = { cajas: boolean; equipos: boolean; fuera: boolean; bloque: boolean; rayas: boolean };

export type Escena = {
  pistas: Pista[];
  centros: [Rgb, Rgb];
  /** Qué portería defiende A (B, la otra). */
  ladoDeA: "izquierda" | "derecha";
  /** De qué equipo se pinta la línea del último defensor. */
  lineaDe: "A" | "B";
  /** Calibración activa (null si no hay o si la cámara se ha movido). */
  calibracion: Calibracion | null;
  /** Hay calibración pero la cámara se ha movido. */
  calibracionSuspendida: boolean;
  /** Puntos que se están pinchando al calibrar (px del vídeo). */
  puntosCalibrando: { id: string; imagen: Punto }[];
  /** El análisis es de otro instante (se pinta apagado). */
  atrasado: boolean;
  /** Etiqueta de la esquina. */
  sello: string;
};

const GRIS_OTRO = "#F2C94C";

export function colorDe(e: Equipo | null, centros: [Rgb, Rgb]): string {
  if (e === "A") return rgbAHex(centros[0]);
  if (e === "B") return rgbAHex(centros[1]);
  if (e === "otro") return GRIS_OTRO;
  return "#9AA4AE";
}

/** Contraste del texto encima de un color (negro o blanco). */
function tintaSobre(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const l = 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return l > 150 ? "#0B0F14" : "#FFFFFF";
}

function defiendeIzquierda(e: "A" | "B", ladoDeA: "izquierda" | "derecha"): boolean {
  return e === "A" ? ladoDeA === "izquierda" : ladoDeA === "derecha";
}

function pie(p: Pista): Punto {
  return { x: p.caja.x + p.caja.w / 2, y: p.caja.y + p.caja.h };
}

/** Pies en metros de los jugadores de un equipo (sin «otro»). */
export function piesEnCampo(pistas: Pista[], e: "A" | "B", cal: Calibracion): Punto[] {
  return pistas
    .filter((p) => p.equipo === e && p.perdidas === 0)
    .map((p) => {
      const q = pie(p);
      return aplica(cal.aCampo, q.x, q.y);
    })
    .filter((q): q is Punto => enElCampo(q, cal.medidas));
}

export function bloques(escena: Escena): { A: Bloque | null; B: Bloque | null } {
  const cal = escena.calibracion;
  if (!cal) return { A: null, B: null };
  return {
    A: bloqueDe(piesEnCampo(escena.pistas, "A", cal), defiendeIzquierda("A", escena.ladoDeA), cal.medidas),
    B: bloqueDe(piesEnCampo(escena.pistas, "B", cal), defiendeIzquierda("B", escena.ladoDeA), cal.medidas),
  };
}

function etiqueta(ctx: CanvasRenderingContext2D, texto: string, x: number, y: number, fondo: string, tam: number) {
  ctx.font = `600 ${tam}px ui-sans-serif, system-ui, sans-serif`;
  const w = ctx.measureText(texto).width + tam * 0.8;
  const h = tam * 1.5;
  ctx.fillStyle = fondo;
  ctx.beginPath();
  ctx.roundRect(x, y - h, w, h, h / 3);
  ctx.fill();
  ctx.fillStyle = tintaSobre(fondo.length === 7 ? fondo : "#000000");
  ctx.textBaseline = "middle";
  ctx.fillText(texto, x + tam * 0.4, y - h / 2);
}

function polilinea(ctx: CanvasRenderingContext2D, ps: (Punto | null)[], escala: number) {
  ctx.beginPath();
  let abierto = false;
  for (const p of ps) {
    if (!p) {
      abierto = false;
      continue;
    }
    if (!abierto) ctx.moveTo(p.x * escala, p.y * escala);
    else ctx.lineTo(p.x * escala, p.y * escala);
    abierto = true;
  }
  ctx.stroke();
}

/**
 * Pinta la escena. `escala` = píxeles del lienzo por píxel del vídeo;
 * `unidad` = tamaño base del texto/trazo en píxeles del lienzo.
 */
export function pintaEscena(ctx: CanvasRenderingContext2D, escena: Escena, capas: Capas, escala: number, unidad: number) {
  const { pistas, centros, calibracion: cal } = escena;
  const u = unidad;
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // Rayas del campo proyectadas: comprobar a ojo que la calibración encaja.
  const calDibujo = cal ?? null;
  if (calDibujo && capas.rayas) {
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = u * 0.18;
    ctx.setLineDash([u * 0.6, u * 0.4]);
    for (const linea of rayasDelCampo(calDibujo.medidas)) polilinea(ctx, linea.map((p) => aplica(calDibujo.aImagen, p.x, p.y)), escala);
    ctx.setLineDash([]);
  }

  ctx.globalAlpha = escena.atrasado ? 0.35 : 1;

  // Bloque: rectángulo del equipo en el césped (sólo calibrado).
  if (cal && capas.bloque) {
    const bs = bloques(escena);
    for (const e of ["A", "B"] as const) {
      const b = bs[e];
      if (!b) continue;
      const pies = piesEnCampo(pistas, e, cal);
      const xs = pies.map((p) => p.x);
      const ys = pies.map((p) => p.y);
      const x0 = Math.min(...xs);
      const x1 = Math.max(...xs);
      const y0 = Math.min(...ys);
      const y1 = Math.max(...ys);
      const borde: Punto[] = [];
      const lado = (a: Punto, c: Punto) => {
        for (let k = 0; k <= 10; k++) borde.push({ x: a.x + ((c.x - a.x) * k) / 10, y: a.y + ((c.y - a.y) * k) / 10 });
      };
      lado({ x: x0, y: y0 }, { x: x1, y: y0 });
      lado({ x: x1, y: y0 }, { x: x1, y: y1 });
      lado({ x: x1, y: y1 }, { x: x0, y: y1 });
      lado({ x: x0, y: y1 }, { x: x0, y: y0 });
      const img = borde.map((p) => aplica(cal.aImagen, p.x, p.y));
      if (img.some((p) => !p)) continue;
      const color = colorDe(e, centros);
      ctx.fillStyle = `${color}2E`;
      ctx.strokeStyle = color;
      ctx.lineWidth = u * 0.16;
      ctx.beginPath();
      img.forEach((p, i) => (i ? ctx.lineTo(p!.x * escala, p!.y * escala) : ctx.moveTo(p!.x * escala, p!.y * escala)));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // Jugadores: elipse en los pies (equipo) y/o caja.
  const visibles = pistas.filter((p) => p.perdidas === 0);
  for (const p of visibles) {
    const color = capas.equipos ? colorDe(p.equipo, centros) : "#FFFFFF";
    const x = p.caja.x * escala;
    const y = p.caja.y * escala;
    const w = p.caja.w * escala;
    const h = p.caja.h * escala;
    if (capas.equipos) {
      ctx.strokeStyle = color;
      ctx.lineWidth = u * 0.22;
      ctx.beginPath();
      ctx.ellipse(x + w / 2, y + h, Math.max(w * 0.6, u * 0.6), Math.max(w * 0.2, u * 0.22), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (capas.cajas) {
      ctx.strokeStyle = color;
      ctx.lineWidth = u * 0.12;
      const k = Math.min(w, h) * 0.3;
      // Sólo las esquinas: tapa menos al jugador.
      ctx.beginPath();
      ctx.moveTo(x, y + k); ctx.lineTo(x, y); ctx.lineTo(x + k, y);
      ctx.moveTo(x + w - k, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + k);
      ctx.moveTo(x + w, y + h - k); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w - k, y + h);
      ctx.moveTo(x + k, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + h - k);
      ctx.stroke();
      const v = cal ? velocidadKmh(p) : null;
      etiqueta(ctx, v !== null ? `${p.id} · ${Math.round(v)} km/h` : String(p.id), x, y - u * 0.15, color, u * 0.62);
    }
  }

  // Último defensor.
  if (capas.fuera) {
    const e = escena.lineaDe;
    const izq = defiendeIzquierda(e, escena.ladoDeA);
    const color = colorDe(e, centros);
    if (cal) {
      const pies = piesEnCampo(pistas, e, cal);
      const x = ultimoDefensorX(pies, izq);
      if (x !== null) {
        const linea = Array.from({ length: 21 }, (_, k) => aplica(cal.aImagen, x, (cal.medidas.ancho * k) / 20));
        ctx.strokeStyle = color;
        ctx.lineWidth = u * 0.22;
        polilinea(ctx, linea, escala);
        const ancla = linea.filter((p): p is Punto => !!p).at(-1);
        const metros = izq ? x : cal.medidas.largo - x;
        if (ancla) etiqueta(ctx, `Último defensor · ${metros.toFixed(1).replace(".", ",")} m de su portería`, ancla.x * escala + u * 0.3, ancla.y * escala - u * 0.3, color, u * 0.62);
      }
    } else {
      const suyos = visibles.filter((p) => p.equipo === e);
      if (suyos.length) {
        const ult = suyos.reduce((a, b) => (izq ? (pie(b).x < pie(a).x ? b : a) : pie(b).x > pie(a).x ? b : a));
        const x = pie(ult).x * escala;
        ctx.strokeStyle = color;
        ctx.lineWidth = u * 0.16;
        ctx.setLineDash([u * 0.5, u * 0.35]);
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, ctx.canvas.height);
        ctx.stroke();
        ctx.setLineDash([]);
        etiqueta(ctx, "Sin calibrar: referencia en la imagen, no es la línea real", x + u * 0.3, u * 2.2, color, u * 0.58);
      }
    }
  }
  ctx.globalAlpha = 1;

  // Puntos de calibración.
  for (const [i, p] of escena.puntosCalibrando.entries()) {
    const x = p.imagen.x * escala;
    const y = p.imagen.y * escala;
    ctx.fillStyle = "#C8A96B";
    ctx.strokeStyle = "#0B0F14";
    ctx.lineWidth = u * 0.1;
    ctx.beginPath();
    ctx.arc(x, y, u * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    const nombre = PUNTOS_CONOCIDOS.find((k) => k.id === p.id)?.nombre ?? "¿qué punto es?";
    etiqueta(ctx, `${i + 1} · ${nombre}`, x + u * 0.6, y - u * 0.4, "#C8A96B", u * 0.55);
  }

  // Sello y avisos.
  const avisos = [escena.sello];
  if (escena.calibracionSuspendida) avisos.push("La cámara se ha movido: calibración en pausa");
  if (escena.atrasado) avisos.push("analizando…");
  ctx.font = `600 ${u * 0.55}px ui-sans-serif, system-ui, sans-serif`;
  let yy = ctx.canvas.height - u * 0.5;
  for (const a of avisos.reverse()) {
    etiqueta(ctx, a, u * 0.5, yy, "#0B0F14", u * 0.55);
    yy -= u * 1.05;
  }
  ctx.restore();
}
