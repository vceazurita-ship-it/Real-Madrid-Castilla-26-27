"use client";

/**
 * «Imagen para WhatsApp» del informe de ABP ofensivo (07/12/2026, jueces de
 * comunicación): un PNG vertical de 1080 × 1350 con el veredicto (titular y
 * las tres cifras con su semáforo, en texto además de color) y las órdenes con
 * su criterio de éxito, con la paleta de la portada del PDF (azul tinta del
 * club, filo rosa, oro). Se dibuja en un lienzo con los datos, no con una
 * foto de la pantalla, así que sale igual desde cualquier aparato y tema. La
 * descarga va en segundo plano, como el PDF.
 */

import { useState } from "react";
import { MessageCircle } from "lucide-react";

import type { Informe, Semaforo } from "@/lib/abp-informe/calcula";
import { textoPeriodo, type Lectura } from "@/lib/abp-informe/textos";
import { encargaDescarga } from "@/lib/trabajos/descargas";

const W = 1080;
const H = 1350;
const AZUL = "#0F1E3D";
const ROSA = "#F6AFB6";
const ORO = "#C8A96B";
const CREMA = "#F7F4EC";
const SEMAFORO: Record<Semaforo, { color: string; texto: string }> = {
  bien: { color: "#34D399", texto: "Por encima de la categoría" },
  media: { color: "#FBBF24", texto: "En la media de la categoría" },
  mal: { color: "#FB7185", texto: "Por debajo de la categoría" },
};
const FAMILIA = '"Barlow Condensed Club", "Arial Narrow", sans-serif';

function cargaImagen(src: string) {
  return new Promise<HTMLImageElement>((listo, falla) => {
    const im = new Image();
    im.onload = () => listo(im);
    im.onerror = () => falla(new Error("sin imagen"));
    im.src = src;
  });
}

/** Parte un texto en líneas que quepan en `ancho` (nunca con «…»). */
function lineas(ctx: CanvasRenderingContext2D, texto: string, ancho: number): string[] {
  const salida: string[] = [];
  let linea = "";
  for (const p of texto.split(/\s+/)) {
    const prueba = linea ? `${linea} ${p}` : p;
    if (ctx.measureText(prueba).width > ancho && linea) {
      salida.push(linea);
      linea = p;
    } else linea = prueba;
  }
  if (linea) salida.push(linea);
  return salida;
}

