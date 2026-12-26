"use client";

/**
 * FIGURA REALISTA (26/12/2026): el jugador como en los renders tácticos de
 * las retransmisiones, no como un muñeco con la cabeza de medallón.
 *
 * - Proporciones de atleta (7 cabezas), de pie con el peso en una pierna o
 *   corriendo de tres cuartos con la zancada y el braceo de verdad.
 * - El cuerpo sale de un esqueleto: cada miembro es un tubo que adelgaza de
 *   una articulación a otra (`tubo`), así la carrera es continua (`zancada`
 *   de 0 a 1) y el pie de apoyo siempre pisa el césped.
 * - Volumen con degradados compartidos (luz por la izquierda, contraluz por
 *   la derecha, sombra azulada en la tela blanca) y pliegues de la tela.
 *   Nada de `filter`: con veinticuatro figuras bajo la cámara 3D los
 *   desenfoques bajan la fluidez. Los degradados viven una vez en
 *   `FiguraRealistaDefs`, con el prefijo del tablero.
 * - Piel y pelo cambian de un jugador a otro, siempre los mismos para el
 *   mismo nombre (`semilla`): nada de azar en el render.
 *
 * Los pies en el origen (0, 0): el punto del campo es donde pisa. Se dibuja
 * en una rejilla de 100 de alto y se escala a `alto`.
 */

import { memo } from "react";

import type { Equipacion } from "@/lib/tactics/figuras";

const FUENTE = "PizarraBarlow, 'Barlow Condensed', 'Arial Narrow', Arial, sans-serif";

/* ------------------------------------------------------------------ */
/*  DEGRADADOS                                                         */
/* ------------------------------------------------------------------ */

function ids(prefijo: string) {
  return {
    luz: `${prefijo}-fr-luz`,
    caida: `${prefijo}-fr-caida`,
    rim: `${prefijo}-fr-rim`,
    cara: `${prefijo}-fr-cara`,
    bota: `${prefijo}-fr-bota`,
    pelo: `${prefijo}-fr-pelo`,
  };
}

