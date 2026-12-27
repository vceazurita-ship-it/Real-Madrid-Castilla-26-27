import { exigeSesion } from "@/lib/acceso/guardia";
import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/datos/cliente";

import { hayHueco } from "@/lib/almacen/ocupacion";

/*
|--------------------------------------------------------------------------
| ARCHIVOS DE RECURSOS DEL RIVAL
|--------------------------------------------------------------------------
|
| Sube al bucket los vídeos y documentos que el cuerpo técnico arrastra a la
| ficha del rival, y los borra cuando se quitan de la lista.
|
| Va aparte de `/api/general/upload` por dos motivos: aquel sube con
| `upsert: false` y revienta si ya existe un archivo con ese nombre —aquí dos
| rivales pueden tener perfectamente su "informe.pdf"—, y no devuelve la ruta
| dentro del bucket, que es lo único que permite borrar el archivo después.
*/

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

const BUCKET = "performance";

/*
| Las carpetas a las que se puede subir. La ruta llega del cliente, así que es
| una lista cerrada y no un «lo que venga».
|
| La de la quiniela se añadió el 20/09/2026: la foto de broma de cada uno se
| subía por aquí desde el primer día —mismo bucket, misma puerta— pero mandaba
| `quiniela` a secas y esto contestaba «Carpeta no válida» a todo el mundo. No
| se subió ni una sola foto hasta que se arregló.
*/
const CARPETAS = [
  /^2026\/rivales\/[a-z0-9][a-z0-9_-]{0,80}$/,
  /^2026\/quiniela$/,
];

const carpetaValida = (carpeta: string) =>
  CARPETAS.some((patron) => patron.test(carpeta));

/** Nombre de archivo sin acentos ni caracteres que rompan la URL pública. */
function limpiarNombre(nombre: string) {
  const limpio = nombre
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, "-")
    .replace(/[^a-zA-Z0-9._-]/g, "");

  return limpio || "archivo";
}

export async function POST(request: NextRequest) {
  const sinPermiso = await exigeSesion(request);
  if (sinPermiso) return sinPermiso;

  try {
    const formData = await request.formData();

    const file = formData.get("file");
    const folder = String(formData.get("folder") ?? "");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { success: false, error: "No ha llegado ningún archivo." },
        { status: 400 }
      );
    }

    if (!carpetaValida(folder)) {
      return NextResponse.json(
        { success: false, error: "Carpeta no válida." },
        { status: 400 }
      );
    }

    /* Prefijo de tiempo: dos informes con el mismo nombre conviven en vez de
       pisarse, y el orden del bucket queda cronológico. */
    const path = `${folder}/${Date.now().toString(36)}-${limpiarNombre(
      file.name
    )}`;

    /* El tope del plan gratis (07/11/2026): lo grande no entra si el almacén está lleno. */
    const hueco = await hayHueco(supabase, file.size);

    if (!hueco.cabe) return NextResponse.json({ success: false, error: hueco.mensaje }, { status: 507 });

    const buffer = Buffer.from(await file.arrayBuffer());

    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(path, buffer, {
        contentType: file.type || "application/octet-stream",
        upsert: false,
      });

    if (error) {
      console.error("[rivals/media] subida", error);

      return NextResponse.json(
        { success: false, error: error.message },
        { status: 500 }
      );
    }

    const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);

    return NextResponse.json({
      success: true,
      path,
      url: data.publicUrl,
      mime: file.type,
      tamano: file.size,
    });
  } catch (error) {
    console.error("[rivals/media] POST", error);

    return NextResponse.json(
      { success: false, error: "No se ha podido subir el archivo." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  const sinPermiso = await exigeSesion(request);
  if (sinPermiso) return sinPermiso;

  try {
    const path = String(request.nextUrl.searchParams.get("path") ?? "");

    const carpeta = path.slice(0, path.lastIndexOf("/"));

    if (!carpetaValida(carpeta)) {
      return NextResponse.json(
        { success: false, error: "Ruta no válida." },
        { status: 400 }
      );
    }

    const { error } = await supabase.storage.from(BUCKET).remove([path]);

    if (error) {
      console.error("[rivals/media] borrado", error);

      return NextResponse.json(
        { success: false, error: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[rivals/media] DELETE", error);

    return NextResponse.json(
      { success: false, error: "No se ha podido borrar el archivo." },
      { status: 500 }
    );
  }
}
