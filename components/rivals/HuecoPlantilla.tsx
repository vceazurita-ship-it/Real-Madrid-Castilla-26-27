"use client";

/**
 * EL HUECO DE SU PLANTILLA (/rivals, 30/12/2026, idea de X aprobada por el
 * analista). Seis puestos con el percentil medio de sus jugadores en las 3-4
 * métricas clave, ponderado por minutos, frente a la categoría (Wyscout). El
 * más flojo, marcado con la métrica que lo hunde; al pincharlo, sus jugadores
 * de ese puesto y el enlace al duelo con el nuestro. Cuentas en
 * `lib/rivals/hueco-plantilla.ts`.
 */

import Link from "next/link";
import { useMemo, useState } from "react";

import { tinta } from "@/components/data/graficas";
import { Bloque, ESTADO, ORO_CP, Pastilla } from "@/components/ui/kit";
import { useAsoma } from "@/hooks/useAsoma";
import { useJugadoresCategoria } from "@/hooks/useJugadoresCategoria";
import {
  dueloDelPuesto,
  huecoDePlantilla,
  jugadoresDelEquipo,
  METRICAS_CLAVE,
  MINUTOS_CONTAR,
  MINUTOS_REFERENCIA,
  nombreMetrica,
  PUESTOS_FINOS,
  referenciasFinas,
  type PuestoFino,
} from "@/lib/rivals/hueco-plantilla";

const minutos = (m: number) => `${Math.round(m).toLocaleString("es-ES")}′`;

export function HuecoPlantilla(props: { equipo: string; nombreDe?: (wyscout: string) => string; abreJugador?: (wyscout: string) => (() => void) | null }) {
  const { caja, abierto } = useAsoma<HTMLDivElement>();
  return (
    <div ref={caja} className="mt-6 min-w-0">
      {abierto && props.equipo && <Franja {...props} />}
    </div>
  );
}

