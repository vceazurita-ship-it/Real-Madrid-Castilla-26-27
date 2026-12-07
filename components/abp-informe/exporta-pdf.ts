/**
 * EL PDF «AL GUSTO» DEL INFORME DE ABP OFENSIVO (07/12/2026).
 *
 * A4 apaisado: portada (escudo, titular con dato, periodo y fecha) y los
 * bloques elegidos, cada uno desde hoja nueva y con su titular. Se fotografía
 * lo que la pantalla ya pinta (`capturaNodo`, el de toda la casa, con el
 * segundo dibujo de Safari y el tope del iPad), así que el PDF dice lo mismo
 * que la pantalla, en el tema que se esté usando.
 *
 * - Ancho fijo (1120 px) mientras se fotografía, y en un teléfono el
 *   viewport a 1440 (memoria exportar-png-pdf-movil): sale igual desde
 *   cualquier aparato y con las dos columnas del escritorio.
 * - Cada bloque se parte por sus trozos (`data-pdf-cabecera`, `data-pdf-parte`,
 *   `data-pdf-pie`): entra en la hoja lo que cabe entero y el resto pasa a la
 *   siguiente; un trozo más alto que una hoja se encoge, nunca se corta.
 * - Lo marcado con `data-export-hide` (mandos, selectores) no sale.
 * - Pie: «Fuente: Opta · hasta la J· · generado dd/mm/aaaa · n/total».
 */

import { capturaNodo, fuentesListas, respira } from "@/lib/export/captura";
import { fondoDe } from "@/lib/export/fichaPdf";
import { apodo, esperaFotos, PIXEL_VACIO, type HojaPdf } from "@/lib/export/lienzos";

export type BloquePdf = { id: string; titulo: string; nodo: HTMLElement };

/* 1040 px (07/12/2026): más estrecho, la letra sale más grande en la hoja. */
const ANCHO = 1040;
/* A4 apaisado útil con los márgenes y el pie de `pdfDeHojas` (26 pt y 26 pt). */
const ALTO = Math.floor(ANCHO * ((595.28 - 26 * 2 - 26) / (841.89 - 26 * 2)));
const NITIDEZ = 2;
const HUECO = 16;
const MARGEN = 22;

export const PAGINA_PDF = { ancho: ANCHO, alto: ALTO };

function cargaImagen(src: string) {
  return new Promise<HTMLImageElement>((listo, falla) => {
    const im = new Image();
    im.onload = () => listo(im);
    im.onerror = () => falla(new Error("No se pudo leer la imagen"));
    im.src = src;
  });
}

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

/*
| COLORES RESUELTOS ANTES DE LA FOTO (07/12/2026, primer PDF de verdad): los
| SVG pintan con variables (`var(--ai-…)`, `rgb(var(--rmcf-ink-rgb) / …)`) y la
| copia que hace html-to-image no las resuelve: los mapas salían negros. Antes
| de fotografiar, cada elemento de cada SVG recibe en su `style` el color ya
| calculado por el navegador (fill, stroke, stop-color y opacidades), y lo
| mismo el fondo, la letra y el borde de lo que en HTML lleva una variable en
| su estilo. Al terminar se deja todo como estaba.
*/
const PROPS_SVG = ["fill", "stroke", "stop-color", "fill-opacity", "stroke-opacity", "opacity", "color"] as const;
const PROPS_HTML = ["color", "background-color", "border-top-color", "border-right-color", "border-bottom-color", "border-left-color", "box-shadow"] as const;

