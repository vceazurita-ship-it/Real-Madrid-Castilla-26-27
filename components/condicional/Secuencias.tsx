"use client";

/*
| JUGADAS (03/12/2026). Petición del analista: «todo lo condicional en varios
| campogramas para ver todas las secuencias o faseadas, cada una con enlace a
| Opta para ver su vídeo; muy visual, moderno, impactante y usable».
|
| Definido con los expertos (fútbol, datos y comunicación):
|   · Secuencia = un tramo seguido de balón en juego con la misma fase. Lo corta
|     el motor (scripts/condicional/gps-partido.mjs, apartado 9) y lo guarda en
|     condicional:secuencias:<partido>; aquí sólo se pinta.
|   · Tres campogramas: la jugada viva (los nuestros animados con estela, el
|     bloque como polígono y el balón de Opta), todas las carreras rápidas de
|     las jugadas elegidas y el camino del bloque (de dónde sale y adónde va).
|   · Arriba, las fases con su número; una línea del partido con una marca por
|     jugada (alto = carga); una galería de miniaturas para no perderse.
|   · Del rival no hay GPS: no se pinta ni se adivina. Sólo el balón.
|   · Cada jugada, su vídeo de Opta (VideoOpta, 2 s antes del arranque).
*/

import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Clapperboard, Pause, Play, Route, Shapes } from "lucide-react";

import { EstadoVacio, EsqueletoPantalla } from "@/components/ui/estados";
import { Notice, Panel, Segmented } from "@/components/abp/ui";
import { VideoOpta } from "@/components/opta/VideoOpta";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { MEJOR, ORO, PEOR } from "@/components/data/graficas";
import Link from "next/link";
import { hrefJugador } from "@/components/individual/EnlacesJugador";
import { basePerdidas, hrefPlanRival, useEstrecho, useParametro } from "@/components/condicional/utiles";
import { enlaceConPartido } from "@/lib/post-partido";
import { DOC_INDICE_CONDICIONAL, fmt, nombresCortos, type FilaIndice, type IndiceCondicional, type PartidoCondicional } from "@/lib/condicional";
import { maxJugador, otrosConResumen, refEquipo, textoRefEquipo } from "@/lib/condicional-referencia";
import type { ResumenComparativa } from "@/lib/condicional-partidos";
import { LlevarAlMicrociclo } from "@/components/microciclo/LlevarAlMicrociclo";

import { useTextosEntrenar } from "@/components/ui/textos-analisis";
type Fase = "ataqueOrg" | "transOf" | "abpOf" | "defensaOrg" | "transDef" | "abpDef";
type Bloque = { altura: number; longitud: number; anchura: number } | null;
type Secuencia = {
  i: number;
  fase: Fase;
  parte: number;
  minuto: number;
  seg: number;
  video: number;
  videoExacto?: boolean;
  dudosa?: boolean;
  dura: number;
  desenlace: string;
  equipo: { mMin: number; hsr: number; hmld: number; hmldMin: number; sprints: number; masExigido: string | null };
  bloque: [Bloque, Bloque];
  pos: Record<string, string>;
  carga: Record<string, [number, number, number, number, number]>;
  carreras: [string, number, number, number, number, number, number, number?][];
  balon: [number, number, number, string, number, string][];
};
type DocSecuencias = {
  partido: string;
  campo: { largo: number; ancho: number };
  hz: number;
  jugadores: Record<string, { id: string; nombre: string; dorsal: number | string | null; puesto: string | null }>;
  secuencias: Secuencia[];
};

const FASES: Fase[] = ["ataqueOrg", "transOf", "abpOf", "defensaOrg", "transDef", "abpDef"];
const COLOR: Record<Fase, string> = { ataqueOrg: "#4F8FE8", transOf: MEJOR, abpOf: "#8E7CF0", defensaOrg: PEOR, transDef: "#E5484D", abpDef: "#C46BD0" };
const NOMBRE: Record<Fase, string> = {
  ataqueOrg: "Ataque organizado",
  transOf: "Tras robar",
  abpOf: "ABP a favor",
  defensaOrg: "Defensa organizada",
  transDef: "Tras perder",
  abpDef: "ABP en contra",
};
/* Qué entrenamos con cada fase (03/12/2026, jueces: «las jugadas dan el dato pero no dicen qué se entrena»). */
const ENTRENAMOS: Record<Fase, string> = {
  ataqueOrg: "circulación con desmarque de ruptura a la señal, 3′ a la carga de la jugada más exigente.",
  transOf: "salida tras robo con finalización en 8 s, con un apoyo y una ruptura acompañando.",
  abpOf: "repasar en el microciclo de ABP las acciones a favor que acabaron sin remate.",
  defensaOrg: "bloque y basculación en 3′ a la carga de la defensa organizada, con salida a presionar a la señal.",
  transDef: "rondo de transición con la regla de los 5 s tras perder: dos al balón y el resto cerrando por dentro.",
  abpDef: "repasar en el microciclo de ABP las acciones en contra que acabaron en remate.",
};
const DESENLACE: Record<string, { t: string; c: string; bueno?: boolean; malo?: boolean }> = {
  gol: { t: "Gol", c: ORO, bueno: true },
  remate: { t: "Remate", c: MEJOR, bueno: true },
  area: { t: "Llega al área", c: MEJOR, bueno: true },
  ultimoTercio: { t: "Último tercio", c: "#7FB3F0" },
  perdida: { t: "Pérdida", c: PEOR, malo: true },
  golContra: { t: "Gol en contra", c: "#E5484D", malo: true },
  remateContra: { t: "Remate en contra", c: "#E5484D", malo: true },
  areaContra: { t: "Llegan al área", c: PEOR, malo: true },
  robo: { t: "Robo", c: MEJOR, bueno: true },
  parado: { t: "Juego detenido", c: "#8A94A6" },
  sigue: { t: "Sigue la jugada", c: "#8A94A6" },
};
const PESO_MALO: Record<string, number> = { golContra: 0, remateContra: 1, areaContra: 2, perdida: 3 };
const TIPO_ES: Record<string, string> = { Pass: "pase", TakeOn: "regate", Goal: "gol", AttemptSaved: "remate parado", Miss: "remate fuera", Post: "al palo", Tackle: "entrada", Interception: "intercepción", BallRecovery: "recuperación", Clearance: "despeje", Foul: "falta", Aerial: "duelo aéreo", Dispossessed: "le roban", BallTouch: "toque", Corner: "córner", Save: "parada" };

/* ---------------------------------- datos ---------------------------------- */

const ALFA = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
const IDX = new Map([...ALFA].map((c, i) => [c, i]));
/* 3 letras por punto (el motor lo explica en «codigo»): x, y en campo de Opta (0-100, atacando a la derecha). */
function decodifica(txt: string): ([number, number] | null)[] {
  const out: ([number, number] | null)[] = [];
  for (let k = 0; k + 3 <= txt.length; k += 3) {
    if (txt[k] === "~") {
      out.push(null);
      continue;
    }
    const n = (IDX.get(txt[k]) ?? 0) * 4096 + (IDX.get(txt[k + 1]) ?? 0) * 64 + (IDX.get(txt[k + 2]) ?? 0);
    out.push([Math.floor(n / 500) / 4 - 10, (n % 500) / 4 - 10]);
  }
  return out;
}

/* El campo en pantalla: 105 × 68 a 10 px por metro; arriba, la banda izquierda (atacamos a la derecha). */
export const W = 1050;
export const H = 680;
const ajusta = (v: number) => Math.max(-1.5, Math.min(101.5, v));
export const sx = (x: number) => (ajusta(x) / 100) * W;
export const sy = (y: number) => H - (ajusta(y) / 100) * H;

function envolvente(ps: [number, number][]) {
  if (ps.length < 3) return ps;
  const p = [...ps].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cruz = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const abajo: [number, number][] = [];
  for (const q of p) {
    while (abajo.length >= 2 && cruz(abajo[abajo.length - 2], abajo[abajo.length - 1], q) <= 0) abajo.pop();
    abajo.push(q);
  }
  const arriba: [number, number][] = [];
  for (const q of [...p].reverse()) {
    while (arriba.length >= 2 && cruz(arriba[arriba.length - 2], arriba[arriba.length - 1], q) <= 0) arriba.pop();
    arriba.push(q);
  }
  return [...abajo.slice(0, -1), ...arriba.slice(0, -1)];
}

const enMinuto = (s: Secuencia) => `${s.minuto + 1}′`;
/* «sigue» = acaba porque la jugada pasa a otra fase con el mismo dueño (p. ej. tras perder → defensa organizada). */
const textoFin = (s: Secuencia) => (s.desenlace === "sigue" ? (["ataqueOrg", "transOf", "abpOf"].includes(s.fase) ? "Seguimos con balón" : "Seguimos sin balón") : (DESENLACE[s.desenlace]?.t ?? s.desenlace));
const malo = (s: Secuencia) => Boolean(DESENLACE[s.desenlace]?.malo);

/* --------------------------------- el campo -------------------------------- */

/** Alto de la caja girada: 16:9 sobre el ancho del campo (H + 40) → ~38 m desde la línea de gol. */
const ALTO_TERCIO = ((H + 40) * 9) / 16;

/** Para dibujar a medio campo girado (`mitad` de Cesped): de (x, y) de Opta a la lámina, con la portería arriba. */
export function aMedioCampo(mitad: "derecha" | "izquierda" | undefined | null) {
  return (x: number, y: number): [number, number] => {
    const ux = sx(x);
    const uy = sy(y);
    return mitad === "derecha" ? [uy, W - ux] : mitad === "izquierda" ? [H - uy, ux] : [ux, uy];
  };
}

/** `mitad` (balón parado, 16/12/2026): el último tercio de esa mitad, girado en horizontal con
    la portería arriba, a todo lo ancho y en 16:9 como el vídeo de al lado (mismo alto). Los
    hijos ya llegan en esas coordenadas (aMedioCampo); lo que queda más lejos no se ve. */
