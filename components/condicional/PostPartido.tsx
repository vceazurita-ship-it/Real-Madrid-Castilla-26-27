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

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Download, Expand, ListChecks, Loader2 } from "lucide-react";

import { usePestanaUrl } from "@/components/analisis/Pestanas";
import { EnlaceVista, useEstrecho } from "@/components/condicional/utiles";
import { EnlacesJugador } from "@/components/individual/EnlacesJugador";
import { LlevarAlMicrociclo } from "@/components/microciclo/LlevarAlMicrociclo";
import { VideoOpta } from "@/components/opta/VideoOpta";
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
  posesionPor15,
  refFirme,
  resumenEquipo,
  ritmo5,
  sostuvieron,
  suaviza,
  tareaJugador,
  temporadaJugador,
  titularEquipo,
  UMBRAL_HSR,
  type AccEquipo,
  type Conclusion,
  type FilaEquipo,
  type FilaJugador,
  type OptaJugador,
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
const C = {
  fondo: "#060A11",
  tarjeta: "rgba(255,255,255,0.035)",
  borde: "rgba(255,255,255,0.09)",
  texto: "#EEF2F7",
  suave: "#A3AEBF",
  tenue: "#6B7686",
  oro: "#C8A96B",
  azul: "#4F8FE8",
  naranja: "#F08A3C",
  verde: "#3CCB7F",
  rojo: "#E5484D",
  violeta: "#8E7CF0",
  tendencia: "#D95F02",
  cesped: "#0D1A14",
  linea: "rgba(255,255,255,0.22)",
};
/* Los tipos de carrera, con los colores de la pestaña Acciones. */
const TIPO_C: Record<string, { t: string; c: string }> = {
  R: { t: "ruptura", c: "#4F8FE8" },
  A: { t: "apoyo", c: "#8E7CF0" },
  L: { t: "lateral", c: "#2EC4B6" },
  S: { t: "incorporación", c: "#7FB3F0" },
  C: { t: "conducción", c: "#C8A96B" },
  P: { t: "repliegue", c: "#F08A3C" },
  Q: { t: "presión", c: "#E5484D" },
};
const LINEA_ES: Record<string, string> = { Defender: "defensas", Midfielder: "centrocampistas", Attacker: "delanteros" };
const coma = (n: number, d = 0) => fmt(n, d);
const signo = (v: number | null) => (v == null ? "" : v > 0 ? `+${v} %` : v < 0 ? `−${Math.abs(v)} %` : "±0 %");

/* Velocidad → color: azul (19,8) → oro (26) → rojo (32+), como en Acciones. */
function colorVel(v: number) {
  const paradas: [number, number[]][] = [
    [19.8, [79, 143, 232]],
    [26, [200, 169, 107]],
    [32, [229, 72, 77]],
  ];
  const x = Math.max(19.8, Math.min(32, v));
  const i = x < 26 ? 0 : 1;
  const [a, ca] = paradas[i];
  const [b, cb] = paradas[i + 1];
  const f = (x - a) / (b - a);
  return `rgb(${ca.map((c, k) => Math.round(c + (cb[k] - c) * f)).join(",")})`;
}

