"use client";

/**
 * Informe de ABP ofensivo (07/12/2026): nuestros córners y faltas a favor,
 * de Opta, frente a las filiales y a la categoría, por jornada o temporada,
 * con PDF a elegir. La pantalla vive en
 * `components/abp-informe/InformeAbpOfensivo.tsx` y las cuentas en
 * `lib/abp-informe/`.
 */

import { Suspense } from "react";

import { InformeAbpOfensivo } from "@/components/abp-informe/InformeAbpOfensivo";

/* Suspense: la pantalla lee el equipo de la dirección (?equipo=) con useSearchParams. */
export default function AbpInformePage() {
  return (
    <Suspense>
      <InformeAbpOfensivo />
    </Suspense>
  );
}
