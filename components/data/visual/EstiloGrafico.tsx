"use client";

/*
| MODERNO O CLÁSICO (10/12/2026, el analista: «visualizaciones con estilo top,
| muy moderno, visual e impactante pero con estilo, y que también se puedan
| ver de manera más clásica según quiera cada usuario»).
|
| Una preferencia de la web, como «Escudo · Nombre · Ambos»: se guarda en este
| aparato y la leen los gráficos que la admiten. Moderno: degradados, brillo
| en lo destacado, cifras grandes. Clásico: barras planas, rejilla y tablas.
*/

import { useSyncExternalStore } from "react";
import { Sparkles } from "lucide-react";

export type EstiloGrafico = "moderno" | "clasico";

const CLAVE = "graficos:estilo";
const EVENTO = "graficos-estilo";

function lee(): EstiloGrafico {
  try {
    return window.localStorage.getItem(CLAVE) === "clasico" ? "clasico" : "moderno";
  } catch {
    return "moderno";
  }
}

function suscribe(aviso: () => void) {
  window.addEventListener(EVENTO, aviso);
  window.addEventListener("storage", aviso);
  return () => {
    window.removeEventListener(EVENTO, aviso);
    window.removeEventListener("storage", aviso);
  };
}

export function useEstiloGrafico(): [EstiloGrafico, (e: EstiloGrafico) => void] {
  const estilo = useSyncExternalStore(suscribe, lee, () => "moderno" as EstiloGrafico);
  const pon = (e: EstiloGrafico) => {
    try {
      window.localStorage.setItem(CLAVE, e);
    } catch {
      /* sin almacenamiento: dura lo que la página */
    }
    window.dispatchEvent(new Event(EVENTO));
  };
  return [estilo, pon];
}

/** El mando: «Moderno · Clásico». */
export function SelectorEstilo() {
  const [estilo, pon] = useEstiloGrafico();
  return (
    <div role="radiogroup" aria-label="Estilo de los gráficos" className="inline-flex min-w-0 items-center gap-1 rounded-xl border border-white/10 bg-white/[0.03] p-1">
      <Sparkles size={13} className="ml-1 shrink-0 text-white/45" aria-hidden />
      {(
        [
          ["moderno", "Moderno", "Degradados, brillo y cifras grandes"],
          ["clasico", "Clásico", "Barras planas, rejilla y tablas"],
        ] as const
      ).map(([v, t, d]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={estilo === v}
          title={d}
          onClick={() => pon(v)}
          className={`rounded-lg px-2.5 py-1 text-[12px] font-medium transition ${estilo === v ? "bg-white/[0.12] text-white" : "text-white/55 hover:text-white/80"}`}
        >
          {t}
        </button>
      ))}
    </div>
  );
}
