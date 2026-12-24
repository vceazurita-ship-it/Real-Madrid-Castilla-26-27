"use client";

/**
 * PERCENTIL Y DISTANCIA REAL (Cómo juega → Datos del rival, 24/12/2026, idea
 * de X). Arriba, una rueda de 12 porciones iguales: el radio es el percentil
 * en su grupo (P0 en el centro, P100 en el borde) y el color, la fase. Debajo,
 * las mismas 12 en el mismo orden, con la distancia a la media del grupo en
 * desviaciones típicas: dice si ese puesto es de verdad una diferencia.
 * Las cuentas, en `lib/rivals/percentil-distancia.ts`.
 */

import { useEffect, useMemo } from "react";

import type { DatosOpta } from "@/app/opta/_piezas/useOpta";
import { tinta } from "@/components/data/graficas";
import { Bloque, ESTADO, Pastilla } from "@/components/ui/kit";
import { anclaPedida } from "@/lib/ancla-pedida";
import { declara } from "@/lib/export/vista-sencilla";
import { num } from "@/lib/opta";
import { DISTANCIA_PEQUENA, MIN_EQUIPOS_RUEDA, P_ALTO, P_BAJO, percentilYDistancia, type FaseRueda, type PorcionRueda } from "@/lib/rivals/percentil-distancia";

const ID = "x-idea-2130634048116588644-2";
const TITULO = "Percentil y distancia real";

const FASES: { clave: FaseRueda; nombre: string; color: string }[] = [
  { clave: "balon", nombre: "Balón", color: "#4F8FE8" },
  { clave: "ataque", nombre: "Ataque", color: "#1B9E77" },
  { clave: "duelos", nombre: "Duelos y presión", color: "#E5B23A" },
  { clave: "defensa", nombre: "Defensa", color: "#D9534F" },
];
const COLOR = Object.fromEntries(FASES.map((f) => [f.clave, f.color])) as Record<FaseRueda, string>;

const coma = (v: number, d: number) => v.toFixed(d).replace(".", ",");
const cifra = (p: PorcionRueda, v: number) => `${coma(v, p.dec)}${p.pct ? " %" : ""}`;
const signo = (v: number) => {
  const t = coma(Math.abs(v), 1);
  return t === "0,0" ? t : `${v > 0 ? "+" : "−"}${t}`;
};
/** «Remates» → «remates», pero «xG» se queda. */
const enFrase = (t: string) => (/^\p{Lu}\p{Ll}/u.test(t) ? t[0].toLowerCase() + t.slice(1) : t);
const detalle = (p: PorcionRueda) =>
  `${p.nombre}: P${p.percentil}, ${cifra(p, p.valor)}; la media del grupo, ${cifra(p, p.media)}. Distancia ${signo(p.distancia)} desviaciones típicas${p.menosEsMejor ? " (menos es mejor)" : ""}${p.engana ? `. ${avisoDe(p)}` : ""}`;
const avisoDe = (p: PorcionRueda) => `Puesto ${p.percentil >= P_ALTO ? "alto" : "bajo"}, diferencia pequeña`;

/** Mientras llega o sin dato: sólo si se viene del enlace de la idea, que aterrice y diga por qué. */
export function RuedaSinDatos({ motivo }: { motivo: string }) {
  if (!anclaPedida(ID)) return null;
  return (
    <Bloque id={ID} titulo={TITULO} className="min-w-0">
      <p className="text-sm text-white/60">{motivo}</p>
    </Bloque>
  );
}

