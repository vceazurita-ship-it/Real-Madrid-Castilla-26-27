"use client";

import { Antetitulo } from "@/components/ui/Migas";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import GestorAlertas from "@/components/alertas/GestorAlertas";
import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { InfoTip } from "@/components/ui/kit";

/**
 * Tareas y alertas, a pantalla completa.
 *
 * Es la misma herramienta que el botón flotante —comparten `GestorAlertas`—,
 * pero con sitio para repasar todo lo programado de una vez. El botón sirve
 * para apuntar algo sin salir de donde estabas; esta pantalla, para revisar.
 */

export default function AlertasPage() {
  return (
    <div className="flex min-h-screen bg-[#0B0F14] text-white">
      <Sidebar />

      <main className="min-w-0 flex-1">
        <Topbar />

        {/* Margen a la derecha para el botón flotante de herramientas (30/10/2026):
            en el móvil tapaba el borde de la segunda tarjeta. */}
        {/* 14/12/2026 (fútbol): a 390 px el ⋮ seguía sobre «Caritas»: margen también en el móvil. */}
        <div className="py-6 pl-4 pr-12 sm:pl-6 sm:pr-14 md:py-10 md:pl-10 md:pr-[76px]">
          <div className="mb-8">
            <p className="text-xs uppercase tracking-[0.3em] text-[#C8A96B]">
              <Antetitulo />
            </p>

            {/* 17/12/2026 (estilo visual común): la explicación, al ⓘ junto al título; la cifra va en el bloque de estado. */}
            <h1 className="mt-2 flex flex-wrap items-center gap-2 text-3xl font-semibold">
              Tareas y alertas
              <InfoTip etiqueta="Qué son las tareas con alerta">
                Recordatorios que salen solos por correo, aunque no tengas la app abierta, hasta que los silencies. Es la misma herramienta que el botón flotante, con sitio para repasar todo lo programado de una vez.
              </InfoTip>
            </h1>

            {/* 20/11/2026 (ronda 5, marketing): de vuelta a lo de hoy, en la portada. */}
            <Link
              href="/"
              className="mt-2 inline-flex min-h-10 items-center gap-1 text-[13.5px] font-semibold text-[#C8A96B] underline-offset-4 hover:underline"
            >
              Ver mis tareas de hoy, en la portada
              <ChevronRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>

          {/* 29/10/2026: contenedor de consulta: sólo aquí la lista pasa a dos columnas; el botón flotante sigue en una.
              30/10/2026: hasta 7xl y tres columnas en pantalla ancha; con max-w-5xl quedaba un tercio vacío a 1440 px. */}
          <div className="@container max-w-7xl">
            <GestorAlertas pantalla />
          </div>
        </div>
      </main>
    </div>
  );
}
