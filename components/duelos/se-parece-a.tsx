"use client";

/**
 * SE PARECE A… (/duelos, 30/12/2026, idea de X aprobada por el analista).
 * Para cada jugador suyo del duelo, los dos más parecidos de su puesto entre
 * los rivales que ya nos hemos encontrado esta temporada (perfil de
 * percentiles de Wyscout), en qué coinciden y qué los separa, y lo que hizo
 * aquel contra nosotros frente a su media (Opta), con enlace a ese partido.
 * Cuentas en `lib/duelos-parecidos.ts`.
 */

import Link from "next/link";
import { useMemo } from "react";

import { InfoTip } from "@/components/ui/kit";
import { useAsoma } from "@/hooks/useAsoma";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import type { FilaJugador } from "@/lib/data-analisis/leer";
import type { JugadorDuelo } from "@/lib/duelos";
import {
  COINCIDEN,
  contraNosotros,
  MINUTOS_CONTRA_MIN,
  MINUTOS_MEDIA_MIN,
  MINUTOS_PARECIDO,
  parecidos,
  partidosContraCastilla,
  varaPorPuesto,
  type ContraNosotros,
  type Parecido,
} from "@/lib/duelos-parecidos";
import { aObjetos, CASTILLA_OPTA, DOCS_OPTA, type TablaOpta } from "@/lib/opta";
import { casaEquipo } from "@/lib/opta-eventos";
import { asignaPerfiles } from "@/lib/rivals/perfil-wyscout";

const coma = (v: number, d: number) => v.toFixed(d).replace(".", ",");
const diaMes = (f: string) => (/^\d{4}-\d{2}-\d{2}/.test(f) ? `${f.slice(8, 10)}/${f.slice(5, 7)}` : "");

export function SeParece({ jugadores, todos }: { jugadores: JugadorDuelo[]; todos: FilaJugador[] }) {
  const { caja, abierto } = useAsoma<HTMLDivElement>();
  const conFila = jugadores.filter((j) => j.wyscout);
  if (!conFila.length || !todos.length) return null;
  return (
    <div ref={caja} className="min-w-0" onClick={(e) => e.stopPropagation()}>
      {abierto && <Lista jugadores={conFila} todos={todos} />}
    </div>
  );
}

