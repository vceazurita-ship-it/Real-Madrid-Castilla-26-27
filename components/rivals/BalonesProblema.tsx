"use client";

/**
 * ¿A QUÉ RIVAL APRETAR? (Cómo juega, 30/12/2026, idea de X aprobada por el
 * analista): quién recibe en su campo balones que ya son un problema, quién se
 * los da y dónde. Cuentas en lib/rivals/balones-problema.ts; los partidos, los
 * mismos `opta:directo:<id>` que el resto del «Cómo juega» (no baja nada más).
 */
import { useMemo, useState } from "react";

import { CampoOpta, SOBRE_CESPED } from "@/components/campo/CampoOpta";
import { Bloque, ESTADO, ORO_CP, Pastilla, Segmentos } from "@/components/ui/kit";
import { usePartidosLado, type PartidoRival } from "@/components/rivals/LineasRivalSala";
import { balonesProblema, MIN_DADOS, MIN_RECIBIDOS, TEXTO_PROBLEMA, VENTANA_S, type FilaJugador, type Pareja } from "@/lib/rivals/balones-problema";

type Vista = "receptores" | "pasadores" | "parejas";

const pc = (v: number) => `${Math.round(v * 100)} %`;
const fechaCorta = (f: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(f);
  return m ? `${m[3]}/${m[2]}` : f;
};
const contraCorto = (n: string) => (n === "Real Madrid II" ? "Castilla" : n);

function Filas({ filas, media, que }: { filas: FilaJugador[]; media: number; que: "recibe" | "da" }) {
  const max = Math.max(media, ...filas.map((f) => f.pct), 0.01);
  return (
    <div className="grid gap-1.5">
      {filas.map((f, i) => (
        <div key={f.id} className="grid min-h-[40px] grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)_auto] items-center gap-2 rounded-xl bg-white/[0.03] px-2 py-1.5">
          <span className="min-w-0 truncate text-[13px] font-semibold text-white">
            {f.dorsal && <span className="mr-1 font-mono text-[11px] text-white/50">{f.dorsal}</span>}
            {f.nombre}
          </span>
          <div className="relative h-2 w-full rounded-full bg-white/[0.06]" aria-hidden>
            <div className="h-full rounded-full" style={{ width: `${(f.pct / max) * 100}%`, background: i === 0 ? ORO_CP : f.pct > media ? ESTADO.alto : ESTADO.neutro }} />
            <div className="absolute -top-1 h-4 w-[2px] rounded bg-white/50" style={{ left: `${(media / max) * 100}%` }} title="La media del equipo" />
          </div>
          <span className="whitespace-nowrap text-right font-mono text-[12px] tabular-nums text-white/70">
            <b className="text-[14px] text-white">{pc(f.pct)}</b> · {f.problemas}/{f.balones}
          </span>
        </div>
      ))}
      <p className="text-[11px] text-white/50">
        {que === "recibe" ? `Balones que recibe en su campo y cuántos son un problema` : `Balones que da en su campo y cuántos acaban siendo un problema para el que recibe`}; la raya, la media del equipo ({pc(media)}).
      </p>
    </div>
  );
}

function CampoParejas({ parejas, sel, onSel }: { parejas: Pareja[]; sel: string; onSel: (k: string) => void }) {
  const max = Math.max(1, ...parejas.map((q) => q.problemas));
  return (
    <CampoOpta ariaLabel="Parejas pasador → receptor con más balones problema en su campo" maxAlto={340}>
      {(pr) => (
        <g>
          <defs>
            <marker id="flecha-bp" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" style={{ fill: SOBRE_CESPED.rival }} />
            </marker>
            <marker id="flecha-bp-oro" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" style={{ fill: SOBRE_CESPED.gol }} />
            </marker>
          </defs>
          {parejas.map((q) => {
            const k = `${q.de}>${q.a}`;
            const on = k === sel;
            const [x1, y1] = pr(q.x, q.y), [x2, y2] = pr(q.fx, q.fy);
            const color = on ? SOBRE_CESPED.gol : SOBRE_CESPED.rival;
            return (
              <g key={k} onClick={() => onSel(on ? "" : k)} style={{ cursor: "pointer" }} opacity={sel && !on ? 0.35 : 1}>
                <title>{`${q.deNombre} → ${q.aNombre}: ${q.problemas} de ${q.balones} balones problema`}</title>
                <line x1={x1} y1={y1} x2={x2} y2={y2} style={{ stroke: "transparent", strokeWidth: 40 }} />
                <line x1={x1} y1={y1} x2={x2} y2={y2} markerEnd={`url(#${on ? "flecha-bp-oro" : "flecha-bp"})`} style={{ stroke: color, strokeWidth: 4 + (q.problemas / max) * 10, strokeLinecap: "round" }} />
                <circle cx={x1} cy={y1} r={9} style={{ fill: color }} />
                <text x={x2} y={y2 - 18} textAnchor="middle" style={{ fill: "#fff", fontSize: 26, fontWeight: 700 }}>
                  {q.aNombre}
                </text>
              </g>
            );
          })}
        </g>
      )}
    </CampoOpta>
  );
}

