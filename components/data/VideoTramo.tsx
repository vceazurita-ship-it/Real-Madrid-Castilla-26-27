"use client";

/**
 * EL TRAMO DEL PARTIDO, SEGUIDO, EN VÍDEO (09/12/2026).
 *
 * El analista: «el enlace a Opta del minuto a minuto: cuando muevo el inicio o
 * el final pasan cosas raras, fragmento de Opta muy muy corto». ProVision
 * reproduce un tramo acción a acción (un clip de ~16 s por acción, pisándose)
 * y su vídeo seguido no se puede abrir con un enlace fijo. Aquí se ve el tramo
 * de verdad: del primer al último segundo, seguido, y si cruza el descanso,
 * las dos partes una detrás de otra.
 *
 * El vídeo es el HLS de cada parte que el ordenador del club pide a Opta cada
 * 6 horas (scripts/opta-video-partes.mjs → `opta:video-partes`, firma de
 * 24 h). Se reproduce con hls.js (Safari, nativo). Sin vídeo vigente para ese
 * partido, el botón no sale y quedan los enlaces a Opta.
 */

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Film, X } from "lucide-react";

import { traeOpta } from "@/lib/opta";

export type VideoPartes = { partidos?: Record<string, { fecha?: string; partes?: Record<string, { url: string; desde: number; duracion: number; caduca: number }> }> };

/** Un trozo seguido: una parte, desde y hasta (segundos dentro de su vídeo). */
export type SegmentoTramo = { parte: number; url: string; inicio: number; fin: number; caduca: number; etiqueta: string };

/** El documento con el vídeo de cada parte, leído una vez. */
export function useVideoPartes() {
  const [doc, setDoc] = useState<VideoPartes | null>(null);
  useEffect(() => {
    let vivo = true;
    void traeOpta<VideoPartes>("opta:video-partes").then((d) => {
      if (vivo) setDoc(d);
    });
    return () => {
      vivo = false;
    };
  }, []);
  return doc;
}

