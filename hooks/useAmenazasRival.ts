"use client";

/**
 * QUIÉN AMENAZA DEL RIVAL (25/12/2026, ronda 3 de los jueces): la misma
 * lista que Rompe líneas —sus 3 de más xT, sus rupturas y su base de
 * partidos— para Coding y Clips del rival.
 *
 * Bajada de la base (memoria egress-supabase): el resumen pesa unos cientos de
 * bytes y vive en el aparato. Rompe líneas lo deja al calcular; aquí se lee de
 * ahí. Sólo con `baja` (el administrador, que es quien abre Rompe líneas) y si
 * la copia no es de los mismos partidos, se bajan el índice y los 5
 * `opta:directo:<partido>` —los mismos documentos que lee Rompe líneas, con la
 * misma caché de la pestaña— y se guarda la copia nueva. Sin copia ni permiso,
 * `resumen` es null y cada pantalla sigue con lo suyo (minutos de Wyscout).
 */

import { useEffect, useState } from "react";

import { traeDocOpta } from "@/hooks/useDocsOpta";
import { DOCS_OPTA, type TablaOpta } from "@/lib/opta";
import { casaEquipo } from "@/lib/opta-eventos";
import {
  NOMBRE_CASTILLA_DIRECTO,
  partidoJQRDe,
  partidosDelArchivo,
  recientesDe,
  resumenAmenazas,
  type PartidoArchivoJQR,
  type ResumenAmenazas,
} from "@/lib/laboratorio/jugada-que-rompe";

const COPIA = "amenazas:rival:v1:";
const INDICE = `${COPIA}indice`;

const leeJson = <T,>(clave: string): T | null => {
  try {
    const v = window.localStorage.getItem(clave);
    return v ? (JSON.parse(v) as T) : null;
  } catch {
    return null;
  }
};

/** La copia guardada del rival (por su nombre en cualquier pantalla: se casa con el del índice de Opta). */
function leeCopia(equipo: string): ResumenAmenazas | null {
  const nombres = leeJson<string[]>(INDICE) ?? [];
  const suyo = casaEquipo(equipo, nombres.map((n) => ({ teamId: n, equipo: n })));
  if (!suyo) return null;
  const r = leeJson<ResumenAmenazas>(COPIA + suyo);
  return r && r.v === 1 && Array.isArray(r.amenazas) ? r : null;
}

/** La deja Rompe líneas al calcular (y este hook, cuando baja). */
export function guardaAmenazas(r: ResumenAmenazas) {
  if (typeof window === "undefined" || !r.equipo) return;
  try {
    window.localStorage.setItem(COPIA + r.equipo, JSON.stringify(r));
    const nombres = new Set(leeJson<string[]>(INDICE) ?? []);
    nombres.add(r.equipo);
    window.localStorage.setItem(INDICE, JSON.stringify([...nombres].slice(-40)));
  } catch {
    /* sin sitio: se recalcula la próxima vez */
  }
}

type DocDirecto = { fecha?: string; equipos?: TablaOpta; eventos?: TablaOpta; jugadores?: TablaOpta };

export function useAmenazasRival(equipo: string, { baja }: { baja: boolean }): ResumenAmenazas | null {
  const [estado, setEstado] = useState<{ equipo: string; r: ResumenAmenazas | null } | null>(null);
  useEffect(() => {
    if (!equipo) return;
    let vivo = true;
    void (async () => {
      /* Nada de setState síncrono dentro del efecto. */
      await Promise.resolve();
      const copia = leeCopia(equipo);
      if (vivo) setEstado({ equipo, r: copia });
      if (!baja) return;
      const archivo = await traeDocOpta<{ partidos?: PartidoArchivoJQR[] }>("opta:directo:archivo").catch(() => null);
      if (!vivo || !archivo) return;
      const partidos = partidosDelArchivo(archivo);
      const nombres = [...new Set(partidos.flatMap((p) => p.equipos ?? []))].filter((n) => n !== NOMBRE_CASTILLA_DIRECTO);
      const nombre = casaEquipo(equipo, nombres.map((n) => ({ teamId: n, equipo: n })));
      if (!nombre) return;
      const recientes = recientesDe(partidos, nombre);
      const ids = recientes.map((p) => String(p.partido));
      if (!ids.length) return;
      /* Se compara con lo que se pidió (no con los que traían eventos): si no, nunca casa y se baja todo otra vez. */
      const mismos = (a: string[]) => [...a].sort().join(",") === [...ids].sort().join(",");
      if (copia && copia.equipo === nombre && mismos(copia.pedidos ?? copia.ids)) return;
      const docs = await Promise.all(ids.map((id) => traeDocOpta<DocDirecto>(DOCS_OPTA.directo(id)).catch(() => null)));
      if (!vivo) return;
      const ps = docs
        .map((d, i) => partidoJQRDe(d, ids[i], String(recientes[i].fecha ?? ""), { equipo: nombre }))
        .filter((p): p is NonNullable<typeof p> => p != null && p.eventos.length > 0);
      if (!ps.length) return;
      const r = { ...resumenAmenazas(ps), pedidos: ids };
      guardaAmenazas(r);
      setEstado({ equipo, r });
    })();
    return () => {
      vivo = false;
    };
  }, [equipo, baja]);
  return equipo && estado?.equipo === equipo ? estado.r : null;
}
