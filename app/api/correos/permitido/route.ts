/**
 * ¿SALE ESTE CORREO AUTOMÁTICO? · para quien no puede leer la base (25/12/2026).
 *
 *   GET ?tipo=alertas-tareas  → { permitido: boolean }
 *
 * Lo pregunta el Apps Script de las tareas con alerta
 * (scripts/apps-script/alertas.gs), que vive en Google y no entra en la
 * plataforma: por eso va sin sesión (lib/acceso/rutas.ts). No cuenta nada
 * más que ese sí o no del tipo pedido; un tipo desconocido es siempre no.
 * Si la base no contesta, 503 (no «no»): el Apps Script lo toma como «no se
 * sabe» y reintenta en la siguiente pasada sin saltarse el envío.
 */

import { NextRequest, NextResponse } from "next/server";

import { CLAVES_CORREOS } from "@/lib/correos-automaticos";
import { correoPermitidoOIncierto } from "@/lib/correos-permitidos";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const tipo = String(request.nextUrl.searchParams.get("tipo") ?? "").trim();
  const cabeceras = { "Cache-Control": "no-store" };

  if (!CLAVES_CORREOS.has(tipo)) return NextResponse.json({ permitido: false }, { headers: cabeceras });

  const permitido = await correoPermitidoOIncierto(tipo);

  if (permitido === null) {
    return NextResponse.json({ error: "no se ha podido leer Ajustes" }, { status: 503, headers: cabeceras });
  }

  return NextResponse.json({ permitido }, { headers: cabeceras });
}
