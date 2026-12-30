import { exigeSesion } from "@/lib/acceso/guardia";
import { NextRequest, NextResponse } from "next/server";
import { readDoc, writeDoc } from "@/lib/docStore";
import { COOKIE_ADMIN, esAdmin } from "@/lib/admin/sesion";

/** Clave: letras, números, guiones y dos puntos. Evita accesos arbitrarios. */
const KEY_PATTERN = /^[a-z0-9][a-z0-9:_-]{2,120}$/i;

/**
 * Las claves `secreto:` no se sirven por aquí. Nunca.
 *
 * Esta ruta entrega cualquier documento a quien sepa su clave, sin más: es lo
 * que hace que las pizarras y el calendario funcionen sin una tabla por
 * pantalla. Pero en `app_documents` vive también el token de refresco de la
 * cuenta de YouTube (`secreto:youtube`), y ése no puede llegar al navegador ni
 * por descuido ni adivinando la clave. Quien lo necesita lo lee en el
 * servidor, con `readDoc` directamente.
 */
const PREFIJO_VETADO = /^secreto:/i;

/**
 * Claves que NO se leen por aquí.
 *
 * La quiniela lleva dentro los pronósticos de todos, y antes del viernes eso
 * es privado: cada uno ve el suyo y cuántos lleva puestos el resto. Esa criba
 * la hace `/api/quiniela/leer`, que mira quién pregunta y si la jornada está
 * cerrada. Servir el documento entero por esta puerta dejaba esa criba en
 * papel mojado: bastaba con pedir `?key=quiniela` —sin entrar siquiera— para
 * tener la apuesta de los diez el martes.
 */
/* El laboratorio de ABP es del administrador: se lee y se escribe sólo por /api/abp-lab (20/10/2026). */
/* 24/11/2026: el vídeo de los jugadores rivales, sólo por /api/opta/clips-jugador (administrador). */
/* 29/11/2026: y lo editado a mano de esos vídeos, sólo por /api/opta/clips-edicion. */
const CLAVES_VETADAS = new Set([
  "quiniela",
  "abp-laboratorio",
  "abp-externos",
  "opta:clips-jugador",
  "opta:clips-castilla",
  "opta:clips-jugador-edicion",
  "opta:clips-castilla-edicion",
  /* 11/12/2026: las listas de Hudl montadas y su edición, como las de Opta (sólo admin, por /api/opta/clips-jugador?hudl=1 y /api/opta/clips-edicion). */
  "hudl:clips-montaje",
  "hudl:clips-edicion",
  /* 04/12/2026: los avisos del «Volver a montar», por /api/opta/clips-edicion?avisos=1. */
  "opta:clips-avisos",
  /* 25/12/2026: qué correos automáticos salen; sólo el administrador, por /api/correos. */
  "ajustes:correos",
]);

/**
 * Y la caché del servidor tampoco se toca desde fuera.
 *
 * `cache:apps-script:<accion>` son las copias que `lib/appsScript.ts` guarda
 * de las lecturas de la hoja y sirve durante horas a todo el mundo. Escribir
 * ahí desde el navegador es poder inventarse la plantilla, el seguimiento o
 * las alertas para todos; leerlo de aquí no hace daño, pero tampoco lo
 * necesita nadie.
 */
const PREFIJO_CACHE = /^cache:/i;

/* 24/12/2026: el creador de tareas con Opus es sólo del administrador; se lee y se escribe sólo por /api/laboratorio/tareas-ia. */
const PREFIJO_TAREAS_IA = /^tareas-ia:/i;

/* 26/12/2026: el radar semanal de novedades es sólo del administrador; se lee y se escribe sólo por /api/radar. */
const PREFIJO_RADAR = /^radar:/i;

const vetada = (key: string) =>
  PREFIJO_VETADO.test(key) ||
  PREFIJO_TAREAS_IA.test(key) ||
  PREFIJO_RADAR.test(key) ||
  PREFIJO_CACHE.test(key) ||
  CLAVES_VETADAS.has(key.trim().toLowerCase());

/**
 * Claves que se leen por aquí pero **no se escriben** por aquí.
 *
 * La quiniela tiene su propia puerta (`/api/quiniela/guardar`), que mira quién
 * ha entrado y si la jornada ya se cerró el viernes. Si esta ruta siguiera
 * aceptando el documento entero, ese cierre sería decorativo, y una pestaña
 * vieja —o una copia de antes de la actualización guardada en el navegador—
 * podría pisar las apuestas de todos con lo que tenía al cargar.
 */
