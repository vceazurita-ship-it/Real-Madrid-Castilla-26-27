"use client";

/*
| MINIATURA DE UN ARCHIVO (20/11/2026, ronda 7, análisis): la propia imagen,
| en pequeño, para reconocer el material sin abrirlo.
|
| 05/12/2026 (análisis y fútbol): la primera página del PDF con react-pdf
| salía como una caja blanca vacía (el trabajador de pdf.js no llegaba a
| pintarla). Para un PDF queda el icono con su etiqueta, «PDF», que se lee
| siempre y no pesa.
| Sólo la usa el repositorio general (components/season/SeasonWorkspace).
*/

import { FileText } from "lucide-react";

export default function MiniaturaArchivo({ url, kind }: { url: string; kind: "images" | "pdfs" }) {
  if (kind === "images") {
    return (
      <span aria-hidden className="block h-16 w-12 shrink-0 overflow-hidden rounded-md border border-white/15 bg-white/[0.04]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt="" loading="lazy" className="h-full w-full object-cover" />
      </span>
    );
  }

  return (
    <span
      aria-hidden
      className="flex h-12 w-10 shrink-0 flex-col items-center justify-center gap-0.5 rounded-md border border-[#C8A96B]/40 no-underline"
      style={{ color: "var(--rmcf-gold-ink)" }}
    >
      <FileText size={18} />
      <span className="text-[11px] font-bold leading-none">PDF</span>
    </span>
  );
}
