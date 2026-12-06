"use client";

/*
| NUESTRO JUGADOR FRENTE A UN REFERENTE (02/12/2026, idea de X)
|
| Se elige a cualquier jugador de la categoría —de esta temporada o de la
| pasada— y se superponen sus métricas por 90′ y sus percentiles a los del
| nuestro, por fase: un radar y barras pareadas con «lo que le falta».
|
| Para que dos temporadas se puedan poner juntas, cada uno se mide contra los
| de SU temporada: todos los del puesto del nuestro con 90′ o más (toda la
| categoría, sin corte de edad, porque el referente suele ser mayor). Así el
| P80 del referente de 25/26 y el P60 del nuestro de 26/27 dicen lo mismo:
| dónde queda cada uno en su año.
*/

import { useMemo, useState } from "react";
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, Tooltip } from "recharts";
import { Search, Target } from "lucide-react";

import { COMPARADO } from "@/components/data/graficas";
import { ResponsiveConVistas } from "@/components/data/visual/ResponsiveConVistas";
import { Explicativo } from "@/components/ui/textos-analisis";
import {
  MINUTOS_MINIMOS,
  esNuestro,
  metricasDe,
  percentilEnPlantilla,
  PUESTOS,
  puestoDe,
  valorDe,
  volumenDelPorcentaje,
  type Puesto,
} from "@/lib/data-analisis/individual";
import type { FilaJugador } from "@/lib/data-analisis/leer";
import { FASES, indiceDe, percentilesDe, type Fase, type FilaComparativa } from "@/lib/comparativa-u21";

/* El oro del nuestro en hexadecimal: en el SVG de recharts un var() no se lee. */
const NUESTRO = "#D8B45A";

const TEMPORADA: Record<FilaJugador["temporada"], string> = { actual: "26/27", anterior: "25/26" };

const clave = (j: FilaJugador) => `${j.jugador}|${j.equipo}|${j.temporada}`;

const cifra = (v: number) => (Math.abs(v) >= 10 ? v.toFixed(0) : v.toFixed(2).replace(/\.?0+$/, "")).replace(".", ",");

const sinTildes = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Los del puesto con 90′ o más de una temporada: contra ellos se saca cada percentil. */
const grupoDe = (jugadores: FilaJugador[], puesto: Puesto, temporada: FilaJugador["temporada"]) =>
  jugadores.filter((j) => j.temporada === temporada && j.minutos >= MINUTOS_MINIMOS && puestoDe(j.posicion) === puesto);

