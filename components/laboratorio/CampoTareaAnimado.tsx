"use client";

/**
 * EL CAMPO DE LA TAREA, ANIMADO POR FASES (24/12/2026).
 *
 * Es el dibujo del Creador de tareas con IA: el campo de siempre
 * (`PitchMarkings`, espacio 100 × 68) con el rectángulo de la tarea encima y
 * las fichas moviéndose de su sitio al empezar la fase a su sitio al acabarla.
 * El balón sale un poco después que los jugadores (primero se mueven, luego
 * se pasa) y cada fase se queda quieta un momento al final para leerla.
 *
 * Sin librerías: SVG + `requestAnimationFrame`. El reloj vive en un estado
 * `{ fase, t }` que avanza dentro del callback del fotograma, nunca en render.
 * Quien lo usa le pone `key` con la tarea: una tarea nueva empieza de cero.
 */

import { useEffect, useMemo, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";

import PitchMarkings from "@/components/tactics/PitchMarkings";
import { ORO_CP, Segmentos } from "@/components/ui/kit";
import { porteriasDe, type Ficha, type Punto, type Tarea } from "@/lib/laboratorio/tareas-ia";

/** Segundos de cada fase a 1×: el 75 % es movimiento y el resto, pausa para leerla. */
const DURACION = 3.4;
const MOVIMIENTO = 0.75;

type Velocidad = "0.5" | "1" | "2";

const suave = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
};
const mezcla = (a: Punto, b: Punto, k: number): Punto => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });

/** Colores fijos del lienzo (el césped no cambia con el modo día). */
function colorDe(f: Ficha) {
  if (f.portero) return f.equipo === "A" ? { relleno: "#1B9E77", borde: "#0B5E47", tinta: "#FFFFFF" } : { relleno: "#D9534F", borde: "#7F1D1D", tinta: "#FFFFFF" };
  if (f.equipo === "A") return { relleno: "#F4F1EA", borde: ORO_CP, tinta: "#0B0F14" };
  if (f.equipo === "B") return { relleno: "#2563EB", borde: "#BFDBFE", tinta: "#FFFFFF" };
  return { relleno: "#E5B23A", borde: "#6B4E0E", tinta: "#0B0F14" };
}

