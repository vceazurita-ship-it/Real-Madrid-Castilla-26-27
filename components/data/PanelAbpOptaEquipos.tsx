"use client";

/*
| BALÓN PARADO EQUIPO A EQUIPO, EN ANÁLISIS DE DATOS (10/12/2026)
|
| El analista: «añade la misma idea a la sección de análisis de datos de ABP de
| Opta que lo que has hecho en ABP en contra y también en ABP a favor». Las once
| visualizaciones de la pestaña «Categoría · Opta» de ABP a favor y en contra
| (components/abp/AbpEquipoAEquipo.tsx), aquí con «A favor · En contra» arriba.
| El lado se lleva en la dirección (?lado=contra) para poder enlazarlo.
*/

import { AbpEquipoAEquipo } from "@/components/abp/AbpEquipoAEquipo";
import { BarraFiltrosAbp, ProveedorFiltrosAbp } from "@/components/abp/FiltrosAbpOpta";
import { Segmented } from "@/components/abp/ui";
import { usePestanaUrl } from "@/components/analisis/Pestanas";

export function PanelAbpOptaEquipos() {
  const [lado, pon] = usePestanaUrl<"favor" | "contra">("lado", ["favor", "contra"], "favor");

  /* 11/12/2026: los mismos filtros comunes que en ABP a favor y en contra (sin penaltis por defecto). */
  return (
    <ProveedorFiltrosAbp>
    <div className="min-w-0 space-y-4">
      <Segmented
        ariaLabel="A favor o en contra"
        value={lado}
        onChange={pon}
        options={[
          { key: "favor", label: "A favor: lo que hace cada equipo" },
          { key: "contra", label: "En contra: lo que concede" },
        ]}
      />
      <BarraFiltrosAbp lado={lado} />
      <AbpEquipoAEquipo key={lado} lado={lado} />
    </div>
    </ProveedorFiltrosAbp>
  );
}
