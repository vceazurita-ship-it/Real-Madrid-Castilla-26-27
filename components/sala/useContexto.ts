"use client";

/**
 * EL CONTEXTO DE UN PARTIDO DEL CASTILLA EN LA SALA (28/11/2026): sus
 * partidos previos y los del rival (para lo habitual) y los duelos de
 * /duelos. Todo se calcula una vez por aparato y se guarda resumido en el
 * propio aparato (localStorage): en el directo no se vuelve a bajar nada.
 *
 * - Previos: los documentos opta:directo:<id> de los 5 últimos partidos
 *   acabados de cada equipo antes de este (~250 KB cada uno la primera vez;
 *   el resumen que se guarda son unos cientos de bytes por partido, con las
 *   líneas de cada equipo desde el 30/11/2026; desde el 30/12/2026 también
 *   lo de cada equipo y cada jugador para las alertas del banquillo, unos
 *   7 KB más por partido).
 * - Duelos: el mismo cálculo que el informe del partido
 *   (lib/informe-partido/rival-datos.ts, duelosYVistazo): Wyscout
 *   (/api/data-analisis, 5 MB del propio servidor, no de la base), su once
 *   marcado en Plantillas y lo cambiado a mano en /duelos. Se guarda 12 h.
 */

import { useEffect, useState } from "react";

import { cargaPlantilla } from "@/hooks/usePlayers";
import { traeJson } from "@/lib/hojaCsv";
import { duelosYVistazo } from "@/lib/informe-partido/rival-datos";
import type { DuelosInforme } from "@/lib/informe-partido/modelo";
import { findInforme, type InformeDoc } from "@/lib/rivals/informe";
import { mismoClub } from "@/lib/rivals/mismoClub";
import { normalizarOnce, rivalOnceKey } from "@/lib/rivals/once";
import { huella, type ResumenPartido } from "@/lib/sala/historial";
import { resumenLineas } from "@/lib/sala/lineas";
import { perfilPartido } from "@/lib/sala/fuera-de-lo-normal";
import { golesHasta, partidoDe, type DocPartido } from "@/lib/sala/modelo";

type Fila = Record<string, unknown>;
/* v2 (30/11): el tiempo de juego continuo cambia los tramos de los partidos con mucho añadido. */
/* v4 (04/12): líneas por ubicación, no por puesto. */
/* v5 (revisión 04/12): el tiempo por bloque defensivo. */
/* v6 (07/12): el ancho de una línea sólo con 3 jugadores y cuántos hay en cada línea. */
const COPIA = "sala:resumen:v6:";
const COPIA_DUELOS = "sala:duelos:v1:";

function lee<T>(clave: string): T | undefined {
  try {
    const v = window.localStorage.getItem(clave);
    return v ? (JSON.parse(v) as T) : undefined;
  } catch {
    return undefined;
  }
}
function guarda(clave: string, v: unknown) {
  try {
    window.localStorage.setItem(clave, JSON.stringify(v));
  } catch {
    /* sin sitio: se vuelve a calcular otro día */
  }
}

