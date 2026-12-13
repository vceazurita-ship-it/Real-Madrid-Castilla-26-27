"use client";

/**
 * Laboratorio · Gol explicado (13/12/2026, sólo administrador).
 * La pantalla vive en components/laboratorio/GolExplicado.tsx; las cuentas, en
 * lib/laboratorio/replica.ts.
 */

import { useMemo } from "react";

import { AbpHeader } from "@/components/abp/ui";
import { GolExplicado } from "@/components/laboratorio/GolExplicado";
import type { PartidoIndice } from "@/components/laboratorio/ReplicaPartido";
import { Sidebar } from "@/components/ui/sidebar";
import { Topbar } from "@/components/ui/topbar";
import { useDocsOpta } from "@/hooks/useDocsOpta";

export default function GolExplicadoPage() {
  const { docs, cargando } = useDocsOpta<[{ partidos?: PartidoIndice[] }]>("condicional:indice");
  const partidos = useMemo(() => [...(docs[0]?.partidos ?? [])].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))), [docs]);
  return (
    <main className="min-h-screen bg-[#0B0F14] text-white">
      <div className="flex">
        <Sidebar />
        <section className="flex min-w-0 flex-1 flex-col">
          <Topbar />
          <div className="min-w-0 px-4 py-6 sm:px-6 lg:px-10">
            <AbpHeader area="Gol explicado · Sólo administrador" title="Cada gol, contado: qué pasó y de quién fue" lead="Los 20 segundos antes de cada gol en 2D, con flechas de los pases y del remate (Opta), la carrera de cada uno de los nuestros (GPS), un relato que se narra solo y la responsabilidad de cada jugador con las reglas del entrenador. La nota es interna; en vista jugador, sólo clave, correcto o mejorable." />
            <div className="mt-6">{cargando && !partidos.length ? <p className="text-white/60">Leyendo los partidos con GPS…</p> : <GolExplicado partidos={partidos} />}</div>
          </div>
        </section>
      </div>
    </main>
  );
}