function Franja({ equipo, nombreDe, abreJugador }: { equipo: string; nombreDe?: (wyscout: string) => string; abreJugador?: (wyscout: string) => (() => void) | null }) {
  const todos = useJugadoresCategoria();
  const [elegidoAMano, setElegido] = useState<{ equipo: string; puesto: PuestoFino } | null>(null);
  const datos = useMemo(() => {
    if (!todos?.length) return null;
    const delEquipo = jugadoresDelEquipo(todos, equipo);
    if (!delEquipo.length) return null;
    return huecoDePlantilla(delEquipo, referenciasFinas(todos));
  }, [todos, equipo]);

  if (!datos?.hueco) return null;
  const hueco = datos.hueco;
  const elegido = elegidoAMano?.equipo === equipo ? elegidoAMano.puesto : hueco.puesto;
  const puesto = datos.puestos.find((p) => p.puesto === elegido) ?? hueco;
  const nombre = (w: string) => nombreDe?.(w) || w;
  const principal = puesto.jugadores[0];
  const duelo = dueloDelPuesto(puesto.puesto, principal?.lado ?? "C");
  const plural = PUESTOS_FINOS.find((p) => p.key === hueco.puesto)?.plural.toLowerCase() ?? hueco.label.toLowerCase();

  return (
    <Bloque
      id="x-idea-2136746780910059559-1"
      titulo="El hueco de su plantilla"
      frase={
        <>
          Su hueco: {plural}, P{Math.round(hueco.media ?? 0)} de media
          {hueco.peorMetrica ? ` (${hueco.peorMetrica.nombre.toLowerCase()}, P${Math.round(hueco.peorMetrica.media)})` : ""}
        </>
      }
      info={
        <>
          <p>
            Cada puesto, con el percentil medio de sus jugadores en sus métricas clave frente a los del mismo puesto de toda la categoría (Wyscout, esta temporada, con {MINUTOS_REFERENCIA}′ o más), ponderado por los minutos
            de cada uno. Cuenta quien lleva {MINUTOS_CONTAR}′ o más. P50 = la mediana de la categoría.
          </p>
          <p className="mt-2">
            Métricas: {PUESTOS_FINOS.map((p) => `${p.label.toLowerCase()}, ${METRICAS_CLAVE[p.key].map(nombreMetrica).join(", ").toLowerCase()}`).join("; ")}. El puesto sale de la primera sigla de Wyscout (donde más ha jugado).
          </p>
          <p className="mt-2">Se marca el puesto más bajo y la métrica que más lo hunde. Pincha un puesto para ver a sus jugadores.</p>
        </>
      }
    >
      <div className="grid min-w-0 gap-1.5">
        {datos.puestos.map((p) => {
          const on = p.puesto === puesto.puesto;
          const esHueco = p.puesto === hueco.puesto;
          const v = p.media === null ? null : Math.round(p.media);
          return (
            <button
              key={p.puesto}
              type="button"
              disabled={v === null}
              onClick={() => setElegido({ equipo, puesto: p.puesto })}
              aria-pressed={on}
              className={`grid min-w-0 grid-cols-[6.5rem_minmax(0,1fr)_2.75rem] items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] transition disabled:opacity-40 sm:grid-cols-[9rem_minmax(0,1fr)_3rem] ${on ? "bg-white/[0.07]" : "hover:bg-white/[0.04]"}`}
            >
              <span className="flex min-w-0 items-center gap-1.5 truncate text-white/85">
                {esHueco && <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: ESTADO.mal }} aria-label="El hueco" />}
                {p.label}
              </span>
              <span className="relative h-2.5 min-w-0 overflow-hidden rounded-full" style={{ background: tinta(0.08) }}>
                {v !== null && <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${v}%`, background: esHueco ? ESTADO.mal : on ? ORO_CP : tinta(0.45) }} />}
                <span className="absolute inset-y-0 left-1/2 w-px" style={{ background: tinta(0.5) }} aria-hidden />
              </span>
              <span className="text-right font-mono text-[12px] tabular-nums text-white/80">{v === null ? "—" : `P${v}`}</span>
            </button>
          );
        })}
      </div>

      {puesto.media !== null && (
        <div className="mt-3 min-w-0 rounded-xl border border-white/10 bg-white/[0.02] p-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-white">{PUESTOS_FINOS.find((x) => x.key === puesto.puesto)?.plural}</p>
            {puesto.peorMetrica && <Pastilla color={puesto.peorMetrica.media < 40 ? ESTADO.mal : ESTADO.neutro}>Lo más flojo: {puesto.peorMetrica.nombre.toLowerCase()} P{Math.round(puesto.peorMetrica.media)}</Pastilla>}
            <Link
              href={`/duelos?equipo=${encodeURIComponent(equipo)}&duelo=${duelo}`}
              className="ml-auto text-[12px] font-semibold text-[#C8A96B] underline-offset-2 hover:underline"
            >
              Ver el duelo con el nuestro ›
            </Link>
          </div>
          <ul className="mt-2 grid min-w-0 gap-1">
            {puesto.jugadores.map((j) => {
              const abre = abreJugador?.(j.jugador) ?? null;
              return (
                <li key={j.jugador} className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[12px]">
                  {abre ? (
                    <button type="button" onClick={abre} className="truncate font-medium text-white/90 underline-offset-2 hover:underline">
                      {nombre(j.jugador)}
                    </button>
                  ) : (
                    <span className="truncate font-medium text-white/90">{nombre(j.jugador)}</span>
                  )}
                  <span className="font-mono tabular-nums text-white/55">
                    P{Math.round(j.media ?? 0)} · {minutos(j.minutos)}
                  </span>
                  <span className="min-w-0 text-white/50">{j.metricas.map((m) => `${m.nombre.toLowerCase()} P${m.percentil}`).join(" · ")}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </Bloque>
  );
}