function resuelveColores(raices: HTMLElement[]): () => void {
  const antes: { el: Element; estilo: string | null }[] = [];
  for (const raiz of raices) {
    const svgs = Array.from(raiz.querySelectorAll<SVGElement>("svg, svg *"));
    const conVariable = Array.from(raiz.querySelectorAll<HTMLElement>("[style*='var(']")).filter((el) => !(el instanceof SVGElement));
    for (const el of svgs) {
      const cs = getComputedStyle(el);
      antes.push({ el, estilo: el.getAttribute("style") });
      for (const prop of PROPS_SVG) {
        const v = cs.getPropertyValue(prop);
        if (v) el.style.setProperty(prop, v);
      }
    }
    for (const el of conVariable) {
      const cs = getComputedStyle(el);
      antes.push({ el, estilo: el.getAttribute("style") });
      for (const prop of PROPS_HTML) {
        const v = cs.getPropertyValue(prop);
        if (v) el.style.setProperty(prop, v);
      }
    }
  }
  return () => {
    for (const { el, estilo } of antes) {
      if (estilo === null) el.removeAttribute("style");
      else el.setAttribute("style", estilo);
    }
  };
}

/*
| CADA TROZO ENTERO (07/12/2026): con la letra de respaldo de la copia, un
| texto largo («Qué hacer») ocupa una línea más que en pantalla y la foto, con
| el alto de pantalla, lo cortaba. Ahora se fotografía con alto libre y aire
| de sobra, y se recorta el fondo que sobra por abajo: el trozo sale entero
| y con su alto de verdad.
*/
async function fotografia(p: HTMLElement, comunes: Parameters<typeof capturaNodo>[1], fondo: string) {
  const r = p.getBoundingClientRect();
  const ancho = Math.ceil(r.width);
  const alto = Math.ceil(r.height * 1.35) + 40;
  const cap = await capturaNodo(p, { ...comunes, width: ancho, height: alto, style: { height: "auto", minHeight: "0", maxHeight: "none", margin: "0" } });
  const im = await cargaImagen(cap.dataUrl);
  const lienzo = document.createElement("canvas");
  lienzo.width = im.naturalWidth;
  lienzo.height = im.naturalHeight;
  const ctx = lienzo.getContext("2d", { willReadFrequently: true });
  if (!ctx) return { imagen: im as CanvasImageSource, w: r.width, h: r.height };
  ctx.fillStyle = fondo;
  ctx.fillRect(0, 0, lienzo.width, lienzo.height);
  ctx.drawImage(im, 0, 0);
  const datos = ctx.getImageData(0, 0, lienzo.width, lienzo.height).data;
  const ref = (lienzo.height - 1) * lienzo.width * 4;
  const [r0, g0, b0] = [datos[ref], datos[ref + 1], datos[ref + 2]];
  let ultima = lienzo.height - 1;
  for (; ultima > 0; ultima--) {
    let vacia = true;
    const fila = ultima * lienzo.width * 4;
    for (let x = 0; x < lienzo.width; x += 3) {
      const i = fila + x * 4;
      if (Math.abs(datos[i] - r0) > 8 || Math.abs(datos[i + 1] - g0) > 8 || Math.abs(datos[i + 2] - b0) > 8) {
        vacia = false;
        break;
      }
    }
    if (!vacia) break;
  }
  const escala = im.naturalWidth / ancho;
  const altoPx = Math.min(lienzo.height, ultima + 1 + Math.round(4 * escala));
  const recorte = document.createElement("canvas");
  recorte.width = lienzo.width;
  recorte.height = Math.max(1, altoPx);
  recorte.getContext("2d")?.drawImage(lienzo, 0, 0);
  lienzo.width = 0;
  lienzo.height = 0;
  return { imagen: recorte as CanvasImageSource, w: r.width, h: altoPx / escala };
}

/** Partes visibles de un bloque, en orden. */
function trozos(nodo: HTMLElement): HTMLElement[] {
  return Array.from(nodo.querySelectorAll<HTMLElement>("[data-pdf-cabecera], [data-pdf-parte], [data-pdf-pie]")).filter(
    (el) => !el.closest("[data-export-hide]") && el.getBoundingClientRect().height > 1 && !el.parentElement?.closest("[data-pdf-parte]"),
  );
}

