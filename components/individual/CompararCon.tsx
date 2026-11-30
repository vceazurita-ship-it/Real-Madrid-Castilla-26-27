"use client";

/*
| CON QUIÉN SE COMPARA Y QUÉ SE MIRA (30/11/2026)
|
| El analista: «quiero poder hacer comparativas con otros jugadores de Premier,
| Liga española, Serie A, liga francesa y Champions como hacemos con datos de
| Wyscout, en la misma página, y que esté más claro tanto en esta como en la
| otra cómo comparamos, que no lo entiendo bien; y que se pueda ver una
| comparativa general y otras más específicas por fases del juego que con un
| clic se puedan cambiar».
|
| Las dos filas de pastillas que comparten los bloques de Wyscout y de Opta del
| Área de mejora (components/individual/AreaMejora.tsx y OptaPuesto.tsx), y la
| frase que dice, con el número delante, contra quién se le está midiendo.
*/

import type { ReactNode } from "react";

export type OpcionPastilla<K extends string> = { clave: K; nombre: string; titulo?: string; apagada?: boolean };

export function Pastillas<K extends string>({ rotulo, opciones, valor, onCambio, acento = "#D8B45A" }: { rotulo: string; opciones: OpcionPastilla<K>[]; valor: K; onCambio: (k: K) => void; acento?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label={rotulo}>
      <span className="mr-1 w-full text-[11px] font-semibold uppercase tracking-[0.14em] text-white/50 sm:w-auto">{rotulo}</span>
      {opciones.map((o) => {
        const activa = o.clave === valor;
        return (
          <button
            key={o.clave}
            type="button"
            role="radio"
            aria-checked={activa}
            disabled={o.apagada}
            title={o.titulo}
            onClick={() => onCambio(o.clave)}
            className={`min-h-8 rounded-full border px-3 text-[12px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-35 ${activa ? "text-black" : "border-white/15 text-white/75 hover:border-white/35 hover:text-white"}`}
            style={activa ? { background: acento, borderColor: acento } : undefined}
          >
            {o.nombre}
          </button>
        );
      })}
    </div>
  );
}

/** La caja de «Cómo comparamos»: lo que se está haciendo ahora, con el número delante, y un ejemplo con sus datos. */
export function ComoComparamos({ ahora, ejemplo, nota, children }: { ahora: ReactNode; ejemplo?: ReactNode; nota?: ReactNode; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-[12.5px] leading-relaxed text-white/75">
      <p>
        <b className="text-white">Ahora:</b> {ahora}
      </p>
      {ejemplo && (
        <p className="mt-1">
          <b className="text-white">Cómo se lee:</b> {ejemplo}
        </p>
      )}
      {nota && <p className="mt-1 text-white/60">{nota}</p>}
      {children}
    </div>
  );
}

/** «p78» en palabras: «de cada 100 mediocentros de la Premier, 78 tienen una cifra peor que la suya». */
export function percentilEnPalabras(p: number, quienes: string, menosEsMejor = false) {
  const n = Math.round(p);
  if (n >= 99) return `ninguno de los ${quienes} tiene una cifra mejor que la suya`;
  if (n <= 1) return `todos los ${quienes} tienen una cifra mejor que la suya`;
  return `de cada 100 ${quienes}, ${n} tienen una cifra peor que la suya${menosEsMejor ? " (aquí menos es mejor)" : ""} y ${100 - n} mejor`;
}