export function BalonesProblema({ partidos, rivalId, nombre }: { partidos: PartidoRival[]; rivalId: string; nombre: string }) {
  const { leidos, cargando } = usePartidosLado(partidos, rivalId);
  const r = useMemo(() => balonesProblema(leidos), [leidos]);
  const [vista, setVista] = useState<Vista>("receptores");
  const [sel, setSel] = useState("");
  if (!r) {
    if (!cargando) return null;
    return (
      <Bloque titulo="¿A qué rival apretar?" id="x-idea-2137968394867753304-1" className="mt-8">
        <p className="text-sm text-white/60">Leyendo el evento a evento de sus partidos…</p>
      </Bloque>
    );
  }
  const top = r.receptores[0];
  const parejas = r.parejas.slice(0, 8);
  const elegida = parejas.find((q) => `${q.de}>${q.a}` === sel) ?? null;
  const frase = top ? (
    <>
      Apretar a {top.nombre}: {pc(top.pct)} de sus balones en su campo son un problema (equipo, {pc(r.pct)})
    </>
  ) : (
    <>{pc(r.pct)} de los balones que {nombre} recibe en su campo acaban siendo un problema</>
  );
  return (
    <Bloque
      id="x-idea-2137968394867753304-1"
      className="mt-8"
      titulo="¿A qué rival apretar? · balones problema"
      frase={frase}
      accion={<Pastilla color={r.partidos < 3 ? ESTADO.neutro : ORO_CP}>{r.partidos < 3 ? "tendencia" : `Opta · ${r.partidos} partidos`}</Pastilla>}
      info={
        <>
          <p>Cada pase completado de {nombre} que empieza y acaba en su campo (sin saques de banda ni córners). Es «balón problema» si en los {VENTANA_S} s siguientes el que lo recibe la pierde, la despeja, falla su siguiente pase o se la quitan antes de jugarla.</p>
          <p className="mt-1">Receptores con {MIN_RECIBIDOS} balones o más; pasadores con {MIN_DADOS} o más. En el campo, las parejas con 2 balones problema o más: la flecha va de dónde suele salir el pase a dónde lo recibe; el grosor, cuántos. Toca una para ver sus jugadas.</p>
          <p className="mt-1">Sin tracking no se sabe a qué distancia estaba el que presiona: es lo que le pasa al balón, no cuánta presión tenía. Sin media de la liga: se compara con la del propio equipo. Evento a evento de Opta, sus últimos {r.partidos} partidos.</p>
        </>
      }
    >
      <Segmentos
        etiqueta="Qué ver"
        valor={vista}
        onCambia={setVista}
        opciones={[
          { k: "receptores", t: "Quién los recibe", n: r.receptores.length },
          { k: "pasadores", t: "Quién los da", n: r.pasadores.length },
          { k: "parejas", t: "Parejas en el campo", n: parejas.length, off: !parejas.length },
        ]}
      />
      <div className="mt-3 min-w-0">
        {vista === "receptores" && <Filas filas={r.receptores.slice(0, 8)} media={r.pct} que="recibe" />}
        {vista === "pasadores" && <Filas filas={r.pasadores.slice(0, 8)} media={r.pct} que="da" />}
        {vista === "parejas" && (
          <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
            <CampoParejas parejas={parejas} sel={sel} onSel={setSel} />
            <div className="min-w-0">
              {elegida ? (
                <>
                  <p className="text-[13px] font-semibold text-white">
                    {elegida.deNombre} → {elegida.aNombre}: <span className="font-mono tabular-nums">{elegida.problemas}/{elegida.balones}</span> ({pc(elegida.pct)})
                  </p>
                  <ul className="mt-1.5 grid gap-1">
                    {elegida.jugadas.map((j, k) => (
                      <li key={k} className="flex min-w-0 flex-wrap items-baseline gap-x-2 rounded-lg bg-white/[0.03] px-2 py-1 text-[12px] text-white/75">
                        <b className="font-mono tabular-nums text-white">{j.minuto}</b>
                        <span className="min-w-0 truncate">
                          contra {contraCorto(j.contra)} {fechaCorta(j.fecha)}
                        </span>
                        <span className="ml-auto text-white/55">{TEXTO_PROBLEMA[j.como]}</span>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <ul className="grid gap-1">
                  {parejas.map((q) => (
                    <li key={`${q.de}>${q.a}`}>
                      <button type="button" onClick={() => setSel(`${q.de}>${q.a}`)} className="flex min-h-[36px] w-full min-w-0 items-center gap-2 rounded-lg bg-white/[0.03] px-2 text-left text-[12px] text-white/80 hover:bg-white/[0.06]">
                        <span className="min-w-0 flex-1 truncate">
                          {q.deNombre} → <b className="text-white">{q.aNombre}</b>
                        </span>
                        <span className="font-mono tabular-nums text-white/60">
                          {q.problemas}/{q.balones}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </Bloque>
  );
}
