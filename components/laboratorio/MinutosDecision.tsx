"use client";

/**
 * «¿Decide peor o ejecuta peor al cansarse?» (02/01/2027, cola de ideas de X,
 * id 2134951279990350005-1). Los pases ya leídos de un jugador (o del equipo)
 * repartidos por los minutos que llevaba jugados ÉL: 0-30, 31-60 y 61+.
 * Las cuentas, en lib/laboratorio/decisiones.ts (porMinutos, caidaMinutos).
 */
import { useEffect, useRef, useState } from "react";

import { Bloque, ESTADO, ORO_CP, Pastilla } from "@/components/ui/kit";
import { tinta } from "@/components/data/graficas";
import { MIN_PASES_TRAMO, UMBRAL_CAIDA, caidaMinutos, porMinutos, type ClaveTramoMin, type FilaMinutos, type PaseLeido } from "@/lib/laboratorio/decisiones";

const AZUL = "#4F8FE8";
const pc = (v: number) => `${Math.round(v * 100)} %`;
const pts = (v: number) => `${v > 0 ? "−" : v < 0 ? "+" : "±"}${Math.abs(Math.round(v))}`;

const COLOR_ETIQUETA: Record<string, string> = {
  "decide peor": ESTADO.alto,
  "ejecuta peor": ESTADO.medio,
  "las dos": ESTADO.mal,
  "se mantiene": ESTADO.bien,
  "poca muestra": ESTADO.neutro,
};

export function MinutosDecision({ leidos, equipo, quien, esJugador, tramo, onTramo }: { leidos: PaseLeido[]; equipo: PaseLeido[]; quien: string; esJugador: boolean; tramo: ClaveTramoMin | null; onTramo: (k: ClaveTramoMin | null) => void }) {
  const suyo = porMinutos(leidos);
  const eq = porMinutos(equipo);
  const caida = caidaMinutos(suyo, eq);
  const estimados = leidos.filter((s) => s.me).length;
  const sinMinuto = leidos.filter((s) => s.mj == null).length;
  const Quien = `${quien[0].toUpperCase()}${quien.slice(1)}`;
  const frase = !caida.contra
    ? `${Quien}: pocos pases en algún tramo para leer la caída (${MIN_PASES_TRAMO} por tramo)`
    : !esJugador
      ? `Del 0-30′ al ${caida.contra.t}: ${pts(caida.decide)} pts en decisión y ${pts(caida.ejecuta)} en ejecución`
      : caida.etiqueta === "se mantiene"
        ? `${Quien} se mantiene: del 0-30′ al ${caida.contra.t}, ${pts(caida.decide)} pts decidiendo y ${pts(caida.ejecuta)} ejecutando`
        : `${Quien} ${caida.etiqueta === "las dos" ? "decide y ejecuta peor" : caida.etiqueta} al ${caida.contra.t}: ${pts(caida.etiqueta === "ejecuta peor" ? caida.ejecuta : caida.decide)} pts (equipo ${pts(caida.etiqueta === "ejecuta peor" ? caida.ejecutaEq : caida.decideEq)})`;

  return (
    <Bloque
      id="x-idea-2134951279990350005-1"
      titulo="Con el paso de los minutos"
      frase={frase}
      accion={esJugador ? <Pastilla color={COLOR_ETIQUETA[caida.etiqueta]} fuerte>{caida.etiqueta}</Pastilla> : undefined}
      info={
        <>
          Los pases de {quien} repartidos por los minutos que <b>llevaba jugados él</b> al darlos, no por el reloj: un suplente que entra en el 60′ empieza en su tramo 0-30′. El minuto de entrada sale de los cambios de Opta; a los titulares se les cuenta desde el inicio, en tiempo de juego continuo (el añadido de la 1.ª parte suma).{estimados ? ` ${estimados} pases son de partidos sin titularidad ni cambio en Opta: ahí se usa el minuto del partido.` : ""}{sinMinuto ? ` ${sinMinuto} pases sin minuto no cuentan.` : ""} <b>Buena decisión</b>: elige un pase que vale al menos lo habitual desde su zona (xPV de Opta, la «decisión» de arriba ≥ 0). <b>Buena ejecución</b>: el pase sale; no se corrige por dificultad (el acierto que se esperaría por las zonas elegidas va en el rótulo de cada punto). En gris, el Castilla en el mismo tramo. Etiqueta: su caída del 0-30′ al último tramo con {MIN_PASES_TRAMO} pases o más (61′+ o, si no, 31-60′), sólo si cae {UMBRAL_CAIDA} puntos o más por encima de lo que cae el equipo. Toca un tramo para ver sólo esos pases en el campo, en «Tiempo con balón» y en «Cuando retiene»; tócalo otra vez para quitarlo. Sin GPS: esto mide minutos, no cansancio real.
        </>
      }
    >
      <Grafico suyo={suyo} eq={eq} esJugador={esJugador} tramo={tramo} onTramo={onTramo} />
    </Bloque>
  );
}