/** Los degradados de la figura realista. Una vez por tablero, en su `<defs>`. */
export function FiguraRealistaDefs({ prefijo }: { prefijo: string }) {
  const id = ids(prefijo);

  return (
    <>
      {/* Volumen: luz de la izquierda, sombra azul noche a la derecha. */}
      <linearGradient id={id.luz} x1="0" y1="0" x2="1" y2="0.18">
        <stop offset="0" stopColor="#FFFFFF" stopOpacity={0.34} />
        <stop offset="0.34" stopColor="#FFFFFF" stopOpacity={0.04} />
        <stop offset="0.6" stopColor="#0A1530" stopOpacity={0.1} />
        <stop offset="1" stopColor="#0A1530" stopOpacity={0.46} />
      </linearGradient>

      {/* Caída de la luz: hombros claros, cintura en sombra. */}
      <linearGradient id={id.caida} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#FFFFFF" stopOpacity={0.16} />
        <stop offset="0.5" stopColor="#FFFFFF" stopOpacity={0} />
        <stop offset="1" stopColor="#0A1530" stopOpacity={0.3} />
      </linearGradient>

      {/* Contraluz de los focos: un filo de luz por la derecha. */}
      <linearGradient id={id.rim} x1="0" y1="0" x2="1" y2="0">
        <stop offset="0.62" stopColor="#FFFFFF" stopOpacity={0} />
        <stop offset="1" stopColor="#FFFFFF" stopOpacity={0.9} />
      </linearGradient>

      {/* La cara: luz de arriba a la izquierda, sombra bajo la mandíbula. */}
      <radialGradient id={id.cara} cx="0.36" cy="0.34" r="0.78">
        <stop offset="0" stopColor="#FFFFFF" stopOpacity={0.26} />
        <stop offset="0.5" stopColor="#FFFFFF" stopOpacity={0} />
        <stop offset="1" stopColor="#1A0E06" stopOpacity={0.42} />
      </radialGradient>

      {/* Brillo de la bota. */}
      <linearGradient id={id.bota} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#FFFFFF" stopOpacity={0.4} />
        <stop offset="0.45" stopColor="#FFFFFF" stopOpacity={0} />
        <stop offset="1" stopColor="#000000" stopOpacity={0.3} />
      </linearGradient>

      {/* Brillo del pelo. */}
      <linearGradient id={id.pelo} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#FFFFFF" stopOpacity={0.22} />
        <stop offset="0.5" stopColor="#FFFFFF" stopOpacity={0} />
        <stop offset="1" stopColor="#000000" stopOpacity={0.25} />
      </linearGradient>
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  GEOMETRÍA                                                          */
/* ------------------------------------------------------------------ */

type P = [number, number];

const f = (n: number) => (Math.round(n * 100) / 100).toString();
const rad = (g: number) => (g * Math.PI) / 180;

/** Un punto a `largo` de `o`, con el ángulo medido desde la vertical hacia abajo (positivo = hacia delante, +x). */
const desde = (o: P, angulo: number, largo: number): P => [o[0] + Math.sin(rad(angulo)) * largo, o[1] + Math.cos(rad(angulo)) * largo];

const mezcla = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

const gira = (p: P, centro: P, angulo: number): P => {
  const c = Math.cos(rad(angulo));
  const s = Math.sin(rad(angulo));
  const dx = p[0] - centro[0];
  const dy = p[1] - centro[1];
  return [centro[0] + dx * c - dy * s, centro[1] + dx * s + dy * c];
};

/** Curva suave (Catmull-Rom) por los puntos, sin el `M` inicial. */
function curva(pts: P[]): string {
  let s = "";
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1: P = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: P = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    s += ` C ${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`;
  }
  return s;
}

/** Contorno cerrado y suave por los puntos. */
function cerrada(pts: P[]): string {
  const n = pts.length;
  let s = `M ${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const c1: P = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: P = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    s += ` C ${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`;
  }
  return `${s} Z`;
}

/**
 * Un miembro: un tubo por los puntos con el grosor de cada uno y los extremos
 * redondos. Es lo que da músculo (el gemelo, el muslo) sin dibujar a mano.
 */
function tubo(pts: P[], anchos: number[], planoIni = false): string {
  const izq: P[] = [];
  const der: P[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const tx = b[0] - a[0];
    const ty = b[1] - a[1];
    const l = Math.hypot(tx, ty) || 1;
    const nx = -ty / l;
    const ny = tx / l;
    const w = anchos[i] / 2;
    izq.push([pts[i][0] + nx * w, pts[i][1] + ny * w]);
    der.push([pts[i][0] - nx * w, pts[i][1] - ny * w]);
  }
  const rFin = anchos[anchos.length - 1] / 2;
  const rIni = anchos[0] / 2;
  const fin = der[der.length - 1];
  const ini = izq[0];
  const vuelta = [...der].reverse();
  return [
    `M ${f(ini[0])} ${f(ini[1])}`,
    curva(izq),
    `A ${f(rFin)} ${f(rFin)} 0 0 0 ${f(fin[0])} ${f(fin[1])}`,
    curva(vuelta),
    planoIni ? `L ${f(ini[0])} ${f(ini[1])}` : `A ${f(rIni)} ${f(rIni)} 0 0 0 ${f(ini[0])} ${f(ini[1])}`,
    "Z",
  ].join(" ");
}

/** Una banda recta (butt) de `a` a `b`, con el ancho de cada extremo: franjas, perneras. */
function banda(a: P, b: P, wa: number, wb = wa): string {
  const tx = b[0] - a[0];
  const ty = b[1] - a[1];
  const l = Math.hypot(tx, ty) || 1;
  const nx = -ty / l;
  const ny = tx / l;
  const q = (p: P, w: number, sg: number) => `${f(p[0] + nx * w * sg / 2)} ${f(p[1] + ny * w * sg / 2)}`;
  return `M ${q(a, wa, 1)} L ${q(b, wb, 1)} L ${q(b, wb, -1)} L ${q(a, wa, -1)} Z`;
}

/** Interpolación periódica por fotogramas clave (φ de 0 a 1). */
function clave(tabla: [number, number][], fase: number): number {
  const x = ((fase % 1) + 1) % 1;
  for (let i = 0; i < tabla.length; i++) {
    const [x0, y0] = tabla[i];
    const [x1, y1] = tabla[(i + 1) % tabla.length];
    const fin = i === tabla.length - 1 ? x1 + 1 : x1;
    if (x >= x0 && x <= fin) {
      const u = (x - x0) / (fin - x0 || 1);
      const s = (1 - Math.cos(Math.PI * u)) / 2;
      return y0 + (y1 - y0) * s;
    }
  }
  return tabla[0][1];
}

/* ------------------------------------------------------------------ */
/*  ESQUELETO                                                          */
/* ------------------------------------------------------------------ */

type Pierna = { cadera: P; rodilla: P; tobillo: P; punta: P };
type Brazo = { hombro: P; codo: P; muneca: P };

type Esqueleto = {
  /** De pie, de frente (tres cuartos) o corriendo de perfil (tres cuartos). */
  carrera: boolean;
  pelvis: P;
  inclina: number;
  /** Pierna y brazo de atrás (se pintan detrás y más oscuros) y de delante. */
  piernas: [Pierna, Pierna];
  brazos: [Brazo, Brazo];
  cuello: P;
  cabeza: P;
};

const MUSLO = 23.5;
const ESPINILLA = 23;
const TOBILLO = 4.6;
const BRAZO = 15.5;
const ANTEBRAZO = 14;

/* Muslo y rodilla a lo largo de la zancada (grados; muslo + = adelante). */
const MUSLO_CICLO: [number, number][] = [
  [0, -12], [0.16, 18], [0.3, 40], [0.42, 33], [0.5, 22], [0.62, 2], [0.8, -24], [0.9, -26],
];
const RODILLA_CICLO: [number, number][] = [
  [0, 118], [0.16, 112], [0.3, 78], [0.42, 30], [0.5, 16], [0.62, 32], [0.8, 12], [0.9, 72],
];

function pierna(cadera: P, muslo: number, rodilla: number, apoyo: number): Pierna {
  const r = desde(cadera, muslo, MUSLO);
  const angEsp = muslo - rodilla;
  const t = desde(r, angEsp, ESPINILLA);
  /* El pie, perpendicular a la espinilla y algo estirado al despegar. */
  const punta = desde(t, angEsp + 90 + apoyo, 7.6);
  return { cadera, rodilla: r, tobillo: t, punta };
}

function brazoEn(hombro: P, ang: number, flex: number): Brazo {
  const codo = desde(hombro, ang, BRAZO);
  const muneca = desde(codo, ang + flex, ANTEBRAZO);
  return { hombro, codo, muneca };
}

function esqueletoParado(): Esqueleto {
  const pelvis: P = [0, -50.5];
  return {
    carrera: false,
    pelvis,
    inclina: 0,
    piernas: [
      { cadera: [5.2, -49.4], rodilla: [7.4, -26.8], tobillo: [8.6, -5], punta: [10.8, -1.6] },
      { cadera: [-5.4, -50.4], rodilla: [-4.8, -27.6], tobillo: [-4, -5], punta: [-6, -1.4] },
    ],
    brazos: [
      { hombro: [12.2, -79.8], codo: [15.6, -63], muneca: [15.4, -49] },
      { hombro: [-12.2, -79.2], codo: [-15.4, -62.6], muneca: [-14.2, -48.8] },
    ],
    cuello: [0, -83.4],
    cabeza: [0, -92.6],
  };
}

function esqueletoCarrera(fase: number, intensidad: number): Esqueleto {
  const amp = 0.55 + 0.45 * intensidad;
  const inclina = 6 + 7 * intensidad;
  const piernaEn = (p: number, cadera: P) =>
    pierna(cadera, clave(MUSLO_CICLO, p) * amp + 4 * (1 - amp), clave(RODILLA_CICLO, p) * (0.45 + 0.55 * amp), p > 0.7 && p < 0.9 ? 30 : 0);

  /* Primero con la pelvis a 0 para saber dónde queda el pie más bajo. */
  const base: P = [0, 0];
  const a0 = piernaEn(fase, [base[0] - 1.6, 0]);
  const b0 = piernaEn(fase + 0.5, [base[0] + 1.6, 0]);
  const pisa = Math.max(a0.tobillo[1] + TOBILLO * 0.9, a0.punta[1], b0.tobillo[1] + TOBILLO * 0.9, b0.punta[1]);
  /* En el aire (las dos piernas recogidas) se sube un poco: el bote de la carrera. */
  const pelvis: P = [0, -pisa];

  const sube = (pp: Pierna): Pierna => ({
    cadera: [pp.cadera[0], pp.cadera[1] + pelvis[1]],
    rodilla: [pp.rodilla[0], pp.rodilla[1] + pelvis[1]],
    tobillo: [pp.tobillo[0], pp.tobillo[1] + pelvis[1]],
    punta: [pp.punta[0], pp.punta[1] + pelvis[1]],
  });
  const atras = sube(a0);
  const delante = sube(b0);

  /* El tronco, inclinado hacia donde corre. */
  const t = (p: P) => gira([pelvis[0] + p[0], pelvis[1] + p[1]], pelvis, inclina);
  const hombroD = t([2.4, -29.4]);
  const hombroA = t([-1.4, -29.8]);
  /* El braceo va al revés que las piernas. */
  const brazoAng = (p: number) => -32 * amp * Math.sin(2 * Math.PI * (p - 0.06)) + inclina * 0.4;
  /* El codo se cierra al ir delante (la mano a la barbilla) y se abre detrás. */
  const flex = (p: number) => 66 + 0.85 * brazoAng(p) + 10 * intensidad;

  return {
    carrera: true,
    pelvis,
    inclina,
    /* La de atrás es la pierna `fase` y su brazo es el contrario. */
    piernas: [atras, delante],
    brazos: [brazoEn(hombroA, brazoAng(fase), flex(fase)), brazoEn(hombroD, brazoAng(fase + 0.5), flex(fase + 0.5))],
    cuello: t([1.6, -32.8]),
    cabeza: t([2.6, -41.8]),
  };
}

/* ------------------------------------------------------------------ */
/*  PIEL Y PELO                                                        */
/* ------------------------------------------------------------------ */

const PIELES = ["#F2C9A6", "#E3B08A", "#C98E62", "#A06A43", "#7A4E30", "#5C3A24"];
const PELOS = ["#17110D", "#2A1D15", "#3E2A1C", "#6A4527", "#A67C4E", "#17110D"];
type Peinado = "corto" | "rapado" | "rizo" | "tupe" | "largo";
const PEINADOS: Peinado[] = ["corto", "rapado", "rizo", "tupe", "corto", "largo"];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function aspectoDe(semilla: string) {
  const h = hash(semilla || "x");
  const piel = PIELES[h % PIELES.length];
  const oscura = h % PIELES.length >= 3;
  /* Rubio o castaño claro sólo con piel clara; con piel oscura, pelo negro. */
  const pelo = oscura ? PELOS[(h >> 4) % 2] : PELOS[(h >> 4) % PELOS.length];
  const peinado = PEINADOS[(h >> 8) % PEINADOS.length];
  return { piel, pelo, peinado: oscura && peinado === "largo" ? "rizo" : peinado };
}

/* ------------------------------------------------------------------ */
/*  LA FIGURA                                                          */
/* ------------------------------------------------------------------ */

export type FiguraRealistaProps = {
  prefijo: string;
  alto: number;
  ancho: number;
  kit: Equipacion;
  label?: string;
  /** Mismo nombre, misma piel y mismo pelo. */
  semilla?: string;
  /** Corriendo: zancada (0-1) e intensidad (0 trote, 1 sprint). Sin `carrera`, de pie. */
  carrera?: number;
  zancada?: number;
  /** Hacia dónde mira cuando corre: 1 derecha, -1 izquierda. */
  mira?: 1 | -1;
  portero?: boolean;
  elevada?: boolean;
};

function Figura({ prefijo, alto, ancho, kit, label, semilla = "", carrera, zancada = 0, mira = 1, portero, elevada }: FiguraRealistaProps) {
  const id = ids(prefijo);
  const corre = carrera !== undefined && carrera > 0;
  const e = corre ? esqueletoCarrera(zancada, carrera) : esqueletoParado();
  const { piel, pelo, peinado } = aspectoDe(semilla);
  const s = alto / 100;
  const B = ancho;
  const espejo = corre ? mira : 1;

  /* ---- Piernas ---- */
  const partesPierna = (p: Pierna) => {
    const bajo = mezcla(p.rodilla, p.tobillo, 0.3);
    const gemelo: P = corre ? gira(bajo, p.rodilla, 0) : bajo;
    /* El gemelo abulta hacia atrás: se desplaza el punto medio de la espinilla. */
    const dx = p.tobillo[0] - p.rodilla[0];
    const dy = p.tobillo[1] - p.rodilla[1];
    const l = Math.hypot(dx, dy) || 1;
    const atrasX = corre ? (dy / l) * -1.1 : 0;
    const atrasY = corre ? (-dx / l) * -1.1 : 0;
    const g: P = [gemelo[0] + atrasX, gemelo[1] + atrasY];
    const muslo = tubo([p.cadera, mezcla(p.cadera, p.rodilla, 0.5), p.rodilla], [10.8, 9.4, 6.8]);
    const espinilla = tubo([p.rodilla, g, mezcla(p.rodilla, p.tobillo, 0.72), p.tobillo], [6.6, 7.2, 4.6, 3.9]);
    const media = tubo([mezcla(p.rodilla, p.tobillo, 0.2), g, mezcla(p.rodilla, p.tobillo, 0.72), p.tobillo], [7.2, 7.6, 5.1, 4.4], true);
    const franja = banda(mezcla(p.rodilla, p.tobillo, 0.2), mezcla(p.rodilla, p.tobillo, 0.28), 7.3, 7.5);
    const pernera = banda(mezcla(p.cadera, p.rodilla, -0.12), mezcla(p.cadera, p.rodilla, 0.4), 10.4, 9.6);
    const talon: P = [p.tobillo[0] - (p.punta[0] - p.tobillo[0]) * 0.18, p.tobillo[1] + TOBILLO * 0.55 - (p.punta[1] - p.tobillo[1]) * 0.1];
    const bota = tubo([talon, mezcla(talon, p.punta, 0.5), p.punta], [4.6, 4.2, 2.6]);
    return { muslo, espinilla, media, franja, pernera, bota };
  };

  const [pA, pD] = e.piernas.map(partesPierna);

  /* ---- Brazos ---- */
  const partesBrazo = (b: Brazo) => {
    const brazo = tubo([b.hombro, mezcla(b.hombro, b.codo, 0.4), b.codo], [6.2, 5.9, 4.3]);
    const antebrazo = tubo([b.codo, mezcla(b.codo, b.muneca, 0.3), b.muneca], [4.3, 4.6, 3.1]);
    const largo = portero;
    const manga = largo
      ? tubo([b.hombro, b.codo, b.muneca], [7, 5, 4.2])
      : tubo([mezcla(b.hombro, b.codo, 0.46), mezcla(b.hombro, b.codo, -0.05)], [6.6, 7], true);
    const puno = largo ? null : banda(mezcla(b.hombro, b.codo, 0.38), mezcla(b.hombro, b.codo, 0.46), 6.8, 6.6);
    const dx = b.muneca[0] - b.codo[0];
    const dy = b.muneca[1] - b.codo[1];
    const l = Math.hypot(dx, dy) || 1;
    /* La mano: un poco más ancha que la muñeca y acabada en los dedos; el guante del portero, más grande. */
    const g = portero ? 1.45 : 1;
    const mano = tubo([b.muneca, [b.muneca[0] + (dx / l) * 2.2 * g, b.muneca[1] + (dy / l) * 2.2 * g], [b.muneca[0] + (dx / l) * 3.8 * g, b.muneca[1] + (dy / l) * 3.8 * g]], [3 * g, 3.4 * g, 2.6 * g]);
    return { brazo, antebrazo, manga, puno, mano };
  };

  const [bA, bD] = e.brazos.map(partesBrazo);

  /* ---- Tronco ---- */
  const T = (p: P): P => (corre ? gira([e.pelvis[0] + p[0], e.pelvis[1] + p[1]], e.pelvis, e.inclina) : [e.pelvis[0] + p[0], e.pelvis[1] + p[1]]);
  /* Medio contorno de la camiseta (lado derecho), de la cintura al cuello. */
  const ancho3q = corre ? 0.8 : 1;
  const plantilla: P[] = [
    [9, 0.6], [8.6, -5], [9.8, -14], [11.2, -21.4], [13, -25.6], [12.8, -28.8], [10.6, -30.8], [4.2, -32.6],
  ];
  const desplaza = corre ? 0.8 : 0;
  const camisetaPts: P[] = plantilla.map(([x, y]) => [x * ancho3q + desplaza, y]);
  const izqPts: P[] = [...plantilla].reverse().map(([x, y]) => [-x * ancho3q * (corre ? 0.9 : 1) + desplaza, y]);
  /* El cuello: la curva por delante entre los dos lados. */
  const cuelloFrente: P = [corre ? 1.6 : 0, -31.4];
  const contorno: P[] = [...camisetaPts, cuelloFrente, ...izqPts].map(T);
  const camiseta = cerrada(contorno);

  /* El pantalón: la cintura y las dos perneras se pintan como una sola pieza. */
  const cintura = banda(T([-9.2 * ancho3q + desplaza, -1.8]), T([9.2 * ancho3q + desplaza, -1.8]), 6.4);
  const pantalon = [cintura, pA.pernera, pD.pernera].join(" ");

  const cuello = tubo([T([corre ? 0.4 : 0, -30]), e.cuello], [5.4, 4.8]);

  /* ---- Cabeza ---- */
  const cx = e.cabeza[0];
  const cy = e.cabeza[1];
  /* Dentro de la cabeza se deshace el ancho del cuerpo: una cabeza ancha queda fatal. */
  const rx = 5.4;
  const ry = 6.9;
  const lado = corre ? 1.6 : 0; /* La cara se gira hacia donde corre. */
  const cara = `M ${f(cx - rx)} ${f(cy)} Q ${f(cx - rx * 1.04)} ${f(cy + ry * 0.78)} ${f(cx + lado * 0.6)} ${f(cy + ry + 0.1)} Q ${f(cx + rx * 1.04)} ${f(cy + ry * 0.78)} ${f(cx + rx)} ${f(cy)} A ${f(rx)} ${f(ry)} 0 0 0 ${f(cx - rx)} ${f(cy)} Z`;
  const cabezaGiro = corre ? e.inclina * 0.4 : 0;

  const peloD = (() => {
    const top = cy - ry - 0.6;
    switch (peinado) {
      case "rapado":
        return cerrada([[cx - rx * 1.0, cy - 0.6], [cx - rx * 0.85, cy - ry * 0.72], [cx - lado * 0.4, cy - ry - 0.2], [cx + rx * 0.85, cy - ry * 0.72], [cx + rx * 1.0, cy - 0.6], [cx + lado * 0.2, cy - ry * 0.5]]);
      case "rizo":
        return cerrada([[cx - rx * 1.1, cy - 0.2], [cx - rx * 1.2, cy - ry * 0.75], [cx - rx * 0.7, top - 1.4], [cx - lado * 0.5, top - 2], [cx + rx * 0.75, top - 1.2], [cx + rx * 1.18, cy - ry * 0.72], [cx + rx * 1.04, cy - 0.6], [cx + lado * 0.6, cy - ry * 0.6]]);
      case "tupe":
        return cerrada([[cx - rx * 1.04, cy - 0.4], [cx - rx * 1.0, cy - ry * 0.8], [cx - rx * 0.3, top - 0.8], [cx + rx * 0.5 + lado * 0.6, top - 2.4], [cx + rx * 1.16, cy - ry * 0.78], [cx + rx * 1.02, cy - 1.2], [cx + lado * 0.4, cy - ry * 0.62]]);
      case "largo":
        return cerrada([[cx - rx * 1.14, cy + 2.2], [cx - rx * 1.2, cy - ry * 0.7], [cx - rx * 0.4, top - 1], [cx + rx * 0.7, top - 0.6], [cx + rx * 1.18, cy - ry * 0.6], [cx + rx * 1.12, cy + 1.6], [cx + rx * 0.7, cy - ry * 0.3], [cx - lado * 0.4, cy - ry * 0.68]]);
      default:
        return cerrada([[cx - rx * 1.06, cy - 0.2], [cx - rx * 1.05, cy - ry * 0.78], [cx - rx * 0.2, top - 0.9], [cx + rx * 0.8, top - 0.4], [cx + rx * 1.1, cy - ry * 0.74], [cx + rx * 1.04, cy - 0.8], [cx + lado * 0.5, cy - ry * 0.6]]);
    }
  })();

  /* ---- Pliegues ---- */
  const pliegues = corre
    ? [
        `M ${f(T([7, -24])[0])} ${f(T([7, -24])[1])} Q ${f(T([2, -16])[0])} ${f(T([2, -16])[1])} ${f(T([-3, -7])[0])} ${f(T([-3, -7])[1])}`,
        `M ${f(T([-7, -22])[0])} ${f(T([-7, -22])[1])} Q ${f(T([-5, -14])[0])} ${f(T([-5, -14])[1])} ${f(T([-7, -4])[0])} ${f(T([-7, -4])[1])}`,
      ]
    : [
        `M ${f(T([10.4, -22])[0])} ${f(T([10.4, -22])[1])} Q ${f(T([7, -13])[0])} ${f(T([7, -13])[1])} ${f(T([3.2, -3.4])[0])} ${f(T([3.2, -3.4])[1])}`,
        `M ${f(T([-3, -2])[0])} ${f(T([-3, -2])[1])} Q ${f(T([0, -3.2])[0])} ${f(T([0, -3.2])[1])} ${f(T([3.6, -1.6])[0])} ${f(T([3.6, -1.6])[1])}`,
      ];
  const plieguePantalon = corre
    ? `M ${f(e.pelvis[0] - 1)} ${f(e.pelvis[1] + 1.4)} L ${f(e.pelvis[0] + 0.5)} ${f(e.pelvis[1] + 6)}`
    : `M 0 ${f(e.pelvis[1] + 1.6)} L 0.2 ${f(e.pelvis[1] + 7.2)}`;

  /* ---- Cuello de la camiseta (pico en el vivo del club) ---- */
  const pico = (() => {
    const a = T([corre ? -2.2 : -3.8, -32.2]);
    const b = T([corre ? 1.8 : 0, -28.4]);
    const c = T([corre ? 4.6 : 3.8, -32.2]);
    return `M ${f(a[0])} ${f(a[1])} Q ${f(b[0] - 0.4)} ${f(b[1] - 0.6)} ${f(b[0])} ${f(b[1])} Q ${f(b[0] + 0.4)} ${f(b[1] - 0.6)} ${f(c[0])} ${f(c[1])}`;
  })();

  /* ---- Dorsal en el pecho ---- */
  const pecho = T([corre ? 2.6 : 0, -14.6]);

  /* El filo oscuro de toda la silueta, de una vez. */
  const silueta = [pA.muslo, pA.espinilla, pA.bota, pD.muslo, pD.espinilla, pD.bota, bA.brazo, bA.antebrazo, bA.mano, bD.brazo, bD.antebrazo, bD.mano, camiseta, pantalon, cuello].join(" ");

  const sombraLejos = "rgba(8,14,30,.3)";

  const pintaPierna = (p: ReturnType<typeof partesPierna>, lejos: boolean) => (
    <g>
      <path d={`${p.muslo} ${p.espinilla}`} fill={piel} />
      <path d={`${p.muslo} ${p.espinilla}`} fill={`url(#${id.luz})`} />
      <path d={p.media} fill={kit.medias} />
      <path d={p.franja} fill={kit.vivo} />
      <path d={p.media} fill={`url(#${id.luz})`} />
      <path d={p.bota} fill={kit.bota} />
      <path d={p.bota} fill={`url(#${id.bota})`} />
      {lejos && <path d={[p.muslo, p.espinilla, p.bota].join(" ")} fill={sombraLejos} />}
    </g>
  );

  const pintaBrazo = (b: ReturnType<typeof partesBrazo>, lejos: boolean) => (
    <g>
      <path d={`${b.brazo} ${b.antebrazo} ${b.mano}`} fill={portero ? "#EEF2F6" : piel} />
      <path d={`${b.brazo} ${b.antebrazo}`} fill={piel} />
      <path d={`${b.brazo} ${b.antebrazo}`} fill={`url(#${id.luz})`} />
      {portero && <path d={b.mano} fill="none" stroke={kit.vivo} strokeOpacity={0.8} strokeWidth={0.6} />}
      <path d={b.manga} fill={kit.camiseta} />
      {b.puno && <path d={b.puno} fill={kit.vivo} />}
      <path d={b.manga} fill={`url(#${id.luz})`} />
      {lejos && <path d={`${b.brazo} ${b.antebrazo} ${b.manga}`} fill={sombraLejos} />}
    </g>
  );

  const levanta = elevada ? -9 : 0;

  return (
    <g transform={`translate(0 ${f(levanta * s)}) scale(${f(s * espejo)} ${f(s)})`}>
      <g transform={B !== 1 ? `scale(${f(B)} 1)` : undefined}>
        {/* EL FILO: la silueta entera, oscura, por debajo. Despega al jugador del césped. */}
        <path d={silueta} fill={kit.contorno} stroke={kit.contorno} strokeWidth={1.5} strokeLinejoin="round" strokeOpacity={0.85} />
        <ellipse cx={cx} cy={cy} rx={(rx + 0.75) / B} ry={ry + 0.75} fill={kit.contorno} fillOpacity={0.85} />

        {/* Lo de atrás. */}
        {pintaBrazo(bA, corre)}
        {pintaPierna(pA, corre)}
        {pintaPierna(pD, false)}

        {/* PANTALÓN */}
        <path d={pantalon} fill={kit.pantalon} />
        <path d={pantalon} fill={`url(#${id.luz})`} />
        <path d={pantalon} fill={`url(#${id.caida})`} />
        <path d={plieguePantalon} stroke="#0A1530" strokeOpacity={0.22} strokeWidth={0.6} fill="none" strokeLinecap="round" />

        {/* CUELLO Y CAMISETA */}
        <path d={cuello} fill={piel} />
        <path d={cuello} fill="rgba(26,14,6,.28)" />
        <path d={camiseta} fill={kit.camiseta} />
        <path d={camiseta} fill={`url(#${id.luz})`} />
        <path d={camiseta} fill={`url(#${id.caida})`} />
        {pliegues.map((p) => (
          <path key={p} d={p} stroke="#0A1530" strokeOpacity={0.12} strokeWidth={0.6} fill="none" strokeLinecap="round" />
        ))}
        <path d={camiseta} fill="none" stroke={`url(#${id.rim})`} strokeWidth={0.7} strokeOpacity={0.6} />
        <path d={pico} fill="none" stroke={kit.vivo} strokeWidth={1.3} strokeLinecap="round" strokeLinejoin="round" />

        {/* Lo de delante. */}
        {!corre && pintaBrazo(bA, false)}
        {pintaBrazo(bD, false)}

        {/* CABEZA */}
        <g transform={`rotate(${f(cabezaGiro)} ${f(cx)} ${f(cy)})${B !== 1 ? ` translate(${f(cx)} 0) scale(${f(1 / B)} 1) translate(${f(-cx)} 0)` : ""}`}>
          <ellipse cx={cx - rx + lado * 0.2} cy={cy + 0.6} rx={1.2} ry={1.8} fill={piel} />
          <ellipse cx={cx + rx + lado * 0.2} cy={cy + 0.6} rx={1.2} ry={1.8} fill={piel} />
          <path d={cara} fill={piel} />
          <path d={cara} fill={`url(#${id.cara})`} />
          {/* Cejas y la sombra de los ojos: sólo se ven de cerca. */}
          <path d={`M ${f(cx - 3.4 + lado)} ${f(cy - 0.9)} q 1.3 -0.7 2.5 -0.1 M ${f(cx + 0.9 + lado)} ${f(cy - 1)} q 1.3 -0.6 2.5 0.1`} stroke={pelo} strokeWidth={0.65} strokeLinecap="round" fill="none" opacity={0.85} />
          <ellipse cx={cx - 2.1 + lado} cy={cy + 0.6} rx={0.75} ry={0.45} fill="#1A0E06" opacity={0.5} />
          <ellipse cx={cx + 2.2 + lado} cy={cy + 0.6} rx={0.75} ry={0.45} fill="#1A0E06" opacity={0.5} />
          <path d={`M ${f(cx + lado * 1.1)} ${f(cy + 0.8)} q 0.7 1.8 -0.2 2.4`} stroke="#1A0E06" strokeOpacity={0.28} strokeWidth={0.5} fill="none" strokeLinecap="round" />
          <path d={`M ${f(cx - 1.4 + lado)} ${f(cy + 4.1)} q 1.4 0.5 2.8 0`} stroke="#1A0E06" strokeOpacity={0.3} strokeWidth={0.45} fill="none" strokeLinecap="round" />
          <path d={peloD} fill={pelo} />
          <path d={peloD} fill={`url(#${id.pelo})`} />
        </g>
      </g>

      {/* DORSAL: fuera del espejo para que no salga al revés. */}
      {label && (
        <text
          x={pecho[0] * B * espejo}
          y={pecho[1] + 3.4}
          transform={corre ? `scale(${espejo} 1)` : undefined}
          textAnchor="middle"
          fontFamily={FUENTE}
          fontWeight={700}
          fontSize={label.length > 2 ? 8.4 : 11}
          fill={kit.dorsal}
          style={{ pointerEvents: "none" }}
        >
          {label}
        </text>
      )}
    </g>
  );
}

/** La figura realista. Memo: con la cámara quieta y el jugador parado no se vuelve a dibujar. */
export const FiguraRealista = memo(Figura);
