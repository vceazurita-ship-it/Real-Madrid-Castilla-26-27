"use client";

/**
 * SU PORTERO CON EL BALÓN: LARGO, CORTO O SALIDA RÁPIDA TRAS PARAR
 * (Scout colectivo, 12/12/2026, idea de X). Un campo con dónde acaba cada
 * envío del portero rival (saque de puerta, tras blocar o en juego) y, al
 * lado, una tabla en el mismo formato para él, la media de su grupo y el
 * Castilla: % en largo (más de 40 m), % que acaba en su campo, quién gana la
 * siguiente acción tras el envío largo y, tras blocar, cuántas salen en 6 s o
 * menos.
 *
 * Datos: `opta:equipos`, `opta:directo:archivo` y `opta:directo:<partido>`
 * (eventos y jugadores) de los últimos 8 partidos de cada equipo de su liga y
 * del Castilla, por `useDocsOpta` (los mismos documentos que «Balón a la
 * espalda», así que van en la misma caché). Las cuentas, en
 * `lib/rivals/portero-balon.ts`.
 */

import { useEffect, useMemo, useRef, useState } from "react";

import { COMPARADO, MEJOR, ORO, PEOR, tinta } from "@/components/data/graficas";
import { EtiquetaEquipo } from "@/components/data/visual/EtiquetaEquipo";
import { useAsoma } from "@/hooks/useAsoma";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { anclaPedida } from "@/lib/ancla-pedida";
import { aObjetos, CASTILLA_OPTA, DOCS_OPTA, type TablaOpta } from "@/lib/opta";
import { NOMBRE_CASTILLA } from "@/lib/opta-analisis";
import { terminado } from "@/lib/opta-archivo";
import { casaEquipo } from "@/lib/opta-eventos";
import { leeEventos, leeJugadores } from "@/lib/opta-directo-mapas";
import { gira, segunVista, type Vista } from "@/lib/rivals/lo-que-le-hacen";
import { VistaHaceRecibe } from "@/components/rivals/VistaHaceRecibe";
import {
  enviosDelPortero,
  LARGO_M,
  lecturaSaque,
  MAX_PARTIDOS,
  mediaGrupo,
  MIN_ENVIOS,
  RAPIDA_S,
  resumePortero,
  SIGUIENTE_S,
  TIPOS_ENVIO,
  type Cifras,
  type Envio,
  type MediaTipo,
  type PartidoPortero,
  type ResumenPortero,
  type TipoEnvio,
} from "@/lib/rivals/portero-balon";

const ID = "x-idea-2129653704437661892-1";
const TITULO = "Su portero con el balón · ¿largo, corto o rápido tras parar?";

type PartidoArchivo = { partido?: string; fecha?: string; equipos?: string[] };
type Archivo = { partidos?: PartidoArchivo[] };
type DocDirecto = { eventos?: TablaOpta; jugadores?: TablaOpta };

const pct = (v: number | null | undefined) => (v == null ? "—" : `${Math.round(v * 100)} %`);
const dec = (v: number, n = 1) => v.toFixed(n).replace(".", ",");

const COLOR: Record<TipoEnvio, string> = { puerta: ORO, blocaje: COMPARADO, juego: tinta(0.45) };
const NOMBRE: Record<TipoEnvio, string> = { puerta: "Saque de puerta", blocaje: "Tras blocar", juego: "En juego" };

export function PorteroConBalon({ equipo }: { equipo: string }) {
  const { caja, abierto } = useAsoma<HTMLDivElement>(2000);
  return <div ref={caja} className="min-w-0">{abierto && equipo && <Indice equipo={equipo} />}</div>;
}

/** Cuando no hay nada que pintar: sólo si se llega desde el enlace de la idea. */
function SinDato({ motivo }: { motivo: string }) {
  if (!anclaPedida(ID)) return null;
  return (
    <section id={ID} aria-label="Su portero con el balón" className="portada-tarjeta mt-8 min-w-0 px-4 py-4 sm:px-5">
      <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#C8A96B]">{TITULO}</p>
      <p className="mt-1 text-sm text-white/60">{motivo}</p>
    </section>
  );
}

