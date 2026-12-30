"use client";

/**
 * Laboratorio · Decisiones con balón (30/12/2026, sólo administrador; idea del
 * hilo de @carzo4 en X). La pantalla vive en components/laboratorio/DecisionesBalon.tsx;
 * las cuentas, en lib/laboratorio/decisiones.ts.
 */

import { AbpHeader } from "@/components/abp/ui";
import { DecisionesBalon } from "@/components/laboratorio/DecisionesBalon";
import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";

export default function DecisionesPage() {
  return (
    <main className="min-h-screen bg-[#0B0F14] text-white">
      <div className="flex">
        <Sidebar />
        <section className="flex min-w-0 flex-1 flex-col">
          <Topbar />
          <div className="min-w-0 px-4 py-6 sm:px-6 lg:px-10">
            <AbpHeader
              area="Laboratorio · Sólo administrador"
              title="Decisiones con balón"
              lead="¿Un pase acertado es siempre una buena decisión? Cada pase del Castilla separado en decisión, ejecución y resultado, con el evento a evento de Opta."
            />
            <div className="mt-6">
              <DecisionesBalon />
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
