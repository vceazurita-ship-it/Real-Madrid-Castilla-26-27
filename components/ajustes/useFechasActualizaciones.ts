"use client";

/**
 * Las fechas del último dato de cada actualización (/api/actualizaciones).
 * Subido de components/ajustes/Actualizaciones.tsx a la página el 25/12/2026
 * para que el Resumen y el catálogo cuenten lo mismo con una sola lectura.
 * Con `sondea`, vuelve a mirar cada minuto (sólo en las pestañas que lo
 * enseñan); sin él, se queda con la última lectura.
 */

import { useCallback, useEffect, useState } from "react";

import { ACTUALIZACIONES, frescura, type EstadoFrescura, type FechaActualizacion } from "@/lib/actualizaciones";

export type FechasActualizaciones = {
  /** null = leyendo. */
  fechas: Record<string, string | null> | null;
  ultimoPartido: string | null;
  error: boolean;
  recarga: () => void;
};

export function useFechasActualizaciones(activo: boolean, sondea: boolean): FechasActualizaciones {
  const [fechas, setFechas] = useState<Record<string, string | null> | null>(null);
  const [ultimoPartido, setUltimoPartido] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [testigo, setTestigo] = useState(0);

  useEffect(() => {
    if (!activo) return;
    let cancelado = false;

    fetch("/api/actualizaciones", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d: { fechas: FechaActualizacion[]; ultimoPartido?: string | null }) => {
        if (cancelado) return;

        setUltimoPartido(d.ultimoPartido ?? null);
        setFechas(Object.fromEntries(d.fechas.map((f) => [f.clave, f.fecha])));
        setError(false);
      })
      .catch(() => {
        if (!cancelado) setError(true);
      });

    /* Cada minuto, mientras se enseña: lo que termina se ve solo. */
    const reloj = sondea ? setTimeout(() => setTestigo((n) => n + 1), 60_000) : null;

    return () => {
      cancelado = true;
      if (reloj) clearTimeout(reloj);
    };
  }, [testigo, activo, sondea]);

  const recarga = useCallback(() => setTestigo((n) => n + 1), []);

  return { fechas, ultimoPartido, error, recarga };
}

/** Cuántas van al día, atrasadas o sin fecha; null mientras se lee. */
export function cuentaFrescura(f: FechasActualizaciones, ahora: number) {
  if (!f.fechas) return null;
  const fechas = f.fechas;
  return ACTUALIZACIONES.reduce(
    (c, a) => {
      c[frescura(a, fechas[a.clave] ?? null, ahora, f.ultimoPartido)] += 1;
      return c;
    },
    { "al-dia": 0, atrasada: 0, "sin-dato": 0 } as Record<EstadoFrescura, number>,
  );
}

/** Las que van atrasadas, por nombre. */
export function atrasadas(f: FechasActualizaciones, ahora: number) {
  if (!f.fechas) return [];
  const fechas = f.fechas;
  return ACTUALIZACIONES.filter((a) => frescura(a, fechas[a.clave] ?? null, ahora, f.ultimoPartido) === "atrasada");
}