export function CampoTareaAnimado({ tarea }: { tarea: Tarea }) {
  const n = tarea.fases.length;
  const [reloj, setReloj] = useState({ fase: 0, t: 0 });
  const [jugando, setJugando] = useState(true);
  const [velocidad, setVelocidad] = useState<Velocidad>("1");

  useEffect(() => {
    if (!jugando || n === 0) return;
    let id = 0;
    let antes: number | null = null;
    const v = Number(velocidad);
    const paso = (ahora: number) => {
      const dt = antes == null ? 0 : Math.min(0.1, (ahora - antes) / 1000);
      antes = ahora;
      setReloj((r) => {
        const t = r.t + (dt * v) / DURACION;
        return t >= 1 ? { fase: (r.fase + 1) % n, t: 0 } : { fase: r.fase, t };
      });
      id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(id);
  }, [jugando, velocidad, n]);

  const fase = tarea.fases[Math.min(reloj.fase, n - 1)];
  const k = suave(reloj.t / MOVIMIENTO);
  const kb = suave((reloj.t - 0.15) / (MOVIMIENTO - 0.15));

  /* Dónde cae el rectángulo de la tarea en el campo de 100 × 68. */
  const ox = tarea.situacion === "area" ? 100 - tarea.largo : (100 - tarea.largo) / 2;
  const oy = (68 - tarea.ancho) / 2;
  const caja = useMemo(() => {
    const margen = 5;
    const w = Math.min(100, tarea.largo + margen * 2);
    const h = Math.min(68, tarea.ancho + margen * 2);
    const x = Math.min(100 - w, Math.max(0, ox - margen));
    const y = Math.min(68 - h, Math.max(0, oy - margen));
    return { x, y, w, h };
  }, [tarea.largo, tarea.ancho, ox, oy]);
  const R = Math.min(2.1, Math.max(1.05, caja.w / 40));

  const inicio = useMemo(() => new Map(fase?.inicio.map((p) => [p.id, p]) ?? []), [fase]);
  const fin = useMemo(() => new Map(fase?.fin.map((p) => [p.id, p]) ?? []), [fase]);
  const porterias = porteriasDe(tarea);

  if (!fase) return null;

  const balon = mezcla(fase.balon, fase.balonFin, kb);
  const lineasZona: { x1: number; y1: number; x2: number; y2: number }[] =
    tarea.zonas === "carriles"
      ? [0.2, 0.8].map((f) => ({ x1: 0, y1: tarea.ancho * f, x2: tarea.largo, y2: tarea.ancho * f }))
      : tarea.zonas === "tercios"
        ? [1 / 3, 2 / 3].map((f) => ({ x1: tarea.largo * f, y1: 0, x2: tarea.largo * f, y2: tarea.ancho }))
        : tarea.zonas === "mitad"
          ? [{ x1: tarea.largo / 2, y1: 0, x2: tarea.largo / 2, y2: tarea.ancho }]
          : [];

  return (
    <div className="min-w-0">
      <div className="overflow-hidden rounded-xl border border-white/10 bg-[#121820]">
        <svg viewBox={`${caja.x} ${caja.y} ${caja.w} ${caja.h}`} className="block h-auto max-h-[68vh] w-full" role="img" aria-label={`${tarea.titulo}: fase ${reloj.fase + 1} de ${n}, ${fase.nombre}`}>
          <title>{`${tarea.titulo} · ${tarea.largo}×${tarea.ancho} m`}</title>
          <PitchMarkings campo="cesped" />
          <g transform={`translate(${ox} ${oy})`}>
            {/* El espacio de la tarea. */}
            <rect x={0} y={0} width={tarea.largo} height={tarea.ancho} fill="rgba(255,255,255,0.07)" stroke="#FFFFFF" strokeOpacity={0.85} strokeWidth={0.3} strokeDasharray="1.2 0.8" />
            {lineasZona.map((l, i) => (
              <line key={i} {...l} stroke="#FDE68A" strokeOpacity={0.7} strokeWidth={0.22} strokeDasharray="0.9 0.9" />
            ))}
            {porterias.derecha && <rect x={tarea.largo} y={tarea.ancho / 2 - 3.66} width={1.4} height={7.32} fill="rgba(255,255,255,0.25)" stroke="#FFFFFF" strokeWidth={0.3} />}
            {porterias.izquierda && <rect x={-1.4} y={tarea.ancho / 2 - 3.66} width={1.4} height={7.32} fill="rgba(255,255,255,0.25)" stroke="#FFFFFF" strokeWidth={0.3} />}

            {/* Lo que se mueve en esta fase: carreras discontinuas y el pase en amarillo. */}
            {tarea.fichas.map((f) => {
              const a = inicio.get(f.id);
              const b = fin.get(f.id);
              if (!a || !b || Math.hypot(b.x - a.x, b.y - a.y) < 0.8) return null;
              return <line key={`r-${f.id}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={colorDe(f).relleno} strokeOpacity={0.55} strokeWidth={0.28} strokeDasharray="0.8 0.6" />;
            })}
            {Math.hypot(fase.balonFin.x - fase.balon.x, fase.balonFin.y - fase.balon.y) > 0.8 && (
              <line x1={fase.balon.x} y1={fase.balon.y} x2={fase.balonFin.x} y2={fase.balonFin.y} stroke="#FDE047" strokeOpacity={0.8} strokeWidth={0.32} />
            )}

            {tarea.fichas.map((f) => {
              const a = inicio.get(f.id);
              const b = fin.get(f.id) ?? a;
              if (!a || !b) return null;
              const p = mezcla(a, b, k);
              const c = colorDe(f);
              return (
                <g key={f.id} transform={`translate(${p.x} ${p.y})`}>
                  <circle r={R} fill={c.relleno} stroke={c.borde} strokeWidth={R * 0.18} />
                  <text textAnchor="middle" dominantBaseline="central" fontSize={R * 1.05} fontWeight={700} fill={c.tinta} style={{ fontFamily: "var(--font-geist-mono), ui-monospace, monospace" }}>
                    {f.rotulo}
                  </text>
                </g>
              );
            })}

            <circle cx={balon.x + 0.18} cy={balon.y + 0.22} r={R * 0.48} fill="rgba(0,0,0,0.35)" />
            <circle cx={balon.x} cy={balon.y} r={R * 0.48} fill="#FFFFFF" stroke="#0B0F14" strokeWidth={0.16} />
          </g>
        </svg>
      </div>

      {/* Controles: un botón, la velocidad y la fase. */}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setJugando((j) => !j)}
          aria-label={jugando ? "Pausa" : "Reproducir"}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-3 text-xs font-semibold text-white/85 hover:bg-white/[0.07]"
        >
          {jugando ? <Pause size={14} aria-hidden /> : <Play size={14} aria-hidden />}
          {jugando ? "Pausa" : "Reproducir"}
        </button>
        <button
          type="button"
          onClick={() => setReloj({ fase: 0, t: 0 })}
          aria-label="Volver a la fase 1"
          title="Volver a la fase 1"
          className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] text-white/70 hover:bg-white/[0.07]"
        >
          <RotateCcw size={14} aria-hidden />
        </button>
        <Segmentos<Velocidad>
          etiqueta="Velocidad"
          pequeño
          valor={velocidad}
          onCambia={setVelocidad}
          opciones={[
            { k: "0.5", t: "0,5×" },
            { k: "1", t: "1×" },
            { k: "2", t: "2×" },
          ]}
        />
        <Segmentos<string>
          etiqueta="Fase"
          pequeño
          valor={String(reloj.fase)}
          onCambia={(v) => setReloj({ fase: Number(v), t: 0 })}
          opciones={tarea.fases.map((f, i) => ({ k: String(i), t: `${i + 1}` }))}
        />
      </div>
      <p className="mt-2 text-sm text-white/85">
        <span className="font-mono text-[11px] font-bold uppercase tracking-[0.16em] text-white/55">
          Fase {reloj.fase + 1} de {n}
        </span>{" "}
        <span className="font-semibold text-white">{fase.nombre}</span>
        {fase.texto && <span className="text-white/70"> · {fase.texto}</span>}
      </p>
    </div>
  );
}
