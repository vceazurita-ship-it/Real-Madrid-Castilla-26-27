"use client";

/**
 * SU RED DE PASES (Cómo juega · la progresión, 29/12/2026, petición del
 * analista). El once que más repite en su sitio medio con balón y las líneas
 * de pases entre ellos, de sus últimos partidos en Opta: quién es el eje, qué
 * conexión se repite y por dónde acaba su juego. Mismos documentos y caché que
 * «Sus sociedades» (useDocsOpta); nada se pide hasta que asoma. Cuentas en
 * lib/rivals/red-pases.ts.
 */

import { useMemo, useState } from "react";

import { ORO, tinta } from "@/components/data/graficas";
import { Bloque, Pastilla, Segmentos } from "@/components/ui/kit";
import { useAsoma } from "@/hooks/useAsoma";
import { useDocsOpta } from "@/hooks/useDocsOpta";
import { aObjetos, CASTILLA_OPTA, DOCS_OPTA, type TablaOpta } from "@/lib/opta";
import { casaEquipo } from "@/lib/opta-eventos";
import { leeEventos, leeJugadores } from "@/lib/opta-directo-mapas";
import { nombreDeRival } from "@/lib/rivals/nombre-jugador";
import { LARGO_M, redDePasesRival } from "@/lib/rivals/red-pases";
import { MAX_PARTIDOS, VENTANA_RECEPTOR_S, type Carril } from "@/lib/rivals/sociedades";

type PartidoArchivo = { partido?: string; fecha?: string; equipos?: string[] };
type Archivo = { partidos?: PartidoArchivo[] };
type DocDirecto = { partido?: string; fecha?: string; eventos?: TablaOpta; jugadores?: TablaOpta };
type Cuantos = "1" | "3" | "todos";

const pct = (v: number) => `${Math.round(v * 100)} %`;
const dec = (v: number) => v.toFixed(1).replace(".", ",");

const CARRIL: Record<Carril, string> = {
  izquierda: "por su banda izquierda (nuestra derecha)",
  centro: "por dentro",
  derecha: "por su banda derecha (nuestra izquierda)",
};

export function RedPasesRival({ equipo, nombres = [] }: { equipo: string; nombres?: string[] }) {
  const { caja, abierto } = useAsoma<HTMLDivElement>(2000);
  return <div ref={caja} className="mt-8 min-w-0">{abierto && equipo && <Indice equipo={equipo} nombres={nombres} />}</div>;
}

function Indice({ equipo, nombres }: { equipo: string; nombres: string[] }) {
  const { docs } = useDocsOpta<[TablaOpta, Archivo]>(DOCS_OPTA.equipos, "opta:directo:archivo");
  const [tEquipos, archivo] = docs;

  const rival = useMemo(() => {
    if (!tEquipos) return null;
    const equipos = aObjetos(tEquipos).map((f) => ({ teamId: String(f.teamId ?? ""), equipo: String(f.equipo ?? "") }));
    const id = casaEquipo(equipo, equipos);
    if (!id || id === CASTILLA_OPTA) return null;
    return { id, nombre: equipos.find((e) => e.teamId === id)?.equipo || equipo };
  }, [tEquipos, equipo]);

  /* Los mismos partidos que «Sus sociedades»: así se comparte la caché. */
  const partidos = useMemo(() => {
    if (!rival || !Array.isArray(archivo?.partidos)) return [];
    return archivo.partidos
      .filter((p) => p?.partido && (p.equipos ?? []).includes(rival.nombre))
      .sort((a, b) => String(b.fecha ?? "").localeCompare(String(a.fecha ?? "")))
      .slice(0, MAX_PARTIDOS)
      .map((p) => ({ id: String(p.partido), fecha: String(p.fecha ?? "").slice(0, 10), equipos: p.equipos ?? [] }));
  }, [rival, archivo]);

  if (!rival || !partidos.length) return null;
  return <Red teamId={rival.id} nombre={rival.nombre} partidos={partidos} nombres={nombres} />;
}

