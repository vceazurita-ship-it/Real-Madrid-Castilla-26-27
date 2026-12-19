"use client";

/**
 * Los partidos del primer equipo, el Real Madrid C y el Juvenil A
 * (`/api/club/partidos`, de la web oficial del club), una vez por pestaña.
 * Lo usan el calendario del club y la portada.
 */

import { useEffect, useState } from "react";

import type { PartidoCasa } from "@/lib/club/partidos-casa";

type Respuesta = { actualizado: string; incompleto?: boolean; partidos: PartidoCasa[] };

let enVuelo: Promise<Respuesta> | null = null;

const trae = () => {
  enVuelo ??= fetch("/api/club/partidos")
    .then((r) => (r.ok ? (r.json() as Promise<Respuesta>) : Promise.reject(new Error(String(r.status)))))
    .catch((e) => {
      enVuelo = null;
      throw e;
    });
  return enVuelo;
};

export function usePartidosCasa() {
  const [datos, setDatos] = useState<Respuesta | null>(null);
  const [fallo, setFallo] = useState(false);

  useEffect(() => {
    let vivo = true;
    trae()
      .then((j) => vivo && setDatos(j))
      .catch(() => vivo && setFallo(true));
    return () => {
      vivo = false;
    };
  }, []);

  return { partidos: datos?.partidos ?? null, actualizado: datos?.actualizado ?? null, fallo };
}