function Lamina({ children, etiqueta, movil, pie }: { children: ReactNode; etiqueta: string; movil: boolean; pie?: string }) {
  return (
    <div
      role="img"
      aria-label={etiqueta}
      /* siempre-oscuro (05/12/2026, revisión): sin ella, el modo día traducía el oro escrito en línea y la lámina (y el PDF) cambiaba de color según el tema. */
      className="siempre-oscuro"
      style={{
        width: movil ? W_MOVIL : W,
        height: movil ? undefined : H,
        position: "relative",
        overflow: "hidden",
        background: `radial-gradient(1200px 600px at 85% -10%, rgba(200,169,107,0.10), transparent 60%), radial-gradient(900px 500px at -10% 110%, rgba(79,143,232,0.10), transparent 60%), ${C.fondo}`,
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
              <path d="M40 0H0V40" fill="none" stroke="#fff" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width={W} height={H} fill="url(#post-rejilla)" />
        </svg>
      )}
      <div style={{ position: "relative", height: movil ? undefined : "100%", display: "flex", flexDirection: "column", gap: movil ? 12 : 14 }}>{children}</div>
      {pie && (
        <div style={movil ? { position: "relative", marginTop: 12, fontSize: 12.5, color: C.tenue, lineHeight: 1.35 } : { position: "absolute", left: 44, right: 44, bottom: 14, fontSize: 13, color: C.tenue, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{pie}</div>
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
  return (
    <span style={{ display: "inline-block", marginLeft: 8, padding: "1px 8px", borderRadius: 999, fontSize: 11.5, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "#fff", background: C.tendencia, verticalAlign: "middle", whiteSpace: "nowrap" }}>
      {texto}
    </span>
  );
}

function Tarjeta({ titulo, fuente, children, style, tendencia }: { titulo: string; fuente?: string; children: ReactNode; style?: CSSProperties; tendencia?: string }) {
  return (
    <section style={{ background: C.tarjeta, border: `1px solid ${C.borde}`, borderRadius: 18, padding: "12px 16px", display: "flex", flexDirection: "column", minWidth: 0, minHeight: 0, ...style }}>
      <header style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10, marginBottom: 8, flexWrap: "wrap" }}>
        <h3 style={{ margin: 0, fontSize: 14.5, letterSpacing: "0.14em", textTransform: "uppercase", color: C.oro, fontWeight: 700 }}>
          {titulo}
          {tendencia && <Tend texto={tendencia} />}
        </h3>
        {fuente && <span style={{ fontSize: 12.5, color: C.tenue }}>{fuente}</span>}
      </header>
      <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>{children}</div>
    </section>
  );
}

function Kpi({ valor, unidad, titulo, pie, color = C.texto, movil = false }: { valor: string; unidad?: string; titulo: string; pie?: string; color?: string; movil?: boolean }) {
  /* Lo que no tiene dato no se nombra: sin cifra, no hay tarjeta. */
  if (!valor || valor === "—") return null;
  return (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 12.5, letterSpacing: "0.14em", textTransform: "uppercase", color: C.suave, whiteSpace: "nowrap" }}>{titulo}</div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
        <span style={{ fontSize: movil ? 28 : 42, fontWeight: 800, lineHeight: 1.05, color, fontVariantNumeric: "tabular-nums" }}>{valor}</span>
        {unidad && <span style={{ fontSize: 16, color: C.suave }}>{unidad}</span>}
      </div>
      {pie && <div style={{ fontSize: 13, color: C.tenue, marginTop: 1, whiteSpace: "nowrap" }}>{pie}</div>}
    </div>
  );
}

/** La diferencia, en tinta neutra (como Comparar): el signo da el sentido; el fondo, cuánto se separa. Más no es siempre mejor. */
function Dif({ d, etq, tenue = false, puntos = false }: { d: number | null | undefined; etq: string; tenue?: boolean; puntos?: boolean }) {
  if (d == null || !Number.isFinite(d)) return null;
  const r = Math.round(Math.abs(d));
  const txt = r === 0 ? "=" : `${d > 0 ? "+" : "−"}${r}${puntos ? " pt" : " %"}`;
  return (
    <span style={{ display: "inline-flex", alignItems: "baseline", gap: 3, padding: "1px 6px", borderRadius: 999, fontSize: 12, background: `rgba(255,255,255,${(0.07 + Math.min(0.22, Math.abs(d) / (puntos ? 60 : 220))).toFixed(3)})`, color: C.texto, opacity: tenue ? 0.5 : 1, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
      <span style={{ color: C.suave }}>{etq}</span>
      <b>{txt}</b>
    </span>
  );
}

/* El campo (105 × 68): 1 m = k px. Atacamos a la derecha; arriba, nuestra banda izquierda (y de Opta = 100). */
function Campo({ ancho, children, rotulo = true }: { ancho: number; children: (sx: (x: number) => number, sy: (y: number) => number) => ReactNode; rotulo?: boolean }) {
  const k = ancho / 105;
  const alto = 68 * k;
  const sx = (x: number) => (Math.max(-1, Math.min(101, x)) / 100) * ancho;
  const sy = (y: number) => alto - (Math.max(-1, Math.min(101, y)) / 100) * alto;
  const ln = { fill: "none", stroke: C.linea, strokeWidth: 1.5 } as const;
  return (
    <svg width={ancho} height={alto} viewBox={`0 0 ${ancho} ${alto}`} style={{ display: "block", borderRadius: 10, background: `linear-gradient(90deg, ${C.cesped}, #0F1F18 50%, ${C.cesped})`, flex: "none" }}>
      {Array.from({ length: 10 }, (_, i) => (i % 2 ? <rect key={i} x={(i * ancho) / 10} y={0} width={ancho / 10} height={alto} fill="rgba(255,255,255,0.018)" /> : null))}
      <rect x={1} y={1} width={ancho - 2} height={alto - 2} {...ln} />
      <line x1={ancho / 2} x2={ancho / 2} y1={0} y2={alto} {...ln} />
      <circle cx={ancho / 2} cy={alto / 2} r={9.15 * k} {...ln} />
      <rect x={1} y={alto / 2 - 20.15 * k} width={16.5 * k} height={40.3 * k} {...ln} />
      <rect x={ancho - 1 - 16.5 * k} y={alto / 2 - 20.15 * k} width={16.5 * k} height={40.3 * k} {...ln} />
      <rect x={1} y={alto / 2 - 9.15 * k} width={5.5 * k} height={18.3 * k} {...ln} />
      <rect x={ancho - 1 - 5.5 * k} y={alto / 2 - 9.15 * k} width={5.5 * k} height={18.3 * k} {...ln} />
      {children(sx, sy)}
      {rotulo && (
        <text x={ancho - 10} y={alto - 10} textAnchor="end" fontSize={13} fill="rgba(255,255,255,0.45)">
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
function rotulos(ps: { id: string; x: number; y: number; t: string }[]) {
  const puestos: { x: number; y: number; w: number }[] = [];
  const choca = (x: number, y: number, w: number) => puestos.some((q) => Math.abs(q.x - x) < (q.w + w) / 2 + 4 && Math.abs(q.y - y) < 15);
  return [...ps]
    .sort((a, b) => a.y - b.y)
    .map((p) => {
      const w = p.t.length * 7.6;
      const opciones = [p.y - 13, p.y + 24, p.y - 28, p.y + 39];
      const y = opciones.find((o) => !choca(p.x, o, w)) ?? opciones[0];
      puestos.push({ x: p.x, y, w });
      return { ...p, y };
    });
}

/* «domingo, 29 de noviembre»; vacío si la fecha no se puede leer (nunca «Invalid Date»). */
function fechaLarga(fecha: string) {
  const d = new Date(`${String(fecha ?? "").slice(0, 10)}T12:00:00`);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" });
}

function Cabecera({ p, sub, derecha, movil, aviso }: { p: PartidoCondicional; sub: string; derecha?: ReactNode; movil: boolean; aviso?: string }) {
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
function Titular({ texto, segunda, aviso, base, movil, alto = 76, fs = 23 }: { texto: string; segunda?: string; aviso?: string; base?: string; movil: boolean; alto?: number; fs?: number }) {
  return (
    <div style={{ borderLeft: `5px solid ${C.oro}`, padding: "2px 0 2px 16px", flex: "none", height: movil ? undefined : alto, display: "flex", flexDirection: "column", justifyContent: "center", minWidth: 0 }}>
      <div style={{ fontSize: movil ? 20 : fs, fontWeight: 750, lineHeight: 1.18, color: C.texto }}>{texto}</div>
      {segunda && <div style={{ fontSize: movil ? 15 : 15.5, fontWeight: 600, color: C.verde, marginTop: 1 }}>{segunda}</div>}
      {(aviso || base) && (
        <div style={{ fontSize: 13, color: C.tenue, marginTop: 1 }}>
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
    "más no es siempre mejor",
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
          texto={inf.titular.texto}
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
      <Tarjeta titulo="El ritmo del partido" fuente={op ? "GPS: m/min de los que estaban en el campo · Opta: posesión y amenaza por tramos de 5′" : "GPS: m/min de los que estaban en el campo, tramos de 5′"} style={movil ? undefined : { height: 278, flex: "none" }}>
        <Ritmo p={p} op={op} tramos={inf.tramos} cortos={inf.cortos} ancho={movil ? A_MOVIL : 1478} alto={movil ? 220 : 214} />
      </Tarjeta>
    </Lamina>
  );
}

function TablaEquipo({ inf }: { inf: Informe }) {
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
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,0.8fr) minmax(0,1.1fr) minmax(0,1.1fr)", gap: 10, fontSize: 12.5, color: C.suave }}>
        <span />
        <span>Metros por minuto</span>
        <span>Carrera rápida / min (&gt; 19,8 km/h)</span>
      </div>
      {inf.filas.map((f) => (
        <div key={f.k} style={{ display: "grid", gridTemplateColumns: "minmax(0,0.8fr) minmax(0,1.1fr) minmax(0,1.1fr)", gap: 10, alignItems: "center", padding: 0, borderTop: `1px solid ${C.borde}` }}>
          <div style={{ minWidth: 0, opacity: f.corto ? 0.7 : 1, lineHeight: 1.15 }}>
            <div style={{ fontSize: 15, fontWeight: 650 }}>{f.t}</div>
            <div style={{ fontSize: 12, color: C.tenue }}>
              {f.este.reloj != null ? `${coma(f.este.reloj)}′ de reloj` : ""}
              {f.corto ? " · tendencia" : ""}
            </div>
          </div>
          {celda(f.este.mMin, 0, f.dM, f.dMa, f.corto)}
          {celda(f.este.hsrMin, 1, f.dH, f.dHa, f.corto)}
        </div>
      ))}
      <div style={{ fontSize: 12, color: C.tenue, marginTop: "auto", lineHeight: 1.3 }}>
        Gris: + más, − menos. Atenuado: menos de 10′ de reloj.
      </div>
    </div>
  );
}

function DuelosOpta({ r, rival }: { r: Informe["r"]; rival: string }) {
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
  const s = a + b || 1;
  const gana = invertido ? a < b : a > b;
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", fontSize: 17.5, fontVariantNumeric: "tabular-nums" }}>
        <b style={{ color: gana ? C.texto : C.suave }}>{txtA ?? `${coma(a, dec)}${sufijo}`}</b>
        <span style={{ fontSize: 13, color: C.suave }}>{t}</span>
        <b style={{ color: !gana && a !== b ? C.texto : C.suave }}>{txtB ?? `${coma(b, dec)}${sufijo}`}</b>
      </div>
      <div style={{ display: "flex", height: 6, borderRadius: 4, overflow: "hidden", marginTop: 2, background: "rgba(255,255,255,0.06)" }}>
        <div style={{ width: `${(a / s) * 100}%`, background: C.azul, opacity: gana ? 1 : 0.55 }} />
        <div style={{ width: 3 }} />
        <div style={{ flex: 1, background: C.rojo, opacity: gana ? 0.5 : 0.95 }} />
      </div>
    </div>
  );
}

/* Quién sostuvo el esfuerzo: sus primeros 15′ (○) frente a sus últimos 15′ (●) en el campo, de más a menos sostenido. */
function Sostuvo({ sost, cortos }: { sost: Informe["sost"]; cortos: Map<string, string> }) {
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
            {n(s)} <span style={{ color: C.tenue, fontSize: 12 }}>{coma(s.min)}′</span>
          </span>
          <div style={{ position: "relative", height: 14 }}>
            <div style={{ position: "absolute", top: 6, height: 2, left: x(Math.min(s.inicio, s.final)), width: `calc(${x(Math.max(s.inicio, s.final))} - ${x(Math.min(s.inicio, s.final))})`, background: col(s.d), opacity: 0.7 }} />
            <div style={{ position: "absolute", top: 1, left: x(s.inicio), width: 12, height: 12, marginLeft: -6, borderRadius: 999, border: `2px solid ${C.suave}`, background: C.fondo, boxSizing: "border-box" }} />
            <div style={{ position: "absolute", top: 1, left: x(s.final), width: 12, height: 12, marginLeft: -6, borderRadius: 999, background: col(s.d) }} />
          </div>
          <b style={{ textAlign: "right", color: col(s.d), fontVariantNumeric: "tabular-nums" }}>{signo(Math.round(s.d))}</b>
        </div>
      ))}
      <div style={{ fontSize: 12, color: C.tenue, marginTop: "auto" }}>○ primeros 15′ · ● últimos 15′ en el campo (m/min) · 30′ o más con GPS fiable</div>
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
  const lat = useMemo(() => latido(p, op, op?.nuestro ?? null), [p, op]);
  const marcas = useMemo(() => marcasRitmo(op), [op]);
  const eje = lat.eje;
  const x0 = 44;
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
  const yT = 26;
  const yB = 112;
  const yI = (v: number) => yB - ((v - lo) / (hi - lo || 1)) * (yB - yT);
  const linea = suaviza(
    lat.minutos.map((m) => m.mMin ?? (null as unknown as number)),
    3,
  );
  const pts = lat.minutos.map((m, i) => (m.mMin != null && linea[i] > 0 ? `${x(m.pos + 0.5)},${yI(Math.max(lo, linea[i]))}` : null)).filter(Boolean);
  const maxT = tramos.reduce((a, t) => (t.mMin != null && t.mMin > (a?.mMin ?? -1) ? t : a), null as Tramo5 | null);
  const minT = tramos.reduce((a, t) => (t.mMin != null && t.mMin < (a?.mMin ?? 1e9) ? t : a), null as Tramo5 | null);
  const yP = 122;
  const hP = 20;
  const baseA = 178;
  const maxA = Math.max(0.15, ...tramos.flatMap((t) => [t.amN, t.amS]));
  const hA = 24;
  /* Los cambios, juntos por minuto. */
  const cambios = new Map<string, { parte: number; minuto: number; n: string[] }>();
  for (const c of p.equipo.cambios ?? []) {
    const k = `${c.parte}-${c.minuto}`;
    const v = cambios.get(k) ?? { parte: c.parte, minuto: c.minuto, n: [] };
    v.n.push(`${cortos.get(c.entra) ?? c.entra} por ${cortos.get(c.sale) ?? c.sale}`);
    cambios.set(k, v);
  }
  const fs = ancho < 600 ? 10.5 : 12;
  return (
    <svg width={ancho} height={alto} viewBox={`0 0 ${ancho} ${alto}`} style={{ display: "block", flex: "none" }}>
      <text x={0} y={yT + 4} fontSize={fs} fill={C.oro}>
        m/min
      </text>
      <text x={0} y={yP + 14} fontSize={fs} fill={C.suave}>
        posesión
      </text>
      <text x={0} y={baseA - 6} fontSize={fs} fill={C.azul}>
        amenaza
      </text>
      <text x={0} y={baseA + 14} fontSize={fs} fill={C.rojo}>
        rival
      </text>
      {tramos.map((t, i) => {
        if (t.mMin == null) return null;
        const a = x(desde(t));
        const b = x(hasta(t, i));
        const d = (t.mMin - media) / media;
        const c = d >= 0.04 ? C.oro : d <= -0.04 ? C.azul : C.suave;
        return <rect key={`i${i}`} x={a + 1} y={yI(t.mMin)} width={Math.max(2, b - a - 2)} height={yB - yI(t.mMin)} fill={c} opacity={d >= 0.04 || d <= -0.04 ? 0.55 : 0.3} rx={2} />;
      })}
      {pts.length > 1 && <polyline points={pts.join(" ")} fill="none" stroke="#fff" strokeOpacity={0.55} strokeWidth={1.5} />}
      <line x1={x0} x2={ancho - 8} y1={yI(media)} y2={yI(media)} stroke="rgba(255,255,255,0.4)" strokeDasharray="4 5" />
      <text x={ancho - 8} y={yI(media) - 4} textAnchor="end" fontSize={fs} fill={C.suave}>
        media de los tramos {coma(media)}
      </text>
      {[maxT, minT].map((t, k) =>
        t && t.mMin != null ? (
          <text key={`e${k}`} x={(x(desde(t)) + x(hasta(t, tramos.indexOf(t)))) / 2} y={yI(t.mMin) - 4} textAnchor="middle" fontSize={fs + 1} fontWeight={800} fill={k === 0 ? C.oro : "#9cc0ff"}>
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
              <text x={(a + b) / 2} y={yP + 14} textAnchor="middle" fontSize={fs - 0.5} fontWeight={700} fill="#fff">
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
      <line x1={x0} x2={ancho - 8} y1={baseA} y2={baseA} stroke="rgba(255,255,255,0.25)" />
      <line x1={x(eje.inicio2)} x2={x(eje.inicio2)} y1={yT - 14} y2={alto - 16} stroke="rgba(255,255,255,0.35)" />
      {[0, 15, 30, 45, 60, 75, 90].map((mi) => (
        <text key={mi} x={x(mi < 45 ? eje.pos(1, mi) : eje.pos(2, mi))} y={alto - 3} fontSize={fs} fill={C.tenue} textAnchor="middle">
          {mi}′
        </text>
      ))}
      {[...cambios.values()].map((c, i) => {
        const cx = x(eje.pos(c.parte, c.minuto) + 0.5);
        return (
          <g key={`c${i}`}>
            <line x1={cx} x2={cx} y1={12} y2={baseA + hA} stroke={C.violeta} strokeWidth={1.5} strokeDasharray="3 3" />
            <text x={cx + 3} y={10} fontSize={fs} fontWeight={700} fill={C.violeta}>
              ⇄ {c.minuto + 1}′{c.n.length > 1 ? ` ×${c.n.length}` : ""}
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
              <Kpi movil={movil} titulo="Rupturas" valor={String(a.R)} pie={`${a.Rok} buscadas${m ? ` · ${refEt} ${coma(m.R)}` : ""}`} color={TIPO_C.R.c} />
              <Kpi movil={movil} titulo="Repliegues" valor={String(a.P)} pie={`${a.Pdet} por detrás${m ? ` · ${refEt} ${coma(m.P)}` : ""}`} color={TIPO_C.P.c} />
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
        <Tarjeta titulo="Tres conclusiones · qué entrenamos" fuente="la cifra, su base, la tarea, el objetivo con la cifra de hoy y qué contar en la sesión" style={movil ? undefined : { height: 336, flex: "none" }}>
          <Conclusiones conc={inf.conc} movil={movil} />
        </Tarjeta>
      )}
    </Lamina>
  );
}

function TablaAcciones({ a, m, etq, tenue }: { a: AccEquipo; m: AccEquipo | null; etq: string; tenue: boolean }) {
  /* Por minuto de jugador (la media y hoy pueden tener distinto GPS fiable); con menos de 10 entre los dos, sin %. */
  const porMin = (v: number, mv: number | undefined) => (m && mv != null && mv > 0 && v + mv >= 10 ? ((v / a.min) / (mv / m.min) - 1) * 100 : null);
  const filas: { t: string; v: string; pie?: string; med?: string; d: number | null; puntos?: boolean; c: string }[] = [
    { t: "Rupturas", v: String(a.R), pie: `${a.Rok} buscadas con pase`, med: m ? coma(m.R) : undefined, d: porMin(a.R, m?.R), c: TIPO_C.R.c },
    { t: "Desmarques", v: String(a.D), pie: `${a.Dok} con pase`, med: m ? coma(m.D) : undefined, d: porMin(a.D, m?.D), c: TIPO_C.A.c },
    { t: "Llegadas al área", v: String(a.area), med: m ? coma(m.area) : undefined, d: porMin(a.area, m?.area), c: C.verde },
    { t: "Conducciones", v: String(a.C), med: m ? coma(m.C) : undefined, d: porMin(a.C, m?.C), c: TIPO_C.C.c },
    { t: "Repliegues", v: String(a.P), pie: `${a.Pdet} acaban por detrás del balón`, med: m ? coma(m.P) : undefined, d: porMin(a.P, m?.P), c: TIPO_C.P.c },
    { t: "Presiones", v: String(a.Q), med: m ? coma(m.Q) : undefined, d: porMin(a.Q, m?.Q), c: TIPO_C.Q.c },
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
            {f.pie && <div style={{ fontSize: 12, color: C.tenue, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{f.pie}</div>}
          </div>
          <b style={{ fontSize: 22, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{f.v}</b>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            {f.med != null && (
              <span style={{ fontSize: 12.5, color: C.suave, whiteSpace: "nowrap" }}>
                {etq} {f.med}
              </span>
            )}
            <Dif d={f.d} etq="" tenue={tenue} puntos={f.puntos} />
          </div>
        </div>
      ))}
      <div style={{ fontSize: 12, color: C.tenue, marginTop: "auto", lineHeight: 1.3 }}>
        Carreras de 1 s o más a más de 19,8 km/h, de campo con GPS fiable ({coma(a.min)}′). % por minuto jugado; con menos de 10, sin %; pt = puntos.
      </div>
    </div>
  );
}

function CampoRupturas({ p, cortos, ancho }: { p: PartidoCondicional; cortos: Map<string, string>; ancho: number }) {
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
                <Flecha x1={sx(a[4])} y1={sy(a[5])} x2={sx(a[6])} y2={sy(a[7])} c={colorVel(a[8])} w={(a[10] ? 3.4 : 2.2) * Math.max(0.8, w)} />
                {a[12] & 1 ? <circle cx={sx(a[6])} cy={sy(a[7])} r={4.5} fill="#fff" stroke={C.fondo} strokeWidth={1.5} /> : null}
              </g>
            ))}
            {rotulos(top.map((a, i) => ({ id: String(i), x: sx(a[6]), y: sy(a[7]), t: `${cortos.get(p.jugadores[a[1]]?.nombre ?? "") ?? ""} ${coma(a[8], 1)}` }))).map((r) => (
              <text key={r.id} x={r.x} y={r.y} textAnchor="middle" fontSize={13} fontWeight={700} fill="#fff" stroke={C.fondo} strokeWidth={3} paintOrder="stroke">
                {r.t}
              </text>
            ))}
          </>
        )}
      </Campo>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 6, fontSize: 12.5, color: C.suave, flexWrap: "wrap" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          19,8
          <span style={{ display: "inline-block", width: 70, height: 7, borderRadius: 4, background: `linear-gradient(90deg, ${colorVel(19.8)}, ${colorVel(26)}, ${colorVel(32)})` }} />
          32+ km/h
        </span>
        <span>gruesa: sprint</span>
        <span>● recibe el pase</span>
      </div>
    </>
  );
}

function CampoPerdidas({ p, ancho }: { p: PartidoCondicional; ancho: number }) {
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
                  {quien.length > 0 && r >= 9 && (
                    <text x={sx(px)} y={sy(py) + 4} textAnchor="middle" fontSize={11} fontWeight={700} fill="#fff">
                      {quien.length}
                    </text>
                  )}
                </g>
              );
            })}
          </>
        )}
      </Campo>
      <div style={{ display: "flex", gap: 12, marginTop: 6, fontSize: 12.5, color: C.suave, flexWrap: "wrap" }}>
        <span>
          <b style={{ color: C.verde }}>●</b> robamos en 8 s
        </span>
        <span>
          <b style={{ color: C.rojo }}>●</b> no
        </span>
        <span>número y tamaño: cuántos se echan encima</span>
      </div>
    </>
  );
}

