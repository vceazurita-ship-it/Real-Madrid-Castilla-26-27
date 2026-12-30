/*
|--------------------------------------------------------------------------
| ¿HASTA DÓNDE TE DEJA LLEGAR? (30/12/2026, idea de X)
|--------------------------------------------------------------------------
|
| Cómo juega · la escalera de las posesiones de juego de sus adversarios que
| EMPIEZAN EN SU CAMPO (x < 50 de quien ataca; sin balón parado) en sus
| últimos partidos de Opta (lib/rivals/posesiones-sala.ts):
|
|   empiezan en su campo → pasan medio campo (x ≥ 50) → entran en el último
|   tercio (x ≥ 66,7) → llegan al área (toque dentro o pase completado que
|   acaba dentro; un remate desde fuera también cuenta como llegada) → rematan.
|
| De cada escalón, el % que sube al siguiente. El que más corta es el paso con
| el % más bajo; el que más cede, el más alto.
|
| Por escalón, los carriles vistos DESDE ÉL, que defiende (la derecha del que
| ataca es su izquierda):
| - por dónde se frenan: las que llegan a ese escalón y no suben, por el
|   carril de su punto más adelantado;
| - por dónde pasan: las que suben, por el carril del primer punto pasada la
|   raya siguiente (en el remate, el carril de entrada al área).
|
| Cuentas puras, sin React.
*/

import { carrilDe, otroLado, posesionesJuego, X_MEDIO, X_TERCIO, type Carril, type PartidoLado, type Posesion, type Punto } from "@/lib/rivals/posesiones-sala";

/** Los carriles desde quien defiende: 0 su izquierda, 1 centro, 2 su derecha. */
export const CARRILES_DEFIENDE = ["su izquierda", "el centro", "su derecha"] as const;
/** La derecha del que ataca (carril 0 de Opta) es la izquierda del que defiende: el mismo índice. */
const carrilDefiende = (pt: Punto): Carril => carrilDe(pt.y);

export const ESCALONES = [
  { k: "inicio", t: "Empiezan en su campo" },
  { k: "medio", t: "Pasan medio campo" },
  { k: "tercio", t: "Último tercio" },
  { k: "area", t: "Llegan al área" },
  { k: "remate", t: "Rematan" },
] as const;

export type Escalon = {
  k: (typeof ESCALONES)[number]["k"];
  t: string;
  n: number;
  porPartido: number;
  /** % del escalón anterior que llega a éste (null en el primero). */
  paso: number | null;
  /** De las que se quedan en este escalón (no suben), por carril. */
  frenan: [number, number, number];
  /** De las que suben al siguiente, por carril de paso. */
  pasan: [number, number, number];
};

export type HastaDonde = { partidos: number; escalones: Escalon[]; iCorta: number; iCede: number };

const nivel = (x: Posesion) => (x.remates ? 4 : x.entraArea ? 3 : x.maxX >= X_TERCIO ? 2 : x.maxX >= X_MEDIO ? 1 : 0);

/** El punto más adelantado de la posesión. */
const masLejos = (x: Posesion): Punto => x.puntos.reduce((m, pt) => (pt.x > m.x ? pt : m), x.puntos[0] ?? { x: x.x0, y: x.y0 });

/** Por dónde sube del escalón i al i+1. */
function pasoDe(x: Posesion, i: number): Punto | null {
  if (i === 0) return x.cruzaMedio;
  if (i === 1) return x.cruzaTercio ?? x.puntos.find((pt) => pt.x >= X_TERCIO) ?? null;
  if (i === 2) return x.entraArea;
  return x.entraArea ?? masLejos(x);
}

export function hastaDonde(lista: PartidoLado[]): HastaDonde | null {
  if (!lista.length) return null;
  const n = [0, 0, 0, 0, 0];
  const frenan = ESCALONES.map(() => [0, 0, 0] as [number, number, number]);
  const pasan = ESCALONES.map(() => [0, 0, 0] as [number, number, number]);
  for (const { p, lado } of lista) {
    for (const x of posesionesJuego(p, otroLado(lado))) {
      if (x.x0 >= X_MEDIO || !x.puntos.length) continue;
      const lv = nivel(x);
      for (let i = 0; i <= lv; i++) n[i]++;
      if (lv < 4) frenan[lv][carrilDefiende(masLejos(x))]++;
      for (let i = 0; i < lv; i++) {
        const pt = pasoDe(x, i);
        if (pt) pasan[i][carrilDefiende(pt)]++;
      }
    }
  }
  if (!n[0]) return null;
  const k = lista.length;
  const escalones: Escalon[] = ESCALONES.map((e, i) => ({ k: e.k, t: e.t, n: n[i], porPartido: n[i] / k, paso: i === 0 ? null : n[i - 1] ? n[i] / n[i - 1] : 0, frenan: frenan[i], pasan: pasan[i] }));
  let iCorta = 1, iCede = 1;
  for (let i = 2; i < escalones.length; i++) {
    if ((escalones[i].paso ?? 1) < (escalones[iCorta].paso ?? 1)) iCorta = i;
    if ((escalones[i].paso ?? 0) > (escalones[iCede].paso ?? 0)) iCede = i;
  }
  return { partidos: k, escalones, iCorta, iCede };
}
