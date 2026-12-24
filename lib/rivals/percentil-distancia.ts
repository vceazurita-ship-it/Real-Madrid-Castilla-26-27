/**
 * PERCENTIL Y DISTANCIA REAL (Cómo juega, 24/12/2026, idea de X).
 *
 * El percentil sólo dice el puesto: con 20 equipos muy juntos, un P90 puede
 * ser casi la media. Aquí van las dos cosas de las mismas 12 cifras: el
 * percentil en su grupo y a cuántas desviaciones típicas está de la media.
 *
 * Las dos lecturas van orientadas: más percentil y más distancia es siempre
 * mejor (en PPDA y en lo que concede, donde menos es mejor, se da la vuelta).
 * Función pura sobre `opta:equipos`, con el valor de `valorEquipo` y el
 * `percentil` de Opta: las mismas cifras que el resto de «Datos del rival».
 */

import { percentil, type MetricaOpta } from "@/lib/opta";
import { valorEquipo, type Fila } from "@/lib/opta-analisis";

export type FaseRueda = "balon" | "ataque" | "duelos" | "defensa";

/** Percentil extremo: de aquí arriba o de aquí abajo. */
export const P_ALTO = 80;
export const P_BAJO = 20;
/** Por debajo de esta distancia (en desviaciones típicas), casi la media. */
export const DISTANCIA_PEQUENA = 0.5;
/** Equipos con dato que necesita el grupo para comparar. */
export const MIN_EQUIPOS_RUEDA = 8;

type MetricaRueda = {
  a: string;
  fase: FaseRueda;
  nombre: string;
  /** El nombre en líneas cortas, para fuera de la rueda. */
  corto: string[];
  menosEsMejor?: boolean;
  dec: number;
  pct?: boolean;
};

/** Las 12, en el orden de la rueda (en el sentido del reloj) y de las barras. */
const METRICAS_RUEDA: MetricaRueda[] = [
  { a: "Pass%", fase: "balon", nombre: "Acierto en el pase", corto: ["Acierto", "en el pase"], dec: 1, pct: true },
  { a: "ProgPass", fase: "balon", nombre: "Pases progresivos", corto: ["Pases", "progresivos"], dec: 1 },
  { a: "SeqEndInA3", fase: "balon", nombre: "Llegadas al último tercio", corto: ["Llega al", "último tercio"], dec: 1 },
  { a: "TouchOpBox", fase: "ataque", nombre: "Toques en el área rival", corto: ["Toques en", "área rival"], dec: 1 },
  { a: "ShtIncBl", fase: "ataque", nombre: "Remates", corto: ["Remates"], dec: 1 },
  { a: "ExpG", fase: "ataque", nombre: "xG a favor", corto: ["xG", "a favor"], dec: 2 },
  { a: "Duel%", fase: "duelos", nombre: "Duelos ganados", corto: ["Duelos", "ganados"], dec: 1, pct: true },
  { a: "Aerial%", fase: "duelos", nombre: "Duelos aéreos ganados", corto: ["Duelos", "aéreos"], dec: 1, pct: true },
  { a: "PPDA", fase: "duelos", nombre: "Presión (PPDA)", corto: ["Presión", "(PPDA)"], menosEsMejor: true, dec: 1 },
  { a: "ExpGAg", fase: "defensa", nombre: "xG en contra", corto: ["xG", "en contra"], menosEsMejor: true, dec: 2 },
  { a: "ShotsAg", fase: "defensa", nombre: "Remates en contra", corto: ["Remates", "en contra"], menosEsMejor: true, dec: 1 },
  { a: "TouchOpBox|OPP", fase: "defensa", nombre: "Toques que concede en su área", corto: ["Toques en", "su área"], menosEsMejor: true, dec: 1 },
];

export type PorcionRueda = MetricaRueda & {
  valor: number;
  media: number;
  percentil: number;
  /** Desviaciones típicas hasta la media del grupo; + es mejor que la media. */
  distancia: number;
  /** Percentil extremo con una distancia pequeña: el puesto engaña. */
  engana: boolean;
};

/** Las porciones con dato de `equipo` contra `grupo` (que lo incluye); null si no hay con qué comparar. */
export function percentilYDistancia(equipo: Fila, grupo: Fila[], catalogo?: Map<string, MetricaOpta>): PorcionRueda[] | null {
  const porciones = METRICAS_RUEDA.flatMap((m): PorcionRueda[] => {
    const valor = valorEquipo(equipo, m.a, "partido", catalogo);
    const xs = grupo.map((f) => valorEquipo(f, m.a, "partido", catalogo)).filter((x): x is number => x != null && Number.isFinite(x));
    if (valor == null || xs.length < MIN_EQUIPOS_RUEDA) return [];
    const media = xs.reduce((s, x) => s + x, 0) / xs.length;
    /* El grupo entero es la población, no una muestra: se divide entre n. */
    const desviacion = Math.sqrt(xs.reduce((s, x) => s + (x - media) ** 2, 0) / xs.length);
    const p = percentil(valor, xs, m.menosEsMejor);
    if (p == null || !(desviacion > 0)) return [];
    const distancia = ((valor - media) / desviacion) * (m.menosEsMejor ? -1 : 1);
    return [{ ...m, valor, media, percentil: p, distancia, engana: (p >= P_ALTO || p <= P_BAJO) && Math.abs(distancia) < DISTANCIA_PEQUENA }];
  });
  return porciones.length ? porciones : null;
}
