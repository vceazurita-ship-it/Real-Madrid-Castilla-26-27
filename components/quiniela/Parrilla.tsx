"use client";

/**
 * LA PARRILLA: LO QUE PUSO CADA UNO, CUANDO YA SE PUEDE MIRAR.
 *
 * Se abre **al cerrarse la jornada**, el viernes a las 12:00. Antes de esa
 * hora ni siquiera llega a esta pantalla: el servidor manda los pronósticos de
 * los demás sólo cuando ya no se pueden copiar (`/api/quiniela/leer`).
 *
 * Es la parte que se mira en grupo, así que se pinta como un tablón y no como
 * una tabla de números:
 *
 * - **Una columna por persona**, con su cara, y una fila por partido.
 * - **El color lo pone el resultado** cuando lo hay: verde acertado, rojo
 *   fallado. Sin resultado, el signo se lee en dorado: todavía no hay nada que
 *   juzgar.
 * - **La tira de reparto** de cada partido —cuántos 1, cuántas X, cuántos 2—
 *   dice de un vistazo dónde hubo consenso y dónde se partió el vestuario.
 * - **Las dos etiquetas que se comentan el lunes**: «todos igual» cuando nadie
 *   se salió del guion y «el único» cuando alguien se la jugó solo.
 */

import Link from "next/link";
import { BotonGolesEnVideo } from "@/components/rivals/BotonGolesEnVideo";
import { Lock, Trophy, Users } from "lucide-react";

import { Panel } from "@/components/abp/ui";
import { Avatar } from "@/components/quiniela/Avatar";
import {
  NOMBRE_DEL_SIGNO,
  SIGNOS,
  marcadorDe,
  parrillaDe,
  type JornadaQuiniela,
  type Signo,
} from "@/lib/quiniela/modelo";
import { PERSONA_POR_SLUG, nombreCorto } from "@/lib/quiniela/staff";

/** El color de un signo: lo manda el resultado, no quién lo puso. */
function tono(signo: Signo | null, resultado: Signo | null) {
  if (!signo) return "border-white/[0.06] text-white/15";

  if (!resultado) return "border-[#C8A96B]/30 bg-[#C8A96B]/[0.10] text-[#C8A96B]";

  return signo === resultado
    ? "border-emerald-400/40 bg-emerald-400/[0.14] text-emerald-200"
    : "border-rose-400/30 bg-rose-400/[0.10] text-rose-200/80";
}

const COLOR_SIGNO: Record<Signo, string> = {
  "1": "rgb(200 169 107 / 0.85)",
  X: "rgb(148 163 184 / 0.85)",
  "2": "rgb(120 170 255 / 0.55)",
};

/*
| LA TIRA DE REPARTO (08/11/2026, marketing). Los números iban pegados al borde
| en tramos estrechos («1» en un tramo de 18 px). Ahora el número va dentro
| sólo si el tramo pasa del 20 % del ancho; el reparto completo se lee siempre
| en la línea de texto de debajo («1 · 8   X · 3»), con el signo delante.
*/
function Reparto({ votos, total, alto }: { votos: Record<Signo, number>; total: number; alto: number }) {
  const resumen = SIGNOS.filter((signo) => votos[signo] > 0)
    .map((signo) => `${signo} · ${votos[signo]}`)
    .join("   ");

  return (
    <span className="mt-2 block w-full min-w-[96px] sm:mt-0">
      <span className="flex w-full overflow-hidden rounded" style={{ height: alto }} aria-hidden>
        {SIGNOS.map((signo) =>
          votos[signo] > 0 ? (
            <span
              key={signo}
              className="flex items-center justify-center text-[12px] font-semibold tabular-nums text-black/70"
              style={{ flex: `${votos[signo]} 1 0`, minWidth: 4, background: COLOR_SIGNO[signo] }}
            >
              {total > 0 && votos[signo] / total > 0.2 ? votos[signo] : null}
            </span>
          ) : null,
        )}
      </span>
      <span className="mt-0.5 block whitespace-pre text-[12px] tabular-nums text-white/60">{resumen}</span>
    </span>
  );
}

