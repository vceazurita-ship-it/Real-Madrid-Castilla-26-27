"use client";

/**
 * EL DESLIZADOR DE MINUTO DEL PARTIDO (07/12/2026).
 *
 * El analista: «scroll de minutaje en el campograma de nuestro partido y que se
 * vean los datos hasta ese minuto; por defecto, los del partido completo».
 *
 * Va encima del cara a cara y del campo de Opta en «El partido». Del 0′ al
 * final, con las dos partes y su añadido (la 2.ª arranca donde acabó el
 * añadido de la 1.ª, como en la Sala), y encima y debajo de la pista las
 * marcas del partido: goles, cambios y tarjetas (las nuestras arriba, las
 * suyas abajo; un toque lleva el deslizador a ese minuto). Por defecto, al
 * final: el partido completo con las cifras oficiales. Las cuentas, en
 * `lib/data-analisis/minuto-a-minuto.ts`.
 */

import { ArrowLeftRight, Goal, RotateCcw } from "lucide-react";

import { COMPARADO, ORO, tinta } from "@/components/data/graficas";
import { etiquetaMinuto, marcadorAl, SOLO_PARTIDO_COMPLETO, type HitoMinuto, type Minutaje } from "@/lib/data-analisis/minuto-a-minuto";

/* El pulgar del deslizador nativo mide ~16 px: las marcas van sobre su centro. */
const izquierda = (f: number) => `calc(8px + (100% - 16px) * ${Math.max(0, Math.min(1, f))})`;

function Marca({ h, color, alPulsar, nivel, fin }: { h: HitoMinuto; color: string; alPulsar: () => void; nivel: number; fin: number }) {
  const icono =
    h.tipo === "gol" ? (
      <Goal size={13} strokeWidth={2.4} style={{ color }} aria-hidden />
    ) : h.tipo === "cambio" ? (
      <ArrowLeftRight size={11} strokeWidth={2.4} style={{ color }} aria-hidden />
    ) : (
      <span aria-hidden className="block h-[10px] w-[7px] rounded-[1.5px]" style={{ background: h.tipo === "roja" ? "#E5484D" : "#F2C94C" }} />
    );
  return (
    <button
      type="button"
      onClick={alPulsar}
      title={`${h.reloj} · ${h.texto}`}
      aria-label={`Ir al ${h.reloj}: ${h.texto}`}
      className="absolute flex h-5 w-5 -translate-x-1/2 items-center justify-center rounded-full hover:bg-white/10"
      style={{ left: izquierda(h.t / Math.max(1, fin)), top: nivel * 14 }}
    >
      {icono}
    </button>
  );
}

/** Cada marca con su piso: sube uno si cae casi en el mismo minuto que la anterior (hasta tres pisos). */
function escalona(hitos: HitoMinuto[], fin: number): { h: HitoMinuto; nivel: number }[] {
  const out: { h: HitoMinuto; nivel: number }[] = [];
  for (const h of hitos) {
    const previa = out[out.length - 1];
    const junto = previa && h.t - previa.h.t < fin * 0.025;
    out.push({ h, nivel: junto ? (previa.nivel + 1) % 3 : 0 });
  }
  return out;
}

/** Las marcas de un equipo, escalonadas si caen casi en el mismo minuto (tres cambios en el 66′). */
function FilaMarcas({ hitos, fin, color, alIr, abajo }: { hitos: HitoMinuto[]; fin: number; color: string; alIr: (t: number) => void; abajo?: boolean }) {
  const colocadas = escalona(hitos, fin);
  const tope = colocadas.reduce((a, c) => Math.max(a, c.nivel), 0);
  const alto = colocadas.length ? 20 + tope * 14 : 8;
  return (
    <div className="relative" style={{ height: alto }}>
      {/* Las de arriba crecen hacia arriba (pegadas a la pista); las de abajo, hacia abajo. */}
      {colocadas.map(({ h, nivel: n }, i) => (
        <Marca key={`${h.t}-${i}`} h={h} fin={fin} color={color} nivel={abajo ? n : tope - n} alPulsar={() => alIr(Math.ceil(h.t))} />
      ))}
    </div>
  );
}

