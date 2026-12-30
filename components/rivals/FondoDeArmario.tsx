"use client";

/**
 * FONDO DE ARMARIO (/rivals, plantilla por puesto, 30/12/2026, idea de X
 * aprobada por el analista). Junto a cada titular del once probable, su
 * recambio natural, la diferencia de percentil en las métricas de su puesto y
 * los minutos de cada uno; «sin relevo» si cae 20 puntos o más o si no hay
 * recambio con 270′. Las bajas salen de la hoja (`bajaDe`: estado o etiqueta
 * de su ficha); además se puede marcar a un titular como baja con un toque
 * que sólo vale en este aparato y no se guarda: la etiqueta pasa a la
 * cabecera con el sustituto previsto. Cuentas en `lib/rivals/hueco-plantilla.ts`.
 */

import { useMemo, useState } from "react";

import { Bloque, ESTADO, Pastilla } from "@/components/ui/kit";
import { useAsoma } from "@/hooks/useAsoma";
import { useJugadoresCategoria } from "@/hooks/useJugadoresCategoria";
import {
  CAIDA_SIN_RELEVO,
  fondoDeArmario,
  jugadoresDelEquipo,
  LABEL_PUESTO_FINO,
  MINUTOS_REFERENCIA,
  MINUTOS_RELEVO,
  referenciasFinas,
  type Relevo,
} from "@/lib/rivals/hueco-plantilla";

type Props = {
  equipo: string;
  /** Su once probable, con el nombre de Wyscout de cada uno. */
  titulares: string[];
  /** Los de baja en la hoja, con el nombre de Wyscout. */
  bajas: string[];
  nombreDe?: (wyscout: string) => string;
};

const min = (m: number) => `${Math.round(m).toLocaleString("es-ES")}′`;
const firma = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v)}`;
const LADO: Record<string, string> = { I: " izq.", D: " dcho.", C: "" };

export function FondoDeArmario(props: Props) {
  const { caja, abierto } = useAsoma<HTMLDivElement>();
  return (
    <div ref={caja} className="min-w-0">
      {abierto && props.equipo && props.titulares.length >= 7 && <Lista {...props} />}
    </div>
  );
}

function Lista({ equipo, titulares, bajas, nombreDe }: Props) {
  const todos = useJugadoresCategoria();
  /* El toque local: quién se marca como baja aquí (no se guarda), por equipo. */
  const [marcadas, setMarcadas] = useState<{ equipo: string; nombres: string[] }>({ equipo: "", nombres: [] });
  const locales = useMemo(() => (marcadas.equipo === equipo ? marcadas.nombres : []), [marcadas, equipo]);
  const todasBajas = useMemo(() => [...new Set([...bajas, ...locales])], [bajas, locales]);

  const refs = useMemo(() => (todos?.length ? referenciasFinas(todos) : null), [todos]);
  const delEquipo = useMemo(() => (todos?.length ? jugadoresDelEquipo(todos, equipo) : []), [todos, equipo]);
  const relevos = useMemo(() => (refs && delEquipo.length ? fondoDeArmario(delEquipo, titulares, todasBajas, refs) : null), [refs, delEquipo, titulares, todasBajas]);

  if (!relevos?.length) return null;
  const nombre = (w: string) => nombreDe?.(w) || w;
  const cambia = (w: string) =>
    setMarcadas({ equipo, nombres: locales.includes(w) ? locales.filter((x) => x !== w) : [...locales, w] });

  const deBaja = relevos.filter((r) => r.baja);
  const sinRelevo = relevos.filter((r) => r.sinRelevo && !r.baja);
  const quien = (r: Relevo) => (r.recambio ? `entra ${nombre(r.recambio.jugador)}${r.diferencia !== null ? ` (${firma(r.diferencia)})` : ""}` : "sin recambio");
  const frase = deBaja.length
    ? deBaja.map((r) => `Baja de ${nombre(r.titular.jugador)}: ${r.sinRelevo ? "sin relevo, " : ""}${quien(r)}`).join(" · ")
    : sinRelevo.length
      ? `${sinRelevo.length} de ${relevos.length} titulares sin relevo: ${sinRelevo.map((r) => nombre(r.titular.jugador)).join(", ")}`
      : `Los ${relevos.length} titulares tienen relevo de su nivel`;

  return (
    <Bloque
      id="x-idea-2136765399647883587-1"
      titulo="Fondo de armario"
      frase={frase}
      info={
        <>
          <p>
            Junto a cada titular de su once probable, su recambio natural: del mismo puesto (primera sigla de Wyscout), no titular ni de baja, primero el del mismo lado y luego el de más minutos. La diferencia es el
            percentil medio del recambio menos el del titular en las métricas clave del puesto del titular (las de «El hueco de su plantilla»), contra la categoría con {MINUTOS_REFERENCIA}′ o más.
          </p>
          <p className="mt-2">
            «Sin relevo»: cae {CAIDA_SIN_RELEVO} puntos o más, o no hay recambio con {MINUTOS_RELEVO}′. Las bajas vienen de la hoja (estado o etiqueta de su ficha); «Marcar baja» es sólo para mirar aquí: no se guarda ni cambia el once.
          </p>
        </>
      }
    >
      <ul className="grid min-w-0 gap-1.5">
        {relevos.map((r) => {
          const local = locales.includes(r.titular.jugador);
          const deHoja = bajas.includes(r.titular.jugador);
          return (
            <li key={r.titular.jugador} className={`min-w-0 rounded-lg border px-2.5 py-2 ${r.baja ? "border-white/20 bg-white/[0.05]" : "border-white/10 bg-white/[0.02]"}`}>
              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[12px]">
                <span className="w-16 shrink-0 font-mono text-[10px] uppercase tracking-wider text-white/45">
                  {LABEL_PUESTO_FINO[r.titular.puesto]}
                  {LADO[r.titular.lado]}
                </span>
                <span className={`min-w-0 truncate font-medium ${r.baja ? "text-white/55 line-through" : "text-white/90"}`}>{nombre(r.titular.jugador)}</span>
                <span className="font-mono tabular-nums text-white/50">
                  P{Math.round(r.titular.media ?? 0)} · {min(r.titular.minutos)}
                </span>
                <span className="text-white/40" aria-hidden>
                  →
                </span>
                {r.recambio ? (
                  <>
                    <span className="min-w-0 truncate text-white/85">{nombre(r.recambio.jugador)}</span>
                    <span className="font-mono tabular-nums text-white/50">
                      P{Math.round(r.recambio.media ?? 0)} · {min(r.recambio.minutos)}
                    </span>
                  </>
                ) : (
                  <span className="text-white/55">nadie del puesto</span>
                )}
                <span className="ml-auto flex shrink-0 items-center gap-1.5">
                  {r.diferencia !== null && <span className="font-mono text-[12px] font-semibold tabular-nums text-white/80">{firma(r.diferencia)}</span>}
                  {r.sinRelevo && <Pastilla color={ESTADO.mal}>sin relevo</Pastilla>}
                  {deHoja ? (
                    <Pastilla color={ESTADO.alto}>baja en la hoja</Pastilla>
                  ) : (
                    <button
                      type="button"
                      onClick={() => cambia(r.titular.jugador)}
                      aria-pressed={local}
                      className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${local ? "border-[#C8A96B]/60 bg-[#C8A96B]/15 text-white" : "border-white/15 text-white/60 hover:text-white"}`}
                    >
                      {local ? "Quitar baja" : "Marcar baja"}
                    </button>
                  )}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </Bloque>
  );
}
