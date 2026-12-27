"use client";

/*
| LA CATEGORÍA, EQUIPO A EQUIPO, EN EL BALÓN PARADO (10/12/2026)
|
| En la pestaña «Categoría · Opta» de ABP a favor y ABP en contra. El analista:
| «más visualizaciones del ABP en contra: goles, remates, uno que combine
| ambos, xG en contra o uno que combine todo; con botón con/sin penaltis;
| muchas y que se puedan plegar o desplegar; estilo top muy moderno pero que
| también se pueda ver de manera más clásica según quiera cada usuario».
|
| Once visualizaciones plegables (las dos primeras abiertas), todas con los
| mismos mandos: su grupo o la categoría, total o por partido y con o sin
| penaltis (el botón va en cada una y es el mismo para todas). El estilo
| «Moderno · Clásico» es la preferencia de la web (EstiloGrafico).
|
| El dato: lib/abp-equipos-opta.ts (opta:remates + opta:partidos). En la
| pantalla de ABP en contra, todo es lo que conceden; en la de a favor, lo que
| hacen. Pinchar un equipo lo elige para «Cara a cara» y lo resalta.
*/

import { useMemo, useRef, useState, type ReactNode } from "react";
import { ChevronDown, ChevronsDownUp, ChevronsUpDown } from "lucide-react";

import { COLOR_TIPO_ABP, CSS_TIPOS_ABP } from "@/components/data/AbpDefensivoEquipos";
import { BotonImagen } from "@/components/data/visual/BotonImagen";
import { CampoOpta, SOBRE_CESPED } from "@/components/campo/CampoOpta";
import { admiteRemate, textoFiltros, tiposDe, useFiltrosAbp } from "@/components/abp/FiltrosAbpOpta";
import { useEnlaceClipOpta } from "@/hooks/useCortesOpta";
import { useAncho } from "@/components/scout-liga/comun";
import { EtiquetaEquipo, EtiquetaEquipoSvg, SelectorModoEquipo } from "@/components/data/visual/EtiquetaEquipo";
import { SelectorEstilo, useEstiloGrafico, type EstiloGrafico } from "@/components/data/visual/EstiloGrafico";
import { Segmented } from "@/components/abp/ui";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { useProximoRival } from "@/hooks/useAbpLigas";
import { aObjetos, CASTILLA_OPTA, DOCS_OPTA, type TablaOpta } from "@/lib/opta";
import { casaEquipo, CUERPO, pistaDe, rematesDe, type Remate } from "@/lib/opta-eventos";
import {
  filasAbpEquipos,
  medianaEq,
  metricaEq,
  METRICAS_EQ,
  percentilEq,
  TIPOS_ABP_EQ,
  valorEq,
  type ClaveEq,
  type Cuenta,
  type FilaEq,
  type LadoEq,
  type TipoAbpEq,
} from "@/lib/abp-equipos-opta";

const NOMBRE_CASTILLA = "Real Madrid Castilla";
const nombreDe = (id: string, n: string) => (id === CASTILLA_OPTA ? NOMBRE_CASTILLA : n);

const ORO = "#C8A96B";
const AZUL = "#4F8FE8";
const MEJOR = "var(--rmcf-dif-mejor)";
const PEOR = "var(--rmcf-dif-peor)";
const MEDIO = "var(--rmcf-rate-mid)";
const tinta = (a: number) => `rgb(var(--rmcf-ink-rgb) / ${a})`;

const coma = (v: number, d = 1) => v.toFixed(d).replace(".", ",").replace(/^-/, "−");

type Escala = "total" | "pp";

/** Lo que comparten todas las visualizaciones. */
type Ctx = {
  lado: LadoEq;
  filas: FilaEq[];
  /** Las mismas filas del otro lado (en contra si la pantalla es a favor, y al revés), con los mismos filtros. */
  otras: FilaEq[];
  escala: Escala;
  estilo: EstiloGrafico;
  proximo: string | null;
  elegido: string | null;
  elige: (teamId: string) => void;
  tipos: TipoAbpEq[];
};

const colorPercentil = (p: number) => (p >= 60 ? MEJOR : p > 40 ? MEDIO : PEOR);

const marcaDe = (ctx: Ctx, f: FilaEq) => (f.teamId === CASTILLA_OPTA ? "nosotros" : f.teamId === ctx.proximo ? "proximo" : f.teamId === ctx.elegido ? "elegido" : "");

const colorMarca = (m: string) => (m === "nosotros" ? ORO : m === "proximo" ? AZUL : m === "elegido" ? tinta(0.95) : tinta(0.75));

const verbo = (lado: LadoEq) => (lado === "favor" ? "a favor" : "en contra");

const valor = (ctx: Ctx, c: Cuenta, partidos: number, clave: ClaveEq) => valorEq(c, partidos, clave, ctx.escala === "pp") ?? 0;

const fmt = (ctx: Ctx, clave: ClaveEq, v: number) => {
  const m = metricaEq(clave);
  if (m.pct) return `${coma(v, 1)} %`;
  if (clave === "golesXG") return `${v > 0 ? "+" : ""}${coma(v, 1)}`;
  if ((clave === "goles" || clave === "remates" || clave === "aPuerta" || clave === "cabeza") && ctx.escala === "total") return String(Math.round(v));
  return coma(v, m.decimales);
};

/** Orden «de mejor a peor»: a favor, de más a menos; en contra, de menos a más. */
/** Marcas de eje en números redondos (1, 2, 2,5 o 5 por potencia de 10), de 0 al primer múltiplo que cubre `max`. */
function marcasRedondas(max: number, n = 4, enteras = false) {
  const bruto = Math.max(max, 1e-9) / n;
  const pot = 10 ** Math.floor(Math.log10(bruto));
  let paso = [1, 2, 2.5, 5, 10].map((k) => k * pot).find((p) => p >= bruto) ?? 10 * pot;
  if (enteras) paso = Math.max(1, Math.ceil(paso));
  const tope = Math.ceil(max / paso - 1e-9) * paso;
  const out: number[] = [];
  for (let v = 0; v <= tope + paso / 2; v += paso) out.push(Number(v.toFixed(6)));
  return out;
}

const marcaTexto = (v: number) => (Number.isInteger(v) ? String(v) : coma(v, Math.abs(v) < 1 ? 2 : 1).replace(/0$/, ""));

const esConteo = (ctx: Ctx, k: ClaveEq) => ctx.escala === "total" && (k === "goles" || k === "remates" || k === "aPuerta" || k === "cabeza");

const ordena = (ctx: Ctx, v: (f: FilaEq) => number) => [...ctx.filas].sort((a, b) => (ctx.lado === "favor" ? v(b) - v(a) : v(a) - v(b)) || a.equipo.localeCompare(b.equipo, "es"));

/* ------------------------------------------------------------------ */
/*  Piezas                                                             */
/* ------------------------------------------------------------------ */

function Seccion({
  numero,
  titulo,
  detalle,
  abierta,
  onToggle,
  estilo,
  pie,
  lado,
  chip,
  children,
}: {
  numero: number;
  titulo: string;
  detalle: string;
  abierta: boolean;
  onToggle: () => void;
  estilo: EstiloGrafico;
  /** Los filtros en una línea: salen debajo y en la imagen descargada. */
  pie: string;
  lado: LadoEq;
  /** El puesto del Castilla, a la vista aunque esté plegado (11/12/2026). Plegado ocupa media fila del mosaico; abierto, la fila entera. */
  chip?: ReactNode;
  children: ReactNode;
}) {
  const moderno = estilo === "moderno";
  const ref = useRef<HTMLElement>(null);
  return (
    <section
      ref={ref}
      className={`min-w-0 overflow-hidden rounded-2xl border transition-shadow ${abierta ? "xl:col-span-2" : ""} ${moderno ? "border-white/10 bg-gradient-to-br from-white/[0.06] to-white/[0.015] shadow-[0_10px_30px_-18px_rgba(0,0,0,0.6)]" : "border-white/10 bg-white/[0.02]"}`}
    >
      <div className="flex min-w-0 items-center gap-2 px-3.5 py-3 sm:gap-3 sm:px-5">
        <button type="button" onClick={onToggle} aria-expanded={abierta} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <span
            className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-[12px] font-bold tabular-nums ${moderno ? "text-black" : "border border-white/20 text-white/70"}`}
            style={moderno ? { background: `linear-gradient(135deg, ${ORO}, #E9D3A0)` } : undefined}
          >
            {numero}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-white">{titulo}</span>
            <span className="block text-[11px] leading-snug text-white/50">{detalle}</span>
            {chip && <span className="mt-1.5 flex sm:hidden">{chip}</span>}
          </span>
          {chip && <span className="hidden sm:flex">{chip}</span>}
          <ChevronDown size={16} data-sin-captura className={`shrink-0 text-white/50 transition-transform ${abierta ? "rotate-180" : ""}`} aria-hidden />
        </button>
        {abierta && (
          <>
            <span className="sm:hidden">
              <BotonImagen compacto objetivo={ref} nombre={`ABP ${lado === "favor" ? "a favor" : "en contra"} - ${titulo}`} />
            </span>
            <span className="hidden sm:inline-flex">
              <BotonImagen objetivo={ref} nombre={`ABP ${lado === "favor" ? "a favor" : "en contra"} - ${titulo}`} />
            </span>
          </>
        )}
      </div>
      {abierta && (
        <div className="min-w-0 border-t border-white/10 px-3 py-4 sm:p-5">
          {children}
          <p className="mt-3 border-t border-white/[0.06] pt-2 text-[11px] text-white/40">Opta · {pie}</p>
        </div>
      )}
    </section>
  );
}

function Leyenda({ tipos, extra }: { tipos: TipoAbpEq[]; extra?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-white/65">
      {TIPOS_ABP_EQ.filter((x) => tipos.includes(x.t)).map((x) => (
        <span key={x.t} className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: COLOR_TIPO_ABP[x.t] }} /> {x.texto}
        </span>
      ))}
      {extra}
    </div>
  );
}

function RayaMediana({ texto }: { texto: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-3 w-0 border-l-2 border-dashed" style={{ borderColor: tinta(0.6) }} /> {texto}
    </span>
  );
}

/** Nombre del equipo en una fila, con su color de marca. */
function NombreFila({ ctx, f }: { ctx: Ctx; f: FilaEq }) {
  const m = marcaDe(ctx, f);
  return (
    <EtiquetaEquipo
      nombre={f.equipo}
      corto
      lado={14}
      textoClassName={m === "nosotros" ? "font-semibold text-[#C8A96B]" : m === "proximo" ? "font-semibold text-[#4F8FE8]" : m === "elegido" ? "font-semibold text-white" : "text-white/80"}
    />
  );
}

/* ------------------------------------------------------------------ */
/*  1-3. Barras apiladas por tipo (goles, remates, xG)                 */
/* ------------------------------------------------------------------ */

