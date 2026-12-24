"use client";

/**
 * CUANDO EL RIVAL ROBA ATRÁS, ¿QUIÉN LE SACA LA CONTRA? (Cómo juega,
 * 24/12/2026, idea de X). De sus robos en campo propio, cuántos llegan al
 * último tercio en 15 s; quién recibe o conduce en esas salidas, por qué
 * carril y en qué parte de ellas está; el campo pinta las del jugador elegido.
 *
 * Datos: `opta:directo:archivo` y `opta:directo:<partido>` de toda su
 * temporada, por `useDocsOpta` (los mismos documentos que «Qué le cuesta
 * perderla», misma caché). Cuentas en `lib/rivals/salidas-tras-robo.ts`.
 * Nada se pide hasta que asoma.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { CampoOpta, SOBRE_CESPED } from "@/components/campo/CampoOpta";
import { tinta } from "@/components/data/graficas";
import { Bloque, ESTADO, Pastilla } from "@/components/ui/kit";
import { useAsoma } from "@/hooks/useAsoma";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { anclaPedida } from "@/lib/ancla-pedida";
import { nombreEquipo } from "@/lib/equipos";
import { declara } from "@/lib/export/vista-sencilla";
import { aObjetos, CASTILLA_OPTA, DOCS_OPTA, type TablaOpta } from "@/lib/opta";
import { terminado } from "@/lib/opta-archivo";
import { leeEventos, leeJugadores } from "@/lib/opta-directo-mapas";
import { casaEquipo } from "@/lib/opta-eventos";
import { CONDUCCION_MAX_S, CONDUCCION_MIN_M } from "@/lib/rivals/amenaza-xt";
import { nombreDeRival } from "@/lib/rivals/nombre-jugador";
import { dependeDe, MIN_SALIDAS, PARTE_AVISO, salidasTrasRobo, VENTANA_SALIDA_S, X_ULTIMO, type JugadorSalida, type Salida } from "@/lib/rivals/salidas-tras-robo";
import { CARRILES, type Carril } from "@/lib/rivals/sociedades";

const ID = "x-idea-2135769325566919124-1";
const TITULO = "Cuando roba atrás, ¿quién le saca la contra?";
/** Jugadores en la lista; el resto se cuenta debajo. */
const EN_LISTA = 8;

type PartidoArchivo = { partido?: string; fecha?: string; equipos?: string[]; estado?: string };
type Archivo = { partidos?: PartidoArchivo[] };
type DocDirecto = { eventos?: TablaOpta; jugadores?: TablaOpta };
type Partido = { partido: string; fecha: string; oponente: string };

const pct = (v: number) => `${Math.round(v * 100)} %`;
const veces = (n: number) => `${n} ${n === 1 ? "salida" : "salidas"}`;
const fechaCorta = (f: string) => {
  const [, m, d] = f.slice(0, 10).split("-");
  return d && m ? `${d}/${m}` : f;
};

/** Su izquierda es nuestra derecha. */
const CARRIL: Record<Carril, string> = {
  izquierda: "por su izquierda (nuestra derecha)",
  centro: "por dentro",
  derecha: "por su derecha (nuestra izquierda)",
};
const CARRIL_CORTO: Record<Carril, string> = { izquierda: "su izquierda", centro: "por dentro", derecha: "su derecha" };

export function ContraTrasRobo({ equipo, nombres = [] }: { equipo: string; nombres?: string[] }) {
  const { caja, abierto } = useAsoma<HTMLDivElement>(2000);
  return <div ref={caja} className="min-w-0">{abierto && equipo && <Indice equipo={equipo} nombres={nombres} />}</div>;
}

function Marco({ children }: { children: ReactNode }) {
  return (
    <Bloque id={ID} titulo={TITULO} className="mt-8 min-w-0">
      <p className="text-sm text-white/60">{children}</p>
    </Bloque>
  );
}

/** Sin nada que pintar: el porqué, sólo si se llega desde el enlace de la idea. */
function SinDato({ motivo }: { motivo: string }) {
  return anclaPedida(ID) ? <Marco>{motivo}</Marco> : null;
}

