/**
 * DE QUIÉN ES UN VÍDEO ENTERO DEL CODING (25/12/2026).
 *
 * Los clips de Hudl de un jugador rival llegan al coding con el nombre que les
 * pone la descarga (`nombreDelClip` de lib/hudl-clips.ts):
 *
 *     «HUESCA - SERGI ENRICH - 03 - S. Enrich - Duelos aéreos.mp4»
 *      rival    jugador        nº   clip de Hudl (nombre corto - acciones)
 *
 * Al abrirlos, el coding les pone un corte «Vídeo completo», que no es de
 * nadie, y así no llegaban ni a la ficha del jugador ni a Clips del rival (los
 * tres jueces, 24/12/2026: «Coding tiene seis cortes de Sergi Enrich y Clips del
 * rival dice que no hay vídeos»). Aquí se lee el nombre del fichero para saber
 * de quién es y qué enseña, sin tocar lo guardado.
 *
 * No importa nada de React ni del servidor: lo usan la ruta de sesiones, el
 * coding (al abrir vídeos) y Clips del rival.
 */

import { esDelEquipo, leeTituloLista, listasDelJugador } from "@/lib/hudl-clips";
import { nombreVideo } from "@/lib/coding/nombres";
import { SUJETO_VIDEO_COMPLETO, type ClipCoding, type JugadorCoding } from "@/lib/coding/modelo";

export type VideoDeJugador = {
  /** «HUESCA», como lo escribió el analista en Hudl. */
  rival: string;
  /** «SERGI ENRICH». */
  nombre?: string;
  dorsal?: string;
  /** El número del clip dentro de la lista (01, 02…). */
  numero?: number;
  /** «Duelos aéreos, Ocasiones de gol»: lo que Wyscout dice que enseña. */
  accion?: string;
};

/**
 * «RIVAL - JUGADOR - nn - X. Apellido - acciones» → sus partes, o null si el
 * nombre no es de ese tipo. También vale «RIVAL - JUGADOR» a secas (un vídeo
 * suelto de Hudl).
 */
export function leeVideoDeJugador(fichero: string | undefined | null): VideoDeJugador | null {
  if (!fichero) return null;

  const partes = nombreVideo(String(fichero)).split(/\s+[-–]\s+/);

  if (partes.length < 2) return null;

  const cabeza = leeTituloLista(`${partes[0]} - ${partes[1]}`);

  if (!cabeza || (!cabeza.nombre && !cabeza.dorsal)) return null;

  const resto = partes.slice(2);
  const numero = resto.length && /^\d{1,3}$/.test(resto[0]) ? Number(resto.shift()) : undefined;

  /* Detrás del número va el título del clip de Hudl: «S. Enrich - Duelos aéreos». */
  const accion = (resto.length > 1 ? resto.slice(1) : resto).join(" - ").trim();

  return {
    ...cabeza,
    ...(numero !== undefined ? { numero } : {}),
    ...(accion ? { accion } : {}),
  };
}

/** Las acciones de un clip de Hudl, una a una: «Duelos aéreos, Tiro de cabeza» → dos. */
export function accionesDe(accion: string | undefined) {
  return String(accion ?? "")
    .split(/\s*,\s*/)
    .map((uno) => uno.trim())
    .filter((uno) => uno.length > 1);
}

export type QuienDelClip = {
  nombre: string;
  dorsal?: number;
  /** Sale del nombre del fichero (un «Vídeo completo»), no de una tecla pulsada. */
  deFichero: boolean;
  accion?: string;
};

/**
 * De quién es un corte: el jugador que se eligió al marcarlo o, si es un
 * «Vídeo completo», el que dice el nombre de su fichero. Los comportamientos
 * colectivos no son de nadie.
 */
export function quienDelClip(clip: Pick<ClipCoding, "sujeto" | "jugadorId" | "jugadorNombre" | "jugadorDorsal" | "video">, rival?: string): QuienDelClip | null {
  if (clip.jugadorId === SUJETO_VIDEO_COMPLETO.id) {
    const leido = leeVideoDeJugador(clip.video);

    if (!leido) return null;
    if (rival && !esDelEquipo(leido, rival)) return null;

    const nombre = leido.nombre ?? `Dorsal ${leido.dorsal}`;

    return {
      nombre,
      ...(leido.dorsal ? { dorsal: Number(leido.dorsal) } : {}),
      deFichero: true,
      ...(leido.accion ? { accion: leido.accion } : {}),
    };
  }

  if (clip.sujeto === "colectivo" || !clip.jugadorNombre) return null;

  return {
    nombre: clip.jugadorNombre,
    ...(typeof clip.jugadorDorsal === "number" ? { dorsal: clip.jugadorDorsal } : {}),
    deFichero: false,
  };
}

/**
 * El jugador de la plantilla al que corresponde un nombre leído («SERGI
 * ENRICH», «23», «Dorsal 7»), con las mismas reglas que las listas de Hudl:
 * por nombre o apellido y, si casa a varios, decide el dorsal. Si no casa con
 * nadie o casa con más de uno, null.
 */
export function jugadorDePlantilla<T extends Pick<JugadorCoding, "nombre" | "dorsal">>(
  leido: { nombre?: string; dorsal?: string | number },
  plantilla: T[],
): T | null {
  const nombre = leido.nombre && !/^dorsal \d+$/i.test(leido.nombre) ? leido.nombre : undefined;
  const dorsal = leido.dorsal !== undefined ? String(leido.dorsal) : undefined;

  if (!nombre && !dorsal) return null;

  const fichas = plantilla.map((uno) => ({ nombres: [uno.nombre], dorsal: uno.dorsal ?? null }));

  const casan = plantilla.filter(
    (uno) =>
      listasDelJugador([{ nombre, dorsal }], { nombres: [uno.nombre], dorsal: uno.dorsal ?? null }, fichas).length > 0,
  );

  return casan.length === 1 ? casan[0] : null;
}