/** Su liga y el Castilla, y qué partidos hay que leer de cada uno (como «Balón a la espalda»). */
function Indice({ equipo }: { equipo: string }) {
  const { docs, cargando } = useDocsOpta<[TablaOpta, Archivo]>(DOCS_OPTA.equipos, "opta:directo:archivo");
  const [tEquipos, archivo] = docs;

  const plan = useMemo(() => {
    if (!tEquipos || !Array.isArray(archivo?.partidos)) return null;
    const equipos = aObjetos(tEquipos).map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") }));
    const rivalId = casaEquipo(equipo, equipos);
    if (!rivalId || rivalId === CASTILLA_OPTA) return null;
    const nombreRival = equipos.find((e) => e.teamId === rivalId)?.equipo || "";
    const nombreCastilla = equipos.find((e) => e.teamId === CASTILLA_OPTA)?.equipo || "";
    const partidos = archivo.partidos.filter((p) => p?.partido && (p.equipos ?? []).length >= 2 && terminado(p));

    const liga = new Set([nombreRival]);
    for (let vuelta = 0; vuelta < 3; vuelta++) {
      for (const p of partidos) {
        const [a, b] = p.equipos ?? [];
        if (liga.has(a) || liga.has(b)) {
          liga.add(a);
          liga.add(b);
        }
      }
    }
    if (nombreCastilla) liga.add(nombreCastilla);
    const idDe = new Map(equipos.map((e) => [e.equipo, e.teamId]));
    const ids = new Set<string>();
    const miembros: string[] = [];
    const suyos = new Map<string, string[]>();
    for (const nombre of liga) {
      const teamId = idDe.get(nombre);
      if (!teamId) continue;
      miembros.push(teamId);
      const ultimos = partidos
        .filter((p) => (p.equipos ?? []).includes(nombre))
        .sort((a, b) => String(b.fecha ?? "").localeCompare(String(a.fecha ?? "")))
        .slice(0, MAX_PARTIDOS)
        .map((p) => String(p.partido));
      suyos.set(teamId, ultimos);
      ultimos.forEach((id) => ids.add(id));
    }
    if (miembros.length < 4 || !ids.size) return null;
    return { rivalId, nombreRival, miembros, suyos, ids: [...ids] };
  }, [tEquipos, archivo, equipo]);

  if (!plan) return cargando ? null : <SinDato motivo={`Sin evento a evento de Opta de ${equipo} y su liga: no se pueden leer los envíos de su portero.`} />;
  return <Bloque {...plan} />;
}

type Datos = {
  rival: ResumenPortero;
  castilla: ResumenPortero | null;
  grupo: Record<TipoEnvio, MediaTipo | null>;
  envios: Envio[];
};