export function RuedaPercentiles({ opta, teamId, nombre }: { opta: DatosOpta; teamId: string; nombre: string }) {
  const { equipos, grupos, catalogo } = opta;
  const d = useMemo(() => {
    const fila = equipos.find((f) => f.teamId === teamId);
    const delGrupo = equipos.filter((f) => grupos.get(String(f.teamId ?? "")) === grupos.get(teamId));
    const porciones = fila ? percentilYDistancia(fila, delGrupo, catalogo) : null;
    return porciones ? { porciones, equipos: delGrupo.length, partidos: num(fila?.GM) ?? 0 } : null;
  }, [equipos, grupos, catalogo, teamId]);

  /* Lo de arriba crece al llegar sus datos: al pintarse, se vuelve al ancla una vez. */
  useEffect(() => {
    if (!anclaPedida(ID)) return;
    const cuadro = requestAnimationFrame(() => document.getElementById(ID)?.scrollIntoView({ block: "start" }));
    return () => cancelAnimationFrame(cuadro);
  }, []);

  if (!d) return <RuedaSinDatos motivo={`Hacen falta al menos ${MIN_EQUIPOS_RUEDA} equipos del grupo con datos de Opta para comparar.`} />;

  const { porciones } = d;
  const orden = [...porciones].sort((a, b) => b.distancia - a.distancia);
  const mejor = orden[0];
  const peor = orden[orden.length - 1];
  const frase =
    [
      mejor.distancia >= DISTANCIA_PEQUENA ? `Destaca en ${enFrase(mejor.nombre)} (${signo(mejor.distancia)})` : "",
      peor.distancia <= -DISTANCIA_PEQUENA ? `${mejor.distancia >= DISTANCIA_PEQUENA ? "flojea" : "Flojea"} en ${enFrase(peor.nombre)} (${signo(peor.distancia)})` : "",
    ]
      .filter(Boolean)
      .join("; ") || "Casi en la media en todo: ningún puesto marca diferencia";
  const enganan = porciones.filter((p) => p.engana).length;

  return (
    <Bloque
      id={ID}
      titulo={TITULO}
      className="min-w-0"
      frase={frase}
      accion={
        enganan ? (
          <Pastilla color={ESTADO.medio} titulo={`Percentil de ${P_ALTO} o más, o de ${P_BAJO} o menos, a menos de ${coma(DISTANCIA_PEQUENA, 1)} desviaciones de la media`}>
            {enganan === 1 ? "1 puesto engaña" : `${enganan} puestos engañan`}
          </Pastilla>
        ) : (
          <Pastilla color={ESTADO.neutro} titulo="Los percentiles extremos se separan de verdad de la media">
            Ningún puesto engaña
          </Pastilla>
        )
      }
      info={
        <>
          <span className="block">
            El percentil dice el puesto entre los {d.equipos} equipos de su grupo; la distancia, cuánto se separa de verdad de la media, en desviaciones típicas (1 = lo que suele separarse un equipo de la media). Con los equipos muy juntos, un P90 puede ser casi la media.
          </span>
          <span className="mt-1 block">
            En las dos, más es mejor: en PPDA (pases que deja dar antes de presionar) y en lo que concede, donde menos es mejor, se da la vuelta. xG: goles esperados.
          </span>
          <span className="mt-1 block">
            «Diferencia pequeña»: percentil de {P_ALTO} o más, o de {P_BAJO} o menos, a menos de {coma(DISTANCIA_PEQUENA, 1)} desviaciones (la franja gris). Opta, por partido, {d.partidos} partidos.
          </span>
        </>
      }
    >
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/70">
        {FASES.map((f) => (
          <span key={f.clave} className="inline-flex items-center gap-1.5">
            <span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: f.color }} />
            {f.nombre}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span aria-hidden className="w-4 border-t-2 border-dashed" style={{ borderColor: tinta(0.7) }} />
          P50
        </span>
      </div>
      <Rueda porciones={porciones} nombre={nombre} />
      <Barras porciones={porciones} nombre={nombre} />
    </Bloque>
  );
}

/* ------------------------------------------------------------------ */
/*  LA RUEDA                                                           */
/* ------------------------------------------------------------------ */

const ANCHO = 440;
const ALTO = 372;
const CX = ANCHO / 2;
const CY = ALTO / 2;
const R = 118;
const LINEA = 15;

const polar = (r: number, a: number) => [CX + r * Math.sin(a), CY - r * Math.cos(a)] as const;

/** Una porción desde el centro hasta `r`. */
function porcion(r: number, a1: number, a2: number) {
  const [x1, y1] = polar(r, a1);
  const [x2, y2] = polar(r, a2);
  return `M ${CX} ${CY} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r.toFixed(1)} ${r.toFixed(1)} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z`;
}

function Rueda({ porciones, nombre }: { porciones: PorcionRueda[]; nombre: string }) {
  const paso = (2 * Math.PI) / porciones.length;
  return (
    <svg viewBox={`0 0 ${ANCHO} ${ALTO}`} className="mx-auto mt-2 block h-auto w-full max-w-[600px]" role="img" aria-label={`Percentil de ${nombre} en su grupo: ${porciones.map((p) => `${p.nombre}, ${p.percentil}`).join("; ")}`}>
      {porciones.map((p, i) => {
        const a1 = i * paso;
        const a2 = a1 + paso;
        const medio = a1 + paso / 2;
        const [lx, ly] = polar(R + 9, medio);
        const s = Math.sin(medio);
        const c = Math.cos(medio);
        /* Arriba, el rótulo acaba en el borde; abajo, empieza en él; entre medias, se va corriendo para no pisar la rueda. */
        const alto = (p.corto.length + 1) * LINEA;
        const y0 = ly + (c > 0.8 ? -alto : c < -0.8 ? 0 : -alto * (0.5 + 0.38 * c)) + LINEA - 3;
        return (
          <g key={p.a}>
            <title>{detalle(p)}</title>
            <path d={porcion(R, a1, a2)} style={{ fill: COLOR[p.fase], fillOpacity: 0.16 }} />
            {p.percentil > 0 && <path d={porcion((R * p.percentil) / 100, a1, a2)} style={{ fill: COLOR[p.fase] }} />}
            <text textAnchor={s > 0.1 ? "start" : s < -0.1 ? "end" : "middle"} style={{ fill: tinta(0.8), fontSize: 14 }}>
              {p.corto.map((t, k) => (
                <tspan key={t} x={lx} y={y0 + k * LINEA}>
                  {t}
                </tspan>
              ))}
              <tspan x={lx} y={y0 + p.corto.length * LINEA} style={{ fill: tinta(0.95), fontWeight: 700 }}>
                P{p.percentil}
              </tspan>
            </text>
          </g>
        );
      })}
      {/* Los radios separan las porciones y el P50 va por encima de todo. */}
      {porciones.map((p, i) => {
        const [x, y] = polar(R, i * paso);
        return <line key={p.a} x1={CX} y1={CY} x2={x} y2={y} style={{ stroke: "var(--background)", strokeWidth: 2 }} />;
      })}
      <circle cx={CX} cy={CY} r={R / 2} style={{ fill: "none", stroke: tinta(0.7), strokeWidth: 1.5, strokeDasharray: "5 4" }} />
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/*  LAS BARRAS                                                         */
/* ------------------------------------------------------------------ */

const REJILLA = "grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-x-3 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)_9.5rem] sm:items-center";

function Barras({ porciones, nombre }: { porciones: PorcionRueda[]; nombre: string }) {
  /* La misma escala a los dos lados; al menos 2, para que una distancia corta se vea corta. */
  const tope = Math.max(2, ...porciones.map((p) => Math.abs(p.distancia)));
  return (
    <figure
      className="m-0 mt-4 min-w-0"
      data-grafico-datos={declara({
        titulo: `${TITULO} · ${nombre}`,
        columnas: ["Distancia a la media (desv. típicas)", "Percentil"],
        filas: porciones.map((p) => ({ nombre: p.nombre, valores: [Number(p.distancia.toFixed(2)), p.percentil] })),
      })}
    >
      <figcaption className="text-xs text-white/70">
        <span className="font-semibold text-white">Distancia a la media del grupo</span> · en desviaciones típicas
      </figcaption>
      <div aria-hidden className={`${REJILLA} mt-2 text-[11px] text-white/60`}>
        <span className="hidden sm:block" />
        <span className="col-span-2 flex justify-between sm:col-span-1">
          <span>← peor</span>
          <span>media (0)</span>
          <span>mejor →</span>
        </span>
        <span className="hidden text-right sm:block">valor · media</span>
      </div>
      <ul className="mt-1">
        {porciones.map((p) => (
          <FilaDistancia key={p.a} p={p} tope={tope} />
        ))}
      </ul>
    </figure>
  );
}

function FilaDistancia({ p, tope }: { p: PorcionRueda; tope: number }) {
  const derecha = p.distancia >= 0;
  /* Cada mitad deja 2,75rem para la cifra de la punta; la franja usa la misma escala. */
  const largo = (v: number) => `calc((100% - 2.75rem) * ${v / tope})`;
  return (
    <li title={detalle(p)} className={`${REJILLA} border-t border-white/10 sm:border-t-0`}>
      <span className="sr-only">{detalle(p)}</span>
      <span aria-hidden className="flex min-w-0 flex-col items-start gap-0.5 pt-2 text-[13px] leading-tight text-white/85 sm:py-1.5">
        <span>
          <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: COLOR[p.fase] }} />
          {p.nombre} <span className="whitespace-nowrap font-mono text-[11px] tabular-nums text-white/60">P{p.percentil}</span>
        </span>
        {p.engana && <Pastilla color={ESTADO.medio}>{avisoDe(p)}</Pastilla>}
      </span>
      <span aria-hidden className="relative order-last col-span-2 grid min-w-0 grid-cols-2 self-stretch py-1.5 sm:order-none sm:col-span-1">
        <span className="absolute inset-y-0 left-0 w-1/2">
          <span className="absolute inset-y-0 right-0" style={{ width: largo(DISTANCIA_PEQUENA), background: tinta(0.07) }} />
        </span>
        <span className="absolute inset-y-0 right-0 w-1/2">
          <span className="absolute inset-y-0 left-0" style={{ width: largo(DISTANCIA_PEQUENA), background: tinta(0.07) }} />
        </span>
        <span className="absolute inset-y-0 left-1/2 w-px" style={{ background: tinta(0.5) }} />
        <span className={`relative flex min-w-0 items-center gap-1.5 ${derecha ? "col-start-2" : "flex-row-reverse"}`}>
          <span className="h-3.5 shrink-0" style={{ width: largo(Math.abs(p.distancia)), background: COLOR[p.fase], borderRadius: derecha ? "0 4px 4px 0" : "4px 0 0 4px" }} />
          <span className="shrink-0 font-mono text-xs font-bold tabular-nums text-white">{signo(p.distancia)}</span>
        </span>
      </span>
      <span aria-hidden className="whitespace-nowrap pt-2 text-right font-mono text-xs tabular-nums text-white/60 sm:py-1.5">
        <b className="text-[13px] text-white">{cifra(p, p.valor)}</b> · {cifra(p, p.media)}
      </span>
    </li>
  );
}
