"use client";

/*
|--------------------------------------------------------------------------
| POST PARTIDO DEL CONDICIONAL (05/12/2026 · informe «top», 07/12/2026)
|--------------------------------------------------------------------------
|
| El analista (05/12): «una sección post partido: el equipo completo en una
| slide y luego una slide por jugador, con lo colectivo y lo condicional en
| esa sinergia; en la plataforma y exportando a PDF con un clic».
| El analista (07/12): «aprovecha la evolución de la sección de condicional
| para que el informe sea top top top con todo, el individual y el del equipo».
|
| - Dos láminas de equipo: «El partido en una mirada» (titular con conclusión,
|   el partido frente a nuestra media y a la jornada anterior por momentos, el
|   duelo de Opta, quién sostuvo el esfuerzo, el ritmo en tramos de 5′ con la
|   posesión de Opta, goles y cambios) y «Sin balón y con balón · qué
|   entrenamos» (acciones frente a la media, rupturas con su velocidad, la
|   presión tras pérdida, la forma con el GPS y tres conclusiones con su tarea
|   medible y su día MD-n).
| - Una por jugador: foto, una frase en su idioma, sus acciones en el campo,
|   su partido frente a su media y a su línea por momentos, con y sin balón,
|   minuto a minuto, su temporada jornada a jornada y una tarea medible. Ficha,
|   seguimiento, vídeo y «Llevar al microciclo», debajo y fuera del PDF.
| - Rigor: media de menos de 3 jornadas o momento de menos de 10′ = tendencia
|   (atenuado y dicho); cada cifra con su base; lo que no tiene dato no se
|   nombra; GPS no fiable fuera de las medias (y dicho); porteros aparte.
| - Láminas de 1600 × 900 con colores fijos en `style` (el modo día no las
|   traduce). En el móvil (menos de 640 px) la misma lámina se recoloca en una
|   columna de 480 px escalada al ancho: a 390 px se lee. «Presentar», la
|   lámina entera.
| - PDF: sólo se montan las láminas que se exportan, una foto por hoja con
|   `capturaNodo` (iPad/Safari incluidos) y las fuentes incrustadas una vez.
| - Las medias: las otras jornadas (como mucho 10, las más recientes) se bajan
|   aquí, una vez (useDocsOpta, con su caché). Cuentas en lib/condicional-post.ts.
*/

import { createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Download, Expand, ListChecks, Loader2 } from "lucide-react";

import { usePestanaUrl } from "@/components/analisis/Pestanas";
import { EnlaceVista, useEstrecho } from "@/components/condicional/utiles";
import { EnlacesJugador } from "@/components/individual/EnlacesJugador";
import { LlevarAlMicrociclo } from "@/components/microciclo/LlevarAlMicrociclo";
import { VideoOpta } from "@/components/opta/VideoOpta";
import { useTheme } from "@/components/theme-provider";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { aviso, enPalabras } from "@/lib/avisos";
import { capturaNodo, fuentesIncrustadas, fuentesListas, respira } from "@/lib/export/captura";
import { apodo, descarga, esperaFotos } from "@/lib/export/lienzos";
import { getPlayerImage } from "@/lib/playerImages";
import { urlPostDelPartido } from "@/lib/post-partido";
import { partidoDe, type DocPartido, type Ev, type Lado, type Partido } from "@/lib/sala/modelo";
import { HX, HY, PUESTO_ES, deCampo, docPartidoCondicional, fmt, nombresCortos, type ClaveMomento, type FilaIndice, type JugadorCondicional, type PartidoCondicional } from "@/lib/condicional";
import {
  MIN_JORNADAS,
  TIROS,
  accionesEquipo,
  accionesFrente,
  accionesJugador,
  baseDelInforme,
  caidaJugador,
  centroHuella,
  conclusionesEquipo,
  concedidoPorFase,
  etiquetaJornadas,
  fraseJugador,
  latido,
  marcasRitmo,
  mediaAcciones,
  minutosJugador,
  momentosEquipo,
  momentosJugador,
  motivoGps,
  optaPorJugador,
  pctDif,
  perfilFisico,
  refFirme,
  posesionPor15,
  resumenEquipo,
  ritmo5,
  sostuvieron,
  suaviza,
  tareaJugador,
  temporadaJugador,
  titularEquipo,
  type AccEquipo,
  type Conclusion,
  type FilaEquipo,
  type FilaJugador,
  type MetaTarea,
  type OptaJugador,
  type Pista,
  type Tramo5,
} from "@/lib/condicional-post";

/* ------------------------------------------------------------------ */
/*  LÁMINA                                                             */
/* ------------------------------------------------------------------ */

const W = 1600;
const H = 900;
/** En el móvil, la lámina se recoloca en una columna de este ancho y se escala al hueco (390 px → ×0,75). */
const W_MOVIL = 480;
/** Ancho útil de un gráfico dentro de una tarjeta en la columna del móvil. */
const A_MOVIL = 412;
/*
| Dos paletas (analista, 08/12/2026: «que se vea como la app en modo día o
| noche según se tenga puesto»). La lámina y su PDF siguen el tema de la app.
| La clara la propusieron los jueces: texto ≥ 7:1, secundario ≥ 4,5:1 sobre
| blanco; el oro de texto oscurecido (el #C8A96B no llega a 2,5:1 en blanco)
| y el oro claro sólo en rellenos.
*/
const OSCURO = {
  fondo: "#060A11",
  fondoLamina: "radial-gradient(1200px 600px at 85% -10%, rgba(200,169,107,0.10), transparent 60%), radial-gradient(900px 500px at -10% 110%, rgba(79,143,232,0.10), transparent 60%), #060A11",
  tarjeta: "rgba(255,255,255,0.035)",
  borde: "rgba(255,255,255,0.09)",
  sombra: "none",
  texto: "#EEF2F7",
  suave: "#A9B4C4",
  tenue: "#7D889A",
  oro: "#C8A96B",
  azul: "#4F8FE8",
  azulClaro: "#9CC0FF",
  naranja: "#F08A3C",
  verde: "#3CCB7F",
  verdeTexto: "#7BE3AA",
  rojo: "#E5484D",
  rojoArea: "#FF5A4E",
  rojoLinea: "#FF7A6E",
  violeta: "#8E7CF0",
  tendencia: "#D95F02",
  cesped: "#0D1A14",
  cesped2: "#0F1F18",
  linea: "rgba(255,255,255,0.22)",
  /** «El color de la tinta» en rgb, para los velos: rgba(${C.ink}, a). */
  ink: "255,255,255",
  /** Rótulos sobre el campo (con su borde, `halo`). */
  rotulo: "#FFFFFF",
  halo: "#060A11",
  mEquipo: "#AEB8C8",
  mLinea: "#A594FF",
  mMedia: "#FFFFFF",
  tipo: { R: "#4F8FE8", A: "#8E7CF0", L: "#2EC4B6", S: "#7FB3F0", C: "#C8A96B", P: "#F08A3C", Q: "#E5484D" } as Record<string, string>,
  vel: [
    [79, 143, 232],
    [200, 169, 107],
    [229, 72, 77],
  ],
  /** siempre-oscuro (05/12/2026): sin ella, el modo día traducía el oro escrito en línea. */
  clase: "siempre-oscuro",
};
type Paleta = typeof OSCURO;
const CLARO: Paleta = {
  fondo: "#F3F4F6",
  fondoLamina: "radial-gradient(1200px 600px at 85% -10%, rgba(200,169,107,0.18), transparent 60%), radial-gradient(900px 500px at -10% 110%, rgba(31,95,191,0.07), transparent 60%), #F3F4F6",
  tarjeta: "#FFFFFF",
  borde: "rgba(11,18,32,0.11)",
  sombra: "0 1px 2px rgba(16,24,40,0.06), 0 1px 1px rgba(16,24,40,0.03)",
  texto: "#0B1220",
  suave: "#475467",
  tenue: "#5D6676",
  oro: "#8A6A1F",
  azul: "#1F5FBF",
  azulClaro: "#1F5FBF",
  naranja: "#C2560C",
  verde: "#0F7A43",
  verdeTexto: "#0F7A43",
  rojo: "#C62828",
  rojoArea: "#D93A2F",
  rojoLinea: "#C62828",
  violeta: "#5B47C9",
  tendencia: "#B54A00",
  cesped: "#E3EEE5",
  cesped2: "#D9E8DC",
  linea: "rgba(0,60,25,0.32)",
  ink: "11,18,32",
  rotulo: "#0B1220",
  halo: "#FFFFFF",
  mEquipo: "#7A8494",
  mLinea: "#5B47C9",
  mMedia: "#0B1220",
  tipo: { R: "#1F5FBF", A: "#5B47C9", L: "#0E8C80", S: "#3B7DD8", C: "#A07A1E", P: "#C2560C", Q: "#C62828" },
  vel: [
    [31, 95, 191],
    [184, 134, 11],
    [198, 40, 40],
  ],
  clase: "",
};
const PaletaCtx = createContext<Paleta>(OSCURO);
const usePaleta = () => useContext(PaletaCtx);

/* Los tipos de carrera, con los nombres de la pestaña Acciones (el color, en la paleta). */
const TIPO_T: Record<string, string> = { R: "ruptura", A: "apoyo", L: "lateral", S: "incorporación", C: "conducción", P: "repliegue", Q: "presión" };
const LINEA_ES: Record<string, string> = { Defender: "defensas", Midfielder: "centrocampistas", Attacker: "delanteros" };
const coma = (n: number, d = 0) => fmt(n, d);
const signo = (v: number | null) => (v == null ? "" : v > 0 ? `+${v} %` : v < 0 ? `−${Math.abs(v)} %` : "±0 %");

/* Velocidad → color: azul (19,8) → oro (26) → rojo (32+), como en Acciones. */
function colorVel(v: number, C: Paleta) {
  const paradas: [number, number[]][] = [
    [19.8, C.vel[0]],
    [26, C.vel[1]],
    [32, C.vel[2]],
  ];
  const x = Math.max(19.8, Math.min(32, v));
  const i = x < 26 ? 0 : 1;
  const [a, ca] = paradas[i];
  const [b, cb] = paradas[i + 1];
  const f = (x - a) / (b - a);
  return `rgb(${ca.map((c, k) => Math.round(c + (cb[k] - c) * f)).join(",")})`;
}

function Lamina({ children, etiqueta, movil, pie }: { children: ReactNode; etiqueta: string; movil: boolean; pie?: string }) {
  const C = usePaleta();
  return (
    <div
      role="img"
      aria-label={etiqueta}
      className={C.clase || undefined}
      style={{
        width: movil ? W_MOVIL : W,
        height: movil ? undefined : H,
        position: "relative",
        overflow: "hidden",
        background: C.fondoLamina,
        color: C.texto,
        fontFamily: "var(--font-geist-sans), system-ui, sans-serif",
        /* Interlineado propio (08/12/2026): sin él heredaba el 1,5 de la página y, con Geist, el texto se salía al pie de las tarjetas. */
        lineHeight: 1.25,
        padding: movil ? 16 : 44,
        boxSizing: "border-box",
      }}
    >
      {!movil && (
        /* Rejilla tenue de fondo: la lámina de «sala de datos». */
        <svg width={W} height={H} style={{ position: "absolute", inset: 0, opacity: 0.05, pointerEvents: "none" }} aria-hidden>
          <defs>
            <pattern id="post-rejilla" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M40 0H0V40" fill="none" stroke={C.rotulo} strokeWidth="1" />
            </pattern>
          </defs>
          <rect width={W} height={H} fill="url(#post-rejilla)" />
        </svg>
      )}
      <div style={{ position: "relative", height: movil ? undefined : "100%", display: "flex", flexDirection: "column", gap: movil ? 12 : 14 }}>{children}</div>
      {pie && (
        <div style={movil ? { position: "relative", marginTop: 12, fontSize: 14, color: C.tenue, lineHeight: 1.35 } : { position: "absolute", left: 44, right: 44, bottom: 14, fontSize: 14, color: C.tenue, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{pie}</div>
      )}
    </div>
  );
}

/** Una fila de tarjetas: rejilla de alto fijo en la lámina; en el móvil, una debajo de otra. */
function Fila({ movil, cols, h, children }: { movil: boolean; cols: string; h: number; children: ReactNode }) {
  if (movil) return <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>{children}</div>;
  return <div style={{ display: "grid", gridTemplateColumns: cols, gap: 16, height: h, flex: "none", minHeight: 0 }}>{children}</div>;
}

function Tend({ texto = "tendencia" }: { texto?: string }) {
  const C = usePaleta();
  return (
    <span style={{ display: "inline-block", marginLeft: 8, padding: "1px 8px", borderRadius: 999, fontSize: 13, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "#fff", background: C.tendencia, verticalAlign: "middle", whiteSpace: "nowrap" }}>
      {texto}
    </span>
  );
}

function Tarjeta({ titulo, fuente, children, style, tendencia }: { titulo: string; fuente?: string; children: ReactNode; style?: CSSProperties; tendencia?: string }) {
  const C = usePaleta();
  return (
    <section style={{ background: C.tarjeta, border: `1px solid ${C.borde}`, boxShadow: C.sombra, borderRadius: 18, padding: "12px 16px", display: "flex", flexDirection: "column", minWidth: 0, minHeight: 0, ...style }}>
      <header style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10, marginBottom: 8, flexWrap: "wrap" }}>
        <h3 style={{ margin: 0, fontSize: 14.5, letterSpacing: "0.14em", textTransform: "uppercase", color: C.oro, fontWeight: 700 }}>
          {titulo}
          {tendencia && <Tend texto={tendencia} />}
        </h3>
        {fuente && <span style={{ fontSize: 14, color: C.tenue }}>{fuente}</span>}
      </header>
      <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>{children}</div>
    </section>
  );
}

function Kpi({ valor, unidad, titulo, pie, color, movil = false }: { valor: string; unidad?: string; titulo: string; pie?: string; color?: string; movil?: boolean }) {
  const C = usePaleta();
  /* Lo que no tiene dato no se nombra: sin cifra, no hay tarjeta. */
  if (!valor || valor === "—") return null;
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 14, letterSpacing: "0.14em", textTransform: "uppercase", color: C.suave, whiteSpace: "nowrap" }}>{titulo}</div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
        <span style={{ fontSize: movil ? 28 : 42, fontWeight: 800, lineHeight: 1.05, color: color ?? C.texto, fontVariantNumeric: "tabular-nums" }}>{valor}</span>
        {unidad && <span style={{ fontSize: 16, color: C.suave }}>{unidad}</span>}
      </div>
      {pie && <div style={{ fontSize: 14, color: C.tenue, marginTop: 1, whiteSpace: "nowrap" }}>{pie}</div>}
    </div>
  );
}

