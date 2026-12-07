/**
 * ¿QUÉ PROVEEDOR TIENE YA NUESTRO ÚLTIMO PARTIDO? (07/12/2026)
 *
 * El analista: «si tengo un proveedor de datos tiro con él e indico que
 * pendiente del otro (en el caso de hoy pendiente de Wyscout), pero ya tengo
 * lo de Opta para poder alimentar muchas cosas». Y «esto en todas partes, por
 * ejemplo también en la ficha individual del jugador».
 *
 * Una sola respuesta para toda la app, que da `/api/fuentes-al-dia`:
 *
 *   - el último partido jugado del Castilla: el directo de Opta
 *     (`opta:directo:archivo`) lo tiene en cuanto acaba;
 *   - Wyscout: su último partido del Castilla en `public/data/analisis.json`
 *     (se baja los martes);
 *   - Opta de la temporada (`opta:partidos`, `opta:castilla`…, de los que beben
 *     Data análisis y la ficha): lo trae si se bajó después del partido. El
 *     vigía lo pide la mañana siguiente (scripts/opta-directo-vigia.cjs).
 *
 * `<PendienteFuente>` (components/ui/PendienteFuente.tsx) lo dice en cada
 * pantalla con la misma frase.
 */

export type FuenteDatos = "wyscout" | "opta";

export type PartidoAlDia = {
  fecha: string;
  jornada: number | null;
  rival: string;
  /** «Real Madrid II 0-0 Real Jaén», local primero. */
  marcador: string;
};

export type FuentesAlDia = {
  ultimo: PartidoAlDia | null;
  /** Último partido del Castilla que tiene cada fuente ("2026-11-29"). */
  hasta: Record<FuenteDatos, string | null>;
  /** Las fuentes a las que aún les falta `ultimo`. */
  pendientes: FuenteDatos[];
};

export const NOMBRE_FUENTE_DATOS: Record<FuenteDatos, string> = { wyscout: "Wyscout", opta: "Opta" };

const fechaCorta = (f: string) => {
  const [, m, d] = f.slice(0, 10).split("-");
  return d && m ? `${Number(d)}/${Number(m)}` : f;
};

/** «J15 · Real Jaén (6/12)». */
export function nombrePartido(p: PartidoAlDia) {
  return `${p.jornada ? `J${p.jornada} · ` : ""}${p.rival} (${fechaCorta(p.fecha)})`;
}

/**
 * La frase de lo que falta: «Pendiente del análisis de Wyscout: J15 · Real
 * Jaén (6/12). Lo de Opta ya lo incluye.» Vacía si no falta nada.
 */
export function textoPendiente(f: FuentesAlDia | null, solo?: FuenteDatos): string {
  if (!f?.ultimo) return "";
  const faltan = f.pendientes.filter((x) => !solo || x === solo);
  if (!faltan.length) return "";
  const tienen = (["opta", "wyscout"] as FuenteDatos[]).filter((x) => !f.pendientes.includes(x));
  const nombres = faltan.map((x) => NOMBRE_FUENTE_DATOS[x]).join(" y ");
  return `Pendiente del análisis de ${nombres}: ${nombrePartido(f.ultimo)}.${
    tienen.length ? ` Lo de ${tienen.map((x) => NOMBRE_FUENTE_DATOS[x]).join(" y ")} ya lo incluye.` : ""
  }`;
}