function lienzoNuevo(fondo: string) {
  const lienzo = document.createElement("canvas");
  lienzo.width = ANCHO * NITIDEZ;
  lienzo.height = ALTO * NITIDEZ;
  const ctx = lienzo.getContext("2d");
  if (!ctx) throw new Error("El navegador no deja dibujar el PDF.");
  ctx.fillStyle = fondo;
  ctx.fillRect(0, 0, lienzo.width, lienzo.height);
  return { lienzo, ctx };
}

/** Texto en varias líneas dentro de un ancho (nunca con «…»). */
function escribe(ctx: CanvasRenderingContext2D, texto: string, x: number, y: number, ancho: number, alto: number) {
  const palabras = texto.split(/\s+/);
  let linea = "";
  let yy = y;
  for (const p of palabras) {
    const prueba = linea ? `${linea} ${p}` : p;
    if (ctx.measureText(prueba).width > ancho && linea) {
      ctx.fillText(linea, x, yy);
      linea = p;
      yy += alto;
    } else linea = prueba;
  }
  if (linea) ctx.fillText(linea, x, yy);
  return yy + alto;
}

/** La portada, con la paleta de la plantilla del club (azul tinta, filo rosa, oro). */
async function portada(opciones: { titular: string; periodo: string; fecha: string; indice: { titulo: string; hoja: number }[]; conclusiones: string[]; equipo?: string }): Promise<string> {
  const { lienzo, ctx } = lienzoNuevo("#0F1E3D");
  const s = NITIDEZ;
  const familia = '"Barlow Condensed Club", "Arial Narrow", sans-serif';
  try {
    await Promise.all([document.fonts.load(`700 40px ${familia}`), document.fonts.load(`600 20px ${familia}`)]);
  } catch {
    /* sin la letra del club, la de respaldo */
  }
  ctx.fillStyle = "#F6AFB6";
  ctx.fillRect(0, ALTO * s - 10 * s, ANCHO * s, 10 * s);
  ctx.fillStyle = "#C8A96B";
  ctx.fillRect(60 * s, 250 * s, 90 * s, 4 * s);
  try {
    const escudo = await cargaImagen("/logo.png");
    const lado = 110;
    ctx.drawImage(escudo, 60 * s, 70 * s, lado * s, lado * s);
  } catch {
    /* sin escudo, sigue */
  }
  ctx.textBaseline = "top";
  ctx.fillStyle = "#C8A96B";
  ctx.font = `600 ${20 * s}px ${familia}`;
  ctx.fillText("REAL MADRID CASTILLA · BALÓN PARADO", 200 * s, 92 * s);
  ctx.fillStyle = "#F7F4EC";
  ctx.font = `700 ${54 * s}px ${familia}`;
  ctx.fillText(opciones.equipo ? `ABP OFENSIVO · ${opciones.equipo.toUpperCase()}` : "INFORME DE ABP OFENSIVO", 200 * s, 122 * s);
  ctx.font = `600 ${22 * s}px ${familia}`;
  ctx.fillStyle = "rgba(247,244,236,0.8)";
  ctx.fillText(`Córners y faltas a favor · ${opciones.periodo} · ${opciones.fecha}`, 200 * s, 190 * s);
  ctx.fillStyle = "#F7F4EC";
  ctx.font = `700 ${34 * s}px ${familia}`;
  let y = escribe(ctx, opciones.titular, 60 * s, 280 * s, (ANCHO - 120) * s, 42 * s);
  y += 26 * s;
  ctx.font = `600 ${18 * s}px ${familia}`;
  ctx.fillStyle = "#F6AFB6";
  /* Las 3 conclusiones u órdenes principales (07/12/2026, comunicación), no la lista de bloques. */
  if (opciones.conclusiones.length) {
    ctx.fillText(opciones.equipo ? "CÓMO DEFENDERLE" : "LO PRINCIPAL", 60 * s, y);
    y += 30 * s;
    for (const [i, c] of opciones.conclusiones.slice(0, 3).entries()) {
      ctx.font = `600 ${21 * s}px ${familia}`;
      ctx.fillStyle = "#C8A96B";
      ctx.fillText(`${i + 1}.`, 60 * s, y);
      ctx.fillStyle = "rgba(247,244,236,0.92)";
      y = escribe(ctx, c, 86 * s, y, (ANCHO - 146) * s, 27 * s) + 6 * s;
    }
  }
  /* Índice de una línea: la hoja de cada sección. */
  if (opciones.indice.length) {
    ctx.font = `500 ${16 * s}px ${familia}`;
    ctx.fillStyle = "rgba(247,244,236,0.7)";
    escribe(ctx, `Índice · ${opciones.indice.map((x) => `${x.titulo} ${x.hoja}`).join(" · ")}`, 60 * s, (ALTO - 66) * s, (ANCHO - 120) * s, 20 * s);
  }
  const url = lienzo.toDataURL("image/jpeg", 0.92);
  lienzo.width = 0;
  lienzo.height = 0;
  return url;
}