const reloj = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** `rotulo` (14/12/2026): el texto del botón; por defecto, el de siempre. */
export function VerTramoSeguido({ segmentos, titulo, rotulo = "Ver el tramo seguido" }: { segmentos: SegmentoTramo[]; titulo: string; rotulo?: string }) {
  const [abierto, setAbierto] = useState(false);
  const [caducado, setCaducado] = useState(false);
  if (!segmentos.length) return null;
  const abre = () => {
    /* La firma de Opta vale 24 h: si ya pasó, se dice en vez de abrir un vídeo que no carga. */
    if (segmentos.some((s) => s.caduca && s.caduca < Date.now() + 60_000)) {
      setCaducado(true);
      return;
    }
    setAbierto(true);
  };
  return (
    <>
      <button
        type="button"
        onClick={abre}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-[#C8A96B]/60 bg-[#C8A96B]/20 px-3 text-[12px] font-semibold text-[#C8A96B] hover:bg-[#C8A96B]/30"
        title="El vídeo de Opta de estos minutos, seguido, del principio al final del tramo"
      >
        <Film size={14} aria-hidden />
        {rotulo}
      </button>
      {caducado && <span className="text-[11px] text-white/60">El vídeo de este partido se está renovando en el ordenador del club; prueba en unos minutos o usa Opta.</span>}
      {abierto && typeof document !== "undefined" && createPortal(<Reproductor segmentos={segmentos} titulo={titulo} alCerrar={() => setAbierto(false)} />, document.body)}
    </>
  );
}

function Reproductor({ segmentos, titulo, alCerrar }: { segmentos: SegmentoTramo[]; titulo: string; alCerrar: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [i, setI] = useState(0);
  const [error, setError] = useState("");
  const [acabado, setAcabado] = useState(false);
  const seg = segmentos[i];

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") alCerrar();
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [alCerrar]);

  /* Carga la parte i y la pone en su segundo de inicio; al llegar a su final, la siguiente o se para. */
  useEffect(() => {
    const v = video.current;
    if (!v || !seg) return;
    let hls: { destroy: () => void } | null = null;
    let vivo = true;
    const alListo = () => {
      v.currentTime = seg.inicio;
      /* Si el navegador no deja arrancar con sonido (el clic quedó lejos), arranca en silencio. */
      void v.play().catch(() => {
        if (!vivo) return;
        v.muted = true;
        void v.play().catch(() => {});
      });
    };
    const alAvanzar = () => {
      if (v.currentTime < seg.fin) return;
      if (i + 1 < segmentos.length) setI(i + 1);
      else {
        v.pause();
        setAcabado(true);
      }
    };
    v.addEventListener("timeupdate", alAvanzar);
    (async () => {
      if (v.canPlayType("application/vnd.apple.mpegurl")) {
        v.src = seg.url;
        v.addEventListener("loadedmetadata", alListo, { once: true });
        return;
      }
      const { default: Hls } = await import("hls.js");
      if (!vivo) return;
      if (!Hls.isSupported()) {
        setError("Este navegador no reproduce el vídeo de Opta.");
        return;
      }
      const h = new Hls({ startPosition: seg.inicio });
      hls = h;
      h.on(Hls.Events.ERROR, (_e, d) => {
        if (d.fatal) setError("Opta no ha dado el vídeo (puede que la firma haya caducado). Prueba con el enlace a Opta.");
      });
      h.loadSource(seg.url);
      h.attachMedia(v);
      h.on(Hls.Events.MANIFEST_PARSED, alListo);
    })();
    return () => {
      vivo = false;
      v.removeEventListener("timeupdate", alAvanzar);
      hls?.destroy();
    };
  }, [i, seg, segmentos.length]);

  return (
    <div className="modal-veil fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-6" role="dialog" aria-modal="true" aria-label={`Vídeo del tramo: ${titulo}`} onClick={alCerrar} data-export-hide>
      {/* El fondo va en estilo: la tabla del modo día aclara `bg-[#0B0F14]` y `siempre-oscuro` sólo protege lo de dentro. */}
      <div className="siempre-oscuro w-full max-w-5xl rounded-2xl p-3 shadow-2xl sm:p-4" style={{ backgroundColor: "#0B0F14", border: "1px solid rgba(255,255,255,.1)" }} onClick={(e) => e.stopPropagation()}>
        <div className="mb-2 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C8A96B]">Vídeo de Opta · tramo seguido</p>
            <p className="text-[15px] font-semibold text-white">{titulo}</p>
            <p className="text-[12px] text-white/60">
              {seg.etiqueta} · del {reloj(seg.inicio + (seg.parte === 2 ? 45 * 60 : 0))} al {reloj(seg.fin + (seg.parte === 2 ? 45 * 60 : 0))}
              {segmentos.length > 1 ? ` · trozo ${i + 1} de ${segmentos.length}` : ""}
            </p>
          </div>
          <button type="button" onClick={alCerrar} aria-label="Cerrar" className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/15 text-white/85 hover:bg-white/10">
            <X size={18} aria-hidden />
          </button>
        </div>
        <video ref={video} controls playsInline className="aspect-video w-full rounded-xl bg-black" />
        {error && <p className="mt-2 text-[13px] text-red-300">{error}</p>}
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {segmentos.length > 1 &&
            segmentos.map((s, k) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setAcabado(false);
                  setI(k);
                }}
                className={`min-h-9 rounded-full border px-3 text-[12px] font-semibold ${k === i ? "border-[#C8A96B] bg-[#C8A96B]/15 text-white" : "border-white/15 text-white/75 hover:text-white"}`}
              >
                {s.etiqueta}
              </button>
            ))}
          {acabado && (
            <button
              type="button"
              onClick={() => {
                setAcabado(false);
                if (i === 0 && video.current) {
                  video.current.currentTime = segmentos[0].inicio;
                  void video.current.play().catch(() => {});
                } else setI(0);
              }}
              className="min-h-9 rounded-full border border-white/15 px-3 text-[12px] font-semibold text-white/85 hover:text-white"
            >
              Volver a ver el tramo
            </button>
          )}
          <span className="text-[11px] text-white/50">Empieza 3 s antes y acaba 2 s después del tramo. El vídeo es de Opta (la firma se renueva sola cada pocas horas).</span>
        </div>
      </div>
    </div>
  );
}
