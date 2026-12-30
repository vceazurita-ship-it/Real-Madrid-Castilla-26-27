"use client";

/**
 * ¿HASTA DÓNDE TE DEJA LLEGAR? (Cómo juega, 30/12/2026, idea de X aprobada por
 * el analista): la escalera de las posesiones de sus adversarios que empiezan
 * en su campo, el escalón donde más corta y el que más cede, y por qué carril
 * se frenan o pasan. Cuentas en lib/rivals/hasta-donde-llega.ts.
 */
import { useMemo, useState } from "react";

import { Bloque, ESTADO, ORO_CP, Pastilla } from "@/components/ui/kit";
import { usePartidosLado, type PartidoRival } from "@/components/rivals/LineasRivalSala";
import { CARRILES_DEFIENDE, hastaDonde, type Escalon } from "@/lib/rivals/hasta-donde-llega";

const uno = (v: number) => v.toLocaleString("es-ES", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const pc = (v: number | null) => (v == null ? "—" : `${Math.round(v * 100)} %`);

function Carriles({ titulo, n, color }: { titulo: string; n: [number, number, number]; color: string }) {
  const tot = n[0] + n[1] + n[2];
  const iMax = n.indexOf(Math.max(...n));
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-white/55">
        {titulo} <span className="font-mono normal-case tracking-normal text-white/45">({tot})</span>
      </p>
      <div className="mt-1 grid grid-cols-3 gap-1">
        {n.map((v, i) => (
          <div key={i} className="min-w-0 rounded-lg bg-white/[0.03] px-1.5 py-1 text-center">
            <p className="font-mono text-[15px] font-bold tabular-nums text-white">{tot ? pc(v / tot) : "—"}</p>
            <div className="mx-auto mt-0.5 h-1.5 w-full rounded-full bg-white/[0.06]" aria-hidden>
              <div className="h-full rounded-full" style={{ width: `${tot ? (v / tot) * 100 : 0}%`, background: i === iMax && tot ? color : ESTADO.neutro }} />
            </div>
            <p className="mt-0.5 truncate text-[11px] text-white/60">{CARRILES_DEFIENDE[i]}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function HastaDondeLlega({ partidos, rivalId, nombre }: { partidos: PartidoRival[]; rivalId: string; nombre: string }) {
  const { leidos, cargando } = usePartidosLado(partidos, rivalId);
  const r = useMemo(() => hastaDonde(leidos), [leidos]);
  const [elegido, setElegido] = useState<number | null>(null);
  if (!r) {
    if (!cargando) return null;
    return (
      <Bloque titulo="¿Hasta dónde te deja llegar?" id="x-idea-2137839759804301765-1" className="mt-8">
        <p className="text-sm text-white/60">Leyendo el evento a evento de sus partidos…</p>
      </Bloque>
    );
  }
  const { escalones, iCorta, iCede } = r;
  const sel = elegido ?? iCede;
  const n0 = Math.max(1, escalones[0].n);
  const corta = escalones[iCorta], cede = escalones[iCede];
  const frase = `Donde más corta: ${corta.t.toLowerCase()} (sólo pasa el ${pc(corta.paso)}); donde más cede: ${cede.t.toLowerCase()} (${pc(cede.paso)})`;
  const previo: Escalon = escalones[sel - 1];
  return (
    <Bloque
      id="x-idea-2137839759804301765-1"
      className="mt-8"
      titulo="¿Hasta dónde te deja llegar? · la escalera"
      frase={frase}
      accion={<Pastilla color={r.partidos < 3 ? ESTADO.neutro : ORO_CP}>{r.partidos < 3 ? "tendencia" : `Opta · ${r.partidos} partidos`}</Pastilla>}
      info={
        <>
          <p>Las posesiones de juego de sus adversarios que empiezan en su propio campo, en los últimos {r.partidos} partidos de Opta de {nombre} (sin balón parado ni toques sueltos sin pase ni remate). Cada escalón dice qué parte del anterior lo supera.</p>
          <p className="mt-1">Medio campo: una acción con balón o un pase completado que acaba pasada la mitad. Último tercio: a partir de los 70 m. Llegan al área: un toque dentro o un pase completado que acaba dentro (un remate desde fuera también cuenta como llegada). Rematan: con remate en la posesión.</p>
          <p className="mt-1">Toca un escalón para ver por qué carril se frenan (las que llegaron al de antes y no subieron: el carril de su punto más adelantado) y por cuál pasan (el carril donde cruzan la raya). Los carriles, vistos desde {nombre}: su izquierda es la derecha del que ataca. Sin media de la liga.</p>
        </>
      }
    >
      <div className="grid gap-1.5" aria-label="Escalera de las posesiones de sus adversarios">
        {escalones.map((e, i) => {
          const esCorta = i === iCorta, esCede = i === iCede;
          const activo = i === sel && i > 0;
          return (
            <button
              key={e.k}
              type="button"
              disabled={i === 0}
              aria-pressed={activo}
              onClick={() => setElegido(i)}
              className={`grid min-h-[44px] w-full grid-cols-[minmax(0,9rem)_minmax(0,1fr)_3.4rem] items-center gap-2 rounded-xl px-2 py-1.5 text-left disabled:cursor-default ${activo ? "bg-white/[0.08] shadow-[inset_0_0_0_1px_rgba(200,169,107,0.55)]" : "bg-white/[0.03] hover:bg-white/[0.06]"}`}
            >
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-semibold text-white">{e.t}</span>
                <span className="font-mono text-[11px] tabular-nums text-white/55">{uno(e.porPartido)} por partido</span>
              </span>
              <span className="relative block h-3 w-full rounded-full bg-white/[0.06]" aria-hidden>
                <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(e.n / n0) * 100}%`, background: esCorta ? ESTADO.bien : esCede ? ESTADO.alto : ESTADO.bajo }} />
              </span>
              <span className="text-right font-mono text-[14px] font-bold tabular-nums text-white">{i === 0 ? e.n : pc(e.paso)}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <Pastilla color={ESTADO.bien}>donde más corta</Pastilla>
        <Pastilla color={ESTADO.alto}>donde más cede</Pastilla>
      </div>
      {previo && sel > 0 && (
        <div className="mt-3 grid min-w-0 gap-3 sm:grid-cols-2">
          <Carriles titulo={`Se frenan antes de «${escalones[sel].t.toLowerCase()}»`} n={previo.frenan} color={ESTADO.bien} />
          <Carriles titulo={`Pasan a «${escalones[sel].t.toLowerCase()}»`} n={previo.pasan} color={ESTADO.alto} />
        </div>
      )}
    </Bloque>
  );
}
