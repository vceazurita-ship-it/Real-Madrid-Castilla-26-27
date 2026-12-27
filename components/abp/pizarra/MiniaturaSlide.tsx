"use client";

/*
| Miniatura de una diapositiva para la tira de /abp-pizarra (27/12/2026, jueces
| de análisis: «la tira sigue siendo sólo texto»). Un SVG pequeño en las mismas
| coordenadas del lienzo (1920×1080): las caras puestas en blanco, los puestos
| vacíos en aro de oro, los rivales en granate y las flechas. Sólo pantalla: no
| entra en ninguna exportación.
*/

import { puestosDe, type SlidePizarra } from "@/lib/abp/pizarra";

export function MiniaturaSlide({ slide }: { slide: SlidePizarra }) {
  const ocupados = new Set(slide.fichas.map((f) => f.puesto).filter(Boolean) as string[]);
  const vacios = puestosDe(slide).flatMap((p) =>
    !ocupados.has(p.key) && p.x != null && p.y != null ? [{ key: p.key, x: p.x, y: p.y }] : [],
  );

  return (
    <svg
      viewBox="0 0 1920 1080"
      aria-hidden
      className="block h-9 w-16 shrink-0 overflow-hidden rounded-md border border-white/15"
      preserveAspectRatio="xMidYMid slice"
    >
      <rect width="1920" height="1080" fill="#2F6B3A" />
      <rect x="40" y="40" width="1840" height="1000" fill="none" stroke="rgba(255,255,255,.35)" strokeWidth="10" />
      {(slide.trazos ?? []).map((t) => (
        <path
          key={t.id}
          d={t.cx != null && t.cy != null ? `M${t.x1} ${t.y1} Q${t.cx} ${t.cy} ${t.x2} ${t.y2}` : `M${t.x1} ${t.y1} L${t.x2} ${t.y2}`}
          fill="none"
          stroke={t.tipo === "balon" ? "#FFFFFF" : t.tipo === "bloqueo" ? "#F4A6B8" : "#E4CE9B"}
          strokeWidth="16"
          strokeDasharray={t.tipo === "balon" ? "40 28" : undefined}
          strokeLinecap="round"
        />
      ))}
      {vacios.map((p) => (
        <circle key={p.key} cx={p.x} cy={p.y - 40} r="34" fill="none" stroke="#C8A96B" strokeWidth="12" />
      ))}
      {(slide.rivales ?? []).map((r) => (
        <circle key={r.id} cx={r.x} cy={r.y} r="38" fill="#8E1B2C" stroke="#FFFFFF" strokeWidth="6" />
      ))}
      {slide.fichas.map((f) => (
        <circle key={f.id} cx={f.x} cy={f.y - 40} r="42" fill="#FFFFFF" />
      ))}
    </svg>
  );
}
