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
 * - **Scouting del próximo rival** (hoja RIVALES por `/api/rivals`, 25/12/2026):
 *   los campos DEF_*, OF_*, TRANSICION_*, ABP y fortalezas/debilidades
 *   escritos para esa jornada.
 * - **Disponibles** (estado de la plantilla, 25/12/2026): lesionados, primer
 *   equipo, selección y sancionados fuera; control de carga/tocado, avisados.
 * - **Cómo trabaja la casa** (26/12/2026, con el Excel de contenidos ya en el
 *   registro): perfil de cada MD (duración típica de una tarea por tipo,
 *   formatos, contenidos) y los tipos con su nombre de la hoja
 *   (`lib/laboratorio/tareas-casa.ts`).
 * - **Hoy** (26/12/2026): el MD y lo ya planeado HOY, del borrador del editor
 *   del microciclo en este aparato (`rmcf-microciclo-borrador`), de lo que el
 *   creador ya le ha mandado y, si no, de las filas de la hoja con la fecha
 *   de hoy. Manda sobre el MD calculado por el calendario.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import Papa from "papaparse";

import { cargaPlantilla } from "@/hooks/usePlayers";
import { cargaJornadas, normaliza, type JornadaRival } from "@/lib/abp/jornada";
import { loadRegistro, type RegistroTarea } from "@/lib/abp/registro";
import { traeCsv } from "@/lib/hojaCsv";
import { CAMPOS_SCOUTING } from "@/lib/laboratorio/plan";
import {
  ausentesDePlantilla,
  diasHasta,
  disponiblesDePlantilla,
  MDS,
  escogeEjemplos,
  focosDeLaHoja,
  mdDeHoy,
  modeloParaContexto,
  plantillaParaContexto,
  referenciaPorMd,
  type ContextoCasa,
} from "@/lib/laboratorio/tareas-pro";
import { delRegistroParaPedido, encajeEnElDia, fechaIso, leePendientesMicro, parecidasDelRegistro, perfilesPorMd, tiposDeLaHoja } from "@/lib/laboratorio/tareas-casa";
import type { HoyCasa, TareaHoy, TareaPro } from "@/lib/laboratorio/tareas-pro";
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
  rival: ContextoCasa["rivalScouting"];
  hoy: HoyCasa | null;
  cargando: boolean;
};

/** El borrador del editor del microciclo (app/laboratorio/microciclo): sólo se lee. */
const BORRADOR_MICRO = "rmcf-microciclo-borrador";

type TareaBorrador = { tarea?: string; tipoTarea?: string; contenidoPrincipal?: string; formato?: string; tiempo?: number; fase?: string };

/**
 * Lo planeado hoy: el borrador del editor (si tiene el día de hoy) más lo que
 * el creador ya le ha mandado y aún no ha recogido; si no, la hoja.
 */
function hoyDe(registro: RegistroTarea[] | null, hoyIso: string): HoyCasa | null {
  const deTarea = (t: TareaBorrador): TareaHoy => ({ tipo: String(t.tipoTarea ?? "").trim(), contenido: String(t.contenidoPrincipal ?? "").trim(), formato: String(t.formato ?? "").trim() || undefined, tiempo: Number(t.tiempo) || undefined, fase: String(t.fase ?? "").trim() || undefined });
  const vale = (t: TareaHoy) => !!(t.tipo || t.contenido);
  const pendientes = leePendientesMicro()
    .filter((p) => p.fecha === hoyIso)
    .map((p) => ({ ...deTarea(p.tarea), deCreador: true }));
  try {
    const b = JSON.parse(window.localStorage.getItem(BORRADOR_MICRO) ?? "null") as { micro?: number; rival?: string; sesiones?: { fecha?: string; md?: string; tareas?: TareaBorrador[] }[] } | null;
    const ses = b?.sesiones?.find((x) => x?.fecha === hoyIso);
    if (ses?.md) {
      const tareas = (ses.tareas ?? []).filter((t) => !/-COMP$/i.test(String(t.tarea ?? ""))).map(deTarea).filter(vale);
      return { fecha: hoyIso, md: String(ses.md).toUpperCase().replace(/\s+/g, ""), fuente: "microciclo", micro: b?.micro, rival: b?.rival, tareas: [...tareas, ...pendientes] };
    }
  } catch {
    /* sin borrador legible: se mira la hoja */
  }
  const filas = (registro ?? []).filter((f) => fechaIso(f.fecha) === hoyIso && f.md);
  if (!filas.length) return null;
  const tareas = filas.filter((f) => !/-COMP$/i.test(f.tarea) && !/competici/i.test(f.tipoTarea)).map((f) => deTarea(f)).filter(vale);
  return { fecha: hoyIso, md: filas[0].md.toUpperCase().replace(/\s+/g, ""), fuente: "hoja", micro: filas[0].micro, rival: filas[0].rival, tareas: [...tareas, ...pendientes] };
}