function Red({ teamId, nombre, partidos, nombres }: { teamId: string; nombre: string; partidos: { id: string; fecha: string; equipos: string[] }[]; nombres: string[] }) {
  const { docs, cargando } = useDocsOpta<DocDirecto[]>(...partidos.map((p) => DOCS_OPTA.directo(p.id)));
  const [cuantos, setCuantos] = useState<Cuantos>("todos");

  const leidos = useMemo(() => {
    const quien = new Map<string, { nombre: string; dorsal: string }>();
    const lista = docs
      .map((d, i) => {
        if (!d) return null;
        const jugadores = leeJugadores(d.jugadores).filter((j) => j.teamId === teamId);
        for (const j of jugadores) if (j.id) quien.set(j.id, { nombre: j.nombre, dorsal: j.dorsal });
        return {
          partido: partidos[i].id,
          eventos: leeEventos(d.eventos),
          titulares: jugadores.filter((j) => j.titular).map((j) => j.id),
          porteros: jugadores.filter((j) => /goalkeeper/i.test(j.puesto)).map((j) => j.id),
        };
      })
      .filter((p): p is NonNullable<typeof p> => p != null && p.eventos.length > 0);
    return { lista, quien };
  }, [docs, partidos, teamId]);

  const red = useMemo(() => {
    const n = cuantos === "1" ? 1 : cuantos === "3" ? 3 : leidos.lista.length;
    return redDePasesRival(leidos.lista.slice(0, n), teamId);
  }, [leidos, cuantos, teamId]);

  if (!red) {
    if (!cargando) return null;
    return (
      <Bloque titulo="Su red de pases">
        <p className="text-sm text-white/60">Leyendo el evento a evento de sus últimos {partidos.length} partidos…</p>
      </Bloque>
    );
  }

  const nombreDe = (id: string) => {
    const n = leidos.quien.get(id)?.nombre || "";
    return (n && (nombreDeRival(n, nombres) || n)) || `Jugador ${id}`;
  };
  const corto = (id: string) => {
    const n = nombreDe(id).trim().split(/\s+/);
    return n.length > 1 ? n[n.length - 1] : n[0];
  };
  const [primera, segunda] = red.enlaces;
  const eje = red.eje;
  const total = red.porCarril.izquierda + red.porCarril.centro + red.porCarril.derecha || 1;
  const parteCarril = red.porCarril[red.carril] / total;
  const parteLargos = red.largos / red.pases;

  const frase = eje ? `Su juego pasa por ${nombreDe(eje.id)}: toca el ${pct(eje.parte)} de sus pases` : `${red.pases} pases entre sus titulares`;
  const lectura = [
    primera ? `La conexión que más se repite es ${nombreDe(primera.a)}–${nombreDe(primera.b)} (${dec(primera.n / red.partidos)} pases por partido)${segunda ? `, y luego ${corto(segunda.a)}–${corto(segunda.b)}` : ""}.` : "",
    `Sus pases acaban sobre todo ${CARRIL[red.carril]} (${pct(parteCarril)}) y el ${pct(parteLargos)} son de ${LARGO_M} m o más.`,
    eje ? `Encimar a ${corto(eje.id)} y tapar la línea ${primera ? `${corto(primera.a)}–${corto(primera.b)}` : "que más usa"} le obliga a jugar por donde menos se asocia.` : "",
  ]
    .filter(Boolean)
    .join(" ");

  const opciones: { k: Cuantos; t: string; off?: boolean }[] = [
    { k: "1", t: "Último" },
    { k: "3", t: "Últimos 3", off: leidos.lista.length < 3 },
    { k: "todos", t: `Últimos ${leidos.lista.length}` },
  ];

  return (
    <Bloque
      id="red-de-pases"
      titulo="Su red de pases"
      frase={frase}
      accion={<Segmentos valor={cuantos} onCambia={setCuantos} opciones={opciones} etiqueta="Partidos de la red de pases" pequeño />}
      info={
        <>
          Pases en juego completados de {nombre} (sin saques de banda ni de puerta) entre dos titulares de ese partido, en sus últimos partidos con evento a evento de Opta. El
          receptor es quien toca después en los {VENTANA_RECEPTOR_S} s siguientes (o el que apunta Opta). Salen el portero y los diez de campo que más veces han sido titulares; cada uno, en la media de
          dónde da y dónde recibe esos pases, y más grande cuantos más toca. La línea, más gruesa cuantos más pases se dan los dos, en los dos sentidos; se pintan las que pasan
          de un pase por partido. El eje: el que toca más pases de la red. El rival ataca hacia la derecha.
        </>
      }
    >
      <div className="flex flex-wrap gap-1.5">
        <Pastilla color={ORO}>dato · Opta, {red.partidos} {red.partidos === 1 ? "partido" : "partidos"}</Pastilla>
        {red.partidos < 3 && <Pastilla color="#F59E0B">tendencia</Pastilla>}
        <Pastilla color={tinta(0.5)}>{red.pases} pases entre titulares</Pastilla>
      </div>
      <figure className="m-0 mt-3 min-w-0">
        <Campo red={red} corto={corto} dorsal={(id) => leidos.quien.get(id)?.dorsal ?? ""} nombreDe={nombreDe} nombreRival={nombre} />
      </figure>
      <p className="mt-2 text-sm leading-6 text-white/75">{lectura}</p>
    </Bloque>
  );
}

