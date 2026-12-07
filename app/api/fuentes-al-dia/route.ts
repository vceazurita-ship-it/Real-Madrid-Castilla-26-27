/**
 * ¿QUÉ PROVEEDOR TIENE YA NUESTRO ÚLTIMO PARTIDO? (07/12/2026)
 *
 * Ver lib/fuentes-al-dia.ts. Ligero a propósito: el sello de opta:partidos (sin
 * bajarlo), el archivo del directo (pocas decenas de KB) y, de Wyscout, sólo
 * la fecha del último partido del Castilla en public/data/analisis.json, leída
 * una vez por proceso. La respuesta se guarda cinco minutos.
 */

import { readFile, stat } from "node:fs/promises";
import path from "node:path";

import { NextResponse } from "next/server";

import { fechasDeDocs, readDoc } from "@/lib/docStore";
import type { FuenteDatos, FuentesAlDia } from "@/lib/fuentes-al-dia";

export const dynamic = "force-dynamic";

const CASTILLA_OPTA = "Real Madrid II";
const CASTILLA_WYSCOUT = "Real Madrid Castilla";
const CADA_MS = 5 * 60_000;

let guardado: { en: number; valor: FuentesAlDia } | null = null;
let wyscout: { mtime: number; hasta: string | null } | null = null;

const diaMadrid = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });

async function hastaWyscout(): Promise<string | null> {
  const fichero = path.join(process.cwd(), "public", "data", "analisis.json");
  try {
    const { mtimeMs } = await stat(fichero);
    if (wyscout && wyscout.mtime === mtimeMs) return wyscout.hasta;
    const datos = JSON.parse(await readFile(fichero, "utf8")) as { partidos?: { fecha?: string; equipo?: string }[] };
    let hasta: string | null = null;
    for (const p of datos.partidos ?? []) {
      if (p.equipo === CASTILLA_WYSCOUT && p.fecha && (!hasta || p.fecha > hasta)) hasta = p.fecha.slice(0, 10);
    }
    wyscout = { mtime: mtimeMs, hasta };
    return hasta;
  } catch {
    return wyscout?.hasta ?? null;
  }
}

type PartidoArchivo = { fecha?: string; equipos?: string[]; goles?: (number | null)[]; estado?: string };
type PartidoCal = { jornada?: number; cuando?: string; local?: string; visitante?: string };

async function calcula(): Promise<FuentesAlDia> {
  const [archivo, sellos, hastaW, calendario] = await Promise.all([
    readDoc<{ partidos?: PartidoArchivo[] }>("opta:directo:archivo").catch(() => ({ data: null })),
    fechasDeDocs(["opta:partidos"]).catch(() => ({}) as Record<string, string | null>),
    hastaWyscout(),
    readDoc<{ partidos?: PartidoCal[] }>("castilla:calendario").catch(() => ({ data: null })),
  ]);

  const nuestros = (archivo.data?.partidos ?? [])
    .filter((p) => (p.equipos ?? []).includes(CASTILLA_OPTA) && /played|full/i.test(String(p.estado ?? "")) && p.fecha)
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
  const u = nuestros[0];

  const bajadoOpta = sellos["opta:partidos"] ? diaMadrid(sellos["opta:partidos"] as string) : null;
  /* Lo que trae opta:partidos: hasta el día anterior a su descarga (un partido acaba como muy tarde a medianoche). */
  const hastaOpta = bajadoOpta
    ? (nuestros.find((p) => String(p.fecha).slice(0, 10) < bajadoOpta)?.fecha ?? null)
    : null;

  if (!u) return { ultimo: null, hasta: { wyscout: hastaW, opta: hastaOpta ? String(hastaOpta).slice(0, 10) : null }, pendientes: [] };

  const fecha = String(u.fecha).slice(0, 10);
  const [local, visitante] = u.equipos ?? ["", ""];
  const rival = local === CASTILLA_OPTA ? visitante : local;
  const cal = (calendario.data?.partidos ?? []).find((p) => {
    if (!p.cuando) return false;
    return Math.abs(Date.parse(`${p.cuando.slice(0, 10)}T12:00:00Z`) - Date.parse(`${fecha}T12:00:00Z`)) <= 86_400_000;
  });
  const marcador = `${local} ${u.goles?.[0] ?? "?"}-${u.goles?.[1] ?? "?"} ${visitante}`;

  const hasta: Record<FuenteDatos, string | null> = { wyscout: hastaW, opta: hastaOpta ? String(hastaOpta).slice(0, 10) : null };
  /* Wyscout pone su fecha de partido; ±1 día por el huso. */
  const tiene = (h: string | null) => Boolean(h) && Date.parse(`${h}T12:00:00Z`) >= Date.parse(`${fecha}T12:00:00Z`) - 86_400_000;
  const pendientes = (["wyscout", "opta"] as FuenteDatos[]).filter((f) => !tiene(hasta[f]));

  return { ultimo: { fecha, jornada: cal?.jornada ?? null, rival, marcador }, hasta, pendientes };
}

export async function GET() {
  try {
    if (!guardado || Date.now() - guardado.en > CADA_MS) guardado = { en: Date.now(), valor: await calcula() };
    return NextResponse.json({ ok: true, ...guardado.valor });
  } catch (error) {
    console.error("[fuentes-al-dia]", error);
    return NextResponse.json({ ok: false, ultimo: null, hasta: { wyscout: null, opta: null }, pendientes: [] });
  }
}