/** Nombre legible de un campo del scouting: «DEF_BLOQUE_BAJO_ESPALDA» → «Def · bloque bajo espalda». */
const nombreCampo = (c: string) => {
  const [cabeza, ...resto] = c.toLowerCase().split("_");
  const pre: Record<string, string> = { def: "Sin balón", of: "Con balón", transicion: "Transición" };
  return `${pre[cabeza] ?? cabeza[0].toUpperCase() + cabeza.slice(1)} · ${resto.join(" ")}`.replace(/ · $/, "");
};

/** El scouting del próximo rival: su fila en RIVALES (por jornada y, si no, por nombre y fecha). */
function scoutingDe(jornadas: JornadaRival[], s: { rival: string; fecha: string; jornada: number } | null): ContextoCasa["rivalScouting"] {
  if (!s) return null;
  const nombre = normaliza(s.rival);
  const mismoNombre = (j: JornadaRival) => {
    const e = normaliza(j.equipo);
    return !!e && !!nombre && (e.includes(nombre) || nombre.includes(e));
  };
  const fila =
    jornadas.find((j) => s.jornada > 0 && Number(j.jornada) === s.jornada && mismoNombre(j)) ??
    jornadas.filter(mismoNombre).sort((a, b) => Math.abs(Date.parse(a.fecha || "") - Date.parse(s.fecha)) - Math.abs(Date.parse(b.fecha || "") - Date.parse(s.fecha)))[0];
  if (!fila) return null;
  const campos = [...CAMPOS_SCOUTING, "ABP_OF", "ABP_DEF"]
    .map((c) => ({ campo: c.startsWith("ABP_") ? (c === "ABP_OF" ? "ABP · a favor" : "ABP · en contra") : nombreCampo(c), texto: String(fila.fila[c] ?? "").replace(/\s+/g, " ").trim() }))
    .filter((x) => x.texto.length > 2 && !/^[-–—.?x]+$/i.test(x.texto));
  return campos.length ? { equipo: fila.equipo, jornada: fila.jornada, campos } : null;
}

