/**
 * EFECTOS DE VÍDEO «COMO EL DEL CANAL» (01/12/2026).
 *
 * Petición del analista: «vete a ver en nuestro canal de YouTube el vídeo de
 * David Serrano del Jaén y que los efectos que tiene el vídeo también los
 * tengamos nosotros en todos los coding y en los clips propios y del rival».
 * El vídeo («3  DAVID SERRANO», lIDqvANAfDs, oculto en RMCASTILLA) se miró
 * fotograma a fotograma; lo que hace, y de dónde sale cada número de
 * `valores.json`:
 *
 *  - **Pausa con lupa**: el partido se congela ~3 s; en 0,3 s la imagen entera
 *    se apaga a la mitad con un velo frío; a la vez aparece una caja SIN
 *    borde alrededor del jugador, con la imagen de dentro un 30 % más grande y
 *    algo más clara, que crece desde un tercio de su tamaño hasta el entero
 *    en ~1 s. Se va de golpe al seguir el partido.
 *  - **Franja de texto**: una banda blanca translúcida a todo lo ancho, al pie
 *    (12 % del alto), con la frase en mayúsculas y letra blanca centrada
 *    («ZURDO. CONDUCCIÓN AGRESIVA Y RÁPIDA POR CARRIL INTERIOR»). Se abre
 *    desde el centro en 0,8 s.
 *  - **Haz de luz con cámara lenta**: un cono de luz desde arriba hasta los
 *    pies del jugador con un aro que se dibuja solo; mientras dura, el vídeo
 *    va más despacio. (El haz ya existía en la pizarra del coding: aquí sólo
 *    está la parte del laboratorio, en Python.)
 *  - **Entrada con desenfoque**: de la carátula al primer clip, la carátula se
 *    desenfoca y se funde con el partido, que llega desenfocado y se aclara
 *    (0,8 s). Entre clips, corte seco.
 *
 * Este módulo es el motor del navegador (lienzo 2D, vale `OffscreenCanvas`):
 * lo usan la pizarra del coding (herramienta «Pausa con lupa»), los dos
 * motores de montaje del navegador (`rapido.ts` y `navegador.ts`) y
 * cualquiera que pinte fotogramas. El laboratorio (Node + OpenCV) pinta lo
 * mismo en `scripts/vision/marca-jugador.py` leyendo **el mismo**
 * `valores.json`. Sin React, sin servidor y sin `next/font`: la familia de
 * letra se pasa al pintar.
 */
import VALORES from "./valores.json";

export const EFECTOS = VALORES;

/** Cualquier lienzo 2D: el de la pantalla o el `OffscreenCanvas` del montaje. */
export type Pincel = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

export type CajaPx = { x0: number; y0: number; x1: number; y1: number };

const recorta = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));

/** Arranca rápido y frena al final, como las animaciones del vídeo. */
export const suave = (t: number) => {
  const x = recorta(t);
  return 1 - (1 - x) ** 3;
};

/** Lo que dura la pausa en el coding si nadie dice otra cosa. */
export const PAUSA_CANAL_MS = VALORES.pausa.ms;

/* ================================================================== */
/*  LA FRANJA                                                          */
/* ================================================================== */

/**
 * La banda translúcida del pie con la frase, abriéndose desde el centro.
 * `abre` va de 0 (cerrada) a 1 (a todo lo ancho).
 */
export function pintaFranja(
  pincel: Pincel,
  ancho: number,
  alto: number,
  texto: string,
  abre: number,
  familia = "system-ui, sans-serif",
) {
  const frase = texto.trim().toUpperCase();

  if (!frase || abre <= 0) return;

  const f = VALORES.franja;
  const a = suave(abre);
  const altoBanda = Math.round(alto * f.alto);
  const anchoBanda = ancho * (f.anchoInicial + (1 - f.anchoInicial) * a);
  const x = (ancho - anchoBanda) / 2;
  const y = alto - altoBanda;

  pincel.save();
  pincel.fillStyle = `rgba(255, 255, 255, ${f.opacidad})`;
  pincel.fillRect(x, y, anchoBanda, altoBanda);

  /* El texto escala con la banda (en el vídeo crece con ella) y no se sale. */
  let cuerpo = Math.max(10, alto * f.texto * (0.35 + 0.65 * a));

  pincel.font = `500 ${cuerpo}px ${familia}`;

  const cabe = anchoBanda * 0.92;
  const mide = pincel.measureText(frase).width;

  if (mide > cabe) {
    cuerpo = Math.max(8, cuerpo * (cabe / mide));
    pincel.font = `500 ${cuerpo}px ${familia}`;
  }

  pincel.textAlign = "center";
  pincel.textBaseline = "middle";
  pincel.shadowColor = "rgba(0, 0, 0, 0.45)";
  pincel.shadowBlur = Math.max(2, cuerpo * 0.12);
  pincel.fillStyle = `rgba(255, 255, 255, ${recorta(a * 1.4)})`;
  pincel.fillText(frase, ancho / 2, y + altoBanda / 2);
  pincel.restore();
}

/* ================================================================== */
/*  LA PAUSA CON LUPA                                                  */
/* ================================================================== */

