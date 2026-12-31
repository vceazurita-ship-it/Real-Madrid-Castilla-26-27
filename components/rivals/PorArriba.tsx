"use client";

/**
 * POR ARRIBA: SU PUNTO DÉBIL DE CABEZA (Scout colectivo, 03/12/2026, idea de X).
 * Los remates que le hacen al rival separados por la parte del cuerpo
 * (cabeza, pie, otra), con su xG y sus goles, y lo de cabeza contra la media
 * de su liga. Al lado, un campograma de los cabezazos que le hacen en sus
 * últimos partidos con evento a evento: de dónde nace el balón (córner,
 * banda, frontal, balón largo o dentro del área; en jugada o a balón parado)
 * y qué defensor suyo perdió el duelo aéreo en cada uno.
 *
 * Datos: `opta:equipos`, `opta:jugadores-partidos` (la pista para atribuir
 * cada remate), `opta:remates`, `opta:directo:archivo` y
 * `opta:directo:<partido>` de sus últimos partidos, por `useDocsOpta` (misma
 * caché que los demás bloques; nada se pide hasta que asoma). Las cuentas, en
 * `lib/rivals/por-arriba.ts`. Sin dato no se pinta.
 */

import { useMemo, useState } from "react";

import { COMPARADO, MEJOR, ORO, PEOR, tinta } from "@/components/data/graficas";
import { useAsoma } from "@/hooks/useAsoma";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { aObjetos, CASTILLA_OPTA, DOCS_OPTA, type TablaOpta } from "@/lib/opta";
import { casaEquipo, pistaDe, rematesDe, SITUACION, type Remate } from "@/lib/opta-eventos";
import { leeEventos, leeJugadores } from "@/lib/opta-directo-mapas";
import { nombreDeRival, type FichaNombre } from "@/lib/rivals/nombre-jugador";
import { nombrePropio } from "@/lib/rivals/dano";
import { conTildes } from "@/lib/rivals/tildes";
import { useTramo } from "@/lib/rivals/recorte-partidos";
import {
  cabezazosConOrigen,
  cuerpoDe,
  CUERPOS,
  defensoresQuePierden,
  ligaDe,
  MAX_PARTIDOS_MAPA,
  mediaLiga,
  MIN_PARTIDOS,
  partidosPorEquipo,
  resumeEnContra,
  veredicto,
  ZONAS,
  type Cabezazo,
  type Cuerpo,
  type Fase,
  type Zona,
} from "@/lib/rivals/por-arriba";

type PartidoArchivo = { partido?: string; fecha?: string; equipos?: string[] };
type Archivo = { partidos?: PartidoArchivo[] };
type DocDirecto = { eventos?: TablaOpta; jugadores?: TablaOpta };

const pct = (v: number) => `${Math.round(v * 100)} %`;
const dec = (v: number, n = 2) => v.toFixed(n).replace(".", ",");

const CUERPO_TXT: Record<Cuerpo, string> = { cabeza: "Cabeza", pie: "Pie", otra: "Otra" };
const ZONA_TXT: Record<Zona, string> = {
  corner: "Córner",
  banda: "Desde la banda",
  frontal: "Desde la frontal",
  largo: "Balón largo",
  area: "Dentro del área",
};
const FASE_COLOR: Record<Fase, string> = { jugada: COMPARADO, parado: ORO };
const FASE_TXT: Record<Fase, string> = { jugada: "En jugada", parado: "A balón parado" };

export function PorArriba({ equipo, nombres = [] }: { equipo: string; nombres?: FichaNombre[] }) {
  const { caja, abierto } = useAsoma<HTMLDivElement>(2000);
  return <div ref={caja} className="min-w-0">{abierto && equipo && <Bloque equipo={equipo} nombres={nombres} />}</div>;
}

