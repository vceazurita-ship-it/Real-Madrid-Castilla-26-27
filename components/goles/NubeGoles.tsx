"use client";

/*
|--------------------------------------------------------------------------
| ¿DÓNDE ESTÁ EN LA LIGA? LA NUBE DE GOLES (17/11/2026, ronda 19)
|--------------------------------------------------------------------------
|
| Los jueces (análisis, fútbol y marketing): «el mapa de dispersión es
| ilegible en el móvil (escudos amontonados, letra de 8 px, “RM Castill”
| cortado), las rayas son medianas y los textos hablan de la media, y no dice
| qué cuadrante es bueno». Ésta es la nube propia de /analisis-goles:
|
| - el lienzo mide lo que mide su caja (la letra va en píxeles de verdad: 11
|   como mínimo en el móvil);
| - las rayas son las MEDIAS de la liga, la misma población que el titular;
| - rótulo sólo para el equipo elegido, el comparado y los extremos;
| - en las esquinas, qué quiere decir cada cuadrante (abajo a la derecha,
|   marca más y encaja menos).
|
| `Dispersion` de components/data/graficas.tsx sigue igual para el resto.
*/

import { useEffect, useRef, useState } from "react";

import { useEscudos } from "@/hooks/useEscudos";
import { useModoEquipo } from "@/components/data/visual/EtiquetaEquipo";
import { InterruptorNombres, useEscudosVisibles, type ModoRotulos } from "@/components/data/visual/InterruptorNombres";
import { nombreEquipo } from "@/lib/equipos";
import { Desplegable } from "@/components/ui/kit";

export type PuntoNube = { equipo: string; x: number; y: number };

const ORO = "#C8A96B";
const AZUL = "#4F8FE8";

const coma = (v: number) => v.toFixed(1).replace(".", ",");

/** 3-5 marcas «redondas» dentro del rango del eje (pasos de 0,1 · 0,2 · 0,5 · 1…, que se escriben con un decimal). */
function marcasEje(min: number, max: number): number[] {
  const paso0 = (max - min) / 4 || 0.5;
  const mag = Math.max(0.1, 10 ** Math.floor(Math.log10(paso0)));
  const paso = [1, 2, 5, 10].map((k) => k * mag).find((p) => p >= paso0) ?? paso0;
  const out: number[] = [];
  for (let v = Math.ceil(min / paso) * paso; v <= max + 1e-9; v += paso) out.push(Math.round(v / paso) * paso);
  return out;
}

