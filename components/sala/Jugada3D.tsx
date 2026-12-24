"use client";

/*
| LA JUGADA EN 3D (24/12/2026, idea de X de @eugene_aistats).
|
| «Ver en 3D» en cada gol de la sala de partido (y en el remate elegido del
| campo): la jugada rehecha con los eventos de Opta (lib/sala/jugada3d.ts) y,
| si el Condicional tiene el GPS de ese gol, con la posición real de los
| nuestros. Se ve con la cámara de la pizarra (hooks/usePitchCamera: CSS
| perspective + matrix3d, sin motor 3D): retransmisión, portería, seguir el
| balón y cenital, y se orbita arrastrando.
|
| Si la visión por ordenador del PC del club ya leyó el vídeo de ese gol
| (scripts/vision3d.mjs, de noche: documento `vision3d:<partido>:<parte>:<s>`),
| se ve la jugada de verdad (Jugada3DVision.tsx): los 22 que se ven en la
| tele, con estela, velocidad, metros y el vídeo al lado. Si no, la de Opta.
|
| ?jugada3d=gol-N en la URL de /directo abre el gol N al cargar.
*/

import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Box, Pause, Play, RotateCcw, X } from "lucide-react";

import { InfoTip, Pastilla, Segmentos } from "@/components/ui/kit";
import EntornoEstadio from "@/components/tactics/EntornoEstadio";
import PitchMarkings from "@/components/tactics/PitchMarkings";
import PitchStage from "@/components/tactics/PitchStage";
import { planeDepth, usePitchCamera, type PitchCameraMode } from "@/hooks/usePitchCamera";
import { traeDocOpta } from "@/hooks/useDocsOpta";
import { actorEn, balonEn, gpsDeLaJugada, gpsEn, indiceDeRemate, jugada3d, pasoEn, type DocGolesGps, type Jugada3D } from "@/lib/sala/jugada3d";
import type { Lado, Partido } from "@/lib/sala/modelo";
import { buscaEnIndice, preparaVision, type DocVision, type IndiceVision } from "@/lib/sala/vision3d";

/* El reproductor de la visión sólo se descarga cuando hay jugada de visión. */
const ReproductorVision = lazy(() => import("@/components/sala/Jugada3DVision"));

