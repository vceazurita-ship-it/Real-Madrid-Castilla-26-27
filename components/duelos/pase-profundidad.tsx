"use client";

/**
 * PASE EN PROFUNDIDAD DEL RIVAL (26/12/2026, idea de X). Sus tres parejas
 * pasador → receptor, cada una con su flecha (zona media de origen → zona
 * media de recepción), su carril, cuántas acaban en remate y los dos nuestros
 * que responden: quien defiende al pasador y quien defiende el carril. Si uno
 * de los dos no está en su once probable, la pareja sale atenuada.
 *
 * Datos: `opta:directo:archivo` y `opta:directo:<partido>` de sus últimos
 * partidos, por `useDocsOpta` (los mismos documentos que el resto de Duelos).
 * Las cuentas, en `lib/duelos-profundidad.ts`. Nada se pide hasta que asoma;
 * sin dato no se pinta, salvo que se llegue por su enlace.
 */

import { useId, useMemo, type ReactNode } from "react";

import { CampoOpta } from "@/components/campo/CampoOpta";
import { cortoDeOpta } from "@/components/duelos/segunda-jugada";
import { Bloque, ESTADO, Pastilla } from "@/components/ui/kit";
import { useAsoma } from "@/hooks/useAsoma";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { anclaPedida } from "@/lib/ancla-pedida";
import type { JugadorDuelo } from "@/lib/duelos";
import {
  AVANCE_M,
  guardaDe,
  marcaDe,
  MAX_PARTIDOS,
  MIN_FIRME,
  onceEnOpta,
  parejasEnProfundidad,
  ULTIMOS_M,
  VENTANA_S,
  type Once,
  type Pareja,
} from "@/lib/duelos-profundidad";
import { aObjetos, CASTILLA_OPTA, DOCS_OPTA, type TablaOpta } from "@/lib/opta";
import { terminado } from "@/lib/opta-archivo";
import { casaEquipo } from "@/lib/opta-eventos";
import { leeEventos, leeJugadores } from "@/lib/opta-directo-mapas";
import type { Carril } from "@/lib/rivals/balon-espalda";

type PartidoArchivo = { partido?: string; fecha?: string; equipos?: string[] };
type Archivo = { partidos?: PartidoArchivo[] };
type DocDirecto = { eventos?: TablaOpta; jugadores?: TablaOpta };

const ID = "x-idea-2136435319662608518-2";
const TITULO = "Su pase en profundidad";
/** Sobre el césped, que es oscuro en los dos temas. */
const FLECHA = "#F29A4A";
const CARRIL: Record<Carril, string> = { izquierda: "su izquierda", centro: "el centro", derecha: "su derecha" };

type Props = {
  equipo: string;
  onceNuestro: Once;
  onceSuyo: Once;
  /** Los nombres cortos de su plantilla, para los que no están en el once. */
  cortosSuyos: string[];
  nombreDe: (j: JugadorDuelo) => string;
};

export function PaseProfundidad(props: Props) {
  const { caja, abierto } = useAsoma<HTMLDivElement>(2000);
  return (
    <div ref={caja} id={ID} className="min-w-0 scroll-mt-28">
      {abierto && props.equipo && <Indice {...props} />}
    </div>
  );
}

function SinDato({ children }: { children: ReactNode }) {
  if (!anclaPedida(ID)) return null;
  return <p className="mt-6 rounded-lg border border-dashed border-white/15 px-3 py-2 text-xs text-white/60">{TITULO}: {children}</p>;
}

function Indice(props: Props) {
  const { docs, cargando } = useDocsOpta<[TablaOpta, Archivo]>(DOCS_OPTA.equipos, "opta:directo:archivo");
  const [tEquipos, archivo] = docs;

  const rival = useMemo(() => {
    if (!tEquipos) return null;
    const equipos = aObjetos(tEquipos).map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") }));
    const id = casaEquipo(props.equipo, equipos);
    if (!id || id === CASTILLA_OPTA) return null;
    return { id, nombre: equipos.find((e) => e.teamId === id)?.equipo || props.equipo };
  }, [tEquipos, props.equipo]);

  const ids = useMemo(() => {
    if (!rival || !Array.isArray(archivo?.partidos)) return [];
    return archivo.partidos
      .filter((p) => p?.partido && (p.equipos ?? []).includes(rival.nombre) && terminado(p))
      .sort((a, b) => String(b.fecha ?? "").localeCompare(String(a.fecha ?? "")))
      .slice(0, MAX_PARTIDOS)
      .map((p) => String(p.partido));
  }, [rival, archivo]);

  if (cargando) return <SinDato>leyendo sus partidos de Opta…</SinDato>;
  if (!rival || !ids.length) return <SinDato>Opta aún no tiene partidos de {props.equipo} evento a evento.</SinDato>;
  return <Parejas {...props} teamId={rival.id} ids={ids} />;
}

