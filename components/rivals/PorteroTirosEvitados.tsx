"use client";

/**
 * TIROS QUE RECIBE FRENTE A GOLES QUE EVITA (ficha del portero en /rivals,
 * 02/12/2026, idea de X).
 *
 * Plano de los porteros de la categoría: remates a puerta recibidos/90 en un
 * eje y goles evitados/90 en el otro; las medianas parten los cuatro
 * cuadrantes y el portero de la ficha va resaltado. Debajo, si encaja más o
 * menos de lo que le toca y desde dónde le marcan. Cuentas en
 * `lib/rivals/portero-tiros-evitados.ts`; datos de Opta, pedidos al asomar.
 *
 * Sólo para porteros con su fila en Opta.
 */

import { anclaPedida } from "@/lib/ancla-pedida";
import { useMemo, useState } from "react";
import { Hand } from "lucide-react";

import { tinta } from "@/components/data/graficas";
import { FONDO_ROTULO, InterruptorNombres, colocaRotulos, type ModoRotulos } from "@/components/data/visual/InterruptorNombres";

/** El apellido para el rótulo del plano (el nombre entero, al pasar el ratón). */
const apellidoDe = (n: string) => {
  const t = n.trim().split(/\s+/);
  return t.length > 1 ? t.slice(1).join(" ") : n;
};
import { useAsoma } from "@/hooks/useAsoma";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { aObjetos, DOCS_OPTA, type TablaOpta } from "@/lib/opta";
import { casaEquipo, pistaDe, rematesDe } from "@/lib/opta-eventos";
import { chipInk } from "@/lib/theme";
import { asignaPerfiles } from "@/lib/rivals/perfil-wyscout";
import {
  CUADRANTES,
  MINUTOS_PLANO,
  porteroTirosEvitados,
  ZONAS,
  type Cuadrante,
  type LecturaPortero,
} from "@/lib/rivals/portero-tiros-evitados";

type FichaHoja = { JUGADOR?: unknown; "NOMBRE DEPORTIVO"?: unknown };

const coma = (v: number, d = 2) => v.toFixed(d).replace(".", ",").replace(/^-/, "−");
const signo = (v: number, d = 2) => `${v > 0 ? "+" : ""}${coma(v, d)}`;

export function PorteroTirosEvitados<T extends FichaHoja>(props: {
  equipo: string;
  clave: string;
  plantilla: T[];
  claveDe: (ficha: T) => string;
}) {
  /* Los remates son ~3 MB: se piden al asomar o, como muy tarde, a los 2 s. */
  const { caja, abierto } = useAsoma<HTMLDivElement>(2000);
  return (
    <div ref={caja} className="min-w-0">
      {abierto && <Bloque {...props} />}
    </div>
  );
}

function Bloque<T extends FichaHoja>({
  equipo,
  clave,
  plantilla,
  claveDe,
}: {
  equipo: string;
  clave: string;
  plantilla: T[];
  claveDe: (ficha: T) => string;
}) {
  const { docs } = useDocsOpta<[TablaOpta, TablaOpta, TablaOpta, TablaOpta]>(
    DOCS_OPTA.equipos,
    DOCS_OPTA.jugadores,
    DOCS_OPTA.remates,
    DOCS_OPTA.jugadoresPartidos,
  );
  const [tEquipos, tJugadores, tRemates, tJugPartidos] = docs;

  const jugadores = useMemo(() => aObjetos(tJugadores), [tJugadores]);
  const equipos = useMemo(
    () => aObjetos(tEquipos).map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") })),
    [tEquipos],
  );
  const lista = useMemo(
    () => (tRemates && jugadores.length ? rematesDe(tRemates, pistaDe(jugadores)) : null),
    [tRemates, jugadores],
  );
  const jugPartidos = useMemo(() => aObjetos(tJugPartidos), [tJugPartidos]);

  const suya = useMemo(() => {
    if (!equipos.length || !jugadores.length) return null;
    const teamId = casaEquipo(equipo, equipos);
    if (!teamId) return null;
    const delEquipo = jugadores
      .filter((f) => String(f.teamId ?? "") === teamId)
      .map((f) => ({ jugador: String(f.jugador ?? ""), fila: f }));
    return asignaPerfiles(plantilla, delEquipo, claveDe).get(clave)?.fila ?? null;
  }, [equipos, jugadores, equipo, plantilla, claveDe, clave]);

  const lectura = useMemo(
    () => (suya && lista ? porteroTirosEvitados(suya, jugadores, lista, jugPartidos) : null),
    [suya, lista, jugadores, jugPartidos],
  );

  if (!lectura) return anclaPedida("x-idea-2127708027004555531-1") ? <p id="x-idea-2127708027004555531-1" className="min-w-0 rounded-2xl border border-dashed border-white/15 px-3 py-2 text-xs text-white/55">Portero: tiros que recibe frente a goles que evita. Para este portero no hay remates suyos en Opta; abre al titular del rival.</p> : null;
  return <Tarjeta l={lectura} />;
}

