/**
 * LOS RASTROS DE LAS TAREAS, REUNIDOS SIN GASTAR (29/11/2026).
 *
 * Lo que necesitan las reglas de `tareas-auto.ts` que no tiene ya la portada.
 * Lo usan la ruta `/api/mis-tareas/rastros` y el correo de las 7:00
 * (`scripts/tareas-pendientes-correo.mjs`), con el mismo cliente de datos
 * (`lib/datos/cliente`: Supabase o la reserva). Sólo lee.
 *
 * La regla de la bajada (nota egress-supabase): primero se pide `updated_at`
 * y el contenido sólo si cambió desde la última vez (se recuerda en memoria
 * mientras viva el proceso). De cada documento se guarda un resumen de unos
 * bytes. Nada de `abp-pizarra` (2 MB) ni de `jugadores-sesion` (160 KB): esas
 * tareas no tienen regla.
 *
 * Lo que se lee:
 *   - `updated_at` de las claves con prefijo `PREFIJOS_SELLO`, de las tres
 *     últimas semanas.
 *   - `informes:enviados`, `quiniela` (10 KB) y `abp-microciclo` (30 KB), si
 *     cambiaron.
 *   - `entreno:<día>` y `entreno-analisis:<día>` de esas semanas, si cambiaron.
 *   - La temporada de valoraciones (`match_ratings`, 90 KB), si cambió.
 *   - Las cuatro hojas de ABP publicadas en Google (no es la base), cada 15 min.
 */

import Papa from "papaparse";

import { ABP_GIDS, sheetUrl } from "@/lib/abp/sheets";
import { jornadasDeHoja } from "@/lib/opta-respaldo/etiquetado";
import { accionesQueCuentan, sesionVigente, type AnalisisEntreno, type SesionEntreno } from "@/lib/entreno/modelo";
import { CLAVE_ENVIOS, enviosDe } from "@/lib/informes/envios";
import { partidosDe, type DocumentoQuiniela } from "@/lib/quiniela/modelo";
import { RATINGS_SEASON, type RatingsSeason } from "@/lib/ratings/types";

import { ANALISTA_QUINIELA, DIAS_DE_RASTRO, PREFIJOS_SELLO, type RastrosServidor } from "./tareas-auto";

/* El cliente de `lib/datos/cliente` (tipos de supabase-js), sin atarse a ellos. */
type Respuesta = { data: unknown; error: { message?: string } | null };
type Consulta = PromiseLike<Respuesta> & {
  eq: (c: string, v: unknown) => Consulta;
  in: (c: string, v: unknown[]) => Consulta;
  like: (c: string, v: string) => Consulta;
  gte: (c: string, v: string) => Consulta;
};
export type ClienteDatos = { from: (tabla: string) => { select: (columnas: string) => Consulta } };

const DOCS = "app_documents";

/** Lo leído, con el `updated_at` con el que se leyó. */
const memoria = new Map<string, { sello: string; valor: unknown }>();

let hojasAbp: { en: number; jornadas: number[] } | null = null;

const HOJAS_VIDA = 15 * 60_000;

const DIA = 86_400_000;

async function filas(consulta: Consulta): Promise<Record<string, unknown>[]> {
  const { data, error } = await consulta;

  if (error) throw new Error(error.message ?? "lectura fallida");

  return Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
}

/** El contenido de unas claves, pidiendo sólo las que cambiaron desde la última vez. */
async function docsSiCambian(cliente: ClienteDatos, sellos: Record<string, string>, resume: (clave: string, data: unknown) => unknown) {
  const cambiadas = Object.keys(sellos).filter((k) => memoria.get(k)?.sello !== sellos[k]);

  for (let i = 0; i < cambiadas.length; i += 20) {
    const tanda = cambiadas.slice(i, i + 20);

    for (const f of await filas(cliente.from(DOCS).select("key, data, updated_at").in("key", tanda))) {
      const clave = String(f.key);

      memoria.set(clave, { sello: String(f.updated_at ?? sellos[clave]), valor: resume(clave, f.data) });
    }
  }

  return Object.fromEntries(Object.keys(sellos).map((k) => [k, memoria.get(k)?.valor]));
}

