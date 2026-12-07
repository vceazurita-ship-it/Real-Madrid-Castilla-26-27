"use client";

/**
 * Las piezas que se repiten en el informe de ABP ofensivo (07/12/2026): el
 * marco de cada bloque (titular con dato, sello de la fuente, cuerpo y «Qué
 * hacer» al pie), la tarjeta de cada clave del veredicto y las tablas.
 *
 * Marcas para el PDF (components/abp-informe/exporta-pdf.ts):
 * - `data-bloque-abp="<id>"`: el bloque entero.
 * - `data-pdf-cabecera`, `data-pdf-parte`, `data-pdf-pie`: los trozos que se
 *   reparten en hojas sin partir ninguno (un gráfico nunca queda a medias).
 */

import type { ReactNode } from "react";
import { ClipboardCheck } from "lucide-react";

import { C } from "@/components/abp-informe/estilo";
import { SelloFuente } from "@/components/ui/SelloFuente";
import type { AccionAbp, ClaveVeredicto, FilaLanzador } from "@/lib/abp-informe/calcula";
import { NOMBRE_CAIDA, NOMBRE_TIPO_CORTO, coma, fechaCorta, ordinal, pct, type ZonaCaida } from "@/lib/abp-informe/definiciones";
import type { Lectura } from "@/lib/abp-informe/textos";
import { minutoTexto } from "@/lib/opta-eventos";

export function Bloque({
  id,
  numero,
  etiqueta,
  lectura,
  hasta,
  poblacion,
  children,
}: {
  id: string;
  numero: number;
  etiqueta: string;
  lectura: Lectura;
  hasta: string;
  poblacion?: string;
  children: ReactNode;
}) {
  return (
    <section data-bloque-abp={id} id={`bloque-${id}`} className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5">
      <header data-pdf-cabecera className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-[#C8A96B]">
            {numero}. {etiqueta}
          </p>
          <SelloFuente fuente="opta" hasta={hasta} poblacion={poblacion} envuelve />
        </div>
        {lectura.titular && <h2 className="fuente-club mt-1.5 text-[22px] font-semibold leading-tight text-white sm:text-[26px]">{lectura.titular}</h2>}
      </header>
      <div className="mt-4 min-w-0 space-y-5">{children}</div>
      {lectura.queHacer.length > 0 && (
        <footer data-pdf-pie className="mt-5 rounded-xl border px-3.5 py-3" style={{ borderColor: "color-mix(in srgb, var(--ai-oro) 45%, transparent)", background: "color-mix(in srgb, var(--ai-oro) 8%, transparent)" }}>
          <p className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.16em]" style={{ color: C.oroTexto }}>
            <ClipboardCheck size={14} aria-hidden /> Qué hacer
          </p>
          <ul className="mt-1.5 space-y-1 text-[14px] leading-snug text-white/85">
            {lectura.queHacer.map((q) => (
              <li key={q}>{q}</li>
            ))}
          </ul>
        </footer>
      )}
    </section>
  );
}

/** Un trozo del bloque que va entero a una hoja del PDF. */
export function Parte({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div data-pdf-parte className={`min-w-0 ${className}`}>
      {children}
    </div>
  );
}

export function Subtitulo({ children }: { children: ReactNode }) {
  return <h3 className="text-[13px] font-semibold uppercase tracking-[0.12em] text-white/60">{children}</h3>;
}