const fmt = (v: number, d = 0) => v.toLocaleString("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d });
const reloj = (min: number) => `${Math.floor(min)}′`;
const colorDe = (p: Partido, l: Lado) => (l === "L" ? p.local.color : p.visitante.color) || (l === "L" ? "#F8FAFC" : "#F87171");
const nombreDe = (p: Partido, l: Lado) => (l === "L" ? p.local.nombre : p.visitante.nombre);

/** ¿Un color claro? (para el dorsal: tinta oscura sobre claro, blanca sobre oscuro). */
function claro(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return true;
  const n = Number.parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 150;
}

/* ------------------------------------------------------------------ */
/*  Botón                                                              */
/* ------------------------------------------------------------------ */

/**
 * «Ver en 3D» de un remate o un gol: `min` (tiempo continuo de la sala) y
 * `lado` lo encuentran en el evento a evento. `clave` es lo que abre la URL
 * (?jugada3d=gol-2).
 */
export function BotonJugada3D({ p, min, lado, clave, descripcion }: { p: Partido; min: number; lado: Lado; clave: string; descripcion: string }) {
  /* Abierto de entrada si la URL lo pide. La sala se pinta tras cargar el partido, nunca en el servidor. */
  const [abierto, setAbierto] = useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("jugada3d") === clave);
  const fin = useMemo(() => indiceDeRemate(p, min, lado), [p, min, lado]);
  if (fin < 0) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        title={`${descripcion}: la jugada rehecha en 3D con los eventos de Opta`}
        className="ml-2 inline-flex items-center gap-1 whitespace-nowrap rounded-lg border px-2 py-0.5 align-middle text-[12px] font-semibold transition hover:bg-[#C8A96B]/10"
        style={{ borderColor: "rgba(233,196,106,0.4)", color: "#E9C46A" }}
      >
        <Box size={12} aria-hidden /> Ver en 3D
      </button>
      {abierto && typeof document !== "undefined" && createPortal(<VisorJugada3D p={p} fin={fin} onCierra={() => setAbierto(false)} />, document.body)}
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  Visor                                                              */
/* ------------------------------------------------------------------ */

const CAMARAS: { k: PitchCameraMode; t: string }[] = [
  { k: "broadcast", t: "TV" },
  { k: "goal", t: "Portería" },
  { k: "follow", t: "Seguir" },
  { k: "top", t: "Cenital" },
];

const RITMOS = ["0.5", "1", "2"] as const;

function VisorJugada3D({ p, fin, onCierra }: { p: Partido; fin: number; onCierra: () => void }) {
  const j = useMemo(() => jugada3d(p, fin), [p, fin]);
  const final = p.eventos[fin];

  /* El GPS de los nuestros, sólo si es un gol de un partido del Castilla (el Condicional sólo guarda los goles). */
  const [docGps, setDocGps] = useState<DocGolesGps | null>(null);
  const quiereGps = Boolean(p.nuestro) && final?.tipo === "Goal";
  useEffect(() => {
    if (!quiereGps) return;
    let vivo = true;
    traeDocOpta<DocGolesGps>(`condicional:goles:${p.id}`).then((d) => {
      if (vivo && d && Array.isArray(d.goles)) setDocGps(d);
    });
    return () => {
      vivo = false;
    };
  }, [quiereGps, p.id]);
  const gps = useMemo(() => (j && final ? gpsDeLaJugada(j, docGps, p.nuestro, final.reloj * 60) : null), [j, docGps, p.nuestro, final]);

  /* La jugada leída del vídeo (visión por ordenador), si la hay y pasó la calidad. */
  const [docVision, setDocVision] = useState<{ fin: number; doc: DocVision | null } | null>(null);
  const esGol = final?.tipo === "Goal" || final?.tipo === "PenaltyGoal";
  const parte = final?.parte;
  const segundo = final ? final.reloj * 60 : null;
  useEffect(() => {
    if (!esGol || parte == null || segundo == null) return;
    let vivo = true;
    (async () => {
      const indice = await traeDocOpta<IndiceVision>("vision3d:indice");
      const clave = buscaEnIndice(indice, p.id, parte, segundo);
      const doc = clave ? await traeDocOpta<DocVision>(clave) : null;
      if (vivo) setDocVision({ fin, doc: doc && Array.isArray(doc.jugadores) ? doc : null });
    })().catch(() => {
      if (vivo) setDocVision({ fin, doc: null });
    });
    return () => {
      vivo = false;
    };
  }, [esGol, parte, segundo, p.id, fin]);
  const vision = useMemo(() => (docVision?.fin === fin && docVision.doc ? preparaVision(docVision.doc) : null), [docVision, fin]);
  const buscandoVision = esGol && docVision?.fin !== fin;

  /* Escape cierra; el fondo no se desplaza mientras está abierto. */
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCierra();
    };
    window.addEventListener("keydown", tecla);
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", tecla);
      document.body.style.overflow = antes;
    };
  }, [onCierra]);

  if (vision) {
    return (
      <Marco onCierra={onCierra} titulo={`${j?.titulo ?? "Gol"} · ${final ? reloj(final.reloj) : ""}`}>
        <Suspense fallback={<p className="p-6 text-sm text-white/70">Cargando la jugada…</p>}>
          <ReproductorVision p={p} j={j} v={vision} />
        </Suspense>
      </Marco>
    );
  }

  if (buscandoVision) {
    return (
      <Marco onCierra={onCierra} titulo={j ? `${j.titulo} · ${reloj(final.reloj)}` : "La jugada en 3D"}>
        <p className="p-6 text-sm text-white/70">Buscando la jugada leída del vídeo…</p>
      </Marco>
    );
  }

  if (!j) {
    return (
      <Marco onCierra={onCierra} titulo="La jugada en 3D">
        <p className="p-6 text-sm text-white/70">Esta jugada no tiene acciones con posición en el evento a evento de Opta.</p>
      </Marco>
    );
  }

  return (
    <Marco onCierra={onCierra} titulo={`${j.titulo} · ${reloj(final.reloj)}`}>
      <Reproductor p={p} j={j} gps={gps} />
    </Marco>
  );
}

