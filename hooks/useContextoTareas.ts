"use client";

/**
 * LO QUE EL CREADOR DE TAREAS SABE DE LA CASA (24/12/2026).
 *
 * Sólo lee; no escribe nada. Cada fuente falla por separado:
 * - **Registro de tareas** (`loadRegistro`): las tareas reales de la
 *   temporada —la voz de la casa— y la carga media por MD.
 * - **Plantilla** (`cargaPlantilla`, con dorsales y puestos ya corregidos) y,
 *   de la misma hoja, el foco individual de cada uno (CON_BALON / SIN_BALON).
 * - **Modelo de juego** (la hoja de /game-model): los principios del club.
 * - **Próximo partido** (`semanaActual`): rival, fecha y en cuántos días; de
 *   ahí sale el MD que se propone.
 */

import { useEffect, useMemo, useState } from "react";
import Papa from "papaparse";

import { cargaPlantilla } from "@/hooks/usePlayers";
import { loadRegistro, type RegistroTarea } from "@/lib/abp/registro";
import { traeCsv } from "@/lib/hojaCsv";
import {
  diasHasta,
  escogeEjemplos,
  focosDeLaHoja,
  mdDeHoy,
  modeloParaContexto,
  plantillaParaContexto,
  referenciaPorMd,
  type ContextoCasa,
} from "@/lib/laboratorio/tareas-pro";
import { semanaActual } from "@/lib/tactics/oncesSemana";
import type { Player } from "@/types/player";

const CSV_PLANTILLA =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vTkdtHaPU7QWiWPxOWJYkfpD-RvFF3dsnRDGVjh9e3rkoA9pDQFNp6WPNRZafrAMNfe8cLlBqkf9S9k/pub?gid=205498392&single=true&output=csv";
const CSV_MODELO =
  "https://docs.google.com/spreadsheets/d/e/2PACX-1vS3_1ScOV6sTyEpZSgLgCf2dKbwkLzb3zUEYM-7ZOoMbcFUTp7nvu1pBfGOP7EzppXXQYQhLeVa_SPr/pub?gid=1322156567&single=true&output=csv";

type Datos = {
  registro: RegistroTarea[] | null;
  plantilla: Player[] | null;
  focos: ReturnType<typeof focosDeLaHoja>;
  modelo: ContextoCasa["modelo"];
  proximo: ContextoCasa["proximo"];
  cargando: boolean;
};

const sinTildes = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export function useContextoTareas() {
  const [datos, setDatos] = useState<Datos>({ registro: null, plantilla: null, focos: {}, modelo: [], proximo: null, cargando: true });

  useEffect(() => {
    let vivo = true;
    const filas = (csv: string) => Papa.parse<Record<string, string>>(csv, { header: true, skipEmptyLines: true }).data;
    void (async () => {
      const [reg, jugadores, hojaPlantilla, hojaModelo, semana] = await Promise.allSettled([loadRegistro(), cargaPlantilla(), traeCsv(CSV_PLANTILLA), traeCsv(CSV_MODELO), semanaActual()]);
      if (!vivo) return;
      const hoy = new Date().toISOString().slice(0, 10);
      const s = semana.status === "fulfilled" ? semana.value : null;
      const dias = s ? diasHasta(hoy, s.fecha) : null;
      setDatos({
        registro: reg.status === "fulfilled" ? reg.value.tareas : null,
        plantilla: jugadores.status === "fulfilled" ? jugadores.value : null,
        focos: hojaPlantilla.status === "fulfilled" ? focosDeLaHoja(filas(hojaPlantilla.value)) : {},
        modelo: hojaModelo.status === "fulfilled" ? modeloParaContexto(filas(hojaModelo.value)) : [],
        proximo: s && dias != null && dias >= 0 ? { rival: s.rival, fecha: s.fecha, dias, lado: s.lado === "casa" ? "en casa" : "fuera" } : null,
        cargando: false,
      });
    })();
    return () => {
      vivo = false;
    };
  }, []);

  /** Fotos de la plantilla por nombre (para las figuras). */
  const fotos = useMemo(() => {
    const m: Record<string, string> = {};
    for (const p of datos.plantilla ?? []) {
      if (!p.foto) continue;
      m[sinTildes(p.apodo || p.nombre)] = p.foto;
      m[sinTildes(p.nombre)] = p.foto;
    }
    return m;
  }, [datos.plantilla]);

  const plantilla = useMemo(() => plantillaParaContexto(datos.plantilla ?? [], datos.focos), [datos.plantilla, datos.focos]);
  const referencia = useMemo(() => referenciaPorMd(datos.registro ?? []), [datos.registro]);

  /** El contexto para un pedido concreto (MD, disponibles, rival y lo pedido). */
  const contextoPara = (o: { md: string; campo: number; porteros: number; usarRival: boolean; pedido: string }): ContextoCasa => ({
    md: o.md,
    campo: o.campo,
    porteros: o.porteros,
    proximo: datos.proximo,
    usarRival: o.usarRival,
    plantilla,
    ejemplos: escogeEjemplos(datos.registro ?? [], o.md, o.pedido),
    referenciaMd: referencia,
    modelo: datos.modelo,
  });

  return {
    cargando: datos.cargando,
    proximo: datos.proximo,
    mdSugerido: mdDeHoy(datos.proximo?.dias),
    cuentas: { registro: datos.registro?.length ?? 0, plantilla: plantilla.length, modelo: datos.modelo.length },
    referencia,
    fotos,
    contextoPara,
  };
}
