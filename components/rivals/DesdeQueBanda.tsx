"use client";

/**
 * DESDE QUÉ BANDA CENTRAR (Sus centros, 02/01/2027, idea de X). El área del
 * rival en primer palo, centro y segundo palo: qué % de duelos aéreos gana
 * defendiendo en cada zona según el lado del envío, quién pierde más y cuál de
 * los nuestros gana más. Se abre por el lado de su zona más floja.
 *
 * Datos: `opta:equipos`, `opta:directo:archivo` y `opta:directo:<partido>` de
 * los partidos del rival y del Castilla. Cuentas en `lib/rivals/duelos-area.ts`.
 */

import Link from "next/link";
import { useMemo, useState } from "react";

import { ORO, tinta } from "@/components/data/graficas";
import { Bloque, ESTADO, Pastilla, Segmentos } from "@/components/ui/kit";
import { useAsoma } from "@/hooks/useAsoma";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { anclaPedida } from "@/lib/ancla-pedida";
import { declara } from "@/lib/export/vista-sencilla";
import { nombreVisible } from "@/lib/nombreJugador";
import { aObjetos, CASTILLA_OPTA, DOCS_OPTA, type TablaOpta } from "@/lib/opta";
import { terminado } from "@/lib/opta-archivo";
import { leeEventos, leeJugadores, type JugadorDirecto } from "@/lib/opta-directo-mapas";
import { casaEquipo, PALO_DCHO, PALO_IZDO } from "@/lib/opta-eventos";
import { nombrePropio } from "@/lib/rivals/dano";
import {
  DUELOS_FIRME,
  duelosTrasEnvio,
  masFloja,
  MIN_DUELOS,
  MIN_NUESTRO_TOTAL,
  MIN_NUESTRO_ZONA,
  nuestroMejor,
  porJugador,
  VENTANA_ENVIO_S,
  zonasDe,
  type CifrasZona,
  type LadoEnvio,
  type Nuestro,
  type ZonaPalo,
} from "@/lib/rivals/duelos-area";
import { nombreDeRival, type FichaNombre } from "@/lib/rivals/nombre-jugador";
import { conTildes } from "@/lib/rivals/tildes";

const ID = "x-idea-2139071450673770570-2";
const TITULO = "Desde qué banda centrar";
/** Partidos de cada equipo que se leen, los últimos. */
const MAX_PARTIDOS = 20;
/** Los nuestros que se pueden nombrar: con minutos en estos últimos partidos. */
const RECIENTES = 5;

type Archivo = { partidos?: { partido?: string; fecha?: string; equipos?: string[] }[] };
type DocDirecto = { eventos?: TablaOpta; jugadores?: TablaOpta };
type Modo = "juego" | "corners";

const ZONA_TXT: Record<ZonaPalo, string> = { primero: "Primer palo", centro: "Centro", segundo: "Segundo palo" };
const AL: Record<ZonaPalo, string> = { primero: "al primer palo", centro: "al centro del área", segundo: "al segundo palo" };
const pct = (v: number) => `${Math.round(v * 100)} %`;
const duelos = (n: number) => `${n} ${n === 1 ? "duelo" : "duelos"}`;
const llano = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export function DesdeQueBanda({ equipo, plantilla = [] }: { equipo: string; plantilla?: Record<string, unknown>[] }) {
  const { caja, abierto } = useAsoma<HTMLDivElement>(2000);
  return <div ref={caja} className="min-w-0">{abierto && equipo && <Indice key={equipo} equipo={equipo} plantilla={plantilla} />}</div>;
}

/** Sin nada que pintar: una línea con el porqué, sólo si se llega desde el enlace de la idea. */
function SinDato({ children }: { children: string }) {
  if (!anclaPedida(ID)) return null;
  return (
    <p id={ID} className="scroll-mt-52 rounded-xl border border-white/10 bg-white/[0.02] px-4 py-3 text-[13px] text-white/60">
      {TITULO}: {children}
    </p>
  );
}