const sinTildes = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export function useContextoTareas() {
  const [datos, setDatos] = useState<Datos>({ registro: null, plantilla: null, focos: {}, modelo: [], proximo: null, rival: null, hoy: null, cargando: true });

  useEffect(() => {
    let vivo = true;
    const filas = (csv: string) => Papa.parse<Record<string, string>>(csv, { header: true, skipEmptyLines: true }).data;
    void (async () => {
      const [reg, jugadores, hojaPlantilla, hojaModelo, semana, jornadas] = await Promise.allSettled([loadRegistro(), cargaPlantilla(), traeCsv(CSV_PLANTILLA), traeCsv(CSV_MODELO), semanaActual(), cargaJornadas()]);
      if (!vivo) return;
      /* La fecha local (en UTC, de madrugada salía el día anterior). */
      const hoy = new Date().toLocaleDateString("sv-SE");
      const s = semana.status === "fulfilled" ? semana.value : null;
      const dias = s ? diasHasta(hoy, s.fecha) : null;
      setDatos({
        registro: reg.status === "fulfilled" ? reg.value.tareas : null,
        plantilla: jugadores.status === "fulfilled" ? jugadores.value : null,
        focos: hojaPlantilla.status === "fulfilled" ? focosDeLaHoja(filas(hojaPlantilla.value)) : {},
        modelo: hojaModelo.status === "fulfilled" ? modeloParaContexto(filas(hojaModelo.value)) : [],
        proximo: s && dias != null && dias >= 0 ? { rival: s.rival, fecha: s.fecha, dias, lado: s.lado === "casa" ? "en casa" : "fuera" } : null,
        rival: jornadas.status === "fulfilled" && s && dias != null && dias >= 0 ? scoutingDe(jornadas.value, s) : null,
        hoy: hoyDe(reg.status === "fulfilled" ? reg.value.tareas : null, hoy),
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
  const ausentes = useMemo(() => ausentesDePlantilla(datos.plantilla ?? []), [datos.plantilla]);
  const disponibles = useMemo(() => disponiblesDePlantilla(datos.plantilla ?? []), [datos.plantilla]);
  const perfiles = useMemo(() => perfilesPorMd(datos.registro ?? []), [datos.registro]);
  const tiposCasa = useMemo(() => tiposDeLaHoja(datos.registro ?? []), [datos.registro]);

  /** Vuelve a mirar lo planeado hoy (tras «Añadir al microciclo de hoy»). */
  const releeHoy = useCallback(() => setDatos((d) => ({ ...d, hoy: hoyDe(d.registro, new Date().toLocaleDateString("sv-SE")) })), []);

  /** El MD de hoy según el microciclo, si es uno de los del selector. */
  const mdDelMicro = datos.hoy && MDS.some((m) => m.k === datos.hoy?.md) ? datos.hoy.md : null;

  /** El contexto para un pedido concreto (MD, disponibles, rival y lo pedido). */
  const contextoPara = (o: { md: string; campo: number; porteros: number; usarRival: boolean; pedido: string }): ContextoCasa => ({
    md: o.md,
    campo: o.campo,
    porteros: o.porteros,
    proximo: datos.proximo,
    usarRival: o.usarRival,
    plantilla,
    ausentes,
    rivalScouting: datos.rival,
    ejemplos: escogeEjemplos(datos.registro ?? [], o.md, o.pedido),
    referenciaMd: referencia,
    modelo: datos.modelo,
    tiposCasa,
    perfilMd: perfiles[o.md] ?? null,
    hoy: datos.hoy && datos.hoy.md === o.md ? datos.hoy : null,
  });

  const registro = datos.registro;
  const hoyCasa = datos.hoy;
  /** «Como la que hicisteis el 23/11». */
  const parecidas = useCallback((t: TareaPro) => parecidasDelRegistro(t, registro ?? []), [registro]);
  /** Lo hecho en la casa para lo que se está pidiendo (al momento). */
  const delRegistro = useCallback((pedido: string, md: string) => delRegistroParaPedido(registro ?? [], pedido, md), [registro]);
  /** ¿Cuadra con el día y con lo ya planeado hoy? */
  const encaje = useCallback((t: TareaPro, md: string) => encajeEnElDia(t, md, perfiles[md], hoyCasa && hoyCasa.md === md ? hoyCasa : null), [perfiles, hoyCasa]);

  return {
    cargando: datos.cargando,
    proximo: datos.proximo,
    mdSugerido: mdDelMicro ?? mdDeHoy(datos.proximo?.dias),
    hoy: datos.hoy,
    perfiles,
    tiposCasa,
    parecidas,
    delRegistro,
    encaje,
    releeHoy,
    cuentas: { registro: datos.registro?.length ?? 0, plantilla: plantilla.length, modelo: datos.modelo.length, rival: datos.rival?.campos.length ?? 0 },
    rival: datos.rival,
    ausentes,
    disponibles,
    referencia,
    fotos,
    contextoPara,
  };
}
