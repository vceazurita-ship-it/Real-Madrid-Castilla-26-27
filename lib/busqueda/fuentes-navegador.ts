"use client";

/**
 * DE DÓNDE LEE LA PALETA SUS RESPUESTAS CON CIFRA (08/12/2026).
 *
 * Las mismas descargas, con las mismas cachés de pestaña, que las pantallas a
 * las que lleva cada respuesta: así la cifra de la paleta y la del bloque son
 * la misma. La paleta carga este módulo y `lib/busqueda/respuestas.ts` sólo
 * cuando una pregunta pide una cifra (import dinámico): el menú no los lleva.
 */

import { cargaCalendario } from "@/hooks/useCalendario";
import { traeDocOpta } from "@/hooks/useDocsOpta";
import { cargaInforme } from "@/hooks/useRivalInforme";
import type { TablasOpta } from "@/lib/cifras-equipo";
import { DOC_INDICE_CONDICIONAL, docPartidoCondicional, type IndiceCondicional, type PartidoCondicional } from "@/lib/condicional";
import type { DocPosesionLiga } from "@/lib/data-analisis/posesion-secuencias";
import { traeJson } from "@/lib/hojaCsv";
import { DOCS_OPTA, type MetaOpta, type TablaOpta } from "@/lib/opta";
import type { RatingsSeason } from "@/lib/ratings/types";

import type { Fuentes } from "./respuestas";

/* La de «Posesión por zonas» (DOC_POSESION_LIGA en lib/data-analisis/posesion-secuencias.ts). */
const DOC_POSESION = "opta:posesion-liga";

let tablas: Promise<TablasOpta | null> | null = null;

export const fuentesNavegador: Fuentes = {
  informe: () => cargaInforme(),
  opta: () =>
    (tablas ??= Promise.all([traeDocOpta<MetaOpta>(DOCS_OPTA.meta), traeDocOpta<TablaOpta>(DOCS_OPTA.equipos), traeDocOpta<TablaOpta>(DOCS_OPTA.partidos)])
      .then(([meta, equipos, partidos]) => (equipos && partidos ? { meta: meta ?? null, equipos, partidos } : null))
      .catch(() => {
        tablas = null;
        return null;
      })),
  posesionLiga: () => traeDocOpta<DocPosesionLiga>(DOC_POSESION).catch(() => null),
  condicionalIndice: () => traeDocOpta<IndiceCondicional>(DOC_INDICE_CONDICIONAL).catch(() => null),
  condicionalPartido: (id: string) => traeDocOpta<PartidoCondicional>(docPartidoCondicional(id)).catch(() => null),
  ratings: () =>
    traeJson<{ success?: boolean; season?: RatingsSeason }>("/api/ratings/load")
      .then((r) => (r?.success && r.season ? r.season : null))
      .catch(() => null),
  calendario: () => cargaCalendario(),
  ahora: () => Date.now(),
};
