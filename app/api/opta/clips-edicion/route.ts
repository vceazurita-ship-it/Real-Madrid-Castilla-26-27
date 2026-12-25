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
 *        - nombre, detalle: quién es (sólo para el aviso del pedido).
 *   GET  ?avisos=1                          `opta:clips-avisos` (lib/clips-avisos.ts)
 *
 * 04/12/2026: con `pedir` queda el vídeo PENDIENTE en `opta:clips-avisos` y
 * sale un correo al analista; al acabar, scripts/clips-montaje.mjs lo pasa a
 * montado o fallo y manda el suyo.
 *
 * Documentos `opta:clips-jugador-edicion` y `opta:clips-castilla-edicion`
 * (lib/clips-edicion.ts), vetados en /api/docs. La escritura es condicional
 * (cambiaDoc): dos pestañas abiertas no se pisan entradas distintas.
 */

import { after, NextRequest, NextResponse } from "next/server";

import { COOKIE_ADMIN, esAdmin } from "@/lib/admin/sesion";
import { cambiaDoc, readDoc } from "@/lib/docStore";
import {
  avisoPedido,
  CLAVE_CLIPS_AVISOS,
  correoPedido,
  htmlCorreo,
  normalizaDocAvisos,
  PARA_CLIPS_POR_DEFECTO,
  ponAvisos,
  type AvisoClip,
  type DocClipsAvisos,
} from "@/lib/clips-avisos";
import { CLAVE_EDICION, normalizaDocEdicion, normalizaEdicion, type DocEdicionClips, type SeccionClips } from "@/lib/clips-edicion";
import { envia } from "@/lib/correo/gmail";
import { correoPermitido, frasePara } from "@/lib/correos-permitidos";
import { pideEncargo } from "@/lib/mantenimientoServidor";

export const dynamic = "force-dynamic";

const SITIO = () => (process.env.SITIO_PUBLICO || process.env.RENDER_EXTERNAL_URL || "https://rmcf-castilla.onrender.com").replace(/\/$/, "");

/**
 * «Volver a montar» pulsado (04/12/2026): queda PENDIENTE en `opta:clips-avisos`
 * (el aviso de la app) y sale un correo al analista. Lo que falle se apunta en
 * el registro y en el propio documento; el pedido ya está hecho.
 */
async function avisaPedido(aviso: AvisoClip) {
  /* Primero el aviso de la app: no depende de que salga el correo. */
  try {
    await cambiaDoc<DocClipsAvisos>(CLAVE_CLIPS_AVISOS, "opta", (crudo) => ponAvisos(normalizaDocAvisos(crudo), [aviso]));
  } catch (error) {
    console.error("[opta] clips-avisos guardar", error);
  }
  const correo = correoPedido(aviso, SITIO());
  let resultado: DocClipsAvisos["correo"];
  try {
    /* 25/12/2026: sólo con «Clips: volver a montar» encendido en Ajustes → Correos automáticos. */
    if (!(await correoPermitido("clips"))) {
      resultado = { en: new Date().toISOString(), ok: false, texto: `no ha salido «${correo.asunto}»: ${frasePara("clips")}`.slice(0, 300) };
    } else {
      const para = (process.env.AVISO_CLIPS_PARA || PARA_CLIPS_POR_DEFECTO).trim();
      await envia({ para: [para], asunto: correo.asunto, texto: correo.texto, html: htmlCorreo(correo.texto) });
      resultado = { en: new Date().toISOString(), ok: true, texto: correo.asunto };
    }
  } catch (error) {
    console.error("[opta] clips-edicion correo", error);
    resultado = { en: new Date().toISOString(), ok: false, texto: `no ha salido «${correo.asunto}»: ${error instanceof Error ? error.message : String(error)}`.slice(0, 300) };
  }
  try {
    await cambiaDoc<DocClipsAvisos>(CLAVE_CLIPS_AVISOS, "opta", (crudo) => ({ ...normalizaDocAvisos(crudo), correo: resultado }));
  } catch (error) {
    console.error("[opta] clips-avisos correo apuntado", error);
  }
}

const mal = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });
const esSeccion = (v: unknown): v is SeccionClips => v === "rival" || v === "castilla" || v === "hudl";

export async function GET(request: NextRequest) {
  if (!esAdmin(request.cookies.get(COOKIE_ADMIN)?.value)) return mal("Entra como administrador.", 401);
  /* 04/12/2026: los avisos de montaje (documento pequeño) para AvisoEncargos. */
  if (request.nextUrl.searchParams.get("avisos") === "1") {
    try {
      return NextResponse.json({ ok: true, avisos: normalizaDocAvisos((await readDoc(CLAVE_CLIPS_AVISOS)).data) });
    } catch (error) {
      console.error("[opta] clips-avisos leer", error);
      return mal("No se han podido leer los avisos.", 503);
    }
  }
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
    if (cuerpo.pedir === true) {
      await pideEncargo("clips-video", "victor-cea");

      /* 04/12/2026: el aviso (lib/clips-avisos.ts), después de contestar; si falla, no rompe el pedido. */
      const pedidoEn = doc.jugadores[clave]?.pedidoEn;
      if (pedidoEn) after(() => avisaPedido(avisoPedido(seccion, clave, pedidoEn, cuerpo.nombre, cuerpo.detalle)));
    }

    return NextResponse.json({ ok: true, edicion: doc.jugadores[clave] ?? null });
  } catch (error) {
    console.error("[opta] clips-edicion guardar", error);
    return mal("No se ha podido guardar lo editado.", 503);
  }
}