async function jornadasAbp(): Promise<number[]> {
  if (hojasAbp && Date.now() - hojasAbp.en < HOJAS_VIDA) return hojasAbp.jornadas;

  const textos = await Promise.all(
    Object.values(ABP_GIDS).map((gid) =>
      fetch(sheetUrl(gid), { cache: "no-store", signal: AbortSignal.timeout(20_000) })
        .then((r) => (r.ok ? r.text() : ""))
        .catch(() => ""),
    ),
  );

  /* Si falta alguna, se queda lo de la vez anterior (revisión 29/11: antes se guardaba el conjunto parcial 15 min). */
  if (textos.some((t) => !t)) return hojasAbp?.jornadas ?? [];

  const jornadas = new Set<number>();

  for (const t of textos) {
    const { data } = Papa.parse<Record<string, string>>(t, { header: true, skipEmptyLines: true, transformHeader: (h) => h.trim() });

    for (const j of jornadasDeHoja(data)) jornadas.add(j);
  }

  hojasAbp = { en: Date.now(), jornadas: [...jornadas].sort((a, b) => a - b) };

  return hojasAbp.jornadas;
}

const resumenQuiniela = (data: unknown) => {
  const doc = (data ?? {}) as Partial<DocumentoQuiniela>;
  const salida: RastrosServidor["quiniela"] = {};

  for (const [n, j] of Object.entries(doc.jornadas ?? {})) {
    const signos = j?.pronosticos?.[ANALISTA_QUINIELA] ?? [];

    salida[n] = { puestos: signos.filter((s) => s === "1" || s === "X" || s === "2").length, partidos: partidosDe(Number(n)).length };
  }

  return salida;
};

const resumenMicros = (data: unknown): RastrosServidor["microsAbp"] => {
  const micros = ((data ?? {}) as { micros?: Record<string, { temporada?: string; micro?: number; rival?: string; dias?: Record<string, { trabajos?: unknown[] }> }> }).micros ?? {};

  return Object.values(micros).map((m) => ({
    temporada: String(m?.temporada ?? ""),
    micro: Number(m?.micro) || 0,
    rival: String(m?.rival ?? ""),
    trabajos: Object.values(m?.dias ?? {}).reduce((n, d) => n + (Array.isArray(d?.trabajos) ? d.trabajos.length : 0), 0),
  }));
};

const resumenValoraciones = (data: unknown): RastrosServidor["valoraciones"] => {
  const salida: RastrosServidor["valoraciones"] = {};

  for (const m of Object.values(((data ?? {}) as Partial<RatingsSeason>).matches ?? {})) {
    const fecha = m?.match?.date;

    if (!fecha) continue;

    const jugaron = Object.values(m.players ?? {}).filter((p) => (p?.minutes ?? 0) > 0);

    salida[fecha] = { conMinutos: jugaron.length, resueltos: jugaron.filter((p) => p.rating > 0 || p.unrated).length };
  }

  return salida;
};

/** Lo que cambie del entreno se guarda como venga; la cuenta se hace con los dos documentos juntos. */
function resumenEntreno(docs: Record<string, unknown>) {
  const salida: RastrosServidor["entreno"] = {};

  const fechas = new Set(Object.keys(docs).map((k) => k.replace(/^entreno(-analisis)?:/, "")));

  for (const fecha of fechas) {
    const sesion = docs[`entreno:${fecha}`] as SesionEntreno | undefined;
    const analisis = (docs[`entreno-analisis:${fecha}`] as AnalisisEntreno | undefined) ?? null;

    const s: SesionEntreno = { objetivos: Array.isArray(sesion?.objetivos) ? sesion.objetivos : [], validaciones: sesion?.validaciones ?? {} };
    const a = analisis && Array.isArray(analisis.acciones) && Array.isArray(analisis.objetivosAnalizados) ? analisis : null;

    const acciones = accionesQueCuentan(s, a);
    const vigentes = sesionVigente(s, a).validaciones ?? {};

    salida[fecha] = { objetivos: s.objetivos.filter((o) => o.objetivo?.trim()).length, acciones: acciones.length, validadas: acciones.filter((x) => vigentes[x.id]).length };
  }

  return salida;
}

