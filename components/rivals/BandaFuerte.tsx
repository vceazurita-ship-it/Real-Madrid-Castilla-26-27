"use client";

/**
 * SI LE TAPAMOS SU BANDA FUERTE (Cómo juega, 30/12/2026, idea de X aprobada
 * por el analista): sus partidos partidos en dos según cuánto cargó su banda
 * fuerte, y qué cambia en lo que genera y en el resultado. Cuentas en
 * lib/rivals/banda-fuerte.ts.
 */
import { useMemo } from "react";

import { Bloque, ESTADO, ORO_CP, Pastilla } from "@/components/ui/kit";
import { usePartidosLado, type PartidoRival } from "@/components/rivals/LineasRivalSala";
import { bandaFuerte, fraseBanda, NOMBRE_BANDA, type GrupoBanda } from "@/lib/rivals/banda-fuerte";

const uno = (v: number) => v.toLocaleString("es-ES", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const dos = (v: number) => v.toLocaleString("es-ES", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const pc = (v: number) => `${Math.round(v * 100)} %`;
const fechaCorta = (f: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(f);
  return m ? `${m[3]}/${m[2]}` : f;
};
const contraCorto = (n: string) => (n === "Real Madrid II" ? "Castilla" : n);

const CARRIL = ["izquierda", "centro", "derecha"];

function Grupo({ titulo, g, color }: { titulo: string; g: GrupoBanda; color: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
      <p className="flex items-center gap-1.5 text-[12px] font-semibold text-white">
        <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: color }} aria-hidden />
        {titulo} <span className="font-mono text-[11px] font-normal text-white/50">({g.partidos.length})</span>
      </p>
      <dl className="mt-1.5 grid grid-cols-4 gap-1 text-center">
        {[
          ["xG", dos(g.xg)],
          ["Remates", uno(g.remates)],
          ["Al área", uno(g.area)],
          ["Puntos", uno(g.puntos)],
        ].map(([t, v]) => (
          <div key={t} className="min-w-0">
            <dd className="font-mono text-[15px] font-bold tabular-nums text-white">{v}</dd>
            <dt className="truncate text-[10px] uppercase tracking-[0.08em] text-white/50">{t}</dt>
          </div>
        ))}
      </dl>
      <div className="mt-2 flex h-2.5 w-full overflow-hidden rounded-full bg-white/[0.06]" aria-label={`Entradas al último tercio: ${g.reparto.map((v, i) => `${CARRIL[i]} ${pc(v)}`).join(", ")}`}>
        {g.reparto.map((v, i) => (
          <div key={i} style={{ width: `${v * 100}%`, background: i === 1 ? ESTADO.neutro : color, opacity: i === 1 ? 0.7 : i === 0 ? 1 : 0.55 }} />
        ))}
      </div>
      <p className="mt-1 flex justify-between font-mono text-[11px] tabular-nums text-white/60">
        {g.reparto.map((v, i) => (
          <span key={i}>
            {CARRIL[i].slice(0, 3)}. {pc(v)}
          </span>
        ))}
      </p>
    </div>
  );
}

export function BandaFuerte({ partidos, rivalId, nombre }: { partidos: PartidoRival[]; rivalId: string; nombre: string }) {
  const { leidos, cargando } = usePartidosLado(partidos, rivalId);
  const b = useMemo(() => bandaFuerte(leidos), [leidos]);
  if (!b) {
    if (!cargando) return null;
    return (
      <Bloque titulo="Si le tapamos su banda fuerte" id="x-idea-2137584526708584624-1" className="mt-8">
        <p className="text-sm text-white/60">Leyendo el evento a evento de sus partidos…</p>
      </Bloque>
    );
  }
  const { titular, lectura } = fraseBanda(b, nombre);
  const banda = NOMBRE_BANDA[b.banda];
  const orden = [...b.partidos].sort((x, y) => y.carga - x.carga);
  const max = Math.max(b.media, ...orden.map((x) => x.carga), 0.01);
  return (
    <Bloque
      id="x-idea-2137584526708584624-1"
      className="mt-8"
      titulo={`Si le tapamos su banda fuerte · la ${banda}`}
      frase={titular}
      accion={<Pastilla color={ESTADO.neutro}>tendencia · {b.partidos.length} partidos</Pastilla>}
      info={
        <>
          <p>Su banda fuerte sale de sus últimos {b.partidos.length} partidos de Opta: sus pases completados que entran en el último tercio, por el carril donde acaban (la regla de la sala). Es la banda, izquierda o derecha, con más entradas: la {banda}, con el {pc(b.media)} del total.</p>
          <p className="mt-1">Los partidos en que la cargó tanto o más que esa media van a un grupo; los que menos (se la taparon o no la buscó), al otro. Por partido: xG y remates de juego (sin balón parado), entradas al área con pase o conducción, puntos y el reparto de sus entradas al último tercio por carril (izquierda y derecha, las suyas).</p>
          <p className="mt-1">«Por dónde ataca», más arriba, la lee con Wyscout y toda la temporada; aquí hace falta partido a partido. Con 5 partidos los grupos son de 2 o 3: es una tendencia, no una regla.</p>
        </>
      }
    >
      <p className="text-[13px] leading-5 text-white/75">{lectura}</p>
      <div className="mt-3 grid gap-1" aria-label={`Parte de sus entradas al último tercio por la ${banda}, partido a partido`}>
        {orden.map((x) => {
          const carga = x.carga >= b.media;
          return (
            <div key={x.partido} className="grid min-h-[36px] grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto] items-center gap-2 rounded-lg bg-white/[0.03] px-2 py-1">
              <span className="min-w-0 truncate text-[12px] text-white/80">
                {contraCorto(x.contra)} <span className="font-mono text-[11px] text-white/45">{fechaCorta(x.fecha)}</span>
              </span>
              <span className="relative block h-2 w-full rounded-full bg-white/[0.06]" aria-hidden>
                <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(x.carga / max) * 100}%`, background: carga ? ORO_CP : ESTADO.bajo }} />
                <span className="absolute -top-1 h-4 w-[2px] rounded bg-white/50" style={{ left: `${(b.media / max) * 100}%` }} />
              </span>
              <span className="whitespace-nowrap font-mono text-[12px] tabular-nums text-white/70">
                <b className="text-white">{pc(x.carga)}</b> · {x.marcador}
              </span>
            </div>
          );
        })}
        <p className="text-[11px] text-white/50">Parte de sus entradas al último tercio por la {banda} y el resultado; la raya, su media.</p>
      </div>
      <div className="mt-3 grid min-w-0 gap-2 sm:grid-cols-2">
        <Grupo titulo={`La cargó (≥ ${pc(b.media)})`} g={b.carga} color={ORO_CP} />
        <Grupo titulo="Se la taparon" g={b.tapada} color={ESTADO.bajo} />
      </div>
      <p className="mt-2 text-[12px] text-white/60">
        Se la taparon: {b.tapada.partidos.map((x) => `${contraCorto(x.contra)} (${pc(x.carga)})`).join(", ")}.
      </p>
    </Bloque>
  );
}
