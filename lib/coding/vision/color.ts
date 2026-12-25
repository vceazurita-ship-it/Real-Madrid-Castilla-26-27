/**
 * Color para el análisis visual: Lab, distancia perceptiva y el césped del
 * propio partido. Puro, sin DOM.
 *
 * El césped no se decide con una regla de tono fija: con focos de noche una
 * camiseta amarilla fosforito sale «verde» por tono y se borraba entera. Se
 * mide el color del césped en cada fotograma y se compara contra él.
 */

export type Rgb = [number, number, number];
export type Lab = [number, number, number];

const lin = (c: number) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);

export function rgbALab(r: number, g: number, b: number): Lab {
  const R = lin(r);
  const G = lin(g);
  const B = lin(b);
  const X = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const Y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const Z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}

/**
 * Distancia en Lab con la luminosidad a la mitad: en un campo la luz cambia
 * mucho (sol y sombra, franjas del corte del césped) y el tono no.
 */
export function distanciaLab(a: Lab, b: Lab): number {
  return Math.hypot((a[0] - b[0]) * 0.5, a[1] - b[1], a[2] - b[2]);
}

export function hexARgb(hex: string): Rgb {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbAHex([r, g, b]: Rgb): string {
  return "#" + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
}

export type Cesped = { rgb: Rgb; lab: Lab; fiable: boolean };

const mediana = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};

/**
 * Color del césped de este fotograma: mediana de los píxeles «verdosos» (el
 * verde es el canal mayor) de la mitad de abajo, que en un plano de tele es
 * casi todo campo. `fiable` = al menos un tercio de la muestra es verdosa; si
 * no, es un plano de grada o un primer plano y el filtro no se aplica.
 */
export function estimaCesped(pix: ArrayLike<number>, ancho: number, alto: number, canales: 3 | 4 = 4): Cesped {
  const r: number[] = [];
  const g: number[] = [];
  const b: number[] = [];
  let total = 0;
  const pasoX = Math.max(1, Math.floor(ancho / 64));
  const pasoY = Math.max(1, Math.floor(alto / 48));
  for (let y = Math.floor(alto * 0.4); y < alto; y += pasoY) {
    for (let x = 0; x < ancho; x += pasoX) {
      const o = (y * ancho + x) * canales;
      const pr = pix[o];
      const pg = pix[o + 1];
      const pb = pix[o + 2];
      total++;
      if (pg >= pr && pg >= pb && pg > 25) {
        r.push(pr);
        g.push(pg);
        b.push(pb);
      }
    }
  }
  const rgb: Rgb = [mediana(r), mediana(g), mediana(b)];
  return { rgb, lab: rgbALab(rgb[0], rgb[1], rgb[2]), fiable: total > 0 && r.length >= total / 3 };
}

/** Distancia por debajo de la cual un píxel se toma por césped. */
export const UMBRAL_CESPED = 16;

export function esCesped(r: number, g: number, b: number, cesped: Cesped): boolean {
  return distanciaLab(rgbALab(r, g, b), cesped.lab) < UMBRAL_CESPED;
}
