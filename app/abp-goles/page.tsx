"use client";

/**
 * Goles a balón parado (19/12/2026): la pantalla vive en
 * `components/abp/GolesBalonParado.tsx` y el dato en `lib/abp-goles.ts`.
 * Lee ?liga=, ?equipo= y ?jornada= con useSearchParams, que en una página
 * prerenderizada pide un <Suspense> alrededor.
 */

import { Suspense } from "react";

import { GolesBalonParado } from "@/components/abp/GolesBalonParado";

export default function AbpGolesPage() {
  return (
    <Suspense fallback={null}>
      <GolesBalonParado />
    </Suspense>
  );
}
