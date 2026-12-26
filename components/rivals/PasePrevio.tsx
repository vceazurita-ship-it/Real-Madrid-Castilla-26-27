"use client";

/**
 * ¿DE QUÉ PASE NACEN LAS OCASIONES? (Cómo juega, 26/12/2026, idea de X). Los
 * remates en jugada del rival y los que le hacen, por el pase que llega al que
 * remata: en profundidad, centro lateral, pase atrás, pase normal o sin pase.
 * Dos filas de barras (genera y concede) con remates y xG por partido y la
 * media de su liga; al tocar una vía, sus remates en el campo.
 *
 * Datos: `opta:equipos`, `opta:jugadores-partidos` (la pista para atribuir cada
 * remate), `opta:remates`, `opta:directo:archivo` y `opta:directo:<partido>` de
 * los últimos 8 partidos de cada equipo de su liga, por `useDocsOpta` (los
 * mismos documentos que «Por arriba» y «Balón a la espalda», misma caché).
 * Cuentas en `lib/rivals/pase-previo.ts`. Nada se pide hasta que asoma.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { CampoOpta, SOBRE_CESPED } from "@/components/campo/CampoOpta";
import { COMPARADO, tinta } from "@/components/data/graficas";
import { Bloque, ESTADO, ORO_CP, Pastilla } from "@/components/ui/kit";
import { useAsoma } from "@/hooks/useAsoma";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { anclaPedida } from "@/lib/ancla-pedida";
import { nombreEquipo } from "@/lib/equipos";
import { declara } from "@/lib/export/vista-sencilla";
import { aObjetos, CASTILLA_OPTA, DOCS_OPTA, type TablaOpta } from "@/lib/opta";
import { terminado } from "@/lib/opta-archivo";
import { leeEventos } from "@/lib/opta-directo-mapas";
import { casaEquipo, minutoTexto, pistaDe, rematesDe, type Remate } from "@/lib/opta-eventos";
import { nombreDeRival } from "@/lib/rivals/nombre-jugador";
import {
  AVANCE_M,
  CENTRO_CAE_M,
  CENTRO_DESDE_M,
  FONDO_M,
  masSeparada,
  MAX_PARTIDOS,
  mediaDe,
  MIN_PARTIDOS,
  porVia,
  rematesConVia,
  RETROCEDE_M,
  ULTIMOS_M,
  VENTANA_S,
  VIAS,
  type Lado,
  type MediaVia,
  type PorVia,
  type RemateConVia,
  type Via,
} from "@/lib/rivals/pase-previo";

const ID = "x-idea-2136435319662608518-1";
const TITULO = "¿De qué pase nacen las ocasiones?";

type PartidoArchivo = { partido?: string; fecha?: string; equipos?: string[]; estado?: string };
type Archivo = { partidos?: PartidoArchivo[] };
type DocDirecto = { eventos?: TablaOpta };
type Plan = { rivalId: string; suyos: Map<string, string[]>; ids: string[]; remates: Remate[] };

const dec = (v: number, n = 1) => v.toFixed(n).replace(".", ",");
const signo = (v: number) => `${v >= 0 ? "+" : "−"}${dec(Math.abs(v))}`;
const cuantos = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

const VIA: Record<Via, { nombre: string; frase: string }> = {
  profundidad: { nombre: "En profundidad", frase: "en profundidad" },
  centro: { nombre: "Centro lateral", frase: "de centro" },
  atras: { nombre: "Pase atrás", frase: "de pase atrás" },
  normal: { nombre: "Pase normal", frase: "de pase normal" },
  individual: { nombre: "Sin pase", frase: "sin pase" },
};
const LADO: Record<Lado, { titulo: string; color: string }> = {
  genera: { titulo: "Lo que genera", color: COMPARADO },
  concede: { titulo: "Lo que concede", color: ORO_CP },
};
const LADOS: Lado[] = ["genera", "concede"];

export function PasePrevio({ equipo, nombres = [] }: { equipo: string; nombres?: string[] }) {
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

/** Qué equipos son su liga y qué partidos hay que leer de cada uno (como «Balón a la espalda»). */
function Indice({ equipo, nombres }: { equipo: string; nombres: string[] }) {
  const { docs, cargando } = useDocsOpta<[TablaOpta, TablaOpta, TablaOpta, Archivo]>(DOCS_OPTA.equipos, DOCS_OPTA.jugadoresPartidos, DOCS_OPTA.remates, "opta:directo:archivo");
  const [tEquipos, tJugPartidos, tRemates, archivo] = docs;

  const plan = useMemo<Plan | null>(() => {
    /* Hasta que lleguen todos: `rematesDe` guarda la primera cuenta y, sin la pista, atribuiría mal. */
    if (cargando || !tEquipos || !tJugPartidos || !tRemates || !Array.isArray(archivo?.partidos)) return null;
    const equipos = aObjetos(tEquipos).map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") }));
    const rivalId = casaEquipo(equipo, equipos);
    if (!rivalId || rivalId === CASTILLA_OPTA) return null;
    const remates = rematesDe(tRemates, pistaDe(aObjetos(tJugPartidos)));
    const partidos = archivo.partidos
      .filter((p) => p?.partido && (p.equipos ?? []).length >= 2 && terminado(p))
      .sort((a, b) => String(b.fecha ?? "").localeCompare(String(a.fecha ?? "")));

    /* Su liga: quien juega con él, y quien juega con ésos. */
    const liga = new Set([equipos.find((e) => e.teamId === rivalId)?.equipo ?? ""]);
    for (let vuelta = 0; vuelta < 3; vuelta++)
      for (const p of partidos) {
        const [a, b] = p.equipos ?? [];
        if (liga.has(a) || liga.has(b)) liga.add(a).add(b);
      }
    const suyos = new Map<string, string[]>();
    for (const e of equipos) {
      if (!e.teamId || !liga.has(e.equipo)) continue;
      suyos.set(
        e.teamId,
        partidos
          .filter((p) => (p.equipos ?? []).includes(e.equipo))
          .slice(0, MAX_PARTIDOS)
          .map((p) => String(p.partido)),
      );
    }
    const ids = [...new Set([...suyos.values()].flat())];
    return suyos.get(rivalId)?.length ? { rivalId, suyos, ids, remates } : null;
  }, [cargando, tEquipos, tJugPartidos, tRemates, archivo, equipo]);

  if (!plan) return cargando ? <Marco>Leyendo los remates de Opta de su liga…</Marco> : <SinDato motivo={`Sin remates o sin evento a evento de Opta de ${nombreEquipo(equipo)}: no se puede saber de qué pase nacen sus ocasiones.`} />;
  return <Contenido key={plan.rivalId} {...plan} equipo={equipo} nombres={nombres} />;
}