function BarrasPorTipo({ ctx, clave }: { ctx: Ctx; clave: "goles" | "remates" | "xG" }) {
  const v = (f: FilaEq) => valor(ctx, f.total, f.partidos, clave);
  const lista = ordena(ctx, v);
  const max = Math.max(1e-9, ...lista.map(v));
  const med = medianaEq(lista.map(v));
  const moderno = ctx.estilo === "moderno";
  const tipos = TIPOS_ABP_EQ.filter((x) => ctx.tipos.includes(x.t) && lista.some((f) => f.porTipo[x.t][clave === "xG" ? "xG" : clave] > 0));

  return (
    <div className="abp-def min-w-0">
      <Leyenda tipos={tipos.map((x) => x.t)} extra={<RayaMediana texto={`Mediana, ${fmt(ctx, clave, med)}`} />} />
      <p className="mb-1 grid grid-cols-[minmax(0,7rem)_1fr_3rem] gap-2 text-[11px] uppercase tracking-wider text-white/35 sm:grid-cols-[minmax(0,10.5rem)_1fr_4.5rem]">
        <span>{ctx.lado === "favor" ? "De más a menos" : "De menos a más"}</span>
        <span>
          {metricaEq(clave).nombre} {verbo(ctx.lado)}
          {ctx.escala === "pp" ? " por partido" : ""}
        </span>
        <span className="text-right">{ctx.escala === "pp" ? "/ partido" : "Total"}</span>
      </p>
      <ol className={moderno ? "space-y-1" : "space-y-px"}>
        {lista.map((f, i) => {
          const m = marcaDe(ctx, f);
          const total = v(f);
          const desglose = tipos.filter((x) => f.porTipo[x.t][clave === "xG" ? "xG" : clave] > 0).map((x) => `${fmt(ctx, clave, valor(ctx, f.porTipo[x.t], f.partidos, clave))} de ${x.corto}`);
          const titulo = `${f.equipo}: ${fmt(ctx, clave, total)} ${clave === "xG" ? "xG" : clave} ${verbo(ctx.lado)}${ctx.escala === "pp" ? " por partido" : ""} en ${f.partidos} partidos${desglose.length ? ` · ${desglose.join(", ")}` : ""}`;
          return (
            <li key={f.teamId}>
              <button
                type="button"
                onClick={() => ctx.elige(f.teamId)}
                title={titulo}
                aria-label={`${i + 1}. ${titulo}`}
                aria-pressed={ctx.elegido === f.teamId}
                className={`grid w-full grid-cols-[minmax(0,7rem)_1fr_3rem] items-center gap-2 px-1 text-left text-[12px] sm:grid-cols-[minmax(0,10.5rem)_1fr_4.5rem] ${
                  moderno ? "rounded-lg py-[3px] hover:bg-white/[0.06]" : "py-[2px] hover:bg-white/[0.04]"
                } ${m === "nosotros" ? (moderno ? "bg-gradient-to-r from-[#C8A96B]/15 to-transparent" : "bg-[#C8A96B]/10") : m === "elegido" ? "bg-white/[0.07]" : ""}`}
              >
                <span className="flex min-w-0 items-center">
                  <NombreFila ctx={ctx} f={f} />
                </span>
                <span className={`relative block ${moderno ? "h-4" : "h-3.5"}`}>
                  {!moderno && <span className="absolute inset-0" style={{ background: tinta(0.04) }} />}
                  <span className={`abp-crece absolute inset-y-0 left-0 flex ${moderno ? "gap-[2px]" : "gap-px"}`} style={{ width: `${(total / max) * 100}%`, animationDelay: `${Math.min(i, 20) * 25}ms` }}>
                    {tipos.map((x) => {
                      const parte = valor(ctx, f.porTipo[x.t], f.partidos, clave);
                      if (parte <= 0) return null;
                      return (
                        <span
                          key={x.t}
                          className={`h-full ${moderno ? "first:rounded-l-full last:rounded-r-full" : ""}`}
                          style={{
                            flexGrow: parte,
                            flexBasis: 0,
                            background: moderno ? `linear-gradient(180deg, color-mix(in srgb, ${COLOR_TIPO_ABP[x.t]} 75%, white), ${COLOR_TIPO_ABP[x.t]})` : COLOR_TIPO_ABP[x.t],
                            boxShadow: moderno && m === "nosotros" ? `0 0 10px -2px ${ORO}` : undefined,
                          }}
                        />
                      );
                    })}
                  </span>
                  <span className="absolute inset-y-[-3px] border-l-2 border-dashed" style={{ left: `${(med / max) * 100}%`, borderColor: tinta(0.55) }} />
                </span>
                <span className="text-right font-semibold tabular-nums text-white">{fmt(ctx, clave, total)}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  4-5. Dispersión (remates × goles; xG × goles)                      */
/* ------------------------------------------------------------------ */

function Dispersion({ ctx, x, y, diagonal, rotulos }: { ctx: Ctx; x: ClaveEq; y: ClaveEq; diagonal?: boolean; rotulos: { bueno: string; malo: string } }) {
  const [ref, ancho] = useAncho();
  const W = ancho || 640;
  const H = Math.round(Math.min(420, Math.max(280, W * 0.6)));
  const izq = 40;
  const abajo = 34;
  const arriba = 14;
  const der = 14;
  const moderno = ctx.estilo === "moderno";
  const pts = ctx.filas.map((f) => ({ f, vx: valor(ctx, f.total, f.partidos, x), vy: valor(ctx, f.total, f.partidos, y) }));
  const brutoX = Math.max(1e-9, ...pts.map((p) => p.vx), diagonal ? Math.max(...pts.map((p) => p.vy)) : 0);
  const brutoY = Math.max(1e-9, ...pts.map((p) => p.vy), diagonal ? brutoX : 0);
  const ticksX = marcasRedondas(brutoX, 4, esConteo(ctx, x));
  const ticksY = marcasRedondas(diagonal ? Math.max(brutoX, brutoY) : brutoY, 4, esConteo(ctx, y));
  const maxX = diagonal ? Math.max(ticksX[ticksX.length - 1], ticksY[ticksY.length - 1]) : ticksX[ticksX.length - 1];
  const maxY = diagonal ? maxX : ticksY[ticksY.length - 1];
  const sx = (v: number) => izq + (v / maxX) * (W - izq - der);
  const sy = (v: number) => H - abajo - (v / maxY) * (H - abajo - arriba);
  const mx = medianaEq(pts.map((p) => p.vx));
  const my = medianaEq(pts.map((p) => p.vy));
  const favor = ctx.lado === "favor";
  /* La esquina buena: a favor, arriba a la derecha (más); en contra, abajo a la izquierda (menos). */
  const buena = favor ? { x: sx(mx), y: arriba, w: W - der - sx(mx), h: sy(my) - arriba } : { x: izq, y: sy(my), w: sx(mx) - izq, h: H - abajo - sy(my) };
  const mala = favor ? { x: izq, y: sy(my), w: sx(mx) - izq, h: H - abajo - sy(my) } : { x: sx(mx), y: arriba, w: W - der - sx(mx), h: sy(my) - arriba };
  const etiquetados = pts.filter((p) => marcaDe(ctx, p.f));
  const idGlow = `brillo-${x}-${y}`;

  return (
    <div ref={ref} className="min-w-0">
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block max-w-full" role="img" aria-label={`${metricaEq(x).nombre} frente a ${metricaEq(y).nombre}, ${verbo(ctx.lado)}, un punto por equipo`}>
        <defs>
          <filter id={idGlow} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3.5" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        {diagonal ? (
          <>
            {/* Debajo de la raya, menos goles que xG; encima, más. */}
            <polygon points={`${sx(0)},${sy(0)} ${sx(maxX)},${sy(maxX)} ${sx(maxX)},${sy(0)}`} style={{ fill: favor ? PEOR : MEJOR, fillOpacity: moderno ? 0.09 : 0.05 }} />
            <polygon points={`${sx(0)},${sy(0)} ${sx(0)},${sy(maxY)} ${sx(maxX)},${sy(maxY)} ${sx(maxX)},${sy(maxX)}`} style={{ fill: favor ? MEJOR : PEOR, fillOpacity: moderno ? 0.09 : 0.05 }} />
          </>
        ) : moderno ? (
          <>
            <rect x={buena.x} y={buena.y} width={Math.max(0, buena.w)} height={Math.max(0, buena.h)} style={{ fill: MEJOR, fillOpacity: 0.09 }} rx={10} />
            <rect x={mala.x} y={mala.y} width={Math.max(0, mala.w)} height={Math.max(0, mala.h)} style={{ fill: PEOR, fillOpacity: 0.09 }} rx={10} />
          </>
        ) : (
          ticksY.map((v) => <line key={`gy${v}`} x1={izq} x2={W - der} y1={sy(v)} y2={sy(v)} style={{ stroke: tinta(0.08) }} />)
        )}
        <line x1={izq} x2={W - der} y1={H - abajo} y2={H - abajo} style={{ stroke: tinta(0.35) }} />
        <line x1={izq} x2={izq} y1={arriba} y2={H - abajo} style={{ stroke: tinta(0.35) }} />
        {(diagonal ? marcasRedondas(maxX, 4, false) : ticksX).map((v) => (
          <text key={`mx${v}`} x={sx(v)} y={H - abajo + 14} textAnchor="middle" fontSize={11} style={{ fill: tinta(0.5) }}>
            {marcaTexto(v)}
          </text>
        ))}
        {(diagonal ? marcasRedondas(maxY, 4, false) : ticksY).map((v) => (
          <text key={`my${v}`} x={izq - 6} y={sy(v) + 3} textAnchor="end" fontSize={11} style={{ fill: tinta(0.5) }}>
            {marcaTexto(v)}
          </text>
        ))}
        <text x={W - der} y={H - 4} textAnchor="end" fontSize={11} style={{ fill: tinta(0.65) }}>
          {metricaEq(x).nombre} {verbo(ctx.lado)}
          {ctx.escala === "pp" && metricaEq(x).porPartido ? " por partido" : ""} →
        </text>
        <text x={izq + 4} y={arriba + 2} fontSize={11} dominantBaseline="hanging" style={{ fill: tinta(0.65) }}>
          ↑ {metricaEq(y).nombre}
        </text>
        {diagonal ? (
          <line x1={sx(0)} y1={sy(0)} x2={sx(Math.min(maxX, maxY))} y2={sy(Math.min(maxX, maxY))} style={{ stroke: tinta(0.5) }} strokeDasharray="6 5" strokeWidth={1.5} />
        ) : (
          <>
            <line x1={sx(mx)} x2={sx(mx)} y1={arriba} y2={H - abajo} style={{ stroke: tinta(0.4) }} strokeDasharray="5 4" />
            <line x1={izq} x2={W - der} y1={sy(my)} y2={sy(my)} style={{ stroke: tinta(0.4) }} strokeDasharray="5 4" />
          </>
        )}
        {pts.map(({ f, vx, vy }) => {
          const m = marcaDe(ctx, f);
          const c = m ? colorMarca(m) : tinta(0.55);
          return (
            <g key={f.teamId} onClick={() => ctx.elige(f.teamId)} className="cursor-pointer">
              <title>{`${f.equipo}: ${fmt(ctx, x, vx)} ${metricaEq(x).corto.toLowerCase()} · ${fmt(ctx, y, vy)} ${metricaEq(y).corto.toLowerCase()}`}</title>
              <circle cx={sx(vx)} cy={sy(vy)} r={12} fill="transparent" />
              {moderno ? (
                <circle cx={sx(vx)} cy={sy(vy)} r={m ? 7 : 5} style={{ fill: c, fillOpacity: m ? 1 : 0.7 }} filter={m ? `url(#${idGlow})` : undefined} />
              ) : (
                <circle cx={sx(vx)} cy={sy(vy)} r={m ? 5.5 : 4} style={{ fill: m ? c : "none", stroke: c }} strokeWidth={1.5} />
              )}
            </g>
          );
        })}
        {etiquetados.map(({ f, vx, vy }) => {
          const m = marcaDe(ctx, f);
          const aLaIzq = sx(vx) > W * 0.7;
          return (
            <EtiquetaEquipoSvg
              key={`r${f.teamId}`}
              x={sx(vx) + (aLaIzq ? -11 : 11)}
              y={sy(vy)}
              nombre={f.equipo}
              corto
              anchor={aLaIzq ? "end" : "start"}
              fontSize={11}
              fontWeight={700}
              color={colorMarca(m)}
            />
          );
        })}
      </svg>
      <p className="mt-2 text-[11px] leading-snug text-white/55">
        {diagonal ? (
          <>La raya es «gol = xG»: por encima, {favor ? "marca más de lo que dan sus ocasiones" : "le marcan más de lo que valen las ocasiones que concede"}; por debajo, menos.</>
        ) : (
          <>
            Las rayas son las medianas. <span style={{ color: MEJOR }}>■</span> {rotulos.bueno} · <span style={{ color: PEOR }}>■</span> {rotulos.malo}
          </>
        )}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  6. Del remate al gol                                               */
/* ------------------------------------------------------------------ */

function Embudo({ ctx }: { ctx: Ctx }) {
  const lista = ordena(ctx, (f) => valor(ctx, f.total, f.partidos, "goles"));
  const max = Math.max(1e-9, ...lista.map((f) => valor(ctx, f.total, f.partidos, "remates")));
  const moderno = ctx.estilo === "moderno";
  const capas: { k: "remates" | "aPuerta" | "goles"; nombre: string; color: string }[] = [
    { k: "remates", nombre: "Remates", color: tinta(0.22) },
    { k: "aPuerta", nombre: "A puerta", color: AZUL },
    { k: "goles", nombre: "Goles", color: ORO },
  ];
  return (
    <div className="min-w-0">
      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-white/65">
        {capas.map((c) => (
          <span key={c.k} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: c.color }} /> {c.nombre}
          </span>
        ))}
      </div>
      <ol className="space-y-1">
        {lista.map((f) => {
          const m = marcaDe(ctx, f);
          const vs = capas.map((c) => valor(ctx, f.total, f.partidos, c.k));
          const conv = f.total.remates ? `${coma((f.total.goles / f.total.remates) * 100, 0)} %` : "—";
          return (
            <li key={f.teamId}>
              <button
                type="button"
                onClick={() => ctx.elige(f.teamId)}
                title={`${f.equipo}: ${fmt(ctx, "remates", vs[0])} remates, ${fmt(ctx, "aPuerta", vs[1])} a puerta y ${fmt(ctx, "goles", vs[2])} goles ${verbo(ctx.lado)} (${conv} de remate a gol)`}
                className={`grid w-full grid-cols-[minmax(0,7rem)_1fr_5.5rem] items-center gap-2 rounded-md px-1 py-[2px] text-left text-[12px] hover:bg-white/[0.05] sm:grid-cols-[minmax(0,10.5rem)_1fr_7rem] ${m === "nosotros" ? "bg-[#C8A96B]/10" : m === "elegido" ? "bg-white/[0.07]" : ""}`}
              >
                <span className="flex min-w-0 items-center">
                  <NombreFila ctx={ctx} f={f} />
                </span>
                <span className="relative block h-4">
                  {capas.map((c, i) => (
                    <span
                      key={c.k}
                      className={`abp-crece absolute left-0 ${moderno ? "rounded-full" : ""}`}
                      style={{
                        animationDelay: `${i * 120}ms`,
                        top: `${i * 18}%`,
                        bottom: `${i * 18}%`,
                        width: `${(vs[i] / max) * 100}%`,
                        background: moderno && i > 0 ? `linear-gradient(90deg, ${c.color}, color-mix(in srgb, ${c.color} 70%, white))` : c.color,
                        boxShadow: moderno && i === 2 && vs[2] > 0 ? `0 0 8px -1px ${ORO}` : undefined,
                      }}
                    />
                  ))}
                </span>
                <span className="text-right tabular-nums text-white/80">
                  <span className="font-semibold text-white">{fmt(ctx, "goles", vs[2])}</span>
                  <span className="text-white/45"> · {conv}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="mt-2 text-[11px] text-white/50">A la derecha, los goles y qué parte de los remates acaba en gol.</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  7. Peligro de cada remate (xG por remate)                          */
/* ------------------------------------------------------------------ */

function PeligroPorRemate({ ctx }: { ctx: Ctx }) {
  const conDato = ctx.filas.filter((f) => f.total.remates >= 5);
  const v = (f: FilaEq) => (f.total.remates ? f.total.xG / f.total.remates : 0);
  const lista = [...conDato].sort((a, b) => (ctx.lado === "favor" ? v(b) - v(a) : v(a) - v(b)));
  const max = Math.max(1e-9, ...lista.map(v));
  const med = medianaEq(lista.map(v));
  const moderno = ctx.estilo === "moderno";
  const fuera = ctx.filas.length - conDato.length;
  return (
    <div className="min-w-0">
      <div className="mb-3 flex flex-wrap gap-x-4 text-[11px] text-white/65">
        <RayaMediana texto={`Mediana, ${coma(med, 3)} xG por remate`} />
      </div>
      <ol className="space-y-[3px]">
        {lista.map((f) => {
          const m = marcaDe(ctx, f);
          const val = v(f);
          const color = m ? colorMarca(m) : moderno ? "color-mix(in srgb, #4F8FE8 55%, white)" : tinta(0.55);
          return (
            <li key={f.teamId}>
              <button
                type="button"
                onClick={() => ctx.elige(f.teamId)}
                title={`${f.equipo}: ${coma(val, 3)} xG por remate (${f.total.remates} remates, ${coma(f.total.xG, 1)} xG)`}
                className={`grid w-full grid-cols-[minmax(0,7rem)_1fr_3.5rem] items-center gap-2 rounded-md px-1 py-[2px] text-left text-[12px] hover:bg-white/[0.05] sm:grid-cols-[minmax(0,10.5rem)_1fr_4.5rem] ${m === "nosotros" ? "bg-[#C8A96B]/10" : m === "elegido" ? "bg-white/[0.07]" : ""}`}
              >
                <span className="flex min-w-0 items-center">
                  <NombreFila ctx={ctx} f={f} />
                </span>
                <span className="relative block h-4">
                  <span className="absolute left-0 top-1/2 h-[2px] -translate-y-1/2" style={{ width: `${(val / max) * 100}%`, background: color, opacity: 0.8 }} />
                  <span
                    className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full"
                    style={{ left: `${(val / max) * 100}%`, background: color, boxShadow: moderno ? `0 0 10px ${color}` : undefined }}
                  />
                  <span className="absolute inset-y-[-3px] border-l-2 border-dashed" style={{ left: `${(med / max) * 100}%`, borderColor: tinta(0.5) }} />
                </span>
                <span className="text-right font-semibold tabular-nums text-white">{coma(val, 3)}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="mt-2 text-[11px] text-white/50">
        {ctx.lado === "favor" ? "Cuánto vale cada remate que hace: más es rematar desde mejor sitio." : "Cuánto vale cada remate que concede: menos es dejar rematar sólo desde lejos o forzado."}
        {fuera > 0 ? ` Sin los ${fuera} equipos con menos de 5 remates.` : ""}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  8. Todo junto: mapa de calor                                       */
/* ------------------------------------------------------------------ */

function TodoJunto({ ctx }: { ctx: Ctx }) {
  const [orden, setOrden] = useState<ClaveEq>("goles");
  const moderno = ctx.estilo === "moderno";
  const claves = METRICAS_EQ.map((m) => m.clave);
  const muestras = Object.fromEntries(claves.map((k) => [k, ctx.filas.map((f) => valor(ctx, f.total, f.partidos, k))])) as Record<ClaveEq, number[]>;
  const favor = ctx.lado === "favor";
  /* «Goles − xG» en contra: menos es mejor; a favor, más. Igual que el resto. */
  const lista = ordena(ctx, (f) => valor(ctx, f.total, f.partidos, orden));
  return (
    <div className="min-w-0 overflow-x-auto">
      <table className="w-full min-w-[640px] border-separate text-[12px] tabular-nums" style={{ borderSpacing: moderno ? "3px" : "0" }}>
        <thead>
          <tr className="text-[11px] uppercase tracking-wider text-white/45">
            <th className="sticky left-0 z-10 bg-[var(--rmcf-surface,var(--background))] px-2 py-1.5 text-left font-semibold">Equipo</th>
            {METRICAS_EQ.map((m) => (
              <th key={m.clave} className="px-1 py-1.5 text-center font-semibold">
                <button type="button" onClick={() => setOrden(m.clave)} className={`rounded px-1 ${orden === m.clave ? "text-[#C8A96B]" : "hover:text-white/80"}`} title={`Ordenar por ${m.nombre.toLowerCase()}`}>
                  {m.corto}
                  {orden === m.clave ? " ▾" : ""}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lista.map((f) => {
            const mk = marcaDe(ctx, f);
            return (
              <tr key={f.teamId} onClick={() => ctx.elige(f.teamId)} className={`cursor-pointer ${moderno ? "" : "border-b border-white/[0.05]"} hover:bg-white/[0.04]`}>
                <td className={`sticky left-0 z-10 max-w-[7.5rem] truncate bg-[var(--rmcf-surface,var(--background))] px-2 py-1 sm:max-w-[10rem] ${mk === "nosotros" ? "shadow-[inset_3px_0_0_#C8A96B]" : mk === "proximo" ? "shadow-[inset_3px_0_0_#4F8FE8]" : ""}`}>
                  <NombreFila ctx={ctx} f={f} />
                </td>
                {METRICAS_EQ.map((m) => {
                  const val = valor(ctx, f.total, f.partidos, m.clave);
                  const p = percentilEq(val, muestras[m.clave], favor);
                  const color = m.juzga ? colorPercentil(p) : tinta(0.5);
                  const fuerza = m.juzga ? Math.min(1, Math.abs(p - 50) / 50) : 0.15;
                  return (
                    <td
                      key={m.clave}
                      title={`${m.nombre}: ${fmt(ctx, m.clave, val)}${m.juzga ? ` · percentil ${p} (${favor ? "más es mejor" : "menos es mejor"})` : ""}`}
                      className={`px-1.5 py-1 text-center ${moderno ? "rounded-md font-semibold text-white" : ""}`}
                      style={moderno ? { background: `color-mix(in srgb, ${color} ${Math.round(18 + fuerza * 55)}%, transparent)` } : { color }}
                    >
                      {fmt(ctx, m.clave, val)}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 text-[11px] text-[#C8A96B] sm:hidden" data-sin-captura>Desliza la tabla a los lados para ver las ocho cifras.</p>
      <p className="mt-2 text-[11px] text-white/50">
        Cada celda con el color de su percentil en la población elegida ({favor ? "más es mejor" : "menos es mejor"}): <span style={{ color: MEJOR }}>verde</span> de los mejores,{" "}
        <span style={{ color: MEDIO }}>ámbar</span> en la media, <span style={{ color: PEOR }}>naranja</span> de los peores. «De cabeza» no se juzga. Pulsa una cabecera para ordenar.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  9. Cara a cara                                                     */
/* ------------------------------------------------------------------ */

function CaraACara({ ctx }: { ctx: Ctx }) {
  const nuestra = ctx.filas.find((f) => f.teamId === CASTILLA_OPTA);
  const otroId = ctx.elegido && ctx.elegido !== CASTILLA_OPTA ? ctx.elegido : ctx.proximo;
  const otra = ctx.filas.find((f) => f.teamId === otroId);
  const moderno = ctx.estilo === "moderno";
  if (!nuestra) return <p className="text-[13px] text-white/60">El Castilla no está en esta población.</p>;
  const favor = ctx.lado === "favor";
  return (
    <div className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-white/65">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full" style={{ background: ORO }} /> {NOMBRE_CASTILLA}
        </span>
        {otra && (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-3 rounded-full" style={{ background: AZUL }} /> {otra.equipo}
            {otra.teamId === ctx.proximo ? " (próximo rival)" : ""}
          </span>
        )}
        <RayaMediana texto="Mediana" />
        <span className="text-white/45">Pincha un equipo en cualquier gráfico para compararlo.</span>
      </div>
      <ul className="space-y-3">
        {METRICAS_EQ.filter((m) => m.juzga).map((m) => {
          const muestra = ctx.filas.map((f) => valor(ctx, f.total, f.partidos, m.clave));
          const lo = Math.min(...muestra);
          const hi = Math.max(...muestra);
          const pos = (v: number) => (hi > lo ? ((v - lo) / (hi - lo)) * 100 : 50);
          const vN = valor(ctx, nuestra.total, nuestra.partidos, m.clave);
          const vO = otra ? valor(ctx, otra.total, otra.partidos, m.clave) : null;
          const pN = percentilEq(vN, muestra, favor);
          const med = medianaEq(muestra);
          return (
            <li key={m.clave} className="grid min-w-0 grid-cols-[minmax(0,6.5rem)_1fr] items-center gap-3 sm:grid-cols-[minmax(0,10rem)_1fr]">
              <span className="text-[12px] text-white/75">
                {m.nombre}
                <span className="block text-[11px] text-white/45">
                  <span style={{ color: ORO }}>{fmt(ctx, m.clave, vN)}</span>
                  {vO != null && (
                    <>
                      {" · "}
                      <span style={{ color: AZUL }}>{fmt(ctx, m.clave, vO)}</span>
                    </>
                  )}
                </span>
              </span>
              <span className="relative block h-6">
                <span
                  className="absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 rounded-full"
                  style={{ background: moderno ? `linear-gradient(90deg, ${favor ? PEOR : MEJOR}, ${MEDIO}, ${favor ? MEJOR : PEOR})` : tinta(0.1), opacity: moderno ? 0.35 : 1 }}
                />
                <span className="absolute inset-y-0 border-l-2 border-dashed" style={{ left: `${pos(med)}%`, borderColor: tinta(0.55) }} />
                {vO != null && (
                  <span
                    className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
                    style={{ left: `${pos(vO)}%`, background: AZUL, borderColor: "var(--rmcf-surface, #0F151C)", boxShadow: moderno ? `0 0 10px ${AZUL}` : undefined }}
                  />
                )}
                <span
                  className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
                  style={{ left: `${pos(vN)}%`, background: ORO, borderColor: "var(--rmcf-surface, #0F151C)", boxShadow: moderno ? `0 0 12px ${ORO}` : undefined }}
                  title={`Percentil ${pN}`}
                />
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[11px] text-white/50">
        Cada carril va del valor más bajo al más alto de la población; {moderno ? "el color de fondo marca el lado bueno (verde) y el malo (naranja)." : `${favor ? "a la derecha" : "a la izquierda"}, mejor.`}
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  10. Partido a partido                                              */
/* ------------------------------------------------------------------ */

function PartidoAPartido({ ctx }: { ctx: Ctx }) {
  const [ref, ancho] = useAncho();
  const otroId = ctx.elegido && ctx.elegido !== CASTILLA_OPTA ? ctx.elegido : null;
  const [quien, setQuien] = useState<"castilla" | "otro">("castilla");
  const fila = ctx.filas.find((f) => f.teamId === (quien === "otro" && otroId ? otroId : CASTILLA_OPTA));
  const moderno = ctx.estilo === "moderno";
  if (!fila) return <p className="text-[13px] text-white/60">El Castilla no está en esta población.</p>;
  const serie = fila.serie;
  const W = ancho || 640;
  const H = 230;
  const izq = 30;
  const abajo = 44;
  const arriba = 16;
  const maxXg = Math.max(0.5, ...serie.map((p) => p.cuenta.xG), ...serie.map((p) => p.cuenta.goles));
  const paso = serie.length ? (W - izq - 6) / serie.length : 0;
  const sy = (v: number) => H - abajo - (v / maxXg) * (H - abajo - arriba);
  const totalG = serie.reduce((s, p) => s + p.cuenta.goles, 0);
  const totalX = serie.reduce((s, p) => s + p.cuenta.xG, 0);
  return (
    <div ref={ref} className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-white/65">
        {otroId && (
          <Segmented
            ariaLabel="De quién"
            value={quien}
            onChange={setQuien}
            options={[
              { key: "castilla", label: "Castilla" },
              { key: "otro", label: ctx.filas.find((f) => f.teamId === otroId)?.equipo ?? "Elegido" },
            ]}
          />
        )}
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: AZUL }} /> xG {verbo(ctx.lado)}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: ORO }} /> Gol
        </span>
        <span className="text-white/50">El número de abajo: remates</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block max-w-full" role="img" aria-label={`Partido a partido de ${fila.equipo}: xG, goles y remates ${verbo(ctx.lado)} a balón parado`}>
        <defs>
          <linearGradient id="pap-barra" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#7FB2F5" />
            <stop offset="100%" stopColor={AZUL} stopOpacity={0.55} />
          </linearGradient>
        </defs>
        {[0, maxXg / 2, maxXg].map((v) => (
          <g key={v}>
            <line x1={izq} x2={W - 6} y1={sy(v)} y2={sy(v)} style={{ stroke: tinta(v === 0 ? 0.35 : 0.08) }} />
            <text x={izq - 5} y={sy(v) + 3} textAnchor="end" fontSize={11} style={{ fill: tinta(0.5) }}>
              {coma(v, 1)}
            </text>
          </g>
        ))}
        {serie.map((p, i) => {
          const x = izq + i * paso;
          const w = Math.max(2, Math.min(28, paso * 0.62));
          const cx = x + paso / 2;
          return (
            <g key={p.partido}>
              <title>{`${p.fecha.slice(8, 10)}/${p.fecha.slice(5, 7)} vs ${p.rival}: ${coma(p.cuenta.xG, 2)} xG, ${p.cuenta.goles} gol${p.cuenta.goles === 1 ? "" : "es"}, ${p.cuenta.remates} remates ${verbo(ctx.lado)}`}</title>
              <rect x={cx - w / 2} y={sy(p.cuenta.xG)} width={w} height={Math.max(0, sy(0) - sy(p.cuenta.xG))} rx={moderno ? Math.min(6, w / 2) : 0} style={{ fill: moderno ? "url(#pap-barra)" : AZUL, fillOpacity: moderno ? 1 : 0.75 }} />
              {Array.from({ length: p.cuenta.goles }, (_, k) => (
                <circle key={k} cx={cx} cy={sy(0) - 7 - k * 12 - (p.cuenta.xG > 0 ? Math.max(0, sy(0) - sy(p.cuenta.xG)) : 0)} r={5} style={{ fill: ORO, stroke: "var(--rmcf-surface, #0F151C)" }} strokeWidth={1.5} />
              ))}
              <text x={cx} y={H - abajo + 13} textAnchor="middle" fontSize={11} style={{ fill: tinta(0.7) }}>
                {p.cuenta.remates}
              </text>
              {(serie.length <= 20 || i % 2 === 0) && (
                <text x={cx} y={H - abajo + 27} textAnchor="middle" fontSize={11} style={{ fill: tinta(0.45) }}>
                  {`${p.fecha.slice(8, 10)}/${p.fecha.slice(5, 7)}`}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <p className="mt-1 text-[11px] text-white/55">
        {fila.equipo}: {totalG} {totalG === 1 ? "gol" : "goles"} y {coma(totalX, 1)} xG {verbo(ctx.lado)} en {serie.length} partidos. Al pasar el ratón, el rival de cada partido.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  11. De qué saque: el Castilla frente a la población                */
/* ------------------------------------------------------------------ */

function Reparto({ ctx }: { ctx: Ctx }) {
  const nuestra = ctx.filas.find((f) => f.teamId === CASTILLA_OPTA);
  const moderno = ctx.estilo === "moderno";
  const tipos = TIPOS_ABP_EQ.filter((x) => ctx.tipos.includes(x.t));
  const sumaPob = (k: "goles" | "remates" | "xG") => {
    const r = Object.fromEntries(tipos.map((x) => [x.t, ctx.filas.reduce((s, f) => s + f.porTipo[x.t][k], 0)])) as Record<TipoAbpEq, number>;
    return r;
  };
  const filas: { k: "goles" | "remates" | "xG"; nombre: string }[] = [
    { k: "goles", nombre: "Goles" },
    { k: "remates", nombre: "Remates" },
    { k: "xG", nombre: "xG" },
  ];
  return (
    <div className="abp-def min-w-0">
      <Leyenda tipos={tipos.map((x) => x.t)} />
      <div className="space-y-4">
        {filas.map(({ k, nombre }) => {
          const pob = sumaPob(k);
          const lineas: { quien: string; datos: Record<TipoAbpEq, number>; oro?: boolean }[] = [
            ...(nuestra ? [{ quien: "Castilla", datos: Object.fromEntries(tipos.map((x) => [x.t, nuestra.porTipo[x.t][k]])) as Record<TipoAbpEq, number>, oro: true }] : []),
            { quien: "Todos", datos: pob },
          ];
          return (
            <div key={k} className="min-w-0">
              <p className="mb-1 text-[11px] uppercase tracking-wider text-white/45">
                {nombre} {verbo(ctx.lado)}, por tipo de saque
              </p>
              <div className="space-y-1.5">
                {lineas.map((l) => {
                  const total = tipos.reduce((s, x) => s + l.datos[x.t], 0);
                  return (
                    <div key={l.quien} className="grid grid-cols-[4.5rem_1fr] items-center gap-2 text-[12px]">
                      <span className={l.oro ? "font-semibold text-[#C8A96B]" : "text-white/70"}>{l.quien}</span>
                      <span className={`flex h-6 min-w-0 overflow-hidden ${moderno ? "gap-[2px] rounded-full" : "gap-px"}`} style={{ background: tinta(0.05) }}>
                        {total > 0 &&
                          tipos.map((x) => {
                            const v = l.datos[x.t];
                            if (v <= 0) return null;
                            const p = (v / total) * 100;
                            return (
                              <span
                                key={x.t}
                                title={`${l.quien} · ${x.texto}: ${k === "xG" ? coma(v, 1) : v} (${coma(p, 0)} %)`}
                                className="flex h-full items-center justify-center overflow-hidden text-[11px] font-semibold text-black/80"
                                style={{ width: `${p}%`, background: moderno ? `linear-gradient(180deg, color-mix(in srgb, ${COLOR_TIPO_ABP[x.t]} 70%, white), ${COLOR_TIPO_ABP[x.t]})` : COLOR_TIPO_ABP[x.t] }}
                              >
                                {p >= 12 ? `${coma(p, 0)} %` : ""}
                              </span>
                            );
                          })}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-[11px] text-white/50">Qué parte de cada cifra sale de cada saque: el Castilla frente a la suma de toda la población elegida.</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  12-18. Lo nuevo del 11/12/2026                                     */
/* ------------------------------------------------------------------ */

/** Las filas a favor y en contra, sea cual sea la pantalla. */
const dosLados = (ctx: Ctx) => (ctx.lado === "favor" ? { favorF: ctx.filas, contraF: ctx.otras } : { favorF: ctx.otras, contraF: ctx.filas });

/** El equipo que se mira en los gráficos de un solo equipo: el Castilla o el elegido (o el próximo rival). */
function useFoco(ctx: Ctx) {
  const otroId = ctx.elegido && ctx.elegido !== CASTILLA_OPTA ? ctx.elegido : ctx.proximo;
  const otro = otroId ? ctx.filas.find((f) => f.teamId === otroId) ?? null : null;
  const [quien, setQuien] = useState<"castilla" | "otro">("castilla");
  const fila = quien === "otro" && otro ? otro : ctx.filas.find((f) => f.teamId === CASTILLA_OPTA) ?? null;
  const selector = otro ? (
    <Segmented
      ariaLabel="De quién"
      value={quien}
      onChange={setQuien}
      options={[
        { key: "castilla", label: "Castilla" },
        { key: "otro", label: `${otro.equipo}${otro.teamId === ctx.proximo ? " (próximo)" : ""}` },
      ]}
    />
  ) : null;
  return { fila, selector };
}

function Punto({ color, children }: { color: string; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: color, boxShadow: "0 0 0 1px rgba(0,0,0,0.4)" }} />
      {children}
    </span>
  );
}

/* 12. El Castilla a favor y en contra, frente a frente */
function CastillaDosLados({ ctx }: { ctx: Ctx }) {
  const { favorF, contraF } = dosLados(ctx);
  const nF = favorF.find((f) => f.teamId === CASTILLA_OPTA);
  const nC = contraF.find((f) => f.teamId === CASTILLA_OPTA);
  const moderno = ctx.estilo === "moderno";
  if (!nF || !nC) return <p className="text-[13px] text-white/60">El Castilla no está en esta población.</p>;
  const claves: ClaveEq[] = ["goles", "remates", "aPuerta", "xG", "cabeza", "xGRemate", "conversion"];
  const v = (f: FilaEq, k: ClaveEq) => valor(ctx, f.total, f.partidos, k);
  return (
    <div className="min-w-0">
      <div className="mb-3 grid grid-cols-2 items-end gap-x-3 gap-y-1 text-[11px] sm:grid-cols-[1fr_minmax(0,10rem)_1fr] sm:gap-2">
        <span className="text-right font-semibold uppercase tracking-wider" style={{ color: ORO }}>
          A favor
        </span>
        <span className="col-span-2 order-last text-center text-white/45 sm:order-none sm:col-span-1">
          <RayaMediana texto="mediana" />
        </span>
        <span className="font-semibold uppercase tracking-wider" style={{ color: PEOR }}>
          En contra
        </span>
      </div>
      <ul className="space-y-2.5">
        {claves.map((k) => {
          const mF = favorF.map((f) => v(f, k));
          const mC = contraF.map((f) => v(f, k));
          const vf = v(nF, k);
          const vc = v(nC, k);
          const max = Math.max(1e-9, ...mF, ...mC);
          const pF = percentilEq(vf, mF, true);
          const pC = percentilEq(vc, mC, false);
          const juzga = metricaEq(k).juzga;
          const barra = (val: number, lado: "izq" | "der", color: string) => (
            <span className={`${lado === "izq" ? "abp-crece-der right-0" : "abp-crece left-0"} absolute inset-y-0 ${moderno ? "rounded-full" : ""}`} style={{ width: `${(Math.max(0, val) / max) * 100}%`, background: moderno ? `linear-gradient(${lado === "izq" ? 270 : 90}deg, ${color}, color-mix(in srgb, ${color} 55%, transparent))` : color, boxShadow: moderno ? `0 0 12px -3px ${color}` : undefined }} />
          );
          return (
            <li key={k} className="grid min-w-0 grid-cols-2 items-center gap-x-3 gap-y-1 sm:grid-cols-[1fr_minmax(0,10rem)_1fr] sm:gap-2">
              <span className="flex min-w-0 items-center gap-2">
                <span className="w-11 shrink-0 text-right text-[12.5px] font-bold tabular-nums text-white sm:w-12" title={juzga ? `Percentil ${pF} a favor` : undefined}>
                  {fmt(ctx, k, vf)}
                </span>
                <span className="relative block h-4 min-w-0 flex-1" style={{ background: tinta(0.04) }}>
                  {barra(vf, "izq", ORO)}
                  <span className="absolute inset-y-[-3px] border-l-2 border-dashed" style={{ right: `${(Math.max(0, medianaEq(mF)) / max) * 100}%`, borderColor: tinta(0.55) }} />
                </span>
              </span>
              <span className="col-span-2 order-first text-center text-[11.5px] leading-tight text-white/75 max-sm:flex max-sm:items-baseline max-sm:justify-center max-sm:gap-2 sm:order-none sm:col-span-1">
                {metricaEq(k).nombre}
                {juzga && (
                  <span className="text-[11px] tabular-nums sm:block">
                    <span style={{ color: colorPercentil(pF) }}>{1 + mF.filter((x) => x > vf).length}.º</span>
                    <span className="text-white/35"> · </span>
                    <span style={{ color: colorPercentil(pC) }}>{1 + mC.filter((x) => x < vc).length}.º</span>
                    <span className="text-white/35"> de {mF.length}</span>
                  </span>
                )}
              </span>
              <span className="flex min-w-0 items-center gap-2">
                <span className="relative block h-4 min-w-0 flex-1" style={{ background: tinta(0.04) }}>
                  {barra(vc, "der", PEOR)}
                  <span className="absolute inset-y-[-3px] border-l-2 border-dashed" style={{ left: `${(Math.max(0, medianaEq(mC)) / max) * 100}%`, borderColor: tinta(0.55) }} />
                </span>
                <span className="w-11 shrink-0 text-[12.5px] font-bold tabular-nums text-white sm:w-12" title={juzga ? `Percentil ${pC} en contra (menos es mejor)` : undefined}>
                  {fmt(ctx, k, vc)}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-[11px] text-white/55">
        Balance: {nF.total.goles} goles a favor y {nC.total.goles} en contra ({nF.total.goles - nC.total.goles > 0 ? "+" : ""}
        {nF.total.goles - nC.total.goles}); xG {coma(nF.total.xG, 1)} a favor y {coma(nC.total.xG, 1)} en contra ({nF.total.xG - nC.total.xG > 0 ? "+" : ""}
        {coma(nF.total.xG - nC.total.xG, 1)}). Debajo de cada cifra, el puesto en la población: a favor, más es mejor; en contra, menos.
      </p>
    </div>
  );
}

/* 13. Balance de la categoría: lo que crea frente a lo que concede */
function Balance({ ctx }: { ctx: Ctx }) {
  const [clave, setClave] = useState<"xG" | "goles" | "remates">("xG");
  const [ref, ancho] = useAncho();
  const { favorF, contraF } = dosLados(ctx);
  const W = ancho || 640;
  const H = Math.round(Math.min(440, Math.max(300, W * 0.62)));
  const izq = 42;
  const abajo = 36;
  const arriba = 16;
  const der = 16;
  const moderno = ctx.estilo === "moderno";
  const pts = favorF.flatMap((f) => {
    const c = contraF.find((x) => x.teamId === f.teamId);
    return c ? [{ f, vx: valor(ctx, f.total, f.partidos, clave), vy: valor(ctx, c.total, c.partidos, clave) }] : [];
  });
  if (pts.length < 2) return null;
  const ticksX = marcasRedondas(Math.max(1e-9, ...pts.map((p) => p.vx)), 4, esConteo(ctx, clave));
  const ticksY = marcasRedondas(Math.max(1e-9, ...pts.map((p) => p.vy)), 4, esConteo(ctx, clave));
  const maxX = ticksX[ticksX.length - 1];
  const maxY = ticksY[ticksY.length - 1];
  const sx = (v: number) => izq + (v / maxX) * (W - izq - der);
  const sy = (v: number) => H - abajo - (v / maxY) * (H - abajo - arriba);
  const mx = medianaEq(pts.map((p) => p.vx));
  const my = medianaEq(pts.map((p) => p.vy));
  const nombre = metricaEq(clave).nombre;
  const pp = ctx.escala === "pp" ? " por partido" : "";
  return (
    <div ref={ref} className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center gap-2" data-sin-captura>
        <Segmented
          ariaLabel="Qué cifra"
          value={clave}
          onChange={setClave}
          options={[
            { key: "xG", label: "xG" },
            { key: "goles", label: "Goles" },
            { key: "remates", label: "Remates" },
          ]}
        />
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block max-w-full" role="img" aria-label={`${nombre} a favor frente a en contra, un punto por equipo`}>
        <rect x={sx(mx)} y={sy(my)} width={Math.max(0, W - der - sx(mx))} height={Math.max(0, H - abajo - sy(my))} rx={moderno ? 10 : 0} style={{ fill: MEJOR, fillOpacity: moderno ? 0.1 : 0.05 }} />
        <rect x={izq} y={arriba} width={Math.max(0, sx(mx) - izq)} height={Math.max(0, sy(my) - arriba)} rx={moderno ? 10 : 0} style={{ fill: PEOR, fillOpacity: moderno ? 0.1 : 0.05 }} />
        {ticksY.map((v) => (
          <g key={`y${v}`}>
            <line x1={izq} x2={W - der} y1={sy(v)} y2={sy(v)} style={{ stroke: tinta(v === 0 ? 0.35 : 0.07) }} />
            <text x={izq - 6} y={sy(v) + 3} textAnchor="end" fontSize={11} style={{ fill: tinta(0.5) }}>
              {marcaTexto(v)}
            </text>
          </g>
        ))}
        {ticksX.map((v) => (
          <text key={`x${v}`} x={sx(v)} y={H - abajo + 14} textAnchor="middle" fontSize={11} style={{ fill: tinta(0.5) }}>
            {marcaTexto(v)}
          </text>
        ))}
        <line x1={izq} x2={izq} y1={arriba} y2={H - abajo} style={{ stroke: tinta(0.35) }} />
        <line x1={sx(mx)} x2={sx(mx)} y1={arriba} y2={H - abajo} style={{ stroke: tinta(0.4) }} strokeDasharray="5 4" />
        <line x1={izq} x2={W - der} y1={sy(my)} y2={sy(my)} style={{ stroke: tinta(0.4) }} strokeDasharray="5 4" />
        <text x={W - der} y={H - 4} textAnchor="end" fontSize={11} style={{ fill: tinta(0.65) }}>
          {nombre} a favor{pp} →
        </text>
        <text x={izq + 4} y={arriba + 2} fontSize={11} dominantBaseline="hanging" style={{ fill: tinta(0.65) }}>
          ↑ {nombre} en contra{pp}
        </text>
        <text x={W - der - 6} y={H - abajo - 8} textAnchor="end" fontSize={11} fontWeight={700} style={{ fill: MEJOR }}>
          Crea mucho y concede poco
        </text>
        <text x={sx(mx) - 6} y={arriba + 30} textAnchor="end" fontSize={11} fontWeight={700} style={{ fill: PEOR }}>
          Crea poco y concede mucho
        </text>
        {pts.map(({ f, vx, vy }) => {
          const m = marcaDe(ctx, f);
          const c = m ? colorMarca(m) : tinta(0.55);
          return (
            <g key={f.teamId} onClick={() => ctx.elige(f.teamId)} className="cursor-pointer">
              <title>{`${f.equipo}: ${fmt(ctx, clave, vx)} a favor · ${fmt(ctx, clave, vy)} en contra`}</title>
              <circle cx={sx(vx)} cy={sy(vy)} r={12} fill="transparent" />
              <circle cx={sx(vx)} cy={sy(vy)} r={m ? 7 : 5} style={{ fill: c, fillOpacity: m ? 1 : 0.7, stroke: moderno ? "none" : c }} />
            </g>
          );
        })}
        {pts
          .filter((p) => marcaDe(ctx, p.f))
          .map(({ f, vx, vy }) => {
            const aLaIzq = sx(vx) > W * 0.7;
            return <EtiquetaEquipoSvg key={`r${f.teamId}`} x={sx(vx) + (aLaIzq ? -11 : 11)} y={sy(vy)} nombre={f.equipo} corto anchor={aLaIzq ? "end" : "start"} fontSize={11} fontWeight={700} color={colorMarca(marcaDe(ctx, f))} />;
          })}
      </svg>
      <p className="mt-2 text-[11px] leading-snug text-white/55">
        Cada equipo con lo que hace (derecha, más) y lo que le hacen (arriba, más) a balón parado. Las rayas son las medianas: abajo a la derecha, <span style={{ color: MEJOR }}>el mejor balance</span>; arriba a la izquierda, <span style={{ color: PEOR }}>el peor</span>.
      </p>
    </div>
  );
}

/* 14. Cuándo: por tramos de 15 minutos */
const TRAMOS = ["0-15′", "15-30′", "30-45+′", "45-60′", "60-75′", "75-90+′"];
const tramoDe = (r: Remate) => (r.parte === 1 ? Math.min(2, Math.floor(r.segundo / 900)) : r.parte === 2 ? 3 + Math.min(2, Math.floor(Math.max(0, r.segundo - 2700) / 900)) : -1);

function Cuando({ ctx }: { ctx: Ctx }) {
  const [que, setQue] = useState<"remates" | "goles" | "xG">("remates");
  const { fila, selector } = useFoco(ctx);
  const moderno = ctx.estilo === "moderno";
  if (!fila) return <p className="text-[13px] text-white/60">El Castilla no está en esta población.</p>;
  const porTramo = (f: FilaEq) => {
    const v = [0, 0, 0, 0, 0, 0];
    for (const r of f.lista) {
      const t = tramoDe(r);
      if (t < 0) continue;
      v[t] += que === "remates" ? 1 : que === "goles" ? (r.gol ? 1 : 0) : r.xG;
    }
    const div = ctx.escala === "pp" ? Math.max(1, f.partidos) : 1;
    return v.map((x) => x / div);
  };
  const suyo = porTramo(fila);
  const todos = ctx.filas.map(porTramo);
  const med = TRAMOS.map((_, i) => medianaEq(todos.map((t) => t[i])));
  const max = Math.max(1e-9, ...suyo, ...med);
  const texto = (v: number) => (que === "xG" || ctx.escala === "pp" ? coma(v, 2) : String(Math.round(v)));
  const color = fila.teamId === CASTILLA_OPTA ? ORO : AZUL;
  return (
    <div className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center gap-2" data-sin-captura>
        <Segmented
          ariaLabel="Qué cifra"
          value={que}
          onChange={setQue}
          options={[
            { key: "remates", label: "Remates" },
            { key: "goles", label: "Goles" },
            { key: "xG", label: "xG" },
          ]}
        />
        {selector}
      </div>
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-white/65">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} /> {fila.equipo}
        </span>
        <RayaMediana texto="Mediana de la población" />
      </div>
      <div className="grid grid-cols-6 gap-2 sm:gap-4">
        {TRAMOS.map((t, i) => (
          <div key={t} className="min-w-0" title={`${t}: ${texto(suyo[i])} ${que} ${verbo(ctx.lado)} · mediana ${texto(med[i])}`}>
            <span className="block text-center text-[12px] font-bold tabular-nums text-white">{texto(suyo[i])}</span>
            <span className="relative mt-1 block h-40">
              <span className={`abp-sube absolute inset-x-0 bottom-0 min-h-[2px] ${moderno ? "rounded-t-lg" : ""}`} style={{ height: `${(suyo[i] / max) * 100}%`, background: moderno ? `linear-gradient(180deg, color-mix(in srgb, ${color} 70%, white), ${color})` : color, boxShadow: moderno ? `0 0 14px -4px ${color}` : undefined }} />
              <span className="absolute inset-x-[-4px] border-t-2 border-dashed" style={{ bottom: `${(med[i] / max) * 100}%`, borderColor: tinta(0.7) }} />
            </span>
          </div>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-6 gap-2 border-t border-white/15 pt-1 sm:gap-4">
        {TRAMOS.map((t, i) => (
          <span key={t} className={`text-center text-[11px] tabular-nums ${i === 3 ? "text-white/70" : "text-white/50"}`}>
            {t}
          </span>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-white/55">
        {que === "goles" ? "Goles" : que === "xG" ? "xG" : "Remates"} {verbo(ctx.lado)} a balón parado en cada cuarto de hora (el añadido va con el último tramo de cada parte). La raya, la mediana de la población en ese tramo.
      </p>
    </div>
  );
}

/* 15. Desde dónde: mapa de remates y zonas */
const ZONAS_REMATE: { k: string; nombre: string; es: (r: Remate) => boolean }[] = [
  { k: "pequena", nombre: "Área pequeña", es: (r) => r.x >= 94.2 && r.y >= 36.8 && r.y <= 63.2 },
  { k: "penalti", nombre: "Frente a portería (zona de penalti)", es: (r) => r.x >= 83 && r.y >= 36.8 && r.y <= 63.2 },
  { k: "lateral", nombre: "Área, a los lados", es: (r) => r.x >= 83 && r.y >= 21.1 && r.y <= 78.9 },
  { k: "fuera", nombre: "Fuera del área", es: () => true },
];
const zonaRemate = (r: Remate) => ZONAS_REMATE.find((z) => z.es(r))?.k ?? "fuera";

function DesdeDonde({ ctx }: { ctx: Ctx }) {
  const { fila, selector } = useFoco(ctx);
  const clip = useEnlaceClipOpta();
  if (!fila) return <p className="text-[13px] text-white/60">El Castilla no está en esta población.</p>;
  const todos = ctx.filas.flatMap((f) => f.lista);
  const reparto = (l: Remate[]) => ZONAS_REMATE.map((z) => {
    const de = l.filter((r) => zonaRemate(r) === z.k);
    return { ...z, n: de.length, goles: de.filter((r) => r.gol).length, xG: de.reduce((s, r) => s + r.xG, 0), pct: l.length ? (de.length / l.length) * 100 : 0 };
  });
  const suyo = reparto(fila.lista);
  const pob = reparto(todos);
  const favor = ctx.lado === "favor";
  return (
    <div className="min-w-0">
      {selector && (
        <div className="mb-3" data-sin-captura>
          {selector}
        </div>
      )}
      <div className="grid min-w-0 gap-5 lg:grid-cols-2">
        <div className="min-w-0">
          <CampoOpta vertical mitad ariaLabel={`Remates a balón parado ${favor ? "de" : "contra"} ${fila.equipo}`} maxAlto={440}>
            {(p) => [
              /* 11/12/2026: debajo, el calor de dónde se remata (cada remate pesa su xG), difuminado. */
              <g key="calor" aria-hidden style={{ filter: "blur(18px)" }} opacity={ctx.estilo === "moderno" ? 0.85 : 0.55}>
                {fila.lista.map((r, i) => {
                  const [cx, cy] = p(r.x, r.y);
                  return <circle key={i} cx={cx} cy={cy} r={34 + r.xG * 60} style={{ fill: favor ? ORO : "#E8735F", fillOpacity: 0.12 + Math.min(0.3, r.xG) }} />;
                })}
              </g>,
              ...fila.lista.map((r, i) => {
                const [cx, cy] = p(r.x, r.y);
                const color = r.gol ? SOBRE_CESPED.gol : r.aPuerta ? SOBRE_CESPED.puerta : SOBRE_CESPED.fuera;
                return (
                  <a key={i} href={clip(r, "shots")} target="_blank" rel="noopener noreferrer" style={{ cursor: "pointer" }}>
                    <circle className="abp-aparece" cx={cx} cy={cy} r={6 + Math.sqrt(r.xG) * 22} style={{ fill: color, fillOpacity: r.gol ? 0.95 : 0.7, stroke: "rgba(0,0,0,0.45)", strokeWidth: 1.5, animationDelay: `${Math.min(i, 40) * 15}ms` }}>
                      <title>{`${r.fecha.slice(8, 10)}/${r.fecha.slice(5, 7)} ${r.minuto}′ · ${r.tirador}${favor ? "" : ` (${r.equipo})`} · ${CUERPO[r.cuerpo] ?? r.cuerpo} · xG ${coma(r.xG, 2)}${r.gol ? " · GOL" : ""} · pincha: vídeo`}</title>
                    </circle>
                  </a>
                );
              }),
            ]}
          </CampoOpta>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-white/55">
            <Punto color={SOBRE_CESPED.gol}>Gol</Punto>
            <Punto color={SOBRE_CESPED.puerta}>A puerta</Punto>
            <Punto color={SOBRE_CESPED.fuera}>Fuera o bloqueado</Punto>
            <span>Tamaño: xG del remate · {fila.lista.length} remates</span>
          </p>
        </div>
        <div className="min-w-0 space-y-3">
          <p className="text-[11px] uppercase tracking-wider text-white/45">Qué parte de los remates sale de cada zona</p>
          {suyo.map((z, i) => (
            <div key={z.k} className="min-w-0">
              <p className="flex items-baseline justify-between gap-2 text-[12px]">
                <span className="text-white/80">{z.nombre}</span>
                <span className="tabular-nums text-white/60">
                  {z.n} remates · {z.goles} {z.goles === 1 ? "gol" : "goles"} · {coma(z.xG, 1)} xG
                </span>
              </p>
              <span className="relative mt-1 block h-3 rounded-full" style={{ background: tinta(0.06) }}>
                <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${z.pct}%`, background: fila.teamId === CASTILLA_OPTA ? ORO : AZUL }} />
                <span className="absolute inset-y-[-3px] border-l-2 border-dashed" style={{ left: `${pob[i].pct}%`, borderColor: tinta(0.7) }} title={`Población: ${coma(pob[i].pct, 0)} %`} />
              </span>
              <p className="mt-0.5 text-[11px] tabular-nums text-white/45">
                {coma(z.pct, 0)} % · población {coma(pob[i].pct, 0)} %
              </p>
            </div>
          ))}
          <p className="text-[11px] text-white/50">La raya es la población elegida. {favor ? "Más remates cerca de la portería es mejor." : "Conceder remates lejos es mejor."}</p>
        </div>
      </div>
    </div>
  );
}

/* 16-17. Cómo: con qué se remata y cómo iba el marcador */
function RepartoRemates({ ctx, cats, de, titulo }: { ctx: Ctx; cats: { k: string; t: string; color: string }[]; de: (r: Remate) => string; titulo: string }) {
  const { fila, selector } = useFoco(ctx);
  const moderno = ctx.estilo === "moderno";
  if (!fila) return <p className="text-[13px] text-white/60">El Castilla no está en esta población.</p>;
  const todos = ctx.filas.flatMap((f) => f.lista);
  const lineas = [
    { quien: fila.teamId === CASTILLA_OPTA ? "Castilla" : fila.equipo, l: fila.lista, oro: true },
    { quien: "Población", l: todos, oro: false },
  ];
  return (
    <div className="min-w-0">
      {selector && (
        <div className="mb-3" data-sin-captura>
          {selector}
        </div>
      )}
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-white/65">
        {cats.map((c) => (
          <span key={c.k} className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: c.color }} /> {c.t}
          </span>
        ))}
      </div>
      <p className="mb-1 text-[11px] uppercase tracking-wider text-white/45">{titulo}</p>
      <div className="space-y-2">
        {lineas.map((x) => (
          <div key={x.quien} className="grid grid-cols-[5.5rem_1fr] items-center gap-2 text-[12px]">
            <span className={`truncate ${x.oro ? "font-semibold text-[#C8A96B]" : "text-white/70"}`}>{x.quien}</span>
            <span className={`flex h-7 min-w-0 overflow-hidden ${moderno ? "gap-[2px] rounded-full" : "gap-px"}`} style={{ background: tinta(0.05) }}>
              {x.l.length > 0 &&
                cats.map((c) => {
                  const n = x.l.filter((r) => de(r) === c.k).length;
                  if (!n) return null;
                  const p = (n / x.l.length) * 100;
                  return (
                    <span key={c.k} title={`${x.quien} · ${c.t}: ${n} de ${x.l.length} (${coma(p, 0)} %)`} className="flex h-full items-center justify-center overflow-hidden text-[11px] font-semibold text-black/80" style={{ width: `${p}%`, background: c.color }}>
                      {p >= 10 ? `${coma(p, 0)} %` : ""}
                    </span>
                  );
                })}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-[12px] tabular-nums">
          <thead>
            <tr className="border-b border-white/10 text-[11px] text-white/50">
              <th className="py-1.5 pr-2 font-semibold">{fila.teamId === CASTILLA_OPTA ? "Castilla" : fila.equipo}</th>
              <th className="py-1.5 pr-2 text-right font-semibold">Remates</th>
              <th className="py-1.5 pr-2 text-right font-semibold">Goles</th>
              <th className="py-1.5 pr-2 text-right font-semibold">xG</th>
              <th className="py-1.5 text-right font-semibold">
                A gol<span className="hidden sm:inline"> (población)</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {cats.map((c) => {
              const l = fila.lista.filter((r) => de(r) === c.k);
              const lp = todos.filter((r) => de(r) === c.k);
              const conv = (x: Remate[]) => (x.length ? `${coma((x.filter((r) => r.gol).length / x.length) * 100, 0)} %` : "—");
              return (
                <tr key={c.k} className="border-b border-white/[0.06]">
                  <td className="py-1.5 pr-2 text-white/80">
                    <span className="mr-1.5 inline-block h-2 w-2 rounded-sm" style={{ background: c.color }} />
                    {c.t}
                  </td>
                  <td className="py-1.5 pr-2 text-right text-white/75">{l.length}</td>
                  <td className="py-1.5 pr-2 text-right text-white/75">{l.filter((r) => r.gol).length}</td>
                  <td className="py-1.5 pr-2 text-right text-white/75">{coma(l.reduce((s, r) => s + r.xG, 0), 1)}</td>
                  <td className="py-1.5 text-right text-white/75">
                    {conv(l)} <span className="text-white/40">({conv(lp)})</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const CATS_CUERPO = [
  { k: "Head", t: "Cabeza", color: "#A98BF0" },
  { k: "Right Foot", t: "Pie derecho", color: "#4F8FE8" },
  { k: "Left Foot", t: "Pie izquierdo", color: "#3FBF9B" },
  { k: "otro", t: "Otro", color: "#9AA4AF" },
];
const cuerpoDe = (r: Remate) => (r.cuerpo === "Head" || r.cuerpo === "Right Foot" || r.cuerpo === "Left Foot" ? r.cuerpo : "otro");
const CATS_MARCADOR = (lado: LadoEq) => [
  { k: "Tied", t: "Empatando", color: "#C8A96B" },
  { k: "Ahead", t: lado === "favor" ? "Ganando" : "El rival gana", color: "#3FBF9B" },
  { k: "Behind", t: lado === "favor" ? "Perdiendo" : "El rival pierde", color: "#E8735F" },
  { k: "", t: "Sin dato", color: "#9AA4AF" },
];

/* 18. Quién remata */
function QuienRemata({ ctx }: { ctx: Ctx }) {
  const { fila, selector } = useFoco(ctx);
  const moderno = ctx.estilo === "moderno";
  if (!fila) return <p className="text-[13px] text-white/60">El Castilla no está en esta población.</p>;
  const favor = ctx.lado === "favor";
  const mapa = new Map<string, { tirador: string; equipo: string; remates: number; goles: number; xG: number; cabeza: number; aPuerta: number }>();
  for (const r of fila.lista) {
    const k = `${r.tiradorId || r.tirador}`;
    const t = mapa.get(k) ?? { tirador: r.tirador || "—", equipo: r.equipo, remates: 0, goles: 0, xG: 0, cabeza: 0, aPuerta: 0 };
    t.remates++;
    if (r.gol) t.goles++;
    if (r.aPuerta) t.aPuerta++;
    if (r.cuerpo === "Head") t.cabeza++;
    t.xG += r.xG;
    mapa.set(k, t);
  }
  const lista = [...mapa.values()].sort((a, b) => b.xG - a.xG || b.remates - a.remates).slice(0, 12);
  const max = Math.max(1e-9, ...lista.map((t) => t.xG));
  const color = fila.teamId === CASTILLA_OPTA ? ORO : AZUL;
  if (!lista.length) return <p className="text-[13px] text-white/60">Sin remates con estos filtros.</p>;
  return (
    <div className="min-w-0">
      {selector && (
        <div className="mb-3" data-sin-captura>
          {selector}
        </div>
      )}
      <p className="mb-2 text-[11px] uppercase tracking-wider text-white/45">
        {favor ? `Quién remata de ${fila.equipo}` : `Quién le remata a ${fila.equipo}`} · ordenado por xG
      </p>
      <ol className="space-y-1">
        {lista.map((t) => (
          <li key={`${t.tirador}|${t.equipo}`} className="grid grid-cols-[minmax(0,8.5rem)_1fr] items-center gap-x-2 text-[12px] max-sm:py-0.5 sm:grid-cols-[minmax(0,13rem)_1fr_8rem]" title={`${t.tirador}: ${t.remates} remates (${t.cabeza} de cabeza, ${t.aPuerta} a puerta), ${t.goles} goles, ${coma(t.xG, 2)} xG`}>
            <span className="min-w-0 text-white/85">
              <span className="block truncate">
                {t.tirador}
                {!favor && <span className="ml-1 text-[11px] text-white/40">{t.equipo}</span>}
              </span>
              <span className="block text-[11px] tabular-nums text-white/55 sm:hidden">
                <b className="text-white">{coma(t.xG, 2)}</b> xG · {t.remates} rem. · {t.goles} g
              </span>
            </span>
            <span className="relative block h-4">
              <span className={`abp-crece absolute inset-y-0 left-0 ${moderno ? "rounded-full" : ""}`} style={{ width: `${(t.xG / max) * 100}%`, background: moderno ? `linear-gradient(90deg, color-mix(in srgb, ${color} 45%, transparent), ${color})` : color }} />
              {Array.from({ length: t.goles }, (_, k) => (
                <span key={k} className="absolute top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full border border-black/40" style={{ left: `calc(${(t.xG / max) * 100}% + ${4 + k * 12}px)`, background: SOBRE_CESPED.gol }} />
              ))}
            </span>
            <span className="hidden text-right tabular-nums text-white/75 sm:block">
              <b className="text-white">{coma(t.xG, 2)}</b> xG · {t.remates} rem. · {t.goles} g
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-[11px] text-white/50">La barra es el xG que suma cada jugador; los puntos amarillos, sus goles. Los 12 que más xG suman con estos filtros.</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Portada: la cifra, la frase y la huella de la liga (11/12/2026)    */
/* ------------------------------------------------------------------ */

/*
| El analista: «mejora a nivel de diseño, innovador e impacto visual». Arriba,
| UNA cifra grande (los goles del lado de la pantalla), la frase que se escribe
| sola con lo mejor y lo peor del Castilla, y la «huella»: cada métrica es una
| franja de peor a mejor donde cada equipo de la población es un punto; el
| Castilla en oro, el próximo rival en azul. Se ve de un vistazo dónde está
| frente a todos, sin leer una tabla.
*/

const HUELLA: ClaveEq[] = ["goles", "remates", "aPuerta", "xG", "xGRemate", "conversion"];

/** Puesto del Castilla en una métrica (1 = el mejor del lado). */
function puestoDe(ctx: Ctx, clave: ClaveEq, filas = ctx.filas, favor = ctx.lado === "favor") {
  const nuestra = filas.find((f) => f.teamId === CASTILLA_OPTA);
  if (!nuestra) return null;
  const muestra = filas.map((f) => valor(ctx, f.total, f.partidos, clave));
  const v = valor(ctx, nuestra.total, nuestra.partidos, clave);
  return { v, puesto: 1 + muestra.filter((x) => (favor ? x > v : x < v)).length, de: muestra.length, p: percentilEq(v, muestra, favor), med: medianaEq(muestra) };
}

function Portada({ ctx }: { ctx: Ctx }) {
  const nuestra = ctx.filas.find((f) => f.teamId === CASTILLA_OPTA);
  const moderno = ctx.estilo === "moderno";
  if (!nuestra) return <p className="text-[13px] text-white/60">El Castilla no está en esta población.</p>;
  const favor = ctx.lado === "favor";
  const goles = puestoDe(ctx, "goles")!;
  const filas = HUELLA.map((k) => ({ k, ...puestoDe(ctx, k)! }));
  const ordenadas = [...filas].sort((a, b) => b.p - a.p);
  const mejor = ordenadas[0];
  const peor = ordenadas[ordenadas.length - 1];
  const nombreM = (k: ClaveEq) => metricaEq(k).nombre.toLowerCase();
  const color = colorPercentil(goles.p);
  /* El otro lado, para el balance. */
  const otra = ctx.otras.find((f) => f.teamId === CASTILLA_OPTA);
  const balance = otra ? (favor ? nuestra.total.goles - otra.total.goles : otra.total.goles - nuestra.total.goles) : null;
  return (
    <div className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,19rem)_minmax(0,1fr)]">
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/50">
          Goles {verbo(ctx.lado)}
          {ctx.escala === "pp" ? " por partido" : ""}
        </p>
        <div className="mt-1 flex items-end gap-3">
          <span className="text-[64px] font-black leading-[0.9] tracking-tight text-white sm:text-[76px]" style={moderno ? { textShadow: `0 0 40px color-mix(in srgb, ${color} 45%, transparent)` } : undefined}>
            {fmt(ctx, "goles", goles.v)}
          </span>
          <span className="mb-2 inline-flex items-center rounded-full border px-2.5 py-1 text-[12px] font-bold" style={{ borderColor: color, color }}>
            {goles.puesto}.º de {goles.de}
          </span>
        </div>
        <p className="mt-1 text-[12px] text-white/55">
          {fmt(ctx, "goles", goles.v)} {goles.v === 1 ? "gol" : "goles"} en {fmt(ctx, "remates", valor(ctx, nuestra.total, nuestra.partidos, "remates"))} remates{ctx.escala === "pp" ? " por partido" : ""} · {nuestra.partidos} partidos
        </p>
        <p className="text-[12px] text-white/55">Mediana {fmt(ctx, "goles", goles.med)}{balance != null ? ` · balance ${balance > 0 ? "+" : ""}${balance} entre a favor y en contra` : ""}</p>
        {mejor.k !== peor.k && (
          <p className="mt-3 text-[13.5px] leading-snug text-white/85">
            {/* 27/12/2026 (jueces, fútbol): un puesto por debajo de la mediana no es «lo mejor». */}
            {mejor.p >= 50 ? "Lo mejor" : "Lo menos malo"}, {nombreM(mejor.k)}: <b style={{ color: colorPercentil(mejor.p) }}>{mejor.puesto}.º</b>. Lo peor, {nombreM(peor.k)}: <b style={{ color: colorPercentil(peor.p) }}>{peor.puesto}.º</b>
            {favor ? "" : " (en contra, primero es el que menos concede)"}.
          </p>
        )}
        {(() => {
          /* La orden de trabajo (11/12/2026, los jueces: «muchos gráficos y ninguna conclusión»): volumen frente a calidad del remate. */
          const vol = filas.find((x) => x.k === "remates");
          const cal = filas.find((x) => x.k === "xGRemate");
          const conv = filas.find((x) => x.k === "conversion");
          if (!vol || !cal || !conv) return null;
          /*
          | 27/12/2026 (jueces, fútbol): decía «Remata poco (14.º)» cuando lo peor
          | era la calidad (xG y de remate a gol, 20.º). Manda la métrica con peor
          | percentil: si es el volumen, volumen; si es la calidad, calidad.
          */
          const malaCalidad = Math.min(cal.p, conv.p) < 35;
          const peorEsVolumen = vol.p < 35 && vol.p <= Math.min(cal.p, conv.p);
          const texto = favor
            ? peorEsVolumen
              ? `Remata poco (${vol.puesto}.º): más gente y más llegada al área en cada saque`
              : malaCalidad
                ? `Remata desde mal sitio o sin acierto (xG por remate ${cal.puesto}.º, de remate a gol ${conv.puesto}.º): trabajar el primer contacto y el ataque al hueco`
                : `Remata y con calidad: mantener la rutina y variar el lanzamiento`
            : peorEsVolumen
              ? `Le rematan mucho (${vol.puesto}.º): ganar el primer contacto y vigilar el rechace`
              : malaCalidad
                ? `Le rematan desde buen sitio (xG por remate ${cal.puesto}.º): cerrar el área pequeña y el punto de penalti`
                : `Concede pocos remates y lejos: mantener la organización`;
          return (
            <div className="mt-3 rounded-xl border px-3 py-2 text-[12.5px] leading-snug text-white" style={{ borderColor: `color-mix(in srgb, ${ORO} 45%, transparent)`, background: `color-mix(in srgb, ${ORO} 9%, transparent)` }}>
              <span className="block text-[11px] font-bold uppercase tracking-[0.16em]" style={{ color: ORO }}>
                Qué trabajar
              </span>
              {texto}.{" "}
              <a href="/abp-informe" data-sin-captura className="whitespace-nowrap font-semibold underline decoration-white/30 underline-offset-2 hover:decoration-white">
                Informe de ABP →
              </a>
            </div>
          );
        })()}
        {(() => {
          /* El próximo rival a un toque (11/12/2026, marketing: «el área no enlaza al ABP del próximo rival»). */
          const prox = ctx.proximo ? (ctx.filas.find((f) => f.teamId === ctx.proximo) ?? ctx.otras.find((f) => f.teamId === ctx.proximo)) : null;
          if (!prox) return null;
          const eq = encodeURIComponent(prox.equipo);
          return (
            <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-white/60" data-sin-captura>
              <span className="inline-flex items-center gap-1.5 font-semibold text-white/80">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: AZUL }} /> {prox.equipo}
              </span>
              <a href={`/scout-rival-abp?equipo=${eq}`} className="underline decoration-white/25 underline-offset-2 hover:text-white">Su balón parado</a>
              <a href="/abp-microciclo" className="underline decoration-white/25 underline-offset-2 hover:text-white">Microciclo de ABP</a>
              <a href={`/laboratorio/jugadores-rival?equipo=${eq}`} className="underline decoration-white/25 underline-offset-2 hover:text-white">Sus jugadores en vídeo</a>
            </p>
          );
        })()}
      </div>

      <div className="min-w-0">
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-y-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-white/40">
          <span>← Peor</span>
          <span className="order-last flex w-full flex-wrap items-center gap-3 normal-case tracking-normal sm:order-none sm:w-auto">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: ORO }} /> Castilla
            </span>
            {ctx.proximo && (
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: AZUL }} /> Próximo rival
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full" style={{ background: tinta(0.35) }} /> Resto
            </span>
          </span>
          <span>Mejor →</span>
        </div>
        <ul className="space-y-1.5">
          {filas.map((fl) => {
            const muestra = ctx.filas.map((f) => ({ f, val: valor(ctx, f.total, f.partidos, fl.k) }));
            const vals = muestra.map((m) => m.val);
            return (
              <li key={fl.k} className="grid min-w-0 grid-cols-[1fr_3.4rem] items-center gap-x-2 sm:grid-cols-[minmax(0,9rem)_1fr_3.6rem]">
                <span className="col-span-2 truncate text-[11.5px] text-white/70 sm:col-span-1">{metricaEq(fl.k).nombre}</span>
                <span className="relative block h-7 overflow-visible rounded-full" style={{ background: moderno ? `linear-gradient(90deg, color-mix(in srgb, ${PEOR} 16%, transparent), color-mix(in srgb, ${MEDIO} 10%, transparent) 50%, color-mix(in srgb, ${MEJOR} 16%, transparent))` : tinta(0.04) }}>
                  <span className="absolute inset-y-1 left-1/2 border-l border-dashed" style={{ borderColor: tinta(0.25) }} />
                  {muestra.map(({ f, val }, i) => {
                    const p = percentilEq(val, vals, favor);
                    const m = marcaDe(ctx, f);
                    if (m === "nosotros" || m === "proximo") return null;
                    const dy = ((i * 37) % 9) - 4;
                    const elegido = m === "elegido";
                    /* Se toca (móvil y tableta, donde no hay ratón): elige el equipo para todos los gráficos (11/12/2026). */
                    return (
                      <button
                        key={f.teamId}
                        type="button"
                        onClick={() => ctx.elige(f.teamId)}
                        aria-label={`${f.equipo}: ${fmt(ctx, fl.k, val)}`}
                        title={`${f.equipo}: ${fmt(ctx, fl.k, val)}`}
                        className={`absolute top-1/2 grid h-6 w-4 -translate-x-1/2 -translate-y-1/2 place-items-center ${elegido ? "z-10" : ""}`}
                        style={{ left: `${3 + p * 0.94}%`, marginTop: elegido ? 0 : dy }}
                      >
                        <span className={`block rounded-full ${elegido ? "h-3.5 w-3.5 border-2" : "h-2 w-2"}`} style={elegido ? { background: tinta(0.92), borderColor: "var(--rmcf-surface, #0F151C)", boxShadow: `0 0 0 2px ${tinta(0.92)}` } : { background: tinta(0.35) }} />
                      </button>
                    );
                  })}
                  {muestra
                    .filter(({ f }) => marcaDe(ctx, f) === "proximo")
                    .map(({ f, val }) => (
                      <span key={f.teamId} className="absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2" title={`${f.equipo}: ${fmt(ctx, fl.k, val)}`} style={{ left: `${3 + percentilEq(val, vals, favor) * 0.94}%`, background: AZUL, borderColor: "var(--rmcf-surface, #0F151C)" }} />
                    ))}
                  <span
                    className="absolute top-1/2 h-[18px] w-[18px] -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
                    title={`Castilla: ${fmt(ctx, fl.k, fl.v)} · ${fl.puesto}.º de ${fl.de}`}
                    style={{ left: `${3 + fl.p * 0.94}%`, background: ORO, borderColor: "var(--rmcf-surface, #0F151C)", boxShadow: moderno ? `0 0 16px ${ORO}` : undefined }}
                  />
                </span>
                <span className="text-right text-[12px] font-bold text-white">
                  {fmt(ctx, fl.k, fl.v)}
                  <span className="block text-[11px] font-semibold" style={{ color: colorPercentil(fl.p) }}>
                    {fl.puesto}.º
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
        {(() => {
          const el = ctx.elegido ? ctx.filas.find((f) => f.teamId === ctx.elegido && marcaDe(ctx, f) === "elegido") : null;
          if (!el) return null;
          return (
            <div className="mt-2 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-white/15 bg-white/[0.05] px-3 py-2 text-[12px]">
              <span className="h-3 w-3 shrink-0 rounded-full border-2" style={{ background: tinta(0.92), borderColor: "var(--rmcf-surface, #0F151C)", boxShadow: `0 0 0 2px ${tinta(0.92)}` }} />
              <b className="text-white">{el.equipo}</b>
              {HUELLA.map((k) => {
                const x = puestoDe(ctx, k, ctx.filas.map((f) => (f.teamId === el.teamId ? { ...f, teamId: CASTILLA_OPTA } : f.teamId === CASTILLA_OPTA ? { ...f, teamId: "_castilla" } : f)));
                return x ? (
                  <span key={k} className="tabular-nums text-white/60">
                    {metricaEq(k).corto} <b className="text-white">{fmt(ctx, k, x.v)}</b> <span style={{ color: colorPercentil(x.p) }}>{x.puesto}.º</span>
                  </span>
                ) : null;
              })}
              <button type="button" onClick={() => ctx.elige(el.teamId)} data-sin-captura className="ml-auto min-h-8 rounded-lg px-2 text-white/55 hover:text-white">
                Quitar
              </button>
            </div>
          );
        })()}
        <p className="mt-1.5 text-[11px] text-white/45">Cada punto, un equipo de la población, colocado por su percentil{favor ? "" : " (en contra, a la derecha el que menos concede)"}. Toca un punto para ver quién es y resaltarlo en todos los gráficos.</p>
      </div>
    </div>
  );
}

/** El puesto del Castilla en una métrica, en una pastilla para la cabecera de un bloque plegado. */
function ChipPuesto({ ctx, clave, rotulo }: { ctx: Ctx; clave: ClaveEq; rotulo?: string }) {
  const x = puestoDe(ctx, clave);
  if (!x) return null;
  const c = colorPercentil(x.p);
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold" style={{ borderColor: `color-mix(in srgb, ${c} 55%, transparent)`, color: c }} title={`Castilla: ${fmt(ctx, clave, x.v)} · ${x.puesto}.º de ${x.de} (mediana ${fmt(ctx, clave, x.med)})`}>
      <span className="text-white/80">{rotulo ?? metricaEq(clave).corto}</span> {fmt(ctx, clave, x.v)} · {x.puesto}.º
    </span>
  );
}

/* ------------------------------------------------------------------ */
/*  El bloque                                                          */
/* ------------------------------------------------------------------ */

/* Las barras crecen desde su base al abrirse y los puntos aparecen (11/12/2026); sin movimiento si el aparato lo pide. En la foto, ya acabadas (globals.css, data-capturando). */
const CSS_ANIMA = `
@keyframes abp-crece { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@keyframes abp-sube { from { transform: scaleY(0); } to { transform: scaleY(1); } }
@keyframes abp-aparece { from { opacity: 0; transform: scale(.4); } to { opacity: 1; transform: scale(1); } }
.abp-crece { transform-origin: left center; animation: abp-crece .8s cubic-bezier(.2,.75,.2,1) both; }
.abp-crece-der { transform-origin: right center; animation: abp-crece .8s cubic-bezier(.2,.75,.2,1) both; }
.abp-sube { transform-origin: bottom center; animation: abp-sube .8s cubic-bezier(.2,.75,.2,1) both; }
.abp-aparece { animation: abp-aparece .6s cubic-bezier(.2,.75,.2,1) both; transform-box: fill-box; transform-origin: center; }
@media (prefers-reduced-motion: reduce) { .abp-crece, .abp-crece-der, .abp-sube, .abp-aparece { animation: none; } }
`;

const SECCIONES = ["dosLados", "goles", "remates", "xg", "balance", "rematesGoles", "golesXg", "embudo", "peligro", "cuando", "donde", "cuerpo", "marcador", "quien", "todo", "cara", "partidos", "reparto"] as const;
type ClaveSeccion = (typeof SECCIONES)[number];

export function AbpEquipoAEquipo({ lado }: { lado: LadoEq }) {
  const { docs, cargando } = useDocsOpta<[TablaOpta, TablaOpta, TablaOpta, TablaOpta]>(DOCS_OPTA.remates, DOCS_OPTA.partidos, DOCS_OPTA.jugadores, DOCS_OPTA.castilla);
  const [rematesT, partidosT, jugadoresT, castillaT] = docs;
  const [estilo] = useEstiloGrafico();
  /* 11/12/2026: los mandos son los comunes de la pestaña (components/abp/FiltrosAbpOpta.tsx); sin penaltis por defecto. */
  const { f: filtros } = useFiltrosAbp();
  const { poblacion, escala } = filtros;
  const [abiertas, setAbiertas] = useState<Set<ClaveSeccion>>(() => new Set<ClaveSeccion>(["dosLados", "goles", "balance"]));
  const [elegido, setElegido] = useState<string | null>(null);
  const proximoNombre = useProximoRival();
  const cabeceraRef = useRef<HTMLDivElement>(null);

  const remates = useMemo(() => rematesDe(rematesT, pistaDe(aObjetos(jugadoresT), aObjetos(castillaT))), [rematesT, jugadoresT, castillaT]);
  const tipos = useMemo<TipoAbpEq[]>(() => tiposDe(filtros), [filtros]);
  const opciones = useMemo(() => ({ ventana: filtros.ventana, admite: admiteRemate(filtros) }), [filtros]);
  const todas = useMemo(() => filasAbpEquipos(remates, partidosT, lado, tipos, nombreDe, opciones), [remates, partidosT, lado, tipos, opciones]);
  const todasOtras = useMemo(() => filasAbpEquipos(remates, partidosT, lado === "favor" ? "contra" : "favor", tipos, nombreDe, opciones), [remates, partidosT, lado, tipos, opciones]);
  const grupoNuestro = todas.find((f) => f.teamId === CASTILLA_OPTA)?.grupo ?? null;
  const enPoblacion = (l: FilaEq[]) => (poblacion === "grupo" && grupoNuestro != null ? l.filter((f) => f.grupo === grupoNuestro) : l);
  const filas = useMemo(() => enPoblacion(todas), [todas, poblacion, grupoNuestro]); // eslint-disable-line react-hooks/exhaustive-deps
  const otras = useMemo(() => enPoblacion(todasOtras), [todasOtras, poblacion, grupoNuestro]); // eslint-disable-line react-hooks/exhaustive-deps
  const proximo = useMemo(() => (proximoNombre ? casaEquipo(proximoNombre, todas.map((f) => ({ teamId: f.teamId, equipo: f.equipo }))) : null), [proximoNombre, todas]);

  if (cargando) {
    return (
      <div className="space-y-3" role="status" aria-live="polite">
        <p className="text-[13px] text-white/60">Leyendo cada remate a balón parado de la categoría…</p>
        <div className="h-48 animate-pulse rounded-2xl bg-white/[0.06]" />
      </div>
    );
  }
  if (filas.length < 2) return null;

  const ctx: Ctx = { lado, filas, otras, escala, estilo, proximo, elegido, elige: (id) => setElegido((e) => (e === id ? null : id)), tipos };
  const v = verbo(lado);
  const favor = lado === "favor";
  const toggle = (k: ClaveSeccion) =>
    setAbiertas((s) => {
      const n = new Set(s);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  const todasAbiertas = abiertas.size === SECCIONES.length;
  const pie = textoFiltros(filtros);
  const sec = (k: ClaveSeccion) => ({ abierta: abiertas.has(k), onToggle: () => toggle(k), estilo, pie, lado });
  const elegidoNombre = elegido ? filas.find((f) => f.teamId === elegido)?.equipo : null;
  let n = 0;
  const num = () => ++n;

  return (
    <section className="abp-def min-w-0 space-y-4" aria-label={`El balón parado ${v}, equipo a equipo`}>
      <style>{CSS_TIPOS_ABP + CSS_ANIMA}</style>
      <div
        ref={cabeceraRef}
        className={`min-w-0 rounded-2xl border border-white/10 px-4 py-4 sm:px-5 ${estilo === "moderno" ? "" : "bg-white/[0.02]"}`}
        style={estilo === "moderno" ? { background: `radial-gradient(90% 120% at 100% 0%, color-mix(in srgb, ${ORO} 16%, transparent), transparent 55%), linear-gradient(135deg, rgb(var(--rmcf-ink-rgb) / 0.06), rgb(var(--rmcf-ink-rgb) / 0.015))` } : undefined}
      >
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#C8A96B]">Opta · equipo a equipo</p>
            <h2 className={`${estilo === "moderno" ? "text-xl sm:text-2xl" : "text-lg"} font-bold text-white`}>El balón parado {v}, en la categoría</h2>
            <p className="mt-0.5 text-[12px] text-white/55">
              {favor ? "Goles, remates y xG que hace cada equipo" : "Goles, remates y xG que concede cada equipo"} a balón parado · {filas.length} equipos
              {elegidoNombre ? ` · elegido: ${elegidoNombre}` : ""}
            </p>
          </div>
          <div className="flex min-w-0 flex-wrap items-center gap-2" data-sin-captura>
            <SelectorEstilo />
            <SelectorModoEquipo />
            <BotonImagen objetivo={cabeceraRef} nombre={`ABP ${v} - cifras del Castilla`} />
            <button
              type="button"
              onClick={() => setAbiertas(todasAbiertas ? new Set() : new Set(SECCIONES))}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-white/10 px-3 text-[12px] text-white/75 hover:bg-white/[0.05]"
            >
              {todasAbiertas ? <ChevronsDownUp size={14} aria-hidden /> : <ChevronsUpDown size={14} aria-hidden />}
              {todasAbiertas ? "Plegar todo" : "Desplegar todo"}
            </button>
          </div>
        </div>
        <div className="mt-4">
          <Portada ctx={ctx} />
        </div>
        <p className="mt-2 text-[11px] text-white/40">Opta · {pie}</p>
      </div>

      <div className="grid min-w-0 grid-cols-1 items-start gap-4 xl:grid-cols-2">
      <Seccion numero={num()} titulo="El Castilla, a favor y en contra" detalle="Lo que hace y lo que le hacen, frente a frente y con su puesto" chip={<ChipPuesto ctx={ctx} clave="xG" rotulo="xG" />} {...sec("dosLados")}>
        <CastillaDosLados ctx={ctx} />
      </Seccion>
      <Seccion numero={num()} titulo={`Goles ${v}`} detalle="Por equipo y por tipo de saque, con la mediana" chip={<ChipPuesto ctx={ctx} clave="goles" />} {...sec("goles")}>
        <BarrasPorTipo ctx={ctx} clave="goles" />
      </Seccion>
      <Seccion numero={num()} titulo={`Remates ${v}`} detalle="Por equipo y por tipo de saque, con la mediana" chip={<ChipPuesto ctx={ctx} clave="remates" />} {...sec("remates")}>
        <BarrasPorTipo ctx={ctx} clave="remates" />
      </Seccion>
      <Seccion numero={num()} titulo={`Goles esperados (xG) ${v}`} detalle="Lo que valen las ocasiones, por tipo de saque" chip={<ChipPuesto ctx={ctx} clave="xG" />} {...sec("xg")}>
        <BarrasPorTipo ctx={ctx} clave="xG" />
      </Seccion>
      <Seccion numero={num()} titulo="Balance de la categoría" detalle="Lo que crea cada equipo frente a lo que concede, en un mapa" {...sec("balance")}>
        <Balance ctx={ctx} />
      </Seccion>
      <Seccion numero={num()} titulo="Remates y goles, juntos" detalle="Un punto por equipo: cuántos remates y cuántos goles" chip={<ChipPuesto ctx={ctx} clave="aPuerta" />} {...sec("rematesGoles")}>
        <Dispersion
          ctx={ctx}
          x="remates"
          y="goles"
          rotulos={favor ? { bueno: "remata mucho y marca mucho", malo: "remata poco y marca poco" } : { bueno: "concede pocos remates y pocos goles", malo: "concede muchos remates y muchos goles" }}
        />
      </Seccion>
      <Seccion numero={num()} titulo="Goles frente a xG" detalle={favor ? "¿Marca lo que dicen sus ocasiones?" : "¿Encaja lo que valen las ocasiones que concede?"} chip={<ChipPuesto ctx={ctx} clave="golesXG" />} {...sec("golesXg")}>
        <Dispersion ctx={ctx} x="xG" y="goles" diagonal rotulos={{ bueno: "", malo: "" }} />
      </Seccion>
      <Seccion numero={num()} titulo="Del remate al gol" detalle="Remates, a puerta y goles de cada equipo, uno dentro de otro" chip={<ChipPuesto ctx={ctx} clave="conversion" />} {...sec("embudo")}>
        <Embudo ctx={ctx} />
      </Seccion>
      <Seccion numero={num()} titulo="Peligro de cada remate" detalle="xG por remate: desde dónde y cómo se remata" chip={<ChipPuesto ctx={ctx} clave="xGRemate" />} {...sec("peligro")}>
        <PeligroPorRemate ctx={ctx} />
      </Seccion>
      <Seccion numero={num()} titulo="Cuándo" detalle="Por cuartos de hora, frente a la mediana" {...sec("cuando")}>
        <Cuando ctx={ctx} />
      </Seccion>
      <Seccion numero={num()} titulo="Desde dónde" detalle="Mapa de cada remate (pincha: vídeo) y reparto por zonas frente a la población" {...sec("donde")}>
        <DesdeDonde ctx={ctx} />
      </Seccion>
      <Seccion numero={num()} titulo="Con qué se remata" detalle="Cabeza, pie derecho o izquierdo, y cuánto acaba en gol" chip={<ChipPuesto ctx={ctx} clave="cabeza" />} {...sec("cuerpo")}>
        <RepartoRemates ctx={ctx} cats={CATS_CUERPO} de={cuerpoDe} titulo={`Remates ${v}, por parte del cuerpo`} />
      </Seccion>
      <Seccion numero={num()} titulo="Según el marcador" detalle="Cómo iba el partido en cada remate" {...sec("marcador")}>
        <RepartoRemates ctx={ctx} cats={CATS_MARCADOR(lado)} de={(r) => r.marcador} titulo={`Remates ${v}, por cómo iba el marcador`} />
      </Seccion>
      <Seccion numero={num()} titulo={favor ? "Quién remata" : "Quién nos remata"} detalle="Los jugadores con más xG, sus remates y sus goles" {...sec("quien")}>
        <QuienRemata ctx={ctx} />
      </Seccion>
      <Seccion numero={num()} titulo="Todo junto" detalle="Las ocho cifras de cada equipo, con el color de su percentil" {...sec("todo")}>
        <TodoJunto ctx={ctx} />
      </Seccion>
      <Seccion numero={num()} titulo="Cara a cara" detalle="El Castilla y el próximo rival (o el equipo que pinches) frente a la mediana" {...sec("cara")}>
        <CaraACara ctx={ctx} />
      </Seccion>
      <Seccion numero={num()} titulo="Partido a partido" detalle={`xG, goles y remates ${v} en cada partido`} {...sec("partidos")}>
        <PartidoAPartido ctx={ctx} />
      </Seccion>
      <Seccion numero={num()} titulo="De qué saque sale" detalle="El reparto por tipo de saque: el Castilla frente a todos" {...sec("reparto")}>
        <Reparto ctx={ctx} />
      </Seccion>
      </div>

      <p className="text-[11px] text-white/45">
        Opta, evento a evento: cada remate con jugada de córner, falta lateral, falta directa, saque de banda{filtros.penaltis === "con" ? " o penalti" : " (los penaltis, fuera salvo que se pidan arriba)"}. Los autogoles no son remates y no entran.
      </p>
    </section>
  );
}
