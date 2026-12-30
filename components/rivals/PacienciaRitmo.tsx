"use client";

/**
 * ¿PACIENCIA O RITMO? (Cómo juega, 30/12/2026, idea de X aprobada por el
 * analista): con cuántos pases le hacen daño sus adversarios. Cuentas en
 * lib/rivals/paciencia-ritmo.ts sobre las posesiones de lib/rivals/posesiones-sala.ts.
 */
import { useMemo, useState } from "react";

import { Bloque, ESTADO, ORO_CP, Pastilla, Segmentos } from "@/components/ui/kit";
import { usePartidosLado, type PartidoRival } from "@/components/rivals/LineasRivalSala";
import { frasePaciencia, MIN_TRAMO, pacienciaRitmo, TRAMOS_PASES, type FiltroPaciencia } from "@/lib/rivals/paciencia-ritmo";

const uno = (v: number) => v.toLocaleString("es-ES", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const pc = (v: number) => `${Math.round(v * 100)} %`;

export function PacienciaRitmo({ partidos, rivalId, nombre }: { partidos: PartidoRival[]; rivalId: string; nombre: string }) {
  const { leidos, cargando } = usePartidosLado(partidos, rivalId);
  const [filtro, setFiltro] = useState<FiltroPaciencia>("todas");
  const r = useMemo(() => pacienciaRitmo(leidos, filtro), [leidos, filtro]);
  if (!r) {
    if (!cargando) return null;
    return (
      <Bloque titulo="¿Paciencia o ritmo?" id="x-idea-2137835049214992761-1" className="mt-8">
        <p className="text-sm text-white/60">Leyendo el evento a evento de sus partidos…</p>
      </Bloque>
    );
  }
  const conMuestra = r.tramos.map((t, i) => ({ t, i })).filter(({ t }) => t.posesiones >= MIN_TRAMO);
  const iMejor = conMuestra.length ? conMuestra.reduce((m, c) => (c.t.xg100 > m.t.xg100 ? c : m)).i : -1;
  const max = Math.max(0.1, ...r.tramos.map((t) => t.xg100));
  return (
    <Bloque
      id="x-idea-2137835049214992761-1"
      className="mt-8"
      titulo="¿Paciencia o ritmo? · con cuántos pases se le hace daño"
      frase={frasePaciencia(r, nombre)}
      accion={<Pastilla color={r.partidos < 3 ? ESTADO.neutro : ORO_CP}>{r.partidos < 3 ? "tendencia" : `Opta · ${r.partidos} partidos`}</Pastilla>}
      info={
        <>
          <p>Las posesiones de juego de sus adversarios en sus últimos {r.partidos} partidos de Opta, por el número de pases que dan (intentados; el saque que la abre cuenta). Sin balón parado (córner, falta en el último tercio, remates de córner, falta o penalti) y sin los toques sueltos sin pase ni remate.</p>
          <p className="mt-1">Por tramo: posesiones por partido, % que acaba en remate y xG por cada 100 posesiones (xG de Opta, con el rechace junto). El tramo de 1-3 incluye robar y rematar sin pasar. Con menos de {MIN_TRAMO} posesiones el tramo sale como «pocas» y no entra en la frase.</p>
          <p className="mt-1">«Empiezan en su campo»: la posesión arranca en el campo de quien ataca (lejos de la portería de {nombre}). Posesión = acciones seguidas de un equipo hasta que el otro toca el balón, una falta, un saque o 45 s sin nada. Sin media de la liga: se compara con la media de todas sus posesiones ({uno(r.xg100)} xG por 100).</p>
        </>
      }
    >
      <Segmentos
        etiqueta="Qué posesiones"
        valor={filtro}
        onCambia={setFiltro}
        opciones={[
          { k: "todas", t: "Todas" },
          { k: "propio", t: "Empiezan en su campo" },
        ]}
      />
      <div className="mt-3 grid gap-1.5" role="list" aria-label="xG por 100 posesiones según los pases">
        {r.tramos.map((t, i) => {
          const pocas = t.posesiones < MIN_TRAMO;
          const marca = i === iMejor;
          return (
            <div key={i} role="listitem" className={`grid min-h-[48px] grid-cols-[3.2rem_minmax(0,1fr)] items-center gap-2 rounded-xl px-2 py-1.5 ${marca ? "bg-[#C8A96B]/15" : "bg-white/[0.03]"}`}>
              <span className="font-mono text-[14px] font-bold tabular-nums text-white">{TRAMOS_PASES[i].t}</span>
              <div className="min-w-0">
                <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                  <b className="font-mono text-[15px] tabular-nums text-white">{uno(t.xg100)}</b>
                  <span className="text-[11px] text-white/55">xG/100</span>
                  <span className="font-mono text-[12px] tabular-nums text-white/70">
                    {pc(t.pctRemate)} con remate · {uno(t.porPartido)} por partido
                  </span>
                  {pocas && <Pastilla color={ESTADO.neutro}>pocas · {t.posesiones}</Pastilla>}
                </div>
                <div className="mt-1 h-2 w-full rounded-full bg-white/[0.06]" aria-hidden>
                  <div className="h-full rounded-full" style={{ width: `${(t.xg100 / max) * 100}%`, background: marca ? ORO_CP : pocas ? ESTADO.neutro : ESTADO.bajo, opacity: pocas ? 0.6 : 1 }} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-[11px] text-white/50">
        Pases de la posesión del adversario · {r.posesiones} posesiones, {pc(r.pctRemate)} acaban en remate. En oro, el tramo que más daño le hace por posesión.
      </p>
    </Bloque>
  );
}