function Indice({ equipo, nombres }: { equipo: string; nombres: string[] }) {
  const { docs, cargando } = useDocsOpta<[TablaOpta, Archivo]>(DOCS_OPTA.equipos, "opta:directo:archivo");
  const [tEquipos, archivo] = docs;

  const plan = useMemo(() => {
    if (!tEquipos || !Array.isArray(archivo?.partidos)) return null;
    const equipos = aObjetos(tEquipos).map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") }));
    const teamId = casaEquipo(equipo, equipos);
    if (!teamId || teamId === CASTILLA_OPTA) return null;
    const nombre = equipos.find((e) => e.teamId === teamId)?.equipo || "";
    const partidos = archivo.partidos
      .filter((p) => p?.partido && (p.equipos ?? []).includes(nombre) && terminado(p))
      .sort((a, b) => String(a.fecha ?? "").localeCompare(String(b.fecha ?? "")))
      .map((p) => ({ partido: String(p.partido), fecha: String(p.fecha ?? ""), oponente: nombreEquipo((p.equipos ?? []).find((e) => e !== nombre) ?? "", "corto") }));
    return partidos.length ? { teamId, partidos } : null;
  }, [tEquipos, archivo, equipo]);

  if (!plan) return cargando ? <Marco>Leyendo sus partidos en Opta…</Marco> : <SinDato motivo={`Sin evento a evento de Opta de ${nombreEquipo(equipo)}: no se pueden seguir sus robos.`} />;
  return <Contenido key={plan.teamId} {...plan} equipo={equipo} nombres={nombres} />;
}

