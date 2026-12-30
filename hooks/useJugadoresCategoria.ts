"use client";

import { useEffect, useState } from "react";

import type { FilaJugador } from "@/lib/data-analisis/leer";
import { traeJson } from "@/lib/hojaCsv";

/*
| Los jugadores de Wyscout de toda la categoría (30/12/2026), la misma petición
| que /duelos, Área de mejora o «Su nueve» (`/api/data-analisis`): por
| `traeJson`, con la copia del aparato, así que si otra pantalla ya la pidió
| no se espera. `null` mientras llega; `[]` si no contesta. Nunca lanza.
*/
export function useJugadoresCategoria(activo = true): FilaJugador[] | null {
  const [jugadores, setJugadores] = useState<FilaJugador[] | null>(null);

  useEffect(() => {
    if (!activo) return;
    let vivo = true;
    traeJson<{ jugadores?: FilaJugador[] }>("/api/data-analisis", {
      alRenovar: (r) => {
        if (vivo) setJugadores(Array.isArray(r?.jugadores) ? r.jugadores : []);
      },
    })
      .then((r) => {
        if (vivo) setJugadores(Array.isArray(r?.jugadores) ? r.jugadores : []);
      })
      .catch(() => {
        if (vivo) setJugadores([]);
      });
    return () => {
      vivo = false;
    };
  }, [activo]);

  return jugadores;
}
