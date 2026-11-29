/**
 * ¿QUIÉN RINDE MÁS PARA SU PUESTO SEGÚN OPTA? (29/11/2026)
 *
 * Petición del analista: el gemelo del bloque de Wyscout del Dashboard
 * Plantilla («añade otro bloque para Opta en lugar de para Wyscout»). La misma
 * cuenta que `construyeJugadores` (lib/plantilla/dashboard.ts) hace con
 * Wyscout, con los datos de Opta:
 *
 * - **La muestra**: todos los jugadores de la categoría en `opta:jugadores`
 *   (los dos grupos de Primera RFEF, temporada en curso) con 90′ o más, del
 *   mismo puesto. Si de ese puesto hay menos de 3, todos los de campo (como
 *   `comparablesDe`); un portero sin otros porteros no se mide.
 * - **El puesto**: el que da Opta (el que más ha jugado, `gameDetailedPosition`)
 *   agrupado en los mismos seis de la ficha (`puestoOpta`). Cada fuente
 *   clasifica igual a todos, a él incluido.
 * - **Las métricas**: las de su puesto en la ficha de Opta
 *   (`metricasDelPuesto` de lib/opta-ficha.ts), que es el equivalente de
 *   `metricasDe` de Wyscout: todas las de campo para los de campo y las de
 *   portería y juego con el pie para el portero. Por 90′ salvo los
 *   porcentajes, y un porcentaje con menos de 15 intentos detrás no cuenta
 *   (la misma regla de `volumenDelPorcentaje` con Wyscout).
 * - **El índice**: la media de sus percentiles, redondeada. 50 es la mitad.
 *
 * Aquí no hay datos de Opta (el repo es público): se leen en vivo.
 */

import { CASTILLA_OPTA, aObjetos, num, percentil, type TablaOpta } from "@/lib/opta";
import { casaOpta, metricasDelPuesto, puestoOpta, valorFicha, type FilaOpta, type MetricaFicha, type PuestoOpta } from "@/lib/opta-ficha";

/** Los mismos 90′ que el bloque de Wyscout (`MINUTOS_MINIMOS`). */
export const MINUTOS_RENDIMIENTO_OPTA = 90;
/** Un porcentaje con menos intentos que esto no se juzga. */
const INTENTOS_MINIMOS = 15;

export type IndiceOpta =
  | {
      estado: "ok";
      indice: number;
      puesto: PuestoOpta;
      minutos: number;
      /** Con cuántos se ha comparado. */
      contra: number;
      /** Contra los de su puesto o, si eran menos de 3, contra todos los de campo. */
      contraQuien: "puesto" | "campo";
      /** Cuántas métricas entran en la media. */
      metricas: number;
      jugadorOpta: string;
    }
  | { estado: "pocos-minutos"; minutos: number; jugadorOpta: string };

/** ¿Hay base para juzgar esta métrica en esta fila? Sólo cuenta en los porcentajes. */
export function hayBaseOpta(m: MetricaFicha, f: FilaOpta): boolean {
  if (m.modo !== "pct") return true;
  if (m.base) return (num(f[m.base]) ?? 0) >= INTENTOS_MINIMOS;
  if (m.intentos) return (m.intentos(f) ?? 0) >= INTENTOS_MINIMOS;
  return true;
}

/**
 * El índice de cada jugador de la lista. Los que Opta no tiene en el Castilla
 * no salen en el mapa (así el bloque sólo nombra a quien sí tiene dato).
 */
export function indicesOpta(
  tabla: TablaOpta | null | undefined,
  jugadores: { id: string; nombre: string; apodo?: string }[],
): Map<string, IndiceOpta> {
  const sale = new Map<string, IndiceOpta>();
  const filas = aObjetos(tabla) as FilaOpta[];
  if (!filas.length) return sale;

  const nuestros = filas.filter((f) => f.teamId === CASTILLA_OPTA);
  const universo = filas.filter((f) => (num(f.Min) ?? 0) >= MINUTOS_RENDIMIENTO_OPTA);
  const usadas = new Set<FilaOpta>();

  for (const j of jugadores) {
    const yo = casaOpta(j.nombre, j.apodo, nuestros.filter((f) => !usadas.has(f)));
    if (!yo) continue;
    usadas.add(yo);

    const minutos = num(yo.Min) ?? 0;
    const jugadorOpta = String(yo.jugador ?? "");
    if (minutos < MINUTOS_RENDIMIENTO_OPTA) {
      sale.set(j.id, { estado: "pocos-minutos", minutos, jugadorOpta });
      continue;
    }

    const puesto = puestoOpta(yo.puesto);
    if (!puesto) continue;

    let lista = universo.filter((f) => puestoOpta(f.puesto) === puesto);
    let contraQuien: "puesto" | "campo" = "puesto";
    if (lista.length < 3) {
      if (puesto === "POR") continue;
      lista = universo.filter((f) => {
        const p = puestoOpta(f.puesto);
        return p !== null && p !== "POR";
      });
      contraQuien = "campo";
      if (lista.length < 3) continue;
    }

    const percentiles: number[] = [];
    for (const m of metricasDelPuesto(puesto)) {
      if (!hayBaseOpta(m, yo)) continue;
      const valor = valorFicha(m, yo);
      if (valor == null) continue;
      const muestra = lista.map((f) => valorFicha(m, f)).filter((v): v is number => v != null && Number.isFinite(v));
      if (muestra.length < 2) continue;
      const p = percentil(valor, muestra, !m.mejorAlto);
      if (p != null) percentiles.push(p);
    }
    if (!percentiles.length) continue;

    sale.set(j.id, {
      estado: "ok",
      indice: Math.round(percentiles.reduce((a, b) => a + b, 0) / percentiles.length),
      puesto,
      minutos,
      contra: lista.length,
      contraQuien,
      metricas: percentiles.length,
      jugadorOpta,
    });
  }

  return sale;
}
