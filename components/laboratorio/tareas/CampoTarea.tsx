"use client";

/**
 * EL CAMPO DE UNA TAREA (24/12/2026): el dibujo, sin reproductor ni cámara.
 *
 * Usa las piezas de la pizarra táctica —el césped y las líneas
 * (`PitchMarkings`), las figuras de cuerpo entero con su placa
 * (`PlayerFigure`, `SueloFigura`, `PlacaJugador`) y el balón oficial— para
 * que una tarea se vea con el mismo nivel que la pizarra. Lo pinta
 * `VisorTarea` (con cámara 3D y reproductor) y la ficha del PDF (plano).
 *
 * Dos modos:
 * - «animado»: el instante `t` de la fase; lo que no ha pasado se ve tenue,
 *   lo que está pasando se dibuja a la vez que ocurre y lo hecho queda como
 *   estela.
 * - «pizarra»: la fase como en una pizarra de papel, todos donde empiezan y
 *   todas sus flechas.
 *
 * Figuras realistas (26/12/2026): cuerpo de atleta con su equipación, de pie
 * o corriendo. Quien se mueve corre de verdad —zancada, braceo e inclinado
 * hacia donde va—, mirando a su lado de la pantalla aunque la cámara gire. La
 * velocidad sale de comparar el instante con el de 60 ms después.
 */

import { useId, useMemo } from "react";

import { BalonOficial } from "@/components/tactics/BalonOficial";
import PitchMarkings from "@/components/tactics/PitchMarkings";
import PlayerFigure, { FigurasDefs, PlacaJugador, SueloFigura, medioFigura } from "@/components/tactics/PlayerFigure";
import { EQUIPACIONES, medidasFigura, type Equipacion } from "@/lib/tactics/figuras";
import {
  ES_ENVIO,
  KX,
  estadoEn,
  trazo,
  type AccionCalc,
  type ElementoPro,
  type FaseCalc,
  type JugadorPro,
  type PuntoM,
  type TareaPro,
  type TipoAccion,
} from "@/lib/laboratorio/tareas-pro";

/* ------------------------------------------------------------------ */
/*  COLORES Y EQUIPACIONES                                             */
/* ------------------------------------------------------------------ */

const KIT_COMODIN: Equipacion = { camiseta: "#FACC15", vivo: "#0B1220", pantalon: "#1F2937", medias: "#FACC15", bota: "#0B0F14", dorsal: "#0B1220", contorno: "#0B1220", aro: "#FACC15", placa: "#FACC15", placaTexto: "#0B1220" };
const KIT_PORTERO_A: Equipacion = { camiseta: "#10B981", vivo: "#064E3B", pantalon: "#064E3B", medias: "#10B981", bota: "#0B0F14", dorsal: "#04231A", contorno: "#04231A", aro: "#10B981", placa: "#10B981", placaTexto: "#04231A" };
const KIT_PORTERO_B: Equipacion = { camiseta: "#A855F7", vivo: "#3B0764", pantalon: "#3B0764", medias: "#A855F7", bota: "#F8FAFC", dorsal: "#FFFFFF", contorno: "#1E0636", aro: "#A855F7", placa: "#9333EA", placaTexto: "#FFFFFF" };

export function kitDe(j: JugadorPro): Equipacion {
  if (j.portero) return j.equipo === "B" ? KIT_PORTERO_B : KIT_PORTERO_A;
  if (j.equipo === "C") return KIT_COMODIN;
  return EQUIPACIONES[j.equipo === "B" ? "away" : "home"];
}

/** La ficha redonda de cada uno: relleno, borde y número. */
export function fichaDe(j: JugadorPro) {
  if (j.portero) return j.equipo === "B" ? { fill: "#A855F7", stroke: "#1E0636", text: "#FFFFFF" } : { fill: "#10B981", stroke: "#04231A", text: "#04231A" };
  if (j.equipo === "C") return { fill: "#FACC15", stroke: "#0B1220", text: "#0B1220" };
  if (j.equipo === "B") return { fill: "#1E293B", stroke: "#F87171", text: "#FFFFFF" };
  return { fill: "#F8FAFC", stroke: "#0B0F14", text: "#0B0F14" };
}

const COLOR_CARRERA: Record<string, string> = { A: "#FDE68A", B: "#FCA5A5", C: "#FDE047" };

