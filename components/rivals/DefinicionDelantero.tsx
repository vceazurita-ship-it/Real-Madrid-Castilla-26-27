"use client";

/**
 * CÓMO DEFINE (ficha del jugador en /rivals, 19/11/2026).
 *
 * Para delanteros y mediapuntas: su punto en la nube de goles/90 frente a
 * xG/90 de los delanteros de la categoría (con la diagonal goles = xG), su xG
 * medio por remate y su % de remates de fuera del área, y una etiqueta que lo
 * resume. Las cuentas, en `lib/rivals/definicion-delantero.ts`; los datos,
 * Opta (`opta:remates`, `opta:jugadores`, `opta:equipos`), pedidos al asomar.
 *
 * Sin su fila en Opta o si no es delantero ni mediapunta, no sale nada.
 */

import { anclaPedida } from "@/lib/ancla-pedida";
import { useMemo, useState } from "react";
import { Crosshair, Flame } from "lucide-react";

import { COMPARADO, tinta } from "@/components/data/graficas";
import { FONDO_ROTULO, InterruptorNombres, colocaRotulos, type ModoRotulos } from "@/components/data/visual/InterruptorNombres";

/** El apellido para el rótulo del plano (el nombre entero, al pasar el ratón). */
const apellidoDe = (n: string) => {
  const t = n.trim().split(/\s+/);
  return t.length > 1 ? t.slice(1).join(" ") : n;
};
import { useAsoma } from "@/hooks/useAsoma";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { aObjetos, DOCS_OPTA, PUESTO_OPTA, type TablaOpta } from "@/lib/opta";
import { casaEquipo, pistaDe, rematesDe } from "@/lib/opta-eventos";
import { chipInk } from "@/lib/theme";
import { asignaPerfiles } from "@/lib/rivals/perfil-wyscout";
import {
  definicionDelantero,
  ETIQUETAS,
  MINUTOS_NUBE,
  rematesPorTirador,
  type DefinicionDelantero as Lectura,
  type Etiqueta,
} from "@/lib/rivals/definicion-delantero";
import {
  ETIQUETAS_RACHA,
  MINUTOS_RACHA,
  PARTIDOS_RACHA,
  rachaDelantero,
  type RachaDelantero,
  type Tramo,
} from "@/lib/rivals/racha-delantero";

type FichaHoja = { JUGADOR?: unknown; "NOMBRE DEPORTIVO"?: unknown };

const coma = (v: number, d = 2) => v.toFixed(d).replace(".", ",");

const COLOR: Record<Etiqueta, string> = {
  define: "#F87171",
  lejos: "#F59E0B",
  ocasiones: "#34D399",
  esperado: "#94A3B8",
};

export function DefinicionDelantero<T extends FichaHoja>({
  equipo,
  clave,
  plantilla,
  claveDe,
}: {
  equipo: string;
  /** La clave de la ficha abierta (la de `claveDe`). */
  clave: string;
  /** Toda su plantilla: el cruce de nombres es uno a uno (`asignaPerfiles`). */
  plantilla: T[];
  claveDe: (ficha: T) => string;
}) {
  /* Los remates son ~3 MB: se piden al asomar o, como muy tarde, a los 2 s. */
  const { caja, abierto } = useAsoma<HTMLDivElement>(2000);

  return (
    <div ref={caja} className="min-w-0">
      {abierto && <Bloque equipo={equipo} clave={clave} plantilla={plantilla} claveDe={claveDe} />}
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
  const tiros = useMemo(() => (lista ? rematesPorTirador(lista) : null), [lista]);
  const jugPartidos = useMemo(() => aObjetos(tJugPartidos), [tJugPartidos]);

  /* Su fila de Opta: entre los de su equipo, cruzando la plantilla entera. */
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
    () => (suya && tiros ? definicionDelantero(suya, jugadores, tiros, (p) => PUESTO_OPTA[p] ?? p) : null),
    [suya, tiros, jugadores],
  );

  /* Sus últimos 5 frente a su temporada: sólo si es delantero o mediapunta (hay lectura). */
  const racha = useMemo(
    () => (lectura && lista && jugPartidos.length ? rachaDelantero(lectura.yo.playerId, jugPartidos, lista) : null),
    [lectura, lista, jugPartidos],
  );

  if (!lectura) return anclaPedida("x-idea-2125201088911757724-1") ? <p id="x-idea-2125201088911757724-1" className="min-w-0 rounded-2xl border border-dashed border-white/15 px-3 py-2 text-xs text-white/55">Racha del delantero: para este jugador no hay remates suficientes en Opta en sus últimos partidos.</p> : null;

  return (
    <div className="grid min-w-0 gap-4">
      <Tarjeta l={lectura} />
      {racha && <Momento r={racha} />}
    </div>
  );
}

