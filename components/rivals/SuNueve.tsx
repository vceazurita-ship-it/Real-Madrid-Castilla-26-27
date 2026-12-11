"use client";

/**
 * SU 9: REMATADOR DE ÁREA O REFERENCIA AÉREA (Área del rival, 03/12/2026, idea de X).
 *
 * El plano de los delanteros de la categoría (Wyscout): duelos aéreos ganados
 * por 90 (X) contra xG o goles sin penaltis por 90 (Y), con su 9 resaltado.
 * Al lado, qué parte de sus remates son de cabeza (Opta, temporada) y de dónde
 * salen los balones que recibe en el área (Opta, sus últimos partidos con
 * evento a evento). Debajo, nuestro central que mejor gana por arriba, para
 * emparejarle, con el salto a /duelos.
 *
 * Nada se pide hasta que asoma. Las cuentas, en `lib/rivals/su-nueve.ts`. Sin
 * dato, no se pinta.
 */

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { COMPARADO, MEJOR, ORO, PEOR, tinta } from "@/components/data/graficas";
import { FONDO_ROTULO, InterruptorNombres, colocaRotulos, type ModoRotulos } from "@/components/data/visual/InterruptorNombres";
import { useAsoma } from "@/hooks/useAsoma";
import { useRivalSquads } from "@/hooks/useRivalSquads";
import { mismoClub } from "@/lib/rivals/mismoClub";
import { nombreDeRival } from "@/lib/rivals/nombre-jugador";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import type { FilaJugador } from "@/lib/data-analisis/leer";
import { traeJson } from "@/lib/hojaCsv";
import { aObjetos, CASTILLA_OPTA, DOCS_OPTA, type TablaOpta } from "@/lib/opta";
import { leeEventos, leeJugadores } from "@/lib/opta-directo-mapas";
import { casaEquipo, pistaDe, rematesDe } from "@/lib/opta-eventos";
import { MAX_PARTIDOS_MAPA } from "@/lib/rivals/por-arriba";
import {
  balonesAlNueve,
  centralesPorArriba,
  MINUTOS_NUEVE,
  ORIGENES,
  perfilNueve,
  planoNueve,
  puestoEn,
  rematesDelNueve,
  XG_PENALTI,
  type BalonAlNueve,
  type Origen,
  type PlanoNueve,
  type PuntoNueve,
} from "@/lib/rivals/su-nueve";

const ID_IDEA = "x-idea-2127672677372776618-1";
const NARANJA = PEOR;