export function Parrilla({
  jornada,
  jugadores,
  cerrada,
  cuandoSeAbre,
}: {
  jornada: JornadaQuiniela;
  jugadores: string[];
  /** Si la jornada ya está cerrada. Si no, esto no enseña nada. */
  cerrada: boolean;
  /** «viernes 18 de septiembre a las 12:00», para el cartel de espera. */
  cuandoSeAbre: string;
}) {
  if (!cerrada) {
    return (
      <Panel
        title="Lo que ha puesto cada uno"
        subtitle={`Se abre el ${cuandoSeAbre}, al cerrarse la jornada.`}
        icon={Lock}
      >
        {/* Sin párrafo (29/10/2026): el subtítulo ya dice cuándo; repetirlo era ruido. */}
        {null}
      </Panel>
    );
  }

  const filas = parrillaDe(jornada, jugadores);

  const puestos = filas.reduce((total, fila) => total + fila.rellenado, 0);

  if (puestos === 0) {
    return (
      <Panel
        title="Lo que ha puesto cada uno"
        subtitle="Jornada cerrada"
        icon={Users}
      >
        <p className="text-[12px] text-white/45">
          Nadie llegó a rellenar esta jornada.
        </p>
      </Panel>
    );
  }

  /* El pie: los aciertos de cada uno en esta jornada, si ya hay resultados. */
  const marcadores = jugadores.map((slug) => ({
    slug,
    marcador: marcadorDe(jornada, slug),
  }));

  const mejor = Math.max(...marcadores.map((uno) => uno.marcador.aciertos), 0);

  const hayResultados = jornada.resultados.some(Boolean);

  /* La leyenda pone un caso real de esta jornada; si nadie se la jugó solo, no sale. */
  const slugSolo = filas.flatMap((fila) => fila.solitarios)[0];
  const personaSolo = slugSolo ? PERSONA_POR_SLUG.get(slugSolo) : undefined;
  const ejemploSolo = slugSolo ? (personaSolo ? nombreCorto(personaSolo) : slugSolo) : "";

  return (
    <Panel
      title="Lo que ha puesto cada uno"
      subtitle={`Así votó cada uno la jornada ${jornada.jornada}`}
      icon={Users}
    >
      {/* La leyenda, arriba: se lee antes de la tabla, no después. */}
      <ul className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-white/60">
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm border border-emerald-400/40 bg-emerald-400/[0.14]" />
          Acierto
        </li>

        <li className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm border border-rose-400/30 bg-rose-400/[0.10]" />
          Fallo
        </li>

        <li className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm border border-[#C8A96B]/30 bg-[#C8A96B]/[0.10]" />
          Pendiente de jugarse
        </li>

        {ejemploSolo && (
          <li className="flex items-center gap-1.5">
            <span className="rounded-full bg-[#C8A96B]/10 px-2 py-0.5 text-[12px] text-[#C8A96B]">
              Solo {ejemploSolo}
            </span>
            {/* 27/11/2026 (guionista): con el hueco del flex, «Solo A. Isla :» llevaba un espacio antes de los dos puntos. */}
            — el único que puso ese signo en ese partido
          </li>
        )}

        <li className="flex items-center gap-1.5">
          <span className="flex h-3 w-10 overflow-hidden rounded-sm">
            {SIGNOS.map((signo) => (
              <span
                key={signo}
                className="flex-1"
                style={{ background: COLOR_SIGNO[signo] }}
              />
            ))}
          </span>
          Reparto de 1 · X · 2
        </li>
      </ul>

      {/*
      | EN EL MÓVIL, UNA TARJETA POR PARTIDO (30/10/2026, expertos). A 390 px
      | la tabla de once columnas sólo dejaba ver el reparto: aquí cada partido
      | lleva el reparto debajo del título (con sitio para el botón flotante ⋮)
      | y una línea por signo con quienes lo pusieron.
      */}
      <ul className="space-y-3 sm:hidden">
        {filas.map((fila) => (
          <li key={fila.indice} className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
            <div className="flex items-start justify-between gap-2 pr-10">
              <span className="min-w-0">
                {/* 27/11/2026 (marketing): cada equipo, a su ficha de rival. */}
                <Equipo nombre={fila.partido.local} className="block text-[13px] text-white/85" />
                <Equipo nombre={fila.partido.visitante} className="block text-[12px] text-white/50" />
              </span>
              {fila.resultado && (
                <span className="shrink-0 rounded-md border border-white/15 px-1.5 py-0.5 text-[12px] font-semibold text-white/75">{fila.resultado}</span>
              )}
            </div>

            <Reparto votos={fila.votos} total={fila.rellenado} alto={20} />

            {/*
            | SIGNOS EN LÍNEA (08/11/2026, marketing). Antes, once fotos con su
            | nombre y su signo en una rejilla de 4 columnas por partido: una
            | jornada de 9 partidos eran 5 pantallas. Ahora una línea por signo
            | con quienes lo pusieron (foto pequeña + nombre), coloreada por el
            | resultado: la jornada cabe en unas dos pantallas.
            */}
            <ul className="mt-2.5 space-y-1.5">
              {[...SIGNOS, null].map((signo) => {
                const quienes = jugadores.filter((slug) => (fila.signos[slug] ?? null) === signo);

                if (!quienes.length) return null;

                return (
                  <li key={signo ?? "nada"} className="flex items-start gap-2">
                    <span
                      className={`inline-flex h-6 min-w-7 shrink-0 items-center justify-center rounded-md border px-1 text-[12px] font-semibold ${tono(signo as Signo | null, fila.resultado)}`}
                      title={signo ? NOMBRE_DEL_SIGNO[signo] : "No lo puso"}
                    >
                      {signo ?? "·"}
                    </span>
                    <span className="flex min-w-0 flex-wrap gap-x-2.5 gap-y-1 pt-0.5">
                      {quienes.map((slug) => {
                        const persona = PERSONA_POR_SLUG.get(slug);

                        return (
                          <span key={slug} className="inline-flex items-center gap-1 text-[12px] leading-5 text-white/75">
                            <Avatar slug={slug} lado={18} />
                            {persona ? nombreCorto(persona) : slug}
                          </span>
                        );
                      })}
                    </span>
                  </li>
                );
              })}
            </ul>

            {(fila.unanime || fila.solitarios.length > 0) && (
              <span className="mt-2 flex flex-wrap gap-1">
                {fila.unanime && <span className="rounded-full bg-[#C8A96B]/10 px-2 py-0.5 text-[12px] text-[#C8A96B]">Todos igual</span>}
                {fila.solitarios.map((slug) => {
                  const persona = PERSONA_POR_SLUG.get(slug);

                  return (
                    <span key={slug} className="rounded-full bg-[#C8A96B]/10 px-2 py-0.5 text-[12px] text-[#C8A96B]">
                      Solo {persona ? nombreCorto(persona) : slug}
                    </span>
                  );
                })}
              </span>
            )}
          </li>
        ))}
      </ul>

      <div className="min-w-0 overflow-x-auto max-sm:hidden">
        <table
          /* 07/11/2026 (marketing): letra a 12-13 px y columnas más anchas. */
          className="w-full text-[13px]"
          style={{ minWidth: `${360 + jugadores.length * 68}px` }}
        >
          <thead>
            <tr>
              <th className="pb-3 text-left text-[12px] uppercase tracking-[0.12em] font-medium text-white/55">
                Partido
              </th>

              <th className="w-[112px] pb-3 text-center text-[12px] uppercase tracking-[0.12em] font-medium text-white/55">
                Reparto
              </th>

              {jugadores.map((slug) => {
                const persona = PERSONA_POR_SLUG.get(slug);

                return (
                  <th key={slug} className="w-[68px] pb-3 align-bottom">
                    <span className="flex flex-col items-center gap-1">
                      <Avatar slug={slug} lado={26} />

                      {/* En dos renglones, sin cortar («J. López de…», 30/10/2026). */}
                      <span className="line-clamp-2 block max-w-[66px] break-words text-center text-[12px] font-normal leading-tight text-white/70">
                        {persona ? nombreCorto(persona) : slug}
                      </span>

                      {/* 20/11/2026 (jueces, ronda 8): toda la letra pequeña de la parrilla (signos, reparto, «sin apostar») a 12 px; a 10-11 no se leía. */}
                      {filas.every((fila) => !fila.signos[slug]) && (
                        <span className="block text-[12px] font-normal text-white/45">
                          sin apostar
                        </span>
                      )}
                    </span>
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody>
            {filas.map((fila) => (
              <tr key={fila.indice} className="border-t border-white/[0.06]">
                <td className="py-2 pr-3">
                  <span className="flex items-baseline gap-2">
                    <span className="min-w-0">
                      <Equipo nombre={fila.partido.local} className="block truncate text-white/85" />

                      <Equipo nombre={fila.partido.visitante} className="block truncate text-[12px] text-white/55" />
                    </span>

                    {fila.resultado && (
                      <span className="shrink-0 rounded-md border border-white/15 px-1.5 py-0.5 text-[12px] font-semibold text-white/75">
                        {fila.resultado}
                      </span>
                    )}
                  </span>

                  {/* Lo que se comenta: el pleno y el que se la jugó solo. */}
                  <span className="mt-1 flex flex-wrap gap-1">
                    {fila.unanime && (
                      <span className="rounded-full bg-[#C8A96B]/10 px-2 py-0.5 text-[12px] text-[#C8A96B]">
                        Todos igual
                      </span>
                    )}

                    {fila.solitarios.map((slug) => (
                      <span
                        key={slug}
                        className="rounded-full bg-[#C8A96B]/10 px-2 py-0.5 text-[12px] text-[#C8A96B]"
                        title={`Es el único que puso ${fila.signos[slug]}: ${
                          NOMBRE_DEL_SIGNO[fila.signos[slug] as Signo]
                        }`}
                      >
                        Solo{" "}
                        {(() => {
                          const persona = PERSONA_POR_SLUG.get(slug);

                          return persona ? nombreCorto(persona) : slug;
                        })()}
                      </span>
                    ))}
                  </span>
                </td>

                {/* La tira de reparto: 1 en dorado, X en gris, 2 en azul. */}
                <td className="min-w-[112px] px-1 py-2 pr-3">
                  <Reparto votos={fila.votos} total={fila.rellenado} alto={22} />
                </td>

                {jugadores.map((slug) => (
                  <td key={slug} className="px-1 py-2 text-center">
                    <span
                      className={`inline-flex h-8 w-9 items-center justify-center rounded-md border text-[13px] font-semibold ${tono(
                        fila.signos[slug],
                        fila.resultado,
                      )}`}
                      title={
                        fila.signos[slug]
                          ? NOMBRE_DEL_SIGNO[fila.signos[slug] as Signo]
                          : "No lo puso"
                      }
                    >
                      {fila.signos[slug] ?? "·"}
                    </span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>

          {hayResultados && (
            <tfoot>
              <tr className="border-t border-white/10">
                <td
                  colSpan={2}
                  className="py-2 text-[12px] uppercase tracking-[0.12em] text-white/40"
                >
                  Aciertos
                </td>

                {marcadores.map(({ slug, marcador }) => (
                  <td key={slug} className="px-1 py-2 text-center">
                    <span
                      className={`inline-flex items-center gap-1 text-[12px] tabular-nums ${
                        marcador.aciertos === mejor && mejor > 0
                          ? "font-semibold text-[#C8A96B]"
                          : "text-white/60"
                      }`}
                    >
                      {marcador.aciertos === mejor && mejor > 0 && (
                        <Trophy size={11} aria-label="El que más acertó" />
                      )}
                      {marcador.aciertos}
                    </span>
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <p className="mt-3 text-[12px] leading-relaxed text-white/50">
        Casilla vacía: no apostó. La copa marca, en la fila de aciertos, al que más acertó de la jornada (si empatan, la llevan todos).
      </p>
    </Panel>
  );
}

/**
 * Un equipo de la parrilla, a su ficha de rival (27/11/2026, marketing); y,
 * 05/12/2026 (marketing), sus goles en vídeo (en el pop-up, sin salir) y su
 * ABP con el equipo ya elegido, como en las apuestas.
 */
function Equipo({ nombre, className }: { nombre: string; className: string }) {
  const sinBloque = className.replace(/\b(block|truncate)\b/g, "").trim();

  return (
    <span className="flex min-w-0 items-baseline gap-1.5">
      <Link href={`/rivals?equipo=${encodeURIComponent(nombre)}`} title={`Ficha de ${nombre}`} className={`${sinBloque} min-w-0 truncate underline-offset-2 hover:underline`}>
        {nombre}
      </Link>
      <BotonGolesEnVideo
        equipo={nombre}
        title={`Los goles de ${nombre} en vídeo, de seguido o uno a uno`}
        className="shrink-0 text-[11.5px] font-semibold text-[#C8A96B]/85 underline-offset-2 hover:text-[#C8A96B] hover:underline"
      >
        ▶ Goles
      </BotonGolesEnVideo>
      <Link
        href={`/scout-rival-abp?equipo=${encodeURIComponent(nombre)}`}
        title={`El balón parado de ${nombre}`}
        className="shrink-0 text-[11.5px] font-semibold text-[#C8A96B]/85 underline-offset-2 hover:text-[#C8A96B] hover:underline"
      >
        ABP
      </Link>
    </span>
  );
}