function Grafico({ suyo, eq, esJugador, tramo, onTramo }: { suyo: FilaMinutos[]; eq: FilaMinutos[]; esJugador: boolean; tramo: ClaveTramoMin | null; onTramo: (k: ClaveTramoMin | null) => void }) {
  /* El lienzo mide lo que mide la caja: con un viewBox fijo el gráfico se estiraba y las letras salían enormes en el PC (02/01/2027). */
  const caja = useRef<HTMLDivElement>(null);
  const [ancho, setAncho] = useState(640);
  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setAncho(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const W = Math.max(300, ancho), H = 240, m = { l: 44, r: 48, t: 20, b: 50 };
  const vals = [...suyo, ...(esJugador ? eq : [])].filter((f) => f.pases).flatMap((f) => [f.decide, f.ejecuta]);
  if (!vals.length) return <p ref={caja} className="text-sm text-white/60">Sin pases con minuto conocido.</p>;
  const lo = Math.max(0, Math.floor((Math.min(...vals) - 0.05) * 10) / 10);
  const hi = Math.min(1, Math.ceil((Math.max(...vals) + 0.05) * 10) / 10);
  const paso = (W - m.l - m.r) / suyo.length;
  const px = (i: number) => m.l + paso * (i + 0.5);
  const py = (v: number) => m.t + ((hi - v) / (hi - lo || 1)) * (H - m.t - m.b);
  const linea = (fs: FilaMinutos[], c: "decide" | "ejecuta") =>
    fs
      .map((f, i) => (f.pases ? `${px(i)},${py(f[c])}` : null))
      .filter(Boolean)
      .join(" ");
  const rejilla = [lo, (lo + hi) / 2, hi];
  return (
    <div ref={caja} className="grid min-w-0 gap-2">
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="block max-w-full" role="img" aria-label="Porcentaje de buena decisión y de buena ejecución por tramo de minutos jugados">
        {rejilla.map((v) => (
          <g key={v}>
            <line x1={m.l} x2={W - m.r} y1={py(v)} y2={py(v)} stroke={tinta(0.1)} />
            <text x={m.l - 6} y={py(v) + 4} textAnchor="end" fontSize="11" fill={tinta(0.55)} className="font-mono">{pc(v)}</text>
          </g>
        ))}
        {suyo.map((f, i) => {
          const on = tramo === f.k;
          return (
            <g key={f.k} role="button" tabIndex={0} aria-pressed={on} aria-label={`Ver sólo los pases del ${f.t}`} className="cursor-pointer" onClick={() => onTramo(on ? null : f.k)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onTramo(on ? null : f.k))}>
              <rect x={px(i) - paso / 2 + 4} y={m.t - 8} width={paso - 8} height={H - m.t - m.b + 52} rx="10" fill={on ? "rgba(200,169,107,0.14)" : "transparent"} stroke={on ? ORO_CP : "transparent"} />
              <text x={px(i)} y={H - m.b + 22} textAnchor="middle" fontSize="13" fontWeight="700" fill={tinta(0.85)}>{f.t}</text>
              <text x={px(i)} y={H - m.b + 40} textAnchor="middle" fontSize="11" fill={tinta(0.55)} className="font-mono">{f.pases} pases</text>
            </g>
          );
        })}
        {esJugador && (
          <g pointerEvents="none">
            <polyline points={linea(eq, "decide")} fill="none" stroke={tinta(0.3)} strokeWidth="3" />
            <polyline points={linea(eq, "ejecuta")} fill="none" stroke={tinta(0.3)} strokeWidth="3" strokeDasharray="6 5" />
          </g>
        )}
        <g pointerEvents="none">
          <polyline points={linea(suyo, "decide")} fill="none" stroke={ORO_CP} strokeWidth="3.5" />
          <polyline points={linea(suyo, "ejecuta")} fill="none" stroke={AZUL} strokeWidth="3.5" strokeDasharray="8 5" />
        </g>
        {suyo.map((f, i) =>
          f.pases ? (
            <g key={f.k}>
              <title>{`${f.t} · ${f.pases} pases · buena decisión ${pc(f.decide)} · salen ${pc(f.ejecuta)} (se esperaría ${pc(f.esperado)} por las zonas)${esJugador ? ` · equipo ${pc(eq[i].decide)} y ${pc(eq[i].ejecuta)}` : ""}${f.pases < MIN_PASES_TRAMO ? " · poca muestra" : ""}`}</title>
              <circle cx={px(i)} cy={py(f.decide)} r="6" fill={ORO_CP} opacity={f.pases < MIN_PASES_TRAMO ? 0.45 : 1} pointerEvents="none" />
              <circle cx={px(i)} cy={py(f.ejecuta)} r="6" fill={AZUL} opacity={f.pases < MIN_PASES_TRAMO ? 0.45 : 1} pointerEvents="none" />
              <text x={px(i) + 10} y={py(f.decide) - 8} fontSize="12" fontWeight="700" fill={tinta(0.85)} className="font-mono" pointerEvents="none">{pc(f.decide)}</text>
              <text x={px(i) + 10} y={py(f.ejecuta) + 16} fontSize="12" fontWeight="700" fill={tinta(0.85)} className="font-mono" pointerEvents="none">{pc(f.ejecuta)}</text>
            </g>
          ) : null,
        )}
      </svg>
      <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-white/65">
        <span className="inline-flex items-center gap-1.5"><span className="inline-block h-[3px] w-5 rounded" style={{ background: ORO_CP }} aria-hidden />% buena decisión</span>
        <span className="inline-flex items-center gap-1.5"><span className="inline-block h-[3px] w-5 rounded" style={{ background: `repeating-linear-gradient(90deg, ${AZUL} 0 6px, transparent 6px 10px)` }} aria-hidden />% buena ejecución</span>
        {esJugador && <span className="inline-flex items-center gap-1.5"><span className="inline-block h-[3px] w-5 rounded bg-white/30" aria-hidden />Castilla</span>}
        {tramo && (
          <button type="button" onClick={() => onTramo(null)} className="ml-auto rounded-full border border-white/15 px-2 py-0.5 text-white/80 hover:bg-white/[0.06]">
            Filtrando {suyo.find((f) => f.k === tramo)?.t} · quitar ✕
          </button>
        )}
      </div>
    </div>
  );
}
