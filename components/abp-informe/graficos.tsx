"use client";

/**
 * Los gráficos del informe de ABP ofensivo (07/12/2026), dibujados a mano en
 * SVG y HTML como el resto de Data (components/data/graficas.tsx): colores
 * de `estilo.tsx` (variables que cambian con el tema), letra de 12 px o más
 * a 390 px de ancho (los SVG de 600-680 de ancho llevan letra de 20-22) y
 * ninguna serie sólo por color: cada una lleva forma, trazo o rótulo.
 */

import { useEffect, useState, type ReactNode } from "react";

import { C } from "@/components/abp-informe/estilo";
import { EtiquetaEquipoSvg, useEscudoDe, useModoEquipo } from "@/components/data/visual/EtiquetaEquipo";
import type { AccionAbp, CeldaCalor, MetricaComp, OrigenContra, Posicion, PuntoEvolucion, RemateAbp, ResumenEquipo } from "@/lib/abp-informe/calcula";
import { formatoMetrica } from "@/lib/abp-informe/calcula";
import { NOMBRE_CAIDA, NOMBRE_ZONA_REMATE, ZONAS_REMATE, coma, nombreEquipo, pct, type ZonaCaida } from "@/lib/abp-informe/definiciones";

/* ------------------------------------------------------------------ */
/*  Piezas pequeñas                                                    */
/* ------------------------------------------------------------------ */

export function Muestra({ color, forma = "punto", hueca = false, trazo }: { color: string; forma?: "punto" | "cuadrado" | "triangulo" | "linea"; hueca?: boolean; trazo?: "lleno" | "discontinuo" }) {
  if (forma === "linea")
    return (
      <svg width="22" height="10" aria-hidden className="shrink-0">
        <line x1="1" y1="5" x2="21" y2="5" style={{ stroke: color }} strokeWidth="2.5" strokeDasharray={trazo === "discontinuo" ? "4 3" : undefined} />
      </svg>
    );
  const relleno = hueca ? { fill: "none", stroke: color, strokeWidth: 1.8 } : { fill: color };
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden className="shrink-0">
      {forma === "cuadrado" ? <rect x="1.5" y="1.5" width="9" height="9" style={relleno} /> : forma === "triangulo" ? <path d="M6 1 L11 10.5 L1 10.5 Z" style={relleno} /> : <circle cx="6" cy="6" r="4.6" style={relleno} />}
    </svg>
  );
}