export function Cesped({ children, etiqueta, compacto = false, mitad, altoMax }: { children: ReactNode; etiqueta: string; compacto?: boolean; mitad?: "derecha" | "izquierda"; altoMax?: string }) {
  const linea = { stroke: mitad ? "rgba(255,255,255,0.4)" : "rgba(255,255,255,0.28)", strokeWidth: compacto ? 4 : mitad ? 2.5 : 2, fill: "none" };
  const giro = mitad === "derecha" ? `matrix(0 -1 1 0 0 ${W})` : mitad === "izquierda" ? `matrix(0 1 -1 0 ${H} 0)` : undefined;
  /* Punto de penalti y la media luna (fuera del área), en las dos porterías. */
  const dyArco = Math.sqrt(91.5 * 91.5 - 55 * 55);
  return (
    <svg
      viewBox={mitad ? `-20 -20 ${H + 40} ${ALTO_TERCIO}` : `-20 -20 ${W + 40} ${H + 40}`}
      className={mitad ? "mx-auto block w-full" : "block w-full"}
      /* Girado, en 16:9 (como el vídeo) y sin pasar de `altoMax` de alto (el ancho se ajusta). */
      style={mitad ? { aspectRatio: "16 / 9", maxWidth: altoMax ? `calc(${altoMax} * 16 / 9)` : "100%" } : altoMax ? { maxHeight: altoMax } : undefined}
      role="img"
      aria-label={etiqueta}
    >
      <defs>
        <linearGradient id="cesped-sec" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#0E3B2A" />
          <stop offset="1" stopColor="#0A2C20" />
        </linearGradient>
      </defs>
      <g transform={giro}>
        <rect x={-20} y={-20} width={W + 40} height={H + 40} rx={18} fill="#08241A" />
        <rect x={0} y={0} width={W} height={H} fill="url(#cesped-sec)" />
        {!compacto && Array.from({ length: 10 }, (_, i) => (i % 2 ? <rect key={i} x={(i * W) / 10} y={0} width={W / 10} height={H} fill="rgba(255,255,255,0.025)" /> : null))}
        <rect x={0} y={0} width={W} height={H} {...linea} />
        <line x1={W / 2} x2={W / 2} y1={0} y2={H} {...linea} />
        <circle cx={W / 2} cy={H / 2} r={91.5} {...linea} />
        <rect x={0} y={H / 2 - 201.6} width={165} height={403.2} {...linea} />
        <rect x={W - 165} y={H / 2 - 201.6} width={165} height={403.2} {...linea} />
        <rect x={0} y={H / 2 - 91.6} width={55} height={183.2} {...linea} />
        <rect x={W - 55} y={H / 2 - 91.6} width={55} height={183.2} {...linea} />
        {mitad && (
          <>
            <circle cx={110} cy={H / 2} r={4} fill="rgba(255,255,255,0.5)" />
            <circle cx={W - 110} cy={H / 2} r={4} fill="rgba(255,255,255,0.5)" />
            <path d={`M165,${H / 2 - dyArco} A91.5,91.5 0 0 1 165,${H / 2 + dyArco}`} {...linea} />
            <path d={`M${W - 165},${H / 2 - dyArco} A91.5,91.5 0 0 0 ${W - 165},${H / 2 + dyArco}`} {...linea} />
            {/* La portería, fuera de la línea. */}
            <rect x={-12} y={H / 2 - 36.6} width={12} height={73.2} fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.6)" strokeWidth={2} />
            <rect x={W} y={H / 2 - 36.6} width={12} height={73.2} fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.6)" strokeWidth={2} />
          </>
        )}
      </g>
      {!compacto && !mitad && (
        <text x={W - 10} y={-6} fontSize={14} textAnchor="end" fill="rgba(255,255,255,0.45)">
          atacamos →
        </text>
      )}
      {mitad && (
        <>
          {/* La raya del último tercio (35 m) y el campo que sigue, fundido hacia abajo. */}
          <line x1={0} x2={H} y1={W / 3} y2={W / 3} stroke="rgba(255,255,255,0.35)" strokeWidth={2} strokeDasharray="12 10" />
          <text x={-12} y={W / 3 - 8} fontSize={11} fontWeight={700} fill="rgba(255,255,255,0.32)" letterSpacing={2} pointerEvents="none">
            ÚLTIMO TERCIO
          </text>
          <defs>
            <linearGradient id="cesped-funde" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#05080B" stopOpacity={0} />
              <stop offset="1" stopColor="#05080B" stopOpacity={0.85} />
            </linearGradient>
          </defs>
          <rect x={-20} y={ALTO_TERCIO - 20 - 46} width={H + 40} height={46} fill="url(#cesped-funde)" pointerEvents="none" />
        </>
      )}
      {children}
    </svg>
  );
}

const flecha = (x1: number, y1: number, x2: number, y2: number, ancho: number) => {
  const a = Math.atan2(y2 - y1, x2 - x1);
  const l = Math.max(10, ancho * 3.2);
  return `M${x2},${y2} L${x2 - l * Math.cos(a - 0.45)},${y2 - l * Math.sin(a - 0.45)} L${x2 - l * Math.cos(a + 0.45)},${y2 - l * Math.sin(a + 0.45)} Z`;
};

/* La jugada viva: los nuestros con su estela, el bloque y el balón, al segundo t. */
function JugadaViva({ s, doc, t, nombres }: { s: Secuencia; doc: DocSecuencias; t: number; nombres: Record<string, string> }) {
  /* 04/12/2026 (expertos: «a menos de 400 px los dorsales quedan a 6 px»): en pantalla estrecha, círculo y número ×2,2 (≥ 11 px). */
  const estrecho = useEstrecho(640);
  const k = estrecho ? 2.2 : 1;
  const trazas = useMemo(() => Object.entries(s.pos).map(([id, txt]) => ({ id, ps: decodifica(txt) })), [s]);
  const f = t * doc.hz;
  const i0 = Math.floor(f);
  const r = f - i0;
  const enT = (ps: ([number, number] | null)[]) => {
    const a = ps[Math.min(i0, ps.length - 1)];
    const b = ps[Math.min(i0 + 1, ps.length - 1)];
    if (!a) return b;
    if (!b) return a;
    return [a[0] + (b[0] - a[0]) * r, a[1] + (b[1] - a[1]) * r] as [number, number];
  };
  const kmh = (ps: ([number, number] | null)[]) => {
    const a = ps[Math.max(0, i0 - 1)];
    const b = ps[Math.min(i0 + 1, ps.length - 1)];
    if (!a || !b) return 0;
    const dx = ((b[0] - a[0]) / 100) * doc.campo.largo;
    const dy = ((b[1] - a[1]) / 100) * doc.campo.ancho;
    const dt = (Math.min(i0 + 1, ps.length - 1) - Math.max(0, i0 - 1)) / doc.hz || 1;
    return (Math.hypot(dx, dy) / dt) * 3.6;
  };
  const ahora = trazas.map(({ id, ps }) => ({ id, p: enT(ps), v: kmh(ps), ps })).filter((x): x is { id: string; p: [number, number]; v: number; ps: ([number, number] | null)[] } => Boolean(x.p));
  const campo = ahora.filter((x) => doc.jugadores[x.id]?.puesto !== "Goalkeeper").map((x) => x.p);
  const casco = envolvente(campo);
  /* El balón: los eventos de Opta hasta t, y entre dos eventos, en línea recta. */
  const hechos = s.balon.filter((b) => b[0] <= t);
  const sig = s.balon.find((b) => b[0] > t);
  const ult = hechos[hechos.length - 1];
  const balonAhora: [number, number] | null = ult && sig ? [ult[1] + ((sig[1] - ult[1]) * (t - ult[0])) / Math.max(0.1, sig[0] - ult[0]), ult[2] + ((sig[2] - ult[2]) * (t - ult[0])) / Math.max(0.1, sig[0] - ult[0])] : ult ? [ult[1], ult[2]] : null;
  const color = COLOR[s.fase];
  return (
    <Cesped etiqueta={`Jugada del ${enMinuto(s)}: ${NOMBRE[s.fase]}`}>
      {casco.length >= 3 && <polygon points={casco.map(([x, y]) => `${sx(x)},${sy(y)}`).join(" ")} fill={color} fillOpacity={0.13} stroke={color} strokeOpacity={0.7} strokeWidth={2} strokeDasharray="8 6" />}
      {/* Carreras rápidas ya empezadas, tenues. */}
      {s.carreras
        .filter((c) => c[6] <= t)
        .map((c, k) => {
          const sprint = c[7] != null ? c[7] === 1 : c[5] > 25.2;
          const ancho = sprint ? 4 : 2.5;
          const col = sprint ? "#FF6B6B" : ORO;
          return (
            <g key={k} opacity={0.55}>
              <line x1={sx(c[1])} y1={sy(c[2])} x2={sx(c[3])} y2={sy(c[4])} stroke={col} strokeWidth={ancho} strokeLinecap="round" />
              <path d={flecha(sx(c[1]), sy(c[2]), sx(c[3]), sy(c[4]), ancho)} fill={col} />
            </g>
          );
        })}
      {/* Estelas de 4 s. */}
      {ahora.map(({ id, ps }) => {
        const desde = Math.max(0, i0 - 4 * doc.hz);
        const tramo = ps.slice(desde, i0 + 1).filter((q): q is [number, number] => Boolean(q));
        return tramo.length > 1 ? <polyline key={`e${id}`} points={tramo.map(([x, y]) => `${sx(x)},${sy(y)}`).join(" ")} fill="none" stroke="#fff" strokeOpacity={0.28} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" /> : null;
      })}
      {/* El balón de Opta. */}
      {hechos.length > 1 && <polyline points={hechos.map((b) => `${sx(b[1])},${sy(b[2])}`).join(" ")} fill="none" stroke="#fff" strokeWidth={2} strokeDasharray="4 6" opacity={0.8} />}
      {hechos.map((b, k) => (
        <circle key={`b${k}`} cx={sx(b[1])} cy={sy(b[2])} r={5} fill={b[4] === 1 ? "#fff" : "#E5484D"} opacity={0.75}>
          <title>{`${fmt(b[0], 1)} s · ${TIPO_ES[b[3]] ?? b[3]}${b[4] === 1 && b[5] ? ` de ${nombres[b[5]] ?? ""}` : " del rival"}`}</title>
        </circle>
      ))}
      {/* Los nuestros: dorsal, color por velocidad. */}
      {ahora.map(({ id, p, v }) => {
        const j = doc.jugadores[id];
        const fill = v > 25.2 ? "#FF6B6B" : v > 19.8 ? ORO : "#F4F6FA";
        return (
          <g key={id} transform={`translate(${sx(p[0])},${sy(p[1])})`}>
            <title>{`${j?.nombre ?? id} · ${fmt(v)} km/h`}</title>
            {v > 19.8 && <circle r={24 * k} fill={fill} opacity={0.22} />}
            <circle r={17 * k} fill={j?.puesto === "Goalkeeper" ? "#36C2B4" : fill} stroke="#0B0F14" strokeWidth={2.5 * k} />
            <text y={6 * k} fontSize={16 * k} fontWeight={800} textAnchor="middle" fill="#0B0F14">
              {j?.dorsal ?? ""}
            </text>
            <text y={34} fontSize={13} textAnchor="middle" fill="rgba(255,255,255,0.8)" className="max-sm:hidden" style={{ paintOrder: "stroke", stroke: "#08241A", strokeWidth: 3 }}>
              {nombres[id]}
            </text>
          </g>
        );
      })}
      {balonAhora && (
        <g transform={`translate(${sx(balonAhora[0])},${sy(balonAhora[1])})`}>
          <circle r={11} fill="none" stroke="#fff" strokeWidth={2} opacity={0.6} />
          <circle r={6.5} fill="#fff" />
        </g>
      )}
    </Cesped>
  );
}

