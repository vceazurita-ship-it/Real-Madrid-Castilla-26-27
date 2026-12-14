"use client";

/*
| EL VÍDEO DE UNA ACCIÓN POR SU MINUTO (14/12/2026, jueces, tercera vuelta).
|
| «Acción a acción · las 6» sólo abría la pizarra cuando la acción aún no tenía
| su corte (Hudl u Opta). Con el vídeo de cada parte que el ordenador del club
| pide a Opta (`opta:video-partes`, ver components/data/VideoTramo.tsx), aquí
| se abre ese minuto del partido: desde unos segundos antes del minuto de la
| hoja hasta medio minuto después. Sin vídeo vigente para el partido, nada.
*/

import { VerTramoSeguido, type SegmentoTramo, type VideoPartes } from "@/components/data/VideoTramo";
import type { PartidoOpta } from "@/lib/opta-respaldo/tipos";

/** El partido de Opta de una jornada de liga (el respaldo trae la jornada por orden de fecha). */
export function partidoOptaDeJornada(partidos: PartidoOpta[], jornada: number | null | undefined): string | null {
  if (jornada == null) return null;
  return partidos.find((p) => p.jornada === jornada)?.partido ?? null;
}

/** El trozo de vídeo de ese minuto: del segundo 0 del minuto (−5 s) al 30 del siguiente. */
export function segmentoDelMinuto(doc: VideoPartes | null, partidoOpta: string | null, parte: number | null, minuto: number | null): SegmentoTramo[] {
  if (!doc || !partidoOpta || minuto == null) return [];
  const partes = doc.partidos?.[partidoOpta]?.partes;
  if (!partes) return [];
  const k = parte ?? (minuto > 45 ? 2 : 1);
  const v = partes[String(k)];
  if (!v?.url) return [];
  const inicio = Math.max(0, (minuto - 1) * 60 - v.desde - 5);
  const fin = Math.min(v.duracion, minuto * 60 - v.desde + 30);
  if (!(fin > inicio)) return [];
  return [{ parte: k, url: v.url, inicio, fin, caduca: v.caduca, etiqueta: `${k}.ª parte · ${minuto}′` }];
}

export function VideoPorMinuto({
  doc,
  partidoOpta,
  parte,
  minuto,
  titulo,
}: {
  doc: VideoPartes | null;
  partidoOpta: string | null;
  parte: number | null;
  minuto: number | null;
  titulo: string;
}) {
  const segmentos = segmentoDelMinuto(doc, partidoOpta, parte, minuto);
  if (!segmentos.length) return null;
  return <VerTramoSeguido segmentos={segmentos} titulo={titulo} rotulo={`Ver vídeo · ${minuto}′`} />;
}

/** Para `AccionesDelPartido`: el vídeo de Opta del minuto de cada acción de liga («J16»). */
export function videoPorMinutoDe(doc: VideoPartes | null, partidos: PartidoOpta[], rotulo: (a: { jornada: string; rival: string; minuto: number }) => string) {
  if (!doc || !partidos.length) return undefined;
  return function VideoDeAccion(a: { jornada: string; rival: string; fila: { parte: number; minuto: number } }) {
    const n = /^J(\d+)$/i.exec(a.jornada.trim())?.[1];
    const partido = partidoOptaDeJornada(partidos, n ? Number(n) : null);
    return (
      <VideoPorMinuto
        doc={doc}
        partidoOpta={partido}
        parte={a.fila.parte === 1 || a.fila.parte === 2 ? a.fila.parte : null}
        minuto={Number.isFinite(a.fila.minuto) ? a.fila.minuto : null}
        titulo={rotulo({ jornada: a.jornada, rival: a.rival, minuto: a.fila.minuto })}
      />
    );
  };
}