const L = 105;
const A = 68;
const MG = 2;

function Campo({
  red,
  corto,
  dorsal,
  nombreDe,
  nombreRival,
}: {
  red: NonNullable<ReturnType<typeof redDePasesRival>>;
  corto: (id: string) => string;
  dorsal: (id: string) => string;
  nombreDe: (id: string) => string;
  nombreRival: string;
}) {
  const X = (x: number) => (x / 100) * L;
  const Y = (y: number) => ((100 - y) / 100) * A;
  const linea = { stroke: tinta(0.3), fill: "none", strokeWidth: 0.35 } as const;
  const sitio = new Map(red.nodos.map((n) => [n.id, n]));
  const minimo = Math.max(2, red.partidos);
  const lazos = red.enlaces.filter((e) => e.n >= minimo).slice(0, 22);
  const maxLazo = Math.max(1, ...lazos.map((l) => l.n));
  const maxToques = Math.max(1, ...red.nodos.map((n) => n.pases + n.recibe));
  const eje = red.eje?.id;

  return (
    <svg
      viewBox={`${-MG} ${-MG} ${L + MG * 2} ${A + MG * 2}`}
      className="grafico-cabe block h-auto w-full"
      role="img"
      aria-label={`Red de pases de ${nombreRival}: ${red.nodos.map((n) => nombreDe(n.id)).join(", ")}, unidos por líneas según los pases que se dan`}
    >
      <rect x={0} y={0} width={L} height={A} style={{ fill: tinta(0.04) }} />
      <rect x={0} y={0} width={L} height={A} style={linea} />
      <line x1={L / 2} y1={0} x2={L / 2} y2={A} style={linea} />
      <circle cx={L / 2} cy={A / 2} r={9.15} style={linea} />
      <rect x={0} y={(A - 40.32) / 2} width={16.5} height={40.32} style={linea} />
      <rect x={L - 16.5} y={(A - 40.32) / 2} width={16.5} height={40.32} style={linea} />
      <rect x={0} y={(A - 18.32) / 2} width={5.5} height={18.32} style={linea} />
      <rect x={L - 5.5} y={(A - 18.32) / 2} width={5.5} height={18.32} style={linea} />
      <text x={L - 1.5} y={A - 1.5} textAnchor="end" style={{ fill: tinta(0.45), fontSize: 2.4 }}>
        ataca →
      </text>
      {lazos.map((l) => {
        const a = sitio.get(l.a);
        const b = sitio.get(l.b);
        if (!a || !b) return null;
        const fuerte = l.n / maxLazo;
        return (
          <line
            key={`${l.a}|${l.b}`}
            x1={X(a.x)}
            y1={Y(a.y)}
            x2={X(b.x)}
            y2={Y(b.y)}
            style={{ stroke: ORO, strokeWidth: 0.3 + 1.9 * fuerte, opacity: 0.25 + 0.65 * fuerte, strokeLinecap: "round" }}
          >
            <title>{`${nombreDe(l.a)} – ${nombreDe(l.b)}: ${l.n} pases`}</title>
          </line>
        );
      })}
      {red.nodos.map((n) => {
        const r = 1.6 + 2.2 * Math.sqrt((n.pases + n.recibe) / maxToques);
        const esEje = n.id === eje;
        return (
          <g key={n.id}>
            <title>{`${nombreDe(n.id)}: da ${n.pases} y recibe ${n.recibe} · titular en ${n.titular}`}</title>
            <circle cx={X(n.x)} cy={Y(n.y)} r={r} style={{ fill: esEje ? ORO : "rgb(17 24 39)", stroke: ORO, strokeWidth: esEje ? 0.6 : 0.4 }} />
            <text x={X(n.x)} y={Y(n.y) + 0.85} textAnchor="middle" style={{ fill: esEje ? "#111827" : "#fff", fontSize: 2.2, fontWeight: 700 }}>
              {dorsal(n.id)}
            </text>
            <text x={X(n.x)} y={Y(n.y) + r + 2.6} textAnchor="middle" style={{ fill: tinta(0.85), fontSize: 2.3, fontWeight: 600 }}>
              {corto(n.id)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