function Tarjeta({ l }: { l: Lectura }) {
  const { yo } = l;
  const etiqueta = l.etiqueta ? ETIQUETAS[l.etiqueta] : null;
  const color = l.etiqueta ? COLOR[l.etiqueta] : null;

  return (
    <section id="x-idea-2122318019565375730-1" className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.02] p-3 sm:p-4">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-white/40">
          <Crosshair size={12} className="text-[#C8A96B]" />
          Cómo define · contra los delanteros de la categoría
        </h3>
        <span className="text-[10px] text-white/40">
          Opta · esta temporada · {yo.minutos}′ · sin penaltis{l.puesto ? ` · ${l.puesto}` : ""}
        </span>
      </header>

      {etiqueta && color && (
        <div className="mb-3 min-w-0">
          <span
            className="inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em]"
            style={{ color: chipInk(color), borderColor: `${color}66`, background: `${color}1A` }}
          >
            {etiqueta.texto}
          </span>
          <p className="mt-1.5 text-[12px] text-white/75">{etiqueta.orden}</p>
        </div>
      )}
      <p className="mb-3 text-[11px] text-white/50">{l.porque}</p>

      <div className="grid min-w-0 gap-4 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Nube l={l} color={color ?? COMPARADO} />

        <dl className="grid min-w-0 content-start gap-3 text-[12px]">
          <Cifra
            nombre="Goles/90 · xG/90"
            valor={`${coma(yo.goles90)} · ${coma(yo.xg90)}`}
            nota={`${yo.goles} ${yo.goles === 1 ? "gol" : "goles"} con ${coma(yo.xg, 1)} de xG`}
          />
          <Cifra
            nombre="xG medio por remate"
            valor={l.xgPorRemate != null ? coma(l.xgPorRemate) : "—"}
            nota={`${yo.remates} ${yo.remates === 1 ? "remate" : "remates"}${l.medianaXgPorRemate != null ? ` · mediana de los delanteros ${coma(l.medianaXgPorRemate)}` : ""}`}
          />
          <Cifra
            nombre="Remates desde fuera del área"
            valor={l.pctFuera != null ? `${Math.round(l.pctFuera)} %` : "—"}
            nota={`${yo.fuera} de ${yo.remates}${l.medianaPctFuera != null ? ` · mediana de los delanteros ${Math.round(l.medianaPctFuera)} %` : ""}`}
          />
        </dl>
      </div>

      <p className="mt-3 text-[10px] text-white/35">
        Cada punto gris, un delantero de la categoría con {MINUTOS_NUBE}′ o más ({l.nube.length}). Por encima de la diagonal marca más de lo que dicen sus ocasiones; por debajo, menos. «Fuera del área» = el remate sale de fuera del rectángulo grande. Sin penaltis en goles ni en xG.
      </p>
    </section>
  );
}

function Cifra({ nombre, valor, nota }: { nombre: string; valor: string; nota: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] uppercase tracking-[0.14em] text-white/40">{nombre}</dt>
      <dd className="mt-0.5 text-lg font-semibold tabular-nums text-white">{valor}</dd>
      <dd className="text-[10px] text-white/45">{nota}</dd>
    </div>
  );
}

