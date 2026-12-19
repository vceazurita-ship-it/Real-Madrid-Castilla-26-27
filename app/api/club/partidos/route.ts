/**
 * LOS PARTIDOS DE LA CASA (19/12/2026): primer equipo, Real Madrid C y
 * Juvenil A, de la web oficial del club (lib/club/partidos-casa.ts).
 *
 * GET → { actualizado, partidos: PartidoCasa[] } de toda la temporada. Se
 * guarda en memoria 3 horas (la temporada entera son 4 consultas al club de
 * unos segundos cada una); si el club no contesta, se sirve lo último que se
 * leyó. Si un tramo falla, se sirven los demás y se dice en `incompleto`.
 * El RM C toma día y hora del PDF semanal de la RFEF (lib/club/horarios-rfef.ts).
 */
import { NextResponse } from "next/server";

import { horariosRmcRfef } from "@/lib/club/horarios-rfef";
import { conHorariosRfef, traeTramo, tramosDeTemporada, type PartidoCasa } from "@/lib/club/partidos-casa";

const VALE_MS = 3 * 3_600_000;

type Leido = { leidoEn: number; partidos: PartidoCasa[]; incompleto: boolean };

let guardado: Leido | null = null;
let enVuelo: Promise<Leido> | null = null;

async function lee(): Promise<Leido> {
  const [rfef, ...tramos] = await Promise.allSettled([horariosRmcRfef(), ...tramosDeTemporada().map(([a, b]) => traeTramo(a, b))]);
  const partidos = conHorariosRfef(
    tramos.flatMap((t) => (t.status === "fulfilled" ? (t.value as PartidoCasa[]) : [])),
    rfef.status === "fulfilled" ? (rfef.value as Awaited<ReturnType<typeof horariosRmcRfef>>) : [],
  );
  const incompleto = tramos.some((t) => t.status === "rejected");
  if (!partidos.length) throw new Error("el calendario del club no ha contestado");
  const unicos = [...new Map(partidos.map((p) => [p.id, p])).values()].sort((a, b) => `${a.fecha}${a.hora}`.localeCompare(`${b.fecha}${b.hora}`));
  guardado = { leidoEn: Date.now(), partidos: unicos, incompleto };
  return guardado;
}

export async function GET() {
  try {
    if (!guardado || Date.now() - guardado.leidoEn > VALE_MS) {
      enVuelo ??= lee().finally(() => {
        enVuelo = null;
      });
      await enVuelo;
    }
  } catch (error) {
    if (!guardado) return NextResponse.json({ error: error instanceof Error ? error.message : "sin calendario" }, { status: 502 });
  }
  const g = guardado!;
  return NextResponse.json(
    { actualizado: new Date(g.leidoEn).toISOString(), incompleto: g.incompleto, partidos: g.partidos },
    { headers: { "Cache-Control": "private, max-age=600" } },
  );
}
