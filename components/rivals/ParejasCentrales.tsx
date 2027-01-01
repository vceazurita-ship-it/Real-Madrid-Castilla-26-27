"use client";

/**
 * SUS CENTRALES: QUÉ PAREJA PONE Y CUÁNTO LE LLEGAN CON CADA UNA (Ficha del
 * rival, bajo el once probable, 01/01/2027, idea de X). Una fila por pareja (o
 * trío): partidos y minutos juntos, cuántos de los últimos 5 empieza, y xG y
 * remates en contra por 90′ con ella en el campo. Marca la del once probable y
 * avisa del central habitual que ha perdido el sitio. Al tocar una fila, los
 * centrales con sus duelos (Wyscout) y el acceso a su ficha.
 *
 * Datos: evento a evento de Opta de sus 12 últimos partidos (los documentos
 * que ya leen «Quién crea la amenaza» y «Con quién delante», misma caché).
 * Cuentas en `lib/rivals/parejas-centrales.ts`.
 */

import { Fragment, useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";

import { Bloque, Delta, ESTADO, Pastilla } from "@/components/ui/kit";
import { useAsoma } from "@/hooks/useAsoma";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { anclaPedida } from "@/lib/ancla-pedida";
import { aObjetos, CASTILLA_OPTA, DOCS_OPTA, num, type TablaOpta } from "@/lib/opta";
import { leeEventos, leeJugadores } from "@/lib/opta-directo-mapas";
import { casaEquipo } from "@/lib/opta-eventos";
import { nombrePropio } from "@/lib/rivals/dano";
import { puestosDeTemporada } from "@/lib/rivals/papeles-opta";
import {
  ANTES_MIN,
  claveDeGrupo,
  MINUTOS_FILA,
  MINUTOS_LECTURA,
  PARTE_HABITUAL,
  parejasDeCentrales,
  por90De,
  RECIENTES,
  SIN_SITIO,
  type GrupoCentrales,
  type PartidoCentrales,
} from "@/lib/rivals/parejas-centrales";
import { asignaPerfiles, type PerfilWyscout } from "@/lib/rivals/perfil-wyscout";
import { conTildes } from "@/lib/rivals/tildes";
import { ULTIMOS_PARTIDOS_OPTA } from "@/lib/rivals/ultimos-partidos-opta";

export const ID_PAREJAS_CENTRALES = "x-idea-2138356656404615385-1";
const TITULO = "Sus centrales";

type FichaHoja = { JUGADOR?: unknown; "NOMBRE DEPORTIVO"?: unknown };
type Archivo = { partidos?: { partido?: string; fecha?: string; equipos?: string[] }[] };
type DocDirecto = { fecha?: string; eventos?: TablaOpta; jugadores?: TablaOpta; marcas?: TablaOpta };

type Props<T extends FichaHoja> = {
  equipo: string;
  plantilla: T[];
  claveDe: (ficha: T) => string;
  /** Claves de ficha de los centrales de su once probable. */
  probables: string[];
  /** Su perfil de Wyscout, por clave de ficha: de ahí salen los duelos. */
  perfilDe: (clave: string) => PerfilWyscout | undefined;
  /** «Lesionado», «sancionado»… si la hoja lo dice. */
  bajaDe: (ficha: T) => string | null;
  abrir: (ficha: T) => void;
};

const coma = (v: number, d = 1) => v.toFixed(d).replace(".", ",");
const min = (m: number) => `${Math.round(m).toLocaleString("es-ES")}′`;
const lista = (n: string[]) => (n.length < 2 ? (n[0] ?? "") : `${n.slice(0, -1).join(", ")} y ${n[n.length - 1]}`);

export function ParejasCentrales<T extends FichaHoja>(props: Props<T>) {
  const { caja, abierto } = useAsoma<HTMLDivElement>(2000);
  return (
    <div ref={caja} className="min-w-0">
      {abierto && props.equipo && <Indice {...props} />}
    </div>
  );
}

/** Sin nada que pintar: una línea con el porqué, sólo si se llega desde el enlace de la idea. */
function SinDato({ children }: { children: string }) {
  if (!anclaPedida(ID_PAREJAS_CENTRALES)) return null;
  return (
    <p id={ID_PAREJAS_CENTRALES} className="mt-6 scroll-mt-28 rounded-xl border border-white/10 bg-white/[0.02] px-4 py-3 text-[13px] text-white/60">
      {TITULO}: {children}
    </p>
  );
}

function Indice<T extends FichaHoja>(props: Props<T>) {
  const { docs, cargando } = useDocsOpta<[TablaOpta, Archivo]>(DOCS_OPTA.equipos, "opta:directo:archivo");
  const [tEquipos, archivo] = docs;
  const rival = useMemo(() => {
    const equipos = aObjetos(tEquipos).map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") }));
    const id = casaEquipo(props.equipo, equipos);
    return id && id !== CASTILLA_OPTA ? { id, nombre: equipos.find((e) => e.teamId === id)?.equipo ?? "" } : null;
  }, [tEquipos, props.equipo]);
  const ids = useMemo(
    () =>
      rival && Array.isArray(archivo?.partidos)
        ? archivo.partidos
            .filter((p) => p?.partido && (p.equipos ?? []).includes(rival.nombre))
            .sort((a, b) => String(b.fecha ?? "").localeCompare(String(a.fecha ?? "")))
            .slice(0, ULTIMOS_PARTIDOS_OPTA)
            .map((p) => String(p.partido))
        : [],
    [rival, archivo],
  );
  if (cargando) return <SinDato>leyendo sus partidos en Opta…</SinDato>;
  if (!rival || !ids.length) return <SinDato>no hay partidos suyos con evento a evento en Opta.</SinDato>;
  return <Lectura key={rival.id} {...props} teamId={rival.id} ids={ids} />;
}

function Lectura<T extends FichaHoja>({ equipo, plantilla, claveDe, probables, perfilDe, bajaDe, abrir, teamId, ids }: Props<T> & { teamId: string; ids: string[] }) {
  const { docs, cargando } = useDocsOpta<[TablaOpta, ...DocDirecto[]]>(DOCS_OPTA.jugadores, ...ids.map(DOCS_OPTA.directo));
  const [abierta, setAbierta] = useState<string | null>(null);

  const lectura = useMemo(() => {
    if (cargando) return null;
    const [tJugadores, ...directos] = docs as [TablaOpta | null, ...(DocDirecto | null)[]];
    const partidos = directos.flatMap((d, i): PartidoCentrales[] =>
      d
        ? [
            {
              partido: ids[i],
              fecha: String(d.fecha ?? "").slice(0, 10),
              eventos: leeEventos(d.eventos),
              jugadores: leeJugadores(d.jugadores),
              marcas: aObjetos(d.marcas ?? null).map((m) => ({
                tipo: String(m.tipo ?? ""),
                parte: num(m.parte) ?? 1,
                segundo: num(m.segundo) ?? 0,
                jugadorId: String(m.jugadorId ?? ""),
                entraId: String(m.entraId ?? ""),
              })),
            },
          ]
        : [],
    );
    return parejasDeCentrales(partidos, teamId, puestosDeTemporada(aObjetos(tJugadores)));
    // `docs` es nuevo en cada pintada: la firma de los ids y `cargando` bastan (misma caché de useDocsOpta).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cargando, ids.join(","), teamId]);

  /* Cada ficha de su plantilla con su id de Opta (el mismo cruce que el resto de la pantalla). */
  const cruce = useMemo(() => {
    const fichaDe = new Map<string, T>();
    const optaDe = new Map<string, string>();
    if (!lectura) return { fichaDe, optaDe };
    const porClave = new Map(plantilla.map((f) => [claveDe(f), f] as const));
    const opta = [...lectura.nombres].map(([id, jugador]) => ({ id, jugador }));
    for (const [clave, o] of asignaPerfiles(plantilla, opta, claveDe)) {
      const ficha = porClave.get(clave);
      if (ficha) fichaDe.set(o.id, ficha);
      optaDe.set(clave, o.id);
    }
    return { fichaDe, optaDe };
  }, [lectura, plantilla, claveDe]);

  if (cargando) return <SinDato>leyendo sus partidos en Opta…</SinDato>;
  if (!lectura || !lectura.grupos.length) return <SinDato>Opta no deja saber qué centrales han coincidido en sus últimos partidos.</SinDato>;

  const nombreFicha = (f: T) => conTildes(nombrePropio(String(f["NOMBRE DEPORTIVO"] || f.JUGADOR || "").trim()));
  const nombre = (id: string) => {
    const f = cruce.fichaDe.get(id);
    return (f && nombreFicha(f)) || conTildes(nombrePropio(lectura.nombres.get(id) ?? id));
  };
  const nombres = (g: GrupoCentrales) => lista(g.ids.map(nombre));
  const que = (n: number) => (n === 3 ? "trío" : "pareja");

  /* La del once probable: sólo si todos sus centrales están cruzados con Opta. */
  const suyas = probables.map((c) => cruce.optaDe.get(c));
  const claveProbable = (probables.length === 2 || probables.length === 3) && suyas.every(Boolean) ? claveDeGrupo(suyas as string[]) : "";
  const probable = lectura.grupos.find((g) => g.clave === claveProbable) ?? null;
  const nombresProbables = probables.map((c) => plantilla.find((f) => claveDe(f) === c)).flatMap((f) => (f ? [nombreFicha(f)] : []));
  const nueva = !probable && (probables.length === 2 || probables.length === 3) && nombresProbables.length === probables.length;

  const filas = lectura.grupos.filter((g, i) => i === 0 || g === probable || g.minutos >= MINUTOS_FILA);
  const resto = lectura.grupos.length - filas.length;
  const xgMedia = por90De(lectura.media.xg, lectura.media.minutos) ?? 0;
  const rematesMedia = por90De(lectura.media.remates, lectura.media.minutos) ?? 0;
  const tope = Math.max(xgMedia, ...filas.filter((g) => g.minutos >= 90).map((g) => por90De(g.xg, g.minutos) ?? 0), 0.01);
  const foco = probable ?? (nueva ? null : lectura.grupos[0]);
  const xgFoco = foco ? por90De(foco.xg, foco.minutos) : null;

  const frase = foco ? (
    <>
      {nombres(foco)}: {min(foco.minutos)} juntos
      {xgFoco != null && foco.minutos >= 90 ? ` y ${coma(xgFoco, 2)} xG en contra por 90 (su media, ${coma(xgMedia, 2)})` : ", casi sin rodaje"}
    </>
  ) : (
    <>
      {lista(nombresProbables)}: {que(probables.length)} nueva en sus últimos {lectura.partidos} partidos
    </>
  );

  return (
    <div className="mt-6">
      <Bloque
        id={ID_PAREJAS_CENTRALES}
        titulo={TITULO}
        frase={frase}
        info={
          <>
            <p>
              Opta, evento a evento: sus {lectura.partidos} últimos partidos. Cada partido se corta cuando entra o sale un central; los minutos, los remates y el xG del contrario van a los centrales que hay en el campo en ese trozo (dos,
              pareja; tres, trío). Por 90′ de los minutos juntos, con penaltis. Su media es la de todos los minutos de esos partidos.
            </p>
            <p className="mt-2">
              Central: por su puesto de la temporada en Opta, salvo el día que juega de medio o pegado a la banda. «Probable»: los centrales del once probable de esta ficha. «La de ahora»: empieza más de la mitad de los últimos{" "}
              {RECIENTES}. «Tendencia»: menos de {MINUTOS_LECTURA}′ juntos.
            </p>
            <p className="mt-2">
              Ha perdido el sitio: ninguna titularidad en los {SIN_SITIO} últimos y titular en el {Math.round(PARTE_HABITUAL * 100)} % o más de los anteriores ({ANTES_MIN} como mínimo). Que le lleguen más o menos depende también del rival
              y del marcador, no sólo de la pareja.
            </p>
          </>
        }
      >
        {lectura.sinSitio.length > 0 && (
          <ul className="mb-3 grid min-w-0 gap-1.5">
            {lectura.sinSitio.map((c) => {
              const ficha = cruce.fichaDe.get(c.id);
              const baja = ficha ? bajaDe(ficha) : null;
              return (
                <li key={c.id} className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-white/80">
                  <Pastilla color={ESTADO.alto}>{baja ? `${baja} en la hoja` : "ha perdido el sitio"}</Pastilla>
                  <span className="min-w-0">
                    <b className="text-white">{nombre(c.id)}</b>: titular en {c.antes} de {c.deAntes} y en ninguno de los {SIN_SITIO} últimos
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        <table className="w-full border-collapse text-left text-[13px]">
          <caption className="sr-only">Centrales de {equipo}: minutos juntos y lo que le llegan con cada pareja</caption>
          <thead>
            <tr className="align-bottom text-[11px] text-white/55">
              <th scope="col" className="pb-1.5 pr-2 font-semibold">Centrales</th>
              <th scope="col" className="hidden pb-1.5 pr-3 text-right font-semibold sm:table-cell">Partidos</th>
              <th scope="col" className="hidden pb-1.5 pr-3 text-right font-semibold sm:table-cell">Minutos</th>
              <th scope="col" className="hidden pb-1.5 pr-3 text-right font-semibold sm:table-cell">Últimos {lectura.deRecientes}</th>
              <th scope="col" className="pb-1.5 pr-3 text-right font-semibold">xG en contra /90</th>
              <th scope="col" className="pb-1.5 text-right font-semibold">Remates en contra /90</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((g) => {
              const on = abierta === g.clave;
              const xg = por90De(g.xg, g.minutos);
              const remates = por90De(g.remates, g.minutos);
              const legible = g.minutos >= 90;
              const corta = g.minutos < MINUTOS_LECTURA;
              const panel = `centrales-${g.clave.replace(/[^a-zA-Z0-9]/g, "-")}`;
              return (
                <Fragment key={g.clave}>
                  <tr className={`border-t border-white/10 align-top ${g === probable ? "bg-white/[0.05]" : ""}`}>
                    <th scope="row" className="py-2 pl-1 pr-2 font-normal">
                      <button
                        type="button"
                        aria-expanded={on}
                        aria-controls={on ? panel : undefined}
                        onClick={() => setAbierta(on ? null : g.clave)}
                        className="flex min-h-[32px] w-full min-w-0 items-start gap-1.5 text-left"
                        title="Ver sus duelos y abrir sus fichas"
                      >
                        <ChevronDown size={14} className={`mt-0.5 shrink-0 text-white/50 transition-transform ${on ? "rotate-180" : ""}`} aria-hidden />
                        <span className="min-w-0 font-semibold text-white [overflow-wrap:anywhere]">{nombres(g)}</span>
                      </button>
                      <span className="mt-1 flex flex-wrap gap-1 pl-5">
                        {g === probable && <Pastilla color="#C8A96B">probable</Pastilla>}
                        {g.clave === lectura.actual && <Pastilla color={ESTADO.bien}>la de ahora</Pastilla>}
                        {corta && <Pastilla color={ESTADO.neutro}>tendencia</Pastilla>}
                      </span>
                      <span className="mt-1 block pl-5 font-mono text-[11px] tabular-nums text-white/55 sm:hidden">
                        {g.partidos} part. · {min(g.minutos)} · {g.recientes} de los últimos {lectura.deRecientes}
                      </span>
                    </th>
                    <td className="hidden py-2 pr-3 text-right font-mono tabular-nums text-white/80 sm:table-cell" title={`${g.deInicio} de inicio`}>
                      {g.partidos}
                    </td>
                    <td className="hidden py-2 pr-3 text-right font-mono tabular-nums text-white/80 sm:table-cell">{min(g.minutos)}</td>
                    <td className="hidden py-2 pr-3 text-right font-mono tabular-nums text-white/80 sm:table-cell" title="Partidos que empiezan juntos">
                      {g.recientes} de {lectura.deRecientes}
                    </td>
                    <td className="py-2 pr-3 text-right">
                      <span className={`font-mono font-semibold tabular-nums ${corta ? "text-white/55" : "text-white"}`}>{legible && xg != null ? coma(xg, 2) : "—"}</span>
                      {legible && xg != null && (
                        <span className="relative ml-auto mt-1 block h-1.5 w-16 rounded-full bg-white/[0.08] sm:w-24" aria-hidden>
                          <span className="absolute inset-y-0 left-0 rounded-full bg-[#C8A96B]" style={{ width: `${(xg / tope) * 100}%`, opacity: corta ? 0.45 : 1 }} />
                          <span className="absolute -inset-y-0.5 w-0.5 bg-white/60" style={{ left: `${(xgMedia / tope) * 100}%` }} />
                        </span>
                      )}
                      {!corta && xg != null && xgMedia > 0 && (
                        <span className="mt-1 hidden sm:block">
                          <Delta pct={((xg - xgMedia) / xgMedia) * 100} sentido="menos" />
                        </span>
                      )}
                    </td>
                    <td className={`py-2 text-right font-mono font-semibold tabular-nums ${corta ? "text-white/55" : "text-white"}`}>{legible && remates != null ? coma(remates) : "—"}</td>
                  </tr>
                  {on && (
                    <tr id={panel}>
                      <td colSpan={6} className="pb-3">
                        <div className={`grid min-w-0 gap-2 ${g.ids.length === 3 ? "md:grid-cols-3" : "sm:grid-cols-2"}`}>
                          {g.ids.map((id) => {
                            const ficha = cruce.fichaDe.get(id);
                            return <Central key={id} nombre={nombre(id)} perfil={ficha ? perfilDe(claveDe(ficha)) : undefined} abrir={ficha ? () => abrir(ficha) : null} />;
                          })}
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            <tr className="border-t border-white/10 text-white/60">
              <th scope="row" className="py-2 pl-1 pr-2 font-normal">Su media</th>
              <td className="hidden py-2 pr-3 text-right font-mono tabular-nums sm:table-cell">{lectura.partidos}</td>
              <td className="hidden py-2 pr-3 text-right font-mono tabular-nums sm:table-cell">{min(lectura.media.minutos)}</td>
              <td className="hidden sm:table-cell" />
              <td className="py-2 pr-3 text-right font-mono tabular-nums">{coma(xgMedia, 2)}</td>
              <td className="py-2 text-right font-mono tabular-nums">{coma(rematesMedia)}</td>
            </tr>
          </tbody>
        </table>
        {resto > 0 && (
          <p className="mt-1 text-[11px] text-white/50">
            {resto === 1 ? "Otra combinación" : `Otras ${resto} combinaciones`} con menos de {MINUTOS_FILA}′ juntos.
          </p>
        )}
      </Bloque>
    </div>
  );
}

/** Uno de los centrales: sus duelos por arriba y por el suelo, y el acceso a su ficha. */
function Central({ nombre, perfil, abrir }: { nombre: string; perfil?: PerfilWyscout; abrir: (() => void) | null }) {
  const de = (columna: string) => perfil?.delPuesto?.find((r) => r.columna === columna);
  const duelos = [
    { t: "Por arriba", pct: de("Duelos aéreos ganados, %"), vol: de("Duelos aéreos en los 90") },
    { t: "Por el suelo", pct: de("Duelos defensivos ganados, %"), vol: de("Duelos defensivos/90") },
  ].filter((d) => d.pct);
  return (
    <div className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] p-3">
      <p className="truncate font-semibold text-white">{nombre}</p>
      {duelos.length > 0 ? (
        <dl className="mt-2 grid gap-2">
          {duelos.map(({ t, pct, vol }) => (
            <div key={t} className="min-w-0">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                <dt className="text-[12px] text-white/65">{t}</dt>
                <dd className="font-mono text-[13px] font-semibold tabular-nums text-white">
                  {Math.round(pct!.valor)} % ganados
                  {vol && <span className="font-normal text-white/55"> · {coma(vol.valor)} /90</span>}
                </dd>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-white/[0.08]" aria-hidden>
                <div className="h-full rounded-full bg-[#C8A96B]" style={{ width: `${Math.max(0, Math.min(100, pct!.valor))}%` }} />
              </div>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-1 text-[12px] text-white/55">{perfil && perfil.minutos < MINUTOS_LECTURA ? `Sólo ${min(perfil.minutos)} en Wyscout: sus duelos no se leen.` : "Sin sus duelos como central en Wyscout."}</p>
      )}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/50">
        <span>{duelos.length > 0 && perfil ? `Wyscout, ${min(perfil.minutos)}${perfil.muestraCorta ? " · tendencia" : ""}` : ""}</span>
        {abrir && (
          <button type="button" onClick={abrir} className="min-h-[32px] rounded-lg border border-white/15 px-2.5 text-[12px] font-semibold text-white/85 hover:bg-white/10">
            Abrir su ficha ›
          </button>
        )}
      </div>
    </div>
  );
}
