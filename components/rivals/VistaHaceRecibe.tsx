"use client";

/**
 * El selector «Lo que hace / Lo que le hacen» de los bloques de Cómo juega
 * (27/12/2026). Va en la cabecera de cada bloque que lo admite; el que no
 * tiene las acciones de los contrarios no lo lleva. Ver lib/rivals/lo-que-le-hacen.ts.
 */

import { Segmentos } from "@/components/ui/kit";
import { VISTAS, type Vista } from "@/lib/rivals/lo-que-le-hacen";

export function VistaHaceRecibe({ valor, onCambia }: { valor: Vista; onCambia: (v: Vista) => void }) {
  return (
    <div className="mt-2 min-w-0" data-export-hide>
      <Segmentos valor={valor} onCambia={onCambia} opciones={VISTAS} etiqueta="Lo que hace el rival o lo que le hacen sus contrarios" pequeño />
    </div>
  );
}