const ESTADO: Record<Conclusion["estado"], { t: string; c: string }> = {
  corregir: { t: "A corregir", c: C.naranja },
  vigilar: { t: "A vigilar", c: C.suave },
  bien: { t: "Va bien", c: C.verde },
};

function Conclusiones({ conc, movil }: { conc: Conclusion[]; movil: boolean }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: movil ? "minmax(0,1fr)" : `repeat(${conc.length}, minmax(0,1fr))`, gap: 12, flex: 1, minHeight: 0 }}>
      {conc.map((c) => {
        const e = ESTADO[c.estado];
        return (
          <div key={c.clave} style={{ borderTop: `4px solid ${e.c}`, background: "rgba(255,255,255,0.03)", borderRadius: 12, padding: "9px 14px", minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
            <div style={{ fontSize: 12.5, letterSpacing: "0.1em", textTransform: "uppercase", color: e.c, fontWeight: 800 }}>
              {e.t} · {c.t}
            </div>
            <div style={{ fontSize: 14.5, lineHeight: 1.28, color: C.texto }}>{c.dato}</div>
            <div style={{ fontSize: 12, color: C.tenue }}>Base: {c.base}</div>
            <div style={{ marginTop: "auto", borderTop: `1px solid ${C.borde}`, paddingTop: 5, display: "flex", flexDirection: "column", gap: 2 }}>
              <div style={{ fontSize: 12, letterSpacing: "0.1em", textTransform: "uppercase", color: C.oro, fontWeight: 700 }}>Qué entrenamos · {c.md}</div>
              <div style={{ fontSize: 14, lineHeight: 1.28, color: C.texto }}>{c.tarea}</div>
              <div style={{ fontSize: 14, lineHeight: 1.28, color: C.oro, fontWeight: 700 }}>Objetivo: {c.objetivo}</div>
              <div style={{ fontSize: 13, lineHeight: 1.28, color: C.suave }}>Qué contar: {c.contar}</div>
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

function DiapoJugador({ p, j, opta, inf, todos, numero, de, movil }: { p: PartidoCondicional; j: JugadorCondicional; opta: Map<string, OptaJugador>; inf: Informe; todos: FilaIndice[]; numero: number; de: number; movil: boolean }) {
  const d = useDatosJugador(p, j, inf, todos);
  const o = opta.get(j.playerId) ?? null;
  const foto = getPlayerImage(j.nombre, "cerca");
  const t = j.momentos?.total;
  const amenazaEq = useMemo(() => [...opta.values()].reduce((a, x) => a + x.amenaza, 0), [opta]);
  const puestoAmenaza = o ? [...opta.values()].filter((x) => x.amenaza > o.amenaza).length + 1 : null;
  const entra = (p.equipo.cambios ?? []).find((c) => c.entra === j.nombre);
  const sale = (p.equipo.cambios ?? []).find((c) => c.sale === j.nombre);
  const conTabla = d.gpsOk && d.mj.filas.length > 0;
  /* Sin GPS fiable no hay temporada ni minuto a minuto que enseñar (jueces, 08/12/2026): una sola fila, más grande. */
  const colsA = conTabla ? "430px 600px minmax(0,1fr)" : "900px minmax(0,1fr)";
  const bloquesB = [d.temporada.length > 0, Boolean(d.tarea)];
  const colsB = ["minmax(0,1fr)", ...(bloquesB[0] ? ["360px"] : []), ...(bloquesB[1] ? ["430px"] : [])].join(" ");
  const tituloTabla = d.portero
    ? d.mj.jornadas
      ? "Frente a su media"
      : "Por momentos"
    : d.mj.jornadas && d.mj.filas.some((f) => f.linea)
      ? "Frente a su media y a su línea"
      : d.mj.jornadas
        ? "Frente a su media"
        : d.mj.filas.some((f) => f.linea)
          ? "Frente a su línea"
          : "Por momentos";

  return (
    <Lamina etiqueta={`Post partido de ${j.nombre}`} movil={movil} pie={d.pie}>
      <header style={{ display: "flex", alignItems: movil ? "flex-start" : "center", gap: movil ? 12 : 20, height: movil ? undefined : 88, flex: "none", flexWrap: movil ? "wrap" : "nowrap" }}>
        <div style={{ width: movil ? 76 : 88, height: movil ? 76 : 88, borderRadius: 999, overflow: "hidden", flex: "none", background: `radial-gradient(circle at 50% 30%, ${C.oro}55, rgba(255,255,255,0.04))`, border: `2px solid ${C.oro}`, display: "grid", placeItems: "center" }}>
          {foto ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={foto} alt="" crossOrigin="anonymous" style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "top" }} />
          ) : (
            <span style={{ fontSize: 40, fontWeight: 800, color: C.oro }}>{j.dorsal ?? ""}</span>
          )}
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: 14, letterSpacing: "0.2em", textTransform: "uppercase", color: C.oro, fontWeight: 700 }}>
            Post partido{p.jornada ? ` · J${p.jornada}` : ""} · {p.goles.nuestros != null && p.goles.suyos != null ? `${p.goles.nuestros}-${p.goles.suyos} ` : ""}vs {p.rival} · {numero} de {de}
          </div>
          <div style={{ fontSize: movil ? 32 : 44, fontWeight: 800, lineHeight: 1.05, whiteSpace: movil ? "normal" : "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {j.dorsal != null && <span style={{ color: C.oro, marginRight: 12 }}>{j.dorsal}</span>}
            {j.nombre}
          </div>
          <div style={{ fontSize: 15.5, color: C.suave }}>
            {PUESTO_ES[j.puesto ?? ""] ?? j.puesto ?? ""}
            {t ? (d.gpsOk ? ` · ${coma(t.min)}′ con GPS` : ` · ${coma(t.min)}′ jugados · GPS no fiable`) : ""}
            {j.minOpta != null ? ` · ${j.minOpta}′ en Opta` : ""}
            {entra ? ` · entró en el ${entra.minuto + 1}′` : ""}
            {sale ? ` · se fue en el ${sale.minuto + 1}′` : ""}
          </div>
        </div>
        {t && d.gpsOk && (
          <div style={{ display: "flex", gap: movil ? 14 : 26, flex: "none", flexWrap: "wrap", maxWidth: "100%" }}>
            <Kpi movil={movil} titulo="Distancia" valor={coma(t.m / 1000, 2)} unidad="km" color={C.oro} />
            <Kpi movil={movil} titulo="Carrera rápida" valor={coma(t.hsr)} unidad="m" pie={`> ${UMBRAL_HSR}`} />
            <Kpi movil={movil} titulo="Sprints" valor={coma(t.sprints)} pie="> 25,2 km/h" />
            <Kpi movil={movil} titulo="Punta" valor={coma(t.vmax, 1)} unidad="km/h" />
          </div>
        )}
      </header>

      {d.frase ? (
        <Titular
          movil={movil}
          alto={76}
          fs={21}
          texto={d.frase.texto}
          segunda={d.frase.positivo || undefined}
          aviso={inf.aviso || undefined}
          base={[d.refTxt, d.mejorTxt, entra ? "entró de cambio: por minuto corre más porque entra fresco" : ""].filter(Boolean).join(" · ")}
        />
      ) : !d.gpsOk ? (
        <Titular movil={movil} alto={76} fs={21} texto={`GPS no fiable (${motivoGps(j.motivo) || "fuera de las cuentas"}): no entra en las medias del equipo. Aquí va lo suyo de Opta.`} />
      ) : null}

      <Fila movil={movil} cols={colsA} h={d.gpsOk ? 366 : 620}>
        <Tarjeta titulo="Sus acciones en el campo" fuente={d.gpsOk ? "GPS (carreras) + Opta (balón)" : "Opta"}>
          <CampoJugador p={p} j={j} o={o} acc={d.acc} gpsOk={d.gpsOk} ancho={movil ? A_MOVIL : d.gpsOk ? 380 : 860} />
        </Tarjeta>
        {conTabla && (
          <Tarjeta titulo={tituloTabla} fuente="por momentos · GPS">
            <TablaJugador filas={d.mj.filas} jornadas={d.mj.jornadas} etMedia={d.etMedia} lineaEs={d.lineaEs} portero={d.portero} kTarea={d.tarea?.k ?? null} />
          </Tarjeta>
        )}
        <Tarjeta titulo={d.acc && !d.portero ? "Con y sin balón" : "Con balón"} fuente={d.acc && !d.portero ? "Opta · GPS + Opta" : "Opta"}>
          <ConSinBalon o={o} acc={d.acc} puestoAmenaza={puestoAmenaza} amenazaEq={amenazaEq} medias={d.mediasAcc} etMedia={d.etMedia} portero={d.portero} />
        </Tarjeta>
      </Fila>

      {d.gpsOk && (
        <Fila movil={movil} cols={colsB} h={240}>
          <Tarjeta titulo="Su partido minuto a minuto" fuente="claro: metros · fuerte: > 19,8 km/h · - - - el equipo · azul: Opta">
            <MinutoAMinuto p={p} j={j} o={o} mejor={d.mins.mejor} gpsOk ancho={movil ? A_MOVIL : 600} alto={168} />
          </Tarjeta>
          {bloquesB[0] && (
            <Tarjeta titulo="Su temporada" fuente="jornada a jornada · GPS fiable">
              <Temporada filas={d.temporada} ancho={movil ? A_MOVIL : 326} alto={movil ? 190 : 156} />
            </Tarjeta>
          )}
          {d.tarea && (
            <Tarjeta titulo={`Su tarea · ${d.tarea.md}`} fuente={d.tarea.baseCorta ? "base corta: menos de 30′" : "se mide en la sesión"} style={{ borderColor: `${C.oro}66` }}>
              <div style={{ display: "flex", flexDirection: "column", gap: 4, flex: 1 }}>
                <div style={{ fontSize: 15.5, lineHeight: 1.25, color: C.texto, fontWeight: 650 }}>{d.tarea.tarea}</div>
                <div style={{ fontSize: 14.5, lineHeight: 1.25, color: C.oro, fontWeight: 750 }}>Objetivo: {d.tarea.objetivo}</div>
                <div style={{ fontSize: 13, lineHeight: 1.25, color: C.suave }}>Qué contar: {d.tarea.contar}</div>
                <div style={{ fontSize: 12.5, lineHeight: 1.25, color: C.tenue, marginTop: "auto" }}>Por qué: {d.tarea.porque}.</div>
              </div>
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
    const conSuGps = inf.media.filter((x) => x.jugadores.some((y) => y.playerId === j.playerId && y.jugo && y.fiable && y.momentos));
    const etMedia = etiquetaJornadas(conSuGps);
    const lineaEs = `los otros ${LINEA_ES[j.puesto ?? ""] ?? "de su puesto"}`;
    const tarea = gpsOk ? tareaJugador(p, j, mj.filas, acc, caida, etMedia, lineaEs) : null;
    const frase = gpsOk ? fraseJugador(j, mj.filas, tarea, etMedia, lineaEs) : null;
    const mejorTxt = gpsOk && mins.mejor ? `tu mejor 5′: del ${mins.mejor.desde + 1}′ al ${mins.mejor.hasta + 1}′ (${coma(mins.mejor.mMin)} m/min)` : "";
    /* De dónde sale la comparación de la frase y de la tarea (jueces: «sin umbrales fijos sin fuente»). */
    const total = mj.filas.find((f) => f.k === "total");
    const ref = total ? refFirme(total, etMedia, lineaEs) : null;
    const refTxt = ref ? (ref.quien === "media" ? `frente a su media (${etMedia})` : ref.quien === "linea" ? `frente a la mediana de ${lineaEs} hoy (45′ o más)${mj.jornadas ? `: su media de ${mj.jornadas} ${mj.jornadas === 1 ? "jornada" : "jornadas"} no basta` : ""}` : "frente a la mediana del resto del equipo hoy") : "";
    /* Sus acciones de media (rupturas y repliegues por partido), del índice: las jornadas de su media. */
    const otras = temporada.filter((x) => !x.este && conSuGps.some((d) => d.partido === x.partido));
    const med = (f: (x: (typeof otras)[number]) => number | null) => {
      const v = otras.map(f).filter((x): x is number => x != null);
      return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
    };
    const mediasAcc = { R: med((x) => x.R), P: med((x) => x.P) };
    const pie = [
      portero ? "Porteros aparte: sin línea ni medias del equipo" : "",
      !gpsOk ? "GPS no fiable: fuera de las medias del equipo" : "",
      gpsOk && mj.jornadas ? `su media: ${etMedia}` : gpsOk ? "sin otra jornada con su GPS fiable: sin media" : "",
      gpsOk && !portero && mj.filas.some((f) => f.linea) ? `su línea: la mediana de ${lineaEs} con 45′ o más` : "",
      gpsOk ? "momento de menos de 10′: tendencia" : "",
      gpsOk ? "sin %: carrera rápida de referencia por debajo de 4 m/min" : "",
      "más no es siempre mejor",
    ]
      .filter(Boolean)
      .join(" · ");
    return { gpsOk, portero, mj, acc, mins, caida, temporada, etMedia, lineaEs, frase, tarea, mejorTxt, mediasAcc, pie, refTxt };
  }, [p, j, inf.media, todos]);
}

/*
| Su tabla por momentos (jueces, 08/12/2026): las filas sin ninguna
| comparación se quitan y se dice por qué; la fila de la que sale su tarea va
| en oro. El % en gris neutro; atenuado sólo con menos de 10′ en ese momento.
*/
function TablaJugador({ filas, jornadas, etMedia, lineaEs, portero, kTarea }: { filas: FilaJugador[]; jornadas: number; etMedia: string; lineaEs: string; portero: boolean; kTarea: ClaveMomento | null }) {
  const etq = jornadas === 1 ? etMedia : "su media";
  const conAlgo = (f: FilaJugador) => [f.dM, f.dH, portero ? null : f.dMl, portero ? null : f.dHl].some((x) => x != null);
  /* Como mucho 6 filas: el partido, la de su tarea y las que más se separan (jueces: «si no cabe, las filas que más difieren»). */
  /* El portero sin otra jornada no tiene con quién compararse: sus cifras por momento, todas. */
  const todas = portero && !jornadas;
  const conComp = todas ? filas : filas.filter((f) => f.k === "total" || conAlgo(f));
  const separa = (f: FilaJugador) => Math.max(0, ...[f.dM, f.dH, portero ? null : f.dMl, portero ? null : f.dHl].filter((x): x is number => x != null).map(Math.abs));
  const elegidas = new Set([...conComp].sort((x, y) => Number(y.k === "total" || y.k === kTarea) - Number(x.k === "total" || x.k === kTarea) || separa(y) - separa(x)).slice(0, todas ? 7 : 6));
  const visibles = conComp.filter((f) => elegidas.has(f));
  const quitadas = todas ? [] : filas.filter((f) => !conAlgo(f) && f.k !== "total");
  const menos = conComp.length - visibles.length;
  const celda = (v: number, dec: number, dm: number | null, dl: number | null, tenue: boolean) => (
    <div style={{ display: "flex", alignItems: "center", gap: 5, flexWrap: "wrap", minWidth: 0 }}>
      <b style={{ fontSize: 17, fontVariantNumeric: "tabular-nums", minWidth: 34 }}>{coma(v, dec)}</b>
      <Dif d={dm} etq={etq} tenue={tenue} />
      {!portero && <Dif d={dl} etq="línea" tenue={tenue} />}
    </div>
  );
  const conLinea = !portero && filas.some((f) => f.linea);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2, flex: 1, minHeight: 0 }}>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,0.86fr) minmax(0,1.07fr) minmax(0,1.07fr)", gap: 8, fontSize: 12.5, color: C.suave }}>
        <span />
        <span>Metros / min</span>
        <span>Carrera rápida / min</span>
      </div>
      {visibles.map((f) => {
        const oro = f.k === kTarea;
        return (
          <div
            key={f.k}
            style={{ display: "grid", gridTemplateColumns: "minmax(0,0.86fr) minmax(0,1.07fr) minmax(0,1.07fr)", gap: 8, alignItems: "center", padding: oro ? "2px 6px" : "1px 0", margin: oro ? "0 -6px" : undefined, borderRadius: oro ? 8 : 0, borderTop: oro ? "none" : `1px solid ${C.borde}`, background: oro ? "rgba(200,169,107,0.16)" : undefined, boxShadow: oro ? `inset 3px 0 0 ${C.oro}` : undefined }}
          >
            <div style={{ minWidth: 0, opacity: f.corto ? 0.7 : 1, lineHeight: 1.15 }}>
              <div style={{ fontSize: 14, fontWeight: 650, color: oro ? C.oro : C.texto }}>{f.t}</div>
              <div style={{ fontSize: 12, color: C.tenue }}>
                {coma(f.suyo.min)}′{f.corto ? " · tendencia" : ""}
                {oro ? " · su tarea" : ""}
                {!conAlgo(f) && !todas ? ` · sin ${jornadas ? etMedia : "media"}${portero ? "" : " ni línea"}` : ""}
              </div>
            </div>
            {celda(f.suyo.mMin, 0, f.dM, portero ? null : f.dMl, f.corto)}
            {celda(f.suyo.hsrMin, 1, f.dH, portero ? null : f.dHl, f.corto || f.hsrTenue)}
          </div>
        );
      })}
      <div style={{ fontSize: 11.5, color: C.tenue, marginTop: "auto", lineHeight: 1.3 }}>
        {jornadas ? `${etq === "su media" ? `Su media: ${etMedia}` : `${etMedia}: su única otra jornada con GPS fiable`}. ` : ""}
        {conLinea ? `Línea: mediana de ${lineaEs} hoy (45′ o más). ` : ""}
        {quitadas.length ? `Sin fila: ${quitadas.map((f) => `${f.t.toLowerCase()} (sin ${jornadas ? etMedia : "media"}${portero ? "" : " ni línea"})`).join(", ")}. ` : ""}
        {menos > 0 ? `${menos === 1 ? "Un momento" : `${menos} momentos`} con menos diferencia, fuera (en Comparar). ` : ""}
        Atenuado: menos de 10′.
      </div>
    </div>
  );
}

function ConSinBalon({ o, acc, puestoAmenaza, amenazaEq, medias, etMedia, portero }: { o: OptaJugador | null; acc: ReturnType<typeof accionesJugador>; puestoAmenaza: number | null; amenazaEq: number; medias: { R: number | null; P: number | null }; etMedia: string; portero: boolean }) {
  const conB = o
    ? [
        { t: "Toques", v: String(o.toques) },
        { t: "Pases", v: o.pases ? `${Math.round((o.pasesOk / o.pases) * 100)} %` : "0", pie: o.pases ? `${o.pasesOk} de ${o.pases}` : undefined },
        { t: "Progresivos", v: String(o.progresivos) },
        { t: "Remates", v: String(o.remates), pie: o.remates ? `xG ${coma(o.xg, 2)}` : undefined },
        { t: "Amenaza", v: coma(o.amenaza, 2), pie: puestoAmenaza && amenazaEq > 0 && o.amenaza / amenazaEq >= 0.01 ? `${Math.round((o.amenaza / amenazaEq) * 100)} % del equipo · ${puestoAmenaza}.º` : undefined },
        { t: "Recupera", v: String(o.recuperaciones), pie: `${o.perdidas} pérdidas` },
      ]
    : [];
  const vR = acc ? acc.lista.filter((a) => a[0] === "R").reduce((m, a) => Math.max(m, a[8]), 0) : 0;
  const sinB =
    acc && !portero
      ? [
          { t: "Rupturas", v: String(acc.rupturas), pie: `${acc.rupturasBuscadas} buscadas${medias.R != null ? ` · ${etMedia}: ${coma(medias.R)}` : vR ? ` · ${coma(vR, 1)} km/h` : ""}` },
          { t: "Desmarques", v: String(acc.desmarques), pie: `${acc.desmarquesBuscados} con pase` },
          { t: "Llega al área", v: String(acc.area) },
          { t: "Repliegues", v: String(acc.repliegues), pie: medias.P != null ? `${etMedia}: ${coma(medias.P)}` : undefined },
          { t: "Tras pérdida", v: acc.tp ? `${acc.tp.presiona}/${acc.tp.cerca}` : "0", pie: acc.tp && acc.tp.cerca < 15 ? "base corta" : acc.tp?.llega != null ? `presiona · llega en ${coma(acc.tp.llega, 1)} s` : "presiona / cerca" },
          { t: "Conducciones", v: String(acc.conducciones) },
        ]
      : [];
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, flex: 1, minHeight: 0 }}>
      {conB.length > 0 && (
        <div>
          <div style={{ fontSize: 12, letterSpacing: "0.12em", textTransform: "uppercase", color: C.azul, fontWeight: 700, marginBottom: 2 }}>Con balón · Opta</div>
          <Fichas datos={conB} />
        </div>
      )}
      {sinB.length > 0 && (
        <div style={{ borderTop: `1px solid ${C.borde}`, paddingTop: 6 }}>
          <div style={{ fontSize: 12, letterSpacing: "0.12em", textTransform: "uppercase", color: C.naranja, fontWeight: 700, marginBottom: 2 }}>Sin balón y carreras · GPS + Opta</div>
          <Fichas datos={sinB} />
        </div>
      )}
    </div>
  );
}

