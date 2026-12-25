"use client";

/**
 * QUÉ SE VE EN LOS ANÁLISIS (Ajustes → Acceso y preferencias). Los dos
 * interruptores de `ajustes:textos` (sacados de app/ajustes/page.tsx el
 * 25/12/2026, misma lógica):
 *  - «Textos explicativos» (02/10/2026): el método de ABP, banda, faltas y
 *    transiciones; apagado, sólo las conclusiones.
 *  - «Qué entrenar y microciclo» (13/12/2026): «Qué entrenamos», tareas MD,
 *    «Qué hacemos esta semana» y «Llevar al microciclo». Apagado por defecto.
 * Cada uno se guarda por su lado en /api/textos (sólo el administrador).
 */

import { useState, type ReactNode } from "react";
import { BookOpenText, Dumbbell } from "lucide-react";
import { toast } from "sonner";

import { Bloque, InfoTip } from "@/components/ui/kit";
import { avisaCambioTextos, useTextosEntrenar, useTextosExplicativos } from "@/components/ui/textos-analisis";

/** El interruptor de la casa: oro encendido, gris apagado. */
export function Interruptor({ encendido, onCambia, etiqueta, deshabilitado = false }: { encendido: boolean; onCambia: () => void; etiqueta: string; deshabilitado?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={encendido}
      disabled={deshabilitado}
      onClick={onCambia}
      className={`relative h-6 w-11 shrink-0 rounded-full border transition disabled:opacity-50 ${encendido ? "border-[#C8A96B] bg-[#C8A96B]" : "border-white/15 bg-white/10"}`}
    >
      <span className="sr-only">{etiqueta}</span>
      <span className={`absolute top-0.5 h-[18px] w-[18px] rounded-full bg-white shadow transition-all ${encendido ? "left-[22px]" : "left-0.5"}`} />
    </button>
  );
}

/** Una fila con icono, nombre, una línea de qué hace, su ⓘ y el interruptor. */
export function FilaInterruptor({
  icono,
  titulo,
  linea,
  info,
  encendido,
  onCambia,
  deshabilitado,
}: {
  icono: ReactNode;
  titulo: string;
  linea: ReactNode;
  info?: ReactNode;
  encendido: boolean;
  onCambia: () => void;
  deshabilitado?: boolean;
}) {
  return (
    <div className="flex min-w-0 items-center justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <p className="flex items-center gap-2 text-sm font-semibold text-white">
          {icono}
          <span className="min-w-0 break-words">{titulo}</span>
          {info && <InfoTip etiqueta={`Qué hace: ${titulo}`}>{info}</InfoTip>}
        </p>
        <p className="mt-0.5 text-[12px] leading-relaxed text-white/55">{linea}</p>
      </div>
      <Interruptor encendido={encendido} onCambia={onCambia} etiqueta={titulo} deshabilitado={deshabilitado} />
    </div>
  );
}

function useGuardaTexto(campo: "explicativos" | "entrenar", frases: { si: string; no: string }) {
  const [guardando, setGuardando] = useState(false);
  const cambia = async (nuevo: boolean) => {
    setGuardando(true);
    try {
      const respuesta = await fetch("/api/textos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [campo]: nuevo }),
      });
      const datos = (await respuesta.json()) as { ok?: boolean; error?: string };
      if (!respuesta.ok || !datos.ok) throw new Error(datos.error ?? `HTTP ${respuesta.status}`);
      avisaCambioTextos();
      toast.success(nuevo ? frases.si : frases.no);
    } catch (error) {
      toast.error("No se ha podido cambiar", { description: error instanceof Error ? error.message : "" });
    } finally {
      setGuardando(false);
    }
  };
  return { guardando, cambia };
}

export function TextosAnalisis() {
  const explicativos = useTextosExplicativos();
  const entrenar = useTextosEntrenar();
  const t = useGuardaTexto("explicativos", { si: "Textos explicativos visibles para todos", no: "Textos explicativos escondidos" });
  const e = useGuardaTexto("entrenar", { si: "Consejos de entrenamiento visibles para todos", no: "Consejos de entrenamiento escondidos" });
  const n = Number(explicativos) + Number(entrenar);

  return (
    <Bloque
      id="textos"
      titulo="Qué se ve en los análisis"
      frase={n === 0 ? "Sólo datos y conclusiones: los dos apagados" : `${n} de 2 encendidos, para todos`}
      info="Valen para toda la plataforma y para todos los que entran. Las conclusiones se ven siempre; esto sólo enseña o esconde el método y los consejos de entrenamiento. Cada interruptor se guarda al pulsarlo."
    >
      <div className="divide-y divide-white/[0.07]">
        <FilaInterruptor
          icono={<BookOpenText size={15} className="shrink-0 text-[#C8A96B]" aria-hidden />}
          titulo="Textos explicativos"
          linea="Cómo se ha hecho cada análisis y la lectura de cada panel."
          info="ABP, saques de banda, faltas y transiciones. Apagados, se ven sólo las conclusiones; encendidos, también cómo se ha hecho cada análisis y la lectura de cada panel."
          encendido={explicativos}
          deshabilitado={t.guardando}
          onCambia={() => void t.cambia(!explicativos)}
        />
        <FilaInterruptor
          icono={<Dumbbell size={15} className="shrink-0 text-[#C8A96B]" aria-hidden />}
          titulo="Qué entrenar y microciclo"
          linea="Consejos de entrenamiento y «Llevar al microciclo». Apagado por defecto."
          info="«Qué entrenamos», las tareas MD de cada jugador, «Qué hacemos esta semana» y «Llevar al microciclo», en todos los análisis. Apagados (por defecto), se ven sólo los datos y sus conclusiones."
          encendido={entrenar}
          deshabilitado={e.guardando}
          onCambia={() => void e.cambia(!entrenar)}
        />
      </div>
    </Bloque>
  );
}