export type OpcionesPausa = {
  /** De dónde salen los píxeles de dentro de la caja (el fotograma limpio). */
  imagen: CanvasImageSource | null;
  imagenAncho: number;
  imagenAlto: number;
  /** Lo que mide el lienzo donde se pinta. */
  ancho: number;
  alto: number;
  /** La caja del jugador, en píxeles del lienzo. */
  caja: CajaPx;
  /** La frase de la franja; vacía, sin franja. */
  texto: string;
  /** De 0 a 1: lo entrado de la animación (1 = quieta y entera). */
  entrada: number;
  /** Aumento dentro de la caja. Por defecto, el del vídeo (1,3). */
  zoom?: number;
  /** Lo apagado del resto (0..1). Por defecto, el del vídeo (0,5). */
  oscurece?: number;
  familia?: string;
};

/**
 * Apaga la imagen, abre la caja con la lupa y despliega la franja.
 *
 * Pinta ENCIMA de lo que ya hay en el lienzo (el fotograma): no borra nada.
 * En la pizarra del coding el lienzo es una capa transparente, y el velo se
 * pinta igual sobre ella.
 */
export function pintaPausaCanal(pincel: Pincel, o: OpcionesPausa) {
  const p = VALORES.pausa;
  const e = recorta(o.entrada);
  const oscuro = (o.oscurece ?? p.oscurece) * suave(e / p.velo);

  pincel.save();

  /* 1 · El velo, con su punto frío (en el vídeo el apagado tira a azul). */
  if (oscuro > 0) {
    pincel.fillStyle = `rgba(0, 0, 0, ${oscuro})`;
    pincel.fillRect(0, 0, o.ancho, o.alto);

    const [r, g, b] = p.tinte;

    pincel.fillStyle = `rgba(${r}, ${g}, ${b}, ${p.tinteFuerza * suave(e / p.velo)})`;
    pincel.fillRect(0, 0, o.ancho, o.alto);
  }

  /* 2 · La caja: crece desde un tercio mientras el velo ya está. */
  const crece = suave((e - 0.2) / 0.8);

  if (crece > 0) {
    const cx = (o.caja.x0 + o.caja.x1) / 2;
    const cy = (o.caja.y0 + o.caja.y1) / 2;
    const escala = p.cajaInicial + (1 - p.cajaInicial) * crece;
    const w = Math.max(8, Math.abs(o.caja.x1 - o.caja.x0)) * escala;
    const h = Math.max(8, Math.abs(o.caja.y1 - o.caja.y0)) * escala;
    const zoom = Math.max(1, o.zoom ?? p.zoom);

    if (o.imagen && o.imagenAncho && o.imagenAlto) {
      const sx = o.imagenAncho / o.ancho;
      const sy = o.imagenAlto / o.alto;
      const fw = w / zoom;
      const fh = h / zoom;

      /* `filter` no existe en el lienzo de Safari: allí sale sin aclarar. */
      if ("filter" in pincel) pincel.filter = `brightness(${p.brillo})`;

      pincel.drawImage(
        o.imagen,
        (cx - fw / 2) * sx,
        (cy - fh / 2) * sy,
        fw * sx,
        fh * sy,
        cx - w / 2,
        cy - h / 2,
        w,
        h,
      );

      if ("filter" in pincel) pincel.filter = "none";
    } else {
      /* Sin píxeles (vista previa sin vídeo): la caja se ve como un claro. */
      pincel.fillStyle = "rgba(255, 255, 255, 0.18)";
      pincel.fillRect(cx - w / 2, cy - h / 2, w, h);
    }
  }

  pincel.restore();

  /* 3 · La franja, abriéndose con la caja. */
  pintaFranja(pincel, o.ancho, o.alto, o.texto, (e - 0.1) / 0.9, o.familia);
}

/* ================================================================== */
/*  LA ENTRADA CON DESENFOQUE                                          */
/* ================================================================== */

/**
 * La carátula que se desenfoca y se funde con el partido, que llega
 * desenfocado y se aclara. El fotograma del clip YA está pintado en el
 * lienzo; `p` va de 0 (todo carátula) a 1 (todo partido). `temporal` es un
 * lienzo del mismo tamaño para copiar el fotograma (el motor lo reutiliza).
 *
 * Sin `filter` (Safari) queda en un fundido normal: se ve bien igual.
 */
export function mezclaDesenfoque(
  pincel: Pincel,
  ancho: number,
  alto: number,
  portada: CanvasImageSource,
  p: number,
  temporal: OffscreenCanvas | HTMLCanvasElement,
) {
  const t = recorta(p);

  if (t >= 1) return;

  const radio = Math.max(1, ancho * VALORES.desenfoque.radio);
  const hayFiltro = "filter" in pincel;

  const copia = temporal.getContext("2d") as Pincel | null;

  if (!copia) return;

  if (temporal.width !== ancho) temporal.width = ancho;
  if (temporal.height !== alto) temporal.height = alto;

  copia.drawImage(pincel.canvas as CanvasImageSource, 0, 0);

  pincel.save();

  /* El partido, que se aclara al final. */
  if (hayFiltro) {
    pincel.filter = `blur(${(radio * (1 - t)).toFixed(1)}px)`;
    pincel.drawImage(temporal, 0, 0);
  }

  /* La carátula, que se emborrona y se va. */
  if (hayFiltro) pincel.filter = `blur(${(radio * suave(t * 1.4)).toFixed(1)}px)`;

  pincel.globalAlpha = 1 - suave(t);
  pincel.drawImage(portada, 0, 0, ancho, alto);
  pincel.restore();
}

/** Lo que dura la entrada con desenfoque, en ms. */
export const DESENFOQUE_MS = VALORES.desenfoque.ms;
