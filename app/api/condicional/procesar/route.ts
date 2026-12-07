/**
 * «PROCESAR AHORA» DEL CONDICIONAL (07/12/2026).
 *
 * El analista: «que me deje desde la app lanzarlo y no esperar a la lectura
 * automática si no quiero». El botón de /condicional deja un encargo en el
 * documento `condicional:encargo` y el vigía del ordenador del club lo atiende
 * en un minuto (scripts/condicional/encargo-vigia.cjs → al-dia.mjs), sin
 * esperar a la pasada de cada dos horas. Va en un documento propio, no en el
 * de mantenimiento, para que el vigía en marcha no lo descarte.
 *
 * GET: el estado del encargo. POST { rehacer?: boolean }: lo pide (sólo staff).
 */

import { NextRequest, NextResponse } from "next/server";

import { rolDe } from "@/lib/acceso/sesion";
import { readDoc, writeDoc } from "@/lib/docStore";

export const dynamic = "force-dynamic";

const CLAVE = "condicional:encargo";

export type EncargoCondicional = {
  pedidoEn?: string;
  rehacer?: boolean;
  empezadoEn?: string;
  hechoEn?: string;
  ok?: boolean;
  resultado?: string;
};

export async function GET(request: NextRequest) {
  if (rolDe(request.cookies) !== "staff") return NextResponse.json({ ok: false }, { status: 403 });
  const { data } = await readDoc<EncargoCondicional>(CLAVE);
  return NextResponse.json({ ok: true, encargo: data ?? {} });
}

export async function POST(request: NextRequest) {
  if (rolDe(request.cookies) !== "staff") {
    return NextResponse.json({ ok: false, error: "Sólo el cuerpo técnico puede lanzarlo." }, { status: 403 });
  }
  const cuerpo = (await request.json().catch(() => ({}))) as { rehacer?: unknown };
  const { data } = await readDoc<EncargoCondicional>(CLAVE);
  const encargo: EncargoCondicional = { ...(data ?? {}), pedidoEn: new Date().toISOString(), rehacer: cuerpo.rehacer === true };
  await writeDoc(CLAVE, "condicional", encargo);
  return NextResponse.json({ ok: true, encargo });
}