const coma = (v: number, d = 2) => v.toLocaleString("es-ES", { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = (v: number) => `${Math.round(v * 100)} %`;
const apellido = (nombre: string) => {
  const t = nombre.trim().split(/\s+/);
  return t.length > 1 ? t.slice(1).join(" ") : nombre;
};

const ORIGEN_TXT: Record<Origen, string> = {
  corner: "Córner",
  "banda-d": "Su banda derecha",
  "banda-i": "Su banda izquierda",
  frontal: "Desde la frontal",
  largo: "Balón largo",
  area: "Dentro del área",
};
const ORIGEN_NOSOTROS: Partial<Record<Origen, string>> = { "banda-d": "nuestra izquierda", "banda-i": "nuestra derecha" };

type Eje = "npxg" | "npg";
type Archivo = { partidos?: { partido?: string; fecha?: string; equipos?: string[] }[] };
type DocDirecto = { eventos?: TablaOpta; jugadores?: TablaOpta };

export function SuNueve({ equipo }: { equipo: string }) {
  const { caja, abierto } = useAsoma<HTMLDivElement>(2000);
  return <div ref={caja} id={ID_IDEA} className="min-w-0 scroll-mt-24">{abierto && equipo && <Bloque equipo={equipo} />}</div>;
}

function Bloque({ equipo }: { equipo: string }) {
  const [jugadores, setJugadores] = useState<FilaJugador[] | null>(null);
  const [elegido, setElegido] = useState<{ equipo: string; jugador: string } | null>(null);
  const [eje, setEje] = useState<Eje>("npxg");

  useEffect(() => {
    let vivo = true;
    traeJson<{ ok: boolean; jugadores?: FilaJugador[] }>("/api/data-analisis")
      .then((r) => vivo && setJugadores(Array.isArray(r.jugadores) ? r.jugadores : []))
      .catch(() => vivo && setJugadores([]));
    return () => {
      vivo = false;
    };
  }, []);

  /*
  | SU 9, DE SU PLANTILLA (10/12/2026, fútbol): salía J. Delgado Romero, que
  | ya no está en la plantilla del Real Zaragoza. Cada delantero de Wyscout se
  | cruza con la plantilla (la hoja de Plantillas rivales); si alguno casa,
  | sólo cuentan los que casan. Si no casa ninguno (otra forma de escribirlos),
  | se queda como estaba, para no dejar el bloque vacío.
  */
  const { squads } = useRivalSquads();
  const nombresPlantilla = useMemo(() => squads.find((s) => mismoClub(s.equipo, equipo))?.players.map((p) => p.nombre).filter(Boolean) ?? [], [squads, equipo]);
  const planoBruto = useMemo(() => (jugadores ? planoNueve(jugadores, equipo) : null), [jugadores, equipo]);
  const plano = useMemo(() => {
    if (!planoBruto || nombresPlantilla.length === 0) return planoBruto;

    const llano = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
    const casa = (n: string) => nombreDeRival(n, nombresPlantilla) !== n || nombresPlantilla.some((x) => llano(x) === llano(n));
    const suyos = planoBruto.suyos.filter((p) => casa(p.jugador));

    return suyos.length ? { ...planoBruto, suyos } : planoBruto;
  }, [planoBruto, nombresPlantilla]);
  const centrales = useMemo(() => (jugadores ? centralesPorArriba(jugadores) : []), [jugadores]);

  if (!jugadores) {
    return (
      <section aria-label="Su 9" aria-busy="true" className="portada-tarjeta min-w-0 px-4 py-4 sm:px-5">
        <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#C8A96B]">Su 9 · rematador o referencia aérea</p>
        <p className="mt-1 text-sm text-white/60">Leyendo los delanteros de la categoría…</p>
      </section>
    );
  }
  if (!plano) return null;

  /* El elegido a mano sólo vale para este rival. */
  const nueve = (elegido?.equipo === equipo && plano.suyos.find((p) => p.jugador === elegido.jugador)) || plano.suyos[0];
  const perfil = perfilNueve(nueve, plano);
  const rAer = puestoEn(nueve, plano, "aereos");
  const rXg = puestoEn(nueve, plano, "npxg");
  const central = centrales[0] ?? null;
  /*
  | 11/12/2026 (jueces): «remata y gana por arriba» con un 43 % de duelos
  | aéreos ganados (19.º de 42) no cuadraba. «Gana por arriba» exige ganar un
  | % de duelos aéreos igual o mayor que la mediana de los delanteros; si no,
  | se dice que disputa mucho por arriba y qué % gana.
  */
  const medianaPct = (() => {
    const xs = plano.categoria.map((p) => p.aereosPct).sort((a, b) => a - b);
    const k = Math.floor(xs.length / 2);
    return xs.length % 2 ? xs[k] : (xs[k - 1] + xs[k]) / 2;
  })();
  const ganaArriba = nueve.aereosPct >= medianaPct;
  const titular =
    perfil === "rematador y referencia aérea"
      ? ganaArriba
        ? `${apellido(nueve.jugador)}: remata y gana por arriba`
        : `${apellido(nueve.jugador)}: remata; por arriba disputa mucho pero gana el ${Math.round(nueve.aereosPct)} % (mediana ${Math.round(medianaPct)} %)`
      : perfil === "referencia aérea" && !ganaArriba
        ? `${apellido(nueve.jugador)}: disputa mucho por arriba, pero gana el ${Math.round(nueve.aereosPct)} % (mediana ${Math.round(medianaPct)} %)`
      : perfil === "rematador de área"
        ? `${apellido(nueve.jugador)}: rematador de área`
        : perfil === "referencia aérea"
          ? `${apellido(nueve.jugador)}: referencia aérea`
          : `${apellido(nueve.jugador)}: ni remata ni gana arriba más que la media`;

  return (
    <section aria-label="Su 9" className="portada-tarjeta portada-entra min-w-0 px-4 py-4 sm:px-5">
      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[12px] font-semibold uppercase tracking-[0.16em] text-[#C8A96B]">
        Su 9 · rematador o referencia aérea
        <span className="rounded-full border border-white/15 px-2 py-0.5 text-[11px] font-semibold normal-case tracking-normal text-white/60">
          dato · Wyscout y Opta, esta temporada
        </span>
        {nueve.poca && (
          <span className="rounded-full border border-amber-400/40 px-2 py-0.5 text-[11px] font-semibold normal-case tracking-normal text-amber-300">
            {nueve.minutos}′ · tendencia
          </span>
        )}
      </p>
      <h3 className="fuente-club mt-1.5 text-[24px] font-bold uppercase leading-[1.05] text-white sm:text-[30px]">{titular}</h3>
      <p className="mt-1 text-sm leading-6 text-white/70">
        {nueve.jugador} ({nueve.minutos}′{nueve.altura ? ` · ${nueve.altura} cm` : ""}): {coma(nueve.aereos)} duelos aéreos ganados por 90 ({Math.round(nueve.aereosPct)} %; {rAer.puesto}.º de {rAer.de}) y{" "}
        {coma(nueve.npxg)} xG sin penaltis por 90 ({rXg.puesto}.º), con {coma(nueve.npg)} goles sin penaltis por 90. Mediana de los delanteros: {coma(plano.medianaAereos)} y {coma(plano.medianaNpxg)}.
      </p>

      {plano.suyos.length > 1 && (
        <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Elegir su delantero">
          {plano.suyos.map((p) => (
            <button
              key={p.jugador}
              type="button"
              aria-pressed={p.jugador === nueve.jugador}
              onClick={() => setElegido({ equipo, jugador: p.jugador })}
              className={`rounded-full border px-2.5 py-1 text-[12px] font-semibold transition ${
                p.jugador === nueve.jugador ? "border-white/40 bg-white/10 text-white" : "border-white/10 text-white/65 hover:border-white/25"
              }`}
            >
              {apellido(p.jugador)} <span className="tabular-nums text-white/45">{p.minutos}′</span>
            </button>
          ))}
        </div>
      )}

      <div className="mt-3 grid min-w-0 gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <figure className="portada-celda m-0 min-w-0 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[12px] font-semibold text-white/80">Los {plano.categoria.length} delanteros de la categoría con {MINUTOS_NUEVE}′ o más</p>
            <div className="flex gap-1" role="group" aria-label="Eje vertical">
              {(["npxg", "npg"] as Eje[]).map((e) => (
                <button
                  key={e}
                  type="button"
                  aria-pressed={eje === e}
                  onClick={() => setEje(e)}
                  className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${eje === e ? "border-white/40 bg-white/10 text-white" : "border-white/10 text-white/60"}`}
                >
                  {e === "npxg" ? "xG s/p" : "Goles s/p"}
                </button>
              ))}
            </div>
          </div>
          <Plano plano={plano} nueve={nueve} eje={eje} />
        </figure>

        <div className="flex min-w-0 flex-col gap-3">
          <Arriba equipo={equipo} nueve={nueve} />
          {central && (
            <div className="portada-celda min-w-0 px-3 py-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/55">Quién le marca · nuestro mejor central por arriba</p>
              <p className="fuente-club mt-0.5 text-[22px] font-bold uppercase leading-tight" style={{ color: ORO }}>
                {apellido(central.jugador)}
              </p>
              <p className="text-[12px] leading-5 text-white/65">
                Gana el {Math.round(central.aereosPct)} % de sus duelos aéreos ({coma(central.aereos)} por 90 · {central.minutos}′{central.altura ? ` · ${central.altura} cm` : ""}).{" "}
                {central.aereosPct >= nueve.aereosPct ? (
                  <span style={{ color: MEJOR }}>Más que {apellido(nueve.jugador)} ({Math.round(nueve.aereosPct)} %).</span>
                ) : (
                  <span style={{ color: NARANJA }}>Menos que {apellido(nueve.jugador)} ({Math.round(nueve.aereosPct)} %): hay que cortar el centro antes.</span>
                )}
              </p>
              {centrales.length > 1 && (
                <p className="mt-0.5 text-[11px] text-white/50">
                  Después: {centrales.slice(1, 3).map((c) => `${apellido(c.jugador)} ${Math.round(c.aereosPct)} %`).join(" · ")}
                </p>
              )}
              <Link href={`/duelos?equipo=${encodeURIComponent(equipo)}`} className="mt-1.5 inline-block text-[12px] font-semibold text-[#C8A96B] hover:underline">
                Ver el emparejamiento en Duelos →
              </Link>
            </div>
          )}
        </div>
      </div>

      <p className="mt-2 text-[11px] leading-5 text-white/55">
        Wyscout, esta temporada: duelos aéreos ganados por 90 = duelos aéreos por 90 × % ganados; xG sin penaltis por 90 = (xG − {coma(XG_PENALTI)} por penalti lanzado) / minutos × 90; goles sin
        penaltis por 90, el de Wyscout. Rayas: mediana de los delanteros de la categoría con {MINUTOS_NUEVE}′ o más (sin los del rival). «Rematador»: xG sin penaltis por 90 en la mediana o
        por encima; «referencia aérea»: duelos aéreos ganados por 90 en la mediana o por encima. Su 9, el delantero suyo con más minutos (se puede elegir otro). Cabeza: sus remates de Opta sin
        penaltis. Balones que recibe: pases completados de su equipo que acaban en el área y le llegan a él, en sus últimos partidos con evento a evento. Nuestro central: el del Castilla con
        más % de duelos aéreos ganados (con volumen; {MINUTOS_NUEVE}′ o más si hay).
      </p>
    </section>
  );
}

const W = 420;
const H = 280;
const M = { izq: 40, der: 12, arr: 12, aba: 34 };

function Plano({ plano, nueve, eje }: { plano: PlanoNueve; nueve: PuntoNueve; eje: Eje }) {
  const [encima, setEncima] = useState<string | null>(null);
  const [rotulos, setRotulos] = useState<ModoRotulos>("destacados");
  const val = (p: PuntoNueve) => (eje === "npxg" ? p.npxg : p.npg);
  const medY = eje === "npxg" ? plano.medianaNpxg : plano.medianaNpg;
  const todos = [...plano.categoria, ...plano.suyos];
  const xMax = Math.max(1, Math.ceil(Math.max(...todos.map((p) => p.aereos)) + 0.5));
  const yMax = Math.max(0.2, Math.ceil(Math.max(...todos.map(val)) * 10 + 1) / 10);
  const ancho = W - M.izq - M.der;
  const alto = H - M.arr - M.aba;
  const sx = (v: number) => M.izq + (v / xMax) * ancho;
  const sy = (v: number) => M.arr + alto - (v / yMax) * alto;
  const marcasX = Array.from({ length: xMax + 1 }, (_, i) => i).filter((v) => xMax <= 8 || v % 2 === 0);
  const pasoY = yMax > 0.8 ? 0.2 : 0.1;
  const marcasY = Array.from({ length: Math.floor(yMax / pasoY + 1e-6) + 1 }, (_, i) => Math.round(i * pasoY * 10) / 10);
  const clave = (p: PuntoNueve) => `${p.jugador}|${p.equipo}`;
  const activo = [...plano.categoria, ...plano.suyos].find((p) => clave(p) === encima);
  const linea = (p: PuntoNueve) =>
    `${p.jugador} (${p.equipo}): ${coma(p.aereos)} aéreos ganados/90 (${Math.round(p.aereosPct)} %) · ${coma(p.npxg)} xG s/p/90 · ${coma(p.npg)} goles s/p/90 · ${p.minutos}′`;
  const esEl = (p: PuntoNueve) => clave(p) === clave(nueve);
  const suyos = plano.suyos.filter((p) => !esEl(p));
  /* Nombres (04/12/2026): Destacados = su 9 y sus otros delanteros; Todos = también los de la categoría que quepan; Ninguno. */
  const sitios = colocaRotulos(
    [
      { id: clave(nueve), x: sx(nueve.aereos), y: sy(val(nueve)), r: 13, texto: `${apellido(nueve.jugador)}XX`, destacado: true, letra: 14 },
      ...suyos.map((p) => ({ id: clave(p), x: sx(p.aereos), y: sy(val(p)), r: 4, texto: apellido(p.jugador), destacado: true })),
      ...plano.categoria.map((p) => ({ id: clave(p), x: sx(p.aereos), y: sy(val(p)), r: 3, texto: apellido(p.jugador), destacado: false })),
    ],
    rotulos,
    { ancho: W, alto: H - M.aba + 4 },
  );
  const suNombre = sitios.get(clave(nueve));

  return (
    <>
      <div className="mt-2">
        <InterruptorNombres rotulos={rotulos} onRotulos={setRotulos} cuantos={todos.length} />
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="grafico-cabe mt-2 block h-auto w-full"
        role="img"
        aria-label={`Delanteros de la categoría: duelos aéreos ganados por 90 contra ${eje === "npxg" ? "xG" : "goles"} sin penaltis por 90; ${nueve.jugador} resaltado`}
        onMouseLeave={() => setEncima(null)}
      >
        {marcasX.map((v) => (
          <g key={`x${v}`}>
            <line x1={sx(v)} x2={sx(v)} y1={M.arr} y2={M.arr + alto} stroke={tinta(0.06)} />
            <text x={sx(v)} y={H - M.aba + 13} textAnchor="middle" fontSize={10.5} fill={tinta(0.5)}>{v}</text>
          </g>
        ))}
        {marcasY.map((v) => (
          <g key={`y${v}`}>
            <line x1={M.izq} x2={W - M.der} y1={sy(v)} y2={sy(v)} stroke={tinta(0.06)} />
            <text x={M.izq - 4} y={sy(v) + 3} textAnchor="end" fontSize={10.5} fill={tinta(0.5)}>{coma(v, 1)}</text>
          </g>
        ))}
        <text x={M.izq + ancho / 2} y={H - 5} textAnchor="middle" fontSize={11} fill={tinta(0.65)}>Duelos aéreos ganados / 90</text>
        <text x={11} y={M.arr + alto / 2} textAnchor="middle" fontSize={11} fill={tinta(0.65)} transform={`rotate(-90 11 ${M.arr + alto / 2})`}>
          {eje === "npxg" ? "xG sin penaltis / 90" : "Goles sin penaltis / 90"}
        </text>

        <line x1={sx(plano.medianaAereos)} x2={sx(plano.medianaAereos)} y1={M.arr} y2={M.arr + alto} stroke={tinta(0.35)} strokeDasharray="3 3" />
        <line x1={M.izq} x2={W - M.der} y1={sy(medY)} y2={sy(medY)} stroke={tinta(0.35)} strokeDasharray="3 3" />
        <text x={W - M.der - 3} y={M.arr + 11} textAnchor="end" fontSize={10} fontWeight={700} style={{ fill: tinta(0.45), letterSpacing: "0.06em" }}>LAS DOS</text>
        <text x={M.izq + 4} y={M.arr + 11} fontSize={10} fontWeight={700} style={{ fill: tinta(0.45), letterSpacing: "0.06em" }}>REMATADOR</text>
        <text x={W - M.der - 3} y={M.arr + alto - 5} textAnchor="end" fontSize={10} fontWeight={700} style={{ fill: tinta(0.45), letterSpacing: "0.06em" }}>REFERENCIA AÉREA</text>

        {plano.categoria.map((p) => (
          <circle
            key={clave(p)}
            cx={sx(p.aereos)}
            cy={sy(val(p))}
            r={encima === clave(p) ? 4 : 3}
            fill={tinta(encima === clave(p) ? 0.75 : 0.25)}
            onMouseEnter={() => setEncima(clave(p))}
            onClick={() => setEncima(clave(p))}
            style={{ cursor: "pointer" }}
          >
            <title>{linea(p)}</title>
          </circle>
        ))}
        {suyos.map((p) => (
          <g key={clave(p)} onMouseEnter={() => setEncima(clave(p))} onClick={() => setEncima(clave(p))} style={{ cursor: "pointer" }}>
            <title>{linea(p)}</title>
            <circle cx={sx(p.aereos)} cy={sy(val(p))} r={3.5} fill="transparent" stroke={COMPARADO} strokeWidth={1.5} strokeDasharray={p.poca ? "2 2" : undefined} />
          </g>
        ))}
        {[...plano.categoria, ...suyos].map((p) => {
          const s = sitios.get(clave(p));
          return s ? (
            <text key={`t${clave(p)}`} x={s.x} y={s.y} textAnchor={s.ancla} fontSize={11} style={{ ...FONDO_ROTULO, fill: tinta(0.7), pointerEvents: "none" }}>
              {apellido(p.jugador)}
            </text>
          ) : null;
        })}
        {(() => {
          const x = sx(nueve.aereos);
          const y = sy(val(nueve));
          return (
            <g>
              <title>{linea(nueve)}</title>
              <circle className="idea-aparece" cx={x} cy={y} r={11} style={{ fill: "rgba(217,95,2,0.2)", stroke: NARANJA, strokeWidth: 2 }} />
              <circle cx={x} cy={y} r={5} fill={NARANJA} />
              {suNombre && <text
                x={suNombre.x}
                y={suNombre.y}
                textAnchor={suNombre.ancla}
                className="fuente-club"
                fontSize={14}
                fontWeight={700}
                style={{ fill: tinta(0.92), textTransform: "uppercase", paintOrder: "stroke", stroke: "var(--background)", strokeWidth: 3 }}
              >
                {apellido(nueve.jugador)}
              </text>}
            </g>
          );
        })()}
      </svg>
      <p className="mt-1 min-h-[1.25rem] text-[11px] text-white/55">
        {activo ? linea(activo) : (
          <>
            <span style={{ color: NARANJA }}>●</span> su 9 · <span style={{ color: COMPARADO }}>○</span> otros delanteros suyos · ● la categoría. Toca un punto para ver quién es.
          </>
        )}
      </p>
    </>
  );
}

/** Sus remates de cabeza y de dónde le llegan los balones al área (Opta). */
function Arriba({ equipo, nueve }: { equipo: string; nueve: PuntoNueve }) {
  const { docs, cargando } = useDocsOpta<[TablaOpta, TablaOpta, TablaOpta, Archivo]>(
    DOCS_OPTA.equipos,
    DOCS_OPTA.jugadoresPartidos,
    DOCS_OPTA.remates,
    "opta:directo:archivo",
  );
  const [tEquipos, tJugPartidos, tRemates, archivo] = docs;

  const base = useMemo(() => {
    if (cargando || !tEquipos || !tJugPartidos || !tRemates) return null;
    const equipos = aObjetos(tEquipos).map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") }));
    const teamId = casaEquipo(equipo, equipos);
    if (!teamId || teamId === CASTILLA_OPTA) return null;
    const nombreOpta = equipos.find((e) => e.teamId === teamId)?.equipo || equipo;
    const remates = rematesDe(tRemates, pistaDe(aObjetos(tJugPartidos)));
    const suyos = rematesDelNueve(remates, teamId, nueve.jugador);
    const ids = Array.isArray(archivo?.partidos)
      ? archivo.partidos
          .filter((p) => p?.partido && (p.equipos ?? []).includes(nombreOpta))
          .sort((a, b) => String(b.fecha ?? "").localeCompare(String(a.fecha ?? "")))
          .slice(0, MAX_PARTIDOS_MAPA)
          .map((p) => String(p.partido))
      : [];
    return { teamId, suyos, ids };
  }, [cargando, tEquipos, tJugPartidos, tRemates, archivo, equipo, nueve.jugador]);

  if (!base) {
    if (!cargando) return null;
    return (
      <div className="portada-celda min-w-0 px-3 py-2.5">
        <p className="text-sm text-white/60">Leyendo sus remates en Opta…</p>
      </div>
    );
  }
  const { teamId, suyos, ids } = base;
  if (!suyos && !ids.length) return null;

  return (
    <div className="portada-celda min-w-0 px-3 py-2.5">
      {suyos && (
        <>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/55">Sus remates de cabeza</p>
          <p className="fuente-club mt-0.5 text-[28px] font-bold leading-none text-white tabular-nums">{pct(suyos.cabeza / suyos.remates)}</p>
          <p className="mt-1 text-[12px] leading-5 text-white/60">
            {suyos.cabeza} de {suyos.remates} remates sin penaltis · {coma(suyos.xgCabeza, 1)} xG y {suyos.golesCabeza} {suyos.golesCabeza === 1 ? "gol" : "goles"} de cabeza (de {suyos.goles}).
          </p>
          <div className="mt-1.5 flex h-2 w-full overflow-hidden rounded-full" style={{ background: tinta(0.08) }} aria-hidden>
            <span style={{ width: `${(suyos.cabeza / suyos.remates) * 100}%`, background: NARANJA }} />
          </div>
        </>
      )}
      {ids.length > 0 && <Balones ids={ids} teamId={teamId} nombre={suyos?.nombre || nueve.jugador} optaId={suyos?.optaId ?? ""} />}
    </div>
  );
}

function Balones({ ids, teamId, nombre, optaId }: { ids: string[]; teamId: string; nombre: string; optaId: string }) {
  const { docs, cargando } = useDocsOpta<DocDirecto[]>(...ids.map(DOCS_OPTA.directo));
  const datos = useMemo(() => {
    if (cargando) return null;
    const partidos = docs
      .map((d, i) => (d ? { partido: ids[i], eventos: leeEventos(d.eventos), jugadores: leeJugadores(d.jugadores) } : null))
      .filter((p): p is NonNullable<typeof p> => p != null && p.eventos.length > 0);
    return partidos.length ? balonesAlNueve(partidos, teamId, nombre, optaId) : null;
  }, [cargando, docs, ids, teamId, nombre, optaId]);

  if (!datos) return cargando ? <p className="mt-2 text-[12px] text-white/55">Leyendo sus últimos {ids.length} partidos…</p> : null;
  const { balones, partidos } = datos;
  if (!balones.length) return null;
  const cuenta = Object.fromEntries(ORIGENES.map((o) => [o, balones.filter((b) => b.origen === o)])) as Record<Origen, BalonAlNueve[]>;
  const orden = ORIGENES.filter((o) => cuenta[o].length).sort((a, b) => cuenta[b].length - cuenta[a].length);
  const mayor = orden[0];
  const max = cuenta[mayor].length;

  return (
    <div className="mt-3 border-t border-white/[0.08] pt-2">
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/55">De dónde le llegan los balones al área</p>
      <p className="mt-0.5 text-[12px] leading-5 text-white/65">
        {balones.length} pases que recibe en el área en sus últimos {partidos} partidos; remata {balones.filter((b) => b.remato).length}. Más:{" "}
        <span className="font-semibold text-white/90">{ORIGEN_TXT[mayor].toLowerCase()}</span>
        {ORIGEN_NOSOTROS[mayor] ? ` (${ORIGEN_NOSOTROS[mayor]})` : ""}.
      </p>
      <ul className="mt-1.5 space-y-1">
        {orden.map((o) => (
          <li key={o} className="grid grid-cols-[7.5rem_minmax(0,1fr)_3.5rem] items-center gap-2 text-[12px]">
            <span className="truncate text-white/75">{ORIGEN_TXT[o]}</span>
            <span className="h-2 overflow-hidden rounded-full" style={{ background: tinta(0.08) }}>
              <span className="block h-full rounded-full" style={{ width: `${(cuenta[o].length / max) * 100}%`, background: o === mayor ? NARANJA : tinta(0.4) }} />
            </span>
            <span className="text-right tabular-nums text-white/60">
              {cuenta[o].length}
              {cuenta[o].some((b) => b.remato) ? ` · ${cuenta[o].filter((b) => b.remato).length} r.` : ""}
            </span>
          </li>
        ))}
      </ul>
      <p className="mt-1 text-[11px] text-white/45">«r.»: los que acaban en remate suyo en los 3 s siguientes.</p>
    </div>
  );
}
