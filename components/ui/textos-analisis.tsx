"use client";

/**
 * TEXTOS DE LOS ANÁLISIS: LO QUE EXPLICA Y LO QUE CONCLUYE.
 *
 * En ABP, saques de banda, faltas y transiciones (02/10/2026):
 *
 * - `<Explicativo>` envuelve lo que cuenta **cómo** se ha hecho el análisis
 *   —de dónde salen los datos, qué cuenta como qué, cómo se lee un panel—. Va
 *   escondido salvo que el administrador lo encienda en Ajustes («Textos
 *   explicativos»).
 * - `<Conclusiones>` es lo contrario: tres o cuatro frases cortas con **qué
 *   dice** lo que se está viendo. Se ve siempre y se calcula con los mismos
 *   datos (y el mismo filtro) que los gráficos.
 *
 * El interruptor se lee una vez por carga de página (`/api/textos`) y se
 * comparte entre todos los `<Explicativo>`; mientras no llega, escondidos.
 */

import { useEsJugador } from "@/hooks/useRolPlataforma";
import { pantallaDeJugador } from "@/lib/acceso/rutas";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { Lightbulb } from "lucide-react";

let enVuelo: Promise<{ explicativos: boolean; entrenar: boolean }> | null = null;

const EVENTO = "rmcf-textos";

/** Para que Ajustes, al cambiarlo, lo vuelva a leer sin recargar. */
export function avisaCambioTextos() {
  enVuelo = null;

  window.dispatchEvent(new Event(EVENTO));
}

function leeInterruptor() {
  enVuelo ??= fetch("/api/textos", { cache: "no-store" })
    .then((r) => r.json() as Promise<{ explicativos?: boolean; entrenar?: boolean }>)
    .then((d) => ({ explicativos: Boolean(d.explicativos), entrenar: Boolean(d.entrenar) }))
    .catch(() => ({ explicativos: false, entrenar: false }));

  return enVuelo;
}

function useInterruptor(cual: "explicativos" | "entrenar") {
  const [encendidos, setEncendidos] = useState(false);

  const [testigo, setTestigo] = useState(0);

  useEffect(() => {
    let cancelado = false;

    leeInterruptor().then((valor) => {
      if (!cancelado) setEncendidos(valor[cual]);
    });

    return () => {
      cancelado = true;
    };
  }, [testigo, cual]);

  useEffect(() => {
    const recarga = () => setTestigo((n) => n + 1);

    window.addEventListener(EVENTO, recarga);

    return () => window.removeEventListener(EVENTO, recarga);
  }, []);

  return encendidos;
}

export function useTextosExplicativos() {
  return useInterruptor("explicativos");
}

/**
 * QUÉ ENTRENAR (13/12/2026, el analista: «elimina los mensajes de qué entrenar,
 * qué hacer en el microciclo, etc. por defecto y que desde admin se puedan
 * activar»). Los consejos de entrenamiento, las tareas MD y el botón «Llevar al
 * microciclo» sólo se ven si el administrador lo enciende en Ajustes.
 */
export function useTextosEntrenar() {
  return useInterruptor("entrenar");
}

/** Una frase que es un consejo de entrenamiento (para quitarla de listas de conclusiones). */
export const esFraseEntrenar = (t: string) => /^\s*(qué entrenamos|qué entrenar|para entrenar|lo que pide (la semana|trabajo)|qué hacemos esta semana|al microciclo|llevar(la)? al microciclo)/i.test(t);

/** «… frente a 36 % → tarea de córner» → «… frente a 36 %» (la flecha a la tarea, fuera). */
export const quitaTarea = (t: string) => t.replace(/\s*→\s*(tarea|entrenar|trabajar)\b[^.]*/i, "");

/** Dentro de una lectura, fuera las frases de tarea («Tarea: …», «Sin tarea nueva: …», «Criterio de éxito …»). */
export const quitaFrasesTarea = (t: string) =>
  t
    .split(/(?<=\.)\s+(?=[A-ZÁÉÍÓÚÑ¿«])/)
    .filter((f) => !/^(tarea\b|sin tarea nueva|criterio\b|qué entrenamos|en el campo: tarea)/i.test(f))
    .join(" ")
    .trim();

/** Lo que propone qué entrenar: sólo si el administrador lo ha encendido. */
export function Entrenar({ children }: { children: ReactNode }) {
  const encendidos = useTextosEntrenar();

  return encendidos ? <>{children}</> : null;
}

/** Lo que explica el método: sólo si el administrador lo ha encendido. */
export function Explicativo({ children }: { children: ReactNode }) {
  const encendidos = useTextosExplicativos();

  return encendidos ? <>{children}</> : null;
}

/** Las conclusiones de lo que se ve, en pocas palabras. Sin frases, no pinta nada. */
export function Conclusiones({
  items,
  titulo = "Conclusiones",
  titular,
  enlace,
  className = "",
}: {
  items: (string | null | undefined | false)[];
  titulo?: string;
  /** 10/11/2026 (jueces): una frase con verbo y dato, en grande, antes de la lista. */
  titular?: string;
  /** Adónde lleva «qué entrenamos» (la tarea en el microciclo). */
  enlace?: { href: string; rotulo: string };
  className?: string;
}) {
  const entrenar = useTextosEntrenar();
  const frases = items
    .filter((x): x is string => Boolean(x && x.trim()) && (entrenar || !esFraseEntrenar(x as string)))
    .map((f) => (entrenar ? f : quitaFrasesTarea(f)))
    .filter(Boolean);
  if (!entrenar) {
    enlace = undefined;
    if (titular) titular = quitaTarea(titular);
  }
  /* Los jugadores no tienen el microciclo: sin ese enlace (18/11/2026). */
  const esJugador = useEsJugador();
  if (esJugador && enlace && !pantallaDeJugador(enlace.href.split("?")[0])) enlace = undefined;

  if (!frases.length && !titular) return null;

  return (
    <section
      aria-label={titulo}
      className={`min-w-0 rounded-2xl border border-[#C8A96B]/25 bg-[#C8A96B]/[0.05] px-4 py-3 sm:px-5 ${className}`}
    >
      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.22em] text-[#C8A96B]">
        <Lightbulb size={12} aria-hidden />
        {titulo}
      </p>
      {titular ? <p className="mt-1.5 text-base font-semibold leading-snug text-white/90 md:text-lg">{titular}</p> : null}
      <ul className="mt-2 grid gap-x-6 gap-y-1.5 text-[13px] leading-snug text-white/80 md:grid-cols-2">
        {frases.map((frase) => (
          <li key={frase} className="flex min-w-0 gap-2">
            <span className="mt-[7px] h-1 w-1 shrink-0 rounded-full bg-[#C8A96B]" aria-hidden />
            <span className="min-w-0">{frase}</span>
          </li>
        ))}
      </ul>
      {enlace ? (
        <Link
          href={enlace.href}
          className="mt-2 inline-block text-[13px] font-semibold underline underline-offset-2"
          style={{ color: "var(--rmcf-gold-ink)" }}
        >
          {enlace.rotulo}
        </Link>
      ) : null}
    </section>
  );
}
