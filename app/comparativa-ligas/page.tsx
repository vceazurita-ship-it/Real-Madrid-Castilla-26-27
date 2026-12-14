"use client";

/**
 * Comparativa de ligas (23/11/2026): las cinco grandes, Segunda y los dos
 * grupos de Primera RFEF con los informes de equipo de Wyscout. La pantalla
 * vive en `components/data/ComparativaLigas.tsx` y las cuentas en
 * `lib/ligas/comparativa.ts`.
 *
 * 14/12/2026 (jueces, segunda vuelta): la pantalla lee ?liga= y ?equipo=
 * (el buscador enlaza así) con useSearchParams, que en una página
 * prerenderizada pide un <Suspense> alrededor.
 */

import { Suspense } from "react";

import { ComparativaLigas } from "@/components/data/ComparativaLigas";

export default function ComparativaLigasPage() {
  return (
    <Suspense fallback={null}>
      <ComparativaLigas />
    </Suspense>
  );
}
