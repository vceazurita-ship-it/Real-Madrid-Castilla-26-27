import { exigeSesion } from "@/lib/acceso/guardia";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/datos/cliente";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const CURRENT_SEASON = "2026-2027";

export async function GET(request: Request) {
  const sinPermiso = await exigeSesion(request);
  if (sinPermiso) return sinPermiso;

  try {
    const { data, error } = await supabase
      .from("general_seasons")
      .select("data")
      .eq("season", CURRENT_SEASON)
      .maybeSingle();

    /* Sin fila todavía no es un fallo: es una temporada que empieza. El
       `.single()` de antes devolvía 500 y la pantalla no arrancaba. */
    if (!error && !data) {
      return NextResponse.json({ success: true, season: [] });
    }

    if (error) {
      return NextResponse.json(
        {
          success: false,
          error: error.message,
        },
        {
          status: 500,
        }
      );
    }

    return NextResponse.json({
      success: true,
      season: data?.data ?? [],
    });
  } catch (err) {
    console.error(err);

    return NextResponse.json(
      {
        success: false,
        error: "Error cargando temporada",
      },
      {
        status: 500,
      }
    );
  }
}