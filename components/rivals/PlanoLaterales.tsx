"use client";

/*
| EL LATERAL RIVAL: ¿SUBE Y DEFIENDE, O DEJA LA ESPALDA? (04/12/2026, idea de X)
|
| Plano de dos ejes con los laterales y carrileros de su grupo con 630′ o más:
| en horizontal, el índice de ataque; en vertical, el de defensa (las cuentas,
| en `lib/rivals/laterales-plano.ts`). Los del rival, en oro; las líneas, la
| mediana del grupo, que parte el plano en completo, ofensivo, defensivo y
| discreto. Va en la página (debajo de «Cómo llega») y en la ficha del
| lateral, con él elegido.
*/

import { useEffect, useRef, useState } from "react";

import { ORO, tinta } from "@/components/data/graficas";
import { chipInk } from "@/lib/theme";
import {
  CUADRANTES,
  METRICAS_ATAQUE,
  METRICAS_DEFENSA,
  MINUTOS_PLANO_LATERAL,
  cuadranteDe,
  type PlanoLaterales as Plano,
} from "@/lib/rivals/laterales-plano";
import { puestoEnPalabras } from "@/lib/posiciones";

const lista = (m: readonly { nombre: string }[]) => `${m.slice(0, -1).map((x) => x.nombre).join(", ")} y ${m[m.length - 1].nombre}`;

