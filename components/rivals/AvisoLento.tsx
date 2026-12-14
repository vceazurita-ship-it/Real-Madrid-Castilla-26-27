"use client";

import { RefreshCw } from "lucide-react";

/**
 * El aviso de las pantallas de rival cuando la hoja tarda más de 8 s
 * (patrón de `/duelos`). Se pinta encima del esqueleto o de la última copia.
 *
 * 14/12/2026 (jueces): ya no habla de «la hoja de Google despertando» —eso es
 * cosa del analista— ni tapa nada: es una línea fina que dice que el resto
 * está llegando, con «Reintentar» como acción secundaria. Lo que ya se tiene
 * (el rival, su escudo, lo de Wyscout y Opta) se sigue viendo debajo.
 */
export function AvisoLento({
  onReintentar,
  className = "",
  texto = "Los datos del rival están llegando; tardan un poco más de lo normal.",
}: {
  onReintentar: () => void;
  className?: string;
  /** Qué falta, dicho para el cuerpo técnico. */
  texto?: string;
}) {
  return (
    <div
      role="status"
      className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-[13px] text-white/65 ${className}`}
    >
      <span className="inline-block h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-[#C8A96B]" aria-hidden />
      <span className="min-w-0">{texto}</span>
      <button
        type="button"
        onClick={onReintentar}
        className="inline-flex items-center gap-1 text-[12px] font-semibold text-white/55 underline underline-offset-2 hover:text-white"
      >
        <RefreshCw size={12} />
        Reintentar
      </button>
    </div>
  );
}

export default AvisoLento;
