/*
|--------------------------------------------------------------------------
| ¿PACIENCIA O RITMO? CON CUÁNTOS PASES SE LE HACE DAÑO (30/12/2026, idea de X)
|--------------------------------------------------------------------------
|
| Cómo juega · las posesiones de juego de sus adversarios en sus últimos
| partidos de Opta (lib/rivals/posesiones-sala.ts, sin balón parado), por el
| número de pases: 1-3 (incluye robar y rematar sin pasar), 4-7, 8-11 y
| 12 o más. Por tramo: posesiones por partido, % que acaba en remate y xG por
| cada 100 posesiones (xG de Opta del evento a evento, con el rechace junto).
| «Empiezan en su campo» = la posesión arranca con x < 50 (campo de quien
| ataca), es decir, lejos de la portería del rival.
|
| Cuentas puras, sin React.
*/

import { otroLado, posesionesJuego, X_MEDIO, type PartidoLado } from "@/lib/rivals/posesiones-sala";

export const TRAMOS_PASES = [
  { t: "1-3", corto: "1-3 pases", de: 0, a: 3 },
  { t: "4-7", corto: "4-7 pases", de: 4, a: 7 },
  { t: "8-11", corto: "8-11 pases", de: 8, a: 11 },
  { t: "12+", corto: "12 pases o más", de: 12, a: Infinity },
] as const;

/** Posesiones mínimas de un tramo para leerlo (por debajo, «pocas»). */
export const MIN_TRAMO = 15;

export type FiltroPaciencia = "todas" | "propio";

export type TramoPases = { posesiones: number; porPartido: number; remates: number; pctRemate: number; xg: number; xg100: number; goles: number };

export type PacienciaRitmo = { partidos: number; posesiones: number; pctRemate: number; xg100: number; tramos: TramoPases[] };

export function pacienciaRitmo(lista: PartidoLado[], filtro: FiltroPaciencia = "todas"): PacienciaRitmo | null {
  if (!lista.length) return null;
  const n = TRAMOS_PASES.map(() => ({ posesiones: 0, remates: 0, xg: 0, goles: 0 }));
  for (const { p, lado } of lista) {
    for (const x of posesionesJuego(p, otroLado(lado))) {
      if (filtro === "propio" && x.x0 >= X_MEDIO) continue;
      const b = TRAMOS_PASES.findIndex((t) => x.pases >= t.de && x.pases <= t.a);
      if (b < 0) continue;
      n[b].posesiones++;
      if (x.remates) n[b].remates++;
      n[b].xg += x.xg;
      if (x.gol) n[b].goles++;
    }
  }
  const total = n.reduce((s, t) => s + t.posesiones, 0);
  if (!total) return null;
  const k = lista.length;
  const tramos = n.map((t) => ({
    ...t,
    porPartido: t.posesiones / k,
    pctRemate: t.posesiones ? t.remates / t.posesiones : 0,
    xg100: t.posesiones ? (t.xg / t.posesiones) * 100 : 0,
  }));
  const rem = n.reduce((s, t) => s + t.remates, 0), xg = n.reduce((s, t) => s + t.xg, 0);
  return { partidos: k, posesiones: total, pctRemate: rem / total, xg100: (xg / total) * 100, tramos };
}

/** La frase de encima: qué tramo le hace más daño por posesión y cuánto más que la media. */
export function frasePaciencia(r: PacienciaRitmo, nombre: string): string {
  const conMuestra = r.tramos.map((t, i) => ({ t, i })).filter(({ t }) => t.posesiones >= MIN_TRAMO);
  if (!conMuestra.length) return `A ${nombre} le llegan ${Math.round(r.posesiones / r.partidos)} posesiones por partido`;
  const mejor = conMuestra.reduce((m, c) => (c.t.xg100 > m.t.xg100 ? c : m));
  const veces = r.xg100 > 0 ? mejor.t.xg100 / r.xg100 : 0;
  const tr = TRAMOS_PASES[mejor.i];
  const estilo = mejor.i === 0 ? "Ritmo" : mejor.i >= 2 ? "Paciencia" : "Ni prisa ni pausa";
  return `${estilo}: con ${tr.corto}, ${mejor.t.xg100.toLocaleString("es-ES", { maximumFractionDigits: 1 })} xG por 100 posesiones${veces >= 1.15 ? ` (×${veces.toLocaleString("es-ES", { maximumFractionDigits: 1 })} su media)` : ""}`;
}
