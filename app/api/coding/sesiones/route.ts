import { exigeSesion } from "@/lib/acceso/guardia";
import { NextRequest, NextResponse } from "next/server";

import { listDocs, readDoc } from "@/lib/docStore";
import {
  apodoSinSiglas,
  CLAVE_CONFIG_CODING,
  normalizaConfig,
  SUJETO_VIDEO_COMPLETO,
  type ClipCoding,
  type SesionCoding,
} from "@/lib/coding/modelo";
import { quienDelClip, type QuienDelClip } from "@/lib/coding/jugador-de-video";
import { esDelEquipo } from "@/lib/hudl-clips";
import { idVigente } from "@/lib/fichajes";
import { normalizePlayerName } from "@/lib/playerImages";

/**
 * Todo lo codificado, visto desde fuera del coding.
 *
 * La ficha de un jugador —la nuestra y la de un rival— quiere enseñar sus
 * cortes, y esos cortes están repartidos por una sesión distinta en cada
 * partido. Esta ruta recorre las sesiones guardadas y devuelve:
 *
 * - sin `jugador`: la lista de sesiones, para saber qué hay codificado;
 * - con `jugador`: **sus** clips de todas las sesiones, ya con el partido al
 *   que pertenece cada uno, que es lo que pinta la biblioteca de la ficha.
 *   Con `nombre` (uno o varios), el cruce es por nombre: ver `esDelJugador`.
 *   Desde el 25/12/2026 entran también los «Vídeo completo» cuyo fichero
 *   nombra al jugador («HUESCA - SERGI ENRICH - 03 - …», lo que baja Hudl).
 * - con `porJugador=1` (25/12/2026, Clips del rival): los cortes de jugador
 *   de las sesiones de rival —de un `equipo` o de todos—, cada uno con
 *   `quien` (de quién es, también los vídeos enteros por su fichero) y el
 *   nombre de su categoría. Es la mesa por jugador de /laboratorio/jugadores-rival.
 *
 * No duplica nada: la fuente sigue siendo el documento de cada sesión.
 */

export const runtime = "nodejs";

type Resumen = {
  clave: string;
  ambito: string;
  refId: string;
  titulo: string;
  clips: number;
  actualizadoEn: string | null;
};

export type ClipConPartido = ClipCoding & {
  sesion: string;
  sesionTitulo: string;
  ambito: string;
  refId: string;
  /** El vídeo del que sale: sin esto no se puede cortar desde la ficha. */
  fuente: SesionCoding["fuente"];
  /** Cómo abrir el coding justo en este clip. */
  enlace: string;
  /** De quién es (con `porJugador`): el jugador elegido o el que nombra su fichero. */
  quien?: QuienDelClip;
  /** El nombre de su categoría (con `porJugador`). */
  categoria?: string;
};

/** ¿Es la sesión de este rival? «SD Huesca», «Huesca» y «HUESCA» son el mismo. */
function esDelRival(sesion: SesionCoding, equipo: string) {
  if (!equipo) return true;

  return (
    apodoSinSiglas(sesion.titulo) === apodoSinSiglas(equipo) ||
    apodoSinSiglas(sesion.refId) === apodoSinSiglas(equipo) ||
    esDelEquipo({ rival: sesion.titulo }, equipo)
  );
}

/*
| ¿Es de este jugador el clip?
|
| Era `clip.jugadorId === jugador`, y los JUG-XX de la hoja se han renumerado:
| un clip guardado con el JUG-13 de Thiago salía hoy en la ficha de Diego
| Lacosta, que es quien tiene ahora ese número. El clip copia el nombre al
| crearse (`jugadorNombre`), y el nombre es lo que se mueve con la persona.
|
| - Si la ficha manda sus nombres (`nombre`, puede venir varias veces: el de
|   la pantalla, el completo de la hoja y el apodo) y el clip tiene nombre,
|   manda el nombre: igual → suyo; distinto → de otro, aunque el ID coincida.
|   Un nombre que sólo coincide en parte («Thiago» dentro de «Thiago
|   Pitarch») vale si además el ID cuadra.
| - Sin nombres (o clip sin nombre), el ID, traducido en los dos lados con
|   `idVigente` (JUG-54 → JUG-51).
*/
function esDelJugador(
  clip: ClipCoding,
  jugador: string,
  nombres: string[],
  rival = "",
): boolean {
  /* Un vídeo entero de Hudl «RIVAL - JUGADOR - nn - …» de este rival: por su fichero. */
  if (clip.jugadorId === SUJETO_VIDEO_COMPLETO.id) {
    const leido = nombres.length ? quienDelClip(clip, rival || undefined) : null;

    if (!leido?.deFichero || !rival) return false;

    const suyo = normalizePlayerName(leido.nombre);
    const fichas = suyo.split(" ").filter((pieza) => pieza.length > 1);

    return (
      fichas.length > 0 &&
      nombres.some((nombre) => fichas.every((pieza) => nombre.split(" ").includes(pieza)))
    );
  }

  if (clip.sujeto === "colectivo") return false;

  const mismoId = idVigente(clip.jugadorId) === idVigente(jugador);
  const suyo = normalizePlayerName(clip.jugadorNombre ?? "");

  if (nombres.length === 0 || !suyo) return mismoId;

  if (nombres.includes(suyo)) return true;

  const fichas = suyo.split(" ");
  const enParte = nombres.some((nombre) => {
    const piezas = nombre.split(" ");

    return (
      fichas.every((pieza) => piezas.includes(pieza)) ||
      piezas.every((pieza) => fichas.includes(pieza))
    );
  });

  return enParte && mismoId;
}

