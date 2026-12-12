"use client";

/*
| EL 9 QUE SUMA SIN MARCAR (12/12/2026, idea de X)
|
| Un plano para los delanteros (puestoDe = "DEL"): a la derecha, un índice de
| trabajo; arriba, goles sin penalti por 90. Separa al 9 que no marca y además
| no aporta del 9 que no marca pero sostiene el modelo.
|
| Índice de trabajo = media de tres percentiles contra los delanteros del
| grupo elegido (sub-21, sub-23 o todos) con 450′ o más:
| - duelos: duelos atacantes ganados/90 = «Duelos atacantes/90» × «Duelos
|   atacantes ganados, %»,
| - profundidad: la media de los percentiles de «Aceleraciones/90» y
|   «Carreras en progresión/90»,
| - presión: «Acciones defensivas realizadas/90». La descarga de jugadores de
|   Wyscout no trae recuperaciones en campo rival por jugador: es lo más
|   cercano que hay, y se dice en la tarjeta.
| Goles sin penalti/90 = «Goles, excepto los penaltis/90» de Wyscout, en valor.
| Los nuestros, en oro, se ven siempre aunque no lleguen a los minutos o pasen
| de la edad del grupo.
*/

import { useEffect, useMemo, useRef, useState } from "react";

import { ORO, tinta } from "@/components/data/graficas";
import { chipInk } from "@/lib/theme";
import { esNuestro, MINUTOS_MINIMOS, percentilEnPlantilla, puestoDe, valorDe } from "@/lib/data-analisis/individual";
import type { FilaJugador } from "@/lib/data-analisis/leer";
import { REFERENCIAS, type Referencia } from "@/lib/comparativa-u21";
import { anclaPedida } from "@/lib/ancla-pedida";

export const MINUTOS_NUEVE = 450;
const ID = "x-idea-2129634156820750412-1";

const DUELOS = "Duelos atacantes/90";
const DUELOS_PCT = "Duelos atacantes ganados, %";
const ACELERACIONES = "Aceleraciones/90";
const CARRERAS = "Carreras en progresión/90";
const PRESION = "Acciones defensivas realizadas/90";
const GOLES = "Goles, excepto los penaltis/90";

type Crudo = { duelos: number | null; acel: number | null; carreras: number | null; presion: number | null; goles: number | null };

type Punto = {
  jugador: FilaJugador;
  nuestro: boolean;
  trabajo: number;
  duelos: number;
  profundidad: number;
  presion: number;
  goles: number;
};

const finito = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);

function crudoDe(j: FilaJugador): Crudo {
  const d = valorDe(j, DUELOS);
  const p = valorDe(j, DUELOS_PCT);
  return {
    duelos: finito(d) && finito(p) ? (d * p) / 100 : null,
    acel: finito(valorDe(j, ACELERACIONES)) ? valorDe(j, ACELERACIONES) : null,
    carreras: finito(valorDe(j, CARRERAS)) ? valorDe(j, CARRERAS) : null,
    presion: finito(valorDe(j, PRESION)) ? valorDe(j, PRESION) : null,
    goles: finito(valorDe(j, GOLES)) ? valorDe(j, GOLES) : null,
  };
}

const mediana = (v: number[]) => {
  if (!v.length) return 0;
  const o = [...v].sort((a, b) => a - b);
  const m = Math.floor(o.length / 2);
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
};

const num = (v: number) => v.toFixed(2).replace(".", ",");

type Lectura = "completo" | "sostiene" | "golea" | "noaporta";

const LECTURAS: Record<Lectura, { titulo: string; plan: string }> = {
  completo: { titulo: "marca y trabaja", plan: "el 9 completo" },
  sostiene: { titulo: "suma sin marcar", plan: "fija, gana duelos y presiona: sostiene el modelo" },
  golea: { titulo: "vive del gol", plan: "marca, pero aporta poco sin balón y en duelos" },
  noaporta: { titulo: "ni marca ni trabaja", plan: "por debajo en las dos" },
};