function Nube({ l, color }: { l: Lectura; color: string }) {
  const W = 360;
  const H = 260;
  const M = { arriba: 10, derecha: 12, abajo: 34, izquierda: 40 };
  const dentroW = W - M.izquierda - M.derecha;
  const dentroH = H - M.arriba - M.abajo;

  const todos = [...l.nube, l.yo];
  /* Los dos ejes con la misma escala: así la diagonal es de verdad goles = xG. */
  const tope = Math.max(0.3, ...todos.map((p) => Math.max(p.goles90, p.xg90))) * 1.08;

  const px = (v: number) => M.izquierda + (Math.min(v, tope) / tope) * dentroW;
  const py = (v: number) => M.arriba + dentroH - (Math.min(v, tope) / tope) * dentroH;

  const paso = tope > 1.2 ? 0.5 : tope > 0.6 ? 0.2 : 0.1;
  const marcas: number[] = [];
  for (let v = 0; v <= tope + 1e-9; v += paso) marcas.push(Math.round(v * 100) / 100);
  /* Nombres (04/12/2026): Destacados = su delantero; Todos = también los de la categoría que quepan; Ninguno. */
  const [rotulos, setRotulos] = useState<ModoRotulos>("destacados");
  const sitios = colocaRotulos(
    [
      { id: "·yo", x: px(l.yo.xg90), y: py(l.yo.goles90), r: 7, texto: apellidoDe(l.yo.jugador), destacado: true, letra: 12 },
      ...l.nube.map((p) => ({ id: String(p.playerId), x: px(p.xg90), y: py(p.goles90), r: 3, texto: apellidoDe(p.jugador), destacado: false })),
    ],
    rotulos,
    { ancho: W, alto: H - M.abajo + 4 },
  );

  return (
    <figure className="min-w-0">
      <div className="mb-1">
        <InterruptorNombres rotulos={rotulos} onRotulos={setRotulos} cuantos={todos.length} />
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Goles por 90 frente a xG por 90 de los delanteros de la categoría; ${l.yo.jugador}, resaltado`}>
        {marcas.map((m) => (
          <g key={m}>
            <line x1={px(m)} x2={px(m)} y1={M.arriba} y2={M.arriba + dentroH} stroke={tinta(0.06)} />
            <line x1={M.izquierda} x2={M.izquierda + dentroW} y1={py(m)} y2={py(m)} stroke={tinta(0.06)} />
            <text x={px(m)} y={H - M.abajo + 14} textAnchor="middle" fontSize={9} fill={tinta(0.45)}>
              {coma(m, 1)}
            </text>
            <text x={M.izquierda - 6} y={py(m) + 3} textAnchor="end" fontSize={9} fill={tinta(0.45)}>
              {coma(m, 1)}
            </text>
          </g>
        ))}

        <line x1={px(0)} y1={py(0)} x2={px(tope)} y2={py(tope)} stroke={tinta(0.35)} strokeDasharray="4 4" />
        <text x={px(tope) - 4} y={py(tope) + 12} textAnchor="end" fontSize={9} fill={tinta(0.5)}>
          goles = xG
        </text>

        {l.nube.map((p) => (
          <circle key={p.playerId} cx={px(p.xg90)} cy={py(p.goles90)} r={3} fill={tinta(0.22)}>
            <title>{`${p.jugador} (${p.equipo}): ${coma(p.goles90)} goles/90 · ${coma(p.xg90)} xG/90 · ${p.minutos}′`}</title>
          </circle>
        ))}

        <circle cx={px(l.yo.xg90)} cy={py(l.yo.goles90)} r={6.5} fill={color} stroke={tinta(0.85)} strokeWidth={1.2}>
          <title>{`${l.yo.jugador}: ${coma(l.yo.goles90)} goles/90 · ${coma(l.yo.xg90)} xG/90`}</title>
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
          xG/90 (sin penaltis)
        </text>
        <text x={12} y={M.arriba + dentroH / 2} textAnchor="middle" fontSize={10} fill={tinta(0.55)} transform={`rotate(-90 12 ${M.arriba + dentroH / 2})`}>
          Goles/90
        </text>
      </svg>
    </figure>
  );
}

/** «24/11» de una fecha AAAA-MM-DD. */
const diaMes = (f: string) => (/^\d{4}-\d{2}-\d{2}/.test(f) ? `${f.slice(8, 10)}/${f.slice(5, 7)}` : "");

/*
| MOMENTO DE CARA A PUERTA (25/11/2026, idea de X): sus últimos 5 partidos
| frente a su temporada, en cuatro cifras, y una etiqueta que dice si la
| racha viene de rematar mejor o de llegar más. Cuentas en
| lib/rivals/racha-delantero.ts.
*/
function Momento({ r }: { r: RachaDelantero }) {
  const { ultimos: u, temporada: t } = r;
  const e = r.etiqueta ? ETIQUETAS_RACHA[r.etiqueta] : null;
  const tramoFechas = r.desde && r.hasta ? ` · del ${diaMes(r.desde)} al ${diaMes(r.hasta)}` : "";
  const signo = (v: number, d = 2) => `${v > 0 ? "+" : ""}${coma(v, d)}`;
  const filas: { nombre: string; u: string; t: string; nota: (x: Tramo) => string; dif: number | null }[] = [
    { nombre: "Goles/90", u: coma(u.goles90), t: coma(t.goles90), nota: (x) => `${x.goles} ${x.goles === 1 ? "gol" : "goles"}`, dif: u.goles90 - t.goles90 },
    { nombre: "xG/90", u: coma(u.xg90), t: coma(t.xg90), nota: (x) => `${coma(x.xg, 1)} de xG`, dif: u.xg90 - t.xg90 },
    { nombre: "Goles − xG /90", u: signo(u.dif90), t: signo(t.dif90), nota: (x) => `${signo(x.goles - x.xg, 1)} en total`, dif: u.dif90 - t.dif90 },
    {
      nombre: "xG por remate",
      u: u.xgPorRemate != null ? coma(u.xgPorRemate) : "—",
      t: t.xgPorRemate != null ? coma(t.xgPorRemate) : "—",
      nota: (x) => `${x.remates} ${x.remates === 1 ? "remate" : "remates"}`,
      dif: u.xgPorRemate != null && t.xgPorRemate != null ? u.xgPorRemate - t.xgPorRemate : null,
    },
  ];

  return (
    <section id="x-idea-2125201088911757724-1" className="min-w-0 rounded-2xl border border-white/10 bg-white/[0.02] p-3 sm:p-4">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-[10px] uppercase tracking-[0.2em] text-white/40">
          <Flame size={12} className="text-[#C8A96B]" />
          Momento de cara a puerta · últimos {PARTIDOS_RACHA} frente a su temporada
        </h3>
        <span className="text-[10px] text-white/40">
          Opta · {u.partidos} {u.partidos === 1 ? "partido" : "partidos"}, {u.minutos}′{tramoFechas} · sin penaltis
        </span>
      </header>

      {e && (
        <div className="mb-3 min-w-0">
          <span
            className="inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em]"
            style={{ color: chipInk(e.color), borderColor: `${e.color}66`, background: `${e.color}1A` }}
          >
            {e.texto}
          </span>
          <p className="mt-1.5 text-[12px] text-white/75">{e.orden}</p>
        </div>
      )}
      <p className="mb-3 text-[11px] text-white/50">{r.porque}</p>

      <div className="grid min-w-0 grid-cols-2 gap-2 md:grid-cols-4">
        {filas.map((f) => (
          <div key={f.nombre} className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
            <p className="text-[10px] uppercase tracking-[0.14em] text-white/40">{f.nombre}</p>
            <div className="mt-1 flex min-w-0 flex-wrap items-baseline gap-x-2">
              <span className="text-lg font-semibold tabular-nums text-white">{f.u}</span>
              {f.dif != null && Math.abs(f.dif) >= 0.005 && (
                <span className={`text-[11px] font-semibold tabular-nums ${f.dif > 0 ? "text-emerald-300" : "text-rose-300"}`}>
                  {f.dif > 0 ? "▲" : "▼"} {coma(Math.abs(f.dif))}
                </span>
              )}
            </div>
            <p className="text-[10px] text-white/45">últimos {u.partidos} · {f.nota(u)}</p>
            <p className="mt-1 text-[11px] tabular-nums text-white/60">
              Temporada <span className="font-semibold text-white/80">{f.t}</span>
            </p>
            <p className="text-[10px] text-white/40">{t.partidos} partidos · {f.nota(t)}</p>
          </div>
        ))}
      </div>

      <p className="mt-3 text-[10px] text-white/35">
        Últimos = los {PARTIDOS_RACHA} últimos partidos en los que ha jugado; temporada = todos (los últimos incluidos). ▲▼ = últimos menos temporada. «Genera más» si su xG/90 sube un 25 % o más; «afinado» si con el mismo xG/90 marca al menos 2 y 1 más de lo que dan sus ocasiones; «seco» si con el mismo xG/90 marca 0,8 o más por debajo de su xG. Con menos de {MINUTOS_RACHA}′ en los últimos no se etiqueta.
      </p>
    </section>
  );
}

export default DefinicionDelantero;