export async function imagenWhatsapp(inf: Informe, l: Lectura): Promise<Blob> {
  const lienzo = document.createElement("canvas");
  lienzo.width = W;
  lienzo.height = H;
  const ctx = lienzo.getContext("2d");
  if (!ctx) throw new Error("El navegador no deja dibujar la imagen.");
  try {
    await Promise.all([document.fonts.load(`700 40px ${FAMILIA}`), document.fonts.load(`600 20px ${FAMILIA}`), document.fonts.load(`500 20px ${FAMILIA}`)]);
  } catch {
    /* sin la letra del club, la de respaldo */
  }
  const M = 64;
  ctx.fillStyle = AZUL;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = ROSA;
  ctx.fillRect(0, H - 14, W, 14);
  ctx.textBaseline = "top";

  /* Cabecera */
  try {
    ctx.drawImage(await cargaImagen("/logo.png"), M, 56, 92, 92);
  } catch {
    /* sin escudo */
  }
  ctx.fillStyle = ORO;
  ctx.font = `600 28px ${FAMILIA}`;
  ctx.fillText("REAL MADRID CASTILLA · BALÓN PARADO", M + 116, 64);
  ctx.fillStyle = CREMA;
  ctx.font = `700 52px ${FAMILIA}`;
  ctx.fillText(inf.equipo.esCastilla ? "ABP OFENSIVO" : `ABP · ${inf.equipo.nombre.toUpperCase()}`, M + 116, 96);
  ctx.font = `500 26px ${FAMILIA}`;
  ctx.fillStyle = "rgba(247,244,236,0.75)";
  ctx.fillText(`Córners y faltas · ${textoPeriodo(inf)}`, M + 116, 156);
  ctx.fillStyle = ORO;
  ctx.fillRect(M, 208, 110, 5);

  /* Titular */
  let y = 236;
  ctx.fillStyle = CREMA;
  ctx.font = `700 48px ${FAMILIA}`;
  for (const t of lineas(ctx, l.titular, W - M * 2)) {
    ctx.fillText(t, M, y);
    y += 56;
  }
  /* Sin la línea gris de apoyo (07/12/2026, comunicación): repetía el titular. */
  y += 24;

  /* Las tres cifras */
  const claves = inf.claves.filter((c) => c.pos.casos > 0);
  const hueco = 20;
  const ancho = (W - M * 2 - hueco * (claves.length - 1)) / Math.max(1, claves.length);
  const alto = 232;
  claves.forEach((c, i) => {
    const x = M + i * (ancho + hueco);
    const sem = c.semaforo ? SEMAFORO[c.semaforo] : null;
    ctx.fillStyle = "rgba(247,244,236,0.07)";
    ctx.fillRect(x, y, ancho, alto);
    if (sem) {
      ctx.fillStyle = sem.color;
      ctx.fillRect(x, y, 8, alto);
    }
    ctx.fillStyle = "rgba(247,244,236,0.75)";
    ctx.font = `600 24px ${FAMILIA}`;
    let yy = y + 18;
    for (const t of lineas(ctx, c.nombre.toUpperCase(), ancho - 40)) {
      ctx.fillText(t, x + 24, yy);
      yy += 28;
    }
    ctx.fillStyle = ORO;
    ctx.font = `700 72px ${FAMILIA}`;
    ctx.fillText(c.texto, x + 24, yy + 2);
    yy += 82;
    ctx.fillStyle = "rgba(247,244,236,0.8)";
    ctx.font = `500 22px ${FAMILIA}`;
    for (const t of lineas(ctx, c.detalle, ancho - 40).slice(0, 2)) {
      ctx.fillText(t, x + 24, yy);
      yy += 26;
    }
    ctx.font = `600 22px ${FAMILIA}`;
    ctx.fillStyle = sem ? sem.color : "rgba(247,244,236,0.6)";
    for (const t of lineas(ctx, sem ? sem.texto : "Muestra corta", ancho - 40).slice(0, 2)) {
      ctx.fillText(t, x + 24, yy + 4);
      yy += 26;
    }
  });
  y += alto + 40;

  /* Las órdenes, con letra grande para llenar la hoja; abajo, la llamada a la acción. */
  const corners = inf.nuestro.corners.rematados;
  const llamada = !inf.equipo.esCastilla
    ? `MD-3: cómo defender su córner y su falta`
    : corners
      ? `MD-3: vídeo de los ${corners} córners rematados`
      : "MD-3: vídeo del córner directo";
  const pieAlto = 120;
  if (l.queHacer.length) {
    ctx.fillStyle = ROSA;
    ctx.font = `700 30px ${FAMILIA}`;
    ctx.fillText(inf.equipo.esCastilla ? "QUÉ HACER" : "CÓMO DEFENDERLE", M, y);
    y += 46;
    for (const [i, o] of l.queHacer.entries()) {
      ctx.font = `600 34px ${FAMILIA}`;
      const texto = lineas(ctx, o.texto, W - M * 2 - 64);
      ctx.font = `500 28px ${FAMILIA}`;
      const exito = lineas(ctx, `Éxito: ${o.exito}`, W - M * 2 - 64);
      const altoOrden = texto.length * 40 + exito.length * 34 + 24;
      if (y + altoOrden > H - pieAlto) break;
      ctx.fillStyle = ORO;
      ctx.beginPath();
      ctx.arc(M + 22, y + 18, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = AZUL;
      ctx.font = `700 28px ${FAMILIA}`;
      ctx.textAlign = "center";
      ctx.fillText(String(i + 1), M + 22, y + 4);
      ctx.textAlign = "left";
      ctx.fillStyle = CREMA;
      ctx.font = `600 34px ${FAMILIA}`;
      for (const t of texto) {
        ctx.fillText(t, M + 64, y);
        y += 40;
      }
      ctx.fillStyle = "rgba(247,244,236,0.75)";
      ctx.font = `500 28px ${FAMILIA}`;
      for (const t of exito) {
        ctx.fillText(t, M + 64, y);
        y += 34;
      }
      y += 24;
    }
  }

  /* La llamada a la acción y la fuente, mínima. */
  ctx.fillStyle = ROSA;
  ctx.fillRect(M, H - 104, 8, 40);
  ctx.font = `700 34px ${FAMILIA}`;
  ctx.fillText(llamada, M + 22, H - 102);
  ctx.fillStyle = "rgba(247,244,236,0.45)";
  ctx.font = `500 18px ${FAMILIA}`;
  ctx.textAlign = "right";
  ctx.fillText(`Opta · ${inf.partido ? `J${inf.partido.jornada}` : `hasta la J${inf.hastaJornada}`}`, W - M, H - 44);
  ctx.textAlign = "left";

  return new Promise<Blob>((listo, falla) => lienzo.toBlob((b) => (b ? listo(b) : falla(new Error("La imagen ha salido vacía."))), "image/png"));
}

export function BotonWhatsapp({ inf, l }: { inf: Informe; l: Lectura }) {
  const [ocupado, setOcupado] = useState(false);
  if (!l.titular) return null;
  const pide = () => {
    setOcupado(true);
    encargaDescarga({
      titulo: `Imagen para WhatsApp · ABP ofensivo · ${textoPeriodo(inf)}`,
      vuelta: "/abp-informe",
      tarea: async () => {
        try {
          const blob = await imagenWhatsapp(inf, l);
          return { blob, nombre: `abp-ofensivo-${inf.equipo.esCastilla ? "" : `${inf.equipo.nombre.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-`}${inf.partido ? `j${inf.partido.jornada}` : "temporada"}-whatsapp.png` };
        } finally {
          setOcupado(false);
        }
      },
    });
  };
  return (
    <button
      type="button"
      onClick={pide}
      disabled={ocupado}
      data-export-hide
      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/12 px-3.5 py-1.5 text-[13px] font-semibold text-white/80 transition hover:text-white disabled:opacity-50 max-sm:min-h-[44px]"
    >
      <MessageCircle size={15} aria-hidden /> {ocupado ? "Preparando la imagen…" : "Imagen para WhatsApp"}
    </button>
  );
}
