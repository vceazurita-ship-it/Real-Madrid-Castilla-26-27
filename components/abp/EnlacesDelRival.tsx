"use client";

/*
| ENLACES DEL RIVAL (16/11/2026, ronda 18 de jueces: «desde cada pantalla, a
| un toque, lo que la completa, con el rival ya elegido»).
|
| Una fila de accesos con el rival puesto: su ABP (/scout-rival-abp?equipo=),
| sus goles en vídeo y cómo le marcan (en el pop-up de la portada,
| components/rivals/BotonGolesEnVideo.tsx, 18/11/2026; aparte, «Cómo son sus
| goles ›» lleva a /analisis-goles), su plan de partido y su pizarra de ABP (las dos por el ID de la
| hoja RIVALES, que no siempre se tiene: sin ID no salen). Lo que no tiene
| llave no se nombra.
*/

import Link from "next/link";
import { CalendarDays, ClipboardList, Film, MoreHorizontal, Presentation, Shield, ShieldAlert } from "lucide-react";
import type { ReactNode } from "react";

import { BotonGolesEnVideo, EnlaceComoSonSusGoles } from "@/components/rivals/BotonGolesEnVideo";
import type { LadoGoles } from "@/lib/rivals/goles-en-video";

const CLASE =
  "inline-flex min-h-9 items-center gap-1.5 rounded-full border border-sky-400/35 bg-sky-400/10 px-3 py-1 text-xs font-semibold text-sky-300 transition hover:bg-sky-400/20 max-sm:min-h-11";

/** 27/11/2026 (ronda 11): el mismo aspecto para los botones que la pantalla añade a la fila. */
export const CLASE_ENLACE_RIVAL = CLASE;

/** 17/12/2026 (estilo visual común, Pizarra ABP): el mismo chip en tinta y borde suave del kit, sin el azul propio. Con la prop `neutro`. */
export const CLASE_ENLACE_RIVAL_NEUTRO =
  "inline-flex min-h-9 items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-3 py-1 text-xs font-semibold text-white/80 transition hover:bg-white/[0.08] hover:text-white max-sm:min-h-11";

/* 27/11/2026 (ronda 11, Pizarra ABP): «microciclo», el microciclo de ABP de la semana; sólo sale si se pide en `incluye`. */
export type EnlaceDelRival = "abp" | "goles" | "encaja" | "plan" | "pizarra" | "microciclo";

