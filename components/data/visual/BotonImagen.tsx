"use client";

/*
| DESCARGAR UN GRÁFICO COMO IMAGEN (11/12/2026)
|
| El analista: «que todas las visualizaciones permitan descargar esa imagen».
| El botón fotografía el bloque que se le da (con su título y su pie) tal cual
| se ve, en PNG a doble nitidez, con el fondo de la página (día o noche). Lo
| marcado con `data-sin-captura` (los botones) no sale en la imagen. Usa
| capturaNodo (lib/export/captura.ts): vale en Safari e iPad.
*/

import { useState, type RefObject } from "react";
import { ImageDown, Loader2 } from "lucide-react";

import { aviso } from "@/lib/avisos";
import { capturaNodo } from "@/lib/export/captura";

/** El primer fondo opaco desde el nodo hacia arriba (si no, el de la página). */
function fondoDe(nodo: HTMLElement) {
  for (let n: HTMLElement | null = nodo; n; n = n.parentElement) {
    const c = getComputedStyle(n).backgroundColor;
    if (c && c !== "transparent" && !/rgba\([^)]*,\s*0\)$/.test(c)) return c;
  }
  return getComputedStyle(document.body).backgroundColor || "#0B0F14";
}

export const nombreArchivo = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80) || "grafico";

export async function descargaImagenDe(nodo: HTMLElement, nombre: string) {
  const { dataUrl } = await capturaNodo(nodo, {
    pixelRatio: 2,
    backgroundColor: fondoDe(nodo),
    filter: (n) => !(n instanceof Element && n.hasAttribute("data-sin-captura")),
  });
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = `${nombreArchivo(nombre)}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export function BotonImagen({ objetivo, nombre, compacto = false }: { objetivo: RefObject<HTMLElement | null>; nombre: string; compacto?: boolean }) {
  const [haciendo, setHaciendo] = useState(false);
  const baja = async () => {
    const nodo = objetivo.current;
    if (!nodo || haciendo) return;
    setHaciendo(true);
    try {
      await descargaImagenDe(nodo, nombre);
    } catch (e) {
      aviso.error("No se ha podido sacar la imagen", e instanceof Error ? e.message : String(e));
    } finally {
      setHaciendo(false);
    }
  };
  return (
    <button
      type="button"
      data-sin-captura
      onClick={() => void baja()}
      disabled={haciendo}
      title="Descargar este gráfico como imagen (PNG)"
      aria-label={`Descargar «${nombre}» como imagen`}
      className="inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-lg border border-white/15 px-2.5 text-[12px] font-semibold text-white/75 hover:border-white/30 hover:text-white disabled:opacity-50 max-sm:min-h-10"
    >
      {haciendo ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <ImageDown size={14} aria-hidden />}
      {compacto ? null : haciendo ? "Preparando…" : "Imagen"}
    </button>
  );
}
