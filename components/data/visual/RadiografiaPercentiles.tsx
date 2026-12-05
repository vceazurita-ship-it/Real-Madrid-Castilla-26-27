"use client";

/*
| RADIOGRAFÍA DE PERCENTILES (05/11/2026)
|
| La «pizza» de percentiles: una cuña por métrica, tan larga como su
| percentil, con el valor por 90 grande y el percentil al lado. A la derecha
| lo que hace con balón y a la izquierda lo que hace sin él, como se leen en
| el campo. Idea de The Eye Intelligence Unit (Radiografía de percentiles).
|
| Es SVG puro y escala con el ancho. Por debajo de 620 px de hueco (móvil y
| tablet en vertical, 18/11/2026, el analista) se dibuja la versión COMPACTA:
| la misma pizza más grande, el percentil fuera de cada cuña y un número
| dentro, y debajo la leyenda en HTML (nombre, valor y percentil) que se lee
| a tamaño de letra normal. Antes, en el móvil se escondía y salían barras.
|
| 01/12/2026 (el analista: «salen con números que vinculan a la leyenda y eso
| no se entiende»): la compacta ya no lleva números ni leyenda. Cada cuña
| lleva su rótulo al lado, con su línea, como la ancha (nombre, cifra y
| percentil). Y un conmutador «Dato · Percentil» (las dos versiones) elige la
| cifra grande: el valor («76,7 %», «0,45») o el percentil («P83»). El largo de
| la cuña es siempre el percentil, para que se puedan comparar entre sí.
*/

import { useEffect, useRef, useState } from "react";

export type CunaPercentil = {
  nombre: string;
  /** El valor ya escrito («0,45», «76,7 %»). */
  valor: string;
  percentil: number;
  lado: "con" | "sin";
  ayuda?: string;
  /** La columna de la métrica, para casar a otros jugadores en la misma cuña. */
  clave?: string;
};

/**
 * Otro jugador encima (07/11/2026, «comparar con la élite»): un arco de su
 * color a la altura de su percentil en cada cuña, y su percentil bajo el
 * rótulo. `percentiles` va en el orden de `cunas`; null = sin dato.
 */
export type Superpuesto = { nombre: string; color: string; percentiles: (number | null)[] };

const ANCHO = 1000;
const ALTO = 720;
const CX = ANCHO / 2;
const CY = ALTO / 2;
const R0 = 34;
const R = 210;

function trozo(a0: number, a1: number, r0: number, r1: number) {
  const p = (a: number, r: number) => [CX + Math.sin(a) * r, CY - Math.cos(a) * r];
  const [x0, y0] = p(a0, r1);
  const [x1, y1] = p(a1, r1);
  const [x2, y2] = p(a1, r0);
  const [x3, y3] = p(a0, r0);
  const grande = a1 - a0 > Math.PI ? 1 : 0;
  return `M${x0},${y0} A${r1},${r1} 0 ${grande} 1 ${x1},${y1} L${x2},${y2} A${r0},${r0} 0 ${grande} 0 ${x3},${y3} Z`;
}

/** Parte un rótulo largo en dos líneas por el espacio más centrado. */
function dosLineas(texto: string, max = 22): string[] {
  if (texto.length <= max) return [texto];
  const mitad = texto.length / 2;
  let corte = -1;
  for (let i = 0; i < texto.length; i++) if (texto[i] === " " && (corte < 0 || Math.abs(i - mitad) < Math.abs(corte - mitad))) corte = i;
  return corte < 0 ? [texto] : [texto.slice(0, corte), texto.slice(corte + 1)];
}