/* `hudl:clips-rival` (17/11/2026) lo escribe sólo scripts/hudl-clips-rival.mjs. */
/*
| El primer equipo en la sala de partido (27/11/2026, el analista: «que la
| opción del primer equipo sólo la vea yo»): opta:rm y sus partidos, sólo con
| la sesión de administrador. Se escriben desde el script, no desde aquí.
*/
/* 29/11/2026: también opta:elite (Como, PSG y Arsenal), «sólo para mi usuario». */
/* 30/12/2026: también decisiones-video:* (Decisiones con balón en vídeo, sección sólo admin; lo escribe scripts/decisiones-video.mjs). */
const DEL_ADMIN = /^(opta:(rm|elite)(:|$)|decisiones-video:)/i;

/* `informes:enviados` (29/11/2026) lo escribe sólo /api/informe/enviado, al salir un informe. */
const SOLO_LECTURA = new Set(["quiniela", "apuestas-staff", "hudl:clips-rival", "informes:enviados"]);

export async function GET(request: NextRequest) {
  const sinPermiso = await exigeSesion(request);
  if (sinPermiso) return sinPermiso;

  const key = request.nextUrl.searchParams.get("key") ?? "";

  if (!KEY_PATTERN.test(key) || vetada(key)) {
    return NextResponse.json(
      { success: false, error: "Clave no válida." },
      { status: 400 }
    );
  }

  if (DEL_ADMIN.test(key) && !esAdmin(request.cookies.get(COOKIE_ADMIN)?.value)) {
    return NextResponse.json({ success: false, error: "Sólo para el administrador." }, { status: 403 });
  }

  try {
    const result = await readDoc(key);

    return NextResponse.json({
      success: true,
      data: result.data,
      updatedAt: result.updatedAt,
      missingTable: result.missingTable ?? false,
    });
  } catch (error) {
    console.error("[docs] GET", error);

    return NextResponse.json(
      { success: false, error: "No se pudo leer el documento." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const sinPermiso = await exigeSesion(request);
  if (sinPermiso) return sinPermiso;

  try {
    const body = await request.json();

    const key = String(body?.key ?? "");
    const kind = String(body?.kind ?? "generic");

    if (!KEY_PATTERN.test(key) || vetada(key)) {
      return NextResponse.json(
        { success: false, error: "Clave no válida." },
        { status: 400 }
      );
    }

    /* 03/12/2026: lo de Condicional (GPS por momentos) sólo lo escribe su script, con la clave de servicio.
       24/12/2026: lo mismo la jugada leída del vídeo (scripts/vision3d.mjs). */
    if (SOLO_LECTURA.has(key) || DEL_ADMIN.test(key) || /^(condicional|vision3d):/i.test(key)) {
      return NextResponse.json(
        { success: false, error: "Este documento se guarda desde su pantalla." },
        { status: 403 }
      );
    }

    if (body?.data === undefined) {
      return NextResponse.json(
        { success: false, error: "Falta el contenido del documento." },
        { status: 400 }
      );
    }

    /*
    | `basadaEn` es la versión sobre la que se editó.
    |
    | Con ella, si otro ha guardado en medio no se escribe encima: se contesta
    | 409 con lo que hay ahora, y la pantalla decide. Sin ella se escribe como
    | siempre —lo mandan los guardados de despedida del navegador, que no
    | pueden preguntar nada—, así que quien la manda gana seguridad y quien no,
    | se comporta como antes.
    */
    const basadaEn =
      body?.basadaEn === undefined ? undefined : (body.basadaEn as string | null);

    const result = await writeDoc(key, kind, body.data, basadaEn);

    if (result.conflicto) {
      return NextResponse.json(
        {
          success: false,
          conflicto: true,
          error: "Alguien ha guardado este documento mientras lo editabas.",
          updatedAt: result.conflicto.updatedAt,
          data: result.conflicto.actual,
        },
        { status: 409 },
      );
    }

    return NextResponse.json({
      success: true,
      updatedAt: result.updatedAt,
      missingTable: result.missingTable ?? false,
    });
  } catch (error) {
    console.error("[docs] POST", error);

    return NextResponse.json(
      { success: false, error: "No se pudo guardar el documento." },
      { status: 500 }
    );
  }
}
