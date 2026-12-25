import Image from "next/image";

import { DatosEstado } from "@/components/ui/DatosEstado";
import { BotonPaleta } from "@/components/ui/Paleta";
import { NavSeccion } from "@/components/ui/NavSeccion";
import { Migas } from "@/components/ui/Migas";

/**
 * La cabecera: el escudo, el nombre de la plataforma y la temporada.
 *
 * Va en todas las pantallas y no hace nada más. Aquí vivía además un asistente
 * de IA —panel lateral, preguntas al modelo, resumen de la página— cuyo botón
 * estaba comentado desde hacía tiempo: ciento veinte líneas que no se podían
 * abrir. Se quitó entero, con su contexto y su ruta de servidor. Está en el
 * historial de git si alguna vez se quiere recuperar.
 */
export function Topbar() {
  return (
    <header data-barra-superior className="sticky top-0 z-30 border-b border-white/10 bg-[#0B0F14]/85 backdrop-blur-xl">
      {/* En el móvil, más baja (14/11/2026): 16 px menos de cabecera pegada en cada pantalla. */}
      <div className="flex items-center justify-between px-4 py-3 md:px-10 md:py-5">
        {/*
          En móvil la esquina de arriba a la izquierda la ocupan dos botones
          fijos del menú —la hamburguesa y el «volver»—, así que la cabecera
          arranca después de los dos. En escritorio no hay nada que esquivar.
        */}
        <div className="ml-24 flex min-w-0 items-center gap-3 md:ml-0 md:gap-5">
          <div className="flex h-10 w-10 items-center justify-center rounded-full border border-white/10 bg-white/[0.03] shadow-[0_0_30px_rgba(200,169,107,0.08)] md:h-14 md:w-14">
            <Image
              src="/logo.png"
              alt="Real Madrid Castilla"
              width={34}
              height={34}
              priority
            />
          </div>

          {/*
            En un teléfono esto se partía en cuatro renglones: «REAL MADRID /
            CASTILLA», «Plataforma / Integral» y hasta el «2026 — / 2027» de la
            derecha, y la cabecera se comía un cuarto de la pantalla. El sitio
            que queda es el que queda —a la izquierda hay dos botones fijos del
            menú— así que lo que sobra se recorta en vez de bajar de línea.
          */}
          <div className="min-w-0">
            {/* «RM Castilla» en el móvil (30/10/2026): a 390 px salía «REAL MADRID CASTILL…». */}
            {/* 01/12/2026 (S23, 360 px): la línea salía «RM CASTIL…» en todas las pantallas; en el móvil va sólo el título (el escudo ya dice quién es). */}
            <div className="truncate text-[11px] uppercase tracking-[0.28em] text-[#C8A96B] max-sm:hidden md:text-[11px] md:tracking-[0.35em]">
              <span className="lg:hidden">RM Castilla</span>
              {/* 01/12/2026: en escritorio, las migas («Próximo rival › Cómo juega › Real Jaén»); sin ellas (portada), el nombre. */}
              <span className="hidden lg:block">
                <Migas siNo="Real Madrid Castilla" />
              </span>
            </div>

            <h2 className="truncate sm:mt-1 text-lg font-semibold tracking-tight text-white sm:text-xl md:text-2xl">
              {/* «Plataforma» sola en el móvil: con la lupa al lado salía «Plataforma Int…». */}
              <span className="sm:hidden">Plataforma</span>
              <span className="hidden sm:inline">Plataforma Integral</span>
            </h2>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 md:gap-3">
          {/* Ir a cualquier pantalla tecleando (Ctrl+K); en el móvil, la lupa (14/11/2026). */}
          <BotonPaleta />

          {/* De cuándo son los datos que se ven, y «Recargar» cuando hay nuevos. */}
          <DatosEstado />

          {/* La caja «Temporada 2026 — 2027» se quitó el 02/11/2026 (revisión de diseño): repetía la de la portada y no cambia en todo el año. */}
        </div>
      </div>

      {/* Las demás pantallas de la misma sección del menú (14/10/2026). */}
      <NavSeccion />
    </header>
  );
}
