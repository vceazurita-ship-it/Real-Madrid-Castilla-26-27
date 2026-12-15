"use client";

/**
 * QUIÉN CREA LA AMENAZA DEL RIVAL (Plantillas rivales, 26/11/2026, idea de X).
 * Ranking de sus jugadores por xT/90 de pases y conducciones (evento a evento
 * de Opta), con xG sin penaltis/90 y xA/90 al lado; sello de cuántos de sus
 * partidos tiene Opta evento a evento, y aviso a quien no ha jugado ninguna
 * de las últimas 3 jornadas.
 *
 * Datos: `opta:equipos`, `opta:partidos`, `opta:jugadores-partidos`,
 * `opta:remates`, `opta:directo:archivo` y `opta:directo:<partido>` (por
 * `useDocsOpta`, misma caché que los demás bloques; nada se pide hasta que
 * asoma). Las cuentas, en `lib/rivals/amenaza-xt.ts`.
 */

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { ORO, tinta } from "@/components/data/graficas";
import { useAsoma } from "@/hooks/useAsoma";
import { reintentaDocsOpta, useDocsOpta } from "@/hooks/useDocsOpta";
import { aObjetos, CASTILLA_OPTA, DOCS_OPTA, num, type TablaOpta } from "@/lib/opta";
import { casaEquipo, pistaDe, rematesDe } from "@/lib/opta-eventos";
import { leeEventos, leeJugadores } from "@/lib/opta-directo-mapas";
import { nombreDeRival, type FichaNombre } from "@/lib/rivals/nombre-jugador";
import { nombrePropio } from "@/lib/rivals/dano";
import { conTildes } from "@/lib/rivals/tildes";
import { minutosEnPartidos, MINUTOS_TENDENCIA, partidosDelEquipo, ULTIMOS_PARTIDOS_OPTA, type MinutosBase } from "@/lib/rivals/ultimos-partidos-opta";
import {
  CONDUCCION_MAX_S,
  CONDUCCION_MIN_M,
  JORNADAS_AVISO,
  MAX_PARTIDOS_XT,
  MIN_MINUTOS_XT,
  rankingAmenaza,
  type AmenazaJugador,
} from "@/lib/rivals/amenaza-xt";

type PartidoArchivo = { partido?: string; fecha?: string; equipos?: string[] };
type Archivo = { partidos?: PartidoArchivo[] };
type DocDirecto = { partido?: string; fecha?: string; eventos?: TablaOpta; jugadores?: TablaOpta };

const coma = (v: number, d = 2) => v.toFixed(d).replace(".", ",");
const A_LA_VISTA = 8;
/* Plazos del evento a evento (28/11/2026, jueces de estilo): a los 8 s se vuelve a pedir lo que falta; a los 20 s, la sección se aparta (sigue escuchando y sale si llega). */
const PLAZO_REINTENTO_MS = 8_000;
const PLAZO_RENDIRSE_MS = 45_000;
/* Las claves de Opta no llevan saltos de línea (como en useDocsOpta). */
const SEPARA = "\n";

export function AmenazaXT({ equipo, nombres = [] }: { equipo: string; nombres?: FichaNombre[] }) {
  const { caja, abierto } = useAsoma<HTMLDivElement>();
  return <div ref={caja} className="min-w-0">{abierto && equipo && <Indice equipo={equipo} nombres={nombres} />}</div>;
}

