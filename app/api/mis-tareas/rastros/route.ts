/**
 * /api/mis-tareas/rastros (29/11/2026): lo que dice que una tarea de «Mis
 * tareas» ya está hecha, en resumen (unos KB). Ver `lib/portada/rastros-tareas.ts`
 * (qué se lee y por qué es barato) y `lib/portada/tareas-auto.ts` (las reglas).
 *
 * Sólo el administrador, como «Mis tareas». Sólo lee. La respuesta se
 * recuerda dos minutos: la portada, «Tu día» y el aviso la piden a la vez.
 */

import { NextRequest, NextResponse } from "next/server";

import { COOKIE_ADMIN, esAdmin } from "@/lib/admin/sesion";
import { createClient } from "@/lib/datos/cliente";
import { reuneRastros, type ClienteDatos } from "@/lib/portada/rastros-tareas";
import type { RastrosServidor } from "@/lib/portada/tareas-auto";

export const dynamic = "force-dynamic";

const VIDA = 2 * 60_000;

const cliente = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!) as unknown as ClienteDatos;

let ultima: { en: number; hoy: string; rastros: RastrosServidor } | null = null;

let enVuelo: Promise<RastrosServidor> | null = null;

export async function GET(request: NextRequest) {
  if (!esAdmin(request.cookies.get(COOKIE_ADMIN)?.value)) {
    return NextResponse.json({ error: "Sólo el administrador." }, { status: 401 });
  }

  const hoy = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });

  if (!ultima || ultima.hoy !== hoy || Date.now() - ultima.en > VIDA) {
    enVuelo ??= reuneRastros(cliente, hoy)
      .then((rastros) => {
        ultima = { en: Date.now(), hoy, rastros };

        return rastros;
      })
      .finally(() => {
        enVuelo = null;
      });

    await enVuelo;
  }

  return NextResponse.json(ultima?.rastros ?? null, { headers: { "Cache-Control": "no-store" } });
}
