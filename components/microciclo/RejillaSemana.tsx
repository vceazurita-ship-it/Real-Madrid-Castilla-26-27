"use client";

/**
 * LA SEMANA EN REJILLA, COMO LA HOJA SEMANAL (26/12/2026).
 *
 * Una columna por día y, por cada bloque (T1, T2…), las filas de la hoja del
 * cuerpo técnico: Comportamiento / conducta, Contenido, Tarea y Tiempo (y la
 * fase, que se propone sola). Se escribe directamente en la celda:
 *
 * - **Tab** pasa al día siguiente y **Intro** baja a la fila de abajo (Mayús
 *   para volver), como en el Excel. Esc suelta la celda.
 * - Cada celda ofrece **fichas** con lo más escrito en ese MD y en la
 *   temporada (y el autocompletado del navegador con toda la lista). Pulsar
 *   una la pone y baja a la siguiente fila.
 * - La tarea nace al escribir en el bloque siguiente al último; los bloques
 *   más abajo esperan apagados, para que no queden huecos en la numeración.
 * - El tipo de tarea se escribe como en la hoja al salir de la celda
 *   («J. de posesión» → «Juego de Posesión»): así se sigue agrupando.
 *
 * Es sólo la cara. Los cambios pasan por `onCambia` como cualquier otro del
 * editor (con deshacer) y se escriben en la hoja con «Escribir en la hoja».
 */

import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Moon, Sparkles, Trophy } from "lucide-react";

import type { RegistroTarea } from "@/lib/abp/registro";
import { minutosDe, type MicroNuevo, type Sugerencias, type TareaNueva } from "@/lib/registro/hoja";
import { minutosHabituales, type Ejercicio } from "@/lib/registro/rellenar";
import {
  FILAS_REJILLA,
  frecuentesDeCelda,
  indiceDeFrecuentes,
  ponEnCelda,
  soloPartido,
  tareasDeEntreno,
  tipoCanonico,
  type CampoRejilla,
} from "@/lib/registro/rejilla";
import { etiquetaDia } from "@/lib/abp/ventana";
import { colorDeFase } from "@/components/microciclo/TableroSemana";

type Foco = { sesion: number; bloque: number; campo: CampoRejilla };

const NF = FILAS_REJILLA.length;

/** Cuántas filas de bloques se ven de partida: las de la hoja semanal. */
const BLOQUES_MINIMOS = 4;

const CELDA =
  "block w-full min-w-0 rounded-md border border-transparent bg-transparent px-1.5 py-1 text-[12px] leading-tight text-white outline-none transition placeholder:text-white/30 hover:border-white/10 focus:border-[#C8A96B]/60 focus:bg-white/[0.05] disabled:cursor-not-allowed disabled:opacity-40";

