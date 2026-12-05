"use client";

/*
| «DATOS DE: TODA LA TEMPORADA / UN PARTIDO» (05/12/2026)
|
| El analista: «no veo cómo hacer de un partido en lugar del sumatorio de
| todos». Un selector arriba del Área de mejora: con un partido, los bloques
| de Opta (su puesto en Primera RFEF o en la élite, y la parte de Opta del cara
| a cara) usan sus cifras de ESE partido, por 90′, colocadas entre las mismas
| poblaciones de temporada. Wyscout sólo trae la temporada acumulada: lo suyo
| no cambia, y se dice.
|
| El partido va en la dirección (?ppo=<partido>): empieza por «pp», así que la
| ficha lo conserva al abrir (app/individual/page.tsx).
*/

import { useMemo, useState } from "react";
import { CalendarRange } from "lucide-react";

import { useDocsOpta } from "@/hooks/useDocsOpta";
import { CASTILLA_OPTA, DOCS_OPTA, aObjetos, num, type TablaOpta } from "@/lib/opta";
import { fechaCorta, partidosDe } from "@/lib/opta-analisis";
import { partidosJugador } from "@/lib/opta-jugador";
import { casaOpta, type FilaOpta } from "@/lib/opta-ficha";

/** Por debajo de esto, un partido es muestra corta (igual que en «Partido a partido»). */
export const CORTA_PARTIDO = 45;
/**
 * Por debajo de esto no hay con qué comparar (05/12/2026, el analista: «sale
 * desconfigurado»): con 9′ sólo quedaba «Toques» con volumen, percentil medio
 * 100, el cara a cara sin radiografía y el jugador en una esquina del mapa. Se
 * puede elegir, pero los bloques siguen con la temporada y se dice.
 */
export const MIN_PARTIDO = 30;

export type PartidoElegido = { partido: string; fila: FilaOpta; min: number; etiqueta: string; corto: string; corta: boolean; sinMuestra: boolean };

const PARAM = "ppo";

function leePartido() {
  if (typeof window === "undefined") return "";
  return new URLSearchParams(window.location.search).get(PARAM) ?? "";
}

function escribePartido(v: string) {
  try {
    const url = new URL(window.location.href);
    if (v) url.searchParams.set(PARAM, v);
    else url.searchParams.delete(PARAM);
    window.history.replaceState(window.history.state, "", url.toString());
  } catch {
    /* sin dirección: sólo se pierde poder compartirlo */
  }
}

/** Sus partidos con Opta (del más reciente al primero) y el elegido. */
export function usePartidoElegido(nombre: string, apodo?: string) {
  const [pedido, setPedido] = useState(leePartido);
  const {
    docs: [tJug, tCas, tPar],
  } = useDocsOpta<[TablaOpta, TablaOpta, TablaOpta]>(DOCS_OPTA.jugadores, DOCS_OPTA.castillaPartidos, DOCS_OPTA.partidos);

  const partidos = useMemo(() => {
    const jug = aObjetos(tJug) as FilaOpta[];
    const cas = aObjetos(tCas) as FilaOpta[];
    if (!jug.length || !cas.length) return [];
    const yo = casaOpta(nombre, apodo, jug.filter((f) => f.teamId === CASTILLA_OPTA));
    if (!yo) return [];
    /* La jornada: el k-ésimo partido del Castilla por fecha (Opta no la trae), con el rival. */
    const jornadas = new Map(partidosDe(aObjetos(tPar) as FilaOpta[], CASTILLA_OPTA).map((p, i) => [String(p.fila.partido ?? ""), { jornada: i + 1, rival: p.rival }]));
    return partidosJugador(cas, String(yo.playerId ?? ""), null)
      .map((p): PartidoElegido => {
        const j = jornadas.get(p.partido);
        const rival = j?.rival || p.rival || "rival";
        const min = Math.round(p.min);
        return {
          partido: p.partido,
          fila: p.fila as FilaOpta,
          min,
          corta: min < CORTA_PARTIDO,
          sinMuestra: min < MIN_PARTIDO,
          corto: `${j ? `J${j.jornada} · ` : ""}${rival}`,
          etiqueta: `${j ? `J${j.jornada} · ` : ""}${fechaCorta(p.fecha)} · ${rival} · ${min}′${min < MIN_PARTIDO ? " · pocos minutos" : min < CORTA_PARTIDO ? " · muestra corta" : ""}`,
        };
      })
      .filter((p) => (num(p.fila.Min) ?? 0) > 0)
      .reverse();
  }, [tJug, tCas, tPar, nombre, apodo]);

  const elegido = partidos.find((p) => p.partido === pedido) ?? null;
  const elige = (v: string) => {
    setPedido(v);
    escribePartido(v);
  };
  /* El que va a los bloques: con menos de MIN_PARTIDO, ninguno (siguen con la temporada). */
  const usado = elegido && !elegido.sinMuestra ? elegido : null;
  return { partidos, elegido, usado, elige };
}

/** El selector, con lo que cambia y lo que no. */
export function DatosDePartido({ partidos, elegido, elige }: Pick<ReturnType<typeof usePartidoElegido>, "partidos" | "elegido" | "elige">) {
  if (!partidos.length) return null;
  return (
    <section className="min-w-0 rounded-2xl border border-[#C8A96B]/35 bg-[#C8A96B]/[0.06] p-3 sm:p-4" data-export-hide>
      <label className="flex min-w-0 flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
        <span className="flex shrink-0 items-center gap-1.5 text-sm font-semibold text-white">
          <CalendarRange size={16} className="text-[#C8A96B]" aria-hidden /> Datos de
        </span>
        <select
          value={elegido?.partido ?? ""}
          onChange={(e) => elige(e.target.value)}
          className="min-h-[40px] w-full min-w-0 rounded-xl border border-white/15 bg-white/[0.04] px-3 text-sm text-white sm:max-w-md"
        >
          <option value="">Toda la temporada (suma de todos sus partidos)</option>
          {partidos.map((p) => (
            <option key={p.partido} value={p.partido}>
              {p.etiqueta}
            </option>
          ))}
        </select>
      </label>
      <p className="mt-2 text-[12px] leading-snug text-white/60">
        {elegido?.sinMuestra ? (
          <>
            En <b className="text-white">{elegido.corto}</b> jugó {elegido.min}′: con tan pocos minutos no hay muestra para compararle (una sola acción haría de él el mejor o el peor). Los bloques siguen con <b className="text-white">toda la temporada</b>. Elige un partido de {MIN_PARTIDO}′ o más.
          </>
        ) : elegido ? (
          <>
            Con <b className="text-white">{elegido.etiqueta}</b>: el bloque de Opta y la parte de Opta del cara a cara con la élite usan sus cifras de ese partido (por 90′), colocadas entre las mismas temporadas de siempre.
            {elegido.corta ? " Menos de 45′: muestra corta, una acción mueve mucho la cifra." : ""} Lo de Wyscout (la radiografía de arriba, lo que le distingue y la élite de su edad) sigue siendo de toda la temporada: Wyscout no da partidos sueltos.
          </>
        ) : (
          <>Elige un partido para ver el bloque de Opta y el cara a cara con la élite sólo con ese partido. Para comparar dos partidos suyos o con otro jugador en un partido concreto, el bloque «Partido a partido», más abajo.</>
        )}
      </p>
    </section>
  );
}