async function doc<T>(clave: string): Promise<T | null> {
  try {
    const r = await fetch(`/api/docs?key=${encodeURIComponent(clave)}`, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
    if (!r.ok) return null;
    return ((await r.json())?.data ?? null) as T | null;
  } catch {
    return null;
  }
}

async function resumenDe(prefijo: string, id: string): Promise<ResumenPartido | null> {
  const guardado = lee<ResumenPartido>(COPIA + prefijo + id);
  /* 30/11/2026: los resúmenes de antes no traen las líneas; se bajan una sola vez más y se guardan con ellas. */
  /* 12/12/2026: y los de antes del dominio estéril no traen las entradas al área por tramo: lo mismo, una sola vez. */
  /* 12/12/2026: y lo mismo con los robos por tramo (dónde roba cada uno). */
  /* 30/12/2026: y lo mismo con el perfil de equipo y jugadores (las alertas del banquillo, lib/sala/fuera-de-lo-normal). */
  if (guardado?.lin && guardado.hL.entradas && guardado.hV.entradas && guardado.hL.rob && guardado.hV.rob && guardado.per) return guardado;
  /* Revisión 29/11: una lectura fallida se repite una vez (antes el habitual salía con menos partidos sin decirlo). */
  const d = (await doc<DocPartido>(prefijo + id)) ?? (await doc<DocPartido>(prefijo + id));
  const p = d ? partidoDe(d) : null;
  /* Sin acabar: no se guarda (se mira la próxima vez). Si no llega, vale el resumen viejo, sin líneas. */
  if (!p || !p.acabado) return guardado ?? null;
  const g = golesHasta(p, p.ultimo);
  const r: ResumenPartido = { id, fecha: p.fecha.slice(0, 10), L: d?.equipos?.filas?.length ? nombreOpta(d, "L") : p.local.nombre, V: d?.equipos?.filas?.length ? nombreOpta(d, "V") : p.visitante.nombre, goles: [g.filter((x) => x.lado === "L").length, g.filter((x) => x.lado === "V").length], hL: huella(p, "L"), hV: huella(p, "V"), lin: { L: resumenLineas(p, "L"), V: resumenLineas(p, "V") }, per: perfilPartido(p) };
  guarda(COPIA + prefijo + id, r);
  return r;
}

/** El nombre de Opta tal cual (la sala cambia «Real Madrid II» por «Real Madrid Castilla»; el archivo usa el de Opta). */
function nombreOpta(d: DocPartido, l: "L" | "V") {
  const eq = d.equipos!;
  const c = (n: string) => eq.cols.indexOf(n);
  const local = eq.filas.find((f) => String(f[c("campo")]).toUpperCase() === "HOME") ?? eq.filas[0];
  const vis = eq.filas.find((f) => f !== local) ?? eq.filas[1];
  return String((l === "L" ? local : vis)?.[c("equipo")] ?? "");
}

export type EntradaPrevia = { partido: string; fecha?: string; equipos?: string[] };

/** Los 5 últimos partidos acabados de cada equipo antes de `fecha`, resumidos. */
export function usePrevios(prefijo: string, archivo: EntradaPrevia[], equipos: string[], fecha: string, activo: boolean) {
  const ids = (() => {
    if (!activo || !fecha) return [] as string[];
    const dia = fecha.slice(0, 10);
    const salida = new Set<string>();
    for (const e of equipos) {
      archivo
        .filter((x) => (x.equipos ?? []).includes(e) && String(x.fecha ?? "").slice(0, 10) < dia)
        .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)))
        .slice(0, 5)
        .forEach((x) => salida.add(x.partido));
    }
    return [...salida].sort();
  })();
  const clave = `${prefijo}|${ids.join(",")}`;
  const [estado, setEstado] = useState<{ clave: string; lista: ResumenPartido[] } | null>(null);
  const listo = estado?.clave === clave;
  useEffect(() => {
    if (!activo || listo || !ids.length) return;
    let vivo = true;
    void (async () => {
      const lista: ResumenPartido[] = [];
      /* De tres en tres: no se pide todo de golpe. */
      for (let i = 0; i < ids.length && vivo; i += 3) {
        const lote = await Promise.all(ids.slice(i, i + 3).map((id) => resumenDe(prefijo, id).catch(() => null)));
        for (const r of lote) if (r) lista.push(r);
      }
      if (vivo) setEstado({ clave, lista });
    })();
    return () => {
      vivo = false;
    };
    // `clave` resume prefijo e ids.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activo, listo, clave]);
  return { lista: listo ? estado.lista : null, sinPartidos: activo && !ids.length };
}

/** Los duelos de /duelos para este rival (los del informe del partido). null mientras se calculan; «fallo» si no se pudo. */
export function useDuelosPrevistos(rival: string, fecha: string, activo: boolean) {
  const clave = `${COPIA_DUELOS}${rival}|${fecha.slice(0, 10)}`;
  const [estado, setEstado] = useState<{ clave: string; duelos: DuelosInforme | null; fallo: boolean } | null>(null);
  const listo = estado?.clave === clave;
  useEffect(() => {
    if (!activo || !rival || listo) return;
    let vivo = true;
    void (async () => {
      /* 30/11/2026: con la copia del aparato no había ningún `await` antes del setState: se pintaba dentro del propio efecto. */
      await Promise.resolve();
      const guardado = lee<{ cuando: number; duelos: DuelosInforme }>(clave);
      /* 12 h: lo cambiado a mano en /duelos la mañana del partido se ve por la tarde. */
      if (guardado && Date.now() - guardado.cuando < 12 * 3_600_000) {
        if (vivo) setEstado({ clave, duelos: guardado.duelos, fallo: false });
        return;
      }
      try {
        const plantillas = await traeJson<Fila[]>("/api/rivals?action=rivalesPlantillas").catch(() => [] as Fila[]);
        const filas = Array.isArray(plantillas) ? plantillas : [];
        const suyas = filas.filter((f) => mismoClub(String(f.NOMBRE_EQUIPO ?? ""), rival));
        const equipoHoja = String(suyas[0]?.NOMBRE_EQUIPO ?? "").trim() || rival;
        const [informes, onceDoc, fichas] = await Promise.all([doc<InformeDoc>("rivals:informe"), doc<unknown>(rivalOnceKey(equipoHoja)), cargaPlantilla().catch(() => [])]);
        const r = await duelosYVistazo({
          rival,
          equipoHoja,
          filasHoja: filas,
          informeRival: findInforme(informes, equipoHoja),
          marcados: normalizarOnce(onceDoc).titulares,
          calendario: [],
          fichas: fichas.map((f) => ({ id: f.id, nombre: f.nombre, apodo: f.apodo, foto: f.foto, posicion: f.posicion })),
        });
        if (r.duelos) guarda(clave, { cuando: Date.now(), duelos: r.duelos });
        if (vivo) setEstado({ clave, duelos: r.duelos, fallo: !r.duelos });
      } catch {
        if (vivo) setEstado({ clave, duelos: null, fallo: true });
      }
    })();
    return () => {
      vivo = false;
    };
  }, [activo, rival, listo, clave]);
  return { duelos: listo ? estado.duelos : null, cargando: activo && !listo, fallo: listo ? estado.fallo : false };
}