export function MinutoPartido({
  m,
  t,
  alCambiar,
  nombres,
}: {
  m: Minutaje;
  /** El minuto elegido (tiempo de juego); `m.fin` es el partido completo. */
  t: number;
  /** null: vuelve al partido completo. */
  alCambiar: (t: number | null) => void;
  /** El nombre corto de cada lado (local, visitante). */
  nombres: { L: string; V: string };
}) {
  const final = t >= m.fin;
  const nuestro = m.p.nuestro ?? "L";
  const otro = nuestro === "L" ? "V" : "L";
  const colorDe = (l: "L" | "V") => (l === nuestro ? ORO : COMPARADO);
  const goles = marcadorAl(m, final ? Infinity : t);
  const marcador = `${nombres.L} ${goles.L}-${goles.V} ${nombres.V}`;
  const reloj = final ? "Partido completo" : `Hasta el ${etiquetaMinuto(m, t)}`;
  const fSegunda = m.segunda != null ? m.segunda / m.fin : null;
  const ir = (v: number) => alCambiar(v >= m.fin ? null : Math.max(0, v));

  return (
    <div className="mt-3 min-w-0 rounded-xl border border-white/10 bg-white/[0.03] px-3 pb-2.5 pt-2 sm:px-4" role="group" aria-label="Minuto del partido">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/55">Minuto a minuto</p>
          <p className="text-[15px] font-semibold leading-snug text-white" aria-live="polite">
            <span className="tabular-nums" style={{ color: final ? undefined : ORO }}>
              {reloj}
            </span>
            <span className="text-white/60"> · </span>
            <span className="tabular-nums">{marcador}</span>
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          {m.segunda != null && (
            <button
              type="button"
              onClick={() => ir(m.segunda as number)}
              className="inline-flex min-h-9 items-center rounded-full border border-white/15 bg-white/[0.04] px-3 text-[12px] font-semibold text-white/80 hover:text-white"
            >
              Descanso
            </button>
          )}
          <button
            type="button"
            onClick={() => alCambiar(null)}
            disabled={final}
            className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.04] px-3 text-[12px] font-semibold text-[#C8A96B] disabled:opacity-50"
          >
            <RotateCcw size={13} aria-hidden />
            Partido completo
          </button>
        </div>
      </div>

      <div className="mt-1.5 min-w-0">
        <FilaMarcas hitos={m.hitos.filter((h) => h.lado === nuestro)} fin={m.fin} color={colorDe(nuestro)} alIr={ir} />
        <div className="relative h-6">
          {/* La pista: las dos partes, rellenas hasta el minuto. */}
          <div className="pointer-events-none absolute inset-x-2 top-1/2 flex h-2 -translate-y-1/2 gap-1" aria-hidden>
            {(fSegunda != null ? [[0, fSegunda], [fSegunda, 1]] : [[0, 1]]).map(([a, b]) => {
              const f = final ? 1 : t / m.fin;
              const lleno = Math.max(0, Math.min(1, (f - a) / (b - a)));
              return (
                <div key={a} className="relative h-full overflow-hidden rounded-full" style={{ flexGrow: b - a, flexBasis: 0, background: tinta(0.1) }}>
                  <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${lleno * 100}%`, background: ORO, opacity: 0.85 }} />
                </div>
              );
            })}
          </div>
          <input
            type="range"
            min={0}
            max={m.fin}
            step={1}
            value={final ? m.fin : t}
            onChange={(e) => ir(Number(e.target.value))}
            aria-label="Minuto del partido"
            aria-valuetext={final ? "Partido completo" : etiquetaMinuto(m, t)}
            className="absolute inset-0 m-0 h-6 w-full cursor-pointer appearance-none bg-transparent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8A96B] [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-solid [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-[#C8A96B] [&::-moz-range-track]:bg-transparent [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-solid [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-[#C8A96B] [&::-webkit-slider-thumb]:shadow-md"
          />
        </div>
        <FilaMarcas hitos={m.hitos.filter((h) => h.lado === otro)} fin={m.fin} color={colorDe(otro)} alIr={ir} abajo />
        <div className="relative h-4 text-[11px] tabular-nums text-white/55" aria-hidden>
          <span className="absolute -translate-x-1/2" style={{ left: izquierda(0) }}>
            0′
          </span>
          {fSegunda != null && (
            <span className="absolute -translate-x-1/2" style={{ left: izquierda(fSegunda) }}>
              45′
            </span>
          )}
          <span className="absolute right-0">Final</span>
        </div>
      </div>

      <p className="mt-1.5 text-[11px] leading-snug text-white/60">
        {final ? (
          <>Cifras oficiales de Opta del partido entero. Mueve el deslizador (o toca una marca: goles, cambios y tarjetas; las nuestras arriba) para verlas hasta ese minuto.</>
        ) : (
          <>
            Hasta el {etiquetaMinuto(m, t)}, del evento a evento de Opta: lo de cada 5′ (xG, remates, toques en el área, pases, recuperaciones) es la cifra oficial de cada tramo; el resto, lo contado hasta el minuto ajustado a la cifra oficial del partido. La raya de la media y el color, a la misma altura del partido. Sólo con el partido completo: {SOLO_PARTIDO_COMPLETO}. La lectura de arriba es del partido entero.
          </>
        )}
      </p>
    </div>
  );
}
