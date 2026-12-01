"use client";

/**
 * Índice fijo de los bloques de la pantalla (29/10/2026).
 *
 * La pantalla de Data análisis cambia de contenido con el área elegida y cada
 * área trae sus propios paneles. En vez de mantener a mano una lista por área,
 * el índice lee del DOM los títulos (h2) de los paneles que hay dentro del
 * contenedor `#data-bloques`, les pone un ancla y marca el que está a la vista.
 * Si el área sólo tiene un panel (o ninguno) no se pinta nada.
 *
 * 01/12/2026 (3.ª ronda de expertos): los saltos dentro de la página van como
 * enlaces con «↓» y sin caja, para no confundirlos con las pestañas (cajas) que
 * cambian de vista.
 */

import { useEffect, useState, type ReactNode } from "react";

type Ancla = { id: string; titulo: string };

/**
 * `antes` (02/11/2026): lo que va al principio de la barra fija —en DATA, el
 * desplegable de áreas—, para cambiar de área sin volver arriba. Con él, la
 * barra se pinta aunque el área tenga un solo panel.
 */
export function IndiceBloques({ clave, antes }: { clave: string; antes?: ReactNode }) {
  const [anclas, setAnclas] = useState<Ancla[]>([]);
  const [visible, setVisible] = useState<string | null>(null);

  useEffect(() => {
    const raiz = document.getElementById("data-bloques");
    if (!raiz) return;

    let observador: IntersectionObserver | null = null;

    const lee = () => {
      const lista: Ancla[] = [];
      const secciones: HTMLElement[] = [];

      raiz.querySelectorAll<HTMLElement>("section > header h2").forEach((h2, i) => {
        const seccion = h2.closest("section") as HTMLElement | null;
        const titulo = h2.textContent?.trim();
        if (!seccion || !titulo) return;
        // Sólo los paneles de primer nivel: uno dentro de otro no es un bloque.
        const padre = seccion.parentElement?.closest("section");
        if (padre && raiz.contains(padre)) return;

        const id = seccion.id || `bloque-${clave}-${i}`;
        seccion.id = id;
        seccion.style.scrollMarginTop = "170px";
        secciones.push(seccion);
        lista.push({ id, titulo });
      });

      setAnclas((previo) =>
        previo.length === lista.length && previo.every((p, i) => p.id === lista[i].id && p.titulo === lista[i].titulo)
          ? previo
          : lista,
      );

      observador?.disconnect();
      observador = new IntersectionObserver(
        (entradas) => {
          const dentro = entradas.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
          if (dentro[0]) setVisible(dentro[0].target.id);
        },
        { rootMargin: "-170px 0px -55% 0px" },
      );
      secciones.forEach((s) => observador?.observe(s));
    };

    // Los paneles se montan después (datos que llegan): se vuelve a leer al cambiar el DOM.
    lee();
    const mutacion = new MutationObserver(() => lee());
    mutacion.observe(raiz, { childList: true, subtree: true });
    const tardio = window.setTimeout(lee, 600);

    return () => {
      mutacion.disconnect();
      observador?.disconnect();
      window.clearTimeout(tardio);
    };
  }, [clave]);

  if (anclas.length < 2 && !antes) return null;

  return (
    <nav
      aria-label="Bloques de esta pantalla"
      /* 17/11/2026 (ronda 21): fondo liso, sin desenfoque (en Mac parpadeaba al hacer scroll sobre los campos). */
      className="sticky top-[80px] z-20 -mx-4 mt-3 border-b border-white/10 bg-[#0B0F14] px-4 py-2 sm:-mx-6 sm:px-6 md:top-[96px] lg:-mx-10 lg:px-10"
    >
      {/* 30/11/2026: en el móvil las pestañas se cortaban («Construcci…») sin
          decir que la fila se desliza. Degradado en el borde derecho y aire
          al final para que la última se lea entera. */}
      <div
        className="flex min-w-0 items-center gap-1.5 overflow-x-auto pr-8 scrollbar-none"
        style={{
          WebkitMaskImage: "linear-gradient(to right, #000 calc(100% - 32px), transparent)",
          maskImage: "linear-gradient(to right, #000 calc(100% - 32px), transparent)",
        }}
      >
        {antes}
        {antes && anclas.length >= 2 && <span aria-hidden className="mx-1 h-5 w-px shrink-0 bg-white/10" />}
        {(anclas.length >= 2 ? anclas : []).map((a) => {
          const activo = visible === a.id;

          return (
            <button
              key={a.id}
              type="button"
              aria-current={activo ? "true" : undefined}
              onClick={() => document.getElementById(a.id)?.scrollIntoView({ behavior: "smooth", block: "start" })}
              title={`Bajar a «${a.titulo}», en esta misma pantalla`}
              className={`inline-flex min-h-8 shrink-0 items-center gap-1 whitespace-nowrap px-1.5 py-1.5 text-xs font-medium underline decoration-dotted underline-offset-4 transition ${
                activo ? "text-[#C8A96B] decoration-[#C8A96B]" : "text-white/55 decoration-white/25 hover:text-white hover:decoration-white/60"
              }`}
            >
              <span aria-hidden>↓</span>
              {a.titulo}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
