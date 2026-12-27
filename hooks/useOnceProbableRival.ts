"use client";

/*
| EL ONCE PROBABLE DEL RIVAL, SÓLO LECTURA (27/12/2026, Área del rival).
|
| El mismo once de Plantillas rivales, Duelos y Ficha (`onceProbableDelRival`:
| el marcado o, sin marcar, el sugerido con sus últimos onces), para pantallas
| que sólo lo leen: «Su 9» y «Por dónde ataca» de /scout-rival-area. Lee el
| documento del once con un `fetch` (no escribe nada), el informe de BeSoccer
| con la promesa compartida de `cargaInforme` y el sistema de Wyscout.
|
| `plantilla`: las filas de la hoja de Plantillas rivales del equipo.
| `listo` es falso hasta que han contestado las tres fuentes.
*/

import { useEffect, useMemo, useState } from "react";

import { cargaInforme } from "@/hooks/useRivalInforme";
import { useRivalPerfilesEstado } from "@/hooks/useRivalPerfiles";
import { dibujoDeWyscout, onceProbableDelRival } from "@/lib/duelos-onces";
import { findInforme, type InformeDoc } from "@/lib/rivals/informe";
import { normalizarOnce, playerKey, rivalOnceKey } from "@/lib/rivals/once";

type Fila = Record<string, unknown>;

export type OnceProbableRival = {
  listo: boolean;
  /** Claves (`playerKey`) de los titulares; vacío si no se puede saber. */
  titulares: Set<string>;
  /** Clave → bloque del campograma («dc», «card»…). */
  colocacion: Map<string, string>;
  dibujo: string;
};

export const claveDeFila = (f: Fila) => playerKey(f as never);

/** `activo` a false: no pide nada (el informe de BeSoccer pesa) y devuelve el once vacío. */
export function useOnceProbableRival(equipo: string, plantilla: Fila[], activo = true): OnceProbableRival {
  const [informe, setInforme] = useState<{ doc: InformeDoc | null } | null>(null);
  const [onceDoc, setOnceDoc] = useState<{ equipo: string; doc: ReturnType<typeof normalizarOnce> | null } | null>(null);
  const perfiles = useRivalPerfilesEstado(activo ? equipo : "");

  useEffect(() => {
    if (!activo) return;
    let vivo = true;
    cargaInforme().then((doc) => {
      if (vivo) setInforme({ doc });
    });
    return () => {
      vivo = false;
    };
  }, [activo]);

  useEffect(() => {
    if (!equipo || !activo) return;
    let vivo = true;
    fetch(`/api/docs?key=${encodeURIComponent(rivalOnceKey(equipo))}`, { cache: "no-store" })
      .then((r) => r.json() as Promise<{ data?: unknown }>)
      .then((j) => {
        if (vivo) setOnceDoc({ equipo, doc: normalizarOnce(j?.data ?? null) });
      })
      .catch(() => {
        if (vivo) setOnceDoc({ equipo, doc: null });
      });
    return () => {
      vivo = false;
    };
  }, [equipo, activo]);

  const listo = informe !== null && onceDoc?.equipo === equipo && perfiles.listo;

  return useMemo(() => {
    if (!listo || !plantilla.length) return { listo, titulares: new Set<string>(), colocacion: new Map<string, string>(), dibujo: "" };
    const marcado = onceDoc?.doc;
    const probable = onceProbableDelRival(
      plantilla,
      equipo,
      findInforme(informe?.doc ?? null, equipo),
      { dibujo: marcado?.dibujo, puestos: marcado?.puestos, titulares: marcado?.titulares ?? [] },
      dibujoDeWyscout(perfiles.datos?.sistemas),
    );
    return { listo, titulares: new Set(probable.titulares), colocacion: probable.colocacion, dibujo: probable.dibujo };
  }, [listo, plantilla, onceDoc, equipo, informe, perfiles.datos]);
}