export function Leyenda({ items }: { items: { texto: string; muestra: ReactNode }[] }) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-white/65">
      {items.map((i) => (
        <span key={i.texto} className="inline-flex items-center gap-1.5">
          {i.muestra}
          {i.texto}
        </span>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Embudo y barras enfrentadas (bloque 2)                             */
/* ------------------------------------------------------------------ */

export type PasoEmbudo = { etiqueta: string; n: number };

export function Embudo({ columnas }: { columnas: { titulo: string; color: string; pasos: PasoEmbudo[] }[] }) {
  const max = Math.max(1, ...columnas.map((c) => c.pasos[0]?.n ?? 0));
  return (
    <div className={`grid min-w-0 grid-cols-1 gap-4 ${columnas.length >= 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
      {columnas.map((c) => (
        <div key={c.titulo} className="min-w-0">
          <p className="fuente-club text-[15px] font-semibold uppercase tracking-wide" style={{ color: c.color }}>
            {c.titulo}
          </p>
          <ol className="mt-1.5 space-y-1.5">
            {c.pasos.map((p, i) => {
              const base = c.pasos[0]?.n ?? 0;
              return (
                <li key={p.etiqueta} className="min-w-0">
                  <div className="flex items-baseline justify-between gap-2 text-[13px]">
                    <span className="text-white/70">{p.etiqueta}</span>
                    <span className="tabular-nums text-white/85">
                      <b className="fuente-club text-[18px]">{p.n}</b>
                      {i > 0 && base > 0 ? <span className="ml-1 text-white/55">({pct(p.n / base)})</span> : null}
                    </span>
                  </div>
                  <div className="mt-0.5 h-3 rounded-sm" style={{ background: C.tinta(0.06) }}>
                    <div className="h-3 rounded-sm" style={{ width: `${(p.n / max) * 100}%`, background: c.color, opacity: 1 - i * 0.18 }} />
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      ))}
    </div>
  );
}

export type LadoBarra = { valor: number; texto: string; detalle?: string; ic?: [number, number] | null };

/** Corto a la izquierda, directo a la derecha, a la misma escala por fila. */
export function BarrasEnfrentadas({ filas, izq, der }: { filas: { nombre: string; izq: LadoBarra | null; der: LadoBarra | null; max: number; nota?: string }[]; izq: { nombre: string; color: string }; der: { nombre: string; color: string } }) {
  const lado = (b: LadoBarra | null, max: number, color: string, alReves: boolean) => {
    if (!b) return <div />;
    const ancho = max > 0 ? Math.min(100, (b.valor / max) * 100) : 0;
    return (
      <div className={`flex min-w-0 flex-col ${alReves ? "items-end" : "items-start"}`}>
        <div className={`relative h-4 w-full ${alReves ? "flex justify-end" : ""}`} style={{ background: C.tinta(0.05) }}>
          <div className="h-4" style={{ width: `${ancho}%`, background: color }} />
          {b.ic && max > 0 && (
            <div
              aria-hidden
              className="absolute top-1/2 h-[2px] -translate-y-1/2"
              style={{
                background: C.tinta(0.85),
                [alReves ? "right" : "left"]: `${Math.min(100, (b.ic[0] / max) * 100)}%`,
                width: `${Math.max(0.5, Math.min(100, (b.ic[1] / max) * 100) - Math.min(100, (b.ic[0] / max) * 100))}%`,
              }}
            />
          )}
        </div>
        <span className={`mt-0.5 text-[13px] tabular-nums text-white/85 ${alReves ? "text-right" : ""}`}>
          <b>{b.texto}</b>
          {b.detalle ? <span className="text-white/55"> · {b.detalle}</span> : null}
        </span>
      </div>
    );
  };
  return (
    <div className="min-w-0">
      <div className="mb-2 grid grid-cols-2 gap-3 text-[12px] font-semibold uppercase tracking-wide">
        <span className="text-right" style={{ color: izq.color }}>
          {izq.nombre}
        </span>
        <span style={{ color: der.color }}>{der.nombre}</span>
      </div>
      <ul className="space-y-3">
        {filas.map((f) => (
          <li key={f.nombre} className="min-w-0">
            <p className="mb-1 text-center text-[13px] text-white/70">{f.nombre}</p>
            <div className="grid grid-cols-2 gap-3">
              {lado(f.izq, f.max, izq.color, true)}
              {lado(f.der, f.max, der.color, false)}
            </div>
            {f.nota && <p className="mt-0.5 text-center text-[12px] text-white/50">{f.nota}</p>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Medio campo con la portería arriba                                 */
/* ------------------------------------------------------------------ */

/** 10 unidades por metro: x de Opta hacia arriba, y = 0 (banda derecha del que ataca) a la derecha. */
const sx = (y: number) => (100 - y) * 6.8;
const sy = (x: number) => (100 - x) * 10.5;

function Campo({ desde, children, etiqueta, alto }: { desde: number; children: ReactNode; etiqueta: string; alto?: string }) {
  const h = (100 - desde) * 10.5;
  const linea = { stroke: C.tinta(0.3), strokeWidth: 2.5, fill: "none" } as const;
  const arcoPenalti = Math.sqrt(9.15 ** 2 - 5.5 ** 2) * 10;
  return (
    <svg viewBox={`-20 -30 720 ${h + 40}`} className={`block h-auto w-full ${alto ?? ""}`} role="img" aria-label={etiqueta}>
      <rect x={0} y={0} width={680} height={h} style={{ fill: C.tinta(0.025), stroke: C.tinta(0.3), strokeWidth: 2.5 }} />
      {/* Portería */}
      <rect x={sx(54.8)} y={-24} width={sx(45.2) - sx(54.8)} height={24} style={linea} />
      {/* Área grande, área pequeña, punto y semicírculo */}
      <rect x={sx(78.9)} y={0} width={sx(21.1) - sx(78.9)} height={sy(83)} style={linea} />
      <rect x={sx(63.5)} y={0} width={sx(36.5) - sx(63.5)} height={sy(94.76)} style={linea} />
      <circle cx={340} cy={110} r={4} style={{ fill: C.tinta(0.35) }} />
      <path d={`M ${340 - arcoPenalti} 165 A 91.5 91.5 0 0 0 ${340 + arcoPenalti} 165`} style={linea} />
      {desde <= 50 && <path d={`M ${340 - 91.5} ${h} A 91.5 91.5 0 0 1 ${340 + 91.5} ${h}`} style={linea} />}
      {children}
    </svg>
  );
}

const espeja = (y: number, saqueY: number) => (saqueY >= 50 ? 100 - y : y);

/* ------------------------------------------------------------------ */
/*  Bloque 3: dónde cae el córner directo                              */
/* ------------------------------------------------------------------ */

type Poligono = [number, number][];

/** Las zonas en coordenadas de Opta, con el saque en la derecha (y pequeña = primer palo). Las mismas que las del remate. */
const ZONAS_DIBUJO: { zona: Exclude<ZonaCaida, "corto">; poligono: Poligono; centro: [number, number] }[] = [
  { zona: "primerPalo", poligono: [[100, 21.1], [100, 36], [83, 36], [83, 21.1]], centro: [91.5, 28.5] },
  { zona: "areaChica", poligono: [[100, 36], [100, 64], [94, 64], [94, 36]], centro: [97, 50] },
  { zona: "segundoPalo", poligono: [[100, 64], [100, 78.9], [83, 78.9], [83, 64]], centro: [91.5, 71.5] },
  { zona: "penalti", poligono: [[94, 36], [94, 64], [83, 64], [83, 36]], centro: [88.5, 50] },
  { zona: "frontal", poligono: [[83, 21.1], [83, 78.9], [72, 78.9], [72, 21.1]], centro: [77.5, 50] },
];

const puntos = (p: Poligono) => p.map(([x, y]) => `${sx(y)},${sy(x)}`).join(" ");

/*
| LOS MAPAS (07/12/2026, jueces): marcadores el doble de grandes, rótulo sólo
| en los hitos (gol y a puerta, con el nombre del jugador), un recuadro-dato
| de una línea encima con la conclusión y, en el móvil, el campo a todo el
| ancho. La letra se escala a la inversa del ancho (12-14 px de verdad).
*/
function useEscala() {
  const [ref, W] = useAncho<HTMLDivElement>();
  return [ref, W ? 720 / W : 1.4] as const;
}

/** El recuadro-dato de una línea sobre el campo. */
function Dato({ texto }: { texto?: string }) {
  if (!texto) return null;
  return (
    <p className="mb-2 rounded-lg border px-2.5 py-1.5 text-[13px] font-medium leading-snug text-white/90" style={{ borderColor: "color-mix(in srgb, var(--ai-oro) 45%, transparent)", background: "color-mix(in srgb, var(--ai-oro) 9%, transparent)" }}>
      {texto}
    </p>
  );
}

const apellido = (n: string) => n.split(" ").slice(-1)[0] ?? n;

/** Los rótulos de los hitos, en unidades del campo, sin pisarse. */
function Hitos({ hitos, k, desde }: { hitos: { id: string; x: number; y: number; r: number; texto: string; color: string }[]; k: number; desde: number }) {
  const fs = 12.5 * k;
  const colocados = colocaRotulos(
    hitos.map((h) => ({ id: h.id, cx: h.x, cy: h.y, r: h.r, texto: h.texto, escudo: false })),
    { x0: -18, y0: -28, x1: 698, y1: (100 - desde) * 10.5 + 8 },
    hitos.map((h) => ({ x0: h.x - h.r, y0: h.y - h.r, x1: h.x + h.r, y1: h.y + h.r })),
    fs,
    0,
  );
  return (
    <>
      {colocados.map((c) => {
        const h = hitos.find((x) => x.id === c.id)!;
        const cy = c.y + c.h / 2;
        return (
          <g key={c.id}>
            {c.guia && <line x1={c.cx} y1={c.cy} x2={Math.max(c.x, Math.min(c.x + c.w, c.cx))} y2={cy} style={{ stroke: h.color }} strokeWidth={1.5 * k} />}
            <rect x={c.x - 3 * k} y={c.y - 1 * k} width={c.w + 6 * k} height={c.h + 2 * k} rx={4 * k} style={{ fill: C.fondo, fillOpacity: 0.85 }} />
            <text x={c.x} y={cy} dominantBaseline="central" fontSize={fs} fontWeight={700} style={{ fill: h.color }}>
              {c.texto}
            </text>
          </g>
        );
      })}
    </>
  );
}

export function MapaCaida({ acciones, porZona, dato }: { acciones: AccionAbp[]; porZona: Record<string, number>; dato?: string }) {
  const [ref, k] = useEscala();
  const directos = acciones.filter((a) => a.tipo === "directo" && a.finX != null && a.finY != null);
  const max = Math.max(1, ...Object.values(porZona));
  const hitos = directos
    .filter((a) => a.gol || a.aPuerta)
    .map((a) => ({ id: a.id, x: sx(espeja(a.finY!, a.y)), y: sy(a.finX!), r: (a.gol ? 22 : 16) * Math.max(1, k / 1.4), texto: `${apellido(a.remates[0]?.tirador ?? a.lanzador)}${a.gol ? " · gol" : ""}`, color: a.gol ? C.gol : C.remate }));
  return (
    <div className="min-w-0">
      <Dato texto={dato} />
      <div ref={ref} className="-mx-3 min-w-0 sm:mx-0">
        <Campo desde={66} etiqueta="Córners directos: de la esquina a donde cae el primer pase, todos puestos como si salieran desde la derecha">
          {ZONAS_DIBUJO.map((z) => (
            <polygon key={z.zona} points={puntos(z.poligono)} style={{ fill: C.directo, fillOpacity: 0.04 + 0.22 * ((porZona[z.zona] ?? 0) / max), stroke: C.directo, strokeOpacity: 0.35, strokeWidth: 1.5 }} />
          ))}
          {directos.map((a) => {
            const y0 = espeja(a.y, a.y);
            const y1 = espeja(a.finY!, a.y);
            const color = a.gol ? C.gol : a.rematado ? C.remate : C.nada;
            return (
              <g key={a.id}>
                <title>{`${a.minuto}′ · ${a.rival} · ${a.lanzador}${a.gol ? " · gol" : a.rematado ? " · rematado" : ""}`}</title>
                <line x1={sx(y0)} y1={sy(a.x)} x2={sx(y1)} y2={sy(a.finX!)} style={{ stroke: color, strokeOpacity: a.rematado ? 0.9 : 0.5 }} strokeWidth={a.gol ? 8 : a.rematado ? 6 : 3.5} strokeDasharray={a.rematado ? undefined : "12 9"} />
                {a.gol ? (
                  <circle cx={sx(y1)} cy={sy(a.finX!)} r={22} style={{ fill: C.gol, stroke: C.fondo, strokeWidth: 4 }} />
                ) : a.rematado ? (
                  <circle cx={sx(y1)} cy={sy(a.finX!)} r={16} style={{ fill: C.remate, stroke: C.fondo, strokeWidth: 3 }} />
                ) : (
                  <circle cx={sx(y1)} cy={sy(a.finX!)} r={12} style={{ fill: "none", stroke: C.nada, strokeWidth: 4 }} />
                )}
              </g>
            );
          })}
          {ZONAS_DIBUJO.map((z) =>
            (porZona[z.zona] ?? 0) > 0 ? (
              <g key={`n-${z.zona}`}>
                <circle cx={sx(z.centro[1])} cy={sy(z.centro[0])} r={13 * k} style={{ fill: C.fondo, stroke: C.directo, strokeWidth: 2.5 }} />
                <text x={sx(z.centro[1])} y={sy(z.centro[0])} textAnchor="middle" dominantBaseline="central" fontSize={14 * k} fontWeight={700} style={{ fill: C.tinta(0.9) }}>
                  {porZona[z.zona]}
                </text>
              </g>
            ) : null,
          )}
          <Hitos hitos={hitos} k={k} desde={66} />
        </Campo>
      </div>
      <Leyenda
        items={[
          { texto: "Gol", muestra: <Muestra color={C.gol} /> },
          { texto: "Rematado (con nombre si fue a puerta)", muestra: <Muestra color={C.remate} /> },
          { texto: "Sin remate (trazo discontinuo)", muestra: <Muestra color={C.nada} hueca /> },
          { texto: "Nº de córners en la zona", muestra: <Muestra color={C.directo} hueca /> },
        ]}
      />
    </div>
  );
}

export const nombreCaida = (z: string) => NOMBRE_CAIDA[z as ZonaCaida] ?? z;

/* ------------------------------------------------------------------ */
/*  Bloque 4: de dónde salen las faltas                                */
/* ------------------------------------------------------------------ */

const FORMA_TIPO = { faltaTiro: "triangulo", faltaCentro: "punto", faltaCorta: "cuadrado" } as const;
const COLOR_TIPO = { faltaTiro: C.tiro, faltaCentro: C.directo, faltaCorta: C.corto } as const;
/* 10/12/2026: la falta en corto que acaba en centro al área, en rosa (la que no, turquesa). */
const colorFalta = (a: AccionAbp) => (a.tipo === "faltaCorta" && a.salida === "centro" ? C.cortoCentro : COLOR_TIPO[a.tipo as keyof typeof COLOR_TIPO]);

function Marca({ x, y, forma, color, r, hueca }: { x: number; y: number; forma: "punto" | "cuadrado" | "triangulo"; color: string; r: number; hueca?: boolean }) {
  const estilo = hueca ? { fill: C.fondo, stroke: color, strokeWidth: 4 } : { fill: color, stroke: C.fondo, strokeWidth: 3 };
  if (forma === "cuadrado") return <rect x={x - r} y={y - r} width={r * 2} height={r * 2} style={estilo} />;
  if (forma === "triangulo") return <path d={`M ${x} ${y - r * 1.2} L ${x + r * 1.1} ${y + r * 0.8} L ${x - r * 1.1} ${y + r * 0.8} Z`} style={estilo} />;
  return <circle cx={x} cy={y} r={r} style={estilo} />;
}

export function MapaFaltas({ acciones, dato }: { acciones: AccionAbp[]; dato?: string }) {
  const [ref, k] = useEscala();
  const faltas = acciones.filter((a) => a.abp === "falta");
  const hitos = faltas
    .filter((a) => a.gol || a.aPuerta)
    .map((a) => ({ id: a.id, x: sx(a.y), y: sy(a.x), r: 22, texto: `${apellido(a.remates[0]?.tirador ?? a.lanzador)}${a.gol ? " · gol" : ""}`, color: a.gol ? C.gol : colorFalta(a) }));
  return (
    <div className="min-w-0">
      <Dato texto={dato} />
      <div ref={ref} className="-mx-3 min-w-0 sm:mx-0">
        <Campo desde={50} etiqueta="De dónde salen nuestras faltas en campo rival, por tipo">
          {faltas.map((a) => {
            const t = a.tipo as keyof typeof FORMA_TIPO;
            return (
              <g key={a.id}>
                <title>{`${a.minuto}′ · ${a.rival} · ${a.lanzador}${a.salida === "centro" ? " · en corto y centro al área" : a.salida === "sinCentro" ? " · en corto sin centro" : ""}${a.rematado ? " · rematada" : ""}`}</title>
                <Marca x={sx(a.y)} y={sy(a.x)} forma={FORMA_TIPO[t]} color={colorFalta(a)} r={a.rematado ? 22 : 16} hueca={!a.rematado} />
              </g>
            );
          })}
          <Hitos hitos={hitos} k={k} desde={50} />
        </Campo>
      </div>
      <Leyenda
        items={[
          { texto: "Tiro directo", muestra: <Muestra color={C.tiro} forma="triangulo" /> },
          { texto: "Centro al área", muestra: <Muestra color={C.directo} /> },
          ...(faltas.some((a) => a.salida != null)
            ? [
                { texto: "En corto y centro al área", muestra: <Muestra color={C.cortoCentro} forma="cuadrado" /> },
                { texto: "En corto sin centro", muestra: <Muestra color={C.corto} forma="cuadrado" /> },
              ]
            : [{ texto: "En corto", muestra: <Muestra color={C.corto} forma="cuadrado" /> }]),
          { texto: "Hueca: sin remate · con nombre: a puerta o gol", muestra: <Muestra color={C.tinta(0.6)} hueca /> },
        ]}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Bloque 5: mapa de remates                                          */
/* ------------------------------------------------------------------ */

export function MapaRemates({ remates, dato }: { remates: RemateAbp[]; dato?: string }) {
  const [ref, k] = useEscala();
  const orden = [...remates].sort((a, b) => Number(a.gol) - Number(b.gol) || b.xG - a.xG);
  const radio = (r: RemateAbp) => 14 + Math.sqrt(r.xG) * 64;
  const hitos = orden
    .map((r, i) => ({ r, i }))
    .filter(({ r }) => r.gol || r.aPuerta)
    .map(({ r, i }) => ({ id: `h${i}`, x: sx(espeja(r.y, r.saqueY)), y: sy(r.x), r: radio(r), texto: `${apellido(r.tirador)}${r.gol ? " · gol" : ""}`, color: r.gol ? C.gol : C.remate }));
  return (
    <div className="min-w-0">
      <Dato texto={dato} />
      <div ref={ref} className="-mx-3 min-w-0 sm:mx-0">
        <Campo desde={66} etiqueta="Remates de córner y falta, con el saque puesto en la derecha: tamaño según el xG">
          {orden.map((r, i) => {
            const y = espeja(r.y, r.saqueY);
            const color = r.gol ? C.gol : r.aPuerta ? C.remate : C.nada;
            return (
              <g key={`${r.partido}-${r.segundo}-${i}`}>
                <title>{`${r.tirador} · ${coma(r.xG, 2)} xG · ${r.gol ? "gol" : r.aPuerta ? "a puerta" : "fuera o bloqueado"}${r.segundaJugada ? " · segunda jugada" : ""}`}</title>
                <Marca x={sx(y)} y={sy(r.x)} forma={r.abp === "corner" ? "punto" : "cuadrado"} color={color} r={radio(r)} hueca={!r.gol && !r.aPuerta} />
              </g>
            );
          })}
          <Hitos hitos={hitos} k={k} desde={66} />
        </Campo>
      </div>
      <Leyenda
        items={[
          { texto: "Gol", muestra: <Muestra color={C.gol} /> },
          { texto: "A puerta (con nombre)", muestra: <Muestra color={C.remate} /> },
          { texto: "Fuera o bloqueado (hueco)", muestra: <Muestra color={C.nada} hueca /> },
          { texto: "Círculo: córner · cuadrado: falta", muestra: <Muestra color={C.tinta(0.6)} forma="cuadrado" /> },
          { texto: "Tamaño: xG", muestra: <span aria-hidden /> },
        ]}
      />
    </div>
  );
}

/** Barras horizontales sencillas (cabeza/pie, presión, jugadores entre medias). */
export function Reparto({ titulo, filas }: { titulo: string; filas: { etiqueta: string; n: number; detalle?: string }[] }) {
  const total = filas.reduce((s, f) => s + f.n, 0);
  if (!total) return null;
  return (
    <div className="min-w-0">
      <p className="text-[12px] font-semibold uppercase tracking-wide text-white/55">{titulo}</p>
      <ul className="mt-1.5 space-y-1.5">
        {filas.map((f) => (
          <li key={f.etiqueta} className="min-w-0">
            <div className="flex items-baseline justify-between gap-2 text-[13px]">
              <span className="text-white/75">{f.etiqueta}</span>
              <span className="tabular-nums text-white/85">
                {f.n} <span className="text-white/55">({pct(f.n / total)}){f.detalle ? ` · ${f.detalle}` : ""}</span>
              </span>
            </div>
            <div className="mt-0.5 h-2 rounded-sm" style={{ background: C.tinta(0.06) }}>
              <div className="h-2 rounded-sm" style={{ width: `${(f.n / total) * 100}%`, background: C.tinta(0.55) }} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** El mapa de calor de zonas: 5 zonas × córner / falta, xG por saque y nº de remates. */
export function CalorZonas({ celdas }: { celdas: CeldaCalor[] }) {
  const max = Math.max(0.0001, ...celdas.map((c) => c.xGPorSaque));
  const celda = (zona: string, abp: "corner" | "falta") => celdas.find((c) => c.zona === zona && c.abp === abp);
  const pinta = (c: CeldaCalor | undefined) => {
    if (!c || !c.remates) return <td className="px-2 py-2" />;
    const fuerza = Math.round(12 + 60 * (c.xGPorSaque / max));
    return (
      <td className="px-2 py-2 text-center" style={{ background: `color-mix(in srgb, ${C.remate} ${fuerza}%, transparent)` }}>
        <span className="block fuente-club text-[17px] font-semibold tabular-nums text-white/90">{coma(c.xGPorSaque * 100, 1)}</span>
        <span className="block text-[12px] text-white/70">
          {c.remates} {c.remates === 1 ? "remate" : "remates"}
        </span>
      </td>
    );
  };
  return (
    <div className="min-w-0 overflow-hidden rounded-xl border border-white/10">
      <table className="w-full table-fixed text-[13px]">
        <thead>
          <tr className="text-[12px] uppercase tracking-wide text-white/55">
            <th className="px-2 py-1.5 text-left font-semibold">Zona</th>
            <th className="px-2 py-1.5 font-semibold">Córner</th>
            <th className="px-2 py-1.5 font-semibold">Falta</th>
          </tr>
        </thead>
        <tbody>
          {ZONAS_REMATE.map((z) => (
            <tr key={z} className="border-t border-white/10">
              <th className="px-2 py-2 text-left font-medium text-white/80">{NOMBRE_ZONA_REMATE[z]}</th>
              {pinta(celda(z, "corner"))}
              {pinta(celda(z, "falta"))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="border-t border-white/10 px-2 py-1.5 text-[12px] text-white/55">Cifra grande: xG cada 100 saques de ese tipo (córner o falta) desde esa zona. Más color, más xG.</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Bloque 8: comparativa                                              */
/* ------------------------------------------------------------------ */

/*
| LETRA DE VERDAD EN CUALQUIER ANCHO (07/12/2026, repaso del analista): la
| dispersión, el estilo y la evolución miden su caja y dibujan con el viewBox
| en píxeles, así que 12-13 px de letra son 12-13 px en el portátil y en el
| móvil (antes escalaban con el ancho: 40 px en escritorio, 7 px a 390).
*/
const LETRA = 12.5;

function useAncho<T extends HTMLElement>() {
  const [el, setEl] = useState<T | null>(null);
  const [ancho, setAncho] = useState(0);
  useEffect(() => {
    if (!el) return;
    /* El observador avisa también al empezar: no hace falta medir a mano. */
    const ro = new ResizeObserver(([e]) => setAncho(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return [setEl, ancho] as const;
}

const marcasEje = (min: number, max: number, n = 4) => {
  const paso0 = (max - min || 1) / n;
  const mag = 10 ** Math.floor(Math.log10(paso0));
  const paso = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((p) => p >= paso0) ?? paso0;
  const out: number[] = [];
  for (let v = Math.ceil(min / paso) * paso; v <= max + 1e-9; v += paso) out.push(+v.toFixed(6));
  return out;
};

const mediana = (xs: number[]) => {
  const o = [...xs].sort((a, b) => a - b);
  if (!o.length) return 0;
  const k = Math.floor(o.length / 2);
  return o.length % 2 ? o[k] : (o[k - 1] + o[k]) / 2;
};

/** Nombre corto para los rótulos de los gráficos (el entero va en el `title`). */
const CORTO: Record<string, string> = {
  "Real Madrid II": "Castilla",
  "Atlético Madrileño": "At. Madrileño",
  "Athletic Club II": "Bilbao Ath.",
  "Deportivo de A Coruña II": "Fabril",
  "Villarreal II": "Villarreal B",
};
const corto = (equipo: string) => CORTO[equipo] ?? nombreEquipo(equipo);

type Caja = { x0: number; y0: number; x1: number; y1: number };
const choca = (a: Caja, b: Caja) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
const dentro = (a: Caja, l: Caja) => a.x0 >= l.x0 && a.x1 <= l.x1 && a.y0 >= l.y0 && a.y1 <= l.y1;

/** Ancho aproximado de un rótulo (letra de la casa, cifras incluidas). */
const anchoTexto = (t: string, fs: number) => t.length * fs * 0.56;

type Rotulo = { id: string; cx: number; cy: number; r: number; texto: string; escudo: boolean };
type Colocado = Rotulo & { x: number; y: number; w: number; h: number; guia: boolean };

/**
 * Coloca rótulos junto a su punto sin pisarse ni salirse: prueba derecha,
 * izquierda, arriba, abajo y las diagonales; si nada cabe, más lejos con línea
 * guía; y si aun así no, el que menos choca.
 */
function colocaRotulos(rotulos: Rotulo[], limite: Caja, obstaculos: Caja[], fs: number, lado: number): Colocado[] {
  const puestos: Caja[] = [...obstaculos];
  const salida: Colocado[] = [];
  for (const r of rotulos) {
    const w = (r.escudo ? lado + 4 : 0) + anchoTexto(r.texto, fs);
    const h = Math.max(fs + 2, r.escudo ? lado : 0);
    const candidatos: { x: number; y: number; guia: boolean }[] = [];
    for (const lejos of [0, 1, 2]) {
      const d = r.r + 4 + lejos * 22;
      const guia = lejos > 0;
      candidatos.push(
        { x: r.cx + d, y: r.cy - h / 2, guia },
        { x: r.cx - d - w, y: r.cy - h / 2, guia },
        { x: r.cx - w / 2, y: r.cy - d - h, guia },
        { x: r.cx - w / 2, y: r.cy + d, guia },
        { x: r.cx + d * 0.7, y: r.cy - d * 0.7 - h, guia },
        { x: r.cx + d * 0.7, y: r.cy + d * 0.7, guia },
        { x: r.cx - d * 0.7 - w, y: r.cy - d * 0.7 - h, guia },
        { x: r.cx - d * 0.7 - w, y: r.cy + d * 0.7, guia },
      );
    }
    const caja = (c: { x: number; y: number }): Caja => ({ x0: c.x - 2, y0: c.y - 1, x1: c.x + w + 2, y1: c.y + h + 1 });
    let elegido = candidatos.find((c) => dentro(caja(c), limite) && !puestos.some((p) => choca(caja(c), p)));
    if (!elegido) {
      const validos = candidatos.filter((c) => dentro(caja(c), limite));
      const lista = validos.length ? validos : candidatos;
      elegido = lista.reduce((m, c) => (puestos.filter((p) => choca(caja(c), p)).length < puestos.filter((p) => choca(caja(m), p)).length ? c : m), lista[0]);
      elegido = { ...elegido, guia: true };
    }
    puestos.push(caja(elegido));
    salida.push({ ...r, x: elegido.x, y: elegido.y, w, h, guia: elegido.guia });
  }
  return salida;
}

/** Rótulo colocado: escudo (si se ve) y nombre, con su línea guía si va lejos. */
function RotuloSvg({ c, color, peso, fs, lado, escudo, nombre }: { c: Colocado; color: string; peso: number; fs: number; lado: number; escudo: string | null; nombre: string }) {
  const cy = c.y + c.h / 2;
  const gx = Math.max(c.x, Math.min(c.x + c.w, c.cx));
  return (
    <g>
      {c.guia && <line x1={c.cx} y1={c.cy} x2={gx} y2={cy} style={{ stroke: color }} strokeWidth={1} strokeOpacity={0.7} />}
      <EtiquetaEquipoSvg x={c.x} y={cy} nombre={c.texto} escudo={c.escudo ? escudo : null} anchor="start" fontSize={fs} fontWeight={peso} color={color} lado={lado} />
      <title>{nombre}</title>
    </g>
  );
}

/** Volumen (saques por partido) × calidad (xG por saque): 40 en gris, filiales en azul, Castilla en oro. */
export function DispersionVolumenCalidad({ equipos, soloFiliales }: { equipos: ResumenEquipo[]; soloFiliales: boolean }) {
  const [ref, W] = useAncho<HTMLDivElement>();
  const [modo] = useModoEquipo();
  const escudoDe = useEscudoDe();
  const ps = equipos.filter((e) => e.partidos > 0 && e.todos.n > 0).map((e) => ({ e, x: e.todos.n / e.partidos, y: e.todos.xGPorSaque * 100 }));
  if (ps.length < 3) return null;
  const estrecho = W < 480;
  const H = estrecho ? 320 : 380;
  const fs = LETRA;
  const lado = 16;
  const m = { i: 52, d: 10, a: 12, b: 46 };
  const xs = ps.map((p) => p.x);
  const ys = ps.map((p) => p.y);
  const x0 = Math.min(...xs) * 0.92;
  const x1 = Math.max(...xs) * 1.05;
  const y1 = Math.max(...ys) * 1.12 || 0.01;
  const px = (v: number) => m.i + ((v - x0) / (x1 - x0 || 1)) * (W - m.i - m.d);
  const py = (v: number) => H - m.b - (v / y1) * (H - m.a - m.b);
  const mx = mediana(xs);
  const my = mediana(ys);
  const orden = [...ps].sort((a, b) => Number(a.e.nuestro) * 2 + Number(a.e.filial) - (Number(b.e.nuestro) * 2 + Number(b.e.filial)));
  const conEscudo = (equipo: string) => modo !== "nombre" && Boolean(escudoDe(nombreEquipo(equipo)));
  const textoDe = (equipo: string) => (modo === "escudo" && conEscudo(equipo) ? "" : corto(equipo));
  const protas = ps.filter((p) => p.e.nuestro || p.e.filial).sort((a, b) => Number(b.e.nuestro) - Number(a.e.nuestro));
  const radio = (e: ResumenEquipo) => (e.nuestro ? 9 : e.filial ? 7 : 5);
  const obstaculos: Caja[] = protas.map(({ e, x, y }) => ({ x0: px(x) - radio(e), y0: py(y) - radio(e), x1: px(x) + radio(e), y1: py(y) + radio(e) }));
  const colocados = W
    ? colocaRotulos(
        protas.map(({ e, x, y }) => ({ id: e.teamId, cx: px(x), cy: py(y), r: radio(e), texto: textoDe(e.equipo), escudo: conEscudo(e.equipo) })),
        { x0: m.i + 2, y0: m.a, x1: W - m.d, y1: H - m.b - 2 },
        obstaculos,
        fs,
        lado,
      )
    : [];
  return (
    <div ref={ref} className="min-w-0">
      {W > 0 && (
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block max-w-full" role="img" aria-label="Córners y faltas por partido frente a xG por saque, los 40 equipos">
          {marcasEje(x0, x1, estrecho ? 3 : 5).map((v) => (
            <g key={`x${v}`}>
              <line x1={px(v)} x2={px(v)} y1={m.a} y2={H - m.b} style={{ stroke: C.tinta(0.07) }} />
              <text x={px(v)} y={H - m.b + 16} textAnchor="middle" fontSize={fs} style={{ fill: C.tinta(0.6) }}>
                {coma(v, 0)}
              </text>
            </g>
          ))}
          {marcasEje(0, y1, 4).map((v) => (
            <g key={`y${v}`}>
              <line x1={m.i} x2={W - m.d} y1={py(v)} y2={py(v)} style={{ stroke: C.tinta(0.07) }} />
              <text x={m.i - 6} y={py(v)} textAnchor="end" dominantBaseline="middle" fontSize={fs} style={{ fill: C.tinta(0.6) }}>
                {coma(v, 1)}
              </text>
            </g>
          ))}
          <line x1={px(mx)} x2={px(mx)} y1={m.a} y2={H - m.b} style={{ stroke: C.tinta(0.4) }} strokeDasharray="5 4" strokeWidth={1.5} />
          <line x1={m.i} x2={W - m.d} y1={py(my)} y2={py(my)} style={{ stroke: C.tinta(0.4) }} strokeDasharray="5 4" strokeWidth={1.5} />
          <text x={(m.i + W - m.d) / 2} y={H - 6} textAnchor="middle" fontSize={fs} style={{ fill: C.tinta(0.7) }}>
            Córners y faltas por partido →
          </text>
          {orden.map(({ e, x, y }) => {
            const cx = px(x);
            const cy = py(y);
            if (e.nuestro) return <circle key={e.teamId} cx={cx} cy={cy} r={9} style={{ fill: C.oro, stroke: C.fondo, strokeWidth: 2 }} />;
            if (e.filial) return <rect key={e.teamId} x={cx - 6} y={cy - 6} width={12} height={12} transform={`rotate(45 ${cx} ${cy})`} style={{ fill: C.filial, stroke: C.fondo, strokeWidth: 1.5 }} />;
            return (
              <g key={e.teamId} style={{ opacity: soloFiliales ? 0.45 : 1 }}>
                <title>{e.equipo}</title>
                <circle cx={cx} cy={cy} r={estrecho ? 4 : 5} style={{ fill: C.resto }} />
              </g>
            );
          })}
          {colocados.map((c) => {
            const e = protas.find((p) => p.e.teamId === c.id)!.e;
            return <RotuloSvg key={c.id} c={c} color={e.nuestro ? C.oroTexto : C.filial} peso={e.nuestro ? 700 : 600} fs={fs} lado={lado} escudo={escudoDe(nombreEquipo(e.equipo))} nombre={nombreEquipo(e.equipo)} />;
          })}
        </svg>
      )}
      <p className="mt-1 text-[12px] text-white/55">Eje vertical: xG cada 100 saques ↑ (más arriba, más peligro por cada saque).</p>
    </div>
  );
}

/**
 * Barras 100 % del estilo de córner (corto / directo) de cada equipo, de más a
 * menos en corto. Los rótulos de las filiales van debajo, en filas, sin
 * pisarse, cada uno con su guía hasta su barra.
 */
export function EstiloEquipos({ equipos, soloFiliales }: { equipos: ResumenEquipo[]; soloFiliales: boolean }) {
  const [ref, W] = useAncho<HTMLDivElement>();
  const [modo] = useModoEquipo();
  const escudoDe = useEscudoDe();
  const lista = equipos.filter((e) => e.corners.n > 0 && (!soloFiliales || e.filial)).sort((a, b) => b.pctCorto - a.pctCorto);
  if (lista.length < 2) return null;
  const fs = LETRA;
  const lado = 15;
  const top = 6;
  const altoBarras = W < 480 ? 130 : 170;
  const base = top + altoBarras;
  const ancho = W ? (W - 4) / lista.length : 0;
  /* Rótulos debajo: por filas, el primero que quepa sin tocar al anterior. */
  const filas: number[] = [];
  const rotulos = lista
    .map((e, i) => ({ e, cx: 2 + i * ancho + ancho / 2 }))
    .filter(({ e }) => e.filial || e.nuestro)
    .map(({ e, cx }) => {
      const conEscudo = modo !== "nombre" && Boolean(escudoDe(nombreEquipo(e.equipo)));
      const texto = `${modo === "escudo" && conEscudo ? "" : `${corto(e.equipo)} `}${pct(e.pctCorto)}`;
      const w = (conEscudo ? lado + 4 : 0) + anchoTexto(texto, fs);
      const x = Math.max(0, Math.min(W - w, cx - w / 2));
      let fila = filas.findIndex((fin) => x > fin + 8);
      if (fila < 0) {
        filas.push(0);
        fila = filas.length - 1;
      }
      filas[fila] = x + w;
      return { e, cx, x, w, fila, texto, conEscudo };
    });
  const altoFila = Math.max(fs, lado) + 8;
  const H = base + 14 + filas.length * altoFila + 22;
  return (
    <div ref={ref} className="min-w-0">
      {W > 0 && (
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block max-w-full" role="img" aria-label="Qué parte de los córners saca en corto cada equipo">
          {lista.map((e, i) => {
            const x = 2 + i * ancho;
            const hc = altoBarras * e.pctCorto;
            /* 10/12/2026: el corto, en dos: abajo sin centro (turquesa), encima con centro al área (rosa). */
            const hcc = e.pctCortoCentro != null && e.corners.n ? altoBarras * (e.cortoCentro.n / e.corners.n) : 0;
            const viva = e.filial || e.nuestro;
            return (
              <g key={e.teamId}>
                <title>{`${nombreEquipo(e.equipo)}: ${pct(e.pctCorto)} en corto (${e.corto.n} de ${e.corners.n})${e.pctCortoCentro != null ? `; ${e.cortoCentro.n} acaban en centro al área y ${e.cortoSinCentro.n} sin centro` : ""}`}</title>
                <rect x={x + 0.5} y={top} width={Math.max(1, ancho - 1)} height={altoBarras - hc} style={{ fill: viva ? C.directo : C.tinta(0.12) }} />
                <rect x={x + 0.5} y={base - hc} width={Math.max(1, ancho - 1)} height={hc} style={{ fill: viva ? C.corto : C.resto }} />
                {hcc > 0 && <rect x={x + 0.5} y={base - hc} width={Math.max(1, ancho - 1)} height={hcc} style={{ fill: viva ? C.cortoCentro : C.tinta(0.3) }} />}
                {e.nuestro && <rect x={x - 1} y={top - 1} width={ancho + 2} height={altoBarras + 2} style={{ fill: "none", stroke: C.oro, strokeWidth: 3 }} />}
              </g>
            );
          })}
          {rotulos.map((r) => {
            const y = base + 14 + r.fila * altoFila + altoFila / 2;
            const color = r.e.nuestro ? C.oroTexto : C.filial;
            return (
              <g key={r.e.teamId}>
                <line x1={r.cx} x2={r.cx} y1={base + 1} y2={y - altoFila / 2 + 2} style={{ stroke: color }} strokeWidth={1} />
                <EtiquetaEquipoSvg x={r.x} y={y} nombre={r.texto} escudo={r.conEscudo ? escudoDe(nombreEquipo(r.e.equipo)) : null} anchor="start" fontSize={fs} fontWeight={r.e.nuestro ? 700 : 600} color={color} lado={lado} />
              </g>
            );
          })}
          <text x={2} y={H - 6} fontSize={fs} style={{ fill: C.tinta(0.6) }}>
            ← Más en corto
          </text>
          <text x={W - 2} y={H - 6} textAnchor="end" fontSize={fs} style={{ fill: C.tinta(0.6) }}>
            Más directo →
          </text>
        </svg>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  La transición del rival que recibe cada equipo (10/12/2026)        */
/* ------------------------------------------------------------------ */

export const ORIGEN_CONTRA: { origen: OrigenContra; nombre: string; corto: string; color: string }[] = [
  { origen: "portero", nombre: "La atrapa o la para su portero", corto: "portero", color: C.trPortero },
  { origen: "despeje", nombre: "La despeja y gana el rechace", corto: "despeje", color: C.trDespeje },
  { origen: "robo", nombre: "Nos la roba después (pase perdido, entrada, intercepción)", corto: "robo", color: C.trRobo },
];

/**
 * Una columna por equipo: transiciones del rival que llegan a su campo cada
 * 100 saques, apiladas por cómo gana el balón el rival (portero abajo,
 * despeje, robo arriba), de más a menos, con la mediana de los que se ven.
 * Rótulo para el equipo del informe y las filiales; el resto, en el `title`.
 */
export function TransicionesEquipos({ equipos, soloFiliales }: { equipos: ResumenEquipo[]; soloFiliales: boolean }) {
  const [ref, W] = useAncho<HTMLDivElement>();
  const [modo] = useModoEquipo();
  const escudoDe = useEscudoDe();
  const lista = equipos
    .filter((e) => e.contras && e.contras.medidos >= 10 && (!soloFiliales || e.filial || e.nuestro))
    .sort((a, b) => (b.contras!.por100 ?? 0) - (a.contras!.por100 ?? 0));
  if (lista.length < 2) return null;
  const fs = LETRA;
  const lado = 15;
  const top = 18;
  const izq = 26;
  const altoBarras = W < 480 ? 140 : 180;
  const base = top + altoBarras;
  const tope = Math.max(...lista.map((e) => e.contras!.por100 ?? 0));
  const marcas = marcasEje(0, tope, 3);
  const max = Math.max(tope, marcas[marcas.length - 1] ?? tope) || 1;
  const columna = W ? (W - izq - 2) / lista.length : 0;
  /* Con pocas columnas (las 5 filiales), barras de 64 px como mucho, centradas en su hueco. */
  const ancho = Math.min(columna, 64);
  const hueco = ancho > 8 ? 2 : 1;
  const med = mediana(lista.map((e) => e.contras!.por100 ?? 0));
  const yDe = (v: number) => base - (v / max) * altoBarras;
  const filas: number[] = [];
  const rotulos = lista
    .map((e, i) => ({ e, cx: izq + i * columna + columna / 2 }))
    .filter(({ e }) => e.filial || e.nuestro || lista.length <= 8)
    .map(({ e, cx }) => {
      const conEscudo = modo !== "nombre" && Boolean(escudoDe(nombreEquipo(e.equipo)));
      const texto = `${modo === "escudo" && conEscudo ? "" : `${corto(e.equipo)} `}${coma(e.contras!.por100 ?? 0, 1)}`;
      const w = (conEscudo ? lado + 4 : 0) + anchoTexto(texto, fs);
      const x = Math.max(0, Math.min(W - w, cx - w / 2));
      let fila = filas.findIndex((fin) => x > fin + 8);
      if (fila < 0) {
        filas.push(0);
        fila = filas.length - 1;
      }
      filas[fila] = x + w;
      return { e, cx, x, w, fila, texto, conEscudo };
    });
  const altoFila = Math.max(fs, lado) + 8;
  const H = base + 14 + filas.length * altoFila + 22;
  return (
    <div ref={ref} className="min-w-0">
      {W > 0 && (
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block max-w-full" role="img" aria-label="Transiciones del rival cada 100 saques, por equipo y por cómo gana el balón el rival">
          {marcas.map((m) => (
            <g key={m}>
              <line x1={izq} x2={W - 2} y1={yDe(m)} y2={yDe(m)} style={{ stroke: C.tinta(m === 0 ? 0.35 : 0.1) }} strokeWidth={1} />
              <text x={izq - 5} y={yDe(m) + 4} textAnchor="end" fontSize={fs - 1} style={{ fill: C.tinta(0.55) }}>
                {coma(m, 0)}
              </text>
            </g>
          ))}
          {lista.map((e, i) => {
            const c = e.contras!;
            const x = izq + i * columna + (columna - ancho) / 2;
            let y = base;
            const viva = e.filial || e.nuestro;
            return (
              <g key={e.teamId} opacity={viva || soloFiliales ? 1 : 0.55}>
                <title>{`${nombreEquipo(e.equipo)}: ${coma(c.por100 ?? 0, 1)} transiciones del rival cada 100 saques (${c.contras} de ${c.medidos}): ${ORIGEN_CONTRA.map((o) => `${c.porOrigen[o.origen]} ${o.corto}`).join(", ")}; ${c.area} llegan al área y ${c.remate} acaban en remate${c.gol ? `, ${c.gol} en gol` : ""}`}</title>
                {ORIGEN_CONTRA.map((o) => {
                  const v = c.medidos ? (c.porOrigen[o.origen] / c.medidos) * 100 : 0;
                  const h = (v / max) * altoBarras;
                  if (h <= 0) return null;
                  y -= h;
                  return <rect key={o.origen} x={x + hueco / 2} y={y + 1} width={Math.max(1, ancho - hueco)} height={Math.max(0.5, h - 1)} style={{ fill: o.color }} />;
                })}
                {e.nuestro && <rect x={x - 1} y={yDe(c.por100 ?? 0) - 2} width={ancho + 1} height={base - yDe(c.por100 ?? 0) + 3} style={{ fill: "none", stroke: C.oro, strokeWidth: 3 }} />}
              </g>
            );
          })}
          <line x1={izq} x2={W - 2} y1={yDe(med)} y2={yDe(med)} style={{ stroke: C.tinta(0.7) }} strokeWidth={1.5} strokeDasharray="5 4" />
          <text x={W - 2} y={yDe(med) - 5} textAnchor="end" fontSize={fs - 1} style={{ fill: C.tinta(0.75) }}>
            {`Mediana ${soloFiliales ? "de las filiales" : "de la categoría"}, ${coma(med, 1)}`}
          </text>
          {rotulos.map((r) => {
            const y = base + 14 + r.fila * altoFila + altoFila / 2;
            const color = r.e.nuestro ? C.oroTexto : r.e.filial ? C.filial : C.tinta(0.75);
            return (
              <g key={r.e.teamId}>
                <line x1={r.cx} x2={r.cx} y1={base + 1} y2={y - altoFila / 2 + 2} style={{ stroke: color }} strokeWidth={1} />
                <EtiquetaEquipoSvg x={r.x} y={y} nombre={r.texto} escudo={r.conEscudo ? escudoDe(nombreEquipo(r.e.equipo)) : null} anchor="start" fontSize={fs} fontWeight={r.e.nuestro ? 700 : 600} color={color} lado={lado} />
              </g>
            );
          })}
          <text x={izq} y={H - 6} fontSize={fs} style={{ fill: C.tinta(0.6) }}>
            ← Más transiciones en contra
          </text>
          <text x={W - 2} y={H - 6} textAnchor="end" fontSize={fs} style={{ fill: C.tinta(0.6) }}>
            Menos →
          </text>
        </svg>
      )}
      <Leyenda items={ORIGEN_CONTRA.map((o) => ({ texto: o.nombre, muestra: <Muestra color={o.color} forma="cuadrado" /> }))} />
    </div>
  );
}

/** Barra apilada de una fila (por tipo de saque): cada 100 saques, por cómo gana el balón el rival. */
export function BarraContras({ porOrigen, medidos, max }: { porOrigen: Record<OrigenContra, number>; medidos: number; max: number }) {
  return (
    <div className="mt-0.5 flex h-2.5 overflow-hidden rounded-sm" style={{ background: C.tinta(0.06) }}>
      {ORIGEN_CONTRA.map((o) => {
        const v = medidos ? (porOrigen[o.origen] / medidos) * 100 : 0;
        return v > 0 ? <div key={o.origen} className="h-2.5 border-r-2 last:border-r-0" style={{ width: `${(v / (max || 1)) * 100}%`, background: o.color, borderColor: C.fondo }} title={`${porOrigen[o.origen]} ${o.corto}`} /> : null;
      })}
    </div>
  );
}

/** Bullet: el Castilla sobre la franja p10-p90 de la categoría, con la mediana y las filiales. */
export function BulletPercentiles({ filas, sinCastilla = false }: { filas: { m: MetricaComp; pos: Posicion; filiales: { equipo: string; valor: number }[]; todos: number[] }[]; sinCastilla?: boolean }) {
  return (
    <ul className="space-y-4">
      {filas.map(({ m, pos, filiales, todos }) => {
        if (pos.valor == null || !todos.length) return null;
        const min = Math.min(...todos, pos.valor);
        const max = Math.max(...todos, pos.valor);
        const at = (v: number) => `${((v - min) / (max - min || 1)) * 100}%`;
        /* Lo que es estilo (cuánto en corto, cuántos saques) no lleva puesto ni percentil. */
        const juicio = pos.muestraCorta
          ? "muestra corta"
          : m.mejorAlto === null
            ? ""
            : [
                pos.categoria?.p != null ? `percentil ${pos.categoria.p} de la categoría` : "",
                pos.filiales ? `${pos.filiales.puesto}.º de ${pos.filiales.de} filiales` : "",
                pos.tendencia ? `tendencia: pocos casos (${pos.aciertos} casos)` : "",
              ]
                .filter(Boolean)
                .join(" · ");
        return (
          <li key={m.clave} className="min-w-0">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-[13px]">
              <span className="text-white/80">
                {m.nombre}
                {m.mejorAlto === false ? <span className="text-white/50"> (menos es mejor)</span> : m.mejorAlto === null ? <span className="text-white/50"> (estilo)</span> : null}
              </span>
              <span className="tabular-nums">
                {!sinCastilla && <b style={{ color: C.oroTexto }}>{formatoMetrica(m, pos.valor)}</b>}
                {!sinCastilla && juicio ? <span className="text-white/60"> · {juicio}</span> : null}
              </span>
            </div>
            <div className="relative mt-1.5 h-5">
              <div className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2" style={{ background: C.tinta(0.08) }} />
              {pos.categoria && (
                <div className="absolute top-1/2 h-3 -translate-y-1/2 rounded-sm" style={{ left: at(pos.categoria.p10), width: `calc(${at(pos.categoria.p90)} - ${at(pos.categoria.p10)})`, background: C.tinta(0.16) }} />
              )}
              {pos.categoria && <div className="absolute top-0 h-5 w-[2px]" style={{ left: at(pos.categoria.mediana), background: C.tinta(0.6) }} title={`Mediana de la categoría: ${formatoMetrica(m, pos.categoria.mediana)}`} />}
              {filiales.map((f) => (
                <div key={f.equipo} className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rotate-45" style={{ left: at(f.valor), background: C.filial }} title={`${nombreEquipo(f.equipo)}: ${formatoMetrica(m, f.valor)}`} />
              ))}
              {!sinCastilla && <div className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: at(pos.valor), background: C.oro, boxShadow: `0 0 0 2px ${C.fondo}` }} />}
            </div>
            <div className="mt-0.5 flex justify-between text-[12px] tabular-nums text-white/50">
              <span>{formatoMetrica(m, min)}</span>
              {pos.categoria && <span>mediana {formatoMetrica(m, pos.categoria.mediana)}</span>}
              <span>{formatoMetrica(m, max)}</span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/* ------------------------------------------------------------------ */
/*  Bloque 9: evolución                                                */
/* ------------------------------------------------------------------ */

export function EvolucionJornadas({ puntos, nombre = "Castilla" }: { puntos: PuntoEvolucion[]; nombre?: string }) {
  const [ref, W] = useAncho<HTMLDivElement>();
  if (puntos.length < 2) return null;
  /* Más alto (07/12/2026): en el PDF la evolución ocupa su hoja. */
  const H = W < 480 ? 260 : 340;
  const fs = LETRA;
  const m = { i: 48, d: 8, a: 10, b: 26 };
  /* En «xG cada 100 saques» (1,2), que se lee; el dato va por saque. */
  const max = Math.max(0.005, ...puntos.map((p) => Math.max(p.xGPorSaque, p.movil ?? 0, p.bandaMax ?? 0))) * 1.1;
  const paso = W ? (W - m.i - m.d) / puntos.length : 0;
  const px = (i: number) => m.i + paso * (i + 0.5);
  const py = (v: number) => H - m.b - (v / max) * (H - m.a - m.b);
  const banda = puntos.map((p, i) => ({ i, p })).filter(({ p }) => p.bandaMin != null && p.bandaMax != null);
  const linea = puntos.map((p, i) => ({ i, v: p.movil })).filter((q): q is { i: number; v: number } => q.v != null);
  /* Una etiqueta de jornada cada tantas como quepan (≈30 px cada una). */
  const cada = Math.max(1, Math.ceil(30 / Math.max(1, paso)));
  return (
    <div ref={ref} className="min-w-0">
      {W > 0 && (
        <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block max-w-full" role="img" aria-label="xG por saque en cada partido y la media de los cinco últimos">
          {marcasEje(0, max, 3).map((v) => (
            <g key={v}>
              <line x1={m.i} x2={W - m.d} y1={py(v)} y2={py(v)} style={{ stroke: C.tinta(0.07) }} />
              <text x={m.i - 6} y={py(v)} textAnchor="end" dominantBaseline="middle" fontSize={fs} style={{ fill: C.tinta(0.6) }}>
                {coma(v * 100, 1)}
              </text>
            </g>
          ))}
          {banda.length >= 2 && (
            <path
              d={`M ${banda.map(({ i, p }) => `${px(i)} ${py(p.bandaMax!)}`).join(" L ")} L ${[...banda].reverse().map(({ i, p }) => `${px(i)} ${py(p.bandaMin!)}`).join(" L ")} Z`}
              style={{ fill: C.filial, fillOpacity: 0.16 }}
            />
          )}
          {puntos.map((p, i) => (
            <g key={`${p.jornada}-${i}`}>
              <title>{`J${p.jornada} · ${p.rival}: ${coma(p.xGPorSaque * 100, 1)} xG cada 100 saques (${p.n} saques)`}</title>
              <rect x={px(i) - paso * 0.3} y={py(p.xGPorSaque)} width={paso * 0.6} height={Math.max(0, H - m.b - py(p.xGPorSaque))} style={{ fill: C.tinta(0.22) }} />
              {i % cada === 0 && (
                <text x={px(i)} y={H - m.b + 16} textAnchor="middle" fontSize={fs} style={{ fill: C.tinta(0.6) }}>
                  {`J${p.jornada}`}
                </text>
              )}
            </g>
          ))}
          {linea.length >= 2 && <path d={`M ${linea.map(({ i, v }) => `${px(i)} ${py(v)}`).join(" L ")}`} style={{ fill: "none", stroke: C.oro }} strokeWidth={2.5} />}
          {linea.map(({ i, v }) => (
            <circle key={i} cx={px(i)} cy={py(v)} r={3.5} style={{ fill: C.oro }} />
          ))}
        </svg>
      )}
      <Leyenda
        items={[
          { texto: "xG cada 100 saques en el partido", muestra: <Muestra color={C.tinta(0.3)} forma="cuadrado" /> },
          { texto: `${nombre}, media de los 5 últimos`, muestra: <Muestra color={C.oro} forma="linea" /> },
          { texto: "Banda: las otras filiales (mínimo y máximo de su media de 5)", muestra: <Muestra color={C.filial} forma="cuadrado" /> },
        ]}
      />
    </div>
  );
}

export { ZONAS_REMATE, NOMBRE_ZONA_REMATE };