function Bloque({
  rivalId,
  nombreRival,
  miembros,
  suyos,
  ids,
}: {
  rivalId: string;
  nombreRival: string;
  miembros: string[];
  suyos: Map<string, string[]>;
  ids: string[];
}) {
  const { docs, cargando } = useDocsOpta<DocDirecto[]>(...ids.map(DOCS_OPTA.directo));
  /* «Lo que le hacen» (27/12/2026): los porteros de sus contrarios en esos partidos (lib/rivals/lo-que-le-hacen.ts). */
  const [vista, setVista] = useState<Vista>("hace");
  const recibe = vista === "recibe";

  const datos = useMemo<Datos | null>(() => {
    const porId = new Map<string, PartidoPortero>();
    docs.forEach((d, i) => {
      const eventos = d ? leeEventos(d.eventos) : [];
      if (eventos.length) porId.set(ids[i], segunVista({ partido: ids[i], eventos, jugadores: leeJugadores(d?.jugadores) }, vista));
    });
    if (!porId.size) return null;
    const de = (teamId: string) => (suyos.get(teamId) ?? []).map((id) => porId.get(id)).filter((p): p is PartidoPortero => p != null);

    let rival: ResumenPortero | null = null;
    let castilla: ResumenPortero | null = null;
    let envios: Envio[] = [];
    const otros: ResumenPortero[] = [];
    for (const teamId of miembros) {
      const r = enviosDelPortero(de(teamId), teamId);
      const res = resumePortero(r.envios, r.partidos);
      if (teamId === rivalId) {
        rival = res;
        envios = r.envios;
      } else if (teamId === CASTILLA_OPTA) castilla = res;
      else if (res) otros.push(res);
    }
    if (!rival) return null;
    return { rival, castilla, grupo: mediaGrupo(otros), envios };
  }, [docs, ids, miembros, suyos, rivalId, vista]);

  const [solo, setSolo] = useState<TipoEnvio | null>(null);

  /* Desde el enlace de la idea: cuando el bloque ya tiene su altura, se baja a él. */
  const yaLlegue = useRef(false);
  useEffect(() => {
    if (!datos || yaLlegue.current || !anclaPedida(ID)) return;
    yaLlegue.current = true;
    requestAnimationFrame(() => document.getElementById(ID)?.scrollIntoView({ block: "start" }));
  }, [datos]);

  if (!datos) {
    if (!cargando) return <SinDato motivo={`No hay envíos de su portero en el evento a evento de Opta de los últimos partidos de ${nombreRival}.`} />;
    return (
      <section id={ID} aria-label="Su portero con el balón" className="portada-tarjeta mt-8 min-w-0 px-4 py-4 sm:px-5">
        <p className="text-[12px] font-semibold uppercase tracking-[0.16em] text-[#C8A96B]">{TITULO}</p>
        <p className="mt-1 text-sm text-white/60">Leyendo el evento a evento de {ids.length} partidos de la liga…</p>
      </section>
    );
  }

  const { rival, castilla, grupo, envios } = datos;
  const puerta = rival.porTipo.puerta;
  const bloc = rival.porTipo.blocaje;
  const lectura = puerta && puerta.n >= MIN_ENVIOS ? lecturaSaque(puerta) : null;
  const titular = recibe
    ? lectura === "largo"
      ? "Contra él, los porteros sacan en largo"
      : lectura === "corto"
        ? "Contra él, los porteros se atreven a sacar en corto"
        : lectura === "mezcla"
          ? "Contra él, los porteros mezclan largo y corto"
          : "Los porteros rivales contra él"
    : lectura === "largo"
      ? "Saca en largo: a ganar la segunda jugada"
      : lectura === "corto"
        ? "Saca en corto: hay que presionar su salida"
        : lectura === "mezcla"
          ? "Mezcla largo y corto en el saque de puerta"
          : "Su portero con el balón";

  const frases: string[] = [];
  if (recibe && puerta) {
    frases.push(
      `En sus últimos ${rival.partidos} partidos, los porteros rivales sacaron ${puerta.n} de puerta (${dec(puerta.porPartido)} por partido): el ${pct(puerta.largo)} pasa de ${LARGO_M} m` +
        (grupo.puerta ? ` (grupo ${pct(grupo.puerta.largo)})` : "") +
        ` y el ${pct(puerta.propio)} se queda en su propio campo.` +
        (puerta.gana != null && puerta.decididos >= 5 ? ` Tras el saque largo, la siguiente la gana el que saca el ${pct(puerta.gana)}${grupo.puerta?.gana != null ? ` (grupo ${pct(grupo.puerta.gana)})` : ""}.` : ""),
    );
  } else if (puerta) {
    frases.push(
      `En sus últimos ${rival.partidos} partidos, ${puerta.n} saques de puerta (${dec(puerta.porPartido)} por partido): el ${pct(puerta.largo)} pasa de ${LARGO_M} m` +
        (grupo.puerta ? ` (grupo ${pct(grupo.puerta.largo)})` : "") +
        ` y el ${pct(puerta.propio)} se queda en su campo.` +
        (puerta.gana != null && puerta.decididos >= 5 ? ` Tras el saque largo, la siguiente acción la gana su equipo el ${pct(puerta.gana)}${grupo.puerta?.gana != null ? ` (grupo ${pct(grupo.puerta.gana)})` : ""}.` : ""),
    );
  }
  if (recibe && bloc) {
    frases.push(
      `Tras blocar, los porteros rivales la juegan ${bloc.n} veces y ${Math.round(bloc.rapida * bloc.n)} salen en ${RAPIDA_S} s o menos (${pct(bloc.rapida)}${grupo.blocaje ? `; grupo ${pct(grupo.blocaje.rapida)}` : ""}).`,
    );
  } else if (bloc) {
    frases.push(
      `Tras blocar la juega ${bloc.n} veces y ${Math.round(bloc.rapida * bloc.n)} salen en ${RAPIDA_S} s o menos (${pct(bloc.rapida)}${grupo.blocaje ? `; grupo ${pct(grupo.blocaje.rapida)}` : ""}).`,
    );
  }
  const rapidoAviso = bloc && bloc.n >= 5 && grupo.blocaje && bloc.rapida >= grupo.blocaje.rapida * 1.2 && bloc.rapida >= 0.3;
  const consejo = recibe
    ? rapidoAviso
      ? "Contra él se sale rápido tras parar: tras cada parada de nuestro portero, salir ya."
      : lectura === "corto"
        ? "Le sacan en corto sin que lo impida: nuestra salida en corto tiene sitio."
        : lectura === "largo"
          ? "Sus rivales la rifan en largo: si nos aprieta la salida, saque largo y gente en la segunda jugada."
          : ""
    : rapidoAviso
    ? "Sale rápido tras parar: tras cada remate nuestro, a recolocarse ya y vigilar la espalda."
    : lectura === "largo"
      ? "Colocarse para el primer balón y cerrar la segunda jugada."
      : lectura === "corto"
        ? "Su saque corto se puede presionar: saltar a sus centrales y al que recibe."
        : "";

  return (
    <section id={ID} aria-label="Su portero con el balón" className="portada-tarjeta portada-entra mt-8 min-w-0 px-4 py-4 sm:px-5">
      <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[12px] font-semibold uppercase tracking-[0.16em] text-[#C8A96B]">
        {TITULO}
        <span className="rounded-full border border-white/15 px-2 py-0.5 text-[11px] font-semibold normal-case tracking-normal text-white/60">
          dato · Opta, sus últimos {rival.partidos} partidos{recibe ? " · lo que le hacen sus rivales" : ""}
        </span>
        {(puerta?.n ?? 0) < 25 && (
          <span className="rounded-full border border-amber-400/40 px-2 py-0.5 text-[11px] font-semibold normal-case tracking-normal text-amber-300">tendencia</span>
        )}
      </p>
      <VistaHaceRecibe valor={vista} onCambia={setVista} />
      <h3 className="fuente-club mt-1.5 text-[26px] font-bold uppercase leading-[1.05] text-white sm:text-[32px]">{titular}</h3>
      {frases.map((f) => (
        <p key={f} className="mt-1 text-sm leading-6 text-white/70">{f}</p>
      ))}
      {consejo && <p className="mt-1 text-sm font-semibold leading-6 text-white/85">{consejo}</p>}

      <div className="mt-3 grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <figure className="portada-celda m-0 min-w-0 p-3">
          <Campo envios={envios} solo={solo} nombreRival={nombreRival} vista={vista} />
          <figcaption className="mt-2 flex flex-wrap gap-1.5">
            {TIPOS_ENVIO.filter((t) => rival.porTipo[t]).map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={solo === t}
                onClick={() => setSolo((s) => (s === t ? null : t))}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-semibold transition ${
                  solo === t ? "border-white/40 bg-white/10 text-white" : "border-white/10 text-white/70 hover:border-white/25"
                }`}
              >
                <svg width="10" height="10" aria-hidden className="shrink-0">
                  <circle cx="5" cy="5" r="4" style={{ fill: COLOR[t] }} />
                </svg>
                {NOMBRE[t]} <span className="tabular-nums text-white/50">{rival.porTipo[t]!.n}</span>
              </button>
            ))}
          </figcaption>
        </figure>

        <Tabla nombreRival={nombreRival} rival={rival} castilla={castilla} grupo={grupo} recibe={recibe} />
      </div>

      <p className="mt-2 text-[11px] leading-5 text-white/55">
        Envíos de su portero (puesto de Opta, o quien saca de puerta), sin saques de banda. Saque de puerta, el que Opta marca así; tras blocar, el pase suyo cuyo toque anterior,
        en los 30 s de antes y sin que lo toque un compañero, fue blocar, recoger o parar; rápida, si sale en {RAPIDA_S} s o menos; en juego, el resto. Cada punto, dónde acaba el
        envío (relleno, llega; hueco, no llega; con aro, salida rápida). Largo, más de {LARGO_M} m. «Gana la siguiente», del envío largo: el primero que se queda el balón en los{" "}
        {SIGUIENTE_S} s siguientes (duelo aéreo, falta, fuera, pase, recuperación, despeje o intercepción); sobre los que se deciden. Grupo: la media de los equipos de su liga
        (sin él ni el Castilla) con {MIN_ENVIOS} envíos o más de ese tipo. Pinchar un tipo deja sólo esos puntos. «Lo que le hacen»: los envíos de los porteros de sus
        contrarios en esos partidos, con el campo girado para que su portería siga a la izquierda (el portero contrario saca desde la derecha); en el grupo y en el Castilla, lo
        mismo: lo que les hacen a ellos.
      </p>
    </section>
  );
}

function Tabla({
  nombreRival,
  rival,
  castilla,
  grupo,
  recibe = false,
}: {
  nombreRival: string;
  rival: ResumenPortero;
  castilla: ResumenPortero | null;
  grupo: Record<TipoEnvio, MediaTipo | null>;
  recibe?: boolean;
}) {
  type Fila = { rotulo: string; v: (c: Cifras) => number | null; g: (m: MediaTipo) => number | null; tipo: TipoEnvio };
  const filas: Fila[] = [
    { tipo: "puerta", rotulo: `En largo (+${LARGO_M} m)`, v: (c) => c.largo, g: (m) => m.largo },
    { tipo: "puerta", rotulo: recibe ? "Acaba en el campo del que saca" : "Acaba en su campo", v: (c) => c.propio, g: (m) => m.propio },
    { tipo: "puerta", rotulo: "Gana la siguiente tras el largo", v: (c) => c.gana, g: (m) => m.gana },
    { tipo: "blocaje", rotulo: `Sale en ${RAPIDA_S} s o menos`, v: (c) => c.rapida, g: (m) => m.rapida },
    { tipo: "blocaje", rotulo: `En largo (+${LARGO_M} m)`, v: (c) => c.largo, g: (m) => m.largo },
    { tipo: "blocaje", rotulo: "Gana la siguiente tras el largo", v: (c) => c.gana, g: (m) => m.gana },
  ];
  const grupos: TipoEnvio[] = ["puerta", "blocaje"];

  return (
    <div className="portada-celda min-w-0 overflow-x-auto px-3 py-2.5">
      <table className="w-full min-w-[18rem] border-collapse text-[12px]">
        <thead>
          <tr className="text-white/55">
            <th className="py-1 pr-2 text-left font-semibold" scope="col">
              <span className="sr-only">Cifra</span>
            </th>
            <th className="px-1 py-1 text-right font-semibold" scope="col">
              <EtiquetaEquipo nombre={nombreRival} corto lado={16} className="justify-end" />
            </th>
            <th className="px-1 py-1 text-right font-semibold" scope="col">Grupo</th>
            <th className="py-1 pl-1 text-right font-semibold" scope="col">
              <EtiquetaEquipo nombre={NOMBRE_CASTILLA} corto lado={16} className="justify-end" />
            </th>
          </tr>
        </thead>
        {grupos.map((t) => {
          const r = rival.porTipo[t];
          const c = castilla?.porTipo[t] ?? null;
          const m = grupo[t];
          return (
            <tbody key={t}>
              <tr>
                <th colSpan={4} scope="colgroup" className="pt-2 pb-0.5 text-left text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: COLOR[t] }}>
                  {NOMBRE[t]}
                  <span className="ml-1.5 font-normal normal-case tracking-normal text-white/50">
                    {r ? `${r.n} (${dec(r.porPartido)}/p.)` : "—"}
                    {m ? ` · grupo ${dec(m.porPartido)}/p.` : ""}
                    {c ? ` · Castilla ${dec(c.porPartido)}/p.` : ""}
                  </span>
                </th>
              </tr>
              {filas
                .filter((f) => f.tipo === t)
                .map((f) => {
                  const vr = r ? f.v(r) : null;
                  const vg = m ? f.g(m) : null;
                  const vc = c ? f.v(c) : null;
                  const dif = vr != null && vg != null ? vr - vg : 0;
                  return (
                    <tr key={f.rotulo} className="border-t border-white/10">
                      <th scope="row" className="py-1 pr-2 text-left font-normal text-white/70">{f.rotulo}</th>
                      <td className="px-1 py-1 text-right font-bold tabular-nums text-white">
                        {pct(vr)}
                        {Math.abs(dif) >= 0.08 && (
                          <span className="ml-1 text-[10px]" style={{ color: dif > 0 ? MEJOR : PEOR }} aria-label={dif > 0 ? "más que el grupo" : "menos que el grupo"}>
                            {dif > 0 ? "▲" : "▼"}
                          </span>
                        )}
                      </td>
                      <td className="px-1 py-1 text-right tabular-nums text-white/70">{pct(vg)}</td>
                      <td className="py-1 pl-1 text-right tabular-nums text-white/70">{pct(vc)}</td>
                    </tr>
                  );
                })}
            </tbody>
          );
        })}
      </table>
      <p className="mt-1.5 text-[11px] leading-4 text-white/50">
        {recibe ? "Cada columna, lo que hacen los porteros contrarios contra ese equipo. " : ""}▲/▼: 8 puntos o más por encima o por debajo del grupo.
      </p>
    </div>
  );
}

/*
| Campo entero en metros; su portería, a la izquierda (saca hacia la derecha).
| En «lo que le hacen», el campo se gira 180°: su portería sigue a la izquierda
| y el portero contrario saca desde la derecha hacia ella.
*/
const L = 105;
const A = 68;
const MG = 2;

function Campo({ envios, solo, nombreRival, vista }: { envios: Envio[]; solo: TipoEnvio | null; nombreRival: string; vista: Vista }) {
  const X = (x: number) => (gira(x, vista) / 100) * L;
  const Y = (y: number) => ((100 - gira(y, vista)) / 100) * A;
  const recibe = vista === "recibe";
  const xLargo = recibe ? L - 5.5 - LARGO_M : 5.5 + LARGO_M;
  const linea = { stroke: tinta(0.3), fill: "none", strokeWidth: 0.35 } as const;
  const orden = [...envios].sort((a, b) => TIPOS_ENVIO.indexOf(b.tipo) - TIPOS_ENVIO.indexOf(a.tipo));

  return (
    <svg
      viewBox={`${-MG} ${-MG} ${L + MG * 2} ${A + MG * 2}`}
      className="grafico-cabe block h-auto w-full"
      role="img"
      aria-label={recibe ? `Envíos de los porteros contrarios contra ${nombreRival}: ${envios.length} puntos donde acaba cada uno, por tipo` : `Envíos del portero de ${nombreRival}: ${envios.length} puntos donde acaba cada uno, por tipo`}
    >
      <rect x={0} y={0} width={L} height={A} style={{ fill: tinta(0.04) }} />
      <rect x={0} y={0} width={L / 2} height={A} style={{ fill: "rgb(200 169 107 / 0.07)" }} />
      <rect x={0} y={0} width={L} height={A} style={linea} />
      <line x1={L / 2} y1={0} x2={L / 2} y2={A} style={linea} />
      <circle cx={L / 2} cy={A / 2} r={9.15} style={linea} />
      <rect x={0} y={(A - 40.32) / 2} width={16.5} height={40.32} style={linea} />
      <rect x={L - 16.5} y={(A - 40.32) / 2} width={16.5} height={40.32} style={linea} />
      <rect x={0} y={(A - 18.32) / 2} width={5.5} height={18.32} style={linea} />
      <rect x={L - 5.5} y={(A - 18.32) / 2} width={5.5} height={18.32} style={linea} />
      {/* A 40 m de su línea de gol: lo que pasa de aquí, desde el área pequeña, ya es largo. */}
      <line x1={xLargo} y1={0} x2={xLargo} y2={A} style={{ ...linea, strokeDasharray: "1.2 1.2", stroke: tinta(0.22) }} />
      <text x={1.5} y={4.2} style={{ fill: tinta(0.5), fontSize: 2.6, fontWeight: 700 }}>SU PORTERÍA · SU CAMPO</text>
      {recibe ? (
        <text x={L - 1.5} y={4.2} textAnchor="end" style={{ fill: tinta(0.5), fontSize: 2.6, fontWeight: 700 }}>← SACA EL PORTERO CONTRARIO</text>
      ) : (
        <text x={L / 2 + 1.5} y={4.2} style={{ fill: tinta(0.5), fontSize: 2.6, fontWeight: 700 }}>NUESTRO CAMPO · SACA →</text>
      )}
      <text x={recibe ? xLargo - 0.8 : xLargo + 0.8} y={A - 1.6} textAnchor={recibe ? "end" : "start"} style={{ fill: tinta(0.45), fontSize: 2.3, fontWeight: 700 }}>~{LARGO_M} M DESDE EL ÁREA PEQUEÑA</text>

      {orden.map((e, i) => {
        const fuera = solo != null && e.tipo !== solo;
        return (
          <g key={i} style={{ opacity: fuera ? 0.07 : 0.9 }}>
            <circle cx={X(e.finX)} cy={Y(e.finY)} r={1.05} style={{ fill: e.ok ? COLOR[e.tipo] : "none", stroke: COLOR[e.tipo], strokeWidth: 0.4 }}>
              <title>
                {`Min. ${e.minuto} · ${NOMBRE[e.tipo]}${e.segundos != null ? ` (${Math.round(e.segundos)} s tras blocar)` : ""} · ${Math.round(e.metros)} m · ${e.ok ? "llega" : "no llega"}${
                  e.gana ? ` · siguiente: ${e.gana === "suyo" ? "la gana su equipo" : "la gana el rival"}` : ""
                }`}
              </title>
            </circle>
            {e.rapida && <circle cx={X(e.finX)} cy={Y(e.finY)} r={2} style={{ fill: "none", stroke: COLOR[e.tipo], strokeWidth: 0.3 }} />}
          </g>
        );
      })}
    </svg>
  );
}