function Fichas({ datos }: { datos: { t: string; v: string; pie?: string }[] }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0,1fr))", gap: "3px 10px" }}>
      {datos.map((d) => (
        <div key={d.t} style={{ minWidth: 0 }}>
          <div style={{ fontSize: 11.5, color: C.suave, textTransform: "uppercase", letterSpacing: "0.06em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{d.t}</div>
          <div style={{ fontSize: 24, fontWeight: 800, lineHeight: 1.08, fontVariantNumeric: "tabular-nums" }}>{d.v}</div>
          {d.pie && <div style={{ fontSize: 11.5, color: C.tenue, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{d.pie}</div>}
        </div>
      ))}
    </div>
  );
}

/*
| Su campo: la huella (con balón azul, sin balón naranja) muy tenue; sus
| carreras por tipo (rupturas con su velocidad punta), las pérdidas en las que
| se echó encima (anillo rojo) y lo de Opta: recupera ◆, pierde ✕, remata ○.
*/
function CampoJugador({ p, j, o, acc, gpsOk, ancho }: { p: PartidoCondicional; j: JugadorCondicional; o: OptaJugador | null; acc: ReturnType<typeof accionesJugador>; gpsOk: boolean; ancho: number }) {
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
                <Flecha key={`r${i}`} x1={sx(a[4])} y1={sy(a[5])} x2={sx(a[6])} y2={sy(a[7])} c={TIPO_C[a[0]]?.c ?? C.verde} w={a[10] ? 3.2 : 2.2} />
              ))}
              {carreras
                .filter((a) => a[0] === "R")
                .map((a, i) => (
                  <text key={`v${i}`} x={sx(a[6])} y={sy(a[7]) - 8} textAnchor="middle" fontSize={12} fontWeight={700} fill="#fff" stroke={C.fondo} strokeWidth={3} paintOrder="stroke">
                    {coma(a[8], 1)}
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
                  <rect key={`d${i}`} x={sx(e.x) - 5.5} y={sy(e.y) - 5.5} width={11} height={11} transform={`rotate(45 ${sx(e.x)} ${sy(e.y)})`} fill={C.verde} stroke={C.fondo} strokeWidth={1.5} />
                ))}
              {ev
                .filter((e) => TIROS.has(e.tipo))
                .map((e, i) => (
                  <circle key={`t${i}`} cx={sx(e.x)} cy={sy(e.y)} r={6 + Math.sqrt(e.xG ?? 0.03) * 24} fill={e.tipo === "Goal" ? C.oro : "none"} fillOpacity={0.85} stroke={C.oro} strokeWidth={2.5} />
                ))}
              {cCon && cSin && (
                <>
                  <line x1={sx(cSin.x)} y1={sy(cSin.y)} x2={sx(cCon.x)} y2={sy(cCon.y)} stroke="#fff" strokeWidth={1.5} strokeDasharray="3 4" opacity={0.7} />
                  <circle cx={sx(cSin.x)} cy={sy(cSin.y)} r={8} fill={C.fondo} stroke={C.naranja} strokeWidth={3} />
                  <circle cx={sx(cCon.x)} cy={sy(cCon.y)} r={8} fill={C.azul} stroke="#fff" strokeWidth={1.5} />
                </>
              )}
            </>
          );
        }}
      </Campo>
      <div style={{ display: "flex", gap: "1px 9px", marginTop: 5, fontSize: 11.5, color: C.suave, flexWrap: "wrap" }}>
        {tipos.map((k) => (
          <span key={k}>
            <b style={{ color: TIPO_C[k]?.c }}>➜</b> {TIPO_C[k]?.t}
            {k === "R" ? " (km/h)" : ""}
          </span>
        ))}
        {presiono.length > 0 && (
          <span>
            <b style={{ color: C.rojo }}>◯</b> presionó tras perder ({presiono.length})
          </span>
        )}
        <span>
          <b style={{ color: C.verde }}>◆</b> recupera <b style={{ color: C.rojo }}>✕</b> pierde <b style={{ color: C.oro }}>○</b> remata
        </span>
        {gpsOk && (
          <span>
            <b style={{ color: C.azul }}>●</b>/<b style={{ color: C.naranja }}>○</b> su sitio con / sin balón
          </span>
        )}
      </div>
    </>
  );
}

