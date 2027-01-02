/**
 * SU PIERNA MALA (02/01/2027, cola de ideas de X, id 2131412002589282592-1).
 *
 * Dos fuentes, las dos ya en la app:
 * - Wyscout: la columna «pie» del informe de jugador (`FilaJugador.pie`,
 *   «derecho», «izquierdo», «ambidiestro»); si el jugador no tiene fila, la
 *   columna PIE DOMINANTE de su hoja de Plantillas rivales (ya viene en `JugadorDuelo.pie`).
 * - Opta: sus remates de la temporada (`opta:remates`, parte del cuerpo),
 *   SIN cabeza, sin «otra parte» y sin penaltis: cuántos con la izquierda y
 *   cuántos con la derecha.
 *
 * La consigna sale del pie de Wyscout («zurdo → llévalo a su derecha»). Si
 * los remates dicen lo contrario con muestra (≥ MIN_REMATES_PIE y ≥ 60 % con
 * la otra), no se da consigna: se avisa de que las dos fuentes no casan.
 * Funciones puras: ni una cifra de Opta aquí (el repositorio es público).
 */
import { casaNombre } from "@/lib/data-analisis/once";
import type { Remate } from "@/lib/opta-eventos";

export type Pie = "Z" | "D" | "ambas";

/** Remates con el pie para leer el reparto (por debajo, «pocos remates»). */
export const MIN_REMATES_PIE = 6;
/** Parte de los remates con una pierna para decir que es la suya. */
export const CORTE_PIE = 0.6;

/** «izquierdo», «Zurdo», «left» → Z; «derecho», «Diestro», «right» → D; «ambidiestro», «both», «ambos» → ambas. */
export function pieDe(texto: string | null | undefined): Pie | null {
  const t = String(texto ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
  if (!t) return null;
  if (/amb|both|las dos/.test(t)) return "ambas";
  if (/izq|zurd|left|^i$|^z$/.test(t)) return "Z";
  if (/der|diestr|right|^d$/.test(t)) return "D";
  return null;
}

export const NOMBRE_PIE: Record<Pie, string> = { Z: "Zurdo", D: "Diestro", ambas: "Ambas piernas" };
export const LETRA_PIE: Record<Pie, string> = { Z: "Z", D: "D", ambas: "Z/D" };

/** La pierna natural de un hueco de banda (laterales, centrales, extremos); null si es del centro. */
export function ladoDelHueco(hueco: string | undefined): "D" | "Z" | null {
  if (!hueco) return null;
  if (!/^(lat|cen|ban)-[di]$/.test(hueco)) return null;
  return hueco.endsWith("-d") ? "D" : "Z";
}

/** A pie natural (diestro en la derecha) o cambiado (zurdo en la derecha); null si no aplica. */
export function encajeEnBanda(pie: Pie | null, hueco: string | undefined): "natural" | "cambiado" | null {
  const lado = ladoDelHueco(hueco);
  if (!pie || pie === "ambas" || !lado) return null;
  return pie === lado ? "natural" : "cambiado";
}

export type RematesPie = { izq: number; der: number; total: number; nombreOpta: string };

const esPenalti = (r: Remate) => r.situacion === "Penalty" || r.tipo === "PenaltyGoal";

/** Sus remates con el pie de la temporada (sin cabeza ni penaltis), casando el nombre con los rematadores de su equipo. */
export function rematesConElPie(remates: Remate[], teamId: string, nombres: string[]): RematesPie | null {
  const suyos = remates.filter((r) => r.teamId === teamId && !esPenalti(r));
  if (!suyos.length) return null;
  const candidatos = [...new Map(suyos.map((r) => [r.tiradorId || r.tirador, { id: r.tiradorId, nombre: r.tirador }])).values()];
  let casado: { id: string; nombre: string } | null = null;
  for (const n of nombres.filter(Boolean)) {
    casado = casaNombre(n, candidatos, (c) => c.nombre);
    if (casado) break;
  }
  if (!casado) return null;
  const mios = suyos.filter((r) => (casado!.id ? r.tiradorId === casado!.id : r.tirador === casado!.nombre));
  const izq = mios.filter((r) => r.cuerpo === "Left Foot").length;
  const der = mios.filter((r) => r.cuerpo === "Right Foot").length;
  return { izq, der, total: izq + der, nombreOpta: casado.nombre };
}

export type Consigna =
  | { tipo: "consigna"; texto: string; tendencia: boolean }
  | { tipo: "aviso"; texto: string }
  | { tipo: "nada"; texto: string };

/** «Llévalo a su derecha/izquierda», o el aviso si Wyscout y los remates no casan. */
export function consignaPierna(pie: Pie | null, r: RematesPie | null): Consigna {
  const conMuestra = r != null && r.total >= MIN_REMATES_PIE;
  const porRemates: Pie | null = conMuestra ? (r!.izq / r!.total >= CORTE_PIE ? "Z" : r!.der / r!.total >= CORTE_PIE ? "D" : "ambas") : null;
  if (pie && pie !== "ambas" && porRemates && porRemates !== "ambas" && porRemates !== pie) {
    const otra = porRemates === "Z" ? "la izquierda" : "la derecha";
    return { tipo: "aviso", texto: `Wyscout lo da ${pie === "Z" ? "zurdo" : "diestro"}, pero remata más con ${otra} (${porRemates === "Z" ? r!.izq : r!.der} de ${r!.total}): sin consigna, míralo en vídeo` };
  }
  if (pie === "Z") return { tipo: "consigna", texto: "Llévalo a su derecha", tendencia: !conMuestra };
  if (pie === "D") return { tipo: "consigna", texto: "Llévalo a su izquierda", tendencia: !conMuestra };
  if (pie === "ambas") return { tipo: "nada", texto: "Usa las dos: sin pierna mala clara en Wyscout" };
  if (porRemates === "Z") return { tipo: "consigna", texto: "Llévalo a su derecha (por sus remates)", tendencia: false };
  if (porRemates === "D") return { tipo: "consigna", texto: "Llévalo a su izquierda (por sus remates)", tendencia: false };
  return { tipo: "nada", texto: "Sin pie en Wyscout ni remates bastantes para decirlo" };
}