function Bloque({ equipo, nombres }: { equipo: string; nombres: FichaNombre[] }) {
  const tramo = useTramo();
  const { docs, cargando } = useDocsOpta<[TablaOpta, TablaOpta, TablaOpta, Archivo]>(
    DOCS_OPTA.equipos,
    DOCS_OPTA.jugadoresPartidos,
    DOCS_OPTA.remates,
    "opta:directo:archivo",
  );
  const [tEquipos, tJugPartidos, tRemates, archivo] = docs;

  const datos = useMemo(() => {
    /* Hasta que lleguen todos: `rematesDe` guarda la primera cuenta y, sin la pista, atribuiría mal. */
    if (cargando || !tEquipos || !tJugPartidos || !tRemates) return null;
    const equipos = aObjetos(tEquipos).map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") }));
    const rivalId = casaEquipo(equipo, equipos);
    if (!rivalId || rivalId === CASTILLA_OPTA) return null;
    const nombreRival = equipos.find((e) => e.teamId === rivalId)?.equipo || equipo;
    const remates = rematesDe(tRemates, pistaDe(aObjetos(tJugPartidos)));
    const partidos = partidosPorEquipo(remates);
    const liga = ligaDe(remates, rivalId);
    const resumenes = [...liga]
      .map((teamId) => ({ teamId, r: resumeEnContra(remates, teamId, partidos.get(teamId)?.size ?? 0) }))
      .filter((x): x is { teamId: string; r: NonNullable<typeof x.r> } => x.r != null && x.r.partidos >= MIN_PARTIDOS);
    const rival = resumenes.find((x) => x.teamId === rivalId)?.r;
    const otros = resumenes.filter((x) => x.teamId !== rivalId).map((x) => x.r);
    if (!rival || otros.length < 3) return null;
    const ml = mediaLiga(otros);
    const puesto = [...resumenes].sort((a, b) => b.r.xgCabezaPorPartido - a.r.xgCabezaPorPartido).findIndex((x) => x.teamId === rivalId) + 1;
    const deCabeza = remates.filter((r) => r.rivalId === rivalId && cuerpoDe(r) === "cabeza" && r.situacion !== "Penalty");
    const ids = Array.isArray(archivo?.partidos)
      ? archivo.partidos
          .filter((p) => p?.partido && (p.equipos ?? []).includes(nombreRival))
          .sort((a, b) => String(b.fecha ?? "").localeCompare(String(a.fecha ?? "")))
          .slice(0, MAX_PARTIDOS_MAPA)
          .map((p) => String(p.partido))
      : [];
    return { rivalId, nombreRival, rival, liga: ml, total: resumenes.length, puesto, deCabeza, ids };
  }, [cargando, tEquipos, tJugPartidos, tRemates, archivo, equipo]);

  if (!datos) {
    if (!cargando) return null;
    return (
      <section id="x-idea-2127700528507519477-1" aria-label="Por arriba" aria-busy="true" className="portada-tarjeta mt-8 min-w-0 px-4 py-4 sm:px-5">
        <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#C8A96B]">Por arriba · lo que encaja de cabeza</p>
        <p className="mt-1 text-sm text-white/60">Leyendo los remates de Opta de su liga…</p>
      </section>
    );
  }

  const { rivalId, nombreRival, rival, liga, total, puesto, deCabeza, ids } = datos;
  const v = veredicto(rival, liga);
  const cab = rival.porCuerpo.cabeza;
  const titular =
    v === "sufre por arriba"
      ? "Sufre por arriba: hay que buscarle con centros"
      : v === "encaja, pero no por arriba"
        ? "Encaja mucho, pero no de cabeza"
        : v === "seguro por arriba"
          ? "Por arriba es fuerte: el centro no es la vía"
          : "Por arriba, como la liga";
  const frase =
    `En ${rival.partidos} partidos le han rematado ${rival.total.remates} veces sin contar penaltis; ${cab.remates} de cabeza (${pct(rival.pctCabeza)}; liga ${pct(liga.pctCabeza)}), ` +
    `con ${dec(cab.xg, 1)} xG y ${cab.goles} ${cab.goles === 1 ? "gol" : "goles"}. Por partido encaja ${dec(rival.xgCabezaPorPartido)} xG de cabeza (${puesto}.º de ${total}; liga ${dec(liga.xgCabezaPorPartido)}).`;

  const cifras = [
    {
      rotulo: "Remates de cabeza",
      valor: pct(rival.pctCabeza),
      liga: pct(liga.pctCabeza),
      mas: rival.pctCabeza >= liga.pctCabeza,
      nota: `${cab.remates} de ${rival.total.remates} · ${dec(rival.cabezaPorPartido, 1)} por partido (liga ${dec(liga.cabezaPorPartido, 1)})`,
    },
    {
      rotulo: "xG de cabeza por partido",
      valor: dec(rival.xgCabezaPorPartido),
      liga: dec(liga.xgCabezaPorPartido),
      mas: rival.xgCabezaPorPartido >= liga.xgCabezaPorPartido,
      nota: `${pct(rival.pctXgCabeza)} de su xG en contra (liga ${pct(liga.pctXgCabeza)}) · ${puesto}.º de ${total}`,
    },
    {
      rotulo: "Goles de cabeza por partido",
      valor: dec(rival.golesCabezaPorPartido),
      liga: dec(liga.golesCabezaPorPartido),
      mas: rival.golesCabezaPorPartido >= liga.golesCabezaPorPartido,
      nota: `${cab.goles} en ${rival.partidos} partidos · ${dec(rival.xgPorCabezazo)} xG por cabezazo (liga ${dec(liga.xgPorCabezazo)})`,
    },
  ];

  return (
    <section id="x-idea-2127700528507519477-1" aria-label="Por arriba" className="portada-tarjeta portada-entra mt-8 min-w-0 px-4 py-4 sm:px-5">
      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[12px] font-semibold uppercase tracking-[0.16em] text-[#C8A96B]">
        Por arriba · lo que encaja de cabeza
        <span className="rounded-full border border-white/15 px-2 py-0.5 text-[11px] font-semibold normal-case tracking-normal text-white/60">
          dato · Opta, temporada y {liga.equipos} equipos de su liga
        </span>
        {cab.remates < 15 && (
          <span className="rounded-full border border-amber-400/40 px-2 py-0.5 text-[11px] font-semibold normal-case tracking-normal text-amber-300">tendencia</span>
        )}
      </p>
      <h3 className="fuente-club mt-1.5 text-[26px] font-bold uppercase leading-[1.05] text-white sm:text-[32px]">{titular}</h3>
      <p className="mt-1 text-sm leading-6 text-white/70">{frase}</p>

      {/* Remates en contra por parte del cuerpo: barra apilada con remates, xG y goles. */}
      <div className="mt-3 min-w-0">
        <div className="flex h-3 w-full overflow-hidden rounded-full" style={{ background: tinta(0.08) }} role="img" aria-label="Reparto de sus remates en contra por parte del cuerpo">
          {CUERPOS.filter((c) => rival.porCuerpo[c].remates > 0).map((c) => (
            <span
              key={c}
              title={`${CUERPO_TXT[c]}: ${rival.porCuerpo[c].remates} remates`}
              style={{ width: `${(rival.porCuerpo[c].remates / rival.total.remates) * 100}%`, background: c === "cabeza" ? PEOR : c === "pie" ? tinta(0.35) : tinta(0.18) }}
            />
          ))}
        </div>
        <ul className="mt-2 grid min-w-0 grid-cols-1 gap-x-4 gap-y-1 text-[12px] text-white/70 sm:grid-cols-3">
          {CUERPOS.filter((c) => rival.porCuerpo[c].remates > 0).map((c) => (
            <li key={c} className="flex min-w-0 items-baseline gap-1.5">
              <span aria-hidden className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: c === "cabeza" ? PEOR : c === "pie" ? tinta(0.35) : tinta(0.18) }} />
              <span className="font-semibold text-white/85">{CUERPO_TXT[c]}</span>
              <span className="tabular-nums">
                {rival.porCuerpo[c].remates} rem. · {dec(rival.porCuerpo[c].xg, 1)} xG · {rival.porCuerpo[c].goles} {rival.porCuerpo[c].goles === 1 ? "gol" : "goles"}
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="mt-3 grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1fr)_15rem]">
        <MapaCentros ids={ids} rivalId={rivalId} nombreRival={nombreRival} deCabeza={deCabeza} nombres={nombres} />

        <ul className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-1 lg:content-start">
          {cifras.map((c) => (
            <li key={c.rotulo} className="portada-celda min-w-0 px-3 py-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/55">{c.rotulo}</p>
              <p className="fuente-club mt-0.5 text-[28px] font-bold leading-none text-white tabular-nums">{c.valor}</p>
              <p className="mt-1 text-[12px] text-white/60">
                Liga <span className="tabular-nums font-semibold text-white/80">{c.liga}</span>
                <span className="ml-1.5 font-semibold" style={{ color: c.mas ? MEJOR : PEOR }}>
                  {c.mas ? "▲ más que la liga" : "▼ menos que la liga"}
                </span>
              </p>
              <p className="mt-0.5 text-[11px] leading-4 text-white/50">{c.nota}</p>
            </li>
          ))}
        </ul>
      </div>

      <p className="mt-2 text-[11px] leading-5 text-white/55">
        Remates que le hacen {tramo.toda} (Opta), sin penaltis, por la parte del cuerpo con la que se remata. La media de la liga, la de cada equipo de su liga con{" "}
        {MIN_PARTIDOS} partidos o más, sin él. Verde/naranja: por encima o por debajo de la liga para quien le ataca. «Sufre por arriba»: su xG de cabeza por partido o la parte de su xG
        en contra que es de cabeza, un 20 % o más sobre la liga; «encaja, pero no de cabeza»: encaja un 15 % más de xG que la liga sin que la cabeza pese más. El mapa: cada cabezazo de
        sus últimos partidos con evento a evento, con una flecha desde el último pase de quien remata en los 10 s de antes (córner; banda, fuera del ancho del área; frontal, por dentro
        y antes del área; balón largo, desde antes de los últimos 40 m; dentro del área). Su defensor: el jugador suyo con el duelo aéreo más cercano al remate en esa jugada.
      </p>
    </section>
  );
}

function MapaCentros({
  ids,
  rivalId,
  nombreRival,
  deCabeza,
  nombres,
}: {
  ids: string[];
  rivalId: string;
  nombreRival: string;
  deCabeza: Remate[];
  nombres: FichaNombre[];
}) {
  const { docs, cargando } = useDocsOpta<DocDirecto[]>(...ids.map(DOCS_OPTA.directo));
  const [solo, setSolo] = useState<Zona | null>(null);

  const cabezazos = useMemo(() => {
    if (cargando || !ids.length) return null;
    const partidos = docs
      .map((d, i) => (d ? { partido: ids[i], eventos: leeEventos(d.eventos), jugadores: leeJugadores(d.jugadores) } : null))
      .filter((p): p is NonNullable<typeof p> => p != null && p.eventos.length > 0);
    if (!partidos.length) return null;
    return { lista: cabezazosConOrigen(deCabeza, partidos, rivalId), partidos: partidos.length };
  }, [cargando, docs, ids, deCabeza, rivalId]);

  if (!cabezazos) {
    if (!cargando || !ids.length) return null;
    return (
      <figure className="portada-celda m-0 min-w-0 p-3">
        <p className="text-sm text-white/60">Leyendo el evento a evento de sus últimos {ids.length} partidos…</p>
      </figure>
    );
  }
  const { lista, partidos } = cabezazos;
  if (!lista.length) return null;

  const nombreDe = (n: string) => conTildes(nombrePropio(nombreDeRival(n, nombres) || n));
  const conOrigen = lista.filter((c) => c.zona);
  const cuenta = Object.fromEntries(ZONAS.map((z) => [z, conOrigen.filter((c) => c.zona === z)])) as Record<Zona, Cabezazo[]>;
  const zonaMayor = ZONAS.reduce<Zona | null>((a, z) => (cuenta[z].length && (a == null || cuenta[z].length > cuenta[a].length) ? z : a), null);
  const parado = lista.filter((c) => c.fase === "parado").length;
  const pierden = defensoresQuePierden(lista).slice(0, 3);

  return (
    <figure className="portada-celda m-0 min-w-0 p-3">
      <p className="text-[12px] font-semibold text-white/80">
        De dónde nacen los {lista.length} cabezazos que le hicieron en sus últimos {partidos} partidos
        {zonaMayor ? ` · más ${ZONA_TXT[zonaMayor].toLowerCase()} (${cuenta[zonaMayor].length})` : ""} · {parado} a balón parado
      </p>
      <Campo cabezazos={lista} solo={solo} nombreRival={nombreRival} nombreDe={nombreDe} />
      <figcaption className="mt-2 flex flex-wrap gap-1.5">
        {ZONAS.filter((z) => cuenta[z].length > 0).map((z) => (
          <button
            key={z}
            type="button"
            aria-pressed={solo === z}
            onClick={() => setSolo((s) => (s === z ? null : z))}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-semibold transition ${
              solo === z ? "border-white/40 bg-white/10 text-white" : "border-white/10 text-white/70 hover:border-white/25"
            }`}
          >
            {ZONA_TXT[z]} <span className="tabular-nums text-white/50">{cuenta[z].length}</span>
            {cuenta[z].some((c) => c.gol) && <span className="tabular-nums text-white/50">· {cuenta[z].filter((c) => c.gol).length} gol</span>}
          </button>
        ))}
        {(["jugada", "parado"] as Fase[]).map((f) => (
          <span key={f} className="inline-flex items-center gap-1.5 px-1 py-1 text-[12px] text-white/60">
            <svg width="14" height="6" aria-hidden className="shrink-0">
              <line x1="0" y1="3" x2="14" y2="3" style={{ stroke: FASE_COLOR[f], strokeWidth: 3 }} />
            </svg>
            {FASE_TXT[f]}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5 px-1 py-1 text-[12px] text-white/60">
          <svg width="10" height="10" aria-hidden className="shrink-0">
            <circle cx="5" cy="5" r="4" style={{ fill: PEOR }} />
          </svg>
          Gol
        </span>
      </figcaption>
      {pierden.length > 0 && (
        <p className="mt-2 text-[12px] leading-5 text-white/75">
          <span className="font-semibold text-white/90">Pierden el duelo aéreo: </span>
          {pierden.map((d, i) => (
            <span key={d.nombre}>
              {i > 0 && " · "}
              <span className="font-semibold text-white/90">{nombreDe(d.nombre)}</span> {d.veces} {d.veces === 1 ? "vez" : "veces"}
              {d.goles > 0 ? ` (${d.goles} ${d.goles === 1 ? "gol" : "goles"})` : ""}
            </span>
          ))}
        </p>
      )}
    </figure>
  );
}

/* Último medio campo en metros, atacando hacia la derecha (su portería, a la derecha). */
const L = 105;
const A = 68;
const X0 = 40;
const MG = 2;

function Campo({
  cabezazos,
  solo,
  nombreRival,
  nombreDe,
}: {
  cabezazos: Cabezazo[];
  solo: Zona | null;
  nombreRival: string;
  nombreDe: (n: string) => string;
}) {
  const X = (x: number) => Math.max(X0, (x / 100) * L);
  const Y = (y: number) => ((100 - y) / 100) * A;
  const linea = { stroke: tinta(0.3), fill: "none", strokeWidth: 0.35 } as const;
  const orden = [...cabezazos].sort((a, b) => Number(a.gol) - Number(b.gol));

  return (
    <svg
      viewBox={`${X0 - MG} ${-MG} ${L - X0 + MG * 2} ${A + MG * 2}`}
      className="grafico-cabe mt-2 block h-auto w-full"
      role="img"
      aria-label={`Cabezazos que le hacen a ${nombreRival}: flecha desde el pase hasta el remate, azul en jugada y dorada a balón parado; punto naranja, gol`}
    >
      <defs>
        {(["jugada", "parado"] as Fase[]).map((f) => (
          <marker key={f} id={`arriba-${f}`} viewBox="0 0 6 6" refX="5" refY="3" markerWidth="4" markerHeight="4" orient="auto">
            <path d="M0,0 L6,3 L0,6 Z" style={{ fill: FASE_COLOR[f] }} />
          </marker>
        ))}
      </defs>
      <rect x={X0} y={0} width={L - X0} height={A} style={{ fill: tinta(0.04) }} />
      <rect x={X0} y={0} width={L - X0} height={A} style={linea} />
      <line x1={L / 2} y1={0} x2={L / 2} y2={A} style={linea} />
      <rect x={L - 16.5} y={(A - 40.32) / 2} width={16.5} height={40.32} style={linea} />
      <rect x={L - 5.5} y={(A - 18.32) / 2} width={5.5} height={18.32} style={linea} />
      <line x1={L} y1={(A - 7.32) / 2} x2={L} y2={(A + 7.32) / 2} style={{ ...linea, strokeWidth: 1 }} />
      <line x1={L - 40} y1={0} x2={L - 40} y2={A} style={{ ...linea, strokeDasharray: "1 1.4", stroke: tinta(0.2) }} />
      <text x={X0 + 1.2} y={4.2} style={{ fill: tinta(0.5), fontSize: 2.4, fontWeight: 700 }}>NUESTRA IZQ. · SU DERECHA</text>
      <text x={X0 + 1.2} y={A - 1.6} style={{ fill: tinta(0.5), fontSize: 2.4, fontWeight: 700 }}>NUESTRA DER. · SU IZQUIERDA</text>
      <text x={L / 2 + 1} y={A / 2 - 1.5} style={{ fill: tinta(0.45), fontSize: 2.4, fontWeight: 700 }}>ATACAMOS →</text>

      {orden.map((c, i) => {
        const fuera = solo != null && c.zona !== solo;
        const color = FASE_COLOR[c.fase];
        const quien = c.defensor ? ` · pierde el duelo ${nombreDe(c.defensor)}` : "";
        const titulo = `Min. ${c.minuto} · ${SITUACION[c.situacion] ?? "Juego"}${c.zona ? ` · ${ZONA_TXT[c.zona]}` : ""} · ${dec(c.xg)} xG${c.gol ? " · GOL" : ""}${quien}`;
        return (
          <g key={i} style={{ opacity: fuera ? 0.08 : 0.9 }}>
            <title>{titulo}</title>
            {c.origen && (
              <line
                x1={X(c.origen.x)}
                y1={Y(c.origen.y)}
                x2={X(c.x)}
                y2={Y(c.y)}
                markerEnd={fuera ? undefined : `url(#arriba-${c.fase})`}
                style={{ stroke: color, strokeWidth: 0.45, strokeDasharray: c.origen.x / 100 * L < X0 ? "1.2 0.8" : undefined }}
              />
            )}
            <circle cx={X(c.x)} cy={Y(c.y)} r={c.gol ? 1.3 : 0.7 + Math.min(c.xg, 0.6)} style={{ fill: c.gol ? PEOR : color, stroke: c.gol ? tinta(0.9) : "none", strokeWidth: 0.25 }} />
          </g>
        );
      })}
    </svg>
  );
}