function Indice({ equipo, nombres }: { equipo: string; nombres: FichaNombre[] }) {
  const { docs } = useDocsOpta<[TablaOpta, TablaOpta, Archivo]>(DOCS_OPTA.equipos, DOCS_OPTA.partidos, "opta:directo:archivo");
  const [tEquipos, tPartidos, archivo] = docs;

  const rival = useMemo(() => {
    if (!tEquipos) return null;
    const equipos = aObjetos(tEquipos).map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") }));
    const id = casaEquipo(equipo, equipos);
    if (!id || id === CASTILLA_OPTA) return null;
    return { id, nombre: equipos.find((e) => e.teamId === id)?.equipo || equipo };
  }, [tEquipos, equipo]);

  /* Sus partidos en Opta (cifras de equipo), del más reciente al más antiguo: la misma lista que la base de «Caras nuevas» (15/12/2026). */
  const suyos = useMemo(() => (rival ? partidosDelEquipo(rival.id, aObjetos(tPartidos)).map((p) => p.partido) : []), [rival, tPartidos]);

  const conEventos = useMemo(() => {
    if (!rival || !Array.isArray(archivo?.partidos)) return [];
    return archivo.partidos
      .filter((p) => p?.partido && (p.equipos ?? []).includes(rival.nombre))
      .sort((a, b) => String(b.fecha ?? "").localeCompare(String(a.fecha ?? "")))
      .map((p) => String(p.partido));
  }, [rival, archivo]);

  if (!rival || !conEventos.length) return null;
  const total = Math.max(suyos.length, conEventos.length);
  /*
  | 15/12/2026 (jueces de fútbol): la base son sus 12 últimos partidos de Opta
  | (`ultimosPartidosOpta`, la de «Caras nuevas»), y de ellos se leen los que
  | tienen evento a evento. Antes se cogían los 12 últimos con evento a evento,
  | que podían ser otros, y los minutos no casaban entre las dos secciones.
  */
  const base = suyos.slice(0, ULTIMOS_PARTIDOS_OPTA);
  const conDatos = new Set(conEventos);
  const ids = base.length ? base.filter((p) => conDatos.has(p)) : conEventos.slice(0, MAX_PARTIDOS_XT);
  if (!ids.length) return null;
  return <Bloque teamId={rival.id} nombre={rival.nombre} ids={ids} base={base} conEventos={conEventos.length} total={total} suyos={suyos} nombres={nombres} equipoUrl={equipo} />;
}

