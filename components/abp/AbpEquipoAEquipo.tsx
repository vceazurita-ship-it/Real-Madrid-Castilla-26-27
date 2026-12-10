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

import { useMemo, useState, type ReactNode } from "react";
import { ChevronDown, ChevronsDownUp, ChevronsUpDown } from "lucide-react";

import { COLOR_TIPO_ABP, CSS_TIPOS_ABP } from "@/components/data/AbpDefensivoEquipos";
import { useAncho } from "@/components/scout-liga/comun";
import { EtiquetaEquipo, EtiquetaEquipoSvg, SelectorModoEquipo } from "@/components/data/visual/EtiquetaEquipo";
import { SelectorEstilo, useEstiloGrafico, type EstiloGrafico } from "@/components/data/visual/EstiloGrafico";
import { Segmented } from "@/components/abp/ui";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { useProximoRival } from "@/hooks/useAbpLigas";
import { aObjetos, CASTILLA_OPTA, DOCS_OPTA, type TablaOpta } from "@/lib/opta";
import { casaEquipo, pistaDe, rematesDe } from "@/lib/opta-eventos";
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

type Poblacion = "grupo" | "todos";
type Escala = "total" | "pp";

/** Lo que comparten todas las visualizaciones. */
type Ctx = {
  lado: LadoEq;
  filas: FilaEq[];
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

function BotonPenaltis({ valor: v, onChange }: { valor: "con" | "sin"; onChange: (v: "con" | "sin") => void }) {
  return (
    <Segmented
      ariaLabel="Con o sin penaltis"
      value={v}
      onChange={onChange}
      options={[
        { key: "con", label: "Con penaltis" },
        { key: "sin", label: "Sin penaltis" },
      ]}
    />
  );
}

function Seccion({
  numero,
  titulo,
  detalle,
  abierta,
  onToggle,
  penaltis,
  onPenaltis,
  estilo,
  children,
}: {
  numero: number;
  titulo: string;
  detalle: string;
  abierta: boolean;
  onToggle: () => void;
  penaltis: "con" | "sin";
  onPenaltis: (v: "con" | "sin") => void;
  estilo: EstiloGrafico;
  children: ReactNode;
}) {
  const moderno = estilo === "moderno";
  return (
    <section
      className={`min-w-0 overflow-hidden rounded-2xl border ${moderno ? "border-white/10 bg-gradient-to-br from-white/[0.06] to-white/[0.015] shadow-[0_10px_30px_-18px_rgba(0,0,0,0.6)]" : "border-white/10 bg-white/[0.02]"}`}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-5">
        <button type="button" onClick={onToggle} aria-expanded={abierta} className="flex min-w-[min(100%,16rem)] flex-1 items-center gap-3 text-left">
          <span
            className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-[12px] font-bold tabular-nums ${moderno ? "text-black" : "border border-white/20 text-white/70"}`}
            style={moderno ? { background: `linear-gradient(135deg, ${ORO}, #E9D3A0)` } : undefined}
          >
            {numero}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-white">{titulo}</span>
            <span className="block text-[11px] leading-snug text-white/50">{detalle}</span>
          </span>
          <ChevronDown size={16} className={`shrink-0 text-white/50 transition-transform ${abierta ? "rotate-180" : ""}`} aria-hidden />
        </button>
        {abierta && <BotonPenaltis valor={penaltis} onChange={onPenaltis} />}
      </div>
      {abierta && <div className="min-w-0 border-t border-white/10 p-4 sm:p-5">{children}</div>}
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
      <p className="mb-1 grid grid-cols-[minmax(0,7rem)_1fr_3rem] gap-2 text-[10px] uppercase tracking-wider text-white/35 sm:grid-cols-[minmax(0,10.5rem)_1fr_4.5rem]">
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
                  <span className={`absolute inset-y-0 left-0 flex ${moderno ? "gap-[2px]" : "gap-px"}`} style={{ width: `${(total / max) * 100}%` }}>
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
          <text key={`mx${v}`} x={sx(v)} y={H - abajo + 14} textAnchor="middle" fontSize={10} style={{ fill: tinta(0.5) }}>
            {marcaTexto(v)}
          </text>
        ))}
        {(diagonal ? marcasRedondas(maxY, 4, false) : ticksY).map((v) => (
          <text key={`my${v}`} x={izq - 6} y={sy(v) + 3} textAnchor="end" fontSize={10} style={{ fill: tinta(0.5) }}>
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
                      className={`absolute left-0 ${moderno ? "rounded-full" : ""}`}
                      style={{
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
          <tr className="text-[10px] uppercase tracking-wider text-white/45">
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
                <td className={`sticky left-0 z-10 max-w-[10rem] bg-[var(--rmcf-surface,var(--background))] px-2 py-1 ${mk === "nosotros" ? "shadow-[inset_3px_0_0_#C8A96B]" : mk === "proximo" ? "shadow-[inset_3px_0_0_#4F8FE8]" : ""}`}>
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
            <text x={izq - 5} y={sy(v) + 3} textAnchor="end" fontSize={10} style={{ fill: tinta(0.5) }}>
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
              <text x={cx} y={H - abajo + 13} textAnchor="middle" fontSize={10} style={{ fill: tinta(0.7) }}>
                {p.cuenta.remates}
              </text>
              {(serie.length <= 20 || i % 2 === 0) && (
                <text x={cx} y={H - abajo + 27} textAnchor="middle" fontSize={9} style={{ fill: tinta(0.45) }}>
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
                                className="flex h-full items-center justify-center overflow-hidden text-[10px] font-semibold text-black/80"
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
/*  Cabecera: las cifras del Castilla                                  */
/* ------------------------------------------------------------------ */

function Cabecera({ ctx }: { ctx: Ctx }) {
  const nuestra = ctx.filas.find((f) => f.teamId === CASTILLA_OPTA);
  if (!nuestra) return null;
  const moderno = ctx.estilo === "moderno";
  const favor = ctx.lado === "favor";
  const claves: ClaveEq[] = ["goles", "remates", "xG", "xGRemate"];
  return (
    <div className="grid min-w-0 grid-cols-2 gap-2 md:grid-cols-4">
      {claves.map((k) => {
        const muestra = ctx.filas.map((f) => valor(ctx, f.total, f.partidos, k));
        const v = valor(ctx, nuestra.total, nuestra.partidos, k);
        const p = percentilEq(v, muestra, favor);
        const puesto = 1 + muestra.filter((x) => (favor ? x > v : x < v)).length;
        const c = colorPercentil(p);
        return (
          <div
            key={k}
            className={`relative min-w-0 overflow-hidden rounded-2xl border px-3 py-3 ${moderno ? "border-white/10" : "border-white/10 bg-white/[0.02]"}`}
            style={moderno ? { background: `radial-gradient(120% 140% at 0% 0%, color-mix(in srgb, ${c} 22%, transparent), transparent 60%), rgb(var(--rmcf-ink-rgb) / 0.03)` } : undefined}
          >
            <p className="text-[11px] leading-snug text-white/55">
              {metricaEq(k).nombre} {verbo(ctx.lado)}
              {ctx.escala === "pp" && metricaEq(k).porPartido ? " / partido" : ""}
            </p>
            <p className={`${moderno ? "text-3xl" : "text-xl"} mt-0.5 font-bold tabular-nums text-white`}>{fmt(ctx, k, v)}</p>
            <p className="mt-1 text-[11px] tabular-nums" style={{ color: c }}>
              {puesto}.º de {muestra.length} · mediana {fmt(ctx, k, medianaEq(muestra))}
            </p>
            <span className="mt-2 block h-1.5 overflow-hidden rounded-full" style={{ background: tinta(0.08) }}>
              <span className="block h-full rounded-full" style={{ width: `${Math.max(4, p)}%`, background: moderno ? `linear-gradient(90deg, color-mix(in srgb, ${c} 50%, transparent), ${c})` : c }} />
            </span>
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  El bloque                                                          */
/* ------------------------------------------------------------------ */

const SECCIONES = ["goles", "remates", "xg", "rematesGoles", "golesXg", "embudo", "peligro", "todo", "cara", "partidos", "reparto"] as const;
type ClaveSeccion = (typeof SECCIONES)[number];

export function AbpEquipoAEquipo({ lado }: { lado: LadoEq }) {
  const { docs, cargando } = useDocsOpta<[TablaOpta, TablaOpta, TablaOpta, TablaOpta]>(DOCS_OPTA.remates, DOCS_OPTA.partidos, DOCS_OPTA.jugadores, DOCS_OPTA.castilla);
  const [rematesT, partidosT, jugadoresT, castillaT] = docs;
  const [estilo] = useEstiloGrafico();
  const [poblacion, setPoblacion] = useState<Poblacion>("grupo");
  const [escala, setEscala] = useState<Escala>("total");
  const [penaltis, setPenaltis] = useState<"con" | "sin">("con");
  const [abiertas, setAbiertas] = useState<Set<ClaveSeccion>>(() => new Set<ClaveSeccion>(["goles", "rematesGoles"]));
  const [elegido, setElegido] = useState<string | null>(null);
  const proximoNombre = useProximoRival();

  const remates = useMemo(() => rematesDe(rematesT, pistaDe(aObjetos(jugadoresT), aObjetos(castillaT))), [rematesT, jugadoresT, castillaT]);
  const tipos = useMemo<TipoAbpEq[]>(() => TIPOS_ABP_EQ.map((x) => x.t).filter((t) => penaltis === "con" || t !== "penalti"), [penaltis]);
  const todas = useMemo(() => filasAbpEquipos(remates, partidosT, lado, tipos, nombreDe), [remates, partidosT, lado, tipos]);
  const grupoNuestro = todas.find((f) => f.teamId === CASTILLA_OPTA)?.grupo ?? null;
  const filas = useMemo(() => (poblacion === "grupo" && grupoNuestro != null ? todas.filter((f) => f.grupo === grupoNuestro) : todas), [todas, poblacion, grupoNuestro]);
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

  const ctx: Ctx = { lado, filas, escala, estilo, proximo, elegido, elige: (id) => setElegido((e) => (e === id ? null : id)), tipos };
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
  const comun = { abierta: false, penaltis, onPenaltis: setPenaltis, estilo };
  const sec = (k: ClaveSeccion) => ({ ...comun, abierta: abiertas.has(k), onToggle: () => toggle(k) });
  const elegidoNombre = elegido ? filas.find((f) => f.teamId === elegido)?.equipo : null;

  return (
    <section className="abp-def min-w-0 space-y-4" aria-label={`El balón parado ${v}, equipo a equipo`}>
      <style>{CSS_TIPOS_ABP}</style>
      <div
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
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <SelectorEstilo />
            <SelectorModoEquipo />
          </div>
        </div>
        <div className="mt-3 flex min-w-0 flex-wrap items-center gap-2">
          <Segmented
            ariaLabel="Con qué equipos"
            value={poblacion}
            onChange={setPoblacion}
            options={[
              { key: "grupo", label: "Su grupo" },
              { key: "todos", label: "Toda la categoría" },
            ]}
          />
          <Segmented
            ariaLabel="Total o por partido"
            value={escala}
            onChange={setEscala}
            options={[
              { key: "total", label: "Total" },
              { key: "pp", label: "Por partido" },
            ]}
          />
          <BotonPenaltis valor={penaltis} onChange={setPenaltis} />
          <button
            type="button"
            onClick={() => setAbiertas(todasAbiertas ? new Set() : new Set(SECCIONES))}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 px-3 py-2 text-[12px] text-white/75 hover:bg-white/[0.05]"
          >
            {todasAbiertas ? <ChevronsDownUp size={14} aria-hidden /> : <ChevronsUpDown size={14} aria-hidden />}
            {todasAbiertas ? "Plegar todo" : "Desplegar todo"}
          </button>
        </div>
        <div className="mt-4">
          <Cabecera ctx={ctx} />
        </div>
      </div>

      <Seccion numero={1} titulo={`Goles ${v}`} detalle="Por equipo y por tipo de saque, con la mediana" {...sec("goles")}>
        <BarrasPorTipo ctx={ctx} clave="goles" />
      </Seccion>
      <Seccion numero={2} titulo={`Remates ${v}`} detalle="Por equipo y por tipo de saque, con la mediana" {...sec("remates")}>
        <BarrasPorTipo ctx={ctx} clave="remates" />
      </Seccion>
      <Seccion numero={3} titulo={`Goles esperados (xG) ${v}`} detalle="Lo que valen las ocasiones, por tipo de saque" {...sec("xg")}>
        <BarrasPorTipo ctx={ctx} clave="xG" />
      </Seccion>
      <Seccion numero={4} titulo="Remates y goles, juntos" detalle="Un punto por equipo: cuántos remates y cuántos goles" {...sec("rematesGoles")}>
        <Dispersion
          ctx={ctx}
          x="remates"
          y="goles"
          rotulos={favor ? { bueno: "remata mucho y marca mucho", malo: "remata poco y marca poco" } : { bueno: "concede pocos remates y pocos goles", malo: "concede muchos remates y muchos goles" }}
        />
      </Seccion>
      <Seccion numero={5} titulo="Goles frente a xG" detalle={favor ? "¿Marca lo que dicen sus ocasiones?" : "¿Encaja lo que valen las ocasiones que concede?"} {...sec("golesXg")}>
        <Dispersion ctx={ctx} x="xG" y="goles" diagonal rotulos={{ bueno: "", malo: "" }} />
      </Seccion>
      <Seccion numero={6} titulo="Del remate al gol" detalle="Remates, a puerta y goles de cada equipo, uno dentro de otro" {...sec("embudo")}>
        <Embudo ctx={ctx} />
      </Seccion>
      <Seccion numero={7} titulo="Peligro de cada remate" detalle="xG por remate: desde dónde y cómo se remata" {...sec("peligro")}>
        <PeligroPorRemate ctx={ctx} />
      </Seccion>
      <Seccion numero={8} titulo="Todo junto" detalle="Las ocho cifras de cada equipo, con el color de su percentil" {...sec("todo")}>
        <TodoJunto ctx={ctx} />
      </Seccion>
      <Seccion numero={9} titulo="Cara a cara" detalle="El Castilla y el próximo rival (o el equipo que pinches) frente a la mediana" {...sec("cara")}>
        <CaraACara ctx={ctx} />
      </Seccion>
      <Seccion numero={10} titulo="Partido a partido" detalle={`xG, goles y remates ${v} en cada partido`} {...sec("partidos")}>
        <PartidoAPartido ctx={ctx} />
      </Seccion>
      <Seccion numero={11} titulo="De qué saque sale" detalle="El reparto por tipo de saque: el Castilla frente a todos" {...sec("reparto")}>
        <Reparto ctx={ctx} />
      </Seccion>

      <p className="text-[11px] text-white/45">
        Opta, evento a evento: cada remate con jugada de córner, falta lateral, falta directa, saque de banda o penalti. Los autogoles no son remates y no entran.
      </p>
    </section>
  );
}
