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

import type { ComoTele } from "@/lib/sentido-tele";
import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Clapperboard, Pause, Play } from "lucide-react";

import { EstadoVacio, EsqueletoPantalla } from "@/components/ui/estados";
import { Notice } from "@/components/abp/ui";
import { Anillo, Bloque as BloqueKit, Desplegable, ESTADO, InfoTip, Pastilla, Segmentos } from "@/components/condicional/kit";
import { VideoOpta } from "@/components/opta/VideoOpta";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { MEJOR, ORO, PEOR } from "@/components/data/graficas";
import Link from "next/link";
import { hrefJugador } from "@/components/individual/EnlacesJugador";
import { basePerdidas, hrefPlanRival, useEstrecho, useParametro } from "@/components/condicional/utiles";
import { enlaceConPartido } from "@/lib/post-partido";
import { DOC_INDICE_CONDICIONAL, fmt, nombresCortos, type FilaIndice, type IndiceCondicional, type PartidoCondicional } from "@/lib/condicional";
import { maxJugador, refEquipo, textoRefEquipo, ultimosAntes } from "@/lib/condicional-referencia";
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
/* Rediseño visual (16/12/2026, jueces): tres clases de final, un color cada una, en la tira, la barra apilada y las miniaturas. */
type ClaseFin = "mal" | "bien" | "ni";
const claseFin = (s: Secuencia): ClaseFin => (malo(s) ? "mal" : DESENLACE[s.desenlace]?.bueno ? "bien" : "ni");
const COLOR_FIN: Record<ClaseFin, string> = { mal: ESTADO.mal, bien: ESTADO.bien, ni: ESTADO.neutro };
const NOMBRE_FIN: Record<ClaseFin, string> = { mal: "Acabó mal", bien: "Acabó bien", ni: "Ni una cosa ni otra" };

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
export function Cesped({ children, etiqueta, compacto = false, mitad, altoMax, comoTele }: { children: ReactNode; etiqueta: string; compacto?: boolean; mitad?: "derecha" | "izquierda"; altoMax?: string; /** 30/12/2026: junto a un vídeo, el campo gira 180° si en la tele atacamos a la izquierda (lib/sentido-tele.ts), con el botón «⇄» para dejarlo a mano. No en `mitad`. */ comoTele?: ComoTele }) {
  const espejo = Boolean(comoTele?.espejo) && !mitad;
  const linea = { stroke: mitad ? "rgba(255,255,255,0.4)" : "rgba(255,255,255,0.28)", strokeWidth: compacto ? 4 : mitad ? 2.5 : 2, fill: "none" };
  const giro = mitad === "derecha" ? `matrix(0 -1 1 0 0 ${W})` : mitad === "izquierda" ? `matrix(0 1 -1 0 ${H} 0)` : undefined;
  /* Punto de penalti y la media luna (fuera del área), en las dos porterías. */
  const dyArco = Math.sqrt(91.5 * 91.5 - 55 * 55);
  const lamina = (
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
        <text x={espejo ? 10 : W - 10} y={-6} fontSize={14} textAnchor={espejo ? "start" : "end"} fill="rgba(255,255,255,0.45)">
          {espejo ? "← atacamos" : "atacamos →"}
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
      {espejo ? (
        <g transform={`rotate(180 ${W / 2} ${H / 2})`} className="cesped-espejo">
          {children}
        </g>
      ) : (
        children
      )}
    </svg>
  );
  if (!comoTele || mitad) return lamina;
  return (
    <div className="relative">
      {lamina}
      <button
        type="button"
        onClick={(e) => {
          /* Que no llegue al clic del campo (Rompe líneas: volver al inicio de la jugada). */
          e.stopPropagation();
          comoTele.conmuta();
        }}
        className="absolute right-1 top-1 rounded-md bg-black/55 px-1.5 py-0.5 text-[11px] font-semibold text-white/80 hover:bg-black/75"
        title={`Dar la vuelta al campo para que se vea como en la tele (ahora: ${comoTele.origen === "del vídeo" ? "sacado del vídeo" : comoTele.origen === "a mano" ? "puesto a mano" : "sin dato del vídeo, atacamos a la derecha"})`}
        aria-label="Dar la vuelta al campo, como en la tele"
      >
        ⇄{comoTele.origen === "del vídeo" ? " tele" : ""}
      </button>
    </div>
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
          const sprint = c[7] != null ? c[7] === 1 : c[5] > 24;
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
        /* 29/12/2026: umbrales de los preparadores (HSR 21, sprint 24; antes 19,8 y 25,2). */
        const fill = v > 24 ? "#FF6B6B" : v > 21 ? ORO : "#F4F6FA";
        return (
          <g key={id} transform={`translate(${sx(p[0])},${sy(p[1])})`}>
            <title>{`${j?.nombre ?? id} · ${fmt(v)} km/h`}</title>
            {v > 21 && <circle r={24 * k} fill={fill} opacity={0.22} />}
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
        const ancho = (c[7] != null ? c[7] === 1 : c[5] > 24) ? 4.5 : 2.5;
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
  /*
  | 3.ª vuelta (16/12/2026, jueces: «en el móvil sólo se ven los primeros 30′ y se
  | desplaza»): por debajo de 640 px, las dos partes apiladas, cada una a todo el
  | ancho, con la misma escala; se ven los 90′ sin desplazar.
  */
  const estrecho = useEstrecho(640);
  const fin1 = Math.max(2700, ...todas.filter((s) => s.parte === 1).map((s) => s.seg + s.dura));
  const fin2 = Math.max(5400, ...todas.filter((s) => s.parte === 2).map((s) => s.seg + s.dura));
  /*
  | REHECHA (2.ª vuelta, 16/12/2026, jueces: «250 marcas finas, sólo 3 rotuladas y el
  | eje sin escala»). Una barra por MINUTO (≥ 4 px en cualquier pantalla): la jugada
  | más cargada de las elegidas en ese minuto, con el color de cómo acabó (mal rojo,
  | bien verde, ni una cosa ni otra gris). Tocar un minuto abre esa jugada; volver a
  | tocarlo pasa a la siguiente de ese minuto. Eje con escala redonda desde 0, las
  | dos partes rotuladas en su banda y sólo las más cargadas con su cifra.
  */
  const grupos = new Map<string, Secuencia[]>();
  for (const s of todas) {
    const k = `${s.parte}-${Math.floor(s.seg / 60)}`;
    const g = grupos.get(k) ?? [];
    g.push(s);
    grupos.set(k, g);
  }
  const barrasTodas = [...grupos.values()].map((g) => {
    const orden = [...g].sort((a, b) => b.equipo.hmldMin - a.equipo.hmldMin);
    const vis = orden.filter((s) => visibles.has(s.i));
    const conSel = vis.find((s) => s.i === sel);
    const rep = conSel ?? vis[0] ?? orden[0];
    return { rep, vis, todas: orden, minuto: Math.floor(rep.seg / 60), activa: vis.length > 0, conSel: Boolean(conSel) };
  });
  /* La misma escala para las dos partes (apiladas o no). */
  const max = Math.max(1, ...barrasTodas.filter((b) => b.activa).map((b) => b.rep.equipo.hmldMin), ...(barrasTodas.some((b) => b.activa) ? [] : todas.map((s) => s.equipo.hmldMin)));
  const paso = [10, 20, 25, 50, 100, 200, 500].find((p) => Math.ceil(max / p) <= 4) ?? 1000;
  const techo = Math.ceil(max / paso) * paso;
  const ticks = Array.from({ length: Math.round(techo / paso) + 1 }, (_, k) => k * paso);
  const tocar = (b: (typeof barrasTodas)[number]) => {
    if (!b.activa) return;
    if (b.conSel && b.vis.length > 1) {
      const k = b.vis.findIndex((s) => s.i === sel);
      elige(b.vis[(k + 1) % b.vis.length].i);
    } else elige(b.rep.i);
  };

  /* Un gráfico: el partido entero (escritorio) o una parte (móvil). */
  const grafico = (cual: 0 | 1 | 2) => {
    const AN = cual ? 420 : 1000;
    const AL = cual ? 128 : 150;
    const X0 = cual ? 34 : 52;
    const X1 = AN - 8;
    const BASE = AL - 28;
    const ALTO = cual ? 70 : 84;
    const fin = cual === 1 ? fin1 : cual === 2 ? fin2 - 2700 : fin1 + 60 + (fin2 - 2700);
    /* La 2.ª parte empieza un minuto después de acabar la 1.ª (con su descuento). */
    const enEje = (parte: number, seg: number) => (cual ? (parte === 1 ? seg : seg - 2700) : parte === 1 ? seg : fin1 + 60 + (seg - 2700));
    const X = (seg: number, parte = seg >= 2700 ? 2 : 1) => X0 + (enEje(parte, seg) / fin) * (X1 - X0);
    const Yv = (v: number) => BASE - (Math.max(0, v) / techo) * ALTO;
    const barras = barrasTodas.filter((b) => !cual || b.rep.parte === cual).map((b) => ({ ...b, x: X(b.minuto * 60, b.rep.parte) }));
    const ancho = Math.max(cual ? 3 : 5, (60 / fin) * (X1 - X0) - (cual ? 1 : 1.5));
    const fs = cual ? 10 : 11;
    /* Las más cargadas (8 en el partido, 5 por parte), sin pisarse los rótulos. */
    const rotulos: typeof barras = [];
    const sep = cual ? 50 : 58;
    for (const b of [...barras].filter((x) => x.activa).sort((a, c) => c.rep.equipo.hmldMin - a.rep.equipo.hmldMin)) {
      if (rotulos.length >= (cual ? 5 : 8)) break;
      if (rotulos.some((r) => Math.abs(r.x - b.x) < sep && Math.abs(Yv(r.rep.equipo.hmldMin) - Yv(b.rep.equipo.hmldMin)) < 14)) continue;
      rotulos.push(b);
    }
    const partes = (cual ? [cual] : [1, 2]).map((k) => (k === 1 ? { t: "1.ª parte", a: X(0, 1), b: X(fin1, 1) } : { t: "2.ª parte", a: X(2700, 2), b: X(fin2, 2) }));
    const minutos = cual === 1 ? [0, 15, 30, 45] : cual === 2 ? [45, 60, 75, 90] : [0, 15, 30, 45, 60, 75, 90];
    return (
      <svg viewBox={`0 0 ${AN} ${AL}`} className="block w-full" role="img" aria-label={`${cual ? `${cual}.ª parte: ` : ""}las jugadas, una barra por minuto: el alto, la carga alta por minuto de la jugada más cargada de ese minuto; el color, cómo acabó`}>
        {partes.map((p) => (
          <g key={p.t}>
            <rect x={p.a} y={BASE - ALTO - 20} width={Math.max(0, p.b - p.a)} height={ALTO + 20} rx={4} fill="rgb(var(--rmcf-ink-rgb) / .04)" />
            <text x={p.a + 6} y={BASE - ALTO - 7} fontSize={fs} fontWeight={700} letterSpacing={1.2} fill="rgb(var(--rmcf-ink-rgb) / .6)">
              {p.t.toUpperCase()}
            </text>
          </g>
        ))}
        {ticks.map((t) => (
          <g key={t}>
            <line x1={X0} x2={X1} y1={Yv(t)} y2={Yv(t)} stroke={`rgb(var(--rmcf-ink-rgb) / ${t === 0 ? ".3" : ".1"})`} strokeDasharray={t === 0 ? undefined : "2 4"} />
            <text x={X0 - 5} y={Yv(t) + 4} fontSize={fs} textAnchor="end" fill="rgb(var(--rmcf-ink-rgb) / .6)">
              {t}
            </text>
          </g>
        ))}
        <text x={X0 - 5} y={BASE - ALTO - 20} fontSize={fs - 1} textAnchor="end" fill="rgb(var(--rmcf-ink-rgb) / .55)">
          m/min
        </text>
        {minutos.map((m) => {
          const x = X(m * 60, m < 45 || (cual === 1 && m === 45) ? 1 : 2);
          return (
            <text key={m} x={x} y={AL - 8} fontSize={fs} textAnchor={x > X1 - 14 ? "end" : "middle"} fill="rgb(var(--rmcf-ink-rgb) / .6)">{`${m}′`}</text>
          );
        })}
        {barras.map((b) => {
          const v = b.rep.equipo.hmldMin;
          const y = Yv(v);
          const otras = b.vis.length > 1 ? ` · ${b.vis.length} jugadas en este minuto (toca otra vez para pasar): ${b.vis.map((s) => `${fmt(s.equipo.hmldMin, 0)} ${textoFin(s).toLowerCase()}`).join(", ")}` : "";
          return (
            <rect
              key={b.rep.i}
              x={b.x}
              y={y}
              width={ancho}
              height={Math.max(2.5, BASE - y)}
              rx={1.5}
              fill={b.activa ? COLOR_FIN[claseFin(b.rep)] : "rgb(var(--rmcf-ink-rgb) / .5)"}
              opacity={!b.activa ? 0.12 : b.conSel ? 1 : 0.85}
              stroke={b.conSel ? "rgb(var(--rmcf-ink-rgb) / .95)" : "none"}
              strokeWidth={2}
              className={b.activa ? "cursor-pointer" : undefined}
              onClick={() => tocar(b)}
            >
              <title>{`${enMinuto(b.rep)} · ${NOMBRE[b.rep.fase]} · ${fmt(v, 1)} m/min de carga alta · ${textoFin(b.rep)}${otras}`}</title>
            </rect>
          );
        })}
        {rotulos.map((b) => {
          /* 3.ª vuelta (16/12/2026, jueces: «“96′ · 1” cortado en el borde»): a menos de 40 del borde, anclado a la derecha de su barra (el texto crece hacia la izquierda); cerca del eje, a la izquierda. */
          const cx = b.x + ancho / 2;
          const derecha = X1 - cx < 40;
          const izquierda = cx - X0 < 24;
          return (
            <text
              key={`r${b.rep.i}`}
              x={derecha ? b.x + ancho : izquierda ? b.x : cx}
              y={Yv(b.rep.equipo.hmldMin) - 4}
              fontSize={cual ? 9.5 : 10.5}
              fontWeight={700}
              textAnchor={derecha ? "end" : izquierda ? "start" : "middle"}
              fill="rgb(var(--rmcf-ink-rgb) / .85)"
              pointerEvents="none"
            >
              {`${enMinuto(b.rep)} · ${fmt(b.rep.equipo.hmldMin, 0)}`}
            </text>
          );
        })}
      </svg>
    );
  };
  return estrecho ? (
    <div className="space-y-1">
      {grafico(1)}
      {grafico(2)}
    </div>
  ) : (
    grafico(0)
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
      {/* 27/12/2026 (análisis y marketing: «salen dos veces seguidas»): sólo en grande, donde la ficha no se ve. */}
      {grande && <div className="mt-2 grid grid-cols-4 gap-1.5 text-center">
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
      </div>}
    </div>
  );
}

/* --------------------------------- la vista --------------------------------- */

type Orden = "exigentes" | "peores" | "tiempo";
/*
| 27/12/2026 (análisis y fútbol: «la más exigente dura 3,1 s y sale ×2,1 su mejor minuto»):
| las jugadas de menos de MIN_EXIGENTE s siguen en la lista, pero no encabezan «Más
| exigentes» ni entran en sus rótulos; y «× su mejor minuto» sólo con MIN_VECES s o más.
*/
const MIN_EXIGENTE = 8;
const MIN_VECES = 30;
const larga = (x: { dura: number }) => x.dura >= MIN_EXIGENTE;
const porExigencia = (a: { dura: number; equipo: { hmldMin: number } }, b: { dura: number; equipo: { hmldMin: number } }) => Number(larga(b)) - Number(larga(a)) || b.equipo.hmldMin - a.equipo.hmldMin;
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
    if (orden === "exigentes") l.sort(porExigencia);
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
  const top = lista.filter(larga).sort((a, b) => b.equipo.hmldMin - a.equipo.hmldMin)[0];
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
  | cada fase, frente a la media de los 3 últimos partidos con GPS antes de este (refEquipo, 29/12/2026).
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
    const caras = td.filter(larga).sort((a, b) => b.equipo.hmldMin - a.equipo.hmldMin).slice(0, 8);
    if (!caras.length) return null;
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
      /* 16/12/2026 (jueces: «cada tarjeta con la media de los otros partidos y su rango»): la carga alta de TODO el tiempo de esa fase (el resumen del índice), hoy frente a sus 3 últimos partidos con GPS (29/12/2026). */
      const hoyFase = filaHoy?.momentos?.[f]?.hmldMin ?? null;
      const ref = refEquipo(todosIdx, p.partido, (c) => c.momentos?.[f]?.hmldMin);
      return { f, n: xs.length, coste, malas: xs.filter(malo).length, peor: peor ? { t: DESENLACE[peor].t, n: xs.filter((x) => x.desenlace === peor).length } : null, hoyFase, ref };
    })
    .filter((x): x is NonNullable<typeof x> => x != null);
  /* 16/12/2026 (jueces: «"Las 8 primeras de 56" no dice nada»): el título de la galería, con su conclusión. */
  const enVista = lista.slice(0, cuantas);
  const malasVista = enVista.filter(malo).length;
  const tituloGaleria = `${orden === "exigentes" ? `Las ${enVista.length} más exigentes` : orden === "peores" ? `Las ${enVista.length} de peor final` : `${enVista.length} jugadas por minuto`}${lista.length > enVista.length ? ` de ${lista.length}` : ""}: ${malasVista ? `${malasVista} ${malasVista === 1 ? "acabó" : "acabaron"} mal` : "ninguna acabó mal"}`;
  /* 16/12/2026 (jueces: «“Las 10 más caras →” con su conclusión»). */
  const caras10 = lista.filter(larga).sort((a, b) => b.equipo.hmldMin - a.equipo.hmldMin).slice(0, 10);
  const malas10 = caras10.filter(malo);
  const reparto10 = Object.entries(malas10.reduce<Record<string, number>>((a, x) => ((a[textoFin(x)] = (a[textoFin(x)] ?? 0) + 1), a), {})).sort((a, b) => b[1] - a[1]);
  const textoCaras = caras10.length
    ? `Las ${caras10.length} más caras: ${malas10.length ? `${malas10.length} acaban mal (${reparto10.map(([t, n]) => `${n} en ${t.toLowerCase()}`).join(", ")})` : "ninguna acaba mal"} →`
    : "";
  /*
  | QUÉ ENTRENAMOS TRAS LAS MÁS EXIGENTES (16/12/2026, jueces: «una tarea que mida la
  | reacción en los 10 s tras perder, con el objetivo de la mediana de HMLD tras
  | pérdida de los otros partidos»). Hoy: la carga alta de todo el tiempo «tras
  | perder» del resumen del índice; la referencia, la mediana de los 3 últimos partidos
  | con GPS antes de este (29/12/2026, como los preparadores; antes, de todos los demás). Respeta el interruptor «Qué entrenar».
  */
  const reaccion = (() => {
    const hoy = filaHoy?.momentos?.transDef?.hmldMin ?? null;
    const xs = ultimosAntes(todosIdx, p.partido)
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
      {/*
      | Rediseño visual (16/12/2026, jueces: «9 líneas de texto arriba»): un titular de una
      | línea y tres tarjetas de fase (cifra grande, anillo del % que acabó mal y la marca de
      | la media de sus 3 últimos partidos con GPS); todo lo demás, al ⓘ.
      */}
      <section className="rounded-2xl border border-white/10 bg-gradient-to-br from-white/[0.05] to-transparent p-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">
            Jugadas · {todas.length}
            {/* 3.ª vuelta (16/12/2026, jueces: «“m/min de carga alta” repetido en las tres tarjetas»): la unidad, una sola vez en el título del bloque. */}
            {resumenMomentos.length > 0 && <span className="ml-2 normal-case tracking-normal text-white/60">· cifras en m/min de carga alta</span>}
          </p>
          <InfoTip etiqueta="Cómo se leen las jugadas">
            <span className="block">{todas.length} tramos de balón en juego con el GPS de los nuestros.</span>
            {malas ? <span className="mt-1.5 block">Cómo acabaron mal: {[...new Set(lista.filter(malo).map(textoFin))].join(", ").toLowerCase()}.</span> : null}
            {refFase ? <span className="mt-1.5 block">{refFase}.</span> : null}
            {top ? (
              <span className="mt-1.5 block">
                La más cara, la del {enMinuto(top)}: {fmt(top.equipo.hmldMin, 1)} m/min de carga alta por jugador{mediaCarga != null ? `, frente a ${fmt(mediaCarga, 1)} de media en las ${lista.length} (mediana ${fmt(medianaCarga ?? 0, 1)})` : ""}.
              </span>
            ) : null}
            {fisica ? (
              <span className="mt-1.5 block">
                {fisica.t} {fisica.c}
              </span>
            ) : null}
            <span className="mt-1.5 block">
              Tarjetas: la cifra es la carga alta (HMLD por jugador de campo y minuto) de todo el tiempo de esa fase, la misma que Equipo (no la media de las jugadas, que da otra cifra); el anillo, el % de sus jugadas que acabó mal, dudosas fuera. La barra de debajo, esa cifra con la banda del rango y la marca de la media {textoRefEquipo(resumenMomentos.find((m) => m.ref)?.ref ?? null) || "de sus 3 últimos partidos con GPS"}. Toca una para verlas. «Más exigentes» y «Las más caras» dejan atrás las jugadas de menos de {MIN_EXIGENTE} s (siguen en la lista): en unos segundos cualquier ritmo sale altísimo.
            </span>
            {notaDudosas ? <span className="mt-1.5 block">{notaDudosas}.</span> : null}
            {notaPresion ? <span className="mt-1.5 block">{notaPresion}.</span> : null}
          </InfoTip>
          <span className="ml-auto flex flex-wrap gap-1.5 text-xs">
            {textoCaras && (
              <button type="button" onClick={verCaras} title={textoCaras} className="inline-flex min-h-[32px] items-center rounded-lg border border-[#C8A96B]/45 px-2.5 font-semibold text-white hover:border-[#C8A96B]">
                Las {caras10.length} más caras →
              </button>
            )}
            {unaFase && entrenar && (
              <Link href="/microcycles" className="inline-flex min-h-[32px] items-center rounded-lg border border-white/15 px-2.5 text-white/80 hover:border-white/30">
                Al microciclo →
              </Link>
            )}
            {unaFase && (
              <Link href={p.rival ? hrefPlanRival(p.rival) : "/match-preparation"} className="inline-flex min-h-[32px] items-center rounded-lg border border-white/15 px-2.5 text-white/80 hover:border-white/30">
                Plan de partido →
              </Link>
            )}
          </span>
        </div>
        <p className="mt-1 text-lg font-semibold leading-snug text-white sm:text-xl">
          {faseTxt}: {malas ? `${malas} de ${lista.length} ${malas === 1 ? "acabó" : "acabaron"} mal (${Math.round((100 * malas) / Math.max(1, lista.length))} %)` : `ninguna de las ${lista.length} acabó mal`}
        </p>
        {resumenMomentos.length > 0 && (
          <div className="mt-3 grid grid-cols-1 gap-2 min-[480px]:grid-cols-3">
            {resumenMomentos.map((m) => {
              const pctMal = Math.round((100 * m.malas) / Math.max(1, m.n));
              const tope = Math.max(m.hoyFase ?? 0, m.ref?.max ?? 0) * 1.1 || 1;
              const x = (v: number) => `${Math.min(100, (v / tope) * 100)}%`;
              return (
                <button
                  key={m.f}
                  type="button"
                  onClick={() => {
                    setFases(new Set([m.f]));
                    setDesenlace("");
                    setSelPedida(null);
                  }}
                  aria-pressed={unaFase === m.f}
                  title={`${m.n} jugadas · ${m.peor ? `peor final: ${m.peor.t.toLowerCase()} (${m.peor.n})` : "ninguna acabó mal"}${m.hoyFase != null && m.ref ? ` · todo el tiempo de la fase: ${fmt(m.hoyFase, 1)} m/min hoy; otros ${m.ref.n}: ${fmt(m.ref.media, 1)} (de ${fmt(m.ref.min, 1)} a ${fmt(m.ref.max, 1)})${m.ref.tendencia ? " · tendencia" : ""}` : ""}`}
                  className={`relative overflow-hidden rounded-xl border px-3 py-2.5 text-left transition hover:bg-white/[0.04] ${unaFase === m.f ? "border-white/30 bg-white/[0.05]" : "border-white/10"}`}
                >
                  <span aria-hidden className="absolute inset-y-0 left-0 w-1" style={{ background: COLOR[m.f] }} />
                  <span className="block font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-white/55">
                    {NOMBRE[m.f]} · {m.n}
                  </span>
                  <span className="mt-1.5 flex items-center gap-3">
                    <span className="flex shrink-0 flex-col items-center">
                      <Anillo pct={pctMal} color={ESTADO.mal} tam={54} grosor={6} dentro={<span className="text-xs">{pctMal} %</span>} etiqueta={`${m.malas} de ${m.n} ${m.malas === 1 ? "acabó" : "acabaron"} mal`} />
                      <span className="mt-0.5 whitespace-nowrap text-[11px] text-white/65">acaban mal · {m.malas} de {m.n}</span>
                    </span>
                    {/* 27/12/2026 (análisis y fútbol: «48,0 aquí y 50,0 en Equipo; la conclusión se invierte»): la cifra de todo el tiempo de la fase, la misma que Equipo. */}
                    <span className="min-w-0">
                      <span className="block font-mono text-3xl font-bold leading-none tabular-nums text-white">{fmt(m.hoyFase ?? m.coste, 1)}</span>
                      <span className="mt-0.5 block text-[11px] leading-tight text-white/65">m/min de carga alta</span>
                    </span>
                  </span>
                  {m.hoyFase != null && m.ref ? (
                    <span className="relative mt-2.5 block h-1.5 rounded-full bg-white/[0.08]" aria-hidden>
                      <span className="absolute inset-y-0 rounded-full bg-white/[0.12]" style={{ left: x(m.ref.min), width: `calc(${x(m.ref.max)} - ${x(m.ref.min)})` }} />
                      <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: x(m.hoyFase), background: COLOR[m.f] }} />
                      <span className="absolute -inset-y-1 w-0.5 rounded bg-white/75" style={{ left: x(m.ref.media) }} />
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        )}
        {/* 11/12/2026 (jueces): en el móvil, plegado tras el titular para que el campo suba. */}
        {unaFase && entrenar && (
          <details key={estrecho ? "m" : "o"} open={!estrecho} className="group mt-2 text-sm text-white/75 [&_summary::-webkit-details-marker]:hidden">
            <summary className="cursor-pointer list-none text-[#C8A96B] sm:hidden">
              <b>Qué entrenamos</b> <span className="group-open:hidden">▾</span>
              <span className="hidden group-open:inline">▴</span>
            </summary>
            <p>
              <b className="text-[#C8A96B] max-sm:hidden">Qué entrenamos:</b> {ENTRENAMOS[unaFase]} {objetivo && <span className="text-white/60">{objetivo}</span>}
            </p>
          </details>
        )}
      </section>
      {/* 05/12/2026 (expertos): los filtros, pegados arriba al bajar por la lista (fuera de la tarjeta: con overflow-hidden no se pegan).
          Rediseño visual (16/12/2026, jueces: «se ve como un formulario»): una barra de Segmentos; la fase, con su punto de color (nada de rojo de error). */}
      <div style={{ top: "calc(var(--alto-cabecera, 0px) + 3.1rem)" }} className="sticky z-10 -mx-4 bg-[#0B0F14]/95 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-10 lg:px-10">
        {/* 14/12/2026 (análisis y marketing, móvil): los filtros, plegados tras un botón en el móvil; en el ordenador, a la vista. */}
        <button type="button" onClick={() => setFiltrosMovil((x) => !x)} aria-expanded={filtrosMovil} className="flex min-h-[40px] w-full items-center gap-2 text-left text-sm text-white/80 sm:hidden">
          <span aria-hidden className="h-4 w-1 rounded-full" style={{ background: unaFase ? COLOR[unaFase] : "#8A94A6" }} />
          <span className="min-w-0 flex-1 truncate">
            Filtros: {lado === "CON" ? "con balón" : lado === "SIN" ? "sin balón" : "todo"} · {unaFase ? NOMBRE[unaFase] : "todas sus fases"}
            {desenlace || jugador || conDudosas ? " · con más filtros" : ""}
          </span>
          <span className="font-mono text-xs tabular-nums text-white/55">{lista.length}</span>
          <span className="text-white/50">{filtrosMovil ? "▾" : "▸"}</span>
        </button>
        {/* 2.ª vuelta (16/12/2026, jueces: «quitar un nivel de filtros»); 3.ª vuelta: lado, fase, orden y «Más filtros» (final, jugador y dudosas) en un solo renglón que salta si no cabe. */}
        <div className={`${filtrosMovil ? "flex" : "hidden"} flex-col gap-2 pt-1 sm:flex sm:pt-0`}>
          <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Segmentos<"CON" | "SIN" | "TODAS">
            etiqueta="Lado"
            pequeño
            valor={lado}
            onCambia={(v) => {
              setFases(new Set(FASE_URL[v]));
              setSelPedida(null);
              setDesenlace("");
            }}
            opciones={[
              { k: "SIN", t: "Sin balón", n: FASE_URL.SIN.reduce((n, f) => n + cuenta(f), 0) },
              { k: "CON", t: "Con balón", n: FASE_URL.CON.reduce((n, f) => n + cuenta(f), 0) },
              { k: "TODAS", t: "Los dos", n: todas.length },
            ]}
          />
          <Segmentos<Fase | "">
            etiqueta="Fase dentro del lado"
            pequeño
            valor={unaFase ?? ""}
            onCambia={(v) => {
              setFases(new Set(v ? [v] : fasesDelLado));
              setSelPedida(null);
              /* El final elegido puede no existir en las fases nuevas: se quita para no dejar la lista vacía sin decir por qué. */
              setDesenlace("");
            }}
            opciones={[
              { k: "" as const, t: "Todas", n: fasesDelLado.reduce((n, f) => n + cuenta(f), 0) },
              ...fasesDelLado.map((f) => ({
                k: f,
                t: (
                  <>
                    <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: COLOR[f] }} />
                    {NOMBRE[f]}
                  </>
                ),
                n: cuenta(f),
              })),
            ]}
          />
          {/* 3.ª vuelta (16/12/2026, jueces: «los filtros en tres filas»): el orden, en el mismo renglón que el lado y la fase. */}
          <Segmentos<Orden>
            etiqueta="Orden"
            pequeño
            valor={orden}
            onCambia={(o) => {
              setOrden(o);
              setSelPedida(null);
            }}
            opciones={[
              { k: "exigentes", t: "Más exigentes" },
              { k: "peores", t: "Peor final" },
              { k: "tiempo", t: "Por minuto" },
            ]}
          />
          <Desplegable
            etiqueta="Más filtros: final, jugador y dudosas"
            lado="izquierda"
            ancho={300}
            boton={
              <>
                Más filtros
                {[desenlace, jugador, conDudosas].filter(Boolean).length ? <span className="rounded-full bg-[#C8A96B]/25 px-1.5 font-mono text-[10px] tabular-nums text-white">{[desenlace, jugador, conDudosas].filter(Boolean).length}</span> : null}
                <span aria-hidden className="text-white/50">▾</span>
              </>
            }
          >
            {() => (
              <div className="flex flex-col gap-2 p-1">
                <select
                  value={desenlace}
                  onChange={(e) => {
                    setDesenlace(e.target.value);
                    setSelPedida(null);
                  }}
                  className="min-h-[34px] w-full rounded-xl border border-white/10 bg-white/[0.03] px-2.5 text-[11px] font-medium text-white"
                  style={desenlace ? { boxShadow: "inset 0 0 0 1px rgba(200,169,107,0.55)" } : undefined}
                  aria-label="Cómo acabó la jugada (filtra)"
                >
                  <option value="">Final: cualquiera</option>
                  {desenlaces.map((d) => (
                    <option key={d} value={d}>
                      Final: sólo {(DESENLACE[d]?.t ?? d).toLowerCase()}
                    </option>
                  ))}
                </select>
                <select
                  value={jugador}
                  onChange={(e) => {
                    setJugador(e.target.value);
                    setSelPedida(null);
                  }}
                  className="min-h-[34px] w-full rounded-xl border border-white/10 bg-white/[0.03] px-2.5 text-[11px] font-medium text-white"
                  style={jugador ? { boxShadow: "inset 0 0 0 1px rgba(200,169,107,0.55)" } : undefined}
                  aria-label="Jugador"
                >
                  <option value="">Todos los jugadores</option>
                  {jugadoresDe.map((id) => (
                    <option key={id} value={id}>
                      {doc.jugadores[id].dorsal != null && doc.jugadores[id].dorsal !== "" ? `${doc.jugadores[id].dorsal}. ` : ""}
                      {doc.jugadores[id].nombre}
                    </option>
                  ))}
                </select>
                {nDudosas > 0 && (
                  <span title="Jugadas en las que la mayoría de acciones con balón de Opta son del otro equipo: Hudl y Opta no están de acuerdo en quién tenía el balón">
                    <Segmentos<"sin" | "con">
                      etiqueta="Jugadas dudosas"
                      pequeño
                      valor={conDudosas ? "con" : "sin"}
                      onCambia={(v) => {
                        setConDudosas(v === "con");
                        setSelPedida(null);
                      }}
                      opciones={[
                        { k: "sin", t: "Sin dudosas" },
                        { k: "con", t: "Con dudosas", n: nDudosas },
                      ]}
                    />
                  </span>
                )}
              </div>
            )}
          </Desplegable>
          <span className="ml-auto font-mono text-xs tabular-nums text-white/55 max-sm:hidden">{lista.length} jugadas</span>
          </div>
        </div>
      </div>

      {/* La línea del partido, pegada a los filtros (rediseño visual, 16/12/2026). */}
      <section className="rounded-2xl border border-white/10 bg-white/[0.03] px-3 pb-2 pt-2.5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-[11px] text-white/60">
          <span className="font-mono text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A96B]">Jugada a jugada</span>
          <InfoTip etiqueta="Cómo se lee la línea del partido">
            Una barra por minuto: la jugada más cargada de las elegidas en ese minuto. El alto, su carga alta por minuto (m/min, eje de la izquierda, desde 0); el color, cómo acabó; las bandas, la 1.ª y la 2.ª parte; rotuladas, las más cargadas (8 en el partido; 5 por parte en el móvil). Toca una barra para ver su jugada; si en ese minuto hay más, vuelve a tocarla para pasar a la siguiente. En el móvil, las dos partes van una encima de la otra, con la misma escala.
          </InfoTip>
          {(["mal", "bien", "ni"] as ClaseFin[]).map((k) => (
            <span key={k} className="inline-flex items-center gap-1.5">
              <span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: COLOR_FIN[k] }} />
              {NOMBRE_FIN[k]}
            </span>
          ))}
        </div>
        <LineaPartido todas={todas} visibles={visibles} sel={sel} elige={elige} />
      </section>

      {s ? (
        <div className="grid gap-4 xl:grid-cols-[1.7fr_1fr]">
          <BloqueKit
            className="max-sm:-mx-4 max-sm:rounded-none max-sm:border-x-0"
            titulo={mapa === "viva" ? `${enMinuto(s)} · ${NOMBRE[s.fase]}` : mapa === "carreras" ? "Todas las carreras rápidas" : "El camino del bloque"}
            info={
              mapa === "viva"
                ? "Los nuestros con su estela de 4 s (oro: a más de 21 km/h; rojo: sprint), el bloque y el balón de Opta (rojo: toque del rival). ← → jugada · espacio, pausa."
                : mapa === "carreras"
                  ? `Las de las ${lista.length} jugadas elegidas, del color de su fase; el grosor, sprint. Toca una para abrir su jugada.`
                  : "El centro de nuestros jugadores de campo: de dónde sale (punto blanco) y adónde llega; el color, cómo acabó."
            }
            accion={
              <Segmentos<Mapa>
                etiqueta="Campograma"
                pequeño
                valor={mapa}
                onCambia={setMapa}
                opciones={[
                  { k: "viva", t: "Jugada" },
                  { k: "carreras", t: "Carreras" },
                  { k: "bloque", t: "Bloque" },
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
          </BloqueKit>
          <Ficha s={s} doc={doc} p={p} nombres={nombres} abre={abre} pos={posEnLista} de={lista.length} todos={todosIdx} />
        </div>
      ) : (
        <Notice title="Ninguna jugada con estos filtros">Prueba con otra fase, quita el final o el jugador{nDudosas && !conDudosas ? ", o incluye las dudosas" : ""}.</Notice>
      )}

      {/* La galería. */}
      <div id="jugadas-galeria" className="scroll-mt-28" />
      {/* Rediseño visual (16/12/2026, jueces): los finales, en UNA barra apilada de tres colores (antes, tres filas de chips); el detalle de cada tramo, al pasar el ratón. */}
      <BloqueKit
        titulo="Las más exigentes"
        frase={tituloGaleria}
        info="En el orden elegido arriba. Los nuestros al empezar y el recorrido del balón; la cinta de arriba, el color de cómo acabó; debajo, el minuto y su carga alta por minuto (HMLD por jugador de campo), y quién más cargó. Toca una para verla arriba. La barra: cómo acabaron las jugadas a la vista; mal = remate, área, gol en contra o pérdida (menos, mejor); bien = robo, remate, llegada al área (más, mejor)."
      >
        {lista.length > 0 && (
          <div className="mb-3">
            <div className="flex h-7 w-full overflow-hidden rounded-lg" role="img" aria-label="Cómo acabaron las jugadas a la vista">
              {(["mal", "bien", "ni"] as ClaseFin[]).map((k) => {
                const xs = lista.filter((x) => claseFin(x) === k);
                if (!xs.length) return null;
                const pc = Math.round((xs.length / lista.length) * 100);
                const reparto = Object.entries(xs.reduce<Record<string, number>>((a, x) => ((a[textoFin(x)] = (a[textoFin(x)] ?? 0) + 1), a), {})).sort((a, b) => b[1] - a[1]);
                return (
                  <span
                    key={k}
                    className="flex min-w-0 items-center justify-center px-1.5 font-mono text-[11px] font-bold tabular-nums text-white"
                    style={{ width: `${(xs.length / lista.length) * 100}%`, background: `color-mix(in srgb, ${COLOR_FIN[k]} 55%, transparent)` }}
                    title={`${NOMBRE_FIN[k]}: ${xs.length} de ${lista.length} (${pc} %) · ${reparto.map(([t, n]) => `${t} ${n}`).join(", ")}`}
                  >
                    <span className="truncate">{pc >= 8 ? `${pc} %` : ""}</span>
                  </span>
                );
              })}
            </div>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] text-white/60">
              {(["mal", "bien", "ni"] as ClaseFin[]).map((k) => {
                const n = lista.filter((x) => claseFin(x) === k).length;
                return n ? (
                  <span key={k} className="inline-flex items-center gap-1.5">
                    <span aria-hidden className="h-2 w-2 rounded-sm" style={{ background: COLOR_FIN[k] }} />
                    {NOMBRE_FIN[k]} <b className="font-mono tabular-nums text-white/85">{n}</b>
                  </span>
                ) : null;
              })}
            </div>
          </div>
        )}
        <div className="grid grid-cols-1 gap-2 min-[480px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
          {lista.slice(0, cuantas).map((x) => (
            <div key={x.i} className={`overflow-hidden rounded-xl border transition hover:-translate-y-0.5 ${x.i === sel ? "border-[#C8A96B]" : "border-white/10"}`}>
            <span aria-hidden className="block h-1.5" style={{ background: COLOR_FIN[claseFin(x)] }} />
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
              <span className="flex items-baseline justify-between gap-1 px-2 pb-0.5 pt-1.5">
                <span className="text-sm font-semibold text-white">
                  {enMinuto(x)}
                  {x.dudosa ? <span className="ml-1 text-white/60" title="Dudosa: Opta y Hudl no coinciden en quién tenía el balón">?</span> : null}
                </span>
                <span className="font-mono tabular-nums text-white" title="Carga alta (HMLD) por jugador de campo y minuto">
                  <span className="text-2xl font-bold leading-none">{fmt(x.equipo.hmldMin, 1)}</span>
                  <span className="ml-0.5 text-[10px] text-white/50">m/min</span>
                </span>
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
              <b className="text-white">Objetivo:</b> hoy {fmt(reaccion.hoy, 1)} m/min → ≥ {fmt(reaccion.med, 1)} m/min, la mediana de sus {reaccion.n} últimos partidos con GPS (de {fmt(reaccion.min, 1)} a {fmt(reaccion.max, 1)}).
            </p>
            <LlevarAlMicrociclo
              className="mt-2"
              texto={`MD-4 · Tras perder: ${ENTRENAMOS.transDef} Qué contar: carga alta (HMLD) por jugador y minuto en los 10 s tras cada pérdida. Objetivo: ≥ ${fmt(reaccion.med, 1)} m/min (mediana de sus ${reaccion.n} últimos partidos con GPS; hoy ${fmt(reaccion.hoy, 1)}).`}
            />
          </div>
        )}
      </BloqueKit>
      <details className="text-xs text-white/50 [&_summary::-webkit-details-marker]:hidden">
        <summary className="cursor-pointer list-none text-white/55 hover:text-white/80">Cómo se cortan las jugadas ▾</summary>
        <p className="mt-1.5">
        Del rival no hay GPS: sólo se pinta el balón (Opta). Jugada = tramo seguido de balón en juego con la misma fase, de 4 s o más. Las transiciones son los 10 s tras un robo o una pérdida cuya nueva posesión dura 3 s o más; por eso «Tras robar» y «Tras perder» cuadran con las recuperaciones y pérdidas en juego de arriba. Carga alta = HMLD (potencia de más de 25,5 W/kg) por jugador de campo y minuto. El GPS se equivoca unos {fmt(Math.max(...p.relojes.gpsOpta.map((r) => r.err)), 1)} m: no leas distancias de menos de 5 m.
        </p>
      </details>
    </div>
  );
}

const ITEM_MENU = "flex min-h-[36px] w-full items-center gap-2 rounded-lg px-2.5 text-left text-xs text-white/80 hover:bg-white/[0.06]";

function Ficha({ s, doc, p, nombres, abre, pos, de, todos }: { s: Secuencia; doc: DocSecuencias; p: PartidoCondicional; nombres: Record<string, string>; abre: (id: string) => void; pos: number; de: number; todos: FilaIndice[] }) {
  const d = DESENLACE[s.desenlace];
  const [b0, b1] = s.bloque;
  const top = Object.entries(s.carga)
    .filter(([id]) => doc.jugadores[id]?.puesto !== "Goalkeeper")
    .sort((a, b) => b[1][2] - a[1][2])
    .slice(0, 5);
  const maxH = Math.max(1, ...top.map(([, c]) => c[2]));
  /* 16/12/2026 (jueces): el ritmo de los que más cargan en la jugada frente al de su mejor minuto de la temporada: ritmo con ritmo (m/min), no 10 s contra 60. Rediseño visual: en su columna «× su mejor minuto». */
  const veces = (id: string, c: [number, number, number, number, number]) => {
    const mx = maxJugador(todos, doc.jugadores[id]?.id ?? id, (j) => j.pico.m1);
    if (!mx || !(mx.v > 0) || !(s.dura >= MIN_VECES)) return null;
    const ritmo = (c[0] / s.dura) * 60;
    return { k: ritmo / mx.v, ritmo, mx };
  };
  const minQuien = (() => {
    if (!top[0]) return null;
    const jg = p.jugadores.find((x) => x.playerId === (doc.jugadores[top[0][0]]?.id ?? top[0][0]));
    return jg?.momentos?.total.min ?? null;
  })();
  const fin = claseFin(s);
  return (
    <section className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4" aria-label="La jugada">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-white/55">
            <span aria-hidden className="mr-1.5 inline-block h-2 w-2 rounded-full align-middle" style={{ background: COLOR[s.fase] }} />
            {NOMBRE[s.fase]} · {s.parte}.ª parte
          </p>
          <p className="font-mono text-4xl font-bold leading-none tabular-nums text-white">{enMinuto(s)}</p>
          <p className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <Pastilla color={COLOR_FIN[fin]} titulo={d?.t}>
              {textoFin(s)} · {fmt(s.dura, 1)} s
            </Pastilla>
            {s.dudosa && (
              <Pastilla color={ESTADO.alto} titulo="Dudosa: la mayoría de las acciones con balón de Opta en estos segundos son del otro equipo. Hudl y Opta no coinciden en quién tenía el balón; mírala en el vídeo antes de usarla.">
                Dudosa
              </Pastilla>
            )}
            {/* 11/12/2026 (jueces: «Fettal, con 20′»): con menos de 45′ en el partido, su carga es tendencia. */}
            {minQuien != null && minQuien < 45 ? <Pastilla color={ESTADO.alto}>quien más carga jugó {fmt(minQuien)}′: tendencia</Pastilla> : null}
          </p>
        </div>
        <span className="font-mono text-xs tabular-nums text-white/45">
          {pos + 1} / {de}
        </span>
      </div>
      {/* 04/12/2026 (expertos): junto a la jugada, las pérdidas del partido en vídeo y la ficha de quien más carga. */}
      {/*
      | 2.ª vuelta (16/12/2026, jueces: «4 botones apilados antes de las cifras»): el vídeo
      | de Opta a la vista y lo demás (la pérdida en Robos, pérdidas y faltas; la ficha de
      | quien más carga) en un solo menú a su lado. El vídeo no va dentro del menú: abre
      | su propio visor y el menú, al cerrarse, se lo llevaría.
      */}
      <div className="flex flex-wrap items-center gap-1">
        <VideoOpta evento={{ partido: p.partido, fecha: p.fecha, parte: s.parte, segundo: s.video }} etiqueta={s.videoExacto === false ? "▶ Vídeo (segundo aproximado)" : "▶ Ver el vídeo"} descripcion={`${NOMBRE[s.fase]}, ${enMinuto(s)}`} />
        <Desplegable etiqueta="Más vídeo y enlaces de esta jugada" lado="izquierda" ancho={260} boton={<span aria-hidden>▾</span>}>
          {(cierra) => (
            <div className="flex flex-col">
              <Link
                href={enlaceConPartido("/laboratorio/perdidas", { fecha: String(p.fecha).slice(0, 10), rival: p.rival })}
                title={s.fase === "transDef" ? `Esta pérdida (${enMinuto(s)}) en Robos, pérdidas y faltas, con este partido abierto` : `Robos, pérdidas y faltas con este partido abierto; esta jugada es la del ${enMinuto(s)}`}
                className={ITEM_MENU}
                role="menuitem"
                onClick={cierra}
              >
                {s.fase === "transDef" ? "Esta pérdida en vídeo" : "Pérdidas en vídeo"}
              </Link>
              {top[0] && doc.jugadores[top[0][0]] && (
                <Link href={hrefJugador("ficha", { nombre: doc.jugadores[top[0][0]].nombre })} className={ITEM_MENU} role="menuitem" onClick={cierra} title="Ficha individual de quien más carga en la jugada">
                  Ficha de {nombres[top[0][0]]}
                </Link>
              )}
            </div>
          )}
        </Desplegable>
      </div>
      {/* Rediseño visual (16/12/2026, jueces): cuatro cifras héroe; las unidades, al pasar el ratón. */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-2 2xl:grid-cols-4">
        {(
          [
            ["Carga alta", fmt(s.equipo.hmldMin, 1), "m/min", "Carga alta (HMLD) por jugador de campo y minuto"],
            ["Ritmo", fmt(s.equipo.mMin), "m/min", "Metros por minuto por jugador de campo"],
            ["HSR", fmt(s.equipo.hsr), "m", "Metros a más de 21 km/h, entre todos"],
            ["Sprints", fmt(s.equipo.sprints), "", "Carreras con 1 s o más a más de 24 km/h, entre todos"],
          ] as const
        ).map(([t, v, u, ti]) => (
          <div key={t} className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2" title={ti}>
            <p className="font-mono text-[10px] font-bold uppercase tracking-[0.16em] text-white/50">{t}</p>
            <p className="font-mono text-3xl font-bold leading-tight tabular-nums text-white">
              {v}
              {u ? <span className="ml-1 text-xs font-normal text-white/50">{u}</span> : null}
            </p>
          </div>
        ))}
      </div>
      {top.length > 0 && (
        <div>
          {/* 16/12/2026 (jueces: «49 m arriba y 64 m abajo parecen chocar»): cada cifra dice qué metros son. */}
          {/* 2.ª vuelta (16/12/2026, jueces): las cifras en chip y la columna «× su mejor minuto» con su título; la barra, en oro (lo nuestro), no en el rojo de la fase. */}
          <div className="mb-1 grid grid-cols-[6rem_minmax(0,1fr)_3.5rem_4.75rem] items-end gap-2 font-mono text-[10px] font-bold uppercase leading-tight tracking-[0.1em] text-white/50">
            <span>Quién más carga</span>
            <span />
            <span className="text-right" title="Metros de carga alta (HMLD) en la jugada">m alta</span>
            <span className="text-right" title={`Su ritmo en la jugada (m/min) frente al de su mejor minuto de la temporada; sólo en jugadas de ${MIN_VECES} s o más (en unos segundos el múltiplo no dice nada)`}>{s.dura >= MIN_VECES ? "× su mejor minuto" : ""}</span>
          </div>
          <ul className="space-y-1">
            {top.map(([id, c]) => {
              const v = veces(id, c);
              return (
                <li key={id} className="grid grid-cols-[6rem_minmax(0,1fr)_3.5rem_4.75rem] items-center gap-2 text-sm">
                  <button type="button" onClick={() => abre(doc.jugadores[id]?.id ?? id)} className="truncate text-left text-white/85 hover:text-[#C8A96B]" title={`Abrir a ${doc.jugadores[id]?.nombre}`}>
                    {nombres[id]}
                  </button>
                  <span className="h-2.5 rounded-full bg-white/10" title={`Punta ${fmt(c[3])} km/h`}>
                    <span className="block h-2.5 rounded-full" style={{ width: `${(c[2] / maxH) * 100}%`, background: ORO, opacity: 0.75 }} />
                  </span>
                  <span className="justify-self-end rounded-md border border-white/12 bg-white/[0.06] px-1.5 py-0.5 font-mono text-xs font-bold tabular-nums text-white">{c[2]}</span>
                  <span
                    className="justify-self-end rounded-md border px-1.5 py-0.5 font-mono text-xs font-bold tabular-nums text-white"
                    style={v ? { borderColor: `${v.k >= 1 ? ESTADO.alto : ESTADO.neutro}66`, background: `${v.k >= 1 ? ESTADO.alto : ESTADO.neutro}1F` } : { borderColor: "transparent" }}
                    title={v ? `${fmt(c[0])} m en ${fmt(s.dura)} s = ${fmt(v.ritmo)} m/min; su mejor minuto de la temporada, ${fmt(v.mx.v)} m/min${v.mx.jornada != null ? ` (J${v.mx.jornada})` : ""}. Unos segundos siempre salen más rápidos que un minuto entero: dice cuánto apretó, no que bata su pico.` : undefined}
                  >
                    {v ? `×${fmt(v.k, 1)}` : ""}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {b0 && b1 && (
        /* 2.ª vuelta (16/12/2026, jueces): «El bloque», plegado; al abrirlo, tres cifras de → a, sin frase. */
        <details className="group text-sm text-white/65 [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-white/50 hover:text-white/80">
            <ChevronRight size={12} aria-hidden className="transition group-open:rotate-90" /> El bloque
          </summary>
          <div className="mt-2 grid grid-cols-3 gap-1.5" title="De cómo empieza a cómo acaba la jugada, en metros">
            {(
              [
                ["Altura", b0.altura, b1.altura, "La línea más atrasada, a cuántos metros de nuestra portería"],
                ["Largo", b0.longitud, b1.longitud, "Del más atrasado al más adelantado de los de campo"],
                ["Ancho", b0.anchura, b1.anchura, "De banda a banda entre los de campo"],
              ] as const
            ).map(([t, a, b, ti]) => (
              <div key={t} className="min-w-0 rounded-lg border border-white/10 bg-white/[0.02] px-2 py-1.5" title={ti}>
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-white/50">{t}</p>
                <p className="font-mono text-sm font-bold tabular-nums text-white">
                  {a}
                  <span className="text-white/45"> → </span>
                  {b}
                  <span className="ml-0.5 text-[10px] font-normal text-white/50">m</span>
                </p>
              </div>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}
