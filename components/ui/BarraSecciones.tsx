"use client";

/**
 * BARRA DE SECCIONES (31/12/2026, el analista: «el ejemplo de la barra fija de
 * Cómo juega, a otras páginas donde sea útil»).
 *
 * Anclas a las secciones de una página larga, con la forma de `Segmentos`. Sólo
 * salen las que existen ahora en la página y tienen algo pintado (las que dependen del dato aparecen
 * cuando llega) y se marca la que se está leyendo. Va dentro de una barra que ya
 * esté pegada o, con `pegada`, se pega ella sola bajo la cabecera de la app.
 * Son anclas y no pestañas: la página se sigue exportando entera.
 */
import { useEffect, useState } from "react";

export type Seccion = { id: string; t: string };

export function BarraSecciones({ secciones, etiqueta = "Ir a la sección", pegada = false, className = "" }: { secciones: Seccion[]; etiqueta?: string; pegada?: boolean; className?: string }) {
  const [hay, setHay] = useState<string[]>([]);
  const [activa, setActiva] = useState("");
  const claves = secciones.map((s) => s.id).join("|");

  /* Qué secciones hay en la página: se mira al cambiar el documento, como mucho cada 400 ms. */
  useEffect(() => {
    const ids = claves.split("|").filter(Boolean);
    let t: ReturnType<typeof setTimeout> | null = null;
    const mira = () => {
      t = null;
      /* Con alto: un envoltorio cuyo bloque no tiene dato (no pinta nada) no cuenta. */
      const ahora = ids.filter((id) => (document.getElementById(id)?.offsetHeight ?? 0) > 0);
      setHay((antes) => (antes.join("|") === ahora.join("|") ? antes : ahora));
    };
    mira();
    const mo = new MutationObserver(() => {
      if (!t) t = setTimeout(mira, 400);
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      mo.disconnect();
      if (t) clearTimeout(t);
    };
  }, [claves]);

  /* La que se lee: la última cuyo arranque ya pasó por el tercio de arriba de la pantalla. */
  useEffect(() => {
    if (!hay.length) return;
    let pendiente = false;
    const calcula = () => {
      pendiente = false;
      const corte = window.innerHeight * 0.3;
      let cual = "";
      for (const id of hay) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= corte) cual = id;
      }
      setActiva(cual);
    };
    const alMover = () => {
      if (!pendiente) {
        pendiente = true;
        requestAnimationFrame(calcula);
      }
    };
    calcula();
    window.addEventListener("scroll", alMover, { passive: true });
    window.addEventListener("resize", alMover);
    return () => {
      window.removeEventListener("scroll", alMover);
      window.removeEventListener("resize", alMover);
    };
  }, [hay]);

  const visibles = secciones.filter((s) => hay.includes(s.id));
  if (visibles.length < 2) return null;

  const tira = (
    <nav aria-label={etiqueta} className={`inline-flex max-w-full min-w-0 overflow-x-auto rounded-xl border border-white/10 bg-white/[0.03] p-0.5 [scrollbar-width:none] ${pegada ? "" : className}`}>
      {visibles.map((s) => {
        const on = s.id === activa;
        return (
          <a
            key={s.id}
            href={`#${s.id}`}
            aria-current={on ? "location" : undefined}
            className={`inline-flex min-h-[32px] shrink-0 items-center whitespace-nowrap rounded-[10px] px-3 text-xs font-medium transition-colors ${on ? "bg-[#C8A96B]/20 text-white shadow-[inset_0_0_0_1px_rgba(200,169,107,0.55)]" : "text-white/60 hover:bg-[#C8A96B]/20 hover:text-white"}`}
          >
            {s.t}
          </a>
        );
      })}
    </nav>
  );

  if (!pegada) return tira;
  return (
    <div data-export-hide className={`sticky top-[var(--alto-cabecera,0px)] z-20 -mx-4 border-b border-white/10 bg-[#0B0F14] px-4 py-2 sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10 ${className}`}>
      {tira}
    </div>
  );
}