function Tarjeta({ l }: { l: LecturaPortero }) {
  const { yo } = l;
  const c = l.cuadrante ? CUADRANTES[l.cuadrante] : null;

  return (
    <section id="x-idea-2127708027004555531-1" className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.02] p-3 sm:p-4">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-[11px] uppercase tracking-[0.2em] text-white/40">
          <Hand size={12} className="text-[#C8A96B]" />
          Tiros que recibe · goles que evita · contra los porteros de la categoría
        </h3>
        <span className="text-[11px] text-white/40">Opta · esta temporada · {yo.minutos}′</span>
      </header>

      {c && (
        <div className="mb-3 min-w-0">
          <span
            className="inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em]"
            style={{ color: chipInk(c.color), borderColor: `${c.color}66`, background: `${c.color}1A` }}
          >
            {c.texto}
          </span>
          <p className="mt-1.5 text-[12px] text-white/75">{c.orden}</p>
        </div>
      )}

      <div className="grid min-w-0 gap-4 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Plano l={l} color={c?.color ?? "#C8A96B"} />

        <dl className="grid min-w-0 content-start gap-3 text-[12px]">
          <Cifra
            nombre="Remates a puerta recibidos/90"
            valor={coma(yo.aPuerta90)}
            nota={`${yo.aPuerta} a puerta · mediana de los porteros ${coma(l.medianaAPuerta)}`}
          />
          <Cifra
            nombre="Goles evitados/90"
            valor={signo(yo.evitados90)}
            nota={`${signo(yo.evitados, 1)} en la temporada · mediana ${signo(l.medianaEvitados)}`}
          />
          <Cifra nombre="Goles encajados" valor={String(yo.encajados)} nota={`en ${yo.minutos}′`} />
        </dl>
      </div>

      <p className="mt-3 text-[12px] text-white/75">{l.frase}</p>

      {l.suyos.total > 0 && (
        <div className="mt-3 min-w-0">
          <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-4">
            {ZONAS.map((z) => {
              const n = l.suyos[z.k];
              const p = Math.round((n / l.suyos.total) * 100);
              const pl = l.liga.total ? Math.round((l.liga[z.k] / l.liga.total) * 100) : 0;
              return (
                <div key={z.k} className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
                  <p className="text-[11px] uppercase tracking-[0.14em] text-white/40">{z.nombre}</p>
                  <p className="mt-1 text-lg font-semibold tabular-nums text-white">
                    {n} <span className="text-[11px] font-normal text-white/55">· {p} %</span>
                  </p>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div className="h-full rounded-full bg-[#C8A96B]" style={{ width: `${p}%` }} />
                  </div>
                  <p className="mt-1 text-[11px] text-white/45">categoría {pl} %</p>
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-[11px] text-white/60">{l.fraseZonas}</p>
        </div>
      )}

      <p className="mt-3 text-[11px] text-white/35">
        Cada punto gris, un portero de la categoría con {MINUTOS_PLANO}′ o más ({l.nube.length}). Remates a puerta recibidos = paradas + goles encajados. Goles evitados = lo que dan, por el golpeo, los remates a puerta que recibe menos los goles que encaja (positivo: para más de lo esperado). Las líneas discontinuas son las medianas. Las zonas de los goles salen de los remates que acaban en gol contra su equipo en los partidos que juega él.
      </p>
    </section>
  );
}

function Cifra({ nombre, valor, nota }: { nombre: string; valor: string; nota: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] uppercase tracking-[0.14em] text-white/40">{nombre}</dt>
      <dd className="mt-0.5 text-lg font-semibold tabular-nums text-white">{valor}</dd>
      <dd className="text-[11px] text-white/45">{nota}</dd>
    </div>
  );
}

const ESQUINAS: { k: Cuadrante; x: "izq" | "der"; y: "arr" | "aba" }[] = [
  { k: "poco", x: "izq", y: "arr" },
  { k: "imbatible", x: "der", y: "arr" },
  { k: "sobrepasado", x: "izq", y: "aba" },
  { k: "trabajo", x: "der", y: "aba" },
];

function Plano({ l, color }: { l: LecturaPortero; color: string }) {
  const W = 360;
  const H = 260;
  const M = { arriba: 12, derecha: 12, abajo: 34, izquierda: 44 };
  const dentroW = W - M.izquierda - M.derecha;
  const dentroH = H - M.arriba - M.abajo;

  const todos = [...l.nube, l.yo];
  const xMax = Math.max(1, ...todos.map((p) => p.aPuerta90)) * 1.08;
  const xMin = Math.max(0, Math.min(...todos.map((p) => p.aPuerta90)) * 0.9);
  const yAbs = Math.max(0.2, ...todos.map((p) => Math.abs(p.evitados90))) * 1.1;

  const px = (v: number) => M.izquierda + ((Math.min(Math.max(v, xMin), xMax) - xMin) / (xMax - xMin)) * dentroW;
  const py = (v: number) => M.arriba + dentroH / 2 - (Math.max(-yAbs, Math.min(v, yAbs)) / yAbs) * (dentroH / 2);

  const pasoX = xMax - xMin > 4 ? 1 : 0.5;
  const marcasX: number[] = [];
  for (let v = Math.ceil(xMin / pasoX) * pasoX; v <= xMax + 1e-9; v += pasoX) marcasX.push(Math.round(v * 100) / 100);
  const pasoY = yAbs > 0.8 ? 0.5 : yAbs > 0.4 ? 0.2 : 0.1;
  const marcasY: number[] = [];
  for (let v = -Math.floor(yAbs / pasoY) * pasoY; v <= yAbs + 1e-9; v += pasoY) marcasY.push(Math.round(v * 100) / 100);

  const mx = px(l.medianaAPuerta);
  const my = py(l.medianaEvitados);
  /* Nombres (04/12/2026): Destacados = su portero; Todos = también los de la categoría que quepan; Ninguno. */
  const [rotulos, setRotulos] = useState<ModoRotulos>("destacados");
  const sitios = colocaRotulos(
    [
      { id: "·yo", x: px(l.yo.aPuerta90), y: py(l.yo.evitados90), r: 7, texto: apellidoDe(l.yo.jugador), destacado: true, letra: 12 },
      ...l.nube.map((p) => ({ id: String(p.playerId), x: px(p.aPuerta90), y: py(p.evitados90), r: 3, texto: apellidoDe(p.jugador), destacado: false })),
    ],
    rotulos,
    { ancho: W, alto: H - M.abajo + 4 },
  );

  return (
    <figure className="min-w-0">
      <div className="mb-1">
        <InterruptorNombres rotulos={rotulos} onRotulos={setRotulos} cuantos={todos.length} />
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        role="img"
        aria-label={`Remates a puerta recibidos por 90 frente a goles evitados por 90 de los porteros de la categoría; ${l.yo.jugador}, resaltado`}
      >
        {marcasX.map((m) => (
          <g key={`x${m}`}>
            <line x1={px(m)} x2={px(m)} y1={M.arriba} y2={M.arriba + dentroH} stroke={tinta(0.06)} />
            <text x={px(m)} y={H - M.abajo + 14} textAnchor="middle" fontSize={9} fill={tinta(0.45)}>
              {coma(m, 1)}
            </text>
          </g>
        ))}
        {marcasY.map((m) => (
          <g key={`y${m}`}>
            <line x1={M.izquierda} x2={M.izquierda + dentroW} y1={py(m)} y2={py(m)} stroke={tinta(m === 0 ? 0.18 : 0.06)} />
            <text x={M.izquierda - 6} y={py(m) + 3} textAnchor="end" fontSize={9} fill={tinta(0.45)}>
              {signo(m, 1)}
            </text>
          </g>
        ))}

        <line x1={mx} x2={mx} y1={M.arriba} y2={M.arriba + dentroH} stroke={tinta(0.35)} strokeDasharray="4 4" />
        <line x1={M.izquierda} x2={M.izquierda + dentroW} y1={my} y2={my} stroke={tinta(0.35)} strokeDasharray="4 4" />

        {ESQUINAS.map((e) => {
          const q = CUADRANTES[e.k];
          const x = e.x === "izq" ? M.izquierda + 5 : M.izquierda + dentroW - 5;
          const y = e.y === "arr" ? M.arriba + 11 : M.arriba + dentroH - 5;
          return (
            <text
              key={e.k}
              x={x}
              y={y}
              textAnchor={e.x === "izq" ? "start" : "end"}
              fontSize={9}
              fontWeight={700}
              fill={chipInk(q.color)}
              opacity={l.cuadrante === e.k ? 1 : 0.55}
            >
              {q.texto.toUpperCase()}
            </text>
          );
        })}

        {l.nube.map((p) => (
          <circle key={p.playerId} cx={px(p.aPuerta90)} cy={py(p.evitados90)} r={3} fill={tinta(0.22)}>
            <title>{`${p.jugador} (${p.equipo}): ${coma(p.aPuerta90)} a puerta/90 · ${signo(p.evitados90)} evitados/90 · ${p.minutos}′`}</title>
          </circle>
        ))}

        <circle cx={px(l.yo.aPuerta90)} cy={py(l.yo.evitados90)} r={6.5} fill={color} stroke={tinta(0.85)} strokeWidth={1.2}>
          <title>{`${l.yo.jugador}: ${coma(l.yo.aPuerta90)} a puerta/90 · ${signo(l.yo.evitados90)} evitados/90`}</title>
        </circle>
        {[{ id: "·yo", nombre: l.yo.jugador }, ...l.nube.map((p) => ({ id: String(p.playerId), nombre: p.jugador }))].map(({ id, nombre }) => {
          const s = sitios.get(id);
          const yo = id === "·yo";
          return s ? (
            <text key={`t${id}`} x={s.x} y={s.y} textAnchor={s.ancla} fontSize={yo ? 12 : 11} fontWeight={yo ? 700 : 500} style={{ ...FONDO_ROTULO, fill: yo ? chipInk(color) : tinta(0.7), pointerEvents: "none" }}>
              {apellidoDe(nombre)}
            </text>
          ) : null;
        })}

        <text x={M.izquierda + dentroW / 2} y={H - 4} textAnchor="middle" fontSize={10} fill={tinta(0.55)}>
          Remates a puerta recibidos/90
        </text>
        <text
          x={12}
          y={M.arriba + dentroH / 2}
          textAnchor="middle"
          fontSize={10}
          fill={tinta(0.55)}
          transform={`rotate(-90 12 ${M.arriba + dentroH / 2})`}
        >
          Goles evitados/90
        </text>
      </svg>
    </figure>
  );
}

export default PorteroTirosEvitados;
