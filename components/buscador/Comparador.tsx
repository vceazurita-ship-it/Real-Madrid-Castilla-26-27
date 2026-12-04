"use client";

/*
| EL COMPARADOR (04/12/2026): hasta tres jugadores lado a lado. Radiografía de
| percentiles con los tres superpuestos (un color cada uno) y la tabla de
| métricas con el mejor de cada fila resaltado. Se pueden mezclar ligas: cada
| uno va en percentil contra su puesto en SU liga (compara perfiles, no niveles).
*/

import { X } from "lucide-react";

import { RadiografiaPercentiles, type CunaPercentil } from "@/components/data/visual/RadiografiaPercentiles";
import { META, PERFILES, puestoEs, type Resultado, type Rol } from "@/lib/buscador/modelo";

export const COLOR_COMPARA = ["#C8A96B", "#4F8FE8", "#EC4899"];
export const MAX_COMPARA = 3;

const num = (x: number | null | undefined, d = 1) => (x == null || !Number.isFinite(x) ? "—" : x.toLocaleString("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d }));

export function Comparador({ rs, quita, abre }: { rs: Resultado[]; quita: (id: string) => void; abre: (id: string) => void }) {
  if (!rs.length) return <p className="text-sm text-white/60">Marca hasta tres jugadores con la casilla «Comparar» de la fila o de la ficha.</p>;
  const base = rs[0];
  const roles = [...new Set(rs.map((r) => r.j.rol).filter(Boolean))] as Rol[];
  /* Las métricas: las del perfil del primero y, si hay otro puesto, también las suyas (sin repetir). */
  const claves = [...new Set(roles.flatMap((rol) => PERFILES[rol].flatMap((b) => b.metricas.map(([k]) => k))))];
  const cunas: CunaPercentil[] = claves.map((k) => {
    const m = META.get(k)!;
    const v = base.j.v[k];
    return { nombre: m.corto, valor: v == null ? "—" : `${num(v, m.dec)}${m.pct ? " %" : ""}`, percentil: Math.round(base.pcts[k] ?? 0), lado: m.lado, ayuda: m.nombre, clave: k };
  });
  const superpuestos = rs.slice(1).map((r, i) => ({ nombre: r.j.nombre, color: COLOR_COMPARA[i + 1], percentiles: claves.map((k) => (r.pcts[k] == null ? null : Math.round(r.pcts[k]!))) }));
  const ligas = new Set(rs.map((r) => r.j.liga));
  const mismoPuesto = roles.length === 1;
  const bloques = mismoPuesto ? PERFILES[roles[0]] : [];
  const mejor = (vals: (number | null)[]) => {
    const xs = vals.filter((v): v is number => v != null);
    return xs.length > 1 ? Math.max(...xs) : null;
  };
  const fila = "border-b border-white/[0.06]";
  return (
    <div className="space-y-4">
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${rs.length}, minmax(0, 1fr))` }}>
        {rs.map((r, i) => (
          <div key={r.j.id} className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] p-2.5" style={{ boxShadow: `inset 0 3px 0 ${COLOR_COMPARA[i]}` }}>
            <div className="flex items-start gap-1">
              <button type="button" onClick={() => abre(r.j.id)} className="min-w-0 flex-1 text-left" title={`Abrir la ficha de ${r.j.nombre}`}>
                <span className="block truncate text-sm font-semibold text-white">{r.j.nombre}</span>
                <span className="block truncate text-[11px] text-white/55">
                  {r.j.equipo} · {r.j.ligaCorto}
                </span>
                <span className="block truncate text-[11px] text-white/45">
                  {puestoEs(r.j.posicion.split(",")[0])} · {r.j.edad ?? "?"} años · {r.j.min}′
                </span>
              </button>
              <button type="button" onClick={() => quita(r.j.id)} aria-label={`Quitar a ${r.j.nombre} de la comparación`} title="Quitar" className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-white/50 hover:bg-white/[0.06] hover:text-white">
                <X size={13} aria-hidden />
              </button>
            </div>
            <p className="mt-1 font-['Barlow_Condensed_Club',sans-serif] text-2xl font-semibold leading-none text-white tabular-nums">
              {Math.round(r.ajustado)} <span className="text-[11px] font-normal text-white/45">índice</span>
            </p>
          </div>
        ))}
      </div>
      {(ligas.size > 1 || !mismoPuesto) && (
        <p className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs text-white/70">
          {ligas.size > 1 ? "Son de ligas distintas: cada uno va en percentil contra los de su puesto en su liga, así que compara perfiles, no niveles. " : ""}
          {!mismoPuesto ? "Son de puestos distintos: cada uno se mide contra los de su puesto; los índices no se comparan entre sí." : ""}
        </p>
      )}
      <div>
        <div className="mb-1 flex flex-wrap gap-3 text-xs text-white/65">
          {rs.map((r, i) => (
            <span key={r.j.id} className="inline-flex items-center gap-1.5">
              <span aria-hidden className="h-2.5 w-2.5 rounded-full" style={{ background: COLOR_COMPARA[i] }} />
              {r.j.nombre}
              {i === 0 ? " (las cuñas)" : " (los arcos)"}
            </span>
          ))}
        </div>
        <RadiografiaPercentiles cunas={cunas} acento={COLOR_COMPARA[0]} centro={base.j.nombre.split(" ").slice(-1)[0]} superpuestos={superpuestos.length ? superpuestos : undefined} />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] text-xs">
          <caption className="mb-1 text-left text-[11px] text-white/50">Valor por 90′ (o %) y, debajo, su percentil en su liga. En dorado, el mejor percentil de cada fila.</caption>
          <thead>
            <tr className={fila}>
              <th scope="col" className="py-1.5 pr-2 text-left font-semibold text-white/55">Métrica</th>
              {rs.map((r, i) => (
                <th key={r.j.id} scope="col" className="px-2 py-1.5 text-right font-semibold" style={{ color: COLOR_COMPARA[i] }}>
                  <span className="block max-w-[9rem] truncate text-white" title={r.j.nombre}>{r.j.nombre}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {bloques.map((b) => {
              const ps = rs.map((r) => r.bloques.find((x) => x.k === b.k)?.p ?? null);
              const top = mejor(ps);
              return (
                <tr key={`b-${b.k}`} className={`${fila} bg-white/[0.02]`}>
                  <th scope="row" className="py-1.5 pr-2 text-left font-semibold text-white/80">
                    Bloque · {b.nombre}
                  </th>
                  {ps.map((p, i) => (
                    <td key={rs[i].j.id} className={`px-2 py-1.5 text-right tabular-nums ${top != null && p === top ? "font-bold text-[#C8A96B]" : "text-white/80"}`}>
                      {p == null ? "—" : `P${Math.round(p)}`}
                    </td>
                  ))}
                </tr>
              );
            })}
            {claves.map((k) => {
              const m = META.get(k)!;
              const ps = rs.map((r) => r.pcts[k] ?? null);
              const top = mejor(ps);
              return (
                <tr key={k} className={fila}>
                  <th scope="row" className="py-1.5 pr-2 text-left font-normal text-white/70">
                    {m.nombre}
                  </th>
                  {rs.map((r, i) => (
                    <td key={r.j.id} className={`px-2 py-1.5 text-right tabular-nums ${top != null && ps[i] === top ? "font-bold text-[#C8A96B]" : "text-white/80"}`}>
                      {r.j.v[k] == null ? "—" : `${num(r.j.v[k], m.dec)}${m.pct ? " %" : ""}`}
                      <span className="block text-[10px] font-normal text-white/45">{ps[i] == null ? "" : `P${Math.round(ps[i]!)}`}</span>
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
