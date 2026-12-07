"use client";

/*
| LA QUINIELA EN DIRECTO, CON OPTA (07/12/2026).
|
| El analista: «igual que tenemos el directo de los partidos en la sala de
| vídeo y el directo, que la quiniela se actualice a la vez». Mientras se juega
| la jornada se lee cada minuto el índice del día `opta:directo` —el mismo que
| la pestaña Directo, unos pocos KB— y cada partido enseña su marcador y cómo
| va el 1-X-2. Es sólo vista: el signo de la quiniela lo escribe el ordenador
| del club en cuanto Opta da el partido por acabado y los goles cuadran
| (scripts/opta-directo-vigia.cjs → quiniela-resultados.cjs --solo-opta).
*/

import { useEffect, useMemo, useState } from "react";

import { traeOpta } from "@/lib/opta";
import { resultadosDeOpta, vivoDeOpta, type PartidoOpta, type VivoOpta } from "@/lib/quiniela/opta";

const CADA_MS = 60_000;

export function useVivoOpta(jornada: number, activo: boolean) {
  const [delDia, setDelDia] = useState<PartidoOpta[]>([]);
  const [vuelta, setVuelta] = useState(0);

  useEffect(() => {
    if (!activo) return;
    const t = window.setInterval(() => {
      if (document.visibilityState === "visible") setVuelta((n) => n + 1);
    }, CADA_MS);
    return () => window.clearInterval(t);
  }, [activo]);

  useEffect(() => {
    if (!activo) return;
    let vivo = true;
    void traeOpta<{ partidos?: PartidoOpta[] }>("opta:directo").then((i) => {
      if (vivo) setDelDia(i?.partidos ?? []);
    });
    return () => {
      vivo = false;
    };
  }, [activo, vuelta]);

  return useMemo(() => (activo ? vivoDeOpta(jornada, delDia) : []), [activo, jornada, delDia]);
}

/*
| EL MARCADOR DE OPTA DE CADA PARTIDO YA JUGADO (07/12/2026, jueces: «cuando ya
| se jugó, el marcador de Opta al lado»). Se lee una vez el archivo del directo
| (`opta:directo:archivo`) y sólo si la jornada ya ha empezado. Devuelve, por
| partido del calendario, su marcador («2-1») y cuándo se jugó.
*/
export function useMarcadoresOpta(jornada: number, activo: boolean) {
  const [archivo, setArchivo] = useState<PartidoOpta[] | null>(null);
  useEffect(() => {
    if (!activo) return;
    let vivo = true;
    void traeOpta<{ partidos?: PartidoOpta[] }>("opta:directo:archivo").then((d) => {
      if (vivo) setArchivo(d?.partidos ?? []);
    });
    return () => {
      vivo = false;
    };
  }, [activo]);
  return useMemo(() => (activo && archivo ? resultadosDeOpta(jornada, archivo) : []), [activo, archivo, jornada]);
}

/** El chip de un partido: «● En juego · 1-0 · va 1». Nada si Opta no lo tiene hoy. */
export function ChipVivo({ vivo, resultado }: { vivo: VivoOpta | null | undefined; resultado: string | null }) {
  if (!vivo) return null;
  /* Con el resultado ya puesto en la quiniela, el chip sólo diría lo mismo. */
  if (resultado && vivo.estado === "final") return null;

  if (vivo.estado === "por empezar") {
    return vivo.hora && vivo.hora !== "00:00" ? (
      <p className="mt-1.5 text-[12px] text-white/50">Hoy a las {vivo.hora} · Opta</p>
    ) : null;
  }

  const enJuego = vivo.estado === "en juego";

  return (
    <p
      className={`mt-1.5 inline-flex flex-wrap items-center gap-x-1.5 rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums ${
        enJuego ? "bg-rose-500/15 text-rose-200" : "bg-emerald-400/10 text-emerald-200"
      }`}
      title="Marcador de Opta, el mismo del directo; se lee cada minuto"
    >
      {enJuego && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-400" aria-hidden />}
      <span>{enJuego ? "En juego" : vivo.estado === "comprobando" ? "Final, comprobando goles" : "Final"}</span>
      <span>· {vivo.marcador}</span>
      {vivo.va && <span className="font-normal opacity-80">· {enJuego ? "va" : "sale"} {vivo.va}</span>}
    </p>
  );
}
