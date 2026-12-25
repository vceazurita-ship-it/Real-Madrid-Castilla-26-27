"use client";

/**
 * EL VISOR DE UNA TAREA (24/12/2026): el campo de la tarea dentro del marco
 * de la pizarra táctica (`PitchStage`), con su cámara 3D
 * (`usePitchCamera`: TV, cenital, portería, seguir el balón, jugador, órbita
 * con Alt + arrastre) y un reproductor por fases.
 *
 * El reloj es un `requestAnimationFrame`: cada fase dura lo que dice su
 * `duracion` (×0,5, ×1 o ×2), se sostiene un instante al acabar y pasa a la
 * siguiente; al final vuelve a empezar. «Pizarra» enseña la fase quieta con
 * todas sus flechas, como en un papel.
 *
 * 25/12/2026: debajo, una fila de chips con las fases por su nombre
 * («1. Atraer por dentro», «2. Cambiar de orientación»…), como en el
 * asistente del Athletic: un toque salta a esa fase y la reproduce.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, SkipBack, SkipForward } from "lucide-react";

import PitchCameraBar, { type FollowSubject } from "@/components/tactics/PitchCameraBar";
import PitchStage from "@/components/tactics/PitchStage";
import { Segmentos } from "@/components/ui/kit";
import { planeDepth, usePitchCamera } from "@/hooks/usePitchCamera";
import { KX, estadoEn, preparaFases, type TareaPro } from "@/lib/laboratorio/tareas-pro";
import { cn } from "@/lib/utils";

import { CampoTarea, LEYENDA_ACCIONES, encuadreDe } from "./CampoTarea";

type Velocidad = "0.5" | "1" | "2";

const COLOR_LEYENDA: Record<string, { color: string; raya?: boolean; onda?: boolean }> = {
  pase: { color: "#FFFFFF" },
  "pase-aereo": { color: "#FFFFFF", raya: true },
  conduccion: { color: "#34D399", onda: true },
  carrera: { color: "#FDE68A", raya: true },
  presion: { color: "#F87171", raya: true },
  tiro: { color: "#E9C46A" },
};

export function Leyenda({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-white/65", className)}>
      {LEYENDA_ACCIONES.map((l) => {
        const c = COLOR_LEYENDA[l.tipo];
        return (
          <span key={l.tipo} className="inline-flex items-center gap-1.5">
            <svg width="22" height="8" viewBox="0 0 22 8" aria-hidden>
              <path d={c.onda ? "M1 4 Q4 0 7 4 T13 4 T19 4" : "M1 4 H18"} stroke={c.color} strokeWidth={1.6} fill="none" strokeDasharray={c.raya ? "3 2" : undefined} />
              <path d="M17 1 L21 4 L17 7 z" fill={c.color} />
            </svg>
            {l.texto}
          </span>
        );
      })}
    </div>
  );
}

export function VisorTarea({ tarea, fotos, faseInicial = 0 }: { tarea: TareaPro; fotos?: Record<string, string>; faseInicial?: number }) {
  const calc = useMemo(() => preparaFases(tarea), [tarea]);
  const encuadre = useMemo(() => encuadreDe(tarea), [tarea]);
  const [fase, setFase] = useState(Math.min(faseInicial, Math.max(0, tarea.fases.length - 1)));
  const [t, setT] = useState(0);
  const [juega, setJuega] = useState(true);
  const [velocidad, setVelocidad] = useState<Velocidad>("1");
  const [modo, setModo] = useState<"animado" | "pizarra">("animado");
  const [figuras, setFiguras] = useState<"fichas" | "figuras">("figuras");
  const [nombres, setNombres] = useState(true);
  const [follow, setFollow] = useState<FollowSubject>("ball");

  /* El reloj vive en una referencia: el bucle la mueve y el estado sólo pinta. */
  const reloj = useRef({ fase, t: 0, espera: 0 });

  useEffect(() => {
    if (!juega || modo !== "animado" || !calc.length) return;
    let ultimo = performance.now();
    let id = 0;
    const vel = Number(velocidad);
    const paso = (ahora: number) => {
      const dt = Math.min(0.1, (ahora - ultimo) / 1000);
      ultimo = ahora;
      const r = reloj.current;
      const dur = calc[r.fase]?.fase.duracion ?? 5;
      if (r.t >= 1) {
        r.espera += dt;
        if (r.espera > 0.9 / vel) {
          r.espera = 0;
          r.t = 0;
          r.fase = (r.fase + 1) % calc.length;
        }
      } else r.t = Math.min(1, r.t + (dt * vel) / dur);
      setFase(r.fase);
      setT(r.t);
      id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(id);
  }, [juega, modo, calc, velocidad]);

  const irA = (n: number, nuevoT = 0) => {
    const f = ((n % calc.length) + calc.length) % calc.length;
    reloj.current = { fase: f, t: nuevoT, espera: 0 };
    setFase(f);
    setT(nuevoT);
  };

  /* La cámara sigue al balón (o al poseedor). */
  const c = calc[Math.min(fase, calc.length - 1)];
  const instante = useMemo(() => (c ? estadoEn(tarea, c, modo === "pizarra" ? 0 : t) : null), [c, modo, t, tarea]);
  const followTarget = useMemo(() => {
    if (!instante) return null;
    const p = follow === "player" && instante.poseedor ? instante.pos[instante.poseedor] : instante.balon;
    if (!p) return null;
    return { x: (p.x * KX - encuadre.x) / encuadre.w, y: (p.y - encuadre.y) / encuadre.h };
  }, [encuadre, follow, instante]);

  const camera = usePitchCamera({ initialMode: "broadcast", initialRender: "3d", followTarget });
  const levanta = camera.render === "3d" ? Math.min(1 / Math.cos((camera.pose.tilt * Math.PI) / 180), 2.4) : 1;
  const gira = camera.render === "3d" ? -camera.pose.yaw : 0;
  const pose = camera.pose;
  const profundidad = useMemo(() => (camera.render === "3d" ? (x: number, y: number) => planeDepth(pose, x * KX, y) : undefined), [camera.render, pose]);

  const poseedor = instante?.poseedor ? tarea.jugadores.find((j) => j.id === instante.poseedor) : undefined;

  const chipsFases =
    calc.length > 1 ? (
      <div className="flex min-w-0 gap-1.5 overflow-x-auto border-t border-white/10 bg-[#0B0F14]/85 px-3 py-2 [scrollbar-width:thin]" role="tablist" aria-label="Fases de la tarea">
        {calc.map((cf, i) => (
          <button
            key={i}
            type="button"
            role="tab"
            aria-selected={i === fase}
            onClick={() => {
              setModo("animado");
              setJuega(true);
              irA(i);
            }}
            className={cn(
              "shrink-0 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-[12px] font-semibold transition",
              i === fase ? "border-[#C8A96B] bg-[#C8A96B] text-black" : "border-white/12 text-white/70 hover:border-white/25 hover:text-white",
            )}
          >
            {i + 1}. {cf.fase.nombre}
          </button>
        ))}
      </div>
    ) : null;

  const reproductor = (
    <>
    {chipsFases}
    <div className="flex min-w-0 flex-wrap items-center gap-2 border-t border-white/10 bg-[#0B0F14]/85 px-3 py-2">
      <div className="flex items-center gap-1">
        <button type="button" onClick={() => irA(fase - 1)} className="grid h-9 w-9 place-items-center rounded-lg text-white/70 transition hover:bg-white/10 hover:text-white" aria-label="Fase anterior" title="Fase anterior">
          <SkipBack size={15} />
        </button>
        <button
          type="button"
          onClick={() => {
            if (modo === "pizarra") setModo("animado");
            if (t >= 1) irA(fase + 1);
            setJuega((j) => !j || modo === "pizarra");
          }}
          className="grid h-9 w-9 place-items-center rounded-full bg-[#C8A96B] text-black transition hover:bg-[#d8bc82]"
          aria-label={juega && modo === "animado" ? "Pausa" : "Reproducir"}
          title={juega && modo === "animado" ? "Pausa" : "Reproducir"}
        >
          {juega && modo === "animado" ? <Pause size={15} /> : <Play size={15} className="translate-x-[1px]" />}
        </button>
        <button type="button" onClick={() => irA(fase + 1)} className="grid h-9 w-9 place-items-center rounded-lg text-white/70 transition hover:bg-white/10 hover:text-white" aria-label="Fase siguiente" title="Fase siguiente">
          <SkipForward size={15} />
        </button>
      </div>
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="shrink-0 font-mono text-[11px] tabular-nums text-white/60">
          {fase + 1}/{calc.length}
        </span>
        <input
          type="range"
          min={0}
          max={1000}
          value={Math.round((modo === "pizarra" ? 0 : t) * 1000)}
          onChange={(e) => {
            setJuega(false);
            setModo("animado");
            irA(fase, Number(e.target.value) / 1000);
          }}
          aria-label="Momento de la fase"
          className="h-1.5 min-w-[80px] flex-1 cursor-pointer accent-[#C8A96B]"
        />
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <Segmentos pequeño etiqueta="Velocidad" valor={velocidad} onCambia={setVelocidad} opciones={[{ k: "0.5", t: "½×" }, { k: "1", t: "1×" }, { k: "2", t: "2×" }]} />
        <Segmentos pequeño etiqueta="Vista" valor={modo} onCambia={(v) => setModo(v)} opciones={[{ k: "animado", t: "Animación" }, { k: "pizarra", t: "Pizarra" }]} />
        <Segmentos pequeño etiqueta="Jugadores" valor={figuras} onCambia={setFiguras} opciones={[{ k: "figuras", t: "Figuras" }, { k: "fichas", t: "Fichas" }]} />
        <button type="button" onClick={() => setNombres((n) => !n)} aria-pressed={nombres} className={cn("rounded-lg border px-2 py-1 text-[11px] font-semibold transition", nombres ? "border-[#C8A96B]/60 text-[#E9C46A]" : "border-white/12 text-white/55 hover:text-white")}>
          Nombres
        </button>
      </div>
    </div>
    </>
  );

  return (
    <div className="min-w-0">
      <PitchStage
        camera={camera}
        aspect={`${encuadre.w.toFixed(2)} / ${encuadre.h.toFixed(2)}`}
        navigable
        cameraBar={<PitchCameraBar plegable compact camera={camera} follow={follow} onFollowChange={setFollow} followedLabel={poseedor ? [poseedor.dorsal, poseedor.nombre].filter(Boolean).join(" · ") : undefined} />}
        dockPanel={<PitchCameraBar dock compact camera={camera} follow={follow} onFollowChange={setFollow} />}
        pie={
          c ? (
            <p className="px-4 py-2.5 text-sm leading-relaxed text-white/85 sm:text-base">
              <span className="mr-2 font-semibold text-[#C8A96B]">
                {fase + 1}/{calc.length} · {c.fase.nombre}
              </span>
              {c.fase.texto}
            </p>
          ) : undefined
        }
        timeline={reproductor}
      >
        <CampoTarea tarea={tarea} calc={calc} fase={fase} t={t} modo={modo} figuras={figuras === "figuras"} nombres={nombres} fotos={fotos} levanta={levanta} gira={gira} profundidad={profundidad} encuadre={encuadre} />
      </PitchStage>
      <Leyenda className="mt-2 px-1" />
    </div>
  );
}