/** La diferencia, en tinta neutra (como Comparar): el signo da el sentido; el fondo, cuánto se separa. Más no es siempre mejor. */
function Dif({ d, etq, tenue = false, puntos = false }: { d: number | null | undefined; etq: string; tenue?: boolean; puntos?: boolean }) {
  const C = usePaleta();
  if (d == null || !Number.isFinite(d)) return null;
  const r = Math.round(Math.abs(d));
  const txt = r === 0 ? "=" : `${d > 0 ? "+" : "−"}${r}${puntos ? " pt" : " %"}`;
  return (
    <span style={{ display: "inline-flex", alignItems: "baseline", gap: 3, padding: "1px 6px", borderRadius: 999, fontSize: 13.5, background: `rgba(${C.ink},${(0.07 + Math.min(0.22, Math.abs(d) / (puntos ? 60 : 220))).toFixed(3)})`, color: C.texto, opacity: tenue ? 0.5 : 1, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
      <span style={{ color: C.suave }}>{etq}</span>
      <b>{txt}</b>
    </span>
  );
}

/* El campo (105 × 68): 1 m = k px. Atacamos a la derecha; arriba, nuestra banda izquierda (y de Opta = 100). */
function Campo({ ancho, children, rotulo = true }: { ancho: number; children: (sx: (x: number) => number, sy: (y: number) => number) => ReactNode; rotulo?: boolean }) {
  const C = usePaleta();
  const k = ancho / 105;
  const alto = 68 * k;
  const sx = (x: number) => (Math.max(-1, Math.min(101, x)) / 100) * ancho;
  const sy = (y: number) => alto - (Math.max(-1, Math.min(101, y)) / 100) * alto;
  const ln = { fill: "none", stroke: C.linea, strokeWidth: 1.5 } as const;
  return (
    <svg width={ancho} height={alto} viewBox={`0 0 ${ancho} ${alto}`} style={{ display: "block", borderRadius: 10, background: `linear-gradient(90deg, ${C.cesped}, ${C.cesped2} 50%, ${C.cesped})`, flex: "none" }}>
      {Array.from({ length: 10 }, (_, i) => (i % 2 ? <rect key={i} x={(i * ancho) / 10} y={0} width={ancho / 10} height={alto} fill={`rgba(${C.ink},0.018)`} /> : null))}
      <rect x={1} y={1} width={ancho - 2} height={alto - 2} {...ln} />
      <line x1={ancho / 2} x2={ancho / 2} y1={0} y2={alto} {...ln} />
      <circle cx={ancho / 2} cy={alto / 2} r={9.15 * k} {...ln} />
      <rect x={1} y={alto / 2 - 20.15 * k} width={16.5 * k} height={40.3 * k} {...ln} />
      <rect x={ancho - 1 - 16.5 * k} y={alto / 2 - 20.15 * k} width={16.5 * k} height={40.3 * k} {...ln} />
      <rect x={1} y={alto / 2 - 9.15 * k} width={5.5 * k} height={18.3 * k} {...ln} />
      <rect x={ancho - 1 - 5.5 * k} y={alto / 2 - 9.15 * k} width={5.5 * k} height={18.3 * k} {...ln} />
      {children(sx, sy)}
      {rotulo && (
        <text x={ancho - 10} y={alto - 10} textAnchor="end" fontSize={14} fill={`rgba(${C.ink},0.45)`}>
          ataque →
        </text>
      )}
    </svg>
  );
}

/* Una flecha sin marcadores (en el PDF van varias láminas en el mismo documento: nada de ids que se pisen). */
function Flecha({ x1, y1, x2, y2, c, w, op = 0.9 }: { x1: number; y1: number; x2: number; y2: number; c: string; w: number; op?: number }) {
  const ang = Math.atan2(y2 - y1, x2 - x1);
  const l = Math.max(8, w * 3.2);
  return (
    <g opacity={op}>
      <line x1={x1} y1={y1} x2={x2 - Math.cos(ang) * l * 0.6} y2={y2 - Math.sin(ang) * l * 0.6} stroke={c} strokeWidth={w} strokeLinecap="round" />
      <path d={`M${x2},${y2} L${x2 - l * Math.cos(ang - 0.45)},${y2 - l * Math.sin(ang - 0.45)} L${x2 - l * Math.cos(ang + 0.45)},${y2 - l * Math.sin(ang + 0.45)} Z`} fill={c} />
    </g>
  );
}

/* Rótulos sin pisarse: encima del punto; si choca con uno ya puesto, debajo; si también, más arriba. */
function rotulos(ps: { id: string; x: number; y: number; t: string }[], ancho = Infinity) {
  const puestos: { x: number; y: number; w: number }[] = [];
  const choca = (x: number, y: number, w: number) => puestos.some((q) => Math.abs(q.x - x) < (q.w + w) / 2 + 4 && Math.abs(q.y - y) < 15);
  return [...ps]
    .sort((a, b) => a.y - b.y)
    .map((p) => {
      const w = p.t.length * 7.6;
      /* Que no se salga por los lados del campo (el «30» de Aguado salía cortado). */
      const x = Math.max(w / 2 + 4, Math.min(ancho - w / 2 - 4, p.x));
      const opciones = [p.y - 13, p.y + 24, p.y - 28, p.y + 39].filter((o) => o > 12);
      const y = opciones.find((o) => !choca(x, o, w)) ?? opciones[0] ?? p.y + 24;
      puestos.push({ x, y, w });
      return { ...p, x, y };
    });
}

/* «domingo, 29 de noviembre»; vacío si la fecha no se puede leer (nunca «Invalid Date»). */
function fechaLarga(fecha: string) {
  const d = new Date(`${String(fecha ?? "").slice(0, 10)}T12:00:00`);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });
}

function Cabecera({ p, sub, derecha, movil, aviso }: { p: PartidoCondicional; sub: string; derecha?: ReactNode; movil: boolean; aviso?: string }) {
  const C = usePaleta();
  return (
    <header style={{ display: "flex", alignItems: movil ? "flex-start" : "flex-end", justifyContent: "space-between", gap: movil ? 10 : 24, height: movil ? undefined : 78, flex: "none", flexDirection: movil ? "column" : "row" }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 14.5, letterSpacing: "0.2em", textTransform: "uppercase", color: C.oro, fontWeight: 700 }}>
          Post partido{p.jornada ? ` · J${p.jornada}` : ""} · {sub}
        </div>
        <div style={{ fontSize: movil ? 32 : 44, fontWeight: 800, lineHeight: 1.05, letterSpacing: "-0.01em", whiteSpace: movil ? "normal" : "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          Castilla{" "}
          {p.goles.nuestros != null && p.goles.suyos != null ? (
            <span style={{ color: C.oro, fontVariantNumeric: "tabular-nums" }}>
              {p.goles.nuestros}-{p.goles.suyos}
            </span>
          ) : (
            <span style={{ color: C.oro }}>vs</span>
          )}{" "}
          {p.rival}
        </div>
        {aviso ? (
          /* Con la media corta, aquí va el aviso (la fecha y las fuentes ya están en la primera lámina). */
          <div style={{ fontSize: 14.5, color: C.tendencia, fontWeight: 700, marginTop: 2 }}>{aviso}</div>
        ) : (
          <div style={{ fontSize: 14.5, color: C.suave, marginTop: 2 }}>
            {fechaLarga(p.fecha)}
            {p.campo ? ` · ${p.campo}` : ""}
            {fechaLarga(p.fecha) || p.campo ? " · " : ""}
            {p.momentosDe === "opta" ? "GPS Catapult 10 Hz + Opta, al segundo (Hudl, pendiente)" : "GPS Catapult 10 Hz + Opta + Hudl, al segundo"}
          </div>
        )}
      </div>
      {derecha}
    </header>
  );
}

/** El titular de una lámina: una frase con la conclusión (oro a la izquierda). */
function Titular({ texto, causa, segunda, aviso, base, movil, alto = 76, fs = 23 }: { texto: string; causa?: string; segunda?: string; aviso?: string; base?: string; movil: boolean; alto?: number; fs?: number }) {
  const C = usePaleta();
  return (
    <div style={{ borderLeft: `5px solid ${C.oro}`, padding: "2px 0 2px 16px", flex: "none", height: movil ? undefined : alto, display: "flex", flexDirection: "column", justifyContent: "center", minWidth: 0 }}>
      <div style={{ fontSize: movil ? 20 : fs, fontWeight: 750, lineHeight: 1.18, color: C.texto }}>{texto}</div>
      {causa && <div style={{ fontSize: movil ? 15 : 18, fontWeight: 600, lineHeight: 1.25, color: C.suave, marginTop: 2 }}>{causa}</div>}
      {segunda && <div style={{ fontSize: movil ? 15 : 15.5, fontWeight: 600, color: C.verde, marginTop: 1 }}>{segunda}</div>}
      {(aviso || base) && (
        <div style={{ fontSize: 14, color: C.tenue, marginTop: 1 }}>
          {aviso && <b style={{ color: C.tendencia, fontWeight: 700 }}>{aviso}</b>}
          {aviso && base ? " · " : ""}
          {base}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  LO QUE COMPARTEN LAS LÁMINAS                                       */
/* ------------------------------------------------------------------ */

type Informe = {
  media: PartidoCondicional[];
  etMedia: string;
  nMedia: number;
  anterior: PartidoCondicional | null;
  etAnterior: string;
  /** La media es sólo la jornada anterior: un chip, no dos iguales. */
  mismo: boolean;
  filas: FilaEquipo[];
  tramos: Tramo5[];
  sost: ReturnType<typeof sostuvieron>;
  acc: AccEquipo | null;
  accMedia: ReturnType<typeof mediaAcciones>;
  conc: Conclusion[];
  titular: ReturnType<typeof titularEquipo>;
  r: ReturnType<typeof resumenEquipo>;
  cortos: Map<string, string>;
  pie: string;
  /** Con la media de menos de 3 jornadas, la frase que lo dice UNA vez, arriba de cada lámina (jueces, 08/12/2026). */
  aviso: string;
  posesion: ReturnType<typeof posesionPor15>;
};

function construyeInforme(p: PartidoCondicional, op: Partido | null, todos: FilaIndice[], base: ReturnType<typeof baseDelInforme>, docs: (PartidoCondicional | null)[]): Informe {
  const porId = new Map<string, PartidoCondicional>();
  for (const d of docs) if (d && d.partido) porId.set(d.partido, d);
  const filasMedia = base.media.filter((f) => porId.has(f.partido));
  const media = filasMedia.map((f) => porId.get(f.partido)!);
  const anterior = base.anterior ? (porId.get(base.anterior.partido) ?? null) : null;
  const etMedia = etiquetaJornadas(filasMedia);
  const etAnterior = anterior ? (anterior.jornada != null ? `J${anterior.jornada}` : "la anterior") : "";
  const mismo = Boolean(anterior && media.length === 1 && media[0].partido === anterior.partido);
  const filas = momentosEquipo(p, media, anterior);
  const tramos = ritmo5(p, op);
  const sost = sostuvieron(p);
  const acc = accionesEquipo(p);
  const accMedia = mediaAcciones(media);
  const cortos = nombresCortos(p.jugadores.map((j) => j.nombre));
  const conc = conclusionesEquipo({ p, filas, etiquetaMedia: etMedia, nMedia: media.length, acc, accMedia, sost, tramos, cortos, concedido: concedidoPorFase(op) });
  const titular = titularEquipo({ p, filas, tramos, etiquetaMedia: etMedia, nMedia: media.length });
  const fuera = p.jugadores.filter((j) => j.jugo && !j.fiable);
  const pie = [
    "Sin porteros en las medias del equipo",
    fuera.length ? `fuera de las medias por GPS no fiable: ${fuera.map((j) => `${j.nombre}${j.motivo ? `, ${motivoGps(j.motivo)}` : ""}`).join("; ")}` : "",
    media.length ? `media: ${etMedia}` : "primera jornada con GPS: sin media",
  ]
    .filter(Boolean)
    .join(" · ");
  const aviso = media.length && media.length < MIN_JORNADAS ? `Media de ${media.length} ${media.length === 1 ? "jornada" : "jornadas"} con GPS (${etMedia}): todo es tendencia hasta tener ${MIN_JORNADAS}` : "";
  return { media, etMedia, nMedia: media.length, anterior, etAnterior, mismo, filas, tramos, sost, acc, accMedia, conc, titular, r: resumenEquipo(p, op, todos.filter((f) => f.partido !== p.partido)), cortos, pie, aviso, posesion: posesionPor15(tramos) };
}

/* ------------------------------------------------------------------ */
/*  EQUIPO · 1: EL PARTIDO EN UNA MIRADA                               */
/* ------------------------------------------------------------------ */

function DiapoEquipo({ p, op, inf, movil }: { p: PartidoCondicional; op: Partido | null; inf: Informe; movil: boolean }) {
  const C = usePaleta();
  const total = inf.filas.find((f) => f.k === "total");
  const refEt = inf.mismo || inf.nMedia === 1 ? inf.etMedia : "media";
  return (
    <Lamina etiqueta={`Post partido del equipo contra ${p.rival}: el partido en una mirada`} movil={movil} pie={inf.pie}>
      <Cabecera
        p={p}
        movil={movil}
        sub="El equipo · el partido en una mirada"
        derecha={
          <div style={{ display: "flex", gap: movil ? 18 : 30, flex: "none", flexWrap: "wrap" }}>
            {total && <Kpi movil={movil} titulo="Metros/min" valor={coma(total.este.mMin)} pie={total.media ? `${refEt} ${coma(total.media.mMin)} (${signo(pctDif(total.este.mMin, total.media.mMin))})` : "por jugador de campo"} color={C.oro} />}
            {total && <Kpi movil={movil} titulo="Carrera rápida" valor={coma(total.este.hsrMin, 1)} unidad="m/min" pie={total.media ? `${refEt} ${coma(total.media.hsrMin, 1)} (${signo(pctDif(total.este.hsrMin, total.media.hsrMin))})` : "> 19,8 km/h"} />}
            {inf.r.opta && <Kpi movil={movil} titulo="xG" valor={coma(inf.r.opta.nuestro.xg, 2)} pie={`${p.rival.split(" ").slice(-1)[0]} ${coma(inf.r.opta.suyo.xg, 2)}`} color={C.azul} />}
          </div>
        }
      />
      {inf.titular && (
        <Titular
          movil={movil}
          texto={inf.titular.principal}
          causa={inf.titular.causa || undefined}
          fs={30}
          alto={96}
          aviso={inf.aviso}
          base={inf.posesion.length ? `Posesión (Opta) por cuartos de hora: ${inf.posesion.map((x) => `${x.t} ${Math.round(x.pos * 100)} %`).join(" · ")}` : undefined}
        />
      )}
      <Fila movil={movil} cols="640px 370px minmax(0,1fr)" h={330}>
        <Tarjeta titulo={inf.nMedia ? `Frente a ${inf.mismo ? `la ${inf.etAnterior}` : "nuestra media"} · por momentos` : "Por momentos"} fuente="GPS · por jugador">
          <TablaEquipo inf={inf} />
        </Tarjeta>
        {inf.r.opta ? (
          <Tarjeta titulo="El partido" fuente="Opta">
            <DuelosOpta r={inf.r} rival={p.rival} />
          </Tarjeta>
        ) : null}
        {inf.sost.length >= 3 ? (
          <Tarjeta titulo="Quién sostuvo el esfuerzo" fuente="GPS · sus 15′ primeros y últimos">
            <Sostuvo sost={inf.sost} cortos={inf.cortos} />
          </Tarjeta>
        ) : null}
      </Fila>
      <Tarjeta titulo="El ritmo del partido" fuente={op ? `GPS: m/min de los que estaban en el campo · Opta, por tramos de 5′: posesión y amenaza (xG + xPV; la barra más alta, ${coma(Math.max(0.15, ...inf.tramos.flatMap((t) => [t.amN, t.amS])), 2)})` : "GPS: m/min de los que estaban en el campo, tramos de 5′"} style={movil ? undefined : { height: 258, flex: "none" }}>
        <Ritmo p={p} op={op} tramos={inf.tramos} cortos={inf.cortos} ancho={movil ? A_MOVIL : 1478} alto={movil ? 230 : 196} />
      </Tarjeta>
    </Lamina>
  );
}

function TablaEquipo({ inf }: { inf: Informe }) {
  const C = usePaleta();
  const etMedia = inf.mismo || inf.nMedia === 1 ? inf.etMedia : "media";
  const celda = (v: number, dec: number, d: number | null, da: number | null, tenue: boolean) => (
    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", minWidth: 0 }}>
      <b style={{ fontSize: 18, fontVariantNumeric: "tabular-nums", minWidth: 40 }}>{coma(v, dec)}</b>
      <Dif d={d} etq={etMedia} tenue={tenue} />
      {!inf.mismo && <Dif d={da} etq={inf.etAnterior} tenue={tenue} />}
    </div>
  );
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 3, flex: 1, minHeight: 0 }}>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,0.8fr) minmax(0,1.1fr) minmax(0,1.1fr)", gap: 10, fontSize: 14, color: C.suave }}>
        <span />
        <span>Metros por minuto</span>
        <span>Carrera rápida / min (&gt; 19,8 km/h)</span>
      </div>
      {inf.filas.map((f) => (
        <div key={f.k} style={{ display: "grid", gridTemplateColumns: "minmax(0,0.8fr) minmax(0,1.1fr) minmax(0,1.1fr)", gap: 10, alignItems: "center", padding: 0, borderTop: `1px solid ${C.borde}` }}>
          <div style={{ minWidth: 0, opacity: f.corto ? 0.7 : 1, lineHeight: 1.15 }}>
            <div style={{ fontSize: 15, fontWeight: 650 }}>{f.t}</div>
            <div style={{ fontSize: 13.5, color: C.tenue }}>
              {f.este.reloj != null ? `${coma(f.este.reloj)}′ de reloj` : ""}
              {f.corto ? " · tendencia" : ""}
            </div>
          </div>
          {celda(f.este.mMin, 0, f.dM, f.dMa, f.corto)}
          {celda(f.este.hsrMin, 1, f.dH, f.dHa, f.corto)}
        </div>
      ))}
      <div style={{ fontSize: 13.5, color: C.tenue, marginTop: "auto", lineHeight: 1.3 }}>
        Gris: + más, − menos. Atenuado: menos de 10′ de reloj.
      </div>
    </div>
  );
}

function DuelosOpta({ r, rival }: { r: Informe["r"]; rival: string }) {
  const C = usePaleta();
  const o = r.opta!;
  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14, color: C.suave, marginBottom: 4 }}>
        <b style={{ color: C.azul }}>Castilla</b>
        <b style={{ color: C.rojo, maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{rival}</b>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
        <Duelo t="xG" a={o.nuestro.xg} b={o.suyo.xg} dec={2} />
        <Duelo t="Remates (a puerta)" a={o.nuestro.tiros} b={o.suyo.tiros} txtA={`${o.nuestro.tiros} (${o.nuestro.aPuerta})`} txtB={`${o.suyo.tiros} (${o.suyo.aPuerta})`} />
        <Duelo t="Posesión (pases)" a={o.nuestro.posesion * 100} b={o.suyo.posesion * 100} sufijo=" %" />
        {o.nuestro.dominio != null && <Duelo t="Último tercio" a={o.nuestro.dominio * 100} b={(o.suyo.dominio ?? 0) * 100} sufijo=" %" />}
        <Duelo t="Pases al área" a={o.nuestro.entradasArea} b={o.suyo.entradasArea} />
        {o.nuestro.ppda != null && o.suyo.ppda != null && <Duelo t="PPDA (menos, más presión)" a={o.nuestro.ppda} b={o.suyo.ppda} dec={1} invertido />}
        <Duelo t="Pérdidas" a={o.nuestro.perdidas} b={o.suyo.perdidas} invertido />
      </div>
    </>
  );
}