function Parejas({ equipo, onceNuestro, onceSuyo, cortosSuyos, nombreDe, teamId, ids }: Props & { teamId: string; ids: string[] }) {
  const { docs, cargando } = useDocsOpta<DocDirecto[]>(...ids.map(DOCS_OPTA.directo));

  const partidos = useMemo(
    () =>
      docs
        .map((d, i) => (d ? { partido: ids[i], eventos: leeEventos(d.eventos), jugadores: leeJugadores(d.jugadores) } : null))
        .filter((p): p is NonNullable<typeof p> => p != null && p.eventos.length > 0),
    [docs, ids],
  );
  const datos = useMemo(() => parejasEnProfundidad(partidos, teamId), [partidos, teamId]);
  const enOnce = useMemo(() => onceEnOpta(partidos, teamId, onceSuyo), [partidos, teamId, onceSuyo]);

  if (cargando) return <SinDato>leyendo sus partidos de Opta…</SinDato>;
  if (!datos.parejas.length) return <SinDato>ninguna pareja de {equipo} repite pase en profundidad en sus últimos partidos de Opta.</SinDato>;

  const filas = datos.parejas.map((p) => {
    const da = enOnce.get(p.pasadorId);
    const rompe = enOnce.get(p.receptorId);
    const pasador = da ? nombreDe(da.jugador) : cortoDeOpta(p.pasador, cortosSuyos);
    const receptor = rompe ? nombreDe(rompe.jugador) : cortoDeOpta(p.receptor, cortosSuyos);
    const fuera = [da ? "" : pasador, rompe ? "" : receptor].filter(Boolean);
    const guarda = guardaDe(p, onceNuestro);
    return {
      p,
      pasador,
      receptor,
      fuera,
      marca: da ? marcaDe(da.hueco, onceNuestro).map(nombreDe).join(" y ") : "",
      guarda: guarda ? nombreDe(guarda) : "",
    };
  });
  /* El titular, de la primera que puede estar en el campo. */
  const clave = filas.find((f) => !f.fuera.length) ?? filas[0];

  return (
    <Bloque
      titulo={TITULO}
      className="mt-6"
      frase={
        <>
          {clave.pasador} a {clave.receptor}: <span className="font-mono tabular-nums">{clave.p.completados}</span> por {CARRIL[clave.p.carril]}
          {clave.p.enCarril < clave.p.completados ? " sobre todo" : ""}
        </>
      }
      info={
        <>
          Opta, evento a evento de {datos.partidos === 1 ? "su último partido" : `sus últimos ${datos.partidos} partidos`} ({datos.intentados} pases en profundidad intentados por {equipo}). Opta no los
          marca: se cuenta el pase en juego que avanza {AVANCE_M} m o más y cae en los últimos {ULTIMOS_M} m desde fuera de ellos, sin centros ni saques. Opta tampoco dice a quién iba un pase fallado: la pareja cuenta
          los que llegaron, y los fallados van en la cifra del pasador, a cualquier compañero. Remate: del rival en los {VENTANA_S} s siguientes, sin perderla. Flecha: media de los pases de la pareja a su carril. Al
          pasador lo defiende el nuestro que tiene enfrente en los duelos; el carril, nuestro lateral de ese lado o, por el centro, el central más cercano. Atenuada: uno de los dos no está en su once probable.
        </>
      }
    >
      <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <Campo filas={filas} equipo={equipo} />
        <ol className="min-w-0 space-y-2">
          {filas.map((f, i) => (
            <li
              key={`${f.p.pasadorId}|${f.p.receptorId}`}
              className={`min-w-0 rounded-xl border bg-white/[0.02] p-3 ${f.fuera.length ? "border-dashed border-white/15" : "border-white/10"}`}
            >
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="font-mono text-sm font-bold tabular-nums text-white/60">{i + 1}</span>
                <p className={`min-w-0 break-words text-sm font-semibold ${f.fuera.length ? "text-white/60" : "text-white"}`}>
                  {f.pasador} → {f.receptor}
                </p>
                {f.fuera.length > 0 ? (
                  <Pastilla color={ESTADO.neutro} titulo={`No ${f.fuera.length > 1 ? "están" : "está"} en su once probable: ${f.fuera.join(" y ")}`}>
                    Fuera del once: {f.fuera.join(" y ")}
                  </Pastilla>
                ) : (
                  f.p.completados < MIN_FIRME && <Pastilla color={ESTADO.neutro} titulo={`Menos de ${MIN_FIRME} pases completados: pista, no hecho`}>tendencia</Pastilla>
                )}
              </div>
              <div className={`mt-2 grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2 ${f.fuera.length ? "opacity-60" : ""}`}>
                <dl className="min-w-0 space-y-0.5 text-xs text-white/70">
                  <Dato que="Le llegan">{f.p.completados}</Dato>
                  <Dato que="Acaban en remate">{f.p.remates}</Dato>
                  <Dato que={`Por ${CARRIL[f.p.carril]}`}>{f.p.enCarril} de {f.p.completados}</Dato>
                  <Dato que={`${f.pasador} intenta`}>{f.p.intentados} ({f.p.fallados} {f.p.fallados === 1 ? "fallado" : "fallados"})</Dato>
                </dl>
                <dl className="min-w-0 space-y-1.5 border-t border-white/10 pt-2 text-xs sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
                  <Nuestro que="Al pasador" quien={f.marca || (f.fuera.includes(f.pasador) ? "Según quién juegue" : "Sin asignar")} />
                  <Nuestro que="El carril" quien={f.guarda || "Sin asignar"} />
                </dl>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </Bloque>
  );
}

function Dato({ que, children }: { que: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <dt className="min-w-0 break-words">{que}</dt>
      <dd className="shrink-0 font-mono font-semibold tabular-nums text-white/85">{children}</dd>
    </div>
  );
}

function Nuestro({ que, quien }: { que: string; quien: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-white/55">{que}</dt>
      <dd className="break-words text-sm font-semibold text-[#C8A96B]">{quien}</dd>
    </div>
  );
}

function Campo({ filas, equipo }: { filas: { p: Pareja; pasador: string; receptor: string; fuera: string[] }[]; equipo: string }) {
  const id = useId().replace(/:/g, "");
  return (
    <div className="min-w-0">
      <CampoOpta
        ariaLabel={`${equipo} ataca hacia la derecha. ${filas.map((f, i) => `${i + 1}: ${f.pasador} a ${f.receptor}, por ${CARRIL[f.p.carril]}`).join(". ")}`}
        maxAlto={340}
      >
        {(proyecta) => (
          <g>
            <defs>
              <marker id={`prof-${id}`} viewBox="0 0 6 6" refX="5" refY="3" markerWidth="4" markerHeight="4" orient="auto">
                <path d="M0,0 L6,3 L0,6 Z" style={{ fill: FLECHA }} />
              </marker>
            </defs>
            {[33.3, 66.7].map((y) => {
              const [x1, y1] = proyecta(0, y);
              const [x2] = proyecta(100, y);
              return <line key={y} x1={x1} y1={y1} x2={x2} y2={y1} style={{ stroke: "rgba(255,255,255,0.28)", strokeWidth: 3, strokeDasharray: "10 14" }} />;
            })}
            {/* La primera se pinta la última: encima de las demás. */}
            {filas
              .map((f, i) => ({ f, i }))
              .reverse()
              .map(({ f, i }) => {
                const [x1, y1] = proyecta(f.p.desde.x, f.p.desde.y);
                const [x2, y2] = proyecta(f.p.hasta.x, f.p.hasta.y);
                return (
                  <g key={i} style={{ opacity: f.fuera.length ? 0.4 : 1 }}>
                    <title>{`${f.pasador} → ${f.receptor}: ${f.p.completados} completados, ${f.p.remates} acaban en remate`}</title>
                    <line x1={x1} y1={y1} x2={x2} y2={y2} markerEnd={`url(#prof-${id})`} style={{ stroke: FLECHA, strokeWidth: 9, strokeDasharray: f.fuera.length ? "20 14" : undefined }} />
                    <circle cx={x1} cy={y1} r={29} style={{ fill: "#0A1A12", stroke: FLECHA, strokeWidth: 5 }} />
                    <text x={x1} y={y1} dy="0.35em" textAnchor="middle" style={{ fill: "#FFFFFF", fontSize: 36, fontWeight: 700 }}>{i + 1}</text>
                  </g>
                );
              })}
          </g>
        )}
      </CampoOpta>
      <p className="mt-1 text-center text-[11px] text-white/55">{equipo} ataca → · arriba, su izquierda (nuestra derecha)</p>
    </div>
  );
}