export function PlanoLaterales({
  plano,
  equipo,
  nombreDe = (n) => n,
  foco: focoInicial,
  id,
  abreJugador,
  carrileros = false,
  puestoDe,
}: {
  plano: Plano;
  equipo: string;
  /** El nombre de Wyscout, como lo llama su ficha. */
  nombreDe?: (wyscout: string) => string;
  /** El nombre de Wyscout del lateral que se abre elegido. */
  foco?: string;
  id?: string;
  /** Abre su ficha, si la tiene. */
  abreJugador?: (wyscout: string) => (() => void) | null;
  /** 15/12/2026 (jueces, fútbol): con línea de tres atrás (3-4-3, 3-5-2, 5-3-2) son carrileros y el título lo dice. */
  carrileros?: boolean;
  /** El puesto en su once marcado («carrilero izquierdo»), si es titular; vacío si no. */
  puestoDe?: (wyscout: string) => string;
}) {
  const caja = useRef<HTMLDivElement>(null);
  const [ancho, setAncho] = useState(760);
  const [visto, setVisto] = useState<string | null>(null);

  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setAncho(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /* 15/12/2026 (jueces, fútbol): sin siglas inglesas («LB»): el puesto de su once o, si no, la sigla en palabras. */
  const enPalabras = (p: { jugador: string; posicion: string; suyo?: boolean }) => {
    const enOnce = p.suyo ? puestoDe?.(p.jugador) : "";
    if (enOnce) return `${enOnce} de su once`;
    return puestoEnPalabras(String(p.posicion ?? "").split(",")[0] ?? "") || p.posicion;
  };

  const suyos = plano.puntos.filter((p) => p.suyo).sort((a, b) => b.minutos - a.minutos);
  if (!suyos.length) return null;

  const foco = suyos.find((p) => p.jugador === visto) ?? suyos.find((p) => p.jugador === focoInicial) ?? suyos[0];
  const cuadrante = cuadranteDe(foco, plano);

  const estrecho = ancho < 560;
  const W = estrecho ? 420 : 760;
  const H = estrecho ? 420 : 440;
  const M = { l: 44, r: 14, t: 18, b: 44 };
  const anchoP = W - M.l - M.r;
  const altoP = H - M.t - M.b;
  const sx = (v: number) => M.l + (v / 100) * anchoP;
  const sy = (v: number) => M.t + altoP - (v / 100) * altoP;
  const letra = estrecho ? 13 : 12;
  const medX = plano.medianaAtaque;
  const medY = plano.medianaDefensa;
  const esquinas = [
    { texto: "defensivo", x: sx(2), y: sy(97), fin: false },
    { texto: "completo", x: sx(98), y: sy(97), fin: true },
    { texto: "discreto", x: sx(2), y: sy(3), fin: false },
    { texto: "ofensivo", x: sx(98), y: sy(3), fin: true },
  ];
  const ordenados = [...plano.puntos].sort((a, b) => Number(a.suyo) - Number(b.suyo) || Number(a === foco) - Number(b === foco));
  const ambito = plano.ambito === "grupo" ? "su grupo de Primera RFEF" : "la categoría (no está en el grupo de los Team Stats de Wyscout)";

  return (
    <div ref={caja} id={id} className="min-w-0 scroll-mt-52 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <p className="text-[11px] uppercase tracking-wider text-white/40">{carrileros ? "Sus carrileros" : "Sus laterales"} · ¿sube y defiende, o deja la espalda?</p>
      <p className="mt-1 text-base font-semibold">
        <span style={{ color: chipInk(ORO) }}>{nombreDe(foco.jugador)}</span> {CUADRANTES[cuadrante].titulo.toLowerCase()}
        <span className="font-normal text-white/60"> · {CUADRANTES[cuadrante].lectura}</span>
      </p>
      <p className="mt-0.5 text-xs text-white/50">
        Los laterales y carrileros de {equipo} contra los {plano.referencia} de {ambito} con {MINUTOS_PLANO_LATERAL}′ o más (Wyscout). Derecha,
        índice de ataque: media de sus percentiles en {lista(METRICAS_ATAQUE)}. Arriba, índice de defensa: la de {lista(METRICAS_DEFENSA)}. Las
        líneas, la mediana del grupo.
      </p>

      {suyos.length > 1 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {suyos.map((p) => (
            <button
              key={p.jugador}
              type="button"
              onClick={() => setVisto(p.jugador)}
              className={`min-h-[32px] rounded-full border px-2.5 py-1 text-xs transition ${
                p === foco ? "border-[#C8A96B]/50 bg-[#C8A96B]/15 text-[#C8A96B]" : "border-white/10 bg-white/[0.03] text-white/70 hover:bg-white/[0.07]"
              }`}
            >
              {nombreDe(p.jugador)}
            </button>
          ))}
        </div>
      )}

      <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto mt-2 h-auto w-full max-w-[860px]" role="img" aria-label="Índice de ataque frente a índice de defensa de los laterales del grupo, en percentil">
        {/* El cuadrante que se ataca: el ofensivo, abajo a la derecha. */}
        <rect x={sx(medX)} y={sy(medY)} width={sx(100) - sx(medX)} height={sy(0) - sy(medY)} fill={ORO} fillOpacity={0.08} />
        {[0, 25, 50, 75, 100].map((v) => (
          <g key={v}>
            <line x1={sx(v)} x2={sx(v)} y1={sy(0)} y2={sy(100)} stroke="currentColor" strokeOpacity={0.08} />
            <line x1={sx(0)} x2={sx(100)} y1={sy(v)} y2={sy(v)} stroke="currentColor" strokeOpacity={0.08} />
            <text x={sx(v)} y={sy(0) + 16} textAnchor="middle" fontSize={letra - 1} fill="currentColor" fillOpacity={0.55}>{v}</text>
            <text x={sx(0) - 6} y={sy(v) + 4} textAnchor="end" fontSize={letra - 1} fill="currentColor" fillOpacity={0.55}>{v}</text>
          </g>
        ))}
        <line x1={sx(medX)} x2={sx(medX)} y1={sy(0)} y2={sy(100)} stroke="currentColor" strokeOpacity={0.45} strokeDasharray="5 4" />
        <line x1={sx(0)} x2={sx(100)} y1={sy(medY)} y2={sy(medY)} stroke="currentColor" strokeOpacity={0.45} strokeDasharray="5 4" />
        {esquinas.map((e) => (
          <text key={e.texto} x={e.x} y={e.y + (e.y < H / 2 ? letra : 0)} textAnchor={e.fin ? "end" : "start"} fontSize={letra - 1} fontWeight={700} letterSpacing="0.08em" fill="currentColor" fillOpacity={0.5}>
            {e.texto.toUpperCase()}
          </text>
        ))}
        {ordenados.map((p) => {
          const esFoco = p === foco;
          const nombre = nombreDe(p.jugador);
          const derecha = p.ataque > 70;
          return (
            <g key={`${p.jugador}|${p.equipo}`} style={p.suyo ? { cursor: "pointer" } : undefined} onClick={p.suyo ? () => setVisto(p.jugador) : undefined}>
              <circle
                cx={sx(p.ataque)}
                cy={sy(p.defensa)}
                r={p.suyo ? (esFoco ? 8 : 6.5) : estrecho ? 4.5 : 3.8}
                fill={p.suyo ? ORO : tinta(0.3)}
                fillOpacity={p.suyo && p.corto ? 0.6 : 1}
                stroke={p.suyo ? "var(--background)" : "none"}
                strokeWidth={1.5}
              >
                <title>{`${nombre} · ${p.equipo} · ${enPalabras(p)} · ${p.minutos}′ · ataque P${p.ataque} · defensa P${p.defensa}`}</title>
              </circle>
              {p.suyo && (
                <text
                  x={sx(p.ataque) + (derecha ? -11 : 11)}
                  y={sy(p.defensa) - 8}
                  textAnchor={derecha ? "end" : "start"}
                  fontSize={esFoco ? letra + 2 : letra}
                  fontWeight={esFoco ? 800 : 600}
                  style={{ fill: chipInk(ORO), paintOrder: "stroke", stroke: "var(--background)", strokeWidth: 2.5, strokeLinejoin: "round" }}
                >
                  {nombre}
                </text>
              )}
            </g>
          );
        })}
        <text x={sx(50)} y={H - 8} textAnchor="middle" fontSize={letra} fontWeight={700} letterSpacing="0.08em" fill="currentColor" fillOpacity={0.75}>ÍNDICE DE ATAQUE · PERCENTIL</text>
        <text x={13} y={sy(50)} textAnchor="middle" fontSize={letra} fontWeight={700} letterSpacing="0.08em" fill="currentColor" fillOpacity={0.75} transform={`rotate(-90 13 ${sy(50)})`}>
          ÍNDICE DE DEFENSA · PERCENTIL
        </text>
      </svg>

      {/* Lo suyo en texto: en el móvil no se puede pasar el ratón. */}
      <div className="mt-2 space-y-1">
        {suyos.map((p) => {
          const c = cuadranteDe(p, plano);
          const abre = abreJugador?.(p.jugador) ?? null;
          return (
            <p key={p.jugador} className="text-[13px] text-white/80">
              <span className="mr-1" style={{ color: chipInk(ORO) }}>●</span>
              {abre ? (
                <button type="button" onClick={abre} className="font-bold underline decoration-dotted underline-offset-2">
                  {nombreDe(p.jugador)}
                </button>
              ) : (
                <b>{nombreDe(p.jugador)}</b>
              )}
              : {CUADRANTES[c].titulo.toLowerCase()}, {CUADRANTES[c].lectura} · ataque P{p.ataque} · defensa P{p.defensa}
              <span className="text-white/55">
                {" "}· {enPalabras(p)} · {p.minutos.toLocaleString("es-ES")}′{p.corto ? `, menos de ${MINUTOS_PLANO_LATERAL}′: tendencia` : ""}
              </span>
            </p>
          );
        })}
      </div>
    </div>
  );
}