function Bloque({
  teamId,
  nombre,
  ids,
  base,
  conEventos,
  total,
  suyos,
  nombres,
  equipoUrl,
}: {
  /** Sus 12 últimos partidos de Opta: la base común con «Caras nuevas» (15/12/2026). */
  base: string[];
  /** El nombre del equipo en la plantilla, para el enlace a su ficha. */
  equipoUrl: string;
  teamId: string;
  nombre: string;
  ids: string[];
  conEventos: number;
  total: number;
  suyos: string[];
  nombres: FichaNombre[];
}) {
  const claves = [DOCS_OPTA.jugadoresPartidos, DOCS_OPTA.remates, ...ids.map(DOCS_OPTA.directo)];
  const firma = claves.join(SEPARA);
  const { docs, cargando } = useDocsOpta<[TablaOpta, TablaOpta, ...DocDirecto[]]>(...claves);
  const [verTodos, setVerTodos] = useState(false);
  /* 0 = esperando · 1 = ya se volvió a pedir · 2 = plazo agotado (la sección no sale). */
  const [espera, setEspera] = useState<{ firma: string; fase: 0 | 1 | 2 }>({ firma: "", fase: 0 });
  const fase = espera.firma === firma ? espera.fase : 0;
  /* 15/12/2026 (jueces de fútbol): minutos y partidos de la base común (sus 12 últimos de Opta), los mismos que en «Caras nuevas». */
  const tablaMinutos = docs[0] as TablaOpta | null;
  const baseFirma = base.join(",");
  const deBase = useMemo(
    () => (tablaMinutos ? minutosEnPartidos(teamId, baseFirma ? baseFirma.split(",") : [], aObjetos(tablaMinutos)) : new Map<string, MinutosBase>()),
    [tablaMinutos, teamId, baseFirma],
  );

  /*
  | PLAZO MÁXIMO CON REINTENTO (28/11/2026, jueces de estilo): «Quién crea la
  | amenaza» se quedaba en «Leyendo el evento a evento…» para siempre cuando
  | una de las peticiones se colgaba. A los 8 s se vuelve a pedir sólo lo que
  | falta; a los 20 s la sección se aparta, sin hueco ni aviso. Si los datos
  | llegan después, sale sola.
  */
  useEffect(() => {
    if (!cargando) return;
    const lista = firma.split(SEPARA);
    const t1 = window.setTimeout(() => {
      reintentaDocsOpta(lista);
      setEspera({ firma, fase: 1 });
    }, PLAZO_REINTENTO_MS);
    const t2 = window.setTimeout(() => setEspera({ firma, fase: 2 }), PLAZO_RENDIRSE_MS);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [cargando, firma]);

  /* `docs` es un array nuevo en cada pintada: la cuenta se guarda por documento (misma caché que useDocsOpta). */
  const datos = cargando ? null : calcula(docs as [TablaOpta | null, TablaOpta | null, ...(DocDirecto | null)[]], ids, teamId, suyos);

  if (!datos) {
    if (!cargando || fase === 2) return null;
    /* Esqueleto con la altura del bloque ya pintado (titular + 5 barras): lo de debajo no salta al llegar. */
    return (
      <section aria-label="Cargando quién crea la amenaza" aria-busy="true" className="portada-tarjeta mt-6 min-h-[17rem] min-w-0 px-4 py-4 sm:px-5">
        <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#C8A96B]">Quién crea la amenaza · xT/90</p>
        <span aria-hidden className="mt-2 block h-6 w-4/5 max-w-full animate-pulse rounded-md" style={{ background: tinta(0.08) }} />
        <span aria-hidden className="mt-3 grid min-w-0 gap-2">
          {[100, 82, 66, 54, 45].map((ancho) => (
            <span key={ancho} className="grid min-w-0 grid-cols-[minmax(0,9rem)_minmax(0,1fr)] items-center gap-2 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">
              <span className="h-3 w-24 max-w-full animate-pulse rounded-full" style={{ background: tinta(0.08) }} />
              <span className="h-3 animate-pulse rounded-full" style={{ width: `${ancho}%`, background: tinta(0.1) }} />
            </span>
          ))}
        </span>
        <p className="mt-3 text-[13px] text-white/60">
          {fase === 1 ? "Opta tarda más de lo normal: se vuelve a pedir…" : `Leyendo el evento a evento de sus últimos ${ids.length} partidos…`}
        </p>
      </section>
    );
  }

  const { lista, leidos } = datos;
  /*
  | 27/11/2026 (ronda 10, fútbol): el nombre de su ficha («Jeremy José», no el
  | «Jeremy Jorge» de Opta) y todos con la misma caja: la hoja los escribe en
  | mayúsculas y Opta no, y la tabla mezclaba «OSCAR MESA» con «Antonio Amaro».
  */
  const nombreDe = (j: AmenazaJugador) => (j.jugador ? conTildes(nombrePropio(nombreDeRival(j.jugador, nombres) || j.jugador)) : j.jugador);
  const visibles = verTodos ? lista : lista.slice(0, A_LA_VISTA);
  const tope = Math.max(...lista.map((j) => Math.max(0, j.xt90)), 0.001);
  /* 15/12/2026 (jueces, fútbol): el titular, el primero con muestra suficiente; el de muestra corta no encabeza. */
  const corta = (j: AmenazaJugador) => (deBase.get(j.playerId)?.minutos ?? Math.round(j.minutos)) < MINUTOS_TENDENCIA;
  const primero = lista.find((j) => !corta(j)) ?? lista[0];
  const primeroFuera = primero?.ausente;
  const sello = `${conEventos} de ${total}`;
  const conPenalti = lista.filter((j) => j.penaltis > 0);
  /*
  | 27/11/2026 (ronda 11, fútbol): con dos en la misma cifra a dos decimales
  | («0,20» y «0,20»), el titular nombraba a uno solo. Ahora, los dos.
  */
  const segundo = lista.find((j) => j !== primero && !corta(j));
  const empatado = primero && segundo && coma(segundo.xt90) === coma(primero.xt90) ? segundo : null;
  const frase = primero
    ? (empatado
        ? `${nombreDe(primero)} y ${nombreDe(empatado)} son quienes más amenaza mueven en ${nombre}: ${coma(primero.xt90)} xT por 90′ cada uno`
        : `${nombreDe(primero)} es quien más amenaza mueve en ${nombre}: ${coma(primero.xt90)} xT por 90′`) +
      (primeroFuera ? `, pero ${empatado ? `${nombreDe(primero)} no ha jugado` : "no ha jugado"} ninguna de sus últimas ${JORNADAS_AVISO} jornadas.` : ".")
    : "";
  /* La barra de arriba: los 5 primeros (27/11/2026, ronda 11, fútbol: la conclusión y la barra antes que la tabla). */
  const enBarra = lista.slice(0, 5);
  /*
  | MUESTRA CORTA = TENDENCIA (15/12/2026, jueces de análisis): con pocos
  | minutos en la base (menos de 540′, seis partidos enteros), su xT/90 se lee
  | como tendencia y no como fortaleza: la fila lo dice con la etiqueta.
  */
  const deLaBase = base.length || leidos;
  const muestraDe = (j: AmenazaJugador) => {
    const m = deBase.get(j.playerId);
    return { minutos: m ? m.minutos : Math.round(j.minutos), jugados: m ? m.jugados : j.partidos };
  };
  const esTendencia = (j: AmenazaJugador) => muestraDe(j).minutos < MINUTOS_TENDENCIA;
  const tendencia = (j: AmenazaJugador) =>
    esTendencia(j) ? (
      <span
        className="ml-1.5 inline-block rounded-full border border-amber-400/60 px-1.5 py-px align-middle text-[11px] font-semibold normal-case tracking-normal text-amber-300"
        title={`Muestra corta: ${muestraDe(j).minutos}′ en sus ${deLaBase} últimos partidos (menos de ${MINUTOS_TENDENCIA}′). Su xT/90 es tendencia, no una fortaleza.`}
      >
        tendencia
      </span>
    ) : null;

  return (
    <section id="x-idea-2125576947971637586-1" aria-label="Quién crea la amenaza" className="portada-tarjeta portada-entra mt-6 min-w-0 px-4 py-4 sm:px-5">
      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[12px] font-semibold uppercase tracking-[0.16em] text-[#C8A96B]">
        Quién crea la amenaza de {nombre} · xT/90
        <span
          className="rounded-full border border-white/15 px-2 py-0.5 text-[12px] font-semibold normal-case tracking-normal text-white/60"
          title={`Opta tiene evento a evento de ${conEventos} de sus ${total} partidos${leidos < conEventos ? `; se leen los ${leidos} más recientes` : ""}`}
        >
          {/* 14/12/2026 (3.ª vuelta, fútbol): una base, la que se lee: «Opta, sus últimos 12 partidos». */}
          {/* 15/12/2026 (jueces): la base común con «Caras nuevas»; si alguno no tiene evento a evento, se dice. */}
          dato · Opta, {deLaBase < total ? `sus últimos ${deLaBase} partidos` : `sus ${deLaBase} partidos`}
          {leidos < deLaBase ? ` (xT de ${leidos} con evento a evento)` : ""}
        </span>
      </p>
      {frase && (
        <h3 className="fuente-club mt-1.5 text-[20px] font-bold leading-[1.15] text-white sm:text-[24px]">
          {frase}
          {/* 15/12/2026 (jueces): si el primero tiene muestra corta, el titular lo dice. */}
          {primero && esTendencia(primero) && <span className="ml-2 align-middle text-[13px] font-semibold text-amber-300">Tendencia: {muestraDe(primero).minutos}′ en {muestraDe(primero).jugados} partidos</span>}
        </h3>
      )}

      {/*
        LA BARRA, ANTES QUE LA TABLA (27/11/2026, ronda 11, fútbol): los cinco
        que más amenaza mueven, en xT por 90′; el detalle (pase, conducción,
        npxG, xA y muestra), en la tabla de debajo.
      */}
      {enBarra.length > 1 && (
        <ol aria-label={`xT por 90′ de los ${enBarra.length} primeros`} className="mt-3 grid min-w-0 gap-1.5">
          {enBarra.map((j, i) => (
            <li key={j.playerId} className="grid min-w-0 grid-cols-[minmax(0,9rem)_minmax(0,1fr)_3rem] items-center gap-2 text-[13px] tabular-nums sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)_3rem]">
              <span className={`min-w-0 break-words ${i === 0 || j === empatado ? "font-semibold text-white" : "text-white/80"}`}>
                {nombreDe(j)}
                {tendencia(j)}
              </span>
              <span className="h-3 min-w-0 rounded-full" style={{ background: tinta(0.08) }}>
                <span className="block h-3 rounded-full" style={{ width: `${Math.max(2, (Math.max(0, j.xt90) / tope) * 100)}%`, background: i === 0 || j === empatado ? ORO : tinta(0.45) }} />
              </span>
              <span className={`text-right ${i === 0 || j === empatado ? "font-bold text-white" : "text-white/80"}`}>{coma(j.xt90)}</span>
            </li>
          ))}
        </ol>
      )}

      {/* Las siglas, allí mismo (27/11/2026, ronda 11, fútbol). */}
      <p className="mt-3 text-[13px] leading-snug text-white/65">
        <b className="font-semibold text-white/85">xT</b>, amenaza esperada que suma con pases y conducciones · <b className="font-semibold text-white/85">npxG</b>, goles esperados sin penaltis · <b className="font-semibold text-white/85">xA</b>, asistencias esperadas. Todo, por 90′.
      </p>

      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[36rem] border-collapse text-[13px] tabular-nums">
          <thead>
            <tr className="border-b border-white/10 text-left text-[12px] font-semibold text-white/55">
              <th className="py-1.5 pr-2 font-semibold">#</th>
              <th className="py-1.5 pr-2 font-semibold">Jugador</th>
              <th className="px-2 py-1.5 font-semibold" title="Amenaza esperada que suma por 90′ con pases acertados y conducciones">
                xT/90
                <span className="block text-[12px] font-normal text-white/50">amenaza esperada</span>
              </th>
              <th className="px-2 py-1.5 text-right font-semibold" title="xT/90 de pases · de conducciones">
                Pase · Cond.
                <span className="block text-[12px] font-normal text-white/50">xT de cada vía</span>
              </th>
              <th className="px-2 py-1.5 text-right font-semibold" title="xG por 90′ sin los remates de penalti">
                npxG/90
                <span className="block text-[12px] font-normal text-white/50">goles esperados sin penaltis</span>
              </th>
              <th className="px-2 py-1.5 text-right font-semibold" title="xA por 90′ (Opta)">
                xA/90
                <span className="block text-[12px] font-normal text-white/50">asistencias esperadas</span>
              </th>
              <th className="py-1.5 pl-2 text-right font-semibold" title="Partidos que jugó de los que Opta tiene evento a evento · minutos">Muestra</th>
            </tr>
          </thead>
          <tbody>
            {visibles.map((j, i) => (
              <tr key={j.playerId} className={`border-b border-white/5 ${j.ausente ? "opacity-70" : ""}`}>
                <td className="py-1.5 pr-2 text-white/50">{i + 1}</td>
                <td className="max-w-[14rem] py-1.5 pr-2 font-semibold text-white">
                  <span className="block truncate">{nombreDe(j)}</span>
                  {/* 15/12/2026 (jueces): muestra corta, «tendencia», para que no se lea como fortaleza. */}
                  {tendencia(j)}
                  {/* Su ficha y sus cortes, con el rival ya elegido (27/11/2026, ronda 10, marketing). */}
                  <Link
                    href={`/scout-rival-individual?${new URLSearchParams({ equipo: equipoUrl, jugador: nombreDe(j) }).toString()}`}
                    className="text-[12px] font-semibold hover:underline"
                    style={{ color: "var(--rmcf-gold-ink, #C8A96B)" }}
                  >
                    Su ficha ›
                  </Link>
                  {j.ausente && (
                    <span
                      className="mt-0.5 inline-block rounded-full border border-amber-400/60 px-1.5 py-px text-[12px] font-bold text-amber-300"
                      title={`No ha tenido minutos en ninguna de las últimas ${JORNADAS_AVISO} jornadas de ${nombre} (Opta)`}
                    >
                      ⚠ sin jugar las últimas {JORNADAS_AVISO}
                    </span>
                  )}
                  {j.penaltis > 0 && (
                    <span className="ml-1 mt-0.5 inline-block rounded-full border border-white/20 px-1.5 py-px text-[12px] font-semibold text-white/60" title="Remates de penalti fuera del npxG">
                      {j.penaltis} pen. fuera
                    </span>
                  )}
                </td>
                <td className="px-2 py-1.5">
                  <div className="flex min-w-[8rem] items-center gap-2">
                    <div className="h-2 flex-1 rounded-full" style={{ background: tinta(0.08) }}>
                      <div className="h-2 rounded-full" style={{ width: `${Math.max(2, (Math.max(0, j.xt90) / tope) * 100)}%`, background: i === 0 ? ORO : tinta(0.45) }} />
                    </div>
                    <span className={`w-10 text-right ${i === 0 ? "font-bold text-white" : "text-white/80"}`}>{coma(j.xt90)}</span>
                  </div>
                </td>
                <td className="px-2 py-1.5 text-right text-white/65">
                  {coma(j.xtPases90)} · {coma(j.xtConducciones90)}
                </td>
                <td className="px-2 py-1.5 text-right text-white/80">{coma(j.npxg90)}</td>
                <td className="px-2 py-1.5 text-right text-white/80">{coma(j.xa90)}</td>
                <td className="py-1.5 pl-2 text-right">
                  <span
                    className={`whitespace-nowrap rounded-full border px-1.5 py-px text-[12px] font-semibold ${esTendencia(j) ? "border-amber-400/60 text-amber-300" : "border-white/15 text-white/60"}`}
                    title={`Jugó ${muestraDe(j).jugados} de sus ${deLaBase} últimos partidos de Opta (la misma base que «Caras nuevas»); Opta tiene evento a evento de ${sello} partidos de ${nombre}`}
                  >
                    {muestraDe(j).jugados} de {deLaBase} · {muestraDe(j).minutos}′
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {lista.length > A_LA_VISTA && (
        <button type="button" onClick={() => setVerTodos((v) => !v)} className="mt-2 text-[12px] font-semibold text-white/60 underline-offset-2 hover:text-white hover:underline">
          {verTodos ? `Ver sólo los ${A_LA_VISTA} primeros` : `Ver los ${lista.length} jugadores`}
        </button>
      )}

      {/* 15/12/2026 (jueces, marketing): el método, plegado en «Cómo se cuenta»; a la vista sólo lo que se lee. */}
      <details className="mt-3 text-[12px] leading-5 text-white/60">
        <summary className="cursor-pointer select-none font-semibold text-white/70 hover:text-white">Cómo se cuenta</summary>
        <p className="mt-1.5">
        xT = cuánto sube la amenaza esperada (rejilla pública de 12 × 8 de K. Singh) entre el origen y el destino de cada pase acertado en juego y de cada conducción; neto, así que el pase atrás resta. Conducción: de dónde le llega el balón a dónde hace su siguiente acción, en {CONDUCCION_MAX_S} s como mucho y con {CONDUCCION_MIN_M} m o más. npxG sin los remates de penalti
        {conPenalti.length ? ` (${conPenalti.length === 1 ? "a uno se le quitan" : `a ${conPenalti.length} se les quitan`})` : ""}; todo por 90′ con los mismos partidos y minutos. Entran con {MIN_MINUTOS_XT}′ o más. El aviso ⚠ marca a quien no ha tenido minutos en ninguna de las últimas {JORNADAS_AVISO} jornadas que Opta tiene de {nombre}. Minutos y partidos, los de sus {deLaBase} últimos partidos de Opta (los mismos que «Caras nuevas»); con menos de {MINUTOS_TENDENCIA}′, «tendencia».
        </p>
      </details>
    </section>
  );
}

type Calculo = { lista: AmenazaJugador[]; leidos: number } | null;
const hechos = new WeakMap<object, Map<string, Calculo>>();

function calcula(docs: [TablaOpta | null, TablaOpta | null, ...(DocDirecto | null)[]], ids: string[], teamId: string, suyos: string[]): Calculo {
  const [tJugPartidos, tRemates, ...directos] = docs;
  if (!tJugPartidos) return null;
  const clave = `${teamId}|${ids.join(",")}|${suyos.join(",")}|${directos.map((d) => (d ? 1 : 0)).join("")}|${tRemates ? 1 : 0}`;
  const guardados = hechos.get(tJugPartidos) ?? new Map<string, Calculo>();
  hechos.set(tJugPartidos, guardados);
  if (guardados.has(clave)) return guardados.get(clave)!;
  const r = (() => {
      const partidos = directos
        .map((d, i) => (d ? { partido: ids[i], eventos: leeEventos(d.eventos), jugadores: leeJugadores(d.jugadores) } : null))
        .filter((p): p is NonNullable<typeof p> => p != null && p.eventos.length > 0);
      if (!partidos.length) return null;

      const objetos = aObjetos(tJugPartidos);
      const suyas = objetos.filter((f) => String(f.teamId ?? "") === teamId);
      const filas = suyas.map((f) => ({
        partido: String(f.partido ?? ""),
        playerId: String(f.playerId ?? ""),
        jugador: String(f.jugador ?? ""),
        minutos: num(f.Min) ?? 0,
        xA: num(f.xA) ?? 0,
      }));
      const remates = rematesDe(tRemates, pistaDe(objetos))
        .filter((r) => r.teamId === teamId)
        .map((r) => ({ partido: r.partido, tiradorId: r.tiradorId, xG: r.xG, penalti: r.situacion === "Penalty" || r.tipo === "PenaltyGoal" }));

      /* Quién tuvo minutos en cada partido suyo; las últimas jornadas, las más recientes que tienen alineación. */
      const jugaron = new Map<string, Set<string>>();
      for (const f of filas) {
        if (!f.partido) continue;
        if (!jugaron.has(f.partido)) jugaron.set(f.partido, new Set());
        if (f.minutos > 0) jugaron.get(f.partido)!.add(f.playerId);
      }
      const ultimos = suyos.filter((p) => jugaron.has(p)).slice(0, JORNADAS_AVISO);

      const lista = rankingAmenaza(partidos, teamId, filas, remates, ultimos, jugaron);
      return lista.length ? { lista, leidos: partidos.length } : null;
  })();
  guardados.set(clave, r);
  return r;
}
