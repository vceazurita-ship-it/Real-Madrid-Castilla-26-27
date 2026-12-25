"use client";

/**
 * LA SEMANA DE LA CASA (19/12/2026), en la portada.
 *
 * El analista: «que se vean en la portada los partidos de la semana del primer
 * equipo, del Real Madrid C y del Juvenil A, además lógicamente del nuestro».
 * De lunes a domingo: el nuestro (castilla:calendario, como el resto de la
 * portada) y los de la casa (web oficial del club, lib/club/partidos-casa.ts),
 * por día y hora. La hora de los de la casa sólo sale cuando es oficial.
 */

import Link from "next/link";
import { useMemo } from "react";

import { Bloque } from "@/components/ui/kit";
import { PartidoCasaFila } from "@/components/club/PartidoCasa";
import { useAhora, useCalendario } from "@/hooks/useCalendario";
import { usePartidosCasa } from "@/hooks/usePartidosCasa";
import { esNuestro } from "@/lib/castilla/calendario";
import { semanaDe } from "@/lib/club/partidos-casa";

const ORO = "#C8A96B";

export function SemanaDeLaCasa() {
  const ahora = useAhora();
  const { partidos: nuestros } = useCalendario();
  const { partidos: casa, fallo } = usePartidosCasa();

  const semana = useMemo(() => (ahora ? semanaDe(new Date(ahora)) : null), [ahora]);

  const dias = useMemo(() => {
    if (!semana) return [];
    type Fila = { clave: string; fecha: string; hora: string; nodo: "nuestro" | "casa"; i: number };
    const filas: Fila[] = [];
    nuestros.forEach((p, i) => {
      const f = p.cuando.slice(0, 10);
      if (f >= semana.desde && f <= semana.hasta) filas.push({ clave: `n${i}`, fecha: f, hora: p.cuando.slice(11, 16), nodo: "nuestro", i });
    });
    (casa ?? []).forEach((p, i) => {
      if (p.fecha >= semana.desde && p.fecha <= semana.hasta) filas.push({ clave: p.id, fecha: p.fecha, hora: p.hora || "99", nodo: "casa", i });
    });
    filas.sort((a, b) => `${a.fecha}${a.hora}`.localeCompare(`${b.fecha}${b.hora}`));
    const porDia = new Map<string, Fila[]>();
    for (const f of filas) porDia.set(f.fecha, [...(porDia.get(f.fecha) ?? []), f]);
    return [...porDia.entries()];
  }, [semana, nuestros, casa]);

  if (!semana) return null;

  const total = dias.reduce((n, [, l]) => n + l.length, 0);
  /* 25/12/2026 (análisis y marketing): leído el calendario del club y sin ningún partido en la semana, el bloque no sale (antes decía «Ningún partido de la casa esta semana»). */
  if (!total && (casa || fallo)) return null;

  const rango = `${Number(semana.desde.slice(8))}–${Number(semana.hasta.slice(8))} ${new Date(`${semana.hasta}T12:00:00`).toLocaleDateString("es-ES", { month: "short" })}`;

  return (
    <Bloque
      titulo={`La semana de la casa · ${rango}`}
      frase={total ? `${total} ${total === 1 ? "partido" : "partidos"} esta semana entre el Castilla, el primer equipo, el RM C y el Juvenil A.` : undefined}
      info={
        <>
          De lunes a domingo. El nuestro sale del calendario de la temporada; los del primer equipo, el Real Madrid C y el Juvenil A, de la web oficial del club, con la hora sólo cuando el club la ha fijado. Todo el año, en el{" "}
          <Link href="/calendar_general" className="underline">
            calendario del club
          </Link>
          .
        </>
      }
      accion={
        <Link href="/calendar_general" className="text-xs text-white/60 underline-offset-2 hover:text-white hover:underline">
          Calendario del club
        </Link>
      }
    >
      {!casa && !fallo && !total ? (
        <p className="animate-pulse text-sm text-white/50">Leyendo el calendario del club…</p>
      ) : (
        <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
          {dias.map(([fecha, filas]) => (
            <div key={fecha} className="min-w-0">
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-white/45">
                {new Date(`${fecha}T12:00:00`).toLocaleDateString("es-ES", { weekday: "long", day: "numeric" })}
              </p>
              <ul className="divide-y divide-white/[0.06]">
                {filas.map((f) => {
                  if (f.nodo === "casa") return <PartidoCasaFila key={f.clave} p={casa![f.i]} />;
                  const p = nuestros[f.i];
                  const enCasa = esNuestro(p.local);
                  const jugado = typeof p.golesLocal === "number" && typeof p.golesVisitante === "number";
                  return (
                    <li key={f.clave} className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 py-1.5">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-white">
                        <span aria-hidden className="inline-block h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: ORO }} />
                        <span className="w-[4.6rem] truncate">Castilla</span>
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-white">
                          {enCasa ? "vs " : "en "}
                          {enCasa ? p.visitante : p.local}
                        </span>
                        <span className="block truncate text-[11px] text-white/55">Primera Federación · J{p.jornada}</span>
                      </span>
                      <span className="text-right font-mono text-xs tabular-nums text-white/85">
                        {jugado ? (enCasa ? `${p.golesLocal}-${p.golesVisitante}` : `${p.golesVisitante}-${p.golesLocal}`) : f.hora && f.hora !== "00:00" ? f.hora : <span className="font-sans text-white/50">hora por confirmar</span>}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          {fallo && <p className="text-xs text-white/50">El calendario del club no ha contestado: sale sólo el nuestro.</p>}
        </div>
      )}
    </Bloque>
  );
}