function Indice({ equipo, plantilla }: { equipo: string; plantilla: Record<string, unknown>[] }) {
  const { docs: [tEquipos, archivo], cargando } = useDocsOpta<[TablaOpta, Archivo]>(DOCS_OPTA.equipos, "opta:directo:archivo");

  const plan = useMemo(() => {
    if (!tEquipos || !Array.isArray(archivo?.partidos)) return null;
    const equipos = aObjetos(tEquipos).map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") }));
    const rivalId = casaEquipo(equipo, equipos);
    if (!rivalId || rivalId === CASTILLA_OPTA) return null;
    const partidos = archivo.partidos.filter((p) => p?.partido && terminado(p));
    const ultimos = (teamId: string) => {
      const nombre = equipos.find((e) => e.teamId === teamId)?.equipo ?? "";
      return partidos
        .filter((p) => !!nombre && (p.equipos ?? []).includes(nombre))
        .sort((a, b) => String(b.fecha ?? "").localeCompare(String(a.fecha ?? "")))
        .slice(0, MAX_PARTIDOS)
        .map((p) => String(p.partido));
    };
    const suyos = ultimos(rivalId);
    return suyos.length ? { rivalId, suyos, nuestros: ultimos(CASTILLA_OPTA) } : null;
  }, [tEquipos, archivo, equipo]);

  if (cargando) return <SinDato>leyendo los partidos de Opta…</SinDato>;
  if (!plan) return <SinDato>este rival no tiene partidos con evento a evento en Opta.</SinDato>;
  return <Contenido equipo={equipo} plantilla={plantilla} {...plan} />;
}

