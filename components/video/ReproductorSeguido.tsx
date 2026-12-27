"use client";

/**
 * «VER TODAS SEGUIDAS» (03/12/2026, el analista: «que pueda ver todos de seguido»).
 *
 * Los cortes de una lista, uno detrás de otro: al acabar uno empieza el
 * siguiente. Con anterior/siguiente, la lista para saltar, repetir la lista y
 * la velocidad. Va dentro de la página (no en un modal: en el móvil las barras
 * de un modal se pierden). Sólo vídeos propios (no YouTube).
 */

import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ListVideo, Repeat, X } from "lucide-react";

import { esYoutube } from "@/components/video/VerAccion";

export type CorteSeguido = { video: string; titulo: string; detalle?: string; tono?: string };

const BOTON =
  "inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs text-white/75 transition hover:bg-white/[0.06] hover:text-white";

/** `rotulo` (27/12/2026): el texto del botón cerrado («▶ Ver los 4 goles»); sin él, «Ver las N seguidas». */
export function ReproductorSeguido({ cortes, rotulo }: { cortes: CorteSeguido[]; rotulo?: (n: number) => string }) {
  const lista = cortes.filter((c) => c.video && !esYoutube(c.video));
  const [abierto, setAbierto] = useState(false);
  /* El corte en curso va con la firma de la lista: si la lista cambia (un filtro), vuelve al primero sin un efecto. */
  const firma = lista.map((c) => c.video).join("|");
  const [pos, setPos] = useState({ firma, i: 0 });
  const i = pos.firma === firma ? pos.i : 0;
  const setI = (n: number) => setPos({ firma, i: n });
  const [repetir, setRepetir] = useState(false);
  const [velocidad, setVelocidad] = useState(1);
  /* Lo que elija con el altavoz se mantiene en el siguiente corte. */
  const [mudo, setMudo] = useState(false);
  const video = useRef<HTMLVideoElement>(null);

  /* La velocidad elegida se mantiene al pasar de un corte a otro. */
  useEffect(() => {
    if (video.current) video.current.playbackRate = velocidad;
  }, [velocidad, i, abierto]);

  if (lista.length < 2) return null;
  const actual = lista[Math.min(i, lista.length - 1)];
  const ve = (n: number) => setI((n + lista.length) % lista.length);
  const siguiente = () => {
    if (i + 1 < lista.length) setI(i + 1);
    else if (repetir) setI(0);
  };

  if (!abierto) {
    return (
      <button type="button" onClick={() => setAbierto(true)} className={BOTON}>
        <ListVideo size={14} className="text-[#C8A96B]" aria-hidden />
        {rotulo ? rotulo(lista.length) : `Ver las ${lista.length} seguidas`}
      </button>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-white/10 bg-black/30">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
        <p className="min-w-0 text-sm">
          <span className="tabular-nums text-[#C8A96B]">{i + 1} / {lista.length}</span>
          <span className="ml-2 font-medium text-white">{actual.titulo}</span>
          {actual.detalle ? <span className={`ml-2 text-[13px] ${actual.tono ?? "text-white/55"}`}>{actual.detalle}</span> : null}
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={() => ve(i - 1)} className={BOTON} aria-label="Anterior">
            <ChevronLeft size={14} aria-hidden />
          </button>
          <button type="button" onClick={() => ve(i + 1)} className={BOTON} aria-label="Siguiente">
            <ChevronRight size={14} aria-hidden />
          </button>
          {[0.5, 1, 1.5, 2].map((v) => (
            <button key={v} type="button" onClick={() => setVelocidad(v)} className={`${BOTON} ${velocidad === v ? "border-[#C8A96B] text-white" : ""}`} aria-pressed={velocidad === v}>
              ×{String(v).replace(".", ",")}
            </button>
          ))}
          <button type="button" onClick={() => setRepetir((x) => !x)} className={`${BOTON} ${repetir ? "border-[#C8A96B] text-white" : ""}`} aria-pressed={repetir} title="Al acabar la última, vuelve a la primera">
            <Repeat size={13} aria-hidden /> Repetir
          </button>
          <button type="button" onClick={() => setAbierto(false)} className={BOTON} aria-label="Cerrar">
            <X size={13} aria-hidden /> Cerrar
          </button>
        </div>
      </div>
      <video
        key={`${i}-${actual.video}`}
        ref={video}
        src={actual.video}
        controls
        autoPlay
        playsInline
        muted={mudo}
        onVolumeChange={(e) => setMudo(e.currentTarget.muted)}
        preload="auto"
        onEnded={siguiente}
        onLoadedMetadata={(e) => (e.currentTarget.playbackRate = velocidad)}
        className="aspect-video w-full bg-black"
      />
      {/* La siguiente se pide por adelantado: el salto entre cortes no se nota. */}
      {i + 1 < lista.length ? <link rel="prefetch" href={lista[i + 1].video} as="video" /> : null}
      <ol className="flex gap-1.5 overflow-x-auto px-3 py-2">
        {lista.map((c, n) => (
          <li key={`${c.video}-${n}`}>
            <button
              type="button"
              onClick={() => setI(n)}
              className={`whitespace-nowrap rounded-md px-2 py-1 text-[12px] transition ${n === i ? "bg-[#C8A96B]/20 text-white" : "text-white/55 hover:bg-white/[0.06]"}`}
              title={`${c.titulo}${c.detalle ? ` · ${c.detalle}` : ""}`}
            >
              {c.titulo}
            </button>
          </li>
        ))}
      </ol>
    </div>
  );
}
