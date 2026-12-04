/**
 * EL PUESTO DE VERDAD DE CADA JUGADOR RIVAL (04/12/2026)
 *
 * El analista: «en ocasiones interpretas a laterales como extremos y a
 * centrales como laterales, y así las conclusiones no son correctas» (Jaén:
 * Serrano y Sanhaji salían de extremos y son sus laterales; Moyano, Pérez Cea,
 * Pol y Mauro salían de laterales y son centrales).
 *
 * El directo de Opta sólo dice Goalkeeper / Defender / Midfielder / Forward:
 * con una línea de tres, el central de un lado parecía lateral por su y media,
 * y el carrilero («Midfielder» en ese once) parecía extremo. `opta:jugadores`
 * (la temporada) trae el puesto DETALLADO de cada uno («Left Back», «Right
 * Centre Back», «Defensive Midfielder»…): ése manda. La y media del partido
 * sólo decide el lado cuando el puesto no lo dice, y sólo se adivina por la y
 * media si el jugador no tiene puesto de temporada.
 *
 * Funciones puras.
 */

export type Clase = "portero" | "central" | "lateral" | "mediocentro" | "mediapunta" | "extremo" | "delantero";
export type LadoPuesto = "derecha" | "izquierda" | null;
export type Puesto = { clase: Clase; lado: LadoPuesto; texto: string };

/** «Left Back» → lateral izquierdo; «Right Centre Back» → central; «Defensive Midfielder» → mediocentro… */
export function puestoDetallado(texto: string | null | undefined): Puesto | null {
  const t = String(texto ?? "").trim();
  if (!t || t === "null") return null;
  const lado: LadoPuesto = /^Left\b/.test(t) ? "izquierda" : /^Right\b/.test(t) ? "derecha" : null;
  if (/Goalkeeper/.test(t)) return { clase: "portero", lado: null, texto: t };
  if (/Centre Back|Central Defender|^Defender$/.test(t)) return { clase: "central", lado, texto: t };
  if (/Back$|Wing Back/.test(t)) return { clase: "lateral", lado, texto: t };
  if (/Defensive Midfielder|^Central Midfielder$|^Midfielder$/.test(t)) return { clase: "mediocentro", lado, texto: t };
  if (/Centre Attacking Midfielder|^Attacking Midfielder$/.test(t)) return { clase: "mediapunta", lado: null, texto: t };
  if (/Winger|Attacking Midfielder|Left Midfielder|Right Midfielder/.test(t)) return { clase: "extremo", lado, texto: t };
  if (/Forward|Striker/.test(t)) return { clase: "delantero", lado: null, texto: t };
  return null;
}

/** De las filas de `opta:jugadores` (playerId, puesto): playerId → puesto detallado. */
export function puestosDeTemporada(filas: { playerId?: unknown; puesto?: unknown }[]): Map<string, Puesto> {
  const m = new Map<string, Puesto>();
  for (const f of filas) {
    const p = puestoDetallado(f.puesto as string);
    if (p && f.playerId) m.set(String(f.playerId), p);
  }
  return m;
}