export function RejillaSemana({
  micro,
  sugerencias,
  catalogo,
  historico,
  onCambia,
  onLibre,
  onCopiaDia,
  tipoDelDia,
  onRellenaDia,
}: {
  micro: MicroNuevo;
  sugerencias: Sugerencias;
  catalogo: Ejercicio[];
  historico: RegistroTarea[];
  /** El cambio sobre el micro de ese momento; `agrupa` junta lo tecleado en un paso de deshacer. */
  onCambia: (actualiza: (actual: MicroNuevo) => MicroNuevo, agrupa?: string) => void;
  onLibre: (fecha: string, libre: boolean) => void;
  onCopiaDia: (desde: number, hasta: number) => void;
  /** «Sesión tipo del MD-3 (4 tareas)» si el día está vacío y hay con qué rellenarlo. */
  tipoDelDia: (indice: number) => string | null;
  onRellenaDia: (indice: number) => void;
}) {
  const raiz = useRef<HTMLDivElement>(null);
  const [foco, setFoco] = useState<Foco | null>(null);

  const indice = useMemo(() => indiceDeFrecuentes(historico), [historico]);
  const contexto = useMemo(() => ({ catalogo, tipos: sugerencias.tipos }), [catalogo, sugerencias.tipos]);
  const minutosPorDia = minutosDe(micro.sesiones).porFecha;

  const sesiones = micro.sesiones;
  const masLarga = Math.max(0, ...sesiones.map((sesion) => (sesion.libre ? 0 : tareasDeEntreno(sesion).length)));
  /* Siempre uno libre debajo de la más larga, para seguir escribiendo. */
  const bloques = Math.max(BLOQUES_MINIMOS, masLarga + 1);

  const editable = (s: number) => {
    const sesion = sesiones[s];

    return Boolean(sesion) && !sesion.libre && !soloPartido(sesion);
  };

  const tareaDe = (s: number, b: number): TareaNueva | undefined => tareasDeEntreno(sesiones[s])[b];

  const escribe = (s: number, b: number, cambio: Partial<TareaNueva>) => {
    const campo = Object.keys(cambio).join(",");

    onCambia((actual) => ponEnCelda(actual, s, b, cambio, contexto), `rejilla-${s}-${b}-${campo}`);
  };

  /** Intro y Mayús+Intro: a la celda de abajo (o de arriba) que se pueda escribir, en el mismo día. */
  const mueve = (fila: number, columna: number, paso: 1 | -1) => {
    const total = bloques * NF;

    for (let r = fila + paso; r >= 0 && r < total; r += paso) {
      const nodo = raiz.current?.querySelector<HTMLInputElement | HTMLSelectElement>(`[data-celda="${r}:${columna}"]`);

      if (nodo && !nodo.disabled) {
        nodo.focus();
        if (nodo instanceof HTMLInputElement) nodo.select();

        return;
      }
    }
  };

  const alTeclear = (evento: KeyboardEvent<HTMLElement>, fila: number, columna: number) => {
    if (evento.key === "Enter" && !evento.altKey && !evento.ctrlKey && !evento.metaKey) {
      evento.preventDefault();
      mueve(fila, columna, evento.shiftKey ? -1 : 1);
    } else if (evento.key === "Escape") {
      (evento.target as HTMLElement).blur();
      setFoco(null);
    }
  };

  /* Las fichas de la celda con el foco. */
  const fichas = useMemo(() => {
    if (!foco) return [];

    const sesion = sesiones[foco.sesion];
    const tarea = sesion ? tareasDeEntreno(sesion)[foco.bloque] : undefined;
    const valor = tarea ? (foco.campo === "tiempo" ? (tarea.tiempo ? String(tarea.tiempo) : "") : String(tarea[foco.campo] ?? "")) : "";
    const respaldo =
      foco.campo === "fase" ? sugerencias.fases : foco.campo === "tipoTarea" ? sugerencias.tipos : foco.campo === "contenidoPrincipal" ? sugerencias.principales : foco.campo === "contenidoSecundario" ? sugerencias.secundarios : [];

    return frecuentesDeCelda(indice, foco.campo, { md: sesion?.md ?? "", tipoTarea: tarea?.tipoTarea, valor, respaldo });
  }, [foco, sesiones, indice, sugerencias]);

  const ponFicha = (valor: string) => {
    if (!foco) return;

    const columna = foco.sesion;
    const fila = foco.bloque * NF + FILAS_REJILLA.findIndex((f) => f.campo === foco.campo);

    escribe(foco.sesion, foco.bloque, foco.campo === "tiempo" ? { tiempo: Math.max(0, Math.round(Number(valor) || 0)) } : { [foco.campo]: valor });

    /* Un respiro: la celda de abajo puede nacer con este cambio. */
    window.setTimeout(() => mueve(fila, columna, 1), 0);
  };

  const entrenables = sesiones.map((sesion, i) => ({ sesion, i })).filter(({ i }) => editable(i));

  const rotuloFoco = foco ? FILAS_REJILLA.find((f) => f.campo === foco.campo)?.rotulo.replace(/ \(.*\)$/, "") : "";

  return (
    <div ref={raiz} className="min-w-0">
      <datalist id="rj-contenidoSecundario">
        {sugerencias.secundarios.slice(0, 300).map((v) => (
          <option key={v} value={v} />
        ))}
      </datalist>
      <datalist id="rj-contenidoPrincipal">
        {sugerencias.principales.slice(0, 300).map((v) => (
          <option key={v} value={v} />
        ))}
      </datalist>
      <datalist id="rj-tipoTarea">
        {sugerencias.tipos.slice(0, 300).map((v) => (
          <option key={v} value={v} />
        ))}
      </datalist>

      <div className="min-w-0 overflow-x-auto rounded-xl border border-white/10 [scrollbar-width:thin]">
        <table className="w-full border-collapse text-left" style={{ minWidth: `${7.5 + sesiones.length * 9.5}rem` }}>
          <thead>
            <tr className="border-b border-white/10">
              <th scope="col" className="sticky left-0 z-10 w-[7.5rem] bg-[#121820] px-2 py-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/55">
                Bloque
              </th>
              {sesiones.map((sesion, s) => {
                const partido = soloPartido(sesion);
                const minutos = minutosPorDia[sesion.fecha] ?? 0;
                const escritas = tareasDeEntreno(sesion).filter((t) => t.tipoTarea.trim() || t.contenidoPrincipal.trim() || t.tiempo > 0).length;
                const tipo = editable(s) && escritas === 0 ? tipoDelDia(s) : null;
                const destinos = entrenables.filter(({ i }) => i !== s);

                return (
                  <th key={`${sesion.fecha}-${s}`} scope="col" className="min-w-[9.5rem] border-l border-white/[0.06] px-2 py-2 align-top">
                    <span className="block text-[12px] font-semibold capitalize text-white">{etiquetaDia(sesion.fecha)}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 font-mono text-[11px] tabular-nums text-white/55">
                      {sesion.md || "—"}
                      {partido ? (
                        <span className="inline-flex items-center gap-1">
                          <Trophy size={11} aria-hidden /> partido
                        </span>
                      ) : sesion.libre ? (
                        <span className="inline-flex items-center gap-1">
                          <Moon size={11} aria-hidden /> libre
                        </span>
                      ) : minutos ? (
                        <span>{`· ${minutos}′`}</span>
                      ) : null}
                    </span>
                    {sesion.libre ? (
                      <button
                        type="button"
                        onClick={() => onLibre(sesion.fecha, false)}
                        className="mt-1 rounded-md px-1 text-[11px] font-semibold text-[var(--rmcf-gold-ink)] hover:underline"
                      >
                        Entrenar
                      </button>
                    ) : null}
                    {tipo ? (
                      <button
                        type="button"
                        onClick={() => onRellenaDia(s)}
                        title={tipo}
                        className="mt-1 inline-flex items-center gap-1 rounded-md border border-[#C8A96B]/40 px-1.5 py-0.5 text-[11px] font-semibold text-[var(--rmcf-gold-ink)] transition hover:bg-[#C8A96B]/10"
                      >
                        <Sparkles size={11} aria-hidden /> Sesión tipo
                      </button>
                    ) : null}
                    {escritas > 0 && destinos.length > 0 ? (
                      <select
                        value=""
                        aria-label={`Copiar las tareas del ${etiquetaDia(sesion.fecha)} a otro día`}
                        title="Duplicar este día en otro (las del destino que ya tengan algo se quedan)"
                        onChange={(e) => {
                          const hasta = Number(e.target.value);

                          if (Number.isInteger(hasta) && e.target.value !== "") onCopiaDia(s, hasta);
                        }}
                        className="mt-1 block w-full max-w-[8.5rem] rounded-md border border-white/10 bg-white/[0.03] px-1 py-0.5 text-[11px] text-white/70"
                      >
                        <option value="">Duplicar en…</option>
                        {destinos.map(({ sesion: otra, i }) => (
                          <option key={i} value={i}>
                            {`${etiquetaDia(otra.fecha)}${otra.md ? ` · ${otra.md}` : ""}`}
                          </option>
                        ))}
                      </select>
                    ) : null}
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody>
            {Array.from({ length: bloques }, (_, b) =>
              FILAS_REJILLA.map((fila, f) => {
                const r = b * NF + f;

                return (
                  <tr key={`${b}-${fila.campo}`} className={f === NF - 1 ? "border-b border-white/10" : ""}>
                    <th
                      scope="row"
                      className="sticky left-0 z-10 bg-[#121820] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-white/50"
                      title={fila.rotulo}
                    >
                      {f === 0 ? <span className="mr-1 font-mono text-[11px] tracking-normal text-[var(--rmcf-gold-ink)]">{`T${b + 1}`}</span> : null}
                      {fila.corto}
                    </th>

                    {sesiones.map((sesion, s) => {
                      const tarea = tareaDe(s, b);
                      const largo = tareasDeEntreno(sesion).length;
                      const abierta = editable(s) && b <= largo;
                      const comun = {
                        "data-celda": `${r}:${s}`,
                        disabled: !abierta,
                        "aria-label": `${fila.rotulo} · T${b + 1} · ${etiquetaDia(sesion.fecha)}`,
                        onFocus: () => setFoco({ sesion: s, bloque: b, campo: fila.campo }),
                        onKeyDown: (e: KeyboardEvent<HTMLElement>) => alTeclear(e, r, s),
                      };

                      let celda;

                      if (fila.campo === "fase") {
                        const fase = tarea?.fase ?? "";

                        celda = (
                          <span className="flex min-w-0 items-center gap-1">
                            {fase ? <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: colorDeFase(fase) }} aria-hidden /> : null}
                            <select {...comun} value={fase} onChange={(e) => escribe(s, b, { fase: e.target.value })} className={`${CELDA} text-[11px] text-white/70`}>
                              <option value="">{abierta ? "—" : ""}</option>
                              {(fase && !sugerencias.fases.includes(fase) ? [fase, ...sugerencias.fases] : sugerencias.fases).map((v) => (
                                <option key={v} value={v}>
                                  {v}
                                </option>
                              ))}
                            </select>
                          </span>
                        );
                      } else if (fila.campo === "tiempo") {
                        const habitual = tarea ? minutosHabituales(tarea, catalogo) : null;

                        celda = (
                          <input
                            {...comun}
                            type="number"
                            inputMode="numeric"
                            min={0}
                            value={tarea?.tiempo ? String(tarea.tiempo) : ""}
                            placeholder={abierta && habitual ? `${habitual.tiempo}′` : undefined}
                            title={habitual ? `Suele durar ${habitual.tiempo}′` : undefined}
                            onChange={(e) => escribe(s, b, { tiempo: Math.max(0, Math.round(Number(e.target.value) || 0)) })}
                            className={`${CELDA} font-mono tabular-nums`}
                          />
                        );
                      } else {
                        const campo = fila.campo;

                        celda = (
                          <input
                            {...comun}
                            type="text"
                            list={`rj-${campo}`}
                            autoComplete="off"
                            value={tarea ? String(tarea[campo] ?? "") : ""}
                            placeholder={abierta && !tarea && f === 0 ? "+ tarea" : undefined}
                            title={tarea ? String(tarea[campo] ?? "") || undefined : undefined}
                            onChange={(e) => escribe(s, b, { [campo]: e.target.value })}
                            onBlur={
                              campo === "tipoTarea"
                                ? (e) => {
                                    const canonico = tipoCanonico(e.target.value, sugerencias.tipos);

                                    if (canonico !== e.target.value) escribe(s, b, { tipoTarea: canonico });
                                  }
                                : undefined
                            }
                            className={`${CELDA} ${campo === "tipoTarea" ? "font-semibold" : ""}`}
                          />
                        );
                      }

                      return (
                        <td key={`${sesion.fecha}-${s}`} className="border-l border-white/[0.06] px-1 py-0.5 align-middle">
                          {celda}
                        </td>
                      );
                    })}
                  </tr>
                );
              }),
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-2 flex min-w-0 flex-wrap items-center gap-1.5" aria-live="polite">
        {foco && fichas.length ? (
          <>
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-white/55">
              {`${rotuloFoco} · ${sesiones[foco.sesion]?.md || etiquetaDia(sesiones[foco.sesion]?.fecha ?? "")}`}
            </span>
            {fichas.map((valor) => (
              <button
                key={valor}
                type="button"
                /* Sin robar el foco a la celda: la ficha se pone y se baja a la siguiente fila. */
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => ponFicha(valor)}
                className="max-w-[16rem] truncate rounded-full border border-white/15 bg-white/[0.04] px-2.5 py-1 text-[12px] text-white/85 transition hover:border-[#C8A96B]/60 hover:bg-[#C8A96B]/10 max-md:min-h-9"
                title={valor}
              >
                {foco.campo === "tiempo" ? `${valor}′` : valor}
              </button>
            ))}
          </>
        ) : (
          <span className="text-[11px] text-white/50">
            Escribe en la celda: Tab pasa al día siguiente, Intro baja a la fila de abajo. Las fichas con lo más usado en cada MD salen aquí.
          </span>
        )}
      </div>
    </div>
  );
}
