"use client";

/*
| LA JUGADA DESDE EL VÍDEO DE LA TELE, EN 3D (24/12/2026).
|
| El analista vio en X a @eugene_aistats («le dimos un clip de la tele y
| reconstruyó toda la jugada en 3D: cada jugador seguido, cada evento,
| velocidad y distancia») y el visor de solo Opta le pareció «cutre». Esto
| pinta lo que deja scripts/vision3d.mjs (`vision3d:*`, lib/sala/vision3d.ts):
| los jugadores que se ven en el corte del gol, seguidos fotograma a fotograma
| y pasados a metros, con su estela, su velocidad y sus metros; el balón; el
| vídeo de la tele al lado o en pequeño, sincronizado; y las acciones de Opta
| en la línea de tiempo.
|
| La cámara es la de la pizarra (hooks/usePitchCamera: CSS perspective +
| matrix3d; no hay WebGL en la app) y las figuras, las del modo «Jugadores»
| (components/tactics/PlayerFigure). El reloj manda el vídeo mientras suena
| (como useRelojSala): el 3D nunca empuja al vídeo desde el render.
*/

import { memo, useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";

import { ESTADO, InfoTip, Pastilla, Segmentos } from "@/components/ui/kit";
import EntornoEstadio from "@/components/tactics/EntornoEstadio";
import PitchMarkings from "@/components/tactics/PitchMarkings";
import PitchStage from "@/components/tactics/PitchStage";
import PlayerFigure, { FigurasDefs, PlacaJugador, SueloFigura } from "@/components/tactics/PlayerFigure";
import { planeDepth, usePitchCamera, type PitchCameraMode } from "@/hooks/usePitchCamera";
import { EQUIPACIONES, medidasFigura, type Equipacion } from "@/lib/tactics/figuras";
import { balonEn, type Jugada3D } from "@/lib/sala/jugada3d";
import { enVision, estela, metrosHasta, velEn, type JugadaVision, type PistaVision } from "@/lib/sala/vision3d";
import type { Lado, Partido } from "@/lib/sala/modelo";

const fmt = (v: number, d = 0) => v.toLocaleString("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d });

const CAMARAS: { k: PitchCameraMode; t: string }[] = [
  { k: "broadcast", t: "TV" },
  { k: "goal", t: "Portería" },
  { k: "follow", t: "Seguir" },
  { k: "top", t: "Cenital" },
];
const RITMOS = ["0.5", "1", "2"] as const;
type ModoVideo = "pequeno" | "lado" | "no";

/** ¿Un color claro? (para el dorsal y la placa). */
function claro(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return true;
  const n = Number.parseInt(m[1], 16);
  return 0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 150;
}

/** La equipación de la figura a partir del color de Opta del equipo (la nuestra, la blanca de siempre). */
function kitDe(color: string, nuestro: boolean): Equipacion {
  if (nuestro) return EQUIPACIONES.home;
  const c = /^#?[0-9a-f]{6}$/i.test(color.trim()) ? (color.startsWith("#") ? color : `#${color}`) : "#DC2626";
  const luz = claro(c);
  return {
    camiseta: c,
    vivo: luz ? "#0B1220" : "#F8FAFC",
    pantalon: luz ? "#E2E8F0" : "#0F172A",
    medias: c,
    bota: "#0B0F14",
    dorsal: luz ? "#0B1220" : "#FFFFFF",
    contorno: "#05080D",
    aro: luz ? "#E2E8F0" : c,
    placa: c,
    placaTexto: luz ? "#0B1220" : "#FFFFFF",
  };
}
const KIT_ARBITRO: Equipacion = { camiseta: "#FACC15", vivo: "#0B0F14", pantalon: "#0B0F14", medias: "#0B0F14", bota: "#0B0F14", dorsal: "#0B0F14", contorno: "#05080D", aro: "#FACC15", placa: "#FACC15", placaTexto: "#0B0F14" };

/** La figura no cambia de un fotograma a otro: sólo se mueve su grupo. */
const FiguraFija = memo(PlayerFigure);

const apellido = (n: string) => {
  const partes = n.trim().split(/\s+/);
  return partes.length > 1 ? partes.slice(1).join(" ") : (partes[0] ?? "");
};

export default function ReproductorVision({ p, j, v }: { p: Partido; j: Jugada3D | null; v: JugadaVision }) {
  const doc = v.doc;
  const hz = doc.hz;
  const dur = v.duracion;
  const [t, setT] = useState(0);
  const [sonando, setSonando] = useState(true);
  const [ritmo, setRitmo] = useState<(typeof RITMOS)[number]>("1");
  const [modoVideo, setModoVideo] = useState<ModoVideo>("pequeno");
  const [elegido, setElegido] = useState<number | null>(null);
  const [estelas, setEstelas] = useState(true);

  /* ---------- equipos ---------- */
  const idDe = (l: Lado) => (l === "L" ? p.local.teamId : p.visitante.teamId);
  const nuestroId = p.nuestro ? idDe(p.nuestro) : null;
  const equipo = useCallback(
    (eq: string | null) => {
      if (eq === p.local.teamId) return { nombre: p.local.nombre, color: p.local.color || "#F8FAFC", kit: kitDe(p.local.color || "#F8FAFC", p.local.teamId === nuestroId) };
      if (eq === p.visitante.teamId) return { nombre: p.visitante.nombre, color: p.visitante.color || "#F87171", kit: kitDe(p.visitante.color || "#F87171", p.visitante.teamId === nuestroId) };
      return { nombre: "Árbitro", color: "#FACC15", kit: KIT_ARBITRO };
    },
    [p.local, p.visitante, nuestroId],
  );
  const colorEq = (eq: string | null) => (eq === nuestroId ? "#F8FAFC" : equipo(eq).color);

  /* ---------- el reloj: manda el vídeo si suena; si no, el rAF ---------- */
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const tRef = useRef(0);
  const enganchaVideo = useCallback((el: HTMLVideoElement | null) => {
    videoRef.current = el;
    if (el) el.currentTime = tRef.current + (doc.video0 ?? 0);
  }, [doc.video0]);
  useEffect(() => {
    tRef.current = t;
  }, [t]);
  useEffect(() => {
    const vid = videoRef.current;
    if (vid) vid.playbackRate = Number(ritmo);
  }, [ritmo, modoVideo]);
  useEffect(() => {
    const vid = videoRef.current;
    if (!sonando) {
      vid?.pause();
      return;
    }
    if (vid && vid.readyState >= 1) {
      vid.currentTime = tRef.current + (doc.video0 ?? 0);
      void vid.play().catch(() => undefined);
    }
    let frame = 0;
    let antes = 0;
    let tt = tRef.current;
    const paso = (ahora: number) => {
      const dt = antes ? Math.min(0.08, (ahora - antes) / 1000) : 0;
      antes = ahora;
      const vv = videoRef.current;
      /* Manda el reloj propio (el 3D no se para si el vídeo se queda cargando); el vídeo se recoloca si se aleja más de 0,35 s. */
      tt = Math.min(dur, tt + dt * Number(ritmo));
      if (vv && vv.readyState >= 2 && !vv.seeking) {
        if (Math.abs(vv.currentTime - (doc.video0 ?? 0) - tt) > 0.35) vv.currentTime = tt + (doc.video0 ?? 0);
        if (vv.paused) void vv.play().catch(() => undefined);
      }
      setT(Math.max(0, tt));
      if (tt >= dur - 0.02) {
        setSonando(false);
        vv?.pause();
      } else frame = requestAnimationFrame(paso);
    };
    frame = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(frame);
  }, [sonando, ritmo, dur, doc.video0, modoVideo]);

  const salta = (nt: number) => {
    setSonando(false);
    const x = Math.max(0, Math.min(dur, nt));
    tRef.current = x;
    setT(x);
    const vid = videoRef.current;
    if (vid) {
      vid.pause();
      vid.currentTime = x + (doc.video0 ?? 0);
    }
  };

  /* ---------- el balón (vídeo + Opta; la altura, de la jugada de Opta) ---------- */
  const b = enVision(v.balon, v.balonEst, hz, t);
  const tOpta = doc.t0 + t;
  const hBalon = j && b && b.f !== "v" ? balonEn(j, tOpta - j.inicioOpta).h : 0;

  /* ---------- la cámara ---------- */
  const pistaElegida = elegido != null ? v.pistas[elegido] : null;
  const objetivoPos = pistaElegida ? enVision(pistaElegida.pts, pistaElegida.est, hz, t) : null;
  /* Sin balón visto (el principio del clip), el centro de los que se ven: si no, la cámara se iba al centro del campo. */
  let centro: { x: number; y: number } | null = null;
  {
    let sx = 0;
    let sy = 0;
    let k = 0;
    for (const pista of v.pistas) {
      const q = enVision(pista.pts, pista.est, hz, t);
      if (q && q.f === "v") {
        sx += q.x;
        sy += q.y;
        k++;
      }
    }
    if (k) centro = { x: sx / k, y: sy / k };
  }
  const objetivo = objetivoPos ?? b ?? centro;
  const ox = objetivo?.x ?? 50;
  const oy = objetivo?.y ?? 34;
  /* usePitchCamera sólo lee x e y (primitivos): no hace falta memorizar el objeto. */
  const sigue = { x: ox / 100, y: oy / 68 };
  /* Arranca siguiendo el balón: la jugada de un gol pasa en un tercio del campo y con la tele entera se ve pequeña. */
  const camera = usePitchCamera({ initialMode: "follow", initialRender: "3d", followTarget: sigue });
  const { pose } = camera;
  const lift = camera.render === "3d" ? Math.min(1 / Math.cos((pose.tilt * Math.PI) / 180), 2.4) : 1;
  const spin = camera.render === "3d" ? -pose.yaw : 0;

  /* ---------- las figuras de este instante ---------- */
  type Ficha = { pista: PistaVision; x: number; y: number; f: string; opacidad: number; vel: number | null };
  const fichas: Ficha[] = [];
  for (const pista of v.pistas) {
    const q = enVision(pista.pts, pista.est, hz, t);
    if (!q || q.f === "~") continue;
    const opacidad = q.f === "v" ? 1 : q.f === "g" ? 0.55 : Math.max(0.12, 0.7 - q.desde * 0.3);
    fichas.push({ pista, x: q.x, y: q.y, f: q.f, opacidad, vel: q.f === "v" || pista.cifras === "gps" ? velEn(pista, hz, t) : null });
  }
  fichas.sort((a, c) => planeDepth(pose, a.x / 100, a.y / 68) - planeDepth(pose, c.x / 100, c.y / 68));
  const vistosAhora = fichas.filter((f) => f.f === "v").length;

  /* ---------- cifras del clip ---------- */
  /* Con GPS, un «sin identificar» de los nuestros es un trozo suelto de alguien que ya sale con su GPS: fuera del ranking. */
  const conVel = v.pistas.filter((x) => x.vmax != null && x.eq !== "arb" && !(doc.calidad.gps && x.eq === nuestroId && !x.id));
  const masRapido = conVel.reduce<PistaVision | null>((m, x) => (!m || (x.vmax ?? 0) > (m.vmax ?? 0) ? x : m), null);
  /* Los que se ven A LA VEZ en algún momento: contar pistas daba 29 (un
     jugador que sale y vuelve a cámara es otra pista). */
  const campo = v.pistas.filter((x) => x.eq !== "arb");
  let seguidos = 0;
  for (let i = 0; i < doc.n; i += 1) seguidos = Math.max(seguidos, campo.reduce((s, x) => s + (x.est[i] === "v" ? 1 : 0), 0));
  const cal = doc.calidad;
  const gps = cal.gps;
  const ranking = [...conVel].sort((a, c) => (c.vmax ?? 0) - (a.vmax ?? 0)).slice(0, 6);

  /* Las acciones de Opta en la línea de tiempo del vídeo. */
  const marcas = (j?.pasos ?? [])
    .map((s, i) => ({ i, t: j!.inicioOpta + s.t - doc.t0, texto: s.texto, lado: s.lado }))
    .filter((m) => m.t >= 0 && m.t <= dur);
  const marcaAhora = [...marcas].reverse().find((m) => m.t <= t + 0.05) ?? null;

  /* Tocar el campo elige al jugador más cercano (la capa de navegación se queda con el arrastre). */
  const pulsado = useRef<{ x: number; y: number } | null>(null);
  const eligeEn = (cx: number, cy: number) => {
    const pt = camera.unproject(cx, cy);
    if (!pt) return;
    const x = pt.x * 100;
    const y = pt.y * 68;
    let mejor: number | null = null;
    let d = 4.5;
    for (const f of fichas) {
      const dd = Math.hypot(f.x - x, f.y - (y + 2.5));
      if (dd < d) {
        d = dd;
        mejor = f.pista.k;
      }
    }
    setElegido((e) => (mejor == null ? e : mejor === e ? null : mejor));
  };

  const src = doc.video ? (() => {
    try {
      return new URL(doc.video).pathname;
    } catch {
      return doc.video;
    }
  })() : null;

  const video = src && modoVideo !== "no" ? (
    <video
      ref={enganchaVideo}
      src={src}
      muted
      playsInline
      preload="auto"
      className="block h-full w-full bg-black object-contain"
      aria-label="El corte de la tele, sincronizado con el 3D"
    />
  ) : null;

  const estado =
    cal.estado === "verificada"
      ? { color: ESTADO.bien, texto: `Verificada con GPS · ${fmt(gps?.mediana ?? 0, 1)} m`, titulo: cal.motivo }
      : gps
        ? { color: ESTADO.bajo, texto: `Estimada · ${fmt(gps.mediana, 1)} m del GPS`, titulo: cal.motivo }
        : { color: ESTADO.bajo, texto: "Estimada (sin GPS)", titulo: cal.motivo };

  return (
    <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <div className="min-w-0">
        {/* Titular de una línea. */}
        <div className="mb-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <p className="min-w-0 text-[15px] font-semibold leading-snug">
            <span className="font-mono tabular-nums" style={{ color: "#E9C46A" }}>{seguidos}</span> jugadores a la vez en el vídeo
            {masRapido?.vmax != null && (
              <>
                {" "}· punta de <span className="font-mono tabular-nums">{fmt(masRapido.vmax, 1)} km/h</span> ({apellido(masRapido.nombre) || `uno del ${equipo(masRapido.eq).nombre} sin identificar`})
              </>
            )}
          </p>
          <Pastilla color={estado.color} titulo={estado.titulo}>
            {estado.texto}
          </Pastilla>
          <InfoTip etiqueta="Cómo se saca del vídeo">
            Visión por ordenador en el ordenador del club, de noche, sobre el corte de la tele: un detector de jugadores, porteros,
            árbitro y balón (YOLOv8 de Roboflow, abierto) y otro de los 32 puntos del campo; cada propuesta de esos puntos se
            elige y se afina con las rayas blancas que se ven, y pasa de píxeles a metros (el movimiento de la cámara entre medias
            sale del flujo óptico). Se sigue a cada uno en metros, el equipo sale del color de la camiseta y quién es quién del GPS
            de los nuestros o de las acciones de Opta. Velocidad, metros y sprints: los de los nuestros con GPS, de su GPS; los
            demás, del vídeo suavizado 1 s (aproximados). Sprint = más de 25,2 km/h al menos 1 s, como en el Condicional.
            {gps
              ? ` Comprobado contra el GPS de ${gps.jugadores} de los nuestros: error mediano ${fmt(gps.mediana, 1)} m (p90 ${fmt(gps.p90, 1)} m).`
              : " Este partido no tiene GPS: la posición es una estimación (en los partidos con GPS el error mediano medido va en la ayuda de la pantalla)."}{" "}
            Translúcido = estimado (hueco corto o fuera de cámara, se desvanece); con «GPS» = de los nuestros que la cámara no
            enseña. Toca un jugador para su ficha; arrastra para orbitar.
          </InfoTip>
        </div>

        <div className={modoVideo === "lado" && video ? "grid min-w-0 gap-2 xl:grid-cols-2" : "min-w-0"}>
          {modoVideo === "lado" && video && <div className="aspect-video min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-black">{video}</div>}
          <div
            className="relative min-w-0"
            onPointerDown={(e) => (pulsado.current = { x: e.clientX, y: e.clientY })}
            onPointerUp={(e) => {
              const a = pulsado.current;
              pulsado.current = null;
              if (a && Math.hypot(e.clientX - a.x, e.clientY - a.y) < 6) eligeEn(e.clientX, e.clientY);
            }}
          >
            <PitchStage
              camera={camera}
              aspect="100 / 68"
              navigable
              entorno={camera.render === "3d" ? <EntornoEstadio campo="estadio" titulo={`${p.local.nombre} - ${p.visitante.nombre}`} escena={marcaAhora?.texto ?? (j?.titulo ?? "")} yaw={pose.yaw} /> : undefined}
              pie={
                <p className="flex min-w-0 flex-wrap items-center gap-x-3 px-4 py-2 text-sm leading-snug text-white/85">
                  <span className="font-mono tabular-nums" style={{ color: "#E9C46A" }}>
                    {fmt(t, 1)} s
                  </span>
                  <span className="min-w-0 truncate">{marcaAhora?.texto ?? "Arranca la jugada"}</span>
                  <span className="ml-auto font-mono text-[12px] tabular-nums text-white/55">{vistosAhora} en cámara</span>
                </p>
              }
            >
              <svg viewBox="0 0 100 68" preserveAspectRatio="xMidYMid meet" className="block h-full w-full select-none" aria-label="La jugada desde el vídeo de la tele">
                <defs>
                  <FigurasDefs prefijo="v3d" />
                </defs>
                <PitchMarkings campo="estadio" />

                {/* Estelas: los últimos 2,5 s de cada uno. */}
                {estelas &&
                  fichas.map((f) => {
                    const e = estela(f.pista.pts, hz, t, 2.5);
                    if (e.length < 3) return null;
                    return (
                      <polyline
                        key={`e${f.pista.k}`}
                        points={e.map((q) => `${q.x.toFixed(2)},${q.y.toFixed(2)}`).join(" ")}
                        fill="none"
                        stroke={colorEq(f.pista.eq)}
                        strokeWidth={f.pista.k === elegido ? 0.55 : 0.32}
                        strokeOpacity={(f.pista.k === elegido ? 0.9 : 0.45) * f.opacidad}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    );
                  })}

                {/* La estela del balón (3 s). */}
                {(() => {
                  const e = estela(v.balon, hz, t, 3);
                  return e.length > 2 ? <polyline points={e.map((q) => `${q.x.toFixed(2)},${q.y.toFixed(2)}`).join(" ")} fill="none" stroke="#FDE68A" strokeWidth={0.4} strokeOpacity={0.7} strokeDasharray="1 0.7" strokeLinecap="round" /> : null;
                })()}

                {/* Las figuras. */}
                {fichas.map((f) => {
                  const eq = f.pista.eq === "arb" ? null : f.pista.eq;
                  const { kit } = equipo(eq);
                  const m = medidasFigura();
                  const sel = f.pista.k === elegido;
                  const rapido = f.vel != null && f.vel >= 19.8;
                  const nombre = apellido(f.pista.nombre);
                  return (
                    <g key={`j${f.pista.k}`} transform={`translate(${f.x.toFixed(2)} ${f.y.toFixed(2)})`} opacity={f.opacidad}>
                      <SueloFigura prefijo="v3d" alto={m.alto} ancho={m.ancho} kit={kit} bando={eq === nuestroId ? "home" : "away"} achatado={Math.min(1, 0.45 * lift)} elegida={sel} />
                      <g transform={`rotate(${spin.toFixed(1)}) scale(1 ${lift.toFixed(3)})`}>
                        <FiguraFija prefijo="v3d" uid={`v${f.pista.k}`} alto={m.alto} ancho={m.ancho} kit={kit} label={f.pista.dorsal || undefined} />
                        {(sel || nombre || f.pista.dorsal) && f.pista.eq !== "arb" && <PlacaJugador kit={kit} dorsal={f.pista.dorsal} nombre={nombre} y={1.15} elegida={sel} />}
                        {(rapido || sel) && f.vel != null && (
                          <text y={-m.alto - 0.8} textAnchor="middle" fontSize={1.45} fontWeight={800} fill={rapido ? "#FDE68A" : "#FFFFFF"} stroke="#0B0F14" strokeWidth={0.32} paintOrder="stroke">
                            {fmt(f.vel, 1)} km/h
                          </text>
                        )}
                        {f.f === "g" && (
                          <text y={-m.alto - 0.8} textAnchor="middle" fontSize={1.2} fontWeight={800} fill="#2BE3A0" stroke="#0B0F14" strokeWidth={0.3} paintOrder="stroke">
                            GPS
                          </text>
                        )}
                      </g>
                    </g>
                  );
                })}

                {/* El balón: sombra en el suelo y el balón a su altura (la del vuelo de Opta cuando el vídeo no lo ve). */}
                {b && (
                  <g transform={`translate(${b.x.toFixed(2)} ${b.y.toFixed(2)})`}>
                    <ellipse rx={0.8 + hBalon * 0.05} ry={0.4} fill="#000" opacity={Math.max(0.15, 0.45 - hBalon * 0.03)} />
                    <g transform={`rotate(${spin.toFixed(1)}) scale(1 ${lift.toFixed(3)})`}>
                      {hBalon > 0.3 && <line x1={0} y1={0} x2={0} y2={-hBalon} stroke="#FDE68A" strokeWidth={0.12} strokeOpacity={0.5} strokeDasharray="0.4 0.4" />}
                      <circle cy={-hBalon - 0.75} r={0.75} fill={b.f === "v" ? "#FFFFFF" : "#FDE68A"} stroke="#0B0F14" strokeWidth={0.2} />
                    </g>
                  </g>
                )}

                <text x={97} y={66.6} textAnchor="end" fontSize={1.7} fontWeight={700} fill={colorEq(doc.ataca)} opacity={0.85}>
                  {equipo(doc.ataca).nombre} →
                </text>
              </svg>
            </PitchStage>

            {/* El vídeo de la tele, en pequeño sobre el 3D. */}
            {modoVideo === "pequeno" && video && (
              <div className="pointer-events-none absolute left-2 top-2 z-10 w-[38%] max-w-[22rem] overflow-hidden rounded-xl border border-white/20 bg-black shadow-2xl sm:left-3 sm:top-3">
                <div className="aspect-video">{video}</div>
                <p className="bg-black/70 px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-white/70">Tele · {fmt(t, 1)} s</p>
              </div>
            )}
          </div>
        </div>

        {/* Línea de tiempo con las acciones de Opta. */}
        <div className="mt-2 min-w-0">
          <div className="relative h-5 min-w-0" aria-hidden>
            {marcas.map((m) => (
              <button
                key={m.i}
                type="button"
                tabIndex={-1}
                onClick={() => salta(m.t)}
                title={`${fmt(m.t, 1)} s · ${m.texto}`}
                className="absolute top-1 h-3 w-1.5 -translate-x-1/2 rounded-full"
                style={{ left: `${(m.t / dur) * 100}%`, background: m.lado === p.nuestro ? "#F8FAFC" : m.lado === "L" ? p.local.color || "#F87171" : p.visitante.color || "#F87171", boxShadow: "0 0 0 1px rgba(0,0,0,.6)" }}
              />
            ))}
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (t >= dur - 0.05) salta(0);
                setSonando((s) => (t >= dur - 0.05 ? true : !s));
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#C8A96B] px-3 py-1.5 text-[12px] font-semibold text-[#0B0F14]"
            >
              {sonando ? <Pause size={13} /> : <Play size={13} />}
              {sonando ? "Parar" : "Reproducir"}
            </button>
            <button type="button" onClick={() => salta(0)} title="Desde el principio" aria-label="Desde el principio" className="rounded-xl border border-white/15 p-1.5 text-white/70 hover:text-white">
              <RotateCcw size={14} />
            </button>
            <input type="range" min={0} max={dur} step={0.05} value={t} onChange={(e) => salta(Number(e.target.value))} aria-label="Momento de la jugada" className="min-w-[8rem] flex-1 accent-[#C8A96B]" />
            <span className="w-14 text-right font-mono text-[12px] tabular-nums text-white/70">{fmt(t, 1)} s</span>
          </div>
          <div className="mt-2 flex min-w-0 flex-wrap items-center gap-2">
            <Segmentos pequeño etiqueta="Velocidad" valor={ritmo} onCambia={setRitmo} opciones={RITMOS.map((r) => ({ k: r, t: `×${r.replace(".", ",")}` }))} />
            <Segmentos pequeño etiqueta="Cámara" valor={camera.render === "2d" ? "top" : camera.mode} onCambia={(m) => camera.setMode(m)} opciones={CAMARAS} />
            {src && (
              <Segmentos
                pequeño
                etiqueta="Vídeo"
                valor={modoVideo}
                onCambia={setModoVideo}
                opciones={[
                  { k: "pequeno", t: "En pequeño" },
                  { k: "lado", t: "Al lado" },
                  { k: "no", t: "Sin vídeo" },
                ]}
              />
            )}
            <Segmentos pequeño etiqueta="Estelas" valor={estelas ? "si" : "no"} onCambia={(x) => setEstelas(x === "si")} opciones={[{ k: "si", t: "Estelas" }, { k: "no", t: "Sin" }]} />
          </div>
        </div>
      </div>

      {/* A la derecha: la ficha del elegido, los más rápidos y las acciones. */}
      <aside className="grid min-w-0 content-start gap-3">
        {pistaElegida ? <FichaJugador pista={pistaElegida} t={t} hz={hz} color={colorEq(pistaElegida.eq)} equipo={equipo(pistaElegida.eq === "arb" ? null : pistaElegida.eq).nombre} campo={doc.campo} onCierra={() => setElegido(null)} /> : (
          <p className="rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-2 text-[12.5px] text-white/70">Toca un jugador en el campo (o en la lista) para su ficha: velocidad, metros y sprints.</p>
        )}
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
          <p className="mb-2 font-mono text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: "#E9C46A" }}>
            Los más rápidos
          </p>
          <ol className="grid gap-1">
            {ranking.map((x) => (
              <li key={x.k}>
                <button type="button" onClick={() => setElegido(x.k)} className="flex w-full min-w-0 items-center gap-2 rounded-lg px-1.5 py-1 text-left text-[12.5px] hover:bg-white/[0.06]" style={{ background: x.k === elegido ? "rgba(233,196,106,0.12)" : undefined }}>
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: colorEq(x.eq), boxShadow: "0 0 0 1px rgba(0,0,0,.5)" }} />
                  <span className="min-w-0 flex-1 truncate text-white/90">{x.nombre || `Sin identificar (${equipo(x.eq).nombre})`}</span>
                  <span className="font-mono tabular-nums text-white/80">{fmt(x.vmax ?? 0, 1)}</span>
                  <span className="relative h-1.5 w-14 overflow-hidden rounded-full bg-white/10">
                    <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.min(100, ((x.vmax ?? 0) / 34) * 100)}%`, background: (x.vmax ?? 0) > 25.2 ? "#E9C46A" : "rgba(255,255,255,.5)" }} />
                  </span>
                </button>
              </li>
            ))}
          </ol>
          <p className="mt-1 text-[11px] text-white/50">km/h máx. en el clip · los nuestros, de su GPS; el rival, del vídeo</p>
        </div>
        {marcas.length > 0 && (
          <ol className="grid max-h-[16rem] min-w-0 content-start gap-1 overflow-y-auto pr-1" aria-label="Acciones de Opta de la jugada">
            {marcas.map((m) => (
              <li key={m.i}>
                <button
                  type="button"
                  onClick={() => salta(m.t)}
                  className="flex w-full min-w-0 items-start gap-2 rounded-lg px-2 py-1 text-left text-[12.5px] leading-snug transition hover:bg-white/[0.06]"
                  style={{ background: marcaAhora?.i === m.i ? "rgba(233,196,106,0.12)" : undefined, borderLeft: `3px solid ${m.lado === p.nuestro ? "#F8FAFC" : m.lado === "L" ? p.local.color : p.visitante.color}` }}
                >
                  <span className="w-10 shrink-0 font-mono tabular-nums text-white/55">{fmt(m.t, 1)}″</span>
                  <span className="min-w-0 flex-1 truncate text-white/90">{m.texto}</span>
                </button>
              </li>
            ))}
          </ol>
        )}
      </aside>
    </div>
  );
}

function FichaJugador({ pista, t, hz, color, equipo, campo, onCierra }: { pista: PistaVision; t: number; hz: number; color: string; equipo: string; campo: { largo: number; ancho: number }; onCierra: () => void }) {
  const ahora = velEn(pista, hz, t);
  const hasta = metrosHasta(pista, hz, t, campo);
  const fuente = pista.fuente === "gps" ? "por su GPS" : pista.fuente === "opta" ? "por sus acciones de Opta" : "sin identificar";
  const celda: CSSProperties = { borderColor: "rgba(255,255,255,0.1)" };
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3">
      <div className="mb-2 flex min-w-0 items-start gap-2">
        <span className="mt-1 h-3 w-3 shrink-0 rounded-full" style={{ background: color, boxShadow: "0 0 0 1px rgba(0,0,0,.6)" }} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-bold">
            {pista.dorsal && <span className="mr-1 font-mono tabular-nums text-white/60">{pista.dorsal}</span>}
            {pista.nombre || "Sin identificar"}
          </p>
          <p className="truncate text-[11.5px] text-white/55">
            {equipo} · {fuente}
            {pista.por ? " · portero" : ""}
          </p>
        </div>
        <button type="button" onClick={onCierra} className="shrink-0 rounded-lg border border-white/15 px-1.5 text-[11px] text-white/60 hover:text-white" aria-label="Cerrar la ficha">
          ✕
        </button>
      </div>
      <div className="grid grid-cols-3 gap-1.5 text-center">
        {[
          { e: "Ahora", v: ahora != null ? `${fmt(ahora, 1)}` : "—", u: "km/h" },
          { e: "Punta", v: pista.vmax != null ? fmt(pista.vmax, 1) : "—", u: "km/h" },
          { e: "Metros", v: pista.metros != null ? `${fmt(hasta)}/${fmt(pista.metros)}` : "—", u: "m" },
        ].map((c) => (
          <div key={c.e} className="rounded-xl border px-1 py-1.5" style={celda}>
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-white/50">{c.e}</p>
            <p className="font-mono text-[15px] font-bold tabular-nums">{c.v}</p>
            <p className="text-[10px] text-white/45">{c.u}</p>
          </div>
        ))}
      </div>
      <p className="mt-2 text-[12px] text-white/75">
        {pista.sprints.length ? `${pista.sprints.length} ${pista.sprints.length === 1 ? "sprint" : "sprints"} (> 25,2 km/h ≥ 1 s)` : "Sin sprint en el clip"}
        {pista.hsr ? ` · ${fmt(pista.hsr)} m a más de 19,8 km/h` : ""}
        {` · ${fmt(pista.visto, 1)} s en cámara`}
        {pista.error != null ? ` · su sitio en el vídeo, a ${fmt(pista.error, 1)} m de su GPS` : ""}
        {pista.cifras === "gps" ? " · cifras de su GPS" : pista.vmax != null ? " · cifras del vídeo (aproximadas)" : ""}
      </p>
    </div>
  );
}