export function EnlacesDelRival({
  equipo,
  rivalId,
  incluye = ["abp", "goles", "encaja", "plan", "pizarra"],
  className = "",
  rotulo,
  extra,
  golesComoChip = false,
  sinAnalisisDeGoles = false,
  principales,
  rotuloMas = "Más",
  neutro = false,
}: {
  equipo: string;
  /** El ID de la hoja RIVALES (`RIV-NN`), sin el prefijo `riv-`. */
  rivalId?: string;
  incluye?: EnlaceDelRival[];
  className?: string;
  /** Lo que va delante de los enlaces (p. ej. «Real Murcia»). */
  rotulo?: ReactNode;
  /** 27/11/2026 (ronda 11): botones propios de la pantalla que van en la misma fila (p. ej. «Quién marca a quién»). */
  extra?: ReactNode;
  /** 28/11/2026 (jueces de estilo, Pizarra ABP): «Cómo son sus goles» como un chip más de la fila, no como texto suelto. Opcional. */
  golesComoChip?: boolean;
  /** 14/12/2026 (Laboratorio ABP): sin el «Sus goles ›» aparte, cuando la fila ya lleva «Sus goles en vídeo». Opcional. */
  sinAnalisisDeGoles?: boolean;
  /**
   * 14/12/2026 (marketing, Pizarra ABP): los que van a la vista; el resto (y
   * `extra` y «Sus goles») se pliegan en «Más». Sin la prop, todos a la vista.
   */
  principales?: EnlaceDelRival[];
  /** 17/12/2026 (estilo visual común; opcional): el rótulo del plegable («Ir a» en la Pizarra ABP). Sin la prop, «Más», como siempre. */
  rotuloMas?: string;
  /** 17/12/2026 (estilo visual común): chips en tinta y borde suave en vez del azul. Opcional: sin ella, como siempre. */
  neutro?: boolean;
}) {
  const CLASE_FILA = neutro ? CLASE_ENLACE_RIVAL_NEUTRO : CLASE;
  const nombre = equipo.trim();
  if (!nombre) return null;
  const id = (rivalId ?? "").replace(/^riv-/i, "").trim();

  const enlaces: { clave: EnlaceDelRival; href: string; texto: string; icono: ReactNode; lado?: LadoGoles }[] = [
    { clave: "abp" as const, href: `/scout-rival-abp?equipo=${encodeURIComponent(nombre)}`, texto: "Su balón parado", icono: <Shield size={13} aria-hidden /> },
    { clave: "goles" as const, href: "", lado: "favor" as const, texto: "▶ Sus goles en vídeo", icono: <Film size={13} aria-hidden /> },
    { clave: "encaja" as const, href: "", lado: "contra" as const, texto: "▶ Cómo le marcan", icono: <ShieldAlert size={13} aria-hidden /> },
    ...(id
      ? [
          { clave: "plan" as const, href: `/match-preparation?rival=${encodeURIComponent(id)}`, texto: "Plan de partido", icono: <ClipboardList size={13} aria-hidden /> },
          { clave: "pizarra" as const, href: `/abp-pizarra?rival=${encodeURIComponent(id)}`, texto: "Pizarra ABP", icono: <Presentation size={13} aria-hidden /> },
        ]
      : []),
    { clave: "microciclo" as const, href: "/abp-microciclo", texto: "Microciclo ABP", icono: <CalendarDays size={13} aria-hidden /> },
  ].filter((uno) => incluye.includes(uno.clave));

  if (!enlaces.length) return null;

  const pinta = (uno: (typeof enlaces)[number]) =>
    /* 18/11/2026: los goles se ven en el pop-up, sin salir de la pantalla. */
    uno.lado ? (
      <BotonGolesEnVideo key={uno.clave} equipo={nombre} lado={uno.lado} className={CLASE_FILA}>
        {uno.icono}
        {uno.texto.replace(/^▶ /, "")}
      </BotonGolesEnVideo>
    ) : (
      <Link key={uno.clave} href={uno.href} className={CLASE_FILA}>
        {uno.icono}
        {uno.texto.replace(/^▶ /, "")}
      </Link>
    );

  const susGoles =
    !sinAnalisisDeGoles &&
    enlaces.some((uno) => uno.lado) &&
    (golesComoChip ? <EnlaceComoSonSusGoles equipo={nombre} texto="Sus goles" className={CLASE_FILA} /> : <EnlaceComoSonSusGoles equipo={nombre} />);

  const aLaVista = principales ? enlaces.filter((uno) => principales.includes(uno.clave)) : enlaces;
  const plegados = principales ? enlaces.filter((uno) => !principales.includes(uno.clave)) : [];
  const cuantosMas = plegados.length + (extra ? 1 : 0) + (susGoles ? 1 : 0);

  return (
    <nav aria-label={`Lo que completa esta pantalla: ${nombre}`} className={`flex min-w-0 flex-wrap items-center gap-1.5 ${className}`}>
      {rotulo ? <span className="mr-1 min-w-0 text-[11px] font-semibold uppercase tracking-[0.16em] text-white/55">{rotulo}</span> : null}
      {aLaVista.map(pinta)}
      {principales ? (
        cuantosMas > 0 ? (
          <details className="group relative">
            <summary className={`${CLASE_FILA} cursor-pointer list-none border-white/15 bg-white/[0.04] text-white/70 [&::-webkit-details-marker]:hidden`}>
              <MoreHorizontal size={13} aria-hidden />
              {rotuloMas} ({cuantosMas})
            </summary>
            <div className="absolute right-0 z-30 mt-1.5 flex w-max max-w-[min(20rem,90vw)] flex-col items-stretch gap-1.5 rounded-2xl border border-white/10 bg-[#0B0F14] p-2 shadow-xl max-sm:left-0 max-sm:right-auto">
              {plegados.map(pinta)}
              {extra}
              {susGoles}
            </div>
          </details>
        ) : null
      ) : (
        <>
          {extra}
          {susGoles}
        </>
      )}
    </nav>
  );
}