/** El viewport del teléfono a 1440 (las clases responsive miran la ventana, no la caja). */
function anchoDeEscritorio() {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!meta || window.innerWidth >= 1440) return () => {};
  const antes = meta.getAttribute("content");
  meta.setAttribute("content", "width=1440");
  return () => {
    if (antes === null) meta.removeAttribute("content");
    else meta.setAttribute("content", antes);
  };
}

function fijaAncho(nodo: HTMLElement) {
  const antes = nodo.getAttribute("style");
  nodo.style.width = `${ANCHO}px`;
  nodo.style.minWidth = `${ANCHO}px`;
  nodo.style.maxWidth = `${ANCHO}px`;
  return () => {
    if (antes === null) nodo.removeAttribute("style");
    else nodo.setAttribute("style", antes);
  };
}

export async function exportaInformePdf(opciones: {
  bloques: BloquePdf[];
  titular: string;
  periodo: string;
  /** «hasta la J14». */
  hasta: string;
  nombre: string;
  /** El equipo del informe si no es el Castilla. */
  equipo?: string;
  /** Las 3 conclusiones u órdenes principales, para la portada. */
  conclusiones?: string[];
  alPaso?: (texto: string, fraccion?: number) => void;
  alSoltar?: () => void;
}): Promise<{ blob: Blob; nombre: string; paginas: number }> {
  const { bloques, alPaso } = opciones;
  if (!bloques.length) throw new Error("Elige al menos un bloque.");
  const fecha = new Date().toLocaleDateString("es-ES", { day: "2-digit", month: "2-digit", year: "numeric" });
  const fondo = fondoDe(bloques[0].nodo);

  const quieto = document.createElement("style");
  quieto.textContent = "[data-bloque-abp] *, [data-bloque-abp] *::before, [data-bloque-abp] *::after { animation: none !important; transition: none !important; }";
  document.head.appendChild(quieto);
  const vuelveViewport = anchoDeEscritorio();
  const vuelven = bloques.map((b) => fijaAncho(b.nodo));
  let vuelvenColores = () => {};

  const imagenes: { imagen: string; titulo: string }[] = [];
  /* La hoja en la que empieza cada bloque (la 1 es la portada), para el índice. */
  const hojaDe = new Map<string, number>();
  try {
    await espera(500);
    await respira(2);
    await fuentesListas();
    for (const b of bloques) await esperaFotos(b.nodo);
    vuelvenColores = resuelveColores(bloques.map((b) => b.nodo));

    const comunes = {
      backgroundColor: fondo,
      imagePlaceholder: PIXEL_VACIO,
      includeQueryParams: true,
      pixelRatio: NITIDEZ,
      formato: "png" as const,
      filter: (n: HTMLElement) => !(n instanceof HTMLElement) || !n.hasAttribute("data-export-hide"),
    };

    /*
    | REPARTO EN HOJAS (07/12/2026, jueces: de 15-16 hojas a 11-12).
    | 1. Se fotografían todos los trozos de todos los bloques.
    | 2. La cabecera va SIEMPRE con el primer trozo de su bloque: si los dos no
    |    caben ni en una hoja vacía, se encoge el primer trozo hasta que quepan.
    | 3. Un bloque empieza en la hoja del anterior si allí queda media página o
    |    más y su arranque (cabecera + primer trozo) cabe, aunque sea encogido
    |    hasta el 70 %. Si no cabe, se busca más adelante un bloque que quepa
    |    ENTERO en lo que queda (la evolución detrás del coste) y se pone ahí,
    |    para no dejar media hoja en blanco.
    | 4. Cada trozo entra entero o pasa a la siguiente hoja; más alto que una
    |    hoja, se encoge (nunca se corta).
    */
    const libre = ALTO - MARGEN * 2;
    type Foto = { im: CanvasImageSource; x: number; w: number; h: number; cabecera: boolean; junto: boolean };
    /*
    | GRUPOS QUE VAN JUNTOS (07/12/2026): la cabecera con su primer trozo, y
    | lo marcado con `data-pdf-junto` con el trozo de antes (las órdenes del
    | veredicto con sus tarjetas). Un grupo entra entero en la hoja o pasa
    | entero a la siguiente; si no cabe ni en una hoja vacía, se encoge todo
    | el grupo por igual.
    */
    const porBloque: { titulo: string; grupos: Foto[][] }[] = [];
    const total = (fs: Foto[]) => fs.reduce((t, f) => t + f.h, 0) + HUECO * Math.max(0, fs.length - 1);
    for (const [i, b] of bloques.entries()) {
      alPaso?.(`Fotografiando «${b.titulo}» (${i + 1} de ${bloques.length})`, i / (bloques.length + 1));
      const raiz = b.nodo.getBoundingClientRect();
      const piezas = trozos(b.nodo);
      if (!piezas.length) piezas.push(b.nodo);
      const fotos: Foto[] = [];
      for (const p of piezas) {
        try {
          const f = await fotografia(p, comunes, fondo);
          const r = p.getBoundingClientRect();
          fotos.push({ im: f.imagen, x: Math.max(0, r.left - raiz.left), w: f.w, h: f.h, cabecera: p.hasAttribute("data-pdf-cabecera"), junto: p.hasAttribute("data-pdf-junto") });
        } catch {
          /* un trozo que no se deja fotografiar no tumba el PDF */
        }
      }
      const grupos: Foto[][] = [];
      for (const f of fotos) {
        const ultimo = grupos.at(-1);
        if (ultimo && (f.junto || (ultimo.length === 1 && ultimo[0].cabecera))) ultimo.push(f);
        else grupos.push([f]);
      }
      for (const g of grupos) {
        if (total(g) <= libre) continue;
        const k = (libre - HUECO * (g.length - 1)) / g.reduce((t, f) => t + f.h, 0);
        for (const f of g) {
          f.w *= k;
          f.h *= k;
          f.x = Math.min(f.x, (ANCHO - f.w) / 2);
        }
      }
      if (grupos.length) porBloque.push({ titulo: b.titulo, grupos });
    }

    let hoja = lienzoNuevo(fondo);
    let y = MARGEN;
    let titulos: string[] = [];
    const cierra = () => {
      if (!titulos.length) return;
      imagenes.push({ imagen: hoja.lienzo.toDataURL("image/jpeg", 0.9), titulo: [...new Set(titulos)].join(" · ") });
      hoja.lienzo.width = 0;
      hoja.lienzo.height = 0;
      hoja = lienzoNuevo(fondo);
      y = MARGEN;
      titulos = [];
    };
    const pinta = (b: { titulo: string; grupos: Foto[][] }) => {
      titulos.push(b.titulo);
      let primera = true;
      for (const g of b.grupos) {
        if (y > MARGEN && y + total(g) > ALTO - MARGEN) {
          cierra();
          titulos.push(b.titulo);
        }
        if (primera) {
          hojaDe.set(b.titulo, imagenes.length + 2);
          primera = false;
        }
        for (const f of g) {
          hoja.ctx.drawImage(f.im, f.x * NITIDEZ, y * NITIDEZ, f.w * NITIDEZ, f.h * NITIDEZ);
          y += f.h + HUECO;
        }
      }
    };

    const cola = [...porBloque];
    while (cola.length) {
      const b = cola[0];
      if (titulos.length) {
        const queda = ALTO - MARGEN - y - HUECO * 2;
        const masDeMedia = y <= MARGEN + libre / 2;
        const k = Math.min(1, queda / total(b.grupos[0]));
        /* Si su arranque cabe entero, empieza aquí aunque quede menos de media hoja (segunda jugada y coste comparten hoja). */
        if (k >= 1 || (masDeMedia && k >= 0.7)) {
          y += HUECO * 2;
          if (k < 1)
            for (const f of b.grupos[0]) {
              f.w *= k;
              f.h *= k;
            }
        } else if (masDeMedia) {
          /* Un bloque de más adelante que quepa entero aquí. */
          const otro = cola.findIndex((c, n) => n > 0 && c.grupos.reduce((t, g) => t + total(g) + HUECO, -HUECO) <= queda);
          if (otro > 0) {
            const [c] = cola.splice(otro, 1);
            y += HUECO * 2;
            pinta(c);
            continue;
          }
          cierra();
        } else cierra();
      }
      cola.shift();
      pinta(b);
    }
    cierra();
  } finally {
    vuelvenColores();
    vuelven.forEach((v) => v());
    vuelveViewport();
    quieto.remove();
  }
  opciones.alSoltar?.();
  alPaso?.("Montando el PDF…", 0.95);

  const imagenPortada = await portada({
    titular: opciones.titular,
    periodo: opciones.periodo,
    fecha,
    indice: bloques.map((b) => ({ titulo: b.titulo, hoja: hojaDe.get(b.titulo) ?? 0 })).filter((x) => x.hoja > 0),
    conclusiones: opciones.conclusiones ?? [],
    equipo: opciones.equipo,
  });
  const todas = [{ imagen: imagenPortada, titulo: "Portada" }, ...imagenes];
  const total = todas.length;
  const hojas: HojaPdf[] = todas.map((h, i) => ({
    imagen: h.imagen,
    ancho: ANCHO,
    alto: ALTO,
    orientacion: "landscape",
    margen: 26,
    pie: {
      izquierda: `${opciones.equipo ? `Informe de ABP ofensivo de ${opciones.equipo}` : "Real Madrid Castilla · Informe de ABP ofensivo"} · ${h.titulo}`,
      derecha: `Fuente: Opta · ${opciones.hasta} · generado ${fecha} · ${i + 1}/${total}`,
    },
  }));
  const { pdfDeHojas } = await import("@/lib/export/lienzos");
  const doc = await pdfDeHojas(hojas);
  return { blob: doc.output("blob"), nombre: `${apodo(opciones.nombre, "informe-abp")}.pdf`, paginas: total };
}

/**
 * Lo que ocupará un bloque, en hojas (fracción: 0,4 = menos de media hoja),
 * estimado con lo que mide ahora (para la vista previa). Los bloques pequeños
 * comparten hoja, así que el total se suma con fracciones.
 */
export function estimaHojas(nodo: HTMLElement | null): number {
  if (!nodo) return 1;
  const r = nodo.getBoundingClientRect();
  if (!r.width) return 1;
  /* A 1040 px las columnas se abren: lo que mide en un móvil se divide. */
  const factor = r.width < 700 ? 0.55 : ANCHO / Math.max(ANCHO, r.width);
  return Math.max(0.25, (r.height * factor) / (ALTO - MARGEN * 2));
}