function Lista({ jugadores, todos }: { jugadores: JugadorDuelo[]; todos: FilaJugador[] }) {
  const { docs } = useDocsOpta<[TablaOpta, TablaOpta, TablaOpta]>(DOCS_OPTA.equipos, DOCS_OPTA.partidos, DOCS_OPTA.jugadoresPartidos);
  const [tEquipos, tPartidos, tJp] = docs;
  const equipos = useMemo(() => aObjetos(tEquipos).map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") })), [tEquipos]);
  const contra = useMemo(() => partidosContraCastilla(aObjetos(tPartidos), CASTILLA_OPTA), [tPartidos]);
  const filasJp = useMemo(() => aObjetos(tJp), [tJp]);
  const vara = useMemo(() => varaPorPuesto(todos), [todos]);
  /* Los equipos de Wyscout que ya se han cruzado con el Castilla en Opta. */
  const enfrentados = useMemo(() => {
    if (!equipos.length || !contra.size) return [];
    const nombres = [...new Set(todos.filter((j) => j.temporada === "actual").map((j) => j.equipo))];
    return nombres.filter((n) => {
      const id = casaEquipo(n, equipos);
      return Boolean(id && contra.has(id));
    });
  }, [todos, equipos, contra]);

  const filas = useMemo(
    () =>
      jugadores
        .map((j) => ({ j, lista: j.wyscout ? parecidos(j.wyscout, todos, enfrentados, vara) : [] }))
        .filter((x) => x.lista.length),
    [jugadores, todos, enfrentados, vara],
  );

  const contraDe = (p: Parecido): ContraNosotros | null => {
    const tid = casaEquipo(p.fila.equipo, equipos);
    const suyos = tid ? contra.get(tid) : undefined;
    if (!tid || !suyos || !filasJp.length) return null;
    const delEquipo = [...new Map(filasJp.filter((f) => String(f.teamId ?? "") === tid).map((f) => [String(f.playerId ?? ""), { jugador: String(f.jugador ?? ""), id: String(f.playerId ?? "") }])).values()];
    const m = asignaPerfiles([{ JUGADOR: p.fila.jugador, "NOMBRE DEPORTIVO": p.fila.jugador }], delEquipo, () => "x").get("x");
    return m ? contraNosotros(m.id, filasJp, suyos) : null;
  };

  if (!filas.length) return null;
  return (
    <div id="x-idea-2137577243610104283-1" className="mt-3 min-w-0 rounded-xl border border-white/[0.08] bg-white/[0.02] p-2.5">
      <div className="flex items-center gap-1">
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#C8A96B]">Se parece a…</p>
        <InfoTip etiqueta="Cómo se lee: se parece a">
          <p>
            Los dos jugadores más parecidos de su mismo puesto entre los rivales que el Castilla ya se ha encontrado esta temporada ({enfrentados.length} equipos), con {MINUTOS_PARECIDO}′ o más. El perfil son sus percentiles por 90 en las
            métricas con lectura de su puesto (las de la radiografía), contra los de su puesto en la categoría (Wyscout). La distancia es la media cuadrática de las diferencias, en puntos de percentil: 0 = idénticos.
          </p>
          <p className="mt-2">
            Coinciden: las {COINCIDEN} métricas más cercanas; separa: la más lejana. Contra nosotros (Opta): remates, xG y ocasiones creadas de ese partido llevados a 90′ frente a su media por 90 en el resto (si jugó {MINUTOS_CONTRA_MIN}′ o más
            y su media sale de {MINUTOS_MEDIA_MIN}′). ▲/▼ cuando se aparta un 30 % o más.
          </p>
        </InfoTip>
      </div>
      <div className="mt-1.5 grid min-w-0 gap-2.5">
        {filas.map(({ j, lista }) => (
          <div key={j.clave} className="min-w-0">
            {filas.length > 1 && <p className="text-[11px] font-semibold text-white/70">{j.corto ?? j.nombre}</p>}
            <ul className="grid min-w-0 gap-1.5">
              {lista.map((p) => {
                const c = contraDe(p);
                return (
                  <li key={p.fila.jugador + p.fila.equipo} className="min-w-0 text-[12px] leading-snug">
                    <p className="min-w-0">
                      <b className="font-semibold text-white/90">{p.fila.jugador}</b> <span className="text-white/50">({p.fila.equipo})</span>{" "}
                      <span className="font-mono text-[11px] tabular-nums text-white/45">a {Math.round(p.distancia)} pts</span>
                    </p>
                    <p className="text-white/60">
                      Coinciden en {p.coinciden.map((x) => x.nombre.toLowerCase()).join(", ")}
                      {p.separa ? ` · les separa ${p.separa.nombre.toLowerCase()} (P${p.separa.suyo} frente a P${p.separa.otro})` : ""}
                    </p>
                    {c && (
                      <p className="text-white/60">
                        Contra nosotros ({diaMes(c.fecha)}, {c.minutos}′):{" "}
                        {c.cifras.map((x, i) => {
                          const sube = x.por90 >= x.media90 * 1.3 && x.ese > 0;
                          const baja = x.media90 > 0 && x.por90 <= x.media90 * 0.7;
                          return (
                            <span key={x.nombre} className="font-mono tabular-nums">
                              {i > 0 && " · "}
                              {x.nombre.toLowerCase()} {coma(x.ese, x.decimales === 2 ? 2 : 0)}
                              {sube ? " ▲" : baja ? " ▼" : ""} <span className="text-white/40">(media {coma(x.media90, x.decimales)} por 90′)</span>
                            </span>
                          );
                        })}{" "}
                        <Link href={`/directo?partido=${encodeURIComponent(c.partido)}`} className="whitespace-nowrap font-semibold text-[#C8A96B] underline-offset-2 hover:underline">
                          Ver el partido ›
                        </Link>
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