/**
 * Reúne los rastros de las últimas `DIAS_DE_RASTRO` semanas hasta `hoy`.
 * Lo que falle se queda vacío: la regla sin prueba deja la tarea como estaba.
 */
export async function reuneRastros(cliente: ClienteDatos, hoy: string): Promise<RastrosServidor> {
  const desde = new Date(Date.parse(`${hoy}T12:00:00Z`) - DIAS_DE_RASTRO * DIA).toISOString().slice(0, 10);

  const salida: RastrosServidor = { mirado: new Date().toISOString(), desde, sellos: {}, envios: [], valoraciones: {}, quiniela: {}, microsAbp: [], entreno: {}, abpJornadas: [] };

  const a = async (paso: () => Promise<void>) => {
    try {
      await paso();
    } catch (error) {
      console.error("[mis-tareas] rastro", error instanceof Error ? error.message : error);
    }
  };

  await Promise.all([
    a(async () => {
      for (const prefijo of PREFIJOS_SELLO) {
        for (const f of await filas(cliente.from(DOCS).select("key, updated_at").like("key", `${prefijo}%`).gte("updated_at", `${desde}T00:00:00Z`))) {
          if (f.updated_at) salida.sellos[String(f.key)] = String(f.updated_at);
        }
      }

      /* De cada día tocado, sus dos documentos: el análisis puede ser de hoy y la sesión de antes de `desde`. */
      const fechas = new Set(Object.keys(salida.sellos).flatMap((k) => k.match(/^entreno(?:-analisis)?:(\d{4}-\d{2}-\d{2})$/)?.[1] ?? []));
      const entreno: Record<string, string> = {};

      if (fechas.size) {
        const claves = [...fechas].flatMap((f) => [`entreno:${f}`, `entreno-analisis:${f}`]);

        for (const f of await filas(cliente.from(DOCS).select("key, updated_at").in("key", claves))) {
          if (f.updated_at) entreno[String(f.key)] = String(f.updated_at);
        }
      }

      salida.entreno = resumenEntreno(await docsSiCambian(cliente, entreno, (_, data) => data));
    }),

    a(async () => {
      const sellos: Record<string, string> = {};

      for (const f of await filas(cliente.from(DOCS).select("key, updated_at").in("key", [CLAVE_ENVIOS, "quiniela", "abp-microciclo"]))) {
        if (f.updated_at) sellos[String(f.key)] = String(f.updated_at);
      }

      const docs = await docsSiCambian(cliente, sellos, (clave, data) =>
        clave === CLAVE_ENVIOS ? enviosDe(data) : clave === "quiniela" ? resumenQuiniela(data) : resumenMicros(data),
      );

      salida.envios = (docs[CLAVE_ENVIOS] as RastrosServidor["envios"]) ?? [];
      salida.quiniela = (docs.quiniela as RastrosServidor["quiniela"]) ?? {};
      salida.microsAbp = (docs["abp-microciclo"] as RastrosServidor["microsAbp"]) ?? [];
    }),

    a(async () => {
      const [marca] = await filas(cliente.from("match_ratings").select("updated_at").eq("season", RATINGS_SEASON));

      if (!marca) return;

      const clave = `match_ratings:${RATINGS_SEASON}`;
      const sello = String(marca.updated_at ?? "");

      if (memoria.get(clave)?.sello !== sello) {
        const [fila] = await filas(cliente.from("match_ratings").select("data").eq("season", RATINGS_SEASON));

        memoria.set(clave, { sello, valor: resumenValoraciones(fila?.data) });
      }

      salida.valoraciones = (memoria.get(clave)?.valor as RastrosServidor["valoraciones"]) ?? {};
    }),

    a(async () => {
      salida.abpJornadas = await jornadasAbp();
    }),
  ]);

  return salida;
}
