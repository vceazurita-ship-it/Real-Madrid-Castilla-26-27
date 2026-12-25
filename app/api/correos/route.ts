/**
 * LOS CORREOS AUTOMÁTICOS (25/12/2026) · sólo administrador.
 *
 *   GET                       → { ok, activos, actualizado }
 *   POST { activos: [...] }   → guarda `ajustes:correos` con esas claves
 *   POST { prueba: clave }    → manda un correo de prueba de ese tipo a la
 *                               cuenta del club (sale aunque esté apagado:
 *                               lo pide una persona)
 *
 * El catálogo vive en lib/correos-automaticos.ts. Sin documento o con la
 * lista vacía no sale ningún correo automático: es lo que pidió el analista.
 * `ajustes:correos` está vetado en /api/docs: sólo se lee y se escribe aquí.
 */

import { NextRequest, NextResponse } from "next/server";

import { COOKIE_ADMIN, esAdmin } from "@/lib/admin/sesion";
import { envia } from "@/lib/correo/gmail";
import { CLAVE_AJUSTES_CORREOS, CORREOS_AUTOMATICOS, normalizaActivos } from "@/lib/correos-automaticos";
import { correosActivos, olvidaCorreosPermitidos } from "@/lib/correos-permitidos";
import { writeDoc } from "@/lib/docStore";

export const dynamic = "force-dynamic";

const mal = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export async function GET(request: NextRequest) {
  if (!esAdmin(request.cookies.get(COOKIE_ADMIN)?.value)) return mal("Sólo el administrador.", 403);

  try {
    const { activos, actualizado } = await correosActivos();

    return NextResponse.json({ ok: true, activos, actualizado });
  } catch (error) {
    console.error("[correos] leer", error);

    return mal("No se han podido leer los correos automáticos.", 503);
  }
}

export async function POST(request: NextRequest) {
  if (!esAdmin(request.cookies.get(COOKIE_ADMIN)?.value)) return mal("Sólo el administrador.", 403);

  const cuerpo = (await request.json().catch(() => ({}))) as { activos?: unknown; prueba?: unknown };

  /* La prueba: un correo de ese tipo a la cuenta del club, para ver que llega. */
  if (typeof cuerpo.prueba === "string") {
    const tipo = CORREOS_AUTOMATICOS.find((c) => c.clave === cuerpo.prueba);

    if (!tipo) return mal("Ese tipo de correo no existe.");

    const para = (process.env.AVISO_PRUEBA_PARA || process.env.GMAIL_SMTP_USER || "v.ceazurita@gmail.com").trim();
    const texto = [
      `Esto es una prueba del correo automático «${tipo.titulo}».`,
      `Qué trae: ${tipo.que}`,
      `Cuándo sale: ${tipo.cuando}`,
      "Se enciende o se apaga en Ajustes → Correos automáticos. Por defecto no sale ninguno.",
    ];

    try {
      const { via } = await envia({
        para: [para],
        asunto: `Prueba · ${tipo.titulo}`,
        texto: texto.join("\n\n"),
        html: `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.5;color:#111">${texto.map((p) => `<p>${esc(p)}</p>`).join("")}</div>`,
      });

      return NextResponse.json({ ok: true, para, via });
    } catch (error) {
      console.error("[correos] prueba", error);

      return mal(error instanceof Error ? error.message : "No ha salido la prueba.", 502);
    }
  }

  if (!Array.isArray(cuerpo.activos)) return mal("Falta la lista de correos activos.");

  const activos = normalizaActivos(cuerpo.activos);

  try {
    const actualizado = new Date().toISOString();

    await writeDoc(CLAVE_AJUSTES_CORREOS, "ajustes", { activos, actualizado });
    olvidaCorreosPermitidos();

    return NextResponse.json({ ok: true, activos, actualizado });
  } catch (error) {
    console.error("[correos] guardar", error);

    return mal("No se ha podido guardar.", 503);
  }
}