/* Todas las carreras rápidas (HSR y sprint) de las jugadas elegidas, de un vistazo. */
function MapaCarreras({ lista, sel, elige, jugador }: { lista: Secuencia[]; sel: number | null; elige: (i: number) => void; jugador: string }) {
  const todas = lista.flatMap((s) => s.carreras.filter((c) => !jugador || c[0] === jugador).map((c) => ({ s, c })));
  return (
    <Cesped etiqueta="Todas las carreras rápidas de las jugadas elegidas">
      {todas.map(({ s, c }, k) => {
        const ancho = (c[7] != null ? c[7] === 1 : c[5] > 25.2) ? 4.5 : 2.5;
        const activa = s.i === sel;
        return (
          <g key={k} opacity={activa ? 1 : 0.6} className="cursor-pointer" onClick={() => elige(s.i)}>
            <title>{`${enMinuto(s)} · ${NOMBRE[s.fase]} · ${fmt(c[5], 1)} km/h`}</title>
            <line x1={sx(c[1])} y1={sy(c[2])} x2={sx(c[3])} y2={sy(c[4])} stroke={COLOR[s.fase]} strokeWidth={activa ? ancho + 2 : ancho} strokeLinecap="round" />
            <path d={flecha(sx(c[1]), sy(c[2]), sx(c[3]), sy(c[4]), ancho)} fill={COLOR[s.fase]} />
            <circle cx={sx(c[1])} cy={sy(c[2])} r={4} fill={COLOR[s.fase]} />
          </g>
        );
      })}
    </Cesped>
  );
}

/* El camino del bloque: de dónde sale y adónde llega el centro de nuestros jugadores de campo en cada jugada. */
function MapaBloque({ lista, doc, sel, elige }: { lista: Secuencia[]; doc: DocSecuencias; sel: number | null; elige: (i: number) => void }) {
  const caminos = useMemo(
    () =>
      lista.map((s) => {
        const ids = Object.keys(s.pos).filter((id) => doc.jugadores[id]?.puesto !== "Goalkeeper");
        const ps = ids.map((id) => decodifica(s.pos[id]));
        const n = Math.max(0, ...ps.map((x) => x.length));
        const centro: [number, number][] = [];
        for (let k = 0; k < n; k += 2) {
          const q = ps.map((x) => x[k]).filter((v): v is [number, number] => Boolean(v));
          if (q.length >= 6) centro.push([q.reduce((a, b) => a + b[0], 0) / q.length, q.reduce((a, b) => a + b[1], 0) / q.length]);
        }
        return { s, centro };
      }),
    [lista, doc],
  );
  return (
    <Cesped etiqueta="El camino del bloque en cada jugada">
      {caminos.map(({ s, centro }) =>
        centro.length < 2 ? null : (
          <g key={s.i} className="cursor-pointer" onClick={() => elige(s.i)} opacity={s.i === sel ? 1 : 0.55}>
            <title>{`${enMinuto(s)} · ${NOMBRE[s.fase]} · ${textoFin(s)}`}</title>
            <polyline points={centro.map(([x, y]) => `${sx(x)},${sy(y)}`).join(" ")} fill="none" stroke={DESENLACE[s.desenlace]?.c ?? "#fff"} strokeWidth={s.i === sel ? 5 : 2.5} strokeLinecap="round" strokeLinejoin="round" />
            <circle cx={sx(centro[0][0])} cy={sy(centro[0][1])} r={6} fill="#fff" />
            <path d={flecha(sx(centro[centro.length - 2][0]), sy(centro[centro.length - 2][1]), sx(centro[centro.length - 1][0]), sy(centro[centro.length - 1][1]), 3)} fill={DESENLACE[s.desenlace]?.c ?? "#fff"} />
          </g>
        ),
      )}
    </Cesped>
  );
}