function Contenido({ rivalId, suyos, ids, remates, equipo, nombres }: Plan & { equipo: string; nombres: string[] }) {
  const { docs, cargando } = useDocsOpta<DocDirecto[]>(...ids.map(DOCS_OPTA.directo));
  const [elegida, setElegida] = useState<{ lado: Lado; via: Via } | null>(null);

  const datos = useMemo(() => {
    /* Sólo los partidos que están en las dos fuentes: los remates se bajan aparte y pueden ir una jornada por detrás. */
    const conRemates = new Set(remates.map((r) => r.partido));
    const eventos = new Map(ids.map((id, i) => [id, conRemates.has(id) ? leeEventos(docs[i]?.eventos) : []] as const).filter(([, ev]) => ev.length > 0));
    const { lista } = rematesConVia(remates, eventos);
    const de = (teamId: string) => {
      const partidos = new Set((suyos.get(teamId) ?? []).filter((id) => eventos.has(id)));
      const suya = lista.filter((r) => partidos.has(r.partido));
      const genera = suya.filter((r) => r.teamId === teamId);
      const concede = suya.filter((r) => r.rivalId === teamId);
      return { partidos: partidos.size, listas: { genera, concede }, genera: porVia(genera, partidos.size), concede: porVia(concede, partidos.size) };
    };
    const rival = de(rivalId);
    if (!rival.partidos || !(rival.listas.genera.length + rival.listas.concede.length)) return null;
    const otros = [...suyos.keys()].filter((id) => id !== rivalId).map(de).filter((e) => e.partidos >= MIN_PARTIDOS);
    if (otros.length < 3) return null;
    return { rival, equipos: otros.length, liga: { genera: mediaDe(otros.map((e) => e.genera)), concede: mediaDe(otros.map((e) => e.concede)) } };
  }, [docs, ids, suyos, remates, rivalId]);

  /* Los bloques de arriba crecen al llegar sus datos: al tener los suyos, se vuelve al ancla una vez. */
  const yaLlegue = useRef(false);
  useEffect(() => {
    if (cargando || yaLlegue.current || !anclaPedida(ID)) return;
    yaLlegue.current = true;
    requestAnimationFrame(() => document.getElementById(ID)?.scrollIntoView({ block: "start" }));
  }, [cargando]);

  if (!datos)
    return cargando ? (
      <Marco>Leyendo el evento a evento de {ids.length} partidos de su liga…</Marco>
    ) : (
      <SinDato motivo={`Aún no hay bastantes partidos con evento a evento en Opta para comparar las ocasiones de ${nombreEquipo(equipo)} con su liga.`} />
    );

  const { rival, liga, equipos } = datos;
  const cifras = [...LADOS.flatMap((l) => VIAS.flatMap((v) => [rival[l][v], liga[l][v]]))];
  const tope = { remates: Math.max(0.1, ...cifras.map((c) => c.remates)), xg: Math.max(0.01, ...cifras.map((c) => c.xg)) };

  return (
    <Bloque
      id={ID}
      titulo={TITULO}
      className="mt-8 min-w-0"
      frase={titular(masSeparada(rival.genera, liga.genera), masSeparada(rival.concede, liga.concede))}
      info={
        <>
          Opta, sus últimos {rival.partidos} partidos. Sólo remates en jugada: ni córners, ni faltas, ni saques de banda preparados, ni penaltis. El pase previo es el último que recibe el que remata en los{" "}
          {VENTANA_S} s de antes. Pase atrás: sale a {FONDO_M} m o menos de la línea de fondo y retrocede {RETROCEDE_M} m o más. Centro lateral: sale de fuera del ancho del área, en los últimos {CENTRO_DESDE_M} m,
          y cae delante de la portería a {CENTRO_CAE_M} m o menos del fondo. En profundidad: avanza {AVANCE_M} m o más y cae a lo ancho del área en los últimos {ULTIMOS_M} m (Opta no marca si rompe la línea; se mide por
          dónde sale y dónde cae). Pase normal: el resto. Sin pase: acción individual, robo o rechace. La raya, la media de los otros {equipos} equipos de su liga con {MIN_PARTIDOS} partidos o más. La
          frase elige la vía que más se aparta de la media para lo que suele variar cada una, y sólo si son 0,4 remates por partido y un 20 % o más.
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-white/70">
        {rival.partidos < MIN_PARTIDOS && <Pastilla color={ESTADO.neutro}>Tendencia: {cuantos(rival.partidos, "partido", "partidos")}</Pastilla>}
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-0.5" style={{ background: tinta(0.85) }} aria-hidden />
          media de la liga
        </span>
        <span>Toca una vía para ver sus remates</span>
      </div>

      <div className="mt-3 grid min-w-0 gap-4">
        {LADOS.map((lado) => (
          <div key={lado} className="min-w-0">
            <FilaDeBarras
              lado={lado}
              suyo={rival[lado]}
              liga={liga[lado]}
              tope={tope}
              elegida={elegida?.lado === lado ? elegida.via : null}
              onElige={(via) => setElegida((e) => (e?.lado === lado && e.via === via ? null : { lado, via }))}
            />
            {elegida?.lado === lado && (
              <CampoRemates lado={lado} via={elegida.via} remates={rival.listas[lado].filter((r) => r.via === elegida.via)} equipo={nombreEquipo(equipo)} nombres={nombres} />
            )}
          </div>
        ))}
      </div>
    </Bloque>
  );
}

type Separada = ReturnType<typeof masSeparada>;

/** Una línea: dónde más se separa de la media al generar y al conceder, en remates por partido. */
function titular(g: Separada, c: Separada): string {
  const lado = (verbo: string, s: Separada) => `${verbo} ${s.dif >= 0 ? "más" : "menos"} ${VIA[s.via].frase} (${signo(s.dif)})`;
  if (!g.clara && !c.clara) return "Genera y concede por las mismas vías que la liga";
  if (!c.clara) return `${lado("Remata", g)} que la liga; concede como los demás`;
  if (!g.clara) return `${lado("Le rematan", c)} que la liga; genera como los demás`;
  return `${lado("Remata", g)} y ${lado("le rematan", c)} que la liga`;
}

function FilaDeBarras({ lado, suyo, liga, tope, elegida, onElige }: { lado: Lado; suyo: PorVia; liga: MediaVia; tope: { remates: number; xg: number }; elegida: Via | null; onElige: (v: Via) => void }) {
  const { titulo, color } = LADO[lado];
  return (
    <div
      className="min-w-0"
      data-grafico-datos={declara({
        titulo: `${titulo}, según el pase previo (por partido)`,
        columnas: ["Remates", "Liga", "xG", "xG liga"],
        filas: VIAS.map((v) => ({ nombre: VIA[v].nombre, valores: [suyo[v].remates, liga[v].remates, suyo[v].xg, liga[v].xg] })),
      })}
    >
      <div className="grid grid-cols-2 gap-x-3 px-2 text-xs text-white/60 sm:grid-cols-[8.5rem_minmax(0,1fr)_minmax(0,1fr)]">
        <h4 className="col-span-2 text-sm font-semibold text-white sm:col-span-1">{titulo}</h4>
        <span>Remates por partido</span>
        <span>xG por partido</span>
      </div>
      <ul className="mt-1 grid min-w-0 gap-1">
        {VIAS.map((v) => {
          const s = suyo[v];
          const l = liga[v];
          const on = elegida === v;
          return (
            <li key={v} className="min-w-0">
              <button
                type="button"
                aria-expanded={on}
                aria-label={`${titulo}, ${VIA[v].nombre}: ${dec(s.remates)} remates por partido, liga ${dec(l.remates)}; ${dec(s.xg, 2)} xG por partido, liga ${dec(l.xg, 2)}. Ver sus remates`}
                onClick={() => onElige(v)}
                className={`grid min-h-[40px] w-full min-w-0 grid-cols-2 items-center gap-x-3 gap-y-0.5 rounded-lg border px-2 py-1.5 text-left transition sm:grid-cols-[8.5rem_minmax(0,1fr)_minmax(0,1fr)] ${on ? "border-white/25 bg-white/[0.06]" : "border-transparent hover:bg-white/[0.03]"}`}
              >
                <span className="col-span-2 truncate text-[13px] text-white/85 sm:col-span-1">{VIA[v].nombre}</span>
                <Barra valor={s.remates} media={l.remates} tope={tope.remates} color={color} texto={dec(s.remates)} />
                <Barra valor={s.xg} media={l.xg} tope={tope.xg} color={color} texto={dec(s.xg, 2)} />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Barra({ valor, media, tope, color, texto }: { valor: number; media: number; tope: number; color: string; texto: string }) {
  const ancho = (v: number) => `${Math.min(100, (v / tope) * 100)}%`;
  return (
    <span className="flex min-w-0 items-center gap-2" aria-hidden>
      <span className="relative h-2.5 min-w-0 flex-1 rounded-full" style={{ background: tinta(0.08) }}>
        <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: ancho(valor), background: color }} />
        <span className="absolute -inset-y-1 w-0.5 -translate-x-1/2" style={{ left: ancho(media), background: tinta(0.85) }} />
      </span>
      <span className="w-9 shrink-0 text-right font-mono text-xs tabular-nums text-white">{texto}</span>
    </span>
  );
}

function CampoRemates({ lado, via, remates, equipo, nombres }: { lado: Lado; via: Via; remates: RemateConVia[]; equipo: string; nombres: string[] }) {
  const goles = remates.filter((r) => r.gol).length;
  const xg = remates.reduce((s, r) => s + r.xG, 0);
  /* Los del rival, con el nombre de su plantilla; los de sus contrarios, como vienen. */
  const nombre = (r: RemateConVia) => (lado === "genera" ? nombreDeRival(r.tirador, nombres) : r.tirador);
  /* Los goles, encima. */
  const orden = [...remates].sort((a, b) => Number(a.gol) - Number(b.gol));
  const quien = lado === "genera" ? `Remates de ${equipo}` : `Remates que le hacen a ${equipo}`;

  return (
    <figure className="m-0 mt-3 min-w-0">
      <figcaption className="text-xs text-white/70">
        <span className="font-semibold text-white">
          {quien} · {VIA[via].nombre.toLowerCase()}
        </span>{" "}
        · {cuantos(remates.length, "remate", "remates")}, {cuantos(goles, "gol", "goles")}, {dec(xg, 2)} xG · {lado === "genera" ? "ataca él" : "atacamos nosotros"} hacia arriba
      </figcaption>
      {remates.length > 0 && (
        <>
          <div className="mt-2">
            <CampoOpta vertical mitad maxAlto={460} ariaLabel={`${quien}, ${VIA[via].nombre.toLowerCase()}: ${cuantos(remates.length, "remate", "remates")} y ${cuantos(goles, "gol", "goles")}`}>
              {(proyecta) =>
                orden.map((r, i) => {
                  const [cx, cy] = proyecta(r.x, r.y);
                  const [x1, y1] = r.pase ? proyecta(r.pase.x, r.pase.y) : [cx, cy];
                  const [x2, y2] = r.pase ? proyecta(r.pase.finX, r.pase.finY) : [cx, cy];
                  return (
                    <g key={i}>
                      <title>{`${nombre(r)}, min ${minutoTexto(r.minuto, r.parte)}: ${dec(r.xG, 2)} xG${r.gol ? ", gol" : ""}`}</title>
                      {r.pase && (
                        <>
                          <line x1={x1} y1={y1} x2={x2} y2={y2} style={{ stroke: "rgba(255,255,255,0.4)", strokeWidth: 3 }} />
                          <line x1={x2} y1={y2} x2={cx} y2={cy} style={{ stroke: "rgba(255,255,255,0.4)", strokeWidth: 3, strokeDasharray: "6 6" }} />
                          <circle cx={x1} cy={y1} r={4} style={{ fill: "rgba(255,255,255,0.6)" }} />
                        </>
                      )}
                      <circle cx={cx} cy={cy} r={8 + Math.min(r.xG, 0.6) * 20} style={{ fill: r.gol ? SOBRE_CESPED.gol : SOBRE_CESPED.puerta, stroke: "#0A1D13", strokeWidth: 2 }} />
                    </g>
                  );
                })
              }
            </CampoOpta>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/70">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: SOBRE_CESPED.gol }} aria-hidden />
              gol
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: SOBRE_CESPED.puerta }} aria-hidden />
              no es gol
            </span>
            <span>más grande, más xG{via !== "individual" && " · línea, el pase; a trazos, lo que avanza el que remata"}</span>
          </div>
        </>
      )}
    </figure>
  );
}
