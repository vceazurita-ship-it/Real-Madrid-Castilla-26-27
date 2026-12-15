"use client";

/**
 * Laboratorio · La jugada que rompe (15/12/2026, sólo administrador).
 * La pantalla vive en components/laboratorio/JugadaQueRompe.tsx; las cuentas, en
 * lib/laboratorio/jugada-que-rompe.ts.
 */

import { AbpHeader } from "@/components/abp/ui";
import { JugadaQueRompe } from "@/components/laboratorio/JugadaQueRompe";
import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";

export default function JugadaQueRompePage() {
  return (
    <main className="min-h-screen bg-[#0B0F14] text-white">
      <div className="flex">
        <Sidebar />
        <section className="flex min-w-0 flex-1 flex-col">
          <Topbar />
          <div className="min-w-0 px-4 py-6 sm:px-6 lg:px-10">
            <AbpHeader
              area="La jugada que rompe · Sólo administrador"
              title="La jugada que rompe: quién lleva el balón de campo propio al área"
              lead="Las mejores jugadas en juego abierto de los tres jugadores del próximo rival que más amenaza crean (xT), o la mejor de cada uno de los nuestros en la última jornada, en vídeo y con los datos encima como en la tele: metros ganados, segundos desde medio campo, líneas superadas, cada hito en su segundo y la estela en el campo. Los datos salen del evento a evento de Opta y el vídeo, de Opta ProVision."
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
