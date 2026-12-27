import { exigeSesion } from "@/lib/acceso/guardia";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/datos/cliente";

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

/*
| Sólo se borra dentro de las carpetas que sube esta app.
|
| Antes llegaba la ruta del cuerpo y se pasaba tal cual: con una petición se
| podía vaciar el bucket entero —dossiers de desplazamiento, informes, vídeos
| de coding—, que es material que no se puede reconstruir. Los recursos del
| rival tienen su propia puerta (`/api/rivals/media`), con su propia lista.
*/
const CARPETAS = [
  /*
  | Las semanas del Área General (WeekPanel → deleteSeasonFile): la carpeta es
  | `storagePrefix` + `/semana-XX/…` = `2026/general/semana-XX/…`, y las
  | semanas subidas antes de separar las áreas quedaron en `2026/semana-XX/…`.
  | Sin estas dos, borrar una imagen o un PDF de la semana daba 400.
  */
  /^2026\/general\/semana-\d{1,3}\//i,
  /^2026\/semana-\d{1,3}\//i,
  /^alertas\/[a-z0-9][a-z0-9_-]{0,80}\//i,
  /^training\//i,
  /^desplazamientos\/[a-z0-9][a-z0-9_-]{0,80}\//i,
];

const rutaValida = (path: string) =>
  !path.includes("..") && CARPETAS.some((patron) => patron.test(path));

export async function POST(request: NextRequest) {
  const sinPermiso = await exigeSesion(request);
  if (sinPermiso) return sinPermiso;

  try {
    const { path } = await request.json();

    if (!path) {
      return NextResponse.json(
        { error: "Falta el path." },
        { status: 400 }
      );
    }

    if (!rutaValida(String(path))) {
      return NextResponse.json(
        { error: "Ruta no válida." },
        { status: 400 }
      );
    }

    const { error } = await supabase.storage
      .from("performance")
      .remove([path]);

    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });

  } catch {
    return NextResponse.json(
      { error: "Error interno." },
      { status: 500 }
    );
  }
}