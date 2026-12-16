"use client";

/**
 * Laboratorio · Ruptura (antes «La jugada que rompe»; 15/12/2026, sólo administrador).
 * La pantalla vive en components/laboratorio/JugadaQueRompe.tsx; las cuentas, en
 * lib/laboratorio/jugada-que-rompe.ts.
 */

import { AbpHeader } from "@/components/abp/ui";
import { JugadaQueRompe } from "@/components/laboratorio/JugadaQueRompe";
import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";

export default function RupturaPage() {
  return (
    <main className="min-h-screen bg-[#0B0F14] text-white">
      <div className="flex">
        <Sidebar />
        <section className="flex min-w-0 flex-1 flex-col">
          <Topbar />
          <div className="min-w-0 px-4 py-6 sm:px-6 lg:px-10">
            <AbpHeader
              area="Laboratorio · Sólo administrador"
              title="Rompe líneas"
              lead="Quién rompe líneas hacia el área: su huella, cómo le llega el balón y cada jugada en vídeo con los datos encima, como en la tele."
            />
            <div className="mt-6">
              <JugadaQueRompe />
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