function Contenido({ equipo, plantilla, rivalId, suyos, nuestros }: { equipo: string; plantilla: Record<string, unknown>[]; rivalId: string; suyos: string[]; nuestros: string[] }) {
  const ids = useMemo(() => [...new Set([...suyos, ...nuestros])], [suyos, nuestros]);
  const { docs, cargando } = useDocsOpta<DocDirecto[]>(...ids.map(DOCS_OPTA.directo));
  const [modo, setModo] = useState<Modo>("juego");
  const [elegido, setElegido] = useState<LadoEnvio | null>(null);

  const leido = useMemo(() => {
    if (cargando) return null;
    const de = new Map(ids.map((id, i) => [id, { eventos: leeEventos(docs[i]?.eventos), jugadores: leeJugadores(docs[i]?.jugadores) }]));
    const lee = (lista: string[]) => lista.map((id) => de.get(id)!).filter((p) => p.eventos.length > 0);
    const [delRival, delCastilla] = [lee(suyos), lee(nuestros)];
    const ficha = new Map<string, JugadorDirecto>();
    for (const p of [...delRival, ...delCastilla]) for (const j of p.jugadores) ficha.set(j.id, j);
    return {
      partidos: delRival.length,
      ficha,
      rival: delRival.flatMap((p) => duelosTrasEnvio(p.eventos, rivalId, "defiende")),
      nuestrosArea: delCastilla.flatMap((p) => duelosTrasEnvio(p.eventos, CASTILLA_OPTA, "ataca")),
      nuestrosTotal: porJugador(delCastilla.flatMap((p) => p.eventos.filter((e) => e.tipo === "Aerial" && e.teamId === CASTILLA_OPTA && e.jugadorId).map((e) => ({ jugadorId: e.jugadorId, gana: e.ok })))),
      recientes: new Set(delCastilla.slice(0, RECIENTES).flatMap((p) => p.jugadores.filter((j) => j.teamId === CASTILLA_OPTA && j.minutos > 0 && j.puesto !== "Goalkeeper").map((j) => j.id))),
    };
    // `docs` es nuevo en cada pintada: bastan los ids y si siguen llegando (misma caché de useDocsOpta).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, suyos, nuestros, rivalId, cargando]);

  const fichas = useMemo<FichaNombre[]>(
    () =>
      plantilla
        .map((f) => ({ nombre: conTildes(nombrePropio(String(f["NOMBRE DEPORTIVO"] ?? "").trim() || String(f.JUGADOR ?? "").trim())), completo: String(f.JUGADOR ?? "").trim() }))
        .filter((f) => f.nombre),
    [plantilla],
  );

  const zonas = useMemo(() => {
    if (!leido) return null;
    const nombre = (id: string) => leido.ficha.get(id)?.nombre ?? "";
    /* Quien ya no está en su plantilla no se nombra; si no casa ninguno, valen todos. */
    const enPlantilla = (id: string) => {
      const n = nombre(id);
      return !!n && (nombreDeRival(n, fichas) !== n || fichas.some((f) => typeof f !== "string" && llano(f.nombre) === llano(n)));
    };
    const alguno = leido.rival.some((d) => enPlantilla(d.jugadorId));
    return zonasDe(modo === "juego" ? leido.rival.filter((d) => !d.corner) : leido.rival, (id) => (alguno ? enPlantilla(id) : !!nombre(id)));
  }, [leido, modo, fichas]);

  if (!leido || !zonas)
    return (
      <Bloque id={ID} className="scroll-mt-52" titulo={TITULO}>
        <p className="text-sm text-white/60">Leyendo el evento a evento de {suyos.length} partidos del rival…</p>
      </Bloque>
    );
  if (!leido.rival.length) return <SinDato>Opta no tiene duelos aéreos en su área tras un envío desde los costados.</SinDato>;

  const floja = masFloja(zonas);
  const lado = elegido ?? floja?.lado ?? "izquierda";
  /* Como se ve en el campo, atacando hacia arriba: desde la izquierda, el primer palo queda a la izquierda. */
  const orden: ZonaPalo[] = lado === "izquierda" ? ["primero", "centro", "segundo"] : ["segundo", "centro", "primero"];
  const vistas = orden.map((z) => zonas.find((c) => c.lado === lado && c.zona === z)!);
  const cuantos = (l: LadoEnvio) => zonas.filter((z) => z.lado === l).reduce((a, z) => a + z.n, 0);

  const frase = !floja
    ? `Ninguna zona llega a ${MIN_DUELOS} duelos: aún no hay consigna`
    : floja.pct! < 0.5
      ? `Desde la ${floja.lado}, ${AL[floja.zona]}: ahí sólo gana el ${pct(floja.pct!)} (${floja.gana} de ${floja.n})`
      : `Por arriba aguanta; donde menos, desde la ${floja.lado} ${AL[floja.zona]}: gana el ${pct(floja.pct!)} (${floja.gana} de ${floja.n})`;

  const nombreSuyo = (id: string) => {
    const n = leido.ficha.get(id)?.nombre ?? "";
    return conTildes(nombrePropio(nombreDeRival(n, fichas) || n));
  };

  return (
    <Bloque
      id={ID}
      className="scroll-mt-52"
      titulo={`${TITULO} · duelos aéreos en su área`}
      frase={frase}
      accion={floja && floja.n < DUELOS_FIRME ? <Pastilla color={ESTADO.neutro} titulo={`Menos de ${DUELOS_FIRME} duelos en esa zona`}>tendencia</Pastilla> : undefined}
      info={
        <>
          Opta, sus últimos {leido.partidos} partidos con evento a evento. Duelos aéreos del rival dentro de su área en los {VENTANA_ENVIO_S} s siguientes a un envío desde fuera del ancho del área, sin
          que él se quedara antes el balón; no cuentan los saques de banda. «En juego» quita los córners, pero no las faltas colgadas: Opta no las separa aquí. Izquierda y derecha, las nuestras al
          atacar. Centro: entre los dos postes; primer palo: del poste más cercano al envío hacia fuera; segundo: del más lejano hacia fuera. Con menos de {MIN_DUELOS} duelos, la zona sale en gris y sin %.
          «Pierde más»: su jugador con más duelos perdidos en esa zona, si sigue en su plantilla. «El nuestro»: el mejor % del Castilla en esa zona atacando, desde los dos lados y con córners (mínimo{" "}
          {MIN_NUESTRO_ZONA} duelos); si nadie llega, el mejor % en todos sus duelos aéreos (mínimo {MIN_NUESTRO_TOTAL}). Sólo jugadores de campo con minutos en los últimos {RECIENTES} partidos.
        </>
      }
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Segmentos<LadoEnvio>
          etiqueta="Lado desde el que se centra"
          valor={lado}
          onCambia={setElegido}
          opciones={[
            { k: "izquierda", t: "Desde la izquierda", n: cuantos("izquierda") },
            { k: "derecha", t: "Desde la derecha", n: cuantos("derecha") },
          ]}
        />
        <Segmentos<Modo>
          etiqueta="Qué envíos cuentan"
          pequeño
          valor={modo}
          onCambia={setModo}
          opciones={[
            { k: "juego", t: "En juego" },
            { k: "corners", t: "Con córners" },
          ]}
        />
      </div>

      <div className="mt-3 grid min-w-0 items-start gap-3 lg:grid-cols-2">
        <Area zonas={vistas} lado={lado} floja={floja} equipo={equipo} />
        <ul className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-3 lg:grid-cols-1">
          {vistas.map((z) => (
            <Ficha
              key={z.zona}
              z={z}
              destaca={z === floja}
              equipo={equipo}
              suyo={z.pierde ? nombreSuyo(z.pierde.jugadorId) : ""}
              nuestro={nuestroMejor(leido.nuestrosArea, leido.nuestrosTotal, z.zona, (id) => leido.recientes.has(id))}
              nombreNuestro={(id) => nombreVisible(leido.ficha.get(id)?.nombre ?? "")}
            />
          ))}
        </ul>
      </div>
    </Bloque>
  );
}

/* ------------------------------ el área ------------------------------ */

/* En metros, con su portería arriba: x = 0 es el borde izquierdo del área para quien ataca. */
const ANCHO = 40.32;
const FONDO = 16.5;
const xDe = (y: number) => ANCHO / 2 + ((50 - y) / 100) * 68;
const [POSTE_I, POSTE_D] = [xDe(PALO_IZDO), xDe(PALO_DCHO)];
const FRANJAS = [
  [0, POSTE_I],
  [POSTE_I, POSTE_D],
  [POSTE_D, ANCHO],
];

function Area({ zonas, lado, floja, equipo }: { zonas: CifrasZona[]; lado: LadoEnvio; floja: CifrasZona | null; equipo: string }) {
  const linea = { stroke: tinta(0.4), fill: "none", strokeWidth: 0.2 } as const;
  const izq = lado === "izquierda";
  /* La flecha del envío, por el costado del que sale. */
  const s = izq ? 1 : -1;
  const borde = izq ? 0 : ANCHO;
  return (
    <figure
      className="m-0 mx-auto w-full min-w-0 max-w-xl"
      data-grafico-datos={declara({
        titulo: `Duelos aéreos que gana en su área, centro desde la ${lado}`,
        columnas: ["% que gana", "Duelos"],
        filas: zonas.filter((z) => z.pct != null).map((z) => ({ nombre: ZONA_TXT[z.zona], valores: [Math.round(z.pct! * 100), z.n] })),
      })}
    >
      <svg viewBox={`-4 -2.2 ${ANCHO + 8} ${FONDO + 5.4}`} className="block h-auto w-full" role="img" aria-label={`Área de ${equipo}: duelos aéreos que gana en cada zona cuando el centro llega desde la ${lado}`}>
        {zonas.map((z, i) => {
          const [a, b] = FRANJAS[i];
          const medio = (a + b) / 2;
          const esFloja = z === floja;
          const gris = z.pct == null;
          return (
            <g key={z.zona}>
              <title>{`${ZONA_TXT[z.zona]}: ${gris ? `${duelos(z.n)}, pocos para dar un %` : `gana ${z.gana} de ${z.n} duelos aéreos (${pct(z.pct!)})`}`}</title>
              <rect x={a} y={0} width={b - a} height={FONDO} style={{ fill: esFloja ? ORO : tinta(gris ? 0.12 : 0.03), fillOpacity: esFloja ? 0.24 : 1 }} />
              <text x={medio} y={7.6} textAnchor="middle" style={{ fill: tinta(gris ? 0.55 : 0.75), fontSize: 1.6, fontWeight: 600 }}>{z.zona === "centro" ? "Centro" : ZONA_TXT[z.zona]}</text>
              {!gris && <text x={medio} y={10.7} textAnchor="middle" className="font-mono" style={{ fill: tinta(0.95), fontSize: 2.5, fontWeight: 700 }}>{pct(z.pct!)}</text>}
              <text x={medio} y={gris ? 10.2 : 13.2} textAnchor="middle" style={{ fill: tinta(0.6), fontSize: 1.6 }}>{gris ? duelos(z.n) : `${z.gana} de ${z.n}`}</text>
            </g>
          );
        })}
        <rect x={0} y={0} width={ANCHO} height={FONDO} style={linea} />
        <rect x={ANCHO / 2 - 9.16} y={0} width={18.32} height={5.5} style={linea} />
        {[POSTE_I, POSTE_D].map((x) => (
          <line key={x} x1={x} x2={x} y1={0} y2={FONDO} strokeDasharray="0.7 0.6" style={linea} />
        ))}
        <rect x={POSTE_I} y={-1.5} width={POSTE_D - POSTE_I} height={1.5} style={{ ...linea, strokeWidth: 0.35, stroke: tinta(0.7) }} />
        <path d={`M ${borde - s * 3} ${FONDO} Q ${borde - s * 3} 10 ${borde - s * 0.6} 8.6`} style={{ fill: "none", stroke: ORO, strokeWidth: 0.45 }} />
        <path d={`M ${borde} 8.2 L ${borde - s * 1.7} 8.1 L ${borde - s * 0.9} 9.8 Z`} style={{ fill: ORO }} />
        <text x={izq ? -3.5 : ANCHO + 3.5} y={FONDO + 2.3} textAnchor={izq ? "start" : "end"} style={{ fill: tinta(0.7), fontSize: 1.6, fontWeight: 600 }}>{`Centro desde nuestra ${lado}`}</text>
      </svg>
      <figcaption className="text-[11px] text-white/60">% de duelos aéreos que gana {equipo}. {floja ? "En oro, donde menos gana. " : ""}En gris, menos de {MIN_DUELOS} duelos.</figcaption>
    </figure>
  );
}

/* ------------------------------ quién, en cada zona ------------------------------ */

function Ficha({ z, destaca, equipo, suyo, nuestro, nombreNuestro }: { z: CifrasZona; destaca: boolean; equipo: string; suyo: string; nuestro: Nuestro | null; nombreNuestro: (id: string) => string }) {
  const q = new URLSearchParams({ equipo, ...(suyo ? { jugador: suyo } : { duelo: "del-cen" }) });
  return (
    <li className="min-w-0 rounded-xl border border-white/10 bg-white/[0.03] p-3" style={destaca ? { borderColor: ORO, borderWidth: 2 } : undefined}>
      <p className="flex flex-wrap items-baseline justify-between gap-x-2">
        <span className="text-sm font-bold text-white">{ZONA_TXT[z.zona]}</span>
        <span className="font-mono text-[12px] tabular-nums text-white/65">{z.pct == null ? duelos(z.n) : `gana ${pct(z.pct)}`}</span>
      </p>
      {z.pierde && (
        <p className="mt-1 text-[12px] leading-5 text-white/65">
          Pierde más: <span className="font-semibold text-white/90">{suyo}</span>, {z.pierde.n - z.pierde.gana} de {z.pierde.n}
        </p>
      )}
      {nuestro && (
        <p className="text-[12px] leading-5 text-white/65">
          El nuestro: <span className="font-semibold text-white/90">{nombreNuestro(nuestro.jugadorId)}</span>, gana {nuestro.gana} de {nuestro.n} {nuestro.porZona ? "en esta zona" : "en todo el campo"}
        </p>
      )}
      <Link href={`/duelos?${q}`} className="mt-1 inline-flex min-h-7 items-center text-[12px] font-semibold text-[#C8A96B] hover:underline">
        {suyo ? `Ver el duelo de ${suyo} →` : "Ver el duelo con sus centrales →"}
      </Link>
    </li>
  );
}
