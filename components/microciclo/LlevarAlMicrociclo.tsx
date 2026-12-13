"use client";

/*
| «LLEVAR AL MICROCICLO», COMO PIEZA (07/12/2026, segunda ronda de jueces).
|
| Hace lo mismo que el botón de las tareas del post partido de Data análisis
| (components/data/PanelPostPartido.tsx, TareasMicro): copia la tarea (qué,
| cómo se cuenta y el objetivo) y abre el editor del microciclo para pegarla
| en la sesión. Precargarla exigiría tocar el editor. Aquí vive suelta para
| que otras pantallas (Condicional · Comparar) la usen sin tocar aquella.
*/

import Link from "next/link";
import { useState } from "react";
import { ArrowRight } from "lucide-react";

import { useTextosEntrenar } from "@/components/ui/textos-analisis";

export function LlevarAlMicrociclo({ texto, className = "" }: { texto: string; className?: string }) {
  const [copiada, setCopiada] = useState(false);
  /* 13/12/2026: sólo si el administrador enciende «Qué entrenar» en Ajustes. */
  const entrenar = useTextosEntrenar();
  if (!entrenar) return null;
  return (
    <span className={`inline-flex flex-wrap items-center gap-2 ${className}`}>
      <Link
        href="/laboratorio/microciclo"
        prefetch={false}
        onClick={() => {
          void navigator.clipboard?.writeText(texto).then(
            () => setCopiada(true),
            () => setCopiada(false),
          );
        }}
        title="Copia la tarea (qué, cómo se cuenta y el objetivo) y abre el editor del microciclo para pegarla en la sesión"
        className="inline-flex min-h-[36px] items-center gap-1 rounded-xl border border-[#C8A96B]/40 bg-[#C8A96B]/10 px-3 text-[12px] font-semibold text-[#C8A96B] hover:bg-[#C8A96B]/20 max-sm:min-h-[44px]"
      >
        Llevar al microciclo <ArrowRight size={13} aria-hidden />
      </Link>
      {copiada && <span className="text-[12px] text-white/60">Tarea copiada: pégala en la sesión.</span>}
    </span>
  );
}