function estiloAccion(tipo: TipoAccion, equipo: string) {
  switch (tipo) {
    case "pase":
      return { color: "#FFFFFF", ancho: 0.38, raya: undefined };
    case "pase-aereo":
    case "centro":
      return { color: "#FFFFFF", ancho: 0.38, raya: "1.1 0.7" };
    case "tiro":
      return { color: "#E9C46A", ancho: 0.6, raya: undefined };
    case "conduccion":
    case "regate":
      return { color: "#34D399", ancho: 0.38, raya: undefined };
    case "presion":
      return { color: "#F87171", ancho: 0.48, raya: "1.3 0.7" };
    default:
      return { color: COLOR_CARRERA[equipo] ?? "#FDE68A", ancho: 0.36, raya: "1.3 0.8" };
  }
}

export const LEYENDA_ACCIONES: { tipo: TipoAccion; texto: string }[] = [
  { tipo: "pase", texto: "Pase" },
  { tipo: "pase-aereo", texto: "Pase aéreo / centro" },
  { tipo: "conduccion", texto: "Conducción" },
  { tipo: "carrera", texto: "Desmarque" },
  { tipo: "presion", texto: "Presión" },
  { tipo: "tiro", texto: "Tiro" },
];

/* ------------------------------------------------------------------ */
/*  ENCUADRE                                                           */
/* ------------------------------------------------------------------ */

export type Encuadre = { x: number; y: number; w: number; h: number; k: number };

/**
 * Lo que se ve: el espacio de la tarea y lo que hay alrededor, con aire. Si
 * ocupa casi todo el campo, el campo entero. `k` escala fichas y trazos para
 * que en un rondo de 20 × 20 no sean gigantes.
 */
export function encuadreDe(t: TareaPro): Encuadre {
  const xs: number[] = [t.espacio.x, t.espacio.x + t.espacio.largo];
  const ys: number[] = [t.espacio.y, t.espacio.y + t.espacio.ancho];
  for (const e of t.elementos) {
    if (e.tipo === "linea") {
      xs.push(e.x1, e.x2);
      ys.push(e.y1, e.y2);
    } else {
      xs.push(e.x);
      ys.push(e.y);
    }
  }
  for (const f of t.fases)
    for (const p of f.posiciones) {
      xs.push(p.x);
      ys.push(p.y);
    }
  const aire = 5;
  let x0 = Math.max(-3, Math.min(...xs) - aire) * KX;
  let x1 = Math.min(108, Math.max(...xs) + aire) * KX;
  let y0 = Math.max(-3, Math.min(...ys) - aire);
  let y1 = Math.min(71, Math.max(...ys) + aire);
  /* Sólo el campo entero si la tarea va de área a área: una de medio campo a todo el ancho se encuadra en su mitad. */
  if (x1 - x0 > 80) return { x: -2, y: -2, w: 104, h: 72, k: 1 };
  /* Ni demasiado alargado ni demasiado alto. */
  let w = x1 - x0;
  let h = y1 - y0;
  if (w / h > 1.9) {
    const falta = w / 1.9 - h;
    y0 -= falta / 2;
    y1 += falta / 2;
  } else if (h / w > 1.05) {
    const falta = h / 1.05 - w;
    x0 -= falta / 2;
    x1 += falta / 2;
  }
  w = x1 - x0;
  h = y1 - y0;
  if (w < 30) {
    const c = (x0 + x1) / 2;
    const f = 30 / w;
    x0 = c - 15;
    w = 30;
    const cy = (y0 + y1) / 2;
    h *= f;
    y0 = cy - h / 2;
  }
  return { x: x0, y: y0, w, h, k: Math.max(0.42, Math.min(1, w / 100)) };
}

/* ------------------------------------------------------------------ */
/*  PIEZAS                                                             */
/* ------------------------------------------------------------------ */

const U = (p: PuntoM) => ({ x: p.x * KX, y: p.y });
const d = (puntos: PuntoM[]) => puntos.map((p, i) => `${i ? "L" : "M"} ${(p.x * KX).toFixed(2)} ${p.y.toFixed(2)}`).join(" ");