function Contenido({ teamId, partidos, equipo, nombres }: { teamId: string; partidos: Partido[]; equipo: string; nombres: string[] }) {
  const { docs, cargando } = useDocsOpta<DocDirecto[]>(...partidos.map((p) => DOCS_OPTA.directo(p.partido)));
  const [elegido, setElegido] = useState("");

  const datos = useMemo(() => {
    const quien = new Map<string, string>();
    const leidos = partidos.flatMap((p, i) => {
      const eventos = leeEventos(docs[i]?.eventos);
      if (!eventos.length) return [];
      for (const j of leeJugadores(docs[i]?.jugadores)) if (j.id && j.teamId === teamId) quien.set(j.id, j.nombre);
      return [{ ...p, eventos }];
    });
    const s = leidos.length ? salidasTrasRobo(leidos, teamId) : null;
    return s ? { s, quien } : null;
  }, [docs, partidos, teamId]);

  /* Los bloques de arriba crecen al llegar sus datos: al tener los suyos, se vuelve al ancla una vez. */
  const yaLlegue = useRef(false);
  useEffect(() => {
    if (cargando || yaLlegue.current || !anclaPedida(ID)) return;
    yaLlegue.current = true;
    requestAnimationFrame(() => document.getElementById(ID)?.scrollIntoView({ block: "start" }));
  }, [cargando]);

  if (!datos) return cargando ? <Marco>Leyendo el evento a evento de sus {partidos.length} partidos…</Marco> : <SinDato motivo={`Los partidos de ${nombreEquipo(equipo)} aún no tienen evento a evento en Opta.`} />;

  const { s, quien } = datos;
  const total = s.salidas.length;
  if (!total || !s.jugadores.length) return <SinDato motivo={`Ninguno de sus ${s.robos} robos en campo propio ha llegado al último tercio en ${VENTANA_SALIDA_S} s con alguien que reciba o conduzca.`} />;

  const nombreDe = (id: string) => {
    const n = quien.get(id) ?? "";
    return (n && nombreDeRival(n, nombres)) || `Jugador ${id}`;
  };
  const lista = s.jugadores.slice(0, EN_LISTA);
  const resto = s.jugadores.length - lista.length;
  const jugador = lista.find((j) => j.id === elegido) ?? lista[0];
  const primero = s.jugadores[0];
  const claves = dependeDe(s);
  const pocas = total < MIN_SALIDAS;

  return (
    <Bloque
      id={ID}
      titulo={TITULO}
      className="mt-8 min-w-0"
      frase={`El ${pct(total / s.robos)} de sus robos en campo propio llega al último tercio en ${VENTANA_SALIDA_S} s (${total} de ${s.robos})`}
      info={
        <>
          Opta, evento a evento, sus {s.partidos} partidos{s.partidos < partidos.length ? ` con datos (de ${partidos.length})` : ""}. Robo atrás: recuperación, intercepción o entrada ganada en su campo, una por
          jugada. Es salida si un toque suyo o un pase acertado llega al último tercio en {VENTANA_SALIDA_S} s o menos, sin perderla ni pararse el juego. Interviene quien recibe un pase o conduce{" "}
          {CONDUCCION_MIN_M} m o más hasta esa llegada; quien sólo roba y pasa, no. Las conducciones se deducen: de donde le llega el balón a su siguiente acción, a {CONDUCCION_MAX_S} s como mucho. El % es sobre
          todas las salidas del equipo: en una intervienen varios, así que suman más de 100, y no descuenta los minutos de cada uno. La raya de las barras es un tercio. El carril, donde acaba su última
          intervención de cada salida. Con menos de {MIN_SALIDAS} salidas no se avisa de nadie.
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        {pocas ? (
          <Pastilla color={ESTADO.neutro} titulo={`Menos de ${MIN_SALIDAS} salidas`}>
            Tendencia: {veces(total)}
          </Pastilla>
        ) : claves.length ? (
          <Pastilla color={ESTADO.mal} titulo="Participa en más de un tercio de las salidas">
            {claves.length === 1 ? "Uno solo pasa de un tercio" : `${claves.length} jugadores pasan de un tercio`}
          </Pastilla>
        ) : (
          <Pastilla color={ESTADO.neutro}>Repartido: nadie pasa de un tercio</Pastilla>
        )}
        <span className="min-w-0 text-sm text-white/80">
          {claves.length ? "Vigílalo mientras atacamos: " : "El que más: "}
          <b className="font-semibold text-white">{nombreDe(primero.id)}</b>, en {primero.salidas} de {total} ({pct(primero.parte)}), sobre todo {CARRIL[primero.carril]}.
        </span>
      </div>

      <div className="mt-4 grid min-w-0 gap-4 lg:grid-cols-2">
        <ListaJugadores lista={lista} resto={resto} elegido={jugador.id} onElige={setElegido} nombreDe={nombreDe} />
        <CampoSalidas salidas={s.salidas} jugador={jugador} nombre={nombreDe(jugador.id)} />
      </div>
    </Bloque>
  );
}

function ListaJugadores({ lista, resto, elegido, onElige, nombreDe }: { lista: JugadorSalida[]; resto: number; elegido: string; onElige: (id: string) => void; nombreDe: (id: string) => string }) {
  /* La escala llega al menos a la mitad, para que la raya del tercio no se vaya al borde. */
  const tope = Math.max(0.5, lista[0].parte);
  const ancho = (v: number) => `${(v / tope) * 100}%`;
  return (
    <figure
      className="m-0 min-w-0"
      data-grafico-datos={declara({
        titulo: "Quién interviene en sus salidas tras robo",
        columnas: ["% de las salidas", "Recibe", "Conduce"],
        filas: lista.map((j) => ({ nombre: nombreDe(j.id), valores: [Math.round(j.parte * 100), j.recibe, j.conduce] })),
      })}
    >
      <figcaption className="text-xs text-white/70">
        <span className="font-semibold text-white">En qué parte de las salidas está cada uno</span> · toca uno para verlo en el campo
      </figcaption>
      <ul className="mt-2 space-y-1">
        {lista.map((j) => {
          const on = j.id === elegido;
          return (
            <li key={j.id}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => onElige(j.id)}
                className={`block w-full min-w-0 rounded-xl border px-3 py-2 text-left transition-colors ${on ? "border-[#C8A96B]/55 bg-[#C8A96B]/20" : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]"}`}
              >
                <span className="flex items-baseline justify-between gap-2">
                  <span className="min-w-0 truncate text-sm font-semibold text-white">{nombreDe(j.id)}</span>
                  <span className="shrink-0 font-mono text-sm font-bold tabular-nums text-white">
                    {pct(j.parte)} <span className="text-xs font-normal text-white/60">({j.salidas})</span>
                  </span>
                </span>
                <span className="relative mt-1 block h-2 rounded-full bg-white/[0.08]" aria-hidden>
                  <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: ancho(j.parte), background: j.parte > PARTE_AVISO ? ESTADO.mal : tinta(0.5) }} />
                  <span className="absolute -inset-y-0.5 w-px" style={{ left: ancho(PARTE_AVISO), background: tinta(0.8) }} />
                </span>
                <span className="mt-1 block text-xs leading-4 text-white/65">
                  Recibe en {j.recibe} · conduce en {j.conduce} · {CARRILES.filter((c) => j.porCarril[c]).map((c) => `${CARRIL_CORTO[c]} ${j.porCarril[c]}`).join(", ")}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {resto > 0 && <p className="mt-2 text-xs text-white/55">Y {resto === 1 ? "otro jugador" : `otros ${resto} jugadores`} con {lista[lista.length - 1].salidas} o menos.</p>}
    </figure>
  );
}

function CampoSalidas({ salidas, jugador, nombre }: { salidas: Salida[]; jugador: JugadorSalida; nombre: string }) {
  const suyas = salidas.filter((s) => s.tramos.some((t) => t.quien === jugador.id));
  return (
    <figure className="m-0 min-w-0">
      <figcaption className="text-xs text-white/70">
        <span className="font-semibold text-white">Las {veces(suyas.length)} de {nombre}</span> · el rival ataca hacia la derecha
      </figcaption>
      <div className="mt-2">
        <CampoOpta
          ariaLabel={`Salidas tras robo en campo propio en las que interviene ${nombre}: dónde se roba, qué pases recibe y qué conduce`}
          debajo={(proyecta) => {
            const [x0, y0] = proyecta(X_ULTIMO, 100);
            const [x1, y1] = proyecta(100, 0);
            return <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} style={{ fill: "rgba(255,255,255,0.07)" }} />;
          }}
        >
          {(proyecta) =>
            suyas.map((s) => {
              const [rx, ry] = proyecta(s.robo.x, s.robo.y);
              /* Lo suyo, encima de lo de los demás. */
              const tramos = [...s.tramos].sort((a, b) => Number(a.quien === jugador.id) - Number(b.quien === jugador.id));
              return (
                <g key={`${s.partido}-${s.minuto}-${s.robo.x}-${s.robo.y}`}>
                  <title>{`${fechaCorta(s.fecha)} · ${s.oponente}, min ${s.minuto}: del robo al último tercio en ${s.segundos} s`}</title>
                  <circle cx={rx} cy={ry} r={8} style={{ fill: "none", stroke: "rgba(255,255,255,0.7)", strokeWidth: 3 }} />
                  {tramos.map((t, i) => {
                    const [x0, y0] = proyecta(t.x0, t.y0);
                    const [x1, y1] = proyecta(t.x1, t.y1);
                    const suyo = t.quien === jugador.id;
                    const conduce = t.tipo === "conduccion";
                    const color = !suyo ? "rgba(255,255,255,0.22)" : conduce ? SOBRE_CESPED.rival : SOBRE_CESPED.puerta;
                    return (
                      <g key={i}>
                        <line x1={x0} y1={y0} x2={x1} y2={y1} style={{ stroke: color, strokeWidth: suyo ? 5 : 3, strokeDasharray: conduce ? "14 9" : undefined, strokeLinecap: "round" }} />
                        {suyo && <circle cx={x1} cy={y1} r={9} style={{ fill: color }} />}
                      </g>
                    );
                  })}
                </g>
              );
            })
          }
        </CampoOpta>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/70">
        <Clave color={ESTADO.neutro} hueco>
          robo
        </Clave>
        <Clave color={SOBRE_CESPED.puerta}>pase que recibe</Clave>
        <Clave color={SOBRE_CESPED.rival}>conduce (a trazos)</Clave>
        <span>en gris, los demás</span>
      </div>
    </figure>
  );
}

function Clave({ color, hueco = false, children }: { color: string; hueco?: boolean; children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-2.5 w-2.5 rounded-full" style={hueco ? { border: `2px solid ${color}` } : { background: color }} aria-hidden />
      {children}
    </span>
  );
}
