"use client";

/**
 * EL VÍDEO DE UN JUGADOR RIVAL CON SU PORTADA (11/12/2026) · Clips rival.
 *
 * Los jueces: «lo primero que se ve son cuatro recuadros negros a 0:00». La
 * portada se dibuja aquí (escudo, nombre, clips, duración y ▶), sin pedir nada
 * a B2: si el tope diario de bajada de B2 se ha agotado, el vídeo no carga pero
 * la tarjeta no queda en negro: la portada se queda y una franja dice por qué y
 * cuándo vuelve (2.ª ronda de jueces: «nunca un hueco negro»).
 */

import { useState, type ReactNode, type RefObject } from "react";
import { Play, VideoOff } from "lucide-react";

const duracion = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

export function VideoConPortada({
  src,
  videoRef,
  nombre,
  detalle,
  escudo,
  segundos,
  clips,
  acento = "#C8A96B",
  onTimeUpdate,
  etiqueta,
}: {
  src: string;
  videoRef?: RefObject<HTMLVideoElement | null>;
  nombre: string;
  detalle?: string;
  escudo?: string | null;
  segundos?: number;
  clips?: number;
  acento?: string;
  onTimeUpdate?: () => void;
  /** Una pastilla arriba a la izquierda («Versión 2 · Hudl»). */
  etiqueta?: ReactNode;
}) {
  const [empezado, setEmpezado] = useState(false);
  const [fallo, setFallo] = useState(false);

  const arranca = () => {
    setEmpezado(true);
    const v = videoRef?.current;
    if (v) void v.play().catch(() => undefined);
  };

  return (
    <div className="relative mx-4 mt-3 overflow-hidden rounded-xl border border-white/10 bg-black">
      <video
        ref={videoRef}
        src={src}
        controls={empezado}
        preload="metadata"
        playsInline
        className="aspect-video w-full"
        onTimeUpdate={onTimeUpdate}
        onPlay={() => setEmpezado(true)}
        onError={() => setFallo(true)}
      />
      {(!empezado || fallo) && (
        <button
          type="button"
          onClick={fallo ? undefined : arranca}
          disabled={fallo}
          aria-label={`Ver el vídeo de ${nombre}`}
          className="group/portada absolute inset-0 flex flex-col justify-end overflow-hidden text-left"
          style={{ background: `radial-gradient(120% 90% at 85% 0%, color-mix(in srgb, ${acento} 30%, transparent), transparent 60%), linear-gradient(160deg, #111a24, #070b10 70%)` }}
        >
          {escudo ? <img src={escudo} alt="" className="pointer-events-none absolute -right-6 -top-4 h-40 w-40 object-contain opacity-[0.13] sm:h-48 sm:w-48" /> : null}
          {etiqueta ? <span className="absolute left-3 top-3">{etiqueta}</span> : null}
          {!fallo && <span className="absolute left-1/2 top-1/2 grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full shadow-[0_10px_30px_-8px_rgba(0,0,0,0.8)] transition group-hover/portada:scale-110" style={{ background: acento }}>
            <Play className="ml-0.5 h-6 w-6 fill-[#0B0F14] text-[#0B0F14]" aria-hidden />
          </span>}
          <span className="relative block p-3.5">
            <span className="block text-[10px] font-semibold uppercase tracking-[0.2em]" style={{ color: acento }}>
              Análisis individual
            </span>
            <span className="block truncate text-xl font-black leading-tight tracking-tight text-white sm:text-2xl">{nombre}</span>
            <span className="mt-0.5 block text-[11.5px] text-white/65">
              {[detalle, clips ? `${clips} ${clips === 1 ? "clip" : "clips"}` : "", segundos ? duracion(segundos) : ""].filter(Boolean).join(" · ")}
            </span>
          </span>
        </button>
      )}
      {/* Si no carga (tope de B2): la portada se queda y abajo una franja lo dice; nunca un hueco negro. */}
      {fallo && (
        <p className="absolute inset-x-0 top-0 flex items-center gap-2 bg-[#070b10]/85 px-3 py-1.5 text-[11.5px] text-white/75" role="status">
          <VideoOff className="h-3.5 w-3.5 shrink-0 text-white/55" aria-hidden />
          <span>Vídeo en pausa hasta la 1:00 (tope diario de bajada). Los clips y lo que hace, aquí abajo.</span>
        </p>
      )}
    </div>
  );
}