export function NubeGoles({
  puntos,
  destacado,
  comparado,
  alPulsar,
}: {
  puntos: PuntoNube[];
  destacado: string;
  comparado?: string;
  alPulsar?: (equipo: string) => void;
}) {
  const caja = useRef<HTMLDivElement | null>(null);
  const [W, setW] = useState(640);
  const [encima, setEncima] = useState<PuntoNube | null>(null);
  const escudoDe = useEscudos();
  /* Escudo · Nombre · Ambos (30/11/2026): el mando va encima del gráfico. */
  const [modo] = useModoEquipo();
  /* Mandos (04/12/2026): nombres Destacados (como hasta ahora) · Todos (también en el móvil y con «Escudo») · Ninguno; escudos de todos o sólo los implicados. */
  const [rotulos, setRotulos] = useState<ModoRotulos>("destacados");
  const [conEscudos, setConEscudos] = useEscudosVisibles();
  const hay = puntos.length >= 2;

  /* Con menos de dos puntos no hay caja: el observador se engancha cuando aparece (antes se quedaba en 640). */
  useEffect(() => {
    const el = caja.current;

    if (!el || typeof ResizeObserver === "undefined") return;

    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));

    ro.observe(el);

    return () => ro.disconnect();
  }, [hay]);

  if (!hay) return null;

  const estrecho = W < 480;
  const H = Math.round(Math.min(440, Math.max(300, W * 0.7)));
  const M = { arriba: 26, derecha: 14, abajo: 46, izquierda: 44 };
  const dentroW = W - M.izquierda - M.derecha;
  const dentroH = H - M.arriba - M.abajo;

  const xs = puntos.map((p) => p.x);
  const ys = puntos.map((p) => p.y);
  const rango = (v: number[]) => {
    const min = Math.min(...v);
    const max = Math.max(...v);
    const aire = (max - min) * 0.12 || 0.5;

    return { min: min - aire, max: max + aire };
  };
  const rx = rango(xs);
  const ry = rango(ys);
  const px = (v: number) => M.izquierda + ((v - rx.min) / (rx.max - rx.min)) * dentroW;
  const py = (v: number) => M.arriba + dentroH - ((v - ry.min) / (ry.max - ry.min)) * dentroH;
  const media = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  const mx = media(xs);
  const my = media(ys);

  const extremos = new Set<string>();
  if (puntos.length > 3) {
    const por = (f: (p: PuntoNube) => number) => [...puntos].sort((a, b) => f(a) - f(b));
    const ox = por((p) => p.x);
    const oy = por((p) => p.y);

    for (const p of [ox[ox.length - 1], oy[0]]) if (p) extremos.add(p.equipo);
  }

  const lado = estrecho ? 18 : 24;
  const ladoGrande = estrecho ? 24 : 30;
  const orden = [...puntos].sort((a, b) => Number(a.equipo === destacado || a.equipo === comparado) - Number(b.equipo === destacado || b.equipo === comparado));

  /*
  | 14/12/2026 (jueces, tercera vuelta): Hércules, Huesca y Cartagena (y
  | Torremolinos sobre Europa) se montaban. Los escudos se separan lo justo
  | para no pisarse (unas cuantas pasadas de repulsión entre pares); el sitio
  | de verdad queda marcado con un punto pequeño y una raya fina hasta el
  | escudo cuando se ha movido. El elegido y el comparado se mueven menos.
  */
  const ladoDe = (e: string) => (e === destacado || e === comparado ? ladoGrande : lado);
  const sitioEscudo = new Map(puntos.map((p) => [p.equipo, { x: px(p.x), y: py(p.y) }]));
  for (let paso = 0; paso < 80; paso++) {
    let movido = false;
    for (let i = 0; i < puntos.length; i++)
      for (let j = i + 1; j < puntos.length; j++) {
        const a = sitioEscudo.get(puntos[i].equipo)!;
        const b = sitioEscudo.get(puntos[j].equipo)!;
        const minimo = (ladoDe(puntos[i].equipo) + ladoDe(puntos[j].equipo)) / 2 + 4;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d >= minimo) continue;
        if (d < 0.01) {
          dx = j % 2 ? 1 : -1;
          dy = 0.5;
        }
        const n = Math.hypot(dx, dy);
        const empuje = (minimo - d) / 2 + 0.5;
        const pesoA = puntos[i].equipo === destacado || puntos[i].equipo === comparado ? 0.35 : 1;
        const pesoB = puntos[j].equipo === destacado || puntos[j].equipo === comparado ? 0.35 : 1;
        a.x -= (dx / n) * empuje * pesoA;
        a.y -= (dy / n) * empuje * pesoA;
        b.x += (dx / n) * empuje * pesoB;
        b.y += (dy / n) * empuje * pesoB;
        movido = true;
      }
    for (const p of puntos) {
      const s = sitioEscudo.get(p.equipo)!;
      const m = ladoDe(p.equipo) / 2 + 2;
      s.x = Math.max(M.izquierda + m, Math.min(M.izquierda + dentroW - m, s.x));
      s.y = Math.max(M.arriba + m, Math.min(M.arriba + dentroH - m, s.y));
    }
    if (!movido) break;
  }
  const ex = (p: PuntoNube) => sitioEscudo.get(p.equipo)!.x;
  const ey = (p: PuntoNube) => sitioEscudo.get(p.equipo)!.y;

  /*
  | 14/12/2026 (jueces, segunda vuelta): «Andreu» a secas, Torremolinos sobre
  | Europa y Real Zaragoza sobre Alcorcón. Ahora todos los rótulos llevan el
  | nombre corto del diccionario (lib/equipos) y se colocan sin pisarse: el
  | elegido y el comparado primero, luego los extremos y el resto; cada uno
  | prueba debajo, encima, a la derecha y a la izquierda de su punto, sin
  | montarse en otro rótulo ni en otro escudo. El que no cabe, al tocarlo.
  */
  type Caja = { x0: number; x1: number; y0: number; y1: number };
  const choca = (a: Caja, b: Caja) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  const ocupadas: Caja[] = puntos.map((p) => {
    const l = p.equipo === destacado || p.equipo === comparado ? ladoGrande : lado;
    return { x0: ex(p) - l / 2 - 2, x1: ex(p) + l / 2 + 2, y0: ey(p) - l / 2 - 2, y1: ey(p) + l / 2 + 2 };
  });
  /*
  | 27/12/2026 (jueces, fútbol y marketing): «Marca más, encaja menos» quedaba
  | tapado por el escudo del Zaragoza. Cada rótulo de cuadrante prueba las cuatro
  | esquinas de SU cuadrante y se queda en la primera sin escudos encima.
  */
  const rotuloCuadrante = (texto: string, x0: number, x1: number, y0: number, y1: number, preferidas: ("ad" | "ai" | "bd" | "bi")[]) => {
    const w = texto.length * 11 * 0.56 + 6;
    const sitio = (k: "ad" | "ai" | "bd" | "bi") => {
      const der = k.endsWith("d");
      const abajo = k.startsWith("b");
      const x = der ? x1 - 4 : x0 + 4;
      const y = abajo ? y1 - 6 : y0 + 13;
      return { x, y, ancla: der ? ("end" as const) : ("start" as const), c: { x0: der ? x - w : x, x1: der ? x : x + w, y0: y - 11, y1: y + 3 } };
    };
    const cands = preferidas.map(sitio);
    const libre = cands.find((st) => !ocupadas.some((o) => choca(st.c, o))) ?? cands[0];
    ocupadas.push(libre.c);
    return libre;
  };
  const cuadBueno = rotuloCuadrante("Marca más, encaja menos", px(mx), M.izquierda + dentroW, py(my), M.arriba + dentroH, ["bd", "bi", "ad", "ai"]);
  const cuadMalo = rotuloCuadrante("Marca menos, encaja más", M.izquierda, px(mx), M.arriba, py(my), ["ai", "ad", "bi", "bd"]);
  const sitioRotulo = new Map<string, { x: number; y: number; ancla: "start" | "middle" | "end" }>();
  const prioridad = (p: PuntoNube) => (p.equipo === destacado ? 3 : p.equipo === comparado ? 2 : extremos.has(p.equipo) ? 1 : 0);
  for (const p of [...puntos].sort((a, b) => prioridad(b) - prioridad(a))) {
    const esYo = p.equipo === destacado;
    const esOtro = !!comparado && p.equipo === comparado;
    if (rotulos === "ninguno") break;
    if (estrecho && esYo) continue; /* el elegido, en estrecho, va fuera con su línea guía */
    const quiere = esYo || esOtro || rotulos === "todos" || (rotulos === "destacados" && !estrecho && (modo !== "escudo" || prioridad(p) > 0));
    if (!quiere) continue;
    const texto = esYo || esOtro ? p.equipo : nombreEquipo(p.equipo, "corto");
    const fs = esYo || esOtro ? 12 : 11;
    const w = texto.length * fs * 0.58 + 4;
    const l = esYo || esOtro ? ladoGrande : lado;
    const cx = ex(p);
    const cy = ey(p);
    const sitios = [
      { x: cx, y: cy + l / 2 + 12, ancla: "middle" as const, c: { x0: cx - w / 2, x1: cx + w / 2, y0: cy + l / 2 + 2, y1: cy + l / 2 + 14 } },
      { x: cx, y: cy - l / 2 - 5, ancla: "middle" as const, c: { x0: cx - w / 2, x1: cx + w / 2, y0: cy - l / 2 - 16, y1: cy - l / 2 - 3 } },
      { x: cx + l / 2 + 4, y: cy + 4, ancla: "start" as const, c: { x0: cx + l / 2 + 3, x1: cx + l / 2 + 4 + w, y0: cy - 7, y1: cy + 6 } },
      { x: cx - l / 2 - 4, y: cy + 4, ancla: "end" as const, c: { x0: cx - l / 2 - 4 - w, x1: cx - l / 2 - 3, y0: cy - 7, y1: cy + 6 } },
    ];
    const propia = ocupadas[puntos.indexOf(p)];
    const bueno = sitios.find((st) => st.c.x0 >= 0 && st.c.x1 <= W && st.c.y0 >= 0 && st.c.y1 <= H && !ocupadas.some((o) => o !== propia && choca(st.c, o)));
    const elegido = bueno ?? (esYo || esOtro ? sitios[1] : null);
    if (!elegido) continue;
    sitioRotulo.set(p.equipo, { x: elegido.x, y: elegido.y, ancla: elegido.ancla });
    ocupadas.push(elegido.c);
  }

  return (
    <div ref={caja} className="min-w-0">
      {/* 17/12/2026 (estilo visual común, fútbol): los tres mandos (Escudo · Nombre · Ambos, qué escudos y qué nombres), en un «Vista ▾» del kit. */}
      <div className="mb-2 flex justify-end">
        <Desplegable etiqueta="Vista del mapa: escudos y nombres" ancho={420} boton={<>Vista <span aria-hidden>▾</span></>}>
          {() => (
            <div className="p-1.5">
              <InterruptorNombres equipos rotulos={rotulos} onRotulos={setRotulos} cuantos={puntos.length} {...(modo !== "nombre" ? { escudos: conEscudos, onEscudos: setConEscudos } : {})} />
            </div>
          )}
        </Desplegable>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block h-auto max-w-full" role="img" aria-label={`Goles en contra frente a goles a favor por partido, un punto por equipo; ${destacado}: ${coma(puntos.find((p) => p.equipo === destacado)?.x ?? 0)} a favor y ${coma(puntos.find((p) => p.equipo === destacado)?.y ?? 0)} en contra`}>
        {/* Las esquinas: qué quiere decir cada cuadrante. */}
        <rect x={px(mx)} y={py(my)} width={M.izquierda + dentroW - px(mx)} height={M.arriba + dentroH - py(my)} fill="var(--rmcf-dif-mejor, #2e7d32)" opacity={0.06} />
        <rect x={M.izquierda} y={M.arriba} width={px(mx) - M.izquierda} height={py(my) - M.arriba} fill="var(--rmcf-dif-peor, #c62828)" opacity={0.05} />
        <text x={cuadBueno.x} y={cuadBueno.y} textAnchor={cuadBueno.ancla} fontSize={11} fontWeight={600} style={{ fill: "var(--rmcf-dif-mejor, #2e7d32)" }} stroke="var(--rmcf-surface, #11161C)" strokeWidth={3} strokeLinejoin="round" paintOrder="stroke">
          Marca más, encaja menos
        </text>
        <text x={cuadMalo.x} y={cuadMalo.y} textAnchor={cuadMalo.ancla} fontSize={11} fontWeight={600} style={{ fill: "var(--rmcf-dif-peor, #c62828)" }} stroke="var(--rmcf-surface, #11161C)" strokeWidth={3} strokeLinejoin="round" paintOrder="stroke">
          Marca menos, encaja más
        </text>

        {/* Las medias de la liga (la misma población que el titular). */}
        <line x1={px(mx)} x2={px(mx)} y1={M.arriba} y2={M.arriba + dentroH} stroke="currentColor" strokeOpacity={0.3} strokeDasharray="4 3" />
        <line x1={M.izquierda} x2={M.izquierda + dentroW} y1={py(my)} y2={py(my)} stroke="currentColor" strokeOpacity={0.3} strokeDasharray="4 3" />

        {/* Ejes con 4-5 marcas regulares y una cuadrícula tenue (30/11/2026: eran tres
            marcas sueltas, mínimo, media y máximo); las medias van rotuladas en su raya. */}
        <line x1={M.izquierda} x2={M.izquierda + dentroW} y1={M.arriba + dentroH} y2={M.arriba + dentroH} stroke="currentColor" strokeOpacity={0.25} />
        <line x1={M.izquierda} x2={M.izquierda} y1={M.arriba} y2={M.arriba + dentroH} stroke="currentColor" strokeOpacity={0.25} />
        {marcasEje(rx.min, rx.max).map((v) => (
          <g key={`x${v}`}>
            <line x1={px(v)} x2={px(v)} y1={M.arriba} y2={M.arriba + dentroH} stroke="currentColor" strokeOpacity={0.06} />
            <text x={px(v)} y={M.arriba + dentroH + 15} textAnchor="middle" fontSize={11} fill="currentColor" fillOpacity={0.6}>
              {coma(v)}
            </text>
          </g>
        ))}
        {marcasEje(ry.min, ry.max).map((v) => (
          <g key={`y${v}`}>
            <line x1={M.izquierda} x2={M.izquierda + dentroW} y1={py(v)} y2={py(v)} stroke="currentColor" strokeOpacity={0.06} />
            <text x={M.izquierda - 5} y={py(v) + 4} textAnchor="end" fontSize={11} fill="currentColor" fillOpacity={0.6}>
              {coma(v)}
            </text>
          </g>
        ))}
        <text x={px(mx) + 4} y={M.arriba + 26} fontSize={11} fontWeight={700} fill="currentColor" fillOpacity={0.7}>
          media {coma(mx)}
        </text>
        <text x={M.izquierda + dentroW - 4} y={py(my) - 4} textAnchor="end" fontSize={11} fontWeight={700} fill="currentColor" fillOpacity={0.7}>
          media {coma(my)}
        </text>
        <text x={M.izquierda + dentroW / 2} y={H - 6} textAnchor="middle" fontSize={12} fill="currentColor" fillOpacity={0.7}>
          {estrecho ? "A favor por partido →" : "Goles a favor por partido →"}
        </text>
        <text x={12} y={M.arriba + dentroH / 2} textAnchor="middle" fontSize={12} fill="currentColor" fillOpacity={0.7} transform={`rotate(-90 12 ${M.arriba + dentroH / 2})`}>
          {estrecho ? "En contra / partido →" : "Goles en contra por partido →"}
        </text>

        {orden.map((p) => {
          const esYo = p.equipo === destacado;
          const esOtro = !!comparado && p.equipo === comparado;
          const l = esYo || esOtro ? ladoGrande : lado;
          const cx = ex(p);
          const cy = ey(p);
          const rx0 = px(p.x);
          const ry0 = py(p.y);
          const desplazado = Math.hypot(cx - rx0, cy - ry0) > 3;
          /* 27/12/2026 (jueces, fútbol y marketing): el Castilla es la referencia de la pantalla: su escudo (el del club, si el documento de escudos no lo trae) y anillo oro siempre. */
          const esNuestro = /castilla/i.test(p.equipo);
          const escudo = modo === "nombre" || !(conEscudos || esYo || esOtro || esNuestro) ? null : (escudoDe(p.equipo) ?? (esNuestro ? "/logo.png" : null));
          /* 17/11/2026 (ronda 20, fútbol): a 390 px los rótulos se pisaban; en estrecho sólo lleva rótulo el elegido, sacado del grupo con una línea guía, y el comparado va al pie.
             30/11/2026: en modo «Escudo» los extremos no llevan nombre (lo dice su escudo). */
          const sitio = sitioRotulo.get(p.equipo);
          const fueraX = estrecho && esYo ? Math.max(M.izquierda + 4, Math.min(W - M.derecha - 4, cx + (cx < W / 2 ? 56 : -56))) : cx;
          const fueraY = estrecho && esYo ? Math.max(M.arriba + 14, cy - l / 2 - 44) : cy - l / 2 - 6;
          const anclaFuera = estrecho && esYo ? (cx < W / 2 ? "start" : "end") : "middle";
          const rotulo = rotulos !== "ninguno" && ((estrecho && esYo) || Boolean(sitio));

          return (
            <g key={p.equipo}>
              {desplazado ? (
                <g pointerEvents="none">
                  <line x1={rx0} y1={ry0} x2={cx} y2={cy} stroke="currentColor" strokeOpacity={0.35} strokeWidth={1} />
                  <circle cx={rx0} cy={ry0} r={2} fill="currentColor" fillOpacity={0.55} />
                </g>
              ) : null}
              <circle cx={cx} cy={cy} r={l / 2 + 2} fill="var(--rmcf-surface, #11161C)" stroke={esYo || esNuestro ? ORO : esOtro ? AZUL : "currentColor"} strokeOpacity={esYo || esOtro || esNuestro ? 1 : 0.2} strokeWidth={esYo || esOtro || esNuestro ? 2.5 : 1} />
              {escudo ? (
                <image href={escudo} x={cx - l / 2} y={cy - l / 2} width={l} height={l} preserveAspectRatio="xMidYMid meet" />
              ) : (
                <circle cx={cx} cy={cy} r={l / 3} fill={esYo || esNuestro ? ORO : esOtro ? AZUL : "currentColor"} fillOpacity={esYo || esOtro || esNuestro ? 1 : 0.35} />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={l / 2 + 4}
                fill="transparent"
                onMouseEnter={() => setEncima(p)}
                onMouseLeave={() => setEncima(null)}
                onClick={() => {
                  setEncima(p);
                  alPulsar?.(p.equipo);
                }}
                style={{ cursor: alPulsar ? "pointer" : "default" }}
              >
                <title>{`${p.equipo}: ${coma(p.x)} a favor y ${coma(p.y)} en contra por partido`}</title>
              </circle>
              {rotulo && estrecho && esYo ? (
                <line x1={cx} y1={cy - l / 2 - 2} x2={fueraX} y2={fueraY + 3} stroke={ORO} strokeWidth={1.5} pointerEvents="none" />
              ) : null}
              {rotulo ? (
                <text
                  x={sitio ? sitio.x : fueraX}
                  y={sitio ? sitio.y : fueraY}
                  textAnchor={sitio ? sitio.ancla : anclaFuera}
                  fontSize={esYo || esOtro ? 12 : 11}
                  fontWeight={esYo || esOtro ? 700 : 500}
                  style={{ fill: esYo || esNuestro ? "var(--rmcf-gold-ink, #8a6d2f)" : esOtro ? AZUL : "currentColor" }}
                  fillOpacity={esYo || esOtro || esNuestro ? 1 : 0.7}
                  /* 27/11/2026 (ronda 9, fútbol): con un halo del color del fondo, el rótulo no se mezcla con el escudo que tenga debajo. */
                  stroke="var(--rmcf-surface, #11161C)"
                  strokeWidth={esYo ? 4 : 3}
                  strokeLinejoin="round"
                  paintOrder="stroke"
                  pointerEvents="none"
                >
                  {esYo || esOtro ? p.equipo : nombreEquipo(p.equipo, "corto")}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
      {estrecho && comparado ? (
        <p className="mt-1 flex items-center gap-1.5 text-[12px] tabular-nums text-white/75">
          <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-full border-2" style={{ borderColor: AZUL }} aria-hidden />
          <span className="font-semibold" style={{ color: AZUL }}>{comparado}</span>
          {(() => {
            const c = puntos.find((p) => p.equipo === comparado);
            return c ? `: ${coma(c.x)} a favor y ${coma(c.y)} en contra por partido` : "";
          })()}
        </p>
      ) : null}
      <p className="mt-1 min-h-4 text-[12px] tabular-nums text-white/60">
        {encima
          ? `${encima.equipo}: ${coma(encima.x)} a favor y ${coma(encima.y)} en contra por partido`
          : /* 17/12/2026: la explicación («cada escudo es un equipo…»), al ⓘ del Bloque; aquí sólo sale el equipo tocado. */ ""}
      </p>
    </div>
  );
}