export async function GET(request: NextRequest) {
  const sinPermiso = await exigeSesion(request);
  if (sinPermiso) return sinPermiso;

  const jugador = request.nextUrl.searchParams.get("jugador");
  const ambito = request.nextUrl.searchParams.get("ambito");
  const porJugador = request.nextUrl.searchParams.get("porJugador") === "1";
  const equipo = (request.nextUrl.searchParams.get("equipo") ?? "").trim();
  const nombres = [
    ...new Set(
      request.nextUrl.searchParams
        .getAll("nombre")
        .map(normalizePlayerName)
        .filter(Boolean),
    ),
  ];

  try {
    const documentos = await listDocs<SesionCoding>(
      ambito ? `coding:${ambito}:` : "coding:",
    );

    /* La configuración vive con el mismo prefijo y no es una sesión. */
    const sesiones = documentos.filter(
      (documento) =>
        documento.key !== "coding:config" &&
        Array.isArray(documento.data?.clips),
    );

    if (porJugador) {
      const config = normalizaConfig((await readDoc(CLAVE_CONFIG_CODING).catch(() => null))?.data);
      const nombreCategoria = new Map(config.categorias.map((uno) => [uno.id, uno.nombre]));
      const clips: ClipConPartido[] = [];

      for (const documento of sesiones) {
        const sesion = documento.data;

        if (sesion.ambito !== "rival" || !esDelRival(sesion, equipo)) continue;

        for (const clip of sesion.clips) {
          const quien = quienDelClip(clip, sesion.titulo);

          if (!quien) continue;

          const parametros = new URLSearchParams({ ambito: "rival", equipo: sesion.titulo, clip: clip.id });
          const suyo =
            (clip.video
              ? (sesion.videos ?? []).find((video) => video.nombre === clip.video)
              : (sesion.videos ?? [])[0]) ??
            sesion.fuente ??
            null;

          clips.push({
            ...clip,
            fuente: suyo,
            sesion: documento.key,
            sesionTitulo: sesion.titulo,
            ambito: sesion.ambito,
            refId: sesion.refId,
            enlace: `/coding?${parametros.toString()}`,
            quien,
            ...(nombreCategoria.get(clip.categoriaId) ? { categoria: nombreCategoria.get(clip.categoriaId) } : {}),
          });
        }
      }

      return NextResponse.json({ ok: true, clips });
    }

    if (!jugador) {
      const resumen: Resumen[] = sesiones.map((documento) => ({
        clave: documento.key,
        ambito: documento.data.ambito,
        refId: documento.data.refId,
        titulo: documento.data.titulo,
        clips: documento.data.clips.length,
        actualizadoEn: documento.updatedAt,
      }));

      return NextResponse.json({ ok: true, sesiones: resumen });
    }

    const clips: ClipConPartido[] = [];

    for (const documento of sesiones) {
      const sesion = documento.data;

      for (const clip of sesion.clips) {
        if (!esDelJugador(clip, jugador, nombres, sesion.ambito === "rival" ? sesion.titulo : "")) continue;

        const parametros = new URLSearchParams({ ambito: sesion.ambito });

        if (sesion.ambito === "rival") parametros.set("equipo", sesion.titulo);
        else parametros.set("partido", sesion.refId);

        /* Y el corte, para que el coding se abra en él y no al principio
           del partido (19/10/2026). */
        parametros.set("clip", clip.id);

        /*
        | El vídeo DEL CLIP, no el de la sesión.
        |
        | Una sesión puede tener varias cámaras o las dos partes en ficheros
        | distintos, y los minutos de un corte sólo significan algo dentro del
        | suyo: con la fuente de la sesión, la biblioteca del jugador cortaba
        | el minuto 12 de la segunda parte sobre la primera.
        */
        const suyo =
          (clip.video
            ? (sesion.videos ?? []).find((video) => video.nombre === clip.video)
            : (sesion.videos ?? [])[0]) ??
          sesion.fuente ??
          null;

        clips.push({
          ...clip,
          fuente: suyo,
          sesion: documento.key,
          sesionTitulo: sesion.titulo,
          ambito: sesion.ambito,
          refId: sesion.refId,
          enlace: `/coding?${parametros.toString()}`,
        });
      }
    }

    clips.sort((a, b) => (a.creadoEn < b.creadoEn ? 1 : -1));

    return NextResponse.json({ ok: true, clips });
  } catch (error) {
    console.error("[coding/sesiones]", error);

    return NextResponse.json(
      { ok: false, error: "No se han podido leer las sesiones de coding." },
      { status: 500 },
    );
  }
}