/** Una clave del veredicto: la cifra grande, su base y su sitio frente a filiales y categoría. */
export function TarjetaClave({ c }: { c: ClaveVeredicto }) {
  return (
    <div className="min-w-0 rounded-xl border border-white/10 p-3.5" style={{ background: "color-mix(in srgb, var(--ai-oro) 6%, transparent)" }}>
      <p className="text-[12px] font-semibold uppercase tracking-[0.12em] text-white/60">{c.nombre}</p>
      <p className="fuente-club mt-1 text-[40px] font-bold leading-none tabular-nums" style={{ color: C.oroTexto }}>
        {c.texto}
      </p>
      <p className="mt-1 text-[13px] text-white/65">{c.detalle}</p>
      <div className="mt-2 space-y-0.5 text-[13px] text-white/80">
        {c.pos.muestraCorta ? (
          <p className="text-white/60">Muestra corta: sin puesto</p>
        ) : (
          <>
            {c.filiales && (
              <p>
                <b>{ordinal(c.filiales.puesto)} de {c.filiales.de}</b> filiales <span className="text-white/55">(media {formato(c, c.filiales.media)})</span>
              </p>
            )}
            {c.categoria?.p != null && (
              <p>
                <b>P{c.categoria.p}</b> de la categoría <span className="text-white/55">(mediana {formato(c, c.categoria.mediana)})</span>
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function formato(c: ClaveVeredicto, v: number) {
  if (c.clave === "pctRematado") return pct(v);
  if (c.clave === "goles") return coma(v, 1);
  return coma(v, 2);
}

export function TablaLanzadores({ filas, conLado = true }: { filas: FilaLanzador[]; conLado?: boolean }) {
  if (!filas.length) return null;
  return (
    <div className="min-w-0 overflow-x-auto">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="whitespace-nowrap text-left text-[12px] uppercase tracking-wide text-white/55">
            <th className="py-1.5 pr-2 font-semibold">Lanzador</th>
            <th className="px-1.5 py-1.5 text-right font-semibold">Saques</th>
            {conLado && (
              <th className="px-1.5 py-1.5 text-right font-semibold" title="Desde la derecha / desde la izquierda">
                D / I
              </th>
            )}
            <th className="px-1.5 py-1.5 text-right font-semibold">Remat.</th>
            <th className="py-1.5 pl-1.5 text-right font-semibold">xG</th>
          </tr>
        </thead>
        <tbody>
          {filas.slice(0, 8).map((f) => (
            <tr key={f.lanzador} className="border-t border-white/10">
              <td className="py-1.5 pr-2 text-white/85">{f.lanzador}</td>
              <td className="whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums">{f.n}</td>
              {conLado && (
                <td className="whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums text-white/75">
                  {f.derecha}/{f.izquierda}
                </td>
              )}
              <td className="whitespace-nowrap px-1.5 py-1.5 text-right tabular-nums">
                {f.rematados} <span className="text-white/50">· {pct(f.rematados / Math.max(1, f.n))}</span>
              </td>
              <td className="whitespace-nowrap py-1.5 pl-1.5 text-right tabular-nums">{coma(f.xG, 2)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Cada saque del periodo, en trozos de 18 filas (cada trozo, una parte del PDF). */
export function TablaAcciones({ acciones, jornadaDe }: { acciones: AccionAbp[]; jornadaDe: (partido: string) => number | null }) {
  const trozos: AccionAbp[][] = [];
  for (let i = 0; i < acciones.length; i += 18) trozos.push(acciones.slice(i, i + 18));
  return (
    <>
      {trozos.map((t, k) => (
        <Parte key={k}>
          {/* En el móvil, una tarjeta por saque (la tabla no cabe a 390 px). */}
          <ul className="space-y-2 sm:hidden">
            {t.map((a) => {
              const j = jornadaDe(a.partido);
              const rem = a.remates[0];
              const datos = [
                `${a.abp === "corner" ? "Córner" : "Falta"} ${NOMBRE_TIPO_CORTO[a.tipo].toLowerCase()}`,
                a.lanzador,
                a.caida ? `cae en ${NOMBRE_CAIDA[a.caida as ZonaCaida].toLowerCase()}` : "",
              ].filter(Boolean);
              return (
                <li key={a.id} className="rounded-xl border border-white/10 px-3 py-2 text-[13px]">
                  <p className="flex flex-wrap items-baseline justify-between gap-x-2 text-white/60">
                    <span>
                      {j ? `J${j} · ` : ""}
                      {a.rival} · {fechaCorta(a.fecha)}
                    </span>
                    <span className="tabular-nums">{minutoTexto(a.minuto, a.parte)}</span>
                  </p>
                  <p className="mt-0.5 text-white/85">{datos.join(" · ")}</p>
                  {(a.gol || rem) && (
                    <p className="mt-0.5 text-white/80">
                      {a.gol ? "Gol" : `Remate de ${rem!.tirador}${a.aPuerta ? ", a puerta" : ""}`}
                      {a.xG > 0 ? <span className="tabular-nums text-white/60"> · {coma(a.xG, 2)} xG</span> : null}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="hidden min-w-0 overflow-x-auto sm:block">
            <table className="w-full min-w-[560px] text-[13px]">
              <thead>
                <tr className="text-left text-[12px] uppercase tracking-wide text-white/55">
                  <th className="py-1.5 pr-2 font-semibold">Partido</th>
                  <th className="px-2 py-1.5 font-semibold">Min.</th>
                  <th className="px-2 py-1.5 font-semibold">Saque</th>
                  <th className="px-2 py-1.5 font-semibold">Lanzador</th>
                  <th className="px-2 py-1.5 font-semibold">Cae</th>
                  <th className="px-2 py-1.5 font-semibold">Remate</th>
                  <th className="py-1.5 pl-2 text-right font-semibold">xG</th>
                </tr>
              </thead>
              <tbody>
                {t.map((a) => {
                  const j = jornadaDe(a.partido);
                  const rem = a.remates[0];
                  return (
                    <tr key={a.id} className="border-t border-white/10">
                      <td className="py-1.5 pr-2 text-white/80">
                        {j ? `J${j} · ` : ""}
                        {a.rival} <span className="text-white/50">{fechaCorta(a.fecha)}</span>
                      </td>
                      <td className="px-2 py-1.5 tabular-nums">{minutoTexto(a.minuto, a.parte)}</td>
                      <td className="px-2 py-1.5">
                        {a.abp === "corner" ? "Córner" : "Falta"} {NOMBRE_TIPO_CORTO[a.tipo].toLowerCase()}
                      </td>
                      <td className="px-2 py-1.5 text-white/80">{a.lanzador}</td>
                      <td className="px-2 py-1.5 text-white/75">{a.caida ? NOMBRE_CAIDA[a.caida as ZonaCaida] : ""}</td>
                      <td className="px-2 py-1.5 text-white/80">{a.gol ? "Gol" : rem ? `${rem.tirador}${a.aPuerta ? " · a puerta" : ""}` : ""}</td>
                      <td className="py-1.5 pl-2 text-right tabular-nums">{a.xG > 0 ? coma(a.xG, 2) : ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Parte>
      ))}
    </>
  );
}
