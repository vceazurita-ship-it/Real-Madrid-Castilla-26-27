"use client";

/*
| LATERALES EN EL CUADRANTE ATAQUE-DEFENSA (04/12/2026, idea de X)
|
| Para decidir qué lateral encaja según el plan: el completo para partidos
| abiertos, el defensivo cuando enfrente hay un extremo peligroso.
|
| Los dos índices son los mismos de la pantalla partidos por fase: el índice
| es la media de los percentiles en las métricas del puesto, y aquí
| - ataque  = la media de los percentiles de sus métricas «con balón»,
| - defensa = la media de los de sus métricas «sin balón»,
| contra los laterales y carrileros (puestoDe = "LAT") del grupo elegido
| (sub-21, sub-23 o todos) con 630′ o más (siete partidos). Los nuestros, en
| oro, se ven siempre aunque no lleguen a los minutos o pasen de la edad.
|
| La flecha de cada nuestro sale de su fila acumulada en la foto semanal de
| Wyscout (`wyscout-instantaneas`, sólo lectura) tomada al cerrar la primera
| vuelta (jornada 19). Mientras la vuelta no se cierra sale de la foto de la
| mitad de lo jugado, y se dice. Esa fila de entonces se mide contra el grupo
| de HOY (no se guardan fotos de toda la categoría), así que la flecha dice
| cuánto ha cambiado él, con la misma vara en los dos extremos.
*/

import { useEffect, useMemo, useRef, useState } from "react";

import { ORO, tinta } from "@/components/data/graficas";
import { chipInk } from "@/lib/theme";
import { esNuestro, MINUTOS_MINIMOS, puestoDe } from "@/lib/data-analisis/individual";
import type { FilaJugador } from "@/lib/data-analisis/leer";
import type { Instantanea } from "@/lib/data-analisis/instantaneas";
import { percentilesDe, REFERENCIAS, type Referencia } from "@/lib/comparativa-u21";
import { useInstantaneas } from "@/hooks/useInstantaneas";

export const MINUTOS_LATERAL = 630;
/** Primera RFEF: grupos de 20, 19 jornadas por vuelta. */
const JORNADAS_VUELTA = 19;

type Indices = { ataque: number; defensa: number };

type Punto = Indices & { jugador: FilaJugador; nuestro: boolean };

type Antes = Indices & { fecha: string; partidos: number; minutos: number };

const media = (v: number[]) => (v.length ? Math.round(v.reduce((s, x) => s + x, 0) / v.length) : null);

const mediana = (v: number[]) => {
  if (!v.length) return 50;
  const o = [...v].sort((a, b) => a - b);
  const m = Math.floor(o.length / 2);
  return o.length % 2 ? o[m] : (o[m - 1] + o[m]) / 2;
};

function indicesDe(j: FilaJugador, grupo: FilaJugador[]): Indices | null {
  const ps = percentilesDe(j, grupo, "LAT");
  const ataque = media(ps.filter((p) => p.metrica.fase === "con").map((p) => p.percentil));
  const defensa = media(ps.filter((p) => p.metrica.fase === "sin").map((p) => p.percentil));
  return ataque === null || defensa === null ? null : { ataque, defensa };
}

const diaMes = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
};

/** Las jornadas que llevaba el equipo en una foto: los partidos del que más ha jugado. */
const jornadasDe = (foto: Instantanea) => Math.max(0, ...foto.jugadores.map((j) => j.partidos));

/*
| Con la posesión ajustada, las cifras de hoy vienen corregidas y las de la
| foto no: se les aplica la misma corrección de su fila de hoy, columna a
| columna, para que la flecha no mida el ajuste.
*/
function filaDeEntonces(hoy: FilaJugador, datos: Record<string, number>, minutos: number, partidos: number): FilaJugador {
  const sin = hoy.datosSinAjustar;
  if (!sin) return { ...hoy, minutos, partidos, datos };
  const ajustados: Record<string, number> = {};
  for (const [c, v] of Object.entries(datos)) {
    const crudo = sin[c];
    const ajustado = hoy.datos[c];
    ajustados[c] = crudo && Number.isFinite(crudo) && Number.isFinite(ajustado) ? v * (ajustado / crudo) : v;
  }
  return { ...hoy, minutos, partidos, datos: ajustados, datosSinAjustar: datos };
}

type Lectura = "completo" | "ataca" | "defiende" | "flojo";

const LECTURAS: Record<Lectura, { titulo: string; plan: string }> = {
  completo: { titulo: "completo", plan: "para partidos abiertos" },
  ataca: { titulo: "más de ataque", plan: "cuando toca ir a por el partido" },
  defiende: { titulo: "más de defensa", plan: "ante un extremo peligroso" },
  flojo: { titulo: "por debajo en las dos", plan: "aún por hacerse" },
};