function Marco({ children, titulo, onCierra }: { children: ReactNode; titulo: string; onCierra: () => void }) {
  return (
    <div
      id="x-idea-jugada-3d"
      role="dialog"
      aria-modal="true"
      aria-label={`La jugada en 3D: ${titulo}`}
      className="siempre-oscuro fixed inset-0 z-[90] overflow-y-auto"
      style={{ background: "rgba(3,8,18,0.985)", color: "#EEF4FF" }}
    >
      <div className="mx-auto w-full max-w-6xl px-3 py-3 sm:px-5 sm:py-5">
        <div className="mb-3 flex min-w-0 items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em]" style={{ color: "#E9C46A" }}>
              La jugada en 3D
            </p>
            <h2 className="truncate text-lg font-bold sm:text-xl">{titulo}</h2>
          </div>
          <button type="button" onClick={onCierra} aria-label="Cerrar" className="shrink-0 rounded-xl border border-white/15 p-2 text-white/70 transition hover:text-white">
            <X size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Reproductor({ p, j, gps }: { p: Partido; j: Jugada3D; gps: ReturnType<typeof gpsDeLaJugada> }) {
  const [t, setT] = useState(0);
  const [sonando, setSonando] = useState(true);
  const [ritmo, setRitmo] = useState<(typeof RITMOS)[number]>("1");

  /* El reloj: un rAF; el estado se toca dentro del rAF, nunca en el render. */
  const tRef = useRef(0);
  useEffect(() => {
    tRef.current = t;
  }, [t]);
  useEffect(() => {
    if (!sonando) return;
    let frame = 0;
    let antes = 0;
    let tt = tRef.current;
    const paso = (ahora: number) => {
      const dt = antes ? Math.min(0.08, (ahora - antes) / 1000) : 0;
      antes = ahora;
      tt = Math.min(j.duracion, tt + dt * Number(ritmo));
      setT(tt);
      if (tt >= j.duracion) setSonando(false);
      else frame = requestAnimationFrame(paso);
    };
    frame = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(frame);
  }, [sonando, ritmo, j.duracion]);

  const balon = balonEn(j, t);
  const sigue = useMemo(() => ({ x: balon.x / 100, y: balon.y / 68 }), [balon.x, balon.y]);
  const camera = usePitchCamera({ initialMode: "broadcast", initialRender: "3d", followTarget: sigue });
  const { pose } = camera;
  const lift = camera.render === "3d" ? Math.min(1 / Math.cos((pose.tilt * Math.PI) / 180), 2.4) : 1;
  const spin = camera.render === "3d" ? -pose.yaw : 0;

  const k = pasoEn(j, t);
  const paso = j.pasos[k];
  const tramo = j.tramos.find((x) => t >= x.desde && t < x.hasta) ?? null;

  /* Jugadores: con GPS, los nuestros de verdad; si no, los que tocan el balón. */
  const conGps = new Set<string>();
  type Ficha = { id: string; x: number; y: number; lado: Lado; dorsal: string; nombre: string; visto: boolean; v: number | null; real: boolean };
  const fichas: Ficha[] = [];
  if (gps && p.nuestro) {
    gps.jugadores.forEach((g, i) => {
      const q = gpsEn(gps, i, t);
      if (!q) return;
      conGps.add(g.id);
      fichas.push({ id: g.id, x: q.x, y: q.y, lado: p.nuestro!, dorsal: g.dorsal, nombre: g.nombre.split(" ").slice(-1)[0] ?? g.nombre, visto: true, v: q.v, real: true });
    });
  }
  for (const a of j.actores) {
    if (conGps.has(a.id)) continue;
    const q = actorEn(a, t);
    fichas.push({ id: a.id, x: q.x, y: q.y, lado: a.lado, dorsal: a.dorsal, nombre: a.nombre, visto: q.visto, v: null, real: false });
  }
  /* De lejos a cerca, para que las de delante tapen a las de detrás. */
  fichas.sort((a, b) => planeDepth(pose, a.x / 100, a.y / 68) - planeDepth(pose, b.x / 100, b.y / 68));

  /* La estela del balón hasta ahora. */
  const estela = [...j.balon.filter((c) => c.t <= t).map((c) => `${c.x.toFixed(2)},${c.y.toFixed(2)}`), `${balon.x.toFixed(2)},${balon.y.toFixed(2)}`].join(" ");
  const ataca = colorDe(p, j.lado);

  const salta = (nt: number) => {
    setSonando(false);
    const v = Math.max(0, Math.min(j.duracion, nt));
    tRef.current = v;
    setT(v);
  };

  return (
    <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <div className="min-w-0">
        {/* Titular de una línea con las cifras clave. */}
        <div className="mb-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <p className="min-w-0 text-[15px] font-semibold leading-snug">
            <span className="font-mono tabular-nums" style={{ color: "#E9C46A" }}>{fmt(j.resumen.segundos)} s</span>, {j.resumen.pases} {j.resumen.pases === 1 ? "pase" : "pases"} y{" "}
            <span className="font-mono tabular-nums">{fmt(j.resumen.metros)} m</span> de balón
            {j.resumen.maxKmh != null && (
              <>
                {" "}· pase más rápido ≈ <span className="font-mono tabular-nums">{fmt(j.resumen.maxKmh)} km/h</span>
              </>
            )}
          </p>
          <Pastilla color={gps ? "#2BE3A0" : "#6FB2FF"} titulo={gps ? "Posición real de los nuestros (GPS del Condicional)" : "Posiciones estimadas desde los eventos de Opta"}>
            {gps ? "GPS real de los nuestros" : "Rehecha con Opta"}
          </Pastilla>
          <InfoTip etiqueta="Cómo se rehace la jugada">
            Sale del evento a evento de Opta: la jugada empieza en la pérdida, el robo, el saque o el balón parado que la
            origina (como mucho 40 s antes) y el balón va de acción en acción; un pase vuela hasta su final y el que lo recibe
            lo conduce hasta su siguiente acción. Opta da el segundo entero (dos acciones del mismo segundo se separan 0,4 s),
            así que los metros salen de las coordenadas (campo de 105 × 68) y la velocidad del balón entre dos acciones es
            distancia ÷ tiempo entre ellas: una ESTIMACIÓN. La altura del balón también es estimada (Opta no la da: los pases
            de más de 25 m van por el aire). Sin GPS se ven sólo los que tocan el balón, en línea recta entre sus acciones;
            con el GPS del Condicional (goles del Castilla, los 20 s anteriores) los nuestros salen en su sitio real, con su
            velocidad cuando pasan de 19,8 km/h. Arrastra para orbitar; rueda para el zoom.
          </InfoTip>
        </div>

        <PitchStage
          camera={camera}
          aspect="100 / 68"
          navigable
          entorno={camera.render === "3d" ? <EntornoEstadio campo="estadio" titulo={`${nombreDe(p, "L")} - ${nombreDe(p, "V")}`} escena={j.titulo} yaw={pose.yaw} /> : undefined}
          pie={
            <p className="px-4 py-2 text-sm leading-snug text-white/85">
              <span className="mr-2 font-mono tabular-nums" style={{ color: "#E9C46A" }}>
                {k + 1}/{j.pasos.length}
              </span>
              {paso.texto}
              {tramo && (
                <span className="ml-2 text-white/60">
                  · {tramo.que} de {fmt(tramo.metros)} m{tramo.kmh != null ? ` · ≈ ${fmt(tramo.kmh)} km/h` : ""}
                </span>
              )}
            </p>
          }
        >
          <svg viewBox="0 0 100 68" preserveAspectRatio="xMidYMid meet" className="block h-full w-full select-none" aria-label={`Campo: ${j.titulo}`}>
            <PitchMarkings campo="estadio" />

            {/* Dónde fue cada acción, numerada, en cuanto pasa. */}
            {j.pasos.map((s, i) =>
              s.t <= t + 0.01 ? (
                <g key={`a${i}`} opacity={i === k ? 1 : 0.55}>
                  <circle cx={s.x} cy={s.y} r={0.9} fill="none" stroke={colorDe(p, s.lado)} strokeWidth={0.25} />
                </g>
              ) : null,
            )}

            {/* La estela del balón. */}
            <polyline points={estela} fill="none" stroke="#FDE68A" strokeWidth={0.45} strokeOpacity={0.75} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1.2 0.8" />

            {/* Jugadores. */}
            {fichas.map((f) => {
              const color = colorDe(p, f.lado);
              return (
                <g key={`${f.lado}${f.id}`} transform={`translate(${f.x.toFixed(2)} ${f.y.toFixed(2)})`} opacity={f.visto ? 1 : 0.4}>
                  <ellipse rx={1.9} ry={0.8} cy={0.4} fill="#000" opacity={0.3} />
                  <g transform={`rotate(${spin.toFixed(1)}) scale(1 ${lift.toFixed(3)})`}>
                    <circle r={1.8} cy={-1.4} fill={color} stroke={f.real ? "#2BE3A0" : "#0B0F14"} strokeWidth={0.3} />
                    <text y={-1.4} textAnchor="middle" dominantBaseline="central" fontSize={1.7} fontWeight={800} fill={claro(color) ? "#0B0F14" : "#FFFFFF"}>
                      {f.dorsal}
                    </text>
                    <text y={1.6} textAnchor="middle" fontSize={1.5} fontWeight={700} fill="#FFFFFF" stroke="#0B0F14" strokeWidth={0.35} paintOrder="stroke">
                      {f.nombre}
                      {f.v != null && f.v >= 19.8 ? ` · ${fmt(f.v)} km/h` : ""}
                    </text>
                  </g>
                </g>
              );
            })}

            {/* El balón: sombra en el suelo y balón a su altura (estimada). */}
            <g transform={`translate(${balon.x.toFixed(2)} ${balon.y.toFixed(2)})`}>
              <ellipse rx={0.9 + balon.h * 0.05} ry={0.45} fill="#000" opacity={Math.max(0.15, 0.45 - balon.h * 0.03)} />
              <g transform={`rotate(${spin.toFixed(1)}) scale(1 ${lift.toFixed(3)})`}>
                {balon.h > 0.3 && <line x1={0} y1={0} x2={0} y2={-balon.h} stroke="#FDE68A" strokeWidth={0.12} strokeOpacity={0.5} strokeDasharray="0.4 0.4" />}
                <circle cy={-balon.h - 0.8} r={0.8} fill="#FDE68A" stroke="#0B0F14" strokeWidth={0.2} />
              </g>
            </g>

            {/* El que ataca, a la derecha. */}
            <text x={97} y={66.6} textAnchor="end" fontSize={1.7} fontWeight={700} fill={ataca} opacity={0.85}>
              {nombreDe(p, j.lado)} →
            </text>
          </svg>
        </PitchStage>

        {/* Mandos: reproducir, tiempo, ritmo y cámara. */}
        <div className="mt-2 flex min-w-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (t >= j.duracion - 0.01) {
                setT(0);
                tRef.current = 0;
                setSonando(true);
              } else setSonando((v) => !v);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#C8A96B] px-3 py-1.5 text-[12px] font-semibold text-[#0B0F14]"
          >
            {sonando ? <Pause size={13} /> : <Play size={13} />}
            {sonando ? "Parar" : "Reproducir"}
          </button>
          <button type="button" onClick={() => salta(0)} title="Desde el principio" aria-label="Desde el principio" className="rounded-xl border border-white/15 p-1.5 text-white/70 hover:text-white">
            <RotateCcw size={14} />
          </button>
          <input
            type="range"
            min={0}
            max={j.duracion}
            step={0.05}
            value={t}
            onChange={(e) => salta(Number(e.target.value))}
            aria-label="Momento de la jugada"
            className="min-w-[8rem] flex-1 accent-[#C8A96B]"
          />
          <span className="w-14 text-right font-mono text-[12px] tabular-nums text-white/70">{fmt(t, 1)} s</span>
          <Segmentos pequeño etiqueta="Velocidad" valor={ritmo} onCambia={setRitmo} opciones={RITMOS.map((r) => ({ k: r, t: `×${r.replace(".", ",")}` }))} />
          <Segmentos
            pequeño
            etiqueta="Cámara"
            valor={camera.render === "2d" ? "top" : camera.mode}
            onCambia={(m) => camera.setMode(m)}
            opciones={CAMARAS}
          />
        </div>
      </div>

      {/* Las acciones, una a una: pinchando se salta a ella. */}
      <ol className="grid max-h-[32rem] min-w-0 content-start gap-1 overflow-y-auto pr-1" aria-label="Acciones de la jugada">
        {j.pasos.map((s, i) => {
          const tr = j.tramos.find((x) => Math.abs(x.desde - s.t) < 0.001);
          return (
            <li key={i}>
              <button
                type="button"
                onClick={() => salta(s.t)}
                className="flex w-full min-w-0 items-start gap-2 rounded-lg px-2 py-1.5 text-left text-[12.5px] leading-snug transition hover:bg-white/[0.06]"
                style={{ background: i === k ? "rgba(233,196,106,0.12)" : undefined, borderLeft: `3px solid ${colorDe(p, s.lado)}` }}
              >
                <span className="w-9 shrink-0 font-mono tabular-nums text-white/55">{fmt(s.t, 1)}″</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-white/90">{s.texto}</span>
                  {tr && (
                    <span className="block font-mono text-[11px] tabular-nums text-white/55">
                      {tr.que} · {fmt(tr.metros)} m{tr.kmh != null ? ` · ≈ ${fmt(tr.kmh)} km/h` : ""}
                      {s.xG != null ? ` · xG ${fmt(s.xG, 2)}` : ""}
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