export function Referente({
  fila,
  nombre,
  jugadores,
}: {
  fila: FilaComparativa;
  nombre: string;
  jugadores: FilaJugador[];
}) {
  const puesto = fila.puesto;
  const nuestro = fila.jugador;
  const puestoLabel = PUESTOS.find((p) => p.key === puesto)?.label.toLowerCase() ?? "su puesto";

  const grupos = useMemo(
    () => ({ actual: grupoDe(jugadores, puesto, "actual"), anterior: grupoDe(jugadores, puesto, "anterior") }),
    [jugadores, puesto],
  );

  const [otrosPuestos, setOtrosPuestos] = useState(false);
  const [busca, setBusca] = useState("");
  const [elegida, setElegida] = useState<string | null>(null);
  const [faseElegida, setFase] = useState<Fase | null>(null);

  /* Los candidatos, ordenados por su índice en su temporada: los referentes arriba. */
  const candidatos = useMemo(() => {
    const lista = jugadores.filter(
      (j) =>
        j.minutos >= MINUTOS_MINIMOS &&
        !(j.jugador === nuestro.jugador && j.equipo === nuestro.equipo && j.temporada === nuestro.temporada) &&
        (otrosPuestos || puestoDe(j.posicion) === puesto),
    );
    return lista
      .map((j) => ({ j, indice: indiceDe(percentilesDe(j, grupos[j.temporada], puesto)) }))
      .sort((a, b) => (b.indice ?? -1) - (a.indice ?? -1) || b.j.minutos - a.j.minutos);
  }, [jugadores, nuestro, otrosPuestos, puesto, grupos]);

  const filtrados = useMemo(() => {
    const q = sinTildes(busca.trim());
    const lista = q ? candidatos.filter((c) => sinTildes(`${c.j.jugador} ${c.j.equipo}`).includes(q)) : candidatos;
    return lista.slice(0, 200);
  }, [candidatos, busca]);

  const referente = useMemo(() => {
    if (!elegida) return null;
    return candidatos.find((c) => clave(c.j) === elegida)?.j ?? jugadores.find((j) => clave(j) === elegida) ?? null;
  }, [elegida, candidatos, jugadores]);

  /* Las métricas del puesto con sentido (más o menos es mejor), por fase. */
  const metricas = useMemo(() => metricasDe(puesto).filter((m) => m.mejorAlto !== null), [puesto]);
  const fases = useMemo(() => FASES.filter((f) => metricas.some((m) => m.fase === f.key)), [metricas]);
  const fase: Fase | null = faseElegida && fases.some((f) => f.key === faseElegida) ? faseElegida : (fases[0]?.key ?? null);

  const filas = useMemo(() => {
    if (!referente || !fase) return [];
    const celda = (j: FilaJugador, columna: string, mejorAlto: boolean) => {
      const valor = valorDe(j, columna);
      if (valor === null) return null;
      if (!volumenDelPorcentaje(j, columna).fiable) return { valor, percentil: null };
      const contra = grupos[j.temporada]
        .filter((c) => volumenDelPorcentaje(c, columna).fiable)
        .map((c) => valorDe(c, columna))
        .filter((v): v is number => v !== null);
      return { valor, percentil: percentilEnPlantilla(valor, contra, mejorAlto) };
    };
    return metricas
      .filter((m) => m.fase === fase)
      .map((m) => ({ m, a: celda(nuestro, m.columna, m.mejorAlto ?? true), b: celda(referente, m.columna, m.mejorAlto ?? true) }))
      .filter((x) => x.a || x.b);
  }, [referente, fase, metricas, nuestro, grupos]);

  const radar = filas
    .filter((x) => x.a?.percentil != null && x.b?.percentil != null)
    .map((x) => ({ metrica: x.m.nombre, nuestro: x.a?.percentil ?? 0, referente: x.b?.percentil ?? 0 }));

  /* Lo que le falta: dónde el referente le saca más percentil. */
  const pares = filas.filter((x) => x.a?.percentil != null && x.b?.percentil != null);
  const alcanza = pares.filter((x) => (x.a?.percentil ?? 0) >= (x.b?.percentil ?? 0)).length;
  const faltas = pares
    .map((x) => ({ nombre: x.m.nombre, falta: (x.b?.percentil ?? 0) - (x.a?.percentil ?? 0) }))
    .filter((x) => x.falta > 0)
    .sort((a, b) => b.falta - a.falta)
    .slice(0, 3);

  const indiceNuestro = indiceDe(percentilesDe(nuestro, grupos.actual, puesto));
  const indiceReferente = referente ? indiceDe(percentilesDe(referente, grupos[referente.temporada], puesto)) : null;
  const nombreRef = referente ? `${referente.jugador} (${referente.equipo}, ${TEMPORADA[referente.temporada]})` : "";
  const faseLabel = FASES.find((f) => f.key === fase)?.label.toLowerCase() ?? "";

  return (
    <section id="x-idea-2127706039743287760-1" className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <Target size={18} className="text-[#C8A96B]" />
        <h2 className="text-lg font-semibold">Comparar con un referente</h2>
      </div>
      <p className="mt-1 max-w-3xl text-sm text-white/55">
        Elige a un jugador de la categoría, de esta temporada o de la pasada, y mira qué le falta a {nombre} para llegar a su nivel,
        fase a fase.
      </p>

      <div className="mt-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:items-end">
        <label className="flex flex-col gap-1 text-[11px] uppercase tracking-wider text-white/40">
          Buscar
          <span className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2">
            <Search size={14} className="shrink-0 text-white/40" />
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Nombre o equipo"
              className="w-full min-w-0 bg-transparent text-sm normal-case tracking-normal text-white outline-none placeholder:text-white/30"
            />
          </span>
        </label>
        <label className="flex min-w-0 flex-col gap-1 text-[11px] uppercase tracking-wider text-white/40">
          Referente ({filtrados.length === candidatos.length ? candidatos.length : `${filtrados.length} de ${candidatos.length}`})
          <select
            value={referente ? clave(referente) : ""}
            onChange={(e) => setElegida(e.target.value || null)}
            className="w-full min-w-0 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-sm normal-case tracking-normal text-white"
          >
            <option value="" className="bg-[#11161C]">
              Elige un jugador…
            </option>
            {filtrados.map((c) => (
              <option key={clave(c.j)} value={clave(c.j)} className="bg-[#11161C]">
                {c.j.jugador} · {c.j.equipo} · {TEMPORADA[c.j.temporada]}
                {otrosPuestos ? ` · ${PUESTOS.find((p) => p.key === puestoDe(c.j.posicion))?.label ?? c.j.posicion}` : ""}
                {c.indice != null ? ` · índice ${c.indice}` : ""}
                {esNuestro(c.j) ? " · Castilla" : ""}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="mt-2 inline-flex items-center gap-2 text-xs text-white/55">
        <input type="checkbox" checked={otrosPuestos} onChange={(e) => setOtrosPuestos(e.target.checked)} />
        Incluir jugadores de otros puestos (se miden igual, con las métricas de los {puestoLabel})
      </label>

      {!referente ? (
        <p className="mt-6 text-sm text-white/45">
          La lista va de mayor a menor índice en su temporada: arriba quedan los {puestoLabel} más completos de la categoría.
        </p>
      ) : (
        <>
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            <span className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: NUESTRO }} />
              <span className="font-semibold">{nombre}</span>
              <span className="text-white/45">
                {nuestro.minutos.toLocaleString("es-ES")}′ en 26/27{indiceNuestro != null ? ` · índice ${indiceNuestro}` : ""}
              </span>
            </span>
            <span className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: COMPARADO }} />
              <span className="font-semibold">{nombreRef}</span>
              <span className="text-white/45">
                {referente.minutos.toLocaleString("es-ES")}′ · {referente.edad} años{indiceReferente != null ? ` · índice ${indiceReferente}` : ""}
              </span>
            </span>
          </div>

          <div className="mt-4 flex flex-wrap gap-1.5">
            {fases.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setFase(f.key)}
                className={`rounded-full border px-3 py-1 text-xs transition ${
                  fase === f.key ? "border-[#C8A96B]/60 bg-[#C8A96B]/15 text-[#C8A96B]" : "border-white/10 bg-white/[0.03] text-white/60 hover:text-white"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {pares.length > 0 && (
            <p className="mt-3 text-sm text-white/75">
              En {faseLabel}, {nombre} llega o supera al referente en <b>{alcanza} de {pares.length}</b> métricas.
              {faltas.length > 0 && (
                <> Donde más le falta: {faltas.map((f) => `${f.nombre.toLowerCase()} (${f.falta} puntos de percentil)`).join(", ")}.</>
              )}
            </p>
          )}

          <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
            {radar.length >= 3 ? (
              <div className="h-[320px] w-full min-w-0">
                <ResponsiveConVistas width="100%" height="100%">
                  <RadarChart data={radar} outerRadius="68%">
                    <PolarGrid stroke="rgba(128,128,128,0.25)" />
                    <PolarAngleAxis dataKey="metrica" tick={{ fill: "rgba(128,128,128,0.95)", fontSize: 11 }} />
                    <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                    <Radar dataKey="referente" name={nombreRef} stroke={COMPARADO} fill={COMPARADO} fillOpacity={0.15} strokeWidth={2} />
                    <Radar dataKey="nuestro" name={nombre} stroke={NUESTRO} fill={NUESTRO} fillOpacity={0.25} strokeWidth={2} />
                    <Tooltip formatter={(v) => `P${v}`} />
                  </RadarChart>
                </ResponsiveConVistas>
              </div>
            ) : (
              <p className="self-center text-sm text-white/45">
                En esta fase hay menos de tres métricas con percentil de los dos: van sólo en las barras.
              </p>
            )}

            <div className="min-w-0 space-y-2.5">
              {filas.map(({ m, a, b }) => (
                <div key={m.columna} title={m.comoLeer}>
                  <div className="flex items-baseline justify-between gap-2 text-xs">
                    <span className="truncate text-white/75">{m.nombre}</span>
                    {a?.percentil != null && b?.percentil != null && b.percentil > a.percentil && (
                      <span className="shrink-0 text-[11px]" style={{ color: "#D95F02" }}>
                        le faltan {b.percentil - a.percentil}
                      </span>
                    )}
                  </div>
                  {[
                    { c: a, color: NUESTRO },
                    { c: b, color: COMPARADO },
                  ].map(({ c, color }, i) => (
                    <div key={i} className="mt-1 flex items-center gap-2">
                      <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                        {c?.percentil != null && (
                          <div className="h-full rounded-full" style={{ width: `${Math.max(2, c.percentil)}%`, background: color }} />
                        )}
                      </div>
                      <span className="w-24 shrink-0 text-right text-[11px] tabular-nums text-white/55">
                        {c ? `${cifra(c.valor)} · ${c.percentil != null ? `P${c.percentil}` : "poca muestra"}` : ""}
                      </span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      <Explicativo>
        <p className="mt-4 text-[11px] leading-relaxed text-white/35">
          Cifras de Wyscout por 90′. Cada percentil es contra todos los {puestoLabel} de la categoría con 90′ o más de SU temporada
          (el nuestro, 26/27; el referente, la suya), sin corte de edad: por eso puede no coincidir con el de la ficha, que va contra la
          referencia elegida arriba. Los porcentajes de muy pocas acciones salen sin percentil. Arriba de cada barra, en naranja, los
          puntos de percentil que le saca el referente.
        </p>
      </Explicativo>
    </section>
  );
}