/* Una miniatura: el balón y los nuestros al empezar. */
const Miniatura = memo(function Miniatura({ s }: { s: Secuencia }) {
  const inicio = useMemo(() => Object.values(s.pos).map((txt) => decodifica(txt.slice(0, 3))[0]).filter((q): q is [number, number] => Boolean(q)), [s]);
  return (
    <Cesped etiqueta={`Miniatura del ${enMinuto(s)}`} compacto>
      {inicio.map(([x, y], k) => (
        <circle key={k} cx={sx(x)} cy={sy(y)} r={16} fill="#F4F6FA" opacity={0.85} />
      ))}
      {s.balon.length > 1 && <polyline points={s.balon.map((b) => `${sx(b[1])},${sy(b[2])}`).join(" ")} fill="none" stroke={COLOR[s.fase]} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" />}
    </Cesped>
  );
});

/* ----------------------------- la línea del partido ----------------------------- */

function LineaPartido({ todas, visibles, sel, elige }: { todas: Secuencia[]; visibles: Set<number>; sel: number | null; elige: (i: number) => void }) {
  const fin1 = Math.max(2700, ...todas.filter((s) => s.parte === 1).map((s) => s.seg + s.dura));
  const fin2 = Math.max(5400, ...todas.filter((s) => s.parte === 2).map((s) => s.seg + s.dura));
  const fin = fin1 + 60 + (fin2 - 2700);
  const max = Math.max(1, ...todas.map((s) => s.equipo.hmldMin));
  /* La 2.ª parte empieza un minuto después de acabar la 1.ª (con su descuento). */
  const enEje = (parte: number, seg: number) => (parte === 1 ? seg : fin1 + 60 + (seg - 2700));
  const X = (seg: number, parte = seg >= 2700 ? 2 : 1) => 10 + (enEje(parte, seg) / fin) * 980;
  return (
    <div className="-mx-1 overflow-x-auto px-1">
      <svg viewBox="0 0 1000 96" className="w-full min-w-[820px] sm:min-w-[640px]" role="img" aria-label="Las jugadas a lo largo del partido; el alto, su carga alta por minuto">
        <line x1={10} x2={990} y1={74} y2={74} stroke="rgba(var(--rmcf-ink-rgb) / .2)" />
        {[0, 15, 30, 45, 60, 75, 90].map((m) => (
          <text key={m} x={X(m * 60, m < 45 ? 1 : 2)} y={92} fontSize={10} textAnchor="middle" fill="rgb(var(--rmcf-ink-rgb) / .45)">{`${m}′`}</text>
        ))}
        <line x1={X(fin1 + 30, 1)} x2={X(fin1 + 30, 1)} y1={4} y2={74} stroke="rgb(var(--rmcf-ink-rgb) / .25)" strokeDasharray="3 3" />
        {todas.map((s) => {
          const h = 8 + (s.equipo.hmldMin / max) * 58;
          return (
            <rect
              key={s.i}
              x={X(s.seg, s.parte)}
              y={74 - h}
              width={Math.max(2.5, (s.dura / fin) * 980)}
              height={h}
              rx={1}
              fill={COLOR[s.fase]}
              opacity={!visibles.has(s.i) ? 0.12 : s.i === sel ? 1 : 0.7}
              stroke={s.i === sel ? "#fff" : "none"}
              strokeWidth={1.5}
              className="cursor-pointer"
              onClick={() => elige(s.i)}
            >
              <title>{`${enMinuto(s)} · ${NOMBRE[s.fase]} · ${fmt(s.equipo.hmldMin, 1)} m/min de carga alta · ${textoFin(s)}`}</title>
            </rect>
          );
        })}
      </svg>
    </div>
  );
}

/* -------------------------------- el reproductor -------------------------------- */

/*
| Va aparte (revisión, 03/12/2026): el tiempo cambia 60 veces por segundo y sólo
| debe repintarse el campo, no la galería ni la línea. Con key={jugada} empieza de
| cero en cada una. El teclado no se mete con botones, vídeos ni diálogos.
*/
function Reproductor({ s, doc, nombres, mueve, grande, setGrande }: { s: Secuencia; doc: DocSecuencias; nombres: Record<string, string>; mueve: (d: number) => void; grande: boolean; setGrande: (f: (g: boolean) => boolean) => void }) {
  const [t, setT] = useState(0);
  const [juega, setJuega] = useState(true);
  const [vel, setVel] = useState(1);
  const ultimo = useRef<number | null>(null);
  useEffect(() => {
    if (!juega) return;
    let id = 0;
    const paso = (ahora: number) => {
      const antes = ultimo.current ?? ahora;
      ultimo.current = ahora;
      setT((x) => {
        const n = x + ((ahora - antes) / 1000) * vel;
        return n > s.dura + 1 ? 0 : n;
      });
      id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    return () => {
      cancelAnimationFrame(id);
      ultimo.current = null;
    };
  }, [juega, vel, s.dura]);
  const mueveRef = useRef(mueve);
  useEffect(() => {
    mueveRef.current = mueve;
  });
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (/^(INPUT|SELECT|TEXTAREA|BUTTON|VIDEO|A)$/.test(el.tagName) || el.closest("[role=dialog]"))) return;
      if (document.querySelector("[role=dialog]")) return;
      if (e.key === "ArrowRight") mueveRef.current(1);
      else if (e.key === "ArrowLeft") mueveRef.current(-1);
      else if (e.key === " ") {
        e.preventDefault();
        setJuega((j) => !j);
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, []);
  return (
    /* En grande (03/12/2026, jueces: «en el móvil los dorsales no se leen»): la jugada ocupa toda la pantalla; girando el móvil, el campo entero. */
    <div className={grande ? "fixed inset-0 z-50 flex flex-col justify-center overflow-auto bg-[#0B0F14] p-2 sm:p-6" : ""}>
      <div className="mb-2 flex justify-end">
        <button type="button" onClick={() => setGrande((g) => !g)} className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 px-2.5 text-xs text-white/80 hover:bg-white/[0.06]">
          {grande ? "✕ Cerrar" : "⛶ Ver en grande"}
        </button>
      </div>
      <JugadaViva s={s} doc={doc} t={Math.min(t, s.dura)} nombres={nombres} />
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => mueve(-1)} className="grid h-14 w-14 place-items-center rounded-full border border-white/15 text-white hover:bg-white/[0.06] sm:h-11 sm:w-11" aria-label="Jugada anterior (←)">
          <ChevronLeft size={22} />
        </button>
        <button type="button" onClick={() => setJuega((j) => !j)} className="grid h-14 w-14 place-items-center rounded-full bg-[#C8A96B] text-[#0B0F14] sm:h-11 sm:w-11" aria-label={juega ? "Pausa (espacio)" : "Reproducir (espacio)"}>
          {juega ? <Pause size={18} /> : <Play size={18} />}
        </button>
        <button type="button" onClick={() => mueve(1)} className="grid h-14 w-14 place-items-center rounded-full border border-white/15 text-white hover:bg-white/[0.06] sm:h-11 sm:w-11" aria-label="Jugada siguiente (→)">
          <ChevronRight size={22} />
        </button>
        <input
          type="range"
          min={0}
          max={s.dura}
          step={0.1}
          value={Math.min(t, s.dura)}
          onChange={(e) => {
            setT(Number(e.target.value));
            setJuega(false);
          }}
          className="h-9 min-w-[140px] flex-1 accent-[#C8A96B]"
          aria-label="Momento de la jugada"
        />
        <span className="w-20 text-right text-sm tabular-nums text-white/70">
          {fmt(Math.min(t, s.dura), 1)} / {fmt(s.dura, 1)} s
        </span>
        <div className="flex gap-1">
          {[0.5, 1, 2].map((v) => (
            <button key={v} type="button" onClick={() => setVel(v)} aria-pressed={vel === v} className={`h-9 rounded-md border px-2 text-xs ${vel === v ? "border-[#C8A96B] text-white" : "border-white/10 text-white/55"}`}>
              ×{String(v).replace(".", ",")}
            </button>
          ))}
        </div>
        <span className="hidden text-xs text-white/40 lg:inline">← → jugada · espacio pausa</span>
      </div>
      {/* 16/12/2026 (jueces, móvil): los cuatro datos de la jugada debajo del campo, sin bajar a la ficha. */}
      <div className={`mt-2 grid grid-cols-4 gap-1.5 text-center ${grande ? "" : "sm:hidden"}`}>
        {[
          ["Carga alta", fmt(s.equipo.hmldMin, 1), "m/min"],
          ["Ritmo", fmt(s.equipo.mMin), "m/min"],
          ["HSR", fmt(s.equipo.hsr), "m"],
          ["Sprints", fmt(s.equipo.sprints), ""],
        ].map(([t, v, u]) => (
          <div key={t} className="rounded-lg border border-white/10 px-1 py-1">
            <p className="text-[10px] uppercase tracking-[0.1em] text-white/45">{t}</p>
            <p className="text-base font-semibold tabular-nums text-white">
              {v}
              {u ? <span className="ml-0.5 text-[10px] font-normal text-white/45">{u}</span> : null}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

/* --------------------------------- la vista --------------------------------- */

type Orden = "exigentes" | "peores" | "tiempo";
type Mapa = "viva" | "carreras" | "bloque";

/*
| LA DIRECCIÓN MANDA (04/12/2026, expertos): «Ver las pérdidas →» abre
| ?vista=secuencias&fase=TD&orden=exigente. Vale la clave larga (transDef) o la
| corta (TD, TO, AO, DO, ABPF, ABPC), y «con» / «sin» para las tres de cada lado.
*/
const FASE_URL: Record<string, Fase[]> = {
  TD: ["transDef"],
  TO: ["transOf"],
  AO: ["ataqueOrg"],
  DO: ["defensaOrg"],
  ABPF: ["abpOf"],
  ABPC: ["abpDef"],
  CON: ["ataqueOrg", "transOf", "abpOf"],
  SIN: ["defensaOrg", "transDef", "abpDef"],
  TODAS: [...FASES],
};
const fasesDeUrl = (t: string): Fase[] | null => (!t ? null : FASES.includes(t as Fase) ? [t as Fase] : (FASE_URL[t.toUpperCase()] ?? null));
const ordenDeUrl = (t: string): Orden | null => (/^exigente/.test(t) ? "exigentes" : /^peor/.test(t) ? "peores" : /^(tiempo|minuto)/.test(t) ? "tiempo" : null);

export function VistaSecuencias({ p, abre, unSolo = false }: { p: PartidoCondicional; abre: (id: string) => void; unSolo?: boolean }) {
  const { docs: [doc], cargando } = useDocsOpta<[DocSecuencias]>(`condicional:secuencias:${p.partido}`);
  if (cargando && !doc) return <EsqueletoPantalla titulo="las jugadas" />;
  if (!doc?.secuencias?.length) return <EstadoVacio icon={Clapperboard} titulo="Las jugadas de este partido aún no están cortadas" texto="Se cortan solas la próxima vez que se procese su carpeta de CONDICIONAL." />;
  return <Jugadas p={p} doc={doc} abre={abre} unSolo={unSolo} />;
}

function Jugadas({ p, doc, abre, unSolo }: { p: PartidoCondicional; doc: DocSecuencias; abre: (id: string) => void; unSolo: boolean }) {
  const entrenar = useTextosEntrenar();
  /* 16/12/2026: el índice (el mismo documento que la pantalla, ya en caché) para la referencia única y el pico de cada jugador. */
  const { docs: [indice] } = useDocsOpta<[IndiceCondicional]>(DOC_INDICE_CONDICIONAL);
  const todosIdx = useMemo<FilaIndice[]>(() => indice?.partidos ?? [], [indice]);
  /* Empieza por «Tras perder» (lo que más interesa al cuerpo técnico) o, si no hay, por la fase con más jugadas. */
  const [fases, setFases] = useState<Set<Fase>>(() => {
    const n = (f: Fase) => doc.secuencias.filter((x) => x.fase === f).length;
    return new Set([n("transDef") ? "transDef" : [...FASES].sort((a, b) => n(b) - n(a))[0]]);
  });
  const [conDudosas, setConDudosas] = useState(false);
  const [desenlace, setDesenlace] = useState<string>("");
  const [jugador, setJugador] = useState<string>("");
  const [orden, setOrden] = useState<Orden>("exigentes");
  const [mapa, setMapa] = useState<Mapa>("viva");
  const [grande, setGrande] = useState(false);
  const [cuantas, setCuantas] = useState(8);
  const [selPedida, setSelPedida] = useState<number | null>(null);
  /* Lo que pide la dirección se aplica una vez por cada cambio de ella (patrón de «ajustar el estado al cambiar una entrada»). */
  const faseUrl = useParametro("fase");
  const ordenUrl = useParametro("orden");
  /* 05/12/2026: ?quien=<playerId> deja elegido al jugador (desde la cabecera de su vista). */
  const quienUrl = useParametro("quien");
  const [pistaVista, setPistaVista] = useState("");
  const pista = `${faseUrl}|${ordenUrl}|${quienUrl}`;
  if (pista !== pistaVista) {
    setPistaVista(pista);
    const clave = quienUrl ? Object.keys(doc.jugadores).find((k) => k === quienUrl || doc.jugadores[k]?.id === quienUrl) : undefined;
    if (clave) setJugador(clave);
    const fu = fasesDeUrl(faseUrl);
    const ou = ordenDeUrl(ordenUrl);
    if (fu) {
      setFases(new Set(fu));
      setDesenlace("");
    }
    if (ou) setOrden(ou);
    if (fu || ou) setSelPedida(null);
  }
  const nombres = useMemo(() => {
    const ids = Object.keys(doc.jugadores);
    const cortos = nombresCortos(ids.map((id) => doc.jugadores[id].nombre));
    return Object.fromEntries(ids.map((id) => [id, cortos.get(doc.jugadores[id].nombre) ?? doc.jugadores[id].nombre]));
  }, [doc]);

  const todas = doc.secuencias;
  const lista = useMemo(() => {
    const l = todas.filter((s) => fases.has(s.fase) && (conDudosas || !s.dudosa) && (!desenlace || s.desenlace === desenlace) && (!jugador || s.pos[jugador]));
    if (orden === "exigentes") l.sort((a, b) => b.equipo.hmldMin - a.equipo.hmldMin);
    else if (orden === "peores") l.sort((a, b) => (PESO_MALO[a.desenlace] ?? 9) - (PESO_MALO[b.desenlace] ?? 9) || a.seg - b.seg);
    else l.sort((a, b) => a.seg - b.seg);
    return l;
  }, [todas, fases, desenlace, jugador, orden, conDudosas]);
  const sel = selPedida != null && lista.some((s) => s.i === selPedida) ? selPedida : (lista[0]?.i ?? null);
  const s = todas.find((x) => x.i === sel) ?? null;

  const elige = (i: number) => setSelPedida(i);
  const posEnLista = lista.findIndex((x) => x.i === sel);
  const mueve = (d: number) => {
    if (!lista.length) return;
    elige(lista[(posEnLista + d + lista.length) % lista.length].i);
  };

  const cuenta = (f: Fase) => todas.filter((x) => x.fase === f).length;
  const visibles = useMemo(() => new Set(lista.map((x) => x.i)), [lista]);
  /* El gancho: la frase de arriba, con su cifra. */
  const malas = lista.filter(malo).length;
  const top = [...lista].sort((a, b) => b.equipo.hmldMin - a.equipo.hmldMin)[0];
  const faseTxt = fases.size === 1 ? NOMBRE[[...fases][0]] : `${fases.size} fases`;
  /* Por dorsal y sin los que quedan fuera de las cuentas (GPS no fiable) (04/12/2026, expertos). */
  const fuera = new Set(p.jugadores.filter((j) => j.jugo && !j.fiable).map((j) => j.playerId));
  const dorsalDe = (id: string) => Number(doc.jugadores[id]?.dorsal ?? 999) || 999;
  const jugadoresDe = Object.keys(doc.jugadores)
    .filter((id) => todas.some((x) => x.pos[id]) && !fuera.has(doc.jugadores[id]?.id ?? id))
    .sort((a, b) => dorsalDe(a) - dorsalDe(b) || doc.jugadores[a].nombre.localeCompare(doc.jugadores[b].nombre, "es"));
  /* 14/12/2026 (análisis, 2.ª vuelta): el lado (con balón / sin balón / todo) y la fase, en dos filtros (antes, un desplegable de 9 opciones mezcladas). */
  const lado: "CON" | "SIN" | "TODAS" = [...fases].every((x) => FASE_URL.CON.includes(x)) ? "CON" : [...fases].every((x) => FASE_URL.SIN.includes(x)) ? "SIN" : "TODAS";
  const fasesDelLado = FASE_URL[lado];
  const [filtrosMovil, setFiltrosMovil] = useState(false);
  /* «Qué entrenamos» con objetivo y base: en «Tras perder», las pérdidas con 2 o más encima en 5 s (Hudl + GPS); en las demás, las jugadas con buen final. */
  const unaFase = fases.size === 1 ? [...fases][0] : null;
  const perdTp = p.acciones?.presionTrasPerdida.perdidas ?? [];
  /* 05/12/2026 (expertos: «"objetivo, más" no es un objetivo»): la cifra con su base, la comparación que la sostiene y qué subir. */
  const pc = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
  const tpDos = perdTp.filter((x) => x[5].length >= 2);
  const tpMenos = perdTp.length - tpDos.length;
  const robDos = tpDos.filter((x) => x[4] != null).length;
  const robMenos = perdTp.filter((x) => x[5].length < 2 && x[4] != null).length;
  const buenas = lista.filter((x) => DESENLACE[x.desenlace]?.bueno).length;
  const J = p.jornada != null ? `J${p.jornada}` : "este partido";
  const objetivo =
    unaFase === "transDef" && perdTp.length
      ? /* 11/12/2026 (jueces: «subir las pérdidas con 2 o más encima» no da cifra): el objetivo en %, con su fuente y su muestra. */
        `Objetivo: ≥ ${pc(tpDos.length, perdTp.length)} % de las pérdidas con 2 o más encima en 5 s (${J}: ${tpDos.length} de ${perdTp.length}). Con 2 o más robamos en 8 s el ${pc(robDos, tpDos.length)} % (${robDos} de ${tpDos.length}); con menos, el ${pc(robMenos, tpMenos)} % (${robMenos} de ${tpMenos})${Math.min(tpDos.length, tpMenos) < 25 ? ": menos de 25 en un lado, tendencia" : ""}. ${pc(robDos, tpDos.length) > pc(robMenos, tpMenos) ? "Ir 2 o más da más robos: sostenerlo." : "Ir 2 o más no está dando más robos: revisar cómo se llega."}${unSolo ? " Un partido: tendencia." : ""}`
      : lista.length
        ? `Hoy ${buenas} de ${lista.length} con buen final (${pc(buenas, lista.length)} %): subir ese porcentaje.${unSolo ? " Un partido: tendencia." : ""}`
        : "";
  const desenlaces = [...new Set(todas.filter((x) => fases.has(x.fase)).map((x) => x.desenlace))];
  const nDudosas = todas.filter((x) => fases.has(x.fase) && x.dudosa).length;
  const estrecho = useEstrecho(640);
  /*
  | 11/12/2026 (jueces: «53, 52 y 51: el titular mezcla tres bases y suena a log»):
  | el titular, una idea con verbo; las tres cifras, explicadas UNA vez en la nota.
  */
  const bp = basePerdidas(p);
  /* 14/12/2026 (marketing, 2.ª vuelta): la conclusión, sola; las jugadas que Opta y Hudl no ven igual y la base de la presión, cada una en su línea. */
  const notaDudosas = !conDudosas && nDudosas > 0 ? `${lista.length + nDudosas} jugadas; ${lista.length} a la vista y ${nDudosas} fuera porque Opta y Hudl no coinciden en quién tenía el balón` : "";
  const notaPresion = unaFase === "transDef" && bp.nota ? `Presión tras perder: ${bp.nota}` : "";

  /* La carga alta media de las jugadas a la vista: la referencia del caso más caro (14/12/2026). */
  const cargas = lista.map((x) => x.equipo.hmldMin).filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const mediaCarga = cargas.length ? cargas.reduce((a, b) => a + b, 0) / cargas.length : null;
  const medianaCarga = cargas.length ? [...cargas].sort((a, b) => a - b)[Math.floor((cargas.length - 1) / 2)] : null;

  /*
  | LA REFERENCIA DEL TITULAR (16/12/2026, jueces: «"7 de 56 acabaron mal" necesita
  | su referencia»). Cómo acabó cada jugada no se guarda por partido en el índice:
  | eso no se compara. Lo que sí: las pérdidas y los robos en juego y los minutos de
  | cada fase, frente a la media de los otros partidos con GPS (refEquipo).
  */
  const refFase = (() => {
    if (!unaFase) return "";
    const texto = (hoy: number | null | undefined, r: ReturnType<typeof refEquipo>, que: string, unidad: string) =>
      hoy != null && r ? `${que}: ${fmt(hoy)}${unidad} hoy, ${textoRefEquipo(r)} (${fmt(r.media)}${unidad}; de ${fmt(r.min)} a ${fmt(r.max)})` : "";
    if (unaFase === "transDef") return texto(p.equipo.perdidasEnJuego, refEquipo(todosIdx, p.partido, (c) => c.perdidas), "Pérdidas en juego", "");
    if (unaFase === "transOf") return texto(p.equipo.robosEnJuego, refEquipo(todosIdx, p.partido, (c) => c.robos), "Robos en juego", "");
    return texto(p.equipo.fases?.[unaFase], refEquipo(todosIdx, p.partido, (c) => c.fases?.[unaFase]), `Minutos de ${NOMBRE[unaFase].toLowerCase()}`, "′");
  })();

  /*
  | LA CONCLUSIÓN FÍSICA (16/12/2026, jueces: «las más exigentes tras perder, cuántas
  | en cada parte, y si las caras acaban peor o mejor, con n»). De todas las jugadas
  | tras perder del partido (sin filtros), dudosas fuera.
  */
  const fisica = (() => {
    const td = todas.filter((x) => x.fase === "transDef" && !x.dudosa);
    if (td.length < 4) return null;
    const caras = [...td].sort((a, b) => b.equipo.hmldMin - a.equipo.hmldMin).slice(0, Math.min(8, td.length));
    const p1 = caras.filter((x) => x.parte === 1).length;
    const media = (xs: Secuencia[]) => (xs.length ? xs.reduce((a, x) => a + x.equipo.hmldMin, 0) / xs.length : null);
    const remate = td.filter((x) => x.desenlace === "remateContra" || x.desenlace === "golContra");
    const robo = td.filter((x) => x.desenlace === "robo");
    const mR = media(remate);
    const mB = media(robo);
    const corta = remate.length + robo.length < 10;
    return {
      t: `Tras perder, las ${caras.length} más exigentes: ${p1} en la 1.ª parte y ${caras.length - p1} en la 2.ª.`,
      c: mR != null && mB != null ? `Carga alta media de las que acaban en remate en contra, ${fmt(mR, 1)} m/min (n ${remate.length}), frente a ${fmt(mB, 1)} de las que acaban en robo (n ${robo.length})${corta ? ": tendencia, menos de 10 jugadas" : mR > mB ? ": las caras acaban peor" : ": las caras no acaban peor"}.` : "",
    };
  })();

  /* El resumen del índice de ESTE partido (el mismo que leen Equipo y Partidos). */
  const filaHoy = (todosIdx as (FilaIndice & { comparativa?: ResumenComparativa })[]).find((f) => f.partido === p.partido)?.comparativa ?? null;
  /* El resumen visual por momento sin balón: cuántas, coste medio y el peor final. */
  const PEOR_ORDEN = ["golContra", "remateContra", "areaContra", "perdida"];
  const resumenMomentos = (["transDef", "defensaOrg", "abpDef"] as Fase[])
    .map((f) => {
      const xs = todas.filter((x) => x.fase === f && !x.dudosa);
      if (!xs.length) return null;
      const coste = xs.reduce((a, x) => a + x.equipo.hmldMin, 0) / xs.length;
      const peor = PEOR_ORDEN.find((d) => xs.some((x) => x.desenlace === d));
      /* 16/12/2026 (jueces: «cada tarjeta con la media de los otros partidos y su rango»): la carga alta de TODO el tiempo de esa fase (el resumen del índice), hoy frente a los otros partidos con GPS. */
      const hoyFase = filaHoy?.momentos?.[f]?.hmldMin ?? null;
      const ref = refEquipo(todosIdx, p.partido, (c) => c.momentos?.[f]?.hmldMin);
      return { f, n: xs.length, coste, peor: peor ? { t: DESENLACE[peor].t, n: xs.filter((x) => x.desenlace === peor).length } : null, hoyFase, ref };
    })
    .filter((x): x is NonNullable<typeof x> => x != null);
  /* 16/12/2026 (jueces: «"Las 8 primeras de 56" no dice nada»): el título de la galería, con su conclusión. */
  const enVista = lista.slice(0, cuantas);
  const malasVista = enVista.filter(malo).length;
  const tituloGaleria = `${orden === "exigentes" ? `Las ${enVista.length} más exigentes` : orden === "peores" ? `Las ${enVista.length} de peor final` : `${enVista.length} jugadas por minuto`}${lista.length > enVista.length ? ` de ${lista.length}` : ""}: ${malasVista ? `${malasVista} acabaron mal` : "ninguna acabó mal"}`;
  const maxCoste = Math.max(1, ...resumenMomentos.map((x) => x.coste));
  /* 16/12/2026 (jueces: «“Las 10 más caras →” con su conclusión»). */
  const caras10 = [...lista].sort((a, b) => b.equipo.hmldMin - a.equipo.hmldMin).slice(0, 10);
  const malas10 = caras10.filter(malo);
  const reparto10 = Object.entries(malas10.reduce<Record<string, number>>((a, x) => ((a[textoFin(x)] = (a[textoFin(x)] ?? 0) + 1), a), {})).sort((a, b) => b[1] - a[1]);
  const textoCaras = caras10.length
    ? `Las ${caras10.length} más caras: ${malas10.length ? `${malas10.length} acaban mal (${reparto10.map(([t, n]) => `${n} en ${t.toLowerCase()}`).join(", ")})` : "ninguna acaba mal"} →`
    : "";
  /*
  | QUÉ ENTRENAMOS TRAS LAS MÁS EXIGENTES (16/12/2026, jueces: «una tarea que mida la
  | reacción en los 10 s tras perder, con el objetivo de la mediana de HMLD tras
  | pérdida de los otros partidos»). Hoy: la carga alta de todo el tiempo «tras
  | perder» del resumen del índice; la referencia, la mediana de los otros partidos
  | con GPS. Respeta el interruptor «Qué entrenar».
  */
  const reaccion = (() => {
    const hoy = filaHoy?.momentos?.transDef?.hmldMin ?? null;
    const xs = otrosConResumen(todosIdx, p.partido)
      .map((f) => (f as FilaIndice & { comparativa?: ResumenComparativa }).comparativa?.momentos?.transDef?.hmldMin)
      .filter((v): v is number => v != null && Number.isFinite(v))
      .sort((a, b) => a - b);
    if (hoy == null || xs.length < 3) return null;
    const med = xs.length % 2 ? xs[(xs.length - 1) / 2] : (xs[xs.length / 2 - 1] + xs[xs.length / 2]) / 2;
    return { hoy, med, n: xs.length, min: xs[0], max: xs[xs.length - 1] };
  })();
  const verCaras = () => {
    setOrden("exigentes");
    setCuantas(10);
    setSelPedida(null);
    document.getElementById("jugadas-galeria")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="space-y-4">
      {/* Gancho y fases. 04/12/2026 (expertos): dos líneas (conclusión / qué entrenamos con su objetivo y su base) y una sola barra de filtros. */}
      <section className="overflow-hidden rounded-2xl border border-white/10 bg-gradient-to-br from-white/[0.05] to-transparent p-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#C8A96B]">Jugadas · {todas.length} tramos de balón en juego con el GPS de los nuestros</p>
        <p className="mt-1 text-lg font-semibold leading-snug text-white sm:text-xl">
          {/* 14/12/2026 (análisis y marketing): la conclusión con su proporción; el caso más caro, en el detalle, con la media de todas como referencia. */}
          {faseTxt}: {malas ? `${malas} de ${lista.length} acabaron mal (${Math.round((100 * malas) / Math.max(1, lista.length))} %: ${[...new Set(lista.filter(malo).map(textoFin))].join(", ").toLowerCase()})` : `ninguna de las ${lista.length} acabó mal`}.
        </p>
        {refFase ? <p className="mt-0.5 text-sm text-white/70">{refFase}.</p> : null}
        {top ? (
          <p className="mt-0.5 text-sm text-white/70">
            La más cara, la del {enMinuto(top)}: {fmt(top.equipo.hmldMin, 1)} m/min de carga alta por jugador
            {mediaCarga != null ? `, frente a ${fmt(mediaCarga, 1)} de media en las ${lista.length} (mediana ${fmt(medianaCarga ?? 0, 1)})` : ""}.
          </p>
        ) : null}
        {fisica ? (
          <p className="mt-1.5 border-t border-white/10 pt-1.5 text-sm text-white/80">
            <b className="text-white">{fisica.t}</b> {fisica.c}
          </p>
        ) : null}
        {resumenMomentos.length > 0 && (
          <div className="mt-2 grid grid-cols-1 gap-2 min-[480px]:grid-cols-3">
            {resumenMomentos.map((m) => (
              <button
                key={m.f}
                type="button"
                onClick={() => {
                  setFases(new Set([m.f]));
                  setDesenlace("");
                  setSelPedida(null);
                }}
                aria-pressed={unaFase === m.f}
                className={`rounded-xl border px-3 py-2 text-left transition hover:bg-white/[0.04] ${unaFase === m.f ? "border-white/30 bg-white/[0.05]" : "border-white/10"}`}
              >
                <span className="block text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: COLOR[m.f] }}>
                  {NOMBRE[m.f]} · {m.n}
                </span>
                <span className="mt-1 flex items-center gap-2">
                  <span className="h-2 flex-1 rounded-full bg-white/10" aria-hidden>
                    <span className="block h-2 rounded-full" style={{ width: `${(m.coste / maxCoste) * 100}%`, background: COLOR[m.f] }} />
                  </span>
                  <span className="text-xs tabular-nums text-white/75">{fmt(m.coste, 1)} m/min</span>
                </span>
                <span className="mt-0.5 block text-xs text-white/60">{m.peor ? `Peor final: ${m.peor.t.toLowerCase()} (${m.peor.n})` : "Ninguna acabó mal"}</span>
                {m.hoyFase != null && m.ref ? (
                  <span className="mt-0.5 block text-[11px] leading-snug text-white/55">
                    Todo el tiempo de la fase: {fmt(m.hoyFase, 1)} hoy; otros {m.ref.n}: {fmt(m.ref.media, 1)} (de {fmt(m.ref.min, 1)} a {fmt(m.ref.max, 1)}){m.ref.tendencia ? " · tendencia" : ""}
                  </span>
                ) : null}
              </button>
            ))}
            <p className="text-[11px] text-white/45 min-[480px]:col-span-3">Coste = carga alta media (HMLD por jugador de campo y minuto) de las jugadas de ese momento, dudosas fuera. Debajo, la de todo el tiempo de esa fase (no sólo las jugadas de 4 s o más), {textoRefEquipo(resumenMomentos.find((m) => m.ref)?.ref ?? null) || "frente a los otros partidos"}. Toca uno para verlas.</p>
          </div>
        )}
        {notaDudosas || notaPresion ? (
          <ul className="mt-1.5 space-y-0.5 border-t border-white/10 pt-1.5 text-xs text-white/55">
            {notaDudosas ? <li>{notaDudosas}.</li> : null}
            {notaPresion ? <li>{notaPresion}.</li> : null}
          </ul>
        ) : null}
        {/* 11/12/2026 (jueces): en el móvil, plegado tras el titular para que el campo suba. */}
        {unaFase && entrenar && (
          <details key={estrecho ? "m" : "o"} open={!estrecho} className="group mt-1 text-sm text-white/75 [&_summary::-webkit-details-marker]:hidden">
            <summary className="cursor-pointer list-none text-[#C8A96B] sm:hidden">
              <b>Qué entrenamos</b> <span className="group-open:hidden">▾</span>
              <span className="hidden group-open:inline">▴</span>
            </summary>
            <p>
              <b className="text-[#C8A96B] max-sm:hidden">Qué entrenamos:</b> {ENTRENAMOS[unaFase]} {objetivo && <span className="text-white/60">{objetivo}</span>}
            </p>
          </details>
        )}
        <p className="mt-2 flex flex-wrap gap-1.5 text-xs">
          {textoCaras && (
            <button type="button" onClick={verCaras} className="inline-flex min-h-[32px] items-center rounded-lg border border-[#C8A96B]/45 px-2.5 text-left font-semibold text-white hover:border-[#C8A96B]">
              {textoCaras}
            </button>
          )}
        </p>
        {unaFase && (
          <p className="mt-2 flex flex-wrap gap-1.5 text-xs">
            {entrenar && (
              <Link href="/microcycles" className="inline-flex min-h-[32px] items-center rounded-lg border border-[#C8A96B]/45 px-2.5 font-semibold text-white hover:border-[#C8A96B]">
                Llevarla al microciclo →
              </Link>
            )}
            <Link href={p.rival ? hrefPlanRival(p.rival) : "/match-preparation"} className="inline-flex min-h-[32px] items-center rounded-lg border border-white/15 px-2.5 text-white/80 hover:border-white/30">
              Plan de partido →
            </Link>
          </p>
        )}
      </section>
      {/* 05/12/2026 (expertos): los filtros, pegados arriba al bajar por la lista (fuera de la tarjeta: con overflow-hidden no se pegan). */}
      <div style={{ top: "calc(var(--alto-cabecera, 0px) + 3.1rem)" }} className="sticky z-10 -mx-4 bg-[#0B0F14]/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
        {/* 14/12/2026 (análisis y marketing, móvil): los filtros, plegados tras un botón en el móvil; en el ordenador, a la vista. */}
        <button type="button" onClick={() => setFiltrosMovil((x) => !x)} aria-expanded={filtrosMovil} className="flex min-h-[40px] w-full items-center gap-2 text-left text-sm text-white/80 sm:hidden">
          <span aria-hidden className="h-4 w-1 rounded-full" style={{ background: unaFase ? COLOR[unaFase] : "#8A94A6" }} />
          <span className="min-w-0 flex-1 truncate">
            Filtros: {lado === "CON" ? "con balón" : lado === "SIN" ? "sin balón" : "todo"} · {unaFase ? NOMBRE[unaFase] : "todas sus fases"}
            {desenlace || jugador || conDudosas ? " · con más filtros" : ""}
          </span>
          <span className="text-white/50">{filtrosMovil ? "▾" : "▸"}</span>
        </button>
        <div className={`${filtrosMovil ? "flex" : "hidden"} flex-wrap items-center gap-2 pt-1 text-sm sm:flex sm:pt-0`}>
          <span className="text-xs [&_button]:!py-1 [&_button]:!text-xs">
            <Segmented
              ariaLabel="Lado"
              value={lado}
              onChange={(v) => {
                setFases(new Set(FASE_URL[v]));
                setSelPedida(null);
                setDesenlace("");
              }}
              options={[
                { key: "SIN", label: `Lado: sin balón (${FASE_URL.SIN.reduce((n, f) => n + cuenta(f), 0)})` },
                { key: "CON", label: `Con balón (${FASE_URL.CON.reduce((n, f) => n + cuenta(f), 0)})` },
                { key: "TODAS", label: `Los dos (${todas.length})` },
              ]}
            />
          </span>
          <select
            value={unaFase ?? ""}
            onChange={(e) => {
              const v = e.target.value as Fase | "";
              setFases(new Set(v ? [v] : fasesDelLado));
              setSelPedida(null);
              /* El final elegido puede no existir en las fases nuevas: se quita para no dejar la lista vacía sin decir por qué. */
              setDesenlace("");
            }}
            /* 11/12/2026 (jueces: «el borde rojo permanente parece un error»): borde neutro y el color de la fase en una franja a la izquierda. */
            className="min-h-[40px] rounded-lg border border-white/10 bg-[#0B0F14] px-2 text-white"
            style={{ boxShadow: unaFase ? `inset 4px 0 0 ${COLOR[unaFase]}` : undefined }}
            aria-label="Fase dentro del lado"
            title="La fase, dentro del lado elegido: con balón (ataque organizado, tras robar, ABP a favor) o sin balón (defensa organizada, tras perder, ABP en contra)"
          >
            <option value="">
              {lado === "TODAS" ? "Fase: todas" : `Fase: las ${fasesDelLado.length} ${lado === "CON" ? "con balón" : "sin balón"}`} ({fasesDelLado.reduce((n, f) => n + cuenta(f), 0)})
            </option>
            {fasesDelLado.map((f) => (
              <option key={f} value={f}>
                Fase: {NOMBRE[f]} ({cuenta(f)})
              </option>
            ))}
          </select>
          <select value={desenlace} onChange={(e) => {
              setDesenlace(e.target.value);
              setSelPedida(null);
            }} className="min-h-[40px] rounded-lg border border-white/10 bg-[#0B0F14] px-2 text-white" aria-label="Cómo acabó la jugada (filtra)">
            <option value="">Final: cualquiera</option>
            {desenlaces.map((d) => (
              <option key={d} value={d}>
                Final: sólo {(DESENLACE[d]?.t ?? d).toLowerCase()}
              </option>
            ))}
          </select>
          <select value={jugador} onChange={(e) => {
              setJugador(e.target.value);
              setSelPedida(null);
            }} className="min-h-[40px] max-w-[220px] rounded-lg border border-white/10 bg-[#0B0F14] px-2 text-white" aria-label="Jugador">
            <option value="">Todos los jugadores</option>
            {jugadoresDe.map((id) => (
              <option key={id} value={id}>
                {doc.jugadores[id].dorsal != null && doc.jugadores[id].dorsal !== "" ? `${doc.jugadores[id].dorsal}. ` : ""}
                {doc.jugadores[id].nombre}
              </option>
            ))}
          </select>
          <span className="text-xs [&_button]:!py-1 [&_button]:!text-xs">
            <Segmented
              ariaLabel="Orden"
              value={orden}
              onChange={(o) => {
                setOrden(o);
                setSelPedida(null);
              }}
              options={[
                { key: "exigentes", label: "Orden: más exigentes" },
                { key: "peores", label: "Peor final primero" },
                { key: "tiempo", label: "Por minuto" },
              ]}
            />
          </span>
          {nDudosas > 0 && (
            <label className="inline-flex min-h-[36px] items-center gap-2 text-xs text-white/65" title="Jugadas en las que la mayoría de acciones con balón de Opta son del otro equipo: Hudl y Opta no están de acuerdo en quién tenía el balón">
              <input
                type="checkbox"
                checked={conDudosas}
                onChange={(e) => {
                  setConDudosas(e.target.checked);
                  setSelPedida(null);
                }}
                className="accent-[#C8A96B]"
              />
              {/* 14/12/2026 (análisis): dicho como es. */}
              Incluir jugadas en las que Opta y Hudl no coinciden ({nDudosas})
            </label>
          )}
        </div>
      </div>

      {/* La línea del partido. */}
      <section className="rounded-2xl border border-white/10 bg-white/[0.03] px-3 pb-2 pt-3">
        <p className="px-1 text-xs text-white/50">Cada marca, una jugada; el alto, su carga alta por minuto. Toca una para verla.</p>
        <LineaPartido todas={todas} visibles={visibles} sel={sel} elige={elige} />
        <p className="px-1 text-xs text-white/45 sm:hidden">Desliza a la derecha para ver todo el partido →</p>
      </section>

      {s ? (
        <div className="grid gap-4 xl:grid-cols-[1.7fr_1fr]">
          <Panel
            className="max-sm:-mx-4 max-sm:rounded-none max-sm:border-x-0"
            title={mapa === "viva" ? `${enMinuto(s)} · ${NOMBRE[s.fase]}` : mapa === "carreras" ? "Todas las carreras rápidas" : "El camino del bloque"}
            subtitle={
              mapa === "viva"
                ? "Los nuestros con su estela de 4 s (oro: a más de 19,8 km/h; rojo: sprint), el bloque y el balón de Opta (rojo: toque del rival)"
                : mapa === "carreras"
                  ? `Las de las ${lista.length} jugadas elegidas, del color de su fase; el grosor, sprint. Toca una para abrir su jugada`
                  : "El centro de nuestros jugadores de campo: de dónde sale (punto blanco) y adónde llega; el color, cómo acabó"
            }
            icon={mapa === "viva" ? Clapperboard : mapa === "carreras" ? Route : Shapes}
            action={
              <Segmented
                ariaLabel="Campograma"
                value={mapa}
                onChange={setMapa}
                options={[
                  { key: "viva", label: "Jugada" },
                  { key: "carreras", label: "Carreras" },
                  { key: "bloque", label: "Bloque" },
                ]}
              />
            }
          >
            {mapa === "viva" && <Reproductor key={s.i} s={s} doc={doc} nombres={nombres} mueve={mueve} grande={grande} setGrande={setGrande} />}
            {mapa === "carreras" && <MapaCarreras lista={lista} sel={sel} elige={(i) => {
                  elige(i);
                  setMapa("viva");
                }} jugador={jugador} />}
            {mapa === "bloque" && <MapaBloque lista={lista} doc={doc} sel={sel} elige={(i) => {
                  elige(i);
                  setMapa("viva");
                }} />}
          </Panel>
          <Ficha s={s} doc={doc} p={p} nombres={nombres} abre={abre} pos={posEnLista} de={lista.length} todos={todosIdx} />
        </div>
      ) : (
        <Notice title="Ninguna jugada con estos filtros">Prueba con otra fase, quita el final o el jugador{nDudosas && !conDudosas ? ", o incluye las dudosas" : ""}.</Notice>
      )}

      {/* La galería. */}
      <div id="jugadas-galeria" className="scroll-mt-28" />
      <Panel title={tituloGaleria} subtitle="En el orden elegido arriba. Los nuestros al empezar y el recorrido del balón; arriba de cada una, cómo acabó; debajo, el minuto, quién más cargó y su carga alta por minuto. Toca una para verla arriba" icon={Shapes}>
        {/* La conclusión de la galería (03/12/2026, jueces: «56 miniaturas sin conclusión»): cómo acabaron.
            16/12/2026 (jueces: «separar lo que acabó mal de robo»): tres filas: acabó mal (remate, área, gol en contra o pérdida) · acabó bien (robo, remate…) · ni una cosa ni otra (sigue la jugada, juego detenido). */}
        {lista.length > 0 && (
          <div className="mb-3 space-y-1.5 text-xs">
            {(
              [
                ["Acabó mal", (x: Secuencia) => malo(x), "menos, mejor"],
                ["Acabó bien", (x: Secuencia) => Boolean(DESENLACE[x.desenlace]?.bueno), "más, mejor"],
                ["Ni una cosa ni otra", (x: Secuencia) => !malo(x) && !DESENLACE[x.desenlace]?.bueno, ""],
              ] as const
            ).map(([grupo, f, sentido]) => {
              const xs = lista.filter(f);
              if (!xs.length) return null;
              const reparto = Object.entries(xs.reduce<Record<string, number>>((a, x) => ((a[textoFin(x)] = (a[textoFin(x)] ?? 0) + 1), a), {})).sort((a, b) => b[1] - a[1]);
              return (
                <div key={grupo} className="flex flex-wrap items-center gap-1.5">
                  <span className="min-w-[7.5rem] font-semibold text-white/80">
                    {grupo}: {xs.length} de {lista.length} ({Math.round((xs.length / lista.length) * 100)} %){sentido ? <span className="font-normal text-white/45"> · {sentido}</span> : null}
                  </span>
                  {reparto.map(([t, n]) => {
                    const d = Object.values(DESENLACE).find((x) => x.t === t);
                    return (
                      <span key={t} className="rounded-full border px-2 py-0.5" style={{ borderColor: `color-mix(in srgb, ${d?.c ?? "#8A94A6"} 40%, transparent)`, color: d?.c ?? undefined }}>
                        {t}: {n}
                      </span>
                    );
                  })}
                </div>
              );
            })}
          </div>
        )}
        <div className="grid grid-cols-1 gap-2 min-[480px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
          {lista.slice(0, cuantas).map((x) => (
            <div key={x.i} className={`overflow-hidden rounded-xl border transition hover:-translate-y-0.5 ${x.i === sel ? "border-[#C8A96B]" : "border-white/10"}`}>
            <button
              type="button"
              onClick={() => {
                elige(x.i);
                setMapa("viva");
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="block w-full text-left"
            >
              <span className="relative block">
                <Miniatura s={x} />
                <span className="absolute left-1.5 top-1.5 rounded-full px-2 py-0.5 text-xs font-semibold text-white" style={{ background: DESENLACE[x.desenlace]?.c ?? "rgba(0,0,0,0.55)" }}>
                  {textoFin(x)}
                </span>
              </span>
              <span className="flex items-center justify-between gap-1 px-2 py-1.5 text-sm">
                <span className="font-semibold text-white">
                  {enMinuto(x)}
                  {x.dudosa ? <span className="ml-1 text-[#D9822B]" title="Dudosa: Opta y Hudl no coinciden en quién tenía el balón">?</span> : null}
                </span>
                <span className="tabular-nums text-white/55" title="Carga alta (HMLD) por jugador de campo y minuto">{fmt(x.equipo.hmldMin, 1)} m/min</span>
              </span>
            </button>
              {/* 04/12/2026 (expertos): quien más carga, tocable (abre su vista de jugador). */}
              {x.equipo.masExigido && (
                <button type="button" onClick={() => abre(doc.jugadores[x.equipo.masExigido!]?.id ?? x.equipo.masExigido!)} className="block w-full truncate px-2 pb-1.5 text-left text-[11px] text-white/50 hover:text-[#C8A96B]" title={`Abrir a ${doc.jugadores[x.equipo.masExigido]?.nombre ?? ""}`}>
                  Más carga: <span className="underline decoration-white/20 underline-offset-2">{nombres[x.equipo.masExigido] ?? ""}</span>
                </button>
              )}
            </div>
          ))}
        </div>
        {lista.length > cuantas && (
          <button type="button" onClick={() => setCuantas(lista.length)} className="mt-3 w-full rounded-lg border border-white/10 py-2 text-sm text-white/70 hover:bg-white/[0.04]">
            Ver las {lista.length} ({cuantas} de {lista.length} a la vista)
          </button>
        )}
        {entrenar && reaccion && fases.has("transDef") && (
          <div className="mt-3 rounded-xl border border-[#C8A96B]/30 bg-[#C8A96B]/[0.05] p-3 text-sm text-white/80">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C8A96B]">Qué entrenamos: la reacción en los 10 s tras perder</p>
            <p className="mt-1">
              <b className="text-white">Tarea (MD-4):</b> {ENTRENAMOS.transDef}
            </p>
            <p className="mt-0.5">
              <b className="text-white">Qué se cuenta:</b> la carga alta (HMLD) por jugador de campo y minuto en los 10 s tras cada pérdida (GPS), y cuántos llegan a 8 m del balón a los 5 s (vídeo).
            </p>
            <p className="mt-0.5">
              <b className="text-white">Objetivo:</b> hoy {fmt(reaccion.hoy, 1)} m/min → ≥ {fmt(reaccion.med, 1)} m/min, la mediana de los otros {reaccion.n} partidos con GPS (de {fmt(reaccion.min, 1)} a {fmt(reaccion.max, 1)}).
            </p>
            <LlevarAlMicrociclo
              className="mt-2"
              texto={`MD-4 · Tras perder: ${ENTRENAMOS.transDef} Qué contar: carga alta (HMLD) por jugador y minuto en los 10 s tras cada pérdida. Objetivo: ≥ ${fmt(reaccion.med, 1)} m/min (mediana de los otros ${reaccion.n} partidos con GPS; hoy ${fmt(reaccion.hoy, 1)}).`}
            />
          </div>
        )}
      </Panel>
      <details className="text-xs text-white/50 [&_summary::-webkit-details-marker]:hidden">
        <summary className="cursor-pointer list-none text-white/55 hover:text-white/80">Cómo se cortan las jugadas ▾</summary>
        <p className="mt-1.5">
        Del rival no hay GPS: sólo se pinta el balón (Opta). Jugada = tramo seguido de balón en juego con la misma fase, de 4 s o más. Las transiciones son los 10 s tras un robo o una pérdida cuya nueva posesión dura 3 s o más; por eso «Tras robar» y «Tras perder» cuadran con las recuperaciones y pérdidas en juego de arriba. Carga alta = HMLD (potencia de más de 25,5 W/kg) por jugador de campo y minuto. El GPS se equivoca unos {fmt(Math.max(...p.relojes.gpsOpta.map((r) => r.err)), 1)} m: no leas distancias de menos de 5 m.
        </p>
      </details>
    </div>
  );
}

const BOTON_FICHA = "inline-flex items-center gap-1.5 rounded-lg border border-[#C8A96B]/40 px-2.5 py-1 text-[12px] font-semibold text-[#C8A96B] transition hover:bg-[#C8A96B]/10";

function Ficha({ s, doc, p, nombres, abre, pos, de, todos }: { s: Secuencia; doc: DocSecuencias; p: PartidoCondicional; nombres: Record<string, string>; abre: (id: string) => void; pos: number; de: number; todos: FilaIndice[] }) {
  const d = DESENLACE[s.desenlace];
  const [b0, b1] = s.bloque;
  const top = Object.entries(s.carga)
    .filter(([id]) => doc.jugadores[id]?.puesto !== "Goalkeeper")
    .sort((a, b) => b[1][2] - a[1][2])
    .slice(0, 5);
  const maxH = Math.max(1, ...top.map(([, c]) => c[2]));
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4" aria-label="La jugada">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em]" style={{ color: COLOR[s.fase] }}>
            {NOMBRE[s.fase]} · {s.parte}.ª parte
          </p>
          <p className="font-['Barlow_Condensed_Club',sans-serif] text-4xl font-bold leading-none text-white">{enMinuto(s)}</p>
          <p className="mt-1 text-sm" style={{ color: d?.c }}>
            {textoFin(s)} · {fmt(s.dura, 1)} s
          </p>
        </div>
        <span className="text-xs tabular-nums text-white/45">
          {pos + 1} de {de}
        </span>
      </div>
      {s.dudosa && <p className="rounded-lg border border-[#D9822B]/40 bg-[#D9822B]/10 px-3 py-2 text-xs text-white/75">Dudosa: la mayoría de las acciones con balón de Opta en estos segundos son del otro equipo. Hudl y Opta no coinciden en quién tenía el balón; mírala en el vídeo antes de usarla.</p>}
      {/* 04/12/2026 (expertos): junto a la jugada, las pérdidas del partido en vídeo y la ficha de quien más carga.
          14/12/2026 (marketing): los tres en una fila de botones con el mismo estilo que el del vídeo. */}
      <div className="flex flex-wrap items-center gap-1.5">
        <VideoOpta evento={{ partido: p.partido, fecha: p.fecha, parte: s.parte, segundo: s.video }} etiqueta={s.videoExacto === false ? "▶ Vídeo en Opta (segundo aproximado)" : "▶ Ver el vídeo en Opta"} descripcion={`${NOMBRE[s.fase]}, ${enMinuto(s)}`} />
        <Link
          href={enlaceConPartido("/laboratorio/perdidas", { fecha: String(p.fecha).slice(0, 10), rival: p.rival })}
          title={`Robos, pérdidas y faltas con este partido abierto; esta jugada es la del ${enMinuto(s)}`}
          className={BOTON_FICHA}
        >
          {s.fase === "transDef" ? `Ver esta pérdida (${enMinuto(s)}) en Robos, pérdidas y faltas` : "Pérdidas del partido en vídeo"}
        </Link>
        {top[0] && doc.jugadores[top[0][0]] && (
          <Link href={hrefJugador("ficha", { nombre: doc.jugadores[top[0][0]].nombre })} className={BOTON_FICHA}>
            Ficha de {nombres[top[0][0]]} (quien más carga)
          </Link>
        )}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {/* 11/12/2026 (jueces: «Fettal, con 20′»): con menos de 45′ en el partido, su carga es tendencia. */}
        {top[0] && (() => {
          const jg = p.jugadores.find((x) => x.playerId === (doc.jugadores[top[0][0]]?.id ?? top[0][0]));
          const m = jg?.momentos?.total.min;
          return m != null && m < 45 ? <span className="text-xs text-[#D95F02]">jugó {fmt(m)}′: tendencia</span> : null;
        })()}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {[
          ["Carga alta", `${fmt(s.equipo.hmldMin, 1)}`, "m/min por jugador"],
          ["Ritmo", `${fmt(s.equipo.mMin)}`, "m/min por jugador"],
          ["HSR", `${fmt(s.equipo.hsr)}`, "m entre todos"],
          ["Sprints", `${fmt(s.equipo.sprints)}`, "de 25,2 km/h o más"],
        ].map(([t, v, u]) => (
          <div key={t} className="rounded-xl border border-white/10 px-3 py-2">
            <p className="text-[11px] uppercase tracking-[0.14em] text-white/45">{t}</p>
            <p className="text-2xl font-semibold tabular-nums text-white">{v}</p>
            <p className="text-[11px] text-white/45">{u}</p>
          </div>
        ))}
      </div>
      {b0 && b1 && (
        <p className="text-sm text-white/65">
          Bloque: línea más atrasada a <b className="text-white">{b0.altura}</b> → <b className="text-white">{b1.altura} m</b> de nuestra portería; largo {b0.longitud} → {b1.longitud} m; ancho {b0.anchura} → {b1.anchura} m.
        </p>
      )}
      {top.length > 0 && (
        <div>
          {/* 16/12/2026 (jueces: «49 m arriba y 64 m abajo parecen chocar»): cada cifra dice qué metros son. */}
          <p className="mb-1 text-[11px] uppercase tracking-[0.14em] text-white/45">Quién más carga alta · metros de carga alta en la jugada</p>
          <ul className="space-y-1">
            {top.map(([id, c]) => (
              <li key={id} className="flex items-center gap-2 text-sm">
                <button type="button" onClick={() => abre(doc.jugadores[id]?.id ?? id)} className="w-28 shrink-0 truncate text-left text-white/80 hover:text-[#C8A96B]" title={`Abrir a ${doc.jugadores[id]?.nombre}`}>
                  {nombres[id]}
                </button>
                <span className="h-2 flex-1 rounded-full bg-white/10">
                  <span className="block h-2 rounded-full" style={{ width: `${(c[2] / maxH) * 100}%`, background: COLOR[s.fase] }} />
                </span>
                <span className="w-32 text-right text-xs tabular-nums text-white/60" title="Metros de carga alta (HMLD) en la jugada y su velocidad punta">
                  {c[2]} m alta · {fmt(c[3])} km/h
                </span>
              </li>
            ))}
          </ul>
          {/* 16/12/2026 (jueces): el ritmo de los que más cargan en la jugada frente al de su mejor minuto de la temporada: ritmo con ritmo (m/min), no 10 s contra 60. */}
          {(() => {
            const picos = top
              .slice(0, 3)
              .map(([id, c]) => {
                const pid = doc.jugadores[id]?.id ?? id;
                const mx = maxJugador(todos, pid, (j) => j.pico.m1);
                return mx && mx.v > 0 && s.dura > 0 ? { id, m: c[0], ritmo: (c[0] / s.dura) * 60, mx } : null;
              })
              .filter((x): x is NonNullable<typeof x> => x != null);
            if (!picos.length) return null;
            return (
              <ul className="mt-2 space-y-0.5 border-t border-white/10 pt-1.5 text-xs text-white/65">
                {picos.map((x) => (
                  <li key={x.id}>
                    <b className="text-white/85">{nombres[x.id]}</b>, {fmt(x.m)} m totales en {fmt(s.dura)} s = {fmt(x.ritmo)} m/min:{" "}
                    {x.ritmo >= x.mx.v ? `${fmt(x.ritmo / x.mx.v, 1)} veces` : `el ${fmt((x.ritmo / x.mx.v) * 100)} %`} su mejor minuto de la temporada ({fmt(x.mx.v)} m/min{x.mx.jornada != null ? `, J${x.mx.jornada}` : ""})
                  </li>
                ))}
                <li className="text-white/45">Unos segundos siempre salen más rápidos que un minuto entero: dice cuánto apretó, no que bata su pico.</li>
              </ul>
            );
          })()}
        </div>
      )}
    </section>
  );
}
