"use client";

/**
 * Mediocentro de área a área (01/01/2027, idea de X): los mediocentros de la
 * categoría en el plano acciones defensivas/90 contra toques en el área
 * rival/90, los cuatro cuadrantes y, al lado, la diferencia con balón.
 * La cuenta vive en lib/duelos-area-a-area.ts.
 */
import { useState } from "react";

import { ORO, tinta } from "@/components/data/graficas";
import { InterruptorNombres, vaRotulado, type ModoRotulos } from "@/components/data/visual/InterruptorNombres";
import { InfoTip } from "@/components/ui/kit";
import { CON_BALON, LECTURA_CUADRANTE, MINUTOS_AREA_A_AREA, type MedioMarcado, type PlanoAreaAArea } from "@/lib/duelos-area-a-area";

const coma = (v: number, d = 1) => v.toLocaleString("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d });
const NARANJA = "#D95F02";
const W = 320;
const H = 220;
const M = { izq: 30, der: 10, arr: 12, aba: 30 };
const colorDe = (m: MedioMarcado) => (m.lado === "nuestro" ? ORO : NARANJA);

export function AreaAArea({ p, equipo, id }: { p: PlanoAreaAArea; equipo: string; id?: string }) {
  const [rotulos, setRotulos] = useState<ModoRotulos>("todos");
  const { vara, marcados, medianaDef, medianaArea } = p;
  const xs = [...vara.map((c) => c.def), ...marcados.map((c) => c.def)];
  const ys = [...vara.map((c) => c.area), ...marcados.map((c) => c.area)];
  const xMin = Math.max(0, Math.floor(Math.min(...xs) - 0.5));
  const xMax = Math.ceil(Math.max(...xs) + 0.5);
  const yMin = 0;
  const yMax = Math.max(1, Math.ceil((Math.max(...ys) + 0.2) * 2) / 2);
  const ancho = W - M.izq - M.der;
  const alto = H - M.arr - M.aba;
  const sx = (v: number) => M.izq + ((v - xMin) / (xMax - xMin || 1)) * ancho;
  const sy = (v: number) => M.arr + alto - ((v - yMin) / (yMax - yMin || 1)) * alto;
  const pasoX = xMax - xMin > 10 ? 2 : 1;
  const marcasX = Array.from({ length: Math.floor((xMax - xMin) / pasoX) + 1 }, (_, i) => xMin + i * pasoX);
  const pasoY = yMax > 3 ? 1 : 0.5;
  const marcasY = Array.from({ length: Math.floor(yMax / pasoY) + 1 }, (_, i) => i * pasoY);
  const marcadosSet = new Set(marcados.map((m) => `${m.jugador}|${m.equipo}`));
  const pocos = marcados.filter((m) => m.poca);
  const mx = sx(medianaDef);
  const my = sy(medianaArea);
  const rotulo = (t: string, x: number, y: number, anchor: "start" | "end") => (
    <text x={x} y={y} textAnchor={anchor} fontSize={10} fontWeight={700} style={{ fill: tinta(0.42), letterSpacing: "0.06em" }}>{t.toUpperCase()}</text>
  );

  return (
    <div id={id} className="mt-3 min-w-0 rounded-xl border p-3" style={{ borderColor: tinta(0.1) }} onClick={(e) => e.stopPropagation()}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[12px] font-semibold text-white/80">
          ¿De área a área? · los mediocentros del duelo frente a los {vara.length} de la categoría con {MINUTOS_AREA_A_AREA}′ o más
        </p>
        <InfoTip etiqueta="Cómo se lee: de área a área">
          Eje X: acciones defensivas por 90 (entradas, intercepciones, duelos defensivos… de Wyscout, en todo el campo). Eje Y: toques en el área rival por 90. Las rayas son la mediana de los mediocentros (DMF/CMF) de la categoría con {MINUTOS_AREA_A_AREA}′ o más y parten el plano en cuatro: área a área, llegador, de contención y de enlace. En oro, los nuestros; en naranja, los de {equipo}; en gris, el resto de la categoría. A la derecha, lo que hacen con balón: dos con el mismo recorrido pueden ser muy distintos con el pase.
        </InfoTip>
      </div>
      <div className="mt-2">
        <InterruptorNombres rotulos={rotulos} onRotulos={setRotulos} cuantos={marcados.length} />
      </div>

      <div className="mt-2 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,13rem)]">
        <svg viewBox={`0 0 ${W} ${H}`} className="grafico-cabe h-auto w-full" role="img" aria-label="Acciones defensivas por 90 contra toques en el área rival por 90 de los mediocentros">
          {marcasX.map((v) => (
            <g key={`x${v}`}>
              <line x1={sx(v)} x2={sx(v)} y1={M.arr} y2={M.arr + alto} stroke={tinta(0.06)} />
              <text x={sx(v)} y={H - M.aba + 12} textAnchor="middle" fontSize={10.5} fill={tinta(0.5)}>{v}</text>
            </g>
          ))}
          {marcasY.map((v) => (
            <g key={`y${v}`}>
              <line x1={M.izq} x2={W - M.der} y1={sy(v)} y2={sy(v)} stroke={tinta(0.06)} />
              <text x={M.izq - 4} y={sy(v) + 3} textAnchor="end" fontSize={10.5} fill={tinta(0.5)}>{coma(v, v % 1 ? 1 : 0)}</text>
            </g>
          ))}
          <text x={M.izq + ancho / 2} y={H - 4} textAnchor="middle" fontSize={11} fill={tinta(0.6)}>Acciones defensivas / 90</text>
          <text x={9} y={M.arr + alto / 2} textAnchor="middle" fontSize={11} fill={tinta(0.6)} transform={`rotate(-90 9 ${M.arr + alto / 2})`}>Toques en el área rival / 90</text>

          <rect x={mx} y={M.arr} width={Math.max(0, W - M.der - mx)} height={Math.max(0, my - M.arr)} style={{ fill: "rgba(200,169,107,0.10)" }} />
          <line x1={mx} x2={mx} y1={M.arr} y2={M.arr + alto} stroke={tinta(0.35)} strokeDasharray="3 3" />
          <line x1={M.izq} x2={W - M.der} y1={my} y2={my} stroke={tinta(0.35)} strokeDasharray="3 3" />
          {rotulo("área a área", W - M.der - 3, M.arr + 10, "end")}
          {rotulo("llegador", M.izq + 3, M.arr + 10, "start")}
          {rotulo("de contención", W - M.der - 3, M.arr + alto - 4, "end")}
          {rotulo("de enlace", M.izq + 3, M.arr + alto - 4, "start")}

          {vara
            .filter((c) => !marcadosSet.has(`${c.jugador}|${c.equipo}`))
            .map((c) => (
              <circle key={`${c.jugador}|${c.equipo}`} cx={sx(c.def)} cy={sy(c.area)} r={2.2} fill={tinta(0.18)}>
                <title>{`${c.jugador} (${c.equipo}): ${coma(c.def)} acciones defensivas y ${coma(c.area, 2)} toques en el área rival por 90 · ${c.minutos}′`}</title>
              </circle>
            ))}

          {marcados.map((c) => {
            const x = sx(c.def);
            const y = sy(c.area);
            const izq = x > W - 80;
            const color = colorDe(c);
            return (
              <g key={`${c.lado}|${c.jugador}|${c.equipo}`}>
                <title>{`${c.corto}: ${coma(c.def)} acciones defensivas y ${coma(c.area, 2)} toques en el área rival por 90${c.remates !== null ? `, ${coma(c.remates, 2)} remates` : ""} · ${c.minutos}′ · ${c.cuadrante}${c.poca ? ` (menos de ${MINUTOS_AREA_A_AREA}′: poca muestra)` : ""}`}</title>
                <circle cx={x} cy={y} r={5} fill={c.poca ? "transparent" : color} stroke={color} strokeWidth={1.8} strokeDasharray={c.poca ? "2 2" : undefined} />
                {vaRotulado(rotulos, true) && (
                  <text x={x + (izq ? -8 : 8)} y={y + 3.5} textAnchor={izq ? "end" : "start"} className="fuente-club" fontSize={12} fontWeight={700} style={{ fill: tinta(0.9), textTransform: "uppercase" }}>
                    {c.corto}
                    {c.poca ? " ⚠" : ""}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        <div className="flex min-w-0 flex-col gap-2 text-xs">
          {marcados.map((m) => (
            <div key={`${m.lado}|${m.jugador}`} className="min-w-0">
              <p className="fuente-club text-[16px] font-bold uppercase leading-tight" style={{ color: colorDe(m) }}>
                {m.corto} <span className="text-[12px] font-semibold normal-case text-white/60">· {m.cuadrante}</span>
              </p>
              <p className="tabular-nums text-white/55">
                {coma(m.area, 2)} toques en el área rival (mediana {coma(medianaArea, 2)}) y {coma(m.def)} acciones defensivas (mediana {coma(medianaDef)}): {LECTURA_CUADRANTE[m.cuadrante]}.
                {m.poca ? ` Sólo ${m.minutos}′: poca muestra.` : ""}
              </p>
            </div>
          ))}
        </div>
      </div>

      <ConBalon p={p} />

      {pocos.length > 0 && (
        <p className="mt-2 text-[11px] leading-snug text-white/45">
          A rayas y con ⚠, menos de {MINUTOS_AREA_A_AREA}′: {pocos.map((c) => `${c.corto} (${c.minutos}′)`).join(", ")}; su sitio en el plano es poco fiable.
        </p>
      )}
    </div>
  );
}

/** Con balón: cada métrica, una barra por mediocentro con la mediana de la categoría. */
function ConBalon({ p }: { p: PlanoAreaAArea }) {
  return (
    <div className="mt-3 border-t pt-2" style={{ borderColor: tinta(0.08) }}>
      <p className="text-[11px] font-semibold uppercase tracking-wider text-white/50">Con balón · no es lo mismo llegar que jugar</p>
      <div className="mt-1.5 grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
        {CON_BALON.map(({ columna, corto }, k) => {
          const pct = /%\s*$/.test(columna);
          const vals = p.marcados.map((m) => m.conBalon[k]);
          const med = p.medianaBalon[k];
          const tope = Math.max(...vals.filter((v): v is number => v !== null), med ?? 0, pct ? 100 : 0.1);
          if (vals.every((v) => v === null)) return null;
          return (
            <div key={columna} className="min-w-0">
              <p className="text-[11px] text-white/60">
                {corto}
                {med !== null && <span className="text-white/40"> · mediana {pct ? `${Math.round(med)} %` : coma(med, 2)}</span>}
              </p>
              {p.marcados.map((m, i) => {
                const v = vals[i];
                return (
                  <div key={`${m.lado}|${m.jugador}`} className="mt-0.5 grid min-w-0 grid-cols-[5.5rem_minmax(0,1fr)_3rem] items-center gap-1.5">
                    <span className="truncate text-[11px] text-white/70">{m.corto}</span>
                    <span className="relative h-2 rounded-full" style={{ background: tinta(0.06) }}>
                      {v !== null && <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${(v / tope) * 100}%`, background: colorDe(m) }} />}
                      {med !== null && <span className="absolute -inset-y-0.5 w-px" style={{ left: `${(med / tope) * 100}%`, background: tinta(0.55) }} />}
                    </span>
                    <span className="text-right font-mono text-[11px] tabular-nums text-white/75">{v === null ? "—" : pct ? `${Math.round(v)} %` : coma(v, 2)}</span>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