function Duelo({ t, a, b, dec = 0, sufijo = "", invertido = false, txtA, txtB }: { t: string; a: number; b: number; dec?: number; sufijo?: string; invertido?: boolean; txtA?: string; txtB?: string }) {
  const C = usePaleta();
  const s = a + b || 1;
  const gana = invertido ? a < b : a > b;
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", fontSize: 17.5, fontVariantNumeric: "tabular-nums" }}>
        <b style={{ color: gana ? C.texto : C.suave }}>{txtA ?? `${coma(a, dec)}${sufijo}`}</b>
        <span style={{ fontSize: 14, color: C.suave }}>{t}</span>
        <b style={{ color: !gana && a !== b ? C.texto : C.suave }}>{txtB ?? `${coma(b, dec)}${sufijo}`}</b>
      </div>
      <div style={{ display: "flex", height: 6, borderRadius: 4, overflow: "hidden", marginTop: 2, background: `rgba(${C.ink},0.06)` }}>
        <div style={{ width: `${(a / s) * 100}%`, background: C.azul, opacity: gana ? 1 : 0.55 }} />
        <div style={{ width: 3 }} />
        <div style={{ flex: 1, background: C.rojo, opacity: gana ? 0.5 : 0.95 }} />
      </div>
    </div>
  );
}

/* Quién sostuvo el esfuerzo: sus primeros 15′ (○) frente a sus últimos 15′ (●) en el campo, de más a menos sostenido. */
function Sostuvo({ sost, cortos }: { sost: Informe["sost"]; cortos: Map<string, string> }) {
  const C = usePaleta();
  const vs = sost.flatMap((s) => [s.inicio, s.final]);
  const lo = Math.min(...vs) - 6;
  const hi = Math.max(...vs) + 6;
  const x = (v: number) => `${((v - lo) / (hi - lo)) * 100}%`;
  const col = (d: number) => (d <= -10 ? C.naranja : d >= -3 ? C.verde : C.oro);
  const n = (s: (typeof sost)[number]) => cortos.get(s.nombre) ?? s.nombre;
  const arriba = sost.filter((s) => s.d > -5).slice(0, 2);
  const abajo = sost[sost.length - 1];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4, flex: 1, minHeight: 0 }}>
      <div style={{ fontSize: 14.5, lineHeight: 1.3, color: C.texto, marginBottom: 2 }}>
        {arriba.length > 0 && (
          <>
            Sostuvieron: <b>{arriba.map((s) => `${n(s)} (${signo(Math.round(s.d))})`).join(" y ")}</b>.{" "}
          </>
        )}
        {abajo && abajo.d <= -5 && (
          <>
            Cayó más: <b style={{ color: C.naranja }}>{n(abajo)}</b> ({coma(abajo.inicio)} → {coma(abajo.final)} m/min).
          </>
        )}
      </div>
      {sost.slice(0, 10).map((s) => (
        <div key={s.id} style={{ display: "grid", gridTemplateColumns: "112px minmax(0,1fr) 54px", alignItems: "center", gap: 8, fontSize: 14 }}>
          <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {n(s)} <span style={{ color: C.tenue, fontSize: 13.5 }}>{coma(s.min)}′</span>
          </span>
          <div style={{ position: "relative", height: 14 }}>
            <div style={{ position: "absolute", top: 6, height: 2, left: x(Math.min(s.inicio, s.final)), width: `calc(${x(Math.max(s.inicio, s.final))} - ${x(Math.min(s.inicio, s.final))})`, background: col(s.d), opacity: 0.7 }} />
            <div style={{ position: "absolute", top: 1, left: x(s.inicio), width: 12, height: 12, marginLeft: -6, borderRadius: 999, border: `2px solid ${C.suave}`, background: C.halo, boxSizing: "border-box" }} />
            <div style={{ position: "absolute", top: 1, left: x(s.final), width: 12, height: 12, marginLeft: -6, borderRadius: 999, background: col(s.d) }} />
          </div>
          <b style={{ textAlign: "right", color: col(s.d), fontVariantNumeric: "tabular-nums" }}>{signo(Math.round(s.d))}</b>
        </div>
      ))}
      <div style={{ fontSize: 13.5, color: C.tenue, marginTop: "auto" }}>○ primeros 15′ · ● últimos 15′ en el campo (m/min) · 30′ o más con GPS fiable</div>
    </div>
  );
}