/** Ancho del hueco que tiene el gráfico (0 hasta medirlo). */
function useAncho<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [ancho, setAncho] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((e) => setAncho(Math.round(e[0].contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, ancho] as const;
}

/** Por debajo de este hueco, los rótulos de la versión ancha bajan de 7 px: se pasa a la compacta. */
const CORTE_COMPACTA = 620;

/** Qué cifra va grande en cada cuña: el dato o el percentil (01/12/2026). */
export type ModoCifra = "dato" | "percentil";

export function RadiografiaPercentiles(props: { cunas: CunaPercentil[]; acento?: string; centro?: string; superpuestos?: Superpuesto[]; /** Siempre la compacta (columnas estrechas, p. ej. la ficha del buscador, 04/12/2026: antes de medir salía la ancha y no cabía). */ compacta?: boolean }) {
  const [ref, ancho] = useAncho<HTMLDivElement>();
  const [modo, setModo] = useState<ModoCifra>("dato");
  const compacta = props.compacta || (ancho > 0 && ancho < CORTE_COMPACTA);
  const acento = props.acento ?? "#EC4899";

  return (
    <div ref={ref} className="min-w-0">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Qué cifra se ve" className="inline-flex rounded-full border border-white/10 bg-white/[0.03] p-0.5 text-[12px] font-semibold">
          {(["dato", "percentil"] as const).map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={modo === m}
              onClick={() => setModo(m)}
              className={`rounded-full px-3 py-1 transition ${modo === m ? "bg-white/15 text-white" : "text-white/55 hover:text-white"}`}
            >
              {m === "dato" ? "Dato" : "Percentil"}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-white/50">
          El largo de cada cuña es su <b style={{ color: acento }}>percentil</b>; la raya discontinua, el 50.
        </p>
      </div>
      {compacta ? <RadiografiaCompacta {...props} modo={modo} /> : <RadiografiaAncha {...props} modo={modo} />}
    </div>
  );
}

/** La cifra grande y la pequeña de una cuña según el modo. */
function cifras(c: CunaPercentil, modo: ModoCifra) {
  const p = `P${Math.round(c.percentil)}`;
  return modo === "dato" ? { grande: c.valor, chica: p } : { grande: p, chica: c.valor };
}

/* ------------------------------------------------------------------ */
/* Compacta: móvil y tablet en vertical                                */
/* ------------------------------------------------------------------ */

const C_CX = 300;
/* Más pequeña que en la ancha: a los lados van los rótulos (01/12/2026). */
const C_R0_C = 16;
const C_R_C = 100;

function RadiografiaCompacta({ cunas, acento = "#EC4899", centro = "/90′", superpuestos = [], modo }: { cunas: CunaPercentil[]; acento?: string; centro?: string; superpuestos?: Superpuesto[]; modo: ModoCifra }) {
  const indice = new Map(cunas.map((c, i) => [c, i]));
  const der = cunas.filter((c) => c.lado === "con");
  const izq = cunas.filter((c) => c.lado === "sin");
  const filas = Math.max(der.length, izq.length);
  /* Un rótulo por cuña a cada lado, a alturas fijas (cifra y hasta dos renglones de nombre). */
  /* Con superpuestos, un renglón más por rótulo (05/12/2026: «● 81 ● 63» detrás del nombre se salía del gráfico). */
  const PASO = superpuestos.length ? 128 : 104;
  const ALTO_C = Math.max(2 * C_R_C + 90, filas * PASO + 68);
  const cy0 = ALTO_C / 2 + 10;
  const colocadas = [
    ...der.map((c, i) => ({ c, fila: i, total: der.length, a0: (Math.PI * i) / der.length, a1: (Math.PI * (i + 1)) / der.length })),
    ...izq.map((c, i) => ({ c, fila: izq.length - 1 - i, total: izq.length, a0: Math.PI + (Math.PI * i) / izq.length, a1: Math.PI + (Math.PI * (i + 1)) / izq.length })),
  ];
  if (colocadas.length < 4) return null;
  const pct = (c: CunaPercentil, s: Superpuesto) => s.percentiles[indice.get(c) ?? -1];
  const pc = (a: number, r: number) => [C_CX + Math.sin(a) * r, cy0 - Math.cos(a) * r] as const;
  const trozoAqui = (a0: number, a1: number, r0: number, r1: number) => {
    const [x0, y0] = pc(a0, r1);
    const [x1, y1] = pc(a1, r1);
    const [x2, y2] = pc(a1, r0);
    const [x3, y3] = pc(a0, r0);
    const grande = a1 - a0 > Math.PI ? 1 : 0;
    return `M${x0},${y0} A${r1},${r1} 0 ${grande} 1 ${x1},${y1} L${x2},${y2} A${r0},${r0} 0 ${grande} 0 ${x3},${y3} Z`;
  };

  return (
    <div className="min-w-0">
      <svg viewBox={`0 0 600 ${ALTO_C}`} className="mx-auto block h-auto w-full max-w-[560px]" role="img" aria-label={`Radiografía de percentiles: ${cunas.map((c) => `${c.nombre} ${c.valor}, percentil ${Math.round(c.percentil)}`).join("; ")}`}>
        <text x={C_CX + 8} y={20} fontSize="17" fontWeight="800" letterSpacing="0.1em" fill="currentColor" fillOpacity={0.55}>CON BALÓN →</text>
        <text x={C_CX - 8} y={20} textAnchor="end" fontSize="17" fontWeight="800" letterSpacing="0.1em" fill="currentColor" fillOpacity={0.55}>← SIN BALÓN</text>
        <circle cx={C_CX} cy={cy0} r={C_R_C + 3} fill="currentColor" fillOpacity={0.04} />
        {colocadas.map(({ c, a0, a1, fila, total }, i) => {
          const p = Math.max(2, Math.min(100, c.percentil));
          const r1 = C_R0_C + ((C_R_C - C_R0_C) * p) / 100;
          const medio = (a0 + a1) / 2;
          const dch = medio < Math.PI;
          const [ax, ay] = pc(medio, C_R_C + 4);
          /* La columna de rótulos de cada lado, pegada al borde del dibujo. */
          const lx = dch ? 600 - 4 : 4;
          /* La primera fila, por debajo de «CON BALÓN →» (05/12/2026: su cifra se montaba en el rótulo). */
          const ly = total < 2 ? cy0 : 78 + (fila * (ALTO_C - 78 - (superpuestos.length ? 92 : 46))) / Math.max(1, total - 1);
          const codo = dch ? C_CX + C_R_C + 16 : C_CX - C_R_C - 16;
          const lineas = dosLineas(c.nombre, 13).slice(0, 2);
          const { grande, chica } = cifras(c, modo);
          return (
            <g key={c.nombre} className="rp-cuna" style={{ animationDelay: `${i * 45}ms` }}>
              <title>{`${c.nombre}: ${c.valor} · percentil ${Math.round(c.percentil)}${c.ayuda ? ` · ${c.ayuda}` : ""}`}</title>
              <path d={trozoAqui(a0 + 0.016, a1 - 0.016, C_R0_C, C_R_C)} fill="currentColor" fillOpacity={0.08} />
              <path d={trozoAqui(a0 + 0.016, a1 - 0.016, C_R0_C, r1)} fill={acento} fillOpacity={0.35 + (0.65 * p) / 100} />
              {superpuestos.map((s) => {
                const sp = pct(c, s);
                if (sp == null) return null;
                const rr = C_R0_C + ((C_R_C - C_R0_C) * Math.max(2, Math.min(100, sp))) / 100;
                const [x0, y0] = pc(a0 + 0.05, rr);
                const [x1, y1] = pc(a1 - 0.05, rr);
                return <path key={s.nombre} d={`M${x0},${y0} A${rr},${rr} 0 0 1 ${x1},${y1}`} fill="none" stroke={s.color} strokeWidth={5} strokeLinecap="round" />;
              })}
              <circle cx={ax} cy={ay} r={3} fill="currentColor" fillOpacity={0.7} />
              <polyline points={`${ax},${ay} ${codo},${ly - 4}`} fill="none" stroke="currentColor" strokeOpacity={0.5} />
              <text x={lx} y={ly - 12} textAnchor={dch ? "end" : "start"} fontSize="34" fontWeight="800" fill="currentColor">
                {grande}
                <tspan fontSize="22" fill={modo === "dato" ? acento : "currentColor"} fillOpacity={modo === "dato" ? 1 : 0.6}>{` ${chica}`}</tspan>
              </text>
              {lineas.map((l, k) => (
                <text key={k} x={lx} y={ly + 16 + k * 24} textAnchor={dch ? "end" : "start"} fontSize="22" fontWeight="700" fill="currentColor" fillOpacity={0.75}>
                  {l}
                </text>
              ))}
              {superpuestos.some((s) => pct(c, s) != null) && (
                <text x={lx} y={ly + 16 + lineas.length * 24} textAnchor={dch ? "end" : "start"} fontSize="22" fontWeight="800">
                  {superpuestos.map((s, k) => {
                    const sp = pct(c, s);
                    return sp == null ? null : <tspan key={s.nombre} fill={s.color}>{`${k ? "  " : ""}● ${Math.round(sp)}`}</tspan>;
                  })}
                </text>
              )}
            </g>
          );
        })}
        <circle cx={C_CX} cy={cy0} r={C_R0_C + (C_R_C - C_R0_C) / 2} fill="none" stroke="currentColor" strokeOpacity={0.3} strokeDasharray="4 5" />
        <line x1={C_CX} y1={cy0 - C_R_C - 8} x2={C_CX} y2={cy0 + C_R_C + 8} stroke="currentColor" strokeOpacity={0.3} />
        <circle cx={C_CX} cy={cy0} r={C_R0_C - 2} fill="#0B0F14" stroke="currentColor" strokeOpacity={0.4} />
        <style>{`.rp-cuna{animation:rp-entra .6s ease-out both}@keyframes rp-entra{from{opacity:0}to{opacity:1}}`}</style>
      </svg>
      <p className="mt-1 text-center text-[11px] text-white/45">Por 90 minutos ({centro.replace("/", "")})</p>
      {superpuestos.length > 0 && (
        <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-white/60">
          <span><b style={{ color: acento }}>■</b> él</span>
          {superpuestos.map((s) => (
            <span key={s.nombre}><b style={{ color: s.color }}>■</b> {s.nombre}</span>
          ))}
        </p>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Ancha: escritorio y tablet en horizontal                            */
/* ------------------------------------------------------------------ */

function RadiografiaAncha({ cunas, acento = "#EC4899", centro = "/90′", superpuestos = [], modo }: { cunas: CunaPercentil[]; acento?: string; centro?: string; superpuestos?: Superpuesto[]; modo: ModoCifra }) {
  const indice = new Map(cunas.map((c, i) => [c, i]));
  const der = cunas.filter((c) => c.lado === "con");
  const izq = cunas.filter((c) => c.lado === "sin");

  /* Cada lado ocupa medio círculo; las cuñas se reparten dentro de su mitad. */
  const colocadas = [
    ...der.map((c, i) => ({ c, fila: i, total: der.length, a0: (Math.PI * i) / der.length, a1: (Math.PI * (i + 1)) / der.length })),
    ...izq.map((c, i) => ({ c, fila: izq.length - 1 - i, total: izq.length, a0: Math.PI + (Math.PI * i) / izq.length, a1: Math.PI + (Math.PI * (i + 1)) / izq.length })),
  ];

  if (colocadas.length < 4) return null;

  /*
  | 05/12/2026 (el analista: «textos cortados, letras o números unos encima de
  | otros»): cada rótulo es cifra + nombre (1-2 renglones) + un renglón propio
  | para el percentil y los superpuestos («P14 ● 81 ● 63»), que antes iba
  | detrás del nombre y lo sacaba del gráfico. Cada lado se reparte con el alto
  | que necesitan sus rótulos: con muchas métricas el gráfico crece en vez de
  | montarlas.
  */
  const nombres = new Map(colocadas.map(({ c }) => [c, dosLineas(c.nombre.toUpperCase(), 18)]));
  const altoRotulo = (c: CunaPercentil) => 40 + (nombres.get(c)!.length + 1) * 21 + 12;
  const tramo = (lista: CunaPercentil[]) => (lista.length < 2 ? 0 : Math.max(2 * R + 30, (lista.length - 1) * Math.max(...lista.map(altoRotulo))));
  const tramos = { con: tramo(der), sin: tramo(izq) };
  const alturaDe = (fila: number, total: number, lado: "con" | "sin") => (total < 2 ? CY : CY - tramos[lado] / 2 + (fila * tramos[lado]) / (total - 1));
  const ys = colocadas.map(({ c, fila, total }) => ({ c, y: alturaDe(fila, total, c.lado === "con" ? "con" : "sin") }));
  const yMin = Math.min(CY - R - 40, ...ys.map((x) => x.y - 46));
  const yMax = Math.max(CY + R + 24, ...ys.map((x) => x.y + 20 + nombres.get(x.c)!.length * 21 + 14));

  return (
    <svg viewBox={`-110 ${yMin} ${ANCHO + 220} ${yMax - yMin}`} className="grafico-cabe-alto h-auto w-full" role="img" aria-label={`Radiografía de percentiles: ${cunas.map((c) => `${c.nombre} p${Math.round(c.percentil)}`).join(", ")}`}>
      <defs>
        <radialGradient id="rp-halo">
          <stop offset="55%" stopColor={acento} stopOpacity="0.10" />
          <stop offset="100%" stopColor={acento} stopOpacity="0" />
        </radialGradient>
      </defs>

      <circle cx={CX} cy={CY} r={R + 70} fill="url(#rp-halo)" />
      <circle cx={CX} cy={CY} r={R + 4} fill="currentColor" fillOpacity={0.04} />

      {colocadas.map(({ c, a0, a1, fila, total }, i) => {
        const p = Math.max(2, Math.min(100, c.percentil));
        const r1 = R0 + ((R - R0) * p) / 100;
        const intensidad = 0.35 + (0.65 * p) / 100;
        const medio = (a0 + a1) / 2;
        const dch = medio < Math.PI;
        const ax = CX + Math.sin(medio) * (R + 6);
        const ay = CY - Math.cos(medio) * (R + 6);
        const lx = dch ? CX + R + 62 : CX - R - 62;
        /* Alturas por lado, con el alto de cada rótulo (05/12/2026; el 05/11 eran fijas y con muchas se pisaban). */
        const ly = alturaDe(fila, total, dch ? "con" : "sin");
        const lineas = nombres.get(c)!;

        return (
          <g key={c.nombre} className="rp-cuna" style={{ animationDelay: `${i * 45}ms` }}>
            <title>{`${c.nombre}: ${c.valor} · percentil ${Math.round(c.percentil)}${superpuestos.map((s) => { const sp = s.percentiles[indice.get(c) ?? -1]; return sp == null ? "" : ` · ${s.nombre} ${Math.round(sp)}`; }).join("")}${c.ayuda ? ` · ${c.ayuda}` : ""}`}</title>
            {/* El fondo de la cuña entera: dónde está el techo. */}
            <path d={trozo(a0 + 0.012, a1 - 0.012, R0, R)} fill="currentColor" fillOpacity={0.07} />
            <path d={trozo(a0 + 0.012, a1 - 0.012, R0, r1)} fill={acento} fillOpacity={intensidad} />
            {/* Los superpuestos: un arco de su color a la altura de su percentil. */}
            {superpuestos.map((s) => {
              const sp = s.percentiles[indice.get(c) ?? -1];
              if (sp == null) return null;
              const rr = R0 + ((R - R0) * Math.max(2, Math.min(100, sp))) / 100;
              const pa = (a: number) => `${CX + Math.sin(a) * rr},${CY - Math.cos(a) * rr}`;
              return <path key={s.nombre} d={`M${pa(a0 + 0.03)} A${rr},${rr} 0 0 1 ${pa(a1 - 0.03)}`} fill="none" stroke={s.color} strokeWidth={5} strokeLinecap="round" />;
            })}
            <circle cx={ax} cy={ay} r={3.5} fill="currentColor" fillOpacity={0.7} />
            <polyline points={`${ax},${ay} ${dch ? lx - 14 : lx + 14},${ly}`} fill="none" stroke="currentColor" strokeOpacity={0.35} />
            <text x={lx} y={ly - 6} textAnchor={dch ? "start" : "end"} fontSize="38" fontWeight="800" fill={modo === "dato" ? "currentColor" : acento}>
              {modo === "dato" ? c.valor : `P${Math.round(c.percentil)}`}
            </text>
            {lineas.map((l, k) => (
              <text key={k} x={lx} y={ly + 20 + k * 21} textAnchor={dch ? "start" : "end"} fontSize="18" fontWeight="700" letterSpacing="0.02em" fill="currentColor" fillOpacity={0.6}>
                {l}
              </text>
            ))}
            {/* Su percentil (o su dato) y el de cada superpuesto, en su renglón. */}
            <text x={lx} y={ly + 20 + lineas.length * 21} textAnchor={dch ? "start" : "end"} fontSize="18" fontWeight="800">
              <tspan fill={modo === "dato" ? acento : "currentColor"}>{modo === "dato" ? `P${Math.round(c.percentil)}` : c.valor}</tspan>
              {superpuestos.map((s) => {
                const sp = s.percentiles[indice.get(c) ?? -1];
                return sp == null ? null : (
                  <tspan key={s.nombre} fill={s.color}>{`  ● ${Math.round(sp)}`}</tspan>
                );
              })}
            </text>
          </g>
        );
      })}

      {/* La mitad: 50 es lo normal en su puesto. */}
      <circle cx={CX} cy={CY} r={R0 + (R - R0) / 2} fill="none" stroke="currentColor" strokeOpacity={0.3} strokeDasharray="4 5" />
      <line x1={CX} y1={CY - R - 14} x2={CX} y2={CY + R + 14} stroke="currentColor" strokeOpacity={0.25} />
      <text x={CX + 10} y={CY - R - 22} fontSize="13" fontWeight="700" letterSpacing="0.14em" fill="currentColor" fillOpacity={0.55}>CON BALÓN →</text>
      <text x={CX - 10} y={CY - R - 22} textAnchor="end" fontSize="13" fontWeight="700" letterSpacing="0.14em" fill="currentColor" fillOpacity={0.55}>← SIN BALÓN</text>
      <circle cx={CX} cy={CY} r={R0 - 4} fill="#0B0F14" stroke="currentColor" strokeOpacity={0.4} />
      <text x={CX} y={CY + 5} textAnchor="middle" fontSize="15" fontWeight="800" fill="#fff">{centro}</text>
      <style>{`.rp-cuna{animation:rp-entra .6s ease-out both}@keyframes rp-entra{from{opacity:0}to{opacity:1}}`}</style>
    </svg>
  );
}
