"use client";

/**
 * Su pierna mala (02/01/2027, idea de X 2131412002589282592-1): la chapa del
 * pie junto al nombre del rival, la barra de sus remates con cada pierna y la
 * consigna («llévalo a su derecha»); y los colores del filtro «Pierna» del
 * campo. Las cuentas, en lib/duelos-pierna.ts.
 */
import { useMemo } from "react";

import { tinta } from "@/components/data/graficas";
import { ESTADO, InfoTip, Pastilla } from "@/components/ui/kit";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { CORTE_PIE, LETRA_PIE, MIN_REMATES_PIE, NOMBRE_PIE, consignaPierna, encajeEnBanda, pieDe, rematesConElPie, type Pie, type RematesPie } from "@/lib/duelos-pierna";
import type { JugadorDuelo } from "@/lib/duelos";
import { aObjetos, DOCS_OPTA, type TablaOpta } from "@/lib/opta";
import { casaEquipo, pistaDe, rematesDe } from "@/lib/opta-eventos";

/** Colores del filtro «Pierna» (categóricos, no de estado). */
export const COLOR_PIE: Record<Pie | "nada", string> = { Z: "#4F8FE8", D: "#E8772E", ambas: "#A78BFA", nada: "#8A94A3" };

/** Sus remates con cada pierna (Opta), por clave de jugador; null mientras no llegan. */
export function useRematesPie(equipo: string, jugadores: (JugadorDuelo | undefined)[]): { porClave: Map<string, RematesPie | null>; cargando: boolean; enOpta: boolean } {
  const { docs, cargando } = useDocsOpta<[TablaOpta, TablaOpta, TablaOpta]>(DOCS_OPTA.remates, DOCS_OPTA.jugadores, DOCS_OPTA.castilla);
  const [rematesT, jugadoresT, castillaT] = docs;
  const claves = jugadores.map((j) => j?.clave ?? "").join("|");
  return useMemo(() => {
    const porClave = new Map<string, RematesPie | null>();
    if (!rematesT || !equipo) return { porClave, cargando, enOpta: false };
    const remates = rematesDe(rematesT, pistaDe(aObjetos(jugadoresT), aObjetos(castillaT)));
    const equipos = [...new Map(remates.map((r) => [r.teamId, { teamId: r.teamId, equipo: r.equipo }])).values()];
    const id = casaEquipo(equipo, equipos);
    if (!id) return { porClave, cargando, enOpta: false };
    for (const j of jugadores) if (j) porClave.set(j.clave, rematesConElPie(remates, id, [j.wyscout?.jugador ?? "", j.nombre]));
    return { porClave, cargando, enOpta: true };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `claves` resume la lista de jugadores
  }, [rematesT, jugadoresT, castillaT, equipo, claves, cargando]);
}

/** La chapa junto al nombre: «Z · a pie cambiado». */
export function ChapaPierna({ j, hueco }: { j: JugadorDuelo; hueco?: string }) {
  const pie = pieDe(j.pie);
  if (!pie) return <Pastilla color={COLOR_PIE.nada} titulo="Ni Wyscout ni su hoja dicen su pie">pie ?</Pastilla>;
  const encaje = encajeEnBanda(pie, hueco);
  return (
    <Pastilla color={COLOR_PIE[pie]} titulo={`${NOMBRE_PIE[pie]} (${j.wyscout?.pie ? "Wyscout" : "su hoja de Plantillas rivales"})${encaje ? ` · en su banda, a pie ${encaje}` : ""}`}>
      {LETRA_PIE[pie]}
      {encaje ? ` · pie ${encaje}` : ""}
    </Pastilla>
  );
}

/** Debajo del nombre: el reparto de sus remates con el pie y la consigna (o el aviso). */
export function PiernaRemates({ j, remates, cargando, enOpta }: { j: JugadorDuelo; remates: RematesPie | null | undefined; cargando: boolean; enOpta: boolean }) {
  const pie = pieDe(j.pie);
  const r = remates ?? null;
  const c = consignaPierna(pie, r);
  const pIzq = r && r.total ? r.izq / r.total : 0;
  return (
    <div className="mt-1 w-full min-w-0 max-w-[16rem]" onClick={(e) => e.stopPropagation()}>
      {r && r.total > 0 ? (
        <>
          <div className="flex h-2 w-full overflow-hidden rounded-full" role="img" aria-label={`Remates con el pie: ${r.izq} con la izquierda y ${r.der} con la derecha`} style={{ background: tinta(0.08) }}>
            <div style={{ width: `${pIzq * 100}%`, background: COLOR_PIE.Z }} />
            <div style={{ width: `${(1 - pIzq) * 100}%`, background: COLOR_PIE.D }} />
          </div>
          <p className="mt-0.5 flex justify-between gap-2 font-mono text-[11px] tabular-nums text-white/60">
            <span>Izq. {r.izq}</span>
            <span>{r.total} remates</span>
            <span>Dcha. {r.der}</span>
          </p>
        </>
      ) : (
        <p className="text-[11px] text-white/50">{cargando ? "Leyendo sus remates de Opta…" : !enOpta ? "Su equipo no sale en los remates de Opta" : r ? "Sin remates con el pie en Opta" : "No lo encuentro entre los rematadores de Opta"}</p>
      )}
      <div className="mt-1 flex flex-wrap items-center gap-1">
        {c.tipo === "consigna" ? (
          <Pastilla color={ESTADO.bien} fuerte>{c.texto}</Pastilla>
        ) : c.tipo === "aviso" ? (
          <Pastilla color={ESTADO.medio} titulo={c.texto}>Wyscout y Opta no casan</Pastilla>
        ) : (
          <span className="text-[11px] text-white/55">{c.texto}</span>
        )}
        {c.tipo === "consigna" && c.tendencia && <Pastilla color={ESTADO.neutro} titulo={`Menos de ${MIN_REMATES_PIE} remates con el pie en Opta: la consigna sale sólo del pie de Wyscout`}>tendencia</Pastilla>}
        <InfoTip etiqueta="Cómo se lee: su pierna mala">
          La chapa es su pie dominante según Wyscout (columna «pie»; si no tiene fila, la de su hoja de Plantillas rivales): Z zurdo, D diestro, Z/D las dos. «Pie natural» = diestro en la derecha o zurdo en la izquierda del hueco que ocupa en su once; «cambiado», al revés. La barra: sus remates de la temporada en Opta con la izquierda (azul) y con la derecha (naranja), sin cabeza ni penaltis. La consigna sale del pie de Wyscout; si tiene {MIN_REMATES_PIE} remates o más y el {Math.round(CORTE_PIE * 100)} % o más son con la otra pierna, no hay consigna: sale el aviso de que las dos fuentes no casan.
        </InfoTip>
      </div>
      {c.tipo === "aviso" && <p className="mt-0.5 text-[11px] leading-snug text-white/65">{c.texto}</p>}
    </div>
  );
}