/*
| El ritmo: arriba, la intensidad de cada tramo de 5′ (columnas, oro si pasa
| de la media del partido, azul si se queda por debajo) con la línea minuto a
| minuto; en medio, la posesión oficial de Opta de cada tramo (azul, nuestra;
| rojo, suya); abajo, la amenaza de cada uno (xPV + xG). Goles, rojas y
| cambios en su minuto.
*/
function Ritmo({ p, op, tramos, cortos, ancho, alto }: { p: PartidoCondicional; op: Partido | null; tramos: Tramo5[]; cortos: Map<string, string>; ancho: number; alto: number }) {
  const C = usePaleta();
  const lat = useMemo(() => latido(p, op, op?.nuestro ?? null), [p, op]);
  const marcas = useMemo(() => marcasRitmo(op), [op]);
  const eje = lat.eje;
  const x0 = ancho < 600 ? 58 : 84;
  const x = (pos: number) => x0 + (pos / eje.total) * (ancho - x0 - 8);
  const finParte = (parte: number) => Math.max(...lat.minutos.filter((m) => m.parte === parte).map((m) => m.minuto), parte === 1 ? 44 : 89);
  const desde = (t: Tramo5) => eje.pos(t.parte, t.k * 5);
  const hasta = (t: Tramo5, i: number) => {
    const sig = tramos[i + 1];
    return sig && sig.parte === t.parte ? desde(sig) : eje.pos(t.parte, finParte(t.parte)) + 1;
  };
  const ints = tramos.filter((t) => t.mMin != null).map((t) => t.mMin!);
  if (!ints.length) return null;
  const media = ints.reduce((a, b) => a + b, 0) / ints.length;
  const lo = Math.min(...ints) * 0.86;
  const hi = Math.max(...ints) * 1.04;
  /* Arriba, dos renglones para los cambios con nombre (que no se pisen). */
  const yT = 40;
  const yB = alto < 205 ? 102 : 114;
  const yI = (v: number) => yB - ((v - lo) / (hi - lo || 1)) * (yB - yT);
  const linea = suaviza(
    lat.minutos.map((m) => m.mMin ?? (null as unknown as number)),
    3,
  );
  const pts = lat.minutos.map((m, i) => (m.mMin != null && linea[i] > 0 ? `${x(m.pos + 0.5)},${yI(Math.max(lo, linea[i]))}` : null)).filter(Boolean);
  const maxT = tramos.reduce((a, t) => (t.mMin != null && t.mMin > (a?.mMin ?? -1) ? t : a), null as Tramo5 | null);
  const minT = tramos.reduce((a, t) => (t.mMin != null && t.mMin < (a?.mMin ?? 1e9) ? t : a), null as Tramo5 | null);
  const yP = yB + 8;
  const hP = 20;
  const baseA = yP + hP + 30;
  const maxA = Math.max(0.15, ...tramos.flatMap((t) => [t.amN, t.amS]));
  const hA = Math.min(24, (alto - 18 - baseA) / 1.15);
  /* Los cambios, juntos por minuto. */
  const cambios = new Map<string, { parte: number; minuto: number; n: string[]; e: string[] }>();
  for (const c of p.equipo.cambios ?? []) {
    const k = `${c.parte}-${c.minuto}`;
    const v = cambios.get(k) ?? { parte: c.parte, minuto: c.minuto, n: [], e: [] };
    v.n.push(`${cortos.get(c.entra) ?? c.entra} por ${cortos.get(c.sale) ?? c.sale}`);
    v.e.push(cortos.get(c.entra) ?? c.entra);
    cambios.set(k, v);
  }
  const fs = ancho < 600 ? 12.5 : 14;
  return (
    <svg width={ancho} height={alto} viewBox={`0 0 ${ancho} ${alto}`} style={{ display: "block", flex: "none" }}>
      <text x={0} y={yT + 4} fontSize={fs} fontWeight={700} fill={C.oro}>
        m/min
      </text>
      <text x={0} y={yP + 15} fontSize={fs} fontWeight={700} fill={C.suave}>
        posesión %
      </text>
      <text x={0} y={baseA - 5} fontSize={fs} fontWeight={700} fill={C.azul}>
        amenaza ↑
      </text>
      <text x={0} y={baseA + 15} fontSize={fs} fontWeight={700} fill={C.rojo}>
        rival ↓
      </text>

      {tramos.map((t, i) => {
        if (t.mMin == null) return null;
        const a = x(desde(t));
        const b = x(hasta(t, i));
        const d = (t.mMin - media) / media;
        const c = d >= 0.04 ? C.oro : d <= -0.04 ? C.azul : C.suave;
        return <rect key={`i${i}`} x={a + 1} y={yI(t.mMin)} width={Math.max(2, b - a - 2)} height={yB - yI(t.mMin)} fill={c} opacity={d >= 0.04 || d <= -0.04 ? 0.55 : 0.3} rx={2} />;
      })}
      {pts.length > 1 && <polyline points={pts.join(" ")} fill="none" stroke={C.mMedia} strokeOpacity={0.55} strokeWidth={1.5} />}
      <line x1={x0} x2={ancho - 8} y1={yI(media)} y2={yI(media)} stroke={`rgba(${C.ink},0.4)`} strokeDasharray="4 5" />
      <text x={ancho - 8} y={yI(media) - 4} textAnchor="end" fontSize={fs} fill={C.suave}>
        media de los tramos {coma(media)}
      </text>
      {[maxT, minT].map((t, k) =>
        t && t.mMin != null ? (
          <text key={`e${k}`} x={(x(desde(t)) + x(hasta(t, tramos.indexOf(t)))) / 2} y={yI(t.mMin) - 4} textAnchor="middle" fontSize={fs + 1} fontWeight={800} fill={k === 0 ? C.oro : C.azulClaro}>
            {coma(t.mMin)}
          </text>
        ) : null,
      )}
      {/* Posesión de Opta por tramo: azul si fue nuestra, rojo si suya; la cifra, la nuestra. */}
      {tramos.map((t, i) => {
        if (t.pos == null) return null;
        const a = x(desde(t));
        const b = x(hasta(t, i));
        const nuestra = t.pos >= 0.5;
        const op2 = 0.18 + Math.min(1, Math.abs(t.pos - 0.5) * 2) * 0.72;
        return (
          <g key={`p${i}`}>
            <rect x={a + 1} y={yP} width={Math.max(2, b - a - 2)} height={hP} fill={nuestra ? C.azul : C.rojo} opacity={op2} rx={2} />
            {b - a >= 15 && (
              <text x={(a + b) / 2} y={yP + 14} textAnchor="middle" fontSize={fs - 0.5} fontWeight={700} fill={op2 >= 0.5 ? "#fff" : C.texto}>
                {Math.round(t.pos * 100)}
              </text>
            )}
          </g>
        );
      })}
      {/* Amenaza: la nuestra hacia arriba, la suya hacia abajo. */}
      {tramos.map((t, i) => {
        const a = x(desde(t));
        const b = x(hasta(t, i));
        const hN = (t.amN / maxA) * hA;
        const hS = (t.amS / maxA) * hA;
        return (
          <g key={`a${i}`}>
            {hN > 0.5 && <rect x={a + 2} y={baseA - hN} width={Math.max(2, b - a - 4)} height={hN} fill={C.azul} opacity={0.9} rx={1.5} />}
            {hS > 0.5 && <rect x={a + 2} y={baseA} width={Math.max(2, b - a - 4)} height={hS} fill={C.rojo} opacity={0.85} rx={1.5} />}
          </g>
        );
      })}
      <line x1={x0} x2={ancho - 8} y1={baseA} y2={baseA} stroke={`rgba(${C.ink},0.25)`} />
      <line x1={x(eje.inicio2)} x2={x(eje.inicio2)} y1={yT - 14} y2={alto - 16} stroke={`rgba(${C.ink},0.35)`} />
      {[0, 15, 30, 45, 60, 75, 90].map((mi) => (
        <text key={mi} x={x(mi < 45 ? eje.pos(1, mi) : eje.pos(2, mi))} y={alto - 3} fontSize={fs} fill={C.tenue} textAnchor="middle">
          {mi}′
        </text>
      ))}
      {[...cambios.values()].map((c, i, todos) => {
        const cx = x(eje.pos(c.parte, c.minuto) + 0.5);
        const txt = `⇄ ${c.minuto + 1}′ ${c.e.join(", ")}`;
        /* Si el rótulo de antes llega hasta aquí, este baja un renglón (y, si no cabe a la derecha, va a la izquierda de su raya). */
        const prev = i > 0 ? x(eje.pos(todos[i - 1].parte, todos[i - 1].minuto) + 0.5) + 3 + (`⇄ ${todos[i - 1].minuto + 1}′ ${todos[i - 1].e.join(", ")}`.length * fs * 0.56) : -1;
        const fila = i % 2 === 1 && prev > cx ? 1 : 0;
        const izq = cx + 3 + txt.length * fs * 0.56 > ancho - 4;
        return (
          <g key={`c${i}`}>
            <line x1={cx} x2={cx} y1={13 + fila * 14} y2={baseA + hA} stroke={C.violeta} strokeWidth={1.5} strokeDasharray="3 3" />
            <text x={izq ? cx - 3 : cx + 3} y={10 + fila * 14} textAnchor={izq ? "end" : "start"} fontSize={fs} fontWeight={700} fill={C.violeta}>
              {txt}
            </text>
            <title>{c.n.join(", ")}</title>
          </g>
        );
      })}
      {marcas.goles.map((g, i) => {
        const cx = x(eje.pos(g.parte, g.minuto) + 0.5);
        return (
          <g key={`g${i}`}>
            <line x1={cx} x2={cx} y1={12} y2={baseA + hA} stroke={g.nuestro ? C.verde : C.rojo} strokeWidth={2} />
            <circle cx={cx} cy={yT - 8} r={6} fill={g.nuestro ? C.verde : C.rojo} />
            <text x={cx + 9} y={yT - 4} fontSize={fs} fontWeight={700} fill={C.texto}>
              ⚽ {g.minuto + 1}′ {g.quien}
            </text>
          </g>
        );
      })}
      {marcas.rojas.map((r, i) => {
        const cx = x(eje.pos(r.parte, r.minuto) + 0.5);
        return <rect key={`r${i}`} x={cx - 4} y={yT - 14} width={8} height={11} fill={C.rojo} rx={1} />;
      })}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/*  EQUIPO · 2: SIN BALÓN Y CON BALÓN · QUÉ ENTRENAMOS                 */
/* ------------------------------------------------------------------ */

function DiapoEquipo2({ p, inf, movil }: { p: PartidoCondicional; inf: Informe; movil: boolean }) {
  const C = usePaleta();
  const a = inf.acc;
  const m = inf.accMedia?.media ?? null;
  const refEt = inf.nMedia === 1 ? inf.etMedia : "media";
  return (
    <Lamina etiqueta={`Post partido del equipo contra ${p.rival}: sin balón, con balón y qué entrenamos`} movil={movil} pie={inf.pie}>
      <Cabecera
        p={p}
        movil={movil}
        aviso={inf.aviso || undefined}
        sub="El equipo · sin balón y con balón · qué entrenamos"
        derecha={
          a ? (
            <div style={{ display: "flex", gap: movil ? 18 : 30, flex: "none", flexWrap: "wrap" }}>
              <Kpi movil={movil} titulo="Rupturas" valor={String(a.R)} pie={`${a.Rok} buscadas${m ? ` · ${refEt} ${coma(m.R * (a.min / m.min), 1)}` : ""}`} color={C.tipo.R} />
              <Kpi movil={movil} titulo="Repliegues" valor={String(a.P)} pie={`${a.Pdet} por detrás${m ? ` · ${refEt} ${coma(m.P * (a.min / m.min), 1)}` : ""}`} color={C.tipo.P} />
              {a.perd > 0 && <Kpi movil={movil} titulo="Tras perder, 2+ encima" valor={`${Math.round((a.dos / a.perd) * 100)}`} unidad="%" pie={`${a.dos} de ${a.perd} pérdidas en 5 s`} color={C.rojo} />}
            </div>
          ) : undefined
        }
      />
      <Fila movil={movil} cols="470px minmax(0,1fr) minmax(0,1fr)" h={370}>
        {a && (
          <Tarjeta titulo={m ? `Acciones frente a ${inf.nMedia === 1 ? `la ${inf.etMedia}` : "la media"}` : "Acciones del equipo"}>
            <TablaAcciones a={a} m={m} etq={refEt} tenue={false} />
          </Tarjeta>
        )}
        {a && (
          <Tarjeta titulo={`Rupturas · ${a.R}`} fuente="a qué velocidad (punta, km/h)">
            <CampoRupturas p={p} cortos={inf.cortos} ancho={movil ? A_MOVIL : 450} />
          </Tarjeta>
        )}
        {a && a.perd > 0 && (
          <Tarjeta titulo={`Tras perder · ${a.perd} pérdidas`} fuente="cuántos se echan encima en 5 s">
            <CampoPerdidas p={p} ancho={movil ? A_MOVIL : 450} />
          </Tarjeta>
        )}
      </Fila>
      {inf.conc.length > 0 && (
        <Tarjeta titulo="Tres conclusiones · qué entrenamos" fuente="la cifra, la tarea y hoy → objetivo · qué contar, debajo de la lámina" style={movil ? undefined : { height: 336, flex: "none" }}>
          <Conclusiones conc={inf.conc} movil={movil} />
        </Tarjeta>
      )}
    </Lamina>
  );
}

function TablaAcciones({ a, m, etq, tenue }: { a: AccEquipo; m: AccEquipo | null; etq: string; tenue: boolean }) {
  const C = usePaleta();
  /* Por minuto de jugador (la media y hoy pueden tener distinto GPS fiable); con menos de 10 entre los dos, sin %. */
  const porMin = (v: number, mv: number | undefined) => (m && mv != null && mv > 0 && v + mv >= 10 ? ((v / a.min) / (mv / m.min) - 1) * 100 : null);
  /* Jueces, 08/12/2026 (tarde): la media en la misma unidad que el %, llevada a los minutos de jugador de hoy (si no, 22 frente a 24 no da −5 %). */
  const aj = (mv: number) => coma(m ? mv * (a.min / m.min) : mv, 1);
  const filas: { t: string; v: string; pie?: string; med?: string; d: number | null; puntos?: boolean; c: string }[] = [
    { t: "Rupturas", v: String(a.R), pie: `${a.Rok} buscadas con pase`, med: m ? aj(m.R) : undefined, d: porMin(a.R, m?.R), c: C.tipo.R },
    { t: "Desmarques", v: String(a.D), pie: `${a.Dok} con pase`, med: m ? aj(m.D) : undefined, d: porMin(a.D, m?.D), c: C.tipo.A },
    { t: "Llegadas al área", v: String(a.area), med: m ? aj(m.area) : undefined, d: porMin(a.area, m?.area), c: C.verde },
    { t: "Conducciones", v: String(a.C), med: m ? aj(m.C) : undefined, d: porMin(a.C, m?.C), c: C.tipo.C },
    { t: "Repliegues", v: String(a.P), pie: `${a.Pdet} acaban por detrás del balón`, med: m ? aj(m.P) : undefined, d: porMin(a.P, m?.P), c: C.tipo.P },
    { t: "Presiones", v: String(a.Q), med: m ? aj(m.Q) : undefined, d: porMin(a.Q, m?.Q), c: C.tipo.Q },
  ];
  if (a.perd > 0) {
    const pc = (x: number, de: number) => (de ? (x / de) * 100 : 0);
    filas.push({ t: "Tras perder: 2+ encima", v: `${Math.round(pc(a.dos, a.perd))} %`, pie: `${a.dos} de ${a.perd} pérdidas, en 5 s`, med: m && m.perd ? `${Math.round(pc(m.dos, m.perd))} %` : undefined, d: m && m.perd ? pc(a.dos, a.perd) - pc(m.dos, m.perd) : null, puntos: true, c: C.rojo });
    filas.push({ t: "Robo en 8 s tras perder", v: `${Math.round(pc(a.robo8, a.perd))} %`, pie: `${a.robo8} de ${a.perd}`, med: m && m.perd ? `${Math.round(pc(m.robo8, m.perd))} %` : undefined, d: m && m.perd ? pc(a.robo8, a.perd) - pc(m.robo8, m.perd) : null, puntos: true, c: C.verde });
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2, flex: 1, minHeight: 0 }}>
      {filas.map((f) => (
        <div key={f.t} style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 62px 142px", alignItems: "center", gap: 8, padding: "2px 0", borderTop: `1px solid ${C.borde}`, lineHeight: 1.15 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 15, fontWeight: 650, color: C.texto, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              <span style={{ display: "inline-block", width: 8, height: 8, borderRadius: 2, background: f.c, marginRight: 7, verticalAlign: "middle" }} />
              {f.t}
            </div>
            {f.pie && <div style={{ fontSize: 13.5, color: C.tenue, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{f.pie}</div>}
          </div>
          <b style={{ fontSize: 22, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{f.v}</b>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {f.med != null && (
              <span style={{ fontSize: 14, color: C.suave, whiteSpace: "nowrap" }}>
                {etq} {f.med}
              </span>
            )}
            <Dif d={f.d} etq="" tenue={tenue} puntos={f.puntos} />
          </div>
        </div>
      ))}
      <div style={{ fontSize: 13.5, color: C.tenue, marginTop: "auto", lineHeight: 1.3 }}>
        Carreras de 1 s o más a más de 19,8 km/h ({coma(a.min)}′ de jugador con GPS fiable). {etq}, llevada a esos minutos · pt = puntos
      </div>
    </div>
  );
}

function CampoRupturas({ p, cortos, ancho }: { p: PartidoCondicional; cortos: Map<string, string>; ancho: number }) {
  const C = usePaleta();
  const vale = new Set(p.jugadores.map((j, i) => (deCampo(j) ? i : -1)).filter((i) => i >= 0));
  const rs = (p.acciones?.lista ?? []).filter((a) => a[0] === "R" && vale.has(a[1])).sort((a, b) => a[8] - b[8]);
  const top = [...rs].sort((a, b) => b[8] - a[8]).slice(0, 3);
  const w = ancho / 450;
  return (
    <>
      <Campo ancho={ancho}>
        {(sx, sy) => (
          <>
            {rs.map((a, i) => (
              <g key={i}>
                <Flecha x1={sx(a[4])} y1={sy(a[5])} x2={sx(a[6])} y2={sy(a[7])} c={colorVel(a[8], C)} w={(a[10] ? 3.4 : 2.2) * Math.max(0.8, w)} />
                {a[12] & 1 ? <circle cx={sx(a[6])} cy={sy(a[7])} r={4.5} fill={C.rotulo} stroke={C.halo} strokeWidth={1.5} /> : null}
              </g>
            ))}
            {rotulos(top.map((a, i) => ({ id: String(i), x: sx(a[6]), y: sy(a[7]), t: `${cortos.get(p.jugadores[a[1]]?.nombre ?? "") ?? ""} ${coma(a[8], 1)}` })), sx(100)).map((r) => (
              <text key={r.id} x={r.x} y={r.y} textAnchor="middle" fontSize={14} fontWeight={700} fill={C.rotulo} stroke={C.halo} strokeWidth={3} paintOrder="stroke">
                {r.t}
              </text>
            ))}
          </>
        )}
      </Campo>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 6, fontSize: 14, color: C.suave, flexWrap: "wrap" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          19,8
          <span style={{ display: "inline-block", width: 70, height: 7, borderRadius: 4, background: `linear-gradient(90deg, ${colorVel(19.8, C)}, ${colorVel(26, C)}, ${colorVel(32, C)})` }} />
          32+ km/h
        </span>
        <span>gruesa: sprint</span>
        <span>● recibe el pase</span>
      </div>
    </>
  );
}

function CampoPerdidas({ p, ancho }: { p: PartidoCondicional; ancho: number }) {
  const C = usePaleta();
  const perd = p.acciones?.presionTrasPerdida.perdidas ?? [];
  const k = ancho / 450;
  return (
    <>
      <Campo ancho={ancho}>
        {(sx, sy) => (
          <>
            {perd.map((q, i) => {
              const [, , px, py, rec, quien] = q;
              const c = rec != null && rec <= 8 ? C.verde : C.rojo;
              const r = (5 + quien.length * 2.6) * Math.max(0.8, k);
              return (
                <g key={i}>
                  <circle cx={sx(px)} cy={sy(py)} r={r} fill={c} fillOpacity={0.3} stroke={c} strokeWidth={quien.length >= 2 ? 2.4 : 1.2} />
                  {quien.length >= 3 && (
                    <text x={sx(px)} y={sy(py) + 4} textAnchor="middle" fontSize={13} fontWeight={700} fill={C.rotulo}>
                      {quien.length}
                    </text>
                  )}
                </g>
              );
            })}
          </>
        )}
      </Campo>
      <div style={{ display: "flex", gap: 12, marginTop: 6, fontSize: 14, color: C.suave, flexWrap: "wrap" }}>
        <span>
          <b style={{ color: C.verde }}>●</b> robamos en 8 s
        </span>
        <span>
          <b style={{ color: C.rojo }}>●</b> no
        </span>
        <span>tamaño: cuántos encima (número, de 3)</span>
      </div>
    </>
  );
}

const estadoDe = (C: Paleta): Record<Conclusion["estado"], { t: string; c: string }> => ({
  corregir: { t: "A corregir", c: C.naranja },
  vigilar: { t: "A vigilar", c: C.suave },
  bien: { t: "Va bien", c: C.verde },
});

function Conclusiones({ conc, movil }: { conc: Conclusion[]; movil: boolean }) {
  const C = usePaleta();
  /* Tres líneas por tarjeta (jueces, 08/12/2026, tarde): la cifra con su base, la tarea y la barra hoy → objetivo. El texto entero, debajo de la lámina. */
  const ancho = movil ? A_MOVIL - 30 : Math.floor((1478 - 24) / Math.max(1, conc.length)) - 30;
  return (
    <div style={{ display: "grid", gridTemplateColumns: movil ? "minmax(0,1fr)" : `repeat(${conc.length}, minmax(0,1fr))`, gap: 12, flex: 1, minHeight: 0 }}>
      {conc.map((c) => {
        const e = estadoDe(C)[c.estado];
        return (
          <div key={c.clave} style={{ borderTop: `4px solid ${e.c}`, background: `rgba(${C.ink},0.03)`, borderRadius: 12, padding: "10px 14px", minWidth: 0, display: "flex", flexDirection: "column", gap: 5 }}>
            <div style={{ fontSize: 13.5, letterSpacing: "0.1em", textTransform: "uppercase", color: e.c, fontWeight: 800 }}>
              {e.t} · {c.t}
            </div>
            <div style={{ fontSize: 18, fontWeight: 700, lineHeight: 1.25, color: C.texto }}>{c.corto}</div>
            {c.extra && <div style={{ fontSize: 14.5, lineHeight: 1.3, color: C.suave }}>{c.extra}</div>}
            <div style={{ marginTop: "auto", borderTop: `1px solid ${C.borde}`, paddingTop: 7, display: "flex", flexDirection: "column", gap: 4 }}>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                <span style={{ fontSize: 14, fontWeight: 800, letterSpacing: "0.08em", color: C.fondo, background: C.oro, borderRadius: 6, padding: "1px 7px", flex: "none", marginTop: 1 }}>{c.md}</span>
                <span style={{ fontSize: 15, lineHeight: 1.28, color: C.texto, fontWeight: 600 }}>{c.tarea}</span>
              </div>
              <Medidor meta={c.meta} ancho={ancho} />
              {c.meta.nota && <div style={{ fontSize: 13.5, color: C.suave, lineHeight: 1.25 }}>{c.meta.nota}</div>}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  LA LÁMINA DE UN JUGADOR                                            */
/* ------------------------------------------------------------------ */

/*
| Versión gráfica (analista, 08/12/2026: «que hable de él y se compare con el
| promedio del equipo, con sus compañeros de posición y con él mismo en otros
| partidos; menos texto explicativo; visualizaciones muy top»).
| Un solo lenguaje en toda la lámina, la PISTA: los compañeros de hoy (puntos;
| violeta, los de su puesto), la mediana del resto del equipo (raya gris), la
| de su línea (raya violeta), su media de otras jornadas (anillo) y él (oro).
| - Cabecera: sus cuatro cifras con su serie de partidos y su diferencia con su media.
| - Tira: el dato que manda (dos líneas, sin frase) y su tarea con la barra «hoy → objetivo».
| - Campo, perfil físico (6 pistas) y por momentos (metros y carrera rápida).
| - Con y sin balón frente al equipo (por 90′), minuto a minuto y partido a partido.
*/

function escala(vals: (number | null | undefined)[], pad = 0.12) {
  const v = vals.filter((x): x is number => x != null && Number.isFinite(x));
  let lo = v.length ? Math.min(...v) : 0;
  let hi = v.length ? Math.max(...v) : 1;
  if (hi - lo < 1e-9) {
    lo -= Math.max(1, Math.abs(lo) * 0.1);
    hi += Math.max(1, Math.abs(hi) * 0.1);
  }
  const r = hi - lo;
  return { lo: lo - r * pad, hi: hi + r * pad };
}

/** Una pista: compañeros (puntos), equipo (raya gris), su línea (raya violeta), su media (anillo) y él (oro con halo). */
function PistaSvg({ ancho, alto = 24, lo, hi, valor, puntos = [], equipo, linea, media }: { ancho: number; alto?: number; lo: number; hi: number; valor: number; puntos?: { v: number; linea: boolean }[]; equipo?: number | null; linea?: number | null; media?: number | null }) {
  const C = usePaleta();
  const x = (v: number) => 9 + ((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo || 1)) * (ancho - 18);
  const cy = alto / 2;
  const xv = x(valor);
  const r = alto < 20 ? 0.75 : 1;
  return (
    <svg width={ancho} height={alto} viewBox={`0 0 ${ancho} ${alto}`} style={{ display: "block", flex: "none", overflow: "visible" }}>
      <defs>
        <linearGradient id="post-pista-oro" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor={C.oro} stopOpacity={0} />
          <stop offset="1" stopColor={C.oro} stopOpacity={0.6} />
        </linearGradient>
        <radialGradient id="post-halo">
          <stop offset="0" stopColor={C.oro} stopOpacity={0.6} />
          <stop offset="1" stopColor={C.oro} stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect x={9} y={cy - 2} width={ancho - 18} height={4} rx={2} fill={`rgba(${C.ink},0.07)`} />
      <rect x={9} y={cy - 2} width={Math.max(0, xv - 9)} height={4} rx={2} fill="url(#post-pista-oro)" />
      {puntos.map((p, i) => (
        <circle key={i} cx={x(p.v)} cy={cy} r={3.3 * r} fill={p.linea ? C.mLinea : `rgba(${C.ink},0.34)`} fillOpacity={p.linea ? 0.85 : 1} />
      ))}
      {equipo != null && <rect x={x(equipo) - 1.25} y={cy - 9 * r} width={2.5} height={18 * r} rx={1.2} fill={C.mEquipo} />}
      {linea != null && <rect x={x(linea) - 1.25} y={cy - 9 * r} width={2.5} height={18 * r} rx={1.2} fill={C.mLinea} />}
      {media != null && <circle cx={x(media)} cy={cy} r={6.2 * r} fill="none" stroke={C.mMedia} strokeWidth={2} />}
      <circle cx={xv} cy={cy} r={13 * r} fill="url(#post-halo)" />
      <circle cx={xv} cy={cy} r={6.5 * r} fill={C.oro} stroke={C.halo} strokeWidth={2} />
    </svg>
  );
}

/** La leyenda de las pistas: tres marcas (jueces, 08/12/2026, tarde: «máximo 3 símbolos por gráfico»). */
function LeyendaPista({ linea = true }: { linea?: boolean }) {
  const C = usePaleta();
  const it = (marca: ReactNode, t: string) => (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 5, whiteSpace: "nowrap" }}>
      <svg width={14} height={14} viewBox="0 0 14 14" style={{ display: "block" }}>
        {marca}
      </svg>
      {t}
    </span>
  );
  return (
    <div style={{ display: "flex", gap: "2px 14px", fontSize: 14, color: C.suave, flexWrap: "wrap", marginBottom: 4 }}>
      {it(<circle cx={7} cy={7} r={5.5} fill={C.oro} />, "él")}
      {linea && it(<rect x={5.8} y={1} width={2.6} height={12} rx={1} fill={C.mLinea} />, "mediana de su puesto")}
      {it(
        <>
          <circle cx={4} cy={7} r={3} fill={`rgba(${C.ink},0.4)`} />
          <circle cx={10.5} cy={7} r={3} fill={C.mLinea} fillOpacity={0.85} />
        </>,
        "compañeros (violeta, su puesto)",
      )}
    </div>
  );
}

/** La diferencia con una referencia, con el color de su marca. Más no es siempre mejor: tinta neutra. */
function DifMarca({ v, base, color, etq, aro = false }: { v: number; base: number | null; color: string; etq: string; aro?: boolean }) {
  const C = usePaleta();
  if (base == null || !base) return null;
  const d = Math.round(((v - base) / Math.abs(base)) * 100);
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
      <span style={{ width: 7, height: 7, borderRadius: 99, background: aro ? "transparent" : color, border: aro ? `1.5px solid ${color}` : "none", boxSizing: "border-box" }} />
      <span style={{ color: C.tenue }}>{etq}</span>
      <b style={{ color: C.texto, fontWeight: 650 }}>{d === 0 ? "=" : `${d > 0 ? "+" : "−"}${Math.abs(d)} %`}</b>
    </span>
  );
}

/** Su físico del partido: seis pistas frente a sus compañeros y a la mediana de su puesto; equipo y su media, en cifra debajo. */
function PerfilFisico({ filas, ancho, etMedia, portero, corto = false }: { filas: Pista[]; ancho: number; etMedia: string; portero: boolean; corto?: boolean }) {
  const C = usePaleta();
  const etM = etMedia && etMedia.length <= 5 ? etMedia : "media";
  /* El portero (o quien no tiene con quién compararse): sus cifras, grandes, y su diferencia con su media si la hay. */
  if (portero || !filas.some((f) => f.puntos.length || f.equipo != null || f.linea != null))
    return (
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0,1fr))", gap: "16px 18px", alignContent: "start" }}>
        {filas.map((f) => (
          <div key={f.k} style={{ borderLeft: `3px solid ${C.oro}55`, paddingLeft: 12 }}>
            <div style={{ fontSize: 13.5, color: C.suave, textTransform: "uppercase", letterSpacing: "0.08em" }}>{f.t}</div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
              <span style={{ fontSize: 36, fontWeight: 800, color: C.oro, fontVariantNumeric: "tabular-nums", lineHeight: 1.05 }}>{coma(f.valor, f.dec)}</span>
              <span style={{ fontSize: 13.5, color: C.tenue }}>{f.unidad}</span>
            </div>
            {f.media != null && (
              <div style={{ fontSize: 13.5 }}>
                <DifMarca v={f.valor} base={f.media} color={C.mMedia} etq={etM} aro />
              </div>
            )}
          </div>
        ))}
      </div>
    );
  const wp = ancho - 132 - 84 - 16;
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      <LeyendaPista linea={filas.some((f) => f.linea != null)} />
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", flex: 1, minHeight: 0 }}>
        {filas.map((f) => {
          const { lo, hi } = escala([f.valor, ...f.puntos.map((p) => p.v), f.linea]);
          /* Con menos de 30′, fuera de sus minutos (sprints, punta…), la cifra sola: sin % ni puesto (jueces, 08/12/2026, tarde). */
          const sinComp = corto && !f.sub;
          return (
            <div key={f.k} style={{ display: "grid", gridTemplateColumns: `132px ${wp}px 84px`, gap: 8, alignItems: "center" }}>
              <div style={{ minWidth: 0, lineHeight: 1.15 }}>
                <div style={{ fontSize: 15, fontWeight: 650 }}>{f.t}</div>
                <div style={{ fontSize: 14, color: C.tenue, whiteSpace: "nowrap" }}>{f.unidad}</div>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 1, minWidth: 0 }}>
                <PistaSvg ancho={wp} alto={22} lo={lo} hi={hi} valor={f.valor} puntos={f.puntos} linea={f.linea} />
                {sinComp ? (
                  <div style={{ fontSize: 14, paddingLeft: 9, color: C.tenue }}>base corta: sin %</div>
                ) : (
                  <div style={{ display: "flex", gap: 8, fontSize: 13.5, paddingLeft: 9, whiteSpace: "nowrap" }}>
                    <DifMarca v={f.valor} base={f.linea} color={C.mLinea} etq="puesto" />
                    <DifMarca v={f.valor} base={f.equipo} color={C.mEquipo} etq="eq." />
                    <DifMarca v={f.valor} base={f.media} color={C.mMedia} etq={etM} aro />
                  </div>
                )}
              </div>
              <div style={{ textAlign: "right", lineHeight: 1.05 }}>
                <div style={{ fontSize: 26, fontWeight: 800, color: C.oro, fontVariantNumeric: "tabular-nums" }}>{coma(f.valor, f.dec)}</div>
                {f.puesto != null && !sinComp && (
                  <div style={{ fontSize: 15, color: C.suave, marginTop: 2, whiteSpace: "nowrap" }}>
                    <b style={{ color: C.texto, fontWeight: 800 }}>{f.puesto}.º</b> de {f.de}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const CORTO_MOMENTO: Partial<Record<ClaveMomento, string>> = { ataqueOrg: "Ataque org.", defensaOrg: "Defensa org." };

/** Por momentos: metros y carrera rápida por minuto, con la misma escala en toda la columna (los momentos se comparan entre sí). Marcas: él, su puesto, su media. */
function MomentosPistas({ filas, kTarea, ancho, etMedia, soloMetros = false }: { filas: FilaJugador[]; kTarea: ClaveMomento | null; ancho: number; etMedia: string; soloMetros?: boolean }) {
  const C = usePaleta();
  const sM = escala(filas.flatMap((f) => [f.suyo.mMin, f.media?.mMin, f.linea?.mMin]), 0.06);
  const sH = escala(filas.flatMap((f) => [f.suyo.hsrMin, f.media?.hsrMin, f.linea?.hsrMin]), 0.06);
  const lab = 122;
  const col = soloMetros ? ancho - lab - 8 : (ancho - lab - 16) / 2;
  const wp = col - 52;
  const etM = etMedia && etMedia.length <= 5 ? etMedia : "su media";
  const cols = soloMetros ? `${lab}px ${col}px` : `${lab}px ${col}px ${col}px`;
  return (
    <div style={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
      <div style={{ display: "grid", gridTemplateColumns: cols, gap: 8, fontSize: 14, color: C.suave, marginBottom: 2, alignItems: "center" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 5, whiteSpace: "nowrap", color: C.tenue }}>
          {filas.some((f) => f.linea) && (
            <>
              <svg width={10} height={14} viewBox="0 0 10 14" style={{ display: "block" }}>
                <rect x={3.7} y={1} width={2.6} height={12} rx={1} fill={C.mLinea} />
              </svg>
              puesto
            </>
          )}
          {filas.some((f) => f.media) && (
            <>
              <svg width={14} height={14} viewBox="0 0 14 14" style={{ display: "block", marginLeft: 4 }}>
                <circle cx={7} cy={7} r={4.6} fill="none" stroke={C.mMedia} strokeWidth={1.8} />
              </svg>
              {etM}
            </>
          )}
        </span>
        <span style={{ paddingLeft: 9 }}>Metros / min</span>
        {!soloMetros && <span style={{ paddingLeft: 9 }}>Carrera rápida / min</span>}
      </div>
      <div style={{ display: "flex", flexDirection: "column", justifyContent: filas.length >= 5 ? "space-between" : "flex-start", gap: filas.length >= 5 ? 0 : 12, flex: 1, minHeight: 0 }}>
        {filas.map((f) => {
          const oro = f.k === kTarea;
          const celda = (v: number, dec: number, s: { lo: number; hi: number }, l?: number | null, m?: number | null) => (
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <PistaSvg ancho={wp} alto={20} lo={s.lo} hi={s.hi} valor={v} linea={l} media={m} />
              <b style={{ fontSize: 17, fontVariantNumeric: "tabular-nums", color: oro ? C.oro : C.texto, minWidth: 40, textAlign: "right" }}>{coma(v, dec)}</b>
            </div>
          );
          return (
            <div
              key={f.k}
              style={{ display: "grid", gridTemplateColumns: cols, gap: 8, alignItems: "center", opacity: f.corto ? 0.5 : 1, borderRadius: 10, padding: "1px 6px", margin: "0 -6px", background: oro ? "linear-gradient(90deg, rgba(200,169,107,0.22), rgba(200,169,107,0.04))" : undefined, boxShadow: oro ? `inset 3px 0 0 ${C.oro}` : undefined }}
            >
              <div style={{ minWidth: 0, lineHeight: 1.12 }}>
                <div style={{ fontSize: 15, fontWeight: 650, color: oro ? C.oro : C.texto, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{CORTO_MOMENTO[f.k] ?? f.t}</div>
                <div style={{ fontSize: 14, color: C.tenue, whiteSpace: "nowrap" }}>
                  {coma(f.suyo.min)}′{f.corto ? " · tendencia" : oro ? " · su tarea" : ""}
                </div>
              </div>
              {celda(f.suyo.mMin, 0, sM, f.linea?.mMin, f.media?.mMin)}
              {!soloMetros && celda(f.suyo.hsrMin, 1, sH, f.linea?.hsrMin, f.media?.hsrMin)}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Con y sin balón frente al resto del equipo: el número del partido; la pista, por 90′ (minutos distintos). */
function AccionesFrente({ con, sin, ancho, movil }: { con: Pista[]; sin: Pista[]; ancho: number; movil: boolean }) {
  const C = usePaleta();
  const dos = con.length > 0 && sin.length > 0;
  const wcol = dos && !movil ? (ancho - 22) / 2 : ancho;
  const grupo = (t: string, color: string, filas: Pista[]) =>
    filas.length > 0 && (
      <div style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0, width: wcol }}>
        <div style={{ fontSize: 14, letterSpacing: "0.12em", textTransform: "uppercase", color, fontWeight: 700 }}>{t}</div>
        {filas.map((f) => {
          const { lo, hi } = escala([f.valor, ...f.puntos.map((p) => p.v)]);
          return (
            <div key={f.k} style={{ minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 6, lineHeight: 1.1 }}>
                <span style={{ fontSize: 14, color: C.suave, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", flex: 1, minWidth: 0 }}>
                  {f.t}
                  {f.sub ? <span style={{ color: C.tenue }}> · {f.sub}</span> : null}
                </span>
                {f.puesto != null && (
                  <span style={{ fontSize: 13.5, color: C.tenue, whiteSpace: "nowrap" }}>
                    <b style={{ color: C.texto }}>{f.puesto}.º</b>/{f.de}
                  </span>
                )}
                <b style={{ fontSize: 18, fontVariantNumeric: "tabular-nums", color: C.oro, minWidth: 34, textAlign: "right" }}>{f.txt ?? coma(f.valor, f.dec)}</b>
              </div>
              {f.puntos.length >= 3 && <PistaSvg ancho={wcol} alto={14} lo={lo} hi={hi} valor={f.valor} puntos={f.puntos} />}
            </div>
          );
        })}
      </div>
    );
  return (
    <div style={{ display: "flex", gap: 22, flex: 1, minHeight: 0, flexDirection: movil && dos ? "column" : "row" }}>
      {grupo("Con balón · Opta", C.azul, con)}
      {grupo("Sin balón · GPS + Opta", C.naranja, sin)}
    </div>
  );
}

/** Un área suave (con su línea) de una serie por minuto, en tramos (cada parte, la suya). */
function areaDe(pts: { x: number; y: number }[], base: number) {
  if (pts.length < 2) return { area: "", linea: "" };
  const linea = pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  return { area: `${linea} L${pts[pts.length - 1].x.toFixed(1)},${base} L${pts[0].x.toFixed(1)},${base} Z`, linea };
}

/** Su partido minuto a minuto: metros (oro) y carrera rápida (rojo) suavizados, el equipo de fondo y sus acciones de Opta arriba. */
function MinutoArea({ p, j, o, mejor, ancho, alto }: { p: PartidoCondicional; j: JugadorCondicional; o: OptaJugador | null; mejor: ReturnType<typeof minutosJugador>["mejor"]; ancho: number; alto: number }) {
  const C = usePaleta();
  const lat = useMemo(() => latido(p, null, null), [p]);
  const x = (pos: number) => 30 + (pos / lat.eje.total) * (ancho - 36);
  const pm = j.porMinuto ?? [];
  const base = alto - 20;
  const top = 36;
  const max = Math.max(150, ...pm.map((q) => q[2]));
  const y = (v: number) => top + (1 - Math.max(0, v) / max) * (base - top);
  const partes = [1, 2].map((parte) => {
    const xs = pm.filter((q) => q[0] === parte);
    const m = suaviza(xs.map((q) => q[2]), 3);
    const ai = suaviza(xs.map((q) => q[3]), 3);
    const px = xs.map((q) => x(lat.eje.pos(parte, q[1]) + 0.5));
    return { m: areaDe(px.map((xx, i) => ({ x: xx, y: y(m[i]) })), base), ai: areaDe(px.map((xx, i) => ({ x: xx, y: y(ai[i]) })), base) };
  });
  const eq = lat.minutos.filter((m) => m.mMin != null);
  const eqLinea = [1, 2].map((parte) =>
    eq
      .filter((m) => m.parte === parte)
      .map((m, i) => `${i ? "L" : "M"}${x(m.pos + 0.5).toFixed(1)},${y(m.mMin!).toFixed(1)}`)
      .join(" "),
  );
  const porMin = new Map<string, Ev[]>();
  for (const e of o?.eventos ?? []) {
    const k = `${e.parte}-${Math.floor(e.reloj)}`;
    porMin.set(k, [...(porMin.get(k) ?? []), e]);
  }
  return (
    <svg width={ancho} height={alto} viewBox={`0 0 ${ancho} ${alto}`} style={{ display: "block", maxWidth: "100%", flex: "none" }}>
      <defs>
        <linearGradient id="post-area-oro" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={C.oro} stopOpacity={0.55} />
          <stop offset="1" stopColor={C.oro} stopOpacity={0.02} />
        </linearGradient>
        <linearGradient id="post-area-rojo" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={C.rojoArea} stopOpacity={0.85} />
          <stop offset="1" stopColor={C.rojoArea} stopOpacity={0.08} />
        </linearGradient>
      </defs>
      {[50, 100, 150].map((v) =>
        v <= max ? (
          <g key={v}>
            <line x1={30} x2={ancho - 6} y1={y(v)} y2={y(v)} stroke={`rgba(${C.ink},0.06)`} />
            <text x={24} y={y(v) + 4} fontSize={12.5} fill={C.tenue} textAnchor="end">
              {v}
            </text>
          </g>
        ) : null,
      )}
      {mejor && (
        <>
          <rect x={x(lat.eje.pos(mejor.parte, mejor.desde))} y={top - 2} width={x(lat.eje.pos(mejor.parte, mejor.hasta + 1)) - x(lat.eje.pos(mejor.parte, mejor.desde))} height={base - top + 2} fill={C.oro} opacity={0.1} rx={4} />
          <text x={Math.min(ancho - 150, Math.max(32, x(lat.eje.pos(mejor.parte, mejor.desde))))} y={top - 5} fontSize={13} fontWeight={700} fill={C.oro}>
            mejor 5′ · {coma(mejor.mMin)} m/min
          </text>
        </>
      )}
      {partes.map((q, i) => (
        <g key={i}>
          <path d={q.m.area} fill="url(#post-area-oro)" />
          <path d={q.m.linea} fill="none" stroke={C.oro} strokeWidth={2} strokeLinejoin="round" />
          <path d={q.ai.area} fill="url(#post-area-rojo)" />
          <path d={q.ai.linea} fill="none" stroke={C.rojoLinea} strokeWidth={1.4} strokeLinejoin="round" />
        </g>
      ))}
      {eqLinea.map((d, i) => (d ? <path key={i} d={d} fill="none" stroke={C.mMedia} strokeOpacity={0.5} strokeWidth={1.2} strokeDasharray="3 3" /> : null))}
      {[...porMin.entries()].map(([k, evs]) => {
        const [parte, mi] = k.split("-").map(Number);
        const cx = x(lat.eje.pos(parte, mi) + 0.5);
        const gol = evs.some((e) => e.tipo === "Goal");
        const tiro = evs.some((e) => TIROS.has(e.tipo));
        const rec = evs.some((e) => e.tipo === "BallRecovery" || e.tipo === "Interception" || (e.tipo === "Tackle" && e.ok));
        const pierde = evs.some((e) => (e.tipo === "Pass" && !e.ok && !e.saque) || e.tipo === "Dispossessed");
        const c = gol || tiro ? C.oro : rec ? C.verde : pierde ? C.rojo : C.azul;
        return <circle key={k} cx={cx} cy={14} r={gol || tiro ? 4.5 : 2 + Math.min(2.5, evs.length * 0.6)} fill={gol ? C.oro : c} fillOpacity={gol || tiro ? 1 : 0.85} stroke={tiro && !gol ? C.oro : "none"} />;
      })}
      <line x1={x(lat.eje.inicio2)} x2={x(lat.eje.inicio2)} y1={6} y2={base} stroke={`rgba(${C.ink},0.25)`} strokeDasharray="2 3" />
      <line x1={30} x2={ancho - 6} y1={base} y2={base} stroke={`rgba(${C.ink},0.22)`} />
      {[0, 15, 30, 45, 60, 75, 90].map((mi) => (
        <text key={mi} x={x(mi < 45 ? lat.eje.pos(1, mi) : lat.eje.pos(2, mi))} y={base + 14} fontSize={13} fill={C.tenue} textAnchor="middle">
          {mi}′
        </text>
      ))}
    </svg>
  );
}

/** Él, partido a partido: cuatro series pequeñas (esta jornada en oro, su media de las otras en discontinua). */
function PartidoAPartido({ filas, ancho, alto }: { filas: ReturnType<typeof temporadaJugador>; ancho: number; alto: number }) {
  const C = usePaleta();
  const v = filas.slice(-8);
  const series = [
    { t: "Metros / min", dec: 0, f: (r: (typeof v)[number]) => r.mMin },
    { t: "Carrera rápida / min", dec: 1, f: (r: (typeof v)[number]) => r.hsrMin },
    { t: "Sprints / 90′", dec: 1, f: (r: (typeof v)[number]) => (r.min ? (r.sprints / r.min) * 90 : 0) },
    { t: "Punta · km/h", dec: 1, f: (r: (typeof v)[number]) => r.vmax },
  ];
  const w = (ancho - 14) / 2;
  const h = (alto - 10) / 2;
  return (
    <div style={{ display: "grid", gridTemplateColumns: `${w}px ${w}px`, gap: "10px 14px", flex: 1 }}>
      {series.map((s) => {
        const ys = v.map(s.f);
        const est = v.findIndex((r) => r.este);
        const otras = ys.filter((_, i) => i !== est);
        const med = otras.length ? otras.reduce((a, b) => a + b, 0) / otras.length : null;
        const hoy = est >= 0 ? ys[est] : null;
        const { lo, hi } = escala([...ys, med], 0.18);
        const gh = h - 34;
        const gx = (i: number) => 8 + (v.length === 1 ? (w - 16) / 2 : (i / (v.length - 1)) * (w - 16));
        const gy = (val: number) => 4 + (1 - (val - lo) / (hi - lo || 1)) * (gh - 8);
        const pts = ys.map((val, i) => ({ x: gx(i), y: gy(val) }));
        const { area, linea } = areaDe(pts, gh);
        const d = hoy != null && med ? Math.round(((hoy - med) / med) * 100) : null;
        return (
          <div key={s.t} style={{ minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 6, lineHeight: 1.1 }}>
              <span style={{ fontSize: 13.5, color: C.suave, flex: 1, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s.t}</span>
              {d != null && <span style={{ fontSize: 13, color: C.texto, fontWeight: 650, fontVariantNumeric: "tabular-nums" }}>{d === 0 ? "=" : `${d > 0 ? "+" : "−"}${Math.abs(d)} %`}</span>}
              {hoy != null && <b style={{ fontSize: 17, color: C.oro, fontVariantNumeric: "tabular-nums" }}>{coma(hoy, s.dec)}</b>}
            </div>
            <svg width={w} height={gh + 16} viewBox={`0 0 ${w} ${gh + 16}`} style={{ display: "block", overflow: "visible" }}>
              <defs>
                <linearGradient id="post-serie" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0" stopColor={C.mMedia} stopOpacity={0.16} />
                  <stop offset="1" stopColor={C.mMedia} stopOpacity={0} />
                </linearGradient>
              </defs>
              {area && <path d={area} fill="url(#post-serie)" />}
              {linea && <path d={linea} fill="none" stroke={`rgba(${C.ink},0.55)`} strokeWidth={1.6} strokeLinejoin="round" />}
              {med != null && <line x1={4} x2={w - 4} y1={gy(med)} y2={gy(med)} stroke={C.mMedia} strokeOpacity={0.45} strokeDasharray="3 3" />}
              {pts.map((pt, i) =>
                i === est ? (
                  <g key={i}>
                    <circle cx={pt.x} cy={pt.y} r={11} fill="url(#post-halo)" />
                    <circle cx={pt.x} cy={pt.y} r={5} fill={C.oro} stroke={C.halo} strokeWidth={1.5} />
                  </g>
                ) : (
                  <circle key={i} cx={pt.x} cy={pt.y} r={3} fill={C.mMedia} fillOpacity={0.75} />
                ),
              )}
              {v.map((r, i) =>
                r.jornada != null && (v.length <= 5 || i === est || i === 0 || i === v.length - 1) ? (
                  <text key={r.partido} x={gx(i)} y={gh + 13} fontSize={12.5} textAnchor="middle" fill={i === est ? C.oro : C.tenue} fontWeight={i === est ? 700 : 400}>
                    J{r.jornada}
                  </text>
                ) : null,
              )}
            </svg>
          </div>
        );
      })}
    </div>
  );
}

/** Una cifra de cabecera con su serie de partidos y su diferencia con su media. */
function KpiSerie({ titulo, valor, unidad, serie, d, etq, movil }: { titulo: string; valor: string; unidad?: string; serie: number[]; d: number | null; etq: string; movil: boolean }) {
  const C = usePaleta();
  const w = 74;
  const h = 20;
  const { lo, hi } = escala(serie, 0.15);
  const pts = serie.map((v, i) => ({ x: 3 + (serie.length === 1 ? (w - 6) / 2 : (i / (serie.length - 1)) * (w - 6)), y: 3 + (1 - (v - lo) / (hi - lo || 1)) * (h - 6) }));
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 13.5, letterSpacing: "0.14em", textTransform: "uppercase", color: C.suave, whiteSpace: "nowrap" }}>{titulo}</div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 5 }}>
        <span style={{ fontSize: movil ? 28 : 38, fontWeight: 800, lineHeight: 1.05, fontVariantNumeric: "tabular-nums" }}>{valor}</span>
        {unidad && <span style={{ fontSize: 14.5, color: C.suave }}>{unidad}</span>}
      </div>
      {serie.length > 1 && (
        <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 1 }}>
          <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ display: "block" }}>
            <path d={pts.map((pt, i) => `${i ? "L" : "M"}${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(" ")} fill="none" stroke={`rgba(${C.ink},0.5)`} strokeWidth={1.4} />
            <circle cx={pts[pts.length - 1].x} cy={pts[pts.length - 1].y} r={3.4} fill={C.oro} />
          </svg>
          {d != null && (
            <span style={{ fontSize: 13.5, color: C.tenue, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
              {etq} <b style={{ color: C.texto }}>{d === 0 ? "=" : `${d > 0 ? "+" : "−"}${Math.abs(d)} %`}</b>
            </span>
          )}
        </div>
      )}
    </div>
  );
}

/** La barra de su tarea: dónde está hoy y dónde está el objetivo. Los dos rótulos, a los extremos (jueces, 08/12/2026, tarde: «objetivo» pisaba el «92 %»). */
function Medidor({ meta, ancho }: { meta: MetaTarea; ancho: number }) {
  const C = usePaleta();
  const max = Math.max(meta.hoy, meta.obj) * 1.12 || 1;
  const x = (v: number) => 4 + (Math.max(0, v) / max) * (ancho - 8);
  const fmtv = (v: number) => `${coma(v, meta.dec)}${meta.unidad === "%" ? " %" : ""}`;
  const xo = x(meta.obj);
  const xh = x(meta.hoy);
  return (
    <svg width={ancho} height={38} viewBox={`0 0 ${ancho} 38`} style={{ display: "block", flex: "none", overflow: "visible" }}>
      <defs>
        <linearGradient id="post-medidor" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor={C.naranja} stopOpacity={0.25} />
          <stop offset="1" stopColor={C.naranja} stopOpacity={1} />
        </linearGradient>
      </defs>
      <rect x={4} y={22} width={ancho - 8} height={10} rx={5} fill={`rgba(${C.ink},0.09)`} />
      <rect x={4} y={22} width={Math.max(6, xh - 4)} height={10} rx={5} fill="url(#post-medidor)" />
      <rect x={xo - 1.5} y={17} width={3} height={20} rx={1.5} fill={C.oro} />
      <text x={4} y={13} fontSize={14} fill={C.naranja} fontWeight={800}>
        hoy {fmtv(meta.hoy)}
      </text>
      <text x={ancho - 2} y={13} fontSize={14} fill={C.oro} fontWeight={800} textAnchor="end">
        objetivo ≥ {fmtv(meta.obj)}
        {meta.unidad !== "%" ? ` ${meta.unidad}` : ""}
      </text>
    </svg>
  );
}

function DiapoJugador({ p, j, opta, inf, todos, numero, de, movil }: { p: PartidoCondicional; j: JugadorCondicional; opta: Map<string, OptaJugador>; inf: Informe; todos: FilaIndice[]; numero: number; de: number; movil: boolean }) {
  const C = usePaleta();
  const d = useDatosJugador(p, j, inf, todos);
  const o = opta.get(j.playerId) ?? null;
  const acciones = useMemo(() => accionesFrente(p, j, opta), [p, j, opta]);
  const foto = getPlayerImage(j.nombre, "cerca");
  const t = j.momentos?.total;
  const entra = (p.equipo.cambios ?? []).find((c) => c.entra === j.nombre);
  const sale = (p.equipo.cambios ?? []).find((c) => c.sale === j.nombre);
  const conAcc = acciones.con.length + acciones.sin.length > 0;
  /* Partido a partido, con 3 jornadas o más (jueces, 08/12/2026, tarde: dos puntos dicen lo mismo que la diferencia de la cabecera). */
  const conSerie = d.temporada.length >= 3;
  /* Sus cifras de cabecera, con su serie y su diferencia con su media (por minuto: los minutos cambian). */
  const otras = d.temporada.filter((r) => !r.este);
  const prom = (f: (r: (typeof otras)[number]) => number) => (otras.length ? otras.reduce((a, r) => a + f(r), 0) / otras.length : null);
  /* Con menos de 30′, la cifra sin % (un −100 % en sprints sobre 28′ no es un hecho). */
  const dd = (hoy: number, ref: number | null) => (ref && t && t.min >= 30 ? Math.round(((hoy - ref) / ref) * 100) : null);
  const etqK = d.etMedia && d.etMedia.length <= 5 ? d.etMedia : "media";
  const s90 = (r: { sprints: number; min: number }) => (r.min ? (r.sprints / r.min) * 90 : 0);
  const kpis = t && d.gpsOk
    ? [
        { titulo: "Distancia", valor: coma(t.m / 1000, 2), unidad: "km", serie: d.temporada.map((r) => (r.mMin * r.min) / 1000), d: dd(t.mMin, prom((r) => r.mMin)) },
        { titulo: "Carrera rápida", valor: coma(t.hsr), unidad: "m", serie: d.temporada.map((r) => r.hsrMin * r.min), d: dd(t.hsrMin, prom((r) => r.hsrMin)) },
        { titulo: "Sprints", valor: coma(t.sprints), unidad: "", serie: d.temporada.map((r) => r.sprints), d: dd((t.sprints / Math.max(1, t.min)) * 90, prom(s90)) },
        { titulo: "Punta", valor: coma(t.vmax, 1), unidad: "km/h", serie: d.temporada.map((r) => r.vmax), d: dd(t.vmax, prom((r) => r.vmax)) },
      ]
    : [];
  const tarea = d.tarea;
  const tendencia = inf.aviso ? `${inf.nMedia === 1 ? `sólo ${d.etMedia || "1 jornada"}` : `media de ${inf.nMedia} jornadas`} · tendencia` : "";
  /* El titular de los casos aparte (jueces, 08/12/2026, tarde): sin GPS fiable, lo suyo de Opta; el portero, con el pie; el cambio, en sus minutos. */
  const pct = (a: number, b: number) => Math.round((a / b) * 100);
  const lineaOpta = o
    ? [o.pases >= 5 ? `${o.pasesOk} de ${o.pases} pases buenos (${pct(o.pasesOk, o.pases)} %)` : "", o.remates ? `${o.remates} ${o.remates === 1 ? "remate" : "remates"} (xG ${coma(o.xg, 2)})` : "", o.recuperaciones ? `${o.recuperaciones} ${o.recuperaciones === 1 ? "recuperación" : "recuperaciones"}` : ""].filter(Boolean).join(" · ")
    : "";
  const mtv = motivoGps(j.motivo);
  const fm = d.perfil.find((f) => f.k === "mMin");
  const fh = d.perfil.find((f) => f.k === "hsrMin");
  const tramo = fm?.sub ?? "";
  const lineaCorta = d.lineaEs.replace(/^los otros /, "los ");
  const aparte: { corto: string; dato: string } | null = !d.gpsOk
    ? { corto: `${mtv ? mtv.charAt(0).toUpperCase() + mtv.slice(1) : "GPS no fiable"}: fuera de las cuentas físicas`, dato: lineaOpta ? `Su partido (Opta): ${lineaOpta}` : "" }
    : d.portero && t && o && o.pases >= 5
      ? { corto: `Con el pie: ${o.pasesOk} de ${o.pases} pases buenos (${pct(o.pasesOk, o.pases)} %)`, dato: `${coma(t.mMin)} m/min · ${coma(t.m / 1000, 1)} km en ${coma(t.min)}′${fm?.media ? ` · ${d.etMedia || "su media"}: ${coma(fm.media)} m/min` : ""}` }
      : tramo && fm && t
        ? {
            corto: `${tramo}: ${coma(fm.valor)} m/min${fm.linea != null ? ` frente a ${coma(fm.linea)} de ${lineaCorta}` : fm.equipo != null ? ` frente a ${coma(fm.equipo)} del equipo` : ""} en esos minutos`,
            dato: `Carrera rápida ${coma(fh?.valor ?? t.hsrMin, 1)} m/min${fh?.linea != null ? ` (${lineaCorta}: ${coma(fh.linea, 1)})` : ""}${t.min < 30 ? ` · base corta: ${coma(t.min)}′` : ""}`,
          }
        : null;

  return (
    <Lamina etiqueta={`Post partido de ${j.nombre}`} movil={movil} pie={d.pie}>
      <header style={{ display: "flex", alignItems: movil ? "flex-start" : "center", gap: movil ? 12 : 22, height: movil ? undefined : 96, flex: "none", flexWrap: movil ? "wrap" : "nowrap" }}>
        <div style={{ width: movil ? 78 : 92, height: movil ? 78 : 92, borderRadius: 999, padding: 3, flex: "none", background: `conic-gradient(from 210deg, ${C.oro}, #fff3d6, ${C.oro}, #6b5426, ${C.oro})` }}>
          <div style={{ width: "100%", height: "100%", borderRadius: 999, overflow: "hidden", background: `radial-gradient(circle at 50% 30%, ${C.oro}55, ${C.fondo})`, display: "grid", placeItems: "center" }}>
            {foto ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={foto} alt="" crossOrigin="anonymous" style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "top" }} />
            ) : (
              <span style={{ fontSize: 40, fontWeight: 800, color: C.oro }}>{j.dorsal ?? ""}</span>
            )}
          </div>
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <span style={{ fontSize: 13.5, letterSpacing: "0.2em", textTransform: "uppercase", color: C.oro, fontWeight: 700 }}>
              Post partido{p.jornada ? ` · J${p.jornada}` : ""} · {p.goles.nuestros != null && p.goles.suyos != null ? `${p.goles.nuestros}-${p.goles.suyos} ` : ""}vs {p.rival} · {numero}/{de}
            </span>
            {tendencia && d.gpsOk && <Tend texto={tendencia} />}
          </div>
          <div style={{ fontSize: movil ? 32 : 48, fontWeight: 800, lineHeight: 1.02, letterSpacing: "-0.015em", whiteSpace: movil ? "normal" : "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {j.dorsal != null && <span style={{ color: C.oro, marginRight: 12 }}>{j.dorsal}</span>}
            {j.nombre}
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4 }}>
            {[
              PUESTO_ES[j.puesto ?? ""] ?? j.puesto ?? "",
              t ? `${coma(t.min)}′ ${d.gpsOk ? "con GPS" : "jugados · GPS no fiable"}` : j.minOpta != null ? `${j.minOpta}′ en Opta` : "",
              entra ? `entró en el ${entra.minuto + 1}′` : "",
              sale ? `se fue en el ${sale.minuto + 1}′` : "",
            ]
              .filter(Boolean)
              .map((x) => (
                <span key={x} style={{ fontSize: 14, padding: "2px 10px", borderRadius: 999, border: `1px solid ${C.borde}`, background: `rgba(${C.ink},0.04)`, color: C.suave, whiteSpace: "nowrap" }}>
                  {x}
                </span>
              ))}
          </div>
        </div>
        {kpis.length > 0 && (
          <div style={movil ? { display: "grid", gridTemplateColumns: "repeat(2, minmax(0,1fr))", gap: "10px 16px", width: "100%" } : { display: "flex", gap: 26, flex: "none", flexWrap: "nowrap" }}>
            {kpis.map((k) => (
              <KpiSerie key={k.titulo} movil={movil} titulo={k.titulo} valor={k.valor} unidad={k.unidad} serie={conSerie ? k.serie : []} d={conSerie ? k.d : null} etq={etqK} />
            ))}
          </div>
        )}
      </header>

      {/* La tira: el dato que manda (sin frase) y su tarea con la barra hoy → objetivo. */}
      <div style={{ display: "flex", gap: 16, height: movil ? undefined : 70, flex: "none", flexDirection: movil ? "column" : "row" }}>
        <div style={{ flex: 1, minWidth: 0, borderLeft: `5px solid ${C.oro}`, paddingLeft: 16, display: "flex", flexDirection: "column", justifyContent: "center", gap: 3 }}>
          {tarea ? (
            <>
              <div style={{ fontSize: movil ? 21 : 26, fontWeight: 800, lineHeight: 1.1, letterSpacing: "-0.01em", whiteSpace: movil ? "normal" : "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{tarea.corto}</div>
              <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", fontSize: 15.5, color: C.suave }}>
                <span>{tarea.dato}</span>
                {d.frase?.mejorCorto && (
                  <span style={{ fontSize: 14, padding: "1px 10px", borderRadius: 999, background: "rgba(60,203,127,0.14)", border: "1px solid rgba(60,203,127,0.35)", color: C.verdeTexto, whiteSpace: "nowrap" }}>▲ {d.frase.mejorCorto}</span>
                )}
              </div>
            </>
          ) : aparte || d.sinTarea ? (
            <>
              <div style={{ fontSize: movil ? 21 : 26, fontWeight: 800, lineHeight: 1.1, letterSpacing: "-0.01em", whiteSpace: movil ? "normal" : "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{(aparte ?? d.sinTarea)!.corto}</div>
              {(aparte ?? d.sinTarea)!.dato && <div style={{ fontSize: 15.5, color: C.suave }}>{(aparte ?? d.sinTarea)!.dato}</div>}
            </>
          ) : null}
        </div>
        {tarea && (
          <div style={{ width: movil ? "100%" : 600, flex: "none", borderRadius: 14, border: `1px solid ${C.oro}66`, background: "linear-gradient(135deg, rgba(200,169,107,0.14), rgba(200,169,107,0.03))", padding: "7px 14px", display: "flex", flexDirection: "column", justifyContent: "center", gap: 2, boxSizing: "border-box" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
              <span style={{ fontSize: 13.5, fontWeight: 800, letterSpacing: "0.1em", color: C.fondo, background: C.oro, borderRadius: 6, padding: "1px 7px", flex: "none" }}>{tarea.md}</span>
              <span style={{ fontSize: 13.5, fontWeight: 650, whiteSpace: movil ? "normal" : "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>{tarea.tarea}</span>
            </div>
            {tarea.meta ? (
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <Medidor meta={tarea.meta} ancho={movil ? 300 : 380} />
                {tarea.meta.nota && <span style={{ fontSize: 13.5, color: C.suave, lineHeight: 1.2 }}>{tarea.meta.nota}</span>}
              </div>
            ) : (
              <div style={{ fontSize: 14, color: C.oro, fontWeight: 700 }}>{tarea.objetivo}</div>
            )}
          </div>
        )}
      </div>

      {d.gpsOk ? (
        <>
          <Fila movil={movil} cols={`400px minmax(0,1fr) ${d.mj.filas.length ? "560px" : ""}`} h={328}>
            <Tarjeta titulo="Su partido en el campo" fuente="GPS + Opta">
              <CampoJugador p={p} j={j} o={o} acc={d.acc} gpsOk ancho={movil ? A_MOVIL : 344} />
            </Tarjeta>
            <Tarjeta titulo={d.portero ? "Su físico" : "Su físico frente a todos"} fuente={tramo ? `en sus minutos: ${tramo}` : "partido entero"}>
              <PerfilFisico filas={d.perfil} ancho={movil ? A_MOVIL : 486} etMedia={d.etMedia} portero={d.portero} corto={(t?.min ?? 0) < 30} />
            </Tarjeta>
            {d.mj.filas.length > 0 && (
              <Tarjeta titulo="Por momentos" fuente={d.portero ? "metros por minuto" : "misma escala por columna"}>
                <MomentosPistas filas={d.mj.filas} kTarea={tarea?.k ?? null} ancho={movil ? A_MOVIL : 526} etMedia={d.etMedia} soloMetros={d.portero} />
              </Tarjeta>
            )}
          </Fila>
          <Fila movil={movil} cols={[conAcc ? "530px" : "", "minmax(0,1fr)", conSerie ? "430px" : ""].filter(Boolean).join(" ")} h={262}>
            {conAcc && (
              <Tarjeta titulo="Con y sin balón" fuente="el número, del partido · la pista y el puesto, por 90′">
                <AccionesFrente con={acciones.con} sin={acciones.sin} ancho={movil ? A_MOVIL : 496} movil={movil} />
              </Tarjeta>
            )}
            <Tarjeta titulo="Minuto a minuto" fuente="oro: metros · rojo: > 19,8 km/h · - - el equipo">
              <MinutoArea p={p} j={j} o={o} mejor={d.mins.mejor} ancho={movil ? A_MOVIL : conAcc && conSerie ? 486 : conAcc ? 932 : conSerie ? 1032 : 1478} alto={190} />
            </Tarjeta>
            {conSerie && (
              <Tarjeta titulo="Partido a partido" fuente={`${d.temporada.length} jornadas con su GPS`}>
                <PartidoAPartido filas={d.temporada} ancho={movil ? A_MOVIL : 396} alto={196} />
              </Tarjeta>
            )}
          </Fila>
        </>
      ) : (
        <Fila movil={movil} cols="780px minmax(0,1fr)" h={604}>
          <Tarjeta titulo="Su partido en el campo" fuente="Opta">
            <CampoJugador p={p} j={j} o={o} acc={null} gpsOk={false} ancho={movil ? A_MOVIL : 746} />
          </Tarjeta>
          {conAcc && (
            <Tarjeta titulo="Con balón y sin balón" fuente="pista: por 90′ en el equipo">
              <AccionesFrente con={acciones.con} sin={acciones.sin} ancho={movil ? A_MOVIL : 660} movil />
            </Tarjeta>
          )}
        </Fila>
      )}
    </Lamina>
  );
}

/** Lo del jugador que sale en su lámina y en los enlaces de debajo. */
function useDatosJugador(p: PartidoCondicional, j: JugadorCondicional, inf: Informe, todos: FilaIndice[]) {
  return useMemo(() => {
    const gpsOk = Boolean(j.fiable);
    const portero = j.puesto === "Goalkeeper";
    const mj = gpsOk ? momentosJugador(p, j, inf.media) : { filas: [] as FilaJugador[], jornadas: 0 };
    const acc = gpsOk ? accionesJugador(p, j) : null;
    const mins = minutosJugador(j);
    const caida = gpsOk ? caidaJugador(j) : null;
    /* Su temporada sólo con su GPS fiable de hoy (si no, una barra suelta de otra jornada no dice nada). */
    const temporada = gpsOk ? temporadaJugador(todos, j.playerId, p.partido) : [];
    const perfil = gpsOk ? perfilFisico(p, j, todos) : [];
    const conSuGps = inf.media.filter((x) => x.jugadores.some((y) => y.playerId === j.playerId && y.jugo && y.fiable && y.momentos));
    const etMedia = etiquetaJornadas(conSuGps);
    const lineaEs = `los otros ${LINEA_ES[j.puesto ?? ""] ?? "de su puesto"}`;
    const tarea = gpsOk ? tareaJugador(p, j, mj.filas, acc, caida, etMedia, lineaEs) : null;
    const frase = gpsOk ? fraseJugador(j, mj.filas, tarea, etMedia, lineaEs) : null;
    /* Sin tarea (portero, o menos de 30′): el dato del partido en dos líneas, como el resto (sin frase). */
    const total = mj.filas.find((f) => f.k === "total");
    const ref = total && !portero ? refFirme(total, etMedia, lineaEs) : null;
    const corta = total && total.suyo.min < 30 ? ` · base corta: ${coma(total.suyo.min)}′` : "";
    const sinTarea =
      gpsOk && !tarea && total
        ? ref
          ? { corto: `Partido: metros por minuto ${signo(Math.round(((total.suyo.mMin - ref.mMin) / ref.mMin) * 100))}${corta}`, dato: `${coma(total.suyo.mMin)} m/min frente a ${coma(ref.mMin)} ${ref.quien === "media" ? `de ${ref.corto}` : ref.quien === "linea" ? `de ${ref.corto.replace(/^la de /, "")}` : "del resto del equipo hoy"} · carrera rápida ${coma(total.suyo.hsrMin, 1)} m/min` }
          : { corto: `${coma(total.suyo.mMin)} metros por minuto${corta}`, dato: `${coma((j.momentos?.total.m ?? 0) / 1000, 1)} km en ${coma(total.suyo.min)}′ · carrera rápida ${coma(total.suyo.hsrMin, 1)} m/min` }
        : null;
    const pie = [
      portero ? "Porteros aparte: sin equipo ni puesto" : "",
      !gpsOk ? "GPS no fiable: fuera de las medias" : "",
      gpsOk && !portero ? "equipo y puesto: medianas de los de campo con 45′ o más" : "",
      gpsOk && mj.jornadas ? `su media: ${etMedia}` : "",
      "acciones: por 90′ entre los de 30′ o más",
      gpsOk ? "atenuado: menos de 10′" : "",
    ]
      .filter(Boolean)
      .join(" · ");
    return { gpsOk, portero, mj, acc, mins, caida, temporada, perfil, etMedia, lineaEs, frase, tarea, sinTarea, pie };
  }, [p, j, inf.media, todos]);
}

/*
| Su campo: la huella (con balón azul, sin balón naranja) muy tenue; sus
| carreras por tipo (rupturas con su velocidad punta), las pérdidas en las que
| se echó encima (anillo rojo) y lo de Opta: recupera ◆, pierde ✕, remata ○.
*/
function CampoJugador({ p, j, o, acc, gpsOk, ancho }: { p: PartidoCondicional; j: JugadorCondicional; o: OptaJugador | null; acc: ReturnType<typeof accionesJugador>; gpsOk: boolean; ancho: number }) {
  const C = usePaleta();
  const con = gpsOk ? (j.huella?.conBalon ?? []) : [];
  const sin = gpsOk ? (j.huella?.sinBalon ?? []) : [];
  const maxC = Math.max(1, ...con);
  const maxS = Math.max(1, ...sin);
  const cCon = centroHuella(con);
  const cSin = centroHuella(sin);
  const carreras = [...(acc?.lista ?? [])].sort((a, b) => a[8] - b[8]);
  const idx = p.jugadores.indexOf(j);
  const presiono = gpsOk ? (p.acciones?.presionTrasPerdida.perdidas ?? []).filter((q) => q[5].includes(idx)) : [];
  const ev = o?.eventos ?? [];
  const tipos = [...new Set(carreras.map((a) => a[0]))];
  return (
    <>
      <Campo ancho={ancho}>
        {(sx, sy) => {
          const cw = sx(100 / HX) - sx(0);
          const ch = sy(0) - sy(100 / HY);
          return (
            <>
              <defs>
                <filter id="post-desenfoque" x="-10%" y="-10%" width="120%" height="120%">
                  <feGaussianBlur stdDeviation="9" />
                </filter>
              </defs>
              <g filter="url(#post-desenfoque)">
                {sin.map((v, i) => (v > 0 ? <rect key={`s${i}`} x={(i % HX) * cw} y={sy(((Math.floor(i / HX) + 1) / HY) * 100)} width={cw} height={ch} fill={C.naranja} opacity={Math.pow(v / maxS, 0.8) * 0.32} /> : null))}
                {con.map((v, i) => (v > 0 ? <rect key={`c${i}`} x={(i % HX) * cw} y={sy(((Math.floor(i / HX) + 1) / HY) * 100)} width={cw} height={ch} fill={C.azul} opacity={Math.pow(v / maxC, 0.8) * 0.36} /> : null))}
              </g>
              {presiono.map((q, i) => (
                <circle key={`q${i}`} cx={sx(q[2])} cy={sy(q[3])} r={9} fill="none" stroke={C.rojo} strokeWidth={2} opacity={0.85} />
              ))}
              {carreras.map((a, i) => (
                <Flecha key={`r${i}`} x1={sx(a[4])} y1={sy(a[5])} x2={sx(a[6])} y2={sy(a[7])} c={C.tipo[a[0]] ?? C.verde} w={a[10] ? 3.2 : 2.2} />
              ))}
              {/* Sólo las 3 rupturas más rápidas, sin pisarse (jueces, 08/12/2026, tarde). */}
              {rotulos(
                carreras
                  .filter((a) => a[0] === "R")
                  .sort((a, b) => b[8] - a[8])
                  .slice(0, 3)
                  .map((a, i) => ({ id: String(i), x: sx(a[6]), y: sy(a[7]), t: coma(a[8], 1) })),
                sx(100),
              ).map((r) => (
                <text key={`v${r.id}`} x={r.x} y={r.y} textAnchor="middle" fontSize={14} fontWeight={800} fill={C.rotulo} stroke={C.halo} strokeWidth={3.5} paintOrder="stroke">
                  {r.t}
                </text>
              ))}
              {ev
                .filter((e) => (e.tipo === "Pass" && !e.ok && !e.saque) || e.tipo === "Dispossessed" || (e.tipo === "TakeOn" && !e.ok))
                .map((e, i) => (
                  <g key={`x${i}`} stroke={C.rojo} strokeWidth={2.2}>
                    <line x1={sx(e.x) - 4.5} y1={sy(e.y) - 4.5} x2={sx(e.x) + 4.5} y2={sy(e.y) + 4.5} />
                    <line x1={sx(e.x) - 4.5} y1={sy(e.y) + 4.5} x2={sx(e.x) + 4.5} y2={sy(e.y) - 4.5} />
                  </g>
                ))}
              {ev
                .filter((e) => e.tipo === "BallRecovery" || e.tipo === "Interception" || (e.tipo === "Tackle" && e.ok))
                .map((e, i) => (
                  <rect key={`d${i}`} x={sx(e.x) - 5.5} y={sy(e.y) - 5.5} width={11} height={11} transform={`rotate(45 ${sx(e.x)} ${sy(e.y)})`} fill={C.verde} stroke={C.halo} strokeWidth={1.5} />
                ))}
              {ev
                .filter((e) => TIROS.has(e.tipo))
                .map((e, i) => (
                  <circle key={`t${i}`} cx={sx(e.x)} cy={sy(e.y)} r={6 + Math.sqrt(e.xG ?? 0.03) * 24} fill={e.tipo === "Goal" ? C.oro : "none"} fillOpacity={0.85} stroke={C.oro} strokeWidth={2.5} />
                ))}
              {cCon && cSin && (
                <>
                  <line x1={sx(cSin.x)} y1={sy(cSin.y)} x2={sx(cCon.x)} y2={sy(cCon.y)} stroke={C.rotulo} strokeWidth={1.5} strokeDasharray="3 4" opacity={0.7} />
                  <circle cx={sx(cSin.x)} cy={sy(cSin.y)} r={8} fill={C.halo} stroke={C.naranja} strokeWidth={3} />
                  <circle cx={sx(cCon.x)} cy={sy(cCon.y)} r={8} fill={C.azul} stroke={C.halo} strokeWidth={1.5} />
                </>
              )}
            </>
          );
        }}
      </Campo>
      <div style={{ display: "flex", gap: "1px 10px", marginTop: 5, fontSize: 13.5, color: C.suave, flexWrap: "wrap", flex: "none", lineHeight: 1.25 }}>
        {tipos.map((k) => (
          <span key={k}>
            <b style={{ color: C.tipo[k] }}>➜</b> {TIPO_T[k]}
            {k === "R" ? " (km/h: las 3 más rápidas)" : ""}
          </span>
        ))}
        {presiono.length > 0 && (
          <span>
            <b style={{ color: C.rojo }}>◯</b> presionó tras perder ({presiono.length})
          </span>
        )}
        <span style={{ whiteSpace: "nowrap" }}>
          <b style={{ color: C.verde }}>◆</b> recupera <b style={{ color: C.rojo }}>✕</b> pierde <b style={{ color: C.oro }}>○</b> remata
        </span>
        {gpsOk && (
          <span style={{ whiteSpace: "nowrap" }}>
            <b style={{ color: C.azul }}>●</b>/<b style={{ color: C.naranja }}>○</b> su sitio con/sin balón
          </span>
        )}
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/*  EL VISOR Y EL PDF                                                  */
/* ------------------------------------------------------------------ */

/* La lámina, escalada al hueco (o a la pantalla, en pantalla completa). */
function Escalada({ children, completa }: { children: ReactNode; completa: boolean }) {
  const caja = useRef<HTMLDivElement>(null);
  const [medida, setMedida] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setMedida({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const escala = medida.w ? (completa ? Math.min(medida.w / W, medida.h / H) : medida.w / W) : 0;
  return (
    <div ref={caja} style={completa ? { position: "absolute", inset: 0, display: "grid", placeItems: "center" } : { width: "100%", height: escala ? H * escala : undefined, aspectRatio: escala ? undefined : "16 / 9" }}>
      {escala > 0 && (
        <div style={{ width: W * escala, height: H * escala, overflow: "hidden", borderRadius: completa ? 0 : 16 }}>
          <div style={{ width: W, height: H, transform: `scale(${escala})`, transformOrigin: "top left" }}>{children}</div>
        </div>
      )}
    </div>
  );
}

/* En el móvil: la columna de 480 px, escalada al ancho (su alto, el que salga). */
function EscaladaMovil({ children }: { children: ReactNode }) {
  const caja = useRef<HTMLDivElement>(null);
  const dentro = useRef<HTMLDivElement>(null);
  const [medida, setMedida] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const a = caja.current;
    const b = dentro.current;
    if (!a || !b) return;
    const ro = new ResizeObserver(() => setMedida({ w: a.clientWidth, h: b.offsetHeight }));
    ro.observe(a);
    ro.observe(b);
    return () => ro.disconnect();
  }, []);
  const k = medida.w ? medida.w / W_MOVIL : 0;
  return (
    <div ref={caja} style={{ width: "100%", height: k ? medida.h * k : undefined, overflow: "hidden", borderRadius: 14 }}>
      <div ref={dentro} style={{ width: W_MOVIL, transform: `scale(${k || 1})`, transformOrigin: "top left", visibility: k ? "visible" : "hidden" }}>
        {children}
      </div>
    </div>
  );
}

export function VistaPost({ p, js, otros, todos }: { p: PartidoCondicional; js: JugadorCondicional[]; otros: FilaIndice[]; todos?: FilaIndice[] }) {
  /* La lámina y su PDF, con el tema de la app (08/12/2026). */
  const { theme } = useTheme();
  const paleta = theme === "light" ? CLARO : OSCURO;
  const { docs: [doc], cargando } = useDocsOpta<[DocPartido]>(`opta:directo:${p.partido}`);
  const op = useMemo(() => (doc ? partidoDe(doc) : null), [doc]);
  const lado: Lado | null = op?.nuestro ?? null;
  const opta = useMemo(() => (op && lado ? optaPorJugador(op, lado) : new Map<string, OptaJugador>()), [op, lado]);
  const indice = useMemo(() => todos ?? otros, [todos, otros]);

  /* Las otras jornadas para las medias (como mucho 10) y la anterior: se bajan una vez, aquí. */
  const base = useMemo(() => baseDelInforme(p, indice), [p, indice]);
  const { docs: baseDocs, cargando: cargandoBase } = useDocsOpta<PartidoCondicional[]>(docPartidoCondicional(p.partido), ...base.ids.map(docPartidoCondicional));
  const inf = useMemo(() => construyeInforme(p, op, indice, base, baseDocs), [p, op, indice, base, baseDocs]);
  const faltaBase = cargandoBase && base.ids.length > 0 && inf.media.length < base.media.length;

  const ids = useMemo(() => ["equipo", "equipo2", ...js.map((j) => j.playerId)], [js]);
  const N_EQ = 2;
  const [diapo, setDiapo] = usePestanaUrl<string>("diapo", ids, "equipo");
  const i = Math.max(0, ids.indexOf(diapo));
  const ve = (k: number) => setDiapo(ids[(k + ids.length) % ids.length]);
  const cortos = useMemo(() => nombresCortos(js.map((j) => j.nombre)), [js]);
  const estrecho = useEstrecho(640);

  const marco = useRef<HTMLDivElement>(null);
  /* El iPhone no pone a pantalla completa un bloque: entonces, un visor fijo a toda la pantalla. */
  const [grande, setGrande] = useState(false);
  const enPantalla = useSyncExternalStore(
    (aviso) => {
      document.addEventListener("fullscreenchange", aviso);
      return () => document.removeEventListener("fullscreenchange", aviso);
    },
    () => Boolean(document.fullscreenElement && document.fullscreenElement === marco.current),
    () => false,
  );
  const completa = enPantalla || grande;
  const movil = estrecho && !completa;

  /* ← → (y Re Pág / Av Pág de los mandos de presentación). */
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (e.key === "Escape") setGrande(false);
      else if (e.key === "ArrowRight" || e.key === "PageDown") {
        e.preventDefault();
        setDiapo(ids[(i + 1) % ids.length]);
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        setDiapo(ids[(i - 1 + ids.length) % ids.length]);
      }
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [i, ids, setDiapo]);

  /* El PDF: sólo las láminas que se exportan, a tamaño real fuera de la vista, una foto por hoja. */
  const [exportando, setExportando] = useState<null | { hecho: number; de: number; cuales: number[] }>(null);
  const fuera = useRef<HTMLDivElement>(null);
  /* 05/12/2026 (el analista: «poder seleccionar exportar sólo un jugador»): uno, varios o todos. */
  const [eligiendo, setEligiendo] = useState(false);
  const [marcados, setMarcados] = useState<Set<number>>(() => new Set());
  const marca = (k: number) =>
    setMarcados((m) => {
      const n = new Set(m);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  const exporta = async (lista?: number[]) => {
    if (exportando) return;
    const cuales = lista?.length ? [...new Set(lista)].sort((a, b) => a - b) : ids.map((_, k) => k);
    setExportando({ hecho: 0, de: cuales.length, cuales });
    try {
      await respira(3);
      const raiz = fuera.current;
      if (!raiz) throw new Error("No se ha podido preparar el PDF");
      await fuentesListas();
      await esperaFotos(raiz);
      const { jsPDF } = await import("jspdf");
      const pdf = new jsPDF({ orientation: "landscape", unit: "pt", format: [W * 0.6, H * 0.6], compress: true });
      /* Sólo se montan las que se exportan, en su orden; las fuentes se incrustan una vez para todas (antes, cada lámina las volvía a leer y 17 tardaban minutos). */
      const nodos = Array.from(raiz.querySelectorAll<HTMLElement>("[data-post-lamina]"));
      const fontEmbedCSS = nodos[0] ? await fuentesIncrustadas(nodos[0], {}) : undefined;
      for (let k = 0; k < nodos.length; k++) {
        const nodo = nodos[k];
        const foto = await capturaNodo(nodo, { formato: "jpeg", quality: 0.88, pixelRatio: 1.5, width: W, height: H, backgroundColor: paleta.fondo, ...(fontEmbedCSS ? { fontEmbedCSS } : {}) });
        if (k > 0) pdf.addPage([W * 0.6, H * 0.6], "landscape");
        pdf.addImage(foto.dataUrl, "JPEG", 0, 0, W * 0.6, H * 0.6, undefined, "FAST");
        setExportando({ hecho: k + 1, de: cuales.length, cuales });
        await respira();
      }
      const soloEquipo = cuales.every((k) => k < N_EQ);
      const sufijo = cuales.length === ids.length ? "" : soloEquipo ? "-equipo" : cuales.length === 1 ? `-${apodo(js[cuales[0] - N_EQ]?.nombre ?? "")}` : `-${cuales.length}-diapositivas`;
      const nombre = `post-partido-${p.jornada ? `j${p.jornada}-` : ""}${apodo(p.rival)}${sufijo}.pdf`;
      descarga(pdf.output("blob"), nombre);
      aviso.exito(`PDF listo: ${cuales.length === 1 ? "1 diapositiva" : `${cuales.length} diapositivas`}`);
    } catch (e) {
      aviso.error("No se ha podido sacar el PDF", enPalabras(e));
    } finally {
      setExportando(null);
    }
  };

  const pantallaCompleta = () => {
    const el = marco.current;
    if (!el) return;
    if (grande) return setGrande(false);
    if (document.fullscreenElement) return void document.exitFullscreen();
    if (!el.requestFullscreen) return setGrande(true);
    void el.requestFullscreen().catch(() => setGrande(true));
  };

  const lamina = (k: number, enMovil: boolean) =>
    k === 0 ? (
      <DiapoEquipo p={p} op={op} inf={inf} movil={enMovil} />
    ) : k === 1 ? (
      <DiapoEquipo2 p={p} inf={inf} movil={enMovil} />
    ) : (
      <DiapoJugador p={p} j={js[k - N_EQ]} opta={opta} inf={inf} todos={indice} numero={k - N_EQ + 1} de={js.length} movil={enMovil} />
    );
  const nombreDe = (k: number) => (k === 0 ? "Equipo · el partido" : k === 1 ? "Equipo · qué entrenamos" : `${js[k - N_EQ].dorsal != null ? `${js[k - N_EQ].dorsal} · ` : ""}${cortos.get(js[k - N_EQ].nombre)}${js[k - N_EQ].fiable ? "" : " *"}`);
  const jAbierto = i >= N_EQ ? js[i - N_EQ] : null;

  const boton = "inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/15 px-3 text-sm text-white/85 transition hover:border-white/30 hover:bg-white/[0.04] disabled:opacity-50";
  const bloqueado = Boolean(exportando) || faltaBase;
  return (
    <PaletaCtx.Provider value={paleta}>
    <div className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center gap-2" data-export-hide>
        <button type="button" className={`${boton} border-[#C8A96B]/60 bg-[#C8A96B]/10 font-semibold text-[#C8A96B]`} onClick={() => void exporta()} disabled={bloqueado}>
          {exportando ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Download size={16} aria-hidden />}
          {exportando ? `Preparando ${exportando.hecho} de ${exportando.de}…` : `PDF completo (${ids.length})`}
        </button>
        <button type="button" className={boton} onClick={() => void exporta(i < N_EQ ? [0, 1] : [i])} disabled={bloqueado}>
          <Download size={16} aria-hidden /> {i < N_EQ ? "PDF del equipo (2)" : `PDF de ${cortos.get(js[i - N_EQ].nombre) ?? js[i - N_EQ].nombre}`}
        </button>
        <button type="button" className={boton} aria-expanded={eligiendo} onClick={() => setEligiendo((v) => !v)} disabled={Boolean(exportando)}>
          <ListChecks size={16} aria-hidden /> Elegir jugadores
        </button>
        <button type="button" className={boton} onClick={pantallaCompleta}>
          <Expand size={16} aria-hidden /> Presentar
        </button>
        <span className="text-xs text-white/50">
          {faltaBase ? "Leyendo las otras jornadas para las medias…" : cargando && !doc ? "Leyendo el evento a evento de Opta…" : !op ? "Sin el evento a evento de Opta de este partido: va sólo el GPS." : "← → para pasar"}
        </span>
      </div>

      {eligiendo && (
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3" data-export-hide>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-white/75">Marca qué diapositivas van al PDF:</span>
            <button type="button" className="min-h-[32px] rounded-lg px-2 text-xs text-white/60 underline-offset-2 hover:underline" onClick={() => setMarcados(new Set(ids.map((_, k) => k)))}>
              Todas
            </button>
            <button type="button" className="min-h-[32px] rounded-lg px-2 text-xs text-white/60 underline-offset-2 hover:underline" onClick={() => setMarcados(new Set())}>
              Ninguna
            </button>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {ids.map((id, k) => {
              const on = marcados.has(k);
              return (
                <label key={id} className={`inline-flex min-h-[36px] cursor-pointer items-center gap-2 rounded-full border px-3 text-sm transition ${on ? "border-[#C8A96B] bg-[#C8A96B]/15 text-white" : "border-white/10 text-white/70 hover:border-white/25"}`}>
                  <input type="checkbox" checked={on} onChange={() => marca(k)} className="accent-[#C8A96B]" />
                  {nombreDe(k)}
                </label>
              );
            })}
          </div>
          <button type="button" className={`${boton} mt-3 border-[#C8A96B]/60 bg-[#C8A96B]/10 font-semibold text-[#C8A96B]`} disabled={!marcados.size || bloqueado} onClick={() => void exporta([...marcados])}>
            <Download size={16} aria-hidden /> {marcados.size ? `PDF con ${marcados.size === 1 ? "1 diapositiva" : `${marcados.size} diapositivas`}` : "Marca al menos una"}
          </button>
        </div>
      )}

      {/* La tira: las dos del equipo y cada jugador. */}
      <nav aria-label="Diapositivas" className="-mx-1 flex min-w-0 gap-1.5 overflow-x-auto px-1 pb-1">
        {ids.map((id, k) => (
          <button
            key={id}
            type="button"
            aria-current={k === i ? "true" : undefined}
            onClick={() => ve(k)}
            className={`min-h-[36px] flex-none whitespace-nowrap rounded-full border px-3 text-sm transition ${k === i ? "border-[#C8A96B] bg-[#C8A96B]/15 font-semibold text-white" : "border-white/10 text-white/70 hover:border-white/25"}`}
          >
            {nombreDe(k)}
          </button>
        ))}
      </nav>

      <div ref={marco} className={grande ? "fixed inset-0 z-[80] min-w-0" : "relative min-w-0"} style={completa ? { background: theme === "light" ? paleta.fondo : "#000" } : undefined}>
        {grande && (
          <button type="button" onClick={() => setGrande(false)} className="absolute right-3 top-3 z-10 min-h-[44px] rounded-full bg-black/70 px-4 text-sm font-semibold text-white">
            Cerrar ✕
          </button>
        )}
        {movil ? <EscaladaMovil key={ids[i]}>{lamina(i, true)}</EscaladaMovil> : <Escalada completa={completa}>{lamina(i, false)}</Escalada>}
        <button type="button" aria-label="Anterior" onClick={() => ve(i - 1)} className={`absolute left-2 top-1/2 h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-black/50 text-white/90 backdrop-blur hover:bg-black/70 ${completa ? "grid" : "hidden sm:grid"}`} data-export-hide>
          <ChevronLeft size={22} aria-hidden />
        </button>
        <button type="button" aria-label="Siguiente" onClick={() => ve(i + 1)} className={`absolute right-2 top-1/2 h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-black/50 text-white/90 backdrop-blur hover:bg-black/70 ${completa ? "grid" : "hidden sm:grid"}`} data-export-hide>
          <ChevronRight size={22} aria-hidden />
        </button>
      </div>
      <div className="flex items-center justify-between gap-2 sm:hidden" data-export-hide>
        <button type="button" aria-label="Anterior" onClick={() => ve(i - 1)} className="grid h-11 w-11 place-items-center rounded-full border border-white/15 text-white/85">
          <ChevronLeft size={20} aria-hidden />
        </button>
        <button type="button" onClick={pantallaCompleta} className="min-h-[44px] flex-1 rounded-xl border border-white/15 px-3 text-sm text-white/85">
          Lámina entera ({i + 1} de {ids.length})
        </button>
        <button type="button" aria-label="Siguiente" onClick={() => ve(i + 1)} className="grid h-11 w-11 place-items-center rounded-full border border-white/15 text-white/85">
          <ChevronRight size={20} aria-hidden />
        </button>
      </div>

      {/* Fuera de la lámina y del PDF: enlaces, vídeo y «Llevar al microciclo». */}
      {jAbierto ? <DebajoJugador p={p} j={jAbierto} inf={inf} todos={indice} /> : <DebajoEquipo p={p} inf={inf} />}

      <p className="text-xs text-white/45">
        {i + 1} de {ids.length} · «*» = GPS fuera de las cuentas en ese jugador (se ve lo de Opta). En el móvil, la lámina va en columna; «Lámina entera» la enseña como en el PDF (mejor en horizontal).
      </p>

      {exportando && (
        <div ref={fuera} aria-hidden style={{ position: "fixed", left: -20000, top: 0, width: W, pointerEvents: "none" }}>
          {exportando.cuales.map((k) => (
            <div key={ids[k]} data-post-lamina style={{ width: W, height: H }}>
              {lamina(k, false)}
            </div>
          ))}
        </div>
      )}
    </div>
    </PaletaCtx.Provider>
  );
}

const enlace = "inline-flex min-h-[36px] items-center rounded-full border border-white/12 px-3 text-xs text-white/80 hover:border-white/30";

function DebajoEquipo({ p, inf }: { p: PartidoCondicional; inf: Informe }) {
  if (!inf.conc.length) return null;
  return (
    <section className="rounded-2xl border border-[#C8A96B]/25 bg-[#C8A96B]/[0.05] p-3 sm:p-4" data-export-hide aria-label="Qué hacemos">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C8A96B]">Qué hacemos esta semana</p>
      <ul className="mt-2 space-y-2">
        {inf.conc.map((c) => {
          const texto = `${c.md} · ${c.t}: ${c.dato} → ${c.tarea}. Objetivo: ${c.objetivo}. Qué contar: ${c.contar}${c.tendencia ? " (tendencia: media de menos de 3 jornadas)" : ""}.`;
          return (
            <li key={c.clave} className="text-sm text-white/85">
              {texto}
              <LlevarAlMicrociclo texto={texto} className="ml-2 align-middle" />
            </li>
          );
        })}
      </ul>
      {/* Jueces, 08/12/2026: el análisis del partido, robos y pérdidas, las jugadas de vídeo y el microciclo, a un toque. */}
      <div className="mt-3 flex flex-wrap gap-2">
        <Link prefetch={false} href={urlPostDelPartido(p.fecha, p.rival)} className={enlace}>
          Análisis del partido
        </Link>
        <EnlaceVista partido={p.partido} params={{ vista: "secuencias" }} className={enlace}>
          Jugadas de vídeo del partido
        </EnlaceVista>
        <EnlaceVista partido={p.partido} params={{ vista: "acciones", familia: "presion" }} className={enlace}>
          Presión tras pérdida, una a una
        </EnlaceVista>
        <Link prefetch={false} href="/laboratorio/transiciones" className={enlace}>
          Robos y transiciones
        </Link>
        <Link prefetch={false} href="/laboratorio/perdidas" className={enlace}>
          Pérdidas
        </Link>
        <Link prefetch={false} href="/laboratorio/microciclo" className={enlace}>
          Microciclo
        </Link>
        <EnlaceVista partido={p.partido} params={{ vista: "comparar" }} className={enlace}>
          Comparar con otra jornada
        </EnlaceVista>
      </div>
    </section>
  );
}

function DebajoJugador({ p, j, inf, todos }: { p: PartidoCondicional; j: JugadorCondicional; inf: Informe; todos: FilaIndice[] }) {
  const d = useDatosJugador(p, j, inf, todos);
  /* Su ruptura más rápida (o su carrera más rápida), con su vídeo de Opta. */
  const top = [...(d.acc?.lista ?? [])].sort((a, b) => Number(b[0] === "R") - Number(a[0] === "R") || b[8] - a[8])[0];
  const nombreTipo = top ? (TIPO_T[top[0]] ?? "carrera") : "";
  const minuto = top ? `${Math.floor(top[3] / 60) + 1}′` : "";
  return (
    <section className="space-y-2 rounded-2xl border border-white/10 bg-white/[0.03] p-3 sm:p-4" data-export-hide aria-label={`Más de ${j.nombre}`}>
      <div className="flex flex-wrap items-center gap-2">
        <EnlacesJugador jugador={{ nombre: j.nombre }} destinos={["ficha", "seguimiento"]} />
        <EnlaceVista partido={p.partido} params={{ vista: "acciones", familia: "rupturas", jugador: j.playerId }} className={enlace}>
          Sus acciones
        </EnlaceVista>
        <EnlaceVista partido={p.partido} params={{ vista: "secuencias", quien: j.playerId }} className={enlace}>
          Sus jugadas
        </EnlaceVista>
        <EnlaceVista partido={p.partido} params={{ vista: "comparar" }} className={enlace}>
          Comparar
        </EnlaceVista>
        {top && (
          <VideoOpta
            evento={{ partido: p.partido, fecha: p.fecha, parte: top[2], segundo: top[13] }}
            etiqueta={`▶ Su ${nombreTipo} más rápida (${coma(top[8], 1)} km/h, ${minuto})${top[14] === 1 ? "" : " · segundo aproximado"}`}
            descripcion={`${nombreTipo} de ${j.nombre}, ${minuto}`}
          />
        )}
      </div>
      {d.tarea && (
        <p className="text-sm text-white/80">
          <b className="text-[#C8A96B]">Su tarea · {d.tarea.md}:</b> {d.tarea.tarea}. Objetivo: {d.tarea.objetivo}.
          <LlevarAlMicrociclo texto={`${j.nombre} · ${d.tarea.md}: ${d.tarea.tarea}. Objetivo: ${d.tarea.objetivo}. Qué contar: ${d.tarea.contar}. Por qué: ${d.tarea.porque}${d.tarea.baseCorta ? " (base corta)" : ""}.`} className="ml-2 align-middle" />
        </p>
      )}
    </section>
  );
}
