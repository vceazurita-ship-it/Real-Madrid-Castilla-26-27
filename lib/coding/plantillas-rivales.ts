/**
 * LAS PLANTILLAS DE SCOUTING, PARA EL CODING Y CLIPS DEL RIVAL (25/12/2026).
 *
 * Antes vivía dentro de app/coding/page.tsx; ahora la comparte Clips del rival
 * (/laboratorio/jugadores-rival), que pinta una tarjeta por jugador del rival
 * con lo que hay de él en Hudl y en el coding. Lee las filas de
 * `/api/rivals?action=rivalesPlantillas`.
 */

import type { JugadorCoding } from "@/lib/coding/modelo";

export type PlantillaRival = {
  equipo: string;
  jugadores: JugadorCoding[];
};

/**
 * Las plantillas del scouting, con foto.
 *
 * `buildRivalSquads` ya agrupa por equipo para la pizarra, pero se queda con
 * dorsal, nombre y posición: aquí hace falta además el recorte de la cara, que
 * es lo que lleva la carátula del vídeo del jugador.
 */
export function leePlantillasRivales(filas: unknown): PlantillaRival[] {
  if (!Array.isArray(filas)) return [];

  const equipos = new Map<string, JugadorCoding[]>();

  for (const cruda of filas) {
    if (!cruda || typeof cruda !== "object") continue;

    const fila = cruda as Record<string, unknown>;

    const equipo = String(fila.NOMBRE_EQUIPO ?? "").trim();

    if (!equipo) continue;

    const nombre =
      String(fila["NOMBRE DEPORTIVO"] ?? "").trim() ||
      String(fila.JUGADOR ?? "").trim();

    if (!nombre) continue;

    const dorsal = Number.parseInt(String(fila.DORSAL ?? ""), 10);

    const jugador: JugadorCoding = {
      id: String(fila.ID_JUGADOR ?? "").trim() || `${equipo}-${nombre}`,
      nombre,
      dorsal: Number.isFinite(dorsal) ? dorsal : undefined,
      foto: String(fila.FOTO ?? "").trim() || undefined,
      posicion:
        String(fila["POSICIÓN"] ?? "").trim() ||
        String(fila["2º POSICIÓN"] ?? "").trim() ||
        undefined,
    };

    const actual = equipos.get(equipo);

    if (actual) actual.push(jugador);
    else equipos.set(equipo, [jugador]);
  }

  return [...equipos.entries()]
    .map(([equipo, jugadores]) => ({
      equipo,
      jugadores: jugadores.sort(
        (a, b) => (a.dorsal ?? 99) - (b.dorsal ?? 99),
      ),
    }))
    .sort((a, b) => a.equipo.localeCompare(b.equipo, "es"));
}