function MinutoAMinuto({ p, j, o, mejor, gpsOk, ancho, alto }: { p: PartidoCondicional; j: JugadorCondicional; o: OptaJugador | null; mejor: ReturnType<typeof minutosJugador>["mejor"]; gpsOk: boolean; ancho: number; alto: number }) {
  const lat = useMemo(() => latido(p, null, null), [p]);
  const x = (pos: number) => 30 + (pos / lat.eje.total) * (ancho - 36);
  const pm = gpsOk ? (j.porMinuto ?? []) : [];
  const max = Math.max(150, ...pm.map((q) => q[2]));
  const base = alto - 22;
  const top = 34;
  const y = (v: number) => top + (1 - v / max) * (base - top);
  const porMin = new Map<string, Ev[]>();
  for (const e of o?.eventos ?? []) {
    const k = `${e.parte}-${Math.floor(e.reloj)}`;
    porMin.set(k, [...(porMin.get(k) ?? []), e]);
  }
  /* La media del equipo minuto a minuto, de fondo: dónde iba él frente a los demás. */
  const eq = lat.minutos.map((m) => (m.mMin != null ? `${x(m.pos + 0.5)},${y(m.mMin)}` : null)).filter(Boolean);
  return (
    <svg width={ancho} height={alto} viewBox={`0 0 ${ancho} ${alto}`} style={{ display: "block", maxWidth: "100%", flex: "none" }}>
      {gpsOk && (
        <text x={0} y={top + 10} fontSize={11} fill={C.oro}>
          m
        </text>
      )}
      <text x={0} y={16} fontSize={11} fill={C.azul}>
        Opta
      </text>
      {mejor && (
        <>
          <rect x={x(lat.eje.pos(mejor.parte, mejor.desde))} y={top - 4} width={x(lat.eje.pos(mejor.parte, mejor.hasta + 1)) - x(lat.eje.pos(mejor.parte, mejor.desde))} height={base - top + 4} fill={C.oro} opacity={0.14} rx={4} />
          <text x={Math.min(ancho - 170, x(lat.eje.pos(mejor.parte, mejor.desde)))} y={top - 7} fontSize={11.5} fontWeight={700} fill={C.oro}>
            mejor 5′: {mejor.desde + 1}-{mejor.hasta + 1}′ · {coma(mejor.mMin)} m/min
          </text>
        </>
      )}
      {pm.map(([parte, mi, m, ai], i) => {
        const x0 = x(lat.eje.pos(parte, mi));
        const w = Math.max(1.5, x(lat.eje.pos(parte, mi) + 1) - x0 - 1.2);
        return (
          <g key={i}>
            <rect x={x0} y={y(m)} width={w} height={base - y(m)} fill={C.oro} opacity={0.35} />
            <rect x={x0} y={y(ai)} width={w} height={base - y(ai)} fill={C.oro} />
          </g>
        );
      })}
      {gpsOk && eq.length > 1 && <polyline points={eq.join(" ")} fill="none" stroke="#fff" strokeOpacity={0.45} strokeWidth={1.2} strokeDasharray="3 3" />}
      {[...porMin.entries()].map(([k, evs]) => {
        const [parte, mi] = k.split("-").map(Number);
        const cx = x(lat.eje.pos(parte, mi) + 0.5);
        const tiro = evs.some((e) => TIROS.has(e.tipo));
        const gol = evs.some((e) => e.tipo === "Goal");
        const rec = evs.some((e) => e.tipo === "BallRecovery" || e.tipo === "Interception" || (e.tipo === "Tackle" && e.ok));
        const pierde = evs.some((e) => (e.tipo === "Pass" && !e.ok && !e.saque) || e.tipo === "Dispossessed");
        return (
          <g key={k}>
            <rect x={cx - 1} y={18 - Math.min(14, evs.length * 2.5)} width={2} height={Math.min(14, evs.length * 2.5)} fill={C.azul} />
            {(tiro || gol) && <circle cx={cx} cy={6} r={4} fill={gol ? C.oro : "none"} stroke={C.oro} strokeWidth={1.5} />}
            {rec && <rect x={cx - 3} y={20} width={6} height={6} transform={`rotate(45 ${cx} 23)`} fill={C.verde} />}
            {pierde && !rec && <circle cx={cx} cy={23} r={2.5} fill={C.rojo} />}
          </g>
        );
      })}
      <line x1={x(lat.eje.inicio2)} x2={x(lat.eje.inicio2)} y1={0} y2={base} stroke="rgba(255,255,255,0.3)" />
      <line x1={30} x2={ancho - 6} y1={base} y2={base} stroke="rgba(255,255,255,0.25)" />
      {[0, 15, 30, 45, 60, 75, 90].map((mi) => (
        <text key={mi} x={x(mi < 45 ? lat.eje.pos(1, mi) : lat.eje.pos(2, mi))} y={base + 14} fontSize={11} fill={C.tenue} textAnchor="middle">
          {mi}′
        </text>
      ))}
    </svg>
  );
}

