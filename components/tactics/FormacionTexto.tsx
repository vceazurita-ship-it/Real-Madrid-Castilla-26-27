"use client";

/*
| «DESCRIBE EL SISTEMA» (24/12/2026, idea de X de @officialffsnews).
|
| Una línea de texto encima del campo: «4-3-3 con el lateral izquierdo alto y
| el pivote entre centrales en salida» y las fichas se van solas a su sitio.
| Las cuentas viven en `lib/tactics/formacionTexto.ts`; aquí se decide si hace
| falta la IA (sólo si las reglas no entienden algo) y se le pasa el resultado
| al tablero, que es quien guarda (y deja deshacer).
*/

import { useId, useState } from "react";
import { Loader2, Sparkles, Wand2 } from "lucide-react";
import { toast } from "sonner";

import { InfoTip } from "@/components/ui/kit";
import { contextoParaIa, leeTexto, planDeIa, type PlanFormacion } from "@/lib/tactics/formacionTexto";
import type { TacticToken } from "@/lib/tactics/types";
import { cn } from "@/lib/utils";

const EJEMPLOS = [
  "4-3-3 con el lateral izquierdo alto y el pivote entre centrales en salida",
  "3-2-5 en ataque, bloque medio 4-4-2 sin balón",
  "el once del Castilla del último partido en 4-2-3-1",
  "el rival en 5-3-2 bloque bajo con carrileros altos",
];

export type ResultadoTexto = {
  planes: PlanFormacion[];
  /** Pide nuestro once del último partido (la pantalla lo trae de Valoraciones). */
  ultimoOnce: boolean;
  /** De dónde sale: reglas, IA o reglas porque la IA no contestó. */
  motor: "reglas" | "ia" | "reglas-sin-ia";
};

export default function FormacionTexto({
  tokens,
  deshabilitado,
  equipoPorDefecto = "home",
  onAplica,
}: {
  tokens: TacticToken[];
  deshabilitado?: boolean;
  equipoPorDefecto?: "home" | "away";
  /** Devuelve cuántas escenas se han creado o cambiado (para el aviso). */
  onAplica: (resultado: ResultadoTexto) => Promise<void> | void;
}) {
  const [texto, setTexto] = useState("");
  const [ocupado, setOcupado] = useState(false);
  /* En /pizarra hay dos tableros: cada caja con sus propios ids. */
  const base = useId();
  const idEntrada = `${base}-entrada`;
  const idEjemplos = `${base}-ejemplos`;

  const coloca = async () => {
    const limpio = texto.trim();
    if (!limpio || ocupado) return;

    const reglas = leeTexto(limpio, equipoPorDefecto);
    const bastan = reglas.planes.length > 0 && reglas.dudas.length === 0;

    if (bastan) {
      await onAplica({ planes: reglas.planes, ultimoOnce: reglas.ultimoOnce, motor: "reglas" });
      return;
    }

    /* Algo no se entiende: se pregunta a la IA (Gemini 2.5 Flash, gratis). */
    setOcupado(true);
    try {
      const r = await fetch("/api/formacion-texto", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texto: limpio, contexto: contextoParaIa(tokens) }),
      });
      const j = (await r.json().catch(() => null)) as { success?: boolean; saturado?: boolean; result?: { escenas?: unknown[] } } | null;
      const deIa = (j?.success ? j.result?.escenas ?? [] : [])
        .map((e) => planDeIa(e, equipoPorDefecto))
        .filter((p): p is PlanFormacion => p !== null);

      if (deIa.length) {
        await onAplica({ planes: deIa, ultimoOnce: reglas.ultimoOnce, motor: "ia" });
        return;
      }

      const porque = r.status === 429 || j?.saturado ? "la IA gratuita ha llegado a su cupo de hoy" : "la IA no ha devuelto un sistema válido";

      if (reglas.planes.length) {
        toast.message(`Colocado con las reglas: ${porque}.`, {
          description: reglas.dudas.length ? `Sin aplicar: «${reglas.dudas.join("», «")}». Muévelos a mano o prueba con otras palabras.` : undefined,
        });
        await onAplica({ planes: reglas.planes, ultimoOnce: reglas.ultimoOnce, motor: "reglas-sin-ia" });
      } else {
        toast.error(`No he encontrado un sistema en el texto y ${porque}.`, { description: "Prueba con el dibujo delante: «4-4-2 bloque bajo…»." });
      }
    } catch {
      if (reglas.planes.length) {
        toast.message("Sin conexión con la IA: colocado con las reglas.");
        await onAplica({ planes: reglas.planes, ultimoOnce: reglas.ultimoOnce, motor: "reglas-sin-ia" });
      } else toast.error("No he encontrado un sistema en el texto (y no hay conexión con la IA).");
    } finally {
      setOcupado(false);
    }
  };

  return (
    <form
      id="x-idea-formacion-texto"
      data-export-hide
      onSubmit={(e) => {
        e.preventDefault();
        void coloca();
      }}
      className="flex min-w-0 flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.03] px-2.5 py-2"
    >
      <label htmlFor={idEntrada} className="flex shrink-0 items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C8A96B]">
        <Wand2 size={13} aria-hidden />
        Describe el sistema
      </label>
      <input
        id={idEntrada}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        disabled={deshabilitado || ocupado}
        list={idEjemplos}
        placeholder="4-3-3 con el lateral izquierdo alto y el pivote entre centrales en salida"
        className="min-w-0 flex-1 basis-56 rounded-xl border border-white/10 bg-[#0B0F14]/60 px-3 py-1.5 text-[13px] text-white/90 placeholder:text-white/35 focus:border-[#C8A96B]/60 focus:outline-none"
        maxLength={600}
        autoComplete="off"
      />
      <datalist id={idEjemplos}>
        {EJEMPLOS.map((e) => (
          <option key={e} value={e} />
        ))}
      </datalist>
      <button
        type="submit"
        disabled={deshabilitado || ocupado || !texto.trim()}
        className={cn(
          "inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-[12px] font-semibold transition",
          "bg-[#C8A96B] text-[#0B0F14] hover:bg-[#d6ba80] disabled:cursor-not-allowed disabled:opacity-50",
        )}
      >
        {ocupado ? <Loader2 size={13} className="animate-spin" aria-hidden /> : <Sparkles size={13} aria-hidden />}
        {ocupado ? "Preguntando a la IA…" : "Colocar"}
      </button>
      <InfoTip etiqueta="Cómo funciona «Describe el sistema»">
        Escribe el dibujo y sus matices y las fichas van solas a su sitio. Entiende cualquier dibujo que sume diez (4-4-2,
        4-1-4-1, 3-2-5, 2-3-5…), «bloque alto/medio/bajo», «con/sin balón», «en salida», «el rival» y retoques como
        «lateral izquierdo alto», «pivote entre centrales», «extremos por dentro», «falso 9» o «carrileros altos». Varias
        frases con su dibujo («3-2-5 en ataque, 4-4-2 sin balón») son varias escenas. Se mueven los jugadores que ya están en
        el campo (cada uno al sitio más cercano que case con su puesto) y se añaden los que falten; «el once del último
        partido» trae a los titulares de Valoraciones. Si las reglas no entienden algo, pregunta a la IA (Gemini, gratis);
        si la IA no contesta, se queda lo de las reglas y lo dice. Se puede deshacer.
      </InfoTip>
    </form>
  );
}
