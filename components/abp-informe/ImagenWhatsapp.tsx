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
import { textoHasta, textoPeriodo, type Lectura } from "@/lib/abp-informe/textos";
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
  /* Primero con la cabecera normal; si no caben todas las órdenes, se repite más compacta (titular y tarjetas más bajos). */
  const dibuja = async (compacta: boolean): Promise<boolean> => {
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
    ctx.font = `700 ${compacta ? 40 : 48}px ${FAMILIA}`;
    for (const t of lineas(ctx, l.titular, W - M * 2)) {
      ctx.fillText(t, M, y);
      y += compacta ? 46 : 56;
    }
    /* Sin la línea gris de apoyo (07/12/2026, comunicación): repetía el titular. */
    y += 24;

    /* Las tres cifras */
    const claves = inf.claves.filter((c) => c.pos.casos > 0);
    const hueco = 20;
    const ancho = (W - M * 2 - hueco * (claves.length - 1)) / Math.max(1, claves.length);
    /* 07/12/2026: el alto crece con el título más largo (dos líneas, «XG CADA 100 SAQUES (JUGADA DEL SAQUE)») para que el semáforo no se salga. */
    ctx.font = `600 24px ${FAMILIA}`;
    const lineasTitulo = Math.max(1, ...claves.map((c) => lineas(ctx, c.nombre.toUpperCase(), ancho - 40).length));
    const alto = (compacta ? 178 : 232) + 28 * (lineasTitulo - 1);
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
      ctx.font = `700 ${compacta ? 56 : 72}px ${FAMILIA}`;
      ctx.fillText(c.texto, x + 24, yy + 2);
      yy += compacta ? 62 : 82;
      ctx.fillStyle = "rgba(247,244,236,0.8)";
      ctx.font = `500 22px ${FAMILIA}`;
      for (const t of lineas(ctx, c.detalle, ancho - 40).slice(0, compacta ? 1 : 2)) {
        ctx.fillText(t, x + 24, yy);
        yy += 26;
      }
      ctx.font = `600 22px ${FAMILIA}`;
      ctx.fillStyle = sem ? sem.color : "rgba(247,244,236,0.6)";
      for (const t of lineas(ctx, sem ? sem.texto : "Muestra corta", ancho - 40).slice(0, compacta ? 1 : 2)) {
        ctx.fillText(t, x + 24, yy + 4);
        yy += 26;
      }
    });
    y += alto + 40;

    /*
    | LAS ÓRDENES, TODAS (hasta 5) (07/12/2026): se busca la letra más grande con
    | la que caben todas (de 34 a 26 px el texto, de 28 a 22 el éxito); si ni así,
    | se quita la llamada a la acción del pie para hacer sitio; y sólo en último
    | caso se dejan fuera las que no quepan. La llamada sólo nombra la falta si
    | su orden está en la imagen.
    */
    const ordenes = l.queHacer.slice(0, 5);
    const anchoOrden = W - M * 2 - 64;
    const medidas = (t: number) => {
      const e = Math.max(22, t - 6);
      return ordenes.map((o) => {
        ctx.font = `600 ${t}px ${FAMILIA}`;
        const texto = lineas(ctx, o.texto, anchoOrden);
        ctx.font = `500 ${e}px ${FAMILIA}`;
        const exito = lineas(ctx, `Éxito: ${o.exito}`, anchoOrden);
        return { o, texto, exito, alto: texto.length * Math.round(t * 1.18) + exito.length * Math.round(e * 1.22) + 18 };
      });
    };
    /* La llamada a la acción va ARRIBA, bajo «Qué hacer»/«Cómo defenderle», con verbo (07/12/2026, comunicación). */
    const arriba = y + 46 + 46;
    const PIE = 70;
    let eleccion: { t: number; lista: ReturnType<typeof medidas> } | null = null;
    for (const t of [34, 32, 30, 28, 26]) {
      const m = medidas(t);
      if (arriba + m.reduce((s2, x) => s2 + x.alto, 0) <= H - PIE) {
        eleccion = { t, lista: m };
        break;
      }
    }
    if (!eleccion) {
      /* Ni con la letra mínima: las que quepan. */
      const m = medidas(26);
      const lista: typeof m = [];
      let alto = arriba;
      for (const x of m) {
        if (alto + x.alto > H - PIE) break;
        lista.push(x);
        alto += x.alto;
      }
      eleccion = { t: 26, lista };
    }
    const { t: letra, lista } = eleccion;
    const letraExito = Math.max(22, letra - 6);
    const corners = inf.nuestro.corners.rematados;
    /* Sólo nombra la falta si su orden está en la imagen. */
    const hayFalta = lista.some((x) => /falta/i.test(x.o.texto));
    const llamada = !inf.equipo.esCastilla
      ? `Trabajar en el MD-3: cómo defender su córner${hayFalta ? " y su falta" : ""}`
      : corners
        ? `Trabajar en el MD-3: vídeo de los ${corners} córners rematados`
        : "Trabajar en el MD-3: vídeo del córner directo";
    if (lista.length) {
      ctx.fillStyle = ROSA;
      ctx.font = `700 30px ${FAMILIA}`;
      ctx.fillText(inf.equipo.esCastilla ? "QUÉ HACER" : "CÓMO DEFENDERLE", M, y);
      y += 42;
      ctx.fillRect(M, y + 2, 6, 30);
      ctx.font = `700 30px ${FAMILIA}`;
      ctx.fillText(llamada, M + 18, y);
      y += 50;
      for (const [i, x] of lista.entries()) {
        ctx.fillStyle = ORO;
        ctx.beginPath();
        ctx.arc(M + 22, y + letra / 2, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = AZUL;
        ctx.font = `700 26px ${FAMILIA}`;
        ctx.textAlign = "center";
        ctx.fillText(String(i + 1), M + 22, y + letra / 2 - 13);
        ctx.textAlign = "left";
        ctx.fillStyle = CREMA;
        ctx.font = `600 ${letra}px ${FAMILIA}`;
        for (const t of x.texto) {
          ctx.fillText(t, M + 64, y);
          y += Math.round(letra * 1.18);
        }
        ctx.fillStyle = "rgba(247,244,236,0.75)";
        ctx.font = `500 ${letraExito}px ${FAMILIA}`;
        for (const t of x.exito) {
          ctx.fillText(t, M + 64, y);
          y += Math.round(letraExito * 1.22);
        }
        y += 18;
      }
    }

    /* La fuente, más grande y con más contraste. */
    ctx.fillStyle = "rgba(247,244,236,0.78)";
    ctx.font = `600 24px ${FAMILIA}`;
    ctx.textAlign = "right";
    ctx.fillText(`Fuente: Opta · ${textoHasta(inf)}`, W - M, H - 52);
    ctx.textAlign = "left";

    return lista.length === ordenes.length;
  };
  if (!(await dibuja(false))) await dibuja(true);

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