export function NueveSinGol({
  jugadores,
  refe,
  refLabel,
  elegido,
  nombreDe,
}: {
  jugadores: FilaJugador[];
  refe: Referencia;
  refLabel: string;
  elegido: string | null;
  nombreDe: (j: FilaJugador) => string;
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

  const edad = REFERENCIAS.find((r) => r.key === refe)?.edad ?? 21;

  const { puntos, grupo, medX, medY, maxY } = useMemo(() => {
    const delanteros = jugadores.filter((j) => j.temporada === "actual" && j.minutos >= MINUTOS_MINIMOS && puestoDe(j.posicion) === "DEL");
    const grupo = delanteros.filter((j) => j.edad > 0 && j.edad <= edad && j.minutos >= MINUTOS_NUEVE);
    if (grupo.length < 5) return { puntos: [] as Punto[], grupo, medX: 50, medY: 0, maxY: 1 };
    const crudosGrupo = grupo.map(crudoDe);
    const columna = (k: keyof Crudo) => crudosGrupo.map((c) => c[k]).filter(finito);
    const vara = { duelos: columna("duelos"), acel: columna("acel"), carreras: columna("carreras"), presion: columna("presion") };
    const pct = (v: number | null, k: keyof typeof vara) => (finito(v) ? percentilEnPlantilla(v, vara[k], true) : null);
    const enGrupo = new Set(grupo);
    const aPunto = (j: FilaJugador): Punto | null => {
      const c = crudoDe(j);
      if (!finito(c.goles)) return null;
      const duelos = pct(c.duelos, "duelos");
      const acel = pct(c.acel, "acel");
      const carreras = pct(c.carreras, "carreras");
      const presion = pct(c.presion, "presion");
      const prof = [acel, carreras].filter(finito);
      if (!finito(duelos) || !finito(presion) || !prof.length) return null;
      const profundidad = Math.round(prof.reduce((s, x) => s + x, 0) / prof.length);
      return {
        jugador: j,
        nuestro: esNuestro(j),
        duelos,
        profundidad,
        presion,
        trabajo: Math.round((duelos + profundidad + presion) / 3),
        goles: c.goles,
      };
    };
    const delGrupo = grupo.map(aPunto).filter((p): p is Punto => p !== null);
    const nuestrosFuera = delanteros
      .filter((j) => esNuestro(j) && !enGrupo.has(j))
      .map(aPunto)
      .filter((p): p is Punto => p !== null);
    const todos = [...delGrupo, ...nuestrosFuera];
    const tope = Math.max(0.3, ...todos.map((p) => p.goles));
    return {
      puntos: todos,
      grupo,
      medX: mediana(delGrupo.map((p) => p.trabajo)),
      medY: mediana(delGrupo.map((p) => p.goles)),
      maxY: Math.ceil(tope * 10) / 10,
    };
  }, [jugadores, edad]);

  const nuestros = useMemo(() => puntos.filter((p) => p.nuestro).sort((a, b) => b.jugador.minutos - a.jugador.minutos), [puntos]);

  if (!nuestros.length || grupo.length < 5) {
    if (!anclaPedida(ID)) return null;
    return (
      <div ref={caja} id={ID} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-white/60">
        Delanteros · contribución sin gol: {grupo.length < 5
          ? `hay menos de 5 delanteros de ${refLabel.toLowerCase()} con ${MINUTOS_NUEVE}′ o más, así que no hay plano. Prueba con «Todos» en «Contra».`
          : "ninguno de nuestros delanteros tiene aún 90′ con duelos, carreras, acciones defensivas y goles en la descarga de Wyscout."}
      </div>
    );
  }

  const lecturaDe = (p: Punto): Lectura =>
    p.trabajo >= medX && p.goles >= medY ? "completo" : p.trabajo >= medX ? "sostiene" : p.goles >= medY ? "golea" : "noaporta";

  const foco =
    nuestros.find((p) => p.jugador.jugador === visto) ?? nuestros.find((p) => p.jugador.jugador === elegido) ?? nuestros[0];

  const estrecho = ancho < 560;
  const W = estrecho ? 420 : 760;
  const H = estrecho ? 420 : 470;
  const M = { l: 48, r: 14, t: 18, b: 44 };
  const anchoP = W - M.l - M.r;
  const altoP = H - M.t - M.b;
  const sx = (v: number) => M.l + (v / 100) * anchoP;
  const sy = (v: number) => M.t + altoP - (v / maxY) * altoP;
  const letra = estrecho ? 13 : 12;
  const marcasY = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round(f * maxY * 100) / 100);
  const esquinas = [
    { texto: "vive del gol", x: sx(2), y: sy(maxY * 0.97), fin: false },
    { texto: "marca y trabaja", x: sx(98), y: sy(maxY * 0.97), fin: true },
    { texto: "ni marca ni trabaja", x: sx(2), y: sy(maxY * 0.03), fin: false },
    { texto: "suma sin marcar", x: sx(98), y: sy(maxY * 0.03), fin: true },
  ];
  const ordenados = [...puntos].sort((a, b) => Number(a.nuestro) - Number(b.nuestro));

  return (
    <div ref={caja} id={ID} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <p className="text-[11px] uppercase tracking-wider text-white/40">Delanteros · contribución sin gol</p>
      <p className="mt-1 text-base font-semibold">
        <span style={{ color: chipInk(ORO) }}>{nombreDe(foco.jugador)}</span> {LECTURAS[lecturaDe(foco)].titulo}
        <span className="font-normal text-white/55"> · {LECTURAS[lecturaDe(foco)].plan}</span>
      </p>
      <p className="mt-0.5 text-xs text-white/45">
        Contra los {grupo.length} delanteros de {refLabel.toLowerCase()} con {MINUTOS_NUEVE}′ o más. Derecha, índice de trabajo: la media de
        sus percentiles en duelos atacantes ganados/90, profundidad (aceleraciones y carreras en progresión/90) y presión (acciones
        defensivas/90; Wyscout no da por jugador las recuperaciones en campo rival). Arriba, goles sin penalti/90. Las líneas, la mediana
        del grupo.
      </p>

      {nuestros.length > 1 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {nuestros.map((p) => (
            <button
              key={p.jugador.jugador}
              type="button"
              onClick={() => setVisto(p.jugador.jugador)}
              className={`rounded-full border px-2.5 py-1 text-xs transition ${
                p === foco ? "border-[#C8A96B]/50 bg-[#C8A96B]/15 text-[#C8A96B]" : "border-white/10 bg-white/[0.03] text-white/65 hover:bg-white/[0.07]"
              }`}
            >
              {nombreDe(p.jugador)}
            </button>
          ))}
        </div>
      )}

      <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto mt-2 h-auto w-full max-w-[860px]" role="img" aria-label="Índice de trabajo frente a goles sin penalti por 90 de los delanteros">
        <rect x={sx(medX)} y={sy(medY)} width={sx(100) - sx(medX)} height={sy(0) - sy(medY)} fill={ORO} fillOpacity={0.08} />
        {[0, 25, 50, 75, 100].map((v) => (
          <g key={`x${v}`}>
            <line x1={sx(v)} x2={sx(v)} y1={sy(0)} y2={sy(maxY)} stroke="currentColor" strokeOpacity={0.08} />
            <text x={sx(v)} y={sy(0) + 16} textAnchor="middle" fontSize={letra - 1} fill="currentColor" fillOpacity={0.5}>{v}</text>
          </g>
        ))}
        {marcasY.map((v) => (
          <g key={`y${v}`}>
            <line x1={sx(0)} x2={sx(100)} y1={sy(v)} y2={sy(v)} stroke="currentColor" strokeOpacity={0.08} />
            <text x={sx(0) - 6} y={sy(v) + 4} textAnchor="end" fontSize={letra - 1} fill="currentColor" fillOpacity={0.5}>{num(v)}</text>
          </g>
        ))}
        <line x1={sx(medX)} x2={sx(medX)} y1={sy(0)} y2={sy(maxY)} stroke="currentColor" strokeOpacity={0.45} strokeDasharray="5 4" />
        <line x1={sx(0)} x2={sx(100)} y1={sy(medY)} y2={sy(medY)} stroke="currentColor" strokeOpacity={0.45} strokeDasharray="5 4" />
        {esquinas.map((e) => (
          <text key={e.texto} x={e.x} y={e.y + (e.y < H / 2 ? letra : 0)} textAnchor={e.fin ? "end" : "start"} fontSize={letra - 1} fontWeight={700} letterSpacing="0.08em" fill="currentColor" fillOpacity={0.45}>
            {e.texto.toUpperCase()}
          </text>
        ))}
        {ordenados.map((p) => {
          const esFoco = p === foco;
          const nombre = nombreDe(p.jugador);
          const derecha = p.trabajo > 70;
          return (
            <g key={`${p.jugador.jugador}|${p.jugador.equipo}`} style={p.nuestro ? { cursor: "pointer" } : undefined} onClick={p.nuestro ? () => setVisto(p.jugador.jugador) : undefined}>
              <circle
                cx={sx(p.trabajo)}
                cy={sy(p.goles)}
                r={p.nuestro ? (esFoco ? 8 : 6.5) : estrecho ? 4.5 : 3.8}
                fill={p.nuestro ? ORO : tinta(0.3)}
                stroke={p.nuestro ? "var(--background)" : "none"}
                strokeWidth={1.5}
              >
                <title>{`${nombre} · ${p.jugador.equipo} · ${p.jugador.edad} años · ${p.jugador.minutos}′ · trabajo P${p.trabajo} (duelos P${p.duelos}, profundidad P${p.profundidad}, presión P${p.presion}) · ${num(p.goles)} goles s/p/90`}</title>
              </circle>
              {p.nuestro && (
                <text
                  x={sx(p.trabajo) + (derecha ? -11 : 11)}
                  y={sy(p.goles) - 8}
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
        <text x={sx(50)} y={H - 8} textAnchor="middle" fontSize={letra} fontWeight={700} letterSpacing="0.08em" fill="currentColor" fillOpacity={0.75}>ÍNDICE DE TRABAJO · PERCENTIL</text>
        <text x={13} y={sy(maxY / 2)} textAnchor="middle" fontSize={letra} fontWeight={700} letterSpacing="0.08em" fill="currentColor" fillOpacity={0.75} transform={`rotate(-90 13 ${sy(maxY / 2)})`}>
          GOLES SIN PENALTI / 90
        </text>
      </svg>

      {/* Lo nuestro en texto: en el móvil no se puede pasar el ratón. */}
      <div className="mt-2 space-y-1">
        {nuestros.map((p) => (
          <p key={p.jugador.jugador} className="text-[13px] text-white/80">
            <span className="mr-1" style={{ color: chipInk(ORO) }}>●</span>
            <b>{nombreDe(p.jugador)}</b>: {LECTURAS[lecturaDe(p)].titulo} · trabajo P{p.trabajo} (duelos P{p.duelos}, profundidad P
            {p.profundidad}, presión P{p.presion}) · {num(p.goles)} goles s/p/90
            <span className="text-white/50">
              {" "}· {p.jugador.minutos}′{p.jugador.minutos < MINUTOS_NUEVE ? `, menos de ${MINUTOS_NUEVE}′: tendencia` : ""}
              {p.jugador.edad > edad ? ` · ${p.jugador.edad} años, por encima de la edad del grupo` : ""}
            </span>
          </p>
        ))}
      </div>
      <p className="mt-2 text-[11px] text-white/40">
        Mediana del grupo: trabajo P{medX}, {num(medY)} goles s/p/90. «Suma sin marcar» = trabajo por encima de la mediana y goles por debajo.
      </p>
    </div>
  );
}