/** El zigzag de la conducción sobre un trazo (en metros). */
function zigzag(puntos: PuntoM[], amplitud: number) {
  return puntos.map((p, i) => {
    if (i === 0 || i === puntos.length - 1) return p;
    const a = puntos[i - 1];
    const b = puntos[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l = Math.hypot(dx, dy) || 1;
    const s = (i % 2 ? 1 : -1) * amplitud;
    return { x: p.x - (dy / l) * s, y: p.y + (dx / l) * s };
  });
}

function Porteria({ e, k }: { e: Extract<ElementoPro, { tipo: "porteria" | "miniporteria" }>; k: number }) {
  const grande = e.tipo === "porteria";
  const anchoBoca = grande ? 7.32 : 3;
  const fondo = grande ? 2 : 1;
  const vertical = e.sentido === "+x" || e.sentido === "-x";
  const signo = e.sentido === "+x" || e.sentido === "+y" ? 1 : -1;
  /* La red queda detrás de la línea, hacia donde va el balón al marcar. */
  const a = vertical ? { x: e.x, y: e.y - anchoBoca / 2 } : { x: e.x - anchoBoca / 2, y: e.y };
  const b = vertical ? { x: e.x, y: e.y + anchoBoca / 2 } : { x: e.x + anchoBoca / 2, y: e.y };
  const atras = (p: PuntoM) => (vertical ? { x: p.x + signo * fondo, y: p.y } : { x: p.x, y: p.y + signo * fondo });
  const red = [a, atras(a), atras(b), b];
  return (
    <g style={{ pointerEvents: "none" }}>
      <path d={d(red)} fill="rgba(255,255,255,.16)" stroke="rgba(255,255,255,.55)" strokeWidth={0.18 * k} />
      <path d={d([a, b])} stroke="#FFFFFF" strokeWidth={(grande ? 0.55 : 0.42) * k} strokeLinecap="round" />
    </g>
  );
}

const COLOR_ZONA: Record<string, string> = { oro: "#C8A96B", azul: "#38BDF8", rojo: "#F87171", blanco: "#FFFFFF", verde: "#34D399" };

function Elemento({ e, k }: { e: ElementoPro; k: number }) {
  switch (e.tipo) {
    case "cono": {
      const p = U(e);
      const r = 0.75 * k;
      return <polygon points={`${p.x},${p.y - r} ${p.x + r},${p.y + r * 0.8} ${p.x - r},${p.y + r * 0.8}`} fill={e.color && /^#|^[a-z]+$/i.test(e.color) ? e.color : "#FB923C"} stroke="#0B0F14" strokeWidth={0.12 * k} />;
    }
    case "porteria":
    case "miniporteria":
      return <Porteria e={e} k={k} />;
    case "zona": {
      const p = U(e);
      const color = COLOR_ZONA[e.color ?? "blanco"];
      return (
        <g style={{ pointerEvents: "none" }}>
          <rect x={p.x} y={p.y} width={e.largo * KX} height={e.ancho} fill={color} fillOpacity={0.12} stroke={color} strokeOpacity={0.75} strokeWidth={0.22 * k} strokeDasharray={`${1.2 * k} ${0.8 * k}`} rx={0.4} />
          {e.texto && (
            <text x={p.x + 0.8 * k} y={p.y + 2 * k} fontSize={1.5 * k} fontWeight={700} fill={color} stroke="rgba(0,0,0,.55)" strokeWidth={0.35 * k} paintOrder="stroke">
              {e.texto.toUpperCase()}
            </text>
          )}
        </g>
      );
    }
    case "linea": {
      const a = U({ x: e.x1, y: e.y1 });
      const b = U({ x: e.x2, y: e.y2 });
      return (
        <g style={{ pointerEvents: "none" }}>
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#FBBF24" strokeWidth={0.28 * k} strokeDasharray={`${1 * k} ${0.7 * k}`} />
          {e.texto && (
            <text x={(a.x + b.x) / 2} y={Math.min(a.y, b.y) - 0.8 * k} textAnchor="middle" fontSize={1.4 * k} fontWeight={700} fill="#FDE68A" stroke="rgba(0,0,0,.6)" strokeWidth={0.35 * k} paintOrder="stroke">
              {e.texto}
            </text>
          )}
        </g>
      );
    }
    case "texto": {
      const p = U(e);
      return (
        <text x={p.x} y={p.y} textAnchor="middle" fontSize={1.6 * k} fontWeight={700} fill="#FFFFFF" stroke="rgba(0,0,0,.6)" strokeWidth={0.4 * k} paintOrder="stroke" style={{ pointerEvents: "none" }}>
          {e.texto}
        </text>
      );
    }
  }
}

/* ------------------------------------------------------------------ */
/*  EL CAMPO                                                           */
/* ------------------------------------------------------------------ */

export type CampoTareaProps = {
  tarea: TareaPro;
  calc: FaseCalc[];
  fase: number;
  /** 0-1 dentro de la fase. */
  t: number;
  modo: "animado" | "pizarra";
  figuras?: boolean;
  nombres?: boolean;
  /** Fotos de la plantilla por nombre (minúsculas sin tildes). Las figuras realistas no las usan (26/12/2026). */
  fotos?: Record<string, string>;
  /** Cámara: estirado y giro de las fichas, y orden de pintado. */
  levanta?: number;
  gira?: number;
  profundidad?: (x: number, y: number) => number;
  encuadre: Encuadre;
  className?: string;
};

/** Lo que se mueve cada uno: corre o no, con qué intensidad, zancada y hacia dónde mira en pantalla. */
type Marcha = { carrera?: number; zancada: number; mira: 1 | -1 };

/** Paso de la comparación, en segundos de juego. */
const PASO_MARCHA = 0.06;

export function CampoTarea({ tarea, calc, fase, t, modo, figuras = false, nombres = true, levanta = 1, gira = 0, profundidad, encuadre, className }: CampoTareaProps) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const c = calc[Math.min(fase, calc.length - 1)];
  const k = encuadre.k;
  const instante = useMemo(() => (c ? estadoEn(tarea, c, modo === "pizarra" ? 0 : t) : null), [c, modo, t, tarea]);
  const porId = useMemo(() => new Map(tarea.jugadores.map((j) => [j.id, j])), [tarea.jugadores]);

  /*
  | La marcha de cada uno: dónde estará 60 ms después dice si corre, a qué
  | velocidad y hacia qué lado de la pantalla (deshaciendo el giro de la
  | cámara). La zancada avanza con el tiempo de juego y se redondea a 16
  | posturas para que la figura memorizada no se redibuje por nada.
  */
  const marcha = useMemo(() => {
    const m: Record<string, Marcha> = {};
    if (!figuras || !c || !instante) return m;
    const dur = Math.max(1, c.fase.duracion || 5);
    const sig = modo === "animado" && t < 1 ? estadoEn(tarea, c, Math.min(1, t + PASO_MARCHA / dur)) : null;
    const cos = Math.cos((-gira * Math.PI) / 180);
    const sin = Math.sin((-gira * Math.PI) / 180);
    const segundos = t * dur;
    for (const j of tarea.jugadores) {
      const a = instante.pos[j.id];
      const b = sig?.pos[j.id];
      const porDefecto: 1 | -1 = j.equipo === "B" ? -1 : 1;
      if (!a || !b) {
        m[j.id] = { zancada: 0, mira: porDefecto };
        continue;
      }
      const dx = (b.x - a.x) * KX;
      const dy = b.y - a.y;
      const v = Math.hypot(b.x - a.x, dy) / PASO_MARCHA;
      if (v < 1.1) {
        m[j.id] = { zancada: 0, mira: porDefecto };
        continue;
      }
      const intensidad = Math.round(Math.min(1, Math.max(0.3, (v - 1.1) / 5)) * 10) / 10;
      const enPantalla = dx * cos - dy * sin;
      const cadencia = 1.15 + 0.55 * intensidad;
      /* Cada dorsal con su desfase: que no corran todos a la vez con la misma pierna. */
      const desfase = (Number(j.dorsal) || 0) * 0.13;
      const zancada = (Math.floor((segundos * cadencia + desfase) * 16) % 16) / 16;
      m[j.id] = { carrera: intensidad, zancada, mira: Math.abs(enPantalla) < 0.02 ? porDefecto : enPantalla > 0 ? 1 : -1 };
    }
    return m;
  }, [c, figuras, gira, instante, modo, t, tarea]);

  /* Juego de rectas: dentro de la fase, el tiempo de juego (tras recolocar). */
  const tj = !c ? 0 : modo === "pizarra" ? 0 : c.recoloca ? Math.max(0, (t - 0.15) / 0.85) : t;

  const orden = useMemo(() => {
    if (!instante) return [];
    const lista = [...tarea.jugadores];
    if (profundidad) lista.sort((a, b) => profundidad(instante.pos[a.id]?.x ?? 0, instante.pos[a.id]?.y ?? 0) - profundidad(instante.pos[b.id]?.x ?? 0, instante.pos[b.id]?.y ?? 0));
    return lista;
  }, [instante, profundidad, tarea.jugadores]);

  if (!c || !instante) return null;

  const marcador = (color: string) => `${uid}-m-${color.replace("#", "")}`;
  const coloresMarca = ["#FFFFFF", "#E9C46A", "#34D399", "#F87171", "#FDE68A", "#FCA5A5", "#FDE047"];

  /** Una acción en el instante: tenue si no ha empezado, a medias si está pasando, entera si ya pasó. */
  const trazoDe = (a: AccionCalc) => {
    const j = porId.get(a.jugador);
    const estilo = estiloAccion(a.tipo, j?.equipo ?? "A");
    let u = 1;
    let opacidad = 0.95;
    let resto = false;
    if (modo === "animado") {
      if (tj <= a.inicio) {
        u = 1;
        opacidad = 0.26;
      } else if (tj < a.fin) {
        const lineal = (tj - a.inicio) / (a.fin - a.inicio);
        u = ES_ENVIO(a.tipo) ? 1 - Math.pow(1 - lineal, 1.6) : lineal < 0.5 ? 2 * lineal * lineal : 1 - Math.pow(-2 * lineal + 2, 2) / 2;
        resto = true;
      } else opacidad = 0.62;
    }
    const conduce = a.tipo === "conduccion" || a.tipo === "regate";
    const puntos = trazo(a.g, u, conduce ? 22 : 16);
    const dibujo = conduce ? zigzag(puntos, 0.45) : puntos;
    const flecha = !(modo === "animado" && resto);
    return (
      <g key={`a-${a.indice}`} style={{ pointerEvents: "none" }}>
        {resto && <path d={d(trazo(a.g, 1, 16))} fill="none" stroke={estilo.color} strokeOpacity={0.22} strokeWidth={estilo.ancho * k} strokeDasharray={estilo.raya ? estilo.raya.split(" ").map((n) => Number(n) * k).join(" ") : undefined} strokeLinecap="round" />}
        <path
          d={d(dibujo)}
          fill="none"
          stroke={estilo.color}
          strokeOpacity={opacidad}
          strokeWidth={estilo.ancho * k}
          strokeDasharray={estilo.raya ? estilo.raya.split(" ").map((n) => Number(n) * k).join(" ") : undefined}
          strokeLinecap="round"
          strokeLinejoin="round"
          markerEnd={flecha ? `url(#${marcador(estilo.color)})` : undefined}
        />
      </g>
    );
  };

  const { x, y, w, h } = encuadre;
  const esp = U({ x: tarea.espacio.x, y: tarea.espacio.y });
  const espW = tarea.espacio.largo * KX;
  const espH = tarea.espacio.ancho;
  const balon = instante.balon;
  const elevar = balon.h;

  return (
    <svg viewBox={`${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)}`} preserveAspectRatio="xMidYMid meet" className={className ?? "block h-full w-full select-none"} role="img" aria-label={`${tarea.titulo} · ${c.fase.nombre}`}>
      <defs>
        {coloresMarca.map((color) => (
          <marker key={color} id={marcador(color)} viewBox="0 0 10 10" refX="7.5" refY="5" markerWidth="4.2" markerHeight="4.2" orient="auto-start-reverse">
            <path d="M 0 0 L 10 5 L 0 10 z" fill={color} />
          </marker>
        ))}
        {figuras && <FigurasDefs prefijo={uid} />}
      </defs>

      {/* El campo entero y, fuera del espacio de la tarea, un velo: se ve dónde se juega. */}
      <rect x={-6} y={-6} width={112} height={80} fill="#123A25" />
      <PitchMarkings />
      <path d={`M -6 -6 H 106 V 74 H -6 Z M ${esp.x} ${esp.y} V ${esp.y + espH} H ${esp.x + espW} V ${esp.y} Z`} fill="rgba(4,10,8,.42)" fillRule="evenodd" style={{ pointerEvents: "none" }} />
      <rect x={esp.x} y={esp.y} width={espW} height={espH} fill="none" stroke="#FFFFFF" strokeOpacity={0.9} strokeWidth={0.32 * k} rx={0.3} />
      <text x={esp.x + espW - 0.6 * k} y={esp.y + espH - 0.8 * k} textAnchor="end" fontSize={1.35 * k} fontWeight={700} fill="rgba(255,255,255,.75)" stroke="rgba(0,0,0,.5)" strokeWidth={0.3 * k} paintOrder="stroke" style={{ pointerEvents: "none" }}>
        {tarea.espacio.largo} × {tarea.espacio.ancho} m
      </text>

      {tarea.elementos.map((e, i) => (
        <Elemento key={`e-${i}`} e={e} k={k} />
      ))}

      {/* Lo que pasa en la fase. */}
      <g>{c.acciones.map(trazoDe)}</g>

      {/* Sombra del balón (va por el suelo aunque el balón vuele). */}
      <ellipse cx={balon.x * KX} cy={balon.y} rx={(0.75 + elevar * 0.06) * k} ry={(0.38 + elevar * 0.03) * k} fill="rgba(0,0,0,.35)" style={{ pointerEvents: "none" }} />

      {/* Jugadores. */}
      <g>
        {orden.map((j) => {
          const p = instante.pos[j.id];
          if (!p) return null;
          const P = U(p);
          const kit = kitDe(j);
          const ficha = fichaDe(j);
          const conBalon = instante.poseedor === j.id;
          const nombre = nombres ? (j.nombre ?? "").split(/\s+/).slice(-1)[0] : "";
          const medidas = figuras ? medidasFigura(undefined, undefined) : null;
          const medio = medidas ? medioFigura(medidas.alto, medidas.ancho) : 2.4;
          const anclaY = figuras ? 0 : 2.4 * 0.55;
          return (
            <g key={j.id} transform={`translate(${P.x.toFixed(2)} ${P.y.toFixed(2)}) scale(${k.toFixed(3)})`} style={{ pointerEvents: "none" }}>
              <title>{[j.dorsal, j.nombre, j.rol].filter(Boolean).join(" · ")}</title>
              {medidas ? (
                <SueloFigura prefijo={uid} alto={medidas.alto} ancho={medidas.ancho} kit={kit} bando={j.equipo === "B" ? "away" : "home"} achatado={Math.min(1, 0.45 * levanta)} elegida={conBalon} fino />
              ) : (
                <>
                  <ellipse cx={0} cy={anclaY} rx={medio * 0.95} ry={medio * 0.42} fill="rgba(0,0,0,.38)" />
                  {conBalon && <ellipse cx={0} cy={anclaY} rx={medio + 0.8} ry={medio + 0.8} fill="rgba(200,169,107,.16)" stroke="#E9C46A" strokeWidth={0.35} />}
                </>
              )}
              <g transform={`rotate(${gira.toFixed(2)}) translate(0 ${anclaY}) scale(1 ${levanta.toFixed(3)}) translate(0 ${-anclaY})`}>
                {medidas ? (
                  <>
                    <PlayerFigure
                      variante="realista"
                      prefijo={uid}
                      uid={`${uid}-${j.id}`}
                      semilla={j.nombre || `${j.equipo}-${j.dorsal}`}
                      alto={medidas.alto}
                      ancho={medidas.ancho}
                      kit={kit}
                      label={j.dorsal}
                      portero={j.portero}
                      carrera={marcha[j.id]?.carrera}
                      zancada={marcha[j.id]?.zancada}
                      mira={marcha[j.id]?.mira}
                    />
                    <PlacaJugador kit={kit} dorsal={j.dorsal} nombre={nombre} y={1.15} elegida={conBalon} />
                  </>
                ) : (
                  <>
                    <circle r={2.4} fill={ficha.fill} stroke={ficha.stroke} strokeWidth={j.equipo === "B" ? 0.5 : 0.3} />
                    <text y={0.85} textAnchor="middle" fontSize={j.dorsal.length > 2 ? 1.8 : 2.4} fontWeight={700} fill={ficha.text}>
                      {j.dorsal}
                    </text>
                    {nombre && (
                      <text y={4.5} textAnchor="middle" fontSize={1.7} fontWeight={600} fill="rgba(255,255,255,.95)" stroke="rgba(0,0,0,.6)" strokeWidth={0.45} paintOrder="stroke">
                        {nombre}
                      </text>
                    )}
                  </>
                )}
              </g>
            </g>
          );
        })}
      </g>

      {/* El balón, levantado si va por el aire. */}
      <g transform={`translate(${(balon.x * KX).toFixed(2)} ${(balon.y - elevar * 0.9).toFixed(2)}) scale(${(k * (1 + elevar * 0.05)).toFixed(3)})`} style={{ pointerEvents: "none" }}>
        <g transform={`rotate(${gira.toFixed(2)}) scale(1 ${levanta.toFixed(3)})`}>
          <BalonOficial r={1.15} uid={`${uid}-balon`} />
        </g>
      </g>
    </svg>
  );
}
