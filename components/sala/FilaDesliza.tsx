"use client";

/*
| FILA QUE SE DESLIZA (07/12/2026, jueces a 390 px: «la fila de pestañas se
| corta por la derecha sin aviso»). El difuminado de .sala-desliza solo no
| bastaba: ahora, mientras quede algo a la derecha, una flecha en el borde
| (que desliza la fila al tocarla); al llegar al final, ni flecha ni
| difuminado. La pestaña activa (aria-current o aria-selected) se trae a la
| vista cuando cambia. Sólo en el móvil y la tableta (lg:hidden).
*/

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";

import { S } from "@/components/sala/piezas";

export function FilaDesliza({
  etiqueta,
  className,
  fuera = "",
  derecha = 0,
  activo,
  rol,
  children,
}: {
  etiqueta: string;
  /** Las clases de la fila (la que se desliza). */
  className: string;
  /** Las del envoltorio (márgenes, ancho máximo). */
  fuera?: string;
  /** Hueco a la derecha de la flecha (px), si la fila lo deja para otro botón. */
  derecha?: number;
  /** Lo que cambia cuando cambia la pestaña activa (para traerla a la vista). */
  activo?: string | null;
  rol?: "tablist";
  children: ReactNode;
}) {
  const caja = useRef<HTMLElement | null>(null);
  const [queda, setQueda] = useState(false);
  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    const mide = () => {
      const q = el.scrollLeft + el.clientWidth < el.scrollWidth - 6;
      setQueda((v) => (v === q ? v : q));
    };
    const ro = new ResizeObserver(mide);
    ro.observe(el);
    el.addEventListener("scroll", mide, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", mide);
    };
  }, []);
  /* La pestaña activa, siempre a la vista. */
  useEffect(() => {
    const el = caja.current;
    if (!el || !activo) return;
    const hijo = el.querySelector<HTMLElement>('[aria-current="true"],[aria-selected="true"]');
    if (!hijo) return;
    const a = el.getBoundingClientRect();
    const b = hijo.getBoundingClientRect();
    if (b.left < a.left) el.scrollBy({ left: b.left - a.left - 16, behavior: "smooth" });
    else if (b.right > a.right - 48 - derecha) el.scrollBy({ left: b.right - a.right + 56 + derecha, behavior: "smooth" });
  }, [activo, derecha]);
  const estilo: CSSProperties = { right: derecha, background: `linear-gradient(to right, transparent, ${S.fondo} 70%)` };
  const props = { ref: (n: HTMLElement | null) => void (caja.current = n), "aria-label": etiqueta, className: `${className}${queda ? " sala-desliza" : ""}`, role: rol };
  return (
    <div className={`relative min-w-0 ${fuera}`}>
      {rol ? <div {...props}>{children}</div> : <nav {...props}>{children}</nav>}
      {queda && (
        <button
          type="button"
          aria-label="Ver más a la derecha"
          onClick={() => caja.current?.scrollBy({ left: Math.max(120, (caja.current?.clientWidth ?? 300) * 0.7), behavior: "smooth" })}
          className="absolute inset-y-0 flex w-20 items-center justify-end pr-1 lg:hidden"
          style={estilo}
        >
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-full" style={{ border: `1px solid ${S.borde}`, background: "rgba(255,255,255,0.08)", color: S.texto }}>
            <ChevronRight size={16} aria-hidden />
          </span>
        </button>
      )}
    </div>
  );
}
