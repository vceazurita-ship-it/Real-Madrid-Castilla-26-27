"use client";

/**
 * «Tal cual» (13/11/2026, petición urgente del analista): exactamente las
 * pizarras que se pintan, fotografiadas de la pantalla, en PDF o PowerPoint.
 * No se rehace nada: ver lib/abp/exporta-tal-cual.ts.
 */

import { useState } from "react";
import { encargaDescarga } from "@/lib/trabajos/descargas";

import { fotografiaPizarras, pdfTalCual, pptTalCual } from "@/lib/abp/exporta-tal-cual";

export function TalCual({
  total,
  titulos,
  nombre,
  actual,
  ponPizarra,
  nodo,
  antes,
}: {
  total: number;
  titulos: string[];
  nombre: string;
  /** La pizarra en pantalla: se vuelve a ella al acabar. */
  actual: number;
  ponPizarra: (indice: number) => void;
  nodo: () => HTMLElement | null;
  /** Lo que hay que quitar antes de fotografiar (la selección). */
  antes?: () => void;
}) {
  const [rotulo, setRotulo] = useState<string | null>(null);

  /*
  | En segundo plano (12/12/2026, el analista: «que exporte en background como
  | el resto»): las fotos se sacan de la pantalla (pantalla: true, los enlaces
  | esperan sólo eso) y el PDF o el PPT se arma después, aunque cambies de
  | pantalla; la píldora de abajo dice por dónde va y lo baja al terminar.
  */
  const exporta = (formato: "pdf" | "pptx") => {
    antes?.();
    setRotulo("Fotos…");
    encargaDescarga({
      titulo: `${formato === "pdf" ? "PDF" : "PowerPoint"} · ${nombre}`,
      vuelta: typeof window !== "undefined" ? window.location.pathname + window.location.search : undefined,
      pantalla: true,
      tarea: async ({ avanza, sueltaPantalla }) => {
        let fotos;
        try {
          fotos = await fotografiaPizarras(total, ponPizarra, nodo, (hecho, de) => {
            setRotulo(`${hecho}/${de}`);
            avanza(`Foto ${hecho} de ${de}`, (hecho / de) * 0.7);
          });
        } finally {
          ponPizarra(actual);
          setRotulo(null);
          sueltaPantalla();
        }
        avanza(formato === "pdf" ? "Armando el PDF" : "Armando el PowerPoint", 0.85);
        const hecho = formato === "pdf" ? await pdfTalCual(fotos, nombre) : await pptTalCual(fotos, titulos, nombre, nombre);
        if (!hecho) throw new Error("No hay pizarras que exportar.");
        return hecho;
      },
    });
  };

  return (
    <div className="flex h-9 items-center gap-0.5 rounded-xl border border-white/12 p-0.5 max-sm:h-11" role="group" aria-label="Exportar las pizarras tal cual se ven">
      <span className="px-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-white/50">{rotulo ?? "Tal cual"}</span>
      {(["pdf", "pptx"] as const).map((formato) => (
        <button
          key={formato}
          type="button"
          disabled={rotulo != null}
          onClick={() => exporta(formato)}
          className="h-full rounded-lg px-3 text-xs font-semibold text-white/80 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
        >
          {formato === "pdf" ? "PDF" : "PPT"}
        </button>
      ))}
    </div>
  );
}
