/**
 * LO EDITADO A MANO DE LOS VÍDEOS POR CLIPS (29/11/2026) · sólo administrador.
 *
 *   GET  ?seccion=rival|castilla            el documento de esa sección
 *   POST { seccion, clave, cortes?, pedir?, youtube? }
 *        - cortes: la lista del editor (orden, segundos, quitados, añadidos y
 *          la marca del jugador) de ESE vídeo; las demás entradas no se tocan.
 *        - pedir: «Volver a montar»: apunta `pedidoEn` y deja el encargo
 *          `clips-video` al vigía del ordenador del club.
 *        - youtube: la subida que acaba de hacer el navegador (enlace y lista).
 *
 * Documentos `opta:clips-jugador-edicion` y `opta:clips-castilla-edicion`
 * (lib/clips-edicion.ts), vetados en /api/docs. La escritura es condicional
 * (cambiaDoc): dos pestañas abiertas no se pisan entradas distintas.
 */

import { NextRequest, NextResponse } from "next/server";

import { COOKIE_ADMIN, esAdmin } from "@/lib/admin/sesion";
import { cambiaDoc, readDoc } from "@/lib/docStore";
import { CLAVE_EDICION, normalizaDocEdicion, normalizaEdicion, type DocEdicionClips, type SeccionClips } from "@/lib/clips-edicion";
import { pideEncargo } from "@/lib/mantenimientoServidor";

export const dynamic = "force-dynamic";

const mal = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });
const esSeccion = (v: unknown): v is SeccionClips => v === "rival" || v === "castilla";

export async function GET(request: NextRequest) {
  if (!esAdmin(request.cookies.get(COOKIE_ADMIN)?.value)) return mal("Entra como administrador.", 401);
  const seccion = request.nextUrl.searchParams.get("seccion");
  if (!esSeccion(seccion)) return mal("¿Qué sección?");
  try {
    const leido = await readDoc(CLAVE_EDICION[seccion]);
    return NextResponse.json({ ok: true, doc: normalizaDocEdicion(leido.data, seccion) });
  } catch (error) {
    console.error("[opta] clips-edicion leer", error);
    return mal("No se ha podido leer lo editado.", 503);
  }
}

export async function POST(request: NextRequest) {
  if (!esAdmin(request.cookies.get(COOKIE_ADMIN)?.value)) return mal("Entra como administrador.", 401);
  const cuerpo = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!cuerpo) return mal("La petición no trae datos.");
  const { seccion } = cuerpo;
  const clave = String(cuerpo.clave ?? "").trim();
  if (!esSeccion(seccion)) return mal("¿Qué sección?");
  if (!clave || clave.length > 120) return mal("¿Qué vídeo?");
  if (Array.isArray(cuerpo.cortes) && cuerpo.cortes.length > 200) return mal("Demasiados clips.");

  const ahora = new Date().toISOString();
  try {
    const doc = await cambiaDoc<DocEdicionClips>(CLAVE_EDICION[seccion], "opta", (crudo) => {
      const actual = normalizaDocEdicion(crudo, seccion);
      const previa = actual.jugadores[clave];
      const nueva = normalizaEdicion(
        {
          ...previa,
          ...(Array.isArray(cuerpo.cortes) ? { cortes: cuerpo.cortes, actualizado: ahora } : {}),
          ...(cuerpo.pedir === true ? { pedidoEn: ahora } : {}),
          ...(cuerpo.youtube && typeof cuerpo.youtube === "object" ? { youtube: { ...(cuerpo.youtube as object), en: ahora } } : {}),
        },
        seccion,
      );
      return { jugadores: { ...actual.jugadores, ...(nueva ? { [clave]: nueva } : {}) } };
    });

    /* El encargo, después de dejar apuntado qué hay que montar. */
    if (cuerpo.pedir === true) await pideEncargo("clips-video", "victor-cea");

    return NextResponse.json({ ok: true, edicion: doc.jugadores[clave] ?? null });
  } catch (error) {
    console.error("[opta] clips-edicion guardar", error);
    return mal("No se ha podido guardar lo editado.", 503);
  }
}
