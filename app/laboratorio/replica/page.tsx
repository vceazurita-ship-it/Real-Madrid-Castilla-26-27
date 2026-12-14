"use client";

/**
 * Laboratorio · Réplica del partido (13/12/2026; abierta a todo el staff).
 * La pantalla vive en components/laboratorio/ReplicaPartido.tsx; las cuentas, en
 * lib/laboratorio/replica.ts.
 */

import { useMemo } from "react";

import { AbpHeader } from "@/components/abp/ui";
import { ReplicaPartido } from "@/components/laboratorio/ReplicaPartido";
import type { PartidoIndice } from "@/components/laboratorio/ReplicaPartido";
import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { useDocsOpta } from "@/hooks/useDocsOpta";

export default function ReplicaPage() {
  const { docs, cargando } = useDocsOpta<[{ partidos?: PartidoIndice[] }]>("condicional:indice");
  const partidos = useMemo(() => [...(docs[0]?.partidos ?? [])].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))), [docs]);
  return (
    <main className="min-h-screen bg-[#0B0F14] text-white">
      <div className="flex">
        <Sidebar />
        <section className="flex min-w-0 flex-1 flex-col">
          <Topbar />
          <div className="min-w-0 px-4 py-6 sm:px-6 lg:px-10">
            <AbpHeader area="Réplica del partido" title="El partido entero en 2D, con la forma del equipo en vivo" lead="Los nuestros por GPS y el balón por Opta, segundo a segundo y con su vídeo. Arriba, la conclusión del partido; luego, el 2D, lo que se repite y los momentos en que el rival castigó la forma rota." />
            <div className="mt-6">{cargando && !partidos.length ? <p className="text-white/60">Leyendo los partidos con GPS…</p> : <ReplicaPartido partidos={partidos} />}</div>
          </div>
        </section>
      </div>
    </main>
  );
}