function cambioDe(antes: Indices, ahora: Indices) {
  const dA = ahora.ataque - antes.ataque;
  const dD = ahora.defensa - antes.defensa;
  const sube = (d: number) => d >= 5;
  const baja = (d: number) => d <= -5;
  const firma = (d: number) => `${d > 0 ? "+" : ""}${d}`;
  const cifras = `ataque ${firma(dA)}, defensa ${firma(dD)}`;
  if (sube(dA) && sube(dD)) return `más completo (${cifras})`;
  if (baja(dA) && baja(dD)) return `baja en las dos (${cifras})`;
  if (sube(dA) && baja(dD)) return `se descompensa hacia el ataque (${cifras})`;
  if (sube(dD) && baja(dA)) return `se descompensa hacia la defensa (${cifras})`;
  if (sube(dA)) return `mejora en ataque (${cifras})`;
  if (sube(dD)) return `mejora en defensa (${cifras})`;
  if (baja(dA)) return `baja en ataque (${cifras})`;
  if (baja(dD)) return `baja en defensa (${cifras})`;
  return `igual que estaba (${cifras})`;
}

export function CuadranteLaterales({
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
  const { historial, cargando } = useInstantaneas();

  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setAncho(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const edad = REFERENCIAS.find((r) => r.key === refe)?.edad ?? 21;

  const { puntos, grupo, medX, medY } = useMemo(() => {
    const laterales = jugadores.filter((j) => j.temporada === "actual" && j.minutos >= MINUTOS_MINIMOS && puestoDe(j.posicion) === "LAT");
    const grupo = laterales.filter((j) => j.edad > 0 && j.edad <= edad && j.minutos >= MINUTOS_LATERAL);
    if (grupo.length < 5) return { puntos: [] as Punto[], grupo, medX: 50, medY: 50 };
    const enGrupo = new Set(grupo);
    const conIndices = (j: FilaJugador): Punto | null => {
      const i = indicesDe(j, grupo);
      return i ? { ...i, jugador: j, nuestro: esNuestro(j) } : null;
    };
    const delGrupo = grupo.map(conIndices).filter((p): p is Punto => p !== null);
    const nuestrosFuera = laterales
      .filter((j) => esNuestro(j) && !enGrupo.has(j))
      .map(conIndices)
      .filter((p): p is Punto => p !== null);
    return {
      puntos: [...delGrupo, ...nuestrosFuera],
      grupo,
      medX: mediana(delGrupo.map((p) => p.ataque)),
      medY: mediana(delGrupo.map((p) => p.defensa)),
    };
  }, [jugadores, edad]);

  const nuestros = useMemo(() => puntos.filter((p) => p.nuestro).sort((a, b) => b.jugador.minutos - a.jugador.minutos), [puntos]);

  /* La foto de partida: cierre de la primera vuelta, o la mitad de lo jugado si aún no se ha cerrado. */
  const partida = useMemo(() => {
    const fotos = historial.fotos;
    if (fotos.length < 2) return null;
    const ahora = jornadasDe(fotos[fotos.length - 1]);
    const meta = Math.min(JORNADAS_VUELTA, Math.floor(ahora / 2));
    const candidatas = fotos.slice(0, -1).filter((f) => jornadasDe(f) <= meta);
    const foto = candidatas.length ? candidatas[candidatas.length - 1] : fotos[0];
    if (jornadasDe(foto) >= ahora) return null;
    return { foto, jornadas: jornadasDe(foto), cerrada: ahora > JORNADAS_VUELTA && meta === JORNADAS_VUELTA };
  }, [historial]);

  const antes = useMemo(() => {
    const m = new Map<FilaJugador, Antes>();
    if (!partida) return m;
    for (const p of nuestros) {
      const f = partida.foto.jugadores.find((x) => x.jugador === p.jugador.jugador);
      if (!f || f.minutos < MINUTOS_MINIMOS || f.minutos >= p.jugador.minutos) continue;
      const i = indicesDe(filaDeEntonces(p.jugador, f.datos, f.minutos, f.partidos), grupo);
      if (i) m.set(p.jugador, { ...i, fecha: partida.foto.tomadaEn, partidos: f.partidos, minutos: f.minutos });
    }
    return m;
  }, [partida, nuestros, grupo]);

  if (!nuestros.length) return null;

  const lecturaDe = (p: Indices): Lectura =>
    p.ataque >= medX && p.defensa >= medY ? "completo" : p.ataque >= medX ? "ataca" : p.defensa >= medY ? "defiende" : "flojo";

  const foco =
    nuestros.find((p) => p.jugador.jugador === visto) ?? nuestros.find((p) => p.jugador.jugador === elegido) ?? nuestros[0];

  const estrecho = ancho < 560;
  const W = estrecho ? 420 : 760;
  const H = estrecho ? 420 : 470;
  const M = { l: 44, r: 14, t: 18, b: 44 };
  const anchoP = W - M.l - M.r;
  const altoP = H - M.t - M.b;
  const sx = (v: number) => M.l + (v / 100) * anchoP;
  const sy = (v: number) => M.t + altoP - (v / 100) * altoP;
  const letra = estrecho ? 13 : 12;
  const esquinas = [
    { texto: "defensivo", x: sx(2), y: sy(97), fin: false },
    { texto: "completo", x: sx(98), y: sy(97), fin: true },
    { texto: "por debajo en las dos", x: sx(2), y: sy(3), fin: false },
    { texto: "ofensivo", x: sx(98), y: sy(3), fin: true },
  ];
  const ordenados = [...puntos].sort((a, b) => Number(a.nuestro) - Number(b.nuestro));
  const desde = partida
    ? partida.cerrada
      ? `al cerrar la primera vuelta (foto del ${diaMes(partida.foto.tomadaEn)}, ${partida.jornadas} jornadas)`
      : `a mitad de lo jugado, porque la primera vuelta aún no se ha cerrado (foto del ${diaMes(partida.foto.tomadaEn)}, ${partida.jornadas} jornadas)`
    : null;

  /* La punta de la flecha, a mano: sin <marker> no hay ids que choquen entre gráficos. */
  const punta = (x1: number, y1: number, x2: number, y2: number) => {
    const a = Math.atan2(y2 - y1, x2 - x1);
    const l = 9;
    const p = (d: number) => `${x2 - l * Math.cos(a + d)},${y2 - l * Math.sin(a + d)}`;
    return `${x2},${y2} ${p(0.45)} ${p(-0.45)}`;
  };

  return (
    <div ref={caja} id="x-idea-2128523256156086507-1" className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
      <p className="text-[11px] uppercase tracking-wider text-white/40">Laterales · ataque contra defensa</p>
      <p className="mt-1 text-base font-semibold">
        <span style={{ color: chipInk(ORO) }}>{nombreDe(foco.jugador)}</span> {LECTURAS[lecturaDe(foco)].titulo}
        <span className="font-normal text-white/55"> · {LECTURAS[lecturaDe(foco)].plan}</span>
      </p>
      <p className="mt-0.5 text-xs text-white/45">
        {grupo.length >= 5
          ? `Contra los ${grupo.length} laterales y carrileros de ${refLabel.toLowerCase()} con ${MINUTOS_LATERAL}′ o más. `
          : `Menos de 5 laterales de ${refLabel.toLowerCase()} con ${MINUTOS_LATERAL}′ o más: no hay plano. `}
        Derecha, índice de ataque: la media de sus percentiles en las métricas con balón del lateral. Arriba, índice de defensa: la de las
        métricas sin balón. Las líneas, la mediana del grupo.
        {desde ? ` La flecha de cada uno de los nuestros sale de dónde estaba ${desde}.` : ""}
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

      {grupo.length >= 5 && (
        <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto mt-2 h-auto w-full max-w-[860px]" role="img" aria-label="Índice de ataque frente a índice de defensa de los laterales, en percentil">
          <rect x={sx(medX)} y={sy(100)} width={sx(100) - sx(medX)} height={sy(medY) - sy(100)} fill={ORO} fillOpacity={0.08} />
          {[0, 25, 50, 75, 100].map((v) => (
            <g key={v}>
              <line x1={sx(v)} x2={sx(v)} y1={sy(0)} y2={sy(100)} stroke="currentColor" strokeOpacity={0.08} />
              <line x1={sx(0)} x2={sx(100)} y1={sy(v)} y2={sy(v)} stroke="currentColor" strokeOpacity={0.08} />
              <text x={sx(v)} y={sy(0) + 16} textAnchor="middle" fontSize={letra - 1} fill="currentColor" fillOpacity={0.5}>{v}</text>
              <text x={sx(0) - 6} y={sy(v) + 4} textAnchor="end" fontSize={letra - 1} fill="currentColor" fillOpacity={0.5}>{v}</text>
            </g>
          ))}
          <line x1={sx(medX)} x2={sx(medX)} y1={sy(0)} y2={sy(100)} stroke="currentColor" strokeOpacity={0.45} strokeDasharray="5 4" />
          <line x1={sx(0)} x2={sx(100)} y1={sy(medY)} y2={sy(medY)} stroke="currentColor" strokeOpacity={0.45} strokeDasharray="5 4" />
          {esquinas.map((e) => (
            <text key={e.texto} x={e.x} y={e.y + (e.y < H / 2 ? letra : 0)} textAnchor={e.fin ? "end" : "start"} fontSize={letra - 1} fontWeight={700} letterSpacing="0.08em" fill="currentColor" fillOpacity={0.45}>
              {e.texto.toUpperCase()}
            </text>
          ))}
          {/* Las flechas, debajo de los puntos. */}
          {nuestros.map((p) => {
            const a = antes.get(p.jugador);
            if (!a) return null;
            const x1 = sx(a.ataque);
            const y1 = sy(a.defensa);
            const x2 = sx(p.ataque);
            const y2 = sy(p.defensa);
            const largo = Math.hypot(x2 - x1, y2 - y1);
            const esFoco = p === foco;
            /* Que la punta quede fuera del círculo del punto. */
            const r = esFoco ? 10 : 8.5;
            const xf = largo > r ? x2 - ((x2 - x1) / largo) * r : x2;
            const yf = largo > r ? y2 - ((y2 - y1) / largo) * r : y2;
            return (
              <g key={`f-${p.jugador.jugador}`} opacity={esFoco ? 1 : 0.6}>
                <circle cx={x1} cy={y1} r={4} fill="none" stroke={ORO} strokeWidth={1.5} />
                {largo > r + 4 && (
                  <>
                    <line x1={x1} y1={y1} x2={xf} y2={yf} stroke={ORO} strokeWidth={esFoco ? 2.2 : 1.6} strokeDasharray="4 3" />
                    <polygon points={punta(x1, y1, xf, yf)} fill={ORO} />
                  </>
                )}
              </g>
            );
          })}
          {ordenados.map((p) => {
            const esFoco = p === foco;
            const nombre = nombreDe(p.jugador);
            const derecha = p.ataque > 70;
            return (
              <g key={`${p.jugador.jugador}|${p.jugador.equipo}`} style={p.nuestro ? { cursor: "pointer" } : undefined} onClick={p.nuestro ? () => setVisto(p.jugador.jugador) : undefined}>
                <circle
                  cx={sx(p.ataque)}
                  cy={sy(p.defensa)}
                  r={p.nuestro ? (esFoco ? 8 : 6.5) : estrecho ? 4.5 : 3.8}
                  fill={p.nuestro ? ORO : tinta(0.3)}
                  stroke={p.nuestro ? "var(--background)" : "none"}
                  strokeWidth={1.5}
                >
                  <title>{`${nombre} · ${p.jugador.equipo} · ${p.jugador.edad} años · ${p.jugador.minutos}′ · ataque P${p.ataque} · defensa P${p.defensa}`}</title>
                </circle>
                {p.nuestro && (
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
      )}

      {/* Lo nuestro en texto: en el móvil no se puede pasar el ratón. */}
      {grupo.length >= 5 && (
        <div className="mt-2 space-y-1">
          {nuestros.map((p) => {
            const a = antes.get(p.jugador);
            return (
              <p key={p.jugador.jugador} className="text-[13px] text-white/80">
                <span className="mr-1" style={{ color: chipInk(ORO) }}>●</span>
                <b>{nombreDe(p.jugador)}</b>: {LECTURAS[lecturaDe(p)].titulo}, {LECTURAS[lecturaDe(p)].plan} · ataque P{p.ataque} · defensa P{p.defensa}
                {a ? ` · desde el ${diaMes(a.fecha)} (ataque P${a.ataque}, defensa P${a.defensa}): ${cambioDe(a, p)}` : ""}
                <span className="text-white/50">
                  {" "}· {p.jugador.minutos}′{p.jugador.minutos < MINUTOS_LATERAL ? `, menos de ${MINUTOS_LATERAL}′: tendencia` : ""}
                  {p.jugador.edad > edad ? ` · ${p.jugador.edad} años, por encima de la edad del grupo` : ""}
                  {partida && !a ? " · sin flecha: en la foto de partida no llegaba a 90′ o no ha jugado desde entonces" : ""}
                </span>
              </p>
            );
          })}
        </div>
      )}
      <p className="mt-2 text-[11px] text-white/40">
        {cargando
          ? "Leyendo las fotos semanales de Wyscout para las flechas…"
          : partida
            ? "La flecha: su fila acumulada de Wyscout en la foto semanal de partida, medida contra el grupo de hoy (no hay fotos de toda la categoría), hasta la de hoy. Se mueve 5 puntos o más para contar como cambio."
            : "Sin flechas todavía: hacen falta dos fotos semanales de Wyscout con jornadas de diferencia."}
      </p>
    </div>
  );
}
