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
import { puedeMandar } from "@/lib/correo/peticionInforme";
import { CLAVE_ENVIOS, KIND_ENVIOS, anadeEnvio, leeRastro } from "@/lib/informes/envios";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!puedeMandar(request)) return NextResponse.json({ ok: false, error: "Sin sesión del cuerpo técnico." }, { status: 401 });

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
