/**
 * APUNTAR QUE UN INFORME HA SALIDO (29/11/2026).
 *
 * Lo llama `lib/informes/trabajo-envios.ts` cuando el envío que lanzó el
 * analista termina bien (o su mensaje de WhatsApp queda listo). Guarda qué
 * informe era (ABP o partido, previa o post) y la hora en `informes:enviados`,
 * que es lo que mira «Mis tareas» para marcar sola la tarea de enviarlo.
 *
 * Con la misma sesión que mandar el correo. Escritura atómica (`cambiaDoc`):
 * dos envíos a la vez no se pisan.
 */

import { NextRequest, NextResponse } from "next/server";

import { cambiaDoc } from "@/lib/docStore";
import { COOKIE_ADMIN, esAdmin } from "@/lib/admin/sesion";
import { CLAVE_ENVIOS, KIND_ENVIOS, anadeEnvio, leeRastro } from "@/lib/informes/envios";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  /* 29/11/2026 (revisión): sólo el administrador; sus tareas son las que se marcan solas con esto. */
  if (!esAdmin(request.cookies.get(COOKIE_ADMIN)?.value)) return NextResponse.json({ ok: true, apuntado: false });

  const rastro = leeRastro(await request.json().catch(() => null));

  if (!rastro) return NextResponse.json({ ok: false, error: "Falta qué informe era." }, { status: 400 });

  try {
    await cambiaDoc(CLAVE_ENVIOS, KIND_ENVIOS, (actual) => anadeEnvio(actual, { ...rastro, cuando: new Date().toISOString() }));

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[informe] apuntar envío", error);

    return NextResponse.json({ ok: false, error: "No se ha podido apuntar el envío." }, { status: 500 });
  }
}
