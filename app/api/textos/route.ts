/**
 * ¿SE ENSEÑAN LOS TEXTOS EXPLICATIVOS?
 *
 * En los análisis de ABP, saques de banda, faltas y transiciones, los textos
 * que cuentan cómo se ha hecho el análisis van escondidos salvo que el
 * administrador los encienda desde Ajustes (02/10/2026). Las conclusiones se
 * ven siempre.
 *
 *   GET  → { explicativos: boolean }     (lo lee cualquiera)
 *   POST { explicativos } → lo cambia     (sólo el administrador)
 */

import { NextRequest, NextResponse } from "next/server";

import { COOKIE_ADMIN, esAdmin } from "@/lib/admin/sesion";
import { readDoc, writeDoc } from "@/lib/docStore";

export const dynamic = "force-dynamic";

const CLAVE = "ajustes:textos";

/* 13/12/2026: «entrenar» = los consejos de qué entrenar y el botón al microciclo; apagados por defecto. */
type Textos = { explicativos?: boolean; entrenar?: boolean };

export async function GET() {
  try {
    const { data } = await readDoc<Textos>(CLAVE);

    return NextResponse.json({ ok: true, explicativos: Boolean(data?.explicativos), entrenar: Boolean(data?.entrenar) });
  } catch {
    /* Sin poder leerlo, lo de por defecto: escondidos. */
    return NextResponse.json({ ok: true, explicativos: false, entrenar: false });
  }
}

export async function POST(request: NextRequest) {
  if (!esAdmin(request.cookies.get(COOKIE_ADMIN)?.value)) {
    return NextResponse.json({ ok: false, error: "Sólo el administrador." }, { status: 403 });
  }

  const cuerpo = (await request.json().catch(() => ({}))) as Textos;

  try {
    /* Cada interruptor por su lado: lo que no viene se queda como estaba. */
    const { data: antes } = await readDoc<Textos>(CLAVE).catch(() => ({ data: null as Textos | null }));
    const explicativos = cuerpo.explicativos != null ? Boolean(cuerpo.explicativos) : Boolean(antes?.explicativos);
    const entrenar = cuerpo.entrenar != null ? Boolean(cuerpo.entrenar) : Boolean(antes?.entrenar);
    await writeDoc(CLAVE, "ajustes", { explicativos, entrenar });

    return NextResponse.json({ ok: true, explicativos, entrenar });
  } catch (error) {
    console.error("[textos] guardar", error);

    return NextResponse.json({ ok: false, error: "No se ha podido guardar." }, { status: 503 });
  }
}