/* Su temporada: metros por minuto (barra) y carrera rápida por minuto (punto, eje propio) de cada jornada con su GPS fiable; oro, esta. */
function Temporada({ filas, ancho, alto }: { filas: ReturnType<typeof temporadaJugador>; ancho: number; alto: number }) {
  const v = filas.slice(-10);
  const maxM = Math.max(...v.map((f) => f.mMin)) * 1.18;
  const maxH = Math.max(1, ...v.map((f) => f.hsrMin)) * 1.25;
  const base = alto - 34;
  const top = 18;
  const paso = (ancho - 20) / v.length;
  const bw = Math.min(48, paso * 0.55);
  const cx = (i: number) => 10 + (i + 0.5) * paso;
  const yM = (m: number) => base - (m / maxM) * (base - top);
  const yH = (h: number) => base - (h / maxH) * (base - top);
  const pts = v.map((f, i) => `${cx(i)},${yH(f.hsrMin)}`).join(" ");
  return (
    <>
      <svg width={ancho} height={alto} viewBox={`0 0 ${ancho} ${alto}`} style={{ display: "block", flex: "none" }}>
        {v.map((f, i) => (
          <g key={f.partido}>
            <rect x={cx(i) - bw / 2} y={yM(f.mMin)} width={bw} height={base - yM(f.mMin)} rx={4} fill={f.este ? C.oro : "rgba(255,255,255,0.22)"} />
            <text x={cx(i)} y={yM(f.mMin) - 5} textAnchor="middle" fontSize={13} fontWeight={800} fill={f.este ? C.oro : C.texto}>
              {coma(f.mMin)}
            </text>
            <text x={cx(i)} y={base + 15} textAnchor="middle" fontSize={12.5} fontWeight={f.este ? 800 : 500} fill={f.este ? C.oro : C.suave}>
              {f.jornada != null ? `J${f.jornada}` : ""}
            </text>
            <text x={cx(i)} y={base + 29} textAnchor="middle" fontSize={11} fill={C.tenue}>
              {coma(f.min)}′
            </text>
          </g>
        ))}
        {v.length > 1 && <polyline points={pts} fill="none" stroke={C.rojo} strokeWidth={2} opacity={0.8} />}
        {v.map((f, i) => (
          <g key={`h${f.partido}`}>
            <circle cx={cx(i)} cy={yH(f.hsrMin)} r={5} fill={C.rojo} stroke={C.fondo} strokeWidth={1.5} />
            <text x={cx(i) + bw / 2 + 2} y={yH(f.hsrMin) + 4} fontSize={11.5} fontWeight={700} fill="#ff9a9d">
              {coma(f.hsrMin, 1)}
            </text>
          </g>
        ))}
        <line x1={4} x2={ancho - 4} y1={base} y2={base} stroke="rgba(255,255,255,0.25)" />
      </svg>
      <div style={{ fontSize: 12, color: C.tenue, marginTop: 4 }}>
        barra: metros/min · <span style={{ color: "#ff9a9d" }}>●</span> carrera rápida/min (eje propio) · {v.length === 1 ? "primera jornada con su GPS" : `${v.length} jornadas`}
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
        const foto = await capturaNodo(nodo, { formato: "jpeg", quality: 0.88, pixelRatio: 1.5, width: W, height: H, backgroundColor: C.fondo, ...(fontEmbedCSS ? { fontEmbedCSS } : {}) });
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

      <div ref={marco} className={grande ? "fixed inset-0 z-[80] min-w-0" : "relative min-w-0"} style={completa ? { background: "#000" } : undefined}>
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
  const nombreTipo = top ? (TIPO_C[top[0]]?.t ?? "carrera") : "";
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
